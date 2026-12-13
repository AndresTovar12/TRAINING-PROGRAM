import { Undo2 } from 'lucide-react';
import { Fijo } from '@/components/PantallaCompleta';
import { usePlan } from '@/contexts/PlanContext';
import { FONT, KP } from '@/lib/theme';
import { useIsDesktop } from '@/lib/useViewport';

/* Dónde flota. En el teléfono, arriba de la barra (66 px más su relleno de abajo) y del punto ●, que sobresale 13 px de ella: quedan 11 px libres.
   En la computadora no hay barra: centrado en la columna del contenido (a la derecha de la barra lateral), a 24 px del borde. */
const ABAJO = 'calc(90px + max(10px, var(--zona-abajo)))';

/**
 * EL BOTÓN FLOTANTE «HOY» (12 dic 2026, canvas «Entrenos y métricas · propuesta», pizarra «Estás viendo…», opción C). El mismo en Home y en Entrenar: sale solo cuando
 * lo que se ve no es hoy y regresa a hoy. Reemplaza la tarjeta «Estás viendo… · Volver a mi día» y el enlace «← Volver a hoy».
 *
 * Va al final de la página y siempre puesto, para que también se vaya con su animación (`.tl-hoy` en `index.css`). Sin verse no recibe toques ni foco (`visibility`).
 * Deja abajo el espacio que ocupa: al llegar al final de la página nada queda detrás. Con el teclado abierto se quita, como la barra.
 * Durante una demo, en el teléfono, no sale: ahí flota «Salir de la demo».
 */
export default function BotonHoy({ visible, onClick }) {
  const esCompu = useIsDesktop();
  const { demoActiva } = usePlan();
  const sale = visible && (esCompu || !demoActiva);
  const vuelve = () => {
    onClick();
    // Desde media página no se vería la tira: se sube a ella. Ya dibujado el día de hoy: si la página se acorta a medio subir, Safari cancela la subida y se queda a la mitad.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }));
  };
  return (
    <>
      {sale && !esCompu && <div aria-hidden="true" style={{ height: 'calc(54px + max(10px, var(--zona-abajo)))' }} />}
      <Fijo
        capa="barra" className="tl-hoy" data-visible={sale || undefined} data-barra-inferior
        style={{ left: esCompu ? 'var(--ancho-barra-lateral, 0px)' : 0, right: 0, bottom: esCompu ? 24 : ABAJO, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}
      >
        <button
          type="button" onClick={vuelve} aria-label="Volver a hoy"
          style={{
            display: 'inline-flex', alignItems: 'center', gap: 8, height: 46, padding: '0 20px', borderRadius: 23, border: 'none', background: KP.ink, color: '#fff',
            fontFamily: FONT, fontSize: 15, fontWeight: 700, boxShadow: '0 10px 26px rgba(17,19,24,0.28)', cursor: 'pointer', touchAction: 'manipulation',
            pointerEvents: sale ? 'auto' : 'none',
          }}
        >
          <Undo2 size={17} strokeWidth={2.4} aria-hidden="true" />
          Hoy
        </button>
      </Fijo>
    </>
  );
}
