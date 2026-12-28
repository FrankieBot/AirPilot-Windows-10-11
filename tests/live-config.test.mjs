import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { DEFAULTS, PACES, merge } = require('../lib/live_config.js');

test('los ajustes de fábrica actúan con permiso, a ritmo normal y dictan en español', () => {
  assert.deepEqual(merge(), {
    provider: 'claude', model: 'claude-opus-5-5', effort: 'max',
    mode: 'act', paceMs: 400, voiceLanguage: 'es', screen: null, shield: true, controls: true, lend: true, listen: false, limits: { perHour: 40, perDay: 200 },
    watch: { everySec: 20, asks: 30, minutes: 20 }
  });
  assert.deepEqual(PACES, [150, 400, 1000]);
  assert.ok(Object.isFrozen(DEFAULTS));
});

test('acepta los cambios válidos sin tocar el original', () => {
  const before = merge();
  const after = merge(before, { provider: 'codex', model: '  gpt-6.3-astra  ', effort: 'high', mode: 'guide', paceMs: 1000, voiceLanguage: 'en', limits: { perHour: 5, perDay: 9 } });
  assert.deepEqual(after, { provider: 'codex', model: 'gpt-6.3-astra', effort: 'high', mode: 'guide', paceMs: 1000, voiceLanguage: 'en', screen: null, shield: true, controls: true, lend: true, listen: false, limits: { perHour: 5, perDay: 9 }, watch: { everySec: 20, asks: 30, minutes: 20 } });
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
  assert.deepEqual(Object.keys(after).sort(), ['controls', 'effort', 'lend', 'limits', 'listen', 'mode', 'model', 'paceMs', 'provider', 'screen', 'shield', 'voiceLanguage', 'watch']);
  assert.equal(after.model.length, 80);
  assert.equal(after.effort.length, 20);
});

test('un archivo de ajustes dañado vuelve a los valores de fábrica', () => {
  assert.deepEqual(merge(undefined, [1, 2]), merge());
  assert.deepEqual(merge({ mode: 'x', limits: null, paceMs: 'y' }), merge());
});

test('recuerda la pantalla indicada junto con su disposición, y solo si está bien formada', () => {
  const claim = { number: 2, layout: [[0, 0, 1920, 1080, 96], [1920, 0, 3840, 1080, 96]] };
  const after = merge(undefined, { screen: claim });
  assert.deepEqual(after.screen, claim);
  assert.notEqual(after.screen.layout, claim.layout);
  for (const bad of [{ number: 3, layout: claim.layout }, { number: 0, layout: claim.layout }, { number: 1 }, { number: 1, layout: 'x' },
    { number: 1, layout: [[0, 0, 0, 1080, 96]] }, { number: 1.5, layout: claim.layout }, 'pantalla 2', 2, []]) {
    assert.deepEqual(merge(after, { screen: bad }).screen, claim, JSON.stringify(bad));
  }
  assert.equal(merge(after, { screen: null }).screen, null);
  assert.equal(merge(after, { mode: 'guide' }).screen.number, 2);
  assert.equal(merge({ screen: 'dañado' }).screen, null);
});

test('dejar las ventanas de AirPilot fuera de las capturas viene activado y solo se cambia con sí o no', () => {
  assert.equal(merge().shield, true);
  assert.equal(merge(undefined, { shield: false }).shield, false);
  assert.equal(merge({ shield: false }, { shield: true }).shield, true);
  for (const odd of [0, 'no', null, undefined, 'false', {}]) assert.equal(merge({ shield: false }, { shield: odd }).shield, false, String(odd));
  for (const odd of [0, 'no', null, 'false']) assert.equal(merge(undefined, { shield: odd }).shield, true, String(odd));
});

test('la observación continua se ajusta de un valor en uno, acotada, y lo inválido la deja como estaba', () => {
  const base = merge();
  assert.notEqual(base.watch, DEFAULTS.watch); // cada juego de ajustes lleva su copia
  assert.ok(Object.isFrozen(DEFAULTS.watch));
  const slow = merge(base, { watch: { everySec: 60 } });
  assert.deepEqual(slow.watch, { everySec: 60, asks: 30, minutes: 20 });
  assert.deepEqual(merge(slow, { watch: { asks: 9999, minutes: 0 } }).watch, { everySec: 60, asks: 200, minutes: 1 });
  for (const bad of ['siempre', null, 7, [5, 5, 5], { everySec: 'x', asks: null }]) {
    assert.deepEqual(merge(slow, { watch: bad }).watch, slow.watch);
  }
  assert.deepEqual(base.watch, { everySec: 20, asks: 30, minutes: 20 });
  assert.notEqual(merge(slow).watch, slow.watch);
});

test('unos ajustes guardados con la observación dañada vuelven a sus valores de fábrica', () => {
  assert.deepEqual(merge({ watch: { everySec: -1, asks: 'muchas', minutes: 1e9 } }).watch, { everySec: 5, asks: 30, minutes: 120 });
  assert.deepEqual(merge({ watch: 'x' }).watch, { everySec: 20, asks: 30, minutes: 20 });
});

test('el puntero prestado viene encendido y solo cambia con un booleano', () => {
  assert.equal(merge().lend, true);
  assert.equal(merge(merge(), { lend: 'no' }).lend, true);
  assert.equal(merge(merge(), { lend: false }).lend, false);
  assert.equal(merge({ lend: false }, {}).lend, false);
});

test('la escucha de corrido viene apagada y solo cambia con un booleano', () => {
  assert.equal(merge().listen, false);
  assert.equal(DEFAULTS.listen, false);
  for (const odd of [1, 'true', 'sí', null, {}]) assert.equal(merge(merge(), { listen: odd }).listen, false, String(odd));
  assert.equal(merge(merge(), { listen: true }).listen, true);
  assert.equal(merge({ listen: true }, {}).listen, true);
  assert.equal(merge({ listen: true }, { listen: 'no' }).listen, true);
});
