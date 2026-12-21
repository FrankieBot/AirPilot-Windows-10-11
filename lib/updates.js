'use strict';
// Only immutable, stable releases of this public repository can supply an installer.
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises');
const { Transform } = require('node:stream');

const REPO = 'FrankieBot/AirPilot-Windows-10-11';
const API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const ORIGIN = 'https://github.com/' + REPO + '/releases/';
const MAX_BYTES = 400 * 1024 * 1024;
const EVERY = 6 * 60 * 60 * 1000;

function versionParts(value) {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(value)) {
    throw new Error('Invalid version');
  }
  return value.split('.').map(Number);
}

function candidate(release, installed) {
  const tag = release?.tag_name;
  if (typeof tag !== 'string' || !tag.startsWith('v') || release.draft !== false ||
      release.prerelease !== false || release.immutable !== true ||
      release.html_url !== ORIGIN + 'tag/' + tag) throw new Error('Unexpected release');
  const version = tag.slice(1);
  const current = versionParts(installed);
  const newer = versionParts(version).map((n, i) => n - current[i]).find(n => n !== 0);
  if (!newer || newer < 0) return null;
  const name = 'AirPilot-Setup-' + version + '.exe';
  const assets = release.assets.filter(a => a.name === name);
  const asset = assets[0];
  const url = ORIGIN + 'download/' + tag + '/' + name;
  if (assets.length !== 1 || asset.state !== 'uploaded' || asset.browser_download_url !== url ||
      !Number.isSafeInteger(asset.size) || asset.size < 1 || asset.size > MAX_BYTES ||
      typeof asset.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
    throw new Error('Missing or invalid installer');
  }
  return { version, name, url, size: asset.size, digest: asset.digest.slice(7) };
}

function assetRedirect(location) {
  const dest = new URL(location);
  if (dest.protocol !== 'https:' || dest.port || dest.username || dest.password ||
      !['release-assets.githubusercontent.com', 'objects.githubusercontent.com'].includes(dest.hostname)) {
    throw new Error('Unexpected asset host');
  }
  return dest.href;
}

function request(url, signal) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      signal, rejectUnauthorized: true, agent: false,
      headers: { 'User-Agent': 'AirPilot-Updates', Accept: url === API ? 'application/vnd.github+json' : 'application/octet-stream' }
    }, resolve);
    req.setTimeout(30000, () => req.destroy(new Error('Timeout')));
    req.on('error', reject);
  });
}

async function latest(signal) {
  const response = await request(API, signal);
  if (response.statusCode !== 200) {
    response.destroy();
    throw new Error('Release check failed');
  }
  const parts = [];
  let length = 0;
  for await (const chunk of response) {
    length += chunk.length;
    if (length > 1024 * 1024) throw new Error('Oversized response');
    parts.push(chunk);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

async function download(info, target, signal) {
  let response = await request(info.url, signal);
  if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
    const next = response.headers.location;
    response.destroy();
    response = await request(assetRedirect(next), signal);
  }
  if (response.statusCode !== 200) {
    response.destroy();
    throw new Error('Download failed');
  }
  await storeVerified(response, info, target, signal);
}

async function storeVerified(stream, info, target, signal) {
  const partial = target + '.part';
  const hash = crypto.createHash('sha256');
  let bytes = 0;
  const check = new Transform({
    transform(chunk, _encoding, done) {
      bytes += chunk.length;
      if (bytes > info.size) return done(new Error('Invalid length'));
      hash.update(chunk);
      done(null, chunk);
    }
  });
  try {
    await pipeline(stream, check, fs.createWriteStream(partial, { flags: 'wx', mode: 0o600 }), { signal });
    if (bytes !== info.size || hash.digest('hex') !== info.digest) throw new Error('Integrity failure');
    fs.renameSync(partial, target);
  } finally {
    try { fs.unlinkSync(partial); } catch { /* No partial download left. */ }
  }
}

function matches(file, info) {
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size !== info.size) return false;
    const fd = fs.openSync(file, 'r');
    try {
      const hash = crypto.createHash('sha256');
      const chunk = Buffer.alloc(1024 * 1024);
      let count;
      while ((count = fs.readSync(fd, chunk, 0, chunk.length, null)) > 0) hash.update(chunk.subarray(0, count));
      return hash.digest('hex') === info.digest;
    } finally { fs.closeSync(fd); }
  } catch { return false; }
}

// Only retire older downloads that this updater recorded and can verify again.
// Never use a path from a receipt. Current, future, partial and unmanaged files stay put.
function retireOldDownloads(directory, cache, installed) {
  try {
    const current = versionParts(installed);
    if (!fs.lstatSync(directory).isDirectory() || !fs.lstatSync(cache).isDirectory()) return;
    for (const entry of fs.readdirSync(cache, { withFileTypes: true })) {
      const match = /^AirPilot-Setup-([0-9.]+)\.exe\.verified$/.exec(entry.name);
      if (!match || !entry.isFile()) continue;
      try {
        const parts = versionParts(match[1]);
        const delta = parts.map((n, i) => n - current[i]).find(n => n !== 0);
        if (!(delta < 0)) continue;
        const receipt = path.join(cache, entry.name);
        const stamp = fs.lstatSync(receipt);
        if (!stamp.isFile() || stamp.size > 256 || stamp.nlink !== 1) continue;
        const { size, digest } = JSON.parse(fs.readFileSync(receipt, 'utf8'));
        if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES ||
            typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest)) continue;
        const file = path.join(cache, 'AirPilot-Setup-' + match[1] + '.exe');
        if (fs.lstatSync(file).nlink !== 1 || !matches(file, { size, digest })) continue;
        fs.unlinkSync(file);
        fs.unlinkSync(receipt);
      } catch { /* A locked or unrecognized item must not block checking for updates. */ }
    }
  } catch { /* Optional maintenance. No cache is a normal initial state. */ }
}

function install(file) {
  // NSIS per-user update on a normal exit. The app is never closed by the updater.
  const child = spawn(file, ['/S', '--updated'], {
    shell: false, detached: true, stdio: 'ignore', cwd: path.dirname(file)
  });
  child.once('error', () => { /* Revalidate the cached installer on next launch. */ });
  child.unref();
}

function createUpdater({ directory, version, supported, changed = () => {},
  getRelease = latest, getFile = download, runInstaller = install }) {
  const disabled = path.join(directory, 'auto-update.disabled');
  const cache = path.join(directory, 'installers');
  let enabled = supported && !fs.existsSync(disabled);
  let state = enabled ? 'idle' : 'off';
  let pending = null;
  let checking = null;
  let closing = false;
  let maintenanceDue = true;
  function status() {
    return { enabled, supported, state, version, next: pending?.info.version || '' };
  }
  function setState(value) {
    state = value;
    changed(status());
  }
  function setEnabled(value) {
    if (!supported || typeof value !== 'boolean' || closing) return status();
    fs.mkdirSync(directory, { recursive: true });
    if (value) fs.rmSync(disabled, { force: true });
    else fs.writeFileSync(disabled, 'off\n', { mode: 0o600 });
    enabled = value;
    if (!enabled) {
      pending = null;
      checking?.abort();
      setState('off');
    } else if (!pending) {
      setState('idle');
      void check();
    }
    return status();
  }
  async function check() {
    if (!enabled || checking || closing || pending) return status();
    const ctrl = new AbortController();
    checking = ctrl;
    const timeout = setTimeout(() => ctrl.abort(), 10 * 60 * 1000);
    try {
      setState('checking');
      if (maintenanceDue) {
        maintenanceDue = false;
        retireOldDownloads(directory, cache, version);
      }
      const info = candidate(await getRelease(ctrl.signal), version);
      ctrl.signal.throwIfAborted();
      if (!info) {
        setState('current');
      } else {
        fs.mkdirSync(cache, { recursive: true });
        if (fs.lstatSync(cache).isSymbolicLink()) throw new Error('Unexpected cache');
        const file = path.join(cache, info.name);
        setState('downloading');
        if (!matches(file, info)) {
          fs.rmSync(file, { force: true });
          fs.rmSync(file + '.part', { force: true });
          await getFile(info, file, ctrl.signal);
        }
        ctrl.signal.throwIfAborted();
        if (!matches(file, info)) throw new Error('Unverified download');
        try {
          const receipt = JSON.stringify({ size: info.size, digest: info.digest });
          fs.writeFileSync(file + '.verified', receipt, { flag: 'wx', mode: 0o600 });
        } catch { /* Existing receipt or read-only cache. Never overwrite another file. */ }
        pending = { info, file };
        setState('ready');
      }
    } catch {
      if (enabled && !closing) setState('error');
    } finally {
      checking = null;
      clearTimeout(timeout);
    }
    return status();
  }
  function onQuit(code) {
    if (closing) return;
    closing = true;
    checking?.abort();
    if (code !== 0 || !enabled || !pending || fs.existsSync(disabled)) return;
    const { file, info } = pending;
    pending = null;
    if (matches(file, info)) {
      try { runInstaller(file); } catch { /* Leave the previous installation intact. */ }
    }
  }
  return { check, setEnabled, status, onQuit };
}

module.exports = { candidate, assetRedirect, storeVerified, matches, createUpdater, EVERY };
