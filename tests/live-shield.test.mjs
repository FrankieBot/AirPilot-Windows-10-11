import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const shield = require('../lib/live_shield.js');
const contract = JSON.parse(readFileSync(new URL('./live-contract.json', import.meta.url), 'utf8')).shield;

// Los identificadores son inventados: ninguna prueba toca una ventana real.

test('el identificador de una ventana sale del búfer que da Electron, en 64 y en 32 bits', () => {
  const wide = Buffer.alloc(8);
  wide.writeBigUInt64LE(4295098116n);
  assert.equal(shield.handle(wide), '4295098116');
  const narrow = Buffer.alloc(4);
  narrow.writeUInt32LE(65538);
  assert.equal(shield.handle(narrow), '65538');
});

test('sin un identificador legible no hay nada que preguntar', () => {
  for (const bad of [null, undefined, Buffer.alloc(0), Buffer.alloc(3), Buffer.alloc(8), Buffer.alloc(4), 'x', 5, {}]) {
    assert.equal(shield.handle(bad), '', String(bad));
  }
});

test('la consulta lleva solo los identificadores, como texto y en orden', () => {
  assert.deepEqual(JSON.parse(shield.request(contract.request.windows)), contract.request);
});

test('una ventana queda fuera de las capturas solo si Windows lo confirmó para esa ventana', () => {
  for (const item of contract.answers) {
    assert.deepEqual(shield.read(item.answer, item.count), item.excluded, JSON.stringify(item.answer));
  }
});

test('si todas quedaron fuera no hay nada que avisar', () => {
  assert.equal(shield.notice({ overlay: true, panel: true }), '');
});

test('si la capa no quedó fuera, el aviso dice que se esconde en cada captura', () => {
  const text = shield.notice({ overlay: false, panel: true });
  assert.match(text, /la capa/);
  assert.match(text, /escond/);
  assert.doesNotMatch(text, /ventana de AirPilot Live/);
});

test('si la ventana de Live no quedó fuera, el aviso dice que puede salir en la captura y qué hacer', () => {
  const text = shield.notice({ overlay: true, panel: false });
  assert.match(text, /ventana de AirPilot Live/);
  assert.match(text, /otra pantalla/);
  assert.doesNotMatch(text, /escond/);
});

test('si ninguna quedó fuera, el aviso dice las dos cosas', () => {
  const text = shield.notice({ overlay: false, panel: false });
  assert.match(text, /escond/);
  assert.match(text, /ventana de AirPilot Live/);
});
