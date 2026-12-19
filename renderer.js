const $ = (sel) => document.querySelector(sel);

const PROVIDER_LABELS = {
  codex: 'ChatGPT · Codex',
  claude: 'Claude · Claude Code',
  api: 'API compatible'
};
const PROVIDER_MODELS = {
  codex: ['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-5.6-luna'],
  claude: ['claude-opus-5-5', 'claude-fable-5-2'],
  api: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4.1']
};

const els = {
  newChat: $('#newChat'),
  sessionList: $('#sessionList'),
  chatTitle: $('#chatTitle'),
  messages: $('#messages'),
  input: $('#input'),
  sendBtn: $('#sendBtn'),
  openSettings: $('#openSettings'),
  settingsModal: $('#settingsModal'),
  settingsForm: $('#settingsForm'),
  provider: $('#provider'),
  model: $('#model'),
  modelList: $('#modelList'),
  modelField: $('#modelField'),
  effort: $('#effort'),
  effortField: $('#effortField'),
  baseUrl: $('#baseUrl'),
  baseUrlField: $('#baseUrlField'),
  apiKey: $('#apiKey'),
  apiKeyField: $('#apiKeyField'),
  sessionRow: $('#sessionRow'),
  checkSession: $('#checkSession'),
  sessionResult: $('#sessionResult'),
  closeSettings: $('#closeSettings'),
  providerBadge: $('#providerBadge'),
  versionLabel: $('#versionLabel')
};

const STORAGE_KEY = 'airpilot.sessions.v1';
let sessions = [];
let activeId = null;
let sending = false;
let config = null;

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadSessions() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    sessions = Array.isArray(parsed) ? parsed : [];
  } catch {
    sessions = [];
  }
  if (!sessions.length) {
    const s = { id: uid(), title: 'Nuevo chat', messages: [] };
    sessions = [s];
    activeId = s.id;
  } else {
    activeId = sessions[0].id;
  }
}

function saveSessions() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
}

function active() {
  return sessions.find((s) => s.id === activeId);
}

function renderSessions() {
  els.sessionList.innerHTML = '';
  sessions.forEach((s) => {
    const row = document.createElement('div');
    row.className = 'session' + (s.id === activeId ? ' active' : '');
    const label = document.createElement('span');
    label.className = 'session-title';
    label.textContent = s.title || 'Nuevo chat';
    row.appendChild(label);
    const del = document.createElement('button');
    del.className = 'session-del';
    del.textContent = '×';
    del.title = 'Eliminar chat';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteSession(s.id);
    });
    row.appendChild(del);
    row.addEventListener('click', () => {
      activeId = s.id;
      renderAll();
    });
    els.sessionList.appendChild(row);
  });
}

function deleteSession(id) {
  sessions = sessions.filter((s) => s.id !== id);
  if (!sessions.length) sessions = [{ id: uid(), title: 'Nuevo chat', messages: [] }];
  if (!sessions.some((s) => s.id === activeId)) activeId = sessions[0].id;
  saveSessions();
  renderAll();
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function formatContent(text) {
  return escapeHtml(text).replace(/\n/g, '<br>');
}

function addMessageNode(role, content) {
  const wrap = document.createElement('div');
  wrap.className = 'msg ' + role;
  const avatar = document.createElement('div');
  avatar.className = 'avatar';
  avatar.textContent = role === 'user' ? 'TÚ' : 'A';
  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  bubble.innerHTML = formatContent(content);
  wrap.appendChild(avatar);
  wrap.appendChild(bubble);
  els.messages.appendChild(wrap);
  els.messages.scrollTop = els.messages.scrollHeight;
  return wrap;
}

function providerLabel() {
  return PROVIDER_LABELS[(config && config.provider) || 'codex'] || 'AirPilot';
}

function renderProviderBadge() {
  els.providerBadge.textContent = providerLabel();
}

function renderWelcome() {
  const box = document.createElement('div');
  box.className = 'welcome';
  box.innerHTML = `
    <div class="welcome-logo">A</div>
    <h2>¿En qué puedo ayudarte hoy?</h2>
    <p>AirPilot · asistente de escritorio de 3AiS Co. · ${escapeHtml(providerLabel())}</p>
    <div class="chips">
      <button class="chip" data-prompt="Explícame cómo funciona AirPilot">Explícame cómo funciona AirPilot</button>
      <button class="chip" data-prompt="Ayúdame a redactar un correo para un cliente">Ayúdame a redactar un correo para un cliente</button>
      <button class="chip" data-prompt="Dame ideas para automatizar mi negocio">Dame ideas para automatizar mi negocio</button>
    </div>`;
  box.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => sendMessage(chip.dataset.prompt || ''));
  });
  els.messages.appendChild(box);
}

function renderMessages() {
  els.messages.innerHTML = '';
  const s = active();
  els.chatTitle.textContent = s.title || 'Nuevo chat';
  if (!s.messages.length) {
    renderWelcome();
    return;
  }
  s.messages.forEach((m) => addMessageNode(m.role, m.content));
}

function setSendingState(isSending) {
  sending = isSending;
  els.sendBtn.classList.toggle('stop', isSending);
  els.sendBtn.textContent = isSending ? '■' : '➤';
  els.sendBtn.title = isSending ? 'Detener' : 'Enviar';
}

async function sendMessage(text) {
  const content = text.trim();
  if (!content || sending) return;
  setSendingState(true);

  const s = active();
  if (!s.messages.length) {
    s.title = content.slice(0, 38) + (content.length > 38 ? '…' : '');
  }
  s.messages.push({ role: 'user', content });
  saveSessions();
  renderSessions();
  renderMessages();

  const typing = document.createElement('div');
  typing.className = 'msg assistant typing';
  typing.innerHTML = '<div class="avatar">A</div><div class="bubble">AirPilot está escribiendo…</div>';
  els.messages.appendChild(typing);
  els.messages.scrollTop = els.messages.scrollHeight;

  let reply = '';
  let cancelled = false;
  try {
    const res = await window.airpilot.send(
      s.messages.map((m) => ({ role: m.role, content: m.content }))
    );
    if (res && res.cancelled) {
      cancelled = true;
    } else if (res && res.ok) {
      reply = res.content || '(Respuesta vacía)';
    } else {
      reply = '⚠ ' + ((res && res.error) || 'No se pudo obtener la respuesta.');
    }
  } catch (err) {
    reply = '⚠ Error inesperado: ' + (err && err.message ? err.message : String(err));
  }

  if (!cancelled) {
    s.messages.push({ role: 'assistant', content: reply });
    saveSessions();
  }
  setSendingState(false);
  renderMessages();
  if (cancelled) showToast('Consulta cancelada');
  els.input.focus();
}

function renderAll() {
  renderSessions();
  renderMessages();
}

function showToast(text) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = text;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 2200);
}

function autoGrow() {
  els.input.style.height = 'auto';
  els.input.style.height = Math.min(els.input.scrollHeight, 160) + 'px';
}

function currentProvider() {
  return els.provider.value;
}

function updateSettingsFields() {
  const provider = currentProvider();
  const isApi = provider === 'api';
  els.effortField.classList.toggle('hidden', isApi);
  els.baseUrlField.classList.toggle('hidden', !isApi);
  els.apiKeyField.classList.toggle('hidden', !isApi);
  els.sessionRow.classList.toggle('hidden', isApi);
  els.sessionResult.textContent = '';
  els.modelList.innerHTML = '';
  for (const name of PROVIDER_MODELS[provider] || []) {
    const opt = document.createElement('option');
    opt.value = name;
    els.modelList.appendChild(opt);
  }
  if (!config) return;
  if (isApi) {
    els.model.value = (config.api && config.api.model) || '';
    els.baseUrl.value = (config.api && config.api.baseUrl) || '';
    els.apiKey.value = (config.api && config.api.apiKey) || '';
  } else {
    els.model.value = (config.models && config.models[provider]) || '';
  }
  els.model.placeholder = provider === 'codex'
    ? 'predeterminado del cliente'
    : (provider === 'claude' ? 'claude-opus-5-5' : 'gpt-4o-mini');
  els.effort.value = config.effort || 'max';
}

els.newChat.addEventListener('click', () => {
  const cur = active();
  if (cur && !cur.messages.length) {
    els.input.focus();
    return;
  }
  const s = { id: uid(), title: 'Nuevo chat', messages: [] };
  sessions.unshift(s);
  activeId = s.id;
  saveSessions();
  renderAll();
  els.input.focus();
});

els.sendBtn.addEventListener('click', () => {
  if (sending) {
    window.airpilot.abort();
    return;
  }
  const text = els.input.value;
  els.input.value = '';
  autoGrow();
  sendMessage(text);
});

els.input.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    if (!sending) els.sendBtn.click();
  }
});

els.input.addEventListener('input', autoGrow);

els.openSettings.addEventListener('click', async () => {
  try {
    config = await window.airpilot.getConfig();
  } catch { /* mantener config actual */ }
  if (config) {
    els.provider.value = config.provider || 'codex';
    updateSettingsFields();
  }
  els.settingsModal.classList.remove('hidden');
});

els.provider.addEventListener('change', updateSettingsFields);

els.closeSettings.addEventListener('click', () => {
  els.settingsModal.classList.add('hidden');
});

els.settingsModal.addEventListener('click', (e) => {
  if (e.target === els.settingsModal) els.settingsModal.classList.add('hidden');
});

els.checkSession.addEventListener('click', async () => {
  const provider = currentProvider();
  if (provider === 'api') return;
  els.sessionResult.textContent = 'Comprobando…';
  els.sessionResult.classList.remove('ok', 'error');
  try {
    const res = await window.airpilot.checkSession(provider);
    if (res && res.ok) {
      els.sessionResult.textContent = '✓ ' + (res.text || ('Sesión activa: ' + res.session));
      els.sessionResult.classList.add('ok');
    } else {
      els.sessionResult.textContent = (res && res.error) || 'No se pudo comprobar la sesión.';
      els.sessionResult.classList.add('error');
    }
  } catch (err) {
    els.sessionResult.textContent = 'Error: ' + (err && err.message ? err.message : String(err));
    els.sessionResult.classList.add('error');
  }
});

els.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const provider = currentProvider();
  const patch = { provider, effort: els.effort.value, models: {}, api: {} };
  if (config) {
    patch.models = { ...config.models };
    patch.api = { ...config.api };
  }
  if (provider === 'api') {
    patch.api.model = els.model.value.trim();
    patch.api.baseUrl = els.baseUrl.value.trim();
    patch.api.apiKey = els.apiKey.value.trim();
  } else {
    patch.models[provider] = els.model.value.trim();
  }
  try {
    config = await window.airpilot.setConfig(patch);
  } catch { /* sin cambios */ }
  els.settingsModal.classList.add('hidden');
  renderProviderBadge();
  if (active() && !active().messages.length) renderMessages();
  showToast('Ajustes guardados');
});

(async () => {
  loadSessions();
  try {
    config = await window.airpilot.getConfig();
  } catch { /* valores por defecto */ }
  renderProviderBadge();
  renderAll();
  try {
    const info = await window.airpilot.info();
    let label = 'v' + info.version;
    if (info.rtc && info.rtc.ok) {
      label += ' · RTC ' + info.rtc.version;
      els.versionLabel.title = info.rtc.detail || '';
    }
    els.versionLabel.textContent = label;
  } catch { /* noop */ }
})();
