'use strict';
// Only for an isolated GitHub-hosted Windows runner. Loads the built AirPilotRTC.dll through koffi under Electron.
// It opens no window and reads no account or device: the library only returns two fixed strings.
//   electron.exe scripts/test-rtc-load.cjs               repository files, Electron main process
//   AirPilot.exe scripts/test-rtc-load.cjs --packaged    packaged files, packaged engine with ELECTRON_RUN_AS_NODE=1
// The second run uses the engine's Node mode. Replace it if that mode is ever disabled in the packaged application.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

function load() {
  const repo = path.resolve(__dirname, '..');
  const packaged = process.argv.includes('--packaged');
  assert.equal(process.versions.electron, require('../node_modules/electron/package.json').version, 'Unexpected engine version');
  assert.equal(process.platform + '-' + process.arch, 'win32-x64');
  if (!packaged) assert.equal(process.type, 'browser', 'Expected the Electron main process');
  let app = repo;
  let modules = path.join(repo, 'node_modules') + path.sep;
  let library = path.join(repo, 'build', 'AirPilotRTC.dll');
  if (packaged) {
    const resources = path.join(path.dirname(process.execPath), 'resources');
    app = path.join(resources, 'app.asar');
    modules = app; // Also the prefix of app.asar.unpacked.
    library = path.join(resources, 'AirPilotRTC.dll');
    assert.ok(fs.existsSync(app), 'Missing app.asar beside the engine');
    // The application reads this path to find the library. The engine sets it and it cannot be reassigned.
    assert.equal(String(process.resourcesPath).toLowerCase(), resources.toLowerCase(), 'Unexpected resources path');
  }
  const rtc = require(path.join(app, 'lib', 'rtc.js'));
  const found = rtc.dllPath();
  assert.equal(found.toLowerCase(), library.toLowerCase(), 'Unexpected library path: ' + (found ? path.relative(repo, found) : 'none'));
  const info = rtc.info();
  assert.equal(info.ok, true, info.error);
  assert.match(info.version, /^\d+\.\d+\.\d+$/);
  assert.match(info.detail, /AirPilotRTC/);
  // Each run must use the koffi that belongs to the files under test, never another copy on the runner.
  const loaded = Object.keys(require.cache).filter(file => /[\\/]node_modules[\\/](?:koffi|@koromix)[\\/]/i.test(file));
  const native = loaded.filter(file => /\.node$/i.test(file));
  assert.equal(native.length, 1, 'Expected one native koffi binary in memory');
  assert.ok(loaded.every(file => file.toLowerCase().startsWith(modules.toLowerCase())), 'koffi was loaded from outside the files under test');
  return 'AirPilotRTC ' + info.version + ' loaded through koffi under Electron ' + process.versions.electron
    + (packaged ? ' (packaged files, packaged engine).' : ' (repository files, main process).')
    + '\n  ' + path.relative(repo, native[0]);
}

let code = 0;
try {
  console.log(load());
} catch (err) {
  code = 1;
  console.error('AirPilotRTC load check failed:', err && err.message ? err.message : String(err));
}
process.exit(code);
