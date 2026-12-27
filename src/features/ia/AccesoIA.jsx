import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAviso } from '@/components/AvisoPasajero';
import PantallaCompleta from '@/components/PantallaCompleta';
import { Fila, Grupo, Interruptor } from '@/components/ui';
import { botonPrimario, botonSecundario } from '@/features/inicio/estilos';
import DocumentoLegal from '@/features/legal/DocumentoLegal';
import { FONT, KP } from '@/lib/theme';

/* «ACCESO CON INTELIGENCIA ARTIFICIAL» (27 dic 2026, regla 5.1.2(i) de Apple; docs/app-store.md, punto 7). La persona autoriza que su coach consulte sus datos de salud y sus
   entrenos con una IA. Nace apagado. Sale en dos lugares con el mismo texto: la pregunta justo después de la ventana de permisos del iPhone (`PreguntaAccesoIA`, la abre
   `ConectaReloj`) y el interruptor de Mi perfil › Inteligencia artificial, para cambiarlo. Lo hace valer el servidor (`supabase/functions/mcp/accesoIA.ts`).
   El texto, el momento y el enlace los aprobó Andrés: no se cambian sin él. «Más información» abre la Política de privacidad, que dice que la IA es de otra empresa. */
const TITULO = 'Acceso con inteligencia artificial';
const TEXTO = 'Tu coach podrá consultar tus datos de salud y entrenos con su asistente de IA.';
const NO_GUARDO = 'No se pudo guardar. Inténtalo de nuevo.';

const guarda = async (activo) => !(await supabase.rpc('pon_mi_acceso_ia', { p_activo: activo })).error;

/** ¿Hay que preguntarle? Solo si se sabe que lo tiene apagado. Si no se pudo leer (o tarda), no se pregunta: se queda como estaba y no detiene la conexión. */
export async function faltaElAccesoIA() {
  const tarde = new Promise((r) => { setTimeout(() => r({ error: 'tarde' }), 4000); });
  const { data, error } = await Promise.race([supabase.rpc('mi_acceso_ia'), tarde]);
  return !error && data === false;
}

function Texto() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      {TEXTO}{' '}
      <button type="button" onClick={() => setAbierto(true)} style={{ display: 'inline', border: 'none', background: 'none', padding: '8px 0', margin: '-8px 0', color: KP.blue, fontFamily: FONT, fontSize: 'inherit', fontWeight: 700, lineHeight: 'inherit', whiteSpace: 'nowrap', cursor: 'pointer' }}>Más información</button>
      {abierto && <DocumentoLegal cual="privacidad" parte="ia-del-coach" onVolver={() => setAbierto(false)} />}
    </>
  );
}

/** La pregunta, en el mismo lugar donde estaba la ventana del iPhone. Se contesta con un toque y no se cierra de otra forma. «No permitir» no guarda nada: ya está apagado. */
export function PreguntaAccesoIA({ alContestar }) {
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState(false);
  async function permite() {
    setGuardando(true);
    setFallo(false);
    if (await guarda(true).catch(() => false)) { alContestar(); return; }
    setGuardando(false);
    setFallo(true);
  }
  return (
    <PantallaCompleta enPortal capa="ventana" zonas="arriba" role="presentation" style={{ background: 'rgba(17,19,24,.38)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', fontFamily: FONT }}>
      <div role="dialog" aria-modal="true" aria-label={TITULO} className="tlr-entra" style={{ width: '100%', maxWidth: 520, maxHeight: '100%', overflowY: 'auto', boxSizing: 'border-box', background: '#fff', borderRadius: '26px 26px 0 0', padding: '26px 20px calc(20px + var(--zona-abajo))', textAlign: 'center' }}>
        <span aria-hidden="true" style={{ width: 58, height: 58, borderRadius: 18, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center', margin: '0 auto' }}><Sparkles size={28} /></span>
        <h2 style={{ margin: '14px 0 6px', fontSize: 22, fontWeight: 800, letterSpacing: -0.4, lineHeight: 1.15, color: KP.ink, textWrap: 'balance' }}>{TITULO}</h2>
        <p style={{ margin: '0 0 20px', fontSize: 15, fontWeight: 500, lineHeight: 1.45, color: KP.ink2, textWrap: 'pretty' }}><Texto /></p>
        {fallo && <p role="alert" style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: KP.danger }}>{NO_GUARDO}</p>}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <button type="button" className="kp-press" onClick={() => alContestar()} disabled={guardando} style={{ ...botonSecundario, minHeight: 54, borderRadius: 17, fontSize: 16, fontWeight: 800 }}>No permitir</button>
          <button type="button" className="kp-press" onClick={permite} disabled={guardando} style={botonPrimario(guardando)}>Permitir</button>
        </div>
      </div>
    </PantallaCompleta>
  );
}

/** En Mi perfil › Inteligencia artificial (solo el atleta). Mientras se lee (`null`) sale apagado y sin poder tocarse; si no se pudo leer, se queda así: nunca se enseña un valor que no se sabe. */
export function AccesoIAEnPerfil() {
  const { avisa } = useAviso();
  const [activo, setActivo] = useState(null);
  useEffect(() => {
    let vivo = true;
    supabase.rpc('mi_acceso_ia').then(({ data, error }) => { if (vivo && !error) setActivo(!!data); });
    return () => { vivo = false; };
  }, []);
  async function cambia(v) {
    setActivo(v);
    if (!(await guarda(v).catch(() => false))) { setActivo(!v); avisa(NO_GUARDO); }
  }
  return (
    <Grupo titulo="Tu coach">
      <Fila texto={TITULO} detalle={<Texto />} derecha={<Interruptor activo={!!activo} deshabilitado={activo === null} onCambio={cambia} etiqueta={TITULO} />} />
    </Grupo>
  );
}
