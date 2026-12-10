"""Rasterise the City of Vancouver LiDAR 2022 point cloud over the Main Mall analysis square.

    .venv/bin/python tools/main_mall/lidar2022.py

Input  (not redistributed here, download by hand - the host refuses scripted requests):
    private-inputs/main-mall/raw/lidar/481000_5456000.zip, 481000_5457000.zip
    https://opendata.vancouver.ca/explore/dataset/lidar-2022/  (Open Government Licence - Vancouver)
    each zip holds one LAS 1.4 file (point format 7, NAD83 / UTM 10N, heights CGVD28GVRD), unzip to x_<tile>/

Output (private-inputs/main-mall/derived/lidar2022/, not committed; build_site.py reads it):
    dtm.tif        bare earth: mean z of ground-class returns per 0.5 m cell, gaps filled by linear (TIN) interpolation
    ground_n.tif   ground returns per cell (0 = the DTM value there is interpolated)
    dsm.tif        highest return of any class except noise
    bld.tif        highest building-class return (NaN where none)
    veg.tif        highest vegetation-class return (NaN where none)
    meta.json      counts, acquisition time, datum shift, coverage

All heights are written in CGVD2013: z + DATUM_SHIFT_M. Cells east of the tile edge (E >= 482000) stay NaN.
"""
import datetime, json, os, sys, time
import numpy as np
import laspy
import rasterio
from rasterio.transform import Affine
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frame  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, "private-inputs", "main-mall", "raw", "lidar")
OUT = os.path.join(ROOT, "private-inputs", "main-mall", "derived", "lidar2022")
TILES = ("481000_5456000", "481000_5457000")
HALF = 450.0            # same square as build_site.ANALYSIS_HALF
CELL = 0.5
# CGVD28 -> CGVD2013 at the site: N(HT2_2010v70) - N(CGG2013a) read from the NRCan grids on cdn.proj.org at
# 49.26548 N, 123.25346 W: -18.9368 - (-19.0493) = +0.1125 m. HT2_2002v70 gives +0.119, HT2_1997 +0.124.
# The City states "CGVD28GVRD" (the regional realisation); its offset from national CGVD28 is not published
# with the data, so the shift is good to a few centimetres, not millimetres.
DATUM_SHIFT_M = 0.112
CLS_GROUND, CLS_LOWVEG, CLS_MEDVEG, CLS_HIGHVEG, CLS_BUILDING, CLS_NOISE, CLS_WATER = 2, 3, 4, 5, 6, 7, 9


def main():
    os.makedirs(OUT, exist_ok=True)
    nx = ny = int(round(2 * HALF / CELL))
    x0 = frame.E0 - HALF; y1 = frame.N0 + HALF
    n = nx * ny
    g_sum = np.zeros(n); g_cnt = np.zeros(n, np.int32)
    dsm = np.full(n, -np.inf, np.float32); bld = np.full(n, -np.inf, np.float32); veg = np.full(n, -np.inf, np.float32)
    counts = {}; used = 0; total = 0; t_min = np.inf; t_max = -np.inf; headers = []
    t0 = time.time()
    for tile in TILES:
        path = os.path.join(RAW, f"x_{tile}", f"{tile}.las")
        if not os.path.exists(path):
            sys.exit(f"missing {path}: unzip {tile}.zip into x_{tile}/ first")
        with laspy.open(path) as f:
            h = f.header
            crs = h.parse_crs()
            assert crs is not None and crs.to_epsg() == frame.EPSG_PROJECTED, f"unexpected CRS in {tile}"
            headers.append({"tile": tile, "points": int(h.point_count), "lasVersion": str(h.version), "pointFormat": int(h.point_format.id),
                            "created": str(h.creation_date), "software": h.generating_software, "bytes": os.path.getsize(path)})
            for ch in f.chunk_iterator(4_000_000):
                total += len(ch)
                x = np.asarray(ch.x); y = np.asarray(ch.y)
                ix = np.floor((x - x0) / CELL).astype(np.int64); iy = np.floor((y1 - y) / CELL).astype(np.int64)
                cls = np.asarray(ch.classification)
                ok = (ix >= 0) & (ix < nx) & (iy >= 0) & (iy < ny) & (cls != CLS_NOISE) & ~np.asarray(ch.withheld).astype(bool)
                if not ok.any():
                    continue
                flat = (iy[ok] * nx + ix[ok]); z = np.asarray(ch.z)[ok].astype(np.float32); c = cls[ok]
                gt = np.asarray(ch.gps_time)[ok]; t_min = min(t_min, float(gt.min())); t_max = max(t_max, float(gt.max()))
                used += len(z)
                u, k = np.unique(c, return_counts=True)
                for a, b in zip(u, k):
                    counts[int(a)] = counts.get(int(a), 0) + int(b)
                m = c == CLS_GROUND
                g_sum += np.bincount(flat[m], weights=z[m], minlength=n); g_cnt += np.bincount(flat[m], minlength=n).astype(np.int32)
                np.maximum.at(dsm, flat, z)
                m = c == CLS_BUILDING
                np.maximum.at(bld, flat[m], z[m])
                m = (c == CLS_LOWVEG) | (c == CLS_MEDVEG) | (c == CLS_HIGHVEG)
                np.maximum.at(veg, flat[m], z[m])
        print(f"  {tile}: read, {used:,} points inside the square so far ({time.time() - t0:.0f} s)", flush=True)

    shp = (ny, nx)
    g_cnt = g_cnt.reshape(shp); known = g_cnt > 0
    dtm = np.full(shp, np.nan, np.float32); dtm[known] = (g_sum.reshape(shp)[known] / g_cnt[known]).astype(np.float32)
    dsm = dsm.reshape(shp); bld = bld.reshape(shp); veg = veg.reshape(shp)
    covered = np.zeros(shp, bool)
    xc = x0 + (np.arange(nx) + 0.5) * CELL
    covered[:, xc < 482000.0] = True                      # the two tiles end at E 482000
    for a in (dsm, bld, veg):
        a[~np.isfinite(a)] = np.nan

    # gap fill: TIN through the known cells that border a gap (the triangles inside a gap only ever use those)
    gap = covered & ~known
    edge = known & ndimage.binary_dilation(gap, structure=np.ones((3, 3), bool))
    er, ec = np.nonzero(edge); gr, gc = np.nonzero(gap)
    lin = LinearNDInterpolator(np.column_stack([ec, er]).astype(np.float64), dtm[edge].astype(np.float64))
    v = lin(np.column_stack([gc, gr]).astype(np.float64))
    bad = np.isnan(v)
    if bad.any():                                          # outside the hull of the edge cells
        v[bad] = NearestNDInterpolator(np.column_stack([ec, er]).astype(np.float64), dtm[edge].astype(np.float64))(np.column_stack([gc[bad], gr[bad]]).astype(np.float64))
    dtm[gap] = v.astype(np.float32)
    gap_dist = ndimage.distance_transform_edt(~known) * CELL
    # a surface below the filled ground makes no sense (it only happens where a gap was filled)
    dsm = np.where(covered & np.isnan(dsm), dtm, dsm); dsm = np.where(dsm < dtm, dtm, dsm)

    tr = Affine(CELL, 0, x0, 0, -CELL, y1)
    prof = dict(driver="GTiff", height=ny, width=nx, count=1, crs=f"EPSG:{frame.EPSG_PROJECTED}", transform=tr, compress="deflate", tiled=True)
    for name, arr in (("dtm", dtm), ("dsm", dsm), ("bld", bld), ("veg", veg)):
        with rasterio.open(os.path.join(OUT, name + ".tif"), "w", dtype="float32", nodata=np.nan, predictor=3, **prof) as ds:
            ds.write((arr + np.float32(DATUM_SHIFT_M)).astype(np.float32), 1)
    with rasterio.open(os.path.join(OUT, "ground_n.tif"), "w", dtype="uint16", nodata=None, **prof) as ds:
        ds.write(np.minimum(g_cnt, 65535).astype(np.uint16), 1)

    gps_epoch = datetime.datetime(1980, 1, 6, tzinfo=datetime.timezone.utc)
    to_utc = lambda t: (gps_epoch + datetime.timedelta(seconds=t + 1e9 - 18)).strftime("%Y-%m-%dT%H:%M:%SZ")   # adjusted standard GPS time, 18 leap seconds
    area = float(covered.sum()) * CELL * CELL
    meta = {"built": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "tiles": headers, "cellM": CELL, "halfM": HALF,
            "crs": f"EPSG:{frame.EPSG_PROJECTED}", "verticalDatumIn": "CGVD28GVRD (publisher's statement)", "verticalDatumOut": frame.VERTICAL_DATUM, "datumShiftM": DATUM_SHIFT_M,
            "datumShiftMethod": "N(HT2_2010v70) - N(CGG2013a) at the site origin, NRCan grids from cdn.proj.org; constant over the square",
            "acquisitionUtc": [to_utc(t_min), to_utc(t_max)], "pointsRead": total, "pointsInSquare": used,
            "densityPerM2": round(used / area, 1), "classCounts": {str(k): v for k, v in sorted(counts.items())},
            "classNames": {"1": "unclassified", "2": "ground", "3": "low vegetation", "4": "medium vegetation", "5": "high vegetation", "6": "building", "9": "water"},
            "coveredFraction": round(float(covered.mean()), 4), "groundCellsWithReturns": round(float(known[covered].mean()), 4),
            "gapDistanceM": {"p50": round(float(np.percentile(gap_dist[gap], 50)), 2), "p95": round(float(np.percentile(gap_dist[gap], 95)), 2), "max": round(float(gap_dist[gap].max()), 2)},
            "dtm": "mean of ground-class returns per cell; cells without one are TIN-interpolated from the surrounding ground cells",
            "dsm": "highest return per cell, all classes except noise (7) and withheld points"}
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({k: meta[k] for k in ("acquisitionUtc", "pointsInSquare", "densityPerM2", "classCounts", "coveredFraction", "groundCellsWithReturns", "gapDistanceM")}, indent=1))


if __name__ == "__main__":
    main()
