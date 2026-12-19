"""Entrada de ratón y teclado por SendInput para AirPilot Live (solo Windows)."""
import ctypes as c
from ctypes import wintypes as w
import json
import sys
import time

if sys.platform != "win32":
    print(json.dumps({"ok": False, "error": "AirPilot Live solo funciona en Windows."}))
    sys.exit(0)

u = c.WinDLL("user32", use_last_error=True)
ULONG_PTR = c.c_size_t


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


def _send(*inputs):
    arr = (INPUT * len(inputs))(*inputs)
    done = u.SendInput(len(inputs), arr, c.sizeof(INPUT))
    if done != len(inputs):
        raise ValueError("Windows no aceptó la entrada.")


def _mouse(flags, data=0):
    i = INPUT()
    i.type = 0
    i.u.mi = MOUSEINPUT(0, 0, data, flags, 0, 0)
    _send(i)


LEFTDOWN, LEFTUP, RIGHTDOWN, RIGHTUP, WHEEL = 0x2, 0x4, 0x8, 0x10, 0x800

TABLE = {"enter": 0x0D, "tab": 0x09, "esc": 0x1B, "escape": 0x1B, "space": 0x20,
         "backspace": 0x08, "delete": 0x2E, "del": 0x2E, "up": 0x26, "down": 0x28,
         "left": 0x25, "right": 0x27, "home": 0x24, "end": 0x23, "pageup": 0x21,
         "pagedown": 0x22, "ctrl": 0x11, "control": 0x11, "alt": 0x12, "shift": 0x10,
         "win": 0x5B, "meta": 0x5B, "printscreen": 0x2C}


def _vk(name):
    name = str(name).strip().lower()
    if name in TABLE:
        return TABLE[name]
    if len(name) == 1 and (name.isalpha() or name.isdigit()):
        return ord(name.upper())
    if name.startswith("f") and name[1:].isdigit() and 1 <= int(name[1:]) <= 12:
        return 0x6F + int(name[1:])
    raise ValueError("Tecla no válida: " + name)


def _key(flags, vk, scan=0):
    i = INPUT()
    i.type = 1
    i.u.ki = KEYBDINPUT(vk, scan, flags, 0, 0)
    _send(i)


def _combo(keys):
    raw = str(keys).strip()
    parts = [p for p in raw.replace("+", " ").split() if p]
    if not parts:
        raise ValueError("Combinación vacía.")
    vks = [_vk(p) for p in parts]
    for vk in vks:
        _key(0, vk)
    time.sleep(0.04)
    for vk in reversed(vks):
        _key(0x2, vk)


def _type_text(text):
    for ch in str(text):
        data = ch.encode("utf-16-le")
        for idx in range(0, len(data), 2):
            unit = int.from_bytes(data[idx:idx + 2], "little")
            down = INPUT()
            down.type = 1
            down.u.ki = KEYBDINPUT(0, unit, 0x4, 0, 0)
            up = INPUT()
            up.type = 1
            up.u.ki = KEYBDINPUT(0, unit, 0x4 | 0x2, 0, 0)
            _send(down, up)


def act(a):
    t = a.get("t")
    if t == "move":
        u.SetCursorPos(int(a["x"]), int(a["y"]))
    elif t == "click":
        x, y = int(a["x"]), int(a["y"])
        button = a.get("button") or "left"
        count = max(1, min(2, int(a.get("count") or 1)))
        u.SetCursorPos(x, y)
        time.sleep(0.05)
        down, up = (RIGHTDOWN, RIGHTUP) if button == "right" else (LEFTDOWN, LEFTUP)
        for _ in range(count):
            _mouse(down)
            time.sleep(0.02)
            _mouse(up)
            time.sleep(0.06)
    elif t == "type":
        _type_text(a.get("text", ""))
    elif t == "key":
        _combo(a.get("keys", ""))
    elif t == "scroll":
        dy = max(-32768, min(32767, int(a.get("dy") or 0)))
        _mouse(WHEEL, dy * 120 if abs(dy) < 20 else dy)
    elif t == "wait":
        time.sleep(max(0, min(10, float(a.get("ms", 100)) / 1000.0)))
    else:
        raise ValueError("Acción desconocida: " + str(t))


def main():
    try:
        data = json.load(sys.stdin)
    except Exception:
        print(json.dumps({"ok": False, "error": "JSON inválido"}))
        return
    try:
        actions = data.get("actions", [])
        for a in actions:
            act(a)
        print(json.dumps({"ok": True, "count": len(actions)}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
