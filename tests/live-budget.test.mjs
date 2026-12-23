import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createBudget, sanitizeLimits, explain, DEFAULT_LIMITS } = require('../lib/live_budget.js');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const START = Date.UTC(2026, 11, 19, 12, 0, 0);

function setup(limits, stored) {
  const env = { time: START, saved: stored === undefined ? null : stored, writes: 0 };
  env.budget = createBudget({
    now: () => env.time,
    read: () => env.saved,
    write: (text) => { env.saved = text; env.writes += 1; },
    limits: () => limits || { perHour: 3, perDay: 5 }
  });
  return env;
}

test('empieza en cero y permite consultar', () => {
  const { budget } = setup();
  const result = budget.check();
  assert.equal(result.ok, true);
  assert.deepEqual(result.hour, { used: 0, limit: 3 });
  assert.deepEqual(result.day, { used: 0, limit: 5 });
});

test('cuenta por separado la última hora y el último día', () => {
  const env = setup({ perHour: 10, perDay: 20 });
  env.budget.record();
  env.time += 30 * MINUTE;
  env.budget.record();
  env.time += 45 * MINUTE;
  env.budget.record();
  const usage = env.budget.usage();
  assert.equal(usage.hour.used, 2);
  assert.equal(usage.day.used, 3);
});

test('al llegar al tope por hora dice cuánto falta para la próxima', () => {
  const env = setup();
  for (let i = 0; i < 3; i++) { env.budget.record(); env.time += 10 * MINUTE; }
  const result = env.budget.check();
  assert.equal(result.ok, false);
  assert.equal(result.scope, 'hour');
  assert.equal(result.waitMs, 30 * MINUTE);
  assert.match(explain(result), /3 consultas por hora/);
  assert.match(explain(result), /30 min/);
});

test('el tope vuelve a abrirse cuando sale la consulta más vieja de la hora', () => {
  const env = setup();
  for (let i = 0; i < 3; i++) { env.budget.record(); env.time += 10 * MINUTE; }
  env.time += 30 * MINUTE;
  assert.equal(env.budget.check().ok, true);
  assert.equal(env.budget.usage().hour.used, 2);
});

test('el tope diario manda cuando es el que se agotó', () => {
  const env = setup({ perHour: 100, perDay: 2 });
  env.budget.record();
  env.time += 2 * HOUR;
  env.budget.record();
  env.time += HOUR;
  const result = env.budget.check();
  assert.equal(result.ok, false);
  assert.equal(result.scope, 'day');
  assert.equal(result.waitMs, 21 * HOUR);
  assert.match(explain(result), /2 consultas por día/);
  assert.match(explain(result), /21 h/);
});

test('las consultas de hace más de un día dejan de contar', () => {
  const env = setup({ perHour: 100, perDay: 2 });
  env.budget.record();
  env.budget.record();
  env.time += 24 * HOUR;
  assert.equal(env.budget.check().ok, true);
  assert.equal(env.budget.usage().day.used, 0);
});

test('guarda el consumo y lo recupera al reabrir', () => {
  const env = setup();
  env.budget.record();
  env.budget.record();
  assert.equal(env.writes, 2);
  const again = setup(undefined, env.saved);
  assert.equal(again.budget.usage().day.used, 2);
  assert.equal(JSON.parse(env.saved).version, 1);
});

test('un archivo dañado o ilegible no rompe el tope', () => {
  assert.equal(setup(undefined, '{nope').budget.usage().day.used, 0);
  assert.equal(setup(undefined, '[1,2,3]').budget.usage().day.used, 0);
  const broken = createBudget({ now: () => START, read: () => { throw new Error('EACCES'); }, write: () => {}, limits: () => DEFAULT_LIMITS });
  assert.equal(broken.check().ok, true);
});

test('ignora marcas de tiempo inválidas o del futuro', () => {
  const stored = JSON.stringify({ version: 1, stamps: ['ayer', null, NaN, START + 5 * HOUR, START - MINUTE, START - 2 * MINUTE] });
  assert.equal(setup(undefined, stored).budget.usage().day.used, 2);
});

test('si no se puede guardar, el tope sigue contando en memoria', () => {
  const budget = createBudget({ now: () => START, read: () => null, write: () => { throw new Error('disco lleno'); }, limits: () => ({ perHour: 2, perDay: 9 }) });
  budget.record();
  budget.record();
  assert.equal(budget.check().ok, false);
});

test('pide revisión una sola vez al llegar a la mitad del tope diario', () => {
  const env = setup({ perHour: 100, perDay: 4 });
  env.budget.record();
  assert.equal(env.budget.needsHalfCheck(), false);
  env.budget.record();
  assert.equal(env.budget.needsHalfCheck(), true);
  env.budget.ackHalf();
  env.budget.record();
  assert.equal(env.budget.needsHalfCheck(), false);
  assert.equal(setup({ perHour: 100, perDay: 4 }, env.saved).budget.needsHalfCheck(), false);
});

test('la revisión de la mitad se vuelve a pedir un día después', () => {
  const env = setup({ perHour: 100, perDay: 4 });
  env.budget.record();
  env.budget.record();
  env.budget.ackHalf();
  env.time += 25 * HOUR;
  assert.equal(env.budget.needsHalfCheck(), false);
  env.budget.record();
  env.budget.record();
  assert.equal(env.budget.needsHalfCheck(), true);
});

test('usa los topes vigentes en cada consulta', () => {
  const limits = { perHour: 1, perDay: 5 };
  const env = setup(limits);
  env.budget.record();
  assert.equal(env.budget.check().ok, false);
  limits.perHour = 2;
  assert.equal(env.budget.check().ok, true);
});

test('sanea los topes configurados', () => {
  assert.deepEqual(sanitizeLimits(undefined), DEFAULT_LIMITS);
  assert.deepEqual(sanitizeLimits({ perHour: 'abc', perDay: -5 }), DEFAULT_LIMITS);
  assert.deepEqual(sanitizeLimits({ perHour: 12.6, perDay: '90' }), { perHour: 13, perDay: 90 });
  assert.deepEqual(sanitizeLimits({ perHour: 0, perDay: 999999 }), { perHour: DEFAULT_LIMITS.perHour, perDay: 2000 });
  assert.deepEqual(DEFAULT_LIMITS, { perHour: 40, perDay: 200 });
});

test('las consultas a un modelo local se cuentan aparte y no gastan el tope de la suscripción', () => {
  const env = setup({ perHour: 2, perDay: 9 });
  env.budget.local.record();
  env.budget.local.record();
  assert.equal(env.budget.local.check().ok, false);
  assert.equal(env.budget.local.check().scope, 'hour');
  assert.deepEqual(env.budget.local.usage().hour, { used: 2, limit: 2 });
  assert.equal(env.budget.check().ok, true);
  assert.deepEqual(env.budget.usage().hour, { used: 0, limit: 2 });
  env.budget.record();
  assert.equal(env.budget.usage().day.used, 1);
  assert.equal(env.budget.local.usage().day.used, 2);
});

test('guarda los dos conteos y recupera cada uno en su sitio', () => {
  const env = setup({ perHour: 100, perDay: 4 });
  env.budget.record();
  env.budget.local.record();
  env.budget.local.record();
  env.budget.local.ackHalf();
  const saved = JSON.parse(env.saved);
  assert.equal(saved.version, 1);
  assert.equal(saved.stamps.length, 1);
  assert.equal(saved.local.stamps.length, 2);
  const again = setup({ perHour: 100, perDay: 4 }, env.saved).budget;
  assert.equal(again.usage().day.used, 1);
  assert.equal(again.local.usage().day.used, 2);
  assert.equal(again.local.needsHalfCheck(), false);
  assert.equal(again.needsHalfCheck(), false);
  again.record();
  assert.equal(again.needsHalfCheck(), true); // la revisión de la mitad también va por separado
});

test('un archivo de consumo anterior, o con el conteo local dañado, se sigue leyendo', () => {
  const before = JSON.stringify({ version: 1, stamps: [START - MINUTE], halfAckAt: 0 });
  const old = setup(undefined, before).budget;
  assert.equal(old.usage().day.used, 1);
  assert.equal(old.local.usage().day.used, 0);
  for (const broken of ['muchas', 7, null, [1], { stamps: 'no' }, { stamps: ['ayer', START + 5 * HOUR, START - MINUTE] }]) {
    const budget = setup(undefined, JSON.stringify({ version: 1, stamps: [START - MINUTE], local: broken })).budget;
    assert.equal(budget.usage().day.used, 1, JSON.stringify(broken));
    assert.equal(budget.local.usage().day.used, broken && Array.isArray(broken.stamps) ? 1 : 0, JSON.stringify(broken));
  }
});

test('el aviso del tope dice de qué consultas habla', () => {
  const env = setup({ perHour: 1, perDay: 9 });
  env.budget.local.record();
  assert.match(explain(env.budget.local.check(), 'local'), /^Llegaste a tu tope de 1 consulta local por hora\./);
  env.budget.record();
  assert.match(explain(env.budget.check()), /^Llegaste a tu tope de 1 consulta por hora\./);
  // Con más de una, en plural; y lo mismo con el tope del día.
  const more = setup({ perHour: 9, perDay: 2 });
  for (let n = 0; n < 2; n++) { more.budget.local.record(); more.budget.record(); }
  assert.match(explain(more.budget.local.check(), 'local'), /^Llegaste a tu tope de 2 consultas locales por día\./);
  assert.match(explain(more.budget.check()), /^Llegaste a tu tope de 2 consultas por día\./);
  const one = setup({ perHour: 9, perDay: 1 });
  one.budget.local.record();
  assert.match(explain(one.budget.local.check(), 'local'), /^Llegaste a tu tope de 1 consulta local por día\./);
  one.budget.record();
  assert.match(explain(one.budget.check()), /^Llegaste a tu tope de 1 consulta por día\./);
});
