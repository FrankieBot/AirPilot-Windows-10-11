'use strict';
/**
 * Guardas de las ventanas de AirPilot Live. Cada ventana muestra solo su página: no abre otras
 * ventanas, no navega y no recibe permisos web; y una orden de Live solo se atiende cuando la
 * envía la ventana de Live. No importa Electron: recibe las ventanas y la sesión ya creadas.
 */

/**
 * Deja la ventana sin salida de su página: niega las ventanas nuevas y la navegación, también la
 * de un marco dentro de ella. Si la ventana no admite una guarda, falla en vez de seguir sin ella.
 */
function seal(win) {
  const contents = win.webContents;
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  for (const name of ['will-navigate', 'will-frame-navigate']) contents.on(name, (event) => event.preventDefault());
}

/** Si el aviso de una orden viene del marco principal de la página de esa ventana. */
function sentBy(event, win) {
  if (!event || !win || win.isDestroyed()) return false;
  const frame = event.senderFrame;
  return event.sender === win.webContents && Boolean(frame) && frame === win.webContents.mainFrame;
}

/**
 * Envuelve el manejador de una orden: lo llama solo si la envía la ventana que devuelve `current()`
 * en ese momento. A cualquier otro remitente le responde null, sin hacer nada.
 */
function only(current, handler) {
  return (event, ...args) => (sentBy(event, current()) ? handler(event, ...args) : null);
}

/**
 * Niega todo permiso web (cámara, micrófono, ubicación, portapapeles…) que pida o consulte una página de esa sesión.
 * La única excepción es el micrófono, y solo si `microphone(contents)` dice que sí en ese momento: lo usa la escucha
 * de corrido, para la ventana de Live y mientras está encendida. Micrófono con cámara, o la cámara sola, se niegan.
 * El marco principal tiene que constar (`isMainFrame === true`): si Electron no lo dice, se niega.
 */
function denyPermissions(session, microphone) {
  const heard = (contents) => { try { return typeof microphone === 'function' && microphone(contents) === true; } catch { return false; } };
  session.setPermissionRequestHandler((contents, permission, callback, details) => {
    const types = details && details.mediaTypes;
    const audioOnly = permission === 'media' && Array.isArray(types) && types.length === 1 && types[0] === 'audio' && details.isMainFrame === true;
    callback(audioOnly && heard(contents));
  });
  session.setPermissionCheckHandler((contents, permission, _origin, details) =>
    permission === 'media' && Boolean(details) && details.mediaType === 'audio' && details.isMainFrame === true && heard(contents));
}

module.exports = { seal, sentBy, only, denyPermissions };
