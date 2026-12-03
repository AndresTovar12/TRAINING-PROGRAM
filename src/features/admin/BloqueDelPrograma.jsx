import { ChevronDown, Ellipsis, Save } from 'lucide-react';
import { T, FONT, UI, letraDeCampo } from '@/lib/theme';

/**
 * Lo del programa entero, arriba de la guía en el CELULAR (en la compu esto vive en la barra de arriba: ver
 * `EditorBarra`). Andrés, 5 oct 2026, con la maqueta aprobada: «así estaba y está bien».
 *
 *   «TÍTULO DEL PLAN» + su casilla · «Programa por fases · Cambiar» · «Guardar plan» y «Más ▾»
 *
 * Los botones son de texto, sin caja: con el dedo no hace falta marcarlos. «Más ▾» (7 oct 2026) abre el menú con
 * lo que no se usa a cada rato: la foto del plan y eliminar el programa (que antes era un botón
 * rojo suelto). Lo recibe de `PlanBuilder` ya resuelto en `programa` (la misma forma que usa la barra de la compu).
 */
const ESTILOS = `
.tl-quieto:hover{background:${T.bg3}}
.tl-quieto.tl-azul:hover{background:${T.accentBg}}
.tl-quieto.tl-rojo:hover{background:rgba(220,38,38,0.08);color:${T.danger}}
`;

function BotonDeTexto({ icono: Icono, children, onClick, clase = '', color = T.text2 }) {
  return (
    <button
      type="button" onClick={onClick} className={`tl-quieto ${clase}`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 7, flexShrink: 0, cursor: 'pointer', border: 'none',
        background: 'transparent', color, fontFamily: FONT, fontSize: 12.5, fontWeight: 700, padding: '6px 9px',
        borderRadius: 999, minWidth: 0, touchAction: 'manipulation',
      }}
    >
      <Icono size={14} />
      {children}
    </button>
  );
}

export default function BloqueDelPrograma({ titulo, rotuloTitulo, onTitulo, programa }) {
  const Forma = programa.forma.icon;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6, fontFamily: FONT }}>
      <style>{ESTILOS}</style>
      <label style={{ display: 'block' }}>
        <span style={{
          display: 'block', fontSize: 13, fontWeight: 700, color: T.text2,
          marginBottom: 4, whiteSpace: 'nowrap',
        }}>
          {rotuloTitulo}
        </span>
        <input
          value={titulo} onChange={(e) => onTitulo(e.target.value)} aria-label={rotuloTitulo}
          style={{
            border: 'none', borderRadius: 11, padding: '10px 12px', width: '100%', boxSizing: 'border-box',
            fontFamily: FONT, fontSize: letraDeCampo(15), fontWeight: 800, color: T.text, outline: 'none', background: UI.relleno,
          }}
          onFocus={(e) => { /* estilo-ok: aro de foco al escribir */ e.target.style.boxShadow = `inset 0 0 0 1.5px ${T.accent}`; }}
          onBlur={(e) => { e.target.style.boxShadow = 'none'; }}
        />
      </label>
      {/* La forma y los botones del programa, juntos: son la pieza «El plan completo» del recorrido del editor (como en la barra de la compu). */}
      <div role="group" aria-label="Opciones del programa" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700, color: T.text2, padding: '4px 2px 0' }}>
        <Forma size={14} color={T.accent} />
        <span>{programa.forma.corto}</span>
        {!programa.puedeCambiar && (
          <span style={{ color: T.text3, fontWeight: 600 }} title="La forma se escoge al crearlo en Mis planes y ya no cambia: para otra forma, crea un plan nuevo.">· fija, se escoge al crear</span>
        )}
        {programa.puedeCambiar && (
          <button
            type="button" onClick={programa.onCambiar}
            style={{
              border: 'none', background: 'transparent', color: T.accent, fontFamily: FONT, fontWeight: 800, fontSize: 13,
              padding: '4px 7px', borderRadius: 8, cursor: 'pointer',
            }}
          >
            Cambiar
          </button>
        )}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 2px', marginLeft: -6 }}>
        {programa.onUsar && (
          <BotonDeTexto icono={programa.iconoUsar} onClick={programa.onUsar}>{programa.textoUsar}</BotonDeTexto>
        )}
        {programa.puedeGuardar && (
          <BotonDeTexto icono={Save} clase="tl-azul" color={T.accent} onClick={programa.onGuardar}>{programa.textoGuardar}</BotonDeTexto>
        )}
        {programa.onMas && (
          <BotonDeTexto icono={Ellipsis} onClick={(e) => programa.onMas(e.currentTarget)}>
            Más <ChevronDown size={13} />
          </BotonDeTexto>
        )}
      </div>
      </div>
    </div>
  );
}
