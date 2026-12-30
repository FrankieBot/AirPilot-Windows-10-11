// Traza de una instrucción de AirPilot Live: qué modelo se pidió, cuánto tardó, cuántas consultas costó y qué se quedó sin hacer.
// Solo la contabilidad: cómo la usa el bucle se prueba en tests/live-loop.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createTrace, describe } = require('../lib/live_trace.js');

// Un reloj de mentira y las cinco funciones que la traza envuelve, con lo que cada prueba les pida devolver.
function bench(options = {}) {
  const b = { clock: 1000, calls: [] };
  const settings = Object.assign({ provider: 'claude', model: 'claude-opus-5-5', effort: 'max', mode: 'act' }, options.settings);
  b.trace = createTrace(Object.assign({ now: () => b.clock }, settings));
  const fake = (name, ms, result) => async (...args) => {
    b.calls.push([name, args]);
    b.clock += ms;
    const value = typeof result === 'function' ? result(...args) : result;
    if (value instanceof Error) throw value;
    return value;
  };
  b.deps = {
    ask: fake('ask', options.askMs === undefined ? 1200 : options.askMs, options.ask === undefined ? '{"say":"","actions":[],"done":true}' : options.ask),
    capture: fake('capture', 80, { frame: 'FRAME', pixels: null }),
    glance: fake('glance', 40, null),
    act: fake('act', 100, options.act === undefined ? { ok: true, count: 1, focus: 'W1' } : options.act),
    confirm: fake('confirm', options.confirmMs === undefined ? 5000 : options.confirmMs, options.confirm === undefined ? 'allow' : options.confirm),
    other: () => 'intacta'
  };
  b.io = b.trace.watch(b.deps);
  return b;
}

test('una instrucción sin consultas lo dice y no inventa cifras', () => {
  const b = bench();
  b.clock += 250;
  const report = b.trace.report('review');
  assert.deepEqual(report, {
    type: 'trace',
    text: 'Traza: sin consultas al modelo. Duración total: 0,3 s.',
    outcome: 'review',
    ms: 250,
    model: { provider: 'claude', name: 'claude-opus-5-5', effort: 'max' },
    mode: 'act',
    asks: [],
    modelMs: 0,
    captures: 0,
    glances: 0,
    skipped: 0,
    questions: { asked: 0, allowed: 0, waitMs: 0 },
    actions: { proposed: 0, local: 0, panels: 0, invalid: 0, sent: 0, partial: 0, unsent: 0, refused: { focus: 0, self: 0, own: 0, review: 0, other: 0 } }
  });
});

test('cada consulta anota su duración y si hubo respuesta', async () => {
  const answers = ['{"done":true}', null, new Error('se cayó')];
  const b = bench({ ask: () => answers.shift() });
  assert.equal(await b.io.ask({ prompt: 'p' }), '{"done":true}');
  b.clock += 300; // tiempo entre consultas: no es del modelo
  assert.equal(await b.io.ask({ prompt: 'p' }), null);
  await assert.rejects(b.io.ask({ prompt: 'p' }), /se cayó/);
  const report = b.trace.report('review');
  assert.deepEqual(report.asks, [{ ms: 1200, result: 'answer' }, { ms: 1200, result: 'none' }, { ms: 1200, result: 'failed' }]);
  assert.equal(report.modelMs, 3600);
  assert.equal(report.ms, 3900);
});

test('las funciones envueltas reciben y devuelven exactamente lo mismo', async () => {
  const failure = new Error('fallo del ejecutor');
  const b = bench({ act: () => failure });
  const request = { prompt: 'p', frame: 'f' }, target = { number: 2 }, signal = { aborted: false };
  await b.io.ask(request);
  const shot = await b.io.capture(target);
  await b.io.glance(target);
  await assert.rejects(b.io.act([{ t: 'click' }], target, 'W1', true), (err) => err === failure);
  await b.io.confirm({ kind: 'action' }, signal);
  assert.deepEqual(shot, { frame: 'FRAME', pixels: null });
  assert.equal(b.calls[0][1][0], request);
  assert.equal(b.calls[1][1][0], target);
  assert.deepEqual(b.calls[3][1], [[{ t: 'click' }], target, 'W1', true]);
  assert.equal(b.calls[4][1][1], signal);
  assert.equal(b.io.other, undefined); // solo se envuelven las cinco que la traza mide
  assert.equal(b.deps.other(), 'intacta');
});

test('cuenta las capturas y las miradas', async () => {
  const b = bench();
  await b.io.capture({});
  await b.io.glance({});
  await b.io.glance({});
  const report = b.trace.report('complete');
  assert.equal(report.captures, 1);
  assert.equal(report.glances, 2);
});

test('las acciones pedidas se clasifican solo por su tipo', () => {
  const b = bench();
  b.trace.proposed([
    { t: 'click', x: 1, y: 2 }, { t: 'type', text: 'CLAVE-SECRETA' }, { t: 'key', keys: 'ctrl+s' }, { t: 'scroll', dy: 3 }, { t: 'move', x: 1, y: 1 },
    { t: 'annotate', shape: 'box', text: 'NOTA-PRIVADA' }, { t: 'annotations_clear' }, { t: 'wait', ms: 5 },
    { t: 'format_disk' }, null, 'click', { t: 42 }, {}
  ]);
  b.trace.proposed('no es una lista');
  const actions = b.trace.report('review').actions;
  assert.equal(actions.proposed, 5);
  assert.equal(actions.local, 3);
  assert.equal(actions.invalid, 5);
  assert.equal(actions.unsent, 5);
});

test('los paneles se cuentan aparte de las marcas y las esperas, y solo por su tipo', () => {
  const b = bench();
  b.trace.proposed([{ t: 'panel', id: 'a', text: 'TEXTO-PRIVADO' }, { t: 'panel_remove', id: 'a' }, { t: 'annotate', shape: 'box' }]);
  const report = b.trace.report('complete');
  assert.equal(report.actions.panels, 2);
  assert.equal(report.actions.local, 1);
  assert.equal(report.actions.invalid, 0);
  assert.equal(report.actions.proposed, 0);
  assert.equal(report.text, 'Traza: sin consultas al modelo. 1 marca o espera. 2 paneles escritos o quitados. Duración total: 0,0 s.');
  assert.ok(!JSON.stringify(report).includes('TEXTO-PRIVADO'));
  const one = bench();
  one.trace.proposed([{ t: 'panel', id: 'a' }]);
  assert.match(one.trace.report('complete').text, / 1 panel escrito o quitado\. /);
});

test('lo enviado, lo que quedó a medias y lo rechazado se cuentan por el código del ejecutor', async () => {
  const results = [
    { ok: true, count: 1, focus: 'W1' },
    { ok: false, code: 'review', count: 0, place: 'vault' },
    { ok: true, count: 1, focus: 'W1' },
    { ok: false, code: 'focus', count: 2 },
    { ok: false, code: 'self', count: 0 },
    { ok: false, code: 'own', count: 0 },
    { ok: false, code: 'CODIGO-RARO', count: 0 },
    { ok: false, error: 'sin código' },
    null
  ];
  const b = bench({ act: () => results.shift() });
  b.trace.proposed(Array.from({ length: 9 }, () => ({ t: 'click', x: 1, y: 1 })));
  for (let i = 0; i < 9; i++) await b.io.act([{ t: 'click' }], {}, 'W1', false);
  const actions = b.trace.report('review').actions;
  assert.deepEqual(actions, { proposed: 9, local: 0, panels: 0, invalid: 0, sent: 2, partial: 1, unsent: 6, refused: { focus: 1, self: 1, own: 1, review: 1, other: 3 } });
});

test('lo no enviado nunca es negativo aunque el ejecutor reciba más llamadas que acciones pedidas', async () => {
  const b = bench();
  b.trace.proposed([{ t: 'click' }]);
  await b.io.act([], {}, 'W1', false);
  await b.io.act([], {}, 'W1', false);
  assert.equal(b.trace.report('review').actions.unsent, 0);
});

test('los permisos: cuántos se pidieron, cuántos se concedieron y cuánto se esperó a la persona', async () => {
  const replies = ['allow', 'deny', 'timeout', undefined];
  const b = bench({ confirm: () => replies.shift(), confirmMs: 2000 });
  for (let i = 0; i < 4; i++) await b.io.confirm({ kind: 'action', title: 'TITULO-PRIVADO', reason: 'r', detail: 'DETALLE-PRIVADO' }, {});
  assert.deepEqual(b.trace.report('review').questions, { asked: 4, allowed: 1, waitMs: 8000 });
});

test('el modelo anotado es el pedido en los ajustes, y un ajuste raro no cuela texto', () => {
  const named = (settings) => bench({ settings: settings }).trace.report('review');
  assert.deepEqual(named({ provider: 'codex', model: 'gpt-6.3-astra', effort: 'high' }).model, { provider: 'codex', name: 'gpt-6.3-astra', effort: 'high' });
  assert.deepEqual(named({ provider: 'otro', model: '', effort: 'RARO' }).model, { provider: 'claude', name: '', effort: 'max' });
  assert.deepEqual(named({ provider: 'claude', model: 'un texto con espacios y «comillas»', effort: 'max' }).model.name, '');
  assert.deepEqual(named({ provider: 'claude', model: 'x'.repeat(81), effort: 'max' }).model.name, '');
  assert.deepEqual(named({ provider: 'claude', model: 42, effort: null }).model, { provider: 'claude', name: '', effort: 'max' });
  assert.equal(named({ mode: 'guide' }).mode, 'guide');
  assert.equal(named({ mode: 'RARO' }).mode, 'act');
  assert.equal(named({}).outcome, 'review');
  assert.equal(bench().trace.report('RARO').outcome, 'review');
  for (const outcome of ['complete', 'limit', 'review', 'stopped']) assert.equal(bench().trace.report(outcome).outcome, outcome);
});

test('el informe no contiene nada de lo que se escribió, se vio o se contestó', async () => {
  const marks = ['INSTRUCCION-PRIVADA', 'IMAGEN-PRIVADA', 'RESPUESTA-PRIVADA', 'TEXTO-PRIVADO', 'TITULO-PRIVADO', 'DETALLE-PRIVADO', 'VENTANA-PRIVADA', 'ERROR-PRIVADO', 'LUGAR-PRIVADO'];
  const b = bench({
    ask: '{"say":"RESPUESTA-PRIVADA","actions":[],"done":true}',
    act: { ok: false, code: 'focus', count: 0, error: 'ERROR-PRIVADO', place: 'LUGAR-PRIVADO', focus: 'VENTANA-PRIVADA' }
  });
  await b.io.capture({ number: 1, name: 'VENTANA-PRIVADA' });
  await b.io.ask({ prompt: 'INSTRUCCION-PRIVADA', frame: 'IMAGEN-PRIVADA' });
  b.trace.proposed([{ t: 'type', text: 'TEXTO-PRIVADO' }, { t: 'TEXTO-PRIVADO' }]);
  await b.io.confirm({ kind: 'TITULO-PRIVADO', title: 'TITULO-PRIVADO', reason: 'r', detail: 'DETALLE-PRIVADO' }, {});
  await b.io.act([{ t: 'type', text: 'TEXTO-PRIVADO' }], { name: 'VENTANA-PRIVADA' }, 'VENTANA-PRIVADA', true);
  const text = JSON.stringify(b.trace.report('complete'));
  for (const mark of marks) assert.ok(!text.includes(mark), mark);
});

test('la línea para la ventana resume consultas, tiempos, acciones y permisos', async () => {
  const results = [{ ok: true, count: 1 }, { ok: false, code: 'focus', count: 0 }];
  const b = bench({ act: () => results.shift() });
  await b.io.capture({});
  await b.io.ask({});
  b.trace.proposed([{ t: 'click' }, { t: 'type' }, { t: 'key' }, { t: 'annotate' }]);
  await b.io.glance({});
  await b.io.act([], {}, 'W1', false);
  await b.io.glance({});
  await b.io.confirm({ kind: 'action' }, {});
  await b.io.act([], {}, 'W1', true);
  await b.io.capture({});
  await b.io.ask({});
  assert.equal(b.trace.report('complete').text,
    'Traza: 2 consultas a claude-opus-5-5 (esfuerzo max, lo pedido), 2,4 s en el modelo (1,2 s y 1,2 s). ' +
    '2 capturas y 2 miradas. El modelo pidió 3 acciones sobre el equipo: 1 enviada y 2 sin enviar; el ejecutor rechazó 1 (ventana activa: 1). ' +
    '1 marca o espera. 1 permiso pedido, 1 concedido, 5,0 s de espera. Duración total: 7,8 s.');
});

test('la línea se adapta: una consulta, sin acciones, modo guía y modelo por defecto', async () => {
  const b = bench({ settings: { provider: 'codex', model: '', mode: 'guide' }, ask: null });
  await b.io.ask({});
  b.trace.proposed([{ t: 'click' }, { t: 'RARO' }]);
  assert.equal(b.trace.report('stopped').text,
    'Traza: 1 consulta a Codex con su modelo por defecto (esfuerzo max, lo pedido), 1,2 s en el modelo; quedó sin respuesta. ' +
    'El modelo pidió 1 acción sobre el equipo: 0 enviadas y 1 sin enviar (Solo guía no envía ninguna). 1 acción no válida. Duración total: 1,2 s.');
});

test('describe da el mismo texto a partir de los datos y no se rompe con datos incompletos', () => {
  const report = bench().trace.report('review');
  assert.equal(describe(report), report.text);
  for (const broken of [null, undefined, {}, { asks: 'x', actions: null, questions: 7 }, 'texto']) {
    assert.equal(describe(broken), 'Traza: sin consultas al modelo. Duración total: 0,0 s.');
  }
});

test('un reloj que falla o retrocede no rompe las llamadas ni da duraciones negativas', async () => {
  let turn = 0;
  const times = [1000, 5000, 900, NaN, 'x'];
  const trace = createTrace({ now: () => { turn += 1; if (turn === 6) throw new Error('sin reloj'); return times[turn - 1]; }, provider: 'claude', model: 'm', effort: 'max', mode: 'act' });
  const io = trace.watch({ ask: async () => 'ok', capture: async () => 1, glance: async () => 2, act: async () => ({ ok: true }), confirm: async () => 'allow' });
  assert.equal(await io.ask({}), 'ok');   // empieza en 5000 y termina en 900: retrocede
  assert.equal(await io.ask({}), 'ok');   // NaN y texto
  assert.equal(await io.ask({}), 'ok');   // el reloj lanza
  const report = trace.report('complete');
  assert.deepEqual(report.asks.map((a) => a.ms), [0, 0, 0]);
  assert.ok(report.ms >= 0);
});

test('sin reloj propio usa el del sistema', async () => {
  const trace = createTrace({ provider: 'claude', model: 'm', effort: 'max', mode: 'act' });
  const io = trace.watch({ ask: () => new Promise((resolve) => setTimeout(() => resolve('ok'), 30)) });
  await io.ask({});
  const report = trace.report('complete');
  assert.equal(report.asks.length, 1);
  assert.ok(report.asks[0].ms >= 20 && report.asks[0].ms < 5000, String(report.asks[0].ms));
});

test('la línea dice cuándo una acción quedó a medias', async () => {
  const results = [{ ok: true, count: 1 }, { ok: false, code: 'focus', count: 2 }];
  const b = bench({ act: () => results.shift() });
  await b.io.ask({});
  b.trace.proposed([{ t: 'click' }, { t: 'type' }]);
  await b.io.act([], {}, 'W1', false);
  await b.io.act([], {}, 'W1', false);
  assert.match(b.trace.report('review').text, /: 1 enviada, 1 a medias y 0 sin enviar; el ejecutor rechazó 1 \(ventana activa: 1\)\./);
});

test('una función que falta no se inventa: la traza solo envuelve las que existen', async () => {
  const trace = createTrace({ now: () => 0, provider: 'claude', model: 'm', effort: 'max', mode: 'act' });
  const io = trace.watch({ ask: async () => 'ok' });
  assert.equal(typeof io.ask, 'function');
  assert.equal(io.act, undefined);
  assert.equal(trace.watch(null).ask, undefined);
});

test('lo que llegue después de cerrar el informe no lo cambia', async () => {
  const b = bench();
  await b.io.ask({});
  const first = b.trace.report('stopped');
  await b.io.ask({});
  b.trace.proposed([{ t: 'click' }]);
  await b.io.act([], {}, 'W1', false);
  b.clock += 9000;
  assert.deepEqual(b.trace.report('complete'), first);
});

test('una respuesta rara no rompe la llamada: la traza es contabilidad, no un freno', async () => {
  const odd = { ok: false, code: { toString() { throw new Error('código raro'); } }, count: Symbol('raro') };
  const b = bench({ act: odd, confirm: Symbol('raro') });
  assert.equal(await b.io.act([], {}, 'W1', false), odd);
  assert.equal(typeof await b.io.confirm({}, {}), 'symbol');
  const report = b.trace.report('review');
  assert.equal(report.actions.sent, 0);
  assert.equal(report.questions.asked, 1);
});

// --- Observación continua: termina sola, salta capturas sin cambios y hace muchas consultas ---

test('una observación que terminó sola se anota con su propio resultado', () => {
  assert.equal(bench().trace.report('ended').outcome, 'ended');
  assert.equal(bench().trace.report('inventado').outcome, 'review');
});

test('una instrucción que le pasó el relevo a otra que se le sumó se anota así, no como detenida ni por revisar', () => {
  assert.equal(bench().trace.report('joined').outcome, 'joined');
});

test('las capturas que no se enviaron porque la pantalla no cambió se cuentan aparte', async () => {
  const b = bench();
  await b.io.capture({});
  b.trace.skipped();
  await b.io.capture({});
  b.trace.skipped();
  await b.io.capture({});
  await b.io.ask({});
  const report = b.trace.report('ended');
  assert.equal(report.skipped, 2);
  assert.equal(report.captures, 3);
  assert.equal(report.text,
    'Traza: 1 consulta a claude-opus-5-5 (esfuerzo max, lo pedido), 1,2 s en el modelo. ' +
    '3 capturas y 0 miradas. 2 capturas no se enviaron porque la pantalla no había cambiado. Duración total: 1,4 s.');
  const one = bench();
  await one.io.capture({});
  one.trace.skipped();
  assert.equal(one.trace.report('ended').text,
    'Traza: sin consultas al modelo. 1 captura y 0 miradas. 1 captura no se envió porque la pantalla no había cambiado. Duración total: 0,1 s.');
});

test('una captura saltada después de cerrar el informe no lo cambia, y describe la ignora si no es un número', () => {
  const b = bench();
  const first = b.trace.report('ended');
  b.trace.skipped();
  assert.equal(b.trace.report('ended').skipped, 0);
  assert.equal(describe(Object.assign({}, first, { skipped: 'muchas' })), first.text);
});

test('hasta ocho consultas la línea enumera sus tiempos; con más da el intervalo', async () => {
  const times = [900, 1200, 4100, 800, 1500, 2000, 700, 1300, 3000];
  const run = async (howMany) => {
    let turn = 0;
    const b = bench({ askMs: 0, ask: () => { b.clock += times[turn++]; return '{"say":"","actions":[],"done":false}'; } });
    for (let i = 0; i < howMany; i++) await b.io.ask({});
    return b.trace.report('ended').text;
  };
  assert.equal(await run(8),
    'Traza: 8 consultas a claude-opus-5-5 (esfuerzo max, lo pedido), 12,5 s en el modelo ' +
    '(0,9 s, 1,2 s, 4,1 s, 0,8 s, 1,5 s, 2,0 s, 0,7 s y 1,3 s). Duración total: 12,5 s.');
  assert.equal(await run(9),
    'Traza: 9 consultas a claude-opus-5-5 (esfuerzo max, lo pedido), 15,5 s en el modelo (de 0,7 s a 4,1 s cada una). Duración total: 15,5 s.');
});

test('con un modelo local la traza nombra el servidor del equipo y no habla de esfuerzo', async () => {
  const name = 'hf.co/Qwen/Qwen3-VL-4B-Instruct-GGUF:Q4_K_M';
  const b = bench({ settings: { provider: 'ollama', model: name, mode: 'guide' } });
  await b.io.ask({});
  const report = b.trace.report('complete');
  assert.deepEqual(report.model, { provider: 'ollama', name: name, effort: 'max' });
  assert.equal(report.text, 'Traza: 1 consulta a ' + name + ' (modelo local en Ollama, lo pedido), 1,2 s en el modelo. Duración total: 1,2 s.');
  assert.equal(describe(report), report.text);
  const other = bench({ settings: { provider: 'local', model: 'qwen/qwen3-vl-8b', mode: 'guide' } });
  await other.io.ask({});
  assert.match(other.trace.report('complete').text, /^Traza: 1 consulta a qwen\/qwen3-vl-8b \(modelo local en el servidor del puerto 8080, lo pedido\), /);
});

test('el nombre de un modelo local también se filtra, y el de una suscripción no gana caracteres', async () => {
  const named = (settings) => bench({ settings: settings }).trace.report('review').model;
  assert.equal(named({ provider: 'studio', model: 'x'.repeat(150) }).name.length, 150);
  for (const odd of ['x'.repeat(151), 'con espacios', '/empieza/con/barra', '«comillas»', '', 42]) {
    assert.equal(named({ provider: 'studio', model: odd }).name, '', String(odd));
  }
  assert.equal(named({ provider: 'claude', model: 'qwen/qwen3-vl-8b' }).name, '');
  assert.equal(named({ provider: 'codex', model: 'x'.repeat(65) }).name, '');
  const b = bench({ settings: { provider: 'studio', model: 'con espacios', mode: 'guide' } });
  await b.io.ask({});
  assert.equal(b.trace.report('complete').text, 'Traza: 1 consulta a un modelo local en LM Studio, 1,2 s en el modelo. Duración total: 1,2 s.');
});
