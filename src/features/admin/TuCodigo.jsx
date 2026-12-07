import { useEffect, useState } from 'react';
import { Check, Copy, Pencil, QrCode } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { usePalabras } from '@/contexts/PalabrasContext';
import { useAviso } from '@/components/AvisoPasajero';
import { cambiaMiCodigo, codigoLibre, ligaParaUnirse } from '@/lib/api';
import { FONT, KP, T, UI } from '@/lib/theme';
import HojaFlotante from '@/components/HojaFlotante';
import GrupoIncluye from '@/components/GrupoIncluye';
import { Boton, Campo } from '@/components/ui';
import MostrarQR from '@/features/admin/MostrarQR';
import { USERNAME_RE } from '@/features/profile/HojaDeUsuario';

/* «TU CÓDIGO» (7 dic 2026, desde «Agregar atleta → Compartir mi código»). El código del coach es su usuario (se puede cambiar con «Editar»):
   copiarlo, enseñarlo en QR y decidir qué incluye para quien se una con él (chat y revisión de técnica). Cambiar lo que incluye solo afecta a quien
   se una después. La base: docs/sql/2026-12-07-incluye-y-codigo.sql (`cambia_mi_codigo`, `codigo_libre`, `profiles.codigo_chat/codigo_tecnica`). */
const mismo = (a, b) => String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase();

export default function TuCodigo({ onCerrar }) {
  const { profile, updateProfile } = useAuth();
  const { t } = usePalabras();
  const { avisa } = useAviso();
  const codigo = profile?.codigo_coach || '';
  const [incluye, setIncluye] = useState({ chat: profile?.codigo_chat !== false, tecnica: profile?.codigo_tecnica !== false });
  const [copiado, setCopiado] = useState(false);
  const [verQR, setVerQR] = useState(false);
  const [editando, setEditando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Safari niega el portapapeles fuera de un toque directo: el código está a la vista y se puede seleccionar.
      setCopiado(false);
    }
  };

  async function guarda() {
    setGuardando(true);
    setError('');
    const { error: e } = await updateProfile({ codigo_chat: incluye.chat, codigo_tecnica: incluye.tecnica });
    setGuardando(false);
    if (e) { setError(e.message || 'No se pudo guardar'); return; }
    avisa('Se guardó lo que incluye tu código. Aplica a quien se una desde ahora.');
  }

  const filaEnAzul = (activa) => ({
    display: 'flex', alignItems: 'center', gap: 12, width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 16, border: 'none',
    background: activa ? '#fff' : 'rgba(255,255,255,0.12)', color: activa ? KP.mint : '#fff', cursor: 'pointer', fontFamily: FONT,
    touchAction: 'manipulation', transition: 'background .2s ease, color .2s ease',
  });
  const iconoEnAzul = (activa) => ({
    width: 36, height: 36, borderRadius: 11, display: 'grid', placeItems: 'center', flexShrink: 0,
    background: activa ? KP.mintSoft : 'rgba(255,255,255,0.16)',
  });

  return (
    <>
      <HojaFlotante titulo="Tu código" onCerrar={onCerrar} ancho={480}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18, fontFamily: FONT }}>
          {/* La tarjeta azul: el código, «Editar» y, abajo, copiar y enseñar el QR. */}
          <div style={{ background: UI.azul, borderRadius: 24, padding: 18, color: '#fff', boxShadow: UI.azulSombra }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, opacity: 0.8 }}>Tu código</div>
                <div style={{ fontSize: 30, fontWeight: 800, letterSpacing: -0.4, lineHeight: 1.15, overflowWrap: 'anywhere', userSelect: 'all' }}>{codigo || '—'}</div>
                {codigo && mismo(codigo, profile?.username) && <div style={{ fontSize: 13.5, fontWeight: 600, opacity: 0.8, marginTop: 2 }}>Es tu nombre de usuario.</div>}
              </div>
              <button
                type="button" onClick={() => setEditando(true)} className="kp-press"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0, minHeight: 36, padding: '0 12px', borderRadius: 999, border: 'none', background: 'rgba(255,255,255,0.18)', color: '#fff', fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: 'pointer' }}
              >
                <Pencil size={15} /> Editar
              </button>
            </div>
            <div style={{ height: 1, background: 'rgba(255,255,255,0.2)', margin: '16px 0 12px' }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button type="button" onClick={copiar} disabled={!codigo} style={filaEnAzul(copiado)} aria-live="polite">
                <span style={iconoEnAzul(copiado)}>{copiado ? <Check size={18} /> : <Copy size={17} />}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15.5, fontWeight: 700 }}>{copiado ? 'Copiado' : 'Copiar'}</span>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 600, opacity: copiado ? 1 : 0.78 }}>{copiado ? 'Pégalo en un mensaje' : 'Para mandarlo por mensaje'}</span>
                </span>
              </button>
              <button type="button" onClick={() => setVerQR(true)} disabled={!codigo} style={filaEnAzul(false)}>
                <span style={iconoEnAzul(false)}><QrCode size={18} /></span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15.5, fontWeight: 700 }}>Mostrar QR</span>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 600, opacity: 0.78 }}>Para alguien que está enfrente</span>
                </span>
              </button>
            </div>
          </div>

          <div>
            <div style={{ margin: '0 4px 8px' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: KP.ink }}>Qué incluye con tu código</div>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: KP.ink2, marginTop: 2 }}>Se aplica a toda persona que se una con tu código.</div>
            </div>
            <GrupoIncluye titulo={null} valor={incluye} onCambio={setIncluye} />
          </div>

          <div style={{ background: UI.relleno, borderRadius: 12, padding: '11px 13px', fontSize: 13.5, fontWeight: 600, color: T.text2, lineHeight: 1.45 }}>
            {t('Asígnale un plan desde su perfil cuando se una.')}
          </div>
          {error && <div role="alert" style={{ color: T.danger, fontSize: 13.5, fontWeight: 600 }}>{error}</div>}
          <Boton ancho cargando={guardando} onClick={guarda}>Guardar</Boton>
        </div>
      </HojaFlotante>
      {verQR && <MostrarQR liga={ligaParaUnirse(codigo)} nombre={profile?.full_name || 'Mi código'} onCerrar={() => setVerQR(false)} />}
      {editando && <HojaDeCodigo onCerrar={() => setEditando(false)} />}
    </>
  );
}

/* LA HOJA «EDITAR» DEL CÓDIGO: el mismo patrón que `HojaDeUsuario`. «Guardar» solo con «Disponible». */
function HojaDeCodigo({ onCerrar }) {
  const { profile, refreshProfile } = useAuth();
  const { avisa } = useAviso();
  const original = profile?.codigo_coach || '';
  const usuario = profile?.username || '';
  const [codigo, setCodigo] = useState(original);
  const [consulta, setConsulta] = useState({ codigo: null, libre: null }); // la última respuesta de la base
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');

  const c = codigo.trim();
  const valido = USERNAME_RE.test(c);
  // self | invalid | checking | free | taken
  const estado = c === original ? 'self' : !valido ? 'invalid' : consulta.codigo !== c ? 'checking' : consulta.libre === false ? 'taken' : 'free';

  // ¿Está libre? Con una pausa, para no preguntar letra por letra.
  useEffect(() => {
    if (c === original || !valido) return undefined;
    let vivo = true;
    const espera = setTimeout(async () => {
      const libre = await codigoLibre(c);
      if (vivo) setConsulta({ codigo: c, libre });
    }, 400);
    return () => { vivo = false; clearTimeout(espera); };
  }, [c, original, valido]);

  async function guarda() {
    if (estado !== 'free') return;
    setGuardando(true);
    setError('');
    try {
      await cambiaMiCodigo(c);
      await refreshProfile?.();
      avisa('Código guardado');
      onCerrar();
    } catch (e) {
      setError(e.message || 'No se pudo guardar');
      setGuardando(false);
    }
  }

  const pista = {
    checking: { text: 'Comprobando…', color: T.text3 },
    free: { text: 'Disponible', color: '#00A372' },
    taken: { text: 'Ya está en uso', color: T.danger },
    invalid: { text: '3-30 caracteres: letras, números, _ o .', color: T.text3 },
    self: { text: 'Si lo cambias, tu QR y tu link también cambian.', color: KP.ink2 },
  }[estado];

  return (
    <HojaFlotante titulo="Tu código" onCerrar={onCerrar} ancho={460}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Campo
          etiqueta="Código" valor={codigo} onCambio={(v) => setCodigo(v.replace(/\s/g, ''))} marcador="tu_codigo"
          autoCapitalize="none" spellCheck={false} autoFocus
        />
        <div style={{ minHeight: 20, margin: '0 6px', fontSize: 13.5, fontWeight: 600, color: error ? T.danger : pista?.color ?? KP.ink2 }}>
          {error || pista?.text}
        </div>
        {usuario && !mismo(c, usuario) && (
          <button
            type="button" onClick={() => setCodigo(usuario)}
            style={{ alignSelf: 'flex-start', border: 'none', background: 'transparent', padding: '6px 6px', minHeight: 44, color: KP.blue, fontFamily: FONT, fontSize: 14.5, fontWeight: 700, cursor: 'pointer' }}
          >
            Usar mi nombre de usuario
          </button>
        )}
        <Boton ancho deshabilitado={estado !== 'free'} cargando={guardando} onClick={guarda}>Guardar</Boton>
      </div>
    </HojaFlotante>
  );
}
