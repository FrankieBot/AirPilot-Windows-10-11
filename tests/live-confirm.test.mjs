import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createConfirm, CONFIRM_KEY } = require('../lib/live_confirm.js');
const policy = require('../lib/live_policy.js');

// Teclas y relojes de mentira: nada de esto toca el teclado real.
function rig(options = {}) {
  const r = { shown: [], keys: new Map(), timers: [] };
  r.confirm = createConfirm({
    show: (view) => r.shown.push(view),
    registerKey: (key, press) => {
      if (options.keyThrows) throw new Error('ocupada');
      if (options.keyTaken) return false;
      r.keys.set(key, press);
      return true;
    },
    unregisterKey: (key) => r.keys.delete(key),
    setTimer: (fire, ms) => { const timer = { fire, ms, cleared: false }; r.timers.push(timer); return timer; },
    clearTimer: (timer) => { if (timer) timer.cleared = true; }
  });
  r.view = () => r.shown[r.shown.length - 1];
  return r;
}
const request = (extra) => Object.assign({ kind: 'action', title: 'Tecla Win+R', reason: 'Abre una función del sistema.', detail: '', seconds: 16 }, extra);

test('muestra la pregunta y reserva F8 solo mientras espera', async () => {
  const r = rig();
  assert.equal(CONFIRM_KEY, 'F8');
  assert.equal(r.confirm.pending(), false);
  const answer = r.confirm.ask(request());
  assert.equal(r.confirm.pending(), true);
  assert.deepEqual(r.view(), { id: 1, kind: 'action', title: 'Tecla Win+R', reason: 'Abre una función del sistema.', detail: '', seconds: 16, key: true });
  assert.deepEqual([...r.keys.keys()], ['F8']);
  assert.equal(r.timers[0].ms, 16000);
  r.keys.get('F8')();
  assert.equal(await answer, 'allow');
  assert.equal(r.keys.size, 0);
  assert.equal(r.view(), null);
  assert.equal(r.timers[0].cleared, true);
  assert.equal(r.confirm.pending(), false);
});

test('la ventana puede permitir o negar con el número de la pregunta', async () => {
  const r = rig();
  const first = r.confirm.ask(request());
  assert.equal(r.confirm.answer(r.view().id, true), true);
  assert.equal(await first, 'allow');
  const second = r.confirm.ask(request());
  assert.equal(r.view().id, 2);
  assert.equal(r.confirm.answer(2, false), true);
  assert.equal(await second, 'deny');
});

test('una respuesta para otra pregunta no cuenta', async () => {
  const r = rig();
  const first = r.confirm.ask(request());
  r.confirm.answer(1, true);
  await first;
  const second = r.confirm.ask(request({ title: 'Tecla Alt+F4' }));
  assert.equal(r.confirm.answer(1, true), false);
  assert.equal(r.confirm.answer(undefined, true), false);
  assert.equal(r.confirm.pending(), true);
  r.confirm.answer(2, false);
  assert.equal(await second, 'deny');
});

test('un F8 que llega tarde no aprueba la pregunta siguiente', async () => {
  const r = rig();
  const first = r.confirm.ask(request());
  const lateKey = r.keys.get('F8');
  r.timers[0].fire();
  assert.equal(await first, 'timeout');
  const second = r.confirm.ask(request({ title: 'Tecla Alt+F4' }));
  lateKey();
  assert.equal(r.confirm.pending(), true);
  r.confirm.answer(r.view().id, false);
  assert.equal(await second, 'deny');
});

test('si nadie contesta, vence y no permite', async () => {
  const r = rig();
  const answer = r.confirm.ask(request({ seconds: 20 }));
  assert.equal(r.timers[0].ms, 20000);
  r.timers[0].fire();
  assert.equal(await answer, 'timeout');
  assert.equal(r.keys.size, 0);
  assert.equal(r.view(), null);
});

test('detener cancela la pregunta y suelta F8', async () => {
  const r = rig();
  const stop = new AbortController();
  const answer = r.confirm.ask(request(), stop.signal);
  stop.abort();
  assert.equal(await answer, 'stopped');
  assert.equal(r.keys.size, 0);
  assert.equal(r.timers[0].cleared, true);
  assert.equal(r.view(), null);
});

test('si ya se detuvo, ni pregunta ni reserva la tecla', async () => {
  const r = rig();
  const stop = new AbortController();
  stop.abort();
  assert.equal(await r.confirm.ask(request(), stop.signal), 'stopped');
  assert.equal(r.shown.length, 0);
  assert.equal(r.keys.size, 0);
  assert.equal(r.timers.length, 0);
});

test('si F8 está ocupada, avisa y la ventana sigue pudiendo contestar', async () => {
  for (const options of [{ keyTaken: true }, { keyThrows: true }]) {
    const r = rig(options);
    const answer = r.confirm.ask(request());
    assert.equal(r.view().key, false);
    r.confirm.answer(r.view().id, true);
    assert.equal(await answer, 'allow');
  }
});

test('una pregunta nueva cierra la anterior sin permitirla', async () => {
  const r = rig();
  const first = r.confirm.ask(request());
  const second = r.confirm.ask(request({ title: 'Tecla Alt+F4' }));
  assert.equal(await first, 'deny');
  assert.equal(r.view().title, 'Tecla Alt+F4');
  assert.deepEqual([...r.keys.keys()], ['F8']);
  r.keys.get('F8')();
  assert.equal(await second, 'allow');
});

test('limpia y recorta lo que se muestra, y acota el plazo', async () => {
  const r = rig();
  r.confirm.ask({ kind: 'raro', title: 'T\u0000ítulo ' + 'a'.repeat(300), reason: 'r'.repeat(900), detail: 'línea 1\nlínea 2\u0007' + 'd'.repeat(900), seconds: 9999 });
  const view = r.view();
  assert.equal(view.kind, 'action');
  assert.ok(view.title.startsWith('Título a'));
  assert.equal(view.title.length, 120);
  assert.equal(view.reason.length, 300);
  assert.ok(view.detail.startsWith('línea 1\nlínea 2d'));
  assert.equal(view.detail.length, 600);
  assert.equal(view.seconds, 60);
  r.confirm.answer(view.id, false);
  r.confirm.ask({ title: 'x' });
  assert.equal(r.view().seconds, 16);
  assert.equal(r.view().reason, '');
});

// Las reglas arman el motivo y el detalle; la tarjeta los recorta a 300 y 600 caracteres. Lo más largo que arman cabe entero.
test('la tarjeta enseña enteros el motivo y el detalle más largos que arman las reglas de Live', () => {
  const screen = { x: 0, y: 0, w: 1920, h: 1080 };
  const typed = (text) => policy.normalize([{ t: 'type', text }], screen).items[0];
  const state = policy.newState();
  policy.track(state, typed('a'.repeat(500)));
  // Lo pendiente que acaba en una etiqueta: la primera línea de lo que se escriba detrás es su valor.
  const labelled = policy.newState();
  policy.track(labelled, typed('a'.repeat(480) + ' clave='));
  const cases = [[state, { t: 'key', keys: 'enter' }], [state, { t: 'key', keys: 'ctrl+win+enter' }],
    [state, typed('x'.repeat(249) + '\n' + 'y'.repeat(250))], [state, typed('clave: perroazul42\n' + 'y'.repeat(400))],
    [labelled, typed('DEMO\n' + 'y'.repeat(400))]];
  const reasons = new Set();
  for (const [pending, item] of cases) {
    const ruling = policy.classify(item, pending);
    assert.equal(ruling.verdict, 'confirm');
    const title = ruling.label || policy.describe(item);
    const r = rig();
    r.confirm.ask(request({ title: title, reason: ruling.reason, detail: ruling.detail || '' }));
    assert.equal(r.view().title, title, JSON.stringify(item).slice(0, 60));
    assert.equal(r.view().reason, ruling.reason, JSON.stringify(item).slice(0, 60));
    assert.equal(r.view().detail, ruling.detail || '', JSON.stringify(item).slice(0, 60));
    reasons.add(ruling.reason);
  }
  assert.equal(reasons.size, cases.length, 'cada caso trae un motivo distinto');
});

test('la pregunta por la pantalla llega a la ventana con su propio tipo', () => {
  const r = rig();
  r.confirm.ask(request({ kind: 'screen', title: '¿En cuál pantalla trabajo?' }));
  assert.equal(r.view().kind, 'screen');
});

test('la pregunta por seguir mirando llega a la ventana con su propio tipo', () => {
  const r = rig();
  r.confirm.ask(request({ kind: 'watch', title: '¿Sigo mirando la pantalla?' }));
  assert.equal(r.view().kind, 'watch');
});
