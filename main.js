'use strict';
/**
 * AirPilot — 3AiS Co. (Windows 10/11)
 * Lanzador: AirPilot Live (nuevo, visión continua + acciones) o AirPilot Clásico (app original).
 */
const { app, BrowserWindow, dialog, ipcMain, Menu } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const rtc = require('./lib/rtc');
const live = require('./live_main');

const { createUpdater, EVERY } = require('./lib/updates');
const { environment } = require('./lib/subscriptions');
let updates;
let backend = null;
let quitting = false;
let launcher = null;

function backendDir() {
  const roots = [];
  if (process.resourcesPath) roots.push(path.join(process.resourcesPath, 'backend'));
  roots.push(__dirname);
  for (const dir of roots) {
    if (fs.existsSync(path.join(dir, 'airpilot.py'))) return dir;
  }
  return '';
}

const { pythonPath } = require('./lib/python');

function pythonExe(dir) {
  return pythonPath(dir, app.isPackaged, process.env.PATH);
}

function backendEnv(dir) {
  const env = environment();
  env.PYTHONUTF8 = '1';
  const tcl = path.join(dir, 'runtime', 'python', 'tcl');
  if (fs.existsSync(tcl)) {
    env.TCL_LIBRARY = path.join(tcl, 'tcl8.6');
    env.TK_LIBRARY = path.join(tcl, 'tk8.6');
  }
  return env;
}

function logPath() {
  return path.join(app.getPath('userData'), 'backend.log');
}

function startBackend() {
  const dir = backendDir();
  if (!dir) {
    dialog.showErrorBox('AirPilot', 'No se encontró el servidor de AirPilot (airpilot.py).');
    app.quit();
    return;
  }
  const py = pythonExe(dir);
  try {
    const info = rtc.info();
    fs.writeFileSync(logPath(), 'AirPilot ' + app.getVersion() + ' · ' + (info.ok ? 'RTC disponible' : 'RTC no disponible') + '\n');
  } catch { /* sin log */ }
  backend = spawn(py, ['-B', 'airpilot.py'], {
    cwd: dir,
    env: backendEnv(dir),
    windowsHide: true,
    stdio: 'ignore'
  });
  backend.on('error', () => {
    dialog.showErrorBox('AirPilot', 'No se pudo iniciar el componente de escritorio.');
    app.quit();
  });
  backend.on('exit', (code) => {
    backend = null;
    if (quitting) return;
    if (code) {
      dialog.showErrorBox('AirPilot', 'AirPilot se cerró con un error (código ' + code + ').');
    }
    app.quit();
  });
}

function createLauncher() {
  launcher = new BrowserWindow({
    width: 600,
    height: 490,
    useContentSize: true,
    resizable: false,
    maximizable: false,
    title: 'AirPilot — 3AiS Co.',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  const win = launcher;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  launcher.loadFile(path.join(__dirname, 'launcher.html'));
  launcher.on('closed', () => {
    if (launcher !== win) return;
    launcher = null;
    if (!backend && !live.isOpen()) app.quit();
  });
}

function liveContext() {
  return { backendDir: backendDir, pythonExe: pythonExe, backendEnv: backendEnv };
}

// Live abre con todas sus guardas o no abre. Si no puede, se avisa y la aplicación termina: no se queda sin ventana.
function openLive() {
  try {
    live.open(liveContext());
  } catch {
    dialog.showErrorBox('AirPilot', 'No se pudo abrir AirPilot Live.');
    app.quit();
  }
}

// La aplicación instalada no lleva el menú por defecto de Electron ni sus atajos de teclado: ninguna
// ventana de AirPilot los usa. En desarrollo se queda. Si Electron no deja quitarlo, la aplicación abre igual.
function dropDefaultMenu() {
  if (!app.isPackaged) return;
  try { Menu.setApplicationMenu(null); } catch { /* se queda el menú por defecto */ }
}

function isLauncher(event) {
  return Boolean(launcher && !launcher.isDestroyed() && event.sender === launcher.webContents &&
    event.senderFrame === launcher.webContents.mainFrame);
}

function startUpdates() {
  updates = createUpdater({
    directory: path.join(app.getPath('userData'), 'updates'),
    version: app.getVersion(),
    supported: app.isPackaged && process.platform === 'win32' && process.arch === 'x64',
    changed: status => {
      if (launcher && !launcher.isDestroyed()) launcher.webContents.send('updates:state', status);
    }
  });
  ipcMain.handle('updates:status', event => isLauncher(event) ? updates.status() : null);
  ipcMain.handle('updates:enabled', (event, enabled) => {
    if (!isLauncher(event) || typeof enabled !== 'boolean') return null;
    try { return updates.setEnabled(enabled); } catch { return null; }
  });
  ipcMain.handle('updates:check', event => isLauncher(event) ? updates.check() : null);
  const first = setTimeout(() => void updates.check(), 4000);
  const periodic = setInterval(() => void updates.check(), EVERY);
  app.once('quit', (_event, code) => {
    clearTimeout(first);
    clearInterval(periodic);
    updates.onQuit(code);
  });
}

ipcMain.handle('launcher:choose', (event, mode) => {
  if (!isLauncher(event) || !['live', 'original'].includes(mode)) return { ok: false };
  if (launcher) {
    const win = launcher;
    launcher = null;
    win.destroy();
  }
  if (mode === 'original') {
    startBackend();
  } else if (mode === 'live') {
    openLive();
  }
  return { ok: true };
});

app.on('before-quit', () => {
  quitting = true;
  live.close();
  if (backend && backend.exitCode === null) {
    try { backend.kill(); } catch { /* ya salió */ }
  }
});

app.on('window-all-closed', () => { /* seguir vivo mientras corre el backend original o Live */ });

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { /* ya está abierta */ });
  app.whenReady().then(() => {
    dropDefaultMenu();
    startUpdates();
    const args = process.argv.slice(1);
    if (args.includes('--live')) {
      openLive();
    } else if (args.includes('--classic')) {
      startBackend();
    } else {
      createLauncher();
    }
  });
}
