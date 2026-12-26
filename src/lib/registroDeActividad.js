/* REGISTRO DE ACTIVIDAD (26 dic 2026): cómo se lee cada renglón de `registro_de_actividad`. Puro.
   «Andrés restableció la contraseña de Mariane · Desde el conector · 26 dic, 10:40». Un renglón nunca trae contenido: ni mensajes, ni contraseñas, ni códigos. */

/** [salió bien, no se completó]. {p}: la persona a la que se le hizo. {d}: el detalle (el coach nuevo). */
const ACCIONES = {
  eliminar_cuenta: ['eliminó la cuenta de {p}', 'intentó eliminar la cuenta de {p}'],
  eliminar_mi_cuenta: ['eliminó su cuenta', 'intentó eliminar su cuenta'],
  restablecer_contrasena: ['restableció la contraseña de {p}', 'intentó restablecer la contraseña de {p}'],
  hacer_coach: ['convirtió en coach a {p}', 'intentó convertir en coach a {p}'],
  quitar_coach: ['le quitó a {p} la cuenta de coach', 'intentó quitarle a {p} la cuenta de coach'],
  crear_coach: ['creó la cuenta de coach de {p}', 'intentó crear una cuenta de coach'],
  activar_cuenta: ['activó la cuenta de {p}', 'intentó activar la cuenta de {p}'],
  desactivar_cuenta: ['desactivó la cuenta de {p}', 'intentó desactivar la cuenta de {p}'],
  exportar_mis_datos: ['descargó sus datos', 'intentó descargar sus datos'],
};

/** Los cambios hechos con una IA: el hecho, y cómo se une la persona. */
const HERRAMIENTAS = {
  anotar_entrenamiento: ['anotó su entrenamiento'],
  anotar_bienestar: ['anotó su bienestar'],
  crear_plan: ['creó un plan', 'para'],
  editar_dia: ['cambió un día del plan', 'de'],
  copiar_semana: ['copió una semana del plan', 'de'],
  agregar_semanas: ['agregó semanas al plan', 'de'],
  editar_semana: ['cambió una semana del plan', 'de'],
  quitar_semana: ['quitó una semana del plan', 'de'],
  agregar_fase: ['agregó una fase al plan', 'de'],
  editar_fase: ['cambió una fase del plan', 'de'],
  quitar_fase: ['quitó una fase del plan', 'de'],
  cambiar_titulo_del_plan: ['cambió el título del plan', 'de'],
  deshacer_cambio_del_plan: ['deshizo un cambio del plan', 'de'],
  borrar_plan: ['borró el plan', 'de'],
  pausar_plan_de_atleta: ['pausó el plan', 'de'],
  reanudar_plan_de_atleta: ['reanudó el plan', 'de'],
  mover_plan_de_atleta_a: ['movió el plan', 'de'],
  agregar_atleta: ['agregó a un atleta'],
  quitar_atleta_de_mi_lista: ['quitó de su lista', 'a'],
  invitar_al_equipo_de_un_atleta: ['invitó a un profesional al equipo', 'de'],
  dar_de_alta: ['dio de alta', 'a'],
  crear_ejercicio: ['creó un ejercicio'],
  crear_ejercicios: ['creó varios ejercicios'],
  editar_ejercicio: ['cambió un ejercicio'],
  borrar_ejercicio: ['borró un ejercicio'],
  crear_categoria: ['creó una categoría'],
  borrar_categoria: ['borró una categoría'],
  crear_tipo_de_sesion: ['creó un tipo de sesión'],
  borrar_tipo_de_sesion: ['borró un tipo de sesión'],
  pedir_subida: ['preparó la subida de archivos'],
  poner_medio_a_ejercicio: ['puso un video o una foto en un ejercicio'],
  enviar_mensaje: ['envió un mensaje', 'a'],
  responder_tecnica: ['respondió una técnica', 'de'],
  guardar_en_mis_planes: ['guardó en Mis planes'],
  cambiar_en_mis_planes: ['hizo un cambio en Mis planes'],
  duplicar_en_mis_planes: ['duplicó algo en Mis planes'],
  borrar_de_mis_planes: ['borró algo de Mis planes'],
  asignar_de_mis_planes: ['asignó un plan', 'a'],
  copiar_plan_a_atleta: ['copió un plan', 'a'],
  marcar_demo_workout: ['cambió el workout de demostración'],
  crear_carpeta: ['creó una carpeta'],
  cambiar_carpeta: ['cambió una carpeta'],
  borrar_carpeta: ['borró una carpeta'],
  guardar_en_vitrina: ['guardó un plan en su vitrina'],
  publicar_en_vitrina: ['publicó un plan en su vitrina'],
  retirar_de_vitrina: ['retiró un plan de su vitrina'],
  borrar_borrador_de_vitrina: ['borró un borrador de su vitrina'],
  cambiar_coach_de_atleta: ['cambió el coach', 'de'],
  activar_o_desactivar_cuenta: ['cambió el estado de la cuenta', 'de'],
  hacer_coach: ['convirtió en coach', 'a'],
  crear_coach: ['creó una cuenta de coach'],
  eliminar_cuenta: ['eliminó la cuenta', 'de'],
};

const DESDE = { app: 'Desde la app', web: 'Desde la web', conector: 'Desde el conector', servidor: 'Desde el servidor' };
const une = (prep, p) => (prep === 'de' && /^el /i.test(p) ? `del ${p.slice(3)}` : `${prep} ${p}`);

/** El renglón en una frase. */
export function fraseDeActividad(r) {
  const yo = r.quien_nombre || 'Alguien';
  const p = r.a_quien_nombre || 'una persona';
  const bien = r.resultado !== 'fallo';
  if (r.accion === 'cambiar_de_coach') {
    if (r.quien && r.quien === r.a_quien) return r.detalle && r.detalle !== 'Sin coach' ? `${yo} cambió de coach: ahora es ${r.detalle}` : `${yo} se quedó sin coach`;
    return r.detalle && r.detalle !== 'Sin coach' ? `${yo} pasó a ${p} con ${r.detalle}` : `${yo} dejó sin coach a ${p}`;
  }
  if (ACCIONES[r.accion]) return `${yo} ${ACCIONES[r.accion][bien ? 0 : 1].replace('{p}', p)}`;
  const titulo = `"${r.detalle || r.herramienta || 'un cambio'}"`; // el nombre de la herramienta, como lo ve la persona en su IA
  const [exito, prep] = HERRAMIENTAS[r.herramienta] ?? [`usó ${titulo}`, 'con'];
  const hecho = bien ? exito : `intentó ${titulo}`;
  return `${yo} ${hecho}${prep && r.a_quien_nombre ? ` ${une(prep, r.a_quien_nombre)}` : ''}`;
}

/** «Desde el conector · 26 dic, 10:40», y si no salió, también. */
export function detalleDeActividad(r) {
  const v = Object.fromEntries(new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: false })
    .formatToParts(new Date(r.creado_en)).map((x) => [x.type, x.value]));
  const anio = Number(v.year) === new Date().getFullYear() ? '' : ` ${v.year}`;
  return [DESDE[r.desde] ?? DESDE.servidor, `${v.day} ${v.month.replace('.', '')}${anio}, ${v.hour}:${v.minute}`, ...(r.resultado === 'fallo' ? ['No se completó'] : [])].join(' · ');
}

export const CONOCIDAS = { acciones: [...Object.keys(ACCIONES), 'cambiar_de_coach'], herramientas: Object.keys(HERRAMIENTAS) };
