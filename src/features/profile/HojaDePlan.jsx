import { useState } from 'react';
import { guardaCompra } from '@/lib/comprasApi';
import { sesionesParaOtraVuelta } from '@/lib/vueltaNueva';
import { useStorageOpcional } from '@/contexts/AppStateContext';
import HojaFlotante from '@/components/HojaFlotante';
import { Boton, Fila, Grupo } from '@/components/ui';
import { Aviso } from '@/features/profile/piezas';
import { HojaDeMembresia } from '@/features/profile/PagosDelAtleta';
import CuandoEmpiezas, { faltaElegir } from '@/features/tienda/CuandoEmpiezas';
import { FONT, KP } from '@/lib/theme';

/* LA HOJA DE UN PLAN de «Mis planes»: su versión, volver a empezar y guardarlo. «Volver a empezar» usa la misma pantalla de «¿Cuándo empiezas?»; si hay otro programa en curso, los dos
   siguen activos. Quien cerró «¿Cuándo empiezas?» sin elegir la tiene aquí como «Elegir cuándo empiezo» (22 dic 2026). `pagado`: lo pagó y se puede hablar de dinero (solo en la web, ver `lib/etapa.js`); si es una membresía, `HojaDeMembresia` pone cuánto cuesta y cómo se cancela. */

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaMes = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`; };

export default function HojaDePlan({ c, pagado = false, otroEnCurso, onCerrar, onCambio }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [empezar, setEmpezar] = useState(!!c.empezar);
  const guardado = !!c.guardada_en;
  const [, ponMarcador] = useStorageOpcional(`wr:cursor@compra:${c.compra_id}`, null);
  const [, ponSesiones] = useStorageOpcional(`wr:sessions@compra:${c.compra_id}`, null);
  const coach = c.coach?.nombre ?? 'tu coach';
  const falta = faltaElegir(c);

  async function guarda() {
    setBusy(true); setError('');
    try { await guardaCompra(c.compra_id, !guardado); await onCambio(); onCerrar(); } catch (e) { setError(e.message); setBusy(false); }
  }
  /* Volver a empezar: el marcador del plan seguía en la semana donde se quedó (la última, si ya lo había terminado); se pone donde empieza esta vez.
     Y lo hecho en la vuelta pasada se archiva, para que esta empiece sin palomitas (`lib/vueltaNueva.js`). Quien apenas elige su primera fecha no archiva nada. */
  async function deNuevo() {
    const compras = await onCambio();
    const compra = compras?.find((x) => x.compra_id === c.compra_id);
    const inicio = compra?.programa?.cursorInicial;
    if (inicio) ponMarcador({ ...inicio, motivo: 'de-nuevo' });
    if (!falta) ponSesiones((prev) => sesionesParaOtraVuelta(prev, { kind: compra?.programa?.data?.kind ?? c.kind, inicio: compra?.inicio }));
    onCerrar();
  }

  if (empezar) {
    return (
      <HojaFlotante titulo={falta ? c.titulo : 'Volver a empezar'} subtitulo={falta ? `de ${coach}` : `${c.titulo}, tu versión del ${diaMes(c.version_fecha)}.`} onCerrar={onCerrar} ancho={480}>
        <CuandoEmpiezas compraId={c.compra_id} deNuevo={!falta} alListo={deNuevo} />
        {!falta && <p style={{ margin: '12px 6px 0', fontSize: 14.5, fontWeight: 500, color: KP.ink2, textAlign: 'center' }}>
          {otroEnCurso ? `${otroEnCurso} sigue igual en «Ahora». ` : ''}Lo que hiciste la vez pasada se queda.
        </p>}
      </HojaFlotante>
    );
  }
  const membresia = pagado && c.tipo === 'membresia';
  return (
    <HojaFlotante titulo={c.titulo} subtitulo={`de ${coach}`} onCerrar={onCerrar} ancho={480}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontFamily: FONT }}>
        <Grupo>
          <Fila texto={`Tu versión: la del ${diaMes(c.version_fecha)}`} detalle={`Si ${String(coach).split(' ')[0]} cambia o quita el plan, la tuya se queda igual.`} />
        </Grupo>
        {membresia && <HojaDeMembresia c={c} onCerrar={onCerrar} onCambio={onCambio} />}
        {(falta || c.tipo !== 'membresia') && ['activa', 'gracia'].includes(c.estado) && <Boton ancho onClick={() => setEmpezar(true)}>{falta ? 'Elegir cuándo empiezo' : 'Volver a empezar'}</Boton>}
        <div>
          <Boton tipo="secundario" ancho cargando={busy} onClick={guarda}>{guardado ? 'Poner en mi semana' : 'Guardar'}</Boton>
          <p style={{ margin: '10px 6px 0', textAlign: 'center', fontSize: 14.5, color: KP.ink2 }}>
            {guardado ? 'Está guardado: no sale en tu semana.' : 'Guardar lo quita de tu semana. Aquí sigue.'}
          </p>
        </div>
        {error && <Aviso tono="malo" role="alert">{error}</Aviso>}
      </div>
    </HojaFlotante>
  );
}
