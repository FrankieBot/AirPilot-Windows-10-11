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
FRONT = (700, 70)  # (window, process) of a made-up window that is the active one when Live looks at the screen
SEEN = "700:70"    # that same window, the way the executor names it
OWN = 4242         # a made-up process id standing in for AirPilot itself


def edges(screen):
    return (screen["x"], screen["y"], screen["x"] + screen["w"], screen["y"] + screen["h"])


class Desk:
    """Stands in for desktop.live_actions.Desk and records what the executor would have done."""

    def __init__(self, screens=(SOLO,), aware=True, pointer=(5, 5), stuck=False, lost=False, front=FRONT, on=FRONT):
        self.calls = []
        self.on = on        # the window under a point: one (window, process) for every point, {(x, y): ...}, or None
        self.apps = {}      # (program, title) of the windows that are not an ordinary one: {(window, process): (...)}
        self.asked = []     # the windows whose program and title were read
        self.found = [edges(s) for s in screens]
        self.is_aware, self.pointer, self.stuck, self.lost = aware, pointer, stuck, lost
        self.front = front  # the active window; a list gives one answer per look and then repeats the last
        self.then = {}      # input that makes another window active: {("key", vk) or ("mouse", flag): (window, process)}
        self.marks = []     # the extra value each injected event carried

    def foreground(self):
        self.calls.append(("foreground",))
        if isinstance(self.front, list):
            return self.front.pop(0) if len(self.front) > 1 else self.front[0]
        return self.front

    def under(self, x, y):
        self.calls.append(("under", x, y))
        return self.on.get((x, y), FRONT) if isinstance(self.on, dict) else self.on

    def describe(self, found):
        self.asked.append(found)
        return self.apps.get(found, ("notepad.exe", "Notas: Bloc de notas"))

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
                call = ("mouse", i.u.mi.dwFlags, c.c_int32(i.u.mi.mouseData).value)
                self.marks.append(i.u.mi.dwExtraInfo)
            else:
                call = ("key", i.u.ki.wVk, i.u.ki.wScan, i.u.ki.dwFlags)
                self.marks.append(i.u.ki.dwExtraInfo)
            self.calls.append(call)
            self.front = self.then.get(call[:2], self.front)

    def sleep(self, seconds):
        self.calls.append(("sleep", seconds))

    def did(self, *kinds):
        return [call for call in self.calls if call[0] in kinds]


def click(x, y, **extra):
    return dict({"t": "click", "x": x, "y": y, "button": "left", "count": 1}, **extra)


def token(found):
    return "%d:%d" % found


def run(data, desk):
    """la.run the way Live calls it: naming the window that was active when it looked at the screen."""
    return la.run(dict({"expect": SEEN}, **data), desk)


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
        run({"actions": [click(10, 20)], "screen": SOLO}, desk)
        self.assertEqual([call[0] for call in desk.did("aware", "monitors", "move")], ["aware", "monitors", "move"])

    def test_without_confirmed_dpi_the_pointer_is_not_touched(self):
        desk = Desk(aware=False)
        for action in (click(10, 20), {"t": "move", "x": 1, "y": 1}, {"t": "scroll", "dy": 1}):
            with self.subTest(action=action["t"]):
                with self.assertRaisesRegex(ValueError, "DPI"):
                    run({"actions": [action], "screen": SOLO}, desk)
        self.assertEqual(desk.did("move", "mouse", "monitors"), [])

    def test_typing_needs_no_coordinates_so_it_still_works(self):
        desk = Desk(aware=False)
        self.assertEqual(run({"actions": [{"t": "type", "text": "a"}]}, desk)["count"], 1)
        self.assertEqual(desk.did("key"), [("key", 0, ord("a"), 0x4), ("key", 0, ord("a"), 0x6)])


class ScreenTest(unittest.TestCase):
    def test_every_point_of_the_shared_contract_lands_inside_its_screen(self):
        for case in CONTRACT["pointer"]["cases"]:
            with self.subTest(case=case):
                desk = Desk(screens=(case["screen"],))
                x, y = case["px"]
                run({"actions": [{"t": "move", "x": x, "y": y}], "screen": case["screen"]}, desk)
                self.assertEqual(desk.did("move"), [("move", x, y)])

    def test_clicks_on_a_screen_left_of_the_main_one_with_negative_coordinates(self):
        desk = Desk(screens=(SOLO, LEFT, ABOVE))
        run({"actions": [click(-900, 200, button="right", count=2)], "screen": LEFT}, desk)
        self.assertEqual(desk.did("move", "mouse"), [
            ("move", -900, 200), ("mouse", 0x8, 0), ("mouse", 0x10, 0), ("mouse", 0x8, 0), ("mouse", 0x10, 0)])

    def test_a_point_on_the_neighbour_screen_is_refused(self):
        for x, y in ((0, 500), (-1001, 500), (-500, -1), (-500, 1000)):
            with self.subTest(point=(x, y)):
                desk = Desk(screens=(SOLO, LEFT, ABOVE))
                with self.assertRaisesRegex(ValueError, "fuera de la pantalla"):
                    run({"actions": [click(x, y)], "screen": LEFT}, desk)
                self.assertEqual(desk.did("move", "mouse"), [])

    def test_nothing_runs_when_a_later_action_of_the_batch_is_refused(self):
        desk = Desk()
        with self.assertRaises(ValueError):
            run({"actions": [{"t": "type", "text": "hola"}, click(5000, 5)], "screen": SOLO}, desk)
        self.assertEqual(desk.did("key", "move", "mouse"), [])

    def test_pointer_actions_need_the_captured_screen(self):
        bad = (None, {}, [0, 0, 1000, 1000], {"x": 0, "y": 0, "w": 1000}, {"x": 0, "y": 0, "w": 0, "h": 1000},
               {"x": 0.5, "y": 0, "w": 1000, "h": 1000}, {"x": "0", "y": 0, "w": 1000, "h": 1000}, {"x": True, "y": 0, "w": 1000, "h": 1000})
        for screen in bad:
            with self.subTest(screen=screen):
                desk = Desk()
                with self.assertRaisesRegex(ValueError, "Falta la pantalla"):
                    run({"actions": [click(1, 1)], "screen": screen}, desk)
                self.assertEqual(desk.did("move", "mouse"), [])

    def test_a_screen_windows_no_longer_has_there_is_refused(self):
        moved = {"x": 1000, "y": 0, "w": 1000, "h": 1000}
        for found in ((SOLO,), (SOLO, moved), (SOLO, {"x": -1000, "y": 0, "w": 1000, "h": 900})):
            with self.subTest(found=found):
                desk = Desk(screens=found)
                with self.assertRaisesRegex(ValueError, "ya no está"):
                    run({"actions": [click(-900, 200)], "screen": LEFT}, desk)
                self.assertEqual(desk.did("move", "mouse"), [])

    def test_the_screen_must_match_exactly_one_monitor(self):
        self.assertTrue(la.attached(edges(LEFT), [edges(SOLO), (-1002, 0, 2, 1000)]))
        self.assertFalse(la.attached(edges(LEFT), [edges(SOLO), (-1003, 0, 0, 1000)]))
        self.assertFalse(la.attached(edges(LEFT), [edges(LEFT), (-1001, 1, 0, 1000)]))
        self.assertFalse(la.attached(edges(LEFT), []))

    def test_unknown_monitors_refuse_the_pointer(self):
        desk = Desk(lost=True)
        with self.assertRaisesRegex(ValueError, "no informó los monitores"):
            run({"actions": [click(1, 1)], "screen": SOLO}, desk)
        self.assertEqual(desk.did("move", "mouse"), [])

    def test_no_click_if_windows_did_not_leave_the_pointer_there(self):
        desk = Desk(stuck=True, pointer=(700, 700))
        with self.assertRaisesRegex(ValueError, "no dejó el puntero"):
            run({"actions": [click(10, 20)], "screen": SOLO}, desk)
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
                run({"actions": [{"t": "scroll", "dy": case["executor"]}], "screen": SOLO}, desk)
                self.assertEqual(desk.did("mouse"), [("mouse", 0x800, case["wheel"])])

    def test_anything_outside_the_contract_is_refused(self):
        for value in CONTRACT["scroll"]["refused"]:
            with self.subTest(value=value):
                desk = Desk()
                with self.assertRaisesRegex(ValueError, "muescas"):
                    run({"actions": [{"t": "scroll", "dy": value}], "screen": SOLO}, desk)
                self.assertEqual(desk.did("mouse"), [])

    def test_does_not_scroll_whatever_is_under_a_pointer_on_another_screen(self):
        desk = Desk(screens=(SOLO, LEFT), pointer=(500, 500))
        with self.assertRaisesRegex(ValueError, "puntero"):
            run({"actions": [{"t": "scroll", "dy": -3}], "screen": LEFT}, desk)
        self.assertEqual(desk.did("mouse"), [])


class FocusTest(unittest.TestCase):
    """The window that was active when Live looked at the screen must still be the active one when each action runs."""

    POINTER = (click(10, 20), {"t": "move", "x": 1, "y": 1}, {"t": "scroll", "dy": 1})
    KEYBOARD = ({"t": "type", "text": "a"}, {"t": "key", "keys": "ctrl+s"}, {"t": "key", "keys": "win+r"})
    INPUT = ("key", "mouse", "move")

    def refused(self, data, desk):
        with self.assertRaises(la.Refused) as stop:
            la.run(data, desk)
        return stop.exception.code, stop.exception.done

    def test_a_look_names_the_active_window_and_touches_nothing(self):
        desk = Desk()
        self.assertEqual(la.run({"probe": True}, desk), {"focus": SEEN})
        self.assertEqual(desk.calls, [("foreground",)])
        self.assertEqual(la.run({"probe": True}, Desk(front=None)), {"focus": None})

    def test_input_that_does_not_name_the_window_seen_at_capture_is_refused(self):
        for expect in ("missing", None, "", "   ", 700, True, [SEEN]):
            for action in self.POINTER + self.KEYBOARD:
                with self.subTest(expect=expect, action=action):
                    desk = Desk()
                    data = {"actions": [action], "screen": SOLO}
                    if expect != "missing":
                        data["expect"] = expect
                    with self.assertRaisesRegex(ValueError, "ventana que estaba activa"):
                        la.run(data, desk)
                    self.assertEqual(desk.did(*self.INPUT), [])

    def test_waiting_names_no_window_and_does_not_look(self):
        desk = Desk()
        self.assertEqual(la.run({"actions": [{"t": "wait", "ms": 5}]}, desk), {"count": 1, "focus": None})
        self.assertEqual(desk.did("foreground"), [])

    def test_another_active_window_stops_every_kind_of_input(self):
        for front in ((701, 70), (700, 71)):  # another window, or the same handle now owned by another process
            for action in self.POINTER + self.KEYBOARD:
                with self.subTest(front=front, action=action):
                    desk = Desk(front=front)
                    self.assertEqual(self.refused({"actions": [action], "screen": SOLO, "expect": SEEN}, desk), ("focus", 0))
                    self.assertEqual(desk.did(*self.INPUT), [])

    def test_an_active_window_windows_will_not_name_is_refused_after_looking_again(self):
        desk = Desk(front=None)
        self.assertEqual(self.refused({"actions": [{"t": "type", "text": "a"}], "expect": SEEN}, desk), ("focus", 0))
        self.assertEqual(desk.did(*self.INPUT), [])
        self.assertEqual(len(desk.did("foreground")), la.LOOKS)

    def test_a_window_named_on_the_second_look_is_enough(self):
        desk = Desk(front=[None, FRONT])
        self.assertEqual(run({"actions": [{"t": "type", "text": "a"}]}, desk)["count"], 1)
        self.assertEqual(len(desk.did("key")), 2)

    def test_the_keyboard_never_goes_to_airpilot_itself(self):
        keys = ({"t": "type", "text": "a"}, {"t": "key", "keys": "ctrl+s"}, {"t": "key", "keys": "enter"}, {"t": "key", "keys": "alt+f4"})
        for expect in ("900:%d" % OWN, SEEN):  # AirPilot was already the active window, or the person just clicked on it
            for action in keys:
                with self.subTest(expect=expect, action=action):
                    desk = Desk(front=(900, OWN))
                    self.assertEqual(self.refused({"actions": [action], "expect": expect, "own": OWN}, desk), ("self", 0))
                    self.assertEqual(desk.did(*self.INPUT), [])

    def test_windows_key_shortcuts_belong_to_the_system_so_they_pass_while_airpilot_is_active(self):
        for expect in ("900:%d" % OWN, SEEN):
            for keys in ("win+r", "win", "meta+e", "shift+win+s"):
                with self.subTest(expect=expect, keys=keys):
                    desk = Desk(front=(900, OWN))
                    done = la.run({"actions": [{"t": "key", "keys": keys}], "expect": expect, "own": OWN}, desk)
                    self.assertEqual(done["count"], 1)
                    self.assertIn(("key", 0x5B, 0, 0), desk.did("key"))

    def test_the_pointer_still_works_while_airpilot_is_the_active_window(self):
        for expect in ("900:%d" % OWN, SEEN):
            for action in self.POINTER:
                with self.subTest(expect=expect, action=action):
                    desk = Desk(front=(900, OWN))
                    done = la.run({"actions": [action], "screen": SOLO, "expect": expect, "own": OWN}, desk)
                    self.assertEqual(done["count"], 1)

    def test_not_told_its_own_process_the_rule_is_only_the_same_window(self):
        for extra in ({}, {"own": "4242"}, {"own": True}):
            with self.subTest(extra=extra):
                desk = Desk(front=(900, OWN))
                data = dict({"actions": [{"t": "type", "text": "a"}], "expect": "900:%d" % OWN}, **extra)
                self.assertEqual(la.run(data, desk)["count"], 1)

    def test_several_lines_stop_at_the_line_where_another_window_became_active(self):
        desk = Desk()
        desk.then[("key", 0x0D)] = (555, 9)  # Enter closes a dialog and the window behind it becomes the active one
        lines = [{"t": "type", "text": "a"}, {"t": "key", "keys": "enter"}, {"t": "type", "text": "b"}]
        self.assertEqual(self.refused({"actions": lines, "expect": SEEN}, desk), ("focus", 2))
        self.assertEqual(desk.did("key"), [("key", 0, ord("a"), 0x4), ("key", 0, ord("a"), 0x6),
                                           ("key", 0x0D, 0, 0), ("key", 0x0D, 0, 0x2)])

    def test_a_text_cut_short_reports_the_actions_of_its_batch_that_were_done(self):
        # The same batches and counts the Node suite reads: Live takes the count as actions of the batch it sent.
        for case in CONTRACT["partial"]["cases"]:
            with self.subTest(text=case["text"], count=case["count"]):
                desk = Desk(front=[FRONT] * case["count"] + [(555, 9)])  # another window is active from then on
                self.assertEqual(self.refused({"actions": case["batch"], "expect": SEEN}, desk), ("focus", case["count"]))
                pressed = [call for call in desk.did("key") if not call[3] & 0x2]  # key presses, not releases
                arrived = "".join("\n" if vk == 0x0D else chr(scan) for _, vk, scan, _ in pressed)
                self.assertEqual(arrived, case["arrived"])

    def test_it_gives_windows_a_moment_and_looks_again_before_each_further_action(self):
        desk = Desk()
        run({"actions": [{"t": "type", "text": "a"}, {"t": "type", "text": "b"}]}, desk)
        self.assertEqual([call for call in desk.calls if call[0] != "key"], [
            ("aware",), ("foreground",), ("sleep", la.SETTLE), ("foreground",), ("sleep", la.SETTLE), ("foreground",)])

    def test_the_answer_names_the_window_that_is_active_afterwards(self):
        for after, named in ((FRONT, SEEN), ((555, 9), "555:9"), (None, None)):
            with self.subTest(after=after):
                desk = Desk()
                desk.then[("mouse", 0x4)] = after  # what releasing the button leaves as the active window
                self.assertEqual(run({"actions": [click(10, 20)], "screen": SOLO}, desk), {"count": 1, "focus": named})

    def test_reads_the_active_window_through_injected_win32_calls(self):
        def owner(handle, ref):
            ref._obj.value = 123 if handle == 7 else 0
            return 55 if handle == 7 else 0  # the thread id; 0 when the window is already gone

        self.assertEqual(la.read_foreground(lambda: 7, owner), (7, 123))
        for front in (lambda: None, lambda: 0, lambda: 8):
            self.assertIsNone(la.read_foreground(front, owner))
        self.assertIsNone(la.read_foreground(lambda: 7, lambda handle, ref: 55))  # answered, but wrote no process
        for front in (lambda: None, lambda: 0):  # with no window there is nothing to ask the owner of
            self.assertIsNone(la.read_foreground(front, lambda handle, ref: self.fail("asked about no window")))


class PointTest(unittest.TestCase):
    """A click or a turn of the wheel goes to whatever window lies under the point, active or not: never to AirPilot itself."""

    PANEL = (901, OWN)  # a window of AirPilot: its Live panel or the card that asks for permission
    INPUT = ("mouse", "move")

    def refused(self, data, desk):
        with self.assertRaises(la.Refused) as stop:
            la.run(dict({"expect": SEEN, "own": OWN, "screen": SOLO}, **data), desk)
        return stop.exception.code, stop.exception.done

    def test_a_click_never_lands_on_a_window_of_airpilot(self):
        for front in (FRONT, (900, OWN)):  # whichever window is the active one
            for action in (click(10, 20), click(10, 20, button="right"), click(10, 20, count=2)):
                with self.subTest(front=front, action=action):
                    desk = Desk(front=front, on=self.PANEL)
                    self.assertEqual(self.refused({"actions": [action], "expect": token(front)}, desk), ("own", 0))
                    self.assertEqual(desk.did(*self.INPUT), [])  # the pointer is not even taken there

    def test_it_asks_about_the_exact_point_and_before_moving_the_pointer(self):
        desk = Desk(screens=(SOLO, LEFT), on={(-900, 200): self.PANEL})
        self.assertEqual(self.refused({"actions": [click(-900, 200)], "screen": LEFT}, desk), ("own", 0))
        self.assertEqual(desk.did("under", *self.INPUT), [("under", -900, 200)])
        desk = Desk(screens=(SOLO, LEFT), on={(-900, 200): self.PANEL})
        la.run({"actions": [click(-901, 200)], "screen": LEFT, "expect": SEEN, "own": OWN}, desk)
        self.assertEqual([call[0] for call in desk.did("under", "move")], ["under", "move"])

    def test_the_wheel_never_turns_over_a_window_of_airpilot(self):
        desk = Desk(pointer=(40, 50), on={(40, 50): self.PANEL})
        self.assertEqual(self.refused({"actions": [{"t": "scroll", "dy": -3}]}, desk), ("own", 0))
        self.assertEqual(desk.did("under", "mouse"), [("under", 40, 50)])

    def test_a_click_on_the_window_of_another_program_goes_through(self):
        for on in (FRONT, (555, 9)):  # the active window, or another one: clicking it is how Live changes window
            with self.subTest(on=on):
                desk = Desk(on=on)
                done = la.run({"actions": [click(10, 20), {"t": "scroll", "dy": 1}], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
                self.assertEqual(done["count"], 2)
                self.assertEqual(len(desk.did("mouse")), 3)

    def test_a_point_with_no_window_windows_can_name_is_not_clicked(self):
        for action in (click(10, 20), {"t": "scroll", "dy": 1}):
            with self.subTest(action=action["t"]):
                desk = Desk(on=None)
                with self.assertRaisesRegex(ValueError, "bajo el punto") as stop:
                    la.run({"actions": [action], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
                self.assertNotIsInstance(stop.exception, la.Refused)  # nothing to look at again: the instruction ends
                self.assertEqual(desk.did(*self.INPUT), [])

    def test_only_a_click_and_the_wheel_ask_what_is_under_the_point(self):
        desk = Desk(on=self.PANEL)
        others = [{"t": "move", "x": 10, "y": 20}, {"t": "type", "text": "a"}, {"t": "key", "keys": "ctrl+s"}, {"t": "wait", "ms": 5}]
        la.run({"actions": others, "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
        self.assertEqual(desk.did("under"), [])

    def test_not_told_its_own_process_it_cannot_tell_which_windows_are_airpilot(self):
        for extra in ({}, {"own": "4242"}, {"own": True}):
            with self.subTest(extra=extra):
                desk = Desk(pointer=(40, 50), on=self.PANEL)
                data = dict({"actions": [click(10, 20), {"t": "scroll", "dy": 1}], "screen": SOLO, "expect": SEEN}, **extra)
                self.assertEqual(la.run(data, desk)["count"], 2)
                self.assertEqual(desk.did("under"), [("under", 10, 20)])  # the click still needs to know where it lands

    def test_the_refusal_counts_what_was_already_done(self):
        desk = Desk(on=self.PANEL)
        self.assertEqual(self.refused({"actions": [{"t": "type", "text": "a"}, click(10, 20)]}, desk), ("own", 1))

    def test_the_active_window_is_checked_first(self):
        desk = Desk(front=(701, 70), on=self.PANEL)
        self.assertEqual(self.refused({"actions": [click(10, 20)]}, desk), ("focus", 0))
        self.assertEqual(desk.did("under"), [])

    def test_reads_the_window_under_a_point_through_injected_win32_calls(self):
        asked = []

        def at(point):
            asked.append((point.x, point.y))
            return {(10, 20): 31, (30, 40): 32, (50, 60): 33}.get((point.x, point.y))

        def root(handle, which):
            self.assertTrue(handle, "asked for the top window of no window")
            self.assertEqual(which, la.GA_ROOT)
            return {31: 7, 32: 8}.get(handle, 0)  # 31 is a button inside window 7; nothing answers for 33

        def owner(handle, ref):
            ref._obj.value = 123 if handle == 7 else 0
            return 55 if handle == 7 else 0

        self.assertEqual(la.read_under(at, root, owner, 10, 20), (7, 123))
        self.assertEqual(asked, [(10, 20)])
        for x, y in ((30, 40), (50, 60), (70, 80)):  # a window already gone, no top window, no window at all
            self.assertIsNone(la.read_under(at, root, owner, x, y))
        self.assertIsNone(la.read_under(at, root, lambda handle, ref: 55, 10, 20))  # answered, but wrote no process

    def test_the_refusal_comes_back_through_the_entry_with_its_own_code(self):
        raw = json.dumps({"actions": [click(10, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}).encode("utf-8")
        stdin = io.TextIOWrapper(io.BytesIO(raw), encoding="cp1252")
        out = io.StringIO()
        with patch.object(la.sys, "platform", "win32"), patch.object(la.sys, "stdin", stdin), \
                patch.object(la.sys, "stdout", out), patch.object(la, "Desk", lambda: Desk(on=self.PANEL)):
            la.main()
        self.assertTrue(out.getvalue().isascii())
        answer = json.loads(out.getvalue())
        self.assertEqual((answer["ok"], answer["code"], answer["count"]), (False, "own", 0))
        self.assertIn("AirPilot", answer["error"])


class DryClickTest(unittest.TestCase):
    """A dry click is how Live asks "could I click here?" before pressing a button by name. It must not touch anything."""

    def dry(self, x, y):
        return click(x, y, dry=True)

    def test_a_dry_click_passes_every_check_and_moves_nothing(self):
        desk = Desk()
        done = la.run({"actions": [self.dry(10, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
        self.assertEqual(done, {"count": 1, "focus": SEEN})
        kinds = [call[0] for call in desk.calls]
        self.assertNotIn("move", kinds)
        self.assertNotIn("mouse", kinds)
        self.assertNotIn("key", kinds)
        self.assertEqual(desk.pointer, (5, 5))
        self.assertIn(("under", 10, 20), desk.calls)

    def test_a_dry_click_is_refused_exactly_where_a_real_one_would_be(self):
        cases = [
            (Desk(front=(701, 71)), "focus"),
            (Desk(on=(900, OWN)), "own"),
        ]
        for desk, code in cases:
            with self.subTest(code=code):
                with self.assertRaises(la.Refused) as stop:
                    la.run({"actions": [self.dry(10, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
                self.assertEqual(stop.exception.code, code)
        desk = Desk()
        desk.apps[FRONT] = ("cmd.exe", "Símbolo del sistema")
        with self.assertRaises(la.Refused) as stop:
            la.run({"actions": [self.dry(10, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
        self.assertEqual((stop.exception.code, stop.exception.place), ("review", "terminal"))
        with self.assertRaises(ValueError):
            la.run({"actions": [self.dry(1500, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}, Desk())
        with self.assertRaises(ValueError):
            la.run({"actions": [self.dry(10, 20)], "screen": SOLO, "own": OWN}, Desk())

    def test_only_the_exact_word_makes_a_click_dry(self):
        for said in (1, "true", "yes", None, 0):
            with self.subTest(said=said):
                desk = Desk()
                la.run({"actions": [click(10, 20, dry=said)], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
                self.assertIn(("move", 10, 20), desk.calls)
        desk = Desk()
        la.run({"actions": [click(10, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)
        self.assertIn(("move", 10, 20), desk.calls)


class PlaceTest(unittest.TestCase):
    """Where the input would land decides whether the person must see it first: a console, a bank page, a password manager."""

    SHELL = (555, 9)   # a console that is not the active window
    INPUT = ("key", "mouse", "move")
    KEYS = ({"t": "type", "text": "dir"}, {"t": "key", "keys": "ctrl+v"}, {"t": "key", "keys": "enter"})

    def refused(self, data, desk):
        with self.assertRaises(la.Refused) as stop:
            la.run(dict({"expect": SEEN, "own": OWN, "screen": SOLO}, **data), desk)
        return stop.exception.code, stop.exception.place, stop.exception.done

    def test_the_keyboard_waits_for_the_person_when_the_active_window_is_delicate(self):
        for app, title, kind in (("cmd.exe", "", "terminal"), ("chrome.exe", "Mi Banco Online", "money"), (None, "", "unknown")):
            for action in self.KEYS:
                with self.subTest(app=app, action=action):
                    desk = Desk()
                    desk.apps[FRONT] = (app, title)
                    self.assertEqual(self.refused({"actions": [action]}, desk), ("review", kind, 0))
                    self.assertEqual(desk.did(*self.INPUT), [])
                    self.assertEqual(desk.asked, [FRONT])

    def test_a_click_waits_when_the_window_under_the_point_is_delicate_even_if_it_is_not_the_active_one(self):
        desk = Desk(on=self.SHELL)
        desk.apps[self.SHELL] = ("powershell.exe", "")
        self.assertEqual(self.refused({"actions": [click(10, 20)]}, desk), ("review", "terminal", 0))
        self.assertEqual(desk.did(*self.INPUT), [])
        self.assertEqual(desk.asked, [self.SHELL])

    def test_a_click_on_an_ordinary_window_passes_while_a_delicate_one_is_active(self):
        desk = Desk(on=self.SHELL)
        desk.apps[FRONT] = ("cmd.exe", "")
        self.assertEqual(la.run({"actions": [click(10, 20)], "screen": SOLO, "expect": SEEN, "own": OWN}, desk)["count"], 1)

    def test_what_the_person_already_reviewed_is_not_asked_about_again(self):
        for action in self.KEYS + (click(10, 20),):
            with self.subTest(action=action):
                desk = Desk()
                desk.apps[FRONT] = ("cmd.exe", "")
                done = la.run({"actions": [action], "screen": SOLO, "expect": SEEN, "own": OWN, "reviewed": True}, desk)
                self.assertEqual(done["count"], 1)
                self.assertEqual(desk.asked, [])  # neither the program nor the title is read when it is not needed

    def test_only_the_exact_word_of_the_person_counts_as_reviewed(self):
        for said in ("true", 1, "yes", [True], None):
            with self.subTest(said=said):
                desk = Desk()
                desk.apps[FRONT] = ("cmd.exe", "")
                self.assertEqual(self.refused({"actions": [{"t": "type", "text": "dir"}], "reviewed": said}, desk)[0], "review")

    def test_a_review_does_not_lift_the_other_refusals(self):
        desk = Desk(front=(701, 70))
        self.assertEqual(self.refused({"actions": [{"t": "type", "text": "a"}], "reviewed": True}, desk)[0], "focus")
        desk = Desk(on=(901, OWN))
        self.assertEqual(self.refused({"actions": [click(10, 20)], "reviewed": True}, desk)[0], "own")
        desk = Desk(front=(900, OWN))
        self.assertEqual(self.refused({"actions": [{"t": "type", "text": "a"}], "reviewed": True, "expect": "900:%d" % OWN}, desk)[0], "self")

    def test_moving_scrolling_and_waiting_never_wait_for_the_person(self):
        desk = Desk(on=self.SHELL)
        desk.apps[FRONT] = desk.apps[self.SHELL] = ("cmd.exe", "")
        calm = [{"t": "move", "x": 10, "y": 20}, {"t": "scroll", "dy": 2}, {"t": "wait", "ms": 5}]
        self.assertEqual(la.run({"actions": calm, "screen": SOLO, "expect": SEEN, "own": OWN}, desk)["count"], 3)
        self.assertEqual(desk.asked, [])

    def test_windows_key_shortcuts_go_to_the_system_not_to_the_active_window(self):
        desk = Desk()
        desk.apps[FRONT] = ("cmd.exe", "")
        self.assertEqual(la.run({"actions": [{"t": "key", "keys": "win+r"}], "expect": SEEN, "own": OWN}, desk)["count"], 1)

    def test_in_ordinary_windows_nothing_changes(self):
        desk = Desk()
        actions = [click(10, 20), {"t": "type", "text": "hola"}, {"t": "key", "keys": "ctrl+s"}]
        self.assertEqual(la.run({"actions": actions, "screen": SOLO, "expect": SEEN, "own": OWN}, desk)["count"], 3)
        self.assertEqual(desk.asked, [FRONT, FRONT, FRONT])

    def test_it_counts_what_was_done_before_reaching_the_delicate_window(self):
        desk = Desk(on=self.SHELL)
        desk.apps[self.SHELL] = ("cmd.exe", "")
        self.assertEqual(self.refused({"actions": [{"t": "type", "text": "a"}, click(10, 20)]}, desk), ("review", "terminal", 1))

    def test_the_answer_names_the_kind_of_window_and_nothing_else_about_it(self):
        desk = Desk()
        desk.apps[FRONT] = ("chrome.exe", "Mi Banco Online - Cuenta 1234")
        raw = json.dumps({"actions": [{"t": "type", "text": "a"}], "expect": SEEN, "own": OWN}).encode("utf-8")
        stdin = io.TextIOWrapper(io.BytesIO(raw), encoding="cp1252")
        out = io.StringIO()
        with patch.object(la.sys, "platform", "win32"), patch.object(la.sys, "stdin", stdin), \
                patch.object(la.sys, "stdout", out), patch.object(la, "Desk", lambda: desk):
            la.main()
        answer = json.loads(out.getvalue())
        self.assertEqual((answer["ok"], answer["code"], answer["count"], answer["place"]), (False, "review", 0, "money"))
        for private in ("chrome", "Banco", "1234"):
            self.assertNotIn(private, out.getvalue())

    def test_other_refusals_carry_no_place(self):
        raw = json.dumps({"actions": [{"t": "type", "text": "a"}], "expect": SEEN, "own": OWN}).encode("utf-8")
        stdin = io.TextIOWrapper(io.BytesIO(raw), encoding="cp1252")
        out = io.StringIO()
        with patch.object(la.sys, "platform", "win32"), patch.object(la.sys, "stdin", stdin), \
                patch.object(la.sys, "stdout", out), patch.object(la, "Desk", lambda: Desk(front=(701, 70))):
            la.main()
        self.assertNotIn("place", json.loads(out.getvalue()))

    def test_reads_the_program_of_a_process_through_injected_win32_calls(self):
        log = []

        def open_(access, inherit, pid):
            log.append(("open", access, bool(inherit), pid))
            return {70: 501, 71: 502}.get(pid)

        def name(handle, flags, text, size):
            self.assertGreater(size._obj.value, 200)
            text.value = {501: "C:\\Windows\\System32\\CMD.EXE"}.get(handle, "")
            return handle == 501

        def close(handle):
            log.append(("close", handle))
            return 1

        self.assertEqual(la.read_app(open_, name, close, 70), "cmd.exe")
        self.assertEqual(log, [("open", la.QUERY_LIMITED, False, 70), ("close", 501)])
        self.assertIsNone(la.read_app(open_, name, close, 71))   # opened, but Windows gave no name
        self.assertEqual(log[-1], ("close", 502))                # and the handle is still given back
        self.assertIsNone(la.read_app(open_, name, close, 99))   # a process that cannot be opened
        self.assertEqual(log[-1], ("open", la.QUERY_LIMITED, False, 99))

    def test_reads_the_title_of_the_window_that_owns_a_menu_or_a_dialog(self):
        def root(handle, which):
            self.assertEqual(which, la.GA_ROOTOWNER)
            return {31: 7}.get(handle, 0)  # 31 is a drop-down of window 7; 8 has no owner to speak of

        def text(handle, buffer, size):
            buffer.value = {7: "Mi Banco Online", 8: "Notas"}.get(handle, "")
            return len(buffer.value)

        self.assertEqual(la.read_title(root, text, 31), "Mi Banco Online")
        self.assertEqual(la.read_title(root, text, 8), "Notas")
        self.assertEqual(la.read_title(root, text, 9), "")


class MarkTest(unittest.TestCase):
    """Every event AirPilot injects carries its own mark, so a listener can tell it from the person's keyboard and mouse."""

    def test_every_mouse_and_keyboard_event_carries_the_mark_of_airpilot(self):
        desk = Desk()
        actions = [click(10, 20), {"t": "scroll", "dy": 2}, {"t": "type", "text": "hé"}, {"t": "key", "keys": "ctrl+s"}]
        run({"actions": actions, "screen": SOLO}, desk)
        self.assertEqual(len(desk.marks), len(desk.did("mouse", "key")))
        self.assertGreaterEqual(len(desk.marks), 11)  # press and release, the wheel, two letters and a two-key shortcut
        self.assertEqual(set(desk.marks), {la.MARK})

    def test_the_mark_is_a_fixed_value_that_fits_the_field_on_32_and_64_bit_windows(self):
        self.assertEqual(la.MARK, 0x41495250)  # "AIRP"
        self.assertEqual(c.c_uint32(la.MARK).value, la.MARK)


class KeysAndEntryTest(unittest.TestCase):
    def test_shortcuts_press_in_order_and_release_in_reverse(self):
        desk = Desk()
        run({"actions": [{"t": "key", "keys": "ctrl+s"}]}, desk)
        self.assertEqual(desk.did("key"), [("key", 0x11, 0, 0), ("key", 0x53, 0, 0), ("key", 0x53, 0, 0x2), ("key", 0x11, 0, 0x2)])

    def test_an_unknown_key_or_action_is_refused_before_anything_is_sent(self):
        for action in ({"t": "key", "keys": "ctrl+nada"}, {"t": "key", "keys": ""}, {"t": "launch", "text": "x"}, "click"):
            with self.subTest(action=action):
                desk = Desk()
                with self.assertRaises(ValueError):
                    run({"actions": [{"t": "type", "text": "a"}, action], "screen": SOLO}, desk)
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
        raw = json.dumps({"actions": [{"t": "type", "text": "año"}], "expect": SEEN}, ensure_ascii=False).encode("utf-8")
        self.assertEqual(json.loads(self.entry(raw, desk)), {"ok": True, "count": 1, "focus": SEEN})
        self.assertEqual([call[2] for call in desk.did("key")[::2]], [ord("a"), ord("ñ"), ord("o")])

    def test_errors_come_back_as_plain_ascii_json(self):
        raw = json.dumps({"actions": [click(5000, 5)], "screen": SOLO, "expect": SEEN}).encode("utf-8")
        printed = self.entry(raw, Desk())
        self.assertTrue(printed.isascii())
        answer = json.loads(printed)
        self.assertFalse(answer["ok"])
        self.assertIn("fuera de la pantalla", answer["error"])

    def test_a_look_comes_back_through_the_same_entry(self):
        self.assertEqual(json.loads(self.entry(b'{"probe": true}', Desk())), {"ok": True, "focus": SEEN})
        self.assertEqual(json.loads(self.entry(b'{"probe": true}', Desk(front=None))), {"ok": True, "focus": None})

    def test_a_refusal_for_the_active_window_says_why_and_how_far_it_got(self):
        lines = [{"t": "type", "text": "a"}, {"t": "key", "keys": "enter"}, {"t": "type", "text": "b"}]
        desk = Desk()
        desk.then[("key", 0x0D)] = (555, 9)
        printed = self.entry(json.dumps({"actions": lines, "expect": SEEN}).encode("utf-8"), desk)
        self.assertTrue(printed.isascii())
        answer = json.loads(printed)
        self.assertEqual((answer["ok"], answer["code"], answer["count"]), (False, "focus", 2))
        self.assertIn("ventana activa", answer["error"])
        raw = json.dumps({"actions": [{"t": "type", "text": "a"}], "expect": SEEN, "own": OWN}).encode("utf-8")
        answer = json.loads(self.entry(raw, Desk(front=(900, OWN))))
        self.assertEqual((answer["ok"], answer["code"], answer["count"]), (False, "self", 0))

    def test_bad_json_and_other_systems_answer_without_touching_anything(self):
        self.assertEqual(json.loads(self.entry(b"{no", Desk())), {"ok": False, "error": "JSON inv\u00e1lido"})
        self.assertEqual(json.loads(self.entry(b"[]", Desk())), {"ok": False, "error": "JSON inv\u00e1lido"})
        answer = json.loads(self.entry(b'{"actions": []}', None, platform="linux"))
        self.assertFalse(answer["ok"])
        self.assertIn("solo funciona en Windows", answer["error"])


class Hand(Desk):
    """A desk with a person's hand on the mouse: `held` answers pressing() in turn (then False) and `drift` moves
    the pointer by that much the first time the executor rests with it on the target."""

    def __init__(self, held=(), drift=None, home_stuck=False, **kw):
        super().__init__(**kw)
        self.held, self.drift, self.home_stuck, self.asked_held = list(held), drift, home_stuck, 0

    def pressing(self):
        self.asked_held += 1
        return self.held.pop(0) if self.held else False

    def sleep(self, seconds):
        super().sleep(seconds)
        if self.drift and seconds in (la.CLICK_REST, la.WHEEL_REST, la.AFTER):
            if seconds == self.drift[0]:
                self.pointer = (self.pointer[0] + self.drift[1], self.pointer[1] + self.drift[2])
                self.drift = None

    def move(self, x, y):
        if self.home_stuck and self.did("mouse"):
            self.calls.append(("move", x, y))
            raise OSError("no")
        return super().move(x, y)


class LendTest(unittest.TestCase):
    """The pointer is borrowed for the click and handed back (ported from Opensky's Pointer.borrow, MIT)."""

    def test_a_lent_click_lands_on_the_point_and_the_pointer_goes_home(self):
        desk = Hand(pointer=(40, 50))
        self.assertEqual(run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)["count"], 1)
        moves = desk.did("move")
        self.assertEqual(moves, [("move", 300, 400), ("move", 40, 50)])
        order = [call[0] for call in desk.calls if call[0] in ("move", "mouse")]
        self.assertEqual(order, ["move", "mouse", "mouse", "move"])
        self.assertEqual(desk.pointer, (40, 50))

    def test_without_lend_the_pointer_stays_on_the_point_as_before(self):
        desk = Hand(pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO}, desk)
        self.assertEqual(desk.did("move"), [("move", 300, 400)])
        self.assertEqual(desk.asked_held, 0)
        other = Hand(pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": 1}, other)  # only the exact word
        self.assertEqual(other.pointer, (300, 400))

    def test_a_double_click_is_one_loan(self):
        desk = Hand(pointer=(40, 50))
        run({"actions": [click(300, 400, count=2)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(len(desk.did("mouse")), 4)
        self.assertEqual(desk.did("move"), [("move", 300, 400), ("move", 40, 50)])

    def test_it_waits_for_a_held_button_and_then_clicks(self):
        desk = Hand(held=[True, True], pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(len(desk.did("mouse")), 2)
        first_move = desk.calls.index(("move", 300, 400))
        self.assertEqual(desk.calls[:first_move].count(("sleep", 0.05)), 2)

    def test_a_button_held_all_along_means_no_click_and_no_move(self):
        desk = Hand(held=[True] * 500, pointer=(40, 50))
        with self.assertRaises(ValueError) as stop:
            run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(str(stop.exception), la.HAND)
        self.assertEqual(desk.did("move", "mouse"), [])
        self.assertEqual(desk.asked_held, la.HELD_TRIES)

    def test_a_drag_that_starts_during_the_loan_gets_no_click_and_the_pointer_back(self):
        desk = Hand(held=[False, True], pointer=(40, 50))
        with self.assertRaises(ValueError) as stop:
            run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(str(stop.exception), la.HAND)
        self.assertEqual(desk.did("mouse"), [])
        self.assertEqual(desk.pointer, (40, 50))

    # Independent review of PR 27: the wait for the button is long enough for the person to change windows.
    def test_a_window_that_changes_while_waiting_for_the_button_gets_nothing(self):
        other = (FRONT[0] + 1, FRONT[1] + 1)
        for action in (click(300, 400), {"t": "scroll", "dy": -2, "x": 300, "y": 400}):
            for change in ("front", "on"):
                with self.subTest(action=action["t"], change=change):
                    class Late(Hand):
                        def sleep(self, seconds):
                            super().sleep(seconds)
                            if seconds == 0.05 and not self.held:
                                setattr(self, change, other if change == "front" else (5, 9))

                    desk = Late(held=[True, True], pointer=(40, 50))
                    with self.assertRaises(la.Refused) as stop:
                        run({"actions": [action], "screen": SOLO, "lend": True, "own": 9}, desk)
                    # the wheel does not ask what is under its point unless it could be AirPilot's own window
                    self.assertEqual((stop.exception.code, stop.exception.done), ("focus" if change == "front" else "own", 0))
                    self.assertEqual(desk.did("mouse", "move"), [])
                    self.assertEqual(desk.pointer, (40, 50))

    def test_after_a_wait_with_the_same_window_the_click_is_made_and_without_a_wait_nothing_is_asked_twice(self):
        waited = Hand(held=[True], pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, waited)
        self.assertEqual(len(waited.did("mouse")), 2)
        straight = Hand(pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, straight)
        # one look before the action and one for the answer; the wait adds exactly one more
        # one look before the action, one right before the click (the pointer is already there) and one for the
        # answer; the wait for the button adds exactly one more
        self.assertEqual((len(straight.did("foreground")), len(waited.did("foreground"))), (3, 4))

    # Second independent review of PR 27: the rest with the pointer already on the target is also a wait.
    def test_a_window_that_changes_during_the_rest_on_the_target_gets_nothing(self):
        other = (FRONT[0] + 1, FRONT[1] + 1)
        cases = (("front", other, "focus"), ("on", (5, 9), "own"), ("on", other, "focus"))
        for action in (click(300, 400), {"t": "scroll", "dy": -2, "x": 300, "y": 400}):
            for change, value, code in cases:
                with self.subTest(action=action["t"], change=change, value=value):
                    class Late(Hand):
                        def sleep(self, seconds):
                            super().sleep(seconds)
                            # the button was never held: this is the rest after the pointer was placed
                            if self.did("move") and seconds in (la.CLICK_REST, la.WHEEL_REST):
                                setattr(self, change, value)

                    desk = Late(pointer=(40, 50))
                    with self.assertRaises(la.Refused) as stop:
                        run({"actions": [action], "screen": SOLO, "lend": True, "own": 9}, desk)
                    self.assertEqual((stop.exception.code, stop.exception.done), (code, 0))
                    self.assertEqual(desk.did("mouse"), [])
                    self.assertEqual(desk.pointer, (40, 50), "the pointer goes back to the person")
                    self.assertEqual(desk.asked_held, 2, "no wait for the button: only the rest")

    def test_a_delicate_window_that_comes_under_the_point_during_the_wait_still_waits_for_review(self):
        bank = (901, 91)

        class Late(Hand):
            def sleep(self, seconds):
                super().sleep(seconds)
                if seconds == 0.05 and not self.held:
                    self.on = bank

        desk = Late(held=[True], pointer=(40, 50))
        desk.apps[bank] = ("KeePassXC.exe", "Passwords")
        with self.assertRaises(la.Refused) as stop:
            run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(stop.exception.code, "review")
        self.assertEqual(desk.did("mouse", "move"), [])

    def test_a_hand_that_moved_before_the_click_is_put_back_on_the_point_first(self):
        desk = Hand(drift=(la.CLICK_REST, 7, -3), pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(desk.did("move")[:2], [("move", 300, 400), ("move", 300, 400)])
        self.assertEqual(len(desk.did("mouse")), 2)
        self.assertEqual(desk.pointer, (40, 50))

    def test_what_the_hand_moved_after_the_click_is_added_to_where_it_goes_back(self):
        desk = Hand(drift=(la.AFTER, 12, -5), pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(desk.pointer, (52, 45))

    def test_a_jump_no_hand_could_make_is_not_added(self):
        desk = Hand(drift=(la.AFTER, 300, 0), pointer=(40, 50))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(desk.pointer, (40, 50))

    def test_a_pointer_found_exactly_where_it_started_was_not_moved_by_a_hand(self):
        desk = Hand(drift=(la.AFTER, 10, 10), pointer=(310, 410))
        run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(desk.pointer, (310, 410))

    def test_a_pointer_windows_will_not_give_back_does_not_undo_the_click(self):
        desk = Hand(home_stuck=True, pointer=(40, 50))
        self.assertEqual(run({"actions": [click(300, 400)], "screen": SOLO, "lend": True}, desk)["count"], 1)
        self.assertEqual(len(desk.did("mouse")), 2)

    def test_a_dry_click_borrows_nothing(self):
        desk = Hand(pointer=(40, 50))
        run({"actions": [click(300, 400, dry=True)], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(desk.did("move", "mouse"), [])
        self.assertEqual(desk.asked_held, 0)

    def test_a_lent_wheel_turns_on_its_point_and_the_pointer_goes_home(self):
        desk = Hand(pointer=(40, 50))
        run({"actions": [{"t": "scroll", "dy": -2, "x": 300, "y": 400}], "screen": SOLO, "lend": True, "own": 99}, desk)
        self.assertEqual(desk.did("move"), [("move", 300, 400), ("move", 40, 50)])
        self.assertEqual(desk.did("mouse"), [("mouse", la.WHEEL, -2 * la.WHEEL_DELTA)])
        self.assertIn(("sleep", la.WHEEL_REST), desk.calls)
        self.assertIn(("under", 300, 400), desk.calls)

    def test_a_wheel_point_is_checked_like_a_click_point(self):
        with self.assertRaises(ValueError) as stop:
            run({"actions": [{"t": "scroll", "dy": 1, "x": 99999, "y": 400}], "screen": SOLO, "lend": True}, Hand())
        self.assertEqual(str(stop.exception), la.OUTSIDE)
        with self.assertRaises(ValueError):
            run({"actions": [{"t": "scroll", "dy": 1, "x": 3.5, "y": 400}], "screen": SOLO, "lend": True}, Hand())
        with self.assertRaises(ValueError):
            run({"actions": [{"t": "scroll", "dy": 1, "x": 300}], "screen": SOLO, "lend": True}, Hand())
        mine = Hand(on=(7, 99))
        with self.assertRaises(la.Refused) as own:
            run({"actions": [{"t": "scroll", "dy": 1, "x": 300, "y": 400}], "screen": SOLO, "lend": True, "own": 99}, mine)
        self.assertEqual(own.exception.code, "own")
        self.assertEqual(mine.did("move", "mouse"), [])

    def test_without_lend_a_wheel_point_is_ignored_and_it_turns_where_the_pointer_is(self):
        desk = Hand(pointer=(40, 50))
        run({"actions": [{"t": "scroll", "dy": 1, "x": 300, "y": 400}], "screen": SOLO, "own": 99}, desk)
        self.assertEqual(desk.did("move"), [])
        self.assertIn(("under", 40, 50), desk.calls)
        self.assertEqual(desk.did("mouse"), [("mouse", la.WHEEL, la.WHEEL_DELTA)])

    def test_a_lent_wheel_without_a_point_still_turns_where_the_pointer_is(self):
        desk = Hand(pointer=(40, 50))
        run({"actions": [{"t": "scroll", "dy": 1}], "screen": SOLO, "lend": True}, desk)
        self.assertEqual(desk.did("move"), [])
        self.assertEqual(len(desk.did("mouse")), 1)



if __name__ == "__main__":
    unittest.main()
