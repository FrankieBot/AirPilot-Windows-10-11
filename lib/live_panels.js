'use strict';
/**
 * Paneles de AirPilot Live: notas de texto que el modelo deja fijas sobre la pantalla y reescribe por su
 * nombre, sin que la persona tenga que volver a pedirlo. Sin Electron ni E/S: aquí solo están las reglas
 * de lo que se acepta y el tablero que las guarda mientras dura la conversación.
 *
 * Un panel es texto. Lo que manda el modelo se limpia de caracteres de control, se recorta y la capa lo
 * escribe siempre como texto, nunca como HTML. Solo hay dos tipos: 'text' y 'bars', una barra animada de
 * adorno que la capa rotula como simulación porque AirPilot no mide el sonido.
 *
 * Posición: x, y y w van de 0 a 1000 sobre la pantalla, como las marcas. Un panel con `below` se dibuja
 * justo debajo de otro y lo sigue cuando ese cambia de tamaño o de sitio: no tiene posición propia.
 */

const MAX_PANELS = 4;
const MAX_ID = 24;
const MAX_TITLE = 60;
const MAX_TEXT = 600;
const MAX_LINES = 12;
const WIDTH = Object.freeze({ min: 120, max: 600, initial: 280 });
const LOWEST = 940; // el borde de arriba de una pila no baja de aquí: más abajo no quedaría nada a la vista
const HOME = Object.freeze({ x: 680, y: 120 }); // dónde va el primer panel si el modelo no dice dónde
const KINDS = ['text', 'bars'];

/** El nombre de un panel: minúsculas, sin acentos, con guiones. Vacío si no queda nada. */
function slug(value) {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof text !== 'string') return '';
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '').slice(0, MAX_ID).replace(/-+$/, '');
}

/** Un número del modelo entre dos límites, o undefined si no mandó un número. */
function within(value, min, max) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return undefined;
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : undefined;
}

function line(value) {
  return value.replace(/\s+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, MAX_TITLE).trim();
}

function body(value) {
  const text = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, MAX_TEXT);
  return text.split('\n').slice(0, MAX_LINES).join('\n');
}

/**
 * Una acción de panel del modelo, ya validada, o null. Solo lleva lo que el modelo mandó: lo que falte
 * se conserva al reescribir y toma su valor por defecto al crear.
 */
function normalize(a) {
  if (!a || typeof a !== 'object') return null;
  if (a.t === 'panel_remove') {
    const id = slug(a.id);
    return id ? { t: 'panel_remove', id: id } : null;
  }
  if (a.t !== 'panel') return null;
  const id = slug(a.id) || slug(a.title);
  if (!id) return null;
  const item = { t: 'panel', id: id };
  if (typeof a.title === 'string') item.title = line(a.title);
  if (typeof a.text === 'string') item.text = body(a.text);
  if (typeof a.kind === 'string') item.kind = KINDS.includes(a.kind) ? a.kind : 'text';
  const x = within(a.x, 0, 1000), y = within(a.y, 0, 1000), w = within(a.w, WIDTH.min, WIDTH.max);
  if (x !== undefined) item.x = x;
  if (y !== undefined) item.y = y;
  if (w !== undefined) item.w = w;
  const below = slug(a.below);
  if (below && below !== id) item.below = below;
  return item;
}

/** El tablero de una conversación: los paneles que hay en pantalla, en el orden en que se crearon. */
function createBoard() {
  const all = new Map();

  /** ¿Colgar `id` debajo de `anchor` cerraría un círculo? */
  const loops = (id, anchor) => {
    for (let at = anchor, hops = 0; at && hops <= MAX_PANELS; hops++) {
      if (at === id) return true;
      at = all.get(at) ? all.get(at).below : '';
    }
    return false;
  };

  /** Crea el panel o reescribe el que ya tiene ese nombre. Solo acepta lo que devuelve `normalize`. */
  function write(item) {
    const safe = normalize(item);
    if (!safe || safe.t !== 'panel' || JSON.stringify(safe) !== JSON.stringify(item)) return { ok: false, code: 'invalid' };
    let panel = all.get(safe.id);
    const made = !panel;
    const anchor = safe.below && all.has(safe.below) && !loops(safe.id, safe.below) ? safe.below : '';
    const placed = safe.x !== undefined || safe.y !== undefined;
    if (made) {
      if (all.size >= MAX_PANELS) return { ok: false, code: 'full' };
      const last = [...all.keys()].pop() || '';
      panel = { id: safe.id, title: '', text: '', kind: 'text', x: HOME.x, y: HOME.y, w: WIDTH.initial, below: anchor || (placed ? '' : last) };
      all.set(safe.id, panel);
    } else if (anchor) {
      panel.below = anchor;
    } else if (placed) {
      panel.below = '';
    }
    for (const key of ['title', 'text', 'kind', 'x', 'y', 'w']) {
      if (safe[key] !== undefined) panel[key] = safe[key];
    }
    return { ok: true, made: made };
  }

  /** Quita un panel. Los que tenía debajo ocupan su sitio. */
  function remove(id) {
    const gone = all.get(id);
    if (!gone) return false;
    all.delete(id);
    const under = [...all.values()].filter((panel) => panel.below === id);
    if (gone.below) {
      for (const panel of under) panel.below = gone.below;
    } else if (under.length) {
      const heir = under[0];
      Object.assign(heir, { below: '', x: gone.x, y: gone.y, w: gone.w });
      for (const panel of under.slice(1)) panel.below = heir.id;
    }
    return true;
  }

  const place = (panel) => ({ x: Math.min(panel.x, 1000 - panel.w), y: Math.min(panel.y, LOWEST), w: panel.w });

  /** Lo que dibuja la capa: una pila por cada panel con posición propia, con los que cuelgan de él en orden. */
  function stacks() {
    const column = (panel) => [{ id: panel.id, title: panel.title, text: panel.text, kind: panel.kind }]
      .concat(...[...all.values()].filter((other) => other.below === panel.id).map(column));
    return [...all.values()].filter((panel) => !panel.below).map((root) => Object.assign(place(root), { items: column(root) }));
  }

  /** Lo que se le cuenta al modelo en cada consulta, porque los paneles no salen en la captura. */
  function list() {
    return [...all.values()].map((panel) => Object.assign(
      { id: panel.id, title: panel.title, text: panel.text },
      panel.kind === 'text' ? {} : { kind: panel.kind },
      panel.below ? { below: panel.below } : place(panel)
    ));
  }

  return { write, remove, stacks, list, size: () => all.size, clear: () => { all.clear(); } };
}

module.exports = { MAX_PANELS, MAX_TITLE, MAX_TEXT, MAX_LINES, WIDTH, LOWEST, KINDS, slug, normalize, createBoard };
