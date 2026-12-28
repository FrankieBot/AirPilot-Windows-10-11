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
const policy = require('../lib/live_policy.js');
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
    const begin = (line) => {
      const request = JSON.parse(line);
      calls.push({ file, args, options, request, child, invoked: false });
      setImmediate(() => script(child, request));
    };
    // Una lectura cierra la entrada con su petición; una pulsación la escribe y después cierra con «invoke».
    child.stdin.write = begin;
    child.stdin.end = (line) => {
      if (line !== 'invoke\n') return begin(line);
      calls[calls.length - 1].invoked = true;
      setImmediate(() => child.emit('invoke'));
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
  // Revisión del PR 27: un código corto tampoco pasa, venga con su palabra o solo.
  for (const name of ['PIN=1234', 'PIN 1234', 'Tu PIN es 4821', 'Código 4821', 'codigo: 48-21', 'CVV 123', 'CVC: 987', 'Code 5521', '1234', '48 21', '#4821', '12.345'])
    assert.equal(controls.cleanName(name), '', name);
  for (const name of ['Código postal', 'Cambiar PIN', 'Ver código', 'Paso 2', 'Windows 11', 'Página 12', 'Guardar (2)', '7', '100 %'])
    assert.ok(controls.cleanName(name), name);
  // Segunda revisión: las mismas reglas con cifras y letras de ancho completo o de otra escritura.
  for (const name of ['PIN: １２３４', 'ＰＩＮ 1234', 'PIN：１２３４', 'CVV １２３', 'Código ٤٨٢١', '１２３４', '٤٨٢١', 'ｓｋ-abc', 'ana＠correo.com', 'Tarjeta ４１１１ １１１１ １１１１'])
    assert.equal(controls.cleanName(name), '', name);
  for (const name of ['Paso ２', 'Página １２', 'Ｇｕａｒｄａｒ'])
    assert.ok(controls.cleanName(name), name);
});

test('la ventana leída trae el nombre que le da el ejecutor solo si viene bien formado', () => {
  const read = (front) => controls.snapshotData({ window: WINDOW, front: front, controls: [] });
  assert.equal(read('6621:4120').front, '6621:4120');
  for (const odd of [undefined, '', '6621', 'a:b', '6621:4120:1', ' 6621:4120', 6621, '-5:10']) assert.ok(!('front' in read(odd)), String(odd));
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

// ---- Pulsar un botón por su nombre, sin mover el ratón ----

const SAVE = button(1, 'Guardar', 900, 480);
// El auxiliar de mentira para una pulsación: contesta qué control hay en ese punto y, si le llega «invoke», el resultado.
const presses = (view, invoked) => (child) => {
  child.once('invoke', () => { child.say(JSON.stringify(invoked) + '\n'); child.exit(0); });
  child.say('"ready"\n');
  child.say(JSON.stringify(view) + '\n');
};
const same = (extra) => Object.assign({ window: WINDOW, controls: [SAVE], truncated: false, pointerOnly: false }, extra);
const pressing = (helper, extra, more) => reader(helper, more).press(Object.assign({ window: WINDOW, control: SAVE }, extra));

test('pulsa solo después de comprobar que en ese punto sigue el mismo botón de la misma ventana', async () => {
  const helper = fakeHelper(presses(same(), true));
  assert.equal(await pressing(helper), true);
  assert.deepEqual(helper.calls[0].request, { self: 4321, window: WINDOW, x: 950, y: 500, press: true });
  assert.equal(helper.calls[0].invoked, true);
});

test('si el botón cambió de nombre, de sitio, de estado o de ventana, no se pulsa', async () => {
  const cases = [
    same({ controls: [button(1, 'Borrar', 900, 480)] }),
    same({ controls: [button(1, 'Guardar', 901, 480)] }),
    same({ controls: [button(2, 'Guardar', 900, 480)] }),
    same({ controls: [button(1, 'Guardar', 900, 480, { role: 'switch', state: true })] }),
    same({ controls: [button(1, 'Guardar', 900, 480, { state: true })] }),
    same({ controls: [SAVE, button(2, 'Otro', 10, 10)] }),
    same({ controls: [] }),
    same({ window: id('e') }),
    same({ pointerOnly: 'no' })
  ];
  for (const view of cases) {
    const helper = fakeHelper(presses(view, true));
    assert.equal(await pressing(helper), false, JSON.stringify(view).slice(0, 90));
    assert.equal(helper.calls[0].invoked, false);
    assert.equal(helper.calls[0].child.killed, true);
  }
});

test('un botón que no admite pulsarse así se dice, y no se le envía la orden', async () => {
  const helper = fakeHelper(presses(same({ pointerOnly: true }), true));
  assert.equal(await pressing(helper), 'pointer');
  assert.equal(helper.calls[0].invoked, false);
});

test('si Windows contesta que no lo pulsó, o contesta otra cosa, la pulsación no cuenta', async () => {
  for (const said of [false, 'true', 1, null, {}]) assert.equal(await pressing(fakeHelper(presses(same(), said))), false, String(said));
  const crashed = fakeHelper((child) => { child.once('invoke', () => child.exit(1)); child.say('"ready"\n'); child.say(JSON.stringify(same()) + '\n'); });
  assert.equal(await pressing(crashed), false);
});

test('lo que no es un botón, o no salió de una lectura, ni siquiera lanza el auxiliar', async () => {
  const helper = fakeHelper(presses(same(), true));
  assert.equal(await pressing(helper, { control: button(1, 'Enlace', 0, 0, { role: 'link' }) }), false);
  assert.equal(await pressing(helper, { control: null }), false);
  assert.equal(await pressing(helper, { control: Object.assign({}, SAVE, { id: 'x' }) }), false);
  assert.equal(await pressing(helper, { window: 'corta' }), false);
  const gone = new AbortController();
  gone.abort();
  assert.equal(await pressing(helper, { signal: gone.signal }), false);
  assert.equal(await controls.createReader({ start: null, file: 'x' }).press({ window: WINDOW, control: SAVE }), false);
  assert.equal(helper.calls.length, 0);
});

test('si no da tiempo antes de enviar la orden consta que no se pulsó; después de enviarla, no se sabe', async () => {
  assert.equal(await pressing(fakeHelper(() => {}), {}, { timeout: 20 }), 'unsent');
  // Queda menos de 0,4 s de plazo cuando el auxiliar contesta: no se envía la orden.
  const tight = fakeHelper(presses(same(), true));
  assert.equal(await pressing(tight, {}, { timeout: 300 }), 'unsent');
  assert.equal(tight.calls[0].invoked, false);
  const mute = fakeHelper((child) => { child.say('"ready"\n'); child.say(JSON.stringify(same()) + '\n'); });
  assert.equal(await pressing(mute, {}, { timeout: 460 }), false);
  assert.equal(mute.calls[0].invoked, true);
});

test('detener durante la pulsación la corta', async () => {
  const stop = new AbortController();
  const helper = fakeHelper((child) => { child.say('"ready"\n'); stop.abort(); child.say(JSON.stringify(same()) + '\n'); });
  assert.equal(await pressing(helper, { signal: stop.signal }), false);
  assert.equal(helper.calls[0].invoked, false);
});

test('con referencias, cada botón de la lista lleva la suya y lo demás no', () => {
  const view = { window: WINDOW, controls: [SAVE, button(2, 'Ayuda', 100, 100, { role: 'link' }), button(3, 'Cerrar', 300, 300)] };
  const refs = new Map();
  const text = controls.hints(controls.controlMap(view, SCREEN), refs);
  const rows = JSON.parse(text.slice(text.indexOf('[[')));
  assert.deepEqual(rows.map((row) => row.length), [5, 4, 5]);
  assert.deepEqual([...refs.keys()], [rows[0][4], rows[2][4]]);
  for (const ref of refs.keys()) assert.match(ref, /^c[a-f0-9]{12}-\d{1,2}$/);
  const entry = refs.get(rows[0][4]);
  assert.deepEqual([entry.px, entry.py, entry.name], [950, 500, 'Guardar']);
  assert.deepEqual(entry.target, { window: WINDOW, control: SAVE });
  assert.match(text, /"t":"press"/);
  // Otra lectura, otras referencias: una vieja no se puede adivinar.
  const again = new Map();
  controls.hints(controls.controlMap(view, SCREEN), again);
  assert.notEqual([...again.keys()][0], [...refs.keys()][0]);
  // Sin referencias no se le ofrece pulsar.
  assert.ok(!controls.hints(controls.controlMap(view, SCREEN)).includes('press'));
  assert.ok(!controls.hints(controls.controlMap({ window: WINDOW, controls: [button(2, 'Ayuda', 100, 100, { role: 'link' })] }, SCREEN), new Map()).includes('press'));
});

const M = { x: 0, y: 0, w: 2000, h: 1000 };
const REFS = { 'c0123456789ab-1': { x: 950, y: 500, name: 'Guardar' } };
const plan = (actions, options) => policy.normalize(actions, M, Object.assign({ mode: 'act', refs: REFS }, options));

test('pulsar es, para los frenos, un clic izquierdo en el centro del botón', () => {
  const { items, dropped } = plan([{ t: 'press', ref: 'c0123456789ab-1', confirm: 'envía el formulario' }]);
  assert.equal(dropped, 0);
  assert.deepEqual(items, [{ t: 'click', x: 950, y: 500, nx: 475, ny: 501, button: 'left', count: 1, press: 'c0123456789ab-1', name: 'Guardar', confirm: 'envía el formulario' }]);
  assert.equal(policy.isInput(items[0]), true);
  assert.equal(policy.describe(items[0]), 'Pulsar el botón «Guardar»');
  assert.equal(policy.classify(items[0], policy.newState()).verdict, 'confirm');
  assert.equal(policy.classify(plan([{ t: 'press', ref: 'c0123456789ab-1' }]).items[0], policy.newState()).verdict, 'allow');
});

test('al ejecutor le llega una comprobación de ese punto que no toca nada', () => {
  const [item] = plan([{ t: 'press', ref: 'c0123456789ab-1' }]).items;
  assert.deepEqual(policy.toExecutor(item), [{ t: 'click', x: 950, y: 500, button: 'left', count: 1, dry: true }]);
  assert.deepEqual(policy.toExecutor(plan([{ t: 'click', x: 10, y: 10 }]).items[0]), [{ t: 'click', x: 20, y: 10, button: 'left', count: 1 }]);
});

test('una referencia que no es de este paso, mal escrita o fuera de la pantalla no vale', () => {
  const outside = { 'c0123456789ab-2': { x: 2000, y: 10, name: 'Fuera' }, 'c0123456789ab-3': { x: 5.5, y: 10, name: 'Medio' }, 'c0123456789ab-4': { x: 5, y: 10, name: '' } };
  const bad = [{ t: 'press', ref: 'c0123456789ab-9' }, { t: 'press', ref: 'toString' }, { t: 'press', ref: '__proto__' }, { t: 'press' }, { t: 'press', ref: 7 }, { t: 'press', ref: 'c0123456789ab-2' }, { t: 'press', ref: 'c0123456789ab-3' }, { t: 'press', ref: 'c0123456789ab-4' }];
  assert.deepEqual(plan(bad, { refs: Object.assign({}, REFS, outside) }), { items: [], dropped: bad.length });
  assert.deepEqual(plan([{ t: 'press', ref: 'c0123456789ab-1' }], { refs: undefined }), { items: [], dropped: 1 });
  assert.deepEqual(plan([{ t: 'press', ref: 'c0123456789ab-1' }], { mode: 'guide' }), { items: [], dropped: 1 });
});
