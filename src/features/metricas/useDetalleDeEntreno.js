import { useEffect, useMemo, useState } from 'react';
import { Check, Clock, Dumbbell, Flame, Footprints, Gauge, Heart, HeartPulse, MapPin, Mountain, Zap } from 'lucide-react';
import { getActividad, getSeries } from '@/lib/metricasApi';
import { filasPorSerie } from '@/lib/metricas/porSerie';
import { cifrasDelEntreno } from '@/lib/metricas/entrenoCompleto';

/** El ícono de cada cifra. Los números salen de `cifrasDelEntreno`, la misma función que usa el conector de IA. */
const ICONOS = {
  tiempo: Clock, levantados: Dumbbell, distancia: MapPin, ritmo_medio: Gauge, velocidad_media: Gauge, pulso_medio: Heart, pulso_maximo: HeartPulse, sin_reloj: Heart, calorias: Flame,
  bloques_hechos: Check, subida: Mountain, cadencia: Footprints, potencia_media: Zap,
};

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

  const mosaicos = useMemo(() => cifrasDelEntreno({ fila, porSerie, unidadPeso, soloApp }).map((c) => ({ ...c, icono: ICONOS[c.id] })), [fila, porSerie, unidadPeso, soloApp]);

  return { ...estado, fila, soloApp, porSerie, fcMax, mosaicos, reintenta };
}
