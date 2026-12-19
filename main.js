'use strict';
/**
 * AirPilot — 3AiS Co. (Windows 10/11)
 * Lanzador: AirPilot Live (nuevo, visión continua + acciones) o AirPilot Clásico (app original).
 */
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const rtc = require('./lib/rtc');
const live = require('./live_main');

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

function pythonExe(dir) {
  const bundled = path.join(dir, 'runtime', 'python', 'python.exe');
  if (fs.existsSync(bundled)) return bundled;
  return 'python';
}

function backendEnv(dir) {
  const env = { ...process.env };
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
  let out = '';
  try {
    const info = rtc.info();
    fs.writeFileSync(logPath(), 'AirPilot ' + app.getVersion() + ' · ' + (info.ok ? info.detail : info.error) + '\n');
  } catch { /* sin log */ }
  backend = spawn(py, ['-B', 'airpilot.py'], {
    cwd: dir,
    env: backendEnv(dir),
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  const collect = (chunk) => {
    const text = chunk.toString('utf8');
    out += text;
    if (out.length > 4000) out = out.slice(-2000);
    try { fs.appendFileSync(logPath(), text); } catch { /* sin log */ }
  };
  backend.stdout.on('data', collect);
  backend.stderr.on('data', collect);
  backend.on('error', (err) => {
    dialog.showErrorBox('AirPilot', 'No se pudo iniciar AirPilot: ' + err.message);
    app.quit();
  });
  backend.on('exit', (code) => {
    backend = null;
    if (quitting) return;
    if (code) {
      dialog.showErrorBox('AirPilot', 'AirPilot se cerró con un error (código ' + code + ').\n\n' + out.slice(-1200));
    }
    app.quit();
  });
}

function createLauncher() {
  launcher = new BrowserWindow({
    width: 600,
    height: 420,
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
  launcher.loadFile(path.join(__dirname, 'launcher.html'));
  launcher.on('closed', () => {
    launcher = null;
    if (!backend && !live.isOpen()) app.quit();
  });
}

function liveContext() {
  return { backendDir: backendDir, pythonExe: pythonExe, backendEnv: backendEnv };
}

ipcMain.handle('launcher:choose', (_event, mode) => {
  if (launcher) {
    const win = launcher;
    launcher = null;
    win.destroy();
  }
  if (mode === 'original') {
    startBackend();
  } else if (mode === 'live') {
    live.open(liveContext());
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
    const args = process.argv.slice(1);
    if (args.includes('--live')) {
      live.open(liveContext());
    } else if (args.includes('--classic')) {
      startBackend();
    } else {
      createLauncher();
    }
  });
}
