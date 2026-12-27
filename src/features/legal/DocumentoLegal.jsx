import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Loader2 } from 'lucide-react';
import { FONT, KP, UI } from '@/lib/theme';
import { DOCUMENTOS, cuerpoDelDocumento, documentoDeLaLiga } from '@/lib/documentosLegales';
import PantallaCompleta from '@/components/PantallaCompleta';
import { Boton } from '@/components/ui';

/* La Política de privacidad y los Términos DENTRO de la app, con su flecha para volver. El texto sale de `public/` (ver `lib/documentosLegales.js`). Una liga de un documento al
   otro cambia aquí mismo y la flecha regresa al primero; la de correo abre el correo. `parte`: el `id` del renglón donde se abre (sin él, desde arriba). */
export default function DocumentoLegal({ cual, parte, onVolver }) {
  const [ruta, setRuta] = useState([cual]);
  const actual = ruta[ruta.length - 1];
  return <Pantalla key={actual} cual={actual} parte={ruta.length === 1 ? parte : undefined} alAbrir={(d) => setRuta((r) => [...r, d])} onVolver={() => (ruta.length > 1 ? setRuta((r) => r.slice(0, -1)) : onVolver())} />;
}

function Pantalla({ cual, parte, alAbrir, onVolver }) {
  const { titulo, archivo } = DOCUMENTOS[cual];
  const [cuerpo, setCuerpo] = useState(undefined); // undefined = cargando · null = no se pudo
  const [vez, setVez] = useState(0);
  useEffect(() => {
    let vivo = true;
    fetch(archivo).then((r) => (r.ok ? r.text() : '')).then((t) => { if (vivo) setCuerpo(cuerpoDelDocumento(t)); }).catch(() => { if (vivo) setCuerpo(null); });
    return () => { vivo = false; };
  }, [archivo, vez]);
  const texto = useRef(null);
  useEffect(() => { if (cuerpo && parte) texto.current?.querySelector(`#${parte}`)?.scrollIntoView({ block: 'start' }); }, [cuerpo, parte]);
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onVolver(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [onVolver]);

  const alTocar = (e) => {
    const doc = documentoDeLaLiga(e.target.closest?.('a')?.getAttribute('href'));
    if (!doc) return;
    e.preventDefault();
    alAbrir(doc);
  };

  const encabezado = (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px 8px' }}>
      <button type="button" onClick={onVolver} aria-label="Volver" className="kp-press" style={{ width: 42, height: 42, borderRadius: 13, border: 'none', background: UI.relleno, color: KP.ink, cursor: 'pointer', display: 'grid', placeItems: 'center', flexShrink: 0 }}><ChevronLeft size={21} /></button>
      <h1 style={{ margin: 0, fontSize: 25, fontWeight: 800, letterSpacing: -0.5, lineHeight: 1.1, color: KP.ink }}>{titulo}</h1>
    </div>
  );
  return (
    <PantallaCompleta capa="ventana" enPortal quieta role="dialog" aria-modal="true" aria-label={titulo} fondo="#fff" encabezado={encabezado} fondoEncabezado="#fff" style={{ fontFamily: FONT }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '4px 20px 40px', boxSizing: 'border-box' }}>
        {cuerpo === undefined && <div role="status" aria-label="Cargando" style={{ display: 'grid', placeItems: 'center', padding: 48, color: KP.ink2 }}><Loader2 size={24} className="spin" /></div>}
        {cuerpo === null && (
          <div role="alert" style={{ display: 'grid', justifyItems: 'center', gap: 16, padding: '48px 0', textAlign: 'center', fontSize: 16, fontWeight: 600, color: KP.ink2 }}>
            No se pudo abrir el documento.
            <Boton tipo="secundario" onClick={() => { setCuerpo(undefined); setVez((n) => n + 1); }}>Reintentar</Boton>
          </div>
        )}
        {/* El texto es de esta misma app (`public/`): no viene de ninguna persona ni de otra página. */}
        {cuerpo && <div ref={texto} className="doc-legal" onClick={alTocar} dangerouslySetInnerHTML={{ __html: cuerpo }} />}
      </div>
      <style>{`
        .doc-legal { font-size: 14.5px; line-height: 1.55; color: #3C414C; font-weight: 500; overflow-wrap: anywhere; }
        .doc-legal h2 { font-size: 17px; font-weight: 800; line-height: 1.3; color: ${KP.ink}; margin: 22px 0 6px; }
        .doc-legal p { margin: 0 0 10px; }
        .doc-legal ul { margin: 0 0 10px; padding-left: 20px; list-style: disc; }
        .doc-legal li { margin: 0 0 8px; }
        .doc-legal strong { color: ${KP.ink}; font-weight: 700; }
        .doc-legal a { color: ${KP.blue}; font-weight: 700; text-decoration: none; }
        .doc-legal .suave { font-size: 13px; color: ${KP.ink2}; }
        .doc-legal .caja { background: ${UI.fondo}; border-radius: 16px; padding: 14px 16px; margin: 4px 0 14px; }
        .spin { animation: spin .8s linear infinite; } @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </PantallaCompleta>
  );
}
