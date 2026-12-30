// Guardas de las ventanas de AirPilot, ensayadas con ventanas y un Electron de mentira:
// nada de esto abre una ventana real, toca el menú del equipo ni pide un permiso de verdad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Module = require('node:module');
const guard = require('../lib/live_guard.js');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const entryPath = path.join(root, 'main.js');

// Una ventana de mentira con lo que las guardas usan de Electron.
function fakeWindow() {
  const contents = { mainFrame: { name: 'principal' }, listeners: {}, opener: null };
  contents.setWindowOpenHandler = (handler) => { contents.opener = handler; };
  contents.on = (name, listener) => { contents.listeners[name] = listener; };
  const win = { webContents: contents, destroyed: false, isDestroyed: () => win.destroyed };
  return win;
}
// El aviso que Electron entrega con cada orden: quién la envía y desde qué marco de su página.
const from = (win, frame) => ({ sender: win.webContents, senderFrame: frame === undefined ? win.webContents.mainFrame : frame });

test('una ventana sellada niega cualquier ventana nueva', () => {
  const win = fakeWindow();
  guard.seal(win);
  assert.equal(typeof win.webContents.opener, 'function');
  for (const url of ['https://example.test/', 'file:///C:/otra.html', 'about:blank', '']) {
    assert.deepEqual(win.webContents.opener({ url: url }), { action: 'deny' }, url);
  }
});

test('una ventana sellada no navega: ni su página ni un marco dentro de ella', () => {
  const win = fakeWindow();
  guard.seal(win);
  for (const name of ['will-navigate', 'will-frame-navigate']) {
    let prevented = 0;
    assert.equal(typeof win.webContents.listeners[name], 'function', name);
    win.webContents.listeners[name]({ url: 'https://example.test/', preventDefault: () => { prevented += 1; } });
    assert.equal(prevented, 1, name);
  }
});

test('sellar no calla si la ventana no admite una guarda', () => {
  const noOpener = fakeWindow();
  delete noOpener.webContents.setWindowOpenHandler;
  assert.throws(() => guard.seal(noOpener));
  const noEvents = fakeWindow();
  delete noEvents.webContents.on;
  assert.throws(() => guard.seal(noEvents));
});

test('reconoce como remitente solo al marco principal de la ventana', () => {
  const win = fakeWindow();
  const other = fakeWindow();
  assert.equal(guard.sentBy(from(win), win), true);
  assert.equal(guard.sentBy(from(other), win), false, 'otra ventana');
  assert.equal(guard.sentBy(from(win, { name: 'marco interior' }), win), false, 'un marco dentro de la ventana');
  assert.equal(guard.sentBy(from(win, other.webContents.mainFrame), win), false, 'el marco principal de otra ventana');
  assert.equal(guard.sentBy(from(win, null), win), false, 'el marco ya no existe');
  assert.equal(guard.sentBy({ sender: win.webContents }, win), false, 'sin marco');
  assert.equal(guard.sentBy({ senderFrame: win.webContents.mainFrame }, win), false, 'sin remitente');
  assert.equal(guard.sentBy({}, win), false, 'aviso vacío');
  assert.equal(guard.sentBy(undefined, win), false, 'sin aviso');
});

test('sin marcos que comparar no hay coincidencia', () => {
  const bare = fakeWindow();
  delete bare.webContents.mainFrame;
  assert.equal(guard.sentBy({ sender: bare.webContents }, bare), false);
  assert.equal(guard.sentBy({ sender: bare.webContents, senderFrame: undefined }, bare), false);
});

test('una ventana cerrada o ausente no es remitente de nada', () => {
  const win = fakeWindow();
  const event = from(win);
  assert.equal(guard.sentBy(event, null), false);
  assert.equal(guard.sentBy(event, undefined), false);
  win.destroyed = true;
  assert.equal(guard.sentBy(event, win), false);
});

test('solo atiende lo que pide la ventana: a los demás les responde null sin llamar a nada', () => {
  const win = fakeWindow();
  const other = fakeWindow();
  const calls = [];
  const handler = guard.only(() => win, (event, a, b) => { calls.push([event.sender === win.webContents, a, b]); return 'hecho'; });
  assert.equal(handler(from(other), 1, 2), null);
  assert.equal(handler(from(win, { name: 'marco interior' }), 1, 2), null);
  assert.equal(handler({}, 1, 2), null);
  assert.deepEqual(calls, []);
  assert.equal(handler(from(win), 1, 2), 'hecho');
  assert.deepEqual(calls, [[true, 1, 2]]);
});

test('la ventana se mira en cada orden: una vez cerrada ya no se atiende ninguna', () => {
  let win = fakeWindow();
  const event = from(win);
  const handler = guard.only(() => win, () => 'hecho');
  assert.equal(handler(event), 'hecho');
  win = null;
  assert.equal(handler(event), null);
});

test('niega cualquier permiso web que pida o consulte una página', () => {
  const session = { request: null, check: null };
  session.setPermissionRequestHandler = (handler) => { session.request = handler; };
  session.setPermissionCheckHandler = (handler) => { session.check = handler; };
  guard.denyPermissions(session);
  for (const permission of ['media', 'geolocation', 'notifications', 'clipboard-read', 'display-capture', 'openExternal', 'fullscreen', 'unknown']) {
    const answers = [];
    session.request({}, permission, (granted) => answers.push(granted), {});
    assert.deepEqual(answers, [false], permission);
    assert.equal(session.check({}, permission, 'file://', {}), false, permission);
    assert.equal(session.check(null, permission, '', {}), false, permission + ' sin página');
  }
});

test('el micrófono es la única excepción, solo sin cámara y solo mientras quien manda diga que sí', () => {
  const session = {};
  session.setPermissionRequestHandler = (handler) => { session.request = handler; };
  session.setPermissionCheckHandler = (handler) => { session.check = handler; };
  const live = { name: 'Live' };
  let on = false;
  const asked = [];
  guard.denyPermissions(session, (contents) => { asked.push(contents); return on && contents === live; });
  const request = (contents, permission, details) => { let answer; session.request(contents, permission, (granted) => { answer = granted; }, details); return answer; };
  const audio = { mediaTypes: ['audio'], isMainFrame: true };
  assert.equal(request(live, 'media', audio), false, 'con la escucha apagada');
  on = true;
  assert.equal(request(live, 'media', audio), true);
  assert.equal(session.check(live, 'media', 'file://', { mediaType: 'audio', isMainFrame: true }), true);
  const denied = [
    ['otra ventana', { name: 'capa' }, 'media', audio],
    ['sin página', null, 'media', audio],
    ['la cámara', live, 'media', { mediaTypes: ['video'] }],
    ['micrófono con cámara', live, 'media', { mediaTypes: ['audio', 'video'] }],
    ['micrófono dos veces', live, 'media', { mediaTypes: ['audio', 'audio'] }],
    ['sin decir qué', live, 'media', { mediaTypes: [] }],
    ['sin lista', live, 'media', {}],
    ['sin detalles', live, 'media', undefined],
    ['un marco dentro de la página', live, 'media', { mediaTypes: ['audio'], isMainFrame: false }],
    ['sin decir si es el marco principal', live, 'media', { mediaTypes: ['audio'] }],
    ['un marco principal que no es un sí', live, 'media', { mediaTypes: ['audio'], isMainFrame: 1 }],
    ['capturar la pantalla', live, 'display-capture', audio],
    ['el portapapeles', live, 'clipboard-read', audio],
    ['abrir algo fuera', live, 'openExternal', audio]
  ];
  for (const [what, contents, permission, details] of denied) assert.equal(request(contents, permission, details), false, what);
  for (const [what, contents, permission, details] of [
    ['otra ventana', { name: 'capa' }, 'media', { mediaType: 'audio' }],
    ['la cámara', live, 'media', { mediaType: 'video' }],
    ['sin saber qué', live, 'media', { mediaType: 'unknown' }],
    ['sin detalles', live, 'media', undefined],
    ['un marco', live, 'media', { mediaType: 'audio', isMainFrame: false }],
    ['sin decir si es el marco principal', live, 'media', { mediaType: 'audio' }],
    ['un marco principal que no es un sí', live, 'media', { mediaType: 'audio', isMainFrame: 'true' }],
    ['otro permiso', live, 'geolocation', { mediaType: 'audio' }]
  ]) assert.equal(session.check(contents, permission, 'file://', details), false, what);
  // Lo que no es exactamente `true`, o una pregunta que falla, es un no.
  for (const odd of [() => 1, () => 'sí', () => { throw new Error('roto'); }, 'siempre', null]) {
    guard.denyPermissions(session, odd);
    assert.equal(request(live, 'media', audio), false);
    assert.equal(session.check(live, 'media', 'file://', { mediaType: 'audio' }), false);
  }
});

// El arranque de la aplicación (main.js) con un Electron de mentira: anota, en orden, lo que pide.
let stage = null;
const loadModule = Module._load;
Module._load = function (request, parent, isMain) {
  if (stage && parent && parent.filename === entryPath && Object.prototype.hasOwnProperty.call(stage.modules, request)) return stage.modules[request];
  return loadModule.call(this, request, parent, isMain);
};

function start(t, options = {}) {
  const s = { log: [], appEvents: {}, ready: null, windows: [], handlers: {} };
  // Los argumentos con los que se abrió la aplicación, por ejemplo `--live`.
  if (options.args) {
    const argv = process.argv;
    process.argv = [argv[0], entryPath, ...options.args];
    t.after(() => { process.argv = argv; });
  }
  class FakeWindow {
    constructor() {
      s.log.push('ventana');
      s.windows.push(this);
      this.webContents = { setWindowOpenHandler: () => {}, on: () => {}, send: () => {}, mainFrame: {} };
    }
    loadFile() {}
    on() {}
    isDestroyed() { return false; }
    destroy() {}
  }
  const app = {
    isPackaged: options.packaged === true,
    getPath: () => os.tmpdir(),
    getVersion: () => '0.0.0',
    on: (name, listener) => { s.appEvents[name] = listener; },
    once: (name, listener) => { s.appEvents[name] = listener; },
    requestSingleInstanceLock: () => true,
    whenReady: () => new Promise((resolve) => { s.ready = resolve; }),
    quit: () => { s.log.push('salir'); }
  };
  s.modules = {
    electron: {
      app: app,
      BrowserWindow: FakeWindow,
      dialog: { showErrorBox: () => { s.log.push('aviso de error'); } },
      ipcMain: { handle: (channel, handler) => { s.handlers[channel] = handler; } },
      Menu: { setApplicationMenu: (menu) => { if (options.menuThrows) throw new Error('sin menú'); s.log.push(['menú', menu]); } }
    },
    './lib/rtc': { info: () => ({ ok: false }) },
    // `liveRefuses` es un Live que no pudo abrir con sus guardas: avisa con un error y no deja nada abierto.
    './live_main': { open: () => { s.log.push('abrir Live'); if (options.liveRefuses) throw new Error('sin guardas'); }, close: () => {}, isOpen: () => false },
    './lib/updates': { createUpdater: () => ({ status: () => ({}), check: async () => ({}), setEnabled: () => ({}), onQuit: () => {} }), EVERY: 3600000 },
    './lib/subscriptions': { environment: () => ({}) },
    './lib/python': { pythonPath: () => 'python' },
    'node:child_process': { spawn: () => { throw new Error('esta prueba no lanza programas'); } }
  };
  stage = s;
  // Al terminar, el cierre de mentira de la aplicación apaga los relojes que el arranque dejó puestos.
  t.after(() => { if (s.appEvents.quit) s.appEvents.quit({}, 0); stage = null; });
  delete require.cache[entryPath];
  require(entryPath);
  s.opened = async () => { s.ready(); await new Promise((resolve) => setImmediate(resolve)); };
  return s;
}

test('la aplicación instalada quita el menú por defecto de Electron antes de abrir una ventana', async (t) => {
  const s = start(t, { packaged: true });
  await s.opened();
  assert.deepEqual(s.log, [['menú', null], 'ventana']);
});

test('en desarrollo el menú de Electron se queda', async (t) => {
  const s = start(t, { packaged: false });
  await s.opened();
  assert.deepEqual(s.log, ['ventana']);
});

test('si Electron no deja quitar el menú, la aplicación abre igual', async (t) => {
  const s = start(t, { packaged: true, menuThrows: true });
  await s.opened();
  assert.deepEqual(s.log, ['ventana']);
});

test('la aplicación abierta con --live abre Live sin pasar por el selector', async (t) => {
  const s = start(t, { args: ['--live'] });
  await s.opened();
  assert.deepEqual(s.log, ['abrir Live']);
});

test('si Live no puede abrir, la aplicación abierta con --live avisa y termina: no se queda sin ventana', async (t) => {
  const s = start(t, { args: ['--live'], liveRefuses: true });
  await s.opened();
  assert.deepEqual(s.log, ['abrir Live', 'aviso de error', 'salir']);
});

test('si Live no puede abrir al escogerlo en el selector, la aplicación avisa y termina', async (t) => {
  const s = start(t, { liveRefuses: true });
  await s.opened();
  const launcher = s.windows[0];
  s.handlers['launcher:choose']({ sender: launcher.webContents, senderFrame: launcher.webContents.mainFrame }, 'live');
  assert.deepEqual(s.log, ['ventana', 'abrir Live', 'aviso de error', 'salir']);
});
