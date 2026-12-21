'use strict';
/**
 * Tope de consumo de AirPilot Live. Cuenta las consultas enviadas al modelo en
 * la última hora y en el último día. AirPilot no puede leer el cupo real de la
 * suscripción, así que estos topes son propios y los fija la persona.
 */

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const DEFAULT_LIMITS = Object.freeze({ perHour: 40, perDay: 200 });
const MAX_LIMITS = Object.freeze({ perHour: 500, perDay: 2000 });

function limit(value, name) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < 1) return DEFAULT_LIMITS[name];
  return Math.min(n, MAX_LIMITS[name]);
}

function sanitizeLimits(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return { perHour: limit(source.perHour, 'perHour'), perDay: limit(source.perDay, 'perDay') };
}

/** deps: now() en ms, read() devuelve el texto guardado o null, write(texto), limits() devuelve los topes vigentes. */
function createBudget(deps) {
  let stamps = [];
  let halfAckAt = 0;

  try {
    const stored = JSON.parse(deps.read());
    if (stored && !Array.isArray(stored) && Array.isArray(stored.stamps)) {
      const latest = deps.now() + 60 * 1000;
      stamps = stored.stamps.filter((t) => typeof t === 'number' && Number.isFinite(t) && t <= latest).sort((a, b) => a - b);
      if (typeof stored.halfAckAt === 'number' && Number.isFinite(stored.halfAckAt) && stored.halfAckAt <= latest) halfAckAt = stored.halfAckAt;
    }
  } catch { /* sin historial utilizable: se empieza en cero */ }

  function save() {
    try { deps.write(JSON.stringify({ version: 1, stamps: stamps, halfAckAt: halfAckAt })); } catch { /* el conteo sigue en memoria */ }
  }

  function usage() {
    const now = deps.now();
    const limits = sanitizeLimits(deps.limits());
    stamps = stamps.filter((t) => t > now - DAY).slice(-MAX_LIMITS.perDay);
    return {
      hour: { used: stamps.filter((t) => t > now - HOUR).length, limit: limits.perHour },
      day: { used: stamps.length, limit: limits.perDay }
    };
  }

  function check() {
    const now = deps.now();
    const state = usage();
    const result = { ok: true, hour: state.hour, day: state.day };
    if (state.day.used >= state.day.limit) {
      const frees = stamps[stamps.length - state.day.limit];
      return Object.assign(result, { ok: false, scope: 'day', waitMs: Math.max(0, frees + DAY - now) });
    }
    if (state.hour.used >= state.hour.limit) {
      const recent = stamps.filter((t) => t > now - HOUR);
      const frees = recent[recent.length - state.hour.limit];
      return Object.assign(result, { ok: false, scope: 'hour', waitMs: Math.max(0, frees + HOUR - now) });
    }
    return result;
  }

  function record() {
    stamps.push(deps.now());
    usage();
    save();
  }

  function needsHalfCheck() {
    const state = usage();
    if (halfAckAt > deps.now() - DAY) return false;
    return state.day.used >= state.day.limit / 2;
  }

  function ackHalf() {
    halfAckAt = deps.now();
    save();
  }

  return { check, record, usage, needsHalfCheck, ackHalf };
}

function duration(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return minutes < 60 ? minutes + ' min' : Math.ceil(minutes / 60) + ' h';
}

/** Mensaje para la persona cuando check() no deja consultar. */
function explain(result) {
  const window = result.scope === 'day' ? result.day.limit + ' consultas por día' : result.hour.limit + ' consultas por hora';
  return 'Llegaste a tu tope de ' + window + '. La próxima se libera en ' + duration(result.waitMs) + '. Puedes cambiar el tope en los ajustes de AirPilot Live.';
}

module.exports = { createBudget, sanitizeLimits, explain, DEFAULT_LIMITS };
