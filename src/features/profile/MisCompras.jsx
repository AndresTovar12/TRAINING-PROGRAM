import { useCallback, useEffect, useState } from 'react';
import { Loader2, ShoppingBag } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { avanceDelPlan, diaLargo, hoyLocal } from '@/lib/entradaAlPlan';
import { useConCobros } from '@/lib/etapa';
import { usePlanOpcional } from '@/contexts/PlanContext';
import FotoDePlan from '@/components/FotoDePlan';
import { Avatar, Boton, Fila, Grupo, TarjetaHeroe, BotonEnAzul } from '@/components/ui';
import { Aviso } from '@/features/profile/piezas';
import HojaDePlan from '@/features/profile/HojaDePlan';
import { faltaElegir } from '@/features/tienda/CuandoEmpiezas';
import PagosDelAtleta from '@/features/profile/PagosDelAtleta';
import { FONT, KP } from '@/lib/theme';

/* «MIS PLANES» del atleta: Ahora · Tus planes · Con tu coach.

   VERSIÓN 1, TODO GRATIS (21 dic 2026, tablero «Mis planes»): un solo grupo, «Tus planes», con los que empezó desde la vitrina de un coach. No se habla de dinero.
   Cuando a este atleta le tocan los cobros (`useConCobros`, solo en la web), los que pagó salen aparte en `PagosDelAtleta`: «Tuyos para siempre», «Mientras pagues» y «Pagos».

   «Guardar» (13 dic 2026) quita un plan de Home, Entrenar, el reloj y «Tu programa», sin borrar nada (`guarda_compra`). Aquí sigue, dice «Guardado» y se regresa con «Volver a
   empezar» o, donde iba, con «Poner en mi semana». */

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const diaMes = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MESES_CORTOS[d.getMonth()]}`; };
const VIVAS = ['activa', 'gracia'];
const loPago = (c) => Number(c.precio) > 0;

export default function MisCompras({ onContinuar }) {
  const { programas = [], reintentaCompras } = usePlanOpcional() ?? {};
  const conCobros = useConCobros();
  const hoy = hoyLocal();
  const [lista, setLista] = useState(undefined);
  const [error, setError] = useState('');
  const [abierta, setAbierta] = useState(null);

  const lee = useCallback(async () => {
    try {
      const { data, error: e } = await supabase.rpc('mis_planes_comprados');
      if (e) throw e;
      setLista(data ?? []); setError('');
    } catch (e) { setError(e.message || 'No se pudieron leer tus planes.'); setLista([]); }
  }, []);
  useEffect(() => { lee(); }, [lee]);
  // Algo cambió: esta lista y, enseguida, Home y Entrenar (sin cerrar la app).
  const alCambiar = useCallback(async () => (await Promise.all([lee(), reintentaCompras?.()]))[1], [lee, reintentaCompras]);

  if (lista === undefined) return <div style={{ display: 'grid', placeItems: 'center', padding: 30 }}><Loader2 size={22} className="spin" color={KP.ink2} /></div>;
  const conAvance = lista.map((c) => ({ ...c, avance: avanceDelPlan({ inicio: c.inicio, total: c.total, semanaEntrada: c.semana_entrada, tipo: c.tipo, kind: c.kind }, hoy) }));
  const vivos = conAvance.filter((c) => VIVAS.includes(c.estado));
  const suyos = conCobros ? vivos.filter((c) => !loPago(c)) : vivos;
  const pagados = conCobros ? conAvance.filter(loPago) : [];
  const aLaVista = vivos.filter((c) => !c.guardada_en);
  const ahora = aLaVista.find((c) => c.avance.estado === 'en_curso' && c.tipo !== 'membresia') ?? aLaVista.find((c) => c.avance.estado === 'en_curso');
  const delCoach = programas.filter((p) => !p.comprado);
  const otroEnCurso = (c) => (ahora && ahora.compra_id !== c.compra_id ? ahora.titulo : null);
  const comoVa = (c) => (c.guardada_en ? 'Guardado' : faltaElegir(c) ? 'Elige cuándo empiezas' : c.avance.estado === 'terminado' ? `Terminado el ${diaMes(c.avance.fin)}` : c.avance.estado === 'por_empezar' ? `Empieza el ${diaLargo(c.avance.empieza ?? hoy)}`
    : c.avance.total > 1 ? `En curso · semana ${c.avance.semana} de ${c.avance.total}` : 'En curso');
  const alEmpezarDeNuevo = (c) => setAbierta({ ...c, empezar: true });

  return (
    <>
      {error && <Aviso tono="malo" role="alert">{error}</Aviso>}
      {!lista.length && !delCoach.length && !error && (
        <Grupo>
          <div style={{ textAlign: 'center', padding: '30px 18px', fontFamily: FONT }}>
            <ShoppingBag size={28} color={KP.ink3} />
            <div style={{ fontSize: 17, fontWeight: 800, color: KP.ink, marginTop: 10 }}>Todavía no tienes planes</div>
          </div>
        </Grupo>
      )}
      {ahora && (
        <Grupo titulo="Ahora" estilo={{ background: 'none' }}>
          <TarjetaHeroe
            etiqueta={`de ${ahora.coach?.nombre ?? 'tu coach'}`} titulo={ahora.titulo}
            detalle={ahora.avance.total > 1 ? `Semana ${ahora.avance.semana} de ${ahora.avance.total}${ahora.avance.fin ? ` · termina el ${diaMes(ahora.avance.fin)}` : ''}` : undefined}
            progreso={ahora.avance.total > 1 ? ahora.avance.semana / ahora.avance.total : undefined}
            accion={onContinuar ? <BotonEnAzul onClick={onContinuar}>Continuar</BotonEnAzul> : undefined}
          />
        </Grupo>
      )}
      {suyos.length > 0 && (
        <Grupo titulo="Tus planes">
          {suyos.map((c) => (
            <Fila key={c.compra_id} izquierda={<FotoDePlan src={c.foto} />} texto={c.titulo} detalle={`de ${c.coach?.nombre ?? 'tu coach'} · ${comoVa(c)}`}
              derecha={c.avance.estado === 'terminado' ? <Boton tipo="texto" chico onClick={(e) => { e.stopPropagation(); alEmpezarDeNuevo(c); }}>Volver a empezar</Boton> : undefined}
              onClick={() => setAbierta(c)} />
          ))}
        </Grupo>
      )}
      {conCobros && <PagosDelAtleta planes={pagados} comoVa={comoVa} alAbrir={setAbierta} alEmpezarDeNuevo={alEmpezarDeNuevo} alLeer={lee} />}
      {delCoach.length > 0 && (
        <Grupo titulo="Con tu coach" pie="Tu coach lo ajusta cuando hace falta.">
          {delCoach.map((p) => (
            <Fila key={p.id} izquierda={<Avatar nombre={p.profesional?.full_name || p.title} foto={p.profesional?.avatar_url} tamano={52} />} texto={p.title || 'Tu plan'}
              detalle={p.profesional?.full_name ? `${p.profesional.full_name} te lo arma` : undefined} onClick={onContinuar} />
          ))}
        </Grupo>
      )}
      {abierta && (
        <HojaDePlan
          key={abierta.compra_id + (abierta.empezar ? 'e' : '')} c={abierta} pagado={conCobros && loPago(abierta)} otroEnCurso={otroEnCurso(abierta)}
          onCerrar={() => setAbierta(null)} onCambio={alCambiar}
        />
      )}
    </>
  );
}
