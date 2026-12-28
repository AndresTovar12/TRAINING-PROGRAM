// deno-lint-ignore-file no-explicit-any
import type { McpServer } from './tipos.ts'
import { z } from 'npm:zod@^4.2.0'
import type { Quien } from './sesion.ts'
import { Aviso, buscarPersona, fechaDelAtleta, nombreDe, respuesta, seguro, sinAcentos } from './util.ts'
import { programasDeAtleta, SOLO_LEER } from './coach.ts'
import { miProgramaCon } from './plan.ts'
import {
  contraLaPasada, derivados, entrenoPorId, formaDicha, hechosDe, listaDeEntrenos, MEDIDAS_DEL_PROGRESO, PERIODOS, PERIODOS_DEL_PROGRESO, progresoDicho, recuperacionDicha, relojDe,
  saludDicha, semanaDicha, semanasDichas, TOPE_DE_DIAS, zonasDichas,
} from './entrenos.ts'
import { sinAcceso, tieneAccesoIA } from './accesoIA.ts'
import { lunesDe, sumaDias } from './app/metricas/forma.js'
import { DEPORTES, nombreDelDeporte } from './app/metricas/deportes.js'
import { distanciaTexto, duracionTexto, fechaCorta, horaTexto, relojTexto, ritmoTexto, variacionTexto, velocidadTexto } from './app/metricas/formato.js'

/**
 * LAS MÉTRICAS DEL RELOJ EN EL CONECTOR DE IA (14 oct 2026, tanda 4).
 *
 * Lo que el coach ve en «Entrenos y métricas» de cada atleta (`src/features/metricas/`). Los números salen de las mismas funciones que la pantalla (`entrenos.ts`), así la IA dice
 * lo mismo que ve el coach. Solo se LEE: la IA no importa ni borra entrenos.
 * Quién ve qué lo pone la base (RLS): el coach ve lo de sus atletas, igual que en la app. Y solo de quien autorizó el acceso con IA (`accesoIA.ts`).
 */

const NOMBRES_DE_ZONA = ['Z1 recuperación', 'Z2 base', 'Z3 tempo', 'Z4 umbral', 'Z5 máximo']
const DIA = /^\d{4}-\d{2}-\d{2}$/

/** Lo que mide cada deporte en palabras: ritmo (min/km) si se corre o camina, velocidad (km/h) si es bici, remo… */
function ritmoOVelocidad(a: any) {
  const d = DEPORTES[a.deporte as keyof typeof DEPORTES]
  const seg = a.movimiento_s > 0 ? a.movimiento_s : a.duracion_s
  if (!d?.distancia || !(a.distancia_m >= 100) || !(seg > 0)) return {}
  if (d.ritmo) return { ritmo: `${ritmoTexto(seg / (a.distancia_m / 1000))} /km` }
  return { velocidad: `${velocidadTexto(a.distancia_m / seg)} km/h` }
}

/** Un entreno en una línea de datos: lo que el coach lee de corrido. */
function entrenoCompacto(a: any) {
  return {
    id: a.id,
    cuando: `${fechaCorta(a.inicio, a.desfase_min)} · ${horaTexto(a.inicio, a.desfase_min)}`,
    deporte: nombreDelDeporte(a.deporte),
    ...(a.titulo ? { titulo: a.titulo } : {}),
    duracion: duracionTexto(a.duracion_s),
    ...(a.distancia_m > 0 ? { distancia: distanciaTexto(a.distancia_m) } : {}),
    ...ritmoOVelocidad(a),
    ...(a.fc_media > 0 ? { pulso_medio: a.fc_media, ...(a.fc_max > 0 ? { pulso_max: a.fc_max } : {}) } : {}),
    ...(a.carga > 0 ? { carga: Math.round(a.carga), ...(a.carga_metodo ? { carga_de: a.carga_metodo } : {}) } : {}),
    ...(a.kcal_activas > 0 ? { kcal: Math.round(a.kcal_activas) } : {}),
    origen: a.dispositivo || a.origen,
  }
}

const sinId = ({ id: _id, ...x }: any) => x

export function herramientasDeMetricas(server: McpServer, quien: Quien) {
  const hoy = () => fechaDelAtleta().texto

  server.registerTool('ver_metricas_de_atleta', {
    title: 'Ver las métricas de un atleta',
    description: `El resumen de cómo entrena un atleta, como lo ve su coach en Entrenos y métricas. Semana por semana, de 8 semanas (si no dices), 12 semanas o 6 meses ("periodo"): entrenos, tiempo, distancia, carga, pulso, tiempo en cada zona, kilos levantados, series, cuántas sesiones de su plan hizo y cómo terminó (condición, fatiga y forma). También: condición (lo que su cuerpo ya aguanta), fatiga (lo que trae encima) y forma (cómo llega hoy) con su lectura, esta semana contra la pasada, las zonas de pulso de las últimas 4 semanas (fácil, medio, duro)${quien.sinSalud ? '' : ', su recuperación (pulso en reposo, HRV y sueño contra lo normal de ESE atleta)'} y sus últimos entrenos. Salen de sus entrenos con la app, el Apple Watch, Garmin, Strava o archivos. Es una señal para ajustar el entrenamiento. Una semana con cada sesión: ver_semana_de_atleta; un día con todo el detalle: ver_dia_de_atleta; sus pesos y récords: ver_progreso_de_atleta.`,
    inputSchema: {
      atleta: z.string().describe('El atleta: su usuario (@juan), su nombre o su id.'),
      periodo: z.enum(PERIODOS).optional().describe('Cuántas semanas ver. Si no se dice, 8 semanas.'),
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, periodo }: any) => {
    const persona = await buscarPersona(quien, atleta)
    if (!(await tieneAccesoIA(quien, persona.id))) return respuesta(sinAcceso(persona))
    const { programas, estado } = await programasDeAtleta(quien, persona)
    const [h, reloj] = await Promise.all([hechosDe(quien, persona.id, programas, estado), relojDe(quien, persona.id)])
    if (!h.actividades.length && !h.guiadas.length && !reloj.previas.actividades.length) {
      return respuesta({ atleta: nombreDe(persona), hay_datos: false, nota: `${nombreDe(persona)} todavía no tiene entrenos registrados (de su plan, de reloj, de archivos o libres).` })
    }
    const d = derivados(h, reloj)
    const semanas = semanasDichas(quien, h, d, periodo, programas.find((x) => x.profesionalId === miProgramaCon(quien, persona)) ?? programas.find((x) => x.esPrincipal) ?? programas[0] ?? null)
    const forma = formaDicha(d)
    return respuesta({
      atleta: nombreDe(persona),
      hoy: h.hoy,
      hay_datos: true,
      historial: `${d.diasDeHistorial} días, ${h.actividades.length} entrenos con reloj${h.sueltas.length ? ` y ${h.sueltas.length} de la app sin reloj` : ''}`,
      ...(forma ? { forma } : {}),
      esta_semana: { ...semanas[semanas.length - 1], ...(d.semanaEnCurso ? { nota: 'La semana todavía no termina.' } : {}) },
      semana_pasada: semanas[semanas.length - 2],
      contra_la_semana_pasada_a_esta_altura: { carga: variacionTexto(d.cambios.carga), tiempo: variacionTexto(d.cambios.tiempo) },
      esta_semana_contra_la_pasada: contraLaPasada(quien, h),
      dias_de_esta_semana: d.diasDeLaSemana.map((x: any) => ({ dia: x.dia, ...(x.esHoy ? { hoy: true } : {}), entrenos: x.sesiones, carga: x.carga })),
      ultimas_semanas: semanas,
      zonas_de_pulso_4_semanas: zonasDichas(d, h, reloj),
      ...(quien.sinSalud ? {} : { recuperacion: recuperacionDicha(d) }),
      ultimos_entrenos: d.ultimos.map(entrenoCompacto),
      ...(d.conPulso < 3 && d.deLas4 > 0 ? { aviso: 'Pocos entrenos recientes traen pulso: la carga y las zonas valen menos.' } : {}),
    })
  }))

  server.registerTool('ver_semana_de_atleta', {
    title: 'Ver la semana de un atleta',
    description: 'Una semana de un atleta, de lunes a domingo: cada sesión de su plan con su estado (hecha, saltada, sin terminar, por hacer), el día en que la hizo, si la cambió de día, y el total («6 de 8, 1 saltada»); lo que entrenó por su cuenta, y los números de la semana (entrenos, tiempo, distancia, carga, pulso, zonas, kilos, series). Sin fecha, la de hoy; con "fecha", la de ese día, también pasada. Si tiene varios profesionales, la de cada programa, con de quién es. Para abrir un día con cada serie o intervalo: ver_dia_de_atleta con su fecha.',
    inputSchema: {
      atleta: z.string().describe('El atleta: su usuario (@juan), su nombre o su id.'),
      fecha: z.string().optional().describe('Cualquier día de esa semana (AAAA-MM-DD). Si no se da, esta semana.'),
      de: z.string().optional().describe('Solo el programa de un profesional: su nombre, o "coach".'),
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, fecha, de }: any) => {
    const persona = await buscarPersona(quien, atleta)
    if (!(await tieneAccesoIA(quien, persona.id))) return respuesta(sinAcceso(persona))
    const dia = fechaDelAtleta(fecha).texto
    const { programas, elegidos, estado } = await programasDeAtleta(quien, persona, de)
    const lunes = lunesDe(dia)
    const h = await hechosDe(quien, persona.id, programas, estado, { desdeDia: lunes, hastaDia: sumaDias(lunes, 6) })
    return respuesta({ atleta: nombreDe(persona), ...semanaDicha(quien, h, dia, elegidos), ...(programas.length ? {} : { nota: 'Todavía no tiene plan.' }) })
  }))

  server.registerTool('ver_progreso_de_atleta', {
    title: 'Ver el progreso de un atleta',
    description: 'El progreso de un atleta en sus ejercicios con peso, como en la pestaña Progreso: de cada uno, si sube, baja o sigue igual (y hace cuánto), cuánto cambió, su mejor marca y los récords de los últimos 30 días. En 4 semanas, 3 meses (si no dices) o 6 meses, medido por el peso más alto o por el máximo estimado. Con "ejercicio", solo ese y su marca de cada semana.',
    inputSchema: {
      atleta: z.string().describe('El atleta: su usuario (@juan), su nombre o su id.'),
      ejercicio: z.string().optional().describe('Solo este ejercicio, con su marca de cada semana.'),
      periodo: z.enum(PERIODOS_DEL_PROGRESO).optional().describe('De cuánto tiempo. Si no se dice, 3 meses.'),
      medir: z.enum(MEDIDAS_DEL_PROGRESO).optional().describe('Con qué se mide. Si no se dice, el peso más alto.'),
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, ejercicio, periodo, medir }: any) => {
    const persona = await buscarPersona(quien, atleta)
    if (!(await tieneAccesoIA(quien, persona.id))) return respuesta(sinAcceso(persona))
    const { programas, estado } = await programasDeAtleta(quien, persona)
    const dia = hoy()
    const h = await hechosDe(quien, persona.id, programas, estado, { desdeDia: dia, hastaDia: dia })
    const progreso = progresoDicho(quien, h, { ejercicio, periodo, medir })
    if (!progreso) return respuesta({ atleta: nombreDe(persona), hay_datos: false, nota: `${nombreDe(persona)} todavía no tiene series con peso registradas al entrenar con la app.` })
    if (ejercicio && !progreso.ejercicios.length) throw new Aviso(`${nombreDe(persona)} no tiene series con peso de "${ejercicio}" en ese periodo. Sin "ejercicio" salen todos los que sí tienen.`)
    return respuesta({ atleta: nombreDe(persona), hay_datos: true, ...progreso })
  }))

  server.registerTool('ver_entrenos_de_atleta', {
    title: 'Ver los entrenos de un atleta',
    description: 'La lista de entrenos de un atleta (del más nuevo al más viejo) con su deporte, duración, distancia, ritmo o velocidad, pulso, carga y de dónde vino (reloj, archivo, entreno libre, o la app sin reloj). Por defecto los últimos 15; filtra por fechas o por deporte. Los de reloj, archivo o libres traen su "id" para abrirlos con abrir_entreno_de_atleta; los de la app sin reloj se abren con ver_dia_de_atleta y su "fecha".',
    inputSchema: {
      atleta: z.string().describe('El atleta: su usuario (@juan), su nombre o su id.'),
      desde: z.string().optional().describe('Desde este día (AAAA-MM-DD).'),
      hasta: z.string().optional().describe('Hasta este día (AAAA-MM-DD).'),
      deporte: z.string().optional().describe(`Solo este deporte: ${Object.keys(DEPORTES).join(', ')}.`),
      limite: z.coerce.number().optional().describe('Cuántos traer (15 si no se dice; máximo 60).'),
    },
    annotations: SOLO_LEER,
  }, seguro(async ({ atleta, desde, hasta, deporte, limite }: any) => {
    const persona = await buscarPersona(quien, atleta)
    if (!(await tieneAccesoIA(quien, persona.id))) return respuesta(sinAcceso(persona))
    for (const [k, v] of [['desde', desde], ['hasta', hasta]]) {
      if (v !== undefined && !DIA.test(String(v))) throw new Aviso(`"${k}" va como AAAA-MM-DD, por ejemplo 2026-10-01.`)
    }
    let clave: string | null = null
    if (deporte) {
      const t = sinAcentos(deporte)
      clave = Object.keys(DEPORTES).find((k) => sinAcentos(k) === t || sinAcentos(DEPORTES[k as keyof typeof DEPORTES].nombre) === t) ?? null
      if (!clave) throw new Aviso(`"${deporte}" no es un deporte de las métricas. Opciones: ${Object.keys(DEPORTES).join(', ')}.`)
    }
    const tope = Math.min(60, Math.max(1, Math.round(Number(limite) || 15)))
    const { programas, estado } = await programasDeAtleta(quien, persona)
    const h = await hechosDe(quien, persona.id, programas, estado, { desdeDia: desde ?? '2000-01-01', ...(hasta ? { hastaDia: hasta } : {}) })
    const todos = listaDeEntrenos(h, { desde, hasta }).filter((e) => !clave || e.a.deporte === clave)
    return respuesta({
      atleta: nombreDe(persona),
      total_en_el_rango: todos.length,
      entrenos: todos.slice(0, tope).map((e) => (e.a.origen === 'app' ? { ...sinId(entrenoCompacto(e.a)), fecha: e.dia, de: e.de } : { ...entrenoCompacto(e.a), fecha: e.dia, de: e.de })),
      ...(todos.length > tope ? { nota: `Se muestran ${tope} de ${todos.length}: usa "desde" y "hasta" para ver otros.` } : {}),
      ...(todos.length === 0 ? { nota: 'No hay entrenos con ese filtro.' } : {}),
    })
  }))

  server.registerTool('abrir_entreno_de_atleta', {
    title: 'Abrir un entreno de un atleta',
    description: 'UN entreno con todo su detalle (su "id" sale de ver_entrenos_de_atleta): hora, tiempo, distancia, ritmo, pulso, zonas, cada vuelta, kilómetro y lapso, el nado (largos y estilos), las gráficas resumidas, y de dónde sale cada número. Si a esa hora hizo una sesión de su plan, también cada serie, intervalo, ronda y descanso, lo planeado junto a lo hecho, lo que se saltó y su nota.',
    inputSchema: { id: z.string().describe('El id del entreno.') },
    annotations: SOLO_LEER,
  }, seguro(async ({ id }: any) => {
    const { data: a, error } = await quien.db.from('actividades').select('*').eq('id', String(id).trim()).maybeSingle()
    if (error) throw new Error(error.message)
    if (!a) throw new Aviso('No encontré ese entreno (o no es de uno de tus atletas). Míralos con ver_entrenos_de_atleta.')
    const { data: p } = await quien.db.from('profiles').select('full_name, username, coach_id').eq('id', a.atleta_id).maybeSingle()
    if (!(await tieneAccesoIA(quien, a.atleta_id))) return respuesta(sinAcceso((p ?? { username: 'El atleta' }) as any))
    const zonasS: number[] = Array.isArray(a.zonas_s) ? a.zonas_s.map((s: any) => Number(s) || 0) : []
    const { programas, estado } = await programasDeAtleta(quien, { id: a.atleta_id, coach_id: (p as any)?.coach_id ?? null } as any)
    const { completo, de } = await entrenoPorId(quien, a, programas, estado)
    const totalZ = zonasS.reduce((s, v) => s + v, 0)
    const vueltas: any[] = Array.isArray(a.vueltas) ? a.vueltas : []
    return respuesta({
      ...entrenoCompacto(a),
      ...(p ? { atleta: nombreDe(p as any) } : {}),
      fecha: `${fechaCorta(a.inicio, a.desfase_min)} · ${horaTexto(a.inicio, a.desfase_min)}`,
      ...(a.movimiento_s > 0 && a.movimiento_s !== a.duracion_s ? { en_movimiento: duracionTexto(a.movimiento_s) } : {}),
      ...(a.desnivel_pos_m > 0 ? { desnivel_positivo_m: Math.round(a.desnivel_pos_m) } : {}),
      ...(a.fc_min > 0 ? { pulso_min: a.fc_min } : {}),
      ...(a.cadencia_media > 0 ? { cadencia_media: Math.round(a.cadencia_media) } : {}),
      ...(a.potencia_media > 0 ? { potencia_media_w: Math.round(a.potencia_media), ...(a.potencia_max > 0 ? { potencia_max_w: Math.round(a.potencia_max) } : {}) } : {}),
      ...(a.kcal_totales > 0 ? { kcal_totales: Math.round(a.kcal_totales) } : {}),
      ...(totalZ > 0 ? { zonas_de_pulso: zonasS.map((s, i) => ({ zona: NOMBRES_DE_ZONA[i] ?? `Z${i + 1}`, tiempo: duracionTexto(s), por_ciento: Math.round((s / totalZ) * 100) })) } : {}),
      ...(vueltas.length
        ? {
          vueltas: vueltas.slice(0, 60).map((v: any, i: number) => ({
            n: v.n ?? i + 1,
            ...(v.tipo === 'km' ? { tipo: 'kilómetro' } : {}),
            tiempo: relojTexto(v.dur),
            ...(v.dist > 0 ? { distancia: distanciaTexto(v.dist) } : {}),
            ...(v.ritmo > 0 ? { ritmo: `${ritmoTexto(v.ritmo)} /km` } : (v.dist > 0 && v.dur > 0 && DEPORTES[a.deporte as keyof typeof DEPORTES]?.ritmo ? { ritmo: `${ritmoTexto(v.dur / (v.dist / 1000))} /km` } : {})),
            ...(v.fc > 0 ? { pulso: Math.round(v.fc) } : {}),
          })),
        }
        : {}),
      ...(a.sesion ? { de_la_sesion: a.sesion } : {}),
      de,
      entreno_completo: completo,
    })
  }))

  // Se apaga para una IA con `CONECTOR_SIN_SALUD` (`config.ts`).
  if (!quien.sinSalud) {
    server.registerTool('ver_recuperacion_de_atleta', {
      title: 'Ver la recuperación de un atleta día por día',
      description: 'Lo que mide el reloj de un atleta cuando no entrena, para ajustar su entrenamiento: pulso en reposo, variabilidad (HRV), sueño y sus fases, pasos, VO2 máx, peso, oxígeno en sangre y respiraciones, día por día, de los últimos días (14 si no dices; hasta 180). Arriba, un resumen: cómo está contra lo normal de ESE atleta y su promedio de sueño.',
      inputSchema: {
        atleta: z.string().describe('El atleta: su usuario (@juan), su nombre o su id.'),
        dias: z.coerce.number().optional().describe('Cuántos días hacia atrás (14 si no se dice; máximo 180).'),
      },
      annotations: SOLO_LEER,
    }, seguro(async ({ atleta, dias }: any) => {
      const persona = await buscarPersona(quien, atleta)
      if (!(await tieneAccesoIA(quien, persona.id))) return respuesta(sinAcceso(persona))
      const n = Math.min(TOPE_DE_DIAS, Math.max(1, Math.round(Number(dias) || 14)))
      const reloj = await relojDe(quien, persona.id)
      const d = derivados({ hoy: hoy(), actividades: [] } as any, reloj)
      const salud = saludDicha(d, reloj.recuperacion, hoy(), n)
      return respuesta({
        atleta: nombreDe(persona),
        dias_con_datos: salud.dias.length,
        ...(reloj.recuperacion.length ? { resumen: salud.resumen } : {}),
        dias: salud.dias,
        ...(salud.dias.length === 0 ? { nota: 'Sin datos de recuperación en esos días.' } : {}),
      })
    }))
  }
}
