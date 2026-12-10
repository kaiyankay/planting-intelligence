// Phase 02.1 tests of the design modules, run in a browser on the real Main Mall data (site data 1.1). No interface is
// involved; the interface is tested with real input by tools/phase02_1/e2e.py. The Phase 02 tests (design-tests.js) are
// unchanged and still run. Gates follow the brief: W2 classification, W3 lawns and working area, W4 camera geometry,
// W5 states and commit policy, W6 drawing rules of the engine, W7 user-defined fields, W8 assistant boundary, W9 contract.
import { SiteModel } from '../src/site/model.js';
import { DesignWorkspace, DESIGN_SCHEMA, DESIGN_EXTENSION } from '../src/design/workspace.js';
import { ruleKey, DEFAULT_RULE, SCHEMES } from '../src/design/cells.js';
import { kmeans, adjustedRand, patches, standardize } from '../src/design/cluster.js';
import { freeRect, rectInside } from '../src/design/camera.js';
import { BED_TABLE, BED_MODES, TARGET_MODES, nextBedMode, nextArea, decide, COMMIT_POLICY, STEP_CAMERA } from '../src/design/state.js';
import { normalField, checkFieldValue, fieldAxis } from '../src/design/fields.js';
import { AssistantProvider, AssistantTools, assistantContext, CONDITION_TOOLS, BED_TOOLS } from '../src/design/assistant.js';

const results = [];
const T = (gate, name, fn) => { const t0 = performance.now(); try { const d = fn(); results.push({ gate, name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d), ms: Math.round(performance.now() - t0) }); } catch (e) { results.push({ gate, name, ok: false, detail: String(e.message || e), ms: Math.round(performance.now() - t0) }); } };
const TA = async (gate, name, fn) => { const t0 = performance.now(); try { await fn(); results.push({ gate, name, ok: true, detail: '', ms: Math.round(performance.now() - t0) }); } catch (e) { results.push({ gate, name, ok: false, detail: String(e.message || e), ms: Math.round(performance.now() - t0) }); } };
const near = (a, b, tol, what = '') => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${what} expected ${b} +/- ${tol}, got ${a}`); };
const eq = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };
const throws = (fn, code, what = '') => { try { fn(); } catch (e) { if (code && e.code !== code) throw new Error(`${what} expected error ${code}, got ${e.code}: ${e.message}`); return e; } throw new Error(what + ' expected an error' + (code ? ' ' + code : '')); };
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
const REC = {};

const M = await SiteModel.load('../data/main-mall/v1.1/'), M10 = await SiteModel.load('../data/main-mall/');
const OLD = await (await fetch('fixtures/design-context-site-data-1.0.json')).json(), FX = await (await fetch('fixtures/assistant-tool-calls.json')).json();
const fresh = (opts = {}) => new DesignWorkspace(M, { today: '2026-11-29', clock: () => '2026-11-29T12:00:00Z', scheme: 'habitat', ...opts });
const obs = (extra = {}) => ({ kind: 'observation', date: '2026-11-20', ...extra });
const uvRing = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => M.xy(u, v));
const uvGeom = (u0, v0, u1, v1) => { const r = uvRing(u0, v0, u1, v1); return { type: 'Polygon', coordinates: [[...r, r[0]]] }; };
const bedAt = (w, u0, v0, u1, v1, o = {}) => { const P = w.tools.preview({ type: 'createBed', ring: uvRing(u0, v0, u1, v1), ...o }); return P.errors.length ? P : w.tools.commit(P.id).beds[0]; };
const W0 = fresh(), ALL = M.getDesignExtent('all').areaM2, L04 = (() => { let a = 1e9, b = -1e9; for (const q of M.byId.get('cp.mm.04').geometry.coordinates[0]) { const u = M.uv(q[0], q[1])[0]; a = Math.min(a, u); b = Math.max(b, u); } return (a + b) / 2; })();      // middle of Lawn 04 along the mall

// ================================================================ W2 classification
T('W2', 'schemes on the real cells: Light 3 classes, Habitat (soil unknown) 6, Spatial 4; each closes on the framework; a new workspace keeps the Phase 02 rule unless told otherwise', () => {
  const w = fresh(), out = {};
  for (const s of ['light', 'habitat', 'spatial']) { w.setScheme(s); const lg = w.getClassLegend('all'); near(sum(lg.classes, (c) => c.areaM2), ALL, 0.02, s + ' closes'); out[s] = { n: lg.classCount, axes: lg.axes.map((a) => a.field), partial: lg.partial, shares: lg.classes.filter((c) => c.present).map((c) => [c.classId, c.label, c.share]) }; }
  eq([out.light.n, out.habitat.n, out.spatial.n], [3, 6, 4]); eq(out.habitat.axes, ['sunExposure', 'underCrown']); eq(out.spatial.axes, ['proximity.path', 'underCrown']); yes(out.habitat.partial, 'soil unknown is said (partial)');
  const legacy = new DesignWorkspace(M, { today: '2026-11-29' }); eq([legacy.scheme, legacy.ruleVersion], ['phase02', 'rule.' + ruleKey(DEFAULT_RULE)], 'default of the class is the Phase 02 rule'); eq(legacy.getClassLegend('all').classCount, 2); REC.schemes = out;
});
T('W2', 'class numbers are names: the same in every extent, after switching schemes and back, and across rule versions kept in the registry', () => {
  const w = fresh(), a = w.getClassLegend('all'), part = w.getClassLegend(['cp.mm.01']);
  for (const c of part.classes) eq([c.classKey, c.label], [a.classes[c.number - 1].classKey, a.classes[c.number - 1].label], 'same number, same class in a smaller extent');
  w.setScheme('light'); w.setScheme('spatial'); w.setScheme('habitat'); const b = w.getClassLegend('all'); eq(b.classes.map((c) => [c.classId, c.classKey, c.areaM2]), a.classes.map((c) => [c.classId, c.classKey, c.areaM2]), 'back to habitat: same numbers'); eq(b.ruleVersion, a.ruleVersion);
  yes(a.classes.every((c) => c.classKey.endsWith('@' + a.ruleVersion)), 'classKey carries the rule version'); eq(w.getCells(['cp.mm.02'], { compact: true })[0].ruleVersion, a.ruleVersion);
});
T('W2', 'Habitat follows what is known: a stated moisture adds the axis (unknown elsewhere), removing it returns the earlier rule; a uniform demo adds no class', () => {
  const w = fresh(), a = w.getClassLegend('all'); const rec = w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: obs(), geometry: uvGeom(L04 - 6, -2, L04 + 6, 2) }); const b = w.getClassLegend('all');
  yes(b.axes.some((x) => x.field === 'soilMoisture') && b.ruleVersion !== a.ruleVersion && b.classCount > a.classCount, 'moisture joined the classes'); yes(b.classes.some((c) => c.label.includes('Wet')) && b.classes.some((c) => c.label.includes('Moisture unknown')), 'wet where stated, unknown elsewhere'); near(sum(b.classes.filter((c) => c.label.includes('Wet')), (c) => c.areaM2), rec.cellAreaM2, 1e-6, 'the wet classes hold exactly the stated cells');
  w.removeRecord(rec.id); const c = w.getClassLegend('all'); eq([c.ruleVersion, c.classes.map((k) => [k.classId, k.areaM2])], [a.ruleVersion, a.classes.map((k) => [k.classId, k.areaM2])], 'removed: exactly the classes before');
  w.setScenario('vancouver-demo'); const d = w.getClassLegend('all'); eq(d.classCount, a.classCount, 'uniform demo values make no new class'); yes(d.classes[0].label.includes('Moist') && w.scenario.assumption === true, 'and are marked as an assumption'); w.setScenario('observed'); eq(w.getClassLegend('all').ruleVersion, a.ruleVersion);
});
T('W2', 'previewRule answers without changing the rule, the numbers or the overlay', () => {
  const w = fresh(), b = bedAt(w, L04 - 4, -2, L04 + 4, 2), a = JSON.stringify([w.ruleVersion, w.scheme, w.registry, w.getBedOverlay(b.bedId, { fragments: false }).byClass]);
  const p = w.previewRule('spatial'), q = w.previewRule({ axes: [{ field: 'slope', breaks: [2, 4] }] }, ['cp.mm.04']); eq(p.classCount, 4); near(p.areaM2, ALL, 0.02); yes(q.classCount >= 2 && !q.sameAsCurrent && q.areaM2 < 600, 'a hand-made rule on one lawn');
  eq(JSON.stringify([w.ruleVersion, w.scheme, w.registry, w.getBedOverlay(b.bedId, { fragments: false }).byClass]), a, 'nothing changed'); throws(() => w.previewRule({ axes: [{ field: 'mood' }] }));
});
T('W2', 'k-means (study instrument): deterministic for a seed, stable across seeds, scale-free; adjusted Rand and patch counting are right on hand-made cases', () => {
  W0._ensure(); const L = W0.grid.list, rows = L.map((c) => [c.sunAll['summer-solstice'].seasonal, c.sunAll['autumn-equinox'].seasonal, c.sunAll['winter-solstice'].seasonal]);
  const a = kmeans(rows, 3), b = kmeans(rows, 3), c = kmeans(rows, 3, { seed: 7 }), d = kmeans(rows.map((r) => r.map((v) => v * 60)), 3);
  eq(a.labels, b.labels, 'same seed, same groups'); yes(adjustedRand(a.labels, c.labels) > 0.95, 'another seed gives the same grouping'); eq(a.labels, d.labels, 'hours or minutes: the same groups (features are standardised)'); eq(sum(a.sizes), L.length);
  yes(a.centres[0][0] < a.centres[1][0] && a.centres[1][0] < a.centres[2][0], 'groups are ordered by their first feature'); near(adjustedRand([0, 0, 1, 1], [1, 1, 0, 0]), 1, 1e-12); yes(Math.abs(adjustedRand([0, 0, 1, 1], [0, 1, 0, 1])) < 0.51);
  const S = standardize([[1, 10], [3, 30]]); near(S.z[0][0], -1, 1e-12); near(S.z[1][1], 1, 1e-12);
  const P = patches([{ col: 0, row: 0, areaM2: 1 }, { col: 1, row: 0, areaM2: 1 }, { col: 2, row: 0, areaM2: 1 }, { col: 2, row: 1, areaM2: 1 }, { col: 4, row: 4, areaM2: 1 }], ['a', 'a', 'b', 'b', 'a'], 1.5); eq([P.count, P.smallCount], [3, 1]); near(P.smallShare, 0.2, 1e-12);
  REC.kmeans3 = { sizes: a.sizes, centres: a.centres, otherSeedARI: adjustedRand(a.labels, c.labels) };
});

// ================================================================ W3 lawns, selection, working area
T('W3', 'physical lawns: six lawns from seven framework pieces; the lawn cut by a section line is one lawn; names and ids are stable', () => {
  const ls = W0.lawns; eq(ls.map((l) => [l.name, l.lawnId, l.ids]), [['Lawn 01', 'lawn.mm.01', ['cp.mm.01']], ['Lawn 02', 'lawn.mm.02', ['cp.mm.02']], ['Lawn 03', 'lawn.mm.03', ['cp.mm.03a', 'cp.mm.03b']], ['Lawn 04', 'lawn.mm.04', ['cp.mm.04']], ['Lawn 05', 'lawn.mm.05', ['cp.mm.05']], ['Lawn 06', 'lawn.mm.06', ['cp.mm.06']]]);
  eq(ls[2].sectionIds, ['section.3', 'section.4'], 'Lawn 03 lies in two administrative sections'); eq(W0.lawnIds(['cp.mm.03b']), ['cp.mm.03a', 'cp.mm.03b']); near(sum(ls, (l) => l.areaM2), ALL, 0.01);
  eq([W0.describeIds([]), W0.describeIds(['cp.mm.03a', 'cp.mm.03b']), W0.describeIds(['cp.mm.01', 'cp.mm.06']), W0.describeIds(M.candidates.map((c) => c.id))], ['Whole site', 'Lawn 03', '2 lawns', 'Whole site']);
  eq(W0.getCells(['cp.mm.03a'], { compact: true })[0].cellId.slice(0, 2), 'c.', 'cell ids are untouched by the grouping');
});
T('W3', 'the working area is an explicit limit: it clips new shapes, says why when nothing is left, leaves existing beds alone, and can be lifted and undone', () => {
  const w = fresh(), b0 = bedAt(w, L04 - 4, -2, L04 + 4, 2), free = bedAt(w, 150, -2, 156, 2); yes(free.bedId, 'with no limit a bed on Lawn 06 is drawn'); w.undo();
  eq(w.workAreaIds(), null); const wa = w.setWorkArea(['cp.mm.03a']); eq(wa.ids, ['cp.mm.03a', 'cp.mm.03b'], 'limits are whole lawns'); eq(w.beds[0].revision, b0.revision, 'the bed outside the limit is not touched');
  const P = w.tools.preview({ type: 'createBed', ring: uvRing(150, -2, 156, 2) }); eq(P.errors[0].code, 'OUTSIDE_WORK_AREA'); yes(P.lockedOut && P.lockedOut.areaM2 > 20, 'the shape is on a lawn, only outside the limit'); throws(() => w.tools.commit(P.id), 'OUTSIDE_WORK_AREA');
  const inside = w.tools.preview({ type: 'createBed', ring: uvRing(40, -2, 46, 2) }); eq(inside.errors, []); w.tools.commit(inside.id); eq(w.beds.length, 2);
  eq(w.setWorkArea(M.candidates.map((c) => c.id)), null, 'limiting to everything is no limit'); w.setWorkArea(['cp.mm.01']); w.undo(); eq(w.workAreaIds(), null, 'setting a limit is an undo step'); w.setWorkArea(['cp.mm.06']); w.setWorkArea(null); yes(bedAt(w, 150, -2, 156, 2).bedId, 'lifted: the same shape is a bed');
  const st = w.scopeStats(['cp.mm.04']); near(st.bedsAreaM2, 32, 0.01); eq(st.bedCount, 1); near(w.scopeStats(null).areaM2, ALL, 0.01);
});

// ================================================================ W4 camera geometry (the DOM side is tested with real panels by the e2e)
T('W4', 'free rectangle: the whole window when nothing is in the way; beside a left panel; proportions decide between gaps; roomier wins among near-equal scales', () => {
  eq(freeRect(1000, 600, []), [0, 0, 1000, 600]); eq(freeRect(1000, 600, [[0, 0, 300, 600]]), [300, 0, 1000, 600]);
  const obs2 = [[0, 0, 300, 400], [700, 420, 1000, 600]];       // a panel top-left, a legend bottom-right
  const wide = freeRect(1000, 600, obs2, 6), tall = freeRect(1000, 600, obs2, 0.3); yes(wide[2] - wide[0] >= 700, 'a wide target takes the wide gap: ' + wide); yes(tall[3] - tall[1] === 600, 'a tall target takes the full height: ' + tall);
  for (const r of [wide, tall]) for (const o of obs2) yes(r[2] <= o[0] || r[0] >= o[2] || r[3] <= o[1] || r[1] >= o[3], 'never over a panel');
  const tie = freeRect(1440, 900, [[20, 96, 302, 569], [1146, 693, 1422, 884]], 5.1); yes(tie[1] < 300 && tie[0] >= 302, 'not the tight strip under the panel: ' + tie);
  yes(rectInside([10, 10, 20, 20], [0, 0, 30, 30]) && !rectInside([10, 10, 40, 20], [0, 0, 30, 30]));
});

// ================================================================ W5 states and the commit policy
T('W5', 'bed modes: every mode has a way out, a mode that acts on a bed never exists without one, ordinary drawing ends in the new bed, an unknown event changes nothing', () => {
  eq(Object.keys(BED_TABLE).sort(), BED_MODES.slice().sort());
  for (const m of BED_MODES) { yes(BED_TABLE[m].ESC !== undefined && BED_TABLE[m].LEAVE !== undefined, m + ' has Esc and a step change'); eq(nextBedMode(m, 'NO_SUCH_EVENT', { hasBed: true }), m); }
  for (const m of BED_MODES) for (const ev of Object.keys(BED_TABLE[m])) yes(!TARGET_MODES.includes(nextBedMode(m, ev, { hasBed: false })), `${m} + ${ev} without a bed does not reach a mode that needs one`);
  eq([nextBedMode('idle', 'DRAW'), nextBedMode('bed', 'DRAW', { hasBed: true }), nextBedMode('draw', 'COMMITTED', { hasBed: true }), nextBedMode('draw', 'COMMITTED', { hasBed: true, continuous: true }), nextBedMode('add', 'COMMITTED', { hasBed: true }), nextBedMode('edit', 'COMMITTED', { hasBed: true }), nextBedMode('erase', 'BED_GONE', {})], ['draw', 'draw', 'bed', 'draw', 'bed', 'edit', 'idle']);
  eq([nextBedMode('add', 'LEAVE', { hasBed: true }), nextBedMode('draw', 'LEAVE', { hasBed: false }), nextBedMode('draw', 'ESC', { hasBed: true })], ['bed', 'idle', 'bed'], 'leaving a step or pressing Esc never leaves a tool armed');
  eq([nextArea('off', 'START'), nextArea('drawing', 'ESC'), nextArea('drawing', 'CLOSED'), nextArea('drawing', 'LEAVE'), nextArea('off', 'CLOSED')], ['drawing', 'off', 'off', 'off', 'off']); yes(STEP_CAMERA['beds>overlay'].includes('keep') && STEP_CAMERA['site>conditions'].includes('plan'));
});
T('W5', 'commit policy: errors write nothing; an overlap always asks; a large loss asks (not for a brush); a small loss and a clean shape commit at once', () => {
  const P = (o) => ({ errors: [], warnings: [], conflicts: [], clipped: null, lossShare: 0, ...o });
  eq(decide(P({ errors: [{ code: 'OUTSIDE_FRAMEWORK' }] })).action, 'reject'); eq(decide(P({ conflicts: [{}] })), { action: 'confirm', why: 'overlap' }); eq(decide(P({ clipped: { areaM2: 9 }, lossShare: 0.4 })), { action: 'confirm', why: 'loss' });
  eq(decide(P({ clipped: { areaM2: 9 }, lossShare: 0.4 }), { brush: true }).action, 'commit'); eq(decide(P({ clipped: { areaM2: 1.2 }, lossShare: 0.6 })).action, 'commit', 'under 2 m2 lost: not worth a question'); eq(decide(P({ clipped: { areaM2: 9 }, lossShare: 0.1 })).action, 'commit');
  const X = { warnings: [{ code: 'SELF_INTERSECTION_RESOLVED' }] }; eq(decide(P(X), { selfCrossLoss: 0.4 }).why, 'self-crossing'); eq(decide(P(X), { selfCrossLoss: 0.05 }).action, 'commit'); eq(decide(P({})).action, 'commit'); eq([COMMIT_POLICY.lossShare, COMMIT_POLICY.lossM2], [0.25, 2]);
});

// ================================================================ W6 drawing rules in the engine
T('W6', 'the reported case in the engine: a shape on a neighbouring lawn is a new bed of its own; added to another bed it is one bed in two parts; nothing is clipped by a selection', () => {
  const w = fresh(), band = w.tools.commit(w.tools.preview({ type: 'edgeBand', frameworkId: 'cp.mm.01', widthM: 2, sides: 'both' }).id).beds[0], c2 = (() => { const g = M.byId.get('cp.mm.02').geometry.coordinates[0]; let x = 0, y = 0; for (const q of g.slice(0, -1)) { x += q[0]; y += q[1]; } return M.uv(x / (g.length - 1), y / (g.length - 1)); })();
  const ring = uvRing(c2[0] - 1.5, c2[1] - 1.5, c2[0] + 1.5, c2[1] + 1.5), N = w.tools.preview({ type: 'createBed', ring }); eq([N.errors, N.clipped, N.conflicts.length], [[], null, 0]); near(N.areaM2, 9, 1e-6); eq(N.frameworkIds, ['cp.mm.02']);
  const A = w.tools.preview({ type: 'union', bedId: band.bedId, ring }); eq(A.errors, []); near(A.deltaM2, 9, 1e-6, 'explicit Add across the path adds the whole shape'); eq(A.geometry.length, 3, 'one bed, three parts');
  w.tools.commit(N.id); eq(w.beds.length, 2); eq(w.beds[0].revision, band.revision, 'the first bed is untouched'); throws(() => w.tools.commit(A.id), 'STALE_PROPOSAL', 'the Add previewed before the new bed existed now overlaps it');
});
T('W6', 'no change, no commit: adding what is already there, adding off the lawn, cutting beside the bed and an unchanged outline are refused with a reason and leave no history', () => {
  const w = fresh(), b = bedAt(w, L04 - 4, -2, L04 + 4, 2), h = w.undoStack.length;
  const cases = [['union', uvRing(L04 - 1, -1, L04 + 1, 1), 'NOTHING_ADDED', 'already part'], ['union', uvRing(L04 - 2, 11, L04 + 2, 13), 'NOTHING_ADDED', 'off the plantable area'], ['difference', uvRing(L04 + 10, -1, L04 + 12, 1), 'NOTHING_CUT', 'does not touch']];
  for (const [type, ring, code, words] of cases) { const P = w.tools.preview({ type, bedId: b.bedId, ring }); eq([P.errors[0].code, P.noChange], [code, true], type); yes(P.errors[0].message.includes(words), P.errors[0].message); throws(() => w.tools.commit(P.id), code); }
  const E = w.tools.preview({ type: 'editBed', bedId: b.bedId, geometry: w.beds[0].geometry, extentIds: 'all' }); eq(E.errors[0].code, 'NO_CHANGE'); const out = w.tools.preview({ type: 'createBed', ring: uvRing(L04 - 2, 11, L04 + 2, 13) }); eq(out.errors[0].code, 'OUTSIDE_FRAMEWORK');
  eq([w.undoStack.length, w.beds.length, w.beds[0].revision, w.beds[0].areaM2], [h, 1, 1, 32], 'nothing was written');
  const half = w.tools.preview({ type: 'createBed', ring: uvRing(L04 + 8, 4.5, L04 + 12, 8.5) }); yes(half.lossShare > 0.3 && half.lossShare < 0.7 && half.clipped.areaM2 > 4, 'a shape half off the lawn reports its loss: ' + half.lossShare); eq(decide(half).why, 'loss');
});
T('W6', 'a proposal is tied to what it was computed from: a changed bed, a removed bed or a new overlapping bed makes it stale; the eraser touches only the named bed', () => {
  const w = fresh(), a = bedAt(w, L04 - 6, -2, L04 - 1, 2), b = bedAt(w, L04 + 1, -2, L04 + 6, 2);
  const P1 = w.tools.preview({ type: 'buffer', bedId: a.bedId, distanceM: 0.3 }); w.tools.commit(w.tools.preview({ type: 'buffer', bedId: a.bedId, distanceM: -0.2 }).id); throws(() => w.tools.commit(P1.id), 'STALE_PROPOSAL'); throws(() => w.tools.commit(P1.id), 'NO_PROPOSAL', 'a stale proposal is gone');
  const P2 = w.tools.preview({ type: 'simplify', bedId: b.bedId, toleranceM: 0.1 }); w.tools.remove(b.bedId); throws(() => w.tools.commit(P2.id), 'STALE_PROPOSAL'); w.undo();
  const big = uvGeom(L04 - 8, -3, L04 + 8, 3), before = w.beds.map((k) => [k.bedId, k.areaM2]); w.tools.commit(w.tools.preview({ type: 'erase', geometry: big, bedIds: [a.bedId] }).id); eq(w.beds.map((k) => [k.bedId, k.areaM2]), before.filter((k) => k[0] !== a.bedId), 'only the named bed was erased');
});

// ================================================================ W7 user-defined fields
T('W7', 'field definitions: stable id, typed, validated; duplicates (any case), built-in names, a number without unit, a one-value category and "unknown" as a value are refused', () => {
  const ok = normalField({ label: '  Winter   waterlogging ', type: 'category', values: 'None, Occasional , frequent', temporalContext: 'winter' }); eq([ok.errors, ok.field.fieldId, ok.field.label, ok.field.values, ok.field.classify, ok.field.status], [[], 'fld.winter_waterlogging', 'Winter waterlogging', ['none', 'occasional', 'frequent'], false, 'user_defined']);
  const code = (d, o) => normalField(d, o).errors.map((e) => e.code);
  eq(code({ label: 'winter WATERLOGGING', type: 'boolean' }, { existing: [ok.field] }), ['DUPLICATE_FIELD']); eq(code({ label: 'Moisture', type: 'text' }, { reserved: ['Moisture'] }), ['RESERVED_FIELD']); eq(code({ label: 'Wind', type: 'number' }), ['NO_UNIT']);
  eq(code({ label: 'Wind', type: 'number', unit: 'm/s', min: 5, max: 2 }), ['BAD_RANGE']); eq(code({ label: 'Shade', type: 'category', values: ['deep'] }), ['BAD_VALUES']); eq(code({ label: 'Shade', type: 'category', values: ['light', 'unknown'] }), ['BAD_VALUES']); eq(code({ label: 'Notes', type: 'text', classify: true }), ['NOT_COMPARABLE']); eq(code({ label: 'x', type: 'mood' }), ['BAD_LABEL', 'BAD_TYPE']);
  const num = normalField({ label: 'Compaction depth', type: 'number', unit: 'cm', min: 0, max: 60, breaks: [30, 10] }).field; eq(num.breaks, [10, 30]); eq([checkFieldValue(num, '12,5').value, checkFieldValue(num, 80).code, checkFieldValue(ok.field, 'Frequent').value, checkFieldValue(ok.field, 'always').code], [12.5, 'OUT_OF_RANGE', 'frequent', 'BAD_VALUE']);
  eq(fieldAxis(normalField({ label: 'Notes', type: 'text' }).field), null, 'free text never becomes an axis'); eq(fieldAxis(normalField({ label: 'Irrigated', type: 'boolean' }).field).order, ['no', 'yes']);
});
T('W7', 'a value of a field needs a scope and evidence; elsewhere it stays null (never 0 or false); it changes no class until the user chooses the field; undo restores', () => {
  const w = fresh(), a = w.getClassLegend('all'), f = w.defineField({ label: 'Winter waterlogging', type: 'category', values: ['none', 'occasional', 'frequent'], temporalContext: 'winter', description: 'standing water after rain' });
  eq(w.getClassLegend('all').ruleVersion, a.ruleVersion, 'defining a field changes no class'); const key = 'custom.' + f.fieldId;
  eq(w.previewRecord({ values: { [key]: 'always' }, evidence: obs(), extentIds: ['cp.mm.04'] }).errors[0].code, 'BAD_VALUE'); eq(w.previewRecord({ values: { 'custom.fld.nope': 1 }, evidence: obs(), extentIds: ['cp.mm.04'] }).errors[0].code, 'UNKNOWN_FIELD'); eq(w.previewRecord({ values: { [key]: 'frequent' }, evidence: { kind: 'observation', date: '2031-01-01' }, extentIds: ['cp.mm.04'] }).errors[0].code, 'BAD_DATE');
  const P = w.previewRecord({ values: { [key]: 'frequent' }, evidence: obs({ observedPeriod: 'January' }), extentIds: ['cp.mm.04'] }); yes(P.ok && P.cells === w.grid.byFramework.get('cp.mm.04').length && P.changes[key].from.unknown > 500, 'preview: every cell of the lawn, from unknown'); const rec = w.applyRecord(P);
  const inC = w.getCells(['cp.mm.04'], { compact: true })[10], outC = w.getCells(['cp.mm.06'], { compact: true })[10]; eq([inC.custom, inC.customEvidence[f.fieldId], outC.custom, outC.customEvidence[f.fieldId]], [{ [f.fieldId]: 'frequent' }, 'user_defined:' + rec.id, { [f.fieldId]: null }, 'unknown']);
  const cov = w.coverage('all').custom[f.fieldId]; near(cov.knownAreaM2, M.byId.get('cp.mm.04').areaM2, 0.01); eq(w.getClassLegend('all').ruleVersion, a.ruleVersion, 'a value alone changes no class');
  w.updateField(f.fieldId, { classify: true }); const b = w.getClassLegend('all'); yes(b.axes.some((x) => x.field === key && x.custom) && b.classCount > a.classCount && b.classes.some((c) => c.label.includes('frequent')) && b.classes.some((c) => c.label.includes('unknown')), 'chosen: the classes split by it; unknown stays its own group'); near(sum(b.classes, (c) => c.areaM2), ALL, 0.02);
  throws(() => w.removeField(f.fieldId), 'FIELD_IN_USE'); throws(() => w.updateField(f.fieldId, { values: ['a', 'b'] }), 'FIELD_IN_USE'); w.removeField(f.fieldId, { withRecords: true }); eq([w.fields.length, w.scenario.records.length, w.getClassLegend('all').ruleVersion], [0, 0, a.ruleVersion]);
  w.undo(); eq([w.fields.length, w.scenario.records.length], [1, 1], 'undo brings the field and its record back'); for (let i = 0; i < 6; i++) w.undo(); eq([w.fields.length, w.scenario.records.length, w.getClassLegend('all').ruleVersion], [0, 0, a.ruleVersion]);
});
T('W7', 'a number field sorts cells only with stated limits; a yes / no field reads "no" as a value and missing as unknown; a later record wins where two overlap', () => {
  const w = fresh(), f = w.defineField({ label: 'Compaction depth', type: 'number', unit: 'cm', min: 0, max: 60 }); throws(() => w.updateField(f.fieldId, { classify: true }), 'NO_BREAKS');
  w.applyRecord({ values: { ['custom.' + f.fieldId]: 12 }, evidence: obs(), extentIds: ['cp.mm.01'] }); w.applyRecord({ values: { ['custom.' + f.fieldId]: 40 }, evidence: obs(), geometry: uvGeom(2, -6, 8, 6) }, { acknowledgeConflicts: true }); w.updateField(f.fieldId, { classify: true, breaks: [20] });
  const lg = w.getClassLegend(['cp.mm.01']); yes(lg.classes.some((c) => c.present && c.label.includes('Compaction depth < 20 cm')) && lg.classes.some((c) => c.present && c.label.includes('Compaction depth ≥ 20 cm')), lg.classes.filter((c) => c.present).map((c) => c.label).join(' | '));
  const g = w.defineField({ label: 'Irrigation coverage', type: 'boolean' }); w.applyRecord({ values: { ['custom.' + g.fieldId]: false }, evidence: obs(), extentIds: ['cp.mm.02'] }); eq([w.getCells(['cp.mm.02'], { compact: true })[0].custom[g.fieldId], w.getCells(['cp.mm.05'], { compact: true })[0].custom[g.fieldId]], ['no', null], '"no" is known; nothing stated is null');
});

// ================================================================ W8 the reserved model connection
await TA('W8', 'provider: not configured without an endpoint and refuses to send; with an endpoint but no model it refuses; a failing server shows as error; no key is ever read', async () => {
  const p = new AssistantProvider({}); eq([p.state, p.describe().connected, p.describe().label], ['notConfigured', false, 'AI not connected · API pending']); let e = null; try { await p.send({ text: 'x' }); } catch (x) { e = x; } eq(e && e.code, 'NOT_CONFIGURED');
  const q = new AssistantProvider({ endpoint: '/assistant' }); e = null; try { await q.send({}); } catch (x) { e = x; } eq(e && e.code, 'NO_MODEL', 'no model id is assumed');
  let sent = null; const ok = new AssistantProvider({ endpoint: '/assistant', model: 'configured-on-the-server', transport: async (url, body) => { sent = { url, body }; return { toolCalls: FX.beds.calls }; } }); eq(ok.state, 'ready'); const r = await ok.send({ step: 'beds', text: FX.beds.request.text }); eq([r.toolCalls.length, sent.url, sent.body.model], [4, '/assistant', 'configured-on-the-server']); yes(!/key|token|secret/i.test(JSON.stringify(Object.keys(ok))), 'the provider has no place for a key');
  const bad = new AssistantProvider({ endpoint: '/assistant', model: 'm', transport: async () => { throw new Error('502'); } }); e = null; try { await bad.send({}); } catch (x) { e = x; } eq([!!e, bad.state], [true, 'error']);
  const nt = new AssistantProvider({ endpoint: '/assistant', model: 'm', transport: async () => ({ message: 'hello' }) }); e = null; try { await nt.send({}); } catch (x) { e = x; } eq(e && e.code, 'BAD_REPLY', 'a reply without tool calls is not accepted as a result');
});
T('W8', 'tools by step: Conditions offers no bed tool and Beds no condition tool; every schema states its arguments; the context is small and holds no geometry, file or secret', () => {
  const w = fresh(), b = bedAt(w, L04 - 4, -2, L04 + 4, 2), A = new AssistantTools(w, { ui: () => ({ step: 'beds', focusIds: ['cp.mm.04'], activeBedId: b.bedId, mode: 'bed' }) });
  const cb = A.list('conditions').map((t) => t.name), bb = A.list('beds').map((t) => t.name); yes(cb.includes('proposeConditionRecord') && cb.includes('defineField') && !cb.includes('createBed') && bb.includes('createBed') && bb.includes('buffer') && !bb.includes('defineField') && !bb.includes('commit'), 'commit is the user\'s Apply, not a tool');
  for (const t of [...CONDITION_TOOLS, ...BED_TOOLS]) yes(t.description.length > 20 && t.input_schema.type === 'object' && Array.isArray(t.input_schema.required), t.name + ' has a schema');
  const ctx = assistantContext(w, A.ui()), text = JSON.stringify(ctx); yes(text.length < 12000, 'context is ' + text.length + ' characters'); yes(!text.includes('"coordinates"') && !/apikey|api_key|secret|password|token/i.test(text), 'no geometry and no secret');
  eq([ctx.step, ctx.focus.label, ctx.workingArea.locked, ctx.activeBed.bedId, ctx.activeBed.revision, ctx.classification.scheme, ctx.revisions.beds[b.bedId]], ['beds', 'Lawn 04', false, b.bedId, 1, 'habitat', 1]); eq(A.run('getContext').schema, 'generative-planting/assistant-context'); REC.contextChars = text.length;
});
T('W8', 'fixture (recorded calls, not a model): bed tools preview and write nothing; Apply is one undoable step; a used or stale proposal, an unknown tool, an unknown argument and a tool of another step are refused', () => {
  const w = fresh(), A = new AssistantTools(w), res = A.runCalls(FX.beds.calls, { step: 'beds' });
  eq([res[0].ok, res[0].result.ok, res[0].result.kind, res[0].result.applied, w.beds.length, w.undoStack.length], [true, true, 'bed', false, 0, 0], 'a proposal, nothing written'); eq([res[1].result.ok, res[1].result.errors[0].code, res[2].error.code, res[3].error.code], [false, 'TOO_FEW_VERTICES', 'NO_TOOL', 'BAD_ARGUMENTS']);
  const ap = A.apply(res[0].result.proposalId); eq([ap.applied, ap.beds.length, w.beds.length, w.undoStack.length], [true, 1, 1, 1]); near(w.beds[0].areaM2, res[0].result.bed.areaM2, 1e-6); throws(() => A.apply(res[0].result.proposalId), 'NO_PROPOSAL');
  const p2 = A.run('buffer', { bedId: w.beds[0].bedId, distanceM: 0.3 }, { step: 'beds' }); w.tools.commit(w.tools.preview({ type: 'buffer', bedId: w.beds[0].bedId, distanceM: -0.2 }).id); throws(() => A.apply(p2.proposalId), 'STALE_PROPOSAL'); throws(() => A.run('defineField', { label: 'Wind', type: 'text' }, { step: 'beds' }), 'WRONG_STEP');
  const p3 = A.run('simplify', { bedId: w.beds[0].bedId, toleranceM: 0.1 }, { step: 'beds' }); yes(A.discard(p3.proposalId) && !A.pending.has(p3.proposalId) && !w.tools.pending.has(p3.bed.proposalId), 'Discard drops it everywhere'); w.undo(); w.undo(); eq(w.beds.length, 0, 'undo takes the applied proposal back');
});
T('W8', 'fixture: condition tools read, propose a field and a record, preview classes; Apply writes; a record proposed before the conditions changed is stale; a bad value is an error, not a guess', () => {
  const w = fresh(), A = new AssistantTools(w), a = w.getClassLegend('all'), res = A.runCalls(FX.conditions.calls, { step: 'conditions' });
  eq(res.map((r) => r.ok), [true, true, true, true, true]); yes(res[0].result.extent.label === 'Lawn 04' && res[0].result.conditions.soil.soilMoisture.knownFraction === 0, 'readConditions: soil unknown on Lawn 04'); eq([res[1].result.kind, res[1].result.field.fieldId, res[2].result.classCount <= 3, res[3].result.kind, res[3].result.cells > 500, res[4].result.ok, res[4].result.errors[0].code], ['field', 'fld.winter_waterlogging', true, 'record', true, false, 'OUT_OF_RANGE']);
  eq([w.fields.length, w.scenario.records.length, w.undoStack.length, w.getClassLegend('all').ruleVersion], [0, 0, 0, a.ruleVersion], 'nothing was written by proposing');
  const f = A.apply(res[1].result.proposalId); eq([f.applied, w.fields.length], [true, 1]); throws(() => A.apply(res[3].result.proposalId), 'STALE_PROPOSAL', 'the fields changed after the record was proposed');
  const again = A.run('proposeConditionRecord', FX.conditions.calls[3].arguments, { step: 'conditions' }), r = A.apply(again.proposalId); yes(r.applied && r.cells > 500 && w.getClassLegend('all').classes.some((c) => c.label.includes('Wet')), 'applied: wet on Lawn 04'); eq(w.scenario.records[0].origin, 'assistant'); w.undo(); w.undo(); eq([w.fields.length, w.scenario.records.length], [0, 0]);
});

// ================================================================ W9 contract and compatibility
T('W9', 'design context: the 0.1.0 contract plus the named Phase 02.1 blocks; export, import, export is the same document; the earlier interface calls still answer', () => {
  const w = fresh(), f = w.defineField({ label: 'Winter waterlogging', type: 'category', values: ['none', 'occasional', 'frequent'] }); w.applyRecord({ values: { ['custom.' + f.fieldId]: 'occasional', soilMoisture: 'moist' }, evidence: obs(), extentIds: ['cp.mm.04'] }); w.updateField(f.fieldId, { classify: true }); const b = bedAt(w, L04 - 4, -2, L04 + 4, 2); w.setWorkArea(['cp.mm.04', 'cp.mm.05']);
  const ctx = w.getDesignContext(), text = JSON.stringify(ctx); eq([ctx.schema, ctx.schemaVersion, ctx.extensions, ctx.classification.scheme, ctx.customFields.length, ctx.workingArea.locked, ctx.workingArea.ids, ctx.lawns.length], [DESIGN_SCHEMA, '0.1.0', [DESIGN_EXTENSION], 'habitat', 1, true, ['cp.mm.04', 'cp.mm.05'], 6]);
  yes(ctx.cells[0].custom && ctx.rule.axes.some((a) => a.field === 'custom.' + f.fieldId) && !text.includes('NaN') && !/apikey|secret|password/i.test(text), 'cells carry the field; no credentials');
  const w2 = fresh(), r = w2.importContext(JSON.parse(text)); eq([r.ok, r.extension, r.fields, r.scheme, r.beds, r.records, r.overlayMatchesFile, r.warnings], [true, 'phase-02.1', 1, 'habitat', 1, 1, true, []]);
  const strip = (c) => JSON.stringify({ ...c, exportedAt: 0, rule: { ...c.rule, revision: 0 }, classLegend: { ...c.classLegend, ruleRevision: 0, scenarioRevision: 0 }, scenario: { ...c.scenario, revision: 0, records: c.scenario.records.map((x) => ({ ...x, createdAt: 0 })) }, scenarios: 0, customFields: c.customFields.map((x) => ({ ...x, revision: 0, updatedAt: 0 })), workingArea: { ...c.workingArea, setAt: 0 }, overlay: { ...c.overlay, byBed: Object.fromEntries(Object.entries(c.overlay.byBed).map(([k, v]) => [k, { ...v, scenarioRevision: 0 }])) } });
  eq(strip(w2.getDesignContext()), strip(ctx), 'export -> import -> export'); w2.undo(); eq([w2.beds.length, w2.fields.length, w2.workAreaIds(), w2.scheme], [0, 0, null, 'habitat'], 'undoing the import brings back the design and the classification before it');
  const o = w.getBedOverlay(b.bedId, { fragments: false }), q = w.queryAt(...M.xy(L04, 0)); yes(o.closure.closed && w.getCells(['cp.mm.04']).length > 500 && w.getBeds().length === 1 && q.cell.custom[f.fieldId] === 'occasional' && w.getOverlaySummary().bedCount === 1, 'getCells / getBeds / getBedOverlay / queryAt / getOverlaySummary');
  const bad = JSON.parse(text); bad.customFields[0].type = 'mood'; throws(() => fresh().importContext(bad), 'INCOMPATIBLE'); const bad2 = JSON.parse(text); bad2.customFields = []; const e = throws(() => fresh().importContext(bad2), 'INCOMPATIBLE'); yes(e.message.includes('unknown condition'), 'a record of a field the file does not define is refused whole: ' + e.message);
});
T('W9', 'a design written by Phase 02 (site data 1.0, no Phase 02.1 block) opens: every bed and record as drawn, its own rule kept, nothing dropped, and said', () => {
  const w = fresh(), before = w.ruleVersion, r = w.importContext(JSON.parse(JSON.stringify(OLD))); eq([r.ok, r.migratedFrom, r.extension, r.beds, r.fields], [true, '1.0.0', null, OLD.beds.length, 0]);
  eq(w.beds.map((b) => [b.bedId, b.name, b.areaM2, b.geometry]), OLD.beds.map((b) => [b.bedId, b.name, b.areaM2, b.geometry])); eq(w.rule.axes, OLD.rule.axes, 'the rule of the file, not the new default'); yes(['custom', 'phase02'].includes(w.scheme) && w.ruleVersion !== before, 'scheme ' + w.scheme);
  for (const b of w.beds) yes(w.getBedOverlay(b.bedId, { fragments: false }).closure.closed, b.bedId + ' closes'); yes(r.warnings.some((t) => t.includes('site data 1.0.0')), 'the user is told');
  const on10 = new DesignWorkspace(M10, { today: '2026-11-29', scheme: 'habitat' }); eq(on10.lawns.length, 6); eq(on10.getClassLegend('all').classCount, 6, 'the new modules also run on the Phase 01 data version'); REC.oldFile = { beds: r.beds, scheme: w.scheme, rule: w.rule.axes };
});
T('W9', 'browser storage: fields, records, the working area and the scheme come back; a design saved before schemes existed is upgraded only if its rule was never touched', () => {
  const st = mem(), a = fresh({ storage: st }), f = a.defineField({ label: 'Wind exposure', type: 'category', values: ['sheltered', 'exposed'] }); a.applyRecord({ values: { ['custom.' + f.fieldId]: 'exposed' }, evidence: obs(), extentIds: ['cp.mm.06'] }); bedAt(a, L04 - 4, -2, L04 + 4, 2); a.setWorkArea(['cp.mm.04']); a.setScheme('spatial');
  const b = fresh({ storage: st }), r = b.load(); eq([r.restored, b.fields.map((k) => k.label), b.scenario.records.length, b.beds.length, b.workAreaIds(), b.scheme, b.getClassLegend('all').classCount], [true, ['Wind exposure'], 1, 1, ['cp.mm.04'], 'spatial', 4]);
  const old = (rule) => { const s2 = mem(), p = new DesignWorkspace(M, { storage: s2, today: '2026-11-29' }); if (rule) p.setRule(rule); bedAt(p, L04 - 4, -2, L04 + 4, 2); const raw = JSON.parse(s2.getItem(p.storageKey)); delete raw.scheme; s2.setItem(p.storageKey, JSON.stringify(raw)); const n = fresh({ storage: s2 }); n.load(); return n; };
  const up = old(null), kept = old({ axes: [{ field: 'sunExposure', breaks: [5] }, { field: 'slope', breaks: [4] }] }); eq([up.scheme, up.upgradedScheme, up.beds.length, up.getClassLegend('all').classCount], ['habitat', true, 1, 6], 'untouched Phase 02 default -> Habitat, beds kept'); eq([kept.scheme, kept.rule.axes], ['custom', [{ field: 'sunExposure', breaks: [5] }, { field: 'slope', breaks: [4] }]], 'a rule the user set is kept');
});

// ---------------------------------------------------------------- report
const ok = results.filter((r) => r.ok).length;
window.WORKSPACE21_TESTS = { ok, total: results.length, results, record: REC, siteData: M.doc.site.dataVersion };
document.querySelector('#count').textContent = `${ok} / ${results.length}`;
document.querySelector('#list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} [${r.gate}] ${r.name} <small>${r.ms} ms</small>${r.ok ? '' : '<br>&nbsp;&nbsp;&nbsp;-> ' + r.detail.replace(/</g, '&lt;')}</div>`).join('');
document.querySelector('#summary').dataset.done = '1';
