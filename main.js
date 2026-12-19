'use strict';
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const subscriptions = require('./lib/subscriptions');
const api = require('./lib/api');
const rtc = require('./lib/rtc');

const DEFAULT_CONFIG = {
  provider: 'codex',
  effort: 'max',
  models: { codex: '', claude: 'claude-opus-5-5' },
  api: { baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '' }
};

function configFile() {
  return path.join(app.getPath('userData'), 'config.json');
}

function freshConfig() {
  return {
    provider: DEFAULT_CONFIG.provider,
    effort: DEFAULT_CONFIG.effort,
    models: { ...DEFAULT_CONFIG.models },
    api: { ...DEFAULT_CONFIG.api }
  };
}

function loadConfig() {
  const cfg = freshConfig();
  try {
    const raw = JSON.parse(fs.readFileSync(configFile(), 'utf8'));
    if (raw && typeof raw === 'object') {
      if (typeof raw.provider === 'string') cfg.provider = raw.provider;
      if (typeof raw.effort === 'string') cfg.effort = raw.effort;
      if (raw.models && typeof raw.models === 'object') {
        if (typeof raw.models.codex === 'string') cfg.models.codex = raw.models.codex;
        if (typeof raw.models.claude === 'string') cfg.models.claude = raw.models.claude;
      }
      if (raw.api && typeof raw.api === 'object') {
        if (typeof raw.api.baseUrl === 'string') cfg.api.baseUrl = raw.api.baseUrl;
        if (typeof raw.api.model === 'string') cfg.api.model = raw.api.model;
        if (typeof raw.api.apiKey === 'string') cfg.api.apiKey = raw.api.apiKey;
      }
    }
  } catch { /* configuración nueva */ }
  return cfg;
}

function saveConfig(cfg) {
  try {
    const file = configFile();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(cfg, null, 2), 'utf8');
  } catch { /* sin permiso de escritura */ }
}

function mergeConfig(current, patch) {
  const next = {
    provider: typeof patch.provider === 'string' ? patch.provider : current.provider,
    effort: typeof patch.effort === 'string' ? patch.effort : current.effort,
    models: { ...current.models },
    api: { ...current.api }
  };
  if (patch.models && typeof patch.models === 'object') {
    if (typeof patch.models.codex === 'string') next.models.codex = patch.models.codex.trim();
    if (typeof patch.models.claude === 'string') next.models.claude = patch.models.claude.trim();
  }
  if (patch.api && typeof patch.api === 'object') {
    if (typeof patch.api.baseUrl === 'string') next.api.baseUrl = patch.api.baseUrl.trim();
    if (typeof patch.api.model === 'string') next.api.model = patch.api.model.trim();
    if (typeof patch.api.apiKey === 'string') next.api.apiKey = patch.api.apiKey.trim();
  }
  return next;
}

let mainWindow = null;
let activeJob = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0d12',
    title: 'AirPilot — 3AiS Co.',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

app.setAppUserModelId('com.3ais.airpilot');

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('app:info', () => ({
  name: 'AirPilot',
  company: '3AiS Co.',
  version: app.getVersion(),
  rtc: rtc.info()
}));

ipcMain.handle('config:get', () => loadConfig());

ipcMain.handle('config:set', (_event, patch) => {
  const next = mergeConfig(loadConfig(), patch || {});
  saveConfig(next);
  return next;
});

ipcMain.handle('session:check', async (_event, provider) => {
  try {
    if (provider !== 'codex' && provider !== 'claude') {
      return { ok: false, error: 'Solo ChatGPT (Codex) y Claude (Claude Code) tienen sesión de suscripción.' };
    }
    const status = await subscriptions.sessionStatus(provider);
    if (!status) return { ok: false, error: 'Comprobación cancelada.' };
    const plan = status.session === 'Claude' && status.plan ? ' · plan ' + status.plan : '';
    return { ok: true, session: status.session, plan: status.plan, text: 'Sesión activa: ' + status.session + plan };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
});

ipcMain.handle('chat:send', async (_event, payload) => {
  if (activeJob) return { ok: false, error: 'Hay una consulta en curso. Espera o pulsa Detener.' };
  const cfg = loadConfig();
  const messages = Array.isArray(payload && payload.messages) ? payload.messages : [];
  const controller = new AbortController();
  activeJob = { controller };
  try {
    let content;
    if (cfg.provider === 'api') {
      content = await api.chat({
        baseUrl: cfg.api.baseUrl,
        apiKey: cfg.api.apiKey,
        model: cfg.api.model,
        messages,
        signal: controller.signal
      });
      if (content === null) return { ok: true, cancelled: true, content: '' };
    } else if (subscriptions.supported(cfg.provider)) {
      content = await subscriptions.ask({
        provider: cfg.provider,
        model: cfg.models[cfg.provider],
        effort: cfg.effort,
        messages,
        signal: controller.signal
      });
      if (content === null) return { ok: true, cancelled: true, content: '' };
    } else {
      throw new Error('Proveedor desconocido. Revisa Ajustes.');
    }
    return { ok: true, content };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    if (activeJob && activeJob.controller === controller) activeJob = null;
  }
});

ipcMain.handle('chat:abort', () => {
  if (!activeJob) return { ok: false };
  activeJob.controller.abort();
  return { ok: true };
});
