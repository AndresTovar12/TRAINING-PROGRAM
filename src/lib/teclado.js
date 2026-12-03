import { enLaApp } from '@/lib/nativo';

/* EL TECLADO ABIERTO, EN UN SOLO LUGAR (errores visuales, 3 dic 2026).

   Con el teclado abierto, la barra azul de abajo quedaba encima del teclado y tapaba lo que se escribía. Ahora, mientras el teclado está abierto,
   <html> lleva la clase `teclado-abierto` y el CSS global hace el resto: esconde la barra de abajo y pone `--zona-abajo` en 0 (el teclado tapa la
   barrita del iPhone, ya no hace falta guardarle espacio).

   En la app de iPhone lo avisa el plugin Keyboard. En la web no hay plugin: se mide cuánto se encogió la parte visible (`visualViewport`). */

const CLASE = 'teclado-abierto';
const marca = (abierto) => document.documentElement.classList.toggle(CLASE, abierto);

// En la web: si lo que se ve es más bajo que la ventana por más de esto, es el teclado (las barras de Safari miden mucho menos).
const ENCOGE_EL_TECLADO = 150;

export function iniciaTeclado() {
  if (typeof document === 'undefined') return;
  if (enLaApp()) {
    import('@capacitor/keyboard').then(({ Keyboard }) => {
      Keyboard.addListener('keyboardWillShow', () => marca(true));
      Keyboard.addListener('keyboardWillHide', () => marca(false));
    }).catch(() => { /* sin plugin: la barra se queda como antes */ });
    return;
  }
  const vista = window.visualViewport;
  if (!vista) return;
  const mide = () => {
    const campo = document.activeElement;
    const escribiendo = !!campo && (campo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(campo.tagName)); // estilo-ok: nombres de etiquetas HTML
    marca(escribiendo && window.innerHeight - vista.height > ENCOGE_EL_TECLADO);
  };
  vista.addEventListener('resize', mide);
  document.addEventListener('focusout', () => setTimeout(mide, 50));
}
