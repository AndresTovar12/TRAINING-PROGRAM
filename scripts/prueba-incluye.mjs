/* LO QUE INCLUYE CADA ATLETA (7 dic 2026): la regla de los interruptores y lo que enseña la lista «Mis atletas». Lo puro: `src/lib/incluye.js`. */
import assert from 'node:assert/strict';
import { conRegla, incluyeDe, TEXTO_DE_ORIGEN } from '../src/lib/incluye.js';

// La técnica necesita el chat (igual que FichaDelPlanEnVenta).
assert.deepEqual(conRegla({ chat: true, tecnica: true }, 'chat', false), { chat: false, tecnica: false }, 'apagar el chat apaga la técnica');
assert.deepEqual(conRegla({ chat: false, tecnica: false }, 'tecnica', true), { chat: true, tecnica: true }, 'prender la técnica prende el chat');
assert.deepEqual(conRegla({ chat: true, tecnica: true }, 'tecnica', false), { chat: true, tecnica: false });
assert.deepEqual(conRegla({ chat: false, tecnica: false }, 'chat', true), { chat: true, tecnica: false });

const A = 'a1'; const C = 'c1';
// Sin fila ni compra: todo, y sin dato de origen.
assert.deepEqual(incluyeDe({ atletaId: A, profesionalId: C, filas: [], compras: [] }), { origen: null, chat: true, tecnica: true });
// Con fila: manda la fila.
assert.deepEqual(incluyeDe({ atletaId: A, profesionalId: C, filas: [{ atleta_id: A, profesional_id: C, chat: true, tecnica: false, origen: 'codigo' }], compras: [] }), { origen: 'codigo', chat: true, tecnica: false });
// La fila de OTRO profesional no cuenta.
assert.deepEqual(incluyeDe({ atletaId: A, profesionalId: C, filas: [{ atleta_id: A, profesional_id: 'x', chat: false, tecnica: false, origen: 'codigo' }], compras: [] }).chat, true);
// Una compra viva gana: lo dice el plan de la vitrina.
const compra = { atleta_id: A, coach_id: C, estado: 'activa', vitrina_planes: { chat: true, tecnica: false } };
assert.deepEqual(incluyeDe({ atletaId: A, profesionalId: C, filas: [{ atleta_id: A, profesional_id: C, chat: false, tecnica: false, origen: 'invitacion' }], compras: [compra] }), { origen: 'compra', chat: true, tecnica: false });
assert.equal(incluyeDe({ atletaId: A, profesionalId: C, filas: [], compras: [{ ...compra, estado: 'cancelada' }] }).origen, null, 'una compra que ya acabó no cuenta');
assert.deepEqual(Object.keys(TEXTO_DE_ORIGEN), ['invitacion', 'codigo', 'compra']);
assert.equal(TEXTO_DE_ORIGEN.compra, 'Compra en la vitrina');

console.log('prueba-incluye: todo bien');
