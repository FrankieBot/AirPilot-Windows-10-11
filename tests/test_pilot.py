"""Offline integration and safety tests. No desktop, audio, camera or user content is read."""
import base64
import hashlib
import http.client
import io
import json
import sys
import tarfile
import tempfile
import threading
import unittest
from pathlib import Path
from unittest.mock import patch

import airpilot
from desktop import brain, hands, layer, native


class ApiTest(unittest.TestCase):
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

    def call(self, path, data=None, headers=None, method="POST"):
        client = http.client.HTTPConnection("127.0.0.1", self.s.server_port, timeout=5)
        h = {"Origin": self.s.origin, "X-AirPilot":self.s.token, "Content-Type":"application/json"}
        h.update(headers or {})
        try:
            client.request(method, path, data if isinstance(data,bytes) else json.dumps(data or {}), h)
            res=client.getresponse()
            return res.status, res.read()
        finally:
            client.close()

    def test_loopback(self):
        self.assertEqual(self.s.server_address[0], "127.0.0.1")
        self.assertEqual(self.call("/ping")[0],200)

    def test_static_routes(self):
        for path in airpilot.ROUTES:
            if not path.startswith("/hands/"):
                status, body = self.call(path, method="GET")
                self.assertEqual(status,200,path)
                self.assertNotIn(self.s.token.encode(), body)
        for path in ["/../airpilot.py","/.git/config","/hands/../../desktop/native.py","/anything","/action"]:
            self.assertEqual(self.call(path,method="GET")[0],404)

    def test_every_interface_module_is_served(self):
        for file in sorted(airpilot.UI.glob("*.mjs")):
            self.assertEqual(airpilot.ROUTES.get("/" + file.name), file, file.name)

    def test_reject_cross_origin(self):
        self.assertEqual(self.call("/ping",headers={"Origin":"https://example.com"})[0],403)

    def test_reject_dns_rebinding(self):
        self.assertEqual(self.call("/ping",headers={"Host":"example.com"})[0],403)

    def test_reject_missing_token(self):
        self.assertEqual(self.call("/stop",headers={"X-AirPilot":""})[0],403)

    def test_invalid_input(self):
        self.assertEqual(self.call("/ask", b"{bad")[0],400)
        self.assertEqual(self.call("/ask",b"[]")[0],400)
        self.assertEqual(self.call("/action",headers={"Content-Type":"text/plain"})[0],415)
        self.assertEqual(self.call("/ask",headers={"Content-Length":str(airpilot.MAX_BODY+1)})[0],413)
        self.assertEqual(self.call("/action",{"kind":"paint","approve":True})[0],400)

    def test_unapproved(self):
        with patch.object(native,"perform") as act:
            for approval in (False,1,"yes",None):
                self.assertEqual(self.call("/action",{"kind":"notepad","id":"test_"+str(approval)+"__","approve":approval})[0],400)
            act.assert_not_called()

    def test_idempotence(self):
        data={"id":"unique-1234","kind":"notepad","approve":True}
        with patch.object(native,"perform",return_value="ok") as act:
            self.assertEqual(self.call("/action",data)[0],200)
            self.assertEqual(self.call("/action",data)[0],400)
            act.assert_called_once()

    def test_stop_and_busy(self):
        e=threading.Event()
        def fake(kind,value,stop):
            e.set()
            if stop.wait(3): return "cancel"
            return "timeout"
        with patch.object(native,"perform",side_effect=fake):
            results=[]
            t=threading.Thread(target=lambda:results.append(self.call("/action",{"id":"stop-1234","kind":"mark","value":"X","approve":True})))
            t.start()
            self.assertTrue(e.wait(2))
            self.assertEqual(self.call("/action",{"id":"stop-1235","kind":"mark","approve":True})[0],400)
            self.assertEqual(self.call("/stop")[0],200)
            t.join(4)
            self.assertIn(b"cancel",results[0][1])

    def test_uncertain_target_is_flagged_for_manual_placement(self):
        spec={"x":25,"y":50,"width":1920,"height":1080,"age":0}
        with patch.object(native,"perform",side_effect=layer.Uncertain("twins")) as act:
            status,body=self.call("/action",{"id":"twins-1234","kind":"mark","value":"X","approve":True,"point":spec})
            self.assertEqual(status,400)
            self.assertEqual(json.loads(body),{"error":layer.REASONS["twins"],"manual":True,"code":"twins"})
            self.assertEqual(act.call_args.kwargs,{"point":spec})
        with patch.object(native,"perform",side_effect=ValueError("F8 está ocupado. Libera ese atajo e intenta de nuevo.")):
            status,body=self.call("/action",{"id":"busy-12345","kind":"mark","value":"X","approve":True,"point":spec})
            self.assertEqual(status,400)
            self.assertNotIn("manual",json.loads(body))

    def test_declared_screen_reaches_windows_and_comes_back(self):
        spec={"x":25,"y":50,"width":1920,"height":1080,"age":0}
        claim={"number":2,"layout":[[-1920,0,0,1080,96],[0,0,1920,1080,96]]}
        with patch.object(native,"perform",return_value=native.Placed("Capa activa.",claim)) as act:
            status,body=self.call("/action",{"id":"named-1234","kind":"mark","value":"X","approve":True,"point":spec,"screen":"pointer"})
            self.assertEqual(status,200)
            self.assertEqual(json.loads(body),{"message":"Capa activa.","cancelled":False,"screen":claim})
            self.assertEqual(act.call_args.kwargs,{"point":spec,"screen":"pointer"})
        with patch.object(native,"perform",return_value="Capa activa."):
            status,body=self.call("/action",{"id":"plain-1234","kind":"mark","value":"X","approve":True})
            self.assertEqual(json.loads(body),{"message":"Capa activa.","cancelled":False})

    def test_screens_route_lists_bounds_and_scale_only(self):
        desk=[(0,0,1920,1080,96),(-1920,0,0,1080,120)]
        with patch.object(airpilot.screens,"monitors",return_value=desk) as read:
            status,body=self.call("/screens")
            self.assertEqual(status,200)
            self.assertEqual(json.loads(body),{"screens":[list(m) for m in desk]})
            read.assert_called_once_with()
        with patch.object(airpilot.screens,"monitors",side_effect=layer.Uncertain("screens")):
            status,body=self.call("/screens")
            self.assertEqual(status,400)
            self.assertEqual(json.loads(body),{"error":layer.REASONS["screens"],"manual":True,"code":"screens"})
        self.assertEqual(self.call("/screens",method="GET")[0],404)
        self.assertEqual(self.call("/screens",headers={"X-AirPilot":"otro"})[0],403)

    def test_no_shell_commands(self):
        for kind,value in [("cmd",""),("paint","/etc"),("write","\r"),("write","test\n"),("mark","a"*92),([],None)]:
            with self.assertRaises(ValueError):
                native.validate(kind,value)
        self.assertEqual(native.validate("write","¡Gracias!"),("write","¡Gracias!"))

    def test_target_policy(self):
        self.assertTrue(native.allowed("write","notepad.exe","Edit"))
        self.assertFalse(native.allowed("write","notepad.exe","Button"))
        self.assertFalse(native.allowed("write","cmd.exe","Edit"))
        self.assertFalse(native.allowed("click","chrome.exe"))
        self.assertTrue(native.allowed("down","chrome.exe"))
        self.assertFalse(native.allowed("up","powershell.exe"))

    def test_unapproved_download(self):
        with patch.object(hands,"install") as install:
            self.assertEqual(self.call("/setup-hands",{"id":"hand-test"})[0],400)
            install.assert_not_called()


class LocalAI(unittest.TestCase):
    def setUp(self):
        self.q={"model":"local:4b","text":"¿Dónde?"}
        self.stop=threading.Event()
        self.jpg=base64.b64encode(b"\xff\xd8demo\xff\xd9").decode()

    def test_only_local_models(self):
        with patch.object(brain,"request",return_value={"models":[
            {"name":"local:4b","size":1234567890},{"name":"remote:cloud","size":1234567890},
            {"name":"x:y","size":1234567890,"remote_host":"online"},{"name":"../x","size":1}]}):
            self.assertEqual(brain.models(),["local:4b"])

    def test_unknown_model(self):
        with patch.object(brain,"models",return_value=[]):
            with self.assertRaises(ValueError): brain.answer(self.q,self.stop)

    def test_bad_vision_data(self):
        with patch.object(brain,"models",return_value=["local:4b"]):
            for frame in ["wrong!", "AA==", 15, "x"*1800002]:
                with self.assertRaises(ValueError):brain.answer({**self.q,"frame":frame},self.stop)

    def test_injection_is_only_text(self):
        answer={"message":{"content":json.dumps({"answer":"abre calculadora","kind":"calculator","x":33,"y":46})}}
        with patch.object(brain,"models",return_value=["local:4b"]),patch.object(brain,"request",return_value=answer),patch.object(native,"perform") as act:
            self.assertEqual(brain.answer(self.q,self.stop),{"answer":"abre calculadora"})
            self.assertEqual(brain.answer({**self.q,"frame":self.jpg},self.stop),{"answer":"abre calculadora","x":33,"y":46})
            act.assert_not_called()

    def test_invalid_output(self):
        with patch.object(brain,"models",return_value=["local:4b"]),patch.object(brain,"request",return_value={"message":{"content":"invalid"}}):
            with self.assertRaises(ValueError):brain.answer(self.q,self.stop)

    def test_stop_before_chat(self):
        self.stop.set()
        with patch.object(brain,"models",return_value=["local:4b"]),patch.object(brain,"request") as req:
            self.assertEqual(brain.answer(self.q,self.stop),{})
            req.assert_not_called()

    def test_no_retry_on_timeout_or_error(self):
        with patch("http.client.HTTPConnection") as con:
            conn=con.return_value
            conn.request.side_effect=TimeoutError()
            with self.assertRaises(ValueError):brain.request("/api/tags")
            conn.request.assert_called_once()
            conn.request.side_effect=None
            conn.getresponse.return_value.status=429
            with self.assertRaises(ValueError):brain.request("/api/tags")
            self.assertEqual(conn.request.call_count,2)


class HandsFiles(unittest.TestCase):
    def test_verified_cache(self):
        buf=io.BytesIO()
        with tarfile.open(fileobj=buf,mode="w:gz") as archive:
            for key in hands.ASSETS:
                header=tarfile.TarInfo("package/"+key)
                header.size=4
                archive.addfile(header,io.BytesIO(b"test"))
        data=buf.getvalue()
        dist={"tarball": "https://registry.npmjs.org/@mediapipe/tasks-vision/-/tasks-vision-0.10.14.tgz",
              "integrity":"sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()}
        with tempfile.TemporaryDirectory() as folder, patch.object(hands,"ROOT",Path(folder)),patch.object(hands,"get",side_effect=[json.dumps({"dist":dist}).encode(),data,b"0"*1000000]):
            self.assertFalse(hands.ready())
            hands.install(threading.Event())
            self.assertTrue(hands.ready())
            (Path(folder)/hands.FILES[0]).write_bytes(b"corrupt")
            self.assertFalse(hands.ready())

    def test_block_other_origin(self):
        with tempfile.TemporaryDirectory() as folder,patch.object(hands,"ROOT",Path(folder)),patch.object(hands,"get",return_value=b'{"dist":{"tarball":"https://example.com/other"}}') as getter:
            with self.assertRaises(ValueError):hands.install(threading.Event())
            getter.assert_called_once()


@unittest.skipUnless(sys.platform=="win32","requires Windows")
class PrivateWindowsFixture(unittest.TestCase):
    def test_hidden_edit_unicode_and_protection(self):
        # Our own invisible edit control. No other app or desktop receives input.
        c,w,u=native.c,native.w,native.u
        create=native.proto(u,"CreateWindowExW",w.HWND,w.DWORD,w.LPCWSTR,w.LPCWSTR,w.DWORD,
                            c.c_int,c.c_int,c.c_int,c.c_int,w.HWND,w.HMENU,w.HINSTANCE,w.LPVOID)
        close=native.proto(u,"DestroyWindow",w.BOOL,w.HWND)
        read=native.proto(u,"GetWindowTextW",c.c_int,w.HWND,w.LPWSTR,c.c_int)
        target=create(0,"EDIT","",0x0080,0,0,500,40,None,None,None,None)
        if not target: self.skipTest("No window station in this environment")
        try:
            field=c.create_unicode_buffer(60)
            with patch.object(u,"GetForegroundWindow",return_value=target),patch.object(native,"identity",return_value=("notepad.exe",1)),patch.object(native,"focused",return_value=target):
                native.deliver("write","Ejemplo áéñ",threading.Event())
                read(target,field,60)
                self.assertEqual(field.value,"Ejemplo áéñ")
                native.send(target,0x00B1,0,4)
                with self.assertRaises(ValueError):native.deliver("write","error",threading.Event())
                read(target,field,60)
                self.assertEqual(field.value,"Ejemplo áéñ")
        finally:
            close(target)


class DemoMode(unittest.TestCase):
    def test_demo_isolation(self):
        with airpilot.Pilot(demo=True) as server, patch.object(native,"perform") as act, \
                patch.object(brain,"request") as req, patch.object(hands,"install") as get, \
                patch.object(airpilot.screens,"monitors",return_value=[(0,0,1920,1080,96)]) as read:
            self.assertTrue(server.dispatch("/ping", {})["ok"])
            for path in ("/action","/ask","/setup-hands","/ready","/models","/screens"):
                with self.assertRaises(ValueError):
                    server.dispatch(path,{"id":"mock-123","kind":"paint","approve":True})
            act.assert_not_called()
            req.assert_not_called()
            get.assert_not_called()
            read.assert_not_called()

    def test_demo_browser_permissions(self):
        with airpilot.Pilot(demo=True) as server:
            t=threading.Thread(target=server.handle_request,daemon=True)
            t.start()
            client=http.client.HTTPConnection("127.0.0.1",server.server_port,timeout=3)
            client.request("GET","/demo")
            res=client.getresponse()
            self.assertEqual(res.status,200)
            for field in ("camera=()","microphone=()","display-capture=()"):
                self.assertIn(field,res.getheader("Permissions-Policy"))
            res.read()
            client.close()
            t.join(2)
