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
const installed = (name, extra) => Object.assign({ name: name, size: 3 * GB }, extra);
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

test('ninguna consulta lleva credenciales ni sigue una redirección, y todas van a este equipo', async () => {
  const s = server(ollama());
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  await ask(client);
  assert.deepEqual(s.paths(), ['GET /api/tags', 'POST /api/show', 'POST /api/chat']);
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

test('la prueba de visión vale en español y exige el orden: azul a la izquierda, amarillo a la derecha', async () => {
  const outcome = async (answer) => {
    const s = server({ 'GET /v1/models': { data: [{ id: 'm' }] }, 'POST /v1/chat/completions': chose(answer) });
    try { await local.createLocal({ request: s.request }).sessionStatus('local', { model: 'm' }); return true; } catch (error) { assert.match(error.message, /imagen de prueba/); return false; }
  };
  for (const good of ['blue yellow', 'Azul y amarillo', '<think>dos mitades</think>\nBlue (left), Yellow (right)', 'Left: blue. Right: yellow.',
    'The left half is blue and the right half is yellow.', 'I can see blue on the left and yellow on the right.']) assert.equal(await outcome(good), true, good);
  for (const bad of ['red blue', 'yellow blue', 'amarillo, azul', 'No veo ninguna imagen.', 'bluish yellowish', '']) assert.equal(await outcome(bad), false, bad);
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
  let ticks = 0;
  const clock = setInterval(() => { ticks += 1; }, 20);
  const from = Date.now();
  await fails(local.createLocal({ request: s.request }).sessionStatus('local', { model: 'm' }), /imagen de prueba/);
  clearInterval(clock);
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
  const sent = s.calls[2];
  assert.equal(sent.url, 'http://127.0.0.1:11434/api/chat');
  assert.deepEqual(sent.body, {
    model: QWEN, stream: false, format: 'json', keep_alive: '2m',
    messages: [{ role: 'user', content: 'Mira la pantalla', images: ['RlJBTUU='] }],
    options: { num_predict: 1400, temperature: 0.1, num_ctx: 8192 }
  });
  assert.equal(s.calls.length, 3);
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

test('si la persona detiene durante la consulta, no devuelve nada y no lo cuenta como fallo', async () => {
  const s = server(ollama({ 'POST /api/chat': hangs }));
  const client = local.createLocal({ request: s.request });
  await client.sessionStatus('ollama', { model: QWEN });
  const stop = new AbortController();
  const pending = ask(client, { signal: stop.signal });
  setImmediate(() => stop.abort());
  assert.equal(await pending, null);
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
  assert.deepEqual(fit.actions, [{ t: 'panel', id: 'p', title: 'T', text: 'texto' }, { t: 'wait', ms: 100 }, { t: 'click', x: 10, y: 10 }]);
  assert.deepEqual([fit.dropped, fit.unplaced, fit.reason], [2, 1, 'scale']);
  // La coordenada de un clic también delata la escala en la que escribió el modelo.
  assert.deepEqual(local.fit([mark(640, 360), { t: 'click', x: 1280, y: 40 }], 'llava:13b').actions, [{ t: 'click', x: 1280, y: 40 }]);
  // Sin nada que dibujar no hay nada que quitar, venga en la escala que venga.
  assert.equal(local.fit([{ t: 'click', x: 1280, y: 40 }, { t: 'wait', ms: 5 }], 'llava:13b').reason, '');
  assert.equal(JSON.stringify(actions), before); // no toca lo que recibió
  assert.equal(local.fit([mark(-5, 10)], QWEN).reason, 'scale');
  assert.equal(local.fit([mark(10, 1000.5)], QWEN).reason, 'scale');
  assert.equal(local.fit([{ t: 'panel', id: 'p', text: 'x', x: 10, y: 10, w: 1300 }], QWEN).reason, 'scale');
  assert.equal(local.fit([mark('mucho', 10)], QWEN).reason, 'scale');
  assert.equal(local.fit([mark(null, 10)], QWEN).reason, 'scale');
});

test('unas posiciones escritas como fracciones de 0 a 1 tampoco se dibujan en la esquina', () => {
  const fit = local.fit([{ t: 'annotate', shape: 'arrow', x: 0.42, y: 0.63, x2: 0.5, y2: 0.7 }, { t: 'annotate', shape: 'text', x: 0.1, y: 0.9, text: 'a' }], QWEN);
  assert.deepEqual([fit.actions, fit.dropped, fit.reason], [[], 2, 'scale']);
  // Enteros pequeños sí son puntos válidos de la escala: la esquina de arriba a la izquierda.
  assert.equal(local.fit([{ t: 'annotate', shape: 'box', x: 0, y: 0, x2: 1, y2: 1 }], QWEN).reason, '');
  assert.equal(local.fit([{ t: 'annotate', shape: 'box', x: 0.5, y: 0.5, x2: 900, y2: 900 }], QWEN).reason, '');
});

test('de una familia que señala en píxeles no se dibuja ninguna marca, y sus paneles quedan sin posición', () => {
  const actions = [{ t: 'annotate', shape: 'box', x: 100, y: 100, x2: 300, y2: 200 }, { t: 'panel', id: 'p', text: 'resumen', x: 100, y: 100, w: 400 },
    { t: 'panel', id: 'q', text: 'otro' }, { t: 'panel_remove', id: 'z' }, { t: 'click', x: 5, y: 5 }];
  const fit = local.fit(actions, 'ui-tars-1.5-7b');
  assert.deepEqual(fit.actions, [{ t: 'panel', id: 'p', text: 'resumen' }, { t: 'panel', id: 'q', text: 'otro' }, { t: 'panel_remove', id: 'z' }, { t: 'click', x: 5, y: 5 }]);
  assert.deepEqual([fit.dropped, fit.unplaced, fit.reason], [1, 1, 'pixels']);
  assert.equal(local.fit([{ t: 'panel', id: 'q', text: 'otro' }], 'ui-tars-1.5-7b').reason, '');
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
  assert.deepEqual(fit, { actions: [{ t: 'panel', id: 'a', text: 'Uno' }], dropped: 1, unplaced: 1, reason: 'scale' });
  assert.equal(local.fit([mark, { t: 'panel', id: 'a', text: 'Uno', w: 280 }], QWEN).reason, 'scale');
  // Un ancho solo, sin ninguna posición, no dice nada de la escala.
  assert.equal(local.fit([{ t: 'panel', id: 'a', text: 'Uno', w: 280 }], QWEN).reason, '');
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
  assert.deepEqual(s.routes(), ['GET /api/tags', 'POST /api/show', 'POST /api/chat']);
  for (const hit of s.hits) {
    for (const name of ['authorization', 'cookie', 'proxy-authorization', 'x-api-key']) assert.ok(!(name in hit.headers), hit.route + ' ' + name);
  }
  const sent = JSON.parse(s.hits[2].body);
  assert.deepEqual([sent.model, sent.stream, sent.format, sent.messages[0].images], [QWEN, false, 'json', ['RlJBTUU=']]);
  assert.equal(s.hits[2].headers['content-type'], 'application/json');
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
  assert.deepEqual(s.routes(), ['GET /api/tags', 'POST /api/show', 'POST /api/chat']);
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
