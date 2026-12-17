"""Assemble the self-contained simulator from the same UI. No packages or network needed."""
import base64
import hashlib
from pathlib import Path
import re

BASE = Path(__file__).resolve().parent
UI = BASE / "ui"
FILE = BASE / "AirPilot-Demo.html"


def module(name):
    text = (UI / f"{name}.mjs").read_text("utf-8")
    # Replace the device adapters entirely, even in a browser with saved permissions.
    if name == "gesture":
        text = text[:text.index("export async function makeTracker()")]
        text += "export async function makeTracker(){throw new Error('Simulación')}\n"
    if name == "app":
        def span(a,b,replacement):
            nonlocal text
            begin = text.index(a)
            text = text[:begin] + replacement + "\n" + text[text.index(b,begin+1):]
        span("  if(!token)throw", "const errorText", "  return {};\n}")
        span("async function screen() {","$('screen').onclick", "async function screen(){if(feed)endScreen();else demoScreen()}")
        span("async function startCamera(){","$('camera').onclick",
             "async function startCamera(){demoHands()}\nasync function switchCamera(){}")
        span("  if(voice){endVoice();say(", "function stop(){", "};")
        span("const offline=", "let timed=", "const offline=true, token=null, demo=true;")
    text = re.sub(r"^import \{([^}]+)\} from '\./(\w+)\.mjs';",r"const {\1}=modules.\2;",text,flags=re.M)
    exports = re.findall(r"^export (?:async )?(?:function|class|const) ([\w$]+)",text,re.M)
    if name=="board" and "$" not in exports:
        raise ValueError("Missing board selector export")
    text = re.sub(r"^export ","",text,flags=re.M)
    if re.search(r"^import |^export |</script|navigator\.mediaDevices|\bfetch\(|\.SpeechRecognition|\bimport\(",text,re.M|re.I):
        raise ValueError("Unexpected external dependency in "+name)
    return "modules."+name+"=(()=>{\n"+text+"\nreturn {"+",".join(exports)+"};\n})();\n"


def build():
    html = (UI/"index.html").read_text("utf-8")
    css = (UI/"desk.css").read_text("utf-8")
    icon = "data:image/svg+xml;base64," + base64.b64encode((UI/"icon.svg").read_bytes()).decode()
    js = "'use strict';\nconst modules={};\n" + "".join(module(name) for name in (
        "i18n","logic","mesh","gesture","layer","tasks","board","target","app"))
    digest = base64.b64encode(hashlib.sha256(js.encode()).digest()).decode()
    policy = ("default-src 'none'; script-src 'sha256-"+digest+"'; style-src 'unsafe-inline'; "
              "img-src data: blob:; connect-src 'none'; base-uri 'none'; form-action 'none'")
    html = html.replace('<html lang="es">','<html lang="es" data-offline>')
    html = html.replace('<title>', '<meta http-equiv="Content-Security-Policy" content="'+policy+'">\n<title>',1)
    html = html.replace('/icon.svg',icon)
    html = html.replace('<link rel="stylesheet" href="/desk.css">','<style>'+css+'</style>')
    html = html.replace('<script type="module" src="/app.mjs"></script>','')
    return html.replace('</body>', '<script>'+js+'</script>\n</body>')


if __name__ == "__main__":
    FILE.write_text(build(),encoding="utf-8",newline="\n")
    print(FILE.name, FILE.stat().st_size)
