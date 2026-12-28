import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '@/contexts/AuthContext';
import PantallaCompleta from '@/components/PantallaCompleta';
import { FONT, KP } from '@/lib/theme';
import { guardaModo, leeModo } from '@/lib/modo';

/* MODO COACH Y MODO ATLETA (27 dic 2026, encargo «Modo atleta y recorridos»; docs/modo-atleta.md). Una sola cuenta de profesional para crear y para entrenar: el control
   «Coach / Atleta» del menú de su foto cambia entre su panel y la app del atleta completa, con su misma cuenta y guardando de verdad. Su `role` no cambia nunca.

   Un atleta no tiene este proveedor: `useModo()` le contesta que está en modo atleta y que no hay de dónde cambiar.
   La pantalla azul dice «Modo atleta» o «Modo coach» 1.15 s; lo de abajo cambia a los 420 ms, cuando ya está tapado. */

const Ctx = createContext(null);
const SIN_MODOS = { modo: 'atleta', conModos: false, destino: null, cambia: () => {} };

const CAMBIA_A_LOS_MS = 420;
const DURA_MS = 1150;

export function ModoProvider({ usuario, children }) {
  const [modo, setModo] = useState(() => leeModo(usuario));
  // A dónde ir dentro del modo al que se entra: `{ tab, … , vez }`. `vez` cambia siempre, para que pedir lo mismo dos veces cuente.
  const [destino, setDestino] = useState(null);
  const [pasando, setPasando] = useState(null); // el modo al que se va, mientras se ve la pantalla azul
  const relojes = useRef([]);
  useEffect(() => () => relojes.current.forEach(clearTimeout), []);

  const cambia = useCallback((nuevo, a = null) => {
    relojes.current.forEach(clearTimeout);
    const entra = () => {
      guardaModo(usuario, nuevo);
      setModo(nuevo);
      setDestino(a ? { ...a, vez: Date.now() } : null);
      window.scrollTo(0, 0);
    };
    if (nuevo === modo) { entra(); return; } // ya está ahí (tocó una notificación): solo el destino
    setPasando(nuevo);
    relojes.current = [setTimeout(entra, CAMBIA_A_LOS_MS), setTimeout(() => setPasando(null), DURA_MS)];
  }, [modo, usuario]);

  const value = useMemo(() => ({ modo, conModos: true, destino, cambia }), [modo, destino, cambia]);
  return (
    <Ctx.Provider value={value}>
      {children}
      {pasando && createPortal(
        <PantallaCompleta capa="carga" zonas="ninguna" role="status" className="tl-cambio-de-modo" style={{ background: KP.blue, color: '#fff', display: 'grid', placeItems: 'center', fontFamily: FONT }}>
          <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.3 }}>{pasando === 'atleta' ? 'Modo atleta' : 'Modo coach'}</span>
          <style>{`
            .tl-cambio-de-modo{animation:tl-cambio-de-modo ${DURA_MS}ms ease both}
            @keyframes tl-cambio-de-modo{0%{opacity:0}25%{opacity:1}72%{opacity:1}100%{opacity:0}}
          `}</style>
        </PantallaCompleta>,
        document.body,
      )}
    </Ctx.Provider>
  );
}

/** `{ modo, conModos, destino, cambia(modo, destino?) }`. `conModos`: es una cuenta de profesional, que puede cambiar. */
// eslint-disable-next-line react-refresh/only-export-components
export const useModo = () => useContext(Ctx) ?? SIN_MODOS;

/** ¿Lo que se ve es la app del atleta? Un atleta, siempre; un profesional, en modo atleta. Es lo que se pregunta en lugar de `role` en el camino del atleta. */
// eslint-disable-next-line react-refresh/only-export-components
export function useComoAtleta() {
  const { isAdmin } = useAuth();
  const { modo } = useModo();
  return !isAdmin || modo === 'atleta';
}
