import { supabase } from '@/lib/supabase';
import { enLaApp } from '@/lib/nativo';

/* LA TIENDA PÚBLICA: las páginas de un coach y de cada plan que vende, que ve cualquiera, también sin cuenta.

   Todo lo público sale de DOS funciones de la base (`perfil_vitrina` y `plan_vitrina`, ver docs/sql/2026-12-21-version-1-todo-gratis.sql) que solo devuelven lo que el coach quiso
   enseñar: la ficha y la HOJA del programa (fases, semanas y el nombre de la sesión de cada día). Nunca un ejercicio. Un plan gratis se empieza con `empezar_gratis`.
   `p_con_precio` va solo en la web: ahí la base decide, según la «Etapa», si a quien mira le tocan los planes con precio. La app no lo manda y nunca recibe un precio. */

const CON_PRECIO = () => (__SIN_COBROS__ || enLaApp() ? {} : { p_con_precio: true });

// Las direcciones de la tienda (`/@usuario/plan`) se reconocen en `lib/rutas.js` (puro, con su prueba): ahí también se decodifica el `%40` que pone Cloudflare.
export { rutaDeTienda, rutaDecodificada } from '@/lib/rutas';

/** Un coach y sus planes publicados; null si no existe o no tiene ninguno a la vista. */
export async function leePerfilPublico(usuario) {
  const { data, error } = await supabase.rpc('perfil_vitrina', { p_usuario: usuario, ...CON_PRECIO() });
  if (error) throw error;
  return data ?? null;
}

/** La ficha de UN plan; null si no existe o ya no está. `{ con_precio: true }`: existe, pero tiene precio y aquí no se cobra. */
export async function leePlanPublico(usuario, slug) {
  const { data, error } = await supabase.rpc('plan_vitrina', { p_usuario: usuario, p_slug: slug, ...CON_PRECIO() });
  if (error) throw error;
  return data ?? null;
}

/** «Empezar gratis»: el plan queda en la cuenta de quien entró. Devuelve el id para «¿Cuándo empiezas?»; si ya lo tenía, el que ya tiene. */
export async function empezarGratis(usuario, slug) {
  const { data, error } = await supabase.rpc('empezar_gratis', { p_usuario: usuario, p_slug: slug });
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo empezar el plan. Revisa tu internet e inténtalo otra vez.');
  return data;
}

/** «Reportar» la página de un coach o de un plan (regla 1.2 de Apple). Le llega al dueño, con una copia de lo que decía. */
export async function reportaVitrina(usuario, slug = null) {
  const { error } = await supabase.rpc('reportar_vitrina', { p_usuario: usuario, p_slug: slug });
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'No se pudo mandar. Revisa tu internet e inténtalo otra vez.');
}

/** Los reportes de planes y coaches, los más nuevos primero. La base solo se los da al dueño. */
export async function leeReportesDeVitrina(limite = 100) {
  const { data, error } = await supabase.from('vitrina_reportes').select('*').order('creado_en', { ascending: false }).limit(limite);
  if (error) throw error;
  return data ?? [];
}

/* EL PLAN QUE IBA A EMPEZAR SOBREVIVE A APPLE Y GOOGLE: al entrar con ellos la página se va y regresa a la raíz del sitio. Se anota antes de salir y `App.jsx` lo retoma.
   Dura una hora: es de este momento.

   NINGUNA LIGA DA DE ALTA SOLA (22 dic 2026): esta nota, que solo se escribe al tocar «Empezar gratis», es la que deja pasar a `?empezar=1` (`tocoEmpezar`). Una liga
   con `?empezar=1` que alguien mandó abre la página del plan. `enCurso` es lo mismo mientras no se recargue la página: el alta ya ocurrió (`yaEmpezo`) y siguen
   «¿Cuándo empiezas?» y la descarga. */
const LLAVE_PENDIENTE = 'tl:plan-por-empezar';
const claveDelPlan = (usuario, slug) => `${usuario}/${slug}`.toLowerCase();
let enCurso = null;
export function guardaPlanPorEmpezar(usuario, slug) {
  enCurso = claveDelPlan(usuario, slug);
  try { localStorage.setItem(LLAVE_PENDIENTE, JSON.stringify({ usuario, slug, t: Date.now() })); } catch { /* sin almacenamiento */ }
}
export function planPorEmpezar() {
  try {
    const x = JSON.parse(localStorage.getItem(LLAVE_PENDIENTE) ?? 'null');
    return x?.usuario && x?.slug && Date.now() - Number(x.t) < 3600 * 1000 ? { usuario: x.usuario, slug: x.slug } : null;
  } catch { return null; }
}
/** ¿Tocó «Empezar gratis» de ESTE plan en este navegador? */
export function tocoEmpezar(usuario, slug) {
  const clave = claveDelPlan(usuario, slug);
  const p = planPorEmpezar();
  if (p && claveDelPlan(p.usuario, p.slug) === clave) enCurso = clave;
  return enCurso === clave;
}
/** El servidor ya contestó: la nota se borra y lo que sigue en esta página continúa. */
export function yaEmpezo() {
  try { localStorage.removeItem(LLAVE_PENDIENTE); } catch { /* nada */ }
}
/** Tocó «Volver»: aquí no ha empezado nada. */
export function olvidaPlanPorEmpezar() {
  enCurso = null;
  yaEmpezo();
}
export const ligaParaEmpezar = ({ usuario, slug }) => `/@${usuario}/${slug}?empezar=1`;
