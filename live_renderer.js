'use strict';
const $ = (s) => document.querySelector(s);
const statusEl = $('#status');
const logEl = $('#log');
const frameEl = $('#frame');
const input = $('#instruction');
let busy = false;
let question = null; // pregunta de permiso que está en pantalla
let countdown = null;
let stored = null; // los últimos ajustes que el proceso principal confirmó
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

// Los proveedores que son un programa en este mismo equipo. La lista manda en lib/live_local.js; una prueba las compara.
const LOCAL_PROVIDERS = ['ollama', 'studio', 'local'];

/** El consumo del proveedor elegido. El de un modelo local va rotulado: no gasta el tope de la suscripción. */
function showUsage(usage) {
  if (!usage || !usage.hour || !usage.day) return;
  $('#usage').textContent = (usage.scope === 'local' ? 'Consultas locales: ' : 'Consultas: ')
    + usage.hour.used + '/' + usage.hour.limit + ' esta hora · ' + usage.day.used + '/' + usage.day.limit + ' en 24 h';
}

/**
 * Mientras una instrucción corre, el rótulo es el del proveedor con el que empezó. Al acabar se vuelve a pedir, para
 * que sea el del proveedor que quedó elegido si la persona lo cambió a mitad.
 */
async function refreshUsage() {
  try { showUsage(await window.liveApi.usage()); } catch { /* queda el último consumo que se enseñó */ }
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
  else if (ev.type === 'mode') {
    // El proceso principal ya guardó ese modo: también es lo último confirmado. Si no, un guardado que falle después
    // repintaría el de antes, y el cambio siguiente de cualquier ajuste lo guardaría.
    const mode = ev.mode === 'guide' ? 'guide' : 'act';
    $('#mode').value = mode;
    if (stored) stored = Object.assign({}, stored, { mode: mode });
  }
  else if (ev.type === 'trace') { addLine('info', ev.text); }
  else if (ev.type === 'done' && ev.outcome === 'joined') {
    // Se le sumó una instrucción, que arranca enseguida: el trabajo sigue y la ventana sigue ocupada.
    statusEl.textContent = 'Sumando tu instrucción…';
  }
  else if (ev.type === 'done') {
    setBusy(false);
    refreshUsage();
    // 'ended': una observación que terminó sin fallo (la cerró el modelo, un tope sin renovar o el bloqueo del equipo).
    statusEl.textContent = ev.outcome === 'complete' ? 'Listo'
      : ev.outcome === 'limit' ? 'Límite de pasos alcanzado'
        : ev.outcome === 'ended' ? 'Observación terminada' : 'Revisar';
  }
  else if (ev.type === 'stopped') { setBusy(false); statusEl.textContent = 'Detenido'; refreshUsage(); }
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
  window.liveApi.stop();
}

/** El proveedor y el modelo que la ventana enseña ahora, en la forma en que el bucle nombra a quién va una instrucción. */
function aimed() {
  return $('#provider').value + '\n' + $('#model').value.trim();
}

/**
 * Envía una instrucción a Live. `from` es lo que la persona tenía elegido a la vista, al enviarla o al empezar a
 * dictarla: si eso no llegó a guardarse, el bucle no la envía al que siga en uso. `turn` es el turno del dictado del
 * que salió la frase: con él, Live no la arranca si después de pedir aquel dictado hubo una parada, la viera o no esta
 * ventana. Lo que escribe la persona no lleva turno.
 */
async function submit(text, from, turn) {
  setBusy(true);
  addLine('you', text);
  const res = await window.liveApi.start(text, from, turn);
  if (res && res.code === 'stopped') {
    addLine('info', 'No la envié: detuviste después de dictarla.'); // no es un fallo que anunciar
    setBusy(Boolean(res.running));
    if (!busy) statusEl.textContent = 'Detenido';
  } else if (res && !res.ok) {
    addLine('error', res.error || 'No se pudo iniciar.');
    setBusy(Boolean(res.running)); // una instrucción que no se envió no detiene lo que estuviera en marcha
    if (res.code === 'moved' && !input.value) {
      input.value = text;
      if (turn !== undefined) heard = { text: text, turn: turn }; // si era dictada, sigue siéndolo: detener la retira
      addLine('info', 'Quedó escrita en la casilla: revísala y pulsa Enter para enviarla al que está elegido ahora.');
      input.focus();
    } else if (res.code === 'moved') {
      addLine('info', 'No la puse en la casilla porque tiene texto tuyo. Para usarla, escríbela o díctala otra vez.');
    }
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
  submit(text, aimed(), turn);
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

$('#send').addEventListener('click', () => send());
$('#stop').addEventListener('click', () => { halt(); statusEl.textContent = 'Deteniendo…'; });
$('#clear').addEventListener('click', () => window.liveApi.clear());
$('#allow').addEventListener('click', () => answer(true));
$('#deny').addEventListener('click', () => answer(false));
$('#screen').addEventListener('change', pickScreen);
$('#voice').addEventListener('click', async () => {
  const button = $('#voice');
  const asked = halts;
  const target = aimed();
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
      submit(res.text, target, res.turn); // clara: se envía al llegar, sin pasar por la casilla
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
  const modeTitle = fields.mode.title;
  const effortTitle = fields.effort.title;
  // El modelo que cada proveedor tenía escrito mientras la ventana está abierta. Un nombre local no vale para una
  // suscripción, ni el de un programa para otro: al cruzar, el cuadro muestra el del proveedor elegido, o queda vacío.
  // Entre Claude y ChatGPT lo escrito se conserva, como siempre; solo si el cuadro llega vacío vuelve el que tenía.
  const models = {};
  let shown = ''; // el proveedor al que pertenece lo que hay en el cuadro del modelo
  let flying = 0; // guardados que salieron y todavía no han contestado
  let latest = 0; // el número del último guardado que salió
  let settled = 0; // el número del guardado más reciente que el proceso principal confirmó
  const isLocal = (provider) => LOCAL_PROVIDERS.includes(provider);
  // Un modelo local solo guía: el modo queda a la vista y sin poder cambiarse, y el razonamiento no se le envía.
  const lock = (provider) => {
    const onDevice = isLocal(provider);
    fields.mode.disabled = onDevice;
    fields.mode.title = onDevice ? 'Un modelo local solo guía: indica en pantalla y no toca el ratón ni el teclado.' : modeTitle;
    fields.effort.disabled = onDevice;
    fields.effort.title = onDevice ? 'El razonamiento solo se elige con Claude o ChatGPT.' : effortTitle;
    fields.model.placeholder = onDevice ? 'nombre exacto del modelo local' : 'modelo';
  };
  const fill = (cfg) => {
    stored = cfg;
    fields.provider.value = cfg.provider || 'claude';
    shown = fields.provider.value;
    fields.model.value = cfg.model || '';
    fields.effort.value = cfg.effort || 'max';
    fields.mode.value = cfg.mode || 'act';
    lock(fields.provider.value);
    fields.pace.value = String(cfg.paceMs || 400);
    fields.voiceLanguage.value = cfg.voiceLanguage || 'es';
    fields.perHour.value = String(cfg.limits ? cfg.limits.perHour : '');
    fields.perDay.value = String(cfg.limits ? cfg.limits.perDay : '');
    fields.watchEvery.value = String(cfg.watch ? cfg.watch.everySec : '');
    fields.watchAsks.value = String(cfg.watch ? cfg.watch.asks : '');
    fields.watchMinutes.value = String(cfg.watch ? cfg.watch.minutes : '');
  };
  const save = async () => {
    const picked = fields.provider.value;
    const written = fields.model.value.trim(); // un nombre hecho solo de espacios es un cuadro vacío
    let model = written;
    if (shown && picked !== shown) {
      // El cuadro pasa a ser del proveedor elegido ahora, no cuando el guardado conteste: lo que se elija o se
      // escriba entretanto ya es suyo, y lo que había escrito se le queda a quien lo tenía. Con el modo pasa lo
      // mismo: un programa local lo deja en Solo guía en el momento, y por eso «Actuar» no vuelve solo si enseguida
      // se elige una suscripción. Así, mientras ningún guardado falle, una ráfaga de cambios acaba igual que los
      // mismos cambios hechos con calma.
      if (isLocal(shown) || isLocal(picked) || !written) model = models[picked] || '';
      models[shown] = written;
      shown = picked;
      fields.model.value = model;
      if (isLocal(picked)) fields.mode.value = 'guide';
      lock(picked);
    }
    const turn = ++latest;
    flying += 1;
    let saved = null;
    let failed = false;
    try {
      saved = await window.liveApi.setConfig({
        provider: picked, model: model, effort: fields.effort.value, mode: fields.mode.value,
        paceMs: Number(fields.pace.value), voiceLanguage: fields.voiceLanguage.value,
        limits: { perHour: Number(fields.perHour.value), perDay: Number(fields.perDay.value) },
        // Tal como están escritos: un campo vaciado no es un cero, y las reglas lo dejan como estaba.
        watch: { everySec: fields.watchEvery.value, asks: fields.watchAsks.value, minutes: fields.watchMinutes.value }
      });
    } catch (_error) {
      failed = true;
    }
    flying -= 1;
    // Cada guardado lleva la ventana entera. Si después de este salió otro, lo que este llevaba va también en aquel:
    // solo se dice que no se guardó cuando el que falla es el último que salió.
    if (failed) { if (turn === latest) addLine('error', 'No pude guardar ese ajuste. Lo dejé como estaba.'); }
    else if (turn > settled) { settled = turn; stored = saved; }
    // Mientras otro guardado siga en camino, la ventana es de lo que la persona está eligiendo: la respuesta de un
    // guardado anterior no la devuelve a un proveedor que ya dejó ni le borra lo que escribió después. Cuando contesta
    // el último se pinta una vez, con lo más reciente que el proceso principal confirmó. Así, si alguno no se guardó,
    // la ventana tampoco se queda enseñando un ajuste que no es el que está en uso.
    if (flying) return;
    fill(stored);
    await refreshUsage();
  };
  fill(await window.liveApi.getConfig());
  for (const field of Object.values(fields)) field.addEventListener('change', save);
  fields.voiceLanguage.addEventListener('change', checkMicrophone);
  showUsage(await window.liveApi.usage());
  showScreens(await window.liveApi.screens());
  addLine('info', 'AirPilot Live listo. Escribe o dicta una instrucción. Mientras AirPilot actúa, Esc lo detiene desde cualquier ventana; lo delicado espera tu F8.');
  checkMicrophone();
}
init();
