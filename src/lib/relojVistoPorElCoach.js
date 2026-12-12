/* EL RELOJ DE UN ATLETA, COMO LO DICE LA FICHA DE SU COACH (12 dic 2026). Puro o con la base por parámetro: se prueba con `scripts/prueba-reloj-visto-por-el-coach.mjs`.

   POR QUÉ. La ficha decía «No conectado» de Mariane, que entrena con su Apple Watch. La fila de `dispositivos_conectados` (`apple_salud`) solo nace al conectar Apple
   Salud; los entrenos de NUESTRA app del reloj llegan por otro camino (`metricas.llego_del_reloj`) y no la necesitan. Ahora mandan los datos: si hay entrenos del reloj,
   está conectado, aunque no haya fila o no se haya podido leer. «No conectado» solo cuando se leyeron las dos cosas y no hay ninguna. */

/** Lo que el coach puede decir del reloj de su atleta, con la fila `apple_salud`: `'reloj'` (se vio un Apple Watch emparejado), `'salud'` (conectó Salud) o `null`. */
export const queConecto = (conexion) => (!conexion ? null : conexion.reloj?.emparejado === true ? 'reloj' : 'salud');

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaDe = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
/** «hoy», «ayer» o «el 26 de oct», en la hora de quien mira. */
export function diaDicho(iso, ahora = new Date()) {
  const d = new Date(iso);
  if (diaDe(d) === diaDe(ahora)) return 'hoy';
  const ayer = new Date(ahora); ayer.setDate(ayer.getDate() - 1);
  if (diaDe(d) === diaDe(ayer)) return 'ayer';
  return `el ${d.getDate()} de ${MESES[d.getMonth()]}`;
}
/** «hoy, 9:41 a. m.», «ayer, 7:40 a. m.» o «26 oct, 7:40 a. m.». */
export function cuandoDicho(iso, ahora = new Date()) {
  const d = new Date(iso);
  const hora = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit' });
  const dia = diaDicho(iso, ahora);
  return `${dia.startsWith('el ') ? `${d.getDate()} ${MESES[d.getMonth()]}` : dia}, ${hora}`;
}

/** Antes de leer, o si no se pudo: no se dice nada. */
export const SIN_LEER = { estado: null, tipo: null, conexion: null, ultimo: null, pidioHoy: false };

const sinCaerse = (consulta) => Promise.resolve(consulta).then((r) => r, (error) => ({ data: null, count: null, error }));

/**
 * Lee la conexión, el último entreno del reloj (sin importar cuándo conectó) y si hoy ya se le pidió. `db`: el cliente de Supabase.
 * `estado`: 'conectado' · 'no' (se leyó todo y no hay nada) · `null` (algo no se pudo leer y no se sabe). `tipo`: 'reloj' o 'salud' (cómo se llama la fila).
 */
export async function leeRelojDelAtleta(db, atletaId, profesionalId) {
  const [fila, entreno, pidio] = await Promise.all([
    sinCaerse(db.from('dispositivos_conectados').select('conectado_en,ultima_sincronizacion,reloj').eq('user_id', atletaId).eq('proveedor', 'apple_salud').maybeSingle()),
    sinCaerse(db.from('actividades').select('inicio,metricas->>pulso_de').eq('atleta_id', atletaId).or('origen.eq.healthkit,metricas->>pulso_de.eq.apple_watch')
      .order('inicio', { ascending: false }).limit(1)),
    profesionalId
      ? sinCaerse(db.from('mensajes').select('id', { count: 'exact', head: true }).eq('atleta_id', atletaId).eq('profesional_id', profesionalId).eq('tipo', 'reloj')
        .gt('creado_en', new Date(Date.now() - 20 * 3600000).toISOString()))
      : { count: 0 },
  ]);
  const conexion = fila.error ? null : fila.data ?? null;
  const ultimo = entreno.error ? null : entreno.data?.[0] ?? null;
  const estado = conexion || ultimo ? 'conectado' : fila.error || entreno.error ? null : 'no';
  return {
    estado, conexion, ultimo: ultimo?.inicio ?? null, sinEntrenos: !entreno.error && !ultimo, pidioHoy: (pidio.count ?? 0) > 0,
    // Con su fila, la regla de siempre. Sin ella, lo dice el entreno: si el pulso lo midió el reloj, «Apple Watch».
    tipo: conexion ? queConecto(conexion) : ultimo ? (ultimo.pulso_de === 'apple_watch' ? 'reloj' : 'salud') : null,
  };
}

/**
 * La fila «Apple Watch» de la ficha: `{ texto, detalle, pide }`, o `null` si no se sabe. `pide`: tocarla le manda el mensaje para conectar; solo si de verdad no está
 * conectado, hoy no se le ha pedido y quien mira puede (`puedePedir`).
 */
export function filaDelReloj({ estado, tipo, ultimo, sinEntrenos, pidioHoy }, { puedePedir = false, ahora = new Date() } = {}) {
  if (estado === 'conectado') {
    const detalle = ultimo ? `Conectado · último entreno ${diaDicho(ultimo, ahora)}` : sinEntrenos ? 'Conectado · esperando su primer entreno' : 'Conectado';
    return { texto: tipo === 'reloj' ? 'Apple Watch' : 'Apple Salud', detalle, pide: false };
  }
  if (estado !== 'no') return null;
  if (pidioHoy) return { texto: 'Apple Watch', detalle: 'No conectado · Ya se lo pediste hoy', pide: false };
  return { texto: 'Apple Watch', detalle: puedePedir ? 'No conectado · tócalo para pedirle que lo conecte' : 'No conectado', pide: puedePedir };
}
