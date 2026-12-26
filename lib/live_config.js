'use strict';
/** Ajustes de AirPilot Live. merge() devuelve siempre un objeto completo y válido. */
const { sanitizeLimits, DEFAULT_LIMITS } = require('./live_budget');
const { validClaim } = require('./live_screens');
const watch = require('./live_watch');
const local = require('./live_local');

const PACES = Object.freeze([150, 400, 1000]);
const MODEL_CHARS = Object.freeze({ subscription: 80, local: 150 }); // 150 es el largo que admite un servidor local
const DEFAULTS = Object.freeze({
  provider: 'claude',
  model: 'claude-opus-5-5',
  effort: 'max',
  mode: 'act',
  paceMs: 400,
  voiceLanguage: 'es',
  screen: null, // con varias pantallas, la que indicó la persona: { number, layout }
  shield: true, // pedir a Windows que deje las ventanas de AirPilot fuera de las capturas; false = esconder la capa, como antes
  limits: DEFAULT_LIMITS,
  watch: watch.DEFAULTS // observación continua: cada cuántos segundos mira y hasta cuántas consultas o minutos por permiso
});

function apply(target, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return;
  if (patch.provider === 'claude' || patch.provider === 'codex' || local.supported(patch.provider)) target.provider = patch.provider;
  if (typeof patch.model === 'string') target.model = patch.model.trim();
  if (typeof patch.effort === 'string' && patch.effort.trim()) target.effort = patch.effort.trim().slice(0, 20);
  if (patch.mode === 'act' || patch.mode === 'guide') target.mode = patch.mode;
  if (patch.paceMs !== null && PACES.includes(Number(patch.paceMs))) target.paceMs = Number(patch.paceMs);
  if (patch.voiceLanguage === 'es' || patch.voiceLanguage === 'en') target.voiceLanguage = patch.voiceLanguage;
  if (patch.screen === null) target.screen = null;
  else if (validClaim(patch.screen)) target.screen = { number: patch.screen.number, layout: patch.screen.layout.map((m) => m.slice()) };
  if (typeof patch.shield === 'boolean') target.shield = patch.shield;
  if (patch.limits && typeof patch.limits === 'object') target.limits = sanitizeLimits(Object.assign({}, target.limits, patch.limits));
  target.watch = watch.sanitize(patch.watch, target.watch); // lo que no traiga, o traiga mal, queda como estaba
  // Lo que depende del proveedor se ajusta al final, venga de donde venga cada valor.
  const onDevice = local.supported(target.provider);
  target.model = target.model.slice(0, onDevice ? MODEL_CHARS.local : MODEL_CHARS.subscription);
  // Un modelo local solo guía: sus marcas no están medidas, así que no mueve el ratón ni escribe. Al volver a una
  // suscripción el modo no vuelve solo a Actuar: lo elige la persona.
  if (onDevice) target.mode = 'guide';
}

/** Parte de los valores de fábrica, aplica `current` y luego `patch`; lo que no sea válido se ignora. */
function merge(current, patch) {
  const result = Object.assign({}, DEFAULTS, { limits: Object.assign({}, DEFAULT_LIMITS), watch: watch.sanitize() });
  apply(result, current);
  apply(result, patch);
  return result;
}

module.exports = { DEFAULTS, PACES, merge };
