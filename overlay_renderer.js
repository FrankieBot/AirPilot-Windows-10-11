// Lo que la capa de AirPilot Live pone en pantalla: las marcas en el lienzo, los paneles, el aviso de que
// AirPilot sigue mirando y la pregunta de permiso. Todo texto se escribe como texto, nunca como HTML.
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();
function arrow(fromX, fromY, toX, toY) {
  const angle = Math.atan2(toY - fromY, toX - fromX);
  const head = 18;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY);
  ctx.lineTo(toX, toY);
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - head * Math.cos(angle - 0.45), toY - head * Math.sin(angle - 0.45));
  ctx.moveTo(toX, toY);
  ctx.lineTo(toX - head * Math.cos(angle + 0.45), toY - head * Math.sin(angle + 0.45));
  ctx.stroke();
}
window.overlayApi.onShapes(function (shapes) {
  resize();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const W = canvas.width, H = canvas.height;
  for (const s of shapes || []) {
    const x = (Number(s.x) / 1000) * W, y = (Number(s.y) / 1000) * H;
    const x2 = (Number(s.x2) / 1000) * W, y2 = (Number(s.y2) / 1000) * H;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56,189,248,0.14)';
    if (s.shape === 'box') {
      const left = Math.min(x, x2), top = Math.min(y, y2), w = Math.abs(x2 - x), h = Math.abs(y2 - y);
      ctx.fillRect(left, top, w, h);
      ctx.strokeRect(left, top, w, h);
    } else if (s.shape === 'circle') {
      const left = Math.min(x, x2), top = Math.min(y, y2), w = Math.abs(x2 - x) || 60, h = Math.abs(y2 - y) || 60;
      ctx.beginPath();
      ctx.ellipse(left + w / 2, top + h / 2, Math.max(12, w / 2), Math.max(12, h / 2), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (s.shape === 'line') {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    } else if (s.shape === 'arrow') {
      arrow(x, y, x2, y2);
    } else if (s.shape === 'target') {
      // Dónde va a actuar AirPilot en un momento; ámbar para no confundirla con las marcas del modelo.
      ctx.strokeStyle = '#fbbf24';
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.shape === 'text' && s.text) {
      ctx.font = 'bold 24px "Segoe UI", sans-serif';
      const width = ctx.measureText(s.text).width + 20;
      ctx.fillStyle = 'rgba(11,13,18,0.86)';
      ctx.fillRect(x - 4, y - 26, width, 40);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 4, y - 26, width, 40);
      ctx.fillStyle = '#e6eaf2';
      ctx.fillText(s.text, x + 6, y + 4);
    }
  }
});

// Pregunta de permiso. El texto viene del modelo o de la pantalla: siempre se escribe como texto.
const KINDS = { action: 'AirPilot pide permiso', takeover: 'AirPilot se detuvo', budget: 'Tope de consumo', screen: 'AirPilot necesita saber la pantalla',
  watch: 'AirPilot pide permiso para seguir mirando' };
const part = function (id) { return document.getElementById(id); };
let countdown = null;
window.overlayApi.onPrompt(function (view) {
  clearInterval(countdown);
  countdown = null;
  part('prompt').hidden = !view;
  if (!view) return;
  part('promptKind').textContent = KINDS[view.kind] || KINDS.action;
  part('promptTitle').textContent = view.title;
  part('promptReason').textContent = view.reason;
  part('promptDetail').textContent = view.detail || '';
  part('promptDetail').hidden = !view.detail;
  let left = view.seconds;
  const tick = function () {
    const which = view.kind === 'screen';
    const watch = view.kind === 'watch';
    const yes = which ? 'F8 = usar la pantalla donde está el puntero' : watch ? 'F8 = seguir mirando' : 'F8 = permitir';
    const silent = which ? 'no se captura nada' : watch ? 'no sigo mirando' : 'no se hace';
    part('promptKeys').textContent = (view.key ? yes : 'Contesta en la ventana de AirPilot Live') +
      ' · Esc = detener · si no contestas, ' + silent + ' (' + left + ' s)';
  };
  tick();
  countdown = setInterval(function () { left = Math.max(0, left - 1); tick(); }, 1000);
});

// Paneles: notas que el modelo deja fijas sobre la pantalla. Su texto es contenido y siempre se escribe como texto.
// El estado («EN VIVO» o «FIJO») y el rótulo de la barra los pone AirPilot: no salen de ningún campo del panel.
const BARS = 24;
const BARS_NOTE = 'Simulación: AirPilot no mide el sonido';
const make = function (tag, name) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  return node;
};
const tenth = function (value) { return (Number(value) / 10) + '%'; };
// Mientras se observa, la capa lo dice con un texto fijo de la página y dos números que pone AirPilot: nada de un panel.
const WATCHING = '● AirPilot está mirando esta pantalla';
const HOW_TO_STOP = 'para parar: ■ en AirPilot Live o di «detente»';
const whole = function (value) { return Number.isInteger(value) && value >= 0; };
window.overlayApi.onPanels(function (view) {
  const host = part('panels');
  host.replaceChildren();
  const watching = Boolean(view && view.watch);
  const badge = part('watchBadge');
  badge.hidden = !watching;
  if (watching) {
    const counted = whole(view.watch.used) && whole(view.watch.asks);
    badge.textContent = WATCHING + (counted ? ' · ' + view.watch.used + ' de ' + view.watch.asks + ' consultas' : '') + ' · ' + HOW_TO_STOP;
  }
  for (const stack of (view && view.stacks) || []) {
    const column = make('div', 'stack');
    column.style.left = tenth(stack.x);
    column.style.top = tenth(stack.y);
    column.style.width = tenth(stack.w);
    column.style.maxHeight = tenth(1000 - Number(stack.y));
    for (const item of stack.items || []) {
      const box = make('section', 'panel');
      const head = make('div', 'panelHead');
      const title = make('span', 'panelTitle');
      title.textContent = item.title;
      const state = make('span', watching ? 'panelState live' : 'panelState');
      state.textContent = watching ? '● EN VIVO' : 'FIJO';
      head.append(title, state);
      box.append(head);
      if (item.kind === 'bars') {
        const bars = make('div', 'bars');
        for (let i = 0; i < BARS; i++) {
          const bar = make('span', '');
          bar.style.animationDelay = (((i * 37) % 11) / 10) + 's';
          bars.append(bar);
        }
        const note = make('div', 'barsNote');
        note.textContent = BARS_NOTE;
        box.append(bars, note);
      }
      if (item.text) {
        const body = make('pre', 'panelText');
        body.textContent = item.text;
        box.append(body);
      }
      column.append(box);
    }
    host.append(column);
  }
});
