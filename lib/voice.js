'use strict';

// Dictado de AirPilot Live: arma la llamada a scripts/listen.ps1 y traduce su respuesta.
// El guion contesta una sola línea JSON; aquí no se abre el micrófono ni se lanza nada.

const LANGUAGES = ['es', 'en', 'auto'];
const MAX_TEXT = 500;
const MAX_DETAIL = 200;
const SURE = 0.6;

function normalizeLanguage(value) {
  return LANGUAGES.includes(value) ? value : 'es';
}

function listenArgs(file, options = {}) {
  const args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', String(file),
    '-Language', normalizeLanguage(options.language)];
  if (options.check) args.push('-Check');
  return args;
}

function clean(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function languageName(tag) {
  const base = String(tag || '').toLowerCase();
  if (base.startsWith('es')) return 'español';
  if (base.startsWith('en')) return 'inglés';
  return '';
}

function listeningText(language) {
  const name = languageName(language);
  return name ? 'Escuchando… habla en ' + name : 'Escuchando…';
}

function lastObject(stdout) {
  const lines = String(stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (lines[index][0] !== '{') continue;
    try {
      const data = JSON.parse(lines[index]);
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch { /* la línea no era JSON; sigue buscando */ }
  }
  return null;
}

function tags(value) {
  return Array.isArray(value) ? value.map((item) => clean(item, 20)).filter(Boolean).slice(0, 20) : [];
}

function failure(code, error) {
  return { ok: false, code, error };
}

/** Lo que devuelve un dictado que la persona detuvo mientras escuchaba: sin frase, y sin ser un fallo que explicar. */
function stopped() {
  return failure('stopped', 'Detuviste el dictado.');
}

function broken(detail) {
  const text = clean(detail, MAX_DETAIL);
  return failure('error', text ? 'El dictado falló: ' + text : 'El dictado no devolvió una respuesta que se pueda leer.');
}

function explain(data) {
  const spoken = languageName(data.language);
  if (data.code === 'muted') {
    const device = clean(data.device, 120);
    return failure('muted', 'El micrófono predeterminado de Windows' + (device ? ' («' + device + '»)' : '') +
      ' está silenciado. Quítale el silencio en el panel de sonido (Win+R, mmsys.cpl, pestaña Grabar) y vuelve a pulsar el micrófono.');
  }
  if (data.code === 'no_device') {
    return failure('no_device', 'Windows no tiene un micrófono predeterminado activo. Conecta uno o escógelo en el panel de sonido (Win+R, mmsys.cpl, pestaña Grabar).');
  }
  if (data.code === 'no_recognizer') {
    const installed = tags(data.installed);
    if (!installed.length) return failure('no_recognizer', 'Windows no tiene ningún reconocedor de voz de escritorio instalado, así que el dictado no puede funcionar en este equipo.');
    const wanted = languageName(data.wanted) || 'ese idioma';
    const english = installed.some((tag) => tag.toLowerCase().startsWith('en')) && languageName(data.wanted) !== 'inglés';
    return failure('no_recognizer', 'Windows no tiene instalado un reconocedor de voz en ' + wanted + ' (instalados: ' + installed.join(', ') + ').' +
      (english ? ' Mientras tanto puedes dictar en inglés: cambia «Dictado» a English.' : ''));
  }
  if (data.code === 'no_speech') {
    return failure('no_speech', 'No oí ninguna frase.' + (spoken ? ' Habla en ' + spoken + ' justo después de pulsar el micrófono.' : ' Habla justo después de pulsar el micrófono.'));
  }
  if (data.code === 'no_signal') {
    return failure('no_signal', 'El micrófono no envió sonido mientras escuchaba. Puede estar silenciado en el propio aparato o en su programa, o Windows está usando otro micrófono.');
  }
  return broken(data.detail || data.code);
}

function interpret(stdout, stderr) {
  const data = lastObject(stdout);
  if (!data) return broken(stderr);
  if (data.ok !== true) return explain(data);
  if (data.check === true) {
    return {
      ok: true, check: true, found: typeof data.found === 'boolean' ? data.found : null,
      device: clean(data.device, 120), muted: data.muted === true,
      volume: Number.isFinite(data.volume) ? Math.max(0, Math.min(100, Math.round(data.volume))) : 0,
      recognizers: tags(data.recognizers), language: clean(data.language, 20),
    };
  }
  if (typeof data.text !== 'string') return broken(stderr);
  const text = clean(data.text, MAX_TEXT);
  if (!text) return explain({ code: 'no_speech', language: data.language });
  return { ok: true, text, language: clean(data.language, 20), review: !(typeof data.confidence === 'number' && data.confidence >= SURE) };
}

/** Aviso para mostrar antes de dictar, a partir de una comprobación (-Check). Cadena vacía si no hay nada que avisar. */
function checkWarning(check, language) {
  if (!check || check.ok !== true || check.check !== true) return '';
  if (check.found === false) return explain({ code: 'no_device' }).error;
  if (check.found === true && check.muted) return explain({ code: 'muted', device: check.device }).error;
  if (!check.language) return explain({ code: 'no_recognizer', wanted: normalizeLanguage(language), installed: check.recognizers }).error;
  return '';
}

module.exports = { listenArgs, interpret, stopped, checkWarning, normalizeLanguage, listeningText, languageName, LANGUAGES };
