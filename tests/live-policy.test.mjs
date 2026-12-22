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
