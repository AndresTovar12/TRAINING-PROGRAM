import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import HojaFlotante from '@/components/HojaFlotante';
import { useAviso } from '@/components/AvisoPasajero';
import { useConfirmacion } from '@/components/Confirmacion';
import { aspectoDelTipo } from '@/lib/aspectoDelTipo';
import { FONT, KP, LT } from '@/lib/theme';
import MosaicoDeTipo from '@/features/admin/MosaicoDeTipo';
import { TIPO_FIJO } from '@/features/admin/useTiposDeSesion';

/**
 * «Tipos de sesión»: el lugar donde un coach ADMINISTRA los suyos y los de la app.
 *
 * Andrés, 9 oct 2026: «cada coach debe poder agregar tipos de sesión pero también eliminar los que no les gusten, entonces ahorita no hay espacio para
 * eso». El menú del selector es chico a propósito (elegir es rápido); administrar necesita espacio, y esta hoja se lo da (card en la compu, pantalla
 * completa en el teléfono).
 *
 *   · LOS TUYOS: «Quitar» con confirmación, porque no hay vuelta atrás (se borra de la base; las sesiones que ya lo usan no cambian).
 *   · DE LA APP: «Quitar» sin confirmación pero con «Deshacer», y se guardan en «Quitados» para volver a ponerlos cuando quiera. «OFF» no se quita.
 *
 * EDITAR (3 dic 2026): cada fila lleva un lápiz (editar) y un bote (quitar), solo íconos; tocar el ícono o el nombre también abre la edición. Una de la app
 * que el coach editó dice «Antes «Gym»» debajo del nombre. «OFF» no lleva botones: «Es el día de descanso: no se cambia».
 */

const etiqueta = { fontSize: 13, fontWeight: 700, color: LT.text2 };

function Cabecera({ texto, cuenta, accion }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '20px 4px 8px', ...etiqueta }}>
      <span>{texto}</span>
      <span style={{ color: LT.borderHi }}>{cuenta}</span>
      {accion}
    </div>
  );
}

function Caja({ children }) {
  return <div style={{ background: LT.surface, border: 'none', borderRadius: 18, overflow: 'hidden' }}>{children}</div>;
}

// `color`: el de los símbolos de la lista (6 nov 2026: «Los tuyos» y «De la app» van todos en el azul de la marca, `KP.blue`); sin él, el del tipo.
// `onAbrir`: el ícono y el nombre son un botón que abre la edición. `debajo`: la línea chica bajo el nombre («Antes «Gym»»).
function Fila({ aspecto, nombre, resaltada = false, primera = false, color = null, onAbrir = null, debajo = null, children }) {
  const cuerpo = (
    <>
      <MosaicoDeTipo aspecto={aspecto} tam={40} color={color} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 16, fontWeight: 700, color: LT.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{nombre}</span>
        {debajo && <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: LT.text2, marginTop: 1 }}>{debajo}</span>}
      </span>
    </>
  );
  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: 6, minHeight: 60, padding: '8px 8px 8px 12px', borderTop: primera ? 'none' : `1px solid ${LT.surface2}`,
        background: resaltada ? LT.blueSoft : 'transparent', transition: 'background 1.4s ease-out',
      }}
    >
      {onAbrir ? (
        <button
          // Es un atajo para el dedo: el lector de pantalla y el teclado usan el lápiz (así VoiceOver no lee «Editar» dos veces por fila).
          type="button" onClick={onAbrir} tabIndex={-1} aria-hidden="true"
          style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 13, border: 'none', background: 'transparent', padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: FONT, touchAction: 'manipulation' }}
        >
          {cuerpo}
        </button>
      ) : <span style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 13 }}>{cuerpo}</span>}
      {children}
    </div>
  );
}

// Un botón de ícono de la fila: 42 × 42. El lápiz va sobre azul claro; el bote, sin fondo (rojo en las tuyas, gris en las de la app).
function BotonDeIcono({ children, onClick, etiquetaAria, fondo = 'transparent', color }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={etiquetaAria} title={etiquetaAria} className="tl-boton-fila"
      style={{
        width: 42, height: 42, flexShrink: 0, border: 'none', borderRadius: 11, background: fondo, color, cursor: 'pointer', display: 'grid', placeItems: 'center',
        touchAction: 'manipulation',
      }}
    >
      {children}
    </button>
  );
}

function BotonDeFila({ children, onClick, color = LT.text2, etiquetaAria }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={etiquetaAria} className="kp-press"
      style={{
        minHeight: 44, padding: '0 14px', border: 'none', borderRadius: 12, background: 'transparent', cursor: 'pointer', fontFamily: FONT, fontSize: 14.5,
        fontWeight: 800, color, touchAction: 'manipulation', flexShrink: 0,
      }}
    >
      {children}
    </button>
  );
}

export default function HojaTiposDeSesion({
  propios, base, baseQuitada, nuevoId = null, onNuevo, onQuitaPropio, onQuitaBase, onPonBase, onEditaPropio, onEditaBase, onCerrar,
}) {
  const pregunta = useConfirmacion();
  const { avisa } = useAviso();
  const [verQuitados, setVerQuitados] = useState(false);
  const [error, setError] = useState('');
  // El tipo recién guardado se ilumina un momento y se apaga solo: así se ve dónde quedó.
  const [resaltado, setResaltado] = useState(nuevoId);
  useEffect(() => {
    if (!nuevoId) return undefined;
    const t = setTimeout(() => setResaltado(null), 1500);
    return () => clearTimeout(t);
  }, [nuevoId]);

  const quitaPropio = async (t) => {
    const va = await pregunta({
      titulo: `¿Quitar «${t.nombre}»?`,
      detalle: 'Las sesiones que ya lo usan no cambian: conservan su nombre, su color y su ícono.',
      confirmar: 'Sí, quitarlo',
      peligro: true,
    });
    if (!va) return;
    setError('');
    try {
      await onQuitaPropio(t);
      avisa(`«${t.nombre}» quitado`);
    } catch (e) {
      setError(e?.message || 'No se pudo quitar. Intenta de nuevo.');
    }
  };
  // Se quita al instante y se avisa con «Deshacer»; si la base no alcanza a guardarlo, se regresa solo y aquí se escribe el error.
  const quitaBase = (b) => {
    setError('');
    onQuitaBase(b.slug).catch(() => setError('No se pudo quitar. Intenta de nuevo.'));
    avisa(`«${b.label}» quitado`, { accion: { texto: 'Deshacer', alTocar: () => onPonBase(b.slug).catch(() => setError('No se pudo volver a poner. Intenta de nuevo.')) } });
  };
  const ponBase = (b) => {
    setError('');
    onPonBase(b.slug).catch(() => setError('No se pudo volver a poner. Intenta de nuevo.'));
  };

  const abiertosLosQuitados = verQuitados && baseQuitada.length > 0;
  const aspectoDe = (dia) => aspectoDelTipo(dia);
  // Una de la app con lo que el coach le cambió (nombre, color, ícono), para su mosaico.
  const diaDeBase = (b) => ({ cat: b.slug, ...(b.editado ? { catNombre: b.label, catColor: b.c, catIcono: b.icono } : null) });

  return (
    <HojaFlotante titulo="Etiquetas" onCerrar={onCerrar}>
      <button
        type="button" onClick={onNuevo} className="kp-press"
        style={{
          width: '100%', minHeight: 52, border: 'none', borderRadius: 16, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
          background: KP.blue, boxShadow: KP.shBtn, color: '#fff', fontFamily: FONT, fontSize: 16, fontWeight: 800,
          touchAction: 'manipulation',
        }}
      >
        <Plus size={19} strokeWidth={2.6} /> Nueva etiqueta
      </button>
      {error && <div role="alert" style={{ marginTop: 12, fontSize: 14, fontWeight: 700, color: LT.danger }}>{error}</div>}

      <Cabecera texto="Los tuyos" cuenta={propios.length} />
      {propios.length > 0 ? (
        <Caja>
          {propios.map((t, i) => (
            <Fila
              key={t.id} primera={i === 0} nombre={t.nombre} resaltada={resaltado === t.id} color={KP.blue}
              aspecto={aspectoDe({ cat: 'otro', catNombre: t.nombre, catColor: t.color, catIcono: t.icono })} onAbrir={() => onEditaPropio(t)}
            >
              <BotonDeIcono onClick={() => onEditaPropio(t)} etiquetaAria={`Editar ${t.nombre}`} fondo={LT.blueSoft} color={KP.blue}><Pencil size={19} strokeWidth={2.3} /></BotonDeIcono>
              <BotonDeIcono onClick={() => quitaPropio(t)} etiquetaAria={`Quitar ${t.nombre}`} color={LT.danger}><Trash2 size={19} strokeWidth={2.3} /></BotonDeIcono>
            </Fila>
          ))}
        </Caja>
      ) : (
        <div style={{ padding: '4px 4px 0', fontSize: 15, fontWeight: 500, color: LT.text2, lineHeight: 1.45 }}>Aquí van los tipos que crees.</div>
      )}

      <Cabecera texto="De la app" cuenta={base.length} />
      <Caja>
        {base.map((b, i) => (
          <Fila
            key={b.slug} primera={i === 0} nombre={b.label} aspecto={aspectoDe(diaDeBase(b))} color={KP.blue} resaltada={resaltado === b.slug}
            onAbrir={b.slug !== TIPO_FIJO ? () => onEditaBase(b) : null}
            debajo={b.slug === TIPO_FIJO ? 'Es el día de descanso: no se cambia' : b.editado ? `Antes «${b.original.label}»` : null}
          >
            {b.slug !== TIPO_FIJO && (
              <>
                <BotonDeIcono onClick={() => onEditaBase(b)} etiquetaAria={`Editar ${b.label}`} fondo={LT.blueSoft} color={KP.blue}><Pencil size={19} strokeWidth={2.3} /></BotonDeIcono>
                <BotonDeIcono onClick={() => quitaBase(b)} etiquetaAria={`Quitar ${b.label}`} color={LT.text3}><Trash2 size={19} strokeWidth={2.3} /></BotonDeIcono>
              </>
            )}
          </Fila>
        ))}
      </Caja>

      {baseQuitada.length > 0 && (
        <>
          <Cabecera
            texto="Quitados" cuenta={baseQuitada.length}
            accion={(
              <button
                type="button" onClick={() => setVerQuitados((v) => !v)} aria-expanded={abiertosLosQuitados}
                style={{
                  marginLeft: 'auto', minHeight: 36, padding: '0 8px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: FONT, fontSize: 13,
                  fontWeight: 800, letterSpacing: 0, textTransform: 'none', color: LT.blue, touchAction: 'manipulation',
                }}
              >
                {abiertosLosQuitados ? 'Ocultar' : 'Ver'}
              </button>
            )}
          />
          {abiertosLosQuitados && (
            <Caja>
              {baseQuitada.map((b, i) => (
                <Fila key={b.slug} primera={i === 0} nombre={b.label} aspecto={aspectoDe(diaDeBase(b))}>
                  <BotonDeFila color={LT.blue} onClick={() => ponBase(b)} etiquetaAria={`Volver a poner ${b.label}`}>Volver a poner</BotonDeFila>
                </Fila>
              ))}
            </Caja>
          )}
        </>
      )}
    </HojaFlotante>
  );
}
