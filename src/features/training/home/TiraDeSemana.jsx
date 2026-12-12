import { Check } from 'lucide-react';
import CarruselDeSemanas from '@/components/CarruselDeSemanas';
import { FONT, KP, NUM_STYLE, UI } from '@/lib/theme';

/**
 * La tira de los siete días (reestructura visual, 15 oct 2026): «Lun 12 · Mar 13 · …». La usan Home y la pantalla
 * de la sesión (sola o con equipo), así que se ve y se toca igual en las tres: el día elegido va en azul, hoy lleva
 * borde azul aunque se mire otro, cada sesión es un puntito (de su color, si se sabe) y lo ya hecho, una palomita.
 */
const LARGOS = { Lun: 'Lunes', Mar: 'Martes', 'Mié': 'Miércoles', Jue: 'Jueves', Vie: 'Viernes', 'Sáb': 'Sábado', Dom: 'Domingo' };

/** El número del día del mes de cada día de esta semana (lunes a domingo), según el calendario de quien mira. */
function numerosDeLaSemana(hoy = new Date()) {
  const lunes = new Date(hoy);
  lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(lunes); d.setDate(lunes.getDate() + i); return d.getDate(); });
}

/** La fecha de cada día de esta semana (lunes a domingo). */
export function fechaDeLaSemana(posicion, hoy = new Date()) {
  const d = new Date(hoy);
  d.setHours(12, 0, 0, 0);
  d.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7) + posicion);
  return d;
}

/**
 * Un día de la tira. `puntos`: los colores de sus sesiones (hasta 3). `hecho`: todo lo de ese día terminado (palomita).
 * `empezada`: dejó una a medias (el punto lleva un anillo).
 * Verse apagado y no recibir toques son dos cosas aparte (7 dic 2026: en Entrenar, el día sin sesión se ve tenue pero se toca y sale «Sin sesión este día»):
 *   `apagado`: se ve tenue, y se toca y se marca como los demás.
 *   `deshabilitado`: se ve tenue y NO se toca.
 *   `inerte`: no se toca, pero se ve igual que los demás (Home sin plan, 2 nov 2026: la tira es la misma y los días solo marcan lo que hizo).
 */
export function BotonDeDia({ corto, numero, puesto = false, esHoy = false, puntos = [], hecho = false, empezada = false, apagado = false, deshabilitado = false, inerte = false, onClick, etiqueta }) {
  const sinToque = deshabilitado || inerte;
  const tenue = apagado || deshabilitado;
  const color = puesto ? '#fff' : esHoy ? KP.blue : tenue ? '#C2C7D0' : KP.ink;
  return (
    <button
      type="button" onClick={sinToque ? undefined : onClick} disabled={sinToque} aria-pressed={puesto} aria-label={etiqueta}
      className={sinToque ? undefined : 'kp-press'}
      style={{
        flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, padding: '9px 0 8px', borderRadius: 16,
        border: 'none', fontFamily: FONT, touchAction: 'manipulation', cursor: sinToque ? 'default' : 'pointer',
        background: puesto ? UI.azul : 'transparent', color, boxShadow: puesto ? UI.azulSombra : esHoy ? `inset 0 0 0 2px ${KP.blue}` : 'none', /* estilo-ok: aro de «hoy» en la tira de días (pieza aprobada) */
      }}
    >
      <span style={{ fontSize: 12.5, fontWeight: 600, color: puesto ? 'rgba(255,255,255,0.85)' : esHoy ? KP.blue : tenue ? '#C2C7D0' : KP.ink2 }}>{corto}</span>
      <span style={{ fontSize: 21, fontWeight: 800, lineHeight: 1.1, ...NUM_STYLE }}>{numero}</span>
      <span aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 3, height: 10 }}>
        {hecho
          ? <Check size={12} strokeWidth={3.5} color={puesto ? '#fff' : KP.mint} />
          : puntos.slice(0, 3).map((c, j) => (
            <i key={j} style={{ width: 5, height: 5, borderRadius: '50%', background: puesto ? '#fff' : (c || KP.ink), boxShadow: empezada && j === 0 && !puesto ? `0 0 0 2.5px ${KP.blue}44` : 'none' }} />
          ))}
      </span>
    </button>
  );
}

/**
 * Los siete botones de una semana. `dias`: los de `weekOverview` (o su versión de equipo). `elegido`: la posición (0 = lunes) o null.
 * Un día puede traer `hecho` (palomita) e `inerte` (no se toca): así la tira de quien no tiene plan marca sus entrenos libres.
 */
function SieteDias({ dias, elegido, fecha, onElegir }) {
  const numeros = numerosDeLaSemana(fecha);
  return dias.map((d, i) => {
    const dice = d.hasSession ? `${d.sesiones} ${d.sesiones === 1 ? 'sesión' : 'sesiones'}${d.name ? `: ${d.name}` : ''}` : d.hecho ? 'entrenaste' : d.descanso ? 'descanso' : 'sin sesión';
    return (
      <BotonDeDia
        key={d.key} corto={d.key} numero={numeros[i]} puesto={i === elegido} esHoy={d.isToday}
        puntos={Array.from({ length: Math.min(d.sesiones || 0, 3) }, () => null)} onClick={() => onElegir?.(i)} hecho={!!d.hecho} inerte={!!d.inerte}
        etiqueta={`${LARGOS[d.key] ?? d.key} ${numeros[i]}${d.isToday ? ', hoy' : ''}: ${dice}`}
      />
    );
  });
}

/**
 * La tira de Home: cada día se toca (Andrés, 15 oct: «que cuando el atleta le pique vea su home de ese día») y la tarjeta azul enseña lo
 * de ese día. `dias`: los de `weekOverview` (o su versión de equipo). `elegido`: la posición (0 = lunes). `onElegir(posición)`.
 *
 * SE DESLIZA CON EL DEDO con `semanas` ([{ fecha, dias }], esta semana primero): cada semana es una página de `CarruselDeSemanas`, que al quedarse quieta en otra avisa con
 * `onSemana(n)`. `semana`: la que se mira (también la mueve desde fuera, p. ej. «Volver a hoy»). Sin `semanas`, es la tira de siempre, de una sola semana.
 */
export default function TiraDeSemana({ dias = [], elegido, onElegir, semanas = null, semana = 0, onSemana }) {
  if (!(semanas?.length > 1)) {
    return (
      <div role="group" aria-label="Tu semana" style={{ display: 'flex', gap: 4 }}>
        <SieteDias dias={dias} elegido={elegido} onElegir={onElegir} />
      </div>
    );
  }
  return (
    <CarruselDeSemanas
      cuantas={semanas.length} pagina={semana} alCambiar={onSemana} etiquetaGeneral="Tus semanas" etiqueta={(n) => (n === 0 ? 'Esta semana' : `Semana ${n + 1}`)} estiloPagina={{ display: 'flex', gap: 4 }}
      dibuja={(n) => (
        <SieteDias dias={semanas[n].dias} elegido={n === semana ? elegido : null} fecha={semanas[n].fecha} onElegir={(i) => { if (n !== semana) onSemana?.(n); onElegir?.(i); }} />
      )}
    />
  );
}
