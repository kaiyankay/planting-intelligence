"""Minimal Chrome DevTools Protocol client (standard library only): launch headless Chrome, evaluate JS, take screenshots.

Migrated from kaiyankay/Generative-Planting @ 9b63bd6 (tools/knowledge/cdp.py, MIT); added: GPU flag, real mouse and
keyboard input, viewport resize, console error capture.

    with Chrome(width=1440, height=900) as c:
        c.goto(url); c.wait_for("document.documentElement.dataset.ready === '1'")
        c.eval("1 + 1"); c.screenshot("out.png")
"""
import base64, json, os, shutil, socket, struct, subprocess, tempfile, time, urllib.request

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


class WS:
    def __init__(self, url):
        assert url.startswith("ws://")
        hostport, path = url[5:].split("/", 1)
        host, port = hostport.split(":")
        self.s = socket.create_connection((host, int(port)), timeout=120)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n"
                        f"Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n").encode())
        buf = b""
        while b"\r\n\r\n" not in buf: buf += self.s.recv(4096)
        if b" 101 " not in buf.split(b"\r\n")[0]: raise RuntimeError("websocket upgrade failed: " + buf[:200].decode("latin1"))
        self.rest = buf.split(b"\r\n\r\n", 1)[1]

    def send(self, text):
        data = text.encode(); mask = os.urandom(4); n = len(data)
        head = bytes([0x81]) + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack(">H", n) if n < 65536 else bytes([0x80 | 127]) + struct.pack(">Q", n))
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _read(self, n):
        while len(self.rest) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk: raise RuntimeError("websocket closed")
            self.rest += chunk
        out, self.rest = self.rest[:n], self.rest[n:]
        return out

    def recv(self):
        msg = b""
        while True:
            b0, b1 = self._read(2)
            n = b1 & 0x7F
            if n == 126: n = struct.unpack(">H", self._read(2))[0]
            elif n == 127: n = struct.unpack(">Q", self._read(8))[0]
            payload = self._read(n); op = b0 & 0x0F
            if op == 8: raise RuntimeError("websocket closed by peer")
            if op in (0, 1, 2): msg += payload
            if b0 & 0x80 and op in (0, 1, 2): return msg.decode()


class Chrome:
    def __init__(self, width=1440, height=900, scale=1, gpu="metal"):
        self.width, self.height, self.scale, self.gpu = width, height, scale, gpu
        self.errors = []

    def __enter__(self):
        self.prof = tempfile.mkdtemp()
        self.p = subprocess.Popen([CHROME, "--headless=new", "--remote-debugging-port=0", f"--user-data-dir={self.prof}", f"--window-size={self.width},{self.height}",
                                   "--no-first-run", "--no-default-browser-check", "--hide-scrollbars",
                                   *(["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] if self.gpu == "swiftshader" else [f"--use-angle={self.gpu}"]), "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        port_file = os.path.join(self.prof, "DevToolsActivePort")
        for _ in range(200):
            if os.path.exists(port_file) and open(port_file).read().strip(): break
            time.sleep(0.05)
        port = open(port_file).read().split()[0]
        for _ in range(100):
            try:
                tabs = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json")); page = next(t for t in tabs if t["type"] == "page"); break
            except Exception: time.sleep(0.1)
        self.ws = WS(page["webSocketDebuggerUrl"]); self.n = 0
        self.call("Page.enable"); self.call("Runtime.enable")
        self.call("Emulation.setDeviceMetricsOverride", width=self.width, height=self.height, deviceScaleFactor=self.scale, mobile=False)
        return self

    def __exit__(self, *a):
        try: self.p.terminate(); self.p.wait(10)
        except Exception: self.p.kill()
        shutil.rmtree(self.prof, ignore_errors=True)

    def call(self, method, **params):
        self.n += 1; mid = self.n
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("method") == "Runtime.exceptionThrown":
                self.errors.append(json.dumps(m["params"]["exceptionDetails"])[:400])
            elif m.get("method") == "Runtime.consoleAPICalled" and m["params"]["type"] in ("error", "warning"):
                self.errors.append(m["params"]["type"] + ": " + " ".join(str(a.get("value", a.get("description", ""))) for a in m["params"]["args"])[:400])
            if m.get("id") == mid:
                if "error" in m: raise RuntimeError(f"{method}: {m['error']}")
                return m.get("result", {})

    def goto(self, url):
        self.call("Page.navigate", url=url)

    def eval(self, expr, await_promise=True):
        r = self.call("Runtime.evaluate", expression=expr, awaitPromise=await_promise, returnByValue=True)
        if "exceptionDetails" in r: raise RuntimeError(json.dumps(r["exceptionDetails"])[:600])
        return r["result"].get("value")

    def wait_for(self, expr, timeout=120, every=0.25):
        t = time.time()
        while time.time() - t < timeout:
            try:
                if self.eval(expr): return True
            except RuntimeError: pass
            time.sleep(every)
        raise TimeoutError(expr)

    def screenshot(self, path):
        data = self.call("Page.captureScreenshot", format="png")["data"]
        with open(path, "wb") as f: f.write(base64.b64decode(data))

    def resize(self, width, height, scale=None):
        self.width, self.height = width, height
        if scale: self.scale = scale
        self.call("Emulation.setDeviceMetricsOverride", width=width, height=height, deviceScaleFactor=self.scale, mobile=False)

    # real input events (not synthetic DOM events)
    def mouse(self, kind, x, y, button="none", buttons=0, clicks=0, modifiers=0, **kw):
        self.call("Input.dispatchMouseEvent", type=kind, x=x, y=y, button=button, buttons=buttons, clickCount=clicks, modifiers=modifiers, **kw)

    def click(self, x, y, shift=False):
        m = 8 if shift else 0
        self.mouse("mouseMoved", x, y, modifiers=m)
        self.mouse("mousePressed", x, y, button="left", buttons=1, clicks=1, modifiers=m)
        self.mouse("mouseReleased", x, y, button="left", buttons=0, clicks=1, modifiers=m)

    def drag(self, x0, y0, x1, y1, steps=12, button="left"):
        b = {"left": 1, "right": 2, "middle": 4}[button]
        self.mouse("mouseMoved", x0, y0)
        self.mouse("mousePressed", x0, y0, button=button, buttons=b, clicks=1)
        for i in range(1, steps + 1):
            self.mouse("mouseMoved", x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, button=button, buttons=b)
        self.mouse("mouseReleased", x1, y1, button=button, buttons=0, clicks=1)

    def wheel(self, x, y, dy):
        self.mouse("mouseWheel", x, y, deltaX=0, deltaY=dy)

    def key(self, key, code=None, vk=0, modifiers=0):
        """modifiers: 1 Alt, 2 Ctrl, 4 Meta, 8 Shift (a key pressed with Ctrl or Meta types no text)"""
        for t in ("keyDown", "keyUp"):
            self.call("Input.dispatchKeyEvent", type=t, key=key, code=code or key, windowsVirtualKeyCode=vk, modifiers=modifiers,
                      text=key if t == "keyDown" and len(key) == 1 and not modifiers & 6 else "")

    def set_files(self, selector, paths):
        """choose files in an <input type=file> (what a person does in the file dialog)"""
        r = self.call("Runtime.evaluate", expression=f"document.querySelector({json.dumps(selector)})")
        self.call("DOM.setFileInputFiles", files=list(paths), objectId=r["result"]["objectId"])

    def allow_downloads(self, folder):
        self.call("Browser.setDownloadBehavior", behavior="allow", downloadPath=folder)

    def path(self, points, steps=6, button="left"):
        """press at the first point, move through the others, release at the last (a drawn stroke)"""
        b = {"left": 1, "right": 2, "middle": 4}[button]; x0, y0 = points[0]
        self.mouse("mouseMoved", x0, y0); self.mouse("mousePressed", x0, y0, button=button, buttons=b, clicks=1)
        for (ax, ay), (bx, by) in zip(points, points[1:]):
            for i in range(1, steps + 1):
                self.mouse("mouseMoved", ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps, button=button, buttons=b)
        self.mouse("mouseReleased", points[-1][0], points[-1][1], button=button, buttons=0, clicks=1)
