/* LA APP ANOTA SUS FALLAS (24 dic 2026, encargo «el entreno nunca se traba», punto 8). Antes solo salían en la consola, que nadie ve en un iPhone.
   Una fila en `fallas_de_la_app` (docs/sql/2026-12-24-fallas-de-la-app.sql): fecha, cuál app, versión, iOS, pantalla, qué falló y la cuenta. Solo el dueño las lee
   (`ver_fallas_de_la_app` en el conector). Sin datos de la persona: ver `fallaLimpia.js`.

   Nunca detiene nada: se anota en el teléfono al instante y se sube aparte; sin internet o sin sesión, espera ahí. Si algo de esto falla, no pasa nada. */

import { supabase } from './supabase.js';
import { enLaApp } from './nativo.js';
import { ES_TL_PRUEBAS } from './laApp.js';
import { estadoDelReloj } from './relojApple.js';
import { versionDeIos } from './saludPermiso.js';
import { cabeOtra, fallaLimpia } from './fallaLimpia.js';

const LLAVE = 'tl:fallas';
const SEMANA = 7 * 24 * 3600 * 1000;
const anotadas = new Map();
let pantallaActual = null;
let cuentaActual = null;
let subiendo = false;

/** La pantalla que se ve (la pestaña), para saber dónde falló. */
export const ponPantalla = (p) => { pantallaActual = p; };

const lee = () => { try { const l = JSON.parse(localStorage.getItem(LLAVE) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const escribe = (l) => { try { if (l.length) localStorage.setItem(LLAVE, JSON.stringify(l.slice(-40))); else localStorage.removeItem(LLAVE); } catch { /* sin almacenamiento */ } };

async function versiones() {
  let version = null;
  let ios = typeof navigator !== 'undefined' ? versionDeIos(navigator.userAgent) : null;
  if (enLaApp()) {
    try {
      const { App } = await import('@capacitor/app');
      const i = await App.getInfo();
      version = i?.version ? `${i.version}${i.build ? ` (${i.build})` : ''}` : null;
    } catch { /* sin versión */ }
    const reloj = await estadoDelReloj().catch(() => null);
    if (typeof reloj?.ios === 'string' && reloj.ios) ios = reloj.ios;
  }
  return { app: !enLaApp() ? 'Web' : ES_TL_PRUEBAS ? 'TL Completa' : 'Training Lab', version, ios };
}

async function sube() {
  if (subiendo || !lee().length) return;
  subiendo = true;
  try {
    const { data } = await supabase.auth.getSession();
    const cuenta = data?.session?.user?.id;
    if (!cuenta) return;
    const deQue = await versiones();
    for (const f of lee()) {
      // Lo de otra cuenta que usó este teléfono espera a que esa cuenta vuelva (una semana).
      const vieja = Date.now() - Date.parse(f.creado_en) > SEMANA;
      if (!vieja && f.cuenta && f.cuenta !== cuenta) continue;
      if (!vieja) {
        const { error } = await supabase.from('fallas_de_la_app').insert({ version: deQue.version, ios: deQue.ios, app: deQue.app, ...f, cuenta });
        if (error && error.code !== '23505' && error.code !== '23514') return; // sin internet o el servidor no está: se queda para después
      }
      escribe(lee().filter((x) => x.id !== f.id));
    }
  } catch { /* se queda para después */ } finally { subiendo = false; }
}

/** Anota una falla. `{ tipo: 'pantalla' | 'entreno' | 'codigo' | 'promesa' | 'aviso', error?, que?, pantalla? }`. */
export function anotaFalla(cosa) {
  try {
    const falla = fallaLimpia({ pantalla: pantallaActual, ...cosa });
    if (!falla || !cabeOtra(anotadas, falla)) return;
    escribe([...lee(), { id: crypto.randomUUID(), creado_en: new Date().toISOString(), cuenta: cuentaActual, ...falla }]);
    setTimeout(sube, 1500);
  } catch { /* anotar una falla nunca causa otra */ }
}

/** Al abrir la app: lo que nadie atrapó, y subir lo que quedó de antes. */
export function iniciaFallas() {
  if (import.meta.env?.DEV && !window.__anotaFallas) return;
  window.addEventListener('error', (e) => { if (e?.error) anotaFalla({ tipo: 'codigo', error: e.error }); });
  window.addEventListener('unhandledrejection', (e) => { if (e?.reason) anotaFalla({ tipo: 'promesa', error: e.reason }); });
  window.addEventListener('online', sube);
  supabase.auth.onAuthStateChange((_, sesion) => { cuentaActual = sesion?.user?.id ?? null; if (cuentaActual) setTimeout(sube, 4000); });
}
