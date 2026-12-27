import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowDown, ArrowUp, Check, ChevronRight, ExternalLink, Eye, Heart, Loader2, Watch } from 'lucide-react';
import { FONT, KP } from '@/lib/theme';
import { botonPrimario, botonSecundario, enlace, subtitulo, titulo } from '@/features/inicio/estilos';
import { pideSalud, revisaPermiso, saludDisponible } from '@/lib/saludDelTelefono';
import { anotaDiagnosticoSalud } from '@/lib/diagnosticoSalud';
import { conFallo } from '@/lib/saludPermiso';
import { conectaEnLaCuenta, useReloj } from '@/lib/relojConectado';
import { traeDelReloj, traeLoDeAntes } from '@/lib/sincronizaSalud';
import {
  Beneficio, Beneficios, Consejo, EstilosDelReloj, IconoGrande, PASOS_DE_LA_APP_WATCH, PASOS_DE_SALUD, PasosApp, Pista, RelojDibujado,
} from './piezas';
import ConectandoSalud, { CuadroDeSalud } from './ConectandoSalud';
import { PreguntaAccesoIA, faltaElAccesoIA } from '@/features/ia/AccesoIA';
import { useAuth } from '@/contexts/AuthContext';
import PantallaCompleta from '@/components/PantallaCompleta';

/* CONECTAR EL APPLE WATCH (fase 5, 29 oct 2026; textos y recorrido del prototipo aprobado, artifact 1kttQGTS8apYoeDH2JVcoo).

   Un solo «Conectar Apple Watch» que pide TODO junto, una vez, en el iPhone (leer y escribir: el reloj ya no pregunta). La pantalla dice antes qué
   datos se leen, se guardan y ve su coach. Después, «Conectando tu Apple Watch…» dura lo que tardan las dos revisiones de `revisaPermiso`, y sale:
     · «Apple Salud conectada»: se guarda la conexión en la cuenta (`conectado_en` = ahora) y, en segundo plano, se trae lo nuevo y lo de antes (solo para las cuentas).
       26 NOV 2026 (Mariane: todo encendido en Salud y «No pudimos leer nada»): se conecta con el permiso de ESCRIBIR entrenos, que iOS sí confirma. Si no se
       pudo leer nada (sin pasos, pulso, sueño ni entrenos), se conecta igual (ver `lib/saludPermiso.js`).
     · «No pudimos leer nada»: SOLO si no dio permiso de escribir y fuera del inicio (en el inicio: «Continúa con tu registro», y sigue). Cómo encenderlo en Salud, «Abrir Salud» y «Ya lo encendí, revisar otra vez».
     · «No se pudo revisar Salud»: si algo falló con error (no por permiso): la revisión, la hoja del iPhone (`pideSalud`) o guardar la conexión
       (`conectaEnLaCuenta`; entonces dice «No se pudo guardar tu conexión. Revisa tu internet…»). «Intentar otra vez» vuelve a pedir la hoja solo si fue ella.
     Cada intento deja su diagnóstico en `diagnosticos_salud` (`lib/diagnosticoSalud.js`): el administrador lo ve con `ver_atleta`.
     · «Falta un paso»: solo con reloj emparejado y SIN la app del reloj instalada.
   Sin reloj emparejado la misma pantalla se llama «Conecta Apple Salud».

   Quien la abre decide qué decir al terminar (`ConectaRelojGlobal`, el inicio de cuenta). `reconectar`: la conexión ya está en la cuenta y falta este
   iPhone (solo se pide el permiso otra vez; la fecha no cambia). `empezar`: 'intro' (la pantalla de arriba) o 'pedir' (el inicio de cuenta ya la enseñó).
   `alTerminar(como)`: 'conectado' | 'no' (cerró sin conectar).

   `enInicio` (1 nov 2026, maqueta LLmh1vBB4MNjVHYvzVA3ym): lo abre el inicio de cuenta, donde Salud y el Apple Watch van en pantallas aparte. Entonces «Conectando
   Apple Salud…» es siempre el corazón y trae una barra y cuatro renglones. REGLA: ninguno avanza por tiempo; cada uno se marca cuando termina la llamada real:
     1. «Permiso del iPhone»                    `pideSalud()`                                  → «Dado»
     2. «Leer y escribir en Salud»              `revisaPermiso()` con `ok` + `conectaEnLaCuenta()` → «Revisado» (sin permiso de escribir: «No pudimos leer nada»)
     3. «Tus entrenos de los últimos 12 meses»  `traeLoDeAntes` (a la vista, con su `alAvance`)  → «12 de 48», luego «48 entrenos» o «No hay»
     4. «Tu sueño y tu pulso en reposo»          leer la recuperación + `guardaPrevias`         → «N días» o «No hay»
   Si ya se había traído antes (`detalle.previas`), el 3 y el 4 dicen «Ya estaban»; si fallan, «Se intenta después» y el flujo sigue. La barra es la suma real
   (renglones hechos + la fracción del 3) ÷ 4. Si el 3 y el 4 tardan más de 8 s sale «Continuar»: la lectura sigue en segundo plano (`traeLoDeAntes` no depende de
   esta pantalla). Al terminar, 1.5 s en verde («Apple Salud conectada») y pasa sola. Las ÚNICAS esperas son esas dos. No hay pantalla «Listo» ni «Falta un paso»:
   el reloj tiene su propio paso en el inicio (`TuReloj`). `traeDelReloj` (lo nuevo desde que conecta) sigue callado, en segundo plano. */

/* EL PERMISO DE LA IA DEL COACH (27 dic 2026, aprobado por Andrés): ya cerrada la ventana del iPhone y guardada la conexión, sale `PreguntaAccesoIA` y todo espera su respuesta.
   Dentro y fuera del inicio, también al volver a conectar. No sale si no conectó Salud, si ya lo permitió, si no se pudo leer o si es coach. */

const CONECTADA = 'Tus entrenos se sincronizarán automáticamente.';
const VERDE_MS = 1500;   // la pantalla verde antes de pasar sola
const CONTINUAR_MS = 8000; // tras esto, si el 3 y el 4 siguen, aparece «Continuar»
const TITULOS = ['Permiso del iPhone', 'Leer y escribir en Salud', 'Tus entrenos de los últimos 12 meses', 'Tu sueño y tu pulso en reposo'];
const FILAS_NUEVAS = () => TITULOS.map((t, i) => ({ t, estado: i === 0 ? 'va' : 'espera', der: '' }));
const entrenosDicho = (n) => (n > 0 ? `${n} ${n === 1 ? 'entreno' : 'entrenos'}` : 'No hay');
const diasDicho = (n) => (n > 0 ? `${n} ${n === 1 ? 'día' : 'días'}` : 'No hay');

/** LA PANTALLA ANTES DE LA VENTANA DE SALUD (26 dic 2026, encargo App Store): qué se lee, qué se guarda y qué ve su coach. No dice qué tocar en la ventana del iPhone ni ofrece
    salirse: quien no quiera compartir lo rechaza ahí (regla 5.1.1 de Apple). La misma en el inicio de cuenta y fuera de él; con Apple Watch emparejado cambian el dibujo y el
    título (en el inicio no: ahí el reloj tiene su propio paso, `TuReloj`). */
export function CuerpoDeConectar({ emparejado = false, compu = false }) {
  return (
    <>
      <EstilosDelReloj />
      <div style={{ display: 'grid', placeItems: 'center', margin: '4px 0 6px' }}>
        {emparejado
          ? <RelojDibujado modo="entreno" titulo="Back Squat" tiempo="12:41" detalle="Serie 2 de 4 · 100 kg" pulso={128} />
          : <CuadroDeSalud />}
      </div>
      <h1 style={titulo(compu)}>{emparejado ? 'Conecta tu Apple Watch' : 'Conecta Apple Salud'}</h1>
      <p style={subtitulo}>Sincroniza tus entrenos y tus datos de salud con Training Lab.</p>
      <Beneficios>
        <Beneficio Icono={ArrowDown} titulo="Datos que leeremos" texto="Entrenos de otras apps, sueño y pulso en reposo." />
        <Beneficio Icono={ArrowUp} titulo="Datos que guardaremos" texto="Los entrenos que registres en Training Lab." />
        <Beneficio Icono={Eye} titulo="Datos visibles para tu coach" texto="Tus entrenos, tu pulso y tu recuperación." />
      </Beneficios>
      <Pista><b style={{ color: KP.ink }}>Elige los datos que quieres compartir.</b> Puedes cambiar los permisos en cualquier momento desde la app Salud.</Pista>
    </>
  );
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export default function ConectaReloj({ reconectar = false, empezar = 'intro', enInicio = false, alTerminar }) {
  const { reloj } = useReloj();
  const { profile } = useAuth();
  const emparejado = !!reloj.emparejado;
  // En el inicio de cuenta no hay pantalla de arriba (ya la enseñó el paso) ni «pidiendo»: el «Conectando» con sus renglones es lo primero que se ve, y el renglón
  // «Permiso del iPhone» gira mientras sale la hoja del iPhone.
  const [paso, setPaso] = useState(empezar === 'intro' ? 'intro' : enInicio ? 'buscando' : 'pidiendo');
  const [rapido, setRapido] = useState(false); // «Revisando el permiso…» (al revisar otra vez o al volver a conectar)
  const [avance, setAvance] = useState({ texto: 'Un momento', pct: 0 });
  const [reintentos, setReintentos] = useState(0);
  const [fallo, setFallo] = useState(null); // en «No se pudo revisar»: 'guardar' si se cayó al guardar la conexión (ya había permiso); si no, null
  const origen = useRef(enInicio ? 'inicio' : 'conectar'); // para el diagnóstico: de dónde vino este intento
  // Solo en el inicio: los cuatro renglones, cuánto lleva el 3 (0 a 1), si ya terminó todo (verde) y si ya toca «Continuar».
  const [filas, setFilas] = useState(FILAS_NUEVAS);
  const [fraccion, setFraccion] = useState(0);
  const [verde, setVerde] = useState(false);
  const [puedeSeguir, setPuedeSeguir] = useState(false);
  const vivo = useRef(true);
  const cerrada = useRef(false);   // «Continuar» ya cerró esta pantalla: lo que termine después no vuelve a avisar
  const pidioListo = useRef(false); // `pideSalud()` ya terminó una vez: «otra vez» ya no vuelve a pedir (si falló, sí)
  const temporizadores = useRef([]);
  const [contesta, setContesta] = useState(null); // la pregunta de la IA está abierta: lo que hay que llamar cuando conteste
  useEffect(() => () => { vivo.current = false; temporizadores.current.forEach(clearTimeout); }, []);

  const termina = (como) => { if (cerrada.current) return; cerrada.current = true; alTerminar?.(como); };
  async function preguntaPorLaIA() {
    if (profile?.role === 'admin' || !(await faltaElAccesoIA().catch(() => false)) || !vivo.current) return;
    await new Promise((sigue) => setContesta(() => sigue));
    if (vivo.current) setContesta(null);
  }
  const marca = (i, parche) => setFilas((fs) => fs.map((f, k) => (k === i ? { ...f, ...parche } : f)));

  /* EL «CONECTANDO» DEL INICIO: cada renglón se marca cuando termina su llamada, nunca por tiempo (ver el comentario de arriba). */
  async function revisaEnInicio({ pedir }) {
    setFallo(null);
    setFilas(FILAS_NUEVAS());
    setFraccion(0);
    setPuedeSeguir(false);
    setPaso('buscando');
    // En qué llamada va (para el diagnóstico si se cae) y lo que ya contestó `revisaPermiso`.
    let etapa = 'pideSalud';
    let r = null;
    try {
      if (pedir) { await pideSalud(); pidioListo.current = true; }
      if (!vivo.current) return;
      marca(0, { estado: 'hecho', der: 'Dado' });
      marca(1, { estado: 'va' });
      etapa = 'revisaPermiso';
      r = await revisaPermiso();
      if (r.noSePudoRevisar || !r.ok) anotaDiagnosticoSalud(r, origen.current);
      if (!vivo.current) return;
      if (r.noSePudoRevisar) { setPaso('noRevisa'); return; }
      if (!r.ok) { setPaso('no'); return; }
      etapa = 'conectaEnLaCuenta';
      await conectaEnLaCuenta();
      anotaDiagnosticoSalud(r, origen.current);
      etapa = null; // ya conectó: lo que sigue (leer lo de antes) no bloquea
      if (!vivo.current) return;
      marca(1, { estado: 'hecho', der: 'Revisado' });
      // Lo nuevo (desde que conecta), callado y a la vez: no tiene renglón.
      traeDelReloj().catch(() => {});
      await preguntaPorLaIA();
      if (!vivo.current) return;
      marca(2, { estado: 'va' });
      // Si el 3 y el 4 tardan, a los 8 s aparece «Continuar». La lectura NO depende de esta pantalla: sigue sola en segundo plano.
      const aviso = setTimeout(() => { if (vivo.current) setPuedeSeguir(true); }, CONTINUAR_MS);
      temporizadores.current.push(aviso);
      const lectura = await traeLoDeAntes({
        alAvance: (v) => {
          if (!vivo.current) return;
          if (v.fase === 'entrenos') { marca(2, { estado: 'va', der: v.total ? `${v.hechos} de ${v.total}` : '' }); setFraccion(v.total ? v.hechos / v.total : 0); return; }
          // Ya se leyeron todos los entrenos: el 3 está hecho y empieza el 4 (sueño y pulso en reposo).
          marca(2, { estado: 'hecho', der: entrenosDicho(v.hechos) });
          marca(3, { estado: 'va' });
          setFraccion(0);
        },
      });
      clearTimeout(aviso);
      if (!vivo.current) return;
      setFraccion(0);
      setPuedeSeguir(false);
      if (lectura.estado === 'ya') {
        marca(2, { estado: 'hecho', der: 'Ya estaban' });
        marca(3, { estado: 'hecho', der: 'Ya estaban' });
      } else if (lectura.estado === 'listo') {
        marca(2, { estado: 'hecho', der: entrenosDicho(lectura.entrenos) });
        marca(3, { estado: 'hecho', der: diasDicho(lectura.dias) });
      } else {
        // No bloquea: el renglón que no terminó dice «Se intenta después» y `traeLoDeAntes` vuelve a intentar la próxima vez que se abra la app.
        if (lectura.entrenos != null) marca(2, { estado: 'hecho', der: entrenosDicho(lectura.entrenos) }); else marca(2, { estado: 'despues', der: 'Se intenta después' });
        marca(3, { estado: 'despues', der: 'Se intenta después' });
      }
      setVerde(true);
      const pasa = setTimeout(() => { if (vivo.current) termina('conectado'); }, VERDE_MS);
      temporizadores.current.push(pasa);
    } catch (e) {
      cayo(etapa, r, e);
    }
  }

  /* SE CAYÓ UNA LLAMADA (26 nov 2026). Antes todo error terminaba en «No pudimos leer nada» y sus pasos de un permiso apagado, que no era lo que pasó, y sin
     diagnóstico. Ahora: «No se pudo revisar Salud» («No se pudo guardar tu conexión…» si ya había permiso y falló `conectaEnLaCuenta`, casi siempre sin
     internet) y una fila en el diagnóstico con la etapa y el error. Si ya se había conectado (`etapa` null), lo que falló fue leer lo de antes: no bloquea. */
  function cayo(etapa, r, e) {
    if (etapa === null) {
      if (!vivo.current) return;
      marca(2, { estado: 'despues', der: 'Se intenta después' });
      marca(3, { estado: 'despues', der: 'Se intenta después' });
      setVerde(true);
      const pasa = setTimeout(() => { if (vivo.current) termina('conectado'); }, VERDE_MS);
      temporizadores.current.push(pasa);
      return;
    }
    anotaDiagnosticoSalud(conFallo(r, etapa, e), origen.current);
    if (!vivo.current) return;
    setFallo(etapa === 'conectaEnLaCuenta' ? 'guardar' : null);
    setPaso('noRevisa');
  }

  // La revisión del permiso y, si dio permiso de escribir, la conexión en la cuenta. `pedir`: antes sale la hoja del iPhone.
  async function revisa({ pedir }) {
    if (enInicio) { await revisaEnInicio({ pedir }); return; }
    setFallo(null);
    let etapa = 'pideSalud';
    let r = null;
    try {
      if (pedir) { await pideSalud(); pidioListo.current = true; }
      if (!vivo.current) return;
      setPaso('buscando');
      setAvance({ texto: 'Revisando que el iPhone dio permiso', pct: 45 });
      etapa = 'revisaPermiso';
      [r] = await Promise.all([revisaPermiso(), espera(pedir && !reconectar ? 900 : 700)]);
      if (r.noSePudoRevisar || !r.ok) anotaDiagnosticoSalud(r, origen.current);
      if (!vivo.current) return;
      setAvance({ texto: 'Listo', pct: 100 });
      await espera(300);
      if (r.noSePudoRevisar) { setPaso('noRevisa'); return; }
      if (!r.ok) { setPaso('no'); return; }
      etapa = 'conectaEnLaCuenta';
      await conectaEnLaCuenta();
      anotaDiagnosticoSalud(r, origen.current);
      // Lo nuevo y, después, lo de antes (solo para las cuentas), en segundo plano: la persona ya ve «Listo».
      traeDelReloj().catch(() => {}).finally(() => traeLoDeAntes());
      await preguntaPorLaIA();
      if (!vivo.current) return;
      if (reconectar) { termina('conectado'); return; }
      setPaso('listo');
    } catch (e) {
      cayo(etapa, r, e);
    }
  }

  // El inicio de cuenta ya enseñó la pantalla de arriba: se pide en cuanto se abre. Volver a conectar también va directo.
  const arrancado = useRef(false);
  useEffect(() => {
    if (empezar === 'intro' || arrancado.current) return;
    arrancado.current = true;
    setRapido(reconectar);
    revisa({ pedir: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const conectar = () => { origen.current = 'conectar'; setPaso('pidiendo'); revisa({ pedir: true }); };
  // Si la hoja del iPhone nunca llegó a contestarse (`pideSalud` falló), «otra vez» la vuelve a pedir; si ya se contestó (falló guardar, o negó), solo revisa
  // y guarda otra vez.
  const otraVez = () => { origen.current = 'otra_vez'; setReintentos((n) => n + 1); setRapido(true); revisa({ pedir: !pidioListo.current }); };
  const fin = () => {
    // Con reloj emparejado y sin la app del reloj: «Falta un paso». Con el modo de prueba nunca (no hay reloj de verdad).
    if (paso === 'listo' && emparejado && !reloj.instalada && !reloj.prueba) { setPaso('instala'); return; }
    termina('conectado');
  };

  let cuerpo;
  let pie;
  if (paso === 'intro' || paso === 'pidiendo') {
    cuerpo = <CuerpoDeConectar emparejado={emparejado} />;
    pie = (
      <button type="button" className="kp-press" onClick={conectar} disabled={paso === 'pidiendo' || !saludDisponible()} style={botonPrimario(paso === 'pidiendo')}>
        {paso === 'pidiendo' ? <Loader2 size={18} className="spin" /> : 'Continuar'}
      </button>
    );
  } else if (paso === 'buscando' && enInicio) {
    // La barra es la suma real: los renglones hechos (o que se dejaron para después) más la fracción del 3, entre 4.
    const hechas = filas.filter((f) => f.estado === 'hecho' || f.estado === 'despues').length;
    const sumado = verde ? 100 : Math.min(100, ((hechas + (filas[2].estado === 'va' ? fraccion : 0)) / filas.length) * 100);
    cuerpo = (
      <ConectandoSalud
        titulo={verde ? 'Apple Salud conectada' : 'Conectando Apple Salud…'}
        sub={verde ? CONECTADA : 'Cada paso se marca cuando de verdad termina.'}
        filas={filas} avance={sumado} verde={verde}
        nota={puedeSeguir && !verde ? 'Sigue leyendo mientras usas la app.' : ''}
      />
    );
    if (puedeSeguir && !verde) pie = <button type="button" className="kp-press" onClick={() => termina('conectado')} style={botonPrimario()}>Continuar</button>;
  } else if (paso === 'buscando') {
    cuerpo = (
      <div role="status" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '0 6px 40px' }}>
        <EstilosDelReloj />
        {/* El reloj girando solo si hay un Apple Watch; sin reloj, el corazón de Salud (antes salía el reloj aunque no hubiera ninguno). */}
        {emparejado ? <RelojDibujado modo="sync" /> : <CuadroDeSalud />}
        <h2 style={{ margin: '26px 0 6px', font: `800 22px/1.2 ${FONT}`, letterSpacing: -0.3, color: KP.ink }}>{rapido ? 'Revisando el permiso…' : emparejado ? 'Conectando tu Apple Watch…' : 'Conectando Apple Salud…'}</h2>
        <p style={{ margin: 0, fontSize: 15, color: KP.ink2, fontWeight: 500 }}>{avance.texto}</p>
        <div aria-hidden="true" style={{ width: 200, height: 6, borderRadius: 9, background: '#EBEDF1', overflow: 'hidden', marginTop: 20 }}>
          <i style={{ display: 'block', height: '100%', width: `${avance.pct}%`, borderRadius: 9, background: KP.blue, transition: 'width .25s linear' }} />
        </div>
      </div>
    );
  } else if (paso === 'no' && enInicio) {
    cuerpo = (
      <div role="status" style={{ flex: 1, display: 'grid', placeContent: 'center', justifyItems: 'center', textAlign: 'center', gap: 10 }}>
        <IconoGrande tono="azul" Icono={ChevronRight} />
        <h1 style={{ ...titulo(false), margin: 0 }}>Continúa con tu registro</h1>
        <p style={{ ...subtitulo, margin: 0 }}>Puedes conectar Apple Salud más adelante desde Mi perfil.</p>
      </div>
    );
    pie = <button type="button" className="kp-press" onClick={() => termina('no')} style={botonPrimario()}>Continuar</button>;
  } else if (paso === 'no') {
    cuerpo = (
      <>
        <IconoGrande tono="ambar" Icono={AlertTriangle} />
        <h1 style={titulo(false)}>No pudimos leer nada</h1>
        <p style={subtitulo}>Casi siempre es un permiso apagado. El iPhone ya no vuelve a preguntar, así que se enciende en Salud:</p>
        <PasosApp pasos={PASOS_DE_SALUD('Toca «Activar todas»')} />
        {reintentos > 0 && <Consejo><b style={{ color: KP.ink }}>Seguimos sin poder leer.</b> Revisa que Training Lab tenga todo encendido en Salud.</Consejo>}
      </>
    );
    pie = (
      <>
        <button type="button" className="kp-press" onClick={() => { window.location.href = 'x-apple-health://'; }} style={botonPrimario()}><ExternalLink size={19} />Abrir Salud</button>
        <button type="button" className="kp-press" onClick={otraVez} style={{ ...botonSecundario, border: 'none', background: '#EBEDF1', marginTop: 6 }}>Ya lo encendí, revisar otra vez</button>
        <button type="button" onClick={() => termina('no')} style={enlace}>Ahora no</button>
      </>
    );
  } else if (paso === 'noRevisa') {
    cuerpo = (
      <>
        <IconoGrande tono="ambar" Icono={AlertTriangle} />
        <h1 style={titulo(false)}>No se pudo revisar Salud</h1>
        <p style={subtitulo}>{fallo === 'guardar' ? 'No se pudo guardar tu conexión. Revisa tu internet e inténtalo otra vez.' : 'Inténtalo otra vez.'}</p>
      </>
    );
    pie = (
      <>
        <button type="button" className="kp-press" onClick={otraVez} style={botonPrimario()}>Intentar otra vez</button>
        <button type="button" onClick={() => termina('no')} style={enlace}>Ahora no</button>
      </>
    );
  } else if (paso === 'listo') {
    cuerpo = emparejado ? (
      <>
        <IconoGrande tono="ok" Icono={Check} />
        <h1 style={titulo(false)}>Apple Salud conectada</h1>
        <p style={subtitulo}>{CONECTADA}</p>
        <Consejo><b style={{ color: KP.ink }}>Empieza tu próximo entreno en Training Lab</b> y tu reloj se abre solo para medir tu pulso.</Consejo>
        <LoQueVaALlegar />
      </>
    ) : (
      <>
        <IconoGrande tono="azul" Icono={Heart} />
        <h1 style={titulo(false)}>Apple Salud conectada</h1>
        <p style={subtitulo}>{CONECTADA}</p>
        <Consejo><b style={{ color: KP.ink }}>¿Compras un Apple Watch después?</b> Sus entrenos entran solos, sin volver a conectar nada.</Consejo>
      </>
    );
    pie = <button type="button" className="kp-press" onClick={fin} style={botonPrimario()}>Listo</button>;
  } else if (paso === 'instala') {
    cuerpo = (
      <>
        <IconoGrande tono="azul" Icono={Watch} />
        <h1 style={titulo(false)}>Falta un paso</h1>
        <p style={subtitulo}>Training Lab no está en tu reloj. Sin ella, tu reloj no se abre solo al entrenar ni mide tu pulso en vivo.</p>
        <PasosApp pasos={[['Abre la app Watch del iPhone'], ...PASOS_DE_LA_APP_WATCH.slice(1)]} />
        <Consejo>Tus entrenos de Salud ya están conectados. Esto es solo para el reloj.</Consejo>
      </>
    );
    pie = (
      <>
        <button type="button" className="kp-press" onClick={() => { window.location.href = 'itms-watchs://'; }} style={botonPrimario()}><ExternalLink size={19} />Abrir la app Watch</button>
        <button type="button" onClick={() => termina('conectado')} style={enlace}>Después</button>
      </>
    );
  }

  return createPortal(
    <PantallaCompleta capa="ventana" zonas="ninguna" role="dialog" aria-modal="true" aria-label={emparejado && !enInicio ? 'Conecta tu Apple Watch' : 'Conecta Apple Salud'} style={{ background: KP.surface, fontFamily: FONT, display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <div style={{ width: '100%', maxWidth: 520, margin: '0 auto', flex: 1, display: 'flex', flexDirection: 'column', padding: 'calc(10px + var(--zona-arriba)) 20px 0', boxSizing: 'border-box' }}>
          <div style={{ minHeight: 44 }} />
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>{cuerpo}</div>
          {pie && <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '18px 0 calc(16px + var(--zona-abajo))' }}>{pie}</div>}
        </div>
      </div>
      {contesta && <PreguntaAccesoIA alContestar={contesta} />}
      <style>{'.spin{animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}'}</style>
    </PantallaCompleta>,
    document.body,
  );
}

/** «Lo que va a llegar desde hoy»: lo que se sabe que sí llega (todo, si dio «Activar todas»; de la lectura iOS no dice nada, así que no se pinta apagado). */
function LoQueVaALlegar() {
  const filas = [
    ['Entrenos', 'Desde que conectaste, en cuanto haya uno'],
    ['Pulso', 'En cada entreno'],
    ['Ruta', 'En los entrenos al aire libre'],
    ['Recuperación', 'Pulso en reposo y variabilidad, cada día'],
    ['Sueño', 'Cada noche que duermas con él'],
    ['Tu reloj guarda tus entrenos', 'Así mide tu pulso cuando entrenas aquí'],
  ];
  return (
    <>
      <h2 style={{ margin: '4px 4px 8px', fontSize: 16, fontWeight: 700, color: KP.ink }}>Lo que va a llegar desde hoy</h2>
      <div style={{ background: '#fff', borderRadius: 18, boxShadow: `0 0 0 1.5px ${KP.lineHi}`, overflow: 'hidden', marginBottom: 6 }}>
        {filas.map(([t, d]) => (
          <div key={t} className="ui-fila" style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 58, padding: '10px 16px' }}>
            <span style={{ width: 26, height: 26, borderRadius: '50%', background: KP.mintSoft, color: KP.mint, display: 'grid', placeItems: 'center', flex: 'none' }}><Check size={15} strokeWidth={2.6} /></span>
            <span style={{ minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15.5, fontWeight: 600, color: KP.ink }}>{t}</span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 500, color: KP.ink2, marginTop: 2 }}>{d}</span>
            </span>
          </div>
        ))}
      </div>
    </>
  );
}
