// Órdenes que AirPilot Live resuelve sin consultar al modelo. Solo la gramática: qué frases cuentan y cuáles no.
// Lo que hace cada orden dentro de Live se prueba en tests/live-loop.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const orders = require('../lib/live_orders.js');

test('solo existen tres órdenes locales, y ninguna toca otra aplicación', () => {
  assert.deepEqual(orders.ORDERS, ['stop', 'clear', 'guide']);
});

test('detener se reconoce en español y en inglés', () => {
  for (const said of ['detente', 'Detente', 'detén', 'deten', 'detener', 'para', 'párate', 'alto', 'basta', 'cancela', 'cancelar', 'no sigas', 'stop', 'STOP', 'cancel', 'halt']) {
    assert.equal(orders.parse(said), 'stop', said);
  }
});

test('borrar las marcas se reconoce con sus variantes', () => {
  for (const said of ['borra las marcas', 'borrar marcas', 'limpia las marcas', 'quita las anotaciones', 'borra los dibujos',
    'borra todas las marcas', 'limpia tus marcas', 'clear the marks', 'clear annotations', 'remove the annotations', 'erase the drawings', 'clear all marks']) {
    assert.equal(orders.parse(said), 'clear', said);
  }
});

test('pasar a «Solo guía» se reconoce con sus variantes', () => {
  for (const said of ['solo guía', 'sólo guía', 'solo guia', 'modo guía', 'modo solo guía', 'cambia a solo guía', 'pon solo guía', 'guide only', 'guide mode', 'switch to guide only']) {
    assert.equal(orders.parse(said), 'guide', said);
  }
});

test('ninguna frase vuelve a poner el modo «Actuar»: eso se escoge a mano', () => {
  for (const said of ['modo actuar', 'actúa', 'actuar', 'cambia a actuar', 'act mode', 'act', 'vuelve a actuar']) {
    assert.equal(orders.parse(said), null, said);
  }
});

test('la puntuación, las mayúsculas y los espacios de más no cambian la orden', () => {
  assert.equal(orders.parse('  ¡Detente!  '), 'stop');
  assert.equal(orders.parse('Borra   las\tmarcas.'), 'clear');
  assert.equal(orders.parse('«Solo guía»'), 'guide');
  assert.equal(orders.parse('¿Stop?'), 'stop');
});

test('las palabras de cortesía alrededor de la orden se ignoran', () => {
  assert.equal(orders.parse('por favor detente'), 'stop');
  assert.equal(orders.parse('detente, por favor'), 'stop');
  assert.equal(orders.parse('Oye, AirPilot, para ya'), 'stop');
  assert.equal(orders.parse('ok, borra las marcas, gracias'), 'clear');
  assert.equal(orders.parse('please stop now'), 'stop');
  assert.equal(orders.parse('okay solo guía porfa'), 'guide');
  assert.equal(orders.parse('ya basta'), 'stop');
  assert.equal(orders.parse('ya, detente ya'), 'stop');
  assert.equal(orders.parse('AirPilot, oye, detente'), 'stop'); // varias seguidas, en cualquier orden
});

test('una frase que contiene una orden y algo más va al modelo, no se resuelve aquí', () => {
  for (const said of ['para el video', 'detente cuando termines de copiar', 'borra las marcas del documento', 'solo guía para exportar el video',
    'stop the music', 'clear the marks in the spreadsheet', 'abre el menú y detente', 'no sigas ese enlace', 'pon alto el volumen',
    'cancela la suscripción', 'basta con eso, ahora guarda']) {
    assert.equal(orders.parse(said), null, said);
  }
});

test('la cortesía solo se quita como palabra entera, nunca del principio o del final de otra palabra', () => {
  for (const said of ['okdetente', 'yapara', 'detenteya', 'stopnow', 'oyealto']) {
    assert.equal(orders.parse(said), null, said);
  }
});

test('la cortesía sola, el texto vacío y lo que no es texto no son órdenes', () => {
  for (const said of ['', '   ', 'por favor', 'gracias', 'oye airpilot', 'ya', '¡!', null, undefined, 42, {}, ['detente']]) {
    assert.equal(orders.parse(said), null, String(said));
  }
});

test('un texto largo no se examina: no puede ser una orden corta', () => {
  assert.equal(orders.parse('detente ' + 'por favor '.repeat(40)), null);
  assert.equal(orders.parse('x'.repeat(5000)), null);
});

test('las palabras de verbos y objetos de un idioma no se mezclan con las del otro', () => {
  for (const said of ['borra the marks', 'clear las marcas', 'remove las anotaciones', 'limpia annotations']) {
    assert.equal(orders.parse(said), null, said);
  }
});

test('borrar algo que no son las marcas de AirPilot va al modelo', () => {
  for (const said of ['borra el texto', 'borra todo', 'limpia la pantalla', 'limpia pantalla', 'borra pantalla', 'quita la ventana', 'clear the screen', 'clear screen', 'remove the file', 'borra']) {
    assert.equal(orders.parse(said), null, said);
  }
});
