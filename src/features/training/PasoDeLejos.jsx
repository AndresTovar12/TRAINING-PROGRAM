import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Camera, Check, ChevronLeft, ChevronRight, Pencil, Play } from 'lucide-react';
import { acomodaPantalla } from '@/lib/acomodoDelPaso';
import { FONT, LT, NUM_STYLE } from '@/lib/theme';
import { BotonDeMantener } from '@/features/training/PantallasDelEntreno';
import { EnQueVas } from '@/features/training/EnQueVas';
import { NotaDelCoach, PastillaDeDescanso } from '@/features/training/IndicadorDeSeries';
import { cuentaDelPaso } from '@/lib/enQueVas';

/**
 * LA TÉCNICA CON EL TELÉFONO EN EL PISO (23 nov 2026). Andrés: «nadie o casi nadie va a tener el teléfono en la mano… hacer técnica de algo, muy
 * difícilmente vas a tener el teléfono en la mano».
 *
 * Es la cara clara (regla 18) de Técnica y del calentamiento o enfriamiento con ejercicios. El teléfono está en el piso o en la banca, en la salida:
 *   · el video arranca solo, sin sonido, y se repite (lo ve una vez y lo deja);
 *   · la cifra («2 × 30 m») es grande, para leerla de pie, lejos;
 *   · «Listo» es un botón grande, de todo el ancho, fácil de atinar al regresar;
 *   · lo demás (anterior, anotar, grabar técnica, saltar) va en botones chicos encima: se usan pocas veces. Son los mismos que en Gym; no se pierde nada.
 */
/* LOS TRAMOS POR DISTANCIA AQUÍ (4 dic 2026, filas 9-12 del plan). `dosToques`: de 100 m en adelante (o una máquina sin reloj) primero «Empezar» y al
   llegar «Llegué», que guarda los segundos; tras un descanso con tiempo sale solo (`arrancaSolo`). Menos de 100 m es un solo toque al terminar (lo dice
   quien llama con `boton`). `alReloj(fn, texto)`: el botón del reloj hace lo mismo que el de aquí. `pastilla`: la gris («Remo: manual»). */
export function PasoDeLejos({ paso, video, sigue, nota, descanso = null, tecnica, puedeAnterior, onAnterior, onAnotar = null, onListo, onSaltar, esUltimo, onTerminar, color, boton = 'Listo', ayuda = null,
  dosToques = false, arrancaSolo = false, onArranco = null, alReloj = null, pastilla = null }) {
  const c = color || LT.blue;
  const [arranco, setArranco] = useState(() => (dosToques && arrancaSolo ? Date.now() : null));
  const [ahoraT, setAhoraT] = useState(() => Date.now());
  useEffect(() => {
    if (!arranco) return undefined;
    const id = setInterval(() => setAhoraT(Date.now()), 1000);
    return () => clearInterval(id);
  }, [arranco]);
  const empieza = () => { const t = Date.now(); setArranco(t); setAhoraT(t); onArranco?.(t); };
  const llega = () => onListo(arranco ? { seg: Math.max(1, Math.round((Date.now() - arranco) / 1000)) } : undefined);
  const esperaEmpezar = dosToques && !arranco;
  const toca = esperaEmpezar ? empieza : (dosToques ? llega : () => onListo());
  const textoBoton = esperaEmpezar ? 'Empezar' : boton;
  const ayudaBoton = dosToques ? (arranco ? `llevas ${Math.floor((ahoraT - arranco) / 60000)}:${String(Math.floor(((ahoraT - arranco) / 1000) % 60)).padStart(2, '0')}` : null) : ayuda;
  useEffect(() => {
    if (!alReloj) return undefined;
    alReloj(toca, textoBoton);
    return () => alReloj(null);
  });
  const cuenta = cuentaDelPaso(paso);
  // La cifra: lo que dice el paso («2 × 30 m»), o su cantidad («30 m», «100 m») en un sprint o una serie de nado (23 nov 2026: ya no van en la negra).
  const cuanto = paso.termina?.texto || (paso.termina?.cantidad ? `${paso.termina.cantidad} ${paso.termina.unidad === 'seg' ? 'seg' : paso.termina.unidad}` : '');
  const limite = paso.limiteSeg ? `en menos de ${paso.limiteSeg < 60 ? `${paso.limiteSeg} seg` : `${Math.floor(paso.limiteSeg / 60)}:${String(paso.limiteSeg % 60).padStart(2, '0')} min`}` : null;
  // Lo que acompaña a la cifra («por lado», «regreso caminando», «con trineo 20 kg»), la intensidad («Al máximo», «1:45 /100 m») y el límite.
  // El regreso (caminando o trotando) ya no va aquí: es el descanso y tiene su pastilla (`descanso`, 1 dic 2026).
  const extras = [paso.meta?.texto, ...String(paso.texto ?? '').split(' · ').filter((t) => t && t !== cuanto && !/^regreso (caminando|trotando)$/.test(t)), limite].filter(Boolean);
  /* EL REACOMODO (2 dic 2026, igual que en Gym): el video tan grande como quepa y luego todo crece junto (`--k`) hasta llenar el alto: nunca queda hueco
     abajo ni se corta nada. Se vuelve a medir al cambiar el tamaño de la pantalla. */
  const desplaza = useRef(null);
  const raiz = useRef(null);
  const conVideo = !!video;
  const llave = [paso.clave, conVideo, !!nota, !!descanso, !!sigue].join('§');
  useLayoutEffect(() => {
    const el = desplaza.current;
    if (!el) return undefined;
    const corre = () => acomodaPantalla(el, raiz.current, conVideo ? { vmin: 150, vmax: el.clientHeight * 0.5 } : {});
    corre();
    const ro = new ResizeObserver(corre);
    ro.observe(el);
    if (document.fonts?.ready) document.fonts.ready.then(corre).catch(() => {});
    return () => ro.disconnect();
  }, [llave, conVideo]);
  const px = (v) => `calc(${v}px * var(--k, 1))`;
  const redondo = (etiqueta, onClick, hijo, disabled = false, pieza = undefined) => (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={etiqueta} data-recorrido={pieza} className="kp-press"
      style={{ width: 52, height: 52, borderRadius: 26, border: 'none', background: LT.surface, color: disabled ? LT.text3 : LT.text, display: 'grid', placeItems: 'center', cursor: disabled ? 'default' : 'pointer', boxShadow: '0 1px 3px rgba(17,19,24,.08)', opacity: disabled ? 0.55 : 1 }}>
      {hijo}
    </button>
  );
  return (
    <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', color: LT.text, fontFamily: FONT }}>
      <div ref={desplaza} style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '4px 18px 10px' }}>
      {/* Lo que sobra cuando la letra ya llegó a su tope se reparte entre los bloques: nunca queda hueco abajo. */}
      <div ref={raiz} style={{ '--k': 1, '--vh': '34vh', display: 'flex', flexDirection: 'column', gap: px(12), minHeight: '100%', justifyContent: 'space-between' }}>
        <div>
          {paso.encabezado && paso.encabezado !== paso.nombre && <div style={{ fontSize: px(14), fontWeight: 700, color: LT.text2 }}>{paso.encabezado}</div>}
          <h1 style={{ margin: 0, fontSize: px(36), fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.05, overflowWrap: 'anywhere' }}>{paso.nombre}</h1>
        </div>
        {video && <div data-de-lejos-video="">{video}</div>}
        {cuanto && (
          <div style={{ textAlign: 'center', padding: '4px 0' }}>
            <div data-cifra-de-lejos="" className="pa-nocorta" style={{ overflow: 'hidden', whiteSpace: 'nowrap', fontSize: px(cuanto.length > 9 ? 54 : 68), fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1, ...NUM_STYLE }}>{cuanto}</div>
            {/* En qué va: la misma pieza que todas las pantallas del entreno (`EnQueVas`, 23 nov 2026), en grande para leerla de lejos. */}
            {cuenta && <div style={{ marginTop: 12 }}><EnQueVas {...cuenta} color={c} grande centrada /></div>}
            {extras.length > 0 && <div style={{ fontSize: px(16), fontWeight: 700, color: LT.text2, marginTop: 8 }}>{extras.join(' · ')}</div>}
            {/* El descanso con su propia forma (1 dic 2026): una pastilla con ícono bajo los círculos. En la última serie no sale: «Sigue» ya dice qué viene. */}
            {descanso && <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center' }}><PastillaDeDescanso descanso={descanso} color={c} /></div>}
          </div>
        )}
        {/* La nota del coach, como mensaje: tarjeta a la izquierda (antes, texto gris centrado igual al regreso). */}
        {pastilla && <span style={{ alignSelf: 'center', height: 28, padding: '0 11px', borderRadius: 999, background: '#fff', color: '#9AA0AD', display: 'inline-flex', alignItems: 'center', fontSize: 12.5, fontWeight: 800 }}>{pastilla}</span>}
        {nota && <NotaDelCoach color={c}><p style={{ margin: 0, fontSize: px(15), lineHeight: 1.45 }}>{nota}</p></NotaDelCoach>}
      </div>
      </div>
      <div style={{ flexShrink: 0, padding: '8px 18px calc(12px + var(--zona-abajo))', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* «Sigue» en tarjeta, como en el video guiado y el descanso (revisión de estilo, 23 nov 2026: antes era una línea suelta). */}
        {sigue && (
          <div style={{ background: LT.surface, borderRadius: 16, padding: '9px 14px', boxShadow: '0 1px 3px rgba(17,19,24,.06)' }}>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: LT.text2 }}>Sigue</div>
            <div style={{ fontSize: 15.5, fontWeight: 800, color: LT.text, overflowWrap: 'anywhere' }}>{sigue}</div>
          </div>
        )}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 14 }}>
          {redondo('Anterior', onAnterior, <ChevronLeft size={24} />, !puedeAnterior)}
          {onAnotar && redondo('Anotar resultados', onAnotar, <Pencil size={20} color={c} />, false, 'anotar')}
          {tecnica && redondo(tecnica.etiqueta, tecnica.onClick, tecnica.enviada ? <Check size={21} color={LT.mint} /> : <Camera size={21} color={c} />, false, 'tecnica')}
          {redondo('Saltar', onSaltar, <ChevronRight size={24} />)}
        </div>
        {esUltimo && onTerminar && !esperaEmpezar ? (
          // «Terminar» es verde en todas las pantallas claras, como la bandera de Gym (revisión de estilo, 23 nov 2026); aquí ancho, por el teléfono en el piso.
          <BotonDeMantener onTermina={onTerminar} texto="Mantén para finalizar" fondo={LT.mint} relleno="#0B3D24" alto={96} radio={28} tamano={22} sombra="none" />
        ) : (
          <button type="button" onClick={toca} data-recorrido={esperaEmpezar ? undefined : 'marcar-serie'} className="kp-press"
            style={{ width: '100%', minHeight: 96, borderRadius: 28, border: 'none', background: c, color: '#fff', fontFamily: FONT, fontSize: 30, fontWeight: 800, cursor: 'pointer', touchAction: 'manipulation', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
            <span style={{ display: 'grid', placeItems: 'center' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>{esperaEmpezar ? <Play size={26} fill="#fff" /> : <Check size={30} strokeWidth={3} />} {textoBoton}</span>
              {ayudaBoton && <span style={{ fontSize: 13.5, fontWeight: 700, opacity: 0.9, marginTop: 2, ...NUM_STYLE }}>{ayudaBoton}</span>}
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
