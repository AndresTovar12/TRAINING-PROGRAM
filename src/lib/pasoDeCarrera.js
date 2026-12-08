/* UN PUNTO DEL GPS EN LA CARRERA (2 nov 2026). Lo que hace la carrera libre con cada punto que llega, sin pantalla ni red: primero la pausa automática
   (`decidePausaAutomatica`) y, si no está en pausa, sumarlo a la ruta (`agregaPunto`). Las dos escuchan lo mismo: `decideMarcha`, por familia (a pie con el
   rebote del cuerpo, sobre ruedas con el GPS; 3 nov 2026). Con cada aviso de rebote (uno por segundo) también se decide, sin punto: así la pausa no espera al GPS.

   Vive aparte para que la pantalla (`useCronometroLibre`) y la prueba que reproduce una traza grabada en el iPhone (`scripts/prueba-ruta.mjs`, `lib/trazaGps.js`)
   hagan EXACTAMENTE lo mismo. */

import { agregaPunto, metrosEntrePuntos } from './ubicacion.js';
import { decideMarcha, decidePausaAutomatica, familiaDelDeporte, pausa, pausaConVelocidad, reanuda, segundosDe, sinPausaAutomatica } from './entrenoLibre.js';
import { senales } from './sensorDeMovimiento.js';

/** Cuánto (s) se recuerdan las lecturas del GPS para la pausa automática (el «GPS bueno» mira 10 s). */
const RECUERDA_S = 15;

/** La familia del cronómetro ('pie' | 'ruedas' | null): la de su actividad; uno guardado antes del 3 nov 2026, la de su deporte. */
export const familiaDe = (c) => c?.desplazamiento ?? familiaDelDeporte(c?.deporte);

/**
 * El estado con el que arranca una carrera: `{ cronometro, muestras, lecturas, metros, arranque, reanudadoEn, pausadoEn, pausasAlUltimo }`. `arranque` (ms): cuándo
 * arrancó o se reanudó por última vez (la pausa nunca cuenta desde antes). `reanudadoEn`/`pausadoEn` (ms): cuándo fue la última reanudación y la última pausa
 * automática. `pausasAlUltimo` (ms): lo que llevaba de pausas el cronómetro cuando entró el último punto; si ya es otro, hubo una pausa y el siguiente punto
 * queda marcado (`sp`, ver `agregaPunto`) para que el ritmo de ahora no mida una ventana que la cruce.
 */
export const carreraNueva = (cronometro, muestras = []) => ({
  cronometro, muestras, lecturas: [], metros: 0, arranque: cronometro?.inicio ?? 0, reanudadoEn: null, pausadoEn: null, pausasAlUltimo: cronometro?.pausas ?? 0,
});

/**
 * Un punto `{ lat, lon, precision, vel?, ... }` que llegó a la hora `ahoraMs`, o `null` (un aviso del sensor: solo se decide la pausa). `sensor`: lo que se sabe
 * del sensor de movimiento (`sensorDeMovimiento.js`) o `null` (la web). `pausaAutomatica`: el ajuste. Devuelve el estado nuevo (los mismos objetos si nada
 * cambió) con `accion` ('pausa' | 'reanuda' | null), `parado` (para `enVivo`: el ritmo se apaga), `marcha` (el cambio de marcha, `{ a: 'quieto' | 'en-marcha', motivo }`, para la traza) y `v` (lo que dijo
 * `decideMarcha` para los metros).
 */
export function pasoDeCarrera(e, punto, ahoraMs, { sensor = null, pausaAutomatica = true } = {}) {
  let { cronometro: c, muestras, lecturas, metros, arranque, reanudadoEn = null, pausadoEn = null, pausasAlUltimo } = e;
  const base = { lecturas, metros, arranque, reanudadoEn, pausadoEn, pausasAlUltimo };
  if (!c) return { ...e, ...base, accion: null, marcha: null, v: null, parado: false };
  const ahoraS = ahoraMs / 1000;
  if (punto && typeof punto.lat === 'number') {
    lecturas = [...lecturas.filter((x) => ahoraS - x.t <= RECUERDA_S), { t: ahoraS, vel: punto.vel, pre: punto.precision, lat: punto.lat, lon: punto.lon }];
  }
  const familia = familiaDe(c);
  const lee = familia && !sinPausaAutomatica(c) ? decideMarcha(familia, sensor ? senales(sensor, ahoraMs) : null, lecturas, ahoraS, { conVelocidad: pausaConVelocidad(c), lugarDePausa: c.lugarDePausa ?? null }) : null;
  // `parado` (8 dic 2026): 3 s sin rebote y sin avance claro; el ritmo en vivo se apaga (`enVivo`). Vale aunque la pausa automática esté apagada.
  const parado = !!lee?.parado;
  // «Pausa automática» apagada (o nadar, que no la tiene): nada de esto corre (ni la pausa ni «sin rebote no suma»); la ruta, con las reglas del GPS.
  const m = pausaAutomatica ? lee : null;
  const v = m?.metros ? { v: m.metros } : null;
  let accion = null;
  let marcha = null;
  if (m) {
    const estado = c.pausadoEn == null ? 'corriendo' : (c.automatica ? 'pausa' : null);
    const d = estado ? decidePausaAutomatica(estado, m, ahoraS, { reanudadoEnS: reanudadoEn != null ? reanudadoEn / 1000 : null, pausadoEnS: pausadoEn != null ? pausadoEn / 1000 : null }) : null;
    if (d?.accion === 'pausa') {
      // La pausa cuenta desde que se detuvo (nunca antes de que arrancara o se reanudara). Lo anotado PARADO en esos segundos (`q`, cero metros) se quita: el
      // tiempo de la ruta no va hacia atrás. LO YA CONTADO NO SE QUITA (8 dic 2026: la distancia bajó de 1.57 a 1.56 km con una pausa en falso): si en esos
      // segundos hay un punto que sumó metros, la pausa empieza en él, y la distancia en pantalla nunca baja.
      let desde = Math.min(ahoraMs, Math.max(Math.round(d.desde * 1000), arranque ?? 0, c.inicio));
      const tope = segundosDe(pausa(c, desde), ahoraMs);
      let corta = muestras.length;
      while (corta > 0 && muestras[corta - 1].t > tope && muestras[corta - 1].q) corta -= 1;
      const ultimaQueda = muestras[corta - 1];
      if (ultimaQueda && ultimaQueda.t > tope) {
        desde = Math.min(ahoraMs, c.inicio + (c.pausas ?? 0) + ultimaQueda.t * 1000);
      }
      // Dónde estaba al pausar (la última lectura buena): reanudar por GPS pide alejarse de ahí (`LEJOS_DE_LA_PAUSA_M`).
      c = pausa(c, desde, { automatica: true, lugar: lecturas.filter((x) => x.pre <= 20).at(-1) ?? null });
      const quedan = muestras.slice(0, corta);
      return {
        cronometro: c, muestras: quedan.length === muestras.length ? muestras : quedan, lecturas, metros, arranque, reanudadoEn, pausadoEn: ahoraMs, pausasAlUltimo,
        accion: 'pausa', marcha: { a: 'quieto', motivo: d.motivo }, v, parado,
      };
    }
    if (d?.accion === 'reanuda') {
      c = reanuda(c, Math.min(ahoraMs, Math.max(Math.round(d.desde * 1000), c.pausadoEn)));
      arranque = ahoraMs;
      reanudadoEn = ahoraMs;
      accion = 'reanuda';
      marcha = { a: 'en-marcha', motivo: d.motivo };
    }
  }
  const sigue = { cronometro: c, lecturas, metros, arranque, reanudadoEn, pausadoEn, pausasAlUltimo, accion, marcha, v, parado };
  if (c.pausadoEn != null || !punto) return { ...sigue, muestras }; // en pausa (o sin punto) no se mide
  // A la ruta: 'quieto' (sin rebote no suma) o 'mueve'; sin decir nada, las reglas del GPS.
  // Si desde el último punto hubo una pausa (a mano o automática), este queda marcado: en la pausa no llegan puntos y el tiempo no cuenta.
  const trasPausa = pausasAlUltimo != null && (c.pausas ?? 0) !== pausasAlUltimo;
  const nuevas = agregaPunto(muestras, punto, segundosDe(c, ahoraMs), v?.v ?? null, { trasPausa });
  if (nuevas !== muestras && muestras.length) metros += metrosEntrePuntos(muestras[muestras.length - 1], nuevas[nuevas.length - 1]);
  return { ...sigue, muestras: nuevas, metros, pausasAlUltimo: nuevas !== muestras ? (c.pausas ?? 0) : pausasAlUltimo };
}
