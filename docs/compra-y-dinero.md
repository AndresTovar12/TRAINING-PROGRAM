# Compra y dinero (encargo de Andrés, 26 nov 2026)

Rama `compra-y-dinero`. Dibujos aprobados: artifact PZuUehwh5peNxBGPbLJTVf. Stripe sigue en modo de prueba.

> **Desde el 21 dic 2026 manda la «Etapa»** (`docs/version-1-todo-gratis.md`): la versión 1 sale con todo gratis y las dos apps se arman sin cobros.
> Lo de abajo describe los cobros para cuando se abran (en la web) y para la versión 2 (Apple).

## Interruptores (`ajustes_publicos`, Panel → Monetización)
| Clave | Qué prende | Hoy |
|---|---|---|
| `etapa` | Todo gratis · Probar cobros · Cobros abiertos. `comprar` la revisa | **Todo gratis** |
| `ventas_abiertas` | Lo mueve sola la etapa (prendido solo en «Cobros abiertos»). `apple` lo revisa | apagado |
| `compra_apple` | «Comprar con Apple» en el iPhone. La base no deja prenderlo hasta la versión 2 | **apagado** |
| `envios_spei` | Retirar lo vendido en iPhone (por SPEI) | **apagado** |

## El camino de una compra
- **Web.** Página del coach (`PaginaDelCoach`) → página del plan (`PaginaDelPlan`) → pago dentro de la página (`Pago`, Checkout Session con `ui_mode: 'elements'`,
  Stripe.js «endive») → `stripe-webhook` → «Compra confirmada» (`CompraLista`): cuenta → «¿Cuándo empiezas?» (`CuandoEmpiezas`) → «Descarga la app».
- **La cuenta después de pagar.** `stripe-webhook` ya no crea cuentas. Sin sesión, la compra queda pagada y apartada (`estado 'pendiente'` + `pagada_en`, sin
  atleta) y sale el correo «Tu compra de X está lista · Crear mi cuenta» (liga de 48 h; en la base solo el sha-256). `compra-lista` la deja reclamar UNA vez con la
  llave del pago (`?c=cs_…`) o la del correo (`?l=…`). La llave se guarda antes de salir a Apple/Google (`compraApi.guardaCompraPendiente`) y `App.jsx` regresa a
  «Compra confirmada» al volver. «Crear usuario y contraseña» crea la cuenta con el correo del pago (`compra-lista`, `crear_cuenta`).
- **iPhone.** Explorar abre la página del coach y del plan DENTRO de la app (nada lleva a pagar fuera). Con `compra_apple` prendido: `apple` (firmar) →
  `CompraApplePlugin.swift` (StoreKit 2, `.custom(key: "advancedCommerceData")`) → `apple` (confirmar: pide la transacción a la App Store Server API) →
  «¿Cuándo empiezas?». Las notificaciones V2 de Apple llegan a la misma función `apple`.
- **Las ligas** `/@…` y `/compra…` abren en Safari aunque la app esté instalada (`apple-app-site-association`). `ligaPublica` siempre da https.

## ¿Cuándo empiezas? (`lib/entradaAlPlan.js`)
Hoy o el lunes que viene (marcado). «Necesito terminar antes» propone la semana con las que permite el coach (`entrada_modo`, `entrada_semanas` en
`vitrina_planes`), contando desde el día de inicio elegido. Se guarda en `compras` (`inicio`, `fase_de_entrada`, `semana_de_entrada`, `fecha_meta`,
`entrada_elegida_en`). Sin elegir, sale al abrir la app (`EntradaPendiente`). «Volver a empezar» (Mis planes) usa la misma pantalla.

## El dinero del coach (`lib/dinero.js`, `libro_coach`)
- Cada cobro deja un renglón: web 80 % (fecha real de Stripe: `available_on`); iPhone ≈ precio ÷ 1.16 × 0.85 × 0.80 con la fecha estimada de su mes fiscal
  (`apple_calendario`). Andrés marca lo que pagó Apple cada mes (Monetización → Pagos de Apple) y se reparte entre las ventas de ese mes.
- Lugares: en camino · listo · retirado (· anulado). Reembolso sin retirar = anulado; ya retirado = renglón negativo que se descuenta del siguiente dinero.
- Retirar (`mi-dinero`, `retirar`): mínimo $200, ventas completas de la más vieja a la más nueva; web por Stripe (la cuenta conectada pasa a depósitos manuales),
  iPhone por SPEI (`lib/spei.js`, modo de prueba: una CLABE que termina en 0000 simula el rechazo). `payout.paid` / `payout.failed` cierran o regresan el retiro.

## Base (docs/sql)
`2026-11-26-compra-y-dinero.sql` (tablas y columnas), `2026-11-26-compra-y-dinero-paginas.sql` (perfil_publico, plan_publico, explorar_publico,
atletas_del_coach), `2026-11-26-mis-planes.sql` (mis_planes_comprados, mis_pagos). Todo aplicado.

## Lo que falta configurar para probarlo
- Web (Vercel): `VITE_STRIPE_PUBLISHABLE_KEY` (pk_test_…). Opcional `VITE_APP_STORE_URL`.
- Stripe (modo de prueba): un segundo endpoint de webhook «de cuentas conectadas» a la misma URL de `stripe-webhook` con `payout.paid` y `payout.failed`;
  su secreto en Supabase como `STRIPE_WEBHOOK_SECRET_CONNECT`.
- Apple (cuando aprueben Advanced Commerce): llave In-App Purchase (`APPLE_IAP_KEY`, `APPLE_IAP_KEY_ID`, `APPLE_ISSUER_ID`), `APPLE_BUNDLE_ID`, productos genéricos
  (`APPLE_PRODUCTO_UNICO`, `APPLE_PRODUCTO_MEMBRESIA`) y la URL de notificaciones V2 apuntando a la función `apple` (sin JWT).
- Desplegar: `comprar`, `stripe-webhook`, `compra-lista`, `mi-dinero`, `apple` (nueva, `verify_jwt: false`). Build de iOS para el plugin.

## Pruebas
`scripts/prueba-entrada.mjs`, `prueba-dinero.mjs` (también SPEI), `prueba-reclamo.mjs`, `prueba-apple.mjs`, dentro de `npm run pruebas`.

## Guardar un plan comprado (13 dic 2026)

Un pago único terminado se quedaba en su última semana para siempre y no había cómo quitarlo. Canvas «Tu programa · rediseño», pizarra «El arreglo, en dibujos».

- **Dónde:** Mi perfil → Mis planes → la hoja del plan → «Guardar» (`MisCompras.jsx`). El plan del coach y lo del equipo no se pueden guardar.
- **Qué hace:** deja de salir en Home, Entrenar, el reloj, «Tu programa» y los avisos de «Tu membresía venció». En Mis planes sigue, y dice «Guardado». Lo que anotó no se borra y su historial conserva nombre y página.
- **Membresía que se sigue cobrando:** antes pregunta «¿Guardar <nombre>? · Se sigue cobrando cada mes.», con «Cancelar membresía» debajo. La de Apple no se cancela desde aquí: la hoja dice cómo hacerlo en el iPhone.
- **Cómo regresa:** «Volver a empezar» (pone el marcador donde empieza esta vez, no en la última semana) o «Poner en mi semana» (donde iba; es la única forma para una membresía). También sola, si vuelve a pagar una que ya estaba vencida.
- **Base:** `compras.guardada_en` + `guarda_compra(compra, guardar)`, solo el dueño; disparador `compras_a_la_vista`. SQL en `docs/sql/2026-12-13-guardar-compra.sql`.
- **App:** `leeMisCompras` trae `guardada_en`; `PlanContext` da `programas` (sin lo guardado, lo que usan todas las pantallas) y `conGuardados` (todos, SOLO para el historial).

Pruebas: `scripts/prueba-guardar-compra.sql` y `scripts/prueba-programas-sin-coach.mjs`.
