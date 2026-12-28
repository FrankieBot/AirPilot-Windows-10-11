'use strict';
/**
 * Reglas de AirPilot Live para lo que pide el modelo: qué se acepta, qué
 * necesita la confirmación de la persona y qué se bloquea. Sin Electron ni E/S.
 */
const panels = require('./live_panels');

const MAX_ACTIONS = 12;
const MAX_TEXT = 500;
const MAX_LINES = 20;
const MAX_REASON = 120;
const MAX_WAIT_MS = 3000;
// Desplazamiento en muescas de la rueda: positivo sube. El ejecutor convierte cada muesca a la unidad de Windows.
const MAX_SCROLL = 10;

const MODIFIERS = ['ctrl', 'alt', 'shift', 'win'];
const ALIASES = { control: 'ctrl', meta: 'win', escape: 'esc', del: 'delete' };
const NAMED = new Set(['enter', 'tab', 'esc', 'space', 'backspace', 'delete', 'up', 'down', 'left', 'right',
  'home', 'end', 'pageup', 'pagedown', 'printscreen']);
const LABELS = { ctrl: 'Ctrl', alt: 'Alt', shift: 'Shift', win: 'Win', esc: 'Esc', enter: 'Enter', tab: 'Tab',
  space: 'Space', backspace: 'Backspace', delete: 'Delete', up: 'Up', down: 'Down', left: 'Left', right: 'Right',
  home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown', printscreen: 'PrintScreen' };
const CLOSES = new Set(['alt+f4', 'ctrl+w', 'ctrl+f4', 'ctrl+shift+w', 'ctrl+q']);
const INPUT_KINDS = new Set(['move', 'click', 'type', 'key', 'scroll']);
const SHAPES = ['box', 'circle', 'arrow', 'line', 'text'];
const PASTED = '[algo pegado del portapapeles]';
const PASTES = new Set(['ctrl+v', 'ctrl+shift+v']); // pegar, y pegar sin formato
// Muchos programas reciben Ctrl+M como un retorno de carro y Ctrl+J como un salto de línea, igual que si llegara Enter.
const ENTER_LIKE = new Set(['ctrl+m', 'ctrl+j', 'ctrl+shift+m', 'ctrl+shift+j']);
const HIDDEN = '[un dato que parece secreto]';
const SHOWN = 4; // caracteres de un dato secreto que se enseñan para que la persona lo reconozca
const MAX_DETAIL = 600; // lo que la tarjeta de permiso enseña de un detalle (lib/live_confirm.js)
const CUT = '…'; // donde aparece, falta texto: lo pendiente no cabía entero

// Formas habituales de una clave, un token o un dato de pago. No es una lista completa: lo que no
// reconoce sigue las demás reglas. Las frases de recuperación de una billetera no se detectan.
const SECRET_SHAPES = [
  /-----BEGIN[A-Z0-9 ]*PRIVATE KEY-----/,
  /(?<![A-Za-z0-9])(?:sk-|sk_live_|sk_test_|rk_live_|pk_live_|gh[pousr]_|github_pat_|glpat-|xox[abprs]-|hf_|npm_|shpat_|AIza|ya29\.|AKIA|ASIA)[A-Za-z0-9_.-]{12,}/,
  /(?<![A-Za-z0-9])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /\bbearer\s+[A-Za-z0-9_.~+/-]{16,}/i,
  /(?<![\p{L}\p{N}])(?:password|passwd|passcode|contraseña|contrasena|clave|pin|token|api[ _-]?key|secret|secreto|cvv|cvc)\s*[:=]\s*\S{3,}/iu,
  /(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)/,
  /(?<![A-Za-z0-9])(?=[a-f0-9]*[a-f])(?=[a-f0-9]*\d)[a-f0-9]{32,}(?![A-Za-z0-9])/i,
  /(?<![A-Za-z0-9])(?=[A-Za-z0-9]*[a-z])(?=[A-Za-z0-9]*[A-Z])(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{32,}(?![A-Za-z0-9])/
];
const CARD_SHAPE = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;

const WHY = {
  stopKey: 'Esc queda reservada para que tú detengas a AirPilot.',
  confirmKey: 'F8 queda reservada para que tú des permiso.',
  unknownKey: 'Tecla no reconocida.',
  system: 'Abre funciones del sistema, como el menú Inicio o Ejecutar.',
  close: 'Puede cerrar una ventana o una aplicación.',
  remove: 'Puede borrar contenido o archivos.',
  enter: 'Enter puede enviar o ejecutar lo que AirPilot haya escrito o pegado desde su último Enter.',
  enterLike: 'Esta combinación puede actuar como Enter.',
  lines: 'El texto incluye saltos de línea; cada uno pulsa Enter y puede enviar o ejecutar.',
  linesAhead: 'El primero también puede enviar lo que AirPilot haya escrito o pegado desde su último Enter, que aparece delante.',
  secretAhead: 'Tiene saltos de línea, y el primero pulsa Enter: puede enviar lo que AirPilot haya escrito o pegado desde su último Enter, que es lo que aparece aquí.',
  flagged: 'El modelo marcó esta acción como delicada: ',
  secret: 'El texto parece una clave, un token o un número de tarjeta. No lo muestro entero.'
};
const PLACES = {
  terminal: 'Caería en una consola: lo que se escribe ahí puede ejecutarse como una orden.',
  system: 'Caería en una herramienta de administración de Windows, como el Registro o los servicios.',
  vault: 'Caería en un gestor de contraseñas o una billetera.',
  money: 'Caería en una ventana de banco, pagos o inversiones.',
  signin: 'Caería en una pantalla de inicio de sesión o de contraseñas.',
  unknown: 'Windows no dijo de qué programa es la ventana donde caería.'
};
const ANY_PLACE = 'Caería en una ventana delicada.';

/** Por qué una ventana espera el permiso de la persona, según la categoría que devuelve el ejecutor. */
function placeReason(kind) {
  return typeof kind === 'string' && Object.hasOwn(PLACES, kind) ? PLACES[kind] : ANY_PLACE;
}

function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let n = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
  }
  return sum % 10 === 0;
}

/** ¿El texto tiene la forma de una clave, un token o un número de tarjeta? */
function looksSecret(text) {
  const value = String(text || '');
  if (SECRET_SHAPES.some((shape) => shape.test(value))) return true;
  return (value.match(CARD_SHAPE) || []).some((found) => {
    const digits = found.replace(/\D/g, '');
    return digits.length >= 13 && digits.length <= 19 && luhn(digits);
  });
}

function clampInt(value, min, max) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
}

function plain(text) {
  // Sin caracteres de control: lo que llega del modelo se muestra y se teclea como texto, nunca como órdenes.
  return String(text).replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '');
}

function parseKeys(raw) {
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (!text || text.length > 40 || !/^[a-zA-Z0-9 +]+$/.test(text)) return null;
  const mods = new Set();
  let key = '';
  for (const part of text.toLowerCase().split(/[+\s]+/).filter(Boolean)) {
    const name = ALIASES[part] || part;
    if (MODIFIERS.includes(name)) { mods.add(name); continue; }
    const known = NAMED.has(name) || /^[a-z0-9]$/.test(name) || /^f([1-9]|1[0-2])$/.test(name);
    if (!known || key) return null;
    key = name;
  }
  const ordered = MODIFIERS.filter((m) => mods.has(m));
  return { mods: ordered, key: key, canonical: ordered.concat(key ? [key] : []).join('+') };
}

function normShape(a) {
  const point = (v, fallback) => {
    const n = clampInt(v === undefined ? fallback : v, 0, 1000);
    return n === null ? 0 : n;
  };
  return {
    shape: SHAPES.includes(a.shape) ? a.shape : 'box',
    x: point(a.x), y: point(a.y), x2: point(a.x2, a.x), y2: point(a.y2, a.y),
    text: typeof a.text === 'string' ? a.text.slice(0, 120) : ''
  };
}

function typedText(raw) {
  if (typeof raw !== 'string') return '';
  const lines = plain(raw.replace(/\r\n?/g, '\n')).slice(0, MAX_TEXT).split('\n');
  if (lines.length <= MAX_LINES) return lines.join('\n');
  return lines.slice(0, MAX_LINES).join('\n') + '\n';
}

const REF = /^c[a-f0-9]{12}-\d{1,2}$/;

/**
 * «Pulsar» un botón de la lista de controles (lib/live_controls.js) por su referencia. Para todos los frenos es un
 * clic izquierdo en el centro de ese botón, con `press` y `name` de más; lo que cambia es cómo llega al equipo.
 * Una referencia que no está en la lista de este paso, o cuyo punto cae fuera de la pantalla capturada, no vale.
 */
function pressItem(a, m, refs) {
  const ref = typeof a.ref === 'string' && REF.test(a.ref) ? a.ref : '';
  const found = ref && refs && Object.prototype.hasOwnProperty.call(refs, ref) ? refs[ref] : null;
  if (!found || !Number.isInteger(found.x) || !Number.isInteger(found.y) || typeof found.name !== 'string' || !found.name) return null;
  if (found.x < m.x || found.y < m.y || found.x >= m.x + m.w || found.y >= m.y + m.h) return null;
  const span = (value, from, size) => (size > 1 ? Math.round(((value - from) / (size - 1)) * 1000) : 0);
  return { t: 'click', x: found.x, y: found.y, nx: span(found.x, m.x, m.w), ny: span(found.y, m.y, m.h), button: 'left', count: 1, press: ref, name: found.name.slice(0, 96) };
}

function one(a, m, guide, refs) {
  if (!a || typeof a !== 'object') return null;
  const t = String(a.t || '');
  if (t === 'annotate') return { t: 'annotate', shape: normShape(a) };
  if (t === 'annotations_clear') return { t: 'annotations_clear' };
  // Un panel es una nota sobre la pantalla: no toca el equipo, así que también vale en Solo guía.
  if (t === 'panel' || t === 'panel_remove') return panels.normalize(a);
  if (t === 'wait') {
    const ms = clampInt(a.ms, 0, MAX_WAIT_MS);
    return ms ? { t: 'wait', ms: ms } : null;
  }
  if (guide || !(INPUT_KINDS.has(t) || t === 'press')) return null;
  let item = null;
  if (t === 'press') {
    item = pressItem(a, m, refs);
    if (!item) return null;
  } else if (t === 'move' || t === 'click') {
    const nx = clampInt(a.x, 0, 1000), ny = clampInt(a.y, 0, 1000);
    if (nx === null || ny === null) return null;
    // 1000 es el último píxel de la pantalla capturada, no el primero de la vecina.
    item = { t: t, x: m.x + Math.round((nx / 1000) * (m.w - 1)), y: m.y + Math.round((ny / 1000) * (m.h - 1)), nx: nx, ny: ny };
    if (t === 'click') { item.button = a.button === 'right' ? 'right' : 'left'; item.count = a.count === 2 ? 2 : 1; }
  } else if (t === 'type') {
    const text = typedText(a.text);
    if (!text) return null;
    item = { t: 'type', text: text };
  } else if (t === 'key') {
    const keys = parseKeys(a.keys);
    if (!keys) return null;
    item = { t: 'key', keys: keys.canonical };
  } else {
    const dy = clampInt(a.dy, -MAX_SCROLL, MAX_SCROLL);
    if (!dy) return null;
    item = { t: 'scroll', dy: dy };
  }
  if (typeof a.confirm === 'string') {
    const reason = plain(a.confirm).trim().slice(0, MAX_REASON);
    if (reason) item.confirm = reason;
  }
  return item;
}

/** Convierte la lista del modelo en acciones validadas, en su orden. `dropped` cuenta las que no pasaron. */
function normalize(raw, metrics, options) {
  if (!Array.isArray(raw)) return { items: [], dropped: 0 };
  const guide = Boolean(options && options.mode === 'guide');
  const items = [];
  for (const a of raw) {
    if (items.length >= MAX_ACTIONS) break;
    const item = one(a, metrics, guide, options && options.refs);
    if (item) items.push(item);
  }
  return { items: items, dropped: raw.length - items.length };
}

function newState() { return { typed: '' }; }

function isInput(item) { return Boolean(item && INPUT_KINDS.has(item.t)); }

/** Lo pendiente seguido del texto nuevo, como quedarían juntos. Si no caben en la tarjeta, de lo pendiente se enseña el final. */
function ahead(typed, text) {
  const room = MAX_DETAIL - text.length;
  return (typed.length > room ? CUT + typed.slice(typed.length - room + CUT.length) : typed) + text;
}

/**
 * allow: se ejecuta. confirm: la persona decide. block: no se ejecuta nunca.
 * Toda acción que pulsa Enter con algo pendiente (la tecla, un atajo que la lleva o un texto con saltos de línea) pide
 * permiso con una tarjeta que enseña lo pendiente: es lo que ese Enter puede enviar, y al llegar lo borra.
 * Ctrl+M y Ctrl+J piden el mismo permiso porque pueden actuar como Enter, pero al llegar no borran nada: no consta
 * que el programa los tomara por uno.
 */
function classify(item, state) {
  const typed = (state && state.typed) || '';
  if (item.t === 'key') {
    const keys = parseKeys(item.keys);
    if (!keys) return { verdict: 'block', reason: WHY.unknownKey };
    if (keys.key === 'esc' && !keys.mods.length) return { verdict: 'block', reason: WHY.stopKey };
    if (keys.key === 'f8' && !keys.mods.length) return { verdict: 'block', reason: WHY.confirmKey };
    if (keys.mods.includes('win') || keys.key === 'esc' || keys.canonical === 'alt+space') {
      if (keys.key === 'enter' && typed) return { verdict: 'confirm', reason: WHY.system + ' ' + WHY.enter, detail: typed };
      return { verdict: 'confirm', reason: WHY.system };
    }
    if (CLOSES.has(keys.canonical)) return { verdict: 'confirm', reason: WHY.close };
    if (keys.key === 'delete') return { verdict: 'confirm', reason: WHY.remove };
    if (keys.key === 'enter' && typed) return { verdict: 'confirm', reason: WHY.enter, detail: typed };
    if (ENTER_LIKE.has(keys.canonical) && typed) return { verdict: 'confirm', reason: WHY.enterLike + ' ' + WHY.enter, detail: typed };
  }
  if (item.t === 'type') {
    const sends = typed && item.text.includes('\n'); // el primer Enter del texto saldría con lo pendiente delante
    if (looksSecret(item.text)) {
      return sends ? { verdict: 'confirm', reason: WHY.secret + ' ' + WHY.secretAhead, detail: typed } : { verdict: 'confirm', reason: WHY.secret };
    }
    if (sends) return { verdict: 'confirm', reason: WHY.lines + ' ' + WHY.linesAhead, detail: ahead(typed, item.text) };
    if (item.text.includes('\n')) return { verdict: 'confirm', reason: WHY.lines, detail: item.text };
  }
  if (isInput(item) && item.confirm) return { verdict: 'confirm', reason: WHY.flagged + item.confirm };
  return { verdict: 'allow' };
}

/** Suma a lo pendiente un texto que consta que llegó. Si no cabe todo, queda el final y la marca delante dice que falta texto. */
function pend(state, text) {
  const all = state.typed + text;
  state.typed = all.length > MAX_TEXT ? CUT + all.slice(all.length - MAX_TEXT + CUT.length) : all;
}

/**
 * Suma lo que pudo llegar sin quitar sitio a lo que consta que llegó: si no cabe, queda su principio y la marca detrás.
 * Si lo que consta lo llena todo, el sitio de esa marca sale de su parte más antigua, como en pend, y una sola vez.
 */
function pendMaybe(state, text) {
  const all = state.typed + text;
  if (all.length <= MAX_TEXT) { state.typed = all; return; }
  const room = MAX_TEXT - CUT.length; // lo que cabe delante de la marca de detrás
  let known = state.typed;
  if (known.length > room && !known.endsWith(CUT)) known = CUT + known.slice(known.length - room + CUT.length);
  state.typed = (known + text).slice(0, room) + CUT;
}

/**
 * Lo que una tecla puede dejar en un campo, que el próximo Enter enviaría igual que un texto: lo pegado, con o sin
 * formato; una letra o un número sueltos; y, con su nombre entre corchetes, el espacio y lo que lleva Shift o AltGr
 * (Ctrl+Alt), porque lo que escriben no se ve o depende del teclado. Un atajo o cualquier otra tecla, nada.
 */
function written(keys) {
  if (PASTES.has(keys.canonical)) return PASTED;
  if (keys.mods.includes('win') || keys.mods.includes('ctrl') !== keys.mods.includes('alt')) return '';
  if (keys.key !== 'space' && !/^[a-z0-9]$/.test(keys.key)) return '';
  return keys.mods.length || keys.key === 'space' ? '[' + keys.canonical + ']' : keys.key;
}

/** Anota como llegadas al equipo las primeras `count` acciones de toExecutor(item). */
function arrived(state, item, count) {
  if (item.t === 'type') {
    // Un dato secreto no vuelve a enseñarse cuando el próximo Enter pregunte qué se escribió: de sus líneas queda la marca.
    const secret = looksSecret(item.text);
    // Cada línea que llegó se suma a lo pendiente y cada Enter que llegó lo borra.
    for (const action of toExecutor(item).slice(0, count)) {
      if (action.t === 'key') state.typed = '';
      else pend(state, secret ? HIDDEN : action.text);
    }
  } else if (item.t === 'key' && count > 0) {
    const keys = parseKeys(item.keys);
    if (keys && keys.key === 'enter') state.typed = '';
    // Lo pegado no se conoce y de una tecla suelta se sabe solo la tecla, pero el próximo Enter puede enviarlos igual que un texto.
    else if (keys) pend(state, written(keys));
  }
}

/** Anota una acción que llegó entera al equipo: el texto tecleado queda pendiente hasta el próximo Enter. */
function track(state, item) {
  arrived(state, item, toExecutor(item).length);
}

/**
 * Anota lo que de una acción llegó al equipo, según lo que contestó el ejecutor: toda, si la hizo; si se negó a medias,
 * las acciones de toExecutor(item) que dice haber hecho; y si no lo dice, lo que pudo llegar.
 */
function trackOutcome(state, item, outcome) {
  const total = toExecutor(item).length;
  if (outcome && outcome.ok) { arrived(state, item, total); return; }
  const count = outcome ? outcome.count : undefined;
  if (Number.isInteger(count) && count >= 0 && count < total) { arrived(state, item, count); return; }
  // Sin una cuenta que pueda ser cierta no se sabe qué llegó. Se anota lo que pudo quedar escrito o pegado y nada se da
  // por enviado: el próximo Enter pregunta de más antes que de menos.
  if (item.t === 'type') {
    pendMaybe(state, looksSecret(item.text) ? HIDDEN : item.text);
  } else if (item.t === 'key') {
    const keys = parseKeys(item.keys);
    if (keys) pendMaybe(state, written(keys));
  }
}

/**
 * Acciones para desktop.live_actions. Un texto con saltos de línea se teclea línea a línea con Enter.
 * `at` es el punto del último clic cuando el puntero se presta: ahí gira la rueda, y no donde esté la mano.
 */
function toExecutor(item, at) {
  if (item.t === 'move') return [{ t: 'move', x: item.x, y: item.y }];
  // Pulsar por nombre: el ejecutor comprueba ese punto como si fuera un clic y no toca nada; pulsa lib/live_controls.js.
  if (item.t === 'click' && item.press) return [{ t: 'click', x: item.x, y: item.y, button: 'left', count: 1, dry: true }];
  if (item.t === 'click') return [{ t: 'click', x: item.x, y: item.y, button: item.button, count: item.count }];
  if (item.t === 'key') return [{ t: 'key', keys: item.keys }];
  if (item.t === 'scroll') {
    return [at && Number.isInteger(at.x) && Number.isInteger(at.y) ? { t: 'scroll', dy: item.dy, x: at.x, y: at.y } : { t: 'scroll', dy: item.dy }];
  }
  if (item.t !== 'type') return [];
  const out = [];
  item.text.split('\n').forEach((line, index) => {
    if (index) out.push({ t: 'key', keys: 'enter' });
    if (line) out.push({ t: 'type', text: line });
  });
  return out;
}

function keyLabel(part) {
  if (LABELS[part]) return LABELS[part];
  return part.toUpperCase();
}

function describe(item) {
  if (item.t === 'key') return 'Tecla ' + String(item.keys).split('+').map(keyLabel).join('+');
  if (item.t === 'click') {
    if (item.press) return 'Pulsar el botón «' + item.name + '»';
    if (item.button === 'right') return 'Clic derecho';
    return item.count === 2 ? 'Doble clic' : 'Clic';
  }
  if (item.t === 'type') {
    if (looksSecret(item.text)) {
      return 'Escribir un dato que parece secreto («' + item.text.slice(0, SHOWN).replace(/\n/g, ' ') + '…», ' + item.text.length + ' caracteres)';
    }
    const text = item.text.replace(/\n/g, ' ⏎ ');
    return 'Escribir «' + (text.length > 80 ? text.slice(0, 80) + '…' : text) + '»';
  }
  if (item.t === 'move') return 'Mover el puntero';
  if (item.t === 'scroll') return item.dy > 0 ? 'Desplazar hacia arriba' : 'Desplazar hacia abajo';
  if (item.t === 'wait') return 'Esperar';
  if (item.t === 'panel') return 'Panel «' + (item.title || item.id) + '»';
  if (item.t === 'panel_remove') return 'Quitar el panel «' + item.id + '»';
  return 'Anotar en pantalla';
}

module.exports = { MAX_ACTIONS, MAX_SCROLL, normalize, parseKeys, classify, track, trackOutcome, newState, isInput, toExecutor, describe, looksSecret, placeReason };
