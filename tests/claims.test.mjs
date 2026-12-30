import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { missing, unlisted, overclaims, statedCounts, statedTotals, compare, pythonCount, countJs, quick, GROUPS }
  from '../scripts/check-claims.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['desktop/live_actions.py', 'desktop/native.py', 'ui/logic.mjs', 'lib/live_loop.js', 'README.md',
  'tests/a.test.mjs', 'tests/b.test.mjs', 'tests/live.test.mjs', 'tests/live-loop.test.mjs', 'tests/test_x.py',
  'tests/live-contract.json'];

// --- Archivos que los documentos nombran ---

test('un archivo nombrado con su carpeta que existe no es una falta', () => {
  assert.deepEqual(missing('El ejecutor es `desktop/live_actions.py` y el bucle `lib/live_loop.js`.', FILES), []);
});

test('un archivo nombrado que no existe se señala una sola vez', () => {
  const text = 'Mira `desktop/no_existe.py`. Otra vez: `desktop/no_existe.py`.';
  assert.deepEqual(missing(text, FILES), ['desktop/no_existe.py']);
});

test('un nombre sin carpeta vale si algún archivo del repositorio se llama así', () => {
  assert.deepEqual(missing('`native.py` (Win32) y `logic.mjs`.', FILES), []);
  assert.deepEqual(missing('`fantasma.mjs` no está.', FILES), ['fantasma.mjs']);
});

test('una carpeta equivocada no se disimula por el nombre', () => {
  assert.deepEqual(missing('`lib/native.py`', FILES), ['lib/native.py']);
});

test('los archivos que solo existen en el equipo de la persona no se exigen', () => {
  assert.deepEqual(missing('Se apaga en `live-config.json`.', FILES), []);
});

test('una orden entre comillas invertidas no se toma por un archivo', () => {
  assert.deepEqual(missing('Ejecuta `python -B fantasma.py --demo` y `npm run test:node`.', FILES), []);
});

// --- Archivos de pruebas que el comando no corre ---

test('un archivo de pruebas que el comando no nombra queda señalado', () => {
  const script = 'node --test tests/a.test.mjs tests/live-loop.test.mjs';
  assert.deepEqual(unlisted(script, FILES), ['tests/b.test.mjs', 'tests/live.test.mjs']);
});

test('con todos nombrados no hay faltas, y lo que no es una prueba de Node no cuenta', () => {
  const script = 'node --test tests/a.test.mjs tests/b.test.mjs tests/live.test.mjs tests/live-loop.test.mjs';
  assert.deepEqual(unlisted(script, FILES), []);
});

// --- Afirmaciones que el proyecto no puede sostener ---

test('decir que algo se probó en un equipo real se señala', () => {
  assert.equal(overclaims('AirPilot Live fue probado en un equipo real.').length, 1);
  assert.equal(overclaims('La capa está validada, con cuatro monitores, en un Windows real.').length, 1);
});

test('decir que no se ha probado no se señala', () => {
  for (const text of ['Nada de esto se ha probado todavía en un equipo real.',
    'Se probó contra un Windows simulado y nunca en un equipo real.',
    'Live no está validado en un Windows real.',
    'Sin comprobar en un equipo real: la capa y el permiso.']) {
    assert.deepEqual(overclaims(text), [], text);
  }
});

test('reclamar equivalencia con Skydive se señala, salvo que la frase lo niegue', () => {
  assert.equal(overclaims('AirPilot ya es equivalente a Skydive.').length, 1);
  assert.equal(overclaims('Con esto hay paridad con Skydive.').length, 1);
  assert.deepEqual(overclaims('No declares equivalencia con Skydive sin mediciones.'), []);
});

test('un porcentaje de avance se señala y un porcentaje técnico no', () => {
  assert.equal(overclaims('Avance del proyecto: 80 % completado.').length, 1);
  assert.equal(overclaims('El proyecto lleva un 90% de avance.').length, 1);
  assert.deepEqual(overclaims('Si más del 5 % de la zona cambió, el clic se descarta.'), []);
});

test('«lista para producción» se señala, salvo que la frase lo niegue', () => {
  assert.equal(overclaims('La versión 2.1.0 está lista para producción.').length, 1);
  assert.deepEqual(overclaims('AirPilot no está listo para producción.'), []);
});

test('cada frase se juzga por separado y se devuelve recortada', () => {
  const found = overclaims('No hay sensores. AirPilot fue probado en un equipo real. ' + 'x'.repeat(300));
  assert.equal(found.length, 1);
  assert.equal(found[0], 'AirPilot fue probado en un equipo real.');
  assert.ok(overclaims('Fue probado en un equipo real ' + 'y '.repeat(200) + '.')[0].length <= 160);
});

test('la negación de la frase vecina no excusa a la que afirma', () => {
  assert.equal(overclaims('No se usó la cámara.\n\nTodo quedó verificado en un equipo real.').length, 1);
});

// --- Cifras de pruebas ---

const TABLE = ['| Grupo | Casos | Evidencia |', '| --- | --- | --- |',
  '| Bucle de Live | 41 | Primera versión. |',
  '| Reglas de acciones | 28 | Antes se llamaba así. |',
  '| Pantallas de Live (nuevo) | 18 | Lógica pura. |',
  '| Bucle de Live | 158 (antes 134) | Última versión. |',
  '| Ejecutor de acciones (Python) | 71 (antes 44) | Escritorio simulado. |'].join('\n');

test('de cada grupo vale la última cifra que da el documento', () => {
  const stated = statedCounts(TABLE);
  assert.equal(stated['tests/live-loop.test.mjs'], 158);
  assert.equal(stated['tests/live-screens.test.mjs'], 18);
  assert.equal(stated['tests/test_live_actions.py'], 71);
  assert.equal(stated['tests/live-fresh.test.mjs'], undefined);
});

test('los totales son los últimos que el documento da para cada lenguaje', () => {
  const text = 'Resultado: **344 pruebas de JavaScript** (254 anteriores) y **164 de Python** (116 anteriores).\n\n'
    + 'Después: **206 pruebas de Python** (164 anteriores). JavaScript no cambió.';
  assert.deepEqual(statedTotals(text), { js: 344, python: 206 });
  assert.deepEqual(statedTotals('Sin cifras.'), { js: null, python: null });
});

test('una cifra que no coincide con las pruebas que hay se señala con las dos cifras', () => {
  const faults = compare({ 'tests/live-screens.test.mjs': 18 }, { js: 19, python: 0 },
    { 'tests/live-screens.test.mjs': 19 }, [['Pantallas de Live', 'tests/live-screens.test.mjs']]);
  assert.equal(faults.length, 1);
  assert.match(faults[0], /Pantallas de Live/);
  assert.match(faults[0], /18/);
  assert.match(faults[0], /19/);
});

test('un grupo sin fila en el documento se señala', () => {
  const faults = compare({}, { js: 19, python: 0 }, { 'tests/live-screens.test.mjs': 19 },
    [['Pantallas de Live', 'tests/live-screens.test.mjs']]);
  assert.equal(faults.length, 1);
  assert.match(faults[0], /no tiene una fila/);
});

test('un total que no coincide se señala, y uno que falta también', () => {
  const groups = [['Uno', 'tests/a.test.mjs'], ['Dos', 'tests/test_x.py']];
  const actual = { 'tests/a.test.mjs': 5, 'tests/b.test.mjs': 2, 'tests/test_x.py': 3 };
  const stated = { 'tests/a.test.mjs': 5, 'tests/test_x.py': 3 };
  assert.deepEqual(compare(stated, { js: 7, python: 3 }, actual, groups), []);
  assert.match(compare(stated, { js: 5, python: 3 }, actual, groups)[0], /JavaScript.*5.*7/);
  assert.match(compare(stated, { js: 7, python: 4 }, actual, groups)[0], /Python.*4.*3/);
  assert.match(compare(stated, { js: null, python: 3 }, actual, groups)[0], /no da ningún total de pruebas de JavaScript/);
});

test('las pruebas de Python se cuentan por sus métodos', () => {
  const text = 'class A(unittest.TestCase):\n    def test_one(self):\n        pass\n\n    def helper(self):\n        pass\n'
    + '    def test_two(self):\n        pass\n\ndef test_not_a_method():\n    pass\n';
  assert.equal(pythonCount(text), 2);
});

test('las pruebas de JavaScript se cuentan corriéndolas, porque algunas nacen de un bucle', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claims-'));
  const file = path.join(dir, 'sample.test.mjs');
  fs.writeFileSync(file, "import test from 'node:test';\ntest('a', () => {});\n"
    + "for (const n of [1, 2, 3]) test('b' + n, () => {});\n");
  try {
    assert.equal(countJs(file), 4);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cada grupo de la tabla apunta a un archivo de pruebas que existe', () => {
  for (const [label, file] of GROUPS) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), label + ' → ' + file);
  }
});

// --- El repositorio tal como está ---

test('el README y docs/Verificacion.md de este repositorio pasan las reglas rápidas', () => {
  assert.deepEqual(quick(ROOT), []);
});

test('las reglas rápidas señalan cada clase de falta en un repositorio de mentira', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claims-'));
  try {
    fs.mkdirSync(path.join(dir, 'docs'));
    fs.mkdirSync(path.join(dir, 'tests'));
    fs.writeFileSync(path.join(dir, 'README.md'), 'Usa `lib/fantasma.js`. Todo está probado en un equipo real.\n');
    fs.writeFileSync(path.join(dir, 'docs', 'Verificacion.md'), 'Nada que decir.\n');
    fs.writeFileSync(path.join(dir, 'tests', 'a.test.mjs'), '');
    fs.writeFileSync(path.join(dir, 'tests', 'b.test.mjs'), '');
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ scripts: { 'test:node': 'node --test tests/a.test.mjs' } }));
    const faults = quick(dir);
    assert.equal(faults.length, 3);
    assert.ok(faults.some((f) => f.includes('lib/fantasma.js')));
    assert.ok(faults.some((f) => f.includes('tests/b.test.mjs')));
    assert.ok(faults.some((f) => f.includes('probado en un equipo real')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// --- Llamado desde la línea de órdenes ---

// En Windows un antivirus puede tener abierto un instante un archivo recién escrito: se reintenta antes de fallar.
const discard = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

// Un repositorio de mentira con una falta y una copia del comprobador dentro.
function copyWithFault(root) {
  fs.mkdirSync(path.join(root, 'scripts'), { recursive: true });
  fs.mkdirSync(path.join(root, 'docs'));
  fs.copyFileSync(path.join(ROOT, 'scripts', 'check-claims.mjs'), path.join(root, 'scripts', 'check-claims.mjs'));
  fs.writeFileSync(path.join(root, 'README.md'), 'Usa `lib/fantasma.js`.\n');
  fs.writeFileSync(path.join(root, 'docs', 'Verificacion.md'), 'Nada que decir.\n');
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { 'test:node': 'node --test' } }));
}

test('llamado por una ruta que pasa por un enlace, comprueba igual que por la ruta real', () => {
  // El enlace apunta a la copia y nunca a este repositorio: es una unión de carpetas en Windows, que no pide
  // permisos, y un enlace simbólico en los demás sistemas.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claims-'));
  const real = path.join(dir, 'real');
  const link = path.join(dir, 'enlace');
  try {
    copyWithFault(real);
    fs.symlinkSync(real, link, 'junction');
    const run = (root, flags = []) => spawnSync(process.execPath, [...flags, path.join(root, 'scripts', 'check-claims.mjs')],
      { encoding: 'utf8', cwd: dir });
    const direct = run(real);
    assert.equal(direct.status, 1);
    assert.match(direct.stderr, /lib\/fantasma\.js/);
    // Node resuelve el enlace del archivo de entrada, salvo que se le pida conservarlo. En los dos modos debe comprobar.
    for (const flags of [[], ['--preserve-symlinks-main']]) {
      const linked = run(link, flags);
      assert.equal(linked.status, 1, 'node ' + flags.join(' '));
      assert.equal(linked.stderr, direct.stderr, 'node ' + flags.join(' '));
    }
  } finally {
    // El enlace se quita solo, sin borrado recursivo, antes de vaciar la carpeta temporal.
    try { fs.unlinkSync(link); } catch { try { fs.rmdirSync(link); } catch { /* no llegó a crearse */ } }
    discard(dir);
  }
});

test('importado, desde otro archivo o desde una orden sin archivo, no se pone a comprobar', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'claims-'));
  try {
    copyWithFault(dir);
    fs.writeFileSync(path.join(dir, 'importa.mjs'), "import './scripts/check-claims.mjs';\nconsole.log('importado');\n");
    const url = pathToFileURL(path.join(dir, 'scripts', 'check-claims.mjs')).href;
    const ways = [
      [path.join(dir, 'importa.mjs')],
      ['--input-type=module', '-e', 'await import(' + JSON.stringify(url) + "); console.log('importado');"],
    ];
    for (const args of ways) {
      const run = spawnSync(process.execPath, args, { encoding: 'utf8', cwd: dir });
      assert.equal(run.status, 0, args[0]);
      assert.match(run.stdout, /^importado\r?\n$/, args[0]);
      assert.doesNotMatch(run.stderr, /fantasma/, args[0]);
    }
  } finally {
    discard(dir);
  }
});
