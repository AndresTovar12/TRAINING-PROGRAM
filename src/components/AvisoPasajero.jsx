import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Loader2 } from 'lucide-react';
import { FONT, KP } from '@/lib/theme';
import { Fijo } from '@/components/PantallaCompleta';

/**
 * El aviso chico que sale abajo un momento: «✓ Guardado en Mis planes».
 *
 * POR QUÉ EXISTE. Andrés, 2 oct 2026: al guardar desde el plan de un atleta la ventana se cerraba y
 * no decía nada; al borrar o mover una carpeta la pantalla tardaba un par de segundos en cambiar sin
 * decir nada. Sin una palabra de vuelta uno no sabe si pasó. Los errores casi nunca van aquí: se quedan
 * escritos en la pantalla. Solo cuando esa pantalla ya no está a la vista: `avisa(texto, { error: true })`.
 *
 * CÓMO SE USA.
 *   const { avisa, trabajando } = useAviso();
 *   avisa('Guardado en Mis planes');                       // ✓ y se va solo
 *   await trabajando('Eliminando…', () => borrar(), 'Eliminado'); // gira mientras dura, luego ✓
 *   avisa('Movido a «Fuerza»', { accion: { texto: 'Deshacer', alTocar: () => … } }); // con un botón; dura más
 *
 * `trabajando` devuelve lo que devuelva `hacer` y, si falla, quita el aviso y deja pasar el error para
 * que quien llama lo escriba donde corresponde. Sin proveedor no hace nada y `hacer` corre igual.
 *
 * EL AVISO DE FALLA (lote 1 de seguridad, 25 oct 2026): para lo que NO se pudo guardar y que no tiene una pantalla donde escribir el error
 * (hoy, el guardado automático de todo lo del atleta: `AppStateContext`). A diferencia del aviso de arriba NO se va solo: se queda hasta que
 * se resuelva (`quitaFalla()`) o la persona lo cierre con «Entendido» (vuelve a salir si el problema se repite).
 *   falla('No se guardó. Reintentar', { accion: { texto: 'Reintentar', alTocar: () => guardarOtraVez() } });
 *   quitaFalla();
 *
 * ENCIMA DE LA BARRA, NUNCA SOBRE ELLA (24 dic 2026). Andrés, con captura: «arregla esto que se ve muy feo». El aviso salía encima de la barra de abajo, se
 * transparentaba y, con texto largo, era un óvalo de tres renglones. Ahora mide la barra y sale arriba de ella, es sólido y tiene esquinas de tarjeta.
 */

const Ctx = createContext(null);

const SIN_PROVEEDOR = { avisa: () => {}, trabajando: (_texto, hacer) => hacer(), falla: () => {}, quitaFalla: () => {} };

// eslint-disable-next-line react-refresh/only-export-components
export const useAviso = () => useContext(Ctx) ?? SIN_PROVEEDOR;

// Lo que sobresale el aro del punto ● (Registrar) por encima de la barra.
const ARO_DEL_PUNTO = 6;
/** Cuánto ocupa la barra de abajo, en px, si está a la vista (0 si no hay, o si la tapa una pantalla completa o una hoja). */
function altoDeLaBarraALaVista() {
  const barra = [...document.querySelectorAll('[data-barra-inferior]:not([data-capsula-del-entreno]):not(.tl-hoy)')].find((b) => {
    const c = b.getBoundingClientRect();
    if (!c.height) return false;
    const encima = document.elementsFromPoint(c.left + c.width / 4, c.top + c.height / 2).find((el) => !el.closest('[data-aviso]'));
    return b.contains(encima ?? null);
  });
  if (!barra) return 0;
  const r = barra.getBoundingClientRect();
  const punto = barra.querySelector('[data-recorrido="registrar"]')?.getBoundingClientRect();
  return Math.max(0, Math.round(window.innerHeight - Math.min(r.top, punto ? punto.top - ARO_DEL_PUNTO : Infinity)));
}
const POR_DEFECTO = 'calc(22px + var(--zona-abajo))';

const TARJETA = {
  display: 'inline-flex', alignItems: 'center', gap: 10, maxWidth: 'min(100%, 440px)', boxSizing: 'border-box', borderRadius: 18,
  background: KP.ink, color: '#fff', fontFamily: FONT, fontSize: 14, fontWeight: 600, lineHeight: 1.35, boxShadow: KP.shPop,
};
const BOTON = {
  border: 'none', borderRadius: 12, background: 'rgba(255,255,255,0.14)', color: '#fff', cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 700,
  minHeight: 40, padding: '0 13px', flexShrink: 0, touchAction: 'manipulation',
};

export function AvisoProvider({ children }) {
  const [aviso, setAviso] = useState(null); // { texto, ocupado }
  const [fallo, setFallo] = useState(null); // { texto, accion } — el aviso de falla, que no se va solo
  const reloj = useRef(null);
  const [abajo, setAbajo] = useState(POR_DEFECTO);
  useLayoutEffect(() => {
    if (!aviso && !fallo) return undefined;
    const mide = () => { const alto = altoDeLaBarraALaVista(); setAbajo(alto ? `${alto + 12}px` : POR_DEFECTO); };
    mide();
    const otraVez = setTimeout(mide, 350); // la hoja que lo mandó ya se cerró: ahora sí se ve la barra
    window.addEventListener('resize', mide);
    return () => { clearTimeout(otraVez); window.removeEventListener('resize', mide); };
  }, [aviso, fallo]);

  const quita = useCallback(() => {
    clearTimeout(reloj.current);
    setAviso(null);
  }, []);

  // Con un botón («Deshacer») el aviso se queda más: da tiempo de verlo y de tocarlo.
  // `ms`: cuánto se queda (el «✓ Serie 1 hecha» del entreno, 1.5 s: pasa muchas veces y no debe estorbar).
  // `arriba`: sale arriba (dentro del entreno, abajo están los botones).
  // `error`: algo no se pudo (24 dic 2026, «Recuperar»): triángulo en vez de ✓ y más tiempo para leerlo.
  const avisa = useCallback((texto, { accion = null, ms = null, arriba = false, error = false } = {}) => {
    clearTimeout(reloj.current);
    setAviso({ texto, ocupado: false, accion, arriba, error });
    reloj.current = setTimeout(() => setAviso(null), ms ?? (accion || error ? 7000 : 2600));
  }, []);

  const trabajando = useCallback(async (texto, hacer, listo) => {
    clearTimeout(reloj.current);
    setAviso({ texto, ocupado: true });
    try {
      const resultado = await hacer();
      if (!listo) quita();
      else if (typeof listo === 'string') avisa(listo);
      else avisa(listo.texto, { accion: listo.accion });
      return resultado;
    } catch (e) {
      quita();
      throw e;
    }
  }, [avisa, quita]);

  /* `clave` (1 nov 2026, sin conexión): quién puso el aviso ('estado', 'lectura', 'cola'). `quitaFalla(clave)` solo quita el suyo: que el guardado del estado salga
     bien no debe esconder que la cola tiene algo rechazado. Sin clave, como antes: quita el que esté. */
  const falla = useCallback((texto, { accion = null, clave = null } = {}) => setFallo({ texto, accion, clave }), []);
  const quitaFalla = useCallback((clave = null) => setFallo((f) => (!f || clave === null || f.clave === clave ? null : f)), []);

  useEffect(() => () => clearTimeout(reloj.current), []);

  const valor = useMemo(() => ({ avisa, trabajando, falla, quitaFalla }), [avisa, trabajando, falla, quitaFalla]);

  return (
    <Ctx.Provider value={valor}>
      {children}
      {aviso && createPortal(
        <Fijo capa="aviso"
          data-aviso role="status" aria-live="polite"
          style={{
            left: 0, right: 0, ...(aviso.arriba ? { top: 'calc(64px + var(--zona-arriba))' } : { bottom: `var(--sube-aviso, ${abajo})` }),
            display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none',
          }}
        >
          <div
            className="animate-fade-in"
            style={{ ...TARJETA, padding: aviso.accion ? '9px 9px 9px 16px' : '13px 18px 13px 16px', pointerEvents: aviso.accion ? 'auto' : 'none' }}
          >
            {aviso.ocupado
              ? <Loader2 size={16} className="spin" style={{ flexShrink: 0 }} />
              : aviso.error ? <AlertTriangle size={16} color="#FF8A7A" style={{ flexShrink: 0 }} /> : <Check size={16} color="#3DD9A0" style={{ flexShrink: 0 }} />}
            <span style={{ flex: '1 1 auto', minWidth: 0, overflowWrap: 'anywhere' }}>{aviso.texto}</span>
            {aviso.accion && (
              <button type="button" onClick={() => { const { alTocar } = aviso.accion; quita(); alTocar(); }} style={BOTON}>
                {aviso.accion.texto}
              </button>
            )}
          </div>
        </Fijo>,
        document.body,
      )}
      {fallo && createPortal(
        <Fijo capa="aviso"
          data-aviso role="alert"
          style={{
            left: 0, right: 0, bottom: `calc(var(--sube-aviso, ${abajo}) + ${aviso && !aviso.arriba ? 78 : 0}px)`, display: 'flex', justifyContent: 'center', padding: '0 16px', pointerEvents: 'none',
          }}
        >
          <div
            className="animate-fade-in"
            style={{ ...TARJETA, flexWrap: 'wrap', justifyContent: 'flex-end', padding: '9px 9px 9px 16px', pointerEvents: 'auto' }}
          >
            <AlertTriangle size={16} color="#FF8A7A" style={{ flexShrink: 0 }} />
            <span style={{ flex: '1 1 150px', minWidth: 0, overflowWrap: 'anywhere' }}>{fallo.texto}</span>
            {fallo.accion && (
              <button type="button" onClick={() => fallo.accion.alTocar()} style={BOTON}>
                {fallo.accion.texto}
              </button>
            )}
            <button type="button" onClick={() => quitaFalla()} style={{ ...BOTON, background: 'transparent', color: 'rgba(255,255,255,0.75)' }}>
              Entendido
            </button>
          </div>
        </Fijo>,
        document.body,
      )}
    </Ctx.Provider>
  );
}
