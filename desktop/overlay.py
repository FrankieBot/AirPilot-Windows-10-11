"""Persistent, click-through annotation windows. No screen, keyboard or audio recording."""
import ctypes as c
from ctypes import wintypes as w
import json
import os
import queue
import sys
import threading
import tkinter as tk

if __package__:
    from .layer import COLORS, Ink, Uncertain, aim, label_corner, position
    from .screens import monitors
    from .words import language, say
else:
    from layer import COLORS, Ink, Uncertain, aim, label_corner, position
    from screens import monitors
    from words import language, say

KEY = "#070819"
NAVY = "#111b2b"
LAYERED, TRANSPARENT, NOACTIVATE, TOOLWINDOW = 0x80000, 0x20, 0x8000000, 0x80
GWL_EXSTYLE = -20
TOPMOST = -1
TOOLS_ES = {"mark":"Texto", "arrow":"Flecha", "box":"Marco", "draw":"Lápiz"}


class Monitor(c.Structure):
    _fields_ = [("size", w.DWORD), ("area", w.RECT), ("work", w.RECT), ("flags", w.DWORD)]


class Win:
    def __init__(self):
        self.api = c.WinDLL("user32", use_last_error=True)
        try:
            self.api.SetProcessDpiAwarenessContext(c.c_void_p(-4))
        except AttributeError:
            self.api.SetProcessDPIAware()
        def bind(name, restype, *args):
            fn = getattr(self.api, name)
            fn.argtypes, fn.restype = args, restype
            return fn
        self.monitor = bind("MonitorFromPoint", w.HANDLE, w.POINT, w.DWORD)
        self.info = bind("GetMonitorInfoW", w.BOOL, w.HANDLE, c.POINTER(Monitor))
        self.ancestor = bind("GetAncestor", w.HWND, w.HWND, w.UINT)
        self.read = bind("GetWindowLongW", w.LONG, w.HWND, c.c_int)
        self.write = bind("SetWindowLongW", w.LONG, w.HWND, c.c_int, w.LONG)
        self.place = bind("SetWindowPos", w.BOOL, w.HWND, w.HWND,
                          c.c_int, c.c_int, c.c_int, c.c_int, w.UINT)

    def bounds(self, x, y):
        m = Monitor()
        m.size = c.sizeof(m)
        if not self.info(self.monitor(w.POINT(x,y), 0), c.byref(m)):
            raise ValueError("No encontré el monitor elegido.")
        return m.area.left, m.area.top, m.area.right, m.area.bottom

    def position(self, widget, left, top, width, height, passthrough=False):
        widget.update_idletasks()
        hwnd = self.ancestor(widget.winfo_id(), 2)
        if not hwnd:
            raise OSError("HWND")
        if passthrough:
            required = LAYERED | TRANSPARENT | NOACTIVATE | TOOLWINDOW
            self.write(hwnd, GWL_EXSTYLE, self.read(hwnd, GWL_EXSTYLE) | required)
            if self.read(hwnd, GWL_EXSTYLE) & required != required:
                raise OSError("No se pudo habilitar el paso de clics.")
        if not self.place(hwnd, TOPMOST, left, top, width, height, 0x0010 | 0x0020 | 0x0040):
            raise OSError("No se pudo colocar la ventana.")


def sheet(root, bounds, ink=False):
    left,top,right,bottom = bounds
    t = tk.Toplevel(root)
    t.withdraw()
    t.overrideredirect(True)
    t.attributes("-topmost", True)
    t.configure(bg=KEY)
    t.geometry(f"{right-left}x{bottom-top}+0+0")
    if ink:
        t.attributes("-transparentcolor", KEY)
    else:
        # A separate, almost invisible sheet captures exactly one manual gesture.
        # It is destroyed as soon as the mouse is released, on Esc or on timeout.
        t.attributes("-alpha", .012)
        t.configure(cursor="crosshair")
    return t


class Surface:
    def __init__(self, owner, bounds):
        self.owner, self.bounds = owner, bounds
        left, top, right, bottom = bounds
        self.ink = Ink(right-left, bottom-top)
        self.window = sheet(owner.root, bounds, True)
        self.canvas = tk.Canvas(self.window, bg=KEY, highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)
        try:
            self.window.deiconify()
            owner.win.position(self.window, left, top, right-left, bottom-top, True)
        except Exception:
            self.window.destroy()
            raise

    def paint(self, shape, tag="done"):
        if not shape:
            return
        tool, text, color, pts = shape
        cv = self.canvas
        coords = [n for pair in pts for n in pair]
        if tool == "mark":
            x,y = pts[0]
            cv.create_oval(x-12,y-12,x+12,y+12,outline=color,width=4,tags=tag)
            item = cv.create_text(0,0,anchor="nw",text=text,fill="white",width=min(360,self.ink.width-48),
                                  font=("Segoe UI",14,"bold"),tags=tag)
            a,b,d,e = cv.bbox(item)
            cx,cy = label_corner(x,y,d-a,e-b,self.ink.width,self.ink.height)
            cv.coords(item,cx,cy)
            a,b,d,e = cv.bbox(item)
            bg = cv.create_rectangle(a-9,b-7,d+9,e+7,fill=NAVY,outline=color,width=2,tags=tag)
            cv.tag_lower(bg,item)
        elif tool == "box":
            cv.create_rectangle(*coords,outline=color,width=4,tags=tag)
        elif tool == "arrow":
            cv.create_line(*coords,fill=color,width=5,arrow=tk.LAST,arrowshape=(16,20,8),tags=tag)
        else:
            cv.create_line(*coords,fill=color,width=5,capstyle=tk.ROUND,joinstyle=tk.ROUND,tags=tag)

    def render(self):
        self.canvas.delete("all")
        for shape in self.ink.history:
            self.paint(shape)


class Palette:
    def __init__(self, win, inbox):
        self.win, self.inbox = win, inbox
        self.root = root = tk.Tk()
        root.withdraw()
        root.overrideredirect(True)
        root.attributes("-topmost", True)
        root.configure(bg=NAVY, padx=6,pady=6)
        self.surfaces = {}
        self.active = self.capture = self.timeout = None
        self.color = 0
        self.drag = None
        # Texts are kept in Spanish and shown in `lang`. The page says its language with every order.
        self.lang, self.labels, self.told = "es", [], ()
        row = tk.Frame(root,bg=NAVY)
        row.pack(fill="x")
        title = tk.Label(row,text="  AirPilot  ",bg=NAVY,fg=COLORS[0],cursor="fleur",font=("Segoe UI",11,"bold"))
        title.pack(side="left")
        title.bind("<ButtonPress-1>",self.grab)
        title.bind("<B1-Motion>",self.move)
        def add(frame, name, fn, fg="#f4f8ff"):
            b = tk.Button(frame,text=name,command=fn,bg="#26364a",fg=fg,relief="flat",
                          activebackground="#335272",activeforeground="white",font=("Segoe UI",10),padx=5)
            b.pack(side="left",padx=2)
            self.labels.append((b,name))
            return b
        for tool in ("arrow","box","draw"):
            add(row,TOOLS_ES[tool],lambda name=tool:self.arm(name))
        self.swatch = add(row,"●",self.cycle,COLORS[0])
        add(row,"Deshacer",self.undo)
        add(row,"Limpiar",self.clear)
        add(row,"Cerrar",root.destroy,"#ffaaa7")
        field = tk.Frame(root,bg=NAVY)
        field.pack(fill="x",pady=(5,0))
        self.text = tk.Entry(field,bg="#0a1220",fg="white",insertbackground="white",font=("Segoe UI",11),relief="flat")
        self.text.pack(side="left",fill="both",expand=True,padx=(4,3))
        self.text.bind("<Return>",lambda e:self.arm("mark"))
        add(field,"Poner texto",lambda:self.arm("mark"))
        add(field,"Usar apps",self.release,COLORS[0])
        self.status = tk.Label(root,text="",bg=NAVY,fg="#b7c8dc",font=("Segoe UI",9),anchor="w")
        self.status.pack(fill="x",padx=5)
        root.bind("<Escape>",lambda _:self.release())
        root.after(30,self.poll)

    def grab(self, e):
        self.drag = (e.x_root-self.root.winfo_rootx(), e.y_root-self.root.winfo_rooty())

    def move(self, e):
        if self.drag:
            w,h = self.root.winfo_width(), self.root.winfo_height()
            x,y,r,b = self.active.bounds
            self.win.position(self.root,max(x,min(r-w,e.x_root-self.drag[0])),
                              max(y,min(b-h,e.y_root-self.drag[1])),w,h)

    def cycle(self):
        self.color = (self.color+1)%len(COLORS)
        self.swatch.config(fg=COLORS[self.color])
        if self.active:
            self.active.ink.color = COLORS[self.color]

    def speak(self, lang):
        self.lang = lang
        for widget,text in self.labels:
            widget.config(text=say(text,lang))
        self.status.config(text="".join(say(part,lang) for part in self.told))

    def tell(self, *parts):
        self.told = parts
        self.status.config(text="".join(say(part,self.lang) for part in parts))

    def release(self):
        if self.timeout:
            self.root.after_cancel(self.timeout)
            self.timeout = None
        if self.capture:
            self.capture.destroy()
            self.capture = None
        if self.active:
            self.active.canvas.delete("draft")
            self.active.ink.cancel()
        self.tell("Puedes usar las apps de abajo. Arrastra AirPilot para mover la barra.")

    def undo(self):
        self.release()
        self.active.ink.undo()
        self.active.render()

    def clear(self):
        self.release()
        self.active.ink.clear()
        self.active.render()

    def arm(self, tool):
        self.release()
        surface = self.active
        try:
            surface.ink.arm(tool,self.text.get())
            surface.ink.color = COLORS[self.color]
            x,y,r,b = surface.bounds
            cap = self.capture = sheet(self.root,surface.bounds)
            cap.bind("<Escape>",lambda _:self.release())
            cap.bind("<Button-3>",lambda _:self.release())
            cap.bind("<Button-1>",lambda e:surface.ink.start(e.x_root-x,e.y_root-y))
            def preview(e):
                surface.ink.move(e.x_root-x,e.y_root-y)
                surface.canvas.delete("draft")
                surface.paint(surface.ink.draft(),"draft")
            def finish(e):
                surface.ink.finish(e.x_root-x,e.y_root-y)
                surface.render()
                self.release()
            cap.bind("<B1-Motion>",preview)
            cap.bind("<ButtonRelease-1>",finish)
            cap.deiconify()
            self.win.position(cap,x,y,r-x,b-y)
            cap.focus_force()
            self.root.lift()
            self.timeout = self.root.after(25000,self.release)
            self.tell(TOOLS_ES[tool]," · ","Haz clic para colocar" if tool=="mark" else "Arrastra para trazar"," · Esc cancela")
        except Exception as e:
            self.release()
            self.tell(str(e) if isinstance(e,ValueError) else "No se pudo iniciar el trazo.")
            return False
        return True

    def command(self, packet):
        self.speak(language(packet.get("lang")))
        self.release()
        x,y,kind = packet["x"],packet["y"],packet["kind"]
        if packet["point"] is None:
            bounds = self.win.bounds(x,y)
            px,py = position(bounds,(x,y))
        else:
            # Decide again right before drawing. A target in doubt never gets an automatic mark.
            bounds,(px,py) = aim(monitors(),(x,y),packet["point"],packet["armed"],packet["claim"])
        left,top,right,bottom = bounds
        if bounds not in self.surfaces:
            self.surfaces[bounds] = Surface(self,bounds)
        self.active = surf = self.surfaces[bounds]
        self.root.update_idletasks()
        w,h = self.root.winfo_reqwidth(),self.root.winfo_reqheight()
        self.root.deiconify()
        y0 = bottom-h-75 if py < h+60 else top+20
        self.win.position(self.root,left+max(0,(right-left-w)//2),max(top,y0),w,h)
        if kind == "mark":
            surf.ink.color = COLORS[self.color]
            surf.ink.arm(kind,packet["text"])
            surf.ink.start(px,py)
            surf.ink.finish(px,py)
            surf.render()
        elif kind != "layer" and not self.arm(kind):
            raise ValueError("No se pudo iniciar el trazo.")
        return "Capa activa. Puedes usar las apps después de cada trazo. Cerrar quita todas las capas."

    def poll(self):
        try:
            packet = self.inbox.get_nowait()
        except queue.Empty:
            pass
        else:
            if packet is None:
                self.root.destroy()
                return
            try:
                response = {"message":self.command(packet)}
            except Exception as e:
                self.release()
                response = {"error":str(e) if isinstance(e,ValueError) else "Windows no pudo abrir la capa."}
                if isinstance(e,Uncertain):
                    response["code"] = e.code
            print(json.dumps(response),flush=True)
        self.root.after(40,self.poll)


def main():
    inbox = queue.Queue()
    def read():
        try:
            pending = b""
            while True:
                block = os.read(sys.stdin.fileno(), 4096)
                if not block:
                    break
                pending += block
                while b"\n" in pending:
                    line, pending = pending.split(b"\n",1)
                    inbox.put(json.loads(line))
        finally:
            inbox.put(None)
    threading.Thread(target=read,daemon=True).start()
    Palette(Win(),inbox).root.mainloop()


if __name__ == "__main__":
    main()
