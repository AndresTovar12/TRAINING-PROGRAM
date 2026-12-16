import { useMemo } from 'react';
import { Check, X } from 'lucide-react';
import { FONT, KP, LT, NUM_STYLE, UI } from '@/lib/theme';
import CarruselDeSemanas from '@/components/CarruselDeSemanas';
import { diasEntre, lunesDe, sumaDias } from '@/lib/metricas/forma';
import { fechaLarga } from '@/lib/metricas/formato';
import { diaYNumero } from '@/lib/cambiosDeDia';
import { diaDeLaSesion, programaDelAlmacen } from '@/lib/entrenosDelPlan';
import { diaQueSeAbre } from '@/lib/semanasDelPlan';
import { rolDeProfesion } from '@/lib/programas';
import { caraDeLaSesion } from '@/features/libre/TusEntrenos';
import { AvisoDeFallo } from './Piezas';
import SelectorDeSemana from './SelectorDeSemana';
import TarjetaDeEntreno from './TarjetaDeEntreno';

/* LA PESTAÑA «ENTRENOS» (canvas «Entrenos y métricas · propuesta», tablero «Ficha», 12 dic 2026): una semana a la vez. Arriba se elige la semana; los 7 días dicen qué le
   tocaba del plan y cómo le fue, y con puntos morados lo que hizo por su cuenta; abajo, los entrenos del día elegido. Reemplaza la lista de 90 días con filtros.

   Qué semana del plan fue cada una lo dice `lib/semanasDelPlan.js`: lo que no se sabe se dice así, nunca se marca como saltado por adivinar. */

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const DIAS_LARGOS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const fecha = (dia) => fechaLarga(`${dia}T12:00:00Z`);
const mayuscula = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/* Los textos, en «su» para quien lo atiende y en «tu» para el atleta. */
const PARA = {
  coach: {
    delPlan: 'De su plan', fuera: 'Fuera de su plan', salto: 'La saltó', hoy: 'Le toca hoy', hizoEl: 'la hizo el', movio: 'la cambió de día: era el', aMano: 'la marcó como hecha, sin registrar el entreno',
    nada: 'Este día no había nada en su plan y no registró otro entreno.', porVenir: 'Este día no le toca nada de su plan.', sinDato: 'No registró entrenos. No se sabe qué semana de su plan era: el plan no guarda fechas.',
    sinPlan: 'No registró entrenos este día.', deQuien: (rol) => `De su ${rol}`, comprado: 'De un plan que compró',
  },
  atleta: {
    delPlan: 'De tu plan', fuera: 'Fuera de tu plan', salto: 'La saltaste', hoy: 'Te toca hoy', hizoEl: 'la hiciste el', movio: 'la cambiaste de día: era el', aMano: 'la marcaste como hecha, sin registrar el entreno',
    nada: 'Este día no había nada en tu plan y no registraste otro entreno.', porVenir: 'Este día no te toca nada de tu plan.', sinDato: 'No registraste entrenos. No se sabe qué semana de tu plan era: el plan no guarda fechas.',
    sinPlan: 'No registraste entrenos este día.', deQuien: (rol) => `De tu ${rol}`, comprado: 'De un plan que compraste',
  },
};
const NOMBRE_DEL_ESTADO = { hecha: 'hecha', saltada: 'saltada', hoy: 'toca hoy', viene: 'por hacer', pausa: 'plan en pausa', sinTerminar: 'sin terminar', enCurso: 'en curso' };
// «Sin terminar · 7 de 18 series» / «En curso · …» (16 dic 2026): lo anotado sin finalizar. Nunca «Saltada».
const textoAMedias = (s) => `${s.estado === 'enCurso' ? 'En curso' : 'Sin terminar'}${s.series?.total ? ` · ${s.series.hechas} de ${s.series.total} series` : ''}`;

const punto = (color, clave) => <span key={clave} style={{ width: 8, height: 8, borderRadius: 4, background: color, flexShrink: 0 }} />;
const redonda = (fondo, Icono) => (
  <span style={{ width: 20, height: 20, borderRadius: 10, background: fondo, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icono size={12} color="#fff" strokeWidth={3.4} /></span>
);

/** Los 7 días de UNA semana. `esta`: es la semana que se mira; las de al lado se ven al deslizar, pero no se llega a ellas con el teclado ni con el lector de pantalla. */
function DiasDeLaSemana({ lunes, semana, porDia, hoy, elegido, alElegir, textos, esta }) {
  return (
    <div className="tl-dias" aria-hidden={!esta}>
      <div role="tablist" aria-label="Días de la semana" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
        {DIAS.map((nombreCorto, i) => {
          const dia = sumaDias(lunes, i);
          const d = semana?.dias[i] ?? null;
          const entrenos = porDia.get(dia) ?? [];
          const fuera = entrenos.filter((x) => x.delPlan === false).length;
          const sinSaber = entrenos.filter((x) => x.delPlan === null).length; // no cargó lo que marcó en la app: no se sabe si era de su plan
          // Una sesión de su plan que hizo este día sin ser el suyo (la recorrió): un punto azul, para que el día no se vea vacío.
          const recorridas = entrenos.filter((x) => x.delPlan && !d?.sesiones.some((s) => s.id === x.sesion.id.split('#')[0])).length;
          const activo = dia === elegido;
          const vacio = !d?.nombre && !entrenos.length && dia !== hoy;
          const apagada = d?.estado === 'viene' || d?.estado === 'pausa';
          return (
            <button
              key={dia} type="button" role="tab" className="kp-press tl-dia" aria-selected={activo} tabIndex={esta ? undefined : -1} onClick={() => alElegir(dia)}
              aria-label={`${DIAS_LARGOS[i]} ${Number(dia.slice(8))}${dia === hoy ? ', hoy' : ''}${d?.nombre ? `, ${d.nombre}, ${NOMBRE_DEL_ESTADO[d.estado]}` : ''}${recorridas ? `, ${recorridas} ${textos.delPlan.toLowerCase()} de otro día` : ''}${fuera ? `, ${fuera} ${textos.fuera.toLowerCase()}` : ''}`}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 1, minWidth: 0, minHeight: 84, padding: '10px 12px', borderRadius: 16, textAlign: 'left', boxSizing: 'border-box', cursor: 'pointer', fontFamily: FONT, touchAction: 'manipulation',
                // estilo-ok: el contorno azul dice cuál es el día elegido
                border: `2px solid ${activo ? KP.blue : 'transparent'}`, background: activo ? KP.blueSoft : vacio ? 'rgba(255,255,255,0.55)' : UI.tarjeta, transition: 'background-color 160ms ease-out, border-color 160ms ease-out, transform 140ms ease-out',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 800, color: activo ? KP.blue : vacio ? KP.ink3 : LT.text2 }}>{nombreCorto}</span>
              <span className="tl-dia-nombre" style={{ fontSize: 14.5, fontWeight: activo ? 800 : 600, lineHeight: 1.25, width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: apagada ? LT.text2 : KP.ink }}>{d?.nombre}</span>
              <span className="tl-dia-marcas" style={{ display: 'flex', alignItems: 'center', gap: 5, minHeight: 20, marginTop: 'auto' }}>
                {d?.estado === 'hecha' && redonda(KP.mint, Check)}
                {d?.estado === 'saltada' && redonda(KP.amber, X)}
                {d?.estado === 'sinTerminar' && <span style={{ fontSize: 11.5, fontWeight: 800, color: '#A15C00', background: '#FFF1DB', borderRadius: 7, padding: '2px 6px', ...NUM_STYLE }}>{d.sesiones?.find((s) => s.series)?.series ? `${d.sesiones.find((s) => s.series).series.hechas}/${d.sesiones.find((s) => s.series).series.total}` : 'A medias'}</span>}
                {dia === hoy && <span style={{ fontSize: 12, fontWeight: 800, color: KP.blueDk, background: '#E3E9FE', borderRadius: 7, padding: '2px 7px' }}>Hoy</span>}
                {recorridas + fuera + sinSaber > 0 && (
                  <span style={{ display: 'flex', gap: 'inherit' }}>
                    {Array.from({ length: Math.min(4, recorridas) }, (_, k) => punto(KP.blue, `p${k}`))}
                    {Array.from({ length: Math.min(4, fuera) }, (_, k) => punto(KP.violet, k))}
                    {Array.from({ length: Math.min(4, sinSaber) }, (_, k) => punto(KP.ink3, `s${k}`))}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
/**
 * LA FILA DE DÍAS SE DESLIZA, con el mismo carrusel que la tira de Home (`CarruselDeSemanas`, 12 dic 2026). Hacia atrás en el tiempo: la primera página es la semana más vieja
 * que se puede ver (`primera`, la misma de las flechas) y la última, a la derecha, es la de hoy.
 */
function FilaDeDias({ lunes, primera, calendario, porDia, hoy, elegido, alElegir, alCambiarSemana, textos }) {
  const lunesDeLa = (n) => sumaDias(primera, 7 * n);
  // Todas las semanas miden lo mismo, para que lo de abajo no brinque al deslizar. Solo hoy puede llevar tres renglones en un teléfono (palomita, «Hoy» y puntos).
  const deHoy = porDia.get(hoy) ?? [];
  const estadoDeHoy = calendario?.semana(lunesDe(hoy)).dias.find((d) => d.dia === hoy);
  const hoyLleno = estadoDeHoy?.estado === 'hecha' && deHoy.some((x) => !x.delPlan || !estadoDeHoy.sesiones.some((s) => s.id === x.sesion.id.split('#')[0]));
  return (
    <div style={{ '--alto-dia': hoyLleno ? '98px' : '74px' }}>
      <style>{ESTILO_DE_DIAS}</style>
      <CarruselDeSemanas
        cuantas={diasEntre(primera, lunesDe(hoy)) / 7 + 1} pagina={Math.max(0, diasEntre(primera, lunes) / 7)} cerca={4} hueco={6} alCambiar={(n) => alCambiarSemana(lunesDeLa(n))}
        etiquetaGeneral="Días, semana por semana" etiqueta={(n) => `Semana del ${fecha(lunesDeLa(n))}`}
        dibuja={(n) => {
          const l = lunesDeLa(n);
          return <DiasDeLaSemana lunes={l} semana={calendario?.semana(l) ?? null} porDia={porDia} hoy={hoy} elegido={l === lunes ? elegido : null} alElegir={(x) => alElegir(l, x)} textos={textos} esta={l === lunes} />;
        }}
      />
    </div>
  );
}
const ESTILO_DE_DIAS = `
.tl-dias{container-type:inline-size}
@container (max-width:620px){
  .tl-dia-nombre{display:none}
  .tl-dia{min-height:var(--alto-dia) !important;padding:8px 2px !important;align-items:center !important}
  .tl-dia-marcas{flex-direction:column;justify-content:flex-end;gap:4px !important}
}
`;

const TONO = { saltada: ['#9A3A00', KP.amberSoft], hoy: [KP.blueDk, KP.blueSoft], hecha: ['#00805A', KP.mintSoft], nada: ['#4B5160', '#E4E7EC'] };
/** Lo que no es un entreno registrado: una sesión del plan que no hizo (o la hizo otro día), o un día sin nada. */
function Aviso({ titulo, texto, etiqueta, tono }) {
  const [color, fondo] = TONO[tono] ?? TONO.nada;
  // estilo-ok: el borde punteado distingue lo que NO es un entreno registrado (una sesión que no hizo) de las tarjetas de lo que sí hizo
  return <div style={{ display: 'flex', alignItems: 'center', gap: 14, border: '1.5px dashed #C9CED8', borderRadius: 18, padding: '14px 18px', fontFamily: FONT }}>
    <span style={{ flex: 1, minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 16.5, fontWeight: 800, color: '#4B5160', overflowWrap: 'anywhere' }}>{titulo}</span>
      <span style={{ display: 'block', fontSize: 14, color: LT.text2, marginTop: 2, lineHeight: 1.4 }}>{texto}</span>
    </span>
    {etiqueta && <span style={{ fontSize: 13, fontWeight: 700, borderRadius: 9, padding: '6px 11px', flexShrink: 0, color, background: fondo }}>{etiqueta}</span>}
  </div>;
}

/** De dónde salió un entreno: la persona que le puso esa sesión («De su fisio»), o con qué se midió («App + Apple Watch»). */
function fuenteDe({ a, sesion, delPlan }, programas, textos) {
  if (sesion && !delPlan) {
    const clave = String(sesion.almacen).split('@')[1] ?? null;
    if (clave?.startsWith('compra:')) return textos.comprado;
    if (clave === null) return textos.deQuien('coach');
    const p = programas.find((x) => x.clave === clave);
    return textos.deQuien(p?.profesion ? rolDeProfesion(p.profesion) : 'equipo');
  }
  if (a.origen === 'app') return 'App, sin reloj';
  const aparato = a.dispositivo || 'Reloj';
  return sesion && !/^app\b/i.test(aparato) ? `App + ${aparato}` : aparato;
}

/**
 * `lugar`/`ponLugar`: `{ lunes, dia, abierta }`, lo que se está viendo (vive arriba para no perderse al cambiar de pestaña). `dia: null` = el último que tiene algo;
 * `abierta: undefined` = como empieza el día (con un entreno, abierto; con varios, cerrados). `calendario`: lo de `calendarioDelPlan` o `null`.
 * `plan`: `{ programas, almacen }`. `fallos`: `[{ texto, reintenta }]`, lo que no cargó.
 */
export default function Entrenos({ lugar, ponLugar, calendario, porDia, plan, hoy, primera, esAtleta, unidadPeso, atletaId, alBorrado, fallos = [] }) {
  const textos = esAtleta ? PARA.atleta : PARA.coach;
  const { lunes } = lugar;
  const semana = calendario?.semana(lunes) ?? null;
  const dia = lugar.dia ?? diaQueSeAbre(lunes, semana, porDia, hoy);
  const entrenos = porDia.get(dia) ?? [];
  const d = semana?.dias.find((x) => x.dia === dia) ?? null;
  const abierta = lugar.abierta === undefined ? (entrenos.length === 1 ? entrenos[0].clave : null) : lugar.abierta;

  // En qué día quedó registrada cada sesión del plan: para no decir «la saltó» de una que hizo otro día.
  const diaDeCadaSesion = useMemo(() => {
    const m = new Map();
    porDia.forEach((lista, x) => lista.forEach((e) => { if (e.delPlan && !e.sesion.id.includes('#')) m.set(e.sesion.id, x); }));
    return m;
  }, [porDia]);

  const avisos = (d?.sesiones ?? []).map((s) => {
    const registrada = diaDeCadaSesion.get(s.id);
    if (s.estado === 'hecha' && s.cerradaSola) {
      // Se cerró sola por abandonada (17 dic 2026): se dice aunque su entreno salga en la lista.
      return { clave: s.id, titulo: s.nombre, tono: 'hecha', etiqueta: 'Hecha', texto: `${textos.delPlan}${s.series?.total ? ` · ${s.series.hechas} de ${s.series.total}` : ''} · se cerró sola` };
    }
    if (s.estado === 'hecha') {
      if (registrada === dia || entrenos.some((e) => e.delPlan && e.sesion.id.split('#')[0] === s.id)) return null;
      const otro = registrada ?? s.hechaEl;
      return { clave: s.id, titulo: s.nombre, tono: 'hecha', etiqueta: 'Hecha', texto: `${textos.delPlan} · ${otro && otro !== dia ? `${textos.hizoEl} ${fecha(otro)}` : textos.aMano}` };
    }
    const delPlan = s.era ? `${textos.delPlan} · ${textos.movio} ${diaYNumero(s.era)}` : textos.delPlan;
    if (s.estado === 'sinTerminar' || s.estado === 'enCurso') return { clave: s.id, titulo: s.nombre, texto: `${delPlan} · ${textoAMedias(s)}`, tono: s.estado === 'enCurso' ? 'hoy' : 'nada', etiqueta: s.estado === 'enCurso' ? 'En curso' : 'Sin terminar' };
    if (registrada === dia) return { clave: s.id, titulo: s.nombre, texto: delPlan, tono: 'nada', etiqueta: 'Sin terminar' };
    const [tono, etiqueta] = { saltada: ['saltada', textos.salto], hoy: ['hoy', textos.hoy], pausa: ['nada', 'En pausa'] }[s.estado] ?? ['nada', 'Por hacer'];
    return { clave: s.id, titulo: s.nombre, texto: delPlan, tono, etiqueta };
  }).filter(Boolean);
  if (!avisos.length && !entrenos.length) {
    const sabe = semana && semana.estado !== 'sinDato' && semana.estado !== 'antes';
    avisos.push({ clave: 'nada', titulo: 'Sin entrenos', texto: semana?.estado === 'sinDato' ? textos.sinDato : !sabe ? textos.sinPlan : dia > hoy ? textos.porVenir : textos.nada });
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT }}>
      {fallos.map((f) => <AvisoDeFallo key={f.texto} texto={f.texto} onClick={f.reintenta} />)}
      <SelectorDeSemana
        lunes={lunes} hoy={hoy} primera={primera} semanaDe={(l) => calendario?.semana(l) ?? null} fueraDe={(x) => (porDia.get(x) ?? []).filter((e) => e.delPlan === false).length}
        textos={textos} alElegir={(l) => ponLugar({ lunes: lunesDe(l), dia: null, abierta: undefined })}
      />
      <FilaDeDias
        lunes={lunes} primera={primera} calendario={calendario} porDia={porDia} hoy={hoy} elegido={dia} textos={textos}
        alElegir={(l, x) => ponLugar({ lunes: l, dia: x, abierta: undefined })} alCambiarSemana={(l) => ponLugar({ lunes: l, dia: null, abierta: undefined })}
      />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap', margin: '10px 2px 0' }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800, letterSpacing: -0.4, color: KP.ink }}>{mayuscula(fecha(dia))}</h2>
        {entrenos.length > 1 && <span style={{ fontSize: 14, fontWeight: 700, color: LT.text2, ...NUM_STYLE }}>{entrenos.length} entrenos</span>}
      </div>
      {avisos.map(({ clave, ...x }) => <Aviso key={clave} {...x} />)}
      {entrenos.map((e) => {
        const programa = e.sesion ? programaDelAlmacen(plan.programas, e.sesion.almacen) : null;
        const sitio = programa ? diaDeLaSesion(programa, e.sesion.id) : null;
        return (
          <TarjetaDeEntreno
            key={e.clave} e={e} cara={sitio ? caraDeLaSesion({ s: e.sesion, lugar: sitio }) : null} fuente={fuenteDe(e, plan.programas, textos)} textos={textos}
            abierta={abierta === e.clave} alAlternar={() => ponLugar({ lunes, dia, abierta: abierta === e.clave ? null : e.clave })}
            unidadPeso={unidadPeso} conStickers={esAtleta} atletaId={atletaId} alBorrado={alBorrado}
          />
        );
      })}
    </div>
  );
}
