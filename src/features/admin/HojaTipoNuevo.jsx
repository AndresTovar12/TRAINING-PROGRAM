import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, RotateCcw, Search, Tag } from 'lucide-react';
import HojaFlotante from '@/components/HojaFlotante';
import { IconoSvg } from '@/components/IconoDeTipo';
import { buscaIconos, ICONO_NEUTRO, normaliza, sugiereIcono } from '@/lib/iconosDeTipo';
import { useCatalogoDeIconos } from '@/lib/useCatalogoDeIconos';
import { useIsDesktop } from '@/lib/useViewport';
import { COLORES_TIPO, FONT, KP, LT, UI } from '@/lib/theme';
import { tonosDeEtiqueta } from '@/lib/etiquetas';
import { DENTRO } from '@/lib/capas';

/**
 * «Tipo nuevo»: nombre, color e ÍCONO, con una vista previa de cómo saldrá en «Hoy te toca».
 *
 * Andrés, 9 oct 2026: antes se creaba en el popover chico del selector, con solo nombre y color, y todos los tipos propios caían a la misma pesa
 * («está ligado a formas geométricas que tú le asignaste»). Ahora hay una hoja con espacio (card en la compu, pantalla completa en el teléfono):
 *
 *   · LA VISTA PREVIA es el cartel de «Hoy te toca» con el NOMBRE escrito encima: lo que se escribe, se ve ya como lo verá el atleta.
 *   · EL ÍCONO SE SUGIERE al escribir el nombre («Boxeo» → guante, «Spinning» → bicicleta) y se cambia buscando por palabra o por categoría.
 *     Si no toca nada, se guarda el que se ve en la vista previa: lo que ves es lo que se guarda.
 *   · «GUARDAR Y USAR» cuando se abrió desde el menú del editor (el tipo se pone en la sesión); «GUARDAR» cuando se abrió desde «Administrar».
 *
 * `propios`: los tipos que ya tiene (no se repite un nombre). `onGuardar({ nombre, color, icono })` devuelve una promesa: si falla, aquí se escribe el error.
 *
 * EDITAR (3 dic 2026, la MISMA hoja): con `inicial` ({ nombre, color, icono }) dice «Editar etiqueta», abre llena y el botón dice «Guardar». `nombresUsados`: los
 * nombres que el coach ya ve (sus etiquetas y las de la app que no quitó), sin la que se edita: no se repiten. Una de la app trae `original` ({ nombre, color,
 * Icono }) y, si su versión es distinta o se está cambiando algo, «Volver al original («Gym»)» (`onVolverAlOriginal`). Sin elegir otro ícono, una de la app
 * se queda con el suyo (se guarda `icono: null`).
 * LA TARJETA TOMA TODO EL COLOR (antes era azul con un brillo del color): ver `tonosDeEtiqueta` (src/lib/etiquetas.js).
 */

const A_RGB = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const rgba = (hex, a) => { const [r, g, b] = A_RGB(hex); return `rgba(${r},${g},${b},${a})`; };
// El resplandor del cartel: el color del tipo arriba a la derecha y un poco de azul abajo (como en `TarjetaDeHoy`).
const resplandor = (hex) => `radial-gradient(circle at 74% 30%, ${rgba(hex, 0.62)}, transparent 52%), radial-gradient(circle at 8% 110%, rgba(110,140,255,0.38), transparent 50%)`;

// Una sombra suave arriba o abajo cuando hay más por desplazar (el truco de `background-attachment: local`: sin JavaScript ni medir nada).
const SOMBRAS_DE_SCROLL = [
  `linear-gradient(${LT.bg} 30%, rgba(244,245,248,0)) top / 100% 22px no-repeat local`, /* estilo-ok: sombra de desplazamiento */
  `linear-gradient(rgba(244,245,248,0), ${LT.bg} 70%) bottom / 100% 22px no-repeat local`, /* estilo-ok: sombra de desplazamiento */
  'radial-gradient(farthest-side at 50% 0, rgba(17,19,24,0.14), rgba(17,19,24,0)) top / 100% 9px no-repeat scroll',
  'radial-gradient(farthest-side at 50% 100%, rgba(17,19,24,0.14), rgba(17,19,24,0)) bottom / 100% 9px no-repeat scroll',
].join(', ');

const rotulo = { fontSize: 13, fontWeight: 700, color: LT.text2 };

export default function HojaTipoNuevo({
  propios = [], nombresUsados = null, conUso, onGuardar, onCerrar, inicial = null, original = null, onVolverAlOriginal = null,
}) {
  const esCompu = useIsDesktop();
  const catalogo = useCatalogoDeIconos();
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [color, setColor] = useState(inicial?.color ?? COLORES_TIPO[0]);
  const [elegido, setElegido] = useState(inicial?.icono ?? null); // el ícono que escogió a mano; `null` = el que se sugiere por el nombre (o el de la app)
  const [busqueda, setBusqueda] = useState('');
  const [categoria, setCategoria] = useState('todos');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const campoDelNombre = useRef(null);
  const rejilla = useRef(null);

  // En la compu el cursor ya está en el nombre; en el teléfono no: el teclado taparía la mitad de la hoja.
  useEffect(() => { if (esCompu) campoDelNombre.current?.focus(); }, [esCompu]);

  const sugerido = useMemo(() => sugiereIcono(catalogo, nombre), [catalogo, nombre]);
  // Una de la app sin otro ícono elegido conserva el suyo (el de lucide): no se le sugiere uno por el nombre.
  const conIconoDeApp = !!original && elegido === null;
  const idActual = conIconoDeApp ? null : (elegido ?? sugerido ?? ICONO_NEUTRO);
  const dibujo = idActual ? (catalogo?.porId.get(idActual) ?? null) : null;
  const IconoDeApp = original?.Icono ?? null;
  const iconos = useMemo(() => buscaIconos(catalogo, busqueda, categoria), [catalogo, busqueda, categoria]);
  useEffect(() => { rejilla.current?.scrollTo?.(0, 0); }, [busqueda, categoria]);

  const limpio = nombre.trim();
  // Un nombre que el coach ya ve no se repite (sin contar la etiqueta que se edita). Se avisa al escribirlo, no al guardar.
  const usados = nombresUsados ?? propios.map((t) => t.nombre);
  const repetido = !!limpio && usados.some((n) => normaliza(n) === normaliza(limpio));
  const aviso = repetido ? 'Ya tienes una con ese nombre.' : error;
  const sePuede = !!limpio && !repetido && !guardando;
  const guarda = async () => {
    if (!sePuede) return;
    setGuardando(true);
    setError('');
    try {
      await onGuardar({ nombre: limpio, color, icono: idActual });
    } catch {
      setError('No se pudo guardar. Intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };
  // «Volver al original»: solo en una de la app, si su versión ya es distinta o si se está cambiando algo aquí.
  const cambiandoAlgo = !!inicial && (limpio !== (inicial.nombre ?? '') || color !== inicial.color || elegido !== (inicial.icono ?? null));
  const conOriginal = !!original && !!onVolverAlOriginal && (inicial?.editado || cambiandoAlgo);
  const volverAlOriginal = async () => {
    if (guardando) return;
    setGuardando(true);
    setError('');
    try { await onVolverAlOriginal(); } catch { setError('No se pudo guardar. Intenta de nuevo.'); } finally { setGuardando(false); }
  };
  const tonos = tonosDeEtiqueta(color);

  const botonDeGuardar = (
    <>
      <button
        type="button" onClick={guarda} disabled={!sePuede} className="kp-press"
        style={{
          width: '100%', minHeight: 54, border: 'none', borderRadius: 16, cursor: sePuede ? 'pointer' : 'default', display: 'flex', alignItems: 'center',
          justifyContent: 'center', gap: 9, fontFamily: FONT, fontSize: 16.5, fontWeight: 800, touchAction: 'manipulation',
          ...(limpio && !repetido ? { background: KP.blue, boxShadow: KP.shBtn, color: '#fff' } : { background: LT.surface2, color: LT.text3 }),
        }}
      >
        {guardando && <Loader2 size={18} className="spin" />} {conUso && !inicial ? 'Guardar y usar' : 'Guardar'}
      </button>
      {conOriginal && (
        <button
          type="button" onClick={volverAlOriginal} disabled={guardando} className="kp-press"
          style={{
            width: '100%', minHeight: 42, marginTop: 6, border: 'none', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center',
            justifyContent: 'center', gap: 7, fontFamily: FONT, fontSize: 15, fontWeight: 700, color: KP.blue, touchAction: 'manipulation',
          }}
        >
          <RotateCcw size={16} strokeWidth={2.4} /> Volver al original («{original.nombre}»)
        </button>
      )}
    </>
  );

  return (
    <HojaFlotante titulo={inicial ? 'Editar etiqueta' : 'Etiqueta nueva'} onCerrar={onCerrar} pie={botonDeGuardar}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, ...(esCompu ? null : { height: '100%' }) }}>
        {/* ---------- La vista previa: el cartel de «Hoy te toca» con el nombre encima ---------- */}
        <div
          className={tonos ? 'tl-tarjeta-etiqueta' : undefined}
          style={{
            position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: 22, padding: '10px 14px 13px', color: '#fff', display: 'flex', flexDirection: 'column', gap: 9, flexShrink: 0,
            ...(tonos
              /* TODO el color elegido (3 dic 2026): tres capas con los tonos de `tonosDeEtiqueta`; las variables se animan (`@property` en index.css). */
              ? {
                '--c1': tonos.c1, '--c2': tonos.c2, '--c3': tonos.c3, '--sh': tonos.sh,
                background: 'radial-gradient(120% 90% at 82% 8%, color-mix(in srgb, var(--c3) 62%, transparent) 0, transparent 58%), radial-gradient(90% 80% at 0% 110%, color-mix(in srgb, var(--c1) 90%, transparent) 0, transparent 60%), linear-gradient(145deg, var(--c2) 0%, var(--c1) 100%)', /* estilo-ok: la tarjeta de la etiqueta toma su color (spec aprobada, 3 dic 2026) */
                boxShadow: '0 14px 30px var(--sh), inset 0 1px 0 rgba(255,255,255,.22), inset 0 -1px 0 rgba(0,0,0,.12)',
              }
              : { background: UI.azul, boxShadow: '0 12px 26px rgba(14,30,120,0.28), inset 0 1px 0 rgba(255,255,255,0.18)' }),
          }}
        >
          {tonos
            ? <span aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: DENTRO.atras, pointerEvents: 'none', background: 'linear-gradient(180deg, rgba(255,255,255,.10), transparent 40%)' /* estilo-ok: brillo de arriba de la tarjeta (spec aprobada) */ }} />
            : <span aria-hidden="true" style={{ position: 'absolute', inset: 0, zIndex: DENTRO.atras, pointerEvents: 'none', background: resplandor(color) }} />}
          <span style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: 8, padding: '4px 10px 4px 8px', borderRadius: 999, background: tonos ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.14)', fontSize: 11.5, fontWeight: 700 }}>
            <i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: tonos ? '#fff' : color, boxShadow: tonos ? '0 0 0 3px rgba(255,255,255,0.18)' : `0 0 0 3px rgba(255,255,255,0.18), 0 0 10px ${color}` }} />
            Hoy te toca
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <span
              aria-hidden="true"
              style={{ position: 'relative', width: 60, height: 60, flexShrink: 0, borderRadius: '50%', /* estilo-ok: aro del ícono sobre la tarjeta azul */ display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.3)' }}
            >
              <span style={{ position: 'absolute', inset: -8, borderRadius: '50%', /* estilo-ok: aro del ícono sobre la tarjeta azul */ border: '1px solid rgba(255,255,255,0.16)' }} />
              {conIconoDeApp && IconoDeApp ? <IconoDeApp size={27} strokeWidth={1.8} />
                : dibujo ? <IconoSvg svg={dibujo.svg} caja={dibujo.caja} relleno={dibujo.relleno} size={27} strokeWidth={1.8} /> : <Tag size={27} strokeWidth={1.8} />}
            </span>
            <input
              ref={campoDelNombre} className="tl-tipo-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') guarda(); }}
              maxLength={40} autoComplete="off" placeholder="Nombre de la etiqueta" aria-label="Nombre de la etiqueta"
              style={{ flex: 1, minWidth: 0, width: '100%', background: 'transparent', border: 'none', borderBottom: '2px solid rgba(255,255,255,0.35)', borderRadius: 0, color: '#fff', font: `800 22px/1.15 ${FONT}`, letterSpacing: -0.5, padding: '4px 0 7px', outline: 'none', textShadow: tonos ? '0 1px 2px rgba(0,0,0,.18)' : 'none' }}
            />
          </div>
        </div>
        {/* El error va JUSTO DEBAJO de la tarjeta (3 dic 2026), al lado del nombre que lo causa. Sin error, no ocupa lugar. */}
        {aviso && <div role="alert" style={{ marginTop: -4, fontSize: 14, fontWeight: 700, color: LT.danger, flexShrink: 0 }}>{aviso}</div>}

        {/* ---------- El color ---------- */}
        <div style={{ flexShrink: 0 }}>
          <div style={{ ...rotulo, marginBottom: 7 }}>Color</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
            {COLORES_TIPO.map((c) => (
              <button
                key={c} type="button" onClick={() => setColor(c)} aria-label={`Color ${c}`} aria-pressed={c === color}
                style={{
                  width: 30, height: 30, flex: 'none', padding: 0, borderRadius: '50%', cursor: 'pointer', background: c, display: 'grid', placeItems: 'center', touchAction: 'manipulation',
                  border: c === color ? `2.5px solid ${LT.text}` : '2.5px solid transparent', /* estilo-ok: anillo del color elegido */ boxSizing: 'border-box',
                }}
              >
                {c === color && <Check size={14} color="#fff" strokeWidth={3.4} />}
              </button>
            ))}
          </div>
        </div>

        {/* ---------- El ícono: buscar, categorías y la rejilla ---------- */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, flex: esCompu ? 'none' : 1, minHeight: 0 }}>
          <div style={rotulo}>
            Ícono{dibujo ? <b style={{ marginLeft: 6, color: LT.text, letterSpacing: 0, textTransform: 'none', fontWeight: 800 }}>· {dibujo.nombre}</b> : null}
          </div>
          <div style={{ position: 'relative', flexShrink: 0 }}>
            <Search size={18} color={LT.text3} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
            <input
              type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} autoComplete="off" placeholder="Buscar: boxeo, pelota, nadar…" aria-label="Buscar un ícono"
              style={{ width: '100%', height: 46, boxSizing: 'border-box', padding: '0 14px 0 40px', border: 'none', borderRadius: 14, background: UI.relleno, fontFamily: FONT, fontSize: 16, fontWeight: 600, color: LT.text, outline: 'none' }}
            />
          </div>
          <div
            role="group" aria-label="Categorías de íconos"
            style={{ display: 'flex', gap: 6, overflowX: 'auto', scrollbarWidth: 'none', padding: '2px 0', flexShrink: 0, /* estilo-ok: desvanecido de la tira que se desliza */ WebkitMaskImage: 'linear-gradient(to right, #000 90%, transparent)', maskImage: 'linear-gradient(to right, #000 90%, transparent)' }}
          >
            {/* «Favoritos» (6 nov 2026): los 24 de `FAVORITOS`, justo después de «Todos», que sigue siendo el que sale al abrir. */}
            {[{ id: 'todos', nombre: 'Todos' }, { id: 'favoritos', nombre: 'Favoritos' }, ...(catalogo?.categorias ?? [])].map((c) => (
              <button
                key={c.id} type="button" onClick={() => setCategoria(c.id)} aria-pressed={categoria === c.id}
                style={{
                  flex: 'none', minHeight: 36, padding: '0 14px', borderRadius: 999, cursor: 'pointer', whiteSpace: 'nowrap', fontFamily: FONT, fontSize: 13.5, fontWeight: 700, touchAction: 'manipulation',
                  ...(categoria === c.id ? { background: LT.text, border: 'none', color: '#fff' } : { background: UI.relleno, border: 'none', color: LT.text2 }),
                }}
              >
                {c.nombre}
              </button>
            ))}
          </div>
          <div
            ref={rejilla}
            style={{
              display: 'grid', gridTemplateColumns: `repeat(${esCompu ? 9 : 6}, minmax(0, 1fr))`, gridAutoRows: 'min-content', gap: 7, overflowY: 'auto', padding: '6px 6px 14px', margin: '0 -6px',
              ...(esCompu ? { height: 238 } : { flex: 1, minHeight: 132 }), background: SOMBRAS_DE_SCROLL, WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain',
            }}
          >
            {!catalogo && <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 9, padding: '18px 6px', fontSize: 14.5, fontWeight: 600, color: LT.text2 }}><Loader2 size={17} className="spin" /> Cargando íconos…</div>}
            {catalogo && iconos.length === 0 && (
              <div style={{ gridColumn: '1 / -1', padding: '18px 6px', fontSize: 14.5, fontWeight: 500, color: LT.text2, lineHeight: 1.45 }}>
                No hay íconos con «{busqueda.trim()}». Prueba otra palabra o elige una categoría.
              </div>
            )}
            {iconos.map((ic) => {
              const puesto = ic.id === idActual;
              return (
                <button
                  key={ic.id} type="button" onClick={() => setElegido(ic.id)} title={ic.nombre} aria-label={ic.nombre} aria-pressed={puesto}
                  style={{
                    position: 'relative', aspectRatio: '1', padding: 0, borderRadius: 14, cursor: 'pointer', display: 'grid', placeItems: 'center', touchAction: 'manipulation',
                    border: 'none', background: puesto ? LT.blueSoft : UI.relleno, color: puesto ? LT.blue : LT.text,
                  }}
                >
                  <IconoSvg svg={ic.svg} caja={ic.caja} relleno={ic.relleno} size={24} />
                  {puesto && (
                    <span aria-hidden="true" style={{ position: 'absolute', right: -5, top: -5, width: 18, height: 18, borderRadius: '50%', background: LT.blue, display: 'grid', placeItems: 'center' }}>
                      <Check size={11} color="#fff" strokeWidth={3.6} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </HojaFlotante>
  );
}
