"""Entrada de ratón y teclado por SendInput para AirPilot Live (solo Windows).

Lee de la entrada estándar {"actions": [...], "screen": {"x", "y", "w", "h"}, "expect": "...", "own": N}.
`screen` es la pantalla que Live capturó, en píxeles físicos. Antes de leer o usar una coordenada el
proceso se declara consciente del DPI por monitor y comprueba que esa pantalla sigue conectada tal
cual: un clic, un movimiento o un desplazamiento fuera de ella no se ejecuta. El
desplazamiento llega en muescas de la rueda (positivo sube) y aquí, y solo aquí, se convierte
a WHEEL_DELTA. El contrato compartido con lib/live_policy.js está en tests/live-contract.json.

`expect` es la ventana que estaba activa cuando Live miró la pantalla, tal como la nombró una
consulta {"probe": true}. Justo antes de cada acción se vuelve a leer: si ya no es esa, la acción
y las que le siguen no se ejecutan, porque el teclado iría a una ventana que el modelo no vio.
`own` es el proceso de AirPilot: mientras su ventana sea la activa no se envía teclado. El nombre
de una ventana es "identificador:proceso"; no lleva título ni contenido y no se guarda.

Un clic y la rueda van a la ventana que haya bajo el punto, sea o no la activa. Por eso, justo antes
de cada uno se pregunta a Windows de qué proceso es esa ventana: si es de AirPilot (su panel o la
tarjeta de permiso), no se hace, porque el modelo estaría pulsando los controles de AirPilot.

Si esa ventana, o la activa cuando lo que llega es teclado, es delicada (una consola, un banco, un
gestor de contraseñas: ver desktop/live_places.py), la acción espera a que la persona la revise:
se rechaza con el código "review" y la categoría, y Live la repite con "reviewed": true solo
después de su permiso. El programa y el título se leen en memoria y de aquí solo sale la categoría.
"""
import ctypes as c
from ctypes import wintypes as w
import json
import math
import sys
import time

from desktop import live_places as places

MAX_SCROLL = 10    # muescas por acción: el mismo tope que lib/live_policy.js
WHEEL_DELTA = 120  # lo que Windows entiende por una muesca
EDGE = 2           # píxeles de tolerancia al reconocer la pantalla entre los monitores
PER_MONITOR = 2    # DPI_AWARENESS_PER_MONITOR_AWARE
LOOKS = 3          # veces que se pregunta por la ventana activa antes de darla por desconocida
GA_ROOT = 2        # GetAncestor: la ventana de primer nivel que contiene a la que está bajo el punto
GA_ROOTOWNER = 3   # GetAncestor: la ventana dueña de un menú, un desplegable o un diálogo
QUERY_LIMITED = 0x1000  # PROCESS_QUERY_LIMITED_INFORMATION: lo justo para leer el nombre del programa
SETTLE = 0.1       # segundos que se le dan a Windows para cambiar de ventana tras una acción; sin medir en un equipo real
POINTER = ("move", "click")
KEYBOARD = ("type", "key")
ULONG_PTR = c.c_size_t
# Marca ("AIRP") que lleva cada evento que AirPilot inyecta, en el campo que Windows reserva para eso (dwExtraInfo).
# Todavía nadie la lee: es lo que le permitirá a un vigilante distinguir la entrada de AirPilot de la de la persona.
MARK = 0x41495250

NOT_AWARE = ("Windows no confirmó que este proceso ve los píxeles reales de cada pantalla (DPI por monitor), "
             "así que no toqué el ratón.")
NO_SCREEN = "Falta la pantalla en la que hay que actuar, así que no toqué el ratón."
NO_MONITORS = "Windows no informó los monitores conectados, así que no toqué el ratón."
MOVED = "La pantalla capturada ya no está donde estaba, así que no toqué el ratón."
OUTSIDE = "El punto queda fuera de la pantalla capturada, así que no toqué el ratón."
STUCK = "Windows no dejó el puntero en el punto pedido, así que no hice nada más."
AWAY = ("El puntero no está en la pantalla en la que trabajo, así que no desplacé nada. "
        "Pide primero un clic en la ventana que quieres desplazar.")
NO_EXPECT = "Falta la ventana que estaba activa cuando miré la pantalla, así que no toqué nada."
UNKNOWN = "Windows no dijo cuál es la ventana activa, así que no seguí."
CHANGED = "La ventana activa ya no es la que estaba cuando miré la pantalla, así que no seguí."
MINE = "La ventana activa es la de AirPilot, así que no envié teclas."
ON_AIRPILOT = "Ese punto cae sobre una ventana de AirPilot, así que no lo toqué."
NO_POINT = "Windows no dijo qué ventana hay bajo el punto, así que no lo toqué."
DELICATE = "La ventana donde caería es delicada, así que espero tu permiso."
HAND = "Tienes un botón del ratón pulsado, así que no toqué nada para no interrumpir lo que arrastras."

# Puntero prestado: portado de Opensky 0.9.17 (app/pointer.js, clase Pointer, commit a1515a1), bajo licencia MIT:
# Copyright (c) 2026 Saad Kamal and Opensky contributors. El texto completo está en THIRD_PARTY_NOTICES.md.
# Windows tiene un solo puntero y le manda el clic a lo que haya debajo. Con "lend", Live lo toma unas centésimas
# de segundo y lo devuelve a donde la mano lo habría dejado, para que la persona siga usando su ratón.
HELD_TRIES = 100   # veces que se espera, cada 50 ms, a que la persona suelte el botón antes de desistir
CLICK_REST = 0.05  # segundos que el puntero pasa en el punto antes del clic: las aplicaciones tardan en notarlo
WHEEL_REST = 0.1   # antes de la rueda: Chrome y parecidas cuentan doble si el puntero acaba de llegar
AFTER = 0.03       # tras la entrada, antes de devolver el puntero
FAR = 200          # píxeles: ninguna mano llega tan lejos en ese rato; la posición no estaba al día
VK_BUTTONS = (0x01, 0x02, 0x04)  # botones izquierdo, derecho y central del ratón


class Refused(ValueError):
    """El equipo no está como para hacer la acción. `code` es "focus" (la ventana activa cambió o no se sabe),
    "self" (la activa es la de AirPilot y serían teclas), "own" (el punto cae sobre una ventana de AirPilot)
    o "review" (caería en una ventana delicada, de la categoría `place`, sin que la persona lo haya revisado);
    `done` cuenta las acciones del lote que sí se hicieron antes."""

    def __init__(self, code, message, done, place=None):
        super().__init__(message)
        self.code, self.done, self.place = code, done, place


class MOUSEINPUT(c.Structure):
    _fields_ = [("dx", w.LONG), ("dy", w.LONG), ("mouseData", w.DWORD),
                ("dwFlags", w.DWORD), ("time", w.DWORD), ("dwExtraInfo", ULONG_PTR)]


class KEYBDINPUT(c.Structure):
    _fields_ = [("wVk", w.WORD), ("wScan", w.WORD), ("dwFlags", w.DWORD),
                ("time", w.DWORD), ("dwExtraInfo", ULONG_PTR)]


class _U(c.Union):
    _fields_ = [("mi", MOUSEINPUT), ("ki", KEYBDINPUT)]


class INPUT(c.Structure):
    _fields_ = [("type", w.DWORD), ("u", _U)]


class _Info(c.Structure):
    _fields_ = [("size", w.DWORD), ("area", w.RECT), ("work", w.RECT), ("flags", w.DWORD)]


def declare_dpi(user, shell=None):
    """Declara el proceso consciente del DPI por monitor y dice si Windows lo confirma.

    Sin esto Windows virtualiza las coordenadas: en cuanto una pantalla no está al 100 %, ni
    los límites de los monitores ni SetCursorPos hablan en píxeles físicos. El resultado de la
    llamada no sirve de prueba (falla si el proceso ya estaba declarado), así que se lee de vuelta.
    """
    try:
        user.SetProcessDpiAwarenessContext(c.c_void_p(-4))  # PER_MONITOR_AWARE_V2, Windows 10 1703 o posterior
    except (AttributeError, OSError):
        try:
            shell.SetProcessDpiAwareness(PER_MONITOR)  # Windows 8.1 o posterior
        except (AttributeError, OSError):
            pass
    try:
        current, read = user.GetThreadDpiAwarenessContext, user.GetAwarenessFromDpiAwarenessContext
        current.restype = c.c_void_p
        read.argtypes = (c.c_void_p,)
        return read(current()) == PER_MONITOR
    except (AttributeError, OSError):
        return False


def read_monitors(walk, info):
    """Los monitores conectados como (izquierda, arriba, derecha, abajo), con las llamadas de Win32 inyectadas."""
    handles = []
    if not walk(handles.append) or not handles:
        raise ValueError(NO_MONITORS)
    found = []
    for handle in handles:
        m = _Info()
        m.size = c.sizeof(m)
        if not info(handle, c.byref(m)):
            raise ValueError(NO_MONITORS)
        found.append((m.area.left, m.area.top, m.area.right, m.area.bottom))
    return found


def monitors(user):
    """Pregunta a Windows por cada monitor. El proceso ya debe ser consciente del DPI por monitor."""
    try:
        each = c.WINFUNCTYPE(w.BOOL, w.HANDLE, w.HDC, c.POINTER(w.RECT), w.LPARAM)
        user.EnumDisplayMonitors.argtypes = (w.HDC, c.POINTER(w.RECT), each, w.LPARAM)
        user.EnumDisplayMonitors.restype = w.BOOL
        user.GetMonitorInfoW.argtypes = (w.HANDLE, c.POINTER(_Info))
        user.GetMonitorInfoW.restype = w.BOOL

        def walk(keep):
            return user.EnumDisplayMonitors(None, None, each(lambda handle, *_: keep(handle) or True), 0)
        return read_monitors(walk, user.GetMonitorInfoW)
    except (AttributeError, OSError, c.ArgumentError):
        raise ValueError(NO_MONITORS) from None


def read_foreground(front, owner):
    """La ventana activa como (identificador, proceso), o None, con las llamadas de Win32 inyectadas."""
    handle = front()
    if not handle:
        return None
    process = w.DWORD(0)
    if not owner(handle, c.byref(process)) or not process.value:
        return None
    return (int(handle), int(process.value))


def read_under(at, root, owner, x, y):
    """La ventana de primer nivel bajo un punto como (identificador, proceso), o None, con Win32 inyectado."""
    window = at(w.POINT(int(x), int(y)))
    top = root(window, GA_ROOT) if window else None
    if not top:
        return None
    process = w.DWORD(0)
    if not owner(top, c.byref(process)) or not process.value:
        return None
    return (int(top), int(process.value))


def read_app(open_, name, close, pid):
    """El programa de un proceso (su ejecutable, en minúsculas y sin carpeta), o None, con Win32 inyectado."""
    handle = open_(QUERY_LIMITED, False, pid)
    if not handle:
        return None
    try:
        size = w.DWORD(1024)
        text = c.create_unicode_buffer(size.value)
        if not name(handle, 0, text, c.byref(size)) or not text.value:
            return None
        return text.value.replace("/", "\\").rsplit("\\", 1)[-1].lower()
    finally:
        close(handle)


def read_title(root, text, handle):
    """El título de la ventana dueña de esta (la misma, si no tiene), con Win32 inyectado. "" si no hay."""
    buffer = c.create_unicode_buffer(512)
    text(root(handle, GA_ROOTOWNER) or handle, buffer, 512)
    return buffer.value


def look(desk):
    """Pregunta por la ventana activa. Windows puede no tener ninguna un instante, mientras una pierde la activación."""
    for again in range(LOOKS):
        if again:
            desk.sleep(0.05)
        found = desk.foreground()
        if found:
            return found
    return None


def token(found):
    """El nombre opaco de una ventana: "identificador:proceso". Dos lecturas iguales son la misma ventana."""
    return "%d:%d" % found if found else None


def guard(desk, a, expect, own, done):
    """Deja pasar la acción solo si la ventana activa sigue siendo la que Live vio, y la devuelve. No toca nada."""
    found = look(desk)
    if not found:
        raise Refused("focus", UNKNOWN, done)
    if found[1] == own:
        # El panel de AirPilot quedó delante (por ejemplo, al pulsar «Permitir»): un clic va al punto y un atajo
        # con la tecla Windows lo atiende el sistema, pero el texto y las demás teclas caerían en el propio panel.
        if a["t"] in KEYBOARD and WIN not in a.get("vks", ()):
            raise Refused("self", MINE, done)
    elif token(found) != expect:
        raise Refused("focus", CHANGED, done)
    return found


def reach(desk, a, own, done):
    """La ventana bajo el punto de un clic, que nunca es de AirPilot. La rueda tampoco gira sobre una suya."""
    mine = type(own) is int
    if a["t"] != "click" and not (a["t"] == "scroll" and mine):
        return None
    point = (a["x"], a["y"]) if "x" in a else desk.cursor()
    if not point:
        return None  # sin puntero no hay rueda: perform lo dice
    found = desk.under(point[0], point[1])
    if not found:
        raise ValueError(NO_POINT)
    if mine and found[1] == own:
        raise Refused("own", ON_AIRPILOT, done)
    return found


def review(desk, a, active, hit, done):
    """El teclado en una ventana delicada, o un clic sobre una, esperan a que la persona lo revise."""
    if a["t"] == "click":
        where = hit
    elif a["t"] in KEYBOARD and WIN not in a.get("vks", ()):
        where = active  # un atajo con la tecla Windows lo atiende el sistema, no la ventana activa
    else:
        return
    kind = places.kind(*desk.describe(where))
    if kind:
        raise Refused("review", DELICATE, done, kind)


def screen_rect(value):
    """La pantalla capturada tal como la envía Live, como (izquierda, arriba, derecha, abajo)."""
    if not isinstance(value, dict):
        raise ValueError(NO_SCREEN)
    sides = [value.get(name) for name in ("x", "y", "w", "h")]
    if any(type(n) is not int for n in sides) or sides[2] <= 0 or sides[3] <= 0:
        raise ValueError(NO_SCREEN)
    return (sides[0], sides[1], sides[0] + sides[2], sides[1] + sides[3])


def attached(rect, found):
    """¿Es `rect` exactamente uno de los monitores conectados? Si no, sus coordenadas no significan nada."""
    return sum(all(abs(a - b) <= EDGE for a, b in zip(rect, m)) for m in found) == 1


def inside(rect, x, y):
    return rect[0] <= x < rect[2] and rect[1] <= y < rect[3]


def notches(value):
    """Muescas de la rueda según el contrato: un entero distinto de 0, nunca un delta ya multiplicado."""
    if type(value) is not int or value == 0 or abs(value) > MAX_SCROLL:
        raise ValueError("Desplazamiento fuera del contrato: se esperaban de 1 a %d muescas." % MAX_SCROLL)
    return value


LEFTDOWN, LEFTUP, RIGHTDOWN, RIGHTUP, WHEEL = 0x2, 0x4, 0x8, 0x10, 0x800
WIN = 0x5B  # la tecla Windows: sus atajos los atiende el sistema, no la ventana activa

TABLE = {"enter": 0x0D, "tab": 0x09, "esc": 0x1B, "escape": 0x1B, "space": 0x20,
         "backspace": 0x08, "delete": 0x2E, "del": 0x2E, "up": 0x26, "down": 0x28,
         "left": 0x25, "right": 0x27, "home": 0x24, "end": 0x23, "pageup": 0x21,
         "pagedown": 0x22, "ctrl": 0x11, "control": 0x11, "alt": 0x12, "shift": 0x10,
         "win": WIN, "meta": WIN, "printscreen": 0x2C}


def _vk(name):
    name = str(name).strip().lower()
    if name in TABLE:
        return TABLE[name]
    if len(name) == 1 and (name.isalpha() or name.isdigit()):
        return ord(name.upper())
    if name.startswith("f") and name[1:].isdigit() and 1 <= int(name[1:]) <= 12:
        return 0x6F + int(name[1:])
    raise ValueError("Tecla no válida: " + name)


def _vks(keys):
    parts = [p for p in str(keys).strip().replace("+", " ").split() if p]
    if not parts:
        raise ValueError("Combinación vacía.")
    return [_vk(p) for p in parts]


class Desk:
    """Las llamadas reales a Windows. Las pruebas usan un doble con estos mismos métodos."""

    def __init__(self):
        self.user = c.WinDLL("user32", use_last_error=True)
        self.kernel = c.WinDLL("kernel32", use_last_error=True)
        try:
            self.shell = c.WinDLL("shcore", use_last_error=True)
        except OSError:
            self.shell = None
        self.sleep = time.sleep

    def aware(self):
        return declare_dpi(self.user, self.shell)

    def monitors(self):
        return monitors(self.user)

    def move(self, x, y):
        return bool(self.user.SetCursorPos(int(x), int(y)))

    def cursor(self):
        point = w.POINT()
        return (point.x, point.y) if self.user.GetCursorPos(c.byref(point)) else None

    def pressing(self):
        """¿Tiene la persona un botón del ratón pulsado ahora mismo? (un arrastre, por ejemplo)"""
        try:
            return any(self.user.GetAsyncKeyState(vk) & 0x8000 for vk in VK_BUTTONS)
        except (AttributeError, OSError):
            return False

    def foreground(self):
        try:
            front, owner = self.user.GetForegroundWindow, self.user.GetWindowThreadProcessId
            front.restype = w.HWND
            owner.argtypes = (w.HWND, c.POINTER(w.DWORD))
            owner.restype = w.DWORD
            return read_foreground(front, owner)
        except (AttributeError, OSError, c.ArgumentError):
            return None

    def under(self, x, y):
        try:
            at, root, owner = self.user.WindowFromPoint, self.user.GetAncestor, self.user.GetWindowThreadProcessId
            at.argtypes, at.restype = (w.POINT,), w.HWND
            root.argtypes, root.restype = (w.HWND, w.UINT), w.HWND
            owner.argtypes, owner.restype = (w.HWND, c.POINTER(w.DWORD)), w.DWORD
            return read_under(at, root, owner, x, y)
        except (AttributeError, OSError, c.ArgumentError):
            return None

    def describe(self, found):
        """(programa, título) de una ventana, solo para saber si es delicada: no se guardan ni salen de aquí."""
        try:
            open_, name, close = self.kernel.OpenProcess, self.kernel.QueryFullProcessImageNameW, self.kernel.CloseHandle
            open_.argtypes, open_.restype = (w.DWORD, w.BOOL, w.DWORD), w.HANDLE
            name.argtypes, name.restype = (w.HANDLE, w.DWORD, w.LPWSTR, c.POINTER(w.DWORD)), w.BOOL
            close.argtypes, close.restype = (w.HANDLE,), w.BOOL
            root, text = self.user.GetAncestor, self.user.GetWindowTextW
            root.argtypes, root.restype = (w.HWND, w.UINT), w.HWND
            text.argtypes, text.restype = (w.HWND, w.LPWSTR, c.c_int), c.c_int
            return (read_app(open_, name, close, found[1]), read_title(root, text, found[0]))
        except (AttributeError, OSError, c.ArgumentError):
            return (None, "")

    def send(self, *inputs):
        arr = (INPUT * len(inputs))(*inputs)
        if self.user.SendInput(len(inputs), arr, c.sizeof(INPUT)) != len(inputs):
            raise ValueError("Windows no aceptó la entrada.")


def _mouse(desk, flags, data=0):
    i = INPUT()
    i.type = 0
    i.u.mi = MOUSEINPUT(0, 0, data, flags, 0, MARK)
    desk.send(i)


def _key(desk, flags, vk, scan=0):
    i = INPUT()
    i.type = 1
    i.u.ki = KEYBDINPUT(vk, scan, flags, 0, MARK)
    desk.send(i)


def _combo(desk, vks):
    for vk in vks:
        _key(desk, 0, vk)
    desk.sleep(0.04)
    for vk in reversed(vks):
        _key(desk, 0x2, vk)


def _type_text(desk, text):
    for ch in text:
        data = ch.encode("utf-16-le")
        for idx in range(0, len(data), 2):
            unit = int.from_bytes(data[idx:idx + 2], "little")
            down = INPUT()
            down.type = 1
            down.u.ki = KEYBDINPUT(0, unit, 0x4, 0, MARK)
            up = INPUT()
            up.type = 1
            up.u.ki = KEYBDINPUT(0, unit, 0x4 | 0x2, 0, MARK)
            desk.send(down, up)


def _place(desk, rect, x, y):
    """Lleva el puntero al punto y comprueba que Windows lo dejó ahí: pedirlo no demuestra que se aplicó."""
    if not desk.move(x, y):
        raise ValueError(STUCK)
    now = desk.cursor()
    if not now or abs(now[0] - x) > 1 or abs(now[1] - y) > 1 or not inside(rect, now[0], now[1]):
        raise ValueError(STUCK)


def _held(desk):
    pressing = getattr(desk, "pressing", None)
    return bool(pressing()) if pressing else False


def _borrow(desk, rect, x, y, act, rest, again=None):
    """Toma el puntero, hace `act` en el punto (una sola vez, justo tras la última comprobación) y lo devuelve.

    Nunca actúa en mitad de un arrastre de la persona. Al devolverlo le suma lo que la mano lo movió mientras tanto.
    `again` vuelve a comprobar la ventana activa y la que hay bajo el punto. Se llama si hubo que esperar a que la
    persona soltara el botón (antes de tomar el puntero) y siempre justo antes de `act`, después de la pausa.
    """
    waited = False
    for _ in range(HELD_TRIES):
        if not _held(desk):
            break
        waited = True
        desk.sleep(0.05)
    else:
        raise ValueError(HAND)
    if waited and again:
        again()
    home = desk.cursor()
    _place(desk, rect, x, y)
    try:
        desk.sleep(rest)
        if _held(desk):
            raise ValueError(HAND)  # un arrastre que empieza durante el préstamo: se suelta el puntero enseguida
        now = desk.cursor()
        if now and now != (x, y):
            # Una mano en el ratón pudo moverlo entretanto. Volver a colocarlo no hace daño.
            _place(desk, rect, x, y)
            if _held(desk):
                raise ValueError(HAND)
        # Lo último antes de tocar: el puntero ya está en su sitio y pasó la pausa. En ese rato pudo cambiar la ventana
        # activa o ponerse otra bajo el punto, así que se comprueba otra vez y, si ya no vale, no se hace nada.
        if again:
            again()
        act()
        desk.sleep(AFTER)
    finally:
        if home:
            now = desk.cursor() or (x, y)
            dx, dy = now[0] - x, now[1] - y
            if math.hypot(dx, dy) > FAR or now == home:
                dx = dy = 0
            try:
                desk.move(home[0] + dx, home[1] + dy)
            except Exception:
                # Windows no lo mueve para nadie mientras hay delante una aplicación que corre como administrador,
                # y el clic pudo abrir una. El paso se hizo igual.
                pass


def check(a):
    """Una acción bien formada, lista para ejecutar, o ValueError. No toca nada."""
    if not isinstance(a, dict):
        raise ValueError("Acción no válida.")
    t = a.get("t")
    if t in POINTER:
        x, y = a.get("x"), a.get("y")
        if type(x) is not int or type(y) is not int:
            raise ValueError("Coordenadas no válidas.")
        if t == "move":
            return {"t": t, "x": x, "y": y}
        # "dry": Live solo pregunta si podría hacer clic ahí. Pasa por las mismas comprobaciones y no toca nada:
        # ni mueve el puntero ni pulsa. Lo usa para pulsar un botón por su nombre (lib/live_controls.js).
        return {"t": t, "x": x, "y": y, "right": a.get("button") == "right",
                "count": max(1, min(2, int(a.get("count") or 1))), "dry": a.get("dry") is True}
    if t == "type":
        return {"t": t, "text": str(a.get("text", ""))}
    if t == "key":
        return {"t": t, "vks": _vks(a.get("keys", ""))}
    if t == "scroll":
        # Con "x" e "y" la rueda gira en ese punto (el último clic de Live) y no donde esté el puntero de la persona.
        x, y = a.get("x"), a.get("y")
        if x is None and y is None:
            return {"t": t, "dy": notches(a.get("dy"))}
        if type(x) is not int or type(y) is not int:
            raise ValueError("Coordenadas no válidas.")
        return {"t": t, "dy": notches(a.get("dy")), "x": x, "y": y}
    if t == "wait":
        return {"t": t, "seconds": max(0.0, min(10.0, float(a.get("ms", 100)) / 1000.0))}
    raise ValueError("Acción desconocida: " + str(t))


def _clicks(desk, a):
    down, up = (RIGHTDOWN, RIGHTUP) if a["right"] else (LEFTDOWN, LEFTUP)
    for _ in range(a["count"]):
        _mouse(desk, down)
        desk.sleep(0.02)
        _mouse(desk, up)
        desk.sleep(0.06)


def perform(desk, a, rect, lend=False, again=None):
    t = a["t"]
    if t == "move":
        _place(desk, rect, a["x"], a["y"])
    elif t == "click":
        if a["dry"]:
            return
        if lend:
            _borrow(desk, rect, a["x"], a["y"], lambda: _clicks(desk, a), CLICK_REST, again)
            return
        _place(desk, rect, a["x"], a["y"])
        desk.sleep(0.05)
        _clicks(desk, a)
    elif t == "scroll" and lend and "x" in a:
        _borrow(desk, rect, a["x"], a["y"], lambda: _mouse(desk, WHEEL, a["dy"] * WHEEL_DELTA), WHEEL_REST, again)
    elif t == "type":
        _type_text(desk, a["text"])
    elif t == "key":
        _combo(desk, a["vks"])
    elif t == "scroll":
        # La rueda actúa donde está el puntero: si está en otra pantalla, desplazaría algo que Live no vio.
        now = desk.cursor()
        if not now or not inside(rect, now[0], now[1]):
            raise ValueError(AWAY)
        _mouse(desk, WHEEL, a["dy"] * WHEEL_DELTA)
    elif t == "wait":
        desk.sleep(a["seconds"])


def run(data, desk):
    """Valida el lote entero y solo entonces lo ejecuta, mirando la ventana activa antes de cada acción.

    Devuelve cuántas acciones hizo y qué ventana quedó activa. {"probe": true} solo responde esto último.
    """
    if isinstance(data, dict) and data.get("probe") is True:
        return {"focus": token(look(desk))}
    actions = data.get("actions", []) if isinstance(data, dict) else None
    if not isinstance(actions, list):
        raise ValueError("JSON inválido")
    plan = [check(a) for a in actions]
    touches = any(a["t"] != "wait" for a in plan)
    expect, own = data.get("expect"), data.get("own")
    reviewed = data.get("reviewed") is True  # solo lo dice Live, después del permiso de la persona
    lend = data.get("lend") is True  # el puntero se toma para el clic y se devuelve a la persona
    if not lend:
        for a in plan:
            if a["t"] == "scroll":
                a.pop("x", None), a.pop("y", None)  # sin préstamo la rueda gira donde está el puntero, como siempre
    if touches and not (isinstance(expect, str) and expect.strip()):
        raise ValueError(NO_EXPECT)
    aware = desk.aware()  # antes de leer o usar cualquier coordenada
    rect = None
    if any(a["t"] in POINTER or a["t"] == "scroll" for a in plan):
        if not aware:
            raise ValueError(NOT_AWARE)
        rect = screen_rect(data.get("screen"))
        if not attached(rect, desk.monitors()):
            raise ValueError(MOVED)
        if any("x" in a and not inside(rect, a["x"], a["y"]) for a in plan):
            raise ValueError(OUTSIDE)
    acted = False

    def vet(a, done):
        active = guard(desk, a, expect, own, done)
        hit = reach(desk, a, own, done)
        if not reviewed:
            review(desk, a, active, hit, done)
        return hit

    def recheck(a, done, first):
        # La ventana bajo el punto tiene que ser la misma que se comprobó al empezar esta acción, no solo una que valga.
        if vet(a, done) != first:
            raise Refused("focus", CHANGED, done)

    for done, a in enumerate(plan):
        if a["t"] != "wait":
            if acted:
                desk.sleep(SETTLE)  # la acción anterior pudo abrir o cerrar una ventana
            first = vet(a, done)
            acted = True
        else:
            first = None
        # Con el puntero prestado hay esperas (a que la persona suelte el botón, y la pausa con el puntero ya colocado):
        # tras ellas se comprueba otra vez, y la ventana bajo el punto tiene que seguir siendo la del principio.
        perform(desk, a, rect, lend, lambda a=a, done=done, first=first: recheck(a, done, first))
    if not touches:
        return {"count": len(plan), "focus": None}
    desk.sleep(SETTLE)
    return {"count": len(plan), "focus": token(look(desk))}


def main():
    # La respuesta va en ASCII y la entrada se lee como bytes UTF-8: la página de códigos de la consola no interviene.
    if sys.platform != "win32":
        print(json.dumps({"ok": False, "error": "AirPilot Live solo funciona en Windows."}))
        return
    try:
        data = json.loads(sys.stdin.buffer.read())
    except Exception:
        print(json.dumps({"ok": False, "error": "JSON inválido"}))
        return
    try:
        print(json.dumps(dict(run(data, Desk()), ok=True)))
    except Refused as stop:
        answer = {"ok": False, "code": stop.code, "count": stop.done, "error": str(stop)}
        if stop.place:
            answer["place"] = stop.place
        print(json.dumps(answer))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


if __name__ == "__main__":
    main()
