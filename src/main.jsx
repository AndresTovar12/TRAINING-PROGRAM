import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from '@/contexts/AuthContext'
import { MensajesProvider } from '@/contexts/MensajesContext'
import { ConfirmacionProvider } from '@/components/Confirmacion'
import { AvisoProvider } from '@/components/AvisoPasajero'
import { iniciaNativo } from '@/lib/nativo'
import { iniciaCarga } from '@/lib/cargaDeArranque'
import { iniciaSinZoomAlEscribir } from '@/lib/sinZoomAlEscribir'
import { iniciaTeclado } from '@/lib/teclado'
import { iniciaFranjaDeLaHora } from '@/lib/franjaDeLaHora'
import { iniciaFallas } from '@/lib/fallasDeLaApp'
import LimiteDeError from '@/components/LimiteDeError'
import AvisoDeMudanza from '@/components/AvisoDeMudanza'
// Cómo se sube cada cosa de la cola del teléfono (sin conexión, 1 nov 2026): antes de que entre la cuenta, para que lo que esperaba suba desde el primer momento.
import '@/lib/tiposDeLaCola'

// Dentro de la app de iPhone: barra de estado, GPS del teléfono, links que abren la app… (en la web no hace nada).
iniciaFallas() // lo que falla se anota sin datos de la persona; solo lo lee el dueño (24 dic 2026)
iniciaNativo()
iniciaSinZoomAlEscribir() // el iPhone no hace zoom al tocar un campo con letra chica (p92)
iniciaTeclado() // <html class="teclado-abierto"> mientras el teclado está abierto: la barra de abajo se esconde
iniciaFranjaDeLaHora() // la franja difuminada detrás de la hora se pinta cuando la página ya bajó

/* Se publicó una versión nueva con la app abierta: las piezas viejas ya no existen en el servidor y Vite avisa con este evento cuando una no baja. Se recarga UNA vez para
   traer la versión nueva sin que la persona haga nada (p86). El seguro evita un bucle si el fallo fuera otro (sin internet): la segunda vez se deja que `LimiteDeError` avise. */
window.addEventListener('vite:preloadError', (evento) => {
  try {
    const ultima = Number(sessionStorage.getItem('tl:recarga-por-version') || 0);
    if (Date.now() - ultima < 60_000) return;
    sessionStorage.setItem('tl:recarga-por-version', String(Date.now()));
    evento.preventDefault();
    window.location.reload();
  } catch { /* sin almacenamiento: no se recarga solo; el aviso de LimiteDeError ofrece el botón */ }
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LimiteDeError>
      <AvisoDeMudanza />
      <AuthProvider>
        <MensajesProvider>
          <ConfirmacionProvider>
            <AvisoProvider>
              <App />
            </AvisoProvider>
          </ConfirmacionProvider>
        </MensajesProvider>
      </AuthProvider>
    </LimiteDeError>
  </StrictMode>,
)

// La pantalla azul del arranque (va en index.html) sale en cuanto la primera pantalla está lista.
iniciaCarga()
