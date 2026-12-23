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

/**
 * deps: now() en ms, read() devuelve el texto guardado o null, write(texto), limits() devuelve los topes vigentes.
 * Lleva dos conteos con los mismos topes: el de las suscripciones, que es el propio objeto, y `local`, el de
 * los modelos que corren en el equipo. Una consulta local no gasta el tope de la suscripción, ni al revés.
 */
function createBudget(deps) {
  let stored = null;
  try { stored = JSON.parse(deps.read()); } catch { /* sin historial utilizable: se empieza en cero */ }
  const latest = deps.now() + 60 * 1000;

  function load(source) {
    const state = { stamps: [], halfAckAt: 0 };
    if (source && typeof source === 'object' && !Array.isArray(source) && Array.isArray(source.stamps)) {
      state.stamps = source.stamps.filter((t) => typeof t === 'number' && Number.isFinite(t) && t <= latest).sort((a, b) => a - b);
      if (typeof source.halfAckAt === 'number' && Number.isFinite(source.halfAckAt) && source.halfAckAt <= latest) state.halfAckAt = source.halfAckAt;
    }
    return state;
  }

  const subscription = load(stored);
  const local = load(stored && typeof stored === 'object' ? stored.local : null);

  function save() {
    try {
      // Un archivo anterior, sin `local`, se lee igual: la versión no cambia.
      deps.write(JSON.stringify({ version: 1, stamps: subscription.stamps, halfAckAt: subscription.halfAckAt,
        local: { stamps: local.stamps, halfAckAt: local.halfAckAt } }));
    } catch { /* el conteo sigue en memoria */ }
  }

  function counter(state) {
    function usage() {
      const now = deps.now();
      const limits = sanitizeLimits(deps.limits());
      state.stamps = state.stamps.filter((t) => t > now - DAY).slice(-MAX_LIMITS.perDay);
      return {
        hour: { used: state.stamps.filter((t) => t > now - HOUR).length, limit: limits.perHour },
        day: { used: state.stamps.length, limit: limits.perDay }
      };
    }

    function check() {
      const now = deps.now();
      const current = usage();
      const result = { ok: true, hour: current.hour, day: current.day };
      if (current.day.used >= current.day.limit) {
        const frees = state.stamps[state.stamps.length - current.day.limit];
        return Object.assign(result, { ok: false, scope: 'day', waitMs: Math.max(0, frees + DAY - now) });
      }
      if (current.hour.used >= current.hour.limit) {
        const recent = state.stamps.filter((t) => t > now - HOUR);
        const frees = recent[recent.length - current.hour.limit];
        return Object.assign(result, { ok: false, scope: 'hour', waitMs: Math.max(0, frees + HOUR - now) });
      }
      return result;
    }

    function record() {
      state.stamps.push(deps.now());
      usage();
      save();
    }

    function needsHalfCheck() {
      const current = usage();
      if (state.halfAckAt > deps.now() - DAY) return false;
      return current.day.used >= current.day.limit / 2;
    }

    function ackHalf() {
      state.halfAckAt = deps.now();
      save();
    }

    return { check, record, usage, needsHalfCheck, ackHalf };
  }

  return Object.assign(counter(subscription), { local: counter(local) });
}

function duration(ms) {
  const minutes = Math.max(1, Math.ceil(ms / 60000));
  return minutes < 60 ? minutes + ' min' : Math.ceil(minutes / 60) + ' h';
}

/** Mensaje para la persona cuando check() no deja consultar. `kind` es 'local' para el conteo de los modelos locales. */
function explain(result, kind) {
  const day = result.scope === 'day';
  const limit = day ? result.day.limit : result.hour.limit;
  const asks = limit === 1 ? (kind === 'local' ? ' consulta local' : ' consulta') : (kind === 'local' ? ' consultas locales' : ' consultas');
  const window = limit + asks + (day ? ' por día' : ' por hora');
  return 'Llegaste a tu tope de ' + window + '. La próxima se libera en ' + duration(result.waitMs) + '. Puedes cambiar el tope en los ajustes de AirPilot Live.';
}

module.exports = { createBudget, sanitizeLimits, explain, DEFAULT_LIMITS };
