'use strict';
/** Proveedor alternativo: cualquier API compatible con OpenAI (requiere clave). */

function demoAnswer() {
  return 'Estoy en modo demo: aún no hay una API key configurada.\n\n' +
    'Abre Ajustes (⚙) y elige ChatGPT (Codex) o Claude (Claude Code) para usar tu suscripción sin clave, ' +
    'o añade una URL base, un modelo y una API key de un proveedor compatible con OpenAI.';
}

async function chat(options) {
  const baseUrl = String(options.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const apiKey = typeof options.apiKey === 'string' ? options.apiKey.trim() : '';
  const model = typeof options.model === 'string' ? options.model.trim() : '';
  const messages = Array.isArray(options.messages) ? options.messages : [];
  if (!apiKey) return demoAnswer();
  if (!model) throw new Error('Falta el nombre del modelo.');
  let res;
  try {
    res = await fetch(baseUrl + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + apiKey },
      body: JSON.stringify({ model, messages, stream: false }),
      signal: options.signal
    });
  } catch (err) {
    if (err && err.name === 'AbortError') return null;
    throw new Error('No se pudo conectar con el proveedor: ' + (err && err.message ? err.message : String(err)));
  }
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = null; }
  if (!res.ok) {
    const detail = (data && data.error && data.error.message) || text.slice(0, 300) || res.statusText;
    throw new Error('Error ' + res.status + ': ' + detail);
  }
  const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  return typeof content === 'string' && content ? content : '(Respuesta vacía)';
}

module.exports = { chat, demoAnswer };
