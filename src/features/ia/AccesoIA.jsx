import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAviso } from '@/components/AvisoPasajero';
import { Fila, Grupo, Interruptor } from '@/components/ui';
import { FONT, KP } from '@/lib/theme';

/* «ACCESO CON INTELIGENCIA ARTIFICIAL» (27 dic 2026, regla 5.1.2(i) de Apple; docs/app-store.md, punto 7). La persona autoriza que su coach consulte sus datos de salud y sus
   entrenos con una IA. Nace apagado y se guarda al tocarlo. Sale en dos lugares con el mismo texto: antes del permiso de Apple Salud (`CuerpoDeConectar`) y en
   Mi perfil › Inteligencia artificial. Lo hace valer el servidor (`supabase/functions/mcp/accesoIA.ts`); aquí solo se enciende y se apaga.
   El texto lo aprobó Andrés: no se cambia sin él. */
const TITULO = 'Acceso con inteligencia artificial';
const TEXTO = 'Tu coach podrá consultar tus datos de salud y entrenos con servicios externos de IA.';

/** `null` mientras se lee (el interruptor sale apagado y sin poder tocarse). Si no se pudo leer, se queda así: nunca se enseña un valor que no se sabe. */
function useAccesoIA() {
  const { avisa } = useAviso();
  const [activo, setActivo] = useState(null);
  useEffect(() => {
    let vivo = true;
    supabase.rpc('mi_acceso_ia').then(({ data, error }) => { if (vivo && !error) setActivo(!!data); });
    return () => { vivo = false; };
  }, []);
  async function cambia(v) {
    setActivo(v);
    const { error } = await supabase.rpc('pon_mi_acceso_ia', { p_activo: v });
    if (error) { setActivo(!v); avisa('No se pudo guardar. Inténtalo de nuevo.'); }
  }
  return { activo, cambia };
}

/** En la pantalla de conectar Salud: igual que sus otros renglones, con el interruptor a la derecha. */
export function AccesoIAEnSalud() {
  const { activo, cambia } = useAccesoIA();
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '40px 1fr auto', gap: 12, alignItems: 'center', fontFamily: FONT, borderTop: `1px solid ${KP.lineHi}`, padding: '14px 0', marginBottom: 2 }}>
      <span style={{ width: 40, height: 40, borderRadius: 12, background: KP.blueSoft, color: KP.blue, display: 'grid', placeItems: 'center', alignSelf: 'start' }}><Sparkles size={20} /></span>
      <span>
        <b style={{ display: 'block', fontSize: 15.5, fontWeight: 800, lineHeight: 1.3, color: KP.ink }}>{TITULO}</b>
        <span style={{ display: 'block', fontSize: 13.5, color: KP.ink2, lineHeight: 1.4, marginTop: 2 }}>{TEXTO}</span>
      </span>
      <Interruptor activo={!!activo} deshabilitado={activo === null} onCambio={cambia} etiqueta={TITULO} />
    </div>
  );
}

/** En Mi perfil › Inteligencia artificial (solo el atleta). */
export function AccesoIAEnPerfil() {
  const { activo, cambia } = useAccesoIA();
  return (
    <Grupo titulo="Tu coach">
      <Fila texto={TITULO} detalle={TEXTO} derecha={<Interruptor activo={!!activo} deshabilitado={activo === null} onCambio={cambia} etiqueta={TITULO} />} />
    </Grupo>
  );
}
