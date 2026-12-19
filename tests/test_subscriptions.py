"""No executable, device, credentials or network. Only synthetic client transcripts."""
import base64
import json
import os
from pathlib import Path
import subprocess
import threading
import unittest
from unittest.mock import Mock, patch

import airpilot
from desktop import brain, subscriptions as subs

IMG = base64.b64encode(b"\xff\xd8fiction\xff\xd9").decode()
CODEX = (0, "", "Logged in using ChatGPT\n")
CLAUDE = {"loggedIn": True, "authMethod": "claude.ai", "apiProvider": "firstParty",
          "subscriptionType": "max", "email": "fiction@example.invalid", "orgId": "private"}
TEXT = "¿Dónde está el panel? & $(nada) --model ejemplo"


def auth(**overrides):
    return (0, json.dumps({**CLAUDE, **overrides}), "")


def args(provider="codex", **changes):
    return {"text": TEXT, "approve": True, "acceptUsage": True, "provider": provider,
            "model": subs.MODELS[provider][0], **changes}


def codex(answer):
    return 0, "\n".join([json.dumps({"type": "item.completed", "item": {"type": "agent_message",
                            "text": answer}}), '{"type":"turn.completed"}']), ""


def claude(model=subs.FABLE, **extra):
    return 0, json.dumps({"type": "result", "subtype": "success", "is_error": False,
                          "modelUsage": {model: {}}, "result": '{"answer":"Hecho","x":0,"y":100}', **extra}), ""


class OfflineClients(unittest.TestCase):
    def setUp(self):
        self.stop = threading.Event()
        self.launch = self.mock(subs.subprocess, "Popen", side_effect=AssertionError("no native client"))
        self.program = self.mock(subs, "executable", return_value=Path("fake-client.exe"))
        self.run = self.mock(subs, "run", side_effect=AssertionError("no unplanned call"))
        self.mock(brain, "request", side_effect=AssertionError("no local fallback"))

    def mock(self, target, name, **kwargs):
        item = patch.object(target, name, **kwargs)
        self.addCleanup(item.stop)
        return item.start()

    def test_status_no_personal_data(self):
        self.run.side_effect = [CODEX, auth()]
        self.assertEqual(subs.check("codex", self.stop), {"session": "ChatGPT", "plan": ""})
        self.assertEqual(subs.check("claude", self.stop), {"session": "Claude", "plan": "max"})
        self.assertEqual(self.run.call_args_list[0].args[0][1:], ["login", "status"])
        self.assertEqual(self.run.call_args_list[1].args[0][1:], ["auth", "status", "--json"])

    def test_codex_key_or_unknown_auth_blocked(self):
        for reply in [(0, "Logged in with API key private", ""), (1, "", "private"),
                      (0, "Logged in with ChatGPT\nAPI key private", ""), (0, "", "")]:
            self.run.side_effect = [reply]
            with self.assertRaisesRegex(ValueError, "ChatGPT") as err:
                brain.answer(args(), self.stop)
            self.assertNotIn("private", str(err.exception))

    def test_claude_key_gateway_or_unknown_auth_blocked(self):
        for reply in [auth(authMethod="api_key"), auth(authMethod="oauth_token"), auth(authMethod="third_party"),
                      auth(apiProvider="bedrock"), auth(apiKeySource="env"), auth(loggedIn=False), (0, "private", "")]:
            self.run.side_effect = [reply]
            with self.assertRaisesRegex(ValueError, "Claude Code"):
                brain.answer(args("claude"), self.stop)

    def test_failed_claude_response_does_not_return_raw_error(self):
        self.run.side_effect = [auth(), claude(is_error=True, result="429 private")]
        with self.assertRaisesRegex(ValueError, "cuota") as error:
            brain.answer(args("claude"), self.stop)
        self.assertNotIn("private", str(error.exception))
        self.assertEqual(self.run.call_count, 2)

    def test_fable_requires_recognized_included_plan(self):
        for plan in ("pro", None, "", "enterprise"):
            self.run.side_effect = [auth(subscriptionType=plan)]
            with self.assertRaisesRegex(ValueError, "Max o Ultra"):
                brain.answer(args("claude"), self.stop)

    def test_opus_is_separate_user_choice(self):
        model = "claude-opus-5-5"
        self.run.side_effect = [auth(subscriptionType="pro"), claude(model)]
        self.assertEqual(brain.answer(args("claude", model=model), self.stop), {"answer": "Hecho"})
        self.assertIn(model, self.run.call_args.args[0])
        self.assertNotIn(subs.FABLE, self.run.call_args.args[0])

    def test_confirmations_before_check(self):
        for provider in ("codex", "claude"):
            for field in ("acceptUsage", "approve", "approveImage"):
                for bad in (1, False, None, "true"):
                    data = args(provider, frame=IMG, approveImage=True)
                    data[field] = bad
                    with self.assertRaises(ValueError):
                        brain.answer(data, self.stop)
        self.program.assert_not_called()
        self.run.assert_not_called()

    def test_untrusted_input_rejected_before_check(self):
        for bad in ({"model": "gpt-6.3-astra --other"}, {"model": subs.FABLE}, {"model": None},
                    {"frame": "QUJD", "approveImage": True}, {"text": " "}, {"prefs": "x"*501},
                    {"history": [{"question": "a", "answer": "b"}]}, {"provider": "https://example.invalid/"}):
            with self.assertRaises(ValueError):
                brain.answer({**args(), **bad}, self.stop)
        self.run.assert_not_called()

    def test_codex_text_only_no_actions_or_coordinates(self):
        self.run.side_effect = [(0, "Logged in with ChatGPT", ""),
                                codex('{"answer":"Prueba","x":12,"y":48,"kind":"write"}')]
        data = args(remember=True, history=[{"question": "Antes", "answer": "Ayer"}], prefs="Breve")
        self.assertEqual(brain.answer(data, self.stop), {"answer": "Prueba"})
        cmd, folder, _, payload = self.run.call_args.args
        self.assertFalse(Path(folder).exists())
        for item in ("exec", "--ephemeral", "--ignore-user-config", "read-only", 'approval_policy="never"',
                     'model_reasoning_effort="max"', 'web_search="disabled"', "features.shell_tool=false",
                     'features.multi_agent=false', "--json", "-"):
            self.assertIn(item, cmd)
        self.assertNotIn("--model", cmd)
        self.assertNotIn("--image", cmd)
        for text in (TEXT, "Antes", "Ayer", "Breve"):
            self.assertIn(text, payload.decode())
            self.assertNotIn(text, str(cmd))

    def test_codex_image_only_lives_in_scratch(self):
        seen = []
        def scripted(cmd, folder, stop, payload=None, **kw):
            if payload is None:
                return CODEX
            file = cmd[cmd.index("--image")+1]
            seen.append(file)
            self.assertEqual(file.parent, Path(folder))
            self.assertEqual(file.read_bytes(), base64.b64decode(IMG))
            self.assertNotIn(IMG, payload.decode())
            return codex('{"answer":"Prueba","x":20,"y":28}')
        self.run.side_effect = scripted
        result = brain.answer(args(frame=IMG, approveImage=True), self.stop)
        self.assertEqual(result, {"answer": "Prueba", "x": 20, "y": 28})
        self.assertFalse(seen[0].exists())

    def test_claude_vision_stdin_only(self):
        self.run.side_effect = [auth(subscriptionType="Ultra"), claude()]
        result = brain.answer(args("claude", frame=IMG, approveImage=True), self.stop)
        self.assertEqual(result, {"answer": "Hecho", "x": 0, "y": 100})
        cmd, folder, _, payload = self.run.call_args.args
        self.assertFalse(Path(folder).exists())
        for item in ("-p", "--safe-mode", "--restricted", "--strict-mcp-config",
                     "--no-session-persistence", "--no-chrome", "--disable-slash-commands"):
            self.assertIn(item, cmd)
        self.assertEqual(cmd[cmd.index("--tools")+1], "")
        self.assertEqual(json.loads(cmd[cmd.index("--settings")+1]), {"switchModelsOnFlag": False})
        self.assertEqual(cmd[cmd.index("--prompt-suggestions")+1], "false")
        self.assertEqual(cmd[cmd.index("--effort")+1], "max")
        self.assertNotIn(TEXT, str(cmd))
        self.assertNotIn(IMG, str(cmd))
        self.assertEqual(len(payload.splitlines()), 1)
        blocks = json.loads(payload)["message"]["content"]
        self.assertEqual(blocks[0]["source"]["data"], IMG)
        self.assertIn(TEXT, blocks[1]["text"])

    def test_no_silent_swaps(self):
        self.run.side_effect = [auth(), claude("another-model")]
        with self.assertRaisesRegex(ValueError, "no confirmó"):
            brain.answer(args("claude"), self.stop)
        self.assertEqual(self.run.call_count, 2)

    def test_malformed_or_partial_client_output(self):
        for raw in ["{}", "private", '{"type":"turn.started"}', '{"type":"turn.completed"}',
                    '{"type":"item.completed","item":{"type":"agent_message","text":"private"}}']:
            self.run.side_effect = [CODEX, (0, raw, "private")]
            with self.assertRaises(ValueError) as err:
                brain.answer(args(), self.stop)
            self.assertNotIn("private", str(err.exception))

    def test_output_schema_enforced(self):
        for response in ["No JSON", "{}", '{"answer":1}', '{"answer":""}']:
            self.run.side_effect = [CODEX, codex(response)]
            with self.assertRaisesRegex(ValueError, "válida"):
                brain.answer(args(), self.stop)

    def test_markdown_wrapper_and_invalid_point(self):
        self.run.side_effect = [CODEX, codex('```json\n{"answer":"Ubicación","x":-1,"y":22}\n```')]
        self.assertEqual(brain.answer(args(frame=IMG, approveImage=True), self.stop), {"answer": "Ubicación"})

    def test_rate_limit_permissions_no_retry_or_diagnostics(self):
        for reason, expect in [("429", "cuota"), ("403", "acceso"), ("other", "Falló")]:
            self.run.side_effect = [CODEX, (1, "", reason + " private")]
            with self.assertRaisesRegex(ValueError, expect) as error:
                brain.answer(args(), self.stop)
            self.assertNotIn("private", str(error.exception))
        self.assertEqual(self.run.call_count, 6)

    def test_stopped_before_approval_or_after_auth(self):
        self.stop.set()
        self.assertEqual(brain.answer(args(), self.stop), {})
        self.run.assert_not_called()
        self.stop.clear()
        def cancel(*_):
            self.stop.set()
            return CODEX
        self.run.side_effect = cancel
        self.assertEqual(brain.answer(args(), self.stop), {})
        self.assertEqual(self.run.call_count, 1)

    def test_recheck_auth_and_block_replay(self):
        self.run.side_effect = [CODEX, (1, "", "")]
        with airpilot.Pilot() as server:
            status = {"id": "fake-id-100", "provider": "codex", "approve": True}
            self.assertEqual(server.dispatch("/check-client", status)["session"], "ChatGPT")
            data = args(id="fake-id-101")
            with self.assertRaisesRegex(ValueError, "ChatGPT"):
                server.dispatch("/ask", data)
            with self.assertRaisesRegex(ValueError, "duplicada"):
                server.dispatch("/ask", data)
        self.assertEqual(self.run.call_count, 2)

    def test_demo_denies_both_routes(self):
        with airpilot.Pilot(demo=True) as server:
            for path in ("/ask", "/check-client"):
                with self.assertRaisesRegex(ValueError, "simulación"):
                    server.dispatch(path, args(id="fake-id-123"))
        self.run.assert_not_called()

    def test_check_requires_explicit_permission(self):
        with airpilot.Pilot() as server, self.assertRaisesRegex(ValueError, "Confirma"):
            server.dispatch("/check-client", args(id="fake-id-123", approve=False))
        self.run.assert_not_called()


class SimulatedProcess(unittest.TestCase):
    def test_subprocess_environment_is_allowlisted(self):
        keepout = ("OPENAI_API_KEY", "CODEX_API_KEY", "ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN",
                   "CODEX_HOME", "ANTHROPIC_BASE_URL", "OPENAI_BASE_URL", "NODE_OPTIONS", "OTHER_SECRET")
        with patch.dict(os.environ, {k: "fiction" for k in keepout}, clear=True):
            env = subs.environment()
            for k in keepout:
                self.assertNotIn(k, env)
            self.assertNotIn("fiction", env.values())

    def test_shell_never_interprets_input(self):
        child = Mock(returncode=0)
        child.communicate.side_effect = [subprocess.TimeoutExpired("fake", 1), (b"ok", b"")]
        with patch.object(subs.subprocess, "Popen", return_value=child) as start:
            self.assertEqual(subs.run(["fake.exe"], "fake", threading.Event(), b"a&b"), (0, "ok", ""))
        self.assertIs(start.call_args.kwargs["shell"], False)
        self.assertEqual(child.communicate.call_count, 2)
        self.assertIsNone(child.communicate.call_args.args[0])

    def test_kill_on_timeout(self):
        child = Mock()
        child.poll.return_value = None
        with patch.object(subs.subprocess, "Popen", return_value=child):
            with self.assertRaisesRegex(ValueError, "Tiempo agotado"):
                subs.run(["fake.exe"], "fake", threading.Event(), timeout=0)
        child.kill.assert_called_once()
        child.communicate.assert_called_once()

    def test_kill_on_stop(self):
        child, stop = Mock(), threading.Event()
        child.poll.return_value = None
        def finish(*a, **kw):
            if not stop.is_set():
                stop.set()
                raise subprocess.TimeoutExpired("fake", 1)
            return b"", b""
        child.communicate.side_effect = finish
        with patch.object(subs.subprocess, "Popen", return_value=child):
            self.assertIsNone(subs.run(["fake.exe"], "fake", stop))
        child.kill.assert_called_once()

    def test_missing_client_or_invalid_provider(self):
        with patch.object(subs.sys, "platform", "win32"), patch.object(subs.Path, "is_file", return_value=False):
            for key in ("codex", "claude", "other", [], None):
                with self.assertRaises(ValueError):
                    subs.executable(key)
