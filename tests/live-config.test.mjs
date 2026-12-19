import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { DEFAULTS, PACES, merge } = require('../lib/live_config.js');

test('los ajustes de fábrica actúan con permiso, a ritmo normal y dictan en español', () => {
  assert.deepEqual(merge(), {
    provider: 'claude', model: 'claude-opus-5-5', effort: 'max',
    mode: 'act', paceMs: 400, voiceLanguage: 'es', limits: { perHour: 40, perDay: 200 }
  });
  assert.deepEqual(PACES, [150, 400, 1000]);
  assert.ok(Object.isFrozen(DEFAULTS));
});

test('acepta los cambios válidos sin tocar el original', () => {
  const before = merge();
  const after = merge(before, { provider: 'codex', model: '  gpt-6.3-astra  ', effort: 'high', mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perHour: 5, perDay: 9 } });
  assert.deepEqual(after, { provider: 'codex', model: 'gpt-6.3-astra', effort: 'high', mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perHour: 5, perDay: 9 } });
  assert.equal(before.mode, 'act');
  assert.notEqual(after.limits, before.limits);
});

test('un valor que no es válido deja el ajuste como estaba', () => {
  const current = merge(undefined, { mode: 'guide', paceMs: 150, voiceLanguage: 'en' });
  const after = merge(current, { provider: 'otro', model: 7, effort: '', mode: 'libre', paceMs: 0, voiceLanguage: 'auto', limits: 'muchos' });
  assert.deepEqual(after, current);
  assert.deepEqual(merge(current, null), current);
  assert.deepEqual(merge(current, 'x'), current);
});

test('el ritmo solo admite las tres opciones de la ventana', () => {
  for (const pace of [150, 400, 1000, '1000']) assert.equal(merge(undefined, { paceMs: pace }).paceMs, Number(pace));
  for (const pace of [0, 1, 399, 5000, -150, 'rápido', null]) assert.equal(merge(undefined, { paceMs: pace }).paceMs, 400);
});

test('los topes se corrigen y se pueden cambiar de uno en uno', () => {
  assert.deepEqual(merge(undefined, { limits: { perHour: 10 } }).limits, { perHour: 10, perDay: 200 });
  assert.deepEqual(merge(undefined, { limits: { perHour: 0, perDay: 999999 } }).limits, { perHour: 40, perDay: 2000 });
  assert.deepEqual(merge(undefined, { limits: { perDay: '75' } }).limits, { perHour: 40, perDay: 75 });
});

test('ignora ajustes que no existen y recorta textos largos', () => {
  const after = merge(undefined, { maxSteps: 99, admin: true, model: 'm'.repeat(300), effort: 'e'.repeat(300) });
  assert.deepEqual(Object.keys(after).sort(), ['effort', 'limits', 'mode', 'model', 'paceMs', 'provider', 'voiceLanguage']);
  assert.equal(after.model.length, 80);
  assert.equal(after.effort.length, 20);
});

test('un archivo de ajustes dañado vuelve a los valores de fábrica', () => {
  assert.deepEqual(merge(undefined, [1, 2]), merge());
  assert.deepEqual(merge({ mode: 'x', limits: null, paceMs: 'y' }), merge());
});
