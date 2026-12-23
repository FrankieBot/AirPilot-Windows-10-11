'use strict';

// Modelos locales para AirPilot Live: un servidor de modelos que la persona ya tiene abierto en este equipo.
//
// Reglas, las mismas que AirPilot Clásico aplica en `desktop/brain.py`:
// - Solo tres destinos, fijos: Ollama (11434), LM Studio (1234) y un servidor compatible (8080), siempre en
//   127.0.0.1. Ni la dirección ni el puerto salen de la configuración, de la respuesta de un modelo ni de
//   ninguna otra parte.
// - Ninguna consulta lleva credenciales, ninguna sigue una redirección y ninguna se reintenta.
// - Si el servidor falla, la instrucción termina con el motivo. Aquí no hay camino hacia Claude ni ChatGPT:
//   este módulo no conoce `lib/subscriptions`.
// - El modelo lo escribe la persona y tiene que estar en la lista del servidor. Los modelos que Ollama sirve
//   desde la nube no cuentan como locales: la captura saldría del equipo.
// - Antes de enviar una captura se comprueba que el modelo ve imágenes: con la ficha de Ollama cuando la da,
//   y si no con una imagen de prueba propia, una sola vez por modelo y sesión.
//
// Este módulo no abre ningún programa ni descarga ningún modelo. Lo que devuelve un modelo es texto: quien lo
// interpreta es el bucle, con las mismas reglas que para cualquier otro proveedor.

const HOST = '127.0.0.1';
const SERVICES = Object.freeze({
  ollama: Object.freeze({ port: 11434, label: 'Ollama', api: 'ollama' }),
  studio: Object.freeze({ port: 1234, label: 'LM Studio', api: 'openai' }),
  local: Object.freeze({ port: 8080, label: 'el servidor del puerto 8080', api: 'openai' })
});
const PROVIDERS = Object.freeze(Object.keys(SERVICES));

// Los nombres de modelo admitidos son los de Clásico: `MODEL` para Ollama y `LOCAL_ID` para los demás.
const OLLAMA_NAME = /^[a-zA-Z0-9_./-]{1,96}:[a-zA-Z0-9_.-]{1,64}$/;
const LOCAL_ID = /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,149}$/;
const MAX_ROWS = 300;
const MIN_WEIGHTS = 64 * 1024 * 1024;   // Ollama lista también entradas sin pesos en el equipo
const MAX_BODY = 1024 * 1024;

const LIST_TIMEOUT_MS = 2000;
const CARD_TIMEOUT_MS = 10000;
const PROBE_TIMEOUT_MS = 60000;
// Un modelo local puede tardar en cargar sus pesos la primera vez. Sin medir en AirPilot: es el plazo que
// usa Freefall para su ruta local.
const ASK_TIMEOUT_MS = 300000;

// Sin medir en AirPilot. La instrucción de Live es larga y Ollama recorta en silencio lo que no cabe en su
// ventana por defecto, así que se pide una mayor; la prueba de visión pide la misma para que Ollama no
// recargue el modelo entre una consulta y la siguiente.
const CONTEXT_TOKENS = 8192;
const ANSWER_TOKENS = 1400;
const PROBE_TOKENS = 600;

// Imagen de prueba propia: PNG de 64 × 32, mitad izquierda azul y mitad derecha amarilla.
const TEST_PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAIAAAAt/+nTAAAAN0lEQVR42u3PMQ0AMBADseNPOsXQ4TdLJuBqp7ZOJSAgICAgICAgICAgICAgICAgICAgICDw6wGAKPSm9Sfz8AAAAABJRU5ErkJggg==';
const PROBE_QUESTION = 'This picture has two halves of different colours. Name the colour of the left half, then the colour of the right half. Answer with those two words only.';
const SEES = /\b(?:blue|azul)\b[\s\S]*\b(?:yellow|amarillo)\b/i;

// En qué escala señala cada familia de modelos que conocemos. Sin medir en AirPilot: sale de leer el código
// de Freefall, que trata a Qwen3-VL, Qwen3.5 y Holo3 como modelos de cuadrícula 0..1000 y a Qwen2.5-VL como
// modelo de píxeles, y el de LocalDive, donde Qwen2.5-VL y UI-TARS contestan en píxeles de la imagen después
// de que el modelo la reescala. Por eso aquí no se convierten: haría falta saber ese reescalado. Una familia
// que no está aquí recibe el contrato de Live (0..1000) y se avisa de que sus marcas no están medidas.
const FAMILIES = Object.freeze([
  Object.freeze({ name: 'Qwen2.5-VL', test: /qwen-?2\.5-?vl/i, space: 'pixels' }),
  Object.freeze({ name: 'UI-TARS', test: /ui-?tars/i, space: 'pixels' }),
  Object.freeze({ name: 'Qwen3-VL', test: /qwen-?3-?vl/i, space: 'grid' }),
  Object.freeze({ name: 'Qwen3.5', test: /qwen-?3\.5/i, space: 'grid' }),
  Object.freeze({ name: 'Holo3', test: /holo-?3/i, space: 'grid' })
]);
const COORDS = ['x', 'y', 'x2', 'y2', 'w'];

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

function supported(provider) {
  return typeof provider === 'string' && own(SERVICES, provider);
}

function service(provider) {
  if (!supported(provider)) throw new Error('Proveedor local no admitido.');
  return SERVICES[provider];
}

/** La única dirección a la que se consulta ese proveedor. */
function endpoint(provider) {
  return 'http://' + HOST + ':' + service(provider).port;
}

/** Cómo se nombra en una frase: «Ollama», «LM Studio», «el servidor del puerto 8080». */
function label(provider) {
  return service(provider).label;
}

/** Lo mismo al empezar una frase. */
function title(provider) {
  const text = label(provider);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «de Ollama», «del servidor del puerto 8080». */
function of(provider) {
  const text = label(provider);
  return text.startsWith('el ') ? 'd' + text : 'de ' + text;
}

function family(model) {
  const text = typeof model === 'string' ? model : '';
  const found = FAMILIES.find((entry) => entry.test.test(text));
  return found ? { name: found.name, space: found.space, known: true } : { name: '', space: 'grid', known: false };
}

function number(value) {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

/**
 * Decide qué posiciones de una respuesta local se pueden dibujar. No corrige ni adivina ninguna:
 * - de una familia que señala en píxeles no se dibuja ninguna marca, porque Live todavía no convierte esa escala;
 * - si una sola posición se sale de 0..1000 o no es un número, el modelo no usó la escala pedida y ninguna
 *   posición de esa respuesta es de fiar;
 * - si todas caben entre 0 y 1 y alguna tiene decimales, el modelo escribió fracciones de la pantalla.
 * En esos casos las marcas se quitan y los paneles se quedan con su texto, sin posición.
 */
function fit(actions, model) {
  const list = Array.isArray(actions) ? actions : [];
  const placed = (action) => Boolean(action) && typeof action === 'object' && COORDS.some((key) => own(action, key));
  const values = [];
  for (const action of list) {
    if (placed(action)) for (const key of COORDS) if (own(action, key)) values.push(number(action[key]));
  }
  let reason = '';
  if (values.length) {
    const outside = values.some((n) => !(n >= 0 && n <= 1000));
    const fractions = values.every((n) => n >= 0 && n <= 1) && values.some((n) => !Number.isInteger(n));
    if (family(model).space === 'pixels') reason = 'pixels';
    else if (outside || fractions) reason = 'scale';
  }
  if (!reason) return { actions: list, dropped: 0, unplaced: 0, reason: '' };
  const kept = [];
  let dropped = 0, unplaced = 0;
  for (const action of list) {
    if (!placed(action)) { kept.push(action); continue; }
    if (action.t !== 'panel') { dropped += 1; continue; }
    const copy = {};
    for (const key of Object.keys(action)) if (!COORDS.includes(key)) copy[key] = action[key];
    kept.push(copy);
    unplaced += 1;
  }
  return { actions: kept, dropped: dropped, unplaced: unplaced, reason: reason };
}

/**
 * Quita el razonamiento que algunos modelos escriben antes de contestar: un solo bloque <think>…</think>,
 * al principio y cerrado. Todo lo demás se devuelve como vino, para que el formato lo juzgue el bucle.
 */
function clean(text) {
  if (typeof text !== 'string') return '';
  const trimmed = text.trim();
  const thought = /^<think>[\s\S]*?<\/think>/.exec(trimmed);
  return thought ? trimmed.slice(thought[0].length).trim() : trimmed;
}

function several(names) {
  const shown = names.slice(0, 8);
  const rest = names.length - shown.length;
  if (rest > 0) return shown.join(', ') + ' y ' + rest + ' más';
  return shown.length > 1 ? shown.slice(0, -1).join(', ') + ' y ' + shown[shown.length - 1] : shown[0];
}

const seconds = (ms) => String(ms / 1000).replace('.', ',');

/** La persona detuvo la instrucción: no es un fallo y no se explica. */
class Stopped extends Error {}

async function readBody(response) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.byteLength;
    if (size > MAX_BODY) {
      // Sin esperar: lo que importa es dejar de leer, y hay cuerpos cuya cancelación no termina nunca.
      reader.cancel().catch(() => {});
      throw new Error('demasiado grande');
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * @param {object} [deps]
 * @param {Function} [deps.request] con la forma de `fetch`. Las pruebas pasan un doble; la app, el de Node.
 */
function createLocal(deps = {}) {
  const request = deps.request || globalThis.fetch;
  const listTimeoutMs = deps.listTimeoutMs > 0 ? deps.listTimeoutMs : LIST_TIMEOUT_MS;
  const probeTimeoutMs = deps.probeTimeoutMs > 0 ? deps.probeTimeoutMs : PROBE_TIMEOUT_MS;
  const verified = new Set();   // «proveedor\nmodelo» que ya demostró ver imágenes en esta sesión

  /** Una consulta, una sola vez, a una de las tres direcciones. Devuelve el JSON de la respuesta. */
  async function send(provider, route, options) {
    const signal = options.signal;
    if (signal && signal.aborted) throw new Stopped();
    const who = title(provider);
    // Un temporizador propio y no AbortSignal.timeout: aquel no mantiene vivo el proceso mientras espera.
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(), options.timeoutMs);
    const init = {
      method: options.body ? 'POST' : 'GET',
      headers: options.body ? { 'Content-Type': 'application/json' } : {},
      redirect: 'manual',
      signal: signal ? AbortSignal.any([signal, limit.signal]) : limit.signal
    };
    if (options.body) init.body = JSON.stringify(options.body);
    const late = () => new Error(who + ' no contestó en ' + seconds(options.timeoutMs) + ' segundos.' + (options.slow || '') + ' No reintenté.');
    try {
      let response;
      try {
        response = await request(endpoint(provider) + route, init);
      } catch (error) {
        if (signal && signal.aborted) throw new Stopped();
        if (limit.signal.aborted) throw late();
        throw new Error(who + ' no respondió en ' + HOST + ':' + SERVICES[provider].port + '. Comprueba que el programa esté abierto en este equipo. No consulté a ningún otro proveedor.');
      }
      if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
        throw new Error(who + ' quiso enviar la consulta a otra dirección y no la seguí: las consultas locales no salen de este equipo.');
      }
      if (response.status !== 200) {
        throw new Error(options.refused ? options.refused(response.status)
          : who + ' rechazó la consulta (código ' + response.status + '). Revisa que el modelo esté disponible y acepte imágenes. No reintenté.');
      }
      try {
        return JSON.parse(await readBody(response));
      } catch (error) {
        if (signal && signal.aborted) throw new Stopped();
        if (limit.signal.aborted) throw late();
        throw new Error('No pude leer la respuesta ' + of(provider) + '. No reintenté.');
      }
    } finally {
      clearTimeout(timer);
    }
  }

  /** Los modelos del servidor que se pueden usar aquí y, aparte, los que son de la nube. */
  async function list(provider, signal) {
    const ollama = service(provider).api === 'ollama';
    const data = await send(provider, ollama ? '/api/tags' : '/v1/models', { signal: signal, timeoutMs: listTimeoutMs });
    const rows = data && typeof data === 'object' ? data[ollama ? 'models' : 'data'] : null;
    if (!Array.isArray(rows)) throw new Error(title(provider) + ' no devolvió una lista de modelos que pueda leer.');
    const names = [], cloud = [];
    for (const row of rows.slice(0, MAX_ROWS)) {
      if (!row || typeof row !== 'object') continue;
      const name = typeof row.name === 'string' ? row.name : row.id;
      if (typeof name !== 'string' || !(ollama ? OLLAMA_NAME : LOCAL_ID).test(name) || name.includes('..')) continue;
      if (row.remote_host || name.toLowerCase().includes('cloud')) {
        if (!cloud.includes(name)) cloud.push(name);
        continue;
      }
      if (ollama && !(Number.isInteger(row.size) && row.size > MIN_WEIGHTS)) continue;
      if (!names.includes(name)) names.push(name);
    }
    return { names: names, cloud: cloud };
  }

  const fromCloud = (provider, model) => new Error('«' + model + '» es un modelo que ' + label(provider)
    + ' sirve desde la nube, no en este equipo. Aquí no se usa: la captura de tu pantalla saldría de tu equipo.');

  /** Una consulta al modelo con una imagen. Devuelve lo que contestó, sin interpretar. */
  async function complete(provider, model, query) {
    const ollama = service(provider).api === 'ollama';
    let body;
    if (ollama) {
      const turn = { role: 'user', content: query.prompt };
      if (query.image) turn.images = [query.image];
      body = {
        model: model, stream: false, keep_alive: '2m', messages: [turn],
        options: { num_predict: query.tokens, temperature: query.temperature, num_ctx: CONTEXT_TOKENS }
      };
      if (query.json) body.format = 'json';
    } else {
      const content = [{ type: 'text', text: query.prompt }];
      if (query.image) content.push({ type: 'image_url', image_url: { url: 'data:' + query.mime + ';base64,' + query.image } });
      body = { model: model, stream: false, max_tokens: query.tokens, temperature: query.temperature, messages: [{ role: 'user', content: content }] };
    }
    const data = await send(provider, ollama ? '/api/chat' : '/v1/chat/completions', {
      body: body, signal: query.signal, timeoutMs: query.timeoutMs, refused: query.refused,
      slow: ' Puede que el modelo siga cargando o que sea demasiado grande para este equipo.'
    });
    const answer = data && typeof data === 'object' && !Array.isArray(data) ? data : {};
    const choice = ollama ? answer : (Array.isArray(answer.choices) && answer.choices[0] && typeof answer.choices[0] === 'object' ? answer.choices[0] : {});
    const message = choice.message && typeof choice.message === 'object' ? choice.message : {};
    return { content: message.content, cut: (ollama ? choice.done_reason : choice.finish_reason) === 'length' };
  }

  /** Comprueba que el modelo ve imágenes, o lanza el motivo. */
  async function sees(provider, model, signal) {
    if (service(provider).api === 'ollama') {
      const card = await send(provider, '/api/show', { body: { model: model }, signal: signal, timeoutMs: CARD_TIMEOUT_MS });
      if (!card || typeof card !== 'object' || Array.isArray(card)) throw new Error('Ollama no devolvió la ficha del modelo «' + model + '».');
      if (card.remote_host || card.remote_model) throw fromCloud(provider, model);
      if (Array.isArray(card.capabilities)) {
        if (card.capabilities.includes('vision')) return;
        throw new Error('«' + model + '» no acepta imágenes, según Ollama. AirPilot Live necesita un modelo con visión para mirar la pantalla: elige otro en la casilla «modelo».');
      }
    }
    const answer = await complete(provider, model, {
      prompt: PROBE_QUESTION, image: TEST_PICTURE, mime: 'image/png', tokens: PROBE_TOKENS, temperature: 0, json: false,
      signal: signal, timeoutMs: probeTimeoutMs,
      refused: (status) => title(provider) + ' rechazó la imagen de prueba (código ' + status + '): lo más probable es que «' + model + '» no acepte imágenes. No reintenté.'
    });
    if (!SEES.test(clean(answer.content))) {
      throw new Error('«' + model + '» no describió bien la imagen de prueba (mitad azul, mitad amarilla), así que no le envío capturas. Elige un modelo con visión en la casilla «modelo».');
    }
  }

  async function verify(provider, model, signal) {
    const name = typeof model === 'string' ? model.trim() : '';
    if (name && !LOCAL_ID.test(name)) {
      throw new Error('Ese nombre de modelo no vale aquí: usa solo letras, números, punto, guion, dos puntos y barra, como lo muestra ' + label(provider) + '.');
    }
    const found = await list(provider, signal);
    const has = found.names.length ? 'Ahora mismo tiene: ' + several(found.names) + '.' : 'Ahora mismo no tiene ningún modelo que se pueda usar aquí.';
    if (!name) throw new Error('Escribe en la casilla «modelo» el nombre exacto de un modelo ' + of(provider) + '. ' + has);
    if (found.cloud.includes(name)) throw fromCloud(provider, name);
    if (!found.names.includes(name)) {
      throw new Error(title(provider) + ' no tiene el modelo «' + name + '». ' + has
        + (found.names.length ? ' Escribe uno de esos nombres en la casilla «modelo».' : ''));
    }
    const key = provider + '\n' + name;
    if (!verified.has(key)) {
      await sees(provider, name, signal);
      verified.add(key);
    }
    return { session: 'local', plan: 'local', model: name };
  }

  const stoppable = async (work) => {
    try {
      return await work();
    } catch (error) {
      if (error instanceof Stopped) return null;
      throw error;
    }
  };

  return {
    /** Los modelos que ese servidor tiene en el equipo. */
    models: (provider, options = {}) => stoppable(async () => (await list(provider, options.signal)).names),

    /**
     * Antes de cada instrucción: el servidor contesta, el modelo escrito está en su lista, no es de la nube y
     * ve imágenes. Devuelve null si la persona detuvo mientras tanto.
     */
    sessionStatus: (provider, options = {}) => stoppable(() => verify(provider, options.model, options.signal)),

    /**
     * Una consulta de Live: la instrucción completa y la captura. Devuelve el texto del modelo, o null si la
     * persona detuvo. Nunca envía una captura a un modelo que no haya pasado la comprobación en esta sesión.
     */
    ask: (query = {}) => stoppable(async () => {
      const provider = query.provider, signal = query.signal;
      if (signal && signal.aborted) return null;
      const model = typeof query.model === 'string' ? query.model.trim() : '';
      if (!verified.has(service(provider) && provider + '\n' + model)) await verify(provider, model, signal);
      const answer = await complete(provider, model, {
        prompt: String(query.prompt || ''), image: typeof query.frame === 'string' ? query.frame : '', mime: 'image/jpeg',
        tokens: ANSWER_TOKENS, temperature: 0.1, json: true, signal: signal,
        timeoutMs: query.timeoutMs > 0 ? query.timeoutMs : ASK_TIMEOUT_MS
      });
      if (answer.cut) {
        throw new Error(title(provider) + ' se quedó sin espacio antes de terminar la respuesta (tope de ' + ANSWER_TOKENS + ' tokens). No reintenté.');
      }
      const text = clean(answer.content);
      if (!text) throw new Error(title(provider) + ' no devolvió una respuesta válida. No reintenté.');
      return text;
    })
  };
}

module.exports = {
  HOST, SERVICES, PROVIDERS, TEST_PICTURE, ASK_TIMEOUT_MS,
  supported, endpoint, label, title, of, family, fit, clean, createLocal
};
