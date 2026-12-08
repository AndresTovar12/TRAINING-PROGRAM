import { useEffect, useMemo, useRef, useState } from 'react';
import { renderSVG } from 'uqr';
import fotoBosu from '@/assets/landing/bosu.webp';
import fotoAgilidad from '@/assets/landing/agilidad.webp';
import fotoFuerza from '@/assets/landing/fuerza.webp';
import { DENTRO } from '@/lib/capas';
import { URL_APP_STORE, INSIGNIA_APP_STORE } from '@/lib/appStore';

/**
 * LA PRESENTACIÓN (7 dic 2026; reemplaza la de sep 2026). Copia del diseño aprobado «Presentación en computadora» / «… en teléfono»
 * (artifact L6rVuMpqipjXridHupJufV, `project/Main.dc.html`): mismos textos, colores, tamaños, movimiento y orden. De sus opciones quedaron
 * la portada «Jugada», los formatos «Semanas» y la IA «Las dos juntas»; las demás no se traen.
 *
 * META: el coach trabaja en la computadora y el atleta entrena en la app del iPhone. Cada versión manda a cada quien a su lugar:
 *   · COMPUTADORA (ancho de 700 px o más): «Crear cuenta» (arriba fijo, en la portada y en el cierre) e «Iniciar sesión» / «Ya tengo cuenta» abren
 *     la puerta. En el cierre, la tarjeta «¿Eres atleta?» con el QR al App Store.
 *   · TELÉFONO: el botón oficial de Apple «Descárgalo en el App Store» y, arriba, solo «Iniciar sesión». «¿Eres coach? …» abajo.
 *
 * CÓMO SE MUEVE. En la compu, la portada y las secciones van en una pista de lado (520 pantallas de ancho) que corre con el scroll; la IA se queda
 * quieta 1.6 pantallas mientras pasa su conversación, y luego baja el cierre azul. En el teléfono la página baja normal y cada sección se queda fija
 * mientras pasa lo suyo. La portada corre sola al abrir (3.3 s): una línea de entrenador cruza la página y cae en el botón principal, que se hunde.
 * Solo se anima `transform` y `opacity`. Con «reducir movimiento» todo aparece ya puesto, sin la línea.
 *
 * Fotos: las de `src/assets/landing` (BOSU, agilidad y remo). Los logos de Claude y ChatGPT son los de @lobehub/icons (claude-color y openai), sin
 * cambiarlos: son de sus dueños y solo dicen que la app se conecta con ellos. El QR se hace aquí con `uqr`, como `MostrarQR`: ningún servicio externo.
 */

const AZUL = '#1E40E0';
const TINTA = '#111318';
const GRIS = '#5B616E';
const MARCA = "'Bricolage Grotesque', Inter, sans-serif";
const LETRA = 'Inter, system-ui, sans-serif';
const DURA_PORTADA = 3.3; // segundos que corre la portada al abrir

const PATH_CLAUDE = 'M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z';
const PATH_OPENAI = 'M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z';

function LogoClaude({ size }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}><path d={PATH_CLAUDE} fill="#D97757" /></svg>;
}
function LogoOpenAI({ size, color = TINTA }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}><path d={PATH_OPENAI} fill={color} fillRule="evenodd" /></svg>;
}

// ---------- Cuentas del movimiento (las mismas del diseño) ----------
const cl = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const eo = (t) => 1 - Math.pow(1 - t, 4);
const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (v, a, d) => cl((v - a) / d);
const n2 = (x) => Math.round(x * 100) / 100;
// Curva cubic-bezier como en CSS.
const bz = (x1, y1, x2, y2) => (x) => {
  if (x <= 0) return 0; if (x >= 1) return 1;
  let u = x;
  for (let i = 0; i < 8; i++) {
    const cx = 3 * x1 * u * (1 - u) * (1 - u) + 3 * x2 * u * u * (1 - u) + u * u * u - x;
    const d = 3 * x1 * (1 - u) * (1 - 3 * u) + 3 * x2 * u * (2 - 3 * u) + 3 * u * u;
    if (Math.abs(d) < 1e-6) break;
    u = Math.max(0, Math.min(1, u - cx / d));
  }
  return 3 * y1 * u * (1 - u) * (1 - u) + 3 * y2 * u * u * (1 - u) + u * u * u;
};
const salida = bz(0.23, 1, 0.32, 1);
const entra = (v, a, d, px) => { const k = salida(seg(v, a, d)); return ['translateY(' + n2((1 - k) * px) + 'px)', n2(k)]; };

const FR = [
  { disciplina: 'Fuerza', ejercicio: 'Sentadilla', medida: '4 × 8 · 60 kg', fondo: AZUL, r: 0.0 },
  { disciplina: 'Deporte', ejercicio: 'Series en pista', medida: '6 × 800 m', fondo: '#00785A', r: 0.12 },
  { disciplina: 'Yoga', ejercicio: 'Saludo al sol', medida: '3 × 45 s', fondo: '#6A4DE8', r: 0.19 },
  { disciplina: 'Rehabilitación', ejercicio: 'Isométrico de rodilla', medida: '5 × 30 s', fondo: '#A65A00', r: 0.31 },
];
const KG = ['60 kg', '63 kg', '67 kg', '70 kg'];
const FASES = ['Base', 'Fuerza', 'Potencia'];
const BASE = [
  { nombre: 'Una rutina que se repite', detalle: 'Lunes, miércoles y viernes, cada semana igual', alto: '56%', altoTel: '200px', fondo: '#EEF1FE', tinta: '#1733B8' },
  { nombre: 'Varias semanas que avanzan', detalle: 'La carga sube semana a semana', alto: '76%', altoTel: '320px', fondo: AZUL, tinta: '#FFFFFF' },
  { nombre: 'Programa por fases', detalle: 'Meses divididos en bloques con objetivo propio', alto: '96%', altoTel: '380px', fondo: TINTA, tinta: '#FFFFFF' },
];
const ATL = [
  { nombre: 'Ana', inicial: 'A', avatarFondo: '#E6F6F0', avatarTinta: '#00785A', hechas: 4, llena: '#00A372', estado: 'Al día', chipFondo: '#E6F6F0', chipTinta: '#00785A' },
  { nombre: 'Juan', inicial: 'J', avatarFondo: '#FFF1DE', avatarTinta: '#A65A00', hechas: 2, llena: '#E07B00', estado: 'Dolor de rodilla', chipFondo: '#FFF1DE', chipTinta: '#A65A00' },
];
const PREG = '¿Cómo van mis atletas esta semana?';
const CORTA = 'Ana hizo 4 de 4 sesiones. Juan va 2 de 4 y anotó dolor de rodilla.';
const corta = (texto, k) => { const n = Math.round(k * texto.length); return [texto.slice(0, n), texto.slice(n)]; };

/** Todo lo que se mueve, a partir del scroll (`top`), el tamaño (`vw`, `vh`) y los segundos desde que abrió (`t`). */
function calcula({ top, vw, vh, t, quieto, cta }) {
  const esTel = vw < 700;
  // Teléfono: dónde empieza cada sección, en px (debe cuadrar con el marcado).
  const TEL = { disciplinas: vh, grabar: 3 * vh, formatos: 4.6 * vh };
  TEL.ia = TEL.formatos + 1302; // 72 + 230 + 200 + 14 + 320 + 14 + 380 + 72
  const W = vw, H = vh;

  // ---------- Portada «Jugada» ----------
  const ent = { conJugada: !quieto };
  const c = cta || (esTel ? { x: W * 0.5, y: H - 80 } : { x: W * 0.716, y: H * 0.81 });
  const P0 = esTel ? [0.14 * W, 0.16 * H] : [0.12 * W, 0.26 * H];
  const pts = (lista) => lista.map((p) => p.map(n2).join(' ')).join(', ');
  let E, C2;
  if (esTel) {
    // En teléfono el texto ocupa todo el ancho: la línea baja por el margen derecho, sin pasar sobre las letras, y entra al botón por arriba a la derecha.
    const orilla = 0.94 * W;
    E = [0.88 * W, c.y - 14];
    C2 = [0.92 * W, c.y - 55];
    ent.ruta = 'M' + P0.map(n2).join(' ') + ' C' + pts([[0.4 * W, 0.06 * H], [orilla, 0.16 * H], [orilla, 0.45 * H]]) + ' C' + pts([[orilla, c.y - 130], C2, E]);
  } else {
    E = [c.x, c.y - 14];
    C2 = [E[0] + 0.12 * W, E[1] - 0.45 * H];
    ent.ruta = 'M' + P0.map(n2).join(' ') + ' C' + pts([[P0[0] + 0.3 * W, P0[1] - 0.2 * H], C2, E]);
  }
  const dx = E[0] - C2[0], dy = E[1] - C2[1], L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, qx = -uy, qy = ux;
  const ala = (s) => [E[0] - ux * 13 + qx * 8 * s, E[1] - uy * 13 + qy * 8 * s].map(n2).join(' ');
  ent.punta = 'M' + ala(1) + ' L' + E.map(n2).join(' ') + ' L' + ala(-1);
  ent.anilloX = n2(P0[0]); ent.anilloY = n2(P0[1]);
  const borra = bz(0.77, 0, 0.175, 1)(seg(t, 2.6, 0.5));
  // Ya borrada del todo, la línea no se dibuja (su punta redonda dejaba un punto azul).
  if (borra >= 1) ent.conJugada = false;
  const ka = salida(seg(t, 0.1, 0.2));
  ent.anilloOp = n2(ka * (1 - borra));
  ent.anilloR = n2(7 * lerp(0.9, 1, ka));
  ent.trazo = n2(t < 2.6 ? 1 - bz(0.65, 0, 0.35, 1)(seg(t, 0.18, 0.85)) : -borra);
  ent.puntaOp = n2(salida(seg(t, 0.98, 0.12)) * (1 - borra));
  const aprieta = seg(t, 1.03, 0.1), suelta = salida(seg(t, 1.13, 0.22));
  ent.boton = 'scale(' + n2(t < 1.13 ? lerp(1, 0.97, aprieta) : lerp(0.97, 1, suelta)) + ')';
  [ent.titulo, ent.tituloOp] = entra(t, 0.15, 0.45, 6);
  [ent.sub, ent.subOp] = entra(t, 0.22, 0.45, 6);
  [ent.cta, ent.ctaOp] = entra(t, 0.28, 0.45, 6);

  // ---------- Pista de lado (compu): mide 520vw y corre 420vw; al final se queda quieta 1.6 pantallas para la IA ----------
  const corre = 4.2 * vw;
  const recorrido = 5.8 * vw;
  const xv = Math.min(top, corre);
  const avance = Math.min(top, recorrido) / vw;
  const marca = 'translateX(' + n2(xv * 0.35) + 'px)';
  const marca2 = 'translateX(' + n2(xv * 0.18) + 'px)';

  const franjas = FR.map((f) => {
    const k = ease(cl((avance - 0.4 - f.r) / 0.5));
    const pd = cl((top - TEL.disciplinas) / vh);
    const kt = salida(cl((pd - 0.05 - f.r) / 0.35));
    return { ...f, mueve: 'translateY(' + n2(lerp(110, 0, k)) + '%)', mueveTel: 'translateX(' + n2((1 - kt) * 100) + '%)' };
  });

  const p3 = avance - 2.2;
  const fotoGrande = 'translateX(' + n2(p3 * -40) + 'px)';
  const fotoChica1 = 'translateX(' + n2(p3 * 120) + 'px) translateY(' + n2(p3 * 30) + 'px)';
  const fotoChica2 = 'translateX(' + n2(p3 * 70) + 'px)';
  const tk = ease(cl((avance - 1.75) / 0.35));
  const tarjeta = 'translateY(' + n2(lerp(30, 0, tk)) + 'px)';
  const pg = (top - TEL.grabar) / vh;
  const segundos = esTel ? Math.floor(cl(pg / 0.6) * 14) : Math.floor(cl((avance - 1.6) / 1.2) * 14);
  const kTarjeta = salida(cl((pg - 0.05) / 0.3));
  const tel = {
    foto: 'scale(' + n2(lerp(1.08, 1, salida(cl((pg + 0.6) / 1.0)))) + ')',
    tarjeta: 'translateY(' + n2((1 - kTarjeta) * 30) + 'px)',
    tarjetaOp: n2(kTarjeta),
  };

  // ---------- Formatos «Semanas»: la altura es tiempo; cada bloque es una pila de semanas ----------
  const p = avance - 2.3; // 0 cuando el panel asoma por la derecha; 1 cuando está completo
  const q = (a, b) => cl((p - a) / (b - a));
  // En teléfono cada bloque arranca cuando entra a la pantalla (van uno debajo del otro).
  const entraTel = (i) => cl((vh * 0.92 - (TEL.formatos + 302 + [0, 214, 548][i] - top)) / (vh * 0.5));
  const k1 = salida(esTel ? entraTel(0) : q(0.42, 0.72));
  const k2 = esTel ? entraTel(1) : q(0.62, 0.92), k3 = esTel ? entraTel(2) : q(0.82, 1.12);
  const VEN = [[0, 0.3], [0.22, 0.47], [0.42, 0.63], [0.6, 0.78]];
  const losa = (k, j) => { const e = salida(cl((k - VEN[j][0]) / (VEN[j][1] - VEN[j][0]))); return ['translateY(' + n2((1 - e) * -24) + 'px)', n2(e)]; };
  const bloques = [
    { ...BASE[0], fantasmas: [1, 2, 3].map((g) => ({ mueve: 'translateY(' + n2(-6 * g * k1) + 'px)', op: n2([0.5, 0.3, 0.15][g - 1] * k1) })) },
    { ...BASE[1], pilas: [0, 1, 2, 3].map((j) => { const [mueve, op] = losa(k2, j); return { texto: 'Semana ' + (j + 1), sub: KG[j], alto: '40px', fondo: 'rgba(255,255,255,0.12)', carga: 'rgba(255,255,255,0.22)', cargaAncho: 'scaleX(' + [0.55, 0.7, 0.85, 1][j] + ')', mueve, op }; }) },
    { ...BASE[2], pilas: [0, 1, 2].map((j) => { const [mueve, op] = losa(k3, j); return { texto: FASES[j], sub: ['6 semanas', '4 semanas', '3 semanas'][j], alto: ['108px', '72px', '54px'][j], fondo: ['rgba(255,255,255,0.08)', 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0.2)'][j], carga: 'transparent', cargaAncho: 'none', mueve, op }; }) },
  ];

  // ---------- IA «Las dos juntas»: Claude contesta con los datos y propone el cambio; Aplicar lo pone en el plan ----------
  // En teléfono la conversación avanza mientras la sección de IA está fija (2 pantallas).
  const a = esTel ? 3.86 + cl((top - TEL.ia) / vh / 2.0) * (5.7 - 3.86) : avance;
  const ia = {};
  const kCampo = seg(a, 3.9, 0.25);
  const enviada = a >= 4.18;
  ia.campo = enviada ? 'Escribe tu pregunta' : PREG.slice(0, Math.round(kCampo * PREG.length));
  ia.campoTinta = enviada ? '#8A909C' : TINTA;
  ia.caretCampo = !enviada && a > 3.86 ? 1 : 0;
  ia.enviarFondo = !enviada && kCampo >= 1 ? AZUL : '#C9CDD6';
  ia.enviarEscala = a > 4.14 && a < 4.19 ? 'scale(0.9)' : 'none';
  const kb = eo(seg(a, 4.18, 0.1));
  ia.burbuja = 'translateY(' + n2((1 - kb) * 10) + 'px) scale(' + n2(lerp(0.96, 1, kb)) + ')';
  ia.burbujaOp = n2(kb);
  ia.respuestaOp = n2(eo(seg(a, 4.28, 0.08)));
  ia.cargando = a < 4.48;
  const kT = seg(a, 4.5, 0.2);
  [ia.textoVis, ia.textoResto] = corta(CORTA, kT);
  ia.caretTexto = kT > 0 && kT < 1 ? 1 : 0;
  ia.datosOp = n2(eo(seg(a, 4.7, 0.08)));
  ia.atletas = ATL.map((pa, i) => {
    const k = eo(seg(a, 4.72 + i * 0.1, 0.1));
    return {
      ...pa,
      mueve: 'translateY(' + n2((1 - k) * 8) + 'px)', op: n2(k),
      chipOp: n2(eo(seg(a, 4.86 + i * 0.1, 0.08))),
      puntos: [0, 1, 2, 3].map((j) => {
        const hecha = j < pa.hechas;
        const kp = eo(seg(a, 4.76 + i * 0.1 + j * 0.025, 0.06));
        return { color: hecha && kp > 0 ? pa.llena : '#E4E7EC', escala: hecha ? 'scale(' + n2(lerp(0.6, 1, kp)) + ')' : 'none' };
      }),
    };
  });
  const kac = eo(seg(a, 5.0, 0.12));
  ia.accion = 'translateY(' + n2((1 - kac) * 12) + 'px)';
  ia.accionOp = n2(kac);
  ia.aplicarEscala = a > 5.2 && a < 5.27 ? 'scale(0.95)' : 'none';
  const kAp = eo(seg(a, 5.27, 0.06));
  ia.botonesOp = n2(1 - kAp);
  ia.aplicadoOp = n2(kAp);
  const giro = eio(seg(a, 5.3, 0.25));
  ia.filaVieja = 'rotateX(' + n2(Math.min(giro * 2, 1) * 90) + 'deg)';
  ia.filaViejaOp = giro < 0.5 ? 1 : 0;
  ia.filaNueva = 'rotateX(' + n2(-(1 - Math.max(giro * 2 - 1, 0)) * 90) + 'deg)';
  ia.filaNuevaOp = giro >= 0.5 ? 1 : 0;
  ia.deshacerOp = n2(eo(seg(a, 5.55, 0.12)));

  return {
    esTel, ent, ia, bloques, tel, franjas, marca, marca2, fotoGrande, fotoChica1, fotoChica2, tarjeta,
    altoTablero: Math.round(vh + recorrido) + 'px',
    pista: 'translateX(' + n2(-xv) + 'px)',
    tiempo: '00:' + String(segundos).padStart(2, '0'),
    barra: 'scaleX(' + n2(cl(top / recorrido)) + ')',
    barraOp: n2(1 - cl((top - recorrido) / (vh * 0.3))),
  };
}

const CSS = `
.cb-scroll{scrollbar-width:none}
.cb-scroll::-webkit-scrollbar{display:none}
.cb-btn{transition:transform .16s ease-out}
.cb-btn:active{transform:scale(.97)}
.cb-dot{animation:cbParpadeo 1s steps(2) infinite}
@keyframes cbParpadeo{50%{opacity:.2}}
.cb-caret{animation:cbCursor 1s steps(2) infinite}
@keyframes cbCursor{50%{transform:scaleY(0)}}
.cb-gira{animation:cbGira .7s linear infinite}
@keyframes cbGira{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.cb-dot,.cb-caret{animation:none}}
.cb-qr svg{display:block;width:100%;height:100%}
`;

const h2Compu = { margin: 0, fontFamily: MARCA, fontWeight: 800, fontSize: 'clamp(44px, 4.6vw, 76px)', lineHeight: 0.95, letterSpacing: '-0.035em' };
const h2Tel = { margin: 0, fontFamily: MARCA, fontWeight: 800, fontSize: 40, lineHeight: 0.95, letterSpacing: '-0.035em' };
const pCompu = { margin: '20px 0 0', fontSize: 16, lineHeight: 1.55, fontWeight: 500, color: GRIS };
const pTel = { margin: '12px 0 0', fontSize: 15, lineHeight: 1.5, fontWeight: 500, color: GRIS };
const fotoAlt = 'Entrenador guiando a un atleta en equilibrio sobre un BOSU mientras un celular graba el ejercicio';

/** La línea del entrenador que cruza la portada y cae en el botón principal. */
function Jugada({ ent }) {
  if (!ent.conJugada) return null;
  return (
    <svg aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', zIndex: DENTRO.medio, pointerEvents: 'none' }}>
      <circle cx={ent.anilloX} cy={ent.anilloY} r={ent.anilloR} fill="#FFFFFF" stroke={AZUL} strokeWidth="2.5" style={{ opacity: ent.anilloOp }} />
      <path d={ent.ruta} pathLength="1" fill="none" stroke={AZUL} strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 1" strokeDashoffset={ent.trazo} />
      <path d={ent.punta} fill="none" stroke={AZUL} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: ent.puntaOp }} />
    </svg>
  );
}

/** La tarjeta del ejercicio recién grabado. */
function EjercicioNuevo({ tiempo, foto = 44, radio = 11 }) {
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: foto === 44 ? '2px 4px 10px' : '0 2px 8px', fontSize: 13, fontWeight: 700 }}><span className="cb-dot" style={{ width: 9, height: 9, borderRadius: '50%', background: '#E5302A' }} />{tiempo}</div>
      <div style={{ display: 'flex', alignItems: 'center', gap: foto === 44 ? 11 : 10, padding: foto === 44 ? '9px 4px' : '8px 0 0', borderTop: '1px solid #ECEEF2' }}>
        <img src={fotoBosu} alt="" style={{ width: foto, height: foto, borderRadius: radio, objectFit: 'cover', objectPosition: '64% 42%', flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 13.5, fontWeight: 700, lineHeight: 1.3 }}>Equilibrio en BOSU a una pierna</div><div style={{ marginTop: 2, fontSize: 12, fontWeight: 600, color: GRIS }}>Rehabilitación, BOSU</div></div>
        <span style={{ flexShrink: 0, padding: '4px 8px', borderRadius: 999, background: '#EEF1FE', color: AZUL, fontSize: 11, fontWeight: 800 }}>Nuevo</span>
      </div>
    </>
  );
}

/** Un bloque de formato (rutina, semanas, fases). */
function Bloque({ k, alto, padding, radio }) {
  return (
    <div style={{ flex: alto.endsWith('%') ? 1 : undefined, minWidth: 0, height: alto, borderRadius: radio, boxSizing: 'border-box', padding, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14, overflow: 'hidden', background: k.fondo, color: k.tinta }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
        {k.fantasmas && (
          <div style={{ position: 'relative', height: 46, marginTop: 18 }}>
            {k.fantasmas.map((g, i) => <span key={i} style={{ position: 'absolute', inset: 0, borderRadius: 12, background: '#FFFFFF', transform: g.mueve, opacity: g.op }} />)}
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', padding: '0 12px', borderRadius: 12, background: '#FFFFFF', boxShadow: '0 2px 8px rgba(23,51,184,0.08)', fontSize: 13.5, fontWeight: 800 }}>Semana tipo</div>
          </div>
        )}
        {k.pilas && (
          <div style={{ display: 'flex', flexDirection: 'column-reverse', gap: 6 }}>
            {k.pilas.map((s) => (
              <div key={s.texto} style={{ position: 'relative', height: s.alto, borderRadius: 12, overflow: 'hidden', background: s.fondo, transform: s.mueve, opacity: s.op }}>
                <span style={{ position: 'absolute', inset: 0, background: s.carga, transformOrigin: 'left', transform: s.cargaAncho }} />
                <div style={{ position: 'relative', height: '100%', boxSizing: 'border-box', padding: '0 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: 13 }}><span style={{ fontWeight: 800 }}>{s.texto}</span><span style={{ fontWeight: 700, opacity: 0.85, fontVariantNumeric: 'tabular-nums' }}>{s.sub}</span></div>
              </div>
            ))}
          </div>
        )}
      </div>
      <div>
        <div style={{ minHeight: 18, marginBottom: 8, fontSize: 13, fontWeight: 800 }}>{' '}</div>
        <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: 'clamp(22px, 2vw, 32px)', lineHeight: 1, letterSpacing: '-0.025em' }}>{k.nombre}</div>
        <div style={{ marginTop: 8, fontSize: 14, lineHeight: 1.45, fontWeight: 600, opacity: 0.8 }}>{k.detalle}</div>
      </div>
    </div>
  );
}

const pastillaIA = { display: 'inline-flex', alignItems: 'center', gap: 8, padding: '0 16px 0 12px', borderRadius: 999, background: '#FFFFFF', fontWeight: 800, boxShadow: '0 2px 10px rgba(58,42,6,0.08)' };

/** El chat con la IA: la pregunta, la respuesta con los datos y la tarjeta del cambio. Igual en compu y teléfono. */
function Chat({ ia, estilo }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', borderRadius: 24, background: '#FFFFFF', overflow: 'hidden', boxShadow: '0 30px 80px rgba(58,42,6,0.28), 0 0 0 1px rgba(58,42,6,0.06)', ...estilo }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '12px 14px', borderBottom: '1px solid #ECEEF2' }}>
        <div style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 12, background: '#F4F5F8' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 30, padding: '0 11px', borderRadius: 9, fontSize: 13, fontWeight: 800, background: '#FFFFFF', boxShadow: '0 1px 4px rgba(17,19,24,0.12)', color: TINTA }}><LogoClaude size={16} />Claude</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 30, padding: '0 11px', borderRadius: 9, fontSize: 13, fontWeight: 800, background: 'transparent', boxShadow: 'none', color: '#8A909C' }}><LogoOpenAI size={16} color="currentColor" />ChatGPT</span>
        </div>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 28, padding: '0 10px', borderRadius: 999, background: '#E6F6F0', color: '#00785A', fontSize: 12, fontWeight: 800 }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: '#00A372' }} />Training Lab</span>
      </div>

      <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ alignSelf: 'flex-end', maxWidth: '82%', padding: '10px 14px', borderRadius: '18px 18px 6px 18px', background: '#F1F2F5', fontSize: 14.5, lineHeight: 1.4, fontWeight: 600, transformOrigin: 'right bottom', transform: ia.burbuja, opacity: ia.burbujaOp }}>{PREG}</div>

        <div style={{ display: 'flex', gap: 10, opacity: ia.respuestaOp }}>
          <span style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#F4F5F8' }}><LogoClaude size={16} /></span>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 28, padding: '0 10px', borderRadius: 9, background: '#F4F5F8', boxShadow: 'inset 0 0 0 1px #ECEEF2', fontSize: 12.5, fontWeight: 700, color: GRIS }}>
              {ia.cargando
                ? <span className="cb-gira" style={{ width: 11, height: 11, boxSizing: 'border-box', borderRadius: '50%', border: '2px solid #C9CDD6', borderTopColor: AZUL }} />
                : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#00A372" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>}
              Usó Training Lab
            </span>
            <div style={{ fontSize: 14.5, lineHeight: 1.5, fontWeight: 500 }}>{ia.textoVis}<span className="cb-caret" style={{ display: 'inline-block', width: 2, height: '1.05em', marginLeft: 1, verticalAlign: '-0.15em', background: TINTA, opacity: ia.caretTexto }} /><span style={{ opacity: 0 }}>{ia.textoResto}</span></div>

            <div style={{ alignSelf: 'stretch', borderRadius: 14, boxShadow: 'inset 0 0 0 1px #ECEEF2', overflow: 'hidden', opacity: ia.datosOp }}>
              <div style={{ padding: '9px 12px', fontSize: 12, fontWeight: 700, color: GRIS, background: '#FAFAFB' }}>Esta semana</div>
              {ia.atletas.map((pa) => (
                <div key={pa.nombre} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderTop: '1px solid #ECEEF2', transform: pa.mueve, opacity: pa.op }}>
                  <span style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: pa.avatarFondo, color: pa.avatarTinta, fontSize: 12, fontWeight: 800 }}>{pa.inicial}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 700 }}>{pa.nombre}</span>
                  <span style={{ display: 'inline-flex', gap: 4 }}>{pa.puntos.map((d, j) => <span key={j} style={{ width: 9, height: 9, borderRadius: '50%', background: d.color, transform: d.escala }} />)}</span>
                  <span style={{ flexShrink: 0, minWidth: 0, padding: '3px 8px', borderRadius: 999, background: pa.chipFondo, color: pa.chipTinta, fontSize: 11.5, fontWeight: 800, opacity: pa.chipOp }}>{pa.estado}</span>
                </div>
              ))}
            </div>

            <div style={{ alignSelf: 'stretch', borderRadius: 14, boxShadow: 'inset 0 0 0 1px #ECEEF2', overflow: 'hidden', transform: ia.accion, opacity: ia.accionOp }}>
              <div style={{ padding: '9px 12px', fontSize: 12, fontWeight: 700, color: GRIS, background: '#FAFAFB' }}>Cambio en el plan de Juan</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderTop: '1px solid #ECEEF2', fontSize: 13.5, color: '#8A909C' }}><span style={{ width: 14, fontWeight: 800, color: '#B42318' }}>−</span><span style={{ flex: 1, fontWeight: 600, textDecoration: 'line-through' }}>Sentadilla</span><span style={{ fontWeight: 700, textDecoration: 'line-through' }}>4 × 8 · 60 kg</span></div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px', borderTop: '1px solid #ECEEF2', background: '#F5F7FF', fontSize: 13.5, color: '#1733B8' }}><span style={{ width: 14, fontWeight: 800 }}>+</span><span style={{ flex: 1, fontWeight: 800 }}>Sentadilla isométrica</span><span style={{ fontWeight: 800 }}>4 × 30 s</span></div>
              <div style={{ position: 'relative', height: 54, borderTop: '1px solid #ECEEF2' }}>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', gap: 8, padding: '0 12px', opacity: ia.botonesOp }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '0 16px', borderRadius: 999, background: AZUL, color: '#FFFFFF', fontSize: 13.5, fontWeight: 800, transform: ia.aplicarEscala, transition: 'transform .16s ease-out' }}>Aplicar</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '0 14px', borderRadius: 999, boxShadow: 'inset 0 0 0 1.5px #ECEEF2', color: GRIS, fontSize: 13.5, fontWeight: 700 }}>Ahora no</span>
                </div>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 12px', opacity: ia.aplicadoOp }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 800, color: '#00785A' }}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>Aplicado</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 800, color: AZUL }}><IconoDeshacer />Deshacer</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px 12px', borderTop: '1px solid #ECEEF2' }}>
        <div style={{ flex: 1, minWidth: 0, minHeight: 42, boxSizing: 'border-box', padding: '0 14px', borderRadius: 999, background: '#F4F5F8', display: 'flex', alignItems: 'center', fontSize: 14, fontWeight: 500, color: ia.campoTinta, whiteSpace: 'nowrap', overflow: 'hidden' }}>{ia.campo}<span className="cb-caret" style={{ display: 'inline-block', width: 2, height: '1.1em', marginLeft: 1, background: AZUL, opacity: ia.caretCampo }} /></div>
        <span style={{ width: 38, height: 38, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: ia.enviarFondo, transform: ia.enviarEscala, transition: 'transform .16s ease-out' }}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5" /><path d="m5 12 7-7 7 7" /></svg></span>
      </div>
    </div>
  );
}

function IconoDeshacer() {
  return <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 7v6h6" /><path d="M21 17a9 9 0 0 0-15-6.7L3 13" /></svg>;
}

/** El botón oficial de Apple, tal cual (no se le cambia nada). */
function BotonAppStore({ alto = 52, ...resto }) {
  return (
    <a href={URL_APP_STORE} target="_blank" rel="noreferrer" aria-label="Descárgalo en el App Store" {...resto}>
      <img src={INSIGNIA_APP_STORE} alt="Descárgalo en el App Store" style={{ height: alto, display: 'block' }} />
    </a>
  );
}

const botonPrincipal = { border: 'none', borderRadius: 999, background: AZUL, color: '#FFFFFF', fontFamily: LETRA, fontWeight: 800, cursor: 'pointer' };
const botonBorde = { minHeight: 52, border: '1.5px solid rgba(255,255,255,0.55)', borderRadius: 999, background: 'transparent', color: '#FFFFFF', fontFamily: LETRA, fontSize: 16, fontWeight: 700, cursor: 'pointer' };

export default function LandingPage({ onRegistrarse, onEntrar }) {
  const caja = useRef(null);
  const raiz = useRef(null);
  const [quieto] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  // Lo que mueve todo: el scroll, el tamaño, los segundos desde que abrió y dónde quedó el botón principal.
  const [m, setM] = useState(() => ({ top: 0, vw: window.innerWidth || 1280, vh: window.innerHeight || 800, t: quieto ? 99 : 0, cta: null }));

  useEffect(() => {
    let reloj = null;
    // Dónde está el botón principal, para que la línea de la portada caiga en él.
    const ctaDe = () => {
      const b = raiz.current?.querySelector('[data-cta-portada]');
      if (!b || !raiz.current) return null;
      const rb = b.getBoundingClientRect(), rr = raiz.current.getBoundingClientRect();
      return rb.width ? { x: rb.left - rr.left + rb.width / 2, y: rb.top - rr.top } : null;
    };
    const tamano = () => {
      const el = caja.current;
      return { vw: el?.clientWidth || window.innerWidth || 1280, vh: el?.clientHeight || window.innerHeight || 800 };
    };
    setM((p) => ({ ...p, ...tamano(), cta: ctaDe() }));
    // La portada corre sola 3.3 s al abrir.
    if (!quieto) {
      const t0 = performance.now();
      const paso = () => {
        const t = (performance.now() - t0) / 1000;
        reloj = t < DURA_PORTADA ? requestAnimationFrame(paso) : null;
        setM((p) => ({ ...p, t, cta: p.cta || ctaDe() }));
      };
      reloj = requestAnimationFrame(paso);
    }
    const alCambiar = () => {
      setM((p) => ({ ...p, ...tamano(), cta: null }));
      requestAnimationFrame(() => setM((p) => ({ ...p, cta: ctaDe() })));
    };
    window.addEventListener('resize', alCambiar);
    return () => {
      if (reloj) cancelAnimationFrame(reloj);
      window.removeEventListener('resize', alCambiar);
    };
  }, [quieto]);

  const v = calcula({ ...m, quieto });
  const { ent, ia, esTel } = v;
  const vh = m.vh;

  const alScroll = (ev) => {
    const el = ev.currentTarget;
    const top = el.scrollTop, vw2 = el.clientWidth, vh2 = el.clientHeight;
    setM((p) => ({ ...p, top, vw: vw2 || p.vw, vh: vh2 || p.vh }));
  };

  const qr = useMemo(() => renderSVG(URL_APP_STORE, { ecc: 'M', border: 2 }), []);

  return (
    <div ref={raiz} style={{ position: 'relative', height: '100svh', overflow: 'hidden', background: '#FFFFFF', fontFamily: LETRA, color: TINTA }}>
      <style>{CSS}</style>
      {!esTel ? (
        <div ref={caja} className="cb-scroll" onScroll={alScroll} style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden' }}>
          <section style={{ height: v.altoTablero, position: 'relative' }}>
            <div style={{ position: 'sticky', top: 0, height: vh, overflow: 'hidden' }}>
              <div style={{ position: 'absolute', top: 0, left: 0, height: '100%', width: '520vw', display: 'flex', transform: v.pista, willChange: 'transform' }}>

                {/* Portada */}
                <div style={{ width: '100vw', height: '100%', flexShrink: 0, position: 'relative', overflow: 'hidden', background: '#FFFFFF' }}>
                  <div style={{ position: 'absolute', inset: 0, zIndex: DENTRO.abajo, boxSizing: 'border-box', padding: `0 5vw ${0.09 * vh}px`, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
                    <div style={{ transform: v.marca }}>
                      <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: '19.5vw', lineHeight: 0.78, letterSpacing: '-0.055em', color: AZUL }}>Training</div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '2.4vw' }}>
                      <div style={{ flexShrink: 0, transform: v.marca2, fontFamily: MARCA, fontWeight: 800, fontSize: '19.5vw', lineHeight: 0.86, letterSpacing: '-0.055em', color: TINTA }}>Lab</div>
                      <div style={{ marginLeft: 'auto', maxWidth: 380, paddingBottom: '2.2vw' }}>
                        <h1 style={{ margin: 0, fontFamily: MARCA, fontWeight: 800, fontSize: 34, lineHeight: 1.05, letterSpacing: '-0.02em', transform: ent.titulo, opacity: ent.tituloOp }}>Entrena con propósito. Enseña a tu manera.</h1>
                        <p style={{ margin: '14px 0 22px', fontSize: 16, lineHeight: 1.5, fontWeight: 500, color: GRIS, transform: ent.sub, opacity: ent.subOp }}>Cualquier disciplina, cualquier formato y tus propios ejercicios.</p>
                        <div style={{ transform: ent.cta, opacity: ent.ctaOp }}>
                          <button type="button" className="cb-btn" data-cta-portada="1" onClick={onRegistrarse} style={{ ...botonPrincipal, minHeight: 50, padding: '0 26px', fontSize: 16, transform: ent.boton }}>Crear cuenta</button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <Jugada ent={ent} />
                </div>

                {/* Disciplinas */}
                <div style={{ width: '120vw', height: '100%', flexShrink: 0, display: 'flex' }}>
                  <div style={{ width: '36vw', flexShrink: 0, boxSizing: 'border-box', padding: `0 3.5vw ${0.09 * vh}px 5vw`, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', background: '#FFFFFF' }}>
                    <h2 style={h2Compu}>Para cualquier forma de entrenar</h2>
                    <p style={{ ...pCompu, maxWidth: 380 }}>Desde fuerza y trabajo específico para cada deporte, hasta movilidad, rehabilitación o yoga. Si forma parte de tu entrenamiento, tiene lugar aquí.</p>
                  </div>
                  {v.franjas.map((f) => (
                    <div key={f.disciplina} style={{ flex: 1, height: '100%', position: 'relative', overflow: 'hidden', background: f.fondo, color: '#FFFFFF' }}>
                      <div style={{ position: 'absolute', left: '1.6vw', right: '1.6vw', bottom: 0.09 * vh, transform: f.mueve }}>
                        <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: 'clamp(30px, 2.9vw, 48px)', lineHeight: 0.95, letterSpacing: '-0.03em' }}>{f.disciplina}</div>
                        <div style={{ marginTop: 22, padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,0.16)' }}>
                          <div style={{ fontSize: 14, fontWeight: 700 }}>{f.ejercicio}</div>
                          <div style={{ marginTop: 3, fontSize: 20, fontWeight: 800, letterSpacing: '-0.01em' }}>{f.medida}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Grabar */}
                <div style={{ width: '110vw', height: '100%', flexShrink: 0, position: 'relative', overflow: 'hidden', background: '#F4F5F8' }}>
                  <div style={{ position: 'absolute', left: '5vw', top: 0.13 * vh, width: '44vw', height: 0.6 * vh, borderRadius: 28, overflow: 'hidden', transform: v.fotoGrande }}>
                    <img src={fotoBosu} alt={fotoAlt} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '60% 45%' }} />
                  </div>
                  <div style={{ position: 'absolute', left: '52vw', top: 0.08 * vh, width: '19vw', height: 0.34 * vh, borderRadius: 22, overflow: 'hidden', transform: v.fotoChica1 }}>
                    <img src={fotoAgilidad} alt="Atleta haciendo escalera de agilidad mientras un celular lo graba" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '30% 40%' }} />
                  </div>
                  <div style={{ position: 'absolute', left: '40vw', top: 0.62 * vh, width: '17vw', height: 0.3 * vh, borderRadius: 22, overflow: 'hidden', transform: v.fotoChica2 }}>
                    <img src={fotoFuerza} alt="Atleta haciendo remo sentado en una máquina de gimnasio" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 40%' }} />
                  </div>
                  <div style={{ position: 'absolute', left: '74vw', top: 0.13 * vh, width: '31vw' }}>
                    <h2 style={h2Compu}>Si lo puedes grabar, lo puedes enseñar</h2>
                    <p style={pCompu}>Sacas el teléfono, lo grabas ahí mismo, y queda guardado en tu repertorio con su foto, su video y los músculos que trabaja.</p>
                  </div>
                  <div style={{ position: 'absolute', left: '74vw', bottom: 0.09 * vh, width: 300, boxSizing: 'border-box', padding: 14, borderRadius: 20, background: '#FFFFFF', boxShadow: '0 18px 50px rgba(17,19,24,0.12)', transform: v.tarjeta }}>
                    <EjercicioNuevo tiempo={v.tiempo} />
                  </div>
                </div>

                {/* Formatos */}
                <div style={{ width: '100vw', height: '100%', flexShrink: 0, boxSizing: 'border-box', padding: `${0.13 * vh}px 5vw ${0.09 * vh}px`, display: 'flex', gap: '4vw', background: '#FFFFFF' }}>
                  <div style={{ width: '30vw', flexShrink: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <h2 style={h2Compu}>Rutinas que se repiten, o programas que avanzan</h2>
                    <p style={{ ...pCompu, margin: 0 }}>Los tres se arman en el mismo lugar, y el atleta los ve igual de claros en su teléfono.</p>
                  </div>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div style={{ height: 34, flexShrink: 0 }} />
                    <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'flex-end', gap: '1.4vw' }}>
                      {v.bloques.map((k) => <Bloque key={k.nombre} k={k} alto={k.alto} padding={22} radio={26} />)}
                    </div>
                  </div>
                </div>

                {/* IA */}
                <div style={{ width: '90vw', height: '100%', flexShrink: 0, boxSizing: 'border-box', padding: `${0.11 * vh}px 5vw ${0.08 * vh}px`, background: '#F2B544', color: TINTA, display: 'flex', gap: '4vw', alignItems: 'stretch' }}>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <h2 style={{ margin: 0, fontFamily: MARCA, fontWeight: 800, fontSize: 'clamp(44px, 4.8vw, 80px)', lineHeight: 0.92, letterSpacing: '-0.04em' }}>Tu entrenamiento, dentro de tu IA</h2>
                      <p style={{ margin: '18px 0 0', maxWidth: 440, fontSize: 16, lineHeight: 1.55, fontWeight: 600, color: '#3A2A06' }}>Si eres entrenador, también te ayuda a ajustar los programas. Cada cambio queda guardado y se puede deshacer.</p>
                      <div style={{ marginTop: 22, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <span style={{ ...pastillaIA, minHeight: 40, fontSize: 15 }}><LogoClaude size={20} />Claude</span>
                        <span style={{ ...pastillaIA, minHeight: 40, fontSize: 15 }}><LogoOpenAI size={20} />ChatGPT</span>
                      </div>
                    </div>
                    {/* El plan de Juan: la fila cambia cuando la IA aplica el cambio. */}
                    <div style={{ width: 360, boxSizing: 'border-box', borderRadius: 20, background: '#FFFFFF', boxShadow: '0 24px 60px rgba(58,42,6,0.2)', overflow: 'hidden' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px' }}>
                        <span style={{ width: 32, height: 32, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: '#FFF1DE', color: '#A65A00', fontSize: 13, fontWeight: 800 }}>J</span>
                        <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontSize: 14.5, fontWeight: 800 }}>Plan de Juan</div><div style={{ fontSize: 12.5, fontWeight: 600, color: GRIS }}>Hoy</div></div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12.5, fontWeight: 800, color: AZUL, opacity: ia.deshacerOp }}><IconoDeshacer />Deshacer</span>
                      </div>
                      <div style={{ position: 'relative', height: 52, perspective: 700, borderTop: '1px solid #ECEEF2' }}>
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 16px', fontSize: 14, transform: ia.filaVieja, opacity: ia.filaViejaOp }}><span style={{ fontWeight: 700 }}>Sentadilla</span><span style={{ fontWeight: 800 }}>4 × 8 · 60 kg</span></div>
                        <div style={{ position: 'absolute', inset: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 16px', background: '#EEF1FE', boxShadow: `inset 3px 0 0 ${AZUL}`, color: '#1733B8', fontSize: 14, transform: ia.filaNueva, opacity: ia.filaNuevaOp }}><span style={{ fontWeight: 800 }}>Sentadilla isométrica</span><span style={{ fontWeight: 800 }}>4 × 30 s</span></div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 52, padding: '0 16px', borderTop: '1px solid #ECEEF2', fontSize: 14 }}><span style={{ fontWeight: 700 }}>Puente de glúteo</span><span style={{ fontWeight: 800 }}>3 × 12</span></div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 52, padding: '0 16px', borderTop: '1px solid #ECEEF2', fontSize: 14 }}><span style={{ fontWeight: 700 }}>Plancha</span><span style={{ fontWeight: 800 }}>3 × 40 s</span></div>
                    </div>
                  </div>
                  <Chat ia={ia} estilo={{ width: 440, flexShrink: 0, height: '100%', maxHeight: 660, alignSelf: 'flex-end' }} />
                </div>
              </div>
              {/* La barra de avance de la pista. */}
              <div aria-hidden="true" style={{ position: 'absolute', left: '5vw', right: '5vw', bottom: 0.032 * vh, height: 3, borderRadius: 2, background: 'rgba(17,19,24,0.1)', opacity: v.barraOp }}>
                <div style={{ height: '100%', width: '100%', borderRadius: 2, background: TINTA, transformOrigin: 'left', transform: v.barra }} />
              </div>
            </div>
          </section>

          {/* Cierre */}
          <section style={{ minHeight: vh, boxSizing: 'border-box', padding: '140px 5vw 48px', background: AZUL, color: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 48 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 48, flexWrap: 'wrap' }}>
              <div>
                <h2 style={{ margin: 0, maxWidth: 1100, fontFamily: MARCA, fontWeight: 800, fontSize: 'clamp(64px, 9.5vw, 152px)', lineHeight: 0.88, letterSpacing: '-0.045em' }}>Empieza con tu primer atleta</h2>
                <p style={{ margin: '26px 0 32px', fontSize: 18, lineHeight: 1.5, fontWeight: 500, color: 'rgba(255,255,255,0.86)' }}>Crea tu cuenta, arma tu repertorio y asigna el primer programa.</p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <button type="button" className="cb-btn" onClick={onRegistrarse} style={{ ...botonPrincipal, minHeight: 52, padding: '0 28px', background: '#FFFFFF', color: '#1733B8', fontSize: 16 }}>Crear cuenta</button>
                  <button type="button" className="cb-btn" onClick={onEntrar} style={{ ...botonBorde, padding: '0 24px' }}>Ya tengo cuenta</button>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 18, padding: 18, borderRadius: 22, background: 'rgba(255,255,255,0.12)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.22)', maxWidth: 400 }}>
                <div className="cb-qr" role="img" aria-label="Código QR para descargar la app" style={{ width: 132, height: 132, borderRadius: 10, overflow: 'hidden', background: '#FFFFFF', flex: 'none' }} dangerouslySetInnerHTML={{ __html: qr }} />
                <div>
                  <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: 24, lineHeight: 1.05, letterSpacing: '-0.02em' }}>¿Eres atleta?</div>
                  <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.45, fontWeight: 500, color: 'rgba(255,255,255,0.86)' }}>Escanea el código con tu iPhone y descarga la app.</p>
                </div>
              </div>
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>Training Lab</div>
          </section>
        </div>
      ) : (
        <div ref={caja} className="cb-scroll" onScroll={alScroll} style={{ position: 'absolute', inset: 0, overflowY: 'auto', overflowX: 'hidden' }}>
          {/* Portada */}
          <section style={{ height: vh, position: 'relative', overflow: 'hidden', background: '#FFFFFF' }}>
            <div style={{ position: 'absolute', inset: 0, boxSizing: 'border-box', padding: '0 20px calc(28px + var(--zona-abajo, 0px))', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
              <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: '21vw', lineHeight: 0.8, letterSpacing: '-0.055em', color: AZUL }}>Training</div>
              <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: '21vw', lineHeight: 0.9, letterSpacing: '-0.055em', color: TINTA }}>Lab</div>
              <h1 style={{ margin: '22px 0 0', fontFamily: MARCA, fontWeight: 800, fontSize: 27, lineHeight: 1.05, letterSpacing: '-0.02em', transform: ent.titulo, opacity: ent.tituloOp }}>Entrena con propósito. Enseña a tu manera.</h1>
              <p style={{ margin: '10px 0 18px', fontSize: 15, lineHeight: 1.5, fontWeight: 500, color: GRIS, transform: ent.sub, opacity: ent.subOp }}>Cualquier disciplina, cualquier formato y tus propios ejercicios.</p>
              <div style={{ transform: ent.cta, opacity: ent.ctaOp }}>
                <BotonAppStore data-cta-portada="1" className="cb-btn" style={{ display: 'flex', justifyContent: 'center', transform: ent.boton }} />
                <p style={{ margin: '12px 0 0', textAlign: 'center', fontSize: 14, lineHeight: 1.4, fontWeight: 600, color: GRIS }}>¿Eres coach? Crea tus planes en la versión web.</p>
              </div>
            </div>
            <Jugada ent={ent} />
          </section>

          {/* Disciplinas */}
          <section style={{ height: 2 * vh, position: 'relative' }}>
            <div style={{ position: 'sticky', top: 0, height: vh, boxSizing: 'border-box', padding: '76px 0 0', display: 'flex', flexDirection: 'column', background: '#FFFFFF', overflow: 'hidden' }}>
              <div style={{ padding: '0 20px 22px' }}>
                <h2 style={h2Tel}>Para cualquier forma de entrenar</h2>
                <p style={pTel}>Desde fuerza y trabajo específico para cada deporte, hasta movilidad, rehabilitación o yoga.</p>
              </div>
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                {v.franjas.map((f) => (
                  <div key={f.disciplina} style={{ flex: 1, position: 'relative', overflow: 'hidden', background: f.fondo, color: '#FFFFFF', transform: f.mueveTel }}>
                    <div style={{ position: 'absolute', left: 20, right: 20, top: '50%', transform: 'translateY(-50%)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                      <div style={{ fontFamily: MARCA, fontWeight: 800, fontSize: 28, lineHeight: 1, letterSpacing: '-0.03em' }}>{f.disciplina}</div>
                      <div style={{ textAlign: 'right' }}><div style={{ fontSize: 13, fontWeight: 700, opacity: 0.9 }}>{f.ejercicio}</div><div style={{ marginTop: 2, fontSize: 17, fontWeight: 800 }}>{f.medida}</div></div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Grabar */}
          <section style={{ height: 1.6 * vh, position: 'relative' }}>
            <div style={{ position: 'sticky', top: 0, height: vh, boxSizing: 'border-box', padding: '76px 20px 28px', display: 'flex', flexDirection: 'column', background: '#F4F5F8', overflow: 'hidden' }}>
              <div style={{ position: 'relative', height: 0.42 * vh, flexShrink: 0 }}>
                <div style={{ position: 'absolute', inset: 0, borderRadius: 22, overflow: 'hidden' }}><img src={fotoBosu} alt={fotoAlt} style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: '60% 45%', transform: v.tel.foto }} /></div>
                <div style={{ position: 'absolute', left: 12, right: 12, bottom: -36, boxSizing: 'border-box', padding: 12, borderRadius: 18, background: '#FFFFFF', boxShadow: '0 18px 50px rgba(17,19,24,0.16)', transform: v.tel.tarjeta, opacity: v.tel.tarjetaOp }}>
                  <EjercicioNuevo tiempo={v.tiempo} foto={40} radio={10} />
                </div>
              </div>
              <div style={{ marginTop: 60 }}>
                <h2 style={h2Tel}>Si lo puedes grabar, lo puedes enseñar</h2>
                <p style={pTel}>Sacas el teléfono, lo grabas ahí mismo, y queda guardado en tu repertorio.</p>
              </div>
            </div>
          </section>

          {/* Formatos */}
          <section style={{ boxSizing: 'border-box', padding: '72px 20px', background: '#FFFFFF' }}>
            <div style={{ height: 230, boxSizing: 'border-box' }}>
              <h2 style={h2Tel}>Rutinas que se repiten, o programas que avanzan</h2>
              <p style={pTel}>Los tres se arman en el mismo lugar, y el atleta los ve igual de claros en su teléfono.</p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {v.bloques.map((k) => <Bloque key={k.nombre} k={k} alto={k.altoTel} padding={18} radio={22} />)}
            </div>
          </section>

          {/* IA */}
          <section style={{ height: 3.2 * vh, position: 'relative' }}>
            <div style={{ position: 'sticky', top: 0, height: vh, boxSizing: 'border-box', padding: '72px 16px 16px', display: 'flex', flexDirection: 'column', background: '#F2B544', overflow: 'hidden' }}>
              <h2 style={{ margin: 0, padding: '0 4px', fontFamily: MARCA, fontWeight: 800, fontSize: 34, lineHeight: 0.95, letterSpacing: '-0.035em' }}>Tu entrenamiento, dentro de tu IA</h2>
              <div style={{ padding: '0 4px 14px' }}>
                <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ ...pastillaIA, minHeight: 34, fontSize: 13.5 }}><LogoClaude size={20} />Claude</span>
                  <span style={{ ...pastillaIA, minHeight: 34, fontSize: 13.5 }}><LogoOpenAI size={20} />ChatGPT</span>
                </div>
              </div>
              <Chat ia={ia} estilo={{ width: '100%', flex: 1, minHeight: 0 }} />
            </div>
          </section>

          {/* Cierre */}
          <section style={{ minHeight: vh, boxSizing: 'border-box', padding: '96px 20px calc(32px + var(--zona-abajo, 0px))', background: AZUL, color: '#FFFFFF', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 40 }}>
            <div>
              <h2 style={{ margin: 0, fontFamily: MARCA, fontWeight: 800, fontSize: 56, lineHeight: 0.9, letterSpacing: '-0.045em' }}>Empieza con tu primer atleta</h2>
              <p style={{ margin: '18px 0 28px', fontSize: 16, lineHeight: 1.5, fontWeight: 500, color: 'rgba(255,255,255,0.86)' }}>Descarga la app, arma tu repertorio y asigna el primer programa.</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <BotonAppStore className="cb-btn" style={{ display: 'flex', justifyContent: 'center' }} />
                <button type="button" className="cb-btn" onClick={onEntrar} style={botonBorde}>Iniciar sesión</button>
              </div>
              <p style={{ margin: '18px 0 0', textAlign: 'center', fontSize: 14, lineHeight: 1.4, fontWeight: 600, color: 'rgba(255,255,255,0.86)' }}>¿Eres coach? Crea tus planes en la versión web.</p>
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.8)' }}>Training Lab</div>
          </section>
        </div>
      )}

      {/* Arriba, fijo: «Iniciar sesión» (y «Crear cuenta» en la compu). */}
      <div style={{ position: 'absolute', top: 'calc(16px + var(--zona-arriba, 0px))', right: 16, zIndex: DENTRO.menu, display: 'inline-flex', alignItems: 'center', gap: 4, padding: 5, borderRadius: 999, background: '#FFFFFF', boxShadow: '0 6px 24px rgba(17,19,24,0.12), inset 0 0 0 1px #ECEEF2' }}>
        <button type="button" className="cb-btn" onClick={onEntrar} style={{ minHeight: 38, padding: '0 15px', border: 'none', borderRadius: 999, background: 'transparent', color: TINTA, fontFamily: LETRA, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}>Iniciar sesión</button>
        {!esTel && <button type="button" className="cb-btn" onClick={onRegistrarse} style={{ ...botonPrincipal, minHeight: 38, padding: '0 17px', fontSize: 14 }}>Crear cuenta</button>}
      </div>
    </div>
  );
}
