"""Regional climate normals for the site model (project-level attribute, not a micro-climate raster).

    .venv/bin/python tools/main_mall/fetch_climate.py

Source: Environment and Climate Change Canada, Canadian Climate Normals 1981-2010, through the MSC
GeoMet OGC API (collection `climate-normals`). Station: VANCOUVER INT'L A (1108447), the nearest
station that the API lists with normals (class A). Writes data/main-mall/climate.json.
"""
import json, math, os, sys, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import frame  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
API = "https://api.weather.gc.ca/collections/climate-normals/items"
STATION = "1108447"
WANT = {1: ("meanDailyTemperatureC", "deg C"), 5: ("meanDailyMaxTemperatureC", "deg C"), 8: ("meanDailyMinTemperatureC", "deg C"),
        56: ("totalPrecipitationMm", "mm"), 52: ("totalRainfallMm", "mm"), 54: ("totalSnowfallCm", "cm"), 26: ("degreeDaysAbove5C", "degree-days")}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "generative-planting-site-model/0.1"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main():
    feats = []; start = 0
    while True:
        q = urllib.parse.urlencode({"f": "json", "CLIMATE_IDENTIFIER": STATION, "limit": 500, "offset": start})
        d = get(API + "?" + q)
        feats += d["features"]; start += len(d["features"])
        if not d["features"] or start >= d.get("numberMatched", 0):
            break
    st = get("https://api.weather.gc.ca/collections/climate-stations/items?" + urllib.parse.urlencode({"f": "json", "CLIMATE_IDENTIFIER": STATION}))["features"][0]
    slon, slat = st["geometry"]["coordinates"]
    dist = math.hypot((slon - frame.ORIGIN_LON) * 111320 * math.cos(math.radians(frame.ORIGIN_LAT)), (slat - frame.ORIGIN_LAT) * 111200)
    out = {}
    for f in feats:
        p = f["properties"]
        if p["NORMAL_ID"] in WANT and p["VALUE"] is not None:
            k, unit = WANT[p["NORMAL_ID"]]
            out.setdefault(k, {"unit": unit, "monthly": [None] * 12, "annual": None})
            if p["MONTH"] == 13:
                out[k]["annual"] = p["VALUE"]
            else:
                out[k]["monthly"][p["MONTH"] - 1] = p["VALUE"]
    p0 = feats[0]["properties"]
    doc = {"scale": "regional", "appliesTo": "the whole project, as background; it is not a per-cell value and no micro-climate is derived from it",
           "station": {"name": p0["STATION_NAME"], "climateIdentifier": STATION, "lonLat": [slon, slat], "elevationM": float(st["properties"]["ELEVATION"]), "distanceFromSiteKm": round(dist / 1000, 1),
                       "note": "sea-level airport station about 9 km south-east; the site is at about 90 m on the Point Grey upland, so local values differ (not quantified here)"},
           "period": f"{p0['PERIOD_BEGIN']}-{p0['PERIOD_END']}", "normalCode": p0["NORMAL_CODE"], "values": out,
           "evidence": {"status": "source", "sourceId": "eccc-normals-1981-2010", "date": p0["DATE_CALCULATED"][:10], "method": "Canadian Climate Normals, station values as published", "uncertainty": "regional; not measured on site"},
           "source": {"id": "eccc-normals-1981-2010", "title": "Canadian Climate Normals 1981-2010, VANCOUVER INT'L A", "publisher": "Environment and Climate Change Canada", "url": API + "?CLIMATE_IDENTIFIER=" + STATION,
                      "accessed": "2026-11-28", "license": "Open Government Licence - Canada"},
           "notProvided": ["plant hardiness zone (not fetched from a source in this phase)", "wind", "on-site temperature or rainfall"]}
    os.makedirs(os.path.join(ROOT, "data", "main-mall"), exist_ok=True)
    json.dump(doc, open(os.path.join(ROOT, "data", "main-mall", "climate.json"), "w"), indent=1)
    print({k: (v["annual"], v["monthly"][:3]) for k, v in out.items()}, doc["station"])


if __name__ == "__main__":
    main()
