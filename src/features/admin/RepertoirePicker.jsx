import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, X, Check, Dumbbell, Trash2, Plus } from 'lucide-react';
import { useMedia } from '@/lib/useViewport';
import { T, FONT, KP, UI } from '@/lib/theme';
import { gruposConPropios } from '@/lib/muscles';
import { listCategories, listMuscleGroups } from '@/lib/api';
import { coincidencia, pasaFiltros } from '@/lib/buscarEjercicio';
import ModoDeFiltro, { MODO_POR_DEFECTO, NombresUnidos } from '@/components/ModoDeFiltro';
import Portada from '@/components/Portada';
import ListaDesplegable from '@/components/ListaDesplegable';
import InterruptorVista from '@/components/InterruptorVista';
import { useVistaEjercicios } from '@/lib/useVistaEjercicios';
import PantallaCompleta from '@/components/PantallaCompleta';

/**
 * Selector del repertorio completo (estilo Avena): filtros por categoría,
 * parte del cuerpo; selección múltiple con lista de elegidos y un
 * solo botón "Agregar N". `onConfirm(exercises[])` recibe los elegidos en orden.
 */
/* Opciones para los editores que eligen UN solo ejercicio (Running, Híbrido, Técnica de carrera), para que usen este mismo buscador y no una lista
   aparte (Andrés, 19 nov 2026: «la lista no es como las demás listas en donde escojo ejercicios»):
     uno          tocar uno lo deja como el único elegido, y el botón dice «Elegir ejercicio»
     primero      (ejercicio) => true para los que van arriba mientras no se busca nada (los de carrera, en Running)
     alCrear      (nombre) => crea uno nuevo con lo que se escribió, si no existe
     sinEjercicio { texto, alTocar }: un botón en el pie para quedarse sin ejercicio («Sprint libre») */
export default function RepertoirePicker({ exercises, onConfirm, onClose, title = 'Agregar ejercicios', uno = false, primero, alCrear, sinEjercicio }) {
  // Reactivo de verdad: leer window.innerWidth suelto se queda con el ancho de
  // la primera pintada y no se entera si giras el telefono o mueves la ventana.
  const esCompu = useMedia('(min-width: 720px)');

  /* Manda lo que haya elegido Andrés. Mientras no elija nada se queda lo de
     antes, que aquí era al revés que en el repertorio: filas en la compu y
     tarjetas en el teléfono. `esCompu` sigue mandando en el panel lateral de
     elegidos, que es cosa de cuánto ancho hay, no de cómo se quiere ver. */
  const [vista, eligeVista] = useVistaEjercicios();
  const enFilas = vista ? vista === 'lista' : esCompu;

  const [query, setQuery] = useState('');
  // Lo marcado en las listas: varias a la vez, igual que en el repertorio.
  const [catIds, setCatIds] = useState([]);
  const [gruposIds, setGruposIds] = useState([]);
  // Cómo se combinan las varias marcadas de cada lista: 'cualquiera' de ellas
  // (por defecto) o 'todas' a la vez (ver `ModoDeFiltro`).
  const [modoCats, setModoCats] = useState(MODO_POR_DEFECTO);
  const [modoGrupos, setModoGrupos] = useState(MODO_POR_DEFECTO);
  const [picked, setPicked] = useState([]); // filas del repertorio, en orden de selección

  /* Las categorías y los grupos propios, para lo SECUNDARIO de cada ejercicio
     (Andrés, 28 sep 2026: un "jumping lunge" es Potencia y también
     Pliometría). Se piden aquí, al abrir, y sin ellos el selector funciona
     igual: con las categorías principales y los grupos de siempre. */
  const [todasCategorias, setTodasCategorias] = useState([]);
  const [gruposPropios, setGruposPropios] = useState([]);
  useEffect(() => {
    let vivo = true;
    listCategories().then((c) => { if (vivo) setTodasCategorias(c); }).catch(() => {});
    listMuscleGroups().then((g) => { if (vivo) setGruposPropios(g); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  const grupos = useMemo(() => gruposConPropios(gruposPropios), [gruposPropios]);

  // Las que usa algún ejercicio, como principal o como secundaria.
  const categories = useMemo(() => {
    const porId = new Map(todasCategorias.map((c) => [c.id, c]));
    const m = new Map();
    exercises.forEach((e) => {
      if (e.category && !m.has(e.category.id)) m.set(e.category.id, e.category);
      (e.categorias_secundarias || []).forEach((id) => {
        if (!m.has(id) && porId.has(id)) m.set(id, porId.get(id));
      });
    });
    return [...m.values()];
  }, [exercises, todasCategorias]);

  const categoriasPorId = useMemo(() => new Map(todasCategorias.map((c) => [c.id, c])), [todasCategorias]);
  const gruposMarcados = useMemo(
    () => gruposIds.map((id) => grupos.find((g) => g.id === id)).filter(Boolean),
    [gruposIds, grupos],
  );

  // Lo que deja pasar el buscador, con su rango: 0 por el nombre o el equipo,
  // 1 por lo principal, 2 por lo secundario (`coincidencia`).
  const conTexto = useMemo(() => {
    const pasan = [];
    exercises.forEach((e) => {
      const r = coincidencia(e, query, { categoriasPorId, grupos });
      if (r >= 0) pasan.push([e, r]);
    });
    return pasan;
  }, [exercises, query, categoriasPorId, grupos]);

  /* Varias marcadas = los que tienen cualquiera de ellas o solo los que las
     tienen todas, según el modo de la lista, como principal o como secundaria
     (`pasaFiltros`). Primero los que lo tienen todo como principal; dentro,
     primero lo que se llama así. El `sort` es estable. */
  const results = useMemo(() => {
    const pasan = [];
    conTexto.forEach(([e, rTexto]) => {
      const r = pasaFiltros(e, {
        categoriaIds: catIds, grupos: gruposMarcados, modoCategorias: modoCats, modoGrupos,
      });
      if (r >= 0) pasan.push([r * 3 + rTexto, e]);
    });
    const orden = pasan.sort((a, b) => a[0] - b[0]).map(([, e]) => e);
    return primero && !query.trim() ? [...orden.filter(primero), ...orden.filter((e) => !primero(e))] : orden;
  }, [conTexto, catIds, gruposMarcados, modoCats, modoGrupos, primero, query]);

  // Cuántos quedarían al marcar cada opción, con lo ya marcado y lo escrito.
  const cuantos = (categoriaIds, gruposF) => conTexto
    .filter(([e]) => pasaFiltros(e, {
      categoriaIds, grupos: gruposF, modoCategorias: modoCats, modoGrupos,
    }) >= 0).length;
  const catCounts = useMemo(() => {
    const m = {};
    categories.forEach((c) => {
      m[c.id] = cuantos(catIds.includes(c.id) ? catIds : [...catIds, c.id], gruposMarcados);
    });
    return m;
    // `cuantos` solo lee `conTexto`, que ya está en la lista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conTexto, catIds, gruposMarcados, categories, modoCats, modoGrupos]);
  const groupCounts = useMemo(() => {
    const m = {};
    grupos.forEach((g) => {
      m[g.id] = cuantos(catIds, gruposMarcados.includes(g) ? gruposMarcados : [...gruposMarcados, g]);
    });
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conTexto, catIds, gruposMarcados, grupos, modoCats, modoGrupos]);

  // Los nombres de lo marcado, para decir en palabras qué se está viendo.
  const nombresCats = catIds.map((id) => categories.find((c) => c.id === id)?.name).filter(Boolean);
  const nombresGrupos = gruposMarcados.map((g) => g.label);

  // La línea de abajo de las listas: que se pueden marcar varias, y qué pasa.
  const ayudaVarias = (texto) => (
    <div style={{ fontSize: 12, fontWeight: 600, color: T.text3, padding: '3px 6px', lineHeight: 1.4 }}>{texto}</div>
  );

  const pickedIds = useMemo(() => new Set(picked.map((p) => p.id)), [picked]);
  const toggle = (ex) => {
    if (uno) { setPicked((prev) => (prev[0]?.id === ex.id ? [] : [ex])); return; }
    setPicked((prev) => (pickedIds.has(ex.id) ? prev.filter((p) => p.id !== ex.id) : [...prev, ex]));
  };

  const selStyle = (active) => ({
    flexShrink: 0, border: 'none', cursor: 'pointer',
    background: active ? T.accentBg : UI.relleno, color: active ? T.accent : T.text2,
    borderRadius: 10, padding: '7px 12px', fontFamily: FONT, fontSize: 12.5, fontWeight: 700,
  });

  /* SE DIBUJA COLGADO DE LA PÁGINA (`createPortal`), no dentro de quien lo abre (Andrés, 19 nov 2026: «un pequeño bug como parpadeo cuando se
     abre lo de técnica de carrera»). La pieza nueva de Técnica entra con una animación que la mueve; mientras dura, todo lo que está adentro
     con `position: fixed` se acomoda contra la pieza y no contra la pantalla: el buscador salía chiquito dentro de ella y luego saltaba a
     pantalla completa. Desde aquí afuera no hay animación que lo encierre, venga de donde venga. */
  return createPortal(
    <PantallaCompleta capa="ventana" zonas="arriba"
      onMouseDown={onClose}
      style={{
        // Capa «ventana»: se cuelga de <body> después de la hoja de Running que la abre, así queda encima; las listas y los avisos van más arriba.
        background: 'rgba(17,19,24,0.5)',
        backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
      }}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog" aria-modal="true" aria-label={title}
        className="animate-fade-in"
        style={{
          width: '100%', maxWidth: 980, height: 'min(88svh, 860px)', background: T.bg,
          borderRadius: '24px 24px 0 0', fontFamily: FONT, boxShadow: KP.shPop,
          display: 'flex', flexDirection: 'column', overflow: 'hidden',
          paddingBottom: 'var(--zona-abajo)', // la hoja llega al borde de abajo; lo último queda encima de la barrita
        }}
      >
        {/* Header */}
        <div style={{ padding: '16px 18px 0', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div style={{ fontSize: 16.5, fontWeight: 800, color: T.text }}>
              {title} · {results.length} en catálogo
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar" style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: T.text2, padding: 4 }}>
              <X size={20} />
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 9, background: '#EBEDF1', border: 'none', borderRadius: 12, padding: '0 13px', marginBottom: 10 }}>
            <Search size={16} color={T.text3} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nombre, equipo, categoría o músculo…"
              style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontFamily: FONT, fontSize: 16, fontWeight: 500, color: T.text, padding: '12px 0' }}
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: T.text3, padding: 2 }}>
                <X size={15} />
              </button>
            )}
          </div>

          {/* Filtros: tres listas desplegables + limpiar */}
          <div style={{ display: 'flex', gap: 8, paddingBottom: 12, flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 150px', minWidth: 0 }}>
              <ListaDesplegable
                etiqueta="Filtrar por categoría"
                multiple
                valor={catIds}
                onCambio={setCatIds}
                estilo={{ ...selStyle(catIds.length > 0), padding: '8px 10px' }}
                separador={modoCats === 'todas' ? ' + ' : ' o '}
                cabecera={catIds.length >= 2
                  ? <ModoDeFiltro modo={modoCats} onCambio={setModoCats} nombres={nombresCats} verbo="son" />
                  : undefined}
                pie={catIds.length < 2
                  ? ayudaVarias('Puedes marcar varias. Con dos o más eliges si deben tenerlas todas o cualquiera.')
                  : undefined}
                opciones={[
                  { limpia: true, valor: '', etiqueta: 'Todas las categorías' },
                  ...categories.map((c) => ({
                    valor: c.id, etiqueta: c.name, color: c.color, nota: String(catCounts[c.id] ?? 0),
                  })),
                ]}
              />
            </div>
            <div style={{ flex: '1 1 150px', minWidth: 0 }}>
              <ListaDesplegable
                etiqueta="Filtrar por parte del cuerpo"
                multiple
                valor={gruposMarcados.map((g) => g.id)}
                onCambio={setGruposIds}
                estilo={{ ...selStyle(gruposMarcados.length > 0), padding: '8px 10px' }}
                separador={modoGrupos === 'todas' ? ' + ' : ' o '}
                cabecera={gruposMarcados.length >= 2
                  ? <ModoDeFiltro modo={modoGrupos} onCambio={setModoGrupos} nombres={nombresGrupos} verbo="trabajan" />
                  : undefined}
                pie={gruposMarcados.length < 2
                  ? ayudaVarias('Puedes marcar varias. Con dos o más eliges si deben trabajarlas todas o cualquiera.')
                  : undefined}
                opciones={[
                  { limpia: true, valor: '', etiqueta: 'Parte del cuerpo' },
                  // Solo las que dejan algo con lo ya marcado, más las marcadas
                  // (si no, una marcada que se quedó en 0 ya no se podría quitar).
                  ...grupos.filter((g) => groupCounts[g.id] > 0 || gruposIds.includes(g.id)).map((g) => ({
                    valor: g.id, etiqueta: g.label, nota: String(groupCounts[g.id] ?? 0),
                  })),
                ]}
              />
            </div>
            {(catIds.length > 0 || gruposIds.length > 0) && (
              <button
                type="button"
                onClick={() => { setCatIds([]); setGruposIds([]); }}
                style={{
                  border: 'none', background: 'transparent', cursor: 'pointer', color: T.accent,
                  fontFamily: FONT, fontSize: 12.5, fontWeight: 700, padding: '8px 4px', flexShrink: 0,
                }}
              >
                Limpiar filtros
              </button>
            )}
            {/* Al final de la fila y pegado a la derecha: se usa mucho menos
                que los filtros, así que no les quita el primer sitio. */}
            <InterruptorVista
              vista={enFilas ? 'lista' : 'tarjetas'}
              onCambio={eligeVista}
              estilo={{ marginLeft: 'auto' }}
            />
          </div>
          {/* Lo que se está viendo, en palabras (ver `ModoDeFiltro`). Solo con
              varias marcadas en una lista. */}
          {(catIds.length >= 2 || gruposMarcados.length >= 2) && (
            <div style={{ fontSize: 12.5, fontWeight: 600, color: T.text2, lineHeight: 1.5, paddingBottom: 10 }}>
              <b style={{ color: T.text, fontWeight: 800 }}>{results.length}</b>{' '}
              {results.length === 1 ? 'ejercicio' : 'ejercicios'}
              {nombresCats.length > 0 && (
                <> · Categoría: <NombresUnidos nombres={nombresCats} modo={modoCats} /></>
              )}
              {nombresGrupos.length > 0 && (
                <> · Grupo: <NombresUnidos nombres={nombresGrupos} modo={modoGrupos} /></>
              )}
            </div>
          )}
        </div>

        {/* Cuerpo: grid + panel de elegidos */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', gap: 0 }}>
          <div style={{ flex: 1, overflowY: 'auto', padding: '4px 18px 90px' }}>
            {alCrear && query.trim() && !exercises.some((e) => String(e.name ?? '').trim().toLowerCase() === query.trim().toLowerCase()) && (
              <button
                type="button" onClick={() => alCrear(query.trim())}
                style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', minHeight: 46, padding: '0 13px', marginBottom: 8, border: 'none', borderRadius: 11, background: T.accentBg, color: T.accent, cursor: 'pointer', fontFamily: FONT, fontSize: 14.5, fontWeight: 800, textAlign: 'left' }}
              >
                <Plus size={16} aria-hidden="true" /> Crear «{query.trim()}» en tus ejercicios
              </button>
            )}
            {results.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 16px', color: T.text3 }}>
                <Dumbbell size={34} style={{ opacity: 0.4 }} />
                <div style={{ marginTop: 10, fontWeight: 600, color: T.text2, fontSize: 14, lineHeight: 1.5 }}>
                  {catIds.length + gruposMarcados.length > 1
                    ? 'Ninguno cumple todo lo que marcaste. Quita alguna opción, o elige «Cualquiera» en la lista.'
                    : 'Sin resultados.'}
                </div>
              </div>
            ) : (
              <div style={enFilas
                // En compu: una fila por ejercicio. Se recorre el catalogo
                // entero de arriba abajo leyendo solo los nombres, que es como
                // se busca un ejercicio cuando ya sabes cual quieres.
                ? { display: 'flex', flexDirection: 'column', gap: 6 }
                // En telefono: cuadricula de tarjetas, que la foto manda cuando
                // el nombre solo no basta y hay poco ancho.
                : { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(172px, 1fr))', gap: 10 }}>
                {results.map((ex) => {
                  const sel = pickedIds.has(ex.id);
                  return (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() => toggle(ex)}
                      style={enFilas ? {
                        textAlign: 'left', border: 'none', cursor: 'pointer',
                        background: sel ? T.accentBg : UI.relleno, borderRadius: 11, padding: '7px 11px 7px 7px',
                        fontFamily: FONT, width: '100%', display: 'flex', alignItems: 'center', gap: 11,
                        transition: 'background .12s',
                      } : {
                        textAlign: 'left', border: 'none', cursor: 'pointer',
                        background: T.bg2, borderRadius: 14, padding: 0, overflow: 'hidden', fontFamily: FONT,
                        boxShadow: sel ? KP.shRaise : KP.shCard, transition: 'box-shadow .12s',
                        display: 'flex', flexDirection: 'column', alignItems: 'stretch', width: '100%',
                      }}
                    >
                      {enFilas ? (
                        <>
                          <Portada
                            foto={ex.cover_image_url}
                            video={ex.video_url || ex.video_link}
                            desde={ex.recorte_inicio}
                            hasta={ex.recorte_fin}
                            style={{ width: 42, height: 42, borderRadius: 9, flexShrink: 0, background: '#0E1015' }}
                          >
                            <Dumbbell size={17} color="#3A3F4C" />
                          </Portada>
                          <span style={{ flex: 1, minWidth: 0 }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              {ex.category && (
                                <span style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: ex.category.color || T.accent }} />
                              )}
                              <span style={{ fontSize: 13.5, fontWeight: 700, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ex.name}</span>
                            </span>
                            {ex.equipment && (
                              <span style={{ display: 'block', fontSize: 11.5, color: T.text3, marginTop: 2, fontWeight: 600 }}>{ex.equipment}</span>
                            )}
                          </span>
                          <span style={{
                            width: 22, height: 22, borderRadius: 7, flexShrink: 0, display: 'grid', placeItems: 'center',
                            border: sel ? 'none' : `1.5px solid ${T.borderHi}`, /* estilo-ok: casilla de marcar */ background: sel ? T.accent : 'transparent', color: '#fff',
                          }}>
                            {sel && <Check size={13} />}
                          </span>
                        </>
                      ) : (
                        <>
                      <div style={{ position: 'relative', height: 96, width: '100%', alignSelf: 'stretch', background: '#0E1015' }}>
                        <Portada
                          foto={ex.cover_image_url}
                          video={ex.video_url || ex.video_link}
                          desde={ex.recorte_inicio}
                          hasta={ex.recorte_fin}
                          style={{ position: 'absolute', inset: 0, color: '#3A3F4C' }}
                        >
                          <Dumbbell size={26} />
                        </Portada>
                        <span
                          style={{
                            position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 9,
                            display: 'grid', placeItems: 'center', border: sel ? 'none' : '1.5px solid rgba(255,255,255,0.75)', /* estilo-ok: casilla de marcar sobre la foto */
                            background: sel ? T.accent : 'rgba(0,0,0,0.35)', color: '#fff',
                            backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', transition: 'background .12s',
                          }}
                        >
                          {sel && <Check size={14} />}
                        </span>
                      </div>
                      <div style={{ padding: '9px 11px 11px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {ex.category && (
                            <span style={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, background: ex.category.color || T.accent }} />
                          )}
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text, lineHeight: 1.25 }}>{ex.name}</span>
                        </div>
                        {ex.equipment && (
                          <div style={{ fontSize: 11, color: T.text3, marginTop: 3, fontWeight: 600 }}>{ex.equipment}</div>
                        )}
                      </div>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Panel de elegidos (desktop) */}
          {picked.length > 0 && (
            <div
              style={{
                width: 250, flexShrink: 0, borderLeft: `1px solid ${T.border}`, background: T.bg2,
                display: esCompu ? 'flex' : 'none', flexDirection: 'column',
              }}
            >
              <div style={{ padding: '14px 14px 8px', fontSize: 13, fontWeight: 700, color: T.text2 }}>
                Elegidos ({picked.length})
              </div>
              <div style={{ flex: 1, overflowY: 'auto', padding: '0 10px 90px' }}>
                {picked.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 4px' }}>
                    <Portada
                      foto={p.cover_image_url}
                      video={p.video_url || p.video_link}
                      desde={p.recorte_inicio}
                      hasta={p.recorte_fin}
                      style={{ width: 34, height: 34, borderRadius: 9, flexShrink: 0, background: T.bg3, color: T.text3 }}
                    >
                      <Dumbbell size={14} />
                    </Portada>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, fontWeight: 700, color: T.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.name}
                    </span>
                    <button type="button" onClick={() => toggle(p)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: T.danger, padding: 2, flexShrink: 0 }}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Barra de confirmación */}
        <div
          style={{
            position: 'absolute', left: 0, right: 0, bottom: 0, padding: '14px 18px',
            background: 'rgba(255,255,255,0.9)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)', borderTop: `1px solid ${T.border}`,
            display: 'flex', justifyContent: 'flex-end', gap: 10,
          }}
        >
          {sinEjercicio && (
            <button type="button" onClick={sinEjercicio.alTocar}
              style={{ marginRight: 'auto', padding: '12px 6px', border: 'none', background: 'transparent', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 800, color: T.accent }}>
              {sinEjercicio.texto}
            </button>
          )}
          <button
            type="button" onClick={onClose}
            style={{ padding: '12px 18px', borderRadius: 12, border: 'none', background: '#EBEDF1', cursor: 'pointer', fontFamily: FONT, fontSize: 14, fontWeight: 700, color: T.text2 }}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={picked.length === 0}
            onClick={() => onConfirm(picked)}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 8, padding: '12px 22px', borderRadius: 12,
              border: 'none', cursor: picked.length ? 'pointer' : 'default', opacity: picked.length ? 1 : 0.5,
              background: T.accent, color: '#fff',
              fontFamily: FONT, fontSize: 14.5, fontWeight: 800, boxShadow: KP.shBtn,
            }}
          >
            <Check size={15} /> {uno ? 'Elegir ejercicio' : <>Agregar {picked.length > 0 ? picked.length : ''} {picked.length === 1 ? 'ejercicio' : 'ejercicios'}</>}
          </button>
        </div>
      </div>
    </PantallaCompleta>
  , document.body);
}
