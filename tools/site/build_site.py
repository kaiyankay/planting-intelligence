"""Build a site model for one design project from a site configuration (tools/site/sites/<id>.json).

    .venv/bin/python tools/site/fetch_sources.py tools/site/sites/ubc-scarfe-courtyard.json    # once
    .venv/bin/python tools/site/build_site.py   tools/site/sites/ubc-scarfe-courtyard.json

This is the Main Mall pipeline (tools/main_mall/build_site.py) made to serve any place on the UBC Vancouver campus that
the open data covers. It writes the same site-model schema the application already reads (site.json, terrain.bin,
sun.bin, build_report.json), so a new site needs no code in the application: only a configuration here and an entry in
src/project/sites.js. The helpers that read the sources, cut roof zones, check tree heights and run the sun analysis are
imported from the Main Mall pipeline, not copied.

What differs from the Main Mall build, and why:
- The site is not found from named roads and lawn panels but from an ANCHOR BUILDING and a BOUNDARY RULE written in the
  configuration. The rule produces the study boundary from published geometry; nothing is drawn by hand. A boundary made
  this way is a study boundary of the project: the model says so (`provisional`) wherever it is shown.
- The plantable framework is every soft-landscape parcel of the study area (lawn AND planting bed), not lawn panels only.
- Elevation is NRCan HRDEM (LiDAR 2016, 1 m). City of Vancouver LiDAR 2022 is used when its rasters are present
  (tools/main_mall/lidar2022.py); its portal refuses automated downloads, and that is not worked around.
- Everything the sources do not say is listed in `site.toVerify` and carried into the application.
"""
import hashlib, json, math, os, sys, time
import numpy as np
import shapely
from shapely.geometry import shape, box, Point, Polygon, LineString
from shapely.ops import unary_union
import rasterio
from rasterio.warp import reproject, Resampling
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools", "main_mall"))
import frame  # noqa: E402
import sun as sunlib  # noqa: E402
import build_site as mm  # noqa: E402  (helpers only: its main() is not run)

clean, gj, polys, r3, num = mm.clean, mm.gj, mm.polys, mm.r3, mm.num
Axis, Grid = mm.Axis, mm.Grid
TERRAIN_MARGIN = 12.0
CONTOUR_INTERVAL = 0.25
CONTOUR_SMOOTH_SIGMA_M = 1.5
SLOPE_STEP_M = 1.0
LEAF_ON = mm.LEAF_ON
MIN_PIECE_M2 = 2.0


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def load(ubc, rel, clip):
    out = []
    with open(os.path.join(ubc, rel)) as f:
        for ft in json.load(f)["features"]:
            if ft["geometry"] is None:
                continue
            g = shapely.make_valid(mm.to_local_geom(shape(ft["geometry"])))
            if g.intersects(clip):
                out.append((g, ft["properties"]))
    return out


def warp(path, grid):
    with rasterio.open(path) as ds:
        dst = np.full((grid.ny, grid.nx), np.nan, np.float32)
        reproject(ds.read(1), dst, src_transform=ds.transform, src_crs=ds.crs, src_nodata=ds.nodata,
                  dst_transform=grid.tr, dst_crs=f"EPSG:{frame.EPSG_PROJECTED}", dst_nodata=np.nan, resampling=Resampling.bilinear)
    return dst


def haversine_km(lon1, lat1, lon2, lat2):
    p1, p2 = math.radians(lat1), math.radians(lat2); dl = math.radians(lon2 - lon1)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 6371.0088 * 2 * math.asin(math.sqrt(a))


def main(cfg_path):
    C = json.load(open(cfg_path))
    RAW = os.path.join(ROOT, C["raw"]); UBC = os.path.join(RAW, "ubc-geodata", "ubcv"); OUT = os.path.join(ROOT, C["out"])
    os.makedirs(OUT, exist_ok=True)
    PX = C["prefix"]
    fetch_log = json.load(open(os.path.join(RAW, "fetch_log.json")))
    ubc_commit = next(i for i in fetch_log["items"] if i["id"] == "ubc-geodata")
    ACCESSED = fetch_log["fetched"][:10]
    report = {"built": now(), "config": os.path.relpath(cfg_path, ROOT).replace(os.sep, "/")}

    # ---------------- the anchor building, the axis, the study boundary
    everything = box(-3000, -3000, 3000, 3000)
    bld_all0 = load(UBC, "locations/geojson/ubcv_buildings.geojson", everything)
    anchor_g, anchor_p = next((g, p) for g, p in bld_all0 if p["BLDG_UID"] == C["anchorBuilding"])
    anchor_g = clean(anchor_g)
    assert anchor_g.geom_type == "Polygon", "the anchor building is expected to be one polygon"
    mrr = anchor_g.minimum_rotated_rectangle; c = np.array(mrr.exterior.coords)
    edges = sorted(((c[i + 1] - c[i]) for i in range(4)), key=lambda v: -np.hypot(*v))
    d = edges[0] / np.hypot(*edges[0])
    want = math.radians(C["axis"]["towardsBearingDeg"]); wv = np.array([math.sin(want), math.cos(want)])
    if d @ wv < 0:
        d = -d
    assert d @ wv > 0.7, "the long side of the anchor building does not run in the configured direction"

    hull = anchor_g.convex_hull
    pockets = sorted(polys(hull.difference(anchor_g)), key=lambda p: -p.area)
    assert C["boundary"]["rule"] == "footprint-pocket" and C["boundary"]["pocket"] == "largest"
    pocket = clean(pockets[0])
    report["boundary"] = {"rule": C["boundary"]["rule"], "pocketsM2": [r3(p.area) for p in pockets[:6]], "pocketAreaM2": r3(pocket.area)}

    cen = pocket.centroid
    # the open side: the part of the pocket outline that lies on the convex hull of the footprint, not on the footprint itself
    mouth = pocket.exterior.difference(anchor_g.exterior.buffer(0.05)); mc = mouth.centroid if not mouth.is_empty else cen
    open_bearing = math.degrees(math.atan2(mc.x - cen.x, mc.y - cen.y)) % 360      # grid bearing from the centre towards the opening
    open_az = round((open_bearing + 180) % 360, 1)      # the camera stands on the open side and looks back in: the viewing direction is the opposite bearing
    ox, oy = round(cen.x), round(cen.y)
    axis = Axis(float(ox), float(oy), float(d[0]), float(d[1]))
    A = float(C["analysisHalfM"])
    acx, acy = float(ox), float(oy)                    # the analysis square is centred on the site
    big = box(acx - A - 20, acy - A - 20, acx + A + 20, acy + A + 20)
    soft_all = load(UBC, "landscape/geojson/ubcv_landscape_soft.geojson", big)
    hard_all = load(UBC, "landscape/geojson/ubcv_landscape_hard.geojson", big)
    bld_all = [(g, p) for g, p in bld_all0 if g.intersects(big)]
    trees_all = load(UBC, "landscape/geojson/ubcv_campus_trees.geojson", big)
    water_all = load(UBC, "landscape/geojson/ubcv_municipal_waterfeatures.geojson", big)
    boll_all = load(UBC, "transportation/geojson/ubcv_bollards.geojson", big)
    ent_all = load(UBC, "locations/geojson/ubcv_building_entraces.geojson", big)
    sub_all = load(UBC, "locations/geojson/ubcv_subbuildings.geojson", big)

    # soft parcels that belong to the study area: at least `wholeParcelShare` of the parcel inside the pocket -> the whole parcel
    share = float(C["boundary"]["wholeParcelShare"]); own = []; partial = []
    for g, p in soft_all:
        a = g.intersection(pocket).area
        if a < 0.5:
            continue
        (own if a / g.area >= share else partial).append((g, p, a))
    hard_u_all = unary_union([g for g, p in hard_all if g.intersects(pocket.buffer(40))])
    bld_u_near = unary_union([g for g, p in bld_all if g.intersects(pocket.buffer(40))])
    boundary = clean(unary_union([pocket] + [g for g, p, a in own]).difference(bld_u_near).buffer(0.02).buffer(-0.02))
    if boundary.geom_type != "Polygon":
        boundary = max(polys(boundary), key=lambda q: q.area)
    boundary = clean(Polygon(boundary.exterior))        # holes that are buildings do not occur here; keep one ring
    boundary = clean(boundary.difference(bld_u_near))
    report["boundary"].update({"areaM2": r3(boundary.area), "wholeParcels": sorted(p["OBJECTID"] for g, p, a in own),
                               "partialParcelsNotInFramework": [{"objectId": p["OBJECTID"], "type": p["LSSOFT_TYPE"], "insideM2": r3(a), "parcelM2": r3(g.area)} for g, p, a in partial]})

    # context: the anchor building and the boundary in the axis frame, with a margin, on whole metres
    # (the anchor building as a whole when the configuration asks for it; else the boundary alone, so a small site stays the subject)
    buv = axis.geom_uv(unary_union([anchor_g, boundary]) if C.get("contextAround") == "anchor" else boundary).bounds; M = float(C["contextMarginM"])
    CONTEXT_UV = (float(math.floor(buv[0] - M)), float(math.floor(buv[1] - M)), float(math.ceil(buv[2] + M)), float(math.ceil(buv[3] + M)))
    u0, v0, u1, v1 = CONTEXT_UV
    ctx = axis.geom_xy(box(u0, v0, u1, v1))
    report["axis"] = {"origin": [r3(axis.ox), r3(axis.oy)], "bearingGridDeg": round(axis.bearing, 3), "from": "long side of the minimum rotated rectangle of the anchor building footprint"}

    # ---------------- rasters: HRDEM 2016 on a 1 m north-up grid centred on the site
    G = Grid(acx - A, acy - A, acx + A, acy + A, 1.0)
    dtm = warp(os.path.join(RAW, "hrdem", "dtm.tif"), G); dsm = warp(os.path.join(RAW, "hrdem", "dsm.tif"), G)
    assert not np.isnan(dtm).any(), "HRDEM DTM has gaps in the analysis square"
    dsm = np.where(np.isnan(dsm), dtm, dsm)
    H = G; nd = dsm - dtm
    ELEV = {"id": "hrdem-2016", "date": "2016-09-12", "before": "20160101", "cellM": 1.0, "label": "HRDEM, LiDAR 2016, 1 m", "short": "LiDAR 2016",
            "terrainMethod": "HRDEM DTM (bare earth), native 1 m in EPSG:3979, bilinear resampling to the local 1 m grid; stored to 1 mm so that storage adds no slope error",
            "terrainUncertainty": "resampling adds no accuracy; ground under buildings and dense canopy is interpolated by the producer; acquisition 2016, later regrading not included; "
                                  "a 1 m grid does not resolve steps, kerbs, planter walls or paving levels inside a courtyard",
            "roofMethod": "DSM - DTM, 1 m cells", "treeMethod": "max LiDAR nDSM in the 3 x 3 m around the recorded point"}
    report["elevationSource"] = {k: ELEV[k] for k in ("id", "date", "cellM", "label")}
    # axis-aligned lattice for roof zones
    UVC = 1.0; uvu0, uvv0 = u0 - 160.0, v0 - 160.0; nu_, nv_ = int((u1 - u0 + 320) / UVC), int((v1 - v0 + 320) / UVC)
    uu, vv = np.meshgrid(uvu0 + (np.arange(nu_) + 0.5) * UVC, uvv0 + (np.arange(nv_) + 0.5) * UVC)
    xx, yy = axis.xy(uu, vv)
    inside = (np.abs(xx - acx) < A - 2) & (np.abs(yy - acy) < A - 2)
    nd_uv = np.where(inside, H.sample(nd, np.clip(xx, acx - A + 2, acx + A - 2), np.clip(yy, acy - A + 2, acy + A - 2)), np.nan)

    complete = [g for g, p in bld_all if p["CONSTR_STATUS"] == "Complete" and (p.get("OCCU_DATE") or "0") < ELEV["before"]]
    fpm = H.raster([(g, 1) for g in complete], dtype="uint8").astype(bool); roof = nd > 4
    scores = {(dx, dy): int((np.roll(np.roll(fpm, dy, 0), dx, 1) & roof).sum()) for dx in range(-3, 4) for dy in range(-3, 4)}
    best = max(scores, key=scores.get)
    report["registration"] = {"method": f"overlap of building footprints completed before the survey (UBC) with {ELEV['short']} height above ground > 4 m, integer metre shifts -3..3",
                              "bestShiftEastNorthM": [best[0], -best[1]], "overlapAtBestM2": scores[best], "overlapAtZeroM2": scores[(0, 0)], "footprintAreaM2": int(fpm.sum())}

    # ---------------- the one "section" of this site: the study boundary
    sec_id = "section." + C["sectionName"].lower().replace(" ", "-")
    sections = [{"id": sec_id, "name": C["sectionName"], "alias": None, "official": None, "provisional": True,
                 "geometry": gj(boundary), "areaM2": r3(boundary.area),
                 "evidence": {"status": "calculated", "inputIds": ["ubc-buildings", "ubc-landscape"], "date": ACCESSED, "method": C["boundary"]["statement"],
                              "uncertainty": "provisional: a study boundary, to be confirmed on site; not an ownership, management or construction boundary"}}]

    # ---------------- ground cover inside the context
    def layer(items, prefix, type_key, extra=()):
        out = []
        for g, p in items:
            cg = clean(g.intersection(ctx))
            if cg is None:
                continue
            rec = {"id": f"{prefix}.{p['OBJECTID']}", "type": p[type_key], "geometry": gj(cg), "areaM2": r3(cg.area),
                   "clippedByContext": bool(not ctx.contains(g)), "sourceObjectId": p["OBJECTID"], "globalId": p.get("GLOBALID"),
                   "evidence": {"status": "source", "sourceId": "ubc-landscape", "date": "2021", "method": "photogrammetric compilation (McElhanney 2020), UBC updates to 2026", "uncertainty": "not stated by the source"}}
            for k in extra:
                if p.get(k) not in (None, "", " "):
                    rec[k.lower()] = p[k]
            out.append((cg, rec))
        out.sort(key=lambda t: t[1]["id"])
        return out
    hard = layer(hard_all, "hs", "LSHARD_TYPE", ("NAME", "LS_CLASS"))
    soft = layer(soft_all, "ss", "LSSOFT_TYPE", ("NAME", "LS_CLASS", "MANAGE_ORG"))
    hard_u = unary_union([g for g, r in hard]); soft_u = unary_union([g for g, r in soft])

    # ---------------- buildings (roof zones where LiDAR saw the building)
    buildings = []; bld_geoms = []
    for g, p in sorted(bld_all, key=lambda t: t[1]["BLDG_UID"]):
        g = clean(g)
        if g is None:
            continue
        in_ctx = g.intersects(ctx)
        ring = np.array([q for poly in polys(g) for q in poly.exterior.coords])
        okm = (np.abs(ring[:, 0] - acx) < A - 2) & (np.abs(ring[:, 1] - acy) < A - 2)
        base = float(np.median(H.sample(dtm, ring[okm, 0], ring[okm, 1]))) if okm.sum() >= 3 else None
        ubc_h = num(p.get("BLDG_HEIGHT"))
        m = H.raster([(g, 1)], dtype="uint8").astype(bool); lid = nd[m]
        lidar = {"p50": r3(np.nanpercentile(lid, 50)), "p90": r3(np.nanpercentile(lid, 90)), "max": r3(np.nanmax(lid))} if lid.size >= 20 else None
        lidar_ok = (p.get("CONSTR_STATUS") == "Complete" and (p.get("OCCU_DATE") or "0") < ELEV["before"] and lidar is not None
                    and (ubc_h is None or 0.6 * ubc_h <= lidar["max"] <= 1.3 * ubc_h + 2))
        parts = None
        if lidar_ok and (in_ctx or g.distance(ctx) < 150):
            pr = mm.roof_parts(axis.geom_uv(g), nd_uv, (uvu0, uvv0, UVC), ubc_h)
            if pr:
                parts = []
                for z, h in pr:
                    zz = clean(axis.geom_xy(z))
                    if zz is not None:
                        parts.append({"geometry": gj(zz), "heightM": round(h, 2), "areaM2": r3(zz.area),
                                      "evidence": {"status": "calculated", "sourceId": ELEV["id"], "date": ELEV["date"],
                                                   "method": f"60th percentile of LiDAR height above ground ({ELEV['roofMethod']}) in a roof zone; zones = height levels >= 3.5 m apart, >= 120 m2, in a 1 m lattice aligned with the building",
                                                   "resolutionM": 1.0, "uncertainty": "tree crowns over a roof edge can raise a zone; zone edges follow 1 m cells; the survey is from 2016"}})
        if parts:
            h_use = max(q["heightM"] for q in parts); h_ev = "calculated"
        elif ubc_h is not None:
            h_use = ubc_h; h_ev = "source"
        elif lidar_ok and lidar["p90"] > 3:
            h_use = lidar["p90"]; h_ev = "calculated"
        else:
            h_use = None; h_ev = "unknown"
        if not parts and h_use is not None:
            parts = [{"geometry": gj(g), "heightM": round(h_use, 2), "areaM2": r3(g.area),
                      "evidence": ({"status": "source", "sourceId": "ubc-buildings", "method": "BLDG_HEIGHT: grade to highest point of roof, applied to the whole footprint", "uncertainty": "overstates lower wings"} if h_ev == "source"
                                   else {"status": "calculated", "sourceId": ELEV["id"], "date": ELEV["date"], "method": "90th percentile of LiDAR height above ground in the footprint", "resolutionM": 1.0})}]
        rec = {"id": f"bld.{p['BLDG_UID']}", "name": p["NAME"], "shortName": p.get("SHORTNAME") or p.get("LABEL_NAME"), "code": p.get("BLDG_CODE"),
               "geometry": gj(g), "footprintAreaM2": r3(g.area), "baseZ": r3(base),
               "heightM": {"value": r3(h_use), "unit": "m", "evidence": {"status": h_ev, "sourceId": ELEV["id"] if h_ev == "calculated" else "ubc-buildings" if h_ev == "source" else None,
                                                                             "method": f"tallest roof zone ({ELEV['short']})" if h_ev == "calculated" and parts else "BLDG_HEIGHT" if h_ev == "source" else None}},
               "ubcHeightM": r3(ubc_h), "lidarHeightM": lidar, "lidarSurvey": ELEV["id"], "maxFloors": p.get("MAX_FLOORS"), "constructionStatus": p.get("CONSTR_STATUS"), "occupancyDate": p.get("OCCU_DATE"),
               "inContext": bool(in_ctx), "distanceToContextM": r3(g.distance(ctx)), "parts": parts or [],
               "evidence": {"status": "source", "sourceId": "ubc-buildings", "method": "footprint from the UBC geodatabase", "uncertainty": "GEOM_SOURCE not stated"}}
        if in_ctx:
            vis = []
            for q in rec["parts"]:
                cg = clean(shape(q["geometry"]).intersection(ctx), 6.0)
                if cg is not None:
                    vis.append({"geometry": gj(cg), "heightM": q["heightM"], "cutByContext": bool(cg.area < q["areaM2"] - 0.5)})
            rec["displayParts"] = vis
            if sum(shape(v["geometry"]).area for v in vis) < 60:
                rec["inContext"] = False; in_ctx = False; rec.pop("displayParts")
        if p["BLDG_UID"] == C["anchorBuilding"]:
            rec["wings"] = [{"name": sp.get("NAME"), "type": sp.get("SBLDG_TYPE"), "usage": sp.get("SBLDG_USAGE"), "geometry": gj(clean(sg))}
                            for sg, sp in sub_all if sp.get("PARENT_ID") == p["BLDG_UID"] and clean(sg) is not None]
        if p.get("CONSTR_STATUS") != "Complete":
            rec["note"] = "Not complete in the source; height is the recorded design height, included in shade analysis as recorded."
        buildings.append(rec); bld_geoms.append(g)
    bld_ctx_u = unary_union([g for g, b in zip(bld_geoms, buildings) if b["inContext"]]).intersection(ctx)

    # ---------------- fixed elements
    fixed = []; water_geoms = []
    for g, p in water_all:
        cg = clean(g.intersection(ctx))
        if cg is None:
            continue
        water_geoms.append(cg)
        fixed.append({"id": f"fx.water.{p['ASSET_UID']}", "kind": "waterFeature", "name": p["NAME"], "subType": p.get("SUB_TYPE"), "geometry": gj(cg), "areaM2": r3(cg.area), "retain": True,
                      "evidence": {"status": "source", "sourceId": "ubc-waterfeatures", "method": "polygon from the UBC geodatabase"}})
    for i, (g, p) in enumerate(sorted([t for t in boll_all if t[0].geom_type == "Point"], key=lambda t: (round(t[0].x, 2), round(t[0].y, 2)))):
        if ctx.contains(g):
            fixed.append({"id": f"fx.bollard.{i:03d}", "kind": "bollard", "name": (p.get("LOCATION") or "").strip() or None, "bollardType": p.get("BOL_TYPE"), "geometry": gj(g), "retain": True,
                          "evidence": {"status": "source", "sourceId": "ubc-bollards", "date": "2018-2020", "method": "GPS point", "uncertainty": "not stated"}})
    k = 0
    for g, p in sorted([t for t in ent_all if t[0].geom_type == "Point"], key=lambda t: (round(t[0].x, 2), round(t[0].y, 2))):
        if boundary.buffer(4).contains(g):
            k += 1
            fixed.append({"id": f"fx.entrance.{k:02d}", "kind": "buildingEntrance", "name": f"Building entrance ({(p.get('ENTRANCE_TYPE') or 'type not stated').lower()})",
                          "entranceType": p.get("ENTRANCE_TYPE"), "accessible": bool(p.get("ACCESSIBLE")) if p.get("ACCESSIBLE") is not None else None, "geometry": gj(g), "retain": True,
                          "evidence": {"status": "source", "sourceId": "ubc-entrances", "method": "point from the UBC geodatabase", "uncertainty": "position not stated; door width and swing not recorded"}})
    # ground inside the boundary that no landscape layer classifies: kept as its own objects so that it is seen and questioned
    unclassified = boundary.difference(unary_union([hard_u_all, unary_union([g for g, p in soft_all if g.intersects(boundary.buffer(5))]), bld_u_near] + [g for g, p in water_all]))
    k = 0; uncl_geoms = []
    for q in sorted(polys(unclassified), key=lambda q: -q.area):
        q = clean(q.buffer(-0.05).buffer(0.05), 1.0)
        if q is None:
            continue
        for part in polys(q):
            if part.area < 1.0:
                continue
            k += 1; uncl_geoms.append(part)
            fixed.append({"id": f"fx.unclassified.{k:02d}", "kind": "unclassifiedGround", "name": "Ground with no landscape record", "geometry": gj(part), "areaM2": r3(part.area), "retain": True, "provisional": True,
                          "evidence": {"status": "unknown", "inputIds": ["ubc-landscape", "ubc-buildings"], "method": "study boundary minus every hard-landscape, soft-landscape and building polygon",
                                       "uncertainty": "the surface is not known (path, gravel, seat, drain, or a gap between source polygons): to be read on site; kept out of the plantable framework"}})

    # ---------------- lawn parcels and the plantable framework: the soft parcels of the study area, whole
    # Where a soft parcel and a hard-landscape polygon overlap, the paving wins (a path across a lawn), unless the paving
    # would take most of the parcel: then the two records contradict each other (a bed digitised on top of a plaza polygon),
    # the parcel is kept whole and the contradiction is written on it.
    fixed_obst = unary_union([bld_u_near] + water_geoms)
    own_sorted = sorted(own, key=lambda t: (round(axis.geom_uv(t[0]).centroid.x, 2), t[1]["OBJECTID"]))
    lawn_parcels = []; cands = []; n_by = {"Lawn": 0, "PlantingBed": 0}; conflicts = []
    for i, (g, p, a) in enumerate(own_sorted, start=1):
        base_g = g.difference(fixed_obst); net = clean(base_g.difference(hard_u_all), MIN_PIECE_M2); conflict = None
        if net is None or net.area < 0.5 * g.area:
            over = [hp["OBJECTID"] for hg, hp in hard_all if hg.intersection(g).area > 0.5]
            conflict = {"with": [f"hs.{k_}" for k_ in over], "overlapM2": r3(g.intersection(hard_u_all).area),
                        "note": "this soft-landscape record lies on a hard-landscape record: one of the two is out of date. Kept as plantable because the soft record is the newer edit; verify on site"}
            net = clean(base_g, MIN_PIECE_M2); conflicts.append({"objectId": p["OBJECTID"], **conflict})
        if net is None:
            continue
        typ = p["LSSOFT_TYPE"]; n_by[typ] = n_by.get(typ, 0) + 1
        name = ("Lawn " if typ == "Lawn" else "Existing bed ") + chr(64 + n_by[typ])
        lid_ = f"lawn.{PX}.{i:02d}"; uvb = axis.geom_uv(g).bounds
        lawn_parcels.append({"id": lid_, "softscapeId": f"ss.{p['OBJECTID']}", "sectionIds": [sec_id], "areaM2": r3(g.area), "netAreaM2": r3(net.area), "uRangeM": [r3(uvb[0]), r3(uvb[2])], "surface": typ, "name": name,
                             **({"sourceConflict": conflict} if conflict else {})})
        pcs = [q for q in polys(net) if q.area >= MIN_PIECE_M2]
        for j, q in enumerate(sorted(pcs, key=lambda q: -q.area)):
            cid = f"cp.{PX}.{i:02d}" + ("" if len(pcs) == 1 else chr(97 + j))
            cands.append((q, {"id": cid, "lawnId": lid_, "softscapeId": f"ss.{p['OBJECTID']}", "sectionId": sec_id, "surface": typ, "name": name, "geometry": gj(q), "areaM2": r3(q.area), **({"sourceConflict": conflict, "provisional": True} if conflict else {}),
                              "evidence": {"status": "calculated", "inputIds": ["ubc-landscape", "ubc-buildings"],
                                           "method": "whole soft-landscape parcel of the study area (lawn or planting bed) minus hard landscape, buildings and water features",
                                           "uncertainty": "candidate mask only: what grows there now, tree root zones, irrigation, drainage and buried services are not surveyed; not a construction permission"}}))
    cand_u = unary_union([g for g, r in cands])
    report["candidate"] = {"pieces": len(cands), "totalAreaM2": r3(cand_u.area), "overlapWithHardscapeM2": r3(cand_u.intersection(hard_u_all).area),
                           "bySurface": {t: r3(sum(g.area for g, r in cands if r["surface"] == t)) for t in sorted({r["surface"] for g, r in cands})},
                           "overlapBetweenPiecesM2": r3(sum(g.area for g, r in cands) - cand_u.area), "sourceConflicts": conflicts,
                           "boundaryAreaM2": r3(boundary.area), "hardscapeInBoundaryM2": r3(hard_u_all.intersection(boundary).area),
                           "unclassifiedInBoundaryM2": r3(sum(q.area for q in uncl_geoms))}

    # ---------------- trees (the Main Mall rules: record against LiDAR, crown proxies marked)
    trees = []
    for g, p in sorted([t for t in trees_all if t[0].geom_type == "Point"], key=lambda t: str(t[1]["TREEID"])):
        if abs(g.x - acx) > A - 4 or abs(g.y - acy) > A - 4:
            continue
        in_ctx = ctx.contains(g)
        status = (p.get("TREE_STATUS") or "").strip()
        removed = status.lower().startswith(("removed", "missing"))
        dead = (p.get("LIVE_TREE") == "Dead") or status.lower().startswith("dead")
        h = num(p.get("THEIGHT")); cw1 = num(p.get("CROWNWIDTH1")); cw2 = num(p.get("CROWNWIDTH2")); cb = num(p.get("HEIGHT_LIVEBASE")); dbh = num(p.get("DBH"))
        if h is not None and not (0.5 <= h <= 70):
            h = None
        ci = int(g.x - G.x0); ri = int(G.y1 - g.y)
        win = nd[max(0, ri - 1):ri + 2, max(0, ci - 1):ci + 2]
        lid = float(np.nanmax(win)) if np.isfinite(win).any() else None
        hev = {"status": "measured", "sourceId": "ubc-trees", "date": (p.get("DATE_MEASURE") or "")[:8] or None, "method": "THEIGHT, field measurement by UFOR students; some heights derived from 2018 LiDAR (source README)", "uncertainty": "varied (source README)"}
        if h is None:
            if lid is not None and lid >= 2.0:
                h = round(lid, 1); hev = {"status": "estimated", "sourceId": ELEV["id"], "date": ELEV["date"], "method": ELEV["treeMethod"], "resolutionM": 1.0, "uncertainty": "may read a neighbouring crown or a roof edge; tree may have grown or been planted since 2016"}
            else:
                hev = {"status": "unknown"}
        cr = None; crev = {"status": "unknown"}
        ws = [w for w in (cw1, cw2) if w is not None and 0.3 <= w <= 45]
        if ws:
            cr = round(sum(ws) / len(ws) / 2, 2); crev = {"status": "measured", "sourceId": "ubc-trees", "method": "mean of CROWNWIDTH1 and CROWNWIDTH2, halved"}
        elif h is not None:
            cr = round(min(6.0, max(1.2, 0.25 * h)), 2); crev = {"status": "estimated", "method": "display proxy: 0.25 x height, limited to 1.2-6 m; not measured", "uncertainty": "not a basis for precise shade"}
        # In a courtyard the 2016 surface model near a trunk is often a roof edge, and most trees here were small in 2016:
        # the LiDAR reading is stored for comparison and never replaces a field record (the Main Mall rule that does so needs
        # a survey newer than the record).
        check = {"survey": ELEV["id"], "topNearTrunkM": r3(lid), "topInCrownM": None, "result": "noRecord" if hev["status"] != "measured" else "notCompared",
                 "note": "the survey (2016) is older than the field record (2019): not used to correct it"}
        if cb is not None and (h is None or cb >= h or cb < 0):
            cb = None
        cbev = {"status": "measured", "sourceId": "ubc-trees", "method": "HEIGHT_LIVEBASE"} if cb is not None else ({"status": "estimated", "method": "display proxy: 0.35 x height"} if h is not None else {"status": "unknown"})
        if cb is None and h is not None:
            cb = round(0.35 * h, 2)
        habit, hsrc = mm.leaf_habit(p.get("TAXA"), p.get("TREE_TYPE"))
        genus = mm.genus_of(p.get("TAXA"))
        form = "conifer" if genus in mm.CONIFER_GENERA else ("unknown" if not genus else "broadleaf")
        rec = {"id": f"tree.{p['TREEID']}", "geometry": gj(g), "groundZ": r3(H.sample(dtm, g.x, g.y)),
               "taxon": (p.get("TAXA") or None), "commonName": (p.get("COMMON_NAME") or None), "genus": genus or None,
               "heightM": {"value": r3(h), "unit": "m", "evidence": hev},
               "crownRadiusM": {"value": r3(cr), "unit": "m", "evidence": crev},
               "crownBaseM": {"value": r3(cb), "unit": "m", "evidence": cbev},
               "dbhCm": r3(dbh), "lidarHeightM": r3(lid), "lidarSurvey": ELEV["id"], "heightCheck": check,
               "leafHabit": {"value": habit, "evidence": {"status": "estimated" if habit else "unknown", "method": f"lookup by {hsrc}" if hsrc else None}},
               "form": form, "present": bool(not removed), "alive": (False if dead else True if p.get("LIVE_TREE") == "Live" else None),
               "sourceStatus": status or None, "retain": bool(not removed), "inContext": bool(in_ctx), "inStudyArea": bool(boundary.contains(g)),
               "rootZone": {"value": None, "evidence": {"status": "unknown", "method": None, "uncertainty": "no root survey; no protection radius is assumed"}},
               "evidence": {"status": "measured", "sourceId": "ubc-trees", "date": str(p.get("TREE_ID_YR") or "") or (p.get("DATE_MEASURE") or "")[:4] or None, "method": "GPS position by UBC Forestry students", "uncertainty": "GPS, metre-level; not stated per tree; presence today not checked"}}
        trees.append((g, rec))

    # ---------------- terrain grid (shipped)
    cb_ = ctx.bounds
    tx0, ty0 = math.floor(cb_[0] - TERRAIN_MARGIN), math.floor(cb_[1] - TERRAIN_MARGIN)
    tx1, ty1 = math.ceil(cb_[2] + TERRAIN_MARGIN), math.ceil(cb_[3] + TERRAIN_MARGIN)
    c0, c1 = int(round(tx0 - G.x0)), int(round(tx1 - G.x0)); r0, r1 = int(round(G.y1 - ty1)), int(round(G.y1 - ty0))
    tsub = dtm[r0:r1, c0:c1]; tflip = tsub[::-1, :]
    zoff = math.floor(float(tsub.min()))
    assert float(tsub.max()) - zoff < 32.0, "terrain range does not fit int16 millimetres"
    np.round((tflip - zoff) * 1000).astype("<i2").tofile(os.path.join(OUT, "terrain.bin"))
    ctx_mask = Grid(tx0, ty0, tx1, ty1, 1.0).raster([(ctx, 1)], dtype="uint8").astype(bool)
    zin = tsub[ctx_mask]
    bmask = Grid(tx0, ty0, tx1, ty1, 1.0).raster([(boundary, 1)], dtype="uint8").astype(bool); zb = tsub[bmask]
    from contourpy import contour_generator
    sm = ndimage.gaussian_filter(dtm, CONTOUR_SMOOTH_SIGMA_M)[r0:r1, c0:c1][::-1, :]
    xs = tx0 + (0.5 + np.arange(sm.shape[1])); ys = ty0 + (0.5 + np.arange(sm.shape[0]))
    cg_ = contour_generator(x=xs, y=ys, z=sm)
    lv0 = math.ceil(float(zin.min()) / CONTOUR_INTERVAL) * CONTOUR_INTERVAL
    contours = []
    bld_cut = unary_union([g for g, b in zip(bld_geoms, buildings) if b["inContext"]]).buffer(0.2)
    for z in np.arange(lv0, float(zin.max()) + 1e-6, CONTOUR_INTERVAL):
        for ln in cg_.lines(float(z)):
            if len(ln) < 2:
                continue
            Ls = LineString(ln).intersection(ctx).difference(bld_cut)
            for part in (Ls.geoms if hasattr(Ls, "geoms") else [Ls]):
                if part.geom_type == "LineString" and part.length >= 3:
                    part = part.simplify(0.15)
                    contours.append({"z": round(float(z), 2), "index": bool(abs(z - round(z)) < 1e-6), "coordinates": [[round(x, 2), round(y, 2)] for x, y in part.coords]})
    terrain = {"grid": {"file": "terrain.bin", "dtype": "int16-le", "unit": "mm above zOffsetM", "zScale": 0.001, "zOffsetM": zoff, "x0": tx0, "y0": ty0, "cellM": 1.0, "nx": int(tsub.shape[1]), "ny": int(tsub.shape[0]),
                        "registration": "cell centres at x0 + (i + 0.5) * cellM, y0 + (j + 0.5) * cellM; row j = 0 is the southern row", "interpolation": "bilinear between cell centres"},
               "verticalDatum": frame.VERTICAL_DATUM, "verticalExaggeration": 1.0,
               "statsInContext": {"minM": r3(zin.min()), "maxM": r3(zin.max()), "meanM": r3(zin.mean())},
               "statsInStudyArea": {"minM": r3(zb.min()), "maxM": r3(zb.max()), "meanM": r3(zb.mean()), "cells": int(zb.size)},
               "survey": {"sourceId": ELEV["id"], "date": ELEV["date"], "label": ELEV["label"], "short": ELEV["short"]},
               "evidence": {"status": "source", "sourceId": ELEV["id"], "date": ELEV["date"], "method": ELEV["terrainMethod"], "resolutionM": 1.0, "uncertainty": ELEV["terrainUncertainty"]},
               "contours": {"intervalM": CONTOUR_INTERVAL, "indexEveryM": 1.0, "smoothingSigmaM": CONTOUR_SMOOTH_SIGMA_M,
                            "note": "drawn from a Gaussian-smoothed copy of the grid for legibility, clipped at buildings; queries use the unsmoothed grid", "lines": contours}}

    # ---------------- sun exposure (same engine, same lattice rule)
    sun_meta = sunlib.build(axis=axis, grid=G, dtm=dtm, buildings=[(g, b) for g, b in zip(bld_geoms, buildings)], trees=trees, ctx_uv=CONTEXT_UV,
                            out_path=os.path.join(OUT, "sun.bin"), leaf_on=LEAF_ON, rasterize_fn=G.raster)
    report["sun"] = sun_meta.pop("_report")
    sun_meta["evidence"]["inputIds"] = ["ubc-buildings", ELEV["id"], "ubc-trees"]; sun_meta["evidence"]["date"] = ACCESSED
    sun_meta["storage"]["lattice"]["frame"] = "site axis uv (georef.mallAxis)"
    # the study area alone: what the courtyard gets
    Lt = sun_meta["storage"]["lattice"]; planes = np.fromfile(os.path.join(OUT, "sun.bin"), np.uint8).reshape(-1, Lt["nv"], Lt["nu"])
    uu2, vv2 = np.meshgrid(Lt["u0"] + (np.arange(Lt["nu"]) + 0.5), Lt["v0"] + (np.arange(Lt["nv"]) + 0.5)); bx, by = axis.xy(uu2, vv2)
    inb = shapely.contains_xy(cand_u, bx, by)
    report["sunOnFramework"] = {}
    for dday in sun_meta["days"]:
        for vname, pi in dday["planes"].items():
            v = planes[pi][inb]; v = v[v != 255] * 0.1
            report["sunOnFramework"][f"{dday['id']}.{vname}"] = {"cells": int(v.size), "meanH": round(float(v.mean()), 2), "minH": round(float(v.min()), 2), "maxH": round(float(v.max()), 2)} if v.size else None

    # ---------------- coverage statistics
    cover = unary_union([hard_u, soft_u, bld_ctx_u])
    tin = [t for g, t in trees if t["inContext"]]; tstudy = [t for g, t in trees if t["inStudyArea"]]
    report["context"] = {"uv": list(CONTEXT_UV), "areaM2": r3(ctx.area), "bboxLocal": [r3(v) for v in ctx.bounds],
                         "hardscapeM2": r3(hard_u.area), "softscapeM2": r3(soft_u.area), "buildingsM2": r3(bld_ctx_u.area),
                         "hardSoftOverlapM2": r3(hard_u.intersection(soft_u).area), "unclassifiedM2": r3(ctx.difference(cover).area),
                         "trees": {"inContext": len(tin), "inStudyArea": len(tstudy), "present": sum(1 for t in tin if t["present"]),
                                   "heightMeasured": sum(1 for t in tin if t["heightM"]["evidence"]["status"] == "measured"),
                                   "heightEstimated": sum(1 for t in tin if t["heightM"]["evidence"]["status"] == "estimated"),
                                   "heightUnknown": sum(1 for t in tin if t["heightM"]["evidence"]["status"] == "unknown"),
                                   "crownMeasured": sum(1 for t in tin if t["crownRadiusM"]["evidence"]["status"] == "measured"),
                                   "taxonKnown": sum(1 for t in tin if t["taxon"]),
                                   "studyAreaTaxa": sorted({t["taxon"] for t in tstudy if t["taxon"]})},
                         "buildings": {"inContext": sum(1 for b in buildings if b["inContext"]), "inAnalysis": len(buildings), "withRoofZones": sum(1 for b in buildings if len(b["parts"]) > 1)},
                         "softscapeByType": {}, "hardscapeByType": {}}
    for g, r in soft:
        report["context"]["softscapeByType"][r["type"]] = r3(report["context"]["softscapeByType"].get(r["type"], 0) + g.area)
    for g, r in hard:
        report["context"]["hardscapeByType"][r["type"]] = r3(report["context"]["hardscapeByType"].get(r["type"], 0) + g.area)
    report["terrain"] = terrain["statsInContext"] | {"contours": len(contours), "studyArea": terrain["statsInStudyArea"]}
    report["sections"] = {s["id"]: s["areaM2"] for s in sections}
    report["lawnParcels"] = lawn_parcels

    hr = {i["id"]: i for i in fetch_log["items"]}
    sources = [
        {"id": "ubc-landscape", "title": "UBC Vancouver landscape, soft and hard (ubcv_landscape_soft / _hard)", "publisher": "UBC Campus + Community Planning, UBCGeodata", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/landscape", "version": ubc_commit["commit"], "versionDate": ubc_commit["commitDate"], "accessed": ACCESSED, "license": "ODC Public Domain Dedication and License 1.0", "crs": "EPSG:4326 (as published)", "epoch": "compiled 2020, updated 2021, edits to 2026", "redistribution": "derived geometry committed"},
        {"id": "ubc-trees", "title": "UBC Vancouver campus trees (ubcv_campus_trees)", "publisher": "UBC Campus + Community Planning, UBCGeodata", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/blob/master/ubcv/landscape/README.md", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326", "epoch": "positions 2019-2025; measurements mostly 2019-2020", "notes": "trees only: shrubs, perennials and ground cover are not inventoried"},
        {"id": "ubc-buildings", "title": "UBC Vancouver buildings and sub-buildings (ubcv_buildings, ubcv_subbuildings)", "publisher": "UBC Campus + Community Planning, UBCGeodata", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/locations", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326", "notes": "BLDG_HEIGHT = grade to highest point of roof"},
        {"id": "ubc-entrances", "title": "UBC Vancouver building entrances (ubcv_building_entraces)", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/locations", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326"},
        {"id": "ubc-waterfeatures", "title": "UBC Vancouver water features (ubcv_municipal_waterfeatures)", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/landscape", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326"},
        {"id": "ubc-bollards", "title": "UBC Vancouver bollards (ubcv_bollards)", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/transportation", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326"},
        {"id": "hrdem-2016", "title": "HRDEM mosaic by LiDAR project: BC-Lower_Mainland_2016, 1 m DTM and DSM", "publisher": "Natural Resources Canada, CanElevation", "url": "https://datacube.services.geo.ca/stac/api/collections/hrdem-lidar/items/BC-Lower_Mainland_2016-1m", "accessed": ACCESSED, "license": "Open Government Licence - Canada 2.0", "crs": "EPSG:3979, heights CGVD2013", "epoch": "LiDAR acquisition tagged 2016-09-12",
         "status": "USED for terrain, roof heights and the shade analysis", "sha256": {k: hr[k]["sha256"] for k in ("hrdem-dtm", "hrdem-dsm") if k in hr}},
        {"id": "cov-lidar-2022", "title": "City of Vancouver LiDAR 2022 (tile 481000_5456000)", "publisher": "City of Vancouver", "url": "https://opendata.vancouver.ca/explore/dataset/lidar-2022/", "accessed": ACCESSED, "license": "Open Government Licence - Vancouver", "crs": "NAD83(CSRS) UTM 10N, CGVD28GVRD",
         "status": "NOT USED in this build: the portal refuses automated downloads and the tile (about 1 GB) was not on this computer. It would give a 0.5 m ground of 2022 and newer roof and crown heights; tools/main_mall/lidar2022.py reads it."},
    ]
    clim = json.load(open(os.path.join(ROOT, C["climateFrom"])))
    clim = json.loads(json.dumps(clim))
    slon, slat = clim["station"]["lonLat"]; olon, olat = frame.to_lonlat(axis.ox, axis.oy)
    clim["station"]["distanceFromSiteKm"] = round(haversine_km(slon, slat, olon, olat), 1)
    sources.append(clim["source"])

    env = {
        "elevation": {"unit": "m", "datum": frame.VERTICAL_DATUM, "derivedFrom": "terrain.grid", "evidence": terrain["evidence"], "coverage": "whole terrain grid", "note": "same grid as the terrain mesh; there is no second elevation dataset"},
        "slope": {"unit": "%", "alsoReported": "degrees; aspect in degrees clockwise from grid north (downslope direction)", "method": f"Horn 3 x 3 finite differences with a {SLOPE_STEP_M:g} m step on the bilinear terrain surface, computed at query time", "stepM": SLOPE_STEP_M, "aspectNullBelowPercent": 0.5,
                  "evidence": {"status": "calculated", "inputIds": [ELEV["id"]], "resolutionM": 2 * SLOPE_STEP_M, "uncertainty": "read over a 3 m window of a 1 m terrain from 2016: beside a building the producer's interpolation under the roof leaks into the reading; treat slope within 2 m of a wall as unknown"}},
        "sunExposure": sun_meta,
        "soilMoisture": {"unit": "class (dry / moist / wet) or volumetric %", "value": None, "observations": [], "evidence": {"status": "unknown", "method": None, "uncertainty": "no observation, irrigation or drainage record for this courtyard has been collected"},
                         "note": "terrain is never used to state moisture; a flow-accumulation proxy would be a separate, clearly named layer"},
        "soilPH": {"unit": "pH", "value": None, "samples": [], "evidence": {"status": "unknown", "method": None, "uncertainty": "no soil test; no regional value is spread over the site"}},
        "soilCharacteristics": {"fields": {k: {"value": None, "unit": u, "evidence": {"status": "unknown"}} for k, u in (("texture", "class"), ("effectiveDepthM", "m"), ("drainage", "class"), ("compaction", "class"), ("organicMatterPct", "%"))},
                                "note": "each field is missing independently; no soil profile is drawn"},
        "proximity": {"unit": "m", "method": "exact horizontal distance to the nearest boundary of the target geometry, computed at query time; 0 inside a target polygon",
                      "targets": [{"id": "path", "label": "Path or paved surface", "from": "layers.hardscape (all types)"}, {"id": "building", "label": "Building", "from": "layers.buildings footprints"},
                                  {"id": "treeTrunk", "label": "Tree trunk", "from": "layers.existingTrees points (present)"}, {"id": "treeCrown", "label": "Tree crown edge", "from": "trunk distance minus crown radius, 0 under a crown; null if no tree has a crown radius"},
                                  {"id": "fixed", "label": "Fixed element", "from": "layers.fixedElements"}, {"id": "water", "label": "Water feature", "from": "fixedElements of kind waterFeature"}],
                      "evidence": {"status": "calculated", "inputIds": ["ubc-landscape", "ubc-buildings", "ubc-trees"], "uncertainty": "inherits source accuracy (metre-level for trees); a distance is not a clearance rule"}},
    }

    # section cuts of the configuration, as lines in local metres across the context
    def cut_line(k):
        if k["along"] == "u":
            return [*map(r3, axis.xy(u0 + 4, k["at"])), *map(r3, axis.xy(u1 - 4, k["at"]))]
        return [*map(r3, axis.xy(k["at"], v0 + 4)), *map(r3, axis.xy(k["at"], v1 - 4))]
    cuts = [{"id": k["id"], "label": k["label"], "cut": [float(v) for v in cut_line(k)]} for k in C["cuts"]]

    model = {
        "schema": "generative-planting/site-model", "schemaVersion": "0.2.0",
        "site": {"id": C["id"], "name": C["name"], "shortName": C["shortName"], "extentDescription": C["extentDescription"], "phase": "01 environmental site model", "built": report["built"], "dataVersion": "0.1.0",
                 "provisional": True, "boundary": {"sectionId": sec_id, "statement": C["boundary"]["statement"], "areaM2": r3(boundary.area)},
                 "plantableFramework": {"rule": "soft-parcels", "statement": "the plantable framework is every soft-landscape parcel of the study area (lawn and existing planting bed), whole, minus hard landscape, buildings and water features",
                                        "notIncluded": "ground with no landscape record, and the parts of neighbouring beds that only reach into the boundary"},
                 "sectionCuts": cuts, "defaultCut": C["defaultCut"], "toVerify": C["toVerify"], "pieceWord": "area",
                 "view": {"axoAzDeg": open_az, "openSideBearingDeg": round(open_bearing, 1), "note": "the 3D view looks into the study area from its open side; the open side is the bearing from the centre of the boundary to the middle of the line that closes the building footprint, and the view looks the opposite way"}},
        "georef": {"frameId": frame.FRAME_ID, "projectedCrs": f"EPSG:{frame.EPSG_PROJECTED}", "originEN": [frame.E0, frame.N0], "originLonLat": [round(frame.ORIGIN_LON, 8), round(frame.ORIGIN_LAT, 8)],
                   "axes": "x = grid east, y = grid north, z = up; metres", "verticalDatum": frame.VERTICAL_DATUM,
                   "meridianConvergenceDeg": round(frame.CONVERGENCE_DEG, 5), "trueNorthGridAzimuthDeg": round(-frame.CONVERGENCE_DEG, 5), "pointScaleFactor": round(frame.SCALE_FACTOR, 7),
                   "frameNote": "the campus frame of the Main Mall model: the same origin, so the two sites share coordinates",
                   "siteLonLat": [round(olon, 7), round(olat, 7)],
                   "sourceCrs": {"ubc": "EPSG:4326 as published (no datum shift applied to NAD83)", "hrdem": "EPSG:3979 + CGVD2013"},
                   "registration": report["registration"],
                   "mallAxis": {"origin": [r3(axis.ox), r3(axis.oy)], "dir": [round(axis.dx, 8), round(axis.dy, 8)], "bearingGridDeg": round(axis.bearing, 3), "definition": C["axis"]["definition"], "role": "site axis"},
                   "contextExtent": {"uv": list(CONTEXT_UV), "geometry": gj(clean(ctx)), "areaM2": r3(ctx.area)},
                   "analysisExtent": {"description": "buildings and trees inside this square are used for shade", "bboxLocal": [acx - A, acy - A, acx + A, acy + A]}},
        "sources": sources,
        "climate": clim,
        "sections": sections,
        "layers": {"buildings": [b for b in buildings if b["inContext"]], "hardscape": [r for g, r in hard], "softscape": [r for g, r in soft], "existingTrees": [t for g, t in trees if t["inContext"]],
                   "fixedElements": fixed, "lawnParcels": lawn_parcels, "candidatePlantable": [r for g, r in cands]},
        "terrain": terrain,
        "environment": env,
        "overrides": [],
        "futureLayers": {"designExtent": {"status": "interactive", "unit": "candidatePlantable ids"}, "plantingBeds": None, "environmentalCells": None, "bedEnvironmentOverlay": None, "plantingMix": None, "plantInstances": None,
                         "note": "null = not produced by the site model; no placeholder data"},
    }
    model["environment"]["sunExposure"]["obstaclesOutsideContext"] = {
        "note": "used by the shade analysis, not drawn; rebuild from the sources with tools/site/build_site.py",
        "buildings": [{"id": b["id"], "name": b["name"], "heightM": b["heightM"]["value"], "heightStatus": b["heightM"]["evidence"]["status"], "baseZ": b["baseZ"],
                       "distanceToContextM": b["distanceToContextM"], "constructionStatus": b["constructionStatus"]} for b in buildings if not b["inContext"] and b["parts"]],
        "treeCount": sum(1 for g, t in trees if not t["inContext"] and t["present"] and t["heightM"]["value"] is not None)}
    geom_hash = hashlib.sha256(json.dumps([model["sections"], model["layers"], model["georef"]["mallAxis"]], sort_keys=True).encode()).hexdigest()[:16]
    terr_hash = hashlib.sha256(open(os.path.join(OUT, "terrain.bin"), "rb").read()).hexdigest()[:16]
    model["site"]["geometryVersion"] = geom_hash; model["site"]["terrainVersion"] = terr_hash
    model["environment"]["sunExposure"]["analysisVersion"] = hashlib.sha256(open(os.path.join(OUT, "sun.bin"), "rb").read()).hexdigest()[:16]
    model["environment"]["sunExposure"]["geometryVersion"] = geom_hash
    with open(os.path.join(OUT, "site.json"), "w") as f:
        json.dump(model, f, separators=(",", ":"), ensure_ascii=False)
    with open(os.path.join(OUT, "climate.json"), "w") as f:
        json.dump(clim, f, indent=1)
    report["versions"] = {"geometry": geom_hash, "terrain": terr_hash, "sun": model["environment"]["sunExposure"]["analysisVersion"]}
    report["files"] = {n: os.path.getsize(os.path.join(OUT, n)) for n in ("site.json", "terrain.bin", "sun.bin")}
    report["counts"] = {k: len(v) for k, v in model["layers"].items()}
    report["sourcesFetched"] = fetch_log
    with open(os.path.join(OUT, "build_report.json"), "w") as f:
        json.dump(report, f, indent=1)
    print(json.dumps({k: report[k] for k in ("axis", "boundary", "elevationSource", "registration", "candidate", "context", "terrain", "sunOnFramework", "versions", "files", "counts")}, indent=1))


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]))
