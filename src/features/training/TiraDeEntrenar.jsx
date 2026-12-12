import { useState } from 'react';
import CarruselDeSemanas from '@/components/CarruselDeSemanas';
import { BotonDeDia } from '@/features/training/home/TiraDeSemana';

/**
 * La tira de días de «Entrenar» (sola y con equipo): se desliza igual que la de Home, con la misma pieza (`CarruselDeSemanas`). Qué semanas tiene: `lib/tiraDeEntrenar.js`.
 *
 *   pagina      la semana que se mira: 0 = esta, 1 = la que viene… (negativa si se eligió una de antes en «Ver todo el programa»).
 *   hasta       la última. Con una sola semana no se desliza.
 *   alCambiar(n)
 *   dias(n)     los siete días de esa semana, cada uno con lo que lleva `BotonDeDia`.
 */
export default function TiraDeEntrenar({ pagina, hasta, alCambiar, dias }) {
  // Una semana de antes agrega sus páginas a la izquierda y se quedan mientras se esté aquí: quitarlas al volver haría brincar la tira a media animación.
  const [desde, setDesde] = useState(Math.min(0, pagina));
  if (pagina < desde) setDesde(pagina);
  const primera = Math.min(desde, pagina);
  const cuantas = hasta - primera + 1;
  const botones = (n) => dias(n).map((d) => <BotonDeDia key={d.corto} {...d} />);
  return (
    <div style={{ marginBottom: 16 }}>
      {cuantas > 1 ? (
        <CarruselDeSemanas
          cuantas={cuantas} pagina={pagina - primera} alCambiar={(i) => alCambiar(i + primera)} dibuja={(i) => botones(i + primera)} cerca={3} sombra={16}
          etiquetaGeneral="Días de tu plan, semana por semana" estiloPagina={{ display: 'flex', gap: 4 }}
          etiqueta={(i) => { const n = i + primera; return n === 0 ? 'Esta semana' : n > 0 ? `Dentro de ${n} ${n === 1 ? 'semana' : 'semanas'}` : `Hace ${-n} ${n === -1 ? 'semana' : 'semanas'}`; }}
        />
      ) : <div style={{ display: 'flex', gap: 4 }}>{botones(pagina)}</div>}
    </div>
  );
}
