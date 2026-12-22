'use strict';
/**
 * Permiso de la persona antes de una acción delicada: una pregunta a la vez,
 * F8 reservada solo mientras se espera, con vencimiento. No importa Electron.
 *
 * deps: show(vista | null), registerKey(tecla, alPulsar) -> boolean,
 * unregisterKey(tecla), setTimer(fn, ms), clearTimer(id).
 * ask() responde 'allow', 'deny', 'timeout' o 'stopped'; solo 'allow' permite.
 */

const CONFIRM_KEY = 'F8';
const KINDS = ['action', 'takeover', 'budget', 'screen', 'watch'];
const DEFAULT_SECONDS = 16;

function line(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function block(value, max) {
  return String(value == null ? '' : value).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, '').slice(0, max);
}

function seconds(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? Math.max(5, Math.min(60, n)) : DEFAULT_SECONDS;
}

function createConfirm(deps) {
  const setTimer = deps.setTimer || setTimeout;
  const clearTimer = deps.clearTimer || clearTimeout;
  let pending = null;
  let counter = 0;

  function settle(answer) {
    const current = pending;
    if (!current) return false;
    pending = null;
    clearTimer(current.timer);
    if (current.key) {
      try { deps.unregisterKey(CONFIRM_KEY); } catch { /* ya estaba libre */ }
    }
    if (current.signal) current.signal.removeEventListener('abort', current.onAbort);
    deps.show(null);
    current.resolve(answer);
    return true;
  }

  function answer(id, allow) {
    if (!pending || pending.id !== id) return false;
    return settle(allow === true ? 'allow' : 'deny');
  }

  function ask(request, signal) {
    if (signal && signal.aborted) return Promise.resolve('stopped');
    settle('deny');
    const source = request && typeof request === 'object' ? request : {};
    return new Promise((resolve) => {
      const id = ++counter;
      const entry = { id: id, resolve: resolve, signal: signal || null, key: false, timer: null, onAbort: () => { if (pending === entry) settle('stopped'); } };
      pending = entry;
      try { entry.key = deps.registerKey(CONFIRM_KEY, () => { answer(id, true); }) === true; } catch { entry.key = false; }
      const wait = seconds(source.seconds);
      entry.timer = setTimer(() => { if (pending === entry) settle('timeout'); }, wait * 1000);
      if (signal) signal.addEventListener('abort', entry.onAbort, { once: true });
      deps.show({
        id: id,
        kind: KINDS.includes(source.kind) ? source.kind : 'action',
        title: line(source.title, 120),
        reason: line(source.reason, 300),
        detail: block(source.detail, 600),
        seconds: wait,
        key: entry.key
      });
    });
  }

  return { ask: ask, answer: answer, pending: () => Boolean(pending) };
}

module.exports = { createConfirm, CONFIRM_KEY };
