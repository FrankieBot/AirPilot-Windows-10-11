"""Isolated Windows simulation. No hardware, foreground app or model access."""
import hashlib
import base64
import io
import json
import re
import unittest
import threading
from contextlib import redirect_stdout
from unittest.mock import Mock, patch

import airpilot
import offline_demo
from desktop import brain, native, overlay
from desktop.layer import Ink, position, point_spec, label_corner
from desktop.layer_host import LayerHost
from desktop.overlay import Win, TRANSPARENT, LAYERED, NOACTIVATE


class Coordinates(unittest.TestCase):
    def test_monitor_left_of_primary(self):
        self.assertEqual(position((-1920,0,0,1080),(-90,130)),(1830,130))

    def test_monitor_above_primary(self):
        self.assertEqual(position((0,-1200,1920,0),(77,-18)),(77,1182))

    def test_full_display(self):
        spec={"x":100,"y":0,"ratio":16/9}
        self.assertEqual(position((-1920,0,0,1080),(-10,70),spec),(1919,0))
        self.assertEqual(position((0,0,3840,2160),(10,10),{**spec,"x":50,"y":50}),(1920,1080))

    def test_aspect_changes_block_auto_position(self):
        with self.assertRaises(ValueError):
            position((0,0,100,200),(5,5),{"x":50,"y":50,"ratio":16/9})

    def test_untrusted_coordinates(self):
        for v in (False, {}, "50", [], {"x":1,"y":5,"ratio":1.6,"class":"button"},
                  {"x":True,"y":8,"ratio":1},{"x":101,"y":0,"ratio":1},{"x":1,"y":float("nan"),"ratio":1}):
            with self.assertRaises(ValueError):point_spec(v)
        with self.assertRaises(ValueError):position((0,0,20,20),(20,8))

    def test_label_inside_bounds(self):
        for x,y in [(0,0),(1099,590),(1099,0),(390,250)]:
            a,b=label_corner(x,y,300,130,1100,600)
            self.assertTrue(a>=12 and b>=12 and a+300<=1088 and b+130<=588)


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

    def test_no_network_or_device_apis(self):
        text=offline_demo.build()
        for term in ("getUserMedia","getDisplayMedia","SpeechRecognition","fetch(","import(","<script src="):
            self.assertNotIn(term,text)
        self.assertIn("connect-src 'none'",text)
        script=re.search(r"<script>(.*?)</script>",text,flags=re.S).group(1)
        digest=base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
        self.assertIn("sha256-"+digest,text)


class Platform(unittest.TestCase):
    def test_win_refuses_a_system_that_is_not_windows(self):
        with patch.object(overlay.sys, "platform", "linux"):
            with self.assertRaisesRegex(OSError, "solo funciona en Windows"):
                Win()

    def test_overlay_main_answers_without_windows(self):
        out = io.StringIO()
        with patch.object(overlay.sys, "platform", "linux"), redirect_stdout(out):
            overlay.main()
        self.assertIn("solo funciona en Windows", json.loads(out.getvalue())["error"])

    def test_palette_explains_when_tk_is_missing(self):
        with patch.object(overlay, "tk", None):
            with self.assertRaisesRegex(RuntimeError, "Tkinter"):
                overlay.Palette(Mock(), Mock())
