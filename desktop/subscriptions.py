"""Personal, interactive use of unmodified Windows clients. Never handle login secrets."""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time

from .words import say

FABLE = "claude-fable-5-2"
MODELS = {"codex": ("gpt-6.3-astra",), "claude": (FABLE, "claude-opus-5-5")}
MAX_BYTES = 8 * 1024 * 1024
INVALID = "El cliente no devolvió una respuesta válida. No se reintentó la consulta."
LOGIN = {
    "codex": "Abre Codex y usa «Sign in with ChatGPT» con tu cuenta. No se pudo confirmar esa sesión.",
    "claude": "Abre Claude Code e inicia sesión con tu cuenta de Claude. No se pudo confirmar una sesión de suscripción."
}


def supported(provider):
    return isinstance(provider, str) and provider in MODELS


def executable(provider):
    if not supported(provider):
        raise ValueError("Cliente no admitido.")
    home = Path(os.environ.get("USERPROFILE", ""))
    paths = [home / ".local/bin" / (provider + ".exe")]
    if provider == "codex":
        root = Path(os.environ.get("APPDATA", "")) / "npm/node_modules/@openai"
        for arch, triple in (("x64", "x86_64"), ("arm64", "aarch64")):
            for source in [root / "codex/node_modules/@openai", root]:
                folder = source / ("codex-win32-" + arch) / "vendor" / (triple + "-pc-windows-msvc")
                paths.extend([folder / "bin/codex.exe", folder / "codex/codex.exe"])
    for path in paths:
        if sys.platform == "win32" and path.is_absolute() and path.is_file():
            return path
    raise ValueError("No encontré el cliente de Windows. Revisa la instalación en la guía de suscripciones.")


def environment():
    # Do not inherit keys, custom endpoints, other profiles or runtime injection flags.
    keep = ("SystemRoot", "WINDIR", "SystemDrive", "USERPROFILE", "APPDATA", "LOCALAPPDATA",
            "ProgramData", "ProgramFiles", "ProgramFiles(x86)", "TEMP", "TMP", "USERNAME",
            "USERDOMAIN", "HOMEDRIVE", "HOMEPATH", "COMSPEC", "PATHEXT", "PROCESSOR_ARCHITECTURE")
    env = {key: os.environ[key] for key in keep if key in os.environ}
    if env.get("USERPROFILE"):
        env["HOME"] = env["USERPROFILE"]
    windows = Path(env.get("SystemRoot", r"C:\Windows"))
    git = Path(env.get("ProgramFiles", r"C:\Program Files")) / "Git"
    env.update(PATH=os.pathsep.join(map(str, [windows / "System32", windows, git / "cmd", git / "bin"])),
               NO_COLOR="1", DISABLE_AUTOUPDATER="1", CLAUDE_CODE_SAFE_MODE="1",
               CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC="1")
    return env


def run(args, folder, stop, payload=b"", timeout=15):
    """No shell, no command-line user data and no child output in logs or error messages."""
    if stop.is_set():
        return None
    try:
        process = subprocess.Popen([str(part) for part in args], cwd=folder, shell=False,
                                   env=environment(), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
                                   stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        deadline = time.monotonic() + timeout
        try:
            while not stop.is_set():
                if time.monotonic() >= deadline:
                    raise ValueError("Tiempo agotado. Comprueba el uso en tu cuenta antes de repetir.")
                try:
                    out, err = process.communicate(payload, timeout=0.25)
                    if stop.is_set():
                        return None
                    if len(out) + len(err) > MAX_BYTES:
                        raise ValueError(INVALID)
                    return process.returncode, out.decode("utf-8", "replace"), err.decode("utf-8", "replace")
                except subprocess.TimeoutExpired:
                    payload = None  # communicate has already taken the input, never duplicate it
            return None
        finally:
            if process.poll() is None:
                process.kill()
                process.communicate(timeout=3)
    except (OSError, subprocess.SubprocessError):
        raise ValueError("No se pudo completar la operación en el cliente oficial. Revisa la instalación.") from None


def _session(provider, exe, folder, stop):
    command = ["login", "status"] if provider == "codex" else ["auth", "status", "--json"]
    result = run([exe, *command], folder, stop)
    if result is None:
        return None
    code, out, err = result
    if code:
        raise ValueError(LOGIN[provider])
    if provider == "codex":
        status = (out + "\n" + err).strip()
        if re.search(r"(?im)^Logged in (?:with|using) ChatGPT\s*$", status) and not re.search(
                r"(?i)api[ _-]?key|access[ _-]?token|provided token", status):
            return {"session": "ChatGPT", "plan": ""}
    else:
        try:
            info = json.loads(out)
        except (ValueError, RecursionError):
            info = None
        if (isinstance(info, dict) and info.get("loggedIn") is True
                and info.get("authMethod") == "claude.ai" and not info.get("apiKeySource")
                and info.get("apiProvider") in (None, "firstParty")):
            plan = str(info.get("subscriptionType", "")).lower()
            return {"session": "Claude", "plan": plan if plan in ("max", "ultra", "pro") else ""}
    raise ValueError(LOGIN[provider])


def check(provider, stop):
    exe = executable(provider)
    with tempfile.TemporaryDirectory(prefix="airpilot-check-") as folder:
        return _session(provider, exe, folder, stop) or {}


def validate(data):
    provider, model = data.get("provider"), data.get("model")
    if not supported(provider) or model not in MODELS[provider]:
        raise ValueError("Ese modelo no está disponible en este cliente.")
    if data.get("approve") is not True or data.get("acceptUsage") is not True:
        raise ValueError("Revisa el destino y acepta el posible consumo de créditos de esta consulta.")
    if data.get("frame") is not None and data.get("approveImage") is not True:
        raise ValueError("Revisa y aprueba la imagen antes de enviarla.")


def _codex(exe, model, folder, prompt, frame):
    args = [exe, "exec", "--ignore-user-config", "--ephemeral", "--skip-git-repo-check",
            "--sandbox", "read-only", "--model", model, "--color", "never"]
    for config in ('model_reasoning_effort="max"', 'approval_policy="never"', 'web_search="disabled"',
                   'features.shell_tool=false', 'features.unified_exec=false', 'features.apps=false',
                   'features.multi_agent=false', 'project_doc_max_bytes=0', 'mcp_servers={}'):
        args.extend(["-c", config])
    if frame:
        image = Path(folder) / "frame.jpg"
        image.write_bytes(base64.b64decode(frame, validate=True))
        args.extend(["--image", image])
    return [*args, "--json", "-"], prompt.encode("utf-8")


def _claude(exe, model, prompt, frame):
    args = [exe, "-p", "--model", model, "--effort", "max", "--safe-mode", "--restricted",
            "--settings", '{"switchModelsOnFlag":false}', "--prompt-suggestions", "false",
            "--tools", "", "--strict-mcp-config", "--permission-mode", "dontAsk",
            "--permission-prompts", "none", "--disable-slash-commands", "--no-chrome",
            "--no-session-persistence", "--input-format", "stream-json", "--output-format",
            "stream-json", "--verbose"]
    content = []
    if frame:
        content.append({"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": frame}})
    content.append({"type": "text", "text": prompt})
    item = {"type": "user", "message": {"role": "user", "content": content},
            "session_id": "", "parent_tool_use_id": None}
    return args, (json.dumps(item, ensure_ascii=False) + "\n").encode("utf-8")


def _failure(diagnostics):
    if re.search(r"(?i)\b429\b|rate.limit|usage.limit|quota|out of credits|overloaded", diagnostics):
        raise ValueError("Límite de uso o saturación. Revisa tu cuota antes de repetir. No se cambió de modelo.")
    if re.search(r"(?i)\b40[13]\b|unauthorized|not logged in|permission denied", diagnostics):
        raise ValueError("El cliente rechazó el acceso. Revisa tu sesión y los permisos del modelo.")
    raise ValueError("Falló la consulta. Comprueba el modelo, el nivel Max y tu cuota en el cliente oficial.")


def _read(provider, model, raw):
    answer, complete = None, False
    try:
        for line in raw.splitlines():
            if not line.strip():
                continue
            event = json.loads(line)
            kind = event["type"]
            if provider == "codex":
                if kind == "item.completed" and event["item"]["type"] == "agent_message":
                    answer = event["item"]["text"]
                elif kind == "turn.completed":
                    complete = True
                elif kind in ("turn.failed", "error"):
                    _failure(raw)
            elif kind == "result":
                if event.get("is_error") is not False or event.get("subtype") != "success":
                    _failure(raw)
                usage = event.get("modelUsage")
                if not isinstance(usage, dict) or model not in usage:
                    raise ValueError("Claude Code no confirmó el modelo pedido. Revisa el uso en tu cuenta.")
                answer, complete = event["result"], True
    except (json.JSONDecodeError, KeyError, TypeError, RecursionError):
        raise ValueError(INVALID) from None
    if not complete or not isinstance(answer, str):
        raise ValueError(INVALID)
    fenced = re.fullmatch(r"\s*```(?:json)?\s*(\{.*\})\s*```\s*", answer, re.S | re.I)
    return fenced.group(1) if fenced else answer


def answer(data, messages, stop, lang="es"):
    """Only called with validated text, history, preferences and one optional JPEG."""
    validate(data)
    provider, model, frame = data["provider"], data["model"], data.get("frame")
    exe = executable(provider)
    with tempfile.TemporaryDirectory(prefix="airpilot-") as folder:
        status = _session(provider, exe, folder, stop)
        if not status or stop.is_set():
            return None
        if model == FABLE and status["plan"] not in ("max", "ultra"):
            raise ValueError("Fable requiere un plan Max o Ultra identificado en este modo. Elige Opus 5.5 o revisa Claude Code.")
        prompt = (messages[0]["content"] + say("\nNo uses herramientas ni archivos. Devuelve solo el JSON solicitado."
                                               "\nConversación en JSON. Responde a la última pregunta.\n", lang) +
                  json.dumps(messages[1:], ensure_ascii=False))
        args, payload = (_codex(exe, model, folder, prompt, frame) if provider == "codex"
                         else _claude(exe, model, prompt, frame))
        result = run(args, folder, stop, payload, timeout=180)
        if result is None or stop.is_set():
            return None
        code, out, err = result
        if code:
            _failure(err + "\n" + out)
        return _read(provider, model, out)
