# «Compartir no hace nada» en los entrenos (6 dic 2026)

## El caso

- **Dónde:** «Tus entrenos» → ⇪ en un workout del plan, y el cuadrito «Stickers» de Home. También el entreno libre con stickers (`ResumenLibre`).
- **Qué pasaba:** la primera vez tras abrir la app la hoja de stickers salía. Desde la segunda, no salía, y «Compartir» no hacía nada.
- **Encontrado:** leyendo el código de ios-build (`1f45a40`). Reproducido en WebKit (el motor del iPhone).

## La causa

- Antes del 3 dic, la página del entreno (`PaginaDelEntreno`, 3200) y la hoja (`HojaDeStickers`, 3300) tenían números distintos: la hoja ganaba siempre.
- `7f7a96e` («Errores visuales en toda la app») les puso a las dos la capa «ventana» (2000). Con el mismo número gana la que esté al final del `<body>`.
- Con `conStickers`, la página y la hoja se montan en el **mismo render**. React mete primero el portal de adentro (la hoja) y después el de afuera (la página). La página tapaba la hoja.
- «Compartir» pone `verStickers` en true, pero ya estaba en true (la hoja seguía abierta, debajo): no pasaba nada.
- La primera vez sí salía porque la hoja se carga aparte (`lazy`) y llega en un render posterior, al final del `<body>`.

## El arreglo

- **Capas (`src/lib/capas.js`):** lo que se abre desde una ventana queda arriba de ella, sin depender del orden del `<body>`.
  - `CapaDeAfuera`: cada `PantallaCompleta` y cada `Fijo` le dicen a lo que llevan adentro en qué número quedaron. Pasa también a través de los portales.
  - `capaEncimaDe(nombre, deAfuera)`: el número de la capa, o uno más que la de afuera si el suyo no le gana.
  - Una hoja «ventana» abierta desde la página («ventana») queda en 2001. «Cambiar el nombre» abierto desde esa hoja, en 2002. Un aviso (9000) o el editor de Carrete (6000) se quedan en el suyo.
  - No hizo falta una capa nueva ni tocar las pantallas: la regla vive en la pieza (`PantallaCompleta`, `Fijo`) y vale para todas.
- **La hoja vacía (`src/lib/stickers/ficha.js`, `carga.js`):** un workout del plan anotado a mano no tiene marcas con hora, y `cargaSesionHecha` devolvía `null` («Todavía no hay nada que contar»).
  - `guiadoAMano(registro, dia)`: lo anotado en `registro.exercises` (kilos, reps, vueltas), con los nombres del día del plan.
  - `entrenoAMano(...)`: la ficha con eso, **sin tiempo**. El día: el de «Marcar como hecha» (o hoy).
  - `cargaSesionHecha` recibe `dia` (lo pasan `HojaDeSesion` y `ResumenDeSesion`) y lo usa cuando no hay entreno guiado.

## Pruebas

- `scripts/prueba-capas-encimadas.mjs` (`npm run prueba:capas-encimadas`; pesada: levanta Vite y WebKit). Monta las piezas reales (`scripts/capas-encimadas/`) y toca de verdad. Falló antes del arreglo (5 de 5) y pasa después:
  1. Página + hoja en el mismo render: la hoja queda encima y su «Cerrar» la cierra.
  2. Cerrada, «Compartir» la abre otra vez, encima.
  3. Página + «¿Cómo te mueves?» en el mismo render: encima.
  4. Tres ventanas anidadas en el mismo render: el toque le llega a la de más adentro.
- `scripts/prueba-capas.mjs`: la regla pura de `capaEncimaDe`.
- `scripts/prueba-stickers-a-mano.mjs` (en `npm run pruebas`): lo anotado da ejercicios, series, reps, kilos y volumen; sin tiempo; nada anotado sigue sin stickers. Falló antes (`entrenoAMano` no existía).

## Lo que cambió `7f7a96e` a «ventana» y se abre encima de otra ventana

| Pieza | Desde | ¿Tenía el problema? |
|---|---|---|
| `HojaDeStickers` (vía `HojaDeSesion`) | Página del workout del plan con `conStickers` (⇪ de «Tus entrenos», cuadrito de Home) | **Sí.** Se montan juntas. Arreglado. |
| `HojaDeStickers` | Página del entreno libre (`ResumenLibre`) con `conStickers` | **Sí**, igual. Arreglado. |
| `CambiarNombre` | Hoja de stickers y página del entreno libre | No en la práctica: se abre con un toque, después. Ahora queda arriba siempre. |
| `ElegirActividad` («¿Cómo te mueves?») | Página del entreno libre | No en la práctica: se abre con un toque. Cubierta por la prueba (caso 3). |
| `HojaDeAcciones` (menú «···») | Página del entreno | No en la práctica: se abre con un toque. Ahora queda arriba siempre. |
| `Confirmacion`, `DialogoNombre` | Cualquier ventana | No: van en «aviso» (9000). |
| Listas y menús (`ListaDesplegable`, `HojaDeOpciones`, `MenuDeAcciones`) | Cualquier ventana | No: van en «lista» (7000). |
| `HojaDeStickers` desde Mis métricas (`DetalleDeEntreno`) | La página de métricas (no es ventana) | No: se abre con un toque y no hay ventana debajo. |
| `HistorialCompleto` con la página del entreno encima | «Tus entrenos» | No: la página es hermana (no va adentro) y se monta después, al tocar una fila. |

Queda una cosa sin cubrir por la regla: dos ventanas **hermanas** (ninguna va dentro de la otra) siguen dependiendo del orden del `<body>`. Hoy no hay un caso donde se monten juntas.

## Para probar en el iPhone

Cerrar la app por completo, abrirla, ir a «Tus entrenos», tocar ⇪ en un workout del plan, cerrar la hoja, salir de la página y tocar ⇪ otra vez. La hoja debe salir las dos veces.
Y un workout del plan anotado a mano (sin «Iniciar entreno»): ⇪ debe enseñar stickers con los ejercicios, series y kilos, sin tiempo.
