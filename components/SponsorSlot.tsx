import Link from 'next/link';
import { supabaseServer } from '@/lib/supabase';
import { readStudioConfig, type SponsorCreative } from '@/lib/studio-config';

type SponsorRow = {
  id: string;
  name: string;
  logo_url: string | null;
  placement: string;
  target_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
};

function isWithinDateWindow(row: SponsorRow): boolean {
  const today = new Date().toISOString().slice(0, 10);
  if (row.starts_at && row.starts_at > today) return false;
  if (row.ends_at && row.ends_at < today) return false;
  return true;
}

export async function SponsorSlot({
  placement = 'Homepage',
  silentWhenEmpty = false,
}: {
  placement?: string;
  silentWhenEmpty?: boolean;
}) {
  const [db, studioConfig] = await Promise.all([
    supabaseServer(),
    readStudioConfig().catch(() => null),
  ]);

  let activeSponsors: SponsorRow[] = [];
  if (db) {
    try {
      const { data } = await db
        .from('sponsors')
        .select('id,name,logo_url,placement,target_url,starts_at,ends_at,is_active')
        .eq('placement', placement)
        .eq('is_active', true)
        .order('created_at', { ascending: false })
        .limit(4);

      activeSponsors = ((data || []) as SponsorRow[]).filter(isWithinDateWindow);
    } catch {
      activeSponsors = [];
    }
  }

  if (activeSponsors.length === 0) {
    if (silentWhenEmpty || placement === 'Article') {
      return null;
    }
    return (
      <div className="ad-slot">
        <span>GLAMORA PARTNERS</span>
        <strong>Tu marca, en el centro de la conversación.</strong>
        <Link href="/publicidad">CONSULTAR ESPACIOS PUBLICITARIOS ↗</Link>
      </div>
    );
  }

  const campaigns = studioConfig?.sponsorCampaigns || {};
  const primary = activeSponsors[0];
  const primaryCreative: SponsorCreative | undefined = campaigns[primary.id];
  const hasRichCreative = Boolean(
    primaryCreative &&
      (primaryCreative.bannerImage || primaryCreative.headline || primaryCreative.description)
  );

  if (hasRichCreative && primaryCreative) {
    const theme = primaryCreative.theme === 'ivory' ? 'ivory' : 'dark';
    const format = primaryCreative.format === 'strip' ? 'strip' : 'feature';
    const href = primary.target_url || '/publicidad';
    const isExternal = href.startsWith('http');

    const ctaInner = (
      <>
        <span>{primaryCreative.ctaLabel || `DESCUBRIR ${primary.name.toUpperCase()}`}</span>
        <span aria-hidden="true">↗</span>
      </>
    );

    return (
      <aside
        className={`sponsor-editorial-module sponsor-editorial-${theme} sponsor-editorial-${format}`}
        aria-label={`Patrocinio editorial: ${primary.name}`}
      >
        {primaryCreative.bannerImage && format === 'feature' && (
          <a
            href={href}
            target={isExternal ? '_blank' : undefined}
            rel={isExternal ? 'noopener noreferrer sponsored' : undefined}
            className="sponsor-editorial-media"
          >
            <img
              src={primaryCreative.bannerImage}
              alt={primaryCreative.headline || primary.name}
              loading="lazy"
            />
          </a>
        )}

        <div className="sponsor-editorial-copy">
          <span className="sponsor-editorial-kicker">
            {primaryCreative.kicker || 'PATROCINIO EDITORIAL · PRESENTADO POR'}
          </span>

          <div className="sponsor-editorial-brand">
            {primary.logo_url ? (
              <img src={primary.logo_url} alt={primary.name} className="sponsor-editorial-logo" />
            ) : (
              <span className="sponsor-editorial-brand-text">{primary.name}</span>
            )}
          </div>

          {primaryCreative.headline && (
            <h3 className="sponsor-editorial-headline">{primaryCreative.headline}</h3>
          )}

          {primaryCreative.description && (
            <p className="sponsor-editorial-desc">{primaryCreative.description}</p>
          )}

          <div className="sponsor-editorial-actions">
            {isExternal ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer sponsored"
                className="sponsor-editorial-cta"
              >
                {ctaInner}
              </a>
            ) : (
              <Link href={href} className="sponsor-editorial-cta">
                {ctaInner}
              </Link>
            )}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <div className="sponsor-row">
      <span className="sponsor-label">EN ALIANZA CON</span>
      {activeSponsors.map((s, i) => (
        <a
          key={`${s.id}-${i}`}
          href={s.target_url || '#'}
          target={s.target_url ? '_blank' : undefined}
          rel="noopener noreferrer sponsored"
          className="sponsor-brand"
        >
          {s.logo_url ? <img src={s.logo_url} alt={s.name} /> : s.name}
        </a>
      ))}
    </div>
  );
}
