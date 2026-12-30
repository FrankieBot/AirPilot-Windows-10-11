'use strict';
/**
 * Une las dos piezas de la escucha de corrido de AirPilot Live: el cortador de frases (lib/live_speech.js) y el
 * reconocedor local (lib/live_whisper.js). Recibe bloques de sonido y avisa con texto: lo que va oyendo mientras
 * la persona habla, la frase terminada, o que no hubo palabras. No decide qué se hace con ese texto.
 *
 * La forma de enlazarlas (leer mientras se habla, reutilizar la lectura adelantada al terminar la frase y
 * retener un sonido oído en medio de una tarea hasta saber si eran palabras) sigue a Opensky 0.9.17
 * (app/local-vision.js, commit a1515a1), MIT: Copyright (c) 2026 Saad Kamal and Opensky contributors.
 * El aviso completo está en THIRD_PARTY_NOTICES.md.
 *
 * Aquí no se abre ningún micrófono ni se lanza nada: el sonido llega por `push` y el reconocedor es el que se
 * le pase.
 */

const { Speech } = require('./live_speech');
const whisper = require('./live_whisper');

const RATE = 16000;
/** Bytes de un bloque de 20 ms a 16 kHz, 16 bits, un canal. */
const BLOCK = RATE / 25;
const MAX_TEXT = 500;

function clean(value) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

/**
 * @param {object} deps
 *   server     el WhisperServer (o un doble con start() e inferenceMs)
 *   language   'es', 'en' o 'auto'
 *   own        idiomas del equipo, para desempatar en automático
 *   working    () => boolean: si Live tiene una instrucción en marcha
 *   onStart    () => void: empezó una frase (o unas palabras interrumpen la tarea en marcha)
 *   onPartial  (texto) => void: lo oído hasta ahora
 *   onText     (texto) => void: la frase terminada
 *   onMissed   (breve) => void: hubo sonido pero no palabras; `breve` si fue un ruido corto
 *   onError    (mensaje) => void
 *   transcribe para pruebas; por defecto el de live_whisper
 */
function createListener(deps) {
  const {
    server, language = 'auto', own = [], working = () => false,
    onStart = () => {}, onPartial = () => {}, onText = () => {}, onMissed = () => {}, onError = () => {},
    transcribe = whisper.transcribe,
  } = deps || {};
  if (!whisper.LANGUAGES.includes(language)) throw Error('Idioma de escucha no admitido.');
  let stopped = false;
  let turn = null;
  const recognize = (audio, signal) => transcribe(server, audio, { signal, language, own });

  function begin() {
    // Una frase nueva deja atrás la lectura de la anterior.
    if (turn) turn.abort();
    turn = null;
    if (!stopped) onStart();
  }
  function submit(audio, pending) {
    const controller = new AbortController();
    turn = controller;
    speech.transcript(audio, controller.signal, pending).then((text) => {
      if (stopped || controller.signal.aborted) return;
      const line = clean(text);
      if (line) onText(line);
      else onMissed(!!(pending && pending.brief));
    }, (error) => {
      if (stopped || controller.signal.aborted) return;
      onError(clean(error && error.message) || 'El reconocedor de voz falló.');
    }).finally(() => { if (turn === controller) turn = null; });
  }

  const speech = new Speech(begin, submit, undefined, RATE, () => !stopped && !!working(),
    (every) => whisper.canPreviewSpeech(server, every));
  speech.useLocalTranscription(recognize, (text) => { if (!stopped) { const line = clean(text); if (line) onPartial(line); } });

  return {
    rate: RATE,
    block: BLOCK,
    /** Un bloque de 20 ms. Los de otro tamaño se descartan. */
    push(bytes) { if (!stopped) speech.push(bytes); },
    /** Si hay un sonido retenido del que aún no se sabe si eran palabras: Live no debe empezar otro paso. */
    get unclear() { return !stopped && speech.unclear; },
    /** Olvida lo que estaba oyendo y cancela las lecturas en curso. Se puede seguir usando. */
    reset() { speech.reset(); if (turn) turn.abort(); turn = null; },
    /** Apaga la escucha para siempre: no vuelve a avisar de nada. */
    stop() { stopped = true; speech.reset(); if (turn) turn.abort(); turn = null; },
  };
}

module.exports = { createListener, RATE, BLOCK };
