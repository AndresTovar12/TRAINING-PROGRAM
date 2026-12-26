/* 50 PETICIONES A LA VEZ contra un Postgres completo, en local (26 dic 2026). No corre en GitHub: pide un Postgres de prueba VACÍO y el paquete `pg`.
   `PG_DE_PRUEBA=postgres://…@127.0.0.1:…/… PG_PAQUETE=/ruta/node_modules/pg/lib/index.js node scripts/simultaneo-seguridad.mjs` */
import { ATLETA, DUENO, FALSOS, MIGRACION, PERSONAS } from './base-de-seguridad.mjs';

const url = new URL(process.env.PG_DE_PRUEBA ?? '');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('Solo contra un Postgres local.');
const pg = (await import(process.env.PG_PAQUETE ?? 'pg')).default;
const db = new pg.Pool({ connectionString: url.href, max: 50 });
await db.query(FALSOS); await db.query(MIGRACION); await db.query(PERSONAS);
await Promise.all(Array.from({ length: 50 }, () => db.query('select pg_sleep(0.3)'))); // las 50 conexiones, ya abiertas
let mal = 0;
const espera = (que, hay, debe) => { console.log(`${hay === debe ? '✓' : '✗'} ${que}: ${hay} (debe ser ${debe})`); if (hay !== debe) mal++; };
const cincuenta = async (q, v, bien) => (await Promise.all(Array.from({ length: 50 }, () => db.query(q, v)))).filter(bien).length;

await db.query(`insert into codigos_previos (correo, codigo_hash, expira_en) values ('a@prueba.test', 'h', now() + interval '10 min')`);
espera('códigos equivocados a la vez que se comparan (correo nuevo)', await cincuenta(`select * from gasta_intento_previo('a@prueba.test')`, [], (r) => r.rowCount === 1), 5);
await db.query(`insert into codigos_de_correo (user_id, correo, codigo_hash, expira_en) values ($1, 'b@prueba.test', 'h', now() + interval '10 min')`, [ATLETA]);
espera('códigos equivocados a la vez que se comparan (correo de la cuenta)', await cincuenta(`select * from gasta_intento_de_correo($1)`, [ATLETA], (r) => r.rowCount === 1), 5);
espera('usos del mismo código correcto (correo nuevo)', await cincuenta(`update codigos_previos set verificado_en = now(), codigo_hash = 'usado' where correo = 'a@prueba.test' and codigo_hash = 'h' and verificado_en is null returning correo`, [], (r) => r.rowCount === 1), 1);
espera('usos del mismo código correcto (correo de la cuenta)', await cincuenta(`delete from codigos_de_correo where user_id = $1 and codigo_hash = 'h' returning correo`, [ATLETA], (r) => r.rowCount === 1), 1);
const usos = (a, limite) => [JSON.stringify([{ ambito: a, clave: 'k', limite, segundos: 900 }, { ambito: `${a}2`, clave: 'k', limite: 60, segundos: 900 }])];
espera('intentos de entrar a la vez que pasan', await cincuenta(`select aparta_usos($1::jsonb) r`, usos('login_id_ip', 8), (r) => r.rows[0].r.ok), 8);
// Dos claves pedidas en orden contrario, a la vez: no se traban.
const cruz = [['p', 'q'], ['q', 'p']].map((o) => JSON.stringify(o.map((c) => ({ ambito: 'cruz', clave: c, limite: 1000, segundos: 900 }))));
espera('claves cruzadas sin trabarse', (await Promise.all(Array.from({ length: 50 }, (_, i) => db.query(`select aparta_usos($1::jsonb) r`, [cruz[i % 2]])))).filter((r) => r.rows[0].r.ok).length, 50);
await db.query(`insert into claves_de_confirmacion (clave_hash, cuenta, herramienta, datos_hash) values ('c', $1, 'eliminar_cuenta', 'd')`, [DUENO]);
espera('usos de la misma clave de confirmación', await cincuenta(`select usa_clave_de_confirmacion('c', $1, 'eliminar_cuenta', 'd') ok`, [DUENO], (r) => r.rows[0].ok), 1);
await db.end();
process.exit(mal ? 1 : 0);
