"""Fetch the raw sources of a site model into the site's private-inputs folder (git-ignored).

    .venv/bin/python tools/site/fetch_sources.py tools/site/sites/ubc-scarfe-courtyard.json

- UBC Geospatial Open Data (ODC PDDL 1.0): shallow git clone, the commit is recorded.
- NRCan HRDEM 1 m, LiDAR project BC-Lower_Mainland_2016 (OGL-Canada 2.0): a window of the cloud-optimised GeoTIFFs
  (DTM and DSM) around the anchor building, saved in the native grid (EPSG:3979, float32).
- City of Vancouver LiDAR 2022: availability of the tile is asked once and recorded. The portal answers automated
  clients with HTTP 403; that is written down, not worked around.
Everything fetched is listed with URL, time, size and sha256 in <raw>/fetch_log.json.
"""
import hashlib, json, os, subprocess, sys, time, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, os.path.join(ROOT, "tools", "main_mall"))
import frame  # noqa: E402

UBC_GIT = "https://github.com/UBCGeodata/ubc-geospatial-opendata"
HRDEM = "https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-lidar/BC-Lower_Mainland_2016-1m-{kind}.tif"
HRDEM_STAC = "https://datacube.services.geo.ca/stac/api/collections/hrdem-lidar/items/BC-Lower_Mainland_2016-1m"
COV_URL = "https://webtransfer.vancouver.ca/opendata/2022LiDAR/{t}.zip"


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def main(cfg_path):
    C = json.load(open(cfg_path))
    RAW = os.path.join(ROOT, C["raw"]); os.makedirs(RAW, exist_ok=True)
    log = {"fetched": now(), "site": C["id"], "items": []}

    d = os.path.join(RAW, "ubc-geodata")
    if not os.path.isdir(d):
        subprocess.check_call(["git", "clone", "-q", "--depth", "1", UBC_GIT, d])
    commit = subprocess.check_output(["git", "-C", d, "log", "-1", "--format=%H %cI"], text=True).strip().split()
    log["items"].append({"id": "ubc-geodata", "url": UBC_GIT, "commit": commit[0], "commitDate": commit[1], "license": "ODC PDDL 1.0"})

    # where the anchor building is: the HRDEM window is cut around it
    from shapely.geometry import shape
    with open(os.path.join(d, "ubcv", "locations", "geojson", "ubcv_buildings.geojson")) as f:
        ft = next(x for x in json.load(f)["features"] if x["properties"]["BLDG_UID"] == C["anchorBuilding"])
    c = shape(ft["geometry"]).centroid; cx, cy = frame.to_local(c.x, c.y)
    half = float(C["analysisHalfM"]) + 80.0

    import rasterio
    from rasterio.windows import from_bounds
    ed = os.path.join(RAW, "hrdem"); os.makedirs(ed, exist_ok=True)
    xs, ys = [], []
    for dx, dy in [(-half, -half), (half, -half), (half, half), (-half, half)]:
        X, Y = frame.local_to_3979(cx + dx, cy + dy); xs.append(X); ys.append(Y)
    b = (min(xs), min(ys), max(xs), max(ys))
    for kind in ("dtm", "dsm"):
        url = HRDEM.format(kind=kind); out = os.path.join(ed, kind + ".tif")
        if not os.path.exists(out):
            with rasterio.open("/vsicurl/" + url) as ds:
                w = from_bounds(*b, ds.transform).round_offsets().round_lengths()
                a = ds.read(1, window=w); prof = ds.profile.copy()
                prof.update(driver="GTiff", height=a.shape[0], width=a.shape[1], transform=ds.window_transform(w), compress="deflate", tiled=False)
                prof.pop("blockxsize", None); prof.pop("blockysize", None)
                with rasterio.open(out, "w", **prof) as o:
                    o.write(a, 1); o.update_tags(**ds.tags())
        with rasterio.open(out) as o:
            log["items"].append({"id": f"hrdem-{kind}", "url": url, "stac": HRDEM_STAC, "crs": o.crs.to_string(), "resolutionM": o.res[0], "shape": [o.height, o.width],
                                 "acquisition": o.tags().get("TIFFTAG_DATETIME"), "nodata": o.nodata, "bytes": os.path.getsize(out), "sha256": sha(out), "license": "Open Government Licence - Canada 2.0"})

    # City of Vancouver LiDAR 2022: the 1 km tile that holds the anchor building
    e, n = cx + frame.E0, cy + frame.N0; t = f"{int(e // 1000) * 1000}_{int(n // 1000) * 1000}"
    url = COV_URL.format(t=t); p = os.path.join(RAW, "lidar", t + ".zip")
    item = {"id": "cov-lidar-2022-" + t, "url": url, "license": "Open Government Licence - Vancouver"}
    if os.path.exists(p):
        item.update(status="present (downloaded by a person)", bytes=os.path.getsize(p))
    else:
        try:
            req = urllib.request.Request(url, method="GET", headers={"Range": "bytes=0-1023", "User-Agent": "site-model/0.1"})
            with urllib.request.urlopen(req, timeout=30) as r:
                item.update(status=f"reachable (HTTP {r.status}); not downloaded automatically (large)")
        except urllib.error.HTTPError as ex:
            item.update(status=f"blocked for automated clients (HTTP {ex.code}, server: {ex.headers.get('server')})")
        except Exception as ex:  # noqa: BLE001
            item.update(status=f"unreachable ({type(ex).__name__})")
    log["items"].append(item)

    json.dump(log, open(os.path.join(RAW, "fetch_log.json"), "w"), indent=1)
    for it in log["items"]:
        print(it["id"], "|", it.get("commit") or it.get("status") or it.get("shape") or it.get("bytes"))


if __name__ == "__main__":
    main(os.path.abspath(sys.argv[1]))
