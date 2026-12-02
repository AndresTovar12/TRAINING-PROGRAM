import { Fragment, useEffect, useState } from 'react';
import { ArrowRight, Clock3, NotebookPen } from 'lucide-react';
import { FONT, LT, NUM_STYLE } from '@/lib/theme';
import { textoDeAvance } from '@/lib/enQueVas';

/**
 * EN QUÉ SERIE VAS, CON CÍRCULOS (1 dic 2026, «ARREGLOS AL ENTRENAR»; dibujo de referencia con los 4 arreglos).
 *
 * Andrés: «al tocar ✓ casi no se nota que cambiaste de serie» y «las rayitas confunden: la de la serie actual se pinta llena, igual que una hecha; en la
 * serie 1 parece que ya la terminaste». Ahora UNA sola pieza para todas las pantallas (Gym, técnica, híbrido, intervalos, carrera):
 *   · arriba, lo de siempre: «Serie» chico, el número grande, «de 3»;
 *   · abajo, círculos unidos por una línea: hecha = llena con ✓; la de ahora = más grande, blanca, con anillo y halo; falta = contorno gris con su número;
 *   · debajo, una línea chica: «Faltan 3», «1 hecha · faltan 2», «Última serie».
 * Por tiempo (`parte`, 0 a 1), el anillo de la de ahora se llena como reloj. De 7 a 12, puntos sin número; más de 12, una barra con marcador.
 *
 * EL CAMBIO SE NOTA (arreglo 2): al pasar de la serie 1 a la 2, todo a la vez en 0.25 s y sin rebote (pasa muchas veces): el anillo se vuelve ✓, la
 * línea se pinta, la siguiente crece y el número rueda. Solo `transform` y `opacity`. Con «reducir movimiento», un fundido corto (ver index.css, `eqv-`).
 * Como cada paso es otra pantalla (se monta de nuevo), lo último que se vio se recuerda un instante (`memoria`) para saber si se acaba de avanzar.
 */

// Lo último que se vio (rótulo, total y número). Al dejar de verse se olvida en 2.5 s: volver más tarde no anima nada.
let memoria = null;

function useCambio(llave, n) {
  const [visto, setVisto] = useState(() => ({ llave, n, anim: !!memoria && memoria.llave === llave && memoria.n === n - 1 }));
  // Misma pantalla, otro número (el número cambió sin desmontarse): se anima si avanzó uno.
  if (visto.llave !== llave || visto.n !== n) setVisto({ llave, n, anim: visto.llave === llave && visto.n === n - 1 });
  // Lo que está a la vista se recuerda; al irse (otra pantalla, otro número), se olvida en 2.5 s. La pantalla nueva lee la memoria ANTES de que la vieja se
  // desmonte, así que ve el número de la de antes.
  useEffect(() => {
    const m = { llave, n };
    memoria = m;
    return () => { setTimeout(() => { if (memoria === m) memoria = null; }, 2500); };
  }, [llave, n]);
  return visto.anim && visto.llave === llave && visto.n === n;
}

const mezcla = (c, pct, con = 'transparent') => `color-mix(in srgb, ${c} ${pct}%, ${con})`;

/** La palomita blanca de una hecha. */
function Palomita({ tam = 13, color = '#fff' }) {
  return (
    <svg viewBox="0 0 24 24" width={tam} height={tam} aria-hidden="true">
      <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke={color} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * `rotulo` «Serie» | «Vuelta» | «Sprint» | «Tramo», `n` la de ahora, `de` cuántas. `extra` («serie 1 de 3» en unos sprints) va debajo en vez de «Faltan…».
 * `color` el de la sesión; `oscura` la pantalla negra (cardio); `grande` letras más grandes (técnica, el teléfono en el piso); `centrada`; `parte` (0 a 1)
 * lo que lleva la de ahora si es por tiempo. `compacto`: solo los círculos (las filas de «Ver todo»).
 */
export function IndicadorDeSeries({ rotulo = 'Serie', n, de, extra = '', color = null, oscura = false, grande = false, centrada = false, parte = null, compacto = false }) {
  const animar = useCambio(`${rotulo}|${de}`, n);
  if (!(de > 1) || !(n >= 1)) return null;
  const c = color || LT.blue;
  const t = {
    tenue: oscura ? '#9AA0AE' : '#6B6585',
    fuerte: oscura ? '#fff' : LT.text,
    pista: oscura ? '#2C2E35' : 'rgba(17,19,24,.12)',
    borde: oscura ? 'rgba(255,255,255,.2)' : 'rgba(17,19,24,.14)',
    numero: oscura ? '#6E7380' : '#9A95AD',
    fondo: oscura ? '#15161A' : '#fff',
    pie: oscura ? '#8A8F9C' : '#8C86A3',
  };
  const avance = extra ? extra.charAt(0).toUpperCase() + extra.slice(1) : textoDeAvance(rotulo, n, de);
  const fila = { display: 'flex', alignItems: 'center', justifyContent: centrada ? 'center' : 'flex-start', width: '100%' };
  return (
    <div
      data-en-que-vas="" className="eqv" role="group" aria-label={`${rotulo} ${n} de ${de}${avance ? `. ${avance}` : ''}`}
      style={{ fontFamily: FONT, display: 'flex', flexDirection: 'column', alignItems: centrada ? 'center' : 'stretch', width: '100%', minWidth: 0 }}
    >
      {!compacto && (
        <div aria-hidden="true" style={{ display: 'flex', alignItems: 'baseline', gap: 5, justifyContent: centrada ? 'center' : 'flex-start', ...NUM_STYLE }}>
          <span style={{ fontSize: grande ? 17 : 14, fontWeight: 700, color: t.tenue }}>{rotulo}</span>
          <NumeroQueRueda n={n} animar={animar} tam={grande ? 34 : 27} color={t.fuerte} />
          <span style={{ fontSize: grande ? 17 : 14, fontWeight: 700, color: t.tenue }}>de {de}</span>
        </div>
      )}
      <div aria-hidden="true" style={{ marginTop: compacto ? 0 : 10, width: '100%' }}>
        {de <= 4 && <Circulos n={n} de={de} c={c} t={t} parte={parte} animar={animar} fila={fila} />}
        {de > 4 && de <= 6 && (
          <>
            {/* 5 o 6 caben como círculos casi siempre; en una tarjeta angosta (al lado del video), puntos (ver `.eqv-*` en index.css). */}
            <div className="eqv-pref"><Circulos n={n} de={de} c={c} t={t} parte={parte} animar={animar} fila={fila} /></div>
            <div className="eqv-alt"><Puntos n={n} de={de} c={c} t={t} animar={animar} fila={fila} /></div>
          </>
        )}
        {de > 6 && de <= 12 && <Puntos n={n} de={de} c={c} t={t} animar={animar} fila={fila} />}
        {de > 12 && <Barra n={n} de={de} c={c} t={t} parte={parte} centrada={centrada} />}
      </div>
      {!compacto && avance && (
        <div style={{ fontSize: grande ? 13.5 : 12, fontWeight: 700, color: t.pie, marginTop: 8, textAlign: centrada ? 'center' : 'left', ...NUM_STYLE }}>{avance}</div>
      )}
    </div>
  );
}

/** El número grande: al avanzar, el de antes sale hacia arriba y el nuevo entra desde abajo. */
function NumeroQueRueda({ n, animar, tam, color }) {
  return (
    <span style={{ display: 'inline-grid', overflow: 'hidden', lineHeight: 1, fontSize: tam, fontWeight: 900, letterSpacing: -0.6, color }}>
      {animar && <span key={`s${n}`} className="eqv-num-sale" style={{ gridArea: '1 / 1' }}>{n - 1}</span>}
      <span key={`e${n}`} className={animar ? 'eqv-num-entra' : undefined} style={{ gridArea: '1 / 1' }}>{n}</span>
    </span>
  );
}

/** Hasta 6: círculos con número unidos por una línea. */
function Circulos({ n, de, c, t, parte, animar, fila }) {
  return (
    <div style={fila}>
      {Array.from({ length: de }, (_, i) => (
        <Fragment key={i}>
          {i > 0 && <Linea pintada={i <= n - 1} animar={animar && i === n - 1} c={c} t={t} />}
          {i < n - 1 && (
            <span key={`h${n}`} className={animar && i === n - 2 ? 'eqv-hecha-anim' : undefined}
              style={{ width: 26, height: 26, borderRadius: '50%', background: c, display: 'grid', placeItems: 'center', flex: 'none' }}>
              <Palomita />
            </span>
          )}
          {i === n - 1 && <Actual n={n} c={c} t={t} parte={parte} animar={animar} />}
          {i > n - 1 && (
            <span style={{ width: 26, height: 26, borderRadius: '50%', border: `2px solid ${t.borde}`, boxSizing: 'border-box', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 800, color: t.numero, flex: 'none' }}>
              {i + 1}
            </span>
          )}
        </Fragment>
      ))}
    </div>
  );
}

/** La línea entre dos círculos: del color hasta la de ahora, gris después. La que se acaba de pintar crece de izquierda a derecha. */
function Linea({ pintada, animar, c, t }) {
  return (
    <span style={{ flex: 1, minWidth: 6, maxWidth: 40, height: 3, borderRadius: 2, margin: '0 4px', background: t.pista, overflow: 'hidden' }}>
      {pintada && <span className={animar ? 'eqv-linea-anim' : undefined} style={{ display: 'block', height: '100%', background: c, transformOrigin: 'left center' }} />}
    </span>
  );
}

/** La de ahora: 36 pt, blanca, anillo de 3 pt del color y halo suave (13 %). Por tiempo, el anillo se llena como reloj. */
function Actual({ n, c, t, parte, animar }) {
  const r = 15;
  const largo = 2 * Math.PI * r;
  const lleno = parte === null || parte === undefined ? 1 : Math.max(0, Math.min(1, parte));
  return (
    <span key={`a${n}`} className={animar ? 'eqv-actual-anim' : undefined}
      style={{ position: 'relative', width: 36, height: 36, borderRadius: '50%', display: 'grid', placeItems: 'center', flex: 'none', boxShadow: `0 0 0 5px ${mezcla(c, 13)}` }}>
      <svg viewBox="0 0 36 36" width="36" height="36" style={{ position: 'absolute', inset: 0 }}>
        <circle cx="18" cy="18" r={r} fill={t.fondo} stroke={mezcla(c, 20)} strokeWidth="3" />
        <circle cx="18" cy="18" r={r} fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${largo * lleno} ${largo}`} transform="rotate(-90 18 18)" />
      </svg>
      <b style={{ position: 'relative', fontSize: 15, fontWeight: 900, color: c, ...NUM_STYLE }}>{n}</b>
    </span>
  );
}

/** De 7 a 12: puntos de 11 pt sin número; la de ahora, 15 pt con anillo. */
function Puntos({ n, de, c, t, animar, fila }) {
  return (
    <div style={{ ...fila, gap: 6 }}>
      {Array.from({ length: de }, (_, i) => {
        if (i < n - 1) return <span key={`p${i}.${n}`} className={animar && i === n - 2 ? 'eqv-hecha-anim' : undefined} style={{ width: 11, height: 11, borderRadius: '50%', background: c, flex: 'none' }} />;
        if (i === n - 1) {
          return (
            <span key={`a${n}`} className={animar ? 'eqv-actual-anim' : undefined}
              style={{ width: 15, height: 15, borderRadius: '50%', border: `3px solid ${c}`, background: t.fondo, boxSizing: 'border-box', boxShadow: `0 0 0 4px ${mezcla(c, 13)}`, flex: 'none' }} />
          );
        }
        return <span key={`f${i}`} style={{ width: 11, height: 11, borderRadius: '50%', background: t.pista, flex: 'none' }} />;
      })}
    </div>
  );
}

/** Más de 12 (intervalos hasta 30): una barra que se llena, con un marcador con borde en la de ahora. */
function Barra({ n, de, c, t, parte, centrada }) {
  const lleva = (n - 1 + (parte ?? 0)) / de;
  return (
    <div style={{ position: 'relative', height: 8, borderRadius: 4, background: t.pista, width: centrada ? 'min(100%, 260px)' : '100%', margin: centrada ? '4px auto' : '4px 0' }}>
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(lleva * 100).toFixed(1)}%`, borderRadius: 4, background: c }} />
      <span style={{ position: 'absolute', top: -4, height: 16, minWidth: 10, width: `${(100 / de).toFixed(1)}%`, left: `${(((n - 1) / de) * 100).toFixed(1)}%`, borderRadius: 6, border: `3px solid ${c}`, background: t.fondo, boxSizing: 'border-box' }} />
    </div>
  );
}

/**
 * Las letras de una bi-serie, tri-serie o circuito (las de `serieALaVista`): `[{ letra, nombre, estado: 'hecho' | 'actual' | 'pendiente' }]`.
 * Hecho = fondo del color suave con ✓; ahora = blanca con borde del color y su letra; pendiente = gris.
 */
export function LetrasDeLaSerie({ letras, color = null }) {
  if (!letras?.length) return null;
  const c = color || LT.blue;
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontFamily: FONT }}>
      {letras.map((l) => {
        const hecho = l.estado === 'hecho';
        const ahora = l.estado === 'actual';
        return (
          <span key={l.letra} style={{
            display: 'inline-flex', alignItems: 'center', gap: 6, borderRadius: 10, padding: '5px 9px 5px 5px', fontSize: 12.5, fontWeight: 800, maxWidth: '100%',
            background: hecho ? mezcla(c, 8) : ahora ? '#fff' : 'rgba(17,19,24,.05)', color: hecho ? c : ahora ? LT.text : '#9A95AD',
            boxShadow: ahora ? `0 0 0 2px ${c}` : 'none',
          }}>
            <i style={{
              fontStyle: 'normal', width: 20, height: 20, borderRadius: 6, display: 'grid', placeItems: 'center', fontSize: 11, flex: 'none',
              background: hecho ? c : ahora ? mezcla(c, 13) : 'rgba(17,19,24,.1)', color: ahora ? c : '#6B6585',
            }}>
              {hecho ? <Palomita /> : l.letra}
            </i>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.nombre}</span>
          </span>
        );
      })}
    </div>
  );
}

// Caminar y trotar no vienen en la librería de íconos: son los del dibujo de referencia (mismo trazo que los de lucide).
const Persona = ({ trota = false, size = 15 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {trota
      ? <><circle cx="15" cy="4" r="2" /><path d="M8 12l3-4 4 2 2 4M11 8l-2 6 4 2-2 6M9 14l-5 1" /></>
      : <><circle cx="13" cy="4" r="2" /><path d="M11 8l-2 6 3 2v5M11 8l3 3 3 1M9 14l-2 7" /></>}
  </svg>
);
const ICONO_DEL_DESCANSO = {
  camina: (p) => <Persona {...p} />, trota: (p) => <Persona trota {...p} />, tiempo: Clock3, recuperar: Clock3, directo: ArrowRight,
};

/**
 * EL DESCANSO CON SU PROPIA FORMA (arreglo 3): una pastilla blanca bajo los círculos con su ícono («Regreso trotando», «Descanso de 30 s», «Sin descanso:
 * sigue directo»). Antes era texto gris igual a la nota del coach. `descanso` sale de `descansoDelPaso` (lib/enQueVas.js).
 */
export function PastillaDeDescanso({ descanso, color = null }) {
  if (!descanso) return null;
  const c = color || LT.blue;
  const Icono = ICONO_DEL_DESCANSO[descanso.tipo] ?? Clock3;
  return (
    <span data-descanso-del-paso={descanso.tipo} style={{
      display: 'inline-flex', alignItems: 'center', gap: 7, background: '#fff', borderRadius: 14, padding: '6px 12px 6px 6px', boxShadow: '0 1px 3px rgba(0,0,0,.06)',
      fontFamily: FONT, maxWidth: '100%',
    }}>
      <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: 9, display: 'grid', placeItems: 'center', background: mezcla(c, 12), color: c, flex: 'none' }}>
        <Icono size={15} strokeWidth={2.4} />
      </span>
      <span style={{ fontSize: 13.5, fontWeight: 800, color: '#3D3833' }}>{descanso.texto}</span>
    </span>
  );
}

/**
 * LA NOTA DEL COACH, COMO MENSAJE (arreglo 4): tarjeta blanca a la izquierda, un círculo del color con el ícono de nota, «NOTA DEL COACH» chico y el texto.
 * `titulo`: de quién es («Nota de Carlos»); sin él, «Nota del coach». `children`: el texto (así la pantalla de Gym conserva su recorte y «Ver la nota completa»).
 */
export function NotaDelCoach({ titulo = null, color = null, children }) {
  const c = color || LT.blue;
  return (
    <div data-nota-del-coach="" style={{ background: '#fff', borderRadius: 14, padding: '10px 12px', display: 'flex', gap: 10, alignItems: 'flex-start', fontFamily: FONT, textAlign: 'left', boxShadow: '0 1px 3px rgba(17,19,24,.05)' }}>
      <span aria-hidden="true" style={{ width: 26, height: 26, borderRadius: '50%', background: c, color: '#fff', display: 'grid', placeItems: 'center', flex: 'none' }}>
        <NotebookPen size={14} strokeWidth={2.4} />
      </span>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ fontSize: 10.5, fontWeight: 800, color: '#8A7F76', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{titulo || 'Nota del coach'}</div>
        <div style={{ marginTop: 2, color: '#3D3833' }}>{children}</div>
      </div>
    </div>
  );
}
