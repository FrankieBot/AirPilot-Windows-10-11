'use strict';
/**
 * AirPilot — 3AiS Co. (Windows 10/11)
 * Envoltorio de escritorio: inicia el servidor local de AirPilot (airpilot.py)
 * y abre la interfaz original (tablero, capa, tareas, guía IA) en una ventana de app.
 */
const { app, dialog } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const rtc = require('./lib/rtc');

let backend = null;
let quitting = false;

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
  const env = { ...process.env };
  const tcl = path.join(dir, 'runtime', 'python', 'tcl');
  if (fs.existsSync(tcl)) {
    env.TCL_LIBRARY = path.join(tcl, 'tcl8.6');
    env.TK_LIBRARY = path.join(tcl, 'tk8.6');
  }
  let out = '';
  try {
    const info = rtc.info();
    fs.writeFileSync(logPath(), 'AirPilot ' + app.getVersion() + ' · ' + (info.ok ? info.detail : info.error) + '\n');
  } catch { /* sin log */ }
  backend = spawn(py, ['-B', 'airpilot.py'], {
    cwd: dir,
    env,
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

app.on('before-quit', () => {
  quitting = true;
  if (backend && backend.exitCode === null) {
    try { backend.kill(); } catch { /* ya salió */ }
  }
});

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { /* ya está abierta */ });
  app.whenReady().then(startBackend);
}
