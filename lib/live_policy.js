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
const OUTSIDE = ['[escrito fuera de esta ventana: ', ']']; // lo que rodea, en una tarjeta, a lo escrito en otras ventanas
// Cómo se nombra, en la tarjeta, la actividad y lo que se le cuenta al modelo, lo que forma o continúa un dato que parece secreto.
const PART_TEXT = ['Escribir parte de un dato que parece secreto (', ' caracteres)'];
const PART_KEY = 'Tecla que forma parte de un dato que parece secreto';

// Las etiquetas que anuncian un dato secreto y, en LABELLED, lo que las separa de su valor.
const LABEL = '(?<![\\p{L}\\p{N}])(?:password|passwd|passcode|contraseña|contrasena|clave|pin|token|api[ _-]?key|secret|secreto|cvv|cvc)';
const LABELLED = LABEL + '\\s*[:=]\\s*';
// Formas habituales de una clave, un token o un dato de pago. No es una lista completa: lo que no
// reconoce sigue las demás reglas. Las frases de recuperación de una billetera no se detectan.
const SECRET_SHAPES = [
  /-----BEGIN[A-Z0-9 ]*PRIVATE KEY-----/,
  /(?<![A-Za-z0-9])(?:sk-|sk_live_|sk_test_|rk_live_|pk_live_|gh[pousr]_|github_pat_|glpat-|xox[abprs]-|hf_|npm_|shpat_|AIza|ya29\.|AKIA|ASIA)[A-Za-z0-9_.-]{12,}/,
  /(?<![A-Za-z0-9])eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /\bbearer\s+[A-Za-z0-9_.~+/-]{16,}/i,
  new RegExp(LABELLED + '\\S+', 'iu'), // el valor cuenta desde su primer carácter
  // Sin dos puntos ni signo igual, detrás de un espacio, de un salto de línea o de un Tab: una palabra con alguna cifra.
  new RegExp(LABEL + '\\s+(?=\\S*\\p{N})\\S+', 'iu'),
  /(?<!\d)\d{3}-\d{2}-\d{4}(?!\d)/,
  /(?<![A-Za-z0-9])(?=[a-f0-9]*[a-f])(?=[a-f0-9]*\d)[a-f0-9]{32,}(?![A-Za-z0-9])/i,
  /(?<![A-Za-z0-9])(?=[A-Za-z0-9]*[a-z])(?=[A-Za-z0-9]*[A-Z])(?=[A-Za-z0-9]*\d)[A-Za-z0-9]{32,}(?![A-Za-z0-9])/
];
const CARD_SHAPE = /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g;
// Una de esas etiquetas, con sus dos puntos o su signo igual, al final de un texto: todavía sin valor.
const UNFINISHED = new RegExp(LABELLED + '$', 'iu');
// Una de esas etiquetas al final de un texto, sin nada detrás.
const BARE = new RegExp(LABEL + '$', 'iu');
// Lo que se escribe en una ventana, para juntarlo con lo pendiente de ella: caracteres que se conocen; la marca de algo que
// no se conoce (lo pegado, una tecla con Shift o AltGr); la marca de la tecla de espacio; o la de un texto que ya parecía secreto.
const TEXT = 0;
const MARK = 1;
const SPACE = 2;
const SECRET = 3;
const BLANK = Object.freeze({ typed: '', run: '', open: false }); // una ventana sin nada pendiente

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
  secret: 'El texto parece una clave, un token o un número de tarjeta. No lo muestro entero.',
  joined: 'Junto a lo que AirPilot ya escribió en esta ventana, parece una clave, un token o un número de tarjeta. No lo muestro.'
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
const UNCLEAR = 'El ejecutor contestó algo que no se entiende.';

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

/**
 * El primer tramo de `text` con la forma de una clave, un token o un número de tarjeta, alargado hasta el siguiente
 * espacio: { start, end }. Si no hay ninguno, null.
 */
function secretSpan(text) {
  let start = -1;
  let end = -1;
  const first = (index, length) => {
    if (start < 0 || index < start) { start = index; end = index + length; }
  };
  for (const shape of SECRET_SHAPES) {
    const found = shape.exec(text);
    if (found) first(found.index, found[0].length);
  }
  for (const found of text.matchAll(CARD_SHAPE)) {
    const digits = found[0].replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) { first(found.index, found[0].length); break; }
  }
  if (start < 0) return null;
  while (end < text.length && /\S/.test(text[end])) end++;
  return { start: start, end: end };
}

/** ¿El texto tiene la forma de una clave, un token o un número de tarjeta? */
function looksSecret(text) {
  return Boolean(secretSpan(String(text || '')));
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

/**
 * Lo que AirPilot dejó escrito y sin enviar, por ventana: `at` lleva, con el nombre opaco que el ejecutor le da a cada
 * ventana, lo pendiente de ella (`typed`) y si se escribió después del último Enter que llegó a alguna (`fresh`).
 * Para reconocer un dato que parece secreto y llega en trozos lleva además lo que se conoce del final de lo escrito en
 * ella y todavía puede formar uno con lo que se escriba detrás (`run`, con la tecla de espacio como un espacio), y si
 * lo escrito acaba en un dato oculto que lo que se escriba detrás continúa (`open`).
 */
function newState() { return { at: new Map() }; }

/** El nombre de la ventana de una acción. Sin nombre, todas las acciones cuentan como hechas en una misma ventana. */
function place(where) { return typeof where === 'string' ? where : ''; }

function isInput(item) { return Boolean(item && INPUT_KINDS.has(item.t)); }

/**
 * Lo que puede enviar un Enter en la ventana `where`: lo pendiente de ella (`own`) y, aparte, lo escrito en las demás
 * desde el último Enter que llegó a alguna (`others`), en el orden en que cada una empezó a tener algo pendiente.
 */
function pending(state, where) {
  const name = place(where);
  let own = '';
  let others = '';
  if (state && state.at) {
    for (const [window, entry] of state.at) {
      if (window === name) own = entry.typed;
      else if (entry.fresh) others += entry.typed;
    }
  }
  return { own: own, others: others };
}

/** El final de un texto que cabe en `room` caracteres, con la marca delante si falta el principio. */
function tail(text, room) {
  return text.length > room ? CUT + text.slice(text.length - room + CUT.length) : text;
}

/**
 * Lo que enseña la tarjeta: lo escrito fuera de la ventana, entre corchetes; lo pendiente de la ventana; y el texto
 * nuevo, como quedarían juntos. Si no caben, el texto nuevo va entero; de lo pendiente de la ventana se enseña el
 * final; y de lo escrito fuera, el final que quepa en lo que quede, que como poco es su marca.
 */
function shown(own, others, text) {
  const room = MAX_DETAIL - text.length;
  if (!others) return tail(own, room) + text;
  const near = tail(own, room - OUTSIDE[0].length - CUT.length - OUTSIDE[1].length);
  const far = tail(others, room - near.length - OUTSIDE[0].length - OUTSIDE[1].length);
  return OUTSIDE[0] + far + OUTSIDE[1] + near + text;
}

/**
 * allow: se ejecuta. confirm: la persona decide. block: no se ejecuta nunca.
 * Toda acción que pulsa Enter con algo pendiente (la tecla, un atajo que la lleva o un texto con saltos de línea) pide
 * permiso con una tarjeta que enseña lo pendiente: es lo que ese Enter puede enviar. Al llegar lo borra solo el Enter
 * sin más, el de la tecla o el de un salto de línea del texto.
 * Enter con Shift, Ctrl, Alt o la tecla Windows, y Ctrl+M y Ctrl+J, que pueden actuar como Enter, piden el mismo
 * permiso pero al llegar no borran nada: no consta que el programa los tomara por uno.
 * Un texto o una tecla que, con lo pendiente de su ventana, forma o continúa un dato que parece secreto pide permiso y
 * trae en `label` el nombre con que se enseña, que no dice qué se escribe.
 */
function classify(item, state, where) {
  const { own, others } = pending(state, where);
  const waiting = Boolean(own || others);
  const entry = (state && state.at && state.at.get(place(where))) || BLANK;
  if (item.t === 'key') {
    const keys = parseKeys(item.keys);
    if (!keys) return { verdict: 'block', reason: WHY.unknownKey };
    if (keys.key === 'esc' && !keys.mods.length) return { verdict: 'block', reason: WHY.stopKey };
    if (keys.key === 'f8' && !keys.mods.length) return { verdict: 'block', reason: WHY.confirmKey };
    if (keys.mods.includes('win') || keys.key === 'esc' || keys.canonical === 'alt+space') {
      if (keys.key === 'enter' && waiting) return { verdict: 'confirm', reason: WHY.system + ' ' + WHY.enter, detail: shown(own, others, '') };
      return { verdict: 'confirm', reason: WHY.system };
    }
    if (CLOSES.has(keys.canonical)) return { verdict: 'confirm', reason: WHY.close };
    if (keys.key === 'delete') return { verdict: 'confirm', reason: WHY.remove };
    if (keys.key === 'enter' && waiting) return { verdict: 'confirm', reason: WHY.enter, detail: shown(own, others, '') };
    if (ENTER_LIKE.has(keys.canonical) && waiting) return { verdict: 'confirm', reason: WHY.enterLike + ' ' + WHY.enter, detail: shown(own, others, '') };
    const text = written(keys);
    if (text && join(entry, text, keyKind(keys)).part) {
      // De la tecla no se dice cuál es. De un pegado no hay nada que ocultar: conserva su nombre.
      return PASTES.has(keys.canonical) ? { verdict: 'confirm', reason: WHY.joined } : { verdict: 'confirm', reason: WHY.joined, label: PART_KEY };
    }
  }
  if (item.t === 'type') {
    const sends = waiting && item.text.includes('\n'); // el primer Enter del texto saldría con lo pendiente delante
    if (looksSecret(item.text)) {
      return sends ? { verdict: 'confirm', reason: WHY.secret + ' ' + WHY.secretAhead, detail: shown(own, others, '') } : { verdict: 'confirm', reason: WHY.secret };
    }
    // El texto se revisa entero junto a lo que ya se escribió en la ventana: un salto de línea no separa una etiqueta de su valor.
    if (join(entry, item.text, TEXT).part) {
      const label = PART_TEXT[0] + item.text.length + PART_TEXT[1];
      return sends ? { verdict: 'confirm', reason: WHY.joined + ' ' + WHY.secretAhead, detail: shown(own, others, ''), label: label }
        : { verdict: 'confirm', reason: WHY.joined, label: label };
    }
    if (sends) return { verdict: 'confirm', reason: WHY.lines + ' ' + WHY.linesAhead, detail: shown(own, others, item.text) };
    if (item.text.includes('\n')) return { verdict: 'confirm', reason: WHY.lines, detail: item.text };
  }
  if (isInput(item) && item.confirm) return { verdict: 'confirm', reason: WHY.flagged + item.confirm };
  return { verdict: 'allow' };
}

/** Suma a lo pendiente de una ventana un texto que consta que llegó. Si no cabe todo, queda el final y la marca delante dice que falta texto. */
function pend(entry, text) {
  entry.typed = tail(entry.typed + text, MAX_TEXT);
}

/**
 * Suma lo que pudo llegar sin quitar sitio a lo que consta que llegó: si no cabe, queda su principio y la marca detrás.
 * Si lo que consta lo llena todo, el sitio de esa marca sale de su parte más antigua, como en pend, y una sola vez.
 */
function pendMaybe(entry, text) {
  const all = entry.typed + text;
  if (all.length <= MAX_TEXT) { entry.typed = all; return; }
  const room = MAX_TEXT - CUT.length; // lo que cabe delante de la marca de detrás
  let known = entry.typed;
  if (known.length > room && !known.endsWith(CUT)) known = CUT + known.slice(known.length - room + CUT.length);
  entry.typed = (known + text).slice(0, room) + CUT;
}

/**
 * Cómo queda lo pendiente de una ventana al escribir en ella algo más: cuánto se conserva de lo que había (`keep`), qué
 * se le suma (`add`), cómo quedan `run` y `open`, y si lo escrito forma o continúa un dato que parece secreto (`part`).
 * - Con un dato oculto al final, lo que se escribe hasta el primer espacio lo continúa y no se suma.
 * - Si lo que había y lo nuevo tienen, juntos, la forma de un dato, ese tramo se cambia por la marca: el valor que llega
 *   detrás de su etiqueta se oculta desde la etiqueta.
 * - Lo que no se conoce (lo pegado, una tecla con Shift o AltGr) no separa lo que se revisa junto.
 */
function join(entry, text, kind) {
  let keep = entry.typed.length;
  if (kind === SECRET) return { keep: keep, add: text, run: '', open: true, part: true };
  let run = entry.run;
  let rest = text;
  let part = false;
  if (entry.open) {
    if (kind === SPACE) return { keep: keep, add: text, run: '', open: false, part: false };
    const taken = kind === MARK ? rest.length : /^\S*/.exec(rest)[0].length;
    part = taken > 0;
    rest = rest.slice(taken);
    if (!rest) return { keep: keep, add: '', run: '', open: true, part: part };
  }
  if (kind !== TEXT) {
    // Lo que no se conoce, justo detrás de una etiqueta, es su valor. En otro sitio no separa lo que se revisa junto:
    // la tecla de espacio cuenta como un espacio y lo demás no suma nada.
    const label = kind === MARK ? UNFINISHED.exec(run) : null;
    if (label) return { keep: keep - (run.length - label.index), add: HIDDEN, run: '', open: true, part: true };
    return { keep: keep, add: rest, run: kind === SPACE ? run + ' ' : run, open: false, part: part };
  }
  let add = '';
  for (;;) {
    const all = run + rest;
    const span = secretSpan(all);
    if (!span) return { keep: keep, add: add + rest, run: all, open: false, part: part };
    part = true;
    // Solo en la primera vuelta puede empezar el dato en lo que ya estaba pendiente: esa parte deja de enseñarse.
    if (span.start < run.length) keep -= run.length - span.start;
    else add += rest.slice(0, span.start - run.length);
    add += HIDDEN;
    rest = all.slice(span.end);
    run = '';
    if (!rest) return { keep: keep, add: add, run: '', open: true, part: true };
  }
}

/**
 * Anota en la ventana `where` algo que se escribió o, con `maybe`, que pudo escribirse; `kind` dice qué es.
 * Desde ahora hace preguntar al Enter de cualquier ventana.
 */
function note(state, where, text, kind, maybe) {
  if (!text) return;
  const name = place(where);
  let entry = state.at.get(name);
  if (!entry) {
    entry = { typed: '', run: '', open: false, fresh: false };
    state.at.set(name, entry);
  }
  const next = join(entry, text, kind);
  // Lo que de `run` pasa a formar parte del dato deja de enseñarse, si sigue a la vista al final de lo pendiente.
  const gone = entry.typed.length - next.keep;
  if (gone > 0 && entry.typed.endsWith(entry.run.slice(-gone))) entry.typed = entry.typed.slice(0, next.keep);
  (maybe ? pendMaybe : pend)(entry, next.add);
  entry.open = next.open;
  entry.run = next.run.slice(-(MAX_TEXT - CUT.length));
  entry.fresh = true;
}

/** Un clic o Tab llevan el cursor a otra parte: el dato oculto al final de lo pendiente de la ventana se da por terminado. */
function settle(state, where) {
  const entry = state.at.get(place(where));
  if (entry) entry.open = false;
}

/**
 * Tab que llegó a la ventana `where`: lleva el cursor a otra parte, como un clic, y justo detrás de una etiqueta la separa
 * de lo que se escriba después, igual que un espacio. En otro sitio no cambia lo que se revisa junto.
 */
function tabbed(state, where) {
  settle(state, where);
  const entry = state.at.get(place(where));
  if (entry && BARE.test(entry.run)) entry.run += ' ';
}

/**
 * Anota un Enter que llegó a la ventana `where`: lo pendiente de esa ventana se da por enviado. Lo de las demás sigue
 * pendiente para el Enter de cada una, y deja de hacer preguntar fuera de ella hasta que AirPilot vuelva a escribir allí.
 * Lo que se conoce de lo escrito en la ventana se conserva, con su salto de línea, para revisarlo junto a lo que venga después.
 */
function sent(state, where) {
  const name = place(where);
  const before = state.at.get(name);
  state.at.delete(name);
  for (const entry of state.at.values()) entry.fresh = false;
  if (before && before.run) {
    state.at.set(name, { typed: '', run: (before.run + '\n').slice(-(MAX_TEXT - CUT.length)), open: false, fresh: false });
  }
}
/**
 * Enter con otra tecla que llegó a la ventana `where`. Lo pendiente sigue ahí, porque no consta que se enviara; para
 * revisar lo que se escriba después cuenta como un salto de línea, igual que un Enter.
 */
function broke(state, where) {
  const entry = state.at.get(place(where));
  if (!entry) return;
  entry.run = (entry.run + '\n').slice(-(MAX_TEXT - CUT.length));
  entry.open = false;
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

/** Qué clase de escritura deja una tecla que escribe: el espacio, algo que no se conoce o un carácter que sí. */
function keyKind(keys) {
  if (keys.key === 'space') return SPACE;
  return keys.mods.length ? MARK : TEXT;
}

/** Anota como llegadas a la ventana `where` las primeras `count` acciones de toExecutor(item). */
function arrived(state, item, count, where) {
  if (item.t === 'type') {
    // Un dato secreto no vuelve a enseñarse cuando el próximo Enter pregunte qué se escribió: de sus líneas queda la marca.
    const secret = looksSecret(item.text);
    // Cada línea que llegó se suma a lo pendiente de la ventana y cada Enter que llegó lo borra.
    for (const action of toExecutor(item).slice(0, count)) {
      if (action.t === 'key') sent(state, where);
      else if (secret) note(state, where, HIDDEN, SECRET);
      else note(state, where, action.text, TEXT);
    }
  } else if (item.t === 'key' && count > 0) {
    const keys = parseKeys(item.keys);
    // Solo el Enter sin más da lo pendiente por enviado: con Shift, Ctrl, Alt o la tecla Windows puede ser un salto de línea o un atajo.
    if (keys && keys.canonical === 'enter') sent(state, where);
    else if (keys && keys.key === 'enter') broke(state, where);
    else if (keys && keys.key === 'tab') tabbed(state, where);
    // Lo pegado no se conoce y de una tecla suelta se sabe solo la tecla, pero el próximo Enter puede enviarlos igual que un texto.
    else if (keys) note(state, where, written(keys), keyKind(keys));
  } else if (item.t === 'click' && count > 0) {
    settle(state, where);
  }
}

/** Anota una acción que llegó entera a la ventana `where`: el texto tecleado queda pendiente hasta el próximo Enter en ella. */
function track(state, item, where) {
  arrived(state, item, toExecutor(item).length, where);
}

/** ¿Dice la respuesta del ejecutor que hizo entero un lote de `total` acciones? Solo con `ok` true y esa misma cuenta. */
function whole(outcome, total) {
  return Boolean(outcome) && outcome.ok === true && outcome.count === total;
}

/**
 * Lo que contestó el ejecutor a un lote, tal cual si es una de sus dos respuestas: que lo hizo entero o que se negó
 * (`ok` false). Cualquier otra cosa se lee como un fallo sin cuenta, que no da nada por hecho ni por enviado.
 */
function answered(batch, outcome) {
  if (whole(outcome, batch.length) || (outcome && outcome.ok === false)) return outcome;
  return { ok: false, error: UNCLEAR };
}

/**
 * Anota lo que de una acción llegó al equipo, según lo que contestó el ejecutor: toda, si dice que hizo el lote entero;
 * si se negó a medias, las acciones de toExecutor(item) que dice haber hecho; y si no dice ni lo uno ni lo otro, lo
 * que pudo llegar.
 */
function trackOutcome(state, item, outcome, where) {
  const total = toExecutor(item).length;
  if (whole(outcome, total)) { arrived(state, item, total, where); return; }
  const count = outcome && outcome.ok === false ? outcome.count : undefined;
  if (Number.isInteger(count) && count >= 0 && count < total) { arrived(state, item, count, where); return; }
  // Sin una cuenta que pueda ser cierta no se sabe qué llegó. Se anota lo que pudo quedar escrito o pegado y nada se da
  // por enviado: el próximo Enter pregunta de más antes que de menos.
  if (item.t === 'type') {
    const secret = looksSecret(item.text);
    note(state, where, secret ? HIDDEN : item.text, secret ? SECRET : TEXT, true);
  } else if (item.t === 'key') {
    const keys = parseKeys(item.keys);
    if (keys) note(state, where, written(keys), keyKind(keys), true);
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

module.exports = { MAX_ACTIONS, MAX_SCROLL, normalize, parseKeys, classify, track, trackOutcome, answered, newState, isInput, toExecutor, describe, looksSecret, placeReason };
