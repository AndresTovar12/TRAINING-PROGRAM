import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { useAviso } from '@/components/AvisoPasajero';
import { useAuth } from '@/contexts/AuthContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { planDe } from '@/lib/api';
import { asignarPlan } from '@/lib/asignar';
import { abrirItem } from '@/lib/misPlanes';
import { esProgramaFantasma } from '@/lib/programas';
import { TIPOS, esDeUnDia, planDePrograma, planDeRutina } from '@/lib/misPlanesDatos';
import Ventana from '@/features/misplanes/Ventana';
import SelectorDeMisPlanes from '@/features/misplanes/SelectorDeMisPlanes';
import ElegirDiaDelAtleta from '@/features/misplanes/ElegirDiaDelAtleta';
import { botonBlanco, botonPrincipal } from '@/features/misplanes/estilos';
import { T } from '@/lib/theme';

/**
 * «Asignar de Mis planes» desde la ficha de UN atleta: se elige algo de lo guardado y se le da.
 *
 *   programa o rutina — se confirma (si ya tiene plan, se dice que se reemplaza y que se recupera en «Cambios
 *                       del plan») y se le da una copia, que empieza en la semana 1.
 *   workout           — se elige en qué día de su plan va (la hoja de siempre).
 *
 * `clave`: de quién es el programa que se toca (`null` = el del coach principal). `onAsignado(fila)` recibe el
 * plan ya actualizado, para que la ficha lo enseñe.
 *
 * A UNO MISMO (modo atleta, 27 dic 2026) le habla de «tu plan». `titulo`, `subtitulo` y `pie`: los de la lista. `inicial`: lo que ya se eligió (su plan en Explorar), sin lista.
 */
export default function AsignarAlAtleta({ atleta, clave = null, onAsignado, onCerrar, titulo, subtitulo = 'Elige lo que quieres darle. Siempre es una copia.', pie, inicial = null }) {
  const { user } = useAuth();
  const { t } = usePalabras();
  const { avisa } = useAviso();
  const nombre = atleta.full_name || atleta.username;
  const soyYo = !!user?.id && atleta.id === user.id;
  const hecho = soyYo ? 'Asignado' : `Asignado a ${nombre}`;
  const [item, setItem] = useState(inicial);
  const [datos, setDatos] = useState(null);
  const [actual, setActual] = useState(undefined); // el plan que ya tiene; `undefined` = leyendo
  const [error, setError] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  async function elegir(elegido) {
    setError('');
    setItem(elegido);
    try {
      const [d, plan] = await Promise.all([abrirItem(elegido), planDe(atleta.id, clave)]);
      setDatos(d);
      setActual(plan && !esProgramaFantasma(plan.data) ? plan : null);
    } catch (e) {
      setError(e.message || 'No se pudo abrir');
    }
  }

  const abrioInicial = useRef(false);
  useEffect(() => {
    if (!inicial || abrioInicial.current) return;
    abrioInicial.current = true;
    elegir(inicial);
  });

  const volverAElegir = () => { setItem(null); setDatos(null); setActual(undefined); setError(''); };

  async function asignar() {
    setTrabajando(true);
    setError('');
    try {
      const plan = item.tipo === 'programa' ? planDePrograma(datos) : planDeRutina(datos);
      const { fila } = await asignarPlan({ atletaId: atleta.id, profesionalId: clave, creadorId: user?.id, nombre: item.nombre, plan });
      onAsignado?.(fila);
      avisa(hecho);
      onCerrar();
    } catch (e) {
      setError(e.message || 'No se pudo asignar');
      setTrabajando(false);
    }
  }

  if (!item) {
    return (
      <SelectorDeMisPlanes
        tipos={TIPOS} titulo={titulo ?? (soyYo ? 'Asignar de Mis planes' : `Asignar a ${nombre}`)} subtitulo={subtitulo} pie={pie} onElegir={elegir} onCerrar={onCerrar}
      />
    );
  }

  const cargando = !error && (datos === null || actual === undefined);

  if (esDeUnDia(item.tipo)) {
    return (
      <Ventana titulo={soyYo ? `Asignarme «${item.nombre}»` : `«${item.nombre}» para ${nombre}`} subtitulo={actual === null && soyYo ? undefined : t(soyYo ? 'Elige el día de tu plan donde va.' : 'Elige el día de su plan donde va.')} onCerrar={onCerrar} ancho={620}>
        {cargando ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text2, fontWeight: 600, padding: 16 }}><Loader2 size={16} className="spin" /> Cargando…</div>
        ) : error ? (
          <div style={{ color: T.danger, fontWeight: 700, fontSize: 13.5 }}>{error}</div>
        ) : (
          <ElegirDiaDelAtleta
            atleta={atleta} clave={clave} data={datos} nombre={item.nombre}
            onListo={(fila) => { onAsignado?.(fila); avisa(hecho); onCerrar(); }}
          />
        )}
      </Ventana>
    );
  }

  return (
    <Ventana
      titulo={soyYo ? `¿Empezar «${item.nombre}»?` : `¿Darle «${item.nombre}» a ${nombre}?`}
      onCerrar={onCerrar}
      pie={(
        <>
          <button type="button" onClick={inicial ? onCerrar : volverAElegir} disabled={trabajando} style={botonBlanco(false, trabajando)}>{inicial ? 'Cancelar' : 'Elegir otra cosa'}</button>
          <button type="button" onClick={asignar} disabled={cargando || trabajando} style={botonPrincipal(cargando || trabajando)}>
            {trabajando ? <Loader2 size={16} className="spin" /> : <Check size={16} />} {soyYo ? t('Asignarme el plan') : 'Asignar'}
          </button>
        </>
      )}
    >
      {cargando ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text2, fontWeight: 600, padding: 16 }}><Loader2 size={16} className="spin" /> Cargando…</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14, fontWeight: 600, color: T.text2, lineHeight: 1.55 }}>
          <div>
            {actual
              ? <>{t(soyYo ? 'Reemplaza tu plan' : 'Reemplaza su plan')} <b style={{ color: T.text }}>«{actual.title}»</b>. {t(soyYo ? 'El anterior se recupera en «Cambios del plan»; lo que ya anotaste queda como historial.' : 'El anterior se recupera en «Cambios del plan»; lo que ya anotó queda como historial.')}</>
              : t(soyYo ? 'Será tu primer plan.' : 'Será su primer plan.')}
          </div>
          <div>Empieza en la semana 1, hoy.</div>
          {error && <div style={{ color: T.danger, fontWeight: 700 }}>{error}</div>}
        </div>
      )}
    </Ventana>
  );
}
