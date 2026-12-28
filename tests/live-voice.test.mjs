import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const voice = require('../lib/voice.js');
const line = (data) => JSON.stringify(data) + '\r\n';

test('arma los argumentos de PowerShell sin perfil ni interacción', () => {
  assert.deepEqual(voice.listenArgs('C:\\app\\listen.ps1', { language: 'es' }),
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', 'C:\\app\\listen.ps1', '-Language', 'es']);
  assert.deepEqual(voice.listenArgs('listen.ps1', { language: 'en', check: true }).slice(-3), ['-Language', 'en', '-Check']);
});

test('un idioma desconocido vuelve a español y nunca llega a la línea de órdenes', () => {
  assert.equal(voice.normalizeLanguage('en'), 'en');
  assert.equal(voice.normalizeLanguage('auto'), 'auto');
  for (const bad of [undefined, null, '', 'fr', 'es; calc', 7]) assert.equal(voice.normalizeLanguage(bad), 'es');
  assert.deepEqual(voice.listenArgs('listen.ps1', { language: 'es -Command calc' }).slice(-2), ['-Language', 'es']);
});

test('entrega la frase reconocida y su idioma', () => {
  const result = voice.interpret(line({ ok: true, text: 'abre el bloc de notas', confidence: 0.91, language: 'es-MX' }), '');
  assert.deepEqual(result, { ok: true, text: 'abre el bloc de notas', language: 'es-MX', review: false });
});

test('con poca confianza pide revisar la frase antes de enviarla', () => {
  const result = voice.interpret(line({ ok: true, text: 'borra el archivo', confidence: 0.41, language: 'es-ES' }), '');
  assert.equal(result.ok, true);
  assert.equal(result.review, true);
});

test('sin dato de confianza también pide revisar', () => {
  assert.equal(voice.interpret(line({ ok: true, text: 'hola', language: 'es-ES' }), '').review, true);
});

test('recupera acentos escapados y limpia la frase', () => {
  const raw = '{"ok":true,"text":"  abre la  canci\\u00f3n\\u0007 \\n ' + 'x'.repeat(700) + '","confidence":0.9,"language":"es-ES"}\n';
  const result = voice.interpret(raw, '');
  assert.ok(result.text.startsWith('abre la canción x'));
  assert.equal(result.text.length, 500);
});

test('toma la última línea JSON aunque PowerShell imprima otra cosa antes', () => {
  const out = 'WARNING: algo\r\n' + line({ ok: true, text: 'hola', confidence: 0.8, language: 'en-US' }) + '\r\n';
  assert.equal(voice.interpret(out, '').text, 'hola');
});

test('explica que el micrófono predeterminado está silenciado y cuál es', () => {
  const result = voice.interpret(line({ ok: false, code: 'muted', device: 'Microphone (Cámara USB)' }), '');
  assert.equal(result.ok, false);
  assert.equal(result.code, 'muted');
  assert.match(result.error, /silenciado/);
  assert.match(result.error, /Microphone \(Cámara USB\)/);
  assert.match(result.error, /mmsys\.cpl/);
});

test('explica que no hay micrófono predeterminado', () => {
  const result = voice.interpret(line({ ok: false, code: 'no_device' }), '');
  assert.equal(result.code, 'no_device');
  assert.match(result.error, /micrófono/);
});

test('explica que falta el reconocedor en español y dice cuáles hay', () => {
  const result = voice.interpret(line({ ok: false, code: 'no_recognizer', wanted: 'es', installed: ['en-US'] }), '');
  assert.equal(result.code, 'no_recognizer');
  assert.match(result.error, /español/);
  assert.match(result.error, /en-US/);
  assert.match(result.error, /English/);
});

test('explica que Windows no tiene ningún reconocedor', () => {
  const result = voice.interpret(line({ ok: false, code: 'no_recognizer', wanted: 'auto', installed: [] }), '');
  assert.match(result.error, /ningún reconocedor/);
});

test('distingue no haber oído una frase de no recibir sonido', () => {
  const quiet = voice.interpret(line({ ok: false, code: 'no_speech', language: 'es-ES' }), '');
  const dead = voice.interpret(line({ ok: false, code: 'no_signal', language: 'es-ES' }), '');
  assert.match(quiet.error, /español/);
  assert.match(dead.error, /no envió sonido/);
  assert.notEqual(quiet.error, dead.error);
});

test('una frase vacía cuenta como no haber oído nada', () => {
  assert.equal(voice.interpret(line({ ok: true, text: '   ', confidence: 0.9, language: 'en-US' }), '').code, 'no_speech');
});

test('muestra el detalle de un fallo sin caracteres de control ni textos enormes', () => {
  const result = voice.interpret(line({ ok: false, code: 'error', detail: 'Acceso\u0000 denegado ' + 'y'.repeat(900) }), '');
  assert.equal(result.code, 'error');
  assert.match(result.error, /Acceso denegado/);
  assert.ok(result.error.length < 260);
});

test('una salida que no se entiende no se toma por dictado', () => {
  for (const out of ['', 'abre el bloc de notas', '{"ok":true}', '[1,2]', '{roto']) {
    const result = voice.interpret(out, 'Add-Type : error CS0246');
    assert.equal(result.ok, false, out);
    assert.equal(result.code, 'error');
    assert.match(result.error, /CS0246/);
  }
});

test('un código desconocido se informa como fallo', () => {
  assert.equal(voice.interpret(line({ ok: false, code: 'raro' }), '').code, 'error');
});

test('resume la comprobación sin abrir el micrófono', () => {
  const result = voice.interpret(line({ ok: true, check: true, found: true, device: 'Mic', muted: true, volume: 100, recognizers: ['en-US'], language: null, helper: null }), '');
  assert.deepEqual(result, { ok: true, check: true, found: true, device: 'Mic', muted: true, volume: 100, recognizers: ['en-US'], language: '' });
});

test('si no se pudo leer el micrófono, la comprobación lo deja como desconocido', () => {
  const result = voice.interpret(line({ ok: true, check: true, found: null, device: null, muted: false, volume: -1, recognizers: ['en-US'], language: 'en-US', helper: 'CS0246' }), '');
  assert.equal(result.found, null);
  assert.equal(voice.checkWarning(result), '');
});

test('la comprobación avisa del micrófono silenciado antes de dictar', () => {
  const check = { ok: true, check: true, found: true, device: 'Mic de prueba', muted: true, volume: 100, recognizers: ['es-ES'], language: 'es-ES' };
  assert.match(voice.checkWarning(check, 'es'), /Mic de prueba.*silenciado/);
});

test('la comprobación avisa cuando no hay micrófono', () => {
  const check = { ok: true, check: true, found: false, device: '', muted: false, volume: 0, recognizers: ['es-ES'], language: 'es-ES' };
  assert.match(voice.checkWarning(check, 'es'), /no tiene un micrófono/);
});

test('la comprobación avisa cuando falta el reconocedor del idioma elegido', () => {
  const check = { ok: true, check: true, found: true, device: 'Mic', muted: false, volume: 80, recognizers: ['en-US'], language: '' };
  assert.match(voice.checkWarning(check, 'es'), /español.*en-US/);
});

test('la comprobación calla cuando todo está en orden o no se pudo comprobar', () => {
  const fine = { ok: true, check: true, found: true, device: 'Mic', muted: false, volume: 80, recognizers: ['es-ES'], language: 'es-ES' };
  assert.equal(voice.checkWarning(fine, 'es'), '');
  assert.equal(voice.checkWarning({ ok: false, code: 'error', error: 'x' }, 'es'), '');
  assert.equal(voice.checkWarning(null, 'es'), '');
});

test('dice en qué idioma hay que hablar', () => {
  assert.match(voice.listeningText('es'), /español/);
  assert.match(voice.listeningText('en'), /inglés/);
  assert.doesNotMatch(voice.listeningText('auto'), /inglés|español/);
});

test('el guion de dictado es ASCII y ya no fija el inglés', () => {
  const script = readFileSync(new URL('../scripts/listen.ps1', import.meta.url), 'utf8');
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(script), 'PowerShell 5.1 lee mal un guion con caracteres fuera de ASCII');
  assert.doesNotMatch(script, /CultureInfo\]::new\('en-US'\)/);
  for (const code of ['muted', 'no_device', 'no_recognizer', 'no_speech', 'no_signal', 'error']) assert.ok(script.includes("'" + code + "'"), code);
  assert.match(script, /\[switch\]\$Check/);
  assert.match(script, /found = /);
});

test('un dictado que la persona detuvo no trae frase ni se confunde con un fallo', () => {
  assert.deepEqual(voice.stopped(), { ok: false, code: 'stopped', error: 'Detuviste el dictado.' });
});
