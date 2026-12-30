'use strict';
// Compila el lector de controles de Windows (native/controls/windows-helper.cs) a build/airpilot-controls.exe.
// El compilador de C# viene con Windows (.NET Framework 4), así que no hay que instalar nada.
// Portado de Opensky 0.9.17 (scripts/windows-helper.js), MIT: Copyright (c) 2026 Saad Kamal and Opensky contributors.
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const source = path.join(__dirname, '..', 'native', 'controls', 'windows-helper.cs');
const output = path.join(__dirname, '..', 'build', 'airpilot-controls.exe');

function build() {
  if (process.platform !== 'win32') return null;
  const stamp = output + '.stamp';
  const id = createHash('sha256').update(fs.readFileSync(source)).update(fs.readFileSync(__filename)).digest('hex');
  if (fs.existsSync(output) && fs.existsSync(stamp) && fs.readFileSync(stamp, 'utf8') === id) return output;
  const root = path.join(process.env.SystemRoot || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const { status, error, stdout } = spawnSync(path.join(root, 'csc.exe'), [
    '/nologo', '/target:exe', '/platform:anycpu', '/optimize+', '/warnaserror+', '/utf8output', '/out:' + output,
    ...['WindowsBase', 'UIAutomationTypes', 'UIAutomationClient'].map((name) => '/reference:' + path.join(root, 'WPF', name + '.dll')),
    '/reference:' + path.join(root, 'System.Web.Extensions.dll'),
    source
  ], { encoding: 'utf8', windowsHide: true });
  if (error || status !== 0) throw new Error('No se pudo compilar el lector de controles. ' + ((error && error.message) || stdout));
  fs.writeFileSync(stamp, id);
  return output;
}

module.exports = { build, output, source };
if (require.main === module) {
  const made = build();
  console.log(made ? 'Lector de controles: ' + made : 'airpilot-controls.exe solo se compila en Windows (se omite).');
}
