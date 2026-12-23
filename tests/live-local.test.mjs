// Modelos locales de AirPilot Live. Aquí no hay ningún servidor ni ningún modelo: `request` es un doble que
// contesta lo que cada prueba prepara y anota cada llamada, y ninguna prueba abre una conexión de red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';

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
  await fails(client.sessionStatus('ollama', { model: 'gpt-oss:120b' }), /nube/);
  await fails(client.sessionStatus('ollama', { model: 'qwen3-vl:235b-cloud' }), /nube/);
  assert.deepEqual([...new Set(listed.paths())], ['GET /api/tags']);
  // La lista lo da por local, pero su ficha dice que se sirve desde fuera: manda la ficha.
  for (const card of [{ capabilities: ['vision'], remote_host: 'https://ollama.com' }, { capabilities: ['vision'], remote_model: 'gpt-oss:120b' }]) {
    const hidden = server(ollama({ 'POST /api/show': card }));
    await fails(local.createLocal({ request: hidden.request }).sessionStatus('ollama', { model: QWEN }), /nube/);
    assert.ok(!hidden.paths().includes('POST /api/chat'));
  }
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
  for (const good of ['blue yellow', 'Azul y amarillo', '<think>dos mitades</think>\nBlue (left), Yellow (right)']) assert.equal(await outcome(good), true, good);
  for (const bad of ['red blue', 'yellow blue', 'amarillo, azul', 'No veo ninguna imagen.', 'bluish yellowish', '']) assert.equal(await outcome(bad), false, bad);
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
    [new Response('x'.repeat(1024 * 1024 + 1), { status: 200 }), /No pude leer/],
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
  for (const [response, pattern] of [[json({ models: 'muchos' }), /lista de modelos/], [json({}), /lista de modelos/], [new Response('no', { status: 200 }), /No pude leer/],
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
  assert.deepEqual(fit.actions, [{ t: 'panel', id: 'p', title: 'T', text: 'texto' }, { t: 'wait', ms: 100 }]);
  assert.deepEqual([fit.dropped, fit.unplaced, fit.reason], [3, 1, 'scale']);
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
  assert.deepEqual(fit.actions, [{ t: 'panel', id: 'p', text: 'resumen' }, { t: 'panel', id: 'q', text: 'otro' }, { t: 'panel_remove', id: 'z' }]);
  assert.deepEqual([fit.dropped, fit.unplaced, fit.reason], [2, 1, 'pixels']);
  assert.equal(local.fit([{ t: 'panel', id: 'q', text: 'otro' }], 'ui-tars-1.5-7b').reason, '');
});

test('lo que no es una acción con forma de objeto se deja para que lo juzguen las reglas de Live', () => {
  const actions = [null, 'click', 7, { t: 'annotate', shape: 'box', x: 10, y: 10 }];
  assert.deepEqual(local.fit(actions, QWEN).actions, actions);
});
