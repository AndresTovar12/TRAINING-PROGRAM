import { App as AppNativa } from '@capacitor/app';
import { enLaApp } from '@/lib/nativo';

/* ¿HAY UNA VENTANA DEL IPHONE ENCIMA? (27 dic 2026) El permiso de ubicación, el de notificaciones y el centro de control dejan la app «inactiva» sin mandarla al fondo:
   `appStateChange` lo dice. Los recorridos esperan a que se cierre (`lib/useRecorridoDePantalla.jsx`). En la web no aplica. */
let inactiva = false;
if (enLaApp()) AppNativa.addListener('appStateChange', ({ isActive }) => { inactiva = !isActive; });
export const appInactiva = () => inactiva;
