import { useEffect, useMemo, useState } from 'react';
import { listActividades } from '@/lib/metricasApi';
import { diasEntre, hoyLocal, sumaDias } from '@/lib/metricas/forma';
import { comoEntreno, sesionesGuiadas, uneConActividades } from '@/lib/metricas/porSerie';
import { diaDe, entrenosPorDia } from '@/lib/semanasDelPlan';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const VENTANA = 35;

/** «el último hoy», «ayer», «el miércoles» (de los últimos 6 días) o «el 26 de nov». */
export function diaDelUltimo(dia, hoy) {
  const hace = diasEntre(dia, hoy);
  if (hace <= 0) return 'hoy';
  if (hace === 1) return 'ayer';
  const d = new Date(`${dia}T12:00:00Z`);
  return hace < 7 ? `el ${DIAS[d.getUTCDay()]}` : `el ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}

/**
 * LO POCO QUE LA FICHA DEL COACH NECESITA DE SUS ENTRENOS (12 dic 2026): cuántos hizo cada día fuera de su plan y cuándo fue el último. Solo pide los últimos 35 días (sin
 * gráficas); lo demás lo pide «Entrenos y métricas» al abrirse. `estado`: el `user_app_state.data` que la ficha ya tiene. `almacen`: las sesiones de SU plan.
 * `vuelve`: al cambiar (se cerró la página, pudo importar o borrar algo) se vuelve a pedir. `{ fueraDe(dia), textoDelUltimo }`; si no cargó, sin puntos y sin texto.
 */
export function useEntrenosDeLaFicha(atletaId, estado, almacen, vuelve = null) {
  const [filas, setFilas] = useState(null);
  const abierta = !!vuelve;
  useEffect(() => {
    if (!atletaId || abierta) return undefined;
    let vivo = true;
    listActividades(atletaId, { desdeDia: sumaDias(hoyLocal(), -VENTANA) }).then((x) => { if (vivo) setFilas(x); }, () => {});
    return () => { vivo = false; };
  }, [atletaId, abierta]);
  return useMemo(() => {
    if (!filas) return { fueraDe: () => 0, textoDelUltimo: null };
    const hoy = hoyLocal();
    const guiadas = sesionesGuiadas(estado);
    const recientes = guiadas.filter((s) => diaDe(s.inicio) >= sumaDias(hoy, -VENTANA));
    const { porActividad, sueltas } = uneConActividades(recientes, filas);
    const porDia = entrenosPorDia({ actividades: filas, sesionDe: porActividad, sueltas, almacen, comoEntreno });
    const ultimo = [...porDia.keys()].sort().pop() ?? (guiadas.length ? diaDe(guiadas[guiadas.length - 1].inicio) : null);
    return {
      fueraDe: (dia) => (porDia.get(dia) ?? []).filter((x) => !x.delPlan).length,
      textoDelUltimo: ultimo ? `el último ${diaDelUltimo(ultimo, hoy)}` : 'sin entrenos en el último mes',
    };
  }, [filas, estado, almacen]);
}
