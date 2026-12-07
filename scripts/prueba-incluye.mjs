/* LO QUE INCLUYE CADA ATLETA (7 dic 2026): la regla de los interruptores y lo que enseña la lista «Mis atletas». Lo puro: `src/lib/incluye.js`. */
import assert from 'node:assert/strict';
import { chatCon, conRegla, incluyeDe, tecnicaCon, TEXTO_DE_ORIGEN } from '../src/lib/incluye.js';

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

// La cámara de técnica y «Mandar otro intento» (7 dic 2026, ronda 2): sin fila, sí; con la fila de ESE profesional en técnica apagada, no.
const filas = [{ atleta_id: A, profesional_id: C, chat: true, tecnica: false, origen: 'codigo' }, { atleta_id: A, profesional_id: 'f1', chat: false, tecnica: false, origen: 'invitacion' }];
assert.equal(tecnicaCon({ filas: [], profesionalId: C }), true, 'sin fila: como siempre');
assert.equal(tecnicaCon({ filas, profesionalId: C }), false);
assert.equal(tecnicaCon({ filas, profesionalId: 'otro' }), true, 'la fila de otro profesional no cuenta');
assert.equal(tecnicaCon({ filas: null, profesionalId: C }), true, 'mientras carga: como siempre');
// El chat: igual. Sirve para decir por qué la conversación está cerrada.
assert.equal(chatCon({ filas, profesionalId: C }), true);
assert.equal(chatCon({ filas, profesionalId: 'f1' }), false);
assert.equal(chatCon({ filas: [], profesionalId: 'f1' }), true);

console.log('prueba-incluye: todo bien');
