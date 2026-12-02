import { IndicadorDeSeries } from '@/features/training/IndicadorDeSeries';

/**
 * «Serie 1 de 3»: UNA sola pieza para todas las pantallas del entreno (ver `lib/enQueVas.js`). Desde el 1 dic 2026 la dibuja `IndicadorDeSeries` (círculos:
 * hecha con ✓, la de ahora con anillo, las que faltan en gris). Antes eran rayitas y la de ahora se pintaba llena, igual que una hecha.
 * `parte`: cuánto lleva de la que va (0 a 1) si es por tiempo: el anillo se llena como reloj.
 */
export function EnQueVas({ rotulo, n, de, extra = '', color = null, oscura = false, grande = false, parte = null, centrada = false }) {
  return <IndicadorDeSeries rotulo={rotulo} n={n} de={de} extra={extra} color={color} oscura={oscura} grande={grande} parte={parte} centrada={centrada} />;
}
