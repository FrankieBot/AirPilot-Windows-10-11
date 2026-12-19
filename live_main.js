'use strict';
/** AirPilot Live: visión continua, acciones de ratón/teclado, anotaciones, voz y parada instantánea. */
const { BrowserWindow, ipcMain, screen, desktopCapturer, app } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const subs = require('./lib/subscriptions');

let ctx = null;
let liveWin = null;
let overlayWin = null;
let running = false;
let controller = null;
let loopPromise = null;
let shapes = [];
let config = { provider: 'claude', model: 'claude-opus-5-5', effort: 'max' };
const MAX_STEPS = 8;
const SYSTEM = [
  'Eres AirPilot Live, un agente de escritorio para Windows. Recibes una captura de la pantalla y una instrucción de la persona.',
  'Responde SIEMPRE solo con JSON válido, sin markdown, con esta forma: {"say":"frase corta","actions":[...],"done":false}',
  'Coordenadas normalizadas 0..1000 sobre la captura (x de izquierda a derecha, y de arriba a abajo).',
  'Acciones permitidas:',
  '{"t":"move","x":N,"y":N}',
  '{"t":"click","x":N,"y":N,"button":"left|right","count":1|2}',
  '{"t":"type","text":"..."}',
  '{"t":"key","keys":"ctrl+s"}',
  '{"t":"scroll","dy":N}  (positivo arriba, 120 = una muesca)',
  '{"t":"wait","ms":N}',
  '{"t":"annotate","shape":"box|circle|arrow|line|text","x":N,"y":N,"x2":N,"y2":N,"text":"..."}',
  '{"t":"annotations_clear"}',
  'Reglas: actúa en pasos cortos; si necesitas ver el resultado de una acción, devuelve la acción con done=false y espera la siguiente captura (se te enviará otra). Cuando termines pon done=true.',
  'No ejecutes acciones destructivas (borrar, cerrar, comprar, enviar) ni atajos que cierren apps. Si falta información, pregunta en say y pon done=true. Dices lo que ves y lo que haces en "say", en el idioma de la persona.'
].join('\n');

function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function configPath() { return path.join(app.getPath('userData'), 'live-config.json'); }
function loadConfig() {
  try {
    const raw = JSON.parse(fs.readFileSync(configPath(), 'utf8'));
    if (raw && typeof raw === 'object') {
      if (raw.provider === 'codex' || raw.provider === 'claude') config.provider = raw.provider;
      if (typeof raw.model === 'string') config.model = raw.model;
      if (typeof raw.effort === 'string') config.effort = raw.effort;
    }
  } catch { /* valores por defecto */ }
  return config;
}
function saveConfig(patch) {
  if (patch && typeof patch === 'object') {
    if (patch.provider === 'codex' || patch.provider === 'claude') config.provider = patch.provider;
    if (typeof patch.model === 'string') config.model = patch.model.trim();
    if (typeof patch.effort === 'string') config.effort = patch.effort;
  }
  try { fs.writeFileSync(configPath(), JSON.stringify(config, null, 2), 'utf8'); } catch { /* sin config */ }
  return config;
}

function isOpen() { return Boolean(liveWin && !liveWin.isDestroyed()); }

function send(data) {
  if (liveWin && !liveWin.isDestroyed()) liveWin.webContents.send('live:event', data);
}

function displayMetrics() {
  const d = screen.getPrimaryDisplay();
  const scale = d.scaleFactor || 1;
  return {
    x: Math.round(d.bounds.x * scale),
    y: Math.round(d.bounds.y * scale),
    w: Math.round(d.bounds.width * scale),
    h: Math.round(d.bounds.height * scale),
    dip: d.bounds
  };
}

function createOverlay() {
  const d = screen.getPrimaryDisplay();
  overlayWin = new BrowserWindow({
    x: d.bounds.x,
    y: d.bounds.y,
    width: d.bounds.width,
    height: d.bounds.height,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'overlay_preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  overlayWin.setIgnoreMouseEvents(true);
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.loadFile(path.join(__dirname, 'overlay.html'));
  overlayWin.once('ready-to-show', () => { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.showInactive(); });
  overlayWin.on('closed', () => { overlayWin = null; });
}

function pushShapes() {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:shapes', shapes);
}

async function capture() {
  if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) overlayWin.hide();
  await delay(80);
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1280, height: 720 } });
    const primaryId = String(screen.getPrimaryDisplay().id);
    const src = sources.find((s) => String(s.display_id) === primaryId) || sources[0];
    if (!src || !src.thumbnail || src.thumbnail.isEmpty()) throw new Error('No se pudo capturar la pantalla.');
    return src.thumbnail.toJPEG(68).toString('base64');
  } finally {
    if (overlayWin && !overlayWin.isDestroyed()) overlayWin.showInactive();
  }
}

function clampInt(v, min, max) {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
}

function normShape(a) {
  const shape = ['box', 'circle', 'arrow', 'line', 'text'].includes(a.shape) ? a.shape : 'box';
  const x = clampInt(a.x, 0, 1000), y = clampInt(a.y, 0, 1000);
  const x2 = clampInt(a.x2 === undefined ? a.x : a.x2, 0, 1000);
  const y2 = clampInt(a.y2 === undefined ? a.y : a.y2, 0, 1000);
  return {
    shape: shape,
    x: x === null ? 0 : x,
    y: y === null ? 0 : y,
    x2: x2 === null ? 0 : x2,
    y2: y2 === null ? 0 : y2,
    text: typeof a.text === 'string' ? a.text.slice(0, 120) : ''
  };
}

function actionsToPixels(actions, m) {
  const out = [];
  for (const a of actions) {
    if (!a || typeof a !== 'object') continue;
    const t = String(a.t || '');
    if (t === 'move' || t === 'click') {
      const x = clampInt(a.x, 0, 1000), y = clampInt(a.y, 0, 1000);
      if (x === null || y === null) continue;
      const px = Math.round(m.x + (x / 1000) * m.w), py = Math.round(m.y + (y / 1000) * m.h);
      if (t === 'move') out.push({ t: 'move', x: px, y: py });
      else out.push({ t: 'click', x: px, y: py, button: a.button === 'right' ? 'right' : 'left', count: a.count === 2 ? 2 : 1 });
    } else if (t === 'type') {
      if (typeof a.text === 'string' && a.text) out.push({ t: 'type', text: a.text.slice(0, 500) });
    } else if (t === 'key') {
      if (typeof a.keys === 'string' && /^[a-zA-Z0-9 +-]{1,40}$/.test(a.keys.trim())) out.push({ t: 'key', keys: a.keys.trim() });
    } else if (t === 'scroll') {
      const dy = clampInt(a.dy, -30, 30);
      if (dy !== null && dy !== 0) out.push({ t: 'scroll', dy: dy });
    } else if (t === 'wait') {
      const ms = clampInt(a.ms, 0, 3000);
      if (ms !== null && ms > 0) out.push({ t: 'wait', ms: ms });
    }
  }
  return out;
}

function runPython(moduleName, input) {
  return new Promise((resolve) => {
    let child;
    try {
      const dir = ctx.backendDir();
      child = spawn(ctx.pythonExe(dir), ['-B', '-m', moduleName], {
        cwd: dir, env: ctx.backendEnv(dir), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
      });
    } catch (err) { resolve({ ok: false, error: err.message }); return; }
    let out = '', err = '';
    const timer = setTimeout(() => { try { child.kill(); } catch { /* fin */ } resolve({ ok: false, error: 'Tiempo agotado.' }); }, 20000);
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { err += d.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: e.message }); });
    child.on('close', () => {
      clearTimeout(timer);
      const line = out.trim().split('\n').pop() || '';
      try { resolve(JSON.parse(line)); } catch { resolve({ ok: false, error: err.trim().slice(0, 200) || 'Sin respuesta del ejecutor.' }); }
    });
    try { child.stdin.end(String(input)); } catch { /* cerrado */ }
  });
}

function parseModelJson(text) {
  let t = String(text || '').trim();
  if (t.startsWith('```')) t = t.replace(/^```[a-zA-Z]*/, '').replace(/```$/, '').trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('sin json');
  return JSON.parse(t.slice(start, end + 1));
}

async function startLoop(instruction) {
  const text = String(instruction || '').trim();
  if (!text) return { ok: false, error: 'Escribe o dicta una instrucción.' };
  if (controller) {
    try { controller.abort(); } catch { /* nada */ }
    try { await Promise.race([loopPromise, delay(1500)]); } catch { /* fin */ }
  }
  shapes = [];
  pushShapes();
  running = true;
  controller = new AbortController();
  loopPromise = runLoop(text, controller);
  return { ok: true };
}

async function runLoop(instruction, ctrl) {
  const signal = ctrl.signal;
  const cfg = loadConfig();
  const providerName = cfg.provider === 'codex' ? 'Codex' : 'Claude Code';
  const history = [];
  try {
    send({ type: 'status', text: 'Revisando sesión de ' + providerName + '…' });
    const status = await subs.sessionStatus(cfg.provider);
    if (signal.aborted) return;
    if (!status) { send({ type: 'error', text: 'No se confirmó la sesión de ' + providerName + '.' }); return; }
    for (let step = 1; step <= MAX_STEPS; step++) {
      if (signal.aborted) return;
      const m = displayMetrics();
      send({ type: 'status', text: 'Capturando pantalla (paso ' + step + '/' + MAX_STEPS + ')…' });
      const frame = await capture();
      if (signal.aborted) return;
      send({ type: 'frame', frame: frame });
      send({ type: 'status', text: providerName + ' pensando…' });
      const hist = history.length ? history.map((h) => 'Paso ' + h.step + ': dijo=' + JSON.stringify(h.say || '') + ' acciones=' + JSON.stringify(h.actions || []) + ' resultado=' + (h.result || '')).join('\n') : '(inicio)';
      const prompt = SYSTEM + '\n\nInstrucción de la persona: ' + instruction + '\nPaso ' + step + '. Historial:\n' + hist + '\n\nDevuelve el JSON del siguiente paso.';
      const raw = await subs.ask({ provider: cfg.provider, model: cfg.model || '', effort: cfg.effort || 'max', prompt: prompt, frame: frame, skipCheck: true, plan: status.plan || '', signal: signal, timeoutMs: 120000 });
      if (signal.aborted) return;
      if (raw === null) return;
      let parsed;
      try { parsed = parseModelJson(raw); } catch { parsed = { say: String(raw).slice(0, 500), actions: [], done: true }; }
      const say = typeof parsed.say === 'string' ? parsed.say : '';
      const actions = Array.isArray(parsed.actions) ? parsed.actions.slice(0, 12) : [];
      if (say) send({ type: 'say', text: say });
      for (const a of actions) {
        if (a && a.t === 'annotate') { shapes.push(normShape(a)); pushShapes(); }
        else if (a && a.t === 'annotations_clear') { shapes = []; pushShapes(); }
      }
      const py = actionsToPixels(actions, m);
      let result = '';
      if (py.length) {
        send({ type: 'actions', actions: py });
        const run = await runPython('desktop.live_actions', JSON.stringify({ actions: py }));
        result = run && run.ok ? 'ok(' + run.count + ')' : 'error: ' + String((run && run.error) || 'desconocido');
        if (!run || !run.ok) send({ type: 'error', text: 'Acción: ' + result });
      }
      history.push({ step: step, say: say, actions: py, result: result });
      if (parsed.done === true) break;
      await delay(150);
    }
    send({ type: 'status', text: 'Listo.' });
  } catch (err) {
    if (!signal.aborted) send({ type: 'error', text: err && err.message ? err.message : String(err) });
  } finally {
    if (controller === ctrl) running = false;
    send({ type: signal.aborted ? 'stopped' : 'done' });
  }
}

function stopLoop() {
  if (controller) {
    try { controller.abort(); } catch { /* nada */ }
  }
}

let ipcReady = false;
function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;
  ipcMain.handle('live:getConfig', () => loadConfig());
  ipcMain.handle('live:setConfig', (_e, patch) => saveConfig(patch));
  ipcMain.handle('live:start', (_e, instruction) => startLoop(instruction));
  ipcMain.handle('live:stop', () => { stopLoop(); return { ok: true }; });
  ipcMain.handle('live:clear', () => { shapes = []; pushShapes(); return { ok: true }; });
  ipcMain.handle('live:voice', () => {
    const candidates = [];
    if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, 'listen.ps1'));
    candidates.push(path.join(__dirname, 'scripts', 'listen.ps1'));
    const file = candidates.find((f) => fs.existsSync(f));
    if (!file) return { ok: false, error: 'Falta el dictado (listen.ps1).' };
    return new Promise((resolve) => {
      const child = spawn(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true, env: subs.environment(), stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = '';
      const timer = setTimeout(() => { try { child.kill(); } catch { /* fin */ } resolve({ ok: false, error: 'Tiempo agotado escuchando.' }); }, 15000);
      child.stdout.on('data', (d) => { out += d.toString('utf8'); });
      child.stderr.on('data', (d) => { err += d.toString('utf8'); });
      child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: e.message }); });
      child.on('close', () => {
        clearTimeout(timer);
        const text = out.trim();
        if (text) resolve({ ok: true, text: text });
        else resolve({ ok: false, error: 'No se entendió el dictado (' + (err.trim().slice(0, 80) || 'silencio') + ').' });
      });
    });
  });
}

function open(context) {
  ctx = context;
  loadConfig();
  registerIpc();
  const d = screen.getPrimaryDisplay();
  liveWin = new BrowserWindow({
    width: 430,
    height: 760,
    x: d.bounds.x + Math.max(0, d.bounds.width - 450),
    y: d.bounds.y + 30,
    title: 'AirPilot Live — 3AiS Co.',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'live_preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  liveWin.loadFile(path.join(__dirname, 'live.html'));
  liveWin.on('closed', () => {
    stopLoop();
    liveWin = null;
    if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy();
    overlayWin = null;
    app.quit();
  });
  createOverlay();
  const auto = app.isPackaged ? '' : (process.env.AIRPILOT_LIVE_TEST || '').trim();
  if (auto) liveWin.webContents.once('did-finish-load', () => setTimeout(() => startLoop(auto), 1200));
}

function close() {
  stopLoop();
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy();
  overlayWin = null;
}

module.exports = { open, close, isOpen };
