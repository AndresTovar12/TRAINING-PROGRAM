# Versión 1: todo gratis (21 dic 2026)

La app sale a la App Store sin cobros. Los cobros (web y Apple) son de la versión 2, que es otro encargo. El código de pagos sigue en el repositorio.
Diseño aprobado: https://claude.ai/artifact/JVmew8z3w3q75JZuiobmXY

## La «Etapa» (panel del dueño → Monetización, solo en la web)
Ajuste `etapa` en `ajustes_publicos`. Sin la fila vale «Todo gratis».

| Etapa | Quién ve precios y paga (solo en la web) | Tope de atletas |
|---|---|---|
| `gratis` · Todo gratis | nadie | no hay |
| `probar` · Probar cobros | solo cuentas `zz_`, y solo entre ellas; el servidor exige llaves de prueba de Stripe | solo para `zz_` |
| `abierto` · Cobros abiertos | todos | el de antes |

- La base mueve sola los ajustes viejos: `ventas_abiertas` prendido solo en `abierto`; `compra_apple` siempre apagado. No se borran: las apps ya instaladas los leen.
- `envios_spei` se queda aparte.
- La página web pregunta `cobros_para_mi()` (`src/lib/etapa.js`, `useConCobros`). Las dos apps **no leen la etapa**: `useConCobros` siempre es `false` ahí.
- El tope de atletas lo cuida la base. En `abierto` también cuenta para un coach que usa la app.

## Las dos apps se arman sin cobros
- Los dos workflows ponen `VITE_SIN_COBROS=1`. `vite.config.js` (`FUERA_DE_LAS_APPS`) cambia por un archivo vacío cada pantalla de cobro; lo suelto va con `!__SIN_COBROS__ && …`.
- `CompraApplePlugin.swift` no se compila (`ios/ci/agrega_extensiones.rb`) ni se registra (`MainViewController.swift`).
- `scripts/revisa-sin-cobros.mjs` revisa lo armado y el workflow revisa el binario. Si algo de cobro se cuela, la app no se sube.
- Para probar en la compu: `VITE_SIN_COBROS=1 npx vite build` y `node scripts/revisa-sin-cobros.mjs dist`.

## Qué es un plan gratis
- `vitrina_planes.gratis`: precio 0, no pide cuenta de cobro y nunca se vuelve de paga.
- `empezar_gratis(usuario, slug)` crea la compra de $0 (solo atletas; dos veces es una). Después, «¿Cuándo empiezas?» como siempre.
- Un plan con precio se queda «Fuera de la vitrina» y conserva su precio. Abierto dentro de la app dice «Actualiza la app».
- `quitar_atleta_de_mi_lista` («Eliminar de mis atletas») también le cierra los planes gratis de ese coach. Lo que ya anotó se queda.

## Lo que lee cada quien
- `perfil_vitrina`, `plan_vitrina` y `explorar_vitrina` reciben `p_con_precio`. La web manda `true`; las apps no lo mandan y nunca reciben un precio.
- `explorar_vitrina` no enseña a los coaches `zz_` a una cuenta normal.
- `explorar_publico`, `perfil_publico` y `plan_publico` siguen para las apps de antes; desde el 26 dic 2026 las dos últimas ya no entregan los planes con precio que esas apps escondían.
- La función `comprar` revisa la etapa: en `gratis` rechaza todo.
- Conector de IA: publica sin precio (`supabase/functions/mcp/misvitrina.ts`).

## Reportar (regla 1.2 de Apple)
En la página del plan y del coach, dentro de la app, en los tres puntos (26 dic 2026, `docs/app-store.md`): `reportar_vitrina(usuario, slug)` guarda en `vitrina_reportes` una copia de lo que se veía.
El dueño los ve en Reportes, junto a los de Mensajes.

Base: `docs/sql/2026-12-21-version-1-todo-gratis.sql`.

## Ajustes del 22 dic 2026
- **«¿Cuándo empiezas?» siempre con salida.** La ✕ la cierra y el plan se queda en Mis planes con «Elige cuándo empiezas». Si no carga, se reintenta. Quien ya tenía su fecha no la vuelve a ver.
- **Un link no da de alta.** `?empezar=1` solo vale si en ese navegador se tocó «Empezar gratis» de ese plan (`tocoEmpezar`, dura una hora). Si no, abre la página del plan. «Volver» lo olvida.
- **Un atleta quitado no vuelve solo.** `quitar_atleta_de_mi_lista` lo anota en `atletas_quitados` y `empezar_gratis` lo rechaza. Regresa solo con una invitación personal nueva, aceptada con su misma cuenta (`volver_con_invitacion`), o si su coach lo recupera (24 dic, abajo).
- **Usuarios «zz_»**: la base no deja que nadie se ponga uno. Solo los crea el dueño, por `signup` (`pon_usuario_de_prueba`). Los que ya existen se quedan.
- **Videos sin límite total** y sección «Almacenamiento» del dueño: `docs/espacio-de-videos.md`.

Base: `docs/sql/2026-12-22-ajustes-version-1.sql`.

## Eliminar y recuperar atletas (24 dic 2026)
- **Palabras de la pantalla:** Eliminar, Eliminados, Recuperar. Las funciones y las herramientas del conector conservan su nombre.
- **Al eliminar** se cierran el plan que el coach le armó (queda archivado a su nombre, no se borra) y sus planes gratis. Lo pagado nunca se cierra: quien solo tiene un plan pagado no se puede eliminar.
- **«Eliminados»**, al final de «Mis atletas» (`mis_eliminados`). Cada coach ve solo a los de su lista; el dueño, los de un coach al entrar a verlo.
- **«Recuperar» y «Deshacer»** son lo mismo (`recuperar_atleta`): vuelve con sus planes, su avance, su chat y su técnica, en la semana donde iba. Con otro coach principal, entra al equipo y el plan del otro no se toca. Si solo tenía un plan gratis de la vitrina, vuelve igual y no ocupa lugar.
- **Con el código o el usuario del coach ya no vuelve** (`agregar_a_mi_equipo`, `completar_mi_perfil`). Quien se salió solo (`quitar_de_mi_equipo`) no se anota y sí puede volver.
- **Aviso de 10 GB:** primero revisa si el dueño tiene un teléfono registrado; después cuenta los videos.

- **El puesto** (ajustes del 24 dic): se guarda si era coach principal, del equipo o de la vitrina, y vuelve a ese mismo. Quien era del equipo vuelve al equipo aunque el atleta ya no tenga coach principal.
- **El aviso:** al recuperarlo, el atleta recibe «[Nombre del coach] te agregó de nuevo a sus atletas.» Si pasó menos de 1 minuto desde que lo eliminó, es un «Deshacer» y no se manda. Lo decide la base, así vale en las apps ya instaladas.
- **Con una invitación** se reabre el plan que el coach le armó (o entra el que trae la invitación, y el de antes queda archivado). Sus planes gratis no se reabren: los puede empezar otra vez.
- **No cuenta como cambio:** eliminar y recuperar no gastan las 30 versiones del plan ni mueven la «Última actividad».
- **Desde la API** el atleta puede leer su plan archivado, pero no reactivarlo. No se cierra esa lectura porque de ella depende que el plan desaparezca en vivo de su app.

Base: `docs/sql/2026-12-24-eliminar-y-recuperar-atletas.sql` y `docs/sql/2026-12-24-ajustes-eliminar-y-recuperar.sql`. Prueba: `scripts/prueba-eliminar-y-recuperar.sql`, dentro de `begin; … rollback;`.
