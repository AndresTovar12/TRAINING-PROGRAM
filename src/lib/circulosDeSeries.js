/**
 * LOS CÍRCULOS DE LAS SERIES, SIN PANTALLA (2 dic 2026, «ARREGLOS AL ENTRENAR · SEGUNDA VUELTA»; ejemplo: https://claude.ai/artifact/Bdi3nZWZq2iubkn1Jjxa12).
 *
 * Todos los círculos del MISMO tamaño (base 26 pt) y sin número; la serie de ahora se marca con un anillo aparte que sobresale `p` de cada lado. La fila no
 * cambia de tamaño al avanzar. Aquí solo la cuenta de qué cabe en un ancho; la usan el dibujo (`IndicadorDeSeries`) y el reacomodo de la pantalla
 * (`acomodoDelPaso.js`), que así sabe sin dibujar si la tarjeta de la serie cabe bien donde está.
 *
 * EL ORDEN CUANDO NO CABE (sección C):
 *   1. con círculos de 26 pt, se queda igual;
 *   2. si solo hay que achicarlos hasta 15 % (22 pt o más), se achican y se quedan;
 *   3. si haría falta más, la pantalla prueba otro acomodo donde quepan con 22 pt o más (ver `acomodoDelPaso.js`);
 *   4. si no, se achican hasta volverse puntos (mínimo 10 pt) y, al final, la barra con marcador.
 * Todo multiplicado por `k` (`--k`, lo que crece o se achica la letra de la pantalla).
 */

/** Los tamaños que se prueban, de mayor a menor (pt, antes de `k`). 26 y 22 son «círculos»; de 18 para abajo ya es achicarse mucho. */
export const TAMANOS = [26, 22, 18, 14, 12, 10];
/** Lo más chico que vale para quedarse donde está (26 pt menos 15 %). */
export const TAMANO_BIEN = 22;

/**
 * Qué cabe en `W` px para `de` series con la escala `k`: `{ s, p, gap, lineas, check, borde }`, o `null` (no caben ni de 10: va la barra).
 *   s       el lado de cada círculo;
 *   p       lo que sobresale el anillo de cada lado (4 pt; 3 en los chicos);
 *   gap     el espacio entre círculos (hasta 40 pt, nunca menos que 2·p + 2 para que el anillo no toque al vecino);
 *   lineas  si van líneas entre círculos (siempre: el mismo estilo en todas las tarjetas);
 *   check   si la hecha lleva ✓ (de 14 pt para arriba);
 *   borde   el grueso del anillo (3 pt; 2 en los chicos).
 */
export function medidasDeCirculos(W, de, k = 1) {
  if (!(de > 1) || !(W > 0)) return null;
  for (const base of TAMANOS) {
    const s = base * k;
    const p = (base >= 18 ? 4 : 3) * k;
    const gmin = 2 * p + 2 * k;
    const total = de * s + (de - 1) * gmin + 2 * p;
    if (total <= W + 0.01) {
      const gap = Math.min(40 * k, (W - 2 * p - de * s) / (de - 1));
      // Línea SIEMPRE entre círculos (2 dic 2026, Andrés: «es el estilo»: sueltos en la tarjeta angosta y unidos en la ancha se veían como dos piezas
      // distintas). En poco espacio la línea es corta, pero está.
      return { s, p, gap, lineas: true, check: base >= 14, borde: (base >= 18 ? 3 : 2) * k, base };
    }
  }
  return null;
}

/** El ancho que ocupan de verdad (para revisar que nunca se salgan de su tarjeta). */
export function anchoDeCirculos(m, de) {
  if (!m) return 0;
  return de * m.s + (de - 1) * m.gap + 2 * m.p;
}

/** ¿Caben BIEN (26 o 22 pt, pasos 1 y 2)? Más de 12 series siempre van en barra: ahí no hay círculos que medir. */
export function cabenBien(W, de, k = 1) {
  if (de > 12) return true;
  const m = medidasDeCirculos(W, de, k);
  return !!m && m.base >= TAMANO_BIEN;
}

/** Qué se dibuja: 'circulos' (26/22 pt), 'chicos' (18 a 10 pt), o 'barra' (más de 12 series, o no caben ni de 10). */
export function formaDeLaFila(W, de, k = 1) {
  if (de > 12) return 'barra';
  const m = medidasDeCirculos(W, de, k);
  if (!m) return 'barra';
  return m.base >= TAMANO_BIEN ? 'circulos' : 'chicos';
}
