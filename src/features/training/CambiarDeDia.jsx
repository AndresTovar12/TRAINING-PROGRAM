import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Undo2 } from 'lucide-react';
import { Boton, HojaDeAbajo, FilaDeHoja } from '@/components/ui';
import CarruselDeSemanas from '@/components/CarruselDeSemanas';
import { useAviso } from '@/components/AvisoPasajero';
import { useAppState } from '@/contexts/AppStateContext';
import { usePlan } from '@/contexts/PlanContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { usePerfilDeLaVista } from '@/contexts/VistaContext';
import { BotonDeDia } from '@/features/training/home/TiraDeSemana';
import {
  claveDeDias, conCambioDeDia, diasPorQuitar, duenoDelPrograma, movimientoDeSesion, nombreCorto, planConSuPuntero, registrosDe, rolDelPrograma, semanaUnificada,
} from '@/lib/programas';
import { aFecha, cambioPara, diaConMes, diaYNumero, fechasDeSemana, lineaDelPlan, sesionEnElPlan, textoReprogramado } from '@/lib/cambiosDeDia';
import { diasEntre, lunesDe, sumaDias } from '@/lib/metricas/forma';
import { claveDeDia } from '@/lib/training-utils';
import { sinDuracion } from '@/lib/sesiones';
import { useDiaDeHoy } from '@/lib/useDiaDeHoy';
import { DENTRO } from '@/lib/capas';
import { FONT, KP, LT, NUM_STYLE, tipoDeSesion } from '@/lib/theme';

/* «CAMBIAR DE DÍA» (14 dic 2026, diseño https://claude.ai/artifact/JAKCM1LML16THWtVD1i5vp, tablero 3.3): la MISMA hoja en Home, Entrenar y Tu calendario. Mueve un solo
   entreno: se elige el día en la tira y se confirma con el botón; qué se puede y qué se guarda está en `lib/cambiosDeDia.js` y `lib/programas.js`. El proveedor va una vez, en `TrainingApp`, y quien quiera el enlace pregunta
   `puede(programa, id, dia)` y abre con `abre(...)`. */

const Ctx = createContext(null);
/** `{ puede(programa, id, dia?), abre({ programa, id, conAbrir? }) }`, o `null` donde no hay (páginas de prueba, la app de otra persona). */
// eslint-disable-next-line react-refresh/only-export-components
export const useCambiarDeDia = () => useContext(Ctx);

/** El calendario con la flecha (no está en lucide; mismo trazo). */
export function IconoCambiarDeDia({ size = 17 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M8 2v4M16 2v4M3 10h18M21 13V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7M16 19h6M19 16l3 3-3 3" />
    </svg>
  );
}

/** El enlace «Cambiar de día», debajo de los botones de un entreno. `blanco`: sobre la tarjeta azul de Home; si no, azul. `nombre`: de cuál, para el lector de pantalla. */
export function EnlaceCambiarDeDia({ onClick, nombre = '', blanco = false, estilo }) {
  return (
    <button
      type="button" onClick={onClick} data-recorrido="cambiar-de-dia" className="kp-press" aria-label={nombre ? `Cambiar de día: ${nombre}` : undefined}
      style={{
        alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 7, minHeight: 44, padding: '0 4px', border: 'none', background: 'transparent', cursor: 'pointer',
        fontFamily: FONT, fontSize: 14, fontWeight: 700, color: blanco ? 'rgba(255,255,255,0.9)' : KP.blue, touchAction: 'manipulation', ...estilo,
      }}
    >
      <IconoCambiarDeDia />Cambiar de día
    </button>
  );
}

/** `alAbrirEntreno({ programa, dia, sesion })`: «Abrir entreno», al día de esa sesión en Entrenar. */
export function CambiarDeDiaProvider({ alAbrirEntreno, children }) {
  const { programas, planLoading, planDeLaBase } = usePlan();
  const { store, setStore, loaded, confirmado } = useAppState();
  const { soloLectura } = usePerfilDeLaVista();
  const hoy = useDiaDeHoy();
  const [pedida, setPedida] = useState(null); // { programaId, id, conAbrir }
  const cierra = useCallback(() => setPedida(null), []);
  const deVerdad = useCallback((programa) => programas.find((p) => p.id === programa?.id) ?? null, [programas]);

  /* Si el plan se movió, se pausó o cambió (él, su coach o la IA), los cambios de día que ya no cuadran se quitan. Con el plan y el estado del servidor, nunca con la copia del
     teléfono: con un plan viejo parecería que no valen. */
  const porQuitar = useMemo(
    () => (planLoading || !planDeLaBase || !confirmado || soloLectura ? [] : diasPorQuitar(programas, store)),
    [programas, store, planLoading, planDeLaBase, confirmado, soloLectura],
  );
  useEffect(() => {
    if (!porQuitar.length) return;
    setStore((vivo) => porQuitar.reduce((e, { clave, llaves }) => (
      { ...e, [clave]: Object.fromEntries(Object.entries(e?.[clave] ?? {}).filter(([k]) => !llaves.includes(k))) }
    ), vivo));
  }, [porQuitar, setStore]);

  const valor = useMemo(() => (soloLectura || !loaded ? null : {
    puede: (programa, id, dia = null) => !!movimientoDeSesion(deVerdad(programa), store, id, { hoy, dia }),
    abre: ({ programa, id, conAbrir = false }) => setPedida({ programaId: programa.id, id, conAbrir }),
  }), [soloLectura, loaded, deVerdad, store, hoy]);

  const programa = pedida ? programas.find((p) => p.id === pedida.programaId) ?? null : null;
  return (
    <Ctx.Provider value={valor}>
      {children}
      {programa && (
        <HojaCambiarDeDia
          key={`${pedida.programaId}|${pedida.id}`} programa={programa} id={pedida.id} conAbrir={pedida.conAbrir} programas={programas} store={store} setStore={setStore} hoy={hoy}
          alCerrar={cierra} alAbrirEntreno={alAbrirEntreno}
        />
      )}
    </Ctx.Provider>
  );
}

function HojaCambiarDeDia({ programa, id, conAbrir, programas, store, setStore, hoy, alCerrar, alAbrirEntreno }) {
  const { coach } = usePalabras();
  const { avisa } = useAviso();
  const hoyTexto = claveDeDia(hoy);
  const sesion = useMemo(() => sesionEnElPlan(lineaDelPlan(planConSuPuntero(programa, store)), id), [programa, store, id]);
  const movimiento = useMemo(() => movimientoDeSesion(programa, store, id, { hoy }), [programa, store, id, hoy]);
  const llave = programa.llaveEstable ? programa.llaveEstable(id) : id;
  const guardado = store?.[claveDeDias(programa)]?.[llave] ?? null;
  const lunes = lunesDe(hoyTexto);
  const paginas = movimiento ? diasEntre(lunes, lunesDe(movimiento.hasta)) / 7 + 1 : 0;
  const [pagina, setPagina] = useState(() => (movimiento ? Math.max(0, diasEntre(lunes, lunesDe(movimiento.ahora)) / 7) : 0));
  // El día elegido en la tira (14 dic 2026, segunda vuelta): tocar un día solo lo elige; se mueve con el botón de abajo.
  const [elegido, setElegido] = useState(null);
  if (!sesion) return null;

  const ahora = movimiento?.ahora ?? (guardado && guardado.de === sesion.dia ? guardado.a : sesion.dia);
  const nombre = sinDuracion(sesion.day.name || '') || tipoDeSesion(sesion.day).label;
  const quien = nombreCorto(duenoDelPrograma(programa, coach)?.full_name) || (programa.comprado ? programa.title : `tu ${rolDelPrograma(programa)}`);
  const movida = ahora !== sesion.dia;
  const detalle = `De ${quien} · ${diaYNumero(ahora)}${movida ? ` · ${textoReprogramado(sesion.dia)}` : ''}`;
  // Reprogramado: se puede regresar a su día del plan mientras ese día no haya pasado (y se pueda mover).
  const puedeRegresar = movida && !!movimiento && sesion.dia >= movimiento.desde && sesion.dia <= movimiento.hasta;

  // Elegir su día original es regresarla: el botón y el aviso lo dicen así.
  const deVuelta = (dia) => dia === sesion.dia;
  const pasaA = (dia) => {
    const cambio = cambioPara(movimiento, dia);
    if (cambio === undefined) return;
    setStore((e) => conCambioDeDia(e, programa, id, cambio));
    alCerrar();
    avisa(`${deVuelta(dia) ? 'De vuelta' : 'Movido'} al ${diaConMes(dia)}`, { accion: { texto: 'Deshacer', alTocar: () => setStore((e) => conCambioDeDia(e, programa, id, guardado)) } });
  };

  // Una semana de la tira (`n`: 0 = esta): cada día con cuántos OTROS entrenos trae, de todos los programas.
  const semana = (n) => semanaUnificada(programas, store, { hoy: aFecha(sumaDias(lunes, 7 * n)), calendario: true }).map((d) => {
    const suyo = d.fecha === ahora;
    const puesto = elegido ? d.fecha === elegido : suyo;
    const otros = d.fuentes.filter((f) => !f.descanso && !(f.programa.id === programa.id && f.id === id)).length;
    const fuera = !suyo && (d.fecha < movimiento.desde || d.fecha > movimiento.hasta);
    return (
      <BotonDeDia
        key={d.fecha} corto={d.clave} numero={d.numero} puesto={puesto} esHoy={d.fecha === hoyTexto && !puesto} deshabilitado={fuera}
        puntos={Array.from({ length: Math.min(otros, 3) }, () => (fuera ? '#C2C7D0' : null))} onClick={() => setElegido(suyo ? null : d.fecha)}
        etiqueta={`${diaConMes(d.fecha)}${d.fecha === hoyTexto ? ', hoy' : ''}${suyo ? ': donde está' : ''}${d.fecha === elegido ? ': elegido' : ''}${otros ? `, ${otros} ${otros === 1 ? 'entreno' : 'entrenos'} más` : ''}`}
      />
    );
  });
  const flecha = (Icono, lado, hay) => (
    <span aria-hidden="true" style={{ position: 'absolute', [lado]: -4, top: 27, display: 'grid', color: '#8A909C', pointerEvents: 'none', zIndex: DENTRO.medio, opacity: hay ? 1 : 0, transition: 'opacity 200ms ease' }}>
      <Icono size={20} strokeWidth={2.8} />
    </span>
  );

  return (
    <HojaDeAbajo titulo={nombre} detalle={detalle} onCerrar={alCerrar}>
      {movida && movimiento && !puedeRegresar && (
        <p style={{ margin: '10px 2px 0', fontSize: 13, fontWeight: 500, color: LT.text2 }}>El {diaYNumero(sesion.dia)} ya pasó: no se puede regresar ahí.</p>
      )}
      {puedeRegresar && (
        <div style={{ marginTop: 10, boxShadow: 'inset 0 1px 0 #ECEEF2' }}>
          <FilaDeHoja icono={Undo2} texto={`Regresar al ${diaYNumero(sesion.dia)}`} detalle="Donde estaba en tu plan" onClick={() => pasaA(sesion.dia)} />
        </div>
      )}
      {conAbrir
        ? <div style={{ marginTop: puedeRegresar ? 0 : 10, boxShadow: puedeRegresar ? 'none' : 'inset 0 1px 0 #ECEEF2' }}><FilaDeHoja texto="Abrir entreno" onClick={() => { alCerrar(); alAbrirEntreno?.({ programa, dia: ahora, sesion: { ...sesion, id } }); }} /></div>
        : movimiento && <div aria-hidden="true" style={{ height: 1, background: '#ECEEF2', marginTop: 14 }} />}
      {movimiento && (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, margin: '16px 0 8px' }}>
            <span style={{ fontSize: 16, fontWeight: 700 }}>Cambiar de día</span>
            <span aria-live="polite" style={{ fontSize: 13.5, fontWeight: 600, color: LT.text2, ...NUM_STYLE }}>{pagina === 0 ? 'Esta semana' : fechasDeSemana(sumaDias(lunes, 7 * pagina))}</span>
          </div>
          <div className={paginas > 1 ? 'tira-que-se-asoma' : undefined} style={{ position: 'relative', padding: '0 16px' }}>
            {flecha(ChevronLeft, 'left', pagina > 0)}
            {flecha(ChevronRight, 'right', pagina < paginas - 1)}
            <CarruselDeSemanas
              cuantas={paginas} pagina={pagina} alCambiar={setPagina} dibuja={semana} cerca={2} sombra={0} etiquetaGeneral="A qué día"
              etiqueta={(n) => (n === 0 ? 'Esta semana' : fechasDeSemana(sumaDias(lunes, 7 * n)))} estiloPagina={{ display: 'flex', gap: 4, padding: '2px 0 12px' }}
            />
          </div>
          <p style={{ margin: '0 2px', fontSize: 13, fontWeight: 500, color: LT.text2 }}>Solo cambia este entreno. Tu plan sigue igual.</p>
          <Boton tipo={elegido ? 'principal' : 'secundario'} ancho deshabilitado={!elegido} onClick={() => pasaA(elegido)} estilo={{ marginTop: 14, height: 52 }}>
            {!elegido ? 'Elige un día' : `${deVuelta(elegido) ? 'Regresar' : 'Mover'} al ${diaConMes(elegido)}`}
          </Boton>
        </>
      )}
      {registrosDe(programa, store)[id]?.completed && <p style={{ margin: '14px 2px 0', fontSize: 13.5, fontWeight: 500, color: LT.text2 }}>Ya la hiciste. No se puede cambiar de día.</p>}
    </HojaDeAbajo>
  );
}
