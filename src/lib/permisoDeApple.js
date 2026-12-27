/* EL PERMISO DE APPLE (26 dic 2026, encargo App Store, punto 2). Al eliminar una cuenta que entró con Apple hay que avisarle a Apple, y para eso el servidor necesita el
   permiso que Apple da al entrar. Aquí solo se le pasa a la función `apple-permiso`, en segundo plano: si no se puede, la persona entra igual.
     · App de iPhone: el código de un solo uso de la hoja de Apple (vale 5 minutos), con el identificador de ESTA app.
     · Web: el permiso que Supabase entrega una vez, al volver de Apple.
   El teléfono no guarda nada de esto. */
const URL_DEL_PERMISO = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/apple-permiso`;
export const CLIENTE_WEB = 'com.traininglabapp.web';

let enCamino = null;

function manda(cuerpo, llave) {
  const quien = `tl:apple:${cuerpo.cliente}`;
  enCamino = fetch(URL_DEL_PERMISO, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${llave}` },
    body: JSON.stringify(cuerpo),
  }).then((r) => { if (!r.ok) { try { sessionStorage.removeItem(quien); } catch { /* sin almacenamiento */ } } }).catch(() => { /* sin señal: la cuenta sirve igual */ });
  return enCamino;
}

/** La app de iPhone acaba de entrar con Apple. */
export function mandaCodigoDeApple({ cliente, codigo, llave }) {
  if (codigo && llave) manda({ cliente, codigo }, llave);
}

/** La web acaba de volver de Apple. Supabase deja el permiso en la sesión un rato: se manda una vez por pestaña y cuenta. */
export function mandaPermisoDeLaWeb(sesion) {
  const permiso = sesion?.provider_refresh_token;
  const conApple = sesion?.user?.app_metadata?.providers?.includes('apple') || sesion?.user?.app_metadata?.provider === 'apple';
  if (!permiso || !conApple) return;
  const quien = `tl:apple:${CLIENTE_WEB}`;
  try {
    if (sessionStorage.getItem(quien) === sesion.user.id) return;
    sessionStorage.setItem(quien, sesion.user.id);
  } catch { /* sin almacenamiento: se manda y ya */ }
  manda({ cliente: CLIENTE_WEB, permiso }, sesion.access_token);
}

/** Antes de eliminar una cuenta recién creada: que el permiso ya haya llegado al servidor (con tope, para no atorar a nadie). */
export const permisoDeAppleGuardado = (tope = 5000) => Promise.race([enCamino ?? Promise.resolve(), new Promise((r) => { setTimeout(r, tope); })]);
