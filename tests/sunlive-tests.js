// Tests of the sun analysis the page runs when the designer removes an existing tree (src/site/sunlive.js), on the real
// Scarfe courtyard data: the published sun.bin and the shade base written by tools/site/build_sun_base.py.
// Nothing here is a fixture: every number is read from data/scarfe or computed by the module under test.
//   A. with every tree standing, the page computes the published planes again, cell for cell
//   B. a removed tree only ever adds sun, only where its shadow can reach, and only in the variants that hold its crown
//   C. putting the tree back gives the published planes again; the published buffer is never written
//   D. the site model: what stands, what the placement engine is given, the version tag of a recomputed analysis
import { SiteModel } from '../src/site/model.js';
import { SunLive } from '../src/site/sunlive.js';

const results = [];
const T = (name, fn) => { try { const d = fn(); results.push({ name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d) }); } catch (e) { results.push({ name, ok: false, detail: String(e.stack || e).slice(0, 400) }); } };
const eq = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };

const BASE = '../data/scarfe/';
const M = await SiteModel.load(BASE), L = await SunLive.load(BASE + 'sun-base.json');
const S = M.sun, N = S.storage.planeSize, PUB = M.sunBuf, COPY = new Uint8Array(PUB), lat = S.storage.lattice;
const plane = (buf, day, v) => { const d = S.days.find((x) => x.id === day), o = d.planes[v] * N; return buf.subarray(o, o + N); };
const diff = (a, b) => { let n = 0, max = 0, less = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { n++; max = Math.max(max, Math.abs(a[i] - b[i])); if (a[i] < b[i]) less++; } return { n, max, less }; };
const DAYS = S.days.map((d) => d.id), VARS = ['buildingsOnly', 'seasonal', 'allCanopy'];
const info = [];

// ---------------------------------------------------------------- A
T('A1 the base belongs to this analysis and to this lattice', () => { eq(L.meta.forSunAnalysis, S.analysisVersion, 'analysis version'); eq([L.meta.lattice.nu, L.meta.lattice.nv, L.meta.lattice.u0, L.meta.lattice.v0], [lat.nu, lat.nv, lat.u0, lat.v0], 'lattice'); eq(L.meta.days.map((d) => [d.id, d.samples.length]), S.days.map((d) => [d.id, d.samples]), 'days and samples'); });
const all = L.compute(PUB, S, new Set());
T('A2 every tree standing: all twelve planes equal the published ones, cell for cell', () => { for (const d of DAYS) for (const v of VARS) { const r = diff(plane(all.buf, d, v), plane(PUB, d, v)); if (r.n) return `${d}.${v}: ${r.n} cells differ, up to ${r.max / 10} h`; } info.push(`every tree standing: 12 planes × ${N} cells identical to sun.bin · ${all.ms} ms`); });
T('A3 the base file says the same of itself', () => eq(L.meta.check.cellsThatDifferAnywhere, 0, 'check written by the build'));
T('A4 a tree of the site model without a usable crown is not in the analysis and changes nothing', () => { const out = M.trees.filter((t) => !L.has(t.id)); for (const t of out) yes(!t.present || t.heightM.value == null || t.crownRadiusM.value == null || t.crownBaseM.value == null || t.heightM.value - t.crownBaseM.value <= 0.2, `${t.id} has a crown but is not in the base`); if (out.length) { const r = L.compute(PUB, S, new Set(out.map((t) => t.id))); for (const d of DAYS) for (const v of VARS) eq(diff(plane(r.buf, d, v), plane(PUB, d, v)).n, 0, `${d}.${v}`); } info.push(`${Object.keys(L.meta.trees).length} of ${M.trees.length} trees of the site model are in the analysis`); });

// ---------------------------------------------------------------- B. the tallest deciduous tree and the tallest evergreen of the study area
const study = M.trees.filter((t) => t.inStudyArea && L.has(t.id)), tallest = (habit) => study.filter((t) => t.leafHabit.value === habit).sort((a, b) => b.heightM.value - a.heightM.value)[0];
const DEC = tallest('deciduous'), EVG = tallest('evergreen');
const cellXY = (i) => M.xy(lat.u0 + (i % lat.nu) + 0.5, lat.v0 + Math.floor(i / lat.nu) + 0.5);
for (const [t, word] of [[DEC, 'deciduous'], [EVG, 'evergreen']]) {
  if (!t) { T(`B  no ${word} tree with a crown in the study area`, () => 'nothing to test'); continue; }
  const r = L.compute(PUB, S, new Set([t.id])), c = t.geometry.coordinates, name = `${t.commonName || t.taxon} (${t.heightM.value} m, ${word})`;
  T(`B1 ${name} removed: buildings-only planes do not change`, () => { for (const d of DAYS) eq(diff(plane(r.buf, d, 'buildingsOnly'), plane(PUB, d, 'buildingsOnly')).n, 0, d); });
  T(`B2 ${name} removed: no cell loses sun, and some cell gains`, () => { let gain = 0; for (const d of DAYS) for (const v of ['seasonal', 'allCanopy']) { const x = diff(plane(r.buf, d, v), plane(PUB, d, v)); if (x.less) return `${d}.${v}: ${x.less} cells have less sun without the tree`; gain += x.n; } yes(gain > 0, 'a tree with a crown shades at least one cell'); });
  T(`B3 ${name} removed: every changed cell lies within the longest shadow the tree can cast`, () => { const reach = (t.heightM.value + 3) / Math.tan((5 * Math.PI) / 180) + t.crownRadiusM.value + 2; let far = 0; for (const d of DAYS) for (const v of ['seasonal', 'allCanopy']) { const a = plane(r.buf, d, v), b = plane(PUB, d, v); for (let i = 0; i < N; i++) if (a[i] !== b[i]) { const p = cellXY(i); far = Math.max(far, Math.hypot(p[0] - c[0], p[1] - c[1])); } } yes(far <= reach, `a cell ${far.toFixed(1)} m away changed; the shadow reaches ${reach.toFixed(1)} m`); });
  if (word === 'deciduous') T(`B4 ${name} removed: the seasonal variant changes only on the days it is in leaf`, () => { for (const d of S.days) { const n = diff(plane(r.buf, d.id, 'seasonal'), plane(PUB, d.id, 'seasonal')).n; if (!d.deciduousInLeaf && n) return `${d.id}: ${n} cells changed while the tree is bare`; } });
  T(`B5 ${name} removed: under its own crown the summer sun rises`, () => { const before = M.sunHours(c[0], c[1], 'summer-solstice', 'allCanopy'); M.setSunPlanes(r.buf, 'test'); const after = M.sunHours(c[0], c[1], 'summer-solstice', 'allCanopy'); M.setSunPlanes(null); yes(after > before, `${before} h -> ${after} h at the trunk`); info.push(`${name} removed: ${before} h -> ${after} h of summer sun at its trunk (all crowns opaque) · ${r.ms} ms`); });
}

// ---------------------------------------------------------------- C
T('C1 the published buffer was never written', () => eq(diff(PUB, COPY).n, 0, 'cells of sun.bin changed in memory'));
T('C2 remove, then put back: the published planes again', () => { const r = L.compute(PUB, S, new Set()); eq(diff(r.buf, PUB).n, 0, 'cells'); });
T('C3 removing two trees gives at least the sun of removing either', () => { if (!DEC || !EVG) return; const a = L.compute(PUB, S, new Set([DEC.id])).buf, b = L.compute(PUB, S, new Set([EVG.id])).buf, ab = L.compute(PUB, S, new Set([DEC.id, EVG.id])).buf; for (let i = 0; i < ab.length; i++) if (ab[i] < a[i] || ab[i] < b[i]) return `plane cell ${i}: ${ab[i]} with both removed, ${a[i]} and ${b[i]} with one`; });

// ---------------------------------------------------------------- D. the site model
T('D1 a removed tree no longer stands: crown cover, crown distance and the placement document', () => {
  const t = DEC || EVG, c = t.geometry.coordinates, n0 = M.liveTrees.length, doc0 = M.placementDoc; yes(doc0 === M.doc, 'no tree removed: the placement document is the site document itself');
  yes(M.querySiteAt(c[0], c[1], {}).underCrownOf.includes(t.id), 'under its crown before');
  yes(M.setRemovedTrees([t.id]) === true, 'the set changed'); yes(M.setRemovedTrees([t.id]) === false, 'the same set again is no change');
  eq(M.liveTrees.length, n0 - 1, 'standing trees'); yes(!M.querySiteAt(c[0], c[1], {}).underCrownOf.includes(t.id), 'not under its crown after');
  yes(M.trees.includes(t) && M.doc.layers.existingTrees.includes(t), 'the record keeps the tree'); yes(!M.placementDoc.layers.existingTrees.some((x) => x.id === t.id), 'the placement engine is not given the tree'); eq(M.placementDoc.layers.existingTrees.length, M.doc.layers.existingTrees.length - 1, 'only that tree is left out');
  M.setRemovedTrees([]); eq(M.liveTrees.length, n0, 'standing again'); yes(M.placementDoc === M.doc, 'the site document again');
});
T('D2 a recomputed analysis carries its own version; the published one comes back unchanged', () => { const v0 = M.sun.analysisVersion; M.setSunPlanes(new Uint8Array(PUB), 'trees.x'); eq(M.sun.analysisVersion, v0 + '+trees.x', 'tagged'); yes(M.sunRecomputed, 'recomputed'); M.setSunPlanes(null); eq(M.sun.analysisVersion, v0, 'published'); yes(!M.sunRecomputed && M.sunBuf === PUB, 'the published buffer'); });
T('D3 an id that is not a tree of the site is ignored', () => { yes(M.setRemovedTrees(['tree.none']) === false, 'no change'); eq(M.removedTrees.size, 0, 'removed'); });

const ok = results.filter((r) => r.ok).length;
document.getElementById('count').textContent = `${ok}/${results.length}`;
document.getElementById('summary').innerHTML = info.map((s) => `<div>${s.replace(/</g, '&lt;')}</div>`).join('');
document.getElementById('list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' -> ' + r.detail.replace(/</g, '&lt;') : ''}</div>`).join('');
window.__results = results;
