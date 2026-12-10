"""Fetch the raw sources of the Main Mall site model into private-inputs/main-mall/raw (gitignored).

    .venv/bin/python tools/main_mall/fetch_sources.py

- UBC Geospatial Open Data (PDDL 1.0): shallow git clone, pinned commit recorded.
- UBC Campus + Community Planning site maps (PDF, read-only reference; never committed).
- NRCan HRDEM 1 m mosaic by LiDAR project (OGL-Canada 2.0): windowed read of the cloud-optimised
  GeoTIFFs (DTM and DSM) around the site, saved as native-grid crops (EPSG:3979, 1 m, float32).
- City of Vancouver LiDAR 2022 (OGL-Vancouver): the two tiles that cover the site are requested once;
  the portal answers automated clients with HTTP 403 (Cloudflare), which is recorded, not worked around.
  If a person downloads the zips into raw/lidar/, build_site.py reports them (LAS ingestion is a
  documented gap of this phase).
Everything fetched is listed with URL, time, size and sha256 in raw/fetch_log.json.
"""
import hashlib, json, os, subprocess, sys, time, urllib.request, urllib.error

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frame  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RAW = os.path.join(ROOT, "private-inputs", "main-mall", "raw")
UBC_GIT = "https://github.com/UBCGeodata/ubc-geospatial-opendata"
PDFS = {
    "File_AnnotatedSiteMap_MAIN.pdf": "https://planning.ubc.ca/sites/default/files/2024-08/File_AnnotatedSiteMap_MAIN.pdf",
    "File_BlankSiteMap_MAIN.pdf": "https://planning.ubc.ca/sites/default/files/2024-08/File_BlankSiteMap_MAIN.pdf",
}
HRDEM = "https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-lidar/BC-Lower_Mainland_2016-1m-{kind}.tif"
HRDEM_STAC = "https://datacube.services.geo.ca/stac/api/collections/hrdem-lidar/items/BC-Lower_Mainland_2016-1m"
COV_TILES = ["481000_5457000", "481000_5456000"]
COV_URL = "https://webtransfer.vancouver.ca/opendata/2022LiDAR/{t}.zip"
HALF = 620.0   # metres around the local origin (obstacles up to ~400 m beyond the analysis area)


def sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def main():
    os.makedirs(RAW, exist_ok=True)
    log = {"fetched": now(), "items": []}

    # 1. UBC geodata
    d = os.path.join(RAW, "ubc-geodata")
    if not os.path.isdir(d):
        subprocess.check_call(["git", "clone", "-q", "--depth", "1", UBC_GIT, d])
    commit = subprocess.check_output(["git", "-C", d, "log", "-1", "--format=%H %cI"], text=True).strip().split()
    log["items"].append({"id": "ubc-geodata", "url": UBC_GIT, "commit": commit[0], "commitDate": commit[1], "license": "ODC PDDL 1.0"})

    # 2. planning PDFs
    pd = os.path.join(RAW, "ubc-planning"); os.makedirs(pd, exist_ok=True)
    for name, url in PDFS.items():
        p = os.path.join(pd, name)
        if not os.path.exists(p):
            urllib.request.urlretrieve(url, p)
        log["items"].append({"id": name, "url": url, "bytes": os.path.getsize(p), "sha256": sha(p), "license": "© UBC, reference only, not redistributed"})

    # 3. HRDEM windows
    import rasterio
    from rasterio.windows import from_bounds
    ed = os.path.join(RAW, "hrdem"); os.makedirs(ed, exist_ok=True)
    xs, ys = [], []
    for cx, cy in [(-HALF, -HALF), (HALF, -HALF), (HALF, HALF), (-HALF, HALF)]:
        X, Y = frame.local_to_3979(cx, cy); xs.append(X); ys.append(Y)
    b = (min(xs), min(ys), max(xs), max(ys))
    for kind in ("dtm", "dsm"):
        url = HRDEM.format(kind=kind)
        out = os.path.join(ed, f"BC-Lower_Mainland_2016-1m-{kind}-mainmall.tif")
        if not os.path.exists(out):
            with rasterio.open("/vsicurl/" + url) as ds:
                w = from_bounds(*b, ds.transform).round_offsets().round_lengths()
                a = ds.read(1, window=w)
                prof = ds.profile.copy()
                prof.update(driver="GTiff", height=a.shape[0], width=a.shape[1], transform=ds.window_transform(w), compress="deflate", tiled=False)
                prof.pop("blockxsize", None); prof.pop("blockysize", None)
                with rasterio.open(out, "w", **prof) as o:
                    o.write(a, 1); o.update_tags(**ds.tags())
        with rasterio.open(out) as o:
            log["items"].append({"id": f"hrdem-{kind}", "url": url, "stac": HRDEM_STAC, "crs": o.crs.to_string(), "resolutionM": o.res[0],
                                 "shape": [o.height, o.width], "acquisition": o.tags().get("TIFFTAG_DATETIME"), "nodata": o.nodata,
                                 "bytes": os.path.getsize(out), "sha256": sha(out), "license": "Open Government Licence - Canada 2.0"})

    # 4. City of Vancouver LiDAR 2022: record availability, do not work around the block
    ld = os.path.join(RAW, "lidar"); os.makedirs(ld, exist_ok=True)
    for t in COV_TILES:
        url = COV_URL.format(t=t); p = os.path.join(ld, t + ".zip")
        item = {"id": "cov-lidar-2022-" + t, "url": url, "license": "Open Government Licence - Vancouver"}
        if os.path.exists(p):
            item.update(status="present (downloaded by a person)", bytes=os.path.getsize(p))
        else:
            try:
                req = urllib.request.Request(url, method="GET", headers={"Range": "bytes=0-1023", "User-Agent": "generative-planting-site-model/0.1"})
                with urllib.request.urlopen(req, timeout=30) as r:
                    item.update(status=f"reachable (HTTP {r.status}); not downloaded automatically (large)")
            except urllib.error.HTTPError as e:
                item.update(status=f"blocked for automated clients (HTTP {e.code}, server: {e.headers.get('server')})")
            except Exception as e:  # noqa: BLE001
                item.update(status=f"unreachable ({type(e).__name__})")
        log["items"].append(item)

    json.dump(log, open(os.path.join(RAW, "fetch_log.json"), "w"), indent=1)
    for it in log["items"]:
        print(it["id"], "|", it.get("commit") or it.get("status") or it.get("shape") or it.get("bytes"))


if __name__ == "__main__":
    main()
