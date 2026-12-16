"""Shared geometry and edit state for the Windows annotation layer. No window access."""
import math

COLORS = ("#70f4d0", "#ffd575", "#ff91b7")
TOOLS = ("mark", "arrow", "box", "draw")
MAX_HISTORY = 96


def label_text(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 160 or not value.isprintable():
        raise ValueError("La etiqueta debe tener entre 1 y 160 caracteres en una sola línea.")
    return value.strip()


def point_spec(value):
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) != {"x", "y", "ratio"}:
        raise ValueError("Falta la proporción de la pantalla.")
    if any(type(n) not in (float, int) or not (0 <= n <= 100) for n in value.values()):
        raise ValueError("Ubicación fuera de la pantalla.")
    if not .2 <= value["ratio"] <= 8:
        raise ValueError("Proporción no válida.")
    return dict(value)


def position(bounds, cursor, spec=None):
    left, top, right, bottom = bounds
    width, height = right-left, bottom-top
    x, y = cursor
    if not left <= x < right or not top <= y < bottom:
        raise ValueError("El cursor no está en este monitor.")
    if not point_spec(spec):
        return x-left, y-top
    if abs(width / height / spec["ratio"] - 1) > .02:
        raise ValueError("La forma del monitor no coincide con el fotograma. Usa una marca manual.")
    return (round((width-1)*spec["x"]/100), round((height-1)*spec["y"]/100))


def label_corner(x, y, w, h, width, height):
    a = x + 28 if x + w + 42 <= width else x - 28 - w
    return (max(12, min(a, width-w-12)), max(12, min(y-h//2, height-h-12)))


class Ink:
    """A tool accepts exactly one gesture, then releases input to the underlying app."""
    def __init__(self, width, height):
        self.width, self.height = width, height
        self.history = []
        self.color = COLORS[0]
        self.cancel()

    def cancel(self):
        self.tool, self.text, self.points = None, "", []

    def arm(self, tool, text=""):
        self.cancel()
        if tool not in TOOLS:
            raise ValueError("Herramienta desconocida.")
        self.text = label_text(text) if tool == "mark" else ""
        self.tool = tool

    def _xy(self, x, y):
        return max(0, min(self.width-1, int(x))), max(0, min(self.height-1, int(y)))

    def start(self, x, y):
        if self.tool:
            self.points = [self._xy(x, y)]

    def move(self, x, y):
        if not self.points:
            return
        point = self._xy(x, y)
        if self.tool == "draw":
            if math.dist(point, self.points[-1]) >= 2 and len(self.points) < 2500:
                self.points.append(point)
        elif self.tool != "mark":
            self.points[1:] = [point]

    def draft(self):
        if not self.points:
            return None
        if self.tool != "mark" and len(self.points) < 2:
            return None
        if self.tool in ("arrow", "box") and math.dist(*self.points) < 5:
            return None
        return (self.tool, self.text, self.color, tuple(self.points))

    def finish(self, x, y):
        self.move(x, y)
        shape = self.draft()
        if shape:
            self.history.append(shape)
            self.history = self.history[-MAX_HISTORY:]
        self.cancel()
        return shape

    def undo(self):
        self.cancel()
        if self.history:
            self.history.pop()

    def clear(self):
        self.cancel()
        self.history.clear()
