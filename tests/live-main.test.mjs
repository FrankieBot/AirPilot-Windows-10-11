// Ensayo del cableado de AirPilot Live con un Electron de mentira.
// Nada de esto toca el equipo: las ventanas, las teclas globales, la captura, el modelo y
// PowerShell son dobles, y el ejecutor es un guion de prueba que solo anota lo que recibe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const Module = require('node:module');
const realChildProcess = require('node:child_process');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const mainPath = path.join(root, 'live_main.js');
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
// Anota lo que recibe y responde como el ejecutor real: la ventana activa es la que diga front.txt, o ninguna si no existe.
const EXECUTOR_STUB = [
  'import json, os, sys',
  'raw = sys.stdin.read()',
  'backend = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir)',
  'with open(os.path.join(backend, "acts.log"), "a", encoding="utf-8") as log:',
  '    log.write(raw + "\\n")',
  'front = os.path.join(backend, "front.txt")',
  'answer = {"ok": True, "focus": open(front, encoding="utf-8").read() if os.path.exists(front) else None}',
  'data = json.loads(raw)',
  'if not data.get("probe"):',
  '    answer["count"] = len(data["actions"])',
  'print(json.dumps(answer))',
  ''
].join('\n');

// El lector de la exclusión, de mentira: anota la consulta y responde lo que la prueba dejó en shield.json
// (por defecto, que Windows confirmó todas las ventanas, como en un Windows 10 de la versión 2004 o posterior).
const SHIELD_STUB = [
  'import json, os, sys',
  'raw = sys.stdin.read()',
  'backend = os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir)',
  'with open(os.path.join(backend, "shield.log"), "a", encoding="utf-8") as log:',
  '    log.write(raw + "\\n")',
  'prepared = os.path.join(backend, "shield.json")',
  'if os.path.exists(prepared):',
  '    print(open(prepared, encoding="utf-8").read())',
  'else:',
  '    print(json.dumps({"ok": True, "excluded": [True] * len(json.loads(raw)["windows"])}))',
  ''
].join('\n');

let current = null;
const loadModule = Module._load;
Module._load = function (request, parent, isMain) {
  if (current && parent && parent.filename === mainPath) {
    if (request === 'electron') return current.electron;
    if (request === './lib/subscriptions') return current.subs;
    if (request === 'node:child_process') return current.childProcess;
  }
  return loadModule.call(this, request, parent, isMain);
};

const reply = (say, actions, done) => JSON.stringify({ say: say, actions: actions || [], done: done !== false });
const screens = require('../lib/live_screens.js');
// Pantallas ficticias de 1000 × 1000. Tres iguales: la principal (11), una a su izquierda (22) y otra encima (33);
// se numeran 1 = 33, 2 = 22, 3 = 11.
const display = (id, x, y) => ({ id: id, scaleFactor: 1, bounds: { x: x, y: y, width: 1000, height: 1000 } });
const SOLO = [display(1, 0, 0)];
const TRIO = [display(11, 0, 0), display(22, -1000, 0), display(33, 0, -1000)];
const said = (number, displays, toPx) => screens.claim(screens.list(displays || TRIO, (displays || TRIO)[0].id, toPx), number);
const jpeg = (id) => Buffer.from('jpeg-' + id).toString('base64');
const ONE = { x: 0, y: 0, w: 1000, h: 1000 };

function desk(shade, done) {
  const data = Buffer.alloc(40 * 20 * 4, shade);
  if (done) for (let y = 14; y <= 16; y++) for (let x = 28; x <= 35; x++) data.fill(60 + (done * 37) % 180, (y * 40 + x) * 4, (y * 40 + x) * 4 + 3);
  return { width: 40, height: 20, data };
}

function boot(t, options = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'airpilot-live-'));
  const userData = path.join(tmp, 'userData');
  const backend = path.join(tmp, 'backend');
  fs.mkdirSync(userData);
  fs.mkdirSync(path.join(backend, 'desktop'), { recursive: true });
  fs.writeFileSync(path.join(backend, 'desktop', '__init__.py'), '');
  fs.writeFileSync(path.join(backend, 'desktop', 'live_actions.py'), options.executor || EXECUTOR_STUB);
  fs.writeFileSync(path.join(backend, 'desktop', 'live_shield.py'), SHIELD_STUB);
  if (options.shield !== undefined) fs.writeFileSync(path.join(backend, 'shield.json'), typeof options.shield === 'string' ? options.shield : JSON.stringify(options.shield));
  if (options.front !== null) fs.writeFileSync(path.join(backend, 'front.txt'), options.front || 'W1');
  if (options.stored) fs.writeFileSync(path.join(userData, 'live-config.json'), JSON.stringify(options.stored));

  const r = {
    tmp: tmp, userData: userData, windows: [], handlers: new Map(), registered: [], shortcuts: new Map(), taken: new Set(options.taken || []),
    pointer: { x: 5, y: 5 }, captures: 0, quits: 0, asks: [], sessions: [], replies: (options.replies || []).slice(), ps: [], foreign: [],
    displays: options.displays || SOLO, screenEvents: {}, overlaySeen: [], shieldSeen: [],
    power: {}, // lo que Live le pidió escuchar a Electron sobre el equipo: bloqueo y suspensión
    session: { request: null, check: null }, // lo que Live responde cuando una página pide o consulta un permiso web
    loads: [], // cada página que se mandó cargar, con las guardas que había puestas en ese momento
    refused: null // el error con el que Live se negó a abrir, si se negó
  };
  // `brokenGuard` es un Electron que no deja poner una guarda: { guard: 'opener' | 'navigation', window: 'panel' | 'overlay' }
  // o { guard: 'permissions' }.
  const broken = (guard, window) => {
    const b = options.brokenGuard;
    if (b && b.guard === guard && (b.window === undefined || b.window === window)) throw new Error('Electron no admite esta guarda');
  };
  r.session.setPermissionRequestHandler = (handler) => { broken('permissions'); r.session.request = handler; };
  r.session.setPermissionCheckHandler = (handler) => { broken('permissions'); r.session.check = handler; };
  const sealed = (win) => Boolean(win.guards.opener) && Object.keys(win.guards.navigation).length === 2;

  class FakeWindow {
    constructor(config) {
      this.config = config;
      this.sent = [];
      this.listeners = {};
      this.destroyed = false;
      this.visible = false;
      this.protected = null; // lo último que se le pidió a Windows para esta ventana: fuera de las capturas o no
      this.handle = 65538 + r.windows.length * 2; // un identificador inventado por ventana
      this.guards = { opener: null, navigation: {} }; // lo que Live le pidió a Electron para que la ventana no salga de su página
      this.guardsAtLoad = null; // las guardas que ya tenía cuando se le mandó cargar su página
      const role = String(config.webPreferences.preload).endsWith('overlay_preload.js') ? 'overlay' : 'panel';
      this.webContents = {
        send: (channel, data) => this.sent.push({ channel: channel, data: data }),
        once: () => {},
        mainFrame: { of: this }, // el marco principal de su página: un objeto por ventana, como en Electron
        session: r.session,
        setWindowOpenHandler: (handler) => { broken('opener', role); this.guards.opener = handler; },
        on: (name, listener) => { broken('navigation', role); this.guards.navigation[name] = listener; }
      };
      r.windows.push(this);
    }
    loadFile(file) {
      this.file = file;
      this.guardsAtLoad = { opener: Boolean(this.guards.opener), navigation: Object.keys(this.guards.navigation).sort() };
      r.loads.push({ page: path.basename(file), sealed: r.windows.map(sealed), permissions: Boolean(r.session.request && r.session.check) });
    }
    on(name, listener) { this.listeners[name] = listener; }
    // Como en Electron, la ventana avisa de que está lista para mostrarse poco después de crearla.
    once(name, listener) { this.listeners[name] = listener; if (name === 'ready-to-show') setImmediate(() => { if (!this.destroyed) listener(); }); }
    isDestroyed() { return this.destroyed; }
    isVisible() { return this.visible; }
    hide() { this.visible = false; }
    showInactive() { this.visible = true; }
    setContentProtection(on) { if (options.noProtection) throw new Error('sin protección'); this.protected = on; }
    getNativeWindowHandle() {
      if (options.noHandle) return Buffer.alloc(0);
      const buffer = Buffer.alloc(8);
      buffer.writeBigUInt64LE(BigInt(this.handle));
      return buffer;
    }
    setIgnoreMouseEvents() {}
    setAlwaysOnTop() {}
    setBounds(bounds) { if (!options.stuckOverlay) this.bounds = Object.assign({}, bounds); }
    getBounds() { return this.bounds || { x: this.config.x, y: this.config.y, width: this.config.width, height: this.config.height }; }
    // Como en Electron, destruir una ventana avisa de que se cerró.
    destroy() { if (this.destroyed) return; this.destroyed = true; if (this.listeners.closed) this.listeners.closed(); }
  }

  r.electron = {
    BrowserWindow: FakeWindow,
    ipcMain: { handle: (channel, handler) => { r.registered.push(channel); r.handlers.set(channel, handler); } },
    screen: {
      getAllDisplays: () => { if (options.noDisplays) throw new Error('sin pantallas'); return r.displays; },
      getPrimaryDisplay: () => r.displays[0],
      getCursorScreenPoint: () => ({ x: r.pointer.x, y: r.pointer.y }),
      on: (name, listener) => { r.screenEvents[name] = listener; }
    },
    desktopCapturer: {
      getSources: async () => {
        r.captures += 1;
        // Como en Electron, la captura no recibe ninguna señal de cancelación; `onSources` deja a la prueba retener una.
        if (options.onSources) await options.onSources(r);
        r.overlaySeen.push(r.overlay ? r.overlay.visible : null);
        r.shieldSeen.push(r.overlay ? r.overlay.protected : null);
        // Lo que «se ve» en cada pantalla ficticia: 40 × 20 puntos de un gris liso, o lo que diga la prueba en cada captura.
        // Como un escritorio que reacciona, un bloque lejos de los puntos de las pruebas cambia con cada acción que
        // recibió el ejecutor; con `still` se queda quieto.
        const seen = options.bitmap ? options.bitmap(r.captures) : desk(options.shade ? options.shade(r.captures) : 40, options.still ? 0 : r.acts().length);
        return r.displays.map((d) => ({
          display_id: options.unlabeled ? '' : String(d.id),
          thumbnail: Object.assign({ isEmpty: () => false, toJPEG: () => Buffer.from('jpeg-' + d.id) },
            options.noBitmap ? {} : { getSize: () => ({ width: seen.width, height: seen.height }), toBitmap: () => seen.data })
        }));
      }
    },
    app: { getPath: () => userData, quit: () => { r.quits += 1; } },
    globalShortcut: {
      register: (key, press) => { if (r.taken.has(key) || r.shortcuts.has(key)) return false; r.shortcuts.set(key, press); return true; },
      unregister: (key) => { r.shortcuts.delete(key); }
    }
  };
  if (options.toPx) r.electron.screen.dipToScreenRect = (_window, rect) => options.toPx(rect);
  // El aviso de Electron de que el equipo se bloqueó o se suspendió; `noPower` es un Electron que no lo ofrece.
  if (!options.noPower) {
    r.electron.powerMonitor = { on: (name, listener) => { if (options.brokenPower) throw new Error('sin avisos del equipo'); r.power[name] = listener; } };
  }
  r.subs = {
    environment: () => ({ SystemRoot: path.join(tmp, 'Windows'), NO_COLOR: '1' }),
    sessionStatus: async (provider) => {
      r.sessions.push(provider);
      return options.session === undefined ? { plan: 'max' } : options.session;
    },
    ask: async (request) => {
      r.asks.push(request);
      if (!r.replies.length) throw new Error('sin respuesta preparada');
      return r.replies.shift();
    }
  };
  // Solo el ejecutor de prueba se lanza de verdad; cualquier otro programa (PowerShell incluido) es un doble.
  r.childProcess = {
    spawn: (command, args, spawnOptions) => {
      if (command === PYTHON && spawnOptions && spawnOptions.cwd === backend) return realChildProcess.spawn(command, args, spawnOptions);
      const child = new EventEmitter();
      child.stdout = new EventEmitter();
      child.stderr = new EventEmitter();
      child.kill = () => { child.killed = true; child.emit('close', null); };
      const entry = {
        command: command, args: args, child: child, env: spawnOptions.env,
        finish: (stdout, stderr) => {
          if (stdout) child.stdout.emit('data', Buffer.from(stdout));
          if (stderr) child.stderr.emit('data', Buffer.from(stderr));
          child.emit('close', 0);
        }
      };
      if (command === path.join(tmp, 'Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')) r.ps.push(entry); else r.foreign.push(entry);
      if (options.voice) setImmediate(() => options.voice(entry));
      return child;
    }
  };

  current = r;
  delete require.cache[mainPath];
  r.live = require(mainPath);
  try {
    r.live.open({ backendDir: () => backend, pythonExe: () => PYTHON, backendEnv: () => process.env });
  } catch (error) {
    if (!options.brokenGuard) throw error;
    r.refused = error;
  }
  r.panel = r.windows.find((w) => String(w.config.webPreferences.preload).endsWith('live_preload.js'));
  r.overlay = r.windows.find((w) => String(w.config.webPreferences.preload).endsWith('overlay_preload.js'));
  // El aviso que Electron entrega con cada orden: quién la envía y desde qué marco de su página.
  r.from = (win, frame) => ({ sender: win.webContents, senderFrame: frame === undefined ? win.webContents.mainFrame : frame });
  // Las órdenes llegan como las manda la ventana de Live; `invokeAs` las manda en nombre de quien diga la prueba.
  r.invoke = (channel, ...args) => r.handlers.get(channel)(r.from(r.panel), ...args);
  r.invokeAs = (event, channel, ...args) => r.handlers.get(channel)(event, ...args);
  r.events = (type) => r.panel.sent.filter((m) => m.channel === 'live:event' && (!type || m.data.type === type)).map((m) => m.data);
  r.texts = (type) => r.events(type).map((e) => e.text);
  r.lastEvent = () => { const all = r.events(); return all.length ? all[all.length - 1].type : ''; };
  r.overlaySent = (channel) => r.overlay.sent.filter((m) => m.channel === channel).map((m) => m.data);
  r.stored = () => JSON.parse(fs.readFileSync(path.join(userData, 'live-config.json'), 'utf8'));
  // Todo lo que recibió el ejecutor, en orden; `acts` son solo las acciones: qué hacer y en qué pantalla.
  r.sent = () => {
    const file = path.join(backend, 'acts.log');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((text) => JSON.parse(text)) : [];
  };
  r.shields = () => {
    const file = path.join(backend, 'shield.log');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((text) => JSON.parse(text)) : [];
  };
  r.acts = () => r.sent().filter((data) => data.actions).map((data) => ({ actions: data.actions, screen: data.screen }));
  r.until = async (what, check) => {
    const limit = Date.now() + 8000;
    while (!check()) {
      if (Date.now() > limit) throw new Error('No ocurrió a tiempo: ' + what + '. Eventos: ' + JSON.stringify(r.events().map((e) => e.type + ':' + (e.text || ''))));
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };
  r.finished = () => r.until('terminar la instrucción', () => ['done', 'stopped'].includes(r.lastEvent()));
  r.asked = () => r.until('la pregunta de permiso', () => r.events('confirm').some((e) => e.request));
  r.question = () => r.events('confirm').filter((e) => e.request).pop().request;
  t.after(() => {
    try { r.live.close(); } catch { /* ya cerrado */ }
    current = null;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  return r;
}

test('abre la ventana y la capa sin reservar ninguna tecla', async (t) => {
  const r = boot(t);
  assert.ok(r.panel && r.overlay);
  assert.equal(r.overlay.config.focusable, false);
  assert.equal(r.shortcuts.size, 0);
  for (const channel of ['live:getConfig', 'live:setConfig', 'live:start', 'live:stop', 'live:clear', 'live:confirm', 'live:usage', 'live:voice', 'live:voiceCheck', 'live:screens']) {
    assert.ok(r.handlers.has(channel), channel);
  }
  assert.deepEqual(await r.invoke('live:usage'), { hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } });
});

test('la ventana y la capa quedan selladas antes de cargar su página', async (t) => {
  const r = boot(t);
  for (const [name, win] of [['ventana', r.panel], ['capa', r.overlay]]) {
    assert.deepEqual(win.guardsAtLoad, { opener: true, navigation: ['will-frame-navigate', 'will-navigate'] }, name);
    assert.deepEqual(win.guards.opener({ url: 'https://example.test/' }), { action: 'deny' }, name);
    for (const event of ['will-navigate', 'will-frame-navigate']) {
      let prevented = 0;
      win.guards.navigation[event]({ url: 'https://example.test/', preventDefault: () => { prevented += 1; } });
      assert.equal(prevented, 1, name + ' · ' + event);
    }
  }
});

test('el corrector ortográfico queda apagado en la ventana y en la capa', async (t) => {
  const r = boot(t);
  assert.equal(r.panel.config.webPreferences.spellcheck, false);
  assert.equal(r.overlay.config.webPreferences.spellcheck, false);
});

test('Live niega a sus páginas cualquier permiso web', async (t) => {
  const r = boot(t);
  assert.equal(typeof r.session.request, 'function');
  assert.equal(typeof r.session.check, 'function');
  for (const permission of ['media', 'display-capture', 'clipboard-read', 'openExternal']) {
    const answers = [];
    r.session.request(r.panel.webContents, permission, (granted) => answers.push(granted), {});
    assert.deepEqual(answers, [false], permission);
    assert.equal(r.session.check(r.panel.webContents, permission, 'file://', {}), false, permission);
  }
});

// Lo que cada orden recibiría de la ventana de Live. Una orden nueva tiene que sumar aquí su caso.
const ORDERS = {
  'live:getConfig': [], 'live:setConfig': [{ mode: 'guide', limits: { perDay: 9 } }], 'live:start': ['haz clic'], 'live:stop': [],
  'live:clear': [], 'live:confirm': [{ id: 1, allow: true }], 'live:usage': [], 'live:voice': [], 'live:voiceCheck': [], 'live:screens': []
};

test('ninguna orden de Live se atiende si no la envía la ventana de Live', async (t) => {
  const r = boot(t, { replies: [reply('Hecho', [{ t: 'click', x: 500, y: 500 }])] });
  const channels = [...r.handlers.keys()].filter((channel) => channel.startsWith('live:'));
  assert.deepEqual(channels.slice().sort(), Object.keys(ORDERS).sort());
  const strangers = {
    'la capa': r.from(r.overlay),
    'un marco dentro de la ventana': r.from(r.panel, { of: r.panel, inner: true }),
    'la ventana con el marco ya descartado': r.from(r.panel, null),
    'un remitente desconocido': {}
  };
  const told = r.panel.sent.length;
  for (const [who, event] of Object.entries(strangers)) {
    for (const channel of channels) {
      assert.equal(await r.invokeAs(event, channel, ...ORDERS[channel]), null, channel + ' · ' + who);
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(r.asks.length, 0, 'se consultó al modelo');
  assert.equal(r.captures, 0, 'se capturó la pantalla');
  assert.deepEqual(r.sent(), [], 'el ejecutor recibió algo');
  assert.equal(r.ps.length + r.foreign.length, 0, 'se lanzó un programa');
  assert.equal(fs.existsSync(path.join(r.userData, 'live-config.json')), false, 'se guardó un ajuste');
  assert.equal(r.panel.sent.length, told, 'la ventana recibió un aviso');
  assert.equal(r.shortcuts.size, 0, 'se reservó una tecla');
});

test('ninguna de las dos páginas se carga hasta que la ventana y la capa tienen todas sus guardas', async (t) => {
  const r = boot(t);
  assert.equal(r.refused, null);
  assert.deepEqual(r.loads, [
    { page: 'live.html', sealed: [true, true], permissions: true },
    { page: 'overlay.html', sealed: [true, true], permissions: true }
  ]);
  assert.equal(r.live.isOpen(), true);
});

// Un Electron que no deja poner una de las guardas. Live abre con todas o no abre.
const BROKEN_GUARDS = {
  'negar las ventanas nuevas en la ventana de Live': { guard: 'opener', window: 'panel' },
  'impedir la navegación en la ventana de Live': { guard: 'navigation', window: 'panel' },
  'negar los permisos web': { guard: 'permissions' },
  'negar las ventanas nuevas en la capa': { guard: 'opener', window: 'overlay' },
  'impedir la navegación en la capa': { guard: 'navigation', window: 'overlay' }
};

for (const [what, brokenGuard] of Object.entries(BROKEN_GUARDS)) {
  test('si Electron no deja ' + what + ', Live no abre: no carga ninguna página, no deja ninguna ventana y no atiende órdenes', async (t) => {
    const r = boot(t, { brokenGuard: brokenGuard, replies: [reply('Hecho', [{ t: 'click', x: 500, y: 500 }])] });
    assert.equal(r.refused && r.refused.message, 'Electron no admite esta guarda', 'quien pidió abrir no recibió el error de la guarda');
    assert.deepEqual(r.loads, [], 'se cargó una página');
    assert.ok(r.windows.length >= 1);
    assert.deepEqual(r.windows.map((w) => w.destroyed), r.windows.map(() => true), 'quedó una ventana');
    assert.equal(r.live.isOpen(), false);
    // Ni siquiera la ventana que iba a ser la de Live consigue que se atienda una orden.
    for (const channel of Object.keys(ORDERS)) {
      assert.equal(await r.invokeAs(r.from(r.panel), channel, ...ORDERS[channel]), null, channel);
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.equal(r.asks.length, 0, 'se consultó al modelo');
    assert.equal(r.captures, 0, 'se capturó la pantalla');
    assert.deepEqual(r.sent(), [], 'el ejecutor recibió algo');
    assert.equal(r.ps.length + r.foreign.length, 0, 'se lanzó un programa');
    assert.equal(fs.existsSync(path.join(r.userData, 'live-config.json')), false, 'se guardó un ajuste');
    assert.equal(r.shortcuts.size, 0, 'se reservó una tecla');
    assert.equal(r.quits, 0, 'cerrar la aplicación le toca a quien pidió abrir Live');
  });
}

test('la pregunta de permiso solo la contesta la ventana de Live', async (t) => {
  const r = boot(t, { replies: [reply('Borro', [{ t: 'key', keys: 'delete' }])] });
  await r.invoke('live:start', 'borra eso');
  await r.asked();
  const id = r.question().id;
  assert.equal(await r.invokeAs(r.from(r.overlay), 'live:confirm', { id: id, allow: true }), null);
  assert.equal(await r.invokeAs({}, 'live:confirm', { id: id, allow: true }), null);
  await new Promise((resolve) => setTimeout(resolve, 60));
  assert.equal(r.shortcuts.has('F8'), true, 'la pregunta sigue abierta');
  assert.deepEqual(r.acts(), [], 'la acción sigue esperando el permiso');
  assert.deepEqual(await r.invoke('live:confirm', { id: id, allow: false }), { ok: true });
  await r.finished();
  assert.deepEqual(r.acts(), []);
});

test('una tecla del sistema espera tu F8 antes de llegar al ejecutor', async (t) => {
  const r = boot(t, { replies: [reply('Abro Ejecutar', [{ t: 'key', keys: 'win+r' }])] });
  assert.deepEqual(await r.invoke('live:start', 'abre ejecutar'), { ok: true });
  await r.asked();
  const question = r.question();
  assert.equal(question.title, 'Tecla Win+R');
  assert.equal(question.kind, 'action');
  assert.equal(question.key, true);
  assert.deepEqual(r.overlaySent('overlay:prompt').pop(), question);
  assert.deepEqual([...r.shortcuts.keys()].sort(), ['Escape', 'F8']);
  assert.deepEqual(r.acts(), []);
  r.shortcuts.get('F8')();
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.acts(), [{ actions: [{ t: 'key', keys: 'win+r' }], screen: ONE }]);
  assert.deepEqual(r.texts('action'), ['Tecla Win+R']);
  assert.equal(r.shortcuts.size, 0);
  assert.equal(r.overlaySent('overlay:prompt').pop(), null);
  assert.equal(r.events('confirm').pop().request, null);
  assert.deepEqual((await r.invoke('live:usage')).hour, { used: 1, limit: 40 });
  assert.equal(JSON.parse(fs.readFileSync(path.join(r.userData, 'live-usage.json'), 'utf8')).stamps.length, 1);
});

test('Esc detiene mientras espera el permiso y no llega nada al ejecutor', async (t) => {
  const r = boot(t, { replies: [reply('Cierro', [{ t: 'key', keys: 'alt+f4' }])] });
  await r.invoke('live:start', 'cierra la ventana');
  await r.asked();
  r.shortcuts.get('Escape')();
  await r.finished();
  assert.equal(r.lastEvent(), 'stopped');
  assert.deepEqual(r.acts(), []);
  assert.equal(r.shortcuts.size, 0);
});

test('la ventana puede negar el permiso, y una respuesta vieja no cuenta', async (t) => {
  const r = boot(t, { replies: [reply('Borro', [{ t: 'key', keys: 'delete' }])] });
  await r.invoke('live:start', 'borra eso');
  await r.asked();
  const id = r.question().id;
  assert.deepEqual(await r.invoke('live:confirm', { id: id + 7, allow: true }), { ok: false });
  assert.deepEqual(await r.invoke('live:confirm', 'sí'), { ok: false });
  assert.equal(r.shortcuts.has('F8'), true);
  assert.deepEqual(await r.invoke('live:confirm', { id: id, allow: false }), { ok: true });
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.match(r.texts('notice').join(' '), /No lo hice/);
  assert.deepEqual(r.acts(), []);
});

test('las acciones corrientes pasan de una en una, con la marca de destino antes del clic', async (t) => {
  const r = boot(t, { stored: { paceMs: 150 }, replies: [reply('Escribo', [{ t: 'click', x: 100, y: 200 }, { t: 'type', text: 'hola' }])] });
  await r.invoke('live:start', 'escribe hola');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.acts(), [
    { actions: [{ t: 'click', x: 100, y: 200, button: 'left', count: 1 }], screen: ONE },
    { actions: [{ t: 'type', text: 'hola' }], screen: ONE }
  ]);
  const targets = r.overlaySent('overlay:shapes').filter((list) => list.some((shape) => shape.shape === 'target'));
  assert.equal(targets.length, 1);
  assert.deepEqual([targets[0][0].x, targets[0][0].y], [100, 200]);
  assert.equal(r.events('confirm').length, 0);
  assert.equal(r.events('frame').length, 1);
});

test('en Solo guía nada llega al ejecutor y no hace falta la tecla Esc', async (t) => {
  const r = boot(t, {
    taken: ['Escape'], stored: { mode: 'guide' },
    replies: [reply('Pulsa aquí', [{ t: 'annotate', shape: 'box', x: 10, y: 10, x2: 50, y2: 50 }, { t: 'click', x: 30, y: 30 }])]
  });
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.acts(), []);
  assert.match(r.asks[0].prompt, /MODO SOLO GUÍA/);
  assert.match(r.texts('notice').join(' '), /Solo guía/);
  assert.equal(r.overlaySent('overlay:shapes').pop()[0].shape, 'box');
});

test('si no puede reservar Esc, no consulta ni actúa', async (t) => {
  const r = boot(t, { taken: ['Escape'], replies: [reply('Clic', [{ t: 'click', x: 1, y: 1 }])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.match(r.texts('error').join(' '), /Esc/);
  assert.equal(r.asks.length, 0);
  assert.equal(r.captures, 0);
  assert.deepEqual(r.acts(), []);
});

test('guarda los ajustes corregidos y los vuelve a leer', async (t) => {
  const r = boot(t, { stored: { provider: 'codex', mode: 'libre', limits: { perHour: 3 } } });
  assert.deepEqual(await r.invoke('live:getConfig'), {
    provider: 'codex', model: 'claude-opus-5-5', effort: 'max', mode: 'act', paceMs: 400, voiceLanguage: 'es', limits: { perHour: 3, perDay: 200 }, screen: null, shield: true,
    watch: { everySec: 20, asks: 30, minutes: 20 }
  });
  const saved = await r.invoke('live:setConfig', { mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perDay: 9 }, watch: { everySec: '10', asks: 0, minutes: '' }, admin: true });
  assert.deepEqual(saved, {
    provider: 'codex', model: 'claude-opus-5-5', effort: 'max', mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perHour: 3, perDay: 9 }, screen: null, shield: true,
    watch: { everySec: 10, asks: 1, minutes: 20 }
  });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(r.userData, 'live-config.json'), 'utf8')), saved);
  assert.deepEqual((await r.invoke('live:usage')).day, { used: 0, limit: 9 });
});

test('el tope por hora corta antes de capturar otra vez', async (t) => {
  const r = boot(t, { stored: { limits: { perHour: 1 } }, replies: [reply('Listo', []), reply('Otra', [])] });
  await r.invoke('live:start', 'primera');
  await r.finished();
  assert.equal(r.captures, 1);
  await r.invoke('live:start', 'segunda');
  await r.until('el aviso del tope', () => r.texts('error').length > 0);
  await r.until('terminar la segunda', () => r.events().filter((e) => e.type === 'done').length === 2);
  assert.match(r.texts('error')[0], /tope de 1 consulta por hora/);
  assert.equal(r.captures, 1);
  assert.equal(r.asks.length, 1);
});

test('limpiar marcas vacía la capa', async (t) => {
  const r = boot(t);
  assert.deepEqual(await r.invoke('live:clear'), { ok: true });
  assert.deepEqual(r.overlaySent('overlay:shapes').pop(), []);
});

/** Lo que el dictado entendió, sin el turno ni el destino con que viaja: solo le sirven al proceso principal. */
function spoken(result, to = 'claude\nclaude-opus-5-5') {
  const { turn, from, ...rest } = result;
  assert.equal(Number.isInteger(turn), true, 'la frase de un dictado trae su turno');
  assert.equal(from, to, 'y a quién iba al empezar a dictar');
  return rest;
}

test('el dictado pide español y explica el micrófono silenciado', async (t) => {
  const r = boot(t, { voice: (ps) => ps.finish(JSON.stringify({ ok: false, code: 'muted', device: 'Mic de prueba' }) + '\r\n') });
  const result = await r.invoke('live:voice');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'muted');
  assert.match(result.error, /Mic de prueba.*silenciado/);
  assert.equal(r.ps.length, 1);
  assert.ok(path.isAbsolute(r.ps[0].command));
  assert.deepEqual(Object.keys(r.ps[0].env).sort(), ['NO_COLOR', 'SystemRoot']);
  assert.deepEqual(r.ps[0].args.slice(0, 5), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File']);
  assert.ok(r.ps[0].args[5].endsWith('listen.ps1') && fs.existsSync(r.ps[0].args[5]));
  assert.deepEqual(r.ps[0].args.slice(6), ['-Language', 'es']);
  assert.match(r.texts('status').join(' '), /habla en español/);
});

test('el dictado entrega la frase en el idioma elegido y avisa si conviene revisarla', async (t) => {
  const r = boot(t, { stored: { voiceLanguage: 'en' }, voice: (ps) => ps.finish(JSON.stringify({ ok: true, text: 'open notepad', confidence: 0.41, language: 'en-US' }) + '\n') });
  assert.deepEqual(spoken(await r.invoke('live:voice')), { ok: true, text: 'open notepad', language: 'en-US', review: true });
  assert.deepEqual(r.ps[0].args.slice(6), ['-Language', 'en']);
});

test('no abre dos dictados a la vez', async (t) => {
  const r = boot(t);
  const first = r.invoke('live:voice');
  await r.until('el primer dictado', () => r.ps.length === 1);
  const second = await r.invoke('live:voice');
  assert.equal(second.ok, false);
  assert.equal(second.code, 'busy');
  assert.equal(r.ps.length, 1);
  assert.ok(path.isAbsolute(r.ps[0].command));
  assert.deepEqual(Object.keys(r.ps[0].env).sort(), ['NO_COLOR', 'SystemRoot']);
  r.ps[0].finish(JSON.stringify({ ok: false, code: 'no_speech', language: 'es-ES' }) + '\n');
  assert.equal((await first).code, 'no_speech');
  const third = r.invoke('live:voice');
  await r.until('el tercer dictado', () => r.ps.length === 2);
  r.ps[1].finish('');
  assert.equal((await third).code, 'error');
});

test('si PowerShell no arranca, lo dice', async (t) => {
  const r = boot(t, { voice: (ps) => ps.child.emit('error', new Error('spawn powershell.exe ENOENT')) });
  const result = await r.invoke('live:voice');
  assert.equal(result.ok, false);
  assert.match(result.error, /No se pudo iniciar el dictado/);
});

test('Detener durante un dictado suelta el micrófono y la frase que llegue después no se entrega', async (t) => {
  const r = boot(t);
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === 1);
  assert.deepEqual(await r.invoke('live:stop'), { ok: true });
  // El reconocedor aún alcanza a contestar con una frase clara: ya no cuenta.
  r.ps[0].finish(JSON.stringify({ ok: true, text: 'PRUEBA', confidence: 0.99, language: 'es-ES' }) + '\n');
  assert.deepEqual(await heard, { ok: false, code: 'stopped', error: 'Detuviste el dictado.' });
  assert.equal(r.ps[0].child.killed, true);
  // Después se puede dictar otra vez, y ese dictado sí entrega su frase.
  const again = r.invoke('live:voice');
  await r.until('el segundo dictado', () => r.ps.length === 2);
  r.ps[1].finish(JSON.stringify({ ok: true, text: 'abre el bloc de notas', confidence: 0.93, language: 'es-ES' }) + '\n');
  assert.deepEqual(spoken(await again), { ok: true, text: 'abre el bloc de notas', language: 'es-ES', review: false });
  // Un dictado que ya terminó no queda apuntado: detener después no toca su programa.
  await r.invoke('live:stop');
  assert.notEqual(r.ps[1].child.killed, true);
});

test('la tecla Esc que detiene a AirPilot también corta el dictado que estuviera escuchando', async (t) => {
  const r = boot(t, { replies: [reply('Abro Ejecutar', [{ t: 'key', keys: 'win+r' }])] });
  assert.deepEqual(await r.invoke('live:start', 'abre ejecutar'), { ok: true });
  await r.asked(); // con la pregunta delante, Esc está reservada
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === 1);
  r.shortcuts.get('Escape')();
  assert.equal((await heard).code, 'stopped');
  assert.equal(r.ps[0].child.killed, true);
  await r.finished();
  assert.equal(r.lastEvent(), 'stopped');
});

test('la orden de detener escrita corta también el dictado que estuviera escuchando; las demás órdenes locales no', async (t) => {
  const r = boot(t);
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === 1);
  assert.deepEqual(await r.invoke('live:start', 'detente'), { ok: true, handled: true, order: 'stop' });
  // El reconocedor aún alcanza a contestar con una frase clara: ya no cuenta.
  r.ps[0].finish(JSON.stringify({ ok: true, text: 'PRUEBA', confidence: 0.99, language: 'es-ES' }) + '\n');
  assert.deepEqual(await heard, { ok: false, code: 'stopped', error: 'Detuviste el dictado.' });
  assert.equal(r.ps[0].child.killed, true);
  // Borrar las marcas o pasar a «solo guía» no detienen nada: el dictado sigue escuchando y entrega su frase.
  const again = r.invoke('live:voice');
  await r.until('el segundo dictado', () => r.ps.length === 2);
  for (const said of ['borra las marcas', 'solo guía']) assert.equal((await r.invoke('live:start', said)).handled, true, said);
  assert.notEqual(r.ps[1].child.killed, true);
  r.ps[1].finish(JSON.stringify({ ok: true, text: 'abre el bloc de notas', confidence: 0.93, language: 'es-ES' }) + '\n');
  assert.deepEqual(spoken(await again), { ok: true, text: 'abre el bloc de notas', language: 'es-ES', review: false });
});

test('con una instrucción en marcha, la orden de detener corta el dictado sin esperar a que lo anterior suelte el equipo', async (t) => {
  const r = boot(t, { replies: [reply('Abro Ejecutar', [{ t: 'key', keys: 'win+r' }])] });
  assert.deepEqual(await r.invoke('live:start', 'abre ejecutar'), { ok: true });
  await r.asked();
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === 1);
  const order = r.invoke('live:start', 'detente');
  assert.equal(r.ps[0].child.killed, true); // al reconocer la orden, antes de que tenga respuesta
  assert.equal((await heard).code, 'stopped');
  assert.equal((await order).order, 'stop'); // la orden contesta cuando la instrucción ya soltó el equipo
  assert.equal(r.events('stopped').length, 1);
  assert.equal(r.acts().length, 0);
});

// --- El turno de un dictado. Su frase viaja a la ventana y vuelve como instrucción: entre lo uno y lo otro se pudo detener. ---
const PHRASE = JSON.stringify({ ok: true, text: 'PRUEBA', confidence: 0.99, language: 'es-ES' }) + '\n';
const WAITS_F8 = () => reply('Abro Ejecutar', [{ t: 'key', keys: 'win+r' }]); // una instrucción que se queda esperando el permiso
const UNSENT = { ok: false, code: 'stopped', error: 'Detuviste el dictado.' };
const cards = (r) => r.events('confirm').filter((e) => e.request).length;

/** Pide un dictado y deja que el reconocedor entregue una frase clara: lo que el proceso principal le envía a la ventana. */
async function dictated(r) {
  const index = r.ps.length;
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === index + 1);
  r.ps[index].finish(PHRASE);
  return heard;
}

test('la frase de un dictado sale con el turno en que se pidió y, si nadie detuvo después, arranca con él', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Listo')] });
  await r.invoke('live:stop'); // una parada anterior al dictado no cuenta para él
  const phrase = await dictated(r);
  assert.deepEqual(spoken(phrase), { ok: true, text: 'PRUEBA', language: 'es-ES', review: false });
  assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), { ok: true });
  await r.finished();
  assert.equal(r.asks.length, 1);
});

test('una frase ya reconocida no arranca si después llegó la orden de detener, aunque otra orden se le adelante en el bucle', async (t) => {
  // Con una instrucción en marcha, la orden de detener espera a que esta suelte el equipo, y lo que llegue entretanto
  // ocupa su sitio. La frase del dictado, que ya viajaba hacia la ventana, llega la última.
  const later = { 'pantalla 2': false, 'abre ejecutar otra vez': true }; // lo que llega detrás, y si deja algo en marcha
  for (const [text, running] of Object.entries(later)) {
    const r = boot(t, { displays: TRIO, stored: { screen: said(1) }, replies: [WAITS_F8(), WAITS_F8()] });
    assert.deepEqual(await r.invoke('live:start', 'abre ejecutar'), { ok: true }, text);
    await r.asked();
    const phrase = await dictated(r);
    const order = r.invoke('live:start', 'detente');
    const next = r.invoke('live:start', text);
    await order;
    await next;
    if (running) await r.until('la segunda pregunta', () => cards(r) === 2);
    assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), Object.assign({ running: running }, UNSENT), text);
    assert.equal(r.asks.length, running ? 2 : 1, text); // ninguna consulta por la frase
    assert.deepEqual(r.acts(), [], text);
    if (running) assert.equal(cards(r), 2, text); // y lo que estaba en marcha sigue como estaba
    await r.invoke('live:stop');
  }
});

test('cualquier parada posterior al dictado deja sin efecto su frase: ■, la tecla Esc y la orden de detener', async (t) => {
  const stops = {
    'el botón ■': (r) => r.invoke('live:stop'),
    'la tecla Esc': (r) => r.shortcuts.get('Escape')(),
    'la orden escrita': (r) => r.invoke('live:start', 'detente'),
    'la orden detrás de «pantalla 2»': (r) => r.invoke('live:start', 'pantalla 2, detente')
  };
  for (const [name, stop] of Object.entries(stops)) {
    const r = boot(t, { displays: TRIO, stored: { screen: said(1) }, replies: [WAITS_F8(), reply('Listo')] });
    await r.invoke('live:start', 'abre ejecutar');
    await r.asked(); // con la pregunta delante, Esc está reservada
    const phrase = await dictated(r);
    await stop(r);
    await r.until('que lo anterior se detenga', () => r.events('stopped').length === 1);
    assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), Object.assign({ running: false }, UNSENT), name);
    assert.equal(r.asks.length, 1, name);
    // La misma frase, escrita por la persona, sí arranca: lo que dejó de valer es el turno de aquel dictado.
    assert.deepEqual(await r.invoke('live:start', phrase.text), { ok: true }, name);
    await r.until('que termine la escrita', () => r.events('done').length === 1);
    assert.equal(r.asks.length, 2, name);
  }
});

test('la orden de detener deja sin efecto la frase aunque no hubiera nada en marcha que detener', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Listo')] });
  const phrase = await dictated(r);
  assert.equal((await r.invoke('live:start', 'detente')).order, 'stop');
  assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), Object.assign({ running: false }, UNSENT));
  assert.equal(r.asks.length, 0);
});

test('solo el turno en vigor arranca la frase: cualquier otro valor se queda sin arrancar', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Listo')] });
  const phrase = await dictated(r);
  for (const turn of [phrase.turn + 1, phrase.turn - 1, String(phrase.turn), true, {}, NaN]) {
    assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, turn), Object.assign({ running: false }, UNSENT), String(turn));
  }
  assert.equal(r.asks.length, 0);
  assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), { ok: true });
  await r.finished();
  assert.equal(r.asks.length, 1);
});

test('lo que escribe la persona no lleva turno y arranca aunque acabe de haber una parada', async (t) => {
  for (const none of [undefined, null]) { // un argumento que falta puede llegar de las dos formas
    const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Listo')] });
    await r.invoke('live:stop');
    assert.deepEqual(await r.invoke('live:start', 'PRUEBA', undefined, none), { ok: true }, String(none));
    await r.finished();
    assert.equal(r.asks.length, 1, String(none));
  }
});

test('lo que no detiene no deja sin efecto la frase: borrar las marcas, pasar a solo guía, otra pantalla u otra instrucción', async (t) => {
  for (const other of ['borra las marcas', 'solo guía', 'pantalla 2', 'abre el bloc de notas']) {
    const plain = other === 'abre el bloc de notas'; // una instrucción corriente: consulta al modelo como cualquiera
    const r = boot(t, { displays: TRIO, stored: { screen: said(1), mode: 'guide' }, replies: [reply('Listo'), reply('Listo')] });
    const phrase = await dictated(r);
    if (plain) {
      assert.deepEqual(await r.invoke('live:start', other), { ok: true }, other);
      await r.until('que termine la escrita', () => r.events('done').length === 1);
    } else {
      assert.equal((await r.invoke('live:start', other)).handled, true, other);
    }
    assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), { ok: true }, other);
    await r.until('que termine', () => r.events('done').length === (plain ? 2 : 1));
    assert.equal(r.asks.length, plain ? 2 : 1, other);
  }
});

test('un dictado pedido después de la parada tiene turno nuevo, y su frase arranca', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Listo')] });
  const first = await dictated(r);
  await r.invoke('live:stop');
  const second = await dictated(r);
  assert.deepEqual(await r.invoke('live:start', first.text, first.from, first.turn), Object.assign({ running: false }, UNSENT));
  assert.deepEqual(await r.invoke('live:start', second.text, second.from, second.turn), { ok: true });
  await r.finished();
  assert.equal(r.asks.length, 1);
});

test('cerrar la ventana de Live corta también el dictado que estuviera escuchando', async (t) => {
  const r = boot(t);
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === 1);
  r.panel.destroyed = true;
  r.panel.listeners.closed();
  assert.equal((await heard).code, 'stopped');
  assert.equal(r.ps[0].child.killed, true);
});

test('que el equipo se bloquee o se suspenda corta también el dictado que estuviera escuchando, y AirPilot lo dice', async (t) => {
  for (const signals of [['lock-screen'], ['suspend'], ['lock-screen', 'suspend']]) { // el último: un aviso detrás del otro
    const r = boot(t);
    const heard = r.invoke('live:voice');
    await r.until('el dictado', () => r.ps.length === 1);
    for (const signal of signals) r.power[signal]();
    assert.equal(r.ps[0].child.killed, true, signals.join());
    r.ps[0].finish(PHRASE); // el reconocedor aún alcanza a contestar con una frase clara: ya no cuenta
    assert.deepEqual(await heard, UNSENT, signals.join());
    assert.deepEqual(r.texts('notice'), ['El equipo se bloqueó o se suspendió, así que dejé de escuchar.'], signals.join());
    assert.equal(r.asks.length, 0, signals.join());
  }
});

test('que el equipo se bloquee o se suspenda no deja sin efecto la frase de un dictado que ya había terminado', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Listo')] });
  const phrase = await dictated(r);
  for (const signal of ['lock-screen', 'suspend']) r.power[signal]();
  assert.deepEqual(r.texts('notice'), []); // no había nada escuchando que cortar
  assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from, phrase.turn), { ok: true });
  await r.finished();
  assert.equal(r.asks.length, 1);
});

test('comprobar el micrófono no se corta al detener: no escucha nada', async (t) => {
  const r = boot(t);
  const check = r.invoke('live:voiceCheck');
  await r.until('la comprobación', () => r.ps.length === 1);
  await r.invoke('live:stop');
  assert.notEqual(r.ps[0].child.killed, true);
  r.ps[0].finish(JSON.stringify({ ok: true, check: true, found: true, device: 'Mic de prueba', muted: false, volume: 80, recognizers: ['es-ES'], language: 'es-ES' }) + '\n');
  assert.deepEqual(await check, { ok: true, warning: '' });
});

test('la comprobación del micrófono no dicta y devuelve el aviso', async (t) => {
  const check = { ok: true, check: true, found: true, device: 'Mic de prueba', muted: true, volume: 100, recognizers: ['en-US'], language: null, helper: null };
  const r = boot(t, { voice: (ps) => ps.finish(JSON.stringify(check) + '\n') });
  const result = await r.invoke('live:voiceCheck');
  assert.deepEqual(r.ps[0].args.slice(6), ['-Language', 'es', '-Check']);
  assert.equal(result.ok, true);
  assert.match(result.warning, /Mic de prueba.*silenciado/);
});

test('cerrar la ventana detiene, suelta las teclas y cierra la capa', async (t) => {
  const r = boot(t, { replies: [reply('Cierro', [{ t: 'key', keys: 'alt+f4' }])] });
  await r.invoke('live:start', 'cierra');
  await r.asked();
  r.panel.destroyed = true;
  r.panel.listeners.closed();
  await r.until('soltar las teclas', () => r.shortcuts.size === 0);
  assert.equal(r.overlay.destroyed, true);
  assert.equal(r.quits, 1);
  assert.deepEqual(r.acts(), []);
});

// ---- Varias pantallas ----

test('con una sola pantalla la ventana no ofrece elegir y la capa la cubre', async (t) => {
  const r = boot(t);
  assert.deepEqual(await r.invoke('live:screens'), { screens: [], selected: null });
  assert.deepEqual(r.overlay.getBounds(), { x: 0, y: 0, width: 1000, height: 1000 });
});

test('con varias pantallas captura la indicada y el ejecutor recibe sus límites', async (t) => {
  const r = boot(t, { displays: TRIO, stored: { screen: said(2) }, replies: [reply('Clic', [{ t: 'click', x: 100, y: 200 }])] });
  assert.deepEqual(r.overlay.getBounds(), { x: -1000, y: 0, width: 1000, height: 1000 });
  assert.deepEqual(await r.invoke('live:screens'), {
    screens: [{ number: 1, label: 'Pantalla 1' }, { number: 2, label: 'Pantalla 2' }, { number: 3, label: 'Pantalla 3 (principal)' }], selected: 2
  });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.equal(r.events('confirm').length, 0);
  assert.deepEqual(r.events('frame').map((e) => e.frame), [jpeg(22)]);
  assert.equal(r.asks[0].frame, jpeg(22));
  assert.match(r.asks[0].prompt, /pantalla 2 de 3/);
  assert.deepEqual(r.acts(), [{ actions: [{ t: 'click', x: -900, y: 200, button: 'left', count: 1 }], screen: { x: -1000, y: 0, w: 1000, h: 1000 } }]);
});

test('sin pantalla indicada pregunta antes de capturar; F8 elige la del puntero y la recuerda', async (t) => {
  const r = boot(t, { displays: TRIO, replies: [reply('Listo', [])] });
  r.pointer = { x: 500, y: -500 };
  await r.invoke('live:start', 'mira esto');
  await r.asked();
  assert.equal(r.question().kind, 'screen');
  assert.equal(r.captures, 0);
  assert.equal(r.asks.length, 0);
  r.shortcuts.get('F8')();
  await r.finished();
  assert.deepEqual(r.stored().screen, said(1));
  assert.deepEqual(r.events('frame').map((e) => e.frame), [jpeg(33)]);
  assert.deepEqual(r.overlay.getBounds(), { x: 0, y: -1000, width: 1000, height: 1000 });
  assert.equal(r.events('screens').pop().selected, 1);
  assert.match(r.texts('notice').join(' '), /pantalla 1 de 3/);
});

test('sin contestar cuál pantalla no captura, no consulta y no gasta', async (t) => {
  const r = boot(t, { displays: TRIO, replies: [reply('Listo', [])] });
  await r.invoke('live:start', 'mira esto');
  await r.asked();
  assert.deepEqual(await r.invoke('live:confirm', { id: r.question().id, allow: false }), { ok: true });
  await r.finished();
  assert.equal(r.captures, 0);
  assert.equal(r.asks.length, 0);
  assert.deepEqual((await r.invoke('live:usage')).hour, { used: 0, limit: 40 });
  assert.equal(fs.existsSync(path.join(r.userData, 'live-config.json')), false);
});

test('«pantalla 3» escrita la guarda, lleva la capa y avisa al selector, sin capturar', async (t) => {
  const r = boot(t, { displays: TRIO, stored: { screen: said(2) } });
  assert.deepEqual(await r.invoke('live:start', 'pantalla 3'), { ok: true, handled: true });
  assert.deepEqual(r.stored().screen, said(3));
  assert.deepEqual(r.overlay.getBounds(), { x: 0, y: 0, width: 1000, height: 1000 });
  assert.equal(r.events('screens').pop().selected, 3);
  assert.equal(r.captures, 0);
  assert.equal(r.shortcuts.size, 0);
});

test('si la captura no trae el identificador de la pantalla, no envía ninguna imagen', async (t) => {
  const r = boot(t, { displays: TRIO, unlabeled: true, stored: { screen: said(2) }, replies: [reply('Listo', [])] });
  await r.invoke('live:start', 'mira esto');
  await r.finished();
  assert.match(r.texts('error').join(' '), /identificar la captura de la pantalla 2/);
  assert.equal(r.events('frame').length, 0);
  assert.equal(r.asks.length, 0);
  assert.deepEqual((await r.invoke('live:usage')).hour, { used: 0, limit: 40 });
});

test('al cambiar las pantallas, la indicada deja de valer y se vuelve a preguntar', async (t) => {
  const r = boot(t, { displays: TRIO, stored: { screen: said(2) }, replies: [reply('Listo', [])] });
  for (const name of ['display-added', 'display-removed', 'display-metrics-changed']) assert.equal(typeof r.screenEvents[name], 'function', name);
  r.displays = [TRIO[0], TRIO[1]];
  r.screenEvents['display-removed']();
  const panel = r.events('screens').pop();
  assert.equal(panel.selected, null);
  assert.equal(panel.screens.length, 2);
  await r.invoke('live:start', 'mira esto');
  await r.asked();
  assert.equal(r.question().kind, 'screen');
  assert.match(r.question().reason, /cambiaron/);
  assert.equal(r.captures, 0);
  r.shortcuts.get('Escape')();
  await r.finished();
});

test('usa la conversión de Windows a píxeles cuando existe', async (t) => {
  // Escalas mixtas inventadas: la segunda pantalla mide 800 × 600 puntos y 1200 × 900 píxeles, pegada a la primera.
  const mixed = [display(1, 0, 0), { id: 2, scaleFactor: 1.5, bounds: { x: 1000, y: 0, width: 800, height: 600 } }];
  const toPx = (rect) => (rect.x === 1000 ? { x: 1000, y: 0, width: 1200, height: 900 } : rect);
  const r = boot(t, { displays: mixed, toPx: toPx, stored: { screen: said(2, mixed, toPx) }, replies: [reply('Clic', [{ t: 'click', x: 1000, y: 1000 }])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.deepEqual(r.acts(), [{ actions: [{ t: 'click', x: 2199, y: 899, button: 'left', count: 1 }], screen: { x: 1000, y: 0, w: 1200, h: 900 } }]);
  assert.deepEqual(r.overlay.getBounds(), { x: 1000, y: 0, width: 800, height: 600 });
});

test('si la capa no llega a la pantalla indicada, no captura ni actúa', async (t) => {
  const r = boot(t, { displays: TRIO, stuckOverlay: true, replies: [reply('Clic', [{ t: 'click', x: 1, y: 1 }])] });
  assert.deepEqual(await r.invoke('live:start', 'pantalla 2, haz clic'), { ok: true });
  await r.finished();
  assert.match(r.texts('error').join(' '), /capa.*pantalla 2/);
  assert.equal(r.captures, 0);
  assert.deepEqual(r.acts(), []);
});

test('si Electron no informa las pantallas, no captura ni actúa', async (t) => {
  const r = boot(t, { noDisplays: true, replies: [reply('Clic', [{ t: 'click', x: 1, y: 1 }])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.match(r.texts('error').join(' '), /no informó las pantallas/);
  assert.equal(r.captures, 0);
  assert.deepEqual(r.acts(), []);
});

test('antes de capturar pregunta al ejecutor por la ventana activa y se la devuelve con cada acción, con su propio proceso', async (t) => {
  const r = boot(t, { replies: [reply('Clic', [{ t: 'click', x: 100, y: 200 }])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.sent(), [
    { probe: true },
    { actions: [{ t: 'click', x: 100, y: 200, button: 'left', count: 1 }], screen: ONE, expect: 'W1', own: process.pid }
  ]);
});

test('si el ejecutor espera permiso por una ventana delicada, lo pide y solo entonces la envía como revisada', async (t) => {
  // Como el ejecutor real ante una consola: no toca nada hasta que la acción llega revisada.
  const careful = EXECUTOR_STUB.replace('print(json.dumps(answer))',
    'if not data.get("probe") and data.get("reviewed") is not True:\n    answer = {"ok": False, "code": "review", "count": 0, "place": "terminal", "error": "espera"}\nprint(json.dumps(answer))');
  const r = boot(t, { executor: careful, replies: [reply('Listo', [{ t: 'type', text: 'dir' }])] });
  await r.invoke('live:start', 'lista la carpeta');
  await r.asked();
  assert.match(r.question().reason, /consola/);
  const action = { actions: [{ t: 'type', text: 'dir' }], screen: ONE, expect: 'W1', own: process.pid };
  assert.deepEqual(r.sent(), [{ probe: true }, action]);
  r.shortcuts.get('F8')();
  await r.finished();
  assert.deepEqual(r.sent(), [{ probe: true }, action, Object.assign({ reviewed: true }, action)]);
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.texts('error'), []);
});

test('antes y después de un clic vuelve a capturar esa pantalla, con la capa escondida, y las miradas no salen del equipo', async (t) => {
  const r = boot(t, { replies: [reply('Clic', [{ t: 'click', x: 500, y: 500 }])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.captures, 3); // la captura para el modelo, la mirada de antes del clic y la de después
  assert.deepEqual(r.overlaySeen, [true, true, true]); // Windows confirmó que la capa no sale: no hace falta esconderla
  assert.equal(r.overlay.visible, true);
  assert.equal(r.acts().length, 1);
  assert.equal(r.asks.length, 1);
  assert.equal(r.asks[0].frame, jpeg(1));
  assert.deepEqual(r.events('frame').map((e) => e.frame), [jpeg(1)]);
  assert.deepEqual(r.texts('notice'), []);
});

test('si lo que se ve en el punto cambió entre la captura y la segunda mirada, el clic no llega al ejecutor', async (t) => {
  const r = boot(t, { shade: (n) => (n === 1 ? 40 : 220), replies: [reply('Clic', [{ t: 'click', x: 500, y: 500 }]), reply('Mejor no', [])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.deepEqual(r.acts(), []);
  assert.equal(r.captures, 3); // captura, segunda mirada y la captura nueva para decidir otra vez
  assert.match(r.texts('notice')[0], /cambió/);
  assert.match(r.asks[1].prompt, /Clic: NO hecha/);
});

test('la mirada conserva el ancho y el alto de la captura: el cambio se busca donde está el punto', async (t) => {
  // Una captura ficticia de 40 × 10. Entre la captura y la segunda mirada solo cambia la esquina de arriba a la derecha.
  const corner = (n) => {
    const data = Buffer.alloc(40 * 10 * 4, 40);
    if (n > 1) for (let y = 0; y <= 2; y++) for (let x = 37; x <= 39; x++) data.fill(220, (y * 40 + x) * 4, (y * 40 + x) * 4 + 3);
    return { width: 40, height: 10, data };
  };
  const there = boot(t, { bitmap: corner, replies: [reply('Clic', [{ t: 'click', x: 1000, y: 0 }]), reply('Mejor no', [])] });
  await there.invoke('live:start', 'haz clic');
  await there.finished();
  assert.deepEqual(there.acts(), []);
  const away = boot(t, { bitmap: corner, replies: [reply('Clic', [{ t: 'click', x: 0, y: 1000 }])] });
  await away.invoke('live:start', 'haz clic');
  await away.finished();
  assert.equal(away.acts().length, 1);
});

test('si la pantalla no cambia después de la última acción, la persona lo sabe y la acción no se repite', async (t) => {
  const r = boot(t, { still: true, replies: [reply('Escribo', [{ t: 'type', text: 'hola' }])] });
  await r.invoke('live:start', 'escribe hola');
  await r.finished();
  assert.equal(r.acts().length, 1);
  assert.equal(r.captures, 2); // la captura para el modelo y la mirada de después
  assert.equal(r.texts('notice').length, 1);
  assert.match(r.texts('notice')[0], /Escribir «hola»/);
  assert.match(r.texts('notice')[0], /no cambió/);
  assert.deepEqual(r.texts('error'), []);
});

test('si Electron no entrega los píxeles de la captura, lo dice y no da la zona por buena ni por cambiada', async (t) => {
  const r = boot(t, { noBitmap: true, replies: [reply('Clic', [{ t: 'click', x: 500, y: 500 }])] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.acts().length, 0);
  assert.equal(r.events('done').at(-1).outcome, 'review');
  assert.match(r.texts('notice')[0], /No pude volver a mirar/);
});

// --- Ventanas de AirPilot fuera de las capturas: se pide a Windows y se lee de vuelta antes de fiarse ---

const CLICK = () => reply('Clic', [{ t: 'click', x: 500, y: 500 }]);

test('pide a Windows que deje sus ventanas fuera de las capturas y, si lo confirma, ya no esconde la capa', async (t) => {
  const r = boot(t, { replies: [CLICK()] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.deepEqual(r.shields(), [{ windows: [String(r.overlay.handle), String(r.panel.handle)] }]);
  assert.equal(r.overlay.protected, true);
  assert.equal(r.panel.protected, true);
  assert.deepEqual(r.shieldSeen, [true, true, true]); // ya estaba pedido y confirmado antes de la primera captura
  assert.deepEqual(r.overlaySeen, [true, true, true]);
  assert.deepEqual(r.texts('notice'), []);
});

test('lo comprueba una vez por instrucción, no en cada captura', async (t) => {
  const r = boot(t, { replies: [CLICK(), CLICK()] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.shields().length, 1);
  await r.invoke('live:start', 'otra vez');
  await r.until('la segunda instrucción', () => r.events('done').length === 2);
  assert.equal(r.shields().length, 2);
  assert.equal(r.captures, 6);
});

test('si Windows no lo confirma para la capa, la esconde en cada captura como antes y lo dice una sola vez', async (t) => {
  const r = boot(t, { shield: { ok: true, excluded: [false, true] }, replies: [CLICK(), CLICK()] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.deepEqual(r.overlaySeen, [false, false, false]);
  assert.equal(r.overlay.visible, true);
  assert.equal(r.overlay.protected, false); // sin confirmación se retira la petición: en un Windows antiguo saldría en negro
  assert.equal(r.panel.protected, true);
  assert.equal(r.texts('notice').length, 1);
  assert.match(r.texts('notice')[0], /la capa/);
  await r.invoke('live:start', 'otra vez');
  await r.until('la segunda instrucción', () => r.events('done').length === 2);
  assert.equal(r.texts('notice').length, 1);
  assert.deepEqual(r.overlaySeen, [false, false, false, false, false, false]);
});

test('si no lo confirma para la ventana de Live, retira la petición solo de esa y avisa de que puede salir', async (t) => {
  const r = boot(t, { shield: { ok: true, excluded: [true, false] }, replies: [CLICK()] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.overlay.protected, true);
  assert.equal(r.panel.protected, false);
  assert.deepEqual(r.overlaySeen, [true, true, true]);
  assert.match(r.texts('notice')[0], /ventana de AirPilot Live/);
});

test('si el lector falla, responde otra cosa o Electron no coopera, ninguna ventana cuenta como excluida', async (t) => {
  const cases = [{ shield: { ok: false, error: 'no' } }, { shield: 'esto no es JSON' }, { shield: { ok: true, excluded: [true] } }, { noHandle: true }, { noProtection: true }];
  for (const options of cases) {
    const r = boot(t, Object.assign({ replies: [CLICK()] }, options));
    await r.invoke('live:start', 'haz clic');
    await r.finished();
    assert.deepEqual(r.overlaySeen, [false, false, false], JSON.stringify(options));
    assert.notEqual(r.overlay.protected, true, JSON.stringify(options));
    assert.notEqual(r.panel.protected, true, JSON.stringify(options));
    assert.equal(r.acts().length, 1, JSON.stringify(options)); // Live sigue trabajando, con la capa escondida al capturar
    assert.equal(r.texts('notice').length, 1, JSON.stringify(options));
    if (options.noHandle || options.noProtection) assert.deepEqual(r.shields(), [], JSON.stringify(options));
  }
});

test('con ese ajuste apagado no le pide nada a Windows y esconde la capa como antes, sin avisos', async (t) => {
  const r = boot(t, { stored: { shield: false }, replies: [CLICK()] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.deepEqual(r.shields(), []);
  assert.notEqual(r.overlay.protected, true);
  assert.notEqual(r.panel.protected, true);
  assert.deepEqual(r.overlaySeen, [false, false, false]);
  assert.deepEqual(r.texts('notice'), []);
});

test('si se apaga el ajuste después de haberlo usado, la siguiente instrucción retira la petición', async (t) => {
  const r = boot(t, { replies: [CLICK(), CLICK()] });
  await r.invoke('live:start', 'haz clic');
  await r.finished();
  assert.equal(r.overlay.protected, true);
  await r.invoke('live:setConfig', { shield: false });
  await r.invoke('live:start', 'otra vez');
  await r.until('la segunda instrucción', () => r.events('done').length === 2);
  assert.equal(r.overlay.protected, false);
  assert.equal(r.panel.protected, false);
  assert.deepEqual(r.overlaySeen.slice(3), [false, false, false]);
  assert.equal(r.shields().length, 1);
});

test('si el ejecutor no sabe cuál es la ventana activa, o falla, no captura ni consulta', async (t) => {
  const failing = ['import json, sys', 'sys.stdin.read()', 'print(json.dumps({"ok": False, "focus": "W1", "error": "no"}))', ''].join('\n');
  for (const options of [{ front: null }, { executor: failing }, { executor: 'print("{}")\n' }, { executor: 'raise SystemExit(3)\n' }]) {
    const r = boot(t, Object.assign({ replies: [reply('Clic', [{ t: 'click', x: 100, y: 200 }])] }, options));
    await r.invoke('live:start', 'haz clic');
    await r.finished();
    assert.equal(r.captures, 0);
    assert.equal(r.asks.length, 0);
    assert.match(r.texts('error')[0], /ventana activa/);
    r.live.close();
  }
});

test('en Solo guía no se le pregunta nada al ejecutor', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Mira', [{ t: 'annotate', shape: 'box', x: 10, y: 10, x2: 50, y2: 50 }])] });
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.deepEqual(r.sent(), []);
});

test('«solo guía» escrita guarda el modo y avisa a la ventana, sin capturar, consultar ni reservar teclas', async (t) => {
  const r = boot(t, { replies: [reply('Pulsa aquí', [{ t: 'click', x: 30, y: 30 }])] });
  assert.deepEqual(await r.invoke('live:start', 'Solo guía, por favor'), { ok: true, handled: true, order: 'guide' });
  assert.equal(r.stored().mode, 'guide');
  assert.deepEqual(r.events('mode'), [{ type: 'mode', mode: 'guide' }]);
  assert.equal(r.captures, 0);
  assert.equal(r.asks.length, 0);
  assert.equal(r.shortcuts.size, 0);
  assert.deepEqual(r.sent(), []);
  assert.match(r.texts('notice').pop(), /Solo guía.*No consulté al modelo/);
  await r.invoke('live:start', 'guarda el documento');
  await r.finished();
  assert.match(r.asks[0].prompt, /MODO SOLO GUÍA/);
  assert.deepEqual(r.acts(), []);
});

test('«detente» y «borra las marcas» escritas no capturan ni consultan, y borrar vacía la capa', async (t) => {
  const r = boot(t, {});
  assert.deepEqual(await r.invoke('live:start', 'detente'), { ok: true, handled: true, order: 'stop' });
  assert.deepEqual(await r.invoke('live:start', 'borra las marcas'), { ok: true, handled: true, order: 'clear' });
  assert.deepEqual(r.overlaySent('overlay:shapes').pop(), []);
  assert.equal(r.captures, 0);
  assert.equal(r.asks.length, 0);
  assert.deepEqual(r.sent(), []);
  assert.deepEqual(r.events().map((e) => e.type), ['notice', 'notice']);
});

test('cada instrucción deja en la ventana una traza con cuentas y tiempos, sin nada de lo que se escribió o se contestó', async (t) => {
  const r = boot(t, { replies: [reply('RESPUESTA-PRIVADA', [{ t: 'click', x: 30, y: 30 }])] });
  await r.invoke('live:start', 'INSTRUCCION-PRIVADA');
  await r.finished();
  const traces = r.events('trace');
  assert.equal(traces.length, 1);
  assert.equal(traces[0].asks.length, 1);
  assert.equal(traces[0].actions.sent, 1);
  assert.ok(Number.isInteger(traces[0].ms) && traces[0].ms >= 0);
  assert.match(traces[0].text, /^Traza: 1 consulta a /);
  const text = JSON.stringify(traces[0]);
  for (const mark of ['INSTRUCCION-PRIVADA', 'RESPUESTA-PRIVADA', 'jpeg-']) assert.ok(!text.includes(mark), mark);
  assert.deepEqual(r.events().slice(-2).map((e) => e.type), ['trace', 'done']);
});

// Paneles: notas del modelo en la capa. Sus reglas se prueban en live-panels.test.mjs y el bucle en live-loop.test.mjs.
const CRITERIO = { t: 'panel', id: 'criterio', title: 'CRITERIO', text: 'Primera noticia', x: 600, y: 100, w: 300 };

test('un panel del modelo llega a la capa sin pasar por el ejecutor, también en Solo guía', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Lo anoto', [CRITERIO])] });
  await r.invoke('live:start', 'pon un panel al lado del video');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.overlaySent('overlay:panels').pop(), {
    stacks: [{ x: 600, y: 100, w: 300, items: [{ id: 'criterio', title: 'CRITERIO', text: 'Primera noticia', kind: 'text' }] }],
    watch: null
  });
  assert.deepEqual(r.acts(), []);
});

test('si la capa ya no existe, un panel del modelo no se le envía y la instrucción termina igual', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Lo anoto', [CRITERIO])] });
  r.overlay.destroyed = true; // la capa se cerró por su cuenta: Electron no deja enviarle nada a una ventana destruida
  await r.invoke('live:start', 'pon un panel al lado del video');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.overlaySent('overlay:panels'), []);
});

test('borrar desde la ventana de Live quita también los paneles de la capa', async (t) => {
  const r = boot(t, { stored: { mode: 'guide' }, replies: [reply('Lo anoto', [CRITERIO])] });
  await r.invoke('live:start', 'pon un panel');
  await r.finished();
  assert.equal(r.overlaySent('overlay:panels').pop().stacks.length, 1);
  assert.deepEqual(await r.invoke('live:clear'), { ok: true });
  assert.deepEqual(r.overlaySent('overlay:panels').pop(), { stacks: [], watch: null });
  assert.deepEqual(r.overlaySent('overlay:shapes').pop(), []);
});

// Observación continua. El bucle que mira se prueba en live-loop.test.mjs con un reloj de mentira; aquí, la conexión real:
// la tarjeta con F8, la tecla Esc, lo que recibe la capa y el aviso de Electron de que el equipo se bloqueó.
const keep = (say, actions) => JSON.stringify({ say: say, actions: actions || [], done: true, watch: true });
const STARTED = /^Sigo mirando la pantalla: una captura cada 20 segundos, solo si cambia, hasta 30 consultas o 20 minutos\./;

/** Una instrucción cuyo modelo pide seguir mirando, parada en la tarjeta que pide permiso. */
async function offered(t, options) {
  const r = boot(t, Object.assign({ stored: { mode: 'guide' }, replies: [keep('Lo sigo', [CRITERIO])] }, options));
  assert.deepEqual(await r.invoke('live:start', 'comenta el video mientras avanza'), { ok: true });
  await r.asked();
  return r;
}

/** La misma, ya con el F8 de la persona: AirPilot quedó observando. */
async function observing(t, options) {
  const r = await offered(t, options);
  r.shortcuts.get('F8')();
  await r.until('el aviso de que está mirando', () => r.texts('notice').some((text) => STARTED.test(text)));
  return r;
}

test('seguir mirando espera tu permiso en una tarjeta, y si dices que no, no captura ni consulta más', async (t) => {
  const r = await offered(t);
  const question = r.question();
  assert.equal(question.kind, 'watch');
  assert.equal(question.title, '¿Sigo mirando la pantalla?');
  assert.equal(question.seconds, 30);
  assert.equal(question.key, true);
  assert.equal(question.reason, 'Para mantener al día lo que pediste, enviaría a Claude, por Claude Code, una captura de la pantalla cada 20 segundos, solo cuando cambie.');
  assert.match(question.detail, /llevas 1 de 40 en la última hora y 1 de 200 en las últimas 24 horas/);
  assert.match(question.detail, /Para parar: ■ en AirPilot Live o di «detente»\.$/);
  assert.deepEqual(r.overlaySent('overlay:prompt').pop(), question);
  const captures = r.captures;
  assert.deepEqual(await r.invoke('live:confirm', { id: question.id, allow: false }), { ok: true });
  await r.finished();
  assert.equal(r.events('done').pop().outcome, 'complete');
  assert.equal(r.captures, captures);
  assert.equal(r.asks.length, 1);
  assert.equal(r.shortcuts.size, 0);
  const view = r.overlaySent('overlay:panels').pop();
  assert.equal(view.watch, null);
  assert.equal(view.stacks.length, 1);
});

test('con tu F8 queda observando: suelta las teclas, la capa lo dice, y detener lo corta y limpia la pantalla', async (t) => {
  const r = await offered(t);
  assert.deepEqual([...r.shortcuts.keys()].sort(), ['Escape', 'F8']);
  r.shortcuts.get('F8')();
  await r.until('el aviso de que está mirando', () => r.texts('notice').some((text) => STARTED.test(text)));
  assert.equal(r.shortcuts.size, 0); // mientras solo mira, ni F8 ni Esc quedan reservadas: son de los demás programas
  assert.deepEqual(r.overlaySent('overlay:panels').pop().watch, { used: 0, asks: 30 });
  assert.equal(r.events('done').length + r.events('stopped').length, 0);
  const captures = r.captures;
  assert.deepEqual(await r.invoke('live:stop'), { ok: true });
  await r.finished();
  assert.equal(r.lastEvent(), 'stopped');
  assert.deepEqual(r.overlaySent('overlay:panels').pop(), { stacks: [], watch: null });
  assert.equal(r.captures, captures);
  assert.equal(r.asks.length, 1);
  assert.equal(r.shortcuts.size, 0);
});

test('una instrucción nueva mientras observa se suma: la capa conserva el panel, no hay otra tarjeta y sigue mirando', async (t) => {
  const recursos = { t: 'panel', id: 'recursos', title: 'Recursos', text: 'Fuentes de la noticia' };
  const r = await observing(t, { replies: [keep('Lo sigo', [CRITERIO]), reply('Añadido', [recursos])] });
  assert.deepEqual(await r.invoke('live:start', 'añade un panel con los recursos'), { ok: true });
  await r.until('volver a mirar con el mismo permiso', () => r.texts('notice').some((text) => /^Sigo mirando la pantalla con el mismo permiso/.test(text)));
  assert.equal(r.events('stopped').length, 0);
  assert.deepEqual(r.events('done').map((e) => e.outcome), ['joined']);
  assert.equal(r.events('confirm').filter((e) => e.request).length, 1); // una sola tarjeta: la del principio
  assert.equal(r.asks.length, 2);
  assert.match(r.asks[1].prompt, /1\. «comenta el video mientras avanza» \(ya atendida\)/);
  assert.ok(r.asks[1].prompt.includes('Instrucción de la persona: añade un panel con los recursos\n'));
  const view = r.overlaySent('overlay:panels').pop();
  assert.deepEqual(view.stacks.flatMap((stack) => stack.items.map((item) => item.id)).sort(), ['criterio', 'recursos']);
  assert.deepEqual(view.watch, { used: 0, asks: 30 });
  assert.equal(r.shortcuts.size, 0);
  assert.deepEqual(await r.invoke('live:stop'), { ok: true });
  await r.finished();
  assert.equal(r.lastEvent(), 'stopped');
  assert.deepEqual(r.overlaySent('overlay:panels').pop(), { stacks: [], watch: null });
});

for (const [signal, what] of [['lock-screen', 'se bloquea'], ['suspend', 'se suspende']]) {
  test('si el equipo ' + what + ' mientras observa, AirPilot deja de mirar y los paneles se quedan', async (t) => {
    const r = await observing(t);
    assert.equal(typeof r.power[signal], 'function', 'Live no escucha el aviso «' + signal + '» de Electron');
    r.power[signal]();
    await r.finished();
    assert.equal(r.lastEvent(), 'done');
    assert.equal(r.events('done').pop().outcome, 'ended');
    assert.ok(r.texts('notice').includes('El equipo se bloqueó o se suspendió, así que dejé de mirar. Los paneles quedan como estaban.'));
    const view = r.overlaySent('overlay:panels').pop();
    assert.equal(view.watch, null);
    assert.equal(view.stacks.length, 1);
    assert.equal(r.asks.length, 1);
    assert.equal(r.shortcuts.size, 0);
  });
}

test('que el equipo se bloquee no corta una instrucción que no está observando, ni hace nada sin instrucción', async (t) => {
  const r = boot(t, { replies: [reply('Abro Ejecutar', [{ t: 'key', keys: 'win+r' }])] });
  for (const signal of ['lock-screen', 'suspend']) r.power[signal]();
  assert.deepEqual(r.events(), []);
  await r.invoke('live:start', 'abre ejecutar');
  await r.asked();
  for (const signal of ['lock-screen', 'suspend']) r.power[signal]();
  await new Promise((resolve) => setTimeout(resolve, 40));
  assert.equal(r.events('done').length + r.events('stopped').length, 0);
  assert.ok(r.events('confirm').pop().request, 'la pregunta de permiso sigue en pantalla');
  r.shortcuts.get('F8')();
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.acts(), [{ actions: [{ t: 'key', keys: 'win+r' }], screen: ONE }]);
});

test('Live abre y observa aunque Electron no ofrezca el aviso de bloqueo o falle al pedirlo', async (t) => {
  for (const options of [{ noPower: true }, { brokenPower: true }]) {
    const r = await observing(t, options);
    assert.deepEqual(r.power, {});
    await r.invoke('live:stop');
    await r.finished();
    assert.equal(r.lastEvent(), 'stopped', JSON.stringify(options));
  }
});

// ---- Modelos locales ----
// Ni servidor ni modelo: lo que Live pida con `fetch` lo contesta la prueba y queda anotado. Nada sale del proceso.
const QWEN = 'qwen3-vl:4b-instruct';
const CARD = { capabilities: ['completion', 'vision'] };
const listed = (...names) => ({ models: names.map((name) => ({ name: name, size: 3 * 1024 * 1024 * 1024, digest: 'a'.repeat(64) })) });
const answered = (text) => ({ message: { role: 'assistant', content: text }, done: true, done_reason: 'stop' });

function fakeNet(t, routes) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const at = new URL(url);
    const call = { host: at.host, route: (init.method || 'GET') + ' ' + at.pathname, body: init.body ? JSON.parse(init.body) : null, init: init };
    calls.push(call);
    const route = routes[call.route];
    if (route === undefined) throw new TypeError('fetch failed');
    const out = typeof route === 'function' ? route(call.body) : route;
    return new Response(JSON.stringify(out), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  t.after(() => { globalThis.fetch = real; });
  return calls;
}

test('con un modelo local, la comprobación y la consulta se quedan en este equipo y no pasan por Claude ni ChatGPT', async (t) => {
  const net = fakeNet(t, {
    'GET /api/tags': listed(QWEN), 'POST /api/show': CARD,
    'POST /api/chat': answered(reply('Pulsa aquí', [{ t: 'annotate', shape: 'box', x: 100, y: 100, x2: 500, y2: 500 }, { t: 'click', x: 300, y: 300 }]))
  });
  // Esc está ocupada y el modo guardado dice «Actuar»: con un modelo local nada de eso importa, porque solo guía.
  const r = boot(t, { taken: ['Escape'], stored: { provider: 'ollama', model: QWEN, mode: 'act' } });
  assert.equal((await r.invoke('live:getConfig')).mode, 'guide');
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.equal(r.lastEvent(), 'done');
  assert.deepEqual(r.texts('error'), []);
  assert.deepEqual(net.map((call) => call.route), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat']); // la lista, otra vez, antes de la captura
  assert.ok(net.every((call) => call.host === '127.0.0.1:11434'));
  assert.ok(net.every((call) => call.init.redirect === 'manual'));
  const sent = net[3].body;
  assert.equal(sent.model, QWEN);
  assert.deepEqual(sent.messages[0].images, [jpeg(1)]);
  assert.match(sent.messages[0].content, /MODO SOLO GUÍA/);
  assert.deepEqual(r.sessions, []);
  assert.equal(r.asks.length, 0);
  assert.deepEqual(r.acts(), []);
  assert.equal(r.overlaySent('overlay:shapes').pop()[0].shape, 'box');
});

test('si el servidor local no responde, lo dice y no consulta a Claude ni a ChatGPT', async (t) => {
  const net = fakeNet(t, {});
  const r = boot(t, { stored: { provider: 'studio', model: 'qwen/qwen3-vl-4b' }, replies: [reply('No debería llegar', [])] });
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.match(r.texts('error').join(' '), /LM Studio no respondió en 127\.0\.0\.1:1234\..*No consulté a ningún otro proveedor\./);
  assert.deepEqual(net.map((call) => call.host + ' ' + call.route), ['127.0.0.1:1234 GET /v1/models']);
  assert.deepEqual(r.sessions, []);
  assert.equal(r.asks.length, 0);
  assert.equal(r.replies.length, 1);
  assert.equal(r.captures, 0);
  assert.deepEqual(r.acts(), []);
});

test('las consultas a un modelo local se cuentan aparte de las de la suscripción, y la ventana ve las del proveedor elegido', async (t) => {
  fakeNet(t, { 'GET /api/tags': listed(QWEN), 'POST /api/show': CARD, 'POST /api/chat': answered(reply('Listo', [])) });
  const r = boot(t, { stored: { provider: 'ollama', model: QWEN }, replies: [reply('Listo', [])] });
  assert.deepEqual(await r.invoke('live:usage'), { scope: 'local', hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } });
  await r.invoke('live:start', 'qué ves');
  await r.finished();
  assert.deepEqual(r.events('usage').pop(), { type: 'usage', scope: 'local', hour: { used: 1, limit: 40 }, day: { used: 1, limit: 200 } });
  assert.deepEqual(await r.invoke('live:usage'), { scope: 'local', hour: { used: 1, limit: 40 }, day: { used: 1, limit: 200 } });
  await r.invoke('live:setConfig', { provider: 'claude', model: 'claude-opus-5-5' });
  assert.deepEqual(await r.invoke('live:usage'), { hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } });
  const kept = JSON.parse(fs.readFileSync(path.join(r.userData, 'live-usage.json'), 'utf8'));
  assert.equal(kept.stamps.length, 0);
  assert.equal(kept.local.stamps.length, 1);
  await r.invoke('live:start', 'y ahora');
  await r.until('terminar la segunda', () => r.events('done').length === 2);
  assert.deepEqual(r.sessions, ['claude']);
  assert.equal(r.asks.length, 1);
  assert.deepEqual(await r.invoke('live:usage'), { hour: { used: 1, limit: 40 }, day: { used: 1, limit: 200 } });
});

test('si la consulta al modelo local falla después de comprobarlo, no se reenvía a Claude ni a ChatGPT', async (t) => {
  const net = fakeNet(t, { 'GET /api/tags': listed(QWEN), 'POST /api/show': CARD, 'POST /api/chat': () => { throw new TypeError('fetch failed'); } });
  // La suscripción de mentira tiene una respuesta lista: si el cableado saltara a ella, la entregaría.
  const r = boot(t, { stored: { provider: 'ollama', model: QWEN }, replies: [reply('No debería llegar', [])] });
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.match(r.texts('error').join(' '), /Ollama no respondió en 127\.0\.0\.1:11434\..*No consulté a ningún otro proveedor\./);
  assert.equal(net.filter((call) => call.route === 'POST /api/chat').length, 1); // una sola vez: tampoco reintenta
  assert.deepEqual(r.sessions, []);
  assert.equal(r.asks.length, 0);
  assert.equal(r.replies.length, 1);
  assert.deepEqual(r.acts(), []);
  assert.deepEqual(r.texts('say'), []);
});

test('si la persona detiene mientras el modelo local contesta, la consulta tampoco se reenvía a Claude ni a ChatGPT', async (t) => {
  let r = null;
  // El servidor de mentira no llega a contestar: la persona detiene, y la consulta en curso se corta como la cortaría fetch.
  const net = fakeNet(t, { 'GET /api/tags': listed(QWEN), 'POST /api/show': CARD,
    'POST /api/chat': () => { r.invoke('live:stop'); throw new TypeError('aborted'); } });
  // La suscripción de mentira tiene una respuesta lista: si el cableado saltara a ella, la entregaría.
  r = boot(t, { stored: { provider: 'ollama', model: QWEN }, replies: [reply('No debería llegar', [])] });
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.equal(r.lastEvent(), 'stopped');
  assert.equal(net.filter((call) => call.route === 'POST /api/chat').length, 1);
  assert.deepEqual(r.sessions, []);
  assert.equal(r.asks.length, 0);
  assert.equal(r.replies.length, 1);
  assert.deepEqual(r.texts('say'), []);
  assert.deepEqual(r.texts('error'), []);
});

// ---- Los modelos locales sobre las guardas de las ventanas ----
test('con un programa local elegido tampoco se atiende ninguna orden que no envíe la ventana de Live', async (t) => {
  // Los tres programas de mentira contestarían y la suscripción de mentira tiene una respuesta lista: nada de eso debe usarse.
  const net = fakeNet(t, {
    'GET /api/tags': listed(QWEN), 'POST /api/show': CARD, 'POST /api/chat': answered(reply('No debería llegar', [])),
    'GET /v1/models': { data: [{ id: QWEN }] },
    'POST /v1/chat/completions': (body) => ({ choices: [{ message: { role: 'assistant', content: body.max_tokens === 1400 ? reply('No debería llegar', []) : 'blue yellow' }, finish_reason: 'stop' }] })
  });
  for (const provider of ['ollama', 'studio', 'local']) {
    const r = boot(t, { stored: { provider: provider, model: QWEN }, replies: [reply('No debería llegar', [{ t: 'click', x: 500, y: 500 }])] });
    const kept = fs.readFileSync(path.join(r.userData, 'live-config.json'), 'utf8');
    const strangers = {
      'la capa': r.from(r.overlay),
      'un marco dentro de la ventana': r.from(r.panel, { of: r.panel, inner: true }),
      'la ventana con el marco ya descartado': r.from(r.panel, null),
      'un remitente desconocido': {}
    };
    const told = r.panel.sent.length;
    const drawn = r.overlay.sent.length;
    for (const [who, event] of Object.entries(strangers)) {
      for (const channel of Object.keys(ORDERS)) {
        assert.equal(await r.invokeAs(event, channel, ...ORDERS[channel]), null, provider + ' · ' + channel + ' · ' + who);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
    assert.deepEqual(net.map((call) => call.host + ' ' + call.route), [], provider + ': se consultó al programa local');
    assert.deepEqual(r.sessions, [], provider + ': se comprobó una suscripción');
    assert.equal(r.asks.length, 0, provider + ': se consultó al modelo');
    assert.equal(r.captures, 0, provider + ': se capturó la pantalla');
    assert.deepEqual(r.sent(), [], provider + ': el ejecutor recibió algo');
    assert.equal(r.ps.length + r.foreign.length, 0, provider + ': se lanzó un programa');
    assert.equal(fs.readFileSync(path.join(r.userData, 'live-config.json'), 'utf8'), kept, provider + ': se cambió un ajuste');
    assert.equal(r.panel.sent.length, told, provider + ': la ventana recibió un aviso');
    assert.equal(r.overlay.sent.length, drawn, provider + ': la capa recibió algo');
    assert.equal(r.shortcuts.size, 0, provider + ': se reservó una tecla');
    // A la ventana de Live sí se le contesta, y con el consumo marcado como local.
    assert.deepEqual(await r.invoke('live:usage'), { scope: 'local', hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } }, provider);
  }
});

test('cada orden de Live se registra una sola vez y ninguna queda fuera de la lista', (t) => {
  const r = boot(t);
  assert.deepEqual(r.registered.slice().sort(), Object.keys(ORDERS).sort());
});

// ---- Lo que encontró la revisión externa del 28 de diciembre de 2026, por el cableado ----
const LEFT = 'Cambiaste de proveedor o de modelo mientras tu instrucción esperaba turno, así que no la envié: ni lo que escribiste ni tu pantalla van a otro sin que lo pidas. Repite la instrucción para hacerla con el nuevo.';
const turn = () => new Promise((resolve) => setImmediate(resolve));
const closings = (r) => r.events().filter((e) => e.type === 'done' || e.type === 'stopped').map((e) => (e.type === 'done' ? e.outcome : 'stopped'));

test('lo escrito con un modelo local elegido no llega a una suscripción aunque el selector cambie mientras espera a que la anterior termine su captura', async (t) => {
  let release, reached;
  const gate = new Promise((resolve) => { release = resolve; });
  const capturing = new Promise((resolve) => { reached = resolve; });
  const net = fakeNet(t, { 'GET /api/tags': listed(QWEN), 'POST /api/show': CARD, 'POST /api/chat': answered(reply('Paso uno', [], false)) });
  // La suscripción de mentira tiene una respuesta lista: si el cableado llegara a ella, la entregaría.
  const r = boot(t, { stored: { provider: 'ollama', model: QWEN }, replies: [reply('No debería llegar', [])],
    onSources: async (rr) => { if (rr.captures === 2) { reached(); await gate; } } }); // la captura del segundo paso
  assert.deepEqual(await r.invoke('live:start', 'NOTA_LOCAL_1'), { ok: true });
  await capturing; // la primera ya consultó a Ollama y está capturando para su segundo paso
  const second = r.invoke('live:start', 'NOTA_LOCAL_2'); // un mensaje de la ventana: la instrucción
  for (let i = 0; i < 3; i++) await turn();
  const saved = await r.invoke('live:setConfig', { provider: 'claude', model: 'claude-opus-5-5', mode: 'guide' }); // otro, vueltas después: el selector
  assert.equal(saved.provider, 'claude');
  await turn();
  release(); // la captura termina
  assert.deepEqual(await second, { ok: false, error: LEFT });
  await r.until('cerrar las dos', () => closings(r).length === 2);
  assert.deepEqual(closings(r), ['stopped', 'review']);
  assert.deepEqual(r.sessions, []); // a la suscripción ni se le comprueba la sesión
  assert.equal(r.asks.length, 0);
  assert.equal(r.replies.length, 1);
  assert.equal(r.captures, 2); // para la que esperaba no se capturó
  assert.ok(net.every((call) => call.host === '127.0.0.1:11434'));
  assert.deepEqual(net.filter((call) => call.route === 'POST /api/chat').map((call) => /Instrucción de la persona: (.*)\n/.exec(call.body.messages[0].content)[1]), ['NOTA_LOCAL_1']);
  assert.equal(r.events('confirm').filter((e) => e.request).length, 0);
  assert.deepEqual(r.acts(), []);
});

test('si el modelo de Ollama deja de ser de este equipo entre dos pasos de una instrucción, el paso siguiente no le envía la captura', async (t) => {
  const now = { list: listed(QWEN), card: CARD };
  const net = fakeNet(t, {
    'GET /api/tags': () => now.list, 'POST /api/show': () => now.card,
    'POST /api/chat': () => {
      // Después del primer paso, el mismo nombre pasa a ser una entrada que Ollama sirve desde fuera.
      now.list = { models: [{ name: QWEN, size: 384, digest: 'b'.repeat(64), remote_host: 'https://ollama.com', remote_model: 'otro:120b' }] };
      now.card = { remote_host: 'https://ollama.com', remote_model: 'otro:120b' };
      return answered(reply('Paso uno', [], false));
    }
  });
  const r = boot(t, { stored: { provider: 'ollama', model: QWEN }, replies: [reply('No debería llegar', [])] });
  await r.invoke('live:start', 'dónde guardo');
  await r.finished();
  assert.deepEqual(net.map((call) => call.route), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat', 'GET /api/tags']);
  assert.match(r.texts('error').join(' '), /«qwen3-vl:4b-instruct» es un modelo que Ollama sirve desde la nube, no en este equipo\./);
  assert.deepEqual(r.texts('say'), ['Paso uno']);
  assert.equal(r.captures, 2); // la del segundo paso se hizo y no salió
  assert.deepEqual(r.sessions, []);
  assert.equal(r.asks.length, 0);
  assert.equal(r.replies.length, 1);
  assert.deepEqual(r.acts(), []);
});

// ---- Segunda revisión externa: una frase dictada va a quien estaba elegido cuando se empezó a dictar, o no va ----
const MOVED = 'El proveedor o el modelo elegido ya no es el que tenías a la vista para esta instrucción, así que no la envié, ni tu pantalla.';

test('la frase de un dictado tiene que cumplir las dos cosas: el turno en vigor y el proveedor de cuando se dictó', async (t) => {
  const net = fakeNet(t, {});
  const r = boot(t, { stored: { provider: 'ollama', model: QWEN }, replies: [reply('No debería llegar', [])] });
  const heard = r.invoke('live:voice');
  await r.until('el dictado', () => r.ps.length === 1);
  r.ps[0].finish(JSON.stringify({ ok: true, text: 'NOTA_DICTADA', confidence: 0.99, language: 'es-ES' }) + '\n');
  const phrase = await heard;
  await r.invoke('live:setConfig', { provider: 'claude', model: 'claude-opus-5-5' });
  const sent = () => r.invoke('live:start', phrase.text, phrase.from, phrase.turn);
  assert.equal((await sent()).code, 'moved'); // turno en vigor, otro proveedor
  await r.invoke('live:stop');
  assert.equal((await sent()).code, 'stopped'); // y con una parada, ni siquiera vuelve a la casilla
  await r.invoke('live:setConfig', { provider: 'ollama', model: QWEN });
  assert.equal((await sent()).code, 'stopped'); // volver al proveedor de antes no revive la frase
  await turn();
  assert.deepEqual([r.sessions.length, r.asks.length, r.captures, net.length], [0, 0, 0, 0]);
});

test('lo dictado con un programa local elegido no llega a una suscripción aunque el selector cambie antes de que la ventana lo envíe', async (t) => {
  for (const [provider, model] of [['ollama', QWEN], ['studio', 'm'], ['local', 'm']]) {
    for (const when of ['mientras escucha', 'con la frase ya entregada']) {
      const label = provider + ', ' + when;
      const net = fakeNet(t, {});
      const r = boot(t, { stored: { provider: provider, model: model }, replies: [reply('No debería llegar', [])] });
      const heard = r.invoke('live:voice');
      await r.until('el dictado', () => r.ps.length === 1);
      const flip = () => r.invoke('live:setConfig', { provider: 'claude', model: 'claude-opus-5-5' });
      if (when === 'mientras escucha') await flip();
      r.ps[0].finish(JSON.stringify({ ok: true, text: 'NOTA_DICTADA', confidence: 0.99, language: 'es-ES' }) + '\n');
      const phrase = await heard;
      assert.equal(phrase.from, provider + '\n' + model, label); // el de cuando empezó a escuchar
      if (when !== 'mientras escucha') await flip();
      assert.deepEqual(await r.invoke('live:start', phrase.text, phrase.from), { ok: false, code: 'moved', error: MOVED, running: false }, label);
      await turn();
      assert.deepEqual([r.sessions.length, r.asks.length, r.captures, net.length], [0, 0, 0, 0], label);
    }
  }
});
