"""Classification study on the real Main Mall cells: rule-based candidates against k-means (Phase 02.1, W2).

    .venv/bin/python tools/phase02_1/classification_study.py

Runs tools/phase02_1/study.js in headless Chrome against the repository's own modules (the same cells, values and
classify() the app uses), writes docs/phase-02-1/study/classification_study.json and draws the comparison maps
with PIL from the real cell polygons. Nothing is drawn by hand; soil is unknown and stays out of every grouping.
"""
import json, os, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

OUT = os.path.join(ROOT, "docs", "phase-02-1", "study")
COLORS = ["#E6D7AC", "#BFCBAF", "#BFD0D8", "#93AEB6", "#DDB9A0", "#C9BBD0", "#CFCB96", "#A9CCC0", "#D2CFC6", "#E3C4C4", "#B9C4DA", "#D9C6A5"]


def font(size):
    for p in ("/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/Supplemental/Arial.ttf"):
        if os.path.exists(p): return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def draw_maps(d, panels, name, title):
    M = d["maps"]; us = [q[0] for f in M["frameworkUV"] for q in f["ring"]]; vs = [q[1] for f in M["frameworkUV"] for q in f["ring"]]
    u0, u1, v0, v1 = min(us) - 2, max(us) + 2, min(vs) - 2, max(vs) + 2; k = 9; W = int((u1 - u0) * k); H = int((v1 - v0) * k); pad = 34; legend_w = 330
    img = Image.new("RGB", (W + legend_w + 30, 46 + len(panels) * (H + pad)), "white"); g = ImageDraw.Draw(img); f12, f11, f15 = font(13), font(11), font(16)
    g.text((14, 12), title, fill="#33372F", font=f15)
    P = lambda u, v, oy: ((u - u0) * k + 14, oy + (v1 - v) * k)  # noqa: E731
    for i, (key, label) in enumerate(panels):
        oy = 46 + i * (H + pad); labs = M["labels"][key]; order = []
        for l in labs:
            if l not in order: order.append(l)
        order.sort(key=lambda x: (str(type(x)), x)); area = {}
        for poly, l in zip(M["polygonsUV"], labs):
            for ring in poly:
                g.polygon([P(u, v, oy + 16) for u, v in ring], fill=COLORS[order.index(l) % len(COLORS)], outline="white")
        for fw in M["frameworkUV"]:
            g.line([P(u, v, oy + 16) for u, v in fw["ring"]], fill="#5E6B57", width=1)
        g.text((14, oy), label, fill="#33372F", font=f12)
        n = {}
        for l in labs: n[l] = n.get(l, 0) + 1
        for j, l in enumerate(order):
            y = oy + 18 + j * 15
            if y > oy + H + 16: break
            g.rectangle([W + 30, y, W + 44, y + 10], fill=COLORS[j % len(COLORS)], outline="#8A8E86")
            txt = M.get("labelText", {}).get(key, {}).get(l) if isinstance(l, str) else f"group {l + 1}"
            g.text((W + 50, y - 2), f"{txt}  ({n[l] * 100 // len(labs)} % of cells)", fill="#62665F", font=f11)
    img.save(os.path.join(OUT, name), optimize=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    srv = serve.make(8842); threading.Thread(target=srv.serve_forever, daemon=True).start()
    code = open(os.path.join(ROOT, "tools", "phase02_1", "study.js")).read()
    with Chrome(900, 600, 1) as c:
        c.goto("http://127.0.0.1:8842/tests/blank.html"); c.wait_for("document.readyState === 'complete'")
        d = json.loads(c.eval("(async () => {" + code + "\n})().then((v) => JSON.stringify(v))"))
        if c.errors: print("console:", c.errors[-5:])
    srv.shutdown()
    draw_maps(d, [("phase02", "Phase 02 default · sun at 6 h"), ("light36", "Light · sun at 3 and 6 h"), ("habitat", "Habitat (soil unknown) · sun 3 / 6 h × tree crowns"), ("spatialNoSlope", "Spatial · path edge 1 m × tree crowns"), ("spatial", "Spatial with slope 5 % added (not the default: classes under 1 %)")], "fig-1-rules.png", "Rule-based classes on the real 1 m cells (Jun 21, seasonal canopy). Main Mall runs left to right.")
    draw_maps(d, [("light36", "Rule · Light 3 / 6 h"), ("kmLight3", "k-means, k = 3 · sun on three dates"), ("habitat", "Rule · Habitat"), ("kmHabitat4", "k-means, k = 4 · sun on three dates + distance to crown edge"), ("kmAll6", "k-means, k = 6 · + slope + distance to path")], "fig-2-rules-vs-kmeans.png", "Rules against k-means on the same cells")
    maps = d.pop("maps"); json.dump(d, open(os.path.join(OUT, "classification_study.json"), "w"), indent=1)
    print(json.dumps({k: {"classes": v["classCount"], "shares": [c["share"] for c in v["classes"]], "labels": [c["label"] for c in v["classes"]], "patches<4m2": v["patchesUnder4m2"], "area<4m2": v["areaShareInPatchesUnder4m2"]} for k, v in d["rules"].items()}, indent=0))
    print("sensitivity", d["lightLimitSensitivity"])
    for r in d["kmeans"]["runs"]:
        print(r["features"], r["k"], r["sharesByArea"], "small", r["patchesUnder4m2"], r["areaShareInPatchesUnder4m2"], "seedARI", r["sameAsOtherSeedARI"], "noiseARI", r["sameUnderInputNoiseARI"], "rules", r["agreementWithRulesARI"], "loo", r["leaveOneFeatureOutARI"])


if __name__ == "__main__":
    main()
