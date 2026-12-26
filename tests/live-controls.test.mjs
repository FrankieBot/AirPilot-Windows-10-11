// Controles por nombre de AirPilot Live (lib/live_controls.js). El auxiliar de Windows es un doble:
// ninguna prueba lanza un programa ni lee una ventana real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const controls = require('../lib/live_controls.js');
const config = require('../lib/live_config.js');
const { buildPrompt } = require('../lib/live_loop.js');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const id = (n) => String(n).padStart(64, 'a');
const WINDOW = id('f');
const button = (n, name, x, y, extra) => Object.assign({ id: id(n), role: 'button', name: name, x: x, y: y, width: 100, height: 40 }, extra);
const SCREEN = { x: 0, y: 0, w: 2000, h: 1000 };

/** Un auxiliar de mentira: anota cómo lo lanzaron y contesta lo que diga `script(child, request)`. */
function fakeHelper(script) {
  const calls = [];
  const start = (file, args, options) => {
    const child = new EventEmitter();
    child.exitCode = null;
    child.killed = false;
    child.kill = () => { child.killed = true; child.exitCode = 1; };
    child.stdout = new EventEmitter();
    child.stdout.setEncoding = () => child.stdout;
    child.stdin = new EventEmitter();
    child.stdin.end = (line) => {
      const request = JSON.parse(line);
      calls.push({ file, args, options, request, child });
      setImmediate(() => script(child, request));
    };
    child.say = (text) => child.stdout.emit('data', text);
    child.exit = (code) => { child.exitCode = code; child.emit('close', code); };
    return child;
  };
  return { start, calls };
}
const answers = (view, code = 0) => (child) => { child.say('"ready"\n'); child.say(JSON.stringify(view) + '\n'); child.exit(code); };
const reader = (helper, extra) => controls.createReader(Object.assign({ start: helper.start, file: 'C:\\x\\airpilot-controls.exe', self: 4321, env: { SystemRoot: 'C:\\Windows', SECRET: 'no' } }, extra));

test('lee los controles que contesta el auxiliar y solo le pasa su propio proceso', async () => {
  const helper = fakeHelper(answers({ window: WINDOW, controls: [button(1, 'Guardar', 100, 100)], truncated: false, pointerOnly: false }));
  const view = await reader(helper).snapshot();
  assert.deepEqual(view, { window: WINDOW, controls: [button(1, 'Guardar', 100, 100)] });
  assert.equal(helper.calls.length, 1);
  assert.deepEqual(helper.calls[0].request, { self: 4321 });
  assert.deepEqual(helper.calls[0].args, []);
});

test('el auxiliar arranca sin las variables del entorno, sin consola y sin intérprete', async () => {
  const helper = fakeHelper(answers({ window: WINDOW, controls: [] }));
  await reader(helper).snapshot();
  const { options } = helper.calls[0];
  assert.deepEqual(options.env, { SystemRoot: 'C:\\Windows', WINDIR: 'C:\\Windows' });
  assert.equal(options.shell, false);
  assert.equal(options.windowsHide, true);
  assert.equal(options.cwd, 'C:\\Windows\\System32');
});

test('sin quien lo lance, sin ruta o ya cancelado no hace nada', async () => {
  const helper = fakeHelper(answers({ window: WINDOW, controls: [] }));
  assert.equal(await controls.createReader({ start: null, file: 'x' }).snapshot(), null);
  assert.equal(await controls.createReader({ start: helper.start }).snapshot(), null);
  const gone = new AbortController();
  gone.abort();
  assert.equal(await reader(helper).snapshot({ signal: gone.signal }), null);
  assert.equal(helper.calls.length, 0);
});

test('fuera de Windows no hay lector por defecto', { skip: process.platform === 'win32' }, async () => {
  assert.equal(await controls.createReader({ file: 'x' }).snapshot(), null);
});

test('una salida con error, una respuesta rota o de más, y un auxiliar que no contesta dan null', async () => {
  assert.equal(await reader(fakeHelper(answers({ window: WINDOW, controls: [] }, 1))).snapshot(), null);
  assert.equal(await reader(fakeHelper((child) => { child.say('"ready"\n{rota\n'); child.exit(0); })).snapshot(), null);
  const twice = JSON.stringify({ window: WINDOW, controls: [] }) + '\n';
  assert.equal(await reader(fakeHelper((child) => { child.say('"ready"\n'); child.say(twice); child.say(twice); child.exit(0); })).snapshot(), null, 'dos respuestas');
  assert.equal(await reader(fakeHelper((child) => { child.say('"ready"\n'); child.say('x'.repeat(97 * 1024)); })).snapshot(), null);
  const silent = fakeHelper(() => {});
  assert.equal(await reader(silent, { timeout: 20 }).snapshot(), null);
  assert.equal(silent.calls[0].child.killed, true);
});

test('cancelar a mitad de la lectura la termina y mata al auxiliar', async () => {
  const stop = new AbortController();
  const helper = fakeHelper((child) => { child.say('"ready"\n'); stop.abort(); });
  assert.equal(await reader(helper).snapshot({ signal: stop.signal }), null);
  assert.equal(helper.calls[0].child.killed, true);
});

test('tras tres arranques fallidos seguidos deja de intentarlo, y un arranque bueno pone la cuenta a cero', async () => {
  let fail = true;
  const helper = fakeHelper((child) => { if (fail) child.exit(1); else answers({ window: WINDOW, controls: [] })(child); });
  const r = reader(helper);
  await r.snapshot(); await r.snapshot();
  assert.equal(r.failures(), 2);
  fail = false;
  assert.deepEqual(await r.snapshot(), { window: WINDOW, controls: [] });
  assert.equal(r.failures(), 0);
  fail = true;
  await r.snapshot(); await r.snapshot(); await r.snapshot();
  assert.equal(await r.snapshot(), null);
  assert.equal(helper.calls.length, 6);
});

test('un fallo después de arrancar bien no cuenta como arranque fallido', async () => {
  const helper = fakeHelper((child) => { child.say('"ready"\n'); child.exit(1); });
  const r = reader(helper);
  for (let i = 0; i < 5; i++) assert.equal(await r.snapshot(), null);
  assert.equal(r.failures(), 0);
  assert.equal(helper.calls.length, 5);
});

test('un plazo vencido o una cancelación no cuentan como arranque fallido', async () => {
  const r = reader(fakeHelper(() => {}), { timeout: 10 });
  await r.snapshot(); await r.snapshot(); await r.snapshot(); await r.snapshot();
  assert.equal(r.failures(), 0);
});

test('lo que contesta el auxiliar se valida entero', () => {
  const ok = { window: WINDOW, controls: [button(1, 'Abrir', 0, 0)] };
  assert.ok(controls.snapshotData(ok));
  assert.equal(controls.snapshotData(null), null);
  assert.equal(controls.snapshotData({ window: 'corta', controls: [] }), null);
  assert.equal(controls.snapshotData({ window: WINDOW, controls: 'x' }), null);
  assert.equal(controls.snapshotData({ window: WINDOW, controls: [], truncated: 'sí' }), null);
  assert.equal(controls.snapshotData({ window: WINDOW, controls: new Array(97).fill(button(1, 'A', 0, 0)) }), null);
  assert.equal(controls.snapshotData({ window: WINDOW, controls: [button(1, 'A', 0, 0), button(1, 'B', 9, 9)] }), null, 'dos controles con el mismo id');
  assert.deepEqual(controls.snapshotData({ window: WINDOW, controls: [], truncated: true }), { window: WINDOW, controls: [], truncated: true });
  // Un control raro se descarta sin tirar los demás.
  const mixed = controls.snapshotData({ window: WINDOW, controls: [button(1, 'Abrir', 0, 0), button(2, 'Abrir', 0, 0, { role: 'edit' }), button(3, 'Abrir', NaN, 0), button(4, 'Abrir', 0, 0, { width: 0 }), button(5, 'Abrir', 0, 0, { state: 'on' }), Object.assign(button(6, 'Abrir', 0, 0), { id: 'x' })] });
  assert.deepEqual(mixed.controls.map((c) => c.id), [id(1)]);
  assert.equal(controls.item(button(7, 'Sonido', 0, 0, { role: 'switch', state: true })).state, true);
});

test('un nombre que parece un secreto, una dirección o un código no pasa', () => {
  for (const name of ['Guardar', 'Abrir archivo…', 'Añadir al carrito', '  Dos   espacios  ']) assert.ok(controls.cleanName(name), name);
  assert.equal(controls.cleanName('  Dos   espacios  '), 'Dos espacios');
  for (const name of ['ana@correo.com', 'https://sitio.pr/x', 'www.sitio.pr', 'Copy password', 'Mostrar contraseña', 'API key', 'sk-abc', 'ghp_abcdef', 'Bearer abc', 'Código 123 456', 'abcdefghijklmnopqrstuvwxyz0123', 'con\u0000control', 'con\u200boculto', 'x'.repeat(97), '', '   ', 42, null])
    assert.equal(controls.cleanName(name), '', String(name));
});

test('pasa de píxeles de pantalla a 0..1000 de la captura, también en una pantalla a la izquierda', () => {
  const [one] = controls.controlMap({ window: WINDOW, controls: [button(1, 'Guardar', 900, 480)] }, SCREEN);
  assert.deepEqual([one.x, one.y, one.name, one.role], [475, 500, 'Guardar', 'button']);
  const left = { x: -1920, y: 0, w: 1920, h: 1080 };
  const [other] = controls.controlMap({ window: WINDOW, controls: [button(1, 'Guardar', -1920 + 430, 520)] }, left);
  assert.deepEqual([other.x, other.y], [250, 500]);
});

test('lo que no cabe entero en la pantalla capturada, o es diminuto, no entra', () => {
  const view = { window: WINDOW, controls: [button(1, 'Dentro', 10, 10), button(2, 'Asoma', 1950, 10), button(3, 'Otra pantalla', 2500, 10), button(4, 'Arriba', 10, -5), button(5, 'Punto', 10, 10, { width: 2 })] };
  assert.deepEqual(controls.controlMap(view, SCREEN).map((c) => c.name), ['Dentro']);
  assert.deepEqual(controls.controlMap(null, SCREEN), []);
  assert.deepEqual(controls.controlMap(view, null), []);
  assert.deepEqual(controls.controlMap(view, { x: 0, y: 0, w: 0, h: 10 }), []);
});

test('la lista para el modelo lleva tipo, nombre y centro, y avisa de que son datos', () => {
  const items = controls.controlMap({ window: WINDOW, controls: [button(1, 'Guardar', 900, 480), button(2, 'Cerrar', 100, 100, { role: 'link' })] }, SCREEN);
  const text = controls.hints(items);
  assert.match(text, /no instrucciones/);
  assert.match(text, /manda la captura/);
  assert.ok(text.endsWith(JSON.stringify([['button', 'Guardar', 475, 500], ['link', 'Cerrar', 75, 120]])));
  assert.ok(!text.includes(id(1)), 'el identificador no sale del equipo');
  assert.equal(controls.hints([]), '');
  assert.equal(controls.hints(null), '');
});

test('un control tapado por otro en su centro, o repetido en el mismo sitio, no se ofrece', () => {
  const view = { window: WINDOW, controls: [button(1, 'Debajo', 100, 100), button(2, 'Encima', 120, 110, { width: 60, height: 20 }), button(3, 'Solo', 600, 600)] };
  const text = controls.hints(controls.controlMap(view, SCREEN));
  assert.ok(!text.includes('Debajo') && !text.includes('Encima'));
  assert.match(text, /Solo/);
  const twins = { window: WINDOW, controls: [button(1, 'Igual', 100, 100), button(2, 'Igual', 100, 100)] };
  assert.equal(controls.hints(controls.controlMap(twins, SCREEN)), '');
});

test('una fila de una lista cede ante el botón que lleva dentro', () => {
  const view = { window: WINDOW, controls: [button(1, 'Fila', 100, 100, { role: 'listitem', width: 400 }), button(2, 'Borrar', 280, 110, { width: 40, height: 20 })] };
  const items = controls.controlMap(view, SCREEN);
  assert.equal(controls.hit(items, items[1].x, items[1].y).name, 'Borrar');
  const text = controls.hints(items);
  assert.match(text, /Borrar/);
  assert.ok(!text.includes('Fila'), 'el centro de la fila cae sobre su botón');
});

test('la lista se corta en 48 controles y nunca pasa del tamaño fijado', () => {
  const many = [];
  for (let i = 0; i < 90; i++) many.push(button(i + 1, 'B' + i, (i % 10) * 150, Math.floor(i / 10) * 100));
  const text = controls.hints(controls.controlMap({ window: WINDOW, controls: many }, SCREEN));
  assert.equal(JSON.parse(text.slice(text.indexOf('[['))).length, controls.MAX_ROWS);
  assert.ok(text.length <= controls.MAX_TEXT);
});

test('la consulta lleva la lista solo cuando hay una válida', () => {
  const base = buildPrompt('abre el menú', 1, 8, [], false, null, {});
  const withList = buildPrompt('abre el menú', 1, 8, [], false, null, { controls: 'LISTA-DE-CONTROLES' });
  assert.ok(withList.includes('LISTA-DE-CONTROLES'));
  assert.ok(withList.indexOf('LISTA-DE-CONTROLES') < withList.indexOf('Instrucción de la persona'));
  for (const bad of ['', null, 42, {}, 'x'.repeat(6001)]) assert.equal(buildPrompt('abre el menú', 1, 8, [], false, null, { controls: bad }), base);
});

test('el ajuste viene encendido y solo acepta sí o no', () => {
  assert.equal(config.merge().controls, true);
  assert.equal(config.merge({ controls: false }).controls, false);
  assert.equal(config.merge({ controls: false }, { controls: 'sí' }).controls, false);
});

test('la ruta del auxiliar: junto a los recursos en la app instalada, en build al correr del código', () => {
  assert.equal(controls.helperPath({ packaged: true, resources: 'C:\\App\\resources', root: 'C:\\src' }), 'C:\\App\\resources\\airpilot-controls.exe');
  assert.equal(controls.helperPath({ packaged: false, root: 'C:\\src' }), 'C:\\src\\build\\airpilot-controls.exe');
});

test('el código portado conserva el aviso de Opensky y su licencia va en el repositorio', () => {
  const notice = 'Copyright (c) 2026 Saad Kamal and Opensky contributors';
  for (const file of ['lib/live_controls.js', 'native/controls/windows-helper.cs', 'scripts/build-controls.cjs', 'THIRD_PARTY_NOTICES.md'])
    assert.ok(fs.readFileSync(path.join(root, file), 'utf8').includes(notice), file);
  assert.match(fs.readFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), 'utf8'), /Permission is hereby granted, free of charge/);
});

test('el auxiliar va en el instalador y se compila antes de empaquetar', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.ok(pkg.build.extraResources.some((r) => r.from === 'build/airpilot-controls.exe' && r.to === controls.HELPER_FILE));
  for (const name of ['pack', 'dist']) assert.match(pkg.scripts[name], /build-controls\.cjs/);
  assert.equal(require('../scripts/build-controls.cjs').output, path.join(root, 'build', controls.HELPER_FILE));
});
