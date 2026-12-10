"""Phase 02.2 journeys through the running app: real mouse, wheel and keyboard input in headless Chrome (CDP).

    .venv/bin/python tools/phase02_2/e2e.py            # writes docs/phase-02-2/qa/e2e.json, qa/e2e/*.png, qa/recordings/*.webp
    GP_ONLY=3 .venv/bin/python tools/phase02_2/e2e.py  # one journey (or "2,3"); e2e.json is then left as it is

OFFLINE. This phase prepares an AI connection and makes no request to any model or vendor. The run proves it: every
network request of every page is recorded through the DevTools protocol and the run fails if one goes to a host other
than 127.0.0.1, if one is not a GET, or if one has /turn in its address. No key and no .env file is looked for or read.

Seven journeys, each step with what is done, what is expected and what was observed. Pointer positions are computed from
model coordinates and then sent as real input events; text is typed key by key. The page's own hooks (GP.design.*) are
used to read results and to find where to click, never to perform the action under test, except where a step says so
(a <select> is set through the DOM with a change event; the legacy setStep('overlay') call is itself the thing tested).

Journey 6 is a TEST HARNESS: the proposal interface is driven by FIXTURES, replies written by hand and attached through
GP.design.ai.attachFixture on a page opened with ?harness=fixture. A fixture is not AI output and no model is involved.
Its pictures are named fixture-*.png and carry a strip that says so, below the untouched picture of the page.

The recordings are the frames the browser showed while the input was being sent (animated WebP).
"""
import base64, io, json, math, os, sys, tempfile, threading, time
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

OUT = os.path.join(ROOT, "docs", "phase-02-2", "qa"); SHOTS = os.path.join(OUT, "e2e"); RECS = os.path.join(OUT, "recordings")
READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"
PORT = 8858; HOST = "127.0.0.1"; ONLY = os.environ.get("GP_ONLY")
SOIL = ["soilMoisture", "soilPH", "soilCharacteristics.texture", "soilCharacteristics.drainage", "soilCharacteristics.effectiveDepthM"]
PANELS = ["#work", "#dinspect", "#aibar", "#modes", "#flow", "#views", "#tools", "#title"]
FIXTURE_STRIP = "TEST FIXTURE - replies written by hand for this test - NOT AI output, no model involved   (strip added by the test harness)"
KEYS = {" ": ("Space", 32), "[": ("BracketLeft", 219), "]": ("BracketRight", 221), ".": ("Period", 190), ",": ("Comma", 188), ";": ("Semicolon", 186), ":": ("Semicolon", 186), "-": ("Minus", 189), "'": ("Quote", 222), "/": ("Slash", 191)}
q = json.dumps


class NetChrome(Chrome):
    """The CDP client of tools/lib/cdp.py, which also keeps every network request the page makes (Network domain)."""

    def __init__(self, *a, **k):
        super().__init__(*a, **k); self.net = []; self.status = {}; self.sockets = []; self.tag = "start"

    def call(self, method, **params):
        self.n += 1; mid = self.n
        self.ws.send(json.dumps({"id": mid, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv()); ev = m.get("method")
            if ev == "Runtime.exceptionThrown": self.errors.append(json.dumps(m["params"]["exceptionDetails"])[:400])
            elif ev == "Runtime.consoleAPICalled" and m["params"]["type"] in ("error", "warning"):
                self.errors.append(m["params"]["type"] + ": " + " ".join(str(a.get("value", a.get("description", ""))) for a in m["params"]["args"])[:400])
            elif ev == "Network.requestWillBeSent":
                r = m["params"]["request"]; self.net.append({"id": m["params"]["requestId"], "url": r["url"], "method": r["method"], "type": m["params"].get("type"), "journey": self.tag})
            elif ev == "Network.responseReceived": self.status[m["params"]["requestId"]] = m["params"]["response"]["status"]
            elif ev == "Network.webSocketCreated": self.sockets.append(m["params"]["url"])
            if m.get("id") == mid:
                if "error" in m: raise RuntimeError(f"{method}: {m['error']}")
                return m.get("result", {})


def stamp(im):
    """the picture of the page, untouched, with a strip below it that says it shows a test fixture"""
    out = Image.new("RGB", (im.width, im.height + 24), (255, 255, 255)); out.paste(im, (0, 0)); g = ImageDraw.Draw(out)
    g.rectangle([0, im.height, im.width, im.height + 24], fill=(154, 67, 48))
    try: font = ImageFont.load_default(13)
    except TypeError: font = ImageFont.load_default()
    g.text((8, im.height + 4), FIXTURE_STRIP if im.width > 900 else "TEST FIXTURE - hand-written replies - NOT AI output", fill=(255, 255, 255), font=font); return out


def main():
    for d in (SHOTS, RECS):
        os.makedirs(d, exist_ok=True)
        if not ONLY:
            for f in os.listdir(d):
                if f.endswith((".png", ".webp")): os.remove(os.path.join(d, f))
    srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://{HOST}:{PORT}/index.html"
    FX = json.load(open(os.path.join(ROOT, "tests", "fixtures", "assistant22-turns.json")))
    DEMO = os.path.join(ROOT, "docs", "phase-02-1", "demo", "main-mall-demo-context.json")
    log = {"runner": "headless Chrome over CDP (ANGLE Metal); real mouse, wheel and keyboard events; one browser profile; static server tools/serve.py on 127.0.0.1 (no AI backend)",
           "offline": "No request to any model or vendor is made. Every request of every page is recorded (CDP Network domain) and checked in step 5.6.",
           "fixtureNote": "Journey 6 uses hand-written FIXTURES (tests/fixtures/assistant22-turns.json and four more written in this harness), attached through the test-only hook GP.design.ai.attachFixture on a page opened with ?harness=fixture. They are scripted replies, not AI output; no model is involved and nothing leaves the page. Its pictures are named fixture-*.png and its recording 6-fixture-proposal.webp; each carries the bar's own label 'Test fixture · not AI' and a strip added below the picture.",
           "started": time.strftime("%Y-%m-%d %H:%M:%S"), "viewport": [1440, 900], "journeys": {}, "steps": []}
    t_run = time.time()
    with NetChrome(1440, 900, 1) as c:
        c.call("Network.enable")
        J = lambda e: json.loads(c.eval(f"JSON.stringify(({e}) ?? null)"))       # noqa: E731
        ui = lambda: J("GP.design.ui.state()")                                    # noqa: E731
        ai = lambda: J("GP.design.ai.state()")                                    # noqa: E731
        view = lambda: J("GP.view.state()")                                       # noqa: E731
        cam = lambda: J("GP.view.camera()")                                       # noqa: E731
        same = lambda a, b: all(abs(a[k] - b[k]) < 1e-6 for k in ("x", "y", "zoom", "az", "el"))  # noqa: E731
        beds = lambda: J("GP.design.getBeds().map((b) => ({ id: b.bedId, name: b.name, area: b.areaM2, rev: b.revision, parts: b.geometry.coordinates.length, lawns: b.frameworkIds }))")  # noqa: E731
        undo_n = lambda: J("GP.design.workspace.undoStack.length")                # noqa: E731
        recs_n = lambda: J("GP.design.workspace.scenario.records.filter((r) => r.level === 'user').length")  # noqa: E731
        known = lambda ids="'all'": J(f"Object.fromEntries(Object.entries(GP.design.coverage({ids}).layers).map(([k, v]) => [k, v.knownFraction]))")  # noqa: E731
        rows = lambda: J("Object.fromEntries([...document.querySelectorAll('#dinspect li.frow[data-field]')].map((e) => [e.dataset.field, e.dataset.state]))")  # noqa: E731
        chips = lambda: J("[...document.querySelectorAll('#aibar [data-ai-context] [data-chip]')].map((e) => [e.dataset.chip, e.textContent.replace(/\\s+/g, ' ').trim()])")  # noqa: E731
        legend = lambda: J("GP.design.getClassLegend('all').classes.map((k) => [k.classId, k.classKey])")  # noqa: E731
        settle = lambda t=0.25: (c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"), time.sleep(t))  # noqa: E731
        frames = None; pages = []; cur = {"q": None, "journey": None}

        def overlay(bed_id):
            return J(f"(() => {{ const o = GP.design.getBedOverlay({q(bed_id)}, {{ fragments: false }}); return {{ areaM2: o.areaM2, classCount: o.classCount, closed: o.closure.closed, differenceM2: o.closure.differenceM2, byClass: o.byClass.map((k) => [k.classId, k.label, k.areaM2]), sumM2: o.byClass.reduce((a, k) => a + k.areaM2, 0), rule: o.ruleVersion }}; }})()")

        # ---------------------------------------------------------------- pictures and recordings
        def snap():
            if frames is not None:
                im = Image.open(io.BytesIO(base64.b64decode(c.call("Page.captureScreenshot", format="jpeg", quality=72)["data"]))).convert("RGB"); frames.append(im.resize((im.width * 2 // 3, im.height * 2 // 3), Image.LANCZOS))

        def record():
            nonlocal frames; frames = []

        def save_recording(name, ms=420, fixture=False):
            nonlocal frames; fr = frames or []; frames = None
            if fr:
                w, h = fr[0].size      # a journey that resizes the window keeps one frame size: a smaller window is shown in proportion, centred on grey
                def boxed(f):
                    if f.size == (w, h): return f
                    k = min(w / f.width, h / f.height); g = f.resize((max(1, round(f.width * k)), max(1, round(f.height * k))), Image.LANCZOS); out = Image.new("RGB", (w, h), (226, 226, 222)); out.paste(g, ((w - g.width) // 2, (h - g.height) // 2)); return out
                fr = [boxed(f) for f in fr]
                if fixture: fr = [stamp(f) for f in fr]
                fr[0].save(os.path.join(RECS, name + ".webp"), save_all=True, append_images=fr[1:] + [fr[-1]] * 3, duration=ms, loop=0, quality=60, method=4)
            return len(fr)

        def shot(name): c.screenshot(os.path.join(SHOTS, name + ".png")); return "e2e/" + name + ".png"

        def fx_shot(name):               # a picture of the fixture journey: refused unless the bar itself says "fixture"
            lab = text("#aibar [data-ai-label]") or ""
            if "fixture" not in lab.lower() or not visible("#aibar [data-ai-label]"): raise RuntimeError("the fixture label is not visible in the bar: " + repr(lab))
            im = Image.open(io.BytesIO(base64.b64decode(c.call("Page.captureScreenshot", format="png")["data"]))).convert("RGB"); stamp(im).save(os.path.join(SHOTS, "fixture-" + name + ".png")); return "e2e/fixture-" + name + ".png"

        # ---------------------------------------------------------------- the page
        def close_page():                # what the page that is being left counted: turns sent, health probes
            if cur["q"] is not None:
                try: s = J("window.GP && GP.design && GP.design.ai ? (({ requests, probes, backend, live }) => ({ requests, probes, backend, live }))(GP.design.ai.state()) : null")
                except Exception: s = None  # noqa: BLE001
                if s: pages.append({"journey": cur["journey"], "query": cur["q"], "harness": "harness=fixture" in cur["q"], **s})
            cur["q"] = None

        def load(query="", size=(1440, 900)):
            close_page(); c.resize(size[0], size[1], 1); c.goto(base + "?" + query + ("&" if query else "") + "motion=0"); c.wait_for(READY, timeout=90); settle(0.5); cur["q"] = query; cur["journey"] = c.tag

        def rect(sel):
            return J(f"(() => {{ const e = document.querySelector({q(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height, r.left, r.top]; }})()")

        def has(sel): return bool(J(f"!!document.querySelector({q(sel)})"))
        def text(sel): return J(f"(() => {{ const e = document.querySelector({q(sel)}); return e ? e.innerText : null; }})()")
        def attr(sel, name): return J(f"(() => {{ const e = document.querySelector({q(sel)}); return e ? e.getAttribute({q(name)}) : null; }})()")
        def prop(sel, name): return J(f"(() => {{ const e = document.querySelector({q(sel)}); return e ? e[{q(name)}] : null; }})()")
        def visible(sel):
            return bool(J(f"(() => {{ const e = document.querySelector({q(sel)}); if (!e || e.closest('[hidden]')) return false; const r = e.getBoundingClientRect(), s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; }})()"))

        def reach(sel):                  # can a pointer get at it: its centre is in the window and nothing lies over it
            return J(f"""(() => {{ let e = document.querySelector({q(sel)}); if (!e) return {{ ok: false, why: 'no such element' }};
                if (e.tagName === 'INPUT' && e.getBoundingClientRect().width < 2 && e.closest('label')) e = e.closest('label');
                const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, box = [r.left, r.top, r.right, r.bottom].map(Math.round);
                if (e.closest('[hidden]') || r.width < 1 || r.height < 1) return {{ ok: false, why: 'not shown', box }};
                if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return {{ ok: false, why: 'outside the window', box }};
                const t = document.elementFromPoint(x, y), ok = !!t && (t === e || e.contains(t));
                return {{ ok, x, y, box, ...(ok ? {{}} : {{ why: 'covered by ' + (t ? (t.id ? '#' + t.id : t.tagName.toLowerCase() + (t.className && t.className.baseVal === undefined ? '.' + String(t.className).split(' ')[0] : '')) + (t.closest('[id]') ? ' in #' + t.closest('[id]').id : '') : 'nothing') }}) }}; }})()""")

        def tap(sel, t=0.2):             # a real click on the middle of an element, refused when a person could not click it
            c.eval(f"(() => {{ const e = document.querySelector({q(sel)}); if (e) e.scrollIntoView({{ block: 'nearest' }}); }})()"); r = reach(sel)
            if not r["ok"]: raise RuntimeError(f"cannot click {sel}: {r.get('why')} {r.get('box', '')}")
            c.click(r["x"], r["y"]); settle(t); snap()

        lost = []                        # clicks on a control of the command bar that did nothing
        def bar_tap(sel, done, t=0.3):   # ONE real click on a control of the command bar; `done` says whether it took effect. The step that asks for it wants 1.
            tap(sel, t)                  # When the click did nothing, the journey still has to go on, so it is tried again and what was needed is reported:
            if done(): return 1          #   1 the click worked   2 a second click worked   3 it worked only after the bar's text box had been clicked first   0 never
            time.sleep(0.25)
            if done(): return 1
            lost.append([cur_step[0], sel]); tap(sel, t); time.sleep(0.1)
            if done(): return 2
            tap("#aibar textarea[data-ai-input]", 0.15); tap(sel, t); time.sleep(0.1); return 3 if done() else 0
        def clear_selection():           # Escape on the page (not in a text field) lets go of the bed, then of the selected lawns
            c.eval("document.activeElement && document.activeElement.blur && document.activeElement.blur()")
            for _i in range(4):
                if view()["sel"] == [] and ui()["selBed"] is None: break
                esc()
            return view()["sel"]

        def choose(sel, value):          # a <select> is set through the DOM with a change event (the native list is not part of the page)
            c.eval(f"(() => {{ const e = document.querySelector({q(sel)}); e.value = {q(value)}; e.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()"); settle(0.2); snap()

        def key(k, code=None, vk=0, mod=0, t=0.2): c.key(k, code or k, vk, modifiers=mod); settle(t); snap()
        def enter(t=0.3): key("Enter", "Enter", 13, t=t)
        def esc(): key("Escape", "Escape", 27)
        def type_keys(s, t=0.15):        # one real key press per character
            for ch in s:
                code, vk = (("Key" + ch.upper(), ord(ch.upper())) if ch.isalpha() else ("Digit" + ch, ord(ch)) if ch.isdigit() else KEYS.get(ch, ("", 0)))
                c.key(ch, code, vk, modifiers=8 if ch.isupper() else 0)
            settle(t); snap()
        def select_all():                # Cmd+A in the focused text field
            c.call("Input.dispatchKeyEvent", type="keyDown", key="a", code="KeyA", windowsVirtualKeyCode=65, modifiers=4, commands=["selectAll"]); c.call("Input.dispatchKeyEvent", type="keyUp", key="a", code="KeyA", windowsVirtualKeyCode=65, modifiers=4)

        # ---------------------------------------------------------------- model -> screen
        def S(x, y): return J(f"GP.view.screenOf({x}, {y})")
        def P(u, v): return J(f"GP.view.screenOf(...GP.site.xy({u}, {v}))")
        def uv(x, y): return J(f"GP.site.uv({x}, {y})")
        def top_at(x, y): return J(f"(() => {{ const e = document.elementFromPoint({x}, {y}); return e ? (e.id || e.tagName.toLowerCase()) : null; }})()")
        def deep(cid, R=4.0):            # a point well inside a lawn: the whole cell with the most whole cells of that lawn within R metres (free of beds)
            p = J(f"""(() => {{ const ws = GP.design.workspace, cs = ws.grid.inFrameworks([{q(cid)}]).filter((k) => k.coverage > 0.999); let best = null, bn = -1;
                for (const a of cs) {{ if (ws.beds.some((b) => {{ const [x0, y0, x1, y1] = GP.design.ui.bbox(b.bedId); return a.centre[0] > x0 - 2 && a.centre[0] < x1 + 2 && a.centre[1] > y0 - 2 && a.centre[1] < y1 + 2; }})) continue;
                  let n = 0; for (const b of cs) if (Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]) <= {R}) n++; if (n > bn) {{ bn = n; best = a; }} }}
                return best ? [best.centre[0], best.centre[1]] : null; }})()""")
            if not p: raise RuntimeError("no free place on " + cid)
            return p
        def on_drawing(pts):
            for (x, y) in pts:
                t = top_at(x, y)
                if t != "c3d": raise RuntimeError(f"the point ({round(x)}, {round(y)}) is under {t}, not on the drawing")
        def click_ground(pt, shift=False, t=0.35):
            s = S(pt[0], pt[1]); on_drawing([s]); c.click(s[0], s[1], shift=shift); settle(t); snap(); return s
        def click_lawn(cid, R=3.0, shift=False): return click_ground(deep(cid, R), shift)
        def loop(cx, cy, r, n=22, squash=1.0): return [S(cx + r * math.cos(t / n * 2 * math.pi), cy + r * squash * math.sin(t / n * 2 * math.pi)) for t in range(n + 1)]
        def stroke(pts, steps=3):        # a drawn stroke: press at the first point, move through the others (frames are captured on the way)
            on_drawing([pts[0], pts[len(pts) // 2]]); x0, y0 = pts[0]; c.mouse("mouseMoved", x0, y0); c.mouse("mousePressed", x0, y0, button="left", buttons=1, clicks=1); k = 0
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                for i in range(1, steps + 1): c.mouse("mouseMoved", ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps, button="left", buttons=1)
                k += 1
                if frames is not None and k % 5 == 0: snap()
            return pts[-1]
        def release(p): c.mouse("mouseReleased", p[0], p[1], button="left", buttons=0, clicks=1); settle(0.35); snap()
        def draw(pts, steps=3): release(stroke(pts, steps))
        def polygon(corners):            # screen points: one click per corner, Enter closes
            on_drawing(corners)
            for (x, y) in corners: c.mouse("mouseMoved", x, y); c.click(x, y); settle(0.12)
            snap(); enter(0.35)
        def rect_uv(u0, v0, u1, v1): return [P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1)]
        def rect_at(pt, du, dv): u, v = uv(pt[0], pt[1]); return rect_uv(u - du, v - dv, u + du, v + dv)
        def overlaps():                  # which of the floating panels lie over one another right now
            return J(f"""(() => {{ const box = []; for (const s of {q(PANELS)}) {{ const e = document.querySelector(s); if (!e || e.hidden) continue; const st = getComputedStyle(e); if (st.display === 'none' || st.visibility === 'hidden') continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; box.push([s, r.left, r.top, r.right, r.bottom]); }}
                const hit = []; for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) {{ const a = box[i], b = box[j], w = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), h = Math.min(a[4], b[4]) - Math.max(a[2], b[2]); if (w > 0.5 && h > 0.5) hit.push([a[0], b[0], Math.round(w) + ' x ' + Math.round(h) + ' px']); }}
                return {{ shown: box.map((b) => [b[0], ...b.slice(1).map(Math.round)]), hit }}; }})()""")
        def fit_report(): r = J("GP.design.camera.report()"); return {k: r[k] for k in ("target", "screenBox", "safeRect", "inside", "coveredBy", "zoomPxPerM")} if r else None

        # ---------------------------------------------------------------- fixtures (journey 6 only): scripted replies, never a model
        def fill(replies, m):
            s = json.dumps(replies)
            for k, v in m.items(): s = s.replace(json.dumps(k), json.dumps(v))
            return json.loads(s)
        def attach(name, replies):
            return J(f"""(() => {{ const replies = {json.dumps(replies)}; window.__fx = window.__fx || {{ log: [] }}; let i = 0;
                return GP.design.ai.attachFixture({q(name)}, async (body) => {{ window.__fx.log.push(JSON.parse(JSON.stringify(body))); return JSON.parse(JSON.stringify(replies[Math.min(i++, replies.length - 1)])); }}); }})()""")
        def say(words, t=0.3):           # click the box of the command bar, type with real keys, press Enter, wait until the turn has ended
            tap("#aibar textarea[data-ai-input]", 0.1); type_keys(words); st = ui(); enter(0.1)
            c.wait_for("!GP.design.ai.session.busy", timeout=20); settle(t); snap(); return st
        def card():
            return J("""(() => { const e = document.querySelector('#aibar [data-ai-proposal]'); if (!e || e.closest('[hidden]')) return null; const p = GP.design.ai.state().proposal, g = GP.design.ai.session.proposal.delta ? GP.design.ai.session.proposal.delta.geometry : null;
                return { id: e.dataset.aiProposal, ok: e.dataset.ok, scopeOk: e.dataset.scopeOk, fixture: e.querySelector('[data-fixture]') ? e.querySelector('[data-fixture]').innerText : null, summary: e.querySelector('[data-proposal-summary]').innerText, apply: !!e.querySelector('[data-ai-apply]'), applyScope: !!e.querySelector('[data-ai-apply-scope]'), discard: !!e.querySelector('[data-ai-discard]'), mismatch: e.querySelector('[data-scope-mismatch]') ? e.querySelector('[data-scope-mismatch]').innerText : null, error: e.querySelector('[data-proposal-error]') ? [e.querySelector('[data-proposal-error]').dataset.proposalError, e.querySelector('[data-proposal-error]').innerText] : null,
                  operations: p.operations, areaDeltaM2: p.delta ? p.delta.bedsAreaDeltaM2 : null, records: p.delta ? p.delta.records.map((r) => ({ values: r.values, cells: r.cells })) : null, rounds: p.rounds, drawn: g ? { existing: g.existing.length, proposed: g.proposed.length, added: g.added.length, removed: g.removed.length, records: g.records.length } : null }; })()""")

        # ---------------------------------------------------------------- steps and journeys
        cur_step = [None]
        def step(sid, action, expected):
            def deco(fn):
                t = time.time(); cur_step[0] = sid
                try:
                    ob = fn()
                    if isinstance(ob, dict): ok = bool(ob.pop("ok", False))
                    else: ok = bool(ob); ob = {"value": ob}
                except Exception as e:  # noqa: BLE001
                    ob = {"error": f"{type(e).__name__}: {str(e)[:700]}"}; ok = False
                rec = {"id": sid, "journey": sid.split(".")[0], "action": action, "expected": expected, "observed": ob, "ok": ok, "seconds": round(time.time() - t, 2)}
                log["steps"].append(rec); print(("PASS " if ok else "FAIL ") + f"{sid:<5} {action}" + ("" if ok else "\n        -> " + json.dumps(ob)[:1400]), flush=True); return ok
            return deco

        want = lambda j: not ONLY or j in ONLY.split(",")  # noqa: E731
        def journey(n, title, **meta):
            def deco(fn):
                if not want(n): return
                c.tag = n; t = time.time(); print(f"\n== {n}. {title}", flush=True); extra = {}
                try: extra = fn() or {}
                except Exception as e:  # noqa: BLE001
                    log["steps"].append({"id": n + ".x", "journey": n, "action": "the journey stopped before its end", "expected": "every step runs", "observed": {"error": f"{type(e).__name__}: {str(e)[:700]}"}, "ok": False, "seconds": 0}); print("FAIL " + n + ".x the journey stopped: " + str(e)[:500], flush=True)
                log["journeys"][n] = {"title": title, **meta, **extra, "seconds": round(time.time() - t, 1)}
            return deco

        # ================================================================ 1. the workflow: stages, the two modes, the earlier Overlay routes
        @journey("1", "Workflow: project stages, Conditions and Beds in either order, the earlier Overlay routes")
        def _():
            load("store=0"); record()

            # Phase 03.2 changed the expectation of steps 1.1–1.3: stage 03 (Intention & Mix) now exists and is a button; only 04 (Composition) is still named without being a link.
            @step("1.1", "open the page with nothing stored", "Site Setup; the stage navigation names four stages; 01–03 are buttons, 04 is plain text marked aria-disabled (no button, no link, not in the tab order); no mode tabs in Site Setup")
            def _():
                snap(); pic = shot("1-01-site-setup"); u = ui()
                flow = J("[...document.querySelectorAll('#flow > *')].map((e) => ({ tag: e.tagName, stage: e.dataset.stage, ariaDisabled: e.getAttribute('aria-disabled'), tabIndex: e.tabIndex, current: e.getAttribute('aria-current'), text: e.innerText.replace(/\\s+/g, ' ').trim() }))")
                ok = (u["step"] == "site" and [f["stage"] for f in flow] == ["site", "spatial", "mix", "composition"] and all(f["tag"] == "BUTTON" and f["ariaDisabled"] is None for f in flow)
                      and flow[0]["current"] == "step" and not visible("#modes") and not visible("#work") and not visible("#dinspect"))
                return {"ok": ok, "step": u["step"], "stages": flow, "modeTabsShown": visible("#modes"), "picture": pic}

            @step("1.2", "press Tab 70 times from the top of the page", "the keyboard reaches all four stages: Site Setup, Spatial Design, Intention & Mix and Composition (Phase 04 opened stage 04)")
            def _():
                c.eval("document.activeElement && document.activeElement.blur && document.activeElement.blur()"); seen = []
                for _i in range(70):
                    c.key("Tab", "Tab", 9); seen.append(J("(() => { const e = document.activeElement; return !e || e === document.body ? 'body' : e.dataset.stage ? 'stage:' + e.dataset.stage : e.id ? '#' + e.id : e.tagName.toLowerCase(); })()"))
                c.eval("document.activeElement && document.activeElement.blur && document.activeElement.blur()"); st = [s for s in seen if s.startswith("stage:")]
                return {"ok": "stage:site" in st and "stage:spatial" in st and "stage:mix" in st and "stage:composition" in st, "stagesFocused": sorted(set(st)), "distinctStops": len(set(seen))}

            @step("1.3", "click 04 Composition, then 01 Site Setup in its bar", "stage 04 opens (it is exercised by tools/phase04/e2e.py) and going back restores the Site step, its view and everything that was on the page (stage 03 is exercised by tools/phase03_2/e2e.py)")
            def _():
                sig = lambda: J("[GP.design.ui.state().step, GP.view.state().view, document.querySelectorAll('#app > *:not([hidden])').length, document.querySelectorAll('dialog[open], [role=dialog]:not([hidden])').length]")  # noqa: E731
                a = sig(); r = rect('#flow [data-stage="composition"]'); c.click(r[0], r[1]); settle(0.9); mid = sig(); shown = visible("#cmpchrome")
                r = rect('#cmpchrome [data-flow="site"]'); c.click(r[0], r[1]); settle(0.9); snap(); b = sig()
                return {"ok": mid[0] == "compose" and shown and a == b and b[0] == "site" and not visible("#cmpchrome"), "before": a, "inComposition": mid, "after": b}

            @step("1.4", "click 02 Spatial Design", "Conditions opens in plan view; the whole plantable framework is fitted into the part of the window that no panel covers; the two mode tabs appear, Conditions selected")
            def _():
                tap('#flow [data-stage="spatial"]', 0.6); u = ui(); v = view(); rep = fit_report(); pic = shot("1-02-conditions")
                tabs = J("[...document.querySelectorAll('#modes [role=tab]')].map((e) => [e.dataset.step, e.getAttribute('aria-selected')])")
                ok = u["step"] == "conditions" and v["view"] == "plan" and rep["inside"] and rep["coveredBy"] == [] and tabs == [["conditions", "true"], ["beds", "false"]] and visible("#modes") and visible("#work") and visible("#dinspect") and attr('#flow [data-stage="spatial"]', "aria-current") == "step"
                return {"ok": ok, "step": u["step"], "view": v["view"], "fit": rep, "tabs": tabs, "picture": pic}

            @step("1.5", "zoom with the wheel and pan with the right button, then click Beds, Conditions, Beds", "each mode opens from the other; the position, the scale and the view the user set stay exactly as they are")
            def _():
                s = S(*deep("cp.mm.04")); on_drawing([s])
                for _i in range(2): c.wheel(s[0], s[1], -160); settle(0.12)
                c.drag(s[0], s[1], s[0] - 70, s[1] + 14, steps=6, button="right"); settle(0.3); a = cam(); seq = []; cams = []
                for m in ("beds", "conditions", "beds"):
                    tap(f'#modes [data-step="{m}"]', 0.35); seq.append([ui()["step"], view()["view"], attr(f'#modes [data-step="{m}"]', "aria-selected")]); cams.append(cam())
                pic = shot("1-03-beds-same-place")
                return {"ok": seq == [["beds", "plan", "true"], ["conditions", "plan", "true"], ["beds", "plan", "true"]] and all(same(a, k) for k in cams), "sequence": seq, "cameraSet": {k: round(a[k], 4) for k in ("x", "y", "zoom")}, "cameraUnchanged": [same(a, k) for k in cams], "picture": pic}

            @step("1.6", "click 01 Site Setup, then 02 Spatial Design; then Conditions, Site Setup, Spatial Design again", "Site Setup hides the mode tabs and both panels; coming back opens the mode that was open last (Beds, then Conditions)")
            def _():
                tap('#flow [data-stage="site"]', 0.5); a = [ui()["step"], visible("#modes"), visible("#work"), visible("#dinspect")]
                tap('#flow [data-stage="spatial"]', 0.5); b = ui()["step"]; tap('#modes [data-step="conditions"]', 0.3); tap('#flow [data-stage="site"]', 0.5); d = ui()["step"]; tap('#flow [data-stage="spatial"]', 0.5); e = ui()["step"]
                return {"ok": a == ["site", False, False, False] and b == "beds" and d == "site" and e == "conditions", "inSiteSetup": {"step": a[0], "modeTabs": a[1], "tools": a[2], "inspector": a[3]}, "backFirst": b, "backSecond": e}

            @step("1.7", "open an address of the earlier Overlay step (?step=overlay)", "Beds opens with the Zones view on; the address is rewritten to step=beds&zones=1")
            def _():
                load("store=0&step=overlay"); time.sleep(0.4); u = ui(); search = J("location.search"); snap(); pic = shot("1-04-legacy-address")
                return {"ok": u["step"] == "beds" and u["zones"] is True and "step=beds" in search and "zones=1" in search and "overlay" not in search, "step": u["step"], "zones": u["zones"], "address": search, "picture": pic}

            @step("1.8", "Files › Import…: choose the design file exported by Phase 02.1 (docs/phase-02-1/demo/main-mall-demo-context.json)", "the design loads: its beds are there and each is divided into planting zones that close on its area; the Spatial Design output made from it (read through GP.design.contract) passes its own check")
            def _():
                OLD = json.load(open(DEMO)); tap('#work [data-fold-toggle="files"]'); c.set_files("#work input[data-import-context]", [DEMO]); c.wait_for("GP.design.getBeds().length > 0", timeout=30); settle(0.8); snap()
                b = beds(); ov = [overlay(k["id"]) for k in b]; u = ui(); pic = shot("1-05-phase-02-1-file-imported"); out = J("(() => { const o = GP.design.contract.get(), v = GP.design.contract.validate(o); return { valid: v.ok, beds: o.beds.length, zones: o.zones.length, fragments: o.fragments.length, allClosed: o.closure.allClosed }; })()")
                ok = len(b) == len(OLD["beds"]) and len(b) > 0 and [k["id"] for k in b] == [k["bedId"] for k in OLD["beds"]] and all(o["closed"] and o["classCount"] >= 1 for o in ov) and u["zones"] is True and u["vis"]["overlay"] is True and out["valid"] and out["allClosed"] and out["beds"] == len(b) and out["zones"] >= len(b)
                return {"ok": ok, "spatialDesignOutputOfTheImportedDesign": out, "file": "docs/phase-02-1/demo/main-mall-demo-context.json", "bedsInFile": len(OLD["beds"]), "beds": [[k["name"], k["area"]] for k in b], "zones": [[o["classCount"], o["closed"]] for o in ov], "zonesViewOn": u["zones"], "message": (u["message"] or {}).get("text"), "picture": pic}

            @step("1.9", "switch the view to Beds, go to Conditions, then call GP.design.ui.setStep('overlay') (the earlier programmatic route; a hook call, it is the thing tested)", "the call opens Beds with the Zones view on, as the address does")
            def _():
                tap('#dinspect [data-view-switch] button[data-zones="0"]', 0.3); a = ui()["zones"]; tap('#modes [data-step="conditions"]', 0.3); b = ui()["step"]; c.eval("GP.design.ui.setStep('overlay')"); settle(0.4); snap(); u = ui()
                return {"ok": a is False and b == "conditions" and u["step"] == "beds" and u["zones"] is True, "zonesBefore": a, "stepBefore": b, "after": [u["step"], u["zones"]]}

            @step("1.10", "look for an Overlay step anywhere in the workflow", "there is none: no stage, no tab and no button of the workflow is called Overlay; the modes are Conditions and Beds")
            def _():
                n = J("document.querySelectorAll('[data-step=\"overlay\"], [data-stage=\"overlay\"], [data-view-overlay]').length"); words = J("[...document.querySelectorAll('#flow *, #modes *')].filter((e) => /overlay/i.test(e.textContent)).length"); modes = J("GP.design.modes"); tabs = J("[...document.querySelectorAll('#modes [role=tab]')].map((e) => e.dataset.step)")
                return {"ok": n == 0 and words == 0 and modes == ["conditions", "beds"] and tabs == ["conditions", "beds"], "overlayControls": n, "workflowElementsNamingOverlay": words, "modes": modes, "tabs": tabs}

            return {"recording": "recordings/1-workflow.webp", "frames": save_recording("1-workflow")}

        # ================================================================ 2. Conditions: pointing at a field, drafting, keeping, dismissing; nothing is sent
        @journey("2", "Conditions context: point at a missing value, draft locally, keep, re-aim, dismiss; no request")
        def _():
            load("store=0&step=conditions"); record(); L6 = J("GP.design.lawns().find((l) => l.name === 'Lawn 06').ids"); L4 = J("GP.design.lawns().find((l) => l.name === 'Lawn 04').ids"); extra = "dpbexwac["

            @step("2.1", "click Lawn 06 on the drawing", "Lawn 06 is selected; the Inspector is titled Lawn 06; the five soil rows read Unknown")
            def _():
                click_lawn(L6[0]); v = view(); r = rows(); pic = shot("2-01-lawn-06")
                return {"ok": v["sel"] == L6 and text("#dinspect [data-inspector-title]") == "Lawn 06" and all(r.get(k) == "unknown" for k in SOIL) and visible("#dinspect"), "selection": v["sel"], "title": text("#dinspect [data-inspector-title]"), "area": text("#dinspect [data-inspector-area]"), "soilRows": {k: r.get(k) for k in SOIL}, "picture": pic}

            @step("2.2", "click + Add on the Soil moisture row", "the command bar shows Conditions, Lawn 06 and Soil moisture as chips, asks one question and offers suggestions; the cursor is in its text box; nothing is sent")
            def _():
                tap('#dinspect [data-add-field="soilMoisture"]', 0.3); a = ai(); ch = chips(); sug = J("[...document.querySelectorAll('#aibar [data-suggest]')].map((e) => [e.dataset.suggest, e.dataset.kind])"); focus = J("document.activeElement === document.querySelector('#aibar textarea[data-ai-input]')"); pic = shot("2-02-field-in-the-bar")
                qs = J("document.querySelectorAll('#aibar [data-ai-question]').length"); qt = text("#aibar [data-ai-question]")
                ok = [k[0] for k in ch] == ["step", "scope", "field"] and "Conditions" in ch[0][1] and "Lawn 06" in ch[1][1] and "Soil moisture" in ch[2][1] and qs == 1 and bool(qt and qt.strip()) and visible("#aibar [data-ai-question]") and len([s for s in sug if s[1] == "draft"]) >= 1 and any(s[1] == "dismiss" for s in sug) and focus and a["requests"] == 0 and ui()["fieldRef"] == "soilMoisture" and attr('#dinspect li.frow[data-field="soilMoisture"] button.fbtn', "aria-pressed") == "true"
                return {"ok": ok, "chips": ch, "question": qt, "suggestions": sug, "manualRoutes": a["manual"], "textBoxFocused": focus, "requests": a["requests"], "picture": pic}

            @step("2.3", "click the first suggestion", "its sentence is put into the text box as an editable draft; nothing is sent and nothing is written (no record, Undo disabled)")
            def _():
                tap('#aibar [data-suggest][data-kind="draft"]', 0.3); a = ai(); box = prop("#aibar textarea[data-ai-input]", "value")
                return {"ok": bool(a["draft"]) and box == a["draft"] and a["requests"] == 0 and recs_n() == 0 and prop("#work [data-undo]", "disabled") is True and a["history"] == [] and a["bar"] == "composing" and known()["soilMoisture"] == 0, "draft": a["draft"], "requests": a["requests"], "records": recs_n(), "undoDisabled": prop("#work [data-undo]", "disabled"), "barState": a["bar"]}

            @step("2.4", f"type \"{extra}\" with real keys (letters that are drawing shortcuts in Beds, and [ )", "the letters arrive in the draft; no tool starts, the step and the mode stay as they are")
            def _():
                a = ui(); type_keys(extra); b = ui(); d = ai()["draft"]
                return {"ok": extra in d and [b["step"], b["mode"], b["drawing"], b["brushR"], b["shape"]] == [a["step"], a["mode"], a["drawing"], a["brushR"], a["shape"]] and b["drawing"] is False, "draft": d, "before": [a["step"], a["mode"], a["drawing"], a["brushR"]], "after": [b["step"], b["mode"], b["drawing"], b["brushR"]]}

            @step("2.5", "press Enter", "the bar says it was not sent; the request count stays 0; the draft is still there; Send is disabled")
            def _():
                d0 = ai()["draft"]; enter(); a = ai(); msg = text("#aibar .aimsg"); pic = shot("2-03-not-sent")
                return {"ok": (msg or "").startswith("Not sent") and visible("#aibar .aimsg") and a["requests"] == 0 and a["draft"] == d0 and prop("#aibar [data-ai-send]", "disabled") is True and attr("#aibar", "data-live") == "false", "note": msg, "requests": a["requests"], "draftKept": a["draft"] == d0, "sendDisabled": prop("#aibar [data-ai-send]", "disabled"), "picture": pic}

            @step("2.6", "edit the draft: select all (Cmd+A), type a new sentence", "the draft is the new sentence, exactly")
            def _():
                new = "Moist in summer, wet in winter"; select_all(); type_keys(new); a = ai()
                return {"ok": a["draft"] == new and prop("#aibar textarea[data-ai-input]", "value") == new and a["requests"] == 0, "draft": a["draft"]}

            @step("2.7", "click Keep note, then open the session notes", "the draft is listed in the notes with what it was about; the text box is empty; nothing was sent")
            def _():
                tap("#aibar [data-ai-keep]", 0.3); a = ai(); n = bar_tap("#aibar [data-ai-history]", lambda: visible("#aibar [data-ai-log]")); items = J("[...document.querySelectorAll('#aibar [data-ai-log] li')].map((e) => [e.dataset.log, e.innerText.replace(/\\s+/g, ' ').trim()])"); pic = shot("2-04-kept-in-notes"); bar_tap("#aibar [data-ai-history]", lambda: not visible("#aibar [data-ai-log]"))
                return {"ok": n == 1 and len(items) == 1 and items[0][0] == "draft" and "Moist in summer, wet in winter" in items[0][1] and "Lawn 06" in items[0][1] and a["draft"] == "" and prop("#aibar textarea[data-ai-input]", "value") == "" and a["requests"] == 0 and recs_n() == 0, "clicksNeededToOpenTheNotes": n, "notes": items, "draft": a["draft"], "note": a["note"], "picture": pic}

            @step("2.8", "start a new draft, then click Lawn 04 on the drawing", "the draft is not re-aimed: a notice says what it is about and where you are now; the chips still show Lawn 06 and Soil moisture")
            def _():
                tap("#aibar textarea[data-ai-input]", 0.1); type_keys("Standing water in March"); a = ai(); click_lawn(L4[0]); b = ai(); ch = chips(); pin = text("#aibar [data-ai-pinned]"); pic = shot("2-05-draft-keeps-its-subject")
                ok = view()["sel"] == L4 and visible("#aibar [data-ai-pinned]") and "Lawn 06" in (pin or "") and "Lawn 04" in (pin or "") and any(k[0] == "scope" and "Lawn 06" in k[1] for k in ch) and not any("Lawn 04" in k[1] for k in ch) and b["draftTarget"] == a["draftTarget"] and b["target"] != a["target"] and L6[0] in attr("#aibar", "data-target") and b["draft"] == "Standing water in March" and has("#aibar [data-ai-retarget]") and has("#aibar [data-ai-clear]")
                return {"ok": ok, "selectionNow": view()["sel"], "notice": pin, "chips": ch, "draftAbout": b["draftTarget"], "pointerNowAt": b["target"], "picture": pic}

            @step("2.9", "click Use the current selection; click Lawn 06 again; click Clear draft", "the first makes the draft about Lawn 04 (the user said so); after the next move the notice is back; Clear draft empties the box and the notice goes")
            def _():
                n1 = bar_tap("#aibar [data-ai-retarget]", lambda: not visible("#aibar [data-ai-pinned]")); a = ai(); ch = chips(); gone = not visible("#aibar [data-ai-pinned]"); click_lawn(L6[0]); back = visible("#aibar [data-ai-pinned]"); n2 = bar_tap("#aibar [data-ai-clear]", lambda: ai()["draft"] == ""); b = ai()
                return {"ok": [n1, n2] == [1, 1] and a["draftTarget"] == a["target"] and gone and any("Lawn 04" in k[1] for k in ch) and back and b["draft"] == "" and b["draftTarget"] is None and not visible("#aibar [data-ai-pinned]") and b["requests"] == 0, "clicksNeeded": {"useTheCurrentSelection": n1, "clearDraft": n2}, "afterUseCurrent": {"draftAbout": a["draftTarget"], "chips": ch, "noticeGone": gone}, "noticeAfterMovingAgain": back, "afterClear": {"draft": b["draft"], "draftAbout": b["draftTarget"]}}

            @step("2.10", "click the suggestion I don't know", "the field is let go: no field chip, the row is not pressed; soil moisture stays unknown; no record")
            def _():
                had = ui()["fieldRef"]; n = bar_tap('#aibar [data-suggest][data-kind="dismiss"]', lambda: ui()["fieldRef"] is None); u = ui(); ch = chips(); pic = shot("2-06-left-unknown")
                return {"ok": n == 1 and had == "soilMoisture" and u["fieldRef"] is None and not any(k[0] == "field" for k in ch) and known()["soilMoisture"] == 0 and recs_n() == 0 and rows()["soilMoisture"] == "unknown" and prop("#work [data-undo]", "disabled") is True and ai()["requests"] == 0, "clicksNeeded": n, "fieldBefore": had, "fieldAfter": u["fieldRef"], "chips": ch, "moistureKnownFraction": known()["soilMoisture"], "records": recs_n(), "note": text("#aibar .aimsg"), "picture": pic}

            @step("2.11", "click the × of the Lawn 06 chip", "the selection is cleared: the whole site again, in the bar and in the Inspector")
            def _():
                n = bar_tap('#aibar [data-chip="scope"] button.cx', lambda: view()["sel"] == []); v = view(); ch = chips(); a = ai()
                return {"ok": n == 1 and v["sel"] == [] and text("#dinspect [data-inspector-title]") == "Whole site" and not has('#aibar [data-chip="scope"] button.cx') and a["requests"] == 0 and recs_n() == 0, "clicksNeeded": n, "selection": v["sel"], "title": text("#dinspect [data-inspector-title]"), "chips": ch, "requestsInThisJourney": a["requests"], "probes": a["probes"]}

            return {"recording": "recordings/2-conditions-context.webp", "frames": save_recording("2-conditions-context")}

        # ================================================================ 3. a value by hand, undo, and the zones that follow by themselves
        @journey("3", "Manual input, undo, and planting zones that follow without a step of their own")
        def _():
            load("store=0&step=beds"); record(); L6 = J("GP.design.lawns().find((l) => l.name === 'Lawn 06').ids"); st = {}
            others = lambda: {k: v for k, v in known().items() if k in SOIL and k != "soilMoisture"}  # noqa: E731

            @step("3.1", "Beds: Freehand, draw a loop on Lawn 06", "one bed on Lawn 06, selected; the Inspector reads its planting zones, which close on its area")
            def _():
                p = deep(L6[0], 4.0); tap('#work [data-draw-shape="freehand"]'); draw(loop(p[0], p[1], 3.2, 26)); b = beds(); u = ui(); st["bed"] = b[0]["id"] if b else None; st["o0"] = overlay(st["bed"]); pic = shot("3-01-bed-on-lawn-06")
                return {"ok": len(b) == 1 and b[0]["lawns"] == L6 and u["selBed"] == st["bed"] and st["o0"]["closed"] and attr("#dinspect [data-zone-coverage]", "data-zone-coverage") == "closed", "bed": b, "zones": st["o0"]["byClass"], "picture": pic}

            @step("3.2", "click Conditions, click Lawn 06, click + Add on Soil moisture, then Enter by hand in the command bar", "the bed stays; the Manual input form opens on the left for Lawn 06 with the cursor in the moisture control; nothing else is asked")
            def _():
                tap('#modes [data-step="conditions"]', 0.35); n = len(beds()); click_lawn(L6[0]); title = text("#dinspect [data-inspector-title]"); tap('#dinspect [data-add-field="soilMoisture"]', 0.3); routes = ai()["manual"]; tap('#aibar [data-manual="manualField"]', 0.35)
                foc = J("document.activeElement === document.querySelector('#work select[data-sel=\"f-soil_moisture\"]')"); where = prop('#work input[data-where="selection"]', "checked"); pic = shot("3-02-manual-input-open")
                return {"ok": n == 1 and title == "Lawn 06" and routes == ["manualField"] and has('#work select[data-sel="f-soil_moisture"]') and foc and where is True and text("#work [data-doing]") == "Manual input", "beds": n, "title": title, "manualRoutes": routes, "moistureControlFocused": foc, "appliesToSelection": where, "toolsHeader": text("#work [data-doing]"), "picture": pic}

            @step("3.3", "moisture = wet (the <select> is set through the DOM with a change event), Preview, Apply", "the preview lists the cells of Lawn 06; after Apply the moisture row is known, the classes carry moisture (Wet), and pH, texture, drainage and depth are still unknown")
            def _():
                c0 = J(f"GP.design.getClassLegend({q(L6)}).classes.filter((k) => k.present).map((k) => k.label)"); t0 = text("#dinspect [data-class-title]")
                choose('#work select[data-sel="f-soil_moisture"]', "wet"); tap("#work [data-preview-btn]", 0.4); pv = ui()["preview"]; shown = visible("#work [data-preview]"); shot("3-03-preview"); tap("#work [data-apply]", 0.5)
                r = rows(); c1 = J(f"GP.design.getClassLegend({q(L6)}).classes.filter((k) => k.present).map((k) => k.label)"); t1 = text("#dinspect [data-class-title]"); st["others"] = [others()]; pic = shot("3-04-moisture-known")
                ok = bool(pv and pv["ok"] and pv["cells"] > 0) and shown and r["soilMoisture"] == "known" and all(r[k] == "unknown" for k in SOIL[1:]) and c1 != c0 and all("wet" in k.lower() for k in c1) and t1 != t0 and recs_n() == 1 and all(v == 0 for v in st["others"][0].values())
                return {"ok": ok, "preview": pv, "rows": r, "classTitle": [t0, t1], "classesBefore": c0, "classesAfter": c1, "records": recs_n(), "otherSoilKnownFractions": st["others"][0], "picture": pic}

            @step("3.4", "click Beds", "the bed's planting zones already differ from before (they now carry Wet) and close on the bed; nothing had to be run, and no control to run an overlay exists")
            def _():
                tap('#modes [data-step="beds"]', 0.4)
                if ui()["selBed"] != st["bed"]: tap(f'#dinspect [data-beds] li[data-bed="{st["bed"]}"]', 0.3)
                o = overlay(st["bed"]); st["o1"] = o; run = J("[...document.querySelectorAll('button, [role=button], a')].filter((e) => /overlay|recalculate|recompute|\\brun\\b/i.test(e.innerText || '')).map((e) => e.innerText.trim())"); pic = shot("3-05-zones-followed")
                ok = o["byClass"] != st["o0"]["byClass"] and all("wet" in k[1].lower() for k in o["byClass"]) and o["closed"] and attr("#dinspect [data-zone-coverage]", "data-zone-coverage") == "closed" and abs(o["areaM2"] - st["o0"]["areaM2"]) < 1e-9 and run == [] and not has("[data-run-overlay], [data-view-overlay]")
                return {"ok": ok, "zonesBefore": st["o0"]["byClass"], "zonesNow": o["byClass"], "closed": o["closed"], "bedAreaUnchanged": o["areaM2"] == st["o0"]["areaM2"], "controlsNamedRunOrOverlay": run, "picture": pic}

            @step("3.5", "click Undo in the tools header", "the record is gone: moisture unknown again and the bed's zones are back to the first values, exactly")
            def _():
                label = attr("#work [data-undo]", "title"); tap("#work [data-undo]", 0.5); o = overlay(st["bed"]); k = known(); st["others"].append(others())
                return {"ok": o["byClass"] == st["o0"]["byClass"] and k["soilMoisture"] == 0 and recs_n() == 0 and len(beds()) == 1 and (label or "").startswith("Undo:"), "undid": label, "zones": o["byClass"], "sameAsFirst": o["byClass"] == st["o0"]["byClass"], "moistureKnownFraction": k["soilMoisture"], "records": recs_n()}

            @step("3.6", "Shift+Cmd+Z, then Cmd+Z (keyboard), then click Conditions", "redo brings the wet zones back, undo takes them away again; in Conditions the moisture row reads Unknown; pH, texture, drainage and depth were unknown the whole time")
            def _():
                c.eval("document.activeElement && document.activeElement.blur && document.activeElement.blur()"); key("z", "KeyZ", 90, mod=12, t=0.4); a = overlay(st["bed"]); st["others"].append(others()); key("z", "KeyZ", 90, mod=4, t=0.4); b = overlay(st["bed"]); tap('#modes [data-step="conditions"]', 0.35); r = rows(); st["others"].append(others()); pic = shot("3-06-unknown-again")
                flat = [v for o in st["others"] for v in o.values()]
                return {"ok": a["byClass"] == st["o1"]["byClass"] and b["byClass"] == st["o0"]["byClass"] and r["soilMoisture"] == "unknown" and all(r[k] == "unknown" for k in SOIL[1:]) and len(flat) == 16 and all(v == 0 for v in flat) and ai()["requests"] == 0, "afterRedo": a["byClass"], "afterUndo": b["byClass"], "rows": r, "otherSoilKnownFractionsAtFourMoments": st["others"], "picture": pic}

            return {"recording": "recordings/3-manual-input-zones.webp", "frames": save_recording("3-manual-input-zones")}

        # ================================================================ 4. beds on neighbouring lawns, brush, edit, zones, class ids, the working-area limit
        @journey("4", "Beds, planting zones and the working-area limit")
        def _():
            load("store=0&step=beds"); record(); st = {"legend": legend()}
            A = lambda: next(k for k in beds() if k["id"] == st["A"])  # noqa: E731

            @step("4.1", "Polygon: four corners on Lawn 04, Enter (nothing is selected)", "a bed of the drawn rectangle (8 m by 4 m) on Lawn 04, selected")
            def _():
                tap('#work [data-draw-shape="polygon"]'); polygon(rect_uv(96, -2, 104, 2)); b = beds(); st["A"] = b[0]["id"] if b else None; u = ui()
                return {"ok": len(b) == 1 and b[0]["lawns"] == ["cp.mm.04"] and abs(b[0]["area"] - 32) < 0.6 and u["selBed"] == st["A"] and u["mode"] == "bed" and u["workArea"] is None, "bed": b, "mode": u["mode"]}

            @step("4.2", "click Lawn 04 beside the bed (it becomes the selection), then Freehand and a loop on the neighbouring Lawn 03", "a second bed, on Lawn 03 only, with the area that was drawn: the selection of Lawn 04 clipped nothing and nothing was added to the first bed; no question is asked")
            def _():
                a = A(); s = P(112, 1.5); on_drawing([s]); c.click(s[0], s[1]); settle(0.35); snap(); sel = view()["sel"]; u0 = ui(); p = deep("cp.mm.03b", 4.0); tap('#work [data-draw-shape="freehand"]'); draw(loop(p[0], p[1], 2.6, 24)); b = beds(); u = ui(); new = [k for k in b if k["id"] != st["A"]]; st["B"] = new[0]["id"] if new else None; pic = shot("4-01-two-beds-two-lawns")
                want_m2 = math.pi * 2.6 ** 2; a2 = A()
                ok = sel == ["cp.mm.04"] and u0["selBed"] is None and len(b) == 2 and len(new) == 1 and new[0]["lawns"] == ["cp.mm.03b"] and abs(new[0]["area"] - want_m2) / want_m2 < 0.12 and new[0]["parts"] == 1 and a2["area"] == a["area"] and a2["rev"] == a["rev"] and u["proposal"] is None and u["workArea"] is None and view()["sel"] == ["cp.mm.04"] and (u["lastDecision"] or {}).get("lossShare", 1) == 0
                return {"ok": ok, "selectionWhileDrawing": sel, "beds": b, "drawnM2": round(want_m2, 2), "secondBedM2": new[0]["area"] if new else None, "firstBedUntouched": a2 == a, "decision": u["lastDecision"], "workArea": u["workArea"], "picture": pic}

            @step("4.3", "Brush: one stroke on Lawn 06 (the camera is still the automatic fit of the page; it was not moved by hand)", "a third bed is painted; the camera is the same before the stroke, at its end and after the release")
            def _():
                p = deep("cp.mm.06", 4.0); u0, v0 = uv(*p); st["c6"] = [u0, v0]; tap('#work [data-draw-shape="brush"]'); boxes = lambda: {k: [round(v) for v in (rect(k) or [0] * 6)[2:6]] for k in ("#work", "#dinspect", "#aibar")}  # noqa: E731
                k0 = cam(); b0 = boxes(); at0 = P(u0 - 4, v0); last = stroke([at0, P(u0, v0 + 0.5), P(u0 + 4, v0)], 5); k1 = cam(); release(last); k2 = cam(); b1 = boxes(); at1 = P(u0 - 4, v0); mid = ui(); b = beds(); st["C"] = b[-1]["id"]
                moved = {"zoom": [round(k0["zoom"], 4), round(k2["zoom"], 4)], "groundPointMovedByPx": round(math.hypot(at1[0] - at0[0], at1[1] - at0[1]), 1)}
                return {"ok": len(b) == 3 and b[-1]["lawns"] == ["cp.mm.06"] and b[-1]["area"] > 12 and same(k0, k1) and same(k0, k2) and mid["mode"] == "draw" and bool(mid["session"]), "bed": b[-1], "cameraUnchangedDuringStroke": same(k0, k1), "cameraUnchangedAfterRelease": same(k0, k2), "cameraChange": moved, "cameraMovedByHandBefore": J("!!GP.view.scene()._userMoved"), "fitTarget": J("GP.design.camera.target()"), "panelBoxesBefore[w,h,left,top]": b0, "panelBoxesAfter": b1, "brushSessionStillOpen": mid["session"], "modeAfterStroke": mid["mode"]}

            @step("4.3b", "zoom one notch with the wheel (the camera is now the user's), paint a second stroke beside the first, Done", "the second stroke joins the same bed; the camera the user set is the same before the stroke, at its end, after the release and after Done; Done ends the brush session")
            def _():
                u0, v0 = st["c6"]; s = P(u0, v0); c.wheel(s[0], s[1], -120); settle(0.3); a = beds()[-1]; k0 = cam(); last = stroke([P(u0 - 4, v0 + 1.5), P(u0 + 4, v0 + 1.5)], 5); k1 = cam(); release(last); k2 = cam(); n = len(beds()); tap("#work [data-done]", 0.3); k3 = cam(); u = ui(); b = beds()[-1]
                return {"ok": n == 3 and b["id"] == a["id"] and b["area"] > a["area"] + 3 and same(k0, k1) and same(k0, k2) and same(k0, k3) and u["mode"] == "bed" and u["session"] is None, "areaM2": [a["area"], b["area"]], "cameraUnchanged": {"duringStroke": same(k0, k1), "afterRelease": same(k0, k2), "afterDone": same(k0, k3)}, "cameraMovedByHand": J("!!GP.view.scene()._userMoved"), "modeAfterDone": u["mode"]}

            @step("4.4", "click the first bed on the drawing, Edit boundary, drag one corner with the mouse, Done; then Undo, then Redo", "the corner moves and the area changes (one revision); the camera stays; Undo restores the area exactly, Redo brings the edit back")
            def _():
                a = A(); tap("#btnFit", 0.4); click_ground(J(f"(() => {{ const b = GP.design.ui.bbox({q(st['A'])}); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }})()")); sel = ui()["selBed"]; tap("#work [data-edit]", 0.3); mode = ui()["mode"]
                H = J("GP.design.ui.handles().verts.map((v) => v.s)"); ctr = [sum(h[0] for h in H) / len(H), sum(h[1] for h in H) / len(H)]; h = H[0]; to = [h[0] + (ctr[0] - h[0]) * 0.45, h[1] + (ctr[1] - h[1]) * 0.45]; k0 = cam(); on_drawing([h, to])
                c.drag(h[0], h[1], to[0], to[1], steps=6); settle(0.4); snap(); k1 = cam(); b = A(); pic = shot("4-02-corner-dragged"); tap("#work [data-done]", 0.3); tap("#work [data-undo]", 0.4); un = A(); tap("#work [data-redo]", 0.4); re = A()
                return {"ok": sel == st["A"] and mode == "edit" and len(H) == 4 and b["area"] < a["area"] - 1 and b["rev"] == a["rev"] + 1 and same(k0, k1) and un["area"] == a["area"] and re["area"] == b["area"] and ui()["mode"] == "bed", "corners": len(H), "areaM2": {"before": a["area"], "edited": b["area"], "afterUndo": un["area"], "afterRedo": re["area"]}, "cameraUnchanged": same(k0, k1), "picture": pic}

            @step("4.5", "with the bed selected, read the Inspector and the drawing", "one to three class rows, the bed's area and that the zones cover it; the drawing shows clean bed geometry (no zones drawn)")
            def _():
                u = ui(); o = overlay(st["A"]); rws = J("[...document.querySelectorAll('#dinspect [data-zone-classes=\"bed\"] li.crow')].map((e) => [e.dataset.class, e.innerText.replace(/\\s+/g, ' ').trim()])"); pic = shot("4-03-bed-clean-geometry")
                return {"ok": u["selBed"] == st["A"] and 1 <= len(rws) <= 3 and bool(text("#dinspect [data-bed-area]")) and attr("#dinspect [data-zone-coverage]", "data-zone-coverage") == "closed" and u["vis"]["overlay"] is False and u["zones"] is False and [r[0] for r in rws] == [k[0] for k in o["byClass"]][:3] and attr("#app", "data-zones") == "0", "classRows": rws, "area": text("#dinspect [data-bed-area]"), "zoneCount": text("#dinspect [data-zone-count]"), "coverage": text("#dinspect [data-zone-coverage]"), "overlayDrawn": u["vis"]["overlay"], "picture": pic}

            @step("4.6", "switch the view to Zones (the Beds / Zones switch of the Inspector); click the first class row; click it again; switch back to Beds", "zones are drawn in the same place and scale; the row highlights that class in the bed and the bar shows a Class NN zone chip; the second click clears it; Beds is clean geometry again")
            def _():
                k0 = cam(); tap('#dinspect [data-view-switch] button[data-zones="1"]', 0.4); u1 = ui(); k1 = cam(); frag = J("(() => { const d = GP.view.scene().dLines, o = d.get('ovEdges'); return { edges: !!o, shown: !!(o && o.o && o.o.visible !== false) }; })()"); shot("4-04-zones-on")
                tap('#dinspect [data-zone-classes="bed"] li.crow button.cbtn', 0.3); u2 = ui(); ch = chips(); row = J("document.querySelector('#dinspect [data-zone-classes=\"bed\"] li.crow').dataset.class"); hi = J("(() => { const o = GP.view.scene().dLines.get('zoneSel'); return !!(o && o.o && o.o.visible !== false); })()"); pressed = attr('#dinspect [data-zone-classes="bed"] li.crow button.cbtn', "aria-pressed"); pic = shot("4-05-class-in-bed")
                tap('#dinspect [data-zone-classes="bed"] li.crow button.cbtn', 0.3); u3 = ui(); ch3 = chips(); tap('#dinspect [data-view-switch] button[data-zones="0"]', 0.3); u4 = ui()
                ok = u1["zones"] is True and u1["vis"]["overlay"] is True and same(k0, k1) and frag["edges"] and u2["zoneClass"] == row and hi and pressed == "true" and any(k[0] == "zone" and k[1].startswith(f"Class {row} zone") for k in ch) and u3["zoneClass"] is None and not any(k[0] == "zone" for k in ch3) and u4["zones"] is False and u4["vis"]["overlay"] is False and same(k0, cam())
                return {"ok": ok, "zonesOn": u1["zones"], "cameraUnchanged": same(k0, k1), "zoneOutlines": frag, "classPicked": u2["zoneClass"], "classOutlineDrawn": hi, "rowPressed": pressed, "chips": ch, "afterSecondClick": u3["zoneClass"], "backToBeds": [u4["zones"], u4["vis"]["overlay"]], "labelsWithZones": [x for x in u1["labels"] if x.isdigit()], "picture": pic}

            @step("4.7", "switch to Zones, then click all beds (no bed selected)", "the Inspector shows the classes inside all beds together and says that this is the scope")
            def _():
                tap('#dinspect [data-view-switch] button[data-zones="1"]', 0.3); tap("#dinspect [data-all-beds]", 0.35); u = ui(); scope = text('#dinspect [data-zone-scope="all"]'); rws = J("[...document.querySelectorAll('#dinspect [data-zone-classes=\"all\"] li.crow')].map((e) => e.dataset.class)"); total = sum(k["area"] for k in beds()); pic = shot("4-06-all-beds-zones")
                return {"ok": u["selBed"] is None and u["zones"] is True and len(rws) >= 1 and bool(scope) and "all beds" in scope and str(round(total)) in scope.replace(",", ""), "scope": scope, "classRows": rws, "bedsAreaM2": round(total, 2), "picture": pic}

            @step("4.8", "compare the zone areas of every bed with the bed's area", "for each bed the zones add up to the bed within 0.002 m²")
            def _():
                out = [[k["name"], k["area"], overlay(k["id"])] for k in beds()]
                return {"ok": len(out) == 3 and all(abs(o["sumM2"] - a) <= 0.002 and o["closed"] for _n, a, o in out), "beds": [{"bed": n, "areaM2": a, "zonesM2": round(o["sumM2"], 4), "differenceM2": round(o["sumM2"] - a, 5), "classes": o["classCount"]} for n, a, o in out]}

            @step("4.9", "Esc (the selection is let go), Fit, zoom in with the wheel; Polygon: a small bed (1.2 m by 1.2 m) where the cells around are of one class", "a bed with exactly one class: one row in the Inspector, zones cover the bed, said in words")
            def _():
                p = J("""(() => { const ws = GP.design.workspace, cs = ws._cells(['cp.mm.01']).filter((k) => k.coverage > 0.999); let best = null, bn = -1;
                    for (const a of cs) { let n = 0, mixed = false; for (const b of cs) { const d = Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]); if (d <= 3.2) { n++; if (b.cls.id !== a.cls.id) { mixed = true; break; } } } if (!mixed && n > bn) { bn = n; best = a; } } return best ? [best.centre[0], best.centre[1], best.cls.id, bn] : null; })()""")
                clear_selection(); tap("#btnFit", 0.4); s = S(p[0], p[1]); on_drawing([s])
                for _i in range(4): c.wheel(s[0], s[1], -200); settle(0.12)
                z = cam()["zoom"]; tap('#work [data-draw-shape="polygon"]'); polygon(rect_at(p, 0.6, 0.6)); b = beds(); new = b[-1]; st["D"] = new["id"]; o = overlay(new["id"]); rws = J("[...document.querySelectorAll('#dinspect [data-zone-classes=\"bed\"] li.crow')].map((e) => e.dataset.class)"); pic = shot("4-07-single-class-bed")
                return {"ok": len(b) == 4 and abs(new["area"] - 1.44) < 0.2 and o["classCount"] == 1 and o["closed"] and rws == [p[2]] and abs(o["sumM2"] - new["area"]) <= 0.002 and "1 class" in (text("#dinspect [data-zone-count]") or "") and ui()["selBed"] == new["id"], "bed": new, "class": o["byClass"], "rows": rws, "zoneCount": text("#dinspect [data-zone-count]"), "uniformCellsAround": p[3], "zoomPxPerM": round(z, 1), "picture": pic}

            @step("4.10", "Fit, click Lawn 01, Shift-click Lawn 02, zoom in and out with the wheel", "the class numbers and their keys are the same before and after: selecting and zooming renumber nothing")
            def _():
                esc(); tap("#btnFit", 0.4); click_lawn("cp.mm.01", 2.0); click_lawn("cp.mm.02", 3.0, shift=True); a = legend(); s = S(*deep("cp.mm.02", 3.0))
                for d in (-240, -240, 240, 240, 240): c.wheel(s[0], s[1], d); settle(0.12)
                snap(); b = legend(); sel = view()["sel"]; scoped = J(f"GP.design.getClassLegend({q(sel)}).classes.map((k) => [k.classId, k.classKey])")
                return {"ok": sel == ["cp.mm.01", "cp.mm.02"] and a == st["legend"] and b == st["legend"] and all(k in st["legend"] for k in scoped), "selection": sel, "legendAtStart": st["legend"], "sameAfterSelecting": a == st["legend"], "sameAfterZooming": b == st["legend"], "selectionLegendUsesTheSameIds": all(k in st["legend"] for k in scoped)}

            @step("4.11", "click Lawn 05, click Limit work here; then make the window 1440x900, 1024x768, 760x900 and 390x844", "the limit is said in the bar with its Lift control, and at every size that control is in the window with nothing over it")
            def _():
                click_lawn("cp.mm.05", 2.0); sel = view()["sel"]; n = bar_tap("#aibar [data-limit]", lambda: ui()["workArea"] == ["cp.mm.05"]); u = ui(); chip = text("#aibar [data-workarea]"); hint = text("#hint"); sizes = []
                for (w, h) in ((1440, 900), (1024, 768), (760, 900), (390, 844)):
                    c.resize(w, h, 1); settle(0.6); r = reach("#aibar [data-lift-limit]"); snap(); sizes.append({"window": [w, h], "reachable": r["ok"], "why": r.get("why"), "box": r.get("box"), "chipShown": visible("#aibar [data-workarea]"), "picture": shot(f"4-08-limit-{w}x{h}")})
                c.resize(1440, 900, 1); settle(0.6)
                return {"ok": n == 1 and sel == ["cp.mm.05"] and u["workArea"] == ["cp.mm.05"] and "Lawn 05" in (chip or "") and "Lawn 05" in (hint or "") and "null" not in (hint or "") and "undefined" not in (hint or "") and all(k["reachable"] and k["chipShown"] for k in sizes), "clicksNeededOnLimitWorkHere": n, "limitedTo": u["workArea"], "chip": chip, "hintLine": hint, "sizes": sizes}

            @step("4.12", "Esc (the selection is let go; the limit stays), Fit; Freehand: a loop on Lawn 01 (outside the limit); then click Lift in the bar and draw the same loop again", "the limit does not depend on the selection; outside the limit nothing is drawn and the reason is said, with a way to lift it; after Lift the same loop is a bed")
            def _():
                sel = clear_selection(); lim = ui()["workArea"]; tap("#btnFit", 0.4); p = deep("cp.mm.01", 3.0); n0 = len(beds()); h0 = undo_n(); tap('#work [data-draw-shape="freehand"]'); draw(loop(p[0], p[1], 1.6, 20)); u = ui(); n1 = len(beds()); pic = shot("4-09-refused-outside-the-limit")
                n = bar_tap("#aibar [data-lift-limit]", lambda: ui()["workArea"] is None); u2 = ui(); draw(loop(p[0], p[1], 1.6, 20)); b = beds(); msg = u["message"] or {}
                return {"ok": n == 1 and sel == [] and lim == ["cp.mm.05"] and n1 == n0 and msg.get("kind") == "warn" and "working area" in msg.get("text", "") and msg.get("action") == "Lift the limit" and u2["workArea"] is None and not has("#aibar [data-workarea]") and len(b) == n0 + 1 and b[-1]["lawns"] == ["cp.mm.01"], "clicksNeededOnLift": n, "selectionCleared": sel, "limitStill": lim, "refused": msg, "bedsAfterRefusal": [n0, n1], "limitAfterLift": u2["workArea"], "bedAfterLift": b[-1] if len(b) > n0 else None, "requests": ai()["requests"], "picture": pic}

            return {"recording": "recordings/4-beds-zones-limit.webp", "frames": save_recording("4-beds-zones-limit", 380)}

        # ================================================================ 5. offline: the true state of the connection, in every step (the network record is step 5.6, after the last journey)
        @journey("5", "Offline AI and the static page")
        def _():
            load("store=0")

            @step("5.1", "open the page on the static server (no AI backend, no key anywhere); click the status of the command bar once; press Esc", "the bar says AI not enabled, is not live and has no backend; one click opens the detail, which says that nothing is sent anywhere; Esc closes it")
            def _():
                a = ai(); lab = text("#aibar [data-ai-label]"); n = bar_tap("#aibar [data-ai-status]", lambda: has("#aibar [data-ai-detail]")); det = text("#aibar [data-ai-detail]"); info = text("#aibar #aiinfo"); pic = shot("5-01-ai-not-enabled"); esc(); closed = not visible("#aibar [data-ai-detail]")
                return {"ok": n == 1 and closed and attr("#aibar", "data-live") == "false" and attr("#aibar", "data-backend") == "none" and attr("#aibar", "data-state") == "offline" and "AI not enabled" in (lab or "") and "nothing is sent" in (det or "").lower() and a["live"] is False and a["requests"] == 0, "clicksNeededOnTheStatus": n, "closedByEscape": closed, "label": lab, "detail": det, "more": info, "live": a["live"], "backend": a["backend"], "healthProbes": a["probes"], "picture": pic}

            # Phase 03.2 changed one expectation of 5.2: the drafts now include the (empty) draft of stage 03; nothing typed in these three steps reaches it.
            @step("5.2", "in Site Setup, Conditions and Beds: type a sentence, press Enter, click Send", "Send is disabled in every step; nothing is sent (request count 0); each step keeps its own draft")
            def _():
                out = []
                for stp in ("site", "conditions", "beds"):
                    if stp == "conditions": tap('#flow [data-stage="spatial"]', 0.5)
                    if stp == "beds": tap('#modes [data-step="beds"]', 0.35)
                    words = f"note in {stp}"; tap("#aibar textarea[data-ai-input]", 0.1); type_keys(words); dis = prop("#aibar [data-ai-send]", "disabled"); enter(); note = text("#aibar .aimsg"); r = rect("#aibar [data-ai-send]"); c.click(r[0], r[1]); settle(0.25); snap(); a = ai()
                    out.append({"step": a["step"], "sendDisabled": dis, "note": note, "requests": a["requests"], "draft": a["draft"], "live": attr("#aibar", "data-live"), "label": text("#aibar [data-ai-label]"), "state": attr("#aibar", "data-state")})
                d = ai()["drafts"]; pic = shot("5-02-send-disabled")
                return {"ok": [o["step"] for o in out] == ["site", "conditions", "beds"] and all(o["sendDisabled"] is True and o["requests"] == 0 and o["live"] == "false" and "AI not enabled" in o["label"] and (o["note"] or "").startswith("Not sent") and o["draft"] == f"note in {o['step']}" for o in out) and d == {"site": "note in site", "conditions": "note in conditions", "beds": "note in beds", "mix": ""}, "steps": out, "draftsKeptPerStep": d, "picture": pic}

            @step("5.3", "call GP.design.ai.attachFixture on this page (opened without ?harness=fixture)", "refused with FIXTURE_NOT_ALLOWED; the bar stays offline")
            def _():
                r = J("(() => { try { GP.design.ai.attachFixture('x', async () => ({ stop: 'end', toolCalls: [] })); return 'attached'; } catch (e) { return e.code || String(e); } })()"); a = ai()
                return {"ok": r == "FIXTURE_NOT_ALLOWED" and a["live"] is False and a["backend"] == "none" and "AI not enabled" in text("#aibar [data-ai-label]"), "result": r, "live": a["live"], "label": text("#aibar [data-ai-label]")}

            @step("5.4", "call GP.design.ai.send() directly with a draft present (a hook call: the page's own gate is the thing tested)", "refused before anything leaves the page: no proposal, request count still 0")
            def _():
                r = c.eval("(async () => { try { const p = await GP.design.ai.send(); return p === null ? 'null' : 'sent'; } catch (e) { return e.code || String(e); } })()"); a = ai()
                return {"ok": r == "null" and a["requests"] == 0 and a["proposal"] is None and a["phase"] in ("composing", "idle"), "result": r, "requests": a["requests"], "phase": a["phase"]}

            return {}

        # ================================================================ 6. TEST HARNESS: the proposal interface, driven by labelled fixtures (hand-written replies; not AI)
        @journey("6", "TEST HARNESS, labelled fixtures (not AI): proposal preview, refine, apply, discard, stale, scope, atomic")
        def _():
            load("harness=fixture&store=0&step=beds"); st = {}
            attach("placeholder (journey 6 is about to start)", [{"stop": "end", "message": "Fixture: nothing to do yet.", "toolCalls": []}]); settle(0.3); record()
            bedA = lambda: next((k for k in beds() if k["id"] == st["bed"]), None)  # noqa: E731
            widen = lambda: attach("widenBed", fill(FX["widenBed"]["replies"], {"$BED": st["bed"]}))  # noqa: E731
            def preview():               # the widenBed fixture, asked with real keys: a proposal of +0.5 m is on the table
                tap(f'#dinspect [data-beds] li[data-bed="{st["bed"]}"]', 0.3) if ui()["selBed"] != st["bed"] else None; widen(); say(FX["widenBed"]["request"]); return card()

            @step("6.1", "open the page as a harness (?harness=fixture); Polygon: a bed on Lawn 04; attach the widenBed fixture", "the bar says Test fixture · not AI for as long as a fixture is attached; Send becomes possible; the bed is an ordinary bed")
            def _():
                tap('#work [data-draw-shape="polygon"]'); polygon(rect_uv(92, -2, 100, 2)); b = beds(); st["bed"] = b[0]["id"] if b else None; d = widen(); settle(0.3); lab = text("#aibar [data-ai-label]"); a = ai(); pic = fx_shot("6-01-fixture-attached")
                return {"ok": len(b) == 1 and ui()["selBed"] == st["bed"] and lab == "Test fixture · not AI" and attr("#aibar", "data-backend") == "fixture" and attr("#aibar", "data-live") == "true" and d["fixture"] == "widenBed" and a["proposal"] is None, "bed": b, "label": lab, "backend": attr("#aibar", "data-backend"), "detail": d["detail"], "picture": pic}

            @step("6.2", f"type \"{FX['widenBed']['request']}\" with real keys and press Enter", "typing starts no tool (the letters are shortcuts in Beds); one read round, then a proposal marked as a test fixture; existing and proposed outlines are drawn; nothing is written yet")
            def _():
                a = bedA(); h0 = undo_n(); n0 = J("window.__fx.log.length"); typed = say(FX["widenBed"]["request"]); p = card(); b = bedA(); lg = J(f"window.__fx.log.slice({n0}).map((x) => ({{ text: x.text || null, toolResults: x.toolResults ? x.toolResults.map((r) => [r.name, r.ok]) : null, keys: Object.keys(x) }}))"); hist = [k["kind"] for k in ai()["history"]]; st["p1"] = p; pic = fx_shot("6-02-fixture-proposal")
                ok = typed["mode"] == "bed" and typed["drawing"] is False and bool(p) and p["ok"] == "true" and p["scopeOk"] == "true" and bool(p["fixture"]) and "fixture" in p["fixture"].lower() and p["operations"] == ["buffer"] and p["rounds"] == 2 and len(lg) == 2 and lg[0]["text"] == FX["widenBed"]["request"] and lg[1]["toolResults"] == [["readBed", True]] and p["drawn"]["existing"] > 0 and p["drawn"]["proposed"] > 0 and p["drawn"]["added"] > 0 and p["areaDeltaM2"] > 0 and b == a and undo_n() == h0 and attr("#aibar", "data-state") == "proposal" and p["apply"] and p["discard"] and hist[-3:] == ["user", "tool", "proposal"]
                return {"ok": ok, "modeWhileTyping": typed["mode"], "card": p, "fixtureRounds": lg, "bedUnchanged": b == a, "undoEntries": [h0, undo_n()], "notes": hist, "picture": pic}

            @step("6.3", f"attach the widenMore fixture; type \"{FX['widenMore']['request']}\" and press Enter (refine)", "the proposal is replaced by the wider one; still nothing is written")
            def _():
                a = bedA(); h0 = undo_n(); attach("widenMore", fill(FX["widenMore"]["replies"], {"$BED": st["bed"]})); settle(0.2); btn = None; tap("#aibar textarea[data-ai-input]", 0.1); type_keys(FX["widenMore"]["request"]); btn = text("#aibar [data-ai-send]"); enter(0.1); c.wait_for("!GP.design.ai.session.busy", timeout=20); settle(0.3); snap(); p = card(); st["p2"] = p; pic = fx_shot("6-03-fixture-refined")
                ok = bool(p) and p["id"] != st["p1"]["id"] and p["ok"] == "true" and p["areaDeltaM2"] > st["p1"]["areaDeltaM2"] * 1.5 and bool(p["fixture"]) and bedA() == a and undo_n() == h0 and J("document.querySelectorAll('#aibar [data-ai-proposal]').length") == 1 and btn == "Refine"
                return {"ok": ok, "first": {"id": st["p1"]["id"], "areaDeltaM2": st["p1"]["areaDeltaM2"]}, "now": {"id": p and p["id"], "areaDeltaM2": p and p["areaDeltaM2"], "summary": p and p["summary"]}, "sendButtonReads": btn, "bedUnchanged": bedA() == a, "picture": pic}

            @step("6.4", "click Apply; then Undo", "the bed grows by the previewed amount as ONE undo entry named as a fixture proposal; Undo restores the area exactly")
            def _():
                a = bedA(); h0 = undo_n(); n = bar_tap("#aibar [data-ai-apply]", lambda: ai()["proposal"] is None, 0.5); b = bedA(); h1 = undo_n(); label = attr("#work [data-undo]", "title"); state = attr("#aibar", "data-state"); pic = fx_shot("6-04-fixture-applied"); tap("#work [data-undo]", 0.4); u = bedA()
                return {"ok": n == 1 and abs((b["area"] - a["area"]) - st["p2"]["areaDeltaM2"]) < 0.011 and h1 == h0 + 1 and "fixture proposal" in (label or "") and state == "applied" and u["area"] == a["area"] and not has("#aibar [data-ai-proposal]:not([hidden]) [data-ai-apply]"), "areaM2": {"before": a["area"], "applied": b["area"], "previewedDelta": st["p2"]["areaDeltaM2"], "afterUndo": u["area"]}, "undoEntries": [h0, h1], "undoLabel": label, "barState": state, "picture": pic}

            @step("6.5", "preview again, click Discard", "nothing changes: same bed, same undo history; the bar says discarded")
            def _():
                a = bedA(); h0 = undo_n(); p = preview(); n = bar_tap("#aibar [data-ai-discard]", lambda: ai()["proposal"] is None); state = attr("#aibar", "data-state")
                return {"ok": n == 1 and bool(p) and p["ok"] == "true" and bedA() == a and undo_n() == h0 and state == "discarded" and ai()["proposal"] is None and not visible("#aibar [data-ai-proposal]"), "proposalWas": p and p["summary"], "barState": state, "bedUnchanged": bedA() == a}

            @step("6.6", "preview again, then try to change the bed by hand while the proposal waits: click Offset +0.5 in the tools; then Discard", "one decision at a time: the hand edit is refused with a reason, the bed is unchanged and the proposal is still there to apply or discard; Discard needs one click")
            def _():
                a = bedA(); p = preview(); tap('#work [data-offset="0.5"]', 0.4); b = bedA(); u = ui(); x = ai(); note = text("#aibar .aimsg"); pic = fx_shot("6-05-hand-edit-while-proposal")
                refused = x["proposal"] is not None and b == a and "proposal" in ((u["message"] or {}).get("text") or "").lower()
                n = bar_tap("#aibar [data-ai-discard]", lambda: ai()["proposal"] is None) if x["proposal"] is not None else None
                out = {"ok": bool(p) and refused and n == 1 and bedA() == a, "clicksNeededOnDiscard": n, "proposalWas": p and p["summary"], "bedAreaM2": [a["area"], b["area"]], "handEditWritten": b["rev"] != a["rev"], "proposalStillOpen": x["proposal"] is not None, "applyStillOffered": has("#aibar [data-ai-proposal]:not([hidden]) [data-ai-apply]"), "barNote": note, "hintLine": (u["message"] or {}).get("text"), "barState": attr("#aibar", "data-state"), "picture": pic}
                return out

            @step("6.7", "the same by another hand route: Offset +0.25 first, preview, then click Undo in the tools (the bed goes back one revision under the proposal)", "the proposal is dropped with a note; Apply is no longer possible; nothing of the proposal was written")
            def _():
                tap('#work [data-offset="0.25"]', 0.4); a = bedA(); p = preview(); tap("#work [data-undo]", 0.4); b = bedA(); x = ai(); note = text("#aibar .aimsg"); hist = ai()["history"][-1]; pic = fx_shot("6-06-fixture-stale")
                return {"ok": bool(p) and p["ok"] == "true" and b["rev"] != a["rev"] and x["proposal"] is None and "dropped" in (note or "").lower() and not has("#aibar [data-ai-proposal]:not([hidden]) [data-ai-apply]") and attr("#aibar", "data-state") == "discarded" and hist["kind"] == "discarded", "bedRevision": [a["rev"], b["rev"]], "barNote": note, "lastSessionNote": hist, "barState": attr("#aibar", "data-state"), "picture": pic}

            @step("6.8", "preview again, then click Lawn 06 on the drawing", "the proposal is dropped because the selection changed; the bed is unchanged")
            def _():
                a = bedA(); h0 = undo_n(); p = preview(); click_lawn("cp.mm.06", 3.0); x = ai(); note = text("#aibar .aimsg"); pic = fx_shot("6-07-fixture-selection-changed")
                return {"ok": bool(p) and p["ok"] == "true" and x["proposal"] is None and "the selection changed" in (note or "") and bedA() == a and undo_n() == h0 and view()["sel"] == ["cp.mm.06"] and ui()["selBed"] is None, "barNote": note, "selection": view()["sel"], "bedUnchanged": bedA() == a, "picture": pic}

            @step("6.9", "with Lawn 06 selected and no bed selected: a fixture (written in this harness) that widens the bed on Lawn 04", "the card says it goes beyond what was selected; there is no plain Apply, only Apply to that scope too; that button applies it as one undo step")
            def _():
                a = bedA(); h0 = undo_n(); attach("scopeMismatch (harness-written)", [{"stop": "tool_use", "message": "Fixture: widens a bed on another lawn than the one selected.", "toolCalls": [{"id": "fx.s1", "name": "buffer", "arguments": {"bedId": st["bed"], "distanceM": 0.25}}]}])
                say("Widen the bed by a quarter metre"); p = card(); pic = fx_shot("6-08-fixture-scope-mismatch"); mid = bedA(); n = bar_tap("#aibar [data-ai-apply-scope]", lambda: ai()["proposal"] is None, 0.5); b = bedA(); h1 = undo_n(); tap("#work [data-undo]", 0.4); u = bedA()
                return {"ok": n == 1 and bool(p) and p["ok"] == "true" and p["scopeOk"] == "false" and bool(p["mismatch"]) and "Lawn 04" in p["mismatch"] and not p["apply"] and p["applyScope"] and bool(p["fixture"]) and mid == a and b["area"] > a["area"] and h1 == h0 + 1 and u["area"] == a["area"], "clicksNeededOnApplyToThatScopeToo": n, "card": p, "areaM2": {"before": a["area"], "appliedToThatScope": b["area"], "afterUndo": u["area"]}, "picture": pic}

            @step("6.10", "clear the selection (× of the Lawn 06 chip); the bedsTwoOps fixture: edge bands on Lawn 06 and a bed on Lawn 04", "ONE proposal of two operations; Apply writes both beds as one undo entry; Undo removes both")
            def _():
                nx = bar_tap('#aibar [data-chip="scope"] button.cx', lambda: view()["sel"] == []); n0 = len(beds()); h0 = undo_n(); geom = J("(() => { const r = [[106, -1.5], [112, -1.5], [112, 1.5], [106, 1.5]].map(([u, v]) => GP.site.xy(u, v)); return { type: 'Polygon', coordinates: [[...r, r[0]]] }; })()")
                attach("bedsTwoOps", fill(FX["bedsTwoOps"]["replies"], {"$GEOM_L04": geom})); say("Edge planting on Lawn 06 and one bed on Lawn 04"); p = card(); mid = len(beds()); pic = fx_shot("6-09-fixture-two-operations"); na = bar_tap("#aibar [data-ai-apply]", lambda: ai()["proposal"] is None, 0.5); b = beds(); h1 = undo_n(); fx_shot("6-10-fixture-two-operations-applied"); tap("#work [data-undo]", 0.4); n2 = len(beds())
                return {"ok": [nx, na] == [1, 1] and bool(p) and p["ok"] == "true" and p["operations"] == ["edgeBand", "createBed"] and bool(p["fixture"]) and mid == n0 and len(b) == n0 + 2 and h1 == h0 + 1 and n2 == n0 and undo_n() == h0, "clicksNeeded": {"chipX": nx, "apply": na}, "card": p, "beds": {"before": n0, "whileProposed": mid, "applied": len(b), "afterUndo": n2}, "newBeds": [[k["name"], k["area"], k["lawns"]] for k in b[n0:]], "undoEntries": [h0, h1], "picture": pic}

            @step("6.11", "a fixture (written in this harness) of two operations whose second is not valid: a bed on Lawn 04, then buffer of bed.999", "the whole proposal is not valid: the card says which operation failed, offers no Apply, and nothing is written (not even the first operation)")
            def _():
                n0 = len(beds()); h0 = undo_n(); geom = J("(() => { const r = [[114, -1.5], [118, -1.5], [118, 1.5], [114, 1.5]].map(([u, v]) => GP.site.xy(u, v)); return { type: 'Polygon', coordinates: [[...r, r[0]]] }; })()")
                attach("invalidSecondOperation (harness-written)", [{"stop": "tool_use", "message": "Fixture: the second operation names a bed that does not exist.", "toolCalls": [{"id": "fx.i1", "name": "createBed", "arguments": {"geometry": geom, "name": "Never written (fixture)"}}, {"id": "fx.i2", "name": "buffer", "arguments": {"bedId": "bed.999", "distanceM": 0.5}}]}])
                say("A bed on Lawn 04 and widen bed 999"); p = card(); pic = fx_shot("6-11-fixture-invalid-operation"); n1 = len(beds()); nd = bar_tap("#aibar [data-ai-discard]", lambda: ai()["proposal"] is None)
                return {"ok": nd == 1 and bool(p) and p["ok"] == "false" and bool(p["error"]) and "Operation 2 of 2" in p["error"][1] and not p["apply"] and not p["applyScope"] and n1 == n0 and undo_n() == h0 and len(beds()) == n0, "card": p, "beds": [n0, n1], "undoEntries": [h0, undo_n()], "picture": pic}

            @step("6.12", "Conditions, click Lawn 06; the conditionsRecord fixture: soil moisture wet on Lawn 06", "a read round, then a proposal that names the affected cells and is marked as a fixture; Apply makes the moisture row known as one undo step; Undo makes it unknown again")
            def _():
                tap('#modes [data-step="conditions"]', 0.35); click_lawn("cp.mm.06", 3.0); title = text("#dinspect [data-inspector-title]"); h0 = undo_n(); attach("conditionsRecord", fill(FX["conditionsRecord"]["replies"], {"$LAWN06": "cp.mm.06"})); say(FX["conditionsRecord"]["request"]); p = card(); r0 = rows()["soilMoisture"]; pic = fx_shot("6-12-fixture-condition-proposal")
                na = bar_tap("#aibar [data-ai-apply]", lambda: ai()["proposal"] is None, 0.5); r1 = rows()["soilMoisture"]; h1 = undo_n(); n1 = recs_n(); fx_shot("6-13-fixture-condition-applied"); tap("#work [data-undo]", 0.4); r2 = rows()["soilMoisture"]
                cells = p["records"][0]["cells"] if p and p["records"] else 0
                return {"ok": na == 1 and title == "Lawn 06" and bool(p) and p["ok"] == "true" and p["scopeOk"] == "true" and bool(p["fixture"]) and p["operations"] == ["proposeConditionRecord"] and p["rounds"] == 2 and cells > 0 and p["drawn"]["records"] == 1 and r0 == "unknown" and r1 == "known" and h1 == h0 + 1 and n1 == 1 and r2 == "unknown" and recs_n() == 0, "card": p, "affectedCells": cells, "moistureRow": {"proposed": r0, "applied": r1, "afterUndo": r2}, "undoEntries": [h0, h1], "picture": pic}

            @step("6.13", "read what the fixtures were given, and the bar's label, at the end of the journey", "every fixture call stayed inside the page (a function call, no network); no request body carries a model, a key, a system prompt or a tool list; the label still says fixture")
            def _():
                lg = J("window.__fx.log.map((b) => Object.keys(b))"); bad = [k for b in lg for k in b if k in ("model", "tools", "system", "max_tokens", "apiKey")]; a = ai()
                return {"ok": len(lg) > 0 and bad == [] and a["backend"] == "fixture" and text("#aibar [data-ai-label]") == "Test fixture · not AI" and a["requests"] == len(lg), "fixtureCalls": len(lg), "bodyKeysSeen": sorted({k for b in lg for k in b}), "forbiddenKeys": bad, "label": text("#aibar [data-ai-label]"), "note": "provider.requests counts calls of the attached fixture function on this harness page; none of them is a network request (see step 5.6)"}

            return {"harness": True, "fixtures": ["widenBed", "widenMore", "bedsTwoOps", "conditionsRecord", "scopeMismatch (harness-written)", "invalidSecondOperation (harness-written)", "placeholder"], "recording": "recordings/6-fixture-proposal.webp", "frames": save_recording("6-fixture-proposal", 400, fixture=True)}

        # ================================================================ 7. window sizes: nothing overlaps, the target is in the free part, small windows use drawers
        @journey("7", "Window sizes")
        def _():
            origin = f"http://{HOST}:{PORT}"; c.call("Storage.clearDataForOrigin", origin=origin, storageTypes="local_storage"); load("step=beds"); record(); st = {}

            @step("7.1", "1440x900, Beds: Polygon, a bed on Lawn 06; switch the view to Zones (this browser profile keeps the design for the next loads)", "one bed on Lawn 06, saved in this browser; zones on")
            def _():
                p = deep("cp.mm.06", 4.0); tap('#work [data-draw-shape="polygon"]'); polygon(rect_at(p, 3, 2)); b = beds(); st["bed"] = b[0]["id"] if b else None; st["at"] = p; tap('#dinspect [data-view-switch] button[data-zones="1"]', 0.6); u = ui(); saved = J("Object.keys(localStorage).length")
                return {"ok": len(b) == 1 and b[0]["lawns"] == ["cp.mm.06"] and u["zones"] is True and saved > 0, "bed": b, "zones": u["zones"], "storedKeys": saved}

            for (w, h) in ((1440, 900), (1280, 800), (1024, 768)):
                @step(f"7.{2 if w == 1440 else 3 if w == 1280 else 4}a", f"{w}x{h}: open Beds with zones, select the bed in the Inspector, click Fit; click Axo, then Plan", "no two of the panels (tools, inspector, command bar, mode tabs, stages, view switch, tool buttons, title) overlap; the fitted target is inside the free rectangle and under no panel; the view switch and Fit can be clicked")
                def _(w=w, h=h):
                    load("step=beds&zones=1", (w, h)); n = len(beds()); tap(f'#dinspect [data-beds] li[data-bed="{st["bed"]}"]', 0.4); rv = reach('#views [data-v="axo"]'); rf = reach("#btnFit"); tap("#btnFit", 0.5); rep = fit_report(); ov = overlaps(); u = ui(); pic = shot(f"7-beds-zones-{w}x{h}")
                    tap('#views [data-v="axo"]', 0.5); v1 = view()["view"]; tap('#views [data-v="plan"]', 0.5); v2 = view()["view"]
                    return {"ok": n == 1 and u["selBed"] == st["bed"] and u["zones"] is True and ov["hit"] == [] and len(ov["shown"]) == 8 and bool(rep) and rep["inside"] and rep["coveredBy"] == [] and rv["ok"] and rf["ok"] and [v1, v2] == ["axo", "plan"], "window": [w, h], "overlapping": ov["hit"], "panels": ov["shown"], "fit": rep, "viewSwitch": [v1, v2], "picture": pic}

                @step(f"7.{2 if w == 1440 else 3 if w == 1280 else 4}b", f"{w}x{h}: Conditions, click Lawn 06, click Fit", "the same: nothing overlaps, Lawn 06 is inside the free rectangle and under no panel, the view switch and Fit can be clicked")
                def _(w=w, h=h):
                    tap('#modes [data-step="conditions"]', 0.4); tap("#btnFit", 0.4); click_lawn("cp.mm.06", 3.0); title = text("#dinspect [data-inspector-title]"); tap("#btnFit", 0.5); rep = fit_report(); ov = overlaps(); rv = reach('#views [data-v="plan"]'); rf = reach("#btnFit"); pic = shot(f"7-conditions-{w}x{h}")
                    return {"ok": title == "Lawn 06" and ov["hit"] == [] and len(ov["shown"]) == 8 and bool(rep) and rep["target"] == {"kind": "ids", "ids": ["cp.mm.06"]} and rep["inside"] and rep["coveredBy"] == [] and rv["ok"] and rf["ok"], "window": [w, h], "overlapping": ov["hit"], "panels": ov["shown"], "fit": rep, "picture": pic}

            for (w, h) in ((760, 900), (390, 844)):
                @step("7.5" if w == 760 else "7.6", f"{w}x{h}: open Beds with zones; click the bed on the drawing; open Tools, then Inspector, then close; go to Conditions and click Fit", "both panels start closed, so the drawing can be reached; opening Tools closes the Inspector and the other way round; the command bar, the mode tabs, the view switch and Fit can be reached")
                def _(w=w, h=h):
                    load("step=beds&zones=1", (w, h)); d0 = attr("#app", "data-drawer"); closed = [visible("#work"), visible("#dinspect")]; need = ["#aibar textarea[data-ai-input]", '#modes [data-step="conditions"]', '#modes [data-step="beds"]', '#views [data-v="plan"]', '#views [data-v="axo"]', "#btnFit", '#modes [data-drawer-toggle="tools"]', '#modes [data-drawer-toggle="inspect"]']
                    r0 = {k: reach(k) for k in need}; pic0 = shot(f"7-narrow-{w}x{h}-closed"); snap()
                    s = click_ground(J(f"(() => {{ const b = GP.design.ui.bbox({q(st['bed'])}); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; }})()")); sel = ui()["selBed"]
                    tap('#modes [data-drawer-toggle="tools"]', 0.4); d1 = [attr("#app", "data-drawer"), visible("#work"), visible("#dinspect")]; r1 = {k: (lambda v: True if v["ok"] else v.get("why"))(reach(k)) for k in need}; pic1 = shot(f"7-narrow-{w}x{h}-tools")
                    tap('#modes [data-drawer-toggle="inspect"]', 0.4); d2 = [attr("#app", "data-drawer"), visible("#work"), visible("#dinspect")]; r2 = {k: (lambda v: True if v["ok"] else v.get("why"))(reach(k)) for k in need}; zc = has('#dinspect [data-zone-classes="bed"]'); pic2 = shot(f"7-narrow-{w}x{h}-inspector")
                    tap('#modes [data-drawer-toggle="inspect"]', 0.4); d3 = [attr("#app", "data-drawer"), visible("#work"), visible("#dinspect")]
                    tap('#modes [data-step="conditions"]', 0.4); stp = ui()["step"]; tap("#btnFit", 0.5); rep = fit_report(); tap('#views [data-v="axo"]', 0.5); v1 = view()["view"]; tap('#views [data-v="plan"]', 0.5); v2 = view()["view"]; pic3 = shot(f"7-narrow-{w}x{h}-conditions")
                    tog = ['#modes [data-drawer-toggle="tools"]', '#modes [data-drawer-toggle="inspect"]']
                    ok = d0 == "none" and closed == [False, False] and all(v["ok"] for v in r0.values()) and sel == st["bed"] and d1 == ["tools", True, False] and d2 == ["inspect", False, True] and d3 == ["none", False, False] and zc and all(r1[k] is True and r2[k] is True for k in tog) and stp == "conditions" and [v1, v2] == ["axo", "plan"] and bool(rep) and rep["inside"]
                    return {"ok": ok, "window": [w, h], "drawerAtStart": d0, "panelsShownAtStart": closed, "reachableWhenClosed": {k: (v["ok"] if v["ok"] else v.get("why")) for k, v in r0.items()}, "bedSelectedByAClickOnTheDrawing": sel == st["bed"], "toolsOpen": d1, "inspectorOpen": d2, "closedAgain": d3, "reachableWithToolsOpen": r1, "reachableWithInspectorOpen": r2, "fitInConditions": rep, "viewSwitch": [v1, v2], "pictures": [pic0, pic1, pic2, pic3]}

            c.resize(1440, 900, 1); close_page(); c.call("Storage.clearDataForOrigin", origin=origin, storageTypes="local_storage")
            return {"recording": "recordings/7-window-sizes.webp", "frames": save_recording("7-window-sizes", 520)}

        # ================================================================ 5 (end). what the pages of this run counted and what left them: after the last journey
        close_page(); c.tag = "end"; time.sleep(0.6)
        for _i in range(3): c.eval("1")      # read the protocol events that are still waiting
        net = c.net; hosts = {}; non_get = []; turn = []; api = {}; local = []
        for r in net:
            u = urlparse(r["url"])
            if u.scheme in ("data", "blob", "about"): local.append([u.scheme, r["url"][:60], r["journey"]]); continue
            hosts[u.hostname or u.scheme] = hosts.get(u.hostname or u.scheme, 0) + 1
            if r["method"] != "GET": non_get.append([r["method"], r["url"][:200], r["journey"]])
            if "/turn" in r["url"]: turn.append([r["method"], r["url"][:200], r["journey"]])
            if "/api/" in u.path:
                k = f"{r['method']} {u.path}"; e = api.setdefault(k, {"count": 0, "status": []}); e["count"] += 1; s = c.status.get(r["id"])
                if s is not None and s not in e["status"]: e["status"].append(s)
        per = {}
        for r in net: per[r["journey"]] = per.get(r["journey"], 0) + 1
        ai_requests = sum(p["requests"] for p in pages if not p["harness"]); fixture_calls = sum(p["requests"] for p in pages if p["harness"])
        log["network"] = {"how": "CDP Network.requestWillBeSent of every page of this run (documents, modules, data, fetch, XHR, beacons); WebSockets through Network.webSocketCreated", "requests": len(net) - len(local), "hosts": hosts, "nonGet": non_get, "turnRequests": turn, "apiPaths": api, "webSockets": c.sockets, "dataOrBlobUrls": {"count": len(local), "note": "addresses that are their own content (data:, blob:): nothing is requested from any host", "list": local}, "perJourney": per}
        log["aiRequests"] = ai_requests; log["fixtureTransportCalls"] = {"count": fixture_calls, "note": "calls of the hand-written fixture function inside the harness page of journey 6; not network requests, not a model"}; log["pages"] = pages
        if want("5"):
            c.tag = "5"

            @step("5.5", "add up what every page of this run counted (GP.design.ai.state() read before each page was left)", "0 turns sent by any page that was not the fixture harness; every such page was offline with no backend")
            def _():
                plain = [p for p in pages if not p["harness"]]
                return {"ok": len(plain) > 0 and ai_requests == 0 and all(p["live"] is False and p["backend"] == "none" for p in plain), "pages": len(pages), "pagesWithoutHarness": len(plain), "turnsSent": ai_requests, "healthProbes": sum(p["probes"] for p in pages), "harnessPages": [{"query": p["query"], "fixtureFunctionCalls": p["requests"], "backend": p["backend"]} for p in pages if p["harness"]]}

            @step("5.6", "read the network record of the whole run" + (" (only the journeys run)" if ONLY else " (all seven journeys)"), "every request went to 127.0.0.1; none was anything but a GET; none had /turn in its address; under /api/ at most GET /api/ai/health, which this static server answers with 404; no WebSocket")
            def _():
                ok = sum(hosts.values()) == len(net) - len(local) > 0 and list(hosts) == [HOST] and non_get == [] and turn == [] and set(api) <= {"GET /api/ai/health"} and all(e["status"] in ([404], []) for e in api.values()) and c.sockets == []
                return {"ok": ok, "requests": len(net) - len(local), "hosts": hosts, "nonGet": non_get, "turnRequests": turn, "apiPaths": api, "webSockets": c.sockets, "perJourney": per}

        log["firstClickLost"] = {"count": len(lost), "note": "controls of the command bar on which ONE real click did nothing and a second click was needed (the step that made the click fails); empty when every click worked", "list": [{"step": a, "control": b} for a, b in lost]}
        log["consoleErrors"] = c.errors; log["userAgent"] = J("navigator.userAgent"); log["gl"] = J("(() => { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return 'no webgl2'; const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()")
    srv.shutdown()
    by = {}
    for s in log["steps"]: by.setdefault(s["journey"], []).append(s)
    for n, ss in by.items():
        jn = log["journeys"].setdefault(n, {}); jn["steps"] = sorted(ss, key=lambda s: [int(x) if x.isdigit() else 99 for x in s["id"].replace("a", ".1").replace("b", ".2").split(".")]); jn["passed"] = sum(1 for s in ss if s["ok"]); jn["total"] = len(ss)
    del log["steps"]
    ok = sum(j.get("passed", 0) for j in log["journeys"].values()); total = sum(j.get("total", 0) for j in log["journeys"].values())
    log["totals"] = {"passed": ok, "total": total, "failed": [s["id"] for j in log["journeys"].values() for s in j.get("steps", []) if not s["ok"]], "perJourney": {n: f"{j.get('passed', 0)}/{j.get('total', 0)}" for n, j in sorted(log["journeys"].items())}}
    log["finished"] = time.strftime("%Y-%m-%d %H:%M:%S"); log["seconds"] = round(time.time() - t_run, 1)
    print(f"\n{ok}/{total} steps passed in {log['seconds']} s; failed: {log['totals']['failed']}; per journey: {log['totals']['perJourney']}")
    print(f"network: {log['network']['requests']} requests, hosts {log['network']['hosts']}, non-GET {len(log['network']['nonGet'])}, /turn {len(log['network']['turnRequests'])}, api {log['network']['apiPaths']}; AI requests {log['aiRequests']}; console errors: {log['consoleErrors']}")
    if not ONLY: json.dump(log, open(os.path.join(OUT, "e2e.json"), "w"), indent=1)
    else:
        part = os.path.join(tempfile.gettempdir(), "phase02_2-e2e-partial.json"); json.dump(log, open(part, "w"), indent=1); print("partial run: e2e.json left as it is; this run is in " + part)
    sys.exit(0 if ok == total and not log["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
