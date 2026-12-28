import { useState } from 'react';
import { Activity, ChevronDown, Loader2 } from 'lucide-react';
import { LT, KP, FONT, NUM_STYLE, UI } from '@/lib/theme';
import { COLOR_DE_DEPORTE, ICONOS, TONOS } from './tonos';
import { DENTRO } from '@/lib/capas';

/* Las piezas chicas que comparten todas las pantallas de métricas: tarjeta, dato grande, insignia de estado, pestañas, sección con ayuda, vacío.
   Reestructura visual (15 oct 2026): tarjeta sin borde como los grupos de `components/ui`, título de sección en negro (ya no la etiqueta gris en
   mayúsculas) y los botones iguales a `components/ui/Boton`. */

/** El cuadrito con el ícono de un deporte, en su color. */
export function MosaicoDeDeporte({ deporte, size = 40 }) {
  const Icono = ICONOS[deporte] ?? Activity;
  const color = COLOR_DE_DEPORTE[deporte] ?? COLOR_DE_DEPORTE.otro;
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: size * 0.3, flexShrink: 0, display: 'grid', placeItems: 'center', background: `${color}1F`, color }}>
      <Icono size={size * 0.5} />
    </span>
  );
}

/** Una tarjeta blanca (la de siempre del sistema Kinetic). */
export function Tarjeta({ children, style, relleno = 16, ...resto }) {
  return (
    <div className="tl-tarjeta" {...resto} style={{ background: KP.surface, borderRadius: UI.rGrupo, boxShadow: UI.sombraGrupo, padding: relleno, ...style }}>
      {children}
    </div>
  );
}

/** Una cifra grande con su unidad y su rótulo: «142 lpm · FC media». */
export function Dato({ valor, unidad, etiqueta, color = LT.text, grande = false }) {
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 4, color, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.05, ...NUM_STYLE }}>
        <span style={{ fontSize: grande ? 30 : 22 }}>{valor}</span>
        {unidad && <span style={{ fontSize: grande ? 14 : 12.5, fontWeight: 700, color: LT.text2, letterSpacing: 0 }}>{unidad}</span>}
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: LT.text2, marginTop: 4 }}>{etiqueta}</div>
    </div>
  );
}

/** Un tiempo con las unidades chicas pegadas al número: «4 h 33 min». Nunca se parte en dos renglones, por angosta que sea la tarjeta. */
export function TiempoGrande({ seg, tamano = 30 }) {
  const s = Math.round(seg);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const unidad = (t) => <span style={{ fontSize: tamano * 0.45, fontWeight: 700, color: LT.text2, letterSpacing: 0, margin: '0 4px 0 2px' }}>{t}</span>;
  if (s < 60) return <span style={{ whiteSpace: 'nowrap' }}>{s}{unidad('s')}</span>;
  return (
    <span style={{ whiteSpace: 'nowrap' }}>
      {h > 0 && <>{h}{unidad('h')}</>}
      {(h === 0 || m > 0) && <>{h > 0 ? String(m).padStart(2, '0') : m}{unidad('min')}</>}
    </span>
  );
}

/** Una insignia de estado: «Atención», «Entrenando fuerte»… con su tono. */
export function Insignia({ tono = 'neutro', children, icono: Icono }) {
  const t = TONOS[tono] ?? TONOS.neutro;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 999, background: t.soft, color: t.c, fontSize: 12.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
      {Icono && <Icono size={13} strokeWidth={2.6} />}{children}
    </span>
  );
}

/**
 * LAS PESTAÑAS DE ARRIBA (canvas «Pestañas pulidas», 12 dic 2026): ícono y título, y un fondo azul que se desliza a la elegida. `items`: `[{ id, titulo, icono }]`.
 * Las letras blancas son una segunda capa recortada al mismo fondo: al deslizarse, cada letra cambia de color justo cuando el azul pasa por ella.
 */
export function Pestanas({ items, valor, onChange, etiqueta }) {
  const n = items.length;
  const i = Math.max(0, items.findIndex((it) => it.id === valor));
  const columnas = { display: 'grid', gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` };
  const letreros = (color) => items.map(({ id, titulo, icono: Icono }) => (
    <span key={id} className="tl-pestana" style={{ color }}>
      <Icono size={20} strokeWidth={2.2} /><span>{titulo}</span>
    </span>
  ));
  const alTeclear = (e) => {
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const j = (i + paso + n) % n;
    onChange(items[j].id);
    e.currentTarget.querySelectorAll('[role="tab"]')[j]?.focus();
  };
  return (
    <div className="tl-pestanas">
      <style>{ESTILO_DE_PESTANAS}</style>
      <div role="tablist" aria-label={etiqueta} onKeyDown={alTeclear} style={{ position: 'relative', ...columnas, background: KP.surface, borderRadius: UI.rGrupo, boxShadow: UI.sombraGrupo }}>
        {items.map((it) => (
          <button
            key={it.id} type="button" role="tab" data-recorrido={`met-${it.id}`} aria-selected={it.id === valor} aria-label={it.titulo} tabIndex={it.id === valor ? 0 : -1} onClick={() => onChange(it.id)}
            style={{ position: 'relative', zIndex: DENTRO.medio, minHeight: 58, border: 'none', background: 'transparent', borderRadius: UI.rGrupo, cursor: 'pointer', touchAction: 'manipulation' }}
          />
        ))}
        <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...columnas }}>{letreros('#4B5160')}</div>
        <div
          aria-hidden="true" className="tl-pestanas-azul"
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...columnas, background: KP.blue, borderRadius: UI.rGrupo, clipPath: `inset(0 ${((n - 1 - i) * 100) / n}% 0 ${(i * 100) / n}% round ${UI.rGrupo}px)` }}
        >
          {letreros('#fff')}
        </div>
      </div>
    </div>
  );
}
// Angosta (teléfono): el título debajo del ícono, para que las cuatro quepan enteras.
const ESTILO_DE_PESTANAS = `
.tl-pestanas{container-type:inline-size}
.tl-pestana{display:flex;align-items:center;justify-content:center;gap:8px;min-width:0;padding:0 6px;font-size:15.5px;font-weight:700;letter-spacing:-0.01em;white-space:nowrap}
.tl-pestanas-azul{transition:clip-path 280ms cubic-bezier(0.23,1,0.32,1)}
@container (max-width:520px){.tl-pestana{flex-direction:column;gap:3px;font-size:12.5px}}
@media (prefers-reduced-motion:reduce){.tl-pestanas-azul{transition-duration:0ms}}
`;

/** Algo no cargó (sin señal): qué falta, en una frase, y «Reintentar». Lo demás de la pantalla sigue. */
export function AvisoDeFallo({ texto, onClick }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px 10px 14px', borderRadius: 14, background: KP.amberSoft, color: '#7a3d00', fontSize: 13.5, fontWeight: 600, lineHeight: 1.4 }}>
      <span style={{ flex: 1, minWidth: 0 }}>{texto}</span>
      {onClick && (
        <button type="button" onClick={onClick} className="kp-press" style={{ minHeight: 36, padding: '0 12px', borderRadius: 10, border: 'none', background: '#fff', color: LT.text, fontFamily: FONT, fontSize: 13.5, fontWeight: 700, cursor: 'pointer', flexShrink: 0, touchAction: 'manipulation' }}>Reintentar</button>
      )}
    </div>
  );
}

/**
 * Una sección con título y, si hace falta, su ayuda en una frase («¿Qué significa?»), plegada: no estorba a quien ya lo sabe y está a un toque de quien no.
 */
export function Seccion({ titulo, ayuda, derecha, children, style }) {
  const [abierta, setAbierta] = useState(false);
  return (
    <section style={{ marginTop: 22, ...style }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <h3 style={{ margin: '0 4px', flex: 1, minWidth: 0, fontSize: 16, fontWeight: 700, color: LT.text }}>{titulo}</h3>
        {derecha}
        {ayuda && (
          <button
            type="button" onClick={() => setAbierta((a) => !a)} aria-expanded={abierta}
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3, fontFamily: FONT, fontSize: 12.5, fontWeight: 700, color: LT.blue, padding: '4px 0', touchAction: 'manipulation' }}
          >
            ¿Qué significa? <ChevronDown size={14} style={{ transform: abierta ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s' }} />
          </button>
        )}
      </div>
      {ayuda && abierta && (
        <div style={{ marginBottom: 12, padding: '12px 14px', borderRadius: 14, background: KP.blueSoft, color: LT.text, fontSize: 14, lineHeight: 1.5, fontWeight: 500 }}>{ayuda}</div>
      )}
      {children}
    </section>
  );
}

/** Lo que se ve cuando todavía no hay nada que mostrar: un ícono, qué pasa y qué hacer. */
export function EstadoVacio({ icono: Icono, titulo, texto, children }) {
  return (
    <div style={{ textAlign: 'center', padding: '36px 18px', color: LT.text2 }}>
      <span style={{ width: 56, height: 56, borderRadius: 18, display: 'inline-grid', placeItems: 'center', background: KP.blueSoft, color: LT.blue, marginBottom: 14 }}>
        <Icono size={26} />
      </span>
      <div style={{ fontSize: 17, fontWeight: 800, color: LT.text, marginBottom: 6 }}>{titulo}</div>
      {texto && <div style={{ fontSize: 14.5, lineHeight: 1.5, fontWeight: 500, maxWidth: 420, margin: '0 auto 16px' }}>{texto}</div>}
      {children}
    </div>
  );
}

/** El indicador de «cargando» con su texto. */
export function Cargando({ texto = 'Cargando…' }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 40, color: LT.text2, fontWeight: 600, fontSize: 14 }}>
      <Loader2 size={18} className="spin" /> {texto}
    </div>
  );
}

/** Un botón de la hoja: `principal` (azul), o de borde. */
export function Boton({ children, onClick, principal = false, icono: Icono, disabled = false, pequeno = false, ancho = false, type = 'button' }) {
  return (
    <button
      type={type} onClick={onClick} disabled={disabled} className="kp-press"
      style={{
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: pequeno ? 40 : 50, padding: pequeno ? '0 14px' : '0 20px', borderRadius: pequeno ? 12 : UI.rBoton, cursor: disabled ? 'default' : 'pointer',
        fontFamily: FONT, fontSize: pequeno ? 14.5 : 16, fontWeight: 700, width: ancho ? '100%' : undefined, touchAction: 'manipulation', opacity: disabled ? 0.5 : 1,
        border: 'none', color: principal ? '#fff' : LT.text,
        background: principal ? KP.blue : UI.relleno, boxShadow: principal ? '0 8px 20px rgba(30,64,224,0.22)' : 'none',
      }}
    >
      {Icono && <Icono size={pequeno ? 16 : 18} />}{children}
    </button>
  );
}

/** Una barra que se queda pegada al borde de abajo de la hoja mientras se desplaza (los botones de «Guardar»), de borde a borde. */
export function BarraFija({ children }) {
  return (
    <div
      style={{
        position: 'sticky', bottom: 'calc(var(--hoja-pb, 20px) * -1)', zIndex: DENTRO.medio, display: 'flex', gap: 10, flexWrap: 'wrap',
        margin: '16px calc(var(--hoja-px, 18px) * -1) calc(var(--hoja-pb, 20px) * -1)', padding: '12px var(--hoja-px, 18px) calc(14px + var(--zona-abajo))',
        background: LT.bg, borderTop: `1px solid ${KP.line}`,
      }}
    >
      {children}
    </div>
  );
}
