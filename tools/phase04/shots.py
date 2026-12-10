"""Phase 04 · pictures of what the placement solvers computed on the real Main Mall demo beds (headless Chrome, 127.0.0.1 only).

    .venv/bin/python tools/phase04/shots.py [output directory]        # default docs/phase-04/review

Opens the engine preview (lab/place/index.html), which builds the review case from the site model, the demo design of Phase 02
and the public knowledge seed, solves the three assignments and draws the result. One picture of the three beds together and
one per bed, each as a PNG of the whole page and as an SVG of the plan alone, plus shots.json with what the page reported
(counts, the independent check, the hash of every result). The PNGs stay local: the public-release check accepts no picture it
cannot read; the SVGs are text and go through that check like any other file.
The preview is a test harness with a picture: it is not the Composition workspace, which is not built yet. No model is called.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "docs", "phase-04", "review")); PORT = 8891
SHOTS = [("01_MainMall_three_methods", "all", "The three sample beds of the Phase 02 demo design on the Main Mall site model, with one method each: a pattern on Sample bands, a row on Sample island, an area fill on Sample across the path."),
         ("02_Area_fill_bed003", "bed.003", "Area fill: Low dry carpet on the whole of Sample across the path (two parts either side of the path). No plant between the parts."),
         ("03_Pattern_bed001", "bed.001", "Pattern fill: Flowering rhythm on the whole of Sample bands (two parts), a square grid turned to the axis of Main Mall. A point whose plant is known not to fit there is left empty."),
         ("04_Row_bed002", "bed.002", "Linear planting: Dogwood row on a centreline inside Sample island, positions by arc length.")]


def main():
    os.makedirs(OUT, exist_ok=True); srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start(); rec, errs = [], []
    with Chrome(1440, 900, 1) as c:
        for name, focus, what in SHOTS:
            c.goto(f"http://127.0.0.1:{PORT}/lab/place/index.html?focus={focus}"); c.wait_for("window.PLACE_PREVIEW && window.PLACE_PREVIEW.ready", timeout=120); time.sleep(0.5)
            info = json.loads(c.eval("JSON.stringify(window.PLACE_PREVIEW)")); c.screenshot(os.path.join(OUT, name + ".png")); errs += list(c.errors)
            # the plan itself as an SVG drawing: the same marks at the same coordinates, as text (a public-release scan can read it; it cannot read a PNG)
            svg = c.eval("(() => { const s = document.querySelector('#map svg'); if (!s) return ''; const b = s.getBoundingClientRect(), n = s.cloneNode(true); n.setAttribute('width', Math.round(b.width)); n.setAttribute('height', Math.round(b.height)); return n.outerHTML; })()")
            if svg: open(os.path.join(OUT, name + ".svg"), "w", encoding="utf-8").write('<?xml version="1.0" encoding="UTF-8"?>\n<!-- ' + what.replace("--", "-") + ' Engine preview of Phase 04 (lab/place/index.html); plants at the radius the mix gives them, at the coordinates the solver returned. -->\n' + svg + "\n")
            rec.append({"file": name + ".png", "drawing": name + ".svg" if svg else None, "shows": what, "page": info})
            print(("ok   " if info.get("ok") else "ERR  ") + name + ("" if not info.get("error") else "  " + info["error"][:400]))
    srv.shutdown()
    json.dump({"taken": time.strftime("%Y-%m-%d %H:%M:%S"), "from": "lab/place/index.html on 127.0.0.1 (engine preview, not the Composition workspace)", "note": "Real site model, the demo beds of Phase 02 read from the Spatial Design output, the public knowledge seed. Mixes are hand-written examples, not AI. No model was called.", "consoleErrors": errs[:20], "shots": rec},
              open(os.path.join(OUT, "shots.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    bad = [r for r in rec if not r["page"].get("ok")]; print(f"{len(rec) - len(bad)}/{len(rec)} pictures of a verified result; console errors: {len(errs)}; in {OUT}"); sys.exit(1 if bad or errs else 0)


if __name__ == "__main__":
    main()
