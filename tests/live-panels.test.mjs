// Paneles de AirPilot Live: las reglas de lo que el modelo puede dejar escrito sobre la pantalla.
// Todo es lógica pura: no hay ventana, captura ni modelo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const panels = require('../lib/live_panels.js');

const panel = (extra) => panels.normalize(Object.assign({ t: 'panel' }, extra));
const filled = (...ids) => {
  const board = panels.createBoard();
  for (const id of ids) board.write(panel({ id: id, title: id.toUpperCase(), text: 'texto de ' + id }));
  return board;
};
const order = (board) => board.stacks().map((stack) => stack.items.map((item) => item.id));

test('un panel necesita un nombre: lo toma de su id o, si falta, de su título', () => {
  assert.equal(panel({ id: 'Criterio Editorial', text: 'x' }).id, 'criterio-editorial');
  assert.equal(panel({ title: 'RECURSOS · fuentes', text: 'x' }).id, 'recursos-fuentes');
  assert.equal(panel({ id: 'Análisis', text: 'x' }).id, 'analisis');
  assert.equal(panel({ id: 7, text: 'x' }).id, '7');
  assert.equal(panel({ text: 'sin nombre' }), null);
  assert.equal(panel({ id: '···', title: '   ' }), null);
  assert.equal(panel({ id: { a: 1 }, text: 'x' }), null);
});

test('el nombre no pasa de 24 letras y no termina en guion', () => {
  const id = panel({ id: 'uno dos tres cuatro cinco seis siete', text: 'x' }).id;
  assert.ok(id.length <= 24, id);
  assert.match(id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
});

test('el texto llega como texto: sin caracteres de control y con sus saltos de línea', () => {
  const made = panel({ id: 'a', text: 'uno\r\ndos\u0000\u001b[31m\ttres\u007f<b>negrita</b>' });
  assert.equal(made.text, 'uno\ndos[31mtres<b>negrita</b>');
});

test('el texto tiene tope de tamaño y de líneas, y el título es una sola línea corta', () => {
  assert.equal(panel({ id: 'a', text: 'x'.repeat(900) }).text.length, panels.MAX_TEXT);
  const lines = panel({ id: 'a', text: Array.from({ length: 30 }, (_, i) => 'línea ' + i).join('\n') }).text.split('\n');
  assert.equal(lines.length, panels.MAX_LINES);
  assert.equal(lines[0], 'línea 0');
  const title = panel({ id: 'a', title: '  Criterio\n\teditorial  ' + 'y'.repeat(200) }).title;
  assert.ok(title.startsWith('Criterio editorial'));
  assert.equal(title.length, panels.MAX_TITLE);
  assert.equal(panel({ id: 'a', title: 42, text: 9 }).title, undefined);
  assert.equal(panel({ id: 'a', title: 42, text: 9 }).text, undefined);
});

test('lo que el modelo no mandó no se inventa', () => {
  assert.deepEqual(panel({ id: 'a', text: 'nuevo' }), { t: 'panel', id: 'a', text: 'nuevo' });
  assert.deepEqual(panel({ id: 'a', x: 'izquierda', y: null, w: {} }), { t: 'panel', id: 'a' });
});

test('las coordenadas y el ancho se ajustan a sus límites', () => {
  assert.deepEqual(panel({ id: 'a', x: -5, y: 4000, w: 5 }), { t: 'panel', id: 'a', x: 0, y: 1000, w: panels.WIDTH.min });
  assert.equal(panel({ id: 'a', w: 5000 }).w, panels.WIDTH.max);
  assert.equal(panel({ id: 'a', x: 12.6 }).x, 13);
});

test('un panel que se reescribe conserva lo que no cambió y no ocupa otro sitio', () => {
  const board = panels.createBoard();
  assert.deepEqual(board.write(panel({ id: 'criterio', title: 'CRITERIO EDITORIAL', text: 'Primera noticia', x: 600, y: 100, w: 300 })), { ok: true, made: true });
  assert.deepEqual(board.write(panel({ id: 'criterio', text: 'Segunda noticia' })), { ok: true, made: false });
  assert.equal(board.size(), 1);
  assert.deepEqual(board.list(), [{ id: 'criterio', title: 'CRITERIO EDITORIAL', text: 'Segunda noticia', x: 600, y: 100, w: 300 }]);
});

test('el panel no se sale de la pantalla por la derecha ni por abajo', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: 'x', x: 990, y: 1000, w: 300 }));
  const [stack] = board.stacks();
  assert.equal(stack.x, 700);
  assert.equal(stack.w, 300);
  assert.ok(stack.y <= panels.LOWEST, String(stack.y));
});

test('caben cuatro paneles: el quinto se rechaza y reescribir uno que existe sigue funcionando', () => {
  assert.equal(panels.MAX_PANELS, 4);
  const board = filled('a', 'b', 'c', 'd');
  assert.deepEqual(board.write(panel({ id: 'e', text: 'no cabe' })), { ok: false, code: 'full' });
  assert.equal(board.size(), 4);
  assert.deepEqual(board.write(panel({ id: 'b', text: 'sí cabe' })), { ok: true, made: false });
  assert.equal(board.remove('a'), true);
  assert.deepEqual(board.write(panel({ id: 'e', text: 'ahora sí' })), { ok: true, made: true });
});

test('el primer panel sin posición va a un sitio por defecto y los siguientes, debajo del último', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: 'x' }));
  board.write(panel({ id: 'b', text: 'y' }));
  const stacks = board.stacks();
  assert.equal(stacks.length, 1);
  assert.deepEqual(stacks[0].items.map((item) => item.id), ['a', 'b']);
  assert.equal(stacks[0].w, panels.WIDTH.initial);
  assert.ok(stacks[0].x + stacks[0].w <= 1000);
});

test('«below» coloca un panel debajo de otro y la pila sale en orden', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: '1', x: 100, y: 100 }));
  board.write(panel({ id: 'b', text: '2', below: 'a' }));
  board.write(panel({ id: 'c', text: '3', below: 'A' }));
  board.write(panel({ id: 'd', text: '4', below: 'b' }));
  assert.deepEqual(order(board), [['a', 'b', 'd', 'c']]);
  assert.deepEqual(board.list().map((item) => item.below), [undefined, 'a', 'a', 'b']);
  assert.equal(board.list()[1].x, undefined); // el que va debajo no tiene posición propia
});

test('con posición propia y sin «below», un panel forma su propia pila', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: '1', x: 100, y: 100 }));
  board.write(panel({ id: 'b', text: '2', x: 600, y: 300, w: 200 }));
  assert.deepEqual(order(board), [['a'], ['b']]);
  assert.deepEqual(board.stacks()[1], { x: 600, y: 300, w: 200, items: [{ id: 'b', title: '', text: '2', kind: 'text' }] });
});

test('darle posición a un panel que estaba debajo de otro lo separa', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: '1', x: 100, y: 100 }));
  board.write(panel({ id: 'b', text: '2', below: 'a' }));
  board.write(panel({ id: 'b', x: 500, y: 500 }));
  assert.deepEqual(order(board), [['a'], ['b']]);
});

test('un «below» que no existe, que apunta a sí mismo o que cierra un círculo se ignora', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: '1', x: 100, y: 100 }));
  board.write(panel({ id: 'b', text: '2', below: 'a' }));
  board.write(panel({ id: 'a', below: 'b' }));      // a debajo de b, que está debajo de a
  board.write(panel({ id: 'a', below: 'a' }));
  board.write(panel({ id: 'b', below: 'fantasma' }));
  assert.deepEqual(order(board), [['a', 'b']]);
  assert.equal(board.stacks()[0].x, 100);
});

test('quitar un panel deja en su sitio a los que tenía debajo', () => {
  const top = panels.createBoard();
  top.write(panel({ id: 'a', text: '1', x: 100, y: 200, w: 250 }));
  top.write(panel({ id: 'b', text: '2', below: 'a' }));
  top.write(panel({ id: 'c', text: '3', below: 'a' }));
  assert.equal(top.remove('a'), true);
  assert.deepEqual(top.stacks(), [{ x: 100, y: 200, w: 250, items: [
    { id: 'b', title: '', text: '2', kind: 'text' }, { id: 'c', title: '', text: '3', kind: 'text' }] }]);

  const middle = panels.createBoard();
  middle.write(panel({ id: 'a', text: '1', x: 100, y: 200 }));
  middle.write(panel({ id: 'b', text: '2', below: 'a' }));
  middle.write(panel({ id: 'd', text: '4', below: 'b' }));
  assert.equal(middle.remove('b'), true);
  assert.deepEqual(order(middle), [['a', 'd']]);
  assert.equal(middle.remove('b'), false);
});

test('la barra animada es un tipo de panel; cualquier otro tipo es texto', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'sonido', kind: 'bars', title: 'LIVE · DEMO' }));
  board.write(panel({ id: 'raro', kind: 'video', text: 'x', x: 1, y: 1 }));
  assert.equal(board.stacks()[0].items[0].kind, 'bars');
  assert.equal(board.stacks()[1].items[0].kind, 'text');
  assert.deepEqual(board.list()[0], { id: 'sonido', title: 'LIVE · DEMO', text: '', kind: 'bars', x: board.stacks()[0].x, y: board.stacks()[0].y, w: board.stacks()[0].w });
});

test('quitar un panel se pide por su nombre', () => {
  assert.deepEqual(panels.normalize({ t: 'panel_remove', id: 'Criterio Editorial' }), { t: 'panel_remove', id: 'criterio-editorial' });
  assert.equal(panels.normalize({ t: 'panel_remove' }), null);
  assert.equal(panels.normalize({ t: 'otra', id: 'a' }), null);
  assert.equal(panels.normalize(null), null);
});

test('limpiar deja el tablero vacío', () => {
  const board = filled('a', 'b');
  board.clear();
  assert.equal(board.size(), 0);
  assert.deepEqual(board.list(), []);
  assert.deepEqual(board.stacks(), []);
});

test('lo que devuelve el tablero son copias: cambiarlas no cambia los paneles', () => {
  const board = filled('a');
  board.list()[0].text = 'cambiado';
  board.stacks()[0].items[0].text = 'cambiado';
  board.stacks()[0].x = 1;
  assert.equal(board.list()[0].text, 'texto de a');
  assert.notEqual(board.stacks()[0].x, 1);
});

test('el tablero no acepta lo que no pasó por las reglas', () => {
  const board = panels.createBoard();
  assert.deepEqual(board.write({ t: 'panel', id: 'Con Mayúsculas', text: '<x>' }), { ok: false, code: 'invalid' });
  assert.deepEqual(board.write(null), { ok: false, code: 'invalid' });
  assert.equal(board.size(), 0);
});

test('el nombre no empieza ni termina en guion, tampoco cuando el corte cae justo en uno', () => {
  assert.equal(panel({ id: '· Recursos', text: 'x' }).id, 'recursos');
  assert.equal(panel({ id: 'Recursos ·', text: 'x' }).id, 'recursos');
  assert.equal(panel({ id: 'a'.repeat(23) + ' b', text: 'x' }).id, 'a'.repeat(23));
});

test('un número que no es finito no sirve de nombre', () => {
  assert.equal(panel({ id: NaN, text: 'x' }), null);
  assert.equal(panel({ id: Infinity, text: 'x' }), null);
});

test('un número escrito como texto vale; un texto vacío no es un cero', () => {
  assert.deepEqual(panel({ id: 'a', x: '250', y: ' 40 ', w: '300' }), { t: 'panel', id: 'a', x: 250, y: 40, w: 300 });
  assert.deepEqual(panel({ id: 'a', x: '', y: '   ' }), { t: 'panel', id: 'a' });
});

test('el título pierde los caracteres de control', () => {
  assert.equal(panel({ id: 'a', title: 'CRI\u0001TE\u007fRIO\u001b' }).title, 'CRITERIO');
});

test('un título recortado no acaba en un espacio', () => {
  assert.equal(panel({ id: 'a', title: 'x'.repeat(59) + ' ' + 'y'.repeat(10) }).title, 'x'.repeat(59));
});

test('un retorno de carro suelto también cuenta como salto de línea', () => {
  assert.equal(panel({ id: 'a', text: 'uno\rdos\r\ntres' }).text, 'uno\ndos\ntres');
});

test('un panel no puede ir debajo de sí mismo: las reglas ya lo descartan', () => {
  assert.deepEqual(panel({ id: 'a', below: 'A' }), { t: 'panel', id: 'a' });
});

test('quitar un panel no se cuela en el tablero como si fuera escribirlo', () => {
  const board = filled('a');
  assert.deepEqual(board.write(panels.normalize({ t: 'panel_remove', id: 'b' })), { ok: false, code: 'invalid' });
  assert.equal(board.size(), 1);
});

test('un panel que ya existe se puede mandar debajo de otro', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: '1', x: 100, y: 100 }));
  board.write(panel({ id: 'b', text: '2', x: 600, y: 300 }));
  board.write(panel({ id: 'b', below: 'a' }));
  assert.deepEqual(order(board), [['a', 'b']]);
});

test('basta una coordenada para que un panel tenga posición propia', () => {
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: '1' }));
  board.write(panel({ id: 'b', text: '2', x: 300 }));
  board.write(panel({ id: 'c', text: '3', y: 500 }));
  assert.deepEqual(order(board), [['a'], ['b'], ['c']]);
});

test('los límites y el sitio por defecto que se documentan son los que aplica el código', () => {
  assert.deepEqual(
    { panels: panels.MAX_PANELS, title: panels.MAX_TITLE, text: panels.MAX_TEXT, lines: panels.MAX_LINES, width: panels.WIDTH, lowest: panels.LOWEST },
    { panels: 4, title: 60, text: 600, lines: 12, width: { min: 120, max: 600, initial: 280 }, lowest: 940 }
  );
  const board = panels.createBoard();
  board.write(panel({ id: 'a', text: 'x' }));
  const [first] = board.stacks();
  assert.deepEqual([first.x, first.y, first.w], [680, 120, 280]);
});
