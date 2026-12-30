'use strict';
/**
 * AirPilot Live: captura una pantalla por paso (la única, o la que indicó la persona),
 * consulta al modelo y ejecuta sus acciones de una en una, en esa misma pantalla, con
 * frenos (Esc global, permiso con F8, tope de consumo).
 * La lógica vive en lib/live_*.js; aquí solo se conecta con Electron, Python y PowerShell.
 */
const { BrowserWindow, ipcMain, screen, desktopCapturer, app, globalShortcut, powerMonitor } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const subs = require('./lib/subscriptions');
const { createRunner, sleep } = require('./lib/live_loop');
const { createBudget } = require('./lib/live_budget');
const { createConfirm, CONFIRM_KEY } = require('./lib/live_confirm');
const liveConfig = require('./lib/live_config');
const screens = require('./lib/live_screens');
const shield = require('./lib/live_shield');
const guard = require('./lib/live_guard');
const voice = require('./lib/voice');
const whisper = require('./lib/live_whisper');
const { createListener, BLOCK } = require('./lib/live_listen');
const controls = require('./lib/live_controls');

const STOP_KEY = 'Escape';
const VOICE_TIMEOUT_MS = 25000;
const CHECK_TIMEOUT_MS = 15000;

let ctx = null;
let liveWin = null;
let overlayWin = null;
let config = liveConfig.merge();
let budget = null;
let confirm = null;
let runner = null;
let listening = false;
let voiceServer = null; // el programa de voz local de la escucha de corrido (lib/live_whisper.js); se crea al encenderla
let ear = null; // la escucha de corrido encendida (lib/live_listen.js), o null
let earSession = 0; // el número del último encendido de la escucha
let earPhrase = 0; // el número de la última frase terminada que se envió a la ventana
let earAdmitted = 0; // el número de la última frase que volvió como orden y se admitió
let reader = null; // el lector de controles de la ventana activa (lib/live_controls.js); se crea con la primera lectura
let pressable = new Map(); // los botones que el modelo puede pulsar por su referencia: solo los de la última lectura
let hush = null; // corta el dictado que está escuchando; null si no hay ninguno
let cuts = 0; // paradas reconocidas: la frase de un dictado pedido antes de la última ya no arranca nada
let shielded = null; // en esta instrucción, qué ventanas confirmó Windows que deja fuera de las capturas; null = sin comprobar
let shieldTold = false; // ya se avisó en esta sesión de que alguna no quedó fuera

function delay(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function configPath() { return path.join(app.getPath('userData'), 'live-config.json'); }
function usagePath() { return path.join(app.getPath('userData'), 'live-usage.json'); }
function loadConfig() {
  let stored = null;
  try { stored = JSON.parse(fs.readFileSync(configPath(), 'utf8')); } catch { /* valores de fábrica */ }
  config = liveConfig.merge(stored);
  return config;
}
function saveConfig(patch) {
  config = liveConfig.merge(config, patch);
  try { fs.writeFileSync(configPath(), JSON.stringify(config, null, 2), 'utf8'); } catch { /* sin config */ }
  return config;
}

function isOpen() { return Boolean(liveWin && !liveWin.isDestroyed()); }

function send(data) {
  if (liveWin && !liveWin.isDestroyed()) liveWin.webContents.send('live:event', data);
}

/**
 * Las pantallas conectadas, numeradas y en píxeles físicos. Donde Electron ofrece la conversión
 * de Windows se usa esa; si no, la escala de cada pantalla. Si algo falla no hay pantallas, y
 * Live no captura ni actúa.
 */
function allScreens() {
  try {
    const toPx = typeof screen.dipToScreenRect === 'function' ? (bounds) => screen.dipToScreenRect(null, bounds) : null;
    return screens.list(screen.getAllDisplays(), screen.getPrimaryDisplay().id, toPx);
  } catch { return []; }
}

/** Lleva la capa a la pantalla en la que Live trabaja. Falso si no quedó cubriéndola. */
function placeOverlay(target) {
  if (!overlayWin || overlayWin.isDestroyed()) return false;
  const want = target.bounds;
  try {
    overlayWin.setBounds({ x: want.x, y: want.y, width: want.width, height: want.height });
    const got = overlayWin.getBounds();
    return ['x', 'y', 'width', 'height'].every((side) => Math.abs(got[side] - want[side]) <= 2);
  } catch { return false; }
}

/** Tras indicar una pantalla o cambiar las conectadas: la capa en su sitio y el selector al día. */
function syncScreens() {
  const all = allScreens();
  const found = screens.resolve(all, config.screen);
  if (found.ok) placeOverlay(found.target);
  send(Object.assign({ type: 'screens' }, screens.panel(all, config.screen)));
}

function createOverlay() {
  const found = screens.resolve(allScreens(), config.screen);
  const bounds = found.ok ? found.target.bounds : screen.getPrimaryDisplay().bounds;
  overlayWin = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'overlay_preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  guard.seal(overlayWin);
  overlayWin.setIgnoreMouseEvents(true);
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.once('ready-to-show', () => { if (overlayWin && !overlayWin.isDestroyed()) overlayWin.showInactive(); });
  overlayWin.on('closed', () => { overlayWin = null; });
}

function pushShapes(list) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:shapes', list);
}

/** Los paneles que el modelo tiene sobre la pantalla (lib/live_panels.js), para que la capa los dibuje. */
function pushPanels(view) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:panels', view);
}

/** Muestra (o retira, con null) la pregunta de permiso en la capa y en la ventana de Live. */
function showPrompt(view) {
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.webContents.send('overlay:prompt', view);
  send({ type: 'confirm', request: view });
}

function protect(win, on) {
  try { win.setContentProtection(on); return true; } catch { return false; }
}

/**
 * Pide a Windows que deje la capa y la ventana de Live fuera de las capturas y lee de vuelta, con
 * desktop/live_shield.py, si lo aplicó. Sin una confirmación para una ventana se le retira la petición
 * (en un Windows antiguo saldría en negro) y se trata como visible: la capa se esconde al capturar.
 */
async function shieldWindows() {
  const wins = [overlayWin, liveWin];
  let verdict = [false, false];
  if (config.shield && wins.every((win) => win && !win.isDestroyed())) {
    const handles = wins.map((win) => {
      try { return protect(win, true) ? shield.handle(win.getNativeWindowHandle()) : ''; } catch { return ''; }
    });
    if (handles.every(Boolean)) verdict = shield.read(await runPython('desktop.live_shield', shield.request(handles)), handles.length);
  }
  wins.forEach((win, index) => { if (!verdict[index] && win && !win.isDestroyed()) protect(win, false); });
  const state = { overlay: verdict[0], panel: verdict[1] };
  const text = config.shield && !shieldTold ? shield.notice(state) : '';
  if (text) { shieldTold = true; send({ type: 'notice', text: text }); }
  return state;
}

/** La imagen de la pantalla de destino, reconocida por su identificador y sin la capa de AirPilot. Si no aparece, no usa otra. */
async function snap(target) {
  if (!shielded) shielded = await shieldWindows();
  const hide = !shielded.overlay; // Windows no confirmó que la capa queda fuera: se esconde mientras se captura
  if (hide) {
    if (overlayWin && !overlayWin.isDestroyed() && overlayWin.isVisible()) overlayWin.hide();
    await delay(80);
  }
  try {
    const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1280, height: 720 } });
    const src = screens.pickSource(sources, target);
    if (!src) throw new Error('No pude identificar la captura de la pantalla ' + target.number + ', así que no envié ninguna imagen.');
    if (!src.thumbnail || src.thumbnail.isEmpty()) throw new Error('No se pudo capturar la pantalla.');
    return src.thumbnail;
  } finally {
    if (hide && overlayWin && !overlayWin.isDestroyed()) overlayWin.showInactive();
  }
}

/** Los píxeles de una imagen para compararla aquí mismo (lib/live_fresh.js), o null. Nunca se envían ni se guardan. */
function pixelsOf(image) {
  try {
    const size = image.getSize();
    return { width: size.width, height: size.height, data: image.toBitmap() };
  } catch { return null; }
}

/** La captura que va al modelo y esa misma imagen sin comprimir, para la segunda mirada. */
async function capture(target) {
  const image = await snap(target);
  return { frame: image.toJPEG(68).toString('base64'), pixels: pixelsOf(image) };
}

/** Otra mirada a la misma pantalla, solo para comparar. Si falla, el bucle avisa de que no pudo mirar. */
async function glance(target) {
  try { return pixelsOf(await snap(target)); } catch { return null; }
}

function controlReader() {
  if (!reader) reader = controls.createReader({ file: controls.helperPath({ packaged: app.isPackaged, resources: process.resourcesPath, root: __dirname }) });
  return reader;
}

function runPython(moduleName, input) {
  return new Promise((resolve) => {
    let child;
    try {
      const dir = ctx.backendDir();
      child = spawn(ctx.pythonExe(dir), ['-B', '-m', moduleName], {
        cwd: dir, env: ctx.backendEnv(dir), windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
      });
    } catch (err) { resolve({ ok: false, error: err.message }); return; }
    let out = '', err = '';
    const timer = setTimeout(() => { try { child.kill(); } catch { /* fin */ } resolve({ ok: false, error: 'Tiempo agotado.' }); }, 20000);
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { err += d.toString('utf8'); });
    child.on('error', (e) => { clearTimeout(timer); resolve({ ok: false, error: e.message }); });
    child.on('close', () => {
      clearTimeout(timer);
      const line = out.trim().split('\n').pop() || '';
      try { resolve(JSON.parse(line)); } catch { resolve({ ok: false, error: err.trim().slice(0, 200) || 'Sin respuesta del ejecutor.' }); }
    });
    try { child.stdin.end(String(input)); } catch { /* cerrado */ }
  });
}

/**
 * Una parada, llegue por donde llegue: corta el dictado que esté escuchando y deja sin efecto la frase del que ya
 * terminó de escuchar y todavía no arrancó.
 */
function quiet() {
  cuts += 1;
  if (hush) hush();
}

/**
 * Lo que detiene la persona con ■, con Esc o al cerrar: el dictado que estuviera escuchando, la escucha de corrido
 * (Detener apaga el micrófono; se vuelve a encender a mano) y lo que haga el bucle.
 */
function stopLoop() {
  quiet();
  stopListening('Detuviste: la escucha se apagó.');
  if (runner) runner.stop();
}

/**
 * El equipo se bloqueó o se suspendió: nadie está delante. La observación termina y el dictado que estuviera escuchando
 * se corta, con un aviso que la persona lee al volver. No es una parada suya: lo que ya había dictado sigue valiendo.
 */
function away() {
  if (hush) {
    const cut = hush;
    hush = null; // el segundo aviso seguido (bloqueo y suspensión) no repite nada
    cut();
    send({ type: 'notice', text: 'El equipo se bloqueó o se suspendió, así que dejé de escuchar.' });
  }
  runner.freeze();
}

/** Crea una sola vez el contador de consumo, el permiso con F8 y el bucle, con sus conexiones reales. */
function setup() {
  if (runner) return;
  budget = createBudget({
    now: () => Date.now(),
    read: () => fs.readFileSync(usagePath(), 'utf8'),
    write: (text) => fs.writeFileSync(usagePath(), text, 'utf8'),
    limits: () => config.limits
  });
  confirm = createConfirm({
    show: showPrompt,
    registerKey: (key, press) => globalShortcut.register(key, press),
    unregisterKey: (key) => globalShortcut.unregister(key)
  });
  runner = createRunner({
    config: () => config,
    sessionStatus: (provider) => subs.sessionStatus(provider),
    ask: (request) => subs.ask(request),
    screens: allScreens,
    pickScreen: (claim) => { saveConfig({ screen: claim }); syncScreens(); },
    // «solo guía» escrita o dictada: se guarda como si se hubiera escogido en el selector, y la ventana lo refleja.
    setMode: (mode) => { saveConfig({ mode: mode }); send({ type: 'mode', mode: config.mode }); },
    // La orden de detener, escrita o dictada, cuenta para el dictado como ■ y Esc: corta el que esté escuchando, y
    // apaga también la escucha de corrido.
    silence: () => { quiet(); stopListening('Detuviste: la escucha se apagó.'); },
    place: placeOverlay,
    capture: capture,
    glance: glance,
    // El ejecutor recibe la pantalla capturada y se niega a mover el puntero fuera de ella.
    // La ventana activa la nombra el ejecutor con un texto opaco que aquí solo se devuelve: si no la sabe, Live no actúa.
    focus: () => runPython('desktop.live_actions', JSON.stringify({ probe: true }))
      .then((r) => (r && r.ok && typeof r.focus === 'string' && r.focus ? r.focus : null)),
    // `reviewed` solo va cuando la persona ya dio permiso para esa acción: el ejecutor no lo acepta de otra forma.
    act: (actions, target, expect, reviewed) => runPython('desktop.live_actions',
      JSON.stringify(Object.assign({ actions: actions, screen: target.px, expect: expect, own: process.pid }, reviewed === true ? { reviewed: true } : {}, config.lend !== false ? { lend: true } : {}))),
    cursor: () => { try { return screen.getCursorScreenPoint(); } catch { return null; } },
    // Solo lee nombres y posiciones de lo que se puede pulsar en la ventana activa. Sin el auxiliar, o si falla, no hay lista.
    controls: async (target, signal, options) => {
      pressable = new Map(); // una referencia de un paso anterior ya no vale
      if (!config.controls) return '';
      const found = new Map();
      const snapshot = await controlReader().snapshot({ signal: signal });
      const text = controls.hints(controls.controlMap(snapshot, target.px), options && options.press === true ? found : null);
      pressable = found;
      const refs = {};
      for (const [ref, entry] of found) refs[ref] = { x: entry.px, y: entry.py, name: entry.name };
      // `window` solo sirve para saber si dos lecturas son de la misma ventana; no se le envía al modelo.
      // `front` es esa misma ventana con el nombre que usa el ejecutor: al actuar tiene que coincidir con la que él vio.
      return { text: text, refs: refs, window: snapshot && typeof snapshot.window === 'string' ? snapshot.window : '', front: snapshot && typeof snapshot.front === 'string' ? snapshot.front : '' };
    },
    // Pulsa un botón de la última lectura, una sola vez por referencia. El auxiliar vuelve a comprobar que sigue siendo el mismo.
    press: async (ref, signal) => {
      const entry = pressable.get(ref);
      pressable.delete(ref);
      if (!entry || !config.controls) return false;
      const pressed = await controlReader().press({ window: entry.target.window, control: entry.target.control, signal: signal });
      return pressed === 'unsent' ? 'late' : pressed;
    },
    confirm: (request, signal) => confirm.ask(request, signal),
    shapes: pushShapes,
    panels: pushPanels,
    emit: send,
    budget: budget,
    delay: sleep,
    armStop: () => { try { return globalShortcut.register(STOP_KEY, stopLoop) === true; } catch { return false; } },
    disarmStop: () => { try { globalShortcut.unregister(STOP_KEY); } catch { /* ya estaba libre */ } }
  });
}

function listenScript() {
  const candidates = [];
  if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, 'listen.ps1'));
  candidates.push(path.join(__dirname, 'scripts', 'listen.ps1'));
  return candidates.find((f) => fs.existsSync(f)) || '';
}

/**
 * Corre scripts/listen.ps1 y devuelve su respuesta ya traducida por lib/voice.js. Con `onCut` entrega la forma de
 * cortarlo: cierra el programa que escucha y lo que este alcance a contestar después ya no cuenta.
 */
function runListen(options, timeoutMs, onCut) {
  const file = listenScript();
  if (!file) return Promise.resolve({ ok: false, code: 'error', error: 'Falta el dictado (listen.ps1).' });
  return new Promise((resolve) => {
    let child = null;
    let done = false;
    let out = '', err = '';
    const finish = (result) => { if (done) return; done = true; clearTimeout(timer); resolve(result); };
    const failed = (error) => finish({ ok: false, code: 'error', error: 'No se pudo iniciar el dictado de Windows (' + String(error && error.message).slice(0, 120) + ').' });
    const timer = setTimeout(() => {
      finish({ ok: false, code: 'error', error: 'Tiempo agotado escuchando.' });
      try { child.kill(); } catch { /* fin */ }
    }, timeoutMs);
    try {
      const env = subs.environment();
      const exe = path.join(env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      child = spawn(exe, voice.listenArgs(file, options), { windowsHide: true, env, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) { failed(error); return; }
    child.stdout.on('data', (d) => { out += d.toString('utf8'); });
    child.stderr.on('data', (d) => { err += d.toString('utf8'); });
    child.on('error', failed);
    child.on('close', () => finish(voice.interpret(out, err)));
    if (onCut) onCut(() => { finish(voice.stopped()); try { child.kill(); } catch { /* fin */ } });
  });
}

async function dictate() {
  if (listening) return { ok: false, code: 'busy', error: 'Ya estoy escuchando. Espera a que termine.' };
  listening = true;
  const turn = cuts; // la frase sale con el turno en que se pidió: `live:start` lo compara con el que esté en vigor
  try {
    send({ type: 'status', text: voice.listeningText(config.voiceLanguage) });
    const heard = await runListen({ language: config.voiceLanguage }, VOICE_TIMEOUT_MS, (cut) => { hush = cut; });
    return heard.ok ? Object.assign({}, heard, { turn: turn }) : heard;
  } finally { listening = false; hush = null; }
}

/** Lee el micrófono predeterminado y los reconocedores sin abrir el micrófono. */
async function checkMicrophone() {
  if (listening) return { ok: true, warning: '' };
  const result = await runListen({ language: config.voiceLanguage, check: true }, CHECK_TIMEOUT_MS);
  return { ok: true, warning: voice.checkWarning(result, config.voiceLanguage) };
}

/** Dónde iría el programa de voz local: junto a los recursos del instalador o, en desarrollo, en vendor/voice. */
function speechServer() {
  if (voiceServer) return voiceServer;
  const given = (ctx && typeof ctx.voice === 'function' && ctx.voice()) || {};
  const candidates = [];
  if (given.dir) candidates.push(given.dir);
  if (process.resourcesPath) candidates.push(path.join(process.resourcesPath, 'voice'));
  candidates.push(path.join(__dirname, 'vendor', 'voice'));
  const options = {
    // Como los demás programas que lanza Live, recibe solo la lista corta de variables de entorno.
    spawn: (file, args, spawnOptions) => spawn(file, args, Object.assign({}, spawnOptions, { env: subs.environment() }))
  };
  if (given.request) options.request = given.request;
  voiceServer = new whisper.WhisperServer(candidates.find((dir) => fs.existsSync(dir)) || candidates[candidates.length - 1], options);
  return voiceServer;
}

function listenState(extra) {
  const enabled = config.listen === true;
  return Object.assign({ ok: true, enabled: enabled, available: enabled && speechServer().available(), on: Boolean(ear), session: ear ? earSession : 0 }, extra);
}

/** Apaga la escucha de corrido. Si estaba encendida, la ventana se entera y suelta el micrófono. */
function stopListening(reason) {
  if (!ear) return;
  ear.stop();
  ear = null;
  send({ type: 'heard', stage: 'off', text: reason || '', session: earSession });
}

/** Enciende o apaga la escucha de corrido. Solo se enciende con el ajuste puesto y el programa de voz presente. */
function setListening(on) {
  if (on !== true) { stopListening(); return listenState(); }
  if (config.listen !== true) return listenState({ ok: false, error: 'La escucha de corrido está apagada en los ajustes.' });
  const server = speechServer();
  if (!server.available()) return listenState({ ok: false, error: 'Esta instalación no trae el reconocedor de voz local, así que la escucha de corrido no está disponible.' });
  if (!ear) {
    // Cada encendido es una sesión con su número, y cada frase terminada lleva el suyo: la ventana descarta lo que
    // llegue de una sesión anterior y la frase que le llegue dos veces.
    earSession += 1;
    const session = earSession;
    const heard = (stage) => (text) => {
      if (session !== earSession || !ear) return;
      const event = { type: 'heard', stage: stage, text: typeof text === 'string' ? text : '', session: session };
      if (stage === 'final') { earPhrase += 1; event.phrase = earPhrase; }
      send(event);
    };
    ear = createListener({
      server: server, language: config.voiceLanguage, own: [config.voiceLanguage],
      working: () => Boolean(runner && runner.running()),
      onPartial: heard('partial'), onText: heard('final'), onError: heard('error'),
      onMissed: (brief) => { if (!brief && session === earSession && ear) send({ type: 'heard', stage: 'missed', text: '', session: session }); }
    });
  }
  return listenState();
}

/** Un bloque de 20 ms de micrófono que manda la ventana de Live. Sin la escucha encendida, o con otro tamaño, se descarta. */
function hearBlock(bytes, session) {
  if (!ear || session !== earSession || !(bytes instanceof Uint8Array) || bytes.length !== BLOCK) return false;
  ear.push(bytes);
  return true;
}

// Una orden de Live solo se atiende si la envía la ventana de Live; a cualquier otro remitente se le responde null.
const own = (handler) => guard.only(() => liveWin, handler);

let ipcReady = false;
function registerIpc() {
  if (ipcReady) return;
  ipcReady = true;
  ipcMain.handle('live:getConfig', own(() => loadConfig()));
  ipcMain.handle('live:setConfig', own((_e, patch) => {
    const before = config.voiceLanguage;
    const target = String(config.provider) + '\n' + String(config.model || '');
    const saved = saveConfig(patch);
    // La escucha encendida oye en un idioma: si cambia, o si se apaga el ajuste, se apaga y la persona la vuelve a encender.
    if (ear && (saved.listen !== true || saved.voiceLanguage !== before)) stopListening('Cambiaste los ajustes de voz: la escucha se apagó.');
    // Una frase que se empezó a decir con un proveedor o un modelo no se le entrega a otro: lo que se estuviera oyendo se olvida.
    else if (ear && String(saved.provider) + '\n' + String(saved.model || '') !== target) ear.reset();
    return saved;
  }));
  // `heard` solo acompaña a una frase de la escucha de corrido: de qué encendido y qué frase es. Se admite si ese
  // encendido sigue en pie y es la última frase enviada, una sola vez: lo que se cruzó con un apagado no arranca nada.
  // `turn` solo acompaña a la frase de un dictado. El segundo argumento queda libre para el proveedor de origen de lo
  // dictado, que llega con los modelos locales.
  ipcMain.handle('live:start', own((_e, instruction, _from, heard, turn) => {
    // La frase de un dictado llega con su turno. Si después hubo una parada, por la vía que sea, no arranca, y eso
    // se decide aquí, que es donde se reconocen todas. Lo que escribe la persona no trae turno.
    if (turn !== undefined && turn !== null && turn !== cuts) return Object.assign(voice.stopped(), { running: runner.running() });
    if (heard !== undefined) {
      const fits = Boolean(ear) && heard !== null && typeof heard === 'object' && heard.session === earSession &&
        Number.isInteger(heard.phrase) && heard.phrase === earPhrase && heard.phrase > earAdmitted;
      if (!fits) return { ok: false, code: 'late', error: 'La escucha ya no estaba encendida para esa frase, así que no la envié.', running: Boolean(runner && runner.running()) };
      earAdmitted = heard.phrase;
    }
    shielded = null; // cada instrucción vuelve a comprobar qué deja Windows fuera de las capturas
    return runner.start(instruction);
  }));
  ipcMain.handle('live:stop', own(() => { stopLoop(); return { ok: true }; }));
  ipcMain.handle('live:clear', own(() => { runner.clear(); return { ok: true }; }));
  ipcMain.handle('live:confirm', own((_e, reply) => ({ ok: Boolean(reply && typeof reply === 'object' && confirm.answer(reply.id, reply.allow === true)) })));
  ipcMain.handle('live:usage', own(() => budget.usage()));
  ipcMain.handle('live:voice', own(() => dictate()));
  ipcMain.handle('live:voiceCheck', own(() => checkMicrophone()));
  ipcMain.handle('live:listen', own((_e, on) => (on === undefined ? listenState() : setListening(on))));
  ipcMain.handle('live:audio', own((_e, bytes, session) => hearBlock(bytes, session)));
  ipcMain.handle('live:screens', own(() => screens.panel(allScreens(), config.screen)));
  if (typeof screen.on === 'function') {
    for (const name of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(name, syncScreens);
  }
  // Con el equipo bloqueado o suspendido nadie mira la pantalla ni habla con Live: una observación termina ahí y no
  // gasta más consultas, y un dictado deja de escuchar. Si Electron no ofrece el aviso, la observación sigue acotada
  // por su tope de consultas y de minutos, y el dictado por su tiempo máximo de escucha.
  try {
    for (const name of ['lock-screen', 'suspend']) powerMonitor.on(name, () => { away(); stopListening('El equipo se bloqueó o se suspendió: la escucha se apagó.'); });
  } catch { /* sin avisos del equipo */ }
}

function createPanel() {
  const d = screen.getPrimaryDisplay();
  liveWin = new BrowserWindow({
    width: 430,
    height: 760,
    x: d.bounds.x + Math.max(0, d.bounds.width - 450),
    y: d.bounds.y + 30,
    title: 'AirPilot Live — 3AiS Co.',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    backgroundColor: '#0b0d12',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'live_preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  // Antes de cargar nada: la ventana y la capa muestran solo su página y no reciben permisos web.
  guard.seal(liveWin);
  // El único permiso web que existe: el micrófono, para la ventana de Live y solo mientras la escucha de corrido está encendida.
  guard.denyPermissions(liveWin.webContents.session, (contents) => Boolean(ear) && isOpen() && contents === liveWin.webContents);
}

/**
 * Abre Live con todas sus guardas o no lo abre. Si una no se puede poner, no se carga ninguna página, no queda
 * ninguna ventana ni se atiende ninguna orden, y quien pidió abrir recibe el error.
 */
function open(context) {
  ctx = context;
  loadConfig();
  setup();
  registerIpc();
  try {
    createPanel();
    createOverlay();
  } catch (error) {
    if (liveWin && !liveWin.isDestroyed()) liveWin.destroy();
    liveWin = null;
    close();
    throw error;
  }
  liveWin.on('closed', () => {
    liveWin = null;
    close();
    app.quit();
  });
  liveWin.loadFile(path.join(__dirname, 'live.html'));
  overlayWin.loadFile(path.join(__dirname, 'overlay.html'));
  const auto = app.isPackaged ? '' : (process.env.AIRPILOT_LIVE_TEST || '').trim();
  if (auto) liveWin.webContents.once('did-finish-load', () => setTimeout(() => runner.start(auto), 1200));
}

function close() {
  stopLoop();
  if (ear) { ear.stop(); ear = null; }
  if (voiceServer) { voiceServer.close(); voiceServer = null; }
  for (const key of [STOP_KEY, CONFIRM_KEY]) {
    try { globalShortcut.unregister(key); } catch { /* ya estaba libre */ }
  }
  if (overlayWin && !overlayWin.isDestroyed()) overlayWin.destroy();
  overlayWin = null;
}

module.exports = { open, close, isOpen };
