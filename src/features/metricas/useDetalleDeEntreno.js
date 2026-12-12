import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Dumbbell, Flame, Footprints, Gauge, Heart, HeartPulse, MapPin, Mountain, Zap } from 'lucide-react';
import { desdeKilos, etiquetaUnidad } from '@/lib/unidades';
import { zonaDe } from '@/lib/metricas/calculos';
import { DEPORTES } from '@/lib/metricas/deportes';
import { getActividad, getSeries } from '@/lib/metricasApi';
import { filasPorSerie } from '@/lib/metricas/porSerie';
import { distanciaTexto, duracionTexto, ritmoTexto } from '@/lib/metricas/formato';

/* LO QUE SE SABE DE UN ENTRENO, para su tarjeta (`TarjetaDeEntreno`). La fila completa y las gráficas se piden hasta que se abre (`activo`) y se quedan: cerrarla y
   volverla a abrir no las pide otra vez. Una sesión guiada sin reloj de pulsera (`origen: 'app'`) no tiene qué pedirle a la base: llega completa. */
export function useDetalleDeEntreno({ actividad, sesion = null, unidadPeso = 'kg', activo = true }) {
  const soloApp = actividad.origen === 'app';
  const [estado, setEstado] = useState(() => ({ cargando: !soloApp, fila: soloApp ? actividad : null, series: null, fallo: false }));
  const [vez, setVez] = useState(0);
  const falta = activo && estado.cargando;
  useEffect(() => {
    if (!falta) return undefined;
    let vivo = true;
    Promise.all([getActividad(actividad.id), getSeries(actividad.id)]).then(
      ([fila, series]) => { if (vivo) setEstado({ cargando: false, fila: fila ?? actividad, series, fallo: false }); },
      () => { if (vivo) setEstado({ cargando: false, fila: actividad, series: null, fallo: true }); },
    );
    return () => { vivo = false; };
    // Se pide una vez por entreno (la tarjeta lleva `key` por entreno) y otra con «Reintentar».
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [falta, vez]);
  const reintenta = () => { setEstado((s) => ({ ...s, cargando: true, fallo: false })); setVez((v) => v + 1); };

  const fila = estado.fila ?? actividad;
  const porSerie = useMemo(
    () => (sesion && !estado.cargando ? filasPorSerie(sesion, { actividad: soloApp ? null : fila, series: estado.series }) : null),
    [sesion, estado.cargando, estado.series, fila, soloApp],
  );
  const fcMax = fila.umbrales?.fc_max ?? null;

  const mosaicos = useMemo(() => {
    const conRitmo = DEPORTES[fila.deporte]?.ritmo;
    const ritmoMedio = fila.metricas?.ritmo_medio_s_km ?? (fila.distancia_m >= 100 && fila.movimiento_s ? Math.round((fila.movimiento_s / fila.distancia_m) * 1000) : null);
    const kmh = fila.distancia_m >= 100 && (fila.movimiento_s ?? fila.duracion_s) ? (fila.distancia_m / (fila.movimiento_s ?? fila.duracion_s)) * 3.6 : null;
    const kcal = fila.kcal_activas ?? fila.kcal_totales;
    const zonaMedia = fila.fc_media && fcMax ? zonaDe(fila.fc_media, fcMax) : null;
    const distancia = distanciaTexto(fila.distancia_m).split(' ');
    return [
      { icono: Clock, valor: duracionTexto(fila.duracion_s), etiqueta: fila.movimiento_s && fila.duracion_s - fila.movimiento_s > 60 ? `tiempo (${duracionTexto(fila.movimiento_s)} en movimiento)` : 'tiempo' },
      // Del entreno guiado: lo levantado (solo aquí, no por ejercicio) y cuántas piezas del plan hizo.
      porSerie?.resumen.volumenKg > 0 && { icono: Dumbbell, valor: Math.round(desdeKilos(porSerie.resumen.volumenKg, unidadPeso)).toLocaleString('en-US'), unidad: etiquetaUnidad(unidadPeso), etiqueta: 'levantados' },
      fila.distancia_m >= 100 && { icono: MapPin, valor: distancia[0], unidad: distancia[1], etiqueta: 'distancia' },
      conRitmo && ritmoMedio && { icono: Gauge, valor: ritmoTexto(ritmoMedio), unidad: '/km', etiqueta: 'ritmo medio' },
      !conRitmo && kmh && { icono: Gauge, valor: (Math.round(kmh * 10) / 10).toFixed(1), unidad: 'km/h', etiqueta: 'velocidad media' },
      fila.fc_media > 0 && { icono: Heart, valor: fila.fc_media, unidad: 'lpm', etiqueta: zonaMedia ? `pulso medio · Z${zonaMedia}` : 'pulso medio' },
      fila.fc_max > 0 && { icono: HeartPulse, valor: fila.fc_max, unidad: 'lpm', etiqueta: 'pulso máximo' },
      soloApp && { icono: Heart, valor: '—', etiqueta: 'sin reloj' },
      kcal > 0 && { icono: Flame, valor: Math.round(kcal), unidad: 'kcal', etiqueta: fila.kcal_activas ? 'calorías activas' : 'calorías' },
      porSerie?.resumen.bloques > 0 && { icono: Check, valor: `${porSerie.resumen.bloquesHechos} de ${porSerie.resumen.bloques}`, etiqueta: porSerie.resumen.bloques === 1 ? 'bloque hecho' : 'bloques hechos' },
      fila.desnivel_pos_m > 0 && { icono: Mountain, valor: Math.round(fila.desnivel_pos_m), unidad: 'm', etiqueta: 'de subida' },
      fila.cadencia_media > 0 && { icono: Footprints, valor: Math.round(fila.cadencia_media), unidad: conRitmo ? 'ppm' : 'rpm', etiqueta: 'cadencia' },
      fila.potencia_media > 0 && { icono: Zap, valor: fila.potencia_media, unidad: 'W', etiqueta: 'potencia media' },
    ].filter(Boolean);
  }, [fila, fcMax, porSerie, unidadPeso, soloApp]);

  return { ...estado, fila, soloApp, porSerie, fcMax, mosaicos, reintenta };
}
