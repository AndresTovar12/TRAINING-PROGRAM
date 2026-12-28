import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { AppStateProvider, useAppState } from '@/contexts/AppStateContext';
import { PlanProvider, usePlan } from '@/contexts/PlanContext';
import { PalabrasProvider, usePalabras } from '@/contexts/PalabrasContext';
import { useModo } from '@/contexts/ModoContext';
import { useAviso } from '@/components/AvisoPasajero';
import { AvisoDeLaCola, AvisoSinConexion } from '@/components/SinConexion';
import { enLaApp } from '@/lib/nativo';
import { modoDelAviso } from '@/lib/modo';
import { useHayPantallaEncima } from '@/lib/pantallasEncima';
import AccountMenu from '@/features/profile/AccountMenu';
import AvisosDelTelefono from '@/features/profile/AvisosDelTelefono';
import SincronizaReloj from '@/features/profile/SincronizaReloj';
import ConectaRelojGlobal from '@/features/reloj/ConectaRelojGlobal';
import { PlanAlReloj, RecibeDelReloj } from '@/features/reloj/RelojSinTelefono';
import CapsulaDelEntreno from '@/features/training/CapsulaDelEntreno';
import TrainingApp from '@/features/training/TrainingApp';
import { useUnRM } from '@/lib/unRM';
import { elEntrenoEnCurso } from '@/lib/entrenoEnCurso';
import { ponCorriendo } from '@/lib/recorridosEstado';
import { useCronometroLibre } from '@/features/libre/useEntrenoLibre';

const AdminApp = lazy(() => import('@/features/admin/AdminApp'));

/* LA APP DE UN PROFESIONAL (27 dic 2026, docs/modo-atleta.md): su panel y, en modo atleta, la app del atleta completa. Son dos ramas HERMANAS:

     · el panel (`AdminApp`), solo en modo coach. NO va dentro del estado ni del plan de quien entró: sus pantallas enseñan a otras personas, y varias piezas compartidas
       (el detalle de un entreno, los stickers) usan esos contextos si los encuentran. Así nunca ven los datos del coach en lugar de los de su atleta;
     · lo suyo (`AppStateProvider` + `PlanProvider`), que se arma al entrar a modo atleta por primera vez —en el iPhone, siempre, porque su reloj recibe su plan esté en el modo
       que esté— y ya NO se desarma al cambiar de modo: lo que falte por guardar se guarda y un entreno en curso sigue (`SigueDeFondo`). */
export default function AppDelCoach({ carga = null, aviso = null }) {
  const { profile, user } = useAuth();
  const { modo, destino, cambia } = useModo();
  const enAtleta = modo === 'atleta';
  const [conLoSuyo, setConLoSuyo] = useState(() => enAtleta || enLaApp());
  if (enAtleta && !conLoSuyo) setConLoSuyo(true);
  const [perfilAbierto, setPerfilAbierto] = useState(false);
  const [antes, setAntes] = useState(modo);
  if (antes !== modo) { setAntes(modo); setPerfilAbierto(false); }

  /* Un aviso del teléfono abre el modo que le corresponde. Con una pantalla abierta encima (el editor de un plan, un entreno) no se cambia solo: se perdería lo que está
     haciendo. Se le dice y lo decide. */
  const { avisa } = useAviso();
  const ocupado = useHayPantallaEncima();
  const alTocarAviso = useCallback((datos) => {
    const cual = modoDelAviso(datos);
    if (!cual) return;
    const ve = () => { setPerfilAbierto(false); cambia(cual, cual === 'coach' ? { tab: datos.tipo } : { tab: 'home' }); };
    if (ocupado && cual !== modo) { avisa(cual === 'atleta' ? 'Tu plan cambió' : 'Tienes un aviso nuevo', { accion: { texto: 'Abrir', alTocar: ve } }); return; }
    ve();
  }, [ocupado, modo, cambia, avisa]);

  const menu = <AccountMenu perfil={perfilAbierto} onPerfil={setPerfilAbierto} />;
  return (
    <PalabrasProvider perfil={profile} comoAtleta={enAtleta}>
      {!enAtleta && <Suspense fallback={carga}><AdminApp destino={destino} /></Suspense>}
      {conLoSuyo && (
        <AppStateProvider>
          <PlanProvider>
            <AlDiaAlCambiar modo={modo} />
            {enAtleta ? (
              <>
                <AvisoSinConexion />
                <TrainingApp destino={destino} />
                {menu}
              </>
            ) : <SigueDeFondo userId={user?.id ?? null} />}
            <AvisosDelCoach alTocar={alTocarAviso} esDueno={!!profile?.is_owner} />
            <AvisoDeLaCola />
          </PlanProvider>
        </AppStateProvider>
      )}
      {!enAtleta && menu}
      <SincronizaReloj />
      <RecibeDelReloj />
      <ConectaRelojGlobal />
      {aviso}
    </PalabrasProvider>
  );
}

/** Al cambiar de modo se guarda lo pendiente y se relee: en su panel pudo asignarse otro plan, mover el suyo o aceptar un aviso. */
function AlDiaAlCambiar({ modo }) {
  const { relee, loaded } = useAppState();
  const { refresca } = usePlan();
  const [visto, setVisto] = useState(modo);
  useEffect(() => {
    if (!loaded || visto === modo) return;
    setVisto(modo);
    relee();
    if (modo === 'atleta') refresca();
  }, [modo, visto, loaded, relee, refresca]);
  return null;
}

/* EN MODO COACH, LO SUYO SIGUE. El reloj recibe su plan (o que no tiene), el cronómetro y el GPS de un entreno libre no se detienen, y lo que haga en el reloj con un entreno
   guiado a medias llega a su registro. No dibuja nada. */
function SigueDeFondo({ userId }) {
  const { profile } = useAuth();
  const { salud } = usePalabras();
  const { programas } = usePlan();
  const { store, setStore } = useAppState();
  const { oneRMs } = useUnRM();
  const unidad = profile?.unidad_peso || 'kg';
  useCronometroLibre(userId);
  const entrenando = !!elEntrenoEnCurso(programas, store);
  useEffect(() => { ponCorriendo('plan', entrenando); }, [entrenando]);
  return (
    <>
      <PlanAlReloj oneRMs={oneRMs} unidad={unidad} />
      <CapsulaDelEntreno enFondo programas={programas} store={store} setStore={setStore} oneRMs={oneRMs} unidad={unidad} salud={salud} />
    </>
  );
}

/* A un profesional el permiso de notificaciones no se le pide por entrar a modo atleta: solo si sigue el plan de otro coach, que es quien puede cambiárselo. Al dueño, como
   antes (recibe la de «Almacenamiento»). Si ya lo había dado, este iPhone se registra callado. */
function AvisosDelCoach({ alTocar, esDueno }) {
  const { user } = useAuth();
  const { programas } = usePlan();
  const deOtro = programas.some((p) => p.profesionalId && p.profesionalId !== user?.id && !p.esDemo);
  return <AvisosDelTelefono alTocar={alTocar} pide={esDueno || deOtro} />;
}
