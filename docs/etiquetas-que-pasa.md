# Etiquetas: qué pasa con cada cambio (3 dic 2026)

**La regla de fondo:** cada sesión guarda una COPIA de su etiqueta (nombre, color e ícono). No guarda un enlace.
Por eso el atleta ve su etiqueta sin consultar nada. Y por eso, cuando cambia una etiqueta, alguien tiene que reescribir esas copias.

**Dos clases de etiqueta:**
- **Propias del coach** («speed», «Boxeo»): viven en la tabla `session_types`. Desde el 3 dic, cada sesión que la usa guarda también su id (`catTipoId`).
- **De la app** (Gym, Correr, Cancha…): viven en el código. Cada coach puede quitarlas o editarlas solo para él.

## La regla (Andrés, 3 dic 2026)

**Lo que el coach cambia en sus etiquetas llega a TODO, menos a lo que alguien ya compró.**

## Qué pasa con cada acción

| Acción | Qué cambia | Dónde se nota | Qué NO cambia |
|---|---|---|---|
| Crear una propia | Una fila nueva en `session_types` | Su selector y «Administrar» | Ninguna sesión |
| Elegir una etiqueta en una sesión | La copia dentro de esa sesión | Esa sesión: editor, atleta, calendario, reloj | Las demás sesiones |
| **Editar** una propia | La fila y la copia en todas sus sesiones | Sus planes, los de sus atletas (aunque los haya creado otro), Mis planes, la vitrina publicada y los editores abiertos | Las versiones que alguien compró |
| **Editar** una de la app (Gym → «Pesas») | Solo para ese coach: su versión y la copia en sus sesiones | Lo mismo de arriba; y las sesiones NUEVAS con Gym nacen «Pesas» | Lo comprado; los demás coaches siguen con «Gym» |
| Volver al original | Borra la versión del coach y la copia | Lo mismo de arriba | Lo comprado |
| **Quitar** una propia | Borra la fila | Ya no sale en su selector | Las sesiones que la usaban la conservan tal cual |
| Volver a crear una propia con el mismo nombre | Una fila nueva | Al editarla, también cambian las sesiones de la que se borró | — |
| Quitar una de la app | La esconde de SU selector | Su selector | Las sesiones que la usaban; los demás coaches |
| Volver a poner una de la app | La regresa a su selector | Su selector | — |
| Publicar en la vitrina | Una versión nueva con sus copias | Quien compre después | — |
| Alguien compra | Se queda con la versión que compró | — | Nada de lo que el coach cambie después la toca |
| La IA (conector) escribe una etiqueta | Si el nombre coincide con una propia del coach, usa esa (color, ícono e id) | Igual que elegirla a mano | — |
| Quitar una etiqueta de la app del código (Neural) | Sus sesiones pasan a una propia; la red de seguridad enseña las viejas con el nombre nuevo | Todo | Lo comprado |

## Lo que queda fuera (a propósito)

- **Las sesiones de otro profesional** (un fisio) dentro del plan del atleta llevan las etiquetas de ese profesional: las cambia él, no el coach.
- **Una versión comprada** no cambia nunca, aunque el coach edite después.
