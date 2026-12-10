// Phase 02 tests of the design modules (src/design/*), run in a browser. No interface is involved here;
// the interface is tested with real mouse input by tools/phase02/e2e.py.
//   F. synthetic fixture: an axis-aligned frame (u = x, v = y) with two lawn pieces, a path between them and a
//      slanted lawn edge. Every expected area below was worked out by hand. It is not UBC data.
//   M. the real Main Mall dataset.
// Gates: A = environmental cells and condition input, B = planting bed tools, C = spatial overlay,
//        D = site data 1.1 (corrected plantable framework) against 1.0, and designs made on 1.0.
import { SiteModel } from '../src/site/model.js';
import { DesignWorkspace, DESIGN_SCHEMA, SOIL_INPUTS } from '../src/design/workspace.js';
import { binOf, classify, normalizeRule, ruleKey, cellId } from '../src/design/cells.js';
import { TOOL_SCHEMAS, proposalJSON } from '../src/design/beds.js';
import { readConditionsCsv, readConditionsGeoJson, readBedsGeoJson, lonLatToUtm10, normalCrs } from '../src/design/importers.js';
import * as G from '../src/design/geomops.js';

const results = [];
const T = (gate, name, fn) => { const t0 = performance.now(); try { const d = fn(); results.push({ gate, name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d), ms: Math.round(performance.now() - t0) }); } catch (e) { results.push({ gate, name, ok: false, detail: String(e.stack || e).slice(0, 500), ms: Math.round(performance.now() - t0) }); } };
const near = (a, b, tol, what = '') => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${what} expected ${b} +/- ${tol}, got ${a}`); };
const eq = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };
const throws = (fn, code, what = '') => { try { fn(); } catch (e) { if (code && e.code !== code) throw new Error(`${what} expected error ${code}, got ${e.code}: ${e.message}`); return e; } throw new Error(what + ' expected an error' + (code ? ' ' + code : '')); };
const rect = (x0, y0, x1, y1) => ({ type: 'Polygon', coordinates: [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]] });
const ring = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), size: () => m.size }; };
const REC = {};
const REF_UTM = [[-123.2534605, 49.26548431, 481559.9999, 5456999.9999], [-123.25, 49.266, 481811.9508, 5457056.4912], [-123.256, 49.263, 481374.309, 5456724.4411], [-123.0, 49.0, 500000.0, 5427455.7811], [-121.5, 50.5, 606379.2869, 5595299.9947], [-125.9, 48.2, 284520.6648, 5342596.6559]];

// ---------------------------------------------------------------- F. fixture
// frame: u = x, v = y. Lattice 20 x 20 cells from (-10, -10). Summer sun: 4 h where x < 0, 8 h where x >= 0. Winter: 2 h where y < 0, 7 h where y >= 0.
// cp.fx.a: (-8,-4) (3,-4) (3.5,4) (-8,4): right edge slanted, area 8 * (11 + 11.5) / 2 = 90.   cp.fx.b: [6,9] x [-4,4], area 24.   A path lies between them.
function fixture() {
  const nx = 30, ny = 30, x0 = -15, y0 = -15, z = new Int16Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) z[j * nx + i] = Math.round((10 + 0.02 * (x0 + i + 0.5)) * 1000);
  const nu = 20, nv = 20, n = nu * nv, sun = new Uint8Array(6 * n);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const x = -10 + i + 0.5, y = -10 + j + 0.5, k = j * nu + i; sun[k] = 120; sun[n + k] = x < 0 ? 40 : 80; sun[2 * n + k] = x < 0 ? 30 : 60; sun[3 * n + k] = 60; sun[4 * n + k] = y < 0 ? 20 : 70; sun[5 * n + k] = 10; }
  const ev = { status: 'source', sourceId: 'fixture' }, cal = { status: 'calculated' }, unk = { status: 'unknown' };
  const A = { type: 'Polygon', coordinates: [[[-8, -4], [3, -4], [3.5, 4], [-8, 4], [-8, -4]]] }, P = { type: 'Polygon', coordinates: [[[3, -4], [6, -4], [6, 4], [3.5, 4], [3, -4]]] };
  const doc = {
    schema: 'generative-planting/site-model', schemaVersion: '0.2.0', site: { id: 'fixture', name: 'Fixture', geometryVersion: 'fx', terrainVersion: 'fx' },
    georef: { crs: 'none', origin: [0, 0], mallAxis: { origin: [0, 0], dir: [1, 0], bearingGridDeg: 90 }, contextExtent: { uv: [-10, -10, 10, 10] }, originLonLat: [-123, 49], pointScaleFactor: 1, meridianConvergenceDeg: 0 },
    sections: [{ id: 'section.1', name: 'Section 1', geometry: rect(-9, -5, 9.5, 5) }],
    layers: {
      buildings: [], hardscape: [{ id: 'hs.1', type: 'Pedestrian', geometry: P }], softscape: [{ id: 'ss.1', type: 'Lawn', geometry: rect(-8, -4, 9, 4) }],
      existingTrees: [{ id: 'tree.1', geometry: { type: 'Point', coordinates: [-7, 3] }, present: true, groundZ: 10, heightM: { value: 8, evidence: { status: 'measured' } }, crownRadiusM: { value: 1.2, evidence: { status: 'measured' } }, crownBaseM: { value: 2, evidence: { status: 'measured' } }, leafHabit: { value: 'deciduous' }, form: 'broadleaf' }],
      fixedElements: [], lawnParcels: [{ id: 'lawn.1' }, { id: 'lawn.2' }],
      candidatePlantable: [{ id: 'cp.fx.a', lawnId: 'lawn.1', sectionId: 'section.1', geometry: A, areaM2: 90 }, { id: 'cp.fx.b', lawnId: 'lawn.2', sectionId: 'section.1', geometry: rect(6, -4, 9, 4), areaM2: 24 }],
    },
    terrain: { grid: { file: '', nx, ny, x0, y0, cellM: 1, zOffsetM: 0, zScale: 0.001 }, verticalDatum: 'FIXTURE', evidence: ev, statsInContext: { meanM: 10 } },
    environment: {
      slope: { aspectNullBelowPercent: 0.5, evidence: cal },
      sunExposure: { storage: { file: '', scale: 0.1, nodata: 255, planeSize: n, lattice: { u0: -10, v0: -10, cellM: 1, nu, nv } }, defaultVariant: 'seasonal', variants: { buildingsOnly: 'buildings only', seasonal: 'seasonal', allCanopy: 'all canopy' },
        days: [{ id: 'summer-solstice', date: '2026-06-21', windowHours: 14, windowLocalStandardTime: ['05:00', '19:00'], planes: { buildingsOnly: 0, seasonal: 1, allCanopy: 2 } }, { id: 'winter-solstice', date: '2026-12-21', windowHours: 7, windowLocalStandardTime: ['09:00', '16:00'], planes: { buildingsOnly: 3, seasonal: 4, allCanopy: 5 } }], evidence: cal, analysisVersion: 'fx' },
      soilMoisture: { unit: 'class', value: null, evidence: unk }, soilPH: { unit: 'pH', value: null, evidence: unk },
      soilCharacteristics: { fields: Object.fromEntries(['texture', 'effectiveDepthM', 'drainage', 'compaction', 'organicMatterPct'].map((k) => [k, { value: null, unit: '', evidence: unk }])) },
      proximity: { evidence: cal },
    },
    overrides: [],
  };
  return new SiteModel(doc, z.buffer, sun.buffer);
}
const fresh = (model = fixture(), opts = {}) => new DesignWorkspace(model, { today: '2026-11-28', clock: () => '2026-11-28T12:00:00Z', ...opts });
const obs = (extra = {}) => ({ kind: 'observation', date: '2026-11-20', ...extra });

// ================================================================ geometry kernel (used by all three gates)
T('B', 'kernel: boolean operations give hand-computed areas, holes and separate parts', () => {
  const a = [[G.closeRing(ring(0, 0, 4, 4))]], b = [[G.closeRing(ring(2, 2, 6, 6))]], h = [[G.closeRing(ring(1, 1, 2, 2))]];
  near(G.areaMP(G.union(a, b)), 28, 1e-9, 'union'); near(G.areaMP(G.intersection(a, b)), 4, 1e-9, 'intersection'); near(G.areaMP(G.difference(a, b)), 12, 1e-9, 'difference');
  const d = G.difference(a, h); eq([d.length, d[0].length], [1, 2], 'a square with a hole is one polygon with two rings'); near(G.areaMP(d), 15, 1e-9, 'area with hole');
  const two = G.difference(a, [[G.closeRing(ring(1.5, -1, 2.5, 5))]]); eq(two.length, 2, 'a strip cut through leaves two parts'); near(G.areaMP(two), 12, 1e-9);
  eq(G.intersection(a, [[G.closeRing(ring(4, 0, 6, 4))]]).length, 0, 'polygons that only share an edge have no area in common');
  eq(G.intersection(a, [[G.closeRing(ring(4, 4, 6, 6))]]).length, 0, 'polygons that only share a corner have no area in common');
  eq(G.union(a, [[G.closeRing(ring(4, 0, 6, 4))]]).length, 1, 'edge-sharing polygons unite into one');
  eq(G.union(a, [[G.closeRing(ring(4, 4, 6, 6))]]).length, 2, 'corner-sharing polygons stay two parts');
});
T('B', 'kernel: validation names what is wrong (not closed, too few corners, crossing outline, no area, hole outside, non-numeric)', () => {
  const code = (mp) => G.validateMP(mp).errors.map((e) => e.code);
  eq(code([[[[0, 0], [1, 0], [1, 1], [0, 1]]]]), ['NOT_CLOSED']); eq(code([[[[0, 0], [1, 0], [0, 0]]]]), ['TOO_FEW_VERTICES']);
  eq(code([[[[0, 0], [4, 4], [4, 0], [0, 4], [0, 0]]]]), ['SELF_INTERSECTION']); eq(code([[[[0, 0], [1, 1], [2, 2], [0, 0]]]]), ['ZERO_AREA']);
  eq(code([[G.closeRing(ring(0, 0, 4, 4)), G.closeRing(ring(5, 5, 6, 6))]]), ['HOLE_OUTSIDE']); eq(code([[[[0, 0], [1, NaN], [1, 1], [0, 0]]]]), ['NON_FINITE']); eq(code([]), ['EMPTY']);
  yes(G.validateMP([[G.closeRing(ring(0, 0, 4, 4)), G.closeRing(ring(1, 1, 2, 2))]]).ok, 'a valid polygon with a hole passes');
  eq(G.ringSelfIntersections([[0, 0], [4, 4], [4, 0], [0, 4], [0, 0]]), [[2, 2]], 'the crossing point of a bow tie');
});
T('B', 'kernel: stroke and offset buffers against their analytic areas; freehand trace becomes an editable ring', () => {
  const r = 1, L = 10, s = G.strokeMP([[0, 0], [5, 0], [10, 0]], r); near(G.areaMP(s), 2 * r * L + Math.PI * r * r, 0.012 * (2 * r * L + Math.PI), 'capsule 10 m long, radius 1 (round ends are 24-gons, drawn inside the circle)');
  near(G.areaMP(G.strokeMP([[3, 3]], 0.5)), Math.PI * 0.25, 0.012 * Math.PI * 0.25, 'a single dab is a disc');
  const b = [[G.closeRing(ring(0, 0, 4, 2))]]; near(G.areaMP(G.bufferMP(b, 0.5)), 8 + 12 * 0.5 + Math.PI * 0.25, 0.012, 'grow by 0.5 m: area + perimeter * d + pi d^2 (round corners are 24-gons drawn inside the circle)');
  near(G.areaMP(G.bufferMP(b, -0.5)), 3 * 1, 1e-6, 'shrink by 0.5 m leaves 3 x 1'); eq(G.bufferMP(b, -1.2).length, 0, 'shrinking past the half width leaves nothing');
  const pts = []; for (let i = 0; i < 180; i++) { const t = (i / 180) * 2 * Math.PI; pts.push([5 * Math.cos(t) + 0.03 * Math.sin(37 * t), 5 * Math.sin(t) + 0.03 * Math.cos(41 * t)]); }
  const fr = G.freehandRing(pts, { toleranceM: 0.15, smooth: 4 }); yes(G.validateMP([[fr]]).ok, 'the ring is valid'); yes(fr.length < 120 && fr.length > 12, 'simplified to an editable number of corners: ' + fr.length);
  near(Math.abs(G.ringArea(fr)), Math.PI * 25, 0.03 * Math.PI * 25, 'area of a hand-drawn circle of radius 5 within 3 %'); eq(G.freehandRing([[0, 0], [0.01, 0]], {}), null, 'a click is not an outline');
  const sp = G.splitByLine([[G.closeRing(ring(0, 0, 4, 2))]], [1, -5], [1, 5]); eq(sp.map((m) => Math.round(G.areaMP(m) * 1e6) / 1e6).sort(), [2, 6], 'a 4 x 2 rectangle cut at x = 1');
  const lp = G.labelPoint([G.closeRing([[0, 0], [10, 0], [10, 1], [1, 1], [1, 10], [0, 10]])]); yes(G.pointInMP([[G.closeRing([[0, 0], [10, 0], [10, 1], [1, 1], [1, 10], [0, 10]])]], lp[0], lp[1]) && lp[2] > 0.3, 'the label point of an L shape lies inside it, clear of the edge');
});

// ================================================================ A · cells and condition input
const FX = fixture(), W = fresh(FX);
T('A', 'fixture grid: same lattice as the sun analysis, stable ids, edge cells keep their clipped polygon and area', () => {
  const g = W.grid; eq([g.spec.u0, g.spec.v0, g.spec.nu, g.spec.nv, g.spec.cellM], [-10, -10, 20, 20, 1]);
  near(sum(g.list, (c) => c.areaM2), 114, 1e-9, 'cells add up to both lawn pieces (90 + 24)'); eq(g.byFramework.get('cp.fx.b').length, 24);
  const c = g.cells.get(cellId(13, 6)); // u 3..4, v -4..-3: cut by the slanted edge x = 3 + (y + 4) / 16
  near(c.areaM2, (0 + 1 / 16) / 2, 1e-9, 'a sliver cell at the slanted edge: triangle of 1/32 m2'); near(c.coverage, 1 / 32, 1e-9); yes(c.sampleMethod.startsWith('representative point'), 'its centre is on the path, so it is sampled inside its plantable part');
  yes(G.pointInMP(c.mpUV, ...FX.uv(c.sample[0], c.sample[1])), 'sample point inside the cell part'); eq(g.cells.has(cellId(14, 10)), false, 'no cell on the path');
  eq(g.at(-2.5, 1.5).id, cellId(7, 11)); eq(g.at(4.5, 0), null, 'a point on the path has no cell'); eq(g.indexAt(50, 0), null);
  const full = g.cells.get(cellId(7, 11)); near(full.areaM2, 1, 1e-12); eq(full.sampleMethod, 'cell centre'); eq(full.centre, [-2.5, 1.5]);
});
T('A', 'fixture: cells read the site model at their sample point (same numbers as querySiteAt), unknown soil stays null', () => {
  const cells = W.getCells('all');
  for (const c of cells) { const q = FX.querySiteAt(c.samplePoint[0], c.samplePoint[1], { day: 'summer-solstice', variant: 'seasonal' });
    eq([c.conditions.elevation.value, c.conditions.slope.value, c.conditions.sunExposure.value, c.conditions.proximity.path.value, c.conditions.proximity.treeCrown.value], [q.elevation.value, q.slope.value, q.sunExposure.value, q.proximity.path.value, q.proximity.treeCrown.value], c.cellId);
    eq([c.conditions.soilMoisture.value, c.conditions.soilPH.value, c.conditions.soilCharacteristics.texture.value, c.conditions.soilMoisture.evidence.status], [null, null, null, 'unknown'], c.cellId + ' soil'); }
  const j = JSON.stringify(W.getCells('all', { compact: true })); yes(!j.includes('NaN') && !j.includes('Infinity'), 'JSON has no NaN'); yes(j.includes('"soilPH":null') && !/"soilPH":0[,}]/.test(j), 'unknown is null, never 0');
  eq(W.coverage('all').layers.soilPH.knownFraction, 0); eq(W.getCells(['cp.fx.b']).length, 24);
});
T('A', 'rule: a value equal to a limit belongs to the upper group; missing values form their own group; the class key is canonical', () => {
  const ax = { field: 'sunExposure', breaks: [6] };
  eq([binOf(ax, 5.999).key, binOf(ax, 6).key, binOf(ax, 6.0001).key, binOf(ax, 0).key, binOf(ax, null).key, binOf(ax, NaN).key, binOf(ax, undefined).key], ['b0', 'b1', 'b1', 'b0', 'unknown', 'unknown', 'unknown']);
  eq([binOf(ax, 5).label, binOf(ax, 6).label, binOf(ax, null).label], ['Sun < 6 h', 'Sun ≥ 6 h', 'Sun unknown']);
  const ph = { field: 'soilPH', breaks: [6, 7] }; eq([5.9, 6, 6.99, 7, 14].map((v) => binOf(ph, v).label), ['pH < 6', 'pH 6 – < 7', 'pH 6 – < 7', 'pH ≥ 7', 'pH ≥ 7']);
  eq([binOf({ field: 'soilMoisture' }, 'Wet').key, binOf({ field: 'soilMoisture' }, '').key, binOf({ field: 'soilMoisture' }, null).label], ['wet', 'unknown', 'Moisture unknown']);
  const r = normalizeRule({ axes: [{ field: 'sunExposure', breaks: [8, 4, 4] }, { field: 'soilMoisture' }] }); eq(r.axes[0].breaks, [4, 8], 'limits are sorted and unique'); eq([r.day, r.variant], ['summer-solstice', 'seasonal']);
  eq(classify(r, (f) => ({ sunExposure: 4, soilMoisture: null }[f])).key, 'sunExposure:b1|soilMoisture:unknown');
  yes(ruleKey(r) === ruleKey({ axes: [{ field: 'sunExposure', breaks: [4, 8] }, { field: 'soilMoisture' }] }) && ruleKey(r) !== ruleKey({ axes: [{ field: 'sunExposure', breaks: [4, 9] }, { field: 'soilMoisture' }] }), 'the same rule has the same identity');
  throws(() => normalizeRule({ axes: [] })); throws(() => normalizeRule({ axes: [{ field: 'colour' }] })); throws(() => normalizeRule({ axes: [{ field: 'soilPH', breaks: [15] }] })); throws(() => normalizeRule({ axes: [{ field: 'slope' }, { field: 'slope' }] }));
});
T('A', 'fixture classes: default rule gives two sun classes with exact areas; numbers do not depend on the working extent', () => {
  const lg = W.getClassLegend('all'); eq(lg.classes.map((c) => [c.classId, c.label]), [['01', 'Sun < 6 h'], ['02', 'Sun ≥ 6 h']]);
  near(lg.classes[0].areaM2, 64, 1e-6, 'x < 0: 8 x 8'); near(lg.classes[1].areaM2, 50, 1e-6, 'x >= 0: 26 in piece a + 24 in piece b'); yes(lg.partial, 'soil is unknown, so this is a partial classification');
  eq(lg.soilNotInRule.soilMoisture.knownFraction, 0);
  const b = W.getClassLegend(['cp.fx.b']); eq(b.classes.map((c) => [c.classId, c.present, c.areaM2]), [['01', false, 0], ['02', true, 24]], 'piece b holds only class 02, and it is still called 02');
  const ids = new Map(W.getCells('all', { compact: true }).map((c) => [c.cellId, c.classId])); for (const c of W.getCells(['cp.fx.b'], { compact: true })) eq(c.classId, ids.get(c.cellId), 'same class id in a smaller extent');
  yes(lg.classes.every((c) => c.classKey.endsWith('@' + W.ruleVersion)), 'class keys carry the rule version');
});
T('A', 'rule, date and canopy changes reclassify at once, give a new rule version, and returning restores the numbers', () => {
  const w = fresh(), v0 = w.ruleVersion, l0 = w.getClassLegend().classes.map((c) => [c.classId, c.label, c.areaM2]);
  w.setSun('winter-solstice', 'seasonal'); const lw = w.getClassLegend(); yes(w.ruleVersion !== v0, 'new rule version for another date'); eq(lw.date, '2026-12-21');
  near(lw.classes.find((c) => c.label === 'Sun < 6 h').areaM2, 56.5, 1e-6, 'winter: 2 h where y < 0 (44.5 of piece a, whose slanted edge leaves less below, + 12 of piece b)'); near(lw.classes.find((c) => c.label === 'Sun ≥ 6 h').areaM2, 57.5, 1e-6);
  w.setSun('winter-solstice', 'allCanopy'); eq(w.getClassLegend().classes.filter((c) => c.present).map((c) => c.label), ['Sun < 6 h'], 'all canopy: 1 h everywhere');
  w.setSun('summer-solstice', 'seasonal'); eq(w.ruleVersion, v0); eq(w.getClassLegend().classes.map((c) => [c.classId, c.label, c.areaM2]), l0, 'back to the first rule: same numbers');
  w.setRule({ axes: [{ field: 'sunExposure', breaks: [4] }] }); eq(w.getClassLegend().classes.filter((c) => c.present).map((c) => c.label), ['Sun ≥ 4 h'], 'a limit of 4 h puts the 4 h cells in the upper group');
  w.setRule({ axes: [{ field: 'sunExposure', breaks: [4.0001] }] }); eq(w.getClassLegend().classes.filter((c) => c.present).length, 2);
  throws(() => w.setSun('midsummer', 'seasonal'), 'NO_DAY'); throws(() => w.setSun('summer-solstice', 'cloudy'), 'NO_VARIANT');
});
T('A', 'demo scenario: off by default, switched on by hand, uniform (adds no spatial difference), and leaves the site document untouched', () => {
  const m = fixture(), before = JSON.stringify(m.doc), w = fresh(m); eq(w.activeScenarioId, 'observed'); eq(m.listOverrides().length, 0);
  w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] });
  eq(w.getClassLegend().classes.map((c) => c.label), ['Sun < 6 h · Moisture unknown', 'Sun ≥ 6 h · Moisture unknown'], 'unknown moisture is a group of its own, not "moist"'); yes(w.getClassLegend().classes.every((c) => c.hasUnknown));
  w.setScenario('vancouver-demo'); const lg = w.getClassLegend(); eq(lg.classes.map((c) => [c.classId, c.label, c.areaM2]), [['01', 'Sun < 6 h · Moist', 64], ['02', 'Sun ≥ 6 h · Moist', 50]], 'a uniform value does not create new regions');
  const q = m.querySiteAt(-2.5, 1.5); eq([q.soilMoisture.value, q.soilPH.value, q.soilPH.evidence.status, q.soilPH.evidence.kind, q.soilCharacteristics.texture.evidence.status, q.soilPH.base.value], ['moist', 6.5, 'user_defined', 'assumption', 'estimated', null], 'the site query answers for the scenario and keeps the unknown base');
  eq(w.coverage().layers.soilPH.byEvidenceM2, { assumption: 114 }); eq(w.coverage().layers['soilCharacteristics.drainage'].knownFraction, 0, 'drainage is not assumed');
  throws(() => w.removeRecord('demo.ph'), 'BASE_RECORD');
  w.setScenario('observed'); eq(m.querySiteAt(-2.5, 1.5).soilPH.value, null); eq(m.listOverrides().length, 0); eq(JSON.stringify(m.doc), before, 'site document unchanged');
  eq(w.getClassLegend().classes.map((c) => c.classId), ['01', '02'], 'each scenario keeps its own numbering');
});
T('A', 'manual condition: preview shows range, old and new values and coverage; only the stated field changes; removing returns to before', () => {
  const m = fixture(), w = fresh(m); w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] });
  const P = w.previewRecord({ values: { soilMoisture: 'wet', soilPH: '' }, evidence: obs({ observedPeriod: 'after two days of rain' }), geometry: rect(-3, -2, 2, 2) });
  yes(P.ok, JSON.stringify(P.errors)); eq([P.areaM2, P.cells, P.cellAreaM2], [20, 20, 20]); eq(P.changes.soilMoisture, { label: 'Moisture', to: 'wet', from: { unknown: 20 }, changedM2: 20 }); eq(Object.keys(P.changes), ['soilMoisture'], 'an empty field is not a value');
  near(P.coverageAfter.soilMoisture.after, 20 / 114, 1e-4); eq(m.listOverrides().length, 0, 'a preview writes nothing');
  const rec = w.applyRecord(P); eq([rec.id, rec.level, rec.evidence.status, rec.evidence.kind], ['rec.001', 'user', 'user_defined', 'observation'], 'an observation is user-defined, not measured');
  const lg = w.getClassLegend(); eq(lg.classes.map((c) => [c.classId, c.label, c.areaM2]), [['01', 'Sun < 6 h · Moisture unknown', 52], ['02', 'Sun ≥ 6 h · Moisture unknown', 42], ['03', 'Sun < 6 h · Wet', 12], ['04', 'Sun ≥ 6 h · Wet', 8]], 'new combinations take the next numbers');
  const c = w.getCells('all').find((k) => k.cellId === cellId(8, 9)); eq([c.conditions.soilMoisture.value, c.conditions.soilPH.value, c.conditions.soilMoisture.evidence.recordId, c.conditions.soilMoisture.evidence.observedPeriod], ['wet', null, 'rec.001', 'after two days of rain']);
  w.removeRecord('rec.001'); eq(w.getClassLegend().classes.filter((k) => k.present).map((k) => [k.classId, k.areaM2]), [['01', 64], ['02', 50]], 'removed: back to unknown, numbers kept'); eq(m.listOverrides().length, 0);
  eq(w.undo(), 'remove condition'); eq(w.getClassLegend().classes.find((k) => k.classId === '03').areaM2, 12, 'undo brings the record back'); w.undo(); eq(w.listRecords().length, 0);
});
T('A', 'overlapping records: a different value is a conflict that must be confirmed; the newer record then wins and the older is kept', () => {
  const w = fresh(); w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: obs(), geometry: rect(-3, -2, 2, 2) });
  const P = w.previewRecord({ values: { soilMoisture: 'dry' }, evidence: obs({ date: '2026-11-22' }), geometry: rect(0, 0, 3, 3) });
  eq(P.conflicts.map((c) => [c.recordId, c.theirValue, c.newValue, c.cells, c.areaM2]), [['rec.001', 'wet', 'dry', 4, 4]]); throws(() => w.applyRecord(P), 'CONDITION_CONFLICT');
  eq(w.listRecords().length, 1, 'nothing written without confirmation'); const r2 = w.applyRecord(P, { acknowledgeConflicts: true }); eq(r2.overrides, [{ recordId: 'rec.001', layer: 'soilMoisture', areaM2: 4 }]);
  eq(w.grid.value(w.cellAt(0.5, 0.5), 'soilMoisture'), 'dry'); eq(w.grid.value(w.cellAt(-2.5, -1.5), 'soilMoisture'), 'wet'); eq(w.listRecords().map((r) => r.id), ['rec.001', 'rec.002'], 'the overridden record is still listed');
  const same = w.previewRecord({ values: { soilMoisture: 'wet' }, evidence: obs(), geometry: rect(-3, -2, -1, 0) }); eq(same.conflicts, [], 'the same value is not a conflict'); eq(same.changes.soilMoisture.changedM2, 0);
  const ph = w.previewRecord({ values: { soilPH: 6.2 }, evidence: obs(), extentIds: ['cp.fx.b'] }); eq([ph.conflicts.length, ph.cells, ph.cellAreaM2], [0, 24, 24], 'another field on a whole piece does not conflict');
  w.resetScenario(); eq(w.listRecords().length, 0); w.undo(); eq(w.listRecords().length, 2);
});
T('A', 'input validation: out-of-range, wrong unit, unknown fields, future dates and unmethodical "measurements" are refused with a reason', () => {
  const w = fresh(), bad = (d) => { const P = w.previewRecord({ evidence: obs(), extentIds: ['cp.fx.b'], ...d }); if (P.ok) throw new Error('accepted: ' + JSON.stringify(d)); return P.errors.map((e) => e.code); };
  eq(bad({ values: { soilPH: 15 } }), ['OUT_OF_RANGE']); eq(bad({ values: { soilPH: -1 } }), ['OUT_OF_RANGE']); eq(bad({ values: { soilPH: 'acid' } }), ['OUT_OF_RANGE']); eq(bad({ values: { 'soilCharacteristics.effectiveDepthM': -0.2 } }), ['OUT_OF_RANGE']);
  eq(bad({ values: { soilMoisture: 'damp' } }), ['BAD_VALUE']); eq(bad({ values: { colour: 'brown' } }), ['UNKNOWN_FIELD']); eq(bad({ values: {} }), ['NO_VALUE']);
  eq(bad({ values: { soilPH: 6 }, evidence: obs({ date: '2027-01-01' }) }), ['BAD_DATE']); eq(bad({ values: { soilPH: 6 }, evidence: { kind: 'observation', date: '20 Nov' } }), ['BAD_DATE']);
  eq(bad({ values: { soilPH: 6 }, evidence: { kind: 'measurement', date: '2026-11-20' } }), ['NO_METHOD']); eq(bad({ values: { soilPH: 6 }, evidence: { kind: 'guess', date: '2026-11-20' } }), ['BAD_EVIDENCE']);
  eq(bad({ values: { soilPH: 6 }, extentIds: null, geometry: rect(4.2, -1, 5.5, 1) }), ['BAD_EXTENT'], 'an area on the path'); eq(bad({ values: { soilPH: 6 }, extentIds: ['cp.nowhere'] }), ['BAD_EXTENT']);
  const ok = w.previewRecord({ values: { soilPH: 0, 'soilCharacteristics.effectiveDepthM': 0 }, evidence: { kind: 'measurement', date: '2026-11-20', method: 'pH meter, 1:1 water' }, extentIds: ['cp.fx.b'] }); yes(ok.ok, 'pH 0 and depth 0 are legal values, not "missing"'); eq(w.applyRecord(ok).evidence.status, 'measured');
  eq(w.grid.value(w.cellAt(7.5, 0.5), 'soilPH'), 0); eq(w.coverage(['cp.fx.b']).layers.soilPH.knownFraction, 1);
  const tiny = w.previewRecord({ values: { soilPH: 6 }, evidence: obs(), geometry: rect(-2.3, 1.1, -2.2, 1.2) }); eq(tiny.errors.map((e) => e.code), ['NO_CELL'], 'an area that contains no cell sample point changes nothing and says so');
});
T('A', 'CSV: a valid file gives area records and point samples; bad files are rejected line by line', () => {
  const w = fresh(), m = w.model;
  const good = '# crs: local\nextent_id,x,y,soil_moisture,soil_ph,soil_depth_m,kind,date,method,source,observed_period,note\ncp.fx.b,,,wet,,,observation,2026-11-20,walked the lawn,K. Y.,after rain,"soft, standing water"\n,-2.5,1.5,,6.2,0.4,measurement,2026-11-21,"pH meter, 1:1 water",lab sheet 12,,\n';
  const r = readConditionsCsv(good, m); yes(r.ok, JSON.stringify(r.errors)); eq([r.areas.length, r.points.length, r.crs], [1, 1, 'local']); eq(r.areas[0].values, { soilMoisture: 'wet' }); eq(r.points[0].values, { soilPH: '6.2', 'soilCharacteristics.effectiveDepthM': '0.4' }); eq(r.areas[0].note, 'soft, standing water');
  yes(r.warnings.some((s) => s.includes('point')), 'points are announced as points');
  const P = w.previewRecord(r.areas[0]); yes(P.ok); w.applyRecord(P); eq(w.coverage().layers.soilMoisture.knownAreaM2, 24);
  const pts = w.addPoints(r.points); eq([pts[0].cellId, pts[0].frameworkId, pts[0].appliedAs], [cellId(7, 11), 'cp.fx.a', null]); eq(w.coverage().layers.soilPH.knownAreaM2, 0, 'a point changes no cell by itself');
  const pd = w.previewRecord(w.pointDraft(pts[0].id, 'cell')); eq([pd.cells, pd.cellAreaM2], [1, 1]); const rec = w.applyRecord(pd); eq(w.scenario.points[0].appliedAs, rec.id); eq(w.grid.value(w.cellAt(-2.5, 1.5), 'soilPH'), 6.2); eq(w.coverage().layers.soilPH.knownAreaM2, 1);
  eq(w.previewRecord(w.pointDraft(pts[0].id, 'piece')).cellAreaM2, 90, 'spreading to the piece is a separate, explicit step');
  const errs = (t, o) => { const x = readConditionsCsv(t, m, o); if (x.ok) throw new Error('accepted: ' + t); eq([x.areas.length, x.points.length], [0, 0], 'a rejected file offers nothing'); return x.errors.map((e) => e.message).join(' | '); };
  yes(errs('extent_id,soil_depth_cm\ncp.fx.b,40\n').includes('use soil_depth_m'), 'wrong unit column'); yes(errs('extent_id,soil_ph,colour\ncp.fx.b,6,brown\n').includes('unknown column "colour"'));
  yes(errs('x,y,soil_ph,date\n-2.5,1.5,6.2,2026-11-20\n').includes('coordinate system is not stated'), 'x, y without a CRS'); yes(errs('# crs: local\nx,y,soil_ph,date\n500,1.5,6.2,2026-11-20\n').includes('outside the site model'));
  yes(errs('# crs: EPSG:3857\nx,y,soil_ph,date\n1,1,6,2026-11-20\n').includes('not supported')); yes(errs('extent_id,soil_ph\ncp.zz,6\n').includes('unknown candidate')); yes(errs('extent_id,soil_ph\n').includes('no data rows'));
  yes(errs('extent_id,x,y,soil_ph\ncp.fx.b,1,1,6\n').includes('not both')); yes(errs('extent_id,soil_ph\ncp.fx.b,6,7\n').includes('fields')); yes(errs('extent_id,soil_ph,kind\ncp.fx.b,6,rumour\n').includes('kind must be')); yes(errs('extent_id,date\ncp.fx.b,2026-11-20\n').includes('no condition column'));
  const v = readConditionsCsv('extent_id,soil_ph,date\ncp.fx.b,15,2026-11-20\n', m); yes(v.ok, 'a value out of range is caught when the record is previewed'); eq(w.previewRecord(v.areas[0]).errors.map((e) => e.code), ['OUT_OF_RANGE']);
});
T('A', 'GeoJSON: polygons with a stated coordinate system are read; no CRS, unknown properties, lines and far-away coordinates are refused', () => {
  const w = fresh(), m = w.model, fc = (features, crs) => JSON.stringify({ type: 'FeatureCollection', ...(crs ? { crs: { type: 'name', properties: { name: crs } } } : {}), features });
  const f = (geometry, properties) => ({ type: 'Feature', geometry, properties });
  const ok = readConditionsGeoJson(fc([f(rect(-3, -2, 2, 2), { soil_moisture: 'wet', date: '2026-11-20', kind: 'observation', name: 'low spot' }), f({ type: 'MultiPolygon', coordinates: [rect(6, -4, 7, -2).coordinates, rect(6, 2, 7, 4).coordinates] }, { soil_ph: 6.8, date: '2026-11-20' })], 'UBC-MM-LOCAL-2026'), m);
  yes(ok.ok, JSON.stringify(ok.errors)); eq([ok.areas.length, ok.crs], [2, 'local']); const P = w.previewRecord(ok.areas[1]); eq([P.cells, P.cellAreaM2], [4, 4]); w.applyRecord(P);
  const none = readConditionsGeoJson(fc([f(rect(-3, -2, 2, 2), { soil_ph: 6, date: '2026-11-20' })]), m); eq([none.ok, none.needsCrs], [false, true], 'no crs member: nothing is assumed'); yes(readConditionsGeoJson(fc([f(rect(-3, -2, 2, 2), { soil_ph: 6, date: '2026-11-20' })]), m, { crs: 'local' }).ok, 'the same file with the CRS chosen by the user');
  const msg = (r) => r.errors.map((e) => e.message).join(' | ');
  yes(msg(readConditionsGeoJson(fc([f(rect(-3, -2, 2, 2), { soil_ph: 6, colour: 'brown' })], 'local'), m)).includes('unknown property "colour"'));
  yes(msg(readConditionsGeoJson(fc([f({ type: 'LineString', coordinates: [[0, 0], [1, 1]] }, { soil_ph: 6 })], 'local'), m)).includes('must be Polygon'));
  yes(msg(readConditionsGeoJson(fc([f(rect(481550, 5456990, 481560, 5457000), { soil_ph: 6 })], 'local'), m)).includes('outside the site model'), 'UTM numbers read as local metres are far outside');
  yes(msg(readConditionsGeoJson(fc([f({ type: 'Polygon', coordinates: [[[0, 0], [4, 4], [4, 0], [0, 4], [0, 0]]] }, { soil_ph: 6 })], 'local'), m)).includes('crosses itself'));
  yes(msg(readConditionsGeoJson('{ not json', m)).includes('not valid JSON')); yes(msg(readConditionsGeoJson(fc([f(rect(0, 0, 1, 1), { name: 'x' })], 'local'), m)).includes('no condition property'));
  eq([normalCrs('urn:ogc:def:crs:EPSG::26910'), normalCrs('EPSG:4326'), normalCrs('urn:ogc:def:crs:OGC:1.3:CRS84'), normalCrs('local'), normalCrs(''), normalCrs('EPSG:3857')], ['EPSG:26910', 'EPSG:4326', 'EPSG:4326', 'local', null, 'unsupported:EPSG:3857']);
  const beds = readBedsGeoJson(fc([f(rect(-6, -3, -2, 1), { name: 'North bed' })], 'local'), m); eq([beds.ok, beds.shapes[0].name], [true, 'North bed']); eq(readBedsGeoJson(fc([f(rect(-6, -3, -2, 1), {})]), m).needsCrs, true);
});
T('A', 'longitude / latitude to UTM 10N agrees with PROJ (pyproj 3, EPSG:4326 -> EPSG:26910) to a millimetre', () => {
  // reference values computed with pyproj: Transformer.from_crs(4326, 26910, always_xy=True)
  for (const [lon, lat, E, N] of REF_UTM) { const p = lonLatToUtm10(lon, lat); near(p[0], E, 0.001, `E of ${lon}, ${lat}`); near(p[1], N, 0.001, `N of ${lon}, ${lat}`); }
});
T('A', 'persistence: a design saved in the browser comes back after a reload; a design made for another geometry is not loaded', () => {
  const st = mem(), w = fresh(fixture(), { storage: st }); w.setScenario('vancouver-demo'); w.setRule({ axes: [{ field: 'sunExposure', breaks: [5] }, { field: 'soilMoisture' }] });
  w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: obs(), geometry: rect(-3, -2, 2, 2) }); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-6, -3, -2, 1) }).id);
  const a = [w.getClassLegend(), w.getBeds(), w.listRecords()]; yes(st.size() === 1, 'saved under one key');
  const w2 = fresh(fixture(), { storage: st }), r = w2.load(); yes(r.restored, r.reason); eq([w2.activeScenarioId, w2.ruleVersion, w2.undoStack.length], ['vancouver-demo', w.ruleVersion, 0]); eq([w2.getClassLegend(), w2.getBeds(), w2.listRecords()], a, 'same legend, beds and records after reload');
  const m3 = fixture(); m3.doc.site.geometryVersion = 'fx2'; const w3 = fresh(m3, { storage: st }), r3 = w3.load(); eq([r3.restored, r3.stale, w3.beds.length], [false, true, 0]);
  w2.resetAll(); eq([st.size(), w2.beds.length, w2.activeScenarioId, w2.listRecords().length], [0, 0, 'observed', 0], 'reset clears the saved copy'); eq(fresh(fixture(), { storage: st }).load().restored, false);
  w2.undo(); eq([w2.beds.length, w2.activeScenarioId], [1, 'vancouver-demo'], 'a reset can be undone');
});

// ================================================================ B · bed tools
T('B', 'createBed: a rectangle inside a lawn piece keeps its area; identity, revision and history are recorded', () => {
  const w = fresh(), P = w.tools.preview({ type: 'createBed', ring: ring(-6, -3, -2, 1), method: 'polygon' }); eq([P.errors.length, P.areaM2, P.clipped, P.conflicts.length, P.frameworkIds], [0, 16, null, 0, ['cp.fx.a']]); eq(w.beds.length, 0, 'a preview writes nothing');
  const b = w.tools.commit(P.id).beds[0]; eq([b.bedId, b.name, b.areaM2, b.revision, b.frameworkIds, b.source.method, b.operationHistory.length], ['bed.001', 'Bed A', 16, 1, ['cp.fx.a'], 'polygon', 1]); eq(b.geometry.type, 'MultiPolygon');
  throws(() => w.tools.commit(P.id), 'NO_PROPOSAL', 'a proposal is committed once');
  const e = w.tools.preview({ type: 'createBed', ring: [[0, 0], [4, 4], [4, 0], [0, 4]] }); eq(e.errors.map((x) => x.code), ['SELF_INTERSECTION']); throws(() => w.tools.commit(e.id), 'SELF_INTERSECTION');
  const r = w.tools.preview({ type: 'createBed', ring: [[-1, -3], [3, 1], [3, -3], [-1, 1]], resolveSelfIntersections: true }); eq([r.errors.length, r.warnings[0].code], [0, 'SELF_INTERSECTION_RESOLVED']); near(r.areaM2, 8, 1e-6, 'a bow tie drawn freehand is kept as its two triangles');
  eq(w.tools.preview({ type: 'createBed', ring: ring(4.2, -1, 5.5, 1) }).errors.map((x) => x.code), ['OUTSIDE_FRAMEWORK'], 'a shape on the path'); eq(w.tools.preview({ type: 'createBed', ring: [[0, 0], [1, 0]] }).errors.map((x) => x.code), ['TOO_FEW_VERTICES']);
});
T('B', 'a bed drawn across the path is one bed in two parts; the path is not filled and the cut-off part is reported', () => {
  const w = fresh(), P = w.tools.preview({ type: 'createBed', ring: ring(1, -1, 8, 1) });
  near(P.areaM2, 8.5, 1e-6, 'inside piece a up to the slanted edge (4.5) + inside piece b (4)'); near(P.clipped.areaM2, 5.5, 1e-6, 'on the path'); eq([P.geometry.length, P.frameworkIds], [2, ['cp.fx.a', 'cp.fx.b']]);
  const b = w.tools.commit(P.id).beds[0]; eq(b.geometry.coordinates.length, 2); near(G.areaMP(G.intersection(G.toMP(b.geometry), G.toMP(w.model.byId.get('hs.1').geometry))), 0, 1e-9, 'nothing of the bed lies on the path');
  yes(b.operationHistory[0].op === 'create:createBed' && b.sourceShape.coordinates[0][0].length === 5, 'the outline as drawn is kept beside the clipped result');
  const one = w.tools.preview({ type: 'createBed', ring: ring(1, -3, 8, -2), extentIds: ['cp.fx.b'] }); near(one.areaM2, 2, 1e-6, 'with a working extent of piece b only that piece is used'); near(one.clipped.areaM2, 5, 1e-6);
});
T('B', 'whole piece, part of a piece, several beds in one piece, a hole, and an empty design all work', () => {
  const w = fresh(); eq(w.getOverlaySummary().bedCount, 0); eq(w.getDesignContext().beds, [], 'an empty design exports');
  w.tools.commit(w.tools.preview({ type: 'wholePiece', extentIds: ['cp.fx.b'] }).id); eq([w.beds[0].areaM2, w.beds[0].source.method], [24, 'wholePiece']);
  w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-7, -3, -5, 3) }).id); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-3, -3, 1, 3) }).id); eq(w.beds.map((b) => b.areaM2), [24, 12, 24]);
  const h = w.tools.preview({ type: 'difference', bedId: 'bed.003', ring: ring(-2, -1, 0, 1) }); eq([h.areaM2, h.geometry[0].length], [20, 2]); const b = w.tools.commit(h.id).beds[0]; eq([b.revision, b.areaM2, b.geometry.coordinates[0].length], [2, 20, 2], 'a hole: one polygon, two rings');
  const small = w.tools.preview({ type: 'createBed', ring: ring(-4.7, 3.2, -4.4, 3.5) }); near(small.areaM2, 0.09, 1e-9); w.tools.commit(small.id); eq(w.beds[3].areaM2, 0.09, 'a small bed is kept');
  eq(w.tools.preview({ type: 'createBed', ring: ring(-4.7, 3.6, -4.65, 3.65) }).errors.map((e) => e.code), ['OUTSIDE_FRAMEWORK'], 'below 100 cm2 a shape is reported as having no area');
  const un = w.getOverlaySummary(); near(un.undesignedAreaM2, 114 - 24 - 12 - 20 - 0.09, 1e-6, 'what is not designed stays lawn');
});
T('B', 'overlap between beds is never silent: rejected by default, then trim-new, trim-existing or merge by explicit choice', () => {
  const mk = () => { const w = fresh(); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-6, -3, -2, 1) }).id); return w; };
  let w = mk(), P = w.tools.preview({ type: 'createBed', ring: ring(-3, -1, 1, 3) }); eq(P.conflicts.map((c) => [c.bedId, c.areaM2]), [['bed.001', 2]]); near(G.areaMP(P.conflicts[0].geometry), 2, 1e-9, 'the conflict is the real intersection, 1 x 2');
  const e = throws(() => w.tools.commit(P.id), 'BED_CONFLICT'); eq(e.conflicts.length, 1); eq(w.beds.length, 1, 'rejected: nothing written'); eq(w.undoStack.length, 1, 'and no undo step added');
  w.tools.commit(P.id, { conflict: 'trim-new' }); eq(w.beds.map((b) => b.areaM2), [16, 14], 'the new bed gives way');
  w = mk(); P = w.tools.preview({ type: 'createBed', ring: ring(-3, -1, 1, 3) }); w.tools.commit(P.id, { conflict: 'trim-existing' }); eq(w.beds.map((b) => [b.areaM2, b.revision]), [[14, 2], [16, 1]], 'the existing bed gives way and gets a new revision'); eq(w.beds[0].operationHistory[1].op, 'trimmed');
  w = mk(); P = w.tools.preview({ type: 'createBed', ring: ring(-3, -1, 1, 3) }); w.tools.commit(P.id, { conflict: 'merge' }); eq(w.beds.map((b) => [b.bedId, b.areaM2, b.revision]), [['bed.001', 30, 2]], 'merged into the existing bed, which keeps its id');
  throws(() => w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(6, -4, 7, -3) }).id, { conflict: 'overwrite' }), 'BAD_CONFLICT_MODE');
  w = mk(); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-2, -3, 1, 1) }).id); eq(w.beds.length, 2, 'beds that share an edge do not conflict');
  for (let i = 0; i < w.beds.length; i++) for (let j = i + 1; j < w.beds.length; j++) near(G.areaMP(G.intersection(G.toMP(w.beds[i].geometry), G.toMP(w.beds[j].geometry))), 0, 1e-9, 'no double-counted area');
  const u = w.tools.preview({ type: 'union', bedId: 'bed.002', ring: ring(-4, -2, 0, 0) }); eq(u.conflicts.map((c) => c.areaM2), [4], 'growing a bed into its neighbour is a conflict too');
});
T('B', 'edit, add, subtract, erase, offset, split, clip, merge and simplify change real geometry; rename and delete are undoable', () => {
  const w = fresh(), T2 = w.tools; T2.commit(T2.preview({ type: 'createBed', ring: ring(-6, -2, -2, 2) }).id);
  T2.commit(T2.preview({ type: 'editBed', bedId: 'bed.001', ring: [[-6, -2], [-2, -2], [-1, 0], [-2, 2], [-6, 2]] }).id); eq([w.beds[0].areaM2, w.beds[0].revision], [18, 2], 'a corner added and moved: 16 + triangle 2');
  eq(T2.preview({ type: 'editBed', bedId: 'bed.001', ring: [[-6, -2], [-2, 2], [-2, -2], [-6, 2]] }).errors.map((e) => e.code), ['SELF_INTERSECTION'], 'dragging a corner across the outline is refused');
  T2.commit(T2.preview({ type: 'union', bedId: 'bed.001', ring: ring(-7, -1, -6, 1) }).id); eq(w.beds[0].areaM2, 20);
  T2.commit(T2.preview({ type: 'difference', bedId: 'bed.001', ring: ring(-7, -1, -6, 0) }).id); eq(w.beds[0].areaM2, 19);
  const er = T2.preview({ type: 'erase', geometry: rect(-5, -5, -4, 5) }); eq(er.results.map((r) => [r.bedId, r.removedM2]), [['bed.001', 4]]); T2.commit(er.id); eq([w.beds[0].areaM2, w.beds[0].geometry.coordinates.length], [15, 2], 'an eraser stroke through the bed leaves two parts of one bed');
  eq(T2.preview({ type: 'erase', geometry: rect(6, 0, 7, 1) }).errors.map((e) => e.code), ['NOTHING_ERASED']);
  T2.commit(T2.preview({ type: 'createBed', ring: ring(6.5, -3, 8.5, 3) }).id); const g = T2.preview({ type: 'buffer', bedId: 'bed.002', distanceM: 1 }); yes(g.areaM2 > 23.8 && g.areaM2 < 24, 'grown by 1 m it fills piece b (3 x 8) except its four corners, which the round offset does not reach: ' + g.areaM2); yes(g.clipped.areaM2 > 4, 'the part beyond the lawn is cut off');
  near(T2.preview({ type: 'buffer', bedId: 'bed.002', distanceM: -0.5 }).areaM2, 5, 1e-6, 'shrunk by 0.5 m: 1 x 5'); eq(T2.preview({ type: 'buffer', bedId: 'bed.002', distanceM: 40 }).errors.map((e) => e.code), ['BAD_DISTANCE']);
  const sp = T2.preview({ type: 'split', bedId: 'bed.002', line: [[5, 1], [10, 1]] }); eq(sp.results.map((r) => [r.bedId, r.areaM2]), [['bed.002', 8], [null, 4]]); T2.commit(sp.id); eq(w.beds.map((b) => [b.bedId, b.areaM2]), [['bed.001', 15], ['bed.002', 8], ['bed.003', 4]], 'the larger part keeps the id');
  eq(T2.preview({ type: 'split', bedId: 'bed.002', line: [[5, 30], [10, 30]] }).errors.map((e) => e.code), ['NO_SPLIT']);
  T2.commit(T2.preview({ type: 'merge', bedIds: ['bed.002', 'bed.003'] }).id); eq(w.beds.map((b) => [b.bedId, b.areaM2]), [['bed.001', 15], ['bed.002', 12]]);
  T2.commit(T2.preview({ type: 'createBed', ring: ring(1, -1, 8, 1), name: 'Across' }).id, { conflict: 'trim-new' }); const across = w.beds[2]; eq([across.frameworkIds, across.areaM2], [['cp.fx.a', 'cp.fx.b'], 5.5], 'across the path: 4.5 in piece a + the 0.5 x 2 strip of piece b that bed.002 leaves free');
  const round = T2.preview({ type: 'createBed', geometry: { type: 'Polygon', coordinates: [G.disc([-4.5, -3], 0.8, 64)] } }); T2.commit(round.id); const n0 = G.vertexCount(G.toMP(w.beds[3].geometry));
  const si = T2.preview({ type: 'simplify', bedId: w.beds[3].bedId, toleranceM: 0.1 }); yes(G.vertexCount(si.geometry) < n0 / 2, 'fewer corners'); near(si.areaM2, w.beds[3].areaM2, 0.25, 'about the same area');
  const cl = T2.preview({ type: 'clip', bedId: 'bed.001', extentIds: ['cp.fx.b'] }); eq(cl.empty, true); T2.commit(cl.id); yes(!w.beds.some((b) => b.bedId === 'bed.001'), 'clipping a bed to a piece it does not touch removes it'); w.undo(); yes(w.beds.some((b) => b.bedId === 'bed.001'));
  T2.rename('bed.001', 'Shade bed'); eq(w.beds[0].name, 'Shade bed'); throws(() => T2.rename('bed.001', '  '), 'BAD_NAME'); w.undo(); eq(w.beds[0].name, 'Bed A');
  const n = w.beds.length; T2.remove('bed.002'); eq(w.beds.length, n - 1); w.undo(); eq(w.beds.length, n); w.redo(); eq(w.beds.length, n - 1); throws(() => T2.bed('bed.002'), 'NO_BED');
});
T('B', 'undo and redo walk the whole history and return exactly the earlier beds', () => {
  const w = fresh(), T2 = w.tools, states = [JSON.stringify(w.getBeds())];
  const step = (o, c) => { T2.commit(T2.preview(o).id, c); states.push(JSON.stringify(w.getBeds())); };
  step({ type: 'createBed', ring: ring(-6, -3, -2, 1) }); step({ type: 'createBed', ring: ring(-3, -1, 1, 3) }, { conflict: 'trim-existing' }); step({ type: 'difference', bedId: 'bed.002', ring: ring(-2, 0, -1, 1) }); step({ type: 'erase', geometry: rect(-8, -0.5, 9, 0.5) });
  for (let i = states.length - 2; i >= 0; i--) { w.undo(); eq(JSON.stringify(w.getBeds()), states[i], 'undo to state ' + i); } eq(w.undo(), null, 'nothing left to undo');
  for (let i = 1; i < states.length; i++) { w.redo(); eq(JSON.stringify(w.getBeds()), states[i], 'redo to state ' + i); } eq(w.redo(), null);
  w.undo(); step({ type: 'createBed', ring: ring(6, -4, 7, -3) }); eq(w.redo(), null, 'a new action drops the redo history');
});
T('B', 'edge band demo: bands along both long edges of a piece, the middle stays lawn; a wave keeps the area and makes the edge flow', () => {
  const w = fresh(), T2 = w.tools, P = T2.preview({ type: 'edgeBand', frameworkId: 'cp.fx.a', sides: 'both', widthM: 2 });
  near(P.areaM2, 45, 1e-6, 'left band 22.875 + right band 22.125 (the piece is 8 m across, its right edge is slanted)'); eq(P.geometry.length, 2, 'two bands');
  near(T2.preview({ type: 'edgeBand', frameworkId: 'cp.fx.a', sides: 'left', widthM: 2 }).areaM2, 22.875, 1e-6); near(T2.preview({ type: 'edgeBand', frameworkId: 'cp.fx.a', sides: 'right', widthM: 2 }).areaM2, 22.125, 1e-6);
  const wv = T2.preview({ type: 'edgeBand', frameworkId: 'cp.fx.a', sides: 'left', widthM: 2, waveAmplitudeM: 0.8, waveLengthM: 5.75 }); near(wv.areaM2, 22.875, 0.6, 'two full waves over the 11.5 m edge: nearly the same area'); yes(G.vertexCount(wv.geometry) > 20, 'the inner edge is a curve');
  eq(T2.preview({ type: 'edgeBand', frameworkId: 'cp.fx.a', widthM: 9 }).errors.map((e) => e.code), ['BAD_WIDTH']); eq(T2.preview({ type: 'edgeBand', frameworkId: 'section.1', widthM: 2 }).errors.map((e) => e.code), ['NO_EXTENT']); eq(T2.preview({ type: 'edgeBand', frameworkId: 'cp.fx.a', widthM: 2, waveAmplitudeM: 2 }).errors.map((e) => e.code), ['BAD_WAVE']);
  T2.commit(P.id); near(w.getOverlaySummary().undesignedAreaM2, 114 - 45, 1e-4);
});
T('B', 'tool contract: named tools with JSON arguments return a proposal and write nothing; unknown tools and arguments are refused', () => {
  const w = fresh(), T2 = w.tools; eq(TOOL_SCHEMAS.map((t) => t.name), ['createBed', 'wholePiece', 'edgeBand', 'editBed', 'union', 'difference', 'erase', 'buffer', 'split', 'clip', 'merge', 'simplify', 'validate', 'commit']);
  yes(TOOL_SCHEMAS.every((t) => t.description && t.input_schema.type === 'object' && Array.isArray(t.input_schema.required)), 'every tool has a description and an input schema');
  const p = T2.run('createBed', { geometry: rect(-6, -3, -2, 1), name: 'From a tool' }); eq([p.ok, p.areaM2, p.cutOffByFramework, p.conflicts, p.geometry.type], [true, 16, null, [], 'MultiPolygon']); eq(w.beds.length, 0); yes(JSON.parse(JSON.stringify(p)).proposalId === p.proposalId, 'the result is plain JSON');
  const c = T2.run('commit', { proposalId: p.proposalId }); eq([c.committed, c.beds[0].name, w.beds[0].source.method], [true, 'From a tool', 'tool:createBed']);
  const q = T2.run('edgeBand', { frameworkId: 'cp.fx.a', widthM: 2, sides: 'right' }); eq([q.conflicts.length, q.needsDecision], [1, 'conflict: trim-new | trim-existing | merge']); throws(() => T2.run('commit', { proposalId: q.proposalId }), 'BED_CONFLICT'); T2.run('commit', { proposalId: q.proposalId, conflict: 'trim-new' }); eq(w.beds.length, 2);
  throws(() => T2.run('plantEverything', {}), 'NO_TOOL'); throws(() => T2.run('createBed', { geometry: rect(0, 0, 1, 1), skipChecks: true }), 'BAD_ARGUMENTS'); throws(() => T2.run('createBed', {}), 'BAD_ARGUMENTS'); throws(() => T2.run('buffer', { bedId: 'bed.001' }), 'BAD_ARGUMENTS');
  eq(T2.run('validate', { geometry: { type: 'Polygon', coordinates: [[[0, 0], [4, 4], [4, 0], [0, 4], [0, 0]]] } }).errors[0].code, 'SELF_INTERSECTION'); eq(T2.run('validate', { geometry: rect(0, 0, 2, 2) }), { ok: true, errors: [], areaM2: 4 });
  eq(T2.run('createBed', { geometry: rect(100, 100, 101, 101) }).errors[0].code, 'OUTSIDE_FRAMEWORK', 'coordinates outside the framework give an error, not a bed');
});

// ================================================================ C · overlay
T('C', 'partial cells count with their real area: a 1.75 x 2 m bed over six cells is 0.5 + 1 + 0.25 per row = 3.5 m2', () => {
  const w = fresh(); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(0.5, 1, 2.25, 3) }).id);
  const o = w.getBedOverlay('bed.001'); eq(o.fragments.map((f) => [f.cellId, f.areaM2]), [[cellId(10, 11), 0.5], [cellId(11, 11), 1], [cellId(12, 11), 0.25], [cellId(10, 12), 0.5], [cellId(11, 12), 1], [cellId(12, 12), 0.25]]);
  eq([o.areaM2, o.closure.fragmentAreaM2, o.closure.closed, o.closure.differenceM2], [3.5, 3.5, true, 0]); eq(o.fragments.map((f) => f.coverageOfCell), [0.5, 1, 0.25, 0.5, 1, 0.25]);
  eq(o.byClass.map((c) => [c.classId, c.areaM2, c.share, c.fragmentCount, c.contiguousParts]), [['02', 3.5, 1, 6, 1]], 'by cell centres this bed would have been 2 m2 (or 6 by whole cells)');
  const f = o.fragments[2]; eq(f.geometry.coordinates, [[[[2, 1], [2.25, 1], [2.25, 2], [2, 2], [2, 1]]]], 'the fragment is the real intersection polygon'); eq([f.bedId, f.bedRevision, f.classKey, f.scenarioId, f.ruleVersion, f.modelVersion], ['bed.001', 1, 'sunExposure:b1@' + w.ruleVersion, 'observed', w.ruleVersion, 'fx']);
});
T('C', 'one bed over two classes stays one bed; class areas follow the class boundary inside it', () => {
  const w = fresh(); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-1.5, 0, 2.5, 1) }).id); const o = w.getBedOverlay('bed.001');
  eq(o.byClass.map((c) => [c.classId, c.label, c.areaM2, c.share]), [['01', 'Sun < 6 h', 1.5, 0.375], ['02', 'Sun ≥ 6 h', 2.5, 0.625]]); eq(o.fragments.map((f) => f.areaM2), [0.5, 1, 1, 1, 0.5]);
  eq([w.beds.length, w.beds[0].areaM2, o.bedRevision], [1, 4, 1], 'the overlay does not change or split the bed'); eq(o.regions.map((r) => [r.classId, r.areaM2, r.parts.length]), [['01', 1.5, 1], ['02', 2.5, 1]]);
  eq(o.stats.numeric.sunExposure, { unit: 'h/day', mean: 6.5, min: 4, max: 8, knownAreaM2: 4, unknownAreaM2: 0, knownFraction: 1 }, 'area-weighted mean (1.5 x 4 + 2.5 x 8) / 4');
});
T('C', 'holes, separate parts and the slanted lawn edge: fragments still add up to the bed, nothing lies on the path', () => {
  const w = fresh(), T2 = w.tools; T2.commit(T2.preview({ type: 'createBed', geometry: { type: 'Polygon', coordinates: [G.closeRing(ring(-6, -3, -2, 1)), G.closeRing(ring(-4.75, -1.5, -3.25, -0.5)).reverse()] } }).id);
  let o = w.getBedOverlay('bed.001'); eq([o.areaM2, o.closure.closed], [14.5, true]); near(o.closure.differenceM2, 0, 1e-9); for (const [c, r] of [[5, 8], [6, 8], [5, 9], [6, 9]]) near(o.fragments.find((f) => f.cellId === cellId(c, r)).areaM2, 0.625, 1e-9, 'each of the four cells under the hole loses 0.75 x 0.5'); eq(o.fragmentCount, 16, 'every cell the bed touches has a fragment');
  T2.commit(T2.preview({ type: 'createBed', ring: ring(1, -1, 8, 1) }).id); o = w.getBedOverlay('bed.002'); near(o.closure.fragmentAreaM2, 8.5, 1e-6); eq([o.closure.closed, o.frameworkIds], [true, ['cp.fx.a', 'cp.fx.b']]);
  yes(o.fragments.every((f) => !['c.14.', 'c.15.'].some((p) => f.cellId.startsWith(p))), 'no fragment in the path columns'); near(sum(o.fragments.filter((f) => f.cellId.startsWith('c.13.')), (f) => f.areaM2), 0.5, 1e-6, 'the sliver cells at the slanted edge count with their real area (2 x 0.25)');
  eq(o.regions.find((r) => r.classId === '02').parts.length, 2, 'the same class in two separate parts keeps one number'); eq(o.byClass[0].contiguousParts, 2);
  T2.commit(T2.preview({ type: 'wholePiece', extentIds: ['cp.fx.a'] }).id, { conflict: 'trim-new' }); o = w.getBedOverlay('bed.003'); near(o.closure.fragmentAreaM2, 90 - 14.5 - 4.5, 1e-6); yes(o.closure.closed);
  const all = w.getOverlaySummary(); near(all.bedsAreaM2, 14.5 + 8.5 + 71, 1e-6); near(sum(all.byClass, (c) => c.areaM2), all.bedsAreaM2, 1e-3, 'class totals of all beds add up to the bed area');
  for (const b of w.beds) for (const f of w.getBedOverlay(b.bedId).fragments) near(G.areaMP(G.difference(G.toMP(f.geometry), w.tools.frameworkMP('all'))), 0, 1e-9, 'fragment inside the framework');
});
T('C', 'unknown conditions stay in the overlay as unknown area; changing conditions updates classes without touching the bed', () => {
  const w = fresh(); w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] }); w.tools.commit(w.tools.preview({ type: 'createBed', ring: ring(-6, -3, -2, 1) }).id);
  let o = w.getBedOverlay('bed.001'); eq(o.byClass.map((c) => [c.label, c.areaM2, c.hasUnknown]), [['Sun < 6 h · Moisture unknown', 16, true]]); eq(o.stats.category.soilMoisture, { valuesByAreaM2: {}, knownAreaM2: 0, unknownAreaM2: 16, knownFraction: 0 }); eq(o.stats.numeric.soilPH.mean, null);
  const geom = JSON.stringify(w.beds[0].geometry), frag = w._ov.get('bed.001').fragments;
  w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: obs(), geometry: rect(-4, -3, -2, 1) }); o = w.getBedOverlay('bed.001');
  eq(o.byClass.map((c) => [c.classId, c.label, c.areaM2]), [['01', 'Sun < 6 h · Moisture unknown', 8], ['03', 'Sun < 6 h · Wet', 8]]); eq(o.stats.category.soilMoisture.unknownAreaM2, 8, 'half of the bed is still unknown and is counted');
  eq([JSON.stringify(w.beds[0].geometry) === geom, w.beds[0].revision, w._ov.get('bed.001').fragments === frag, o.scenarioRevision], [true, 1, true, 1], 'same bed, same revision, the intersection geometry was not recomputed');
  w.setScenario('vancouver-demo'); o = w.getBedOverlay('bed.001'); eq(o.byClass.map((c) => [c.label, c.areaM2]), [['Sun < 6 h · Moist', 16]]); eq([o.stats.numeric.soilPH.mean, o.scenarioId], [6.5, 'vancouver-demo']);
  w.setScenario('observed'); w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }] }); eq(w.getBedOverlay('bed.001').byClass.map((c) => [c.label, c.areaM2]), [['Sun < 6 h', 16]], 'conditions outside the rule stay in the fragments');
  eq(w.getBedOverlay('bed.001').fragments.filter((f) => f.conditions.soilMoisture === 'wet').length, 8);
});
T('C', 'editing one bed recomputes only that bed; other beds keep their overlay', () => {
  const w = fresh(), T2 = w.tools; T2.commit(T2.preview({ type: 'createBed', ring: ring(-6, -3, -2, 1) }).id); T2.commit(T2.preview({ type: 'createBed', ring: ring(6.5, -3, 8.5, 3) }).id);
  w.getBedOverlay('bed.001'); w.getBedOverlay('bed.002'); const a = w._ov.get('bed.001'), b = w._ov.get('bed.002');
  T2.commit(T2.preview({ type: 'union', bedId: 'bed.001', ring: ring(-2, -1, 1.5, 0) }).id); const o = w.getBedOverlay('bed.001'); w.getBedOverlay('bed.002');
  eq([w._ov.get('bed.001') === a, w._ov.get('bed.002') === b, o.bedRevision, o.areaM2], [false, true, 2, 19.5]); eq(o.byClass.map((c) => [c.classId, c.areaM2]), [['01', 18], ['02', 1.5]], 'the edited bed now reaches into class 02');
  const q = w.queryAt(0.75, -0.5); eq([q.plantable, q.cell.cellId, q.classId, q.bed.bedId, q.fragmentId, q.site.sunExposure.value], [true, cellId(10, 9), '02', 'bed.001', 'bed.001:' + cellId(10, 9), 8]);
  const p = w.queryAt(4.5, 0); eq([p.plantable, p.cell, p.bed, p.site.surface], [false, null, null, 'hardscape'], 'a point on the path: no cell, no bed'); eq(w.queryAt(-7.5, 3.5).bed, null);
});
T('C', 'design context: one JSON document, re-imported gives the same design; wrong schema, site, geometry or overlapping beds are refused whole', () => {
  const w = fresh(), T2 = w.tools; w.setScenario('vancouver-demo'); w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] });
  w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: obs(), geometry: rect(-4, -3, -2, 1) }); T2.commit(T2.preview({ type: 'createBed', ring: ring(-6, -3, -2, 1) }).id); T2.commit(T2.preview({ type: 'createBed', ring: ring(1, -1, 8, 1) }).id); T2.rename('bed.002', 'Across the path');
  const ctx = w.getDesignContext(), text = JSON.stringify(ctx); yes(!text.includes('NaN') && !text.includes('undefined'), 'serialisable'); eq([ctx.schema, ctx.schemaVersion, ctx.cells.length, ctx.beds.length, ctx.site.modelVersions.geometry], [DESIGN_SCHEMA, '0.1.0', 114 + 0 * 1 + (w.grid.list.length - 114), 2, 'fx']);
  eq(Object.keys(ctx.overlay.byBed), ['bed.001', 'bed.002']); eq(ctx.classLegend.classes.map((c) => c.label), ['Sun < 6 h · Moist', 'Sun ≥ 6 h · Moist', 'Sun < 6 h · Wet']); yes(!/token|password|secret|apikey/i.test(text), 'no credentials in the file');
  const w2 = fresh(), r = w2.importContext(JSON.parse(text)); eq([r.ok, r.beds, r.records, r.overlayMatchesFile, r.warnings], [true, 2, 1, true, []]);
  const strip = (c) => JSON.stringify({ ...c, exportedAt: 0, rule: { ...c.rule, revision: 0 }, classLegend: { ...c.classLegend, ruleRevision: 0, scenarioRevision: 0 }, scenario: { ...c.scenario, revision: 0, records: c.scenario.records.map((x) => ({ ...x, createdAt: 0 })) }, scenarios: 0, overlay: { ...c.overlay, byBed: Object.fromEntries(Object.entries(c.overlay.byBed).map(([k, v]) => [k, { ...v, scenarioRevision: 0 }])) } });
  eq(strip(w2.getDesignContext()), strip(ctx), 'export -> import -> export gives the same document (apart from time stamps and revision counters)');
  const bad = (edit, what) => { const c = JSON.parse(text); edit(c); const w3 = fresh(); const e = throws(() => w3.importContext(c), null, what); eq([w3.beds.length, w3.activeScenarioId, w3.undoStack.length], [0, 'observed', 0], what + ': nothing was written'); return e; };
  eq(bad((c) => { c.schema = 'something/else'; }, 'schema').code, 'BAD_SCHEMA'); eq(bad((c) => { c.schemaVersion = '1.0.0'; }, 'version').code, 'BAD_VERSION'); yes(bad((c) => { c.site.modelVersions.geometry = 'old'; }, 'geometry').message.includes('geometry version'));
  yes(bad((c) => { c.site.id = 'elsewhere'; }, 'site').message.includes('made for site')); yes(bad((c) => { c.beds[1].geometry = c.beds[0].geometry; }, 'overlap').message.includes('overlaps')); yes(bad((c) => { const r0 = c.beds[0].geometry.coordinates[0][0]; r0[0] = [50, 50]; r0[r0.length - 1] = [50, 50]; }, 'outside').message.includes('outside'));
  yes(bad((c) => { c.rule.axes = [{ field: 'mood' }]; }, 'rule').message.includes('rule')); yes(bad((c) => { c.scenarios[0].records.push({ id: 'rec.9', level: 'user', values: { soilPH: 99 }, evidence: obs(), extent: { ids: ['cp.fx.b'] } }); }, 'record').message.includes('pH'));
  const c2 = JSON.parse(text); c2.site.modelVersions.sun = 'older'; eq(fresh().importContext(c2).warnings.length, 1, 'another sun analysis version is a warning: classes are recomputed');
  w2.undo(); eq(w2.beds.length, 0, 'an import can be undone');
});

// ================================================================ M. real Main Mall data
// site data version under test: 1.1 by default (the corrected plantable framework), ?data=1.0 runs the same tests on the Phase 01 record
const DATA = { '1.0': '../data/main-mall/', '1.1': '../data/main-mall/v1.1/' }, CELLS = { '1.0.0': 2010, '1.1.0': 2054 };      // cell counts from tools/phase02/audit_plantable.py (GEOS)
const M = await SiteModel.load(DATA[new URLSearchParams(location.search).get('data') || '1.1']), DV = M.doc.site.dataVersion || '1.0.0', DOC0 = JSON.stringify(M.doc), FIELD0 = [sum(Array.from(M.field('slope', {}).values).filter((v) => !Number.isNaN(v))), JSON.stringify(M.querySiteAt(12.72, -13.59))];
const MW = fresh(M);
T('A', `Main Mall grid (site data ${DV}): ${CELLS[DV]} cells on the stored 1 m lattice; each lawn piece is covered exactly; full cells are whole squares`, () => {
  const g = MW.grid, L = M.sun.storage.lattice; eq([g.spec.u0, g.spec.v0, g.spec.nu, g.spec.nv], [L.u0, L.v0, L.nu, L.nv]); eq(g.list.length, CELLS[DV]);
  for (const c of M.candidates) near(sum(g.byFramework.get(c.id), (id) => sum(g.cells.get(id).pieces.filter((p) => p.frameworkId === c.id), (p) => p.areaM2)), c.areaM2, 0.001, c.id + ' closes on its model area');
  near(sum(g.list, (c) => c.areaM2), M.getDesignExtent('all').areaM2, 0.002, 'all cells = the plantable area'); yes(g.list.every((c) => c.areaM2 > 0 && c.areaM2 <= 1 + 1e-9 && c.coverage <= 1 + 1e-9), 'no cell larger than its square');
  eq(new Set(g.list.map((c) => c.id)).size, g.list.length); yes(g.list.every((c) => c.id === cellId(c.col, c.row) && g.at(c.centre[0], c.centre[1]) === c), 'the id is the lattice index and the centre finds the cell');
  const sl = g.list.filter((c) => c.sampleMethod.includes('sliver')); yes(sl.length <= 2 && sl.every((c) => c.areaM2 < 0.01), 'at most a couple of boundary slivers have no interior sample point: ' + JSON.stringify(sl.map((c) => [c.id, c.areaM2])));
  yes(g.list.every((c) => sl.includes(c) || (!M.aHard.at(c.sample[0], c.sample[1]) && !M.aBld.at(c.sample[0], c.sample[1]))), 'every other cell is sampled on lawn, not on paving or under a building');
  REC.grid = { cells: g.list.length, fullCells: g.list.filter((c) => Math.abs(c.areaM2 - 1) < 1e-9).length, edgeCells: g.list.filter((c) => c.areaM2 < 1 - 1e-9).length, sampledAtCentre: g.list.filter((c) => c.sampleMethod === 'cell centre').length, boundarySlivers: sl.map((c) => ({ cellId: c.id, areaM2: c.areaM2 })), areaM2: sum(g.list, (c) => c.areaM2), version: g.version, perPiece: Object.fromEntries(M.candidates.map((c) => [c.id, g.byFramework.get(c.id).length])) };
});
T('A', 'Main Mall cells agree with the Phase 01 queries: querySiteAt at the sample point, and field() where the sample is the cell centre', () => {
  const cells = MW.getCells('all'), sun = M.field('sunExposure', { day: 'summer-solstice', variant: 'seasonal' }), slope = M.field('slope', {}), elev = M.field('elevation', {}); let centre = 0;
  for (const c of cells) {
    const q = M.querySiteAt(c.samplePoint[0], c.samplePoint[1], { day: 'summer-solstice', variant: 'seasonal' });
    eq([c.conditions.elevation, c.conditions.slope, c.conditions.aspect, c.conditions.sunExposure, c.conditions.proximity, c.conditions.underCrownOf], [q.elevation, q.slope, q.aspect, q.sunExposure, q.proximity, q.underCrownOf], c.cellId);
    yes(q.candidatePlantable === true || c.sampleMethod.includes('sliver'), c.cellId + ' sample is on the plantable area');
    if (c.sampleMethod !== 'cell centre') continue; centre++; const k = c.row * sun.nu + c.col;
    near(c.conditions.sunExposure.value, sun.values[k], 0.051, c.cellId + ' sun against field()'); near(c.conditions.slope.value, slope.values[k], 0.006, c.cellId + ' slope against field()'); near(c.conditions.elevation.value, elev.values[k], 0.0006, c.cellId + ' elevation against field()');
  }
  yes(centre > 1800, 'most cells are sampled at their centre: ' + centre); yes(cells.every((c) => c.conditions.soilMoisture.value === null && c.conditions.soilPH.value === null && Object.values(c.conditions.soilCharacteristics).every((d) => d.value === null)), 'observed data: all soil unknown');
  const one = cells.find((c) => c.cellId === MW.cellAt(12.72, -13.59).id); REC.cellExample = { cellId: one.cellId, col: one.col, row: one.row, samplePoint: one.samplePoint, areaM2: one.areaM2, elevation: one.conditions.elevation.value, slope: one.conditions.slope.value, sun: one.conditions.sunExposure.value, distPath: one.conditions.proximity.path.value, soilPH: one.conditions.soilPH.value, classId: one.classId, classKey: one.classKey };
});
T('A', 'Main Mall classes in one piece, one section and all pieces: areas close on the extent, numbers are the same in every extent', () => {
  const all = MW.getClassLegend('all'), ids = new Map(MW.getCells('all', { compact: true }).map((c) => [c.cellId, c.classId])); REC.classes = {};
  for (const ext of [['cp.mm.04'], ['section.4'], 'all']) { const lg = MW.getClassLegend(ext), a = M.getDesignExtent(ext).areaM2; near(sum(lg.classes, (c) => c.areaM2), a, 0.002, 'class areas of ' + ext); near(lg.scope.areaM2, a, 0.002);
    eq(lg.classes.map((c) => [c.classId, c.label]), all.classes.map((c) => [c.classId, c.label])); for (const c of MW.getCells(ext, { compact: true })) eq(c.classId, ids.get(c.cellId)); REC.classes[String(ext)] = lg.classes.map((c) => ({ classId: c.classId, label: c.label, areaM2: c.areaM2, share: c.share, cells: c.cellCount })); }
  yes(all.partial && all.soilNotInRule.soilMoisture.knownFraction === 0, 'soil unknown: a partial classification, said so'); yes(all.note.includes('not a suitability rating'));
  const n = MW.grid.list.filter((c) => c.dyn.sunExposure.value === 6).length; yes(n > 0, 'cells exactly at the 6 h limit exist on the site: ' + n); yes(MW.grid.list.filter((c) => c.dyn.sunExposure.value === 6).every((c) => c.cls.label === 'Sun ≥ 6 h'), 'and belong to the upper group');
});
T('A', 'Main Mall demo scenario and a wet patch: only the scenario changes; the site model document, fields and base query stay as they were', () => {
  const w = fresh(M); w.setScenario('vancouver-demo'); w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] });
  const a = w.getClassLegend(['section.4']); eq(a.classes.filter((c) => c.present).map((c) => c.label), ['Sun < 6 h · Moist', 'Sun ≥ 6 h · Moist']);
  // a patch placed on the real sun boundary of cp.mm.04: around a cell with 6 h or more that has a neighbour below 6 h
  const c4 = w.grid.inFrameworks(['cp.mm.04']), lowSet = new Set(c4.filter((c) => c.dyn.sunExposure.value < 6).map((c) => c.id)), edge = c4.find((c) => c.dyn.sunExposure.value >= 6 && c.areaM2 === 1 && lowSet.has(cellId(c.col - 1, c.row)) && lowSet.has(cellId(c.col - 2, c.row)));
  yes(edge, 'cp.mm.04 has a boundary between the two sun groups');
  const P = w.previewRecord({ values: { soilMoisture: 'wet' }, evidence: obs({ observedPeriod: 'assumed low spot, for the demo', kind: 'assumption' }), geometry: { type: 'Polygon', coordinates: [G.disc(edge.centre, 3.5, 32)] } });
  yes(P.ok, JSON.stringify(P.errors)); const rec = w.applyRecord(P), b = w.getClassLegend(['section.4']); eq(b.classes.filter((c) => c.present).length, 4, 'the patch crosses the sun boundary: four classes in Section 4');
  near(sum(b.classes, (c) => c.areaM2), M.getDesignExtent(['section.4']).areaM2, 0.002); REC.demo = { patchCentre: edge.centre, patch: { areaM2: P.areaM2, cells: P.cells, cellAreaM2: P.cellAreaM2 }, section4: b.classes.map((c) => ({ classId: c.classId, label: c.label, areaM2: c.areaM2 })) };
  const s = M.summarize(['cp.mm.04'], { stepM: 1 }); yes(s.soil.soilMoisture.knownFraction === 1 && s.soil.soilMoisture.valuesByAreaFraction.wet > 0.03, 'the Phase 01 area summary answers for the scenario');
  w.removeRecord(rec.id); w.setScenario('observed'); eq(M.listOverrides().length, 0); eq(JSON.stringify(M.doc), DOC0, 'site document unchanged');
  eq([sum(Array.from(M.field('slope', {}).values).filter((v) => !Number.isNaN(v))), JSON.stringify(M.querySiteAt(12.72, -13.59))], FIELD0, 'fields and the point query are as before');
});
T('C', 'Main Mall: beds over several classes and pieces close on their area; changing conditions or a bed updates what it should', () => {
  const w = fresh(M), T2 = w.tools; w.setScenario('vancouver-demo'); w.setRule({ axes: [{ field: 'sunExposure', breaks: [6] }, { field: 'soilMoisture' }] });
  T2.commit(T2.preview({ type: 'edgeBand', frameworkId: 'cp.mm.04', sides: 'both', widthM: 2.2, waveAmplitudeM: 0.7, waveLengthM: 16, demo: true }).id);
  T2.commit(T2.preview({ type: 'createBed', geometry: { type: 'Polygon', coordinates: [G.disc([12.7, -13.6], 3.2, 48)] } }).id, { conflict: 'trim-new' });
  T2.commit(T2.preview({ type: 'createBed', ring: [[24, -30], [40, -22], [36, -14], [20, -22]] }).id, { conflict: 'trim-new' });       // reaches over a path into the next pieces
  REC.realBeds = [];
  for (const b of w.beds) { const o = w.getBedOverlay(b.bedId); yes(o.closure.closed, `${b.bedId} closes: ${JSON.stringify(o.closure)}`); near(sum(o.byClass, (c) => c.areaM2), b.areaM2, 0.002); near(sum(o.regions, (r) => r.areaM2), b.areaM2, 0.002, 'merged class regions cover the bed');
    yes(o.fragments.every((f) => f.areaM2 > 0 && f.coverageOfCell <= 1 + 1e-6), 'fragments have area and never exceed their cell'); REC.realBeds.push({ bedId: b.bedId, name: b.name, areaM2: b.areaM2, pieces: b.frameworkIds, parts: b.geometry.coordinates.length, fragments: o.fragmentCount, closureDifferenceM2: o.closure.differenceM2, byClass: o.byClass.map((c) => [c.classId, c.label, c.areaM2, c.contiguousParts]) }); }
  yes(w.getBedOverlay('bed.001').classCount >= 2, 'the band along a 60 m lawn crosses the sun classes'); yes(w.beds[2].frameworkIds.length >= 2 && w.beds[2].geometry.coordinates.length >= 2, 'one bed over a path: several pieces, several parts');
  for (let i = 0; i < w.beds.length; i++) for (let j = i + 1; j < w.beds.length; j++) yes(G.areaMP(G.intersection(G.toMP(w.beds[i].geometry), G.toMP(w.beds[j].geometry))) <= 1e-4, 'beds do not overlap');
  // the lawn pieces and the paving of the site model share edges written to the millimetre; their own overlap is the floor for this check
  const hard = G.union(...M.hardscape.map((h) => G.toMP(h.geometry))), fwOnPaving = G.areaMP(G.intersection(w.tools.frameworkMP('all'), hard)); yes(fwOnPaving < 0.05, 'framework / paving overlap in the site model itself: ' + fwOnPaving); REC.frameworkOnPavingM2 = fwOnPaving;
  for (const b of w.beds) yes(G.areaMP(G.intersection(G.toMP(b.geometry), hard)) <= fwOnPaving + 1e-9, b.bedId + ' has nothing on paving beyond the rounding of the site model edges');
  const before = w.getBedOverlay('bed.002', { fragments: false }), geo = JSON.stringify(w.beds.map((b) => b.geometry));
  w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: { kind: 'assumption', date: '2026-11-20' }, geometry: { type: 'Polygon', coordinates: [G.disc([12.7, -13.6], 2, 32)] } });
  const after = w.getBedOverlay('bed.002', { fragments: false }); yes(after.byClass.some((c) => c.label.endsWith('Wet')) && !before.byClass.some((c) => c.label.endsWith('Wet')), 'a wet patch under the round bed appears in its overlay'); eq(JSON.stringify(w.beds.map((b) => b.geometry)), geo, 'no bed geometry changed');
  near(after.areaM2, before.areaM2, 0); T2.commit(T2.preview({ type: 'buffer', bedId: 'bed.002', distanceM: -0.8 }).id); const shr = w.getBedOverlay('bed.002', { fragments: false }); yes(shr.areaM2 < after.areaM2 - 10 && shr.closure.closed && shr.bedRevision === 2, 'shrinking the bed updates its overlay');
  const ctx = w.getDesignContext(), w2 = fresh(M), r = w2.importContext(JSON.parse(JSON.stringify(ctx))); eq([r.ok, r.beds, r.overlayMatchesFile], [true, 3, true], 'the real context re-imports with the same overlay'); w2.setScenario('observed');
  REC.context = { bytes: JSON.stringify(ctx).length, cells: ctx.cells.length, beds: ctx.beds.length, fragments: sum(Object.values(ctx.overlay.byBed), (o) => o.fragments.length), summary: ctx.overlay.summary };
  w.setScenario('observed'); eq(JSON.stringify(M.doc), DOC0, 'site document unchanged after all of it');
});
T('C', 'Main Mall performance: grid, first classification, an overlay and a context export stay interactive', () => {
  const t = (fn) => { const a = performance.now(); fn(); return Math.round(performance.now() - a); }; let w;
  const tg = t(() => { w = fresh(M); w.grid.list.length; }), tc = t(() => w.getClassLegend()), tr = t(() => { w.setSun('winter-solstice', 'seasonal'); w.getClassLegend(); });
  w.tools.commit(w.tools.preview({ type: 'wholePiece', extentIds: ['cp.mm.04'] }).id); const to = t(() => w.getBedOverlay('bed.001')), tx = t(() => JSON.stringify(w.getDesignContext()));
  REC.performanceMs = { grid: tg, firstClassification: tc, reclassifyOnDateChange: tr, overlayOf532m2Bed: to, contextExport: tx }; yes(tg < 3000 && tc < 4000 && tr < 1500 && to < 3000 && tx < 4000, JSON.stringify(REC.performanceMs)); w.setScenario('observed');
});

// ================================================================ D. site data 1.1: the corrected plantable framework
// Version 1.0 of the site data dropped 43.8 m2 of existing lawn at the section seams (docs/phase-02/PLANTABLE_AUDIT.md).
// These tests compare the two data versions side by side and read a design exported on 1.0.
if (DV !== '1.0.0') {
  const M10 = await SiteModel.load(DATA['1.0']), W10 = fresh(M10), OLD = await (await fetch('fixtures/design-context-site-data-1.0.json')).json();
  const SEAM = (u) => (u >= 60.5 && u <= 64.5) || (u >= 132.5 && u <= 146.5), fwArea = (m) => m.getDesignExtent('all').areaM2;
  T('D', 'Site data 1.1: the lawn that 1.0 dropped is plantable (two triangles at the diagonal path, two strips at the cairn); paving is not', () => {
    const lawn = [[138.5, 5.5, 'cp.mm.05'], [140.6, 6.4, 'cp.mm.05'], [136.0, -5.5, 'cp.mm.06'], [134.6, -6.5, 'cp.mm.06'], [62.5, 5.0, 'cp.mm.03a'], [63.0, 5.0, 'cp.mm.03b'], [62.5, -5.0, 'cp.mm.03a'], [63.0, -5.0, 'cp.mm.03b']];
    for (const [u, v, id] of lawn) { const [x, y] = M.xy(u, v), q = M.querySiteAt(x, y), q0 = M10.querySiteAt(x, y);
      eq([q.candidatePlantable, q.candidateId, q.surface, q.softscapeType], [true, id, 'softscape', 'Lawn'], `(${u}, ${v}) in 1.1`); eq([q0.candidatePlantable, q0.candidateId, q0.surface, q0.softscapeType], [false, null, 'softscape', 'Lawn'], `(${u}, ${v}) in 1.0: lawn, yet not plantable`);
      const c = MW.cellAt(x, y); yes(c && c.frameworkIds.includes(id) && G.pointInMP(G.toMP(M.byId.get(id).geometry), x, y), `a cell of ${id} covers (${u}, ${v})`); yes(MW.cellJSON(c).classId, 'and it has a class'); }
    for (const [u, v] of [[137.5, 0], [134.2, -4], [141, 4], [62.76, 0], [123.0, 0.2]]) { const [x, y] = M.xy(u, v), q = M.querySiteAt(x, y); eq([q.candidatePlantable, q.surface], [false, 'hardscape'], `paving at (${u}, ${v})`); }
    REC.dataVersion = { tested: DV, geometryVersion: M.doc.site.geometryVersion, supersedes: M.doc.site.supersedes.map((s) => [s.dataVersion, s.geometryVersion]), frameworkRule: M.doc.site.plantableFramework.rule };
  });
  T('D', 'Site data 1.1: same piece ids, lawns and sections; every 1.0 piece lies inside its 1.1 piece; the framework is the whole central lawn minus paving', () => {
    eq(M.candidates.map((c) => [c.id, c.lawnId, c.sectionId]), M10.candidates.map((c) => [c.id, c.lawnId, c.sectionId])); const per = {};
    for (const c of M10.candidates) { const n = M.byId.get(c.id), a = G.toMP(c.geometry), b = G.toMP(n.geometry); yes(G.areaMP(G.difference(a, b)) < 1e-4, c.id + ' of 1.0 inside 1.1'); per[c.id] = { v10: c.areaM2, v11: n.areaM2, addedM2: n.areaM2 - c.areaM2 }; }
    near(per['cp.mm.05'].addedM2, 18.59, 0.02); near(per['cp.mm.06'].addedM2, 18.21, 0.02); near(per['cp.mm.03a'].addedM2 + per['cp.mm.03b'].addedM2, 6.96, 0.02); for (const id of ['cp.mm.01', 'cp.mm.02', 'cp.mm.04']) near(per[id].addedM2, 0, 0.005, id + ' unchanged');
    near(fwArea(M) - fwArea(M10), 43.76, 0.03, 'area added');
    const fw = MW.tools.frameworkMP('all'), hard = G.union(...M.hardscape.map((h) => G.toMP(h.geometry))), lawn = G.difference(G.union(...M.lawns.map((l) => G.toMP(M.byId.get(l.softscapeId).geometry))), hard);
    near(G.areaMP(fw), G.areaMP(lawn), 0.05, 'framework = central lawn minus paving'); // both are written to the millimetre: about 700 m of shared edges leave slivers of a few cm2
    const out = [G.areaMP(G.difference(lawn, fw)), G.areaMP(G.difference(fw, lawn))]; yes(out[0] < 0.05, 'no central lawn outside the framework: ' + out[0]); yes(out[1] < 0.05, 'no framework outside the lawn: ' + out[1]);
    for (let i = 0; i < M.candidates.length; i++) for (let j = i + 1; j < M.candidates.length; j++) yes(G.areaMP(G.intersection(G.toMP(M.candidates[i].geometry), G.toMP(M.candidates[j].geometry))) < 1e-4, 'pieces do not overlap');
    eq([M.doc.sections, M.hardscape, M.softscape, M.trees.length, M.doc.site.terrainVersion, M.sun.analysisVersion], [M10.doc.sections, M10.hardscape, M10.softscape, M10.trees.length, M10.doc.site.terrainVersion, M10.sun.analysisVersion], 'sections, paving, softscape, terrain and sun analysis are the 1.0 data');
    REC.framework = { v10AreaM2: fwArea(M10), v11AreaM2: fwArea(M), perPiece: per, centralLawnMinusPavingM2: G.areaMP(lawn), lawnOutsideFrameworkM2: out[0], frameworkOutsideLawnM2: out[1] };
  });
  T('D', 'Site data 1.1 cells: every 1.0 cell is kept with the same id; cells grow or appear only at the two seams and account for the added area; elsewhere sample points and classes are identical', () => {
    const g = MW.grid, g0 = W10.grid, cj = new Map(MW.getCells('all', { compact: true }).map((c) => [c.cellId, c])), cj0 = new Map(W10.getCells('all', { compact: true }).map((c) => [c.cellId, c]));
    let grown = 0, grownM2 = 0, moved = 0, reclassed = 0, same = 0;
    for (const c of g0.list) { const n = g.cells.get(c.id); yes(n, c.id + ' still exists'); yes(n.areaM2 >= c.areaM2 - 1e-9, c.id + ' did not shrink');
      if (n.areaM2 > c.areaM2 + 1e-9) { grown++; grownM2 += n.areaM2 - c.areaM2; yes(SEAM(M.uv(n.centre[0], n.centre[1])[0]), c.id + ' grew away from a seam'); if (JSON.stringify(n.sample) !== JSON.stringify(c.sample)) moved++; if (cj.get(c.id).classKey !== cj0.get(c.id).classKey) reclassed++; }
      else { same++; eq([n.sample, cj.get(c.id).classKey, cj.get(c.id).classId], [c.sample, cj0.get(c.id).classKey, cj0.get(c.id).classId], c.id + ' unchanged cell'); } }
    const added = g.list.filter((c) => !g0.cells.has(c.id)); yes(added.every((c) => SEAM(M.uv(c.centre[0], c.centre[1])[0])), 'new cells only at the seams');
    near(grownM2 + sum(added, (c) => c.areaM2), fwArea(M) - fwArea(M10), 0.003, 'grown + new cells = added area'); near(sum(g.list, (c) => c.areaM2), fwArea(M), 0.002, 'cells close on the framework');
    const lg = MW.getClassLegend('all'), lg0 = W10.getClassLegend('all'); near(sum(lg.classes, (c) => c.areaM2), fwArea(M), 0.002, 'class areas close'); eq(lg.classes.map((c) => [c.classId, c.label]), lg0.classes.map((c) => [c.classId, c.label]), 'same classes, same numbers');
    REC.cells11 = { v10: g0.list.length, v11: g.list.length, unchanged: same, grown, grownM2, added: added.length, addedM2: sum(added, (c) => c.areaM2), grownCellsWhoseSamplePointMoved: moved, grownCellsWhoseClassChanged: reclassed, classes: lg.classes.map((c) => ({ classId: c.classId, label: c.label, v10M2: (lg0.classes.find((k) => k.classId === c.classId) || {}).areaM2, v11M2: c.areaM2 })) };
  });
  T('D', 'Site data 1.1 beds and overlay at the diagonal path: a whole-piece bed reaches the paving edge, a bed drawn across the path keeps the path clear, overlays close', () => {
    const w = fresh(M), T2 = w.tools, hard = G.union(...M.hardscape.map((h) => G.toMP(h.geometry))), xy = (pts) => pts.map(([u, v]) => M.xy(u, v)); REC.seamBeds = [];
    const whole = T2.commit(T2.preview({ type: 'wholePiece', extentIds: ['cp.mm.05'] }).id); near(w.beds[0].areaM2, M.byId.get('cp.mm.05').areaM2, 0.002, 'whole piece 05'); yes(G.pointInMP(G.toMP(w.beds[0].geometry), ...M.xy(138.5, 5.5)), 'the bed holds the former gap');
    T2.remove(w.beds[0].bedId);
    const tri = T2.preview({ type: 'createBed', ring: xy([[136.9, 6.3], [140.4, 6.3], [136.9, 2.4]]) }), tj = proposalJSON(tri); yes(tj.ok && !tj.cutOffByFramework, 'a triangle drawn inside the former gap of lawn 05 is wholly plantable: ' + JSON.stringify(tj.errors)); near(tj.areaM2, 3.5 * 3.9 / 2, 0.001); eq(tj.frameworkIds, ['cp.mm.05']); T2.commit(tri.id);
    const across = T2.preview({ type: 'createBed', ring: xy([[133.5, -4.5], [143.5, -4.5], [143.5, -1], [133.5, -1]]) }), aj = proposalJSON(across); yes(aj.ok && aj.cutOffByFramework && aj.cutOffByFramework.areaM2 > 9, 'the path is cut out of a bed drawn across it: ' + JSON.stringify(aj.cutOffByFramework && aj.cutOffByFramework.areaM2)); eq(aj.frameworkIds, ['cp.mm.05', 'cp.mm.06']); near(aj.areaM2 + aj.cutOffByFramework.areaM2, 35, 0.002, 'kept + cut = drawn'); T2.commit(across.id);
    for (const b of w.beds) { const o = w.getBedOverlay(b.bedId); yes(o.closure.closed, b.bedId + ' closes: ' + JSON.stringify(o.closure)); near(sum(o.byClass, (c) => c.areaM2), b.areaM2, 0.002); yes(G.areaMP(G.intersection(G.toMP(b.geometry), hard)) < 0.05, b.bedId + ' has nothing on paving');
      REC.seamBeds.push({ bedId: b.bedId, areaM2: b.areaM2, pieces: b.frameworkIds, parts: b.geometry.coordinates.length, fragments: o.fragmentCount, closureDifferenceM2: o.closure.differenceM2, classes: o.byClass.map((c) => [c.classId, c.areaM2]) }); }
    yes(w.beds[1].geometry.coordinates.length === 2, 'two parts, one on each side of the path');
    // the same two outlines on site data 1.0: most of the triangle is refused, the bed across the path loses lawn
    const t0 = proposalJSON(W10.tools.preview({ type: 'createBed', ring: xy([[136.9, 6.3], [140.4, 6.3], [136.9, 2.4]]) })), a0 = proposalJSON(W10.tools.preview({ type: 'createBed', ring: xy([[133.5, -4.5], [143.5, -4.5], [143.5, -1], [133.5, -1]]) }));
    yes(t0.areaM2 < tj.areaM2 - 3 && a0.areaM2 < aj.areaM2 - 5, 'on 1.0 the same outlines keep less: ' + JSON.stringify([t0.areaM2, a0.areaM2])); REC.seamBeds10 = { triangleM2: t0.areaM2, acrossM2: a0.areaM2 }; W10.tools.cancel && W10.tools.pending.clear();
  });
  T('D', 'A design exported on site data 1.0 opens on 1.1: beds and records as drawn, cells and overlay recomputed, areas close; an unknown version is still refused', () => {
    eq(OLD.site.modelVersions.geometry, M10.doc.site.geometryVersion, 'the fixture was exported on 1.0'); const w = fresh(M), r = w.importContext(JSON.parse(JSON.stringify(OLD)));
    eq([r.ok, r.migratedFrom, r.beds], [true, '1.0.0', OLD.beds.length]); yes(r.warnings.some((t) => t.includes('site data 1.0.0')), 'the user is told: ' + r.warnings.join(' | '));
    eq(w.beds.map((b) => [b.bedId, b.name, b.geometry, b.areaM2]), OLD.beds.map((b) => [b.bedId, b.name, b.geometry, b.areaM2]), 'bed ids, names, outlines and areas as in the file');
    eq(w.scenario.records.filter((k) => k.level === 'user').map((k) => [k.id, k.values]), OLD.scenarios.find((s) => s.id === OLD.activeScenarioId).records.filter((k) => k.level === 'user').map((k) => [k.id, k.values]), 'condition records as in the file');
    REC.oldDesign = { file: 'tests/fixtures/design-context-site-data-1.0.json', beds: [] };
    for (const b of w.beds) { const o = w.getBedOverlay(b.bedId, { fragments: false }), f = OLD.overlay.byBed[b.bedId]; yes(o.closure.closed, b.bedId + ' closes'); near(o.areaM2, f.areaM2, 1e-6, b.bedId + ' area');
      const now = Object.fromEntries(o.byClass.map((c) => [c.label, c.areaM2])), was = Object.fromEntries(f.byClass.map((c) => [c.label, c.areaM2])); let moved = 0; for (const k of new Set([...Object.keys(now), ...Object.keys(was)])) moved += Math.abs((now[k] || 0) - (was[k] || 0)) / 2;
      yes(moved < 0.02 * o.areaM2, b.bedId + ': less than 2 % of the bed changes class after the recomputation (' + moved.toFixed(4) + ' m2)'); REC.oldDesign.beds.push({ bedId: b.bedId, areaM2: o.areaM2, fileAreaM2: f.areaM2, areaThatChangedClassM2: moved, sameClassAreasAsFile: r.overlayCheck.find((c) => c.bedId === b.bedId).sameClasses }); }
    w.undo(); eq(w.beds.length, 0, 'the import can be undone');
    const bad = JSON.parse(JSON.stringify(OLD)); bad.site.modelVersions.geometry = 'ffff000011112222'; const e = throws(() => fresh(M).importContext(bad), 'INCOMPATIBLE'); yes(e.message.includes('geometry version'), e.message);
    const lat = JSON.parse(JSON.stringify(OLD)); lat.grid.u0 += 0.5; throws(() => fresh(M).importContext(lat), 'INCOMPATIBLE', 'another lattice');
    // the other way round is refused when a bed uses the added lawn
    const w1 = fresh(M); w1.tools.commit(w1.tools.preview({ type: 'createBed', ring: [[136.9, 6.3], [140.4, 6.3], [136.9, 2.4]].map(([u, v]) => M.xy(u, v)) }).id); const e2 = throws(() => fresh(M10).importContext(w1.getDesignContext({ cells: false, fragments: false })), 'INCOMPATIBLE', '1.1 design on 1.0'); REC.oldDesign.newDesignOnOldData = e2.message;
  });
  T('D', 'A design saved in the browser on site data 1.0 is restored on 1.1 and says so; a design saved for an unknown geometry is left alone', () => {
    const st = mem(), a = new DesignWorkspace(M10, { storage: st, today: '2026-11-29' }); a.tools.commit(a.tools.preview({ type: 'createBed', ring: [[100, -3], [108, -3], [108, 3], [100, 3]].map(([u, v]) => M.xy(u, v)) }).id); a.save();
    const b = new DesignWorkspace(M, { storage: st, today: '2026-11-29' }), r = b.load(); eq([r.restored, r.migratedFrom, r.beds], [true, '1.0.0', 1]); near(b.beds[0].areaM2, 48, 0.001); yes(b.getBedOverlay(b.beds[0].bedId, { fragments: false }).closure.closed, 'restored bed closes');
    const raw = JSON.parse(st.getItem(a.storageKey)); raw.versions.geometry = 'ffff000011112222'; st.setItem(a.storageKey, JSON.stringify(raw)); const c = new DesignWorkspace(M, { storage: st, today: '2026-11-29' }), r2 = c.load(); eq([r2.restored, r2.stale, c.beds.length], [false, true, 0]);
  });
}

const ok = results.filter((r) => r.ok).length;
document.querySelector('#count').textContent = `${ok}/${results.length}`;
document.querySelector('#list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} [${r.gate}] ${r.name}${r.ok ? '' : ' -> ' + r.detail.replace(/</g, '&lt;')}</div>`).join('');
const round = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v)));
window.DESIGN_TESTS = { ok, total: results.length, dataVersion: DV, results, record: round(REC), soilInputs: SOIL_INPUTS.map((s) => s.key), proposalShape: Object.keys(proposalJSON({ id: 'x', op: 'x', target: null, errors: [], warnings: [], conflicts: [], geometry: [] })) };
document.querySelector('#summary').dataset.done = '1';
