# Videos de los coaches: sin límite total

**Ningún coach tiene tope de espacio ni ve nada sobre espacio**, ni en las apps, ni en la web, ni en el conector de IA (22 dic 2026). Antes eran 10 GB + 7 GB por cliente. No se comprime: la calidad no se toca.

## Lo que sí hay

- **Máximo por archivo: ≈ 5 GB** (4,800 MiB; R2 acepta ≈ 5.3 GB en una sola subida). Una hora en 1080p pesa ≈ 3.5 GB; en 4K ≈ 11 GB, que no cabe en un archivo. Vive en `lib/espacio.js` (`TOPE_POR_ARCHIVO_MB`) **y** en `r2-upload` (`TOPE_POR_ARCHIVO_BYTES`): deben coincidir.
- `mi_espacio` y `r2-upload` siguen contestando los mismos campos, con `limite: null` e `ilimitado: true`, porque las apps ya instaladas los leen.

## «Almacenamiento» (solo el dueño)

Sección de su panel, en la web y en las dos apps: «Coaches con más de 10 GB de videos», de mayor a menor (`Almacenamiento.jsx`).

- `almacenamiento_de_coaches()` solo le contesta al dueño. Los videos del dueño no salen.
- Cuenta lo que sigue en uso (un ejercicio, un video extra o una clase) más lo subido hace menos de un día.
- Cuando un coach pasa de 10 GB le llega una notificación al dueño, **una sola vez por coach** (`almacenamiento_avisado`). Al tocarla se abre la sección (`alTocarUnAviso`).
- La cuenta se hace al subir un video. Si el dueño todavía no tiene un teléfono registrado, no se marca como avisado: sale con el siguiente video que suba ese coach.

## Cómo se sube

1. `MediaUpload` revisa el máximo por archivo **antes de abrir el editor**.
2. `r2-upload` lo vuelve a revisar, firma el tamaño exacto y lo anota en `medios_peso`.
3. `limpia-r2` quita la fila de `medios_peso` cuando borra un archivo.

Base: `docs/sql/2026-12-22-ajustes-version-1.sql`.

## Una clase completa

**«Clase» es un tipo más de lo que se guarda en Mis planes** (workout, rutina, programa, clase). Una clase es un video largo que la instructora sube **una sola vez** y usa en todas las sesiones que quiera. No hay tabla nueva: es una sesión con un campo más, `clase: { url, duracion }` (ver `src/lib/clases.js`), así que se guarda, se copia y se asigna como cualquier workout.

- **Crearla:** Mis planes → «+ Crear» → «Clase» (para quien da clases sale primero). El editor trae «Subir video», «Pegar liga» (YouTube/Vimeo) y, debajo, los Sets opcionales. Sin video no se guarda.
- **Ponerla en una sesión:** pastilla «Clase» en la sesión (a la vista para instructoras; para los demás, en el menú «Mis planes ▾» de la sesión) con «Subir video», «Pegar liga» y «De mis clases»; o «Usar workout», que ahora también lista las clases.
- **El alumno:** abre la sesión y arriba ve «Clase · 45 min» con el reproductor; al terminar, «Marcar sesión como terminada» de siempre.
- **Almacenamiento:** el video cuenta mientras viva en un ejercicio, un video extra o una clase (en Mis planes o en el plan de un alumno).

## Límites conocidos (a propósito)

- No hay subida por partes (*multipart*): por eso el máximo de ≈ 5 GB por archivo.
- Una clase de 3.5 GB por **datos móviles** gasta 3.5 GB del atleta. La app no lo avisa; se recomienda wifi.
- Los videos de antes del 11 oct 2026 no están en `medios_peso`: no cuentan.
