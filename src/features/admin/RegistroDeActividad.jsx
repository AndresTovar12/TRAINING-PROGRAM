import { useEffect, useState } from 'react';
import { ArrowLeftRight, Download, KeyRound, Loader2, Shield, Sparkles, UserCheck, UserX } from 'lucide-react';
import { T, KP, FONT, UI } from '@/lib/theme';
import { leeActividad, RENGLONES } from '@/lib/registroDeActividadApi';
import { detalleDeActividad, fraseDeActividad } from '@/lib/registroDeActividad';
import { Boton, Fila, Grupo, IconoDeFila, useEnBanda } from '@/components/ui';

/* REGISTRO DE ACTIVIDAD, solo para el dueño (26 dic 2026). Lo que cambia cuentas (eliminar, contraseña, coach, activar o desactivar, descargar datos) y cada cambio hecho con una IA.
   Lo escribe el servidor; aquí solo se lee y nadie lo puede editar. Cada renglón se borra solo a los 12 meses (docs/seguridad.md). */

const ICONOS = {
  eliminar_cuenta: UserX, eliminar_mi_cuenta: UserX, desactivar_cuenta: UserX, activar_cuenta: UserCheck, restablecer_contrasena: KeyRound,
  hacer_coach: Shield, crear_coach: Shield, quitar_coach: Shield, cambiar_de_coach: ArrowLeftRight, exportar_mis_datos: Download,
};
const DELICADAS = new Set(['eliminar_cuenta', 'eliminar_mi_cuenta', 'desactivar_cuenta']);

export default function RegistroDeActividad() {
  const enBanda = useEnBanda();
  const [lista, setLista] = useState(undefined); // undefined = cargando · null = no se pudo leer
  const [hayMas, setHayMas] = useState(false);
  const [trayendo, setTrayendo] = useState(false);
  const [errorDeMas, setErrorDeMas] = useState(false);
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    leeActividad().then((l) => { if (vivo) { setLista(l); setHayMas(l.length === RENGLONES); } }).catch(() => { if (vivo) setLista(null); });
    return () => { vivo = false; };
  }, [intento]);

  const verMas = async () => {
    setTrayendo(true); setErrorDeMas(false);
    try {
      const l = await leeActividad(lista.at(-1).id);
      setLista((antes) => [...antes, ...l]);
      setHayMas(l.length === RENGLONES);
    } catch { setErrorDeMas(true); }
    setTrayendo(false);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT, maxWidth: 720, margin: '0 auto' }}>
      {!enBanda && <div style={{ fontSize: 22, fontWeight: 800, color: T.text }}>Registro de actividad</div>}
      <div style={{ fontSize: 14.5, fontWeight: 600, color: T.text2 }}>Cambios importantes en las cuentas y cambios hechos con IA. Se guardan 12 meses.</div>
      {lista === undefined && <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text2, fontWeight: 600 }}><Loader2 size={16} className="spin" /> Cargando…</div>}
      {lista === null && (
        <div role="alert" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 14, background: KP.dangerSoft, color: KP.danger, fontSize: 15, fontWeight: 700 }}>
          No se pudo cargar el registro. Revisa tu conexión a internet.
          <Boton tipo="secundario" chico onClick={() => { setLista(undefined); setIntento((n) => n + 1); }}>Reintentar</Boton>
        </div>
      )}
      {lista?.length === 0 && (
        <div style={{ padding: '28px 16px', textAlign: 'center', borderRadius: 18, background: UI.relleno, color: T.text2, fontWeight: 700, fontSize: 15 }}>Todavía no hay actividad.</div>
      )}
      {lista?.length > 0 && (
        <Grupo>
          {lista.map((r) => {
            const Icono = ICONOS[r.accion] ?? Sparkles;
            return (
              <Fila key={r.id} texto={fraseDeActividad(r)} detalle={detalleDeActividad(r)}
                izquierda={<IconoDeFila {...(DELICADAS.has(r.accion) ? { color: KP.danger, fondo: KP.dangerSoft } : {})}><Icono size={18} /></IconoDeFila>} />
            );
          })}
        </Grupo>
      )}
      {errorDeMas && <div role="alert" style={{ color: KP.danger, fontSize: 14, fontWeight: 700 }}>No se pudo cargar más. Vuelve a intentarlo.</div>}
      {hayMas && lista?.length > 0 && <Boton tipo="secundario" onClick={verMas} deshabilitado={trayendo}>{trayendo ? 'Cargando…' : 'Ver más'}</Boton>}
    </div>
  );
}
