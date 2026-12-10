import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FONT } from '@/lib/theme';
import { useStorageOpcional } from '@/contexts/AppStateContext';
import { useBarraDeEstadoClara } from '@/lib/barraDeEstado';
import { guardaTipoDeMapa, leeTipoDeMapa } from '@/lib/mapaNativo';
import {
  abreCarreraNativa, altoDeBarraNativa, cierraCarreraNativa, escuchaCarreraNativa, guardaLaBandeja, muestraCarreraNativa, ocultaCarreraNativa,
} from '@/lib/carreraNativa';
import { actividadDeDeporte, desplazamientoDe } from '@/lib/actividades';
import { familiaDelDeporte } from '@/lib/entrenoLibre';
import PantallaCompleta from '@/components/PantallaCompleta';
import { useBarraDeLaApp } from './barraDeLaApp';
import { C } from './carrera';
import { LLAVE_PAUSA_AUTOMATICA, guardaEntradaNativa } from './useEntrenoLibre';

/* LA CARRERA CON MAPA, PANTALLA NATIVA (Entrega 2, 10 dic 2026). En la app de iPhone la pantalla de carrera es de Swift (`ios/App/App/VistasDeCarrera.swift`,
   la misma forma que `PantallaDeCarrera.jsx`) y la carrera vive en el iPhone (`CarreraEnVivo.swift`). Este componente solo la abre, la cierra y le contesta:
     · Antes de salir: abre la pantalla nativa con la actividad y deja aquí, abajo, la barra de la app (la pantalla nativa termina arriba de ella y le decimos
       cuánto mide). Tocar otra sección cierra la carrera, como siempre.
     · Corriendo: la vuelve a enseñar. «Minimizar» (allá) la esconde y aquí se cierra la hoja: la carrera sigue y Home enseña «Entreno en curso».
     · Lo que se toca allá llega como aviso: cambiar de actividad (la lista de la página va encima; la nativa se esconde mientras), empezar sin GPS (el cronómetro
       de la página), los ajustes (se guardan aquí), descartar y TERMINAR: la carrera terminada se guarda como siempre (`guardaEntrenoLibre`, desde la bandeja
       del iPhone) y sigue la celebración.
   Si la pantalla nativa no abre, `alFallar`: la página usa la suya. */

export default function PantallaDeCarreraNativa({
  userId, pendiente = null, actividad = null, tapado = false, avisoAlIniciar = null, alEmpezar, alMinimizar, alCambiarDeporte, alGuardado, alFallar,
}) {
  useBarraDeEstadoClara(true);
  const barra = useBarraDeLaApp();
  const [pausaAutomatica, setPausaAutomatica] = useStorageOpcional(LLAVE_PAUSA_AUTOMATICA, true);
  const antes = !!pendiente;
  const act = actividad ?? (pendiente ? actividadDeDeporte(pendiente) : null);
  const vivos = useRef({});
  useEffect(() => { vivos.current = { alMinimizar, alCambiarDeporte, alEmpezar, alGuardado, alFallar, setPausaAutomatica, tapado }; });

  /* La barra de la app (antes de salir): la pantalla nativa termina en su orilla de ARRIBA (sin franja negra; revisión de la Entrega 2, punto C) y el ● que
     sobresale se le manda aparte: allá queda un hueco redondo con su aro, que se ve y se toca. */
  const raiz = useRef(null);
  const medida = useRef(0);
  const medidaClave = useRef('');
  const conBarra = antes && !!barra;
  useLayoutEffect(() => {
    if (!conBarra) { medida.current = 0; medidaClave.current = ''; altoDeBarraNativa(0); return undefined; }
    const nav = raiz.current?.querySelector('[data-barra-de-la-app]');
    if (!nav) return undefined;
    const mide = () => {
      const borde = nav.getBoundingClientRect().top;
      const alto = Math.max(0, Math.round(window.innerHeight - borde));
      // El ●: lo más grande que sale arriba de la orilla de la barra. Su aro blanco es una sombra de 4 px (no cuenta en su tamaño).
      const fuera = [...nav.querySelectorAll('*')].map((x) => x.getBoundingClientRect()).filter((r) => r.height > 0 && r.top < borde - 1);
      const punto = fuera.sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const circulo = punto ? { cx: Math.round(punto.left + punto.width / 2), cy: Math.round(punto.top + punto.height / 2), r: Math.round(Math.max(punto.width, punto.height) / 2 + 4) } : null;
      const clave = `${alto}:${circulo?.cx}:${circulo?.cy}:${circulo?.r}`;
      if (clave === medidaClave.current) return;
      medidaClave.current = clave;
      medida.current = alto;
      altoDeBarraNativa(alto, circulo);
    };
    mide();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ojo = new ResizeObserver(mide);
    ojo.observe(nav);
    return () => ojo.disconnect();
  }, [conBarra]);

  // Abrir: antes de salir con su actividad (otra vez si la cambia); corriendo, la que va.
  const clave = antes ? `${act?.id ?? ''}:${pendiente}:${act?.desplazamiento ?? ''}` : 'en-curso';
  useEffect(() => {
    let vigente = true;
    const ajustes = {
      usuario: userId ?? '', pausaAutomatica: pausaAutomatica !== false, tipoDeMapa: leeTipoDeMapa(), altoBarra: medida.current,
      ...(avisoAlIniciar ? { avisoAlIniciar } : {}),
    };
    const abriendo = antes
      ? abreCarreraNativa(act, { ...ajustes, deporte: pendiente, desplazamiento: (act ? desplazamientoDe(act) : null) ?? familiaDelDeporte(pendiente) })
      : abreCarreraNativa(null, ajustes);
    abriendo.then((r) => {
      if (!vigente) return;
      if (!r.ok) { vivos.current.alFallar?.(); return; }
      // Se abrió con la lista de actividades encima (o «¿Cómo te mueves?»): se esconde hasta que se cierre.
      if (vivos.current.tapado) ocultaCarreraNativa();
    });
    return () => { vigente = false; };
    // Se vuelve a abrir solo si cambia la actividad o arranca la carrera; los ajustes viajan con esa apertura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  useEffect(() => () => cierraCarreraNativa(), []);
  const antesTapado = useRef(tapado);
  useEffect(() => {
    if (antesTapado.current === tapado) return;
    antesTapado.current = tapado;
    if (tapado) ocultaCarreraNativa(); else muestraCarreraNativa();
  }, [tapado]);

  // Lo que se toca allá.
  useEffect(() => {
    const v = () => vivos.current;
    const quitas = [
      escuchaCarreraNativa('minimizada', () => v().alMinimizar?.()),
      escuchaCarreraNativa('eligeActividad', () => v().alCambiarDeporte?.()),
      escuchaCarreraNativa('empiezaSinGps', () => v().alEmpezar?.({ gps: false })),
      escuchaCarreraNativa('descartada', () => v().alMinimizar?.()),
      escuchaCarreraNativa('ajuste', (e) => {
        if (typeof e.pausaAutomatica === 'boolean') v().setPausaAutomatica?.(e.pausaAutomatica);
        if (e.tipoDeMapa) guardaTipoDeMapa(e.tipoDeMapa);
      }),
      escuchaCarreraNativa('terminada', (e) => {
        guardaLaBandeja(guardaEntradaNativa(userId), { id: e.id }).then((hechas) => {
          const h = hechas[0];
          if (!h) return; // no se pudo: la pantalla nativa enseña el error y se puede reintentar
          const a = h.entrada.actividad;
          v().alGuardado?.(h.fila, { muestras: h.entrada.muestras, actividad: a ? { id: a.id, nombre: a.nombre, icono: a.icono ?? null, color: a.color ?? null, gps: !!a.gps } : null });
        }).catch(() => {});
      }),
    ];
    return () => quitas.forEach((q) => q());
  }, [userId]);

  // Debajo de la pantalla nativa: negro (si se esconde un instante no se ve Home) y, antes de salir, la barra de la app.
  return createPortal(
    <PantallaCompleta capa="ventana" zonas="ninguna" ref={raiz} role="dialog" aria-modal="true" aria-label={act?.nombre ?? 'Carrera'} style={{ background: C.negro, color: C.texto, fontFamily: FONT, overflow: 'hidden' }}>
      {conBarra && barra(alMinimizar)}
    </PantallaCompleta>,
    document.body,
  );
}
