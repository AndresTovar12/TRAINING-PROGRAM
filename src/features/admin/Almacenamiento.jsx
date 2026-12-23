import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { T, KP, FONT, UI } from '@/lib/theme';
import { leeAlmacenamiento } from '@/lib/almacenamientoApi';
import { pesoDeVideo } from '@/lib/espacio';
import { Avatar, Boton, Fila, Grupo, useEnBanda } from '@/components/ui';

/* ALMACENAMIENTO, solo para el dueño (22 dic 2026). Los videos no tienen límite total y el coach no ve nada de esto; aquí el dueño ve quién ocupa mucho.
   Cuando un coach pasa de 10 GB le llega UNA notificación, y al tocarla se abre esta sección (`docs/espacio-de-videos.md`). */
export default function Almacenamiento() {
  const enBanda = useEnBanda();
  const [lista, setLista] = useState(undefined); // undefined = cargando · null = no se pudo leer
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let vivo = true;
    leeAlmacenamiento().then((l) => { if (vivo) setLista(l); }).catch(() => { if (vivo) setLista(null); });
    return () => { vivo = false; };
  }, [intento]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontFamily: FONT, maxWidth: 720, margin: '0 auto' }}>
      {!enBanda && <div style={{ fontSize: 22, fontWeight: 800, color: T.text }}>Almacenamiento</div>}
      <div style={{ fontSize: 14.5, fontWeight: 600, color: T.text2 }}>Coaches con más de 10 GB de videos</div>
      {lista === undefined && <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, color: T.text2, fontWeight: 600 }}><Loader2 size={16} className="spin" /> Cargando…</div>}
      {lista === null && (
        <div role="alert" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10, padding: 14, borderRadius: 14, background: KP.dangerSoft, color: KP.danger, fontSize: 15, fontWeight: 700 }}>
          No se pudo cargar la lista. Revisa tu conexión a internet.
          <Boton tipo="secundario" chico onClick={() => { setLista(undefined); setIntento((n) => n + 1); }}>Reintentar</Boton>
        </div>
      )}
      {lista?.length === 0 && (
        <div style={{ padding: '28px 16px', textAlign: 'center', borderRadius: 18, background: UI.relleno, color: T.text2, fontWeight: 700, fontSize: 15 }}>Ningún coach supera 10 GB.</div>
      )}
      {lista?.length > 0 && (
        <Grupo>
          {lista.map((c) => (
            <Fila key={c.id} izquierda={<Avatar nombre={c.nombre} foto={c.foto} />} texto={c.nombre} detalle={`${Number(c.videos).toLocaleString('es-MX')} videos`} valor={pesoDeVideo(c.bytes)} valorTono="neutro" />
          ))}
        </Grupo>
      )}
    </div>
  );
}
