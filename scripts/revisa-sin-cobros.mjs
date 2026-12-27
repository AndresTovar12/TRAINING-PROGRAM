/* ¿LO ARMADO PARA LAS DOS APPS TRAE COBROS? (versión 1, 21 dic 2026; ver `docs/version-1-todo-gratis.md`)
   Lee TODO lo que quedó en la carpeta armada (no el código) y falla si encuentra una palabra de pago. Lo corren los dos workflows de iOS después de armar la página con
   `VITE_SIN_COBROS=1` y antes de meterla en la app: si falla, la app no se sube.

     node scripts/revisa-sin-cobros.mjs [carpeta]     (sin carpeta, `dist`)

   Si falla: la pantalla nueva de cobro va en `FUERA_DE_LAS_APPS` (vite.config.js); un texto suelto va dentro de `!__SIN_COBROS__ && …`. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const carpeta = process.argv[2] ?? 'dist';

/* Lo que una persona leería, o lo que solo usa el pago. No están las palabras que la app sí usa por dentro para saber qué plan tiene cada quien
   (`compra_id`, `mis_planes_comprados`, `precio_mxn`): son nombres de datos y no se ven. */
const PROHIBIDO = [
  /stripe/i, /storekit/i, /CompraApple/, /AdvancedCommerce/i, /checkout/i, /[`"']comprar[`"']/, /functions\/v1\/(comprar|apple(?!-permiso)|compra-lista|cobros|lugares)/,
  /pag(as|aste) con Apple/i, /\bComprar\b/, /Restaurar compras/, /Tu compra/, /Compra confirmada/, /Compras y /, /Compra en la vitrina/, /Plan comprado/,
  /plan(es)? comprad/i, /\bcompraste\b/i, /\bcompradores?\b activo/i, /[Mm]embres[ií]a(s)?[ .,»:]/, /Suscribirme/, /Suscripci/, /Mis ganancias/, /Monetizaci/, /Cobros abiertos/, /Probar cobros/,
  /Pagos de Apple/, /Retiros por SPEI/, /Cu[aá]nto cuesta/, /Pago [uú]nico/i, /Tarjeta y recibos/, /Historial y recibos/, /[\d}] al mes\b/, /Renovar[`"']/, /renovaciones/i, /reembols/i,
  /a la venta/i, /en venta/i, /se cobra/i, /seguir[aá]? cobrando/i, /precio m[ií]nimo/i, /Ponle precio/i, /\bMXN\b/,
  /cliente que te pague/i, /L[ií]mites y dinero/i, /Comisi[oó]n de la app/i,
];

// `apple-permiso` no cobra: guarda el permiso de «Continuar con Apple» (docs/app-store.md).
// Las páginas legales (/privacidad, /terminos) hablan de los planes que se compran en la web. La app las abre como texto (26 dic 2026, `features/legal`), sin nada que cobrar: por eso quedan fuera de esta revisión.
const LEGALES = /^(privacidad|terminos)\//;

const archivos = [];
(function junta(d) {
  for (const n of readdirSync(d)) {
    const f = join(d, n);
    if (statSync(f).isDirectory()) junta(f);
    else if (/\.(js|mjs|html|css|json)$/.test(n) && !LEGALES.test(relative(carpeta, f))) archivos.push(f);
  }
}(carpeta));

const js = archivos.filter((f) => f.endsWith('.js'));
if (!js.length) { console.error(`✗ No hay nada armado en «${carpeta}».`); process.exit(1); }

const hallazgos = [];
for (const f of archivos) {
  const texto = readFileSync(f, 'utf8');
  for (const patron of PROHIBIDO) {
    const m = texto.match(patron);
    if (m) hallazgos.push(`${relative(carpeta, f)} · ${patron} · …${texto.slice(Math.max(0, m.index - 50), m.index + 70).replace(/\s+/g, ' ')}…`);
  }
}
if (hallazgos.length) {
  console.error(`✗ Lo armado para la app trae cobros (${hallazgos.length}):\n  ${hallazgos.join('\n  ')}`);
  process.exit(1);
}
console.log(`✓ Sin cobros: ${archivos.length} archivos revisados en «${carpeta}».`);
