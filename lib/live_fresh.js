'use strict';
/**
 * Segunda mirada de AirPilot Live: compara dos capturas locales de la misma pantalla para saber
 * si lo que el modelo vio sigue ahí antes de un clic (`spot`), si algo cambió a la vista después
 * de una acción (`effect`) y, al observar, si la pantalla cambió lo bastante como para consultar
 * otra vez (`moved`). Sin Electron ni E/S: las miradas llegan como { width, height, data }
 * con cuatro bytes por píxel, y no se guardan ni se envían a nadie.
 *
 * Dos imágenes de dimensiones distintas no se pueden comparar, incluso si ambas tienen píxeles válidos.
 * Los umbrales son un punto de partida sin medir en un equipo real.
 */

const TOLERANCE = 24;    // diferencia por canal (0 a 255) que todavía cuenta como el mismo píxel
const PATCH = 24 / 1280; // medio lado de la zona alrededor del punto, como parte del ancho de la mirada
const STALE = 0.05;      // parte de la zona que debe verse distinta para decir que cambió
const EFFECT = 12;       // píxeles distintos en toda la mirada para decir que una acción dejó algo a la vista
const MOVED = 0.0005;    // parte de la mirada que debe verse distinta para que observar justifique otra consulta

function usable(look) {
  return Boolean(look) && Number.isInteger(look.width) && Number.isInteger(look.height) && look.width > 0 && look.height > 0 &&
    Boolean(look.data) && look.data.length === look.width * look.height * 4;
}

/** Medio lado, en píxeles de la mirada, de la zona que se compara alrededor de un punto. */
function reach(width) {
  return Math.max(2, Math.round(width * PATCH));
}

function differs(a, b, i) {
  // Los tres canales de color; el cuarto byte es la transparencia y no es contenido.
  return Math.abs(a[i] - b[i]) > TOLERANCE || Math.abs(a[i + 1] - b[i + 1]) > TOLERANCE || Math.abs(a[i + 2] - b[i + 2]) > TOLERANCE;
}

/**
 * La zona alrededor de un punto del modelo (0 a 1000) entre dos miradas:
 * 'same' si sigue igual, 'changed' si cambió, 'unseen' si no se puede afirmar nada.
 */
function spot(before, after, nx, ny) {
  if (!usable(before) || !usable(after)) return 'unseen';
  if (typeof nx !== 'number' || typeof ny !== 'number' || !(nx >= 0 && nx <= 1000 && ny >= 0 && ny <= 1000)) return 'unseen';
  if (before.width !== after.width || before.height !== after.height) return 'unseen';
  const w = before.width, h = before.height, r = reach(w);
  const cx = Math.round((nx / 1000) * (w - 1)), cy = Math.round((ny / 1000) * (h - 1));
  const x0 = Math.max(0, cx - r), x1 = Math.min(w - 1, cx + r), y0 = Math.max(0, cy - r), y1 = Math.min(h - 1, cy + r);
  let off = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (differs(before.data, after.data, (y * w + x) * 4)) off += 1;
    }
  }
  return off / ((x1 - x0 + 1) * (y1 - y0 + 1)) > STALE ? 'changed' : 'same';
}

/**
 * Lo que una acción dejó a la vista, entre la mirada de antes y la de después: 'changed' si algo cambió,
 * 'same' si la pantalla quedó igual, 'unseen' si no se puede afirmar nada. Que algo cambiara no prueba
 * que fuera por la acción ni que sea lo que se buscaba; que nada cambiara sí dice que no dejó nada a la vista.
 */
function effect(before, after) {
  if (!usable(before) || !usable(after)) return 'unseen';
  if (before.width !== after.width || before.height !== after.height) return 'unseen';
  let off = 0;
  for (let i = 0; i < before.data.length; i += 4) {
    if (differs(before.data, after.data, i) && ++off >= EFFECT) return 'changed';
  }
  return 'same';
}

/**
 * Al observar: la pantalla entre la última captura que vio el modelo y la de ahora. 'same' si no cambió lo
 * bastante como para gastar otra consulta (un cursor que parpadea, el reloj), 'changed' si sí, 'unseen' si
 * no se pueden comparar. Es un ahorro, no un freno: quien no pueda comparar decide qué hace.
 */
function moved(before, after) {
  if (!usable(before) || !usable(after)) return 'unseen';
  if (before.width !== after.width || before.height !== after.height) return 'unseen';
  const enough = before.width * before.height * MOVED;
  let off = 0;
  for (let i = 0; i < before.data.length; i += 4) {
    if (differs(before.data, after.data, i) && ++off > enough) return 'changed';
  }
  return 'same';
}

module.exports = { spot, effect, moved, reach, usable, TOLERANCE, MOVED };
