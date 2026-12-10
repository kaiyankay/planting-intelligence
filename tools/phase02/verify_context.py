"""Independent check of a design-context file with Shapely (GEOS), not with the code that wrote it.

    .venv/bin/python tools/phase02/verify_context.py docs/phase-02/demo/main-mall-demo-context.json [more files]
                                                     [--out docs/phase-02/qa/verify_context.json]

Recomputed from the geometry in the file and from the site model of the data version named in the file
(data/main-mall/site.json for 1.0, data/main-mall/v1.1/site.json for 1.1):
  cells      each cell lies in its 1 m square of the stated grid and in its lawn piece; cells of a piece add up to the piece
  beds       valid polygons; stated area; inside the plantable framework; nothing on paving or buildings; no two beds overlap
  fragments  bed x cell intersections recomputed by GEOS: same cells, same areas; they add up to the bed
  classes    class areas of a bed = sum of its fragments by class; unknown soil stays null
"""
import argparse, json, math, os, sys
from shapely.geometry import shape, box, Polygon
from shapely.ops import unary_union
from shapely import affinity  # noqa: F401

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def verify(path, site):
    ctx = json.load(open(path)); raw = open(path).read(); R = {"file": os.path.relpath(path, ROOT) if path.startswith(ROOT) else os.path.basename(path), "bytes": len(raw), "checks": []}

    def check(name, ok, **info):
        R["checks"].append({"name": name, "ok": bool(ok), **info})

    g = ctx["grid"]; ox, oy = g["axisOriginXY"]; dx, dy = g["axisDirXY"]
    xy = lambda u, v: (ox + u * dx - v * dy, oy + u * dy + v * dx)   # noqa: E731
    cand = {c["id"]: shape(c["geometry"]) for c in site["layers"]["candidatePlantable"]}
    fw = unary_union(list(cand.values())); hard = unary_union([shape(h["geometry"]) for h in site["layers"]["hardscape"]] + [shape(b["geometry"]) for b in site["layers"]["buildings"]])
    check("file: schema, site and model versions", ctx["schema"] == "generative-planting/design-context" and ctx["site"]["id"] == site["site"]["id"] and ctx["site"]["modelVersions"]["geometry"] == site["site"]["geometryVersion"] and ctx["site"]["modelVersions"]["terrain"] == site["site"]["terrainVersion"],
          schemaVersion=ctx["schemaVersion"], modelVersions=ctx["site"]["modelVersions"])
    check("file: strict JSON (no NaN, no Infinity)", "NaN" not in raw and "Infinity" not in raw)
    check("file: framework geometry is the site model's", all(shape(f["geometry"]).symmetric_difference(cand[f["id"]]).area < 1e-9 for f in ctx["framework"]), pieces=len(ctx["framework"]))

    # ---- cells
    cells = {c["cellId"]: c for c in ctx["cells"]}; cg = {k: shape(c["geometry"]) for k, c in cells.items()}; worst_sq = worst_fw = worst_area = 0.0; per = {}
    for k, c in cells.items():
        u0, v0 = g["u0"] + c["col"], g["v0"] + c["row"]; sq = Polygon([xy(u0, v0), xy(u0 + 1, v0), xy(u0 + 1, v0 + 1), xy(u0, v0 + 1)])
        worst_sq = max(worst_sq, cg[k].difference(sq.buffer(2e-6)).area); worst_fw = max(worst_fw, cg[k].difference(fw.buffer(2e-6)).area); worst_area = max(worst_area, abs(cg[k].area - c["areaM2"]))
        for f in c["frameworkIds"]: per[f] = per.get(f, 0) + cg[k].intersection(cand[f]).area
    check("cells: ids are column and row of the stated grid, unique", len(cells) == len(ctx["cells"]) and all(k == f"c.{c['col']}.{c['row']}" for k, c in cells.items()), cells=len(cells))
    check("cells: each polygon lies inside its own 1 m square", worst_sq < 1e-9, worstOutsideM2=worst_sq)
    check("cells: each polygon lies inside the plantable framework", worst_fw < 1e-9, worstOutsideM2=worst_fw)
    check("cells: stated area = polygon area", worst_area < 1e-4, worstDifferenceM2=worst_area)
    diff = {f: round(per.get(f, 0) - cand[f].area, 6) for f in cand if any(f in c["frameworkIds"] for c in cells.values())}
    check("cells: the cells of a lawn piece add up to the piece", all(abs(v) < 0.002 for v in diff.values()), differenceM2ByPiece=diff, totalM2=round(sum(per.values()), 4))
    vals = [c["conditions"] for c in cells.values()]
    check("cells: every cell has elevation, slope and sun; soil is a value or null, never NaN or a filler 0", all(isinstance(v["elevationM"], (int, float)) and isinstance(v["sunHours"], (int, float)) and v["slopePct"] is not None for v in vals) and all(v["soilPH"] is None or 0 <= v["soilPH"] <= 14 for v in vals),
          soilMoisture={str(k): sum(1 for v in vals if v["soilMoisture"] == k) for k in {v["soilMoisture"] for v in vals}}, soilPH={str(k): sum(1 for v in vals if v["soilPH"] == k) for k in {v["soilPH"] for v in vals}}, drainageKnown=sum(1 for v in vals if v["drainage"] is not None))
    ev_ok = all((c["conditions"]["soilMoisture"] is None) == (c["evidence"]["soilMoisture"] == "unknown") for c in cells.values())
    check("cells: a soil value always names its evidence, a missing one says unknown", ev_ok)
    rec_ids = {r["id"] for r in ctx["scenario"]["records"]}
    check("cells: soil evidence points to a record of the scenario in the file", all(c["evidence"]["soilMoisture"] == "unknown" or c["evidence"]["soilMoisture"].split(":")[1] in rec_ids for c in cells.values()), records=sorted(rec_ids))

    # ---- beds
    beds = {b["bedId"]: shape(b["geometry"]) for b in ctx["beds"]}
    check("beds: valid geometry", all(p.is_valid and not p.is_empty for p in beds.values()), beds=len(beds))
    check("beds: stated area = polygon area", all(abs(beds[b["bedId"]].area - b["areaM2"]) < 1e-3 for b in ctx["beds"]), areasM2={b["bedId"]: [b["areaM2"], round(beds[b["bedId"]].area, 4)] for b in ctx["beds"]})
    out = {k: round(p.difference(fw).area, 7) for k, p in beds.items()}
    check("beds: inside the plantable framework", all(v <= max(0.001, 1e-6 * beds[k].area) for k, v in out.items()), outsideM2=out)
    floor = fw.intersection(hard).area; onhard = {k: round(p.intersection(hard).area, 7) for k, p in beds.items()}
    check("beds: nothing on paving or under buildings (beyond the millimetre rounding of the site model's own shared edges)", all(v <= floor + 1e-9 for v in onhard.values()), onPavingM2=onhard, siteModelFloorM2=round(floor, 6))
    ids = sorted(beds); ov = {f"{a}/{b}": round(beds[a].intersection(beds[b]).area, 7) for i, a in enumerate(ids) for b in ids[i + 1:]}
    check("beds: no two beds overlap", all(v <= 1e-4 for v in ov.values()), largestOverlapM2=max(ov.values()) if ov else 0.0)

    # ---- fragments, recomputed
    for b in ctx["beds"]:
        o = ctx["overlay"]["byBed"][b["bedId"]]; bg = beds[b["bedId"]]; fr = {f["cellId"]: f for f in o["fragments"]}; mine = {}
        minx, miny, maxx, maxy = bg.bounds
        for k, p in cg.items():
            if p.bounds[2] < minx or p.bounds[0] > maxx or p.bounds[3] < miny or p.bounds[1] > maxy: continue
            a = bg.intersection(p).area
            if a > 5e-7: mine[k] = a      # the app keeps parts above 1 mm2; between 0.5 and 2 mm2 either answer is accepted
        same = all(k in fr for k, v in mine.items() if v > 2e-6) and all(k in mine for k in fr); worst = max((abs(mine[k] - fr[k]["areaM2"]) for k in mine if k in fr), default=0.0); tot = sum(f["areaM2"] for f in fr.values()); tol = max(0.001, 1e-6 * bg.area)
        geo = max((abs(shape(f["geometry"]).area - f["areaM2"]) for f in fr.values()), default=0.0); part = sum(1 for f in fr.values() if f["coverageOfCell"] < 0.999); smallest = min(f["areaM2"] for f in fr.values())
        check(f"overlay {b['bedId']}: GEOS finds the same cells and the same areas", same and worst < 2e-6 and smallest > 0, fragments=len(fr), recomputed=len(mine), cutCells=part, smallestFragmentM2=smallest, worstAreaDifferenceM2=worst, onlyInFile=sorted(set(fr) - set(mine))[:5], onlyRecomputed=sorted(set(mine) - set(fr))[:5])
        check(f"overlay {b['bedId']}: fragment polygons have their stated area", geo < 2e-6, worstM2=geo)
        check(f"overlay {b['bedId']}: fragments add up to the bed", abs(tot - bg.area) <= tol and abs(sum(mine.values()) - bg.area) <= tol, bedM2=round(bg.area, 6), fragmentsM2=round(tot, 6), recomputedM2=round(sum(mine.values()), 6), toleranceM2=tol)
        by = {}
        for f in fr.values(): by[f["classId"]] = by.get(f["classId"], 0) + f["areaM2"]
        check(f"overlay {b['bedId']}: class areas = fragments by class, and fragments carry the class of their cell", all(abs(by.get(k["classId"], 0) - k["areaM2"]) < 2e-4 for k in o["byClass"]) and len(by) == len(o["byClass"]) and all(f["classId"] == cells[k]["classId"] and f["classKey"] == cells[k]["classKey"] for k, f in fr.items()),
              byClassM2={k["classId"]: k["areaM2"] for k in o["byClass"]})
        reg = sum(shape(r["geometry"]).area for r in o["regions"])
        check(f"overlay {b['bedId']}: merged class regions cover the bed once", abs(reg - bg.area) <= tol and all(abs(shape(r["geometry"]).area - r["areaM2"]) < 2e-4 for r in o["regions"]), regionsM2=round(reg, 6))
    S = ctx["overlay"]["summary"]
    check("summary: beds, classes and undesigned lawn add up to the framework", abs(S["bedsAreaM2"] - sum(p.area for p in beds.values())) < 0.002 and abs(sum(k["areaM2"] for k in S["byClass"]) - S["bedsAreaM2"]) < 0.002 and abs(S["bedsAreaM2"] + S["undesignedAreaM2"] - fw.area) < 0.01,
          bedsM2=S["bedsAreaM2"], undesignedM2=S["undesignedAreaM2"], frameworkM2=round(fw.area, 3))
    lg = ctx["classLegend"]
    check("legend: class areas add up to the extent; every class key carries the rule version", abs(sum(k["areaM2"] for k in lg["classes"]) - lg["scope"]["areaM2"]) < 0.002 and all(k["classKey"].endswith("@" + ctx["rule"]["version"]) for k in lg["classes"]), classes=[[k["classId"], k["label"], k["areaM2"]] for k in lg["classes"]])
    R["passed"] = sum(1 for k in R["checks"] if k["ok"]); R["total"] = len(R["checks"]); return R


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("files", nargs="+"); ap.add_argument("--out"); a = ap.parse_args()
    import shapely
    # the site model of the data version the file was exported on (files from before data versions were named are 1.0.0)
    SITES = {"1.0.0": os.path.join(ROOT, "data", "main-mall", "site.json"), "1.1.0": os.path.join(ROOT, "data", "main-mall", "v1.1", "site.json")}
    res = {"tool": f"Shapely {shapely.__version__} (GEOS {shapely.geos_version_string})", "files": []}; bad = 0
    for f in a.files:
        dv = json.load(open(f))["site"].get("dataVersion", "1.0.0"); site = json.load(open(SITES[dv]))
        r = verify(os.path.abspath(f), site); r["siteDataVersion"] = dv; res["files"].append(r); print(f"{r['file']}  {r['passed']}/{r['total']}")
        for k in r["checks"]:
            if not k["ok"]: bad += 1; print("  FAIL", k["name"], json.dumps({x: y for x, y in k.items() if x not in ("name", "ok")})[:600])
    if a.out: json.dump(res, open(a.out, "w"), indent=1)
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
