"""Prepara el runtime Python embebido (con Tk) para el backend original de AirPilot."""
import shutil
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
RUNTIME = BUILD / "runtime"
PY = RUNTIME / "python"


def copy_tk(base: Path):
    shutil.copytree(base / "tcl", PY / "tcl", dirs_exist_ok=True)
    shutil.copytree(base / "Lib" / "tkinter", PY / "Lib" / "tkinter", dirs_exist_ok=True)
    dlls = PY / "DLLs"
    dlls.mkdir(parents=True, exist_ok=True)
    for name in ("_tkinter.pyd", "tcl86t.dll", "tk86t.dll", "zlib1.dll"):
        src = base / "DLLs" / name
        if src.exists():
            shutil.copy2(src, dlls / name)
    pth = PY / ("python%d%d._pth" % (sys.version_info.major, sys.version_info.minor))
    if pth.exists():
        text = pth.read_text(encoding="utf-8")
        lines = [ln for ln in text.splitlines() if ln.strip() not in ("Lib", "DLLs")]
        lines += ["Lib", "DLLs", ".." + chr(92) + ".."]
        pth.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main():
    if (PY / "python.exe").exists() and (PY / "DLLs" / "_tkinter.pyd").exists() and (PY / "tcl").exists():
        pth = PY / ("python%d%d._pth" % (sys.version_info.major, sys.version_info.minor))
        if pth.exists():
            text = pth.read_text(encoding="utf-8")
            if (".." + chr(92) + "..") not in text.splitlines():
                pth.write_text(text.rstrip() + chr(10) + ".." + chr(92) + ".." + chr(10), encoding="utf-8")
        print("Runtime Python ya existe en", PY)
        return
    if (PY / "python.exe").exists():
        shutil.rmtree(PY)
    RUNTIME.mkdir(parents=True, exist_ok=True)
    ver = "%d.%d.%d" % sys.version_info[:3]
    url = "https://www.python.org/ftp/python/%s/python-%s-embed-amd64.zip" % (ver, ver)
    zpath = RUNTIME / "python-embed.zip"
    if not zpath.exists():
        print("Descargando", url)
        urllib.request.urlretrieve(url, zpath)
    with zipfile.ZipFile(zpath) as zf:
        zf.extractall(PY)
    base = Path(sys.base_prefix)
    copy_tk(base)
    print("Runtime Python listo en", PY)


if __name__ == "__main__":
    main()
