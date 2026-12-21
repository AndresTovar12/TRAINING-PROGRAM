import { useMemo, useState } from 'react';
import { Archive, CornerUpLeft, MapPin, Pause, Play, X } from 'lucide-react';
import { Boton, FilaDeHoja, HojaDeAbajo } from '@/components/ui';
import { useAviso } from '@/components/AvisoPasajero';
import { useAppState } from '@/contexts/AppStateContext';
import { usePlan } from '@/contexts/PlanContext';
import { guardaCompra } from '@/lib/comprasApi';
import { puedeCancelar } from '@/lib/compras';
import { cancelaMembresia } from '@/lib/miDineroApi';
import { claveDeCursor, cursorDePrograma, planConSuPuntero } from '@/lib/programas';
import { fechaCorta, lineaDelPlan } from '@/lib/cambiosDeDia';
import { useConCobros } from '@/lib/etapa';
import { diaDe } from '@/lib/semanasDelPlan';
import { moverPlanA, pausarPlan, reanudarPlan, selloDelPlan } from '@/lib/training-utils';
import { conCambiosPendientes, nombreDeSemana } from '@/lib/tuPrograma';
import { FONT, KP, LT, NUM_STYLE } from '@/lib/theme';

/* «AJUSTAR MI PLAN» (14 dic 2026, tablero 2.3): mover, pausar y, en uno comprado, guardar o cancelar. Actúa SOLO sobre el programa que se está viendo, con su propio puntero; antes
   estas acciones solo existían para el programa activo. Las preguntas van en la misma hoja y se sale con «Volver». */

/** ¿Hay algo que ajustar? Una rutina que se repite no se mueve ni se pausa; una que se compró sí se puede guardar. */
// eslint-disable-next-line react-refresh/only-export-components
export const sePuedeAjustar = (programa) => !!programa?.hasPlan && !programa.altaEn && !programa.esDemo && (programa.kind !== 'weekly' || !!programa.compra?.id);

export default function AjustarPlan({ programa, hoy, alCerrar, alGuardado }) {
  const { programas, reintentaCompras } = usePlan();
  const { store, setStore } = useAppState();
  const { avisa } = useAviso();
  const [paso, setPaso] = useState({ tipo: 'menu' });
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const cursor = cursorDePrograma(programa, store, hoy);
  const linea = useMemo(() => lineaDelPlan({ ...planConSuPuntero(programa, store), cursor }), [programa, store, cursor]);
  const seMueve = programa.kind !== 'weekly' && !!linea;
  const aqui = seMueve ? linea.pos : -1;
  const nombre = (pos) => nombreDeSemana(programa, linea, pos);
  const compra = programa.comprado ? programa.compra : null;
  // De cobros solo se habla en la web y a quien le tocan (`lib/etapa.js`). Con todo gratis, «Guardar» no pregunta nada y no hay nada que cancelar.
  const conCobros = useConCobros();
  const membresia = !__SIN_COBROS__ && conCobros && compra?.tipo === 'membresia' && compra.precio > 0;
  const seCobra = membresia && ['activa', 'gracia'].includes(compra.estado) && !compra.canceladaEn;
  // La de Apple se cancela en el iPhone: la app no puede hacerlo por él.
  const deApple = compra?.canal === 'apple';
  const cancelable = membresia && puedeCancelar({ ...compra, cancelada_en: compra.canceladaEn }) && !deApple;
  const hasta = compra?.periodoHasta ? fechaCorta(diaDe(compra.periodoHasta)) : null;

  // Con el sello de su plan y el motivo, como siempre (ver `selloDelPlan`).
  const ponPuntero = (nuevo) => setStore((e) => ({ ...e, [claveDeCursor(programa)]: { ...selloDelPlan(programa.phases, nuevo), motivo: 'atleta' } }));
  const vuelve = () => { setPaso({ tipo: 'menu' }); setError(''); };
  const conLoCambiado = conCambiosPendientes(programa, programas, store, hoy) ? ' Los entrenos que cambiaste de día vuelven al suyo.' : '';

  const mueve = (pos) => {
    const s = linea.semanas[pos];
    ponPuntero(moverPlanA(programa.phases, cursor, s.phase.id, s.week.num, hoy));
    alCerrar();
    avisa(`Ahora vas en ${nombre(pos)}`);
  };
  async function manda(hacer, listo, alListo) {
    setOcupado(true); setError('');
    try {
      await hacer();
      await reintentaCompras?.();
      alListo?.();
      alCerrar();
      avisa(listo);
    } catch (e) { setError(e.message || 'No se pudo. Revisa tu internet e inténtalo otra vez.'); setOcupado(false); }
  }
  const guarda = () => manda(() => guardaCompra(compra.id, true), 'Guardado. Sigue en Mi perfil, en Mis planes.', alGuardado);
  const cancela = __SIN_COBROS__ ? null : () => manda(() => cancelaMembresia(compra.id), hasta ? `Cancelada. La tienes hasta el ${hasta}` : 'Tu membresía quedó cancelada');

  if (paso.tipo === 'elige') {
    const grupos = programa.estructura === 'semanas' ? [{ id: 'todas', semanas: linea.semanas.map((s, pos) => ({ ...s, pos })) }]
      : programa.phases.map((f) => ({ id: f.id, nombre: f.name, color: f.color, semanas: linea.semanas.map((s, pos) => ({ ...s, pos })).filter((s) => s.phase.id === f.id) }));
    return (
      <HojaDeAbajo key="elige" titulo="¿A qué semana te mueves?" detalle={`Ahora vas en ${nombre(aqui)}.`} cerrar="Volver" onCerrar={vuelve}>
        <div style={{ height: 14 }} />
        {grupos.map((g) => {
          // Las semanas que la ventana de un plan comprado aún no abre no se ofrecen.
          const abiertas = g.semanas.filter((s) => !s.week.bloqueada);
          return abiertas.length > 0 && (
            <div key={g.id} role="group" aria-label={g.nombre ?? 'Semanas'} style={{ marginBottom: 12 }}>
              {g.nombre && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, fontWeight: 700, color: '#3A3F4A', marginBottom: 6 }}>
                  <i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 8, background: g.color || LT.blue, flexShrink: 0 }} />{g.nombre}
                </div>
              )}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {abiertas.map((s) => {
                  const suya = s.pos === aqui;
                  return (
                    <button
                      key={s.pos} type="button" disabled={suya} onClick={() => setPaso({ tipo: 'mover', pos: s.pos })} className={suya ? undefined : 'kp-press'}
                      aria-label={`${nombre(s.pos)}${suya ? ', donde vas' : ''}`}
                      style={{
                        width: 62, display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px 0', border: 'none', borderRadius: 14, fontFamily: FONT,
                        background: suya ? '#F2F3F7' : KP.blueSoft, color: suya ? '#B4BAC6' : KP.blue, cursor: suya ? 'default' : 'pointer', touchAction: 'manipulation',
                      }}
                    >
                      <span style={{ fontSize: 11.5, fontWeight: 700, opacity: 0.8 }}>Sem</span>
                      <span style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.1, ...NUM_STYLE }}>{programa.estructura === 'semanas' ? s.pos + 1 : s.week.num}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </HojaDeAbajo>
    );
  }

  const PREGUNTAS = {
    mover: () => ({ titulo: '¿Mover tu plan?', texto: `Pasas a ${nombre(paso.pos)}. Desde ahí avanza solo.${conLoCambiado}`, boton: 'Mover mi plan', hace: () => mueve(paso.pos) }),
    pausar: () => ({
      titulo: '¿Pausar tu plan?', texto: `No se salta ninguna semana.${conLoCambiado}`, boton: 'Pausar mi plan',
      hace: () => { ponPuntero(pausarPlan(cursor, hoy)); alCerrar(); avisa('Tu plan está en pausa'); },
    }),
    ...(__SIN_COBROS__ ? {} : {
      guardar: () => ({
        titulo: `¿Guardar ${programa.title}?`, texto: `Se sigue cobrando cada mes.${deApple ? ' Se cancela en tu iPhone: Ajustes, toca tu nombre y luego Suscripciones.' : ''}`, boton: 'Guardar', hace: guarda,
        enlace: cancelable ? { texto: 'Cancelar membresía', hace: () => setPaso({ tipo: 'cancelar' }) } : null,
      }),
      cancelar: () => ({ titulo: '¿Cancelar tu membresía?', texto: `No se vuelve a cobrar. La tienes hasta el ${hasta ?? 'fin de lo que pagaste'}.`, boton: 'Sí, cancelar', peligro: true, hace: cancela }),
    }),
  };
  if (PREGUNTAS[paso.tipo]) {
    const q = PREGUNTAS[paso.tipo]();
    return (
      <HojaDeAbajo key={paso.tipo} titulo={q.titulo} cerrar="Volver" onCerrar={ocupado ? () => {} : vuelve}>
        <p style={{ margin: '8px 0 16px', fontSize: 15, lineHeight: 1.5, color: '#3A3F4A' }}>{q.texto}</p>
        <Boton tipo={q.peligro ? 'peligro' : 'principal'} ancho cargando={ocupado} onClick={q.hace}>{q.boton}</Boton>
        {q.enlace && !ocupado && (
          <button
            type="button" onClick={q.enlace.hace}
            style={{ display: 'block', width: '100%', minHeight: 44, marginTop: 8, border: 'none', background: 'transparent', color: KP.blue, fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: 'pointer', touchAction: 'manipulation' }}
          >
            {q.enlace.texto}
          </button>
        )}
        {error && <p role="alert" style={{ margin: '12px 2px 0', fontSize: 14, fontWeight: 600, color: KP.danger }}>{error}</p>}
      </HojaDeAbajo>
    );
  }

  return (
    <HojaDeAbajo key="menu" titulo="Ajustar mi plan" onCerrar={alCerrar}>
      <div style={{ height: 6 }} />
      {seMueve && (
        <>
          {aqui > 0 && <FilaDeHoja icono={CornerUpLeft} texto="Regresar una semana" detalle={`Vuelves a ${nombre(aqui - 1)}`} onClick={() => setPaso({ tipo: 'mover', pos: aqui - 1 })} />}
          <FilaDeHoja icono={MapPin} texto="Moverme a otra semana" detalle="Tú eliges la semana" onClick={() => setPaso({ tipo: 'elige' })} />
          {linea.pausa
            ? <FilaDeHoja icono={Play} texto="Reanudar mi plan" detalle={`Sigues en ${nombre(aqui)}`} onClick={() => { ponPuntero(reanudarPlan(cursor, hoy)); alCerrar(); avisa(`Sigues en ${nombre(aqui)}`); }} />
            : <FilaDeHoja icono={Pause} tono="ambar" texto="Pausar mi plan" detalle="Hasta que lo reanudes" onClick={() => setPaso({ tipo: 'pausar' })} />}
        </>
      )}
      {compra?.id && <FilaDeHoja icono={Archive} tono="gris" separado={seMueve} texto="Guardar" detalle="Lo quitas de esta lista" deshabilitada={ocupado} onClick={() => (seCobra ? setPaso({ tipo: 'guardar' }) : guarda())} />}
      {!__SIN_COBROS__ && cancelable && <FilaDeHoja icono={X} tono="rojo" texto="Cancelar membresía" detalle={`Ya no se cobra.${hasta ? ` La tienes hasta el ${hasta}` : ''}`} deshabilitada={ocupado} onClick={() => setPaso({ tipo: 'cancelar' })} />}
      {error && <p role="alert" style={{ margin: '12px 2px 0', fontSize: 14, fontWeight: 600, color: KP.danger }}>{error}</p>}
    </HojaDeAbajo>
  );
}
