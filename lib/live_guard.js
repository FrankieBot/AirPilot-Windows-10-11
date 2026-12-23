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

/** Niega todo permiso web (cámara, micrófono, ubicación, portapapeles…) que pida o consulte una página de esa sesión. */
function denyPermissions(session) {
  session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.setPermissionCheckHandler(() => false);
}

module.exports = { seal, sentBy, only, denyPermissions };
