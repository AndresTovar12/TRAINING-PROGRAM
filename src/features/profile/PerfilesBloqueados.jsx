import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { KP, oficioCorto } from '@/lib/theme';
import { desbloqueaPerfil, misPerfilesBloqueados } from '@/lib/bloqueosApi';
import { useAviso } from '@/components/AvisoPasajero';
import { Avatar, Boton, Fila, Grupo } from '@/components/ui';

/* «PERFILES BLOQUEADOS» (26 dic 2026, encargo App Store): Mi perfil › Cuenta › Seguridad. Los coaches que esta persona bloqueó en Explorar, para desbloquearlos. */
export default function PerfilesBloqueados() {
  const { avisa } = useAviso();
  const [lista, setLista] = useState(undefined); // undefined = cargando · null = no se pudo
  const [quitando, setQuitando] = useState(null);
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    misPerfilesBloqueados().then((x) => { if (vivo) setLista(x); }).catch(() => { if (vivo) setLista(null); });
    return () => { vivo = false; };
  }, [vez]);
  async function desbloquea(usuario) {
    setQuitando(usuario);
    try {
      await desbloqueaPerfil(usuario);
      setLista((xs) => xs.filter((x) => x.usuario !== usuario));
      avisa('Perfil desbloqueado');
    } catch (e) { avisa(e.message); }
    setQuitando(null);
  }
  if (lista === undefined) return <div role="status" aria-label="Cargando" style={{ display: 'grid', placeItems: 'center', padding: 40, color: KP.ink2 }}><Loader2 size={22} className="spin" /></div>;
  if (!lista?.length) {
    return (
      <Grupo>
        <div role={lista ? undefined : 'alert'} style={{ padding: '34px 20px', textAlign: 'center', fontSize: 16, fontWeight: 700, color: KP.ink2, display: 'grid', justifyItems: 'center', gap: 14 }}>
          {lista ? 'No hay perfiles bloqueados' : 'No se pudo cargar la lista.'}
          {!lista && <Boton tipo="secundario" chico onClick={() => { setLista(undefined); setVez((n) => n + 1); }}>Reintentar</Boton>}
        </div>
      </Grupo>
    );
  }
  return (
    <Grupo>
      {lista.map((c) => (
        <Fila
          key={c.usuario} izquierda={<Avatar nombre={c.nombre} foto={c.foto} tamano={48} />} texto={c.nombre} detalle={oficioCorto(c.profesion) || undefined}
          derecha={<Boton tipo="texto" chico deshabilitado={!!quitando} cargando={quitando === c.usuario} aria-label={`Desbloquear a ${c.nombre}`} onClick={() => desbloquea(c.usuario)}>Desbloquear</Boton>}
        />
      ))}
    </Grupo>
  );
}
