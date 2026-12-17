"""One-shot actions. No shell, clipboard, global text capture or arbitrary shortcuts."""
import ctypes as c
from ctypes import wintypes as w
import os
from pathlib import Path
import subprocess
import sys
import time
from .layer import POINTER, TOOLS, aim, fits, number, point_spec, screen_spec, unique
from .layer_host import LayerHost
from .screens import monitors
from .words import Filled

layer_host = LayerHost()

APPS = {"notepad": "notepad.exe", "calculator": "calc.exe", "paint": "mspaint.exe"}
CLICK_TARGETS = {"notepad.exe", "calculatorapp.exe", "calculator.exe", "calc.exe", "mspaint.exe"}
SCROLL_TARGETS = CLICK_TARGETS | {"winword.exe", "excel.exe", "chrome.exe", "msedge.exe",
                                  "firefox.exe", "acrord32.exe", "soffice.bin"}
ACTIONS = set(APPS) | set(TOOLS) | {"layer", "write", "click", "up", "down"}


def validate(kind, value):
    if not isinstance(kind, str) or kind not in ACTIONS or not isinstance(value, str):
        raise ValueError("Acción desconocida.")
    if kind in ("write", "mark"):
        if not value.strip() or len(value) > (500 if kind == "write" else 90):
            raise ValueError("Revisa el largo del texto.")
        if not value.isprintable() or any(ord(x) > 65535 for x in value):
            raise ValueError("Usa una línea de texto sin teclas especiales.")
    elif value:
        raise ValueError("Esta acción no acepta argumentos.")
    return kind, value


def allowed(kind, process, field=""):
    if kind == "write":
        return process == "notepad.exe" and field.casefold() in {"edit", "richeditd2dpt", "richedit50w"}
    if kind == "click":
        return process in CLICK_TARGETS
    return kind in {"up", "down"} and process in SCROLL_TARGETS


if sys.platform == "win32":
    u = c.WinDLL("user32", use_last_error=True)
    k = c.WinDLL("kernel32", use_last_error=True)
    H = w.HWND
    def proto(obj, name, rt, *args):
        func = getattr(obj, name)
        func.restype, func.argtypes = rt, args
        return func
    proto(u, "GetForegroundWindow", H)
    proto(u, "GetAncestor", H, H, w.UINT)
    proto(u, "WindowFromPoint", H, w.POINT)
    proto(u, "GetWindowThreadProcessId", w.DWORD, H, c.POINTER(w.DWORD))
    proto(u, "GetClassNameW", c.c_int, H, w.LPWSTR, c.c_int)
    proto(k, "OpenProcess", w.HANDLE, w.DWORD, w.BOOL, w.DWORD)
    proto(k, "QueryFullProcessImageNameW", w.BOOL, w.HANDLE, w.DWORD, w.LPWSTR, c.POINTER(w.DWORD))
    proto(k, "CloseHandle", w.BOOL, w.HANDLE)
    proto(u, "ScreenToClient", w.BOOL, H, c.POINTER(w.POINT))
    proto(u, "GetClientRect", w.BOOL, H, c.POINTER(w.RECT))
    proto(u, "SendMessageTimeoutW", c.c_ssize_t, H, w.UINT, w.WPARAM, w.LPARAM,
          w.UINT, w.UINT, c.POINTER(c.c_size_t))
    proto(u, "GetAsyncKeyState", c.c_short, c.c_int)
    proto(u, "GetCursorPos", w.BOOL, c.POINTER(w.POINT))

    class Focus(c.Structure):
        _fields_ = [("size", w.DWORD), ("flags", w.DWORD), ("active", H), ("focus", H),
                    ("capture", H), ("menu", H), ("move", H), ("caret", H), ("rect", w.RECT)]
    proto(u, "GetGUIThreadInfo", w.BOOL, w.DWORD, c.POINTER(Focus))


def cursor():
    p = w.POINT()
    if not u.GetCursorPos(c.byref(p)):
        raise ValueError("No pude ubicar el cursor.")
    return p


def identity(hwnd):
    pid = w.DWORD()
    thread = u.GetWindowThreadProcessId(hwnd, c.byref(pid))
    handle = k.OpenProcess(0x1000, False, pid.value)
    if not handle:
        raise ValueError("El destino no es accesible.")
    try:
        buf, size = c.create_unicode_buffer(1024), w.DWORD(1024)
        if not k.QueryFullProcessImageNameW(handle, 0, buf, c.byref(size)):
            raise ValueError("No se pudo comprobar el programa.")
        return Path(buf.value).name.lower(), thread
    finally:
        k.CloseHandle(handle)


def focused(thread):
    details = Focus()
    details.size = c.sizeof(Focus)
    if not u.GetGUIThreadInfo(thread, c.byref(details)) or not details.focus:
        raise ValueError("Selecciona primero el editor.")
    return details.focus


def send(hwnd, msg, wp, lp):
    result = c.c_size_t()
    if not u.SendMessageTimeoutW(hwnd, msg, wp, lp, 2, 400, c.byref(result)):
        raise ValueError("Windows no confirmó la entrega. Revisa la ventana antes de repetir.")


def deliver(kind, value, stop):
    root = u.GetForegroundWindow()
    exe, thread = identity(root)
    if kind == "write":
        dest = focused(thread)
        field = c.create_unicode_buffer(128)
        u.GetClassNameW(dest, field, 128)
        if not allowed(kind, exe, field.value) or u.GetAncestor(dest, 2) != root or identity(dest)[0] != exe:
            raise ValueError("Solo se escribe en el editor del Bloc de notas.")
        # Insert without replacing a selection. Disable line breaks and all control keys.
        start, end = w.DWORD(), w.DWORD()
        send(dest, 0x00B0, c.addressof(start), c.addressof(end))  # EM_GETSEL
        if start.value != end.value:
            raise ValueError("Hay texto seleccionado. Coloca el cursor sin seleccionar texto.")
        if stop.is_set() or u.GetForegroundWindow() != root or focused(thread) != dest:
            raise ValueError("Cambió el foco. Acción cancelada.")
        msg = c.create_unicode_buffer(value)
        send(dest, 0x00C2, 1, c.addressof(msg))  # EM_REPLACESEL, undoable
    else:
        p = cursor()
        dest = u.WindowFromPoint(p)
        if not dest or u.GetAncestor(dest, 2) != root or not allowed(kind, identity(dest)[0]):
            raise ValueError("Apunta al interior de una ventana permitida y activa.")
        if not allowed(kind, exe) and not (kind == "click" and exe == "applicationframehost.exe"
                                          and identity(dest)[0] == "calculatorapp.exe"):
            raise ValueError("Aplicación fuera de la lista permitida.")
        if stop.is_set() or u.GetForegroundWindow() != root:
            raise ValueError("Se canceló al cambiar el foco.")
        if kind == "click":
            rect = w.RECT()
            if not u.ScreenToClient(dest, c.byref(p)) or not u.GetClientRect(dest, c.byref(rect)):
                raise ValueError("No pude validar el área.")
            if not (0 <= p.x < rect.right and 0 <= p.y < rect.bottom):
                raise ValueError("Fuera del área de trabajo.")
            pos = (p.y << 16) | p.x
            send(dest, 0x0201, 1, pos)
            send(dest, 0x0202, 0, pos)
        else:
            send(dest, 0x020A, ((360 if kind == "up" else -360) & 65535) << 16,
                 ((p.y & 65535) << 16) | (p.x & 65535))
    return Filled("Acción enviada a {0}. Comprueba el resultado.", exe)


def await_target(stop):
    # Register only while waiting. F8 is consumed, never forwarded into a document.
    msg = w.MSG()
    if not u.RegisterHotKey(None, 71, 0x4000, 0x77):
        raise ValueError("F8 está ocupado. Libera ese atajo e intenta de nuevo.")
    try:
        deadline = time.monotonic() + 16
        while not stop.wait(0.025):
            if u.GetAsyncKeyState(0x1B) & 0x8000 or time.monotonic() >= deadline:
                return False
            if u.PeekMessageW(c.byref(msg), None, 0x0312, 0x0312, 1) and msg.wParam == 71:
                return True
        return False
    finally:
        u.UnregisterHotKey(None, 71)


class Placed(str):
    """The result of a mark whose screen the person declared. `screen` says which one it was, as a number in the
    layout seen at review, so the page can keep it for the rest of that screen share."""
    def __new__(cls, message, screen):
        self = super().__new__(cls, message)
        self.screen = screen
        return self


def annotate(kind, value, stop, point=None, clock=time.monotonic, screen=None, lang=None):
    """Layer actions. A model point is refused before F8 when its monitor is in doubt.
    The overlay worker decides once more just before drawing. Manual marks never read the layout.
    `screen` is what the person declared: a numbered screen, or POINTER for the one under the cursor at F8.
    `lang` is the language of the page, for the bar of the layer. The message comes back in Spanish."""
    armed = None
    if point is not None:
        armed, began = monitors(), clock()
        fits(armed, point) if screen == POINTER else unique(armed, point, screen)
    if not await_target(stop) or stop.is_set():
        return "Cancelado o sin confirmación en 16 segundos."
    p = cursor()
    if point is not None:
        point = {**point, "age": point["age"] + int((clock() - began) * 1000)}
    message = layer_host.send(kind, value, p.x, p.y, stop, point, armed, **({} if screen is None else {"claim": screen}),
                              **({"lang": lang} if lang == "en" else {}))
    if screen is None or stop.is_set():
        return message
    try:
        bounds = aim(armed, (p.x, p.y), point, None, screen)[0]
    except ValueError:
        return message  # The worker drew. Only the note of which screen it was is lost.
    return Placed(message, {"number": number(armed, bounds), "layout": [list(m) for m in armed]})


def perform(kind, value, stop, point=None, screen=None, lang=None):
    validate(kind, value)
    if point is not None:
        if kind != "mark":
            raise ValueError("Se requiere una etiqueta para esta ubicación.")
        point_spec(point)
    if screen is not None:
        if point is None:
            raise ValueError("Indica la pantalla solo para una ubicación estimada.")
        screen_spec(screen)
    if sys.platform != "win32":
        raise ValueError("Esta orden requiere Windows.")
    if stop.is_set():
        return "Cancelado."
    if kind in APPS:
        binary = Path(os.environ["SystemRoot"]) / "System32" / APPS[kind]
        subprocess.Popen([str(binary)], cwd=str(binary.parent))
        return "Apertura solicitada a Windows."
    if kind in (*TOOLS, "layer"):
        named = {**({} if screen is None else {"screen": screen}), **({"lang": lang} if lang == "en" else {})}
        return annotate(kind, value, stop, point, **named)
    if not await_target(stop) or stop.is_set():
        return "Cancelado o sin confirmación en 16 segundos."
    return deliver(kind, value, stop)
