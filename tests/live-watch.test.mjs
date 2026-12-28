// Observación continua de AirPilot Live: sus ajustes, sus topes y lo que dice la tarjeta de permiso.
// Solo las reglas: cómo las usa el bucle se prueba en tests/live-loop.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const watch = require('../lib/live_watch.js');
const { createConfirm } = require('../lib/live_confirm.js');

const FACTORY = { everySec: 20, asks: 30, minutes: 20 };
const usage = { hour: { used: 3, limit: 40 }, day: { used: 12, limit: 200 } };

test('de fábrica mira cada 20 segundos, hasta 30 consultas o 20 minutos', () => {
  assert.deepEqual(watch.DEFAULTS, FACTORY);
  assert.ok(Object.isFrozen(watch.DEFAULTS));
  assert.deepEqual(watch.sanitize(), FACTORY);
  assert.notEqual(watch.sanitize(), watch.DEFAULTS); // una copia: quien la cambie no cambia los valores de fábrica
});

test('los ajustes se redondean y se acotan', () => {
  assert.deepEqual(watch.sanitize({ everySec: 1, asks: 0, minutes: 0 }), { everySec: 5, asks: 1, minutes: 1 });
  assert.deepEqual(watch.sanitize({ everySec: 9999, asks: 9999, minutes: 9999 }), { everySec: 300, asks: 200, minutes: 120 });
  assert.deepEqual(watch.sanitize({ everySec: '45', asks: 12.6, minutes: ' 7 ' }), { everySec: 45, asks: 13, minutes: 7 });
  assert.deepEqual(watch.sanitize({ everySec: -30, asks: -1, minutes: -0.4 }), { everySec: 5, asks: 1, minutes: 1 });
});

test('lo que no es un número deja el valor que había, y sin valor previo el de fábrica', () => {
  const junk = { everySec: 'rápido', asks: NaN, minutes: {} };
  assert.deepEqual(watch.sanitize(junk), FACTORY);
  assert.deepEqual(watch.sanitize(junk, { everySec: 60, asks: 5, minutes: 3 }), { everySec: 60, asks: 5, minutes: 3 });
  // Vacío, nulo, sí o no y listas no son números aunque JavaScript los convierta en uno.
  assert.deepEqual(watch.sanitize({ everySec: '', asks: null, minutes: true }), FACTORY);
  assert.deepEqual(watch.sanitize({ everySec: [9], asks: false, minutes: Infinity }), FACTORY);
  for (const raw of [null, undefined, 'x', 7, [1, 2, 3]]) assert.deepEqual(watch.sanitize(raw), FACTORY);
  // Un valor previo estropeado tampoco pasa: se corrige igual que uno nuevo.
  assert.deepEqual(watch.sanitize({}, { everySec: 9999, asks: 'x' }), { everySec: 300, asks: 30, minutes: 20 });
});

test('cambiar un valor conserva los otros dos', () => {
  const current = { everySec: 60, asks: 5, minutes: 3 };
  assert.deepEqual(watch.sanitize({ asks: 12 }, current), { everySec: 60, asks: 12, minutes: 3 });
  assert.deepEqual(current, { everySec: 60, asks: 5, minutes: 3 });
});

test('el tope se alcanza por consultas o por minutos, lo que llegue primero', () => {
  const s = { everySec: 20, asks: 3, minutes: 2 };
  assert.equal(watch.spent(s, 0, 1000, 1000), '');
  assert.equal(watch.spent(s, 2, 1000, 1000 + 119999), '');
  assert.equal(watch.spent(s, 3, 1000, 1000), 'asks');
  assert.equal(watch.spent(s, 4, 1000, 1000), 'asks');
  assert.equal(watch.spent(s, 0, 1000, 1000 + 120000), 'minutes');
  assert.equal(watch.spent(s, 3, 1000, 1000 + 120000), 'asks');
});

test('sin un reloj fiable solo cuentan las consultas', () => {
  const s = { everySec: 20, asks: 3, minutes: 2 };
  assert.equal(watch.spent(s, 2, NaN, 999999999), '');
  assert.equal(watch.spent(s, 2, 5, undefined), '');
  assert.equal(watch.spent(s, 2, 999999999, 5), ''); // un reloj que retrocede no vence nada
  assert.equal(watch.spent(s, 3, NaN, NaN), 'asks');
});

test('la pausa entre miradas descuenta lo que tardó la anterior, sin bajar de un segundo', () => {
  assert.equal(watch.pause(FACTORY, 0), 20000);
  assert.equal(watch.pause(FACTORY, 7500), 12500);
  assert.equal(watch.pause(FACTORY, 19500), 1000);
  assert.equal(watch.pause(FACTORY, 90000), 1000);
  assert.equal(watch.pause(FACTORY, -5), 20000);
  assert.equal(watch.pause(FACTORY, NaN), 20000);
  assert.equal(watch.pause({ everySec: 5, asks: 1, minutes: 1 }, 1000), 4000);
});

test('el permiso dice qué se envía, a quién, cada cuánto, hasta cuándo y cómo parar', () => {
  const card = watch.consent({ provider: 'claude', screen: { number: 2, total: 3 }, settings: FACTORY, usage: usage });
  assert.deepEqual(Object.keys(card).sort(), ['detail', 'kind', 'reason', 'seconds', 'title']);
  assert.equal(card.kind, 'watch');
  assert.equal(card.seconds, watch.CONSENT_SECONDS);
  assert.equal(card.title, '¿Sigo mirando la pantalla 2?');
  assert.equal(card.reason, 'Para mantener al día lo que pediste, enviaría a Claude, por Claude Code, una captura de la pantalla 2 cada 20 segundos, solo cuando cambie.');
  assert.deepEqual(card.detail.split('\n'), [
    'Hasta 30 consultas o 20 minutos; después te vuelvo a preguntar.',
    'Cada consulta cuenta en tu tope: llevas 3 de 40 en la última hora y 12 de 200 en las últimas 24 horas.',
    'Mientras miro no toco el ratón ni el teclado. Veo la pantalla; no oigo el sonido.',
    'Para parar: ■ en AirPilot Live o di «detente».'
  ]);
});

test('con ChatGPT y una sola pantalla lo dice así, y en singular cuando toca', () => {
  const card = watch.consent({ provider: 'codex', screen: { number: 1, total: 1 }, settings: { everySec: 5, asks: 1, minutes: 1 }, usage: usage });
  assert.equal(card.title, '¿Sigo mirando la pantalla?');
  assert.equal(card.reason, 'Para mantener al día lo que pediste, enviaría a ChatGPT, por Codex, una captura de la pantalla cada 5 segundos, solo cuando cambie.');
  assert.equal(card.detail.split('\n')[0], 'Hasta 1 consulta o 1 minuto; después te vuelvo a preguntar.');
});

test('sin datos de consumo no inventa cifras', () => {
  const broken = [undefined, null, {}, { hour: { used: 'x', limit: 40 }, day: { used: 1, limit: 2 } }, { hour: { used: 1, limit: 40 } }];
  for (const bad of broken) {
    const card = watch.consent({ provider: 'claude', screen: { number: 1, total: 1 }, settings: FACTORY, usage: bad });
    assert.equal(card.detail.split('\n')[1], 'Cada consulta cuenta en tu tope de consumo.');
  }
});

test('con datos incompletos el permiso sigue diciendo lo esencial', () => {
  const card = watch.consent();
  assert.equal(card.kind, 'watch');
  assert.equal(card.title, '¿Sigo mirando la pantalla?');
  assert.match(card.reason, /enviaría a Claude, por Claude Code, una captura de la pantalla cada 20 segundos/);
  assert.match(card.detail, /Hasta 30 consultas o 20 minutos/);
});

test('el aviso de que empezó a observar repite cada cuánto, hasta cuándo y cómo parar', () => {
  assert.equal(watch.started({ screen: { number: 2, total: 3 }, settings: FACTORY }),
    'Sigo mirando la pantalla 2: una captura cada 20 segundos, solo si cambia, hasta 30 consultas o 20 minutos. ' +
    'La tecla Esc queda libre para tus programas; para parar usa ■ en esta ventana o di «detente».');
  assert.match(watch.started({ screen: { number: 1, total: 1 }, settings: { everySec: 5, asks: 1, minutes: 1 } }),
    /^Sigo mirando la pantalla: una captura cada 5 segundos, solo si cambia, hasta 1 consulta o 1 minuto\./);
  assert.match(watch.started(), /^Sigo mirando la pantalla: una captura cada 20 segundos/);
});

test('al llegar al tope pregunta si sigue y dice cuál tope fue', () => {
  const byAsks = watch.renewal({ why: 'asks', screen: { number: 2, total: 3 }, settings: FACTORY, usage: usage });
  assert.deepEqual(Object.keys(byAsks).sort(), ['detail', 'kind', 'reason', 'seconds', 'title']);
  assert.equal(byAsks.kind, 'watch');
  assert.equal(byAsks.seconds, watch.CONSENT_SECONDS);
  assert.equal(byAsks.title, '¿Sigo mirando la pantalla 2?');
  assert.equal(byAsks.reason, 'Ya hice las 30 consultas de esta observación. ¿Sigo, hasta otras 30 consultas o 20 minutos?');
  assert.deepEqual(byAsks.detail.split('\n'), [
    'Cada consulta cuenta en tu tope: llevas 3 de 40 en la última hora y 12 de 200 en las últimas 24 horas.',
    'Si no contestas, dejo de mirar y los paneles quedan como están.',
    'Para parar: ■ en AirPilot Live o di «detente».'
  ]);
  const byTime = watch.renewal({ why: 'minutes', screen: { number: 1, total: 1 }, settings: FACTORY, usage: usage });
  assert.equal(byTime.title, '¿Sigo mirando la pantalla?');
  assert.equal(byTime.reason, 'Ya pasaron los 20 minutos de esta observación. ¿Sigo, hasta otras 30 consultas o 20 minutos?');
});

test('la pregunta de seguir también habla en singular', () => {
  const one = { everySec: 5, asks: 1, minutes: 1 };
  assert.equal(watch.renewal({ why: 'asks', screen: { number: 1, total: 1 }, settings: one, usage: usage }).reason,
    'Ya hice la consulta de esta observación. ¿Sigo, hasta otra consulta o 1 minuto?');
  assert.equal(watch.renewal({ why: 'minutes', screen: { number: 1, total: 1 }, settings: one, usage: usage }).reason,
    'Ya pasó el minuto de esta observación. ¿Sigo, hasta otra consulta o 1 minuto?');
});

test('las dos tarjetas caben enteras en la pregunta de permiso, con los valores más largos', () => {
  // Con cada destino: las de un modelo local llevan más texto que las de una suscripción.
  const widest = (provider) => ({
    provider: provider, why: 'minutes', screen: { number: 16, total: 16 }, settings: { everySec: 300, asks: 200, minutes: 120 },
    usage: { hour: { used: 500, limit: 500 }, day: { used: 2000, limit: 2000 } }
  });
  for (const card of ['claude', 'codex', 'ollama', 'studio', 'local'].flatMap((provider) => [watch.consent(widest(provider)), watch.renewal(widest(provider))])) {
    const shown = [];
    const confirm = createConfirm({
      show: (view) => { if (view) shown.push(view); }, registerKey: () => true, unregisterKey: () => {}, setTimer: () => 1, clearTimer: () => {}
    });
    confirm.ask(card);
    assert.equal(shown.length, 1);
    assert.equal(shown[0].kind, 'watch');
    assert.equal(shown[0].title, card.title);
    assert.equal(shown[0].reason, card.reason);
    assert.equal(shown[0].detail, card.detail);
    assert.equal(shown[0].seconds, 30);
  }
});

test('con un modelo local el permiso dice que la captura va a un programa de este equipo y qué tope cuenta', () => {
  const card = watch.consent({ provider: 'ollama', screen: { number: 1, total: 1 }, settings: FACTORY, usage: usage });
  assert.equal(card.reason, 'Para mantener al día lo que pediste, enviaría al modelo local de Ollama, en este equipo, una captura de la pantalla cada 20 segundos, solo cuando cambie.');
  assert.equal(card.detail.split('\n')[1], 'Cada consulta cuenta en tu tope de consultas locales: llevas 3 de 40 en la última hora y 12 de 200 en las últimas 24 horas.');
  assert.match(watch.consent({ provider: 'studio' }).reason, /enviaría al modelo local de LM Studio, en este equipo, una captura/);
  assert.match(watch.consent({ provider: 'local' }).reason, /enviaría al modelo local del servidor del puerto 8080, en este equipo, una captura/);
  assert.equal(watch.consent({ provider: 'ollama' }).detail.split('\n')[1], 'Cada consulta cuenta en tu tope de consultas locales.');
  // Sigue pidiendo permiso y sigue teniendo tope: observar es capturar la pantalla una y otra vez, vaya adonde vaya.
  assert.match(card.detail, /Hasta 30 consultas o 20 minutos; después te vuelvo a preguntar\./);
});

test('al renovar una observación local el consumo que se muestra es el de las consultas locales', () => {
  const card = watch.renewal({ provider: 'studio', why: 'asks', screen: { number: 1, total: 1 }, settings: FACTORY, usage: usage });
  assert.equal(card.detail.split('\n')[1], 'Cada consulta cuenta en tu tope de consultas locales: llevas 3 de 40 en la última hora y 12 de 200 en las últimas 24 horas.');
  assert.equal(watch.renewal({ provider: 'claude', why: 'asks', settings: FACTORY, usage: usage }).detail.split('\n')[0],
    'Cada consulta cuenta en tu tope: llevas 3 de 40 en la última hora y 12 de 200 en las últimas 24 horas.');
});

test('al renovar una observación local, la tarjeta vuelve a decir adónde van las capturas', () => {
  const lines = (provider) => watch.renewal({ provider: provider, why: 'asks', screen: { number: 1, total: 1 }, settings: FACTORY, usage: usage }).detail.split('\n');
  assert.deepEqual(lines('ollama'), [
    'Las capturas siguen yendo al modelo local de Ollama, en este equipo.',
    'Cada consulta cuenta en tu tope de consultas locales: llevas 3 de 40 en la última hora y 12 de 200 en las últimas 24 horas.',
    'Si no contestas, dejo de mirar y los paneles quedan como están.',
    'Para parar: ■ en AirPilot Live o di «detente».'
  ]);
  assert.equal(lines('studio')[0], 'Las capturas siguen yendo al modelo local de LM Studio, en este equipo.');
  assert.equal(lines('local')[0], 'Las capturas siguen yendo al modelo local del servidor del puerto 8080, en este equipo.');
  // La de una suscripción queda como estaba.
  assert.equal(lines('claude').length, 3);
  assert.equal(lines('codex').length, 3);
});

test('unos ajustes caben en lo permitido si no piden más consultas, más minutos ni capturas más seguidas', () => {
  const permitted = { everySec: 20, asks: 30, minutes: 20 };
  assert.equal(watch.covers(permitted, permitted), true);
  assert.equal(watch.covers(permitted, { everySec: 60, asks: 5, minutes: 3 }), true);
  assert.equal(watch.covers(permitted, { everySec: 20, asks: 31, minutes: 20 }), false);
  assert.equal(watch.covers(permitted, { everySec: 20, asks: 30, minutes: 21 }), false);
  assert.equal(watch.covers(permitted, { everySec: 19, asks: 30, minutes: 20 }), false);
  // Se comparan ya dentro de sus límites, como los usa el bucle: lo que falte o venga mal vale lo de fábrica.
  assert.equal(watch.covers(permitted, {}), true);
  assert.equal(watch.covers({ everySec: 20, asks: 29, minutes: 20 }, {}), false);
  assert.equal(watch.covers(permitted, { everySec: 1, asks: 30, minutes: 20 }), false);
  assert.equal(watch.covers({ everySec: 5, asks: 200, minutes: 120 }, { everySec: 1, asks: 999, minutes: 999 }), true);
});

test('sin saber qué se permitió, ningún ajuste cabe', () => {
  for (const unknown of [undefined, null, '', 0, 'todo', []]) {
    assert.equal(watch.covers(unknown, { everySec: 300, asks: 1, minutes: 1 }), false, JSON.stringify(unknown));
  }
});
