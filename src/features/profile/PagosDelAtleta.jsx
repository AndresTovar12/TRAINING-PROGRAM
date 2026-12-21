import { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText, Info, Loader2, RotateCcw, Smartphone } from 'lucide-react';
import { leeAjuste } from '@/lib/compraApi';
import { restauraComprasDeApple } from '@/lib/compraConApple';
import { supabase } from '@/lib/supabase';
import { cancelaMembresia } from '@/lib/miDineroApi';
import { enLaApp } from '@/lib/nativo';
import { diaLargo } from '@/lib/entradaAlPlan';
import { useConfirmacion } from '@/components/Confirmacion';
import { useAviso } from '@/components/AvisoPasajero';
import HojaFlotante from '@/components/HojaFlotante';
import FotoDePlan from '@/components/FotoDePlan';
import { Boton, Fila, Grupo } from '@/components/ui';
import { Aviso } from '@/features/profile/piezas';
import { FONT, KP } from '@/lib/theme';

/* LO QUE EL ATLETA PAGÓ, dentro de «Mis planes» (encargo «Compra y dinero», 26 nov 2026; dibujos atl-1 a atl-5 y atl-3-variantes): «Tuyos para siempre» (pago único), «Mientras pagues»
   (membresías) y «Pagos». Desde la versión 1 (21 dic 2026) vive aparte: solo sale en la web, a quien le tocan los cobros (`useConCobros`), y no entra en las dos apps
   (`FUERA_DE_LAS_APPS` en vite.config.js). Lo que aquí es de la app (con Apple, «Restaurar compras») espera a la versión 2.
   Una membresía comprada en la web se cancela aquí («Cancelar membresía»); una de Apple, en Ajustes del iPhone (se dice en texto, sin liga). */

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const diaMes = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`; };
const pesos = (n) => `$${Number(n ?? 0).toLocaleString('es-MX')}`;
const conApple = <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Smartphone size={14} /> con Apple</span>;
const desdeCuando = (pagos) => `${pagos.length} ${pagos.length === 1 ? 'pago' : 'pagos'} desde ${MESES[new Date(pagos[pagos.length - 1].fecha).getMonth()].toLowerCase()}`;

/** La membresía en la hoja de un plan (`HojaDePlan`): cuánto cuesta, hasta cuándo la tiene y cómo se cancela. */
export function HojaDeMembresia({ c, onCerrar, onCambio }) {
  const pregunta = useConfirmacion();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fechaHasta = c.periodo_hasta ? `${new Date(c.periodo_hasta).getDate()} de ${MESES_CORTOS[new Date(c.periodo_hasta).getMonth()]}` : null;
  const seCobra = !c.cancelada_en && ['activa', 'gracia'].includes(c.estado);

  async function cancela() {
    const va = await pregunta({ titulo: '¿Cancelar tu membresía?', detalle: `No se vuelve a cobrar. La tienes hasta el ${fechaHasta ?? 'fin de lo que pagaste'}.`, confirmar: 'Sí, cancelar', peligro: true });
    if (!va) return;
    setBusy(true); setError('');
    try { await cancelaMembresia(c.compra_id); await onCambio(); onCerrar(); } catch (e) { setError(e.message); setBusy(false); }
  }

  return (
    <>
      <Grupo>
        <div style={{ padding: '14px 16px' }}>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{pesos(c.precio)} al mes</div>
          <div style={{ fontSize: 15, fontWeight: 500, color: KP.ink2, marginTop: 2 }}>
            {c.cancelada_en ? <><b style={{ color: KP.amber }}>Cancelada</b> · la tienes hasta el {fechaHasta}</> : <><b style={{ color: KP.mint }}>Activa</b>{c.periodo_hasta ? ` · Se renueva el ${diaLargo(c.periodo_hasta.slice(0, 10))}.` : ''}</>}
          </div>
          {c.canal === 'apple' && <div style={{ fontSize: 15, fontWeight: 500, color: KP.ink2, marginTop: 2 }}>{conApple}</div>}
        </div>
      </Grupo>
      {c.canal === 'apple' ? (
        <>
          {!c.cancelada_en && <div style={{ display: 'flex', gap: 10, background: KP.blueSoft, color: KP.blue, borderRadius: 16, padding: '14px 16px', fontSize: 15.5, fontWeight: 600, lineHeight: 1.45 }}><Info size={19} style={{ flexShrink: 0, marginTop: 2 }} />La pagaste con Apple, así que se cancela en tu iPhone: Ajustes, toca tu nombre y luego Suscripciones.</div>}
          {fechaHasta && <p style={{ margin: 0, textAlign: 'center', fontSize: 14.5, color: KP.ink2 }}>Igual la tienes hasta el {fechaHasta}.</p>}
        </>
      ) : seCobra && (
        <>
          <Boton tipo="secundario" ancho cargando={busy} onClick={cancela}>Cancelar membresía</Boton>
          {fechaHasta && <p style={{ margin: 0, textAlign: 'center', fontSize: 14.5, color: KP.ink2 }}>La tienes hasta el {fechaHasta} y ya no se cobra.</p>}
        </>
      )}
      {seCobra && !c.guardada_en && <p style={{ margin: 0, textAlign: 'center', fontSize: 14.5, color: KP.ink2 }}>Si solo la guardas, se sigue cobrando cada mes.</p>}
      {error && <Aviso tono="malo" role="alert">{error}</Aviso>}
    </>
  );
}

function HojaDeHistorial({ pagos, app, onCerrar }) {
  const porMes = useMemo(() => {
    const m = new Map();
    pagos.forEach((p) => { const d = new Date(p.fecha); const k = `${d.getFullYear()}-${d.getMonth()}`; if (!m.has(k)) m.set(k, { mes: MESES[d.getMonth()], lista: [] }); m.get(k).lista.push(p); });
    return [...m.values()];
  }, [pagos]);
  const hayApple = pagos.some((p) => p.canal === 'apple');
  const que = { pago_unico: 'pago único', primer_pago: 'primer pago', renovacion: 'renovación' };
  return (
    <HojaFlotante titulo="Historial y recibos" subtitulo={pagos.length ? desdeCuando(pagos) : undefined} onCerrar={onCerrar} ancho={500}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, fontFamily: FONT }}>
        {!pagos.length && <p style={{ margin: 6, fontSize: 15, color: KP.ink2 }}>Aquí salen tus pagos.</p>}
        {porMes.map((g, i) => (
          <Grupo key={i} titulo={g.mes} accion={<b style={{ fontSize: 16 }}>{pesos(g.lista.reduce((s, p) => s + Number(p.monto), 0))}</b>} pie={i === 0 && app && hayApple ? 'Los recibos de Apple te llegan de Apple a tu correo.' : undefined}>
            {g.lista.map((p, j) => (
              <Fila key={j} izquierda={<FotoDePlan src={p.foto} />} texto={p.titulo}
                detalle={<>{diaMes(p.fecha)} · {que[p.que] ?? ''}{p.canal === 'apple' ? <> · {conApple}</> : null}</>}
                valor={pesos(p.monto)} valorTono="neutro" />
            ))}
          </Grupo>
        ))}
      </div>
    </HojaFlotante>
  );
}

/** `planes`: los que pagó, con su `avance` (los arma `MisCompras`). `comoVa(c)`: «En curso · semana 2 de 12». `alLeer`: vuelve a leer la lista. */
export default function PagosDelAtleta({ planes, comoVa, alAbrir, alEmpezarDeNuevo, alLeer }) {
  const { avisa } = useAviso();
  const app = enLaApp();
  const [pagos, setPagos] = useState([]);
  const [error, setError] = useState('');
  const [verHistorial, setVerHistorial] = useState(false);
  // «Restaurar compras» (Apple lo pide para las membresías compradas con Apple): solo en el iPhone y con la compra con Apple prendida.
  const [hayApple, setHayApple] = useState(false);
  const [restaurando, setRestaurando] = useState(false);
  useEffect(() => { if (app) leeAjuste('compra_apple').then(setHayApple).catch(() => {}); }, [app]);

  const leePagos = useCallback(async () => {
    const { data, error: e } = await supabase.rpc('mis_pagos');
    if (e) setError(e.message || 'No se pudieron leer tus pagos.');
    else setPagos((data ?? []).filter((p) => p.estado === 'cobrado'));
  }, []);
  useEffect(() => { leePagos(); }, [leePagos]);

  async function restaura() {
    setRestaurando(true);
    try { const n = await restauraComprasDeApple(); await Promise.all([alLeer(), leePagos()]); avisa(n ? 'Listo: tus compras con Apple están al día' : 'No encontramos compras con Apple en este iPhone'); } catch (e) { setError(e.message); }
    setRestaurando(false);
  }

  const unicos = planes.filter((c) => c.tipo !== 'membresia' && ['activa', 'gracia'].includes(c.estado));
  const membresias = planes.filter((c) => c.tipo === 'membresia' && ['activa', 'gracia', 'vencida'].includes(c.estado));
  return (
    <>
      {error && <Aviso tono="malo" role="alert">{error}</Aviso>}
      {unicos.length > 0 && (
        <Grupo titulo="Tuyos para siempre" pie="Los compraste una vez. Son tuyos y los puedes repetir cuando quieras.">
          {unicos.map((c) => (
            <Fila key={c.compra_id} izquierda={<FotoDePlan src={c.foto} />} texto={c.titulo} detalle={<>{c.coach?.nombre}<br />{comoVa(c)}{c.canal === 'apple' && app ? <> · {conApple}</> : null}</>}
              derecha={c.avance.estado === 'terminado' ? <Boton tipo="texto" chico onClick={(e) => { e.stopPropagation(); alEmpezarDeNuevo(c); }}>Volver a empezar</Boton> : undefined}
              onClick={() => alAbrir(c)} />
          ))}
        </Grupo>
      )}
      {membresias.length > 0 && (
        <Grupo titulo="Mientras pagues" pie="Si cancelas, la tienes hasta el fin de lo que pagaste.">
          {membresias.map((c) => (
            <Fila key={c.compra_id} izquierda={<FotoDePlan src={c.foto} />} texto={c.titulo} onClick={() => alAbrir(c)}
              detalle={<>{c.coach?.nombre} · {pesos(c.precio)} al mes<br />
                {c.guardada_en ? 'Guardada · ' : ''}{c.estado === 'vencida' ? <b style={{ color: KP.ink2 }}>Vencida</b> : c.cancelada_en ? <><b style={{ color: KP.amber }}>Cancelada</b> · la tienes hasta el {c.periodo_hasta ? diaMes(c.periodo_hasta) : 'fin del periodo'}</> : <><b style={{ color: KP.mint }}>Activa</b>{c.periodo_hasta ? ` · se renueva el ${diaMes(c.periodo_hasta)}` : ''}</>}
                {c.canal === 'apple' ? <><br />{conApple}</> : null}</>} />
          ))}
        </Grupo>
      )}
      {(planes.length > 0 || pagos.length > 0 || (app && hayApple)) && (
        <Grupo titulo="Pagos">
          {!app && <Fila texto="Tarjeta y recibos" detalle="Los guarda Stripe" onClick={() => avisa('Pronto: aquí cambias tu tarjeta y ves tus recibos')} />}
          <Fila izquierda={<span style={{ width: 44, height: 44, borderRadius: 13, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center' }}><FileText size={20} /></span>}
            texto="Historial y recibos" detalle={pagos.length ? desdeCuando(pagos) : 'Sin pagos todavía'} onClick={() => setVerHistorial(true)} />
          {app && hayApple && (
            <Fila izquierda={<span style={{ width: 44, height: 44, borderRadius: 13, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center' }}>{restaurando ? <Loader2 size={20} className="spin" /> : <RotateCcw size={20} />}</span>}
              texto="Restaurar compras" detalle="Las que hiciste con Apple" onClick={restaurando ? undefined : restaura} />
          )}
        </Grupo>
      )}
      {verHistorial && <HojaDeHistorial pagos={pagos} app={app} onCerrar={() => setVerHistorial(false)} />}
    </>
  );
}
