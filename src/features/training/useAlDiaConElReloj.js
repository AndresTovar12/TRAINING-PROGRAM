import { useEffect, useRef } from 'react';
import { accionesGuardadasDelReloj, confirmaAccionesDelReloj, escuchaReloj, guiaAbierta } from '@/lib/relojApple';
import { aplicaLoDelReloj, leeToqueDelReloj } from '@/lib/relojGuiado';
import { kilosDelPaso } from '@/lib/fichaDeSeries';
import { isLoadedExercise } from '@/lib/training-utils';

/* CON LA GUÍA CERRADA, LO QUE SE HACE EN EL RELOJ TAMBIÉN SE VE AQUÍ (24 dic 2026). Se salió de la guía a medias y el entreno sigue en el reloj: cada serie, pausa o «Seguir»
   de la muñeca llega guardada por la parte nativa y se aplica a su hora, igual que lo haría la guía. Con la guía abierta no hace nada: la aplica ella (`guiaAbierta`).
   Así, al finalizar desde la cápsula no se pierde ninguna serie. `idDelReloj`: cómo conoce el reloj la sesión en curso. */
export function useAlDiaConElReloj({ idDelReloj, dia, plan, registro, escribe, oneRMs, salud, unidad }) {
  const alDia = useRef(null);
  useEffect(() => {
    alDia.current = async () => {
      const inicio = Number(registro?.entreno?.inicio);
      if (guiaAbierta() || !idDelReloj || !plan || !(inicio > 0)) return;
      const suyas = (await accionesGuardadasDelReloj()).filter((x) => x.sesion === idDelReloj);
      if (!suyas.length || guiaAbierta()) return;
      const acciones = suyas.map((x) => leeToqueDelReloj(x) ?? x).filter((x) => Number(x.t) >= inicio - 1000 && Number(x.t) <= Date.now() + 60000);
      const exDe = (p) => (p?.idx !== undefined ? dia?.exercises?.[p.idx] : null);
      const opciones = {
        kilosDe: (p) => (p && p.tipo === 'ejercicio' && !p.deLaLista ? kilosDelPaso(p, exDe(p), { oneRMs, salud, unidad }) : null),
        conPesoDe: (p) => !!exDe(p) && isLoadedExercise(exDe(p)),
      };
      if (acciones.length) escribe((prev) => aplicaLoDelReloj(plan, prev, acciones, Date.now(), opciones).registro);
      confirmaAccionesDelReloj(suyas.map((x) => x.id).filter(Boolean));
    };
  });
  useEffect(() => {
    if (!idDelReloj) return undefined;
    const ya = () => { if (document.visibilityState === 'visible') alDia.current?.(); };
    ya();
    document.addEventListener('visibilitychange', ya);
    const deja = escuchaReloj({ alAccion: (_, e) => { if (e?.clave && !e.vivo) ya(); } });
    return () => { document.removeEventListener('visibilitychange', ya); deja(); };
  }, [idDelReloj]);
}
