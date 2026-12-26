"""Write the SHADE BASE of a site: what the application needs to recompute sun exposure when the designer removes one of
the site's own existing trees (01 Site Setup, tree status "Remove").

    .venv/bin/python tools/site/build_sun_base.py tools/site/sites/ubc-scarfe-courtyard.json

Why a file and not a computation in the page: the sun analysis (tools/main_mall/sun.py) marches every lattice cell towards
the sun over a 900 m square of roof zones and several thousand tree crowns. The page holds neither. But the only obstacles
a designer can change are the trees of the site model itself (layers.existingTrees). So the analysis is split in two:

  base (this file)   for every lattice cell and every sun sample: is the ray blocked by a building, or by a crown of a tree
                     that is NOT in the site model (the trees around the site)? Two bit planes per sample: the seasonal
                     canopy assumption and the all-crowns assumption. The buildings-only variant never changes.
  near (the page)    the same march, same grid, same step, against the crowns of the site's own trees that still stand
                     (src/site/sunlive.js). A sample counts as sun when neither part blocks it.

Nothing is measured or assumed here that the sun analysis did not already use: the inputs are captured from the site
build itself (the build is run again into a scratch folder and its sun.bin must come out byte-identical to the committed
one, or this script stops). Tree positions and sizes are written at full precision, so the page rasterises the crowns
exactly as the build did.

ONE POSSIBLE DIFFERENCE from the published sun.bin, measured below and written into the file (`check`): the build merges
all crowns of one leaf habit into one top and one bottom surface per 1 m cell; where a crown of the site overlaps a crown
outside it in the same cell, the merged shape can block a ray that passes between the two, and the split analysis does not.
For the Scarfe courtyard the measured difference is none: 0 of 4,544 cells in all eight planes. The application keeps the
published sun.bin while no tree is removed and uses the split analysis only after a removal.

Output (beside sun.bin): sun-base.bin, sun-base.json. The site model (site.json, sun.bin, terrain.bin) is not touched.
"""
import base64, hashlib, importlib.util, json, math, os, shutil, sys, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
SCHEMA = "pi.sun-base/1"


def load_site_build():
    spec = importlib.util.spec_from_file_location("pi_site_build", os.path.join(HERE, "build_site.py"))
    mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
    return mod


def crowns(trees, grid, dtm_shape, habits, keep):
    """The crown surfaces of tools/main_mall/sun.py build(), for the trees `keep` accepts. Same arithmetic, same order."""
    LOW = -1.0e4
    top = np.full(dtm_shape, LOW, np.float32); bot = np.full(dtm_shape, -LOW, np.float32); used = []
    for g, t in trees:
        if not t["present"] or t["leafHabit"]["value"] not in habits:
            continue
        h, a, cb = t["heightM"]["value"], t["crownRadiusM"]["value"], t["crownBaseM"]["value"]
        if h is None or a is None or cb is None or h - cb <= 0.2:
            continue
        zc = t["groundZ"] + (h + cb) / 2; c = (h - cb) / 2
        ci = (g.x - grid.x0) / grid.cell; ri = (grid.y1 - g.y) / grid.cell
        r = int(math.ceil(a / grid.cell)) + 1
        i0, i1 = max(0, int(ci) - r), min(grid.nx, int(ci) + r + 1); j0, j1 = max(0, int(ri) - r), min(grid.ny, int(ri) + r + 1)
        if i0 >= i1 or j0 >= j1:
            continue
        if not keep(t):
            continue
        xs = (np.arange(i0, i1) + 0.5 - ci) * grid.cell; ys = (np.arange(j0, j1) + 0.5 - ri) * grid.cell
        rr = (xs[None, :] ** 2 + ys[:, None] ** 2) / (a * a)
        m = rr < 1
        dz = c * np.sqrt(np.clip(1 - rr, 0, 1))
        st, sb = top[j0:j1, i0:i1], bot[j0:j1, i0:i1]
        st[m] = np.maximum(st[m], (zc + dz)[m]); sb[m] = np.minimum(sb[m], (zc - dz)[m])
        used.append((g, t))
    return (top, bot), used


def main(cfg_path):
    C = json.load(open(cfg_path)); OUT = os.path.join(ROOT, C["out"])
    site = json.load(open(os.path.join(OUT, "site.json")))
    sun_committed = open(os.path.join(OUT, "sun.bin"), "rb").read()
    S = site["environment"]["sunExposure"]

    # ---- run the site build into a scratch folder and capture what its sun analysis was given
    sb = load_site_build(); sunlib = sb.sunlib; cap = {}
    real_build = sunlib.build

    def capture(**kw):
        cap.update(kw); return real_build(**kw)
    sunlib.build = capture
    tmp = tempfile.mkdtemp(prefix="pi-sun-base-")
    try:
        cfg2 = dict(C); cfg2["out"] = tmp
        p2 = os.path.join(tmp, "config.json"); json.dump(cfg2, open(p2, "w"))
        saved = sys.stdout; sys.stdout = open(os.devnull, "w")
        try:
            sb.main(p2)
        finally:
            sys.stdout.close(); sys.stdout = saved
        rebuilt = open(os.path.join(tmp, "sun.bin"), "rb").read()
    finally:
        sunlib.build = real_build; shutil.rmtree(tmp, ignore_errors=True)
    if rebuilt != sun_committed:
        raise SystemExit("the site build no longer reproduces the committed sun.bin: rebuild the site first (tools/site/build_site.py); no base written")

    axis, grid, dtm, buildings, trees, ctx_uv, leaf_on = cap["axis"], cap["grid"], cap["dtm"], cap["buildings"], cap["trees"], cap["ctx_uv"], cap["leaf_on"]
    near_ids = {t["id"] for t in site["layers"]["existingTrees"]}

    # ---- obstacles, as in sun.build(): roof zones, and crowns split into the site's own trees and the trees around it
    LOW = -1.0e4; pairs = []
    from shapely.geometry import shape
    for g, b in buildings:
        if b["baseZ"] is None:
            continue
        for p in b["parts"]:
            pairs.append((shape(p["geometry"]), b["baseZ"] + p["heightM"]))
    pairs.sort(key=lambda t: t[1])
    bld_top = cap["rasterize_fn"](pairs, fill=LOW, dtype="float32")
    E, D = ("evergreen",), ("deciduous", None)
    far_e, _ = crowns(trees, grid, dtm.shape, E, lambda t: t["id"] not in near_ids)
    far_d, _ = crowns(trees, grid, dtm.shape, D, lambda t: t["id"] not in near_ids)
    near_e, used_e = crowns(trees, grid, dtm.shape, E, lambda t: t["id"] in near_ids)
    near_d, used_d = crowns(trees, grid, dtm.shape, D, lambda t: t["id"] in near_ids)

    # ---- lattice, as in sun.build()
    u0, v0, u1, v1 = ctx_uv; cell = sunlib.LATTICE_CELL_M
    nu = int(round((u1 - u0) / cell)); nv = int(round((v1 - v0) / cell)); N = nu * nv
    L = S["storage"]["lattice"]
    assert (nu, nv, u0, v0) == (L["nu"], L["nv"], L["u0"], L["v0"]), "lattice of the build differs from site.json"
    uu, vv = np.meshgrid(u0 + (np.arange(nu) + 0.5) * cell, v0 + (np.arange(nv) + 0.5) * cell)
    px, py = axis.xy(uu.ravel(), vv.ravel())
    pz = np.asarray(grid.sample(dtm, px, py) + sunlib.EYE_M, np.float64)
    frame = sb.frame; lon, lat = frame.ORIGIN_LON, frame.ORIGIN_LAT
    h = sunlib.STEP_MIN / 60.0
    zmax = max(float(np.nanmax(bld_top)), float(np.nanmax(far_e[0])), float(np.nanmax(far_d[0])), float(np.nanmax(near_e[0])), float(np.nanmax(near_d[0])))
    planes_pub = np.frombuffer(sun_committed, np.uint8).reshape(-1, N)
    nodata = planes_pub[S["days"][0]["planes"]["buildingsOnly"]] == S["storage"]["nodata"]

    bits = []; days = []; check = {"cells": int(N), "comparedCells": int((~nodata).sum()), "planes": {}}
    for dmeta in S["days"]:
        date = dmeta["date"]; samples = sunlib.day_samples(date, lat, lon)
        assert len(samples) == dmeta["samples"], "sample count differs from site.json"
        in_leaf = leaf_on[0] <= date[5:] <= leaf_on[1]
        acc = {"seasonal": np.zeros(N, np.float32), "allCanopy": np.zeros(N, np.float32)}; vec = []
        for mid, el, az in samples:
            azg = az - frame.CONVERGENCE_DEG
            b, (fe, fd) = sunlib.march(px, py, pz, grid.x0, grid.y1, grid.cell, bld_top, [far_e, far_d], el, azg, zmax=zmax)
            _, (ne, nd) = sunlib.march(px, py, pz, grid.x0, grid.y1, grid.cell, bld_top, [near_e, near_d], el, azg, zmax=zmax)
            base_s = b | fe | (fd if in_leaf else False); base_a = b | fe | fd
            bits.append(np.packbits(base_s, bitorder="little")); bits.append(np.packbits(base_a, bitorder="little"))
            acc["seasonal"] += h * (~(base_s | ne | (nd if in_leaf else False)))
            acc["allCanopy"] += h * (~(base_a | ne | nd))
            # the step of one grid cell towards the sun and the number of steps, exactly as march() uses them
            azr = math.radians(azg); dzs = math.tan(math.radians(el)) * grid.cell
            nsteps = int(min(sunlib.MAX_RAY_M / grid.cell, math.ceil(max(0.0, zmax - float(np.min(pz))) / dzs) + 1)) if dzs > 0 else 0
            vec.append([math.sin(azr) * grid.cell, math.cos(azr) * grid.cell, dzs, nsteps])
        for v in ("seasonal", "allCanopy"):
            a = np.round(acc[v] * 10).astype(np.uint8); pub = planes_pub[dmeta["planes"][v]]
            diff = (a != pub) & ~nodata
            check["planes"][f"{dmeta['id']}.{v}"] = {"cellsThatDiffer": int(diff.sum()), "maxDifferenceH": round(float(np.abs(a[diff].astype(int) - pub[diff].astype(int)).max()) / 10, 1) if diff.any() else 0.0}
        days.append({"id": dmeta["id"], "date": date, "deciduousInLeaf": bool(in_leaf), "samples": vec})

    tr = {}
    for habit, used in (("evergreen", used_e), ("deciduous", used_d)):
        for g, t in used:
            tr[t["id"]] = [g.x, g.y, t["groundZ"], t["heightM"]["value"], t["crownBaseM"]["value"], t["crownRadiusM"]["value"], habit]
    body = pz.astype("<f8").tobytes() + b"".join(x.tobytes() for x in bits)
    with open(os.path.join(OUT, "sun-base.bin"), "wb") as f:
        f.write(body)
    check["cellsThatDifferAnywhere"] = max(p["cellsThatDiffer"] for p in check["planes"].values())
    check["note"] = "split analysis with every tree standing, against the published sun.bin; a difference is a ray that the merged crown surfaces of the build block between a crown of the site and a crown outside it"
    meta = {
        "schema": SCHEMA, "siteId": site["site"]["id"], "forSunAnalysis": S["analysisVersion"], "file": "sun-base.bin",
        "sha256": hashlib.sha256(body).hexdigest()[:16],
        "what": "per lattice cell and sun sample: blocked by a building or by a crown of a tree outside the site model (seasonal plane, then all-crowns plane); the page adds the crowns of the site's own standing trees (src/site/sunlive.js)",
        "layout": {"groundZ": {"dtype": "float64-le", "count": int(N), "meaning": "ground elevation at the cell centre + evaluation height"},
                   "planes": {"bytesPerPlane": int((N + 7) // 8), "bitOrder": "little", "order": "day, sample, [seasonal, allCanopy]; cells in lattice order"}},
        "grid": {"x0": grid.x0, "y1": grid.y1, "cellM": grid.cell, "nx": int(grid.nx), "ny": int(grid.ny)},
        "axis": [float(axis.ox), float(axis.oy), float(axis.dx), float(axis.dy)],
        "sampleFields": ["dx", "dy", "dz", "steps"],
        "lattice": {"u0": u0, "v0": v0, "cellM": cell, "nu": nu, "nv": nv},
        "stepMin": sunlib.STEP_MIN, "maxRayM": sunlib.MAX_RAY_M,
        "days": days, "trees": tr,
        "treesOutsideTheSiteModel": "in the base planes; they cannot be removed in the application",
        "check": check,
    }
    with open(os.path.join(OUT, "sun-base.json"), "w") as f:
        json.dump(meta, f, separators=(",", ":"))
    print(json.dumps({"out": C["out"], "bytes": {"sun-base.bin": len(body), "sun-base.json": os.path.getsize(os.path.join(OUT, "sun-base.json"))},
                      "treesOfTheSite": len(tr), "samples": sum(len(d["samples"]) for d in days), "check": check}, indent=1))


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]))
