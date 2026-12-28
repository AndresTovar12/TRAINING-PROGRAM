import { useMemo, useState } from 'react';
import { LT, FONT, NUM_STYLE, UI } from '@/lib/theme';
import { etiquetaUnidad } from '@/lib/unidades';
import { facilMedioDuro } from '@/lib/metricas/derivados';
import { diaCorto, duracionTexto, rangoDeSemana, variacionTexto } from '@/lib/metricas/formato';
import { analisisDeFuerza } from '@/lib/metricas/fuerza';
import { PERIODOS_DE_SEMANAS, kilosEnteros, semanaContraLaPasada, semanasDelPeriodo } from '@/lib/metricas/resumenDeSemanas';
import { ZONAS } from '@/lib/metricas/calculos';
import { BarrasApiladas, BarraDeZonas } from './Graficas';
import { COLORES_DE_ZONA } from './graficasUtil';
import CargaYForma from './CargaYForma';
import { Dato, Seccion, Tarjeta } from './Piezas';

/* SEMANAS: cómo va la semana y cómo han ido las anteriores. Junta lo que antes estaba repartido entre «Resumen» (la semana, las 12 semanas, el esfuerzo) y «Carga»
   (la condición, la fatiga y la forma), más los kilos por semana que antes eran de «Fuerza».
   Canvas «Entrenos y métricas · propuesta» (11 dic 2026). Lo que NO hay: cuántas sesiones tenía planeadas la semana (el plan no se cuenta por semana), así que
   no se dice «3 de 4 planeadas»: solo cuántos entrenos van. */

const METRICAS = [
  { id: 'tiempo', titulo: 'Tiempo' }, { id: 'carga', titulo: 'Carga' }, { id: 'kilos', titulo: 'Kilos' }, { id: 'distancia', titulo: 'Distancia' },
];

const miles = (n) => Math.round(n).toLocaleString('es-MX');
const pastilla = (activa, tamano = 36) => ({
  minHeight: tamano, padding: '0 13px', borderRadius: 999, cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, touchAction: 'manipulation',
  border: 'none', background: activa ? LT.blue : UI.relleno, color: activa ? '#fff' : LT.text,
});

/** Una fila de «esta semana contra la pasada»: la cifra de esta semana, la de la pasada a esta altura y cuánto cambió. */
function Fila({ nombre, ahora, antes, cambio, primero = false }) {
  const texto = variacionTexto(cambio);
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) minmax(0, 1fr) 52px', alignItems: 'baseline', gap: 8, padding: '10px 0', borderTop: primero ? 'none' : `1px solid ${LT.border}`, ...NUM_STYLE }}>
      <span style={{ fontSize: 13.5, fontWeight: 700, color: LT.text2 }}>{nombre}</span>
      <span style={{ fontSize: 16.5, fontWeight: 800, color: LT.text, letterSpacing: -0.3, whiteSpace: 'nowrap' }}>{ahora}</span>
      <span style={{ fontSize: 13.5, fontWeight: 600, color: LT.text2, whiteSpace: 'nowrap' }}>{antes}</span>
      <span style={{ whiteSpace: 'nowrap', fontSize: 12.5, fontWeight: 800, color: cambio > 0 ? '#0E9F6E' : cambio < 0 ? '#B45309' : LT.text3, textAlign: 'right' }}>{texto ?? ''}</span>
    </div>
  );
}

function EstaSemana({ d, sinReloj, fuerza, unidadPeso, hoy }) {
  const { lunes } = d.estaSemana;
  const filas = useMemo(() => semanaContraLaPasada({ lista: d.lista, sinReloj, fuerza, hoy, lunes, unidadPeso }), [d.lista, sinReloj, fuerza, hoy, lunes, unidadPeso]);
  return (
    <Tarjeta>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: LT.text }}>Esta semana contra la pasada</h3>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: LT.text3, ...NUM_STYLE }}>{rangoDeSemana(lunes)}</span>
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: LT.text3, margin: '2px 0 6px' }}>De lunes a hoy en las dos.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '64px minmax(0, 1fr) minmax(0, 1fr) 52px', gap: 8, fontSize: 11.5, fontWeight: 800, color: LT.text3 }}>
        <span /><span>Esta</span><span>Pasada</span><span style={{ visibility: 'hidden' }}>↓ 00 %</span>
      </div>
      {filas.map(({ id, ...x }, i) => <Fila key={id} primero={i === 0} {...x} />)}
    </Tarjeta>
  );
}

function UltimasSemanas({ d, guiadas, hoy, semanas, unidadPeso }) {
  const [metrica, setMetrica] = useState('tiempo');
  const u = etiquetaUnidad(unidadPeso);
  const { semanas: lista, hayKilos } = useMemo(() => semanasDelPeriodo({ lista: d.lista, guiadas, hoy, semanas }), [d.lista, guiadas, hoy, semanas]);
  const metricas = hayKilos ? METRICAS : METRICAS.filter((m) => m.id !== 'kilos');
  const actual = metricas.some((m) => m.id === metrica) ? metrica : 'tiempo';
  const barras = useMemo(() => lista.map((s, i) => {
    let partes;
    if (actual === 'tiempo') {
      const conPulso = s.zonas_s.reduce((a, v) => a + v, 0);
      partes = [...s.zonas_s.map((v, k) => ({ valor: v, color: COLORES_DE_ZONA[k], nombre: `Z${k + 1} ${ZONAS[k].nombre}` })), { valor: Math.max(0, s.duracion_s - conPulso), color: '#D5D9E2', nombre: 'Sin pulso' }];
    } else if (actual === 'carga') partes = [{ valor: s.carga, color: LT.blue, nombre: 'Carga' }];
    else if (actual === 'kilos') partes = [{ valor: kilosEnteros(s.kilos, unidadPeso), color: LT.blue, nombre: 'Kilos levantados' }];
    else partes = [{ valor: s.distancia_m / 1000, color: '#00B3C7', nombre: 'Distancia' }];
    return { clave: s.lunes, etiqueta: diaCorto(s.lunes), partes, marca: i === lista.length - 1 };
  }), [lista, actual, unidadPeso]);
  const formato = actual === 'tiempo' ? (v, eje) => (eje ? `${Math.round(v / 3600)} h` : duracionTexto(v))
    : actual === 'carga' ? (v) => String(Math.round(v))
      : actual === 'kilos' ? (v, eje) => (eje && v >= 1000 ? `${Math.round(v / 100) / 10}k` : `${miles(v)} ${u}`)
        : (v, eje) => (eje ? `${Math.round(v)} km` : `${(Math.round(v * 10) / 10).toFixed(1)} km`);
  const total = barras[barras.length - 1]?.partes.reduce((s, p) => s + p.valor, 0) ?? 0;
  return (
    <Tarjeta>
      <div role="group" aria-label="Qué medir" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
        {metricas.map((m) => (
          <button
            key={m.id} type="button" aria-pressed={actual === m.id} onClick={() => setMetrica(m.id)}
            style={{ minHeight: 34, padding: '0 13px', borderRadius: 10, cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, border: 'none', touchAction: 'manipulation', background: actual === m.id ? LT.text : LT.surface2, color: actual === m.id ? '#fff' : LT.text2 }}
          >
            {m.titulo}
          </button>
        ))}
      </div>
      <div style={{ fontSize: 13, fontWeight: 700, color: LT.text2, margin: '0 4px 4px', ...NUM_STYLE }}>Esta semana: <b style={{ color: LT.text }}>{formato(total)}</b></div>
      <BarrasApiladas barras={barras} formato={formato} altura={210} descripcion={`Últimas ${semanas} semanas: ${METRICAS.find((m) => m.id === actual).titulo.toLowerCase()} por semana`} />
      {actual === 'tiempo' && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginTop: 10 }}>
          {ZONAS.map((z, i) => (
            <span key={z.z} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: LT.text2 }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: COLORES_DE_ZONA[i] }} />Z{z.z} {z.nombre}
            </span>
          ))}
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, fontWeight: 600, color: LT.text2 }}><span style={{ width: 9, height: 9, borderRadius: 3, background: '#D5D9E2' }} />Sin pulso</span>
        </div>
      )}
    </Tarjeta>
  );
}

function Intensidad({ d, umbrales }) {
  const g = facilMedioDuro(d.zonas4);
  return (
    <Tarjeta>
      {g ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 14 }}>
            <Dato valor={`${g.facil} %`} etiqueta="fácil (Z1–Z2)" grande />
            <Dato valor={`${g.medio} %`} etiqueta="medio (Z3)" grande />
            <Dato valor={`${g.duro} %`} etiqueta="duro (Z4–Z5)" grande />
          </div>
          <BarraDeZonas segundos={d.zonas4} fcMax={umbrales?.fc_max} />
          {d.conPulso < d.deLas4 && <div style={{ marginTop: 10, fontSize: 12.5, fontWeight: 600, color: LT.text2 }}>{d.deLas4 - d.conPulso} de {d.deLas4} entrenos no traen pulso: no cuentan aquí.</div>}
        </>
      ) : (
        <div style={{ fontSize: 14.5, fontWeight: 500, color: LT.text2, lineHeight: 1.45 }}>Ningún entreno de las últimas 4 semanas trae pulso, así que no se pueden contar las zonas.</div>
      )}
    </Tarjeta>
  );
}

/** `d`: lo derivado del reloj. `guiadas`: sesiones guiadas del atleta. `sinReloj`: las guiadas que no tuvieron reloj (cuentan como entreno). */
export default function Semanas({ d, umbrales, guiadas, sinReloj, hoy, unidadPeso = 'kg' }) {
  const [semanas, setSemanas] = useState(12);
  const fuerza = useMemo(() => analisisDeFuerza(guiadas, { hoy }), [guiadas, hoy]);
  return (
    <div>
      <EstaSemana d={d} sinReloj={sinReloj} fuerza={fuerza} unidadPeso={unidadPeso} hoy={hoy} />

      <div role="group" aria-label="Periodo" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 18 }}>
        {PERIODOS_DE_SEMANAS.map((x) => <button key={x.id} type="button" aria-pressed={semanas === x.id} onClick={() => setSemanas(x.id)} style={pastilla(semanas === x.id)}>{x.titulo}</button>)}
      </div>

      <Seccion titulo={`Últimas ${semanas} semanas`} ayuda="Cada barra es una semana (lunes a domingo); la de esta semana va marcada. En «Tiempo» los colores dicen cuánto de ese tiempo fue fácil, medio o duro según su pulso. «Carga» suma lo que costó cada entreno: una hora justo en su umbral vale 100 puntos. «Kilos» es peso × repeticiones de las series que anotó en el entreno guiado.">
        <UltimasSemanas d={d} guiadas={guiadas} hoy={hoy} semanas={semanas} unidadPeso={unidadPeso} />
      </Seccion>

      <Seccion titulo="Intensidad · últimas 4 semanas" ayuda="Se cuenta el tiempo que pasó en cada zona de pulso. Como referencia, quien entrena resistencia suele hacer cerca del 80 % fácil y 20 % duro; mucho tiempo «medio» deja cansado sin tanto beneficio.">
        <Intensidad d={d} umbrales={umbrales} />
      </Seccion>

      <Seccion titulo="Carga: ¿cómo llega a entrenar?">
        <CargaYForma d={d} />
      </Seccion>
    </div>
  );
}
