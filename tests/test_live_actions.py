"""AirPilot Live executor against a fake Windows. Nothing here moves the mouse, types or reads a real monitor."""
import ctypes as c
import io
import json
import types
import unittest
from pathlib import Path
from unittest.mock import patch

from desktop import live_actions as la

CONTRACT = json.loads((Path(__file__).parent / "live-contract.json").read_text(encoding="utf-8"))
SOLO = {"x": 0, "y": 0, "w": 1000, "h": 1000}
LEFT = {"x": -1000, "y": 0, "w": 1000, "h": 1000}
ABOVE = {"x": 0, "y": -1000, "w": 1000, "h": 1000}


def edges(screen):
    return (screen["x"], screen["y"], screen["x"] + screen["w"], screen["y"] + screen["h"])


class Desk:
    """Stands in for desktop.live_actions.Desk and records what the executor would have done."""

    def __init__(self, screens=(SOLO,), aware=True, pointer=(5, 5), stuck=False, lost=False):
        self.calls = []
        self.found = [edges(s) for s in screens]
        self.is_aware, self.pointer, self.stuck, self.lost = aware, pointer, stuck, lost

    def aware(self):
        self.calls.append(("aware",))
        return self.is_aware

    def monitors(self):
        self.calls.append(("monitors",))
        if self.lost:
            raise ValueError(la.NO_MONITORS)
        return self.found

    def move(self, x, y):
        self.calls.append(("move", x, y))
        if not self.stuck:
            self.pointer = (x, y)
        return True

    def cursor(self):
        return self.pointer

    def send(self, *inputs):
        for i in inputs:
            if i.type == 0:
                self.calls.append(("mouse", i.u.mi.dwFlags, c.c_int32(i.u.mi.mouseData).value))
            else:
                self.calls.append(("key", i.u.ki.wVk, i.u.ki.wScan, i.u.ki.dwFlags))

    def sleep(self, seconds):
        self.calls.append(("sleep", seconds))

    def did(self, *kinds):
        return [call for call in self.calls if call[0] in kinds]


def click(x, y, **extra):
    return dict({"t": "click", "x": x, "y": y, "button": "left", "count": 1}, **extra)


class DpiTest(unittest.TestCase):
    def user(self, awareness=2, accepted=1, **missing):
        log = []
        api = types.SimpleNamespace(
            log=log,
            SetProcessDpiAwarenessContext=lambda context: log.append(("context", context.value)) or accepted,
            GetThreadDpiAwarenessContext=lambda: 0x1234,
            GetAwarenessFromDpiAwarenessContext=lambda context: log.append(("read", context)) or awareness)
        for name in missing:
            delattr(api, name)
        return api

    def test_asks_for_per_monitor_v2_and_trusts_only_what_windows_reads_back(self):
        user = self.user()
        self.assertTrue(la.declare_dpi(user))
        self.assertEqual(user.log, [("context", c.c_void_p(-4).value), ("read", 0x1234)])

    def test_a_process_that_was_already_declared_still_counts(self):
        self.assertTrue(la.declare_dpi(self.user(accepted=0)))

    def test_an_accepted_call_is_not_proof(self):
        for awareness in (-1, 0, 1):
            with self.subTest(awareness=awareness):
                self.assertFalse(la.declare_dpi(self.user(awareness=awareness)))

    def test_older_windows_falls_back_to_the_shcore_call(self):
        asked = []
        shell = types.SimpleNamespace(SetProcessDpiAwareness=lambda level: asked.append(level) or 0)
        self.assertTrue(la.declare_dpi(self.user(SetProcessDpiAwarenessContext=True), shell))
        self.assertEqual(asked, [2])

    def test_without_a_way_to_read_it_back_it_is_not_confirmed(self):
        self.assertFalse(la.declare_dpi(self.user(GetAwarenessFromDpiAwarenessContext=True)))
        self.assertFalse(la.declare_dpi(self.user(SetProcessDpiAwarenessContext=True, GetThreadDpiAwarenessContext=True), None))

    def test_dpi_is_declared_before_any_coordinate_is_read_or_used(self):
        desk = Desk()
        la.run({"actions": [click(10, 20)], "screen": SOLO}, desk)
        self.assertEqual([call[0] for call in desk.calls[:3]], ["aware", "monitors", "move"])

    def test_without_confirmed_dpi_the_pointer_is_not_touched(self):
        desk = Desk(aware=False)
        for action in (click(10, 20), {"t": "move", "x": 1, "y": 1}, {"t": "scroll", "dy": 1}):
            with self.subTest(action=action["t"]):
                with self.assertRaisesRegex(ValueError, "DPI"):
                    la.run({"actions": [action], "screen": SOLO}, desk)
        self.assertEqual(desk.did("move", "mouse", "monitors"), [])

    def test_typing_needs_no_coordinates_so_it_still_works(self):
        desk = Desk(aware=False)
        self.assertEqual(la.run({"actions": [{"t": "type", "text": "a"}]}, desk), 1)
        self.assertEqual(desk.did("key"), [("key", 0, ord("a"), 0x4), ("key", 0, ord("a"), 0x6)])


class ScreenTest(unittest.TestCase):
    def test_every_point_of_the_shared_contract_lands_inside_its_screen(self):
        for case in CONTRACT["pointer"]["cases"]:
            with self.subTest(case=case):
                desk = Desk(screens=(case["screen"],))
                x, y = case["px"]
                la.run({"actions": [{"t": "move", "x": x, "y": y}], "screen": case["screen"]}, desk)
                self.assertEqual(desk.did("move"), [("move", x, y)])

    def test_clicks_on_a_screen_left_of_the_main_one_with_negative_coordinates(self):
        desk = Desk(screens=(SOLO, LEFT, ABOVE))
        la.run({"actions": [click(-900, 200, button="right", count=2)], "screen": LEFT}, desk)
        self.assertEqual(desk.did("move", "mouse"), [
            ("move", -900, 200), ("mouse", 0x8, 0), ("mouse", 0x10, 0), ("mouse", 0x8, 0), ("mouse", 0x10, 0)])

    def test_a_point_on_the_neighbour_screen_is_refused(self):
        for x, y in ((0, 500), (-1001, 500), (-500, -1), (-500, 1000)):
            with self.subTest(point=(x, y)):
                desk = Desk(screens=(SOLO, LEFT, ABOVE))
                with self.assertRaisesRegex(ValueError, "fuera de la pantalla"):
                    la.run({"actions": [click(x, y)], "screen": LEFT}, desk)
                self.assertEqual(desk.did("move", "mouse"), [])

    def test_nothing_runs_when_a_later_action_of_the_batch_is_refused(self):
        desk = Desk()
        with self.assertRaises(ValueError):
            la.run({"actions": [{"t": "type", "text": "hola"}, click(5000, 5)], "screen": SOLO}, desk)
        self.assertEqual(desk.did("key", "move", "mouse"), [])

    def test_pointer_actions_need_the_captured_screen(self):
        bad = (None, {}, [0, 0, 1000, 1000], {"x": 0, "y": 0, "w": 1000}, {"x": 0, "y": 0, "w": 0, "h": 1000},
               {"x": 0.5, "y": 0, "w": 1000, "h": 1000}, {"x": "0", "y": 0, "w": 1000, "h": 1000}, {"x": True, "y": 0, "w": 1000, "h": 1000})
        for screen in bad:
            with self.subTest(screen=screen):
                desk = Desk()
                with self.assertRaisesRegex(ValueError, "Falta la pantalla"):
                    la.run({"actions": [click(1, 1)], "screen": screen}, desk)
                self.assertEqual(desk.did("move", "mouse"), [])

    def test_a_screen_windows_no_longer_has_there_is_refused(self):
        moved = {"x": 1000, "y": 0, "w": 1000, "h": 1000}
        for found in ((SOLO,), (SOLO, moved), (SOLO, {"x": -1000, "y": 0, "w": 1000, "h": 900})):
            with self.subTest(found=found):
                desk = Desk(screens=found)
                with self.assertRaisesRegex(ValueError, "ya no está"):
                    la.run({"actions": [click(-900, 200)], "screen": LEFT}, desk)
                self.assertEqual(desk.did("move", "mouse"), [])

    def test_the_screen_must_match_exactly_one_monitor(self):
        self.assertTrue(la.attached(edges(LEFT), [edges(SOLO), (-1002, 0, 2, 1000)]))
        self.assertFalse(la.attached(edges(LEFT), [edges(SOLO), (-1003, 0, 0, 1000)]))
        self.assertFalse(la.attached(edges(LEFT), [edges(LEFT), (-1001, 1, 0, 1000)]))
        self.assertFalse(la.attached(edges(LEFT), []))

    def test_unknown_monitors_refuse_the_pointer(self):
        desk = Desk(lost=True)
        with self.assertRaisesRegex(ValueError, "no informó los monitores"):
            la.run({"actions": [click(1, 1)], "screen": SOLO}, desk)
        self.assertEqual(desk.did("move", "mouse"), [])

    def test_no_click_if_windows_did_not_leave_the_pointer_there(self):
        desk = Desk(stuck=True, pointer=(700, 700))
        with self.assertRaisesRegex(ValueError, "no dejó el puntero"):
            la.run({"actions": [click(10, 20)], "screen": SOLO}, desk)
        self.assertEqual(desk.did("mouse"), [])

    def test_reads_monitor_bounds_through_injected_win32_calls(self):
        real = {7: (0, 0, 1000, 1000), 9: (-1000, 0, 0, 1000)}

        def info(handle, ref):
            area = ref._obj.area
            area.left, area.top, area.right, area.bottom = real[handle]
            return ref._obj.size == c.sizeof(ref._obj)

        def walk(keep):
            for handle in real:
                keep(handle)
            return 1
        self.assertEqual(la.read_monitors(walk, info), list(real.values()))
        for broken_walk, broken_info in ((lambda keep: 0, info), (lambda keep: 1, info), (walk, lambda handle, ref: 0)):
            with self.assertRaisesRegex(ValueError, "no informó los monitores"):
                la.read_monitors(broken_walk, broken_info)


class ScrollTest(unittest.TestCase):
    def test_one_definition_shared_with_the_javascript_side(self):
        self.assertEqual(la.MAX_SCROLL, CONTRACT["scroll"]["maxNotches"])
        self.assertEqual(la.WHEEL_DELTA, CONTRACT["scroll"]["wheelDelta"])

    def test_notches_become_wheel_delta_exactly_once(self):
        for case in CONTRACT["scroll"]["cases"]:
            with self.subTest(case=case):
                desk = Desk()
                la.run({"actions": [{"t": "scroll", "dy": case["executor"]}], "screen": SOLO}, desk)
                self.assertEqual(desk.did("mouse"), [("mouse", 0x800, case["wheel"])])

    def test_anything_outside_the_contract_is_refused(self):
        for value in CONTRACT["scroll"]["refused"]:
            with self.subTest(value=value):
                desk = Desk()
                with self.assertRaisesRegex(ValueError, "muescas"):
                    la.run({"actions": [{"t": "scroll", "dy": value}], "screen": SOLO}, desk)
                self.assertEqual(desk.did("mouse"), [])

    def test_does_not_scroll_whatever_is_under_a_pointer_on_another_screen(self):
        desk = Desk(screens=(SOLO, LEFT), pointer=(500, 500))
        with self.assertRaisesRegex(ValueError, "puntero"):
            la.run({"actions": [{"t": "scroll", "dy": -3}], "screen": LEFT}, desk)
        self.assertEqual(desk.did("mouse"), [])


class KeysAndEntryTest(unittest.TestCase):
    def test_shortcuts_press_in_order_and_release_in_reverse(self):
        desk = Desk()
        la.run({"actions": [{"t": "key", "keys": "ctrl+s"}]}, desk)
        self.assertEqual(desk.did("key"), [("key", 0x11, 0, 0), ("key", 0x53, 0, 0), ("key", 0x53, 0, 0x2), ("key", 0x11, 0, 0x2)])

    def test_an_unknown_key_or_action_is_refused_before_anything_is_sent(self):
        for action in ({"t": "key", "keys": "ctrl+nada"}, {"t": "key", "keys": ""}, {"t": "launch", "text": "x"}, "click"):
            with self.subTest(action=action):
                desk = Desk()
                with self.assertRaises(ValueError):
                    la.run({"actions": [{"t": "type", "text": "a"}, action], "screen": SOLO}, desk)
                self.assertEqual(desk.did("key", "mouse", "move"), [])

    def test_waits_are_capped_and_never_touch_the_input(self):
        desk = Desk()
        la.run({"actions": [{"t": "wait", "ms": 250}, {"t": "wait", "ms": 999999}]}, desk)
        self.assertEqual(desk.calls, [("aware",), ("sleep", 0.25), ("sleep", 10.0)])

    def entry(self, raw, desk=None, platform="win32", encoding="cp1252"):
        stdin = io.TextIOWrapper(io.BytesIO(raw), encoding=encoding)
        out = io.StringIO()
        with patch.object(la.sys, "platform", platform), patch.object(la.sys, "stdin", stdin), \
                patch.object(la.sys, "stdout", out), patch.object(la, "Desk", lambda: desk):
            la.main()
        return out.getvalue()

    def test_text_arrives_as_utf8_whatever_the_console_code_page_is(self):
        desk = Desk()
        raw = json.dumps({"actions": [{"t": "type", "text": "año"}]}, ensure_ascii=False).encode("utf-8")
        self.assertEqual(json.loads(self.entry(raw, desk)), {"ok": True, "count": 1})
        self.assertEqual([call[2] for call in desk.did("key")[::2]], [ord("a"), ord("ñ"), ord("o")])

    def test_errors_come_back_as_plain_ascii_json(self):
        raw = json.dumps({"actions": [click(5000, 5)], "screen": SOLO}).encode("utf-8")
        printed = self.entry(raw, Desk())
        self.assertTrue(printed.isascii())
        answer = json.loads(printed)
        self.assertFalse(answer["ok"])
        self.assertIn("fuera de la pantalla", answer["error"])

    def test_bad_json_and_other_systems_answer_without_touching_anything(self):
        self.assertEqual(json.loads(self.entry(b"{no", Desk())), {"ok": False, "error": "JSON inv\u00e1lido"})
        self.assertEqual(json.loads(self.entry(b"[]", Desk())), {"ok": False, "error": "JSON inv\u00e1lido"})
        answer = json.loads(self.entry(b'{"actions": []}', None, platform="linux"))
        self.assertFalse(answer["ok"])
        self.assertIn("solo funciona en Windows", answer["error"])


if __name__ == "__main__":
    unittest.main()
