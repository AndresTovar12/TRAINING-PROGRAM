import { MessageCircle, Video } from 'lucide-react';
import { Grupo, Fila, IconoDeFila, Interruptor } from '@/components/ui';
import { conRegla } from '@/lib/incluye';

/**
 * «Incluye»: chat y revisión de técnica (7 dic 2026). Lo usan «Invitar a una persona», «Tu código» y el perfil del atleta; es lo mismo que al
 * vender un plan en la vitrina (`FichaDelPlanEnVenta`). La técnica necesita el chat: prender una prende la otra y apagar el chat apaga la técnica.
 * `valor`: `{ chat, tecnica }`. `onCambio(nuevo)`. `titulo` y `pie` van al `Grupo`.
 */
export default function GrupoIncluye({ valor, onCambio, titulo = 'Incluye', pie, deshabilitado = false, estilo }) {
  const filas = [['chat', 'Chat contigo', MessageCircle], ['tecnica', 'Revisión de técnica', Video]];
  return (
    <Grupo titulo={titulo} pie={pie} estilo={estilo}>
      {filas.map(([clave, texto, Icono]) => (
        <Fila
          key={clave} texto={texto}
          izquierda={<IconoDeFila><Icono size={17} /></IconoDeFila>}
          derecha={<Interruptor activo={!!valor?.[clave]} onCambio={(v) => onCambio(conRegla(valor, clave, v))} etiqueta={texto} deshabilitado={deshabilitado} />}
        />
      ))}
    </Grupo>
  );
}
