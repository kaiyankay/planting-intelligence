"""Potential direct-sun hours for the Main Mall site model.

What is computed: for each cell of a mall-aligned lattice and each representative day, the number of
hours during which a straight line from the ground point to the sun's centre is not blocked by
  (a) building roof zones (opaque prisms, model heights), and
  (b) tree crowns (ellipsoids from recorded height, crown base and crown radius).
Three variants are stored per day so the reader can see what the canopy assumption does:
  buildingsOnly   only (a)                                   -> upper bound
  allCanopy       (a) + every crown opaque                    -> lower bound
  seasonal        (a) + evergreen crowns + deciduous crowns only if the date is inside LEAF_ON
What is NOT included: weather and cloud, diffuse light, partial transmission through crowns (a crown
is either opaque or absent), terrain horizon outside the analysis square, reflections, the sun's
angular size, objects that are not in the model (signs, vehicles, future construction).
Samples below ALT_MIN_DEG are not counted: obstacles further than the analysis square would decide
them and are unknown. The counted window per day is stored as `windowHours`.

Solar position: NOAA Global Monitoring Laboratory solar calculator equations (Meeus-based),
accuracy about 0.01 deg for these dates; azimuths are converted from true to grid north with the
frame's meridian convergence.
"""
import datetime as dt
import math
import numpy as np
from shapely.geometry import shape

import frame

STEP_MIN = 10
ALT_MIN_DEG = 5.0
MAX_RAY_M = 600.0
LATTICE_CELL_M = 1.0
EYE_M = 0.1                      # evaluation height above ground
UTC_OFFSET_H = -8                # Pacific Standard Time; days are local standard days
DAYS = [("spring-equinox", "2026-03-20"), ("summer-solstice", "2026-06-21"), ("autumn-equinox", "2026-09-22"), ("winter-solstice", "2026-12-21")]
VARIANTS = ["buildingsOnly", "seasonal", "allCanopy"]


def solar_position(when_utc, lat, lon):
    """(elevation_deg, azimuth_deg clockwise from TRUE north). No refraction correction."""
    jd = when_utc.toordinal() + 1721424.5 + (when_utc.hour + when_utc.minute / 60 + when_utc.second / 3600) / 24
    t = (jd - 2451545.0) / 36525.0
    l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360
    m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    mr = math.radians(m)
    c = math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + math.sin(2 * mr) * (0.019993 - 0.000101 * t) + math.sin(3 * mr) * 0.000289
    true_long = l0 + c
    omega = 125.04 - 1934.136 * t
    app_long = true_long - 0.00569 - 0.00478 * math.sin(math.radians(omega))
    eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(math.radians(omega))
    decl = math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(app_long)))
    y = math.tan(math.radians(eps / 2)) ** 2
    l0r = math.radians(l0)
    eot = 4 * math.degrees(y * math.sin(2 * l0r) - 2 * e * math.sin(mr) + 4 * e * y * math.sin(mr) * math.cos(2 * l0r) - 0.5 * y * y * math.sin(4 * l0r) - 1.25 * e * e * math.sin(2 * mr))
    minutes = when_utc.hour * 60 + when_utc.minute + when_utc.second / 60
    tst = (minutes + eot + 4 * lon) % 1440
    ha = math.radians(tst / 4 - 180)
    latr = math.radians(lat)
    cz = math.sin(latr) * math.sin(decl) + math.cos(latr) * math.cos(decl) * math.cos(ha)
    cz = max(-1.0, min(1.0, cz))
    el = 90 - math.degrees(math.acos(cz))
    az = (math.degrees(math.atan2(math.sin(ha), math.cos(ha) * math.sin(latr) - math.tan(decl) * math.cos(latr))) + 180) % 360
    return el, az


def day_samples(date_str, lat, lon, step_min=STEP_MIN, alt_min=ALT_MIN_DEG, utc_offset=UTC_OFFSET_H):
    """[(local_minutes, elevation_deg, true_azimuth_deg)] for sample mid-points with elevation >= alt_min."""
    d = dt.date.fromisoformat(date_str)
    out = []
    for k in range(0, 1440, step_min):
        mid = k + step_min / 2
        when = dt.datetime(d.year, d.month, d.day) + dt.timedelta(minutes=mid - utc_offset * 60)
        el, az = solar_position(when, lat, lon)
        if el >= alt_min:
            out.append((mid, el, az))
    return out


def march(px, py, pz, gx0, gy1, cell, bld_top, canopies, el_deg, az_grid_deg, max_ray=MAX_RAY_M, zmax=None):
    """Shade flags for points (px, py, pz) and one sun direction.

    Rasters are north-up (row 0 = north) with top-left corner (gx0, gy1) and square cells.
    bld_top: absolute top elevation of opaque obstacles (nan/very low where none).
    canopies: list of (top, bottom) absolute-elevation rasters; a ray is blocked where bottom < z < top.
    Returns (blocked_by_building, [blocked_by_canopy_i ...]) boolean arrays.
    """
    ny, nx = bld_top.shape
    az = math.radians(az_grid_deg); tan_el = math.tan(math.radians(el_deg))
    dx, dy = math.sin(az) * cell, math.cos(az) * cell          # step of one cell towards the sun
    dz = tan_el * cell
    if zmax is None:
        zmax = float(np.nanmax(bld_top))
        for top, _ in canopies:
            zmax = max(zmax, float(np.nanmax(top)))
    nsteps = int(min(max_ray / cell, math.ceil(max(0.0, zmax - float(np.min(pz))) / dz) + 1)) if dz > 0 else 0
    sb = np.zeros(px.shape, bool); sc = [np.zeros(px.shape, bool) for _ in canopies]
    fx = (px - gx0) / cell; fy = (gy1 - py) / cell
    for k in range(1, nsteps + 1):
        ix = np.floor(fx + k * dx / cell).astype(np.int64); iy = np.floor(fy - k * dy / cell).astype(np.int64)
        ok = (ix >= 0) & (ix < nx) & (iy >= 0) & (iy < ny)
        if not ok.any():
            break
        ixc = np.clip(ix, 0, nx - 1); iyc = np.clip(iy, 0, ny - 1)
        z = pz + k * dz
        sb |= ok & (bld_top[iyc, ixc] > z)
        for i, (top, bot) in enumerate(canopies):
            sc[i] |= ok & (top[iyc, ixc] > z) & (bot[iyc, ixc] < z)
    return sb, sc


def exposure(px, py, pz, gx0, gy1, cell, bld_top, can_evergreen, can_deciduous, date_str, lat, lon, leaf_on, convergence_deg, step_min=STEP_MIN, alt_min=ALT_MIN_DEG):
    """Hours of potential direct sun for one day, three variants. Returns dict of float arrays + meta."""
    samples = day_samples(date_str, lat, lon, step_min, alt_min)
    h = step_min / 60.0
    out = {v: np.zeros(px.shape, np.float32) for v in VARIANTS}
    md = date_str[5:]
    in_leaf = leaf_on[0] <= md <= leaf_on[1]
    zmax = max(float(np.nanmax(bld_top)), float(np.nanmax(can_evergreen[0])), float(np.nanmax(can_deciduous[0])))
    for mid, el, az in samples:
        sb, (se, sd) = march(px, py, pz, gx0, gy1, cell, bld_top, [can_evergreen, can_deciduous], el, az - convergence_deg, zmax=zmax)
        out["buildingsOnly"] += h * (~sb)
        out["allCanopy"] += h * (~(sb | se | sd))
        out["seasonal"] += h * (~(sb | se | (sd if in_leaf else False)))
    noon = max(samples, key=lambda s: s[1]) if samples else None
    meta = {"date": date_str, "samples": len(samples), "windowHours": round(len(samples) * h, 3),
            "windowLocalStandardTime": [fmt(samples[0][0] - step_min / 2), fmt(samples[-1][0] + step_min / 2)] if samples else None,
            "maxSolarElevationDeg": round(noon[1], 2) if noon else None, "deciduousInLeaf": in_leaf}
    return out, meta


def fmt(minutes):
    return f"{int(minutes // 60):02d}:{int(minutes % 60):02d}"


def build(axis, grid, dtm, buildings, trees, ctx_uv, out_path, leaf_on, rasterize_fn):
    """Rasterise obstacles on the analysis grid, run the four days on the context lattice, write sun.bin."""
    LOW = -1.0e4
    # --- opaque obstacles: roof zones at baseZ + height
    pairs = []
    for g, b in buildings:
        if b["baseZ"] is None:
            continue
        for p in b["parts"]:
            pairs.append((shape(p["geometry"]), b["baseZ"] + p["heightM"]))
    pairs.sort(key=lambda t: t[1])                       # later (higher) values win where zones touch
    bld_top = rasterize_fn(pairs, fill=LOW, dtype="float32")
    # --- crowns
    def crowns(habits):
        top = np.full(dtm.shape, LOW, np.float32); bot = np.full(dtm.shape, -LOW, np.float32); n = 0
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
            xs = (np.arange(i0, i1) + 0.5 - ci) * grid.cell; ys = (np.arange(j0, j1) + 0.5 - ri) * grid.cell
            rr = (xs[None, :] ** 2 + ys[:, None] ** 2) / (a * a)
            m = rr < 1
            dz = c * np.sqrt(np.clip(1 - rr, 0, 1))
            st, sb = top[j0:j1, i0:i1], bot[j0:j1, i0:i1]
            st[m] = np.maximum(st[m], (zc + dz)[m]); sb[m] = np.minimum(sb[m], (zc - dz)[m])
            n += 1
        return (top, bot), n
    can_e, n_e = crowns(("evergreen",))
    can_d, n_d = crowns(("deciduous", None))
    # --- lattice
    u0, v0, u1, v1 = ctx_uv
    cell = LATTICE_CELL_M
    nu = int(round((u1 - u0) / cell)); nv = int(round((v1 - v0) / cell))
    uu, vv = np.meshgrid(u0 + (np.arange(nu) + 0.5) * cell, v0 + (np.arange(nv) + 0.5) * cell)
    px, py = axis.xy(uu.ravel(), vv.ravel())
    pz = grid.sample(dtm, px, py) + EYE_M
    fx = np.floor((px - grid.x0) / grid.cell).astype(int); fy = np.floor((grid.y1 - py) / grid.cell).astype(int)
    under_building = bld_top[fy, fx] > pz + 1.0
    lon, lat = frame.ORIGIN_LON, frame.ORIGIN_LAT
    planes = []; days = []; rep = {}
    for did, date in DAYS:
        res, meta = exposure(px, py, pz, grid.x0, grid.y1, grid.cell, bld_top, can_e, can_d, date, lat, lon, leaf_on, frame.CONVERGENCE_DEG)
        meta["id"] = did; meta["planes"] = {}
        for v in VARIANTS:
            a = np.round(res[v] * 10).astype(np.uint8); a[under_building] = 255
            meta["planes"][v] = len(planes); planes.append(a)
            ok = ~under_building
            rep[f"{did}.{v}"] = {"meanH": round(float(res[v][ok].mean()), 2), "maxH": round(float(res[v][ok].max()), 2), "minH": round(float(res[v][ok].min()), 2)}
        days.append(meta)
    np.concatenate(planes).tofile(out_path)
    return {
        "unit": "h of potential direct sun per day", "storage": {"file": "sun.bin", "dtype": "uint8", "scale": 0.1, "nodata": 255, "planeSize": nu * nv,
                                                                  "lattice": {"frame": "mallAxis uv", "u0": u0, "v0": v0, "cellM": cell, "nu": nu, "nv": nv, "order": "v rows ascending, u ascending inside a row; cell centres"}},
        "variants": {"buildingsOnly": "building roof zones only: upper bound", "seasonal": f"buildings + evergreen crowns + deciduous crowns between {leaf_on[0]} and {leaf_on[1]}: default", "allCanopy": "buildings + every crown opaque: lower bound"},
        "defaultVariant": "seasonal", "days": days,
        "parameters": {"timeStepMin": STEP_MIN, "minSolarElevationDeg": ALT_MIN_DEG, "evaluationHeightAboveGroundM": EYE_M, "maxRayM": MAX_RAY_M, "obstacleGridM": grid.cell,
                       "latitude": round(lat, 6), "longitude": round(lon, 6), "timeBase": "local standard time UTC-08:00, 2026 dates", "leafOnAssumption": list(leaf_on),
                       "crownModel": "ellipsoid between crown base and tree top with the recorded crown radius; light passes under the crown", "treesUsed": {"evergreen": n_e, "deciduousOrUnknownHabit": n_d},
                       "buildingsUsed": sum(1 for g, b in buildings if b["baseZ"] is not None and b["parts"]), "solarAlgorithm": "NOAA GML solar calculator equations"},
        "evidence": {"status": "calculated", "inputIds": ["ubc-buildings", "hrdem-2016", "ubc-trees"], "date": "2026-11-28", "method": "ray march towards the sun on a 1 m obstacle grid, 10 min steps",
                     "resolutionM": cell, "uncertainty": "clear-sky geometry only; no weather, no diffuse light, crowns opaque or absent; trees without height or crown radius cast no shade; the last shaded cell has 1 m / 10 min granularity (about +/- 0.3 h); leaf-on dates are an assumption"},
        "notIncluded": ["cloud and weather", "diffuse sky light", "partial crown transmission", "obstacles outside the analysis square", "future construction not in the UBC building data"],
        "_report": rep,
    }
