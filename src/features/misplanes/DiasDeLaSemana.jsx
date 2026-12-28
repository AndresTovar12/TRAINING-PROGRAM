import { T, FONT } from '@/lib/theme';

const DIAS = [['Lun', 'Lunes'], ['Mar', 'Martes'], ['Mié', 'Miércoles'], ['Jue', 'Jueves'], ['Vie', 'Viernes'], ['Sáb', 'Sábado'], ['Dom', 'Domingo']];

/** Los siete días en una sola fila, con las mismas siglas del editor (Lun, Mar, Mié…). */
export default function DiasDeLaSemana({ valor, onCambio }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
      {DIAS.map(([clave, nombre]) => (
        <button
          key={clave} type="button" onClick={() => onCambio(clave)} aria-label={nombre} aria-pressed={valor === clave}
          style={{
            padding: '9px 0', borderRadius: 10, cursor: 'pointer', fontFamily: FONT, fontSize: 13, fontWeight: 800,
            border: 'none', background: valor === clave ? T.accentBg : '#EBEDF1',
            color: valor === clave ? T.accent : T.text2,
          }}
        >
          {clave}
        </button>
      ))}
    </div>
  );
}
