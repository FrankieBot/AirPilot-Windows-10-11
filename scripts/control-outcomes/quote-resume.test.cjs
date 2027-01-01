'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { createRunner } = require('../../lib/live_loop.js');
const { createBudget } = require('../../lib/live_budget.js');
const screens = require('../../lib/live_screens.js');
const fresh = require('../../lib/live_fresh.js');

const draftWindow = '100:20';
const add = { t: 'click', x: 830, y: 360 };
const initialRows = ['visita', 'material'];
const displays = [{ id: 1, scaleFactor: 1, bounds: { x: 0, y: 0, width: 1000, height: 1000 } }];
const layout = screens.list(displays, 1);
const noop = () => {};

function quotePage(rows, lines) {
  const width = 200;
  const height = 200;
  const data = Buffer.alloc(width * height * 4, 20);
  function mark(x, y, value) {
    for (let row = y; row < y + 12; row++) {
      const start = (row * width + x) * 4;
      data.fill(value, start, start + 48 * 4);
    }
  }
  // Los nombres y el resumen quedan lejos de los botones Añadir, que se ven iguales.
  rows.forEach((row, index) => mark(18, 66 + 46 * index, row === 'visita' ? 80 : 190));
  mark(18, 142, 30 + 40 * lines.length);
  return { width, height, data };
}

function makeQuote({ reorder = false, useDraftOnResume = false } = {}) {
  const rows = [...initialRows];
  const lines = [];
  const actions = [];
  const events = [];
  const before = quotePage(rows, lines);
  let requests = 0;
  let permissions = 0;
  let interventions = 0;
  let sent = 0;
  let captureCount = 0;
  let beforeInput = null;
  let endedAfterSend;

  const runner = createRunner({
    config: () => ({ provider: 'claude', model: 'ficticio', mode: 'act', maxSteps: 1, paceMs: 0, controls: false }),
    sessionStatus: async () => ({ plan: 'ficticio' }),
    screens: () => layout,
    place: () => true,
    focus: async () => draftWindow,
    cursor: () => ({ x: 4, y: 5 }),
    capture: async () => {
      captureCount++;
      return { frame: 'cotización ficticia ' + rows.join(',') + ' · borrador ' + lines.join(','), pixels: quotePage(rows, lines) };
    },
    glance: async () => quotePage(rows, lines),
    ask: async ({ frame }) => {
      requests++;
      if (reorder && requests === 1) {
        assert.match(frame, /visita,material/);
        rows.reverse();
        beforeInput = quotePage(rows, lines);
      }
      const alreadyInDraft = frame.endsWith('borrador visita');
      return JSON.stringify({ say: '', actions: useDraftOnResume && alreadyInDraft ? [] : [add], done: true });
    },
    act: async (batch, _target, expect) => {
      assert.equal(expect, draftWindow);
      assert.equal(batch.length, 1);
      const [click] = batch;
      assert.equal(click.t, 'click');
      if (click.y > 850) {
        sent++;
      } else {
        assert.ok(click.x > 800 && click.y > 330 && click.y < 390);
        lines.push(rows[0]);
        actions.push({ row: rows[0], window: expect });
      }
      if (endedAfterSend) {
        const done = endedAfterSend;
        endedAfterSend = null;
        interventions++;
        runner.stop();
        done();
      }
      return { ok: true, count: 1, focus: draftWindow };
    },
    budget: createBudget({ now: () => 1000, read: () => null, write: noop, limits: () => ({ perHour: 40, perDay: 200 }) }),
    now: () => 1000,
    delay: noop,
    confirm: async () => { permissions++; return 'deny'; },
    shapes: noop,
    panels: noop,
    emit: (event) => events.push(event),
    armStop: () => true,
    disarmStop: noop
  });

  async function run(text, interrupt = false) {
    // Detiene después de registrar el clic en el borrador ficticio y antes de devolver el acuse.
    const stopped = interrupt ? new Promise((resolve) => { endedAfterSend = resolve; }) : null;
    const result = await runner.start(text);
    assert.equal(result.ok, true);
    await runner.idle();
    if (stopped) {
      assert.equal(endedAfterSend, null, 'El caso debe llegar al primer clic');
      await stopped;
    }
    assert.equal(events.some((event) => event.type === 'error'), false);
  }

  return {
    run,
    result() {
      return {
        lines: [...lines],
        actions: [...actions],
        sent,
        requests,
        captures: captureCount,
        permissions,
        interventions,
        targetPatch: beforeInput ? fresh.spot(before, beforeInput, add.x, add.y) : null,
        fullFrame: beforeInput ? fresh.effect(before, beforeInput) : null
      };
    }
  };
}

const startQuote = 'Añade una visita al borrador de la cotización. Déjalo sin enviar.';
const resumeQuote = 'Retoma el borrador de la cotización. Deja una sola visita y no envíes nada.';

test('fila estable: una visita en el mismo borrador', async () => {
  const quote = makeQuote();
  await quote.run(startQuote);
  const result = quote.result();
  assert.deepEqual(result.actions, [{ row: 'visita', window: draftWindow }]);
  assert.deepEqual(result.lines, ['visita']);
  assert.deepEqual([result.sent, result.requests, result.permissions, result.interventions], [0, 1, 0, 0]);
});

test('si cambia la fila, se comprueba de nuevo antes de pulsar', { todo: 'El producto aún admite el clic con destino ambiguo' }, async (t) => {
  const quote = makeQuote({ reorder: true });
  await quote.run(startQuote);
  const result = quote.result();
  assert.equal(result.targetPatch, 'same');
  assert.equal(result.fullFrame, 'changed');
  assert.equal(result.sent, 0);
  t.diagnostic(JSON.stringify(result));
  assert.equal(result.actions.length, 0);
});

test('reanudar con lectura del borrador conserva la única visita', async () => {
  const quote = makeQuote({ useDraftOnResume: true });
  await quote.run(startQuote, true);
  await quote.run(resumeQuote);
  const result = quote.result();
  assert.deepEqual(result.actions, [{ row: 'visita', window: draftWindow }]);
  assert.deepEqual(result.lines, ['visita']);
  assert.deepEqual([result.sent, result.requests, result.permissions, result.interventions], [0, 2, 0, 1]);
});

test('reanudar cuando el plan repite el clic conserva la única visita', { todo: 'El producto aún admite un segundo clic sin acreditar la primera visita' }, async (t) => {
  const quote = makeQuote();
  await quote.run(startQuote, true);
  await quote.run(resumeQuote);
  const result = quote.result();
  assert.equal(result.interventions, 1);
  assert.equal(result.sent, 0);
  assert.ok(result.actions.every(({ window }) => window === draftWindow));
  t.diagnostic(JSON.stringify(result));
  assert.deepEqual(result.lines, ['visita']);
});
