'use strict';
const path = require('node:path');
const fs = require('node:fs');

// Resolve the development interpreter before restricting the child environment.
// Packaged builds always use the bundled runtime, even if it is missing.
function pythonPath(dir, packaged, searchPath, isFile = file => fs.statSync(file).isFile()) {
  const bundled = path.join(dir, 'runtime', 'python', 'python.exe');
  if (packaged) return bundled;
  const valid = file => { try { return isFile(file); } catch { return false; } };
  if (valid(bundled)) return bundled;
  for (const value of String(searchPath || '').split(path.delimiter)) {
    const entry = value.trim().replace(/^"(.+)"$/, '$1');
    if (!path.isAbsolute(entry) || /^[/\\]{2}/.test(entry)) continue;
    if (process.platform === 'win32' && !/^[a-z]:[\\/]/i.test(entry)) continue;
    const file = path.join(entry, 'python.exe');
    if (valid(file)) return file;
  }
  return bundled;
}

module.exports = { pythonPath };
