import { useState } from 'react';
import { Check, ChevronDown, Clock, Dumbbell, Flame, Heart, Link2, Repeat, Zap } from 'lucide-react';
import { LT, KP, FONT, NUM_STYLE } from '@/lib/theme';
import { desdeKilos, etiquetaUnidad } from '@/lib/unidades';
import { TEXTO_DE_FUENTE } from '@/lib/metricas/porSerie';
import { zonaDe } from '@/lib/metricas/calculos';
import { relojTexto, ritmoTexto } from '@/lib/metricas/formato';
import { textoDeHecho } from '@/lib/medidas';
import { Seccion } from './Piezas';

/* «POR EJERCICIO»: el entreno guiado, una tarjeta por cada pieza que puso el coach (canvas «Entrenos y métricas», 11 dic 2026: tableros Ejemplos, Formatos
   y BiserieC). Cada tarjeta lleva arriba sus datos en «formato E» (número arriba, etiqueta abajo) y, al abrirla, su tabla con un dato por columna. Los
   ejercicios de una biserie van cada uno en su tarjeta, con los círculos A1/A2 afuera sobre una barra de dos colores. Los números salen de
   `lib/metricas/porSerie.js` (`bloques`); aquí solo se dibuja. Sin reloj de pulsera no hay pulso ni calorías: quedan en «—», y eso es normal. */

const ESTILO_DE_FUENTE = {
  escrito: { fondo: KP.blueSoft, color: LT.blue },
  plan: { fondo: LT.surface2, color: LT.text2 },
  app: { fondo: KP.mintSoft, color: KP.mint },
  reloj: { fondo: KP.dangerSoft, color: KP.danger },
};

/** La etiqueta chica de dónde sale un número (la usa también «Fuerza»). */
export function EtiquetaDeFuente({ fuente }) {
  const e = ESTILO_DE_FUENTE[fuente];
  if (!e) return null;
  return (
    <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: 999, background: e.fondo, color: e.color, fontSize: 11.5, fontWeight: 800, whiteSpace: 'nowrap' }}>
      {TEXTO_DE_FUENTE[fuente]}
    </span>
  );
}

// El color del punto del pulso, por zona: suave (Z1), medio (Z2), alto (Z3), muy alto (Z4-5). Sin pulso máximo del atleta, no hay punto.
const COLOR_DE_PULSO = ['#3b82f6', '#16a34a', '#f59e0b', '#ef4444', '#ef4444'];
const LEYENDA = [['#3b82f6', 'suave'], ['#16a34a', 'medio'], ['#f59e0b', 'alto'], ['#ef4444', 'muy alto']];
// Los colores de los ejercicios de un grupo (A1, A2, A3…), en la barra y en sus círculos.
const COLORES_DEL_GRUPO = [KP.violet, KP.amber, KP.mint, '#E0315B'];
// Se pasó del descanso planeado por más de esto: el descanso va en naranja.
const TOLERANCIA_DE_DESCANSO_S = 5;

/** Un tiempo corto para los datos de arriba: «45 s», «4.5 min», «13 min». */
function tiempoCorto(s) {
  if (!(s > 0)) return null;
  if (s < 60) return { valor: String(Math.round(s)), unidad: 's' };
  const min = s / 60;
  return { valor: min < 10 ? String(Math.round(min * 10) / 10) : String(Math.round(min)), unidad: 'min' };
}
const segundos = (s) => (s > 0 ? (s >= 60 ? relojTexto(Math.round(s)) : `${Math.round(s * 10) / 10} s`) : '—');

/** Un dato en «formato E»: el número (y su unidad) arriba, el ícono de color y la etiqueta abajo. */
function DatoE({ valor, unidad, etiqueta, icono: Icono, color }) {
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', minWidth: 86, padding: '0 4px' }}>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 3, ...NUM_STYLE }}>
        <span style={{ fontSize: 17, fontWeight: 800, color: valor === '—' ? LT.text3 : LT.text }}>{valor}</span>
        {unidad && valor !== '—' && <span style={{ fontSize: 13, color: KP.ink2 }}>{unidad}</span>}
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: KP.ink2, marginTop: 2, whiteSpace: 'nowrap' }}>
        <Icono size={12} color={color} strokeWidth={2.4} aria-hidden="true" />{etiqueta}
      </span>
    </span>
  );
}

/** Los datos de arriba de una tarjeta, según lo que fue. */
function datosDe(b, unidadPeso, conReloj) {
  const datos = [];
  const tiempo = tiempoCorto(b.durS);
  if (b.tipo === 'portiempo') {
    datos.push({ valor: b.tiempoFinal ? relojTexto(b.tiempoFinal) : '—', etiqueta: 'tiempo final', icono: Clock, color: KP.blue });
    datos.push({ valor: `${b.rondas.hechas} de ${b.rondas.de}`, etiqueta: 'rondas', icono: Check, color: KP.mint });
  } else {
    if (b.tipo === 'sprints') datos.push({ valor: b.mejorS ? String(Math.round(b.mejorS * 10) / 10) : '—', unidad: 's', etiqueta: 'mejor tiempo', icono: Zap, color: KP.violet });
    else if (b.tipo === 'intervalos') datos.push({ valor: `${b.hechos} de ${b.total}`, etiqueta: 'intervalos hechos', icono: Check, color: KP.mint });
    else if (b.tipo === 'resultado') datos.push({ valor: b.resultado || '—', etiqueta: 'resultado', icono: Check, color: KP.mint });
    else if (b.pesoMax) datos.push({ valor: String(desdeKilos(b.pesoMax, unidadPeso)), unidad: etiquetaUnidad(unidadPeso), etiqueta: 'peso más alto', icono: Dumbbell, color: KP.violet });
    else if (b.repsMax) datos.push({ valor: String(b.repsMax), unidad: 'reps', etiqueta: 'más reps', icono: Repeat, color: KP.violet });
    else if (b.tiempoMasLargoS) datos.push({ valor: segundos(b.tiempoMasLargoS).replace(' s', ''), unidad: b.tiempoMasLargoS < 60 ? 's' : null, etiqueta: 'tiempo más largo', icono: Clock, color: KP.violet });
    datos.push({ valor: tiempo?.valor ?? '—', unidad: tiempo?.unidad, etiqueta: 'tiempo', icono: Clock, color: KP.blue });
  }
  datos.push({ valor: b.fc ? String(b.fc.media) : '—', unidad: 'lpm', etiqueta: conReloj ? 'pulso medio' : 'sin reloj', icono: Heart, color: KP.danger });
  datos.push({ valor: b.kcal ? `≈ ${b.kcal}` : '—', unidad: 'kcal', etiqueta: 'calorías ≈', icono: Flame, color: KP.amber });
  return datos;
}

/** Lo que va debajo del nombre. */
function subtituloDe(b, grupo) {
  if (b.saltado) return 'Lo saltó';
  if (grupo) {
    const otros = grupo.filter((x) => x !== b).map((x) => `${x.grupo.letra}${x.grupo.posicion}`);
    return `${b.grupo.nombre.toLowerCase()} con ${otros.join(' y ')}`;
  }
  if (b.tipo === 'portiempo') return [...new Set(b.filas.filter((f) => f.tipo === 'lapso').map((f) => f.nombre))].join(', ');
  if (b.tipo === 'intervalos' || b.tipo === 'sprints') {
    const textos = [...new Set(b.filas.filter((f) => f.tipo === 'lapso').map((f) => f.texto).filter(Boolean))];
    return textos.length === 1 ? `${b.total} × ${textos[0]}` : `${b.total} ${b.total === 1 ? 'intervalo' : 'intervalos'}`;
  }
  const n = b.filas.filter((f) => f.tipo === 'serie').length;
  if (!n) return '';
  return `${n} ${n === 1 ? 'serie' : 'series'}${!b.pesoMax && (b.repsMax || b.porTiempo) ? ' · peso corporal' : ''}`;
}

/* ---------------- La tabla ---------------- */

const celda = { fontSize: 15, padding: '11px 12px', borderBottom: `1px solid #F0F1F5`, whiteSpace: 'nowrap', color: LT.text, ...NUM_STYLE };
const cabecera = { fontSize: 12, fontWeight: 700, color: KP.ink2, textAlign: 'left', padding: '10px 12px', background: '#F6F7FB', whiteSpace: 'nowrap' };

function Pulso({ v, fcMax }) {
  if (!(v > 0)) return <>—</>;
  const z = zonaDe(v, fcMax);
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
      {z && <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 5, background: COLOR_DE_PULSO[z - 1] }} />}{v}
    </span>
  );
}

function Descanso({ d }) {
  if (!d || !(d.realS >= 0)) return <>—</>;
  const largo = d.planS > 0 && d.realS - d.planS > TOLERANCIA_DE_DESCANSO_S;
  if (!largo) return <>{relojTexto(d.realS)}</>;
  return (
    <span title="Se pasó del descanso planeado" style={{ display: 'inline-flex', padding: '3px 9px', borderRadius: 999, background: KP.amberSoft, color: '#9a3a00', fontWeight: 700 }}>
      {relojTexto(d.realS)}
    </span>
  );
}

/** Una columna: su título y cómo se lee de una fila. `fuerte`: el número que importa (en negritas). */
const col = (titulo, leer, fuerte = false) => ({ titulo, leer, fuerte });

function columnasDe(b, { unidadPeso, fcMax, conPulso }) {
  const trabajo = b.filas.filter((f) => f.tipo !== 'set');
  const conDescanso = trabajo.some((f) => f.descanso);
  const pulso = conPulso ? [
    col('Pulso medio', (f) => <Pulso v={f.fc?.media} fcMax={fcMax} />),
    col('Pulso máximo', (f) => <Pulso v={f.fc?.max} fcMax={fcMax} />),
  ] : [];
  const descanso = conDescanso ? [
    col('Descanso', (f) => <Descanso d={f.descanso} />),
    col('Descanso planeado', (f) => (f.descanso?.planS > 0 ? relojTexto(f.descanso.planS) : '—')),
  ] : [];
  if (b.tipo === 'intervalos' || b.tipo === 'sprints') {
    const conMeta = trabajo.some((f) => f.texto);
    const conRitmo = b.tipo === 'intervalos' && trabajo.some((f) => f.ritmoSKm);
    return [
      col(b.tipo === 'sprints' ? 'Sprint' : 'Intervalo', (f, i) => f.vuelta ?? i + 1),
      ...(conMeta ? [col('Meta', (f) => f.texto || '—', b.tipo === 'sprints')] : []),
      col('Tiempo', (f) => segundos(f.durS), b.tipo !== 'sprints'),
      ...(conRitmo ? [col('Ritmo', (f) => (f.ritmoSKm ? `${ritmoTexto(f.ritmoSKm)} /km` : '—'))] : []),
      ...pulso, ...descanso,
    ];
  }
  // Gym y los pasos de una lista: una fila por serie (o por vuelta).
  const series = trabajo.filter((f) => f.tipo === 'serie');
  const conPeso = series.some((f) => f.kg > 0);
  const conReps = series.some((f) => f.reps);
  // «Por tiempo» (una plancha): lo que aguantó ES el tiempo; la columna de reps se llama «Tiempo» y no va la otra.
  const conTiempo = !b.porTiempo && series.some((f) => f.durS > 0 || f.segEscritos > 0);
  const saltada = (f) => f.tipo === 'saltada';
  return [
    col(b.grupo ? 'Vuelta' : 'Serie', (f, i) => f.vuelta ?? i + 1),
    ...(conPeso ? [col('Peso', (f) => (saltada(f) ? <span style={{ fontStyle: 'italic', color: LT.text3, fontWeight: 600 }}>Saltó</span> : f.kg > 0 ? `${desdeKilos(f.kg, unidadPeso)} ${etiquetaUnidad(unidadPeso)}` : '—'), true)] : []),
    ...(conReps ? [col(b.porTiempo ? 'Tiempo' : 'Reps', (f) => (saltada(f) ? (conPeso ? '—' : <span style={{ fontStyle: 'italic', color: LT.text3, fontWeight: 600 }}>Saltó</span>) : f.reps ? textoDeHecho(f.reps, f.unidad) : '—'), true)] : []),
    ...(conTiempo ? [col('Tiempo', (f) => segundos(f.durS || f.segEscritos))] : []),
    ...pulso, ...descanso,
  ];
}

function Tabla({ columnas, filas, filaExtra }) {
  return (
    <div style={{ padding: '0 12px 14px', overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>
            {columnas.map((c, i) => (
              <th key={c.titulo} scope="col" style={{ ...cabecera, borderRadius: i === 0 ? '10px 0 0 10px' : i === columnas.length - 1 ? '0 10px 10px 0' : 0 }}>{c.titulo}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <tr key={f.clave}>
              {columnas.map((c) => <td key={c.titulo} style={{ ...celda, fontWeight: c.fuerte ? 700 : 400 }}>{c.leer(f, i)}</td>)}
            </tr>
          ))}
          {filaExtra}
        </tbody>
      </table>
    </div>
  );
}

/** El «Por tiempo»: la tabla agrupada por ronda, con el tiempo de cada ronda a la derecha. */
function TablaPorTiempo({ b, fcMax, conPulso }) {
  const lapsos = b.filas.filter((f) => f.tipo === 'lapso');
  const conRitmo = lapsos.some((f) => f.ritmoSKm);
  const rondas = [];
  lapsos.forEach((f) => {
    const r = f.vuelta ?? 1;
    if (!rondas.length || rondas[rondas.length - 1].r !== r) rondas.push({ r, filas: [] });
    rondas[rondas.length - 1].filas.push(f);
  });
  const titulos = ['Ronda', 'Ejercicio', 'Meta', 'Tiempo', ...(conRitmo ? ['Ritmo'] : []), ...(conPulso ? ['Pulso medio', 'Pulso máximo'] : []), 'Tiempo de la ronda'];
  return (
    <div style={{ padding: '0 12px 14px', overflowX: 'auto' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%' }}>
        <thead>
          <tr>{titulos.map((t, i) => <th key={t} scope="col" style={{ ...cabecera, borderRadius: i === 0 ? '10px 0 0 10px' : i === titulos.length - 1 ? '0 10px 10px 0' : 0 }}>{t}</th>)}</tr>
        </thead>
        {rondas.map(({ r, filas }) => (
          <tbody key={r}>
            {filas.map((f, i) => (
              <tr key={f.clave}>
                {i === 0 && <th scope="rowgroup" rowSpan={filas.length} style={{ ...celda, fontWeight: 800, fontSize: 16, textAlign: 'left', verticalAlign: 'middle', borderBottom: `1px solid ${KP.lineHi}` }}>{r}</th>}
                <td style={celda}>{f.nombre}</td>
                <td style={celda}>{f.texto || '—'}</td>
                <td style={celda}>{segundos(f.durS)}</td>
                {conRitmo && <td style={celda}>{f.ritmoSKm ? `${ritmoTexto(f.ritmoSKm)} /km` : '—'}</td>}
                {conPulso && <td style={celda}><Pulso v={f.fc?.media} fcMax={fcMax} /></td>}
                {conPulso && <td style={celda}><Pulso v={f.fc?.max} fcMax={fcMax} /></td>}
                {i === 0 && (
                  <td rowSpan={filas.length} style={{ ...celda, fontWeight: 800, fontSize: 16, verticalAlign: 'middle', borderBottom: `1px solid ${KP.lineHi}` }}>
                    {b.rondas.seg[r - 1] > 0 ? relojTexto(b.rondas.seg[r - 1]) : '—'}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  );
}

function TablaDelBloque({ b, unidadPeso, fcMax, conPulso }) {
  if (b.tipo === 'portiempo' && b.filas.some((f) => f.tipo === 'lapso')) return <TablaPorTiempo b={b} fcMax={fcMax} conPulso={conPulso} />;
  if (b.tipo === 'resultado') {
    const f = b.filas.find((x) => x.tipo === 'set') ?? b.filas[0];
    const columnas = [
      col('Tiempo', () => segundos(f.durS ?? b.durS)),
      col('Resultado', () => f.valor || '—', true),
      ...(conPulso ? [col('Pulso medio', () => <Pulso v={b.fc?.media} fcMax={fcMax} />), col('Pulso máximo', () => <Pulso v={b.fc?.max} fcMax={fcMax} />)] : []),
    ];
    return <Tabla columnas={columnas} filas={[f]} />;
  }
  const filas = b.filas.filter((f) => f.tipo !== 'set');
  if (!filas.length) return null;
  return <Tabla columnas={columnasDe(b, { unidadPeso, fcMax, conPulso })} filas={filas} />;
}

/* ---------------- Las tarjetas ---------------- */

function TarjetaDeBloque({ b, grupo, abierta, onToggle, unidadPeso, fcMax, conReloj, conPulso }) {
  const datos = datosDe(b, unidadPeso, conReloj);
  const sub = subtituloDe(b, grupo);
  const idTabla = `bloque-${b.clave.replace(/[^\w-]/g, '-')}`;
  return (
    <div className="tl-bloque" style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 1px 2px rgba(17,19,24,0.04)', opacity: b.saltado ? 0.75 : 1 }}>
      <button
        type="button" onClick={onToggle} aria-expanded={abierta} aria-controls={idTabla} className={`tl-bloque-cab${b.grupo ? ' tl-sin-numero' : ''}`}
        style={{ width: '100%', padding: '16px 20px', border: 'none', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: FONT, touchAction: 'manipulation' }}
      >
        {!b.grupo && (
          <span aria-hidden="true" className="tl-num" style={{ minWidth: 34, height: 34, padding: '0 6px', boxSizing: 'border-box', borderRadius: 12, background: KP.blueSoft, color: KP.blue, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', ...NUM_STYLE }}>
            {b.numero}
          </span>
        )}
        <span className="tl-nombre" style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 700, fontSize: 17, color: LT.text, overflowWrap: 'anywhere' }}>{b.nombre}</span>
          {sub && <span style={{ display: 'block', fontSize: 13, color: KP.ink2, overflowWrap: 'anywhere' }}>{sub}</span>}
        </span>
        <span className="tl-datos" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {datos.map((d) => <DatoE key={d.etiqueta} {...d} />)}
        </span>
        <span aria-hidden="true" className="tl-flecha" style={{ width: 32, height: 32, borderRadius: 16, background: UI_FONDO, color: KP.blue, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>
          <ChevronDown size={17} strokeWidth={2.4} style={{ transform: abierta ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s cubic-bezier(0.23, 1, 0.32, 1)' }} />
        </span>
      </button>
      {abierta && <div id={idTabla}><TablaDelBloque b={b} unidadPeso={unidadPeso} fcMax={fcMax} conPulso={conPulso} /></div>}
    </div>
  );
}
const UI_FONDO = '#F2F3F7';
// La cabecera de una tarjeta: en una fila (número, nombre, datos, flecha) si cabe; si la tarjeta es angosta (teléfono), la flecha sube junto al nombre y
// los datos bajan a su propio renglón. Se mide la TARJETA (container query), no la pantalla: en la hoja de la compu también puede quedar angosta.
const ESTILO_DE_CABECERA = `
.tl-bloque{container-type:inline-size}
.tl-bloque-cab{display:grid;align-items:center;column-gap:14px;row-gap:12px;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:"num nombre datos flecha"}
.tl-bloque-cab.tl-sin-numero{grid-template-columns:minmax(0,1fr) auto auto;grid-template-areas:"nombre datos flecha"}
.tl-num{grid-area:num}.tl-nombre{grid-area:nombre}.tl-datos{grid-area:datos}.tl-flecha{grid-area:flecha}
@container (max-width: 640px){
  .tl-bloque-cab{grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"num nombre flecha" "datos datos datos"}
  .tl-bloque-cab.tl-sin-numero{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"nombre flecha" "datos datos"}
}
.tl-bloque-cab:active .tl-flecha{transform:scale(0.94)}
.tl-flecha{transition:transform 160ms ease-out}
`;

/** Los ejercicios de un Set (biserie, triserie, circuito): los círculos A1/A2 afuera, sobre una barra de sus colores, como línea de tiempo. */
function Grupo({ bloques, abiertas, alternar, ...resto }) {
  const g = bloques[0].grupo;
  const colores = bloques.map((_, i) => COLORES_DEL_GRUPO[i % COLORES_DEL_GRUPO.length]);
  return (
    <div>
      <div style={{ fontSize: 13, fontWeight: 800, color: KP.blue, margin: '4px 0 8px 60px', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Link2 size={14} strokeWidth={2.4} aria-hidden="true" />
        {g.numero} · {g.nombre} {g.letra}{g.vueltas ? ` · ${g.vueltas} ${g.vueltas === 1 ? 'vuelta' : 'vueltas'}` : ''}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {bloques.map((b, i) => (
          <div key={b.clave} style={{ position: 'relative', display: 'flex', gap: 14, alignItems: 'flex-start' }}>
            {i < bloques.length - 1 && (
              // estilo-ok: la barra une A1 con A2 y pasa del color de uno al del otro (biserie C7, elegida por Andrés)
              <span aria-hidden="true" style={{ position: 'absolute', left: 21, top: 44, bottom: -14, width: 4, borderRadius: 2, background: `linear-gradient(180deg, ${colores[i]}, ${colores[i + 1]})` }} />
            )}
            <span style={{ width: 46, height: 46, borderRadius: 23, background: colores[i], color: '#fff', fontWeight: 800, fontSize: 15, display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none', marginTop: 12, boxShadow: `0 0 0 4px ${UI_FONDO}`, position: 'relative' }}>
              {g.letra}{b.grupo.posicion}
            </span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <TarjetaDeBloque b={b} grupo={bloques} abierta={abiertas.has(b.clave)} onToggle={() => alternar(b.clave)} {...resto} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * `resultado`: lo que devuelve `filasPorSerie` (con `bloques`). `unidadPeso`: 'kg' o 'lb', la del atleta. `conReloj`: hay un entreno de reloj de pulsera
 * unido. `fcMax`: el pulso máximo del atleta (para el color de cada pulso). `todasAbiertas`: empieza con la tabla de cada ejercicio a la vista; cada una se cierra.
 */
export default function PorSerie({ resultado, unidadPeso = 'kg', conReloj = false, fcMax = null, todasAbiertas = false }) {
  const bloques = resultado?.bloques ?? [];
  const [abiertas, setAbiertas] = useState(() => new Set(todasAbiertas || bloques.length === 1 ? bloques.map((b) => b.clave) : []));
  if (!bloques.length) return null;
  const alternar = (k) => setAbiertas((a) => { const n = new Set(a); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const conPulso = conReloj && resultado.hayPulso;
  const comun = { abiertas, alternar, unidadPeso, fcMax, conReloj, conPulso };

  // Las piezas en orden: un bloque suelto, o los de un grupo juntos.
  const piezas = [];
  bloques.forEach((b) => {
    const ultima = piezas[piezas.length - 1];
    if (b.grupo && ultima?.grupo === b.grupo.s) ultima.bloques.push(b);
    else piezas.push({ grupo: b.grupo ? b.grupo.s : null, bloques: [b] });
  });

  const leyenda = conPulso && fcMax ? (
    <span style={{ display: 'flex', gap: 10, fontSize: 12, color: KP.ink2, alignItems: 'center', flexWrap: 'wrap' }}>
      Pulso:
      {LEYENDA.map(([c, t]) => <span key={t} style={{ display: 'flex', alignItems: 'center', gap: 4 }}><span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 5, background: c }} />{t}</span>)}
    </span>
  ) : null;

  return (
    <Seccion titulo="Por ejercicio">
      <style>{ESTILO_DE_CABECERA}</style>
      {leyenda && <div style={{ margin: '-4px 4px 12px' }}>{leyenda}</div>}
      {!conReloj && (
        <div style={{ padding: '10px 14px', borderRadius: 12, background: KP.amberSoft, color: '#7a3d00', fontSize: 13.5, fontWeight: 600, marginBottom: 12, lineHeight: 1.4 }}>
          Este día no llevó reloj: hay peso, reps y tiempo, pero no pulso ni calorías.
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {piezas.map((p) => (p.grupo !== null
          ? <Grupo key={`g${p.grupo}`} bloques={p.bloques} {...comun} />
          : <TarjetaDeBloque key={p.bloques[0].clave} b={p.bloques[0]} abierta={abiertas.has(p.bloques[0].clave)} onToggle={() => alternar(p.bloques[0].clave)} {...comun} />))}
      </div>
      <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 500, color: KP.ink2, lineHeight: 1.45 }}>
        ≈ kcal por ejercicio: el reloj solo da el total del entreno; se reparte según el tiempo y el pulso de cada ejercicio. Descanso en naranja: se pasó del plan.
      </div>
    </Seccion>
  );
}
