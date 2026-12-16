"""Optional, local-only hand recognition assets. Installed only on explicit request."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import ssl
import tarfile
import tempfile
import threading
import urllib.request
import urllib.parse
import urllib.error

ROOT = Path(__file__).resolve().parent.parent / "vendor" / "hands-0.10.14"
METADATA = "https://registry.npmjs.org/@mediapipe/tasks-vision/0.10.14"
MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
ASSETS = ("vision_bundle.mjs", "wasm/vision_wasm_internal.js", "wasm/vision_wasm_internal.wasm",
          "wasm/vision_wasm_nosimd_internal.js", "wasm/vision_wasm_nosimd_internal.wasm")
FILES = ASSETS + ("hand_landmarker.task",)
_lock = threading.Lock()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def get(url, limit):
    opener = urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))
    with opener.open(url, timeout=35) as response:
        raw = response.read(limit + 1)
    if not raw or len(raw) > limit:
        raise ValueError("Descarga incompleta o tamaño inesperado.")
    return raw


def ready():
    try:
        digest = json.loads((ROOT / "manifest.json").read_text("utf-8"))
        return all(hashlib.sha256((ROOT / key).read_bytes()).hexdigest() == digest[key] for key in FILES)
    except (OSError, ValueError, KeyError, TypeError):
        return False


def install(stop):
    if not _lock.acquire(False):
        raise ValueError("Ya se están preparando los gestos.")
    try:
        if ready():
            return
        dist = json.loads(get(METADATA, 512000))["dist"]
        expected = "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.14.tgz"
        if dist["tarball"] != expected:
            raise ValueError("La dirección del paquete ha cambiado.")
        if stop.is_set():
            return
        blob = get(expected, 30000000)
        if "sha512-" + base64.b64encode(hashlib.sha512(blob).digest()).decode() != dist["integrity"]:
            raise ValueError("Falló la verificación de MediaPipe.")
        bundle = {}
        with tarfile.open(fileobj=io.BytesIO(blob), mode="r:gz") as archive:
            for key in ASSETS:
                item = archive.getmember("package/" + key)
                if not item.isfile() or item.size > 24000000:
                    raise ValueError("Archivo inesperado en MediaPipe.")
                bundle[key] = archive.extractfile(item).read()
        if stop.is_set():
            return
        bundle["hand_landmarker.task"] = get(MODEL, 15000000)
        if len(bundle["hand_landmarker.task"]) < 1000000:
            raise ValueError("Falta el modelo completo de las manos.")
        if stop.is_set():
            return
        ROOT.mkdir(parents=True, exist_ok=True)
        manifest = {key: hashlib.sha256(value).hexdigest() for key, value in bundle.items()}
        bundle["manifest.json"] = json.dumps(manifest).encode()
        for key, content in bundle.items():
            target = ROOT / key
            target.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as out:
                out.write(content)
            os.replace(out.name, target)
        if not ready():
            raise ValueError("No pude verificar los archivos locales.")
    except (KeyError, TypeError, OSError, urllib.error.URLError, tarfile.TarError, json.JSONDecodeError):
        raise ValueError("No se pudo preparar MediaPipe. Revisa internet y el permiso de escritura. El ratón sigue disponible.") from None
    finally:
        _lock.release()
