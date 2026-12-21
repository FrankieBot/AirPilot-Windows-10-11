// Pantallas de AirPilot Live con monitores ficticios. Nada aquí lee el equipo.
// Las disposiciones son inventadas: no copian la de ningún equipo real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const screens = require('../lib/live_screens.js');

const display = (id, x, y, width, height, scaleFactor) => ({ id: id, scaleFactor: scaleFactor === undefined ? 1 : scaleFactor, bounds: { x: x, y: y, width: width, height: height } });
// Tres pantallas iguales: la principal, una a su izquierda y otra encima. Dos tienen coordenadas negativas.
const TRIO = [display(11, 0, 0, 1920, 1080), display(22, -1920, 0, 1920, 1080), display(33, 0, -1080, 1920, 1080)];
const trio = () => screens.list(TRIO, 11);
const source = (id) => ({ display_id: id, thumbnail: { tag: id } });

test('numera por filas, de arriba abajo y de izquierda a derecha, y marca la principal', () => {
  const all = trio();
  assert.deepEqual(all.map((s) => [s.number, s.id, s.primary]), [[1, 33, false], [2, 22, false], [3, 11, true]]);
  assert.deepEqual(all.map((s) => s.px), [
    { x: 0, y: -1080, w: 1920, h: 1080 },
    { x: -1920, y: 0, w: 1920, h: 1080 },
    { x: 0, y: 0, w: 1920, h: 1080 }
  ]);
});

test('una fila de pantallas a distinta altura sigue siendo una fila', () => {
  const all = screens.list([display(1, 0, 0, 1920, 1080), display(2, 1920, 200, 1280, 720), display(3, -1280, -100, 1280, 1024)], 1);
  assert.deepEqual(all.map((s) => s.id), [3, 1, 2]);
});

test('con escalas mezcladas usa los píxeles físicos que da el sistema, no una multiplicación', () => {
  // Principal de 2560 × 1440 al 150 % y otra de 1920 × 1080 al 100 % a su derecha.
  const mixed = [display(1, 0, 0, 1707, 960, 1.5), display(2, 1707, 0, 1920, 1080, 1)];
  const physical = { 1: { x: 0, y: 0, width: 2560, height: 1440 }, 2: { x: 2560, y: 0, width: 1920, height: 1080 } };
  const all = screens.list(mixed, 1, (bounds, d) => physical[d.id]);
  assert.deepEqual(all.map((s) => s.px), [{ x: 0, y: 0, w: 2560, h: 1440 }, { x: 2560, y: 0, w: 1920, h: 1080 }]);
  assert.deepEqual(screens.layout(all), [[0, 0, 2560, 1440, 144], [2560, 0, 4480, 1080, 96]]);
});

test('sin conversión del sistema multiplica por la escala de cada pantalla', () => {
  const all = screens.list([display(1, 0, 0, 1536, 864, 1.25)], 1);
  assert.deepEqual(all[0].px, { x: 0, y: 0, w: 1920, h: 1080 });
});

test('una lista de pantallas dudosa es un escritorio desconocido', () => {
  const bad = [
    [], null, 'pantallas',
    [display(1, 0, 0, 0, 1080)],
    [display(1, 0, 0, 1920, NaN)],
    [display(1, 0, 0, 1920, 1080, 0)],
    [display(1, 0, 0, 1920, 1080), display(1, 1920, 0, 1920, 1080)],
    [{ id: 1, scaleFactor: 1 }],
    Array.from({ length: 17 }, (_, i) => display(i + 1, i * 1920, 0, 1920, 1080))
  ];
  for (const value of bad) assert.deepEqual(screens.list(value, 1), [], JSON.stringify(value));
  assert.deepEqual(screens.list(TRIO, 11, () => null), []);
  assert.deepEqual(screens.resolve([], null), { ok: false, code: 'screens' });
});

test('con una sola pantalla no hay nada que elegir', () => {
  const all = screens.list([display(7, 0, 0, 1920, 1080)], 7);
  const found = screens.resolve(all, null);
  assert.equal(found.ok, true);
  assert.equal(found.target.number, 1);
  assert.equal(found.target.total, 1);
  assert.equal(screens.resolve(all, { number: 3, layout: [[0, 0, 5, 5, 96]] }).ok, true);
});

test('entre varias pantallas no escoge por su cuenta: ni la principal, ni la primera, ni por tamaño', () => {
  assert.deepEqual(screens.resolve(trio(), null), { ok: false, code: 'choose' });
  const uneven = screens.list([display(1, 0, 0, 1920, 1080), display(2, 1920, 0, 3840, 2160)], 1);
  assert.deepEqual(screens.resolve(uneven, undefined), { ok: false, code: 'choose' });
});

test('usa la pantalla que la persona indicó mientras la disposición siga igual', () => {
  const all = trio();
  const claim = screens.claim(all, 2);
  assert.deepEqual(claim, { number: 2, layout: [[0, -1080, 1920, 0, 96], [-1920, 0, 0, 1080, 96], [0, 0, 1920, 1080, 96]] });
  const found = screens.resolve(all, claim);
  assert.equal(found.ok, true);
  assert.deepEqual([found.target.id, found.target.number, found.target.total], [22, 2, 3]);
  assert.deepEqual(found.target.px, { x: -1920, y: 0, w: 1920, h: 1080 });
  assert.deepEqual(found.target.layout, claim.layout);
});

test('una indicación hecha con otra disposición ya no vale', () => {
  const claim = screens.claim(trio(), 2);
  const moved = screens.list([TRIO[0], TRIO[1], display(33, 1920, 0, 1920, 1080)], 11);
  const fewer = screens.list([TRIO[0], TRIO[1]], 11);
  const scaled = screens.list([TRIO[0], display(22, -1920, 0, 1920, 1080, 1.25), TRIO[2]], 11, (bounds) => bounds);
  for (const now of [moved, fewer, scaled]) assert.deepEqual(screens.resolve(now, claim), { ok: false, code: 'layout' });
});

test('una indicación mal formada es como no haber dicho nada', () => {
  const all = trio();
  const layout = screens.layout(all);
  for (const claim of [{ number: 0, layout: layout }, { number: 4, layout: layout }, { number: 2.5, layout: layout }, { number: '2', layout: layout },
    { number: 2 }, { number: 2, layout: 'x' }, 'pantalla 2', 2, []]) {
    assert.deepEqual(screens.resolve(all, claim), { ok: false, code: 'choose' }, JSON.stringify(claim));
  }
  assert.equal(screens.claim(all, 9), null);
});

test('detecta que las pantallas cambiaron después de fijar el destino', () => {
  const target = screens.resolve(trio(), screens.claim(trio(), 3)).target;
  assert.equal(screens.still(trio(), target), true);
  assert.equal(screens.still(screens.list([TRIO[0], TRIO[1]], 11), target), false);
  assert.equal(screens.still(screens.list([display(11, 0, 0, 2560, 1440), TRIO[1], TRIO[2]], 11), target), false);
  assert.equal(screens.still(screens.list([display(99, 0, 0, 1920, 1080), TRIO[1], TRIO[2]], 99), target), false);
  assert.equal(screens.still([], target), false);
  assert.equal(screens.still(trio(), null), false);
});

test('la pantalla bajo el puntero es una sola o ninguna', () => {
  const all = trio();
  assert.equal(screens.under(all, { x: -1, y: 5 }).id, 22);
  assert.equal(screens.under(all, { x: 0, y: -1 }).id, 33);
  assert.equal(screens.under(all, { x: 1919, y: 1079 }).id, 11);
  assert.equal(screens.under(all, { x: 1920, y: 10 }), null);
  assert.equal(screens.under(all, { x: -1920, y: -5 }), null);
  assert.equal(screens.under(all, null), null);
  assert.equal(screens.under(all, { x: 'a', y: 1 }), null);
});

test('la captura se reconoce por el identificador de la pantalla, nunca por su posición en la lista', () => {
  const target = screens.resolve(trio(), screens.claim(trio(), 2)).target;
  assert.equal(screens.pickSource([source('11'), source('22'), source('33')], target).thumbnail.tag, '22');
  assert.equal(screens.pickSource([source(22), source(11)], target).thumbnail.tag, 22);
  assert.equal(screens.pickSource([source(''), source(''), source('')], target), null);
  assert.equal(screens.pickSource([source('11'), source('33')], target), null);
  assert.equal(screens.pickSource([source('22'), source('22')], target), null);
  assert.equal(screens.pickSource([], target), null);
  assert.equal(screens.pickSource(null, target), null);
});

test('con una sola pantalla y una sola captura no hay con qué confundirla', () => {
  const only = screens.resolve(screens.list([display(7, 0, 0, 1920, 1080)], 7), null).target;
  assert.equal(screens.pickSource([source('')], only).thumbnail.tag, '');
  assert.equal(screens.pickSource([source(''), source('')], only), null);
});

test('entiende «pantalla N» al empezar la instrucción, en español y en inglés', () => {
  const cases = [
    ['pantalla 2', 2, ''], ['Pantalla principal', 'primary', ''], ['  la pantalla número 3 ', 3, ''],
    ['monitor dos', 2, ''], ['en la pantalla 3, abre el Bloc de notas', 3, 'abre el Bloc de notas'],
    ['Pantalla 1: busca el botón Guardar', 1, 'busca el botón Guardar'], ['screen 2', 2, ''],
    ['on screen four open Notepad', 4, 'open Notepad'], ['main screen', 'primary', ''], ['primary monitor. click Save', 'primary', 'click Save'],
    ['pantalla 16', 16, '']
  ];
  for (const [text, which, rest] of cases) assert.deepEqual(screens.parseOrder(text), { which: which, rest: rest }, text);
});

test('no confunde una instrucción corriente con una orden de pantalla', () => {
  for (const text of ['pon el video en pantalla completa', 'pantalla completa', 'abre la pantalla 2 del tutorial', 'pantalla 2x', 'pantalla 0',
    'pantalla 17', 'pantalla', 'screenshot 2', 'comparte pantalla', '', null]) {
    assert.equal(screens.parseOrder(text), null, String(text));
  }
});

test('busca la pantalla nombrada y no inventa una que no existe', () => {
  const all = trio();
  assert.equal(screens.named(all, 2).id, 22);
  assert.equal(screens.named(all, 'primary').id, 11);
  assert.equal(screens.named(all, 4), null);
  assert.equal(screens.named([], 'primary'), null);
});

test('prepara el selector de la ventana solo cuando hay más de una pantalla', () => {
  const all = trio();
  assert.deepEqual(screens.panel(all, screens.claim(all, 3)), {
    screens: [{ number: 1, label: 'Pantalla 1' }, { number: 2, label: 'Pantalla 2' }, { number: 3, label: 'Pantalla 3 (principal)' }],
    selected: 3
  });
  assert.equal(screens.panel(all, null).selected, null);
  assert.equal(screens.panel(all, screens.claim(screens.list([TRIO[0], TRIO[1]], 11), 1)).selected, null);
  assert.deepEqual(screens.panel(screens.list([display(7, 0, 0, 1920, 1080)], 7), null), { screens: [], selected: null });
  assert.deepEqual(screens.panel([], null), { screens: [], selected: null });
});

test('una fuente con identificador contrario no sustituye al destino aunque esté sola', () => {
  const only = { id: 11, total: 1 };
  assert.equal(screens.pickSource([{ display_id: '22' }], only), null);
  assert.equal(screens.pickSource([{ display_id: 0 }], only), null);
  const match = { display_id: '11' };
  assert.equal(screens.pickSource([match], only), match);
  const absent = {};
  assert.equal(screens.pickSource([absent], only), absent);
});
