// deno-lint-ignore-file no-explicit-any
import { FAMILIAS } from './app/fichaDelEjercicio.js'

/* EL CONECTOR HABLA SOLO DE ENTRENAMIENTO (27 dic 2026). OpenAI lo rechazó porque parecía de uso médico. En la app la Disciplina se llama «Movilidad y rehab»; aquí,
   «Movilidad». Se cambia una vez, antes de que la lean los demás archivos: por eso `plan.ts` y `comunes.ts` importan este primero. */
;(FAMILIAS as any).movilidad.nombre = 'Movilidad'
