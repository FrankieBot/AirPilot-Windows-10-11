'use strict';
const $ = (s) => document.querySelector(s);
const statusEl = $('#status');
const logEl = $('#log');
const frameEl = $('#frame');
const input = $('#instruction');
let busy = false;
let question = null; // pregunta de permiso que está en pantalla
let countdown = null;
let halts = 0; // veces que la persona detuvo desde esta ventana: un dictado pedido antes ya no escribe ni envía nada
let heard = null; // la frase dictada que espera revisión en la casilla, con el turno de su dictado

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

function showUsage(usage) {
  if (!usage || !usage.hour || !usage.day) return;
  $('#usage').textContent = 'Consultas: ' + usage.hour.used + '/' + usage.hour.limit + ' esta hora · ' + usage.day.used + '/' + usage.day.limit + ' en 24 h';
}

/** El selector de pantalla solo aparece con más de una. Elegir ahí es lo mismo que escribir «pantalla N». */
function showScreens(panel) {
  const list = panel && Array.isArray(panel.screens) ? panel.screens : [];
  const chosen = panel && panel.selected ? String(panel.selected) : '';
  const select = $('#screen');
  $('#screenRow').hidden = list.length < 2;
  select.replaceChildren();
  const add = (value, text) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    select.appendChild(option);
  };
  if (!chosen) add('', 'Pantalla: sin elegir (te pregunto al empezar)');
  for (const item of list) add(String(item.number), item.label);
  select.value = chosen;
}

/** Muestra la pregunta de permiso, o la retira con null. El texto llega del modelo: siempre va como texto. */
function showQuestion(view) {
  clearInterval(countdown);
  countdown = null;
  question = view || null;
  $('#confirm').hidden = !question;
  if (!question) return;
  $('#confirmTitle').textContent = question.title;
  $('#confirmReason').textContent = question.reason;
  $('#confirmDetail').textContent = question.detail || '';
  $('#confirmDetail').hidden = !question.detail;
  // Preguntar por la pantalla no es pedir permiso: F8 elige la pantalla del puntero, y el botón, la de esta ventana.
  const which = question.kind === 'screen';
  // Seguir mirando tampoco es una acción: se contesta si sigue o no, y sin respuesta no se envía nada más.
  const watch = question.kind === 'watch';
  $('#confirm').classList.toggle('long', watch); // esa tarjeta se muestra entera: su última línea dice cómo parar
  $('#allow').textContent = (which ? 'Usar esta pantalla' : watch ? 'Seguir mirando' : 'Permitir') + (question.key ? ' (F8)' : '');
  $('#deny').textContent = which ? 'Ahora no' : watch ? 'No seguir' : 'No permitir';
  let left = question.seconds;
  const tick = () => {
    const keys = question.key ? 'F8 permite desde cualquier ventana. ' : 'F8 está ocupada por otro programa: contesta con estos botones. ';
    const screenKeys = (question.key ? 'F8 elige la pantalla donde esté el puntero, desde cualquier ventana. ' : 'F8 está ocupada por otro programa. ') +
      'El botón elige la pantalla donde está esta ventana. ';
    $('#confirmHint').textContent = (which ? screenKeys + 'Si no contestas, no se captura nada.'
      : keys + (watch ? 'Si no contestas, no sigo mirando.' : 'Si no contestas, no se hace.')) + ' Quedan ' + left + ' s.';
  };
  tick();
  countdown = setInterval(() => { left = Math.max(0, left - 1); tick(); }, 1000);
  // La pregunta, ya con su texto, encoge el registro: que siga mostrando lo último que hizo AirPilot.
  logEl.scrollTop = logEl.scrollHeight;
}

function answer(allow) {
  if (question) window.liveApi.confirm({ id: question.id, allow: allow });
}

window.liveApi.onEvent((ev) => {
  if (!ev || !ev.type) return;
  if (ev.type === 'status') { statusEl.textContent = ev.text || ''; }
  else if (ev.type === 'say') { addLine('say', ev.text); }
  else if (ev.type === 'error') { addLine('error', ev.text); }
  else if (ev.type === 'notice') { addLine('info', ev.text); }
  else if (ev.type === 'frame') { frameEl.src = 'data:image/jpeg;base64,' + ev.frame; }
  else if (ev.type === 'action') {
    setBusy(true);
    statusEl.textContent = 'Ejecutando…';
    addLine('act', '▶ ' + ev.text);
  } else if (ev.type === 'usage') { showUsage(ev); }
  else if (ev.type === 'confirm') { showQuestion(ev.request); }
  else if (ev.type === 'screens') { showScreens(ev); }
  else if (ev.type === 'mode') { $('#mode').value = ev.mode === 'guide' ? 'guide' : 'act'; }
  else if (ev.type === 'trace') { addLine('info', ev.text); }
  else if (ev.type === 'heard') { onHeard(ev); }
  else if (ev.type === 'done' && ev.outcome === 'joined') {
    // Se le sumó una instrucción, que arranca enseguida: el trabajo sigue y la ventana sigue ocupada.
    statusEl.textContent = 'Sumando tu instrucción…';
  }
  else if (ev.type === 'done') {
    setBusy(false);
    // 'ended': una observación que terminó sin fallo (la cerró el modelo, un tope sin renovar o el bloqueo del equipo).
    statusEl.textContent = ev.outcome === 'complete' ? 'Listo'
      : ev.outcome === 'limit' ? 'Límite de pasos alcanzado'
        : ev.outcome === 'ended' ? 'Observación terminada' : 'Revisar';
  }
  else if (ev.type === 'stopped') { setBusy(false); statusEl.textContent = 'Detenido'; }
});

/** La casilla guarda, sin que nadie la haya cambiado, la frase dictada que espera revisión. */
function waits() {
  return Boolean(heard && input.value.trim() === heard.text.trim());
}

/**
 * Detener desde esta ventana. La frase de un dictado que aún estuviera escuchando llega tarde y no se usa, y la que
 * esperaba revisión en la casilla sin tocar se retira, diciendo cuál era.
 */
function halt() {
  halts += 1;
  if (waits()) {
    addLine('info', 'Retiré de la casilla la frase dictada «' + heard.text + '»: detuviste antes de enviarla.');
    input.value = '';
  }
  heard = null;
  // Detener apaga también la escucha, aquí mismo y sin esperar al proceso principal: el micrófono se suelta ya, un
  // encendido a medias queda anulado y una frase que viniera de camino no arranca nada.
  earTurn += 1;
  dropEar();
  $('#listen').classList.toggle('primary', false);
  window.liveApi.stop();
}

/**
 * Envía una instrucción a Live. `turn` es el turno del dictado del que salió la frase: con él, Live no la arranca si
 * después de pedir aquel dictado hubo una parada, la viera o no esta ventana. Lo que escribe la persona no lleva turno.
 * `phrase` solo acompaña a una frase de la escucha de corrido: su sesión y su número.
 */
async function submit(text, turn, phrase) {
  setBusy(true);
  addLine('you', text);
  const res = await window.liveApi.start(text, undefined, phrase, turn);
  if (res && res.code === 'stopped') {
    addLine('info', 'No la envié: detuviste después de dictarla.'); // no es un fallo que anunciar
    setBusy(Boolean(res.running));
    if (!busy) statusEl.textContent = 'Detenido';
  } else if (res && res.code === 'late') {
    addLine('info', res.error || 'No la envié.'); // una frase oída que no se admitió no detiene lo que estuviera en marcha
    setBusy(Boolean(res.running));
  } else if (res && !res.ok) {
    addLine('error', res.error || 'No se pudo iniciar.');
    setBusy(false);
  } else if (res && res.handled && !res.running) {
    setBusy(false); // una orden que Live resolvió sin el modelo: no quedó ninguna instrucción en marcha
    statusEl.textContent = res.order === 'stop' ? 'Detenido' : 'Listo';
  } else {
    setBusy(true); // sigue algo en marcha: esta instrucción, o la observación que la orden no interrumpió
  }
}

function send() {
  const text = input.value.trim();
  if (!text) { if (busy) halt(); return; }
  // La frase dictada que se revisó sin cambiarla sigue con su turno; cambiada, es de quien la escribió.
  const turn = waits() ? heard.turn : undefined;
  heard = null;
  input.value = '';
  submit(text, turn);
}

// ---- Escucha de corrido: el micrófono queda abierto y cada frase llega como texto desde el proceso principal.
let ear = null; // lo que hay que soltar al apagarla: { stream, audio, session }
let earTurn = 0; // sube con cada encendido, apagado o Detener: un encendido que esperaba y ya no es el último se deshace
let earPhrase = 0; // el número de la última frase que se usó: la misma frase no entra dos veces
let earPending = null; // lo que un encendido a medias ya abrió: { stream, audio }

function showListen(state) {
  const button = $('#listen');
  button.hidden = !(state && state.enabled && state.available);
  button.classList.toggle('primary', Boolean(ear));
}

function release(stream, audio) {
  try { if (stream) for (const track of stream.getTracks()) track.stop(); } catch { /* ya estaba suelto */ }
  try { if (audio) audio.close(); } catch { /* ya estaba cerrado */ }
}

/** Suelta la escucha encendida y también lo que un encendido a medias ya tuviera abierto. */
function dropEar() {
  if (earPending) { const half = earPending; earPending = null; release(half.stream, half.audio); }
  if (!ear) return;
  const held = ear;
  ear = null;
  release(held.stream, held.audio);
}

async function stopEar() {
  earTurn += 1;
  dropEar();
  showListen(await window.liveApi.listen(false));
}

async function startEar() {
  earTurn += 1;
  const turn = earTurn;
  const state = await window.liveApi.listen(true);
  if (turn !== earTurn) return; // mientras contestaba, la persona la apagó, detuvo o volvió a pulsar
  if (!state || !state.ok) { addLine('error', (state && state.error) || 'No se pudo encender la escucha.'); showListen(state); return; }
  let stream = null;
  let audio = null;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
    if (turn !== earTurn) { release(stream, audio); return; }
    // Desde aquí lo abierto queda anotado: cancelar lo suelta en el acto, sin esperar a que termine la carga.
    const half = { stream: stream, audio: null };
    earPending = half;
    audio = new AudioContext({ sampleRate: 16000 });
    half.audio = audio;
    if (audio.sampleRate !== 16000) throw new Error('El equipo no entrega el sonido a 16 kHz.');
    await audio.audioWorklet.addModule('live_audio.js');
    if (turn !== earTurn) { if (earPending === half) earPending = null; release(stream, audio); return; }
    earPending = null;
    const mine = { stream: stream, audio: audio, session: state.session };
    const blocks = new AudioWorkletNode(audio, 'airpilot-blocks');
    blocks.port.onmessage = (event) => { if (ear === mine) window.liveApi.audio(new Uint8Array(event.data), mine.session); };
    audio.createMediaStreamSource(stream).connect(blocks);
    ear = mine;
    showListen(state);
    addLine('info', 'Escucha encendida: habla y haz una pausa. Pulsa 👂 para apagarla.');
  } catch (error) {
    if (earPending && earPending.stream === stream) earPending = null;
    release(stream, audio);
    if (turn !== earTurn) return; // ya se había apagado o detenido: no hay nada que decir ni que apagar otra vez
    showListen(await window.liveApi.listen(false));
    addLine('error', 'No se pudo abrir el micrófono (' + String((error && error.message) || error).slice(0, 120) + ').');
  }
}

function onHeard(ev) {
  if (ev.stage === 'off') {
    // El apagado de una sesión anterior no apaga la que la persona encendió después.
    if (ear && typeof ev.session === 'number' && ev.session !== ear.session) return;
    earTurn += 1;
    dropEar();
    $('#listen').classList.toggle('primary', false);
    if (ev.text) addLine('info', ev.text);
  } else if (!ear || ev.session !== ear.session) {
    return; // llegó tarde: la escucha ya está apagada, o es de un encendido anterior
  } else if (ev.stage === 'partial') {
    if (!busy) statusEl.textContent = 'Oigo: ' + ev.text;
  } else if (ev.stage === 'final' && ev.text) {
    if (typeof ev.phrase !== 'number' || ev.phrase <= earPhrase) return; // sin número, o una frase que ya entró
    earPhrase = ev.phrase;
    submit(ev.text, undefined, { session: ev.session, phrase: ev.phrase }); // no pasa por la casilla: no pisa un borrador
  } else if (ev.stage === 'missed') {
    if (!busy) statusEl.textContent = 'No entendí la frase';
  } else if (ev.stage === 'error') {
    addLine('error', ev.text || 'El reconocedor de voz falló.');
  }
}

async function pickScreen() {
  const number = $('#screen').value;
  if (number) {
    const res = await window.liveApi.start('pantalla ' + number);
    if (res && !res.ok) addLine('error', res.error || 'No se pudo cambiar de pantalla.');
  }
  showScreens(await window.liveApi.screens());
}

async function checkMicrophone() {
  const res = await window.liveApi.voiceCheck();
  const box = $('#micWarning');
  box.textContent = (res && res.warning) || '';
  box.hidden = !box.textContent;
}

$('#send').addEventListener('click', send);
$('#stop').addEventListener('click', () => { halt(); statusEl.textContent = 'Deteniendo…'; });
$('#clear').addEventListener('click', () => window.liveApi.clear());
$('#allow').addEventListener('click', () => answer(true));
$('#deny').addEventListener('click', () => answer(false));
$('#screen').addEventListener('change', pickScreen);
// Con un encendido a medias, otro clic es apagar: nunca hay dos encendidos a la vez.
let earStarting = false;
$('#listen').addEventListener('click', async () => {
  if (ear || earStarting) { earStarting = false; await stopEar(); return; }
  earStarting = true;
  try { await startEar(); } finally { earStarting = false; }
});
$('#voice').addEventListener('click', async () => {
  const button = $('#voice');
  const asked = halts;
  button.disabled = true;
  try {
    const res = await window.liveApi.voice();
    // Detenido mientras escuchaba, desde esta ventana o con la tecla Esc de cualquier otra: no es un fallo que anunciar.
    if (asked !== halts || (res && res.code === 'stopped')) {
      if (!busy) statusEl.textContent = 'Detenido';
      return;
    }
    if (!res || !res.ok) {
      addLine('error', (res && res.error) || 'No se entendió el dictado.');
      if (!busy) statusEl.textContent = 'Listo';
      return;
    }
    // La casilla es de quien escribe: la frase solo ocupa el sitio de la frase dictada anterior, si seguía sin tocar.
    const free = !input.value.trim() || waits();
    if (free) { input.value = ''; heard = null; }
    if (!res.review) {
      submit(res.text, res.turn); // clara: se envía al llegar, sin pasar por la casilla
    } else if (free) {
      heard = { text: res.text, turn: res.turn };
      input.value = res.text;
      statusEl.textContent = 'Revisa la frase y pulsa Enter';
      input.focus();
    } else {
      addLine('info', 'Oí «' + res.text + '». No la puse en la casilla porque tiene texto tuyo.');
      if (!busy) statusEl.textContent = 'Listo';
    }
  } finally {
    button.disabled = false;
  }
});
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') halt(); });

async function init() {
  const fields = {
    provider: $('#provider'), model: $('#model'), effort: $('#effort'), mode: $('#mode'),
    pace: $('#pace'), voiceLanguage: $('#voiceLanguage'), perHour: $('#perHour'), perDay: $('#perDay'),
    watchEvery: $('#watchEvery'), watchAsks: $('#watchAsks'), watchMinutes: $('#watchMinutes')
  };
  const fill = (cfg) => {
    fields.provider.value = cfg.provider || 'claude';
    fields.model.value = cfg.model || '';
    fields.effort.value = cfg.effort || 'max';
    fields.mode.value = cfg.mode || 'act';
    fields.pace.value = String(cfg.paceMs || 400);
    fields.voiceLanguage.value = cfg.voiceLanguage || 'es';
    fields.perHour.value = String(cfg.limits ? cfg.limits.perHour : '');
    fields.perDay.value = String(cfg.limits ? cfg.limits.perDay : '');
    fields.watchEvery.value = String(cfg.watch ? cfg.watch.everySec : '');
    fields.watchAsks.value = String(cfg.watch ? cfg.watch.asks : '');
    fields.watchMinutes.value = String(cfg.watch ? cfg.watch.minutes : '');
  };
  const save = async () => {
    fill(await window.liveApi.setConfig({
      provider: fields.provider.value, model: fields.model.value, effort: fields.effort.value, mode: fields.mode.value,
      paceMs: Number(fields.pace.value), voiceLanguage: fields.voiceLanguage.value,
      limits: { perHour: Number(fields.perHour.value), perDay: Number(fields.perDay.value) },
      // Tal como están escritos: un campo vaciado no es un cero, y las reglas lo dejan como estaba.
      watch: { everySec: fields.watchEvery.value, asks: fields.watchAsks.value, minutes: fields.watchMinutes.value }
    }));
    showUsage(await window.liveApi.usage());
  };
  fill(await window.liveApi.getConfig());
  for (const field of Object.values(fields)) field.addEventListener('change', save);
  fields.voiceLanguage.addEventListener('change', checkMicrophone);
  showUsage(await window.liveApi.usage());
  showScreens(await window.liveApi.screens());
  showListen(await window.liveApi.listen());
  addLine('info', 'AirPilot Live listo. Escribe o dicta una instrucción. Mientras AirPilot actúa, Esc lo detiene desde cualquier ventana; lo delicado espera tu F8.');
  checkMicrophone();
}
init();
