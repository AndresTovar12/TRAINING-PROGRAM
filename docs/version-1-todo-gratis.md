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
- `quitar_atleta_de_mi_lista` también le cierra los planes gratis de ese coach. Lo que ya anotó se queda.

## Lo que lee cada quien
- `perfil_vitrina`, `plan_vitrina` y `explorar_vitrina` reciben `p_con_precio`. La web manda `true`; las apps no lo mandan y nunca reciben un precio.
- `explorar_vitrina` no enseña a los coaches `zz_` a una cuenta normal.
- `explorar_publico`, `perfil_publico` y `plan_publico` se quedan como estaban para las apps de antes.
- La función `comprar` revisa la etapa: en `gratis` rechaza todo.
- Conector de IA: publica sin precio (`supabase/functions/mcp/misvitrina.ts`).

## Reportar (regla 1.2 de Apple)
En la página del plan y del coach, dentro de la app: `reportar_vitrina(usuario, slug)` guarda en `vitrina_reportes` una copia de lo que se veía.
El dueño los ve en Reportes, junto a los de Mensajes.

Base: `docs/sql/2026-12-21-version-1-todo-gratis.sql`.

## Ajustes del 22 dic 2026
- **«¿Cuándo empiezas?» siempre con salida.** La ✕ la cierra y el plan se queda en Mis planes con «Elige cuándo empiezas». Si no carga, se reintenta. Quien ya tenía su fecha no la vuelve a ver.
- **Un link no da de alta.** `?empezar=1` solo vale si en ese navegador se tocó «Empezar gratis» de ese plan (`tocoEmpezar`, dura una hora). Si no, abre la página del plan. «Volver» lo olvida.
- **Un atleta quitado no vuelve solo.** `quitar_atleta_de_mi_lista` lo anota en `atletas_quitados` y `empezar_gratis` lo rechaza. Con el código del coach regresa a su lista, pero no a los planes gratis. Los reabre solo una invitación personal nueva, aceptada con su misma cuenta (`volver_con_invitacion`).
- **Usuarios «zz_»**: la base no deja que nadie se ponga uno. Solo los crea el dueño, por `signup` (`pon_usuario_de_prueba`). Los que ya existen se quedan.
- **Videos sin límite total** y sección «Almacenamiento» del dueño: `docs/espacio-de-videos.md`.

Base: `docs/sql/2026-12-22-ajustes-version-1.sql`.
