'use strict';
/**
 * Traza de una instrucción de AirPilot Live: qué modelo se pidió, cuánto tardó cada consulta, cuántas
 * consultas costó y qué acciones se quedaron sin llegar al equipo. Sin Electron ni E/S.
 *
 * No guarda nada de lo que se escribió, se vio o se contestó. Solo lleva cuentas, duraciones y nombres
 * de listas cerradas: de una acción lee su tipo, de una respuesta del ejecutor si pasó y su código, y de
 * una pregunta si se concedió. Vive en memoria mientras dura la instrucción y sale una sola vez, como un
 * aviso para la ventana; no se escribe en ningún archivo.
 *
 * El modelo y el esfuerzo son los pedidos en los ajustes, no los que el proveedor sirvió. Las consultas
 * son la cuenta propia de AirPilot, no el consumo real del plan.
 */

const local = require('./live_local');

const MODEL = /^[A-Za-z0-9._:-]{1,64}$/;
const LOCAL_MODEL = /^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,149}$/; // los nombres que admite un servidor local, que llevan barra
const EFFORTS = ['low', 'medium', 'high', 'max'];
// 'ended': una observación que terminó sin que la detuvieran. 'joined': le pasó el relevo a una instrucción que se le sumó.
const OUTCOMES = ['complete', 'limit', 'review', 'stopped', 'ended', 'joined'];
const INPUT = new Set(['move', 'click', 'type', 'key', 'scroll']);            // llegan al ratón o al teclado
const LOCAL = new Set(['annotate', 'annotations_clear', 'wait']);             // se resuelven dentro de AirPilot
const PANEL = new Set(['panel', 'panel_remove']);                             // notas en la capa: tampoco tocan el equipo
const CODES = ['focus', 'self', 'own', 'review'];                             // negativas que el ejecutor explica
const WHY = { focus: 'ventana activa', self: 'AirPilot era la ventana activa', own: 'punto sobre AirPilot', review: 'ventana delicada', other: 'otro motivo' };
const WATCHED = ['ask', 'capture', 'glance', 'act', 'confirm'];
const LISTED = 8; // hasta cuántas consultas se enumeran sus tiempos; una observación hace muchas más

const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
const some = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const listed = (parts) => (parts.length > 1 ? parts.slice(0, -1).join(', ') + ' y ' + parts[parts.length - 1] : parts.join(''));
/** Segundos con un decimal y coma, sin pasar por decimales binarios. */
function seconds(ms) {
  const tenths = Math.round(count(Math.round(Number(ms))) / 100);
  return Math.floor(tenths / 10) + ',' + (tenths % 10) + ' s';
}

/** La línea que ve la persona. Se arma solo con los datos del informe; con datos incompletos no falla. */
function describe(report) {
  const data = report && typeof report === 'object' ? report : {};
  const asks = Array.isArray(data.asks) ? data.asks : [];
  const model = data.model && typeof data.model === 'object' ? data.model : {};
  const actions = data.actions && typeof data.actions === 'object' ? data.actions : {};
  const refused = actions.refused && typeof actions.refused === 'object' ? actions.refused : {};
  const questions = data.questions && typeof data.questions === 'object' ? data.questions : {};
  const lines = [];

  if (!asks.length) {
    lines.push('Traza: sin consultas al modelo.');
  } else {
    // Un modelo local no tiene esfuerzo que pedir: se dice en qué servidor del equipo corre.
    const who = local.supported(model.provider)
      ? (model.name ? model.name + ' (modelo local en ' + local.label(model.provider) + ', lo pedido)' : 'un modelo local en ' + local.label(model.provider))
      : (model.name || ((model.provider === 'codex' ? 'Codex' : 'Claude Code') + ' con su modelo por defecto')) + ' (esfuerzo ' + (model.effort || 'max') + ', lo pedido)';
    const silent = asks.filter((ask) => !ask || ask.result !== 'answer').length;
    const times = asks.map((ask) => count(Math.round(Number(ask && ask.ms))));
    lines.push('Traza: ' + some(asks.length, 'consulta', 'consultas') + ' a ' + who + ', ' +
      seconds(data.modelMs) + ' en el modelo' +
      (asks.length > LISTED ? ' (de ' + seconds(Math.min(...times)) + ' a ' + seconds(Math.max(...times)) + ' cada una)'
        : asks.length > 1 ? ' (' + listed(times.map(seconds)) + ')' : '') +
      (silent ? '; ' + (asks.length === 1 ? 'quedó' : some(silent, 'quedó', 'quedaron')) + ' sin respuesta' : '') + '.');
  }
  if (count(data.captures) + count(data.glances) > 0) {
    lines.push(some(count(data.captures), 'captura', 'capturas') + ' y ' + some(count(data.glances), 'mirada', 'miradas') + '.');
  }
  if (count(data.skipped)) {
    lines.push(some(count(data.skipped), 'captura no se envió', 'capturas no se enviaron') + ' porque la pantalla no había cambiado.');
  }
  if (count(actions.proposed)) {
    const parts = [some(count(actions.sent), 'enviada', 'enviadas')];
    if (count(actions.partial)) parts.push(count(actions.partial) + ' a medias');
    parts.push(count(actions.unsent) + ' sin enviar');
    const reasons = Object.keys(WHY).filter((code) => count(refused[code])).map((code) => WHY[code] + ': ' + refused[code]);
    const total = Object.keys(WHY).reduce((sum, code) => sum + count(refused[code]), 0);
    lines.push('El modelo pidió ' + some(count(actions.proposed), 'acción', 'acciones') + ' sobre el equipo: ' + listed(parts) +
      (data.mode === 'guide' ? ' (Solo guía no envía ninguna)' : '') +
      (total ? '; el ejecutor rechazó ' + total + ' (' + reasons.join(', ') + ')' : '') + '.');
  }
  if (count(actions.local)) lines.push(some(count(actions.local), 'marca o espera', 'marcas o esperas') + '.');
  if (count(actions.panels)) lines.push(some(count(actions.panels), 'panel escrito o quitado', 'paneles escritos o quitados') + '.');
  if (count(actions.invalid)) lines.push(some(count(actions.invalid), 'acción no válida', 'acciones no válidas') + '.');
  if (count(questions.asked)) {
    lines.push(some(count(questions.asked), 'permiso pedido', 'permisos pedidos') + ', ' + some(count(questions.allowed), 'concedido', 'concedidos') + ', ' +
      seconds(questions.waitMs) + ' de espera.');
  }
  lines.push('Duración total: ' + seconds(data.ms) + '.');
  return lines.join(' ');
}

/**
 * Empieza la traza de una instrucción. `settings` son los ajustes con los que arranca: proveedor, modelo,
 * esfuerzo y modo; `now`, el reloj (el del sistema si no se da).
 */
function createTrace(settings) {
  const options = settings && typeof settings === 'object' ? settings : {};
  const now = typeof options.now === 'function' ? options.now : Date.now;
  let last = 0;
  /** El reloj, sin sorpresas: si falla o no da un número, vale la última lectura buena. */
  const clock = () => {
    let value = NaN;
    try { value = Number(now()); } catch { /* sin reloj: no hay duración que anotar */ }
    if (Number.isFinite(value)) last = value;
    return last;
  };
  const since = (from) => Math.max(0, Math.round(clock() - from));

  const started = clock();
  const asks = [];
  const tally = { captures: 0, glances: 0, skipped: 0, asked: 0, allowed: 0, waitMs: 0, proposed: 0, local: 0, panels: 0, invalid: 0, sent: 0, partial: 0 };
  const refused = { focus: 0, self: 0, own: 0, review: 0, other: 0 };
  let closed = null;

  const notes = {
    ask: (ms, failed, value) => { asks.push({ ms: ms, result: failed ? 'failed' : typeof value === 'string' ? 'answer' : 'none' }); },
    capture: () => { tally.captures += 1; },
    glance: () => { tally.glances += 1; },
    act: (ms, failed, value) => {
      if (!failed && value && value.ok === true) { tally.sent += 1; return; }
      refused[!failed && value && CODES.includes(value.code) ? value.code : 'other'] += 1;
      if (!failed && value && Number(value.count) > 0) tally.partial += 1; // de un texto de varias líneas, algo sí llegó
    },
    confirm: (ms, failed, value) => {
      tally.asked += 1;
      tally.waitMs += ms;
      if (!failed && value === 'allow') tally.allowed += 1;
    }
  };

  /**
   * Las mismas funciones del bucle, medidas: reciben y devuelven exactamente lo mismo, y un fallo sigue
   * siendo el mismo fallo. Solo envuelve las que existen.
   */
  function watch(deps) {
    const io = {};
    if (!deps || typeof deps !== 'object') return io;
    for (const name of WATCHED) {
      if (typeof deps[name] !== 'function') continue;
      io[name] = async (...args) => {
        const from = clock();
        let value;
        let failed = true;
        try {
          value = await deps[name](...args);
          failed = false;
          return value;
        } finally {
          // La traza es contabilidad: una respuesta rara le cuesta una cuenta, nunca la llamada.
          try { notes[name](since(from), failed, value); } catch { /* sin anotar */ }
        }
      };
    }
    return io;
  }

  /** Lo que el modelo pidió en un paso. De cada acción solo se lee el tipo. */
  function proposed(actions) {
    if (!Array.isArray(actions)) return;
    for (const action of actions) {
      const kind = action && typeof action === 'object' ? action.t : null;
      if (INPUT.has(kind)) tally.proposed += 1;
      else if (LOCAL.has(kind)) tally.local += 1;
      else if (PANEL.has(kind)) tally.panels += 1;
      else tally.invalid += 1;
    }
  }

  /** Al observar: una captura que no se envió porque la pantalla no había cambiado desde la anterior. */
  function skipped() {
    tally.skipped += 1;
  }

  /** Cierra la traza y devuelve el aviso para la ventana. Lo que se anote después ya no sale: el informe es una copia. */
  function report(outcome) {
    if (closed) return closed;
    const onDevice = local.supported(options.provider);
    const data = {
      type: 'trace',
      outcome: OUTCOMES.includes(outcome) ? outcome : 'review',
      ms: since(started),
      model: {
        provider: onDevice ? options.provider : (options.provider === 'codex' ? 'codex' : 'claude'),
        name: typeof options.model === 'string' && (onDevice ? LOCAL_MODEL : MODEL).test(options.model) ? options.model : '',
        effort: EFFORTS.includes(options.effort) ? options.effort : 'max'
      },
      mode: options.mode === 'guide' ? 'guide' : 'act',
      asks: asks.slice(),
      modelMs: asks.reduce((sum, ask) => sum + ask.ms, 0),
      captures: tally.captures,
      glances: tally.glances,
      skipped: tally.skipped,
      questions: { asked: tally.asked, allowed: tally.allowed, waitMs: tally.waitMs },
      actions: {
        proposed: tally.proposed, local: tally.local, panels: tally.panels, invalid: tally.invalid, sent: tally.sent, partial: tally.partial,
        unsent: Math.max(0, tally.proposed - tally.sent - tally.partial),
        refused: Object.assign({}, refused)
      }
    };
    data.text = describe(data);
    closed = data;
    return closed;
  }

  return { watch, proposed, skipped, report };
}

module.exports = { createTrace, describe };
