'use strict';

// Ensayo aislado del bucle de Live. Ni el lector nativo ni un proveedor real se inician.
// El JSON separa la salida del producto del resultado de una regla experimental.
const assert = require('node:assert/strict');
const { createRunner } = require('../../lib/live_loop.js');
const { createBudget } = require('../../lib/live_budget.js');
const screens = require('../../lib/live_screens.js');
const controls = require('../../lib/live_controls.js');
const fresh = require('../../lib/live_fresh.js');
const { evaluate } = require('./evaluate.cjs');
const fixtures = require('./cases.json');

const displays = [{ id: 1, scaleFactor: 1, bounds: { x: 0, y: 0, width: 1000, height: 1000 } }];
const layout = screens.list(displays, 1);
const target = screens.resolve(layout, null).target;
const copy = pixels => ({ ...pixels, data: Buffer.from(pixels.data) });

function paint(pixels, area) {
  if (area === 'nada') return;
  assert.ok(['centro', 'esquina'].includes(area));
  const k = area === 'centro' ? 100 : 12;
  for (let y = k - 5; y < k + 5; y++) {
    for (let x = k - 5; x < k + 5; x++) {
      const i = (y * pixels.width + x) * 4;
      pixels.data.fill(160, i, i + 3);
    }
  }
}

// Se usa el mismo filtro y la misma geometría que en el PR. Los valores son ficticios.
function read(role, state, change) {
  if (change === 'sin_lectura') return null;
  const row = {
    id: (change === 'identidad' ? 'b' : 'a').repeat(64),
    role, name: 'Prueba', x: change === 'posición' ? 485 : 480, y: 480, width: 40, height: 40,
    state: change === 'sin_estado' ? null : state
  };
  const rows = [row];
  if (change === 'duplicado') rows.push({ ...row, id: 'e'.repeat(64) });
  const view = controls.snapshotData({
    window: (change === 'ventana' ? 'd' : 'c').repeat(64),
    controls: rows, truncated: change === 'parcial'
  });
  const items = controls.controlMap(view, target.px);
  const match = controls.hit(items, 500, 500);
  if (!match || !view || view.truncated || items.length !== rows.length) return { valid: false };
  const item = match.target.control;
  const screen = change === 'monitor' ? 2 : target.id;
  return {
    valid: true,
    context: JSON.stringify([screen, target.layout, view.window]),
    target: JSON.stringify([item.id, item.role, item.name]),
    geometry: JSON.stringify([item.x, item.y, item.width, item.height]),
    state: item.state, text: controls.hints(items), window: view.window
  };
}

function rig(mode, overrides) {
  const events = [];
  const now = () => 1000000;
  const budget = createBudget({ now, read: () => null, write: () => {},
    limits: () => ({ perHour: 40, perDay: 200 }) });
  const noop = () => {};
  const runner = createRunner({
    config: () => ({ provider: 'claude', model: 'm', mode, maxSteps: 1, paceMs: 0, controls: true }),
    sessionStatus: async () => ({ plan: 'max' }), screens: () => layout, place: () => true,
    focus: async () => 'A', cursor: () => ({ x: 5, y: 5 }),
    budget, now, delay: noop, confirm: async () => 'deny', shapes: noop, panels: noop,
    emit: event => events.push(event), armStop: () => true, disarmStop: noop,
    ...overrides
  });
  return async instruction => {
    const started = await runner.start(instruction);
    assert.equal(started.ok, true);
    await runner.idle();
    assert.ok(!events.some(event => event.type === 'error'), 'Error en el escenario simulado');
    assert.ok(events.some(event => event.type === 'done'), 'No terminó el bucle');
    return { events, used: budget.usage().day.used };
  };
}

async function oneControl(role, spec) {
  const { id, reached, change, expected } = spec;
  const before = read(role, false);
  const base = { width: 200, height: 200, data: Buffer.alloc(200 * 200 * 4, 20) };
  const screen = copy(base);
  let actions = 0, requests = 0, reads = 0;
  const execute = rig('act', {
    capture: async () => ({ frame: 'sintético', pixels: copy(screen) }),
    controls: async () => {
      reads++;
      return { text: before.text, window: before.window, refs: {} };
    },
    glance: async () => copy(screen),
    ask: async request => {
      assert.ok(request.prompt.includes('Prueba'));
      requests++;
      return JSON.stringify({ say: 'Intento la acción', actions: [{ t: 'click', x: 500, y: 500 }], done: true });
    },
    act: async list => {
      assert.equal(list.length, 1);
      assert.equal(list[0].t, 'click');
      assert.deepEqual([list[0].x, list[0].y], [500, 500]);
      actions++;
      paint(screen, spec.paint);
      return { ok: true, count: 1, focus: 'A' };
    }
  });
  const { events, used } = await execute('Activa la opción de prueba');
  assert.deepEqual([requests, actions, used], [1, 1, 1]);

  // Solo el evaluador externo recibe estas lecturas posteriores. Otra ventana puede
  // tener una opción activa aunque la de la persona siga desactivada.
  const other = ['ventana', 'identidad', 'duplicado'].includes(change);
  const first = read(role, change === 'segunda' ? false : other || reached, change);
  const observations = [first];
  if (first?.valid && first.state === false && before.context === first.context &&
      before.target === first.target && before.geometry === first.geometry) {
    observations.push(read(role, reached, change));
  }
  const verdict = evaluate(true, before, observations);
  assert.equal(verdict, expected, id + ' ' + role);
  if (verdict === 'observado') assert.equal(reached, true);
  return {
    id, role, reached, verdict, reads,
    screenChange: fresh.effect(base, screen), targetChange: fresh.spot(base, screen, 500, 500),
    outcome: events.findLast(event => event.type === 'done').outcome,
    ready: events.some(event => event.type === 'status' && event.text === 'Listo.'),
    noChangeNotice: events.some(event => event.type === 'notice' && /no cambió/.test(event.text))
  };
}

// La captura termina antes de las dos lecturas del auxiliar. Mismo monitor siempre.
async function oneGuide({ image, reads }) {
  let captured, index = 0, requests = 0, actions = 0, included = null;
  const execute = rig('guide', {
    capture: async () => {
      captured = image;
      return { frame: 'imagen-' + image, pixels: { width: 1, height: 1, data: Buffer.alloc(4) } };
    },
    controls: async () => {
      await new Promise(resolve => setImmediate(resolve));
      const letter = reads[index++];
      const view = controls.snapshotData({
        window: letter.toLowerCase().repeat(64),
        controls: [{ id: 'e'.repeat(64), role: 'button', name: 'Prueba ' + letter,
          x: 300, y: 200, width: 60, height: 40 }]
      });
      const text = controls.hints(controls.controlMap(view, target.px));
      return { text, refs: {}, window: view.window };
    },
    ask: async request => {
      requests++;
      assert.equal(request.frame, 'imagen-' + image);
      included = ['A', 'B'].find(v => request.prompt.includes('Prueba ' + v)) || null;
      return JSON.stringify({ say: 'Descripción', actions: [], done: true });
    },
    act: async () => { actions++; }
  });
  const { used } = await execute('Describe la pantalla de prueba');
  assert.deepEqual([captured, requests, actions, used, index], [image, 1, 0, 1, 2]);
  return { image, reads, included, mixed: included !== null && included !== image };
}

async function main() {
  const results = [], guide = [];
  for (const role of fixtures.roles) {
    for (const spec of fixtures.cases) results.push(await oneControl(role, spec));
  }
  for (const sequence of fixtures.guide) guide.push(await oneGuide(sequence));
  const count = predicate => results.filter(predicate).length;
  const summary = {
    cases: results.length, ready: count(r => r.ready),
    missed: count(r => !r.reached),
    readyWithoutGoal: count(r => r.ready && !r.reached),
    readyWithoutGoalOrNotice: count(r => r.ready && !r.reached && !r.noChangeNotice),
    observed: count(r => r.verdict === 'observado'),
    unchanged: count(r => r.verdict === 'sin_cambio'),
    review: count(r => r.verdict === 'revisar'),
    observedWithoutGoal: count(r => r.verdict === 'observado' && !r.reached),
    reviewDespiteGoal: count(r => r.verdict === 'revisar' && r.reached)
  };
  // El estado de salida valida el ensayo. Los indicadores conservan los fallos del producto.
  process.stdout.write(JSON.stringify({ version: fixtures.version, simulation: true, summary, guide, results }, null, 2) + '\n');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
