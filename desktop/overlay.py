"""Temporary visual layer on the monitor under the pointer. No screen copy."""
import ctypes as c
from ctypes import wintypes as w
import sys
import tkinter as tk


class Monitor(c.Structure):
    _fields_ = [("size", w.DWORD), ("area", w.RECT), ("work", w.RECT), ("flags", w.DWORD)]


def show(mode, x, y, text):
    user = c.windll.user32
    try:
        user.SetProcessDpiAwarenessContext(c.c_void_p(-4))
    except AttributeError:
        user.SetProcessDPIAware()
    user.MonitorFromPoint.argtypes = [w.POINT, w.DWORD]
    user.MonitorFromPoint.restype = w.HANDLE
    user.GetMonitorInfoW.argtypes = [w.HANDLE, c.POINTER(Monitor)]
    m = Monitor()
    m.size = c.sizeof(m)
    if not user.GetMonitorInfoW(user.MonitorFromPoint(w.POINT(x, y), 2), c.byref(m)):
        raise OSError("monitor")
    r = m.area
    width, height = r.right - r.left, r.bottom - r.top
    x, y = x - r.left, y - r.top
    root = tk.Tk()
    root.withdraw()
    root.overrideredirect(True)
    root.geometry(f"{width}x{height}+{r.left}+{r.top}")
    root.attributes("-topmost", True)
    bg = "#050818"
    if mode == "mark":
        root.attributes("-transparentcolor", bg)
    else:
        root.attributes("-alpha", 0.40)
    canvas = tk.Canvas(root, bg=bg, highlightthickness=0, cursor="crosshair")
    canvas.pack(expand=True, fill="both")
    root.bind("<Escape>", lambda _: root.destroy())
    if mode == "mark":
        canvas.create_oval(x-24, y-24, x+24, y+24, width=5, outline="#38ffdc")
        label = canvas.create_text(max(25, min(width-360, x+34)), max(25, min(height-165, y-18)),
                                   anchor="nw", text=text, fill="white", width=325,
                                   font=("Segoe UI", 15, "bold"))
        a, b, d, e = canvas.bbox(label)
        box = canvas.create_rectangle(a-12, b-9, d+12, e+9, fill="#122045", outline="#47eace")
        canvas.tag_lower(box)
        root.after(5200, root.destroy)
    else:
        canvas.create_text(width//2, 40, text="AIRPILOT     Dibuja con el ratón    ·    Clic derecho para limpiar    ·    Esc para salir",
                           font=("Segoe UI", 16, "bold"), fill="white")
        last = []
        def move(event):
            if last:
                canvas.create_line(*last, event.x, event.y, fill="#6ffff1", width=9, capstyle=tk.ROUND, tags="ink")
            last[:] = [event.x, event.y]
        canvas.bind("<Button-1>", move)
        canvas.bind("<B1-Motion>", move)
        canvas.bind("<ButtonRelease-1>", lambda _: last.clear())
        canvas.bind("<Button-3>", lambda _: canvas.delete("ink"))
        root.after(90000, root.destroy)
    root.deiconify()
    root.focus_force()
    root.mainloop()


if __name__ == "__main__":
    show(sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.stdin.buffer.read().decode("utf-8"))
