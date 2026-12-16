import { Suspense, lazy, useCallback, useMemo, useState } from 'react';
import { Share2, Trash2 } from 'lucide-react';
import { LT, KP, FONT, NUM_STYLE } from '@/lib/theme';
import { useConfirmacion } from '@/components/Confirmacion';
import { ZONAS, limitesDeZonas, zonaDe } from '@/lib/metricas/calculos';
import { DEPORTES, nombreDelDeporte } from '@/lib/metricas/deportes';
import { borraActividad } from '@/lib/metricasApi';
import { textoDeHecho } from '@/lib/medidas';
import { entrenoDeActividad, entrenoDeSesion, ficha } from '@/lib/stickers/ficha';
import { catalogo, tituloDeLaHoja } from '@/lib/stickers/catalogo';
import { cargaHistorial, coachDe } from '@/lib/stickers/carga';
import { actividadDeEntreno } from '@/lib/actividades';
import { usePlanOpcional } from '@/contexts/PlanContext';
import { useTipoDeSesion } from '@/features/stickers/useTipoDeSesion';
import { duracionTexto, relojTexto, ritmoTexto, velocidadTexto } from '@/lib/metricas/formato';
import { BarraDeZonas, GraficaDeLinea, RutaEnMapa } from './Graficas';
import { COLORES_DE_ZONA, ejeDeTiempo, marcasNumericas } from './graficasUtil';
import { AvisoDeFallo, Boton, Cargando, Seccion, Tarjeta } from './Piezas';
import PorSerie from './PorSerie';

const HojaDeStickers = lazy(() => import('@/features/stickers/HojaDeStickers'));

/* LO DE ADENTRO DE UN ENTRENO ABIERTO (`TarjetaDeEntreno`, 12 dic 2026): lo que el coach abre cuando quiere ver cómo fue de verdad.
   Los números de siempre van arriba, en la tarjeta (`useDetalleDeEntreno`); aquí, los ejercicios, y después el pulso en el tiempo con sus zonas pintadas detrás (se ve de golpe si fue fácil o duro), el ritmo, la ruta, el tiempo
   en cada zona y las vueltas. Todo con el valor exacto a un toque (arrastrando el dedo por la gráfica).

   Si ese entreno se hizo con el entreno guiado de la app (`sesion`, ver `useMetricas`), antes de las gráficas va «Por serie»: cada serie, lapso o set con su tiempo,
   su pulso y lo que descansó. Una sesión guiada SIN reloj de pulsera llega aquí como un entreno de origen `app`: no tiene pulso ni gráficas, solo «Por serie». */

const METODOS = { escrito: 'escrito a mano', visto: 'el más alto que se le ha visto', edad: 'estimado por su edad', medido: 'medido en reposo', estimado: 'estimado', 'por defecto': 'valor por defecto' };

// Un promedio móvil para que el ritmo no baile de un segundo a otro.
function suaviza(valores, ventana = 5) {
  return valores.map((_, i) => {
    const trozo = valores.slice(Math.max(0, i - Math.floor(ventana / 2)), i + Math.ceil(ventana / 2)).filter((v) => typeof v === 'number');
    return trozo.length ? trozo.reduce((s, v) => s + v, 0) / trozo.length : null;
  });
}

const indiceMasCercano = (t, x) => {
  let lo = 0; let hi = t.length - 1;
  while (lo < hi) { const m = (lo + hi) >> 1; if (t[m] < x) lo = m + 1; else hi = m; }
  return lo > 0 && Math.abs(t[lo - 1] - x) < Math.abs(t[lo] - x) ? lo - 1 : lo;
};

function GraficaDePulso({ series, fila, fcMax }) {
  const t = series.t;
  const fc = series.fc;
  const validos = fc.filter((v) => typeof v === 'number');
  if (!validos.length) return null;
  const min = Math.max(40, Math.floor((Math.min(...validos) - 8) / 10) * 10);
  const max = Math.min(230, Math.ceil((Math.max(...validos) + 8) / 10) * 10);
  const limites = limitesDeZonas(fcMax);
  const bandas = ZONAS.map((z, i) => ({ y0: i === 0 ? 0 : limites[i - 1], y1: i === 4 ? 300 : limites[i], color: COLORES_DE_ZONA[i], etiqueta: `Z${z.z}` }))
    .filter((b) => b.y1 > min && b.y0 < max);
  const duracion = Math.max(t[t.length - 1], fila.duracion_s ?? 0);
  const ritmo = series.vel ? series.vel.map((v) => (v > 0.5 ? 1000 / v : null)) : null;
  const detalle = (x) => {
    const i = indiceMasCercano(t, x);
    const filas = [{ color: LT.blue, texto: `${fc[i] ?? '—'} lpm${fc[i] ? ` · Z${zonaDe(fc[i], fcMax)}` : ''}` }];
    if (ritmo && DEPORTES[fila.deporte]?.ritmo && ritmo[i]) filas.push({ color: '#00B3C7', texto: `${ritmoTexto(ritmo[i])} /km` });
    else if (series.vel && series.vel[i] > 0 && fila.deporte === 'bici') filas.push({ color: '#00B3C7', texto: `${velocidadTexto(series.vel[i])} km/h` });
    if (series.alt && typeof series.alt[i] === 'number') filas.push({ color: '#9AA3B2', texto: `${Math.round(series.alt[i])} m` });
    return { titulo: relojTexto(t[i]), filas };
  };
  const vueltas = (fila.vueltas ?? []).filter((v) => v.t0 > 0 && v.tipo !== 'km').map((v) => ({ x: v.t0 }));
  return (
    <GraficaDeLinea
      series={[{ id: 'fc', nombre: 'Pulso', color: LT.blue, ancho: 2.2, puntos: t.map((x, i) => [x, typeof fc[i] === 'number' ? fc[i] : null]) }]}
      x={ejeDeTiempo(duracion)} y={{ min, max, marcas: marcasNumericas(min, max, 5).map((v) => ({ v, etiqueta: String(v) })) }}
      bandas={bandas} lineasV={vueltas} altura={250} detalle={detalle}
      descripcion={`Pulso durante el entreno: de ${Math.min(...validos)} a ${Math.max(...validos)} latidos por minuto`}
    />
  );
}

function GraficaDeRitmo({ series, fila }) {
  const t = series.t;
  if (!series.vel) return null;
  const conRitmo = DEPORTES[fila.deporte]?.ritmo;
  if (conRitmo) {
    const bruto = series.vel.map((v) => (v > 0.5 ? 1000 / v : null));
    const lisa = suaviza(bruto).map((v) => (v !== null && v >= 150 && v <= 900 ? v : null));
    const validos = lisa.filter((v) => v !== null).sort((a, b) => a - b);
    if (validos.length < 5) return null;
    const rapido = Math.max(150, Math.floor((validos[Math.floor(validos.length * 0.03)] - 15) / 30) * 30);
    const lento = Math.min(900, Math.ceil((validos[Math.floor(validos.length * 0.97)] + 15) / 30) * 30);
    const marcas = [];
    for (let v = rapido; v <= lento; v += (lento - rapido) > 240 ? 60 : 30) marcas.push({ v, etiqueta: ritmoTexto(v) });
    return (
      <GraficaDeLinea
        series={[{ id: 'ritmo', nombre: 'Ritmo', color: '#00A3B8', ancho: 2.2, area: false, puntos: t.map((x, i) => [x, lisa[i] === null ? null : Math.min(lento, Math.max(rapido, lisa[i]))]) }]}
        x={ejeDeTiempo(Math.max(t[t.length - 1], fila.duracion_s ?? 0))} y={{ min: lento, max: rapido, marcas }} altura={190} margen={{ t: 10, r: 12, b: 24, l: 44 }}
        detalle={(x) => { const i = indiceMasCercano(t, x); return { titulo: relojTexto(t[i]), filas: [{ color: '#00A3B8', texto: lisa[i] ? `${ritmoTexto(lisa[i])} /km` : 'Parado' }] }; }}
        descripcion="Ritmo durante el entreno, en minutos por kilómetro (arriba es más rápido)"
      />
    );
  }
  // En bici y demás: velocidad en km/h.
  const kmh = suaviza(series.vel.map((v) => (typeof v === 'number' ? v * 3.6 : null)));
  const validos = kmh.filter((v) => v !== null);
  if (validos.length < 5) return null;
  const max = Math.ceil(Math.max(...validos) / 5) * 5;
  return (
    <GraficaDeLinea
      series={[{ id: 'vel', nombre: 'Velocidad', color: '#00A3B8', ancho: 2.2, area: true, puntos: t.map((x, i) => [x, kmh[i]]) }]}
      x={ejeDeTiempo(Math.max(t[t.length - 1], fila.duracion_s ?? 0))} y={{ min: 0, max, marcas: marcasNumericas(0, max, 5).map((v) => ({ v, etiqueta: String(v) })) }} altura={190}
      detalle={(x) => { const i = indiceMasCercano(t, x); return { titulo: relojTexto(t[i]), filas: [{ color: '#00A3B8', texto: `${(Math.round(kmh[i] * 10) / 10).toFixed(1)} km/h` }] }; }}
      descripcion="Velocidad durante el entreno, en kilómetros por hora"
    />
  );
}

function GraficaDeAltura({ series, fila }) {
  const alt = series.alt;
  if (!alt || (fila.desnivel_pos_m ?? 0) < 15) return null;
  const validos = alt.filter((v) => typeof v === 'number');
  if (validos.length < 5) return null;
  const min = Math.floor(Math.min(...validos) / 10) * 10 - 5;
  const max = Math.ceil(Math.max(...validos) / 10) * 10 + 5;
  const t = series.t;
  return (
    <GraficaDeLinea
      series={[{ id: 'alt', nombre: 'Altura', color: '#8A93A6', ancho: 1.8, area: true, opacidadArea: 0.18, puntos: t.map((x, i) => [x, typeof alt[i] === 'number' ? alt[i] : null]) }]}
      x={ejeDeTiempo(Math.max(t[t.length - 1], fila.duracion_s ?? 0))} y={{ min, max, marcas: marcasNumericas(min, max, 3).map((v) => ({ v, etiqueta: `${v} m` })) }} altura={130}
      margen={{ t: 8, r: 12, b: 24, l: 52 }} descripcion="Altura durante el entreno, en metros"
    />
  );
}

/** ¿La serie trae suficientes valores de esa medida (potencia, cadencia) para dibujarla? */
const hayMedida = (series, campo) => Array.isArray(series?.[campo]) && series[campo].filter((v) => typeof v === 'number' && v > 0).length >= 5;

/** Una medida sencilla en el tiempo (potencia, cadencia): una línea con su eje desde cero y la lectura de cada momento al tocar. `paso`: de cuánto en cuánto sube el eje. */
function GraficaDeUnaMedida({ series, fila, campo, nombre, color, unidad, paso }) {
  const t = series.t;
  const v = series[campo];
  const max = Math.max(paso, Math.ceil(Math.max(...v.filter((x) => typeof x === 'number')) / paso) * paso);
  return (
    <GraficaDeLinea
      series={[{ id: campo, nombre, color, ancho: 2, area: true, opacidadArea: 0.1, puntos: t.map((x, i) => [x, typeof v[i] === 'number' && v[i] > 0 ? v[i] : null]) }]}
      x={ejeDeTiempo(Math.max(t[t.length - 1], fila.duracion_s ?? 0))} y={{ min: 0, max, marcas: marcasNumericas(0, max, 4).map((m) => ({ v: m, etiqueta: String(m) })) }} altura={170}
      detalle={(x) => { const i = indiceMasCercano(t, x); return { titulo: relojTexto(t[i]), filas: [{ color, texto: `${Math.round(v[i] ?? 0)} ${unidad}` }] }; }}
      descripcion={`${nombre} durante el entreno, en ${unidad}`}
    />
  );
}

/** La tabla de vueltas: tiempo, distancia, ritmo (con barra: más larga = más rápida), pulso. */
function TablaDeVueltas({ vueltas, deporte }) {
  const conRitmo = DEPORTES[deporte]?.ritmo;
  const ritmos = vueltas.map((v) => v.ritmo).filter((r) => r > 0);
  const rapido = Math.min(...ritmos);
  const lento = Math.max(...ritmos);
  const celda = { fontSize: 14, fontWeight: 700, color: LT.text, ...NUM_STYLE };
  const cabecera = { fontSize: 13, fontWeight: 700, color: LT.text2, };
  return (
    <div role="table" aria-label="Vueltas" style={{ display: 'flex', flexDirection: 'column' }}>
      <div role="row" style={{ display: 'grid', gridTemplateColumns: '34px 1fr 64px 1.3fr 52px', gap: 8, padding: '0 0 8px', borderBottom: `1px solid ${KP.line}` }}>
        <span role="columnheader" style={cabecera}>#</span>
        <span role="columnheader" style={cabecera}>Tiempo</span>
        <span role="columnheader" style={cabecera}>Dist.</span>
        <span role="columnheader" style={cabecera}>{conRitmo ? 'Ritmo' : 'Promedio'}</span>
        <span role="columnheader" style={{ ...cabecera, textAlign: 'right' }}>FC</span>
      </div>
      {vueltas.map((v) => {
        const mejor = ritmos.length > 1 && v.ritmo === rapido;
        const barra = v.ritmo > 0 && lento > rapido ? 0.35 + 0.65 * ((lento - v.ritmo) / (lento - rapido)) : 0.6;
        return (
          <div key={v.n} role="row" style={{ display: 'grid', gridTemplateColumns: '34px 1fr 64px 1.3fr 52px', gap: 8, alignItems: 'center', padding: '9px 0', borderBottom: `1px solid ${KP.line}` }}>
            <span role="cell" style={{ ...celda, color: LT.text2 }}>{v.n}</span>
            <span role="cell" style={celda}>{relojTexto(v.dur)}</span>
            <span role="cell" style={{ ...celda, fontWeight: 600, color: LT.text2 }}>{v.dist ? (v.dist >= 1000 ? `${(v.dist / 1000).toFixed(2)} km` : `${v.dist} m`) : '—'}</span>
            <span role="cell" style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              {conRitmo && v.ritmo > 0 ? (
                <>
                  <span style={{ ...celda, width: 40 }}>{ritmoTexto(v.ritmo)}</span>
                  <span aria-hidden="true" style={{ flex: 1, height: 8, borderRadius: 4, background: LT.surface2, overflow: 'hidden' }}>
                    <span style={{ display: 'block', height: '100%', width: `${Math.round(barra * 100)}%`, borderRadius: 4, background: mejor ? KP.mint : '#00A3B8' }} />
                  </span>
                </>
              ) : <span style={{ ...celda, fontWeight: 600, color: LT.text2 }}>{v.dist && v.dur ? `${velocidadTexto(v.dist / v.dur)} km/h` : '—'}</span>}
            </span>
            <span role="cell" style={{ ...celda, textAlign: 'right' }}>{v.fc ?? '—'}</span>
          </div>
        );
      })}
    </div>
  );
}

function SeriesDeFuerza({ sets }) {
  const series = sets.filter((s) => s.tipo === 'serie');
  if (!series.length) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      {series.map((s, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: `1px solid ${KP.line}`, fontSize: 14, fontWeight: 700, color: LT.text, ...NUM_STYLE }}>
          <span style={{ width: 28, color: LT.text2 }}>{i + 1}</span>
          <span style={{ flex: 1 }}>{s.reps ? textoDeHecho(s.reps, s.unidad) : '—'}{s.kg ? ` × ${s.kg} kg` : ''}</span>
          <span style={{ color: LT.text2, fontWeight: 600 }}>{s.dur ? duracionTexto(s.dur) : ''}</span>
        </div>
      ))}
    </div>
  );
}

export default function DetalleDeEntreno({ detalle, actividad, sesion = null, unidadPeso = 'kg', conStickers = false, atletaId = null, puedeBorrar, alBorrado }) {
  const { cargando, fallo, fila, series, soloApp, porSerie, fcMax, reintenta } = detalle;
  const pregunta = useConfirmacion();
  const [borrando, setBorrando] = useState(false);
  const [errorAlBorrar, setErrorAlBorrar] = useState(null);
  const [verStickers, setVerStickers] = useState(false);

  const conRitmo = DEPORTES[fila.deporte]?.ritmo;
  const vueltas = fila.vueltas ?? [];
  const kmExtra = fila.metricas?.km ?? [];
  const sets = fila.metricas?.sets ?? [];
  const tieneRuta = !!series?.ruta;
  const nota = String(sesion?.registro?.notes ?? '').trim();
  // Los stickers para redes (solo los ve el propio atleta): con los datos del reloj (más las series y kilos si fue a la vez una sesión guiada), o con lo que
  // midió la app si fue una sesión guiada sin reloj. `null` si no hay ninguno que mostrar.
  const nombreDelEntreno = fila.titulo || (soloApp ? sesion?.nombre : null) || nombreDelDeporte(fila.deporte);
  // El tipo: el de la sesión del plan si fue una (el que eligió el coach), o el de la actividad.
  const tipoDeSesion = useTipoDeSesion();
  const coachId = usePlanOpcional()?.programaActivo?.profesionalId ?? null;
  const tipo = useMemo(() => {
    const deSesion = sesion ? tipoDeSesion(sesion.id) : null;
    if (deSesion) return deSesion;
    const act = actividadDeEntreno(fila);
    return act ? { nombre: act.nombre, icono: act.icono } : null;
  }, [sesion, tipoDeSesion, fila]);
  const entreno = useMemo(() => {
    if (!conStickers || cargando) return null;
    const e = soloApp
      ? entrenoDeSesion({ registro: sesion?.registro, inicioMs: sesion?.inicio, finMs: sesion?.fin, pausaMs: sesion?.pausa ?? 0, nombre: nombreDelEntreno, tipo, unidadPeso, id: sesion?.id ?? null })
      : entrenoDeActividad({ fila, series, registro: sesion?.registro ?? null, nombre: nombreDelEntreno, tipo, plan: !!sesion, unidadPeso });
    return e && catalogo(ficha(e)).length ? e : null;
  }, [conStickers, cargando, series, soloApp, fila, sesion, unidadPeso, nombreDelEntreno, tipo]);
  // Al abrir la hoja: el historial del año (Semana, Mes, Racha) y, si fue del plan, el @usuario del coach.
  const cargarStickers = useCallback(async () => {
    const [historial, coach] = await Promise.all([
      cargaHistorial({ atletaId: atletaId ?? fila.atleta_id, inicioMs: entreno.inicioMs, tipoDeSesion }),
      entreno.plan ? coachDe(coachId) : null,
    ]);
    return { ...entreno, historial, coach };
  }, [entreno, atletaId, fila.atleta_id, tipoDeSesion, coachId]);

  async function borrar() {
    const va = await pregunta({
      titulo: '¿Borrar este entreno?', detalle: 'Se quita del historial y de las gráficas. Si lo vuelves a importar, regresa.', confirmar: 'Sí, borrarlo', peligro: true,
    });
    if (!va) return;
    setBorrando(true);
    setErrorAlBorrar(null);
    try { await borraActividad(actividad.id); alBorrado?.(); } catch { setErrorAlBorrar('No se pudo borrar. Revisa tu conexión e inténtalo otra vez.'); setBorrando(false); }
  }

  if (cargando) return <Cargando texto="Cargando el entreno…" />;
  return (
    <>
      {fallo && (
        <AvisoDeFallo onClick={reintenta} texto="No se pudieron cargar el pulso, la ruta ni las vueltas de este entreno. Lo demás sí se ve." />
      )}
        {porSerie && <PorSerie resultado={porSerie} unidadPeso={unidadPeso} conReloj={!soloApp} fcMax={fcMax} todasAbiertas />}
        {/* Los kilómetros (o las vueltas) son a una carrera lo que los ejercicios al gym: van aquí arriba, antes de las gráficas. */}
        {vueltas.length > 1 && <Seccion titulo={vueltas[0]?.tipo === 'km' ? 'Por kilómetro' : 'Vueltas del reloj'}><Tarjeta relleno={14}><TablaDeVueltas vueltas={vueltas} deporte={fila.deporte} /></Tarjeta></Seccion>}
        {kmExtra.length > 1 && <Seccion titulo="Por kilómetro"><Tarjeta relleno={14}><TablaDeVueltas vueltas={kmExtra} deporte={fila.deporte} /></Tarjeta></Seccion>}
      {/* Lo que el atleta escribió al terminar («Notas para tu coach» / «Tus notas»). */}
      {nota && (
        <Seccion titulo="Nota del entreno">
          <Tarjeta relleno={14}><div style={{ fontSize: 15, fontWeight: 500, color: LT.text, lineHeight: 1.45, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{nota}</div></Tarjeta>
        </Seccion>
      )}
        {series?.fc && (
          <Seccion titulo="Pulso" ayuda="Las franjas de color son las zonas de pulso: cuanto más arriba, más duro. Arrastra el dedo (o el cursor) por la gráfica para ver el valor de cada momento. Las líneas punteadas verticales son cambios de vuelta.">
            <Tarjeta relleno={12}>
              {fcMax ? <GraficaDePulso series={series} fila={fila} fcMax={fcMax} /> : null}
            </Tarjeta>
          </Seccion>
        )}
        {!fallo && !series?.fc && fila.fc_media > 0 && (
          <Seccion titulo="Pulso"><div style={{ fontSize: 14.5, color: LT.text2, fontWeight: 500, lineHeight: 1.45 }}>De este entreno solo se guardó el resumen: pulso medio {fila.fc_media} lpm y máximo {fila.fc_max} lpm. Las gráficas no están (es un entreno viejo de una importación grande).</div></Seccion>
        )}
        {!fallo && !series && !(fila.fc_media > 0) && !soloApp && (
          <Seccion titulo="Pulso"><div style={{ fontSize: 14.5, color: LT.text2, fontWeight: 500, lineHeight: 1.45 }}>Este entreno no trae pulso medido.</div></Seccion>
        )}
        {series?.vel && (
          <Seccion titulo={conRitmo ? 'Ritmo' : 'Velocidad'}>
            <Tarjeta relleno={12}><GraficaDeRitmo series={series} fila={fila} /></Tarjeta>
            {series.alt && (fila.desnivel_pos_m ?? 0) >= 15 && <Tarjeta relleno={12} style={{ marginTop: 10 }}><div style={{ fontSize: 12, fontWeight: 700, color: LT.text2, margin: '0 0 2px 4px' }}>Altura</div><GraficaDeAltura series={series} fila={fila} /></Tarjeta>}
          </Seccion>
        )}
        {hayMedida(series, 'pot') && <Seccion titulo="Potencia"><Tarjeta relleno={12}><GraficaDeUnaMedida series={series} fila={fila} campo="pot" nombre="Potencia" color="#E8590C" unidad="W" paso={50} /></Tarjeta></Seccion>}
        {hayMedida(series, 'cad') && <Seccion titulo="Cadencia"><Tarjeta relleno={12}><GraficaDeUnaMedida series={series} fila={fila} campo="cad" nombre="Cadencia" color="#7C3AED" unidad={fila.deporte === 'bici' ? 'rpm' : 'pasos/min'} paso={20} /></Tarjeta></Seccion>}
        {fila.zonas_s?.some((s) => s > 0) && (
          <Seccion titulo="Tiempo en cada zona" ayuda="Las zonas se calculan con el pulso máximo del atleta. Z1 es muy suave y Z5 es esfuerzo máximo. Debajo dice con qué números se calcularon, por si hay que corregirlos.">
            <Tarjeta><BarraDeZonas segundos={fila.zonas_s} fcMax={fcMax} /></Tarjeta>
            {fila.umbrales && (
              <div style={{ marginTop: 8, fontSize: 12.5, fontWeight: 600, color: LT.text2, lineHeight: 1.45 }}>
                Calculado con pulso máximo {fila.umbrales.fc_max} lpm ({METODOS[fila.umbrales.metodo?.fc_max] ?? 'estimado'}) y en reposo {fila.umbrales.fc_reposo} lpm ({METODOS[fila.umbrales.metodo?.fc_reposo] ?? 'estimado'}).
              </div>
            )}
          </Seccion>
        )}
        {tieneRuta && <Seccion titulo="Ruta"><RutaEnMapa lat={series.ruta.lat} lon={series.ruta.lon} /></Seccion>}
        {sets.length > 0 && <Seccion titulo="Series"><Tarjeta relleno={14}><SeriesDeFuerza sets={sets} /></Tarjeta></Seccion>}

      {(entreno || puedeBorrar) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 18 }}>
          {entreno ? <Boton pequeno icono={Share2} onClick={() => setVerStickers(true)}>Stickers</Boton> : <span />}
          {puedeBorrar && (
            <button
              type="button" onClick={borrar} disabled={borrando} className="kp-press"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 40, padding: '0 10px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, color: KP.danger, touchAction: 'manipulation' }}
            >
              <Trash2 size={15} /> {borrando ? 'Borrando…' : 'Borrar este entreno'}
            </button>
          )}
        </div>
      )}
      {errorAlBorrar && <div role="alert" style={{ marginTop: 8, color: KP.danger, fontSize: 13.5, fontWeight: 700 }}>{errorAlBorrar}</div>}
      {verStickers && entreno && (
        <Suspense fallback={null}>
          <HojaDeStickers cargar={cargarStickers} titulo={tituloDeLaHoja({ deporte: fila.deporte, plan: !!sesion })} nombre={nombreDelEntreno} onCerrar={() => setVerStickers(false)} />
        </Suspense>
      )}
    </>
  );
}
