"""Pictures of the running app at the two section seams, on site data 1.0 and 1.1 (same camera, same steps).

    .venv/bin/python tools/phase02/shots_framework.py        # docs/phase-02/audit/app-*.png + app_shots.json

They show what the audit figures show, in the product itself: the classes (Conditions), a bed adopted from each
whole lawn piece (Beds) and its overlay, beside the diagonal path between Sections 4 and 5 and at the cairn.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"
PORT = 8836
VIEWS = {"S4S5": (137.5, 0.0, 7, ["cp.mm.05", "cp.mm.06"]), "S3S4": (62.76, 0.0, 8, ["cp.mm.03a", "cp.mm.03b"])}


def main():
    out = os.path.join(ROOT, "docs", "phase-02", "audit"); os.makedirs(out, exist_ok=True)
    srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    index = {"runner": "headless Chrome over CDP, ANGLE Metal, 1440 x 900, device scale 1", "taken": time.strftime("%Y-%m-%d %H:%M:%S"), "shots": []}
    with Chrome(1440, 900, 1) as c:
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))   # noqa: E731

        def settle(t=0.4): c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"); time.sleep(t)
        def P(u, v): return J(f"GP.view.screenOf(...GP.site.xy({u}, {v}))")
        for dv in ("1.0", "1.1"):
            for seam, (u, v, clicks, pieces) in VIEWS.items():
                for step in ("conditions", "beds", "overlay"):
                    c.goto(f"http://127.0.0.1:{PORT}/index.html?step={step}&view=plan&data={dv}&motion=0&store=0"); c.wait_for(READY, timeout=90); settle(0.3)
                    if step != "conditions":
                        for pid in pieces:
                            c.eval(f"(() => {{ const T = GP.design.workspace.tools; T.commit(T.preview({{ type: 'wholePiece', extentIds: ['{pid}'] }}).id); }})()")
                        c.eval("GP.design.ui.instance().refresh ? GP.design.ui.instance().refresh() : 0"); settle(0.3)
                    x, y = P(u, v)
                    for _ in range(clicks): c.wheel(x, y, -260); time.sleep(0.05)
                    settle(0.5); c.mouse("mouseMoved", 720, 880); settle(0.2)
                    c.eval("GP.view.scene().renderNow()"); f = f"app-{seam}-{step}-data-{dv}.png"; c.screenshot(os.path.join(out, f))
                    st = J("({ data: GP.site.doc.site.dataVersion || '1.0.0', plantableM2: GP.site.getDesignExtent('all').areaM2, cells: GP.design.getCells('all', { compact: true }).length, beds: GP.design.getBeds().map((b) => [b.bedId, b.areaM2, b.frameworkIds]), overlayClosed: GP.design.getBeds().map((b) => GP.design.getBedOverlay(b.bedId, { fragments: false }).closure.closed) })")
                    index["shots"].append({"file": f, "seam": seam, "step": step, **st}); print(f, st, flush=True)
        if c.errors: print("console:", c.errors[-5:])
        index["consoleErrors"] = c.errors
    srv.shutdown()
    json.dump(index, open(os.path.join(out, "app_shots.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
