import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

/**
 * Criterio de severidad (lo usa `npm run check`):
 *
 *   error → el codigo SE VA A ROMPER al correr. Detiene la subida.
 *           Ej: no-undef. `vite build` NO lo detecta: compila feliz
 *           y truena en la cara del usuario. Esta es la red real.
 *
 *   warn  → deuda de limpieza. Visible, pero no detiene nada.
 *           Codigo muerto y patrones no idiomaticos de React.
 *
 * La regla: si el lint sale rojo, es alarma de verdad.
 */
export default defineConfig([
  // `supabase/functions/mcp/app` son copias exactas de src/lib para el
  // servidor de la IA (ver scripts/compartir-con-mcp.mjs): los originales ya
  // se revisan, y revisarlas dos veces duplicaría cada aviso.
  globalIgnores(['dist', 'supabase/functions/mcp/app', 'ios']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      // `__SIN_COBROS__`: true al armar las dos apps (vite.config.js).
      globals: { ...globals.browser, __SIN_COBROS__: 'readonly' },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Deuda de limpieza: no rompen en runtime.
      // Un nombre que empieza con _ dice "lo recibo a proposito y no lo uso".
      // Sirve para props que los llamadores siguen pasando pero que ya no se
      // pintan: quitarlos de cada sitio a mano es mas riesgo que ganancia.
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-refresh/only-export-components': 'warn',
    },
  },
  {
    /* EL CANDADO DE LAS CAPAS Y LA ZONA SEGURA (errores visuales, 3 dic 2026). Una pantalla nueva no se puede subir si se salta lo que evita
       que la hora quede encima de algo o que una lista quede detrás de una ventana:
         · `position: 'fixed'` escrito a mano  → usa `PantallaCompleta` (o `Fijo`) de `components/PantallaCompleta.jsx`.
         · `zIndex` con número                 → usa un nombre de `lib/capas.js` (`CAPA.ventana`, `DENTRO.arriba`…).
         · `env(safe-area-inset-…)` a mano     → usa `var(--zona-arriba)` / `var(--zona-abajo)` (`index.css`).
       Fuera de la regla: la pieza misma, el archivo de capas y el CSS global (que no lo revisa ESLint). */
    files: ['src/**/*.{js,jsx}'],
    ignores: ['src/components/PantallaCompleta.jsx', 'src/lib/capas.js'],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "Property[key.name='position'][value.value='fixed']", message: "Nada de `position: 'fixed'` a mano: usa <PantallaCompleta> o <Fijo> (components/PantallaCompleta.jsx). Así nace dentro de la zona segura y con su capa." },
        { selector: "AssignmentExpression[left.property.name='position'][right.value='fixed']", message: "Nada de `position = 'fixed'` a mano: usa <PantallaCompleta> o <Fijo>." },
        { selector: "Property[key.name='zIndex'] Literal[value>0]", message: 'Nada de `zIndex` con número: usa un nombre de lib/capas.js (CAPA para lo de la app, DENTRO para lo de adentro de una pieza).' },
        { selector: 'Literal[value=/env\\(safe-area-inset/]', message: 'Nada de `env(safe-area-inset-…)` a mano: usa var(--zona-arriba) / var(--zona-abajo).' },
        { selector: 'TemplateElement[value.raw=/env\\(safe-area-inset/]', message: 'Nada de `env(safe-area-inset-…)` a mano: usa var(--zona-arriba) / var(--zona-abajo).' },
        { selector: 'Literal[value=/position:\\s*fixed|z-index:\\s*[1-9]/]', message: 'CSS escrito en el código con `position: fixed` o `z-index` con número: va en index.css con var(--capa-…), o usa <Fijo>.' },
        { selector: 'TemplateElement[value.raw=/position:\\s*fixed|z-index:\\s*[1-9]/]', message: 'CSS escrito en el código con `position: fixed` o `z-index` con número: va en index.css con var(--capa-…), o usa <Fijo>.' },
      ],
    },
  },
  {
    // Los scripts del loop corren en Node, no en el navegador.
    files: ['scripts/**/*.{js,mjs}', 'vite.config.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
])
