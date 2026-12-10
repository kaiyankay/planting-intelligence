"""Pipeline tests: coordinate frame, solar geometry, shade march (synthetic fixtures), model integrity.

    .venv/bin/python -m unittest discover -s tools/main_mall/tests -v

The fixtures here are synthetic geometry made for the tests. They are never written into data/ and
never describe UBC conditions.
"""
import datetime as dt, json, math, os, sys, unittest
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.dirname(HERE))
import frame, sun  # noqa: E402

D = os.path.join(ROOT, "data", "main-mall")


class Frame(unittest.TestCase):
    def test_round_trip_under_a_millimetre(self):
        for x, y in [(0, 0), (-140, 170), (173, -160), (37.25, -81.5)]:
            lon, lat = frame.to_lonlat(x, y); x2, y2 = frame.to_local(lon, lat)
            self.assertLess(math.hypot(x - x2, y - y2), 1e-3)

    def test_grid_distance_equals_geodesic_times_scale_factor(self):
        from pyproj import Geod
        a = frame.to_lonlat(0, 0); b = frame.to_lonlat(60, 80)             # 100 m apart on the grid
        _, _, d = Geod(ellps="GRS80").inv(a[0], a[1], b[0], b[1])
        self.assertAlmostEqual(100.0 / d, frame.SCALE_FACTOR, places=5)
        self.assertLess(abs(d - 100.0), 0.06)                               # about 4 cm per 100 m

    def test_convergence_grid_north_is_west_of_true_north(self):
        from pyproj import Geod
        a = frame.to_lonlat(0, 0); b = frame.to_lonlat(0, 500)             # grid north
        az, _, _ = Geod(ellps="GRS80").inv(a[0], a[1], b[0], b[1])         # its true azimuth
        self.assertAlmostEqual(az, frame.CONVERGENCE_DEG, delta=0.01)
        self.assertLess(frame.CONVERGENCE_DEG, 0)
        self.assertAlmostEqual(frame.true_to_grid_azimuth(0.0), -frame.CONVERGENCE_DEG)

    def test_3979_round_trip(self):
        X, Y = frame.local_to_3979(25.0, -40.0); x, y = frame.from_3979(X, Y)
        self.assertLess(math.hypot(x - 25.0, y + 40.0), 1e-3)


class Solar(unittest.TestCase):
    LAT, LON = 49.2655, -123.2535

    def noon(self, date):
        best = max(((sun.solar_position(dt.datetime.fromisoformat(date) + dt.timedelta(minutes=m), self.LAT, self.LON), m) for m in range(18 * 60, 23 * 60)), key=lambda t: t[0][0])
        return best[0]

    def test_noon_elevation_matches_declination(self):
        for date, decl in (("2026-03-20", 0.0), ("2026-06-21", 23.44), ("2026-12-21", -23.44)):
            el, az = self.noon(date)
            self.assertAlmostEqual(el, 90 - self.LAT + decl, delta=0.35, msg=date)
            self.assertAlmostEqual(az, 180.0, delta=0.6, msg=date)

    def test_morning_is_east_afternoon_is_west(self):
        el1, az1 = sun.solar_position(dt.datetime(2026, 6, 21, 16, 0), self.LAT, self.LON)    # 08:00 PST
        el2, az2 = sun.solar_position(dt.datetime(2026, 6, 22, 0, 0), self.LAT, self.LON)     # 16:00 PST
        self.assertTrue(60 < az1 < 120 and 240 < az2 < 300 and el1 > 20 and el2 > 20)

    def test_day_window_lengths(self):
        s = sun.day_samples("2026-06-21", self.LAT, self.LON); w = sun.day_samples("2026-12-21", self.LAT, self.LON)
        self.assertAlmostEqual(len(s) * sun.STEP_MIN / 60, 14.8, delta=0.4)   # sun above 5 degrees
        self.assertAlmostEqual(len(w) * sun.STEP_MIN / 60, 6.7, delta=0.4)
        self.assertTrue(all(e >= sun.ALT_MIN_DEG for _, e, _ in s))


class ShadeMarch(unittest.TestCase):
    """Flat ground at z = 0, 200 x 200 m, 1 m cells; local frame = the grid's own."""
    N = 200

    def grid(self):
        return np.full((self.N, self.N), -1e4, np.float32)

    def pts(self, xs, y=100.5):
        xs = np.asarray(xs, float); return xs, np.full(xs.shape, y), np.zeros(xs.shape)

    def empty(self):
        return (np.full((self.N, self.N), -1e4, np.float32), np.full((self.N, self.N), 1e4, np.float32))

    def test_wall_shadow_length_is_height_over_tan_elevation(self):
        b = self.grid(); b[:, 100:102] = 10.0                                  # wall 10 m high, x in [100, 102), north-south
        el = 30.0; length = 10 / math.tan(math.radians(el))                    # 17.32 m
        px, py, pz = self.pts(np.arange(60.5, 100, 1.0))                       # points west of the wall, sun due east (grid azimuth 90)
        sb, _ = sun.march(px, py, pz, 0.0, float(self.N), 1.0, b, [], el, 90.0)
        d = 100.0 - px                                                         # distance to the wall face
        self.assertTrue(sb[d < length - 1.5].all()); self.assertFalse(sb[d > length + 1.5].any())
        px2, py2, pz2 = self.pts(np.arange(102.5, 140, 1.0))                   # east of the wall: sun side, never shaded
        sb2, _ = sun.march(px2, py2, pz2, 0.0, float(self.N), 1.0, b, [], el, 90.0)
        self.assertFalse(sb2.any())

    def test_azimuth_convention_is_clockwise_from_grid_north(self):
        b = self.grid(); b[100:102, :] = 10.0                                  # rows 100-101 = y in [98, 100): an east-west wall
        px = np.full(30, 100.5); py = np.arange(100.5, 130.5, 1.0); pz = np.zeros(30)   # points north of it
        south, _ = sun.march(px, py, pz, 0.0, float(self.N), 1.0, b, [], 30.0, 180.0)  # sun in the south
        north, _ = sun.march(px, py, pz, 0.0, float(self.N), 1.0, b, [], 30.0, 0.0)    # sun in the north
        self.assertTrue(south[:14].all()); self.assertFalse(north.any())

    def test_light_passes_under_a_raised_crown(self):
        b = self.grid(); top, bot = self.empty(); top[:, 100:110] = 12.0; bot[:, 100:110] = 6.0   # slab between 6 and 12 m
        px, py, pz = self.pts([99.5, 95.5, 80.5, 60.5])
        _, (sc,) = sun.march(px, py, pz, 0.0, float(self.N), 1.0, b, [(top, bot)], 20.0, 90.0)
        # ray height over the slab (x 100..110) = distance * tan 20 deg: at 0.5 m away 0.2-3.8 m (under), at 20 m 7.1-10.7 (inside), at 40 m 14.4+ (over)
        self.assertEqual(list(sc), [False, False, True, False])

    def test_exposure_bounds_are_ordered(self):
        b = self.grid(); b[:, 100:104] = 15.0; ce = self.empty(); cd = self.empty(); cd[0][:, 80:90] = 14.0; cd[1][:, 80:90] = 4.0
        px, py, pz = self.pts(np.arange(40.5, 160, 4.0))
        for date in ("2026-06-21", "2026-12-21"):
            r, meta = sun.exposure(px, py, pz, 0.0, float(self.N), 1.0, b, ce, cd, date, 49.2655, -123.2535, ("05-01", "10-15"), 0.0)
            self.assertTrue((r["allCanopy"] <= r["seasonal"] + 1e-6).all() and (r["seasonal"] <= r["buildingsOnly"] + 1e-6).all())
            self.assertTrue((r["buildingsOnly"] <= meta["windowHours"] + 1e-6).all())
            if not meta["deciduousInLeaf"]:
                np.testing.assert_allclose(r["seasonal"], r["buildingsOnly"])      # no evergreen crown in this fixture
            else:
                np.testing.assert_allclose(r["seasonal"], r["allCanopy"])


class CrownTop(unittest.TestCase):
    """synthetic height raster: the reading inside a radius, and nothing outside it."""
    def test_reads_the_highest_cell_inside_the_radius_only(self):
        import build_site as B
        g = B.Grid(-10, -10, 10, 10, 0.5); nd = np.full((g.ny, g.nx), np.nan, np.float32)
        def put(x, y, v):
            nd[int((g.y1 - y) / g.cell), int((x - g.x0) / g.cell)] = v
        put(0.25, 0.25, 12.0); put(2.25, 0.25, 15.0); put(6.25, 0.25, 30.0)
        self.assertEqual(B.crown_top(nd, g, 0.0, 0.0, 1.5), 12.0)
        self.assertEqual(B.crown_top(nd, g, 0.0, 0.0, 3.0), 15.0)
        self.assertEqual(B.crown_top(nd, g, 0.0, 0.0, 7.0), 30.0)
        self.assertIsNone(B.crown_top(nd, g, -8.0, -8.0, 1.0))


class ModelFiles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(D, "site.json")) as f:
            cls.m = json.load(f)

    def test_binary_sizes_match_the_metadata(self):
        g = self.m["terrain"]["grid"]; self.assertEqual(os.path.getsize(os.path.join(D, g["file"])), g["nx"] * g["ny"] * 2)
        s = self.m["environment"]["sunExposure"]; planes = len(s["days"]) * len(s["variants"])
        self.assertEqual(os.path.getsize(os.path.join(D, s["storage"]["file"])), planes * s["storage"]["planeSize"])
        self.assertEqual(s["storage"]["planeSize"], s["storage"]["lattice"]["nu"] * s["storage"]["lattice"]["nv"])

    def test_three_sections_seven_candidate_pieces(self):
        self.assertEqual([s["id"] for s in self.m["sections"]], ["section.3", "section.4", "section.5"])
        self.assertEqual(len(self.m["layers"]["candidatePlantable"]), 7)
        self.assertEqual(len({c["id"] for c in self.m["layers"]["candidatePlantable"]}), 7)

    def test_candidate_never_overlaps_paths_buildings_or_water(self):
        from shapely.geometry import shape
        from shapely.ops import unary_union
        L = self.m["layers"]; cand = unary_union([shape(c["geometry"]) for c in L["candidatePlantable"]])
        hard = unary_union([shape(h["geometry"]) for h in L["hardscape"]]); bld = unary_union([shape(b["geometry"]) for b in L["buildings"]])
        water = unary_union([shape(f["geometry"]) for f in L["fixedElements"] if f["kind"] == "waterFeature"])
        for other in (hard, bld, water):                                              # coordinates are stored to 1 mm: slivers up to boundary x 0.5 mm
            self.assertLess(cand.intersection(other).area, cand.length * 0.0005)
        lawn = unary_union([shape(s["geometry"]) for s in L["softscape"] if s["type"] == "Lawn"])
        self.assertLess(cand.difference(lawn.buffer(0.002)).area, 0.01)             # every candidate is existing lawn
        self.assertAlmostEqual(cand.area, sum(c["areaM2"] for c in L["candidatePlantable"]), delta=0.05)

    def test_every_evidence_status_is_in_the_vocabulary(self):
        ok = {"measured", "source", "calculated", "estimated", "user_defined", "unknown"}; seen = set()

        def walk(o):
            if isinstance(o, dict):
                if "evidence" in o and isinstance(o["evidence"], dict):
                    seen.add(o["evidence"].get("status"))
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)
        walk(self.m); self.assertTrue(seen <= ok, seen - ok); self.assertIn("unknown", seen)

    def test_unknown_soil_is_null_not_zero(self):
        E = self.m["environment"]
        self.assertIsNone(E["soilMoisture"]["value"]); self.assertIsNone(E["soilPH"]["value"])
        self.assertEqual(E["soilPH"]["evidence"]["status"], "unknown")
        for f in E["soilCharacteristics"]["fields"].values():
            self.assertIsNone(f["value"]); self.assertEqual(f["evidence"]["status"], "unknown")
        for k in ("plantingBeds", "environmentalCells", "bedEnvironmentOverlay", "plantingMix", "plantInstances"):
            self.assertIsNone(self.m["futureLayers"][k])

    def test_trees_carry_their_own_evidence(self):
        for t in self.m["layers"]["existingTrees"]:
            for k in ("heightM", "crownRadiusM", "crownBaseM"):
                d = t[k]; self.assertIn(d["evidence"]["status"], ("measured", "calculated", "estimated", "unknown"))
                self.assertEqual(d["value"] is None, d["evidence"]["status"] == "unknown", (t["id"], k))
            self.assertIsNone(t["rootZone"]["value"])

    def test_terrain_is_real_and_matches_tree_ground_levels(self):
        g = self.m["terrain"]["grid"]; z = np.fromfile(os.path.join(D, g["file"]), "<i2").reshape(g["ny"], g["nx"]) * g["zScale"] + g["zOffsetM"]
        st = self.m["terrain"]["statsInContext"]; self.assertTrue(80 < st["minM"] < st["maxM"] < 100)
        self.assertGreater(float(z.std()), 0.3)                                          # not a flat placeholder
        for t in self.m["layers"]["existingTrees"][::7]:                                  # registration of the shipped grid
            x, y = t["geometry"]["coordinates"]; fx = (x - g["x0"]) / g["cellM"] - 0.5; fy = (y - g["y0"]) / g["cellM"] - 0.5
            ix, iy = int(fx), int(fy); tx, ty = fx - ix, fy - iy
            zz = (z[iy, ix] * (1 - tx) + z[iy, ix + 1] * tx) * (1 - ty) + (z[iy + 1, ix] * (1 - tx) + z[iy + 1, ix + 1] * tx) * ty
            self.assertAlmostEqual(zz, t["groundZ"], delta=0.02)

    def test_sun_planes_are_ordered_and_bounded(self):
        s = self.m["environment"]["sunExposure"]; n = s["storage"]["planeSize"]
        raw = np.fromfile(os.path.join(D, s["storage"]["file"]), np.uint8).reshape(-1, n).astype(float)
        for d in s["days"]:
            b, se, a = (raw[d["planes"][k]] for k in ("buildingsOnly", "seasonal", "allCanopy")); ok = b != 255
            self.assertTrue((a[ok] <= se[ok]).all() and (se[ok] <= b[ok]).all())
            self.assertLessEqual(b[ok].max() / 10, d["windowHours"] + 1e-6)
            self.assertGreater(ok.mean(), 0.6)

    def test_terrain_names_its_survey_and_agrees_with_the_independent_one(self):
        t = self.m["terrain"]; ids = {s["id"] for s in self.m["sources"]}
        self.assertIn(t["survey"]["sourceId"], ids); self.assertEqual(t["survey"]["sourceId"], t["evidence"]["sourceId"])
        self.assertEqual(t["grid"]["cellM"], t["evidence"]["resolutionM"])
        with open(os.path.join(D, "build_report.json")) as f:
            rep = json.load(f)
        if t["survey"]["sourceId"] == "cov-lidar-2022":
            c = rep["elevationCheck"]
            self.assertLess(abs(c["hardscape"]["medianM"]), 0.03)          # datum shift: paving did not move between 2016 and 2022
            self.assertLess(abs(c["candidateLawns"]["medianM"]), 0.06)
            self.assertGreaterEqual(c["groundReturns"]["candidateLawnsPct"], 99.0)   # no interpolated ground on the lawns

    def test_a_replaced_tree_height_keeps_the_record_and_is_lower(self):
        n = 0
        for tr in self.m["layers"]["existingTrees"]:
            ev = tr["heightM"]["evidence"]; chk = tr["heightCheck"]
            self.assertIn(chk["result"], ("agrees", "recordAboveLidar", "lidarAboveRecord", "noVegetationReturn", "noRecord"))
            self.assertEqual("replaces" in ev, chk["result"] == "recordAboveLidar", tr["id"])
            if "replaces" in ev:
                n += 1
                self.assertEqual(ev["status"], "calculated"); self.assertEqual(ev["replaces"]["sourceId"], "ubc-trees")
                self.assertGreater(ev["replaces"]["value"] - tr["heightM"]["value"], 2.0 - 0.06)
                self.assertAlmostEqual(tr["heightM"]["value"], chk["topInCrownM"], delta=0.06)
            if chk["result"] == "noRecord":
                self.assertIn(ev["status"], ("estimated", "unknown"))
        self.assertEqual(n, sum(1 for tr in self.m["layers"]["existingTrees"] if tr["heightM"]["evidence"]["status"] == "calculated"))

    def test_no_private_material_in_the_published_data(self):
        with open(os.path.join(D, "site.json")) as f:
            txt = f.read()
        for word in ("private-references", "Generative Planting at Scale", "approved_style"):
            self.assertNotIn(word, txt)


if __name__ == "__main__":
    unittest.main()
