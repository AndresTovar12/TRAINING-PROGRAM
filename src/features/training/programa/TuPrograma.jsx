import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Lock, SlidersHorizontal } from 'lucide-react';
import { Avatar, BotonEnAzul, Fila, Grupo, TarjetaHeroe } from '@/components/ui';
import FotoDePlan from '@/components/FotoDePlan';
import HojaFlotante from '@/components/HojaFlotante';
import { useAppState } from '@/contexts/AppStateContext';
import { usePlan } from '@/contexts/PlanContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { usePerfilDeLaVista } from '@/contexts/VistaContext';
import { EtiquetaDeAutor } from '@/features/training/EquipoDelAtleta';
import AjustarPlan, { sePuedeAjustar } from '@/features/training/programa/AjustarPlan';
import { DiaDeLaSemana, RenglonDeSesion } from '@/features/training/programa/RenglonDeSesion';
import TuCalendario from '@/features/training/programa/TuCalendario';
import { aspectoDelTipo } from '@/lib/aspectoDelTipo';
import { useConCobros } from '@/lib/etapa';
import { duenoDelPrograma } from '@/lib/programas';
import { claveDeDia, esDescanso } from '@/lib/training-utils';
import {
  cuentaDeEstaSemana, diasDeLaSemanaDelPrograma, dondeVaElPrograma, etiquetaDeLaTarjeta, fasesDelPrograma, lunesDeHoy, mandaSesiones, programasEnLista, quienEnLaLista, semanasDelPrograma,
} from '@/lib/tuPrograma';
import { FONT, KP, LT, NUM_STYLE, UI } from '@/lib/theme';

/* «TUS PROGRAMAS» (14 dic 2026, diseño https://claude.ai/artifact/JAKCM1LML16THWtVD1i5vp, tableros 1 y 2). Reemplaza a la hoja «Tu programa» con sus «Programas aparte».
     · Con dos o más programas: la lista, con la semana de todos sumada arriba. Nadie es «el principal».
     · Con uno: entra directo a ese.
     · Dentro de uno: en qué va, sus fases, y las semanas de cada fase, que se despliegan ahí mismo. NAVEGAR ES SOLO MIRAR: mover o pausar vive en «Ajustar».
   Todo va en UNA `HojaFlotante` que cambia de adentro; `pila` son los pasos dados y la flecha regresa uno. `alIr(programa, dia, sesion)`: al día de esa sesión en Entrenar. */

const TONO = { completada: [KP.ink3, 500], aqui: [KP.blue, 700], pausa: ['#B35A00', 700], viene: [KP.ink3, 500], cerrada: [KP.ink3, 500] };
// El ícono de un plan comprado sin foto: el del tipo de su primera sesión.
const primeraSesion = (programa) => programa.phases.flatMap((f) => f.weekData ?? []).flatMap((w) => w.days ?? []).find((d) => !d.bloqueada && !esDescanso(d));

export default function TuPrograma({ abierto, hoy, alCerrar, alIr }) {
  const { programas } = usePlan();
  const { soloLectura } = usePerfilDeLaVista();
  const lista = useMemo(() => programasEnLista(programas, abierto), [programas, abierto]);
  const [pila, setPila] = useState([]);
  const [ajustando, setAjustando] = useState(false);
  const cuerpo = useRef(null);
  const solo = lista.length === 1 ? lista[0] : null;

  const paso = pila[pila.length - 1] ?? null;
  // Un programa que ya no está (se guardó desde «Ajustar») saca de sus pantallas.
  const programa = paso?.calendario ? null : lista.find((p) => p.id === paso?.programa) ?? solo;
  const fase = programa && paso?.fase ? programa.phases.find((f) => f.id === paso.fase) ?? null : null;
  const donde = paso?.calendario ? 'calendario' : fase ? `fase:${fase.id}` : programa ? `programa:${programa.id}` : 'lista';
  useEffect(() => { cuerpo.current?.closest('[data-hoja-cuerpo]')?.scrollTo(0, 0); }, [donde]);
  // Se quedó sin nada que enseñar (guardó el único que tenía).
  useEffect(() => { if (!lista.length) alCerrar(); }, [lista.length, alCerrar]);
  if (!lista.length) return null;

  const abre = (x) => setPila((p) => [...p, x]);
  const atras = pila.length && donde !== 'lista' && !(solo && donde.startsWith('programa')) ? () => setPila((p) => p.slice(0, -1)) : null;
  const ajustar = programa && !soloLectura && sePuedeAjustar(programa) ? (
    <button
      type="button" onClick={() => setAjustando(true)} className="kp-press" aria-haspopup="dialog"
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 7, height: 42, padding: '0 16px', borderRadius: 13, border: 'none', background: UI.relleno, color: KP.ink, flexShrink: 0,
        fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: 'pointer', touchAction: 'manipulation',
      }}
    >
      <SlidersHorizontal size={16} strokeWidth={2.4} aria-hidden="true" />Ajustar
    </button>
  ) : null;

  if (donde === 'calendario') return <TuCalendario programas={programas} hoy={hoy} alCerrar={alCerrar} atras={atras} alIr={alIr} />;
  return (
    <>
      <HojaFlotante
        titulo={fase ? <span style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fase.name}</span> : programa ? '' : 'Tus programas'}
        nombre={fase ? fase.name : programa ? programa.title : 'Tus programas'} accion={ajustar} onCerrar={alCerrar} atras={atras}
      >
        <div ref={cuerpo} key={donde} className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 22, fontFamily: FONT }}>
          {fase ? <Semanas programa={programa} programas={programas} faseId={fase.id} hoy={hoy} alIr={alIr} />
            : programa ? <UnPrograma programa={programa} programas={programas} hoy={hoy} alAbrirFase={(id) => abre({ programa: programa.id, fase: id })} alIr={alIr} />
              : <Lista lista={lista} programas={programas} hoy={hoy} alAbrir={(p) => abre({ programa: p.id })} alVerCalendario={() => abre({ calendario: true })} />}
        </div>
      </HojaFlotante>
      {ajustando && programa && <AjustarPlan programa={programa} hoy={hoy} alCerrar={() => setAjustando(false)} alGuardado={() => setPila([])} />}
    </>
  );
}

function Lista({ lista, programas, hoy, alAbrir, alVerCalendario }) {
  const { store } = useAppState();
  const { coach } = usePalabras();
  const conCobros = useConCobros();
  const filas = useMemo(() => lista.map((p) => ({ p, cuenta: mandaSesiones(p) ? cuentaDeEstaSemana(p, programas, store, hoy) : null })), [lista, programas, store, hoy]);
  const cuentan = filas.filter((x) => x.cuenta);
  const hechas = cuentan.reduce((n, x) => n + x.cuenta.hechas, 0);
  const total = cuentan.reduce((n, x) => n + x.cuenta.total, 0);
  return (
    <>
      {cuentan.length > 0 && (
        <TarjetaHeroe
          etiqueta="Esta semana" titulo={`${hechas} de ${total}`} detalle={cuentan.length === 1 ? 'sesiones en 1 programa' : `sesiones en ${cuentan.length} programas`}
          progreso={total ? hechas / total : 0} accion={<BotonEnAzul onClick={alVerCalendario}>Ver calendario</BotonEnAzul>}
        />
      )}
      <Grupo>
        {filas.map(({ p, cuenta }) => {
          const quien = duenoDelPrograma(p, coach);
          const completa = cuenta?.total > 0 && cuenta.hechas === cuenta.total;
          const valor = cuenta ? (cuenta.total ? `${cuenta.hechas} de ${cuenta.total}` : '')
            : p.hasPlan ? '' : p.compra?.estado === 'por_armar' ? 'En preparación' : 'Vencido';
          return (
            <Fila
              key={p.id} texto={p.title || 'Tu programa'} detalle={`${quienEnLaLista(p, coach, conCobros)}${p.altaEn ? ' · te dio de alta' : ''}`}
              izquierda={p.comprado ? <FotoDePlan src={p.foto} aspecto={primeraSesion(p) ? aspectoDelTipo(primeraSesion(p)) : null} /> : <Avatar nombre={quien?.full_name || p.title} foto={quien?.avatar_url} tamano={52} />}
              valor={valor} valorTono={!cuenta ? 'neutro' : completa ? 'ok' : 'azul'}
              onClick={p.hasPlan ? () => alAbrir(p) : undefined}
            />
          );
        })}
      </Grupo>
    </>
  );
}

function UnPrograma({ programa, programas, hoy, alAbrirFase, alIr }) {
  const { store } = useAppState();
  const { coach } = usePalabras();
  const conCobros = useConCobros();
  const va =useMemo(() => dondeVaElPrograma(programa, store, hoy), [programa, store, hoy]);
  const fases = useMemo(() => (programa.estructura === 'fases' && programa.kind !== 'weekly' ? fasesDelPrograma(programa, store, hoy) : []), [programa, store, hoy]);
  return (
    <>
      <TarjetaHeroe
        etiqueta={etiquetaDeLaTarjeta(programa, coach, conCobros)} detalle={<span style={{ display: 'block', marginTop: 8, fontSize: 14 }}>{va.texto}</span>}
        titulo={<span style={{ display: 'block', fontSize: 22, letterSpacing: -0.3, lineHeight: 1.2 }}>{programa.title || 'Tu programa'}</span>}
      />
      {fases.length > 0 ? (
        <Grupo>
          {fases.map(({ phase, estado, texto }) => (
            <Fila
              key={phase.id} onClick={() => alAbrirFase(phase.id)} texto={<span style={{ fontSize: 16 }}>{phase.name}</span>}
              izquierda={<span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 6, boxSizing: 'border-box', ...(['viene', 'cerrada'].includes(estado) ? { border: `2px solid ${phase.color || LT.blue}` } : { background: phase.color || LT.blue }) /* estilo-ok: aro = la fase aún no llega (diseño aprobado) */ }} />}
              valor={texto && <span style={{ fontSize: 14, fontWeight: TONO[estado][1], color: TONO[estado][0] }}>{texto}</span>}
            />
          ))}
        </Grupo>
      ) : <Semanas programa={programa} programas={programas} hoy={hoy} alIr={alIr} />}
    </>
  );
}

/** Las semanas de una fase (o de todo el plan, sin `faseId`), una abierta a la vez; la actual ya sale abierta. Una rutina que se repite no tiene semanas: solo sus días. */
function Semanas({ programa, programas, faseId = null, hoy, alIr }) {
  const { store } = useAppState();
  const semanas = useMemo(() => semanasDelPrograma(programa, store, faseId, hoy), [programa, store, faseId, hoy]);
  const [abierta, setAbierta] = useState(() => semanas.find((s) => s.esAqui && !s.cerrada)?.pos ?? null);
  const { pausa } = dondeVaElPrograma(programa, store, hoy);
  if (programa.kind === 'weekly') {
    return (
      <Grupo>
        <div style={{ padding: '4px 16px' }}><Dias programa={programa} programas={programas} semana={{ lunes: lunesDeHoy(hoy) }} hoy={hoy} alIr={alIr} /></div>
      </Grupo>
    );
  }
  return (
    <Grupo>
      {semanas.map((s) => {
        const esta = s.pos === abierta;
        const color = s.esAqui ? (pausa ? '#B35A00' : KP.blue) : s.viene ? LT.text2 : KP.ink;
        const renglon = (
          <>
            <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: s.esAqui ? 700 : 600, color }}>{s.nombre}</span>
            <span style={{ fontSize: 14, fontWeight: 500, color: KP.ink3, flexShrink: 0, ...NUM_STYLE }}>{s.fechas}</span>
          </>
        );
        const estilo = { display: 'flex', alignItems: 'center', gap: 12, width: '100%', minHeight: 58, padding: '10px 16px', boxSizing: 'border-box', border: 'none', background: 'transparent', textAlign: 'left', fontFamily: FONT };
        if (s.cerrada) return <div key={s.pos} className="ui-fila" style={estilo}>{renglon}<Lock size={16} strokeWidth={2.2} color={KP.ink3} aria-label="Todavía no se abre" style={{ flexShrink: 0 }} /></div>;
        return (
          <div key={s.pos} className="ui-fila">
            <button type="button" aria-expanded={esta} onClick={() => setAbierta(esta ? null : s.pos)} style={{ ...estilo, cursor: 'pointer', touchAction: 'manipulation' }}>
              {renglon}
              <ChevronDown size={18} color={KP.ink3} aria-hidden="true" style={{ flexShrink: 0, transform: esta ? 'rotate(180deg)' : 'none', transition: 'transform 200ms cubic-bezier(0.23, 1, 0.32, 1)' }} />
            </button>
            {esta && <div className="animate-fade-in" style={{ padding: '0 16px 8px', boxShadow: 'none' }}><Dias programa={programa} programas={programas} semana={s} hoy={hoy} alIr={alIr} conHilo /></div>}
          </div>
        );
      })}
    </Grupo>
  );
}

function Dias({ programa, programas, semana, hoy, alIr, conHilo = false }) {
  const { store } = useAppState();
  const dias = useMemo(() => diasDeLaSemanaDelPrograma(programa, programas, store, semana), [programa, programas, store, semana]);
  const { pausa } = dondeVaElPrograma(programa, store, hoy);
  const hoyTexto = claveDeDia(hoy);
  if (!dias.length) return <p style={{ margin: 0, padding: '14px 0', fontSize: 15, fontWeight: 500, color: LT.text2 }}>Sin sesiones esta semana</p>;
  return dias.map((d, i) => (
    <DiaDeLaSemana key={d.clave} clave={d.clave} numero={d.numero} esHoy={d.fecha === hoyTexto} primero={i === 0 && !conHilo}>
      {d.fuentes.map((f) => (
        <RenglonDeSesion
          key={`${f.programa.id}-${f.id}`} fuente={f} fecha={d.fecha} pasada={!pausa && !!d.fecha && d.fecha < hoyTexto} autor={f.programa.sobre ? <EtiquetaDeAutor programa={f.programa} tamano={12} style={{ flexShrink: 0 }} /> : null}
          onClick={() => alIr(f.programa, d.fecha, f)}
        />
      ))}
    </DiaDeLaSemana>
  ));
}
