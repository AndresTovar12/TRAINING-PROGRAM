import { KP } from '@/lib/theme';

/** La foto de un plan comprado en una lista (Mis planes y «Tus programas»). Sin foto: el cuadro azul clarito o, con `aspecto` (`aspectoDelTipo`), el ícono de su tipo en su color. */
export default function FotoDePlan({ src, aspecto = null, tamano = 52 }) {
  const Icono = !src && aspecto?.Icono;
  return (
    <span style={{ width: tamano, height: tamano, borderRadius: 15, overflow: 'hidden', background: Icono && aspecto.fondo ? aspecto.fondo : KP.blueSoft, color: aspecto?.fuerte ?? KP.blue, flexShrink: 0, display: 'grid', placeItems: 'center' }}>
      {src ? <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : Icono ? <Icono size={24} strokeWidth={2} /> : null}
    </span>
  );
}
