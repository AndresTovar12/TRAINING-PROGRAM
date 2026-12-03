# Etiquetas: qué pasa con cada cambio (3 dic 2026)

**La regla de fondo:** cada sesión guarda una COPIA de su etiqueta (nombre, color e ícono). No guarda un enlace.
Por eso el atleta ve su etiqueta sin consultar nada. Y por eso, cuando cambia una etiqueta, alguien tiene que reescribir esas copias.

**Dos clases de etiqueta:**
- **Propias del coach** («speed», «Boxeo»): viven en la tabla `session_types`. Desde el 3 dic, cada sesión que la usa guarda también su id (`catTipoId`).
- **De la app** (Gym, Correr, Cancha…): viven en el código. Cada coach puede quitarlas o editarlas solo para él.

## Qué pasa con cada acción

| Acción | Qué cambia | Dónde se nota | Qué NO cambia |
|---|---|---|---|
| Crear una propia | Una fila nueva en `session_types` | Su selector y «Administrar» | Ninguna sesión |
| Elegir una etiqueta en una sesión | La copia dentro de esa sesión | Esa sesión: editor, atleta, calendario, reloj | Las demás sesiones |
| **Editar** una propia | La fila, y la copia en TODAS las sesiones del coach que la usan | Sus planes, los de sus atletas, Mis planes y los editores abiertos | La vitrina publicada y lo comprado |
| **Editar** una de la app (Gym → «Pesas») | Solo para ese coach: su versión y la copia en sus sesiones | Sus atletas ven «Pesas» | Los demás coaches y sus atletas siguen con «Gym» |
| Volver al original | Borra la versión del coach y la copia | Sus atletas vuelven a ver «Gym» | — |
| **Quitar** una propia | Borra la fila | Ya no sale en su selector | Las sesiones que la usaban la conservan tal cual |
| Quitar una de la app | La esconde de SU selector | Su selector | Las sesiones que la usaban; los demás coaches |
| Volver a poner una de la app | La regresa a su selector | Su selector | — |
| Publicar en la vitrina | Se guarda una foto del programa, con sus copias | Quien lo compra recibe esa foto | Si después edita una etiqueta, la foto publicada no cambia hasta que vuelva a publicar |
| La IA (conector) escribe una etiqueta | Si el nombre coincide con una propia del coach, usa esa (color, ícono e id) | Igual que elegirla a mano | — |
| Quitar una etiqueta de la app del código (Neural) | Sus sesiones pasan a una propia; la red de seguridad enseña las viejas con el nombre nuevo | Todo | — |

## Huecos que quedan (para decidir)

1. **Quitar una propia y crear otra con el mismo nombre.** Las sesiones viejas siguen con el id de la borrada. Si luego se edita la nueva, esas sesiones no cambian.
2. **Sesión nueva con Gym por defecto.** Si el coach editó Gym y agrega una sesión sin abrir el selector, esa sesión no lleva su versión. El atleta ve «Gym» hasta que el coach elija la etiqueta.
3. **Vitrina.** Editar una etiqueta no toca lo ya publicado. Hay que volver a publicar para que lo nuevo lo vea quien compre después.
4. **Equipo (fisio u otro profesional).** Editar cambia solo lo que creó ese coach. Las sesiones del fisio dentro del plan del atleta llevan las etiquetas del fisio.
5. **Cambio de coach de un atleta.** Sus sesiones conservan las copias del coach anterior. El coach nuevo no puede editarlas por etiqueta hasta que las vuelva a elegir.
