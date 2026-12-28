# Recorridos: cada pantalla se explica sola la primera vez (27 dic 2026)

**REGLA: toda pantalla nueva importante lleva su recorrido y aparece en «Recorridos».** Se agrega en `src/lib/recorridos.js` y sale sola en Mi perfil → Recorridos.

Los textos son de Andrés: no se retocan sin preguntarle. Dibujo aprobado: https://claude.ai/artifact/Y1WPAkFjSpmPx95nQBZvtg

## Cómo agregar uno

1. En `lib/recorridos.js`: `id`, `modo` (`coach` o `atleta`), `grupo`, `nombre` y sus `pasos` (pieza, título, frase y, si lleva, `dibujo`).
2. En la pantalla: marca cada botón con `data-recorrido="<pieza>"` y llama a `useRecorridoDePantalla(['<id>'], { activo: yaCargo })`. Dibuja `recorrido.elemento`.
3. Si hay que llegar hasta ahí desde Mi perfil → Recorridos, la app de ese modo abre la pantalla al recibir el pedido (`usePedido`).
4. Agrega sus textos a `scripts/prueba-recorridos.mjs`.

## Archivos

| Qué | Dónde |
|---|---|
| Qué recorridos hay, sus textos, a quién le salen y dónde cae la tarjeta | `lib/recorridos.js` |
| Cuándo sale | `lib/useRecorridoDePantalla.jsx` |
| La tarjeta y el foco | `components/RecorridoGuiado.jsx`, `components/recorrido.css` |
| Las animaciones, dibujadas con código | `components/DibujosDelRecorrido.jsx` |
| Lo que se dicen pantallas que no se conocen (pedido, entreno en curso) | `lib/recorridosEstado.js` |
| Buscar la pieza y saber si sirve | `lib/recorridosPieza.js` |
| La sección de Mi perfil | `features/profile/Recorridos.jsx` |

## Reglas que ya cumple

- Sale una vez. Cerrarlo o terminarlo cuenta como visto y se guarda en la cuenta (`useAvisosVistos`, `recorrido-visto:<id>`).
- Nunca dos al abrir la misma pantalla: el segundo espera a la siguiente vez.
- Un paso se salta si su botón no existe, está apagado o no aplica. Con menos de 2 pasos no sale, y no cuenta como visto.
- Espera a que la pantalla cargue. No sale encima de una ventana, un aviso o un permiso del iPhone, ni con un entreno o una carrera en curso.
- «Tu primer entreno» detiene el cronómetro hasta que se cierra. «Tu primera carrera» sale antes de «Iniciar».
- **Cuentas de antes del 28 dic 2026** (`CUENTAS_NUEVAS_DESDE`): no les sale ninguno solo, salvo «Tu cuenta» a los coaches y el Inicio del atleta la primera vez que un coach entra a modo atleta.
- Un coach no repite «Tu cuenta» ni «Entrenos y métricas» en modo atleta: comparten llave (`delCoach`).
- «Mostrar automáticamente» apagado: ninguno sale solo; desde la lista sí.
- La tarjeta nunca tapa el botón: abajo, arriba, a un lado, sin animación y, con letra enorme en una pantalla chica, el texto se desliza dentro.

## Detalles que se olvidan

- **Con plan, el Inicio del atleta no enseña «Entrenar»**: ese botón abre la sesión de hoy, no la lista de deportes.
- **Editor del plan**: con el plan guardado y sin cambios, «Guardar» está apagado; ese paso señala «Asignar» o se salta.
- **«Tu primera carrera» en el iPhone** se enseña sobre la pantalla de la página y luego entra la nativa: una tarjeta web no puede ir encima de una pantalla nativa.
- Un permiso del iPhone deja la app «inactiva»: `lib/appInactiva.js` lo dice y el recorrido espera.

Sin recorrido: Mensajes, Salud, Explorar, Stickers, Conectar con IA y Mi perfil.

## Pruebas

- `scripts/prueba-recorridos.mjs` y `scripts/prueba-recorrido-del-home.mjs`: textos, a quién le salen y el acomodo en seis pantallas.
- `scripts/prueba-recorridos-en-pantalla.mjs`: los enseña de verdad en WebKit, por partes (`coach`, `editores`, `atleta`, `antes`, `chico`, `grande`, `compu`, `letra`). No corre en GitHub.
