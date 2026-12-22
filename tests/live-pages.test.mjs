// Contrato entre las páginas de AirPilot Live, sus puentes (preload) y el proceso principal.
// No abre un navegador: lee los archivos y comprueba que cada pieza que una parte usa
// exista en la otra. Un nombre que cambie en un solo lado deja un botón sin efecto, y eso
// no lo detecta ninguna prueba de la lógica.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (name) => readFileSync(path.join(root, name), 'utf8');
const all = (text, pattern) => [...new Set([...text.matchAll(pattern)].map((m) => m[1]))].sort();

const page = read('live.html');
const renderer = read('live_renderer.js');
const bridge = read('live_preload.js');
const main = read('live_main.js');
const layer = read('overlay.html');
const layerBridge = read('overlay_preload.js');

const ids = (html) => all(html, /\sid="([^"]+)"/g);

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
  for (const [name, text] of [['live_renderer.js', renderer], ['overlay.html', layer], ['live.html', page]]) {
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
  assert.match(renderer, /ev\.type === 'mode'\) \{ \$\('#mode'\)\.value = ev\.mode === 'guide' \? 'guide' : 'act'; \}/);
  assert.match(renderer, /res\.order === 'stop' \? 'Detenido' : 'Listo'/);
  assert.match(main, /setMode: \(mode\) => \{ saveConfig\(\{ mode: mode \}\); send\(\{ type: 'mode', mode: config\.mode \}\); \}/);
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
});
