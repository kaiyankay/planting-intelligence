"""Layer-by-layer audit of the plantable framework of UBC Main Mall Sections 3-5.

    .venv/bin/python tools/phase02/audit_plantable.py

Follows every lawn polygon near the mall through the processing chain

    raw GIS softscape  ->  softscape layer of the site model  ->  lawn parcels  ->  candidate plantable
    (data version 1.0 and, when present, 1.1)

and writes what was kept, what was dropped and why:

    docs/phase-02/audit/plantable_audit.json    numbers per polygon and per dropped piece
    docs/phase-02/audit/fig-*.png               true-geometry overlays in the mall frame (u along the mall)

Nothing is drawn by hand: every outline in the figures is the stored geometry. The raw GIS files are read from
private-inputs/ (UBC open data, fetched by tools/main_mall/fetch_sources.py); without them the raw column is
left empty and the rest still runs.
"""
import json, math, os, sys
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools", "main_mall"))
import build_site as B  # noqa: E402
from shapely.geometry import shape, box, Polygon, LineString, Point  # noqa: E402
from shapely.ops import unary_union  # noqa: E402
from shapely import affinity  # noqa: E402
import matplotlib  # noqa: E402
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import PathPatch  # noqa: E402
from matplotlib.path import Path  # noqa: E402

V10 = os.path.join(ROOT, "data", "main-mall", "site.json")
V11 = os.path.join(ROOT, "data", "main-mall", "v1.1", "site.json")
OUT = os.path.join(ROOT, "docs", "phase-02", "audit")
r3 = lambda v: round(float(v), 3)

INK = "#2f3a33"; LINE = "#9aa39b"; LAWN = "#eef1ea"; KEPT = "#b9cdb0"; LOST = "#d9534f"; PAVE = "#ffffff"; SEC = "#b5492f"; NEW = "#3f7d4f"; SIDE = "#d8dccf"


def load_model(path):
    S = json.load(open(path)); L = S["layers"]; ma = S["georef"]["mallAxis"]
    ax = B.Axis(ma["origin"][0], ma["origin"][1], ma["dir"][0], ma["dir"][1])
    uv = lambda g: ax.geom_uv(shape(g))
    return {"doc": S, "axis": ax,
            "sections": {s["id"]: uv(s["geometry"]) for s in S["sections"]},
            "soft": {s["id"]: (uv(s["geometry"]), s) for s in L["softscape"]},
            "hard": {h["id"]: (uv(h["geometry"]), h) for h in L["hardscape"]},
            "cand": {c["id"]: (uv(c["geometry"]), c) for c in L["candidatePlantable"]},
            "parcels": L["lawnParcels"],
            "fixed": [(uv(f["geometry"]), f) for f in L["fixedElements"] if f["geometry"]["type"] != "Point"],
            "trees": [(ax.uv(*t["geometry"]["coordinates"][:2]), t) for t in L["existingTrees"]]}


def widened(sg):
    """the polygon data version 1.0 really cut with: the section outline scaled x 3 across the mall about v = 0."""
    sb = sg.bounds
    return affinity.scale(sg, xfact=1, yfact=3, origin=((sb[0] + sb[2]) / 2, 0))


def patch(ax, g, **kw):
    for p in B.polys(g):
        verts = []; codes = []
        for ring in [p.exterior] + list(p.interiors):
            c = np.asarray(ring.coords); verts += c.tolist(); codes += [Path.MOVETO] + [Path.LINETO] * (len(c) - 2) + [Path.CLOSEPOLY]
        ax.add_patch(PathPatch(Path(verts, codes), **kw))


def frame(ax, box_, title, sub=None):
    ax.set_xlim(box_[0], box_[2]); ax.set_ylim(box_[1], box_[3]); ax.set_aspect("equal")
    for s in ax.spines.values():
        s.set_color("#c9cec6"); s.set_linewidth(0.6)
    ax.tick_params(colors="#7b857c", labelsize=7, length=2)
    ax.set_xlabel("u, metres along the mall from Agricultural Road", fontsize=7.5, color="#5d675f")
    ax.set_ylabel("v, metres across", fontsize=7.5, color="#5d675f")
    ax.set_title(title, fontsize=10.5, color=INK, loc="left", pad=14 if sub else 8, fontweight="bold")
    if sub:
        ax.text(0, 1.012, sub, transform=ax.transAxes, fontsize=7.6, color="#5d675f", va="bottom")


def base(ax, M, box_, lawn_ids, lw=0.7):
    view = box(*box_)
    ax.set_facecolor("#fafaf7")
    for hid, (g, h) in M["hard"].items():
        if g.intersects(view):
            patch(ax, g.intersection(view.buffer(2)), facecolor=PAVE, edgecolor="none", zorder=1)
    for sid, (g, s) in M["soft"].items():
        if g.intersects(view):
            patch(ax, g, facecolor=LAWN if sid in lawn_ids else SIDE if s["type"] == "Lawn" else "#e6e2d3", edgecolor=LINE, linewidth=lw, zorder=2)


def main():
    os.makedirs(OUT, exist_ok=True)
    M = load_model(V10); N = load_model(V11) if os.path.exists(V11) else None
    ax0 = M["axis"]; S = M["doc"]
    sec = M["sections"]; sec_u = unary_union(list(sec.values()))
    hard_u = unary_union([g for g, h in M["hard"].values()])
    cand_u = unary_union([g for g, c in M["cand"].values()])
    lawn_ids = {p["softscapeId"] for p in M["parcels"]}
    central_u = unary_union([M["soft"][i][0] for i in lawn_ids])
    rep = {"generated": B.now(), "frame": "mall frame: u along the mall from the Agricultural Road centre line, v across (left of u); metres",
           "dataVersions": {"1.0": {"geometryVersion": S["site"]["geometryVersion"], "file": "data/main-mall/site.json"}}}
    if N:
        rep["dataVersions"]["1.1"] = {"geometryVersion": N["doc"]["site"]["geometryVersion"], "file": "data/main-mall/v1.1/site.json"}

    # ---- layer 1: raw GIS against the softscape layer of the model
    raw = None
    try:
        big = box(-450, -450, 450, 450)
        raw = {f"ss.{p['OBJECTID']}": (ax0.geom_uv(g), p) for g, p in B.load("landscape/geojson/ubcv_landscape_soft.geojson", big)}
        ctx = ax0.geom_uv(shape(S["georef"]["contextExtent"]["geometry"]))
        diffs = [abs(raw[k][0].intersection(ctx).area - s["areaM2"]) for k, (g, s) in M["soft"].items()]
        rep["rawGisVsModelSoftscape"] = {"rawPolygonsInAnalysisSquare": len(raw), "modelPolygons": len(M["soft"]), "maxAreaDifferenceM2": r3(max(diffs)),
                                         "rawPolygonsTouchingContextButMissingInModel": sorted(k for k, (g, p) in raw.items() if g.intersection(ctx).area > 0.05 and k not in M["soft"]),
                                         "reading": "the softscape layer of the model is the raw GIS layer clipped to the context square and snapped to 1 mm; no polygon was lost at import"}
    except FileNotFoundError:
        rep["rawGisVsModelSoftscape"] = {"skipped": "raw GIS files not on this machine"}

    # ---- every softscape polygon within 8 m of the official outlines
    near = []
    for sid, (g, s) in M["soft"].items():
        if not g.intersects(sec_u.buffer(12)):
            continue
        c = g.centroid; net = g.difference(hard_u)
        row = {"softscapeId": sid, "gisObjectId": s["sourceObjectId"], "globalId": s.get("globalId"), "type": s["type"],
               "uRange": [r3(g.bounds[0]), r3(g.bounds[2])], "vRange": [r3(g.bounds[1]), r3(g.bounds[3])],
               "rawGisAreaM2": r3(raw[sid][0].area) if raw and sid in raw else None, "modelAreaM2": r3(g.area), "netOfPavingM2": r3(net.area),
               "insideOfficialOutlinesM2": r3(g.intersection(sec_u).area),
               "candidateV10M2": r3(net.intersection(cand_u).area), "droppedV10M2": r3(net.difference(cand_u).area) if sid in lawn_ids else None,
               "role": ("central lawn panel (lawn parcel)" if sid in lawn_ids else
                        "side lawn strip outside the official 13 m outline" if abs(c.y) > 9 and max(abs(g.bounds[1]), abs(g.bounds[3])) < 19 and g.bounds[2] > sec_u.bounds[0] and g.bounds[0] < sec_u.bounds[2] else
                        "other softscape beyond the extent of Sections 3-5")}
        if N:
            nu = unary_union([q for q, c2 in N["cand"].values()])
            row["candidateV11M2"] = r3(net.intersection(nu).area); row["droppedV11M2"] = r3(net.difference(nu).area) if sid in lawn_ids else None
        near.append(row)
    near.sort(key=lambda r: (r["role"], r["uRange"][0]))
    rep["softscapeNearTheSections"] = near
    rep["softscapeNearTheSectionsNote"] = "every softscape polygon within 12 m of an official section outline"
    planting_beds = [sid for sid, (g, s) in M["soft"].items() if s["type"] != "Lawn" and g.intersects(sec_u.buffer(12))]
    rep["existingPlantingBedsNearTheSections"] = planting_beds

    # ---- the pieces dropped in data version 1.0
    dropped = []; k = 0
    for p in M["parcels"]:
        g = M["soft"][p["softscapeId"]][0]; net = g.difference(hard_u); lost = net.difference(cand_u)
        for q in sorted(B.polys(lost), key=lambda q: q.centroid.x):
            if q.area < 0.05:
                continue
            k += 1
            mrr = q.minimum_rotated_rectangle; e = np.asarray(mrr.exterior.coords); sides = sorted([float(np.hypot(*(e[1] - e[0]))), float(np.hypot(*(e[2] - e[1])))])
            cells = len({(math.floor(x), math.floor(y)) for x in np.arange(q.bounds[0], q.bounds[2], 0.05) for y in np.arange(q.bounds[1], q.bounds[3], 0.05) if q.contains(Point(x, y))})
            seam = "S3 / S4" if q.centroid.x < 100 else "S4 / S5"
            dropped.append({"n": k, "lawnId": p["id"], "softscapeId": p["softscapeId"], "gisObjectId": M["soft"][p["softscapeId"]][1]["sourceObjectId"],
                            "areaM2": r3(q.area), "seam": seam, "shape": "triangle" if sides[0] > 2.5 else "strip", "boxMinSideM": r3(sides[0]), "boxMaxSideM": r3(sides[1]),
                            "uRange": [r3(q.bounds[0]), r3(q.bounds[2])], "vRange": [r3(q.bounds[1]), r3(q.bounds[3])], "oneMetreSquaresTouched": cells,
                            "centroidLocalXY": [r3(v) for v in ax0.xy(q.centroid.x, q.centroid.y)],
                            "insideAnOfficialOutlineM2": r3(q.intersection(sec_u).area),
                            "cause": ("the end edges of Sections 4 and 5 are diagonal in the official drawing; version 1.0 cut each lawn with the outline stretched x 3 across the mall, which turns a diagonal edge towards the perpendicular, so the cut ran through the lawn instead of along the path"
                                      if seam == "S4 / S5" else "the official outlines of Sections 3 and 4 leave a 1.0 m gap between them at the cairn; lawn in the gap belonged to neither section and was dropped"),
                            "_geom": q})
    rep["droppedInV10"] = [{k2: v for k2, v in d.items() if k2 != "_geom"} for d in dropped]
    rep["droppedInV10TotalM2"] = r3(sum(d["areaM2"] for d in dropped))
    rep["buildReportLawnOutsideSectionLimitsM2"] = json.load(open(os.path.join(ROOT, "data", "main-mall", "build_report.json")))["candidate"]["lawnOutsideSectionLimitsM2"]

    # ---- the seam geometry: official edge, the edge actually used, the real lawn edge
    def edge_at(poly, vq):                     # u where the outline of poly crosses v = vq, east or west side
        xs = [pt.x for pt in B_pts(poly.exterior.intersection(LineString([(-500, vq), (500, vq)])))]
        return [r3(x) for x in sorted(xs)]
    def B_pts(g):
        return [] if g.is_empty else [g] if g.geom_type == "Point" else [q for q in g.geoms if q.geom_type == "Point"]
    l5 = M["soft"]["ss.2538"][0]; l6 = M["soft"]["ss.2491"][0]
    seam45 = []
    for vq in (-6.0, -3.0, 0.0, 3.0, 6.0):
        seam45.append({"v": vq, "lawn05EastEdgeU": edge_at(l5, vq)[-1], "officialS4EndU": edge_at(sec["section.4"], vq)[-1], "cutUsedForS4U": edge_at(widened(sec["section.4"]), vq)[-1],
                       "lawn06WestEdgeU": edge_at(l6, vq)[0], "officialS5StartU": edge_at(sec["section.5"], vq)[0], "cutUsedForS5U": edge_at(widened(sec["section.5"]), vq)[0]})
    ang = lambda a, b: r3(math.degrees(math.atan2(b[0] - a[0], b[1] - a[1])))       # angle from the perpendicular to the mall
    s4 = [c for c in sec["section.4"].exterior.coords if c[0] > 120][:2]; w4 = [c for c in widened(sec["section.4"]).exterior.coords if c[0] > 120][:2]
    rep["seamS4S5"] = {"rows": seam45, "pathWidthBetweenLawn05And06M": r3(l5.distance(l6)),
                       "angleFromPerpendicularDeg": {"officialS4End": abs(ang(*sorted(s4, key=lambda c: c[1]))), "cutUsedInV10": abs(ang(*sorted(w4, key=lambda c: c[1]))),
                                                     "realLawn05Edge": abs(ang((129.46, -6.82), (141.41, 6.75)))},
                       "reading": "the official end edge of Section 4 follows the real lawn edge to within about a metre; the edge used for the cut was 16 degrees off the perpendicular instead of 40, so it left the lawn edge by up to 4.8 m"}
    rep["seamS3S4"] = {"officialS3EndU": r3(sec["section.3"].bounds[2]), "officialS4StartU": r3(sec["section.4"].bounds[0]), "gapM": r3(sec["section.4"].bounds[0] - sec["section.3"].bounds[2]),
                       "reading": "the two outlines are drawn 1.0 m apart; lawn.mm.03 runs through the gap on both sides of the cairn octagon"}

    # ---- similar omissions anywhere else?
    edge = []
    for p in M["parcels"]:
        g = M["soft"][p["softscapeId"]][0]; net = g.difference(hard_u)
        edge.append({"lawnId": p["id"], "widthAcrossM": r3(g.bounds[3] - g.bounds[1]), "lawnBeyondOfficialWidthM2": r3(net.difference(affinity.scale(sec_u.envelope, xfact=3, yfact=1)).area),
                     "ofWhichInCandidateV10M2": r3(net.difference(affinity.scale(sec_u.envelope, xfact=3, yfact=1)).intersection(cand_u).area),
                     "overlapWithPavingInGisM2": r3(g.intersection(hard_u).area)})
    rep["edgeStrips"] = {"rows": edge, "reading": "the lawn panels are 13.6 to 13.8 m wide, the official outline 13.0 m; the 0.3 to 0.4 m edge strips beyond the outline were already inside the version 1.0 candidates (this is what the widening was for), so no edge strip is missing"}
    side = [r for r in near if r["role"].startswith("side")]
    rep["sideLawnStrips"] = {"count": len(side), "totalAreaM2": r3(sum(r["modelAreaM2"] for r in side)), "ids": [r["softscapeId"] for r in side],
                             "reading": "lawn strips about 5 m wide run under the tree rows on both sides of the central promenade (|v| 12.5 to 18 m), between its paths and the outer paths. They are real lawn in the GIS record but lie outside the official 13 m wide outlines of Sections 3-5, so they are not part of the plantable framework in either data version. Including them is a scope decision, not a repair."}

    # ---- data version 1.1
    if N:
        nu = unary_union([g for g, c in N["cand"].values()]); nh = unary_union([g for g, h in N["hard"].values()])
        net_all = unary_union([N["soft"][p["softscapeId"]][0] for p in N["parcels"]]).difference(nh)
        rows = []
        for cid, (g, c) in N["cand"].items():
            old = M["cand"].get(cid)
            rows.append({"id": cid, "sectionId": c["sectionId"], "lawnId": c["lawnId"], "v10AreaM2": r3(old[0].area) if old else None, "v11AreaM2": r3(g.area), "addedM2": r3(g.area - (old[0].area if old else 0)),
                         "v10PieceLeftOutsideV11M2": r3(old[0].difference(g.buffer(0.002)).area) if old else None})
        rep["v11"] = {"pieces": rows, "totalAreaM2": r3(nu.area), "v10TotalAreaM2": r3(cand_u.area), "addedM2": r3(nu.area - cand_u.area),
                      "centralLawnNetOfPavingM2": r3(net_all.area), "lawnNotInFrameworkM2": r3(net_all.difference(nu).area), "frameworkOutsideLawnM2": r3(nu.difference(net_all.buffer(0.002)).area),
                      "overlapWithPavingM2": r3(nu.intersection(nh).area), "overlapBetweenPiecesM2": r3(sum(g.area for g, c in N["cand"].values()) - nu.area),
                      "everyV10PieceInsideItsV11Piece": all(r["v10PieceLeftOutsideV11M2"] is not None and r["v10PieceLeftOutsideV11M2"] < 0.01 for r in rows)}

    # ---- 1 m cells, counted here with GEOS (the app counts them with polygon-clipping)
    def cells(M_):
        lat = M_["doc"]["environment"]["sunExposure"]["storage"]["lattice"]; out = {}; n = set(); area = 0.0
        for cid, (g, c) in M_["cand"].items():
            b = g.bounds; k = 0
            for col in range(math.floor(b[0] - lat["u0"]), math.ceil(b[2] - lat["u0"])):
                for row in range(math.floor(b[1] - lat["v0"]), math.ceil(b[3] - lat["v0"])):
                    a_ = g.intersection(box(lat["u0"] + col, lat["v0"] + row, lat["u0"] + col + 1, lat["v0"] + row + 1)).area
                    if a_ > 1e-6:
                        k += 1; n.add((col, row)); area += a_
            out[cid] = k
        return {"cells": len(n), "cellAreaM2": r3(area), "frameworkAreaM2": r3(sum(g.area for g, c in M_["cand"].values())), "perPiece": out}
    rep["cellsByGeos"] = {"1.0": cells(M)}
    if N:
        rep["cellsByGeos"]["1.1"] = cells(N)

    with open(os.path.join(OUT, "plantable_audit.json"), "w") as f:
        json.dump(rep, f, indent=1)

    # ================================================================ figures
    plt.rcParams.update({"font.family": "Helvetica Neue", "font.size": 8})

    def sections(ax, M_, official=True, used=False, lw=1.1):
        for sid, sg in M_["sections"].items():
            if official:
                ax.plot(*sg.exterior.xy, color=SEC, linewidth=lw, zorder=6, solid_joinstyle="miter")
            if used:
                ax.plot(*widened(sg).exterior.xy, color=SEC, linewidth=lw, linestyle=(0, (4, 2.5)), zorder=6)

    def lattice(ax, box_):
        for u in range(math.floor(box_[0]), math.ceil(box_[2]) + 1):
            ax.plot([u, u], [box_[1], box_[3]], color="#cfd5cc", linewidth=0.3, zorder=3)
        for v in range(math.floor(box_[1]), math.ceil(box_[3]) + 1):
            ax.plot([box_[0], box_[2]], [v, v], color="#cfd5cc", linewidth=0.3, zorder=3)

    def note(ax, xy, text, to=None, color=INK, **kw):
        ax.annotate(text, xy=xy, xytext=to or xy, fontsize=kw.pop("fontsize", 7.4), color=color, zorder=20, ha=kw.pop("ha", "left"), va=kw.pop("va", "center"),
                    arrowprops=dict(arrowstyle="-", color=color, linewidth=0.6, shrinkA=1, shrinkB=1) if to else None,
                    bbox=dict(boxstyle="round,pad=0.25", facecolor="white", edgecolor="none", alpha=0.9), **kw)

    # fig 1: the whole of Sections 3-5
    bx = (0, -21, 170, 21)
    fig, ax = plt.subplots(figsize=(15, 4.6), dpi=170)
    base(ax, M, bx, lawn_ids)
    for cid, (g, c) in M["cand"].items():
        patch(ax, g, facecolor=KEPT, edgecolor=NEW, linewidth=0.7, zorder=4)
        ax.text(g.centroid.x, g.centroid.y, cid.replace("cp.mm.", ""), fontsize=8, color="#2c5a38", ha="center", va="center", zorder=8, fontweight="bold")
    for d in dropped:
        patch(ax, d["_geom"], facecolor=LOST, edgecolor="#8f2f2c", linewidth=0.6, zorder=7)
    sections(ax, M)
    for sid, sg in sec.items():
        ax.text(sg.centroid.x, 7.6, sid.replace("section.", "Section "), fontsize=8, color=SEC, ha="center", zorder=9)
    for r in side:
        g = M["soft"][r["softscapeId"]][0]
        ax.text(g.centroid.x, g.centroid.y, f"{r['softscapeId']}\n{r['modelAreaM2']:.0f} m²", fontsize=5.6, color="#6d766e", ha="center", va="center", zorder=8)
    by_seam = {}
    for d in dropped:
        by_seam.setdefault(d["seam"], []).append(d)
    for seam, ds in by_seam.items():
        u = np.mean([d["_geom"].centroid.x for d in ds])
        note(ax, (u, 0 if seam == "S3 / S4" else 1.5), f"dropped at {seam}: " + " + ".join(f"{d['areaM2']:.1f}" for d in ds) + " m²", to=(u - 16, -10.2), color="#8f2f2c", ha="center")
    frame(ax, bx, "Sections 3–5, data version 1.0: where existing lawn was left out of the plantable framework",
          f"green = candidate plantable (7 pieces, {cand_u.area:.1f} m²) · red = central lawn dropped ({rep['droppedInV10TotalM2']:.1f} m²) · brown line = official section outline · grey strips = side lawns outside the official outline ({rep['sideLawnStrips']['totalAreaM2']:.0f} m², not in scope) · white = paving")
    fig.tight_layout(); fig.savefig(os.path.join(OUT, "fig-1-overview-v1.0.png")); plt.close(fig)

    # fig 2: the diagonal path between Sections 4 and 5
    bx = (120, -9.5, 152, 9.5)
    def seam_fig(M_, name, title, sub, after=False):
        fig, ax = plt.subplots(figsize=(11.5, 7.2), dpi=170)
        base(ax, M_, bx, lawn_ids, lw=0.9); lattice(ax, bx)
        for cid, (g, c) in M_["cand"].items():
            if g.intersects(box(*bx)):
                patch(ax, g, facecolor=KEPT, edgecolor=NEW, linewidth=1.3, alpha=0.85, zorder=4)
        if not after:
            for d in dropped:
                if d["seam"] == "S4 / S5":
                    patch(ax, d["_geom"], facecolor=LOST, edgecolor="#8f2f2c", linewidth=0.8, alpha=0.8, zorder=5)
            sections(ax, M_, used=True, lw=1.3)
            d5 = next(d for d in dropped if d["softscapeId"] == "ss.2538"); d6 = next(d for d in dropped if d["softscapeId"] == "ss.2491")
            note(ax, (d5["_geom"].centroid.x, d5["_geom"].centroid.y), f"dropped: {d5['areaM2']:.2f} m²\nlawn.mm.05 · GIS ss.2538", to=(123.2, 8.3), color="#8f2f2c")
            note(ax, (d6["_geom"].centroid.x, d6["_geom"].centroid.y), f"dropped: {d6['areaM2']:.2f} m²\nlawn.mm.06 · GIS ss.2491", to=(143.3, -8.3), color="#8f2f2c")
            note(ax, (136.0, 4.6), "cut used in v1.0\n(outline stretched × 3 across:\ndiagonal turned from 40° to 16°)", to=(126.4, 3.2), color=SEC)
            note(ax, (131.2, -4.3), "official end of Section 4\n(follows the lawn edge)", to=(121.0, -7.6), color=SEC)
            note(ax, (143.7, 4.1), "official start of Section 5", to=(146.2, 7.9), color=SEC)
            note(ax, (139.6, -1.8), "cut used in v1.0", to=(146.0, -3.6), color=SEC)
        else:
            sections(ax, M_, lw=1.0)
            for cid in ("cp.mm.05", "cp.mm.06"):
                g, c = M_["cand"][cid]; old = M["cand"][cid][0]
                patch(ax, g.difference(old.buffer(0.001)), facecolor="#7fb08a", edgecolor="none", alpha=0.9, zorder=5)
                ax.plot(*old.exterior.xy, color="#5d675f", linewidth=0.7, linestyle=(0, (2, 2)), zorder=7)
            note(ax, (137.6, 4.2), "added to cp.mm.05", to=(124.5, 8.3), color="#2c5a38")
            note(ax, (136.4, -4.4), "added to cp.mm.06", to=(143.6, -8.3), color="#2c5a38")
            note(ax, (135.2, -1.6), "v1.0 cut (dotted)", to=(123.0, -2.4), color="#5d675f")
        for cid in ("cp.mm.04", "cp.mm.05", "cp.mm.06"):
            g = M_["cand"][cid][0]
            if cid != "cp.mm.04":
                ax.text(128.2 if cid.endswith("05") else 147.6, 1.2 if cid.endswith("05") else -1.2, f"{cid}\n{g.area:.1f} m²", fontsize=8.5, color="#2c5a38", ha="center", va="center", zorder=9, fontweight="bold")
        ax.text(137.4, 0.9, "diagonal path  (hs.692, 3.0 m)", fontsize=7.2, color="#6d766e", rotation=49, ha="center", va="center", zorder=9)
        frame(ax, bx, title, sub)
        fig.tight_layout(); fig.savefig(os.path.join(OUT, name)); plt.close(fig)
    seam_fig(M, "fig-2-seam-S4-S5-v1.0.png", "Diagonal path between Sections 4 and 5, data version 1.0",
             "grey outline = GIS lawn polygon · green = candidate plantable · red = lawn dropped · brown solid = official section outline · brown dashed = the polygon the lawns were really cut with · grid = 1 m cells")
    if N:
        seam_fig(N, "fig-3-seam-S4-S5-v1.1.png", "Diagonal path between Sections 4 and 5, data version 1.1",
                 "each lawn panel is kept whole up to its real paving edge; the official outline (brown) only says which section a panel belongs to · darker green = area added · grid = 1 m cells", after=True)

    # fig 4: the seam at the cairn
    bx4 = (54, -9, 72, 9)
    fig, axs = plt.subplots(1, 2 if N else 1, figsize=(12.5 if N else 6.4, 6.6), dpi=170); axs = np.atleast_1d(axs)
    for a, M_, lab in zip(axs, [M, N] if N else [M], ["1.0", "1.1"]):
        base(a, M_, bx4, lawn_ids, lw=0.9); lattice(a, bx4)
        for cid in ("cp.mm.03a", "cp.mm.03b"):
            g = M_["cand"][cid][0]; patch(a, g, facecolor=KEPT, edgecolor=NEW, linewidth=1.3, alpha=0.85, zorder=4)
            a.text(57.5 if cid.endswith("a") else 68.5, 0 if lab == "1.0" else 0, f"{cid}\n{g.area:.1f} m²", fontsize=8.5, color="#2c5a38", ha="center", va="center", zorder=9, fontweight="bold")
        sections(a, M_, lw=1.2)
        if lab == "1.0":
            for d in dropped:
                if d["seam"] == "S3 / S4":
                    patch(a, d["_geom"], facecolor=LOST, edgecolor="#8f2f2c", linewidth=0.8, alpha=0.85, zorder=5)
                    note(a, (d["_geom"].centroid.x, d["_geom"].centroid.y), f"dropped {d['areaM2']:.2f} m²", to=(64.6, 8.1 if d["_geom"].centroid.y > 0 else -8.1), color="#8f2f2c")
            note(a, (62.25, 2.2), "end of Section 3", to=(55.0, 2.6), color=SEC); note(a, (63.26, -2.2), "start of Section 4", to=(65.6, -2.6), color=SEC)
        else:
            um = (sec["section.3"].bounds[2] + sec["section.4"].bounds[0]) / 2
            a.plot([um, um], [-7.2, 7.2], color="#2c5a38", linewidth=1.0, linestyle=(0, (5, 2)), zorder=8)
            note(a, (um, 5.6), f"pieces meet on the centre line\nof the gap, u = {um:.2f} m", to=(65.2, 8.0), color="#2c5a38")
        a.text(60.7, 0, "cairn\n(paved)", fontsize=6.8, color="#6d766e", ha="center", va="center", zorder=9)
        frame(a, bx4, f"Seam between Sections 3 and 4 at the cairn, data version {lab}")
    fig.tight_layout(); fig.savefig(os.path.join(OUT, "fig-4-seam-S3-S4.png")); plt.close(fig)

    # fig 5: the whole of Sections 3-5 in data version 1.1
    if N:
        bx = (0, -21, 170, 21)
        fig, ax = plt.subplots(figsize=(15, 4.6), dpi=170)
        base(ax, N, bx, lawn_ids)
        nu = unary_union([g for g, c in N["cand"].values()])
        for cid, (g, c) in N["cand"].items():
            patch(ax, g, facecolor=KEPT, edgecolor=NEW, linewidth=0.7, zorder=4)
            patch(ax, g.difference(cand_u.buffer(0.001)), facecolor="#5f9a6d", edgecolor="none", zorder=5)
            ax.text(g.centroid.x, g.centroid.y, f"{cid.replace('cp.mm.', '')}\n{g.area:.1f}", fontsize=7.4, color="#2c5a38", ha="center", va="center", zorder=8, fontweight="bold")
        sections(ax, N)
        for sid, sg in sec.items():
            ax.text(sg.centroid.x, 7.6, sid.replace("section.", "Section "), fontsize=8, color=SEC, ha="center", zorder=9)
        frame(ax, bx, "Sections 3–5, data version 1.1: every central lawn panel whole, up to its real paving edge",
              f"green = candidate plantable (7 pieces, {nu.area:.1f} m²; darker = the {nu.area - cand_u.area:.1f} m² added) · central lawn not in the framework: {rep['v11']['lawnNotInFrameworkM2']:.3f} m² · side lawns (grey) unchanged: outside the official outline")
        fig.tight_layout(); fig.savefig(os.path.join(OUT, "fig-5-overview-v1.1.png")); plt.close(fig)

    print(json.dumps({k: rep[k] for k in ("rawGisVsModelSoftscape", "droppedInV10", "droppedInV10TotalM2", "buildReportLawnOutsideSectionLimitsM2", "seamS4S5", "seamS3S4", "edgeStrips", "sideLawnStrips") if k in rep}, indent=1))
    print(json.dumps(rep["cellsByGeos"]))


if __name__ == "__main__":
    main()
