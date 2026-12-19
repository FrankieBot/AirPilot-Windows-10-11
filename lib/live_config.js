'use strict';
/** Ajustes de AirPilot Live. merge() devuelve siempre un objeto completo y válido. */
const { sanitizeLimits, DEFAULT_LIMITS } = require('./live_budget');

const PACES = Object.freeze([150, 400, 1000]);
const DEFAULTS = Object.freeze({
  provider: 'claude',
  model: 'claude-opus-5-5',
  effort: 'max',
  mode: 'act',
  paceMs: 400,
  voiceLanguage: 'es',
  limits: DEFAULT_LIMITS
});

function apply(target, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
  if (patch.provider === 'claude' || patch.provider === 'codex') target.provider = patch.provider;
  if (typeof patch.model === 'string') target.model = patch.model.trim().slice(0, 80);
  if (typeof patch.effort === 'string' && patch.effort.trim()) target.effort = patch.effort.trim().slice(0, 20);
  if (patch.mode === 'act' || patch.mode === 'guide') target.mode = patch.mode;
  if (patch.paceMs !== null && PACES.includes(Number(patch.paceMs))) target.paceMs = Number(patch.paceMs);
  if (patch.voiceLanguage === 'es' || patch.voiceLanguage === 'en') target.voiceLanguage = patch.voiceLanguage;
  if (patch.limits && typeof patch.limits === 'object') target.limits = sanitizeLimits(Object.assign({}, target.limits, patch.limits));
}

/** Parte de los valores de fábrica, aplica `current` y luego `patch`; lo que no sea válido se ignora. */
function merge(current, patch) {
  const result = Object.assign({}, DEFAULTS, { limits: Object.assign({}, DEFAULT_LIMITS) });
  apply(result, current);
  apply(result, patch);
  return result;
}

module.exports = { DEFAULTS, PACES, merge };
