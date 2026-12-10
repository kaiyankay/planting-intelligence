// Classification study on the real Main Mall cells (run by tools/phase02_1/classification_study.py through headless Chrome).
// Everything here is computed from the site model as it is: observed scenario, soil unknown.
const { SiteModel } = await import('/src/site/model.js');
const { DesignWorkspace } = await import('/src/design/workspace.js');
const { classify, normalizeRule } = await import('/src/design/cells.js');
const { kmeans, adjustedRand, patches } = await import('/src/design/cluster.js');
const site = await SiteModel.load('/data/main-mall/v1.1/'), ws = new DesignWorkspace(site, { scheme: 'habitat', today: '2026-11-29' }); ws._ensure();
const g = ws.grid, L = g.list, total = L.reduce((a, c) => a + c.areaM2, 0), r = (v, d = 3) => Math.round(v * 10 ** d) / 10 ** d;
const lawns = ws.lawns, lawnOf = new Map(); for (const l of lawns) for (const id of l.ids) lawnOf.set(id, l.name);
const cellLawn = (c) => lawnOf.get(c.frameworkIds[0]);
const out = { ran: new Date().toISOString(), site: site.id, dataVersion: site.doc.site.dataVersion, cells: L.length, areaM2: r(total, 1), scenario: 'observed (soil unknown)', lawns: lawns.map((l) => ({ name: l.name, lawnId: l.lawnId, ids: l.ids, areaM2: l.areaM2 })) };

// ---- 1. rule-based candidates
const X = ws._axisExtra();
function ruleStats(name, axes, day = 'summer-solstice', variant = 'seasonal', note = '') {
  ws.setSun(day, variant); ws._ensure(); const rule = normalizeRule({ axes, day, variant }, X), lab = L.map((c) => classify(rule, (f) => g.value(c, f), X));
  const by = new Map(); for (let i = 0; i < L.length; i++) { const e = by.get(lab[i].key) || { key: lab[i].key, label: lab[i].label, sort: lab[i].sort, areaM2: 0, cells: 0, byLawn: {} }; e.areaM2 += L[i].areaM2; e.cells++; const ln = cellLawn(L[i]); e.byLawn[ln] = (e.byLawn[ln] || 0) + L[i].areaM2; by.set(lab[i].key, e); }
  const classes = [...by.values()].sort((a, b) => { for (let i = 0; i < a.sort.length; i++) if (a.sort[i] !== b.sort[i]) return a.sort[i] - b.sort[i]; return 0; });
  const P = patches(L, lab.map((l) => l.key), 4), shares = classes.map((c) => c.areaM2 / total);
  return { name, note, day, variant, axes, classCount: classes.length, classes: classes.map((c) => ({ label: c.label, areaM2: r(c.areaM2, 1), share: r(c.areaM2 / total), cells: c.cells, byLawnM2: Object.fromEntries(Object.entries(c.byLawn).map(([k, v]) => [k, r(v, 1)])) })),
    keyLabels: Object.fromEntries(classes.map((c) => [c.key, c.label])), largestShare: r(Math.max(...shares)), smallestShare: r(Math.min(...shares)), classesUnder2pct: shares.filter((s) => s < 0.02).length, patchCount: P.count, patchesUnder4m2: P.smallCount, areaShareInPatchesUnder4m2: r(P.smallShare), labels: lab.map((l) => l.key) };
}
const SUN = (b) => ({ field: 'sunExposure', breaks: b });
const R = {};
R.phase02 = ruleStats('Phase 02 default: sun, one limit at 6 h', [SUN([6])]);
R.light36 = ruleStats('Light: sun at 3 h and 6 h', [SUN([3, 6])]);
R.light46 = ruleStats('Light: sun at 4 h and 6 h', [SUN([4, 6])]);
R.light246 = ruleStats('Light: sun at 2, 4 and 6 h', [SUN([2, 4, 6])]);
R.habitat = ruleStats('Habitat (soil unknown): sun 3 / 6 h × tree crowns', [SUN([3, 6]), { field: 'underCrown' }]);
R.habitatSlope = ruleStats('Habitat + slope 5 %', [SUN([3, 6]), { field: 'underCrown' }, { field: 'slope', breaks: [5] }]);
R.spatial = ruleStats('Spatial: path edge 1 m × tree crowns × slope 5 %', [{ field: 'proximity.path', breaks: [1] }, { field: 'underCrown' }, { field: 'slope', breaks: [5] }]);
R.spatialNoSlope = ruleStats('Spatial without slope: path edge 1 m × tree crowns', [{ field: 'proximity.path', breaks: [1] }, { field: 'underCrown' }]);
R.everything = ruleStats('Everything combined: sun 3 / 6 × crowns × path 1 m × slope 5 %', [SUN([3, 6]), { field: 'underCrown' }, { field: 'proximity.path', breaks: [1] }, { field: 'slope', breaks: [5] }]);
// other days and canopy assumptions for the light rule
R.light36_equinox = ruleStats('Light 3 / 6 h on the autumn equinox, seasonal canopy', [SUN([3, 6])], 'autumn-equinox', 'seasonal');
R.light36_spring = ruleStats('Light 3 / 6 h on the spring equinox (deciduous crowns bare)', [SUN([3, 6])], 'spring-equinox', 'seasonal');
R.light36_winter = ruleStats('Light 3 / 6 h on the winter solstice', [SUN([3, 6])], 'winter-solstice', 'seasonal');
R.light36_bld = ruleStats('Light 3 / 6 h, Jun 21, buildings only (no crowns)', [SUN([3, 6])], 'summer-solstice', 'buildingsOnly');
ws.setSun('summer-solstice', 'seasonal'); ws._ensure();
// sensitivity of the light rule to its limits: share of the area that changes class when each limit moves by ±0.5 h
const sens = {}; for (const [n, b] of [['3/6', [3, 6]], ['4/6', [4, 6]]]) { const base = L.map((c) => classify(normalizeRule({ axes: [SUN(b)] }), (f) => g.value(c, f)).key); sens[n] = {}; for (const d of [-0.5, 0.5]) { const alt = L.map((c) => classify(normalizeRule({ axes: [SUN(b.map((v) => v + d))] }), (f) => g.value(c, f)).key); let ch = 0; for (let i = 0; i < L.length; i++) if (alt[i] !== base[i]) ch += L[i].areaM2; sens[n][(d > 0 ? '+' : '') + d + ' h'] = r(ch / total); } }
out.rules = Object.fromEntries(Object.entries(R).map(([k, v]) => { const { labels, keyLabels, ...rest } = v; return [k, rest]; })); out.lightLimitSensitivity = sens;

// ---- 2. k-means on standardised numeric features
const F = { sunSummer: (c) => c.sunAll['summer-solstice'].seasonal, sunEquinox: (c) => c.sunAll['autumn-equinox'].seasonal, sunWinter: (c) => c.sunAll['winter-solstice'].seasonal, slope: (c) => c.base.slope.value, crownEdge: (c) => c.base.proximity.treeCrown.value, pathEdge: (c) => c.base.proximity.path.value };
const SETS = { light: ['sunSummer', 'sunEquinox', 'sunWinter'], habitat: ['sunSummer', 'sunEquinox', 'sunWinter', 'crownEdge'], all: ['sunSummer', 'sunEquinox', 'sunWinter', 'crownEdge', 'slope', 'pathEdge'] };
out.kmeans = { method: 'z-scored features, equal weights, k-means++ from mulberry32 seed 20261129, 8 restarts, Lloyd until stable; cells with a missing feature left out', missing: {}, runs: [] };
const KL = {};
for (const [set, names] of Object.entries(SETS)) {
  const rows = L.map((c) => names.map((n) => F[n](c))), miss = rows.filter((x) => x.some((v) => v === null || v === undefined || Number.isNaN(v))).length; out.kmeans.missing[set] = miss;
  for (const k of [3, 4, 5, 6]) {
    const km = kmeans(rows, k), P = patches(L, km.labels, 4), km2 = kmeans(rows, k, { seed: 7 }), noisy = kmeans(rows.map((x, i) => x.map((v, j) => v + (((i * 31 + j * 17) % 11) - 5) * 0.02 * km.sd[j])), k);
    // sensitivity to inputs: leave one feature out
    const loo = {}; if (names.length > 2) for (let j = 0; j < names.length; j++) loo[names[j]] = r(adjustedRand(km.labels, kmeans(rows.map((x) => x.filter((_, q) => q !== j)), k).labels));
    const run = { features: set, featureNames: names, k, sizesCells: km.sizes, sharesByArea: km.sizes.map((_, q) => r(L.reduce((a, c, i) => a + (km.labels[i] === q ? c.areaM2 : 0), 0) / total)), centres: km.centres.map((c) => Object.fromEntries(c.map((v, j) => [names[j], r(v, 2)]))), inertiaPerCellFeature: r(km.inertiaPerCell, 4), iterations: km.iterations,
      patchCount: P.count, patchesUnder4m2: P.smallCount, areaShareInPatchesUnder4m2: r(P.smallShare), sameAsOtherSeedARI: r(adjustedRand(km.labels, km2.labels)), sameUnderInputNoiseARI: r(adjustedRand(km.labels, noisy.labels)), leaveOneFeatureOutARI: loo,
      agreementWithRulesARI: { light36: r(adjustedRand(km.labels, R.light36.labels)), light46: r(adjustedRand(km.labels, R.light46.labels)), habitat: r(adjustedRand(km.labels, R.habitat.labels)), spatial: r(adjustedRand(km.labels, R.spatial.labels)) } };
    out.kmeans.runs.push(run); KL[set + k] = km.labels;
  }
}
// ---- 3. maps: per cell, the label of each compared grouping (for the figures)
const pick = { phase02: R.phase02.labels, light36: R.light36.labels, light46: R.light46.labels, habitat: R.habitat.labels, spatial: R.spatial.labels, spatialNoSlope: R.spatialNoSlope.labels, kmLight3: KL.light3, kmHabitat4: KL.habitat4, kmAll4: KL.all4, kmAll6: KL.all6 };
out.maps = { labelText: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.keyLabels])), cellUV: L.map((c) => [c.col + g.spec.u0, c.row + g.spec.v0]), polygonsUV: L.map((c) => c.mpUV.map((p) => p[0].map((q) => [r(q[0], 2), r(q[1], 2)]))), lawn: L.map(cellLawn), labels: pick, sunSummer: L.map((c) => F.sunSummer(c)),
  frameworkUV: site.candidates.map((c) => ({ id: c.id, ring: c.geometry.coordinates[0].map((q) => site.uv(q[0], q[1]).map((v) => r(v, 2))) })) };
return out;
