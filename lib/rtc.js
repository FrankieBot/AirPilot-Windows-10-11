'use strict';
/** Componente nativo AirPilotRTC.dll (3AiS Co.). Si falta, la app sigue funcionando sin RTC. */
const fs = require('node:fs');
const path = require('node:path');

function dllPath() {
  const candidates = [];
  if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, 'AirPilotRTC.dll'));
  candidates.push(path.join(__dirname, '..', 'build', 'AirPilotRTC.dll'));
  for (const file of candidates) {
    try {
      if (file && fs.statSync(file).isFile()) return file;
    } catch { /* siguiente */ }
  }
  return '';
}

function info() {
  const file = dllPath();
  if (!file) return { ok: false, error: 'No se encontró AirPilotRTC.dll.' };
  try {
    const koffi = require('koffi');
    const lib = koffi.load(file);
    const version = lib.func('AirPilotRTC_Version', 'str', [])();
    const detail = lib.func('AirPilotRTC_Info', 'str', [])();
    return { ok: true, version, detail, file: path.basename(file) };
  } catch (err) {
    return { ok: false, error: 'No se pudo cargar AirPilotRTC.dll: ' + (err && err.message ? err.message : String(err)) };
  }
}

module.exports = { info, dllPath };
