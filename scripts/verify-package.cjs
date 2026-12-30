'use strict';
// Only for an isolated GitHub-hosted Windows runner. No account or desktop interaction.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { listPackage, extractFile } = require('@electron/asar');
const { createUpdater } = require('../lib/updates');
const pkg = require('../package.json');
const base = path.resolve('release/win-unpacked/resources');
function audit() {
  const asar = path.join(base, 'app.asar');
  const paths = listPackage(asar).map(p => p.replaceAll('\\','/').replace(/^\//,''));
  const unsafe = /(^|\/)(?:\.env($|\.)|\.git$|\.ssh$|\.aws$|\.npmrc$|\.codex$|\.claude$|private$|live-config\.json$|credentials\.json$|.*\.(?:log|pfx|p12|pem|key|sqlite|db)$)/i;
  const files = [...paths, ...fs.readdirSync(base, { recursive: true }).map(p => p.replaceAll('\\','/'))];
  assert.equal(files.filter(p => unsafe.test(p)).length, 0, 'Unexpected private material');
  const liveModules = ['budget','config','confirm','controls','fresh','guard','listen','loop','orders','panels','policy','screens','shield','speech','trace','watch','whisper'];
  const required = ['launcher.html','launcher.js','main.js','preload.js','lib/updates.js','lib/subscriptions.js',
    'lib/python.js','lib/voice.js','live_main.js','live.html','live_preload.js','live_renderer.js','live_audio.js',
    'overlay.html','overlay_preload.js','overlay_renderer.js', ...liveModules.map(name => 'lib/live_' + name + '.js')];
  for (const name of required) {
    assert.ok(paths.includes(name), 'Missing ' + name);
    const text = extractFile(asar, name).toString('utf8');
    assert.ok(!/(?:[a-z]:[\\/]+Users[\\/]+|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|github_pat_[\w]{20,}|gh[pousr]_\w{20,})/i.test(text), 'Review package contents before release');
  }
  for (const name of ['backend/airpilot.py','backend/desktop/live_actions.py','backend/desktop/live_places.py','backend/desktop/live_shield.py','backend/ui/app.mjs','backend/ui/icon.svg','backend/runtime/python/python.exe','listen.ps1','AirPilotRTC.dll','airpilot-controls.exe']) {
    assert.ok(fs.existsSync(path.join(base,name)), 'Missing ' + name);
  }
  for (const module of ['live_actions', 'live_places', 'live_shield']) {
    const text = fs.readFileSync(path.join(base, 'backend', 'desktop', module + '.py'), 'utf8');
    assert.ok(!/(?:[a-z]:[\\/]+Users[\\/]+|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|github_pat_[\w]{20,}|gh[pousr]_\w{20,})/i.test(text), 'Review backend before release');
  }
  assert.equal(JSON.parse(extractFile(asar, 'package.json')).version, pkg.version);
  console.log('Verified unpacked runtime, application version and private-file exclusions.');
}

async function previousSetup() {
  assert.equal(process.env.GITHUB_ACTIONS, 'true');
  assert.equal(process.env.RUNNER_ENVIRONMENT, 'github-hosted');
  const url = 'https://api.github.com/repos/FrankieBot/AirPilot-Windows-10-11/releases/tags/v2.0.0';
  const res = await fetch(url, { headers: { 'User-Agent': 'AirPilot-package-check' }, redirect: 'error' });
  assert.equal(res.status, 200);
  const release = await res.json();
  const asset = release.assets.find(x => x.name === 'AirPilot-Setup-2.0.0.exe');
  assert.equal(asset.digest, 'sha256:33f7a53ca6cbb7738d316b1096216f9f8b70a184924c4c6eea09acbecd4a979c');
  let staged;
  const api = createUpdater({ directory: path.join(process.env.RUNNER_TEMP,'airpilot-test'),
    version:'1.1.0', supported:true, getRelease:async () => release, runInstaller:file => { staged=file; } });
  assert.equal((await api.check()).state, 'ready');
  api.onQuit(0);
  assert.ok(staged && fs.existsSync(staged));
  console.log('Verified download and SHA-256 of the previous immutable installer.');
}

audit();
if (process.argv.includes('--migration')) {
  previousSetup().catch(err => { console.error('Migration preflight failed:', err.code || err.name); process.exitCode=1; });
}
