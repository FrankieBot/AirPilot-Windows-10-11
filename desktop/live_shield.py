"""Lee de vuelta si Windows deja fuera de las capturas las ventanas de AirPilot Live.

Electron pide la exclusión (setContentProtection, que en Windows usa SetWindowDisplayAffinity con
WDA_EXCLUDEFROMCAPTURE) y este módulo solo pregunta a Windows qué quedó aplicado en cada ventana.
En Windows anteriores a la versión 2004 de Windows 10 esa petición deja la ventana en negro dentro
de la captura en vez de quitarla, así que Live no se fía de haberla pedido: sin una confirmación
exacta para una ventana, la trata como visible y vuelve a esconderla al capturar.

Entrada por stdin: {"windows": ["<identificador decimal>", ...]}. Salida: {"ok": true, "excluded":
[true|false, ...]} en el mismo orden. No lee títulos ni contenido, y no cambia ninguna ventana.
"""
import json
import sys

EXCLUDED = 0x11  # WDA_EXCLUDEFROMCAPTURE: la ventana no aparece en ninguna captura
MAX_WINDOWS = 8
NOT_VALID = "La consulta no es una lista corta de ventanas."


def parse(data):
    """Los identificadores de la consulta, como enteros. Cualquier otra cosa se rechaza entera."""
    windows = data.get("windows") if isinstance(data, dict) else None
    if type(windows) is not list or not 0 < len(windows) <= MAX_WINDOWS:
        raise ValueError(NOT_VALID)
    handles = []
    for item in windows:
        if type(item) is not str or not item.isascii() or not item.isdigit():
            raise ValueError(NOT_VALID)
        handle = int(item)
        if not 0 < handle < 2 ** 64:
            raise ValueError(NOT_VALID)
        handles.append(handle)
    return handles


def check(read, handles):
    """Para cada ventana, si Windows dijo exactamente que queda fuera de las capturas."""
    answers = []
    for handle in handles:
        try:
            value = read(handle)
        except Exception:
            value = None
        answers.append(value == EXCLUDED)
    return answers


def reader():
    """La lectura real: GetWindowDisplayAffinity, que responde para ventanas de cualquier proceso."""
    import ctypes as c
    from ctypes import wintypes as w

    user = c.WinDLL("user32", use_last_error=True)
    user.GetWindowDisplayAffinity.argtypes = (w.HWND, c.POINTER(w.DWORD))
    user.GetWindowDisplayAffinity.restype = w.BOOL

    def read(handle):
        value = w.DWORD(0)
        return int(value.value) if user.GetWindowDisplayAffinity(w.HWND(handle), c.byref(value)) else None

    return read


def main():
    # La respuesta va en ASCII y la entrada se lee como bytes UTF-8, igual que en el ejecutor.
    if sys.platform != "win32":
        print(json.dumps({"ok": False, "error": "AirPilot Live solo funciona en Windows."}))
        return
    try:
        handles = parse(json.loads(sys.stdin.buffer.read()))
    except Exception:
        print(json.dumps({"ok": False, "error": NOT_VALID}))
        return
    try:
        print(json.dumps({"ok": True, "excluded": check(reader(), handles)}))
    except Exception as exc:
        print(json.dumps({"ok": False, "error": str(exc)}))


if __name__ == "__main__":
    main()
