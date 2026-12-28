'use strict';
/**
 * Reconocedor de voz local para AirPilot Live: arranca el programa `whisper-server` (de whisper.cpp) que vaya
 * dentro del instalador, solo en este equipo (127.0.0.1, puerto al azar y ruta secreta), comprueba que funciona
 * antes de usarlo y le pide el texto de cada frase en español, en inglés o en el idioma que detecte.
 *
 * Portado de Opensky 0.9.17 (app/whisper.js y la función `transcribe` de app/local-services.js, commit a1515a1),
 * bajo licencia MIT: Copyright (c) 2026 Saad Kamal and Opensky contributors. El aviso completo está en
 * THIRD_PARTY_NOTICES.md. De allí vienen, casi sin tocar: el arranque con tres intentos, el paso a la versión
 * compatible cuando el procesador no puede con la rápida, la comprobación con un segundo de silencio, el cierre
 * al cerrar la tubería, y la lectura con plazo, ventana corta en equipos lentos e idioma automático en dos pasos.
 * Cambios de AirPilot: solo hay servidor empaquetado (no se habla con uno aparte), los idiomas son español,
 * inglés y automático, los mensajes van en español y no se portó la versión para Windows en ARM.
 *
 * Este archivo no trae ni descarga el programa ni el modelo: si no están en la carpeta, `available()` dice que no
 * y la escucha de corrido queda apagada. Aquí no se abre ningún micrófono.
 */

const childProcess = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { existsSync } = require('node:fs');
const { createServer } = require('node:net');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { wave } = require('./live_speech');

// El guion que arme el instalador tendrá que dejar estos archivos; el modelo se comprueba contra esta huella.
const model = 'ggml-base-q5_1.bin';
const modelDigest = '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898';
const LANGUAGES = ['es', 'en', 'auto'];

function programs(platform) {
  return platform === 'win32' ? ['whisper-server.exe', 'whisper-server-compat.exe'] : ['whisper-server'];
}
const files = (platform) => [...programs(platform), model, 'LICENSE'];
const illegalInstruction = 0xc000001d;
const CLOSING = 'AirPilot se está cerrando.';

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// Runs a packaged server for as long as AirPilot is open. It starts on first
// use, and a later request restarts it if it has stopped.
class PackagedServer {
  constructor(dir, {
    platform = process.platform,
    list = programs(platform),
    spawn = childProcess.spawn,
    request = fetch,
    timeout = 60000,
    port = freePort,
  } = {}) {
    Object.assign(this, { dir, platform, spawn, request, timeout, port });
    this.programs = list;
  }
  // The folder it runs in.
  folder() {
    return this.dir;
  }
  // Resolves to the address of a server that has already proved it works.
  start() {
    if (this.closed) return Promise.reject(Error(CLOSING));
    if (this.url) return Promise.resolve(this.url);
    this.starting ??= this.launch().finally(() => (this.starting = null));
    return this.starting;
  }
  async launch() {
    let failure;
    for (let attempt = 0; attempt < 3 && !this.closed; attempt++) {
      try {
        return await this.open(this.programs[0]);
      } catch (error) {
        failure = error;
        // It already had a full minute. Don't keep someone waiting for three.
        if (error.name === 'TimeoutError') break;
        // This PC can't run the faster build. Stay on the compatible one.
        if (error.code === illegalInstruction && this.programs.length > 1) this.programs = this.programs.slice(1);
      }
    }
    throw failure ?? Error(CLOSING);
  }
  async open(program) {
    const port = await this.port();
    if (this.closed) throw Error(CLOSING);
    // Web pages can send requests to a local port, so the path is a secret.
    const path = '/' + randomBytes(16).toString('hex');
    const url = 'http://127.0.0.1:' + port + path;
    const child = this.spawn(join(this.dir, program), this.args(port, path), {
      cwd: this.folder(),
      windowsHide: true,
      // The server exits when this pipe closes, even if AirPilot crashes.
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    this.child = child;
    const controller = new AbortController();
    const exited = new Promise((_, reject) => {
      const end = (error) => {
        if (this.child === child) this.child = this.url = null;
        reject(error);
        controller.abort();
      };
      child.once('error', end);
      child.once('exit', (code) => end(Object.assign(Error(program + ' terminó con ' + code + '.'), { code })));
    });
    exited.catch(() => {});
    child.stdin?.on('error', () => {});
    try {
      await Promise.race([exited, this.check(url, controller.signal)]);
    } catch (error) {
      // A crash can break the connection before its exit code arrives. Wait a
      // moment for the code, since it decides which build to try next.
      let cause = error;
      if (this.child === child && error.name !== 'TimeoutError') {
        await Promise.race([
          exited.catch((exit) => (cause = exit)),
          delay(500, undefined, { signal: controller.signal }).catch(() => {}),
        ]);
      }
      controller.abort();
      child.kill();
      if (this.child === child) this.child = null;
      throw cause;
    }
    if (this.child !== child) throw Error('El reconocedor de voz se detuvo.');
    return (this.url = url);
  }
  async check(url, stopped) {
    const signal = AbortSignal.any([stopped, AbortSignal.timeout(this.timeout)]);
    const options = { redirect: 'error', signal };
    for (;;) {
      const res = await this.request(url + '/health', options).catch(() => {});
      signal.throwIfAborted();
      if (res?.ok && (await res.json().catch(() => {}))?.status === 'ok') break;
      await delay(50, undefined, { signal }).catch(() => signal.throwIfAborted());
    }
    await this.warm(url, options);
  }
  close() {
    this.closed = true;
    this.url = null;
    this.child?.stdin?.end();
    this.child?.kill();
    this.child = null;
  }
}

class WhisperServer extends PackagedServer {
  available() {
    return files(this.platform).every((name) => existsSync(join(this.dir, name)));
  }
  args(port, path) {
    // Use a relative model path. The server can't open one that contains
    // characters outside the Windows code page, like some account names.
    return ['--host', '127.0.0.1', '--port', String(port), '--request-path', path, '--model', model];
  }
  async warm(url, options) {
    // Transcribe silence once. This finds an unsupported processor on Windows
    // before anyone speaks.
    const form = new FormData();
    const silence = wave(Buffer.alloc(32000), 16000).split(',')[1];
    form.append('file', new Blob([Buffer.from(silence, 'base64')], { type: 'audio/wav' }), 'silence.wav');
    form.append('response_format', 'json');
    const started = performance.now();
    const res = await this.request(url + '/inference', { ...options, method: 'POST', body: form });
    if (!res.ok) throw Error('Whisper contestó ' + res.status + '.');
    await res.arrayBuffer();
    this.inferenceMs = performance.now() - started;
  }
}

/** Si el equipo da para leer mientras la persona habla: lo que tardó la última lectura cabe en el intervalo. */
function canPreviewSpeech(server, intervalMs) {
  return (server?.inferenceMs ?? 0) < intervalMs;
}

// Whisper reads speech in parts of 30 seconds. Each part gets this long.
const whisperTimeout = 30000;
const parts = (audio) => (audio.length > 44 ? Math.ceil((audio.length - 44) / (audio.readUInt32LE(28) * 30)) || 1 : 1);

// Whisper normally encodes up to 30 seconds, even for a short command.
// Keep the whole clip plus at least 512 positions of padding on slower
// machines. Only shorten the bundled server's window for our mono PCM16.
function speechWindow(audio) {
  if (
    audio.length <= 44 ||
    audio.toString('latin1', 0, 4) !== 'RIFF' ||
    audio.toString('latin1', 8, 16) !== 'WAVEfmt ' ||
    audio.readUInt32LE(16) !== 16 ||
    audio.readUInt16LE(20) !== 1 ||
    audio.readUInt16LE(22) !== 1 ||
    audio.readUInt32LE(24) !== 16000 ||
    audio.readUInt16LE(34) !== 16 ||
    audio.toString('latin1', 36, 40) !== 'data' ||
    audio.readUInt32LE(40) !== audio.length - 44
  ) return undefined;
  // One position per 20 ms at 16 kHz.
  const positions = Math.max(1024, Math.ceil((audio.length - 44) / 640) + 512);
  return positions < 1500 ? String(positions) : undefined;
}

// The small model easily takes a short request for another language: it hears
// Polish in "Abre Chrome". So this computer's own languages count for ten times
// as much, and English for three times, since most apps have English names. On
// an English computer that would drown out every other language.
function likeliest(odds, own = []) {
  const weighed = own.some((token) => token !== 'en');
  const weight = (token) => (!weighed ? 1 : token === 'en' ? 3 : own.includes(token) ? 10 : 1);
  let best = null;
  let most = 0;
  for (const [token, odd] of Object.entries(odds ?? {})) {
    if (odd * weight(token) > most) {
      best = token;
      most = odd * weight(token);
    }
  }
  return best;
}

// Nouns only: an echoed hint must never be an instruction.
const vocabulary = {
  en: 'Chrome, Gmail, Google Docs, Excel, Slack, YouTube, Spotify, browser, tab, window, folder, desktop, spreadsheet, document, calendar, settings, button, workflow.',
};

function timeoutError(error, signal, ms) {
  if (error?.name !== 'TimeoutError' || signal?.aborted) return error;
  return Error('El reconocedor de voz tardó más de ' + ms / 1000 + ' segundos. Prueba con una frase más corta.', { cause: error });
}

/**
 * Convierte una frase (WAV como data URL, la que entrega live_speech) en texto, con el servidor empaquetado.
 * `language` es 'es', 'en' o 'auto'; `own` son los idiomas del equipo ('es', 'en'), para desempatar en automático.
 * Nunca reenvía el mismo sonido por su cuenta tras un fallo.
 */
async function transcribe(server, wav, { signal, language = 'auto', own = [], request = server.request } = {}) {
  if (!LANGUAGES.includes(language)) throw Error('El reconocedor de voz no tiene ese idioma. Escribe la instrucción.');
  // Start the server before the time limit for this clip begins.
  const url = await server.start();
  signal?.throwIfAborted();
  const audio = Buffer.from(String(wav).split(',')[1] || '', 'base64');
  const limit = whisperTimeout * parts(audio);
  const window = server.inferenceMs >= 300 && speechWindow(audio);
  const outer = signal ?? new AbortController().signal;
  async function read(spoken, report) {
    const form = new FormData();
    form.append('file', new Blob([audio], { type: 'audio/wav' }), 'command.wav');
    if (window) form.append('audio_ctx', window);
    form.append('response_format', report ? 'verbose_json' : 'json');
    form.append('temperature', '0');
    form.append('language', spoken);
    form.append('translate', 'false');
    const hint = vocabulary[spoken];
    if (hint) form.append('prompt', hint);
    const requestSignal = AbortSignal.any([outer, AbortSignal.timeout(limit)]);
    const timeout = (error) => {
      if (!outer.aborted && error?.name === 'TimeoutError') server.inferenceMs = limit;
      return timeoutError(error, outer, limit);
    };
    const res = await request(url + '/inference', { method: 'POST', body: form, redirect: 'error', signal: requestSignal })
      .catch((error) => {
        if (error.message === 'fetch failed') throw Error('La voz se detuvo de pronto. Inténtalo otra vez.');
        throw timeout(error);
      });
    if (requestSignal.aborted) throw timeout(requestSignal.reason);
    if (!res.ok) throw Error('El reconocedor de voz local falló.');
    const data = await res.json().catch((error) => {
      if (requestSignal.aborted || error?.name === 'TimeoutError') throw timeout(requestSignal.reason ?? error);
      throw Error('El reconocedor de voz local falló.');
    });
    if (requestSignal.aborted) throw timeout(requestSignal.reason);
    if (typeof data?.text !== 'string') throw Error('El reconocedor de voz no devolvió texto.');
    // A longer request can come back in several lines.
    const trimmed = data.text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
    const bare = trimmed.replace(/[.!?。]+$/u, '').trimEnd();
    // Whisper can make up these for a clip with no words in it, or echo the hint.
    const empty = (hint && hint.replace(/[.。]+$/u, '') === bare) ||
      /^(?:\[.*\]|\(.*\)|♪.*|you|thank you|thanks for watching)$/i.test(bare);
    return { text: empty ? '' : trimmed, odds: data.language_probabilities };
  }
  const started = performance.now();
  let text;
  if (language === 'auto') {
    // Whisper can write one language and say how likely each one is, for the
    // same work as finding the language first. Start with the one that was
    // spoken last, and read again only if it was another.
    const guess = server.spoken ?? own[0] ?? 'en';
    const first = await read(guess, true);
    const spoken = likeliest(first.odds, own);
    text = spoken === guess ? first.text : (await read(spoken ?? 'auto', false)).text;
    if (text && spoken) server.spoken = spoken;
  } else ({ text } = await read(language, false));
  server.inferenceMs = performance.now() - started;
  return text;
}

module.exports = {
  PackagedServer, WhisperServer, transcribe, canPreviewSpeech, likeliest, speechWindow, parts,
  files, programs, model, modelDigest, LANGUAGES,
};
