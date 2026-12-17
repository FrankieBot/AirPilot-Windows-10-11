"""One Windows overlay worker per AirPilot session, supervised via private pipes."""
import json
from pathlib import Path
import queue
import subprocess
import sys
import threading
from .layer import REASONS, TOOLS, Uncertain, label_text, layout, point_spec, screen_spec


def _receive(proc, inbox):
    try:
        for line in proc.stdout:
            inbox.put(json.loads(line))
    except (OSError, ValueError):
        pass
    finally:
        inbox.put({"error":"La capa de anotaciones se cerró."})


class LayerHost:
    def __init__(self):
        self.lock = threading.RLock()
        self.proc = None

    def _launch(self):
        proc = subprocess.Popen(
            [sys.executable, "-B", str(Path(__file__).with_name("overlay.py"))],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8",
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        self.proc = proc
        self.inbox = queue.Queue()
        threading.Thread(target=_receive, args=(proc, self.inbox), daemon=True).start()

    def send(self, kind, text, x, y, stop, point=None, armed=None, claim=None, lang=None):
        if kind not in (*TOOLS, "layer"):
            raise ValueError("Herramienta desconocida.")
        if kind == "mark":
            label_text(text)
            point_spec(point)
            if (point is None) != (armed is None):
                raise ValueError("Una ubicación estimada requiere la disposición de los monitores.")
            if armed is not None:
                armed = [list(m) for m in layout(armed)]
            claim = screen_spec(claim)
            if claim is not None and point is None:
                raise ValueError("Indica la pantalla solo para una ubicación estimada.")
        elif text or point is not None or armed is not None or claim is not None:
            raise ValueError("Solo las etiquetas aceptan texto y posición.")
        packet = {"kind":kind, "text":text, "x":int(x), "y":int(y), "point":point, "armed":armed, "claim":claim}
        if lang == "en":
            packet["lang"] = lang  # The bar of the layer speaks Spanish unless it is told otherwise.
        with self.lock:
            if stop.is_set():
                return "Anotación cancelada."
            if self.proc is None or self.proc.poll() is not None:
                self._launch()
            try:
                self.proc.stdin.write(json.dumps(packet) + "\n")
                self.proc.stdin.flush()
                reply = self.inbox.get(timeout=6)
            except (OSError, queue.Empty, ValueError):
                self.close()
                raise ValueError("La capa no respondió. No se repitió la orden.") from None
            if stop.is_set():
                self.close()
                return "Anotación cancelada."
            if "error" in reply:
                code = reply.get("code")
                raise Uncertain(code) if isinstance(code, str) and code in REASONS else ValueError(reply["error"])
            return reply["message"]

    def close(self):
        with self.lock:
            proc, self.proc = self.proc, None
            if proc is None:
                return
            try:
                proc.stdin.close()
            except OSError:
                pass
            try:
                proc.wait(timeout=1)
            except subprocess.TimeoutExpired:
                proc.terminate()
                proc.wait(timeout=2)
            finally:
                proc.stdout.close()
