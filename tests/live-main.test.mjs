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
const EXECUTOR_STUB = [
  'import json, os, sys',
  'raw = sys.stdin.read()',
  'with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), os.pardir, "acts.log"), "a", encoding="utf-8") as log:',
  '    log.write(raw + "\\n")',
  'print(json.dumps({"ok": True, "count": len(json.loads(raw)["actions"])}))',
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

function boot(t, options = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'airpilot-live-'));
  const userData = path.join(tmp, 'userData');
  const backend = path.join(tmp, 'backend');
  fs.mkdirSync(userData);
  fs.mkdirSync(path.join(backend, 'desktop'), { recursive: true });
  fs.writeFileSync(path.join(backend, 'desktop', '__init__.py'), '');
  fs.writeFileSync(path.join(backend, 'desktop', 'live_actions.py'), EXECUTOR_STUB);
  if (options.stored) fs.writeFileSync(path.join(userData, 'live-config.json'), JSON.stringify(options.stored));

  const r = {
    tmp: tmp, userData: userData, windows: [], handlers: new Map(), shortcuts: new Map(), taken: new Set(options.taken || []),
    pointer: { x: 5, y: 5 }, captures: 0, quits: 0, asks: [], replies: (options.replies || []).slice(), ps: [], foreign: []
  };

  class FakeWindow {
    constructor(config) {
      this.config = config;
      this.sent = [];
      this.listeners = {};
      this.destroyed = false;
      this.visible = false;
      this.webContents = { send: (channel, data) => this.sent.push({ channel: channel, data: data }), once: () => {} };
      r.windows.push(this);
    }
    loadFile(file) { this.file = file; }
    on(name, listener) { this.listeners[name] = listener; }
    once(name, listener) { this.listeners[name] = listener; }
    isDestroyed() { return this.destroyed; }
    isVisible() { return this.visible; }
    hide() { this.visible = false; }
    showInactive() { this.visible = true; }
    setIgnoreMouseEvents() {}
    setAlwaysOnTop() {}
    destroy() { this.destroyed = true; }
  }

  r.electron = {
    BrowserWindow: FakeWindow,
    ipcMain: { handle: (channel, handler) => r.handlers.set(channel, handler) },
    screen: {
      getPrimaryDisplay: () => ({ id: 1, scaleFactor: 1, bounds: { x: 0, y: 0, width: 1000, height: 1000 } }),
      getCursorScreenPoint: () => ({ x: r.pointer.x, y: r.pointer.y })
    },
    desktopCapturer: {
      getSources: async () => { r.captures += 1; return [{ display_id: '1', thumbnail: { isEmpty: () => false, toJPEG: () => Buffer.from('jpeg') } }]; }
    },
    app: { getPath: () => userData, quit: () => { r.quits += 1; } },
    globalShortcut: {
      register: (key, press) => { if (r.taken.has(key) || r.shortcuts.has(key)) return false; r.shortcuts.set(key, press); return true; },
      unregister: (key) => { r.shortcuts.delete(key); }
    }
  };
  r.subs = {
    sessionStatus: async () => (options.session === undefined ? { plan: 'max' } : options.session),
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
        command: command, args: args, child: child,
        finish: (stdout, stderr) => {
          if (stdout) child.stdout.emit('data', Buffer.from(stdout));
          if (stderr) child.stderr.emit('data', Buffer.from(stderr));
          child.emit('close', 0);
        }
      };
      if (command === 'powershell.exe') r.ps.push(entry); else r.foreign.push(entry);
      if (options.voice) setImmediate(() => options.voice(entry));
      return child;
    }
  };

  current = r;
  delete require.cache[mainPath];
  r.live = require(mainPath);
  r.live.open({ backendDir: () => backend, pythonExe: () => PYTHON, backendEnv: () => process.env });
  r.panel = r.windows.find((w) => String(w.config.webPreferences.preload).endsWith('live_preload.js'));
  r.overlay = r.windows.find((w) => String(w.config.webPreferences.preload).endsWith('overlay_preload.js'));
  r.invoke = (channel, ...args) => r.handlers.get(channel)({}, ...args);
  r.events = (type) => r.panel.sent.filter((m) => m.channel === 'live:event' && (!type || m.data.type === type)).map((m) => m.data);
  r.texts = (type) => r.events(type).map((e) => e.text);
  r.lastEvent = () => { const all = r.events(); return all.length ? all[all.length - 1].type : ''; };
  r.overlaySent = (channel) => r.overlay.sent.filter((m) => m.channel === channel).map((m) => m.data);
  r.acts = () => {
    const file = path.join(backend, 'acts.log');
    return fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim().split('\n').map((text) => JSON.parse(text)) : [];
  };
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
  for (const channel of ['live:getConfig', 'live:setConfig', 'live:start', 'live:stop', 'live:clear', 'live:confirm', 'live:usage', 'live:voice', 'live:voiceCheck']) {
    assert.ok(r.handlers.has(channel), channel);
  }
  assert.deepEqual(await r.invoke('live:usage'), { hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } });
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
  assert.deepEqual(r.acts(), [{ actions: [{ t: 'key', keys: 'win+r' }] }]);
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
    { actions: [{ t: 'click', x: 100, y: 200, button: 'left', count: 1 }] },
    { actions: [{ t: 'type', text: 'hola' }] }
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
    provider: 'codex', model: 'claude-opus-5-5', effort: 'max', mode: 'act', paceMs: 400, voiceLanguage: 'es', limits: { perHour: 3, perDay: 200 }
  });
  const saved = await r.invoke('live:setConfig', { mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perDay: 9 }, admin: true });
  assert.deepEqual(saved, {
    provider: 'codex', model: 'claude-opus-5-5', effort: 'max', mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perHour: 3, perDay: 9 }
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
  assert.match(r.texts('error')[0], /tope de 1 consultas por hora/);
  assert.equal(r.captures, 1);
  assert.equal(r.asks.length, 1);
});

test('limpiar marcas vacía la capa', async (t) => {
  const r = boot(t);
  assert.deepEqual(await r.invoke('live:clear'), { ok: true });
  assert.deepEqual(r.overlaySent('overlay:shapes').pop(), []);
});

test('el dictado pide español y explica el micrófono silenciado', async (t) => {
  const r = boot(t, { voice: (ps) => ps.finish(JSON.stringify({ ok: false, code: 'muted', device: 'Mic de prueba' }) + '\r\n') });
  const result = await r.invoke('live:voice');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'muted');
  assert.match(result.error, /Mic de prueba.*silenciado/);
  assert.equal(r.ps.length, 1);
  assert.deepEqual(r.ps[0].args.slice(0, 5), ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File']);
  assert.ok(r.ps[0].args[5].endsWith('listen.ps1') && fs.existsSync(r.ps[0].args[5]));
  assert.deepEqual(r.ps[0].args.slice(6), ['-Language', 'es']);
  assert.match(r.texts('status').join(' '), /habla en español/);
});

test('el dictado entrega la frase en el idioma elegido y avisa si conviene revisarla', async (t) => {
  const r = boot(t, { stored: { voiceLanguage: 'en' }, voice: (ps) => ps.finish(JSON.stringify({ ok: true, text: 'open notepad', confidence: 0.41, language: 'en-US' }) + '\n') });
  assert.deepEqual(await r.invoke('live:voice'), { ok: true, text: 'open notepad', language: 'en-US', review: true });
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
