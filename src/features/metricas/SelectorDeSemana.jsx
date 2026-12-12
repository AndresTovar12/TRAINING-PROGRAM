import { useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { FONT, KP, NUM_STYLE, UI } from '@/lib/theme';
import { lunesDe, sumaDias } from '@/lib/metricas/forma';
import { otroMes, semanasDelMes } from '@/lib/semanasDelPlan';

/* EL SELECTOR DE SEMANA de la pestaña Entrenos (canvas «Ficha», 12 dic 2026): flechas a los lados, las fechas al centro y un calendario donde se elige una SEMANA (la fila
   entera), con un punto por día de cómo le fue y la fase del plan a la derecha. */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const partes = (dia) => dia.split('-').map(Number);

/** «7 – 13 dic» o «30 nov – 6 dic». */
function fechasDeSemana(lunes) {
  const [, ma, da] = partes(lunes);
  const [, mb, db] = partes(sumaDias(lunes, 6));
  return ma === mb ? `${da} – ${db} ${MESES[ma - 1]}` : `${da} ${MESES[ma - 1]} – ${db} ${MESES[mb - 1]}`;
}

function Redondo({ icono: Icono, etiqueta, onClick, apagado = false, activo = false, ...resto }) {
  return (
    <button
      type="button" onClick={onClick} disabled={apagado} aria-label={etiqueta} className="kp-press" {...resto}
      style={{
        width: 40, height: 40, borderRadius: 20, border: 'none', flexShrink: 0, display: 'grid', placeItems: 'center', cursor: apagado ? 'default' : 'pointer', touchAction: 'manipulation',
        background: activo ? KP.blue : apagado ? 'transparent' : UI.fondo, color: activo ? '#fff' : apagado ? '#D5D9E2' : KP.ink, transition: 'background-color 140ms ease-out, color 140ms ease-out',
      }}
    >
      <Icono size={19} strokeWidth={2.2} />
    </button>
  );
}

const PUNTO = { hecha: KP.mint, saltada: KP.amber, hoy: '#C2C7D0', viene: '#C2C7D0', pausa: '#C2C7D0' };
const PUNTO_SOBRE_AZUL = { hecha: '#7CF0C5', saltada: '#FFC58A', hoy: 'rgba(255,255,255,0.5)', viene: 'rgba(255,255,255,0.5)', pausa: 'rgba(255,255,255,0.5)' };
const REJILLA = { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr)) 64px' };

function Calendario({ lunes, hoy, primera, semanaDe, fueraDe, textos, alElegir }) {
  const mesDeHoy = hoy.slice(0, 7);
  // El mes donde cae la mitad de la semana elegida (jueves): es el que más se ve de ella.
  const [mes, setMes] = useState(() => { const m = sumaDias(lunes, 3).slice(0, 7); return m > mesDeHoy ? mesDeHoy : m; });
  const [anio, nMes] = partes(mes);
  const punto = (color) => <span style={{ width: 5, height: 5, borderRadius: 3, background: color }} />;
  return (
    <div className="animate-fade-in" style={{ marginTop: 8, padding: '12px 4px 6px', borderTop: `1px solid ${KP.line}`, display: 'flex', justifyContent: 'center' }}>
      <style>{'.tl-semana,.tl-semana-no{background:transparent}@media (hover:hover) and (pointer:fine){.tl-semana:hover{background:#F4F6FB}}'}</style>
      <div style={{ width: '100%', maxWidth: 520 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <Redondo icono={ChevronLeft} etiqueta="Mes anterior" onClick={() => setMes((m) => otroMes(m, -1))} apagado={`${mes}-01` <= primera} />
          <span aria-live="polite" style={{ fontSize: 15.5, fontWeight: 800 }}>{MESES_LARGOS[nMes - 1]} {anio}</span>
          <Redondo icono={ChevronRight} etiqueta="Mes siguiente" onClick={() => setMes((m) => otroMes(m, 1))} apagado={mes >= mesDeHoy} />
        </div>
        <div aria-hidden="true" style={{ ...REJILLA, fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', color: KP.ink3, padding: '0 6px 4px' }}>
          {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => <span key={d} style={{ textAlign: 'center' }}>{d}</span>)}<span />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {semanasDelMes(mes).map((l) => {
            const s = semanaDe(l);
            const elegida = l === lunes;
            const sePuede = l <= hoy && l >= primera;
            return (
              <button
                key={l} type="button" className={sePuede && !elegida ? 'tl-semana' : elegida ? undefined : 'tl-semana-no'} onClick={() => alElegir(l)} disabled={!sePuede} aria-pressed={elegida}
                aria-label={`Semana del ${fechasDeSemana(l)}${s?.etiquetaLarga ? `, ${s.etiquetaLarga}` : ''}${l > hoy ? ', por venir' : ''}`}
                style={{ ...REJILLA, alignItems: 'center', width: '100%', minHeight: 46, padding: '4px 6px', border: 'none', borderRadius: 12, boxSizing: 'border-box', ...(elegida ? { background: KP.blue } : null), color: elegida ? '#fff' : KP.ink, fontFamily: FONT, cursor: sePuede ? 'pointer' : 'default', touchAction: 'manipulation', transition: 'background-color 140ms ease-out' }}
              >
                {Array.from({ length: 7 }, (_, i) => {
                  const dia = sumaDias(l, i);
                  const enMes = dia.slice(0, 7) === mes;
                  const estado = sePuede ? s?.dias[i].estado : null;
                  const color = elegida ? (enMes ? '#fff' : 'rgba(255,255,255,0.6)') : dia === hoy ? KP.blue : !sePuede ? (enMes ? KP.ink3 : '#D5D9E2') : enMes ? KP.ink : KP.ink3;
                  return (
                    <span key={dia} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}>
                      <span style={{ fontSize: 14, fontWeight: dia === hoy ? 800 : 600, color, ...NUM_STYLE }}>{Number(dia.slice(8))}</span>
                      <span style={{ display: 'flex', gap: 2, height: 5 }}>
                        {PUNTO[estado] && punto((elegida ? PUNTO_SOBRE_AZUL : PUNTO)[estado])}
                        {sePuede && fueraDe(dia) > 0 && punto(elegida ? '#D9CCFF' : KP.violet)}
                      </span>
                    </span>
                  );
                })}
                <span style={{ fontSize: 11.5, fontWeight: 800, textAlign: 'right', lineHeight: 1.15, color: elegida ? '#fff' : s?.estado === 'plan' || s?.estado === 'pausa' ? '#4B5160' : KP.ink3 }}>{s?.etiqueta}</span>
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', justifyContent: 'center', marginTop: 10, fontSize: 12, color: KP.ink2 }}>
          {[[KP.mint, 'Hecha'], [KP.amber, textos.salto], ['#C2C7D0', 'Por hacer'], [KP.violet, textos.fuera]].map(([c, t]) => (
            <span key={t} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: 3, background: c }} />{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** `lunes`: la semana que se ve. `primera`: el lunes más viejo que se puede ver. `semanaDe(lunes)`: la del plan (`calendarioDelPlan`) o `null`. `fueraDe(dia)`: cuántos entrenos fuera del plan. */
export default function SelectorDeSemana({ lunes, hoy, primera, semanaDe, fueraDe, textos, alElegir }) {
  const [abierto, setAbierto] = useState(false);
  const actual = lunesDe(hoy);
  const ve = (l) => { setAbierto(false); alElegir(l); };
  return (
    <div style={{ background: UI.tarjeta, borderRadius: 16, boxShadow: UI.sombraGrupo, padding: 8, fontFamily: FONT, color: KP.ink }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 'clamp(4px, 2vw, 10px)' }}>
        <Redondo icono={ChevronLeft} etiqueta="Semana anterior" onClick={() => ve(sumaDias(lunes, -7))} apagado={lunes <= primera} />
        <div style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'clamp(6px, 2vw, 10px)' }}>
          <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '2px 8px' }}>
            <span aria-live="polite" style={{ fontSize: 17, fontWeight: 800, letterSpacing: -0.2, whiteSpace: 'nowrap', ...NUM_STYLE }}>{fechasDeSemana(lunes)}</span>
            {lunes === actual && <span style={{ fontSize: 12, fontWeight: 800, color: KP.blueDk, background: KP.blueSoft, borderRadius: 8, padding: '3px 8px', whiteSpace: 'nowrap' }}>Esta semana</span>}
          </span>
          <Redondo icono={CalendarDays} etiqueta="Elegir semana en el calendario" onClick={() => setAbierto((x) => !x)} activo={abierto} aria-expanded={abierto} />
        </div>
        <Redondo icono={ChevronRight} etiqueta="Semana siguiente" onClick={() => ve(sumaDias(lunes, 7))} apagado={lunes >= actual} />
      </div>
      {abierto && <Calendario lunes={lunes} hoy={hoy} primera={primera} semanaDe={semanaDe} fueraDe={fueraDe} textos={textos} alElegir={ve} />}
    </div>
  );
}
