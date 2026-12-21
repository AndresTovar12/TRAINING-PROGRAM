import { ShieldCheck } from 'lucide-react';
import { KP, NUM_STYLE } from '@/lib/theme';
import { Boton } from '@/components/ui';

/* EL PRECIO Y EL BOTÓN DE COMPRA de un plan que se paga: página del plan, la del coach, Explorar y el pago. No entra en las dos apps (`FUERA_DE_LAS_APPS` en
   vite.config.js): ahí todo es gratis. En la web solo se usa con un plan que la base mandó con precio (ver `lib/etapa.js`). */

export const pesosMXN = (n) => `$${Number(n ?? 0).toLocaleString('es-MX')} MXN`;
/** «pago único» · «al mes». */
export const textoDeCobro = (tipo) => (tipo === 'membresia' ? 'al mes' : 'pago único');
/** «$500 MXN · pago único» · «$500 MXN al mes». */
export const precioCompleto = (plan) => (plan.tipo === 'membresia' ? `${pesosMXN(plan.precio)} al mes` : `${pesosMXN(plan.precio)} · pago único`);

/** El precio con su «al mes» o «· pago único» al lado. */
export const PrecioEnLinea = ({ plan, tamano = 24, chico = 16 }) => (
  <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
    <span style={{ fontSize: tamano, fontWeight: 800, ...NUM_STYLE }}>{pesosMXN(plan.precio)}</span>
    <span style={{ fontSize: chico, fontWeight: 500, color: KP.ink2 }}>{plan.tipo === 'membresia' ? 'al mes' : `· ${textoDeCobro(plan.tipo)}`}</span>
  </span>
);

/** El precio grande de la compu, con su explicación abajo. */
export const PrecioGrande = ({ plan }) => (
  <div>
    <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: -0.8, ...NUM_STYLE }}>{pesosMXN(plan.precio)}</div>
    <div style={{ fontSize: 15, fontWeight: 500, color: KP.ink2 }}>{plan.tipo === 'membresia' ? 'al mes · cancelas cuando quieras' : 'pago único · es tuyo para siempre'}</div>
  </div>
);

/** `corto`: el de la tarjeta («Comprar»); si no, el de la página del plan, con el precio adentro. */
export function BotonDeCompra({ plan, alComprar, corto = false, tipo = 'principal' }) {
  const membresia = plan.tipo === 'membresia';
  if (corto) return <Boton tipo={tipo} ancho onClick={alComprar}>{membresia ? 'Suscribirme' : 'Comprar'}</Boton>;
  const puedeVender = plan.ventas !== false;
  return (
    <Boton ancho deshabilitado={!puedeVender} onClick={alComprar}>
      {!puedeVender ? 'Pronto podrás comprarlo' : membresia ? `Suscribirme · ${pesosMXN(plan.precio)} al mes` : `Comprar · ${pesosMXN(plan.precio)}`}
    </Boton>
  );
}

/** Lo que se lleva quien paga. */
export const LoQueTeLlevas = ({ plan, nombre }) => (
  <div style={{ display: 'flex', gap: 10, fontSize: 15, fontWeight: 500, color: KP.ink2, lineHeight: 1.5 }}>
    <ShieldCheck size={20} color={KP.mint} style={{ flexShrink: 0, marginTop: 2 }} />
    {plan.tipo === 'membresia'
      ? 'Cancelas cuando quieras: sigues con tu plan hasta el fin del mes que pagaste.'
      : `Es tuyo para siempre. Si ${nombre} cambia el plan, tu versión no cambia. Lo puedes volver a empezar cuando quieras.`}
  </div>
);

/** Con competencia encima: la semana de entrada se elige después de pagar. */
export const TuFechaDespues = () => (
  <p style={{ margin: '10px 6px 0', fontSize: 14.5, fontWeight: 500, color: KP.ink2, lineHeight: 1.45 }}>¿Tu competencia es antes? Después de comprar pones tu fecha y entras en la semana que te toca.</p>
);
