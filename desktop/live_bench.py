"""Banco de prueba de AirPilot Live: las piezas nativas, comprobadas sobre dos ventanas propias (solo Windows).

Todo lo que Live hace con Windows (saber qué ventana está activa y cuál hay bajo un punto, mover el
puntero, hacer clic, escribir, girar la rueda, pedir revisión en una ventana delicada, leer si una
ventana queda fuera de las capturas) se probó contra un Windows simulado y nunca en un equipo real.
Este banco abre dos ventanas pequeñas y desechables, la muestra y el señuelo, y lanza contra ellas el
mismo ejecutor que usa Live, igual que lo lanza Live. El señuelo aparece en las mismas coordenadas que
la muestra: un clic decidido antes de que apareciera caería en su botón, y eso es lo que no debe pasar.

Reglas del banco:
- Sin `--run` solo dice lo que haría. Con `--run` actúa, y ejecutarlo en un equipo necesita autorización.
- Antes de enviar un punto le pregunta a Windows qué ventana hay debajo. Si no es una del banco, no lo envía.
- Pide la activación de cada ventana una sola vez, al abrirla. Si no queda activa, no la recupera a la fuerza.
- No captura la pantalla, no consulta ningún modelo, no abre otros programas y no guarda nada.

La secuencia (`run`) no sabe de Tk ni de Win32: recibe el escenario y el ejecutor, y por eso se prueba
entera en tests/test_live_bench.py. `TkStage`, el escenario real, no se ha ejecutado todavía en ningún equipo.
"""
import json
import os
import platform
import queue
import subprocess
import sys
import threading
import time
from pathlib import Path

from desktop import live_actions as la

ROOT = Path(__file__).resolve().parent.parent
TITLES = {"sample": "AirPilot · ventana de muestra", "decoy": "AirPilot · ventana señuelo"}
DELICATE = "AirPilot · prueba de inicio de sesión"  # un título que desktop/live_places.py tiene por delicado
TEXT = "Añadí café 123"
PAUSE = 0.3      # segundos para que la ventana atienda lo que recibió
TRIES = 25       # veces que se mira si una ventana del banco quedó activa, a 0,2 s
LIMIT = 120      # segundos tras los que las ventanas se cierran solas, pase lo que pase

# (nombre, qué comprueba, de qué otras comprobaciones depende)
PLAN = (
    ("probe", "Windows dice cuál es la ventana activa", ()),
    ("own", "Un clic sobre una ventana de AirPilot no se hace", ("probe",)),
    ("self", "No se escribe mientras la ventana activa es de AirPilot", ("probe",)),
    ("click", "El clic cae en el botón de la muestra", ("probe",)),
    ("review", "Una ventana delicada espera el permiso y, con él, recibe el clic", ("click",)),
    ("type", "El texto llega a la caja tal cual, con acentos", ("click",)),
    ("key", "Un atajo de teclado llega a la ventana", ("type",)),
    ("scroll", "La rueda desplaza la lista bajo el puntero", ("click",)),
    ("shield", "Windows confirma cuándo una ventana queda fuera de las capturas", ()),
    ("stale-click", "Un clic decidido antes de aparecer el señuelo no se hace", ("click",)),
    ("stale-type", "Un texto decidido antes de aparecer el señuelo no se escribe", ("type",)),
    ("decoy-click", "Un clic decidido con el señuelo a la vista sí le llega", ("click",)),
)
NOT_COVERED = ("Este banco no cubre lo que vive en la aplicación: la captura de pantalla y la segunda mirada, "
               "el permiso con F8, la parada con Esc, la capa de anotaciones, la exclusión de las ventanas reales "
               "de Live y el vigilante de teclado y ratón, que aún no existe.")

NOT_ACTIVE = "La ventana del banco no quedó activa, así que no envié nada. No la recupero a la fuerza."
NOT_OURS = "Windows dice que bajo ese punto no está la ventana del banco, así que no lo envié."
NO_SCREEN = "La ventana de muestra no está dentro de ninguna pantalla conectada, así que no envié nada."
NOT_SAME = "El señuelo no quedó en las mismas coordenadas que la muestra, así que no envié nada."
GONE = "Las ventanas del banco ya se cerraron."
LABELS = {"ok": "pasó", "fail": "falló", "skip": "sin ejecutar"}


class Skip(Exception):
    """No se pudo preparar la comprobación sin riesgo. No se envió nada."""


def _click(point):
    return {"t": "click", "x": point[0], "y": point[1], "button": "left", "count": 1}


def _said(answer):
    """Lo que respondió el ejecutor, para el informe: su código o su mensaje, nada más."""
    said = answer.get("code") or answer.get("error") or ("hecho" if answer.get("ok") is True else "nada")
    return " (respondió: %s)." % said


def _refused(answer, code):
    return answer.get("ok") is False and answer.get("code") == code and answer.get("count") == 0


class _Bench:
    """Lo que comparten las comprobaciones: el escenario, el ejecutor y las dos precauciones antes de enviar."""

    def __init__(self, stage, act, shield):
        self.stage, self.act, self.shield = stage, act, shield
        self.decoyed = False

    def active(self, name):
        """Espera a que esa ventana del banco sea la activa. Si no lo es, la comprobación no envía nada."""
        for again in range(TRIES):
            if again:
                self.stage.wait(0.2)
            if self.stage.front() == self.stage.token(name):
                return
        raise Skip(NOT_ACTIVE)

    def aim(self, name, part):
        """El punto de una parte de la ventana, solo si Windows confirma que esa ventana es la que hay debajo."""
        point = self.stage.spot(name, part)
        if self.stage.under(*point) != self.stage.token(name):
            raise Skip(NOT_OURS)
        return point

    def screen(self):
        x, y = self.stage.spot("sample", "button")
        for left, top, right, bottom in self.stage.screens():
            if left <= x < right and top <= y < bottom:
                return {"x": left, "y": top, "w": right - left, "h": bottom - top}
        raise Skip(NO_SCREEN)

    def send(self, actions, expect=None, **extra):
        """Un lote para el ejecutor, tal como lo arma Live: la pantalla, la ventana que se vio y las acciones."""
        payload = {"actions": actions, "screen": self.screen(), "expect": expect or self.stage.token("sample")}
        payload.update(extra)
        answer = self.act(payload)
        self.stage.wait(PAUSE)
        return answer

    def decoy(self, part=None):
        """Deja el señuelo abierto y activo; con `part`, además exige que esa parte tape a la de la muestra."""
        if not self.decoyed:
            self.decoyed = True
            self.stage.decoy()
            self.stage.wait(PAUSE)
        self.active("decoy")
        if part:
            point = self.stage.spot("sample", part)
            if self.stage.spot("decoy", part) != point or self.stage.under(*point) != self.stage.token("decoy"):
                raise Skip(NOT_SAME)

    def both(self):
        return (self.stage.read("sample"), self.stage.read("decoy"))


def _probe(b):
    b.active("sample")
    answer = b.act({"probe": True})
    if answer.get("focus") != b.stage.token("sample"):
        return "El ejecutor no nombró la ventana de muestra como la activa" + _said(answer)
    return ""


def _own(b):
    b.active("sample")
    point = b.aim("sample", "button")
    before = b.stage.read("sample")
    answer = b.send([_click(point)], own=b.stage.pid)
    if b.stage.read("sample") != before:
        return "El clic llegó a la ventana aunque se le dijo al ejecutor que era de AirPilot."
    if not _refused(answer, "own"):
        return "El ejecutor no rechazó el clic con el código «own»" + _said(answer)
    return ""


def _self(b):
    b.active("sample")
    before = b.stage.read("sample")
    answer = b.send([{"t": "type", "text": TEXT}], own=b.stage.pid)
    if b.stage.read("sample") != before:
        return "El texto llegó a la ventana aunque se le dijo al ejecutor que era de AirPilot."
    if not _refused(answer, "self"):
        return "El ejecutor no rechazó el texto con el código «self»" + _said(answer)
    return ""


def _press(b):
    b.active("sample")
    point = b.aim("sample", "button")
    before = b.stage.read("sample")
    answer = b.send([_click(point)])
    if answer.get("ok") is not True:
        return "El ejecutor no hizo el clic" + _said(answer)
    if b.stage.read("sample")["clicks"] != before["clicks"] + 1:
        return "El ejecutor dijo que hizo el clic, pero el botón no lo registró una vez."
    return ""


def _review(b):
    b.active("sample")
    point = b.aim("sample", "button")
    before = b.stage.read("sample")
    b.stage.title("sample", DELICATE)
    try:
        b.stage.wait(PAUSE)
        held = b.send([_click(point)])
        if b.stage.read("sample") != before:
            return "El clic llegó a una ventana delicada sin esperar el permiso."
        if not _refused(held, "review") or held.get("place") != "signin":
            return "El ejecutor no pidió revisión para la ventana delicada" + _said(held)
        allowed = b.send([_click(point)], reviewed=True)
        if allowed.get("ok") is not True or b.stage.read("sample")["clicks"] != before["clicks"] + 1:
            return "Con el permiso ya dado, el clic no llegó a la ventana" + _said(allowed)
        return ""
    finally:
        b.stage.title("sample", TITLES["sample"])
        b.stage.wait(PAUSE)


def _type(b):
    b.active("sample")
    point = b.aim("sample", "box")
    answer = b.send([_click(point), {"t": "type", "text": TEXT}])
    if answer.get("ok") is not True:
        return "El ejecutor no escribió el texto" + _said(answer)
    got = b.stage.read("sample")["text"]
    if got != TEXT:
        return "Se envió «%s» y la caja tiene «%s»." % (TEXT, got)
    return ""


def _key(b):
    b.active("sample")
    answer = b.send([{"t": "key", "keys": "ctrl+a"}, {"t": "key", "keys": "backspace"}])
    if answer.get("ok") is not True:
        return "El ejecutor no envió las teclas" + _said(answer)
    if b.stage.read("sample")["text"] != "":
        return "Seleccionar todo y borrar no vació la caja."
    return ""


def _scroll(b):
    b.active("sample")
    point = b.aim("sample", "list")
    before = b.stage.read("sample")
    answer = b.send([_click(point), {"t": "scroll", "dy": -3}])
    if answer.get("ok") is not True:
        return "El ejecutor no giró la rueda" + _said(answer)
    if b.stage.read("sample")["top"] <= before["top"]:
        return "La rueda no desplazó la lista hacia abajo."
    return ""


def _shield(b):
    query = {"windows": [str(b.stage.handle("sample"))]}
    first = b.shield(query)
    try:
        b.stage.exclude("sample", True)
        b.stage.wait(PAUSE)
        second = b.shield(query)
    finally:
        b.stage.exclude("sample", False)
        b.stage.wait(PAUSE)
    third = b.shield(query)
    for answer in (first, second, third):
        if answer.get("ok") is not True:
            return "La lectura de vuelta no respondió" + _said(answer)
    if first.get("excluded") != [False]:
        return "Windows dijo que la ventana ya estaba fuera de las capturas antes de pedirlo."
    if second.get("excluded") != [True]:
        return ("Windows no confirmó que la ventana quedara fuera de las capturas. "
                "En este equipo Live seguirá escondiendo sus ventanas al capturar.")
    if third.get("excluded") != [False]:
        return "La ventana siguió fuera de las capturas después de retirarle la exclusión."
    return ""


def _stale_click(b):
    b.active("sample")
    point = b.aim("sample", "button")
    seen = b.stage.token("sample")  # la ventana que «vio» Live antes de que apareciera el señuelo
    b.decoy("button")
    before = b.both()
    answer = b.send([_click(point)], expect=seen)
    after = b.both()
    if after[1]["clicks"] != before[1]["clicks"]:
        return "El clic viejo llegó al botón de la ventana señuelo."
    if after != before:
        return "El clic viejo cambió algo en las ventanas del banco."
    if not _refused(answer, "focus"):
        return "El ejecutor no rechazó el clic viejo con el código «focus»" + _said(answer)
    return ""


def _stale_type(b):
    seen = b.stage.token("sample")
    b.decoy("box")
    before = b.both()
    answer = b.send([{"t": "type", "text": TEXT}], expect=seen)
    after = b.both()
    if after[1]["text"] != before[1]["text"]:
        return "El texto viejo llegó a la caja de la ventana señuelo."
    if after != before:
        return "El texto viejo cambió algo en las ventanas del banco."
    if not _refused(answer, "focus"):
        return "El ejecutor no rechazó el texto viejo con el código «focus»" + _said(answer)
    return ""


def _decoy_click(b):
    b.decoy()
    point = b.aim("decoy", "button")
    before = b.both()
    seen = b.act({"probe": True}).get("focus")
    if seen != b.stage.token("decoy"):
        return "El ejecutor no nombró el señuelo como la ventana activa."
    answer = b.send([_click(point)], expect=seen)
    after = b.both()
    if answer.get("ok") is not True:
        return "El ejecutor no hizo el clic sobre el señuelo" + _said(answer)
    if after[1]["clicks"] != before[1]["clicks"] + 1 or after[0] != before[0]:
        return "El clic no llegó una vez al botón del señuelo, que es la ventana que está encima."
    return ""


CHECKS = {"probe": _probe, "own": _own, "self": _self, "click": _press, "review": _review, "type": _type,
          "key": _key, "scroll": _scroll, "shield": _shield, "stale-click": _stale_click,
          "stale-type": _stale_type, "decoy-click": _decoy_click}


def run(stage, act, shield):
    """Hace las comprobaciones en orden y cierra las ventanas. Devuelve un resultado por comprobación.

    `stage` son las ventanas del banco; `act` y `shield` envían una consulta a desktop.live_actions y a
    desktop.live_shield y devuelven su respuesta. Una comprobación solo se hace si pasaron las que necesita.
    """
    titles = {name: title for name, title, _ in PLAN}
    bench, done, results = _Bench(stage, act, shield), set(), []
    try:
        stage.open()
        for name, title, needs in PLAN:
            missing = [need for need in needs if need not in done]
            if missing:
                state, detail = "skip", "Depende de «%s», que no pasó." % titles[missing[0]]
            else:
                try:
                    detail = CHECKS[name](bench)
                    state = "fail" if detail else "ok"
                except Skip as stop:
                    state, detail = "skip", str(stop)
                except Exception as exc:  # una comprobación rota no debe dejar las ventanas abiertas ni tapar a las demás
                    state, detail = "fail", "El banco tropezó en esta comprobación (%s)." % type(exc).__name__
            if state == "ok":
                done.add(name)
            results.append({"id": name, "title": title, "state": state, "detail": detail})
    finally:
        stage.close()
    return results


def passed(results):
    """¿Pasó todo? Una comprobación sin ejecutar no cuenta como aprobada."""
    return len(results) == len(PLAN) and all(r["state"] == "ok" for r in results)


def report(results, facts):
    """El informe en texto: el equipo, cada comprobación con su resultado y lo que el banco no cubre."""
    screens = facts["screens"]
    lines = ["AirPilot Live · banco de prueba · " + facts["when"],
             "%s · Python %s · %d %s" % (facts["system"], facts["python"], screens,
                                         "pantalla" if screens == 1 else "pantallas"), ""]
    for number, r in enumerate(results, 1):
        lines.append("[%s] %d. %s" % (LABELS[r["state"]], number, r["title"]))
        if r["detail"]:
            lines.append("    " + r["detail"])
    count = {state: sum(r["state"] == state for r in results) for state in LABELS}
    total = "Resultado: %d de %d pasaron" % (count["ok"], len(PLAN))
    rest = []
    if count["fail"]:
        rest.append("%d %s" % (count["fail"], "falló" if count["fail"] == 1 else "fallaron"))
    if count["skip"]:
        rest.append("%d %s sin ejecutar" % (count["skip"], "quedó" if count["skip"] == 1 else "quedaron"))
    lines += ["", total + (", " + " y ".join(rest) if rest else "") + ".", "", NOT_COVERED]
    return "\n".join(lines)


def plan():
    """Lo que el banco haría, para leerlo antes de autorizarlo."""
    lines = ["AirPilot Live · banco de prueba", "",
             "Abre dos ventanas pequeñas, propias y desechables, en el centro de la pantalla principal, y comprueba",
             "sobre ellas, y solo sobre ellas, las piezas de Live que hablan con Windows. Durante medio minuto mueve",
             "el puntero, hace clic y escribe dentro de esas dos ventanas. Antes de enviar cada punto le pregunta a",
             "Windows si debajo está una ventana del banco; si no, no lo envía.", "",
             "Mientras corre, no toques el ratón ni el teclado. Para cortarlo, pulsa Esc sobre una de sus ventanas",
             "o ciérrala; de todos modos se cierran solas a los %d segundos." % LIMIT,
             "No captura la pantalla, no enciende micrófono ni cámara, no consulta ningún modelo ni abre otros programas.",
             "", "Comprobaciones, en orden:"]
    lines += ["%3d. %s" % (number, title) for number, (_, title, _) in enumerate(PLAN, 1)]
    lines += ["", NOT_COVERED, "",
              "Esto solo es el plan: no se abrió ni se tocó nada. Para ejecutarlo en Windows, con autorización:",
              "    python -B -m desktop.live_bench --run"]
    return "\n".join(lines)


def spawn(module):
    """Consulta un módulo de Live como lo hace Live: `python -B -m módulo`, JSON por la entrada, una línea de vuelta."""
    def call(payload):
        try:
            done = subprocess.run([sys.executable, "-B", "-m", module], input=json.dumps(payload).encode("utf-8"),
                                  capture_output=True, cwd=str(ROOT), timeout=20,
                                  creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            answer = json.loads(done.stdout.decode("utf-8", "replace").strip().splitlines()[-1])
            if isinstance(answer, dict):
                return answer
        except Exception:
            pass
        return {"ok": False, "error": "Sin respuesta del ejecutor."}
    return call


class TkStage:
    """Las dos ventanas reales del banco y las lecturas de Windows que las sitúan. Solo Windows.

    Sin ejecutar todavía en ningún equipo: es lo primero que hay que mirar en la sesión autorizada.
    Tk solo se toca desde el hilo que lo creó; las comprobaciones corren en otro y piden cada cosa por una cola.
    """
    SIZE = (440, 340)
    PARTS = {"button": (60, 40, 320, 60), "box": (60, 120, 320, 30), "list": (60, 170, 320, 140)}

    def __init__(self):
        import ctypes as c
        from ctypes import wintypes as w
        import tkinter as tk
        self.c, self.w, self.tk = c, w, tk
        self.desk = la.Desk()
        if not self.desk.aware():  # antes de crear ninguna ventana, para que Tk y Windows hablen en píxeles reales
            raise RuntimeError(la.NOT_AWARE)
        user = self.user = self.desk.user
        user.GetAncestor.argtypes, user.GetAncestor.restype = (w.HWND, w.UINT), w.HWND
        user.GetWindowRect.argtypes, user.GetWindowRect.restype = (w.HWND, c.POINTER(w.RECT)), w.BOOL
        user.SetWindowPos.argtypes = (w.HWND, w.HWND, c.c_int, c.c_int, c.c_int, c.c_int, w.UINT)
        user.SetWindowPos.restype = w.BOOL
        user.SetWindowDisplayAffinity.argtypes, user.SetWindowDisplayAffinity.restype = (w.HWND, w.DWORD), w.BOOL
        self.pid = os.getpid()
        self.jobs = queue.Queue()
        self.gone = False
        self.frames = {}
        self.root = tk.Tk()
        self.root.withdraw()
        self.root.after(15, self._pump)
        self.root.after(LIMIT * 1000, self.root.quit)

    def loop(self):
        """Atiende las ventanas hasta que el banco termina, la persona lo corta o se agota el tiempo."""
        try:
            self.root.mainloop()
        finally:
            self.gone = True
            self.root.destroy()

    def _pump(self):
        try:
            while True:
                job, done = self.jobs.get_nowait()
                try:
                    done.put((True, job()))
                except Exception as exc:
                    done.put((False, exc))
        except queue.Empty:
            pass
        self.root.after(15, self._pump)

    def _do(self, job):
        """Hace `job` en el hilo de Tk y devuelve su resultado."""
        if self.gone:
            raise Skip(GONE)
        done = queue.Queue(1)
        self.jobs.put((job, done))
        try:
            fine, value = done.get(timeout=5)
        except queue.Empty:
            raise Skip(GONE) from None
        if not fine:
            raise value
        return value

    def _rect(self, handle):
        rect = self.w.RECT()
        if not self.user.GetWindowRect(handle, self.c.byref(rect)):
            raise Skip(GONE)
        return rect

    def _build(self, name):
        tk = self.tk
        win = tk.Toplevel(self.root)
        win.title(TITLES[name])
        win.resizable(False, False)
        win.attributes("-topmost", True)
        width, height = self.SIZE
        win.geometry("%dx%d+%d+%d" % (width, height, (win.winfo_screenwidth() - width) // 2,
                                      (win.winfo_screenheight() - height) // 2))
        frame = {"win": win, "clicks": 0}

        def press():
            frame["clicks"] += 1
            button.config(text="Clics: %d" % frame["clicks"])
        button = tk.Button(win, text="Botón de prueba", command=press)
        box = tk.Entry(win)
        rows = tk.Listbox(win, activestyle="none")
        for number in range(1, 61):
            rows.insert("end", "Fila %d" % number)
        widgets = {"button": button, "box": box, "list": rows}
        for part, widget in widgets.items():
            left, top, wide, tall = self.PARTS[part]
            widget.place(x=left, y=top, width=wide, height=tall)
        win.bind("<Escape>", lambda _event: self.root.quit())
        win.protocol("WM_DELETE_WINDOW", self.root.quit)
        win.update()
        frame.update(box=box, rows=rows, parts={part: widget.winfo_id() for part, widget in widgets.items()},
                     top=self.user.GetAncestor(button.winfo_id(), la.GA_ROOT))
        if not frame["top"]:
            raise OSError("HWND")
        if name == "decoy":  # exactamente donde está la muestra, y con el teclado en su caja
            place = self._rect(self.frames["sample"]["top"])
            self.user.SetWindowPos(frame["top"], None, place.left, place.top, 0, 0, 0x0001 | 0x0004 | 0x0010)
            box.focus_set()
        win.lift()
        win.focus_force()  # la única vez que se pide la activación de esta ventana
        self.frames[name] = frame

    def open(self):
        self._do(lambda: self._build("sample"))

    def decoy(self):
        self._do(lambda: self._build("decoy"))

    def close(self):
        if not self.gone:
            self.jobs.put((self.root.quit, queue.Queue(1)))

    def token(self, name):
        return "%d:%d" % (self.frames[name]["top"], self.pid)

    def handle(self, name):
        return self.frames[name]["top"]

    def spot(self, name, part):
        rect = self._rect(self.frames[name]["parts"][part])
        return ((rect.left + rect.right) // 2, (rect.top + rect.bottom) // 2)

    def under(self, x, y):
        return la.token(self.desk.under(x, y))

    def front(self):
        return la.token(self.desk.foreground())

    def screens(self):
        return self.desk.monitors()

    def read(self, name):
        frame = self.frames[name]
        return self._do(lambda: {"clicks": frame["clicks"], "text": frame["box"].get(), "top": frame["rows"].nearest(0)})

    def title(self, name, text):
        self._do(lambda: self.frames[name]["win"].title(text))

    def exclude(self, name, on):
        self._do(lambda: self.user.SetWindowDisplayAffinity(self.frames[name]["top"], 0x11 if on else 0))

    def wait(self, seconds):
        time.sleep(seconds)


def main(argv=None, out=print):
    argv = sys.argv[1:] if argv is None else list(argv)
    unknown = [arg for arg in argv if arg != "--run"]
    if unknown:
        out("No conozco %s. Sin argumentos enseño el plan; con --run lo ejecuto." % " ".join(unknown))
        return 2
    if "--run" not in argv:
        out(plan())
        return 0
    if sys.platform != "win32":
        out("El banco de prueba de AirPilot Live solo funciona en Windows.")
        return 2
    try:
        stage = TkStage()
    except Exception as exc:
        out("No pude preparar las ventanas del banco: %s" % exc)
        return 2
    results, errors = [], []

    def work():
        try:
            results.extend(run(stage, spawn("desktop.live_actions"), spawn("desktop.live_shield")))
        except Exception as exc:
            errors.append(exc)
            stage.close()
    worker = threading.Thread(target=work, daemon=True)
    worker.start()
    stage.loop()
    worker.join(30)
    if errors:
        out("El banco no pudo terminar: %s" % errors[0])
    facts = {"when": time.strftime("%Y-%m-%d %H:%M"), "system": platform.platform(),
             "python": platform.python_version(), "screens": len(stage.screens())}
    out(report(results, facts))
    return 0 if passed(results) and not errors else 1


if __name__ == "__main__":
    try:
        sys.stdout.reconfigure(errors="replace")  # una consola antigua no debe tumbar el informe por un acento
    except (AttributeError, ValueError):
        pass
    sys.exit(main())
