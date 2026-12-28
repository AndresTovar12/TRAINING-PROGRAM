import { useCallback, useEffect, useRef, useState } from 'react';
import RecorridoGuiado from '@/components/RecorridoGuiado';
import { useAuth } from '@/contexts/AuthContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { appInactiva } from '@/lib/appInactiva';
import { hayPantallasEncima } from '@/lib/pantallasEncima';
import { claveDeVisto, pasosDe, saleSolo } from '@/lib/recorridos';
import { estaListo, hayAviso } from '@/lib/recorridosPieza';
import { EL_DEL_EDITOR, elPedido, hayAlgoCorriendo, hayRecorridoAbierto, ponRecorridoAbierto, tomaElPedido, usePedido } from '@/lib/recorridosEstado';
import { useAvisosVistos } from '@/lib/useAvisosVistos';

/* CUÁNDO SALE CADA RECORRIDO (27 dic 2026; qué recorridos hay y a quién le salen solos: `lib/recorridos.js`; docs/recorridos.md).

     const recorrido = useRecorridoDePantalla(['inicio-coach'], { activo: !cargando });
     … {recorrido.elemento}

   · `ids`: los que le tocan a esta pantalla AHORA, por prioridad. Sale solo el primero que toque; los demás que ya tocaban al abrirla esperan a la siguiente vez que se abra.
     Uno que aparece después (el primer set, una disciplina de cardio) sí puede salir en la misma visita.
   · `activo`: la pantalla está a la vista y ya cargó. Cada vez que pasa de no a sí es «abrirla».
   · `pedibles`: los que se pueden pedir a mano en esta pantalla aunque ahora no toquen (por defecto, los mismos `ids`). `prepara(id)`: dejar la pantalla lista antes (abrir un día).
   · `enVentana`: la pantalla es ella misma una ventana (un editor, el entreno). En una página, cualquier ventana abierta encima lo detiene.
   · `sinPrisa`: los que dependen de algo que puede tardar en verse (el primer set, un día de cardio). Los demás salen al abrir la pantalla o esperan a la siguiente vez: nunca
     aparecen de sorpresa a los minutos.
   · `comoEditor`: el que abre «Ver el recorrido» del editor que está a la vista (`pideElDelEditor`).
   · `conEntreno`: puede salir con un entreno en curso (solo «Tu primer entreno», que sale antes de que corra el tiempo).
   Sale cuando hay por lo menos 2 piezas a la vista y la pantalla lleva un momento quieta. Cerrarlo, donde sea, cuenta como visto. */

const PASO_MS = 350;
/** Si el primero de la lista no tiene sus piezas, a los tantos ms se prueba con el que sigue. */
const ESPERA_AL_PRIMERO = 2500;
/** Lo que se espera a que una pantalla recién abierta tenga sus piezas. */
const ESPERA_AL_ABRIR = 9000;
const NINGUNO = [];
/** Los que ya salieron en esta visita a la app: si guardar falla (sin señal), no se repite cada vez que se abre la pantalla. */
const salidos = new Set();

export function useRecorridoDePantalla(ids, { activo = true, contexto = {}, franja, prepara, pedibles = ids, sinPrisa = NINGUNO, comoEditor = null, enVentana = false, conEntreno = false } = {}) {
  const { user, profile } = useAuth();
  const { t, salud } = usePalabras();
  const { listo, visto, marcar } = useAvisosVistos();
  const pedido = usePedido();
  const [abierto, setAbierto] = useState(null); // { id, n }
  const [resuelto, setResuelto] = useState(false); // en esta visita ya no va a salir ninguno al abrir
  const esCoach = profile?.role === 'admin';
  const ctx = { salud, unidad: profile?.unidad_peso === 'lb' ? 'lb' : 'kg', esCoach, ...contexto };
  const quien = { creada: user?.created_at, esCoach, visto };
  const sale = (id) => listo && !salidos.has(`${user?.id}:${id}`) && saleSolo(id, quien);
  const tocan = activo ? ids.filter(sale) : [];
  const cualPidio = pedido?.id === EL_DEL_EDITOR ? comoEditor : pedido?.id;
  const pedidoAqui = activo && cualPidio && pedibles.includes(cualPidio) ? pedido : null;

  // Lo de cada pintada, a mano del temporizador.
  const vivo = useRef({});
  useEffect(() => { vivo.current = { tocan, ctx, t, prepara, sinPrisa }; });
  const visita = useRef({ desde: 0, salio: false, esperan: new Set(), firma: '' });
  useEffect(() => {
    if (!activo) return undefined;
    visita.current = { desde: Date.now(), salio: false, esperan: new Set(), firma: '' };
    return () => { setAbierto(null); setResuelto(false); };
  }, [activo]);

  const empieza = useCallback((id) => {
    const v = visita.current;
    // Los que también tocaban al abrir esperan a la siguiente vez.
    if (!v.salio) vivo.current.tocan.filter((x) => x !== id).forEach((x) => v.esperan.add(x));
    v.salio = true;
    if (user?.id) salidos.add(`${user.id}:${id}`);
    ponRecorridoAbierto(id);
    setAbierto((a) => ({ id, n: (a?.n ?? 0) + 1 }));
  }, [user?.id]);

  // Mientras le toque alguno (o lo hayan pedido), se revisa si la pantalla ya está quieta y con sus piezas.
  const buscando = activo && !abierto && (!!pedidoAqui || (!pedido && tocan.length > 0));
  const idPedido = pedidoAqui ? cualPidio : null;
  const vezPedido = pedidoAqui?.vez ?? 0;
  useEffect(() => {
    if (!buscando) return undefined;
    const v = visita.current;
    v.firma = '';
    let vueltas = 0;
    if (idPedido) vivo.current.prepara?.(idPedido);
    const revisa = () => {
      vueltas += 1;
      const { tocan: ahora, ctx: c, t: tr } = vivo.current;
      const candidatos = idPedido ? [idPedido] : ahora.filter((id) => !v.esperan.has(id));
      const estorba = hayRecorridoAbierto() || hayAviso() || appInactiva() || document.hidden || (!enVentana && hayPantallasEncima()) || (!idPedido && !!elPedido()) || (!conEntreno && !idPedido && hayAlgoCorriendo());
      if (estorba) { v.firma = ''; return; }
      const tope = Date.now() - v.desde > ESPERA_AL_PRIMERO ? candidatos.length : 1;
      for (const id of candidatos.slice(0, tope)) {
        const pasos = pasosDe(id, c, tr);
        const firma = estaListo(pasos);
        if (!firma) continue;
        if (v.firma !== `${id}|${firma}`) { v.firma = `${id}|${firma}`; return; } // todavía se está acomodando
        if (idPedido) tomaElPedido();
        empieza(id);
        return;
      }
      if (vueltas * PASO_MS > ESPERA_AL_ABRIR && !idPedido) {
        setResuelto(true);
        ahora.filter((id) => !vivo.current.sinPrisa.includes(id)).forEach((id) => v.esperan.add(id));
      }
    };
    const reloj = setInterval(revisa, PASO_MS);
    return () => clearInterval(reloj);
  }, [buscando, idPedido, vezPedido, enVentana, conEntreno, empieza]);

  // El que quede abierto al irse la pantalla no deja el aviso puesto.
  const hayAbierto = !!abierto;
  useEffect(() => (hayAbierto ? () => ponRecorridoAbierto(null) : undefined), [hayAbierto]);

  const cierra = (completo) => {
    const id = abierto?.id;
    setAbierto(null);
    if (completo && id) marcar(claveDeVisto(id, { esCoach }));
  };
  const elemento = abierto ? (
    <RecorridoGuiado key={`${abierto.id}-${abierto.n}`} pasos={pasosDe(abierto.id, ctx, t)} franja={franja} alCerrar={cierra} />
  ) : null;
  /** `abierto`: cuál se ve. `esperando`: le va a salir uno solo (lo usa el cronómetro del entreno para no arrancar antes). */
  return { elemento, abierto: abierto?.id ?? null, esperando: !resuelto && !abierto && (tocan.length > 0 || !!pedidoAqui) };
}
