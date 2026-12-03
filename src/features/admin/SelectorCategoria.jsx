/**
 * El selector de categoría de un ejercicio, con la opción de crear una propia.
 *
 * POR QUÉ EXISTE. Solo había 4 categorías fijas: Hipertrofia, Atlético /
 * Fuerza, Potencia y Pliometría. Un coach que quería meter "Sprint 30 yd" o un
 * drill de cancha tenía que forzarlo en una que no era. Andrés: "tenemos pocas
 * opciones de tipos de ejercicio para los coaches, tenemos que quitar esta
 * limitante y que los coaches puedan crear sus propias categorías… no te digo
 * que quitemos las que hay, esas sí dejémoslas".
 *
 * POR QUÉ UN SOLO COMPONENTE. La categoría se elige en dos sitios: el editor
 * del repertorio y el "Ejercicio nuevo" del editor de planes. Con dos copias,
 * el arreglo llegaría a una sola — ya pasó con el botón de subir archivos.
 *
 * DENTRO DE LA LISTA, AL PIE (`crearEnLista`, Andrés, 19 nov 2026: «crear categoría debería ir dentro de categoría, ¿no?»). Ya no es
 * una rueda del iPhone sino nuestra lista, y su pie siempre se ve sin bajar: es el mismo lugar que «Crear tipo» en la Etiqueta.
 *
 * ANTES, A LA VISTA Y NO DENTRO DE LA LISTA. Al principio "+ Crear categoría nueva…" era
 * la última opción del desplegable. En el iPhone el desplegable es una rueda:
 * hay que abrirla y bajar hasta el final para descubrir que existe. Andrés no
 * la encontró y creyó que se había quitado. Ahora es un botón debajo.
 *
 * QUÉ VE CADA QUIÉN lo decide la base (reglas de acceso), no esta pantalla:
 * las de siempre, las del master y las propias. Aquí además se esconden las de
 * otros coaches que el master sí puede leer, para que su lista no se llene con
 * las de todos.
 */
import { useState } from 'react';
import { Plus } from 'lucide-react';
import { contarEjerciciosDeCategoria, deleteCategory } from '@/lib/api';
import { categoriasDeLaApp, categoriasMias, crearCategoriaPropia } from '@/lib/categorias';
import { useConfirmacion } from '@/components/Confirmacion';
import ListaDesplegable from '@/components/ListaDesplegable';
import ListaConCrear, { FormularioDeUnaLinea } from '@/components/ListaConCrear';
import { plural } from '@/lib/plural';
import { T, FONT } from '@/lib/theme';

export default function SelectorCategoria({
  categorias = [], value, onChange, onCreada, onBorrada,
  duenoId, masterId, sinCategoria = false, puedeCrear = true, estilo, sinCrear = false, rotulo = null, crearEnLista = false,
}) {
  const pregunta = useConfirmacion();
  const [err, setErr] = useState('');

  const mias = categoriasMias(categorias, duenoId);
  const deLaApp = categoriasDeLaApp(categorias, duenoId, masterId);

  /* BORRAR UNA CATEGORÍA PROPIA.
     Andrés, 19 sep 2026: "¿qué pasa si creo una categoría sin querer y la
     quiero borrar? Creo que no se puede". No se podía, y no era la base: la
     regla de acceso lo permitía desde siempre. Faltaba el botón.

     Solo las TUYAS: las de la app no llevan bote de basura. Y antes de
     preguntar se cuenta cuántos ejercicios se quedarían sin categoría, porque
     un "¿seguro?" que no dice qué se lleva por delante no sirve de nada. */
  async function borrar(cat) {
    let cuantos = 0;
    try { cuantos = await contarEjerciciosDeCategoria(cat.id); } catch { /* se pregunta igual */ }
    const va = await pregunta({
      titulo: `¿Borrar la categoría «${cat.name}»?`,
      detalle: cuantos
        ? `${plural(cuantos, 'ejercicio se queda', 'ejercicios se quedan')} sin categoría. No se borra ninguno.`
        : 'No la está usando ningún ejercicio.',
      confirmar: 'Sí, borrarla',
      peligro: true,
    });
    if (!va) return;
    try {
      await deleteCategory(cat.id);
      // Si era la que estaba puesta, el campo se queda sin nada en vez de
      // apuntando a algo que ya no existe.
      if (value === cat.id) onChange('');
      onBorrada?.(cat.id);
    } catch (e) {
      setErr(e.message || 'No se pudo borrar la categoría.');
    }
  }

  // Agrupadas: se ve de un vistazo cuáles son de la app y cuáles hizo uno. Las tuyas llevan bote de basura; las de la app no.
  const grupos = [
    ...(sinCategoria ? [{ titulo: '', opciones: [{ valor: '', etiqueta: 'Sin categoría' }] }] : []),
    { titulo: 'Tuyas', opciones: mias.map((c) => ({
      valor: c.id, etiqueta: c.name, color: c.color, alBorrar: () => borrar(c),
    })) },
    { titulo: 'De la app', opciones: deLaApp.map((c) => ({
      valor: c.id, etiqueta: c.name, color: c.color,
    })) },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {crearEnLista ? (
        /* El formato que se copiaron Equipo y Músculo (errores visuales, 3 dic 2026): `ListaConCrear`, crear al pie. */
        <ListaConCrear
          etiqueta="Categoría"
          rotulo={rotulo}
          valor={value || ''}
          onCambio={onChange}
          marcador={sinCategoria ? 'Sin categoría' : 'Selecciona…'}
          estilo={estilo}
          grupos={grupos}
          textoCrear="Crear categoría"
          ejemploCrear="Nombre de la categoría"
          puedeCrear={puedeCrear}
          alCrear={async (nombre) => {
            const fila = await crearCategoriaPropia({ nombre, categorias, duenoId, masterId });
            onCreada?.(fila);
            return fila.id;
          }}
        />
      ) : (
        <ListaDesplegable
          etiqueta="Categoría"
          valor={value || ''}
          onCambio={onChange}
          marcador={sinCategoria ? 'Sin categoría' : 'Selecciona…'}
          estilo={estilo}
          rotulo={rotulo}
          grupos={grupos}
        />
      )}

      {err && <div style={{ fontSize: 12.5, fontWeight: 700, color: T.danger }}>{err}</div>}

      {/* «Crear categoría nueva» va debajo, a la vista. `sinCrear` lo saca de aquí para ponerlo donde se quiera (el editor del
          repertorio lo pone DESPUÉS de las secundarias: Andrés, 7 oct 2026, «antes de escoger una secundaria me ofrece agregar
          una nueva, el orden está mal»). */}
      {!sinCrear && !crearEnLista && (
        <CrearCategoria
          categorias={categorias} onChange={onChange} onCreada={onCreada} duenoId={duenoId} masterId={masterId} puedeCrear={puedeCrear} estilo={estilo}
        />
      )}
    </div>
  );
}

/**
 * «+ Crear categoría nueva»: el botón, su aviso cuando no se puede y el formulario de una línea. Al crearla, queda elegida
 * (`onChange(id)`: la categoría principal). Vive aparte para poder ponerlo después de otros campos.
 */
export function CrearCategoria({ categorias = [], onChange, onCreada, duenoId, masterId, puedeCrear = true, estilo }) {
  const [creando, setCreando] = useState(false);

  async function crear(nombre) {
    const fila = await crearCategoriaPropia({ nombre, categorias, duenoId, masterId });
    onCreada?.(fila);
    onChange(fila.id);
    setCreando(false);
  }

  return (
    <>
      {!creando && puedeCrear && (
        <button
          type="button"
          onClick={() => setCreando(true)}
          style={{
            alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: 6,
            minHeight: 36, padding: '0 2px', border: 'none', background: 'transparent', cursor: 'pointer',
            fontFamily: FONT, fontSize: 14, fontWeight: 800, color: T.accent,
          }}
        >
          <Plus size={16} /> Crear categoría nueva
        </button>
      )}
      {!puedeCrear && (
        /* Viendo como otro coach: la categoría quedaría a nombre de quien está
           mirando, no del coach. Se dice por qué no está el botón. */
        <div style={{ fontSize: 12.5, color: T.text3, fontWeight: 600, lineHeight: 1.4 }}>
          Para crear categorías, sal de «Ver como».
        </div>
      )}

      {creando && <FormularioDeUnaLinea ejemplo="Nombre de la categoría" estilo={estilo} alCrear={crear} alCerrar={() => setCreando(false)} />}
    </>
  );
}
