# Seguridad de Training Lab: qué se revisó, qué se arregló y qué falta

**Auditoría del 10 oct 2026** (pedido de Andrés: «arregla los temas de ciberseguridad»). Se revisó la base (Supabase), las funciones del servidor, el repositorio público, las dependencias y las cabeceras de la web.

## Regla de lectura (26 dic 2026, para siempre)

**Una cuenta solo puede leer de la base y del servidor lo que esa misma cuenta puede ver en las pantallas de la app.**

Base: `docs/sql/2026-12-26-lectura.sql` (aplicada por pasos; para regresar cualquiera, `docs/sql/2026-12-26-lectura-regresar.sql`).

- **Ejercicios, videos y portadas** (`exercises`, `exercise_media`, `video_posters`): se leen los propios, los de Training Lab, los de tu coach y su equipo, y los que salen en tus planes, tus guardados, tu historial, tus compras o los de un atleta que atiendes. `claves_de_planes` es el índice de qué ejercicios salen en cada plan; lo llenan disparadores `zz_anota_claves`. **Si una tabla nueva guarda planes o entrenos, necesita su disparador.**
- **Límite de atletas, comisión y vitrina suspendida**: viven en `poderes_del_profesional` (los leen el dueño y ese profesional). Las tres columnas de `profiles` siguen, vacías; si una app vieja escribe ahí, un disparador lo pasa a la tabla.
- **Compras**: con sesión solo se leen las columnas que usa la app. El correo de quien compra y los números de Stripe no.
- **Solo el dueño**: `apple_calendario`, `diagnosticos_salud`, `historial_del_marcador` y el ajuste de los depósitos. Los paquetes de lugares, solo profesionales.
- **`perfil_publico` y `plan_publico`** (apps de antes) ya no entregan los planes con precio que esas apps esconden.
- **Pruebas**: `scripts/prueba-lectura-base.mjs` (quién ve qué, con cuentas inventadas) y `scripts/prueba-tablas-abiertas.mjs` (le pregunta a la base de verdad si algo quedó abierto).
- **Falta**: el correo de otra persona (archivo 01, desde el 24 ene 2027) y las direcciones de los videos, que son públicas y permanentes.

## 26 dic 2026: lo que cambió y cómo se cuida

Base: `docs/sql/2026-12-26-seguridad.sql` (ya aplicada). Todo se agrega; las apps instaladas siguen igual.

- **Códigos de 6 dígitos** (`correo-previo`, `correo-de-la-cuenta`): el intento se gasta en la base ANTES de comparar (`gasta_intento_previo`, `gasta_intento_de_correo`). De 50 a la vez se comparan 5, y el bueno sirve una vez.
- **Frenos** (`frenos_de_uso`): contar y apartar es un solo paso con candado (`aparta_usos`). `login` aparta el lugar antes de la contraseña y lo suelta si no fue culpa de la persona. Siguen 8, 60 y 40 en 15 min.
- **Subidas** (`r2-upload`): la extensión la pone el servidor según el tipo, el tipo va firmado y hay 300 archivos por hora por cuenta (lo más que se ha visto en una hora son 9; el conector sube hasta 50 por lote).
- **Conector**: `supabase/functions/mcp/cuidado.ts` envuelve a todas las herramientas: límite de 1,000 por hora por cuenta, registro de cada cambio y marca en el texto de otras personas. Lo que toca cuentas pide una clave de un solo uso que vence en 10 minutos (`pideClave`).
- **El permiso de una IA** (trae `client_id`) no entra a `restablecer-contrasena`, `correo-de-la-cuenta`, `mi-cuenta` (exportar y eliminar), `mi-dinero` ni `comprar`. Supabase Auth tampoco le deja cambiar contraseña ni correo.
- **Registro de actividad** (`registro_de_actividad`): lo escriben la base y las funciones, solo lo lee el dueño, nadie lo edita y se borra a los 12 meses. Una herramienta nueva del conector necesita su frase en `src/lib/registroDeActividad.js` (lo cuida `scripts/prueba-registro-de-actividad.mjs`). El correo al dueño lo manda `avisa-actividad`.
- **Tipo de cuenta**: una sesión normal no puede volver a abrir su registro (`cuida_perfil_completo`).
- **Contraseñas en el código**: `.gitleaks.toml` + `.githooks/pre-push` (en la Mac, necesita `gitleaks`) + `.github/workflows/secretos.yml` (solo lo nuevo de cada subida). Nunca imprimen el valor.
- **Pendiente**: `supabase/migrations-pendientes/01_perfiles_sin_correo_ajeno.sql`, desde el 24 ene 2027 (cuando ya no abra ninguna versión de TestFlight anterior al 25 oct 2026).

Pruebas: `npm run pruebas` (base y pantalla); `scripts/simultaneo-seguridad.mjs` (50 a la vez en un Postgres local); `scripts/prueba-seguridad-funciones.ts` y `scripts/prueba-mcp-seguridad.ts` (Deno, el comando está arriba de cada una).

## Lo que ya estaba bien (no tocar)

- **RLS prendido en las 20 tablas**, con políticas por dueño / coach que lo atiende / master. El conector de IA habla con la sesión de quien lo usa (no con la llave de servicio).
- **Todas las funciones `SECURITY DEFINER` fijan `search_path`** y revisan `auth.uid()` por dentro (`resumen_datos_atleta` solo deja pasar al master o al coach de esa persona).
- **Entrar con usuario** pasa por la función `login`: el correo no sale nunca y el texto de error es el mismo exista o no el usuario. `email_for_login` no se puede llamar desde fuera.
- **Cabeceras** en `vercel.json`: CSP estricta (`script-src 'self'`), HSTS, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- **Almacenamiento**: `avatars` y `exercise-media` con tipos y tamaño limitados y políticas por carpeta/coach. `r2-upload` valida la sesión Y que sea coach antes de firmar.
- **Tokens de invitación**: 24 bytes de `crypto.getRandomValues`.
- **Historial de git**: revisado completo (340 commits): ninguna llave de servicio ni token; solo las contraseñas de `scripts/smoke.mjs` (commit `19bc668`, ya quitadas del archivo en `f53b4d2`).

## Lo que se arregló el 10 oct 2026

| Qué | Por qué importaba | Cómo quedó |
|---|---|---|
| Función `r2-check` **pública** (sin sesión) con las claves de Cloudflare R2 | Cualquiera podía leer y reescribir la política CORS del bucket; era una utilidad de configuración que «se desarma al terminar» y nunca se desarmó (no estaba ni en el repo) | Redesplegada como un `410` y con `verify_jwt: true` (sin sesión da `401`). Para quitarla del todo: panel de Supabase → Edge Functions → `r2-check` → borrar |
| 12 funciones `SECURITY DEFINER` ejecutables **sin sesión** (aviso del linter de Supabase) | Superficie innecesaria: `/rest/v1/rpc/...` las dejaba llamar a cualquiera | Migración `quitar_ejecucion_anonima_de_funciones_definer`: `anon` ya no puede ejecutarlas; las que usa la app siguen para `authenticated` y `service_role`; los disparadores (`guardar_campos_de_poder`, `pon_codigo_coach`) y `codigo_coach_libre` quedaron cerrados. Probado con sesión (RLS, RPC, disparador) y sin sesión (`401`) |
| Dependencia **sin usar** `react-router-dom` con 2 vulnerabilidades altas | Estaba en `package.json` pero no se importaba en ningún lado | Quitada; `npm audit fix` en las herramientas de compilación: `0 vulnerabilities` |
| Contraseñas de **6 caracteres** | Demasiado cortas | Mínimo **8**, sin las más usadas, sin solo números, sin el usuario adentro (`src/lib/contrasena.js`, con `scripts/prueba-contrasena.mjs`). Se exige también en las funciones `signup` y `activar-invitacion` (v11 y v5), no solo en el navegador |
| La app **no permitía cambiar la contraseña** (solo por SQL) | Sin eso no se podían rotar las claves expuestas | «Cambiar contraseña» en **Mi perfil › Perfil** (`CambiarContrasena.jsx`): pide la actual (se comprueba con la función `login`, sin abrir otra sesión), la nueva dos veces y la guarda con Supabase Auth. Una cuenta que solo entra con Google ve «Crear contraseña» |

## Lo que falta y NO puedo hacer yo

1. **Cambiar las 3 contraseñas que estuvieron en el repositorio público** (las de `andrestovar_admin`, `andrestovar` y `coach_prueba`, commit `19bc668`). Ahora se hace desde Mi perfil › Cambiar contraseña. Quitarlas del archivo no basta: siguen en el historial público.
2. **Interruptor «Leaked password protection»** (Authentication › Sign In / Providers › Email › Password security): rechaza contraseñas que ya aparecieron en filtraciones. Es un ajuste del panel de Supabase; en algunos planes no está disponible. El linter lo marca como aviso.
3. **Limpiar el historial de git** (`git filter-repo` + `push --force`): Andrés lo pidió el 30 sep. Cambia TODOS los SHA, y el conector de IA baja su código por SHA: hay que redesplegar su `index.ts` con el SHA nuevo y probarlo, y Vercel redespliega. Aun así GitHub puede conservar los commits viejos por SHA y los forks pueden tenerlos: por eso la rotación del punto 1 es obligatoria. Sin hacer todavía (hay que confirmarlo).

## Pendientes menores (decididos a no tocar ahora)

- **CORS de las funciones**: aceptan cualquier `*.vercel.app` además de localhost. No es un hueco real (ninguna lleva cookies; `r2-upload` pide el token de un coach), pero conviene dejar solo el dominio de producción cuando haya dominio propio.
- **Registro abierto**: `signup` deja crear una cuenta de coach a cualquiera y marca el correo como confirmado sin verificarlo; no hay límite de altas. Decisión de producto (multi-coach); si hay abuso, ponerle límite por IP o verificación de correo.
- **`r2-upload`**: la URL firmada no limita el tamaño del archivo (solo un coach puede pedirla).
- **Archivo local `DATOS-R2.txt`** (en la raíz, ignorado por git, sin claves llenas): era una plantilla para la instalación de R2; se puede borrar.

## Cómo volver a revisar

- Base: `mcp get_advisors security` (esperado hoy: solo «auth_leaked_password_protection» y las funciones que la app usa con sesión).
- Funciones: `list_edge_functions` → toda función con `verify_jwt: false` debe ser a propósito (`mcp` por OAuth, `r2-upload` valida por dentro).
- Dependencias: `npm audit` (hoy 0).
- Repositorio: nada de contraseñas ni llaves en archivos; `.env` fuera de git.
