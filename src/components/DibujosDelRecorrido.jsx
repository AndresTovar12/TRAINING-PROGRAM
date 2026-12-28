import { Check, Play } from 'lucide-react';

/* LAS ANIMACIONES DE LOS RECORRIDOS (27 dic 2026): dibujadas con código y con fotos que ya trae la app. Se eligen por nombre desde `lib/recorridos.js`
   (`dibujo: ['opciones', 1, 'Pecho', 'Espalda']`). Son adorno: el lector de pantalla no las lee. Los estilos y los tiempos, en `recorrido.css`. */

const foto = (n) => ({ backgroundImage: `url(/fotos-de-fase/f${n}.jpg)` });
const DIAS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const Cambio = ({ antes, despues }) => (despues ? <span className="rg-cambio"><i>{antes}</i><i>{despues}</i></span> : <span>{antes}</span>);

const DIBUJOS = {
  /** Renglones: `[marca, texto, dato, dato después]`. */
  filas: (...filas) => (
    <div className="rg-filas">{filas.map(([marca, texto, a, b]) => <div key={texto + marca}><u>{marca}</u><b>{texto}</b><Cambio antes={a} despues={b} /></div>)}</div>
  ),
  chat: (a, b) => <div className="rg-chat"><span>{a}</span><span>{b}</span></div>,
  /** La semana, con los días que se encienden (0 = lunes). */
  dias: (...cuales) => (
    <div className="rg-dias">
      {DIAS.map((d, i) => { const k = cuales.indexOf(i); return <div key={i} {...(k >= 0 ? { 'data-si': '', style: { animationDelay: `${0.45 + k * 0.25}s` } } : null)}>{d}<i /></div>; })}
    </div>
  ),
  video: () => <div className="rg-video" style={foto(4)}><Play size={32} fill="#fff" stroke="none" /><i /></div>,
  modo: () => <div className="rg-modo"><span>Coach</span><span>Atleta</span></div>,
  guardar: (a, b) => <div className="rg-guardar"><i>{a}</i><i>{b}</i></div>,
  /** Barras que crecen: los altos en px, de 0 a 82. */
  barras: (...altos) => <div className="rg-barras">{altos.map((h, i) => <i key={i} style={{ height: h, animationDelay: `${i * 0.06}s` }} />)}</div>,
  opciones: (elegida, ...textos) => <div className="rg-opciones">{textos.map((x, i) => <span key={x} {...(i === elegida ? { 'data-si': '' } : null)}>{x}</span>)}</div>,
  series: (titulo) => (
    <div className="rg-series"><b>{titulo}</b>{[0, 1, 2].map((i) => <span key={i} data-si="" style={{ animationDelay: `${0.4 + i * 0.4}s` }}><Check size={18} strokeWidth={3} /></span>)}</div>
  ),
  ruta: () => {
    const trazo = 'M8 66 C22 20 40 74 54 44 S84 8 104 30';
    return <div className="rg-ruta"><svg viewBox="0 0 112 78"><path d={trazo} /><path d={trazo} /></svg><div><b>5.20</b><small>kilómetros</small></div></div>;
  },
  fotos: () => <div className="rg-fotos">{[5, 4, 2].map((n, i) => <div key={n} style={{ ...foto(n), animationDelay: `${i * 0.09}s` }} />)}</div>,
  plan: (nombre, estado) => <div className="rg-plan"><div style={foto(4)} /><span>{nombre}<i>{estado}</i></span></div>,
  hoy: (nombre) => <div className="rg-hoy"><small>Hoy</small>{nombre}<b>Empezar</b></div>,
};

/** `dibujo`: `[nombre, ...datos]`. Uno que no existe no dibuja nada. */
export default function DibujoDelRecorrido({ dibujo }) {
  const [nombre, ...datos] = dibujo;
  const pinta = DIBUJOS[nombre];
  return pinta ? <div className="rg-dibujo" aria-hidden="true">{pinta(...datos)}</div> : null;
}
