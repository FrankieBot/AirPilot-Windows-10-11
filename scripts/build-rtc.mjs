import { spawnSync } from 'node:child_process';
import path from 'node:path';
if (process.platform !== 'win32') {
  console.log('AirPilotRTC.dll solo se compila en Windows (se omite).');
  process.exit(0);
}
const script = path.join('scripts', 'build-rtc.cmd');
const result = spawnSync('cmd.exe', ['/d', '/c', script], { stdio: 'inherit', cwd: process.cwd() });
process.exit(result.status === null ? 1 : result.status);
