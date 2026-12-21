'use strict';
/**
 * Ventanas de AirPilot fuera de las capturas. Electron le pide a Windows que no las incluya
 * (setContentProtection) y desktop/live_shield.py lee de vuelta si Windows lo aplicó. Aquí solo
 * está lo que no toca ni Electron ni Windows: el identificador de cada ventana, la consulta al
 * lector y cómo se interpreta su respuesta. Una ventana cuenta como excluida únicamente si el
 * lector lo confirmó para esa ventana; ante cualquier duda se trata como visible.
 */

/** El identificador (HWND) que Electron entrega en un búfer, como texto decimal; '' si no se puede leer. */
function handle(buffer) {
  if (!Buffer.isBuffer(buffer)) return '';
  let value = 0n;
  if (buffer.length >= 8) value = buffer.readBigUInt64LE(0);
  else if (buffer.length >= 4) value = BigInt(buffer.readUInt32LE(0));
  return value > 0n ? value.toString() : '';
}

function request(handles) {
  return JSON.stringify({ windows: handles });
}

/** Una respuesta por ventana, en el mismo orden: true solo donde el lector confirmó la exclusión. */
function read(answer, count) {
  const none = new Array(count).fill(false);
  if (!answer || answer.ok !== true || !Array.isArray(answer.excluded) || answer.excluded.length !== count) return none;
  if (!answer.excluded.every((value) => typeof value === 'boolean')) return none;
  return answer.excluded.slice();
}

/** Lo que la persona debe saber cuando alguna ventana no quedó fuera; '' si quedaron todas. */
function notice(state) {
  const parts = [];
  if (!state.overlay) parts.push('escondo la capa en cada captura, como antes, y la verás parpadear');
  if (!state.panel) parts.push('la ventana de AirPilot Live puede salir en la captura si está en la pantalla donde trabajo: si puedes, ponla en otra pantalla');
  if (!parts.length) return '';
  return 'Windows no confirmó que deja fuera de las capturas ' + (state.overlay ? 'la ventana de AirPilot Live' : state.panel ? 'la capa' : 'las ventanas de AirPilot') +
    ', así que ' + parts.join('; además, ') + '.';
}

module.exports = { handle, request, read, notice };
