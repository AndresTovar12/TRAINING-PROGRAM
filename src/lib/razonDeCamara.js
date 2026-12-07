/* POR QUÉ NO SE ABRIÓ LA CÁMARA DE LA APP (7 dic 2026). Cuatro caminos de `GrabadoraDeVideo` terminan en «Graba con la cámara del teléfono». Cada uno
   manda a `onSinCamara` un código corto y el error real; la pantalla lo enseña en letra chica, así una foto dice la causa exacta.
   Prueba: `scripts/prueba-razon-de-camara.mjs`. */

/** Los 4 caminos. */
export const CAMINO = {
  /** No hay `getUserMedia` o no hay un formato con qué grabar. */
  sinGrabador: '1',
  /** `getUserMedia` falló (y ya se reintentó sin micrófono). */
  noAbrio: '2',
  /** La grabación salió sin imagen. */
  sinImagen: '3',
  /** La persona tocó el botón del aviso de error. */
  tocoElBoton: '4',
};

const LARGO = 160;

/** «2 NotReadableError: Could not start video source». `error`: el que dio el navegador (o un texto); `detalle`: lo que se sepa además. */
export function razonDeCamara(camino, error = null, detalle = '') {
  const delError = error == null ? '' : typeof error === 'object'
    ? [error.name, error.message].filter(Boolean).join(': ')
    : String(error);
  const texto = [String(camino), delError, detalle].filter(Boolean).join(' ').trim();
  return texto.length > LARGO ? `${texto.slice(0, LARGO - 1)}…` : texto;
}

/** ¿Se reintenta sin micrófono? Con CUALQUIER error, si se había pedido con sonido (antes solo sin permiso: NotAllowed). */
export const reintentaSinMicrofono = (_error, conSonido) => !!conSonido;
