"""Shared geometry and edit state for the Windows annotation layer. No window access."""
import math

COLORS = ("#70f4d0", "#ffd575", "#ff91b7")
TOOLS = ("mark", "arrow", "box", "draw")
MAX_HISTORY = 96
MAX_AGE = 120000  # Milliseconds a frame may steer an automatic mark.
POINTER = "pointer"  # The person declares the shared screen by pointing at it when confirming.
REASONS = {
    "twins": "Hay más de un monitor que coincide con el fotograma. AirPilot no puede saber cuál compartiste.",
    "shape": "Ningún monitor coincide con el fotograma. Pudo cambiar la resolución o la escala.",
    "aim": "El cursor no está en el monitor que coincide con el fotograma.",
    "layout": "Cambiaron los monitores mientras confirmabas.",
    "stale": "La captura tiene más de dos minutos y la pantalla pudo cambiar.",
    "screens": "Windows no informó la disposición de los monitores.",
    "claim": "La pantalla que indicaste no coincide con el fotograma. Indica otra o marca a mano.",
}


class Uncertain(ValueError):
    """The source, target or freshness of a model point is in doubt. Nothing is drawn. Manual marks still work."""
    def __init__(self, code):
        super().__init__(REASONS[code])
        self.code = code


def label_text(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 160 or not value.isprintable():
        raise ValueError("La etiqueta debe tener entre 1 y 160 caracteres en una sola línea.")
    return value.strip()


def point_spec(value):
    if value is None:
        return None
    if not isinstance(value, dict) or set(value) != {"x", "y", "width", "height", "age"}:
        raise ValueError("Falta el origen del fotograma.")
    if any(type(value[k]) not in (float, int) or not (0 <= value[k] <= 100) for k in ("x", "y")):
        raise ValueError("Ubicación fuera de la pantalla.")
    if any(type(value[k]) is not int for k in ("width", "height", "age")):
        raise ValueError("Origen del fotograma no válido.")
    if not (16 <= value["width"] <= 32768 and 16 <= value["height"] <= 32768 and value["age"] >= 0):
        raise ValueError("Origen del fotograma no válido.")
    return dict(value)


def layout(value):
    """Monitors as (left, top, right, bottom, dpi) in physical pixels. Anything else is an unknown desktop."""
    try:
        found = [tuple(m) for m in value]
    except TypeError:
        raise Uncertain("screens") from None
    if not 0 < len(found) <= 16 or any(
            len(m) != 5 or any(type(n) is not int for n in m) or m[2] <= m[0] or m[3] <= m[1]
            or not 48 <= m[4] <= 960 for m in found):
        raise Uncertain("screens")
    return found


def screen_spec(value):
    """What the person said about the shared screen: nothing, "the one I point at", or a numbered screen of a
    layout they were shown. Untrusted input. A malformed value is an error, never a doubt with a manual way out."""
    if value is None or type(value) is str and value == POINTER:
        return value
    try:
        if not isinstance(value, dict) or set(value) != {"number", "layout"}:
            raise ValueError
        seen = layout(value["layout"])
        if type(value["number"]) is not int or not 1 <= value["number"] <= len(seen):
            raise ValueError
    except ValueError:
        raise ValueError("Pantalla no válida.") from None
    return {"number": value["number"], "layout": [list(m) for m in seen]}


def order(monitors):
    """Screens in reading order: top row first, left to right. A screen joins a row when its middle is above the
    bottom of the row's first screen. The numbers are AirPilot's own and can differ from Windows Settings."""
    rest, out = sorted(layout(monitors), key=lambda m: (m[1], m[0])), []
    while rest:
        floor = rest[0][3]
        row = [m for m in rest if (m[1]+m[3])/2 < floor]
        out += sorted(row, key=lambda m: m[0])
        rest = [m for m in rest if m not in row]
    return out


def number(monitors, bounds):
    """The 1-based number of the screen with these bounds, or 0 when it is not attached."""
    found = [m[:4] for m in order(monitors)]
    return found.index(tuple(bounds))+1 if tuple(bounds) in found else 0


def fits(monitors, spec):
    """Every attached monitor that can be the captured source, compared in physical and in DPI-scaled pixels."""
    w, h = point_spec(spec)["width"], spec["height"]
    if spec["age"] > MAX_AGE:
        raise Uncertain("stale")
    match = [m[:4] for m in layout(monitors) if any(
        abs((m[2]-m[0])*k - w) <= 2 and abs((m[3]-m[1])*k - h) <= 2 for k in (1, 96/m[4]))]
    if not match:
        raise Uncertain("shape")
    return match


def unique(monitors, spec, claim=None):
    """The one monitor that can be the captured source. A matching size or shape alone never proves identity, so a
    tie is refused unless the person named the screen, in a layout that still stands, and it is one of the candidates."""
    claim, match = screen_spec(claim), fits(monitors, spec)
    if isinstance(claim, dict):
        if sorted(layout(claim["layout"])) != sorted(layout(monitors)):
            raise Uncertain("layout")
        named = order(monitors)[claim["number"]-1][:4]
        if named not in match:
            raise Uncertain("claim")
        return named
    if len(match) != 1:
        raise Uncertain("twins")
    return match[0]


def aim(monitors, cursor, spec, armed=None, claim=None):
    """Decide where a model point lands, or refuse. Pure: the caller reads Windows and does the drawing.
    `armed` is the layout seen when the user reviewed the mark. `monitors` is the layout at confirmation.
    `claim` is what the person declared. With POINTER, the candidate under the cursor is the declared screen."""
    claim = screen_spec(claim)
    if armed is not None and sorted(layout(armed)) != sorted(layout(monitors)):
        raise Uncertain("layout")
    inside = lambda m: m[0] <= cursor[0] < m[2] and m[1] <= cursor[1] < m[3]
    found = [m for m in fits(monitors, spec) if inside(m)][:1] if claim == POINTER else [unique(monitors, spec, claim)]
    if not found or not inside(found[0]):
        raise Uncertain("aim")
    return found[0], position(found[0], cursor, spec)


def position(bounds, cursor, spec=None):
    left, top, right, bottom = bounds
    width, height = right-left, bottom-top
    x, y = cursor
    if not left <= x < right or not top <= y < bottom:
        raise ValueError("El cursor no está en este monitor.")
    if not point_spec(spec):
        return x-left, y-top
    if abs(width / height / (spec["width"] / spec["height"]) - 1) > .02:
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
