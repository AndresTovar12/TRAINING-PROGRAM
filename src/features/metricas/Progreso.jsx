import { useMemo, useState } from 'react';
import { Dumbbell, Trophy } from 'lucide-react';
import { LT, KP, FONT, NUM_STYLE, UI } from '@/lib/theme';
import { desdeKilos, etiquetaUnidad } from '@/lib/unidades';
import { diaCorto, variacionTexto } from '@/lib/metricas/formato';
import { progresoPorEjercicio } from '@/lib/metricas/fuerza';
import { sumaDias, lunesDe } from '@/lib/metricas/forma';
import { GraficaDeLinea } from './Graficas';
import { marcasNumericas } from './graficasUtil';
import { EtiquetaDeFuente } from './PorSerie';
import { EstadoVacio, Insignia, Seccion, Tarjeta } from './Piezas';

/* PROGRESO: ¿está subiendo sus pesos? Una gráfica por ejercicio, un punto por semana (la mejor marca de esa semana), con su estado, el cambio del periodo y la
   mejor serie. Sale de lo que el atleta anotó en el entreno guiado (ver `progresoPorEjercicio` en `lib/metricas/fuerza.js`). Antes era la pestaña «Fuerza»: de ella se
   quedan los récords; los kilos por semana pasaron a «Semanas».
   Canvas «Entrenos y métricas · propuesta» (11 dic 2026). */

const PERIODOS = [{ id: 4, titulo: '4 semanas' }, { id: 13, titulo: '3 meses' }, { id: 26, titulo: '6 meses' }];
const MEDIDAS = [{ id: 'peso', titulo: 'Peso más alto' }, { id: 'e1rm', titulo: 'Máximo estimado' }];
const VISIBLES = 5;

const AYUDA = (
  <>
    Cada punto es la mejor marca de una semana. El <strong>estado</strong> compara las últimas 2 semanas con las 2 de hace un mes: <strong>Subiendo</strong> si subió 2 % o más,
    <strong> Bajó</strong> si bajó 2 % o más, y <strong>Igual</strong> en medio (con las semanas que lleva sin superar su mejor marca). El punto <span style={{ color: KP.amber, fontWeight: 800 }}>amarillo</span> es
    una semana en que superó todo lo anterior del periodo. «Peso más alto» es el peso de la serie más pesada, con las repeticiones que fueran. «Máximo estimado» es lo
    que levantaría de una sola repetición según su mejor serie (kilos × (1 + reps ÷ 30)): es una estimación, no una prueba de 1RM, y de 13 reps para arriba no se estima.
  </>
);

const pastilla = (activa) => ({
  minHeight: 36, padding: '0 13px', borderRadius: 999, cursor: 'pointer', fontFamily: FONT, fontSize: 13.5, fontWeight: 800, touchAction: 'manipulation',
  border: 'none', background: activa ? LT.blue : UI.relleno, color: activa ? '#fff' : LT.text,
});

function Estado({ e }) {
  if (e.estado === 'sube') return <Insignia tono="verde">Subiendo</Insignia>;
  if (e.estado === 'baja') return <Insignia tono="ambar">Bajó</Insignia>;
  if (e.estado === 'igual') return <Insignia tono="neutro">{e.semanasIgual >= 2 ? `Igual hace ${e.semanasIgual} semanas` : 'Igual'}</Insignia>;
  return <Insignia tono="neutro">Sin base para comparar</Insignia>;
}

function TarjetaDeEjercicio({ e, periodo, hoy, unidadPeso }) {
  const u = etiquetaUnidad(unidadPeso);
  const aUnidad = (kg) => (unidadPeso === 'lb' ? Math.round(desdeKilos(kg, 'lb')) : Math.round(kg * 10) / 10);
  const lunesHoy = lunesDe(hoy);
  const desde = sumaDias(lunesHoy, -7 * (periodo - 1));
  const indice = (lunes) => Math.round((Date.parse(`${lunes}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / (7 * 86400000));
  const puntos = e.puntos.map((p) => [indice(p.lunes), aUnidad(p.valor)]);
  const valores = puntos.map((p) => p[1]);
  const piso = Math.min(...valores);
  const techo = Math.max(...valores);
  const holgura = Math.max(2, (techo - piso) * 0.25);
  const min = Math.max(0, Math.floor(piso - holgura));
  const max = Math.ceil(techo + holgura);
  const paso = periodo <= 4 ? 1 : periodo <= 13 ? 4 : 8;
  const marcasX = [];
  for (let i = periodo - 1; i >= 0; i -= paso) marcasX.push({ v: i, etiqueta: diaCorto(sumaDias(desde, i * 7)) });
  const cambio = variacionTexto(e.cambio);
  const record = e.puntos.filter((p) => p.record).map((p) => indice(p.lunes));
  return (
    <Tarjeta relleno={14} style={{ borderRadius: 16 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0, flex: '1 1 160px' }}>
          <div style={{ fontSize: 15.5, fontWeight: 800, color: LT.text, overflowWrap: 'anywhere' }}>{e.nombre}</div>
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '4px 8px', marginTop: 3, fontSize: 13, fontWeight: 600, color: LT.text2, ...NUM_STYLE }}>
            <span>Mejor: {aUnidad(e.mejor.kg)} {u} × {e.mejor.reps} · {diaCorto(e.mejor.dia)}</span>
            <EtiquetaDeFuente fuente={e.mejor.fuente} />
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
          <Estado e={e} />
          {cambio && <span style={{ fontSize: 12.5, fontWeight: 700, color: LT.text2, ...NUM_STYLE }}>{cambio} en el periodo</span>}
        </div>
      </div>
      <div style={{ marginTop: 8 }}>
        <GraficaDeLinea
          series={[{ id: 'v', nombre: e.nombre, color: LT.blue, ancho: 2.4, puntos, marcas: true, destacados: record }]}
          x={{ min: 0, max: Math.max(1, periodo - 1), marcas: marcasX.reverse() }}
          y={{ min, max, marcas: marcasNumericas(min, max, 3).map((v) => ({ v, etiqueta: String(Math.round(v)) })) }}
          altura={140} margen={{ t: 10, r: 14, b: 24, l: 38 }}
          detalle={(x) => {
            const q = e.puntos.reduce((m, p) => (Math.abs(indice(p.lunes) - x) < Math.abs(indice(m.lunes) - x) ? p : m), e.puntos[0]);
            return { titulo: diaCorto(q.dia), filas: [{ color: q.record ? KP.amber : LT.blue, texto: `${aUnidad(q.kg)} ${u} × ${q.reps}${q.record ? ' · récord' : ''}` }, ...(Math.abs(q.valor - q.kg) > 0.05 ? [{ color: '#8A93A6', texto: `≈${aUnidad(q.valor)} ${u} estimados` }] : [])] };
          }}
          descripcion={`${e.nombre}: ${e.puntos.length} ${e.puntos.length === 1 ? 'semana con marca' : 'semanas con marca'} en el periodo`}
        />
      </div>
    </Tarjeta>
  );
}

/** `fuerza`: lo que devuelve `analisisDeFuerza` (trae los récords de 30 días). `guiadas`: las sesiones guiadas del atleta. */
export default function Progreso({ fuerza, guiadas, hoy, unidadPeso = 'kg' }) {
  const [periodo, setPeriodo] = useState(13);
  const [medir, setMedir] = useState('peso');
  const [todos, setTodos] = useState(false);
  const u = etiquetaUnidad(unidadPeso);
  const aUnidad = (kg) => (unidadPeso === 'lb' ? Math.round(desdeKilos(kg, 'lb')) : Math.round(kg));
  const ejercicios = useMemo(() => progresoPorEjercicio(guiadas, { hoy, semanas: periodo, medir }), [guiadas, hoy, periodo, medir]);

  if (!fuerza.hay) {
    return (
      <EstadoVacio
        icono={Dumbbell} titulo="Todavía no hay series con peso"
        texto="Cuando el atleta haga entrenos guiados con kilos desde la app, aquí verás cómo suben sus pesos ejercicio por ejercicio y sus récords."
      />
    );
  }
  const vistos = todos ? ejercicios : ejercicios.slice(0, VISIBLES);

  return (
    <div>
      <div role="group" aria-label="Periodo" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {PERIODOS.map((x) => <button key={x.id} type="button" aria-pressed={periodo === x.id} onClick={() => setPeriodo(x.id)} style={pastilla(periodo === x.id)}>{x.titulo}</button>)}
      </div>
      <div role="group" aria-label="Medir por" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
        <span style={{ fontSize: 13, fontWeight: 700, color: LT.text2, marginRight: 2 }}>Medir por</span>
        {MEDIDAS.map((x) => <button key={x.id} type="button" aria-pressed={medir === x.id} onClick={() => setMedir(x.id)} style={pastilla(medir === x.id)}>{x.titulo}</button>)}
      </div>

      {fuerza.records.length > 0 && (
        <Seccion titulo="Récords nuevos · últimos 30 días">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {fuerza.records.map((r) => (
              <Tarjeta key={r.nombre} relleno={14} style={{ borderRadius: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
                <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 13, background: KP.amberSoft, color: KP.amber, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Trophy size={20} /></span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 15.5, fontWeight: 800, color: LT.text, overflowWrap: 'anywhere' }}>{r.nombre}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: LT.text2, ...NUM_STYLE }}>
                    {diaCorto(r.dia)} · pasó de {aUnidad(r.previo)} a {aUnidad(r.e1rm)} {u} estimados
                  </div>
                </div>
              </Tarjeta>
            ))}
          </div>
        </Seccion>
      )}

      <Seccion titulo="Cómo van sus pesos" ayuda={AYUDA}>
        {ejercicios.length === 0 ? (
          <div style={{ fontSize: 14.5, fontWeight: 500, color: LT.text2, lineHeight: 1.45 }}>
            {medir === 'e1rm' ? 'En este periodo no hay series con peso de 12 repeticiones o menos para estimar un máximo.' : 'En este periodo no hay series con peso.'}
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {vistos.map((e) => <TarjetaDeEjercicio key={e.nombre} e={e} periodo={periodo} hoy={hoy} unidadPeso={unidadPeso} />)}
            {ejercicios.length > VISIBLES && (
              <button
                type="button" onClick={() => setTodos((t) => !t)} className="kp-press"
                style={{ minHeight: 44, borderRadius: UI.rBoton, border: 'none', background: UI.relleno, color: LT.text, fontFamily: FONT, fontSize: 15, fontWeight: 700, cursor: 'pointer', touchAction: 'manipulation' }}
              >
                {todos ? 'Ver menos' : `Ver los ${ejercicios.length} ejercicios`}
              </button>
            )}
          </div>
        )}
      </Seccion>
    </div>
  );
}
