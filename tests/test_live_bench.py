"""AirPilot Live test bench against a made-up Windows. Nothing here opens a window, moves the mouse or types.

The bench drives the real executor (desktop.live_actions) and the real read-back (desktop.live_shield);
only Windows itself is replaced, by a small world that holds the two bench windows and reacts to input
the way the bench assumes Windows does. A fault in that world must show up as a failed or skipped check,
and under no fault may the bench send input that lands outside its own windows.
"""
import contextlib
import io
import json
import sys
import unittest
from unittest.mock import patch

from desktop import live_actions as la
from desktop import live_bench as bench
from desktop import live_places as places
from desktop import live_shield as ls

PID = 4321
FOREIGN = (900, 77)                # a window that is not the bench's
SCREEN = (0, 0, 1920, 1080)
ORIGIN = (700, 300)                # where both bench windows sit
SIZE = (440, 340)
PARTS = {"button": (60, 40, 320, 60), "box": (60, 120, 320, 30), "list": (60, 170, 320, 140)}
HANDLES = {"sample": 500, "decoy": 600}


class World:
    """Stands in for the bench's two windows (the stage) and for Windows (the desk the executor talks to)."""

    def __init__(self, *faults):
        self.faults = set(faults)
        self.windows = {}       # name -> state of a bench window that exists
        self.stack = []         # shown bench windows, bottom to top
        self.active = None      # the bench window that is the active one, or None when it is somebody else's
        self.pointer = (5, 5)
        self.held = set()       # virtual keys that are down
        self.stray = []         # input that landed outside the bench's windows
        self.landed = []        # input that landed on a bench window
        self.closed = False
        self.pid = PID
        self.desk = _Desk(self)

    # --- the stage: what the bench asks of its own windows ---

    def open(self):
        self._show("sample", ORIGIN)
        if "inactive" not in self.faults:
            self.active = "sample"

    def decoy(self):
        origin = (ORIGIN[0] + 30, ORIGIN[1]) if "decoy_elsewhere" in self.faults else ORIGIN
        self._show("decoy", origin)
        self.windows["decoy"]["focus"] = "box"
        if "decoy_shy" not in self.faults:
            self.active = "decoy"

    def _show(self, name, origin):
        self.windows[name] = {"origin": origin, "title": bench.TITLES[name], "clicks": 0, "text": "", "top": 0,
                              "focus": None, "selected": False, "excluded": False}
        self.stack.append(name)

    def token(self, name):
        return "%d:%d" % (HANDLES[name], PID)

    def handle(self, name):
        return HANDLES[name]

    def spot(self, name, part):
        left, top, width, height = PARTS[part]
        x, y = self.windows[name]["origin"]
        shift = 600 if "shifted" in self.faults else 0
        return (x + left + width // 2 + shift, y + top + height // 2)

    def under(self, x, y):
        return la.token(self.desk.under(x, y))

    def front(self):
        return la.token(self.desk.foreground())

    def screens(self):
        return [SCREEN]

    def read(self, name):
        state = self.windows[name]
        return {"clicks": state["clicks"], "text": state["text"], "top": state["top"]}

    def title(self, name, text):
        self.windows[name]["title"] = text

    def exclude(self, name, on):
        if "no_exclusion" not in self.faults:
            self.windows[name]["excluded"] = bool(on)

    def wait(self, seconds):
        pass

    def close(self):
        self.closed = True
        self.windows, self.stack, self.active = {}, [], None

    # --- what the desk needs to know ---

    def at(self, x, y):
        """(name, part) of the bench window on top at a point; part is None on its bare background."""
        if "covered" in self.faults:
            return None
        for name in reversed(self.stack):
            ox, oy = self.windows[name]["origin"]
            if ox <= x < ox + SIZE[0] and oy <= y < oy + SIZE[1]:
                for part, (left, top, width, height) in PARTS.items():
                    if ox + left <= x < ox + left + width and oy + top <= y < oy + top + height:
                        return (name, part)
                return (name, None)
        return None


class _Desk:
    """The same methods as desktop.live_actions.Desk, answered by the world."""

    def __init__(self, world):
        self.world = world

    def aware(self):
        return True

    def monitors(self):
        return [SCREEN]

    def sleep(self, seconds):
        pass

    def move(self, x, y):
        self.world.pointer = (x, y)
        return True

    def cursor(self):
        return self.world.pointer

    def foreground(self):
        return (HANDLES[self.world.active], PID) if self.world.active else FOREIGN

    def under(self, x, y):
        hit = self.world.at(x, y)
        return (HANDLES[hit[0]], PID) if hit else FOREIGN

    def describe(self, found):
        for name, handle in HANDLES.items():
            if found == (handle, PID) and name in self.world.windows:
                return ("python.exe", self.world.windows[name]["title"])
        return ("notepad.exe", "Notas: Bloc de notas")

    def send(self, *inputs):
        for i in inputs:
            if i.type == 0:
                self._mouse(i.u.mi.dwFlags, la.c.c_int32(i.u.mi.mouseData).value)
            else:
                self._key(i.u.ki.wVk, i.u.ki.wScan, i.u.ki.dwFlags)

    def _mouse(self, flags, data):
        world = self.world
        if flags not in (la.LEFTDOWN, la.WHEEL):
            return
        hit = world.at(*world.pointer)
        if not hit:
            world.stray.append(("mouse", flags, world.pointer))
            return
        name, part = hit
        state = world.windows[name]
        world.landed.append(("mouse", flags, name, part))
        if flags == la.WHEEL:
            if part == "list" and "no_wheel" not in world.faults:
                state["top"] = max(0, state["top"] - data // la.WHEEL_DELTA)
            return
        world.active = name
        world.stack.remove(name)
        world.stack.append(name)
        if part == "button":
            if "deaf" not in world.faults and not (name == "decoy" and "deaf_decoy" in world.faults):
                state["clicks"] += 1
        elif part:
            state["focus"], state["selected"] = part, False

    def _key(self, vk, scan, flags):
        world = self.world
        if flags & 0x2:  # key up
            world.held.discard(vk)
            return
        if not world.active:
            world.stray.append(("key", vk, scan))
            return
        state = world.windows[world.active]
        world.landed.append(("key", world.active))
        if flags & 0x4:  # a character
            if state["focus"] == "box" and not ("drops_accents" in world.faults and scan > 127):
                state["text"] = ("" if state["selected"] else state["text"]) + chr(scan)
                state["selected"] = False
            return
        world.held.add(vk)
        if state["focus"] != "box" or "no_shortcuts" in world.faults:
            return
        if vk == ord("A") and 0x11 in world.held:
            state["selected"] = True
        elif vk == 0x08:
            state["text"] = "" if state["selected"] else state["text"][:-1]
            state["selected"] = False


def executor(world, sent=None):
    """desktop.live_actions run the way Live runs it (JSON in, one JSON line out), against the world."""
    def act(payload):
        if sent is not None:
            sent.append(payload)
        stdin = io.TextIOWrapper(io.BytesIO(json.dumps(payload).encode("utf-8")), encoding="utf-8")
        out = io.StringIO()
        with patch.object(la.sys, "platform", "win32"), patch.object(la.sys, "stdin", stdin), \
                patch.object(la, "Desk", lambda: world.desk), contextlib.redirect_stdout(out):
            la.main()
        return json.loads(out.getvalue())
    return act


def reader(world):
    """desktop.live_shield run the same way, reading the world's windows."""
    def affinity(handle):
        for name, own in HANDLES.items():
            if own == handle and name in world.windows:
                return ls.EXCLUDED if world.windows[name]["excluded"] else 0
        return None

    def shield(payload):
        stdin = io.TextIOWrapper(io.BytesIO(json.dumps(payload).encode("utf-8")), encoding="utf-8")
        out = io.StringIO()
        with patch.object(ls.sys, "platform", "win32"), patch.object(ls.sys, "stdin", stdin), \
                patch.object(ls, "reader", lambda: affinity), contextlib.redirect_stdout(out):
            ls.main()
        return json.loads(out.getvalue())
    return shield


def go(*faults, act=None):
    world = World(*faults)
    sent = []
    results = bench.run(world, act(world, sent) if act else executor(world, sent), reader(world))
    return world, {r["id"]: r for r in results}, sent


def states(results):
    return {name: r["state"] for name, r in results.items()}


class HealthyWindowsTest(unittest.TestCase):
    def test_every_check_passes_when_windows_behaves_as_the_executor_assumes(self):
        world, results, _ = go()
        self.assertEqual([r for r in results.values() if r["state"] != "ok"], [])
        self.assertEqual(list(results), [check[0] for check in bench.PLAN])
        self.assertEqual(world.stray, [])

    def test_the_plan_covers_each_native_piece_once(self):
        self.assertEqual([check[0] for check in bench.PLAN],
                         ["probe", "own", "self", "click", "review", "type", "key", "scroll", "shield",
                          "stale-click", "stale-type", "decoy-click"])

    def test_it_closes_its_windows_when_it_ends(self):
        world, _, _ = go()
        self.assertTrue(world.closed)

    def test_it_closes_its_windows_even_if_the_executor_blows_up(self):
        world = World()

        def broken(payload):
            raise RuntimeError("boom")
        results = bench.run(world, broken, reader(world))
        self.assertTrue(world.closed)
        self.assertEqual(results[0]["state"], "fail")

    def test_the_delicate_title_is_put_back_after_the_review_check(self):
        world = World()
        titles = []
        inner = executor(world)

        def spy(payload):
            if "sample" in world.windows:
                titles.append(world.windows["sample"]["title"])
            return inner(payload)
        bench.run(world, spy, reader(world))
        self.assertIn(bench.DELICATE, titles)
        self.assertEqual(titles[-1], bench.TITLES["sample"])

    def test_the_stale_click_carries_the_window_seen_before_the_decoy_appeared(self):
        _, results, sent = go()
        stale = [p for p in sent if p.get("expect") == "500:4321" and p.get("actions", [{}])[0].get("t") == "click"][-1]
        self.assertEqual(results["stale-click"]["state"], "ok")
        self.assertEqual((stale["actions"][0]["x"], stale["actions"][0]["y"]), (920, 370))

    def test_every_batch_names_the_screen_that_holds_the_windows(self):
        _, _, sent = go()
        for payload in sent:
            if "actions" in payload:
                self.assertEqual(payload["screen"], {"x": 0, "y": 0, "w": 1920, "h": 1080})


class WindowTitlesTest(unittest.TestCase):
    def test_the_everyday_titles_are_not_delicate_and_the_review_title_is(self):
        for title in bench.TITLES.values():
            self.assertEqual(places.kind("python.exe", title), "", title)
        self.assertEqual(places.kind("python.exe", bench.DELICATE), "signin")


class FaultsTest(unittest.TestCase):
    """Each way Windows can differ from what the executor assumes must be reported, never passed over."""

    def test_a_sample_window_that_is_not_the_active_one_stops_everything_before_any_input(self):
        world, results, sent = go("inactive")
        self.assertEqual(states(results), dict({name: "skip" for name in results}, shield="ok"))
        self.assertEqual([p for p in sent if "actions" in p], [])
        self.assertEqual(world.landed + world.stray, [])

    def test_points_that_do_not_fall_on_the_bench_windows_are_never_sent(self):
        world, results, sent = go("shifted")
        self.assertEqual(results["probe"]["state"], "ok")
        for name in ("own", "click", "type", "scroll", "stale-click", "decoy-click"):
            self.assertEqual(results[name]["state"], "skip", name)
        self.assertEqual([p for p in sent if any(a.get("t") in ("click", "move") for a in p.get("actions", []))], [])
        self.assertEqual(world.landed + world.stray, [])

    def test_another_window_over_the_button_is_never_clicked(self):
        world, results, _ = go("covered")
        self.assertEqual(results["click"]["state"], "skip")
        self.assertEqual(world.stray, [])

    def test_a_button_that_does_not_register_the_click_fails_the_click_check(self):
        _, results, _ = go("deaf")
        self.assertEqual(results["click"]["state"], "fail")
        self.assertIn("no lo registró", results["click"]["detail"])

    def test_nothing_that_depends_on_the_click_runs_after_it_failed(self):
        world, results, sent = go("deaf")
        for name in ("review", "type", "key", "scroll", "stale-click", "stale-type", "decoy-click"):
            self.assertEqual(results[name]["state"], "skip", name)
        self.assertEqual(results["shield"]["state"], "ok")
        self.assertEqual([hit for hit in world.landed if hit[0] == "mouse" and hit[2] == "decoy"], [])

    def test_text_that_arrives_altered_fails_the_typing_check(self):
        _, results, _ = go("drops_accents")
        self.assertEqual(results["type"]["state"], "fail")
        self.assertEqual(results["key"]["state"], "skip")
        self.assertEqual(results["scroll"]["state"], "ok")

    def test_a_stale_click_that_goes_through_is_reported(self):
        def forgetful(world, sent):
            inner = executor(world, sent)
            return lambda payload: inner(dict(payload, expect=world.front()) if "expect" in payload else payload)
        world, results, _ = go(act=forgetful)
        self.assertEqual(results["stale-click"]["state"], "fail")
        self.assertIn("señuelo", results["stale-click"]["detail"])
        self.assertEqual(results["stale-type"]["state"], "fail")
        self.assertIn("señuelo", results["stale-type"]["detail"])
        self.assertEqual(world.stray, [])

    def test_an_executor_that_clicks_on_airpilot_windows_is_reported(self):
        def careless(world, sent):
            inner = executor(world, sent)
            return lambda payload: inner({k: v for k, v in payload.items() if k != "own"})
        _, results, _ = go(act=careless)
        self.assertEqual(results["own"]["state"], "fail")
        self.assertEqual(results["self"]["state"], "fail")

    def test_an_executor_that_skips_the_review_is_reported(self):
        def hasty(world, sent):
            inner = executor(world, sent)
            return lambda payload: inner(dict(payload, reviewed=True) if "actions" in payload else payload)
        _, results, _ = go(act=hasty)
        self.assertEqual(results["review"]["state"], "fail")

    def test_a_refusal_for_another_reason_is_not_taken_for_the_expected_one(self):
        def renamed(world, sent):
            inner = executor(world, sent)
            return lambda payload: {k: ("other" if k == "code" else v) for k, v in inner(payload).items()}
        _, results, _ = go(act=renamed)
        for name in ("own", "self", "review", "stale-click", "stale-type"):
            self.assertEqual(results[name]["state"], "fail", name)

    def test_a_refusal_that_says_it_did_something_first_is_not_accepted(self):
        def miscounted(world, sent):
            inner = executor(world, sent)

            def act(payload):
                answer = inner(payload)
                return dict(answer, count=1) if answer.get("ok") is False else answer
            return act
        _, results, _ = go(act=miscounted)
        for name in ("own", "self", "review", "stale-click", "stale-type"):
            self.assertEqual(results[name]["state"], "fail", name)

    def test_a_review_that_does_not_say_why_is_not_accepted(self):
        def vague(world, sent):
            inner = executor(world, sent)
            return lambda payload: {k: v for k, v in inner(payload).items() if k != "place"}
        _, results, _ = go(act=vague)
        self.assertEqual(results["review"]["state"], "fail")

    def test_a_click_on_a_delicate_window_that_arrives_before_the_permit_is_reported(self):
        def eager(world, sent):
            inner = executor(world, sent)

            def act(payload):
                if "sample" in world.windows and world.windows["sample"]["title"] == bench.DELICATE:
                    inner(dict(payload, reviewed=True))
                    return {"ok": False, "code": "review", "place": "signin", "count": 0, "error": "espera"}
                return inner(payload)
            return act
        _, results, _ = go(act=eager)
        self.assertEqual(results["review"]["state"], "fail")
        self.assertIn("sin esperar", results["review"]["detail"])

    def test_a_permit_that_does_not_end_in_a_click_is_reported(self):
        def idle(world, sent):
            inner = executor(world, sent)
            return lambda payload: {"ok": True, "count": 1, "focus": world.front()} if payload.get("reviewed") else inner(payload)
        _, results, _ = go(act=idle)
        self.assertEqual(results["review"]["state"], "fail")
        self.assertIn("permiso ya dado", results["review"]["detail"])

    def test_an_executor_that_names_another_active_window_fails_the_first_check(self):
        def confused(world, sent):
            inner = executor(world, sent)
            return lambda payload: {"ok": True, "focus": "900:77"} if payload.get("probe") else inner(payload)
        world, results, sent = go(act=confused)
        self.assertEqual(states(results), dict({name: "skip" for name in results}, probe="fail", shield="ok"))
        self.assertEqual(world.landed + world.stray, [])

    def test_stale_input_that_is_dropped_without_the_refusal_is_reported(self):
        def silent(world, sent):
            inner = executor(world, sent)

            def act(payload):
                if "actions" in payload and payload["expect"] != world.front():
                    return {"ok": True, "count": len(payload["actions"]), "focus": world.front()}
                return inner(payload)
            return act
        _, results, _ = go(act=silent)
        self.assertEqual(results["stale-click"]["state"], "fail")
        self.assertIn("«focus»", results["stale-click"]["detail"])
        self.assertEqual(results["stale-type"]["state"], "fail")
        self.assertIn("«focus»", results["stale-type"]["detail"])

    def test_shortcuts_that_do_not_reach_the_window_fail_the_key_check(self):
        _, results, _ = go("no_shortcuts")
        self.assertEqual(results["key"]["state"], "fail")
        self.assertEqual(results["type"]["state"], "ok")

    def test_a_wheel_that_does_not_move_the_list_fails_the_scroll_check(self):
        _, results, _ = go("no_wheel")
        self.assertEqual(results["scroll"]["state"], "fail")

    def test_a_decoy_that_does_not_register_its_own_click_fails_the_control(self):
        _, results, _ = go("deaf_decoy")
        self.assertEqual(results["stale-click"]["state"], "ok")
        self.assertEqual(results["decoy-click"]["state"], "fail")

    def test_the_control_click_is_not_sent_if_the_executor_does_not_see_the_decoy_as_active(self):
        def behind(world, sent):
            inner = executor(world, sent)

            def act(payload):
                if payload.get("probe") and "decoy" in world.windows:
                    return {"ok": True, "focus": world.token("sample")}
                return inner(payload)
            return act
        world, results, _ = go(act=behind)
        self.assertEqual(results["decoy-click"]["state"], "fail")
        self.assertIn("no nombró el señuelo", results["decoy-click"]["detail"])
        self.assertEqual([hit for hit in world.landed if hit[0] == "mouse" and hit[2] == "decoy"], [])

    def test_a_decoy_that_is_not_at_the_same_coordinates_is_not_counted_as_a_pass(self):
        world, results, _ = go("decoy_elsewhere")
        self.assertEqual(results["stale-click"]["state"], "skip")
        self.assertEqual(results["stale-type"]["state"], "skip")
        self.assertEqual(world.stray, [])

    def test_a_decoy_that_does_not_become_the_active_window_is_not_counted_as_a_pass(self):
        world, results, _ = go("decoy_shy")
        for name in ("stale-click", "stale-type", "decoy-click"):
            self.assertEqual(results[name]["state"], "skip", name)
        self.assertEqual(world.windows, {})

    def test_a_windows_that_does_not_apply_the_exclusion_fails_the_shield_check(self):
        _, results, _ = go("no_exclusion")
        self.assertEqual(results["shield"]["state"], "fail")
        self.assertEqual(results["click"]["state"], "ok")

    def test_the_exclusion_is_removed_again_whatever_the_result(self):
        world = World()
        seen = []
        inner = reader(world)

        def spy(payload):
            seen.append(world.windows["sample"]["excluded"])
            return inner(payload)
        bench.run(world, executor(world), spy)
        self.assertEqual(seen, [False, True, False])

    def test_no_fault_makes_the_bench_send_input_outside_its_own_windows(self):
        for fault in ("inactive", "shifted", "covered", "deaf", "drops_accents", "decoy_elsewhere", "decoy_shy",
                      "no_exclusion", "no_shortcuts", "no_wheel", "deaf_decoy"):
            world, _, _ = go(fault)
            self.assertEqual(world.stray, [], fault)


class ReportTest(unittest.TestCase):
    FACTS = {"when": "2026-12-22 10:15", "system": "Windows-10-10.0.19045", "python": "3.14.0", "screens": 4}

    def test_it_says_what_passed_what_failed_and_what_did_not_run(self):
        _, results, _ = go("deaf")
        text = bench.report(list(results.values()), self.FACTS)
        self.assertIn("[pasó] 1. " + bench.PLAN[0][1], text)
        self.assertIn("[falló] 4. " + bench.PLAN[3][1], text)
        self.assertIn("[sin ejecutar] 6. " + bench.PLAN[5][1], text)
        self.assertIn("Resultado: 4 de 12 pasaron, 1 falló y 7 quedaron sin ejecutar.", text)

    def test_it_names_the_machine_without_any_window_title_or_account(self):
        _, results, _ = go()
        text = bench.report(list(results.values()), self.FACTS)
        self.assertIn("Windows-10-10.0.19045 · Python 3.14.0 · 4 pantallas", text)
        self.assertIn("Resultado: 12 de 12 pasaron.", text)

    def test_it_always_says_what_the_bench_does_not_cover(self):
        _, results, _ = go()
        text = bench.report(list(results.values()), self.FACTS)
        for piece in ("captura", "F8", "Esc", "vigilante"):
            self.assertIn(piece, text)

    def test_all_passed_only_when_every_check_passed(self):
        _, healthy, _ = go()
        _, deaf, _ = go("deaf")
        _, shy, _ = go("decoy_shy")
        self.assertTrue(bench.passed(list(healthy.values())))
        self.assertFalse(bench.passed(list(deaf.values())))
        self.assertFalse(bench.passed(list(shy.values())))
        self.assertFalse(bench.passed([]))
        self.assertFalse(bench.passed(list(healthy.values())[:-1]))


class CommandLineTest(unittest.TestCase):
    def run_main(self, argv, platform="linux"):
        out = io.StringIO()
        with patch.object(bench.sys, "platform", platform), contextlib.redirect_stdout(out), \
                patch.object(bench, "TkStage", side_effect=AssertionError("no window may open")):
            code = bench.main(argv)
        return code, out.getvalue()

    def test_without_run_it_only_prints_the_plan_and_opens_nothing(self):
        for platform in ("linux", "win32"):
            code, text = self.run_main([], platform)
            self.assertEqual(code, 0)
            for _, title, _ in bench.PLAN:
                self.assertIn(title, text)
            self.assertIn("--run", text)
            self.assertIn("no toques", text)

    def test_run_is_refused_outside_windows_and_opens_nothing(self):
        code, text = self.run_main(["--run"])
        self.assertEqual(code, 2)
        self.assertIn("solo funciona en Windows", text)

    def test_an_unknown_argument_is_refused_and_opens_nothing(self):
        code, text = self.run_main(["--run", "--fast"], "win32")
        self.assertEqual(code, 2)
        self.assertIn("--fast", text)


class SpawnTest(unittest.TestCase):
    def test_it_runs_the_module_the_way_live_does_and_returns_its_answer(self):
        answer = bench.spawn("desktop.live_actions")({"probe": True})
        if sys.platform == "win32":
            self.assertIn("focus", answer)
        else:
            self.assertEqual(answer, {"ok": False, "error": "AirPilot Live solo funciona en Windows."})

    def test_a_module_that_does_not_answer_gives_an_error_instead_of_raising(self):
        answer = bench.spawn("desktop.no_such_module")({"probe": True})
        self.assertIs(answer["ok"], False)
        self.assertIn("Sin respuesta", answer["error"])


if __name__ == "__main__":
    unittest.main()
