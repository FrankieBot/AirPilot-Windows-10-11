'use strict';

// Hipótesis de cierre de un paso. Solo evalúa observaciones ya tomadas.
// La meta la fija el caso de prueba. El resultado del modelo no participa.
// No realiza capturas, pulsaciones ni consultas.
function evaluate(goal, before, observations) {
  if (typeof goal !== 'boolean' || !before || before.valid !== true ||
      ![before.context, before.target, before.geometry].every(s => typeof s === 'string' && s.trim()) ||
      typeof before.state !== 'boolean' || before.state === goal) return 'revisar';
  if (!Array.isArray(observations) || !observations.length) return 'revisar';
  for (const after of observations.slice(0, 2)) {
    if (!after || after.valid !== true || after.context !== before.context ||
        after.target !== before.target || after.geometry !== before.geometry ||
        typeof after.state !== 'boolean') return 'revisar';
    if (after.state === goal) return 'observado';
    // Una segunda lectura solo cuando la primera es válida y aún no hay cambio.
  }
  return 'sin_cambio';
}

module.exports = { evaluate };
