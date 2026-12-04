import { useState } from 'react';
import { ChevronDown, Smartphone, Watch } from 'lucide-react';
import { FONT } from '@/lib/theme';
import HojaDeOpciones from '@/components/ui/HojaDeOpciones';
import { AMBOS, SOLO_TELEFONO, guardaEntrenasCon, useEntrenasCon } from '@/lib/entrenasCon';

/* EL BOTÓN «ENTRENAS CON» DE CADA WORKOUT (3 dic 2026; ver `lib/entrenasCon.js`). Va junto a «Empezar», en el mismo renglón: [ ▶ Empezar ] [ 📱+⌚ ⌄ ].
   Lleva borde y flecha para que se note que se toca. Con «Solo teléfono» enseña solo el teléfono. Quien lo pone decide si sale (reloj emparejado y el
   workout sin hacer). `nombre`: el del workout, para el título de la hoja («Fuerza: entrenas con»); `unSolo`: el día trae un solo workout («Hoy entrenas con»). */

const OPCIONES = [
  { valor: AMBOS, texto: 'Teléfono y reloj', detalle: 'Ves tu avance y tocas en los dos' },
  { valor: SOLO_TELEFONO, texto: 'Solo teléfono', detalle: 'El reloj no se abre' },
];

export default function EntrenasCon({ sesionId, nombre = '', unSolo = false, alto = 46, radio = 16 }) {
  const valor = useEntrenasCon(sesionId);
  const [abierta, setAbierta] = useState(false);
  const [elegido, setElegido] = useState(valor);
  const abre = () => { setElegido(valor); setAbierta(true); };
  const listo = () => { guardaEntrenasCon(sesionId, elegido); setAbierta(false); };
  const conReloj = valor === AMBOS;
  const titulo = unSolo || !nombre ? 'Hoy entrenas con' : `${nombre}: entrenas con`;
  return (
    <>
      <button
        type="button" className="kp-press" onClick={abre}
        aria-label={`${nombre ? `${nombre}, entrenas` : 'Entrenas'} con: ${conReloj ? 'teléfono y reloj' : 'solo teléfono'}. Cambiar`}
        style={{
          minHeight: alto, padding: '0 12px', borderRadius: radio, border: '1.5px solid rgba(255,255,255,0.6)', background: 'rgba(255,255,255,0.12)', color: '#fff', /* estilo-ok: el borde pide la maqueta, para que se note que se toca */
          display: 'inline-flex', alignItems: 'center', gap: 3, flexShrink: 0, cursor: 'pointer', fontFamily: FONT,
        }}
      >
        <Smartphone size={18} strokeWidth={2.2} aria-hidden="true" />
        {conReloj && <><span aria-hidden="true" style={{ fontSize: 13, fontWeight: 800, opacity: 0.85 }}>+</span><Watch size={18} strokeWidth={2.2} aria-hidden="true" /></>}
        <ChevronDown size={16} strokeWidth={2.6} aria-hidden="true" style={{ marginLeft: 2 }} />
      </button>
      <HojaDeOpciones
        abierta={abierta} titulo={titulo} opciones={OPCIONES} valor={elegido} onCambio={setElegido}
        boton="Listo" onBoton={listo} onCerrar={() => setAbierta(false)}
      />
    </>
  );
}
