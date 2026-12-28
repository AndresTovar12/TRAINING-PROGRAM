/* El recorrido del Inicio del atleta (27 dic 2026, docs/recorridos.md): sus pasos con plan, sin plan, para un coach en modo atleta y para un paciente de fisio.
   `node scripts/prueba-recorrido-del-home.mjs`. */
import assert from 'node:assert/strict';
import { pasosDe } from '../src/lib/recorridos.js';

const pasos = (c) => pasosDe('inicio-atleta', c);
const titulos = (c) => pasos(c).map((p) => p.titulo);
const texto = (titulo, c = {}) => pasos(c).find((p) => p.titulo === titulo)?.texto;

// Sin plan salen los siete, en el orden del encargo. Con plan, «Entrenar» abre la sesión de hoy y no la lista de deportes: ese paso no aplica.
assert.deepEqual(titulos({}), ['Tu plan', 'Salud y atajos', 'Entrenar', 'Registrar', 'Mensajes', 'Explorar', 'Tu cuenta']);
assert.deepEqual(titulos({ conPlan: true }), ['Tu plan', 'Salud y atajos', 'Registrar', 'Mensajes', 'Explorar', 'Tu cuenta']);
assert.deepEqual(pasos({}).map((p) => p.pieza), ['plan', 'atajos', 'nav-plan', 'registrar', 'nav-messages', 'nav-explore', 'perfil']);

assert.equal(texto('Tu plan'), 'Aquí aparece el entreno de cada día.');
assert.equal(texto('Salud y atajos'), 'Registra cómo te sientes, tu 1RM y tus stickers.');
assert.equal(texto('Entrenar'), 'Elige un deporte y empieza cuando quieras.');
assert.equal(texto('Registrar'), 'Inicia una carrera o cualquier actividad fuera de tu plan.');
assert.equal(texto('Mensajes'), 'Escríbele a tu coach desde aquí.');
assert.equal(texto('Mensajes', { esCoach: true }), 'Conversa con tus atletas en un solo lugar.');
assert.equal(texto('Explorar'), 'Encuentra planes creados por otros coaches.');
assert.equal(texto('Tu cuenta'), 'Toca tu foto para abrir tu perfil y tus ajustes.');

// Un paciente de fisio no tiene 1RM; en libras, el ejemplo va en libras.
assert.doesNotMatch(JSON.stringify(pasos({ salud: true })), /1RM/);
assert.match(JSON.stringify(pasos({ unidad: 'lb' })), /220 lb/);
assert.doesNotMatch(JSON.stringify(pasos({ unidad: 'lb' })), /\d kg/);
// Las palabras del oficio pasan por todos los textos.
assert.equal(pasosDe('inicio-atleta', {}, (x) => x.replace('coach', 'fisio')).find((p) => p.titulo === 'Mensajes').texto, 'Escríbele a tu fisio desde aquí.');

console.log('prueba-recorrido-del-home: todo bien');
