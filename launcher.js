'use strict';
const api = window.airpilot;
const automatic = document.getElementById('automatic');
const check = document.getElementById('check');
const message = document.getElementById('status');

function render(data) {
  if (!data) {
    message.textContent = 'No se pudo guardar la preferencia. Inténtalo otra vez.';
    return;
  }
  const messages = {
    off: data.supported ? 'Actualizaciones automáticas desactivadas.' : 'Disponible en la versión instalada para Windows x64.',
    idle: 'Se comprobarán las versiones estables en GitHub.',
    checking: 'Buscando una nueva versión en GitHub…',
    current: 'Tienes la versión estable más reciente.',
    downloading: 'Descargando la actualización. Puedes seguir trabajando.',
    ready: 'Versión ' + data.next + ' verificada. Se instalará al cerrar AirPilot.',
    error: 'No se pudo verificar la actualización. Puedes seguir usando AirPilot.'
  };
  document.getElementById('ver').textContent = 'Versión ' + data.version;
  automatic.disabled = !data.supported;
  automatic.checked = data.enabled;
  check.disabled = !data.enabled || ['checking', 'downloading', 'ready'].includes(data.state);
  message.textContent = messages[data.state] || messages.error;
}
for (const card of document.querySelectorAll('[data-mode]')) {
  card.addEventListener('click', () => api.choose(card.dataset.mode));
}
automatic.addEventListener('change', async () => {
  const status = await api.enableUpdates(automatic.checked);
  if (!status) render(await api.updateStatus());
  render(status);
});
check.addEventListener('click', () => api.checkUpdates().then(render));
api.onUpdate(render);
api.updateStatus().then(render);
