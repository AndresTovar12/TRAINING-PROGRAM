# Cuatro arreglos (7 dic 2026)

## 1 · Entrenar: los días vacíos de la tira se tocan

- `BotonDeDia` (`home/TiraDeSemana.jsx`): «se ve apagado» (`apagado`) y «no se toca» (`deshabilitado`, `inerte`) son cosas aparte.
- `WeekDetail`: estado aparte `vacioElegido` (`{ clave, week }`); `selectedIdx` no se toca. Con un día vacío elegido: se marca en la tira, el título es el día («Martes»), sale «Sin sesión este día» y se esconden el cuerpo del día, «Iniciar entreno» y «Estás viendo…». Tocar un día con sesión lo limpia.
- `PlanUnificado`: los días vacíos ya no van deshabilitados; su tarjeta ya existía.
- Probado en el arnés `qa-reloj`: martes vacío → marcado y «Sin sesión este día»; miércoles → vuelve «Fuerza B» con «Iniciar entreno». La semana vacía (`semanavacia`) sigue con su aviso.

## 2 · Cámara de técnica: por qué sale «Graba con la cámara del teléfono»

- `lib/razonDeCamara.js`: los 4 caminos (1 sin grabador, 2 la cámara no abrió, 3 grabó sin imagen, 4 tocó el botón del aviso) y `razonDeCamara` («2 NotReadableError: …»).
- `GrabadoraDeVideo`: con CUALQUIER error y con micrófono, reintenta una vez sin micrófono (antes solo con NotAllowed). Cada camino manda a `onSinCamara(motivo, razon)` su código y el error real, y lo anota en la consola (la app no tiene otro registro de errores general; `diagnosticos_salud` es solo de Salud y no se tocó).
- `GrabaTecnica`: guarda la razón y la enseña abajo, en letra chica gris.
- La causa real en el iPhone: **sin confirmar**. No se tocó `AppDelegate.swift`.

## 3 · YouTube: un toque

- `TarjetaDeVideo`: el reproductor de YouTube se monta al verse la tarjeta, sin autoplay y sin nuestra portada. Los puntitos (arriba) y las pestañas cambian de video. «Agrandar» abre igual, en el segundo donde iba. Los demás videos de fuera y los propios, como antes.
- Repetir al terminar: al «fin», la app le pide al puente `repite` y el puente manda `seekTo(0)` y `playVideo` a YouTube. **Ojo:** el puente vive en el sitio (`app.traininglabapp.com/reproductor/`): en el iPhone solo funciona cuando esto se publique en `main`.
- Listo antes: `lib/calientaVideos.js`. Al abrir el entreno y en cada paso: preconnect a youtube.com e i.ytimg.com, y una descarga de la página del puente, `puente.js` y el reproductor (misma dirección que pone el marco) del primer ejercicio con YouTube, el actual y el siguiente. Respeta `redPermiteAdelantar()`. Que el marco reuse esa caché en el iPhone: **sin confirmar**.

## 4 · Editor de foto: la hoja de stickers baja con el dedo

- `lib/arrastreDeHoja.js` (`useArrastreDeHoja`): la lógica de `HojaDeStickers`, ahora compartida. Sigue al dedo, se resiste hacia arriba, el velo se aclara; al soltar, más de 120 px o > 0.11 px/ms cierra. Al terminar devuelve los estilos de antes del gesto (la transición de React vuelve a mandar).
- `EditorDeCarrete`: zona de arrastre en la rayita y la franja de arriba (`touch-action: none`); la rejilla hasta arriba con el dedo bajando también arrastra. Cerrar solo baja la hoja: lo pegado se queda.

## Pruebas

`prueba-razon-de-camara`, `prueba-calienta-videos`, `prueba-arrastre-de-hoja` (rojas antes, en `npm run pruebas`). Todas las pruebas, build y lint en verde (los 3 errores de lint son de archivos `qa-*` locales fuera de git).
