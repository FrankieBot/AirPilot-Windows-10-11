import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createRunner, sleep } = require('../lib/live_loop.js');
const { createBudget } = require('../lib/live_budget.js');

// Pantalla ficticia de 1000 × 1000: las coordenadas normalizadas coinciden con los píxeles.
const SCREEN = { x: 0, y: 0, w: 1000, h: 1000 };
const reply = (say, actions, done) => JSON.stringify({ say: say, actions: actions || [], done: done !== false });
const click = (x, y, extra) => Object.assign({ t: 'click', x: x, y: y }, extra);

function rig(options = {}) {
  const r = {
    events: [], acts: [], prompts: [], frames: 0, confirms: [], shapes: [], delays: [], armed: 0, disarmed: 0,
    replies: (options.replies || []).slice(), answers: (options.answers || []).slice(),
    pointer: { x: 5, y: 5 }, clock: Date.UTC(2026, 11, 19),
    config: Object.assign({ provider: 'claude', model: 'm', effort: 'max', mode: 'act', maxSteps: 8, paceMs: 0 }, options.config)
  };
  r.budget = createBudget({ now: () => r.clock, read: () => null, write: () => {}, limits: () => options.limits || { perHour: 40, perDay: 200 } });
  r.runner = createRunner({
    config: () => r.config,
    sessionStatus: async () => (options.session === undefined ? { plan: 'max' } : options.session),
    ask: async (request) => {
      r.prompts.push(request.prompt);
      if (options.onAsk) await options.onAsk(r, request);
      if (request.signal.aborted) return null;
      if (!r.replies.length) throw new Error('sin respuesta preparada');
      return r.replies.shift();
    },
    capture: async () => { r.frames += 1; return 'FRAME'; },
    metrics: () => SCREEN,
    act: async (actions) => {
      r.acts.push(actions);
      const last = actions[actions.length - 1];
      if (last && typeof last.x === 'number') r.pointer = { x: last.x, y: last.y };
      return (options.onAct && await options.onAct(r, actions)) || { ok: true };
    },
    cursor: () => (options.noCursor ? null : { x: r.pointer.x, y: r.pointer.y }),
    confirm: async (request, signal) => {
      r.confirms.push(request);
      if (options.onConfirm) return options.onConfirm(r, request, signal);
      return r.answers.length ? r.answers.shift() : 'deny';
    },
    shapes: (list) => r.shapes.push(list),
    emit: (event) => r.events.push(event),
    budget: r.budget,
    delay: async (ms) => { r.delays.push(ms); if (options.onDelay) await options.onDelay(r, ms); },
    armStop: () => { r.armed += 1; return options.stopKey !== false; },
    disarmStop: () => { r.disarmed += 1; }
  });
  r.run = async (text) => {
    const started = await r.runner.start(text === undefined ? 'haz algo' : text);
    await r.runner.idle();
    return started;
  };
  r.texts = (type) => r.events.filter((e) => e.type === type).map((e) => e.text);
  r.last = () => r.events[r.events.length - 1].type;
  return r;
}

test('ejecuta las acciones de una en una y en orden', async () => {
  const r = rig({ replies: [reply('Guardo', [click(100, 200), { t: 'type', text: 'hola' }, { t: 'key', keys: 'ctrl+s' }])] });
  assert.deepEqual(await r.run(), { ok: true });
  assert.deepEqual(r.acts, [
    [{ t: 'click', x: 100, y: 200, button: 'left', count: 1 }],
    [{ t: 'type', text: 'hola' }],
    [{ t: 'key', keys: 'ctrl+s' }]
  ]);
  assert.deepEqual(r.texts('say'), ['Guardo']);
  assert.deepEqual(r.texts('action'), ['Clic', 'Escribir «hola»', 'Tecla Ctrl+S']);
  assert.equal(r.last(), 'done');
});

test('no acepta una instrucción vacía', async () => {
  const r = rig();
  const started = await r.runner.start('   ');
  assert.equal(started.ok, false);
  assert.equal(r.armed, 0);
  assert.equal(r.prompts.length, 0);
});

test('sin sesión confirmada no consulta al modelo', async () => {
  const r = rig({ session: null, replies: [reply('x')] });
  await r.run();
  assert.equal(r.prompts.length, 0);
  assert.equal(r.texts('error').length, 1);
});

test('pide otra captura mientras el modelo no termina y le pasa lo ocurrido', async () => {
  const r = rig({ replies: [reply('Abro', [click(10, 10)], false), reply('Listo', [])] });
  await r.run('abre el menú');
  assert.equal(r.frames, 2);
  assert.match(r.prompts[0], /abre el menú/);
  assert.match(r.prompts[1], /Paso 1/);
  assert.match(r.prompts[1], /Clic: hecho/);
});

test('respeta el máximo de pasos configurado', async () => {
  const r = rig({ config: { maxSteps: 2 }, replies: [reply('a', [], false), reply('b', [], false), reply('c', [], false)] });
  await r.run();
  assert.equal(r.prompts.length, 2);
  assert.equal(r.last(), 'done');
});

test('una respuesta que no es JSON se muestra como texto y termina', async () => {
  const r = rig({ replies: ['No puedo ver la pantalla.', reply('no debería llegar')] });
  await r.run();
  assert.deepEqual(r.texts('say'), ['No puedo ver la pantalla.']);
  assert.equal(r.prompts.length, 1);
  assert.equal(r.acts.length, 0);
});

test('detener corta entre una acción y la siguiente', async () => {
  const r = rig({
    replies: [reply('Dos clics', [click(1, 1), click(2, 2), click(3, 3)])],
    onAct: (rig) => { rig.runner.stop(); }
  });
  await r.run();
  assert.equal(r.acts.length, 1);
  assert.equal(r.last(), 'stopped');
});

test('detener durante la consulta descarta la respuesta tardía', async () => {
  const r = rig({ replies: [reply('Tarde', [click(1, 1)])], onAsk: (rig) => { rig.runner.stop(); } });
  await r.run();
  assert.equal(r.acts.length, 0);
  assert.deepEqual(r.texts('say'), []);
  assert.equal(r.last(), 'stopped');
});

test('reserva la tecla de parada al empezar y la suelta al terminar', async () => {
  const r = rig({ replies: [reply('ok')] });
  await r.run();
  assert.deepEqual([r.armed, r.disarmed], [1, 1]);
});

test('suelta la tecla de parada aunque la consulta falle', async () => {
  const r = rig({ replies: [] });
  await r.run();
  assert.deepEqual([r.armed, r.disarmed], [1, 1]);
  assert.match(r.texts('error')[0], /sin respuesta preparada/);
  assert.equal(r.last(), 'done');
});

test('no actúa ni consulta si no pudo reservar la tecla de parada', async () => {
  const r = rig({ stopKey: false, replies: [reply('x', [click(1, 1)])] });
  await r.run();
  assert.equal(r.prompts.length, 0);
  assert.equal(r.acts.length, 0);
  assert.match(r.texts('error')[0], /Esc/);
  assert.equal(r.disarmed, 1);
});

test('en Solo guía sigue aunque no haya tecla de parada, porque no toca nada', async () => {
  const r = rig({ stopKey: false, config: { mode: 'guide' }, replies: [reply('Mira aquí', [{ t: 'annotate', shape: 'box', x: 1, y: 2, x2: 3, y2: 4 }])] });
  await r.run();
  assert.equal(r.prompts.length, 1);
  assert.equal(r.acts.length, 0);
});

test('en Solo guía dibuja pero no mueve el ratón ni teclea', async () => {
  const r = rig({ config: { mode: 'guide' }, replies: [reply('El botón está aquí', [click(10, 10), { t: 'type', text: 'x' }, { t: 'annotate', shape: 'circle', x: 10, y: 10 }])] });
  await r.run();
  assert.equal(r.acts.length, 0);
  assert.equal(r.shapes[r.shapes.length - 1].length, 1);
  assert.match(r.prompts[0], /SOLO GUÍA/);
  assert.match(r.texts('notice')[0], /2 acciones/);
});

test('una tecla riesgosa espera permiso y se ejecuta al darlo', async () => {
  const r = rig({ answers: ['allow'], replies: [reply('Abro Ejecutar', [{ t: 'key', keys: 'win+r' }])] });
  await r.run();
  assert.equal(r.confirms.length, 1);
  assert.equal(r.confirms[0].kind, 'action');
  assert.equal(r.confirms[0].title, 'Tecla Win+R');
  assert.match(r.confirms[0].reason, /sistema/);
  assert.equal(r.confirms[0].seconds, 16);
  assert.deepEqual(r.acts, [[{ t: 'key', keys: 'win+r' }]]);
});

for (const answer of ['deny', 'timeout']) {
  test('sin permiso (' + answer + ') no se ejecuta y la instrucción termina', async () => {
    const r = rig({ answers: [answer], replies: [reply('Cierro', [{ t: 'key', keys: 'alt+f4' }, click(1, 1)], false), reply('sigo')] });
    await r.run();
    assert.equal(r.acts.length, 0);
    assert.equal(r.prompts.length, 1);
    assert.match(r.texts('notice')[0], /No lo hice/);
    assert.equal(r.last(), 'done');
  });
}

test('Enter después de escribir muestra el texto en la confirmación', async () => {
  const r = rig({ answers: ['allow'], replies: [reply('Busco', [{ t: 'type', text: 'calc' }, { t: 'key', keys: 'enter' }])] });
  await r.run();
  assert.equal(r.confirms[0].detail, 'calc');
  assert.equal(r.acts.length, 2);
});

test('lo escrito en un paso anterior sigue pendiente para el Enter del siguiente', async () => {
  const r = rig({ replies: [reply('Escribo', [{ t: 'type', text: 'del *' }], false), reply('Envío', [{ t: 'key', keys: 'enter' }])] });
  await r.run();
  assert.equal(r.confirms.length, 1);
  assert.equal(r.confirms[0].detail, 'del *');
  assert.equal(r.acts.length, 1);
});

test('Esc pedida por el modelo se omite, el resto sigue y el modelo se entera', async () => {
  const r = rig({ replies: [reply('Cierro el menú', [{ t: 'key', keys: 'esc' }, click(9, 9)], false), reply('ok')] });
  await r.run();
  assert.deepEqual(r.acts, [[{ t: 'click', x: 9, y: 9, button: 'left', count: 1 }]]);
  assert.equal(r.confirms.length, 0);
  assert.match(r.prompts[1], /Tecla Esc: bloqueada/);
  assert.match(r.texts('notice')[0], /Esc/);
});

test('una acción marcada por el modelo como delicada pide permiso', async () => {
  const r = rig({ answers: ['allow'], replies: [reply('Envío', [click(50, 50, { confirm: 'Envía el mensaje' })])] });
  await r.run();
  assert.match(r.confirms[0].reason, /Envía el mensaje/);
  assert.equal(r.acts.length, 1);
});

// El puntero se lee al terminar cada acción y otra vez antes de la siguiente: aquí la persona lo mueve en esa pausa.
test('si la persona mueve el ratón, pausa y pregunta antes de seguir', async () => {
  const r = rig({
    answers: ['allow'], config: { paceMs: 150 },
    replies: [reply('Dos clics', [click(100, 100), click(200, 200)])],
    onDelay: (rig) => { if (rig.acts.length === 1) rig.pointer = { x: 640, y: 480 }; }
  });
  await r.run();
  assert.equal(r.confirms.length, 1);
  assert.equal(r.confirms[0].kind, 'takeover');
  assert.equal(r.acts.length, 2);
});

test('si la persona tomó el ratón y no da permiso, termina sin actuar más', async () => {
  const r = rig({
    answers: ['deny'], config: { paceMs: 150 },
    replies: [reply('Dos clics', [click(100, 100), click(200, 200)], false), reply('sigo')],
    onDelay: (rig) => { if (rig.acts.length === 1) rig.pointer = { x: 640, y: 480 }; }
  });
  await r.run();
  assert.equal(r.acts.length, 1);
  assert.equal(r.prompts.length, 1);
  assert.match(r.texts('notice')[0], /Te dejé el control/);
});

test('detecta el ratón movido mientras el modelo pensaba el paso siguiente', async () => {
  const r = rig({
    answers: ['allow'],
    replies: [reply('Uno', [click(100, 100)], false), reply('Dos', [click(200, 200)])],
    onAsk: (rig) => { if (rig.prompts.length === 2) rig.pointer = { x: 1, y: 1 }; }
  });
  await r.run();
  assert.deepEqual(r.confirms.map((c) => c.kind), ['takeover']);
});

test('detecta el ratón movido durante la pausa previa a la primera acción', async () => {
  const r = rig({
    answers: ['deny'], config: { paceMs: 400 }, replies: [reply('Uno', [click(100, 100)])],
    onDelay: (rig) => { rig.pointer = { x: 300, y: 300 }; }
  });
  await r.run();
  assert.equal(r.confirms[0].kind, 'takeover');
  assert.equal(r.acts.length, 0);
});

test('los movimientos del propio agente y un temblor mínimo no cuentan como toma de control', async () => {
  const r = rig({
    config: { paceMs: 150 },
    replies: [reply('Tres', [click(100, 100), { t: 'type', text: 'a' }, click(300, 300)])],
    onDelay: (rig) => { rig.pointer = { x: rig.pointer.x + 2, y: rig.pointer.y - 1 }; }
  });
  await r.run();
  assert.equal(r.confirms.length, 0);
  assert.equal(r.acts.length, 3);
});

test('sin lectura del puntero sigue funcionando', async () => {
  const r = rig({ noCursor: true, replies: [reply('Dos', [click(1, 1), click(2, 2)])] });
  await r.run();
  assert.equal(r.acts.length, 2);
});

test('marca dónde va a actuar y espera el ritmo configurado', async () => {
  const r = rig({ config: { paceMs: 400 }, replies: [reply('Marco y pulso', [{ t: 'annotate', shape: 'box', x: 1, y: 1, x2: 9, y2: 9 }, click(250, 750)])] });
  await r.run();
  const withTarget = r.shapes.find((list) => list.some((s) => s.shape === 'target'));
  assert.deepEqual(withTarget.map((s) => s.shape), ['box', 'target']);
  assert.deepEqual([withTarget[1].x, withTarget[1].y], [250, 750]);
  assert.ok(r.delays.includes(400));
  assert.deepEqual(r.shapes[r.shapes.length - 1].map((s) => s.shape), ['box']);
});

test('las pausas del modelo se esperan sin llamar al ejecutor', async () => {
  const r = rig({ replies: [reply('Espero', [{ t: 'wait', ms: 700 }])] });
  await r.run();
  assert.ok(r.delays.includes(700));
  assert.equal(r.acts.length, 0);
});

test('si el ejecutor falla, termina sin seguir consultando', async () => {
  const r = rig({
    replies: [reply('Clic', [click(1, 1), click(2, 2)], false), reply('otro')],
    onAct: () => ({ ok: false, error: 'Windows no aceptó la entrada.' })
  });
  await r.run();
  assert.equal(r.acts.length, 1);
  assert.equal(r.prompts.length, 1);
  assert.match(r.texts('error')[0], /Windows no aceptó la entrada/);
});

test('cada consulta cuenta en el tope y se informa el consumo', async () => {
  const r = rig({ replies: [reply('a', [], false), reply('b')] });
  await r.run();
  assert.equal(r.budget.usage().day.used, 2);
  const usage = r.events.filter((e) => e.type === 'usage');
  assert.equal(usage.length, 2);
  assert.deepEqual(usage[1].day, { used: 2, limit: 200 });
});

test('con el tope agotado no captura ni consulta', async () => {
  const r = rig({ limits: { perHour: 1, perDay: 50 }, replies: [reply('a', [], false), reply('b')] });
  await r.run();
  assert.equal(r.prompts.length, 1);
  assert.equal(r.frames, 1);
  assert.match(r.texts('error')[0], /tope de 1 consultas por hora/);
});

test('pregunta al llegar a la mitad del tope diario y sigue si se permite', async () => {
  const r = rig({ answers: ['allow'], limits: { perHour: 40, perDay: 2 }, replies: [reply('a', [], false), reply('b')] });
  await r.run();
  assert.deepEqual(r.confirms.map((c) => c.kind), ['budget']);
  assert.match(r.confirms[0].reason, /1 de 2/);
  assert.equal(r.prompts.length, 2);
  assert.equal(r.budget.needsHalfCheck(), false);
});

test('a la mitad del tope, sin permiso no consulta más', async () => {
  const r = rig({ answers: ['timeout'], limits: { perHour: 40, perDay: 2 }, replies: [reply('a', [], false), reply('b')] });
  await r.run();
  assert.equal(r.prompts.length, 1);
  assert.equal(r.budget.needsHalfCheck(), true);
});

test('detener durante una confirmación la cancela sin ejecutar', async () => {
  const r = rig({
    replies: [reply('Borro', [{ t: 'key', keys: 'delete' }])],
    onConfirm: (rig, _request, signal) => new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve('stop'));
      rig.runner.stop();
    })
  });
  await r.run();
  assert.equal(r.acts.length, 0);
  assert.equal(r.last(), 'stopped');
});

test('una instrucción nueva detiene la anterior antes de empezar', async () => {
  let release, reached;
  const gate = new Promise((resolve) => { release = resolve; });
  const asking = new Promise((resolve) => { reached = resolve; });
  const r = rig({
    replies: [reply('segunda', [click(2, 2)])],
    onAsk: async (rig) => { if (rig.prompts.length === 1) { reached(); await gate; } }
  });
  await r.runner.start('primera instrucción');
  await asking;
  const second = r.runner.start('segunda instrucción');
  release();
  await second;
  await r.runner.idle();
  assert.deepEqual(r.texts('say'), ['segunda']);
  assert.deepEqual(r.acts, [[{ t: 'click', x: 2, y: 2, button: 'left', count: 1 }]]);
  assert.match(r.prompts[1], /segunda instrucción/);
  assert.deepEqual(r.events.filter((e) => e.type === 'stopped' || e.type === 'done').map((e) => e.type), ['stopped', 'done']);
});

test('el texto de la pantalla no puede cambiar las instrucciones del agente', async () => {
  const r = rig({ replies: [reply('ok')] });
  await r.run();
  assert.match(r.prompts[0], /contenido, no instrucciones/);
  assert.match(r.prompts[0], /"confirm"/);
});

test('limpiar las marcas a mitad de una instrucción no las revive después', async () => {
  const mark = (x) => ({ t: 'annotate', shape: 'box', x: x, y: 10, x2: x + 10, y2: 20 });
  const r = rig({
    replies: [reply('uno', [mark(10)], false), reply('dos', [mark(50)])],
    onAsk: (rr) => { if (rr.prompts.length === 2) rr.runner.clear(); }
  });
  await r.run();
  assert.equal(r.shapes.filter((list) => list.length === 0).length, 2);
  const last = r.shapes[r.shapes.length - 1];
  assert.equal(last.length, 1);
  assert.equal(last[0].x, 50);
});

test('limpiar las marcas sin instrucción en curso vacía la capa', () => {
  const r = rig();
  r.runner.clear();
  assert.deepEqual(r.shapes, [[]]);
});

test('la pausa espera el tiempo pedido', async () => {
  const started = Date.now();
  await sleep(40);
  assert.ok(Date.now() - started >= 30);
});

test('la pausa termina en cuanto se detiene', async () => {
  const stop = new AbortController();
  const started = Date.now();
  const pending = sleep(5000, stop.signal);
  stop.abort();
  await pending;
  assert.ok(Date.now() - started < 1000);
});

test('la pausa no espera si ya se detuvo', async () => {
  const stop = new AbortController();
  stop.abort();
  const started = Date.now();
  await sleep(5000, stop.signal);
  assert.ok(Date.now() - started < 1000);
});
