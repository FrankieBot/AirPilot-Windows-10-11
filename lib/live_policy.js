'use strict';
/**
 * Reglas de AirPilot Live para lo que pide el modelo: qué se acepta, qué
 * necesita la confirmación de la persona y qué se bloquea. Sin Electron ni E/S.
 */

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
const PASTED = '[lo que haya en el portapapeles]';

const WHY = {
  stopKey: 'Esc queda reservada para que tú detengas a AirPilot.',
  confirmKey: 'F8 queda reservada para que tú des permiso.',
  unknownKey: 'Tecla no reconocida.',
  system: 'Abre funciones del sistema, como el menú Inicio o Ejecutar.',
  close: 'Puede cerrar una ventana o una aplicación.',
  remove: 'Puede borrar contenido o archivos.',
  enter: 'Enter puede enviar o ejecutar lo que se acaba de escribir.',
  lines: 'El texto incluye saltos de línea; cada uno pulsa Enter y puede enviar o ejecutar.',
  flagged: 'El modelo marcó esta acción como delicada: '
};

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

function one(a, m, guide) {
  if (!a || typeof a !== 'object') return null;
  const t = String(a.t || '');
  if (t === 'annotate') return { t: 'annotate', shape: normShape(a) };
  if (t === 'annotations_clear') return { t: 'annotations_clear' };
  if (t === 'wait') {
    const ms = clampInt(a.ms, 0, MAX_WAIT_MS);
    return ms ? { t: 'wait', ms: ms } : null;
  }
  if (guide || !INPUT_KINDS.has(t)) return null;
  let item = null;
  if (t === 'move' || t === 'click') {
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
    const item = one(a, metrics, guide);
    if (item) items.push(item);
  }
  return { items: items, dropped: raw.length - items.length };
}

function newState() { return { typed: '' }; }

function isInput(item) { return Boolean(item && INPUT_KINDS.has(item.t)); }

/** allow: se ejecuta. confirm: la persona decide. block: no se ejecuta nunca. */
function classify(item, state) {
  const typed = (state && state.typed) || '';
  if (item.t === 'key') {
    const keys = parseKeys(item.keys);
    if (!keys) return { verdict: 'block', reason: WHY.unknownKey };
    if (keys.key === 'esc' && !keys.mods.length) return { verdict: 'block', reason: WHY.stopKey };
    if (keys.key === 'f8' && !keys.mods.length) return { verdict: 'block', reason: WHY.confirmKey };
    if (keys.mods.includes('win') || keys.key === 'esc' || keys.canonical === 'alt+space') return { verdict: 'confirm', reason: WHY.system };
    if (CLOSES.has(keys.canonical)) return { verdict: 'confirm', reason: WHY.close };
    if (keys.key === 'delete') return { verdict: 'confirm', reason: WHY.remove };
    if (keys.key === 'enter' && typed) return { verdict: 'confirm', reason: WHY.enter, detail: typed };
  }
  if (item.t === 'type' && item.text.includes('\n')) return { verdict: 'confirm', reason: WHY.lines, detail: item.text };
  if (isInput(item) && item.confirm) return { verdict: 'confirm', reason: WHY.flagged + item.confirm };
  return { verdict: 'allow' };
}

/** Anota lo ejecutado: el texto tecleado queda pendiente hasta el próximo Enter. */
function track(state, item) {
  if (item.t === 'type') {
    const cut = item.text.lastIndexOf('\n');
    state.typed = cut === -1 ? (state.typed + item.text).slice(-MAX_TEXT) : item.text.slice(cut + 1);
  } else if (item.t === 'key') {
    const keys = parseKeys(item.keys);
    if (keys && keys.key === 'enter') state.typed = '';
    // Lo pegado no se conoce, pero el próximo Enter puede enviarlo o ejecutarlo igual que lo tecleado.
    else if (keys && keys.canonical === 'ctrl+v') state.typed = (state.typed + PASTED).slice(-MAX_TEXT);
  }
}

/** Acciones para desktop.live_actions. Un texto con saltos de línea se teclea línea a línea con Enter. */
function toExecutor(item) {
  if (item.t === 'move') return [{ t: 'move', x: item.x, y: item.y }];
  if (item.t === 'click') return [{ t: 'click', x: item.x, y: item.y, button: item.button, count: item.count }];
  if (item.t === 'key') return [{ t: 'key', keys: item.keys }];
  if (item.t === 'scroll') return [{ t: 'scroll', dy: item.dy }];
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
    if (item.button === 'right') return 'Clic derecho';
    return item.count === 2 ? 'Doble clic' : 'Clic';
  }
  if (item.t === 'type') {
    const text = item.text.replace(/\n/g, ' ⏎ ');
    return 'Escribir «' + (text.length > 80 ? text.slice(0, 80) + '…' : text) + '»';
  }
  if (item.t === 'move') return 'Mover el puntero';
  if (item.t === 'scroll') return item.dy > 0 ? 'Desplazar hacia arriba' : 'Desplazar hacia abajo';
  if (item.t === 'wait') return 'Esperar';
  return 'Anotar en pantalla';
}

module.exports = { MAX_ACTIONS, MAX_SCROLL, normalize, parseKeys, classify, track, newState, isInput, toExecutor, describe };
