# Modo atleta: una sola cuenta para crear y para entrenar (27 dic 2026)

Un profesional (coach, fisio, el que sea) entrena con su misma cuenta: menú de la foto → **Coach / Atleta**. En modo atleta ve la app del atleta completa y guarda de verdad. Reemplaza a «Entrar como el atleta», que ya no existe. El «Ver como» del dueño para ver el panel de un coach sigue igual.

## Qué NO cambia

- Su `role` sigue siendo `admin` y su `coach_id` nunca apunta a él mismo. El modo es de pantalla: vive en el aparato (`lib/modo.js`, por cuenta), no en la base.
- Un atleta no ve el control.
- Las ramas `soloLectura` de la app del atleta quedaron apagadas a propósito; limpiarlas es otro trabajo.

## Dónde vive

| Qué | Dónde |
|---|---|
| El modo, la transición y el aviso que abre su modo | `contexts/ModoContext.jsx`, `lib/modo.js` |
| El control | `features/profile/AccountMenu.jsx` |
| Las dos apps juntas; el entreno en curso sigue vivo al cambiar | `features/modo/AppDelCoach.jsx` |
| «Elegir un plan» | `features/modo/HojaElegirPlan.jsx` |
| Asignarse un plan o un workout | `lib/asignar.js` (`clavePrograma`, `rutinaConWorkout`), `features/misplanes/` |
| «Asignar» junto a «Guardado» | `features/misplanes/BotonAsignar.jsx` |
| Él en su lista, con «Tú» | `listAthletesOverview` y `esAtletaDe` (`lib/api.js`), `AthletesPanel.jsx` |

## Reglas

1. **Su plan es el principal**, sin `profesional_id`. Guardado como de equipo, `PlanContext` lo escondería.
2. **Un workout o una clase sin plan** crea una rutina con ese día. Solo para él: a los demás atletas sin plan se les sigue saltando.
3. **No cuenta como atleta**: ni para el tope, ni para los totales, ni para el número público, ni en los envíos a varios. Quien cuente atletas usa `esAtletaDe`, nunca `role !== 'admin'` suelto: otro coach que sigue un plan gratis suyo **sí** cuenta.
4. **Un solo renglón de `user_app_state`** para los dos modos: todo se guarda por partes (`mezclar_mi_estado`).
5. **El reloj recibe su plan real** esté en el modo que esté (`AppDelCoach.jsx`).
6. **Un aviso del teléfono abre su modo** (`modoDelAviso`): lo del plan, atleta; lo demás, coach.

## En la base

`docs/sql/2026-12-27-modo-atleta.sql` (aplicada). Solo agrega: un coach activo lee y escribe SU plan y ve sus versiones, y `empezar_gratis` acepta a un coach activo con el plan de otro. Los demás candados siguen iguales.

## Pruebas

- `scripts/prueba-modo-atleta-base.mjs`: permisos, en una base de mentira.
- `scripts/prueba-modo-atleta-puro.mjs`: de quién es el plan, quién cuenta como atleta, qué modo abre un aviso.
- `scripts/prueba-modo-atleta.mjs`: el camino completo en WebKit (`npx playwright install webkit`). No corre en GitHub.
