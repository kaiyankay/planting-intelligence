"""Build the canonical UBC Main Mall Sections 3-5 site model from the raw sources.

    .venv/bin/python tools/main_mall/fetch_sources.py     # once, fills private-inputs/main-mall/raw
    .venv/bin/python tools/main_mall/build_site.py        # writes data/main-mall/*

Outputs (all derived, deterministic for the same inputs):
    data/main-mall/site.json      canonical model: georef, sources, sections, layers, terrain meta, environment
    data/main-mall/terrain.bin    Int16 LE, mm above terrain.grid.zOffsetM, row 0 = south, cell centres; cell size in terrain.grid.cellM
    data/main-mall/sun.bin        Uint8 planes of potential direct-sun hours x 10 (255 = no data), see sun.py
    data/main-mall/build_report.json   numbers used by the docs and the tests (areas, residuals, coverage)

Nothing here is hand-drawn: every geometry comes from UBC open data, the official site-map PDF (section
perimeters only, digitised from its vector paths) or LiDAR. Assumptions are written into the model next
to the values they produce.

Elevation: if tools/main_mall/lidar2022.py has been run (City of Vancouver LiDAR 2022, 0.5 m, downloaded by
hand), terrain, roof heights and missing tree heights come from it and the NRCan HRDEM 2016 rasters are
kept as the check and as the fill for the 10 m strip east of the tiles. Without it the build falls back
to HRDEM 2016 at 1 m and says so in the model.
"""
import hashlib, json, math, os, sys, time
import numpy as np
import shapely
from shapely.geometry import shape, box, Point, Polygon, MultiPolygon, LineString, mapping
from shapely.ops import unary_union
from shapely import affinity
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import Affine
from rasterio.features import rasterize, shapes as rio_shapes
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frame  # noqa: E402
import sun as sunlib  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, "private-inputs", "main-mall", "raw")
UBC = os.path.join(RAW, "ubc-geodata", "ubcv")
OUT = os.path.join(ROOT, "data", "main-mall")
# Data versions of the site model. 1.0 is the Phase 01 record (phase-01-stable-r2) and stays as it is.
# 1.1 corrects the plantable framework only (FRAMEWORK_RULE 2, see plantable_framework); it is written beside 1.0 and
# shares the terrain and sun binaries with it when they are byte-identical.
DATA_VERSIONS = {"1.0": {"frameworkRule": 1, "out": OUT, "semver": "1.0.0"},
                 "1.1": {"frameworkRule": 2, "out": os.path.join(OUT, "v1.1"), "semver": "1.1.0", "supersedes": "1.0", "shareBinariesWith": OUT}}
DATA_VERSION = "1.0"
ACCESSED = "2026-11-28"

# ---------------------------------------------------------------- configuration (documented choices)
CONTEXT_UV = (-40.0, -82.0, 200.0, 82.0)   # u0, v0, u1, v1 in mall-axis metres: Agricultural Rd .. Martha Piper Plaza, both building fronts
ANALYSIS_HALF = 450.0                        # buildings and trees inside this square (local m) can cast shade on the site
TERRAIN_MARGIN = 12.0
CONTOUR_INTERVAL = 0.25
CONTOUR_SMOOTH_SIGMA_M = 2.0
ROOF_MIN_ZONE_M2 = 120.0
ROOF_LEVEL_STEP_M = 3.5
ROOF_MEDIAN_WINDOW_M = {1.0: 5.0, 0.5: 3.5}  # median filter on the roof heights before levels are cut, by raster cell
SLOPE_STEP_M = 1.0                           # Horn gradient step: slope is read over a 3 x 3 m window whatever the terrain cell
LIDAR22 = os.path.join(ROOT, "private-inputs", "main-mall", "derived", "lidar2022")
LEAF_ON = ("05-01", "10-15")                 # assumption used by the seasonal sun variant (deciduous crowns in leaf)

EVERGREEN_GENERA = {"thuja", "pinus", "chamaecyparis", "chamecypairs", "tsuga", "taxus", "ilex", "picea", "abies", "pseudotsuga",
                    "cryptomeria", "calocedrus", "cedrus", "sequoiadendron", "sequoia", "juniperus", "arbutus", "cupressus",
                    "cunninghamia", "sciadopitys", "araucaria", "thujopsis", "x cupressocyparis", "cupressocyparis", "rhododendron", "prunus laurocerasus"}
DECIDUOUS_CONIFERS = {"larix", "metasequoia", "taxodium", "ginkgo"}
CONIFER_GENERA = (EVERGREEN_GENERA - {"ilex", "arbutus", "rhododendron", "prunus laurocerasus"}) | {"larix", "metasequoia", "taxodium"}


def r3(v):
    return None if v is None else round(float(v), 3)


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


# ---------------------------------------------------------------- loading
def to_local_geom(g):
    return shapely.transform(g, lambda c: np.column_stack(frame.to_local(c[:, 0], c[:, 1])))


def load(rel, clip):
    out = []
    with open(os.path.join(UBC, rel)) as f:
        for ft in json.load(f)["features"]:
            if ft["geometry"] is None:
                continue
            g = shapely.make_valid(to_local_geom(shape(ft["geometry"])))
            if g.intersects(clip):
                out.append((g, ft["properties"]))
    return out


def polys(g):
    if g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    if g.geom_type in ("MultiPolygon", "GeometryCollection"):
        return [p for q in g.geoms for p in polys(q)]
    return []


def clean(g, min_area=0.05):
    """valid, mm-snapped polygonal geometry (or None)."""
    g = shapely.set_precision(shapely.make_valid(g), 0.001)
    ps = [p for p in polys(g) if p.area >= min_area]
    if not ps:
        return None
    return ps[0] if len(ps) == 1 else MultiPolygon(ps)


def gj(g):
    def rnd(c):
        return [[round(x, 3), round(y, 3)] for x, y in c]
    if g.geom_type == "Polygon":
        return {"type": "Polygon", "coordinates": [rnd(g.exterior.coords)] + [rnd(h.coords) for h in g.interiors]}
    if g.geom_type == "MultiPolygon":
        return {"type": "MultiPolygon", "coordinates": [[rnd(p.exterior.coords)] + [rnd(h.coords) for h in p.interiors] for p in g.geoms]}
    if g.geom_type == "LineString":
        return {"type": "LineString", "coordinates": rnd(g.coords)}
    if g.geom_type == "Point":
        return {"type": "Point", "coordinates": [round(g.x, 3), round(g.y, 3)]}
    raise ValueError(g.geom_type)


# ---------------------------------------------------------------- mall axis frame
class Axis:
    def __init__(self, ox, oy, dx, dy):
        self.ox, self.oy, self.dx, self.dy = ox, oy, dx, dy      # (dx,dy) unit vector along +u; +v = left of +u

    def uv(self, x, y):
        x = np.asarray(x) - self.ox; y = np.asarray(y) - self.oy
        return x * self.dx + y * self.dy, -x * self.dy + y * self.dx

    def xy(self, u, v):
        u = np.asarray(u); v = np.asarray(v)
        return self.ox + u * self.dx - v * self.dy, self.oy + u * self.dy + v * self.dx

    def geom_uv(self, g):
        return shapely.transform(g, lambda c: np.column_stack(self.uv(c[:, 0], c[:, 1])))

    def geom_xy(self, g):
        return shapely.transform(g, lambda c: np.column_stack(self.xy(c[:, 0], c[:, 1])))

    @property
    def bearing(self):
        return math.degrees(math.atan2(self.dx, self.dy)) % 360


def find_axis(roads, soft):
    """u axis = Main Mall centre line from Agricultural Road towards University Boulevard.
    Direction: least-squares through the six central lawn panels; origin: where the Agricultural Road
    centre line crosses it."""
    def named(n):
        return unary_union([g for g, p in roads if n.lower() in json.dumps(p).lower()])
    mm, ag, ub = named("Main Mall"), named("Agricultural"), named("University Boulevard")
    a = np.array(mm.intersection(ag).centroid.coords[0]); b = np.array(mm.intersection(ub).centroid.coords[0])
    d0 = (b - a) / np.linalg.norm(b - a)
    rough = Axis(a[0], a[1], d0[0], d0[1])
    central = []
    for g, p in soft:
        if p["LSSOFT_TYPE"] != "Lawn":
            continue
        q = rough.geom_uv(g); c = q.centroid
        if 0 < c.x < 175 and abs(c.y) < 6 and q.bounds[1] > -12 and q.bounds[3] < 12:
            central.append((g, p))
    # direction: long edges of the union's minimum rotated rectangle
    mrr = unary_union([g for g, p in central]).minimum_rotated_rectangle
    c = np.array(mrr.exterior.coords)
    e = max(((c[i + 1] - c[i]) for i in range(4)), key=lambda v: np.hypot(*v))
    d = e / np.hypot(*e)
    if d @ d0 < 0:
        d = -d
    ctr = np.array(mrr.centroid.coords[0])
    # origin: projection of the Agricultural Rd crossing onto the centre line through ctr
    o = ctr + d * ((a - ctr) @ d)
    return Axis(o[0], o[1], d[0], d[1]), central, {"agriculturalCrossing": a.tolist(), "universityCrossing": b.tolist()}


# ---------------------------------------------------------------- rasters
def warp(kind, transform, shape_, resampling=Resampling.bilinear):
    src = os.path.join(RAW, "hrdem", f"BC-Lower_Mainland_2016-1m-{kind}-mainmall.tif")
    with rasterio.open(src) as ds:
        dst = np.full(shape_, np.nan, np.float32)
        reproject(ds.read(1), dst, src_transform=ds.transform, src_crs=ds.crs, src_nodata=ds.nodata,
                  dst_transform=transform, dst_crs=f"EPSG:{frame.EPSG_PROJECTED}", dst_nodata=np.nan, resampling=resampling)
    return dst


def load_lidar2022(half):
    """rasters written by lidar2022.py (row 0 = north, heights already in CGVD2013), or None if absent."""
    mp = os.path.join(LIDAR22, "meta.json")
    if not os.path.exists(mp):
        return None
    meta = json.load(open(mp))
    assert meta["halfM"] == half, "lidar2022.py was run for a different analysis square"
    out = {"meta": meta, "cellM": float(meta["cellM"])}
    for k in ("dtm", "dsm", "bld", "veg", "ground_n"):
        with rasterio.open(os.path.join(LIDAR22, k + ".tif")) as ds:
            out[k] = ds.read(1)
    return out


def north_up_transform(x0, y1, cell=1.0):
    """affine for a north-up local grid whose top-left corner is local (x0, y1)."""
    return Affine(cell, 0, frame.E0 + x0, 0, -cell, frame.N0 + y1)


class Grid:
    """north-up local grid, row 0 = NORTH (raster order). cell centres at x0+0.5.., y1-0.5.."""
    def __init__(self, x0, y0, x1, y1, cell=1.0):
        self.x0, self.y0, self.x1, self.y1, self.cell = x0, y0, x1, y1, cell
        self.nx = int(round((x1 - x0) / cell)); self.ny = int(round((y1 - y0) / cell))
        self.tr = north_up_transform(x0, y1, cell)
        self.tr_local = Affine(cell, 0, x0, 0, -cell, y1)

    def sample(self, a, x, y):
        """bilinear sample at local x, y (cell-centre registration)."""
        fx = (np.asarray(x, float) - self.x0) / self.cell - 0.5
        fy = (self.y1 - np.asarray(y, float)) / self.cell - 0.5
        ix = np.clip(np.floor(fx).astype(int), 0, self.nx - 2); iy = np.clip(np.floor(fy).astype(int), 0, self.ny - 2)
        tx = np.clip(fx - ix, 0, 1); ty = np.clip(fy - iy, 0, 1)
        return (a[iy, ix] * (1 - tx) * (1 - ty) + a[iy, ix + 1] * tx * (1 - ty) + a[iy + 1, ix] * (1 - tx) * ty + a[iy + 1, ix + 1] * tx * ty)

    def raster(self, pairs, fill=0, dtype="float32", all_touched=False):
        pairs = [(g, v) for g, v in pairs if g is not None and not g.is_empty]
        if not pairs:
            return np.full((self.ny, self.nx), fill, dtype)
        return rasterize(pairs, out_shape=(self.ny, self.nx), transform=self.tr_local, fill=fill, dtype=dtype, all_touched=all_touched)


# ---------------------------------------------------------------- official sections from the site-map PDF
def read_pdf_sections():
    import pymupdf
    doc = pymupdf.open(os.path.join(RAW, "ubc-planning", "File_AnnotatedSiteMap_MAIN.pdf"))
    page = doc[1]
    reds = []
    for dr in page.get_drawings():
        c = dr.get("color")
        if not (c and c[0] > 0.7 and c[1] < 0.3):
            continue
        pts = []
        for it in dr["items"]:
            if it[0] == "l":
                for q in (it[1], it[2]):
                    t = (round(q.x, 2), round(q.y, 2))
                    if not pts or pts[-1] != t:
                        pts.append(t)
        if len(pts) >= 4 and pts[0][1] < 400:      # the legend sample lies lower on the page
            if pts[0] == pts[-1]:
                pts = pts[:-1]
            reds.append(pts)
    reds.sort(key=lambda p: min(x for x, y in p))
    icons = {"hydrant": [], "outlet": []}
    for im in page.get_images(full=True):
        w, h = im[2], im[3]
        kind = "outlet" if (w, h) == (116, 101) else "hydrant" if (w, h) == (123, 131) else None
        if not kind:
            continue
        for r in page.get_image_rects(im[0]):
            if r.y0 < 400:
                icons[kind].append(((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, (r.x1 - r.x0)))
    labels = {}
    for b in page.get_text("dict")["blocks"]:
        for ln in b.get("lines", []):
            for s in ln["spans"]:
                t = s["text"].strip()
                if t.startswith("F") and "-" in t and len(t) <= 6:
                    labels[t] = ((s["bbox"][0] + s["bbox"][2]) / 2, (s["bbox"][1] + s["bbox"][3]) / 2)
    return reds, icons, labels


def georef_pdf(reds, lawns_uv):
    """Similarity transform PDF points -> mall-axis (u, v). Three control values, all from GIS:
    west end of the first lawn panel, east end of the last, lateral centre of the lawn union. The
    Section 3 | 4 boundary (PDF) against the cairn octagon centre (GIS) and the Section 4 diagonal against
    the lawn edge are independent checks and are reported as residuals."""
    xs = [x for r in reds for x, y in r]; ys = [y for r in reds for x, y in r]
    un = unary_union(lawns_uv)
    u_w, v_lo, u_e, v_hi = un.bounds
    s = (max(xs) - min(xs)) / (u_e - u_w)              # pt per metre
    yc = (min(ys) + max(ys)) / 2
    vc = (v_lo + v_hi) / 2

    def f(x, y):
        return (u_w + (x - min(xs)) / s, vc - (y - yc) / s)      # PDF y grows downwards; +v = Chemistry side = top of the map
    return f, s


# ---------------------------------------------------------------- buildings: roof zones from LiDAR
def roof_parts(fp_uv, nd_uv, uvgrid, ubc_h):
    """Split a footprint into flat roof zones with the LiDAR height above ground, in the mall-aligned
    lattice so zone boundaries follow the building grain. Returns [(polygon_uv, height_m)] or None if
    LiDAR shows no building there (built or changed after the survey)."""
    u0, v0, cell = uvgrid
    b = fp_uv.bounds
    c0 = max(0, int(math.floor((b[0] - u0) / cell)) - 1); c1 = min(nd_uv.shape[1], int(math.ceil((b[2] - u0) / cell)) + 1)
    r0 = max(0, int(math.floor((b[1] - v0) / cell)) - 1); r1 = min(nd_uv.shape[0], int(math.ceil((b[3] - v0) / cell)) + 1)
    if c1 - c0 < 3 or r1 - r0 < 3:
        return None
    sub = nd_uv[r0:r1, c0:c1]
    tr = Affine(cell, 0, u0 + c0 * cell, 0, cell, v0 + r0 * cell)       # row index grows with v
    mask = rasterize([(fp_uv, 1)], out_shape=sub.shape, transform=tr, fill=0, dtype="uint8").astype(bool)
    if mask.sum() * cell * cell < 30:
        return None
    vals = sub[mask]
    if np.nanpercentile(vals, 50) < 3.0:
        return None
    sm = ndimage.median_filter(np.where(np.isnan(sub), 0, sub), size=int(round(ROOF_MEDIAN_WINDOW_M[cell] / cell)) | 1)
    # 1-D levels: sort heights, start a new level when the gap to the running level mean exceeds the step
    hs = np.sort(sm[mask]); levels = []; cur = [hs[0]]
    for h in hs[1:]:
        if h - np.mean(cur) > ROOF_LEVEL_STEP_M and len(cur) > 0:
            levels.append(cur); cur = [h]
        else:
            cur.append(h)
    levels.append(cur)
    cuts = [lv[0] for lv in levels[1:]]
    lab = np.zeros(sub.shape, np.int32)
    for c in cuts:
        lab += (sm >= c)
    lab = np.where(mask, lab + 1, 0)
    # remove small zones: majority filter, repeated
    for _ in range(6):
        changed = False
        for lv in np.unique(lab[lab > 0]):
            comp, n = ndimage.label(lab == lv)
            sizes = ndimage.sum(np.ones_like(comp), comp, range(1, n + 1))
            for k, sz in enumerate(sizes, start=1):
                if sz * cell * cell < ROOF_MIN_ZONE_M2:
                    m = comp == k
                    ring = ndimage.binary_dilation(m, iterations=1) & ~m & (lab > 0)
                    if ring.any():
                        nb = lab[ring]
                        # merge into the neighbouring level closest in height
                        cand = np.unique(nb)
                        hm = np.median(sm[m])
                        best = min(cand, key=lambda q: abs(np.median(sm[lab == q]) - hm))
                        lab[m] = best; changed = True
        if not changed:
            break
    parts = []
    for geom, val in rio_shapes(lab.astype(np.int32), mask=lab > 0, transform=tr):
        zone = shape(geom)
        zm = rasterize([(zone, 1)], out_shape=sub.shape, transform=tr, fill=0, dtype="uint8").astype(bool) & mask
        if zm.sum() == 0:
            continue
        h = float(np.nanpercentile(sub[zm], 60))
        parts.append((zone, h))
    if not parts:
        return None
    # clip zones to the true footprint; grow zones slightly first so the footprint edge, not the pixel edge, bounds them
    out = []; used = None
    for zone, h in sorted(parts, key=lambda t: -t[1]):
        z = zone.buffer(0.75 * cell, join_style=2).simplify(1.1 * cell).intersection(fp_uv)
        if used is not None:
            z = z.difference(used)
        z = clean(z, 4.0)
        if z is None:
            continue
        used = z if used is None else unary_union([used, z])
        out.append((z, h))
    rest = clean(fp_uv.difference(used), 4.0) if used is not None else None
    if rest is not None and out:
        out.append((rest, min(h for _, h in out)))
    # merge zones whose heights ended up within 1.5 m
    out.sort(key=lambda t: t[1]); merged = []
    for z, h in out:
        if merged and abs(h - merged[-1][1]) < 1.5:
            a = merged[-1][0].area; zz = clean(unary_union([merged[-1][0], z]))
            merged[-1] = (zz, (merged[-1][1] * a + h * z.area) / (a + z.area))
        else:
            merged.append((z, h))
    return [(z, h) for z, h in merged if z is not None]


# ---------------------------------------------------------------- trees
def genus_of(taxa):
    return (taxa or "").strip().split(" ")[0].lower().replace("×", "x")


def leaf_habit(taxa, tree_type):
    g = genus_of(taxa); t = (tree_type or "").lower()
    low = (taxa or "").lower()
    if g in DECIDUOUS_CONIFERS:
        return "deciduous", "genus"
    if g in EVERGREEN_GENERA or "laurocerasus" in low or "lusitanica" in low or "magnolia grandiflora" in low:
        return "evergreen", "genus"
    if g:
        return "deciduous", "genus (not in the evergreen list)"
    if t in ("coniferous", "evergreen", "c"):
        return "evergreen", "TREE_TYPE"
    if t in ("deciduous",):
        return "deciduous", "TREE_TYPE"
    return None, None


def crown_top(nd, grid, x, y, radius):
    """highest finite value of the height-above-ground raster within `radius` of (x, y), or None."""
    c = grid.cell; ci = (x - grid.x0) / c; ri = (grid.y1 - y) / c; w = int(math.ceil(radius / c)) + 1
    j0, j1 = max(0, int(ri) - w), min(grid.ny, int(ri) + w + 1); i0, i1 = max(0, int(ci) - w), min(grid.nx, int(ci) + w + 1)
    if j0 >= j1 or i0 >= i1:
        return None
    sub_ = nd[j0:j1, i0:i1]
    d2 = ((np.arange(i0, i1) + 0.5 - ci) * c)[None, :] ** 2 + ((np.arange(j0, j1) + 0.5 - ri) * c)[:, None] ** 2
    v = sub_[(d2 <= radius * radius) & np.isfinite(sub_)]
    return float(v.max()) if v.size else None


def num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- plantable framework
def seam_zones(sec_uv, names):
    """One zone per section in the mall frame. Consecutive sections are separated on the centre line of the gap the
    official drawing leaves between their facing end edges (the line through the midpoints of the two pairs of
    facing corners), extended across the mall. The zones tile the plane: no lawn can fall between two of them."""
    def ends(poly):
        c = list(poly.exterior.coords)[:-1]
        assert len(c) == 4, "a section outline is expected to be a quadrilateral"
        top = sorted([q for q in c if q[1] > 0]); bot = sorted([q for q in c if q[1] <= 0])
        assert len(top) == 2 and len(bot) == 2
        return {"w": (bot[0], top[0]), "e": (bot[1], top[1])}
    E = {n: ends(sec_uv[n]) for n in names}
    seams = []
    for a, b in zip(names, names[1:]):
        p = [((E[a]["e"][k][0] + E[b]["w"][k][0]) / 2, (E[a]["e"][k][1] + E[b]["w"][k][1]) / 2) for k in (0, 1)]      # bottom, top
        d = (p[1][0] - p[0][0], p[1][1] - p[0][1]); n = math.hypot(*d); d = (d[0] / n, d[1] / n)
        seams.append({"between": [a, b], "bottom": p[0], "top": p[1], "dir": d,
                      "gapM": [round(math.hypot(E[b]["w"][k][0] - E[a]["e"][k][0], E[b]["w"][k][1] - E[a]["e"][k][1]), 3) for k in (0, 1)]})
    R = 2000.0
    zones = {}
    for i, n in enumerate(names):
        z = box(-R, -R, R, R)
        for j, sm in enumerate(seams):
            (bx_, by_), (dx, dy) = sm["bottom"], sm["dir"]
            a = (bx_ - dx * 3 * R, by_ - dy * 3 * R); b = (bx_ + dx * 3 * R, by_ + dy * 3 * R)
            # d points towards +v (bottom -> top); +u lies to its right: the half plane of the later sections
            later = Polygon([a, b, (b[0] + dy * 3 * R, b[1] - dx * 3 * R), (a[0] + dy * 3 * R, a[1] - dx * 3 * R)])
            z = z.intersection(later) if j < i else z.difference(later)
        zones[n] = z
        assert z.contains(sec_uv[n].centroid), "a seam zone does not hold its own section"
    return zones, seams


def plantable_framework(rule, central_sorted, axis, sec_uv, sec_names, obstacles):
    """Lawn parcels and candidate plantable pieces.

    Rule 1 (data version 1.0, kept so that the Phase 01 record can be rebuilt): each central lawn is cut with the
    official section outline stretched x 3 across the mall. Stretching turns the diagonal end edges of Sections 4
    and 5 towards the perpendicular and the outlines leave a 1 m gap at the cairn, so 43.8 m2 of lawn fell outside
    every piece and was dropped (two triangles at the diagonal path, two strips at the cairn).

    Rule 2 (data version 1.1): the lawn polygon decides the shape. A piece is the whole GIS lawn panel minus hard
    landscape, buildings and water features; the official outlines never cut lawn away, they only say which section
    a piece belongs to (seam_zones). It is built as the rule 1 piece plus the lawn rule 1 left out, so every vertex
    of a 1.0 piece is still on the 1.1 piece and a design drawn on 1.0 lies inside 1.1 exactly. Lawn left out is
    joined to the piece of the same panel in the same zone; a part under 1 m2 with no such piece joins the largest
    piece of its panel. The pieces of a panel must add up to the panel: this is asserted, so nothing can be dropped
    silently again."""
    lawn_parcels = []; cands = []; info = {"rule": rule}
    wide = {}
    for n in sec_names:
        sb = sec_uv[n].bounds
        wide[n] = affinity.scale(sec_uv[n], xfact=1, yfact=3, origin=((sb[0] + sb[2]) / 2, 0))     # keep the along-mall limits, widen across so the lawn edge decides
    if rule == 2:
        zones, seams = seam_zones(sec_uv, sec_names)
        info["seams"] = [{"between": [f"section.{n}" for n in sm["between"]], "centreLineUV": [[r3(sm["bottom"][0]), r3(sm["bottom"][1])], [r3(sm["top"][0]), r3(sm["top"][1])]], "officialGapM": sm["gapM"]} for sm in seams]
        info["joined"] = []
    for i, (g, p) in enumerate(central_sorted, start=1):
        g = clean(g); lid = f"lawn.mm.{i:02d}"
        guv = axis.geom_uv(g)
        net = clean(g.difference(obstacles))
        shares = {}; left = guv
        for n in sec_names:
            piece = clean(axis.geom_xy(guv.intersection(wide[n])).difference(obstacles), 1.0)
            if piece is not None:
                shares[n] = piece; left = left.difference(wide[n])
        if rule == 2:
            base = dict(shares)
            for n in sec_names:                                # `left` = lawn that is in no rule 1 piece
                part = clean(axis.geom_xy(left.intersection(zones[n])).difference(obstacles), 0.0005)
                if part is None:
                    continue
                to = n if (n in shares or part.area >= 1.0 or not shares) else max(shares, key=lambda k: shares[k].area)
                shares[to] = clean(unary_union([shares[to], part]), 0.0005) if to in shares else part
                info["joined"].append({"lawnId": lid, "sectionId": f"section.{to}", "areaM2": r3(part.area), "parts": len(polys(part))})
            shares = {n: shares[n] for n in sec_names if n in shares}
            assert net is not None and abs(sum(q.area for q in shares.values()) - net.area) < 0.02, f"{lid}: the pieces do not add up to the lawn ({sum(q.area for q in shares.values())} / {net.area})"
            for n, q in base.items():
                assert q.difference(shares[n]).area < 1e-9, f"{lid}: the 1.0 piece of section {n} is not inside the 1.1 piece"
            for q in shares.values():
                assert q.is_valid and all(len(h.coords) > 4 or Polygon(h).area > 0.05 for pp in polys(q) for h in pp.interiors), f"{lid}: a sliver hole was left where the parts were joined"
        lawn_parcels.append({"id": lid, "softscapeId": f"ss.{p['OBJECTID']}", "sectionIds": [f"section.{n}" for n in shares], "areaM2": r3(g.area), "netAreaM2": r3(net.area if net is not None else 0),
                             "uRangeM": [r3(guv.bounds[0]), r3(guv.bounds[2])]})
        for n, piece in shares.items():
            suffix = "" if len(shares) == 1 else "abcdef"[list(shares).index(n)]
            cands.append((piece, {"id": f"cp.mm.{i:02d}{suffix}", "lawnId": lid, "softscapeId": f"ss.{p['OBJECTID']}", "sectionId": f"section.{n}", "geometry": gj(piece), "areaM2": r3(piece.area),
                                  "evidence": {"status": "calculated", "inputIds": ["ubc-landscape", "ubc-buildings", "ubc-waterfeatures", "ubc-sitemap-annotated"],
                                               "method": ("GIS lawn polygon minus hard landscape, buildings and water features, cut at the official section limits" if rule == 1 else
                                                          "whole GIS lawn panel minus hard landscape, buildings and water features, up to its real paving edge; the official section outlines do not cut lawn away, they only assign the section; a panel crossed by a seam is divided on the centre line of the gap between the two outlines"),
                                               "uncertainty": "candidate mask only: tree root zones, irrigation and buried services are not surveyed; not a construction permission"}}))
    return lawn_parcels, cands, info


# ---------------------------------------------------------------- main
def main():
    global OUT
    DV = DATA_VERSIONS[DATA_VERSION]; BASE_OUT = OUT; OUT = DV["out"]
    os.makedirs(OUT, exist_ok=True)
    report = {"built": now()}
    A = ANALYSIS_HALF
    big = box(-A, -A, A, A)
    roads = load("transportation/geojson/ubcv_roads_simple.geojson", big)
    soft_all = load("landscape/geojson/ubcv_landscape_soft.geojson", big)
    hard_all = load("landscape/geojson/ubcv_landscape_hard.geojson", big)
    bld_all = load("locations/geojson/ubcv_buildings.geojson", big)
    trees_all = load("landscape/geojson/ubcv_campus_trees.geojson", big)
    water_all = load("landscape/geojson/ubcv_municipal_waterfeatures.geojson", big)
    boll_all = load("transportation/geojson/ubcv_bollards.geojson", big)
    poi_all = load("locations/geojson/ubcv_poi.geojson", big)
    fetch_log = json.load(open(os.path.join(RAW, "fetch_log.json")))
    ubc_commit = next(i for i in fetch_log["items"] if i["id"] == "ubc-geodata")

    axis, central, crossings = find_axis(roads, soft_all)
    u0, v0, u1, v1 = CONTEXT_UV
    ctx_uv = box(u0, v0, u1, v1)
    ctx = axis.geom_xy(ctx_uv)
    report["axis"] = {"origin": [r3(axis.ox), r3(axis.oy)], "bearingGridDeg": round(axis.bearing, 3), "centralLawnObjectIds": sorted(p["OBJECTID"] for g, p in central)}

    # ---------------- rasters
    G = Grid(-A, -A, A, A, 1.0)                      # analysis grid, north-up, 1 m (shade obstacles)
    dtm16 = warp("dtm", G.tr, (G.ny, G.nx)); dsm16 = warp("dsm", G.tr, (G.ny, G.nx))
    assert not np.isnan(dtm16).any(), "HRDEM DTM has gaps in the analysis square"
    L22 = load_lidar2022(A)
    if L22 is not None:
        # H = elevation grid at the LiDAR cell; the strip east of the tiles (NaN) is filled from HRDEM 2016
        H = Grid(-A, -A, A, A, L22["cellM"]); kq = int(round(1.0 / H.cell)); assert abs(kq * H.cell - 1.0) < 1e-9
        up = lambda a: np.repeat(np.repeat(a, kq, 0), kq, 1)
        outside22 = np.isnan(L22["dtm"])
        dtm_h = np.where(outside22, up(dtm16), L22["dtm"]).astype(np.float32)
        dsm_h = np.where(outside22 | np.isnan(L22["dsm"]), up(dsm16), L22["dsm"]).astype(np.float32)
        roof_nd = np.where(np.isnan(L22["bld"]), dsm_h, L22["bld"]) - dtm_h      # building-class returns where there are any: no overhanging crowns
        veg_nd = np.where(outside22, up(dsm16 - dtm16), L22["veg"] - dtm_h)      # NaN where no vegetation return
        ground_n = L22["ground_n"]
        m22 = L22["meta"]
        ELEV = {"id": "cov-lidar-2022", "date": m22["acquisitionUtc"][0][:10], "before": m22["acquisitionUtc"][0][:10].replace("-", ""), "cellM": H.cell,
                "label": f"City of Vancouver LiDAR {m22['acquisitionUtc'][0][:4]}, {H.cell:g} m", "short": "LiDAR 2022",
                "terrainMethod": f"mean of ground-class returns per {H.cell:g} m cell of the classified point cloud ({m22['densityPerM2']} pts/m2 in the analysis square); cells without a ground return are TIN-interpolated; "
                                 f"heights moved from CGVD28GVRD to CGVD2013 by {m22['datumShiftM']:+.3f} m ({m22['datumShiftMethod']}); stored to 1 mm",
                "terrainUncertainty": "publisher states 0.081 m vertical at 95 %; the datum shift is good to a few cm; under buildings and dense canopy the ground is interpolated; acquisition 2022-09-09, later regrading not included",
                "roofMethod": f"building-class returns minus bare earth, {H.cell:g} m cells", "treeMethod": f"highest vegetation-class return within 1.5 m of the recorded point, minus bare earth ({H.cell:g} m cells)"}
    else:
        H = G; kq = 1; outside22 = None; ground_n = None
        dtm_h = dtm16; dsm_h = dsm16; roof_nd = dsm16 - dtm16; veg_nd = roof_nd
        ELEV = {"id": "hrdem-2016", "date": "2016-09-12", "before": "20160101", "cellM": 1.0, "label": "HRDEM, LiDAR 2016, 1 m", "short": "LiDAR 2016",
                "terrainMethod": "HRDEM DTM (bare earth), native 1 m in EPSG:3979, bilinear resampling to the local 1 m grid; stored to 1 mm so that storage adds no slope error",
                "terrainUncertainty": "resampling adds no accuracy; ground under buildings and dense canopy is interpolated by the producer; acquisition 2016, later regrading not included",
                "roofMethod": "DSM - DTM, 1 m cells", "treeMethod": "max LiDAR nDSM in the 3 x 3 m around the recorded point"}
    block = lambda a, fn: fn(a.reshape(G.ny, kq, G.nx, kq), axis=(1, 3))
    dtm = block(dtm_h, np.mean).astype(np.float32)   # 1 m ground for the shade analysis
    report["elevationSource"] = {k: ELEV[k] for k in ("id", "date", "cellM", "label")}
    # mall-aligned lattice for roof zones (cell centres at u0 + (i + 0.5) * cell; rows grow with v)
    UVC = H.cell; uvu0, uvv0 = -200.0, -220.0; nu, nv = int(520 / UVC), int(460 / UVC)
    uu, vv = np.meshgrid(uvu0 + (np.arange(nu) + 0.5) * UVC, uvv0 + (np.arange(nv) + 0.5) * UVC)
    xx, yy = axis.xy(uu, vv)
    inside = (np.abs(xx) < A - 2) & (np.abs(yy) < A - 2)
    nd_uv = np.where(inside, H.sample(roof_nd, np.clip(xx, -A + 2, A - 2), np.clip(yy, -A + 2, A - 2)), np.nan)

    # registration check: roof mask from LiDAR vs footprints, integer metre shifts
    complete = [g for g, p in bld_all if p["CONSTR_STATUS"] == "Complete" and (p.get("OCCU_DATE") or "0") < ELEV["before"]]
    fpm = H.raster([(g, 1) for g in complete], dtype="uint8").astype(bool); roof = roof_nd > 4
    scores = {(dx, dy): int((np.roll(np.roll(fpm, dy * kq, 0), dx * kq, 1) & roof).sum() * H.cell * H.cell) for dx in range(-3, 4) for dy in range(-3, 4)}
    best = max(scores, key=scores.get)
    report["registration"] = {"method": f"overlap of building footprints completed before the survey (UBC) with {ELEV['short']} height above ground > 4 m, integer metre shifts -3..3",
                              "bestShiftEastNorthM": [best[0], -best[1]], "overlapAtBestM2": scores[best], "overlapAtZeroM2": scores[(0, 0)],
                              "footprintAreaM2": int(fpm.sum() * H.cell * H.cell)}

    # ---------------- sections (official perimeters)
    reds, icons, labels = read_pdf_sections()
    lawns_uv = [axis.geom_uv(g) for g, p in central]
    f_pdf, pt_per_m = georef_pdf(reds, lawns_uv)
    sec_names = ["3", "4", "5"]
    official = {"3": {"lengthM": [55], "widthM": 13}, "4": {"lengthM": [79, 66], "widthM": 13}, "5": {"lengthM": [17, 28], "widthM": 13, "alias": "Martha Piper Plaza North"}}
    sections = []; sec_uv = {}
    for name, pts in zip(sec_names, reds):
        poly_uv = Polygon([f_pdf(x, y) for x, y in pts])
        sec_uv[name] = poly_uv
    # independent checks
    cairn = [h for g in lawns_uv for h in g.interiors]
    cairn_u = Polygon(max(cairn, key=lambda h: Polygon(h).area)).centroid.x if cairn else None
    s34 = (sec_uv["3"].bounds[2] + sec_uv["4"].bounds[0]) / 2
    report["sectionGeoref"] = {"pdfPointsPerMetre": round(pt_per_m, 4), "impliedScale": f"1:{round(72 / 0.0254 / pt_per_m)}",
                               "check_S3S4_boundary_vs_cairn_centre_m": r3(s34 - cairn_u) if cairn_u is not None else None,
                               "sectionLengthsMeasuredM": {n: [r3(max(x for x, y in sec_uv[n].exterior.coords if y > 0) - min(x for x, y in sec_uv[n].exterior.coords if y > 0)),
                                                              r3(max(x for x, y in sec_uv[n].exterior.coords if y < 0) - min(x for x, y in sec_uv[n].exterior.coords if y < 0))] for n in sec_names},
                               "sectionWidthMeasuredM": r3(sec_uv["3"].bounds[3] - sec_uv["3"].bounds[1])}
    for n in sec_names:
        g = clean(axis.geom_xy(sec_uv[n]))
        sections.append({"id": f"section.{n}", "name": f"Section {n}", "alias": official[n].get("alias"), "official": official[n],
                         "geometry": gj(g), "areaM2": r3(g.area),
                         "evidence": {"status": "source", "sourceId": "ubc-sitemap-annotated", "date": "2024-08", "method": "vector perimeter of the PDF, similarity-fitted to the GIS lawn panels (3 control values)", "uncertainty": "about 1 m; event-area outline, not a planting or construction boundary"}})

    # ---------------- ground cover inside the context
    def layer(items, prefix, type_key, extra=()):
        out = []
        for g, p in items:
            c = clean(g.intersection(ctx))
            if c is None:
                continue
            rec = {"id": f"{prefix}.{p['OBJECTID']}", "type": p[type_key], "geometry": gj(c), "areaM2": r3(c.area),
                   "clippedByContext": bool(not ctx.contains(g)), "sourceObjectId": p["OBJECTID"], "globalId": p.get("GLOBALID"),
                   "evidence": {"status": "source", "sourceId": "ubc-landscape", "date": "2021", "method": "photogrammetric compilation (McElhanney 2020), UBC updates to 2026", "uncertainty": "not stated by the source"}}
            for k in extra:
                if p.get(k) not in (None, "", " "):
                    rec[k.lower()] = p[k]
            out.append((c, rec))
        out.sort(key=lambda t: t[1]["id"])
        return out
    hard = layer(hard_all, "hs", "LSHARD_TYPE", ("NAME", "LS_CLASS"))
    soft = layer(soft_all, "ss", "LSSOFT_TYPE", ("NAME", "LS_CLASS", "MANAGE_ORG"))
    hard_u = unary_union([g for g, r in hard]); soft_u = unary_union([g for g, r in soft])

    # ---------------- buildings
    buildings = []; bld_geoms = []
    for g, p in sorted(bld_all, key=lambda t: t[1]["BLDG_UID"]):
        g = clean(g)
        if g is None:
            continue
        in_ctx = g.intersects(ctx)
        ring_pts = np.array([c for q in polys(g) for c in q.exterior.coords])
        okm = (np.abs(ring_pts[:, 0]) < A - 2) & (np.abs(ring_pts[:, 1]) < A - 2)
        base = float(np.median(H.sample(dtm_h, ring_pts[okm, 0], ring_pts[okm, 1]))) if okm.sum() >= 3 else None
        ubc_h = num(p.get("BLDG_HEIGHT"))
        m = H.raster([(g, 1)], dtype="uint8").astype(bool)
        lid = roof_nd[m]
        lidar = {"p50": r3(np.nanpercentile(lid, 50)), "p90": r3(np.nanpercentile(lid, 90)), "max": r3(np.nanmax(lid))} if lid.size * H.cell * H.cell >= 20 else None
        parts = None
        # LiDAR roof zones only where the survey saw this building: complete, occupied before the survey,
        # and the LiDAR maximum agrees with the recorded height (0.6-1.3 x)
        lidar_ok = (p.get("CONSTR_STATUS") == "Complete" and (p.get("OCCU_DATE") or "0") < ELEV["before"] and lidar is not None
                    and (ubc_h is None or 0.6 * ubc_h <= lidar["max"] <= 1.3 * ubc_h + 2))
        if lidar_ok and (in_ctx or g.distance(ctx) < 150):
            pr = roof_parts(axis.geom_uv(g), nd_uv, (uvu0, uvv0, UVC), ubc_h)
            if pr:
                parts = []
                for z, h in pr:
                    zz = clean(axis.geom_xy(z))
                    if zz is not None:
                        parts.append({"geometry": gj(zz), "heightM": round(h, 2), "areaM2": r3(zz.area),
                                      "evidence": {"status": "calculated", "sourceId": ELEV["id"], "date": ELEV["date"], "method": f"60th percentile of LiDAR height above ground ({ELEV['roofMethod']}) in a roof zone; zones = height levels >= 3.5 m apart, >= 120 m2, in a {H.cell:g} m mall-aligned lattice", "resolutionM": H.cell, "uncertainty": f"about 0.5 m vertical; zone edges about {max(0.5, H.cell):g} m; roof plant and parapets averaged"}})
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
                                   else {"status": "calculated", "sourceId": ELEV["id"], "date": ELEV["date"], "method": "90th percentile of LiDAR height above ground in the footprint", "resolutionM": H.cell})}]
        rec = {"id": f"bld.{p['BLDG_UID']}", "name": p["NAME"], "shortName": p.get("SHORTNAME") or p.get("LABEL_NAME"), "code": p.get("BLDG_CODE"),
               "geometry": gj(g), "footprintAreaM2": r3(g.area), "baseZ": r3(base),
               "heightM": {"value": r3(h_use), "unit": "m", "evidence": {"status": h_ev, "sourceId": ELEV["id"] if h_ev == "calculated" else "ubc-buildings" if h_ev == "source" else None,
                                                                             "method": f"tallest roof zone ({ELEV['short']})" if h_ev == "calculated" and parts and len(parts) >= 1 else "BLDG_HEIGHT" if h_ev == "source" else None}},
               "ubcHeightM": r3(ubc_h), "lidarHeightM": lidar, "lidarSurvey": ELEV["id"], "maxFloors": p.get("MAX_FLOORS"), "constructionStatus": p.get("CONSTR_STATUS"), "occupancyDate": p.get("OCCU_DATE"),
               "inContext": bool(in_ctx), "distanceToContextM": r3(g.distance(ctx)), "parts": parts or [],
               "evidence": {"status": "source", "sourceId": "ubc-buildings", "method": "footprint from the UBC geodatabase", "uncertainty": "GEOM_SOURCE not stated"}}
        if in_ctx:
            vis = []
            for q in rec["parts"]:
                c = clean(shape(q["geometry"]).intersection(ctx), 6.0)
                if c is not None:
                    vis.append({"geometry": gj(c), "heightM": q["heightM"], "cutByContext": bool(c.area < q["areaM2"] - 0.5)})
            rec["displayParts"] = vis
            if sum(shape(v["geometry"]).area for v in vis) < 60:
                rec["inContext"] = False; in_ctx = False; rec.pop("displayParts")
        if p.get("CONSTR_STATUS") != "Complete":
            rec["note"] = "Not complete in the source; height is the recorded design height, included in shade analysis as recorded."
        buildings.append(rec); bld_geoms.append(g)
    bld_ctx_u = unary_union([g for g, b in zip(bld_geoms, buildings) if b["inContext"]]).intersection(ctx)

    # ---------------- water and fixed elements
    fixed = []; water_geoms = []
    for g, p in water_all:
        c = clean(g.intersection(ctx))
        if c is None:
            continue
        water_geoms.append(c)
        fixed.append({"id": f"fx.water.{p['ASSET_UID']}", "kind": "waterFeature", "name": p["NAME"], "subType": p.get("SUB_TYPE"), "geometry": gj(c), "areaM2": r3(c.area), "retain": True,
                      "evidence": {"status": "source", "sourceId": "ubc-waterfeatures", "method": "polygon from the UBC geodatabase"}})
    # hard surfaces that are islands inside the central lawns (the cairn octagon)
    for g, r in hard:
        for lg, lp in central:
            for h in lg.interiors:
                if Polygon(h).buffer(0.3).contains(g):
                    fixed.append({"id": f"fx.island.{r['sourceObjectId']}", "kind": "pavedIsland", "name": "Paved octagon in the central lawn (cairn base; name not in the GIS record)", "geometry": r["geometry"], "areaM2": r["areaM2"], "retain": True,
                                  "evidence": {"status": "source", "sourceId": "ubc-landscape", "method": "hard-landscape polygon enclosed by lawn " + str(lp["OBJECTID"])}})
    for i, (g, p) in enumerate(sorted(boll_all, key=lambda t: (round(t[0].x, 2), round(t[0].y, 2)))):
        if ctx.contains(g):
            fixed.append({"id": f"fx.bollard.{i:03d}", "kind": "bollard", "name": (p.get("LOCATION") or "").strip() or None, "bollardType": p.get("BOL_TYPE"), "geometry": gj(g), "retain": True,
                          "evidence": {"status": "source", "sourceId": "ubc-bollards", "date": "2018-2020", "method": "GPS point", "uncertainty": "not stated"}})
    pt_unc = round(14.0 / pt_per_m, 1)
    hyd_named = []
    for (x, y, w) in sorted(icons["hydrant"]):
        lab = min(labels.items(), key=lambda kv: math.hypot(kv[1][0] - x, kv[1][1] - y))[0] if labels else None
        hyd_named.append((x, y, lab))
    for k, (x, y, lab) in enumerate(hyd_named):
        u, v = f_pdf(x, y); X, Y = axis.xy(u, v)
        fixed.append({"id": f"fx.hydrant.{lab or k}", "kind": "fireHydrant", "name": f"Fire hydrant {lab}" if lab else "Fire hydrant", "geometry": {"type": "Point", "coordinates": [r3(X), r3(Y)]}, "retain": True, "positionUncertaintyM": pt_unc,
                      "evidence": {"status": "source", "sourceId": "ubc-sitemap-annotated", "date": "2024-08", "method": "centre of the map symbol, georeferenced with the section perimeters", "uncertainty": f"symbol is {pt_unc * 2:.0f} m wide on the map: position +/- {pt_unc} m; clearance rules not in this model"}})
    for k, (x, y, w) in enumerate(sorted(icons["outlet"])):
        u, v = f_pdf(x, y); X, Y = axis.xy(u, v)
        fixed.append({"id": f"fx.outlet.{k + 1:02d}", "kind": "electricalOutlet", "name": "Electrical outlet (event power)", "geometry": {"type": "Point", "coordinates": [r3(X), r3(Y)]}, "retain": True, "positionUncertaintyM": pt_unc,
                      "evidence": {"status": "source", "sourceId": "ubc-sitemap-annotated", "date": "2024-08", "method": "centre of the map symbol, georeferenced with the section perimeters", "uncertainty": f"position +/- {pt_unc} m"}})

    # ---------------- lawn parcels and candidate plantable
    central_sorted = sorted(central, key=lambda t: axis.geom_uv(t[0]).centroid.x)
    obstacles = unary_union([hard_u, bld_ctx_u] + water_geoms)
    lawn_parcels, cands, fw_info = plantable_framework(DV["frameworkRule"], central_sorted, axis, sec_uv, sec_names, obstacles)
    cand_u = unary_union([g for g, r in cands])
    report["candidate"] = {"pieces": len(cands), "totalAreaM2": r3(cand_u.area), "overlapWithHardscapeM2": r3(cand_u.intersection(hard_u).area),
                           "centralLawnGrossM2": r3(sum(l["areaM2"] for l in lawn_parcels)),
                           "lawnOutsideSectionLimitsM2": r3(sum(l["netAreaM2"] for l in lawn_parcels) - cand_u.area),
                           "bySection": {n: r3(sum(r["areaM2"] for g, r in cands if r["sectionId"] == f"section.{n}")) for n in sec_names}}
    if DV["frameworkRule"] != 1:
        report["candidate"]["frameworkRule"] = DV["frameworkRule"]; report["candidate"]["seams"] = fw_info["seams"]
        report["candidate"]["overlapBetweenPiecesM2"] = r3(sum(g.area for g, r in cands) - cand_u.area)

    # ---------------- trees
    trees = []
    for g, p in sorted(trees_all, key=lambda t: str(t[1]["TREEID"])):
        if abs(g.x) > A - 4 or abs(g.y) > A - 4:
            continue
        in_ctx = ctx.contains(g)
        status = (p.get("TREE_STATUS") or "").strip()
        removed = status.lower().startswith(("removed", "missing"))
        dead = (p.get("LIVE_TREE") == "Dead") or status.lower().startswith("dead")
        h = num(p.get("THEIGHT")); cw1 = num(p.get("CROWNWIDTH1")); cw2 = num(p.get("CROWNWIDTH2")); cb = num(p.get("HEIGHT_LIVEBASE")); dbh = num(p.get("DBH"))
        if h is not None and not (0.5 <= h <= 70):
            h = None
        ci = int((g.x + A) / H.cell); ri = int((A - g.y) / H.cell); w = int(round(1.5 / H.cell))
        win = veg_nd[max(0, ri - w):ri + w + 1, max(0, ci - w):ci + w + 1]
        lid = float(np.nanmax(win)) if np.isfinite(win).any() else None
        hev = {"status": "measured", "sourceId": "ubc-trees", "date": (p.get("DATE_MEASURE") or "")[:8] or None, "method": "THEIGHT, field measurement by UFOR students; some heights derived from 2018 LiDAR (source README)", "uncertainty": "varied (source README)"}
        if h is None:
            if lid is not None and lid >= 2.0:
                h = round(lid, 1); hev = {"status": "estimated", "sourceId": ELEV["id"], "date": ELEV["date"], "method": ELEV["treeMethod"], "resolutionM": H.cell, "uncertainty": f"may read a neighbouring crown; tree may have grown or been planted since {ELEV['date'][:4]}"}
            else:
                hev = {"status": "unknown"}
        cr = None; crev = {"status": "unknown"}
        ws = [w for w in (cw1, cw2) if w is not None and 0.3 <= w <= 45]
        if ws:
            cr = round(sum(ws) / len(ws) / 2, 2); crev = {"status": "measured", "sourceId": "ubc-trees", "method": "mean of CROWNWIDTH1 and CROWNWIDTH2, halved"}
        elif h is not None:
            cr = round(min(6.0, max(1.2, 0.25 * h)), 2); crev = {"status": "estimated", "method": "display proxy: 0.25 x height, limited to 1.2-6 m; not measured", "uncertainty": "not a basis for precise shade"}
        # field record against LiDAR. A record that no vegetation return inside the whole recorded crown reaches is
        # replaced by that highest return (an upper bound for this tree at the survey date). The other way round is
        # ambiguous (growth, or a taller neighbour overhanging a small tree), so the record stays and is only flagged.
        check = {"survey": ELEV["id"], "topNearTrunkM": r3(lid), "topInCrownM": None, "result": "noRecord"}
        if hev["status"] == "measured":
            lc = crown_top(veg_nd, H, g.x, g.y, cr if ws else 3.0); check["topInCrownM"] = r3(lc); tol = max(2.0, 0.1 * h)
            if lc is None or lc < 2.0:
                check["result"] = "noVegetationReturn"
            elif h - lc > tol:
                check["result"] = "recordAboveLidar"
                hev = {"status": "calculated", "sourceId": ELEV["id"], "date": ELEV["date"], "method": "highest vegetation return inside the recorded crown radius, minus bare earth; used because nothing inside the crown reaches the field record",
                       "resolutionM": H.cell, "uncertainty": "upper bound at the survey date: a taller neighbour inside the radius would raise it, nothing can lower it",
                       "replaces": {"value": r3(h), "unit": "m", "sourceId": "ubc-trees", "field": "THEIGHT", "date": (p.get("DATE_MEASURE") or "")[:8] or None}}
                h = round(lc, 1)
            elif lid is not None and lid - h > tol:
                check["result"] = "lidarAboveRecord"
            else:
                check["result"] = "agrees"
        if cb is not None and (h is None or cb >= h or cb < 0):
            cb = None
        cbev = {"status": "measured", "sourceId": "ubc-trees", "method": "HEIGHT_LIVEBASE"} if cb is not None else ({"status": "estimated", "method": "display proxy: 0.35 x height"} if h is not None else {"status": "unknown"})
        if cb is None and h is not None:
            cb = round(0.35 * h, 2)
        habit, hsrc = leaf_habit(p.get("TAXA"), p.get("TREE_TYPE"))
        genus = genus_of(p.get("TAXA"))
        form = "conifer" if genus in CONIFER_GENERA else ("unknown" if not genus else "broadleaf")
        trees.append((g, {"id": f"tree.{p['TREEID']}", "geometry": gj(g), "groundZ": r3(H.sample(dtm_h, g.x, g.y)),
                          "taxon": (p.get("TAXA") or None), "commonName": (p.get("COMMON_NAME") or None), "genus": genus or None,
                          "heightM": {"value": r3(h), "unit": "m", "evidence": hev},
                          "crownRadiusM": {"value": r3(cr), "unit": "m", "evidence": crev},
                          "crownBaseM": {"value": r3(cb), "unit": "m", "evidence": cbev},
                          "dbhCm": r3(dbh), "lidarHeightM": r3(lid), "lidarSurvey": ELEV["id"], "heightCheck": check,
                          "leafHabit": {"value": habit, "evidence": {"status": "estimated" if habit else "unknown", "method": f"lookup by {hsrc}" if hsrc else None}},
                          "form": form, "present": bool(not removed), "alive": (False if dead else True if p.get("LIVE_TREE") == "Live" else None),
                          "sourceStatus": status or None, "retain": bool(not removed), "inContext": bool(in_ctx),
                          "rootZone": {"value": None, "evidence": {"status": "unknown", "method": None, "uncertainty": "no root survey; no protection radius is assumed"}},
                          "evidence": {"status": "measured", "sourceId": "ubc-trees", "date": str(p.get("TREE_ID_YR") or "") or None, "method": "GPS position by UBC Forestry students", "uncertainty": "GPS, metre-level; not stated per tree"}}))

    # ---------------- terrain grid (shipped)
    cb_ = ctx.bounds
    tx0, ty0 = math.floor(cb_[0] - TERRAIN_MARGIN), math.floor(cb_[1] - TERRAIN_MARGIN)
    tx1, ty1 = math.ceil(cb_[2] + TERRAIN_MARGIN), math.ceil(cb_[3] + TERRAIN_MARGIN)
    tc = H.cell
    c0, c1 = int(round((tx0 + A) / tc)), int(round((tx1 + A) / tc)); r0, r1 = int(round((A - ty1) / tc)), int(round((A - ty0) / tc))
    tsub = dtm_h[r0:r1, c0:c1]                     # row 0 = north
    tflip = tsub[::-1, :]                          # row 0 = south for the shipped file
    zoff = math.floor(float(tsub.min()))
    assert float(tsub.max()) - zoff < 32.0, "terrain range does not fit int16 millimetres"
    ti = np.round((tflip - zoff) * 1000).astype("<i2")
    ti.tofile(os.path.join(OUT, "terrain.bin"))
    ctx_mask = Grid(tx0, ty0, tx1, ty1, tc).raster([(ctx, 1)], dtype="uint8").astype(bool)
    zin = tsub[ctx_mask]
    # contours from a smoothed copy (legibility only)
    from contourpy import contour_generator
    sm = ndimage.gaussian_filter(dtm_h, CONTOUR_SMOOTH_SIGMA_M / tc)[r0:r1, c0:c1][::-1, :]
    xs = tx0 + (0.5 + np.arange(sm.shape[1])) * tc; ys = ty0 + (0.5 + np.arange(sm.shape[0])) * tc
    cg = contour_generator(x=xs, y=ys, z=sm)
    lv0 = math.ceil(float(zin.min()) / CONTOUR_INTERVAL) * CONTOUR_INTERVAL
    contours = []
    bld_cut = unary_union([g for g, b in zip(bld_geoms, buildings) if b["inContext"]]).buffer(0.2)
    for z in np.arange(lv0, float(zin.max()) + 1e-6, CONTOUR_INTERVAL):
        for ln in cg.lines(float(z)):
            if len(ln) < 2:
                continue
            L = LineString(ln).intersection(ctx).difference(bld_cut)
            for part in (L.geoms if hasattr(L, "geoms") else [L]):
                if part.geom_type == "LineString" and part.length >= 4:
                    part = part.simplify(0.15)
                    contours.append({"z": round(float(z), 2), "index": bool(abs(z - round(z)) < 1e-6), "coordinates": [[round(x, 2), round(y, 2)] for x, y in part.coords]})
    terrain = {"grid": {"file": "terrain.bin", "dtype": "int16-le", "unit": "mm above zOffsetM", "zScale": 0.001, "zOffsetM": zoff, "x0": tx0, "y0": ty0, "cellM": tc, "nx": int(tsub.shape[1]), "ny": int(tsub.shape[0]),
                        "registration": "cell centres at x0 + (i + 0.5) * cellM, y0 + (j + 0.5) * cellM; row j = 0 is the southern row", "interpolation": "bilinear between cell centres"},
               "verticalDatum": frame.VERTICAL_DATUM, "verticalExaggeration": 1.0,
               "statsInContext": {"minM": r3(zin.min()), "maxM": r3(zin.max()), "meanM": r3(zin.mean())},
               "survey": {"sourceId": ELEV["id"], "date": ELEV["date"], "label": ELEV["label"], "short": ELEV["short"]},
               "evidence": {"status": "source", "sourceId": ELEV["id"], "date": ELEV["date"], "method": ELEV["terrainMethod"],
                            "resolutionM": tc, "uncertainty": ELEV["terrainUncertainty"]},
               "contours": {"intervalM": CONTOUR_INTERVAL, "indexEveryM": 1.0, "smoothingSigmaM": CONTOUR_SMOOTH_SIGMA_M,
                            "note": "drawn from a Gaussian-smoothed copy of the grid for legibility, clipped at buildings; queries use the unsmoothed grid", "lines": contours}}

    # ---------------- elevation checks: this survey against HRDEM 2016, and where the ground is really measured
    def dstat(v):
        v = v[np.isfinite(v)]
        return None if v.size == 0 else {"cells": int(v.size), "medianM": r3(np.median(v)), "meanM": r3(v.mean()), "p05M": r3(np.percentile(v, 5)), "p95M": r3(np.percentile(v, 95))}
    if L22 is not None:
        d1 = dtm - dtm16                                           # 1 m, new minus 2016
        cov22 = block((~outside22).astype(np.float32), np.min) > 0
        m_h = G.raster([(g, 1) for g, r in hard], dtype="uint8").astype(bool) & cov22
        m_c = G.raster([(g, 1) for g, r in cands], dtype="uint8").astype(bool) & cov22
        hm = H.raster([(g, 1) for g, r in cands], dtype="uint8").astype(bool); sm_ = H.raster([(g, 1) for g, r in soft], dtype="uint8").astype(bool)
        hh = H.raster([(g, 1) for g, r in hard], dtype="uint8").astype(bool); cx = H.raster([(ctx, 1)], dtype="uint8").astype(bool)
        gd = ndimage.distance_transform_edt(ground_n == 0) * H.cell
        report["elevationCheck"] = {
            "comparison": "LiDAR 2022 (after the datum shift) minus HRDEM 2016, both as 1 m means, inside the context",
            "hardscape": dstat(d1[m_h]), "candidateLawns": dstat(d1[m_c]),
            "datumShiftM": m22["datumShiftM"], "datumShiftMethod": m22["datumShiftMethod"],
            "note": "a median near zero on paving says the datum shift is right to about a centimetre; lawns may really have changed",
            "groundReturns": {"note": "share of 0.5 m cells that hold at least one ground-class return (the rest is interpolated)",
                              "candidateLawnsPct": round(100 * float((ground_n[hm] > 0).mean()), 1), "softscapePct": round(100 * float((ground_n[sm_] > 0).mean()), 1),
                              "hardscapePct": round(100 * float((ground_n[hh] > 0).mean()), 1), "contextPct": round(100 * float((ground_n[cx] > 0).mean()), 1),
                              "softscapeGapDistanceP95M": r3(np.percentile(gd[sm_ & (ground_n == 0)], 95)) if (sm_ & (ground_n == 0)).any() else 0.0},
            "outsideTilesFilledFromHrdem2016": {"cells1m": int((~cov22).sum()), "where": "local x >= 440 m (E >= 482000), 440 m east of the site origin"},
            "lidar2022": {k: m22[k] for k in ("acquisitionUtc", "pointsInSquare", "densityPerM2", "classCounts", "groundCellsWithReturns", "tiles")}}
        terrain["evidence"]["check"] = {"against": "hrdem-2016", "medianDifferenceOnPavingM": report["elevationCheck"]["hardscape"]["medianM"],
                                        "medianDifferenceOnCandidateLawnsM": report["elevationCheck"]["candidateLawns"]["medianM"],
                                        "groundReturnCoverageOfCandidateLawnsPct": report["elevationCheck"]["groundReturns"]["candidateLawnsPct"]}
    # tree heights: field record against this survey (in-context trees that have both)
    both = [(t["heightM"]["evidence"].get("replaces", {}).get("value", t["heightM"]["value"]), t["lidarHeightM"]) for g, t in trees
            if t["inContext"] and t["present"] and t["heightCheck"]["result"] != "noRecord" and t["lidarHeightM"] is not None]
    if both:
        dd = np.array([b - a for a, b in both])
        report["treeHeightCheck"] = {"comparison": f"{ELEV['short']} top near the trunk minus the recorded THEIGHT", "trees": len(both), "medianM": r3(np.median(dd)), "p10M": r3(np.percentile(dd, 10)), "p90M": r3(np.percentile(dd, 90)),
                                     "within2mPct": round(100 * float((np.abs(dd) <= 2).mean()), 1)}

    # ---------------- sun exposure
    sun_meta = sunlib.build(axis=axis, grid=G, dtm=dtm, buildings=[(g, b) for g, b in zip(bld_geoms, buildings)], trees=trees, ctx_uv=CONTEXT_UV,
                            out_path=os.path.join(OUT, "sun.bin"), leaf_on=LEAF_ON, rasterize_fn=G.raster)
    report["sun"] = sun_meta.pop("_report")
    sun_meta["evidence"]["inputIds"] = ["ubc-buildings", ELEV["id"], "ubc-trees"]

    # ---------------- coverage statistics
    cover = unary_union([hard_u, soft_u, bld_ctx_u])
    report["context"] = {"uv": list(CONTEXT_UV), "areaM2": r3(ctx.area), "bboxLocal": [r3(v) for v in ctx.bounds],
                         "hardscapeM2": r3(hard_u.area), "softscapeM2": r3(soft_u.area), "buildingsM2": r3(bld_ctx_u.area),
                         "hardSoftOverlapM2": r3(hard_u.intersection(soft_u).area), "unclassifiedM2": r3(ctx.difference(cover).area),
                         "trees": {"inContext": sum(1 for g, t in trees if t["inContext"]), "present": sum(1 for g, t in trees if t["inContext"] and t["present"]),
                                   "heightMeasured": sum(1 for g, t in trees if t["inContext"] and t["heightM"]["evidence"]["status"] == "measured"),
                                   "heightCalculated": sum(1 for g, t in trees if t["inContext"] and t["heightM"]["evidence"]["status"] == "calculated"),
                                   "heightCheck": {k: sum(1 for g, t in trees if t["inContext"] and t["heightCheck"]["result"] == k) for k in ("agrees", "recordAboveLidar", "lidarAboveRecord", "noVegetationReturn", "noRecord")},
                                   "heightCheckAllShadeTrees": {k: sum(1 for g, t in trees if t["heightCheck"]["result"] == k) for k in ("agrees", "recordAboveLidar", "lidarAboveRecord", "noVegetationReturn", "noRecord")},
                                   "heightEstimated": sum(1 for g, t in trees if t["inContext"] and t["heightM"]["evidence"]["status"] == "estimated"),
                                   "heightUnknown": sum(1 for g, t in trees if t["inContext"] and t["heightM"]["evidence"]["status"] == "unknown"),
                                   "crownMeasured": sum(1 for g, t in trees if t["inContext"] and t["crownRadiusM"]["evidence"]["status"] == "measured"),
                                   "taxonKnown": sum(1 for g, t in trees if t["inContext"] and t["taxon"])},
                         "buildings": {"inContext": sum(1 for b in buildings if b["inContext"]), "inAnalysis": len(buildings), "withRoofZones": sum(1 for b in buildings if len(b["parts"]) > 1)},
                         "softscapeByType": {}, "hardscapeByType": {}}
    for g, r in soft:
        report["context"]["softscapeByType"][r["type"]] = r3(report["context"]["softscapeByType"].get(r["type"], 0) + g.area)
    for g, r in hard:
        report["context"]["hardscapeByType"][r["type"]] = r3(report["context"]["hardscapeByType"].get(r["type"], 0) + g.area)
    report["terrain"] = terrain["statsInContext"] | {"contours": len(contours)}
    report["sections"] = {s["id"]: s["areaM2"] for s in sections}
    report["lawnParcels"] = lawn_parcels

    sources = [
        {"id": "ubc-landscape", "title": "UBC Vancouver landscape, soft and hard (ubcv_landscape_soft / _hard)", "publisher": "UBC Campus + Community Planning, UBCGeodata", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/landscape", "version": ubc_commit["commit"], "versionDate": ubc_commit["commitDate"], "accessed": ACCESSED, "license": "ODC Public Domain Dedication and License 1.0", "crs": "EPSG:4326 (as published)", "epoch": "compiled 2020, updated 2021, edits to 2026", "redistribution": "derived geometry committed"},
        {"id": "ubc-trees", "title": "UBC Vancouver campus trees (ubcv_campus_trees)", "publisher": "UBC Campus + Community Planning, UBCGeodata", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/blob/master/ubcv/landscape/README.md", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326", "epoch": "positions 2019-2025; measurements mostly 2019-2020", "notes": "three completeness states (source README); heights of some trees from 2018 LiDAR with varied accuracy"},
        {"id": "ubc-buildings", "title": "UBC Vancouver buildings (ubcv_buildings)", "publisher": "UBC Campus + Community Planning, UBCGeodata", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/locations", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326", "notes": "BLDG_HEIGHT = grade to highest point of roof"},
        {"id": "ubc-waterfeatures", "title": "UBC Vancouver water features (ubcv_municipal_waterfeatures)", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/landscape", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326"},
        {"id": "ubc-bollards", "title": "UBC Vancouver bollards (ubcv_bollards)", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/transportation", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326"},
        {"id": "ubc-roads", "title": "UBC Vancouver roads, simplified centre lines (ubcv_roads_simple)", "url": "https://github.com/UBCGeodata/ubc-geospatial-opendata/tree/master/ubcv/transportation", "version": ubc_commit["commit"], "accessed": ACCESSED, "license": "ODC PDDL 1.0", "crs": "EPSG:4326", "notes": "used only to place the mall axis origin"},
        {"id": "ubc-sitemap-annotated", "title": "Main Mall Annotated Site Map, Sections 3-5 (page 2)", "publisher": "UBC Campus + Community Planning, Film and Events", "url": "https://planning.ubc.ca/sites/default/files/2024-08/File_AnnotatedSiteMap_MAIN.pdf#page=2", "version": "2024-08", "accessed": ACCESSED, "license": "(c) UBC; read as reference, the PDF is not redistributed", "notes": "section perimeters, hydrant and outlet symbols digitised from the vector content; event-area map, not a planting plan"},
        {"id": "hrdem-2016", "title": "HRDEM mosaic by LiDAR project: BC-Lower_Mainland_2016, 1 m DTM and DSM", "publisher": "Natural Resources Canada, CanElevation", "url": "https://datacube.services.geo.ca/stac/api/collections/hrdem-lidar/items/BC-Lower_Mainland_2016-1m", "accessed": ACCESSED, "license": "Open Government Licence - Canada 2.0", "crs": "EPSG:3979, heights CGVD2013", "epoch": "LiDAR acquisition tagged 2016-09-12", "resolutionM": 1.0, "notes": ("DTM = bare earth; DSM = first return. In this build: the independent check of the 2022 terrain, and the fill for the strip east of the 2022 tiles" if L22 is not None else "DTM = bare earth; DSM = first return; nDSM = DSM - DTM used for roof zones and missing tree heights")},
        {"id": "cov-lidar-2022", "title": "City of Vancouver LiDAR 2022 (tiles 481000_5457000, 481000_5456000)", "publisher": "City of Vancouver", "url": "https://opendata.vancouver.ca/explore/dataset/lidar-2022/", "accessed": ACCESSED, "license": "Open Government Licence - Vancouver", "crs": "NAD83(CSRS) UTM 10N, CGVD28GVRD", "status": ("USED for terrain, roof heights and missing tree heights: the two zips were downloaded by a person (the host answers scripted requests with HTTP 403) and rasterised by tools/main_mall/lidar2022.py" if L22 is not None else "NOT USED in this build: the download host answered automated requests with HTTP 403 and the rasters from tools/main_mall/lidar2022.py are absent"), "epoch": (m22["acquisitionUtc"][0] + " to " + m22["acquisitionUtc"][1] + " (GPS time of the points used)") if L22 is not None else "2022-09-07/09", "resolutionM": 0.5 if L22 is not None else None, "notes": "classified point cloud, LAS 1.4; 49 pts/m2 and vertical accuracy 0.081 m (95 %) per the portal" + (f"; {m22['densityPerM2']} pts/m2 counted in the analysis square; heights shifted {m22['datumShiftM']:+.3f} m to CGVD2013" if L22 is not None else "")},
    ]

    clim_path = os.path.join(BASE_OUT, "climate.json")
    if os.path.exists(clim_path):
        sources.append(json.load(open(clim_path))["source"])
    env = {
        "elevation": {"unit": "m", "datum": frame.VERTICAL_DATUM, "derivedFrom": "terrain.grid", "evidence": terrain["evidence"], "coverage": "whole terrain grid", "note": "same grid as the terrain mesh; there is no second elevation dataset"},
        "slope": {"unit": "%", "alsoReported": "degrees; aspect in degrees clockwise from grid north (downslope direction)", "method": f"Horn 3 x 3 finite differences with a {SLOPE_STEP_M:g} m step on the bilinear terrain surface, computed at query time", "stepM": SLOPE_STEP_M, "aspectNullBelowPercent": 0.5,
                  "evidence": {"status": "calculated", "inputIds": [ELEV["id"]], "resolutionM": 2 * SLOPE_STEP_M, "uncertainty": f"read over a {3 * SLOPE_STEP_M:g} m window of the {tc:g} m terrain: micro-relief and noise of a few cm show as slope changes of about 1-2 %; under buildings the ground is interpolated and slope is not reported"}},
        "sunExposure": sun_meta,
        "soilMoisture": {"unit": "class (dry / moist / wet) or volumetric %", "value": None, "observations": [], "evidence": {"status": "unknown", "method": None, "uncertainty": "no observation, irrigation or drainage record for these lawns has been collected"},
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

    model = {
        "schema": "generative-planting/site-model", "schemaVersion": "0.2.0",
        "site": {"id": "ubc-main-mall-s3-5", "name": "UBC Main Mall, Sections 3-5", "extentDescription": "Agricultural Road to University Boulevard / Martha Piper Plaza North", "phase": "01 environmental site model", "built": report["built"]},
        "georef": {"frameId": frame.FRAME_ID, "projectedCrs": f"EPSG:{frame.EPSG_PROJECTED}", "originEN": [frame.E0, frame.N0], "originLonLat": [round(frame.ORIGIN_LON, 8), round(frame.ORIGIN_LAT, 8)],
                   "axes": "x = grid east, y = grid north, z = up; metres", "verticalDatum": frame.VERTICAL_DATUM,
                   "meridianConvergenceDeg": round(frame.CONVERGENCE_DEG, 5), "trueNorthGridAzimuthDeg": round(-frame.CONVERGENCE_DEG, 5), "pointScaleFactor": round(frame.SCALE_FACTOR, 7),
                   "sourceCrs": {"ubc": "EPSG:4326 as published (no datum shift applied to NAD83)", "hrdem": "EPSG:3979 + CGVD2013", "covLidar2022": "EPSG:26910 + CGVD28GVRD, shifted to CGVD2013"},
                   "registration": report["registration"],
                   "mallAxis": {"origin": [r3(axis.ox), r3(axis.oy)], "dir": [round(axis.dx, 8), round(axis.dy, 8)], "bearingGridDeg": round(axis.bearing, 3),
                                "definition": "u along Main Mall from the Agricultural Road centre line towards University Boulevard, v to the left of u (towards the Chemistry Building); u = 0 at the Agricultural Road crossing"},
                   "contextExtent": {"uv": list(CONTEXT_UV), "geometry": gj(clean(ctx)), "areaM2": r3(ctx.area)},
                   "analysisExtent": {"description": "buildings and trees inside this square are used for shade", "bboxLocal": [-A, -A, A, A]}},
        "sources": sources,
        "climate": json.load(open(clim_path)) if os.path.exists(clim_path) else {"status": "unknown", "note": "run tools/main_mall/fetch_climate.py"},
        "sections": sections,
        "layers": {"buildings": [b for b in buildings if b["inContext"]], "hardscape": [r for g, r in hard], "softscape": [r for g, r in soft], "existingTrees": [t for g, t in trees if t["inContext"]],
                   "fixedElements": fixed, "lawnParcels": lawn_parcels, "candidatePlantable": [r for g, r in cands]},
        "terrain": terrain,
        "environment": env,
        "overrides": [],
        "futureLayers": {"designExtent": {"status": "interactive in Phase 01", "unit": "candidatePlantable ids"}, "plantingBeds": None, "environmentalCells": None, "bedEnvironmentOverlay": None, "plantingMix": None, "plantInstances": None,
                         "note": "null = not produced in Phase 01; no placeholder data"},
    }
    # obstacles outside the drawn context that still take part in the shade analysis: listed, geometry stays in the sources
    model["environment"]["sunExposure"]["obstaclesOutsideContext"] = {
        "note": "used by the shade analysis, not drawn; rebuild from the sources with tools/main_mall/build_site.py",
        "buildings": [{"id": b["id"], "name": b["name"], "heightM": b["heightM"]["value"], "heightStatus": b["heightM"]["evidence"]["status"], "baseZ": b["baseZ"],
                       "distanceToContextM": b["distanceToContextM"], "constructionStatus": b["constructionStatus"]} for b in buildings if not b["inContext"] and b["parts"]],
        "treeCount": sum(1 for g, t in trees if not t["inContext"] and t["present"] and t["heightM"]["value"] is not None)}
    if DATA_VERSION != "1.0":
        # binaries that are byte-identical to the superseded version are not stored twice: the model points at them
        share = DV.get("shareBinariesWith"); shared = []
        for holder, key in ((model["terrain"]["grid"], "file"), (model["environment"]["sunExposure"]["storage"], "file")):
            mine = os.path.join(OUT, holder[key]); theirs = os.path.join(share, holder[key]) if share else None
            if theirs and os.path.exists(theirs) and hashlib.sha256(open(mine, "rb").read()).digest() == hashlib.sha256(open(theirs, "rb").read()).digest():
                os.remove(mine); holder[key] = os.path.relpath(theirs, OUT).replace(os.sep, "/"); shared.append(holder[key])
        prev = json.load(open(os.path.join(DATA_VERSIONS[DV["supersedes"]]["out"], "site.json")))
        model["site"]["dataVersion"] = DV["semver"]
        model["site"]["plantableFramework"] = {
            "rule": DV["frameworkRule"],
            "statement": "the plantable framework is every central lawn panel of Sections 3-5, whole, minus hard landscape, buildings and water features; real paving edges are the limits",
            "seams": fw_info["seams"],
            "notIncluded": "the lawn strips under the tree rows on both sides of the promenade lie outside the official 13 m wide section outlines and are not part of the framework"}
        model["site"]["supersedes"] = [{
            "dataVersion": DATA_VERSIONS[DV["supersedes"]]["semver"], "geometryVersion": prev["site"]["geometryVersion"], "file": os.path.relpath(os.path.join(DATA_VERSIONS[DV["supersedes"]]["out"], "site.json"), OUT).replace(os.sep, "/"),
            "changedLayers": ["candidatePlantable"], "unchanged": "sections, buildings, hardscape, softscape, trees, fixed elements, lawn parcels, terrain, sun analysis, climate, frame, cell lattice",
            "change": "43.8 m2 of existing lawn that version 1.0 dropped at the section seams is part of the framework: cp.mm.05 and cp.mm.06 reach the diagonal path, cp.mm.03a and cp.mm.03b meet at the cairn. Ids, lawn ids and section ids are the same; every 1.0 piece lies inside the 1.1 piece of the same id.",
            "designCompatibility": "a design drawn on the superseded version stays valid: bed geometry, condition records and class rules are in the same frame and inside the same framework ids; cells and overlays are recomputed"}]
        report["dataVersion"] = DV["semver"]; report["sharedBinaries"] = shared
    geom_hash = hashlib.sha256(json.dumps([model["sections"], model["layers"], model["georef"]["mallAxis"]], sort_keys=True).encode()).hexdigest()[:16]
    terr_hash = hashlib.sha256(open(os.path.join(OUT, model["terrain"]["grid"]["file"]), "rb").read()).hexdigest()[:16]
    model["site"]["geometryVersion"] = geom_hash; model["site"]["terrainVersion"] = terr_hash
    model["environment"]["sunExposure"]["analysisVersion"] = hashlib.sha256(open(os.path.join(OUT, model["environment"]["sunExposure"]["storage"]["file"]), "rb").read()).hexdigest()[:16]
    model["environment"]["sunExposure"]["geometryVersion"] = geom_hash
    with open(os.path.join(OUT, "site.json"), "w") as f:
        json.dump(model, f, separators=(",", ":"), ensure_ascii=False)
    report["versions"] = {"geometry": geom_hash, "terrain": terr_hash, "sun": model["environment"]["sunExposure"]["analysisVersion"]}
    report["files"] = {n: os.path.getsize(os.path.join(OUT, n)) for n in ("site.json", "terrain.bin", "sun.bin") if os.path.exists(os.path.join(OUT, n))}
    report["counts"] = {k: len(v) for k, v in model["layers"].items()}
    with open(os.path.join(OUT, "build_report.json"), "w") as f:
        json.dump(report, f, indent=1)
    print(json.dumps({k: report[k] for k in ("axis", "elevationSource", "registration", "elevationCheck", "treeHeightCheck", "sectionGeoref", "candidate", "context", "terrain", "sections", "versions", "files", "counts") if k in report}, indent=1))


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser(description="Build one data version of the site model. 1.0 rebuilds the Phase 01 record in place (identical except for the build time); 1.1 writes data/main-mall/v1.1/.")
    ap.add_argument("--data-version", choices=sorted(DATA_VERSIONS), default="1.1")
    ap.add_argument("--out", help="write here instead of the folder of the data version (used to check that a rebuild reproduces the stored files)")
    a = ap.parse_args()
    DATA_VERSION = a.data_version
    if a.out:
        DATA_VERSIONS[DATA_VERSION] = dict(DATA_VERSIONS[DATA_VERSION], out=os.path.abspath(a.out))
    main()
