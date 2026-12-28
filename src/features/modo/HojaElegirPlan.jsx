import { useAuth } from '@/contexts/AuthContext';
import { useModo } from '@/contexts/ModoContext';
import { usePlan } from '@/contexts/PlanContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import AsignarAlAtleta from '@/features/misplanes/AsignarAlAtleta';
import { botonBlanco } from '@/features/misplanes/estilos';

/* «ELEGIR UN PLAN» (modo atleta sin plan, 27 dic 2026): lo que el profesional tiene en Mis planes, para dárselo a sí mismo, y abajo las otras dos salidas. */
export default function HojaElegirPlan({ alCerrar, alExplorar }) {
  const { profile } = useAuth();
  const { cambia } = useModo();
  const { refresca } = usePlan();
  const { t } = usePalabras();
  return (
    <AsignarAlAtleta
      atleta={profile} titulo={t('Elegir un plan')} subtitulo={null} onCerrar={alCerrar} onAsignado={refresca}
      pie={(
        <>
          <button type="button" onClick={() => { alCerrar(); alExplorar(); }} style={{ ...botonBlanco(), flex: 1, justifyContent: 'center' }}>{t('Explorar planes')}</button>
          <button type="button" onClick={() => cambia('coach', { tab: 'misplanes', crear: true })} style={{ ...botonBlanco(), flex: 1, justifyContent: 'center' }}>{t('Crear un plan')}</button>
        </>
      )}
    />
  );
}
