"""AirPilot for Windows. Private, per-run loopback server with no access to arbitrary paths."""
import argparse
import hmac
import json
import os
from pathlib import Path
import secrets
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from desktop import brain, hands, native, screens, subscriptions, words
from desktop.layer import Uncertain

UI = Path(__file__).resolve().parent / "ui"
ROUTES = {"/" + name: UI / name for name in ("i18n.mjs", "board.mjs", "layer.mjs", "tasks.mjs", "app.mjs", "desk.css", "gesture.mjs",
                                             "mesh.mjs", "logic.mjs", "target.mjs", "icon.svg")}
ROUTES["/"] = UI / "index.html"
ROUTES["/demo"] = UI / "index.html"
ROUTES.update({"/hands/" + key: hands.ROOT / key for key in hands.FILES})
TYPES = {".mjs":"text/javascript", ".js":"text/javascript", ".wasm":"application/wasm",
         ".html":"text/html; charset=utf-8", ".css":"text/css", ".svg":"image/svg+xml"}
POLICY = ("default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; "
          "style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; "
          "media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
MAX_BODY = 1850000
START = {"/", "/demo"}  # The only addresses that take a query, and only to choose the language.
QUERIES = {"lang=" + code for code in words.LANGUAGES}


class Pilot(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False
    request_queue_size = 16

    def __init__(self, port=0, demo=False):
        super().__init__(("127.0.0.1", port), Handler)
        self.demo = demo
        self.host = "127.0.0.1:" + str(self.server_port)
        self.origin = "http://" + self.host
        self.token = secrets.token_urlsafe(32)
        self.last = time.monotonic()
        self.lock = threading.Lock()
        self.pending = None
        self.used = set()

    def cancel(self):
        with self.lock:
            if self.pending:
                self.pending.set()
        if not self.demo:
            native.layer_host.close()

    def dispatch(self, path, data, lang="es"):
        """Texts stay in Spanish in here, where they are decided on. `lang` is the language of the page: Windows
        and the guide are told only when it is English, and the message of an action is translated on the way out."""
        named = {"lang": lang} if lang == "en" else {}
        self.last = time.monotonic()
        if path == "/ping":
            return {"ok": True}
        if path == "/stop":
            self.cancel()
            return {"ok": True}
        if path == "/exit":
            self.cancel()
            threading.Thread(target=self.shutdown, daemon=True).start()
            return {"ok": True}
        if self.demo:
            raise ValueError("La simulación no tiene acceso a Windows, sensores ni modelos.")
        if path == "/models":
            return {"models": brain.models(data.get("provider", "ollama"))}
        if path == "/ready":
            return {"hands": hands.ready(), "windows": sys.platform == "win32"}
        if path == "/screens":
            # Bounds and scale only, so the page can number the screens. No pixels are read.
            return {"screens": [list(m) for m in screens.monitors()]}
        if path not in {"/action", "/ask", "/setup-hands", "/check-client"}:
            raise ValueError("Ruta desconocida.")
        rid = data.get("id")
        if not isinstance(rid, str) or not 8 <= len(rid) <= 80:
            raise ValueError("Falta el identificador.")
        with self.lock:
            if self.pending is not None:
                raise ValueError("Termina o cancela la acción anterior.")
            if rid in self.used or len(self.used) >= 10000:
                raise ValueError("Orden duplicada o sesión agotada.")
            self.used.add(rid)
            self.pending = signal = threading.Event()
        try:
            if path == "/ask":
                return brain.answer(data, signal, **named)
            if data.get("approve") is not True:
                raise ValueError("Confirma antes de continuar.")
            if path == "/check-client":
                return subscriptions.check(data.get("provider"), signal)
            if path == "/setup-hands":
                hands.install(signal)
                return {"hands": hands.ready()}
            args = (data.get("kind"), data.get("value", ""), signal)
            message = native.perform(*args, **{key: data[key] for key in ("point", "screen") if key in data}, **named)
            placed = {"screen": message.screen} if isinstance(message, native.Placed) else {}
            cancelled = signal.is_set() or message.startswith(("Cancelado", "Anotación cancelada"))
            return {"message":words.say(message, lang), "cancelled":cancelled, **placed}
        finally:
            with self.lock:
                self.pending = None


class Handler(BaseHTTPRequestHandler):
    server_version = "AirPilot"
    sys_version = ""

    def setup(self):
        self.request.settimeout(6)
        super().setup()

    def log_message(self, *args):
        pass

    def reply(self, status, obj, mime="application/json"):
        body = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        try:
            self.send_response(status)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Security-Policy", POLICY)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Cross-Origin-Resource-Policy", "same-origin")
            self.send_header("Permissions-Policy", "camera=(), microphone=(), display-capture=(), geolocation=()"
                             if self.server.demo else "camera=(self), microphone=(self), display-capture=(self), geolocation=()")
            self.end_headers()
            self.wfile.write(body)
        except (OSError, TimeoutError):
            pass

    def do_GET(self):
        path, asks, query = self.path.partition("?")
        if (self.headers.get("Host") != self.server.host or path not in ROUTES
                or asks and (path not in START or query not in QUERIES)):
            return self.reply(404, {})
        file = ROUTES[path]
        try:
            raw = file.read_bytes()
        except OSError:
            return self.reply(404, {})
        self.reply(200, raw, TYPES.get(file.suffix, "application/octet-stream"))

    def do_POST(self):
        lang = words.language(self.headers.get("X-AirPilot-Lang"))
        if (self.headers.get("Host") != self.server.host or self.headers.get("Origin") != self.server.origin
                or not hmac.compare_digest(self.headers.get("X-AirPilot", "").encode(), self.server.token.encode())):
            return self.reply(403, {"error":words.say("Sesión no válida. Abre AirPilot desde Iniciar.cmd.", lang)})
        if self.headers.get_content_type() != "application/json" or self.headers.get("Transfer-Encoding"):
            return self.reply(415, {})
        try:
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 < size <= MAX_BODY:
                return self.reply(413, {"error":words.say("Solicitud demasiado grande o vacía.", lang)})
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError("Petición inválida.")
            result = self.server.dispatch(self.path, data, lang)
        except (UnicodeError, json.JSONDecodeError, RecursionError):
            return self.reply(400, {"error":words.say("Formato no válido.", lang)})
        except ValueError as exc:
            # "manual" tells the page that nothing was drawn and manual placement is still available.
            doubt = {"manual":True, "code":exc.code} if isinstance(exc, Uncertain) else {}
            text = exc.args[0] if exc.args and isinstance(exc.args[0], str) else str(exc)
            return self.reply(400, {"error":words.say(text, lang)[:220], **doubt})
        except Exception:
            return self.reply(500, {"error":words.say("No se pudo completar la operación. Comprueba Windows y vuelve a intentar.", lang)})
        self.reply(200, result)


def open_app(url):
    for base, rel in (("ProgramFiles", "Google/Chrome/Application/chrome.exe"),
                      ("LOCALAPPDATA", "Google/Chrome/Application/chrome.exe"),
                      ("ProgramFiles(x86)", "Microsoft/Edge/Application/msedge.exe")):
        if not os.getenv(base):
            continue
        exe = Path(os.environ[base]) / rel
        if exe.is_file():
            subprocess.Popen([str(exe), "--app=" + url, "--window-size=1350,860"])
            return
    if not webbrowser.open(url):
        raise RuntimeError("No hay navegador disponible.")


def options(argv=None):
    parser = argparse.ArgumentParser()
    parser.add_argument("--demo", action="store_true", help="Disable device, model and desktop access")
    parser.add_argument("--preview", action="store_true", help="Serve static UI without launching a browser or showing any key")
    parser.add_argument("--lang", choices=words.LANGUAGES, help="Language of the interface: es or en")
    return parser.parse_args(argv)


def address(origin, token, demo, lang):
    """Where the page opens. Without a language the page follows the browser."""
    return origin + ("/demo" if demo else "/") + ("?lang=" + lang if lang else "") + "#" + token


def console(lang):
    """How the console speaks: in the chosen language, or in both until one is chosen."""
    return (lambda text: words.say(text, lang)) if lang else words.both


def main():
    args = options()
    tell = console(args.lang)
    if sys.platform == "win32":
        try:
            native.u.SetProcessDpiAwarenessContext(native.c.c_void_p(-4))
        except AttributeError:
            native.u.SetProcessDPIAware()
    with Pilot(demo=args.demo or args.preview) as server:
        print("AirPilot  /  local  /  " + server.origin + tell("  /  Ctrl+C para cerrar"), flush=True)
        if not args.preview:
            try:
                open_app(address(server.origin, server.token, args.demo, args.lang))
            except RuntimeError as exc:
                raise SystemExit(tell(exc.args[0])) from None
        def expire():
            while True:
                time.sleep(10)
                if time.monotonic() - server.last > (1800 if args.preview else 185):
                    server.cancel()
                    server.shutdown()
                    break
        threading.Thread(target=expire, daemon=True).start()
        try:
            server.serve_forever(poll_interval=0.25)
        except KeyboardInterrupt:
            pass
        finally:
            server.cancel()


if __name__ == "__main__":
    main()
