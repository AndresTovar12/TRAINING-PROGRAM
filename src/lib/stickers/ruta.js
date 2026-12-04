/* La RUTA de los stickers: de las coordenadas del reloj (`series.ruta`: `lat` y `lon`) a puntos que caben en un cuadro, sin deformarla.

   Un grado de longitud mide menos que uno de latitud conforme se aleja del ecuador (cos de la latitud): sin esa corrección una ruta de Monterrey se ve aplastada.
   La ruta se centra y se ajusta al lado que más pida. Un entreno que no se movió (un solo punto, o todos iguales: caminadora, bici fija, alberca) es un
   PUNTITO al centro: dos puntos iguales, que con puntas redondas se pintan como un punto (3 dic 2026).
   MENOS DE 200 m, A SU TAMAÑO (3 dic 2026): una ruta que abarca menos de 200 m no se agranda para llenar el cuadro. El cuadro vale 200 m de lado; así
   el temblor del GPS en una ruta corta se ve como lo que es (chiquito) y no como un garabato.

   Este archivo no importa nada de la app (ni `@/`): lo cargan tal cual las pruebas de Node. */

/**
 * `lat`, `lon`: coordenadas en grados. `ancho`, `alto`: el cuadro. `margen`: lo que se deja libre por cada lado (el grosor de la línea).
 * Devuelve `[[x, y], …]` dentro del cuadro (con el norte arriba), o `null`. Con más de `maximo` puntos se reparten parejo (la ruta guardada ya trae ≤ 500).
 */
const METROS_POR_GRADO = 111320;
/** Por debajo de esto la ruta se dibuja a su tamaño: el cuadro vale estos metros de lado. */
export const METROS_A_TAMANO_REAL = 200;

export function ajustaRuta(lat, lon, ancho, alto, margen = 0, maximo = 400) {
  const n = Math.min(lat?.length ?? 0, lon?.length ?? 0);
  const validos = [];
  for (let i = 0; i < n; i += 1) if (Number.isFinite(lat[i]) && Number.isFinite(lon[i])) validos.push([lat[i], lon[i]]);
  if (validos.length < 1) return null;
  const centro = [ancho / 2, alto / 2];
  if (validos.length < 2) return [centro, centro];
  const paso = Math.max(1, Math.ceil(validos.length / maximo));
  const pts = validos.filter((_, i) => i % paso === 0 || i === validos.length - 1);
  const lat0 = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map((p) => p[1] * k);
  const ys = pts.map((p) => -p[0]);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs);
  const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const w = x1 - x0; const h = y1 - y0;
  // Menos de ~1 m en las dos direcciones: no se movió (o el GPS tembló en el mismo sitio). El puntito.
  if (Math.max(w, h) < 1e-5) return [centro, centro];
  const libreX = Math.max(1, ancho - 2 * margen);
  const libreY = Math.max(1, alto - 2 * margen);
  let escala = Math.min(w > 0 ? libreX / w : Infinity, h > 0 ? libreY / h : Infinity);
  // Lo que abarca, en metros (un grado de latitud ≈ 111 320 m; `xs` ya trae la corrección de la longitud). Si abarca menos de 200 m, a su tamaño: así
  // un pádel que suma 300 m yendo y viniendo en su cancha se ve como lo que es, chiquito, y no como un garabato que llena el cuadro.
  if (Math.max(w, h) * METROS_POR_GRADO < METROS_A_TAMANO_REAL) escala = Math.min(escala, Math.min(libreX, libreY) / (METROS_A_TAMANO_REAL / METROS_POR_GRADO));
  const ox = margen + (libreX - w * escala) / 2;
  const oy = margen + (libreY - h * escala) / 2;
  return xs.map((x, i) => [ox + (x - x0) * escala, oy + (ys[i] - y0) * escala]);
}

/** La distancia acumulada (en las unidades del dibujo) hasta cada punto de `pts` (`[[x, y], …]`). */
export function acumula(pts) {
  const c = [0];
  for (let i = 1; i < pts.length; i += 1) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return c;
}

/** El trozo de la ruta entre dos fracciones del recorrido (0 a 1): para pintar un kilómetro en el acento («Tu mejor kilómetro») o dibujarla de a poco (Video). */
export function tramoDe(pts, p0, p1) {
  const c = acumula(pts);
  const L = c[c.length - 1];
  const a = L * Math.max(0, p0);
  const b = L * Math.min(1, p1);
  const en = (i, d) => {
    const f = (d - c[i - 1]) / ((c[i] - c[i - 1]) || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
  };
  const out = [];
  for (let i = 1; i < pts.length; i += 1) {
    if (c[i] < a) continue;
    if (!out.length) out.push(en(i, a));
    if (c[i] < b) out.push(pts[i]);
    else { out.push(en(i, b)); break; }
  }
  return out;
}

/** Un perfil de altura (metros, en orden) reducido a `n` puntos para dibujarse: el promedio de cada tramo. */
export function perfilReducido(alturas, n = 40) {
  const v = (alturas ?? []).filter((x) => Number.isFinite(x));
  if (v.length < 2) return null;
  const k = Math.max(1, Math.floor(v.length / n));
  const out = [];
  for (let i = 0; i < v.length; i += k) { const t = v.slice(i, i + k); out.push(t.reduce((s, x) => s + x, 0) / t.length); }
  return out.length >= 2 ? out : null;
}
