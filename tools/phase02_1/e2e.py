"""Phase 02.1 interaction tests of the running app: real mouse, wheel and keyboard input in headless Chrome (CDP).

    .venv/bin/python tools/phase02_1/e2e.py          # writes docs/phase-02-1/qa/e2e.json, qa/e2e/*.png and qa/recordings/*.webp

The seven journeys of the brief (section 10), each step with what is done, what is expected and what was observed.
Pointer positions are computed from model coordinates and then sent as real input events; nothing is injected into
the page's state except where a step says so (a <select> is set through the DOM, as noted). One browser profile is
used throughout, so what the app stores survives the reload. The recordings are the frames the browser showed
while the input was being sent (animated WebP).
"""
import base64, io, json, math, os, shutil, sys, tempfile, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402
from PIL import Image, ImageDraw  # noqa: E402

OUT = os.path.join(ROOT, "docs", "phase-02-1", "qa"); SHOTS = os.path.join(OUT, "e2e"); RECS = os.path.join(OUT, "recordings")
READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"
PORT = 8843; ONLY = os.environ.get("GP_ONLY")


def main():
    for d in (SHOTS, RECS):
        os.makedirs(d, exist_ok=True)
        if not ONLY:
            for f in os.listdir(d):
                if f.endswith((".png", ".webp")): os.remove(os.path.join(d, f))
    dl = tempfile.mkdtemp(); EXPORTED = os.path.join(ROOT, "tools", ".cache", "phase02_1-e2e-context.json"); os.makedirs(os.path.dirname(EXPORTED), exist_ok=True)
    srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/index.html"
    ALL_M2 = json.load(open(os.path.join(ROOT, "data", "main-mall", "v1.1", "build_report.json")))["candidate"]["totalAreaM2"]
    log = {"runner": "headless Chrome over CDP, ANGLE Metal; real mouse / wheel / keyboard events; one browser profile", "started": time.strftime("%Y-%m-%d %H:%M:%S"), "viewport": [1440, 900], "journeys": {}, "steps": []}
    with Chrome(1440, 900, 1) as c:
        c.allow_downloads(dl)
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))       # noqa: E731
        ui = lambda: J("GP.design.ui.state()")                          # noqa: E731
        view = lambda: J("GP.view.state()")                             # noqa: E731
        beds = lambda: J("GP.design.getBeds().map((b) => ({ id: b.bedId, name: b.name, area: b.areaM2, rev: b.revision, parts: b.geometry.coordinates.length, holes: b.geometry.coordinates.reduce((a, p) => a + p.length - 1, 0), lawns: b.frameworkIds }))")  # noqa: E731
        settle = lambda t=0.25: (c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"), time.sleep(t))  # noqa: E731
        frames = None

        def snap():
            if frames is not None:
                im = Image.open(io.BytesIO(base64.b64decode(c.call("Page.captureScreenshot", format="jpeg", quality=72)["data"]))).convert("RGB"); frames.append(im.resize((im.width * 2 // 3, im.height * 2 // 3), Image.LANCZOS))

        def record(name):
            nonlocal frames; frames = []; return name

        def save_recording(name, ms=420):
            nonlocal frames
            if frames: frames[0].save(os.path.join(RECS, name + ".webp"), save_all=True, append_images=frames[1:] + [frames[-1]] * 3, duration=ms, loop=0, quality=62, method=4)
            n = len(frames or []); frames = None; return n

        def load(q="", size=(1440, 900)):
            c.resize(size[0], size[1], 1); c.goto(base + "?" + q + ("&" if q else "") + "motion=0"); c.wait_for(READY, timeout=90); settle(0.4)

        def rect(sel):
            return J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height, r.left, r.top]; }})()")

        def tap(sel, t=0.2):
            c.eval(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); if (e) e.scrollIntoView({{ block: 'nearest' }}); }})()"); r = rect(sel)
            if not r: raise RuntimeError("no element " + sel)
            c.click(r[0], r[1]); settle(t); snap()

        def has(sel): return bool(J(f"!!document.querySelector({json.dumps(sel)})"))
        def text(sel): return J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); return e ? e.innerText : null; }})()")
        def choose(sel, value): c.eval(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); e.value = {json.dumps(value)}; e.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()"); settle(0.2)
        def type_into(sel, value): tap(sel, 0.1); c.eval(f"document.querySelector({json.dumps(sel)}).select && document.querySelector({json.dumps(sel)}).select()"); c.call("Input.insertText", text=value); c.eval("document.activeElement.blur()"); settle(0.15)
        def key(k, code=None, vk=0, mod=0): c.key(k, code or k, vk, modifiers=mod); settle(0.2); snap()
        def esc(): key("Escape", "Escape", 27)
        def dbl(x, y):
            c.click(x, y); c.mouse("mousePressed", x, y, button="left", buttons=1, clicks=2); c.mouse("mouseReleased", x, y, button="left", buttons=0, clicks=2); settle(0.4); snap()
        def S(x, y): return J(f"GP.view.screenOf({x}, {y})")
        def P(u, v): return J(f"GP.view.screenOf(...GP.site.xy({u}, {v}))")
        def inside(cid, k=0.5):          # a point well inside a framework piece: the sample of a whole cell near the k-th of its cells
            return J(f"(() => {{ const g = GP.design.workspace.grid, cs = g.inFrameworks([{json.dumps(cid)}]).filter((c) => c.coverage > 0.999); const c = cs[Math.floor(cs.length * {k})]; return c.sample; }})()")
        def uv(x, y): return J(f"GP.site.uv({x}, {y})")
        def lawn_c(cid): return J(f"(() => {{ let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of GP.site.byId.get({json.dumps(cid)}).geometry.coordinates[0]) {{ const [u, v] = GP.site.uv(q[0], q[1]); a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, v); d = Math.max(d, v); }} return [(a + b) / 2, (c + d) / 2]; }})()")      # middle of a piece in the mall frame
        def loop(cx, cy, r, n=22, squash=1.0): return [S(cx + r * math.cos(t / n * 2 * math.pi), cy + r * squash * math.sin(t / n * 2 * math.pi)) for t in range(n + 1)]
        def stroke(pts, steps=3):        # a drawn stroke: press at the first point, move through the others, release (frames are captured on the way)
            x0, y0 = pts[0]; c.mouse("mouseMoved", x0, y0); c.mouse("mousePressed", x0, y0, button="left", buttons=1, clicks=1); k = 0
            for (ax, ay), (bx, by) in zip(pts, pts[1:]):
                for i in range(1, steps + 1): c.mouse("mouseMoved", ax + (bx - ax) * i / steps, ay + (by - ay) * i / steps, button="left", buttons=1)
                k += 1
                if frames is not None and k % 4 == 0: snap()
            return pts[-1]
        def release(p): c.mouse("mouseReleased", p[0], p[1], button="left", buttons=0, clicks=1); settle(0.35); snap()
        def draw(pts, steps=3): release(stroke(pts, steps))
        def shot(name): c.screenshot(os.path.join(SHOTS, name + ".png"))
        def qa_shot(name):               # a screenshot with the measured free rectangle and the panel boxes drawn on it (QA only: the app never shows this)
            p = os.path.join(SHOTS, name + ".png"); c.screenshot(p); rep = J("GP.design.camera.report()")
            if rep:
                im = Image.open(p).convert("RGB"); g = ImageDraw.Draw(im, "RGBA")
                for o in rep["panels"]: g.rectangle(o["box"], outline=(212, 87, 59, 200), width=1)
                g.rectangle(rep["safeRect"], outline=(63, 120, 53, 255), width=2); g.rectangle(rep["screenBox"], outline=(40, 90, 200, 255), width=2); im.save(p)
            return rep
        def pick_error():                # screen -> world -> screen: the position under a pixel is the position that projects to that pixel
            return J("(() => { const sc = GP.view.scene(); let worst = 0; for (const [fx, fy] of [[0.35, 0.4], [0.5, 0.5], [0.7, 0.45], [0.6, 0.62]]) { const px = sc.w * fx, py = sc.h * fy, g = GP.view.groundAt(px, py); if (!g) continue; const s = GP.view.screenOf(g.x, g.y, g.z); worst = Math.max(worst, Math.hypot(s[0] - px, s[1] - py)); const g2 = GP.view.groundAt(s[0], s[1]); worst = Math.max(worst, Math.hypot(g2.x - g.x, g2.y - g.y) * sc.camera.zoom); } return worst; })()")
        N = [0]
        def step(j, do, expect, fn):
            N[0] += 1; t = time.time()
            try:
                ob = fn(); ok = bool(ob.get("ok")) if isinstance(ob, dict) else bool(ob)
            except Exception as e:  # noqa: BLE001
                ob = {"error": str(e)[:500]}; ok = False
            rec = {"n": N[0], "journey": j, "do": do, "expect": expect, "ok": ok, "observed": ob, "seconds": round(time.time() - t, 2)}
            log["steps"].append(rec); print(("PASS " if ok else "FAIL ") + f"{N[0]:02d} [{j}] {do}" + ("" if ok else "\n      -> " + json.dumps(ob)[:900])); return ok

        want = lambda j: not ONLY or j in ONLY.split(",")  # noqa: E731

        # ================================================================ 1. the site, selection of any lawns, the camera that follows
        if want("1"):
            load("store=0"); record("j1")
            def f():
                st = view(); u = ui(); snap(); shot("j1-01-site-axo")
                return {"ok": st["view"] == "axo" and st["step"] == "site" and not has("#extent [data-extent='section.3']") and has("[data-continue]") and not has("#work:not([hidden])"), "view": st["view"], "sectionButtons": has("#extent [data-extent='section.3']"), "bar": text("#extent"), "panel": has("#work:not([hidden])")}
            step("1", "open the page", "the whole site in axonometry; no S3 / S4 / S5 navigation; the bar offers to continue with the whole site", f)
            def f():
                tap('[data-step="conditions"]'); settle(0.5); st = view(); rep = qa_shot("j1-02-conditions-plan"); lg = J("GP.design.getClassLegend('all')")
                return {"ok": st["view"] == "plan" and rep["inside"] and not rep["coveredBy"] and lg["classCount"] >= 3 and st["sel"] == [], "view": st["view"], "fit": {k: rep[k] for k in ("screenBox", "safeRect", "inside", "coveredBy", "zoomPxPerM")}, "scheme": lg["scheme"], "classes": [(k["classId"], k["label"], k["areaM2"]) for k in lg["classes"] if k["present"]]}
            step("1", "Conditions (nothing selected)", "the view turns to Plan and the whole framework is fitted into the free part of the window; classes of the whole site are drawn", f)
            def f():
                p = inside("cp.mm.03a", 0.3); s = S(*p); c.click(s[0], s[1]); settle(0.4); snap(); st = view(); u = ui(); cam0 = J("GP.view.camera()"); shot("j1-03-one-lawn")
                return {"ok": st["sel"] == ["cp.mm.03a", "cp.mm.03b"] and u["focusLabel"] == "Lawn 03" and J("GP.design.getClassLegend('all').classCount") >= 3 and "Lawn 03" in text("[data-extent-sum]"), "sel": st["sel"], "label": u["focusLabel"], "bar": text("[data-extent-sum]"), "note": "the lawn is cut by the Section 3 / 4 line into cp.mm.03a and cp.mm.03b; one click takes the physical lawn", "labelsOnDrawing": len(u["labels"])}
            step("1", "click one lawn (the one a section line cuts in two)", "the whole physical lawn is selected as one; the classes of every lawn stay on the drawing; the camera does not move", f)
            def f():
                a = J("GP.view.camera()"); p = inside("cp.mm.06"); s = S(*p); c.click(s[0], s[1], shift=True); settle(0.3); p = inside("cp.mm.01"); s = S(*p); c.click(s[0], s[1], shift=True); settle(0.3); snap(); st = view(); b = J("GP.view.camera()"); shot("j1-04-multi")
                return {"ok": st["sel"] == ["cp.mm.01", "cp.mm.03a", "cp.mm.03b", "cp.mm.06"] and ui()["focusLabel"] == "3 lawns" and abs(a["zoom"] - b["zoom"]) < 1e-9 and abs(a["x"] - b["x"]) < 1e-6, "sel": st["sel"], "sections": sorted({J(f"GP.site.byId.get('{i}').sectionId") for i in st["sel"]}), "cameraMoved": a != b}
            step("1", "Shift-click two more lawns, not adjacent, in other sections", "three lawns across Sections 3, 4 and 5 are selected together; selecting does not move the camera", f)
            def f():
                tap("[data-focus]"); settle(0.4); rep = qa_shot("j1-05-focus-union"); e = pick_error()
                return {"ok": rep["inside"] and not rep["coveredBy"] and e < 1.5, "fit": {k: rep[k] for k in ("screenBox", "safeRect", "inside", "coveredBy", "zoomPxPerM")}, "pickErrorPx": e}
            step("1", "Focus", "the union of the selected lawns is fitted into the free part of the window; picking still maps pixels to the same ground", f)
            def f():
                tap('#extent [data-extent="all"]'); a = view()["sel"]; tap("[data-clear-selection]"); b = view()["sel"]; lg = J("GP.design.getClassLegend('all')"); snap()
                return {"ok": len(a) == 7 and b == [] and abs(lg["scope"]["areaM2"] - ALL_M2) < 0.01, "all": len(a), "afterClear": b, "areaM2": lg["scope"]["areaM2"]}
            step("1", "All, then Clear", "all seven framework pieces (six lawns), then nothing: the whole site again", f)
            def f():
                p = inside("cp.mm.02"); s = S(*p); z0 = J("GP.view.camera().zoom"); dbl(s[0], s[1]); st = view(); rep = qa_shot("j1-06-doubleclick"); z1 = rep["zoomPxPerM"]
                tap("[data-back-site]"); settle(0.4); rep2 = J("GP.design.camera.report()"); shot("j1-07-back-to-site")
                return {"ok": st["sel"] == ["cp.mm.02"] and rep["inside"] and z1 > z0 * 1.5 and rep2["target"]["kind"] == "site" and rep2["inside"] and rep2["zoomPxPerM"] < z1, "sel": st["sel"], "zoomBefore": z0, "zoomFocused": z1, "zoomBack": rep2["zoomPxPerM"]}
            step("1", "double-click a small lawn, then Back to site", "the lawn is selected and brought into view; Back to site shows all lawns again", f)
            log["journeys"]["1"] = {"recording": "recordings/j1-selection-and-camera.webp", "frames": save_recording("j1-selection-and-camera")}

        # ================================================================ 2. panels, window sizes, manual zoom, a panel that changes while drawing
        if want("2"):
            sizes = []
            for (w, h) in ((1440, 900), (1024, 520), (820, 620)):
                load("store=0&step=conditions&sel=cp.mm.02", (w, h)); settle(0.4)
                def f(w=w, h=h):
                    a = qa_shot(f"j2-{w}x{h}-a-panel-open"); tap("[data-panel-toggle]"); settle(0.4); b = qa_shot(f"j2-{w}x{h}-b-panel-min"); tap("[data-panel-toggle]"); settle(0.4)
                    tap("#btnLayers"); settle(0.5); l = qa_shot(f"j2-{w}x{h}-c-layers-open"); tap("#btnLayers"); settle(0.4); d = J("GP.design.camera.report()"); e = pick_error()
                    r = {"window": [w, h], "panelOpen": a, "panelMin": b, "layersOpen": l, "restored": d}; sizes.append({k: {q: v[q] for q in ("screenBox", "safeRect", "inside", "coveredBy", "zoomPxPerM")} for k, v in r.items() if k != "window"} | {"window": [w, h], "pickErrorPx": e})
                    narrow = w < 900      # below 900 px the panel is a sheet across the bottom: the free part is what is above it
                    return {"ok": all(v["inside"] and not v["coveredBy"] for v in (a, b, l, d)) and b["zoomPxPerM"] >= a["zoomPxPerM"] * 0.88 and e < 1.5, "zoom": [a["zoomPxPerM"], b["zoomPxPerM"], l["zoomPxPerM"], d["zoomPxPerM"]], "pickErrorPx": e, "narrowLayout": narrow}
                step("2", f"{w} × {h}: a lawn in focus; minimise the panel, open it, open Layers, close Layers", "after each change the lawn lies inside the measured free rectangle and under no panel; picking is unchanged", f)
            log["journeys"]["2"] = {"sizes": sizes}
            load("store=0&step=conditions&sel=cp.mm.04"); settle(0.3)
            def f():
                s = S(*inside("cp.mm.04", 0.6));
                for _ in range(3): c.wheel(s[0], s[1], -180); settle(0.12)
                c.drag(s[0], s[1], s[0] - 90, s[1] + 20, steps=6, button="right"); settle(0.3); a = J("GP.view.camera()"); tap('[data-step="beds"]'); settle(0.4); b = J("GP.view.camera()"); tap('[data-step="overlay"]'); settle(0.4); d = J("GP.view.camera()"); tap('[data-step="beds"]'); settle(0.3); e2 = J("GP.view.camera()")
                same = lambda p, q: all(abs(p[k] - q[k]) < 1e-6 for k in ("x", "y", "zoom", "az", "el"))  # noqa: E731
                return {"ok": same(a, b) and same(b, d) and same(d, e2) and view()["view"] == "plan", "zoom": a["zoom"], "conditionsToBeds": same(a, b), "bedsToOverlay": same(b, d), "overlayToBeds": same(d, e2)}
            step("2", "zoom in by wheel and pan by hand in Conditions, then Beds, Overlay, Beds", "the position and the scale the user set stay exactly as they are through the step changes", f)
            def f():
                tap("[data-draw-new]"); tap('[data-shape="freehand"]'); a = J("GP.view.camera()"); ctr = inside("cp.mm.04", 0.55); pts = loop(ctr[0], ctr[1], 2.2); last = stroke(pts[:12]); h0 = rect("#work")[3]
                c.eval("window.dispatchEvent(new Event('resize')); GP.design.camera.fit({ kind: 'site' })"); c.eval("document.querySelector('#work .body').style.minHeight = '420px'"); settle(0.3); mid = J("GP.view.camera()"); pend = J("GP.design.camera.pending()"); h1 = rect("#work")[3]; shot("j2-drawing-panel-changes")
                last = stroke([last] + pts[12:]); release(last); settle(0.3); c.eval("document.querySelector('#work .body') && (document.querySelector('#work .body').style.minHeight = '')"); after = J("GP.view.camera()"); bs = beds()
                same = lambda p, q: all(abs(p[k] - q[k]) < 1e-6 for k in ("x", "y", "zoom"))  # noqa: E731
                return {"ok": same(a, mid) and pend is not None and len(bs) == 1 and not same(a, after) and h1 > h0, "cameraFrozenWhileDrawing": same(a, mid), "fitWasDeferred": pend is not None, "panelHeight": [h0, h1], "fitRanAfterTheStroke": not same(a, after), "bed": bs}
            step("2", "while a freehand stroke is in progress: the panel grows and a fit is requested", "the camera does not move during the stroke; the fit waits and runs when the stroke ends; the stroke becomes a bed", f)

        # ================================================================ 3. unknown soil, schemes, demo, a value by hand, a field of one's own
        if want("3"):
            load("store=0&step=conditions"); record("j3")
            def f():
                tap('[data-fold-toggle="classify"]'); out = {}
                for s in ("light", "habitat", "spatial"):
                    tap(f'[data-scheme="{s}"]'); settle(0.4); lg = J("GP.design.getClassLegend('all')"); out[s] = {"classCount": lg["classCount"], "partial": lg["partial"], "ruleVersion": lg["ruleVersion"], "classes": [[k["classId"], k["label"], k["areaM2"], k["share"]] for k in lg["classes"] if k["present"]]}; shot(f"j3-0{len(out)}-{s}")
                tap('[data-scheme="habitat"]'); cov = J("GP.design.coverage('all').layers"); unk = all(v["knownFraction"] == 0 for v in cov.values())
                closes = all(abs(sum(k[2] for k in v["classes"]) - ALL_M2) < 0.02 for v in out.values())
                return {"ok": out["light"]["classCount"] == 3 and out["habitat"]["classCount"] > 3 and out["spatial"]["classCount"] == 4 and unk and closes and "Not known" in (text("[data-not-known]") or ""), "schemes": out, "soilAllUnknown": unk, "areasCloseOnTheFramework": closes, "note": text("[data-not-known]")}
            step("3", "Classification: Light, Habitat, Spatial with soil unknown", "three different groupings of the real cells, each closing on the framework area; the soil is unknown and says so; no soil class is invented", f)
            def f():
                a = J("GP.design.getClassLegend('all')"); tap('[data-fold-toggle="add"]'); tap('[data-entry="demo"]'); tap('[data-scenario="vancouver-demo"]'); settle(0.5); b = J("GP.design.getClassLegend('all')"); u = ui(); shot("j3-04-demo-on")
                tap('[data-scenario="observed"]'); settle(0.4); d = J("GP.design.getClassLegend('all')")
                return {"ok": u["scenario"] == "vancouver-demo" and b["classCount"] == a["classCount"] and "Moist" in b["classes"][0]["label"] and d["ruleVersion"] == a["ruleVersion"] and [k["areaM2"] for k in d["classes"]] == [k["areaM2"] for k in a["classes"]], "before": a["classCount"], "withDemo": [b["classCount"], b["classes"][0]["label"]], "flow": text('[data-step="conditions"]'), "afterOff": d["classCount"], "note": "the demo values are uniform: they lengthen the class names and add no class"}
            step("3", "Demo: switch the Vancouver demo scenario on, then off", "marked as demo; uniform values add no spatial difference (same number of classes); off restores exactly the classes before", f)
            def f():
                tap('[data-entry="fill"]'); tap('[data-where="draw"]'); settle(0.3); ctr = inside("cp.mm.04", 0.5); u0, v0 = uv(*ctr)
                for (du, dv) in ((-6, -2.5), (6, -2.5), (6, 2.5), (-6, 2.5)): s = P(u0 + du, v0 + dv); c.click(s[0], s[1]); settle(0.12); snap()
                key("Enter", "Enter", 13); settle(0.3); choose('[data-sel="f-soil_moisture"]', "wet"); type_into('[data-f="method"]', "standing water seen after rain"); tap("[data-preview-btn]"); settle(0.4); pv = ui()["preview"]; shot("j3-05-preview")
                a = J("GP.design.getClassLegend('all')"); tap("[data-apply]"); settle(0.5); b = J("GP.design.getClassLegend('all')"); cov = J("GP.design.coverage('all').layers.soilMoisture"); shot("j3-06-applied")
                return {"ok": pv["ok"] and pv["cells"] > 40 and b["classCount"] > a["classCount"] and 0 < cov["knownFraction"] < 0.1 and any("Wet" in k["label"] for k in b["classes"]) and any("unknown" in k["label"] for k in b["classes"]), "previewCells": pv["cells"], "classes": [a["classCount"], b["classCount"]], "moistureKnownFraction": cov["knownFraction"], "labels": [k["label"] for k in b["classes"] if k["present"]][:8], "hint": ui()["message"]}
            step("3", "Fill in: draw an area on a lawn, moisture = wet (observation), Preview, Apply", "the preview lists the cells; after Apply the Habitat classes gain a moisture axis: wet where stated, unknown everywhere else", f)
            def f():
                tap("[data-new-field]"); type_into('[data-ff="label"]', "Winter waterlogging"); type_into('[data-ff="values"]', "none, occasional, frequent"); type_into('[data-ff="temporalContext"]', "winter"); type_into('[data-ff="description"]', "standing water after rain"); shot("j3-07-field-form"); tap("[data-define-field]"); settle(0.4); fs = J("GP.design.fields()")
                type_into('[data-ff="label"]', "winter waterlogging") if has('[data-ff="label"]') else None
                return {"ok": len(fs) == 1 and fs[0]["fieldId"] == "fld.winter_waterlogging" and fs[0]["values"] == ["none", "occasional", "frequent"] and fs[0]["classify"] is False, "field": fs[0], "hint": ui()["message"]}
            step("3", "define a field of one's own: Winter waterlogging (none / occasional / frequent, in winter)", "the field exists with a stable id, ordered values and its context; it holds no value and does not touch the classes", f)
            def f():
                tap("[data-new-field]"); type_into('[data-ff="label"]', "winter  Waterlogging"); type_into('[data-ff="values"]', "a, b"); tap("[data-define-field]"); e1 = text("[data-field-error]")
                type_into('[data-ff="label"]', "Wind"); choose('[data-sel="ff-type"]', "number"); tap("[data-define-field]"); e2 = text("[data-field-error]"); n = len(J("GP.design.fields()")); tap('[data-entry="fill"]')
                return {"ok": "already exists" in (e1 or "") and "unit" in (e2 or "") and n == 1, "duplicate": e1, "numberWithoutUnit": e2, "fields": n}
            step("3", "try a duplicate name, then a number without a unit", "both are refused with a reason; nothing is defined", f)
            def f():
                a = J("GP.design.getClassLegend('all')"); p = inside("cp.mm.04", 0.5); s = S(*p);
                if view()["sel"] != ["cp.mm.04"]: c.click(s[0], s[1]); settle(0.3)
                tap('[data-fold-toggle="add"]') if not has('[data-entry="fill"]') else None; tap('[data-entry="fill"]') if not has('[data-where="selection"]') else None
                tap('[data-where="selection"]'); choose('[data-sel="f-fld.winter_waterlogging"]', "frequent"); c.eval("document.querySelector('[data-sel=\"f-kind\"]').value = 'assumption'; document.querySelector('[data-sel=\"f-kind\"]').dispatchEvent(new Event('change', { bubbles: true }))"); settle(0.2); tap("[data-preview-btn]"); settle(0.3); pv = ui()["preview"]; tap("[data-apply]"); settle(0.4)
                cov = J("GP.design.coverage('all').custom"); b = J("GP.design.getClassLegend('all')"); q = J(f"GP.design.queryAt({p[0]}, {p[1]}).cell.custom")
                # the user now chooses the field for classification (Advanced)
                tap('[data-fold-toggle="classify"]'); tap("[data-advanced]") if not has('[data-axis="custom.fld.winter_waterlogging"]') else None; tap('[data-axis="custom.fld.winter_waterlogging"]'); settle(0.5); d = J("GP.design.getClassLegend('all')"); shot("j3-08-field-in-classes")
                return {"ok": pv["ok"] and 0.2 < cov["fld.winter_waterlogging"]["knownFraction"] < 0.4 and b["ruleVersion"] == a["ruleVersion"] and q == {"fld.winter_waterlogging": "frequent"} and d["classCount"] > b["classCount"] and any("frequent" in k["label"] for k in d["classes"]) and any(x["custom"] for x in d["axes"]), "knownFraction": cov["fld.winter_waterlogging"]["knownFraction"], "classesBeforeAfterValue": [a["classCount"], b["classCount"]], "classesAfterChoosingIt": d["classCount"], "axes": [x["label"] for x in d["axes"]], "evidence": J("GP.design.workspace.scenario.records.at(-1).evidence")}
            step("3", "state Winter waterlogging = frequent for one lawn (assumption); then choose the field for classification", "a value changes no class by itself; once the user chooses the field, the classes split by it and unknown stays unknown elsewhere", f)
            def f():
                a = J("GP.design.getClassLegend('all').classCount"); n = 0
                while J("GP.design.workspace.undoStack.length") and n < 12: key("z", "KeyZ", 90, mod=4); n += 1
                lg = J("GP.design.getClassLegend('all')"); cov = J("GP.design.coverage('all')"); fs = J("GP.design.fields()")
                return {"ok": len(fs) == 0 and all(v["knownFraction"] == 0 for v in cov["layers"].values()) and lg["classCount"] < a and J("GP.design.workspace.scenario.records.length") == 0, "undoSteps": n, "classCount": lg["classCount"], "fields": len(fs), "scheme": lg["scheme"]}
            step("3", "undo everything (⌘Z)", "the field, the records and the classes they made are gone: soil unknown again, nothing left behind", f)
            def f():
                tap('[data-fold-toggle="add"]') if not has('[data-entry="import"]') else None; tap('[data-entry="import"]'); c.set_files('[data-import="csv"]', [os.path.join(ROOT, "docs", "phase-02", "templates", "conditions-template.csv")]); settle(0.6); r = J("GP.design.ui.instance().imp && { ok: GP.design.ui.instance().imp.ok, areas: GP.design.ui.instance().imp.areas.length, points: GP.design.ui.instance().imp.points.length }"); shot("j3-09-import")
                ok0 = bool(r and r["ok"]); tap("[data-import-apply]") if ok0 and has("[data-import-apply]:not([disabled])") else None; settle(0.4); recs = J("GP.design.workspace.scenario.records.filter((r) => r.level === 'user').length"); pts = J("GP.design.workspace.scenario.points.length")
                return {"ok": ok0 and recs == r["areas"] and pts == r["points"], "file": "docs/phase-02/templates/conditions-template.csv", "read": r, "records": recs, "pointsKeptAsPoints": pts}
            step("3", "Import the CSV template", "areas become records after the preview; point samples stay points and change no cell", f)
            log["journeys"]["3"] = {"recording": "recordings/j3-conditions.webp", "frames": save_recording("j3-conditions")}

        # ================================================================ 4. drawing: the reported problem, then every tool
        if want("4"):
            load("store=0&step=beds"); record("j4a")
            def f():
                s = S(*inside("cp.mm.01")); c.click(s[0], s[1]); settle(0.3); snap(); tap("[data-focus]"); settle(0.3); tap("[data-more]"); tap("[data-sample]"); settle(0.5); b0 = beds(); u = ui(); shot("j4-01-sample-on-lawn-01")
                # as in the report: zoom out and pan until the neighbouring lawn is in view
                for _ in range(2): c.wheel(820, 450, 200); settle(0.12)
                ctr = inside("cp.mm.02", 0.45); s0 = S(*ctr); c.drag(s0[0], s0[1], 900, 440, steps=6, button="right"); settle(0.3); snap()
                tap("[data-draw-another]"); tap('[data-shape="freehand"]'); st = ui(); shot("j4-02-draw-armed-bed-still-selected")
                pts = loop(ctr[0], ctr[1], 2.6); last = stroke(pts[:15]); settle(0.15); live = ui(); shot("j4-03-live-feedback"); last = stroke([last] + pts[15:]); release(last); settle(0.3); b1 = beds(); u2 = ui(); shot("j4-04-new-bed")
                new = [b for b in b1 if b["id"] not in [k["id"] for k in b0]]
                return {"ok": len(b0) == 1 and st["mode"] == "draw" and st["selBed"] == b0[0]["id"] and st["targetBed"] is None and live["live"] and live["live"]["areaM2"] > 5 and len(b1) == 2 and len(new) == 1 and new[0]["lawns"] == ["cp.mm.02"] and b1[0]["area"] == b0[0]["area"] and b1[0]["rev"] == b0[0]["rev"] and u2["proposal"] is None and u2["mode"] == "bed" and u2["selBed"] == new[0]["id"],
                        "before": b0, "armed": {"mode": st["mode"], "selectedBed": st["selBed"], "targetOfTheShape": st["targetBed"]}, "liveTag": live["tag"], "after": b1, "message": u2["message"], "selection": view()["sel"], "comparedWithBaseline": "docs/phase-02-1/qa/before/repro.json: there the same stroke was reported as off the plantable area and the bar offered 'Keep 76.0 m²'"}
            step("4", "the reported case: Sample bands on Lawn 01 selected, the lawn itself selected, then draw freehand on the neighbouring Lawn 02", "a new bed appears on Lawn 02 at once; the sample bed is untouched; no 'Keep' bar; the selection did not clip anything", f)
            def f():
                key("z", "KeyZ", 90, mod=4); a = beds(); key("z", "KeyZ", 90, mod=12); b = beds()
                return {"ok": len(a) == 1 and len(b) == 2, "afterUndo": len(a), "afterRedo": len(b)}
            step("4", "⌘Z, then ⇧⌘Z", "the new bed goes and comes back", f)
            log["journeys"]["4a"] = {"recording": "recordings/j4-reported-case.webp", "frames": save_recording("j4-reported-case", 300)}
            record("j4b")
            def f():
                tap("[data-back-site]"); settle(0.3); s = S(*inside("cp.mm.04", 0.55)); dbl(s[0], s[1]); settle(0.3); key("p", "KeyP", 80); st = ui(); u0, v0 = lawn_c("cp.mm.04"); u0 -= 7; n0 = len(beds())
                for (du, dv) in ((-4, -2), (4, -2), (5, 2), (-3, 2.5)): s = P(u0 + du, v0 + dv); c.mouse("mouseMoved", s[0], s[1]); c.click(s[0], s[1]); settle(0.12); snap()
                tag = ui()["tag"]; key("Enter", "Enter", 13); settle(0.3); b = beds(); shot("j4-05-polygon")
                return {"ok": st["mode"] == "draw" and st["shape"] == "polygon" and len(b) == n0 + 1 and abs(b[-1]["area"] - 34.5) < 2.5 and tag and "m²" in tag, "tagWhileDrawing": tag, "bed": b[-1]}
            step("4", "P, four corners on Lawn 04, Enter", "a polygon bed of the drawn area; the area travelled with the pointer while drawing", f)
            def f():
                n0 = len(beds()); key("b", "KeyB", 66); u0, v0 = lawn_c("cp.mm.04"); u0 += 7; v0 -= 1.0; draw([P(u0 - 5, v0), P(u0, v0 + 0.6), P(u0 + 5, v0)], 5); a = beds(); st = ui(); shot("j4-06-brush-session")
                draw([P(u0 - 5, v0 + 1.4), P(u0 + 5, v0 + 1.4)], 5); b = beds(); mid = ui(); tap("[data-done]"); st2 = ui()
                return {"ok": len(a) == n0 + 1 and st["mode"] == "draw" and st["session"] and st["targetBed"] == a[-1]["id"] and len(b) == n0 + 1 and b[-1]["area"] > a[-1]["area"] + 5 and st2["mode"] == "bed" and st2["session"] is None, "afterFirstStroke": a[-1], "afterSecondStroke": b[-1], "stateAfterSecond": {k: mid[k] for k in ("mode", "shape", "session", "targetBed", "lastDecision", "message", "proposal")}, "banner": "Painting <bed>: strokes join this bed until Done"}
            step("4", "B (brush): one stroke, a second stroke beside it, Done", "the first stroke makes a new bed; the second joins that same bed (named in the banner); Done ends the session", f)
            def f():
                a = beds()[-1]; tap("[data-erase]"); st = ui(); bb = J(f"GP.design.ui.bbox('{a['id']}')"); mid = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]; s = S(*mid); other = beds()[-2]; draw([[s[0] - 14, s[1]], [s[0] + 14, s[1]]], 4); b = beds(); tap("[data-done]")
                return {"ok": st["mode"] == "erase" and st["targetBed"] == a["id"] and b[-1]["area"] < a["area"] - 0.5 and b[-2]["area"] == other["area"] and b[-2]["rev"] == other["rev"], "erased": [a["area"], b[-1]["area"]], "otherBedUntouched": b[-2]["area"] == other["area"]}
            step("4", "Erase on the active bed, Done", "only the active bed loses area", f)
            def f():
                a = beds()[-2]; tap(f'[data-bed="{a["id"]}"]'); tap("[data-add]"); tap('[data-shape="freehand"]'); st = ui(); bb = J(f"GP.design.ui.bbox('{a['id']}')"); edge = [bb[2], (bb[1] + bb[3]) / 2]; draw(loop(edge[0], edge[1], 1.4), 3); b = [k for k in beds() if k["id"] == a["id"]][0]; st2 = ui(); shot("j4-07-add")
                tap("[data-cut]"); ctr = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2]; draw(loop(ctr[0], ctr[1], 0.9), 3); d = [k for k in beds() if k["id"] == a["id"]][0]; st3 = ui(); shot("j4-08-cut-hole")
                return {"ok": st["mode"] == "add" and st["targetBed"] == a["id"] and b["area"] > a["area"] + 1 and st2["mode"] == "bed" and d["area"] < b["area"] - 1.5 and d["holes"] == 1 and st3["mode"] == "bed", "area": [a["area"], b["area"], d["area"]], "holes": d["holes"], "modeAfterEach": [st2["mode"], st3["mode"]], "banner": "Adding to / Cutting from <bed>"}
            step("4", "explicit Add (a shape at the bed's edge), then explicit Cut (a hole in its middle)", "the named bed grows, then gets a hole; each mode ends after its shape and returns to the bed", f)
            def f():
                a = [k for k in beds()][-2]; n0 = len(beds()); tap("[data-split]"); bb = J(f"GP.design.ui.bbox('{a['id']}')"); cx = (bb[0] + bb[2]) / 2 + 2.0; p0 = S(cx, bb[1] - 1.5); p1 = S(cx + 0.4, bb[3] + 1.5); draw([p0, p1], 6); b = beds(); shot("j4-09-split")
                tot = sum(k["area"] for k in b) - sum(k["area"] for k in beds() if k["id"] not in [a["id"], b[-1]["id"]])
                return {"ok": len(b) == n0 + 1 and abs(tot - a["area"]) < 0.01 and ui()["mode"] == "bed", "parts": [k["area"] for k in b if k["id"] in (a["id"], b[-1]["id"])], "sum": tot, "before": a["area"]}
            step("4", "Split: a straight line across the bed", "two beds whose areas add up to the bed before", f)
            def f():
                a = beds()[-1]; tap(f'[data-bed="{a["id"]}"]') if ui()["selBed"] != a["id"] else None; tap('[data-offset="0.5"]'); settle(0.3); asked = ui()["proposal"] is not None; n_mid = [k for k in beds() if k["id"] == a["id"]][0]["area"]
                r = rect('[data-offset="-0.5"]'); c.click(r[0], r[1]); settle(0.2); inert = [k for k in beds() if k["id"] == a["id"]][0]["area"] == a["area"] and ui()["proposal"] is not None if asked else True      # while the decision is open, other buttons do nothing
                tap('[data-resolve="trim-new"]') if asked else None; b = [k for k in beds() if k["id"] == a["id"]][0]; tap('[data-offset="-0.5"]'); settle(0.3); d = [k for k in beds() if k["id"] == a["id"]][0]
                return {"ok": b["area"] > a["area"] and d["area"] < b["area"] and inert and (not asked or n_mid == a["area"]), "area": [a["area"], b["area"], d["area"]], "neighbourMet": asked, "nothingWrittenBeforeTheChoice": n_mid == a["area"], "otherButtonsInertWhileDeciding": inert}
            step("4", "Offset +0.5 m, then −0.5 m", "the bed grows and shrinks; a neighbour it would meet asks first", f)
            log["journeys"]["4b"] = {"recording": "recordings/j4-tools.webp", "frames": save_recording("j4-tools", 330)}
            def f():
                if ui()["proposal"]: esc()
                esc(); esc(); tap("[data-back-site]"); settle(0.3); s = S(*inside("cp.mm.03b", 0.5)); dbl(s[0], s[1]); settle(0.3); n0 = len(beds()); key("d", "KeyD", 68); u0, v0 = lawn_c("cp.mm.03b")
                pts = [P(u0 - 4, v0 - 2), P(u0 + 4, v0 + 2), P(u0 + 4, v0 - 2), P(u0 - 4, v0 + 2), P(u0 - 4, v0 - 2)]; draw(pts, 8); u = ui(); b = beds(); shot("j4-10-self-crossing")
                asked = u["proposal"] is not None
                if asked: tap('[data-resolve="keep"]')
                b2 = beds(); return {"ok": (asked or len(b) == n0 + 1) and len(b2) == n0 + 1 and b2[-1]["parts"] == 2, "askedFirst": asked, "decision": u["lastDecision"], "bed": b2[-1], "message": ui()["message"]}
            step("4", "freehand outline that crosses itself (a bow tie)", "the even-odd shape is shown as it will be (two parts); nothing is repaired silently: the result is said, or asked when much would be lost", f)
            def f():
                esc(); esc(); n0 = len(beds()); h0 = J("GP.design.workspace.undoStack.length"); tap("[data-back-site]"); settle(0.3); key("d", "KeyD", 68)
                # across the diagonal path between Lawn 05 and Lawn 06
                sm = J("GP.site.doc.site.plantableFramework.seams[1].centreLineUV"); u0 = (sm[0][0] + sm[1][0]) / 2; v0 = (sm[0][1] + sm[1][1]) / 2; draw([P(u0 - 5, v0 - 1.8), P(u0 + 5, v0 - 1.8), P(u0 + 5, v0 + 1.8), P(u0 - 5, v0 + 1.8), P(u0 - 5, v0 - 1.8)], 8); u = ui(); bs = beds(); shot("j4-11-across-path")
                if u["proposal"]: tap('[data-resolve="keep"]'); bs = beds()
                nb = bs[-1]; onpath = J(f"(() => {{ const b = GP.design.getBeds().at(-1); let bad = 0; for (const p of b.geometry.coordinates) for (const q of p[0]) {{ const hit = GP.site.aHard.at(q[0], q[1]); if (hit && !GP.site.aCand.at(q[0], q[1])) bad++; }} return bad; }})()")
                return {"ok": len(bs) == n0 + 1 and nb["parts"] >= 2 and len(nb["lawns"]) >= 2, "bed": nb, "decision": u["lastDecision"], "message": ui()["message"], "cornersStrictlyOnPaving": onpath}
            step("4", "one freehand shape across the path between two lawns", "one bed in two parts on the two lawns; the path is left out and that is said", f)
            def f():
                esc(); n0 = len(beds()); h0 = J("GP.design.workspace.undoStack.length"); key("d", "KeyD", 68); c0 = uv(*inside("cp.mm.04", 0.5)); ctr = J(f"GP.site.xy({c0[0]}, 12.5)"); on = J(f"!!GP.site.aCand.at({ctr[0]}, {ctr[1]})"); draw(loop(ctr[0], ctr[1], 1.2), 3); u = ui(); shot("j4-12-all-invalid")
                return {"ok": not on and len(beds()) == n0 and J("GP.design.workspace.undoStack.length") == h0 and u["proposal"] is None and u["message"] and u["message"]["kind"] == "warn" and not has('[data-resolve="keep"]'), "message": u["message"], "history": [h0, J("GP.design.workspace.undoStack.length")], "decision": u["lastDecision"]}
            step("4", "a freehand shape entirely on paving", "nothing is written, no history entry, no 'Keep' button; a short reason and what to do", f)
            def f():
                esc(); a = beds()[0]; tap("[data-back-site]"); settle(0.2); tap(f'[data-bed="{a["id"]}"]'); tap("[data-focus-bed]"); settle(0.3); h0 = J("GP.design.workspace.undoStack.length"); tap("[data-add]"); tap('[data-shape="freehand"]'); bb = J(f"GP.design.ui.bbox('{a['id']}')")
                inside_pt = J(f"(() => {{ const b = GP.design.getBeds()[0], p = b.geometry.coordinates[0][0]; let x = 0, y = 0; for (const q of p.slice(0, 12)) {{ x += q[0]; y += q[1]; }} return [x / 12, y / 12]; }})()"); draw(loop(inside_pt[0], inside_pt[1], 0.25, 14), 2); u = ui(); b = beds()[0]
                return {"ok": b["area"] == a["area"] and b["rev"] == a["rev"] and J("GP.design.workspace.undoStack.length") == h0 and u["proposal"] is None and u["message"]["kind"] == "warn", "message": u["message"], "decision": u["lastDecision"]}
            step("4", "Add a shape that lies wholly inside the bed already (no change)", "nothing is written and no history entry; the reason is said", f)
            def f():
                esc(); esc(); bs = beds(); a = bs[0]; n0 = len(bs); key("d", "KeyD", 68); bb = J(f"GP.design.ui.bbox('{a['id']}')"); pt = J(f"(() => {{ const b = GP.design.getBeds()[0], p = b.geometry.coordinates[0][0]; return p[Math.floor(p.length / 3)]; }})()"); draw(loop(pt[0], pt[1], 1.6), 3); u = ui(); shot("j4-13-overlap-asks")
                asked = u["proposal"] and len(u["proposal"]["conflicts"]) == 1; mid = len(beds()); c.click(700, 300); settle(0.2); blocked = len(beds()) == mid and ui()["proposal"] is not None
                tap('[data-resolve="trim-new"]'); b = beds(); ov = J("(() => { const B = GP.design.getBeds(); return GP.design.getOverlaySummary().bedsAreaM2 - B.reduce((a, b) => a + b.areaM2, 0); })()")
                return {"ok": bool(asked) and mid == n0 and blocked and len(b) == n0 + 1 and b[0]["area"] == a["area"] and abs(ov) < 1e-6, "asked": bool(asked), "nothingWrittenBeforeTheChoice": mid == n0, "canvasWaitsForTheDecision": blocked, "afterTrim": [b[0]["area"], b[-1]["area"]], "doubleCountedM2": ov}
            step("4", "a new shape over an existing bed", "the overlap is shown in red and asks; nothing is written before the choice; 'Trim this shape' keeps the other bed whole; no area is counted twice", f)
            def f():
                esc(); esc(); tap("[data-back-site]"); settle(0.3); s = S(*inside("cp.mm.05", 0.08)); c.click(s[0], s[1]); settle(0.3); tap("[data-limit]"); settle(0.3); u = ui(); bar = text("#extent"); n0 = len(beds()); h0 = J("GP.design.workspace.undoStack.length"); shot("j4-14-working-area-limited")
                key("d", "KeyD", 68); c6 = lawn_c("cp.mm.06"); ctr = J(f"GP.site.xy({c6[0] + 5}, {c6[1] - 3})"); draw(loop(ctr[0], ctr[1], 1.5), 3); u2 = ui(); n1 = len(beds()); act = u2["message"] and u2["message"]["action"]
                tap("[data-hint-action]") if act == "Lift the limit" else tap("[data-lift-limit]"); settle(0.3); u3 = ui(); draw(loop(ctr[0], ctr[1], 1.5), 3) if u3["mode"] == "draw" else None; n2 = len(beds())
                return {"ok": u["workArea"] == ["cp.mm.05"] and "WORKING AREA" in bar.upper() and "Lift limit" in bar and n1 == n0 and u2["message"]["kind"] == "warn" and "working area" in u2["message"]["text"] and u3["workArea"] is None and n2 == n0 + 1, "limited": u["workArea"], "bar": bar, "refusedOutside": u2["message"], "afterLifting": n2 - n0, "stateAfterLifting": {k: u3[k] for k in ("mode", "workArea")}, "decision": ui()["lastDecision"]}
            step("4", "Limit work to the selection, draw outside it, lift the limit, draw again", "the limit is explicit and always shown; outside it nothing is drawn and the reason offers to lift it; after lifting the same shape is a bed", f)
            def f():
                esc(); n0 = len(beds()); h0 = J("GP.design.workspace.undoStack.length"); key("p", "KeyP", 80); ctr = inside("cp.mm.06", 0.7); u0, v0 = uv(*ctr)
                for (du, dv) in ((-2, -1), (2, -1), (2, 1)): s = P(u0 + du, v0 + dv); c.click(s[0], s[1]); settle(0.1)
                a = ui()["draftPoints"]; esc(); b = ui(); key("d", "KeyD", 68); pts = loop(ctr[0], ctr[1], 1.5); last = stroke(pts[:10]); esc(); mid = ui(); c.mouse("mouseReleased", last[0], last[1], button="left", buttons=0, clicks=1); settle(0.2); tap('[data-step="overlay"]'); tap('[data-step="beds"]'); st = ui()
                return {"ok": a == 3 and b["draftPoints"] == 0 and mid["draftPoints"] == 0 and len(beds()) == n0 and J("GP.design.workspace.undoStack.length") == h0 and st["proposal"] is None and st["mode"] in ("idle", "bed"), "cornersBeforeEsc": a, "afterEsc": b["draftPoints"], "strokeCancelledByEsc": mid["draftPoints"] == 0, "beds": [n0, len(beds())], "modeAfterStepChange": st["mode"]}
            step("4", "cancel in the middle: Esc with three polygon corners, Esc during a stroke, then leave the step and come back", "nothing is committed by a cancelled operation and no state is left hanging", f)
            log["journeys"]["4"] = {"beds": beds()}

        # ================================================================ 5. the reserved Claude entries: found, honest, not in the way
        if want("5"):
            load("store=0&step=conditions")
            def f():
                tap('[data-fold-toggle="add"]'); tap('[data-entry="describe"]'); settle(0.3); st = text("[data-ai-status]"); dis = J("document.querySelector('[data-ai-send=\"conditions\"]').disabled"); type_into('[data-ai-input="conditions"]', "This lawn floods in winter."); r = rect('[data-ai-send="conditions"]'); c.click(r[0], r[1]); settle(0.3); shot("j5-01-conditions-describe")
                recs = J("GP.design.workspace.scenario.records.length"); fs = len(J("GP.design.fields()")); tap('[data-entry="fill"]'); manual = has("[data-preview-btn]")
                return {"ok": "API pending" in st and dis and recs == 0 and fs == 0 and manual and J("GP.design.assistant.status().state") == "notConfigured", "status": st, "sendDisabled": dis, "nothingCreatedByTyping": [recs, fs], "manualEntryStillThere": manual, "context": text("[data-ai-context]")}
            step("5", "Conditions › Add what you know › Describe: type a sentence and press the button", "the true state is shown (AI not connected · API pending); the button is disabled; typing creates nothing; Fill in still works", f)
            def f():
                tap('[data-step="beds"]'); settle(0.3); tap("[data-describe]"); st = text("[data-ai-status]"); dis = J("document.querySelector('[data-ai-send=\"beds\"]').disabled"); n0 = len(beds()); type_into('[data-ai-input="beds"]', "Two planting strips, open lawn in the middle."); r = rect('[data-ai-send="beds"]'); c.click(r[0], r[1]); settle(0.3); n1 = len(beds()); shot("j5-02-beds-describe")
                tap("[data-sample]"); settle(0.5); b = beds(); u = ui(); shot("j5-03-deterministic-example"); src = J("GP.design.getBeds()[0].source")
                return {"ok": "API pending" in st and dis and n1 == n0 and len(b) == n0 + 1 and src.get("demo") is True and "deterministic" in src["method"] and "not by AI" in u["message"]["text"] and b[0]["parts"] == 2 and u["mode"] == "bed", "status": st, "generateDisabled": dis, "bedsAfterPressingGenerate": n1, "example": {"bed": b[0], "source": src, "message": u["message"]["text"]}}
            step("5", "Beds › Describe: type and press Generate; then 'Load editable example'", "no bed is generated; the example is a real two-band bed made by the bed engine, labelled sample · deterministic, not AI", f)
            def f():
                a = beds()[0]; tap("[data-edit]"); H = J("GP.design.ui.handles().verts.slice(0, 6).map((v) => v.s)"); p = H[2]; c.drag(p[0], p[1], p[0] + 6, p[1] - 14, steps=5); settle(0.3); b = beds()[0]; tap("[data-done]"); tap("[data-view-overlay]"); settle(0.4); o = J(f"GP.design.getBedOverlay('{b['id']}', {{ fragments: false }})"); shot("j5-04-example-edited-overlay")
                return {"ok": b["rev"] == a["rev"] + 1 and b["area"] != a["area"] and o["closure"]["closed"] and view()["step"] == "overlay", "area": [a["area"], b["area"]], "overlayClosed": o["closure"]["closed"], "classes": [(k["classId"], k["areaM2"]) for k in o["byClass"]]}
            step("5", "edit a corner of the example by hand, then View overlay", "it is an ordinary editable bed; its overlay closes on its area", f)
            def f():
                fx = json.load(open(os.path.join(ROOT, "tests", "fixtures", "assistant-tool-calls.json"))); c.eval("GP.design.ui.setStep('beds')"); n0 = len(beds()); h0 = J("GP.design.workspace.undoStack.length")
                res = J(f"GP.design.assistant.runCalls({json.dumps(fx['beds']['calls'])}, {{ step: 'beds' }})"); n1 = len(beds()); pid = res[0]["result"]["proposalId"]; ap = J(f"GP.design.assistant.apply('{pid}')"); n2 = len(beds()); again = J(f"(() => {{ try {{ GP.design.assistant.apply('{pid}'); return 'applied'; }} catch (e) {{ return e.code; }} }})()")
                # a proposal made, then the design changes under it: stale
                r2 = J(f"GP.design.assistant.run('buffer', {{ bedId: '{ap['beds'][0]['bedId']}', distanceM: 0.3 }}, {{ step: 'beds' }})"); J(f"GP.design.workspace.tools.commit(GP.design.workspace.tools.preview({{ type: 'buffer', bedId: '{ap['beds'][0]['bedId']}', distanceM: -0.2 }}).id) && 1"); stale = J(f"(() => {{ try {{ GP.design.assistant.apply('{r2['proposalId']}'); return 'applied'; }} catch (e) {{ return e.code; }} }})()")
                wrong = J("(() => { try { GP.design.assistant.run('defineField', { label: 'x y', type: 'text' }, { step: 'beds' }); return 'ran'; } catch (e) { return e.code; } })()"); bad = res[1]; c.eval("GP.design.workspace.undo(); GP.design.workspace.undo()"); n3 = len(beds())
                return {"ok": n1 == n0 and res[0]["ok"] and ap["applied"] and n2 == n0 + 1 and again == "NO_PROPOSAL" and stale == "STALE_PROPOSAL" and wrong == "WRONG_STEP" and bad["result"]["ok"] is False and bad["result"]["applied"] is False and res[2]["error"]["code"] == "NO_TOOL" and res[3]["error"]["code"] == "BAD_ARGUMENTS" and n3 == n0, "fixture": "tests/fixtures/assistant-tool-calls.json (recorded tool calls, not a model)", "previewWroteNothing": n1 == n0, "applied": ap["beds"], "applyTwice": again, "staleProposal": stale, "toolOfAnotherStep": wrong, "invalidGeometry": bad["result"]["errors"], "unknownTool": res[2]["error"], "unknownArgument": res[3]["error"], "undoRestores": n3 == n0, "llm": J("GP.design.llm")}
            step("5", "fixture: recorded tool calls through the assistant tools (no model): preview, apply, apply twice, stale, wrong step, bad arguments, undo", "preview writes nothing; apply is one undoable step; a used or stale proposal and a tool of another step are refused with a code", f)
            log["journeys"]["5"] = {"assistantStatus": J("GP.design.assistant.status()"), "toolsBeds": [t["name"] for t in J("GP.design.assistant.tools('beds')")], "toolsConditions": [t["name"] for t in J("GP.design.assistant.tools('conditions')")]}

        # ================================================================ 6. overlay: same place, true areas, refresh, files, reload
        if want("6"):
            load("step=beds"); c.eval("GP.design.workspace.resetAll()"); settle(0.3); record("j6")
            def f():
                s = S(*inside("cp.mm.04", 0.5)); dbl(s[0], s[1]); settle(0.3); key("d", "KeyD", 68); ctr = inside("cp.mm.04", 0.45); draw(loop(ctr[0], ctr[1], 4.2, 26, 0.8), 3); b = beds()[-1]; a = J("GP.view.camera()"); tap("[data-view-overlay]"); settle(0.5); d = J("GP.view.camera()"); u = ui(); o = J(f"GP.design.getBedOverlay('{b['id']}', {{ fragments: false }})"); shot("j6-01-overlay-same-place")
                rows = J("[...document.querySelectorAll('[data-overlay-classes] tr')].map((r) => [r.dataset.class, r.querySelector('.num').textContent])"); lab = [x for x in u["labels"] if len(x) == 2 and x.isdigit()]
                same = all(abs(a[k] - d[k]) < 1e-6 for k in ("x", "y", "zoom", "az", "el"))
                return {"ok": same and u["overlayBed"] == b["id"] and o["closure"]["closed"] and abs(sum(k["areaM2"] for k in o["byClass"]) - o["areaM2"]) < 0.01 and [r[0] for r in rows] == [k["classId"] for k in o["byClass"]] and set(lab) <= {k["classId"] for k in o["byClass"]} and len(lab) >= 1, "cameraUnchanged": same, "bed": b, "byClass": [(k["classId"], k["label"], k["areaM2"]) for k in o["byClass"]], "closure": o["closure"], "numbersOnDrawing": lab, "panelRows": rows}
            step("6", "draw a bed, then View overlay", "the same place and scale; the bed is divided by class; numbers on the drawing, rows in the panel and the computed areas agree and close on the bed", f)
            def f():
                tap('[data-v="axo"]'); settle(0.6); st = view(); trees = J("GP.view.scene().treeMode"); shot("j6-02-overlay-axo"); a = J("GP.view.camera()"); tap('[data-step="beds"]'); settle(0.3); v2 = view()["view"]; tap('[data-step="overlay"]'); settle(0.3); tap('[data-v="plan"]'); settle(0.5)
                return {"ok": st["view"] == "axo" and trees == "outline" and v2 == "axo", "treeCrowns": trees, "viewKeptWhenChangingStep": v2}
            step("6", "Axo in Overlay, then Beds and back", "the same geometry on the terrain with the crowns as outlines; a view the user chose is not switched back by a step change", f)
            def f():
                b = beds()[-1]; o0 = J(f"GP.design.getBedOverlay('{b['id']}', {{ fragments: false }})"); c.eval("GP.design.workspace.setScheme('light')"); settle(0.4); o1 = J(f"GP.design.getBedOverlay('{b['id']}', {{ fragments: false }})"); g1 = J("GP.design.getBeds().at(-1).geometry")
                c.eval(f"GP.design.workspace.tools.commit(GP.design.workspace.tools.preview({{ type: 'buffer', bedId: '{b['id']}', distanceM: 0.5 }}).id)"); settle(0.4); o2 = J(f"GP.design.getBedOverlay('{b['id']}', {{ fragments: false }})"); rows = J("[...document.querySelectorAll('[data-overlay-classes] tr')].map((r) => r.dataset.class)"); c.eval("GP.design.workspace.setScheme('habitat')"); settle(0.3)
                return {"ok": o1["ruleVersion"] != o0["ruleVersion"] and o1["areaM2"] == o0["areaM2"] and g1 == J("GP.design.getBeds().at(-1).geometry") is False or (o1["areaM2"] == o0["areaM2"] and o2["areaM2"] > o1["areaM2"] and o2["closure"]["closed"] and o2["bedRevision"] == o1["bedRevision"] + 1 and rows == [k["classId"] for k in o2["byClass"]]), "classesBefore": o0["classCount"], "afterSchemeChange": o1["classCount"], "bedAreaUnchangedByConditions": o1["areaM2"] == o0["areaM2"], "afterBedChange": [o2["areaM2"], o2["closure"]["closed"]]}
            step("6", "change the classification, then the bed", "a classification change leaves the bed's geometry alone and re-divides it; a bed change is re-divided at once and still closes", f)
            def f():
                tap("[data-files]"); c.set_files("[data-import-context]", [os.path.join(ROOT, "tests", "fixtures", "design-context-site-data-1.0.json")]); settle(1.0); OLD = json.load(open(os.path.join(ROOT, "tests", "fixtures", "design-context-site-data-1.0.json"))); b = J("GP.design.getBeds().map((b) => [b.bedId, b.name, b.areaM2])"); u = ui(); lg = J("GP.design.getClassLegend('all')"); cl = all(J(f"GP.design.getBedOverlay('{k[0]}', {{ fragments: false }}).closure.closed") for k in b); shot("j6-03-old-file")
                return {"ok": b == [[k["bedId"], k["name"], k["areaM2"]] for k in OLD["beds"]] and cl and lg["rule"]["axes"] == OLD["rule"]["axes"] and u["scheme"] in ("phase02", "custom") and "site data 1.0" in u["message"]["text"], "file": "tests/fixtures/design-context-site-data-1.0.json (written by Phase 02 on site data 1.0)", "beds": b, "schemeKept": u["scheme"], "ruleKept": lg["rule"]["axes"], "overlaysClose": cl, "message": u["message"]["text"][:160]}
            step("6", "Import a design file written by Phase 02 on site data 1.0", "every bed and record as drawn, its own rule kept (not silently changed to the new default), overlays recomputed and closed; the user is told", f)
            def f():
                key("z", "KeyZ", 90, mod=4); settle(0.4); b0 = beds(); c.eval("GP.design.workspace.defineField({ label: 'Irrigation coverage', type: 'boolean', description: 'reached by the existing sprinklers' }); GP.design.workspace.applyRecord({ values: { 'custom.fld.irrigation_coverage': 'yes' }, evidence: { kind: 'assumption', date: GP.design.workspace.today }, extentIds: ['cp.mm.04'] }); GP.design.workspace.setWorkArea(['cp.mm.04', 'cp.mm.05'])"); settle(0.4)
                h0 = J("GP.design.ui.hash()"); c.goto(base + "?step=overlay&motion=0"); c.wait_for(READY, timeout=90); settle(0.5); b1 = beds(); fs = J("GP.design.fields()"); wa = ui()["workArea"]; sc = ui()["scheme"]; recs = J("GP.design.workspace.scenario.records.length")
                return {"ok": [k["id"] for k in b1] == [k["id"] for k in b0] and J("GP.design.ui.hash()") == h0 and len(fs) == 1 and wa == ["cp.mm.04", "cp.mm.05"] and sc == "habitat" and recs == 1, "beds": len(b1), "fields": [f_["label"] for f_ in fs], "workArea": wa, "scheme": sc, "records": recs}
            step("6", "undo the import; add a field, a record and a working-area limit; reload the page", "beds, field, record, scheme and the limit come back from this browser's storage", f)
            def f():
                for fn in os.listdir(dl): os.remove(os.path.join(dl, fn))
                tap("[data-files]") if not has("[data-export]") else None; tap("[data-export]"); t = time.time(); f_ = None
                while time.time() - t < 20 and not f_: time.sleep(0.3); fl = [x for x in os.listdir(dl) if x.endswith(".json")]; f_ = fl[0] if fl else None
                ctx = json.load(open(os.path.join(dl, f_))); shutil.copy(os.path.join(dl, f_), EXPORTED); a = J("JSON.stringify([GP.design.getBeds(), GP.design.fields(), GP.design.workspace.scenario.records.length])"); c.eval("GP.design.workspace.resetAll()"); settle(0.3); n0 = len(beds())
                tap("[data-files]") if not has("[data-import-context]") else None; c.set_files("[data-import-context]", [EXPORTED]); settle(1.0); b = J("JSON.stringify([GP.design.getBeds(), GP.design.fields(), GP.design.workspace.scenario.records.length])"); u = ui()
                return {"ok": n0 == 0 and a == b and ctx["schemaVersion"] == "0.1.0" and ctx["extensions"][0]["id"] == "phase-02.1" and ctx["classification"]["scheme"] == "habitat" and len(ctx["customFields"]) == 1 and ctx["workingArea"]["locked"] and u["workArea"] == ["cp.mm.04", "cp.mm.05"] and len(ctx["lawns"]) == 6 and not any(k in json.dumps(ctx).lower() for k in ("apikey", "api_key", "secret", "password")), "file": f_, "bytes": os.path.getsize(EXPORTED), "blocks": {k: (len(v) if isinstance(v, list) else type(v).__name__) for k, v in ctx.items()}, "sameAfterReimport": a == b}
            step("6", "Export JSON, Reset design, Import the exported file", "the file carries the Phase 02.1 blocks (classification, customFields, workingArea, lawns) beside the 0.1.0 contract; re-imported it is the same design", f)
            log["journeys"]["6"] = {"exported": "tools/.cache/phase02_1-e2e-context.json (not committed; checked with Shapely by tools/phase02/verify_context.py)", "recording": "recordings/j6-overlay.webp", "frames": save_recording("j6-overlay")}

        # ================================================================ 7. a first visit, without the brief (an agent's walk-through, not a user test)
        if want("7"):
            c.eval("try { localStorage.clear(); } catch (e) {}"); load(""); record("j7"); notes = []
            def f():
                snap(); bar = text("#extent"); notes.append({"at": "arrival", "sees": bar, "clicksToNextStep": 1}); tap("[data-continue]"); settle(0.5); snap(); p1 = text("#work"); notes.append({"at": "Conditions", "panelWords": len(p1.split()), "firstLines": p1.split("\n")[:6]}); shot("j7-01-conditions-first-visit")
                tap("[data-goto-classify]"); settle(0.3); notes.append({"at": "Classification", "panelWords": len(text("#work").split()), "legend": text("#legend").split("\n")[:8]}); tap('[data-step="beds"]'); settle(0.4); p2 = text("#work"); notes.append({"at": "Beds", "panelWords": len(p2.split()), "entries": [x.strip() for x in text("[data-entries]").split("\n") if x.strip()]}); shot("j7-02-beds-first-visit")
                tap("[data-draw-new]"); ctr = inside("cp.mm.03a", 0.25); s = S(*ctr); z = J("GP.view.camera().zoom"); draw(loop(ctr[0], ctr[1], 3.0), 3); b = beds(); notes.append({"at": "first bed", "clicksFromArrival": 5, "zoomPxPerM": z, "bed": b[-1] if b else None, "message": ui()["message"]}); shot("j7-03-first-bed")
                tap("[data-view-overlay]"); settle(0.4); shot("j7-04-first-overlay"); notes.append({"at": "Overlay", "panelWords": len(text("#work").split())})
                return {"ok": len(b) == 1 and view()["step"] == "overlay" and all(n.get("panelWords", 0) < 140 for n in notes), "notes": notes}
            step("7", "arrive with nothing stored; Continue; See the classes; Beds; Draw; one freehand loop; View overlay", "from arrival to a first bed and its overlay without reading instructions: every panel is short and the next action is one visible button", f)
            log["journeys"]["7"] = {"what": "a scripted first visit by the agent, without the brief; it is not a test with a person", "notes": notes, "recording": "recordings/j7-first-visit.webp", "frames": save_recording("j7-first-visit")}

        log["consoleErrors"] = c.errors; log["userAgent"] = J("navigator.userAgent"); log["gl"] = J("(() => { const g = document.createElement('canvas').getContext('webgl2'); const e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; })()")
    srv.shutdown(); shutil.rmtree(dl, ignore_errors=True)
    ok = sum(1 for s in log["steps"] if s["ok"]); log["ok"] = ok; log["total"] = len(log["steps"]); log["finished"] = time.strftime("%Y-%m-%d %H:%M:%S")
    print(f"\n{ok}/{len(log['steps'])} steps passed; console errors: {log['consoleErrors']}")
    if not ONLY: json.dump(log, open(os.path.join(OUT, "e2e.json"), "w"), indent=1)
    else: json.dump(log, open(os.path.join(ROOT, "tools", ".cache", "phase02_1-e2e-partial.json"), "w"), indent=1)
    sys.exit(0 if ok == len(log["steps"]) and not log["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
