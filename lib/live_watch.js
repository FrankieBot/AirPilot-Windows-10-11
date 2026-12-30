'use strict';
/**
 * Observación continua de AirPilot Live: cada cuánto mira, cuándo vuelve a pedir permiso y qué dice
 * la tarjeta que lo pide. Sin Electron ni E/S; el bucle (lib/live_loop.js) es quien mira y consulta.
 *
 * Observar es enviar capturas a un proveedor sin que la persona escriba nada entre una y otra. Con una
 * suscripción salen del equipo; con un modelo local van a un programa de este equipo, y aun así se pide
 * el mismo permiso, porque sigue siendo capturar la pantalla una y otra vez.
 * Por eso nunca empieza sola: primero la tarjeta dice qué se envía, a quién, cada cuánto y hasta cuándo,
 * y al llegar al tope de consultas o de minutos se vuelve a preguntar. Cada consulta cuenta además en el
 * tope de consumo de siempre (lib/live_budget.js).
 *
 * Los valores de fábrica son un punto de partida sin medir en un equipo real.
 */

const local = require('./live_local');

const DEFAULTS = Object.freeze({ everySec: 20, asks: 30, minutes: 20 });
// Mínimo y máximo de cada ajuste: segundos entre miradas, consultas por permiso y minutos por permiso.
const BOUNDS = Object.freeze({ everySec: Object.freeze([5, 300]), asks: Object.freeze([1, 200]), minutes: Object.freeze([1, 120]) });
const CONSENT_SECONDS = 30; // plazo de la tarjeta: hay más que leer que en un permiso de acción
const MIN_PAUSE_MS = 1000;  // entre una mirada y la siguiente siempre pasa al menos esto, aunque la consulta tardara más
const WHO = { claude: 'Claude, por Claude Code', codex: 'ChatGPT, por Codex' };
/** A quién se enviaría la captura, para completar «enviaría a…». */
function recipient(provider) {
  if (local.supported(provider)) return 'l modelo local ' + local.of(provider) + ', en este equipo';
  return ' ' + (provider === 'codex' ? WHO.codex : WHO.claude);
}
const HOW_TO_STOP = 'Para parar: ■ en AirPilot Live o di «detente».';

/** Un número escrito por una persona o leído de un archivo; lo demás (vacío, nulo, sí o no, listas) no lo es. */
function number(value) {
  if (typeof value === 'string' && value.trim() === '') return NaN;
  if (typeof value !== 'number' && typeof value !== 'string') return NaN;
  return Number(value);
}

function bounded(name, value, fallback) {
  const n = number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(BOUNDS[name][0], Math.min(BOUNDS[name][1], Math.round(n)));
}

/**
 * Los tres ajustes, siempre completos y dentro de sus límites. Lo que `raw` no traiga, o traiga mal,
 * queda como en `current`; y lo que `current` no tenga bien, en el valor de fábrica.
 */
function sanitize(raw, current) {
  const next = raw || {};
  const before = current || {};
  const result = {};
  for (const name of Object.keys(DEFAULTS)) {
    result[name] = bounded(name, next[name], bounded(name, before[name], DEFAULTS[name]));
  }
  return result;
}

/** Qué tope venció: 'asks', 'minutes' o '' si se puede seguir. Sin un reloj fiable solo cuentan las consultas. */
function spent(settings, used, sinceMs, nowMs) {
  const s = sanitize(settings);
  if (Number(used) >= s.asks) return 'asks';
  const elapsed = Number(nowMs) - Number(sinceMs);
  return Number.isFinite(elapsed) && elapsed >= s.minutes * 60000 ? 'minutes' : '';
}

/**
 * Si unos ajustes caben en lo que la persona permitió en la tarjeta: no piden más consultas, ni más minutos, ni
 * capturas más seguidas. Sin saber qué se permitió, no caben.
 */
function covers(permitted, wanted) {
  if (!permitted || typeof permitted !== 'object' || Array.isArray(permitted)) return false;
  const had = sanitize(permitted);
  const now = sanitize(wanted);
  return now.asks <= had.asks && now.minutes <= had.minutes && now.everySec >= had.everySec;
}

/** Milisegundos hasta la mirada siguiente: el intervalo menos lo que tardó la anterior. */
function pause(settings, elapsedMs) {
  const every = sanitize(settings).everySec * 1000;
  const elapsed = Number(elapsedMs);
  if (!Number.isFinite(elapsed) || elapsed <= 0) return every;
  return Math.max(MIN_PAUSE_MS, every - Math.round(elapsed));
}

const asksText = (n) => (n === 1 ? '1 consulta' : n + ' consultas');
const minutesText = (n) => (n === 1 ? '1 minuto' : n + ' minutos');
const whole = (value) => Number.isInteger(value) && value >= 0;

function screenName(screen) {
  const many = screen && typeof screen === 'object' && Number(screen.total) > 1 && whole(screen.number);
  return many ? 'la pantalla ' + screen.number : 'la pantalla';
}

/** El consumo que lleva la persona, tal como lo da live_budget.usage(). Con datos incompletos no da cifras. */
function usageLine(usage, provider) {
  const hour = usage && usage.hour, day = usage && usage.day;
  const onDevice = local.supported(provider); // las consultas locales llevan su propio conteo
  if (!hour || !day || ![hour.used, hour.limit, day.used, day.limit].every(whole)) {
    return 'Cada consulta cuenta en tu tope de ' + (onDevice ? 'consultas locales.' : 'consumo.');
  }
  return 'Cada consulta cuenta en tu tope' + (onDevice ? ' de consultas locales' : '') + ': llevas ' + hour.used + ' de ' + hour.limit + ' en la última hora y ' +
    day.used + ' de ' + day.limit + ' en las últimas 24 horas.';
}

/** La tarjeta que pide permiso para empezar a observar. `options`: { provider, screen: { number, total }, settings, usage }. */
function consent(options) {
  const source = options && typeof options === 'object' ? options : {};
  const s = sanitize(source.settings);
  const where = screenName(source.screen);
  return {
    kind: 'watch',
    title: '¿Sigo mirando ' + where + '?',
    reason: 'Para mantener al día lo que pediste, enviaría a' + recipient(source.provider) + ', una captura de ' + where +
      ' cada ' + s.everySec + ' segundos, solo cuando cambie.',
    detail: [
      'Hasta ' + asksText(s.asks) + ' o ' + minutesText(s.minutes) + '; después te vuelvo a preguntar.',
      usageLine(source.usage, source.provider),
      'Mientras miro no toco el ratón ni el teclado. Veo la pantalla; no oigo el sonido.',
      HOW_TO_STOP
    ].join('\n'),
    seconds: CONSENT_SECONDS
  };
}

/** El aviso de que la observación empezó: lo mismo que se permitió, y cómo pararla. `options`: { screen, settings }. */
function started(options) {
  const source = options && typeof options === 'object' ? options : {};
  const s = sanitize(source.settings);
  return 'Sigo mirando ' + screenName(source.screen) + ': una captura cada ' + s.everySec + ' segundos, solo si cambia, hasta ' +
    asksText(s.asks) + ' o ' + minutesText(s.minutes) + '. La tecla Esc queda libre para tus programas; para parar usa ■ en esta ventana o di «detente».';
}

/** La tarjeta que pregunta si sigue al vencer un tope. `options`: { why: 'asks' | 'minutes', provider, screen, settings, usage }. */
function renewal(options) {
  const source = options && typeof options === 'object' ? options : {};
  const s = sanitize(source.settings);
  const done = source.why === 'minutes'
    ? (s.minutes === 1 ? 'Ya pasó el minuto' : 'Ya pasaron los ' + s.minutes + ' minutos')
    : (s.asks === 1 ? 'Ya hice la consulta' : 'Ya hice las ' + s.asks + ' consultas');
  return {
    kind: 'watch',
    title: '¿Sigo mirando ' + screenName(source.screen) + '?',
    reason: done + ' de esta observación. ¿Sigo, hasta ' + (s.asks === 1 ? 'otra consulta' : 'otras ' + s.asks + ' consultas') +
      ' o ' + minutesText(s.minutes) + '?',
    // Con un modelo local se repite el destino: es la tarjeta que la persona ve cada vez que se renueva el permiso.
    detail: (local.supported(source.provider) ? ['Las capturas siguen yendo a' + recipient(source.provider) + '.'] : [])
      .concat([usageLine(source.usage, source.provider), 'Si no contestas, dejo de mirar y los paneles quedan como están.', HOW_TO_STOP]).join('\n'),
    seconds: CONSENT_SECONDS
  };
}

module.exports = { DEFAULTS, BOUNDS, CONSENT_SECONDS, sanitize, spent, covers, pause, consent, started, renewal };
