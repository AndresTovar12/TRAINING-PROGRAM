/* LA FICHA ANOTA CADA SERIE CON ✓ (16 dic 2026, rediseño de «Entrenar», cambio 2; prototipo https://claude.ai/artifact/7V3ct5TvP2NbLXWS1ysKGp).

   Antes, quien anotaba en la ficha del ejercicio (sin la guía) solo escribía en `exercises[idx]` y nunca marcaba la sesión: para el coach ese día salía «Saltada».
   Ahora la ficha enseña una fila por serie (o por vuelta, en una bi-serie o un circuito) con lo planeado ya lleno, y su ✓ marca ESE paso igual que «Listo» en la
   guía: la misma clave en `entreno.hechos` (`<idx>.<vuelta>.0`) y lo mismo en `exercises[idx]` (`exDataTrasListo`). Lo que se marca en una se ve en la otra.

   Todo es puro (sin pantalla): `scripts/prueba-ficha-de-series.mjs`. La pantalla es `features/training/FichaEjercicio.jsx`. */
import { marcaListo, leeAvance } from './entreno.js';
import { cantidadPlaneada, exDataTrasListo, textoDeLoPlaneado } from './entrenoDatos.js';
import { esPasoConGps } from './recorrido.js';
import { cargaPorPorcentaje } from './cargaPorcentaje.js';
import { aKilos, desdeKilos, etiquetaUnidad } from './unidades.js';

/**
 * Los kilos que pide un paso (de un peso fijo o del % de su 1RM), como los enseña la guía: `{ valor, numero, unidad, aprox, kg }` o `null`. `ex`: el ejercicio del
 * día (`dia.exercises[paso.idx]`). `salud`: un paciente de un fisio no tiene 1RM. La misma cuenta que `kilosDe` en `EntrenoDelDia`.
 */
export function kilosDelPaso(paso, ex, { oneRMs = null, salud = false, unidad = 'kg' } = {}) {
  if (!paso || paso.tipo !== 'ejercicio' || !paso.meta) return null;
  const u = etiquetaUnidad(unidad);
  if (paso.meta.tipo === 'kg' && paso.meta.min > 0) {
    const valor = unidad === 'lb' ? Math.round(desdeKilos(paso.meta.min, 'lb') / 5) * 5 : paso.meta.min;
    return { valor, numero: valor, unidad: u, aprox: false, kg: String(paso.meta.min) };
  }
  if (paso.meta.tipo === 'pct' && !salud) {
    const c = cargaPorPorcentaje({ ...(ex ?? {}), intensity: paso.meta.texto }, oneRMs, unidad);
    if (c && !c.falta) return { valor: c.desde === c.hasta ? c.desde : `${c.desde}–${c.hasta}`, numero: c.desde, unidad: u, aprox: true, kg: String(aKilos(c.desde, unidad)) };
  }
  return null;
}

/** ¿Este paso se marca con ✓ en la ficha? Un ejercicio de un solo lapso y sin GPS. Los Sets con reloj (AMRAP, EMOM, lapsos) y los pasos con GPS se quedan como antes. */
export const seMarcaEnLaFicha = (paso) => !!paso && paso.tipo === 'ejercicio' && paso.idx !== undefined && !(paso.lapsos > 1) && !esPasoConGps(paso);

/** Los pasos de un ejercicio que se marcan en su ficha, en orden (una vuelta cada uno). */
export const pasosDelEjercicio = (plan, idx) => (plan?.pasos ?? []).filter((p) => p.idx === idx && seMarcaEnLaFicha(p));

// En una bi-serie o un circuito el ejercicio se hace por VUELTAS (alterna con el otro); solo, por SERIES.
const porVueltas = (paso) => (paso?.ejerciciosEnSerie ?? 1) > 1;

const marcaDe = (av, paso) => {
  const m = av.hechos[paso.clave];
  // Una marca de otro ejercicio que estuvo en ese lugar (el coach lo cambió) no cuenta: como en la guía.
  return m && (m.n === undefined || m.n === String(paso.nombre ?? '').slice(0, 40)) ? m : null;
};

/**
 * Las filas de la ficha: `[{ paso, clave, rotulo, n, hecha, cambiada, texto, planeado, reps, kg }]`. `planeado`: lo que pide el plan, siempre. `texto`: lo planeado («8 reps · 95 lb») o, si la serie se marcó con otros
 * valores, lo que hizo. `reps`/`kg`: lo que tiene la fila para empezar a cambiarla (`kg` en kilos, como texto). `kilosDe(paso)`: los de `kilosDelPaso`.
 */
export function filasDeLaFicha({ plan, idx, entreno, kilosDe = () => null, unidad = 'kg' }) {
  const av = leeAvance(entreno);
  const u = etiquetaUnidad(unidad);
  return pasosDelEjercicio(plan, idx).map((paso) => {
    const marca = marcaDe(av, paso);
    const kilos = kilosDe(paso);
    const reps = marca?.reps ?? cantidadPlaneada(paso);
    const kg = marca?.kg ?? kilos?.kg ?? null;
    const cambiada = !!marca && (marca.reps !== undefined || marca.kg !== undefined);
    let texto = textoDeLoPlaneado(paso, kilos);
    if (cambiada) {
      const unidadReps = paso.termina?.unidad && paso.termina.unidad !== 'cluster' ? paso.termina.unidad : 'reps';
      texto = [reps ? `${reps} ${unidadReps}` : null, kg ? `${desdeKilos(Number(kg), unidad)} ${u}` : null].filter(Boolean).join(' · ');
    }
    // estilo-ok: el rótulo «SERIE 1» / «VUELTA 1» va en mayúsculas, como en el prototipo del 16 dic 2026
    return { paso, clave: paso.clave, rotulo: porVueltas(paso) ? 'VUELTA' : 'SERIE', n: paso.vuelta, hecha: !!marca, cambiada, texto, planeado: textoDeLoPlaneado(paso, kilos), reps: reps ?? '', kg: kg ?? '' };
  });
}

/** Cuánto lleva un ejercicio: `{ hechas, total, palabra: 'series' | 'vueltas' }`, o `null` si no se marca en la ficha. Para la pastilla de la lista del día. */
export function avanceDelEjercicio(plan, entreno, idx) {
  const pasos = pasosDelEjercicio(plan, idx);
  if (!pasos.length) return null;
  const av = leeAvance(entreno);
  return { hechas: pasos.filter((p) => marcaDe(av, p)).length, total: pasos.length, palabra: porVueltas(pasos[0]) ? 'vueltas' : 'series' };
}

/**
 * «Sigue: …» al pie de la ficha: el siguiente paso pendiente en el orden de la guía, después del último que se marcó de este ejercicio (en una bi-serie, el del otro
 * ejercicio de la misma vuelta). `{ paso, texto, azul }` o `null` si no queda nada («Volver al día»). Va azul si este ejercicio ya está completo o si el siguiente es del
 * mismo Set y aquí ya se marcó algo; si no, gris.
 */
export function siguienteDeLaFicha(plan, entreno, idx) {
  const pasos = (plan?.pasos ?? []).filter((p) => p.tipo !== 'descanso');
  const av = leeAvance(entreno);
  const hecho = (p) => !!av.hechos[p.clave] || !!av.saltados[p.clave];
  const marcados = pasos.map((p, k) => (p.idx === idx && hecho(p) ? k : -1)).filter((k) => k >= 0);
  const desde = marcados.length ? Math.max(...marcados) : pasos.findIndex((p) => p.idx === idx);
  const fuera = (p) => p.idx !== idx && !hecho(p) && !p.opcional;
  const sig = pasos.find((p, k) => k > desde && fuera(p)) ?? pasos.find(fuera) ?? null;
  if (!sig) return null;
  const mios = pasosDelEjercicio(plan, idx);
  const completo = mios.length > 0 && mios.every((p) => hecho(p));
  const mismoSet = marcados.length > 0 && sig.serie === mios[0]?.serie;
  const conVuelta = sig.tipo === 'ejercicio' && sig.vueltas > 1;
  const texto = `Sigue: ${sig.nombre ?? 'el siguiente'}${conVuelta ? ` · ${porVueltas(sig) ? 'vuelta' : 'serie'} ${sig.vuelta}` : ''}`;
  return { paso: sig, texto, azul: completo || mismoSet };
}

/**
 * Marca una serie desde la ficha: lo mismo que «Listo» en la guía (`marcaListo` con su clave y `exDataTrasListo`). `real`: `{ reps, kg }` SOLO si cambió lo planeado
 * (`kg` en kilos). Si no había `inicio`, el primer ✓ lo pone: ahí empieza el entreno. Devuelve la sesión nueva.
 */
export function marcaDesdeLaFicha({ plan, registro, paso, ahora, real, kilos = null, conPeso = false }) {
  const limpio = {};
  if (real?.reps !== undefined && String(real.reps) !== String(cantidadPlaneada(paso) ?? '')) limpio.reps = String(real.reps);
  if (real?.kg !== undefined && String(real.kg) !== String(kilos?.kg ?? '')) limpio.kg = String(real.kg);
  const reales = Object.keys(limpio).length ? limpio : undefined;
  const siguiente = { ...registro, entreno: marcaListo(plan, registro?.entreno, ahora, reales, paso.clave) };
  const dato = exDataTrasListo({ paso, exData: registro?.exercises?.[paso.idx], kgPlaneados: kilos?.kg ?? null, conPeso, real: reales });
  return dato ? { ...siguiente, exercises: { ...(registro?.exercises || {}), [paso.idx]: dato } } : siguiente;
}

/** Quita la marca de una serie (tocar ✓ otra vez). Lo anotado en `exercises` se queda: es lo que hizo; la marca dice si la cuenta como hecha. */
export function quitaDesdeLaFicha(registro, paso) {
  const e = registro?.entreno;
  if (!e?.hechos?.[paso.clave] && !e?.saltados?.[paso.clave]) return registro;
  const hechos = { ...(e.hechos ?? {}) };
  const saltados = { ...(e.saltados ?? {}) };
  delete hechos[paso.clave];
  delete saltados[paso.clave];
  return { ...registro, entreno: { ...e, hechos, saltados } };
}
