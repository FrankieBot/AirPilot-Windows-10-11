"""Un turno de AirPilot Live contra Codex o Claude Code (imagen opcional)."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from . import subscriptions


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        print(json.dumps({"ok": False, "error": "JSON inválido"}))
        return
    provider = data.get("provider")
    model = data.get("model") or ""
    prompt = data.get("prompt") or ""
    frame = data.get("frame") or None
    stop = threading.Event()
    if provider not in ("codex", "claude") or not prompt.strip():
        print(json.dumps({"ok": False, "error": "Proveedor o instrucción no válida."}))
        return
    try:
        exe = subscriptions.executable(provider)
        with tempfile.TemporaryDirectory(prefix="airpilot-live-") as folder:
            status = subscriptions._session(provider, exe, Path(folder), stop)
            if status is None:
                raise ValueError("Cancelado.")
            if provider == "claude" and model == subscriptions.FABLE and status.get("plan") not in ("max", "ultra"):
                raise ValueError("Fable requiere un plan Max o Ultra.")
            if provider == "codex":
                args, payload = subscriptions._codex(exe, model, folder, prompt, frame)
            else:
                args, payload = subscriptions._claude(exe, model, prompt, frame)
            result = subscriptions.run(args, folder, stop, payload, timeout=150)
            if result is None:
                raise ValueError("Cancelado.")
            code, out, err = result
            if code:
                subscriptions._failure(err + "\n" + out)
            text = subscriptions._read(provider, model, out)
            print(json.dumps({"ok": True, "text": text}, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
