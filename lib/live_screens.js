'use strict';
/**
 * Pantallas de AirPilot Live: cuál se captura y dónde caen las acciones. Sin Electron ni E/S.
 *
 * Una pantalla es { id, number, primary, bounds, scale, px }. `bounds` va en los puntos de
 * Electron y `px` = { x, y, w, h } en píxeles físicos, que es lo que entiende el ejecutor.
 * La numeración es la de «pantalla N» en AirPilot Clásico: por filas, de arriba abajo y de
 * izquierda a derecha; puede no coincidir con la de Configuración de Windows.
 *
 * Un tamaño, una forma o un puesto en una lista nunca se toman como la identidad de una
 * pantalla. Con más de una, vale la que indicó la persona, y solo mientras la disposición
 * siga igual; si no, Live no captura ni actúa y pregunta.
 */

const MAX_SCREENS = 16;
const WORDS = { uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
const MAIN = new Set(['principal', 'primary', 'main']);
const NUMBER = 'principal|primary|main|1[0-6]|[1-9]|' + Object.keys(WORDS).join('|');
// Solo al empezar la instrucción: «abre la pantalla 2 del tutorial» sigue siendo una instrucción corriente.
const ORDER = new RegExp('^\\s*(?:(?:en|on)\\s+)?(?:(?:la|el|the)\\s+)?(?:(?:pantalla|monitor|screen)\\s+(?:(?:n[uú]mero|number)\\s+)?(' + NUMBER +
  ')|(main|primary)\\s+(?:screen|monitor))(?![\\p{L}\\p{N}])[\\s,.:;-]*(.*)$', 'isu');

function rect(value) {
  if (!value || typeof value !== 'object') return null;
  const r = { x: Math.round(Number(value.x)), y: Math.round(Number(value.y)), width: Math.round(Number(value.width)), height: Math.round(Number(value.height)) };
  return [r.x, r.y, r.width, r.height].every(Number.isFinite) && r.width > 0 && r.height > 0 ? r : null;
}

function byRows(found) {
  let rest = found.slice().sort((a, b) => a.px.y - b.px.y || a.px.x - b.px.x);
  const out = [];
  while (rest.length) {
    // Una pantalla entra en la fila si su centro queda por encima del borde inferior de la primera.
    const floor = rest[0].px.y + rest[0].px.h;
    const row = rest.filter((s) => s.px.y + s.px.h / 2 < floor);
    out.push(...row.sort((a, b) => a.px.x - b.px.x));
    rest = rest.filter((s) => !row.includes(s));
  }
  return out;
}

/**
 * Las pantallas conectadas, numeradas. `toPx(bounds, display)` es la conversión del sistema a
 * píxeles físicos; sin ella se multiplica por la escala de cada pantalla. Cualquier dato dudoso
 * devuelve una lista vacía: un escritorio desconocido, no una suposición.
 */
function list(displays, primaryId, toPx) {
  if (!Array.isArray(displays) || !displays.length || displays.length > MAX_SCREENS) return [];
  const ids = new Set();
  const found = [];
  for (const d of displays) {
    const bounds = d && rect(d.bounds);
    const scale = d ? Number(d.scaleFactor) : NaN;
    if (!bounds || !(scale >= 0.5 && scale <= 10) || d.id === undefined || d.id === null || ids.has(String(d.id))) return [];
    ids.add(String(d.id));
    const real = rect(toPx ? toPx(bounds, d) : { x: bounds.x * scale, y: bounds.y * scale, width: bounds.width * scale, height: bounds.height * scale });
    if (!real) return [];
    found.push({ id: d.id, primary: String(d.id) === String(primaryId), bounds: bounds, scale: scale, px: { x: real.x, y: real.y, w: real.width, h: real.height } });
  }
  return byRows(found).map((s, index) => Object.assign({ number: index + 1 }, s));
}

/** La disposición como [izquierda, arriba, derecha, abajo, dpi] en píxeles físicos, igual que en AirPilot Clásico. */
function layout(all) {
  return all.map((s) => [s.px.x, s.px.y, s.px.x + s.px.w, s.px.y + s.px.h, Math.round(s.scale * 96)]);
}

function key(value) { return value.map((m) => m.join()).sort().join(';'); }

function validLayout(value) {
  return Array.isArray(value) && value.length > 0 && value.length <= MAX_SCREENS && value.every((m) => Array.isArray(m) && m.length === 5 &&
    m.every(Number.isInteger) && m[2] > m[0] && m[3] > m[1] && m[4] >= 48 && m[4] <= 960);
}

function validClaim(said) {
  return Boolean(said) && typeof said === 'object' && !Array.isArray(said) && validLayout(said.layout) &&
    Number.isInteger(said.number) && said.number >= 1 && said.number <= said.layout.length;
}

/** Lo que la persona indicó: el número de la pantalla y la disposición en la que lo dijo. */
function claim(all, number) {
  if (!Array.isArray(all) || !Number.isInteger(number) || number < 1 || number > all.length) return null;
  return { number: number, layout: layout(all) };
}

function lock(all, screen) {
  return Object.assign({}, screen, { total: all.length, layout: layout(all) });
}

/**
 * La pantalla en la que Live trabaja, o por qué no se sabe: 'screens' (Windows no las informó),
 * 'choose' (hay varias y nadie indicó cuál) o 'layout' (cambiaron desde que se indicó).
 */
function resolve(all, said) {
  if (!Array.isArray(all) || !all.length) return { ok: false, code: 'screens' };
  if (all.length === 1) return { ok: true, target: lock(all, all[0]) };
  if (!validClaim(said)) return { ok: false, code: 'choose' };
  if (key(said.layout) !== key(layout(all))) return { ok: false, code: 'layout' };
  return { ok: true, target: lock(all, all[said.number - 1]) };
}

/** ¿Sigue el destino donde estaba? Falso si cambió cualquier pantalla, no solo la suya. */
function still(all, target) {
  if (!target || !Array.isArray(all) || !all.length || !validLayout(target.layout)) return false;
  if (key(layout(all)) !== key(target.layout)) return false;
  const now = all.find((s) => String(s.id) === String(target.id));
  return Boolean(now) && now.px.x === target.px.x && now.px.y === target.px.y && now.px.w === target.px.w && now.px.h === target.px.h;
}

/** La pantalla que contiene el puntero (en puntos de Electron). Si no es exactamente una, ninguna. */
function under(all, point) {
  if (!Array.isArray(all) || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
  const hit = all.filter((s) => point.x >= s.bounds.x && point.x < s.bounds.x + s.bounds.width && point.y >= s.bounds.y && point.y < s.bounds.y + s.bounds.height);
  return hit.length === 1 ? hit[0] : null;
}

/** La captura que corresponde al destino, reconocida por su identificador. Sin él no se adivina. */
function pickSource(sources, target) {
  if (!target || !Array.isArray(sources)) return null;
  const mine = sources.filter((s) => s && s.display_id !== undefined && s.display_id !== null && s.display_id !== '' && String(s.display_id) === String(target.id));
  if (mine.length === 1) return mine[0];
  // Una fuente sin ID en un solo monitor es el caso heredado. Un ID distinto contradice la selección.
  if (target.total === 1 && sources.length === 1 && sources[0]) {
    const id = sources[0].display_id;
    if (id === '' || id === undefined || id === null) return sources[0];
  }
  return null;
}

/** «pantalla 2», «pantalla principal», «screen 2»… al empezar la instrucción. `rest` es lo que sigue. */
function parseOrder(text) {
  if (typeof text !== 'string') return null;
  const m = ORDER.exec(text);
  if (!m) return null;
  const word = String(m[1] || m[2]).toLowerCase();
  const which = MAIN.has(word) ? 'primary' : (WORDS[word] || Number(word));
  return { which: which, rest: m[3].trim() };
}

function named(all, which) {
  if (!Array.isArray(all)) return null;
  if (which === 'primary') return all.find((s) => s.primary) || null;
  return Number.isInteger(which) && which >= 1 && which <= all.length ? all[which - 1] : null;
}

function label(screen) { return 'Pantalla ' + screen.number + (screen.primary ? ' (principal)' : ''); }

/** Lo que muestra el selector de la ventana. Con una sola pantalla no hay nada que mostrar. */
function panel(all, said) {
  if (!Array.isArray(all) || all.length < 2) return { screens: [], selected: null };
  const found = resolve(all, said);
  return { screens: all.map((s) => ({ number: s.number, label: label(s) })), selected: found.ok ? found.target.number : null };
}

module.exports = { MAX_SCREENS, list, layout, claim, validClaim, resolve, still, under, pickSource, parseOrder, named, label, panel };
