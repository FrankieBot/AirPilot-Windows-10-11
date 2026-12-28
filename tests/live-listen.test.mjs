// Escucha de corrido de AirPilot Live (lib/live_speech.js, lib/live_whisper.js y lib/live_listen.js).
// Todo es de mentira: el sonido son bloques fabricados aquí, el programa de voz es un doble y las peticiones
// no salen del proceso. Ninguna prueba abre un micrófono, lanza un programa ni descarga un modelo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { setImmediate as tick } from 'node:timers/promises';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const { Speech, Room, wave, power, isLoud } = require('../lib/live_speech.js');
const whisper = require('../lib/live_whisper.js');
const { WhisperServer, transcribe, likeliest, speechWindow, parts, files, programs } = whisper;
const { createListener, RATE, BLOCK } = require('../lib/live_listen.js');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const quiet = () => Buffer.alloc(BLOCK);
const loud = () => Buffer.alloc(BLOCK, 20);
const feed = (target, n, frame) => { for (let i = 0; i < n; i += 1) target.push(frame()); };
const decode = (url) => Buffer.from(url.split(',')[1], 'base64');

// ---------------------------------------------------------------- el cortador de frases

function plain() {
  const seen = { starts: 0, clips: [] };
  const speech = new Speech(() => { seen.starts += 1; }, (audio) => seen.clips.push(audio), undefined, RATE);
  return { speech, seen };
}

test('un WAV sale con cabecera de 16 kHz, un canal y 16 bits, y el tamaño que dice', () => {
  const audio = decode(wave(Buffer.alloc(6400), RATE));
  assert.equal(audio.toString('latin1', 0, 4), 'RIFF');
  assert.equal(audio.readUInt32LE(24), 16000);
  assert.equal(audio.readUInt16LE(22), 1);
  assert.equal(audio.readUInt16LE(34), 16);
  assert.equal(audio.readUInt32LE(40), 6400);
  assert.equal(audio.length, 6444);
  assert.equal(parts(audio), 1);
});

test('el silencio no es voz y un bloque fuerte sí', () => {
  assert.equal(isLoud(quiet()), false);
  assert.equal(isLoud(loud()), true);
  assert.equal(power(quiet()), 0);
});

test('el silencio nunca empieza una frase', () => {
  const { speech, seen } = plain();
  feed(speech, 500, quiet);
  assert.equal(seen.starts, 0);
  assert.equal(seen.clips.length, 0);
});

test('tres bloques fuertes no bastan; cuatro seguidos empiezan la frase', () => {
  const { speech, seen } = plain();
  feed(speech, 3, loud);
  feed(speech, 5, quiet);
  assert.equal(seen.starts, 0);
  feed(speech, 4, loud);
  assert.equal(seen.starts, 1);
});

test('la frase termina tras la pausa y se entrega una sola vez, con un poco de lo anterior', () => {
  const { speech, seen } = plain();
  feed(speech, 30, quiet);
  feed(speech, 20, loud);
  feed(speech, 59, quiet);
  assert.equal(seen.clips.length, 0);
  feed(speech, 1, quiet);
  assert.equal(seen.clips.length, 1);
  const audio = decode(seen.clips[0]);
  // 14 bloques guardados de antes (10 callados y los 4 del arranque), 16 más de voz y 60 de pausa.
  assert.equal(audio.readUInt32LE(40), (14 + 16 + 60) * BLOCK);
  feed(speech, 200, quiet);
  assert.equal(seen.clips.length, 1);
  assert.equal(seen.starts, 1);
});

test('un bloque de otro tamaño se descarta', () => {
  const { speech, seen } = plain();
  for (let i = 0; i < 50; i += 1) speech.push(Buffer.alloc(BLOCK + 2, 20));
  assert.equal(seen.starts, 0);
});

test('quien sigue hablando antes de que acabe la pausa no parte la frase', () => {
  const { speech, seen } = plain();
  feed(speech, 10, loud);
  feed(speech, 40, quiet);
  feed(speech, 10, loud);
  feed(speech, 59, quiet);
  assert.equal(seen.clips.length, 0);
  feed(speech, 1, quiet);
  assert.equal(seen.clips.length, 1);
});

test('una frase que no acaba se corta a los dos minutos y lo que sigue no la reemplaza', () => {
  const { speech, seen } = plain();
  // Habla con respiros de un bloque: así la habitación sigue siendo silenciosa y nada lo toma por ruido de fondo.
  const talk = (n) => { for (let i = 0; i < n; i += 1) speech.push(i % 10 === 9 ? quiet() : loud()); };
  talk(5999);
  assert.equal(seen.clips.length, 0);
  talk(1);
  assert.equal(seen.clips.length, 1);
  assert.equal(decode(seen.clips[0]).readUInt32LE(40), 6000 * BLOCK);
  assert.equal(seen.starts, 1);
  // Lo que diga hasta su próxima pausa pertenece a la frase cortada: ni frase nueva ni otro envío.
  talk(100);
  feed(speech, 60, quiet);
  assert.equal(seen.clips.length, 1);
  assert.equal(seen.starts, 1);
  feed(speech, 10, loud);
  assert.equal(seen.starts, 2);
});

test('un ruido constante pasa a ser la habitación: sube el límite y deja de contar como voz', () => {
  const room = new Room();
  const hum = () => Buffer.alloc(BLOCK, 3); // 0x0303 = 771 por muestra: por encima del límite fijo
  assert.equal(room.loud(hum()), true);
  for (let i = 0; i < 160; i += 1) room.loud(hum());
  assert.ok(room.limit > 380 ** 2);
  assert.equal(room.loud(hum()), false);
  assert.equal(room.loud(loud()), true);
});

test('en una habitación ruidosa la frase igual termina', () => {
  const { speech, seen } = plain();
  const hum = () => Buffer.alloc(BLOCK, 3);
  feed(speech, 400, hum);
  const before = seen.clips.length;
  feed(speech, 20, loud);
  feed(speech, 60, hum);
  assert.equal(seen.clips.length, before + 1);
});

// ---------------------------------------------------------------- el programa de voz (doble)

const ok = (data) => ({ ok: true, json: async () => data, arrayBuffer: async () => new ArrayBuffer(0) });
const healthy = async (url) => ok(url.endsWith('/health') ? { status: 'ok' } : { text: ' Baja la página.', language_probabilities: { es: 0.9 } });
let nextPort = 41000;

function fixture(options = {}) {
  const launched = [];
  const spawn = (program, args, { cwd, stdio, windowsHide }) => {
    const child = new EventEmitter();
    Object.assign(child, {
      program: path.basename(program), args, cwd, stdio, windowsHide,
      stdin: Object.assign(new EventEmitter(), { ended: false, end() { this.ended = true; } }),
      kill() { child.killed = true; },
    });
    launched.push(child);
    if (options.launched) options.launched(child);
    return child;
  };
  const server = new WhisperServer('/voz', { platform: 'win32', request: healthy, port: async () => (nextPort += 1), ...options, spawn });
  return { server, launched };
}

test('el programa de voz es privado de AirPilot y arranca una sola vez', async () => {
  const { server, launched } = fixture();
  const [a, b] = await Promise.all([server.start(), server.start()]);
  assert.equal(a, b);
  assert.equal(await server.start(), a);
  assert.equal(launched.length, 1);
  assert.match(a, /^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{32}$/);
  const { program, args, cwd, stdio, windowsHide } = launched[0];
  assert.equal(program, 'whisper-server.exe');
  assert.equal(args[args.indexOf('--host') + 1], '127.0.0.1');
  assert.ok(a.endsWith(args[args.indexOf('--request-path') + 1]));
  // El modelo va por nombre relativo: una ruta con el nombre de la cuenta puede no abrirse.
  assert.equal(cwd, '/voz');
  assert.equal(args.at(-1), 'ggml-base-q5_1.bin');
  assert.equal(stdio[0], 'pipe');
  assert.equal(windowsHide, true);
  assert.ok(server.inferenceMs >= 0);
  const other = fixture();
  assert.notEqual(new URL(await other.server.start()).pathname, new URL(a).pathname);
});

test('antes de darse por listo transcribe un segundo de silencio', async () => {
  const asked = [];
  const { server } = fixture({ request: async (url, options) => { asked.push([url.replace(/.*\//, ''), options]); return healthy(url); } });
  await server.start();
  assert.deepEqual(asked.map(([name]) => name), ['health', 'inference']);
  const [, options] = asked[1];
  assert.equal(options.method, 'POST');
  assert.equal(options.redirect, 'error');
  const file = options.body.get('file');
  assert.equal(file.size, 44 + 32000);
  assert.equal(options.body.get('response_format'), 'json');
});

test('un procesador que no puede con la versión rápida pasa a la compatible y se queda en ella', async () => {
  const launched = [];
  const hang = (signal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
  const { server } = fixture({
    // La rápida muere con «instrucción no válida» al leer el silencio; la compatible contesta bien.
    request: async (url, options) => {
      if (launched.at(-1).program !== 'whisper-server.exe') return healthy(url);
      if (url.endsWith('/health')) return ok({ status: 'ok' });
      setImmediate(() => launched.at(-1).emit('exit', 0xc000001d));
      return hang(options.signal);
    },
    launched: (child) => launched.push(child),
  });
  await server.start();
  assert.deepEqual(launched.map((child) => child.program), ['whisper-server.exe', 'whisper-server-compat.exe']);
  assert.deepEqual(server.programs, ['whisper-server-compat.exe']);
  assert.equal(launched[0].killed, true);
  // Si luego se cae, vuelve a arrancar la compatible, no la rápida.
  launched[1].emit('exit', 1);
  await server.start();
  assert.equal(launched[2].program, 'whisper-server-compat.exe');
});

test('otros fallos reintentan la misma versión tres veces y se rinden', async () => {
  const { server, launched } = fixture({
    request: () => new Promise(() => {}),
    launched: (child) => setImmediate(() => child.emit('exit', 1)),
  });
  await assert.rejects(server.start(), /terminó con 1/);
  assert.deepEqual(launched.map((child) => child.program), ['whisper-server.exe', 'whisper-server.exe', 'whisper-server.exe']);
  assert.equal(server.url, null);
});

test('un programa que no contesta se detiene en vez de dejar colgada la voz', async () => {
  const { server, launched } = fixture({ timeout: 30, request: async () => ({ ok: false }) });
  await assert.rejects(server.start(), { name: 'TimeoutError' });
  assert.equal(launched.length, 1);
  assert.equal(launched[0].killed, true);
});

test('cerrar AirPilot detiene el programa, incluso mientras arranca', async () => {
  const { server, launched } = fixture({ request: () => new Promise(() => {}) });
  const starting = server.start();
  await tick();
  await tick();
  assert.equal(launched.length, 1);
  server.close();
  assert.equal(launched[0].killed, true);
  assert.equal(launched[0].stdin.ended, true);
  launched[0].emit('exit', null);
  await assert.rejects(starting);
  await assert.rejects(server.start(), /cerrando/);
  assert.equal(launched.length, 1);
});

test('si el programa se cae después, la siguiente petición lo arranca de nuevo', async () => {
  const { server, launched } = fixture();
  const first = await server.start();
  launched[0].emit('exit', 1);
  assert.equal(server.url, null);
  const second = await server.start();
  assert.equal(launched.length, 2);
  assert.notEqual(first, second);
});

test('sin los archivos en la carpeta, la escucha no está disponible', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'airpilot-voz-'));
  try {
    const server = new WhisperServer(dir, { platform: 'win32' });
    assert.equal(server.available(), false);
    for (const name of files('win32').slice(0, -1)) fs.writeFileSync(path.join(dir, name), '');
    assert.equal(server.available(), false);
    fs.writeFileSync(path.join(dir, 'LICENSE'), '');
    assert.equal(server.available(), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.deepEqual(programs('win32'), ['whisper-server.exe', 'whisper-server-compat.exe']);
  assert.deepEqual(programs('linux'), ['whisper-server']);
});

test('el repositorio no trae el programa de voz ni el modelo', () => {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (['node_modules', '.git', 'dist', 'build'].includes(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/^whisper-server|^ggml-.*\.bin$/.test(entry.name)) found.push(full);
    }
  };
  walk(root);
  assert.deepEqual(found, []);
});

// ---------------------------------------------------------------- pedir el texto de una frase

const clip = wave(Buffer.alloc(BLOCK * 50), RATE);

function reader(answer) {
  const forms = [];
  const { server } = fixture();
  const request = async (url, options) => {
    if (!url.endsWith('/inference')) return healthy(url);
    forms.push(options);
    return answer(forms.length, options);
  };
  return { server, forms, request };
}

test('en español pide una sola lectura, sin traducir y sin pista de palabras', async () => {
  const { server, forms, request } = reader(() => ok({ text: ' Abre   la\ncalculadora. ' }));
  const text = await transcribe(server, clip, { language: 'es', request });
  assert.equal(text, 'Abre la calculadora.');
  assert.equal(forms.length, 1);
  const { body, method, redirect } = forms[0];
  assert.equal(method, 'POST');
  assert.equal(redirect, 'error');
  assert.equal(body.get('language'), 'es');
  assert.equal(body.get('translate'), 'false');
  assert.equal(body.get('temperature'), '0');
  assert.equal(body.get('response_format'), 'json');
  assert.equal(body.get('prompt'), null);
  assert.equal(body.get('file').size, 44 + BLOCK * 50);
});

test('en inglés lleva la pista de nombres, y si Whisper solo la repite no hay texto', async () => {
  const { server, forms, request } = reader((n, options) => ok({ text: n === 1 ? 'Open Chrome' : options.body.get('prompt') }));
  assert.equal(await transcribe(server, clip, { language: 'en', request }), 'Open Chrome');
  assert.match(forms[0].body.get('prompt'), /^Chrome, Gmail/);
  assert.equal(await transcribe(server, clip, { language: 'en', request }), '');
});

test('lo que Whisper inventa para un sonido sin palabras no cuenta como texto', async () => {
  for (const made of ['[BLANK_AUDIO]', '(música)', '♪ la la', 'you', 'Thank you.', 'Thanks for watching!']) {
    const { server, request } = reader(() => ok({ text: made }));
    assert.equal(await transcribe(server, clip, { language: 'es', request }), '', made);
  }
});

test('un idioma que no es español, inglés ni automático se rechaza sin arrancar nada', async () => {
  const { server, launched } = fixture();
  await assert.rejects(transcribe(server, clip, { language: 'fr' }), /idioma/);
  assert.equal(launched.length, 0);
});

test('en automático empieza por el idioma del equipo y solo lee otra vez si era otro', async () => {
  const { server, forms, request } = reader((n) => ok(n === 1
    ? { text: 'Open the browser', language_probabilities: { en: 0.97, es: 0.02 } }
    : { text: 'Open the browser.' }));
  assert.equal(await transcribe(server, clip, { language: 'auto', own: ['es'], request }), 'Open the browser.');
  assert.deepEqual(forms.map(({ body }) => [body.get('language'), body.get('response_format')]), [['es', 'verbose_json'], ['en', 'json']]);
  assert.equal(server.spoken, 'en');
  // La siguiente empieza por el último idioma hablado y no necesita segunda lectura.
  forms.length = 0;
  const again = reader(() => ok({ text: 'Scroll down', language_probabilities: { en: 0.9 } }));
  again.server.spoken = 'en';
  assert.equal(await transcribe(again.server, clip, { language: 'auto', own: ['es'], request: again.request }), 'Scroll down');
  assert.equal(again.forms.length, 1);
});

test('en automático una frase corta en el idioma del equipo le gana a un idioma raro', () => {
  assert.equal(likeliest({ pl: 0.5, es: 0.2, en: 0.1 }, ['es']), 'es');
  assert.equal(likeliest({ pl: 0.5, es: 0.04, en: 0.2 }, ['es']), 'en');
  assert.equal(likeliest({ pl: 0.5, es: 0.2 }, ['en']), 'pl');
  assert.equal(likeliest(undefined, ['es']), null);
});

test('sin cifras de idioma, la segunda lectura va en automático', async () => {
  const { server, forms, request } = reader(() => ok({ text: 'Hola' }));
  assert.equal(await transcribe(server, clip, { language: 'auto', own: ['es'], request }), 'Hola');
  assert.deepEqual(forms.map(({ body }) => body.get('language')), ['es', 'auto']);
  assert.equal(server.spoken, undefined);
});

test('parar entre las dos lecturas termina la petición', async () => {
  const controller = new AbortController();
  const { server, forms, request } = reader(() => { controller.abort(); return ok({ text: 'x', language_probabilities: { en: 1 } }); });
  await assert.rejects(transcribe(server, clip, { language: 'auto', own: ['es'], request, signal: controller.signal }));
  assert.equal(forms.length, 1);
});

test('una petición ya cancelada no manda el sonido', async () => {
  const controller = new AbortController();
  controller.abort();
  const { server, forms, request } = reader(() => ok({ text: 'Hola' }));
  await assert.rejects(transcribe(server, clip, { language: 'es', request, signal: controller.signal }));
  assert.equal(forms.length, 0);
});

test('un fallo del programa se explica en español y no se reenvía el sonido', async () => {
  const bad = reader(() => ({ ok: false }));
  await assert.rejects(transcribe(bad.server, clip, { language: 'es', request: bad.request }), /reconocedor de voz local falló/);
  assert.equal(bad.forms.length, 1);
  const cut = reader(() => { throw TypeError('fetch failed'); });
  await assert.rejects(transcribe(cut.server, clip, { language: 'es', request: cut.request }), /se detuvo de pronto/);
  assert.equal(cut.forms.length, 1);
  const odd = reader(() => ok({ words: [] }));
  await assert.rejects(transcribe(odd.server, clip, { language: 'es', request: odd.request }), /no devolvió texto/);
});

test('en un equipo lento una frase corta pide una ventana corta; en uno rápido, no', async () => {
  const slow = reader(() => ok({ text: 'Hola' }));
  await slow.server.start();
  slow.server.inferenceMs = 900;
  await transcribe(slow.server, clip, { language: 'es', request: slow.request });
  assert.equal(slow.forms[0].body.get('audio_ctx'), '1024');
  const fast = reader(() => ok({ text: 'Hola' }));
  await fast.server.start();
  fast.server.inferenceMs = 100;
  await transcribe(fast.server, clip, { language: 'es', request: fast.request });
  assert.equal(fast.forms[0].body.get('audio_ctx'), null);
  // Un sonido que no es nuestro WAV de 16 kHz no se recorta.
  assert.equal(speechWindow(decode(wave(Buffer.alloc(6400), 24000))), undefined);
  assert.equal(speechWindow(decode(wave(Buffer.alloc(640 * 1500), RATE))), undefined);
});

// ---------------------------------------------------------------- las dos piezas juntas

function listener(recognize, extra = {}) {
  const seen = { starts: 0, partial: [], text: [], missed: [], errors: [], asked: 0 };
  const server = { inferenceMs: 0 };
  const listen = createListener({
    server, language: 'es', own: ['es'],
    transcribe: async (given, audio, options) => {
      seen.asked += 1;
      assert.equal(given, server);
      assert.equal(options.language, 'es');
      assert.match(audio, /^data:audio\/wav;base64,/);
      return recognize(seen.asked, options.signal);
    },
    onStart: () => { seen.starts += 1; },
    onPartial: (text) => seen.partial.push(text),
    onText: (text) => seen.text.push(text),
    onMissed: (brief) => seen.missed.push(brief),
    onError: (message) => seen.errors.push(message),
    ...extra,
  });
  return { listen, seen, server };
}
const settle = async () => { for (let i = 0; i < 6; i += 1) await tick(); };

test('una frase dicha y una pausa dan su texto una sola vez', async () => {
  const { listen, seen } = listener(async () => ' Abre la calculadora ');
  assert.equal(listen.rate, 16000);
  assert.equal(listen.block, 640);
  feed(listen, 20, loud);
  await settle();
  feed(listen, 60, quiet);
  await settle();
  assert.deepEqual(seen.text, ['Abre la calculadora']);
  assert.equal(seen.starts, 1);
  assert.deepEqual(seen.errors, []);
  feed(listen, 100, quiet);
  await settle();
  assert.equal(seen.text.length, 1);
});

test('mientras la persona habla llega lo oído hasta ahora', async () => {
  const { listen, seen } = listener(async (n) => 'parte ' + n);
  feed(listen, 20, loud);
  await settle();
  assert.deepEqual(seen.partial, ['parte 1']);
  assert.deepEqual(seen.text, []);
});

test('la lectura adelantada en la pausa se reutiliza: no se pide dos veces la misma frase', async () => {
  const { listen, seen } = listener(async () => 'Baja la página');
  feed(listen, 8, loud);
  // A los 6 bloques de silencio se adelanta una lectura.
  feed(listen, 6, quiet);
  await settle();
  const asked = seen.asked;
  assert.ok(asked >= 1);
  feed(listen, 54, quiet);
  await settle();
  assert.deepEqual(seen.text, ['Baja la página']);
  assert.equal(seen.asked, asked);
});

test('un ruido sin palabras avisa de que no hubo frase, y no es un error', async () => {
  const { listen, seen } = listener(async () => '');
  feed(listen, 6, loud);
  feed(listen, 60, quiet);
  await settle();
  assert.deepEqual(seen.text, []);
  assert.deepEqual(seen.missed, [true]);
  assert.deepEqual(seen.errors, []);
});

test('un fallo del reconocedor se cuenta una vez y la escucha sigue', async () => {
  let fail = true;
  const { listen, seen } = listener(async () => { if (fail) throw Error('La voz se detuvo de pronto. Inténtalo otra vez.'); return 'Hola'; });
  feed(listen, 20, loud);
  feed(listen, 60, quiet);
  await settle();
  assert.deepEqual(seen.errors, ['La voz se detuvo de pronto. Inténtalo otra vez.']);
  fail = false;
  feed(listen, 20, loud);
  feed(listen, 60, quiet);
  await settle();
  assert.deepEqual(seen.text, ['Hola']);
});

test('con una tarea en marcha, un ruido no la interrumpe', async () => {
  const { listen, seen } = listener(async () => '', { working: () => true });
  feed(listen, 20, loud);
  await settle();
  feed(listen, 60, quiet);
  await settle();
  assert.equal(seen.starts, 0);
  assert.deepEqual(seen.text, []);
  assert.equal(listen.unclear, false);
});

test('con una tarea en marcha, unas palabras sí la interrumpen en cuanto se reconocen', async () => {
  const { listen, seen } = listener(async () => 'para', { working: () => true });
  feed(listen, 12, loud);
  assert.equal(seen.starts, 0);
  assert.equal(listen.unclear, true);
  feed(listen, 8, loud);
  await settle();
  assert.equal(seen.starts, 1);
  feed(listen, 60, quiet);
  await settle();
  assert.deepEqual(seen.text, ['para']);
});

test('apagar la escucha cancela la lectura en curso y no avisa de nada más', async () => {
  const signals = [];
  const { listen, seen } = listener((n, signal) => new Promise((resolve, reject) => {
    signals.push(signal);
    signal.addEventListener('abort', () => reject(signal.reason));
  }));
  feed(listen, 20, loud);
  feed(listen, 60, quiet);
  await settle();
  assert.ok(signals.length >= 1);
  listen.stop();
  await settle();
  assert.ok(signals.every((signal) => signal.aborted));
  const { asked, starts } = seen;
  feed(listen, 20, loud);
  feed(listen, 60, quiet);
  await settle();
  assert.deepEqual([seen.asked, seen.starts, listen.unclear], [asked, starts, false]);
  assert.deepEqual([seen.text, seen.errors, seen.missed], [[], [], []]);
});

test('el texto llega limpio y con tope de 500 caracteres', async () => {
  const { listen, seen } = listener(async () => 'a\u0000b\n' + 'x'.repeat(900));
  feed(listen, 20, loud);
  feed(listen, 60, quiet);
  await settle();
  assert.equal(seen.text[0].length, 500);
  assert.ok(seen.text[0].startsWith('a b x'));
});

test('un idioma no admitido no arma la escucha', () => {
  assert.throws(() => createListener({ server: {}, language: 'fr' }), /Idioma/);
});

test('estos módulos no abren el micrófono ni salen de este equipo', () => {
  for (const name of ['live_speech.js', 'live_whisper.js', 'live_listen.js']) {
    const source = fs.readFileSync(path.join(root, 'lib', name), 'utf8');
    assert.doesNotMatch(source, /getUserMedia|mediaDevices|https:\/\//, name);
  }
  const source = fs.readFileSync(path.join(root, 'lib', 'live_whisper.js'), 'utf8');
  assert.match(source, /'http:\/\/127\.0\.0\.1:'/);
  assert.equal((source.match(/http:\/\//g) || []).length, 1);
});

// ---------------------------------------------------------------- el hilo que arma los bloques en la ventana

function worklet() {
  const posted = [];
  let Registered = null;
  let name = '';
  class AudioWorkletProcessor { constructor() { this.port = { postMessage: (data, transfer) => posted.push({ data, transfer }) }; } }
  vm.runInNewContext(fs.readFileSync(path.join(root, 'live_audio.js'), 'utf8'), {
    AudioWorkletProcessor, registerProcessor: (given, Class) => { name = given; Registered = Class; }, Int16Array, Math,
  });
  return { processor: new Registered(), posted, name };
}

test('el hilo de sonido entrega bloques de 20 ms en enteros de 16 bits, aunque el sonido llegue en trozos de otro tamaño', () => {
  const { processor, posted, name } = worklet();
  assert.equal(name, 'airpilot-blocks');
  const chunk = (value) => [[new Float32Array(128).fill(value)]];
  assert.equal(processor.process(chunk(0.5)), true);
  assert.equal(processor.process(chunk(0.5)), true);
  assert.equal(posted.length, 0);
  processor.process(chunk(0.5)); // 384 muestras: sale un bloque de 320 y quedan 64
  assert.equal(posted.length, 1);
  assert.equal(posted[0].data.byteLength, BLOCK);
  assert.equal(posted[0].transfer.length, 1);
  assert.equal(posted[0].transfer[0], posted[0].data);
  assert.ok(new Int16Array(posted[0].data).every((sample) => sample === 16383));
  processor.process(chunk(-0.5));
  processor.process(chunk(-0.5)); // 64 + 256 = 320: el segundo bloque, con las 64 primeras del trozo anterior
  assert.equal(posted.length, 2);
  const second = new Int16Array(posted[1].data);
  assert.equal(second[0], 16383);
  assert.equal(second[63], 16383);
  assert.equal(second[64], -16384);
  assert.equal(second[319], -16384);
  // El tercero empieza de cero: no arrastra muestras del anterior ni llega antes de tiempo.
  processor.process(chunk(0.25));
  processor.process(chunk(0.25));
  assert.equal(posted.length, 2, '256 muestras todavía no son un bloque');
  processor.process(chunk(0.25));
  assert.equal(posted.length, 3);
  assert.ok(new Int16Array(posted[2].data).every((sample) => sample === 8191));
  // El bloque sirve tal cual al cortador de frases.
  assert.equal(isLoud(Buffer.from(posted[1].data)), true);
});

test('el hilo de sonido recorta lo que se sale de escala y sigue vivo sin entrada', () => {
  const { processor, posted } = worklet();
  assert.equal(processor.process([]), true);
  assert.equal(processor.process([[]]), true);
  const wild = new Float32Array(320);
  wild[0] = 7; wild[1] = -7; wild[2] = 1; wild[3] = -1;
  processor.process([[wild]]);
  assert.deepEqual(Array.from(new Int16Array(posted[0].data).slice(0, 5)), [32767, -32768, 32767, -32768, 0]);
});
