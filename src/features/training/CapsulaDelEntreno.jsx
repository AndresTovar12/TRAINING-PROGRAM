import { useEffect, useMemo, useState } from 'react';
import { Flag, Pause, Play } from 'lucide-react';
import { FONT, NUM_STYLE } from '@/lib/theme';
import { Fijo } from '@/components/PantallaCompleta';
import { elEntrenoEnCurso } from '@/lib/entrenoEnCurso';
import { entrenoEnPausa, finalizaAMano, pasosDeLaSesion, pausaEntreno, reanudaEntreno, sesionEnBlanco, vistaDelEntreno } from '@/lib/entreno';
import { diaDeLaSesion } from '@/lib/entrenosDelPlan';
import { claveDeRegistro, escribeRegistro } from '@/lib/programas';
import { tiempoTotal } from '@/lib/entrenoDatos';
import { abreSesionHecha } from '@/lib/abreSesionHecha';
import { borraRecorrido } from '@/features/training/useRecorrido';
import { vibra } from '@/lib/avisosNativos';
import { useHayPantallaEncima } from '@/lib/pantallasEncima';
import { avisaAlRelojQueAcompana, terminaEnReloj } from '@/lib/relojApple';
import { idDeSesionDelReloj } from '@/lib/relojSinTelefono';
import { useAlDiaConElReloj } from '@/features/training/useAlDiaConElReloj';

/* LA CÁPSULA DEL ENTRENO EN CURSO (16 dic 2026, rediseño de «Entrenar», cambio 3; prototipo «N Cápsula, tal cual»: https://claude.ai/artifact/J93zDCYFTVFnXQRbrjaAZi).

   Con un entreno en curso (`inicio`, sin `fin` y sin `completed`; con dos, el del `inicio` más reciente: `elEntrenoEnCurso`) flota 12 px arriba de la barra de
   pestañas en toda pantalla que la lleva. Dentro de la guía o con una ficha abierta no se ve: esas van encima (capa «ventana»).
     · Corriendo: negra, punto verde que late, «EN CURSO» y el tiempo; «⏸ Pausar» y la bandera.
     · En pausa: ámbar, punto quieto, «EN PAUSA» y el tiempo congelado; «▶ Reanudar».
     · Tocar el texto y el tiempo abre la guía de esa sesión (como «Seguir» en Home).
     · La bandera abre un cuadro chico con «Finalizar y guardar», «Descartar entreno» y «Cancelar» (cambio 5): solo botones, sin pregunta.
   La pausa es la del entreno completo (`pausaEntreno` / `reanudaEntreno` en `lib/entreno.js`). */

export const ALTO_DE_LA_CAPSULA = 62;
/* Arriba de la barra de pestañas, 12 px. Se mide lo más alto de la barra: el botón redondo «Registrar» sobresale 18 px por encima de ella, con su aro blanco
   (17 dic 2026: en el iPhone la cápsula le tapaba la parte de arriba). Cambia con la zona de abajo del iPhone y el tamaño de letra. Sin barra, este respaldo. */
const RESPALDO = 'calc(max(10px, var(--zona-abajo)) + 90px + 12px)';
const ARO_DEL_PUNTO = 6;
function useEncimaDeLaBarra() {
  const [alto, setAlto] = useState(null);
  useEffect(() => {
    const barra = document.querySelector('[data-barra-de-la-app]');
    if (!barra) return undefined;
    const mide = () => {
      const punto = barra.querySelector('[data-recorrido="registrar"]');
      const arriba = Math.min(barra.getBoundingClientRect().top, punto ? punto.getBoundingClientRect().top - ARO_DEL_PUNTO : Infinity);
      setAlto(Math.max(0, barra.getBoundingClientRect().bottom - arriba));
    };
    mide();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(mide) : null;
    ro?.observe(barra);
    window.addEventListener('resize', mide);
    return () => { ro?.disconnect(); window.removeEventListener('resize', mide); };
  }, []);
  return alto ? `${Math.round(alto) + 12}px` : RESPALDO;
}

/* Mientras se ve la cápsula, los avisos pasajeros (uno de «Deshacer», uno de error) suben arriba de ella: antes salían encima y la tapaban (17 dic 2026). Lo leen en
   `AvisoPasajero` con `--sube-aviso`. */
function SubeLosAvisos({ encima }) {
  useEffect(() => {
    const raiz = document.documentElement.style;
    raiz.setProperty('--sube-aviso', `calc(${encima} + ${ALTO_DE_LA_CAPSULA}px + 10px)`);
    return () => raiz.removeProperty('--sube-aviso');
  }, [encima]);
  return null;
}

export default function CapsulaDelEntreno({ programas, store, setStore, alAbrir, oneRMs = {}, unidad = 'kg', salud = false, enFondo = false }) {
  const enCurso = useMemo(() => elEntrenoEnCurso(programas, store), [programas, store]);
  const [ahora, setAhora] = useState(() => Date.now());
  const [cuadro, setCuadro] = useState(false);
  const encima = useEncimaDeLaBarra();
  const dia = useMemo(() => (enCurso ? diaDeLaSesion(enCurso.programa, enCurso.id)?.dia ?? null : null), [enCurso]);
  const plan = useMemo(() => { try { return dia ? pasosDeLaSesion(dia) : null; } catch { return null; } }, [dia]);
  const entreno = enCurso?.registro?.entreno;
  const pausado = !!enCurso && entrenoEnPausa(entreno);
  useEffect(() => {
    if (!enCurso || pausado || enFondo) return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [enCurso, pausado, enFondo]);
  // Cómo conoce el reloj esta sesión: si la sigue llevando, lo que se haga ahí llega aquí, y lo de aquí (pausar, finalizar) allá (24 dic 2026).
  const idDelReloj = enCurso
    ? idDeSesionDelReloj(claveDeRegistro('wr:sessions', enCurso.programa), enCurso.programa?.llaveEstable ? enCurso.programa.llaveEstable(enCurso.id) : enCurso.id) : null;
  useAlDiaConElReloj({
    idDelReloj, dia, plan, registro: enCurso?.registro, escribe: (cambio) => escribeRegistro(setStore, enCurso.programa, enCurso.id, cambio), oneRMs, salud, unidad,
  });
  // Dentro de la guía, con una ficha abierta o con una hoja encima, no está (ni tapada: VoiceOver la encontraría detrás).
  const tapada = useHayPantallaEncima();
  // `enFondo`: un profesional en su panel (27 dic 2026). No se dibuja; solo mantiene al día lo que haga en el reloj.
  if (!enCurso || tapada || enFondo) return null;

  const { programa, id } = enCurso;
  const escribe = (cambio) => escribeRegistro(setStore, programa, id, cambio);
  // Sin tiempo que decir (pasó de 6 h, o no se sabe), nunca «0:00»: el avance, «7 de 18».
  const vista = vistaDelEntreno(plan, entreno, ahora);
  const tiempo = tiempoTotal(vista.transcurrido) ?? (vista.total > 0 ? `${Math.min(vista.hechos, vista.total)} de ${vista.total}` : '—');
  const alternaPausa = () => {
    vibra('listo');
    const t = Date.now();
    setAhora(t);
    escribe((prev) => ({ ...prev, entreno: (entrenoEnPausa(prev?.entreno) ? reanudaEntreno : pausaEntreno)(plan, prev?.entreno, t) }));
    avisaAlRelojQueAcompana({ sesion: idDelReloj, enPausa: !pausado, pausaMs: t });
  };
  // Lo mismo que «Finalizar y guardar» del «···»: guarda, y la página del entreno con su celebración. Estando en pausa, la pausa se cierra primero (`terminaEntreno`).
  // Sin actividad en más de 6 h, con la hora de su última actividad (`finalizaAMano`).
  const finaliza = () => {
    setCuadro(false);
    terminaEnReloj(idDelReloj, { siempre: true });
    borraRecorrido(id);
    escribe((prev) => finalizaAMano(prev, Date.now()));
    abreSesionHecha({ almacen: claveDeRegistro('wr:sessions', programa), id, recien: true });
  };
  // Lo mismo que «Empezar de nuevo», sin la pregunta: la sesión queda en blanco y no va a `anteriores` (nunca se terminó).
  const descarta = () => {
    setCuadro(false);
    terminaEnReloj(idDelReloj, { siempre: true });
    borraRecorrido(id);
    escribe((prev) => sesionEnBlanco(prev, { archiva: false }));
  };

  const fondo = pausado ? '#FFB547' : '#0E0F13';
  const tinta = pausado ? '#2B1A00' : '#fff';
  const fondoBoton = pausado ? '#2B1A00' : 'rgba(255,255,255,0.14)';
  const tintaBoton = pausado ? '#FFB547' : '#fff';
  const cambio = 'background-color 260ms ease, color 260ms ease';

  return (
    <>
      <Fijo
        capa="barra" data-barra-inferior data-capsula-del-entreno
        style={{
          left: 12, right: 12, bottom: encima, height: ALTO_DE_LA_CAPSULA, borderRadius: 31, padding: '0 8px 0 18px', boxSizing: 'border-box',
          display: 'flex', alignItems: 'center', gap: 8, background: fondo, color: tinta, boxShadow: '0 16px 34px rgba(17,19,24,0.28)', fontFamily: FONT, transition: cambio,
        }}
      >
        <button
          type="button" onClick={() => alAbrir(programa, id)} aria-label={`${pausado ? 'Entreno en pausa' : 'Entreno en curso'}, ${tiempo}. Abrir la guía`}
          style={{ flex: 1, minWidth: 0, height: '100%', border: 'none', background: 'transparent', color: 'inherit', textAlign: 'left', padding: 0, cursor: 'pointer', fontFamily: FONT, touchAction: 'manipulation' }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 800, letterSpacing: 0.3 }}>
            <i aria-hidden="true" className={pausado ? undefined : 'capsula-punto'} style={{ width: 8, height: 8, borderRadius: '50%', background: pausado ? '#2B1A00' : '#3DDC97', transition: cambio }} />
            {/* estilo-ok: «EN CURSO» / «EN PAUSA» van en mayúsculas, como en el prototipo elegido (16 dic 2026) */}
            {pausado ? 'EN PAUSA' : 'EN CURSO'}
          </span>
          <span style={{ display: 'block', fontSize: 21, fontWeight: 800, lineHeight: 1.1, marginTop: 1, ...NUM_STYLE }}>{tiempo}</span>
        </button>
        <button
          type="button" onClick={alternaPausa} aria-pressed={pausado} className="kp-press"
          style={{
            height: 44, padding: '0 16px', borderRadius: 22, border: 'none', background: fondoBoton, color: tintaBoton, display: 'inline-flex', alignItems: 'center', gap: 7,
            fontFamily: FONT, fontSize: 15, fontWeight: 800, cursor: 'pointer', flexShrink: 0, transition: cambio, touchAction: 'manipulation',
          }}
        >
          {pausado ? <Play size={14} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
          {pausado ? 'Reanudar' : 'Pausar'}
        </button>
        <button
          type="button" onClick={() => setCuadro(true)} aria-label="Finalizar el entreno" aria-haspopup="dialog" aria-expanded={cuadro} className="kp-press"
          style={{
            width: 44, height: 44, borderRadius: '50%', border: 'none', background: fondoBoton, color: tintaBoton, display: 'grid', placeItems: 'center',
            cursor: 'pointer', flexShrink: 0, transition: cambio, touchAction: 'manipulation',
          }}
        >
          <Flag size={18} strokeWidth={2.3} />
        </button>
      </Fijo>
      <SubeLosAvisos encima={encima} />
      {cuadro && enCurso && <CuadroDeFinalizar encima={encima} alFinalizar={finaliza} alDescartar={descarta} alCerrar={() => setCuadro(false)} />}
    </>
  );
}

/* EL CUADRO DE FINALIZAR (16 dic 2026, cambio 5): crece desde la bandera (abajo a la derecha). Solo botones, sin pregunta. Tocar fuera también cierra. */
function CuadroDeFinalizar({ encima, alFinalizar, alDescartar, alCerrar }) {
  useEffect(() => {
    const alTecla = (e) => { if (e.key === 'Escape') alCerrar(); };
    window.addEventListener('keydown', alTecla);
    return () => window.removeEventListener('keydown', alTecla);
  }, [alCerrar]);
  const boton = { width: '100%', border: 'none', borderRadius: 14, fontFamily: FONT, fontWeight: 800, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, touchAction: 'manipulation' };
  return (
    <Fijo capa="lista" style={{ inset: 0 }} onClick={alCerrar}>
      <div
        role="dialog" aria-label="Finalizar el entreno" className="cuadro-de-finalizar" onClick={(e) => e.stopPropagation()}
        style={{
          position: 'absolute', right: 12, bottom: `calc(${encima} + ${ALTO_DE_LA_CAPSULA}px + 8px)`, width: 228, borderRadius: 20, padding: 8, boxSizing: 'border-box',
          background: '#fff', boxShadow: '0 18px 44px rgba(17,19,24,0.22)', display: 'flex', flexDirection: 'column', gap: 6, transformOrigin: '100% 100%',
        }}
      >
        <button type="button" onClick={alFinalizar} className="kp-press" style={{ ...boton, height: 50, background: '#1E40E0', color: '#fff', fontSize: 15.5 }}>
          <Flag size={17} strokeWidth={2.4} /> Finalizar y guardar
        </button>
        <button type="button" onClick={alDescartar} className="kp-press" style={{ ...boton, height: 46, background: '#FDECEC', color: '#C62828', fontSize: 15 }}>
          Descartar entreno
        </button>
        <button type="button" onClick={alCerrar} className="kp-press" style={{ ...boton, height: 42, background: 'transparent', color: '#6B7280', fontSize: 15, fontWeight: 700 }}>
          Cancelar
        </button>
      </div>
    </Fijo>
  );
}
