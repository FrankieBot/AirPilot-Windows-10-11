import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const subs = require('../lib/subscriptions.js');

test('codex lee el mensaje final del agente', () => {
  const raw = [
    JSON.stringify({ type: 'thread.started' }),
    JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Hola desde Codex' } }),
    JSON.stringify({ type: 'turn.completed' })
  ].join('\n');
  assert.equal(subs.readCodex(raw), 'Hola desde Codex');
});

test('codex exige turn.completed', () => {
  const raw = JSON.stringify({ type: 'item.completed', item: { type: 'agent_message', text: 'Incompleto' } });
  assert.throws(() => subs.readCodex(raw), /respuesta válida/);
});

test('claude lee el resultado y confirma el modelo pedido', () => {
  const raw = [
    JSON.stringify({ type: 'system', subtype: 'init' }),
    JSON.stringify({
      type: 'result', is_error: false, subtype: 'success', result: 'Hola desde Claude',
      modelUsage: { 'claude-opus-5-5': { inputTokens: 10 } }
    })
  ].join('\n');
  assert.equal(subs.readClaude(raw, 'claude-opus-5-5'), 'Hola desde Claude');
  assert.throws(() => subs.readClaude(raw, 'claude-fable-5-2'), /no confirmó el modelo/);
});

test('claude rechaza resultados con error', () => {
  const raw = JSON.stringify({ type: 'result', is_error: true, subtype: 'error', result: '429 rate limit' });
  assert.throws(() => subs.readClaude(raw, 'claude-opus-5-5'), /Límite de uso/);
});

test('los fallos se traducen a mensajes claros', () => {
  assert.throws(() => subs.failure('429 Too Many Requests'), /Límite de uso/);
  assert.throws(() => subs.failure('401 unauthorized'), /rechazó el acceso/);
  assert.throws(() => subs.failure('otra cosa'), /Falló la consulta/);
});

test('el prompt incluye la conversación y el último turno', () => {
  const prompt = subs.buildPrompt([
    { role: 'user', content: 'Hola' },
    { role: 'assistant', content: '¿En qué ayudo?' },
    { role: 'user', content: 'Hazme un resumen' }
  ]);
  assert.match(prompt, /\[Persona\]: Hola/);
  assert.match(prompt, /\[AirPilot\]: ¿En qué ayudo\?/);
  assert.match(prompt, /Hazme un resumen/);
});

test('rutas candidatas de codex incluyen el paquete npm de usuario', () => {
  const paths = subs.candidatePaths('codex');
  assert.ok(paths.some((p) => p.endsWith('codex.exe')));
  assert.ok(paths.some((p) => p.includes('codex-win32-x64')));
});

test('el entorno del cliente no hereda claves de API', () => {
  const env = subs.environment();
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.ANTHROPIC_API_KEY, undefined);
  assert.equal(env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC, '1');
});
