import { useEffect } from 'react';
import { useAppState } from '@/contexts/AppStateContext';
import { programasPorArrancar } from '@/lib/programas';

/**
 * Guarda desde cuándo se cuentan las semanas de los programas que el atleta ve junto al de su coach (ver `programasPorArrancar`). `listo`: los programas ya
 * llegaron del servidor y es la app propia. Espera también a que el estado sea el de la base (`confirmado`), como `useMarcadorAlDia`: con la copia del
 * teléfono se podría pisar un marcador más nuevo. Solo escribe si en esa clave sigue habiendo lo que se vio.
 */
export function useArranqueDeProgramas({ programas, listo }) {
  const { store, setStore, confirmado } = useAppState();
  useEffect(() => {
    if (!listo || !confirmado) return;
    const faltan = programasPorArrancar(programas, store);
    if (!faltan.length) return;
    setStore((vivo) => {
      const nuevos = faltan.filter((f) => vivo?.[f.clave] === f.visto);
      return nuevos.length ? { ...vivo, ...Object.fromEntries(nuevos.map((f) => [f.clave, f.cursor])) } : vivo;
    });
  }, [programas, store, setStore, confirmado, listo]);
}
