"""Phase 02 pictures of the running app (headless Chrome over CDP, GPU WebGL), at 1440 x 900 and 1024 x 520.

    .venv/bin/python tools/phase02/shots.py                 # docs/phase-02/qa/shots/<width>/NN-name.png + shots.json
    .venv/bin/python tools/phase02/shots.py --only 1440     # one size

The pictures use the demo design (docs/phase-02/demo/main-mall-demo-context.json), loaded through the app's own
import. Outlines in progress are drawn with real pointer events and photographed before the button is released.
"""
import argparse, json, math, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"
DEMO = "fetch('docs/phase-02/demo/main-mall-demo-context.json').then((r) => r.json()).then((c) => { GP.design.workspace.importContext(c); return true; })"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--only"); ap.add_argument("--port", type=int, default=8834); a = ap.parse_args()
    out = os.path.join(ROOT, "docs", "phase-02", "qa", "shots"); srv = serve.make(a.port); threading.Thread(target=srv.serve_forever, daemon=True).start()
    index = {"runner": "headless Chrome over CDP, ANGLE Metal, device scale 1", "taken": time.strftime("%Y-%m-%d %H:%M:%S"), "design": "docs/phase-02/demo/main-mall-demo-context.json", "shots": []}
    for W, H in [(1440, 900), (1024, 520)]:
        if a.only and str(W) != a.only: continue
        folder = os.path.join(out, str(W)); os.makedirs(folder, exist_ok=True)
        for f in os.listdir(folder):
            if f.endswith(".png"): os.remove(os.path.join(folder, f))
        with Chrome(W, H, 1) as c:
            J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))   # noqa: E731
            n = [0]

            def settle(t=0.35): c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"); time.sleep(t)
            def load(q="", demo=False):
                c.goto(f"http://127.0.0.1:{a.port}/index.html?{q}{'&' if q else ''}motion=0&store=0"); c.wait_for(READY, timeout=90); settle(0.3)
                if demo: c.eval(DEMO); settle(0.4)
            def P(u, v): return J(f"GP.view.screenOf(...GP.site.xy({u}, {v}))")
            def tap(sel):
                c.eval(f"document.querySelector({json.dumps(sel)}).scrollIntoView({{ block: 'nearest' }})"); r = J(f"(() => {{ const r = document.querySelector({json.dumps(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()"); c.click(r[0], r[1]); settle(0.2)
            def fit(): c.key("f", "KeyF", 70); settle(0.6)
            def shot(name, note):
                n[0] += 1; c.eval("GP.view.scene().renderNow()"); f = f"{n[0]:02d}-{name}.png"; c.screenshot(os.path.join(folder, f)); index["shots"].append({"size": [W, H], "file": f"shots/{W}/{f}", "note": note, "url": c.eval("location.search")}); print(W, f, flush=True)

            load(); shot("site-default", "Default: the existing site (Phase 01), with the workflow strip as the only addition")
            load("step=conditions&view=plan&sel=section.4"); fit(); shot("conditions-unknown", "Conditions, observed data, Section 4: soil unknown, two sun classes, partial classification")
            load("step=conditions&view=plan&sel=section.4", demo=True); fit(); shot("conditions-demo", "Conditions, Vancouver demo scenario with one assumed wet patch: three classes in Section 4")
            tap('[data-form-toggle]'); tap('[data-where="draw"]')
            for u, v in [(80, -5.5), (88, -5.5), (90, -1), (84, 1.5)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            x, y = P(80, -5.5); c.mouse("mouseMoved", x, y); time.sleep(0.1); c.click(x, y); settle(0.3)
            c.eval("(() => { const e = document.querySelector('[data-sel=\"f-soil_moisture\"]'); e.value = 'dry'; e.dispatchEvent(new Event('change', { bubbles: true })); })()"); settle(0.2); tap('[data-preview-btn]'); settle(0.3)
            shot("condition-input-preview", "Adding a condition: a drawn area, moisture = dry, previewed (cells, area, old and new values, coverage) before Apply")
            load("step=conditions&view=plan&sel=section.4", demo=True); fit(); x, y = P(101, -1)
            for _ in range(6): c.wheel(x, y, -260); time.sleep(0.05)
            settle(0.4); x, y = P(101.5, -1.5); c.click(x, y); settle(0.4); shot("cell-grid-inspector", "Zoomed in: cell edges, cell ids, and the inspector for one cell (class, evidence, the wet patch)")
            load("step=conditions&view=plan", demo=True); shot("classes-all-lawns", "Classes on all seven lawn pieces with the class legend (areas of the whole plantable area)")
            # outlines in progress
            load("step=beds&view=plan&sel=section.4"); fit(); tap('[data-tool="polygon"]')
            for u, v in [(98, -4), (108, -4.5), (111, 0), (104, 3)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            x, y = P(97, 1.5); c.mouse("mouseMoved", x, y); settle(0.2); shot("polygon-in-progress", "Polygon tool: four corners placed, the next edge follows the pointer; the dashed outline is the working extent")
            c.key("Escape", "Escape", 27); tap('[data-tool="freehand"]'); pts = [P(103 + 7 * math.cos(t / 30 * 2 * math.pi), 0 + 3.6 * math.sin(t / 30 * 2 * math.pi)) for t in range(24)]
            c.mouse("mouseMoved", *pts[0]); c.mouse("mousePressed", *pts[0], button="left", buttons=1, clicks=1)
            for q in pts[1:]: c.mouse("mouseMoved", *q, button="left", buttons=1); time.sleep(0.01)
            settle(0.2); shot("freehand-in-progress", "Freehand tool: the outline while the button is still down"); c.mouse("mouseReleased", *pts[-1], button="left", buttons=0, clicks=1); settle(0.4)
            tap('[data-tool="brush"]'); c.eval("GP.design.ui.selectBed(null)"); settle(0.1); pts = [P(82 + i * 1.3, -4.2 + 1.5 * math.sin(i / 2.0)) for i in range(11)] + [P(96.5, -7.6), P(99, -8.4)]
            c.mouse("mouseMoved", *pts[0]); c.mouse("mousePressed", *pts[0], button="left", buttons=1, clicks=1)
            for q in pts[1:]:
                for k in range(1, 4): c.mouse("mouseMoved", q[0], q[1], button="left", buttons=1)
                time.sleep(0.09)
            settle(0.3); shot("brush-in-progress", "Brush tool (radius 1 m) mid-stroke: painted on the lawn, hatched where the stroke leaves it"); c.mouse("mouseReleased", *pts[-1], button="left", buttons=0, clicks=1); settle(0.4)
            load("step=beds&view=plan&sel=section.4", demo=True); fit(); c.eval("GP.design.ui.selectBed('bed.003')"); settle(0.3); shot("beds-edit-corners", "Beds: the demo beds, one selected with its corner and midpoint handles")
            tap('[data-tool="polygon"]'); c.eval("GP.design.ui.selectBed(null)")
            for u, v in [(108, -3), (120, -3), (120, 2), (108, 2)]: x, y = P(u, v); c.click(x, y); time.sleep(0.08)
            c.key("Enter", "Enter", 13); settle(0.4); shot("bed-conflict", "A new outline that reaches into two beds: the real intersections are hatched and the bar asks what to do; nothing is written yet")
            load("step=overlay&view=plan&sel=section.4", demo=True); fit(); shot("overlay-section-4", "Overlay of Section 4: each bed divided by class, numbers in the parts, per-bed areas and closure in the panel")
            load("step=overlay&view=plan", demo=True); c.eval("GP.design.ui.set({ overlayBed: 'bed.002', selBed: 'bed.002' })"); settle(0.3); shot("overlay-all-lawns", "Overlay on the whole site with the area summary of all beds")
            load("step=overlay&view=plan&sel=cp.mm.04", demo=True); c.eval("GP.design.ui.set({ overlayBed: 'bed.002', selBed: 'bed.002' })"); x, y = P(103, -0.5); fit()
            x, y = P(103, -0.5)
            for _ in range(3): c.wheel(x, y, -260); time.sleep(0.05)
            settle(0.5); shot("overlay-one-bed", "One bed close up: the cell fragments inside it (cut cells keep their real part), two classes, its area summary")
            load("step=overlay&sel=section.4", demo=True); settle(0.6); shot("overlay-axo", "The same overlay in Axo: beds and classes lie on the terrain of the model")
            c.eval("GP.view.setCamera({ az: 300, el: 34, zoom: %s, x: -2, y: 14, z: 90 })" % (9 if W > 1100 else 6)); settle(0.5); shot("overlay-axo-detail", "Axo detail of Section 4 with the overlay")
            load("step=site", demo=True); shot("site-with-beds", "Back in Site: the existing-site drawing with the beds as quiet shapes")
            if c.errors: index.setdefault("consoleErrors", []).extend(c.errors)
    srv.shutdown(); json.dump(index, open(os.path.join(out, "..", "shots.json"), "w"), indent=1)
    print(len(index["shots"]), "pictures; console errors:", index.get("consoleErrors", []))


if __name__ == "__main__":
    main()
