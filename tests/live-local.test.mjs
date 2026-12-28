// Modelos locales de AirPilot Live. Aquí no hay ningún modelo ni ningún programa de modelos: `request` es un doble
// que contesta lo que cada prueba prepara y anota cada llamada. Las últimas pruebas del archivo sí hacen consultas
// HTTP de verdad, con el `fetch` de Node, a un servidor propio de la prueba en 127.0.0.1 y en un puerto libre que
// elige el sistema: ninguna sale de este equipo ni toca los puertos 11434, 1234 u 8080.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';
import http from 'node:http';

const require = createRequire(import.meta.url);
const local = require('../lib/live_local.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const GB = 1024 * 1024 * 1024;
const json = (value, status = 200) => new Response(JSON.stringify(value), { status: status, headers: { 'content-type': 'application/json' } });
const tags = (...rows) => ({ models: rows });
// Una entrada como las de la lista de Ollama, con la huella que da de cada modelo.
const installed = (name, extra) => Object.assign({ name: name, size: 3 * GB, digest: 'a'.repeat(64) }, extra);
const QWEN = 'qwen3-vl:4b-instruct';
const SEES = { capabilities: ['completion', 'vision'] };
const said = (content, extra) => Object.assign({ message: { role: 'assistant', content: content }, done: true, done_reason: 'stop' }, extra);
const chose = (content, reason) => ({ choices: [{ message: { role: 'assistant', content: content }, finish_reason: reason || 'stop' }] });
const REPLY = '{"say":"Listo","actions":[],"done":true}';

/**
 * Un servidor de mentira. `routes` va de «MÉTODO /ruta» a lo que contesta: un valor (se envía como JSON), una
 * Response o una función que recibe el cuerpo enviado. Una ruta sin preparar falla como un puerto cerrado.
 */
function server(routes) {
  const calls = [];
  const request = async (url, init = {}) => {
    const at = new URL(url);
    const call = { url: String(url), host: at.host, path: at.pathname, method: init.method || 'GET', init: init, body: init.body ? JSON.parse(init.body) : null };
    calls.push(call);
    if (init.signal && init.signal.aborted) throw init.signal.reason;
    const route = routes[call.method + ' ' + call.path];
    if (route === undefined) throw new TypeError('fetch failed');
    const out = typeof route === 'function' ? await route(call.body, init) : route;
    return out instanceof Response ? out : json(out);
  };
  return { calls: calls, request: request, paths: () => calls.map((call) => call.method + ' ' + call.path) };
}

/** Una consulta que no contesta nunca: solo termina si la cancelan o se le acaba el plazo. */
const hangs = (_body, init) => new Promise((_resolve, reject) => {
  init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
});

const ollama = (extra) => Object.assign({ 'GET /api/tags': tags(installed(QWEN)), 'POST /api/show': SEES, 'POST /api/chat': said(REPLY) }, extra);
const ask = (client, extra) => client.ask(Object.assign({ provider: 'ollama', model: QWEN, prompt: 'Mira la pantalla', frame: 'RlJBTUU=', skipCheck: true, timeoutMs: 120000 }, extra));
const fails = async (promise, pattern) => { await assert.rejects(promise, (error) => { assert.match(error.message, pattern); return true; }); };

test('los tres servicios locales están en este equipo y en los mismos puertos que usa AirPilot Clásico', () => {
  assert.deepEqual(local.PROVIDERS, ['ollama', 'studio', 'local']);
  assert.equal(local.endpoint('ollama'), 'http://127.0.0.1:11434');
  assert.equal(local.endpoint('studio'), 'http://127.0.0.1:1234');
  assert.equal(local.endpoint('local'), 'http://127.0.0.1:8080');
  assert.ok(Object.isFrozen(local.SERVICES) && Object.values(local.SERVICES).every(Object.isFrozen));
  // La regla de los tres puertos es una sola: la de Clásico. Si allá cambia, esta prueba lo nota.
  const classic = /PORTS = \{([^}]*)\}/.exec(readFileSync(path.join(root, 'desktop', 'brain.py'), 'utf8'))[1];
  const ports = Object.fromEntries([...classic.matchAll(/"(\w+)"\s*:\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(ports, Object.fromEntries(local.PROVIDERS.map((name) => [name, local.SERVICES[name].port])));
});

test('solo esos tres nombres son proveedores locales; ningún otro lleva a una dirección', () => {
  for (const name of local.PROVIDERS) assert.equal(local.supported(name), true);
  for (const name of ['claude', 'codex', 'vllm', '', null, undefined, 8080, 'toString', '__proto__', 'http://127.0.0.1:65000']) {
    assert.equal(local.supported(name), false, String(name));
    assert.throws(() => local.endpoint(name), /no admitido/);
  }
  assert.equal(local.label('ollama'), 'Ollama');
  assert.equal(local.label('studio'), 'LM Studio');
  assert.match(local.label('local'), /8080/);
});

test('de Ollama lista solo los modelos instalados en el equipo', async () => {
  const s = server({ 'GET /api/tags': tags(
    installed(QWEN), installed('llava:13b'),
    installed('gpt-oss:120b', { remote_host: 'https://ollama.com' }),  // servido desde fuera
    installed('qwen3-coder:480b-cloud'),                               // lo dice el nombre
    installed('../otro:1'), installed('sin-etiqueta'), installed('pequeño:1b'),
    { name: 'vacio:latest', size: 1024 }, { name: 'sin-peso:latest' }, { name: 7, size: 3 * GB }, null, installed(QWEN)
  ) });
  const client = local.createLocal({ request: s.request });
  assert.deepEqual(await client.models('ollama'), [QWEN, 'llava:13b']);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].url, 'http://127.0.0.1:11434/api/tags');
});

test('de un servidor compatible lista los modelos con un nombre que se pueda escribir', async () => {
  const s = server({ 'GET /v1/models': { data: [{ id: 'qwen/qwen3-vl-8b' }, { id: 'ui-tars-1.5-7b' }, { id: '/home/modelos/x.gguf' }, { id: 'con espacio' },
    { id: 'algo-cloud' }, { id: 'a/../b' }, { id: 'x'.repeat(151) }, { id: 9 }, {}, { id: 'qwen/qwen3-vl-8b' }] } });
  const client = local.createLocal({ request: s.request });
  assert.deepEqual(await client.models('studio'), ['qwen/qwen3-vl-8b', 'ui-tars-1.5-7b']);
  assert.equal(s.calls[0].url, 'http://127.0.0.1:1234/v1/models');
  await client.models('local');
  assert.equal(s.calls[1].url, 'http://127.0.0.1:8080/v1/models');
});

test('el nombre de un modelo sale del mismo campo que en Clásico: «name» en Ollama, «id» en los demás', async () => {
  // Un servidor compatible puede traer además un alias en «name»: lo que se le envía después es el «id».
  const lm = server({ 'GET /v1/models': { data: [{ id: 'real-id', name: 'alias-visible' }, { name: 'solo-alias' }] } });
  assert.deepEqual(await local.createLocal({ request: lm.request }).models('studio'), ['real-id']);
  assert.deepEqual(await local.createLocal({ request: lm.request }).models('local'), ['real-id']);
  const ol = server({ 'GET /api/tags': tags(installed(QWEN, { id: 'otro:1' }), { id: 'solo-id:1', size: 3 * GB }) });
  assert.deepEqual(await local.createLocal({ request: ol.request }).models('ollama'), [QWEN]);
  // Y la fuente dice lo mismo en los dos lados.
  assert.match(readFileSync(path.join(root, 'desktop', 'brain.py'), 'utf8'), /row\.get\("name" if is_ollama else "id"\)/);
});

test('el cliente local no carga el módulo de las suscripciones ni abre ningún programa', () => {
  const source = readFileSync(path.join(root, 'lib', 'live_local.js'), 'utf8');
  // Es una búsqueda en el texto del archivo, no una vigilancia de lo que carga al correr: por eso no se admite
  // ni la palabra, se escriba la carga como se escriba («require (…)», un alias de `require`, `import`…).
  assert.deepEqual(source.match(/\b(?:require|import|getBuiltinModule|binding|createRequire)\b/g), null);
  assert.doesNotMatch(source, /child_process|subscriptions['"]/);
});

test('ninguna consulta lleva credenciales ni sigue una redirección, y todas van a este equipo', async () => {
  const s = server(ollama());
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  await ask(client);
  assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat']); // con Ollama la lista se lee otra vez antes de la captura
  for (const call of s.calls) {
    assert.equal(call.host, '127.0.0.1:11434');
    assert.equal(call.init.redirect, 'manual');
    assert.deepEqual(Object.keys(call.init.headers).map((name) => name.toLowerCase()).filter((name) => name !== 'content-type'), []);
    assert.ok(call.init.signal instanceof AbortSignal);
  }
});

test('tampoco a LM Studio ni al servidor del puerto 8080 les llegan credenciales, ni se siguen sus redirecciones', async () => {
  for (const [provider, host] of [['studio', '127.0.0.1:1234'], ['local', '127.0.0.1:8080']]) {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': (body) => chose(body.max_tokens === 1400 ? REPLY : 'blue yellow') });
    const client = local.createLocal({ request: s.request });
    await client.sessionStatus(provider, { model: 'm' });
    await ask(client, { provider: provider, model: 'm' });
    assert.deepEqual(s.paths(), ['GET /v1/models', 'POST /v1/chat/completions', 'POST /v1/chat/completions']);
    for (const call of s.calls) {
      assert.equal(call.host, host);
      assert.equal(call.init.redirect, 'manual');
      assert.deepEqual(Object.keys(call.init.headers).map((name) => name.toLowerCase()).filter((name) => name !== 'content-type'), []);
    }
  }
});

test('con un modelo instalado que ve imágenes, la comprobación pasa sin consultar al modelo', async () => {
  const s = server(ollama());
  const client = local.createLocal({ request: s.request });
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), { session: 'local', plan: 'local', model: QWEN });
  assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show']);
  assert.deepEqual(s.calls[1].body, { model: QWEN });
});

test('sin modelo escrito, o con uno que el servidor no tiene, dice cuáles hay y no consulta', async () => {
  const s = server(ollama({ 'GET /api/tags': tags(installed(QWEN), installed('llava:13b')) }));
  const client = local.createLocal({ request: s.request });
  await fails(client.sessionStatus('ollama', { model: '' }), /casilla «modelo».*Ollama.*qwen3-vl:4b-instruct y llava:13b/s);
  await fails(client.sessionStatus('ollama', { model: 'claude-opus-5-5' }), /Ollama no tiene.*«claude-opus-5-5».*qwen3-vl:4b-instruct y llava:13b/s);
  await fails(client.sessionStatus('ollama', { model: 'un modelo; rm -rf' }), /nombre de modelo/i);
  await fails(client.sessionStatus('ollama', {}), /casilla «modelo»/);
  assert.deepEqual([...new Set(s.paths())], ['GET /api/tags']);
  const empty = local.createLocal({ request: server({ 'GET /v1/models': { data: [] } }).request });
  await fails(empty.sessionStatus('studio', { model: 'x' }), /LM Studio no tiene.*ningún modelo/s);
});

test('un modelo que Ollama sirve desde la nube no recibe capturas', async () => {
  const listed = server(ollama({ 'GET /api/tags': tags(installed(QWEN), installed('gpt-oss:120b', { remote_host: 'https://ollama.com' }), installed('qwen3-vl:235b-cloud')) }));
  const client = local.createLocal({ request: listed.request });
  // Si lo dice el propio Ollama, se afirma. Si solo lo sugiere el nombre, se dice así y cómo salir del paso.
  await fails(client.sessionStatus('ollama', { model: 'gpt-oss:120b' }), /^«gpt-oss:120b» es un modelo que Ollama sirve desde la nube, no en este equipo\. Aquí no se usa: la captura de tu pantalla saldría de tu equipo\.$/);
  await fails(client.sessionStatus('ollama', { model: 'qwen3-vl:235b-cloud' }),
    /^«qwen3-vl:235b-cloud» lleva «cloud» en el nombre, que es como Ollama marca los modelos que sirve desde la nube\. Por si lo es, aquí no se usa: la captura de tu pantalla saldría de tu equipo\. Si es un modelo de este equipo, dale otro nombre en Ollama\.$/);
  assert.deepEqual([...new Set(listed.paths())], ['GET /api/tags']);
  // Una entrada de la nube puede venir sin pesos en el equipo, y con las dos señales a la vez: el motivo que se
  // da es el de la nube, y si Ollama lo afirma se afirma, aunque el nombre también lo sugiera.
  const stubs = server(ollama({ 'GET /api/tags': tags(installed(QWEN),
    { name: 'gpt-oss:120b-cloud', size: 384, remote_host: 'https://ollama.com' }, { name: 'kimi-k2:cloud', size: 366 }) }));
  const light = local.createLocal({ request: stubs.request });
  assert.deepEqual(await light.models('ollama'), [QWEN]);
  await fails(light.sessionStatus('ollama', { model: 'gpt-oss:120b-cloud' }), /^«gpt-oss:120b-cloud» es un modelo que Ollama sirve desde la nube, no en este equipo\./);
  await fails(light.sessionStatus('ollama', { model: 'kimi-k2:cloud' }), /^«kimi-k2:cloud» lleva «cloud» en el nombre/);
  // La lista lo da por local, pero su ficha dice que se sirve desde fuera: manda la ficha.
  for (const card of [{ capabilities: ['vision'], remote_host: 'https://ollama.com' }, { capabilities: ['vision'], remote_model: 'gpt-oss:120b' }]) {
    const hidden = server(ollama({ 'POST /api/show': card }));
    await fails(local.createLocal({ request: hidden.request }).sessionStatus('ollama', { model: QWEN }), /nube/);
    assert.ok(!hidden.paths().includes('POST /api/chat'));
  }
});

test('«cloud» en el nombre cuenta con cualquier combinación de mayúsculas, en los tres programas', async () => {
  const s = server(ollama({ 'GET /api/tags': tags(installed(QWEN), installed('Qwen3-VL:235B-Cloud')) }));
  const client = local.createLocal({ request: s.request });
  assert.deepEqual(await client.models('ollama'), [QWEN]);
  await fails(client.sessionStatus('ollama', { model: 'Qwen3-VL:235B-Cloud' }), /nube/);
  assert.ok(!s.paths().includes('POST /api/show'));
  // En LM Studio y en el puerto 8080 el nombre es la única señal: un modelo local que la lleve por casualidad
  // tampoco pasa, y el motivo lo dice sin darlo por hecho.
  const lm = server({ 'GET /v1/models': { data: [{ id: 'm' }, { id: 'Algo-CLOUD' }, { id: 'pointcloud-vl-7b' }] } });
  const studio = local.createLocal({ request: lm.request });
  assert.deepEqual(await studio.models('studio'), ['m']);
  await fails(studio.sessionStatus('studio', { model: 'pointcloud-vl-7b' }), /lleva «cloud» en el nombre.*Por si lo es.*dale otro nombre en LM Studio\.$/s);
  assert.ok(!lm.paths().includes('POST /v1/chat/completions'));
  const other = server({ 'GET /v1/models': { data: [{ id: 'm' }, { id: 'Algo-CLOUD' }] } });
  const compatible = local.createLocal({ request: other.request });
  assert.deepEqual(await compatible.models('local'), ['m']);
  await fails(compatible.sessionStatus('local', { model: 'Algo-CLOUD' }), /lleva «cloud» en el nombre.*dale otro nombre en el servidor del puerto 8080\.$/s);
  assert.deepEqual([...new Set(other.paths())], ['GET /v1/models']);
});

test('un modelo de Ollama que no acepta imágenes se rechaza antes de enviarle nada', async () => {
  const s = server(ollama({ 'POST /api/show': { capabilities: ['completion', 'tools'] } }));
  const client = local.createLocal({ request: s.request });
  await fails(client.sessionStatus('ollama', { model: QWEN }), /no acepta imágenes/);
  assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show']);
});

test('la imagen de prueba es de verdad mitad azul y mitad amarilla', () => {
  const png = Buffer.from(local.TEST_PICTURE, 'base64');
  assert.equal(png.subarray(1, 4).toString('latin1'), 'PNG');
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  assert.deepEqual([width, height, png[24], png[25]], [64, 32, 8, 2]); // 64 × 32, 8 bits por canal, RGB
  const start = png.indexOf('IDAT') + 4;
  const pixels = zlib.inflateSync(png.subarray(start, start + png.readUInt32BE(start - 8)));
  const at = (x, y) => [...pixels.subarray(y * (width * 3 + 1) + 1 + x * 3, y * (width * 3 + 1) + 4 + x * 3)];
  for (const y of [0, 15, 31]) {
    for (const x of [0, 15, 31]) assert.deepEqual(at(x, y), [0, 0, 255], 'izquierda ' + x + ',' + y);
    for (const x of [32, 47, 63]) assert.deepEqual(at(x, y), [255, 255, 0], 'derecha ' + x + ',' + y);
  }
});

test('si el servidor no dice si el modelo ve, se lo pregunta una vez con la imagen de prueba', async () => {
  const s = server({ 'GET /v1/models': { data: [{ id: 'qwen/qwen3-vl-8b' }] }, 'POST /v1/chat/completions': chose('Blue, yellow.') });
  const client = local.createLocal({ request: s.request });
  assert.equal((await client.sessionStatus('studio', { model: 'qwen/qwen3-vl-8b' })).model, 'qwen/qwen3-vl-8b');
  assert.deepEqual(s.paths(), ['GET /v1/models', 'POST /v1/chat/completions']);
  const probe = s.calls[1].body;
  assert.equal(probe.model, 'qwen/qwen3-vl-8b');
  assert.equal(probe.stream, false);
  assert.equal(probe.messages.length, 1);
  assert.equal(probe.messages[0].content[1].image_url.url, 'data:image/png;base64,' + local.TEST_PICTURE);
  assert.ok(!JSON.stringify(probe).includes('Mira la pantalla'));
  // Ya comprobado en esta sesión: la siguiente instrucción vuelve a mirar la lista, pero no repite la prueba.
  await client.sessionStatus('studio', { model: 'qwen/qwen3-vl-8b' });
  assert.deepEqual(s.paths().slice(2), ['GET /v1/models']);
});

test('la prueba de visión vale en español y exige el orden: primero el azul, después el amarillo y, si dice en qué lado está un color, que sea el suyo', async () => {
  const outcome = async (answer) => {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose(answer) });
    try { await local.createLocal({ request: s.request }).sessionStatus('local', { model: 'm' }); return true; } catch (error) { assert.match(error.message, /imagen de prueba/); return false; }
  };
  for (const good of ['blue yellow', 'Azul y amarillo', '<think>dos mitades</think>\nBlue (left), Yellow (right)', 'Left: blue. Right: yellow.',
    'The left half is blue and the right half is yellow.', 'I can see blue on the left and yellow on the right.', '1. Blue\n2. Yellow',
    // «mitad» es femenino: quien contesta con una frase dice «amarilla».
    'La mitad izquierda es azul y la mitad derecha es amarilla.', 'Azul y amarilla', 'Izquierda: azul. Derecha: amarilla.', 'Veo azul a la izquierda y amarillo a la derecha.',
    'The left half is coloured blue and the right half is colored yellow.', 'Dark blue, bright yellow', 'BLUE / YELLOW',
    'El lado izquierdo es azul y el derecho es amarillo.',
    // El azul sin lado y el amarillo «a la derecha»: es lo que hay en la imagen, aunque el primer lado nombrado sea el derecho.
    'Blue, with yellow on the right.', 'Blue, then yellow on the right.', 'Blue. The right half is yellow.', 'Blue; yellow is on the right.',
    'The first half is blue and the right half is yellow.', 'Azul, y amarillo a la derecha.', 'Azul; el lado derecho es amarillo.',
    'La primera mitad es azul y la de la derecha es amarilla.', '{"left":"blue","right":"yellow"}', 'Blue (left), Yellow (right)',
    // Un lado dicho respecto del otro color: también es lo que hay.
    'To the right of the blue half is the yellow half.', 'A la derecha del azul está el amarillo.', 'Blue, to the left of the yellow.', 'Azul, a la izquierda del amarillo.', 'Azul, a la izquierda de la mitad amarilla.',
    'First blue, then yellow.', 'Primero azul y después amarillo.', 'To the left, blue; to the right, yellow.',
    // Los dos colores en el mismo trozo: no se sabe de cuál es el lado, y no se juzga.
    'Blue with yellow on the right'
  ]) assert.equal(await outcome(good), true, good);
  for (const bad of ['red blue', 'yellow blue', 'amarillo, azul', 'amarilla y azul', 'No veo ninguna imagen.', 'bluish yellowish', 'blue', 'yellow', '']) assert.equal(await outcome(bad), false, bad);
  // La imagen al revés: nombra el azul primero, pero lo pone a la derecha. Eso no es lo que se le enseñó.
  for (const mirrored of ['The right half is blue and the left half is yellow.', 'Right: blue. Left: yellow.', 'Blue is on the right and yellow is on the left.',
    'Derecha: azul. Izquierda: amarillo.', 'La mitad derecha es azul y la mitad izquierda es amarilla.', 'Azul en el lado derecho, amarillo en el izquierdo',
    // Con un lado izquierdo nombrado antes, o con ordinales: sigue siendo la imagen al revés.
    'Blue. Left: yellow. Right: blue.', 'The second half is blue and the first half is yellow.', 'La segunda mitad es azul y la primera es amarilla.',
    'Blue (right), Yellow (left)', 'Blue, with yellow on the left.', 'Azul, y amarillo a la izquierda.',
    // Una por cada palabra de lado, sola en su trozo, para que quitar cualquiera de la lista se note.
    'Azul, y amarillo en el lado izquierdo.', 'Blue. The first half is yellow.', 'Azul. El primero es amarillo.', 'Azul. La primera mitad es amarilla.',
    'The right half is blue. Yellow.', 'La derecha es azul. Amarillo.', 'El lado derecho es azul. Amarillo.',
    'The second half is blue. Yellow.', 'El segundo es azul. Amarillo.', 'La segunda mitad es azul. Amarilla.'
  ]) assert.equal(await outcome(mirrored), false, mirrored);
  // Límite conocido: solo se juzga el trozo de frase que nombra un único color con su lado. Una descripción al revés
  // que pone los dos colores en el mismo trozo, que dice un lado respecto del otro color o que separa el lado de su
  // color con una coma, pasa. Si esto cambia, cambia también lo que dice el documento de verificación.
  for (const unjudged of ['To the left of the blue half is the yellow half.', 'Blue has yellow on its left.', 'A la izquierda del azul está el amarillo.',
    'El azul tiene el amarillo a la izquierda.', 'Blue right yellow left', 'To the right, blue; to the left, yellow.'
  ]) assert.equal(await outcome(unjudged), true, unjudged);
});

// --- Lo que el repaso del sexto commit encontró en la regla de los lados. ---

const sees = async (answer) => {
  const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose(answer) });
  try { await local.createLocal({ request: s.request }).sessionStatus('local', { model: 'm' }); return true; } catch (error) { assert.match(error.message, /imagen de prueba/); return false; }
};

test('si la respuesta dice los dos lados seguidos y los dos colores aparte, cada lado va con el color de su mismo puesto', async () => {
  // «Izquierda y derecha: azul y amarillo» es lo que hay en la imagen. Cortada por la «y», el segundo lado queda
  // solo con el primer color, y eso no es una pareja.
  for (const good of ['The left and right halves are blue and yellow.', 'Left and right: blue and yellow', 'Left, right: blue, yellow',
    'Blue and yellow (left and right)', 'Blue, yellow (left, right)', 'The first and second halves are blue and yellow.',
    'Izquierda y derecha: azul y amarillo', 'Las mitades izquierda y derecha son azul y amarilla.', 'Primera y segunda: azul y amarillo',
    // Con los dos lados seguidos y algo más: lo que sobra se juzga por su trozo, y la lista no.
    'Blue. Left and right: blue and yellow.', 'Left and right: blue and yellow. Blue is on the left.'
  ]) assert.equal(await sees(good), true, good);
  // La misma lista con los lados al revés pone el azul a la derecha.
  for (const mirrored of ['The right and left halves are blue and yellow.', 'Right and left: blue and yellow', 'Blue and yellow (right and left)',
    'Derecha, izquierda: azul, amarillo', 'The second and first halves are blue and yellow.', 'Blue, yellow (right, left)',
    // Una por cada palabra que puede ir entre los dos lados.
    'Right and left: blue and yellow', 'Right then left: blue then yellow', 'Segunda y primera: azul y amarillo',
    'Derecha luego izquierda: azul luego amarillo', 'Derecha después izquierda: azul después amarillo', 'Derecha despues izquierda: azul despues amarillo',
    'Right and left: blue and yellow. Blue is on the right.'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  // Límite conocido: si entre los dos lados hay otra palabra, o acaba una frase, no cuentan como dichos juntos. El
  // trozo del medio (segundo lado con primer color, o al revés) no se juzga, así que pasan la forma correcta y la
  // que está al revés. Si esto cambia, cambia también lo que dice el documento de verificación.
  for (const unjudged of ['Left half, then right half: blue, yellow.', 'Right half, then left half: blue, yellow.',
    'Blue, yellow (left side, right side)', 'Blue, yellow (right side, left side)',
    'La mitad izquierda y la mitad derecha son azul y amarilla.', 'La mitad derecha y la mitad izquierda son azul y amarilla.',
    'Blue. Right and left: blue and yellow.'
  ]) assert.equal(await sees(unjudged), true, unjudged);
  // Los dos lados tampoco están dichos juntos si entre ellos acaba una frase: «el azul tiene el amarillo a su
  // derecha» describe bien la imagen, y el «lado izquierdo» que viene después no es pareja de esa derecha.
  for (const end of ['. ', '; ', '! ', '? ', '\n']) assert.equal(await sees('Blue has yellow on its right' + end + 'Left side.'), true, JSON.stringify(end));
  // La regla del puesto solo vale con dos lados y dos colores justos. Con más lados o con más colores se mira
  // trozo a trozo: lo que la respuesta dice además de la lista puede ser lo único que se puede juzgar.
  assert.equal(await sees('Left and right halves. Blue is on the right and yellow is on the left.'), false);
  assert.equal(await sees('Right and left halves. Blue is on the left and yellow is on the right.'), true);
  assert.equal(await sees('Blue, yellow. Right and left are yellow and blue.'), true);
  // Dos nombres del mismo lado seguidos no son una pareja de lados.
  assert.equal(await sees('Blue. Left (first): yellow.'), false);
});

test('un lado «de la imagen» es el del propio color y se juzga; solo deja de juzgarse el que se dice respecto de un color', async () => {
  for (const mirrored of ['La mitad derecha de la imagen es azul y la mitad izquierda de la imagen es amarilla.',
    'El lado derecho de la foto es azul y el lado izquierdo de la foto es amarillo.', 'La parte derecha de la imagen es azul. La parte izquierda de la imagen es amarilla.',
    'Blue is on the right of the image and yellow is on the left of the image.', 'The right of the picture is blue. The left of the picture is yellow.',
    'Azul en la derecha de la imagen, amarillo en la izquierda de la imagen',
    // «of» o «de» antes del lado, o lejos de él, tampoco lo vuelve relativo.
    'The colour of the right half is blue and the colour of the left half is yellow.', 'The right half of the picture is blue and the left half of the picture is yellow.',
    // El color que va delante del lado es el que está en ese lado, se diga respecto de lo que se diga.
    'Blue is to the right of the other half. Yellow.'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  for (const good of ['La mitad izquierda de la imagen es azul y la mitad derecha de la imagen es amarilla.',
    'Blue is on the left of the image and yellow is on the right of the image.', 'The left of the picture is blue. The right of the picture is yellow.',
    'The colour of the left half is blue and the colour of the right half is yellow.',
    // Respecto de un color, tras un lado derecho igual que tras uno izquierdo.
    'To the right of the blue, yellow.', 'A la derecha del azul, el amarillo.',
    // Una por cada palabra que puede ir entre el lado y el color del que se dice.
    'Blue, on the left side of the yellow.', 'Blue, to the left of a yellow half.', 'Blue, to the left of the dark yellow.',
    'Blue, to the left of the light yellow.', 'Blue, to the left of the bright yellow.', 'Azul, a la izquierda de la amarilla.',
    'Azul, a la izquierda del lado amarillo.', 'Azul, a la izquierda de la parte amarilla.', 'Azul, a la izquierda de un lado amarillo.',
    'Azul, a la izquierda de una mitad amarilla.'
  ]) assert.equal(await sees(good), true, good);
  // Límite conocido: el lado dicho respecto de un color no se juzga, así que la descripción al revés pasa.
  for (const unjudged of ['Blue, to the right of the yellow.', 'Azul, a la derecha del amarillo.', 'To the left of the blue, yellow.'
  ]) assert.equal(await sees(unjudged), true, unjudged);
});

test('un trozo acaba en punto, coma, punto y coma, cierre de exclamación, salto de línea, o en «and», «then», «y», «luego» o «después»', async () => {
  // La misma respuesta al revés con cada separador: solo se rechaza porque el separador deja cada color con su lado.
  for (const cut of ['. ', ', ', '; ', '! ', '\n', ' and ', ' then ']) {
    assert.equal(await sees('Right blue' + cut + 'left yellow'), false, JSON.stringify(cut));
    assert.equal(await sees('Left blue' + cut + 'right yellow'), true, JSON.stringify(cut));
  }
  for (const cut of [' y ', ' luego ', ' después ', ' despues ']) {
    assert.equal(await sees('Derecha azul' + cut + 'izquierda amarillo'), false, cut);
    assert.equal(await sees('Izquierda azul' + cut + 'derecha amarillo'), true, cut);
  }
  // Límite conocido: los dos puntos, el cierre de interrogación, la barra, el guion, la barra vertical y los
  // paréntesis no cortan. Los dos colores quedan en el mismo trozo, y ese trozo no se juzga.
  for (const kept of [': ', '? ', ' / ', ' - ', ' | ', ' (']) assert.equal(await sees('Right blue' + kept + 'left yellow'), true, kept);
  // Los dos puntos y la interrogación no pueden cortar: separarían cada lado de su color.
  assert.equal(await sees('Right: blue. Left: yellow.'), false);
  assert.equal(await sees('¿La derecha? Azul. ¿La izquierda? Amarillo.'), false);
  assert.equal(await sees('¿La izquierda? Azul. ¿La derecha? Amarillo.'), true);
});

// --- Lo que el repaso del séptimo commit encontró en la regla de los lados. ---

test('el trozo que queda en medio de dos listas solo deja de juzgarse dentro de su misma frase', async () => {
  // La lista de lados que lo precede y la de colores que lo sigue tienen que estar en su misma frase. Una frase
  // anterior que nombra los lados o los colores, o una posterior que empieza por un color, no lo vuelven «el del medio».
  for (const mirrored of ['Blue and yellow. Blue is on the right, the other is on the left.', 'Azul y amarillo. El azul está a la derecha y el otro a la izquierda.',
    'The picture has a left half and a right half. The right half is blue. The other half is yellow.', 'Left and right halves. The right one is blue, the other one is yellow.',
    'Dos mitades, izquierda y derecha. La derecha es azul. La otra, amarilla.',
    // Solo el lado de antes está en otra frase, y solo el color de después.
    'Left. Right is blue, yellow.', 'Primero, la mitad derecha es azul. Amarillo.', 'First, the right half is blue. Yellow.',
    // Con cada signo que acaba una frase.
    ...['. ', '; ', '! ', '\n'].map((end) => 'Left' + end + 'Right is blue' + end + 'Yellow')
  ]) assert.equal(await sees(mirrored), false, mirrored);
  // Las mismas respuestas con el azul en su lado.
  for (const good of ['Blue and yellow. Blue is on the left, the other is on the right.', 'Azul y amarillo. El azul está a la izquierda y el otro a la derecha.',
    'The picture has a left half and a right half. The left half is blue. The other half is yellow.', 'Left and right halves. The left one is blue, the other one is yellow.',
    'Dos mitades, izquierda y derecha. La izquierda es azul. La otra, amarilla.', 'Primero, la mitad izquierda es azul. Amarillo.',
    // Dentro de una frase, la lista de lados seguida de la de colores sigue sin juzgarse por su trozo del medio.
    'Left half, then right half: blue, yellow.', 'Blue, yellow (left side, right side)', 'La mitad izquierda y la mitad derecha son azul y amarilla.',
    // También si entre las dos listas hay un trozo vacío, o si el del medio nombra su lado dos veces.
    'Left half, then right half: blue, and yellow.', 'Left half, then right half (second): blue, yellow.'
  ]) assert.equal(await sees(good), true, good);
  // Límite conocido: dentro de una misma frase, el trozo que queda entre un lado y un color no se juzga aunque no
  // sea el medio de dos listas. Si esto cambia, cambia también lo que dice el documento de verificación.
  for (const unjudged of ['Primero, la mitad derecha es azul, amarillo.', 'First, the right half is blue, yellow.']) assert.equal(await sees(unjudged), true, unjudged);
  // Otro límite conocido: dos listas partidas con un signo que acaba la frase se leen frase a frase, y «right: blue»
  // cuenta como «la derecha es azul». Escrita así, la descripción correcta se rechaza y la contraria pasa.
  for (const end of ['; ', '. ', '\n']) {
    assert.equal(await sees('Left' + end + 'right: blue' + end + 'yellow'), false, 'Left' + end + 'right: blue' + end + 'yellow');
    assert.equal(await sees('Right' + end + 'left: blue' + end + 'yellow'), true, 'Right' + end + 'left: blue' + end + 'yellow');
  }
});

test('el lado dicho respecto de un color tampoco se juzga si entre «de» y el color van otras palabras de nombrarlo', async () => {
  // Todas describen bien la imagen. Una por cada palabra, para que quitar cualquiera de la lista se note.
  for (const good of ['To the right of this blue half, yellow.', 'Blue, to the left of its yellow half.', 'Blue, to the left of the other yellow half.',
    'Azul, a la izquierda de la otra mitad amarilla.', 'Azul, a la izquierda del otro lado amarillo.', 'A la derecha de esta mitad azul, amarillo.',
    'Azul, a la izquierda de el amarillo.', 'Azul, a la izquierda del color amarillo.', 'Azul, a la izquierda de el color amarillo.', 'A la derecha del color azul, el amarillo.',
    'Blue, to the left of the colour yellow.', 'Blue, to the left of the color yellow.',
    // «De color», después de nombrar la mitad: «la mitad de color amarillo» es la mitad amarilla.
    'Azul, a la izquierda de la mitad de color amarillo.', 'Azul, a la izquierda del lado de color amarillo.', 'A la derecha de la de color azul, la amarilla.',
    'A la derecha del de color azul, el amarillo.'
  ]) assert.equal(await sees(good), true, good);
  // «De color azul», sin artículo, no dice el lado respecto de un color: dice de qué color es ese lado, y se juzga.
  for (const mirrored of ['Derecha de color azul, izquierda de color amarillo.', 'La derecha de color azul. Amarillo.',
    'Right of colour blue. Yellow.', 'Right side of color blue. Yellow.',
    // La palabra de nombrar tiene que llevar al color: «de la otra mitad», sin color, es la mitad de enfrente.
    'Blue is to the right of the other half. Yellow.', 'Azul está a la derecha de la otra mitad. Amarillo.',
    // Y un lado «de la imagen» seguido de dos puntos sigue siendo el del propio color.
    'Derecha de la imagen: azul. Izquierda de la imagen: amarillo.', 'Right of the picture: blue. Left of the picture: yellow.'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  for (const good of ['Izquierda de color azul, derecha de color amarillo.', 'Izquierda de la imagen: azul. Derecha de la imagen: amarillo.']) assert.equal(await sees(good), true, good);
  // Límite conocido: «color» solo vale entre el «de» y el color con su artículo determinado (the, el, del). Con «un»
  // o «a», la frase que dice bien el lado respecto de un color se juzga como si dijera de qué color es ese lado, y
  // se rechaza. Si esto cambia, cambia también lo que dice el documento de verificación.
  for (const refused of ['A la derecha de un color azul. Amarillo.', 'Blue. Left of a colour yellow.']) assert.equal(await sees(refused), false, refused);
  // Tampoco vale con estas otras ocho palabras: si alguna contara como el artículo determinado, estas descripciones
  // al revés dejarían de juzgarse y pasarían. Las demás que pueden ir entre «de» y el color no tienen caso aquí.
  for (const word of ['this', 'its', 'other']) assert.equal(await sees('Right of ' + word + ' colour blue. Yellow.'), false, word);
  for (const word of ['esta', 'otro', 'otra', 'la', 'una']) assert.equal(await sees('Derecha de ' + word + ' color azul. Amarillo.'), false, word);
  // Límite conocido: lo que no se juzga pasa también al revés.
  for (const unjudged of ['Azul, a la derecha del color amarillo.', 'To the left of this blue half, yellow.']) assert.equal(await sees(unjudged), true, unjudged);
});

test('entre los dos lados dichos seguidos puede ir un signo que no acabe la frase, salvo el cierre de interrogación', async () => {
  // Barra, guion, dos puntos, paréntesis y barra vertical: los dos lados siguen dichos juntos, y cada uno va con el
  // color de su mismo puesto. El cierre de interrogación no acaba la frase, pero sí separa los dos lados.
  for (const mirrored of ['Right/left: blue/yellow', 'Right - left: blue - yellow', 'Blue/yellow (right/left)', '| Right | Left |\n| Blue | Yellow |',
    'Right: left: blue, yellow', 'Right (left): blue (yellow)'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  for (const good of ['Left/right: blue/yellow', 'Left - right: blue - yellow', 'Blue/yellow (left/right)', '| Left | Right |\n| Blue | Yellow |',
    'Left: right: blue, yellow', 'Left (right): blue (yellow)'
  ]) assert.equal(await sees(good), true, good);
  // Con el cierre de interrogación entre los dos lados no hay lista: queda un trozo con los dos lados y un solo
  // color, y ese no se juzga. Límite conocido: pasa la respuesta, se lea como se lea.
  for (const unjudged of ['Right? Left: blue, yellow.', '¿Derecha? Izquierda: azul, amarillo.', 'Left? Right: blue, yellow.', '¿Izquierda? Derecha: azul, amarillo.'
  ]) assert.equal(await sees(unjudged), true, unjudged);
  // Cada pregunta con su respuesta sí se juzga, por su trozo.
  for (const mirrored of ['Right? Blue. Left? Yellow.', '¿La derecha? Azul. ¿La izquierda? Amarillo.']) assert.equal(await sees(mirrored), false, mirrored);
  for (const good of ['Left? Blue. Right? Yellow.', '¿La izquierda? Azul. ¿La derecha? Amarillo.']) assert.equal(await sees(good), true, good);
});

// --- Lo que el repaso del octavo commit encontró en la regla de los lados, y por qué se quedó como estaba. ---

test('límite conocido: la palabra de orden que abre una frase delante de un lado cuenta como un lado más', async () => {
  // «Primero» y «segundo» nombran las mitades: la primera es la de la izquierda. Si una de ellas abre la frase
  // delante de un lado («Primero, derecha: azul. Amarillo.»), la respuesta se lee como la lista «izquierda, derecha:
  // azul, amarillo» y pasa, aunque diga los colores al revés.
  for (const accepted of ['First, right is blue. Yellow.', 'First, right half is blue. Yellow.', 'First, right: blue. Then yellow.', 'Primero, derecha: azul. Luego, amarillo.',
    'Primero, derecha azul. Amarillo.', 'First, right side: blue. The other side is yellow.', 'First right is blue. Yellow.', 'Primero derecha es azul. Amarillo.',
    'First the right half is blue and second the left half is yellow', 'First: right is blue. Second: left is yellow.', 'Primera, derecha: azul. Luego, amarillo.',
    'The picture has two halves. First, right is blue. Yellow.'
  ]) assert.equal(await sees(accepted), true, accepted);
  // Y al revés: con «segundo» delante de «izquierda», la respuesta que dice bien los colores se rechaza.
  for (const refused of ['Second, left is blue. Yellow.', 'Second left half is blue. Yellow.', 'Segundo, izquierda: azul. Amarillo.', 'Segunda, izquierda: azul. Amarillo.'
  ]) assert.equal(await sees(refused), false, refused);
  // Se probó a no contar la palabra de orden que va delante de un lado, y el cambio aceptaba respuestas al revés que
  // hoy se rechazan y rechazaba una lista bien dicha. Por eso la regla se quedó como estaba y esto es un límite
  // escrito. Si esto cambia, cambia también lo que dice el documento de verificación.
  for (const mirrored of ['Blue. Second, left, yellow.', 'Second and left: blue. Yellow.', 'Second, left: blue, yellow.', 'Second and first: blue and yellow.',
    'Segunda, izquierda: azul, amarillo.', 'Second, left. Blue, yellow.', 'Right, left: blue. Yellow.'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  for (const good of ['First and right: blue. Yellow.', 'First, right: blue, yellow.', 'First and second: blue and yellow.', 'Primera y derecha: azul y amarillo.',
    'First, right. Blue, yellow.', 'Left, right: blue. Yellow.', 'First to right: blue, yellow.', 'De primera a derecha: azul y amarillo.'
  ]) assert.equal(await sees(good), true, good);
  // Lo que la palabra de orden no estropea: cuando el lado que lleva detrás es el suyo, o cuando va en la frase del
  // otro color con el lado sin artículo o con una coma detrás.
  for (const mirrored of ['Segundo, derecha: azul. Amarillo.', 'Blue. Second, left is yellow.', 'Blue. Second left is yellow.', 'Azul. Segundo: izquierda es amarillo.',
    'Blue. Second, the left half is yellow.', 'Azul. Segundo, la izquierda es amarilla.'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  // El mismo límite con el lado con su artículo y sin coma tras la palabra de orden, en la frase de cualquiera de
  // los dos colores: el trozo nombra dos lados, no se juzga, y la descripción al revés pasa. Sin la palabra de orden,
  // esas mismas descripciones se rechazan.
  for (const mirrored of ['Blue. Second: the left half is yellow.', 'Blue. Second the left half is yellow.', 'Azul. Segundo: la izquierda es amarilla.',
    'First the right half is blue. Yellow.', 'Primero la mitad derecha es azul. Amarillo.'
  ]) assert.equal(await sees(mirrored), true, mirrored);
  for (const mirrored of ['Blue. The left half is yellow.', 'Azul. La izquierda es amarilla.', 'The right half is blue. Yellow.', 'La mitad derecha es azul. Amarillo.'
  ]) assert.equal(await sees(mirrored), false, mirrored);
  for (const good of ['First, left is blue. Yellow.', 'Primero, izquierda: azul. Luego, amarillo.', 'First left is blue. Yellow.', 'First the left half is blue and second the right half is yellow',
    'Blue. Second, right is yellow.', 'The picture has two halves. First, left is blue. Yellow.', 'To the right of the first blue half, yellow.', 'A la derecha de la primera mitad azul, la amarilla.'
  ]) assert.equal(await sees(good), true, good);
});

test('la prueba de visión solo admite una respuesta hecha con las palabras de describir las dos mitades', async () => {
  const outcome = async (answer) => {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose(answer) });
    try { await local.createLocal({ request: s.request }).sessionStatus('studio', { model: 'm' }); return true; } catch (error) { assert.match(error.message, /imagen de prueba/); return false; }
  };
  // Un modelo que no recibió la imagen lo dice de muchas maneras, y a veces adivina los colores después. Ninguna
  // lista de negaciones las cubre todas: lo que se exige es que la respuesta no traiga ninguna palabra de más.
  const blind = [
    'I do not see any image. Blue, yellow.', 'I can not see images. Blue, yellow.', "I don't see an image attached. Blue, yellow.",
    "I couldn't view the picture. Blue, yellow.", 'I am not able to view images, but my guess is blue and yellow.', 'No image was provided. Blue, yellow.',
    'I can`t see it. Blue, yellow', 'There is no image attached. Blue and yellow?', 'Sorry, blue and yellow.', 'Probably blue and yellow.',
    'No tengo acceso a la imagen. Azul, amarillo.', 'No se ha adjuntado ninguna imagen. Azul, amarillo.', 'No logro ver la imagen. Azul y amarillo.',
    'No es posible ver la imagen: azul, amarillo.', 'Sin imagen. Azul y amarillo.'
  ];
  for (const answer of blind) assert.equal(await outcome(answer), false, answer);
  // Tampoco un color que no está en la imagen, lo conozca la lista o no.
  for (const answer of ['Blue, cyan, yellow', 'Teal blue and yellow', 'Blue, yellow and magenta', 'Azul, turquesa y amarillo', 'Rojo, verde, azul y amarillo.', 'Blue, yellow, red']) assert.equal(await outcome(answer), false, answer);
  // Ni un razonamiento sin cerrar, se escriba como se escriba la etiqueta.
  for (const answer of ['<think>The left is blue and the right is yellow', '<THINK>blue yellow', '<Think> blue, yellow']) assert.equal(await outcome(answer), false, answer);
  // Se pidieron dos palabras: una respuesta de más de 300 caracteres no se da por buena aunque solo use esas palabras.
  const padded = (gap) => 'the '.repeat(72) + ' '.repeat(gap) + 'blue yellow';
  assert.deepEqual([padded(1).length, padded(2).length, local.PROBE_LOOK], [300, 301, 300]);
  assert.equal(await outcome(padded(1)), true);
  assert.equal(await outcome(padded(2)), false);
  // El razonamiento cerrado del principio no cuenta para ese límite; uno sin cerrar no es una respuesta.
  assert.equal(await outcome('<think>' + 'x'.repeat(900) + '</think> blue yellow'), true);
});

test('la prueba de visión no da por buena una respuesta que solo nombra los colores de pasada', async () => {
  const outcome = async (answer) => {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose(answer) });
    try { await local.createLocal({ request: s.request }).sessionStatus('local', { model: 'm' }); return true; } catch (error) { assert.match(error.message, /imagen de prueba/); return false; }
  };
  const bad = [
    'blueish yellowish', 'bluetooth, yellowstone',                              // las palabras enteras, no trozos de otras
    'I cannot see any image. Common colours are red, green, blue and yellow.',  // dice que no ve, y además nombra otros colores
    'Red, green, blue and yellow.',                                             // una lista de colores no describe dos mitades
    "I can't see the picture, but blue and yellow are common.", 'I am unable to view images; blue, then yellow?',
    'No puedo ver imágenes. Azul y amarillo son colores primarios.', 'No veo la imagen: ¿azul y amarillo?',
    '<think>The left is blue and the right is yellow',                          // un razonamiento sin cerrar no es una respuesta
    'x'.repeat(400) + ' blue yellow'                                            // se pidieron dos palabras: no se busca más allá del principio
  ];
  for (const answer of bad) assert.equal(await outcome(answer), false, answer);
});

test('una respuesta enorme a la imagen de prueba se rechaza enseguida, sin dejar colgado el programa', { timeout: 5000 }, async () => {
  // Cabe en el tope de 1 MiB. Con una expresión que retrocede, comprobarla tardaba decenas de segundos y nada más podía correr.
  const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose('blue '.repeat(120000)) });
  const clock = setInterval(() => {}, 20); // mantiene vivo el proceso mientras dura la comprobación
  const from = Date.now();
  try {
    await fails(local.createLocal({ request: s.request }).sessionStatus('local', { model: 'm' }), /imagen de prueba/);
  } finally {
    clearInterval(clock); // también si falla: si no, el archivo de pruebas no terminaría nunca
  }
  assert.ok(Date.now() - from < 1000, 'tardó ' + (Date.now() - from) + ' ms');
});

test('un modelo que falla la prueba de visión no queda comprobado: se le vuelve a preguntar', async () => {
  let answer = 'I cannot see images.';
  const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': () => chose(answer) });
  const client = local.createLocal({ request: s.request });
  await fails(client.sessionStatus('studio', { model: 'm' }), /«m» no describió bien la imagen de prueba/);
  answer = 'blue yellow';
  await client.sessionStatus('studio', { model: 'm' });
  assert.equal(s.paths().filter((p) => p === 'POST /v1/chat/completions').length, 2);
});

test('lo comprobado en un programa no vale para otro programa con un modelo del mismo nombre', async () => {
  const calls = [];
  const request = async (url, init = {}) => {
    const at = new URL(url);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ port: at.port, path: at.pathname, capture: Boolean(body && body.max_tokens === 1400) });
    if (at.pathname === '/v1/models') return json({ data: [{ id: 'm' }] });
    // LM Studio (1234) sirve un modelo que ve; el del 8080 sirve otro, con el mismo nombre, que no ve.
    if (at.pathname === '/v1/chat/completions') return json(chose(body.max_tokens === 1400 ? REPLY : (at.port === '1234' ? 'blue yellow' : 'No veo ninguna imagen.')));
    throw new TypeError('fetch failed');
  };
  const client = local.createLocal({ request: request });
  await client.sessionStatus('studio', { model: 'm' });
  await fails(client.sessionStatus('local', { model: 'm' }), /no describió bien la imagen de prueba/);
  await fails(client.ask({ provider: 'local', model: 'm', prompt: 'Mira la pantalla', frame: 'RlJBTUU=', skipCheck: true }), /no describió bien la imagen de prueba/);
  assert.deepEqual(calls.filter((call) => call.port === '8080' && call.capture), []);
});

test('con un Ollama que no informa de la visión, la prueba va por su propia ruta', async () => {
  const s = server(ollama({ 'POST /api/show': { details: {} }, 'POST /api/chat': said('blue yellow') }));
  await local.createLocal({ request: s.request }).sessionStatus('ollama', { model: QWEN });
  const probe = s.calls[2].body;
  assert.deepEqual(probe.messages[0].images, [local.TEST_PICTURE]);
  assert.equal(probe.format, undefined); // la prueba se contesta con dos palabras, no con JSON
});

test('a Ollama le envía una sola consulta con la instrucción, la captura y la respuesta en JSON', async () => {
  const s = server(ollama());
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  assert.equal(await ask(client), REPLY);
  assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat']);
  const sent = s.calls[3];
  assert.equal(sent.url, 'http://127.0.0.1:11434/api/chat');
  assert.deepEqual(sent.body, {
    model: QWEN, stream: false, format: 'json', keep_alive: '2m',
    messages: [{ role: 'user', content: 'Mira la pantalla', images: ['RlJBTUU='] }],
    options: { num_predict: 1400, temperature: 0.1, num_ctx: 8192 }
  });
});

test('a un servidor compatible le envía la captura como imagen JPEG dentro del mensaje', async () => {
  const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': (body) => chose(body.max_tokens === 1400 ? REPLY : 'blue yellow') });
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('local', { model: 'm' });
  assert.equal(await ask(client, { provider: 'local', model: 'm' }), REPLY);
  const sent = s.calls[s.calls.length - 1];
  assert.equal(sent.url, 'http://127.0.0.1:8080/v1/chat/completions');
  assert.deepEqual(sent.body, {
    model: 'm', stream: false, max_tokens: 1400, temperature: 0.1,
    messages: [{ role: 'user', content: [{ type: 'text', text: 'Mira la pantalla' }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,RlJBTUU=' } }] }]
  });
});

test('no envía una captura a un modelo que no pasó la comprobación, aunque le digan que la salte', async () => {
  const s = server(ollama({ 'POST /api/show': { capabilities: ['completion'] } }));
  const client = local.createLocal({ request: s.request });
  await fails(ask(client), /no acepta imágenes/);
  assert.ok(!s.paths().includes('POST /api/chat'));
  // Y con uno que sí la pasa, la hace él mismo antes de consultar.
  const ok = server(ollama());
  assert.equal(await ask(local.createLocal({ request: ok.request })), REPLY);
  assert.deepEqual(ok.paths(), ['GET /api/tags', 'POST /api/show', 'POST /api/chat']);
});

test('si el servidor no está abierto lo dice, con su puerto, y no prueba con otro', async () => {
  const s = server({});
  const client = local.createLocal({ request: s.request });
  await fails(client.sessionStatus('ollama', { model: QWEN }), /Ollama no respondió.*11434.*No consulté a ningún otro proveedor/s);
  await fails(client.sessionStatus('studio', { model: 'm' }), /LM Studio no respondió.*1234/s);
  assert.deepEqual(s.calls.map((call) => call.host), ['127.0.0.1:11434', '127.0.0.1:1234']);
});

test('una respuesta que no sea un 200 legible termina la consulta sin reintentar', async () => {
  const cases = [
    [json({ error: 'model not loaded' }, 500), /Ollama rechazó la consulta \(código 500\).*No reintenté/s],
    [json({ error: 'no' }, 404), /código 404/],
    [new Response(null, { status: 302, headers: { location: 'https://example.com/v1/chat' } }), /otra dirección.*no la seguí/s],
    [new Response('<html>', { status: 200 }), /No pude leer/],
    [new Response('x'.repeat(1024 * 1024 + 1), { status: 200 }), /La respuesta de Ollama pasa de 1 MiB y no la leí\. No reintenté\./],
    // Bien formada y con una respuesta válida dentro: lo que la detiene es el tamaño, no que no se pueda leer.
    [new Response(JSON.stringify(Object.assign(said(REPLY), { relleno: 'x'.repeat(1024 * 1024) })), { status: 200 }), /pasa de 1 MiB y no la leí/],
    [json({ message: { content: 7 } }), /no devolvió una respuesta válida/],
    [json({ message: {} }), /no devolvió una respuesta válida/],
    [json([]), /no devolvió una respuesta válida/],
    [json(said('   ')), /no devolvió una respuesta válida/],
    [json(said('{"say":"a medias', { done_reason: 'length' })), /sin espacio antes de terminar/]
  ];
  for (const [response, pattern] of cases) {
    const s = server(ollama({ 'POST /api/chat': () => response.clone() }));
    const client = local.createLocal({ request: s.request });
    await client.sessionStatus('ollama', { model: QWEN });
    await fails(ask(client), pattern);
    assert.equal(s.paths().filter((p) => p === 'POST /api/chat').length, 1, String(pattern));
  }
  const cut = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': (body) => (body.max_tokens === 1400 ? chose('{"say":"a med', 'length') : chose('blue yellow')) });
  await fails(ask(local.createLocal({ request: cut.request }), { provider: 'studio', model: 'm' }), /sin espacio antes de terminar/);
  const odd = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': (body) => (body.max_tokens === 1400 ? { choices: [] } : chose('blue yellow')) });
  await fails(ask(local.createLocal({ request: odd.request }), { provider: 'studio', model: 'm' }), /no devolvió una respuesta válida/);
});

test('una respuesta de 1 MiB justo se lee entera, y con un byte más ya no', async () => {
  const sized = (bytes) => {
    const empty = JSON.stringify(said(REPLY, { relleno: '' })).length;
    const body = JSON.stringify(said(REPLY, { relleno: 'x'.repeat(bytes - empty) }));
    assert.equal(Buffer.byteLength(body), bytes);
    return new Response(body, { status: 200 });
  };
  const fits = server(ollama({ 'POST /api/chat': () => sized(1024 * 1024) }));
  assert.equal(await ask(local.createLocal({ request: fits.request })), REPLY);
  const over = server(ollama({ 'POST /api/chat': () => sized(1024 * 1024 + 1) }));
  await fails(ask(local.createLocal({ request: over.request })), /pasa de 1 MiB y no la leí/);
});

test('una redirección que llega sin código, como la entrega un cliente que no la sigue, tampoco se sigue', async () => {
  // Con `redirect: 'manual'` hay clientes HTTP que devuelven una respuesta opaca, de tipo «opaqueredirect» y código 0.
  const s = server(ollama());
  const request = (url, init) => (String(url).endsWith('/api/chat') ? Promise.resolve({ type: 'opaqueredirect', status: 0, ok: false, body: null }) : s.request(url, init));
  await fails(ask(local.createLocal({ request: request })), /^Ollama quiso enviar la consulta a otra dirección y no la seguí/);
});

test('una lista de modelos que no se puede leer también detiene, sin enviar nada más', async () => {
  const long = new Response(JSON.stringify(Object.assign(tags(installed(QWEN)), { relleno: 'x'.repeat(1024 * 1024) })), { status: 200 });
  for (const [response, pattern] of [[json({ models: 'muchos' }), /lista de modelos/], [json({}), /lista de modelos/], [new Response('no', { status: 200 }), /No pude leer/],
    [long, /La respuesta de Ollama pasa de 1 MiB y no la leí/],
    [json({}, 503), /código 503/], [new Response(null, { status: 307, headers: { location: 'http://otro:11434/api/tags' } }), /otra dirección/]]) {
    const s = server({ 'GET /api/tags': () => response.clone() });
    await fails(local.createLocal({ request: s.request }).sessionStatus('ollama', { model: QWEN }), pattern);
    assert.deepEqual(s.paths(), ['GET /api/tags']);
  }
});

test('si la persona detiene durante la consulta, no devuelve nada y no lo cuenta como fallo', { timeout: 5000 }, async () => {
  const s = server(ollama({ 'POST /api/chat': hangs }));
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  const stop = new AbortController();
  const from = Date.now();
  const pending = ask(client, { signal: stop.signal }); // con un plazo de 120 segundos
  setImmediate(() => stop.abort());
  assert.equal(await pending, null);
  assert.ok(Date.now() - from < 1000, 'Detener tardó ' + (Date.now() - from) + ' ms en cortar la consulta'); // no espera al plazo
  // Ya detenida: ni siquiera sale la consulta.
  assert.equal(await ask(client, { signal: stop.signal }), null);
  assert.equal(s.paths().filter((p) => p === 'POST /api/chat').length, 1);
  // Y detenida durante la comprobación, tampoco es un fallo.
  const slow = server({ 'GET /api/tags': hangs });
  const early = new AbortController();
  const check = local.createLocal({ request: slow.request }).sessionStatus('ollama', { model: QWEN, signal: early.signal });
  setImmediate(() => early.abort());
  assert.equal(await check, null);
});

test('si el modelo tarda más que el plazo, lo dice con los segundos y no reintenta', async () => {
  const s = server(ollama({ 'POST /api/chat': hangs }));
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  await fails(ask(client, { timeoutMs: 30 }), /Ollama no contestó en 0,03 segundos.*No reintenté/s);
  assert.equal(s.paths().filter((p) => p === 'POST /api/chat').length, 1);
  const list = server({ 'GET /api/tags': hangs });
  await fails(local.createLocal({ request: list.request, listTimeoutMs: 20 }).sessionStatus('ollama', { model: QWEN }), /Ollama no contestó en 0,02 segundos/);
  const probe = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': hangs });
  await fails(local.createLocal({ request: probe.request, probeTimeoutMs: 20 }).sessionStatus('studio', { model: 'm' }), /LM Studio no contestó en 0,02 segundos/);
});

test('el plazo también corta cuando la consulta lleva la señal de Detener, que es como la envía el bucle', { timeout: 5000 }, async () => {
  const stop = new AbortController(); // la que siempre pasa el bucle; aquí nadie la dispara
  const s = server(ollama({ 'POST /api/chat': hangs }));
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN, signal: stop.signal });
  await fails(ask(client, { timeoutMs: 30, signal: stop.signal }), /Ollama no contestó en 0,03 segundos.*No reintenté/s);
  const list = server({ 'GET /api/tags': hangs });
  await fails(local.createLocal({ request: list.request, listTimeoutMs: 20 }).sessionStatus('ollama', { model: QWEN, signal: stop.signal }), /Ollama no contestó en 0,02 segundos/);
});

test('quita el razonamiento que un modelo escribe antes de contestar, y nada más', () => {
  assert.equal(local.clean('<think>La persona pide…</think>\n' + REPLY), REPLY);
  assert.equal(local.clean('  <think>\nvarias\nlíneas\n</think>  ' + REPLY + '\n'), REPLY);
  // Una orden escrita dentro del razonamiento se va con él: no es la respuesta.
  assert.equal(local.clean('<think>{"say":"x","actions":[{"t":"click","x":1,"y":1}],"done":true}</think>' + REPLY), REPLY);
  // Solo un bloque, al principio y cerrado. Lo demás se deja como vino, para que el formato lo juzgue el bucle.
  assert.equal(local.clean('<think>sin cerrar ' + REPLY), '<think>sin cerrar ' + REPLY);
  assert.equal(local.clean('Claro: <think>a</think>' + REPLY), 'Claro: <think>a</think>' + REPLY);
  assert.equal(local.clean('<think>a</think><think>b</think>' + REPLY), '<think>b</think>' + REPLY);
  assert.equal(local.clean(REPLY), REPLY);
  for (const odd of [null, undefined, 7, {}]) assert.equal(local.clean(odd), '');
});

test('la respuesta llega al bucle sin el razonamiento previo', async () => {
  const s = server(ollama({ 'POST /api/chat': said('<think>veo un botón</think>\n' + REPLY) }));
  assert.equal(await ask(local.createLocal({ request: s.request })), REPLY);
});

test('sabe en qué escala señala cada familia de modelos que tiene registrada', () => {
  for (const name of ['qwen3-vl:4b-instruct', 'qwen/qwen3-vl-8b', 'Qwen3-VL-2B-Instruct-GGUF', 'qwen3.5:4b', 'hf.co/Hcompany/Holo3-7B:latest', 'holo-3.1']) {
    assert.deepEqual(local.family(name).space, 'grid', name);
    assert.equal(local.family(name).known, true, name);
  }
  for (const name of ['qwen2.5vl:7b', 'qwen2.5-vl-7b-instruct', 'ui-tars-1.5-7b', 'bytedance/UI-TARS-7B-DPO', 'uitars:latest']) {
    assert.equal(local.family(name).space, 'pixels', name);
    assert.equal(local.family(name).known, true, name);
  }
  // Las demás no están registradas: se les pide la escala de AirPilot y se dice que no está medida.
  for (const name of ['llava:13b', 'gemma3:12b', 'minicpm-v:8b', 'qwen3:8b', 'qwen2.5:7b', '', null]) {
    assert.deepEqual(local.family(name), { name: '', space: 'grid', known: false }, String(name));
  }
});

test('una respuesta en la escala de 0 a 1000 pasa tal cual', () => {
  const actions = [
    { t: 'annotate', shape: 'box', x: 0, y: 1000, x2: 500, y2: 640, text: 'Aquí' },
    { t: 'panel', id: 'notas', title: 'Notas', text: 'a', x: 20, y: 30, w: 300 },
    { t: 'click', x: '250', y: 250 }, { t: 'wait', ms: 200 }, { t: 'annotations_clear' }, { t: 'panel', id: 'otro', text: 'sin posición' }
  ];
  const before = JSON.stringify(actions);
  const fit = local.fit(actions, QWEN);
  assert.deepEqual(fit, { actions: actions, dropped: 0, unplaced: 0, reason: '' });
  assert.equal(JSON.stringify(actions), before);
  assert.deepEqual(local.fit([], QWEN), { actions: [], dropped: 0, unplaced: 0, reason: '' });
  assert.deepEqual(local.fit('nada', QWEN), { actions: [], dropped: 0, unplaced: 0, reason: '' });
});

test('si una sola posición se sale de la escala, ninguna marca de esa respuesta se dibuja', () => {
  const mark = (x, y) => ({ t: 'annotate', shape: 'circle', x: x, y: y });
  const panel = { t: 'panel', id: 'p', title: 'T', text: 'texto', x: 40, y: 60, w: 200 };
  const actions = [mark(640, 360), mark(1180, 700), panel, { t: 'wait', ms: 100 }, { t: 'click', x: 10, y: 10 }];
  const before = JSON.stringify(actions);
  const fit = local.fit(actions, 'llava:13b');
  // 1180 no cabe en 0..1000: el modelo escribió píxeles, así que 640 tampoco significa lo que parece.
  // Un clic no se dibuja: sigue su camino hasta las reglas de Live, que en Solo guía lo descartan.
  assert.deepEqual(fit.actions, [{ t: 'panel', id: 'p', title: 'T', text: 'texto', w: 200 }, { t: 'wait', ms: 100 }, { t: 'click', x: 10, y: 10 }]);
  assert.deepEqual([fit.dropped, fit.unplaced, fit.reason], [2, 1, 'scale']);
  // La coordenada de un clic también delata la escala en la que escribió el modelo.
  assert.deepEqual(local.fit([mark(640, 360), { t: 'click', x: 1280, y: 40 }], 'llava:13b').actions, [{ t: 'click', x: 1280, y: 40 }]);
  // Sin nada que dibujar no hay nada que quitar, venga en la escala que venga.
  assert.equal(local.fit([{ t: 'click', x: 1280, y: 40 }, { t: 'wait', ms: 5 }], 'llava:13b').reason, '');
  assert.equal(JSON.stringify(actions), before); // no toca lo que recibió
  assert.equal(local.fit([mark(-5, 10)], QWEN).reason, 'scale');
  assert.equal(local.fit([mark(10, 1000.5)], QWEN).reason, 'scale');
  assert.equal(local.fit([{ t: 'panel', id: 'p', text: 'x', x: 10, y: 1300 }], QWEN).reason, 'scale');
  // El ancho de un panel es un tamaño, no una posición: no dice nada de la escala, y lo acotan las reglas de los paneles.
  assert.equal(local.fit([{ t: 'panel', id: 'p', text: 'x', x: 10, y: 10, w: 1300 }], QWEN).reason, '');
  assert.equal(local.fit([mark('mucho', 10)], QWEN).reason, 'scale');
  assert.equal(local.fit([mark(null, 10)], QWEN).reason, 'scale');
});

test('unas posiciones escritas como fracciones de 0 a 1 tampoco se dibujan en la esquina', () => {
  const fit = local.fit([{ t: 'annotate', shape: 'arrow', x: 0.42, y: 0.63, x2: 0.5, y2: 0.7 }, { t: 'annotate', shape: 'text', x: 0.1, y: 0.9, text: 'a' }], QWEN);
  assert.deepEqual([fit.actions, fit.dropped, fit.reason], [[], 2, 'scale']);
  // Solo cuenta lo que la respuesta trae escrito: una posición heredada no es una posición (un JSON no hereda nada).
  assert.equal(local.fit([Object.assign(Object.create({ x: 5000, y: 5000 }), { t: 'annotate', shape: 'circle' })], QWEN).reason, 'missing');
  // Una caja en fracciones que toca los bordes trae un 0 o un 1 entre sus decimales: sigue siendo fracciones.
  assert.equal(local.fit([{ t: 'annotate', shape: 'box', x: 0, y: 0.5, x2: 1, y2: 0.75 }], QWEN).reason, 'scale');
  // Enteros pequeños sí son puntos válidos de la escala: la esquina de arriba a la izquierda.
  assert.equal(local.fit([{ t: 'annotate', shape: 'box', x: 0, y: 0, x2: 1, y2: 1 }], QWEN).reason, '');
  assert.equal(local.fit([{ t: 'annotate', shape: 'box', x: 0.5, y: 0.5, x2: 900, y2: 900 }], QWEN).reason, '');
});

test('de una familia que señala en píxeles no se dibuja ninguna marca, y sus paneles quedan sin posición', () => {
  const actions = [{ t: 'annotate', shape: 'box', x: 100, y: 100, x2: 300, y2: 200 }, { t: 'panel', id: 'p', text: 'resumen', x: 100, y: 100, w: 400 },
    { t: 'panel', id: 'q', text: 'otro' }, { t: 'panel_remove', id: 'z' }, { t: 'click', x: 5, y: 5 }];
  const fit = local.fit(actions, 'ui-tars-1.5-7b');
  assert.deepEqual(fit.actions, [{ t: 'panel', id: 'p', text: 'resumen', w: 400 }, { t: 'panel', id: 'q', text: 'otro' }, { t: 'panel_remove', id: 'z' }, { t: 'click', x: 5, y: 5 }]);
  assert.deepEqual([fit.dropped, fit.unplaced, fit.reason], [1, 1, 'pixels']);
  assert.equal(local.fit([{ t: 'panel', id: 'q', text: 'otro' }], 'ui-tars-1.5-7b').reason, '');
  // Lo normal en estas familias es que escriban píxeles de verdad, fuera de 0..1000: el motivo sigue siendo la familia.
  assert.deepEqual(local.fit([{ t: 'annotate', shape: 'circle', x: 1180, y: 700 }], 'ui-tars-1.5-7b'), { actions: [], dropped: 1, unplaced: 0, reason: 'pixels' });
  // Ninguna es ninguna: tampoco la que trae su posición con otros nombres, o no trae posición.
  for (const loose of [{ t: 'annotate', shape: 'circle', text: 'Exportar', point: [812, 44] }, { t: 'annotate', shape: 'box', bbox_2d: [10, 20, 300, 400] }, { t: 'annotate', shape: 'text', text: 'Aquí' }]) {
    for (const model of ['ui-tars-1.5-7b', 'qwen2.5-vl:7b']) {
      assert.deepEqual(local.fit([loose, { t: 'wait', ms: 5 }], model), { actions: [{ t: 'wait', ms: 5 }], dropped: 1, unplaced: 0, reason: 'pixels' }, model);
    }
  }
});

test('una marca que no trae «x» e «y» no tiene dónde ir: no se dibuja en la esquina', () => {
  const placed = { t: 'annotate', shape: 'circle', x: 500, y: 500 };
  const loose = [{ t: 'annotate', shape: 'text', text: 'Exportar' }, { t: 'annotate', shape: 'box', x1: 100, y1: 200, x2: 300, y2: 400 },
    { t: 'annotate', shape: 'circle', x: 300 }, { t: 'annotate', shape: 'circle', y: 300 }, { t: 'annotate', shape: 'circle', point: [812, 44] }];
  const panel = { t: 'panel', id: 'p', text: 'resumen', x: 100, y: 100, w: 400 };
  const actions = [loose[0], placed, loose[1], panel, loose[2], loose[3], loose[4]];
  const before = JSON.stringify(actions);
  const fit = local.fit(actions, QWEN);
  // Solo se quitan esas: lo demás de la respuesta estaba en la escala y se queda como vino, paneles incluidos.
  assert.deepEqual(fit, { actions: [placed, panel], dropped: 5, unplaced: 0, reason: 'missing' });
  assert.equal(JSON.stringify(actions), before);
  assert.equal(local.fit([loose[0]], 'llava:13b').reason, 'missing');
});

test('el ancho de un panel no esconde unas posiciones escritas como fracciones', () => {
  const mark = { t: 'annotate', shape: 'circle', x: 0.4, y: 0.5 };
  const fit = local.fit([mark, { t: 'panel', id: 'a', text: 'Uno', x: 0.1, y: 0.1, w: 280 }], 'llava:13b');
  assert.deepEqual(fit, { actions: [{ t: 'panel', id: 'a', text: 'Uno', w: 280 }], dropped: 1, unplaced: 1, reason: 'scale' });
  // Un panel que solo trae su ancho no tenía posición que perder: se queda como vino, y no cuenta como recolocado.
  const wide = { t: 'panel', id: 'a', text: 'Uno', w: 280 };
  assert.deepEqual(local.fit([mark, wide], QWEN), { actions: [wide], dropped: 1, unplaced: 0, reason: 'scale' });
  assert.equal(local.fit([mark, wide], QWEN).actions[0], wide);
  assert.equal(local.fit([wide], QWEN).reason, '');
  // Tampoco con una familia de píxeles: el ancho no es una posición.
  assert.deepEqual(local.fit([wide], 'ui-tars-1.5-7b'), { actions: [wide], dropped: 0, unplaced: 0, reason: '' });
  assert.deepEqual(local.fit([{ t: 'annotate', shape: 'box', x: 5, y: 5 }, wide], 'ui-tars-1.5-7b'), { actions: [wide], dropped: 1, unplaced: 0, reason: 'pixels' });
});

test('una marca es lo que las reglas de Live van a dibujar como marca, se escriba como se escriba su tipo', () => {
  // Las reglas de Live leen el tipo como texto: «["annotate"]» también acaba dibujado, así que también pasa por aquí.
  const odd = (extra) => Object.assign({ t: ['annotate'], shape: 'circle' }, extra);
  assert.deepEqual(local.fit([odd({ x: 812, y: 44 })], 'ui-tars-1.5-7b'), { actions: [], dropped: 1, unplaced: 0, reason: 'pixels' });
  assert.deepEqual(local.fit([odd({ x: 1180, y: 700 })], 'llava:13b'), { actions: [], dropped: 1, unplaced: 0, reason: 'scale' });
  assert.deepEqual(local.fit([odd({ x: 0.4, y: 0.5 })], QWEN), { actions: [], dropped: 1, unplaced: 0, reason: 'scale' });
  assert.deepEqual(local.fit([odd({ text: 'Aquí' })], QWEN), { actions: [], dropped: 1, unplaced: 0, reason: 'missing' });
  // Y coincide con lo que las reglas dan por marca.
  const policy = require('../lib/live_policy.js');
  const drawn = policy.normalize([odd({ x: 500, y: 500 })], { x: 0, y: 0, w: 1000, h: 1000 }, { mode: 'guide' }).items;
  assert.deepEqual(drawn.map((item) => item.t), ['annotate']);
  // Un panel, en cambio, solo vale con su tipo escrito tal cual: uno escrito de otra manera no llega a dibujarse.
  assert.deepEqual(policy.normalize([{ t: ['panel'], id: 'p', text: 'x', x: 1280, y: 40 }], { x: 0, y: 0, w: 1000, h: 1000 }, { mode: 'guide' }).items, []);
});

test('un panel al que se le quita la posición no la recupera por otra puerta', () => {
  // JSON.parse deja «__proto__» como una clave más; copiarla sin cuidado convertiría su valor en el prototipo del panel.
  const actions = JSON.parse('[{"t":"panel","id":"a","text":"Uno","x":1280,"y":40,"__proto__":{"x":1280,"y":40,"w":900}}]');
  for (const model of ['llava:13b', 'ui-tars-1.5-7b']) {
    const fit = local.fit(actions, model);
    assert.equal(fit.unplaced, 1);
    const kept = fit.actions[0];
    assert.deepEqual([kept.t, kept.id, kept.text], ['panel', 'a', 'Uno']);
    assert.deepEqual([kept.x, kept.y, kept.w], [undefined, undefined, undefined], model);
    assert.equal(Object.getPrototypeOf(kept), Object.prototype);
  }
});

test('lo que no es una acción con forma de objeto se deja para que lo juzguen las reglas de Live', () => {
  const actions = [null, 'click', 7, { t: 'annotate', shape: 'box', x: 10, y: 10 }];
  assert.deepEqual(local.fit(actions, QWEN).actions, actions);
});

// --- Con el `fetch` de Node. Hasta aquí `request` era un doble; estas pruebas hacen consultas HTTP de verdad contra
// un servidor que levanta la propia prueba en 127.0.0.1, en un puerto libre que elige el sistema. El módulo solo
// conoce sus tres puertos fijos, así que el `request` de estas pruebas no contesta nada: cambia el puerto y deja
// que `fetch` haga la consulta. Lo que demuestran vale para el `fetch` de Node; el de Electron queda sin comprobar. ---
async function loopback(t, handler) {
  const hits = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const hit = { route: req.method + ' ' + req.url, headers: req.headers, body: body };
      hits.push(hit);
      handler(hit, res);
    });
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => { srv.closeAllConnections(); srv.close(resolve); }));
  const port = srv.address().port;
  const request = (url, init) => fetch(String(url).replace(/^http:\/\/127\.0\.0\.1:\d+/, 'http://127.0.0.1:' + port), init);
  return { hits: hits, port: port, request: request, routes: () => hits.map((hit) => hit.route) };
}
const reply = (res, value, status = 200, headers = {}) => { res.writeHead(status, Object.assign({ 'content-type': 'application/json' }, headers)); res.end(JSON.stringify(value)); };
const fakeOllama = (chat) => (hit, res) => {
  if (hit.route === 'GET /api/tags') return reply(res, tags(installed(QWEN)));
  if (hit.route === 'POST /api/show') return reply(res, SEES);
  if (hit.route === 'POST /api/chat') return chat(hit, res);
  return reply(res, { error: 'no' }, 404);
};

test('con el fetch de Node: una instrucción completa llega al servidor de prueba sin ninguna cabecera de credenciales', { timeout: 10000 }, async (t) => {
  const s = await loopback(t, fakeOllama((hit, res) => reply(res, said(REPLY))));
  const client = local.createLocal({ request: s.request });
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), { session: 'local', plan: 'local', model: QWEN });
  assert.equal(await ask(client), REPLY);
  assert.deepEqual(s.routes(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat']);
  for (const hit of s.hits) {
    for (const name of ['authorization', 'cookie', 'proxy-authorization', 'x-api-key']) assert.ok(!(name in hit.headers), hit.route + ' ' + name);
  }
  const sent = JSON.parse(s.hits[3].body);
  assert.deepEqual([sent.model, sent.stream, sent.format, sent.messages[0].images], [QWEN, false, 'json', ['RlJBTUU=']]);
  assert.equal(s.hits[3].headers['content-type'], 'application/json');
});

test('con el fetch de Node: una redirección no se sigue, ni al pedir la lista ni al consultar', { timeout: 10000 }, async (t) => {
  let s;
  s = await loopback(t, fakeOllama((hit, res) => { res.writeHead(307, { location: 'http://127.0.0.1:' + s.port + '/otra' }); res.end(); }));
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  await fails(ask(client), /Ollama quiso enviar la consulta a otra dirección y no la seguí/);
  let list;
  list = await loopback(t, (hit, res) => { res.writeHead(302, { location: 'http://127.0.0.1:' + list.port + '/otra' }); res.end(); });
  await fails(local.createLocal({ request: list.request }).sessionStatus('ollama', { model: QWEN }), /otra dirección/);
  // Si alguna se hubiera seguido, el servidor habría recibido una consulta a «/otra».
  assert.deepEqual(s.routes(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat']);
  assert.deepEqual(list.routes(), ['GET /api/tags']);
});

test('con el fetch de Node: el plazo corta una consulta que no contesta, y Detener también', { timeout: 10000 }, async (t) => {
  const s = await loopback(t, fakeOllama(() => { /* acepta la consulta y no contesta nunca */ }));
  const client = local.createLocal({ request: s.request });
  const stop = new AbortController();
  await client.sessionStatus('ollama', { model: QWEN, signal: stop.signal });
  await fails(ask(client, { timeoutMs: 80, signal: stop.signal }), /Ollama no contestó en 0,08 segundos.*No reintenté/s);
  setTimeout(() => stop.abort(), 50);
  assert.equal(await ask(client, { timeoutMs: 5000, signal: stop.signal }), null);
  assert.equal(s.routes().filter((route) => route === 'POST /api/chat').length, 2); // una por intento de la prueba: ninguna se repitió sola
});

test('con el fetch de Node: una respuesta que pasa de 1 MiB se deja de leer', { timeout: 10000 }, async (t) => {
  let closed;
  const gone = new Promise((resolve) => { closed = resolve; });
  const s = await loopback(t, fakeOllama((hit, res) => {
    // Un cuerpo que no acabaría nunca: solo deja de enviarse cuando el cliente corta la conexión.
    res.writeHead(200, { 'content-type': 'application/json' });
    const chunk = '"' + 'x'.repeat(64 * 1024 - 2) + '"';
    const more = setInterval(() => res.write(chunk), 1);
    res.on('close', () => { clearInterval(more); closed(); });
  }));
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  await fails(ask(client), /La respuesta de Ollama pasa de 1 MiB y no la leí\. No reintenté\./);
  await gone; // el cliente soltó la conexión: no se quedó leyendo
});

test('con el fetch de Node: una respuesta rechazada o redirigida cuyo cuerpo sigue llegando se corta, y su conexión se cierra', { timeout: 15000 }, async (t) => {
  for (const status of [500, 404, 307]) {
    let closed;
    const gone = new Promise((resolve) => { closed = resolve; });
    // El servidor contesta con ese código y un cuerpo que no termina: si nadie corta, la conexión sigue viva.
    const net = await loopback(t, fakeOllama((hit, res) => {
      res.writeHead(status, Object.assign({ 'content-type': 'application/json' }, status === 307 ? { location: 'http://127.0.0.1:9/otro' } : {}));
      const drip = setInterval(() => res.write('x'.repeat(1024)), 20);
      res.on('close', () => { clearInterval(drip); closed(true); });
    }));
    const client = local.createLocal({ request: net.request });
    await fails(ask(client), status === 307 ? /otra dirección y no la seguí/ : new RegExp('código ' + status));
    const late = new Promise((resolve) => setTimeout(() => resolve(false), 1500));
    assert.equal(await Promise.race([gone, late]), true, 'la conexión del ' + status + ' seguía abierta 1,5 s después');
  }
});

// --- Lo que encontró la revisión externa del 28 de diciembre de 2026. ---

// Ollama da en su lista la huella (`digest`) de cada modelo. Lo comprobado de un modelo vale para esa huella, no para
// el nombre, y con Ollama la lista se lee otra vez antes de cada captura.
const PRINT = (letter) => letter.repeat(64);
const VERIFIED = { session: 'local', plan: 'local', model: QWEN };
const FROM_CLOUD = /^«qwen3-vl:4b-instruct» es un modelo que Ollama sirve desde la nube, no en este equipo\. Aquí no se usa: la captura de tu pantalla saldría de tu equipo\.$/;
const entry = (digest, extra) => Object.assign({ name: QWEN, size: 3 * GB }, digest === undefined ? {} : { digest: digest }, extra);
/** Un Ollama de mentira cuya lista y cuya ficha puede cambiar la prueba, bajo el mismo nombre, entre dos consultas. */
function changing(rows, card) {
  const now = { rows: [].concat(rows), card: card };
  const s = server({ 'GET /api/tags': () => tags(...now.rows), 'POST /api/show': () => now.card, 'POST /api/chat': () => said(REPLY) });
  s.mark = 0;
  s.becomes = (nextRows, nextCard) => { now.rows = [].concat(nextRows); now.card = nextCard; s.mark = s.calls.length; };
  s.since = () => s.paths().slice(s.mark);
  s.captures = () => s.calls.filter((call) => call.path === '/api/chat').length;
  return s;
}

test('lo comprobado de un modelo de Ollama vale para su huella: si bajo el mismo nombre hay otro, su ficha se vuelve a leer', async () => {
  const s = changing(entry(PRINT('a')), SEES);
  const client = local.createLocal({ request: s.request });
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
  // La misma huella: la ficha no se repite.
  s.becomes(entry(PRINT('a')), SEES);
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
  assert.deepEqual(s.since(), ['GET /api/tags']);
  // Otra huella con el mismo nombre y el mismo tamaño, y la ficha dice que se sirve desde fuera.
  for (const card of [{ capabilities: ['completion', 'vision'], remote_model: 'otro:120b' }, { capabilities: ['completion', 'vision'], remote_host: 'https://ollama.com', remote_model: 'otro:120b' }]) {
    s.becomes(entry(PRINT('b')), card);
    await fails(client.sessionStatus('ollama', { model: QWEN }), FROM_CLOUD);
    assert.deepEqual(s.since(), ['GET /api/tags', 'POST /api/show']);
  }
  // Otra huella, y la ficha dice que no ve.
  s.becomes(entry(PRINT('c')), { capabilities: ['completion', 'tools'] });
  await fails(client.sessionStatus('ollama', { model: QWEN }), /no acepta imágenes, según Ollama/);
  assert.deepEqual(s.since(), ['GET /api/tags', 'POST /api/show']);
  // Un modelo que cambió y sí vale se comprueba una vez y se recuerda con su huella nueva.
  s.becomes(entry(PRINT('d')), SEES);
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
  assert.deepEqual(s.since(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags']);
  // Si vuelve el primero, lo que se comprobó de él ya no vale: se recuerda una sola huella por nombre.
  s.becomes(entry(PRINT('a')), SEES);
  assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
  assert.deepEqual(s.since(), ['GET /api/tags', 'POST /api/show']);
  assert.equal(s.captures(), 0);
});

test('una entrada de la lista de Ollama que nombra un modelo remoto es de la nube, traiga o no la dirección', async () => {
  for (const size of [3 * GB, 384]) {
    const s = changing(entry(PRINT('a'), { size: size, remote_model: 'otro:120b' }), SEES);
    const client = local.createLocal({ request: s.request });
    assert.deepEqual(await client.models('ollama'), [], String(size));
    await fails(client.sessionStatus('ollama', { model: QWEN }), FROM_CLOUD);
    await fails(ask(client), FROM_CLOUD);
    assert.deepEqual([...new Set(s.paths())], ['GET /api/tags'], String(size)); // ni la ficha ni una captura
  }
});

test('si Ollama no da la huella de un modelo, lo comprobado no se recuerda: su ficha se lee en cada comprobación', async () => {
  for (const digest of [undefined, null, 7, '', ['a'], { a: 1 }]) {
    const s = changing(entry(digest), SEES);
    const client = local.createLocal({ request: s.request });
    assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
    assert.deepEqual(await client.sessionStatus('ollama', { model: QWEN }), VERIFIED);
    assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/show'], JSON.stringify(digest));
    s.becomes(entry(digest), { capabilities: ['completion', 'vision'], remote_model: 'otro:120b' });
    await fails(client.sessionStatus('ollama', { model: QWEN }), FROM_CLOUD);
    await fails(ask(client), FROM_CLOUD);
    assert.equal(s.captures(), 0, JSON.stringify(digest));
  }
  // Una huella que desaparece cuenta como un cambio.
  const gone = changing(entry(PRINT('a')), SEES);
  const client = local.createLocal({ request: gone.request });
  await client.sessionStatus('ollama', { model: QWEN });
  gone.becomes(entry(undefined), { capabilities: ['completion', 'tools'] });
  await fails(client.sessionStatus('ollama', { model: QWEN }), /no acepta imágenes/);
  // Dos entradas con el mismo nombre y huellas distintas: no se sabe cuál sirve el programa, así que tampoco se recuerda.
  const twice = changing([entry(PRINT('a')), entry(PRINT('b'))], SEES);
  const other = local.createLocal({ request: twice.request });
  await other.sessionStatus('ollama', { model: QWEN });
  await other.sessionStatus('ollama', { model: QWEN });
  assert.deepEqual(twice.paths(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/show']);
  // Repetida con la misma huella es la misma: se recuerda.
  const same = changing([entry(PRINT('a')), entry(PRINT('a'))], SEES);
  const third = local.createLocal({ request: same.request });
  await third.sessionStatus('ollama', { model: QWEN });
  await third.sessionStatus('ollama', { model: QWEN });
  assert.deepEqual(same.paths(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags']);
});

test('con Ollama la lista se lee otra vez antes de cada captura: una consulta más si el modelo es el mismo, y ninguna captura si dejó de serlo', async () => {
  const s = changing(entry(PRINT('a')), SEES);
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  assert.equal(await ask(client), REPLY);
  assert.equal(await ask(client), REPLY);
  assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show', 'GET /api/tags', 'POST /api/chat', 'GET /api/tags', 'POST /api/chat']);
  // A mitad de una instrucción, el nombre pasa a ser una entrada de la nube.
  s.becomes({ name: QWEN, size: 384, digest: PRINT('b'), remote_host: 'https://ollama.com', remote_model: 'otro:120b' }, { remote_host: 'https://ollama.com', remote_model: 'otro:120b' });
  await fails(ask(client), FROM_CLOUD);
  assert.deepEqual(s.since(), ['GET /api/tags']);
  // O pasa a ser otro modelo de este equipo, que no ve.
  s.becomes(entry(PRINT('c')), { capabilities: ['completion'] });
  await fails(ask(client), /no acepta imágenes/);
  assert.deepEqual(s.since(), ['GET /api/tags', 'POST /api/show']);
  // O desaparece de la lista.
  s.becomes([], SEES);
  await fails(ask(client), /^Ollama no tiene el modelo «qwen3-vl:4b-instruct»\./);
  assert.deepEqual(s.since(), ['GET /api/tags']);
  assert.equal(s.captures(), 2); // las dos del principio
  // O la lista deja de contestar: la captura tampoco sale, y no se reintenta.
  let down = false;
  const closed = changing(entry(PRINT('a')), SEES);
  const other = local.createLocal({ request: (url, init) => (down && String(url).endsWith('/api/tags') ? (closed.calls.push({ method: 'GET', path: '/api/tags' }), Promise.reject(new TypeError('fetch failed'))) : closed.request(url, init)) });
  await other.sessionStatus('ollama', { model: QWEN });
  down = true;
  closed.mark = closed.calls.length;
  await fails(ask(other), /^Ollama no respondió en 127\.0\.0\.1:11434\./);
  assert.deepEqual(closed.since(), ['GET /api/tags']);
  assert.equal(closed.captures(), 0);
});

test('LM Studio y el servidor del puerto 8080 no dan huella: lo comprobado se recuerda por nombre y la lista no se repite con cada captura', async () => {
  for (const provider of ['studio', 'local']) {
    // Aunque la entrada trajera un campo con ese nombre, aquí no se lee.
    const s = server({ 'GET /v1/models': { data: [{ id: 'm', digest: PRINT('a') }] }, 'POST /v1/chat/completions': (body) => chose(body.max_tokens === 1400 ? REPLY : 'blue yellow') });
    const client = local.createLocal({ request: s.request });
    await client.sessionStatus(provider, { model: 'm' });
    await client.sessionStatus(provider, { model: 'm' });
    assert.equal(await ask(client, { provider: provider, model: 'm' }), REPLY);
    assert.equal(await ask(client, { provider: provider, model: 'm' }), REPLY);
    assert.deepEqual(s.paths(), ['GET /v1/models', 'POST /v1/chat/completions', 'GET /v1/models', 'POST /v1/chat/completions', 'POST /v1/chat/completions'], provider);
    assert.deepEqual(s.calls.filter((call) => call.body).map((call) => call.body.max_tokens), [600, 1400, 1400], provider); // una sola prueba
  }
});

test('una prueba de visión cortada por el tope de tokens no da el modelo por comprobado: no se le envía la captura y se le vuelve a preguntar', async () => {
  // Los tres programas. Con Ollama, uno que no da la ficha de capacidades; con los otros dos la prueba se hace siempre.
  const programs = [
    { provider: 'ollama', model: QWEN, chat: 'POST /api/chat', capture: (body) => body.format === 'json',
      routes: (probe) => ({ 'GET /api/tags': tags(entry(PRINT('a'))), 'POST /api/show': { details: {} }, 'POST /api/chat': (body) => (body.format === 'json' ? said(REPLY) : said('blue yellow', { done_reason: probe() })) }) },
    ...['studio', 'local'].map((provider) => ({ provider: provider, model: 'm', chat: 'POST /v1/chat/completions', capture: (body) => body.max_tokens === 1400,
      routes: (probe) => ({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': (body) => (body.max_tokens === 1400 ? chose(REPLY) : chose('blue yellow', probe())) }) }))
  ];
  for (const program of programs) {
    let reason = 'length';
    const s = server(program.routes(() => reason));
    const client = local.createLocal({ request: s.request });
    const why = /se quedó sin espacio antes de terminar de contestar a la imagen de prueba \(tope de 600 tokens\), así que no le envío capturas\. No reintenté\.$/;
    const query = { provider: program.provider, model: program.model };
    await fails(client.sessionStatus(program.provider, { model: program.model }), why);
    await fails(client.sessionStatus(program.provider, { model: program.model }), why);
    // Tampoco por el camino de la consulta: comprueba otra vez, falla otra vez y la captura no sale.
    await fails(ask(client, query), why);
    const chats = () => s.calls.filter((call) => call.method + ' ' + call.path === program.chat);
    assert.equal(chats().length, 3, program.provider); // tres pruebas, ninguna recordada
    assert.deepEqual(chats().filter((call) => program.capture(call.body)), [], program.provider); // ninguna captura
    assert.ok(!s.calls.some((call) => JSON.stringify(call.body || '').includes('RlJBTUU=')), program.provider);
    // La misma respuesta, entera, sí vale: lo que se rechaza es el corte, no las palabras.
    reason = 'stop';
    assert.equal((await client.sessionStatus(program.provider, { model: program.model })).model, program.model);
    assert.equal(await ask(client, query), REPLY);
    assert.equal(chats().filter((call) => program.capture(call.body)).length, 1, program.provider);
  }
});

test('si el modelo gastó el tope de la prueba antes de contestar, el motivo que se lee es el tope y no que le falte visión', async () => {
  // Lo que queda en la respuesta cuando el razonamiento se lleva los 600 tokens: nada, o un razonamiento sin cerrar.
  for (const content of ['', null, '<think>The left half looks blue and the right half looks yellow so']) {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose(content, 'length') });
    await assert.rejects(local.createLocal({ request: s.request }).sessionStatus('studio', { model: 'm' }), (error) => {
      assert.match(error.message, /^«m» se quedó sin espacio antes de terminar de contestar a la imagen de prueba \(tope de 600 tokens\)/);
      assert.doesNotMatch(error.message, /Elige un modelo con visión|no describió bien/);
      return true;
    });
    assert.equal(s.paths().filter((route) => route === 'POST /v1/chat/completions').length, 1); // sin reintento
  }
});

test('una respuesta que el programa marca sin terminar o con un error no vale, ni en la prueba de visión ni en la consulta', async () => {
  const unfinished = /no terminó/, failed = /contestó con un error/;
  for (const [mark, why] of [[{ done: false }, unfinished], [{ error: 'NO_REPETIR' }, failed], [{ error: { message: 'NO_REPETIR' } }, failed]]) {
    // En la prueba, sin ficha de capacidades: la captura no llega a salir.
    const blind = server({ 'GET /api/tags': tags(entry(PRINT('a'))), 'POST /api/show': { details: {} }, 'POST /api/chat': said('blue yellow', mark) });
    const client = local.createLocal({ request: blind.request });
    await fails(ask(client), why);
    await fails(ask(client), why); // y no quedó por comprobado
    assert.ok(!blind.calls.some((call) => JSON.stringify(call.body || '').includes('RlJBTUU=')));
    // En la consulta, aunque traiga un JSON que se podría usar.
    const s = server(ollama({ 'POST /api/chat': said(REPLY, mark) }));
    await assert.rejects(ask(local.createLocal({ request: s.request })), (error) => why.test(error.message) && !error.message.includes('NO_REPETIR'));
    assert.equal(s.paths().filter((p) => p === 'POST /api/chat').length, 1);
  }
  for (const provider of ['studio', 'local']) {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': (body) => (body.max_tokens === 1400 ? Object.assign(chose(REPLY), { error: 'x' }) : chose('blue yellow')) });
    await fails(ask(local.createLocal({ request: s.request }), { provider: provider, model: 'm' }), failed);
  }
  // `error` vacío no es un error, y una respuesta sin `done` se lee como antes.
  const fine = server(ollama({ 'POST /api/chat': said(REPLY, { done: undefined, error: null }) }));
  assert.equal(await ask(local.createLocal({ request: fine.request })), REPLY);
});

test('si la persona detuvo, una respuesta que llega igual no se entrega ni deja un modelo por comprobado', async () => {
  // Un cliente HTTP de mentira que no atiende la señal: contesta 200 después de detener.
  const stop = new AbortController();
  const s = server(ollama({ 'POST /api/chat': () => { stop.abort(); return said(REPLY); } }));
  assert.equal(await ask(local.createLocal({ request: s.request }), { signal: stop.signal }), null);
  const early = new AbortController();
  let first = true;
  const p = server(ollama({ 'POST /api/show': () => { if (first) early.abort(); first = false; return { capabilities: ['vision'] }; } }));
  const client = local.createLocal({ request: p.request });
  assert.equal(await client.sessionStatus('ollama', { model: QWEN, signal: early.signal }), null);
  await client.sessionStatus('ollama', { model: QWEN });
  assert.equal(p.paths().filter((x) => x === 'POST /api/show').length, 2);
});
