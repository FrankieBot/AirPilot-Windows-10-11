import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fresh = require('../lib/live_fresh.js');

// Miradas sintéticas: un fondo liso sobre el que se pintan rectángulos. Ninguna sale de una pantalla real.
const W = 1280, H = 720;
function look(width = W, height = H, shade = 40) {
  return { width, height, data: Buffer.alloc(width * height * 4, shade) };
}
function paint(image, x, y, w, h, shade = 220) {
  const out = { width: image.width, height: image.height, data: Buffer.from(image.data) };
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) {
      if (col < 0 || row < 0 || col >= out.width || row >= out.height) continue;
      const i = (row * out.width + col) * 4;
      out.data[i] = out.data[i + 1] = out.data[i + 2] = shade;
    }
  }
  return out;
}
// El punto 500,500 del modelo cae en el centro de la mirada: (640, 360) en una de 1280 × 720.
const CENTER = [500, 500];

test('la misma pantalla, mirada dos veces, es la misma zona', () => {
  assert.equal(fresh.spot(look(), look(), ...CENTER), 'same');
});

test('si algo apareció donde se iba a hacer clic, la zona cambió', () => {
  const after = paint(look(), 620, 340, 40, 40); // un aviso que tapa el botón
  assert.equal(fresh.spot(look(), after, ...CENTER), 'changed');
});

test('un cambio en otra parte de la pantalla no afecta a la zona del clic', () => {
  const clock = paint(look(), 1200, 690, 60, 20);
  const nearby = paint(look(), 640 + fresh.reach(W) + 1, 300, 80, 120); // justo fuera del parche
  assert.equal(fresh.spot(look(), clock, ...CENTER), 'same');
  assert.equal(fresh.spot(look(), nearby, ...CENTER), 'same');
});

test('un cursor de texto que parpadea dentro de la zona no la da por cambiada', () => {
  const caret = paint(look(), 640, 352, 1, 16);
  assert.equal(fresh.spot(look(), caret, ...CENTER), 'same');
});

test('la zona se mide alrededor del punto que dio el modelo, también en los bordes', () => {
  const corner = paint(look(), W - 12, H - 12, 12, 12);
  assert.equal(fresh.spot(look(), corner, 1000, 1000), 'changed');
  assert.equal(fresh.spot(look(), corner, 0, 0), 'same');
  const origin = paint(look(), 0, 0, 12, 12);
  assert.equal(fresh.spot(look(), origin, 0, 0), 'changed');
  assert.equal(fresh.spot(look(), origin, 1000, 0), 'same');
});

test('la zona es la del punto, no otra con las coordenadas cruzadas', () => {
  const high = paint(look(), 620, 52, 40, 40); // alrededor de (640, 72): el punto 500,100 del modelo
  assert.equal(fresh.spot(look(), high, 500, 100), 'changed');
  assert.equal(fresh.spot(look(), high, 100, 500), 'same');
});

test('en un borde la zona es solo la parte que cabe en la pantalla', () => {
  // En una esquina quedan 25 × 25 píxeles; 48 cambiados son más del 5 % de esos, no de una zona entera.
  assert.equal(fresh.spot(look(), paint(look(), 0, 0, 8, 6), 0, 0), 'changed');
  assert.equal(fresh.spot(look(), paint(look(), W - 8, H - 6, 8, 6), 1000, 1000), 'changed');
  assert.equal(fresh.spot(look(), paint(look(), W - 8, 0, 8, 6), 1000, 0), 'changed');
  assert.equal(fresh.spot(look(), paint(look(), 0, H - 6, 8, 6), 0, 1000), 'changed');
});

test('cambió quiere decir más del 5 % de la zona', () => {
  // El punto 12,0 deja una zona de 40 × 25 = 1000 píxeles: 50 son justo el 5 %.
  assert.equal(fresh.spot(look(), paint(look(), 0, 0, 10, 5), 12, 0), 'same');
  assert.equal(fresh.spot(look(), paint(look(), 0, 0, 17, 3), 12, 0), 'changed'); // 51
});

test('diferencias mínimas de color no cuentan como cambio', () => {
  assert.equal(fresh.TOLERANCE, 24);
  assert.equal(fresh.spot(look(), look(W, H, 60), ...CENTER), 'same'); // 20 de 255: ruido de compresión o de brillo
  assert.equal(fresh.spot(look(), look(W, H, 70), ...CENTER), 'changed');
  const dim = { width: W, height: H, data: Buffer.alloc(W * H * 4, 40 + fresh.TOLERANCE) };
  const bright = { width: W, height: H, data: Buffer.alloc(W * H * 4, 40 + fresh.TOLERANCE + 1) };
  assert.equal(fresh.spot(look(), dim, ...CENTER), 'same');
  assert.equal(fresh.spot(look(), bright, ...CENTER), 'changed');
});

test('basta que cambie un canal de color para que el píxel cuente', () => {
  for (const channel of [0, 1, 2]) {
    const tinted = look();
    for (let i = 0; i < tinted.data.length; i += 4) tinted.data[i + channel] = 200;
    assert.equal(fresh.spot(look(), tinted, ...CENTER), 'changed', 'canal ' + channel);
  }
  const alpha = look();
  for (let i = 3; i < alpha.data.length; i += 4) alpha.data[i] = 255; // la transparencia no es contenido
  assert.equal(fresh.spot(look(), alpha, ...CENTER), 'same');
});

test('el parche crece con la mirada: unos 24 píxeles de medio lado en una de 1280', () => {
  assert.equal(fresh.reach(1280), 24);
  assert.equal(fresh.reach(640), 12);
  assert.equal(fresh.reach(20), 2);
});

test('no se puede comparar el punto entre capturas de distinto tamaño', () => {
  assert.equal(fresh.spot(look(), look(1024, 576), ...CENTER), 'unseen');
  assert.equal(fresh.spot(look(), look(W, 600), ...CENTER), 'unseen');
  assert.equal(fresh.spot(look(), look(1000, H), ...CENTER), 'unseen');
});

test('sin una mirada válida no afirma nada', () => {
  const broken = [null, undefined, {}, { width: W, height: H }, { width: W, height: H, data: Buffer.alloc(10) },
    { width: 0, height: 0, data: Buffer.alloc(0) }, { width: 1.5, height: 2, data: Buffer.alloc(12) }, 'imagen'];
  for (const bad of broken) {
    assert.equal(fresh.spot(bad, look(), ...CENTER), 'unseen');
    assert.equal(fresh.spot(look(), bad, ...CENTER), 'unseen');
  }
  for (const point of [[NaN, 500], [500, undefined], ['a', 'b'], ['500', 500], [500, '500'], [-1, 500], [500, 1001]]) {
    assert.equal(fresh.spot(look(), look(), ...point), 'unseen');
  }
});

// --- Resultado de una acción: ¿cambió algo a la vista entre la mirada de antes y la de después? ---

test('si la pantalla quedó igual después de la acción, lo dice', () => {
  assert.equal(fresh.effect(look(), look()), 'same');
});

test('un cambio en cualquier parte de la pantalla cuenta como efecto', () => {
  assert.equal(fresh.effect(look(), paint(look(), 1200, 690, 6, 4)), 'changed');
  assert.equal(fresh.effect(look(), paint(look(), 0, 0, 4, 3)), 'changed'); // una docena justa, al principio
  assert.equal(fresh.effect(look(), paint(look(), W - 4, H - 3, 4, 3)), 'changed'); // y al final
});

test('menos de una docena de píxeles distintos no es un efecto, como un cursor de texto que parpadea', () => {
  assert.equal(fresh.effect(look(), paint(look(), 640, 352, 1, 11)), 'same');
});

test('el ruido de color por debajo de la tolerancia no es un efecto y la transparencia tampoco', () => {
  assert.equal(fresh.effect(look(), look(W, H, 60)), 'same');
  assert.equal(fresh.effect(look(), look(W, H, 70)), 'changed');
  const alpha = look();
  for (let i = 3; i < alpha.data.length; i += 4) alpha.data[i] = 255;
  assert.equal(fresh.effect(look(), alpha), 'same');
  for (const channel of [0, 1, 2]) {
    const tinted = look();
    for (let i = 0; i < 4 * 12; i += 4) tinted.data[i + channel] = 200;
    assert.equal(fresh.effect(look(), tinted), 'changed', 'canal ' + channel);
  }
});

test('un cambio de dimensiones o una mirada inválida dejan el resultado sin comprobar', () => {
  assert.equal(fresh.effect(look(), look(1024, 576)), 'unseen');
  assert.equal(fresh.effect(look(), look(W, 600)), 'unseen');
  assert.equal(fresh.effect(look(), look(1000, H)), 'unseen');
  for (const bad of [null, undefined, {}, { width: W, height: H, data: Buffer.alloc(10) }, 'imagen']) {
    assert.equal(fresh.effect(bad, look()), 'unseen');
    assert.equal(fresh.effect(look(), bad), 'unseen');
  }
});

// --- Observación continua: ¿cambió la pantalla lo bastante desde la última captura enviada como para consultar otra vez? ---

test('entre dos miradas iguales la pantalla no se movió', () => {
  assert.equal(fresh.moved(look(), look()), 'same');
});

test('un cursor que parpadea o un reloj que cambia de minuto no cuentan como pantalla movida', () => {
  assert.equal(fresh.moved(look(), paint(look(), 300, 300, 2, 20)), 'same');
  assert.equal(fresh.moved(look(), paint(look(), 1200, 700, 60, 7)), 'same'); // 420 píxeles
});

test('un rótulo nuevo, un cambio de plano o una página que se desplaza sí cuentan', () => {
  assert.equal(fresh.moved(look(), paint(look(), 100, 600, 400, 40)), 'changed');
  assert.equal(fresh.moved(look(), look(W, H, 200)), 'changed');
  assert.equal(fresh.moved(look(), paint(look(), W - 60, H - 40, 60, 40)), 'changed'); // en la última esquina
});

test('el umbral es la parte de la pantalla que declara el módulo', () => {
  assert.equal(fresh.MOVED, 0.0005);
  // 0,05 % de 1280 × 720 son 460,8 píxeles: con 460 distintos todavía es la misma pantalla y con 462 ya no.
  assert.equal(fresh.moved(look(), paint(look(), 0, 0, 46, 10)), 'same');
  assert.equal(fresh.moved(look(), paint(look(), 0, 0, 42, 11)), 'changed');
});

test('el ruido de color por debajo de la tolerancia no mueve la pantalla y la transparencia tampoco', () => {
  assert.equal(fresh.moved(look(), look(W, H, 60)), 'same');
  const alpha = look();
  for (let i = 3; i < alpha.data.length; i += 4) alpha.data[i] = 255;
  assert.equal(fresh.moved(look(), alpha), 'same');
});

test('dos miradas que no se pueden comparar no dicen ni que cambió ni que sigue igual', () => {
  assert.equal(fresh.moved(look(), look(1024, 576)), 'unseen');
  for (const bad of [null, undefined, {}, { width: W, height: H, data: Buffer.alloc(10) }, 'imagen']) {
    assert.equal(fresh.moved(bad, look()), 'unseen');
    assert.equal(fresh.moved(look(), bad), 'unseen');
  }
});

test('row: la franja a la altura del punto, a todo lo ancho', () => {
  const [nx, ny] = CENTER; // (640, 360)
  assert.equal(fresh.row(look(), look(), nx, ny), 'same');
  const label = paint(look(), 60, 350, 200, 16); // el nombre de la fila, lejos del punto y a su altura
  assert.equal(fresh.spot(look(), label, nx, ny), 'same');
  assert.equal(fresh.row(look(), label, nx, ny), 'changed');
  assert.equal(fresh.row(look(), paint(look(), 60, 600, 200, 16), nx, ny), 'same'); // a otra altura
  assert.equal(fresh.row(look(), paint(look(), 60, 350, 2, 16), nx, ny), 'same'); // un cursor que parpadea
});

test('row: sin dos miradas comparables o sin punto válido no afirma nada', () => {
  assert.equal(fresh.row(null, look(), 500, 500), 'unseen');
  assert.equal(fresh.row(look(), look(W + 1, H), 500, 500), 'unseen');
  assert.equal(fresh.row(look(), look(), 500, 1001), 'unseen');
  assert.equal(fresh.row(look(), look(), 'a', 500), 'unseen');
});
