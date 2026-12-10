"""Before / after pictures for the Phase 01 final visual refinement (same viewport, same addresses).

    .venv/bin/python tools/main_mall/final_shots.py --old --set before   # on the earlier build (commit 0f74ad3)
    .venv/bin/python tools/main_mall/final_shots.py --set after          # on the new build
    .venv/bin/python tools/main_mall/final_shots.py --pairs              # side-by-side sheets -> docs/main-mall/qa/final/

The full-size before / after pictures stay in private-inputs/main-mall/final-shots/ (not committed, 2880 px each);
the committed record is the set of side-by-side sheets. Every picture is an address of the app. Addresses that only the new build understands (scope=, the water
target) are marked NEW and skipped with --old.
"""
import argparse, json, os, sys, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

SIZE = (1440, 900)
SOIL = ("soilMoisture", "soilPH", "soilCharacteristics")
SHOTS = [
    # name, query, new-only, note
    ("plan", "view=plan", False, "Plan, default orientation"),
    ("axo", "", False, "Axo, default"),
    ("axo-selected", "sel=section.4", False, "Axo, Section 4 selected"),
    ("elevation", "view=plan&env=elevation:0.85", False, "Elevation with the site"),
    ("slope", "view=plan&env=slope:0.85", False, "Slope with the site"),
    ("sun", "view=plan&env=sunExposure:0.85&day=summer-solstice&variant=seasonal", False, "Sun exposure, 21 June, seasonal canopy"),
    ("sun-winter", "view=plan&env=sunExposure:0.85&day=winter-solstice&variant=seasonal", False, "Sun exposure, 21 December"),
    ("prox-path", "view=plan&env=proximity:0.85&target=path", False, "Distance to paths"),
    ("prox-building", "view=plan&env=proximity:0.85&target=building", False, "Distance to buildings"),
    ("prox-treeCrown", "view=plan&env=proximity:0.85&target=treeCrown", False, "Distance to tree crowns"),
    ("prox-treeTrunk", "view=plan&env=proximity:0.85&target=treeTrunk", False, "Distance to tree trunks"),
    ("prox-fixed", "view=plan&env=proximity:0.85&target=fixed", False, "Distance to fixed elements"),
    ("prox-water", "view=plan&env=proximity:0.85&target=water", True, "Distance to water features"),
    ("soil-moisture", "view=plan&env=soilMoisture:1", False, "Soil moisture: unknown"),
    ("soil-ph", "view=plan&env=soilPH:1", False, "Soil pH: unknown"),
    ("soil-characteristics", "view=plan&env=soilCharacteristics:1", False, "Soil characteristics: unknown"),
    ("alone-elevation", "view=plan&base=&env=elevation:0.85", False, "Elevation, data only"),
    ("alone-slope", "view=plan&base=&env=slope:0.85", False, "Slope, data only"),
    ("alone-sun", "view=plan&base=&env=sunExposure:0.85&day=summer-solstice&variant=seasonal", False, "Sun exposure, data only"),
    ("alone-prox-path", "view=plan&base=&env=proximity:0.85&target=path", False, "Distance to paths, data only"),
    ("scope-site", "view=plan&env=slope:0.85&scope=site&sel=section.4", False, "Analysis scope: entire site"),
    ("scope-plantable", "view=plan&env=slope:0.85&scope=plantable&sel=section.4", True, "Analysis scope: plantable areas"),
    ("scope-selected", "view=plan&env=slope:0.85&scope=selected&sel=section.4", True, "Analysis scope: selected area"),
    ("scope-selected-empty", "view=plan&env=slope:0.85&scope=selected", True, "Analysis scope: selected, nothing selected"),
    ("multi", "view=plan&env=elevation:0.85,sunExposure:0.85&day=summer-solstice&variant=seasonal", False, "Two layers at once"),
    ("axo-sun", "env=sunExposure:0.85&day=summer-solstice&variant=seasonal", False, "Sun exposure in the axonometric view"),
    ("axo-elevation", "env=elevation:0.85", False, "Elevation in the axonometric view"),
    ("plan-north-up", "view=plan&north=up", False, "Plan, grid north up"),
    ("layers-open", "view=plan&env=slope:0.85&layers=1", False, "Layers panel open"),
]


def take(c, base, name, query, out, scale):
    c.resize(SIZE[0], SIZE[1], scale)
    c.goto(f"{base}?{query}{'&' if query else ''}motion=0")
    c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=120)
    c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
    time.sleep(0.6)
    c.eval("window.GP.view.scene().renderNow()")
    path = os.path.join(out, name + ".png"); c.screenshot(path)
    return path


def pairs(root, o):
    from PIL import Image, ImageDraw
    b, a = (os.path.join(root, d) for d in ("before", "after")); os.makedirs(o, exist_ok=True); index = []
    for name, q, new, note in SHOTS:
        pa, pb = os.path.join(a, name + ".png"), os.path.join(b, name + ".png")
        if not os.path.exists(pa):
            continue
        ia = Image.open(pa).convert("RGB"); w = 1200; h = int(ia.height * w / ia.width)
        ia = ia.resize((w, h), Image.LANCZOS)
        ib = Image.open(pb).convert("RGB").resize((w, h), Image.LANCZOS) if os.path.exists(pb) else None
        sheet = Image.new("RGB", (w * 2 + 12, h + 34), "white"); d = ImageDraw.Draw(sheet)
        if ib is not None:
            sheet.paste(ib, (0, 34))
        else:
            d.text((w // 2 - 120, h // 2), "not available in the earlier build", fill=(120, 120, 120))
        sheet.paste(ia, (w + 12, 34))
        d.text((10, 10), f"BEFORE   {note}", fill=(60, 60, 60)); d.text((w + 22, 10), f"AFTER   {note}   ?{q}", fill=(60, 60, 60))
        sheet.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(os.path.join(o, name + ".png"), optimize=True)
        index.append({"name": name, "query": q, "note": note, "before": ib is not None, "file": f"{name}.png"})
    meta = {k: json.load(open(os.path.join(root, k, "shots.json"))) for k in ("before", "after") if os.path.exists(os.path.join(root, k, "shots.json"))}
    ver = {k: sorted({json.dumps(s["dataVersions"], sort_keys=True) for s in v["shots"]}) for k, v in meta.items()}
    json.dump({"viewport": SIZE, "sheet": "before (left) and after (right), each 1200 px wide", "dataVersions": ver, "sameDataBeforeAndAfter": len({tuple(v) for v in ver.values()}) == 1,
               "taken": {k: v["taken"] for k, v in meta.items()}, "pairs": index}, open(os.path.join(o, "pairs.json"), "w"), indent=1)
    print(len(index), "pairs written to", os.path.relpath(o, ROOT), "| same data before and after:", len({tuple(v) for v in ver.values()}) == 1)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out"); ap.add_argument("--set", default="after", choices=("before", "after")); ap.add_argument("--old", action="store_true", help="earlier build: skip addresses it does not understand")
    ap.add_argument("--only"); ap.add_argument("--port", type=int, default=8819); ap.add_argument("--scale", type=int, default=2)
    ap.add_argument("--pairs", action="store_true")
    a = ap.parse_args()
    root = os.path.join(ROOT, "private-inputs", "main-mall", "final-shots")
    if a.pairs:
        return pairs(root, os.path.join(ROOT, "docs", "main-mall", "qa", "final"))
    out = a.out or os.path.join(root, a.set); os.makedirs(out, exist_ok=True)
    srv = serve.make(a.port); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{a.port}/index.html"; only = set(a.only.split(",")) if a.only else None; log = []
    with Chrome(SIZE[0], SIZE[1], a.scale) as c:
        for name, q, new, note in SHOTS:
            if (only and name not in only) or (a.old and new):
                continue
            t = time.time(); p = take(c, base, name, q, out, a.scale)
            ver = json.loads(c.eval("JSON.stringify({g: GP.site.doc.site.geometryVersion, t: GP.site.doc.site.terrainVersion, s: GP.site.doc.environment.sunExposure.analysisVersion})"))
            log.append({"name": name, "query": q, "note": note, "file": os.path.relpath(p, ROOT), "dataVersions": ver, "seconds": round(time.time() - t, 1)})
            print(name, log[-1]["seconds"], "s")
        errs = list(c.errors)
    if not only:
        json.dump({"taken": time.strftime("%Y-%m-%d %H:%M:%S"), "viewport": SIZE, "deviceScaleFactor": a.scale, "browser": "headless Chrome, ANGLE Metal",
                   "shots": log, "consoleErrors": errs}, open(os.path.join(out, "shots.json"), "w"), indent=1)
    print("console errors:", errs)
    srv.shutdown()


if __name__ == "__main__":
    main()
