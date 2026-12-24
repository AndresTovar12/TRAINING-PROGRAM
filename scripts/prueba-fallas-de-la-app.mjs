/* LA APP ANOTA SUS FALLAS SIN DATOS DE PERSONAS (24 dic 2026): `node scripts/prueba-fallas-de-la-app.mjs`. Quién la lee se prueba en `prueba-fallas-de-la-app.sql`. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOPE_DE_LA_MISMA, TOPE_POR_SESION, cabeOtra, fallaLimpia, lugaresDelCodigo, pantallaLimpia, sinDatos } from '../src/lib/fallaLimpia.js';

let n = 0;
const prueba = (nombre, f) => { f(); n += 1; console.log(`  ✓ ${nombre}`); };
const con = (Tipo, mensaje, mas = {}) => Object.assign(new Tipo(mensaje), mas);

prueba('una falla provocada guarda qué falló y en qué parte del código', () => {
  let error;
  try { null.hechos; } catch (e) { error = e; }
  const f = fallaLimpia({ tipo: 'pantalla', error, pantalla: 'plan' });
  assert.match(f.que, /^TypeError: Cannot read properties of null/);
  assert.match(f.donde, /^prueba-fallas-de-la-app\.mjs:\d+:\d+/);
  assert.equal(f.pantalla, 'plan');
  assert.ok(!f.donde.includes('/'), 'sin la carpeta ni la dirección');
});
prueba('ningún dato de la persona llega al registro', () => {
  const datos = ['Persona Inventada', 'persona@ejemplo.com', '19.4326', '-99.1332', 'me duele la rodilla', '5512345678'];
  const casos = [
    con(SyntaxError, 'JSON Parse error: Unexpected identifier "me duele la rodilla"'),
    con(TypeError, "Cannot read properties of undefined (reading 'Persona Inventada')"),
    con(TypeError, 'fetch https://x.co/?q=persona@ejemplo.com a 19.4326,-99.1332 tel 5512345678'),
    con(Error, 'Persona Inventada no es atleta: me duele la rodilla'),
    con(Error, 'duplicate key (persona@ejemplo.com)', { code: '23505' }),
    con(TypeError, 'nota «me duele la rodilla» de “Persona Inventada'),
    'Persona Inventada escribió: me duele la rodilla',
  ];
  for (const error of casos) {
    const texto = JSON.stringify(fallaLimpia({ tipo: 'promesa', error, pantalla: 'Persona Inventada' }));
    for (const d of datos) assert.ok(!texto.includes(d), `«${d}» salió en ${texto}`);
  }
  assert.equal(fallaLimpia({ tipo: 'codigo', error: casos[4] }).que, 'Error (23505)');
});
prueba('lo que Safari cita del código sí se queda', () => {
  assert.equal(sinDatos("undefined is not an object (evaluating 'a.b.clave')"), 'undefined is not an object (evaluating <a.b.clave>)');
});
prueba('los lugares del código, también en el iPhone', () => {
  assert.equal(lugaresDelCodigo('dt@capacitor://localhost/assets/index-Ab1.js:12:345\n@capacitor://localhost/assets/Plan-Zz.js:1:9'), 'index-Ab1.js:12:345 < Plan-Zz.js:1:9');
  assert.equal(lugaresDelCodigo(undefined), null);
});
prueba('la pantalla: solo un nombre de la app', () => { assert.equal(pantallaLimpia('coach-athletes'), 'coach-athletes'); assert.equal(pantallaLimpia('Ana P.'), null); });
prueba('tope por sesión y de la misma falla', () => {
  const cuenta = new Map();
  const caben = (q, veces) => Array.from({ length: veces }, () => cabeOtra(cuenta, { tipo: 'codigo', que: q, donde: null })).filter(Boolean).length;
  assert.equal(caben('a', 10), TOPE_DE_LA_MISMA);
  let total = TOPE_DE_LA_MISMA;
  for (let i = 0; i < 40; i += 1) total += caben(`b${i}`, 1);
  assert.equal(total, TOPE_POR_SESION);
});
prueba('la pantalla de error, el entreno y los avisos del reloj la usan', () => {
  const de = (r) => readFileSync(new URL(`../src/${r}`, import.meta.url), 'utf8');
  assert.match(de('components/LimiteDeError.jsx'), /anotaFalla\(\{ tipo: 'pantalla', error \}\)/);
  assert.match(de('features/training/BotonDelEntreno.jsx'), /anotaFalla\(\{ tipo: 'entreno', error/);
  assert.match(de('features/training/EntrenoDelDia.jsx'), /anotaFalla\(\{ tipo: 'aviso'/);
  assert.match(de('main.jsx'), /iniciaFallas\(\)/);
});
console.log(`${n} pruebas bien.`);
