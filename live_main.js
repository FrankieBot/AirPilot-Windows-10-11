'use strict';
/**
 * AirPilot Live: captura la pantalla principal por paso, consulta al modelo y ejecuta
 * sus acciones de una en una con frenos (Esc global, permiso con F8, tope de consumo).
 * La lógica vive en lib/live_*.js; aquí solo se conecta con Electron, Python y PowerShell.
 */
const { BrowserWindow, ipcMain, screen, desktopCapturer, app, globalShortcut } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const subs = require('./lib/subscriptions');
const { createRunner, sleep } = require('./lib/live_loop');
const { createBudget } = require('./lib/live_budget');
const { createConfirm, CONFIRM_KEY } = require('./lib/live_confirm');
const liveConfig = require('./lib/live_config');
const voice = require('./lib/voice');

const STOP_KEY = 'Escape';
const VOICE_TIMEOUT_MS = 25000;
const CHECK_TIMEOUT_MS = 15000;

let ctx = null;
let liveWin = null;
let overlayWin = null;
let config = liveConfig.merge();
let budget = null;
let confirm = null;
let runner = null;
let listening = false;

function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function configPath() { return path.join(app.getPath('userData'), 'live-config.json'); }
function usagePath() { return path.join(app.getPath('userData'), 'live-usage.json'); }
function loadConfig() {
  let stored = null;
  try { stored = JSON.parse(fs.readFileSync(configPath(), 'utf8')); } catch { /* valores de fábrica */ }
  config = liveConfig.merge(stored);
  return config;
}
function saveConfig(patch) {
  config = liveConfig.merge(config, patch);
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

function pushShapes(list) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:shapes', list);
}

/** Muestra (o retira, con null) la pregunta de permiso en la capa y en la ventana de Live. */
function showPrompt(view) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:prompt', view);
  send({ type: 'confirm', request: view });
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

function stopLoop() {
  if (runner) runner.stop();
}

/** Crea una sola vez el contador de consumo, el permiso con F8 y el bucle, con sus conexiones reales. */
function setup() {
  if (runner) return;
  budget = createBudget({
    now: () => Date.now(),
    read: () => fs.readFileSync(usagePath(), 'utf8'),
    write: (text) => fs.writeFileSync(usagePath(), text, 'utf8'),
    limits: () => config.limits
  });
  confirm = createConfirm({
    show: showPrompt,
    registerKey: (key, press) => globalShortcut.register(key, press),
    unregisterKey: (key) => globalShortcut.unregister(key)
  });
  runner = createRunner({
    config: () => config,
    sessionStatus: (provider) => subs.sessionStatus(provider),
    ask: (request) => subs.ask(request),
    capture: capture,
    metrics: displayMetrics,
    act: (actions) => runPython('desktop.live_actions', JSON.stringify({ actions: actions })),
    cursor: () => { try { return screen.getCursorScreenPoint(); } catch { return null; } },
    confirm: (request, signal) => confirm.ask(request, signal),
    shapes: pushShapes,
    emit: send,
    budget: budget,
    delay: sleep,
    armStop: () => { try { return globalShortcut.register(STOP_KEY, stopLoop) === true; } catch { return false; } },
    disarmStop: () => { try { globalShortcut.unregister(STOP_KEY); } catch { /* ya estaba libre */ } }
  });
}

function listenScript() {
  const candidates = [];
  if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, 'listen.ps1'));
  candidates.push(path.join(__dirname, 'scripts', 'listen.ps1'));
  return candidates.find((f) => fs.existsSync(f)) || '';
}

/** Corre scripts/listen.ps1 y devuelve su respuesta ya traducida por lib/voice.js. */
function runListen(options, timeoutMs) {
  const file = listenScript();
  if (!file) return Promise.resolve({ ok: false, code: 'error', error: 'Falta el dictado (listen.ps1).' });
  return new Promise((resolve) => {
    let child = null;
    let done = false;
    let out = '', err = '';
    const finish = (result) => { if (done) return; done = true; clearTimeout(timer); resolve(result); };
    const failed = (error) => finish({ ok: false, code: 'error', error: 'No se pudo iniciar el dictado de Windows (' + String(error && error.message).slice(0, 120) + ').' });
    const timer = setTimeout(() => {
      finish({ ok: false, code: 'error', error: 'Tiempo agotado escuchando.' });
      try { child.kill(); } catch { /* fin */ }
    }, timeoutMs);
    try {
      child = spawn('powershell.exe', voice.listenArgs(file, options), { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) { failed(error); return; }
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { err += d.toString('utf8'); });
    child.on('error', failed);
    child.on('close', () => finish(voice.interpret(out, err)));
  });
}

async function dictate() {
  if (listening) return { ok: false, code: 'busy', error: 'Ya estoy escuchando. Espera a que termine.' };
  listening = true;
  try {
    send({ type: 'status', text: voice.listeningText(config.voiceLanguage) });
    return await runListen({ language: config.voiceLanguage }, VOICE_TIMEOUT_MS);
  } finally { listening = false; }
}

/** Lee el micrófono predeterminado y los reconocedores sin abrir el micrófono. */
async function checkMicrophone() {
  if (listening) return { ok: true, warning: '' };
  const result = await runListen({ language: config.voiceLanguage, check: true }, CHECK_TIMEOUT_MS);
  return { ok: true, warning: voice.checkWarning(result, config.voiceLanguage) };
}

let ipcReady = false;
function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;
  ipcMain.handle('live:getConfig', () => loadConfig());
  ipcMain.handle('live:setConfig', (_e, patch) => saveConfig(patch));
  ipcMain.handle('live:start', (_e, instruction) => runner.start(instruction));
  ipcMain.handle('live:stop', () => { stopLoop(); return { ok: true }; });
  ipcMain.handle('live:clear', () => { runner.clear(); return { ok: true }; });
  ipcMain.handle('live:confirm', (_e, reply) => ({ ok: Boolean(reply && typeof reply === 'object' && confirm.answer(reply.id, reply.allow === true)) }));
  ipcMain.handle('live:usage', () => budget.usage());
  ipcMain.handle('live:voice', () => dictate());
  ipcMain.handle('live:voiceCheck', () => checkMicrophone());
}

function open(context) {
  ctx = context;
  loadConfig();
  setup();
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
    liveWin = null;
    close();
    app.quit();
  });
  createOverlay();
  const auto = (process.env.AIRPILOT_LIVE_TEST || '').trim();
  if (auto) liveWin.webContents.once('did-finish-load', () => setTimeout(() => runner.start(auto), 1200));
}

function close() {
  stopLoop();
  for (const key of [STOP_KEY, CONFIRM_KEY]) {
    try { globalShortcut.unregister(key); } catch { /* ya estaba libre */ }
  }
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy();
  overlayWin = null;
}

module.exports = { open, close, isOpen };
