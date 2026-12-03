'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase-browser';
import {
  LE_GARAGE_PRESET,
  SPONSOR_PLACEMENTS,
  type SponsorCreative,
} from '@/lib/sponsors';

type Sponsor = {
  id: string;
  name: string;
  logo_url: string | null;
  placement: string;
  target_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
};

const ADMIN_EMAIL = 'legarage1014@gmail.com';

const EMPTY_CREATIVE: SponsorCreative = {
  kicker: 'PATROCINIO EDITORIAL · PRESENTADO POR',
  headline: '',
  description: '',
  ctaLabel: '',
  bannerImage: '',
  theme: 'dark',
  format: 'feature',
};

export default function Sponsors() {
  const db = supabaseBrowser();
  const router = useRouter();

  const [rows, setRows] = useState<Sponsor[]>([]);
  const [campaigns, setCampaigns] = useState<Record<string, SponsorCreative>>({});
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [placement, setPlacement] = useState('Homepage');
  const [url, setUrl] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [creative, setCreative] = useState<SponsorCreative>(EMPTY_CREATIVE);

  const [message, setMessage] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploadingField, setUploadingField] = useState<'logo' | 'banner' | null>(null);

  useEffect(() => {
    let active = true;

    async function initialize() {
      const {
        data: { user },
        error,
      } = await db.auth.getUser();

      if (error || !user || user.email?.toLowerCase() !== ADMIN_EMAIL) {
        router.replace('/admin/login');
        return;
      }

      if (active) {
        setReady(true);
        await load();
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  async function load() {
    const [{ data, error }, { data: campRow }] = await Promise.all([
      db.from('sponsors').select('*').order('created_at', { ascending: false }),
      db
        .from('studio_settings')
        .select('value')
        .eq('key', 'sponsor_campaigns')
        .maybeSingle(),
    ]);

    if (error) {
      setMessage('No se pudieron cargar los patrocinadores: ' + error.message);
      return;
    }

    setRows((data || []) as Sponsor[]);
    if (campRow?.value && typeof campRow.value === 'object') {
      setCampaigns(campRow.value as Record<string, SponsorCreative>);
    }
  }

  function resetForm() {
    setEditingId(null);
    setName('');
    setPlacement('Homepage');
    setUrl('');
    setLogoUrl('');
    setStartsAt('');
    setEndsAt('');
    setIsActive(true);
    setCreative(EMPTY_CREATIVE);
  }

  function loadLeGaragePreset() {
    setEditingId(null);
    setName(LE_GARAGE_PRESET.name);
    setPlacement(LE_GARAGE_PRESET.placement);
    setUrl(LE_GARAGE_PRESET.target_url);
    setIsActive(true);
    setCreative({ ...EMPTY_CREATIVE, ...LE_GARAGE_PRESET.creative });
    setMessage('Plantilla de prueba LE GARAGE cargada. Sube su imagen o logo y haz clic en Guardar.');
  }

  function startEdit(s: Sponsor) {
    setEditingId(s.id);
    setName(s.name || '');
    setPlacement(s.placement || 'Homepage');
    setUrl(s.target_url || '');
    setLogoUrl(s.logo_url || '');
    setStartsAt(s.starts_at || '');
    setEndsAt(s.ends_at || '');
    setIsActive(Boolean(s.is_active));
    setCreative({ ...EMPTY_CREATIVE, ...(campaigns[s.id] || {}) });
    setMessage(`Editando campaña: ${s.name}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function uploadSponsorAsset(
    file: File,
    kind: 'logo' | 'banner'
  ) {
    setUploadingField(kind);
    setMessage('');
    try {
      const ext = file.name.split('.').pop()?.toLowerCase() || 'webp';
      const path = `sponsors/${kind}-${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
      const { error: uploadErr } = await db.storage
        .from('covers')
        .upload(path, file, { contentType: file.type, upsert: false });

      if (uploadErr) {
        setMessage('No se pudo subir la imagen: ' + uploadErr.message);
        return;
      }

      const { data: pub } = db.storage.from('covers').getPublicUrl(path);
      if (kind === 'logo') {
        setLogoUrl(pub.publicUrl);
        setMessage('Logo subido correctamente ✓');
      } else {
        setCreative((prev) => ({ ...prev, bannerImage: pub.publicUrl }));
        setMessage('Imagen de campaña subida correctamente ✓');
      }
    } catch {
      setMessage('Error de conexión al subir la imagen.');
    } finally {
      setUploadingField(null);
    }
  }

  async function saveCampaignMetadata(
    nextMap: Record<string, SponsorCreative>,
    sponsorId?: string,
    deleted = false
  ) {
    const { error } = await db.from('studio_settings').upsert({
      key: 'sponsor_campaigns',
      value: nextMap,
      updated_at: new Date().toISOString(),
    });
    if (sponsorId) {
      await fetch('/api/studio-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          deleted
            ? { action: 'delete_sponsor_campaign', sponsorId }
            : { action: 'save_sponsor_campaign', sponsorId, creative: nextMap[sponsorId] }
        ),
      }).catch(() => undefined);
    }
    return error;
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !name.trim()) return;

    setBusy(true);
    setMessage('');

    const payload = {
      name: name.trim(),
      placement,
      target_url: url.trim() || null,
      logo_url: logoUrl.trim() || null,
      starts_at: startsAt || null,
      ends_at: endsAt || null,
      is_active: isActive,
    };

    const res = editingId
      ? await db.from('sponsors').update(payload).eq('id', editingId).select('id').single()
      : await db.from('sponsors').insert(payload).select('id').single();

    if (res.error || !res.data) {
      setMessage('No se pudo guardar el patrocinador: ' + (res.error?.message || 'Error'));
      setBusy(false);
      return;
    }

    const savedId = res.data.id as string;
    const cleanedCreative: SponsorCreative = {
      kicker: creative.kicker?.trim() || undefined,
      headline: creative.headline?.trim() || undefined,
      description: creative.description?.trim() || undefined,
      ctaLabel: creative.ctaLabel?.trim() || undefined,
      bannerImage: creative.bannerImage?.trim() || undefined,
      theme: creative.theme || 'dark',
      format: creative.format || 'feature',
    };

    const nextMap = { ...campaigns, [savedId]: cleanedCreative };
    const metaErr = await saveCampaignMetadata(nextMap, savedId);

    if (metaErr) {
      setMessage(`Marca guardada, pero hubo un error en el diseño editorial: ${metaErr.message}`);
    } else {
      setMessage(
        editingId
          ? `Campaña "${name.trim()}" actualizada correctamente ✓`
          : `Campaña "${name.trim()}" creada y lista en ${placement} ✓`
      );
      resetForm();
    }

    await load();
    setBusy(false);
  }

  async function toggle(sponsor: Sponsor) {
    const { error } = await db
      .from('sponsors')
      .update({ is_active: !sponsor.is_active })
      .eq('id', sponsor.id);

    if (error) {
      setMessage('No se pudo actualizar el estado: ' + error.message);
      return;
    }

    setMessage(`Estado de ${sponsor.name} actualizado ✓`);
    await load();
  }

  async function remove(sponsor: Sponsor) {
    if (!window.confirm(`¿Eliminar permanentemente la campaña "${sponsor.name}"?`)) return;
    const { error } = await db.from('sponsors').delete().eq('id', sponsor.id);
    if (error) {
      setMessage('No se pudo eliminar: ' + error.message);
      return;
    }
    const nextMap = { ...campaigns };
    delete nextMap[sponsor.id];
    await saveCampaignMetadata(nextMap, sponsor.id, true);
    if (editingId === sponsor.id) resetForm();
    setMessage(`Campaña "${sponsor.name}" eliminada ✓`);
    await load();
  }

  if (!ready) {
    return <main className="admin-shell" />;
  }

  const previewTheme = creative.theme === 'ivory' ? 'ivory' : 'dark';
  const previewFormat = creative.format === 'strip' ? 'strip' : 'feature';

  return (
    <main className="admin-shell">
      <div className="admin-top">
        <strong>GLAMORA STUDIO · AD MANAGER</strong>
        <button
          type="button"
          className="button-primary"
          onClick={() => router.push('/admin')}
        >
          VOLVER AL PANEL
        </button>
      </div>

      <div className="admin-content">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div className="eyebrow">BRAND PARTNERSHIPS · HAUTE COUTURE ADVERTISING</div>
            <h1 style={{ font: '40px var(--font-editorial)', fontWeight: 400, margin: '6px 0 4px' }}>
              Espacios Publicitarios &amp; Alianzas
            </h1>
          </div>

          <button
            type="button"
            onClick={loadLeGaragePreset}
            style={{
              padding: '10px 16px',
              background: '#15131a',
              color: '#d9b9a4',
              border: '1px solid #d9b9a4',
              fontSize: 9.5,
              fontWeight: 600,
              letterSpacing: '.16em',
              cursor: 'pointer',
            }}
          >
            ✦ CARGAR PRUEBA: LE GARAGE
          </button>
        </div>

        <section className="admin-panel" style={{ marginTop: 18 }}>
          <h2 style={{ font: '24px var(--font-editorial)', fontWeight: 400, marginTop: 0 }}>
            {editingId ? `Editando: ${name}` : 'Nueva campaña editorial de marca'}
          </h2>

          <form className="admin-form" onSubmit={handleSave}>
            <label>
              NOMBRE DE MARCA *
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. LE GARAGE"
                required
              />
            </label>

            <label>
              UBICACIÓN EN LA REVISTA
              <select
                value={placement}
                onChange={(e) => setPlacement(e.target.value)}
              >
                {SPONSOR_PLACEMENTS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              ESTILO VISUAL (PALETA GLAMORA)
              <select
                value={creative.theme || 'dark'}
                onChange={(e) =>
                  setCreative((prev) => ({
                    ...prev,
                    theme: e.target.value as 'dark' | 'ivory',
                  }))
                }
              >
                <option value="dark">Obsidiana &amp; Oro Rosa (Lujo Nocturno)</option>
                <option value="ivory">Blanco Marfil &amp; Borgoña (Editorial Luminoso)</option>
              </select>
            </label>

            <label>
              FORMATO DEL MÓDULO
              <select
                value={creative.format || 'feature'}
                onChange={(e) =>
                  setCreative((prev) => ({
                    ...prev,
                    format: e.target.value as 'feature' | 'strip',
                  }))
                }
              >
                <option value="feature">Editorial Destacado (Imagen + Titular + Botón)</option>
                <option value="strip">Banda Compacta (Sin imagen lateral, ideal para artículos)</option>
              </select>
            </label>

            <label>
              ETIQUETA SUPERIOR (KICKER)
              <input
                value={creative.kicker || ''}
                onChange={(e) => setCreative((prev) => ({ ...prev, kicker: e.target.value }))}
                placeholder="PATROCINIO EDITORIAL · PRESENTADO POR"
              />
            </label>

            <label>
              TEXTO DEL BOTÓN (CTA)
              <input
                value={creative.ctaLabel || ''}
                onChange={(e) => setCreative((prev) => ({ ...prev, ctaLabel: e.target.value }))}
                placeholder="Ej. DESCUBRIR LE GARAGE"
              />
            </label>

            <label className="wide">
              TITULAR DE CAMPAÑA
              <input
                value={creative.headline || ''}
                onChange={(e) => setCreative((prev) => ({ ...prev, headline: e.target.value }))}
                placeholder="Ej. Ingeniería, estética y detalle en cada vehículo."
              />
            </label>

            <label className="wide">
              DESCRIPCIÓN BREVE (1–2 LÍNEAS)
              <textarea
                rows={2}
                value={creative.description || ''}
                onChange={(e) => setCreative((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Breve narrativa de marca que acompaña el titular..."
              />
            </label>

            <label className="wide">
              URL DE DESTINO (WEB, INSTAGRAM O WHATSAPP)
              <input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                type="url"
                placeholder="https://..."
              />
            </label>

            <div style={{ display: 'grid', gap: 6 }}>
              <label style={{ margin: 0 }}>
                LOGO DE LA MARCA (PNG / WEBP TRANSPARENTE)
                <input
                  value={logoUrl}
                  onChange={(e) => setLogoUrl(e.target.value)}
                  placeholder="https://... o sube un archivo abajo"
                />
              </label>
              <input
                type="file"
                accept="image/png,image/webp,image/jpeg,image/svg+xml"
                disabled={uploadingField !== null}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadSponsorAsset(f, 'logo');
                  e.target.value = '';
                }}
              />
              {uploadingField === 'logo' && <small>Subiendo logo…</small>}
            </div>

            <div style={{ display: 'grid', gap: 6 }}>
              <label style={{ margin: 0 }}>
                FOTOGRAFÍA DE CAMPAÑA (RECOMENDADO 16:10 O 4:3)
                <input
                  value={creative.bannerImage || ''}
                  onChange={(e) =>
                    setCreative((prev) => ({ ...prev, bannerImage: e.target.value }))
                  }
                  placeholder="https://... o sube una foto editorial abajo"
                />
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingField !== null}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void uploadSponsorAsset(f, 'banner');
                  e.target.value = '';
                }}
              />
              {uploadingField === 'banner' && <small>Subiendo fotografía…</small>}
            </div>

            <label>
              VIGENCIA DESDE (OPCIONAL)
              <input type="date" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </label>

            <label>
              VIGENCIA HASTA (OPCIONAL)
              <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
            </label>

            <label className="wide" style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                style={{ width: 17, height: 17 }}
              />
              <span>PUBLICAR ACTIVO INMEDIATAMENTE EN LA WEB</span>
            </label>

            <div className="wide" style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <button className="button-primary" disabled={busy}>
                {busy
                  ? 'GUARDANDO…'
                  : editingId
                    ? 'GUARDAR CAMBIOS ↗'
                    : 'CREAR CAMPAÑA PUBLICITARIA ↗'}
              </button>
              {editingId && (
                <button type="button" className="text-link" onClick={resetForm}>
                  CANCELAR EDICIÓN
                </button>
              )}
            </div>
          </form>

          {message && <p className="status" style={{ marginTop: 14 }}>{message}</p>}
        </section>

        {/* VISTA PREVIA EN VIVO DEL MÓDULO PUBLICITARIO */}
        {(name.trim() || creative.headline || creative.bannerImage) && (
          <section className="admin-panel" style={{ marginTop: 20 }}>
            <div className="eyebrow" style={{ marginBottom: 14 }}>
              VISTA PREVIA EN VIVO ({placement.toUpperCase()})
            </div>

            <div className={`sponsor-editorial-module sponsor-editorial-${previewTheme} sponsor-editorial-${previewFormat}`}>
              {creative.bannerImage && previewFormat === 'feature' && (
                <div className="sponsor-editorial-media">
                  <img src={creative.bannerImage} alt={name || 'Campaña'} />
                </div>
              )}
              <div className="sponsor-editorial-copy">
                <span className="sponsor-editorial-kicker">
                  {creative.kicker || 'PATROCINIO EDITORIAL · PRESENTADO POR'}
                </span>
                <div className="sponsor-editorial-brand">
                  {logoUrl ? (
                    <img src={logoUrl} alt={name || 'Logo'} className="sponsor-editorial-logo" />
                  ) : (
                    <span className="sponsor-editorial-brand-text">{name || 'TU MARCA'}</span>
                  )}
                </div>
                {creative.headline && (
                  <h3 className="sponsor-editorial-headline">{creative.headline}</h3>
                )}
                {creative.description && (
                  <p className="sponsor-editorial-desc">{creative.description}</p>
                )}
                <div className="sponsor-editorial-actions">
                  <span className="sponsor-editorial-cta">
                    <span>{creative.ctaLabel || `DESCUBRIR ${(name || 'MARCA').toUpperCase()}`}</span>
                    <span>↗</span>
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}

        <section className="admin-panel" style={{ marginTop: 20 }}>
          <h2 style={{ font: '24px var(--font-editorial)', fontWeight: 400, marginTop: 0 }}>
            Campañas registradas ({rows.length})
          </h2>

          <table className="admin-list">
            <thead>
              <tr>
                <th>Marca</th>
                <th>Ubicación</th>
                <th>Vigencia</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>

            <tbody>
              {rows.map((sponsor) => (
                <tr key={sponsor.id}>
                  <td>
                    <strong>{sponsor.name}</strong>
                    {campaigns[sponsor.id]?.headline && (
                      <div style={{ fontSize: 11, color: '#756b68', marginTop: 2 }}>
                        {campaigns[sponsor.id].headline}
                      </div>
                    )}
                  </td>
                  <td>{sponsor.placement}</td>
                  <td style={{ fontSize: 11 }}>
                    {sponsor.starts_at || sponsor.ends_at
                      ? `${sponsor.starts_at || 'Inicio'} → ${sponsor.ends_at || 'Indefinido'}`
                      : 'Permanente'}
                  </td>
                  <td>
                    <span
                      style={{
                        padding: '4px 8px',
                        fontSize: 9.5,
                        letterSpacing: '.1em',
                        background: sponsor.is_active ? '#15131a' : '#f1ebe4',
                        color: sponsor.is_active ? '#d9b9a4' : '#665d56',
                      }}
                    >
                      {sponsor.is_active ? 'ACTIVO' : 'INACTIVO'}
                    </span>
                  </td>
                  <td style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                    <button type="button" className="text-link" onClick={() => startEdit(sponsor)}>
                      EDITAR
                    </button>
                    <button type="button" className="text-link" onClick={() => void toggle(sponsor)}>
                      {sponsor.is_active ? 'PAUSAR' : 'ACTIVAR'}
                    </button>
                    <button type="button" className="text-link" onClick={() => void remove(sponsor)}>
                      ELIMINAR
                    </button>
                  </td>
                </tr>
              ))}

              {rows.length === 0 && (
                <tr>
                  <td colSpan={5}>Todavía no hay campañas registradas. Usa el botón &quot;CARGAR PRUEBA: LE GARAGE&quot; para crear la primera.</td>
                </tr>
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
