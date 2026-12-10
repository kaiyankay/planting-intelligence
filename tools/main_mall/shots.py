"""Real browser pictures of the running model (headless Chrome over CDP, GPU WebGL).

    .venv/bin/python tools/main_mall/shots.py --set before --out docs/main-mall/qa/before
    .venv/bin/python tools/main_mall/shots.py --only axo-default,plan

Each picture is an address of the app: the state lives in the URL, as in the app itself.
"""
import argparse, json, os, sys, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

SHOTS = [
    # name, query, (width, height), note
    ("axo-default", "", (1440, 900), "Default view: axonometric, existing site"),
    ("axo-detail", "az=292&el=38&zoom=11&cx=20&cy=-28&cz=90", (1440, 900), "Local detail: lawn panels, diagonal paths, oak rows"),
    ("axo-rotated", "az=22&el=32&zoom=5.2&cx=4&cy=2&cz=90", (1440, 900), "Rotated 90 degrees from the default"),
    ("axo-outline-trees", "trees=outline", (1440, 900), "Crowns as outlines: the ground reads through"),
    ("plan", "view=plan", (1440, 900), "Plan, grid north up"),
    ("plan-detail", "view=plan&az=0&el=90&zoom=9&cx=6&cy=4", (1440, 900), "Plan detail"),
    ("section-cross", "view=section&cut=cross-4", (1440, 900), "Section across Section 4, 1:1"),
    ("section-long", "view=section&cut=long", (1440, 900), "Section along the mall, 1:1"),
    ("section-long-ve5", "view=section&cut=long&ve=5", (1440, 900), "Same cut, vertical 5x (display only)"),
    ("terrain-alone", "env=elevation:1&solo=elevation&base=contours,sections", (1440, 900), "Terrain alone: elevation and contours"),
    ("env-sun-summer", "view=plan&env=sunExposure:0.9&day=summer-solstice&variant=seasonal&trees=outline", (1440, 900), "Sun exposure, 21 June, seasonal canopy"),
    ("env-sun-winter", "view=plan&env=sunExposure:0.9&day=winter-solstice&variant=seasonal&trees=outline", (1440, 900), "Sun exposure, 21 December"),
    ("env-sun-axo", "env=sunExposure:0.9&day=autumn-equinox&variant=seasonal&trees=outline", (1440, 900), "Sun exposure on the model, 22 September"),
    ("env-slope", "view=plan&env=slope:0.9&trees=outline", (1440, 900), "Slope"),
    ("env-proximity-path", "view=plan&env=proximity:0.9&target=path&trees=outline", (1440, 900), "Distance to paths"),
    ("env-proximity-crown", "view=plan&env=proximity:0.9&target=treeCrown&trees=outline", (1440, 900), "Distance to tree crowns"),
    ("env-soil-unknown", "view=plan&env=soilPH:1&trees=outline&layers=1", (1440, 900), "Soil pH: unknown (display state without evidence)"),
    ("env-multi", "view=plan&env=slope:0.6,soilMoisture:0.8&trees=outline&layers=1", (1440, 900), "Two layers at once, separate legends"),
    ("extent-one", "sel=cp.mm.04&at=14.9,-0.6", (1440, 900), "One lawn piece selected, point inspected"),
    ("extent-multi", "view=plan&sel=cp.mm.02,cp.mm.03a,cp.mm.05", (1440, 900), "Several pieces selected, extent summary"),
    ("extent-all", "sel=all", (1440, 900), "All candidate lawn selected"),
    ("inspect-tree", "obj=tree.2017", (1440, 900), "Tree record in the inspector"),
    ("narrow", "", (390, 780), "Narrow screen"),
    ("narrow-section", "view=section&cut=cross-4", (390, 780), "Narrow screen, section"),
]


def take(c, base, name, query, size, out, scale=2, wait=0.5):
    c.resize(size[0], size[1], scale)
    c.goto(f"{base}?{query}{'&' if query else ''}motion=0")
    c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=90)
    c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    time.sleep(wait)
    c.eval("window.GP.view.scene().renderNow()")
    path = os.path.join(out, name + ".png"); c.screenshot(path)
    return path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.path.join(ROOT, "docs", "main-mall", "qa"))
    ap.add_argument("--only"); ap.add_argument("--port", type=int, default=8817); ap.add_argument("--scale", type=int, default=2)
    ap.add_argument("--gpu", default="metal"); ap.add_argument("--page", default="index.html")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    srv = serve.make(a.port); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{a.port}/{a.page}"
    only = set(a.only.split(",")) if a.only else None
    log = []
    with Chrome(1440, 900, a.scale, gpu=a.gpu) as c:
        for name, q, size, note in SHOTS:
            if only and name not in only:
                continue
            t = time.time(); p = take(c, base, name, q, size, a.out, a.scale)
            st = c.eval("JSON.stringify(window.GP.view.stats())")
            log.append({"name": name, "query": q, "size": size, "note": note, "file": os.path.relpath(p, ROOT), "stats": json.loads(st), "seconds": round(time.time() - t, 1)})
            print(name, log[-1]["seconds"], "s", st)
        errs = list(c.errors)
    if not only:
        json.dump({"taken": time.strftime("%Y-%m-%d %H:%M:%S"), "browser": "headless Chrome, ANGLE " + a.gpu, "deviceScaleFactor": a.scale, "shots": log, "consoleErrors": errs}, open(os.path.join(a.out, "shots.json"), "w"), indent=1)
    print("console errors:", errs)
    srv.shutdown()


if __name__ == "__main__":
    main()
