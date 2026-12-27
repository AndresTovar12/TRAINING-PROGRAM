# Cambios para enviar a la App Store (26 dic 2026)

Base: `docs/sql/2026-12-26-app-store.sql`. Diseño aprobado: artifact `DfMmYziiUhEoDwRudEMbEN`.

## 1. Privacidad y Términos dentro de la app
- **Una sola fuente**: `public/privacidad/index.html` y `public/terminos/index.html`. La web las enseña tal cual; la app las trae adentro y `features/legal/DocumentoLegal.jsx` pinta lo de `<main data-legal>` con el estilo de la app (`lib/documentosLegales.js`). Nunca se copia el texto en el código: `revisa-sin-cobros` no lo permite (habla de las compras de la web).
- **Los pagos solo salen en la web**: lo que habla de compras va entre `<!--solo-web-->` y `<!--/solo-web-->`. Al armar las apps (`VITE_SIN_COBROS=1`) se quita y los puntos se renumeran (`textoParaLasApps`); `revisa-sin-cobros` lo comprueba.
- Se abren desde Mi perfil (dos renglones) y desde `LineaLegal`, que va en **toda pantalla donde se puede crear una cuenta**: `Puerta` (normal, con invitación y en la compu), `EmpezarGratis`, `CompraLista` y el paso del correo del inicio.
- Al cambiar algo que guarda la app, cambia el texto **y** su «Última actualización».

## 2. Permiso de Apple
- Al entrar con Apple, la app manda el código de un solo uso (la web, el permiso que entrega Supabase) a la función `apple-permiso` (`lib/permisoDeApple.js`). El servidor lo guarda en `apple_permisos` (solo él la lee), con el identificador con que se obtuvo.
- `mi-cuenta` (eliminar y `cancelar_registro`) y `admin-delete-user` lo revocan antes de eliminar. Si falla, la cuenta se elimina igual y queda en los registros de la función.
- Secretos de las funciones: `APPLE_SECRETO_APP`, `APPLE_SECRETO_COMPLETA`, `APPLE_SECRETO_WEB`. Vencen cada 6 meses: los renueva `.github/workflows/apple-renovar.yml` (necesita que `SUPABASE_ACCESS_TOKEN` pueda escribir los secretos de las funciones).
- Quien entró con Apple antes de esto no tiene permiso guardado: se guarda la próxima vez que entre con Apple.

## 3. Reportar y bloquear en Explorar
- Los tres puntos (`features/tienda/MasOpciones.jsx`) solo salen dentro de la app y nunca en lo propio.
- `perfiles_bloqueados` está cerrada. Se entra por `bloquear_perfil`, `desbloquear_perfil` y `mis_perfiles_bloqueados`. El filtro va en `explorar_vitrina` y `explorar_publico`; no toca planes empezados, coach ni mensajes.
- «Perfiles bloqueados»: Mi perfil › Cuenta › Seguridad (`features/profile/PerfilesBloqueados.jsx`).
- **Palabras no permitidas**: la tabla `palabras_no_permitidas` (solo servidor) y sus disparadores revisan lo que se publica en la vitrina, venga de la app o del conector. Para agregar una palabra: un renglón más en la tabla.

## 4. Antes del permiso de Salud
`CuerpoDeConectar` (`features/reloj/ConectaReloj.jsx`): qué se lee, qué se guarda y qué ve el coach, y un solo botón, «Continuar». No dice qué tocar en la ventana del iPhone ni deja salirse antes (regla 5.1.1). Ver `docs/inicio.md`.

## 5. Edad mínima: 13 años
- `lib/edadMinima.js` es el mismo archivo para la pantalla y las funciones (`signup`, `activar-invitacion`, `compra-lista`); la base repite la cuenta con el disparador `profiles_edad_minima`. «Hoy» es el día de México.
- Sin fecha (una app ya instalada) se sigue como antes. A las cuentas armadas no se les pide.
- Con Apple o Google la cuenta nace antes: `App.jsx` abre el inicio en modo `edad` antes de cualquier otra cosa y, si no alcanza la edad, `cancelar_registro` elimina esa cuenta sin terminar.

## 6. La lista de datos para Apple
Cada pieza lleva su `PrivacyInfo.xcprivacy`: `App`, `TrainingLabWatch` y `EntrenoWidget` (las dos últimas las mete `ios/ci/agrega_extensiones.rb`). Si la app junta un dato nuevo, va ahí, en la Política de privacidad y en «Privacidad de la app» de App Store Connect: las tres dicen lo mismo.

## 7. Acceso con inteligencia artificial (la IA del coach)
Regla 5.1.2(i): antes de que los datos de una persona lleguen a una IA de terceros hay que decirlo y tener su permiso.
- **El permiso**: `features/ia/AccesoIA.jsx`, apagado de fábrica. Es una pregunta («Permitir» / «No permitir») que sale justo después de la ventana de permisos del iPhone y de guardar la conexión, en el inicio y fuera de él (`ConectaReloj`); no sale si no conectó Salud, si ya lo permitió o si es coach. Se cambia en Mi perfil › Inteligencia artificial. El texto y el momento los aprobó Andrés; «Más información» abre la Política de privacidad, que dice que la IA es de terceros.
- **La base** (`docs/sql/2026-12-27-acceso-ia.sql`): `accesos_ia` está cerrada. Cada quien pasa por `mi_acceso_ia` y `pon_mi_acceso_ia`; una IA conectada a la cuenta no lo puede cambiar. Solo el servidor pregunta por otros (`con_acceso_ia`).
- **Quien lo hace valer** es el conector (`supabase/functions/mcp/accesoIA.ts`): sin permiso no salen la salud ni los entrenos; los planes sí. En la app el coach ve lo mismo de siempre.
- **Los mensajes del chat** los puede leer la IA del coach sin ese permiso (lo decidió Andrés, para poder usar chatbots). La Política de privacidad lo dice. Riesgo aceptado: Apple podría pedir permiso también para ellos.
- La IA que conecta la propia persona es otra cosa: tiene su pantalla de permiso (`PermisoIA.jsx`).

Pruebas: `scripts/prueba-mcp-acceso-ia.ts`, `prueba-acceso-ia.sql` (dentro de una transacción que se deshace), `scripts/prueba-app-store.mjs`, `prueba-edad-minima.mjs`, `prueba-apple-permiso.mjs`, `prueba-mi-cuenta.ts`, `prueba-mcp-vitrina.ts` y `prueba-bloqueos.sql` (dentro de una transacción que se deshace).
