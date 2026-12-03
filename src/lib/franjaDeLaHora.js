/* LA FRANJA DE LA HORA (errores visuales, 3 dic 2026).

   La página puede pasar por detrás de la hora al deslizarla, como en Instagram. Para que la hora siempre se lea, arriba hay una franja fija del alto
   de la hora (`.franja-de-la-hora` en `index.css`) que difumina lo que pasa por debajo y le pone un velo claro.

   Solo trabaja cuando la página ya bajó. Si debajo hay contenido, lo difumina con un velo claro. Si debajo hay algo que debe verse hasta arriba
   (el azul del encabezado, una foto: llevan `data-hasta-arriba`), solo lo difumina, sin velo: el azul sigue llegando detrás de la hora y su texto
   blanco no choca con la hora al pasar por debajo.

   Las ventanas y pantallas completas no la necesitan: su encabezado ya empieza debajo de la hora (`PantallaCompleta`). */

const VELO = 'franja-con-velo';
const BORROSA = 'franja-borrosa';

export function iniciaFranjaDeLaHora() {
  if (typeof document === 'undefined') return;
  const franja = document.createElement('div');
  franja.className = 'franja-de-la-hora';
  franja.setAttribute('aria-hidden', 'true');
  document.body.appendChild(franja);

  let pendiente = false;
  const revisa = () => {
    pendiente = false;
    const alto = franja.getBoundingClientRect().height;
    // Lo que hay justo debajo de la franja (la franja no recibe toques, así que `elementFromPoint` la salta).
    const debajo = alto < 1 || window.scrollY <= 2 ? null : document.elementFromPoint(window.innerWidth / 2, alto / 2);
    const hastaArriba = !!debajo?.closest('[data-hasta-arriba]');
    document.documentElement.classList.toggle(VELO, !!debajo && !hastaArriba);
    document.documentElement.classList.toggle(BORROSA, !!debajo && hastaArriba);
  };
  const pide = () => { if (!pendiente) { pendiente = true; requestAnimationFrame(revisa); } };
  window.addEventListener('scroll', pide, { passive: true });
  window.addEventListener('resize', pide);
  pide();
}
