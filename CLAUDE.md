# Training Lab: reglas para todos los chats

## Dos apps de iPhone desde el mismo código (desde el 17 dic 2026)

Andrés las llama «TL Pruebas» y «Training Lab». Háblale así; no le hables de ramas ni de variantes.

| | TL Pruebas | Training Lab |
|---|---|---|
| Para qué | Su trabajo diario, completo. Solo TestFlight, nunca App Store. | La app pública. De aquí sale la versión de la App Store. |
| Identificador | `com.traininglabapp.pruebas` (+ `.EntrenoWidget`, `.watchkitapp`) | `com.traininglabapp.app` (NO se cambia: ahí están Advanced Commerce y el Small Business Program) |
| Se arma con | `.github/workflows/ios-tl-pruebas.yml` | `.github/workflows/ios-testflight.yml` |
| Se dispara con | push a la rama `ios-build` (como siempre) | push a la rama `publica`, **solo cuando Andrés dice «publica»** |
| Resultado del armado | rama `ios-logs` | rama `ios-logs-training-lab` |

- **El trabajo de todos los días no cambia:** `main` (la web) y merge a `ios-build` → llega a **TL Pruebas**.
- **La web** (`app.traininglabapp.com`) sigue saliendo de `main`, como siempre. Andrés decidió no separarla.
- **Nadie edita `publica` a mano.** Cuando Andrés dice «publica», se avanza a un commit que ya está en `main`, sin forzar:
  `git push origin <sha-de-main>:refs/heads/publica`
  El armado de Training Lab se niega si `publica` trae algo que no está en `main`, y si lo armado no es `com.traininglabapp.app`.
  El de TL Pruebas se niega si lo armado no es `com.traininglabapp.pruebas`.
- En el repositorio la app está guardada como Training Lab. `ios/ci/tl-pruebas.sh` la convierte en TL Pruebas solo en la nube (identificador, nombre, ícono naranja «PRUEBAS» y sin links de app.traininglabapp.com). Todo lo demás es idéntico, incluidos Apple y Google: Andrés las quiere réplicas.
- En el código, `src/lib/laApp.js` dice cuál app es (`APP_ID`). No usarlo para que se comporten distinto.
- «Continuar con Apple» de las dos: Supabase → Apple → Client IDs = `com.traininglabapp.web,com.traininglabapp.app,com.traininglabapp.pruebas` (y así lo repone `apple-renovar.yml`).
- Cada versión de TestFlight caduca a los 90 días. Los atletas usan Training Lab: hace falta un «publica» antes de que venza la última.

## Regla del servidor compartido (las dos apps usan el MISMO Supabase)

Training Lab (la pública) puede ir semanas atrás de TL Pruebas, con atletas reales usándola. Por eso, desde el 17 dic 2026:

- **En la base solo se agrega.** No se quita ni se renombra ninguna tabla, columna, función (RPC), vista, política ni valor permitido que la versión pública use.
  Columnas nuevas: con valor por omisión o que acepten vacío. Si una función cambia de forma, se crea otra con nombre nuevo y la vieja se queda.
- **Lo mismo con las funciones del servidor** (`supabase/functions/*`, incluido el conector `mcp`): no se quitan, no se renombran,
  no se les quitan campos de entrada ni de respuesta. Solo se agregan cosas opcionales.
- Quitar algo solo cuando la versión pública ya no lo use, y con el OK de Andrés.
