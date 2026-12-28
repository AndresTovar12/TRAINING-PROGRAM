# Servidor MCP de Training Lab

Conecta Training Lab con la IA de cada persona: Claude y ChatGPT (conectores) y
Claude Code, Codex y Hermes (MCP). Los cinco usan la misma liga:

    https://training-program-kappa.vercel.app/mcp

Vercel pasa esa dirección a esta función (ver `rewrites` en `vercel.json`).

## Cómo entra la IA

1. La IA llama sin permiso → 401 con la pista de dónde pedirlo
   (`WWW-Authenticate` → `/.well-known/oauth-protected-resource/mcp`).
2. El servidor de permisos es Supabase Auth (OAuth 2.1 Server, con registro
   dinámico de clientes). Se enciende en el panel de Supabase:
   Authentication → OAuth Server, ruta de autorización `/oauth/consent`.
3. La persona entra a Training Lab y ve `/oauth/consent`
   (`src/features/ia/PermisoIA.jsx`): "Claude quiere usar tu cuenta" → Permitir.
4. La IA recibe un token de Supabase de ESA persona. Cada consulta de esta
   función viaja con ese token: las reglas de la base (RLS) aplican solas.

## Archivos

- `index.ts` — solo conecta `servidor.ts` a la red.
- `servidor.ts` — recibe la petición, revisa el permiso y arma las herramientas
  según el rol (atleta / coach / administrador). Habla MCP con `@modelcontextprotocol/server` 2.x (protocolos de 2025 y 2026-07-28).
- `tipos.ts` — lo único que las herramientas usan del servidor MCP (`registerTool`).
- `atleta.ts`, `coach.ts`, `admin.ts`, `comunes.ts` — las herramientas.
- `misplanes.ts` — «Mis planes»: el catálogo del profesional (ver la sección de abajo). Lo reciben coach y administrador.
- `misvitrina.ts` — «Mi vitrina»: planes a la venta, con confirmación para lo que toca dinero o es público.
- `mensajes.ts` — los mensajes con los atletas (mandar pide confirmación).
- `entrenos.ts`, `metricas.ts` — lo que entrenó una persona: un día, una semana, un periodo, su progreso y Salud (solo lectura). Los números salen de las mismas funciones que la
  pantalla Entrenos y métricas. Salud está apagada solo para ChatGPT (OpenAI no la acepta todavía); se cambia al momento con el secreto `CONECTOR_SIN_SALUD` (`nadie` = prendida para todas; ver `config.ts`).
- `plan.ts` — leer y escribir planes con la forma exacta de la app, y de quién
  es cada programa (ver «Equipo por atleta»).
- `app/` — COPIAS de `src/lib` (misma cuenta de "qué me toca hoy" que la app, y
  las palabras de cada oficio). No se editan aquí:
  `node scripts/compartir-con-mcp.mjs` las copia y `npm run check` falla si se
  desfasan.

## Equipo por atleta (Etapa 2)

Un atleta puede tener, además de su coach principal, un equipo de profesionales
(un fisio, por ejemplo) que ÉL acepta. Cada profesional arma SU programa:
`plans.profesional_id` (null = el del coach principal). Los registros del atleta
van aparte, por programa: `wr:sessions` y `wr:cursor` para el principal (como
siempre) y `wr:sessions@<id>` y `wr:cursor@<id>` para cada profesional del equipo
(`claveDeRegistro`, en `plan.ts`). `wr:wellness` y `wr:onerm` son de la persona.

- `planActivo(quien, id)` es el del coach principal. `planesActivos` trae TODOS
  con de quién es cada uno («Beto (coach)», «Juan (fisio)»); un programa se ve
  mientras su profesional siga en el equipo. `planQueEdito` es el que esta persona
  cambia: el suyo (su coach principal, el principal; un fisio del equipo, el
  suyo); solo el master elige con `de`.
- Atleta: `ver_mi_plan`, `ver_mi_dia`, `ver_mi_semana` y `ver_mi_progreso` lo dan
  todo junto y cada cosa dice «de» quién es; con el argumento `de` (un nombre,
  «coach» o «fisio») se pide uno solo. Quien ya dio de alta no manda sesiones
  (su programa solo se consulta). `anotar_entrenamiento` guarda en la clave del
  programa correcto y, si hay dos posibles, pregunta de cuál.
- Coach y fisio: `listar_atletas` incluye a los del equipo, con su plan y
  «va también con…»; `ver_atleta`, `ver_plan_de_atleta`, `ver_dia_de_atleta` y
  `ver_registros_de_atleta` juntan los programas (con `de` se filtra). Las
  herramientas que escriben solo cambian el programa de quien llama.
- Sin equipo, las respuestas son EXACTAMENTE las de antes (no aparece ningún
  `de`).
- Palabras (27 dic 2026): el conector habla igual con todos los profesionales («atleta», «plan»), aunque en la app cada oficio tenga las suyas. No usa palabras de medicina: OpenAI
  rechazó la primera versión por eso, y `scripts/prueba-conector-palabras.mjs` lo vigila. Terminar o reabrir el programa de un atleta es solo de la app.
- Las notas de consulta de un fisio NO entran al conector: no hay ninguna
  herramienta que las lea ni las escriba.

## Cuándo pregunta la IA (23 nov 2026; antes, 7 oct)

Andrés quiere «un asistente que entiende a la primera»: pregunta solo lo que de verdad bloquea, decide lo demás con buen criterio y lo dice.
Tres clases de dato (`preguntas.ts`, y arriba de todo en las instrucciones de `servidor.ts`, dentro de los primeros 512 caracteres):

- **BLOQUEA (se pregunta, todo junto, en UN mensaje con opciones numeradas):** a qué atleta o a qué día, si no lo dijo; un ejercicio que no está
  en el catálogo (caso «uno»: la IA vuelve a llamar con el nombre exacto SIN preguntar; «varios»: cuál; «ninguno»: «¿lo creo?»); borrar,
  reemplazar un plan o un video, asignar, mandar mensajes y lo que toca dinero (con su `confirmado: true`, como siempre).
- **SE SUPONE Y SE DICE (no se pregunta):** la cantidad que falta (3 × 10; `sin_cantidad_ok` la deja vacía), «por lado» en un ejercicio a una
  pierna o un brazo, las biseries y circuitos como vinieron escritos (`grupo`), el tipo de sesión (sale de su Disciplina) y, en
  `crear_ejercicio`, la categoría y el grupo muscular del ejercicio más parecido. `exigirRespuestas` los completa en lo que se va a guardar y
  las respuestas traen `supuestos`: la IA los dice en UNA línea que termina en «¿Cambio algo?». Lo que el plan ya tenía no se toca ni se comenta.
- **NUNCA SE PREGUNTA AL CREAR:** video, foto, descripción, notas, ni completar fichas viejas (como mucho, una línea al final).
- **La prisa** va en las instrucciones (el conector no ve el mensaje): mensaje corto o con «rápido», «ya», «así nomás» = máximo UNA pregunta.
- **Cómo quiere cada persona que le pregunten NO se guarda en Training Lab** (Andrés, 23 nov 2026: «la persona entrena a su IA»). Cada IA
  ya tiene su memoria (ChatGPT, Claude, los archivos de instrucciones de Claude Code y Codex): las instrucciones le piden recordarlo ahí y
  respetarlo. Lo único que el conector hace solo es «decide tú»: si la IA manda `decide_tu: true` (en `crear_plan`, `editar_dia` o
  `guardar_en_mis_planes`), un nombre con UN solo parecido en el catálogo se toma como ese y se dice en `supuestos`. Se probó guardarlo en
  `user_app_state` y se quitó el mismo día: era tenerlo dos veces.

Antes (7 oct) también frenaban la cantidad, el «por lado», las biseries nuevas y «agrupar» (6 ejercicios sin grupo); se pasaron a «se supone».
Prueba: `scripts/prueba-mcp-preguntas.ts` (36 grupos, con los casos de la spec del 23 nov al final).

## La sesión en palabras: todos los editores (23 nov 2026)

La IA escribe Running, Cycling, Swimming, Triatlón, Híbrido, Deporte, el calentamiento y la clase como se lo diría al coach, y el conector
guarda EXACTAMENTE la forma de los editores de la app. Spec: `docs/superpowers/specs/2026-11-23-conector-v2.md`.

- Cada sesión de `crear_plan`, `editar_dia` y `guardar_en_mis_planes` acepta `disciplina` (decide el editor), `lugar` (Cycling), `piezas`
  (Running, Cycling, Swimming, Triatlón → `day.tramos`), `sets` (Híbrido → `day.hibrido.sets`), `deporte` (→ `day.deporte.items`),
  `calentamiento`, `enfriamiento` y `clase`. Los valores, en palabras: «15 min», «1 km», «4:20-4:30», «zona 2», «250 W», «1:45 /100 m»,
  «hasta recuperarse», «en menos de 60 seg».
- **Sale del código de los editores, no de una lista aparte** (decisión de Andrés): las piezas, sus palabras, unidades, intensidades y
  constructores viven en `src/lib/catalogoDeLaLista.js`, `hibrido.js` y `catalogoDeDeporte.js`, que usan los editores Y el conector. El esquema
  que ve la IA se genera de ahí (`guiaDeEscritura`). Lo único escrito a mano son los lectores por tipo de dato, en `src/lib/sesionEnPalabras.js`
  (con su inverso). `scripts/prueba-sesion-en-palabras.mjs` (en `npm run pruebas`) recorre los catálogos y falla si una opción no se puede
  escribir, no llega al atleta o al reloj, o no se lee de vuelta igual.
- **Al guardar** cada sesión pasa por `pasosDeLaSesion` y `pasosParaElReloj` (copias de la app): si una sesión nueva no le da pasos al atleta,
  no se guarda y se dice qué falta; si sale bien, la respuesta trae `asi_lo_vera_el_atleta` (3 a 6 líneas, y si llega al Apple Watch).
- **Al leer** (`ver_dia_de_atleta`, `ver_plan_de_atleta`, `abrir_de_mis_planes`) el día trae lo de su editor en las mismas palabras: se puede
  mandar de vuelta tal cual. `editar_dia` conserva lo que la IA no mandó (como la clase), salvo si manda ejercicios de Gym.
- La ficha: `crear_ejercicio`, `crear_ejercicios` y `editar_ejercicio` aceptan `disciplinas` (por su nombre de la app), `unidad`, `carga`, `guiado` y `duracion_s` (migraciones 07 y 08).

## Lo que pidió Andrés tras dos conversaciones con ChatGPT (1 dic 2026)

Fuente: `docs/conector-conversaciones-nov-2026.md` (cargar los PDF de Gallos Negros). Todo es del conector; la app no cambia.

| # | Problema | Arreglo |
|---|---|---|
| 1 | No podía leer la Disciplina de una ficha | `fichaCorta` (ver y buscar ejercicios) trae `disciplinas` («sin disciplina» si no tiene), `unidad`, `peso_o_intensidad` y `video` («sin video»). |
| 2 | No sabía qué fichas creó (releía el chat) | `buscar_ejercicios` acepta `creados_por_mi`, `desde`, `sin_video`, `sin_disciplina`. |
| 3 | Buscaba parecidos solo por palabras (dio «RDL» por inexistente) | `ver_nombres_del_repertorio`: la lista completa de nombres en una llamada; la IA compara. |
| 4 | Creó 34 fichas sin enseñarlas | `crear_ejercicios` (hasta 60): sin `confirmado` devuelve la tabla (nombre, Disciplina, categoría, equipo del ejercicio, video); con el sí, las crea. |
| 5 | Guardó y asignó el plan de un jalón | `crear_plan`, `asignar_de_mis_planes` (programa o rutina) y `copiar_plan_a_atleta` van en dos pasos: sin `confirmado` devuelven la vista previa (`vistaPreviaDelPlan`: semana por semana, supuestos, así lo verá el atleta). Un workout a un día sigue directo. |
| 6 | Preguntaba en muchas rondas | Las instrucciones dicen cómo cargar un plan desde un documento: nombres de una vez → `crear_ejercicios` → `crear_plan` con todo (las dudas vuelven juntas) → vista previa → confirmar. |
| 7 | Avisaba «se pierden sus videos» sin tener | `borrar_ejercicio` dice si tiene video y en qué planes y Mis planes se usa (`dondeSeUsa`). |
| 8 | «pesas» y «Gym» | Las Disciplinas siempre con el nombre de la app (`nombreDeDisciplina`, `disciplinaDesdeTexto`; también al leer una sesión, `palabrasDeSesion`). El nombre interno se sigue entendiendo. |
| 9 | Confundía Disciplina y tipo de sesión; no sabía qué arma cada una | `ver_catalogos` trae `disciplinas` (qué arma cada una, `QUE_ARMA`) y `que_es_cada_cosa`; las descripciones de `tipo` y `disciplina` dicen cuál es cuál. |
| 10 | «Un set cada uno» lo leyó como «una serie» | La descripción de `grupo` y las instrucciones definen Set (bloque) y series (vueltas); al separar, cada ejercicio va en su propio Set. |
| 11 | «Plantilla» no existe en la app | Se quitaron `guardar_plantilla`, `aplicar_plantilla` y `borrar_plantilla`. Un día guardado es un workout y una semana, una rutina (Mis planes). `asignar_de_mis_planes` con una rutina y `fase`/`semana` la pone dentro de esa semana. |
| 12 | «Equipo», «clase» y «tipo» con varios sentidos | Nunca a secas: `equipo_del_ejercicio`, `equipo_de_profesionales`, «tipo de sesión», «qué es en Mis planes». |
| 13 | «Gallos Negros» guardado cuatro veces | `guardar_en_mis_planes` con `reemplazar_a` (y `confirmado`) cambia el contenido de uno ya guardado; se queda en su carpeta. |
| — | «Esa consulta devolvió un error» con un atleta sin plan | `ver_plan_de_atleta` contesta normal: `tiene_plan: false`. |

Pruebas nuevas al final de `scripts/prueba-mcp-preguntas.ts` y `scripts/prueba-mcp-misplanes.ts`.

**La pieza que habla MCP (1 dic 2026, mismo día):** Claude abría con el protocolo `2026-07-28` y la librería vieja (`@modelcontextprotocol/sdk` 1.30.1, que
llega solo hasta `2025-11-25`) le contestaba 400; Claude reintentaba con la vieja y seguía (3 o 4 veces al día, sin efecto visible). Se cambió a la v2,
`@modelcontextprotocol/server` 2.4.0 (zod `^4.2.0`), que atiende las dos eras con la misma fábrica:
- `servidor.ts`: `servidorPara(quien)` arma el servidor de la persona; `createMcpHandler` (UNA vez, `responseMode: 'json'`, sin sesiones) lo atiende y la persona
  viaja en `authInfo.extra.quien`. El permiso se sigue revisando ANTES (401 con la pista), igual que siempre. Lo que la pieza conteste con 400 o más queda en los
  registros con su motivo.
- `conEsquemas` envuelve en `z.object` la lista de datos de cada herramienta (la v2 pide objetos de zod; las herramientas siguen escribiendo listas sueltas).
- Los archivos de herramientas ya no importan nada de la pieza: `tipos.ts` dice lo único que usan (`registerTool`).
- Prueba de punta a punta: `scripts/prueba-mcp-protocolo.ts`, con un cliente REAL de 2025 (la librería vieja, como ChatGPT) y uno de 2026-07-28 (la nueva, como
  Claude), más una petición a mano de 2026 y la separación entre personas.

## Agentes con archivos (23 nov 2026)

Para «entra a mi Drive, saca estos videos y pónselos a estos ejercicios»: el agente (Claude Code, Codex, Hermes) junta sus herramientas de
archivos con estas (`medios.ts`). En un chat sin archivos (ChatGPT o Claude normal) se usan ligas.

| Herramienta | Qué hace |
|---|---|
| `pedir_subida` | Por cada archivo (ejercicio, tipo, nombre, tamaño exacto, tipo de contenido), el permiso de la MISMA función `r2-upload` de la app (mismos topes, bucket y espacio). Devuelve `subir_a` (PUT; vale 6 horas, como en la app) y `url`. Dice cómo subir (con `Cache-Control` de la app) y que, con ffmpeg, primero se ponga el índice: `ffmpeg -i entrada -c copy -movflags +faststart salida.mp4`. |
| `poner_medio_a_ejercicio` | La `url` de la subida o una liga de YouTube, TikTok, Instagram o Vimeo (las de `app/ligas.js`, las mismas de la app). Rol: ejemplo, explicación o portada. Guarda como `addExerciseMedia`; la portada en `cover_image_url` (o en «tu versión» si el ejercicio es de la app). Por defecto agrega. |

- Todo va en lote (hasta 50), con el resultado de cada uno: si uno falla, los demás siguen.
- Más de uno a la vez, reemplazar o pisar una portada piden `confirmado: true`; sin él se devuelve la lista «archivo → ejercicio» para
  enseñarla (adivinar a qué ejercicio va cada archivo se presta a errores: es de «bloquea»).
- Las direcciones propias son las de `r2-upload` (`HOSTS_PROPIOS`); `scripts/prueba-mcp-medios.ts` revisa que sigan iguales.

**Lo que falta para tareas en lote** (revisado el 23 nov 2026):
1. Completar o cambiar fichas de muchos ejercicios a la vez: `editar_ejercicio` va de uno en uno (y cada llamada relee el repertorio).
2. Ordenar el repertorio por categorías en lote: lo mismo (uno por uno).
3. Quitar un video suelto o ver los medios de un ejercicio: solo se puede reemplazar; no hay `ver_medios` ni `quitar_medio`.
4. La portada automática de un video (la app la saca sola al subir): por el conector no se genera.
5. El conector no puede comprobar que el agente le puso el índice al video ni que el PUT terminó: confía en el `url` que le mandan.

## La ciencia de un plan (7 oct 2026) — QUITADA el 26 oct 2026

**Andrés, 26 oct 2026: «nadie la usa y solo estorba».** Se quitaron `ver_ciencia_del_plan`, `editar_ciencia` y el argumento `ciencia` de `crear_plan`, `guardar_en_mis_planes` y de las fases. Lo que los planes ya traían se conserva en `data.ciencia` (no se muestra ni se borra). Lo de abajo queda como historia.

Antes la pestaña «Ciencia» era texto fijo del programa de Andrés. Ahora es DATO de cada plan: recuadros con título y
texto (`lib/ciencia.js`, copiado a `app/ciencia.js`) que el atleta lee en la tarjeta «Ciencia» de Home.

- Viven en dos sitios: `plans.data.ciencia` (todo el plan) y `fase.ciencia` (una fase, viaja con ella). La foto del plan
  (`plans.data.foto`) y la de cada fase (`fase.image`) son cosas parecidas: las pone el coach en la app, la IA no las toca.
- `crear_plan` acepta `ciencia` (del plan) y `ciencia` dentro de cada fase. `ver_ciencia_del_plan` lee los textos
  completos y `editar_ciencia` agrega, cambia por título, quita o reemplaza (modo `reemplazar` + `reemplazo_ok`).
  `ver_plan_de_atleta` solo nombra los recuadros (sin texto) para no inflar la respuesta.
- NO se inventa: la nota de `instrucciones` y las descripciones dicen que solo se escribe si la persona la pidió o la dio.
- Reglas de preguntar de siempre: `reemplazar` que se lleva recuadros que ya estaban NO guarda y dice qué preguntar;
  reemplazar un plan entero (`crear_plan` con `reemplazar`) conserva la foto del plan y NO pasa la ciencia vieja al plan
  nuevo (explicaba otro plan): se avisa y queda en el historial. Un título que no existe al quitar, o un texto de más de
  8000 caracteres, es un aviso (no se acorta en silencio).
- `guardarFases` conserva todo lo demás de `plans.data` (`...plan.data`): cualquier herramienta que reescriba las fases deja
  la foto y la ciencia como estaban. Lo único que arma `data` desde cero es `crear_plan`.

## Mis planes (13 oct 2026)

Andrés vio a ChatGPT decir «el conector no puede guardar un plan progresivo en Mis planes»: la IA tiene que poder lo que hace la app. «Mis planes» es el catálogo de
cada profesional: **programas** (por fases), **rutinas** semanales, **workouts** (un día) y **clases** (un workout con video), en carpetas. Lo guardado es una COPIA.
Mismas tablas que la app (`src/lib/misPlanes.js`, `misPlanesDatos.js` → copiado a `app/`): programa → `programas_guardados`; rutina (kind `week`) y workout/clase
(kind `day`) → `routine_templates`; carpetas → `carpetas_planes`. La base (RLS) hace que cada quien toque solo lo suyo.

| Herramienta | Qué hace |
|---|---|
| `ver_mis_planes` | La lista, con tipo, carpeta y resumen; filtra por tipo, carpeta (con subcarpetas) o texto. |
| `abrir_de_mis_planes` | Lo de dentro, de a poco: programa → fases → semanas → días → ejercicios (`fase`, `semana`, `dia`). |
| `guardar_en_mis_planes` | (1) Del plan de un atleta: programa entero, `fases_elegidas`, una `semana` (rutina) o un `dia` (workout/clase), con `solo_tipos`/`sin_tipos`. (2) Armado desde cero (`tipo` + `fases`/`sesiones`), con las mismas preguntas que `crear_plan` (no guarda hasta que se contestan). |
| `cambiar_en_mis_planes` | Nombre, descripción, carpeta (mover no toca la fecha de «cambiado», igual que la app). |
| `duplicar_en_mis_planes`, `borrar_de_mis_planes` | Copia con «(copia)»; borrar (no se recupera). |
| `crear_carpeta`, `cambiar_carpeta`, `borrar_carpeta` | Hasta 5 niveles; no repite una carpeta; al borrar, lo de adentro SUBE un nivel (nada se pierde). |

**Tanda 2 — darle lo guardado a los atletas (14 oct 2026):**

| Herramienta | Qué hace |
|---|---|
| `asignar_de_mis_planes` | Le da una COPIA a uno o varios atletas, como el «Asignar» de la app (`src/lib/asignar.js`). Programa o rutina: se vuelve su plan (ids de fase nuevos, foto y ciencia incluidas) y REEMPLAZA el que tuviera; si alguien ya tiene plan y no viene `reemplazar: true`, no asigna a NADIE y dice quiénes (la rutina vacía cuenta como «sin plan»). Workout o clase: va en un `dia` de la semana en que va HOY cada atleta (con `fase` y `semana`, en esa), agregando o con `si_hay_sesion: "reemplazar"`; quien no tiene plan se salta. Primero se encuentra a TODOS; si uno no existe, no se toca a nadie. Cada atleta va por separado: si a uno le falla, los demás siguen. |
| `copiar_plan_a_atleta` | Crea o reemplaza el plan de UN atleta copiando otro, en un paso y sin pasar por Mis planes: `desde_atleta` o `desde_mis_planes`, con `fases_elegidas` y `solo_tipos`/`sin_tipos`. |

«La semana en que va hoy» usa el mismo puntero que la app del atleta (`wr:cursor`, `dondeVa`). Reemplazar un plan no pierde nada: la base guarda la versión anterior (`deshacer_cambio_del_plan`).


Cosas a saber: una cosa guardada se pide por nombre o por id (`id` si hay dos con el mismo nombre; la herramienta lo pide); una carpeta, por nombre o ruta
(«Fútbol › Fuerza»), y `"sin carpeta"` es arriba de todo. La IA no puede crear una CLASE (no sube videos): solo guarda la que ya viene en el día de un atleta.
`armarFasesDeLaIA` (en `coach.ts`) arma las fases para `crear_plan` y para guardar sin atleta. **Falta (siguientes tandas):** los mensajes y las métricas del reloj.

Prueba: `scripts/prueba-mcp-misplanes.ts` (desde esta carpeta: `deno run -A --config deno.json ../../../scripts/prueba-mcp-misplanes.ts`), con una base en memoria que guarda y borra.

## Mi vitrina (14 oct 2026, tanda 3)

Donde un profesional pone planes a la VENTA (`src/lib/vitrinaApi.js`, `FichaDelPlanEnVenta.jsx`; tablas `vitrina_planes` y `vitrina_versiones`). Archivo: `misvitrina.ts`.
`app/vitrinaDatos.js`, `paraQuien.js` y `oficios.js` son copias (precios mínimos, tipo de cobro, liga, edades, deportes y equipo: las mismas reglas que la ficha de la app).

| Herramienta | Qué hace |
|---|---|
| `ver_mi_vitrina` | Tus planes con estado, qué vendes, precio, para quién es, suscriptores y liga pública; dice si los cobros ya están abiertos. |
| `guardar_en_vitrina` | Arma la ficha. Uno NUEVO (`desde` = algo de Mis planes, o `biblioteca: true`, más `precio_mxn`) nace BORRADOR: nadie lo ve. Cambia uno existente con `plan`. Reglas de la app: mínimo $500 (programa y rutina) o $100 (workout, clase, biblioteca); workout y clase = pago único y sin chat ni técnica; biblioteca = membresía; ventana de 1 a 4 semanas; la liga se decide una vez. No sube foto ni video. |
| `publicar_en_vitrina` | Lo vuelve público (RPC `publicar_plan`: copia lo de Mis planes como versión nueva). |
| `retirar_de_vitrina`, `borrar_borrador_de_vitrina` | Retirar (quien ya paga lo conserva) · borrar solo lo que NUNCA se publicó. |

**Confirmación de verdad (no solo en el texto):** `publicar_en_vitrina`, `retirar_de_vitrina` y cambiar la ficha de un plan que YA está publicado (su precio o su nombre se ven al momento, porque la página pública lee la ficha viva) no hacen nada sin `confirmado: true`: sin él devuelven `{ motivo: 'falta_confirmacion', va_a_pasar | cambiaria }` para que la IA se lo enseñe a la persona. Un borrador se arma y se cambia libremente. La IA no inventa el precio: lo pregunta.

Prueba: `scripts/prueba-mcp-vitrina.ts` (base en memoria compartida: `scripts/mcp-prueba-comun.ts`).

## Mensajes y métricas del reloj (14 oct 2026, tanda 4)

**Mensajes** (`mensajes.ts`; `src/lib/mensajesApi.js`, `docs/sql/2026-10-10-mensajes.sql`). Una conversación es el PAR (atleta, profesional); quien llama es siempre el profesional.

| Herramienta | Qué hace |
|---|---|
| `ver_bandeja_de_mensajes` | Tus conversaciones (función `bandeja`): lo último, lo sin leer y las técnicas por revisar. |
| `leer_conversacion` | Los mensajes (30 por defecto, `antes` para ir atrás). Las fotos, videos y notas de voz solo se MENCIONAN (ni su dirección); una técnica trae su ejercicio y su estado. **Leer NO marca «visto»**: el atleta no tiene por qué creer que su coach lo leyó. |
| `enviar_mensaje` | Solo texto (≤ 4000). Sin `confirmado: true` devuelve el mensaje exacto; revisa `puede_escribir` también antes de enseñar la vista previa. |
| `ver_tecnicas_por_revisar`, `responder_tecnica` | Los videos de una serie sin contestar; contestar `correcta` o `corregir` (con texto) por la función `responder_tecnica` de la base. Sin `confirmado` no manda nada. La IA no ve el video: solo si la persona ya lo vio. |

No incluye borrar mensajes, mandar archivos ni la marca de segundo en el video.

**Métricas del reloj** (`metricas.ts`; `src/features/metricas/`). Solo LECTURA. Los cálculos son los de la app: `derivaDelAtleta` y compañía se copian a `app/metricas/` (`compartir-con-mcp` ahora copia subcarpetas), así la IA dice los mismos números que ve el coach.

| Herramienta | Qué hace |
|---|---|
| `ver_metricas_de_atleta` | Condición, fatiga y forma con su lectura, la rampa, 8 semanas, esta semana contra la pasada, zonas de 4 semanas, recuperación contra lo normal DE ESE atleta y los últimos 5 entrenos. |
| `ver_entrenos_de_atleta`, `abrir_entreno_de_atleta` | La lista (filtros de fecha y deporte; ritmo en min/km o velocidad en km/h según el deporte) y el detalle de uno (zonas en %, vueltas). Sin gráficas segundo a segundo. |
| `ver_recuperacion_de_atleta` | Pulso en reposo, HRV, sueño, pasos, VO2 y peso, día por día. |

**Acceso con IA** (`accesoIA.ts`, 27 dic 2026). El atleta autoriza en su app que la IA de su coach consulte sus datos de salud y sus entrenos (`accesos_ia`, nace apagado; solo el servidor pregunta, con `con_acceso_ia`). Sin autorización, con `acceso_autorizado: false` y un mensaje: las cuatro de métricas y `ver_registros_de_atleta` no traen nada; `ver_atleta` y `ver_dia_de_atleta` traen el plan sin lo anotado, lo hecho, el bienestar, los 1RM ni el diagnóstico de Salud; `listar_atletas` va sin las sesiones de la semana; las técnicas, sin el detalle de la serie. Los planes se arman y se mueven igual. Vale para el coach, el equipo y el administrador. Si no se puede preguntar, la herramienta avisa y no enseña nada. **Toda herramienta nueva que devuelva salud o entrenos de otra persona pasa por `tieneAccesoIA`.**

**Demo workouts** (`marcar_demo_workout`, en `misplanes.ts`): solo el dueño (para otro coach la herramienta ni existe), solo un workout; es PÚBLICO, así que pide `confirmado: true`.

**Confirmación de verdad:** además de `publicar_en_vitrina` y compañía, `enviar_mensaje`, `responder_tecnica` y `marcar_demo_workout` no hacen nada sin `confirmado: true`.

Pruebas: `prueba-mcp-mensajes.ts` (4 grupos), `prueba-mcp-metricas.ts` (4 grupos) y el grupo del demo en `prueba-mcp-misplanes.ts`.
**Falta:** nada de la lista de paridad de 14 oct (ver «Mis planes», «Mi vitrina» y esta sección). Fuera a propósito: importar entrenos, la pestaña Fuerza, escribir los umbrales de pulso del atleta, la ciencia de planes de otros.

## Clases en video (13 oct 2026)

Una sesión puede traer una clase en video arriba de sus ejercicios: `sesion.clase = { url, duracion?, inicio?, fin? }` (`src/lib/clases.js`, copiado a `app/clases.js`).
La IA no sube videos, así que la clase nunca viaja en lo que manda; el conector la cuida:

- **Al leer** (`ver_plan_de_atleta`, `ver_dia_de_atleta`): el día dice `clase_en_video` (la duración, si se sabe).
- **`editar_dia`**: cada sesión nueva hereda la clase de la que ya estaba (la del mismo nombre, o la que ocupaba ese lugar). Solo se va con `quitar_clase: true`.
- **`guardar_plantilla`** (día): la plantilla lleva la clase y su `resumen` la marca como «Clase», igual que cuando la guarda la app; así sale en Mis planes y en la biblioteca de clases.
- **`aplicar_plantilla`** (día): el día recibe la clase de la plantilla.

Prueba: el grupo «clases en video» de `scripts/prueba-mcp-preguntas.ts`.

## Publicar

Con la CLI de Supabase:

    supabase functions deploy mcp --no-verify-jwt

`--no-verify-jwt` porque la función revisa el permiso ella misma: tiene que
contestar 401 con la pista de dónde pedirlo, y dejar leer sus metadatos sin
sesión.

Sin la CLI (como se hizo el 25 sep 2026): el repositorio es público, así que se
despliega un `index.ts` de tres líneas que importa `servidor.ts` desde GitHub,
fijado a un commit:

    import { manejar } from 'https://raw.githubusercontent.com/AndresTovar12/TRAINING-PROGRAM/<commit>/supabase/functions/mcp/servidor.ts'
    Deno.serve(manejar)

Supabase baja ese código al desplegar, así que un commit nuevo no cambia nada
hasta volver a desplegar con su número.

## Entrenos cambiados de día (14 dic 2026)

El atleta puede pasar un entreno a otro día («Cambiar de día» en su app; `wr:dias`, ver `src/lib/cambiosDeDia.js`). `ubicarDia` ya lo cuenta:

- `ver_dia_de_atleta`, `ver_atleta`, `ver_mi_dia`: sale en su día nuevo con `movida` («movida por el atleta, era el martes 8»). El día que dejó lo dice en `cambiadas_de_dia`.
- `ver_mi_semana`: cada día con `movida` si se pasó a otro.
- `anotar_entrenamiento`: lo de ese día se guarda en la llave de la sesión, no en la del día.

Prueba: `scripts/prueba-mcp-dias.ts`.
