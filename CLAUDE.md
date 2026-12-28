# Training Lab: reglas para todos los chats

## Dos apps de iPhone desde el mismo código (desde el 17 dic 2026)

Andrés las llama «TL Completa» y «Training Lab». Usa **esas mismas palabras** en todo: chats, mensajes, documentos y código. No le hables de ramas ni de variantes. (Hasta el 17 dic 2026 se llamó «TL Pruebas»; el 18 dic cambió a «TL Completa».)

- **TL Completa** es su app de siempre, con todo: donde trabaja a diario y donde se construye la fase 3. Solo TestFlight, nunca App Store.
- **Training Lab** es la pública: la que usan los atletas y la de la App Store.
- El identificador de TL Completa sigue siendo `com.traininglabapp.pruebas`: no se ve y cambiarlo obligaría a registrar todo otra vez en Apple. Los nombres de archivo (`ios-tl-pruebas.yml`, `ios/ci/tl-pruebas.sh`) tampoco cambian: renombrar el workflow reiniciaría los números de versión de TestFlight.

| | TL Completa | Training Lab |
|---|---|---|
| Para qué | Su app de siempre, con todo: trabajo diario y fase 3. Solo TestFlight, nunca App Store. | La app pública. De aquí sale la versión de la App Store. |
| Identificador | `com.traininglabapp.pruebas` (+ `.EntrenoWidget`, `.watchkitapp`) | `com.traininglabapp.app` (NO se cambia: ahí están Advanced Commerce y el Small Business Program) |
| Se arma con | `.github/workflows/ios-tl-pruebas.yml` | `.github/workflows/ios-testflight.yml` |
| Se dispara con | push a la rama `ios-build` (como siempre) | push a la rama `publica`, **solo cuando Andrés dice «publica»** |
| Resultado del armado | rama `ios-logs` | rama `ios-logs-training-lab` |

- **El trabajo de todos los días no cambia:** `main` (la web) y merge a `ios-build` → llega a **TL Completa**.
- **La web** (`app.traininglabapp.com`) sigue saliendo de `main`, como siempre. Andrés decidió no separarla.
- **Nadie edita `publica` a mano.** Cuando Andrés dice «publica», se avanza a un commit que ya está en `main`, sin forzar:
  `git push origin <sha-de-main>:refs/heads/publica`
  El armado de Training Lab se niega si `publica` trae algo que no está en `main`, y si lo armado no es `com.traininglabapp.app`.
  El de TL Completa se niega si lo armado no es `com.traininglabapp.pruebas`.
- En el repositorio la app está guardada como Training Lab. `ios/ci/tl-pruebas.sh` la convierte en TL Completa solo en la nube (identificador, nombre, ícono naranja «COMPLETA» y sin links de app.traininglabapp.com). Todo lo demás es idéntico, incluidos Apple y Google: Andrés las quiere réplicas.
- En el código, `src/lib/laApp.js` dice cuál app es (`APP_ID`). No usarlo para que se comporten distinto.
- «Continuar con Apple» de las dos: Supabase → Apple → Client IDs = `com.traininglabapp.web,com.traininglabapp.app,com.traininglabapp.pruebas` (y así lo repone `apple-renovar.yml`).
- Cada versión de TestFlight caduca a los 90 días. Los atletas usan Training Lab: hace falta un «publica» antes de que venza la última.

## Versión 1: todo gratis, sin cobros en las apps (desde el 21 dic 2026)

**Hasta la versión 2, ninguna de las dos apps trae cobros.** La versión 2 es otro encargo: no se construye hasta que Andrés lo pida. Detalle en `docs/version-1-todo-gratis.md`.

- TL Completa y Training Lab están siempre en «Todo gratis» y no leen el interruptor «Etapa» del dueño (Panel → Monetización). Ese interruptor solo mueve la página web.
- Las dos se arman con `VITE_SIN_COBROS=1`: ni la compra con Apple (StoreKit), ni «Tu compra», ni «Mis ganancias», ni «Pagos», ni Monetización.
- El código de pagos no se borra. Una pantalla nueva de cobro se agrega a `FUERA_DE_LAS_APPS` (`vite.config.js`); un texto suelto va dentro de `!__SIN_COBROS__ && …`.
- `scripts/revisa-sin-cobros.mjs` y un candado en los dos armados detienen la subida si algo de cobro se cuela.
- `compra_apple` no se prende. `ventas_abiertas` lo mueve la etapa; nadie lo cambia a mano.

## Regla de lectura (26 dic 2026, para siempre)

**Una cuenta solo puede leer de la base y del servidor lo que esa misma cuenta puede ver en las pantallas de la app.** Vale para las dos apps, la web, las funciones y el conector.

- Tabla, vista o función nueva: nace cerrada, con una regla que revise quién pregunta. `scripts/prueba-tablas-abiertas.mjs` (en `npm run pruebas`) falla si una queda abierta sin estar en su lista con el porqué.
- Una columna que solo ve el dueño o su profesional NO va en una tabla que otros leen: va en su propia tabla (como `poderes_del_profesional`).
- Un dato nuevo que haga aparecer un ejercicio en pantalla tiene que quedar en `claves_de_planes`; si no, el ejercicio sale vacío. El detalle está en `docs/seguridad.md`.

## Regla del conector (27 dic 2026, para siempre)

**Todo dato nuevo de un entreno sale también por el conector.** Lo que la app guarde o enseñe de un entreno, la IA lo puede consultar, sin otro encargo.

- Los números de Entrenos y métricas se calculan UNA vez, en `src/lib` (`metricas/entrenoCompleto.js`, `semanasDelPlan.js`, `metricas/resumenDeSemanas.js`, `metricas/fuerza.js`, `metricas/saludDelReloj.js`): los usan la pantalla y el conector (`supabase/functions/mcp/entrenos.ts`). Una cuenta nueva no se escribe dentro de una pantalla.
- Lo vigilan `scripts/prueba-conector-entreno-completo.mjs` y `scripts/prueba-conector-entrenos.mjs` (en `npm run pruebas`): recorren solas todas las disciplinas y formatos de los catálogos.
- Todo respeta el «Acceso con inteligencia artificial» del atleta y la Regla de lectura. El recorrido del GPS (los puntos del mapa) no sale: solo se dice que lo hay.
- El conector no usa palabras de medicina: lo vigila `scripts/prueba-conector-palabras.mjs`.

## Regla de los recorridos (27 dic 2026, para siempre)

**Toda pantalla nueva importante lleva su recorrido y aparece en «Recorridos»** (Mi perfil). Se agrega en `src/lib/recorridos.js` y se marcan sus botones con `data-recorrido`. Cómo hacerlo y qué reglas cumple: `docs/recorridos.md`. Los textos los decide Andrés.

Un profesional también entrena con su cuenta (modo atleta): quien cuente atletas usa `esAtletaDe`, nunca `role !== 'admin'` suelto (`docs/modo-atleta.md`).

## Regla del servidor compartido (las dos apps usan el MISMO Supabase)

Training Lab (la pública) puede ir semanas atrás de TL Completa, con atletas reales usándola. Por eso, desde el 17 dic 2026:

- **En la base solo se agrega.** No se quita ni se renombra ninguna tabla, columna, función (RPC), vista, política ni valor permitido que la versión pública use.
  Columnas nuevas: con valor por omisión o que acepten vacío. Si una función cambia de forma, se crea otra con nombre nuevo y la vieja se queda.
- **Lo mismo con las funciones del servidor** (`supabase/functions/*`, incluido el conector `mcp`): no se quitan, no se renombran,
  no se les quitan campos de entrada ni de respuesta. Solo se agregan cosas opcionales.
- Quitar algo solo cuando la versión pública ya no lo use, y con el OK de Andrés.
