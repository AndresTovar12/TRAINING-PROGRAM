import { useMemo } from 'react';
import { Activity, ChevronDown, Dumbbell, Flame, HeartPulse, ListChecks, Route, Timer } from 'lucide-react';
import { KP, FONT, LT, NUM_STYLE, UI } from '@/lib/theme';
import IconoDeTipo from '@/components/IconoDeTipo';
import { nombreDelDeporte } from '@/lib/metricas/deportes';
import { distanciaTexto, duracionTexto, horaTexto } from '@/lib/metricas/formato';
import { filasPorSerie } from '@/lib/metricas/porSerie';
import { desdeKilos, etiquetaUnidad } from '@/lib/unidades';
import DetalleDeEntreno from './DetalleDeEntreno';
import { COLOR_DE_DEPORTE, ICONOS } from './tonos';
import { useDetalleDeEntreno } from './useDetalleDeEntreno';

/* UN ENTRENO DEL DÍA (canvas «Entrenos y métricas · propuesta», tablero «Ficha», 12 dic 2026). Cerrada: el ícono, el nombre, si es de su plan, la hora y de dónde salió,
   lo principal (tiempo, distancia, kilos, pulso, calorías) y la carga. Al tocarla, la MISMA tarjeta se abre: arriba cambia al degradado (azul si es de su plan, morado si
   no) con los mosaicos del resumen, y debajo van los ejercicios y las gráficas (`DetalleDeEntreno`). */

const CURVA = 'cubic-bezier(0.23,1,0.32,1)';

/** Cuántas cosas se ven con la tarjeta cerrada. De la fila de la lista: no hay que pedirle nada a la base. */
function datosDe(a, sesion, unidadPeso) {
  const { resumen } = sesion ? filasPorSerie({ registro: sesion.registro }) : { resumen: null };
  const kcal = a.kcal_activas ?? a.kcal_totales;
  const hechos = (resumen?.series ?? 0) + (resumen?.lapsos ?? 0);
  return [
    a.duracion_s > 0 && { Icono: Timer, texto: duracionTexto(a.duracion_s) },
    a.distancia_m >= 100 && { Icono: Route, texto: distanciaTexto(a.distancia_m) },
    resumen?.volumenKg > 0 ? { Icono: Dumbbell, texto: `${Math.round(desdeKilos(resumen.volumenKg, unidadPeso)).toLocaleString('en-US')} ${etiquetaUnidad(unidadPeso)}` }
      : !(a.distancia_m >= 100) && hechos > 0 && { Icono: ListChecks, texto: `${hechos} ${resumen.series === 0 ? (hechos === 1 ? 'lapso' : 'lapsos') : (hechos === 1 ? 'serie' : 'series')}` },
    a.fc_media > 0 && { Icono: HeartPulse, texto: `${a.fc_media} lpm` },
    kcal > 0 && { Icono: Flame, texto: `${Math.round(kcal)} kcal` },
  ].filter(Boolean);
}

/**
 * `e`: lo de `entrenosPorDia` (`{ a, sesion, delPlan }`). `cara`: cómo se ve su sesión del plan (`caraDeLaSesion`), si se sabe. `fuente`: de dónde salió («App + Apple Watch»,
 * «De su fisio»). `textos`: `{ delPlan, fuera }`, en «su» para el coach y en «tu» para el atleta.
 */
export default function TarjetaDeEntreno({ e, cara, fuente, textos, abierta, alAlternar, unidadPeso, conStickers, atletaId, alBorrado }) {
  const { a, sesion, delPlan } = e;
  const detalle = useDetalleDeEntreno({ actividad: a, sesion, unidadPeso, activo: abierta });
  const datos = useMemo(() => datosDe(a, sesion, unidadPeso), [a, sesion, unidadPeso]);
  const nombre = cara?.nombre || a.titulo || nombreDelDeporte(a.deporte);
  const cuando = `${horaTexto(a.inicio, a.desfase_min)} · ${fuente}`;
  const estimada = a.carga_metodo === 'estimada';
  const color = cara?.actividad.color ?? COLOR_DE_DEPORTE[a.deporte] ?? COLOR_DE_DEPORTE.otro;
  const Icono = ICONOS[a.deporte] ?? Activity;
  // Sin saber si era de su plan (no cargó lo que marcó en la app), no se dice.
  const origen = delPlan === null ? null : delPlan ? textos.delPlan : textos.fuera;
  const sobreColor = 'rgba(255,255,255,0.16)';
  return (
    <article
      className={abierta ? 'tl-entreno tl-entreno-abierto' : 'tl-entreno'}
      style={{ borderRadius: UI.rTarjeta, overflow: 'hidden', background: UI.tarjeta, boxShadow: abierta ? '0 12px 30px rgba(23,51,184,0.18)' : UI.sombraGrupo, transition: 'box-shadow 200ms ease-out', fontFamily: FONT }}
    >
      <div style={{ padding: abierta ? 'clamp(16px, 4vw, 20px)' : '14px 16px', background: abierta ? (delPlan === false ? UI.morado : UI.azul) : UI.tarjeta, color: abierta ? '#fff' : KP.ink }}>
        <button
          type="button" onClick={alAlternar} aria-expanded={abierta} aria-label={`${abierta ? 'Cerrar' : 'Abrir'} ${nombre}, ${cuando}${origen ? `, ${origen}` : ''}`}
          style={{ display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr) auto auto', columnGap: 'clamp(8px, 2.4vw, 14px)', rowGap: 8, alignItems: 'center', width: '100%', padding: 0, border: 'none', background: 'transparent', textAlign: 'left', color: 'inherit', fontFamily: FONT, cursor: 'pointer', touchAction: 'manipulation' }}
        >
          <span aria-hidden="true" style={{ width: 48, height: 48, borderRadius: 15, display: 'grid', placeItems: 'center', background: abierta ? sobreColor : `${color}1F`, color: abierta ? '#fff' : color }}>
            {cara ? <IconoDeTipo id={cara.actividad.icono} nombre={cara.actividad.nombre} size={25} strokeWidth={2} /> : <Icono size={24} />}
          </span>
          <span style={{ minWidth: 0 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px 8px', flexWrap: 'wrap', fontWeight: 800, letterSpacing: -0.3, fontSize: abierta ? 'clamp(20px, 5.4vw, 24px)' : 17, lineHeight: 1.2, overflowWrap: 'anywhere' }}>
              {nombre}
              {origen && <span style={{ fontSize: 11.5, fontWeight: 800, letterSpacing: 0, lineHeight: 1.4, borderRadius: 7, padding: '2px 7px', whiteSpace: 'nowrap', ...(abierta ? { color: '#fff', background: 'rgba(255,255,255,0.18)' } : delPlan ? { color: KP.blueDk, background: KP.blueSoft } : { color: '#5B3BD1', background: KP.violetSoft }) }}>
                {origen}
              </span>}
            </span>
            <span style={{ display: 'block', fontSize: 14, fontWeight: 600, marginTop: 3, color: abierta ? 'rgba(255,255,255,0.85)' : LT.text2, ...NUM_STYLE }}>{cuando}</span>
          </span>
          {a.carga > 0 ? (
            <span title={estimada ? 'Carga estimada (sin pulso)' : 'Carga calculada del pulso'} style={{ textAlign: 'center', padding: '7px 12px', borderRadius: 14, lineHeight: 1.1, background: abierta ? sobreColor : KP.blueSoft, color: abierta ? '#fff' : KP.blue, ...NUM_STYLE }}>
              <span style={{ display: 'block', fontSize: 19, fontWeight: 800 }}>{estimada ? '≈ ' : ''}{Math.round(a.carga)}</span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 700 }}>Carga</span>
            </span>
          ) : <span />}
          <span aria-hidden="true" style={{ display: 'grid', placeItems: 'center', width: 36, height: 36, borderRadius: 18, transition: `transform 200ms ${CURVA}`, transform: abierta ? 'rotate(180deg)' : 'none', background: abierta ? sobreColor : 'transparent', color: abierta ? '#fff' : KP.blue }}>
            <ChevronDown size={20} strokeWidth={2.4} />
          </span>
          {!abierta && datos.length > 0 && (
            <span style={{ gridColumn: '2 / -1', display: 'flex', flexWrap: 'wrap', gap: '6px 18px' }}>
              {datos.map(({ Icono: I, texto }) => (
                <span key={texto} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 15, fontWeight: 700, color: KP.ink, whiteSpace: 'nowrap', ...NUM_STYLE }}><I size={16} color={KP.ink3} />{texto}</span>
              ))}
            </span>
          )}
        </button>
        {abierta && (
          <div className="animate-fade-in" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(118px, 1fr))', gap: 10, marginTop: 18 }}>
            {detalle.mosaicos.map(({ icono: I, valor, unidad, etiqueta }) => (
              <div key={etiqueta} style={{ borderRadius: 16, padding: '13px 14px', background: 'rgba(255,255,255,0.13)', minWidth: 0 }}>
                <I size={19} color="#fff" strokeWidth={2.2} aria-hidden="true" />
                <div style={{ marginTop: 6, display: 'flex', alignItems: 'baseline', gap: 4, flexWrap: 'wrap', ...NUM_STYLE }}>
                  <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.4, lineHeight: 1.15 }}>{valor}</span>
                  {unidad && <span style={{ fontSize: 14, fontWeight: 700, opacity: 0.88 }}>{unidad}</span>}
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 500, opacity: 0.92, marginTop: 1, lineHeight: 1.3 }}>{etiqueta}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      {abierta && (
        <div className="animate-fade-in" style={{ padding: '2px 14px 16px' }}>
          <style>{BORDES}</style>
          <DetalleDeEntreno
            detalle={detalle} actividad={a} sesion={sesion} unidadPeso={unidadPeso} conStickers={conStickers} atletaId={atletaId} puedeBorrar={a.origen !== 'app'} alBorrado={alBorrado}
          />
        </div>
      )}
    </article>
  );
}
// estilo-ok: las tarjetas de adentro van sobre blanco; sin una línea no se sabe dónde acaba cada ejercicio
const BORDES = `.tl-entreno-abierto .tl-bloque,.tl-entreno-abierto .tl-tarjeta{border:1px solid ${KP.line}}.tl-entreno-abierto section:first-of-type{margin-top:14px !important}`;
