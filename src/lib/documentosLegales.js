/* POLÍTICA DE PRIVACIDAD Y TÉRMINOS (26 dic 2026, encargo App Store, punto 1). UNA sola fuente del texto: las páginas de `public/privacidad` y `public/terminos`. La web las
   enseña tal cual en su dirección; la app lleva una copia adentro y de ahí saca el texto para pintarlo con su estilo (`DocumentoLegal`). Nada sale a otra página. */
export const DOCUMENTOS = {
  privacidad: { titulo: 'Política de privacidad', archivo: '/privacidad/index.html' },
  terminos: { titulo: 'Términos y condiciones', archivo: '/terminos/index.html' },
};

/** De la página entera, solo lo que va adentro: sin el título (lo pone el encabezado) y con sus enlaces. `null` si no es uno de los documentos. */
export function cuerpoDelDocumento(html, lee = (t) => new DOMParser().parseFromString(t, 'text/html')) {
  const main = lee(html).querySelector('main[data-legal]');
  if (!main) return null;
  main.querySelector('h1')?.remove();
  return main.innerHTML.trim();
}

/** `/terminos/` → 'terminos'. Cualquier otra liga → null. */
export const documentoDeLaLiga = (href) => (/^\/(privacidad|terminos)\/?$/.exec(href ?? '') ?? [])[1] ?? null;

/** Lo que solo es de la web (los pagos) va entre `<!--solo-web-->` y `<!--/solo-web-->`. Las dos apps no cobran: al armarlas (`vite.config.js`) se quita y los puntos se vuelven a numerar. */
export function textoParaLasApps(html) {
  let n = 0;
  return html.replace(/[ \t]*<!--solo-web-->[\s\S]*?<!--\/solo-web-->\n?/g, '')
    .replace(/<h2>\d+\. /g, () => `<h2>${n += 1}. `);
}
