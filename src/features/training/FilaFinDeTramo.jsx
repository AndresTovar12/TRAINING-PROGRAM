import { useState } from 'react';
import { Fila } from '@/components/ui/Grupo';
import HojaDeOpciones from '@/components/ui/HojaDeOpciones';
import { UI } from '@/lib/theme';
import { SOLO_TELEFONO, useEntrenasCon, useRelojEmparejado } from '@/lib/entrenasCon';
import { AUTOMATICO, MANUAL, finDeTramoDeLaSesion, finDeTramoGuardado, guardaFinDeTramo, opcionesDeLaHoja } from '@/lib/finDeTramo';

/* «FIN DE CADA TRAMO · MANUAL ›» antes de iniciar (3 dic 2026, ver `lib/finDeTramo.js`). Va en la pantalla del workout, arriba de «Iniciar entreno».
   Al tocarla se abre la misma hoja del principio. Con distancias pero ninguna de 200 m o más, o caminadora con «Solo teléfono», la fila es fija
   («Fin de cada tramo · Manual», con su porqué) y no se toca. Sin distancias no sale. */
export default function FilaFinDeTramo({ plan, sesionId }) {
  const relojEmparejado = useRelojEmparejado();
  const conQue = useEntrenasCon(sesionId);
  const aparato = conQue === SOLO_TELEFONO || !relojEmparejado ? 'telefono' : 'ambos';
  const { pregunta, fija } = finDeTramoDeLaSesion(plan, aparato);
  const [elegido, setElegido] = useState(() => finDeTramoGuardado() ?? MANUAL);
  const [abierta, setAbierta] = useState(false);
  const [marcado, setMarcado] = useState(elegido);
  if (!pregunta && !fija) return null;
  const listo = () => { guardaFinDeTramo(marcado); setElegido(marcado); setAbierta(false); };
  return (
    <div style={{ background: UI.tarjeta, borderRadius: UI.rGrupo, overflow: 'hidden' }}>
      {pregunta ? (
        <Fila texto="Fin de cada tramo" valor={elegido === AUTOMATICO ? 'Automático' : 'Manual'} onClick={() => { setMarcado(elegido); setAbierta(true); }} />
      ) : (
        <Fila texto="Fin de cada tramo" detalle={fija.sub} valor="Manual" valorTono="neutro" />
      )}
      <HojaDeOpciones
        abierta={abierta} titulo="Fin de cada tramo" opciones={opcionesDeLaHoja(aparato)} valor={marcado} onCambio={setMarcado}
        boton="Listo" onBoton={listo} onCerrar={() => setAbierta(false)}
      />
    </div>
  );
}
