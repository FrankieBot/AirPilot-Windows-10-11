'use strict';
/**
 * Órdenes que AirPilot Live resuelve aquí mismo, sin capturar la pantalla ni consultar al modelo.
 * Sin Electron ni E/S: solo decide si un texto es una de esas órdenes.
 *
 * La lista es corta y cerrada a propósito. Las tres órdenes detienen, borran lo que dibujó AirPilot
 * o le quitan permiso para actuar: ninguna toca otra aplicación ni le da más alcance a AirPilot.
 * Por eso no existe una frase que vuelva al modo «Actuar»: eso se escoge a mano en la ventana.
 *
 * Solo cuenta la frase entera. «Para el video» o «borra las marcas del documento» son instrucciones
 * corrientes y van al modelo; ante la duda, una frase no es una orden. «pantalla N» es otra orden
 * local, más antigua, y vive en live_screens.js.
 */

const ORDERS = ['stop', 'clear', 'guide'];
const MAX_LENGTH = 80; // una orden corta no necesita más; lo más largo no se examina

const STOP = ['detente', 'deten', 'detener', 'para', 'parate', 'alto', 'basta', 'cancela', 'cancelar', 'no sigas', 'stop', 'cancel', 'halt'];
const GUIDE = ['solo guia', 'modo guia', 'modo solo guia', 'cambia a solo guia', 'pon solo guia', 'guide only', 'guide mode', 'switch to guide only'];
// Borrar las marcas: verbo, determinante opcional y nombre, sin mezclar idiomas.
const CLEAR = [
  { verbs: ['borra', 'borrar', 'limpia', 'limpiar', 'quita', 'quitar'], some: ['', 'las', 'los', 'tus', 'todas las', 'todos los'], things: ['marcas', 'anotaciones', 'dibujos'] },
  { verbs: ['clear', 'remove', 'erase'], some: ['', 'the', 'your', 'all', 'all the'], things: ['marks', 'annotations', 'drawings'] }
];
// Cortesía que puede rodear a la orden. Sola no es una orden.
const BEFORE = ['por favor', 'porfa', 'please', 'oye', 'hey', 'okay', 'ok', 'ya', 'air pilot', 'airpilot'];
const AFTER = ['por favor', 'porfa', 'please', 'ahora mismo', 'ahora', 'ya', 'gracias', 'right now', 'now', 'thanks', 'air pilot', 'airpilot'];

const PHRASES = new Map();
for (const phrase of STOP) PHRASES.set(phrase, 'stop');
for (const phrase of GUIDE) PHRASES.set(phrase, 'guide');
for (const group of CLEAR) {
  for (const verb of group.verbs) {
    for (const some of group.some) {
      for (const thing of group.things) PHRASES.set([verb, some, thing].filter(Boolean).join(' '), 'clear');
    }
  }
}

/** Minúsculas, sin acentos ni puntuación y con un solo espacio entre palabras. */
function plain(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Quita la cortesía del principio y del final, palabra entera por palabra entera. */
function bare(words) {
  let text = words;
  for (let again = true; again;) {
    again = false;
    for (const word of BEFORE) {
      if (text === word || text.startsWith(word + ' ')) { text = text.slice(word.length).trim(); again = true; }
    }
    for (const word of AFTER) {
      if (text === word || text.endsWith(' ' + word)) { text = text.slice(0, text.length - word.length).trim(); again = true; }
    }
  }
  return text;
}

/** 'stop', 'clear' o 'guide' si el texto entero es una de las órdenes locales; si no, null y el texto va al modelo. */
function parse(text) {
  if (typeof text !== 'string' || text.length > MAX_LENGTH) return null;
  return PHRASES.get(bare(plain(text))) || null;
}

module.exports = { ORDERS, parse };
