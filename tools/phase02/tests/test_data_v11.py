"""Site data version 1.1 (corrected plantable framework) against version 1.0 (the Phase 01 record).

    .venv/bin/python -m unittest discover -s tools/phase02/tests -v

What must hold:
- only the candidatePlantable layer and the version records differ between the two site models;
- every central lawn panel is in the framework, whole, up to its paving edge; nothing is on paving;
- every 1.0 piece lies inside the 1.1 piece of the same id (designs drawn on 1.0 stay inside the framework);
- the two triangles at the diagonal path and the strips at the cairn, which 1.0 dropped, are plantable in 1.1;
- the seam rule itself (build_site.seam_zones) on a synthetic pair of sections.
The synthetic fixture is geometry made for the test; it is never written into data/.
"""
import hashlib, json, os, sys, unittest

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
sys.path.insert(0, os.path.join(ROOT, "tools", "main_mall"))
from shapely.geometry import shape, Point, Polygon, box  # noqa: E402
from shapely.ops import unary_union  # noqa: E402

D10 = os.path.join(ROOT, "data", "main-mall"); D11 = os.path.join(D10, "v1.1")


def read(path, mode="r"):
    with open(path, mode) as f:
        return f.read()


def uv(m, x, y):
    a = m["georef"]["mallAxis"]; x -= a["origin"][0]; y -= a["origin"][1]
    return x * a["dir"][0] + y * a["dir"][1], -x * a["dir"][1] + y * a["dir"][0]


def xy(m, u, v):
    a = m["georef"]["mallAxis"]
    return a["origin"][0] + u * a["dir"][0] - v * a["dir"][1], a["origin"][1] + u * a["dir"][1] + v * a["dir"][0]


class DataV11(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.a = json.loads(read(os.path.join(D10, "site.json"))); cls.b = json.loads(read(os.path.join(D11, "site.json")))
        cls.ca = {c["id"]: shape(c["geometry"]) for c in cls.a["layers"]["candidatePlantable"]}
        cls.cb = {c["id"]: shape(c["geometry"]) for c in cls.b["layers"]["candidatePlantable"]}
        L = cls.b["layers"]
        cls.hard = unary_union([shape(h["geometry"]) for h in L["hardscape"]])
        soft = {s["id"]: shape(s["geometry"]) for s in L["softscape"]}
        cls.lawns = {p["id"]: soft[p["softscapeId"]] for p in L["lawnParcels"]}
        cls.net = unary_union(list(cls.lawns.values())).difference(cls.hard)

    def test_version_record(self):
        s = self.b["site"]
        self.assertEqual(s["dataVersion"], "1.1.0"); self.assertNotIn("dataVersion", self.a["site"])
        self.assertEqual(s["plantableFramework"]["rule"], 2)
        self.assertEqual(s["supersedes"][0]["geometryVersion"], self.a["site"]["geometryVersion"])
        self.assertEqual(s["supersedes"][0]["dataVersion"], "1.0.0")
        self.assertNotEqual(s["geometryVersion"], self.a["site"]["geometryVersion"])
        self.assertTrue(os.path.exists(os.path.join(D11, s["supersedes"][0]["file"])))

    def test_only_the_candidate_layer_changed(self):
        a, b = self.a, self.b
        for k in ("schema", "schemaVersion", "georef", "sources", "climate", "sections", "overrides", "futureLayers"):
            self.assertEqual(a[k], b[k], k)
        for k in a["layers"]:
            if k != "candidatePlantable":
                self.assertEqual(a["layers"][k], b["layers"][k], k)
        strip = lambda env: json.loads(json.dumps(env).replace(a["site"]["geometryVersion"], "G").replace(b["site"]["geometryVersion"], "G").replace('"../sun.bin"', '"sun.bin"'))
        self.assertEqual(strip(a["environment"]), strip(b["environment"]))
        ta = dict(a["terrain"], grid=dict(a["terrain"]["grid"], file="x")); tb = dict(b["terrain"], grid=dict(b["terrain"]["grid"], file="x"))
        self.assertEqual(ta, tb)
        self.assertEqual(a["site"]["terrainVersion"], b["site"]["terrainVersion"])
        self.assertEqual(a["environment"]["sunExposure"]["analysisVersion"], b["environment"]["sunExposure"]["analysisVersion"])

    def test_binaries_are_the_phase_01_files(self):
        g = self.b["terrain"]["grid"]; s = self.b["environment"]["sunExposure"]["storage"]
        for f, ref in ((g["file"], "terrain.bin"), (s["file"], "sun.bin")):
            p = os.path.normpath(os.path.join(D11, f))
            self.assertEqual(p, os.path.join(D10, ref)); self.assertTrue(os.path.exists(p))
        self.assertEqual(hashlib.sha256(read(os.path.join(D10, "terrain.bin"), "rb")).hexdigest()[:16], self.b["site"]["terrainVersion"])
        self.assertEqual(sorted(os.listdir(D11)), ["build_report.json", "site.json"])

    def test_same_ids_sections_and_lawns(self):
        key = lambda m: [(c["id"], c["lawnId"], c["softscapeId"], c["sectionId"]) for c in m["layers"]["candidatePlantable"]]
        self.assertEqual(key(self.a), key(self.b)); self.assertEqual(len(self.cb), 7)

    def test_every_old_piece_lies_inside_the_new_piece_of_the_same_id(self):
        for cid, g in self.ca.items():
            self.assertLess(g.difference(self.cb[cid].buffer(0.002)).area, 1e-6, cid)
            self.assertGreaterEqual(self.cb[cid].area, g.area - 1e-6, cid)

    def test_whole_central_lawn_is_in_the_framework_and_nothing_else(self):
        cand = unary_union(list(self.cb.values()))
        self.assertLess(self.net.difference(cand.buffer(0.002)).area, 0.01)        # no lawn left out
        self.assertLess(cand.difference(self.net.buffer(0.002)).area, 0.01)        # nothing that is not central lawn
        self.assertAlmostEqual(cand.area, self.net.area, delta=0.05)
        self.assertAlmostEqual(sum(g.area for g in self.cb.values()), cand.area, delta=0.01)   # pieces do not overlap
        for p in self.b["layers"]["lawnParcels"]:                                  # each panel = its pieces
            pieces = [self.cb[c["id"]] for c in self.b["layers"]["candidatePlantable"] if c["lawnId"] == p["id"]]
            self.assertAlmostEqual(sum(g.area for g in pieces), p["netAreaM2"], delta=0.01, msg=p["id"])

    def test_real_paving_edges_are_kept(self):
        cand = unary_union(list(self.cb.values()))
        self.assertLess(cand.intersection(self.hard).area, cand.length * 0.0005)   # coordinates are stored to 1 mm
        bld = unary_union([shape(x["geometry"]) for x in self.b["layers"]["buildings"]])
        self.assertLess(cand.intersection(bld).area, 1e-6)
        # the diagonal path between lawn 05 and lawn 06 is still 3 m of paving: mid-path points are never plantable
        for u, v in ((137.5, 0.0), (134.2, -4.0), (141.0, 4.0)):
            p = Point(*xy(self.b, u, v)); self.assertTrue(self.hard.contains(p), (u, v)); self.assertFalse(cand.contains(p), (u, v))
        self.assertAlmostEqual(self.cb["cp.mm.05"].distance(self.cb["cp.mm.06"]), 3.0, delta=0.05)
        # the cairn octagon stays a hole
        self.assertFalse(cand.contains(Point(*xy(self.b, 62.76, 0.0))))

    def test_the_dropped_triangles_and_strips_are_plantable_now(self):
        pts = {"triangle of lawn 05 at the diagonal path": ((138.5, 5.5), "cp.mm.05"), "triangle of lawn 06 at the diagonal path": ((136.0, -5.5), "cp.mm.06"),
               "strip at the cairn, +v side, S3 half": ((62.5, 5.0), "cp.mm.03a"), "strip at the cairn, +v side, S4 half": ((63.0, 5.0), "cp.mm.03b"), "strip at the cairn, -v side": ((62.5, -5.0), "cp.mm.03a")}
        old = unary_union(list(self.ca.values()))
        for name, ((u, v), cid) in pts.items():
            p = Point(*xy(self.b, u, v))
            self.assertFalse(old.contains(p), name + ": was plantable in 1.0?"); self.assertTrue(self.cb[cid].contains(p), name)

    def test_areas(self):
        A = {c["id"]: c["areaM2"] for c in self.b["layers"]["candidatePlantable"]}
        for cid in ("cp.mm.01", "cp.mm.02", "cp.mm.04"):                           # untouched pieces
            self.assertAlmostEqual(A[cid], self.ca[cid].area, delta=0.01, msg=cid)
        self.assertAlmostEqual(A["cp.mm.05"] - self.ca["cp.mm.05"].area, 18.59, delta=0.02)
        self.assertAlmostEqual(A["cp.mm.06"] - self.ca["cp.mm.06"].area, 18.21, delta=0.02)
        self.assertAlmostEqual(A["cp.mm.03a"] + A["cp.mm.03b"] - self.ca["cp.mm.03a"].area - self.ca["cp.mm.03b"].area, 6.96, delta=0.02)
        self.assertAlmostEqual(sum(A.values()) - sum(g.area for g in self.ca.values()), 43.76, delta=0.03)
        rep = json.loads(read(os.path.join(D11, "build_report.json")))["candidate"]
        self.assertAlmostEqual(rep["lawnOutsideSectionLimitsM2"], 0.0, delta=0.01); self.assertAlmostEqual(rep["overlapBetweenPiecesM2"], 0.0, delta=0.01)

    def test_lawn_03_is_divided_on_the_centre_line_of_the_gap(self):
        s3 = shape(self.b["sections"][0]["geometry"]); s4 = shape(self.b["sections"][1]["geometry"])
        um = (max(uv(self.b, x, y)[0] for x, y in s3.exterior.coords) + min(uv(self.b, x, y)[0] for x, y in s4.exterior.coords)) / 2
        ua = max(uv(self.b, x, y)[0] for x, y in self.cb["cp.mm.03a"].exterior.coords); ub = min(uv(self.b, x, y)[0] for x, y in self.cb["cp.mm.03b"].exterior.coords)
        self.assertAlmostEqual(ua, um, delta=0.01); self.assertAlmostEqual(ub, um, delta=0.01)
        self.assertLess(self.cb["cp.mm.03a"].distance(self.cb["cp.mm.03b"]), 0.002)


class SeamRule(unittest.TestCase):
    """seam_zones on a synthetic mall: two sections with a diagonal gap between them."""
    def setUp(self):
        import build_site as B
        self.B = B
        self.sec = {"1": Polygon([(0, -5), (40, -5), (50, 5), (0, 5)]), "2": Polygon([(44, -5), (100, -5), (100, 5), (54, 5)])}

    def test_zones_tile_the_plane_and_hold_their_sections(self):
        zones, seams = self.B.seam_zones(self.sec, ["1", "2"])
        self.assertAlmostEqual(zones["1"].intersection(zones["2"]).area, 0.0, places=6)
        self.assertAlmostEqual(zones["1"].union(zones["2"]).area, 4000.0 * 4000.0, delta=1.0)
        for n in ("1", "2"):
            self.assertLess(self.sec[n].difference(zones[n]).area, 1e-9)
        self.assertEqual(seams[0]["bottom"], (42.0, -5.0)); self.assertEqual(seams[0]["top"], (52.0, 5.0))

    def test_a_lawn_is_never_cut_by_a_seam_it_does_not_reach_and_never_loses_area(self):
        B = self.B; axis = B.Axis(0, 0, 1, 0)                                      # uv = xy
        lawn_a = Polygon([(10, -7), (39.0, -7), (52.0, 7), (10, 7)])               # ends on a diagonal path edge: beyond the official outline, short of the seam centre line
        lawn_b = Polygon([(44.5, -7), (90, -7), (90, 7), (58.0, 7)])
        lawn_c = box(92, -3, 98, 3)
        paving = box(94, -1, 96, 1)                                                # an island inside lawn c
        for rule, expect_lost in ((1, True), (2, False)):
            parcels, cands, info = B.plantable_framework(rule, [(g, {"OBJECTID": i}) for i, g in enumerate((lawn_a, lawn_b, lawn_c))], axis, self.sec, ["1", "2"], paving)
            total = sum(g.area for g, r in cands); net = lawn_a.area + lawn_b.area + lawn_c.area - paving.area
            if expect_lost:
                self.assertLess(total, net - 5)                                    # rule 1 reproduces the loss
            else:
                self.assertAlmostEqual(total, net, delta=0.01)
                self.assertEqual([r["sectionId"] for g, r in cands], ["section.1", "section.2", "section.2"])
                self.assertEqual([r["id"] for g, r in cands], ["cp.mm.01", "cp.mm.02", "cp.mm.03"])
                self.assertLess(unary_union([g for g, r in cands]).intersection(paving).area, 1e-6)

    def test_a_lawn_crossed_by_a_seam_is_divided_on_it_without_a_gap(self):
        B = self.B; axis = B.Axis(0, 0, 1, 0)
        sec = {"1": box(0, -5, 40, 5), "2": box(41, -5, 80, 5)}
        lawn = box(30, -6, 50, 6)
        parcels, cands, info = B.plantable_framework(2, [(lawn, {"OBJECTID": 1})], axis, sec, ["1", "2"], Polygon())
        self.assertEqual([r["id"] for g, r in cands], ["cp.mm.01a", "cp.mm.01b"])
        self.assertAlmostEqual(cands[0][0].area, 10.5 * 12, delta=0.01); self.assertAlmostEqual(cands[1][0].area, 9.5 * 12, delta=0.01)
        self.assertAlmostEqual(cands[0][0].bounds[2], 40.5, delta=0.002)
        # a sliver under 1 m2 on the far side of a seam joins the main part instead of becoming a piece or being dropped
        parcels, cands, info = B.plantable_framework(2, [(box(30, -6, 40.55, 6), {"OBJECTID": 1})], axis, sec, ["1", "2"], Polygon())
        self.assertEqual([r["id"] for g, r in cands], ["cp.mm.01"]); self.assertAlmostEqual(cands[0][0].area, 10.55 * 12, delta=0.01)


if __name__ == "__main__":
    unittest.main()
