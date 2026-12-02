'use client';

import { useEffect, useState } from 'react';
import { SocialIcon, type SocialPlatform } from '@/components/SocialIcons';
import { supabaseBrowser } from '@/lib/supabase-browser';
import { slugifyContributorName, type ContributorProfile } from '@/lib/contributors';

type SocialLinksState = Record<SocialPlatform, string>;

type SubscriberItem = {
  email: string;
  subscribedAt: string;
};

type ContactMessageItem = {
  id: string;
  nombre: string;
  empresa: string;
  email: string;
  tipo: string;
  mensaje: string;
  createdAt: string;
};

const INITIAL_SOCIALS: SocialLinksState = {
  instagram: 'https://www.instagram.com/',
  facebook: 'https://www.facebook.com/',
  tiktok: 'https://www.tiktok.com/',
  whatsapp: 'https://wa.me/',
  linkedin: 'https://www.linkedin.com/',
};

const SOCIAL_FIELDS: {
  id: SocialPlatform;
  label: string;
  placeholder: string;
}[] = [
  {
    id: 'instagram',
    label: 'INSTAGRAM OFICIAL',
    placeholder: 'https://www.instagram.com/glamorabolivia',
  },
  {
    id: 'facebook',
    label: 'FACEBOOK OFICIAL',
    placeholder: 'https://www.facebook.com/glamorabolivia',
  },
  {
    id: 'tiktok',
    label: 'TIKTOK OFICIAL',
    placeholder: 'https://www.tiktok.com/@glamorabolivia',
  },
  {
    id: 'whatsapp',
    label: 'WHATSAPP EDITORIAL',
    placeholder: 'https://wa.me/59170000000',
  },
  {
    id: 'linkedin',
    label: 'LINKEDIN OFICIAL',
    placeholder: 'https://www.linkedin.com/company/glamora',
  },
];

export type StudioSettingsSection = 'all' | 'contributors' | 'socials' | 'inbox' | 'system';

export function AdminStudioSettingsPanel({
  section = 'all',
}: {
  section?: StudioSettingsSection;
}) {
  const [socials, setSocials] = useState<SocialLinksState>(INITIAL_SOCIALS);
  const [subscribers, setSubscribers] = useState<SubscriberItem[]>([]);
  const [contactMessages, setContactMessages] = useState<ContactMessageItem[]>([]);
  const [totalViews, setTotalViews] = useState(0);
  const [rawViews, setRawViews] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [statusMsg, setStatusMsg] = useState('');
  const [contributors, setContributors] = useState<Record<string, ContributorProfile>>({});
  const [contribForm, setContribForm] = useState<ContributorProfile>({
    slug: '',
    name: '',
    role: 'Fotografía Editorial',
    bio: '',
    instagram: '',
    linkedin: '',
    website: '',
  });
  const [contribMsg, setContribMsg] = useState('');
  const [savingContrib, setSavingContrib] = useState(false);

  useEffect(() => {
    let active = true;
    const db = supabaseBrowser();

    async function loadAll() {
      try {
        // 1. Cargar enlaces de redes guardados en Supabase
        const { data: socialRow } = await db
          .from('studio_settings')
          .select('value')
          .eq('key', 'social_links')
          .maybeSingle();

        if (active && socialRow?.value && typeof socialRow.value === 'object') {
          const v = socialRow.value as Record<string, string>;
          setSocials((prev) => ({
            instagram: v.instagram || prev.instagram,
            facebook: v.facebook || prev.facebook,
            tiktok: v.tiktok || prev.tiktok,
            whatsapp: v.whatsapp || prev.whatsapp,
            linkedin: v.linkedin || prev.linkedin,
          }));
        }

        // Cargar colaboradores guardados directamente en Supabase
        const { data: contribRow } = await db
          .from('studio_settings')
          .select('value')
          .eq('key', 'contributors')
          .maybeSingle();

        if (active && contribRow?.value && typeof contribRow.value === 'object') {
          setContributors(contribRow.value as Record<string, ContributorProfile>);
        }

        // Cargar vistas y audiencia directamente de Supabase
        const { data: viewsRow } = await db
          .from('studio_settings')
          .select('value')
          .eq('key', 'article_views')
          .maybeSingle();

        if (active && viewsRow?.value && typeof viewsRow.value === 'object') {
          const vMap = viewsRow.value as Record<string, any>;
          setRawViews(vMap);
          const sum = Object.entries(vMap).reduce(
            (acc, [k, val]) => (k.startsWith('__') ? acc : acc + (Number(val) || 0)),
            0
          );
          setTotalViews(sum);
        }

        // 2. Cargar vistas y diseños desde api
        try {
          const apiRes = await fetch('/api/studio-config');
          if (apiRes.ok) {
            const apiData = await apiRes.json();
            if (active && apiData?.articleViews && typeof apiData.articleViews === 'object') {
              setRawViews((prev) => (Object.keys(prev).length > 0 ? prev : apiData.articleViews));
              const sum = Object.entries(apiData.articleViews as Record<string, any>).reduce(
                (acc, [k, val]) => (k.startsWith('__') ? acc : acc + (Number(val) || 0)),
                0
              );
              setTotalViews((prev) => (prev > 0 ? prev : sum));
            }
            if (active && apiData?.contributors && typeof apiData.contributors === 'object') {
              setContributors(apiData.contributors as Record<string, ContributorProfile>);
            }
          }
        } catch {
          // ignore
        }

        // 3. Cargar suscriptores del newsletter directamente de Supabase
        const { data: subsData } = await db
          .from('newsletter_subscribers')
          .select('*')
          .order('subscribed_at', { ascending: false });

        if (active && Array.isArray(subsData)) {
          setSubscribers(
            subsData.map((s: any) => ({
              email: s.email,
              subscribedAt: s.subscribed_at,
            }))
          );
        }

        // 4. Cargar mensajes de contacto directamente de Supabase
        const { data: leadsData } = await db
          .from('contact_leads')
          .select('*')
          .order('created_at', { ascending: false });

        if (active && Array.isArray(leadsData)) {
          setContactMessages(
            leadsData.map((l: any) => ({
              id: l.id,
              nombre: l.name,
              empresa: l.company || '',
              email: l.email,
              tipo: l.inquiry_type || 'General',
              mensaje: l.message,
              createdAt: l.created_at,
            }))
          );
        }
      } catch (err) {
        console.error('Error cargando datos de Studio:', err);
      } finally {
        if (active) setLoadingData(false);
      }
    }

    loadAll();

    return () => {
      active = false;
    };
  }, []);

  async function handleSaveContributor(e: React.FormEvent) {
    e.preventDefault();
    const name = contribForm.name.trim();
    const slug = contribForm.slug.trim() || slugifyContributorName(name);
    if (!name || !slug) {
      setContribMsg('Escribe el nombre completo del colaborador.');
      return;
    }
    setSavingContrib(true);
    setContribMsg('');
    try {
      const db = supabaseBrowser();
      const cleanedProfile: ContributorProfile = {
        slug,
        name,
        role: (contribForm.role || 'Colaborador Editorial').trim(),
        bio: (contribForm.bio || '').trim(),
        instagram: contribForm.instagram?.trim() || undefined,
        linkedin: contribForm.linkedin?.trim() || undefined,
        website: contribForm.website?.trim() || undefined,
      };

      const { data: existingRow } = await db
        .from('studio_settings')
        .select('value')
        .eq('key', 'contributors')
        .maybeSingle();

      const currentMap: Record<string, ContributorProfile> =
        existingRow?.value && typeof existingRow.value === 'object'
          ? { ...(existingRow.value as Record<string, ContributorProfile>) }
          : { ...contributors };
      currentMap[slug] = cleanedProfile;

      const { error: supaErr } = await db.from('studio_settings').upsert({
        key: 'contributors',
        value: currentMap,
        updated_at: new Date().toISOString(),
      });

      await fetch('/api/studio-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save_contributor',
          profile: cleanedProfile,
        }),
      }).catch(() => undefined);

      if (supaErr) {
        setContribMsg(`Error al guardar en la nube: ${supaErr.message}`);
      } else {
        setContributors(currentMap);
        setContribForm({
          slug: '',
          name: '',
          role: 'Fotografía Editorial',
          bio: '',
          instagram: '',
          linkedin: '',
          website: '',
        });
        setContribMsg(`Perfil de ${name} guardado ✓ (/colaborador/${slug})`);
      }
    } catch {
      setContribMsg('Error de conexión al guardar colaborador.');
    } finally {
      setSavingContrib(false);
    }
  }

  async function handleDeleteContributor(slug: string) {
    try {
      const db = supabaseBrowser();
      const { data: existingRow } = await db
        .from('studio_settings')
        .select('value')
        .eq('key', 'contributors')
        .maybeSingle();

      const nextMap: Record<string, ContributorProfile> =
        existingRow?.value && typeof existingRow.value === 'object'
          ? { ...(existingRow.value as Record<string, ContributorProfile>) }
          : { ...contributors };
      delete nextMap[slug];

      const { error: supaErr } = await db.from('studio_settings').upsert({
        key: 'contributors',
        value: nextMap,
        updated_at: new Date().toISOString(),
      });

      await fetch('/api/studio-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_contributor', slug }),
      }).catch(() => undefined);

      if (supaErr) {
        setContribMsg(`No se pudo eliminar en la nube: ${supaErr.message}`);
      } else {
        setContributors(nextMap);
      }
    } catch {
      // ignore
    }
  }

  async function handleSaveSocials(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    try {
      const db = supabaseBrowser();
      // Guardar directamente en Supabase studio_settings
      const { error: supaErr } = await db.from('studio_settings').upsert({
        key: 'social_links',
        value: socials,
        updated_at: new Date().toISOString(),
      });

      if (supaErr) {
        console.warn('Aviso Supabase:', supaErr.message);
      }

      // Notificar también al endpoint local
      await fetch('/api/studio-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_socials', socials }),
      });

      setStatusMsg('Enlaces de redes oficiales guardados y activos en toda la revista ✓');
    } catch (err: any) {
      setStatusMsg('Error al guardar: ' + (err?.message || 'Error de conexión'));
    } finally {
      setSaving(false);
    }
  }

  async function copySubscribers() {
    if (!subscribers.length) return;
    const list = subscribers.map((s) => s.email).join(', ');
    try {
      await navigator.clipboard.writeText(list);
      setStatusMsg(`${subscribers.length} correos copiados al portapapeles ✓`);
    } catch {
      setStatusMsg('No se pudo copiar al portapapeles.');
    }
  }

  function downloadSubscribersCsv() {
    if (!subscribers.length) return;
    const rows = [
      'email,subscribed_at',
      ...subscribers.map((s) => `"${s.email.replace(/"/g, '""')}","${s.subscribedAt}"`),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `glamora-suscriptores-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`Exportado CSV con ${subscribers.length} suscriptores ✓`);
  }

  async function deleteContactMessage(id: string) {
    try {
      const db = supabaseBrowser();
      await db.from('contact_leads').delete().eq('id', id);
      await fetch('/api/studio-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_contact_message', id }),
      });
      setContactMessages((prev) => prev.filter((m) => m.id !== id));
      setStatusMsg('Mensaje archivado con éxito ✓');
    } catch {
      setStatusMsg('No se pudo archivar el mensaje.');
    }
  }

  async function resetTestMetrics() {
    if (!window.confirm('¿Confirmas reiniciar el contador de visitas de prueba a cero?')) return;
    setStatusMsg('');
    try {
      const db = supabaseBrowser();
      await db
        .from('studio_settings')
        .update({ value: {}, updated_at: new Date().toISOString() })
        .eq('key', 'article_views');

      const res = await fetch('/api/studio-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reset_test_metrics' }),
      });
      if (res.ok) {
        setTotalViews(0);
        setRawViews({});
        setStatusMsg('Contadores de visitas y audiencia restablecidos a cero ✓');
      }
    } catch {
      setStatusMsg('Error al reiniciar métricas.');
    }
  }

  async function clearTestInbox() {
    if (!window.confirm('¿Confirmas vaciar todos los mensajes de prueba recibidos en /contacto?')) return;
    setStatusMsg('');
    try {
      const db = supabaseBrowser();
      for (const msg of contactMessages) {
        await db.from('contact_leads').delete().eq('id', msg.id);
      }
      setContactMessages([]);
      setStatusMsg('Bandeja de mensajes de prueba vaciada con éxito ✓');
    } catch {
      setStatusMsg('Error al vaciar bandeja.');
    }
  }

  return (
    <section
      className="admin-panel"
      style={{ marginBottom: 28 }}
      aria-labelledby="studio-channels-heading"
    >
      {/* 1. CABECERA PRINCIPAL Y ACCESOS RÁPIDOS */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 16,
          flexWrap: 'wrap',
          marginBottom: 20,
        }}
      >
        <div>
          <div className="eyebrow">GLAMORA STUDIO · CONTROL OPERATIVO</div>
          <h2
            id="studio-channels-heading"
            style={{ font: '27px Georgia', fontWeight: 400, marginTop: 6, marginBottom: 4 }}
          >
            Redes oficiales, comunidad y bandeja de entrada
          </h2>
          <p style={{ margin: 0, color: '#756b68', fontSize: 13 }}>
            Gestiona los enlaces de redes sociales, consulta los suscriptores al Newsletter y revisa las propuestas recibidas desde /contacto.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <a
            href="/admin/social-studio"
            className="button-primary"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <span>✨</span>
            <span>SOCIAL STUDIO &amp; MARCA ↗</span>
          </a>

          <a
            href="/admin/issues"
            className="button-primary"
            style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 8 }}
          >
            <span>📖</span>
            <span>REVISTA DIGITAL (THE ISSUES) ↗</span>
          </a>
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '10px 14px',
            background: '#f2f8f3',
            border: '1px solid #cce5d2',
            color: '#1e6833',
            fontSize: 12.5,
            marginBottom: 16,
          }}
        >
          {statusMsg}
        </div>
      )}

      {/* 2. FORMULARIO DE REDES SOCIALES OFICIALES */}
      {(section === 'all' || section === 'socials') && (
      <div style={{ marginBottom: 26, paddingBottom: 22, borderBottom: '1px solid #e7ded5' }}>
        <div className="eyebrow" style={{ marginBottom: 10 }}>
          1. ENLACES DE REDES SOCIALES (HEADER &amp; FOOTER)
        </div>
        <form onSubmit={handleSaveSocials}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: 12,
              marginBottom: 14,
            }}
          >
            {SOCIAL_FIELDS.map((field) => (
              <label
                key={field.id}
                style={{
                  display: 'grid',
                  gap: 6,
                  padding: '10px 12px',
                  border: '1px solid #e7ded5',
                  background: '#fbfaf7',
                  fontSize: 10,
                  letterSpacing: '.14em',
                  color: '#5a4e48',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <SocialIcon platform={field.id} size={13} />
                  {field.label}
                </span>
                <input
                  type="url"
                  value={socials[field.id] || ''}
                  onChange={(e) =>
                    setSocials((prev) => ({ ...prev, [field.id]: e.target.value }))
                  }
                  placeholder={field.placeholder}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    border: '1px solid #dfd5cb',
                    background: '#ffffff',
                    fontSize: 12,
                    letterSpacing: 'normal',
                  }}
                />
              </label>
            ))}
          </div>

          <button type="submit" className="button-primary" disabled={saving}>
            {saving ? 'GUARDANDO REDES...' : 'GUARDAR REDES OFICIALES ↗'}
          </button>
        </form>
      </div>
      )}

      {/* 3. BANDEJA DE ENTRADA · CONSULTAS DE CONTACTO & ALIANZAS */}
      {(section === 'all' || section === 'inbox') && (
      <>
      <div style={{ marginBottom: 26, paddingBottom: 22, borderBottom: '1px solid #e7ded5' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="eyebrow">
              2. BANDEJA DE ENTRADA · CONSULTAS DESDE /CONTACTO ({contactMessages.length})
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#756b68' }}>
              Mensajes y solicitudes de publicidad enviados por marcas y lectores.
            </p>
          </div>
          {contactMessages.length > 0 && (
            <button
              type="button"
              className="text-link"
              onClick={clearTestInbox}
              style={{ color: '#711c32' }}
            >
              VACIAR MENSAJES DE PRUEBA ✕
            </button>
          )}
        </div>

        {loadingData ? (
          <p style={{ color: '#888', fontSize: 12.5 }}>Cargando consultas de contacto…</p>
        ) : contactMessages.length === 0 ? (
          <div
            style={{
              padding: '24px 20px',
              border: '1px dashed #d9cfc6',
              background: '#fbfaf8',
              textAlign: 'center',
              color: '#776e68',
              fontSize: 13,
            }}
          >
            📭 Todavía no hay consultas en la bandeja. Cuando alguien envíe un mensaje desde /contacto aparecerá aquí de inmediato.
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            {contactMessages.map((msg) => (
              <div
                key={msg.id}
                style={{
                  padding: '14px 16px',
                  border: '1px solid #e7ded5',
                  background: '#fcfbfa',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  gap: 16,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ flex: '1 1 340px' }}>
                  <div style={{ fontSize: 9.5, letterSpacing: '.16em', color: '#711c32', fontWeight: 600 }}>
                    {msg.tipo.toUpperCase()} ·{' '}
                    {new Date(msg.createdAt).toLocaleDateString('es-BO', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                  <strong style={{ display: 'block', fontSize: 15, margin: '5px 0 3px', color: '#17151a' }}>
                    {msg.nombre} {msg.empresa ? `(${msg.empresa})` : ''} —{' '}
                    <a href={`mailto:${msg.email}`} style={{ color: '#711c32', textDecoration: 'none' }}>
                      {msg.email}
                    </a>
                  </strong>
                  <p style={{ margin: '6px 0 0', fontSize: 13.5, color: '#443c37', lineHeight: 1.6 }}>
                    {msg.mensaje}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: 10, alignSelf: 'center' }}>
                  <a
                    href={`mailto:${msg.email}?subject=GLAMORA · Respuesta a tu consulta de ${encodeURIComponent(msg.tipo)}`}
                    className="button-primary"
                    style={{ fontSize: 9, padding: '7px 12px', textDecoration: 'none' }}
                  >
                    RESPONDER ✉
                  </a>
                  <button
                    type="button"
                    className="text-link"
                    onClick={() => deleteContactMessage(msg.id)}
                    style={{ color: '#711c32' }}
                  >
                    ARCHIVAR ✕
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. SUSCRIPTORES AL NEWSLETTER */}
      <div style={{ marginBottom: 26, paddingBottom: 22, borderBottom: '1px solid #e7ded5' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="eyebrow">
              3. COMUNIDAD · SUSCRIPTORES AL NEWSLETTER ({subscribers.length})
            </div>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: '#756b68' }}>
              Lectores suscritos desde el pie de página de la revista.
            </p>
          </div>
          {subscribers.length > 0 && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="button-primary"
                onClick={copySubscribers}
                style={{ fontSize: 9, padding: '7px 14px' }}
              >
                COPIAR CORREOS ({subscribers.length}) ↗
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={downloadSubscribersCsv}
                style={{ fontSize: 9, padding: '7px 14px', background: '#711c32' }}
              >
                EXPORTAR CSV ⬇
              </button>
            </div>
          )}
        </div>

        {loadingData ? (
          <p style={{ color: '#888', fontSize: 12.5 }}>Cargando suscriptores…</p>
        ) : subscribers.length === 0 ? (
          <div
            style={{
              padding: '24px 20px',
              border: '1px dashed #d9cfc6',
              background: '#fbfaf8',
              textAlign: 'center',
              color: '#776e68',
              fontSize: 13,
            }}
          >
            ✉ Aún no hay suscriptores registrados en el Newsletter.
          </div>
        ) : (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              maxHeight: 220,
              overflowY: 'auto',
              padding: '12px 14px',
              border: '1px solid #e7ded5',
              background: '#fbfaf7',
            }}
          >
            {subscribers.map((sub, i) => (
              <span
                key={`${sub.email}-${i}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 10px',
                  background: '#ffffff',
                  border: '1px solid #dfd5cb',
                  fontSize: 11.5,
                  color: '#2a2421',
                  borderRadius: 2,
                }}
              >
                <strong>{sub.email}</strong>
                <small style={{ color: '#888', fontSize: 9.5 }}>
                  {new Date(sub.subscribedAt).toLocaleDateString('es-BO')}
                </small>
              </span>
            ))}
          </div>
        )}
      </div>
      </>
      )}

      {/* 5. COLABORADORES Y CRÉDITOS ESTILO VOGUE */}
      {(section === 'all' || section === 'contributors') && (
      <div
        style={{
          marginBottom: 24,
          padding: 18,
          background: '#fbf9f6',
          border: '1px solid #dfd7ce',
        }}
      >
        <div style={{ marginBottom: 14 }}>
          <span style={{ fontSize: 9, letterSpacing: '.18em', color: '#711c32', fontWeight: 600 }}>
            COLABORADORES & CRÉDITOS EDITORIALES (ESTILO VOGUE)
          </span>
          <h3 style={{ margin: '4px 0 0', fontSize: 20, fontFamily: 'var(--font-editorial)', fontWeight: 400 }}>
            Perfiles de fotógrafos, redactores y corresponsales
          </h3>
        </div>

        <form onSubmit={handleSaveContributor} className="admin-form-grid" style={{ gap: 12 }}>
          <label>
            NOMBRE DEL COLABORADOR
            <input
              value={contribForm.name}
              onChange={(e) => setContribForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Ej. Valeria Mendoza"
            />
          </label>
          <label>
            ROL / ESPECIALIDAD
            <input
              value={contribForm.role}
              onChange={(e) => setContribForm((p) => ({ ...p, role: e.target.value }))}
              placeholder="Fotografía Editorial · Moda & Sociedad"
            />
          </label>
          <label className="admin-field-span-2">
            EXPERIENCIA Y RESEÑA EDITORIAL
            <textarea
              rows={3}
              value={contribForm.bio}
              onChange={(e) => setContribForm((p) => ({ ...p, bio: e.target.value }))}
              placeholder="Trayectoria, enfoque visual o experiencia editorial que aparecerá en su ficha pública…"
            />
          </label>
          <label>
            INSTAGRAM (OPCIONAL)
            <input
              type="url"
              value={contribForm.instagram || ''}
              onChange={(e) => setContribForm((p) => ({ ...p, instagram: e.target.value }))}
              placeholder="https://instagram.com/..."
            />
          </label>
          <label>
            LINKEDIN O PORTAFOLIO (OPCIONAL)
            <input
              type="url"
              value={contribForm.linkedin || ''}
              onChange={(e) => setContribForm((p) => ({ ...p, linkedin: e.target.value }))}
              placeholder="https://www.linkedin.com/in/..."
            />
          </label>
          <div className="admin-field-span-2" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="submit" disabled={savingContrib} className="admin-primary-btn">
              {savingContrib ? 'GUARDANDO…' : 'GUARDAR COLABORADOR'}
            </button>
            {contribMsg && <span style={{ fontSize: 12, color: '#711c32' }}>{contribMsg}</span>}
          </div>
        </form>

        {Object.values(contributors).length > 0 && (
          <div style={{ marginTop: 16, display: 'grid', gap: 8 }}>
            {Object.values(contributors).map((c) => (
              <div
                key={c.slug}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  padding: '10px 12px',
                  background: '#fff',
                  border: '1px solid #e6dfd7',
                }}
              >
                <div>
                  <strong style={{ fontSize: 13 }}>{c.name}</strong>{' '}
                  <span style={{ fontSize: 11, color: '#711c32' }}>· {c.role}</span>
                  <div style={{ fontSize: 11, color: '#6e655f', marginTop: 2 }}>
                    <a href={`/colaborador/${c.slug}`} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>
                      /colaborador/{c.slug}
                    </a>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setContribForm({ ...c })}
                    style={{ fontSize: 10, padding: '5px 9px', border: '1px solid #ccc', background: '#fff', cursor: 'pointer' }}
                  >
                    EDITAR
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteContributor(c.slug)}
                    style={{ fontSize: 10, padding: '5px 9px', border: '1px solid #e0c8ce', color: '#711c32', background: '#fff', cursor: 'pointer' }}
                  >
                    QUITAR
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}

      {/* 6. MÉTRICAS DE LECTURA, AUDIENCIA Y UBICACIÓN */}
      {(section === 'all' || section === 'system') && (() => {
        const articleEntries = Object.entries(rawViews)
          .filter(([k, v]) => !k.startsWith('__') && Number(v) > 0)
          .map(([slug, count]) => [slug, Number(count)] as [string, number])
          .sort((a, b) => b[1] - a[1]);

        const pageEntries = Object.entries(rawViews)
          .filter(([k, v]) => k.startsWith('__page:') && Number(v) > 0)
          .map(([k, count]) => [k.replace(/^__page:/, ''), Number(count)] as [string, number])
          .sort((a, b) => b[1] - a[1]);

        const totalSiteVisits =
          totalViews + pageEntries.reduce((acc, [, c]) => acc + c, 0);

        const countryEntries = Object.entries(
          (rawViews.__countries && typeof rawViews.__countries === 'object'
            ? rawViews.__countries
            : {}) as Record<string, number>
        )
          .map(([name, count]) => [name, Number(count) || 0] as [string, number])
          .filter(([, count]) => count > 0)
          .sort((a, b) => b[1] - a[1]);

        const cityEntries = Object.entries(
          (rawViews.__cities && typeof rawViews.__cities === 'object'
            ? rawViews.__cities
            : {}) as Record<string, number>
        )
          .map(([name, count]) => [name, Number(count) || 0] as [string, number])
          .filter(([, count]) => count > 0)
          .sort((a, b) => b[1] - a[1]);

        return (
          <div style={{ display: 'grid', gap: 18 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
              <div style={{ padding: '14px 16px', background: '#fbfaf7', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.16em', color: '#711c32', fontWeight: 600 }}>VISITAS TOTALES</div>
                <strong style={{ display: 'block', fontSize: 28, fontFamily: 'var(--font-editorial)', marginTop: 4 }}>{totalSiteVisits}</strong>
                <small style={{ color: '#756b68', fontSize: 11 }}>Portada, secciones y artículos</small>
              </div>
              <div style={{ padding: '14px 16px', background: '#fbfaf7', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.16em', color: '#711c32', fontWeight: 600 }}>LECTURAS DE ARTÍCULOS</div>
                <strong style={{ display: 'block', fontSize: 28, fontFamily: 'var(--font-editorial)', marginTop: 4 }}>{totalViews}</strong>
                <small style={{ color: '#756b68', fontSize: 11 }}>{articleEntries.length} artículos leídos</small>
              </div>
              <div style={{ padding: '14px 16px', background: '#fbfaf7', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.16em', color: '#711c32', fontWeight: 600 }}>PAÍSES REGISTRADOS</div>
                <strong style={{ display: 'block', fontSize: 28, fontFamily: 'var(--font-editorial)', marginTop: 4 }}>{countryEntries.length}</strong>
                <small style={{ color: '#756b68', fontSize: 11 }}>{cityEntries.length} ciudades detectadas</small>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              <div style={{ padding: 16, background: '#fff', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.18em', color: '#711c32', fontWeight: 600, marginBottom: 10 }}>
                  PAÍSES DESDE DONDE VISITAN
                </div>
                {countryEntries.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#756b68' }}>Aún no hay visitas registradas con geolocalización.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {countryEntries.slice(0, 10).map(([country, count]) => (
                      <div key={country} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid #f2ece6', paddingBottom: 6 }}>
                        <span>{country}</span>
                        <strong style={{ color: '#711c32' }}>{count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ padding: 16, background: '#fff', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.18em', color: '#711c32', fontWeight: 600, marginBottom: 10 }}>
                  CIUDADES PRINCIPALES
                </div>
                {cityEntries.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#756b68' }}>Aún no hay ciudades registradas.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {cityEntries.slice(0, 10).map(([city, count]) => (
                      <div key={city} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderBottom: '1px solid #f2ece6', paddingBottom: 6 }}>
                        <span>{city}</span>
                        <strong style={{ color: '#711c32' }}>{count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
              <div style={{ padding: 16, background: '#fff', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.18em', color: '#711c32', fontWeight: 600, marginBottom: 10 }}>
                  ARTÍCULOS MÁS LEÍDOS
                </div>
                {articleEntries.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#756b68' }}>Todavía no hay lecturas de artículos registradas.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {articleEntries.slice(0, 12).map(([slug, count]) => (
                      <div key={slug} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12.5, borderBottom: '1px solid #f2ece6', paddingBottom: 6 }}>
                        <a href={`/articulo/${slug}`} target="_blank" rel="noopener noreferrer" style={{ color: '#15131a', textDecoration: 'underline', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {slug}
                        </a>
                        <strong style={{ color: '#711c32', flexShrink: 0 }}>{count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ padding: 16, background: '#fff', border: '1px solid #e7ded5' }}>
                <div style={{ fontSize: 9, letterSpacing: '.18em', color: '#711c32', fontWeight: 600, marginBottom: 10 }}>
                  PÁGINAS Y SECCIONES VISITADAS
                </div>
                {pageEntries.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 12.5, color: '#756b68' }}>Todavía no hay visitas a portada o secciones registradas.</p>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {pageEntries.slice(0, 12).map(([pagePath, count]) => (
                      <div key={pagePath} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, borderBottom: '1px solid #f2ece6', paddingBottom: 6 }}>
                        <span>{pagePath === '/' ? 'Portada principal (/)' : pagePath}</span>
                        <strong style={{ color: '#711c32' }}>{count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div
              style={{
                padding: '14px 18px',
                border: '1px solid #e0c8ce',
                background: '#fffbfc',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 14,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <span style={{ fontSize: 9, letterSpacing: '.18em', color: '#711c32', fontWeight: 600 }}>
                  HERRAMIENTA PRE-LANZAMIENTO · MODO ESTRENO LIMPIO
                </span>
                <p style={{ margin: '3px 0 0', fontSize: 12, color: '#544649' }}>
                  Métricas registradas en el sitio: <strong>{totalSiteVisits} visitas totales</strong>. Puedes reiniciar a cero cuando lo necesites.
                </p>
              </div>
              <button
                type="button"
                onClick={resetTestMetrics}
                style={{
                  padding: '8px 14px',
                  border: '1px solid #711c32',
                  background: '#ffffff',
                  color: '#711c32',
                  fontSize: 8.5,
                  letterSpacing: '.18em',
                  cursor: 'pointer',
                }}
              >
                REINICIAR CONTADOR DE VISITAS (0) ↺
              </button>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
