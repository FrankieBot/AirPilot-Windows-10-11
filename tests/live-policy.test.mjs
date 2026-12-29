import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const policy = require('../lib/live_policy.js');
const { SYSTEM } = require('../lib/live_loop.js');
// El mismo archivo lo lee tests/test_live_actions.py: es el contrato con el ejecutor.
const contract = JSON.parse(readFileSync(new URL('./live-contract.json', import.meta.url), 'utf8'));

const SCREEN = { x: 0, y: 0, w: 1920, h: 1080 };
const key = (keys) => ({ t: 'key', keys });
const verdict = (item, state) => policy.classify(item, state || policy.newState()).verdict;

test('convierte coordenadas normalizadas a píxeles de la pantalla', () => {
  const { items } = policy.normalize([{ t: 'click', x: 500, y: 500 }, { t: 'move', x: 1000, y: 0 }], SCREEN);
  assert.deepEqual(items[0], { t: 'click', x: 960, y: 540, nx: 500, ny: 500, button: 'left', count: 1 });
  assert.deepEqual(items[1], { t: 'move', x: 1919, y: 0, nx: 1000, ny: 0 });
});

test('el borde de una pantalla nunca cae en la pantalla vecina', () => {
  for (const { screen, model, px } of contract.pointer.cases) {
    const { items } = policy.normalize([{ t: 'click', x: model[0], y: model[1] }], screen);
    assert.deepEqual([items[0].x, items[0].y], px, JSON.stringify(screen) + ' ' + model);
    assert.ok(px[0] >= screen.x && px[0] < screen.x + screen.w && px[1] >= screen.y && px[1] < screen.y + screen.h);
    assert.deepEqual(policy.toExecutor(items[0]), [{ t: 'click', x: px[0], y: px[1], button: 'left', count: 1 }]);
  }
});

test('respeta el origen de la pantalla y recorta lo que se sale', () => {
  const left = { x: -1920, y: 0, w: 1920, h: 1080 };
  const { items } = policy.normalize([{ t: 'click', x: 250, y: 500 }, { t: 'click', x: 5000, y: -40, button: 'right', count: 2 }], left);
  assert.deepEqual([items[0].x, items[0].y], [-1440, 540]);
  assert.deepEqual(items[1], { t: 'click', x: -1, y: 0, nx: 1000, ny: 0, button: 'right', count: 2 });
});

test('descarta acciones desconocidas, incompletas o que no son objetos', () => {
  const raw = [null, 'click', { t: 'click', x: 'a', y: 3 }, { t: 'shell', cmd: 'dir' }, { t: 'type', text: '' },
    { t: 'scroll', dy: 0 }, { t: 'wait', ms: 0 }, { t: 'key', keys: 'ctrl+ñ' }];
  const out = policy.normalize(raw, SCREEN);
  assert.deepEqual(out.items, []);
  assert.equal(out.dropped, raw.length);
});

test('normalize tolera una respuesta sin lista de acciones', () => {
  assert.deepEqual(policy.normalize(undefined, SCREEN), { items: [], dropped: 0 });
  assert.deepEqual(policy.normalize('click', SCREEN), { items: [], dropped: 0 });
});

test('limita el lote a doce acciones', () => {
  const raw = Array.from({ length: 30 }, () => ({ t: 'wait', ms: 10 }));
  const out = policy.normalize(raw, SCREEN);
  assert.equal(out.items.length, 12);
  assert.equal(out.dropped, 18);
});

test('un texto con saltos de línea se ejecuta como escribir y Enter', () => {
  const { items } = policy.normalize([{ t: 'type', text: 'hola\r\nmundo\n' }], SCREEN);
  assert.deepEqual(items, [{ t: 'type', text: 'hola\nmundo\n' }]);
  assert.deepEqual(policy.toExecutor(items[0]), [{ t: 'type', text: 'hola' }, { t: 'key', keys: 'enter' },
    { t: 'type', text: 'mundo' }, { t: 'key', keys: 'enter' }]);
});

test('un texto con saltos de línea pide una sola confirmación con el texto completo', () => {
  const state = policy.newState();
  const item = policy.normalize([{ t: 'type', text: 'uno\ndos' }], SCREEN).items[0];
  const result = policy.classify(item, state);
  assert.equal(result.verdict, 'confirm');
  assert.equal(result.detail, 'uno\ndos');
  policy.track(state, item);
  assert.equal(policy.classify(key('enter'), state).detail, 'dos');
});

test('limita a veinte los Enter de un mismo texto', () => {
  const item = policy.normalize([{ t: 'type', text: 'a\n'.repeat(60) }], SCREEN).items[0];
  assert.equal(policy.toExecutor(item).filter((a) => a.t === 'key').length, 20);
});

test('quita caracteres de control del texto y limita su largo', () => {
  const { items } = policy.normalize([{ t: 'type', text: 'a\u0000b\u001bc\u007f' + 'x'.repeat(900) }], SCREEN);
  assert.equal(items.length, 1);
  assert.equal(items[0].text.length, 500);
  assert.ok(items[0].text.startsWith('abcx'));
});

test('recorta el desplazamiento y la espera a sus límites', () => {
  const { items } = policy.normalize([{ t: 'scroll', dy: -900 }, { t: 'wait', ms: 99999 }], SCREEN);
  assert.deepEqual(items, [{ t: 'scroll', dy: -10 }, { t: 'wait', ms: 3000 }]);
});

test('el desplazamiento se mide en muescas, del modelo al ejecutor', () => {
  assert.equal(policy.MAX_SCROLL, contract.scroll.maxNotches);
  for (const { model, executor } of contract.scroll.cases) {
    const { items } = policy.normalize([{ t: 'scroll', dy: model }], SCREEN);
    assert.deepEqual(items, [{ t: 'scroll', dy: executor }], String(model));
    assert.deepEqual(policy.toExecutor(items[0]), [{ t: 'scroll', dy: executor }]);
  }
  for (const model of contract.scroll.dropped) {
    assert.deepEqual(policy.normalize([{ t: 'scroll', dy: model }], SCREEN), { items: [], dropped: 1 }, String(model));
  }
});

test('lo que se le dice al modelo sobre el desplazamiento es lo que se ejecuta', () => {
  const line = SYSTEM.split('\n').find((text) => text.includes('"t":"scroll"'));
  assert.match(line, /muescas/);
  assert.match(line, new RegExp('entre -' + contract.scroll.maxNotches + ' y ' + contract.scroll.maxNotches + '\\b'));
  assert.doesNotMatch(SYSTEM, /120/);
});

test('conserva el orden de anotaciones y acciones', () => {
  const { items } = policy.normalize([
    { t: 'annotate', shape: 'box', x: 10, y: 20, x2: 30, y2: 40, text: '<b>Aquí</b>' },
    { t: 'click', x: 1, y: 1 },
    { t: 'annotations_clear' }
  ], SCREEN);
  assert.deepEqual(items.map((i) => i.t), ['annotate', 'click', 'annotations_clear']);
  assert.deepEqual(items[0].shape, { shape: 'box', x: 10, y: 20, x2: 30, y2: 40, text: '<b>Aquí</b>' });
});

test('reconoce combinaciones de teclas y sus alias', () => {
  assert.equal(policy.parseKeys('Ctrl+S').canonical, 'ctrl+s');
  assert.equal(policy.parseKeys(' control + shift + escape ').canonical, 'ctrl+shift+esc');
  assert.equal(policy.parseKeys('meta r').canonical, 'win+r');
  assert.equal(policy.parseKeys('shift+del').canonical, 'shift+delete');
  assert.equal(policy.parseKeys('alt+F4').canonical, 'alt+f4');
  assert.deepEqual(policy.parseKeys('win'), { mods: ['win'], key: '', canonical: 'win' });
});

test('rechaza teclas que el ejecutor no conoce', () => {
  for (const bad of ['', '   ', 'ctrl+ñ', 'f13', 'f0', 'a b', 'ctrl+a ctrl+c', 'enter;calc', 'x'.repeat(41), null, 7]) {
    assert.equal(policy.parseKeys(bad), null, String(bad));
  }
});

test('F8 sola queda reservada para dar permiso', () => {
  const result = policy.classify(key('f8'), policy.newState());
  assert.equal(result.verdict, 'block');
  assert.match(result.reason, /F8/);
  assert.equal(verdict(key('F8')), 'block');
  assert.equal(verdict(key('shift+f8')), 'allow');
  assert.equal(verdict(key('f7')), 'allow');
});

test('Esc sola queda reservada para la persona', () => {
  const result = policy.classify(key('esc'), policy.newState());
  assert.equal(result.verdict, 'block');
  assert.match(result.reason, /Esc/);
  assert.equal(verdict(policy.normalize([key('Escape')], SCREEN).items[0]), 'block');
});

test('pide confirmación para atajos del sistema', () => {
  for (const combo of ['win+r', 'win', 'win+e', 'ctrl+esc', 'ctrl+shift+esc', 'alt+space', 'alt+esc']) {
    assert.equal(verdict(key(combo)), 'confirm', combo);
  }
});

test('pide confirmación para cerrar o borrar', () => {
  for (const combo of ['alt+f4', 'ctrl+w', 'ctrl+f4', 'ctrl+shift+w', 'ctrl+q', 'delete', 'shift+delete', 'ctrl+delete']) {
    assert.equal(verdict(key(combo)), 'confirm', combo);
  }
});

test('deja pasar teclas de edición y navegación', () => {
  for (const combo of ['ctrl+s', 'ctrl+c', 'ctrl+v', 'tab', 'backspace', 'alt+tab', 'f5', 'down', 'pagedown', 'enter', 'ctrl+z']) {
    assert.equal(verdict(key(combo)), 'allow', combo);
  }
});

test('mover, hacer clic, escribir, desplazar y esperar pasan sin confirmación', () => {
  const { items } = policy.normalize([{ t: 'move', x: 1, y: 1 }, { t: 'click', x: 1, y: 1 }, { t: 'type', text: 'hola' },
    { t: 'scroll', dy: 3 }, { t: 'wait', ms: 50 }], SCREEN);
  for (const item of items) assert.equal(verdict(item), 'allow', item.t);
});

test('Enter después de escribir pide confirmación y muestra el texto', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'shutdown /s' });
  const result = policy.classify(key('enter'), state);
  assert.equal(result.verdict, 'confirm');
  assert.equal(result.detail, 'shutdown /s');
  assert.equal(policy.classify(key('ctrl+enter'), state).verdict, 'confirm');
});

test('después de Enter el texto pendiente se olvida', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'hola' });
  policy.track(state, key('tab'));
  assert.equal(policy.classify(key('enter'), state).verdict, 'confirm');
  policy.track(state, key('enter'));
  assert.equal(policy.classify(key('enter'), state).verdict, 'allow');
});

test('Enter después de pegar pide confirmación aunque no se sepa qué se pegó', () => {
  const state = policy.newState();
  assert.equal(policy.classify(key('ctrl+v'), state).verdict, 'allow');
  policy.track(state, key('ctrl+v'));
  const result = policy.classify(key('enter'), state);
  assert.equal(result.verdict, 'confirm');
  assert.match(result.detail, /portapapeles/);
  policy.track(state, key('enter'));
  assert.equal(policy.classify(key('enter'), state).verdict, 'allow');
});

test('pegar después de escribir conserva lo escrito en la pregunta', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'del ' });
  policy.track(state, key('ctrl+v'));
  const result = policy.classify(key('enter'), state);
  assert.equal(result.verdict, 'confirm');
  assert.match(result.detail, /^del /);
  assert.match(result.detail, /portapapeles/);
});

// Lo pendiente puede venir de una instrucción anterior: la tarjeta no lo da por recién escrito ni habla del portapapeles de ahora.
test('la pregunta del Enter habla de lo escrito o pegado desde el último Enter de AirPilot, sea de ahora o de antes', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'hola' });
  const result = policy.classify(key('enter'), state);
  assert.match(result.reason, /escrito o pegado desde su último Enter/);
  assert.doesNotMatch(result.reason, /acaba de/);
});

test('la marca de lo pegado dice que algo se pegó, no lo que hay ahora en el portapapeles', () => {
  const state = policy.newState();
  policy.track(state, key('ctrl+v'));
  const result = policy.classify(key('enter'), state);
  assert.match(result.detail, /algo pegado del portapapeles/);
  assert.doesNotMatch(result.detail, /lo que haya/);
});

// Un texto de varias líneas va al ejecutor como varias acciones ('uno\ndos' es escribir «uno», Enter y escribir «dos»), y
// el ejecutor puede detenerse entre dos de ellas porque la ventana activa cambió. Estas son sus respuestas: que hizo el
// lote entero, o que se negó con `count` acciones ya hechas.
const done = (item) => ({ ok: true, count: policy.toExecutor(item).length, focus: 'W1' });
const refused = (count, code) => ({ ok: false, code: code || 'focus', count: count, error: 'La ventana activa cambió.' });
// Lo que enseñaría la tarjeta del Enter siguiente a un texto al que el ejecutor contestó así; null, si ese Enter no preguntaría.
const pendingAfter = (before, text, outcome) => {
  const state = policy.newState();
  if (before) policy.track(state, { t: 'type', text: before });
  const item = { t: 'type', text: text };
  policy.trackOutcome(state, item, typeof outcome === 'function' ? outcome(item) : outcome);
  const enter = policy.classify(key('enter'), state);
  return enter.verdict === 'confirm' ? enter.detail : null;
};

test('de un texto cortado tras su primera línea queda pendiente esa línea, no la última', () => {
  assert.equal(pendingAfter('', 'uno\ndos', refused(1)), 'uno');
});

test('un texto cortado justo después de uno de sus Enter no deja pendiente lo que venía detrás', () => {
  assert.equal(pendingAfter('', 'uno\ndos', refused(2)), null);
  assert.equal(pendingAfter('', 'uno\n\ndos', refused(2)), null);
  assert.equal(pendingAfter('', 'uno\n\ndos', refused(3)), null);
});

test('un texto que acababa en Enter y se cortó antes de pulsarlo deja su línea pendiente', () => {
  assert.equal(pendingAfter('', 'uno\n', refused(1)), 'uno');
  assert.equal(pendingAfter('', 'uno\ndos\n', refused(3)), 'dos');
});

// El mismo lote y la misma cuenta que comprueba la suite de Python del ejecutor (tests/live-contract.json).
test('el lote de un texto de varias líneas y la cuenta del ejecutor se leen como dice el contrato', () => {
  for (const { text, batch, count, pending } of contract.partial.cases) {
    assert.deepEqual(policy.toExecutor({ t: 'type', text: text }), batch, JSON.stringify(text));
    assert.equal(pendingAfter('', text, refused(count)), pending, JSON.stringify(text) + ' con ' + count);
  }
});

test('lo que ya estaba pendiente lo sigue estando hasta el primer Enter que sí llegó', () => {
  assert.equal(pendingAfter('cd ', 'uno\ndos', refused(1)), 'cd uno');
  assert.equal(pendingAfter('cd ', 'uno\ndos', refused(2)), null);
  assert.equal(pendingAfter('cd ', '\nuno', refused(1)), null);
});

test('si el ejecutor se negó sin hacer nada, lo pendiente no cambia', () => {
  // Los tres motivos con los que el ejecutor puede negarse ante un texto.
  for (const code of ['focus', 'self', 'review']) {
    assert.equal(pendingAfter('antes', 'uno\ndos', refused(0, code)), 'antes', code);
    assert.equal(pendingAfter('', 'uno\ndos', refused(0, code)), null, code);
  }
  // Y el de un clic que caería sobre una ventana de AirPilot.
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'antes' });
  policy.trackOutcome(state, { t: 'click', x: 1, y: 1, button: 'left', count: 1 }, refused(0, 'own'));
  assert.equal(policy.classify(key('enter'), state).detail, 'antes');
});

test('una tecla que el ejecutor no pulsó no cuenta: ni un Enter borra lo pendiente ni un pegado lo aumenta', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'hola' });
  policy.trackOutcome(state, key('enter'), refused(0));
  policy.trackOutcome(state, key('ctrl+v'), refused(0));
  for (const keys of ['a', '7', 'space', 'shift+a', 'ctrl+alt+q', 'ctrl+shift+v']) policy.trackOutcome(state, key(keys), refused(0));
  assert.equal(policy.classify(key('enter'), state).detail, 'hola');
});

test('si el ejecutor lo hizo todo, queda pendiente lo mismo que al anotar la acción entera', () => {
  for (const text of ['uno', 'uno\ndos', 'uno\n', '\nuno', 'uno\n\ndos', 'a\nb\nc']) {
    for (const before of ['', 'cd ']) {
      const whole = policy.newState();
      if (before) policy.track(whole, { t: 'type', text: before });
      policy.track(whole, { t: 'type', text: text });
      const enter = policy.classify(key('enter'), whole);
      assert.equal(pendingAfter(before, text, done), enter.verdict === 'confirm' ? enter.detail : null, JSON.stringify([before, text]));
    }
  }
});

test('lo pendiente de un texto cortado tampoco pasa de 500 caracteres', () => {
  const detail = pendingAfter('x'.repeat(490), 'y'.repeat(20) + '\nz', refused(1));
  assert.equal(detail.length, 500);
  assert.ok(detail.endsWith('y'.repeat(20)));
});

// Lo pendiente guarda como mucho 500 caracteres. Cuando no cabe entero, una marca dice dónde falta texto.
test('cuando lo pendiente no cabe entero queda su final, y una marca delante dice que falta texto', () => {
  const state = policy.newState();
  policy.track(state, typed('principio '));
  policy.track(state, typed('b'.repeat(500)));
  assert.equal(policy.classify(key('enter'), state).detail, '…' + 'b'.repeat(499));
  // Con más texto sigue en 500 caracteres y con una sola marca.
  policy.track(state, typed('fin'));
  assert.equal(policy.classify(key('enter'), state).detail, '…' + 'b'.repeat(496) + 'fin');
  // Lo que cabe justo no lleva marca.
  const exact = policy.newState();
  policy.track(exact, typed('c'.repeat(500)));
  assert.equal(policy.classify(key('enter'), exact).detail, 'c'.repeat(500));
});

// Hay respuestas que no dicen cuántas acciones llegaron: un error del propio ejecutor, sus 20 segundos agotados, una salida
// que no se entiende, o una cuenta que no puede ser (no es un número entero de acciones, o no es menor que el lote).
test('la respuesta del ejecutor se lee tal cual solo si dice que hizo el lote entero o que se negó', () => {
  const batch = policy.toExecutor({ t: 'type', text: 'hola' });
  const clear = [{ ok: true, count: 1, focus: 'W1' }, { ok: false, code: 'focus', count: 0, error: 'La ventana activa cambió.' },
    { ok: false, error: 'Tiempo agotado.' }];
  for (const answer of clear) assert.equal(policy.answered(batch, answer), answer);
  const unclear = [null, undefined, {}, { code: 'focus', count: 0 }, { ok: null, code: 'review', count: 0 }, { ok: 0, code: 'own' }, { ok: 'false', count: 0 },
    { ok: 1, count: 1 }, { ok: true }, { ok: true, count: 0 }, { ok: true, count: 2 }, { ok: true, count: '1' }];
  for (const answer of unclear) {
    const read = policy.answered(batch, answer);
    assert.equal(read.ok, false, JSON.stringify(answer));
    assert.ok(typeof read.error === 'string' && read.error, JSON.stringify(answer));
    assert.deepEqual(Object.keys(read).sort(), ['error', 'ok'], JSON.stringify(answer)); // ni código ni cuenta que seguir
  }
});

const FAILED = { ok: false, error: 'Tiempo agotado.' };
const UNKNOWN = {
  'un error sin cuenta': FAILED,
  'ninguna respuesta': null,
  'una respuesta vacía': {},
  'una cuenta escrita como texto': { ok: false, code: 'focus', count: '1', error: '' },
  'una cuenta con decimales': { ok: false, code: 'focus', count: 1.5, error: '' },
  'una cuenta negativa': { ok: false, code: 'focus', count: -1, error: '' },
  'una cuenta que no es un número': { ok: false, code: 'focus', count: NaN, error: '' },
  'una cuenta nula': { ok: false, code: 'focus', count: null, error: '' },
  'una cuenta igual al lote': { ok: false, code: 'focus', count: 3, error: '' }, // 'uno\ndos' son tres acciones
  'una cuenta mayor que el lote': { ok: false, code: 'focus', count: 99, error: '' },
  // Tampoco lo dice la que no es ninguna de las dos del ejecutor: ni «lo hice entero», con `ok` true y la cuenta del
  // lote, ni una negativa, con `ok` false. Los lotes de estas pruebas son de una acción o de tres.
  'un «ok» escrito como texto': { ok: 'false', count: 0, error: '' },
  'un «ok» que es un número': { ok: 1, count: 0 },
  'un «ok» escrito como texto y con la cuenta de un lote': { ok: 'true', count: 1 },
  'un lote hecho sin cuenta': { ok: true, focus: 'W1' },
  'un lote hecho con cuenta cero': { ok: true, count: 0, focus: 'W1' },
  'un lote hecho con una cuenta que no es la suya': { ok: true, count: 2, focus: 'W1' },
  'un lote hecho con la cuenta escrita como texto': { ok: true, count: '1', focus: 'W1' }
};

test('si el ejecutor no dice cuántas acciones hizo, el texto queda pendiente entero y ninguno de sus Enter se da por pulsado', () => {
  for (const [name, outcome] of Object.entries(UNKNOWN)) {
    assert.equal(pendingAfter('antes ', 'uno\ndos', outcome), 'antes uno\ndos', name);
    assert.equal(pendingAfter('', 'uno\ndos', outcome), 'uno\ndos', name);
    assert.equal(pendingAfter('', 'uno', outcome), 'uno', name);
  }
});

test('lo que quizá llegó no le quita el sitio a lo que consta que llegó: si no cabe, queda su principio y la marca detrás', () => {
  for (const [name, outcome] of Object.entries(UNKNOWN)) {
    const state = policy.newState();
    policy.track(state, typed('del *'));
    policy.trackOutcome(state, typed('a'.repeat(500)), outcome);
    assert.equal(policy.classify(key('enter'), state).detail, 'del *' + 'a'.repeat(494) + '…', name);
  }
});

test('lo que quizá llegó y cabe justo queda entero y sin marca', () => {
  const state = policy.newState();
  policy.track(state, typed('del *'));
  policy.trackOutcome(state, typed('a'.repeat(495)), FAILED);
  assert.equal(policy.classify(key('enter'), state).detail, 'del *' + 'a'.repeat(495));
});

test('si lo que consta ya llena lo pendiente, de un texto, un pegado o una tecla que quizá llegaron queda la marca, y su sitio sale de lo más antiguo', () => {
  for (const item of [typed('uno'), key('ctrl+v'), key('ctrl+shift+v'), key('a'), key('space')]) {
    const state = policy.newState();
    policy.track(state, typed('ab' + 'c'.repeat(497) + 'Z'));
    policy.trackOutcome(state, item, FAILED);
    // Lo último que consta, la «Z», sigue a la vista: de lo que consta nunca se pierde el final.
    assert.equal(policy.classify(key('enter'), state).detail, '…' + 'c'.repeat(497) + 'Z…', JSON.stringify(item));
    // Otra respuesta sin cuenta no quita nada más.
    policy.trackOutcome(state, item, FAILED);
    assert.equal(policy.classify(key('enter'), state).detail, '…' + 'c'.repeat(497) + 'Z…', JSON.stringify(item));
  }
});

test('si a lo que consta ya le faltaba el principio, tras lo que quizá llegó sigue con una sola marca delante', () => {
  const state = policy.newState();
  policy.track(state, typed('a'.repeat(500)));
  policy.track(state, typed('fin'));
  policy.trackOutcome(state, key('a'), FAILED);
  assert.equal(policy.classify(key('enter'), state).detail, '…' + 'a'.repeat(495) + 'fin…');
});

test('con un solo carácter libre, lo que consta queda entero y de lo que quizá llegó queda la marca', () => {
  const state = policy.newState();
  policy.track(state, typed('c'.repeat(498) + 'Z'));
  policy.trackOutcome(state, typed('uno'), FAILED);
  assert.equal(policy.classify(key('enter'), state).detail, 'c'.repeat(498) + 'Z…');
});

test('de un dato que parece secreto y quizá llegó no se enseña nada aunque casi no quede sitio', () => {
  const state = policy.newState();
  policy.track(state, typed('c'.repeat(490)));
  policy.trackOutcome(state, typed('clave: perroazul42'), FAILED);
  assert.equal(policy.classify(key('enter'), state).detail, 'c'.repeat(490) + HIDDEN.slice(0, 9) + '…');
});

test('si el ejecutor no dice si pulsó la tecla, un Enter no se da por enviado y un pegado se da por hecho', () => {
  for (const [name, outcome] of Object.entries(UNKNOWN)) {
    const state = policy.newState();
    policy.track(state, { t: 'type', text: 'hola' });
    policy.trackOutcome(state, key('enter'), outcome);
    assert.equal(policy.classify(key('enter'), state).detail, 'hola', name);
    policy.trackOutcome(state, key('ctrl+v'), outcome);
    const detail = policy.classify(key('enter'), state).detail;
    assert.match(detail, /^hola/, name);
    assert.match(detail, /portapapeles/, name);
  }
});

test('un clic, un movimiento o un desplazamiento no cambian lo pendiente, conteste lo que conteste el ejecutor', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'hola' });
  const pointer = policy.normalize([{ t: 'click', x: 10, y: 10 }, { t: 'move', x: 10, y: 10 }, { t: 'scroll', dy: 1 }], SCREEN).items;
  assert.equal(pointer.length, 3);
  for (const item of pointer) {
    for (const outcome of [done(item), refused(0, 'own'), ...Object.values(UNKNOWN)]) policy.trackOutcome(state, item, outcome);
  }
  assert.equal(policy.classify(key('enter'), state).detail, 'hola');
});

// Una tecla suelta también puede dejar texto en un campo. Lo que enseñaría la tarjeta del Enter siguiente a estas teclas;
// null, si ese Enter no preguntaría.
const pressed = (...names) => {
  const state = policy.newState();
  for (const name of names) policy.track(state, key(name));
  const enter = policy.classify(key('enter'), state);
  return enter.verdict === 'confirm' ? enter.detail : null;
};

test('una letra o un número pulsados como tecla quedan pendientes como si se hubieran escrito', () => {
  assert.equal(pressed('d', 'i', 'r'), 'dir');
  assert.equal(pressed('4', '2'), '42');
  assert.equal(pressed('A'), 'a'); // es la tecla, no la mayúscula
  const state = policy.newState();
  policy.trackOutcome(state, key('d'), done(key('d')));
  assert.deepEqual(policy.classify(key('enter'), state), {
    verdict: 'confirm',
    reason: 'Enter puede enviar o ejecutar lo que AirPilot haya escrito o pegado desde su último Enter.',
    detail: 'd'
  });
});

test('el espacio y las teclas con Shift o AltGr quedan con su nombre: lo que escriben no se ve o depende del teclado', () => {
  assert.equal(pressed('space'), '[space]');
  assert.equal(pressed('shift+space'), '[shift+space]');
  assert.equal(pressed('shift+a'), '[shift+a]');
  assert.equal(pressed('shift+8'), '[shift+8]');
  assert.equal(pressed('ctrl+alt+q'), '[ctrl+alt+q]');
  assert.equal(pressed('alt+ctrl+shift+2'), '[ctrl+alt+shift+2]');
  assert.equal(pressed('ctrl+alt+space'), '[ctrl+alt+space]');
  assert.equal(pressed('d', 'e', 'l', 'space', 'shift+8'), 'del[space][shift+8]');
});

test('un atajo o una tecla que no escribe no dejan nada pendiente', () => {
  const quiet = ['ctrl+a', 'ctrl+c', 'ctrl+shift+a', 'ctrl+1', 'ctrl+space', 'alt+f', 'alt+shift+a', 'alt+1', 'alt+space',
    'win+d', 'win+a', 'win+shift+s', 'ctrl+win+a', 'ctrl+alt+win+a', 'win+space', 'tab', 'shift+tab', 'ctrl+alt+tab',
    'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown', 'backspace', 'delete', 'shift+delete', 'ctrl+alt+delete',
    'f5', 'shift+f10', 'ctrl+alt+f5', 'printscreen', 'shift+esc'];
  for (const name of quiet) {
    assert.ok(policy.parseKeys(name), name);
    assert.equal(pressed(name), null, name);
  }
});

test('pegar sin formato cuenta como pegar', () => {
  assert.match(pressed('ctrl+shift+v'), /algo pegado del portapapeles/);
  assert.equal(pressed('ctrl+shift+v'), pressed('ctrl+v'));
  assert.equal(pressed('shift+ctrl+v'), pressed('ctrl+v'));
  assert.equal(pressed('alt+v'), null);
  assert.equal(pressed('shift+v'), '[shift+v]');
  assert.equal(pressed('ctrl+alt+v'), '[ctrl+alt+v]');
});

test('una tecla que escribe se suma a lo pendiente y no lo borra', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'uno' });
  policy.track(state, key('x'));
  policy.track(state, key('ctrl+shift+v'));
  policy.track(state, key('space'));
  assert.equal(policy.classify(key('enter'), state).detail, 'unox[algo pegado del portapapeles][space]');
});

test('una tecla o un pegado que consta que llegaron se quedan aunque no quepa todo: se pierde lo más antiguo', () => {
  const pasted = '[algo pegado del portapapeles]';
  for (const [keys, left] of [['a', 'a'], ['space', '[space]'], ['shift+a', '[shift+a]'], ['ctrl+v', pasted], ['ctrl+shift+v', pasted]]) {
    const state = policy.newState();
    policy.track(state, typed('c'.repeat(500)));
    policy.trackOutcome(state, key(keys), done(key(keys)));
    assert.equal(policy.classify(key('enter'), state).detail, '…' + 'c'.repeat(499 - left.length) + left, keys);
  }
});

test('si el ejecutor no dice si pulsó una tecla que escribe o un pegado sin formato, cuentan como quizá hechos', () => {
  for (const [name, outcome] of Object.entries(UNKNOWN)) {
    const state = policy.newState();
    policy.track(state, { t: 'type', text: 'hola' });
    for (const keys of ['a', 'space', 'tab', 'ctrl+a']) policy.trackOutcome(state, key(keys), outcome);
    assert.equal(policy.classify(key('enter'), state).detail, 'holaa[space]', name);
    policy.trackOutcome(state, key('ctrl+shift+v'), outcome);
    assert.equal(policy.classify(key('enter'), state).detail, 'holaa[space][algo pegado del portapapeles]', name);
  }
});

test('una acción que el modelo marca como delicada pide confirmación', () => {
  const { items } = policy.normalize([
    { t: 'click', x: 10, y: 10, confirm: 'Envía el correo a 40 personas' },
    { t: 'click', x: 10, y: 10, confirm: '   ' },
    { t: 'click', x: 10, y: 10, confirm: { a: 1 } },
    { t: 'type', text: 'hola', confirm: 'x'.repeat(400) }
  ], SCREEN);
  const first = policy.classify(items[0], policy.newState());
  assert.equal(first.verdict, 'confirm');
  assert.match(first.reason, /Envía el correo a 40 personas/);
  assert.equal(verdict(items[1]), 'allow');
  assert.equal(verdict(items[2]), 'allow');
  assert.equal(items[3].confirm.length, 120);
});

test('la marca del modelo no rebaja una regla fija', () => {
  const { items } = policy.normalize([{ t: 'key', keys: 'esc', confirm: 'cerrar el menú' }], SCREEN);
  assert.equal(verdict(items[0]), 'block');
});

const typed = (text) => policy.normalize([{ t: 'type', text }], SCREEN).items[0];
// Datos inventados con la forma de los reales: ninguno es una clave ni una tarjeta de nadie.
const SECRETS = [
  'sk-' + 'a1B2'.repeat(5), 'ghp_' + 'x9Y8'.repeat(5), 'github_pat_' + 'Ab12'.repeat(5), 'xoxb-1234-5678-' + 'abcd'.repeat(4),
  'AKIA' + 'ABCD1234'.repeat(2), 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.c2lnbmF0dXJlLWZpY3RpY2lh',
  'Authorization: Bearer abcdefghij0123456789', '-----BEGIN RSA PRIVATE KEY-----',
  'password: perro-azul-42', 'Contraseña = perroazul', 'clave: 1234abcd', 'api_key=abc123', 'PIN: 4321', 'cvv: 123',
  '4111 1111 1111 1111', '4111-1111-1111-1111', 'mi tarjeta es 5500005555555559 y vence en mayo',
  '123-45-6789', 'd41d8cd98f00b204e9800998ecf8427e', 'Zx9Qw3Er7Ty1Ui5Op2As4Df6Gh8Jk0Lz'
];
const ORDINARY = [
  'hola mundo', 'Reunión mañana a las 3:00 pm', '787-555-0100', '1234 5678 9012 3456', 'pedido 20261221-000123',
  'cambia la contraseña cuando puedas', 'la clave del éxito es la constancia', 'sk-', 'token', 'https://example.com/docs/guia-de-inicio-rapido-para-nuevos-usuarios-2026',
  'this-is-a-very-long-article-slug-2026-edition', 'Total: $1,234.56', 'autoclave: 121 grados', 'spin: 1200 rpm', 'C:\\Users\\Public\\Documents\\informe-final-2026.docx', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
];

test('un texto que parece una clave, un token o una tarjeta espera el permiso de la persona', () => {
  for (const text of SECRETS) {
    const ruling = policy.classify(typed(text), policy.newState());
    assert.equal(ruling.verdict, 'confirm', text);
    assert.match(ruling.reason, /clave|tarjeta/, text);
  }
});

test('el texto corriente se escribe sin preguntar', () => {
  for (const text of ORDINARY) assert.equal(verdict(typed(text)), 'allow', text);
});

test('un dato que parece secreto no se muestra entero en la pregunta, en el registro ni al pulsar Enter después', () => {
  for (const text of SECRETS) {
    const item = typed(text);
    const ruling = policy.classify(item, policy.newState());
    const label = policy.describe(item);
    assert.match(label, /parece secreto/, text);
    assert.match(label, new RegExp(text.length + ' caracteres'));
    const hidden = text.slice(6);
    for (const shown of [label, ruling.reason, ruling.detail || '']) assert.ok(!shown.includes(hidden), shown);
    const state = policy.newState();
    policy.track(state, item);
    const enter = policy.classify(key('enter'), state);
    assert.equal(enter.verdict, 'confirm');
    assert.ok(!enter.detail.includes(hidden), enter.detail);
    assert.match(enter.detail, /secreto/);
  }
});

test('lo que se le envía al ejecutor sigue siendo el texto real', () => {
  const item = typed(SECRETS[0]);
  assert.deepEqual(policy.toExecutor(item), [{ t: 'type', text: SECRETS[0] }]);
});

test('con varias líneas, un secreto manda sobre el aviso de los saltos de línea y no se muestra', () => {
  const ruling = policy.classify(typed('usuario\nclave: perroazul42\n'), policy.newState());
  assert.equal(ruling.verdict, 'confirm');
  assert.match(ruling.reason, /clave/);
  assert.ok(!(ruling.detail || '').includes('perroazul42'));
});

// Un texto que parece secreto se anota como cualquier otro, acción por acción; de sus líneas queda la marca y no el contenido.
const HIDDEN = '[un dato que parece secreto]';

test('de un texto que parece secreto no se enseña ninguna línea, llegue entero, a medias o sin saberse cuánto', () => {
  // El segundo solo se reconoce leído entero.
  for (const text of ['usuario\nclave: perroazul42\n', 'clave:\nperroazul42\nfin']) {
    const item = typed(text);
    const outcomes = [done(item), FAILED];
    for (let sent = 0; sent < policy.toExecutor(item).length; sent++) outcomes.push(refused(sent));
    for (const outcome of outcomes) {
      const state = policy.newState();
      policy.trackOutcome(state, item, outcome);
      const shown = policy.classify(key('enter'), state).detail || '';
      for (const line of text.split('\n').filter(Boolean)) assert.ok(!shown.includes(line), JSON.stringify([text, outcome, shown]));
      assert.ok(shown === '' || shown === HIDDEN, JSON.stringify([text, outcome, shown]));
    }
  }
});

test('de un texto que parece secreto queda pendiente la marca de lo que llegó y no se envió, como con cualquier otro texto', () => {
  const text = 'usuario\nclave: perroazul42';
  assert.equal(pendingAfter('', text, done), HIDDEN); // su última línea quedó escrita
  assert.equal(pendingAfter('', text + '\n', done), null); // su último Enter la envió
  assert.equal(pendingAfter('', text + '\n', refused(1)), HIDDEN);
  assert.equal(pendingAfter('', text + '\n', refused(2)), null);
  assert.equal(pendingAfter('', text + '\n', refused(3)), HIDDEN);
  assert.equal(pendingAfter('del *', 'x\nclave: perroazul42', refused(1)), 'del *' + HIDDEN);
  assert.equal(pendingAfter('del *', 'x\nclave: perroazul42', refused(2)), null); // el Enter que llegó envió lo anterior
  assert.equal(pendingAfter('del *', 'x\nclave: perroazul42', done), HIDDEN);
  assert.equal(pendingAfter('del *', 'x\nclave: perroazul42', FAILED), 'del *' + HIDDEN);
});

test('un dato que parece secreto se suma a lo que ya estaba pendiente, no lo sustituye', () => {
  assert.equal(pendingAfter('del *', SECRETS[0], done), 'del *' + HIDDEN);
  assert.equal(pendingAfter('del *', SECRETS[0], FAILED), 'del *' + HIDDEN);
});

// Un Enter no solo sale de la tecla Enter: lo pulsa cada salto de línea de un texto, y lo lleva un atajo como Win+Enter.
// Si hay algo pendiente, cualquiera de ellos puede enviarlo, así que su tarjeta también lo enseña.
const pendingThen = (item) => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'del *' });
  return policy.classify(item, state);
};

test('un texto de varias líneas con algo pendiente enseña delante lo pendiente, que su primer Enter también puede enviar', () => {
  const result = pendingThen(typed('uno\ndos'));
  assert.equal(result.verdict, 'confirm');
  assert.equal(result.detail, 'del *uno\ndos');
  assert.match(result.reason, /saltos de línea/);
  assert.match(result.reason, /escrito o pegado desde su último Enter/);
  // Sin nada pendiente, la tarjeta es la de siempre.
  const alone = policy.classify(typed('uno\ndos'), policy.newState());
  assert.equal(alone.detail, 'uno\ndos');
  assert.doesNotMatch(alone.reason, /desde su último Enter/);
});

test('si lo pendiente y el texto nuevo no caben juntos en la tarjeta, el texto nuevo va entero y de lo pendiente queda el final', () => {
  const state = policy.newState();
  policy.track(state, { t: 'type', text: 'a'.repeat(250) + 'b'.repeat(250) });
  const text = 'x'.repeat(249) + '\n' + 'y'.repeat(250);
  const result = policy.classify(typed(text), state);
  assert.equal(result.detail.length, 600);
  assert.ok(result.detail.endsWith(text));
  assert.equal(result.detail.slice(0, 100), '…' + 'b'.repeat(99));
  // Si caben, lo pendiente va entero y sin puntos suspensivos.
  const short = policy.classify(typed('x\ny'), state);
  assert.equal(short.detail, 'a'.repeat(250) + 'b'.repeat(250) + 'x\ny');
});

test('un texto de varias líneas que parece secreto, con algo pendiente, enseña lo pendiente y nunca el dato', () => {
  const result = pendingThen(typed('usuario\nclave: perroazul42'));
  assert.equal(result.verdict, 'confirm');
  assert.equal(result.detail, 'del *');
  assert.match(result.reason, /clave/);
  assert.match(result.reason, /saltos de línea/);
  assert.match(result.reason, /escrito o pegado desde su último Enter/);
  // Lo pendiente sale entero, sea corto o largo.
  const long = policy.newState();
  policy.track(long, typed('p'.repeat(300)));
  assert.equal(policy.classify(typed('usuario\nclave: perroazul42'), long).detail, 'p'.repeat(300));
  // Sin saltos de línea no hay Enter que envíe lo pendiente: la tarjeta es la del dato secreto, sin detalle.
  const one = pendingThen(typed('clave: perroazul42'));
  assert.equal(one.verdict, 'confirm');
  assert.equal(one.detail, undefined);
  assert.doesNotMatch(one.reason, /desde su último Enter/);
});

test('un atajo del sistema que lleva Enter enseña lo pendiente, como cualquier otro Enter', () => {
  for (const keys of ['win+enter', 'ctrl+win+enter']) {
    const result = pendingThen(key(keys));
    assert.equal(result.verdict, 'confirm', keys);
    assert.equal(result.detail, 'del *', keys);
    assert.match(result.reason, /funciones del sistema/, keys);
    assert.match(result.reason, /Enter puede enviar/, keys);
    // Lo pendiente sale entero, sea corto o largo.
    const long = policy.newState();
    policy.track(long, typed('p'.repeat(300)));
    assert.equal(policy.classify(key(keys), long).detail, 'p'.repeat(300), keys);
  }
  // Sin nada pendiente, o sin Enter, es la tarjeta del sistema de siempre.
  assert.deepEqual(policy.classify(key('win+enter'), policy.newState()), policy.classify(key('win+r'), policy.newState()));
  assert.deepEqual(pendingThen(key('win+r')), policy.classify(key('win+r'), policy.newState()));
});

// Ctrl+M y Ctrl+J llegan a muchos programas como un retorno de carro o un salto de línea, que es lo que envía Enter.
const ENTER_LIKE = ['ctrl+m', 'ctrl+j', 'ctrl+shift+m', 'ctrl+shift+j'];

test('Ctrl+M y Ctrl+J, con Shift o sin él, piden permiso con lo pendiente: pueden actuar como Enter', () => {
  for (const keys of [...ENTER_LIKE, 'Control+M', 'shift+ctrl+j']) {
    assert.deepEqual(pendingThen(key(keys)), {
      verdict: 'confirm',
      reason: 'Esta combinación puede actuar como Enter. Enter puede enviar o ejecutar lo que AirPilot haya escrito o pegado desde su último Enter.',
      detail: 'del *'
    }, keys);
  }
  // Lo pendiente sale entero, sea corto o largo, y también lo pegado.
  const long = policy.newState();
  policy.track(long, typed('p'.repeat(500)));
  assert.equal(policy.classify(key('ctrl+j'), long).detail, 'p'.repeat(500));
  const pasted = policy.newState();
  policy.track(pasted, key('ctrl+v'));
  assert.match(policy.classify(key('ctrl+m'), pasted).detail, /algo pegado del portapapeles/);
});

test('sin nada pendiente, Ctrl+M y Ctrl+J pasan como cualquier otra tecla', () => {
  for (const keys of ENTER_LIKE) assert.deepEqual(policy.classify(key(keys), policy.newState()), { verdict: 'allow' }, keys);
});

test('las combinaciones vecinas de Ctrl+M y Ctrl+J siguen sus reglas de siempre', () => {
  for (const keys of ['m', 'j', 'shift+m', 'ctrl+n', 'ctrl+k', 'ctrl+i', 'alt+m', 'alt+j', 'ctrl+alt+m', 'ctrl+alt+j', 'alt+shift+j']) {
    assert.deepEqual(pendingThen(key(keys)), { verdict: 'allow' }, keys);
  }
  // Con la tecla Windows es un atajo del sistema, con su tarjeta de siempre.
  assert.deepEqual(pendingThen(key('ctrl+win+m')), policy.classify(key('win+r'), policy.newState()));
});

test('Ctrl+M o Ctrl+J que llegan al equipo no borran lo pendiente: Live no sabe si el programa los tomó como un Enter', () => {
  for (const keys of ENTER_LIKE) {
    const state = policy.newState();
    policy.track(state, typed('del *'));
    policy.trackOutcome(state, key(keys), done(key(keys)));
    assert.equal(policy.classify(key('enter'), state).detail, 'del *', keys);
    for (const outcome of [refused(0, 'focus'), ...Object.values(UNKNOWN)]) policy.trackOutcome(state, key(keys), outcome);
    assert.equal(policy.classify(key('enter'), state).detail, 'del *', keys);
    assert.equal(policy.classify(key(keys), state).detail, 'del *', keys);
  }
});

// Enter con Shift, Ctrl, Alt o la tecla Windows: unos programas lo toman por un Enter y otros por un salto de línea o un atajo.
const ENTER_COMBOS = ['shift+enter', 'ctrl+enter', 'alt+enter', 'ctrl+shift+enter', 'win+enter', 'ctrl+win+enter'];

test('Enter con Shift, Ctrl, Alt o la tecla Windows pide permiso con lo pendiente y, al llegar, no lo borra', () => {
  for (const keys of ENTER_COMBOS) {
    const state = policy.newState();
    policy.track(state, typed('del *'), 'A');
    const ruling = policy.classify(key(keys), state, 'A');
    assert.equal(ruling.verdict, 'confirm', keys);
    assert.equal(ruling.detail, 'del *', keys);
    policy.trackOutcome(state, key(keys), done(key(keys)), 'A');
    assert.equal(policy.classify(key('enter'), state, 'A').detail, 'del *', keys);
    assert.equal(policy.classify(key(keys), state, 'A').detail, 'del *', keys);
    // Tampoco deja de hacer preguntar al Enter de otra ventana.
    assert.equal(policy.classify(key('enter'), state, 'B').detail, '[escrito fuera de esta ventana: del *]', keys);
    // El Enter sin más, cuando llega, sí lo da por enviado.
    policy.trackOutcome(state, key('enter'), done(key('enter')), 'A');
    assert.deepEqual(policy.classify(key('enter'), state, 'A'), { verdict: 'allow' }, keys);
  }
  // Sin nada pendiente pasan como cualquier otra tecla; con la tecla Windows, con la tarjeta del sistema de siempre.
  for (const keys of ['shift+enter', 'ctrl+enter', 'alt+enter', 'ctrl+shift+enter']) {
    assert.deepEqual(policy.classify(key(keys), policy.newState()), { verdict: 'allow' }, keys);
  }
});

test('todo lo que al llegar borra lo pendiente pasa antes por una tarjeta que lo enseña', () => {
  const clears = [key('enter'), typed('uno\ndos'), typed('uno\n'), typed('\n'), typed('usuario\nclave: perroazul42'), typed('clave: perroazul42\n')];
  const keeps = [key('tab'), key('ctrl+v'), key('ctrl+shift+v'), key('a'), key('space'), key('shift+a'), key('win+r'), key('delete'), key('alt+f4'), key('ctrl+m'), key('ctrl+j'), typed('uno'), typed('clave: perroazul42'),
    ...ENTER_COMBOS.map(key),
    { t: 'click', x: 1, y: 1, button: 'left', count: 1 }, { t: 'scroll', dy: 3 }, { t: 'move', x: 1, y: 1 }, { t: 'wait', ms: 5 }];
  // Lo que queda pendiente después: lo que enseñaría la tarjeta del Enter siguiente, o nada si ese Enter no preguntaría.
  const after = (item) => {
    const state = policy.newState();
    policy.track(state, { t: 'type', text: 'del *' });
    policy.track(state, item);
    const enter = policy.classify(key('enter'), state);
    return enter.verdict === 'confirm' ? enter.detail : '';
  };
  for (const item of clears) {
    assert.ok(!after(item).startsWith('del *'), 'borra lo pendiente: ' + JSON.stringify(item));
    const ruling = pendingThen(item);
    assert.equal(ruling.verdict, 'confirm', JSON.stringify(item));
    assert.ok(String(ruling.detail).startsWith('del *'), JSON.stringify([item, ruling]));
  }
  for (const item of keeps) assert.ok(after(item).startsWith('del *'), 'no borra lo pendiente: ' + JSON.stringify(item));
});

// Lo pendiente se lleva por ventana. Lo escrito en una espera al Enter de esa misma ventana; el Enter de otra pregunta
// mientras no haya llegado ninguno desde que se escribió, y su tarjeta lo enseña delante, entre corchetes.
const ENTER_WHY = 'Enter puede enviar o ejecutar lo que AirPilot haya escrito o pegado desde su último Enter.';
const elsewhere = (text) => '[escrito fuera de esta ventana: ' + text + ']';
const enterAt = (state, where) => policy.classify(key('enter'), state, where);

test('una tecla que no escribe nada no vuelve a hacer preguntar por lo escrito en otra ventana', () => {
  const state = policy.newState();
  policy.track(state, typed('BORRADOR'), 'A');
  policy.track(state, key('enter'), 'B'); // llegó un Enter a otra ventana
  assert.equal(enterAt(state, 'B').verdict, 'allow');
  for (const keys of ['left', 'backspace', 'ctrl+a', 'f5']) policy.track(state, key(keys), 'A');
  assert.equal(enterAt(state, 'B').verdict, 'allow');
  assert.equal(enterAt(state, 'A').detail, 'BORRADOR'); // su propio Enter sigue preguntando por ello
  assert.equal(state.at.size, 1); // y en una ventana donde nada se escribió no queda nada anotado
});

test('lo escrito en una ventana sigue pendiente para su Enter aunque llegue un Enter a otra', () => {
  const state = policy.newState();
  policy.track(state, typed('BORRADOR'), 'A');
  assert.deepEqual(enterAt(state, 'B'), { verdict: 'confirm', reason: ENTER_WHY, detail: elsewhere('BORRADOR') });
  policy.track(state, key('enter'), 'B');
  // El Enter llegó a B: allí no queda nada, y en A sigue lo suyo.
  assert.deepEqual(enterAt(state, 'B'), { verdict: 'allow' });
  assert.deepEqual(enterAt(state, 'C'), { verdict: 'allow' });
  assert.deepEqual(enterAt(state, 'A'), { verdict: 'confirm', reason: ENTER_WHY, detail: 'BORRADOR' });
  policy.track(state, key('enter'), 'A');
  for (const where of ['A', 'B', 'C']) assert.deepEqual(enterAt(state, where), { verdict: 'allow' }, where);
});

test('la tarjeta enseña delante lo escrito fuera y detrás lo de su ventana', () => {
  const state = policy.newState();
  policy.track(state, typed('uno'), 'A');
  policy.track(state, typed('dos'), 'B');
  assert.equal(enterAt(state, 'A').detail, elsewhere('dos') + 'uno');
  assert.equal(enterAt(state, 'B').detail, elsewhere('uno') + 'dos');
  assert.equal(enterAt(state, 'C').detail, elsewhere('unodos'));
});

test('lo que se escribe después en la otra ventana vuelve a salir, entero, en el Enter de esta', () => {
  const state = policy.newState();
  policy.track(state, typed('uno'), 'A');
  policy.track(state, key('enter'), 'B');
  assert.deepEqual(enterAt(state, 'B'), { verdict: 'allow' });
  policy.track(state, typed('dos'), 'A');
  assert.equal(enterAt(state, 'B').detail, elsewhere('unodos'));
  assert.equal(enterAt(state, 'A').detail, 'unodos');
});

test('un texto cortado tras uno de sus Enter cuenta ese Enter para su ventana', () => {
  const state = policy.newState();
  policy.track(state, typed('uno'), 'A');
  policy.track(state, typed('dos'), 'B');
  // «x», Enter e «y» en B; el ejecutor se detuvo tras el Enter.
  policy.trackOutcome(state, typed('x\ny'), refused(2), 'B');
  assert.deepEqual(enterAt(state, 'B'), { verdict: 'allow' });
  assert.equal(enterAt(state, 'A').detail, 'uno');
});

test('lo que quizá se escribió en otra ventana también hace preguntar al Enter de esta', () => {
  const state = policy.newState();
  policy.trackOutcome(state, typed('hola'), FAILED, 'A');
  assert.equal(enterAt(state, 'B').detail, elsewhere('hola'));
  assert.equal(enterAt(state, 'A').detail, 'hola');
});

test('un Enter que no consta que llegara no da nada por enviado en ninguna ventana', () => {
  const state = policy.newState();
  policy.track(state, typed('uno'), 'A');
  policy.track(state, typed('dos'), 'B');
  for (const outcome of [FAILED, refused(0), undefined]) {
    policy.trackOutcome(state, key('enter'), outcome, 'B');
    assert.equal(enterAt(state, 'B').detail, elsewhere('uno') + 'dos', JSON.stringify(outcome));
    assert.equal(enterAt(state, 'A').detail, elsewhere('dos') + 'uno', JSON.stringify(outcome));
  }
});

test('Ctrl+M y Ctrl+J preguntan en otra ventana como un Enter, y al llegar no borran nada', () => {
  for (const keys of ENTER_LIKE) {
    const state = policy.newState();
    policy.track(state, typed('uno'), 'A');
    const asked = policy.classify(key(keys), state, 'B');
    assert.equal(asked.verdict, 'confirm', keys);
    assert.equal(asked.detail, elsewhere('uno'), keys);
    policy.track(state, key(keys), 'B');
    assert.equal(enterAt(state, 'B').detail, elsewhere('uno'), keys);
    assert.equal(enterAt(state, 'A').detail, 'uno', keys);
  }
});

test('un atajo del sistema que lleva Enter y un texto de varias líneas también enseñan lo escrito fuera', () => {
  const state = policy.newState();
  policy.track(state, typed('uno'), 'A');
  policy.track(state, typed('dos'), 'B');
  const system = policy.classify(key('win+enter'), state, 'B');
  assert.equal(system.detail, elsewhere('uno') + 'dos');
  assert.match(system.reason, /funciones del sistema/);
  const lines = policy.classify(typed('x\ny'), state, 'B');
  assert.equal(lines.detail, elsewhere('uno') + 'dosx\ny');
  assert.match(lines.reason, /aparece delante/);
  assert.equal(policy.classify(typed('x\ny'), state, 'C').detail, elsewhere('unodos') + 'x\ny');
  const secret = policy.classify(typed('usuario\nclave: perroazul42'), state, 'B');
  assert.equal(secret.detail, elsewhere('uno') + 'dos');
  assert.match(secret.reason, /es lo que aparece aquí/);
});

test('en la tarjeta, lo de esta ventana va entero y de lo escrito fuera queda el final que quepa', () => {
  const state = policy.newState();
  policy.track(state, typed('a'.repeat(250) + 'b'.repeat(250)), 'A');
  policy.track(state, typed('p'.repeat(500)), 'B');
  const enter = enterAt(state, 'B').detail;
  assert.equal(enter.length, 600);
  assert.ok(enter.endsWith(']' + 'p'.repeat(500)));
  assert.equal(enter.slice(0, 100), elsewhere('…' + 'b'.repeat(66)));
  // Con un texto nuevo que casi llena la tarjeta: el texto entero, el final de lo de esta ventana y, de lo de fuera, la marca.
  const text = 'x'.repeat(249) + '\n' + 'y'.repeat(250);
  const lines = policy.classify(typed(text), state, 'B').detail;
  assert.equal(lines.length, 600);
  assert.equal(lines, elsewhere('…') + '…' + 'p'.repeat(65) + text);
  // Donde solo hay texto de fuera, cabe más de él.
  const other = enterAt(state, 'C').detail;
  assert.equal(other.length, 600);
  assert.equal(other, elsewhere('…' + 'b'.repeat(66) + 'p'.repeat(500)));
});

test('sin decir la ventana, todo cuenta como escrito en una misma; y lo anotado sin ventana se enseña como escrito fuera', () => {
  const state = policy.newState();
  policy.track(state, typed('hola'));
  assert.deepEqual(policy.classify(key('enter'), state), { verdict: 'confirm', reason: ENTER_WHY, detail: 'hola' });
  assert.equal(enterAt(state, 'A').detail, elsewhere('hola'));
  policy.track(state, key('enter'));
  assert.deepEqual(policy.classify(key('enter'), state), { verdict: 'allow' });
  assert.deepEqual(enterAt(state, 'A'), { verdict: 'allow' });
});

// Un dato con forma de secreto puede llegar en trozos: la etiqueta en una acción y el valor en otra, un PIN tecla a tecla,
// una tarjeta en grupos. Lo pendiente de cada ventana se revisa cada vez que crece: la acción que forma o continúa el
// dato pide permiso sin enseñarlo, y en lo pendiente queda la marca en vez del dato.
const wrote = (items, where) => {
  const state = policy.newState();
  for (const item of items) policy.track(state, item, where);
  return state;
};
const pendingAt = (state, where) => {
  const enter = policy.classify(key('enter'), state, where);
  return enter.verdict === 'confirm' ? enter.detail : '';
};
const JOINED = /ya escribió en esta ventana/;
const aClick = { t: 'click', x: 10, y: 10, button: 'left', count: 1 };

test('el valor que llega después de su etiqueta pide permiso sin enseñarse, y en lo pendiente queda la marca', () => {
  assert.equal(verdict(typed('clave=')), 'allow'); // la etiqueta sola es texto corriente
  const state = wrote([typed('clave=')]);
  assert.equal(pendingAt(state), 'clave=');
  const item = typed('DEMO');
  const ruling = policy.classify(item, state);
  assert.equal(ruling.verdict, 'confirm');
  assert.match(ruling.reason, JOINED);
  assert.match(ruling.reason, /clave|tarjeta/);
  assert.equal(ruling.detail, undefined);
  assert.match(ruling.label, /parece secreto/);
  assert.match(ruling.label, /4 caracteres/);
  assert.ok(!ruling.label.includes('DEMO'), ruling.label);
  policy.track(state, item);
  assert.equal(pendingAt(state), HIDDEN);
});

test('un PIN que llega tecla a tecla después de su etiqueta pide permiso en cada tecla y no se reconstruye', () => {
  const state = wrote([typed('pin=')]);
  for (const digit of ['7', '3', '9', '5']) {
    const ruling = policy.classify(key(digit), state);
    assert.equal(ruling.verdict, 'confirm', digit);
    assert.match(ruling.reason, JOINED, digit);
    assert.match(ruling.label, /parece secreto/);
    assert.ok(!/\d/.test(ruling.label), ruling.label);
    policy.track(state, key(digit));
    assert.equal(pendingAt(state), HIDDEN, digit);
  }
});

test('un valor junto a su etiqueta cuenta desde su primer carácter, y lo que sigue pegado lo continúa', () => {
  // Cada caso, con lo que no debe enseñarse de él.
  for (const [text, value] of [['pin=7', '=7'], ['pin=73', '73'], ['cvv:9', ':9'], ['clave=Zq', 'Zq'], ['Contraseña: x', ': x'], ['token = 5', '= 5']]) {
    const item = typed(text);
    const ruling = policy.classify(item, policy.newState());
    assert.equal(ruling.verdict, 'confirm', text);
    assert.match(ruling.reason, /clave|tarjeta/, text);
    assert.doesNotMatch(ruling.reason, JOINED, text);
    const label = policy.describe(item);
    assert.match(label, /parece secreto/, text);
    assert.ok(!label.includes(value), label);
    const state = wrote([item]);
    assert.equal(pendingAt(state), HIDDEN, text);
    const more = policy.classify(typed('95'), state);
    assert.equal(more.verdict, 'confirm', text);
    assert.match(more.reason, JOINED, text);
    assert.match(more.label, /parece secreto/, text);
    assert.ok(!more.label.includes('95'), more.label);
    policy.track(state, typed('95'));
    const digit = policy.classify(key('4'), state);
    assert.equal(digit.verdict, 'confirm', text);
    assert.match(digit.reason, JOINED, text);
    assert.ok(!/\d/.test(digit.label), digit.label);
    policy.track(state, key('4'));
    assert.equal(pendingAt(state), HIDDEN, text);
  }
});

test('una etiqueta y, tras un espacio o un salto de línea, una palabra con cifras forman un dato que no se enseña', () => {
  // Escrito de una vez.
  for (const [text, value] of [['PIN 4821', '4821'], ['pin 0000', '0000'], ['contraseña Zeta42x', 'Zeta42x'], ['clave 9f3k', '9f3k'], ['cvv 908', '908'],
    ['api key 1a2b3c', '1a2b3c'], ['el pin 4821 de la puerta', '4821'], ['PIN\n4821', '4821'], ['PIN １２３４', '１２３４']]) {
    const item = typed(text);
    const ruling = policy.classify(item, policy.newState());
    assert.equal(ruling.verdict, 'confirm', text);
    assert.match(ruling.reason, /clave|tarjeta/, text);
    const label = policy.describe(item);
    assert.match(label, /parece secreto/, text);
    for (const shown of [label, ruling.reason, ruling.detail || '', pendingAt(wrote([item]))]) assert.ok(!shown.includes(value), shown);
  }
  // En trozos: la etiqueta sola es texto corriente, y el trozo que trae la palabra con cifras pide permiso y oculta el dato desde la etiqueta.
  assert.equal(verdict(typed('PIN ')), 'allow');
  for (const [before, value, pending] of [[['PIN '], '4821', HIDDEN], [['PIN'], ' 4821', HIDDEN], [['contraseña '], 'Zeta42x', HIDDEN],
    [['mi ', 'clave '], '9f3k', 'mi ' + HIDDEN], [['PIN\n'], '4821', HIDDEN]]) {
    const state = wrote(before.map(typed));
    const item = typed(value);
    const note = JSON.stringify([before, value]);
    const ruling = policy.classify(item, state);
    assert.equal(ruling.verdict, 'confirm', note);
    assert.match(ruling.reason, JOINED, note);
    assert.match(ruling.label, /parece secreto/, note);
    assert.ok(!ruling.label.includes(value.trim()), ruling.label);
    policy.track(state, item);
    assert.equal(pendingAt(state), pending, note);
  }
  // Tecla a tecla: la primera cifra forma el dato y las demás lo continúan; de ninguna se dice cuál es.
  for (const before of [[typed('PIN ')], [typed('PIN'), key('space')]]) {
    const state = wrote(before);
    for (const digit of ['4', '8', '2', '1']) {
      const ruling = policy.classify(key(digit), state);
      assert.equal(ruling.verdict, 'confirm', digit);
      assert.match(ruling.reason, JOINED, digit);
      assert.ok(!/\d/.test(ruling.label), ruling.label);
      policy.track(state, key(digit));
      assert.ok(pendingAt(state).endsWith(HIDDEN) && !/\d/.test(pendingAt(state)), pendingAt(state));
    }
  }
});

test('la etiqueta y su valor pueden llegar en más trozos: el que trae el valor pide permiso y lo oculta desde la etiqueta', () => {
  // La propia etiqueta en dos trozos, y con un espacio antes del valor.
  for (const before of [['clave', '='], ['token', ': '], ['api', '_key = ']]) {
    const state = wrote(before.map(typed));
    assert.equal(pendingAt(state), before.join(''));
    const ruling = policy.classify(typed('abc123'), state);
    assert.equal(ruling.verdict, 'confirm', before.join(''));
    assert.match(ruling.reason, JOINED);
    policy.track(state, typed('abc123'));
    assert.equal(pendingAt(state), HIDDEN, before.join(''));
  }
});

test('un dato sin etiqueta que se completa en trozos pide permiso al completarse y deja de enseñarse entero', () => {
  // Datos inventados con la forma de los reales, partidos donde cada trozo por separado es texto corriente.
  const pieces = [['sk-', 'a1B2'.repeat(5)], ['4111', '1111', '1111', '1111'], ['123-45-', '6789'], ['d41d8cd98f00b204', 'e9800998ecf8427e']];
  for (const parts of pieces) {
    const state = policy.newState();
    parts.slice(0, -1).forEach((text) => {
      assert.equal(verdict(typed(text), state), 'allow', text);
      policy.track(state, typed(text));
    });
    assert.equal(pendingAt(state), parts.slice(0, -1).join(''));
    const last = typed(parts[parts.length - 1]);
    const ruling = policy.classify(last, state);
    assert.equal(ruling.verdict, 'confirm', parts.join('|'));
    assert.match(ruling.reason, JOINED);
    assert.ok(!ruling.label.includes(last.text), ruling.label);
    policy.track(state, last);
    assert.equal(pendingAt(state), HIDDEN, parts.join('|'));
  }
});

test('lo escrito antes del dato sigue a la vista, y lo que viene después de un espacio vuelve a enseñarse', () => {
  const state = wrote([typed('usuario=ana clave='), typed('DEMO')]);
  assert.equal(pendingAt(state), 'usuario=ana ' + HIDDEN);
  assert.equal(verdict(typed('XY y más'), state), 'confirm'); // «XY» todavía continúa el dato
  policy.track(state, typed('XY y más'));
  assert.equal(pendingAt(state), 'usuario=ana ' + HIDDEN + ' y más');
  assert.equal(verdict(typed('hola'), state), 'allow');
  policy.track(state, typed('hola'));
  assert.equal(pendingAt(state), 'usuario=ana ' + HIDDEN + ' y máshola');
});

test('un clic o Tab dan por terminado el dato oculto; sin ellos, lo que se escribe a continuación sigue siendo parte de él', () => {
  for (const closer of [aClick, key('tab'), key('shift+tab')]) {
    const state = wrote([typed('clave='), typed('DEMO'), closer]);
    assert.equal(verdict(typed('hola'), state), 'allow', JSON.stringify(closer));
    policy.track(state, typed('hola'));
    assert.equal(pendingAt(state), HIDDEN + 'hola');
  }
  for (const other of [null, key('left'), key('backspace'), key('home'), { t: 'move', x: 5, y: 5 }, { t: 'scroll', dy: -2 }]) {
    const state = wrote([typed('clave='), typed('DEMO')].concat(other ? [other] : []));
    assert.equal(verdict(typed('hola'), state), 'confirm', JSON.stringify(other));
    policy.track(state, typed('hola'));
    assert.equal(pendingAt(state), HIDDEN);
  }
});

test('un clic o un Tab que no consta que llegaran no dan por terminado el dato', () => {
  for (const closer of [aClick, key('tab')]) {
    for (const outcome of [refused(0), FAILED, { ok: true, count: 0 }]) {
      const state = wrote([typed('clave='), typed('DEMO')]);
      policy.trackOutcome(state, closer, outcome);
      assert.equal(verdict(typed('hola'), state), 'confirm', JSON.stringify([closer, outcome]));
    }
  }
});

test('un Tab justo detrás de una etiqueta la separa de lo siguiente como un espacio: una palabra con cifras pide permiso y no se enseña', () => {
  for (const [before, tabs, value] of [[['PIN'], ['tab'], '4821'], [['PIN'], ['shift+tab'], '4821'], [['PIN'], ['tab', 'tab'], '4821'], [['contraseña'], ['tab'], 'Zeta42x'],
    [['mi ', 'clave'], ['tab'], '9f3k'], [['api key'], ['tab'], '1a2b3c'], [['PIN'], ['tab'], '１２３４']]) {
    const note = JSON.stringify([before, tabs, value]);
    const state = wrote(before.map(typed));
    for (const keys of tabs) {
      assert.equal(verdict(key(keys), state), 'allow', note);
      policy.track(state, key(keys));
    }
    const item = typed(value);
    const ruling = policy.classify(item, state);
    assert.equal(ruling.verdict, 'confirm', note);
    assert.match(ruling.reason, JOINED, note);
    assert.match(ruling.label, /parece secreto/, note);
    assert.ok(!ruling.label.includes(value), ruling.label);
    policy.track(state, item);
    assert.equal(pendingAt(state), before.join('') + HIDDEN, note); // la etiqueta sigue a la vista; su valor, no
  }
  // Tecla a tecla: la primera cifra forma el dato y las demás lo continúan; de ninguna se dice cuál es.
  const state = wrote([typed('PIN'), key('tab')]);
  for (const digit of ['4', '8', '2', '1']) {
    const ruling = policy.classify(key(digit), state);
    assert.equal(ruling.verdict, 'confirm', digit);
    assert.match(ruling.reason, JOINED, digit);
    assert.ok(!/\d/.test(ruling.label), ruling.label);
    policy.track(state, key(digit));
    assert.ok(pendingAt(state).endsWith(HIDDEN) && !/\d/.test(pendingAt(state)), pendingAt(state));
  }
});

test('tras una etiqueta y un Tab, una palabra sin cifras es texto corriente, igual que tras un espacio', () => {
  for (const [label, words] of [['PIN', 'de seguridad'], ['contraseña', 'incorrecta'], ['mi clave', 'favorita es otra']]) {
    const state = wrote([typed(label), key('tab')]);
    const ruling = policy.classify(typed(words), state);
    assert.equal(ruling.verdict, 'allow', label);
    assert.equal(ruling.label, undefined);
    policy.track(state, typed(words));
    assert.ok(pendingAt(state).endsWith(words), pendingAt(state));
  }
});

test('en otro sitio un Tab no separa lo que se revisa junto: un dato sin etiqueta repartido en casillas pide permiso al completarse y deja de enseñarse entero', () => {
  // Datos inventados con la forma de los reales. El segundo va detrás de una frase corriente que nombra una etiqueta; el primer
  // trozo del tercero acaba en las letras de una etiqueta sin serlo, porque van pegadas a lo anterior.
  for (const [before, parts] of [['', ['4111', '1111', '1111', '1111']], ['la clave nueva es ', ['d41d8cd98f00b204', 'e9800998ecf8427e']],
    ['', ['A1b2C3d4E5f6G7h8pin', 'I9j0K1l2M3n4O5p6']]]) {
    const state = wrote(before ? [typed(before)] : []);
    parts.slice(0, -1).forEach((text) => {
      assert.equal(verdict(typed(text), state), 'allow', text);
      policy.track(state, typed(text));
      policy.track(state, key('tab'));
    });
    const last = typed(parts[parts.length - 1]);
    const ruling = policy.classify(last, state);
    assert.equal(ruling.verdict, 'confirm', parts.join('|'));
    assert.match(ruling.reason, JOINED);
    assert.ok(!ruling.label.includes(last.text), ruling.label);
    policy.track(state, last);
    assert.equal(pendingAt(state), before + HIDDEN, parts.join('|'));
  }
});

test('la tecla de espacio da por terminado el dato y queda con su nombre', () => {
  const state = wrote([typed('clave='), typed('DEMO')]);
  assert.equal(verdict(key('space'), state), 'allow');
  policy.track(state, key('space'));
  assert.equal(verdict(typed('hola'), state), 'allow');
  policy.track(state, typed('hola'));
  assert.equal(pendingAt(state), HIDDEN + '[space]hola');
});

test('una tecla con Shift o AltGr, o un pegado, justo después de la etiqueta o del dato cuentan como parte de él', () => {
  for (const keys of ['shift+a', 'ctrl+alt+e', 'ctrl+v', 'ctrl+shift+v']) {
    // También detrás de un valor que llegó con su etiqueta, por corto que sea.
    for (const before of [['pin='], ['pin=', '7395'], ['pin=73']]) {
      const state = wrote(before.map(typed));
      const ruling = policy.classify(key(keys), state);
      assert.equal(ruling.verdict, 'confirm', keys);
      assert.match(ruling.reason, JOINED, keys);
      policy.track(state, key(keys));
      assert.equal(pendingAt(state), HIDDEN, keys);
    }
  }
  // De la tecla que escribe no se dice cuál es; de un pegado no hay nada que ocultar y conserva su nombre.
  const state = wrote([typed('pin=')]);
  const shifted = policy.classify(key('shift+a'), state);
  assert.match(shifted.label, /parece secreto/);
  assert.notEqual(shifted.label, policy.describe(key('shift+a')));
  assert.equal(policy.classify(key('ctrl+v'), state).label, undefined);
});

test('un trozo que quizá llegó cuenta como llegado: ni se enseña ni deja de preguntar por lo que siga', () => {
  const state = wrote([typed('clave=')]);
  policy.trackOutcome(state, typed('DEMO'), FAILED);
  assert.equal(pendingAt(state), HIDDEN);
  assert.equal(verdict(typed('MAS'), state), 'confirm');
  const untouched = wrote([typed('clave=')]);
  policy.trackOutcome(untouched, typed('DEMO'), refused(0)); // el ejecutor dice que no lo escribió
  assert.equal(pendingAt(untouched), 'clave=');
});

test('un texto de varias líneas cuya primera línea continúa el dato enseña lo pendiente y nunca el texto', () => {
  const item = typed('DEMO\notra cosa');
  const state = wrote([typed('clave=')]);
  const ruling = policy.classify(item, state);
  assert.equal(ruling.verdict, 'confirm');
  assert.match(ruling.reason, JOINED);
  assert.match(ruling.reason, /saltos de línea/);
  assert.equal(ruling.detail, 'clave=');
  assert.ok(!ruling.label.includes('DEMO') && !ruling.label.includes('otra'), ruling.label);
  policy.track(state, item);
  assert.equal(pendingAt(state), 'otra cosa'); // su Enter envió el dato; queda lo que venía detrás
  const cut = wrote([typed('clave=')]);
  policy.trackOutcome(cut, item, refused(1)); // llegó la primera línea y no su Enter
  assert.equal(pendingAt(cut), HIDDEN);
});

test('cada ventana lleva lo suyo: una etiqueta pendiente en una no convierte en secreto lo que se escribe en otra', () => {
  const state = policy.newState();
  policy.track(state, typed('clave='), 'A');
  assert.equal(policy.classify(typed('DEMO'), state, 'B').verdict, 'allow');
  policy.track(state, typed('DEMO'), 'B');
  assert.equal(enterAt(state, 'B').detail, elsewhere('clave=') + 'DEMO');
  assert.equal(policy.classify(typed('DEMO'), state, 'A').verdict, 'confirm');
  policy.track(state, typed('DEMO'), 'A');
  assert.equal(enterAt(state, 'A').detail, elsewhere('DEMO') + HIDDEN);
});

test('el texto corriente sigue siendo corriente aunque llegue en trozos', () => {
  const pieces = [['spin: ', '1200 rpm'], ['autoclave: ', '121 grados'], ['la clave del éxito ', 'es la constancia'], ['1234 5678 ', '9012 3456'],
    ['hola ', 'mundo'], ['token', ' de acceso'], ['pedido ', '20261221-000123'], ['sk-', 'ip'], ['a'.repeat(20), 'a'.repeat(20)]];
  for (const [first, second] of pieces) {
    const state = wrote([typed(first)]);
    const ruling = policy.classify(typed(second), state);
    assert.equal(ruling.verdict, 'allow', first + second);
    assert.equal(ruling.label, undefined);
    policy.track(state, typed(second));
    assert.equal(pendingAt(state), first + second);
  }
});

test('una etiqueta seguida de un espacio y de palabras sin cifras es texto corriente, de una vez o en trozos', () => {
  for (const text of ['token de acceso', 'el pin de la tarjeta', 'contraseña incorrecta', 'la palabra clave del anuncio', 'secret santa', 'los tokens 12 y 13', 'el pin13 de la placa']) {
    assert.equal(verdict(typed(text)), 'allow', text);
  }
  for (const [first, second] of [['PIN ', 'de seguridad'], ['contraseña', ' incorrecta'], ['mi clave ', 'favorita es otra']]) {
    const state = wrote([typed(first)]);
    const ruling = policy.classify(typed(second), state);
    assert.equal(ruling.verdict, 'allow', first + second);
    assert.equal(ruling.label, undefined);
    policy.track(state, typed(second));
    assert.equal(pendingAt(state), first + second);
  }
});

test('después de un dato que parece secreto escrito de una vez, lo que sigue sin espacio también es parte de él', () => {
  const state = wrote([typed('clave=DEMO')]);
  assert.equal(pendingAt(state), HIDDEN);
  assert.equal(verdict(typed('MAS'), state), 'confirm');
  assert.equal(verdict(key('7'), state), 'confirm');
  assert.equal(verdict(typed(' y sigo'), state), 'allow'); // empieza con un espacio: ya es texto nuevo
  // Dos datos seguidos, cada uno reconocido por sí solo, dejan cada uno su marca.
  assert.equal(pendingAt(wrote([typed(SECRETS[0]), typed(SECRETS[0])])), HIDDEN + HIDDEN);
});

test('lo pendiente con un dato oculto tampoco pasa de 500 caracteres: se pierde lo más antiguo', () => {
  const state = wrote([typed('c'.repeat(494) + ' pin='), key('7')]);
  assert.equal(pendingAt(state), '…' + 'c'.repeat(498 - HIDDEN.length) + ' ' + HIDDEN); // la marca de delante, lo que cabe, el espacio y el dato
  assert.equal(pendingAt(state).length, 500);
});

test('lo que sigue pegado a un dato, hasta el primer espacio, queda oculto con él', () => {
  const state = wrote([typed('sk-'), typed('a1B2'.repeat(4) + '/extra fin')]);
  assert.equal(pendingAt(state), HIDDEN + ' fin');
  assert.equal(verdict(typed('y sigo'), state), 'allow'); // detrás del espacio ya es texto nuevo
});

test('un texto de varias líneas se revisa entero junto a lo pendiente, no solo su primera línea', () => {
  const state = wrote([typed('Asunto del token')]);
  const item = typed(':\nrenovar el acceso');
  assert.ok(policy.looksSecret('Asunto del token' + item.text)); // escrito de una vez tampoco se enseñaría
  const ruling = policy.classify(item, state);
  assert.equal(ruling.verdict, 'confirm');
  assert.match(ruling.reason, JOINED);
  assert.equal(ruling.detail, 'Asunto del token');
  assert.ok(!ruling.label.includes('renovar'), ruling.label);
  policy.track(state, item);
  assert.equal(pendingAt(state), HIDDEN + ' el acceso');
});

test('un salto de línea no separa una etiqueta de su valor: venga con el valor, con la etiqueta o como tecla aparte', () => {
  // El salto de línea llega con el valor: su Enter puede enviar lo pendiente, y el texto nuevo no se enseña.
  const withValue = wrote([typed('clave=')]);
  const ruling = policy.classify(typed('\nDEMO'), withValue);
  assert.equal(ruling.verdict, 'confirm');
  assert.match(ruling.reason, JOINED);
  assert.match(ruling.reason, /saltos de línea/);
  assert.equal(ruling.detail, 'clave=');
  assert.ok(!ruling.label.includes('DEMO'), ruling.label);
  policy.track(withValue, typed('\nDEMO'));
  assert.equal(pendingAt(withValue), HIDDEN); // el Enter envió la etiqueta; del valor queda la marca
  // El salto de línea llegó con la etiqueta.
  const withLabel = wrote([typed('clave=\n')]);
  assert.equal(pendingAt(withLabel), '');
  const after = policy.classify(typed('DEMO'), withLabel);
  assert.equal(after.verdict, 'confirm');
  assert.match(after.reason, JOINED);
  assert.equal(after.detail, undefined);
  assert.ok(!after.label.includes('DEMO'), after.label);
  policy.track(withLabel, typed('DEMO'));
  assert.equal(pendingAt(withLabel), HIDDEN);
  // El Enter fue una tecla aparte, y el valor llega entero o tecla a tecla.
  const apart = wrote([typed('pin='), key('enter')]);
  assert.equal(pendingAt(apart), '');
  assert.match(policy.classify(typed('7395'), apart).reason || '', JOINED);
  const digit = policy.classify(key('7'), apart);
  assert.equal(digit.verdict, 'confirm');
  assert.match(digit.reason, JOINED);
  policy.track(apart, key('7'));
  assert.equal(pendingAt(apart), HIDDEN);
});

test('lo que con su salto de línea no se enseñaría escrito de una vez, tampoco se enseña cuando llega con un Enter en medio', () => {
  const secret = [['clave=', 'DEMO'], ['Asunto del token:', 'renovar el acceso'], ['Authorization: Bearer', 'abcdefghij0123456789'], ['pin', ': 7395'], ['mi clave', '= perroazul42'],
    ['PIN', '4821'], ['mi contraseña', 'Zeta42x'], ['clave:', 'no']];
  const plain = [['hola', 'mundo'], ['4111 1111', '1111 1111'], ['spin:', '1200 rpm'], ['sk-', 'a1B2'.repeat(3)], ['Asunto:', 'renovar el acceso'], ['la clave del éxito', 'es la constancia']];
  for (const [first, second] of secret.concat(plain)) {
    const whole = policy.looksSecret(first + '\n' + second);
    assert.equal(whole, secret.some((pair) => pair[0] === first), first); // la lista dice lo mismo que la regla de un texto entero
    assert.equal(verdict(typed(first)), 'allow', first); // cada parte, por sí sola, es texto corriente
    assert.equal(verdict(typed(second)), 'allow', second);
    const ways = {
      'el Enter como tecla aparte': [wrote([typed(first), key('enter')]), typed(second)],
      'el Enter con la primera parte': [wrote([typed(first + '\n')]), typed(second)],
      'el Enter con la segunda parte': [wrote([typed(first)]), typed('\n' + second)]
    };
    for (const [name, [state, item]] of Object.entries(ways)) {
      const note = name + ': ' + first + ' | ' + second;
      const ruling = policy.classify(item, state);
      assert.equal(JOINED.test(ruling.reason || ''), whole, note);
      if (!whole && !item.text.includes('\n')) {
        assert.equal(ruling.verdict, 'allow', note);
        assert.equal(ruling.label, undefined, note);
      }
      policy.track(state, item);
      const pending = pendingAt(state);
      if (whole) assert.ok(pending.startsWith(HIDDEN) && !pending.includes(second.split(' ')[0]), note + ': ' + pending);
      else assert.equal(pending, second, note);
    }
  }
});

test('un valor corto también cuenta aunque llegue detrás de un espacio o de un salto de línea', () => {
  for (const text of [' ab', '\nab', ' \n ab']) {
    const state = wrote([typed('pin:')]);
    const item = { t: 'type', text: text };
    const ruling = policy.classify(item, state);
    assert.equal(ruling.verdict, 'confirm', JSON.stringify(text));
    assert.match(ruling.reason, JOINED, JSON.stringify(text));
    policy.track(state, item);
    assert.equal(pendingAt(state), HIDDEN, JSON.stringify(text));
  }
  // Solo espacios o saltos de línea detrás de la etiqueta todavía no son su valor.
  for (const text of [' ', '\n', ' \n ']) {
    assert.doesNotMatch(policy.classify({ t: 'type', text: text }, wrote([typed('pin:')])).reason || '', JOINED, JSON.stringify(text));
  }
});

test('un espacio o un salto de línea terminan un valor ya empezado: lo que sigue es texto nuevo', () => {
  // Detrás de «clave=ab», lo que empieza con un espacio o con un salto de línea ya no es parte del valor: se enseña.
  for (const next of [' cdef', '\ncdef', ' \n cdef']) {
    const state = wrote([typed('clave=ab')]);
    const item = { t: 'type', text: next };
    assert.doesNotMatch(policy.classify(item, state).reason || '', JOINED, JSON.stringify(next));
    policy.track(state, item);
    assert.equal(pendingAt(state), next.includes('\n') ? next.split('\n').pop() : HIDDEN + next, JSON.stringify(next));
  }
  assert.equal(verdict(typed('cdef'), wrote([typed('clave=ab'), key('enter')])), 'allow');
  assert.equal(verdict(typed('cdef'), wrote([typed('clave=ab'), key('space')])), 'allow');
  // Pegado al valor empezado sí lo continúa.
  assert.match(policy.classify(typed('cdef'), wrote([typed('clave=ab')])).reason, JOINED);
  assert.match(policy.classify(key('c'), wrote([typed('clave=ab')])).reason, JOINED);
});

test('para revisar lo que se escribe después, Enter con otra tecla sigue contando como un salto de línea', () => {
  for (const keys of ENTER_COMBOS) {
    // La etiqueta, esa combinación y el valor: como con el Enter sin más, el valor pide permiso y no se enseña.
    for (const [first, second] of [['PIN', '4821'], ['mi contraseña', 'Zeta42x'], ['clave:', 'no'], ['pin', ': 7395']]) {
      const state = wrote([typed(first), key(keys)]);
      const note = keys + ': ' + first + ' | ' + second;
      const ruling = policy.classify(typed(second), state);
      assert.match(ruling.reason || '', JOINED, note);
      assert.ok(!ruling.label.includes(second), note);
      policy.track(state, typed(second));
      const pending = pendingAt(state);
      assert.ok(pending.includes(HIDDEN) && !pending.includes(second.split(' ').pop()), note + ': ' + pending);
    }
    // Lo corriente sigue siendo corriente, con lo de antes todavía pendiente.
    for (const [first, second] of [['hola', 'mundo'], ['la clave del éxito', 'es la constancia'], ['spin', '1200 rpm']]) {
      const state = wrote([typed(first), key(keys)]);
      const note = keys + ': ' + first + ' | ' + second;
      assert.deepEqual(policy.classify(typed(second), state), { verdict: 'allow' }, note);
      policy.track(state, typed(second));
      assert.equal(pendingAt(state), first + second, note);
    }
    // Un dato oculto termina ahí, como con un Enter: lo que sigue es texto nuevo.
    const state = wrote([typed('clave=ab'), key(keys)]);
    assert.deepEqual(policy.classify(typed('gracias'), state), { verdict: 'allow' }, keys);
    policy.track(state, typed('gracias'));
    assert.equal(pendingAt(state), HIDDEN + 'gracias', keys);
    // Si llega sin nada escrito en la ventana, no deja nada pendiente.
    const empty = wrote([typed('en otra ventana')], 'B');
    policy.track(empty, key(keys), 'A');
    assert.deepEqual(policy.classify(typed('4821'), empty, 'A'), { verdict: 'allow' }, keys);
    assert.equal(pendingAt(empty, 'A'), '[escrito fuera de esta ventana: en otra ventana]', keys);
  }
});
test('una palabra en la línea siguiente a una etiqueta es su valor, por corta que sea: de ese texto no se enseña nada', () => {
  for (const text of ['clave:\ncd ..', 'pin:\n12 unidades', 'Usuario y clave:\nno']) {
    const item = typed(text);
    const ruling = policy.classify(item, policy.newState());
    assert.equal(ruling.verdict, 'confirm', text);
    assert.match(ruling.reason, /clave|tarjeta/, text);
    assert.equal(ruling.detail, undefined, text);
    assert.equal(pendingAt(wrote([item])), HIDDEN, text);
  }
});

test('de un texto de varias líneas que su tarjeta enseñó entero queda pendiente su última línea, tal cual', () => {
  // La tarjeta juzga el texto entero; una etiqueta en su última línea todavía no tiene valor.
  for (const [text, last] of [['Asunto:\ncd ..', 'cd ..'], ['lista:\n12 unidades', '12 unidades'], ['Usuario y\nclave:', 'clave:']]) {
    const item = typed(text);
    const ruling = policy.classify(item, policy.newState());
    assert.equal(ruling.verdict, 'confirm', text);
    assert.equal(ruling.detail, text);
    assert.equal(pendingAt(wrote([item])), last, text);
    // Y lo mismo si el ejecutor se niega después de la segunda línea, sin pulsar un Enter más.
    const cut = policy.newState();
    policy.trackOutcome(cut, typed(text + '\n'), refused(3));
    assert.equal(pendingAt(cut), last, text);
  }
});

test('lo que queda pendiente de un texto no oculta nada que su tarjeta no ocultara, llegue entero o a medias', () => {
  const LINES = ['clave:', 'pin =', 'Asunto del token:', 'cd ..', 'ab', '12 unidades', 'hola', ' ', ''];
  const BEFORE = [[], [typed('hola ')], [typed('pin:')], [typed('clave='), key('enter')], [typed('nota'), key('enter')]];
  let seen = 0;
  for (const before of BEFORE) {
    for (const first of LINES) for (const second of LINES) for (const third of [null].concat(LINES)) {
      const item = typed([first, second].concat(third === null ? [] : [third]).join('\n'));
      const ruling = policy.classify(item, wrote(before));
      if (JOINED.test(ruling.reason || '') || policy.looksSecret(item.text)) continue; // esa tarjeta no enseña el texto
      const batch = policy.toExecutor(item);
      for (let count = 0; count <= batch.length; count++) {
        const state = wrote(before);
        let want = pendingAt(state);
        policy.trackOutcome(state, item, count === batch.length ? done(item) : refused(count));
        // Cada línea que llegó se suma, tal cual, y cada Enter que llegó borra lo anterior.
        for (const action of batch.slice(0, count)) want = action.t === 'key' ? '' : want + action.text;
        assert.equal(pendingAt(state), want, JSON.stringify([before.map((b) => b.text || b.keys), item.text, count]));
        seen += 1;
      }
    }
  }
  assert.ok(seen > 1000, String(seen));
});

test('el Enter de una ventana no lleva nada a otra, y un texto cortado tras su Enter deja lo mismo que ese Enter solo', () => {
  const state = policy.newState();
  policy.track(state, typed('clave='), 'A');
  policy.track(state, key('enter'), 'A');
  assert.equal(policy.classify(typed('DEMO'), state, 'B').verdict, 'allow');
  assert.match(policy.classify(typed('DEMO'), state, 'A').reason || '', JOINED);
  const cut = wrote([typed('clave=')]);
  policy.trackOutcome(cut, typed('\nDEMO'), refused(1)); // llegó el Enter y no el valor
  assert.equal(pendingAt(cut), '');
  assert.match(policy.classify(typed('DEMO'), cut).reason || '', JOINED);
  const unsure = wrote([typed('clave=')]);
  policy.trackOutcome(unsure, key('enter'), FAILED); // no consta que el Enter llegara
  assert.equal(pendingAt(unsure), 'clave=');
  assert.match(policy.classify(typed('DEMO'), unsure).reason || '', JOINED);
});

test('un Enter da por terminado el dato oculto: lo que se escribe después es texto nuevo', () => {
  const state = wrote([typed('clave='), typed('DEMO'), key('enter')]);
  assert.equal(pendingAt(state), '');
  assert.equal(verdict(typed('MAS'), state), 'allow');
  const spaced = wrote([typed('clave='), typed('DEMO'), typed(' y sigo'), key('enter')]);
  assert.equal(verdict(typed('otra línea'), spaced), 'allow');
  // Y sin nada pendiente, un Enter más no pregunta.
  assert.equal(verdict(key('enter'), spaced), 'allow');
});

test('la tecla de espacio cuenta como un espacio en lo que se revisa junto', () => {
  // Detrás de la etiqueta no es su valor: el valor es lo que llegue después.
  const state = wrote([typed('pin=')]);
  assert.equal(verdict(key('space'), state), 'allow');
  policy.track(state, key('space'));
  const digit = policy.classify(key('7'), state);
  assert.equal(digit.verdict, 'confirm');
  assert.match(digit.reason, JOINED);
  policy.track(state, key('7'));
  assert.equal(pendingAt(state), 'pin=[space]' + HIDDEN);
  // Los grupos de un número de tarjeta separados con la tecla: el que lo completa pide permiso y no se enseña.
  const groups = wrote([typed('4111'), key('space'), typed('1111'), key('space'), typed('1111'), key('space')]);
  const last = policy.classify(typed('1111'), groups);
  assert.equal(last.verdict, 'confirm');
  assert.match(last.reason, JOINED);
  assert.ok(!last.label.includes('1111'), last.label);
  policy.track(groups, typed('1111'));
  assert.ok(pendingAt(groups).endsWith('[space]' + HIDDEN), pendingAt(groups));
  // Un número que no es de tarjeta sigue siendo texto corriente.
  const plain = wrote([typed('1234'), key('space'), typed('5678'), key('space'), typed('9012'), key('space')]);
  assert.equal(verdict(typed('3456'), plain), 'allow');
  // El espacio forma parte de lo que se revisa: junta lo que con él tiene forma de dato y separa lo que sin él la tendría.
  const token = typed('abcdefghij0123456789');
  assert.equal(verdict(token), 'allow');
  assert.equal(verdict(token, wrote([typed('Bearer'), key('space')])), 'confirm');
  assert.equal(verdict(typed('a1B2'.repeat(3)), wrote([typed('sk-'), key('space')])), 'allow');
});

test('lo que se guarda para revisar junto tiene el mismo tope que lo pendiente', () => {
  const state = wrote([typed('a '.repeat(250)), typed('b '.repeat(250)), typed('c '.repeat(250))]);
  const [entry] = [...state.at.values()];
  assert.ok(entry.run.endsWith('c c ') && entry.run.length <= pendingAt(state).length, String(entry.run.length));
  // Después de su Enter se conserva sin pasar de lo que ya ocupaba, que era su tope, y ya sin nada pendiente.
  const limit = entry.run.length;
  policy.track(state, key('enter'));
  const [kept] = [...state.at.values()];
  assert.ok(kept, 'tras el Enter no queda nada de la ventana');
  assert.ok(kept.run.endsWith('c c \n') && kept.run.length <= limit, String(kept.run.length));
  assert.equal(kept.typed, '');
  // De una ventana donde no se escribió nada que se conozca no queda nada tras su Enter.
  const pasted = wrote([key('ctrl+v'), key('enter')]);
  assert.equal(pasted.at.size, 0);
});

test('una tecla con Shift o AltGr o un pegado en medio no separan lo que se revisa junto', () => {
  for (const keys of ['shift+a', 'ctrl+alt+e', 'ctrl+v']) {
    const state = wrote([typed('sk-'), key(keys)]);
    const piece = typed('a1B2'.repeat(3));
    assert.equal(verdict(piece), 'allow'); // por sí solo es texto corriente
    const ruling = policy.classify(piece, state);
    assert.equal(ruling.verdict, 'confirm', keys);
    assert.match(ruling.reason, JOINED, keys);
    policy.track(state, piece);
    assert.ok(pendingAt(state).endsWith(HIDDEN) && !pendingAt(state).includes(piece.text), pendingAt(state));
  }
});

test('un dato que se completa detrás de un texto que quizá llegó y no cabía entero también pide permiso y no se enseña', () => {
  for (const next of [typed('DEMO'), key('7'), key('shift+a')]) {
    const state = wrote([typed('a'.repeat(400))]);
    policy.trackOutcome(state, typed('b'.repeat(200) + ' clave='), FAILED);
    const before = pendingAt(state); // lo que consta, el principio de lo que quizá llegó y la marca de que falta texto
    assert.ok(before.startsWith('a'.repeat(400) + 'b') && before.endsWith('b…') && !before.includes('clave'), before.slice(-20));
    const ruling = policy.classify(next, state);
    assert.equal(ruling.verdict, 'confirm', JSON.stringify(next));
    assert.match(ruling.reason, JOINED);
    policy.track(state, next);
    const after = pendingAt(state);
    assert.ok(after.endsWith('b…' + HIDDEN), after.slice(-40)); // nada de lo que estaba a la vista se pierde por el dato
    assert.ok(!after.includes('DEMO'));
    assert.equal(after.length, before.length);
  }
});

test('cada clase de ventana delicada tiene su explicación, y una desconocida recibe la general', () => {
  const general = policy.placeReason('otra-cosa');
  assert.match(general, /delicada/);
  const said = contract.places.kinds.map((kind) => policy.placeReason(kind));
  assert.equal(new Set(said.concat([general])).size, contract.places.kinds.length + 1);
  for (const odd of [undefined, null, 7, 'constructor', '__proto__', 'toString']) assert.equal(policy.placeReason(odd), general);
  assert.match(policy.placeReason('terminal'), /consola/);
  assert.match(policy.placeReason('money'), /banco/);
});

test('en Solo guía no queda ninguna acción que toque el equipo', () => {
  const raw = [{ t: 'click', x: 1, y: 1 }, { t: 'type', text: 'a' }, { t: 'key', keys: 'ctrl+s' }, { t: 'scroll', dy: 2 },
    { t: 'move', x: 1, y: 1 }, { t: 'annotate', shape: 'arrow', x: 1, y: 1, x2: 5, y2: 5 }, { t: 'wait', ms: 100 }];
  const out = policy.normalize(raw, SCREEN, { mode: 'guide' });
  assert.deepEqual(out.items.map((i) => i.t), ['annotate', 'wait']);
  assert.equal(out.dropped, 5);
  assert.ok(out.items.every((i) => !policy.isInput(i)));
});

test('un panel pasa por las reglas de los paneles y no es una acción que toque el equipo', () => {
  const raw = [{ t: 'panel', id: 'Criterio Editorial', title: 'CRITERIO', text: 'uno\r\ndos', x: 2000, extra: 'fuera' }, { t: 'panel_remove', id: 'Criterio Editorial' }];
  const wanted = [{ t: 'panel', id: 'criterio-editorial', title: 'CRITERIO', text: 'uno\ndos', x: 1000 }, { t: 'panel_remove', id: 'criterio-editorial' }];
  for (const mode of ['act', 'guide']) {
    const out = policy.normalize(raw, SCREEN, { mode: mode });
    assert.deepEqual(out.items, wanted, mode);
    assert.equal(out.dropped, 0, mode);
    assert.ok(out.items.every((item) => !policy.isInput(item)), mode);
    assert.ok(out.items.every((item) => policy.toExecutor(item).length === 0), mode);
  }
});

test('un panel sin nombre, o quitar uno sin decir cuál, se descarta y cuenta como no válido', () => {
  const out = policy.normalize([{ t: 'panel', text: 'sin nombre' }, { t: 'panel_remove' }, { t: 'panel', id: '¡¡!!' }], SCREEN);
  assert.deepEqual(out.items, []);
  assert.equal(out.dropped, 3);
});

test('un panel se describe por su título o su nombre', () => {
  assert.equal(policy.describe({ t: 'panel', id: 'criterio', title: 'CRITERIO EDITORIAL' }), 'Panel «CRITERIO EDITORIAL»');
  assert.equal(policy.describe({ t: 'panel', id: 'criterio' }), 'Panel «criterio»');
  assert.equal(policy.describe({ t: 'panel_remove', id: 'criterio' }), 'Quitar el panel «criterio»');
});

test('prepara para el ejecutor solo los campos que usa', () => {
  const { items } = policy.normalize([{ t: 'click', x: 500, y: 500, confirm: 'motivo' }, { t: 'key', keys: 'Control+S' }], SCREEN);
  assert.deepEqual(policy.toExecutor(items[0]), [{ t: 'click', x: 960, y: 540, button: 'left', count: 1 }]);
  assert.deepEqual(policy.toExecutor(items[1]), [{ t: 'key', keys: 'ctrl+s' }]);
});

test('describe cada acción en palabras simples', () => {
  assert.equal(policy.describe({ t: 'key', keys: 'win+r' }), 'Tecla Win+R');
  assert.equal(policy.describe({ t: 'key', keys: 'ctrl+shift+esc' }), 'Tecla Ctrl+Shift+Esc');
  assert.equal(policy.describe({ t: 'click', x: 1, y: 1, button: 'left', count: 2 }), 'Doble clic');
  assert.equal(policy.describe({ t: 'click', x: 1, y: 1, button: 'right', count: 1 }), 'Clic derecho');
  assert.equal(policy.describe({ t: 'type', text: 'hola' }), 'Escribir «hola»');
  assert.equal(policy.describe({ t: 'type', text: 'x'.repeat(200) }).length, 'Escribir «»'.length + 81);
  assert.equal(policy.describe({ t: 'scroll', dy: -3 }), 'Desplazar hacia abajo');
});

// Puntero prestado: la rueda gira en el punto del último clic cuando Live se lo da, y si no, donde esté el puntero.
test('toExecutor le pone a la rueda el punto que recibe, solo si son dos enteros', () => {
  const { items } = policy.normalize([{ t: 'scroll', dy: -3 }], { x: 0, y: 0, w: 1000, h: 1000 }, { mode: 'act' });
  const plain = policy.toExecutor(items[0]);
  assert.equal(plain.length, 1);
  assert.deepEqual(Object.keys(plain[0]).sort(), ['dy', 't']);
  assert.deepEqual(policy.toExecutor(items[0], { x: 300, y: 400 }), [Object.assign({}, plain[0], { x: 300, y: 400 })]);
  for (const bad of [null, undefined, {}, { x: 300 }, { x: 1.5, y: 2 }, { x: '3', y: 4 }]) assert.deepEqual(policy.toExecutor(items[0], bad), plain);
  const click = policy.normalize([{ t: 'click', x: 10, y: 10 }], { x: 0, y: 0, w: 1000, h: 1000 }, { mode: 'act' }).items[0];
  assert.deepEqual(policy.toExecutor(click, { x: 300, y: 400 }), policy.toExecutor(click), 'el punto es solo para la rueda');
});
