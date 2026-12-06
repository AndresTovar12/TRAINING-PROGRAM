# Semana sin días: «Esta pantalla no se pudo mostrar» (6 dic 2026)

## El caso

- **Quién:** Mariane. Fase 1 «Semana inicial», semana 1, `days: []`.
- **Qué pasaba:** al tocar «Entrenar», la app mostraba «Esta pantalla no se pudo mostrar».
- **Regla:** una semana vacía es válida. La app nunca truena por la forma de un plan. No se toca el plan de nadie.

## La causa

`WeekDetail` (`src/features/training/TrainingApp.jsx`) elegía el día que abre así: el pedido, si no el de hoy, si no el **0**.
Con `days: []` el índice 0 no existe. `week.days[0]` era `undefined` y `selectedDay.name` tronaba.
Reproducido en el arnés local: `TypeError: Cannot read properties of undefined (reading 'name') at WeekDetail`.

## El arreglo

- `src/lib/training-utils.js`: dos funciones puras.
  - `diasDeLaSemana(week)`: los días siempre como lista (vacía si no hay `days`).
  - `diaQueAbre(week, dayIdx, hoy)`: el día que abre, o `null` si la semana no tiene días.
- `WeekDetail`: si no hay día, enseña «Esta semana no tiene sesiones» y el botón «Ver todo el programa» (el mismo `onVerPrograma`). Va después de los hooks.
- Copia del conector: `supabase/functions/mcp/app/training-utils.js` (sincronizada con `compartir-con-mcp`; **no desplegada**).

## Prueba

`scripts/prueba-semana-sin-dias.mjs` (en `npm run pruebas`). Falló antes del arreglo (`diasDeLaSemana is not a function`) y pasa después. Casos:

1. Semana vacía y semana sin `days`: cero días, ningún día que abrir. Con días, todo igual que antes.
2. Semana vacía en medio de una fase: no truena al buscar el entreno de hoy, y no hay entreno.
3. Todas las semanas de la fase vacías: `cursorAlDia` no truena; ninguna abre día.
4. Atleta con equipo (`semanaUnificada`, la de `PlanUnificado`): coach vacío + fisio con un día → 7 días, el lunes solo trae lo del fisio. Con `days` ausente o todo vacío tampoco truena.

En pantalla (arnés `qa-reloj`, escenarios locales `semanavacia` y `fasevacia`): Entrenar enseña el aviso, el botón abre la hoja del programa, Home dice «Hoy no te toca entrenar». Sin errores nuevos en consola.

## Los demás lugares revisados

| Lugar | ¿Truena con `days: []`? |
|---|---|
| `WeekDetail` (TrainingApp) | **Sí. Arreglado.** |
| `CuerpoDelDia` (TrainingApp) | Solo si recibe un día que no existe. Ya no pasa: `WeekDetail` corta antes, y `PlanUnificado` solo le pasa días reales. |
| Tira de días de `WeekDetail` (`week.days.map`) | No. |
| `PlanUnificado` / `semanaUnificada` | No: usa `week.days ?? []` y siempre arma 7 días. |
| `HojaDelPrograma` | No (probado en pantalla). |
| Tira de Home y «hoy» (`sessionForToday`, `weekOverview`) | No: usan `?.` o la tira derivada de 7 días. |
| `hermanasDelDia` (`lib/sesiones.js`) | No: regresa `[]`. |
| `advanceCursor`, `totalProgress` (`training-utils`) | No con `[]`. Sí si `days` no existiera (los planes del editor siempre lo traen). Sin cambio. |
| Conector MCP (`plan.ts` `describirDia` / `ejerciciosConLlave`, `atleta.ts`, `coach.ts`, `misplanes.ts`) | No: los índices salen de días que existen; una semana vacía responde «no tiene sesión». Sin cambio. |
| `PlanBuilder`, `AthletesPanel` (coach) | No: solo indexan días que ya están en la lista. |
