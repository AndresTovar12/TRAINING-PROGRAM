import { useEffect, useRef, useState } from 'react';
import { FONT, LT, NUM_STYLE } from '@/lib/theme';
import { relojDe } from '@/lib/entrenoDatos';
import { HojaDePausa } from '@/features/training/PantallaDeCardio';

/* EL CARDIO POR TIEMPO EN LA INTERACTIVA (4 dic 2026, fila 12 del plan; tablero «Trabajos», caso «Bici fija 10 min»). PENDIENTE DE REVISIÓN, como toda la
   interactiva. Una máquina por tiempo (bici fija, remo, esquí, caminadora: `paso.sinGps` del Híbrido) ya no va en la pantalla de Gym con «Empezar cronómetro».
     · Antes: el título, la meta en un círculo («Tu meta 10:00 · Termina solo»), la nota y «Sigue»; «▶ Empezar».
     · Corriendo: «Faltan 6:10» y el círculo se llena; el pulso si hay reloj; «❚❚ Pausar». Al llegar a cero termina solo.
     · «Quitar el tiempo» vive en «···» (Andrés, 4 dic 2026): entonces se marca con «Listo», como hoy.
   `cuenta`: la de `cuentaDe` ({ seg, restan, vencido, pausado }), o `null` si no ha empezado. `alReloj(fn, texto)`: el botón del reloj hace lo mismo. */
export default function PasoPorTiempo({
  paso, cuenta, pulso = null, tiempoTotal = null, encabezado = '', notaCoach = null, sigueTexto = '', conReloj = false,
  onEmpezar, onPausa, onListo, onLista, opciones = null, alReloj = null,
}) {
  const [hoja, setHoja] = useState(false);
  const seg = Number(paso.termina?.valor ?? paso.termina?.min) || 0;
  const antes = !cuenta;
  const pausado = !!cuenta?.pausado;
  const restan = cuenta ? Math.max(0, cuenta.restan) : seg;
  const pct = cuenta && seg ? Math.round((1 - restan / seg) * 100) : 0;
  const nAhora = paso.vuelta ?? 1; const deN = paso.vueltas ?? 1;
  // Al llegar a cero termina solo (una vez).
  const terminado = useRef(false);
  useEffect(() => {
    if (cuenta?.vencido && !terminado.current) { terminado.current = true; onListo(); }
  }, [cuenta?.vencido, onListo]);
  const toca = antes ? onEmpezar : onPausa;
  const texto = antes ? 'Empezar' : pausado ? 'Seguir' : 'Pausa';
  useEffect(() => {
    if (!alReloj) return undefined;
    alReloj(toca, texto, null, antes ? null : onPausa);
    return () => alReloj(null);
  });
  const blanco = { background: '#fff', boxShadow: '0 1px 3px rgba(17,19,24,.06)' };
  const tam = antes ? (notaCoach ? 190 : 224) : 288;
  return (
    <div role="group" aria-label={paso.nombre} style={{ position: 'relative', flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 12, padding: '0 18px 20px', background: '#F4F5F8', color: '#111318', fontFamily: FONT }}>
      {(hoja || pausado) && opciones && (
        <HojaDePausa clara enPausa={pausado} seguir={pausado ? '▶ Seguir' : 'Volver'} titulo={`${pausado ? 'En pausa · ' : ''}${paso.nombre}`} tiempo={tiempoTotal}
          onSeguir={() => { if (pausado) onPausa(); setHoja(false); }}
          opciones={{ ...opciones, onSaltar: () => { setHoja(false); opciones.onSaltar?.(); }, onAnterior: () => { setHoja(false); opciones.onAnterior?.(); }, onTerminar: () => { setHoja(false); opciones.onTerminar?.(); } }} />
      )}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button type="button" onClick={onLista} className="kp-press" style={{ height: 36, padding: '0 12px', borderRadius: 12, border: 'none', ...blanco, fontFamily: FONT, fontSize: 14, fontWeight: 800, color: '#111318', cursor: 'pointer' }}>☰ Workout</button>
        {antes && tiempoTotal ? <span style={{ fontSize: 20, fontWeight: 800, ...NUM_STYLE }}>{tiempoTotal}</span> : <span />}
        {opciones && <button type="button" onClick={() => setHoja(true)} aria-label="Más opciones" className="kp-press" style={{ width: 38, height: 38, borderRadius: 19, border: 'none', ...blanco, display: 'grid', placeItems: 'center', fontSize: 16, fontWeight: 900, color: '#111318', cursor: 'pointer' }}>···</button>}
      </div>
      {antes && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {encabezado && <span style={{ fontSize: 13.5, fontWeight: 700, color: '#6B7280' }}>{encabezado}</span>}
          <span style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.05 }}>{paso.nombre}</span>
        </div>
      )}
      {deN > 1 && <span style={{ alignSelf: antes ? 'flex-start' : 'center', fontSize: 14, fontWeight: 700, color: '#6B6585' }}>Serie <b style={{ fontSize: 30, fontWeight: 900, color: '#111318', ...NUM_STYLE }}>{nAhora}</b> de {deN}</span>}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '4px 0 2px' }}>
        <div style={{ position: 'relative', width: tam, height: tam, maxWidth: '78vw', maxHeight: '78vw' }}>
          <svg viewBox="0 0 100 100" width="100%" height="100%" style={{ transform: 'rotate(-90deg)' }} aria-hidden="true">
            <circle cx="50" cy="50" r="45" fill="none" stroke={antes ? '#E5E7EB' : '#E8ECFD'} strokeWidth={antes ? 6 : 5} />
            {!antes && pct > 0 && <circle cx="50" cy="50" r="45" fill="none" stroke={LT.blue} strokeWidth="5" strokeLinecap="round" pathLength="100" strokeDasharray={`${pct} 100`} style={{ transition: 'stroke-dasharray .4s' }} />}
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            <span style={{ fontSize: antes ? 14 : 17, fontWeight: 700, color: '#6B7280' }}>{antes ? 'Tu meta' : pausado ? 'En pausa · faltan' : 'Faltan'}</span>
            <span style={{ fontSize: antes ? (notaCoach ? 56 : 66) : 92, fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 1, ...NUM_STYLE }}>{relojDe(restan)}</span>
          </div>
        </div>
        {antes
          ? <span style={{ fontSize: 15, fontWeight: 600, color: '#6B7280' }}>Termina <b style={{ color: '#111318', fontWeight: 800 }}>solo</b></span>
          : <span style={{ fontSize: 15, fontWeight: 600, color: '#6B7280', ...NUM_STYLE }}>Llevas <b style={{ color: '#111318', fontWeight: 800 }}>{relojDe(seg - restan)}</b> de {relojDe(seg)}</span>}
        {!antes && pulso != null && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5, marginTop: 4 }}>
            <span style={{ fontSize: 30, fontWeight: 800, color: '#DC2626', lineHeight: 1, ...NUM_STYLE }}>♥ {pulso}</span>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#6B7280' }}>pulso</span>
          </div>
        )}
      </div>
      {antes && notaCoach && <div style={{ padding: '10px 13px', borderRadius: 16, background: '#fff', fontSize: 14.5, fontWeight: 700, lineHeight: 1.35 }}><span style={{ fontSize: 12, fontWeight: 800, opacity: 0.6 }}>Tu coach · </span>{notaCoach}</div>}
      {antes && sigueTexto && (
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '12px 16px', borderRadius: 18, background: '#fff' }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#6B7280' }}>Sigue</span>
          <span style={{ fontSize: 15, fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sigueTexto}</span>
        </div>
      )}
      <div style={{ flex: 1 }} />
      <button type="button" onClick={antes ? onEmpezar : () => { if (!pausado) onPausa(); setHoja(true); }} className="kp-press"
        style={{ minHeight: 72, borderRadius: 26, border: 'none', background: antes ? LT.blue : '#fff', color: antes ? '#fff' : '#111318', boxShadow: antes ? 'none' : '0 1px 3px rgba(17,19,24,.08)', fontFamily: FONT, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', marginBottom: 'var(--zona-abajo)' }}>
        <span style={{ fontSize: 23, fontWeight: 800 }}>{antes ? '▶ Empezar' : '❚❚ Pausar'}</span>
        {antes && conReloj && <span style={{ fontSize: 12.5, fontWeight: 700, opacity: 0.85 }}>aquí o en tu reloj</span>}
      </button>
    </div>
  );
}
