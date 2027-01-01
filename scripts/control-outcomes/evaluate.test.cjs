'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluate } = require('./evaluate.cjs');
const start = { valid: true, context: 'A', target: 'casilla', geometry: 'lugar1', state: false };
const end = { ...start, state: true };
test('objetivo positivo y negativo', () => {
  assert.equal(evaluate(true, start, [end]), 'observado');
  assert.equal(evaluate(false, end, [start]), 'observado');
});

test('una única lectura adicional, sin otra pulsación', () => {
  assert.equal(evaluate(true, start, [start, end]), 'observado');
  assert.equal(evaluate(true, start, [start, start, end]), 'sin_cambio');
});

test('el estado previo no prueba una acción', () => {
  assert.equal(evaluate(true, end, [end]), 'revisar');
  assert.equal(evaluate(false, start, [start]), 'revisar');
});

test('objetivo o lectura ilegibles requieren revisión', () => {
  for (const value of [null, undefined, 0, 1, 'false']) {
    assert.equal(evaluate(value, start, [end]), 'revisar');
    assert.equal(evaluate(true, {...start, state: value}, [end]), 'revisar');
    assert.equal(evaluate(true, start, [{...end, state: value}]), 'revisar');
  }
  assert.equal(evaluate(true, start, []), 'revisar');
  assert.equal(evaluate(true, start, [null, end]), 'revisar');
});
for (const [key, value] of [['context', 'B'], ['target', 'otra'], ['geometry', 'lugar2'], ['valid', false]]) {
  test('se pierde la continuidad de ' + key, () => {
    assert.equal(evaluate(true, start, [{...end, [key]: value}, end]), 'revisar');
    assert.equal(evaluate(true, start, [start, {...end, [key]: value}]), 'revisar');
  });
}
test('identidad incompleta o sin contexto', () => {
  for (const key of ['context', 'target', 'geometry']) {
    const missing = { ...start };
    delete missing[key];
    assert.equal(evaluate(true, missing, [{...missing, state: true}]), 'revisar');
    assert.equal(evaluate(true, {...start, [key]: ''}, [{...end, [key]: ''}]), 'revisar');
  }
});
