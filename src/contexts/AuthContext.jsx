import {
  createContext, useContext, useEffect, useRef, useState, useCallback, useMemo,
} from 'react';
import { supabase } from '@/lib/supabase';
import { updateProfile as apiUpdateProfile } from '@/lib/api';
import { COLUMNAS_PERFIL } from '@/lib/perfilColumnas';
import { olvidaLugar } from '@/lib/lugar';
import { olvidaDispositivo } from '@/lib/avisosPush';
import { pideCodigoDeCorreo } from '@/lib/correoDeLaCuentaApi';
import { guardaCorreoPorConfirmar } from '@/lib/correos';
import { conCopiaEnElTelefono, guardaEnElTelefono, leeDelTelefono } from '@/lib/almacenDelTelefono';
import { cierraCuentaEnElTelefono, guardaLoUltimoDe, usaCuenta } from '@/lib/colaDelTelefono';
import { cargaElPerfil } from '@/lib/cargaDelPerfil';
import { APP_ID } from '@/lib/laApp';
import { mandaCodigoDeApple, mandaPermisoDeLaWeb } from '@/lib/permisoDeApple';
import { vuelveLaCarga } from '@/lib/cargaDeArranque';
import { alVolverLaSenal, esFaltaDeSenal, haySenalAhora, marcaConSenal, marcaSinSenal, sinRedEnElTelefono } from '@/lib/senal';

const AuthContext = createContext(null);

/* SIN CONEXIÓN EN EL IPHONE (1 nov 2026, encargo «sin conexión», parte 2; ver `docs/sin-conexion.md`).
   · LA SESIÓN. Supabase guarda la sesión en el teléfono, pero su llave de entrada dura una hora. Si se abre la app sin señal después de esa hora, `getSession` no la
     puede renovar y contesta «sin sesión»… aunque la sesión sigue guardada (no la borra: sabe que es falta de señal). Antes eso mandaba a la pantalla de entrar,
     sin señal para entrar. Ahora, en la app y solo por falta de señal, se usa la sesión guardada: la app abre con la copia del teléfono, y en cuanto vuelve la señal
     Supabase la renueva sola (`TOKEN_REFRESHED`). Si al volver la señal la sesión ya no sirve (se cerró desde otro aparato), Supabase avisa `SIGNED_OUT` y se sale.
   · EL PERFIL. Se guarda una copia en el teléfono cada vez que se lee; sin señal se usa esa (y se vuelve a leer en cuanto vuelve la señal).
   · CERRAR SESIÓN SIN SEÑAL. Supabase no puede avisarle al servidor y dejaba la sesión puesta (el botón parecía no hacer nada): ahora se quita del teléfono igual.
     Al salir se borran las copias de esa cuenta y queda solo lo que falta subir, que espera a que la misma cuenta vuelva a entrar (`cierraCuentaEnElTelefono`). */
const claveDePerfil = (uid) => `tl:perfil:${uid}`;
const claveDeSesion = () => supabase.auth.storageKey ?? `sb-${new URL(import.meta.env.VITE_SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

/** La sesión que Supabase dejó guardada en el teléfono (aunque su llave de entrada esté vencida), o `null`. Solo para abrir sin señal. */
function sesionGuardada() {
  try {
    const s = JSON.parse(window.localStorage.getItem(claveDeSesion()) || 'null');
    return s?.user?.id && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}

/** Quita la sesión de ESTE aparato sin preguntarle al servidor (cerrar sesión sin señal). Las de otros aparatos siguen. */
function quitaSesionDelTelefono() {
  try {
    const clave = claveDeSesion();
    for (const k of [clave, `${clave}-code-verifier`, `${clave}-user`]) window.localStorage.removeItem(k);
  } catch { /* sin almacenamiento: no había sesión guardada */ }
}

const SIGNUP_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/signup`;
const LOGIN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/login`;
const ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
// «Continuar con Google» en la app de iPhone (Google Cloud, proyecto training-lab-web). Son públicos: viajan dentro de la app.
const GOOGLE_IOS_CLIENT_ID = '482280285445-503dd9vec3lcsitil75gm5c3jp37nudm.apps.googleusercontent.com';
const GOOGLE_WEB_CLIENT_ID = '482280285445-ahnlv24sralrk5o4usf1ek301joohnd9.apps.googleusercontent.com';

/* EL ENLACE DE «OLVIDÉ MI CONTRASEÑA» (15 oct 2026). Supabase manda a la persona de vuelta a la app con `#…type=recovery` (enlace bueno) o `#error=…&error_code=otp_expired`
   (vencido o ya usado). Se lee AQUÍ, al cargar el archivo: el cliente de Supabase borra esa parte de la dirección en cuanto la procesa. */
const HASH = typeof window !== 'undefined' ? window.location.hash : '';
const ENLACE_DE_RECUPERACION = /[#&]type=recovery\b/.test(HASH);
const ENLACE_VENCIDO = /[#&]error_code=otp_expired\b/.test(HASH);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  // Entró por el enlace de recuperar contraseña: lo único que se le enseña es «Pon una contraseña nueva» (ver `features/auth/NuevaContrasena.jsx`).
  const [recuperando, setRecuperando] = useState(ENLACE_DE_RECUPERACION);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  // El perfil no pudo cargarse tras varios intentos (señal mala, o la cuenta no tiene perfil): la pantalla de carga deja de girar sola y ofrece reintentar o salir (auditoría p43).
  const [perfilFalla, setPerfilFalla] = useState(false);
  const [intentoPerfil, setIntentoPerfil] = useState(0);

  // Bootstrap session + subscribe to auth changes
  // La sesión que se ve, para `signOut` y para saber si alguien acaba de entrar (que no depende de ella para no rehacerse en cada cambio de sesión).
  const sesionVista = useRef(null);
  useEffect(() => { sesionVista.current = session; }, [session]);

  useEffect(() => {
    let mounted = true;
    /* SIN SEÑAL Y CON LA LLAVE VENCIDA, NO SE ESPERA (1 nov 2026). Para renovarla, Supabase reintenta hasta 30 s antes de contestar (la prueba de WebKit se quedó
       en «Cargando…» todo ese rato). En la app, si la llave guardada ya venció (o vence en menos de 90 s, lo que Supabase cuenta como vencida) y se sabe que no hay
       señal, se abre de una vez con la sesión guardada; si no se sabe, se le dan 4 s a Supabase. Lo que conteste después manda: otra sesión (la renovó) la
       reemplaza; «no hay sesión» por señal no cambia nada; «no hay sesión» por otra cosa (ya no sirve) saca a la persona. */
    const guardada = conCopiaEnElTelefono() ? sesionGuardada() : null;
    const necesitaRed = !!guardada && (guardada.expires_at ?? 0) * 1000 - Date.now() < 90_000;
    let decidido = false;
    let atajo = null;
    const usaLaGuardada = () => {
      if (!mounted || decidido) return;
      decidido = true;
      marcaSinSenal();
      setSession(guardada);
      setLoading(false);
    };
    if (necesitaRed) {
      if (!haySenalAhora()) usaLaGuardada();
      else atajo = setTimeout(usaLaGuardada, 4000);
    }
    supabase.auth.getSession().then(({ data, error }) => {
      clearTimeout(atajo);
      if (!mounted) return;
      let s = data.session ?? null;
      const porSenal = !!error && esFaltaDeSenal(error);
      // Sin señal y con la llave vencida: la sesión guardada (ver arriba). Solo en la app, y solo si el fallo fue de señal.
      if (!s && porSenal && conCopiaEnElTelefono()) {
        s = sesionGuardada();
        if (s) marcaSinSenal();
      }
      if (decidido) {
        // Ya se abrió con la guardada: solo cambia si Supabase la renovó o si dice que ya no sirve (y no fue por señal).
        if (data.session) setSession(data.session);
        else if (!porSenal) setSession(null);
        return;
      }
      decidido = true;
      setSession(s);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, sess) => {
      if (evento === 'PASSWORD_RECOVERY') setRecuperando(true);
      // La web volvió de Apple: su permiso se guarda en el servidor, para retirarlo si un día elimina su cuenta (`lib/permisoDeApple.js`).
      if (evento === 'SIGNED_IN' || evento === 'INITIAL_SESSION') mandaPermisoDeLaWeb(sess);
      // «INITIAL_SESSION» sin sesión no saca a nadie: lo decide `getSession` (arriba), que sabe si fue falta de señal. Salir de verdad es «SIGNED_OUT».
      if (evento === 'INITIAL_SESSION' && !sess) return;
      // Alguien acaba de entrar (no había sesión): la pantalla azul del arranque, hasta que el perfil y Home estén listos (`lib/cargaDeArranque.js`).
      if (evento === 'SIGNED_IN' && sess && !sesionVista.current) vuelveLaCarga();
      setSession(sess ?? null);
    });
    return () => {
      mounted = false;
      clearTimeout(atajo);
      sub.subscription.unsubscribe();
    };
  }, []);

  // La cola del teléfono es de la cuenta que entró (y de nadie al salir).
  const uidDeLaSesion = session?.user?.id ?? null;
  useEffect(() => { usaCuenta(uidDeLaSesion); }, [uidDeLaSesion]);

  /* Carga el perfil cada vez que cambia quien entró. Con mala señal ANTES se quedaba en «Cargando tu perfil…» para siempre, sin reintentar ni dar salida (auditoría p43, 17 oct
     2026). Ahora reintenta solo (3 veces, esperando 2 y 4 s) y, si no se logra, avisa (`perfilFalla`) para que la pantalla deje reintentar o salir.
     En la app, sin señal, la copia del teléfono (1 nov 2026): de una vez si se sabe que no hay señal, o en cuanto un intento falla por señal.
     Y pase lo que pase, a los 15 s sin perfil también avisa (2 nov 2026: el build 74 se quedaba girando porque la lectura de la copia no contestaba nunca).
     Si el perfil llega después, entra igual. El camino entero está en `lib/cargaDelPerfil.js` (se prueba en Node con un reloj falso). */
  const perfilDeLaCopia = useRef(false);
  useEffect(() => {
    const uid = session?.user?.id;
    if (!uid) {
      setProfile(null);
      setPerfilFalla(false);
      perfilDeLaCopia.current = false;
      return undefined;
    }
    setPerfilFalla(false);
    const conCopia = conCopiaEnElTelefono();
    return cargaElPerfil({
      uid,
      // Con su tope de 3 s: si el teléfono no contesta, se sigue sin copia (`lib/almacenDelTelefono.js`).
      leeCopia: conCopia ? () => leeDelTelefono(claveDePerfil(uid)) : null,
      pide: () => supabase.from('profiles').select(COLUMNAS_PERFIL).eq('id', uid).maybeSingle(),
      haySenal: haySenalAhora,
      alSinSenal: marcaSinSenal,
      alPerfil: (perfil, { deLaCopia }) => {
        perfilDeLaCopia.current = deLaCopia;
        setPerfilFalla(false);
        setProfile(perfil);
        if (deLaCopia) return;
        marcaConSenal();
        if (conCopia) guardaEnElTelefono(claveDePerfil(uid), perfil);
      },
      alFalla: () => setPerfilFalla(true),
    });
  }, [session?.user?.id, intentoPerfil]);

  // El perfil salió de la copia: en cuanto vuelve la señal se lee el de verdad (sin quitar el que ya se ve).
  useEffect(() => alVolverLaSenal(() => { if (perfilDeLaCopia.current) setIntentoPerfil((n) => n + 1); }), []);

  /** «Reintentar» de la pantalla de carga del perfil. */
  const reintentaPerfil = useCallback(() => setIntentoPerfil((n) => n + 1), []);

  // Login with username OR email + password
  /**
   * Entrar con correo o con nombre de usuario.
   *
   * Con CORREO se entra directo contra Supabase Auth, como siempre.
   *
   * Con NOMBRE DE USUARIO hay que traducirlo a correo, y eso lo hace ahora una
   * función del servidor (`login`). Antes lo preguntaba el navegador con
   * `rpc/email_for_login`, que no pide sesión: cualquiera que supiera un nombre
   * de usuario obtenía el correo de esa persona. El de un coach se comparte
   * para registrarse, así que bastaba con eso.
   */
  const signIn = useCallback(async (identifier, password) => {
    const id = (identifier ?? '').trim();
    if (!id) return { error: { message: 'Ingresa tu usuario o correo' } };

    if (id.includes('@')) {
      const { error } = await supabase.auth.signInWithPassword({ email: id, password });
      if (error) {
        const msg = /invalid login credentials/i.test(error.message)
          ? 'Usuario o contraseña incorrectos'
          : error.message;
        return { error: { message: msg } };
      }
      return { error: null };
    }

    const res = await fetch(LOGIN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: ANON_KEY,
        Authorization: `Bearer ${ANON_KEY}`,
      },
      body: JSON.stringify({ identificador: id, password }),
    }).catch(() => null);
    if (!res) return { error: { message: 'No se pudo contactar al servidor. Revisa tu conexión.' } };

    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { error: { message: body?.error || 'Usuario o contraseña incorrectos' } };

    // La función devuelve la sesión ya abierta; aquí solo se guarda.
    const { error } = await supabase.auth.setSession({
      access_token: body.access_token,
      refresh_token: body.refresh_token,
    });
    return { error: error ? { message: error.message } : null };
  }, []);

  // Register via Edge Function (creates a confirmed user), then auto sign-in
  const signUp = useCallback(async ({ username, email, password, fullName, accountType, coachUsername, genero, profesion, inicioPaso, ficha, fechaNacimiento }) => {
    // «zz_…» es el prefijo de las cuentas de prueba del dueño (sale en su panel con «Contraseña nueva» y «Borrar»): una persona real no lo puede escoger (auditoría p124).
    if (/^zz_/i.test(String(username ?? '').trim())) {
      return { error: { message: 'Ese usuario está reservado. Escoge otro.' } };
    }
    let res;
    try {
      res = await fetch(SIGNUP_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: ANON_KEY,
          Authorization: `Bearer ${ANON_KEY}`,
        },
        body: JSON.stringify({
          username,
          email: email || undefined,
          password,
          full_name: fullName || undefined,
          account_type: accountType || 'athlete',
          coach_username: coachUsername || undefined,
          genero: genero || undefined,
          profesion: profesion || undefined,
          // El inicio nuevo pregunta lo demás DESPUÉS, pantalla por pantalla (ver `features/inicio`).
          inicio_paso: inicioPaso || undefined,
          // La prueba de que ya escribió el código de ESE correo (`correo-previo`): con ella la cuenta nace con el correo confirmado (31 oct 2026).
          ficha_de_correo: ficha || undefined,
          fecha_nacimiento: fechaNacimiento || undefined,
        }),
      });
    } catch {
      return { error: { message: 'No se pudo conectar con el servidor' } };
    }

    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      // Red de seguridad: si el servidor manda un error vacio o un objeto, no
      // se le enseña "{}" a la persona (paso de verdad). Se prefiere un texto
      // que al menos diga que hacer.
      const crudo = body?.error;
      const texto = typeof crudo === 'string' && crudo.trim() && crudo.trim() !== '{}'
        ? crudo
        : `No se pudo crear la cuenta (error ${res.status}). Inténtalo de nuevo, y si sigue igual avísale al administrador.`;
      return { error: { message: texto, codigo: body?.codigo } };
    }

    const loginEmail = body?.email || email;
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password,
    });
    // El correo que escribió NO queda como correo de la cuenta hasta probar que es suyo (lote 1 de seguridad, 25 oct 2026): el servidor
    // devuelve `correo_pendiente`, aquí se le manda el código de 6 números y se deja apuntado para que Mi perfil → Correo lo retome.
    // `envio` es la promesa de ese envío: el inicio la sigue para decir si salió o por qué no (31 oct 2026; antes se mandaba a ciegas).
    let envio = null;
    if (!error && body?.correo_pendiente) {
      guardaCorreoPorConfirmar(body.correo_pendiente);
      envio = pideCodigoDeCorreo(body.correo_pendiente, password);
      envio.catch(() => { /* lo enseña «Escribe el código»; Mi perfil → Correo permite pedirlo otra vez */ });
    }
    return { error: error ? { message: error.message } : null, correoPendiente: error ? null : (body?.correo_pendiente ?? null), envio };
  }, []);

  /* Entrar con Google.
     APAGADO hasta que existan las llaves: el botón solo se dibuja si
     `VITE_GOOGLE_LOGIN` vale "1", y Supabase además tiene que tener el
     proveedor encendido. Ver `docs/entrar-con-google.md`.

     No hace falta nada más en la app: Supabase crea la cuenta y el disparador
     `handle_new_user` le arma el perfil con un usuario sacado del correo (ya
     sin choques ni caracteres raros, migración `usuario_automatico_sin_choques`).
     Quien entre así puede cambiarse el usuario en "Mi perfil". */
  const entrarConGoogle = useCallback(async () => {
    /* En la app de iPhone (30 oct 2026): la hoja de Google del propio iPhone, no la página web. Google bloquea su entrada dentro de una app
       («disallowed_useragent») y no regresa a `capacitor://localhost`. Igual que Apple: Google da una identidad (idToken) y Supabase la cambia por una
       sesión. Va con un «nonce»: Google mete su huella (SHA-256) en la identidad y Supabase la compara con el original, así una identidad robada no sirve.
       Los dos ID de cliente son públicos (viajan dentro de la app): el del iPhone (la hoja) y el web (a quién va dirigida la identidad, el que Supabase acepta). */
    if (window.Capacitor?.isNativePlatform?.()) {
      try {
        const { SocialLogin } = await import('@capgo/capacitor-social-login');
        await SocialLogin.initialize({ google: { iOSClientId: GOOGLE_IOS_CLIENT_ID, iOSServerClientId: GOOGLE_WEB_CLIENT_ID, webClientId: GOOGLE_WEB_CLIENT_ID, mode: 'online' } });
        const nonce = crypto.randomUUID();
        const huella = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce)))).map((b) => b.toString(16).padStart(2, '0')).join('');
        const { result } = await SocialLogin.login({ provider: 'google', options: { scopes: ['email', 'profile'], nonce: huella } });
        if (!result?.idToken) return { error: { message: 'Google no mandó la identidad. Inténtalo otra vez.' } };
        const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: result.idToken, nonce });
        if (error) return { error: { message: 'No se pudo entrar con Google. Inténtalo otra vez.' } };
        return { error: null };
      } catch (e) {
        // Cerrar la hoja de Google sin elegir no es un error.
        if (/cancel/i.test(String(e?.message ?? e))) return { error: null, cancelado: true };
        return { error: { message: 'No se pudo abrir la entrada con Google.' } };
      }
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) return { error: { message: 'No se pudo abrir la entrada con Google.' } };
    return { error: null };
  }, []);

  /* «Continuar con Apple» (24 oct 2026). Dos puertas:
       · App de iPhone: con el sistema de Apple (Face ID, «Ocultar mi correo»). Apple da una identidad (idToken) y Supabase la cambia por una sesión.
       · Web: ventana de Apple y regreso a la página (OAuth). Usa el Services ID `com.traininglabapp.web` y una clave secreta que CADUCA a los 6 meses
         (`scripts/apple-secreto.py`; se renueva sola cada 3 meses). Si caduca, solo falla esta puerta: la del iPhone y las demás entradas siguen. Necesita que el proveedor Apple esté encendido en Supabase (Authentication → Providers → Apple, con el Bundle ID
     `com.traininglabapp.app` en «Client IDs»). Si la cuenta no existe se crea, igual que con Google: `handle_new_user` le arma el perfil y la bienvenida pregunta lo demás. */
  const entrarConApple = useCallback(async () => {
    if (!window.Capacitor?.isNativePlatform?.()) {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: window.location.origin } });
      if (error) return { error: { message: 'No se pudo abrir la entrada con Apple.' } };
      return { error: null };
    }
    try {
      const { SocialLogin } = await import('@capgo/capacitor-social-login');
      await SocialLogin.initialize({ apple: { clientId: APP_ID } }); // Training Lab o TL Completa (`lib/laApp.js`): las dos están en «Client IDs» de Supabase
      const { result } = await SocialLogin.login({ provider: 'apple', options: { scopes: ['email', 'name'] } });
      if (!result?.idToken) return { error: { message: 'Apple no mandó la identidad. Inténtalo otra vez.' } };
      const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: result.idToken });
      if (error) return { error: { message: 'No se pudo entrar con Apple. Revisa que el proveedor esté encendido.' } };
      // El código de un solo uso de Apple (el plugin lo entrega en `accessToken`): el servidor lo cambia por el permiso que se retira al eliminar la cuenta.
      mandaCodigoDeApple({ cliente: APP_ID, codigo: result.accessToken?.token, llave: data?.session?.access_token });
      return { error: null };
    } catch (e) {
      // Cerrar la hoja de Apple sin elegir no es un error.
      if (/cancel/i.test(String(e?.message ?? e))) return { error: null, cancelado: true };
      return { error: { message: 'No se pudo abrir la entrada con Apple.' } };
    }
  }, []);

  // Cierra SOLO esta sesión. Sin `scope`, Supabase cierra TODAS las del usuario
  // ("global"), y eso incluye los permisos que dio a su IA (ChatGPT, Claude,
  // Codex, Hermes): el 26 sep 2026 Andrés cerró sesión en la compu y a su
  // ChatGPT se le murió la conexión ("refresh token not found"). Para quitarle
  // el acceso a una IA está "Desconectar" en Conectar con IA.
  const signOut = useCallback(async () => {
    // Quien entre después no hereda el lugar donde estaba esta persona.
    olvidaLugar();
    // Ni sus avisos: este iPhone deja de recibir los de esta cuenta (con la sesión todavía puesta, para poder decírselo al servidor).
    await olvidaDispositivo();
    // De quién es la sesión: la que se ve (no se le pregunta a Supabase: sin señal tardaría hasta 30 s en contestar).
    const uid = sesionVista.current?.user?.id ?? sesionGuardada()?.user?.id ?? null;
    // Lo último que se anotó queda en el teléfono antes de salir (y se sube cuando esta cuenta vuelva a entrar).
    await guardaLoUltimoDe(uid);
    if (conCopiaEnElTelefono() && sinRedEnElTelefono()) {
      // En la app y sin red: Supabase no puede avisarle al servidor y tardaría hasta 30 s en rendirse. Se quita la sesión de este teléfono de una vez.
      quitaSesionDelTelefono();
      setSession(null);
    } else {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      // En la web, como antes (ahí varias pestañas comparten la sesión y Supabase les avisa a todas cuando sale bien).
      if (error && conCopiaEnElTelefono()) {
        if (!esFaltaDeSenal(error)) return; // no se pudo salir (el servidor dijo que no): todo se queda como estaba
        // Sin señal Supabase no puede avisarle al servidor y deja la sesión puesta: se quita de este teléfono de todos modos.
        quitaSesionDelTelefono();
        setSession(null);
      }
    }
    // Las copias de esta cuenta se van del teléfono; lo que falta subir se queda, solo para ella.
    await cierraCuentaEnElTelefono(uid);
    setProfile(null);
  }, []);

  // Actualiza el perfil propio y refleja el cambio en memoria al instante.
  const updateProfile = useCallback(async (patch) => {
    const uid = session?.user?.id;
    if (!uid) return { error: { message: 'Sesión no válida' } };
    try {
      const row = await apiUpdateProfile(uid, patch);
      setProfile(row);
      return { error: null, profile: row };
    } catch (e) {
      return { error: { message: e.message || 'No se pudo guardar' } };
    }
  }, [session?.user?.id]);

  const refreshProfile = useCallback(async () => {
    const uid = session?.user?.id;
    if (!uid) return;
    const { data, error } = await supabase
      .from('profiles')
      .select(COLUMNAS_PERFIL)
      .eq('id', uid)
      .maybeSingle();
    if (error) return; // sin señal: se queda el que ya estaba
    setProfile(data ?? null);
  }, [session?.user?.id]);

  /** Pide el enlace para poner una contraseña nueva. NO dice si el correo existe (`AVISO_ENLACE_ENVIADO` es el mismo siempre). Regresa `{ error }`. */
  const pedirRecuperacion = useCallback(async (correo) => {
    const { error } = await supabase.auth.resetPasswordForEmail(String(correo ?? '').trim(), { redirectTo: `${window.location.origin}/` });
    return { error };
  }, []);

  /** Ya con el enlace abierto: pone la contraseña nueva y deja entrar. Regresa `{ error }`. */
  const ponerContrasenaNueva = useCallback(async (nueva) => {
    const { error } = await supabase.auth.updateUser({ password: nueva });
    if (!error) setRecuperando(false);
    return { error };
  }, []);

  /** «Mejor no»: se sale de la pantalla de contraseña nueva y se cierra esa sesión de recuperación. */
  const cancelarRecuperacion = useCallback(async () => {
    setRecuperando(false);
    await supabase.auth.signOut();
  }, []);

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      role: profile?.role ?? null,
      isAdmin: profile?.role === 'admin',
      loading,
      perfilFalla,
      reintentaPerfil,
      signIn,
      signUp,
      signOut,
      entrarConGoogle,
      entrarConApple,
      appleDisponible: true,
      // En la app de iPhone, siempre (entrada nativa, 30 oct 2026); en la web, cuando `VITE_GOOGLE_LOGIN` vale "1" (ver `docs/entrar-con-google.md`).
      googleDisponible: !!window.Capacitor?.isNativePlatform?.() || import.meta.env.VITE_GOOGLE_LOGIN === '1',
      updateProfile,
      refreshProfile,
      recuperando,
      enlaceVencido: ENLACE_VENCIDO,
      pedirRecuperacion,
      ponerContrasenaNueva,
      cancelarRecuperacion,
    }),
    [session, profile, loading, perfilFalla, reintentaPerfil, signIn, signUp, signOut, entrarConGoogle, entrarConApple, updateProfile, refreshProfile, recuperando, pedirRecuperacion, ponerContrasenaNueva, cancelarRecuperacion],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}
