import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRight, Clock3, NotebookPen } from 'lucide-react';
import { FONT, LT, NUM_STYLE } from '@/lib/theme';
import { avisoDeHecha, textoDeAvance } from '@/lib/enQueVas';
import { medidasDeCirculos } from '@/lib/circulosDeSeries';
import { DENTRO } from '@/lib/capas';

/**
 * EN QUÉ SERIE VAS, CON CÍRCULOS. Primera vuelta el 1 dic 2026; SEGUNDA VUELTA el 2 dic (Andrés lo revisó en tres iPhone: con video de pie la tarjeta va
 * angosta y los círculos se salían; ejemplo aprobado: https://claude.ai/artifact/Bdi3nZWZq2iubkn1Jjxa12).
 *
 *   · Todos los círculos del MISMO tamaño (26 pt × `--k`) y sin número: el número va grande arriba. La serie de ahora se marca con un ANILLO aparte (y su
 *     relleno suave), así la fila no cambia de tamaño. Hecha = llena con ✓; falta = contorno gris.
 *   · La pieza mide el ancho que le toca DE VERDAD (ResizeObserver) y elige con `medidasDeCirculos` (lib/circulosDeSeries.js): 26 pt, 22, y si no caben,
 *     más chicos hasta puntos; al final la barra con marcador. Nunca se sale de su tarjeta. El reacomodo de la pantalla (`acomodoDelPaso.js`) usa la misma
 *     cuenta para mover la tarjeta antes de achicar de más, y avisa con el evento `pa-acomodado` para que se vuelva a medir.
 *   · Al avanzar (✓): el anillo VIAJA al siguiente (se estira un poco a medio camino), la que se deja se llena, la línea se pinta y el número rueda; todo a la
 *     vez en ~0.3 s, sin rebote, solo transform y opacity. Sin líneas entre círculos (2 dic 2026, Andrés: «ni cuando hay espacio»). Abajo, «✓ Serie 1 hecha» 1.5 s (en la tarjeta angosta, «✓ Hecha») y vuelve a «Faltan 2». Se puede
 *     interrumpir: el anillo sale desde donde va. Con «reducir movimiento», un fundido de 200 ms.
 * Como cada paso es otra pantalla (se monta de nuevo), lo último que se vio se recuerda un instante (`memoria`) para saber si se acaba de avanzar.
 */

// Lo último que se vio (rótulo, total y número). Al dejar de verse se olvida en 2.5 s: volver más tarde no anima nada.
let memoria = null;

function useCambio(llave, n) {
  const [visto, setVisto] = useState(() => ({ llave, n, anim: !!memoria && memoria.llave === llave && memoria.n === n - 1, vez: 0 }));
  // Misma pantalla, otro número: se anima si avanzó uno. `vez` cuenta los avances (para volver a disparar el movimiento).
  if (visto.llave !== llave || visto.n !== n) setVisto({ llave, n, anim: visto.llave === llave && visto.n === n - 1, vez: visto.vez + 1 });
  // La pantalla nueva lee la memoria ANTES de que la vieja se desmonte, así que ve el número de la de antes.
  useEffect(() => {
    const m = { llave, n };
    memoria = m;
    return () => { setTimeout(() => { if (memoria === m) memoria = null; }, 2500); };
  }, [llave, n]);
  return { animar: visto.anim && visto.llave === llave && visto.n === n, vez: visto.vez };
}

/** El ancho que le toca y la escala de la pantalla (`--k`), medidos. Se vuelve a medir al cambiar de tamaño y cuando la pantalla se reacomoda. */
function useMedida(ref) {
  const [m, setM] = useState({ W: 0, k: 1 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const mide = () => {
      const W = el.clientWidth;
      const k = parseFloat(getComputedStyle(el).getPropertyValue('--k')) || 1;
      setM((v) => (Math.abs(v.W - W) < 0.5 && Math.abs(v.k - k) < 0.001 ? v : { W, k }));
    };
    mide();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(mide) : null;
    ro?.observe(el);
    window.addEventListener('pa-acomodado', mide);
    return () => { ro?.disconnect(); window.removeEventListener('pa-acomodado', mide); };
  }, [ref]);
  return m;
}

const mezcla = (c, pct, con = 'transparent') => `color-mix(in srgb, ${c} ${pct}%, ${con})`;
const CURVA = 'cubic-bezier(0.22, 1, 0.36, 1)';
const DURA = 320;
const sinMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** La palomita blanca de una hecha. */
function Palomita({ tam = 13, color = '#fff' }) {
  return (
    <svg viewBox="0 0 24 24" width={tam} height={tam} aria-hidden="true" style={{ position: 'relative' }}>
      <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke={color} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * `rotulo` «Serie» | «Vuelta» | «Sprint» | «Tramo», `n` la de ahora, `de` cuántas. `extra` («serie 1 de 3» en unos sprints) va abajo en vez de «Faltan…».
 * `color` el de la sesión; `oscura` la pantalla negra (cardio); `grande` letras más grandes (técnica, el teléfono en el piso); `centrada`; `parte` (0 a 1)
 * lo que lleva la de ahora si es por tiempo (el anillo se llena como reloj). `compacto`: solo la fila (las filas de «Tu entreno»). `sinActual`: ninguna
 * es la de ahora (un Set de «Tu entreno» que todavía no empieza): sin anillo.
 */
// `contain: inline-size` (abajo): la pieza nunca empuja el ancho de su tarjeta; si lo hiciera, el reacomodo mediría un ancho y el dibujo lo cambiaría.
export function IndicadorDeSeries({ rotulo = 'Serie', n, de, extra = '', color = null, oscura = false, grande = false, centrada = false, parte = null, compacto = false, sinActual = false }) {
  const raiz = useRef(null);
  const { W, k } = useMedida(raiz);
  const { animar, vez } = useCambio(`${rotulo}|${de}`, n);
  const valido = de > 1 && n >= 1;
  const c = color || LT.blue;
  const t = {
    tenue: oscura ? '#9AA0AE' : '#6B6585',
    fuerte: oscura ? '#fff' : LT.text,
    pista: oscura ? '#2C2E35' : 'rgba(17,19,24,.10)',
    borde: oscura ? 'rgba(255,255,255,.22)' : 'rgba(17,19,24,.16)',
    fondo: oscura ? '#15161A' : '#fff',
    pie: oscura ? '#8A8F9C' : '#8C86A3',
  };
  // Tarjeta angosta (al lado de un video de pie): ahí el aviso de abajo dice solo «✓ Hecha».
  const angosta = W > 0 && W < 132 * k;
  const m = valido && de <= 12 && W > 0 ? medidasDeCirculos(W, de, k) : null;
  const barra = valido && (de > 12 || (W > 0 && !m));

  // «✓ Serie 1 hecha» en la línea de abajo, 1.5 s, al avanzar.
  const [apagadaEn, setApagadaEn] = useState(-1);
  const hechaVisible = animar && apagadaEn !== vez;
  useEffect(() => {
    if (!animar) return undefined;
    const r = setTimeout(() => setApagadaEn(vez), 1500);
    return () => clearTimeout(r);
  }, [animar, vez]);

  // El anillo viaja de la que se dejó a la nueva (interrumpible: sale desde donde va).
  const anillo = useRef(null);
  // El avance que ya se animó: si la pantalla se reacomoda después (cambia el tamaño de los círculos), el anillo NO vuelve a viajar (2 dic 2026: en su
  // iPhone el anillo regresaba al círculo de antes y volvía a arrancar).
  const animado = useRef(null);
  const paso = m ? m.s + m.gap : 0;
  useLayoutEffect(() => {
    const a = anillo.current;
    if (!a || !m || !animar || animado.current === vez) return;
    animado.current = vez;
    const x1 = (n - 1) * paso;
    if (sinMovimiento()) { a.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 }); return; }
    const actual = getComputedStyle(a).transform;
    let x0 = (n - 2) * paso;
    if (a.getAnimations().length && actual && actual !== 'none') x0 = new DOMMatrixReadOnly(actual).m41;
    a.getAnimations().forEach((x) => x.cancel());
    a.animate([
      { transform: `translateX(${x0}px) scaleX(1)` },
      { transform: `translateX(${(x0 + x1) / 2}px) scaleX(1.12)`, offset: 0.45 },
      { transform: `translateX(${x1}px) scaleX(1)` },
    ], { duration: DURA + 60, easing: CURVA });
  }, [animar, vez, n, paso, m]);

  if (!valido) return null;
  const px = (v) => `calc(${v}px * var(--k, 1))`;
  const avance = extra ? extra.charAt(0).toUpperCase() + extra.slice(1) : textoDeAvance(rotulo, n, de);
  const hecha = angosta ? 'Hecha' : avisoDeHecha({ rotulo, n: n - 1 });
  const tamRotulo = grande ? 17 : 14;
  const tamNumero = grande ? 34 : 30;

  return (
    <div
      ref={raiz} data-en-que-vas="" data-de={de} className="eqv" role="group" aria-label={`${rotulo} ${n} de ${de}${avance ? `. ${avance}` : ''}`}
      style={{ fontFamily: FONT, display: 'flex', flexDirection: 'column', alignItems: centrada ? 'center' : 'stretch', width: '100%', minWidth: 0, overflow: 'hidden', contain: 'inline-size', ...NUM_STYLE }}
    >
      {!compacto && (
        // Si «Serie 1 de 3» no cabe en un renglón, «Serie» baja solo a su propio renglón (lo decide el ancho real al dibujarse, también mientras la
        // pantalla se reacomoda); «1 de 3» nunca se parte.
        <div aria-hidden="true" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 5, rowGap: 0, justifyContent: centrada ? 'center' : 'flex-start' }}>
          <span style={{ fontSize: px(tamRotulo), fontWeight: 700, color: t.tenue, whiteSpace: 'nowrap' }}>{rotulo}</span>
          <span className="pa-nocorta" style={{ display: 'flex', alignItems: 'baseline', gap: 5, whiteSpace: 'nowrap', overflow: 'hidden', maxWidth: '100%' }}>
            <NumeroQueRueda n={n} animar={animar} vez={vez} tam={px(tamNumero)} color={t.fuerte} />
            <span style={{ fontSize: px(tamRotulo + 1), fontWeight: 700, color: t.tenue }}>de {de}</span>
          </span>
        </div>
      )}
      <div aria-hidden="true" style={{ marginTop: compacto ? 0 : px(8), width: '100%', height: px(34), display: 'flex', alignItems: 'center', justifyContent: centrada ? 'center' : 'flex-start' }}>
        {m && !barra && (
          <Fila n={n} de={de} m={m} c={c} t={t} parte={parte} animar={animar} vez={vez} anillo={anillo} k={k} sinActual={sinActual} />
        )}
        {barra && <Barra n={n} de={de} c={c} t={t} parte={parte} centrada={centrada} k={k} />}
      </div>
      {!compacto && avance && (
        <div style={{ position: 'relative', height: px(16), marginTop: px(4), width: '100%', fontSize: px(grande ? 13.5 : 12.5), fontWeight: 700, whiteSpace: 'nowrap' }}>
          <span style={{ position: 'absolute', inset: 0, textAlign: centrada ? 'center' : 'left', color: t.pie, opacity: hechaVisible ? 0 : 1, transition: hechaVisible ? 'opacity 0.1s ease' : 'opacity 0.2s ease 0.15s' }}>{avance}</span>
          <span aria-live="polite" style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: centrada ? 'center' : 'flex-start', gap: 4, color: c,
            opacity: hechaVisible ? 1 : 0, transform: hechaVisible ? 'none' : 'translateY(4px)', transition: hechaVisible ? `opacity 0.2s ease, transform 0.25s ${CURVA}` : 'opacity 0.15s ease',
          }}>
            {hechaVisible && <><Palomita tam={13} color="currentColor" />{hecha}</>}
          </span>
        </div>
      )}
    </div>
  );
}

/** El número grande: al avanzar, el de antes sale hacia arriba y el nuevo entra desde abajo. */
function NumeroQueRueda({ n, animar, vez, tam, color }) {
  return (
    <span style={{ display: 'inline-grid', overflow: 'hidden', lineHeight: 1, fontSize: tam, fontWeight: 900, letterSpacing: -0.6, color }}>
      {animar && <span key={`s${vez}`} className="eqv-num-sale" style={{ gridArea: '1 / 1' }}>{n - 1}</span>}
      <span key={`e${vez}`} className={animar ? 'eqv-num-entra' : undefined} style={{ gridArea: '1 / 1' }}>{n}</span>
    </span>
  );
}

/** La fila: círculos iguales separados por espacio (sin líneas: Andrés no las quiere) y el anillo aparte sobre la de ahora. */
function Fila({ n, de, m, c, t, parte, animar, vez, anillo, k, sinActual = false }) {
  const { s, p, gap, lineas, check, borde } = m;
  const lado = s + 2 * p;
  const lleno = parte === null || parte === undefined ? null : Math.max(0, Math.min(1, parte));
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center', padding: `0 ${p}px`, height: lado, flex: 'none' }}>
      {Array.from({ length: de }, (_, i) => {
        const hecha = i < n - 1;
        const ahora = i === n - 1 && !sinActual;
        const recien = animar && i === n - 2;
        return (
          <Fragment key={i}>
            {i > 0 && (
              <span style={{ width: gap, flex: 'none', display: 'flex', alignItems: 'center' }}>
                {lineas && (
                  <span style={{ flex: 1, height: 3 * k, borderRadius: 2, margin: `0 ${4 * k}px`, background: t.pista, overflow: 'hidden' }}>
                    {i <= n - 1 && <span key={`l${vez}`} className={animar && i === n - 1 ? 'eqv-linea-anim' : undefined} style={{ display: 'block', height: '100%', background: c, transformOrigin: 'left center' }} />}
                  </span>
                )}
              </span>
            )}
            <span style={{
              position: 'relative', width: s, height: s, borderRadius: '50%', flex: 'none', display: 'grid', placeItems: 'center',
              background: ahora ? mezcla(c, 14, t.fondo) : 'transparent', boxShadow: !hecha && !ahora ? `inset 0 0 0 ${2 * k}px ${t.borde}` : 'none',
            }}>
              {hecha && (
                <>
                  <span key={`f${vez}`} className={recien ? 'eqv-hecha-anim' : undefined} style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: c }} />
                  {check && <Palomita tam={Math.round(s * 0.55)} />}
                </>
              )}
              {/* Por tiempo: la de ahora se va llenando como reloj. */}
              {ahora && lleno !== null && (
                <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `conic-gradient(${c} ${Math.round(lleno * 360)}deg, transparent 0deg)`, opacity: 0.55 }} />
              )}
            </span>
          </Fragment>
        );
      })}
      {!sinActual && <span ref={anillo} style={{
        position: 'absolute', left: 0, top: '50%', width: lado, height: lado, marginTop: -lado / 2, borderRadius: '50%', boxSizing: 'border-box',
        // estilo-ok: el anillo ES la serie de ahora (ejemplo aprobado, 2 dic 2026)
        border: `${borde}px solid ${c}`, boxShadow: `0 0 0 ${4 * k}px ${mezcla(c, 14)}`, transform: `translateX(${(n - 1) * (s + gap)}px)`, pointerEvents: 'none',
      }} />}
    </div>
  );
}

/** Más de 12 (intervalos hasta 30), o si no caben ni de puntos: una barra que se llena, con un marcador con borde en la de ahora. */
function Barra({ n, de, c, t, parte, centrada, k }) {
  const lleva = (n - 1 + (parte ?? 0)) / de;
  const marca = 18 * k;
  return (
    <div style={{ position: 'relative', height: 8 * k, borderRadius: 4 * k, background: t.pista, width: centrada ? 'min(100% - 16px, 260px)' : `calc(100% - ${marca}px)`, margin: `0 ${marca / 2}px` }}>
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${(lleva * 100).toFixed(1)}%`, borderRadius: 4 * k, background: c, transition: `width ${DURA}ms ${CURVA}` }} />
      <span style={{
        position: 'absolute', top: '50%', width: marca, height: marca, marginTop: -marca / 2, marginLeft: -marca / 2, left: `${(((n - 0.5) / de) * 100).toFixed(1)}%`,
        // estilo-ok: el anillo ES la serie de ahora (ejemplo aprobado, 2 dic 2026)
        borderRadius: '50%', background: t.fondo, border: `${3 * k}px solid ${c}`, boxSizing: 'border-box', boxShadow: `0 0 0 ${4 * k}px ${mezcla(c, 14)}`,
        transition: `left ${DURA}ms ${CURVA}`,
      }} />
    </div>
  );
}

/**
 * LA LISTA DE UNA BI-SERIE, TRI-SERIE O CIRCUITO (2 dic 2026, opción 3: «la lista de antes, mejorada»; maqueta docs/maquetas/2026-12-02-biserie-lista.html).
 * Reemplaza a las pestañas A/B de arriba, que desorientaban: parecían tocables y no lo eran, y al tocar ✓ todo cambiaba de golpe.
 *
 *   · Un renglón por ejercicio (`letras` de `serieALaVista`): letra, miniatura (con tarjetitas apiladas y el número si tiene varios videos) y nombre.
 *   · UN SOLO MARCADOR dice «tu serie va aquí» y VIAJA de renglón en renglón (0.32 s, la misma curva que el anillo de los círculos).
 *   · Cada renglón se toca (`onVer(clave)`) para VER ese ejercicio sin marcar nada; el que se está viendo va sombreado (`viendo`). Sin ojo: cortaba el nombre.
 * `miniaturaDe(idx)` → `{ nodo, cuantos }` o `null`.
 */
export function ListaDelPar({ letras, color = null, viendo = null, onVer = null, miniaturaDe = null }) {
  if (!letras?.length) return null;
  const c = color || LT.blue;
  const aqui = letras.findIndex((l) => l.estado === 'actual');
  const fila = 'calc(44px * min(var(--k, 1), 1.25))';
  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 2, fontFamily: FONT, '--fila': fila }}>
      {aqui >= 0 && (
        <span aria-hidden="true" className="eqv-marcador" style={{
          position: 'absolute', left: 0, right: 0, top: 0, height: 'var(--fila)', borderRadius: 12, pointerEvents: 'none',
          // estilo-ok: el contorno ES el marcador de «tu serie va aquí» (2 dic 2026)
          background: mezcla(c, 9, '#fff'), boxShadow: `inset 0 0 0 2px ${c}`,
          transform: `translateY(calc(${aqui} * (var(--fila) + 2px)))`,
        }} />
      )}
      {letras.map((l) => {
        const hecho = l.estado === 'hecho';
        const ahora = l.estado === 'actual';
        const mira = !!viendo && viendo === l.clave && !ahora;
        const mini = miniaturaDe && l.idx !== undefined ? miniaturaDe(l.idx) : null;
        return (
          <button
            key={l.letra} type="button" className="kp-press" disabled={!onVer}
            onClick={() => onVer?.(l.clave)}
            aria-current={ahora ? 'step' : undefined}
            aria-label={`${l.nombre}${hecho ? ', hecho' : ahora ? ', te toca' : ''}. Toca para ver su video`}
            style={{
              position: 'relative', display: 'flex', alignItems: 'center', gap: 8, height: 'var(--fila)', padding: '0 8px 0 7px', minWidth: 0,
              border: 'none', borderRadius: 12, background: mira ? 'rgba(17,19,24,.05)' : 'transparent', cursor: onVer ? 'pointer' : 'default',
              fontFamily: FONT, textAlign: 'left', color: LT.text, transition: 'background .2s ease',
            }}
          >
            <span style={{
              width: 24, height: 24, borderRadius: 7, flex: 'none', display: 'grid', placeItems: 'center', fontSize: 12.5, fontWeight: 800,
              background: ahora ? c : hecho ? mezcla(c, 14, '#fff') : 'rgba(17,19,24,.08)', color: ahora ? '#fff' : '#6B6585',
              transition: 'background .2s ease, color .2s ease',
            }}>
              {hecho ? <Palomita tam={13} color={c} /> : l.letra}
            </span>
            {mini && <MiniDelRenglon nodo={mini.nodo} cuantos={mini.cuantos} />}
            {/* Un nombre largo («Dumbbell Shoulder Press») va en dos renglones dentro del mismo alto, en vez de cortarse. */}
            <span style={{
              flex: 1, minWidth: 0, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', lineHeight: 1.15,
              fontSize: `calc(${l.nombre.length > 16 ? 13 : 14.5}px * min(var(--k, 1), 1.2))`, fontWeight: ahora ? 800 : 600, color: ahora ? LT.text : LT.text2,
            }}>
              {l.nombre}
            </span>
          </button>
        );
      })}
    </div>
  );
}

// La miniatura del renglón. Con varios videos, dos tarjetitas apiladas detrás y cuántos son.
function MiniDelRenglon({ nodo, cuantos }) {
  const varios = cuantos > 1;
  return (
    <span style={{ position: 'relative', width: 34, height: 30, flex: 'none', isolation: 'isolate' }}>
      {varios && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 8, background: '#E4E1EE', transform: 'translate(5px,-5px)', zIndex: DENTRO.muyAtras }} />}
      {varios && <span aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 8, background: '#CFCBE0', transform: 'translate(2.5px,-2.5px)', zIndex: DENTRO.atras }} />}
      <span style={{ position: 'absolute', inset: 0, borderRadius: 8, overflow: 'hidden', background: '#1F1B24' }}>{nodo}</span>
      {varios && (
        <span aria-label={`${cuantos} videos`} style={{
          position: 'absolute', right: 2, bottom: 2, minWidth: 15, height: 15, padding: '0 3px', borderRadius: 8, background: 'rgba(8,10,14,.62)',
          color: '#fff', fontSize: 9.5, fontWeight: 800, display: 'grid', placeItems: 'center', boxSizing: 'border-box',
        }}>{cuantos}</span>
      )}
    </span>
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
        {/* estilo-ok: «Nota del coach» es la etiqueta chica del mensaje, aprobada en la maqueta (1 dic 2026) */}
        <div style={{ fontSize: 10.5, fontWeight: 800, color: '#8A7F76', letterSpacing: '0.05em', textTransform: 'uppercase' }}>{titulo || 'Nota del coach'}</div>
        <div style={{ marginTop: 2, color: '#3D3833' }}>{children}</div>
      </div>
    </div>
  );
}
