import { supabase } from '@/lib/supabase';

/* MI VITRINA, contra la base: los planes que un coach publica (tablas `vitrina_planes` y `vitrina_versiones`, ver docs/sql/2026-10-11-monetizacion.sql).

   Un plan en venta sale de uno de «Mis planes» (`programas_guardados`). Al PUBLICAR se guarda una copia (una versión): lo que el coach siga editando en «Mis planes» no toca
   lo que ya se vende hasta que vuelva a publicar. Desde el 12 oct 2026 la tiene CUALQUIER profesional (la base lo permite y le impide saltarse «Publicar»). */

export {
  PRECIO_MINIMO, TIPOS_DE_VENTA, VENTANA_MAXIMA, VENTANAS, CONTENIDOS, ETIQUETA_DE_CONTENIDO, esBiblioteca, esSuelto, precioMinimoDe, tipoDeCobroDe, textoDeContenido, slugDe, slugUnico, ligaPublica,
} from './vitrinaDatos.js';

const COLUMNAS = '*';

async function miId() {
  const { data } = await supabase.auth.getUser();
  const id = data?.user?.id;
  if (!id) throw new Error('Tu sesión expiró. Vuelve a entrar.');
  return id;
}

const diasDe = (dias) => new Set((Array.isArray(dias) ? dias : []).filter((d) => d?.cat !== 'off').map((d) => d?.day)).size;

/** Los planes de la vitrina de quien entró, con cuántas personas tiene cada uno (`suscriptores`) y cuánto dura (`semanas`, `dias`), leído de «Mis planes». */
export async function listaMiVitrina() {
  const uid = await miId();
  const [planes, compras] = await Promise.all([
    supabase.from('vitrina_planes').select(COLUMNAS).eq('coach_id', uid).order('actualizado_en', { ascending: false }),
    supabase.from('compras').select('vitrina_plan_id, estado').eq('coach_id', uid).in('estado', ['activa', 'gracia', 'por_armar']),
  ]);
  if (planes.error) throw planes.error;
  if (compras.error) throw compras.error;
  const suscriptores = new Map();
  (compras.data ?? []).forEach((c) => suscriptores.set(c.vitrina_plan_id, (suscriptores.get(c.vitrina_plan_id) ?? 0) + 1));
  // Cuánto dura es un detalle de la tarjeta: si no se puede leer, no sale y ya.
  const idsDe = (campo) => [...new Set((planes.data ?? []).map((p) => p[campo]).filter(Boolean))];
  const [programas, plantillas] = await Promise.all([
    idsDe('programa_guardado_id').length ? supabase.from('programas_guardados').select('id, resumen, primera:data->phases->0->weekData->0->days').in('id', idsDe('programa_guardado_id')) : { data: [] },
    idsDe('plantilla_id').length ? supabase.from('routine_templates').select('id, resumen').in('id', idsDe('plantilla_id')) : { data: [] },
  ]);
  const dura = new Map([
    ...(programas.data ?? []).map((g) => [g.id, { semanas: g.resumen?.semanas ?? 0, dias: diasDe(g.primera) }]),
    ...(plantillas.data ?? []).map((g) => [g.id, { semanas: 0, dias: g.resumen?.dias ?? 0 }]),
  ]);
  return (planes.data ?? []).map((p) => ({ ...p, ...(dura.get(p.programa_guardado_id ?? p.plantilla_id) ?? { semanas: 0, dias: 0 }), suscriptores: suscriptores.get(p.id) ?? 0 }));
}

/** El programa guardado del que sale un plan: su nombre, descripción y foto (de ahí se llena la ficha) y sus fases. */
export async function programaParaVender(programaGuardadoId) {
  const { data, error } = await supabase.from('programas_guardados').select('id, name, descripcion, data').eq('id', programaGuardadoId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const fases = Array.isArray(data.data?.phases) ? data.data.phases : [];
  return {
    id: data.id,
    nombre: data.name,
    descripcion: data.descripcion ?? '',
    foto: typeof data.data?.foto === 'string' ? data.data.foto : '',
    kind: data.data?.kind === 'weekly' ? 'weekly' : 'periodized',
    fases: fases.map((f, i) => ({ id: f?.id ?? `p-${i + 1}`, nombre: f?.name || f?.fullName || `Fase ${i + 1}`, semanas: Array.isArray(f?.weekData) ? f.weekData.length : 0 })),
  };
}

/**
 * Lo que se va a vender, leído de «Mis planes»: `item` es `{ id, tipo }` con `tipo` programa, rutina, workout o clase. Devuelve lo que llena la ficha (nombre, descripción, foto)
 * y lo que hace falta para armarla (`contenido`, `kind`, y la duración si es una clase). Una rutina, un workout o una clase viven en `routine_templates`; un programa en `programas_guardados`.
 */
export async function fuenteParaVender(item) {
  const tipo = item?.tipo ?? 'programa';
  if (tipo === 'programa') {
    const p = await programaParaVender(item.id);
    return p ? { ...p, contenido: 'programa', duracionClase: null } : null;
  }
  const { data, error } = await supabase.from('routine_templates').select('id, name, descripcion, data, resumen, kind').eq('id', item.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const duracion = Number(data.data?.clase?.duracion);
  return {
    id: data.id,
    nombre: data.name,
    descripcion: data.descripcion ?? '',
    foto: typeof data.data?.foto === 'string' ? data.data.foto : '',
    kind: 'weekly',
    contenido: tipo,
    duracionClase: tipo === 'clase' && Number.isFinite(duracion) && duracion > 0 ? duracion : null,
    fases: [],
  };
}

/** Cuántas clases tiene quien entró en «Mis planes» (tipo «Clase»): las que entrarían a su biblioteca. */
export async function cuentaMisClases() {
  const uid = await miId();
  const { count, error } = await supabase.from('routine_templates').select('id', { count: 'exact', head: true })
    .eq('created_by', uid).eq('kind', 'day').filter('resumen->>clase', 'eq', 'true');
  if (error) throw error;
  return count ?? 0;
}

const CAMPOS_EDITABLES = [
  'programa_guardado_id', 'contenido', 'plantilla_id', 'slug', 'titulo', 'descripcion', 'objetivo', 'nivel', 'deportes', 'edades', 'sexo', 'equipo', 'foto_url', 'video_url', 'tipo', 'precio_mxn', 'gratis',
  'ventana_semanas', 'chat', 'tecnica',
  // Compra y dinero (26 nov 2026): «Para ti si…», dónde puede empezar el atleta y el plan recomendado.
  'para_ti_si', 'entrada_modo', 'entrada_semanas', 'recomendado',
];
const solo = (obj) => Object.fromEntries(CAMPOS_EDITABLES.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

const mensajeDe = (error) => {
  if (error?.code === '23505') return 'Ya tienes otro plan con esa liga. Cámbiala.';
  if (error?.code === '23514') return 'Revisa los datos del plan: algo no quedó bien.';
  return error?.message ?? 'No se pudo guardar.';
};

/** Crea (sin `id`) o actualiza (con `id`) un plan en venta. Devuelve la fila guardada. */
export async function guardaPlanEnVenta({ id = null, ...campos }) {
  const uid = await miId();
  const fila = solo(campos);
  // «Mi plan recomendado»: solo uno por coach. Antes de prender este se apaga el que estuviera (la base no deja dos).
  if (fila.recomendado) {
    let otros = supabase.from('vitrina_planes').update({ recomendado: false }).eq('coach_id', uid).eq('recomendado', true);
    if (id) otros = otros.neq('id', id);
    const { error: e } = await otros;
    if (e) throw new Error(mensajeDe(e));
  }
  const q = id
    ? supabase.from('vitrina_planes').update(fila).eq('id', id)
    : supabase.from('vitrina_planes').insert({ ...fila, coach_id: uid });
  const { data, error } = await q.select(COLUMNAS).single();
  if (error) throw new Error(mensajeDe(error));
  return data;
}

/** «Publicar»: guarda una copia del plan de «Mis planes» como nueva versión. Devuelve el número de versión. */
export async function publicaPlan(id) {
  const { data, error } = await supabase.rpc('publicar_plan', { p_plan: id });
  if (error) throw new Error(error.message);
  return data;
}

/** Quitar un plan de la vitrina: deja de mostrarse; quien ya lo tiene lo conserva. */
export async function retiraPlan(id) {
  const { error } = await supabase.from('vitrina_planes').update({ estado: 'retirado' }).eq('id', id);
  if (error) throw new Error(mensajeDe(error));
}

/** Borrar un plan que nunca se publicó. */
export async function borraBorrador(id) {
  const { error } = await supabase.from('vitrina_planes').delete().eq('id', id);
  if (error) throw new Error(mensajeDe(error));
}
