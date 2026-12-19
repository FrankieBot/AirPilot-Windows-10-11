import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { candidate, assetRedirect, storeVerified, matches, createUpdater } = require('../lib/updates.js');
const root = 'https://github.com/FrankieBot/AirPilot-Windows-10-11/releases/';
const bytes = Buffer.from('inert test fixture');
const digest = createHash('sha256').update(bytes).digest('hex');
function release(version = '2.10.0') {
  const tag = 'v' + version;
  const name = 'AirPilot-Setup-' + version + '.exe';
  return { tag_name: tag, html_url: root + 'tag/' + tag, immutable: true, draft: false, prerelease: false,
    assets: [{ state: 'uploaded', name, browser_download_url: root + 'download/' + tag + '/' + name,
      size: bytes.length, digest: 'sha256:' + digest }] };
}
function fixture(t, overrides = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'airpilot-update-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const installed = [];
  const states = [];
  const options = { directory, version: '2.9.0', supported: true,
    changed: s => states.push(s.state), getRelease: async () => release(),
    getFile: (info, file, signal) => storeVerified(Readable.from([bytes]), info, file, signal),
    runInstaller: file => installed.push(file), ...overrides };
  return { directory, options, installed, states, api: createUpdater(options) };
}

test('SemVer numérico, sin reinstalación ni retroceso', () => {
  assert.equal(candidate(release(), '2.9.0').version, '2.10.0');
  for (const v of ['2.10.0','2.11.0','3.0.0']) assert.equal(candidate(release(), v), null);
});
test('rechaza borrador, beta, publicación mutable y origen diferente', () => {
  for (const patch of [{draft:true},{prerelease:true},{immutable:false},{immutable:null},{html_url:'https://example.invalid'}]) {
    assert.throws(() => candidate({...release(),...patch}, '2.1.0'));
  }
  for (const v of ['2.1.1-preview','2.1','2.03.0','2.0.1/other','99999999.0.0']) {
    assert.throws(() => candidate(release(v),'1.0.0'));
  }
});
test('verifica nombre, ruta, tamaño, digest y estado del recurso', () => {
  for (const patch of [{name:'other.exe'}, {state:'new'}, {digest:null}, {digest:'sha256:123'},
    {browser_download_url:'https://example.invalid/setup'}, {size:0}, {size:500000000}]) {
    const r = release();
    Object.assign(r.assets[0], patch);
    assert.throws(() => candidate(r,'2.0.0'));
  }
  const r = release();
  r.assets.push(r.assets[0]);
  assert.throws(() => candidate(r,'2.0.0'));
});
test('acepta únicamente redirección HTTPS a los CDN de GitHub', () => {
  const host = 'release-assets.githubusercontent.com';
  assert.equal(assetRedirect('https://' + host + '/file'), 'https://' + host + '/file');
  for (const url of ['file:///tmp/a','http://' + host, 'https://example.invalid','https://' + host + '.invalid',
    'https://a@' + host, 'https://' + host + ':8080']) assert.throws(() => assetRedirect(url));
});
test('el instalador se invoca una sola vez tras un cierre normal', async t => {
  const {api,installed,states} = fixture(t);
  assert.equal((await api.check()).state,'ready');
  assert.deepEqual(states, ['checking','downloading','ready']);
  assert.equal(installed.length,0);
  api.onQuit(0);
  api.onQuit(0);
  assert.equal(installed.length,1);
  assert.deepEqual(readFileSync(installed[0]), bytes);
});
test('inactivo en desarrollo y en equipos sin soporte', async t => {
  const { api, states } = fixture(t, {supported:false});
  api.setEnabled(true);
  assert.equal((await api.check()).state,'off');
  assert.deepEqual(states,[]);
});
test('rechaza truncamiento, exceso y corrupción sin conservar el parcial', async t => {
  const { directory } = fixture(t);
  const file = join(directory, 'example');
  for (const input of [bytes.subarray(2),Buffer.concat([bytes,bytes]),Buffer.alloc(bytes.length)]) {
    await assert.rejects(storeVerified(Readable.from([input]),candidate(release(),'2.0.0'),file,new AbortController().signal));
    assert.equal(existsSync(file),false);
    assert.equal(existsSync(file+'.part'),false);
  }
});
test('vuelve a calcular el hash al cerrar y bloquea un cambio posterior', async t => {
  const { api, installed, directory } = fixture(t);
  await api.check();
  const file = join(directory,'installers',release().assets[0].name);
  writeFileSync(file, Buffer.alloc(bytes.length));
  assert.equal(matches(file, candidate(release(),'2.0.0')),false);
  api.onQuit(0);
  assert.deepEqual(installed,[]);
});
test('desactivar cancela la instalación pendiente y persiste', async t => {
  const { api, installed, options } = fixture(t);
  await api.check();
  api.setEnabled(false);
  api.onQuit(0);
  assert.equal(createUpdater(options).status().enabled,false);
  assert.deepEqual(installed,[]);
});
test('un cierre anormal conserva la versión previa', async t => {
  const { api, installed } = fixture(t);
  await api.check();
  api.onQuit(1);
  assert.deepEqual(installed,[]);
});
test('no duplica peticiones y cancela una verificación en curso', async t => {
  let done;
  let calls=0;
  const { api,installed } = fixture(t, { getRelease: () => new Promise(resolve => { calls++; done=resolve; }) });
  const first=api.check();
  await api.check();
  api.setEnabled(false);
  done(release());
  await first;
  api.onQuit(0);
  assert.equal(calls,1);
  assert.equal(api.status().state,'off');
  assert.deepEqual(installed,[]);
});
test('errores de red, límite de solicitudes y permisos permiten reintento', async t => {
  let i=0;
  const { api }=fixture(t,{getRelease:async () => {
    if (++i < 4) throw new Error(['','timeout','429','denied'][i]);
    return release();
  }});
  for (let j=0;j<3;j++) assert.equal((await api.check()).state,'error');
  assert.equal((await api.check()).state,'ready');
});
test('un instalador en caché solo se reutiliza tras validarlo de nuevo', async t => {
  const {api,options} = fixture(t);
  await api.check();
  const next = createUpdater({...options,getFile:async () => {throw new Error('redundant download');}});
  assert.equal((await next.check()).state,'ready');
});
test('una versión ya instalada no dispara descarga', async t => {
  const {api,states} = fixture(t,{getRelease:async()=>release('2.9.0')});
  assert.equal((await api.check()).state,'current');
  assert.deepEqual(states,['checking','current']);
});
test('la compilación incluye el selector y mantiene la identidad del instalador', () => {
  const pkg = require('../package.json');
  const lock = require('../package-lock.json');
  assert.equal(pkg.version,lock.version);
  assert.equal(pkg.version,lock.packages[''].version);
  assert.equal(pkg.build.appId,'com.3ais.airpilot');
  assert.equal(pkg.build.nsis.perMachine,false);
  assert.ok(pkg.build.files.includes('launcher.js'));
  assert.ok(pkg.build.files.includes('lib/*.js'));
});
