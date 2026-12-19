'use strict';
/**
 * Uso personal de los clientes oficiales de Windows (Codex y Claude Code).
 * No lee credenciales ni claves de API: usa la sesión que cada cliente conserva.
 */
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MAX_BYTES = 8 * 1024 * 1024;
const SESSION_TIMEOUT = 15000;
const QUERY_TIMEOUT = 240000;
const FABLE = 'claude-fable-5-2';
const MODEL_RE = /^[A-Za-z0-9._:-]{1,64}$/;
const EFFORTS = ['low', 'medium', 'high', 'max'];
const LOGIN = {
  codex: 'Abre Codex y usa «Sign in with ChatGPT» con tu cuenta. No se pudo confirmar esa sesión.',
  claude: 'Abre Claude Code e inicia sesión con tu cuenta de Claude. No se pudo confirmar una sesión de suscripción.'
};
const INVALID = 'El cliente no devolvió una respuesta válida. No se reintentó la consulta.';
const SYSTEM = 'Eres AirPilot, el asistente de escritorio de 3AiS Co. Habla en el idioma de la persona, con respuestas claras y útiles. Tú solo respondes texto en este chat; no afirmes haber realizado acciones en el equipo.';

function supported(provider) {
  return provider === 'codex' || provider === 'claude';
}

function candidatePaths(provider) {
  const home = process.env.USERPROFILE || os.homedir();
  const out = [path.join(home, '.local', 'bin', provider + '.exe')];
  if (provider === 'codex') {
    const appdata = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    const root = path.join(appdata, 'npm', 'node_modules', '@openai');
    for (const pair of [['x64', 'x86_64'], ['arm64', 'aarch64']]) {
      const arch = pair[0], triple = pair[1];
      for (const source of [path.join(root, 'codex', 'node_modules', '@openai'), root]) {
        const folder = path.join(source, 'codex-win32-' + arch, 'vendor', triple + '-pc-windows-msvc');
        out.push(path.join(folder, 'bin', 'codex.exe'));
        out.push(path.join(folder, 'codex', 'codex.exe'));
      }
    }
  }
  return [...new Set(out)];
}

function executable(provider) {
  if (!supported(provider)) throw new Error('Cliente no admitido.');
  for (const file of candidatePaths(provider)) {
    try {
      if (path.isAbsolute(file) && fs.statSync(file).isFile()) return file;
    } catch { /* siguiente */ }
  }
  throw new Error('No encontré el cliente de Windows. Instala ' + (provider === 'codex' ? 'Codex' : 'Claude Code') + ' con su instalador oficial.');
}

function environment() {
  const keep = ['SystemRoot', 'WINDIR', 'SystemDrive', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA',
    'ProgramData', 'ProgramFiles', 'ProgramFiles(x86)', 'TEMP', 'TMP', 'USERNAME',
    'USERDOMAIN', 'HOMEDRIVE', 'HOMEPATH', 'COMSPEC', 'PATHEXT', 'PROCESSOR_ARCHITECTURE'];
  const env = {};
  for (const key of keep) {
    if (process.env[key] !== undefined) env[key] = process.env[key];
  }
  if (env.USERPROFILE) env.HOME = env.USERPROFILE;
  const windowsDir = env.SystemRoot || 'C:\\Windows';
  const git = path.join(env.ProgramFiles || 'C:\\Program Files', 'Git');
  env.PATH = [path.join(windowsDir, 'System32'), windowsDir, path.join(git, 'cmd'), path.join(git, 'bin')].join(path.delimiter);
  env.NO_COLOR = '1';
  env.DISABLE_AUTOUPDATER = '1';
  env.CLAUDE_CODE_SAFE_MODE = '1';
  env.CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC = '1';
  return env;
}

function run(args, folder, options = {}) {
  const timeoutMs = options.timeoutMs || SESSION_TIMEOUT;
  const signal = options.signal;
  const input = options.input === undefined ? null : options.input;
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return resolve(null);
    let child;
    try {
      child = spawn(args[0], args.slice(1), {
        cwd: folder,
        env: environment(),
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      });
    } catch {
      return reject(new Error('No se pudo completar la operación en el cliente oficial. Revisa la instalación.'));
    }
    const out = [], err = [];
    let size = 0, settled = false, timer = null;
    const finish = (fn) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      fn();
    };
    const kill = () => {
      try { if (child.exitCode === null) child.kill(); } catch { /* ya terminó */ }
    };
    const onAbort = () => {
      kill();
      finish(() => resolve(null));
    };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => {
      kill();
      finish(() => reject(new Error('Tiempo agotado. Comprueba el uso en tu cuenta antes de repetir.')));
    }, timeoutMs);
    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BYTES) { kill(); finish(() => reject(new Error(INVALID))); }
      else out.push(chunk);
    });
    child.stderr.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BYTES) { kill(); finish(() => reject(new Error(INVALID))); }
      else err.push(chunk);
    });
    child.on('error', () => finish(() => reject(new Error('No se pudo completar la operación en el cliente oficial. Revisa la instalación.'))));
    child.on('close', (code) => finish(() => resolve({
      code: typeof code === 'number' ? code : 1,
      stdout: Buffer.concat(out).toString('utf8'),
      stderr: Buffer.concat(err).toString('utf8')
    })));
    try {
      if (input !== null) child.stdin.end(input);
      else child.stdin.end();
    } catch { /* proceso cerrado */ }
  });
}

function failure(diagnostics) {
  if (/not_in_accessible_catalog|model_not_found|not supported when using Codex with a ChatGPT account|requires a newer version of Codex/i.test(diagnostics)) {
    throw new Error('Ese modelo no está disponible para tu cuenta en este cliente. Déjalo vacío para usar el predeterminado o elige otro.');
  }
  if (/\b429\b|rate.limit|usage.limit|quota|out of credits|overloaded/i.test(diagnostics)) {
    throw new Error('Límite de uso o saturación. Revisa tu cuota antes de repetir. No se cambió de modelo.');
  }
  if (/\b40[13]\b|unauthorized|not logged in|permission denied/i.test(diagnostics)) {
    throw new Error('El cliente rechazó el acceso. Revisa tu sesión y los permisos del modelo.');
  }
  throw new Error('Falló la consulta. Comprueba el modelo, el nivel de razonamiento y tu cuota en el cliente oficial.');
}

function parseLines(raw, visit) {
  for (const line of String(raw).split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try {
      event = JSON.parse(line);
    } catch {
      throw new Error(INVALID);
    }
    if (!event || typeof event !== 'object') throw new Error(INVALID);
    visit(event);
  }
}

function readCodex(raw) {
  let answer = null, complete = false;
  parseLines(raw, (event) => {
    if (event.type === 'item.completed' && event.item && event.item.type === 'agent_message') {
      answer = event.item.text;
    } else if (event.type === 'turn.completed') {
      complete = true;
    } else if (event.type === 'turn.failed' || event.type === 'error') {
      failure(raw);
    }
  });
  if (!complete || typeof answer !== 'string') throw new Error(INVALID);
  return answer;
}

function readClaude(raw, model) {
  let answer = null, complete = false;
  parseLines(raw, (event) => {
    if (event.type !== 'result') return;
    if (event.is_error !== false || event.subtype !== 'success') failure(raw);
    const usage = event.modelUsage;
    if (model && (!usage || typeof usage !== 'object' || !(model in usage))) {
      throw new Error('Claude Code no confirmó el modelo pedido. Revisa el uso en tu cuenta.');
    }
    answer = event.result;
    complete = true;
  });
  if (!complete || typeof answer !== 'string') throw new Error(INVALID);
  return answer;
}

function buildPrompt(messages) {
  const turns = [];
  for (const message of Array.isArray(messages) ? messages : []) {
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue;
    if (typeof message.content !== 'string' || !message.content.trim()) continue;
    turns.push('[' + (message.role === 'user' ? 'Persona' : 'AirPilot') + ']: ' + message.content);
  }
  if (!turns.length) throw new Error('Escribe un mensaje primero.');
  return SYSTEM + '\n\nConversación:\n' + turns.join('\n\n') +
    '\n\nResponde únicamente como AirPilot al último mensaje de la Persona.';
}

async function sessionStatus(provider, options = {}) {
  const exe = executable(provider);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'airpilot-check-'));
  try {
    const command = provider === 'codex' ? ['login', 'status'] : ['auth', 'status', '--json'];
    const result = await run([exe, ...command], folder, { timeoutMs: SESSION_TIMEOUT, signal: options.signal });
    if (result === null) return null;
    const code = result.code, stdout = result.stdout, stderr = result.stderr;
    if (code) throw new Error(LOGIN[provider]);
    if (provider === 'codex') {
      const status = (stdout + '\n' + stderr).trim();
      if (/^Logged in (?:with|using) ChatGPT\s*$/im.test(status) &&
          !/api[ _-]?key|access[ _-]?token|provided token/i.test(status)) {
        return { session: 'ChatGPT', plan: '' };
      }
    } else {
      let info = null;
      try { info = JSON.parse(stdout); } catch { info = null; }
      if (info && typeof info === 'object' && info.loggedIn === true &&
          info.authMethod === 'claude.ai' && !info.apiKeySource &&
          (info.apiProvider === null || info.apiProvider === undefined || info.apiProvider === 'firstParty')) {
        const plan = String(info.subscriptionType || '').toLowerCase();
        return { session: 'Claude', plan: ['max', 'ultra', 'pro'].includes(plan) ? plan : '' };
      }
    }
    throw new Error(LOGIN[provider]);
  } finally {
    try { fs.rmSync(folder, { recursive: true, force: true }); } catch { /* temporal */ }
  }
}

async function ask(options) {
  const provider = options.provider;
  const model = options.model;
  const effort = EFFORTS.includes(options.effort) ? options.effort : 'max';
  const messages = options.messages;
  const signal = options.signal;
  if (!supported(provider)) throw new Error('Cliente no admitido.');
  if (typeof model !== 'string' || (model !== '' && !MODEL_RE.test(model))) throw new Error('Modelo no válido.');
  const exe = executable(provider);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'airpilot-'));
  try {
    let status;
    if (options.skipCheck) {
      status = { session: provider === 'codex' ? 'ChatGPT' : 'Claude', plan: options.plan || '' };
    } else {
      status = await sessionStatus(provider, { signal });
      if (status === null || (signal && signal.aborted)) return null;
    }
    if (provider === 'claude' && model === FABLE && !['max', 'ultra'].includes(status.plan)) {
      throw new Error('Fable requiere un plan Max o Ultra identificado en este modo. Elige Opus 5.5 o revisa Claude Code.');
    }
    const prompt = (typeof options.prompt === 'string' && options.prompt.trim()) ? options.prompt : buildPrompt(messages);
    let args, input;
    if (provider === 'codex') {
      args = [exe, 'exec', '--ignore-user-config', '--ephemeral', '--skip-git-repo-check',
        '--sandbox', 'read-only', '--color', 'never'];
      if (model) args.push('--model', model);
      for (const config of ['model_reasoning_effort="' + effort + '"', 'approval_policy="never"', 'web_search="disabled"',
        'features.shell_tool=false', 'features.unified_exec=false', 'features.apps=false',
        'features.multi_agent=false', 'project_doc_max_bytes=0', 'mcp_servers={}']) {
        args.push('-c', config);
      }
      if (options.frame) {
        const img = path.join(folder, 'frame.jpg');
        fs.writeFileSync(img, Buffer.from(options.frame, 'base64'));
        args.push('--image', img);
      }
      args.push('--json', '-');
      input = prompt;
    } else {
      args = [exe, '-p'];
      if (model) args.push('--model', model);
      args.push('--effort', effort, '--safe-mode', '--restricted',
        '--settings', '{"switchModelsOnFlag":false}', '--prompt-suggestions', 'false',
        '--tools', '', '--strict-mcp-config', '--permission-mode', 'dontAsk',
        '--permission-prompts', 'none', '--disable-slash-commands', '--no-chrome',
        '--no-session-persistence', '--input-format', 'stream-json', '--output-format',
        'stream-json', '--verbose');
      const content = [];
      if (options.frame) content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: options.frame } });
      content.push({ type: 'text', text: prompt });
      const item = {
        type: 'user',
        message: { role: 'user', content },
        session_id: '',
        parent_tool_use_id: null
      };
      input = JSON.stringify(item) + '\n';
    }
    const result = await run(args, folder, { input, timeoutMs: options.timeoutMs || QUERY_TIMEOUT, signal });
    if (result === null || (signal && signal.aborted)) return null;
    if (result.code) failure(result.stderr + '\n' + result.stdout);
    return provider === 'codex' ? readCodex(result.stdout) : readClaude(result.stdout, model);
  } finally {
    try { fs.rmSync(folder, { recursive: true, force: true }); } catch { /* temporal */ }
  }
}

module.exports = {
  EFFORTS,
  FABLE,
  MODELS: { codex: ['', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-5.6-luna'], claude: ['', FABLE, 'claude-opus-5-5'] },
  supported,
  candidatePaths,
  executable,
  environment,
  sessionStatus,
  ask,
  buildPrompt,
  readCodex,
  readClaude,
  failure
};
