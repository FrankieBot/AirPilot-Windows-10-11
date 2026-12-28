import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module, { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const rtc = require('../lib/rtc.js');

test('rtc informa su estado sin lanzar errores', () => {
  const info = rtc.info();
  assert.equal(typeof info.ok, 'boolean');
  if (info.ok) {
    assert.match(info.version, /^\d+\.\d+\.\d+$/);
    assert.match(info.detail, /AirPilotRTC/);
  } else {
    assert.match(info.error, /AirPilotRTC\.dll/);
  }
  assert.equal(typeof rtc.dllPath(), 'string');
});

// Las pruebas siguientes sustituyen koffi y la carpeta de recursos por dobles. Ninguna carga código nativo.
// La carga real de AirPilotRTC.dll se comprueba en Windows con scripts/test-rtc-load.cjs.
function withSimulatedRtc(koffi, run) {
  const load = Module._load;
  const previous = Object.getOwnPropertyDescriptor(process, 'resourcesPath');
  let dir;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'airpilot-rtc-'));
    fs.writeFileSync(path.join(dir, 'AirPilotRTC.dll'), '');
    Object.defineProperty(process, 'resourcesPath', { value: dir, writable: true, enumerable: true, configurable: true });
    Module._load = function (request, ...rest) {
      if (request !== 'koffi') return load.call(this, request, ...rest);
      if (koffi instanceof Error) throw koffi;
      return koffi;
    };
    return run(dir);
  } finally {
    Module._load = load;
    if (previous) Object.defineProperty(process, 'resourcesPath', previous);
    else delete process.resourcesPath;
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('rtc exige una carga correcta con un koffi simulado válido', () => {
  const calls = [];
  const strings = { AirPilotRTC_Version: '1.2.3', AirPilotRTC_Info: 'AirPilotRTC simulado' };
  const koffi = {
    load(file) {
      calls.push(['load', file]);
      return { func(name, result, args) { calls.push([name, result, args]); return () => strings[name]; } };
    },
  };
  withSimulatedRtc(koffi, dir => {
    assert.deepEqual(rtc.info(), { ok: true, version: '1.2.3', detail: 'AirPilotRTC simulado', file: 'AirPilotRTC.dll' });
    assert.deepEqual(calls, [
      ['load', path.join(dir, 'AirPilotRTC.dll')],
      ['AirPilotRTC_Version', 'str', []],
      ['AirPilotRTC_Info', 'str', []],
    ]);
  });
});

test('rtc informa que falta la biblioteca sin intentar cargarla', t => {
  if (fs.existsSync(new URL('../build/AirPilotRTC.dll', import.meta.url))) return t.skip('Hay una biblioteca compilada en build/.');
  withSimulatedRtc({ load() { throw new Error('no debe cargarse'); } }, dir => {
    fs.rmSync(path.join(dir, 'AirPilotRTC.dll'));
    assert.equal(rtc.dllPath(), '');
    assert.deepEqual(rtc.info(), { ok: false, error: 'No se encontró AirPilotRTC.dll.' });
  });
});

test('rtc informa el fallo cuando koffi no está disponible', () => {
  withSimulatedRtc(new Error('Cannot find module koffi (simulado)'), () => {
    const info = rtc.info();
    assert.equal(info.ok, false);
    assert.equal(info.error, 'No se pudo cargar AirPilotRTC.dll: Cannot find module koffi (simulado)');
  });
});

test('rtc informa el fallo cuando la biblioteca o una de sus funciones no carga', () => {
  const failing = [
    { load() { throw new Error('carga rechazada (simulado)'); } },
    { load() { return { func() { throw new Error('función ausente (simulado)'); } }; } },
  ];
  for (const koffi of failing) {
    withSimulatedRtc(koffi, () => {
      const info = rtc.info();
      assert.equal(info.ok, false);
      assert.match(info.error, /^No se pudo cargar AirPilotRTC\.dll: .+ \(simulado\)$/);
      assert.equal(Object.hasOwn(info, 'version'), false);
    });
  }
});
