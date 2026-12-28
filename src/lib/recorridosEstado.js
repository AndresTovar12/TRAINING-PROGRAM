import { useSyncExternalStore } from 'react';

/* EL ALMACÉN CHICO DE LOS RECORRIDOS: lo que se dicen pantallas que no se conocen entre ellas (nada de esto se guarda; lo visto vive en la cuenta, ver `useAvisosVistos`).
     · `abierto`: el recorrido que está a la vista: nunca hay dos. Si señala el botón de la cuenta, que se esconde al bajar la página, ese botón se queda.
     · `pedido` { id, vez }: Mi perfil → Recorridos pidió uno. La app lleva a su pantalla y ahí empieza; quien lo empieza lo quita (`tomaElPedido`).
     · `faltas` { id: frase }: los que todavía no se pueden ver y qué les falta (la app del atleta sabe si hoy hay entreno).
     · `corriendo`: hay un entreno o una carrera en curso. Con eso no sale ninguno solo. */
const estado = { abierto: null, pedido: null, faltas: {}, corriendo: {} };
const oyentes = new Set();
const cambia = (parche) => {
  if (Object.keys(parche).every((k) => estado[k] === parche[k])) return;
  Object.assign(estado, parche);
  oyentes.forEach((f) => f());
};
const suscribe = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
const useCampo = (campo) => useSyncExternalStore(suscribe, () => estado[campo], () => estado[campo]);

/** El `id` del que está a la vista, o `null`. */
export const ponRecorridoAbierto = (id) => cambia({ abierto: id });
export const hayRecorridoAbierto = () => !!estado.abierto;
export const useRecorridoAbierto = () => useCampo('abierto');

/** «Ver el recorrido» desde un menú que no sabe en qué editor está: lo toma el editor abierto. */
export const EL_DEL_EDITOR = 'editor';
export const pideElDelEditor = () => pideRecorrido(EL_DEL_EDITOR);

let vence = 0;
export function pideRecorrido(id) {
  clearTimeout(vence);
  cambia({ pedido: { id, vez: Date.now() } });
  // Si su pantalla no llegó a abrirse (sin señal, la quitó), el pedido no se queda esperando para salir de sorpresa después.
  vence = setTimeout(() => cambia({ pedido: null }), 20000);
}
export const tomaElPedido = () => { clearTimeout(vence); cambia({ pedido: null }); };
export const elPedido = () => estado.pedido;
export const usePedido = () => useCampo('pedido');

export const ponFaltas = (faltas) => { if (JSON.stringify(faltas) !== JSON.stringify(estado.faltas)) cambia({ faltas }); };
export const useFaltas = () => useCampo('faltas');

/** `quien`: 'plan' (entreno guiado) o 'libre' (carrera, cronómetro). */
export const ponCorriendo = (quien, si) => { if (!!estado.corriendo[quien] !== !!si) cambia({ corriendo: { ...estado.corriendo, [quien]: !!si } }); };
export const useCorriendo = () => Object.values(useCampo('corriendo')).some(Boolean);
export const hayAlgoCorriendo = () => Object.values(estado.corriendo).some(Boolean);
