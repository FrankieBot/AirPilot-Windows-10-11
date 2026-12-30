'use strict';

// Modelos locales para AirPilot Live: un servidor de modelos que la persona ya tiene abierto en este equipo.
//
// Las tres primeras reglas son las que AirPilot Clásico aplica en `desktop/brain.py`. Las dos últimas son de aquí.
// - Solo tres destinos, fijos: Ollama (11434), LM Studio (1234) y un servidor compatible (8080), siempre en
//   127.0.0.1. Ni la dirección ni el puerto salen de la configuración, de la respuesta de un modelo ni de
//   ninguna otra parte.
// - Ninguna consulta lleva credenciales, ninguna sigue una redirección y ninguna se reintenta. De cada respuesta
//   se lee como mucho 1 MiB.
// - El modelo lo escribe la persona y tiene que estar en la lista del servidor. Los modelos que Ollama sirve
//   desde la nube no cuentan como locales: la captura saldría del equipo. Como en Clásico, tampoco se usa un
//   modelo cuyo nombre contenga «cloud», en ninguno de los tres programas: es una regla sobre el nombre.
// - Si el servidor falla, la instrucción termina con el motivo. Aquí no hay camino hacia Claude ni ChatGPT:
//   este módulo no conoce `lib/subscriptions`. (Clásico sí lo importa, y elige por el proveedor pedido.)
// - Antes de enviar una captura se comprueba que el modelo ve imágenes: con la ficha de Ollama cuando la da,
//   y si no con una imagen de prueba propia. Solo se recuerda una comprobación que salió bien, mientras la app
//   está abierta: con Ollama, para la huella que el modelo tenía en su lista, que se lee otra vez antes de cada
//   captura; con los otros dos, que no dan huella, por el nombre. La que falla se repite. Clásico no la hace.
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
const BY_NAME = 'por nombre';            // lo que se recuerda de un programa que no da la huella de sus modelos

// Imagen de prueba propia: PNG de 64 × 32, mitad izquierda azul y mitad derecha amarilla.
const TEST_PICTURE = 'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAgCAIAAAAt/+nTAAAAN0lEQVR42u3PMQ0AMBADseNPOsXQ4TdLJuBqp7ZOJSAgICAgICAgICAgICAgICAgICAgICDw6wGAKPSm9Sfz8AAAAABJRU5ErkJggg==';
const PROBE_QUESTION = 'This picture has two halves of different colours. Name the colour of the left half, then the colour of the right half. Answer with those two words only.';
// Lo que se acepta como descripción de esa imagen. Se pidieron dos palabras, así que la respuesta tiene que ser
// corta y estar hecha solo con las palabras de describir dos mitades, en inglés o en español. No hay lista de
// negaciones: un modelo que no recibió la imagen lo dice de demasiadas maneras, y las habituales traen una
// palabra que no está aquí («no», «not», «sin», «sorry»…). Tampoco pasa un color que no esté en la imagen.
// No las atrapa todas: una negación escrita solo con estas palabras («Is there a picture? Blue, yellow.») o
// metida en un razonamiento cerrado que `clean` quita, seguida de los dos colores en su orden, pasa. Ninguna
// lista de palabras distingue ver la imagen de acertar los colores.
const PROBE_LOOK = 300;
const BLUE = new Set(['blue', 'azul']);
const YELLOW = new Set(['yellow', 'amarillo', 'amarilla']);
// Las mitades se nombran por su lado o por su orden: la primera es la de la izquierda.
const LEFT = new Set(['left', 'izquierda', 'izquierdo', 'first', 'primero', 'primera']);
const RIGHT = new Set(['right', 'derecha', 'derecho', 'second', 'segundo', 'segunda']);
// Dónde acaba una frase de la respuesta: en un punto, un punto y coma, un cierre de exclamación o un salto de
// línea. Dentro de una frase, un trozo acaba además en una coma o en una de estas palabras. Los dos puntos, el
// cierre de interrogación, los paréntesis, la barra y el guion no cortan: «Left: blue» y «¿La derecha? Azul»
// tienen que quedar enteros.
const JOINS = ['and', 'then', 'y', 'luego', 'después', 'despues'];
const word = (list) => '(?<![\\p{L}\\p{N}])(?:' + list.join('|') + ')(?![\\p{L}\\p{N}])';
const SENTENCE = /[.;!\n]/;
const PIECE = new RegExp(',|' + word(JOINS), 'u');
// Dos lados dichos seguidos («izquierda y derecha», «left, right»): entre uno y otro solo hay espacios, una de
// las palabras de JOINS o un signo que no acaba la frase. El cierre de interrogación no la acaba, pero aquí sí
// separa: «¿Derecha? Izquierda» no son dos lados dichos seguidos.
const PAIR = new RegExp(word([...LEFT, ...RIGHT]) + '(?:[^\\p{L}\\p{N}.;!?\\n]|' + word(JOINS) + ')*' + word([...LEFT, ...RIGHT]), 'u');
// «a la derecha DEL azul», «on the left side OF THE yellow»: el lado se dice respecto de un color, no del color
// que está en él. NAMING son las palabras que pueden ir entre «de» y ese color. «Color» también, pero solo con
// su artículo delante («del color amarillo», «of the colour yellow») o como «de color» más adelante («de la
// mitad de color amarillo», «del de color azul»): «la derecha de color azul» no dice la derecha respecto del
// azul, dice de qué color es.
const RELATIVE = new Set(['of', 'de', 'del']);
const NAMING = new Set(['the', 'a', 'this', 'its', 'other', 'dark', 'light', 'bright', 'el', 'la', 'un', 'una', 'esta', 'otro', 'otra', 'mitad', 'lado', 'parte']);
const NOUN = new Set(['color', 'colour']);
const DEFINITE = new Set(['the', 'el', 'del']);
const PROBE_WORDS = new Set([
  'the', 'a', 'an', 'left', 'right', 'half', 'halves', 'side', 'sides', 'part', 'is', 'are', 'and', 'then', 'on', 'of', 'in', 'to',
  'colour', 'color', 'colours', 'colors', 'coloured', 'colored', 'i', 'can', 'see', 'it', 'its', 'this', 'there', 'picture', 'image', 'has', 'with',
  'one', 'other', 'first', 'second', 'two', 'both', 'dark', 'light', 'bright',
  'el', 'la', 'los', 'las', 'un', 'una', 'lado', 'lados', 'mitad', 'mitades', 'parte', 'izquierdo', 'izquierda', 'derecho', 'derecha',
  'es', 'son', 'está', 'esta', 'y', 'luego', 'después', 'despues', 'de', 'del', 'al', 'en', 'colores', 'veo', 'se', 've',
  'imagen', 'foto', 'tiene', 'primero', 'primera', 'segundo', 'segunda', 'otro', 'otra', 'dos', 'ambas', 'oscuro', 'claro', 'brillante'
]);

// En qué escala señala cada familia de modelos que conocemos. Sin medir en AirPilot: sale de leer el código
// de Freefall, que trata a Qwen3-VL, Qwen3.5 y Holo3 como modelos de cuadrícula 0..1000 y a Qwen2.5-VL como
// modelo de píxeles, y el de LocalDive, donde Qwen2.5-VL y UI-TARS contestan en píxeles de la imagen después
// de que el modelo la reescala. Por eso aquí no se convierten: haría falta saber ese reescalado. Una familia
// que no está aquí recibe el contrato de Live (0..1000) y se avisa de que sus marcas no están medidas.
// La familia se reconoce solo por el nombre que la persona escribió: un modelo renombrado no se reconoce, y
// nada aquí pregunta al servidor qué modelo es de verdad.
const FAMILIES = Object.freeze([
  Object.freeze({ name: 'Qwen2.5-VL', test: /qwen-?2\.5-?vl/i, space: 'pixels' }),
  Object.freeze({ name: 'UI-TARS', test: /ui-?tars/i, space: 'pixels' }),
  Object.freeze({ name: 'Qwen3-VL', test: /qwen-?3-?vl/i, space: 'grid' }),
  Object.freeze({ name: 'Qwen3.5', test: /qwen-?3\.5/i, space: 'grid' }),
  Object.freeze({ name: 'Holo3', test: /holo-?3/i, space: 'grid' })
]);
// Las claves que dicen dónde va algo. El ancho de un panel («w») es un tamaño: ni delata la escala ni se quita.
const POINTS = ['x', 'y', 'x2', 'y2'];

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
 * Decide qué se puede dibujar de una respuesta local: las marcas (annotate) y la posición de los paneles. No
 * corrige ni adivina ninguna posición:
 * - de una familia que señala en píxeles no se dibuja ninguna marca, porque Live todavía no convierte esa escala;
 * - si una sola coordenada de la respuesta se sale de 0..1000 o no es un número, el modelo no usó la escala
 *   pedida y ninguna posición de esa respuesta es de fiar;
 * - si todas las posiciones caben entre 0 y 1 y alguna tiene decimales, el modelo escribió fracciones de la
 *   pantalla.
 * En esos tres casos se quitan todas las marcas y los paneles se quedan con su texto y su ancho, sin posición.
 * Y en una respuesta que sí usa la escala, una marca sin «x» o sin «y» no tiene dónde ir: se quita solo esa.
 * Lo demás (un clic, una espera, un panel sin posición) pasa como vino: lo juzgan las reglas de Live.
 * Una marca es lo que esas reglas van a dibujar como marca, y ellas leen el tipo como texto (`String(t)`): por
 * eso aquí se lee igual. Un panel solo les vale con el tipo escrito tal cual.
 */
function fit(actions, model) {
  const list = Array.isArray(actions) ? actions : [];
  const real = (action) => Boolean(action) && typeof action === 'object';
  const marks = new Set(list.filter((action) => real(action) && String(action.t || '') === 'annotate'));
  const moved = new Set(list.filter((action) => real(action) && action.t === 'panel' && POINTS.some((key) => own(action, key))));
  const untouched = { actions: list, dropped: 0, unplaced: 0, reason: '' };
  if (!marks.size && !moved.size) return untouched;
  const points = [];
  for (const action of list) {
    if (!real(action)) continue;
    for (const key of POINTS) if (own(action, key)) points.push(number(action[key]));
  }
  let reason = '';
  if (family(model).space === 'pixels') reason = 'pixels';
  else if (points.some((n) => !(n >= 0 && n <= 1000))) reason = 'scale';
  else if (points.length && points.every((n) => n <= 1) && points.some((n) => !Number.isInteger(n))) reason = 'scale';
  if (reason) {
    const kept = [];
    for (const action of list) {
      if (marks.has(action)) continue;
      if (!moved.has(action)) { kept.push(action); continue; }
      // Una copia sin la posición. «__proto__» puede venir como una clave más del JSON: asignarla aquí
      // convertiría su valor en el prototipo de la copia, y con él volvería la posición que se quita.
      const copy = {};
      for (const key of Object.keys(action)) if (!POINTS.includes(key) && key !== '__proto__') copy[key] = action[key];
      kept.push(copy);
    }
    return { actions: kept, dropped: marks.size, unplaced: moved.size, reason: reason };
  }
  const nowhere = new Set([...marks].filter((action) => !(own(action, 'x') && own(action, 'y'))));
  if (!nowhere.size) return untouched;
  return { actions: list.filter((action) => !nowhere.has(action)), dropped: nowhere.size, unplaced: 0, reason: 'missing' };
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

/**
 * Si la respuesta pone un color en el lado que no es: el azul a la derecha o el amarillo a la izquierda. Solo la
 * llama `described`, después de comprobar que el primer color nombrado es el azul y que hay un amarillo.
 *
 * Con los dos lados dichos seguidos («izquierda y derecha: azul y amarillo») y nada más que dos lados y dos
 * colores, cada lado va con el color de su mismo puesto. En lo demás se mira trozo a trozo, y solo se juzga el
 * trozo que nombra un único color y un único lado. De esos no se juzgan dos: el que queda, dentro de su misma
 * frase, en medio de dos listas (lado, LADO y COLOR, color: su lado y su color no son pareja) y el que dice el
 * lado respecto de su color («a la izquierda del amarillo»). Lo que no se juzga pasa aunque describa la imagen al
 * revés: «el azul tiene el amarillo a la izquierda» nombra los dos colores en el mismo trozo, y «a la derecha,
 * azul» separa el lado de su color con una coma.
 */
function mirrored(answer) {
  const wordsOf = (text) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const side = (name) => LEFT.has(name) || RIGHT.has(name);
  const colour = (name) => BLUE.has(name) || YELLOW.has(name);
  if (PAIR.test(answer)) {
    const sides = wordsOf(answer).filter(side), colours = wordsOf(answer).filter(colour);
    // `described` ya exigió que el primer color sea el azul y que haya un amarillo: dos colores justos son esos dos,
    // en ese orden, y entonces el azul va con el primer lado.
    if (sides.length === 2 && colours.length === 2 && LEFT.has(sides[0]) !== LEFT.has(sides[1])) return RIGHT.has(sides[0]);
  }
  return answer.split(SENTENCE).some((sentence) => {
    const pieces = sentence.split(PIECE).map(wordsOf);
    // De cada trozo, qué nombra y en qué orden: true es un lado y false un color.
    const marks = pieces.map((words) => words.filter((name) => side(name) || colour(name)).map(side));
    return pieces.some((words, at) => {
      const has = (set) => words.some((name) => set.has(name));
      const blue = has(BLUE), left = has(LEFT);
      if (blue === has(YELLOW) || left === has(RIGHT)) return false;
      // Lo último nombrado antes de este trozo y lo primero nombrado después, sin salir de la frase.
      const before = marks.slice(0, at).flat().pop(), after = marks.slice(at + 1).flat()[0];
      if (before === marks[at][0] && after === marks[at][marks[at].length - 1]) return false;
      const relative = words.some((name, from) => {
        if (!side(name)) return false;
        let next = from + (words[from + 1] === 'side' ? 2 : 1);
        if (!RELATIVE.has(words[next])) return false;
        for (next += 1; ; next += 1) {
          if (NAMING.has(words[next]) || (NOUN.has(words[next]) && DEFINITE.has(words[next - 1]))) continue;
          if (words[next] === 'de' && NOUN.has(words[next + 1])) next += 1;
          else break;
        }
        return colour(words[next]);
      });
      return !relative && blue !== left;
    });
  });
}

/**
 * Si un texto describe la imagen de prueba: una respuesta corta, hecha solo con las palabras de PROBE_WORDS y
 * los dos colores, en la que el primer color nombrado es el azul y después viene el amarillo, y que no pone
 * ninguno de los dos en el lado del otro (ver `mirrored`): «la derecha es azul» describe la imagen al revés.
 * Un razonamiento sin cerrar («<think>…») no pasa: «think» no es una de esas palabras. Es una comprobación de
 * mínimos y es estricta a propósito: descarta al modelo que no recibe la imagen o que contesta otra cosa, puede
 * rechazar a uno que sí ve y contesta con otras palabras, no distingue a uno que ve de uno que acierta los dos
 * colores sin ver, y no demuestra que lea bien una pantalla.
 */
function described(text) {
  const answer = clean(text);
  if (answer.length > PROBE_LOOK) return false;
  const lower = answer.toLowerCase();
  const words = lower.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const colours = words.filter((word) => BLUE.has(word) || YELLOW.has(word));
  if (!colours.length || !BLUE.has(colours[0]) || !colours.some((word) => YELLOW.has(word))) return false;
  if (mirrored(lower)) return false;
  return words.every((word) => BLUE.has(word) || YELLOW.has(word) || PROBE_WORDS.has(word) || /^\d+$/.test(word));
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
/** La respuesta pasa del tope: se deja de leer. */
class TooLong extends Error {}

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
      throw new TooLong();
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
  // «proveedor\nmodelo» que ya demostró ver imágenes en esta sesión, con la huella que tenía entonces en la lista.
  const verified = new Map();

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
        const body = await readBody(response);
        if (signal && signal.aborted) throw new Stopped(); // llegó igual, pero la persona ya había detenido
        return JSON.parse(body);
      } catch (error) {
        if (signal && signal.aborted) throw new Stopped();
        if (limit.signal.aborted) throw late();
        if (error instanceof TooLong) throw new Error('La respuesta ' + of(provider) + ' pasa de 1 MiB y no la leí. No reintenté.');
        throw new Error('No pude leer la respuesta ' + of(provider) + '. No reintenté.');
      }
    } finally {
      clearTimeout(timer);
      // Acabe como acabe, se corta lo que quede por llegar: una respuesta rechazada o redirigida cuyo cuerpo
      // sigue llegando y nadie lee se quedaría abierta hasta que el recolector de memoria pasara por ella.
      // Una respuesta que ya llegó entera, con cualquier código, no se corta aquí: su conexión vuelve al
      // cliente HTTP, que puede dejarla abierta y en reposo para la consulta siguiente.
      limit.abort();
    }
  }

  /** Los modelos del servidor que se pueden usar aquí y, aparte, los que son de la nube. */
  async function list(provider, signal) {
    const ollama = service(provider).api === 'ollama';
    const data = await send(provider, ollama ? '/api/tags' : '/v1/models', { signal: signal, timeoutMs: listTimeoutMs });
    const rows = data && typeof data === 'object' ? data[ollama ? 'models' : 'data'] : null;
    if (!Array.isArray(rows)) throw new Error(title(provider) + ' no devolvió una lista de modelos que pueda leer.');
    // `cloud`: el servidor dice que lo sirve desde fuera. `named`: solo lo sugiere el nombre, con la regla de Clásico.
    // `prints`: la huella (`digest`) que Ollama da de cada modelo; vacía si no la da o si dos entradas no coinciden.
    const names = [], cloud = [], named = [], prints = new Map();
    for (const row of rows.slice(0, MAX_ROWS)) {
      if (!row || typeof row !== 'object') continue;
      const name = ollama ? row.name : row.id; // el mismo campo que lee Clásico
      if (typeof name !== 'string' || !(ollama ? OLLAMA_NAME : LOCAL_ID).test(name) || name.includes('..')) continue;
      if (row.remote_host || row.remote_model) { if (!cloud.includes(name)) cloud.push(name); continue; }
      if (name.toLowerCase().includes('cloud')) { if (!named.includes(name)) named.push(name); continue; }
      if (ollama && !(Number.isInteger(row.size) && row.size > MIN_WEIGHTS)) continue;
      const print = ollama && typeof row.digest === 'string' ? row.digest : '';
      if (!names.includes(name)) { names.push(name); prints.set(name, print); }
      else if (prints.get(name) !== print) prints.set(name, '');
    }
    return { names: names, cloud: cloud, named: named, prints: prints };
  }

  const fromCloud = (provider, model) => new Error('«' + model + '» es un modelo que ' + label(provider)
    + ' sirve desde la nube, no en este equipo. Aquí no se usa: la captura de tu pantalla saldría de tu equipo.');
  const cloudByName = (provider, model) => new Error('«' + model + '» lleva «cloud» en el nombre, que es como Ollama marca los modelos que sirve desde la nube.'
    + ' Por si lo es, aquí no se usa: la captura de tu pantalla saldría de tu equipo. Si es un modelo de este equipo, dale otro nombre en ' + label(provider) + '.');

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
    // Aunque traiga un contenido que se pueda leer: lo que el programa da por fallido o por incompleto no vale, ni para
    // creer que el modelo ve ni como respuesta. Lo que diga del error no se repite: es texto ajeno.
    if (answer.error) throw new Error(title(provider) + ' contestó con un error, así que no usé su respuesta. No reintenté.');
    if (ollama && answer.done === false) throw new Error(title(provider) + ' no terminó su respuesta, así que no la usé. No reintenté.');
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
    // Una respuesta cortada no demuestra nada, diga lo que diga hasta el corte.
    if (answer.cut) {
      throw new Error('«' + model + '» se quedó sin espacio antes de terminar de contestar a la imagen de prueba (tope de ' + PROBE_TOKENS + ' tokens), así que no le envío capturas. No reintenté.');
    }
    if (!described(answer.content)) {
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
    if (found.named.includes(name)) throw cloudByName(provider, name);
    if (!found.names.includes(name)) {
      throw new Error(title(provider) + ' no tiene el modelo «' + name + '». ' + has
        + (found.names.length ? ' Escribe uno de esos nombres en la casilla «modelo».' : ''));
    }
    // Lo comprobado vale para un modelo, no para un nombre: con Ollama, mientras su entrada conserve la huella que
    // tenía. Sin huella no se recuerda. Los otros dos programas no dan ninguna, y ahí se recuerda por nombre.
    const key = provider + '\n' + name;
    const print = service(provider).api === 'ollama' ? found.prints.get(name) : BY_NAME;
    if (!print || verified.get(key) !== print) {
      await sees(provider, name, signal);
      if (print) verified.set(key, print);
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
      // Con Ollama la lista se lee otra vez antes de cada captura: el nombre puede haber pasado a ser otro modelo.
      const known = service(provider).api !== 'ollama' && verified.has(provider + '\n' + model);
      if (!known) await verify(provider, model, signal);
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
  HOST, SERVICES, PROVIDERS, TEST_PICTURE, PROBE_LOOK, ASK_TIMEOUT_MS,
  supported, endpoint, label, title, of, family, fit, clean, createLocal
};
