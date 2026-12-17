"""Isolated Windows simulation. No hardware, foreground app or model access."""
import contextlib
import hashlib
import base64
import io
import json
from pathlib import Path
import re
import sys
import unittest
import threading
from unittest.mock import Mock, patch

import airpilot
import offline_demo
from desktop import brain, layer, native, overlay, screens
from desktop.layer import Ink, position, point_spec, label_corner
from desktop.layer_host import LayerHost
from desktop.overlay import Win, TRANSPARENT, LAYERED, NOACTIVATE

FIXTURE = json.loads(Path(__file__).with_name("targets.json").read_text("utf-8"))
SPEC = {"x":25,"y":50,"width":1920,"height":1080,"age":0}


class Coordinates(unittest.TestCase):
    def test_monitor_left_of_primary(self):
        self.assertEqual(position((-1920,0,0,1080),(-90,130)),(1830,130))

    def test_monitor_above_primary(self):
        self.assertEqual(position((0,-1200,1920,0),(77,-18)),(77,1182))

    def test_full_display(self):
        spec={**SPEC,"x":100,"y":0}
        self.assertEqual(position((-1920,0,0,1080),(-10,70),spec),(1919,0))
        self.assertEqual(position((0,0,3840,2160),(10,10),{**spec,"x":50,"y":50}),(1920,1080))

    def test_aspect_changes_block_auto_position(self):
        with self.assertRaises(ValueError):
            position((0,0,100,200),(5,5),{**SPEC,"x":50})

    def test_untrusted_coordinates(self):
        for v in (False, {}, "50", [], {"x":1,"y":5,"ratio":1.6}, {**SPEC,"class":"button"},
                  {**SPEC,"x":True},{**SPEC,"x":101},{**SPEC,"y":float("nan")},
                  {**SPEC,"width":0},{**SPEC,"width":1920.0},{**SPEC,"height":True},{**SPEC,"height":70000},
                  {**SPEC,"age":-1},{**SPEC,"age":1.5},{**SPEC,"age":None}):
            with self.assertRaises(ValueError):point_spec(v)
        with self.assertRaises(ValueError):position((0,0,20,20),(20,8))
        self.assertEqual(point_spec(SPEC),SPEC)

    def test_label_inside_bounds(self):
        for x,y in [(0,0),(1099,590),(1099,0),(390,250)]:
            a,b=label_corner(x,y,300,130,1100,600)
            self.assertTrue(a>=12 and b>=12 and a+300<=1088 and b+130<=588)


class Targets(unittest.TestCase):
    """Fictitious monitors only. One sits left of the primary, at negative coordinates."""
    LEFT, MAIN, WIDE = (-1920,0,0,1080,96), (0,0,1920,1080,96), (0,0,2560,1440,96)

    def refused(self, code, call, *args, **kwargs):
        with self.assertRaises(layer.Uncertain) as caught:
            call(*args, **kwargs)
        self.assertEqual(caught.exception.code, code)
        self.assertEqual(str(caught.exception), FIXTURE["native"][code])

    def mark(self, monitors, cursor, point, armed=None, claim=None):
        """Run the overlay worker's own decision with stand-ins for Tk and Win32."""
        fake = Mock()
        fake.surfaces, fake.color = {}, 0
        fake.root.winfo_reqwidth.return_value, fake.root.winfo_reqheight.return_value = 420, 96
        fake.win.bounds.side_effect = lambda x, y: next(m[:4] for m in monitors if m[0] <= x < m[2] and m[1] <= y < m[3])
        packet = {"kind":"mark","text":"Transcripción","x":cursor[0],"y":cursor[1],"point":point,
                  "armed":point and [list(m) for m in (armed or monitors)], "claim":claim}
        with patch.object(overlay,"monitors",return_value=list(monitors)) as seen, patch.object(overlay,"Surface") as surface:
            try:
                return overlay.Palette.command(fake, packet)
            finally:
                self.fake, self.seen, self.surface = fake, seen, surface
                self.drawn = [call.args for call in surface.return_value.ink.start.call_args_list]

    def test_identical_monitors_never_get_an_automatic_mark(self):
        for cursor in ((-90,130),(300,400)):
            self.refused("twins", self.mark, (self.LEFT,self.MAIN), cursor, SPEC)
            self.assertEqual(self.drawn, [])
            self.surface.assert_not_called()
            self.fake.root.deiconify.assert_not_called()
            self.fake.release.assert_called_once()

    def test_monitor_change_between_review_and_f8(self):
        self.mark((self.LEFT,self.WIDE), (-90,130), SPEC)
        self.assertEqual(self.drawn, [(480,540)])
        self.surface.assert_called_once_with(self.fake, self.LEFT[:4])
        self.refused("aim", self.mark, (self.LEFT,self.WIDE), (300,400), SPEC)
        self.assertEqual(self.drawn, [])
        self.refused("layout", self.mark, (self.LEFT,), (-90,130), SPEC, armed=(self.LEFT,self.WIDE))
        self.assertEqual(self.drawn, [])

    def test_manual_mark_stays_available_between_twins(self):
        for cursor, local in (((-90,130),(1830,130)), ((300,400),(300,400))):
            self.mark((self.LEFT,self.MAIN), cursor, None)
            self.assertEqual(self.drawn, [local])
            self.seen.assert_not_called()

    def test_shared_cases_decide_the_same_in_python(self):
        self.assertEqual(layer.MAX_AGE, FIXTURE["max_age"])
        self.assertEqual(layer.REASONS, FIXTURE["native"])
        for case in FIXTURE["cases"]:
            with self.subTest(case["name"]):
                args = (case["monitors"], case["cursor"], case["point"], case.get("armed"), case.get("claim"))
                if "refuse" in case:
                    self.refused(case["refuse"], layer.aim, *args)
                else:
                    self.assertEqual(layer.aim(*args), (tuple(case["bounds"]), tuple(case["at"])))
                    if "number" in case:
                        self.assertEqual(layer.number(case["monitors"], case["bounds"]), case["number"])

    def test_untrusted_layout_fails_closed(self):
        one = [0,0,1920,1080,96]
        for bad in (None, [], "monitores", [one[:4]], [[0,0,1920,1080,0]], [[0,0,0,1080,96]], [[0,0,1920,0,96]],
                    [[0,0,1920,1080,96.0]], [[0,0,1920,1080,True]], [one]*17, [one, None]):
            self.refused("screens", layer.aim, bad, (5,5), SPEC)
            self.refused("screens", layer.unique, bad, SPEC)
            self.refused("screens", layer.aim, [one], (5,5), SPEC, bad or [])

    def test_worker_reports_refusal_and_frees_the_pointer(self):
        fake = Mock()
        fake.inbox.get_nowait.return_value = {"kind":"mark"}
        fake.command.side_effect = layer.Uncertain("twins")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            overlay.Palette.poll(fake)
        self.assertEqual(json.loads(out.getvalue()), {"error":FIXTURE["native"]["twins"],"code":"twins"})
        fake.release.assert_called_once()

    def test_stop_destroys_every_surface(self):
        fake = Mock()
        fake.inbox.get_nowait.return_value = None
        overlay.Palette.poll(fake)
        fake.root.destroy.assert_called_once()
        fake.root.after.assert_not_called()

    def test_release_removes_the_only_surface_that_takes_the_mouse(self):
        fake = Mock()
        sheet = fake.capture
        overlay.Palette.release(fake)
        sheet.destroy.assert_called_once()
        self.assertIsNone(fake.capture)
        self.assertIsNone(fake.timeout)
        fake.active.ink.cancel.assert_called_once()

    def test_host_forwards_layout_and_keeps_refusals_typed(self):
        host = LayerHost()
        host.proc = Mock()
        host.proc.poll.return_value = None
        host.inbox = Mock()
        host.inbox.get.return_value = {"error":FIXTURE["native"]["twins"],"code":"twins"}
        self.refused("twins", host.send, "mark","Nota",10,12,threading.Event(),SPEC,[self.LEFT,self.MAIN])
        packet = json.loads(host.proc.stdin.write.call_args.args[0])
        self.assertEqual(packet["armed"], [list(self.LEFT),list(self.MAIN)])
        self.assertEqual(packet["point"], SPEC)
        host.inbox.get.return_value = {"error":"Windows no pudo abrir la capa.","code":["twins"]}
        with self.assertRaises(ValueError) as caught:
            host.send("mark","Nota",10,12,threading.Event())
        self.assertNotIsInstance(caught.exception, layer.Uncertain)
        self.assertIsNone(json.loads(host.proc.stdin.write.call_args.args[0])["armed"])

    def test_host_rejects_a_point_without_its_layout(self):
        host = LayerHost()
        with patch.object(host,"_launch") as launch:
            for point, armed in ((SPEC,None),(None,[self.MAIN])):
                with self.assertRaises(ValueError):
                    host.send("mark","Nota",1,2,threading.Event(),point,armed)
            with self.assertRaises(ValueError):
                host.send("draw","",1,2,threading.Event(),None,[self.MAIN])
            self.refused("screens", host.send, "mark","Nota",1,2,threading.Event(),SPEC,[[0,0,1920,1080,0]])
            launch.assert_not_called()


class Declared(unittest.TestCase):
    """The person says which of several equal screens is shared, by its number or by pointing at it."""
    LEFT, MAIN, WIDE = Targets.LEFT, Targets.MAIN, Targets.WIDE
    TWINS, THREE = (LEFT, MAIN), (LEFT, MAIN, (1920,0,4480,1440,96))
    refused, mark = Targets.refused, Targets.mark

    def named(self, number, desk=TWINS):
        return {"number":number, "layout":[list(m) for m in desk]}

    def test_a_named_screen_gets_the_mark_between_twins(self):
        for number, cursor, bounds in ((1,(-90,130),self.LEFT), (2,(300,400),self.MAIN)):
            self.mark(self.TWINS, cursor, SPEC, claim=self.named(number))
            self.assertEqual(self.drawn, [(480,540)])
            self.surface.assert_called_once_with(self.fake, bounds[:4])

    def test_pointing_at_a_twin_declares_it(self):
        for cursor, bounds in (((-90,130),self.LEFT), ((300,400),self.MAIN)):
            self.mark(self.TWINS, cursor, SPEC, claim=layer.POINTER)
            self.assertEqual(self.drawn, [(480,540)])
            self.surface.assert_called_once_with(self.fake, bounds[:4])

    def test_cursor_off_the_named_screen_draws_nothing(self):
        self.refused("aim", self.mark, self.TWINS, (-90,130), SPEC, claim=self.named(2))
        self.assertEqual(self.drawn, [])
        self.surface.assert_not_called()
        self.fake.root.deiconify.assert_not_called()

    def test_named_or_pointed_screen_must_fit_the_frame(self):
        self.refused("claim", self.mark, self.THREE, (2000,10), SPEC, claim=self.named(3, self.THREE))
        self.assertEqual(self.drawn, [])
        self.refused("aim", self.mark, self.THREE, (2000,10), SPEC, claim=layer.POINTER)
        self.assertEqual(self.drawn, [])

    def test_a_layout_change_voids_what_was_named(self):
        self.refused("layout", self.mark, self.TWINS, (-90,130), SPEC, claim=self.named(1, self.THREE))
        self.assertEqual(self.drawn, [])
        self.refused("layout", self.mark, (self.LEFT,), (-90,130), SPEC, armed=self.TWINS, claim=layer.POINTER)
        self.assertEqual(self.drawn, [])

    def test_untrusted_declarations_are_rejected(self):
        one = [0,0,1920,1080,96]
        for bad in (0, 1, "3", "POINTER", True, [], {}, {"number":1}, {"layout":[one]}, {"number":0,"layout":[one]},
                    {"number":2,"layout":[one]}, {"number":True,"layout":[one]}, {"number":1.0,"layout":[one]},
                    {"number":1,"layout":[one],"name":"x"}, {"number":1,"layout":[]}, {"number":1,"layout":[one[:4]]},
                    {"number":1,"layout":"monitores"}):
            for call, args in ((layer.screen_spec, (bad,)), (layer.aim, ([one], (5,5), SPEC, None, bad))):
                with self.assertRaises(ValueError) as caught:
                    call(*args)
                self.assertNotIsInstance(caught.exception, layer.Uncertain, bad)
        self.assertIsNone(layer.screen_spec(None))
        self.assertEqual(layer.screen_spec("pointer"), layer.POINTER)
        self.assertEqual(layer.screen_spec({"number":1,"layout":[tuple(one)]}), {"number":1,"layout":[one]})

    def test_screens_are_numbered_in_reading_order(self):
        for case in FIXTURE["orders"]:
            with self.subTest(case["name"]):
                want = [tuple(m) for m in case["order"]]
                self.assertEqual(layer.order(case["monitors"]), want)
                self.assertEqual([layer.number(case["monitors"], m[:4]) for m in want], list(range(1, len(want)+1)))
        self.refused("screens", layer.order, [[0,0,0,0,96]])

    def test_host_forwards_what_the_person_declared(self):
        host = LayerHost()
        host.proc = Mock()
        host.proc.poll.return_value = None
        host.inbox = Mock()
        host.inbox.get.return_value = {"message":"ok"}
        for claim in (self.named(2), layer.POINTER):
            self.assertEqual(host.send("mark","Nota",10,12,threading.Event(),SPEC,list(self.TWINS),claim), "ok")
            self.assertEqual(json.loads(host.proc.stdin.write.call_args.args[0])["claim"], claim)
        host.send("mark","Nota",10,12,threading.Event())
        self.assertIsNone(json.loads(host.proc.stdin.write.call_args.args[0])["claim"])

    def test_host_rejects_a_declaration_it_cannot_use(self):
        host, go = LayerHost(), threading.Event()
        with patch.object(host,"_launch") as launch:
            for args in (("mark","Nota",1,2,go,None,None,layer.POINTER),
                         ("mark","Nota",1,2,go,SPEC,[self.MAIN],{"number":2,"layout":[list(self.MAIN)]}),
                         ("mark","Nota",1,2,go,SPEC,[self.MAIN],"todas"),
                         ("draw","",1,2,go,None,None,layer.POINTER)):
                with self.assertRaises(ValueError):
                    host.send(*args)
            launch.assert_not_called()


class Confirmation(unittest.TestCase):
    """The F8 step with stand-ins. No hotkey is registered and no cursor or display is read."""
    LEFT, MAIN, WIDE = Targets.LEFT, Targets.MAIN, Targets.WIDE
    refused = Targets.refused

    def annotate(self, monitors, point=SPEC, key=True, kind="mark", stop=None, clock=None, screen=None):
        self.stop = stop or threading.Event()
        with patch.object(native,"monitors",side_effect=lambda: list(monitors)) as seen, \
                patch.object(native,"await_target",side_effect=key if callable(key) else lambda stop: key) as f8, \
                patch.object(native,"cursor",return_value=Mock(x=-90,y=130)), \
                patch.object(native.layer_host,"send",return_value="ok") as send:
            self.seen, self.f8, self.send = seen, f8, send
            extra = {"clock":clock} if clock else {}
            if screen is not None:
                extra["screen"] = screen
            return native.annotate(kind, "Transcripción" if kind == "mark" else "", self.stop, point, **extra)

    def test_twins_are_refused_before_f8(self):
        self.refused("twins", self.annotate, (self.LEFT,self.MAIN))
        self.f8.assert_not_called()
        self.send.assert_not_called()

    def test_unique_monitor_waits_for_f8_and_sends_the_layout(self):
        ticks = iter((100.0, 107.5))
        self.assertEqual(self.annotate((self.LEFT,self.WIDE), clock=lambda: next(ticks)), "ok")
        self.f8.assert_called_once_with(self.stop)
        self.send.assert_called_once_with("mark","Transcripción",-90,130,self.stop,{**SPEC,"age":7500},[self.LEFT,self.WIDE])

    def test_manual_mark_never_reads_the_layout(self):
        self.assertEqual(self.annotate((self.LEFT,self.MAIN), point=None), "ok")
        self.seen.assert_not_called()
        self.send.assert_called_once_with("mark","Transcripción",-90,130,self.stop,None,None)
        self.assertEqual(self.annotate((self.LEFT,self.MAIN), point=None, kind="draw"), "ok")
        self.send.assert_called_once_with("draw","",-90,130,self.stop,None,None)

    def test_unreadable_layout_is_refused_before_f8(self):
        def broken():
            raise layer.Uncertain("screens")
        with patch.object(native,"monitors",side_effect=broken), patch.object(native,"await_target") as f8, \
                patch.object(native.layer_host,"send") as send:
            self.refused("screens", native.annotate, "mark", "Transcripción", threading.Event(), SPEC)
            f8.assert_not_called()
            send.assert_not_called()

    def test_busy_f8_draws_nothing(self):
        def busy(stop):
            raise ValueError("F8 está ocupado. Libera ese atajo e intenta de nuevo.")
        with self.assertRaises(ValueError) as caught:
            self.annotate((self.LEFT,self.WIDE), key=busy)
        self.assertNotIsInstance(caught.exception, layer.Uncertain)
        self.send.assert_not_called()

    def test_cancel_timeout_or_stop_draws_nothing(self):
        self.assertTrue(self.annotate((self.LEFT,self.WIDE), key=False).startswith("Cancelado"))
        self.send.assert_not_called()
        stop = threading.Event()
        stop.set()
        self.assertTrue(self.annotate((self.LEFT,self.WIDE), stop=stop).startswith("Cancelado"))
        self.send.assert_not_called()

    def test_named_twin_waits_for_f8_and_comes_back_with_its_number(self):
        claim = {"number":1,"layout":[list(self.LEFT),list(self.MAIN)]}
        ticks = iter((100.0, 101.0))
        done = self.annotate((self.LEFT,self.MAIN), screen=claim, clock=lambda: next(ticks))
        self.assertEqual(done, "ok")
        self.assertEqual(done.screen, claim)
        self.f8.assert_called_once_with(self.stop)
        self.send.assert_called_once_with("mark","Transcripción",-90,130,self.stop,{**SPEC,"age":1000},
                                          [self.LEFT,self.MAIN],claim=claim)

    def test_pointing_at_a_twin_reports_which_screen_it_was(self):
        done = self.annotate((self.MAIN,self.LEFT), screen=layer.POINTER)
        self.assertEqual(done, "ok")
        self.assertEqual(done.screen, {"number":1,"layout":[list(self.MAIN),list(self.LEFT)]})
        self.assertEqual(self.send.call_args.kwargs, {"claim":layer.POINTER})

    def test_a_drawn_mark_is_never_reported_as_refused(self):
        # The worker has the last word. If it drew, a disagreement about which screen it was only loses the note.
        done = self.annotate((self.MAIN, (-2560,0,0,1440,96)), screen=layer.POINTER)
        self.assertEqual(done, "ok")
        self.assertFalse(hasattr(done, "screen"))
        self.send.assert_called_once()

    def test_a_wrong_declaration_is_refused_before_f8(self):
        three = (self.LEFT, self.MAIN, (1920,0,4480,1440,96))
        listed = [list(m) for m in three]
        for code, desk, screen in (("claim", three, {"number":3,"layout":listed}),
                                   ("layout", (self.LEFT,self.MAIN), {"number":1,"layout":listed}),
                                   ("shape", ((0,0,100,200,96),), layer.POINTER)):
            self.refused(code, self.annotate, desk, screen=screen)
            self.f8.assert_not_called()
            self.send.assert_not_called()

    def test_a_cancelled_declaration_reports_no_screen(self):
        self.assertFalse(hasattr(self.annotate((self.LEFT,self.MAIN), screen=layer.POINTER, key=False), "screen"))
        self.send.assert_not_called()
        stop = threading.Event()
        with patch.object(native,"monitors",return_value=[self.LEFT,self.MAIN]), \
                patch.object(native,"await_target",return_value=True), \
                patch.object(native,"cursor",return_value=Mock(x=-90,y=130)), \
                patch.object(native.layer_host,"send",side_effect=lambda *a, **k: stop.set() or "Anotación cancelada."):
            done = native.annotate("mark","Nota",stop,SPEC,screen=layer.POINTER)
        self.assertEqual(done, "Anotación cancelada.")
        self.assertFalse(hasattr(done, "screen"))

    def test_perform_passes_the_declared_screen_only_with_a_point(self):
        stop = threading.Event()
        with patch.object(native.sys,"platform","win32"), patch.object(native,"annotate",return_value="ok") as annotate:
            self.assertEqual(native.perform("mark","Nota",stop,point=SPEC,screen=layer.POINTER), "ok")
            annotate.assert_called_once_with("mark","Nota",stop,SPEC,screen=layer.POINTER)
            for extra in ({"screen":layer.POINTER}, {"point":SPEC,"screen":{"number":0,"layout":[]}},
                          {"point":SPEC,"screen":"todas"}):
                with self.assertRaises(ValueError):
                    native.perform("mark","Nota",stop,**extra)
            annotate.assert_called_once()

    def test_perform_keeps_the_point_for_labels_only(self):
        stop = threading.Event()
        with patch.object(native.sys,"platform","win32"), patch.object(native,"annotate",return_value="ok") as annotate:
            self.assertEqual(native.perform("mark","Nota",stop,point=SPEC), "ok")
            annotate.assert_called_once_with("mark","Nota",stop,SPEC)
            for kind in ("draw","layer","click"):
                with self.assertRaises(ValueError):
                    native.perform(kind,"",stop,point=SPEC)
            with self.assertRaises(ValueError):
                native.perform("mark","Nota",stop,point={"x":25,"y":50,"ratio":16/9})
            annotate.assert_called_once()


class Screens(unittest.TestCase):
    """Monitor enumeration with injected Win32 calls. No real display is read."""
    DESK = {11:(-1920,0,0,1080,96), 22:(0,0,3840,2160,144)}

    def walk(self, keep):
        for handle in self.DESK:
            keep(handle)
        return True

    def info(self, handle, ref):
        area = ref._obj.area
        area.left, area.top, area.right, area.bottom = self.DESK[handle][:4]
        return True

    def dpi(self, handle, kind, x, y):
        x._obj.value = y._obj.value = self.DESK[handle][4]
        return 0

    def test_reads_bounds_and_scale(self):
        self.assertEqual(screens.read(self.walk,self.info,self.dpi), list(self.DESK.values()))

    def test_any_doubt_means_manual_placement(self):
        for walk, info, dpi in ((lambda keep: False, self.info, self.dpi), (lambda keep: True, self.info, self.dpi),
                                (self.walk, lambda *a: False, self.dpi), (self.walk, self.info, lambda *a: -2147024809),
                                (self.walk, self.info, lambda *a: 0)):
            with self.assertRaises(layer.Uncertain) as caught:
                screens.read(walk, info, dpi)
            self.assertEqual(caught.exception.code, "screens")

    @unittest.skipIf(sys.platform == "win32", "Windows would read the real monitors")
    def test_without_windows_the_layout_is_unknown(self):
        with self.assertRaises(layer.Uncertain) as caught:
            screens.monitors()
        self.assertEqual(caught.exception.code, "screens")


class Layers(unittest.TestCase):
    def setUp(self):
        self.ink=Ink(1920,1080)

    def test_ink_never_armed_by_default(self):
        self.ink.start(20,22)
        self.assertIsNone(self.ink.finish(60,99))
        self.assertEqual(self.ink.history,[])

    def test_commit_releases_input(self):
        for kind in ["arrow","box","mark","draw"]:
            self.ink.arm(kind,"Revisión")
            self.ink.start(5,15)
            self.ink.finish(75,82)
            self.assertIsNone(self.ink.tool)
            self.assertEqual(self.ink.history[-1][0],kind)
        self.assertEqual(len(self.ink.history),4)
        self.ink.undo()
        self.assertEqual(len(self.ink.history),3)
        self.ink.clear()
        self.assertFalse(self.ink.history)

    def test_esc_and_empty_strokes(self):
        self.ink.arm("draw")
        self.ink.start(9,9)
        self.ink.move(60,60)
        self.ink.cancel()
        self.assertIsNone(self.ink.finish(10,45))
        self.ink.arm("box")
        self.ink.start(20,20)
        self.assertIsNone(self.ink.finish(21,21))
        self.assertEqual(len(self.ink.history),0)

    def test_shape_limits(self):
        for i in range(100):
            self.ink.arm("arrow")
            self.ink.start(-20,-5)
            self.ink.finish(2000,2000)
        self.assertEqual(len(self.ink.history),96)
        self.assertEqual(self.ink.history[-1][3],((0,0),(1919,1079)))

    def test_no_text_commands(self):
        for text in ["", " "*5,"mal\ntexto","x"*161]:
            with self.assertRaises(ValueError):self.ink.arm("mark",text)
        with self.assertRaises(ValueError):self.ink.arm("run","calc")

    def test_windows_passthrough_flags(self):
        # Exercise Win.position with synthetic Windows functions, no real UI.
        fake=Mock()
        fake.ancestor.return_value=33
        fake.read.side_effect=[0,LAYERED|TRANSPARENT|NOACTIVATE|0x80]
        Win.position(fake,Mock(),-1920,0,1920,1080,True)
        self.assertEqual(fake.write.call_args.args[2],LAYERED|TRANSPARENT|NOACTIVATE|0x80)
        fake.place.assert_called_once()
        self.assertEqual(fake.place.call_args.args[2:6],(-1920,0,1920,1080))

    def test_fails_closed_if_passthrough_unavailable(self):
        fake=Mock()
        fake.read.return_value=0
        with self.assertRaises(OSError):Win.position(fake,Mock(),0,0,640,480,True)
        fake.place.assert_not_called()

    def test_stopped_worker_is_not_started(self):
        stop=threading.Event()
        stop.set()
        with patch("desktop.layer_host.subprocess.Popen") as child:
            LayerHost().send("mark","Prueba",3,4,stop)
            child.assert_not_called()

    def test_reuse_worker_and_close(self):
        host=LayerHost()
        host.proc=Mock()
        child=host.proc
        child.poll.return_value=None
        host.inbox=Mock()
        host.inbox.get.return_value={"message":"ok"}
        with patch.object(host,"_launch") as launch:
            for tool in ("layer","draw","mark"):
                host.send(tool,"Nota" if tool=="mark" else "",10,12,threading.Event())
            launch.assert_not_called()
            self.assertEqual(child.stdin.write.call_count,3)
            host.close()
            child.stdin.close.assert_called_once()

    def test_demo_rejects_overlay_even_with_approval(self):
        with airpilot.Pilot(demo=True) as server, patch.object(native.layer_host,"send") as send:
            for kind in ["mark","layer","arrow","draw","box"]:
                with self.assertRaises(ValueError):
                    server.dispatch("/action",{"kind":kind,"id":"test-case-1","approve":True})
            send.assert_not_called()


class LocalAdapters(unittest.TestCase):
    def test_no_custom_destinations(self):
        for bad in ("https://example.org","127.0.0.1:65000","",None,{},1111):
            with self.assertRaises(ValueError):brain.port(bad)

    def test_compatible_vision(self):
        mockjpg=base64.b64encode(b"\xff\xd8example\xff\xd9").decode()
        fixture={"choices":[{"message":{"content":json.dumps({"answer":"Prueba","x":10,"y":30,"kind":"write"})}}]}
        for provider in ("studio","local"):
            with patch.object(brain,"request",side_effect=[{"data":[{"id":"example/vision"}]},fixture]) as req:
                res=brain.answer({"provider":provider,"text":"¿Dónde?","model":"example/vision","frame":mockjpg},threading.Event())
                self.assertEqual(res,{"answer":"Prueba","x":10,"y":30})
                args=req.call_args.args
                self.assertEqual(args[0],"/v1/chat/completions")
                self.assertTrue(args[1]["messages"][-1]["content"][-1]["image_url"]["url"].endswith(mockjpg))

    def test_no_automatic_fallback(self):
        with patch.object(brain,"request",side_effect=ValueError("offline")) as req:
            with self.assertRaises(ValueError):brain.models("studio")
            req.assert_called_once_with("/v1/models",provider="studio")

    def test_text_only_history(self):
        turn={"question":"A","answer":"B"}
        self.assertEqual(brain.history({"remember":True,"history":[turn]}),
                         [{"role":"user","content":"A"},{"role":"assistant","content":"B"}])
        for history in ([turn]*4,[{**turn,"frame":"secret"}],[{**turn,"role":"system"}],{"test":True}):
            with self.assertRaises(ValueError):brain.history({"remember":True,"history":history})
        with self.assertRaises(ValueError):brain.history({"history":[turn]})

    def test_malformed_list(self):
        with patch.object(brain,"request",return_value={"data":[None,{"id":"../model"},{"id":"small"},{"id":"x:cloud"}]}):
            self.assertEqual(brain.models("local"),["small"])


class Portable(unittest.TestCase):
    def test_matches_sources(self):
        self.assertEqual(offline_demo.FILE.read_text("utf-8"),offline_demo.build())

    def test_every_interface_module_is_assembled(self):
        text=offline_demo.build()
        for file in sorted(offline_demo.UI.glob("*.mjs")):
            self.assertEqual(text.count("modules."+file.stem+"=(()=>{"),1,file.name)

    def test_assembled_modules_resolve_their_imports(self):
        text=offline_demo.build()
        offered={name:set(names.split(",")) for name,names in
                 re.findall(r"^modules\.(\w+)=\(\(\)=>\{.*?^return \{([^}]*)\};$",text,flags=re.S|re.M)}
        wanted=re.findall(r"^const \{([^}]+)\}=modules\.(\w+);$",text,flags=re.M)
        self.assertGreaterEqual(len(wanted),6)
        for names,source in wanted:
            for name in names.split(","):
                self.assertIn(name.strip(),offered.get(source,()),source)

    def test_demo_rehearses_ambiguous_targets(self):
        text=offline_demo.build()
        for term in ("Destino de ensayo","Monitor A","Monitor B","Ventana movida","F8 ocupado","Marcar a mano","Repetir la consulta"):
            self.assertTrue(term in text,term)

    def test_demo_rehearses_naming_the_shared_screen(self):
        text=offline_demo.build()
        for term in ("Cuatro pantallas iguales","Pulsa la que compartiste","La recordaré mientras sigas compartiéndola"):
            self.assertTrue(term in text,term)

    def test_no_network_or_device_apis(self):
        text=offline_demo.build()
        for term in ("getUserMedia","getDisplayMedia","SpeechRecognition","fetch(","import(","<script src="):
            self.assertNotIn(term,text)
        self.assertIn("connect-src 'none'",text)
        script=re.search(r"<script>(.*?)</script>",text,flags=re.S).group(1)
        digest=base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
        self.assertIn("sha256-"+digest,text)
