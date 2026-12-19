'use strict';
const $ = (s) => document.querySelector(s);
const statusEl = $('#status');
const logEl = $('#log');
const frameEl = $('#frame');
const input = $('#instruction');
let busy = false;

function addLine(kind, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + kind;
  div.textContent = text;
  logEl.appendChild(div);
  logEl.scrollTop = logEl.scrollHeight;
}

function setBusy(value) {
  busy = value;
  $('#send').classList.toggle('run', value);
  statusEl.classList.toggle('on', value);
}

function describeAction(a) {
  if (a.text) return a.t + ' "' + a.text + '"';
  if (a.keys) return a.t + ' ' + a.keys;
  if (a.t === 'click' || a.t === 'move') return a.t + ' (' + a.x + ',' + a.y + ')';
  if (a.t === 'scroll') return 'scroll ' + a.dy;
  return a.t;
}

window.liveApi.onEvent((ev) => {
  if (!ev || !ev.type) return;
  if (ev.type === 'status') { statusEl.textContent = ev.text || ''; }
  else if (ev.type === 'say') { addLine('say', ev.text); }
  else if (ev.type === 'error') { addLine('error', ev.text); }
  else if (ev.type === 'frame') { frameEl.src = 'data:image/jpeg;base64,' + ev.frame; }
  else if (ev.type === 'actions') {
    setBusy(true);
    statusEl.textContent = 'Ejecutando…';
    addLine('act', '▶ ' + ev.actions.map(describeAction).join(' · '));
  } else if (ev.type === 'done') { setBusy(false); statusEl.textContent = 'Listo'; }
  else if (ev.type === 'stopped') { setBusy(false); statusEl.textContent = 'Detenido'; }
});

async function send() {
  const text = input.value.trim();
  if (!text) { if (busy) window.liveApi.stop(); return; }
  input.value = '';
  setBusy(true);
  addLine('you', text);
  const res = await window.liveApi.start(text);
  if (res && !res.ok) {
    addLine('error', res.error || 'No se pudo iniciar.');
    setBusy(false);
  }
}

$('#send').addEventListener('click', send);
$('#stop').addEventListener('click', () => { window.liveApi.stop(); statusEl.textContent = 'Deteniendo…'; });
$('#clear').addEventListener('click', () => window.liveApi.clear());
$('#voice').addEventListener('click', async () => {
  statusEl.textContent = 'Escuchando… (habla en inglés)';
  const res = await window.liveApi.voice();
  if (res && res.ok) { input.value = res.text; send(); }
  else { addLine('error', (res && res.error) || 'No se entendió el dictado.'); statusEl.textContent = 'Listo'; }
});
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') window.liveApi.stop(); });

async function init() {
  const cfg = await window.liveApi.getConfig();
  const provider = $('#provider');
  const model = $('#model');
  provider.value = cfg.provider || 'claude';
  model.value = cfg.model || '';
  $('#effort').value = cfg.effort || 'max';
  const save = () => window.liveApi.setConfig({ provider: provider.value, model: model.value, effort: $('#effort').value });
  provider.addEventListener('change', save);
  model.addEventListener('change', save);
  $('#effort').addEventListener('change', save);
  addLine('info', 'AirPilot Live listo. Escribe o dicta una instrucción; Esc detiene y una nueva instrucción redirige al instante.');
}
init();
