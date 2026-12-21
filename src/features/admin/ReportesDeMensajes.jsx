import { useEffect, useState } from 'react';
import { Flag, Loader2 } from 'lucide-react';
import { T, KP, FONT, UI } from '@/lib/theme';
import { leeReportes } from '@/lib/mensajesApi';
import { leeReportesDeVitrina } from '@/lib/tiendaApi';
import { supabase } from '@/lib/supabase';
import { useEnBanda } from '@/components/ui';

/* REPORTES, solo para el dueño (24 oct 2026 los de Mensajes; 21 dic 2026 los de la vitrina: planes y páginas de coaches que se ven en Explorar). Apple pide (regla 1.2) que quien
   ve contenido de otra persona pueda reportarlo y que alguien lo revise. Cada reporte guarda una copia de lo que se veía (por si se borra o cambia) y quién reportó. Solo se lee:
   no hay botón de «atendido» a propósito (la base no permite actualizar filas; el estado se lleva por fuera). Un plan se quita desde Profesionales → «Suspender la vitrina». */

const fecha = (f) => new Date(f).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function ReportesDeMensajes() {
  const enBanda = useEnBanda();
  const [filas, setFilas] = useState(null);
  const [nombres, setNombres] = useState({});
  const [error, setError] = useState(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      // Cada lista por su lado: si una no se puede leer, la otra se enseña y el error se dice.
      const [mensajes, vitrina] = await Promise.allSettled([leeReportes(), leeReportesDeVitrina()]);
      const lista = [
        ...(mensajes.value ?? []).map((r) => ({ ...r, de: 'mensaje' })),
        ...(vitrina.value ?? []).map((r) => ({ ...r, de: 'vitrina' })),
      ].sort((a, b) => new Date(b.creado_en) - new Date(a.creado_en));
      const fallo = [mensajes, vitrina].find((x) => x.status === 'rejected');
      if (vivo && fallo) setError(fallo.reason?.message ?? 'No se pudieron leer todos los reportes');
      const ids = [...new Set(lista.flatMap((r) => [r.reportado_por, r.atleta_id, r.profesional_id]).filter(Boolean))];
      const { data } = ids.length ? await supabase.from('profiles').select('id, full_name, username').in('id', ids) : { data: [] };
      if (!vivo) return;
      setNombres(Object.fromEntries((data ?? []).map((p) => [p.id, p.full_name || p.username])));
      setFilas(lista);
    })();
    return () => { vivo = false; };
  }, []);

  const nombre = (id) => nombres[id] ?? 'alguien';
  const que = (r) => (r.de === 'mensaje' ? 'un mensaje' : r.copia?.titulo ? `el plan «${r.copia.titulo}»` : 'la página de un coach');
  const donde = (r) => (r.de === 'mensaje'
    ? `Conversación: ${nombre(r.atleta_id)} · ${nombre(r.profesional_id)}`
    : `De ${r.copia?.nombre || 'un coach'} · @${r.copia?.usuario ?? ''}${r.copia?.slug ? `/${r.copia.slug}` : ''}`);
  const texto = (r) => (r.de === 'mensaje' ? r.copia_del_mensaje : (r.copia?.titulo ? r.copia?.descripcion : r.copia?.bio) || 'No tiene descripción.');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT, maxWidth: 720, margin: '0 auto' }}>
      {!enBanda && <div style={{ fontSize: 22, fontWeight: 800, color: T.text }}>Reportes</div>}
      <div style={{ fontSize: 14.5, fontWeight: 600, color: T.text2 }}>Lo que las personas reportaron en Mensajes y en Explorar. Lo más nuevo, primero.</div>
      {error && <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: KP.dangerSoft, color: KP.danger, fontSize: 14, fontWeight: 700 }}>{error}</div>}
      {!filas && <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text2, fontWeight: 600 }}><Loader2 size={16} className="spin" /> Cargando…</div>}
      {filas && filas.length === 0 && !error && (
        <div style={{ padding: '28px 16px', textAlign: 'center', borderRadius: 18, background: UI.relleno, color: T.text2, fontWeight: 700, fontSize: 15 }}>Nadie ha reportado nada.</div>
      )}
      {(filas ?? []).map((r) => (
        <div key={`${r.de}-${r.id}`} style={{ background: KP.surface, borderRadius: 18, padding: '14px 16px', boxShadow: KP.shCard, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13.5, fontWeight: 800, color: T.text }}>
            <Flag size={15} color={KP.danger} style={{ flexShrink: 0, marginTop: 2 }} /> <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{nombres[r.reportado_por] ?? 'Alguien'} reportó {que(r)}</span>
            <span style={{ marginLeft: 'auto', fontWeight: 600, color: T.text3, flexShrink: 0 }}>{fecha(r.creado_en)}</span>
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 600, color: T.text3, overflowWrap: 'anywhere' }}>{donde(r)}</div>
          <div style={{ fontSize: 15, fontWeight: 500, color: T.text, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: UI.relleno, borderRadius: 12, padding: '10px 12px' }}>{texto(r)}</div>
          {r.motivo && <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text2 }}>Motivo: {r.motivo}</div>}
        </div>
      ))}
    </div>
  );
}
