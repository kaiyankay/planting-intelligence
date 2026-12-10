"""Value distributions behind the drawing classes, and the check of slope values at building edges.

    .venv/bin/python tools/main_mall/value_distributions.py > docs/main-mall/qa/value_distributions.txt

Reads the published model (data/main-mall) and the LiDAR 2022 rasters of tools/main_mall/lidar2022.py
(private-inputs, for the ground-return counts). It changes nothing; the numbers are quoted in
docs/main-mall/VISUAL_QA.md, sections 4.3 and 4.5. Run from the repository root.
"""
import json, numpy as np, rasterio, math
from rasterio.features import rasterize
from rasterio.transform import Affine
from shapely.geometry import shape, Point, box
from shapely.ops import unary_union
from shapely import affinity
from scipy import ndimage
D = "private-inputs/main-mall/derived/lidar2022/"; A = 450; c = 0.5; n = 1800
dtm = rasterio.open(D + "dtm.tif").read(1).astype(np.float64); gn = rasterio.open(D + "ground_n.tif").read(1)
s = json.load(open("data/main-mall/site.json")); L = s["layers"]; tr = Affine(c, 0, -A, 0, -c, A)
def mask(geoms): return rasterize([(g, 1) for g in geoms], out_shape=(n, n), transform=tr, fill=0, dtype="uint8").astype(bool)
ctx = shape(s["georef"]["contextExtent"]["geometry"]); mctx = mask([ctx])
bld = [shape(b["geometry"]) for b in L["buildings"]]; mb = mask(bld)
cand = mask([shape(f["geometry"]) for f in L["candidatePlantable"]]); hard = mask([shape(f["geometry"]) for f in L["hardscape"]]); soft = mask([shape(f["geometry"]) for f in L["softscape"]])
# Horn with 1 m step on the 0.5 m grid (k = 2 cells); rows grow southwards
k = 2
def sh(dy, dx): return np.roll(np.roll(dtm, -dy, 0), -dx, 1)     # value at (row+dy, col+dx)
a, b_, cc = sh(-k, -k), sh(-k, 0), sh(-k, k); d, f = sh(0, -k), sh(0, k); g, h, i = sh(k, -k), sh(k, 0), sh(k, k)
dzdx = ((cc + 2 * f + i) - (a + 2 * d + g)) / 8.0; dzdy = ((a + 2 * b_ + cc) - (g + 2 * h + i)) / 8.0
slope = np.hypot(dzdx, dzdy) * 100
valid = mctx & ~mb
P = lambda v, q: np.percentile(v, q)
def desc(name, m):
    v = slope[m]; print("%-34s n=%7d  p10 %.1f p25 %.1f p50 %.1f p75 %.1f p90 %.1f p95 %.1f p99 %.1f max %.0f | >5%%: %.1f%% >8%%: %.1f%% >12%%: %.1f%% >25%%: %.1f%%" % (name, v.size, P(v,10), P(v,25), P(v,50), P(v,75), P(v,90), P(v,95), P(v,99), v.max(), 100*(v>5).mean(), 100*(v>8).mean(), 100*(v>12).mean(), 100*(v>25).mean()))
print("== slope distribution (percent)"); desc("context outside buildings", valid); desc("candidate lawns", cand); desc("softscape", soft & valid); desc("hardscape", hard & valid)
# distance to buildings
db = ndimage.distance_transform_edt(~mb) * c
print("== by distance to the nearest building footprint")
for lo, hi in ((0, 1), (1, 2), (2, 3), (3, 5), (5, 10), (10, 1e9)):
    desc("  %g-%s m" % (lo, "%g" % hi if hi < 1e8 else "more"), valid & (db > lo) & (db <= hi))
# window support: the nine sample points and the cells they interpolate from
meas = gn > 0
def shb(a_, dy, dx): return np.roll(np.roll(a_, -dy, 0), -dx, 1)
win_all = np.ones_like(meas); win_bld = np.zeros_like(meas)
for dy in (-k, 0, k):
    for dx in (-k, 0, k):
        win_all &= shb(meas, dy, dx); win_bld |= shb(mb, dy, dx)
print("== within 3 m of a building: does the 3 x 3 m window rest on measured ground?")
near = valid & (db <= 3)
desc("  window fully on ground returns", near & win_all); desc("  window has interpolated cells", near & ~win_all); desc("  window reaches under a building", near & win_bld)
print("   share of near-building cells: fully measured %.1f %%, some interpolated %.1f %%, reaches under building %.1f %%" % (100*(win_all[near]).mean(), 100*(~win_all[near]).mean(), 100*(win_bld[near]).mean()))
hi12 = valid & (slope > 12)
print("== where are the cells above 12 %% (n=%d, %.1f %% of the context outside buildings)" % (hi12.sum(), 100*hi12.sum()/valid.sum()))
print("   within 3 m of a building: %.1f %%; window reaches under a building: %.1f %%; window has any interpolated cell: %.1f %%; window fully measured: %.1f %%" % (100*(db[hi12] <= 3).mean(), 100*win_bld[hi12].mean(), 100*(~win_all[hi12]).mean(), 100*win_all[hi12].mean()))
far = valid & (db > 3)
print("   beyond 3 m of buildings, share above 12 %%: %.1f %% (fully measured window: %.1f %%, with interpolated cells: %.1f %%)" % (100*(slope[far] > 12).mean(), 100*(slope[far & win_all] > 12).mean(), 100*(slope[far & ~win_all] > 12).mean()))
print("   near buildings (<=3 m), share above 12 %%: fully measured window %.1f %%, window under building %.1f %%" % (100*(slope[near & win_all] > 12).mean(), 100*(slope[near & win_bld] > 12).mean()))
# height step at the wall line: ground just outside vs interpolated ground just inside
# sun hours
se = s["environment"]["sunExposure"]; Ls = se["storage"]["lattice"]; ps = se["storage"]["planeSize"]; buf = np.fromfile("data/main-mall/sun.bin", np.uint8)
ax = s["georef"]["mallAxis"]; dx, dy = ax["dir"]; ox, oy = ax["origin"]
uu, vv = np.meshgrid(Ls["u0"] + (np.arange(Ls["nu"]) + 0.5), Ls["v0"] + (np.arange(Ls["nv"]) + 0.5)); X = ox + uu * dx - vv * dy; Y = oy + uu * dy + vv * dx
from shapely import contains_xy
cu = unary_union([shape(f["geometry"]) for f in L["candidatePlantable"]]); mc = contains_xy(cu, X, Y)
print("== sun hours (seasonal)")
for dday in se["days"]:
    pl = buf[dday["planes"]["seasonal"] * ps:(dday["planes"]["seasonal"] + 1) * ps].reshape(Ls["nv"], Ls["nu"]); ok = pl != 255; v = pl[ok] / 10; vc = pl[mc & ok] / 10
    print("  %-16s window %.2f h | site: zero %.1f%% p25 %.1f p50 %.1f p75 %.1f p90 %.1f max %.1f | candidates: zero %.1f%% min %.1f p25 %.1f p50 %.1f p75 %.1f max %.1f | nodata %.1f%%" % (dday["id"], dday["windowHours"], 100*(v==0).mean(), P(v,25), P(v,50), P(v,75), P(v,90), v.max(), 100*(vc==0).mean(), vc.min(), P(vc,25), P(vc,50), P(vc,75), vc.max(), 100*(~ok).mean()))
# proximity distributions on a 1 m uv lattice (shapely exact)
import shapely
pts = shapely.points(X.ravel(), Y.ravel()); inctx = np.ones(X.size, bool)
trees = [t for t in L["existingTrees"] if t["present"]]
targets = {"path": unary_union([shape(f["geometry"]) for f in L["hardscape"]]), "building": unary_union(bld),
           "treeTrunk": shapely.multipoints([t["geometry"]["coordinates"] for t in trees]),
           "treeCrown": unary_union([Point(t["geometry"]["coordinates"]).buffer(t["crownRadiusM"]["value"], 32) for t in trees if t["crownRadiusM"]["value"]]),
           "fixed": unary_union([shape(f["geometry"]) for f in L["fixedElements"]]), "water": unary_union([shape(f["geometry"]) for f in L["fixedElements"] if f["kind"] == "waterFeature"])}
print("== distance to targets (m), 1 m lattice")
for kname, gt in targets.items():
    dd = shapely.distance(pts, gt); dc = dd[mc.ravel()]
    print("  %-10s site: zero %.1f%% p25 %.1f p50 %.1f p75 %.1f p90 %.1f max %.1f | candidates: zero %.1f%% min %.1f p25 %.1f p50 %.1f p75 %.1f p90 %.1f max %.1f" % (kname, 100*(dd==0).mean(), P(dd,25), P(dd,50), P(dd,75), P(dd,90), dd.max(), 100*(dc==0).mean(), dc.min(), P(dc,25), P(dc,50), P(dc,75), P(dc,90), dc.max()))
# elevation on candidates
z = dtm[cand]; print("== elevation: context %.2f-%.2f, candidates %.2f-%.2f" % (dtm[mctx].min(), dtm[mctx].max(), z.min(), z.max()))
