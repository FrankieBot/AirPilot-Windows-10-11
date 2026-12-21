'use strict';
/**
 * Segunda mirada de AirPilot Live: compara dos capturas locales de la misma pantalla para saber
 * si lo que el modelo vio sigue ahí. Sin Electron ni E/S: las miradas llegan como
 * { width, height, data } con cuatro bytes por píxel, y no se guardan ni se envían a nadie.
 *
 * Los umbrales son un punto de partida sin medir en un equipo real.
 */

const TOLERANCE = 24;    // diferencia por canal (0 a 255) que todavía cuenta como el mismo píxel
const PATCH = 24 / 1280; // medio lado de la zona alrededor del punto, como parte del ancho de la mirada
const STALE = 0.05;      // parte de la zona que debe verse distinta para decir que cambió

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
  if (before.width !== after.width || before.height !== after.height) return 'changed';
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

module.exports = { spot, reach, usable, TOLERANCE };
