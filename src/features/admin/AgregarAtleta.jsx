import { useState } from 'react';
import { Check, ClipboardList, Copy, Loader2, QrCode, Share2, UserPlus, X } from 'lucide-react';
import { invitarAtleta, ligaDeInvitacion } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { asignarPlan } from '@/lib/asignar';
import { abrirItem } from '@/lib/misPlanes';
import { ETIQUETA_DE_TIPO, claveDeItem, planDePrograma, planDeRutina, textoDeResumen } from '@/lib/misPlanesDatos';
import { COLOR_DE_TIPO, FONDO_DE_TIPO, ICONO_DE_TIPO } from '@/features/misplanes/estilos';
import SelectorDeMisPlanes from '@/features/misplanes/SelectorDeMisPlanes';
import GrupoIncluye from '@/components/GrupoIncluye';
import { Grupo, Fila, IconoDeFila, Pastilla } from '@/components/ui';
import { ErrorDeLimite } from '@/lib/limiteDeAtletas';
import MostrarQR from '@/features/admin/MostrarQR';
import { usePalabras } from '@/contexts/PalabrasContext';
import { T, FONT, KP, UI } from '@/lib/theme';
import PantallaCompleta from '@/components/PantallaCompleta';

/**
 * Dar de alta a un cliente sin esperar a que se registre.
 *
 * Andrés, 24 sep 2026: "que la app le pida al coach Nombre del cliente,
 * Apellido del cliente (QUE NO LE PIDA CORREO), y que ya con el nombre y
 * apellido se le pueda picar un botón de generar link de invitación... desde
 * que el coach genera el link, el cliente se agrega a su lista y puede ir
 * trabajando en el atleta aunque el atleta aún no active su cuenta".
 *
 * Dos campos y un botón. El correo es cosa del cliente, no del coach: él no
 * tiene por qué saberlo ni tener que preguntárselo antes de poder trabajar.
 *
 * «INVITAR A UNA PERSONA» (7 dic 2026): además, qué incluye (chat y revisión de técnica, como al vender un plan en la vitrina) y, si quiere, un
 * plan (programa o rutina de Mis planes). El plan se asigna DESPUÉS de crear al atleta, por el mismo camino que «Asignar de Mis planes»; si
 * falla, el atleta queda creado igual y se avisa.
 */
export default function AgregarAtleta({ onCerrar, onCreado, onSinLugares }) {
  const { t } = usePalabras();
  const { user } = useAuth();
  const [incluye, setIncluye] = useState({ chat: true, tecnica: true });
  const [plan, setPlan] = useState(null); // un item de Mis planes (programa o rutina), o null = «Sin plan por ahora»
  const [eligiendoPlan, setEligiendoPlan] = useState(false);
  const [planFallo, setPlanFallo] = useState(false);
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState(null); // { token, full_name }
  const [copiado, setCopiado] = useState(false);
  const [verQR, setVerQR] = useState(false);

  const liga = listo ? ligaDeInvitacion(listo.token) : '';

  async function generar(e) {
    e.preventDefault();
    if (!nombre.trim()) return;
    setError('');
    setCreando(true);
    try {
      const r = await invitarAtleta({ nombre: nombre.trim(), apellido: apellido.trim(), chat: incluye.chat, tecnica: incluye.tecnica });
      // El plan, ya con el atleta creado. Si falla, el atleta queda igual y se avisa en «Listo».
      if (plan) {
        try {
          const datos = await abrirItem(plan);
          const delPlan = plan.tipo === 'programa' ? planDePrograma(datos) : planDeRutina(datos);
          await asignarPlan({ atletaId: r.atleta_id, profesionalId: null, creadorId: user?.id, nombre: plan.nombre, plan: delPlan });
        } catch {
          setPlanFallo(true);
        }
      }
      setListo(r);
      // Se avisa ya: el atleta existe desde este momento y tiene que aparecer
      // en la lista aunque el coach todavía no cierre esta ventana.
      onCreado?.(r);
    } catch (err) {
      // Se llenaron los lugares gratis: no es un error de captura, es otro camino (comprar o pagar lugares).
      if (err instanceof ErrorDeLimite && onSinLugares) onSinLugares(err);
      else setError(err.message);
    } finally {
      setCreando(false);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(liga);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Safari niega el portapapeles si la llamada no nace de un toque, y en
      // http a secas directamente no existe. Se deja el texto seleccionable
      // para copiarlo a mano; avisar de un fallo que no puede arreglar no
      // ayuda a nadie.
      setCopiado(false);
    }
  }

  async function compartir() {
    try {
      await navigator.share({
        title: 'Tu invitación a Training Lab',
        text: `${listo.full_name}, aquí está tu acceso a Training Lab:`,
        url: liga,
      });
    } catch {
      // Cancelar la hoja de compartir llega como error. No es un fallo.
    }
  }

  const campo = (etiqueta, valor, set, props = {}) => (
    <label style={{ display: 'block' }}>
      <span style={{ display: 'block', fontSize: 13.5, fontWeight: 600, color: KP.ink2, marginBottom: 6 }}>
        {etiqueta}
      </span>
      <input
        value={valor}
        onChange={(e) => set(e.target.value)}
        style={{
          width: '100%', boxSizing: 'border-box', border: 'none',
          borderRadius: UI.rCampo, padding: '14px 14px', background: UI.relleno, outline: 'none',
          fontFamily: FONT, fontSize: 16, fontWeight: 600, color: T.text,
        }}
        {...props}
      />
    </label>
  );

  return (
    <>
    <PantallaCompleta capa="ventana"
      onMouseDown={onCerrar}
      style={{
        background: 'rgba(17,19,24,0.5)',
        backdropFilter: 'blur(4px)', WebkitBackdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: 18,
      }}
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="animate-fade-in"
        style={{
          width: '100%', maxWidth: 420, background: UI.fondo, borderRadius: 24,
          boxShadow: KP.shPop, fontFamily: FONT,
          padding: '20px 20px 18px', maxHeight: '88svh', overflowY: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 40, height: 40, borderRadius: 13, flexShrink: 0, display: 'grid', placeItems: 'center',
              background: KP.blueSoft, color: KP.blue,
            }}>
              <UserPlus size={19} />
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: -0.3, color: T.text }}>
              {t(listo ? 'Listo, ya es tu atleta' : 'Invitar a una persona')}
            </div>
          </div>
          <button
            type="button" onClick={onCerrar} aria-label="Cerrar"
            style={{ border: 'none', background: UI.relleno, cursor: 'pointer', color: KP.ink2, width: 34, height: 34, borderRadius: 11, display: 'grid', placeItems: 'center', flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>

        {!listo ? (
          <form onSubmit={generar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {campo(t('Nombre del cliente'), nombre, setNombre, { placeholder: 'Juan', autoFocus: true, required: true })}
            {campo(t('Apellido del cliente'), apellido, setApellido, { placeholder: 'Pérez' })}

            <p style={{ fontSize: 13, color: T.text2, lineHeight: 1.5, margin: 0, fontWeight: 500 }}>
              {t('No hace falta su correo. En cuanto generes el link ya aparece en tu lista y puedes armarle el plan, aunque todavía no haya entrado.')}
            </p>

            <GrupoIncluye valor={incluye} onCambio={setIncluye} pie="Son las mismas opciones que al vender un plan en la vitrina." />
            <Grupo titulo={t('Plan asignado')} pie="Siempre se asigna una copia.">
              <Fila
                texto={plan ? plan.nombre : t('Sin plan por ahora')}
                detalle={plan
                  ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}><Pastilla>{ETIQUETA_DE_TIPO[plan.tipo]}</Pastilla>{textoDeResumen(plan.tipo, plan.resumen)}</span>
                  : 'Puedes asignarlo después.'}
                izquierda={plan
                  ? (() => { const Icono = ICONO_DE_TIPO[plan.tipo]; return <IconoDeFila color={COLOR_DE_TIPO[plan.tipo]} fondo={FONDO_DE_TIPO[plan.tipo]}><Icono size={17} /></IconoDeFila>; })()
                  : <IconoDeFila><ClipboardList size={17} /></IconoDeFila>}
                onClick={() => setEligiendoPlan(true)}
              />
            </Grupo>
            <div style={{ background: UI.relleno, borderRadius: 12, padding: '11px 13px', fontSize: 13.5, fontWeight: 600, color: T.text2, lineHeight: 1.45 }}>
              Esta invitación no genera cobros dentro de la app.
            </div>
            {error && (
              <div role="alert" style={{
                background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 11,
                padding: '11px 13px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.45,
              }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={creando || !nombre.trim()}
              style={{
                marginTop: 2, width: '100%', minHeight: UI.altoBoton, padding: '0 18px', borderRadius: UI.rBoton, border: 'none',
                background: KP.blue, color: '#fff',
                cursor: creando || !nombre.trim() ? 'default' : 'pointer',
                opacity: creando || !nombre.trim() ? 0.55 : 1,
                fontFamily: FONT, fontSize: 16, fontWeight: 700, boxShadow: '0 8px 20px rgba(30,64,224,0.22)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 9,
                touchAction: 'manipulation',
              }}
            >
              {creando && <Loader2 size={17} className="spin" />}
              {creando ? 'Creando…' : 'Generar link de invitación'}
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p style={{ fontSize: 14.5, color: T.text2, lineHeight: 1.5, margin: 0, fontWeight: 500 }}>
              <strong style={{ color: T.text }}>{listo.full_name}</strong> ya está en tu lista.
              Mándale este link para que arme su cuenta.
            </p>
            {planFallo && (
              <div role="alert" style={{ background: 'rgba(220,38,38,0.08)', color: T.danger, borderRadius: 11, padding: '11px 13px', fontSize: 13.5, fontWeight: 600, lineHeight: 1.45 }}>
                {t('El plan no se pudo asignar. Asígnalo desde su perfil.')}
              </div>
            )}

            {/* A la vista y seleccionable: si el portapapeles falla —Safari es
                quisquilloso— todavía se puede copiar a mano. */}
            <div style={{
              background: UI.tarjeta, borderRadius: UI.rCampo,
              padding: '13px 14px', fontSize: 13.5, fontWeight: 600, color: T.text2,
              wordBreak: 'break-all', lineHeight: 1.5, userSelect: 'all',
            }}>
              {liga}
            </div>

            <div style={{ display: 'flex', gap: 9 }}>
              <button
                type="button"
                onClick={copiar}
                style={{
                  flex: 1, minHeight: 50, borderRadius: UI.rBoton, cursor: 'pointer', border: 'none',
                  background: copiado ? KP.blueSoft : UI.relleno, color: copiado ? KP.blue : T.text,
                  fontFamily: FONT, fontSize: 15, fontWeight: 700, touchAction: 'manipulation',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                }}
              >
                {copiado ? <Check size={17} /> : <Copy size={16} />}
                {copiado ? 'Copiado' : 'Copiar'}
              </button>
              {typeof navigator !== 'undefined' && navigator.share && (
                <button
                  type="button"
                  onClick={compartir}
                  style={{
                    flex: 1, minHeight: 50, borderRadius: UI.rBoton, border: 'none', cursor: 'pointer',
                    background: KP.blue, color: '#fff',
                    fontFamily: FONT, fontSize: 15, fontWeight: 700, boxShadow: '0 8px 20px rgba(30,64,224,0.22)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                    touchAction: 'manipulation',
                  }}
                >
                  <Share2 size={16} /> Compartir
                </button>
              )}
            </div>

            {/* Andrés, 29 sep 2026: un botón que lo genere, no un código siempre a la
                vista. Para el paciente que está sentado enfrente y no tiene a mano
                el link: lo escanea con la cámara y listo. */}
            <button
              type="button"
              onClick={() => setVerQR(true)}
              className="kp-press"
              style={{
                width: '100%', minHeight: 50, borderRadius: UI.rBoton, cursor: 'pointer',
                border: 'none', background: UI.tarjeta, color: KP.blue, boxShadow: UI.sombraGrupo,
                fontFamily: FONT, fontSize: 15, fontWeight: 700, touchAction: 'manipulation',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              }}
            >
              <QrCode size={17} /> Mostrar QR
            </button>

            <p style={{ fontSize: 12.5, color: T.text3, lineHeight: 1.5, margin: 0, fontWeight: 500 }}>
              {t('El link no caduca. Deja de servir cuando lo use, o si desactivas o eliminas al atleta desde tu lista.')}
            </p>

            <button
              type="button"
              onClick={onCerrar}
              style={{
                width: '100%', minHeight: 50, borderRadius: UI.rBoton, cursor: 'pointer',
                border: 'none', background: UI.relleno, color: T.text,
                fontFamily: FONT, fontSize: 15, fontWeight: 700, touchAction: 'manipulation',
              }}
            >
              Terminar
            </button>
          </div>
        )}

        <style>{'.spin{animation:spin .8s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}'}</style>
      </div>
      {/* Adentro de esta ventana: así queda encima de ella (`lib/capas.js`, `capaEncimaDe`). Solo programas y rutinas: un workout necesita un día
          dentro de un plan, y el atleta nuevo no tiene plan. */}
      {eligiendoPlan && (
        // El fondo de esta ventana la cierra con `onMouseDown`, y en React el toque sube aunque el selector vaya en un portal: se detiene aquí.
        <div onMouseDown={(e) => e.stopPropagation()}>
        <SelectorDeMisPlanes
          tipos={['programa', 'rutina']} titulo={t('Plan asignado')} subtitulo="Siempre se asigna una copia."
          primera={{ texto: t('Sin plan por ahora'), detalle: 'Puedes asignarlo después.', elegida: !plan, onElegir: () => { setPlan(null); setEligiendoPlan(false); } }}
          elegido={plan ? claveDeItem(plan) : null}
          onElegir={(item) => { setPlan(item); setEligiendoPlan(false); }}
          onCerrar={() => setEligiendoPlan(false)}
        />
        </div>
      )}
    </PantallaCompleta>
    {/* Aparte del diálogo: pantalla completa, blanca, para que la cámara del
        paciente lo lea sin estorbos. */}
    {verQR && <MostrarQR liga={liga} nombre={listo.full_name} onCerrar={() => setVerQR(false)} />}
    </>
  );
}
