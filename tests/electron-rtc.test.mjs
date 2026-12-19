import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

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
