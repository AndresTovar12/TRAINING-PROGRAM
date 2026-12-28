/* EL CONECTOR NO HABLA DE TEMAS MÉDICOS (27 dic 2026). OpenAI rechazó el conector: «Your plugin supports a healthcare or medical workflow». Desde entonces nada FIJO de lo que
   lee la IA (instrucciones, títulos, descripciones, datos que se piden y respuestas) dice paciente, fisio, rehabilitación, alta, consulta médica, diagnóstico ni tratamiento.
   Lo que escribió una persona y el oficio de cada quien no se tocan: aquí solo se revisa lo escrito en el código. Si algo de esto falla, cambia la palabra; no la prueba. */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { conector, mcp } from './conector-en-node.mjs';

const carpeta = path.resolve(import.meta.dirname, '../supabase/functions/mcp');
const sin = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const PROHIBIDAS = [
  ['paciente', /pacient/], ['fisio', /fisio/], ['rehabilitación', /rehab/], ['diagnóstico', /diagn?ostic/], ['tratamiento', /tratamiento/],
  ['dar de alta', /(?:^|[^a-z])de[ _]alta(?![a-z])|\b(el|su|un) alta\b/], ['consulta médica', /consultas? medic|notas? de consulta|consultorio/], ['médico', /\bmedic[oa]s?\b|\bclinic/],
];
const malas = (texto) => PROHIBIDAS.filter(([, r]) => r.test(sin(texto))).map(([n]) => n);

let fallas = 0;
const revisa = (donde, texto) => { const m = malas(texto); if (m.length) { fallas += 1; console.error(`✗ ${donde}: dice «${m.join('», «')}»\n    ${String(texto).slice(0, 220)}`); } };

/* 1. Que la prueba sí las encuentre. */
for (const t of ['tus Pacientes', 'su fisio', 'plan de rehabilitación', 'ya te dio de alta', 'dado_de_alta_el', 'Dar de alta a un atleta', 'notas de consulta', 'no es un diagnóstico', 'diagnostico_salud', 'tratamiento']) {
  if (!malas(t).length) { fallas += 1; console.error(`✗ la prueba no encontró «${t}»`); }
}
for (const t of ['consultar el plan', 'intensidad alta', 'la carga más alta', 'pulso alto', 'consulta su semana']) if (malas(t).length) { fallas += 1; console.error(`✗ la prueba se queja de «${t}»`); }

/* 2. Lo que recibe la IA de cada cuenta: coach, quien atiende como fisio, atleta y administrador. */
const cuentas = { coach: { rol: 'coach' }, 'coach con otro oficio': { rol: 'coach', profesion: 'Fisioterapeuta' }, atleta: { rol: 'atleta' }, administrador: { rol: 'master' } };
const leido = {};
for (const [cual, quien] of Object.entries(cuentas)) {
  const c = await conector(quien);
  revisa(`instrucciones (${cual})`, c.instrucciones);
  for (const [nombre, { def }] of c.herramientas) {
    const esquema = def.inputSchema ? JSON.stringify(z.toJSONSchema(def.inputSchema, { io: 'input', unrepresentable: 'any' })) : '';
    [['nombre', nombre], ['título', def.title], ['descripción', def.description], ['datos que pide', esquema], ['anotaciones', JSON.stringify(def.annotations ?? {})]].forEach(([q, t]) => revisa(`${nombre} · ${q} (${cual})`, t));
  }
  leido[cual] = { instrucciones: c.instrucciones, herramientas: [...c.herramientas].map(([n, { def }]) => [n, def.title, def.description]) };
}
if (JSON.stringify(leido.coach) !== JSON.stringify(leido['coach con otro oficio'])) { fallas += 1; console.error('✗ un profesional con otro oficio no ve las mismas herramientas y palabras que un coach'); }
if (leido.coach.herramientas.some(([n]) => n === 'dar_de_alta')) { fallas += 1; console.error('✗ regresó la herramienta dar_de_alta'); }

/* 2b. LO QUE LEE CHATGPT (27 dic 2026): con Salud apagada nada de lo que lee la IA la menciona, y mientras todo es gratis nadie habla de precios. */
const nada = async (cual, quien, tema, regla) => {
  const c = await conector(quien);
  const textos = [['instrucciones', c.instrucciones], ...[...c.herramientas].flatMap(([n, { def }]) => [[n, def.title], [n, def.description],
    [`${n} (datos)`, def.inputSchema ? JSON.stringify(z.toJSONSchema(def.inputSchema, { io: 'input', unrepresentable: 'any' })) : '']])];
  textos.forEach(([donde, t]) => { const m = sin(t).match(regla); if (m) { fallas += 1; console.error(`✗ ${cual} · ${donde}: habla de ${tema} («${sin(t).slice(Math.max(0, m.index - 60), m.index + 60)}»)`); } });
};
const DE_SALUD = /salud|sueno|\bhrv\b|oxigeno|en reposo|respiraciones|vo2|bienestar|recuperacion/;
const DE_DINERO = /precio|cobro|membresia|pago unico|\$ ?\d|mxn/;
for (const rol of ['coach', 'atleta']) await nada(`${rol} sin Salud`, { rol, sinSalud: true }, 'Salud', DE_SALUD);
await nada('coach sin cobros', { rol: 'coach' }, 'dinero', DE_DINERO);

/* 3. Los textos escritos en el código (avisos y campos de las respuestas), sin los comentarios. */
const PERMITIDO = [/from\('diagnosticos_salud'\)/, /'fisio'/, /texto === 'fisio'/, /ultimoDiagnosticoDeSalud/, /alta_en/, /altaEn/]; // nombres internos: la tabla, su columna y cómo se busca «el de mi fisio». No los lee la IA.
for (const archivo of readdirSync(carpeta).filter((n) => n.endsWith('.ts'))) {
  const codigo = readFileSync(path.join(carpeta, archivo), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/[^\n]*/g, '$1');
  codigo.split('\n').forEach((linea, i) => {
    let resto = linea;
    PERMITIDO.forEach((r) => { resto = resto.replace(new RegExp(r.source, 'g'), ''); });
    revisa(`${archivo}:${i + 1}`, resto);
  });
}

/* 4. Los catálogos fijos de la app que el conector enseña. */
const { nombreDeDisciplina } = await mcp('comunes.ts');
const { ORDEN_DE_FAMILIAS } = await mcp('app/fichaDelEjercicio.js');
const { guiaDeEscritura } = await mcp('app/sesionEnPalabras.js');
ORDEN_DE_FAMILIAS.forEach((d) => revisa(`Disciplina ${d}`, nombreDeDisciplina(d)));
revisa('guía de escritura', JSON.stringify(guiaDeEscritura()));

if (fallas) { console.error(`\n${fallas} textos por cambiar.`); process.exit(1); }
console.log(`✓ El conector no usa palabras médicas (${leido.coach.herramientas.length} herramientas de coach, ${leido.atleta.herramientas.length} de atleta, ${leido.administrador.herramientas.length} de administrador).`);
