import { supabase } from '@/lib/supabase';
import { marcaPagoDeApple } from '@/lib/miDineroApi';
import { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Trash2 } from 'lucide-react';
import { T, KP, FONT } from '@/lib/theme';
import { botonBlanco, botonPrincipal, campo, etiquetaChica, tarjetaDePanel } from '@/features/misplanes/estilos';
import { Interruptor } from '@/components/ui';
import { useConfirmacion } from '@/components/Confirmacion';
import { ajustesDeMonetizacion, borraPaquete, guardaAjuste, guardaPaquete, todosLosPaquetes } from '@/lib/lugaresApi';

/* MONETIZACIÓN (14 oct 2026), solo para el dueño: lo que antes se movía a mano en la base.
   - Cuántos atletas gratis recibe cada profesional nuevo (a los que el dueño no les fijó otro tope).
   - Los paquetes de lugares que se pueden comprar cuando se llena ese tope.
   - La «Etapa» (21 dic 2026): todo gratis, probar cobros o cobros abiertos. Reemplaza a «Ventas» y «Comprar con Apple en el iPhone».
   Solo en la web: no entra en las dos apps (`FUERA_DE_LAS_APPS` en vite.config.js), y moverla no cambia nada en ellas. Ver `docs/version-1-todo-gratis.md`. */

const tarjeta = { ...tarjetaDePanel, padding: '18px 18px 20px' };
const titulo = { fontSize: 17, fontWeight: 800, color: T.text, marginBottom: 12 };

function Aviso({ texto }) {
  return texto ? (
    <div style={{ marginTop: 10, background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 11, padding: '10px 12px', fontSize: 12.5, fontWeight: 700 }}>{texto}</div>
  ) : null;
}

function AtletasGratis({ valor, onGuardado }) {
  const [texto, setTexto] = useState(String(valor));
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState(false);
  const [err, setErr] = useState('');
  const n = Number(texto);
  const valido = Number.isInteger(n) && n >= 0;

  async function guarda() {
    setOcupado(true);
    setErr('');
    try {
      await guardaAjuste('atletas_gratis', n);
      onGuardado?.(n);
      setHecho(true);
      setTimeout(() => setHecho(false), 1800);
    } catch (e) {
      setErr(e.message || 'No se pudo guardar.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div style={tarjeta}>
      <div style={titulo}>Atletas gratis por profesional nuevo</div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input aria-label="Atletas gratis" inputMode="numeric" value={texto} onChange={(e) => setTexto(e.target.value)} style={{ ...campo, maxWidth: 110, fontSize: 16 }} />
        <button type="button" onClick={guarda} disabled={!valido || n === valor || ocupado} style={botonPrincipal(!valido || n === valor || ocupado)}>
          {ocupado ? <Loader2 size={16} className="spin" /> : hecho ? <Check size={16} strokeWidth={3} /> : null}
          {hecho ? 'Guardado' : 'Guardar'}
        </button>
      </div>
      <Aviso texto={err} />
    </div>
  );
}

function FilaDePaquete({ paquete, onCambiado, onBorrado }) {
  const pregunta = useConfirmacion();
  const [nombre, setNombre] = useState(paquete.nombre);
  const [atletas, setAtletas] = useState(String(paquete.atletas_total));
  const [precio, setPrecio] = useState(String(paquete.precio_mxn));
  const [activo, setActivo] = useState(paquete.activo !== false);
  const [ocupado, setOcupado] = useState(false);
  const [err, setErr] = useState('');
  const sucio = nombre !== paquete.nombre || Number(atletas) !== paquete.atletas_total || Number(precio) !== Number(paquete.precio_mxn) || activo !== (paquete.activo !== false);

  async function guarda() {
    setOcupado(true);
    setErr('');
    try {
      onCambiado(await guardaPaquete({ ...paquete, nombre, atletas_total: atletas, precio_mxn: precio, activo }));
    } catch (e) {
      setErr(e.message || 'No se pudo guardar.');
    } finally {
      setOcupado(false);
    }
  }

  async function borra() {
    if (!(await pregunta({ titulo: `¿Borrar «${paquete.nombre}»?`, detalle: 'Deja de ofrecerse. Quien ya lo compró no se afecta.', confirmar: 'Sí, borrar', peligro: true }))) return;
    setOcupado(true);
    try {
      await borraPaquete(paquete.id);
      onBorrado(paquete.id);
    } catch (e) {
      setErr(e.message || 'No se pudo borrar.');
      setOcupado(false);
    }
  }

  return (
    <div style={{ borderTop: '1px solid #ECEEF2', paddingTop: 14, marginTop: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
        <label><span style={etiquetaChica}>Nombre</span><input value={nombre} onChange={(e) => setNombre(e.target.value)} style={{ ...campo, fontSize: 16, marginTop: 4 }} /></label>
        <label><span style={etiquetaChica}>Atletas en total</span><input inputMode="numeric" value={atletas} onChange={(e) => setAtletas(e.target.value)} style={{ ...campo, fontSize: 16, marginTop: 4 }} /></label>
        <label><span style={etiquetaChica}>Pesos al mes</span><input inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} style={{ ...campo, fontSize: 16, marginTop: 4 }} /></label>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
        <button
          type="button" role="switch" aria-checked={activo} onClick={() => setActivo(!activo)}
          style={{ ...botonBlanco(activo), minHeight: 40 }}
        >
          {activo ? 'Se ofrece' : 'Apagado'}
        </button>
        <button type="button" onClick={guarda} disabled={!sucio || ocupado} style={{ ...botonPrincipal(!sucio || ocupado), minHeight: 40 }}>
          {ocupado ? <Loader2 size={16} className="spin" /> : null} Guardar
        </button>
        <button type="button" onClick={borra} disabled={ocupado} aria-label={`Borrar ${paquete.nombre}`} style={{ ...botonBlanco(false), minHeight: 40, color: T.danger }}>
          <Trash2 size={16} />
        </button>
      </div>
      <Aviso texto={err} />
    </div>
  );
}

const ETAPAS = [
  { id: 'gratis', texto: 'Todo gratis', detalle: 'Nadie paga. Los planes de la vitrina son gratis y no hay tope de atletas.' },
  { id: 'probar', texto: 'Probar cobros', detalle: 'El público sigue en «Todo gratis». Solo tus cuentas de prueba (zz_) ven precios y pagan.' },
  { id: 'abierto', texto: 'Cobros abiertos', detalle: 'Todos ven precios y pueden pagar.' },
];

/** «Etapa»: un solo interruptor con tres posiciones. Abrir los cobros pide confirmación; las otras dos no le cobran a nadie. */
function Etapa({ valor, onGuardada }) {
  const pregunta = useConfirmacion();
  const [cambiando, setCambiando] = useState(null);
  const [err, setErr] = useState('');
  async function cambia(etapa) {
    if (etapa === valor || cambiando) return;
    if (etapa === 'abierto' && !(await pregunta({
      titulo: '¿Abrir los cobros para todos?',
      detalle: 'La web empieza a cobrar en este momento. Hazlo solo cuando la versión con cobros ya esté en la App Store.',
      confirmar: 'Sí, abrir cobros', cancelar: 'Cancelar',
    }))) return;
    setCambiando(etapa);
    setErr('');
    try { await guardaAjuste('etapa', etapa); onGuardada(etapa); } catch (e) { setErr(e.message || 'No se pudo cambiar.'); }
    setCambiando(null);
  }
  return (
    <div style={{ ...tarjeta, padding: 0, overflow: 'hidden' }}>
      <div style={{ ...titulo, fontSize: 18, margin: 0, padding: '16px 16px 8px' }}>Etapa</div>
      <div role="radiogroup" aria-label="Etapa">
        {ETAPAS.map((e) => {
          const activa = e.id === valor;
          return (
            <button
              key={e.id} type="button" role="radio" aria-checked={activa} onClick={() => cambia(e.id)} disabled={!!cambiando}
              style={{ display: 'flex', gap: 12, width: '100%', padding: '14px 16px', border: 'none', borderTop: '1px solid #ECEEF2', background: activa ? '#F3F5FF' : '#fff', textAlign: 'left', cursor: 'pointer', fontFamily: FONT, color: KP.ink }}
            >
              {cambiando === e.id
                ? <Loader2 size={24} className="spin" color={KP.blue} style={{ flexShrink: 0 }} />
                : <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 12, flexShrink: 0, background: '#fff', boxShadow: activa ? `inset 0 0 0 7px ${KP.blue}` : 'inset 0 0 0 2px #C9CDD6' /* estilo-ok: el círculo de una opción sin elegir */ }} />}
              <span>
                <span style={{ display: 'block', fontSize: 16, fontWeight: 700 }}>{e.texto}</span>
                <span style={{ display: 'block', fontSize: 14, fontWeight: 500, color: T.text2, lineHeight: 1.4 }}>{e.detalle}</span>
              </span>
            </button>
          );
        })}
      </div>
      {err && <div style={{ padding: '0 16px 14px' }}><Aviso texto={err} /></div>}
    </div>
  );
}

export default function Monetizacion() {
  const [ajustes, setAjustes] = useState(null);
  const [paquetes, setPaquetes] = useState(null);
  const [err, setErr] = useState('');
  const [creando, setCreando] = useState(false);
  const pregunta = useConfirmacion();

  useEffect(() => {
    let vivo = true;
    Promise.all([ajustesDeMonetizacion(), todosLosPaquetes()])
      .then(([a, p]) => { if (vivo) { setAjustes(a); setPaquetes(p); } })
      .catch((e) => { if (vivo) setErr(e.message || 'No se pudo leer.'); });
    return () => { vivo = false; };
  }, []);

  async function nuevoPaquete() {
    setCreando(true);
    setErr('');
    try {
      const mayor = Math.max(0, ...(paquetes ?? []).map((p) => p.atletas_total));
      const p = await guardaPaquete({ nombre: `Hasta ${mayor + 25} atletas`, atletas_total: mayor + 25, precio_mxn: 0, activo: false, orden: (paquetes ?? []).length + 1 });
      setPaquetes((prev) => [...(prev ?? []), p]);
    } catch (e) {
      setErr(e.message || 'No se pudo crear.');
    } finally {
      setCreando(false);
    }
  }

  if (!ajustes || !paquetes) {
    return <div style={{ padding: 24, display: 'grid', placeItems: 'center' }}>{err ? <Aviso texto={err} /> : <Loader2 size={22} className="spin" color={T.text2} />}</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640, fontFamily: FONT }}>
      <Etapa valor={ajustes.etapa} onGuardada={(etapa) => setAjustes((a) => ({ ...a, etapa }))} />

      <AtletasGratis key={ajustes.atletas_gratis} valor={ajustes.atletas_gratis} onGuardado={(n) => setAjustes((a) => ({ ...a, atletas_gratis: n }))} />

      <div style={tarjeta}>
        <div style={{ ...titulo, marginBottom: 0 }}>Paquetes de lugares</div>
        {paquetes.map((p) => (
          <FilaDePaquete
            key={p.id} paquete={p}
            onCambiado={(f) => setPaquetes((prev) => prev.map((x) => (x.id === f.id ? f : x)))}
            onBorrado={(id) => setPaquetes((prev) => prev.filter((x) => x.id !== id))}
          />
        ))}
        <button type="button" onClick={nuevoPaquete} disabled={creando} style={{ ...botonBlanco(true), marginTop: 14 }}>
          {creando ? <Loader2 size={16} className="spin" /> : <Plus size={16} />} Agregar paquete
        </button>
      </div>

      {/* Compra y dinero (26 nov 2026). Apagado hasta que Andrés lo prenda. */}
      {[['envios_spei', 'Retiros de lo de iPhone por SPEI', 'Deja retirar lo vendido en iPhone. Hoy los envíos son de prueba (no mueven dinero).']].map(([clave, texto, detalle]) => (
        <div key={clave} style={tarjeta}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...titulo, marginBottom: 2 }}>{texto}</div>
              <div style={{ fontSize: 14, fontWeight: 500, color: T.text2, lineHeight: 1.4 }}>{detalle}</div>
            </div>
            <Interruptor activo={!!ajustes[clave]} etiqueta={texto} onCambio={async (v) => {
              const va = await pregunta({ titulo: v ? `¿Prender «${texto}»?` : `¿Apagar «${texto}»?`, confirmar: v ? 'Sí, prender' : 'Sí, apagar', peligro: !v });
              if (!va) return;
              try { await guardaAjuste(clave, v); setAjustes((a) => ({ ...a, [clave]: v })); } catch (e) { setErr(e.message || 'No se pudo cambiar.'); }
            }} />
          </div>
        </div>
      ))}

      <PagosDeApple />

      <Aviso texto={err} />
    </div>
  );
}

/** Apple pagó un mes (en pruebas se marca a mano con el monto recibido): se reparte entre las ventas de iPhone de ese mes fiscal y pasan a «Listo para retirar».
 *  Después se automatiza con los reportes de finanzas de App Store Connect. */
function PagosDeApple() {
  const [meses, setMeses] = useState(null);
  const [mes, setMes] = useState('');
  const [recibido, setRecibido] = useState('');
  const [estado, setEstado] = useState(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    Promise.all([supabase.from('apple_calendario').select('inicio, fin, nombre, pago_estimado').order('inicio'), supabase.from('apple_pagos').select('mes, recibido')])
      .then(([{ data: cal }, { data: pagados }]) => {
        const ya = new Set((pagados ?? []).map((p) => p.mes));
        const hoy = new Date().toISOString().slice(0, 10);
        setMeses((cal ?? []).filter((m) => m.fin < hoy && !ya.has(m.inicio)));
      });
  }, []);
  if (!meses) return null;
  return (
    <div style={tarjeta}>
      <div style={{ ...titulo, marginBottom: 6 }}>Pagos de Apple</div>
      <div style={{ fontSize: 14, color: T.text2, lineHeight: 1.45, marginBottom: 10 }}>Cuando Apple te pague un mes, anota cuánto recibiste. Se reparte entre las ventas de iPhone de ese mes y a cada coach le toca su 80 %.</div>
      {meses.length === 0 ? <div style={{ fontSize: 14.5, fontWeight: 600, color: T.text2 }}>No hay meses por marcar.</div> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <select value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mes fiscal de Apple" style={{ minHeight: 46, borderRadius: 12, border: 'none', background: '#EBEDF1', padding: '0 12px', fontFamily: FONT, fontSize: 16 }}>
            <option value="">Elige el mes</option>
            {meses.map((m) => <option key={m.inicio} value={m.inicio}>{m.nombre} · {m.inicio} a {m.fin}</option>)}
          </select>
          <input value={recibido} onChange={(e) => setRecibido(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" placeholder="Lo que pagó Apple (MXN)" aria-label="Lo que pagó Apple" style={{ minHeight: 46, borderRadius: 12, border: 'none', background: '#EBEDF1', padding: '0 12px', fontFamily: FONT, fontSize: 16 }} />
          <button type="button" disabled={!mes || !recibido || guardando} onClick={async () => {
            setGuardando(true); setEstado(null);
            try { const r = await marcaPagoDeApple(mes, Number(recibido)); setEstado(`Listo: ${r.ventas} ${r.ventas === 1 ? 'venta' : 'ventas'} pasaron a «Listo para retirar».`); setMeses((x) => x.filter((m) => m.inicio !== mes)); setMes(''); setRecibido(''); } catch (e) { setEstado(e.message); }
            setGuardando(false);
          }} style={{ ...botonBlanco(true) }}>{guardando ? <Loader2 size={16} className="spin" /> : null} Marcar como pagado</button>
          {estado && <div role="status" style={{ fontSize: 14.5, fontWeight: 700, color: T.text2 }}>{estado}</div>}
        </div>
      )}
    </div>
  );
}
