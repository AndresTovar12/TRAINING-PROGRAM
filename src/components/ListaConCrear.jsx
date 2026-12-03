import { useState } from 'react';
import { Plus, Loader2, X } from 'lucide-react';
import ListaDesplegable from '@/components/ListaDesplegable';
import { T, FONT, UI, letraDeCampo } from '@/lib/theme';

/* LAS LISTAS DEL FORMULARIO DEL EJERCICIO, CON UN SOLO FORMATO (errores visuales, 3 dic 2026).

   Andrés: Categoría, Equipo y Músculo usaban tres formatos distintos («no podemos seguir teniendo estos errores de incongruencia»). El bueno era el
   de Categoría, y ahora las tres salen de aquí:
   · El mismo campo cerrado («Categoría ....... Fuerza ›») con el mismo «Selecciona…» cuando no hay nada. «Selecciona…» ya no es una opción.
   · Las opciones agrupadas con el mismo título (o sin títulos, con `opciones`). Lo tuyo lleva bote de basura (`alBorrar` en la opción).
   · Crear va SIEMPRE al pie, con el mismo botón azul suave («+ Crear categoría», «+ Agregar equipo», «+ Agregar grupo»). Al tocarlo se abre el
     mismo formulario de una línea debajo del campo, y lo creado queda elegido.
   Un arreglo aquí llega a las tres. */

/** El botón azul suave del pie de la lista. */
export function BotonCrear({ texto, onClick }) {
  return (
    <button
      type="button" onClick={onClick} className="kp-press"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, width: '100%', minHeight: 46, border: 'none', borderRadius: 12, background: T.accentBg, color: T.accent, fontFamily: FONT, fontSize: 15, fontWeight: 800, cursor: 'pointer' }}
    >
      <Plus size={17} strokeWidth={2.6} /> {texto}
    </button>
  );
}

/**
 * El formulario de una línea: el nombre, «Crear» y «Cancelar». `alCrear(nombre)` hace el trabajo; si lanza un error, su mensaje sale debajo
 * («Ya existe un grupo con ese nombre.»). `alCerrar()` lo cierra sin crear.
 */
export function FormularioDeUnaLinea({ ejemplo, alCrear, alCerrar, estilo }) {
  const [nombre, setNombre] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState('');

  async function crear() {
    setGuardando(true);
    setErr('');
    try {
      await alCrear(nombre);
      setNombre('');
    } catch (e) {
      setErr(e.message || 'No se pudo crear.');
    } finally {
      setGuardando(false);
    }
  }

  const campo = {
    border: 'none', borderRadius: 11, padding: '11px 13px', width: '100%',
    fontFamily: FONT, fontSize: letraDeCampo(15), fontWeight: 600, color: T.text, background: UI.relleno,
    outline: 'none', boxSizing: 'border-box', ...estilo,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 10, border: 'none', borderRadius: 12, background: T.bg }}>
      <input
        value={nombre}
        onChange={(e) => { setNombre(e.target.value); setErr(''); }}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); crear(); } }}
        placeholder={ejemplo}
        aria-label={ejemplo}
        autoFocus
        maxLength={40}
        // 16 px: por debajo, el iPhone acerca la pantalla al escribir.
        style={{ ...campo, fontSize: 16 }}
      />
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          type="button" onClick={crear} disabled={guardando}
          style={{
            flex: 1, minHeight: 42, borderRadius: 11, border: 'none',
            background: T.accent, color: '#fff', cursor: guardando ? 'default' : 'pointer',
            fontFamily: FONT, fontSize: 14, fontWeight: 800,
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6,
          }}
        >
          {guardando ? <Loader2 size={15} className="spin" /> : <Plus size={15} />} Crear
        </button>
        <button
          type="button" onClick={() => { setNombre(''); setErr(''); alCerrar(); }}
          style={{
            minHeight: 42, padding: '0 14px', borderRadius: 11, border: 'none',
            background: UI.relleno, color: T.text2, cursor: 'pointer',
            fontFamily: FONT, fontSize: 14, fontWeight: 700,
            display: 'inline-flex', alignItems: 'center', gap: 5,
          }}
        >
          <X size={14} /> Cancelar
        </button>
      </div>
      {err && <div style={{ fontSize: 12.5, fontWeight: 700, color: T.danger }}>{err}</div>}
    </div>
  );
}

/**
 * Una lista del formulario con «crear» al pie.
 *
 * `rotulo`       el nombre del renglón («Categoría»). `etiqueta`: lo que lee el lector de pantalla (por defecto, el rótulo).
 * `valor` / `onCambio`  lo elegido.
 * `grupos`       [{ titulo, opciones }] (como `ListaDesplegable`), o `opciones` para una lista sin títulos.
 * `textoCrear`   «Crear categoría» · «Agregar equipo» · «Agregar grupo». `ejemploCrear`: lo que dice el campo vacío.
 * `alCrear(nombre)` crea y DEVUELVE el valor nuevo, que queda elegido. Si lanza un error, su mensaje sale en el formulario.
 * `puedeCrear`   sin él, la lista no lleva el botón (viendo la cuenta de otro coach).
 */
export default function ListaConCrear({
  rotulo, etiqueta, valor, onCambio, grupos, opciones, marcador = 'Selecciona…',
  textoCrear, ejemploCrear, alCrear, puedeCrear = true, estilo,
}) {
  const [creando, setCreando] = useState(false);
  const conCrear = puedeCrear && !!alCrear;
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <ListaDesplegable
        etiqueta={etiqueta ?? rotulo}
        rotulo={rotulo}
        valor={valor ?? ''}
        onCambio={onCambio}
        marcador={marcador}
        estilo={estilo}
        grupos={grupos}
        opciones={grupos ? undefined : opciones}
        pie={conCrear ? ({ cerrar }) => <BotonCrear texto={textoCrear} onClick={() => { cerrar(); setCreando(true); }} /> : undefined}
      />
      {conCrear && creando && (
        <div style={{ padding: rotulo ? '0 12px 12px' : '8px 0 0' }}>
          <FormularioDeUnaLinea
            ejemplo={ejemploCrear}
            estilo={estilo}
            alCerrar={() => setCreando(false)}
            alCrear={async (nombre) => {
              const nuevo = await alCrear(nombre);
              onCambio(nuevo);
              setCreando(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
