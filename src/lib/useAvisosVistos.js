import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { useAppStateOpcional } from '@/contexts/AppStateContext';
import { BORRAR } from '@/lib/estadoPorPartes';

/**
 * Los avisos que esta persona ya aceptó con su «Entendido», y los recorridos que ya vio: { clave: fecha }.
 *
 * Andrés, 2 oct 2026: los avisos de cambios del plan y de la IA «deben tener un check, de
 * que acepto y que ya no me aparezca; si no, se me acumulan». Cada aviso tiene una clave
 * propia (`plan:<versión>`): un cambio nuevo es otro aviso y vuelve a salir.
 *
 * VIVEN EN EL BLOQUE DE ESTADO DE QUIEN ACEPTA (`user_app_state.data`, llave
 * `ui:avisos-vistos`): así siguen aceptados en el teléfono, en la compu y donde entre. Se
 * mezclan llave por llave, así que no pisan nada de lo que haya ahí.
 *
 * Desde el 27 dic 2026 sirve en los dos lados de la app con la misma llave:
 *   · dentro de `AppStateProvider` (la app del atleta, también la de un profesional en modo
 *     atleta), por su almacén: se guarda por partes y sin conexión espera como todo lo demás;
 *   · fuera (los paneles de los profesionales), leyendo y guardando directo con `mezclar_mi_estado`.
 */
const LLAVE = 'ui:avisos-vistos';
const esLista = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});

// Lo ya leído por persona: otra pantalla no lo vuelve a pedir ni parpadea, y lo que se acepta en un modo se sabe en el otro sin esperar a la base.
const leidos = new Map();

export function useAvisosVistos() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const app = useAppStateOpcional();
  const dentro = !!app;
  // `null` = todavía no se sabe. Mientras tanto no se enseña ningún aviso: uno ya aceptado
  // aparecería un instante y se iría.
  const [vistos, setVistos] = useState(() => leidos.get(userId) ?? null);

  useEffect(() => {
    if (!userId || dentro) return undefined;
    let vivo = true;
    supabase.from('user_app_state').select('data').eq('user_id', userId).maybeSingle()
      .then(({ data, error }) => {
        if (!vivo || error) return; // sin poder leer no se sabe: no sale ninguno
        const lista = esLista(data?.data?.[LLAVE]);
        leidos.set(userId, lista);
        setVistos(lista);
      });
    return () => { vivo = false; };
  }, [userId, dentro]);

  const setStore = app?.setStore;
  const guarda = useCallback(async (clave, valor) => {
    if (!userId) return;
    const sin = (lista) => { const r = { ...lista }; delete r[clave]; return r; };
    const con = (lista) => (valor === null ? sin(lista) : { ...lista, [clave]: valor });
    const pone = (lista) => { leidos.set(userId, lista); setVistos(lista); };
    const antes = leidos.get(userId) ?? {};
    pone(con(antes));
    if (setStore) { setStore((prev) => ({ ...prev, [LLAVE]: con(esLista(prev?.[LLAVE])) })); return; }
    const { error } = await supabase.rpc('mezclar_mi_estado', { p_usuario: userId, p_cambios: { [LLAVE]: { [clave]: valor === null ? BORRAR : valor } } });
    // No se pudo guardar: el aviso vuelve a salir en vez de parecer aceptado y reaparecer mañana.
    if (error) pone(clave in antes ? { ...(leidos.get(userId) ?? {}), [clave]: antes[clave] } : sin(leidos.get(userId) ?? {}));
  }, [userId, setStore]);

  const marcar = useCallback((clave) => guarda(clave, new Date().toISOString()), [guarda]);
  const quitar = useCallback((clave) => guarda(clave, null), [guarda]);

  // Dentro de la app del atleta cuenta lo confirmado con la base: con la copia del teléfono no se sabe si lo vio en otro aparato.
  if (dentro) {
    const enAlmacen = esLista(app.store?.[LLAVE]);
    return { listo: !!app.loaded && app.confirmado !== false, visto: (clave) => !!enAlmacen[clave], marcar, quitar };
  }
  return { listo: vistos !== null, visto: (clave) => !!vistos?.[clave], marcar, quitar };
}
