"""Spanish and English on the Windows side. Offline: stand-ins for Tk, Win32, the local service and the clients."""
import ast
import http.client
import json
import re
import threading
import unittest
from pathlib import Path
from unittest.mock import ANY, Mock, patch

import airpilot
from desktop import brain, layer, native, overlay, subscriptions as subs, words
from desktop.layer_host import LayerHost

BASE = Path(airpilot.__file__).resolve().parent
FIXTURE = json.loads((BASE / "tests" / "targets.json").read_text("utf-8"))
SOURCES = [BASE / "airpilot.py", *sorted(file for file in (BASE / "desktop").glob("*.py") if file.name != "words.py")]
# Reviewed: never shown to a person, or the same in both languages. The last two are the beginnings the server
# looks for in a Spanish message to know that an action was cancelled. The whole messages are in the catalog.
TECHNICAL = {"Host", "Origin", "Segoe UI", "Claude", "  AirPilot  ", "AirPilot  /  local  /  ", "C:\\Program Files",
             "text/html; charset=utf-8", "Disable device, model and desktop access",
             "Serve static UI without launching a browser or showing any key", "Language of the interface: es or en",
             "Cancelado", "Anotación cancelada"}
PROSE = re.compile(r"[áéíóúñÁÉÍÓÚÑ¿¡«»…]|^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{3,}$|\s")


def constants(file):
    """Every string of a module that is not a docstring."""
    tree = ast.parse(file.read_text("utf-8"))
    docs = set()
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and node.body:
            first = node.body[0]
            if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant):
                docs.add(id(first.value))
    return [node.value for node in ast.walk(tree)
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and id(node) not in docs]


def technical(text):
    return text in TECHNICAL or text.startswith(("(?i", "default-src ", "camera="))


def page_catalog():
    """The English texts of the page, read from its catalog without running it."""
    block = (BASE / "ui" / "i18n.mjs").read_text("utf-8").split("export const en={", 1)[1].rsplit("\n};", 1)[0]
    block = re.sub(r"^\s*//.*$", "", block, flags=re.M)
    text = r"""'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*\""""
    return {ast.literal_eval(key): ast.literal_eval(value) for key, value in re.findall(rf"({text})\s*:\s*({text})", block)}


class Catalog(unittest.TestCase):
    def test_every_text_for_the_person_has_an_english_version(self):
        missing = [file.name + ": " + text for file in SOURCES for text in constants(file)
                   if re.search(r"[^\W\d_]", text) and PROSE.search(text) and not technical(text) and text not in words.EN]
        self.assertEqual(missing, [])

    def test_the_catalog_keeps_no_unused_text(self):
        used = {text for file in SOURCES for text in constants(file)}
        self.assertEqual([text for text in words.EN if text not in used], [])

    def test_english_keeps_the_values_and_the_edges(self):
        for text, english in words.EN.items():
            with self.subTest(text):
                self.assertIsInstance(english, str)
                self.assertTrue(english.strip())
                self.assertEqual(sorted(set(re.findall(r"\{\d\}", english))), sorted(set(re.findall(r"\{\d\}", text))))
                self.assertEqual(english[:1].isspace(), text[:1].isspace())
                self.assertEqual(english[-1:].isspace(), text[-1:].isspace())

    def test_say_gives_spanish_unless_english_is_asked(self):
        text = "Ruta desconocida."
        self.assertEqual(words.say(text, "es"), text)
        self.assertEqual(words.say(text, "en"), "Unknown route.")
        self.assertEqual(words.say("Texto que nadie tradujo", "en"), "Texto que nadie tradujo")
        self.assertEqual(words.say(None, "en"), None)
        self.assertEqual(words.both(text), "Ruta desconocida. · Unknown route.")

    def test_a_text_with_values_reads_in_spanish_and_is_filled_again_in_english(self):
        sent = words.Filled("Acción enviada a {0}. Comprueba el resultado.", "notepad.exe")
        self.assertEqual(sent, "Acción enviada a notepad.exe. Comprueba el resultado.")
        self.assertEqual(words.say(sent, "es"), sent)
        self.assertEqual(words.say(sent, "en"), "Action sent to notepad.exe. Check the result.")
        self.assertEqual(words.say(words.Filled("Acción enviada a {0}. Comprueba el resultado.", "{0}{1}.exe"), "en"),
                         "Action sent to {0}{1}.exe. Check the result.")

    def test_only_spanish_and_english_are_languages(self):
        self.assertEqual(words.LANGUAGES, ("es", "en"))
        for value, code in (("en", "en"), ("es", "es"), (None, "es"), ("", "es"), ("fr", "es"), ("EN", "es"), (7, "es"), (["en"], "es")):
            self.assertEqual(words.language(value), code, repr(value))

    def test_refusals_say_the_same_in_english_as_on_the_page(self):
        self.assertEqual({code: words.EN[text] for code, text in layer.REASONS.items()}, FIXTURE["native_en"])

    def test_a_text_shared_with_the_page_has_one_english_version(self):
        page = page_catalog()
        self.assertGreater(len(page), 300)
        shared = sorted(set(page) & set(words.EN))
        self.assertGreaterEqual(len(shared), 12)
        self.assertEqual({text: words.EN[text] for text in shared}, {text: page[text] for text in shared})


class Boundary(unittest.TestCase):
    """The page says its language with every order. The server answers in it. Spanish is the default."""
    @classmethod
    def setUpClass(cls):
        cls.s = airpilot.Pilot()
        cls.t = threading.Thread(target=cls.s.serve_forever, daemon=True)
        cls.t.start()

    @classmethod
    def tearDownClass(cls):
        cls.s.shutdown()
        cls.s.server_close()
        cls.t.join(2)

    def call(self, path, data=None, lang=None, method="POST", token=None):
        client = http.client.HTTPConnection("127.0.0.1", self.s.server_port, timeout=5)
        headers = {"Origin": self.s.origin, "X-AirPilot": self.s.token if token is None else token, "Content-Type": "application/json"}
        if lang is not None:
            headers["X-AirPilot-Lang"] = lang
        try:
            client.request(method, path, json.dumps(data or {}), headers)
            res = client.getresponse()
            raw = res.read()
            return res.status, json.loads(raw) if method == "POST" else raw
        finally:
            client.close()

    def order(self, n, **more):
        return {"id": "language-test-%d" % n, "approve": True, "kind": "mark", "value": "Nota", **more}

    def test_errors_follow_the_language_of_the_page(self):
        self.assertEqual(self.call("/nope"), (400, {"error": "Ruta desconocida."}))
        self.assertEqual(self.call("/nope", lang="es"), (400, {"error": "Ruta desconocida."}))
        self.assertEqual(self.call("/nope", lang="en"), (400, {"error": "Unknown route."}))
        for other in ("fr", "EN", "en-US", ""):
            self.assertEqual(self.call("/nope", lang=other), (400, {"error": "Ruta desconocida."}), other)

    def test_a_refused_session_and_a_bad_body_are_told_in_english_too(self):
        self.assertEqual(self.call("/ping", token="otro", lang="en"),
                         (403, {"error": "Invalid session. Open AirPilot from Iniciar.cmd."}))
        self.assertEqual(self.call("/ping", token="otro")[1]["error"], "Sesión no válida. Abre AirPilot desde Iniciar.cmd.")
        client = http.client.HTTPConnection("127.0.0.1", self.s.server_port, timeout=5)
        try:
            client.request("POST", "/ping", b"{", {"Origin": self.s.origin, "X-AirPilot": self.s.token,
                                                    "Content-Type": "application/json", "X-AirPilot-Lang": "en"})
            res = client.getresponse()
            self.assertEqual((res.status, json.loads(res.read())), (400, {"error": "Invalid format."}))
        finally:
            client.close()

    def test_an_unexpected_failure_is_told_in_english_without_details(self):
        with patch.object(native, "perform", side_effect=RuntimeError("private detail")):
            status, body = self.call("/action", self.order(1), lang="en")
        self.assertEqual((status, body), (500, {"error": "The operation could not be completed. Check Windows and try again."}))

    def test_the_result_of_an_action_is_translated_after_the_decision(self):
        with patch.object(native, "perform", return_value="Apertura solicitada a Windows."):
            self.assertEqual(self.call("/action", self.order(2), lang="en"),
                             (200, {"message": "Windows was asked to open it.", "cancelled": False}))
        with patch.object(native, "perform", return_value="Cancelado."):
            self.assertEqual(self.call("/action", self.order(3), lang="en"), (200, {"message": "Cancelled.", "cancelled": True}))
        with patch.object(native, "perform", return_value="Anotación cancelada."):
            self.assertEqual(self.call("/action", self.order(4), lang="en"),
                             (200, {"message": "Annotation cancelled.", "cancelled": True}))
        sent = words.Filled("Acción enviada a {0}. Comprueba el resultado.", "mspaint.exe")
        with patch.object(native, "perform", return_value=sent):
            self.assertEqual(self.call("/action", self.order(5), lang="en")[1]["message"], "Action sent to mspaint.exe. Check the result.")
        with patch.object(native, "perform", return_value=sent):
            self.assertEqual(self.call("/action", self.order(6))[1]["message"], "Acción enviada a mspaint.exe. Comprueba el resultado.")

    def test_the_declared_screen_survives_the_translation(self):
        claim = {"number": 2, "layout": [[-1920, 0, 0, 1080, 96], [0, 0, 1920, 1080, 96]]}
        active = "Capa activa. Puedes usar las apps después de cada trazo. Cerrar quita todas las capas."
        with patch.object(native, "perform", return_value=native.Placed(active, claim)):
            status, body = self.call("/action", self.order(7), lang="en")
        self.assertEqual((status, body["screen"], body["cancelled"]), (200, claim, False))
        self.assertEqual(body["message"], "Layer on. You can use the apps after each stroke. Close removes every layer.")

    def test_a_doubtful_target_keeps_its_code_and_the_manual_way_out(self):
        with patch.object(native, "perform", side_effect=layer.Uncertain("twins")):
            self.assertEqual(self.call("/action", self.order(8), lang="en"),
                             (400, {"error": FIXTURE["native_en"]["twins"], "manual": True, "code": "twins"}))
        with patch.object(native, "perform", side_effect=layer.Uncertain("twins")):
            self.assertEqual(self.call("/action", self.order(9)),
                             (400, {"error": FIXTURE["native"]["twins"], "manual": True, "code": "twins"}))

    def test_windows_and_the_guide_are_told_the_language_only_when_it_is_english(self):
        with patch.object(native, "perform", return_value="Cancelado.") as act:
            self.call("/action", self.order(10), lang="en")
            act.assert_called_once_with("mark", "Nota", ANY, lang="en")
        with patch.object(native, "perform", return_value="Cancelado.") as act:
            self.call("/action", self.order(11), lang="fr")
            act.assert_called_once_with("mark", "Nota", ANY)
        with patch.object(brain, "answer", return_value={"answer": "ok"}) as ask:
            self.call("/ask", {"id": "language-test-12", "text": "Where?"}, lang="en")
            ask.assert_called_once_with({"id": "language-test-12", "text": "Where?"}, ANY, lang="en")
        with patch.object(brain, "answer", return_value={"answer": "ok"}) as ask:
            self.call("/ask", {"id": "language-test-13", "text": "¿Dónde?"})
            ask.assert_called_once_with({"id": "language-test-13", "text": "¿Dónde?"}, ANY)

    def test_the_address_may_choose_the_language_and_nothing_else(self):
        page = self.call("/", method="GET")[1]
        for path in ("/?lang=en", "/?lang=es", "/demo?lang=en", "/demo?lang=es"):
            self.assertEqual(self.call(path, method="GET"), (200, page), path)
        for path in ("/?lang=fr", "/?lang=", "/?", "/?lang=en&x=1", "/?x=1", "/?lang=en#x", "/app.mjs?lang=en",
                     "/i18n.mjs?lang=en", "/?lang=en?lang=es", "/demo?lang=EN", "/anything?lang=en"):
            self.assertEqual(self.call(path, method="GET")[0], 404, path)

    def test_the_start_address_carries_the_chosen_language(self):
        self.assertEqual(airpilot.address("http://127.0.0.1:1", "key", False, None), "http://127.0.0.1:1/#key")
        self.assertEqual(airpilot.address("http://127.0.0.1:1", "key", True, None), "http://127.0.0.1:1/demo#key")
        self.assertEqual(airpilot.address("http://127.0.0.1:1", "key", False, "en"), "http://127.0.0.1:1/?lang=en#key")
        self.assertEqual(airpilot.address("http://127.0.0.1:1", "key", True, "es"), "http://127.0.0.1:1/demo?lang=es#key")
        self.assertEqual(airpilot.options(["--lang", "en"]).lang, "en")
        self.assertIsNone(airpilot.options([]).lang)
        with self.assertRaises(SystemExit), patch("sys.stderr"):
            airpilot.options(["--lang", "fr"])

    def test_the_console_speaks_both_languages_until_one_is_chosen(self):
        line, problem = "  /  Ctrl+C para cerrar", "No hay navegador disponible."
        self.assertEqual(airpilot.console(None)(line), "  /  Ctrl+C para cerrar · Ctrl+C to close")
        self.assertEqual(airpilot.console(None)(problem), "No hay navegador disponible. · No browser is available.")
        self.assertEqual(airpilot.console("en")(line), "  /  Ctrl+C to close")
        self.assertEqual(airpilot.console("en")(problem), "No browser is available.")
        self.assertEqual(airpilot.console("es")(line), line)

    def test_the_launchers_pass_the_language_on_and_speak_both(self):
        start = (BASE / "Iniciar.cmd").read_bytes().decode("utf-8")
        self.assertEqual(start.count("airpilot.py %*\r\n"), 2)
        self.assertNotIn("airpilot.py\r\n", start)
        trial = (BASE / "Probar.cmd").read_bytes().decode("ascii")
        self.assertIn("echo Falta AirPilot-Demo.html. Extrae el ZIP completo y vuelve a intentarlo.\r\n", trial)
        self.assertIn("echo AirPilot-Demo.html is missing. Extract the whole ZIP and try again.\r\n", trial)
        self.assertNotIn("\n", trial.replace("\r\n", ""))


class Guide(unittest.TestCase):
    """What the model is told. The answer of a model is never translated."""
    def setUp(self):
        self.stop = threading.Event()
        self.q = {"model": "local:4b", "text": "Where?", "prefs": "Short"}

    def told(self, *extra, **named):
        with patch.object(brain, "models", return_value=["local:4b"]), \
                patch.object(brain, "request", return_value={"message": {"content": '{"answer":"ok"}'}}) as req:
            self.assertEqual(brain.answer(self.q, self.stop, *extra, **named), {"answer": "ok"})
        return req.call_args.args[1]["messages"][0]["content"]

    def test_a_local_model_gets_its_instructions_in_the_language_of_the_page(self):
        spanish, english = self.told(), self.told(lang="en")
        self.assertEqual(spanish, brain.SYSTEM + "\nPreferencias de estilo: Short")
        self.assertEqual(self.told("es"), spanish)
        self.assertEqual(english, words.EN[brain.SYSTEM] + "\nStyle preferences: Short")
        self.assertTrue(english.startswith("You are AirPilot, a Windows assistant."))
        for rule in ("JSON", "answer", "untrusted", "0 to 100"):
            self.assertIn(rule, english)
        self.assertEqual(self.told(lang="fr"), spanish)

    def test_a_personal_client_gets_the_same_rules_in_english(self):
        data = {"text": "Where?", "approve": True, "acceptUsage": True, "provider": "codex", "model": subs.MODELS["codex"][0]}
        reply = (0, json.dumps({"type": "item.completed", "item": {"type": "agent_message", "text": '{"answer":"ok"}'}})
                 + '\n{"type":"turn.completed"}', "")
        seen = {}
        for lang in ("es", "en"):
            with patch.object(subs.subprocess, "Popen", side_effect=AssertionError("no native client")), \
                    patch.object(subs, "executable", return_value=Path("fake-client.exe")), \
                    patch.object(subs, "run", side_effect=[(0, "Logged in with ChatGPT", ""), reply]) as run, \
                    patch.object(brain, "request", side_effect=AssertionError("no local fallback")):
                self.assertEqual(brain.answer(data, self.stop, lang=lang), {"answer": "ok"})
                seen[lang] = run.call_args.args[3].decode()
        self.assertIn("No uses herramientas ni archivos.", seen["es"])
        self.assertIn(brain.SYSTEM, seen["es"])
        self.assertIn("Do not use tools or files. Return only the requested JSON.", seen["en"])
        self.assertIn(words.EN[brain.SYSTEM], seen["en"])
        for text in ("No uses herramientas", "Eres AirPilot", "Preferencias de estilo"):
            self.assertNotIn(text, seen["en"])


class Bar(unittest.TestCase):
    """The bar of the layer on Windows. Tk is a stand-in. Nothing is drawn."""
    def test_the_worker_is_told_the_language_only_when_it_is_english(self):
        for lang, extra in (("en", {"lang": "en"}), ("es", {}), (None, {})):
            host, stop = LayerHost(), threading.Event()
            host.proc, host.inbox = Mock(), Mock()
            host.proc.poll.return_value = None
            host.inbox.get.return_value = {"message": "ok"}
            self.assertEqual(host.send("draw", "", 5, 6, stop, **({} if lang is None else {"lang": lang})), "ok")
            self.assertEqual(json.loads(host.proc.stdin.write.call_args.args[0]),
                             {"kind": "draw", "text": "", "x": 5, "y": 6, "point": None, "armed": None, "claim": None, **extra})

    def test_perform_hands_the_language_to_the_layer(self):
        stop = threading.Event()
        with patch.object(native.sys, "platform", "win32"), patch.object(native, "await_target", return_value=True), \
                patch.object(native, "cursor", return_value=Mock(x=5, y=6)), \
                patch.object(native.layer_host, "send", return_value="ok") as send:
            self.assertEqual(native.perform("draw", "", stop, lang="en"), "ok")
            send.assert_called_once_with("draw", "", 5, 6, stop, None, None, lang="en")
            send.reset_mock()
            self.assertEqual(native.perform("draw", "", stop), "ok")
            send.assert_called_once_with("draw", "", 5, 6, stop, None, None)

    def test_each_order_sets_the_language_of_the_bar(self):
        for packet, lang in (({"lang": "en"}, "en"), ({}, "es"), ({"lang": "fr"}, "es")):
            fake = Mock()
            fake.surfaces, fake.color = {}, 0
            fake.root.winfo_reqwidth.return_value, fake.root.winfo_reqheight.return_value = 420, 96
            fake.win.bounds.return_value = (0, 0, 1920, 1080)
            with patch.object(overlay, "Surface"):
                overlay.Palette.command(fake, {"kind": "layer", "text": "", "x": 5, "y": 6, "point": None, "armed": None,
                                               "claim": None, **packet})
            fake.speak.assert_called_once_with(lang)

    def test_the_bar_changes_language_with_its_buttons_and_its_status(self):
        fake, undo, text = Mock(), Mock(), Mock()
        fake.labels = [(undo, "Deshacer"), (text, "Poner texto")]
        fake.told = ("Flecha", " · ", "Arrastra para trazar", " · Esc cancela")
        overlay.Palette.speak(fake, "en")
        self.assertEqual(fake.lang, "en")
        undo.config.assert_called_once_with(text="Undo")
        text.config.assert_called_once_with(text="Place text")
        fake.status.config.assert_called_once_with(text="Arrow · Drag to draw · Esc cancels")
        overlay.Palette.speak(fake, "es")
        undo.config.assert_called_with(text="Deshacer")
        fake.status.config.assert_called_with(text="Flecha · Arrastra para trazar · Esc cancela")

    def test_a_status_is_told_in_the_language_of_the_bar(self):
        fake = Mock()
        fake.lang = "en"
        overlay.Palette.tell(fake, "Puedes usar las apps de abajo. Arrastra AirPilot para mover la barra.")
        fake.status.config.assert_called_once_with(text="You can use the apps underneath. Drag AirPilot to move the bar.")
        self.assertEqual(fake.told, ("Puedes usar las apps de abajo. Arrastra AirPilot para mover la barra.",))
        freed = Mock()
        overlay.Palette.release(freed)
        freed.tell.assert_called_once_with("Puedes usar las apps de abajo. Arrastra AirPilot para mover la barra.")


if __name__ == "__main__":
    unittest.main()
