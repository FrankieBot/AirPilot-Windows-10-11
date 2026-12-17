"""Monitor geometry for target validation. Reads bounds and DPI only. Never captures pixels."""
import ctypes as c
from ctypes import wintypes as w

if __package__:
    from .layer import Uncertain, layout
else:
    from layer import Uncertain, layout


class Info(c.Structure):
    _fields_ = [("size", w.DWORD), ("area", w.RECT), ("work", w.RECT), ("flags", w.DWORD)]


def read(walk, info, dpi):
    """Build the monitor list from injected Win32 calls. Any doubt fails closed to manual placement."""
    handles, found = [], []
    if not walk(handles.append):
        raise Uncertain("screens")
    for handle in handles:
        m, x, y = Info(), w.UINT(), w.UINT()
        m.size = c.sizeof(m)
        if not info(handle, c.byref(m)) or dpi(handle, 0, c.byref(x), c.byref(y)):
            raise Uncertain("screens")
        found.append((m.area.left, m.area.top, m.area.right, m.area.bottom, x.value))
    return layout(found)


def monitors():
    """Ask Windows for every attached monitor. The calling process must be per-monitor DPI aware."""
    try:
        user = c.WinDLL("user32", use_last_error=True)
        shell = c.WinDLL("shcore", use_last_error=True)
        each = c.WINFUNCTYPE(w.BOOL, w.HANDLE, w.HDC, c.POINTER(w.RECT), w.LPARAM)
        user.EnumDisplayMonitors.argtypes = (w.HDC, c.POINTER(w.RECT), each, w.LPARAM)
        user.EnumDisplayMonitors.restype = w.BOOL
        user.GetMonitorInfoW.argtypes = (w.HANDLE, c.POINTER(Info))
        user.GetMonitorInfoW.restype = w.BOOL
        shell.GetDpiForMonitor.argtypes = (w.HANDLE, c.c_int, c.POINTER(w.UINT), c.POINTER(w.UINT))
        shell.GetDpiForMonitor.restype = c.c_long

        def walk(keep):
            return user.EnumDisplayMonitors(None, None, each(lambda handle, *_: keep(handle) or True), 0)
        return read(walk, user.GetMonitorInfoW, shell.GetDpiForMonitor)
    except (AttributeError, OSError, c.ArgumentError):
        raise Uncertain("screens") from None
