import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.platform !== 'win32') {
  console.log('AirPilotRTC.dll solo se compila en Windows (se omite).');
  process.exit(0);
}
const result = spawnSync('cmd.exe', ['/c', path.join(root, 'scripts', 'build-rtc.cmd')], { stdio: 'inherit', cwd: root });
process.exit(result.status === null ? 1 : result.status);
