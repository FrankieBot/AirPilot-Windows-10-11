"""Ventanas delicadas para AirPilot Live: dónde un clic o el teclado esperan el permiso de la persona.

Solo texto: recibe el nombre del programa y el título de una ventana, que desktop.live_actions lee
en memoria justo antes de actuar, y responde una categoría. Ni el nombre ni el título se guardan ni
salen del ejecutor; a Live solo le llega la categoría. Las listas son un punto de partida y no
pretenden reconocer todos los programas: lo que no reconocen sigue las reglas de siempre.
"""
import re
import unicodedata

KINDS = ("terminal", "system", "vault", "money", "signin", "unknown")

# Por programa (nombre del ejecutable en minúsculas). Un prefijo cubre los que llevan la versión en el nombre.
PROGRAMS = (
    ("terminal", ("cmd.exe", "powershell.exe", "pwsh.exe", "powershell_ise.exe", "windowsterminal.exe", "conhost.exe",
                  "openconsole.exe", "wsl.exe", "bash.exe", "git-bash.exe", "mintty.exe", "alacritty.exe",
                  "wezterm-gui.exe", "putty.exe", "kitty.exe", "tabby.exe", "hyper.exe"), ()),
    ("system", ("regedit.exe", "mmc.exe", "msconfig.exe", "taskmgr.exe", "cleanmgr.exe", "rstrui.exe", "netplwiz.exe"), ()),
    ("vault", ("1password.exe", "bitwarden.exe", "keepass.exe", "keepassxc.exe", "lastpass.exe", "dashlane.exe",
               "nordpass.exe", "enpass.exe", "proton pass.exe", "ledger live.exe", "exodus.exe", "trezor suite.exe",
               "bitcoin-qt.exe"), ("electrum",)),
    ("money", ("terminal64.exe", "terminal.exe", "metatrader.exe", "tradingview.exe"), ()),
)


def _words(*names):
    return re.compile(r"(?<![a-z0-9])(?:" + "|".join(names) + r")(?![a-z0-9])")


# Por título, ya en minúsculas y sin acentos. Solo palabras completas: «bank» no cuenta dentro de «embankment».
TITLES = (
    ("terminal", _words("simbolo del sistema", "command prompt", "windows powershell", "windows terminal")),
    ("system", _words("editor del registro", "registry editor")),
    ("vault", _words("1password", "bitwarden", "keepass", "keepassxc", "lastpass", "dashlane",
                     "administrador de credenciales", "credential manager", "authenticator")),
    ("money", _words("banco", "banca", "bank", "banking", "paypal", "venmo", "zelle", "stripe", "coinbase", "binance",
                     "kraken", "metatrader", "tradingview", "wallet", "billetera", "checkout", "payment", "payments",
                     "pago", "pagos", "transferencia", "transferencias")),
    ("signin", _words("iniciar sesion", "inicio de sesion", "sign in", "log in", "login", "contrasena", "contrasenas",
                      "password", "passwords", "credenciales", "credentials", "verificacion en dos pasos",
                      "two-factor", "2fa")),
)


def fold(text):
    """Minúsculas y sin acentos, para comparar títulos en español e inglés."""
    plain = unicodedata.normalize("NFKD", str(text or "").lower())
    return "".join(ch for ch in plain if not unicodedata.combining(ch))


def kind(app, title):
    """La categoría de una ventana: "" si no es delicada, "unknown" si Windows no dijo de qué programa es."""
    name = fold(app).strip()
    if not name:
        return "unknown"
    heading = fold(title)
    for found, exact, prefixes in PROGRAMS:
        if name in exact or name.startswith(prefixes):
            by_program = found
            break
    else:
        by_program = ""
    by_title = next((found for found, pattern in TITLES if pattern.search(heading)), "")
    hits = [KINDS.index(k) for k in (by_program, by_title) if k]
    return KINDS[min(hits)] if hits else ""
