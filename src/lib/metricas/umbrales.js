/* CON QUÉ PULSO SE CALCULAN LAS ZONAS de una persona hoy. La usan la app (`umbralesDe`, en `metricasApi.js`) y el conector de IA: los dos dicen las mismas zonas. Puro. */
import { estimaUmbrales } from './calculos.js';
import { conLoDeAntes, pulsoEnReposoMediano, pulsoMaximoVisto } from './forma.js';

/**
 * Lo que escribieron manda; lo que falta se estima de su edad, de su pulso más alto visto y de su pulso en reposo. `escritos`: la fila de `umbrales_atleta`. `perfil`:
 * `{ fecha_nacimiento, genero }`. `recientes`: sus entrenos de 180 días. `recuperacion`: sus últimos 45 días. `previas`: lo de antes de conectar el reloj, que también cuenta
 * (fase 5). `extra`: lo que trae el archivo que se está importando.
 */
export function umbralesDeLaPersona({ escritos = null, perfil = null, recientes = [], recuperacion = [], previas = {}, extra = {}, hoy = new Date() }) {
  const dia = hoy.toISOString().slice(0, 10);
  return estimaUmbrales({
    configurados: escritos ?? {},
    fechaNacimiento: perfil?.fecha_nacimiento ?? escritos?.fecha_nacimiento ?? extra.fecha_nacimiento ?? null,
    observadoFcMax: pulsoMaximoVisto([...recientes, ...(previas.actividades ?? []), ...(extra.actividades ?? [])], { hoy: dia }),
    reposoMediano: pulsoEnReposoMediano(conLoDeAntes([...recuperacion, ...(extra.recuperacion ?? [])], previas.recuperacion), { hoy: dia }),
    hoy,
  });
}
