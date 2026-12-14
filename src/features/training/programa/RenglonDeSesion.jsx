import { Check, CornerUpRight, Lock } from 'lucide-react';
import { aspectoDelTipo } from '@/lib/aspectoDelTipo';
import { diaConMes, textoReprogramado } from '@/lib/cambiosDeDia';
import { sinDuracion } from '@/lib/sesiones';
import { FONT, KP, NUM_STYLE, tipoDeSesion } from '@/lib/theme';

/* Los renglones de una semana, iguales dentro de un programa y en «Tu calendario» (14 dic 2026): el día a la izquierda y, por cada sesión, el ícono de su tipo en su color, su
   nombre (se corta con «…»), de quién es y cómo le fue: palomita verde si está hecha, aro gris si ya pasó sin hacerse. */

export const nombreDeLaSesion = (day) => sinDuracion(day?.name || '') || tipoDeSesion(day).label;

const redonda = { width: 20, height: 20, borderRadius: 10, boxSizing: 'border-box', flexShrink: 0, display: 'grid', placeItems: 'center' };

/** `fuente`: una de `semanaUnificada` (con `era` si el atleta la cambió de día: debajo del nombre, «Reprogramado – sáb 19»). `pasada`: su día ya pasó. `autor`: lo que va a la derecha del nombre. */
export function RenglonDeSesion({ fuente, pasada = false, autor = null, fecha = null, onClick }) {
  const { Icono, color } = aspectoDelTipo(fuente.day);
  const nombre = nombreDeLaSesion(fuente.day);
  const sinHacer = pasada && !fuente.hecha;
  const Caja = onClick ? 'button' : 'div';
  return (
    <Caja
      type={onClick ? 'button' : undefined} onClick={onClick} className={onClick ? 'kp-press' : undefined}
      aria-label={onClick ? `${nombre}${fecha ? `, ${diaConMes(fecha)}` : ''}${fuente.era ? `, ${textoReprogramado(fuente.era).toLowerCase()}` : ''}${fuente.hecha ? ', hecha' : sinHacer ? ', sin hacer' : ''}` : undefined}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 36, padding: 0, border: 'none', background: 'transparent', textAlign: 'left', fontFamily: FONT,
        cursor: onClick ? 'pointer' : 'default', touchAction: 'manipulation',
      }}
    >
      <span aria-hidden="true" style={{ display: 'grid', flexShrink: 0, color: color ?? KP.ink2 }}><Icono size={19} strokeWidth={2} /></span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15.5, fontWeight: 500, color: KP.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nombre}</span>
        {fuente.era && <span style={{ fontSize: 12.5, fontWeight: 700, color: KP.blue, marginTop: 2, ...NUM_STYLE }}>{textoReprogramado(fuente.era)}</span>}
      </span>
      {autor}
      {fuente.hecha && <span title="Hecha" style={{ ...redonda, background: KP.mint, color: '#fff' }}><Check size={12} strokeWidth={3.4} aria-hidden="true" /></span>}
      {sinHacer && <span title="Sin hacer" style={{ ...redonda, border: '2px solid #D5D9E2' }} /> /* estilo-ok: el aro de «pasó sin hacerse» (diseño aprobado) */}
    </Caja>
  );
}

/** Lo que el atleta pasó de este día a otro (solo en «Tu calendario»): tenue, con la flecha que sale y, debajo, «Reprogramado – mar 15». Tocarlo abre su hoja. */
export function RenglonQueSeFue({ day, a, onClick }) {
  const nombre = nombreDeLaSesion(day);
  const Caja = onClick ? 'button' : 'div';
  return (
    <Caja
      type={onClick ? 'button' : undefined} onClick={onClick} className={onClick ? 'kp-press' : undefined} aria-label={onClick ? `${nombre}: pasó al ${diaConMes(a)}` : undefined}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, width: '100%', minHeight: 36, padding: 0, border: 'none', background: 'transparent', textAlign: 'left', fontFamily: FONT,
        cursor: onClick ? 'pointer' : 'default', touchAction: 'manipulation',
      }}
    >
      <span aria-hidden="true" style={{ display: 'grid', flexShrink: 0, color: '#B4BAC6' }}><CornerUpRight size={18} strokeWidth={2.2} /></span>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span style={{ fontSize: 15, fontWeight: 500, color: KP.ink3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nombre}</span>
        <span style={{ fontSize: 12.5, fontWeight: 700, color: '#5B616E', marginTop: 2, ...NUM_STYLE }}>{textoReprogramado(a)}</span>
      </span>
    </Caja>
  );
}

/** «● Ana»: de quién es, con el color de su programa. */
export function DeQuien({ nombre, color }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, maxWidth: 96, fontSize: 12, fontWeight: 800, color, flexShrink: 0 }}>
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nombre}</span>
    </span>
  );
}

/** Un día: «Lun 7» (azul si es hoy) y sus sesiones a la derecha, una por renglón. */
export function DiaDeLaSemana({ clave, numero, esHoy = false, primero = false, children }) {
  return (
    <div style={{ display: 'flex', gap: 14, padding: '6px 0', boxShadow: primero ? 'none' : 'inset 0 1px 0 #F0F1F4' }}>
      <span style={{ width: 52, flexShrink: 0, fontSize: 14, fontWeight: 600, lineHeight: '36px', whiteSpace: 'nowrap', color: esHoy ? KP.blue : KP.ink3, ...NUM_STYLE }}>{clave}{numero ? ` ${numero}` : ''}</span>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>{children}</div>
    </div>
  );
}

/** Lo que un plan comprado todavía no abre: candado, su nombre y «Se abre el 14 dic». */
export function RenglonCerrado({ titulo, texto, primero = false }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 48, color: KP.ink3, boxShadow: primero ? 'none' : 'inset 0 1px 0 #F0F1F4' }}>
      <Lock size={16} strokeWidth={2.2} aria-hidden="true" style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 500, color: KP.ink2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{titulo}</span>
      <span style={{ fontSize: 13.5, fontWeight: 500, flexShrink: 0, ...NUM_STYLE }}>{texto}</span>
    </div>
  );
}
