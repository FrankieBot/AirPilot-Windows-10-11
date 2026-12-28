// Comprueba que el README y docs/Verificacion.md no afirman lo que el repositorio no sostiene.
//
//   node scripts/check-claims.mjs            reglas rápidas (también corren dentro de la suite)
//   node scripts/check-claims.mjs --counts   además compara las cifras de pruebas con las que hay
//
// Reglas rápidas:
// 1. Todo archivo que esos dos documentos nombran entre comillas invertidas existe en el repositorio.
// 2. El comando `test:node` de package.json corre todos los archivos tests/*.test.mjs.
// 3. Ninguna frase dice que algo se probó en un equipo real, que equivale a Skydive, que lleva un tanto
//    por ciento de avance o que está listo para producción, salvo que la misma frase lo niegue.
// Con --counts:
// 4. La última cifra que docs/Verificacion.md da para cada grupo de pruebas, y el último total de cada
//    lenguaje, coinciden con las pruebas que hay. Las de JavaScript se cuentan corriéndolas.
//
// Las reglas 3 y 4 reconocen pocas formas a propósito: un aviso falso estorba más que uno que falta.
// No sustituye leer los documentos. Solo lee archivos del repositorio; no usa la red.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DOCS = ['README.md', 'docs/Verificacion.md'];
const SKIP = new Set(['.git', 'node_modules', 'build', 'release', 'dist']);
// Archivos que los documentos nombran con razón y que no están en el repositorio: se crean en el equipo de la persona.
const LOCAL = new Set(['live-config.json']);
const NAMED = /`([\w.\-/]+\.(?:py|js|mjs|cjs|json|html|md|cmd|ps1|css|svg|yml))`/g;

// Cómo llama docs/Verificacion.md a cada grupo de pruebas (el nombre más reciente) y qué archivo es.
export const GROUPS = [
  ['Reglas de Live', 'tests/live-policy.test.mjs'],
  ['Tope de consumo', 'tests/live-budget.test.mjs'],
  ['Bucle de Live', 'tests/live-loop.test.mjs'],
  ['Órdenes locales de Live', 'tests/live-orders.test.mjs'],
  ['Paneles de Live', 'tests/live-panels.test.mjs'],
  ['Observación continua de Live', 'tests/live-watch.test.mjs'],
  ['Traza de Live', 'tests/live-trace.test.mjs'],
  ['Permiso con F8', 'tests/live-confirm.test.mjs'],
  ['Ajustes de Live', 'tests/live-config.test.mjs'],
  ['Dictado', 'tests/live-voice.test.mjs'],
  ['Guardas de las ventanas', 'tests/live-guard.test.mjs'],
  ['Controles por nombre', 'tests/live-controls.test.mjs'],
  ['Escucha de corrido', 'tests/live-listen.test.mjs'],
  ['Cableado del proceso principal', 'tests/live-main.test.mjs'],
  ['Contrato de páginas', 'tests/live-pages.test.mjs'],
  ['Pantallas de Live', 'tests/live-screens.test.mjs'],
  ['Comparación de miradas', 'tests/live-fresh.test.mjs'],
  ['Exclusión de ventanas', 'tests/live-shield.test.mjs'],
  ['Comprobador de documentos', 'tests/claims.test.mjs'],
  ['Ejecutor de acciones', 'tests/test_live_actions.py'],
  ['Lugares delicados', 'tests/test_live_places.py'],
  ['Lector de la exclusión', 'tests/test_live_shield.py'],
  ['Banco de prueba de Live', 'tests/test_live_bench.py'],
];

const CLAIMS = [
  /\b(?:probad|validad|verificad|comprobad)[oa]s?\b[^.!?\n]{0,60}?\ben\s+(?:un\s+|el\s+)?(?:windows|equipo)\s+real\b/i,
  /\b(?:equivalen(?:te|tes|cia)|paridad)\s+(?:a|con)\s+skydive\b/i,
  /\b\d{1,3}\s?%\s+(?:de\s+|del\s+)?(?:avance|completad[oa]s?|terminad[oa]s?)\b/i,
  /\blist[oa]s?\s+para\s+producci[oó]n\b/i,
];
const DENIES = /(?:^|[^\p{L}])(?:no|nunca|sin|ni|todav[ií]a|a[uú]n|faltan?|pendientes?|ning[uú]n|ninguna?)(?:[^\p{L}]|$)/iu;

/** Los archivos que el texto nombra entre comillas invertidas y que no están en `files`. */
export function missing(text, files) {
  const names = new Set(files.map((file) => file.split('/').pop()));
  const all = new Set(files);
  const absent = new Set();
  for (const [, name] of text.matchAll(NAMED)) {
    if (LOCAL.has(name)) continue;
    if (name.includes('/') ? !all.has(name) : !names.has(name)) absent.add(name);
  }
  return [...absent];
}

/** Los archivos tests/*.test.mjs que el comando de pruebas no nombra. */
export function unlisted(script, files) {
  const run = new Set(String(script || '').split(/\s+/));
  return files.filter((file) => /^tests\/[^/]+\.test\.mjs$/.test(file) && !run.has(file)).sort();
}

/** Las frases que afirman algo que el proyecto no puede sostener y no lo niegan ellas mismas. */
export function overclaims(text) {
  const found = [];
  for (const piece of String(text).split(/(?<=[.!?])\s+|\n+/)) {
    const sentence = piece.trim();
    if (sentence && CLAIMS.some((claim) => claim.test(sentence)) && !DENIES.test(sentence)) {
      found.push(sentence.length > 160 ? sentence.slice(0, 157) + '…' : sentence);
    }
  }
  return found;
}

/** La última cifra que el documento da para cada grupo conocido, por archivo de pruebas. */
export function statedCounts(text, groups = GROUPS) {
  const stated = {};
  for (const [label, file] of groups) {
    const row = new RegExp('^\\|\\s*' + label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[^|]*\\|\\s*(\\d+)\\b', 'gm');
    const rows = [...text.matchAll(row)];
    if (rows.length) stated[file] = Number(rows[rows.length - 1][1]);
  }
  return stated;
}

/** El último total que el documento da para cada lenguaje, o null. */
export function statedTotals(text) {
  const last = (pattern) => {
    const all = [...text.matchAll(pattern)];
    return all.length ? Number(all[all.length - 1][1]) : null;
  };
  return { js: last(/\*\*(\d+) pruebas de JavaScript\*\*/g), python: last(/\*\*(\d+) (?:pruebas )?de Python\*\*/g) };
}

/** Las diferencias entre lo que dice el documento y las pruebas que hay (`actual`: cuántas por archivo). */
export function compare(stated, totals, actual, groups = GROUPS) {
  const faults = [];
  for (const [label, file] of groups) {
    if (stated[file] === undefined) {
      faults.push('docs/Verificacion.md no tiene una fila para «' + label + '» (' + file + ').');
    } else if (stated[file] !== actual[file]) {
      faults.push('docs/Verificacion.md dice ' + stated[file] + ' pruebas para «' + label + '» y ' + file
        + ' tiene ' + (actual[file] === undefined ? 'un número que no pude contar' : actual[file]) + '.');
    }
  }
  const sum = (ending) => Object.entries(actual).reduce((n, [file, count]) => n + (file.endsWith(ending) ? count : 0), 0);
  for (const [name, said, real] of [['JavaScript', totals.js, sum('.mjs')], ['Python', totals.python, sum('.py')]]) {
    if (said === null) faults.push('docs/Verificacion.md no da ningún total de pruebas de ' + name + '.');
    else if (said !== real) faults.push('El último total de ' + name + ' en docs/Verificacion.md es ' + said + ' y hay ' + real + ' pruebas.');
  }
  return faults;
}

/** Cuántas pruebas tiene un archivo de unittest: sus métodos `test_`. */
export function pythonCount(text) {
  return (String(text).match(/^[ \t]+def test_\w*\(/gm) || []).length;
}

/** Cuántas pruebas corre un archivo de node:test. Se corre porque algunas pruebas se crean en un bucle. */
export function countJs(file) {
  const env = Object.assign({}, process.env);
  delete env.NODE_TEST_CONTEXT; // sin esto, Node se niega a correr pruebas desde dentro de otra prueba
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { env, encoding: 'utf8' });
  const total = /^# tests (\d+)/m.exec(run.stdout || '');
  if (!total) throw new Error('No pude contar las pruebas de ' + file + '.');
  return Number(total[1]);
}

function listFiles(root, dir = '') {
  const found = [];
  for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const name = dir ? dir + '/' + entry.name : entry.name;
    if (entry.isDirectory()) found.push(...listFiles(root, name));
    else found.push(name);
  }
  return found;
}

function read(root, name) {
  try { return fs.readFileSync(path.join(root, name), 'utf8'); } catch { return null; }
}

/** Las reglas rápidas sobre un repositorio. Devuelve las faltas, en frases. */
export function quick(root) {
  const files = listFiles(root);
  const faults = [];
  for (const doc of DOCS) {
    const text = read(root, doc);
    if (text === null) { faults.push('Falta ' + doc + '.'); continue; }
    for (const name of missing(text, files)) faults.push(doc + ' nombra `' + name + '`, que no existe en el repositorio.');
    for (const sentence of overclaims(text)) faults.push(doc + ' afirma algo que el proyecto no puede sostener: «' + sentence + '».');
  }
  let script = '';
  try { script = JSON.parse(read(root, 'package.json')).scripts['test:node']; } catch { faults.push('No pude leer el comando test:node de package.json.'); }
  for (const file of unlisted(script, files)) faults.push('El comando test:node de package.json no corre ' + file + '.');
  return faults;
}

/** Las cifras de pruebas de docs/Verificacion.md frente a las pruebas que hay. Corre las de JavaScript. */
export function counts(root) {
  const text = read(root, 'docs/Verificacion.md');
  if (text === null) return [];
  const actual = {};
  for (const file of listFiles(root)) {
    if (/^tests\/[^/]+\.test\.mjs$/.test(file)) actual[file] = countJs(path.join(root, file));
    else if (/^tests\/test_[^/]+\.py$/.test(file)) actual[file] = pythonCount(read(root, file));
  }
  return compare(statedCounts(text), statedTotals(text), actual);
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const withCounts = process.argv.includes('--counts');
  const faults = quick(root).concat(withCounts ? counts(root) : []);
  if (faults.length) {
    console.error(faults.join('\n'));
    process.exitCode = 1;
    return;
  }
  console.log('Documentos comprobados: archivos nombrados, comando de pruebas y afirmaciones'
    + (withCounts ? ', y cifras de pruebas.' : '. Las cifras de pruebas se comprueban con --counts.'));
}

// ¿Se llamó a este archivo, o lo importó una prueba? Se comparan las rutas ya resueltas: Node resuelve los enlaces
// del archivo de entrada, y comparando los nombres tal cual una ruta que pasara por un enlace simbólico o una unión
// de carpetas dejaba el comprobador sin comprobar nada y sin avisar.
function called() {
  try {
    return fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (called()) main();
