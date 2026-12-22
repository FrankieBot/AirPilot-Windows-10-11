'use strict';
const path = require('node:path');
const fs = require('node:fs');

// Resolve the development interpreter before restricting the child environment.
// Packaged builds always use the bundled runtime, even if it is missing.
// platform and the path flavor are injectable so both branches are testable anywhere.
function pythonPath(dir, packaged, searchPath, isFile = file => fs.statSync(file).isFile(), platform = process.platform) {
  const windows = platform === 'win32';
  const p = windows ? path.win32 : path.posix;
  const name = windows ? 'python.exe' : 'python3';
  const bundled = windows
    ? p.join(dir, 'runtime', 'python', name)
    : p.join(dir, 'runtime', 'python', 'bin', name);
  if (packaged) return bundled;
  const valid = file => { try { return isFile(file); } catch { return false; } };
  if (valid(bundled)) return bundled;
  for (const value of String(searchPath || '').split(p.delimiter)) {
    const entry = value.trim().replace(/^"(.+)"$/, '$1');
    if (!p.isAbsolute(entry) || /^[/\\]{2}/.test(entry)) continue;
    if (windows && !/^[a-z]:[\\/]/i.test(entry)) continue;
    const file = p.join(entry, name);
    if (valid(file)) return file;
  }
  return windows ? bundled : name;
}

module.exports = { pythonPath };
