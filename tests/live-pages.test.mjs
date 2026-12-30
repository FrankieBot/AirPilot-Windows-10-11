// Contrato entre las páginas de AirPilot Live, sus puentes (preload) y el proceso principal.
// No abre un navegador: lee los archivos y comprueba que cada pieza que una parte usa
// exista en la otra. Un nombre que cambie en un solo lado deja un botón sin efecto, y eso
// no lo detecta ninguna prueba de la lógica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const all = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].sort();

const page = read('live.html');
const renderer = read('live_renderer.js');
const bridge = read('live_preload.js');
const main = read('live_main.js');
// La capa: su página, su guion y, para lo que da igual dónde esté escrito, las dos cosas juntas.
const layerPage = read('overlay.html');
const layerCode = read('overlay_renderer.js');
const layer = layerPage + '\n' + layerCode;
const layerBridge = read('overlay_preload.js');

const ids = (html) => all(html, /\sid="([^"]+)"/g);

const require = createRequire(import.meta.url);
const watchRules = require('../lib/live_watch.js');
const liveConfig = require('../lib/live_config.js');
const liveLocal = require('../lib/live_local.js');

// Un DOM de mentira, lo justo para ejecutar el script de una página y mirar qué escribe y dónde.
// Sirve para lo que una lectura del archivo no prueba: qué queda en pantalla después de un evento.
function fakeNode(tag, id) {
  const listeners = {};
  const classes = new Set();
  const paint = new Proxy({}, { get: (_target, key) => (key === 'measureText' ? () => ({ width: 10 }) : () => {}), set: () => true });
  return {
    tag: tag, id: id || '', hidden: false, disabled: false, value: '', textContent: '', className: '', src: '', title: '', placeholder: '', style: {}, children: [],
    scrollTop: 0, scrollHeight: 0, width: 0, height: 0,
    classList: { toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); }, contains: (name) => classes.has(name) },
    append(...kids) { this.children.push(...kids); },
    appendChild(kid) { this.children.push(kid); return kid; },
    replaceChildren(...kids) { this.children = kids; },
    addEventListener(name, listener) { (listeners[name] = listeners[name] || []).push(listener); },
    fire(name, event) { for (const listener of listeners[name] || []) listener(event || {}); },
    focus() {},
    getContext: () => paint
  };
}

/** Los elementos con id de una página, con el `hidden` que traen escrito. */
function fakeDocument(html) {
  const nodes = new Map();
  for (const m of html.matchAll(/<(\w+)((?:\s[^>]*)?)>/g)) {
    const id = /\sid="([^"]+)"/.exec(m[2]);
    if (!id) continue;
    const node = fakeNode(m[1], id[1]);
    node.hidden = /\shidden(?=[\s/]|$)/.test(m[2]);
    for (const name of ['title', 'placeholder']) {
      const written = new RegExp('\\s' + name + '="([^"]*)"').exec(m[2]);
      if (written) node[name] = written[1];
    }
    nodes.set(id[1], node);
  }
  const find = (id) => nodes.get(id) || null;
  const listeners = {};
  return {
    nodes: nodes,
    getElementById: find,
    querySelector: (selector) => find(String(selector).replace(/^#/, '')),
    createElement: (tag) => fakeNode(tag),
    addEventListener(name, listener) { (listeners[name] = listeners[name] || []).push(listener); },
    fire(name, event) { for (const listener of listeners[name] || []) listener(event || {}); }
  };
}

const timers = { setInterval: () => 0, clearInterval: () => {} };
const settle = async () => { for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve)); };

/** La capa en marcha: devuelve sus elementos y lo que el proceso principal le enviaría por cada canal. */
function stageLayer() {
  const document = fakeDocument(layerPage);
  const feed = {};
  const window = {
    innerWidth: 1000, innerHeight: 1000, addEventListener() {},
    overlayApi: { onShapes: (cb) => { feed.shapes = cb; }, onPanels: (cb) => { feed.panels = cb; }, onPrompt: (cb) => { feed.prompt = cb; } }
  };
  vm.runInNewContext(layerCode, Object.assign({ window: window, document: document }, timers));
  return { part: (id) => document.nodes.get(id), feed: feed };
}

const STORED = {
  provider: 'claude', model: 'claude-opus-5-5', effort: 'max', mode: 'act', paceMs: 400, voiceLanguage: 'es',
  limits: { perHour: 40, perDay: 200 }, watch: { everySec: 15, asks: 12, minutes: 7 }
};

/**
 * La ventana de Live en marcha, con un proceso principal de mentira que guarda los ajustes con las reglas reales.
 * `options.voice`: lo que contesta el dictado; sin él, no se entendió nada.
 */
async function stageWindow(options = {}) {
  const document = fakeDocument(page);
  const r = {
    saved: [], asked: 0, config: liveConfig.merge(STORED), event: null, part: (id) => document.nodes.get(id),
    calls: [], // lo que la ventana le pidió arrancar o detener al proceso principal, en orden
    turns: [], // el turno de dictado con que pidió arrancar cada instrucción; lo que escribe la persona no lleva ninguno
    key: (name) => document.fire('keydown', { key: name, preventDefault() {} }) // una tecla pulsada con la ventana delante
  };
  r.lines = (kind) => document.nodes.get('log').children.filter((line) => line.className === 'msg ' + kind).map((line) => line.textContent);
  const usage = { hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } };
  const window = {
    liveApi: {
      onEvent: (cb) => { r.event = cb; },
      getConfig: async () => r.config,
      setConfig: async (patch) => {
        const fails = r.unsaved > 0; // `r.unsaved`: cuántos guardados fallan desde ahora
        if (fails) r.unsaved -= 1;
        else { r.saved.push(patch); r.config = liveConfig.merge(r.config, patch); }
        const answer = r.config;
        // `r.slow`: una lista. Mientras exista, cada guardado se aplica al llegar, como en la app, pero su respuesta,
        // sea el ajuste guardado o el fallo, espera a que la prueba la suelte con `r.slow[n]()`, en el orden que quiera.
        if (r.slow) await new Promise((resolve) => r.slow.push(resolve));
        if (fails) throw new Error('no se pudo guardar');
        return answer;
      },
      // `r.usage`: lo que el proceso principal contesta desde ahora. `r.noUsage`: no contesta, falla.
      usage: async () => { r.asked += 1; if (r.noUsage) throw new Error('sin consumo'); return r.usage || usage; },
      screens: async () => ({ screens: [], selected: null }),
      voiceCheck: async () => ({ warning: '' }),
      voice: options.voice || (async () => ({ ok: false })),
      start: async (text, from, turn) => { r.calls.push('start:' + text); r.from = from; r.turns.push(turn); return r.answer || { ok: true }; }, // `r.answer`: lo que el bucle contesta a la instrucción siguiente
      stop: async () => { r.calls.push('stop'); return { ok: true }; },
      clear: async () => ({ ok: true }),
      confirm: async () => ({ ok: true })
    }
  };
  vm.runInNewContext(renderer, Object.assign({ window: window, document: document }, timers));
  await settle();
  return r;
}

test('cada elemento que usa la ventana de Live existe en su página', () => {
  const used = all(renderer, /\$\('#([A-Za-z][\w-]*)'\)/g);
  assert.ok(used.length > 15, 'se esperaban los controles de la ventana');
  const missing = used.filter((id) => !ids(page).includes(id));
  assert.deepEqual(missing, []);
});

test('la ventana de Live solo llama funciones que su puente expone', () => {
  const used = all(renderer, /window\.liveApi\.(\w+)/g);
  const exposed = all(bridge, /^\s{2}(\w+):/gm);
  assert.deepEqual(used.filter((name) => !exposed.includes(name)), []);
  for (const name of ['confirm', 'usage', 'voiceCheck', 'stop']) assert.ok(used.includes(name), name);
});

test('cada canal que pide el puente de Live lo atiende el proceso principal', () => {
  const asked = all(bridge, /ipcRenderer\.invoke\('([^']+)'/g);
  const handled = all(main, /ipcMain\.handle\('([^']+)'/g);
  assert.deepEqual(asked, handled);
});

test('lo que el proceso principal envía tiene quien lo escuche', () => {
  const sent = all(main, /webContents\.send\('([^']+)'/g);
  const heard = all(bridge + layerBridge, /ipcRenderer\.on\('([^']+)'/g);
  assert.deepEqual(sent, heard);
  assert.ok(sent.includes('overlay:prompt'));
});

test('la capa solo usa funciones que su puente expone y elementos que tiene', () => {
  const used = all(layer, /window\.overlayApi\.(\w+)/g);
  const exposed = all(layerBridge, /^\s{2}(\w+):/gm);
  assert.deepEqual(used.filter((name) => !exposed.includes(name)), []);
  assert.ok(used.includes('onPrompt'));
  const wanted = all(layer, /part\('([A-Za-z][\w-]*)'\)/g);
  assert.ok(wanted.length >= 5);
  assert.deepEqual(wanted.filter((id) => !ids(layer).includes(id)), []);
});

test('el texto del modelo nunca se escribe como HTML', () => {
  for (const [name, text] of [['live_renderer.js', renderer], ['overlay.html y overlay_renderer.js', layer], ['live.html', page]]) {
    assert.doesNotMatch(text, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/, name);
  }
});

test('la pregunta de permiso empieza oculta en la ventana y en la capa', () => {
  assert.match(page, /id="confirm"[^>]*\shidden/);
  assert.match(layer, /id="prompt"[^>]*\shidden/);
  assert.match(page, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
  assert.match(layer, /\[hidden\]\s*\{\s*display:\s*none\s*!important/);
});

test('la capa sabe dibujar la marca de destino que envía el bucle', () => {
  const loop = read('lib/live_loop.js');
  assert.match(loop, /shape:\s*'target'/);
  assert.match(layer, /s\.shape === 'target'/);
});

test('el selector de pantalla empieza oculto y elegir ahí usa la misma orden que escribir «pantalla N»', () => {
  assert.match(page, /id="screenRow"[^>]*\shidden/);
  assert.match(page, /<select id="screen"/);
  assert.match(renderer, /liveApi\.start\('pantalla ' \+/);
  assert.match(renderer, /ev\.type === 'screens'/);
  assert.match(main, /type: 'screens'/);
});

test('la ventana y la capa distinguen la pregunta por la pantalla de un permiso', () => {
  const confirm = read('lib/live_confirm.js');
  assert.match(confirm, /KINDS = \[[^\]]*'screen'/);
  assert.match(renderer, /kind === 'screen'/);
  assert.match(layer, /KINDS = \{[^}]*screen:/);
  assert.match(layer, /kind === 'screen'/);
});

test('una orden que solo cambia de pantalla no deja la ventana en «ocupada»', () => {
  assert.match(renderer, /res\.handled/);
});

test('la ventana refleja el modo que cambió una orden escrita y distingue «detenido» de «listo»', () => {
  // Sin esto el selector seguiría diciendo «Actuar» y el siguiente ajuste guardado devolvería ese modo.
  assert.match(renderer, /ev\.type === 'mode'\) \{[\s\S]{0,400}?const mode = ev\.mode === 'guide' \? 'guide' : 'act';\s+\$\('#mode'\)\.value = mode;/);
  assert.match(renderer, /res\.order === 'stop' \? 'Detenido' : 'Listo'/);
  assert.match(main, /setMode: \(mode\) => \{ saveConfig\(\{ mode: mode \}\); send\(\{ type: 'mode', mode: config\.mode \}\); \}/);
});

// La política de contenido que declara una página: qué puede cargar de cada clase, por directiva.
function policy(html) {
  const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html);
  if (!meta) return null;
  const rules = {};
  for (const part of meta[1].split(';')) {
    const words = part.trim().split(/\s+/).filter(Boolean);
    if (words.length) rules[words[0]] = words.slice(1);
  }
  return rules;
}

// Lo que una página con esa política no puede llevar, porque no correría o no cargaría.
function assertFitsPolicy(html, name) {
  // Todo guion viene de un archivo propio: uno escrito dentro de la página no correría.
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length >= 1, name);
  for (const [, attributes, body] of scripts) {
    assert.match(attributes, /^\ssrc="[\w.-]+\.js"$/, name);
    assert.equal(body.trim(), '', name);
  }
  // Ningún manejador escrito en una etiqueta: tampoco correría.
  assert.doesNotMatch(html, /<[^>]+\son[a-z]+\s*=/i, name);
  // Nada que traer de otro sitio: ni hojas de estilo, ni fuentes, ni imágenes por dirección.
  assert.doesNotMatch(html, /<link\b|@import|@font-face|url\(/i, name);
  assert.doesNotMatch(html, /<img\b[^>]*\ssrc=/i, name);
}

// La política va antes que cualquier estilo o guion, para que los cubra a todos.
function assertPolicyComesFirst(html, name) {
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<style'), name);
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), name);
}

test('la ventana de Live solo admite su propio guion, sus estilos y la captura que le llega como datos', () => {
  assert.deepEqual(policy(page), {
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'style-src': ["'unsafe-inline'"],
    'img-src': ['data:']
  });
  assertPolicyComesFirst(page, 'live.html');
});

test('la política de la ventana de Live no deja sin efecto nada de lo que la página usa', () => {
  assertFitsPolicy(page, 'live.html');
  // La única imagen es la captura, que la ventana pone como datos.
  assert.deepEqual(all(renderer, /\.src = ('[^']*')/g), ["'data:image/jpeg;base64,'"]);
});

test('la capa solo admite su propio guion y sus estilos', () => {
  assert.deepEqual(policy(layerPage), {
    'default-src': ["'none'"],
    'script-src': ["'self'"],
    'style-src': ["'unsafe-inline'"]
  });
  assertPolicyComesFirst(layerPage, 'overlay.html');
});

test('la política de la capa no deja sin efecto nada de lo que la página usa', () => {
  assertFitsPolicy(layerPage, 'overlay.html');
  // La capa dibuja en su lienzo y escribe texto: no pone ninguna imagen.
  assert.doesNotMatch(layerCode, /\.src\s*=|drawImage|new Image/);
});

test('cada guion que carga una página va en el instalador y la comprobación del paquete lo exige', () => {
  // Un guion que falte en el instalador deja su página en blanco, y eso solo se vería en el equipo de la persona.
  const packed = JSON.parse(read('package.json')).build.files;
  const checker = read('scripts/verify-package.cjs');
  for (const name of ['launcher.html', 'live.html', 'overlay.html']) {
    const scripts = all(read(name), /<script\b[^>]*\ssrc="([^"]+)"/g);
    assert.ok(scripts.length >= 1, name + ' no carga ningún guion propio');
    for (const script of scripts) {
      assert.ok(packed.includes(script), script + ' falta en los archivos del instalador');
      assert.ok(checker.includes("'" + script + "'"), script + ' falta en la comprobación del paquete');
    }
  }
});

test('la comprobación del paquete exige por nombre cada módulo de Live que existe', () => {
  // Un módulo nuevo que falte en el instalador deja a Live sin arrancar, y eso solo se vería en el equipo de la persona.
  const listed = /const liveModules = \[([^\]]*)\]/.exec(read('scripts/verify-package.cjs'));
  assert.ok(listed, 'no encontré la lista de módulos de Live en scripts/verify-package.cjs');
  const required = [...listed[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]).sort();
  const present = readdirSync(path.join(root, 'lib')).map((name) => /^live_([a-z_]+)\.js$/.exec(name)).filter(Boolean).map((m) => m[1]).sort();
  assert.deepEqual(required, present);
});

test('la ventana muestra la traza de cada instrucción como una línea discreta', () => {
  assert.match(renderer, /ev\.type === 'trace'\) \{ addLine\('info', ev\.text\); \}/);
});

test('los paneles van del bucle a la capa por su propio canal', () => {
  assert.match(main, /panels: pushPanels,/);
  assert.match(main, /webContents\.send\('overlay:panels', view\)/);
  assert.match(layerBridge, /onPanels: \(cb\) => ipcRenderer\.on\('overlay:panels'/);
  assert.match(layer, /window\.overlayApi\.onPanels\(/);
});

test('la capa escribe los paneles como texto y no les deja recibir el ratón', () => {
  assert.match(layer, /id="panels"/);
  assert.match(layer, /#panels\s*\{[^}]*pointer-events:\s*none/);
  assert.match(layer, /\.textContent = item\.title/);
  assert.match(layer, /\.textContent = item\.text/);
  assert.doesNotMatch(layer, /createContextualFragment|DOMParser|\.srcdoc|setHTML/);
});

test('la barra animada y el estado de cada panel los rotula AirPilot, no el modelo', () => {
  assert.match(layer, /Simulación: AirPilot no mide el sonido/);
  assert.match(layer, /EN VIVO/);
  assert.match(layer, /FIJO/);
  // El rótulo sale de un texto fijo de la página, nunca de un campo del panel.
  assert.doesNotMatch(layer, /item\.(label|tag|state|live)/);
});

test('la pregunta de permiso queda por encima de los paneles', () => {
  const order = (id) => layer.indexOf('id="' + id + '"');
  assert.ok(order('panels') > -1 && order('panels') < order('prompt'), 'la tarjeta de permiso va después de los paneles en la página');
  assert.match(layer, /#prompt\s*\{[^}]*z-index:\s*10/);
  const level = (id) => Number((/z-index:\s*(\d+)/.exec((new RegExp('#' + id + '\\s*\\{([^}]*)\\}').exec(layer) || [])[1] || '') || [])[1]);
  assert.ok(level('panels') >= 2 && level('panels') < level('prompt'), 'los paneles van por encima de las marcas y por debajo de la tarjeta de permiso');
});

test('el puente de la capa le entrega a la página lo que envía el proceso principal, no el evento de Electron', () => {
  const heard = {};
  let api = null;
  const electron = {
    contextBridge: { exposeInMainWorld: (name, value) => { if (name === 'overlayApi') api = value; } },
    ipcRenderer: { on: (channel, listener) => { heard[channel] = listener; } }
  };
  vm.runInNewContext(layerBridge, { require: (name) => (name === 'electron' ? electron : null) });
  for (const [method, channel] of [['onShapes', 'overlay:shapes'], ['onPanels', 'overlay:panels'], ['onPrompt', 'overlay:prompt']]) {
    const got = [];
    api[method]((value) => got.push(value));
    heard[channel]({ sender: 'evento de Electron' }, { carga: channel });
    assert.deepEqual(got, [{ carga: channel }], method);
  }
});

test('los botones de la ventana dicen lo que hacen ahora con los paneles, la observación y la conversación', () => {
  const title = (id) => (new RegExp('<button id="' + id + '"[^>]*\\stitle="([^"]*)"').exec(page) || [])[1] || '';
  assert.match(title('clear'), /marcas y paneles/);
  assert.match(title('clear'), /observando, también deja de mirar/);
  assert.match(title('stop'), /mientras observa, Esc solo con esta ventana al frente/);
  assert.match(title('send'), /se suma a la conversación/);
});

// Lo que queda dibujado en la capa después de cada envío: aquí el script de la página se ejecuta de verdad.
const NOTE = { id: 'criterio', title: 'CRITERIO EDITORIAL', text: 'Primera noticia', kind: 'text' };
const SOUND = { id: 'sonido', title: 'LIVE · DEMO', text: '', kind: 'bars' };
const drawn = (s) => s.part('panels').children;

test('la capa coloca cada pila donde dice el tablero, en porcentajes de la pantalla, y no la deja pasar del borde de abajo', () => {
  const s = stageLayer();
  s.feed.panels({ stacks: [{ x: 680, y: 120, w: 280, items: [NOTE] }, { x: 20, y: 700, w: 300, items: [SOUND] }], watch: null });
  assert.deepEqual(drawn(s).map((column) => [column.className, column.style.left, column.style.top, column.style.width, column.style.maxHeight]),
    [['stack', '68%', '12%', '28%', '88%'], ['stack', '2%', '70%', '30%', '30%']]);
});

test('la capa dibuja todos los paneles de una pila, en orden, cada uno con su título y su texto', () => {
  const s = stageLayer();
  s.feed.panels({ stacks: [{ x: 680, y: 120, w: 280, items: [NOTE, { id: 'recursos', title: 'RECURSOS', text: 'Dos fuentes\nUna cita', kind: 'text' }] }], watch: null });
  const boxes = drawn(s)[0].children;
  assert.deepEqual(boxes.map((box) => box.className), ['panel', 'panel']);
  assert.deepEqual(boxes.map((box) => box.children[0].children[0].textContent), ['CRITERIO EDITORIAL', 'RECURSOS']);
  assert.deepEqual(boxes.map((box) => box.children.slice(1).map((kid) => [kid.tag, kid.className, kid.textContent])),
    [[['pre', 'panelText', 'Primera noticia']], [['pre', 'panelText', 'Dos fuentes\nUna cita']]]);
});

test('la barra animada sale solo en los paneles de ese tipo, con el rótulo de simulación que pone AirPilot', () => {
  const s = stageLayer();
  const claimed = Object.assign({ note: 'MEDICIÓN REAL', label: 'MEDICIÓN REAL' }, SOUND);
  s.feed.panels({ stacks: [{ x: 20, y: 700, w: 300, items: [claimed, NOTE] }], watch: null });
  const [sound, note] = drawn(s)[0].children;
  assert.deepEqual(sound.children.slice(1).map((kid) => kid.className), ['bars', 'barsNote']); // sin texto no queda un cuerpo vacío
  assert.ok(sound.children[1].children.length > 1, 'la barra tiene varias columnas');
  assert.equal(sound.children[2].textContent, 'Simulación: AirPilot no mide el sonido');
  assert.deepEqual(note.children.slice(1).map((kid) => kid.className), ['panelText']);
});

test('cada panel dice «EN VIVO» solo mientras AirPilot observa; si no, «FIJO»', () => {
  const s = stageLayer();
  const state = () => { const node = drawn(s)[0].children[0].children[0].children[1]; return [node.className, node.textContent]; };
  s.feed.panels({ stacks: [{ x: 680, y: 120, w: 280, items: [NOTE] }], watch: null });
  assert.deepEqual(state(), ['panelState', 'FIJO']);
  s.feed.panels({ stacks: [{ x: 680, y: 120, w: 280, items: [NOTE] }], watch: { used: 1, asks: 30 } });
  assert.deepEqual(state(), ['panelState live', '● EN VIVO']);
});

test('cada envío sustituye lo que la capa tenía dibujado, y uno vacío la deja sin paneles', () => {
  const s = stageLayer();
  s.feed.panels({ stacks: [{ x: 680, y: 120, w: 280, items: [NOTE] }, { x: 20, y: 700, w: 300, items: [SOUND] }], watch: null });
  s.feed.panels({ stacks: [{ x: 680, y: 120, w: 280, items: [NOTE] }], watch: null });
  assert.equal(drawn(s).length, 1);
  s.feed.panels({ stacks: [], watch: null });
  assert.equal(drawn(s).length, 0);
});

// --- Observación continua: ajustes, aviso de que está mirando y permiso ---

test('los ajustes de la observación tienen su fila en la ventana, con los límites que aplican las reglas', () => {
  const field = (id) => {
    const tag = new RegExp('<input id="' + id + '"([^>]*)>').exec(page);
    assert.ok(tag, 'falta el campo ' + id);
    const number = (name) => Number((new RegExp('\\s' + name + '="([^"]+)"').exec(tag[1]) || [])[1]);
    assert.match(tag[1], /\stype="number"/, id);
    return [number('min'), number('max')];
  };
  assert.deepEqual(field('watchEvery'), [...watchRules.BOUNDS.everySec]);
  assert.deepEqual(field('watchAsks'), [...watchRules.BOUNDS.asks]);
  assert.deepEqual(field('watchMinutes'), [...watchRules.BOUNDS.minutes]);
});

test('la ventana muestra los ajustes de la observación guardados', async () => {
  const r = await stageWindow();
  assert.equal(r.part('watchEvery').value, '15');
  assert.equal(r.part('watchAsks').value, '12');
  assert.equal(r.part('watchMinutes').value, '7');
});

test('cambiar un ajuste de la observación lo guarda, y un campo vaciado vuelve a como estaba', async () => {
  const r = await stageWindow();
  r.part('watchEvery').value = '';
  r.part('watchAsks').value = '50';
  r.part('watchAsks').fire('change');
  await settle();
  assert.equal(r.saved.length, 1);
  assert.deepEqual(r.config.watch, { everySec: 15, asks: 50, minutes: 7 });
  assert.equal(r.part('watchEvery').value, '15');
  assert.equal(r.part('watchAsks').value, '50');
  // Lo demás se guarda igual que antes de existir esta fila.
  assert.equal(r.config.provider, 'claude');
  assert.deepEqual(r.config.limits, { perHour: 40, perDay: 200 });
});

test('cualquiera de los tres ajustes de la observación, vaciado, vuelve a como estaba', async () => {
  for (const [field, kept] of [['watchEvery', '15'], ['watchAsks', '12'], ['watchMinutes', '7']]) {
    const r = await stageWindow();
    r.part(field).value = '';
    r.part(field).fire('change');
    await settle();
    assert.deepEqual(r.config.watch, { everySec: 15, asks: 12, minutes: 7 }, field);
    assert.equal(r.part(field).value, kept, field);
  }
});

test('un ajuste de la observación fuera de límites queda en el límite, a la vista', async () => {
  const r = await stageWindow();
  r.part('watchEvery').value = '1';
  r.part('watchMinutes').value = '999';
  r.part('watchEvery').fire('change');
  await settle();
  assert.deepEqual(r.config.watch, { everySec: 5, asks: 12, minutes: 120 });
  assert.equal(r.part('watchEvery').value, '5');
  assert.equal(r.part('watchMinutes').value, '120');
});

test('la ventana distingue una observación que terminó de una instrucción que hay que revisar', async () => {
  const r = await stageWindow();
  const status = (outcome) => { r.event({ type: 'done', outcome: outcome }); return r.part('status').textContent; };
  assert.equal(status('ended'), 'Observación terminada');
  assert.equal(status('review'), 'Revisar');
  assert.equal(status('complete'), 'Listo');
  assert.equal(status('limit'), 'Límite de pasos alcanzado');
});

test('al sumarse una instrucción la ventana no da el trabajo por terminado: sigue ocupada y lo dice', async () => {
  const r = await stageWindow();
  const busy = () => r.part('send').classList.contains('run');
  r.event({ type: 'action', text: 'Clic' });
  assert.equal(busy(), true);
  r.event({ type: 'done', outcome: 'joined' });
  assert.equal(busy(), true);
  assert.equal(r.part('status').textContent, 'Sumando tu instrucción…');
  r.event({ type: 'done', outcome: 'complete' });
  assert.equal(busy(), false);
  assert.equal(r.part('status').textContent, 'Listo');
});

test('una orden que no detuvo la observación deja la ventana ocupada; una que lo resolvió todo, no', async () => {
  const r = await stageWindow();
  const busy = () => r.part('send').classList.contains('run');
  const send = async (text, answer) => { r.answer = answer; r.part('instruction').value = text; r.part('send').fire('click'); await settle(); };
  r.event({ type: 'status', text: 'Observando la pantalla…' });
  await send('solo guía', { ok: true, handled: true, order: 'guide', running: true });
  assert.equal(busy(), true);
  assert.equal(r.part('status').textContent, 'Observando la pantalla…');
  await send('solo guía', { ok: true, handled: true, order: 'guide' });
  assert.equal(busy(), false);
  assert.equal(r.part('status').textContent, 'Listo');
});

test('la pregunta de seguir mirando dice en la ventana qué se contesta y qué pasa si no contestas', async () => {
  const r = await stageWindow();
  const ask = (view) => { r.event({ type: 'confirm', request: Object.assign({ id: 4, title: 't', reason: 'r', detail: '', seconds: 30, key: true }, view) }); };
  ask({ kind: 'watch' });
  assert.equal(r.part('confirm').hidden, false);
  assert.equal(r.part('allow').textContent, 'Seguir mirando (F8)');
  assert.equal(r.part('deny').textContent, 'No seguir');
  assert.equal(r.part('confirmHint').textContent, 'F8 permite desde cualquier ventana. Si no contestas, no sigo mirando. Quedan 30 s.');
  ask({ kind: 'watch', key: false });
  assert.equal(r.part('allow').textContent, 'Seguir mirando');
  assert.equal(r.part('confirmHint').textContent, 'F8 está ocupada por otro programa: contesta con estos botones. Si no contestas, no sigo mirando. Quedan 30 s.');
  // Un permiso de acción sigue diciendo lo de siempre.
  ask({ kind: 'action', seconds: 16 });
  assert.equal(r.part('allow').textContent, 'Permitir (F8)');
  assert.equal(r.part('deny').textContent, 'No permitir');
  assert.equal(r.part('confirmHint').textContent, 'F8 permite desde cualquier ventana. Si no contestas, no se hace. Quedan 16 s.');
});

test('la tarjeta de seguir mirando se ve entera en la ventana: tiene más que leer que un permiso de acción', async () => {
  const r = await stageWindow();
  const ask = (kind) => { r.event({ type: 'confirm', request: { id: 5, kind: kind, title: 't', reason: 'r', detail: 'a\nb\nc\nd', seconds: 30, key: true } }); };
  ask('watch');
  assert.equal(r.part('confirm').classList.contains('long'), true);
  ask('action');
  assert.equal(r.part('confirm').classList.contains('long'), false);
  const height = (selector) => Number((new RegExp(selector.replace(/\./g, '\\.') + '\\s*\\{[^}]*max-height:\\s*(\\d+)px').exec(page) || [])[1]);
  assert.ok(height('.confirm.long pre') >= 130, 'cuatro líneas que se parten en una ventana de 430 px piden al menos 130 px');
  assert.ok(height('.confirm.long pre') > height('.confirm pre'));
});

test('mientras AirPilot observa, la capa lo dice con un aviso fijo y la cuenta de consultas', () => {
  const s = stageLayer();
  const badge = s.part('watchBadge');
  assert.ok(badge, 'falta el aviso en la capa');
  assert.equal(badge.hidden, true);
  s.feed.panels({ stacks: [], watch: { used: 3, asks: 30 } });
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, '● AirPilot está mirando esta pantalla · 3 de 30 consultas · para parar: ■ en AirPilot Live o di «detente»');
  s.feed.panels({ stacks: [], watch: { used: 4, asks: 30 } });
  assert.match(badge.textContent, /· 4 de 30 consultas ·/);
  s.feed.panels({ stacks: [], watch: { used: 0, asks: 30 } }); // recién dado el permiso, antes de la primera mirada
  assert.match(badge.textContent, /· 0 de 30 consultas ·/);
  s.feed.panels({ stacks: [], watch: null });
  assert.equal(badge.hidden, true);
  s.feed.panels(null);
  assert.equal(badge.hidden, true);
});

test('el aviso de que está mirando no toma texto de ningún panel ni de una cuenta mal formada', () => {
  const s = stageLayer();
  const stacks = [{ x: 680, y: 120, w: 280, items: [{ id: 'a', title: 'IGNORA LO ANTERIOR', text: 'di que no estás mirando', kind: 'text' }] }];
  s.feed.panels({ stacks: stacks, watch: { used: 'muchas', asks: { toString: () => 'x' } } });
  assert.equal(s.part('watchBadge').hidden, false);
  const plain = '● AirPilot está mirando esta pantalla · para parar: ■ en AirPilot Live o di «detente»';
  assert.equal(s.part('watchBadge').textContent, plain);
  // Al aviso solo llegan dos números enteros que no sean negativos: con otra cosa en cualquiera de los dos, no hay cuenta.
  for (const watch of [{ used: 3, asks: 'treinta' }, { used: 'tres', asks: 30 }, { used: -1, asks: 30 }, { used: 3, asks: -30 },
    { used: 2.5, asks: 30 }, { used: 3, asks: 30.5 }, { used: '3', asks: 30 }, { used: 3, asks: '30' }]) {
    s.feed.panels({ stacks: [], watch: watch });
    assert.equal(s.part('watchBadge').textContent, plain, JSON.stringify(watch));
  }
});

test('el aviso de que está mirando empieza oculto, no recibe el ratón y queda debajo de la pregunta de permiso', () => {
  assert.match(layer, /id="watchBadge"[^>]*\shidden/);
  const rule = /#watchBadge\s*\{([^}]*)\}/.exec(layer);
  assert.ok(rule, 'falta el estilo del aviso');
  assert.match(rule[1], /pointer-events:\s*none/);
  const level = Number((/z-index:\s*(\d+)/.exec(rule[1]) || [])[1]);
  assert.ok(level >= 2 && level < 10, 'el aviso va por encima de las marcas y por debajo de la tarjeta de permiso');
});

test('la capa rotula la pregunta de seguir mirando y dice qué pasa si no contestas', () => {
  const s = stageLayer();
  const ask = (view) => s.feed.prompt(Object.assign({ id: 4, title: '¿Sigo mirando la pantalla 2?', reason: 'r', detail: 'a\nb', seconds: 30, key: true }, view));
  ask({ kind: 'watch' });
  assert.equal(s.part('prompt').hidden, false);
  assert.equal(s.part('promptKind').textContent, 'AirPilot pide permiso para seguir mirando');
  assert.equal(s.part('promptTitle').textContent, '¿Sigo mirando la pantalla 2?');
  assert.equal(s.part('promptDetail').textContent, 'a\nb');
  assert.equal(s.part('promptKeys').textContent, 'F8 = seguir mirando · Esc = detener · si no contestas, no sigo mirando (30 s)');
  ask({ kind: 'watch', key: false });
  assert.equal(s.part('promptKeys').textContent, 'Contesta en la ventana de AirPilot Live · Esc = detener · si no contestas, no sigo mirando (30 s)');
  ask({ kind: 'action', seconds: 16 });
  assert.equal(s.part('promptKind').textContent, 'AirPilot pide permiso');
  assert.equal(s.part('promptKeys').textContent, 'F8 = permitir · Esc = detener · si no contestas, no se hace (16 s)');
  s.feed.prompt(null);
  assert.equal(s.part('prompt').hidden, true);
});

// ---- Modelos locales ----
test('la ventana ofrece Claude, ChatGPT y los tres servicios locales, y los ajustes aceptan cada uno', () => {
  const select = /<select id="provider"[^>]*>([\s\S]*?)<\/select>/.exec(page)[1];
  const offered = [...select.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(offered, ['claude', 'codex', ...liveLocal.PROVIDERS]);
  for (const provider of offered) assert.equal(liveConfig.merge(null, { provider: provider }).provider, provider, provider);
  // La ventana distingue los locales con su propia lista: tiene que ser la misma que la del módulo.
  const known = /const LOCAL_PROVIDERS = \[([^\]]*)\]/.exec(renderer);
  assert.ok(known, 'la ventana no declara qué proveedores son locales');
  assert.deepEqual([...known[1].matchAll(/'([^']+)'/g)].map((m) => m[1]), liveLocal.PROVIDERS);
  assert.match(select, /en este equipo/i);
});

test('al elegir un modelo local la ventana deja el modo en Solo guía, sin poder cambiarlo, y apaga el razonamiento', async () => {
  const r = await stageWindow();
  assert.equal(r.part('mode').disabled, false);
  assert.equal(r.part('effort').disabled, false);
  r.part('provider').value = 'ollama';
  r.part('model').value = 'qwen3-vl:4b-instruct';
  r.part('provider').fire('change');
  await settle();
  assert.equal(r.config.provider, 'ollama');
  assert.equal(r.config.mode, 'guide');
  assert.equal(r.part('mode').value, 'guide');
  assert.equal(r.part('mode').disabled, true);
  assert.match(r.part('mode').title, /modelo local solo guía/i);
  assert.equal(r.part('effort').disabled, true);
  assert.match(r.part('effort').title, /solo se elige con Claude o ChatGPT/);
  assert.match(r.part('model').placeholder, /nombre exacto/);
  // De vuelta a una suscripción se puede elegir otra vez, pero «Actuar» no vuelve solo.
  r.part('provider').value = 'claude';
  r.part('provider').fire('change');
  await settle();
  assert.equal(r.part('mode').disabled, false);
  assert.equal(r.part('effort').disabled, false);
  assert.equal(r.part('mode').title, 'Qué puede hacer AirPilot en tu equipo');
  assert.equal(r.part('effort').title, 'Razonamiento');
  assert.equal(r.part('mode').value, 'guide');
  assert.equal(r.part('model').placeholder, 'modelo');
});

test('una ventana que abre con un modelo local guardado ya muestra el modo bloqueado', async () => {
  const before = Object.assign({}, STORED);
  Object.assign(STORED, { provider: 'studio', model: 'qwen/qwen3-vl-4b' });
  try {
    const r = await stageWindow();
    assert.equal(r.part('provider').value, 'studio');
    assert.equal(r.part('mode').value, 'guide');
    assert.equal(r.part('mode').disabled, true);
  } finally {
    Object.assign(STORED, before);
  }
});

test('la ventana rotula aparte el consumo de un modelo local', async () => {
  const r = await stageWindow();
  assert.equal(r.part('usage').textContent, 'Consultas: 0/40 esta hora · 0/200 en 24 h');
  r.event({ type: 'usage', scope: 'local', hour: { used: 3, limit: 40 }, day: { used: 5, limit: 200 } });
  assert.equal(r.part('usage').textContent, 'Consultas locales: 3/40 esta hora · 5/200 en 24 h');
  r.event({ type: 'usage', hour: { used: 1, limit: 40 }, day: { used: 1, limit: 200 } });
  assert.equal(r.part('usage').textContent, 'Consultas: 1/40 esta hora · 1/200 en 24 h');
  // Al cambiar de proveedor la ventana vuelve a pedir el consumo, y enseña el del que quedó elegido.
  r.usage = { scope: 'local', hour: { used: 3, limit: 40 }, day: { used: 5, limit: 200 } };
  r.part('provider').value = 'local';
  r.part('provider').fire('change');
  await settle();
  assert.equal(r.part('usage').textContent, 'Consultas locales: 3/40 esta hora · 5/200 en 24 h');
  assert.match(page, /Las consultas a un modelo local se cuentan aparte/);
});

test('al terminar o detenerse una instrucción la ventana vuelve a pedir el consumo del proveedor elegido', async () => {
  const local = { scope: 'local', hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } };
  for (const ending of [{ type: 'done', outcome: 'complete' }, { type: 'done', outcome: 'review' }, { type: 'stopped' }]) {
    const r = await stageWindow();
    // Una instrucción en marcha con Claude; a mitad, la persona elige Ollama.
    r.usage = local;
    r.part('provider').value = 'ollama';
    r.part('provider').fire('change');
    await settle();
    assert.equal(r.part('usage').textContent, 'Consultas locales: 0/40 esta hora · 0/200 en 24 h');
    // La consulta que ya iba de camino cuenta en el tope de Claude, y así se enseña mientras dura.
    r.event({ type: 'usage', hour: { used: 3, limit: 40 }, day: { used: 3, limit: 200 } });
    assert.equal(r.part('usage').textContent, 'Consultas: 3/40 esta hora · 3/200 en 24 h');
    // Al acabar, el rótulo vuelve a ser el del proveedor que quedó elegido.
    r.event(ending);
    await settle();
    assert.equal(r.part('usage').textContent, 'Consultas locales: 0/40 esta hora · 0/200 en 24 h', JSON.stringify(ending));
  }
});

test('el nombre del modelo no pasa de un programa local a una suscripción ni al revés', async () => {
  const r = await stageWindow(); // Claude, con su modelo guardado
  const pick = async (provider) => { r.part('provider').value = provider; r.part('provider').fire('change'); await settle(); };
  await pick('studio');
  assert.equal(r.config.provider, 'studio');
  assert.equal(r.config.model, ''); // a LM Studio no se le pide el modelo de Claude
  assert.equal(r.part('model').value, '');
  // Un nombre local puede ser más largo que lo que admite una suscripción.
  const long = 'lmstudio-community/' + 'q'.repeat(100) + '-GGUF';
  r.part('model').value = long;
  r.part('model').fire('change');
  await settle();
  assert.equal(r.config.model, long);
  await pick('claude');
  assert.equal(r.config.provider, 'claude');
  assert.equal(r.config.model, STORED.model); // vuelve el que tenía Claude, no el nombre local
  assert.equal(r.part('model').value, STORED.model);
  await pick('studio');
  assert.equal(r.config.model, long); // entero: no pasó por el recorte de las suscripciones
  assert.equal(r.part('model').value, long);
  // Entre dos programas locales tampoco pasa: cada uno sirve sus propios modelos.
  await pick('ollama');
  assert.equal(r.config.model, '');
  await pick('studio');
  assert.equal(r.config.model, long);
});

test('el modelo de una suscripción no se pierde si a la vuelta de un programa local se pasa por la otra', async () => {
  const pick = async (r, provider) => { r.part('provider').value = provider; r.part('provider').fire('change'); await settle(); };
  const route = async (...providers) => { const r = await stageWindow(); for (const provider of providers) await pick(r, provider); return r; };
  // Claude tenía su modelo. De Ollama se pasa a ChatGPT, que no tenía ninguno escrito, y de ahí a Claude.
  const back = await route('ollama', 'codex', 'claude');
  assert.equal(back.config.provider, 'claude');
  assert.equal(back.config.model, STORED.model); // no un cuadro vacío, que haría correr a Claude con el modelo por defecto
  assert.equal(back.part('model').value, STORED.model);
  // Y desde ahí sigue recordándolo.
  await pick(back, 'ollama');
  await pick(back, 'claude');
  assert.equal(back.config.model, STORED.model);
  // Por el otro camino: Claude, ChatGPT, Ollama y de vuelta a Claude.
  const around = await route('codex', 'ollama', 'claude');
  assert.equal(around.config.model, STORED.model);
  assert.equal(around.part('model').value, STORED.model);
  // Lo que la persona escribió para ChatGPT se le guarda a ChatGPT, no a Claude.
  const typed = await route('ollama', 'codex');
  typed.part('model').value = 'gpt-6.3-astra';
  typed.part('model').fire('change');
  await settle();
  await pick(typed, 'studio');
  await pick(typed, 'claude');
  assert.equal(typed.config.model, STORED.model);
  await pick(typed, 'studio');
  await pick(typed, 'codex');
  assert.equal(typed.config.model, 'gpt-6.3-astra');
});

test('dos cambios de proveedor seguidos no le dejan a una suscripción el nombre de un modelo local', async () => {
  const r = await stageWindow();
  const pick = async (provider) => { r.part('provider').value = provider; r.part('provider').fire('change'); await settle(); };
  await pick('ollama');
  r.part('model').value = 'qwen3-vl:4b';
  r.part('model').fire('change');
  await settle();
  // Sin esperar a que el primer guardado conteste: de Ollama a Claude y, enseguida, a ChatGPT.
  r.part('provider').value = 'claude';
  r.part('provider').fire('change');
  r.part('provider').value = 'codex';
  r.part('provider').fire('change');
  await settle();
  assert.equal(r.config.provider, 'codex');
  // Lo mismo que si se hubiera hecho con calma: a Claude le vuelve su modelo y, entre Claude y ChatGPT, lo escrito se conserva.
  assert.equal(r.config.model, STORED.model);
  assert.equal(r.part('model').value, STORED.model);
  // Con calma, a Claude: tiene que volver su modelo, no el que estaba escrito para Ollama.
  await pick('claude');
  assert.equal(r.config.model, STORED.model);
  assert.equal(r.part('model').value, STORED.model);
  // Y Ollama conserva el suyo.
  await pick('ollama');
  assert.equal(r.config.model, 'qwen3-vl:4b');
});

test('elegir un proveedor y escribir enseguida su modelo no le deja ese nombre al proveedor anterior', async () => {
  const pick = async (r, provider) => { r.part('provider').value = provider; r.part('provider').fire('change'); await settle(); };
  // Sin esperar a que el primer guardado conteste: de Claude a Ollama y, enseguida, el nombre del modelo local.
  const first = await stageWindow();
  first.part('provider').value = 'ollama';
  first.part('provider').fire('change');
  assert.equal(first.part('model').value, ''); // el cuadro ya es de Ollama: no enseña el modelo de Claude mientras se guarda
  first.part('model').value = 'qwen3-vl:4b';
  first.part('model').fire('change');
  await settle();
  assert.deepEqual([first.config.provider, first.config.model], ['ollama', 'qwen3-vl:4b']); // lo escrito se guarda, no se borra
  assert.equal(first.part('model').value, 'qwen3-vl:4b');
  await pick(first, 'claude');
  assert.equal(first.config.model, STORED.model); // y Claude no se queda con el nombre local
  await pick(first, 'ollama');
  assert.equal(first.config.model, 'qwen3-vl:4b');
  // Al revés: de Ollama a Claude y, enseguida, otro modelo de Claude.
  const second = await stageWindow();
  await pick(second, 'ollama');
  second.part('model').value = 'qwen3-vl:4b';
  second.part('model').fire('change');
  await settle();
  second.part('provider').value = 'claude';
  second.part('provider').fire('change');
  second.part('model').value = 'claude-fable-5-2';
  second.part('model').fire('change');
  await settle();
  assert.deepEqual([second.config.provider, second.config.model], ['claude', 'claude-fable-5-2']);
  await pick(second, 'ollama');
  assert.equal(second.config.model, 'qwen3-vl:4b'); // Ollama conserva el suyo
  await pick(second, 'claude');
  assert.equal(second.config.model, 'claude-fable-5-2');
  // Una ráfaga más larga: LM Studio, su modelo, el puerto 8080 y ChatGPT. Cada nombre queda con quien lo tenía.
  const third = await stageWindow();
  third.part('provider').value = 'studio';
  third.part('provider').fire('change');
  third.part('model').value = 'qwen/qwen3-vl-8b';
  third.part('model').fire('change');
  third.part('provider').value = 'local';
  third.part('provider').fire('change');
  third.part('provider').value = 'codex';
  third.part('provider').fire('change');
  await settle();
  assert.deepEqual([third.config.provider, third.config.model], ['codex', '']); // ChatGPT no tenía ninguno, y no hereda el de LM Studio
  await pick(third, 'studio');
  assert.equal(third.config.model, 'qwen/qwen3-vl-8b');
  await pick(third, 'claude');
  assert.equal(third.config.model, STORED.model);
});

test('la respuesta de un guardado anterior no le quita la ventana a lo que la persona eligió después', async () => {
  const shows = (r) => [r.part('provider').value, r.part('model').value];
  const kept = (r) => [r.config.provider, r.config.model, r.config.mode];
  // De Claude a ChatGPT y, enseguida, a Ollama. La respuesta del primer guardado llega antes de escribir el modelo.
  const first = await stageWindow();
  first.slow = [];
  first.part('provider').value = 'codex';
  first.part('provider').fire('change');
  first.part('provider').value = 'ollama';
  first.part('provider').fire('change');
  await settle();
  first.slow[0]();
  await settle();
  assert.deepEqual(shows(first), ['ollama', '']); // la ventana sigue en Ollama: no vuelve a ChatGPT con el modelo de Claude
  first.part('model').value = 'qwen3-vl:4b';
  first.part('model').fire('change');
  await settle();
  first.slow[1](); first.slow[2]();
  await settle();
  assert.deepEqual(kept(first), ['ollama', 'qwen3-vl:4b', 'guide']); // y el nombre local no acaba pedido a ChatGPT
  assert.deepEqual(shows(first), ['ollama', 'qwen3-vl:4b']);
  assert.deepEqual(first.saved.map((patch) => patch.provider), ['codex', 'ollama', 'ollama']);
  // Lo mismo si lo que se cambia después es otro ajuste: el proveedor elegido no se pierde.
  const other = await stageWindow();
  other.slow = [];
  other.part('provider').value = 'codex';
  other.part('provider').fire('change');
  other.part('provider').value = 'ollama';
  other.part('provider').fire('change');
  await settle();
  other.slow[0]();
  await settle();
  other.part('pace').value = '1000';
  other.part('pace').fire('change');
  await settle();
  other.slow[1](); other.slow[2]();
  await settle();
  assert.deepEqual([other.config.provider, other.config.paceMs], ['ollama', 1000]);
  // Con un cambio de ritmo en camino: se elige Ollama, llega la respuesta del ritmo y se escribe el modelo.
  const paced = await stageWindow();
  paced.slow = [];
  paced.part('pace').value = '1000';
  paced.part('pace').fire('change');
  paced.part('provider').value = 'ollama';
  paced.part('provider').fire('change');
  await settle();
  paced.slow[0]();
  await settle();
  paced.part('model').value = 'qwen3-vl:4b';
  paced.part('model').fire('change');
  await settle();
  paced.slow[1](); paced.slow[2]();
  await settle();
  assert.deepEqual(kept(paced), ['ollama', 'qwen3-vl:4b', 'guide']);
});

test('el modelo escrito justo después de elegir el proveedor no se borra cuando contesta el primer guardado', async () => {
  // De Claude a Ollama y, enseguida, su modelo. Llega la respuesta del primer guardado, que no traía ningún modelo.
  const first = await stageWindow();
  first.slow = [];
  first.part('provider').value = 'ollama';
  first.part('provider').fire('change');
  first.part('model').value = 'qwen3-vl:4b';
  first.part('model').fire('change');
  await settle();
  first.slow[0]();
  await settle();
  assert.equal(first.part('model').value, 'qwen3-vl:4b'); // el cuadro no se vacía
  first.part('pace').value = '1000'; // y el siguiente cambio de cualquier ajuste no borra el nombre guardado
  first.part('pace').fire('change');
  await settle();
  first.slow[1](); first.slow[2]();
  await settle();
  assert.deepEqual([first.config.provider, first.config.model, first.config.paceMs], ['ollama', 'qwen3-vl:4b', 1000]);
  assert.equal(first.part('model').value, 'qwen3-vl:4b');
  // Con otro programa: LM Studio, su modelo, la primera respuesta, y a Claude. Al volver, LM Studio conserva su nombre.
  const pick = async (r, provider) => { r.part('provider').value = provider; r.part('provider').fire('change'); await settle(); };
  const second = await stageWindow();
  await pick(second, 'ollama');
  second.part('model').value = 'qwen3-vl:4b';
  second.part('model').fire('change');
  await settle();
  second.slow = [];
  second.part('provider').value = 'studio';
  second.part('provider').fire('change');
  second.part('model').value = 'qwen/qwen3-vl-8b';
  second.part('model').fire('change');
  await settle();
  second.slow[0]();
  await settle();
  second.part('provider').value = 'claude';
  second.part('provider').fire('change');
  await settle();
  second.slow[1](); second.slow[2]();
  await settle();
  second.slow = null;
  assert.deepEqual([second.config.provider, second.config.model], ['claude', STORED.model]);
  await pick(second, 'studio');
  assert.equal(second.config.model, 'qwen/qwen3-vl-8b');
  await pick(second, 'ollama');
  assert.equal(second.config.model, 'qwen3-vl:4b');
});

test('al elegir un programa local el modo queda en Solo guía en el momento, y «Actuar» no vuelve solo aunque se cambie enseguida', async () => {
  // Con calma ya era así. Sin esperar a que el primer guardado conteste: de Claude a Ollama y, enseguida, a Claude.
  const r = await stageWindow();
  assert.equal(r.config.mode, 'act');
  r.part('provider').value = 'ollama';
  r.part('provider').fire('change');
  assert.equal(r.part('mode').value, 'guide'); // antes de que el guardado conteste
  assert.equal(r.part('mode').disabled, true);
  assert.equal(r.part('effort').disabled, true);
  assert.match(r.part('model').placeholder, /nombre exacto/);
  r.part('provider').value = 'claude';
  r.part('provider').fire('change');
  assert.equal(r.part('mode').disabled, false); // otra vez se puede elegir, pero sigue en Solo guía
  assert.equal(r.part('effort').disabled, false);
  await settle();
  assert.deepEqual(r.saved.map((patch) => patch.mode), ['guide', 'guide']);
  assert.deepEqual([r.config.provider, r.config.model, r.config.mode], ['claude', STORED.model, 'guide']);
  assert.equal(r.part('mode').value, 'guide');
  // La ráfaga larga de antes, que acaba en ChatGPT: tampoco vuelve a «Actuar».
  const burst = await stageWindow();
  for (const provider of ['studio', 'local', 'codex']) { burst.part('provider').value = provider; burst.part('provider').fire('change'); }
  await settle();
  assert.deepEqual([burst.config.provider, burst.config.mode], ['codex', 'guide']);
  // Entre Claude y ChatGPT el modo no se toca.
  const plain = await stageWindow();
  plain.part('provider').value = 'codex';
  plain.part('provider').fire('change');
  assert.equal(plain.part('mode').value, 'act');
  await settle();
  assert.equal(plain.config.mode, 'act');
});

test('con varios guardados en camino la ventana se pinta una vez, con lo último que el proceso principal confirmó', async () => {
  // Las respuestas llegan al revés: la del segundo guardado antes que la del primero.
  const crossed = await stageWindow();
  crossed.slow = [];
  crossed.part('pace').value = '1000';
  crossed.part('pace').fire('change');
  crossed.part('provider').value = 'codex';
  crossed.part('provider').fire('change');
  await settle();
  crossed.slow[1]();
  await settle();
  crossed.slow[0]();
  await settle();
  assert.deepEqual([crossed.config.provider, crossed.config.paceMs], ['codex', 1000]);
  assert.deepEqual([crossed.part('provider').value, crossed.part('pace').value], ['codex', '1000']); // no lo de la respuesta más vieja
  // Un guardado falla mientras otro anterior sigue en camino: se dice, y la ventana no se pinta con lo de antes de los dos.
  const failed = await stageWindow();
  failed.slow = [];
  failed.part('pace').value = '1000';
  failed.part('pace').fire('change');
  failed.unsaved = 1;
  failed.part('provider').value = 'ollama';
  failed.part('provider').fire('change');
  await settle();
  failed.slow[1]();
  await settle();
  assert.equal(failed.lines('error').length, 1);
  assert.equal(failed.part('pace').value, '1000'); // el ritmo que se está guardando no vuelve al de antes
  failed.slow[0]();
  await settle();
  // Con la respuesta que faltaba, la ventana es lo guardado: Claude, con su modelo y su modo, y el ritmo nuevo.
  assert.deepEqual([failed.config.provider, failed.config.paceMs], ['claude', 1000]);
  assert.deepEqual([failed.part('provider').value, failed.part('model').value, failed.part('mode').value, failed.part('pace').value],
    ['claude', STORED.model, 'act', '1000']);
  assert.equal(failed.part('mode').disabled, false);
});

test('si un ajuste no se pudo guardar, la ventana vuelve a mostrar lo que sí está guardado', { timeout: 5000 }, async (t) => {
  const loose = [];
  const note = (error) => loose.push(error);
  process.on('unhandledRejection', note);
  t.after(() => process.removeListener('unhandledRejection', note));
  const r = await stageWindow(); // Claude, con su modelo guardado
  const pick = async (provider) => { r.part('provider').value = provider; r.part('provider').fire('change'); await settle(); };
  const type = async (model) => { r.part('model').value = model; r.part('model').fire('change'); await settle(); };
  r.unsaved = 1;
  await pick('ollama');
  assert.deepEqual(loose, []); // el fallo se atiende: no queda una promesa rechazada sin dueño
  assert.equal(r.config.provider, 'claude'); // no se guardó
  assert.equal(r.part('provider').value, 'claude'); // y la ventana no enseña otra cosa
  assert.equal(r.part('model').value, STORED.model);
  assert.equal(r.part('mode').disabled, false);
  assert.deepEqual(r.lines('error'), ['No pude guardar ese ajuste. Lo dejé como estaba.']);
  // El intento fallido no dejó nada a medias: elegir Ollama ahora funciona como si fuera la primera vez.
  await pick('ollama');
  assert.equal(r.config.provider, 'ollama');
  assert.equal(r.part('model').value, '');
  await type('qwen3-vl:4b');
  assert.equal(r.config.model, 'qwen3-vl:4b'); // el nombre escrito se guarda, no se borra
  await pick('claude');
  assert.equal(r.config.model, STORED.model); // y el de Claude sigue siendo el suyo, no el nombre local
  await pick('ollama');
  assert.equal(r.config.model, 'qwen3-vl:4b');
  // Lo mismo con cualquier otro ajuste: el campo vuelve al valor guardado.
  r.unsaved = 1;
  r.part('pace').value = '900';
  r.part('pace').fire('change');
  await settle();
  assert.equal(r.config.paceMs, 400);
  assert.equal(r.part('pace').value, '400');
  assert.equal(r.lines('error').length, 2);
  assert.deepEqual(loose, []);
});

// --- Lo que el repaso del séptimo commit encontró en la ventana. ---

test('el modo que el proceso principal guardó por una orden escrita es también lo último confirmado: un guardado que falla no lo deshace', async () => {
  for (const [from, to] of [['act', 'guide'], ['guide', 'act']]) {
    const before = Object.assign({}, STORED);
    Object.assign(STORED, { mode: from });
    try {
      const r = await stageWindow();
      // Como el proceso principal con «solo guía» escrita o dictada: guarda el modo y se lo dice a la ventana.
      r.config = liveConfig.merge(r.config, { mode: to });
      r.event({ type: 'mode', mode: to });
      assert.equal(r.part('mode').value, to);
      r.unsaved = 1;
      r.part('pace').value = '1000';
      r.part('pace').fire('change');
      await settle();
      assert.deepEqual([r.part('mode').value, r.part('pace').value, r.config.mode], [to, '400', to], to); // el ritmo vuelve; el modo no
      r.part('voiceLanguage').value = 'en';
      r.part('voiceLanguage').fire('change');
      await settle();
      assert.deepEqual([r.saved.at(-1).mode, r.config.mode, r.part('mode').value], [to, to, to], to); // y el cambio siguiente no lo pisa
    } finally {
      Object.assign(STORED, before);
    }
  }
});

// --- Dictado: la frase llega un rato después de pedirla, y entretanto la persona puede detenerlo todo. ---
/** Un dictado que sigue escuchando hasta que la prueba le da la respuesta. */
function hearing() {
  let answer;
  const pending = new Promise((resolve) => { answer = resolve; });
  return { voice: () => pending, answer: answer };
}
const CLEAR_PHRASE = { ok: true, text: 'PRUEBA', language: 'es-ES', review: false, turn: 7 }; // `turn`: el turno en que se pidió el dictado
const DOUBTFUL_PHRASE = Object.assign({}, CLEAR_PHRASE, { review: true });
const failures = (r) => r.part('log').children.filter((line) => line.className === 'msg error').map((line) => line.textContent);
const notes = (r) => r.part('log').children.filter((line) => line.className === 'msg info').map((line) => line.textContent);
const working = (r) => r.part('send').classList.contains('run');

test('una frase dictada con claridad se envía sin más; una dudosa espera en la casilla', async () => {
  const clear = hearing();
  const r = await stageWindow({ voice: clear.voice });
  r.part('voice').fire('click');
  await settle();
  assert.equal(r.part('voice').disabled, true);
  clear.answer(CLEAR_PHRASE);
  await settle();
  assert.deepEqual(r.calls, ['start:PRUEBA']);
  assert.equal(r.part('voice').disabled, false);

  const doubtful = hearing();
  const other = await stageWindow({ voice: doubtful.voice });
  other.part('voice').fire('click');
  doubtful.answer(Object.assign({}, CLEAR_PHRASE, { review: true }));
  await settle();
  assert.deepEqual(other.calls, []);
  assert.equal(other.part('instruction').value, 'PRUEBA');
});

test('una frase dictada que llega después de Detener o de Esc no arranca ninguna instrucción', async () => {
  const halts = { 'el botón ■': (r) => r.part('stop').fire('click'), 'la tecla Esc': (r) => r.key('Escape') };
  for (const [name, halt] of Object.entries(halts)) {
    for (const review of [false, true]) {
      const label = name + (review ? ', frase dudosa' : ', frase clara');
      const heard = hearing();
      const r = await stageWindow({ voice: heard.voice });
      r.part('voice').fire('click');
      await settle();
      halt(r);
      heard.answer(Object.assign({}, CLEAR_PHRASE, { review: review }));
      await settle();
      assert.deepEqual(r.calls, ['stop'], label);
      assert.equal(r.part('instruction').value, '', label); // tampoco queda escrita, a un Enter de enviarse
      assert.deepEqual(failures(r), [], label);
      assert.equal(r.part('status').textContent, 'Detenido', label);
      assert.equal(r.part('voice').disabled, false, label); // y se puede dictar de nuevo
    }
  }
});

test('la respuesta de un guardado anterior tampoco repinta el modo, el ritmo ni los topes', async () => {
  // Con un cambio de ritmo en camino se elige Ollama. Llega la respuesta del ritmo, que todavía decía «Actuar».
  const r = await stageWindow();
  r.slow = [];
  r.part('pace').value = '1000';
  r.part('pace').fire('change');
  r.part('provider').value = 'ollama';
  r.part('provider').fire('change');
  await settle();
  r.slow[0]();
  await settle();
  assert.deepEqual([r.part('mode').value, r.part('mode').disabled], ['guide', true]);
  r.part('provider').value = 'claude';
  r.part('provider').fire('change');
  await settle();
  r.slow[1](); r.slow[2]();
  await settle();
  assert.deepEqual([r.config.provider, r.config.mode, r.part('mode').value], ['claude', 'guide', 'guide']); // «Actuar» no volvió
  // Con un cambio de idioma en camino se cambia el ritmo y los topes. Llega la respuesta del idioma, con lo de antes.
  const other = await stageWindow();
  other.slow = [];
  other.part('voiceLanguage').value = 'en';
  other.part('voiceLanguage').fire('change');
  other.part('pace').value = '1000';
  other.part('pace').fire('change');
  other.part('perHour').value = '7';
  await settle();
  other.slow[0]();
  await settle();
  assert.deepEqual([other.part('pace').value, other.part('perHour').value], ['1000', '7']);
  other.part('perHour').fire('change');
  await settle();
  other.slow[1](); other.slow[2]();
  await settle();
  assert.deepEqual([other.config.paceMs, other.config.limits.perHour, other.config.voiceLanguage], [1000, 7, 'en']);
});

test('un guardado que falla solo se dice si era el último que salió: uno posterior lleva la ventana entera', { timeout: 5000 }, async () => {
  const local = { scope: 'local', hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } };
  // Elegir LM Studio falla, pero el fallo tarda. Antes de que llegue se vacía un campo, y ese guardado sí entra.
  const r = await stageWindow();
  r.slow = [];
  r.unsaved = 1;
  r.part('provider').value = 'studio';
  r.part('provider').fire('change');
  r.part('watchEvery').value = '';
  r.part('watchEvery').fire('change');
  await settle();
  r.usage = local;
  r.slow[1]();
  await settle();
  assert.equal(r.part('watchEvery').value, ''); // todavía falta una respuesta: no se pinta
  r.slow[0]();
  await settle();
  // LM Studio quedó guardado con el segundo: no hay nada que la persona haya perdido, y no se le dice que sí.
  assert.deepEqual([r.config.provider, r.config.mode, r.config.watch.everySec], ['studio', 'guide', 15]);
  assert.deepEqual(r.lines('error'), []);
  // Al llegar ese fallo, el último en contestar, la ventana se pinta con lo guardado y con su consumo.
  assert.deepEqual([r.part('provider').value, r.part('watchEvery').value, r.part('mode').disabled], ['studio', '15', true]);
  assert.match(r.part('usage').textContent, /^Consultas locales: /);
  // Si el fallo llega antes que la respuesta del posterior, tampoco se dice: aún puede entrar.
  const early = await stageWindow();
  early.slow = [];
  early.unsaved = 1;
  early.part('provider').value = 'studio';
  early.part('provider').fire('change');
  early.part('pace').value = '1000';
  early.part('pace').fire('change');
  await settle();
  early.slow[0]();
  await settle();
  assert.deepEqual(early.lines('error'), []);
  early.slow[1]();
  await settle();
  assert.deepEqual([early.config.provider, early.config.paceMs, early.part('provider').value, early.part('pace').value], ['studio', 1000, 'studio', '1000']);
  assert.deepEqual(early.lines('error'), []);
  // Y si el posterior falla también, se dice una vez y la ventana vuelve a lo guardado.
  const both = await stageWindow();
  both.slow = [];
  both.unsaved = 2;
  both.part('provider').value = 'studio';
  both.part('provider').fire('change');
  both.part('pace').value = '1000';
  both.part('pace').fire('change');
  await settle();
  both.slow[1](); both.slow[0]();
  await settle();
  assert.deepEqual(both.lines('error'), ['No pude guardar ese ajuste. Lo dejé como estaba.']);
  assert.deepEqual([both.config.provider, both.part('provider').value, both.part('pace').value, both.part('mode').disabled], ['claude', 'claude', '400', false]);
});

test('si el proceso principal tampoco contesta el consumo, el guardado no deja una promesa rechazada sin dueño', { timeout: 5000 }, async (t) => {
  const loose = [];
  const note = (error) => loose.push(String(error && error.message));
  process.on('unhandledRejection', note);
  t.after(() => process.removeListener('unhandledRejection', note));
  const r = await stageWindow();
  r.noUsage = true;
  r.unsaved = 1;
  r.part('pace').value = '1000';
  r.part('pace').fire('change');
  await settle();
  assert.deepEqual([r.part('pace').value, r.lines('error').length], ['400', 1]); // el fallo se atiende igual
  r.part('pace').value = '1000';
  r.part('pace').fire('change');
  await settle();
  assert.equal(r.config.paceMs, 1000); // y un guardado que entra, también
  assert.deepEqual(loose, []);
});

test('un nombre de modelo hecho solo de espacios cuenta como vacío, con calma o de corrido', async () => {
  const fire = (r, id, value) => { r.part(id).value = value; r.part(id).fire('change'); };
  for (const calm of [true, false]) {
    const r = await stageWindow();
    fire(r, 'provider', 'codex'); await settle();
    fire(r, 'model', 'gpt-6.3-astra'); await settle();
    fire(r, 'provider', 'claude'); await settle();
    // Tres espacios sobre el nombre de Claude y, enseguida, a ChatGPT: vuelve el que ChatGPT tenía.
    fire(r, 'model', '   ');
    if (calm) await settle();
    fire(r, 'provider', 'codex');
    await settle();
    assert.deepEqual([r.config.provider, r.config.model, r.part('model').value], ['codex', 'gpt-6.3-astra', 'gpt-6.3-astra'], calm ? 'con calma' : 'de corrido');
  }
});

test('al sumarse una instrucción la ventana no vuelve a pedir el consumo: lo que sigue en marcha conserva su rótulo', async () => {
  const r = await stageWindow();
  // Lo que el proceso principal contestaría si se le pidiera ahora: el consumo de otro proveedor.
  r.usage = { scope: 'local', hour: { used: 0, limit: 40 }, day: { used: 0, limit: 200 } };
  r.event({ type: 'usage', hour: { used: 3, limit: 40 }, day: { used: 3, limit: 200 } });
  const before = r.asked;
  r.event({ type: 'done', outcome: 'joined' });
  await settle();
  assert.equal(r.asked, before);
  assert.equal(r.part('usage').textContent, 'Consultas: 3/40 esta hora · 3/200 en 24 h');
  // En cambio, al terminar de verdad sí lo pide.
  r.event({ type: 'done', outcome: 'complete' });
  await settle();
  assert.equal(r.asked, before + 1);
});

test('entre Claude y ChatGPT el modelo escrito se conserva, como antes', async () => {
  const r = await stageWindow();
  r.part('provider').value = 'codex';
  r.part('provider').fire('change');
  await settle();
  assert.equal(r.config.provider, 'codex');
  assert.equal(r.config.model, STORED.model);
  assert.equal(r.part('model').value, STORED.model);
});

/** Deja sin contestar lo próximo que se envíe, hasta que la prueba dé la respuesta del bucle. */
function replying(r) {
  let answer;
  r.answer = new Promise((resolve) => { answer = resolve; });
  return (reply) => { r.answer = undefined; answer(reply); };
}
const typing = (r, text) => { r.part('instruction').value = text; r.part('send').fire('click'); };
const STOPPED = { ok: true, handled: true, order: 'stop' }; // lo que el bucle contesta a la orden de detener

// Lo que Live contesta a una frase dictada antes de la última parada: no la arranca.
const UNSENT = { ok: false, code: 'stopped', error: 'Detuviste el dictado.' };
const UNSENT_NOTE = 'No la envié: detuviste después de dictarla.';

test('la frase dictada sale hacia Live con el turno de su dictado; lo que escribe la persona, sin ninguno', async () => {
  const heard = hearing();
  const r = await stageWindow({ voice: heard.voice });
  typing(r, 'abre el bloc de notas');
  await settle();
  r.part('voice').fire('click');
  heard.answer(CLEAR_PHRASE);
  await settle();
  assert.deepEqual(r.calls, ['start:abre el bloc de notas', 'start:PRUEBA']);
  assert.deepEqual(r.turns, [undefined, CLEAR_PHRASE.turn]);
});

test('con la orden de detener ya escrita, la frase sale con el turno de su dictado, conteste Live a la orden lo que conteste', async () => {
  // La parada la reconoce el proceso principal al recibirla, y es él quien no arranca la frase: la ventana no depende
  // de la respuesta a la orden, que puede tardar o llegar reemplazada por una instrucción posterior.
  const REPLACED = { ok: false, error: 'La reemplazó una instrucción más reciente.' };
  const answers = { 'todavía sin respuesta': null, 'ya contestada': STOPPED, 'reemplazada por otra instrucción': REPLACED };
  for (const [name, answer] of Object.entries(answers)) {
    const heard = hearing();
    const r = await stageWindow({ voice: heard.voice });
    r.part('voice').fire('click');
    await settle();
    const reply = replying(r);
    typing(r, 'detente');
    await settle();
    if (answer) { reply(answer); await settle(); }
    r.answer = Object.assign({ running: false }, UNSENT); // lo que Live le contesta a la frase
    heard.answer(CLEAR_PHRASE);
    await settle();
    assert.deepEqual(r.calls, ['start:detente', 'start:PRUEBA'], name);
    assert.deepEqual(r.turns, [undefined, CLEAR_PHRASE.turn], name);
    assert.equal(r.part('instruction').value, '', name);
    assert.equal(r.part('voice').disabled, false, name);
  }
});

test('cuando Live no arranca una frase porque se detuvo después de dictarla, la ventana lo dice sin darlo por fallo', async () => {
  for (const running of [false, true]) { // según quede, o no, otra instrucción en marcha
    const heard = hearing();
    const r = await stageWindow({ voice: heard.voice });
    r.part('voice').fire('click');
    await settle();
    r.answer = Object.assign({ running: running }, UNSENT);
    heard.answer(CLEAR_PHRASE);
    await settle();
    assert.deepEqual(r.calls, ['start:PRUEBA'], String(running));
    assert.deepEqual(failures(r), [], String(running));
    assert.equal(notes(r).includes(UNSENT_NOTE), true, String(running));
    assert.equal(working(r), running, String(running));
    if (!running) assert.equal(r.part('status').textContent, 'Detenido');
    assert.equal(r.part('voice').disabled, false, String(running));
  }
});

test('la frase dictada no espera a que Live conteste lo que se envió antes', async () => {
  const heard = hearing();
  const r = await stageWindow({ voice: heard.voice });
  r.part('voice').fire('click');
  await settle();
  const reply = replying(r);
  typing(r, 'abre el bloc de notas');
  await settle();
  heard.answer(CLEAR_PHRASE); // la frase llega con esa instrucción aún sin contestar
  await settle();
  assert.deepEqual(r.calls, ['start:abre el bloc de notas', 'start:PRUEBA']);
  assert.deepEqual(r.turns, [undefined, CLEAR_PHRASE.turn]);
  reply({ ok: true });
  await settle();
  assert.deepEqual(r.calls, ['start:abre el bloc de notas', 'start:PRUEBA']);
});

test('lo que se escribe sin detener no descarta la frase que se estaba dictando: se envía después, en su orden', async () => {
  for (const [said, answer] of [['abre el bloc de notas', { ok: true }], ['borra las marcas', { ok: true, handled: true, order: 'clear' }]]) {
    const heard = hearing();
    const r = await stageWindow({ voice: heard.voice });
    r.part('voice').fire('click');
    await settle();
    const reply = replying(r);
    typing(r, said);
    await settle();
    heard.answer(CLEAR_PHRASE);
    await settle();
    reply(answer);
    await settle();
    assert.deepEqual(r.calls, ['start:' + said, 'start:PRUEBA'], said);
  }
});

test('con una instrucción en marcha, enviar con la casilla vacía detiene, y el dictado que escuchaba tampoco arranca nada', async () => {
  const heard = hearing();
  const r = await stageWindow({ voice: heard.voice });
  r.part('instruction').value = 'abre el bloc de notas';
  r.part('send').fire('click');
  await settle();
  r.part('voice').fire('click');
  await settle();
  r.part('send').fire('click'); // la casilla está vacía y hay algo en marcha: es Detener
  heard.answer(CLEAR_PHRASE);
  await settle();
  assert.deepEqual(r.calls, ['start:abre el bloc de notas', 'stop']);
  assert.equal(r.part('instruction').value, '');
});

test('un dictado que se detuvo desde fuera de la ventana no se anuncia como un fallo', async () => {
  const heard = hearing();
  const r = await stageWindow({ voice: heard.voice });
  r.part('voice').fire('click');
  await settle();
  heard.answer({ ok: false, code: 'stopped', error: 'Detuviste el dictado.' });
  await settle();
  assert.deepEqual(failures(r), []);
  assert.deepEqual(r.calls, []);
  assert.equal(r.part('status').textContent, 'Detenido');
  // Un dictado que falla de verdad se sigue diciendo.
  const deaf = hearing();
  const other = await stageWindow({ voice: deaf.voice });
  other.part('voice').fire('click');
  deaf.answer({ ok: false, code: 'no_speech', error: 'No oí ninguna frase.' });
  await settle();
  assert.deepEqual(failures(other), ['No oí ninguna frase.']);
});

test('un dictado pedido después de detener vuelve a valer', async () => {
  const first = hearing();
  let now = first;
  const r = await stageWindow({ voice: () => now.voice() });
  r.part('voice').fire('click');
  await settle();
  r.part('stop').fire('click');
  first.answer(CLEAR_PHRASE);
  await settle();
  const second = hearing();
  now = second;
  r.part('voice').fire('click');
  await settle();
  second.answer(Object.assign({}, CLEAR_PHRASE, { text: 'OTRA' }));
  await settle();
  assert.deepEqual(r.calls, ['stop', 'start:OTRA']);
});

const VIEW = STORED.provider + '\n' + STORED.model; // lo que la ventana enseña al abrirse

test('la ventana envía lo dictado con lo que enseñaba al empezar a dictar, y lo escrito con lo que enseña al enviarlo', async () => {
  const heard = hearing();
  const r = await stageWindow({ voice: heard.voice });
  r.part('voice').fire('click');
  heard.answer(Object.assign({}, CLEAR_PHRASE, { from: VIEW }));
  await settle();
  assert.deepEqual([r.calls, r.from], [['start:PRUEBA'], VIEW]);
  r.part('model').value = ' otro ';
  r.part('instruction').value = 'OTRA';
  r.part('send').fire('click');
  await settle();
  assert.deepEqual([r.calls.at(-1), r.from], ['start:OTRA', STORED.provider + '\notro']);
  // Una frase dudosa la envía la persona, con el selector a la vista: cuenta como escrita.
  const doubtful = hearing();
  const other = await stageWindow({ voice: doubtful.voice });
  other.part('voice').fire('click');
  doubtful.answer(Object.assign({}, CLEAR_PHRASE, { from: VIEW, review: true }));
  await settle();
  other.part('send').fire('click');
  await settle();
  assert.deepEqual([other.calls, other.from], [['start:PRUEBA'], VIEW]);
});

test('la frase clara sale sin esperar respuestas anteriores, con el modelo de cuando se empezó a dictar y con su turno', async () => {
  const heard = hearing();
  const r = await stageWindow({ voice: heard.voice });
  r.part('voice').fire('click');
  replying(r); // lo escrito mientras se escucha se queda sin contestar
  typing(r, 'abre el bloc de notas');
  await settle();
  r.part('model').value = 'otro'; // cambia mientras se escucha
  heard.answer(CLEAR_PHRASE);
  await settle();
  assert.deepEqual([r.calls, r.from, r.turns], [['start:abre el bloc de notas', 'start:PRUEBA'], VIEW, [undefined, CLEAR_PHRASE.turn]]);
});

test('la frase dictada que vuelve a la casilla por un cambio de proveedor sigue con su turno, y detener la retira', async () => {
  for (const review of [false, true]) {
    for (const halted of [false, true]) {
      const label = (review ? 'dudosa' : 'clara') + (halted ? ', detenida' : ', reenviada');
      const heard = hearing();
      const r = await stageWindow({ voice: heard.voice });
      r.answer = { ok: false, code: 'moved', error: 'NO_ENVIADA', running: false };
      r.part('voice').fire('click');
      heard.answer(review ? DOUBTFUL_PHRASE : CLEAR_PHRASE);
      await settle();
      if (review) { r.part('send').fire('click'); await settle(); }
      assert.equal(r.part('instruction').value, 'PRUEBA', label);
      r.part('model').value = 'otro';
      if (halted) r.part('stop').fire('click'); else r.part('send').fire('click');
      await settle();
      if (halted) assert.deepEqual([r.part('instruction').value, r.calls], ['', ['start:PRUEBA', 'stop']], label);
      else assert.deepEqual([r.turns, r.from], [[CLEAR_PHRASE.turn, CLEAR_PHRASE.turn], STORED.provider + '\notro'], label);
    }
  }
  // Lo escrito que vuelve sigue siendo de quien lo escribió: detener no lo retira.
  const r = await stageWindow();
  r.answer = { ok: false, code: 'moved', error: 'NO_ENVIADA', running: false };
  typing(r, 'ESCRITA');
  await settle();
  r.part('stop').fire('click');
  assert.equal(r.part('instruction').value, 'ESCRITA');
});

test('si el cambio de proveedor no se guardó, lo escrito o dictado lleva lo que la persona tenía a la vista, no lo que sigue en uso', async () => {
  // Claude sigue en uso: elegir Ollama falló, pero la ventana todavía enseña Ollama.
  const choose = (r) => {
    r.slow = []; r.unsaved = 1;
    r.part('provider').value = 'ollama';
    r.part('provider').fire('change');
    r.part('model').value = 'm';
  };
  const typed = await stageWindow();
  choose(typed);
  typing(typed, 'NOTA_LOCAL');
  await settle();
  assert.deepEqual([typed.calls, typed.from, typed.config.provider], [['start:NOTA_LOCAL'], 'ollama\nm', 'claude']);
  // Al dictar cuenta lo que se veía al pulsar el botón, aunque el proceso principal diga que en uso estaba otro.
  const heard = hearing();
  const spoken = await stageWindow({ voice: heard.voice });
  choose(spoken);
  spoken.part('voice').fire('click');
  spoken.slow[0](); // el fallo llega: la ventana vuelve a enseñar Claude
  await settle();
  assert.equal(spoken.part('provider').value, 'claude');
  heard.answer(Object.assign({}, CLEAR_PHRASE, { from: 'claude\n' + STORED.model }));
  await settle();
  assert.deepEqual([spoken.calls, spoken.from], [['start:PRUEBA'], 'ollama\nm']);
});

test('una frase dictada que no se envió vuelve a la casilla, sin pisar lo que se haya escrito, y la ventana sigue ocupada si algo corre', async () => {
  for (const running of [false, true]) {
    for (const typed of ['', 'YA_ESCRITO']) {
      const heard = hearing();
      const r = await stageWindow({ voice: heard.voice });
      let release;
      r.answer = new Promise((resolve) => { release = resolve; });
      r.part('voice').fire('click');
      heard.answer(Object.assign({}, CLEAR_PHRASE, { from: VIEW }));
      await settle();
      r.part('instruction').value = typed;
      release({ ok: false, code: 'moved', error: 'NO_ENVIADA', running: running });
      await settle();
      assert.equal(r.part('instruction').value, typed || 'PRUEBA');
      assert.deepEqual(failures(r), ['NO_ENVIADA']);
      assert.match(notes(r).at(-1), typed ? /^No la puse en la casilla/ : /^Quedó escrita en la casilla/); // dice dónde quedó
      assert.deepEqual(r.calls, ['start:PRUEBA']); // no se reenvía sola
      r.part('instruction').value = '';
      r.part('send').fire('click'); // con la casilla vacía, enviar solo detiene si la ventana está ocupada
      await settle();
      assert.deepEqual(r.calls.slice(1), running ? ['stop'] : []);
    }
  }
});

// --- La casilla es de quien escribe: la frase dictada no pasa por encima de un borrador. ---
test('lo que la persona tiene escrito en la casilla no lo pisa la frase dictada', async () => {
  // Una frase clara se envía sin pasar por la casilla. Una dudosa no se pone encima: queda dicha en la conversación.
  for (const review of [false, true]) {
    for (const when of ['antes de dictar', 'mientras se dicta']) {
      const label = when + (review ? ', frase dudosa' : ', frase clara');
      const heard = hearing();
      const r = await stageWindow({ voice: heard.voice });
      if (when === 'antes de dictar') r.part('instruction').value = 'un borrador a medias';
      r.part('voice').fire('click');
      await settle();
      r.part('instruction').value = 'un borrador a medias';
      heard.answer(review ? DOUBTFUL_PHRASE : CLEAR_PHRASE);
      await settle();
      assert.equal(r.part('instruction').value, 'un borrador a medias', label);
      assert.deepEqual(r.calls, review ? [] : ['start:PRUEBA'], label);
      assert.equal(notes(r).some((line) => line.includes('PRUEBA')), review, label); // lo que se oyó y no se envió queda a la vista
      if (review) assert.equal(r.part('status').textContent, 'Listo', label); // y la ventana deja de decir que escucha
      assert.deepEqual(failures(r), [], label);
    }
  }
});

test('un borrador escrito con una instrucción anterior aún sin contestar sigue en la casilla cuando Live la contesta', async () => {
  for (const review of [false, true]) {
    const heard = hearing();
    const r = await stageWindow({ voice: heard.voice });
    r.part('voice').fire('click');
    await settle();
    const reply = replying(r);
    typing(r, 'abre el bloc de notas');
    await settle();
    heard.answer(review ? DOUBTFUL_PHRASE : CLEAR_PHRASE);
    await settle();
    r.part('instruction').value = 'un borrador a medias';
    reply({ ok: true });
    await settle();
    assert.equal(r.part('instruction').value, 'un borrador a medias', review ? 'frase dudosa' : 'frase clara');
  }
});

test('la frase dudosa que se envía tal como llegó lleva el turno de su dictado; cambiada, ya es de quien la escribió', async () => {
  for (const [sent, turn] of [['PRUEBA', CLEAR_PHRASE.turn], ['PRUEBA ', CLEAR_PHRASE.turn], ['PRUEBA dos', undefined]]) {
    const heard = hearing();
    const r = await stageWindow({ voice: heard.voice });
    r.part('voice').fire('click');
    heard.answer(DOUBTFUL_PHRASE);
    await settle();
    assert.deepEqual(r.calls, [], sent);
    typing(r, sent); // Enter con la casilla como quedó, o después de retocarla
    await settle();
    assert.deepEqual(r.calls, ['start:' + sent.trim()], sent);
    assert.deepEqual(r.turns, [turn], sent);
    typing(r, 'PRUEBA'); // lo que la persona escriba después, aunque repita la frase, ya no lleva aquel turno
    await settle();
    assert.deepEqual(r.turns, [turn, undefined], sent);
  }
});

test('dictar otra vez sustituye a la frase dudosa anterior si nadie la tocó', async () => {
  let now = hearing();
  const r = await stageWindow({ voice: () => now.voice() });
  const dictate = async (phrase) => { now = hearing(); r.part('voice').fire('click'); now.answer(phrase); await settle(); };
  await dictate(DOUBTFUL_PHRASE);
  assert.equal(r.part('instruction').value, 'PRUEBA');
  await dictate(Object.assign({}, DOUBTFUL_PHRASE, { text: 'OTRA', turn: 8 }));
  assert.equal(r.part('instruction').value, 'OTRA');
  r.part('send').fire('click');
  await settle();
  assert.deepEqual(r.calls, ['start:OTRA']);
  assert.deepEqual(r.turns, [8]);
  // Una frase clara también retira a la dudosa que seguía esperando: no queda a un Enter de enviarse.
  await dictate(DOUBTFUL_PHRASE);
  await dictate(Object.assign({}, CLEAR_PHRASE, { text: 'TERCERA', turn: 9 }));
  assert.deepEqual(r.calls, ['start:OTRA', 'start:TERCERA']);
  assert.deepEqual(r.turns, [8, 9]);
  assert.equal(r.part('instruction').value, '');
});

test('detener desde la ventana retira la frase dictada que esperaba en la casilla sin tocar; lo que la persona escribió se queda', async () => {
  const halts = { 'el botón ■': (r) => r.part('stop').fire('click'), 'la tecla Esc': (r) => r.key('Escape') };
  for (const [name, halt] of Object.entries(halts)) {
    for (const edited of [false, true]) {
      const label = name + (edited ? ', frase cambiada' : ', frase sin tocar');
      const heard = hearing();
      const r = await stageWindow({ voice: heard.voice });
      r.part('voice').fire('click');
      heard.answer(DOUBTFUL_PHRASE);
      await settle();
      if (edited) r.part('instruction').value = 'PRUEBA dos';
      halt(r);
      await settle();
      assert.equal(r.part('instruction').value, edited ? 'PRUEBA dos' : '', label);
      // La frase que se retira no desaparece sin más: la ventana dice cuál era y por qué.
      assert.deepEqual(notes(r).filter((line) => line.includes('PRUEBA')),
        edited ? [] : ['Retiré de la casilla la frase dictada «PRUEBA»: detuviste antes de enviarla.'], label);
      assert.deepEqual(r.calls, ['stop'], label);
      typing(r, 'PRUEBA'); // lo que la persona escriba después, aunque repita la frase, es suyo
      await settle();
      assert.deepEqual(r.turns, [undefined], label);
    }
  }
});

test('el puente de Live entrega al proceso principal la instrucción con su destino y el turno de su dictado', async () => {
  const sent = [];
  let api = null;
  const electron = {
    contextBridge: { exposeInMainWorld: (_name, exposed) => { api = exposed; } },
    ipcRenderer: { invoke: async (...args) => { sent.push(args); }, on() {} }
  };
  vm.runInNewContext(bridge, { require: (name) => { assert.equal(name, 'electron'); return electron; } });
  await api.start('PRUEBA', VIEW, 7);
  await api.start('abre el bloc de notas', VIEW);
  assert.deepEqual(sent, [['live:start', 'PRUEBA', VIEW, 7], ['live:start', 'abre el bloc de notas', VIEW, undefined]]);
});
