import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { Fila, Grupo, Interruptor } from '@/components/ui';
import { tieneAtletas } from '@/lib/api';
import { listarMisPlanes } from '@/lib/misPlanes';
import { CLAVE_APAGADOS, claveDeVisto, listaDeRecorridos } from '@/lib/recorridos';
import { pideRecorrido, useCorriendo, useFaltas } from '@/lib/recorridosEstado';
import { useAvisosVistos } from '@/lib/useAvisosVistos';

/* MI PERFIL → RECORRIDOS (27 dic 2026, docs/recorridos.md). El interruptor «Mostrar automáticamente» y la lista de los recorridos del modo en que está, con «Visto» o «Sin ver».
   Tocar uno lleva a su pantalla y lo empieza, aunque el interruptor esté apagado. El que todavía no se puede ver sale apagado, con lo que falta.
   `alVer(id)`: Mi perfil se cierra (o, si el recorrido vive aquí mismo, cambia de sección). */
export default function Recorridos({ modo, alVer }) {
  const { user, profile } = useAuth();
  const { t, salud } = usePalabras();
  const { listo, visto, marcar, quitar } = useAvisosVistos();
  const delAtleta = useFaltas();
  const corriendo = useCorriendo();
  const esCoach = profile?.role === 'admin';
  const [tiene, setTiene] = useState(null); // coach: { atletas, workouts }; `null` = todavía no se sabe (nada sale apagado)
  const yo = user?.id;
  useEffect(() => {
    if (modo !== 'coach' || !yo) return undefined;
    let vivo = true;
    Promise.all([tieneAtletas(yo), listarMisPlanes(yo)])
      .then(([atletas, mis]) => { if (vivo) setTiene({ atletas, workouts: (mis?.items ?? []).some((x) => x.tipo === 'workout') }); })
      .catch(() => {});
    return () => { vivo = false; };
  }, [modo, yo]);

  const falta = (r) => {
    if (!r.falta) return null;
    if (modo === 'atleta') return delAtleta[r.id] ? t(r.falta) : null;
    if (!tiene) return null;
    if (r.id === 'ficha' || r.id === 'metricas-coach') return tiene.atletas ? null : t(r.falta);
    return r.id === 'sets' && !tiene.workouts ? t(r.falta) : null;
  };
  const automaticos = !visto(CLAVE_APAGADOS);
  return (
    <>
      <Grupo>
        <Fila
          texto="Mostrar automáticamente"
          derecha={<Interruptor activo={listo && automaticos} deshabilitado={!listo} etiqueta="Mostrar automáticamente" onCambio={(v) => (v ? quitar(CLAVE_APAGADOS) : marcar(CLAVE_APAGADOS))} />}
        />
      </Grupo>
      {listaDeRecorridos(modo, { salud }).map((g, i) => (
        <Grupo key={g.nombre} titulo={t(g.nombre)} pie={corriendo && i === 0 ? 'Termina tu entreno en curso para verlos.' : undefined}>
          {g.recorridos.map((r) => {
            const queFalta = falta(r);
            const yaVisto = visto(claveDeVisto(r.id, { esCoach }));
            return (
              <Fila
                key={r.id} texto={t(r.nombre)} detalle={queFalta} deshabilitada={!!queFalta || corriendo}
                valor={listo ? (yaVisto ? 'Visto' : 'Sin ver') : ''} valorTono={yaVisto ? 'neutro' : 'azul'}
                onClick={() => { pideRecorrido(r.id); alVer(r.id); }}
              />
            );
          })}
        </Grupo>
      ))}
    </>
  );
}
