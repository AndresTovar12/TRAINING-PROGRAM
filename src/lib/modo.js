/* En qué modo dejó la app un profesional EN ESTE APARATO (27 dic 2026): 'coach' o 'atleta'. Va por cuenta, para que dos cuentas en el mismo teléfono no se mezclen. */
const LLAVE = (usuario) => `tl:modo:${usuario}`;

export function leeModo(usuario) {
  try { return localStorage.getItem(LLAVE(usuario)) === 'atleta' ? 'atleta' : 'coach'; } catch { return 'coach'; }
}
export function guardaModo(usuario, modo) {
  try { localStorage.setItem(LLAVE(usuario), modo === 'atleta' ? 'atleta' : 'coach'); } catch { /* sin almacenamiento: abre en modo coach */ }
}

/** En qué modo se abre una notificación que se tocó: lo del plan es del atleta; lo demás («Almacenamiento»), del panel. `null`: no dice nada que se sepa abrir. */
export function modoDelAviso(datos) {
  const tipo = String(datos?.tipo ?? '');
  if (tipo.startsWith('plan')) return 'atleta';
  return tipo ? 'coach' : null;
}
