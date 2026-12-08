/* «Descarga la app» UNA vez al atleta que termina de crear su cuenta en la página web (7 dic 2026).

   El inicio la pide al tocar «Ir a mi app» (solo atleta y solo en la web: en la app del iPhone ya la tiene). App.jsx la enseña antes de su app y borra la
   marca en cuanto la enseña: si recarga o vuelve otro día, entra directo a su inicio. Vive en `sessionStorage` (la pestaña), no en la cuenta: es de este momento. */
const LLAVE = 'tl-primera-descarga';

export function pidePrimeraDescarga() {
  try { sessionStorage.setItem(LLAVE, '1'); } catch { /* sin almacenamiento: entra directo, como antes */ }
}

/** ¿Hay que enseñarla? Solo lee: App.jsx la borra con `olvidaPrimeraDescarga` ya que la enseñó. */
export function hayPrimeraDescarga() {
  try { return sessionStorage.getItem(LLAVE) === '1'; } catch { return false; }
}

export function olvidaPrimeraDescarga() {
  try { sessionStorage.removeItem(LLAVE); } catch { /* nada que borrar */ }
}
