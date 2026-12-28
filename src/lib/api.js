import { supabase } from '@/lib/supabase';
import { esperadasEstaSemana } from '@/lib/comoVa';
import { dondeVaEnTexto } from '@/lib/vaEn';
import { conIndice } from '@/lib/indiceDeVideo';
import { TOPE_POR_ARCHIVO_MB, avisoSiEsMuyGrande } from '@/lib/espacio';
import { ErrorDeLimite, comoErrorDeLimite } from '@/lib/limiteDeAtletas';
import { COLUMNAS_PERFIL } from '@/lib/perfilColumnas';
import { escapaLike } from '@/lib/escapaLike';
import { anotaLoQueEscribi } from '@/lib/planesEscritos';
import { BORRAR } from '@/lib/estadoPorPartes';
import { incluyeDe } from '@/lib/incluye';

const AVATAR_BUCKET = 'avatars';

/* Un año, y sin volver a preguntar.
   Todo lo que subimos lleva un nombre único que nunca se reutiliza —cambiar
   una foto crea otro archivo, no pisa el anterior— así que no existe la
   versión vieja que se pudiera quedar pegada. */
const CACHE_ETERNO = 'public, max-age=31536000, immutable';
const CACHE_ETERNO_SEG = '31536000';

/* ------------------------------- Profile ------------------------------ */
// Sube la foto de perfil al bucket `avatars` (carpeta por usuario, exigido por
// RLS: el primer segmento del path debe ser el uid). Devuelve la URL pública.
export async function uploadAvatar(file, userId) {
  const safeExt = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
  const id = (crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const path = `${userId}/avatar-${id}.${safeExt}`;
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    // Una hora era muy poco: la foto de perfil se vuelve a bajar sola cada vez
    // que alguien abre la app al día siguiente. El nombre lleva un id único,
    // así que guardarla un año no puede dejar pegada una versión vieja.
    .upload(path, file, { cacheControl: CACHE_ETERNO_SEG, upsert: true, contentType: file.type || undefined });
  if (error) throw error;
  const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);
  return data.publicUrl;
}

// Actualiza el perfil propio (full_name / username / avatar_url). No toca email
// ni rol. Traduce la violación de unicidad de username a un mensaje claro.
export async function updateProfile(id, patch) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(COLUMNAS_PERFIL)
    .single();
  if (error) {
    if (error.code === '23505' || /duplicate|unique/i.test(error.message)) {
      throw new Error('Ese nombre de usuario ya está en uso');
    }
    throw error;
  }
  return data;
}

// ¿Está libre este username? (excluye el propio id). Best-effort para feedback. Tampoco puede ser el código de un coach (7 dic 2026: la base
// lo dice con `nombre_libre`, que ve los códigos de todos; la lista de perfiles solo trae los que uno puede ver).
export async function isUsernameAvailable(username, excludeId) {
  const { data: libre, error: errLibre } = await supabase.rpc('nombre_libre', { p_usuario: username, p_excepto: excludeId ?? null });
  if (!errLibre) return libre !== false;
  const { data, error } = await supabase
    .from('profiles')
    .select('id')
    .ilike('username', escapaLike(username))
    .neq('id', excludeId)
    .maybeSingle();
  if (error) return true; // ante duda, deja que el guardado valide
  return !data;
}

/* ----------------------------- Categories ----------------------------- */
export async function listCategories() {
  const { data, error } = await supabase
    .from('exercise_categories')
    .select('*')
    .order('sort_order');
  if (error) throw error;
  return data ?? [];
}

/* Colores para las categorías que crea cada coach. Distintos de los de las 4
   de siempre (azul, verde, coral, lila) para que en la lista se distingan. */
const COLORES_CATEGORIA = ['#FFA047', '#3DD9A0', '#5DA0FF', '#FF80B8', '#E8B400', '#00B8D9', '#9B6BFF', '#6C7A8A'];

/**
 * Crea una categoría de ejercicio propia del coach.
 *
 * El slug lleva un sufijo al azar porque es único POR DUEÑO, no en toda la
 * app: dos coaches pueden tener cada uno su "Velocidad". Sin sufijo, un coach
 * que llamara a la suya igual que una de las de siempre chocaría con ella en
 * los filtros, que usan el slug como llave.
 *
 * Quién puede crear, ver y borrar lo decide la base, no esta función: un coach
 * solo crea a su propio nombre y nadie ve las categorías de otro coach.
 */
export async function createCategory({ name, createdBy, cuantas = 0 }) {
  const limpio = name.trim();
  const base = limpio.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'categoria';
  const { data, error } = await supabase
    .from('exercise_categories')
    .insert({
      name: limpio,
      slug: `${base}-${Math.random().toString(36).slice(2, 6)}`,
      color: COLORES_CATEGORIA[cuantas % COLORES_CATEGORIA.length],
      sort_order: 100 + cuantas,
      created_by: createdBy,
    })
    .select('*')
    .single();
  if (error) {
    if (error.code === '23505') throw new Error('Ya tienes una categoría con ese nombre.');
    throw error;
  }
  return data;
}

/**
 * Cuántos ejercicios están puestos en esta categoría.
 *
 * Se pregunta ANTES de borrar, para poder decirlo en la advertencia. Un
 * "¿seguro?" que no dice qué se lleva por delante no sirve de nada.
 */
export async function contarEjerciciosDeCategoria(categoryId) {
  const { count, error } = await supabase
    .from('exercises')
    .select('id', { count: 'exact', head: true })
    .eq('category_id', categoryId);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Borra una categoría propia.
 *
 * Andrés, 19 sep 2026: "¿qué pasa si creo una categoría sin querer y la quiero
 * borrar? Creo que no se puede". No se podía: la base SÍ lo permitía desde
 * siempre —la política `categorias_borrar` deja borrar las que creaste tú, y
 * el master las de la app— pero no había ni función ni botón.
 *
 * LOS EJERCICIOS NO SE VAN CON ELLA. La llave foránea es ON DELETE SET NULL,
 * así que los que estuvieran ahí se quedan sin categoría, no se borran. Por
 * eso el aviso cuenta cuántos son antes de preguntar.
 *
 * Quién puede borrar qué lo decide la base, no esta función.
 */
export async function deleteCategory(id) {
  const { error } = await supabase.from('exercise_categories').delete().eq('id', id);
  if (error) throw error;
}

/* -------------------------- Grupos musculares -------------------------- *
 * Los de siempre (Piernas, Glúteo…) viven en el código, `src/lib/muscles.js`.
 * Aquí solo están los que agrega cada coach. Andrés, 28 sep 2026: "abajo de
 * 'todos los grupos' ponerle botón de 'agregar grupo'". Quién ve y quién
 * borra lo deciden las reglas de la base, igual que con las categorías.
 * ----------------------------------------------------------------------- */
export async function listMuscleGroups() {
  const { data, error } = await supabase
    .from('grupos_musculares')
    .select('*')
    .order('created_at');
  if (error) throw error;
  return data ?? [];
}

export async function createMuscleGroup({ name, createdBy }) {
  const { data, error } = await supabase
    .from('grupos_musculares')
    .insert({ name: name.trim(), created_by: createdBy })
    .select('*')
    .single();
  if (error) {
    if (error.code === '23505') throw new Error('Ya tienes un grupo con ese nombre.');
    throw error;
  }
  return data;
}

/* Los ejercicios no se tocan: el músculo va escrito en cada uno, así que el que
   lo tenga lo sigue diciendo. Solo deja de salir como grupo en los filtros. */
export async function deleteMuscleGroup(id) {
  const { error } = await supabase.from('grupos_musculares').delete().eq('id', id);
  if (error) throw error;
}

/* ----------------------------- Exercises ------------------------------ */
export async function listExercises() {
  const { data, error } = await supabase
    .from('exercises')
    .select('*, category:exercise_categories(id,slug,name,color)')
    .order('name');
  if (error) throw error;
  return data ?? [];
}

// Id del master (dueño de los ejercicios base). Cacheado en memoria.
// Un fallo NO se recuerda (1 nov 2026, sin conexión): antes, abrir sin señal dejaba «sin master» hasta recargar la app, aunque la señal volviera.
let _masterId; // undefined = sin cargar
export async function getMasterId() {
  if (_masterId !== undefined) return _masterId;
  const { data, error } = await supabase.rpc('master_id');
  if (error) return null;
  _masterId = data ?? null;
  return _masterId;
}

// Etiqueta cada ejercicio con su origen relativo al usuario actual.
// { ...ex, isBase: creado por el master, isMine: creado por mí }
export function tagRepertoire(exercises, masterId, myId) {
  return (exercises ?? []).map((e) => ({
    ...e,
    isBase: !!masterId && e.created_by === masterId,
    isMine: !!myId && e.created_by === myId,
  }));
}

export async function createExercise(payload) {
  // El dueño es quien lo crea (aislamiento entre coaches por created_by + RLS).
  const { data: auth } = await supabase.auth.getUser();
  const created_by = payload.created_by ?? auth?.user?.id ?? null;
  const { data, error } = await supabase
    .from('exercises')
    .insert({ ...payload, created_by })
    .select('*, category:exercise_categories(id,slug,name,color)')
    .single();
  if (error) throw error;
  return data;
}

// Duplica un ejercicio (p. ej. uno base) al repertorio propio del coach para
// personalizarlo sin tocar el original.
export async function duplicateExercise(ex) {
  const { data: auth } = await supabase.auth.getUser();
  const created_by = auth?.user?.id ?? null;
  const payload = {
    name: ex.name,
    category_id: ex.category_id ?? ex.category?.id ?? null,
    description: ex.description ?? null,
    cover_image_url: ex.cover_image_url ?? null,
    video_url: ex.video_url ?? null,
    video_link: ex.video_link ?? null,
    muscle_primary: ex.muscle_primary ?? null,
    muscle_secondary: ex.muscle_secondary ?? null,
    categorias_secundarias: ex.categorias_secundarias ?? [],
    equipment: ex.equipment ?? null,
    medida: ex.medida ?? null,
    carga_tipo: ex.carga_tipo ?? null,
    created_by,
  };
  const { data, error } = await supabase
    .from('exercises')
    .insert(payload)
    .select('*, category:exercise_categories(id,slug,name,color)')
    .single();
  if (error) throw error;
  return data;
}

export async function updateExercise(id, patch) {
  const { data, error } = await supabase
    .from('exercises')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*, category:exercise_categories(id,slug,name,color)')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteExercise(id) {
  const { error } = await supabase.from('exercises').delete().eq('id', id);
  if (error) throw error;
}

/* ---------------------- Mi versión de un ejercicio --------------------- *
 * Un coach puede editar a su gusto los ejercicios base (los del master) sin
 * tocar el original y sin afectar a los demás coaches. Su versión se guarda
 * aparte y la app la pone encima al leer.
 *
 * Lo importante: el id del ejercicio NO cambia. Por eso los planes que ya
 * estaban asignados recogen la versión del coach solos, sin reescribir nada.
 *
 * "Restaurar original" es borrar esa fila. El ejercicio del master nunca se
 * modificó, así que siempre está intacto esperando.
 * ----------------------------------------------------------------------- */

// Los campos que un coach puede hacer suyos. Deliberadamente NO incluye `id`,
// `created_by` ni las fechas: eso identifica al ejercicio, no lo describe.
export const CAMPOS_EDITABLES = [
  'name', 'description', 'category_id', 'categorias_secundarias', 'cover_image_url',
  'video_url', 'video_link', 'recorte_inicio', 'recorte_fin', 'sin_audio', 'encuadre',
  'muscle_primary', 'muscle_secondary', 'equipment',
  // «Cuánto hace» y «Peso o intensidad» (8 nov 2026): también se pueden hacer propios.
  'medida', 'carga_tipo',
  // El calentamiento guiado y las Disciplinas de la ficha (migración 08, 23 nov 2026).
  'guiado', 'duracion_s', 'disciplinas',
];

// Las versiones propias del coach indicado. Un atleta pide las de SU coach:
// así ve exactamente lo que su entrenador preparó, no lo que puso el master.
export async function listExerciseOverrides(coachId) {
  if (!coachId) return [];
  const { data, error } = await supabase
    .from('exercise_overrides')
    .select('exercise_id, data')
    .eq('coach_id', coachId);
  if (error) return []; // best-effort: sin esto la app sigue con el original
  return data ?? [];
}

// Guarda mi versión de un ejercicio ajeno. Se manda la ficha COMPLETA, no solo
// lo que cambió: así una mejora posterior del master no se cuela encima de lo
// que el coach ya había dejado listo.
export async function saveExerciseOverride(exerciseId, ficha) {
  const { data: auth } = await supabase.auth.getUser();
  const coachId = auth?.user?.id;
  if (!coachId) throw new Error('Tu sesión expiró. Vuelve a entrar.');

  const limpia = {};
  CAMPOS_EDITABLES.forEach((k) => { if (ficha[k] !== undefined) limpia[k] = ficha[k]; });

  const { data, error } = await supabase
    .from('exercise_overrides')
    .upsert(
      { coach_id: coachId, exercise_id: exerciseId, data: limpia, updated_at: new Date().toISOString() },
      { onConflict: 'coach_id,exercise_id' },
    )
    .select('exercise_id, data')
    .single();
  if (error) throw error;
  return data;
}

// Volver al original: se borra mi versión y reaparece la del master.
export async function deleteExerciseOverride(exerciseId) {
  const { data: auth } = await supabase.auth.getUser();
  const coachId = auth?.user?.id;
  if (!coachId) throw new Error('Tu sesión expiró. Vuelve a entrar.');
  const { error } = await supabase
    .from('exercise_overrides')
    .delete()
    .eq('coach_id', coachId)
    .eq('exercise_id', exerciseId);
  if (error) throw error;
}

/**
 * Pone las versiones del coach encima del repertorio.
 *
 * Marca cada ejercicio tocado con `esMiVersion: true`, que es lo que la
 * pantalla usa para mostrar el aviso y el botón de restaurar.
 *
 * `categorias` es opcional y sirve para un detalle fino: si el coach le cambió
 * la categoría, el objeto `category` que venía pegado del servidor quedó viejo
 * y pintaría el color equivocado. Con la lista a mano se vuelve a resolver.
 */
export function aplicarOverrides(exercises, overrides, categorias) {
  if (!overrides?.length) return exercises ?? [];
  const porId = new Map(overrides.map((o) => [o.exercise_id, o.data ?? {}]));
  const catPorId = new Map((categorias ?? []).map((c) => [c.id, c]));

  return (exercises ?? []).map((e) => {
    const mia = porId.get(e.id);
    if (!mia) return e;
    const fusionado = { ...e, ...mia, esMiVersion: true };
    if (mia.category_id !== undefined && mia.category_id !== e.category_id) {
      fusionado.category = catPorId.get(mia.category_id) ?? null;
    }
    return fusionado;
  });
}

/* ------------------------------- Media -------------------------------- */
/**
 * Tope de subida: lo que cabe en UNA subida a Cloudflare R2 (≈ 5 GB por archivo, sin trocear). Una clase de una hora en 1080p pesa ≈ 3.5 GB y cabe; en 4K (≈ 11 GB la hora)
 * no. El número vive en `lib/espacio.js` junto al aviso que se le da al coach, y debe coincidir con el de la función `r2-upload`, que lo vuelve a revisar en el servidor.
 *
 * Historia, para que no se repita: antes esto valia 100, luego 50, y ninguno
 * era correcto. El limite real lo imponia el plan gratis de Supabase Storage
 * —50 MB fijos, imposibles de subir sin pagar— y se descubrio de la peor
 * forma: un archivo de 120 MB se transfirio COMPLETO durante 75 segundos y el
 * servidor lo rechazo al final. Por eso se migro a R2. Luego fue 2 GB, hasta
 * que las maestras de pilates quisieron subir clases completas (11 oct 2026).
 */
export const LIMITE_MEDIA_MB = TOPE_POR_ARCHIVO_MB;

/**
 * Sube un archivo al repertorio y devuelve su URL publica.
 *
 * COMO FUNCIONA, en tres pasos:
 *   1. Se le pide permiso al servidor (funcion `r2-upload`). El servidor
 *      verifica que quien pide sea coach o master, y devuelve una direccion
 *      firmada que sirve unos minutos.
 *   2. El navegador manda el archivo DIRECTO a Cloudflare. No pasa por
 *      Supabase, asi que ningun limite suyo aplica.
 *   3. Se devuelve la direccion publica, que es la que se guarda en la base.
 *
 * Se usa XMLHttpRequest y no fetch por una sola razon: fetch no informa el
 * avance de subida, y sin avance un video de 80 MB por datos moviles se ve
 * identico a que la app no hizo nada. Esa fue la queja original: "selecciono
 * el video, le doy a la palomita y no sucede nada".
 *
 * `onAvance` recibe un numero de 0 a 100.
 *
 * UN VIDEO SALE CON SU INDICE PUESTO. Lo que graba el navegador no lo trae, y
 * sin el cada video tardaba 10-19 s en dar su primera imagen (ver
 * `indiceDeVideo`). Se le pone aqui, en el unico sitio por el que pasa toda
 * subida, y no en cada pantalla: la que se olvidara volveria a subir videos
 * lentos sin que nadie lo notara. No cambia la imagen, dura ~1 s, y si algo
 * falla se sube el archivo tal cual: un video lento se ve, uno que no sube no.
 * `sinIndice` es para quien ya se lo puso.
 */
export async function uploadExerciseMedia(file, kind = 'media', onAvance, { sinIndice = false } = {}) {
  const demasiado = avisoSiEsMuyGrande(file.size);
  if (demasiado) throw new Error(demasiado);

  // De aqui en adelante `file` es el que lleva el indice (o el mismo de antes).
  if (!sinIndice && (file.type || '').startsWith('video/')) file = (await conIndice(file)).archivo;

  const token = await tokenDeAhora();

  const extension = (file.name.split('.').pop() || 'bin');
  const carpeta = kind === 'covers' || kind === 'videos' ? kind : 'media';

  // Paso 1: pedir permiso
  const permiso = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/r2-upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    // `bytes`: el servidor revisa el máximo por archivo antes de dar el permiso y anota cuánto pesa.
    body: JSON.stringify({ tipo: file.type, extension, carpeta, bytes: file.size }),
  }).then((r) => r.json().then((b) => ({ ok: r.ok, b })))
    .catch(() => ({ ok: false, b: { error: 'No se pudo contactar al servidor.' } }));

  if (!permiso.ok) throw new Error(permiso.b?.error || 'No se pudo autorizar la subida.');

  // Paso 2: mandar el archivo directo a Cloudflare
  await new Promise((listo, falla) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', permiso.b.subir_a, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    // Permiso para que el telefono se quede con su copia.
    //
    // POR QUE: sin esta etiqueta el navegador no guarda nada, y el atleta se
    // baja el video ENTERO cada vez que abre el ejercicio. Medido el 10 sep
    // 2026 sobre el video de Back Squat: 1.4 s por 1.6 MB desde wifi, y otra
    // vez lo mismo a la siguiente. Con la etiqueta, la segunda vez es
    // instantanea, que es el caso normal: el mismo atleta ve el mismo
    // ejercicio semana tras semana.
    //
    // `immutable` = "ni siquiera preguntes si cambio". Es seguro porque cada
    // archivo se guarda con un nombre unico que no se reutiliza jamas: editar
    // un video crea otro archivo con otro nombre, nunca pisa este.
    //
    // Va SIN firmar a proposito. Comprobado contra R2 el 10 sep 2026: la
    // guarda igual, y al no entrar en la firma no puede romper la subida.
    xhr.setRequestHeader('Cache-Control', CACHE_ETERNO);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onAvance) onAvance(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return listo();
      falla(new Error(`El almacenamiento rechazó el archivo (error ${xhr.status}).`));
    };
    xhr.onerror = () => falla(new Error('Se cortó la conexión durante la subida. Inténtalo de nuevo.'));
    xhr.ontimeout = () => falla(new Error('La subida tardó demasiado. Prueba con wifi.'));
    xhr.send(file);
  });

  // Paso 3: la direccion que se guarda en la base
  return permiso.b.url_publica;
}

/* --------------------- Videos por ángulo / género / atleta -------------- *
 * Un ejercicio puede tener varios videos. Cada uno lleva etiquetas que dicen
 * cuándo toca usarlo: el ángulo desde el que se grabó, para qué género es, y
 * si es un video puesto solo para un atleta concreto.
 *
 * El `video_url` de siempre NO desaparece: sigue siendo el video por defecto.
 * Esto se consulta encima, así que los ejercicios que ya existen no cambian.
 * ----------------------------------------------------------------------- */

// Todos los videos extra de un conjunto de ejercicios, en una sola consulta.
// Se pide en lote y no uno por ejercicio: una sesión tiene 8-12 ejercicios y
// doce viajes de ida y vuelta en el gimnasio, con datos móviles, se sienten.
export async function listExerciseMedia(exerciseIds) {
  const ids = (exerciseIds ?? []).filter(Boolean);
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('exercise_media')
    .select('*')
    .in('exercise_id', ids)
    .order('orden');
  if (error) throw error;
  return data ?? [];
}

/* Los ids de los ejercicios que tienen al menos UN VIDEO en `exercise_media` (una explicación, otro ángulo, una versión por género).
   El video «de siempre» vive en columnas del propio ejercicio y estos no: sin esta lista, un ejercicio que solo tiene su explicación
   se vería en el repertorio como «falta video». Solo se pide la columna del id: es una lista de ids, no de videos. */
export async function listIdsConVideoExtra() {
  const { data, error } = await supabase
    .from('exercise_media').select('exercise_id').eq('tipo', 'video').limit(5000);
  if (error) throw error;
  return new Set((data ?? []).map((r) => r.exercise_id));
}

export async function addExerciseMedia({
  exerciseId, url, tipo = 'video', etiqueta, genero, paraAtleta, inicio, fin,
  sinAudio = false, encuadre = null, proposito = 'ejemplo',
}) {
  const { data: auth } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from('exercise_media')
    .insert({
      exercise_id: exerciseId,
      url,
      tipo,
      // «ejemplo» o «explicacion» (ver `lib/proposito.js`). Una foto siempre es ejemplo.
      proposito: tipo === 'video' && proposito === 'explicacion' ? 'explicacion' : 'ejemplo',
      etiqueta: etiqueta || null,
      genero: genero || null,
      para_atleta: paraAtleta || null,
      recorte_inicio: inicio ?? null,
      recorte_fin: fin ?? null,
      sin_audio: !!sinAudio,
      encuadre: encuadre ?? null,
      created_by: auth?.user?.id ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function updateExerciseMedia(id, patch) {
  const { data, error } = await supabase
    .from('exercise_media').update(patch).eq('id', id).select('*').single();
  if (error) throw error;
  return data;
}

export async function deleteExerciseMedia(id) {
  const { error } = await supabase.from('exercise_media').delete().eq('id', id);
  if (error) throw error;
}

/* ------------------------------ Athletes ------------------------------ */
export async function listAthletes() {
  const { data, error } = await supabase
    .from('profiles')
    .select(COLUMNAS_PERFIL)
    .order('created_at');
  if (error) throw error;
  return data ?? [];
}

// Lo que la lista del fisio necesita de cada paciente (dolor, sesiones hechas
// y dónde va), en UNA consulta para todos y no una por paciente.
export async function estadoResumido(ids) {
  if (!ids.length) return [];
  const { data, error } = await supabase.rpc('estado_resumido', { p_atletas: ids });
  if (error) throw error;
  return data ?? [];
}

/** ¿Esta fila es un atleta de `coachId`? Un profesional solo cuenta si sigue uno de sus planes de Explorar; él mismo, nunca (va aparte, con «Tú»). */
export const esAtletaDe = (fila, coachId) => !fila.esYo && (fila.role !== 'admin' || (fila.sigueA ?? []).includes(coachId));

/** ¿Tiene por lo menos un atleta? (Mi perfil → Recorridos). Una sola consulta chica: no trae la lista del panel. */
export async function tieneAtletas(yo) {
  const { data, error } = await supabase.from('profiles').select('id').eq('role', 'user').neq('id', yo).limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}

async function tengoEntrenos(yo) {
  try {
    const { count } = await supabase.from('actividades').select('id', { count: 'exact', head: true }).eq('atleta_id', yo);
    return (count ?? 0) > 0;
  } catch { return false; }
}

// Lista para la tabla del panel: cada atleta con su plan activo y su última
// actividad. Tres consultas en lote (no una por atleta) que RLS ya acota a lo
// que el coach puede ver.
// Con `conEstado` (solo la pide un fisio) cada fila trae también `resumen`:
// { dolor, hechas, esperadas }, para la línea «Dolor 3 · 1 de 4 esta semana».
// `yo` y `esMaster` dicen quién mira, para enseñar el programa que le toca.
export async function listAthletesOverview(opciones = {}) {
  const [profilesRes, plansRes, stateRes] = await Promise.all([
    supabase.from('profiles').select(COLUMNAS_PERFIL).order('created_at'),
    supabase.from('plans').select('user_id, profesional_id, title, data, updated_at').eq('status', 'active'),
    supabase.from('user_app_state').select('user_id, updated_at'),
  ]);
  if (profilesRes.error) throw profilesRes.error;

  /* Un atleta puede tener varios programas activos: el de su coach principal
     (`profesional_id` null) y uno por cada profesional de su equipo. La lista
     enseña el que le toca a quien mira: el del coach principal para el coach
     principal y el master, y el SUYO para un profesional del equipo (si aún no
     lo arma, «Sin programa»: nunca el del coach). */
  const planPorClave = new Map();
  (plansRes.data ?? []).forEach((p) => planPorClave.set(`${p.user_id}|${p.profesional_id ?? ''}`, p));
  const planDeFila = (p) => {
    const delEquipo = opciones.yo && !opciones.esMaster && p.id !== opciones.yo && p.coach_id !== opciones.yo; // él mismo (modo atleta): su plan principal
    return planPorClave.get(`${p.id}|${delEquipo ? opciones.yo : ''}`) ?? null;
  };
  const seenByUser = new Map();
  (stateRes.data ?? []).forEach((s) => seenByUser.set(s.user_id, s.updated_at));

  // Los que COMPRARON un programa (y la compra sigue viva) no son «Sin plan»: su programa es el comprado, que no cuelga del plan del coach (auditoría p55). Va aparte y sin
  // tumbar la carga: si no se puede leer, la lista sale igual.
  const compradores = new Set();
  let comprasVivas = [];
  try {
    const { data: compras } = await supabase.from('compras').select('atleta_id, coach_id, estado, precio_mxn, vitrina_planes(titulo, chat, tecnica)').in('estado', ['activa', 'gracia', 'por_armar']);
    comprasVivas = compras ?? [];
    comprasVivas.forEach((c) => { if (c.atleta_id) compradores.add(c.atleta_id); });
  } catch { /* sin eso, «Sin plan» como antes */ }
  /* Dónde va cada uno (su puntero) sale de `estado_resumido`, que ya sabe de quién es el programa que mira cada profesional. Va aparte y sin
     tumbar la carga: si falla, la lista se enseña igual, sin «Va en». */
  const estados = await estadoResumido((profilesRes.data ?? []).filter((p) => p.role !== 'admin' || p.id === opciones.yo || compradores.has(p.id)).map((p) => p.id)).catch(() => []);
  const estadoDe = new Map(estados.map((e) => [e.user_id, e]));

  // ¿Él mismo ya entrenó algo? (para salir en su propia lista aunque no tenga plan)
  const yoSoy = (profilesRes.data ?? []).find((p) => p.id === opciones.yo && p.role === 'admin');
  const conActividad = !!yoSoy && ((estadoDe.get(yoSoy.id)?.hechas ?? []).length > 0 || await tengoEntrenos(yoSoy.id));
  /* Lo que incluye cada uno (7 dic 2026, `lib/incluye.js`): cómo llegó y si tiene chat y técnica con quien mira. Va aparte y sin tumbar la carga. */
  let filasIncluye = [];
  try {
    const { data: inc } = await supabase.from('vinculo_incluye').select('atleta_id, profesional_id, chat, tecnica, origen');
    filasIncluye = inc ?? [];
  } catch { /* sin eso, sin la línea de origen */ }

  const filas = (profilesRes.data ?? []).map((p) => {
    const plan = planDeFila(p);
    const phases = plan?.data?.phases ?? [];
    // Una rutina semanal sin ninguna sesión es un programa fantasma (ver `esProgramaFantasma`): «Sin plan».
    const fantasma = plan?.data?.kind === 'weekly'
      && !phases.some((ph) => (ph.weekData ?? []).some((w) => (w.days ?? []).some((d) => d?.cat !== 'off')));
    const puntero = estadoDe.get(p.id)?.puntero ?? null;
    // El master ve atletas de otros coaches: `estado_resumido` le da el puntero de SU programa, no el de ellos. Ahí no se afirma nada.
    const punteroDeEsteAtleta = !opciones.esMaster || p.coach_id === opciones.yo || p.id === opciones.yo;
    const hayPlan = !!plan && !fantasma;
    return {
      ...p,
      plan: hayPlan
        ? {
            title: plan.title,
            kind: plan.data?.kind === 'weekly' ? 'weekly' : 'periodized',
            phases: phases.length,
            weeks: phases.reduce((s, ph) => s + (ph.weekData?.length || 0), 0),
          }
        : null,
      // Dónde va («Fase 2 · Sem 3») y si su plan está en pausa: lo que la lista del coach enseña en «Va en».
      vaEn: hayPlan && punteroDeEsteAtleta ? dondeVaEnTexto(plan.data, puntero) : null,
      enPausa: hayPlan && punteroDeEsteAtleta && !!puntero?.pausa,
      lastSeen: seenByUser.get(p.id) ?? null,
      conCompra: compradores.has(p.id),
      /* PROFESIONALES EN LA LISTA (27 dic 2026). `esYo`: él mismo, con «Tú» (`conActividad`: ya entrenó algo). `sigueA`: los coaches de quienes sigue un plan de Explorar:
         para ellos es como cualquier persona que lo empezó. Un profesional que no es ninguna de las dos no es atleta de nadie (`esAtletaDe`). */
      esYo: !!opciones.yo && p.id === opciones.yo,
      conActividad: p.id === opciones.yo ? conActividad : undefined,
      sigueA: comprasVivas.filter((c) => c.atleta_id === p.id).map((c) => c.coach_id),
      // Los planes gratis de la vitrina de quien mira: «Eliminar de mis atletas» también se los cierra.
      deMiVitrina: comprasVivas.filter((c) => c.atleta_id === p.id && c.coach_id === opciones.yo && Number(c.precio_mxn) === 0).map((c) => c.vitrina_planes?.titulo).filter(Boolean),
      incluye: p.id === opciones.yo || (p.role === 'admin' && !compradores.has(p.id)) ? null : incluyeDe({
        atletaId: p.id,
        profesionalId: opciones.yo && !opciones.esMaster && p.coach_id !== opciones.yo ? opciones.yo : p.coach_id,
        filas: filasIncluye, compras: comprasVivas,
      }),
    };
  });
  if (!opciones.conEstado) return filas;

  return filas.map((p) => {
    const e = estadoDe.get(p.id);
    const data = planDeFila(p)?.data;
    return {
      ...p,
      resumen: {
        dolor: e?.dolor ?? {},
        hechas: e?.hechas ?? [],
        esperadas: esperadasEstaSemana(data?.phases, data?.kind === 'weekly' ? 'weekly' : 'periodized', e?.puntero),
      },
    };
  });
}

// Reasigna un atleta a un coach (o lo deja libre con coachId = null). Master.
export async function setAthleteCoach(athleteId, coachId) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ coach_id: coachId })
    .eq('id', athleteId)
    .select(COLUMNAS_PERFIL)
    .single();
  if (error) throw error;
  return data;
}

/* ------------------------- Notas de consulta ------------------------- *
 * Solo las ve quien las escribió (la base no le da ni una fila a nadie más:
 * ni al paciente, ni a otro coach, ni al master).
 * ---------------------------------------------------------------------- */
export async function listNotasConsulta(atletaId) {
  const { data, error } = await supabase
    .from('notas_consulta')
    .select('id, fecha, texto, creada_en, editada_en')
    .eq('atleta_id', atletaId)
    .order('fecha', { ascending: false })
    .order('creada_en', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function crearNotaConsulta({ atletaId, fecha, texto }) {
  const { data, error } = await supabase
    .from('notas_consulta')
    .insert({ atleta_id: atletaId, fecha, texto: texto.trim() })
    .select('id, fecha, texto, creada_en, editada_en')
    .single();
  if (error) throw error;
  return data;
}

export async function editarNotaConsulta(id, { fecha, texto }) {
  const { data, error } = await supabase
    .from('notas_consulta')
    .update({ fecha, texto: texto.trim() })
    .eq('id', id)
    .select('id, fecha, texto, creada_en, editada_en')
    .single();
  if (error) throw error;
  return data;
}

export async function borrarNotaConsulta(id) {
  const { error } = await supabase.from('notas_consulta').delete().eq('id', id);
  if (error) throw error;
}

// Da de alta (o reabre) a un paciente propio. La base solo lo permite a quien
// lo atiende (ver `cambiar_alta` y el candado de `guardar_campos_de_poder`).
export async function cambiarAlta(atletaId, alta) {
  const { data, error } = await supabase.rpc('cambiar_alta', { p_atleta: atletaId, p_alta: alta });
  if (error) throw error;
  return data;
}

/* --------------------- Quitar / desactivar / eliminar ------------------- *
 * Son TRES cosas distintas a propósito, de menor a mayor daño. Un solo botón
 * de "borrar" sería un error: los admins se equivocan de clic, la gente
 * regresa, y el historial es en parte del atleta — si entrenó dos años, esos
 * registros son suyos también, no solo de la lista del coach.
 * ----------------------------------------------------------------------- */

// 1. ELIMINAR DE MIS ATLETAS. La usa el coach. Rompe la relación y le cierra el
//    acceso a los planes de ese coach: el que le armó (se archiva, no se borra) y
//    los GRATIS de su vitrina. Lo pagado no se toca. Su cuenta y su historial se
//    conservan. Queda en «Eliminados», de donde se puede recuperar completo.
//    (docs/sql/2026-12-24-eliminar-y-recuperar-atletas.sql)
//    Un coach NO puede borrar cuentas: ese atleta puede ser también del master
//    o pasar mañana con otro coach, y un clic suyo destruiría trabajo ajeno.
export async function quitarAtletaDeMiLista(athleteId) {
  // Por una función de la base y no editando el perfil: la regla de edición
  // exige que la fila siga siendo del coach DESPUÉS del cambio, y quitarla es
  // justo dejar de serlo. Así respondía 403 y el atleta no se iba.
  const { data, error } = await supabase.rpc('quitar_atleta_de_mi_lista', { atleta: athleteId });
  if (error) throw error;
  return data; // { id, coach_id, is_active, quitado_de }: `quitado_de`, de la lista de qué coach salió (24 dic 2026)
}

// Los que este coach eliminó: [{ id, nombre, foto, eliminado_en }]. `coachId` solo lo usa el master al entrar a ver a un coach.
export async function misEliminados(coachId = null) {
  const { data, error } = await supabase.rpc('mis_eliminados', coachId ? { p_coach: coachId } : {});
  if (error) throw error;
  return data ?? [];
}

// Lo regresa a la lista con sus planes, su avance, su chat y su técnica. Sin lugares, `ErrorDeLimite`.
export async function recuperarAtleta(athleteId, coachId = null) {
  const { data, error } = await supabase.rpc('recuperar_atleta', { p_atleta: athleteId, ...(coachId ? { p_coach: coachId } : {}) });
  if (error) throw comoErrorDeLimite(error, 'Ya no tienes lugares para más atletas.');
  return data; // { id, tipo: 'principal' | 'equipo' | 'vitrina' }
}

// 2. DESACTIVAR / REACTIVAR. Solo el master. No puede entrar y desaparece de
//    las listas, pero conserva todo. Es el botón normal del día a día.
//    El candado real está en la base (trigger `guardar_campos_de_poder`): sin
//    él, cualquiera podía reactivarse solo editando su propio perfil.
export async function setAtletaActivo(athleteId, activo) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ is_active: activo })
    .eq('id', athleteId)
    .select(COLUMNAS_PERFIL)
    .single();
  if (error) {
    if (/administrador/i.test(error.message)) {
      throw new Error('Solo el administrador puede activar o desactivar cuentas.');
    }
    throw error;
  }
  return data;
}

// Cuenta lo que se perdería si se borrara a alguien, para poder enseñárselo
// antes de preguntar. Un "¿seguro?" sin números no informa nada.
export async function resumenDatosAtleta(athleteId) {
  const { data, error } = await supabase.rpc('resumen_datos_atleta', { atleta: athleteId });
  if (error) throw error;
  return data ?? null;
}

// 3. ELIMINAR DEFINITIVO. Solo el master, y sin vuelta atrás.
//    Va por una función de servidor porque hay que borrar también la cuenta de
//    acceso (`auth.users`), y esa llave nunca puede estar en el navegador.
//    Ese borrado arrastra en cascada el perfil, el plan, las sesiones marcadas,
//    los pesos y el bienestar. NO borra los ejercicios que haya creado.
/**
 * Un token que de verdad sirve, para las llamadas que NO pasan por supabase-js.
 *
 * POR QUÉ EXISTE. `getSession()` devuelve la sesión que hay guardada; si su
 * token ya venció, dispara la renovación pero TE DEVUELVE EL VIEJO. Las
 * consultas normales no se enteran porque el cliente de Supabase renueva solo,
 * pero las dos llamadas que armamos a mano —subir un archivo y eliminar una
 * cuenta— mandaban ese token vencido y el servidor contestaba "tu sesión
 * expiró". Con la pestaña abierta un rato largo, fallaba SIEMPRE, mientras el
 * resto de la app funcionaba: eso es lo que lo hacía tan raro de creer.
 *
 * Andrés, 18 sep 2026: "lo de la sesión expirada aparece siempre".
 */
export async function tokenDeAhora() {
  const { data } = await supabase.auth.getSession();
  const sesion = data?.session;
  if (!sesion?.access_token) {
    throw new Error('Tu sesión expiró. Vuelve a entrar e inténtalo otra vez.');
  }

  // `expires_at` viene en segundos. Se renueva con 60 de margen: entre pedir el
  // token y usarlo pasa tiempo, y un token que vence a mitad del viaje da el
  // mismo error.
  const vence = Number(sesion.expires_at || 0);
  const ahora = Math.floor(Date.now() / 1000);
  if (!vence || vence - ahora > 60) return sesion.access_token;

  const { data: nueva, error } = await supabase.auth.refreshSession();
  const token = nueva?.session?.access_token;
  if (error || !token) {
    throw new Error('Tu sesión expiró. Vuelve a entrar e inténtalo otra vez.');
  }
  return token;
}

export async function eliminarAtletaDefinitivo(athleteId, opciones = {}) {
  /* `opciones` solo se usa al borrar un COACH: dice a dónde van sus atletas
     (`atletasA`, un id de coach o null) y qué pasa con sus ejercicios
     (`ejerciciosA`: 'master' o 'borrar'). El servidor lo coloca todo ANTES de
     borrar; ver `admin-delete-user`. Para un atleta no aplica nada de esto y
     los campos viajan vacíos. */
  const llamar = async (token) => fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-delete-user`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id: athleteId, ...opciones }),
  }).catch(() => null);

  let res = await llamar(await tokenDeAhora());

  /* Cinturón Y tirantes. `tokenDeAhora` renueva con 60 segundos de margen, pero
     si el reloj del teléfono va adelantado ese margen no alcanza. Si el
     servidor dice que no reconoce la sesión, se renueva a la fuerza y se
     reintenta UNA vez: esto es borrar una cuenta, no algo que se pueda repetir
     en bucle. */
  if (res && res.status === 401) {
    const { data } = await supabase.auth.refreshSession();
    const token = data?.session?.access_token;
    if (token) res = await llamar(token);
  }

  if (!res) throw new Error('No se pudo contactar al servidor. Revisa tu conexión.');
  let body = await res.json().catch(() => ({}));

  /* UNA CUENTA CON PLANES NO SE DEJABA BORRAR («No se pudo eliminar: Database error
     deleting user»; Andrés, 1 oct 2026).

     La cadena: al borrar la cuenta cae el perfil y, en cascada, sus planes. Cada plan
     que cae guarda antes su última versión en `plan_versiones` (`guardar_version_del_plan`,
     lo que permite recuperar un plan borrado), y esa versión se cuelga de una persona
     que en ese momento YA no existe: la llave foránea la rechaza y se cae el borrado
     entero.

     Arreglo de raíz pendiente (que ese disparador se salte la versión si la dueña ya
     no está). Mientras tanto, si el servidor falla justo en el último paso —cuando ya
     comprobó todos sus candados—, se borran sus planes con la cuenta todavía viva (ahí
     la versión sí tiene a quién colgarse y se va con ella al caer el perfil) y se
     reintenta UNA vez. Solo lo puede hacer el master, que es quien llega hasta aquí. */
  if (!res.ok && res.status === 500 && /^No se pudo eliminar:/.test(body?.error ?? '')) {
    const { error: ePlanes } = await supabase.from('plans').delete().eq('user_id', athleteId);
    if (!ePlanes) {
      const otra = await llamar(await tokenDeAhora());
      if (otra) {
        res = otra;
        body = await otra.json().catch(() => ({}));
      }
    }
  }

  if (!res.ok) throw new Error(body?.error || `No se pudo eliminar la cuenta (error ${res.status}).`);
  return body;
}

/**
 * Qué deja atrás un coach si se borra. Se pregunta ANTES de enseñar el aviso,
 * para poder decirlo con números en vez de en abstracto.
 */
export async function resumenDatosCoach(coachId) {
  /* Si una cuenta falla se lanza el error: antes se contaba como 0 y el aviso de borrar decía «0 atletas» con números falsos (auditoría p123). */
  const cuenta = async (tabla, columna) => {
    const { count, error } = await supabase
      .from(tabla).select('*', { count: 'exact', head: true }).eq(columna, coachId);
    if (error) throw new Error(error.message);
    return count ?? 0;
  };
  const [atletas, ejercicios, medios, tipos, categorias, plantillas, vitrina, compras, enEquipos] = await Promise.all([
    cuenta('profiles', 'coach_id'),
    cuenta('exercises', 'created_by'),
    cuenta('exercise_media', 'created_by'),
    cuenta('session_types', 'coach_id'),
    cuenta('exercise_categories', 'created_by'),
    cuenta('routine_templates', 'created_by'),
    cuenta('vitrina_planes', 'coach_id'),
    cuenta('compras', 'coach_id'),
    cuenta('equipo', 'profesional_id'),
  ]);
  return { atletas, ejercicios, medios, tipos, categorias, plantillas, vitrina, compras, enEquipos };
}

/* ------------------------------- Coaches ------------------------------ */
export async function listCoaches() {
  const { data, error } = await supabase
    .from('profiles')
    .select(COLUMNAS_PERFIL)
    .eq('role', 'admin')
    .eq('is_owner', false)
    .order('full_name');
  if (error) throw error;
  return data ?? [];
}

// El master crea una cuenta de coach vía la Edge Function (service role). NO
// cambia la sesión actual del master (a diferencia del signUp del registro).
export async function createCoachAccount({ username, fullName, email, password }) {
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/signup`;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
  // Con la sesión del dueño (no con la llave pública): así el servidor sabe que el correo del coach lo avala el dueño y lo deja puesto sin pedir código.
  const token = await tokenDeAhora().catch(() => key);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${token || key}` },
    body: JSON.stringify({
      username, full_name: fullName || undefined, email: email || undefined,
      password, account_type: 'coach',
    }),
  }).catch(() => null);
  // Sin esto, un corte de internet le enseñaba al master "Failed to fetch".
  if (!res) throw new Error('No se pudo contactar al servidor. Revisa tu conexión.');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || 'No se pudo crear el coach');
  return body;
}

// Promueve un atleta existente a coach (y lo desasigna de su coach previo). Master.
export async function promoteToCoach(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .update({ role: 'admin', coach_id: null })
    .eq('id', userId)
    .select(COLUMNAS_PERFIL)
    .single();
  if (error) throw error;
  return data;
}

/**
 * El coach mueve o pausa el plan de su atleta: escribe SOLO su puntero (`wr:cursor`, o `wr:cursor@<profesional>` si es el programa de un
 * profesional del equipo). Va por una función de la base que comprueba que de verdad lo atiende y no deja tocar nada más del estado del
 * atleta. `cursor` es el puntero ya completo (ver `moverPlanA`, `pausarPlan`, `reanudarPlan` en `training-utils`); el aviso «Tu coach movió
 * tu plan» viaja dentro (`aviso`) y el atleta lo acepta con «Entendido».
 */
export async function moverPlanDeAtleta(atletaId, clave, cursor) {
  /* El suyo (modo atleta, 27 dic 2026): la función de la base es para el plan de OTRA persona; el propio va por la puerta de siempre, solo con su puntero. Lo que el puntero
     nuevo ya no trae se borra (se mezcla llave por llave). */
  const { data: sesion } = await supabase.auth.getSession();
  if (sesion?.session?.user?.id === atletaId) {
    const llave = clave ? `wr:cursor@${clave}` : 'wr:cursor';
    const antes = (await getAthleteState(atletaId))?.data?.[llave] ?? {};
    const { aviso: _aviso, ...suyo } = cursor; // sin «Tu coach movió tu plan»: el cambio lo hizo él
    const quitadas = Object.fromEntries(Object.keys(antes).filter((k) => !(k in suyo)).map((k) => [k, BORRAR]));
    const { error: fallo } = await supabase.rpc('mezclar_mi_estado', { p_usuario: atletaId, p_cambios: { [llave]: { ...quitadas, ...suyo } } });
    if (fallo) throw fallo;
    return;
  }
  const { error } = await supabase.rpc('mover_plan_de_atleta', { p_atleta: atletaId, p_clave: clave, p_cursor: cursor });
  if (error) throw error;
}

export async function getAthleteState(userId) {
  const { data, error } = await supabase
    .from('user_app_state')
    .select('data, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/* -------------------------------- Plans -------------------------------- */
// Plan activo de un usuario (jsonb con { phases: [...] } — misma estructura
// que el plan original: fases → semanas → días → ejercicios).
// Es el PRINCIPAL, el de su coach (`profesional_id` null). Los programas de los
// profesionales de su equipo se piden con `getProgramas` / `planDe`.
export async function getActivePlan(userId) {
  const { data, error } = await supabase
    .from('plans')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .is('profesional_id', null)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

// TODOS los programas activos de un usuario: el principal (`profesional_id`
// null) y uno por cada profesional de su equipo que ya armó el suyo.
export async function getProgramas(userId) {
  const { data, error } = await supabase
    .from('plans')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .order('created_at');
  if (error) throw error;
  return data ?? [];
}

// El programa activo de UN profesional para un atleta (`null` = el coach principal).
export async function planDe(userId, profesionalId) {
  let consulta = supabase.from('plans').select('*').eq('user_id', userId).eq('status', 'active');
  consulta = profesionalId ? consulta.eq('profesional_id', profesionalId) : consulta.is('profesional_id', null);
  const { data, error } = await consulta.maybeSingle();
  if (error) throw error;
  return data ?? null;
}

/**
 * Lo que se guarda en `plans.data`: el `kind`, la forma, las fases y dos cosas que son del PLAN y no de una fase:
 * `foto` (la que sale en Home cuando la fase de hoy no tiene la suya) y `ciencia` (los recuadros de «Ciencia»; ver
 * `lib/ciencia.js`). Se escribe siempre entero, así que todo lo que sea del plan viaja junto a las fases.
 */
export const datosDelPlan = ({ kind, estructura, phases, foto, ciencia }) => ({
  kind: kind || 'periodized',
  ...(estructura ? { estructura } : {}),
  phases: phases ?? [],
  ...(foto ? { foto } : {}),
  ...(Array.isArray(ciencia) && ciencia.length ? { ciencia } : {}),
});

/** La foto y la ciencia que el plan ya tiene guardadas (para no perderlas al reescribir `data`). */
async function extrasDelPlan(planId) {
  const { data, error } = await supabase
    .from('plans')
    .select('foto:data->foto, ciencia:data->ciencia')
    .eq('id', planId)
    .single();
  if (error) throw error;
  return {
    foto: typeof data?.foto === 'string' ? data.foto : '',
    ciencia: Array.isArray(data?.ciencia) ? data.ciencia : [],
  };
}

// `kind`: 'weekly' = rutina semanal que se repite | 'periodized' = fases que
// avanzan (default para los planes creados antes de existir este campo).
export async function createPlan({ userId, title, phases, kind, estructura, foto, ciencia, createdBy, profesionalId = null }) {
  const { data, error } = await supabase
    .from('plans')
    .insert({
      user_id: userId,
      // null = plan del coach principal; con id = programa de un profesional del equipo.
      profesional_id: profesionalId,
      title: title || 'Plan de entrenamiento',
      status: 'active',
      data: datosDelPlan({ kind, estructura, phases, foto, ciencia }),
      created_by: createdBy ?? null,
    })
    .select('*')
    .single();
  if (error) throw error;
  anotaLoQueEscribi(data);
  return data;
}

export async function updatePlan(planId, { title, phases, kind, estructura, foto, ciencia }) {
  const patch = { updated_at: new Date().toISOString() };
  if (title !== undefined) patch.title = title;
  // `data` se reescribe entero, así que el kind y la forma del plan (ver
  // `estructuraDelPlan`) viajan siempre junto a las fases. Con la foto y la ciencia del plan, igual: quien las
  // pasa (el editor) manda lo que quedó, incluso vacío para quitarlas; quien no las pasa (poner un workout en un
  // día, por ejemplo) las deja como estaban: se leen y se vuelven a escribir.
  if (phases !== undefined) {
    const previos = foto === undefined || ciencia === undefined ? await extrasDelPlan(planId) : null;
    patch.data = datosDelPlan({
      kind, estructura, phases,
      foto: foto === undefined ? previos.foto : foto,
      ciencia: ciencia === undefined ? previos.ciencia : ciencia,
    });
  }
  const { data, error } = await supabase
    .from('plans')
    .update(patch)
    .eq('id', planId)
    .select('*')
    .single();
  if (error) throw error;
  // Lo que este aparato acaba de guardar: el aviso en vivo con este `updated_at` no es «cambió en otro lado» (`lib/planesEnVivo.js`).
  anotaLoQueEscribi(data);
  return data;
}

/** Una fila de `plans` por su id, como está ahora en la base (`null` si ya no existe o no se puede ver). Para el editor, al saber que cambió en otro lado. */
export async function getPlanPorId(planId) {
  const { data, error } = await supabase.from('plans').select('*').eq('id', planId).maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export async function deletePlan(planId) {
  // `.select()` para saber si de verdad se borró: cuando la base no deja (un fisio frente al plan del coach) no da error, solo no borra nada (auditoría p45).
  const { data, error } = await supabase.from('plans').delete().eq('id', planId).select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('No se pudo eliminar este plan: es de otra persona o ya no existe.');
}

/* ---------------------------- Sesiones pegadas ---------------------------- */
// Lo que un profesional le pega al programa del coach de un atleta. Ver
// `lib/pegadas.js`: una fila de `plans` por (atleta, autor) con `status` 'draft'
// y `data.tipo` 'pegadas', así que `getProgramas` y todo lo que lee programas
// vivos ni la ve. Las ve el atleta y quien lo atiende; solo la escribe su autor.
export async function getSesionesPegadas(userId) {
  const { data, error } = await supabase
    .from('plans')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'draft')
    .contains('data', { tipo: 'pegadas' })
    .order('created_at');
  if (error) throw error;
  return data ?? [];
}

// Deja en la fila del autor la lista de reglas que llegue (la crea si no hay).
// Sin reglas, la fila se borra: no se guardan filas vacías.
export async function guardarSesionesPegadas({ fila, atletaId, autorId, sesiones }) {
  if (!sesiones.length) {
    if (fila) await deletePlan(fila.id);
    return null;
  }
  const data = { tipo: 'pegadas', sesiones };
  if (fila) {
    const { data: row, error } = await supabase
      .from('plans')
      .update({ data, updated_at: new Date().toISOString() })
      .eq('id', fila.id)
      .select('*')
      .single();
    if (error) throw error;
    anotaLoQueEscribi(row);
    return row;
  }
  const { data: row, error } = await supabase
    .from('plans')
    .insert({
      user_id: atletaId,
      profesional_id: autorId,
      title: 'Sesiones pegadas',
      status: 'draft',
      data,
      created_by: autorId,
    })
    .select('*')
    .single();
  if (error) throw error;
  return row;
}

/* ----------------------------- Templates ------------------------------ */
// Plantillas de rutina: kind 'day' (una sesión) o 'week' (7 días).
// `createdBy`: solo las de esa persona. El master puede leerlas todas, y sin
// este filtro su catálogo saldría revuelto con las de cada coach.
export async function listTemplates(kind, createdBy) {
  let q = supabase.from('routine_templates').select('*').order('updated_at', { ascending: false });
  if (kind) q = q.eq('kind', kind);
  if (createdBy) q = q.eq('created_by', createdBy);
  const { data, error } = await q;
  if (error) throw error;
  return data ?? [];
}

export async function saveTemplate({ name, kind, data, createdBy }) {
  const { data: row, error } = await supabase
    .from('routine_templates')
    .insert({ name, kind, data, created_by: createdBy ?? null })
    .select('*')
    .single();
  if (error) throw error;
  return row;
}

export async function deleteTemplate(id) {
  const { error } = await supabase.from('routine_templates').delete().eq('id', id);
  if (error) throw error;
}

/* ------------------------------ Routines ------------------------------ */
export async function listRoutines(userId) {
  const { data, error } = await supabase
    .from('user_routines')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function assignRoutine({ userId, name, description, routineData, assignedBy }) {
  const { data, error } = await supabase
    .from('user_routines')
    .insert({
      user_id: userId,
      name,
      description: description || null,
      routine_data: routineData ?? {},
      assigned_by: assignedBy ?? null,
      is_active: true,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data;
}

export async function deleteRoutine(id) {
  const { error } = await supabase.from('user_routines').delete().eq('id', id);
  if (error) throw error;
}

/* ── Tipos de sesión propios ────────────────────────────────────────────────
   Los de base están en el código (`CAT_COLORS`). Esto es la lista de atajos de
   cada coach, para no reescribir "Vinyasa" en cada sesión. Lo elegido viaja
   DENTRO del día del plan, así que borrar un atajo no toca ninguna sesión que
   ya esté escrita. */

export async function listSessionTypes(coachId) {
  if (!coachId) return [];
  const { data, error } = await supabase
    .from('session_types')
    .select('*')
    .eq('coach_id', coachId)
    .order('nombre');
  if (error) throw error;
  return data ?? [];
}

/* `icono` es el id del catálogo de íconos (`lib/iconosDeTipo.datos.js`), no el dibujo: «boxeo», «pesa-rusa». Sin él (los tipos de antes, o los que crea la IA)
   la app le busca uno por su nombre. */
export async function createSessionType({ nombre, color, icono = null, coachId }) {
  const { data, error } = await supabase
    .from('session_types')
    .insert({ nombre: (nombre || '').trim(), color, icono: icono || null, coach_id: coachId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/* EDITAR UNA ETIQUETA (3 dic 2026): nombre, color e ícono, y su copia en TODAS las sesiones del coach (sus planes, los de sus atletas y Mis planes; las copias
   compradas en la vitrina no). Lo hace UNA función de la base (`edita_etiqueta`, docs/sql/2026-12-03-editar-etiquetas.sql): o cambia todo o nada.
   Devuelve la fila de la etiqueta con lo nuevo. */
export async function updateSessionType({ id, nombre, color, icono = null }) {
  const nuevo = { nombre: (nombre || '').trim(), color, icono: icono || null };
  const { error } = await supabase.rpc('edita_etiqueta', { p_modo: 'propio', p_tipo_id: id, p_slug: null, p_nuevo: nuevo });
  if (error) throw error;
  return { id, ...nuevo };
}

/* Una etiqueta de la APP editada por este coach («Gym» → «Pesas»). Lo suyo se guarda en su estado (`ui:tipos-editados`: `{ slug: { nombre, color, icono } }`)
   y la copia se escribe en sus sesiones, para que sus atletas la vean. `nuevo = null` es «Volver al original»: se borra lo suyo y la copia. */
const LLAVE_TIPOS_EDITADOS = 'ui:tipos-editados';

export async function editaTipoDeApp({ slug, nuevo }) {
  const limpio = nuevo ? { nombre: (nuevo.nombre || '').trim(), color: nuevo.color, icono: nuevo.icono || null } : null;
  const { error } = await supabase.rpc('edita_etiqueta', { p_modo: 'app', p_tipo_id: null, p_slug: slug, p_nuevo: limpio });
  if (error) throw error;
  return limpio;
}

export async function listTiposEditados(coachId) {
  if (!coachId) return {};
  const { data, error } = await supabase.from('user_app_state').select('data').eq('user_id', coachId).maybeSingle();
  if (error) throw error;
  const mapa = data?.data?.[LLAVE_TIPOS_EDITADOS];
  return mapa && typeof mapa === 'object' && !Array.isArray(mapa) ? mapa : {};
}

export async function deleteSessionType(id) {
  const { error } = await supabase.from('session_types').delete().eq('id', id);
  if (error) throw error;
}

/* Los tipos de la APP que este coach quitó de su selector (`['tests', 'team']`). Viven en su bloque de estado (`user_app_state.data`, llave
   `ui:tipos-quitados`) y se guardan con `mezclar_mi_estado`, igual que los avisos aceptados (`useAvisosVistos`): el editor del coach NO está
   dentro de `AppStateProvider` (solo la app del atleta), así que no puede usar `useStorage`. La lista se reemplaza entera en cada cambio. */
const LLAVE_TIPOS_QUITADOS = 'ui:tipos-quitados';

export async function listTiposQuitados(coachId) {
  if (!coachId) return [];
  const { data, error } = await supabase.from('user_app_state').select('data').eq('user_id', coachId).maybeSingle();
  if (error) throw error;
  const lista = data?.data?.[LLAVE_TIPOS_QUITADOS];
  return Array.isArray(lista) ? lista.filter((x) => typeof x === 'string') : [];
}

export async function saveTiposQuitados(coachId, lista) {
  const { error } = await supabase.rpc('mezclar_mi_estado', { p_usuario: coachId, p_cambios: { [LLAVE_TIPOS_QUITADOS]: lista } });
  if (error) throw error;
}

/* ------------------------- Mi perfil → Mis ejercicios ------------------------ *
 * Lo que el inicio promete (8 oct 2026, «es solo el punto de partida»): el coach
 * puede volver al original de Training Lab o borrar TODO lo suyo cuando quiera.
 * Quién puede borrar qué lo decide la base (RLS): aquí solo se pide.
 * ----------------------------------------------------------------------------- */

async function miId() {
  const { data: auth } = await supabase.auth.getUser();
  const yo = auth?.user?.id;
  if (!yo) throw new Error('Tu sesión expiró. Vuelve a entrar.');
  return yo;
}

/** Cuánto hay de cada cosa, para decirlo con números antes de preguntar «¿seguro?». */
export async function contarMiRepertorio() {
  const yo = await miId();
  // `llave`: qué columna pedir para contar. `exercise_overrides` no tiene `id` (su llave es coach + ejercicio).
  const cuenta = async (tabla, columna, llave = 'id') => {
    const { count, error } = await supabase.from(tabla).select(llave, { count: 'exact', head: true }).eq(columna, yo);
    if (error) throw error;
    return count ?? 0;
  };
  const [ejercicios, categorias, grupos, tipos, versiones] = await Promise.all([
    cuenta('exercises', 'created_by'),
    cuenta('exercise_categories', 'created_by'),
    cuenta('grupos_musculares', 'created_by'),
    cuenta('session_types', 'coach_id'),
    cuenta('exercise_overrides', 'coach_id', 'exercise_id'),
  ]);
  return { ejercicios, categorias, grupos, tipos, versiones };
}

/** Volver al original de Training Lab: se borran TODAS mis versiones de los ejercicios base. Los originales nunca se tocaron. */
export async function borrarTodasMisVersiones() {
  const yo = await miId();
  const { error } = await supabase.from('exercise_overrides').delete().eq('coach_id', yo);
  if (error) throw error;
}

/**
 * Borrar todo lo mío: ejercicios (sus videos y mis versiones se van con ellos, en cascada), categorías (los ejercicios
 * ajenos que las usaran se quedan sin categoría, no se borran), grupos musculares y tipos de sesión. Los archivos de video
 * siguen en el almacén sin nadie que los apunte; no estorban y no se cobran aparte. Los planes que ya usaban un ejercicio
 * conservan su nombre dentro del plan, solo pierden la ficha.
 */
export async function borrarMiRepertorio() {
  const yo = await miId();
  const pasos = [
    supabase.from('exercises').delete().eq('created_by', yo),
    supabase.from('exercise_categories').delete().eq('created_by', yo),
    supabase.from('grupos_musculares').delete().eq('created_by', yo),
    supabase.from('session_types').delete().eq('coach_id', yo),
  ];
  for (const paso of pasos) {
    const { error } = await paso;
    if (error) throw error;
  }
}

/**
 * Terminar de crear la propia cuenta.
 *
 * Solo para quien entró con Google: Google da correo y nombre, nada más, así
 * que el usuario y el tipo de cuenta hay que preguntarlos. La función de la
 * base valida y solo funciona UNA vez (ver `completar_mi_perfil`).
 */
export async function completarMiPerfil({ usuario, tipo, nombre, profesion, coachUsuario, genero }) {
  const { data, error } = await supabase.rpc('completar_mi_perfil', {
    p_usuario: usuario,
    p_tipo: tipo,
    p_nombre: nombre || null,
    p_profesion: profesion || null,
    p_coach_usuario: coachUsuario || null,
    p_genero: genero || null,
  });
  if (error) throw comoErrorDeLimite(error);
  return data;
}

/* ============================================================
   INVITACIONES · sumar atletas
   ============================================================ */

/**
 * Da de alta a un atleta con solo su nombre y apellido, y devuelve su link.
 *
 * Andrés, 24 sep 2026: "desde que el coach genera el link, el cliente se
 * agrega a su lista de atletas y puede ir trabajando en el atleta aunque el
 * atleta aún no active su cuenta". Por eso el atleta queda creado de verdad,
 * no apuntado en una lista de espera: así se le puede armar el plan ya.
 *
 * No se le pide correo al coach, a propósito. Él no lo tiene por qué saber.
 */
export async function invitarAtleta({ nombre, apellido, chat = true, tecnica = true }) {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/invitar-atleta`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${await tokenDeAhora()}`,
    },
    body: JSON.stringify({ nombre, apellido, chat, tecnica }),
  }).catch(() => null);

  if (!res) throw new Error('No se pudo contactar al servidor. Revisa tu conexión.');
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Los 5 atletas gratis ya se llenaron: la pantalla cuenta las dos salidas (que compren, o pagar más lugares).
    if (body?.codigo === 'LIMITE_DE_ATLETAS') throw new ErrorDeLimite(body.error, body);
    throw new Error(body?.error || `No se pudo agregar al atleta (error ${res.status}).`);
  }
  return body; // { token, atleta_id, usuario, full_name, chat, tecnica }
}

/* La liga (y el QR) del CÓDIGO de un profesional: `…/?unirse=CODIGO`. Quien la abre
   con cuenta de atleta ve «¿Lo agregas a tu equipo?»; sin cuenta, entra o se
   registra con el código ya puesto. Ver `features/auth/UnirseAlEquipo.jsx`. */
export function ligaParaUnirse(codigo) {
  return `${window.location.origin}/?unirse=${encodeURIComponent(String(codigo ?? '').trim())}`;
}

/** La dirección que se le manda al atleta. */
export function ligaDeInvitacion(token) {
  return `${window.location.origin}/?invitacion=${encodeURIComponent(token)}`;
}

/**
 * Las invitaciones sin usar de este coach, por atleta.
 *
 * Sirve para dos cosas en la lista de atletas: marcar a los que todavía no han
 * activado, y poder volver a copiar su link sin generar otro.
 */
export async function invitacionesPendientes() {
  const { data, error } = await supabase
    .from('invitaciones')
    .select('token, atleta_id, creada_en')
    .is('usada_en', null)
    .not('atleta_id', 'is', null);
  if (error) throw error;
  return Object.fromEntries((data ?? []).map((i) => [i.atleta_id, i.token]));
}

/** Llamada sin sesión: quien abre el link todavía no tiene cuenta. `token` de sesión: solo para reclamar (ya entró con Apple o Google). */
async function invitacion(cuerpo, sesion = null) {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/activar-invitacion`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${sesion || import.meta.env.VITE_SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(cuerpo),
  }).catch(() => null);

  if (!res) throw new Error('No se pudo contactar al servidor. Revisa tu conexión.');
  const body = await res.json().catch(() => ({}));
  // El `codigo` (FICHA_VENCIDA, CORREO_OCUPADO…) viaja en el error: el inicio decide con él a qué pantalla regresar.
  if (!res.ok) throw Object.assign(new Error(body?.error || `Algo salió mal (error ${res.status}).`), { codigo: body?.codigo });
  return body;
}

/** Quién es el atleta y quién su coach, para saludarlo antes de pedirle nada. */
export const verInvitacion = (token) => invitacion({ token, modo: 'ver' });

/** Termina de crear la cuenta: usuario, contraseña y correo. `ficha` es la prueba de que ya escribió el código de ese correo (`correo-previo`): con ella la cuenta
    queda con el correo confirmado. Sin ella (clientes viejos) el correo queda pendiente de confirmar. */
export const activarInvitacion = ({ token, username, password, email, genero, nombre, apellido, ficha, fechaNacimiento }) =>
  invitacion({ token, modo: 'activar', username, password, email, genero, nombre, apellido, ...(ficha ? { ficha } : {}), ...(fechaNacimiento ? { fecha_nacimiento: fechaNacimiento } : {}) });

/** Entró con Apple o Google desde el link: la cuenta nueva se queda con su coach y con lo que él ya le preparó (ver `activar-invitacion`, modo `reclamar`). */
export const reclamarInvitacion = async (token) => invitacion({ token, modo: 'reclamar' }, await tokenDeAhora());

/* UN ATLETA QUITADO VUELVE CON UNA INVITACIÓN PERSONAL (22 dic 2026), con su misma cuenta. `invitacionParaVolver`: `{ coach }` si ese link es para eso; si no, null. */
export const invitacionParaVolver = (token) => llamar('invitacion_para_volver', { p_token: token });
export const volverConInvitacion = (token) => llamar('volver_con_invitacion', { p_token: token });

/* -------------------------------- Equipo -------------------------------- *
 * Cada atleta tiene su coach principal y, además, un equipo (fisio, etc.) que
 * ÉL acepta. Todo entra por funciones de la base (RPC): ahí se decide quién
 * puede qué (ver la migración `equipo_etapa_2`). Los errores traen el mensaje
 * en español de la propia base: se le enseñan tal cual a la persona.
 * ------------------------------------------------------------------------ */
async function llamar(nombre, args = {}) {
  const { data, error } = await supabase.rpc(nombre, args);
  // Estas funciones las usa el ATLETA: si el profesional ya llenó sus lugares, lo que ve es un aviso suyo.
  if (error) throw comoErrorDeLimite(error);
  return data;
}

// Coach principal + equipo (pendiente y activo) de un atleta.
export const nombresDelEquipo = (atletaId) => llamar('nombres_del_equipo', { p_atleta: atletaId }).then((d) => d ?? []);
// De cada atleta de un profesional, quién más lo atiende. Una sola consulta.
export const equiposDeMisAtletas = () => llamar('equipos_de_mis_atletas').then((d) => d ?? []);
// Las «Mi versión» de los ejercicios del coach principal y del equipo activo.
export const versionesDelEquipo = (atletaId) => llamar('versiones_del_equipo', { p_atleta: atletaId }).then((d) => d ?? []);
// Nombre, oficio y foto de quien tiene ese código o usuario (nunca el correo).
export const profesionalPorReferencia = (ref) => llamar('profesional_por_referencia', { p_ref: ref }).then((d) => d?.[0] ?? null);
// El ATLETA agrega a alguien a su equipo. Devuelve { tipo: 'principal' | 'equipo', profesional_id }.
export const agregarAMiEquipo = (ref) => llamar('agregar_a_mi_equipo', { p_ref: ref });

/* LO QUE INCLUYE Y EL CÓDIGO (7 dic 2026, docs/sql/2026-12-07-incluye-y-codigo.sql). */
// El coach principal cambia el chat y la técnica de UN atleta (la base aplica la regla: técnica necesita chat). Devuelve la fila.
export const cambiaLoQueIncluye = (atletaId, chat, tecnica) => llamar('cambia_lo_que_incluye', { p_atleta: atletaId, p_chat: chat, p_tecnica: tecnica });
// Cambiar el propio código (errores en español de la base). Devuelve el código guardado.
export const cambiaMiCodigo = (codigo) => llamar('cambia_mi_codigo', { p_codigo: codigo });
// ¿Este código me sirve? (formato, y que no sea el usuario ni el código de otra persona). `null` si no se pudo preguntar.
export async function codigoLibre(codigo) {
  const { data, error } = await supabase.rpc('codigo_libre', { p_codigo: codigo });
  return error ? null : data === true;
}
// El COACH PRINCIPAL invita a alguien al equipo de un atleta (queda pendiente).
export const invitarAlEquipo = (atletaId, ref) => llamar('invitar_al_equipo', { p_atleta: atletaId, p_ref: ref });
export const aceptarInvitacionDeEquipo = (profesionalId) => llamar('aceptar_invitacion_de_equipo', { p_profesional: profesionalId });
export const rechazarInvitacionDeEquipo = (profesionalId) => llamar('rechazar_invitacion_de_equipo', { p_profesional: profesionalId });
// El atleta quita a alguien: deja de verlo al instante; no se borra nada.
export const quitarDeMiEquipo = (profesionalId) => llamar('quitar_de_mi_equipo', { p_profesional: profesionalId });
// Dar de alta (o reabrir) a un atleta del que soy parte del EQUIPO. Devuelve la fecha o null.
export const cambiarAltaDeEquipo = (atletaId, alta) => llamar('cambiar_alta_de_equipo', { p_atleta: atletaId, p_alta: alta });
// El coach principal ya vio el aviso «ahora también va con …».
export const marcarAvisoVisto = (atletaId, profesionalId) => llamar('marcar_aviso_visto', { p_atleta: atletaId, p_profesional: profesionalId });

// Mis filas de equipo: como atleta (mi equipo) o como profesional (a quién atiendo
// y a quién dejé de atender, con el nombre copiado). Incluye las «quitado».
export async function listEquipo() {
  const { data, error } = await supabase.from('equipo').select('*').order('creado_en');
  if (error) throw error;
  return data ?? [];
}
