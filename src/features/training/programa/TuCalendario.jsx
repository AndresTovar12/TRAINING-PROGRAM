import { useCallback, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Segmentado } from '@/components/ui';
import HojaFlotante from '@/components/HojaFlotante';
import { useAppState } from '@/contexts/AppStateContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { useCambiarDeDia } from '@/features/training/CambiarDeDia';
import { DeQuien, DiaDeLaSemana, RenglonCerrado, RenglonDeSesion, RenglonQueSeFue } from '@/features/training/programa/RenglonDeSesion';
import { aFecha, diaConMes, fechaCorta, fechasDeSemana } from '@/lib/cambiosDeDia';
import { diasEntre, lunesDe, sumaDias } from '@/lib/metricas/forma';
import { duenoDelPrograma, limitesDelCalendario, nombreCorto, rolDelPrograma, semanaUnificada } from '@/lib/programas';
import { otroMes, semanasDelMes } from '@/lib/semanasDelPlan';
import { claveDeDia } from '@/lib/training-utils';
import { mandaSesiones } from '@/lib/tuPrograma';
import { FONT, KP, LT, NUM_STYLE, UI } from '@/lib/theme';

/* «TU CALENDARIO» (14 dic 2026, tableros 3.1 y 3.2): todos los entrenos de todos los programas, por semana o por mes, del primer inicio al último final. Tocar uno abre la hoja
   «Cambiar de día», con «Abrir entreno». Es el único lugar que enseña, tenue y en su día de antes, lo que el atleta pasó a otro día (segunda vuelta). Quien no puede cambiar nada (su coach mirando la app) va directo al entreno. */

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const LARGOS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const cuando = (n) => ({ 0: 'Esta semana', 1: 'La próxima semana', '-1': 'La semana pasada' }[n] ?? (n > 0 ? `En ${n} semanas` : `Hace ${-n} semanas`));

function Flecha({ icono: Icono, etiqueta, onClick, apagada, redonda = false }) {
  return (
    <button
      type="button" onClick={onClick} disabled={apagada} aria-label={etiqueta} className={apagada ? undefined : 'kp-press'}
      style={{
        width: redonda ? 40 : 44, height: redonda ? 40 : 44, borderRadius: redonda ? 20 : 14, border: 'none', flexShrink: 0, display: 'grid', placeItems: 'center',
        background: redonda && !apagada ? UI.fondo : 'transparent', color: apagada ? '#D5D9E2' : KP.ink, cursor: apagada ? 'default' : 'pointer', touchAction: 'manipulation',
      }}
    >
      <Icono size={19} strokeWidth={2.2} aria-hidden="true" />
    </button>
  );
}

export default function TuCalendario({ programas, hoy, alCerrar, atras, alIr }) {
  const { store } = useAppState();
  const { coach } = usePalabras();
  const cambiarDeDia = useCambiarDeDia();
  const hoyTexto = claveDeDia(hoy);
  const actual = lunesDe(hoyTexto);
  const { desde, hasta } = useMemo(() => limitesDelCalendario(programas, store, hoy), [programas, store, hoy]);
  const [vista, setVista] = useState('semana');
  const [lunes, setLunes] = useState(actual);
  const [mes, setMes] = useState(hoyTexto.slice(0, 7));
  const [elegido, setElegido] = useState(hoyTexto);
  const semanaDe = useCallback((l) => {
    const s = semanaUnificada(programas, store, { hoy: aFecha(l), calendario: true });
    return { dias: s.map((d) => ({ ...d, fuentes: d.fuentes.filter((f) => !f.descanso) })), cerrados: s.cerrados };
  }, [programas, store]);
  const laSemana = useMemo(() => semanaDe(vista === 'semana' ? lunes : lunesDe(elegido)), [semanaDe, vista, lunes, elegido]);
  const delMes = useMemo(() => (vista === 'mes' ? semanasDelMes(mes).flatMap((l) => semanaDe(l).dias) : []), [semanaDe, vista, mes]);

  const conAutor = programas.filter((p) => mandaSesiones(p)).length > 1;
  const enHoy = vista === 'semana' ? lunes === actual : mes === hoyTexto.slice(0, 7) && elegido === hoyTexto;
  const aHoy = () => { setLunes(actual); setMes(hoyTexto.slice(0, 7)); setElegido(hoyTexto); };
  // Al cambiar de vista se sigue mirando lo mismo: la semana abre en su mes (por su jueves, el que más se ve) y el día elegido, en su semana.
  const cambiaVista = (v) => {
    if (v === vista) return;
    if (v === 'mes') { setMes(sumaDias(lunes, 3).slice(0, 7)); setElegido(lunes === actual ? hoyTexto : lunes); } else {
      const l = lunesDe(elegido);
      setLunes(l < desde ? desde : l > hasta ? hasta : l);
    }
    setVista(v);
  };
  const toca = (f, dia) => (cambiarDeDia ? cambiarDeDia.abre({ programa: f.programa, id: f.id, conAbrir: true }) : alIr(f.programa, dia, f));
  const renglon = (f, dia) => (
    <RenglonDeSesion
      key={`${f.programa.id}-${f.id}`} fuente={f} fecha={dia} pasada={dia < hoyTexto} onClick={() => toca(f, dia)}
      autor={conAutor ? <DeQuien nombre={nombreCorto(duenoDelPrograma(f.programa, coach)?.full_name) || rolDelPrograma(f.programa)} color={f.programa.color ?? LT.blue} /> : null}
    />
  );
  const seFue = (x) => <RenglonQueSeFue key={`${x.programa.id}-${x.id}`} day={x.day} a={x.a} onClick={cambiarDeDia ? () => cambiarDeDia.abre({ programa: x.programa, id: x.id, conAbrir: true }) : undefined} />;
  const cerrado = (c, primero) => <RenglonCerrado key={c.programa.id} titulo={c.programa.title} texto={`Se abre el ${fechaCorta(c.abre)}`} primero={primero} />;
  const caja = { background: UI.tarjeta, borderRadius: UI.rGrupo, boxShadow: UI.sombraGrupo, overflow: 'hidden' };

  let cuerpo;
  if (vista === 'semana') {
    const { dias, cerrados } = laSemana;
    const conSesion = dias.filter((d) => d.fuentes.length || d.seFueron.length);
    cuerpo = (
      <>
        <div style={{ ...caja, display: 'flex', alignItems: 'center', padding: 4 }}>
          <Flecha icono={ChevronLeft} etiqueta="Semana anterior" onClick={() => setLunes(sumaDias(lunes, -7))} apagada={lunes <= desde} />
          <div aria-live="polite" style={{ flex: 1, textAlign: 'center' }}>
            <div style={{ fontSize: 16, fontWeight: 700, ...NUM_STYLE }}>{fechasDeSemana(lunes)}</div>
            <div style={{ fontSize: 13, fontWeight: lunes === actual ? 700 : 500, marginTop: 1, color: lunes === actual ? KP.blue : LT.text2 }}>{cuando(diasEntre(actual, lunes) / 7)}</div>
          </div>
          <Flecha icono={ChevronRight} etiqueta="Semana siguiente" onClick={() => setLunes(sumaDias(lunes, 7))} apagada={lunes >= hasta} />
        </div>
        <div key={lunes} className="animate-fade-in" style={{ ...caja, padding: '4px 16px' }}>
          {conSesion.map((d, i) => <DiaDeLaSemana key={d.clave} clave={d.clave} numero={d.numero} esHoy={d.fecha === hoyTexto} primero={i === 0}>{d.fuentes.map((f) => renglon(f, d.fecha))}{d.seFueron.map(seFue)}</DiaDeLaSemana>)}
          {cerrados.map((c, i) => cerrado(c, !conSesion.length && i === 0))}
          {!conSesion.length && !cerrados.length && <p style={{ margin: 0, padding: '14px 0', fontSize: 15, fontWeight: 500, color: LT.text2 }}>Sin sesiones esta semana</p>}
        </div>
      </>
    );
  } else {
    const [anio, nMes] = mes.split('-').map(Number);
    const delDia = laSemana.dias.find((d) => d.fecha === elegido)?.fuentes ?? [];
    const seFueronDelDia = laSemana.dias.find((d) => d.fecha === elegido)?.seFueron ?? [];
    const k = diasEntre(lunesDe(elegido), elegido);
    const titulo = `${LARGOS[k]} ${Number(elegido.slice(8))} de ${MESES[Number(elegido.slice(5, 7)) - 1].toLowerCase()}`;
    cuerpo = (
      <>
        <div style={{ ...caja, padding: '10px 8px 8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <Flecha redonda icono={ChevronLeft} etiqueta="Mes anterior" onClick={() => setMes(otroMes(mes, -1))} apagada={mes <= desde.slice(0, 7)} />
            <span aria-live="polite" style={{ fontSize: 16, fontWeight: 800 }}>{MESES[nMes - 1]} {anio}</span>
            <Flecha redonda icono={ChevronRight} etiqueta="Mes siguiente" onClick={() => setMes(otroMes(mes, 1))} apagada={mes >= sumaDias(hasta, 6).slice(0, 7)} />
          </div>
          <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', paddingBottom: 4, fontSize: 11.5, fontWeight: 800, letterSpacing: '0.04em', color: KP.ink3, textAlign: 'center' }}>
            {['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'].map((d) => <span key={d}>{d}</span>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', rowGap: 2 }}>
            {delMes.map((d) => {
              const puesto = d.fecha === elegido;
              const esHoy = d.fecha === hoyTexto;
              const pasado = d.fecha < hoyTexto;
              const color = puesto ? '#fff' : esHoy ? KP.blue : d.fecha.slice(0, 7) === mes ? KP.ink : '#C2C7D0';
              const punto = (f) => (puesto ? (f.hecha ? '#7CF0C5' : pasado ? '#FFC58A' : 'rgba(255,255,255,0.6)') : f.hecha ? KP.mint : pasado ? KP.amber : '#C2C7D0');
              return (
                <button
                  key={d.fecha} type="button" aria-pressed={puesto} onClick={() => setElegido(d.fecha)}
                  aria-label={`${diaConMes(d.fecha)}${esHoy ? ', hoy' : ''}: ${d.fuentes.length ? `${d.fuentes.length} ${d.fuentes.length === 1 ? 'entreno' : 'entrenos'}` : 'sin entrenos'}`}
                  style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 46, padding: '4px 0', border: 'none', borderRadius: 12, fontFamily: FONT,
                    background: puesto ? KP.blue : 'transparent', cursor: 'pointer', touchAction: 'manipulation',
                  }}
                >
                  <span style={{ fontSize: 14.5, fontWeight: esHoy ? 800 : 600, color, ...NUM_STYLE }}>{d.numero}</span>
                  <span aria-hidden="true" style={{ display: 'flex', gap: 2, height: 5 }}>
                    {d.fuentes.slice(0, 3).map((f) => <i key={`${f.programa.id}-${f.id}`} style={{ width: 5, height: 5, borderRadius: 3, background: punto(f) }} />)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div>
          <h3 aria-live="polite" style={{ margin: '6px 4px 8px', fontSize: 16, fontWeight: 700, color: KP.ink }}>{elegido === hoyTexto ? `Hoy, ${titulo}` : titulo.charAt(0).toUpperCase() + titulo.slice(1)}</h3>
          <div style={{ ...caja, padding: '0 16px' }}>
            {delDia.map((f, i) => <div key={`${f.programa.id}-${f.id}`} style={{ padding: '7px 0', boxShadow: i ? 'inset 0 1px 0 #F0F1F4' : 'none' }}>{renglon(f, elegido)}</div>)}
            {seFueronDelDia.map((x, i) => <div key={`${x.programa.id}-${x.id}`} style={{ padding: '7px 0', boxShadow: i || delDia.length ? 'inset 0 1px 0 #F0F1F4' : 'none' }}>{seFue(x)}</div>)}
            {laSemana.cerrados.map((c, i) => cerrado(c, !delDia.length && !seFueronDelDia.length && i === 0))}
            {!delDia.length && !seFueronDelDia.length && !laSemana.cerrados.length && <p style={{ margin: 0, padding: '15px 0', fontSize: 15, fontWeight: 500, color: LT.text2 }}>Sin sesiones este día</p>}
          </div>
        </div>
      </>
    );
  }

  return (
    <HojaFlotante
      titulo="Tu calendario" onCerrar={alCerrar} atras={atras}
      accion={!enHoy && (
        <button
          type="button" onClick={aHoy} className="kp-press"
          style={{ height: 42, padding: '0 16px', borderRadius: 13, border: 'none', background: UI.relleno, color: KP.ink, flexShrink: 0, fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: 'pointer', touchAction: 'manipulation' }}
        >
          Hoy
        </button>
      )}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT, color: KP.ink }}>
        <Segmentado etiqueta="Vista" valor={vista} onCambio={cambiaVista} opciones={[{ valor: 'semana', texto: 'Semana' }, { valor: 'mes', texto: 'Mes' }]} />
        {cuerpo}
      </div>
    </HojaFlotante>
  );
}
