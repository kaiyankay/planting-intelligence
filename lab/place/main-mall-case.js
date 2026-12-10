// Phase 04 · the Main Mall case the solvers are reviewed on. Used by the tests (tests/placement-tests.js) and by the engine
// preview (lab/place/index.html), so that both look at the same thing.
//
// REAL      the Main Mall site model (data 1.1): lawns, kept elements, surveyed trees; the 1 m cells and their values;
//           the knowledge seed that is public in this repository, and every size and condition read from it
// LIVE      the beds are read from the Spatial Design output of a workspace. Here that workspace holds the DEMO DESIGN of
//           Phase 02 (docs/phase-02-1/demo): three sample beds in five parts, drawn by hand as examples. They are not an
//           existing UBC planting, and no bed is added to them here.
// ASSUMED   the soil values of the demo scenario "vancouver-demo" (stated as assumptions in Phase 02)
// EXAMPLES  the three mixes are the hand-written starting points of Phase 03 (src/mixui/starters.json): not AI, not a
//           recommendation. Their arrangement follows their sentence: a carpet is an area fill, a rhythm is a point
//           pattern, a line is a row.
// CHOSEN    what a mix still lacks is completed the way a person would in Customize, and recorded as such: where two
//           sources give different spreads, one recorded value is chosen; spacing, order and grid are the engine's
//           provisional proposal (plants of one kind touch; each plant as often as its share; a square grid at the widest
//           plant) and are then confirmed. None of these is a plant fact.
import { SiteModel } from '../../src/site/model.js';
import { DesignWorkspace } from '../../src/design/workspace.js';
import * as X from '../../src/mix/index.js';
import * as PL from '../../src/place/index.js';

export const CLOCK = () => '2026-11-30T12:00:00Z';
export const STARTERS = { area: 'S3-carpet', points: 'S4-rhythm', row: 'S5-line' };

export async function loadBasics(base = '../../') {
  const M = await SiteModel.load(base + 'data/main-mall/v1.1/'), DEMO = await (await fetch(base + 'docs/phase-02-1/demo/main-mall-demo-context.json')).json();
  // the tracked public seed ALONE: no optional knowledge layer is read here, so this runs the same on any checkout
  const SEED = X.composeKnowledge(await (await fetch(base + 'data/knowledge/seed.json')).json(), []), REGION = await X.loadRegion(M.id, { base }), ST = await (await fetch(base + 'src/mixui/starters.json')).json();
  return { M, DEMO, SEED, REGION, ST };
}
export function demoWorkspace(B, scenario = 'vancouver-demo') { const w = new DesignWorkspace(B.M, { today: '2026-11-30', clock: CLOCK, scheme: 'habitat' }); w.getClassLegend('all'); w.importContext(X.clone(B.DEMO)); if (scenario !== w.activeScenarioId) w.setScenario(scenario); w.getClassLegend('all'); return w; }
export async function mixEngine(B, w) { return X.createMixEngine({ workspace: w, clock: CLOCK, store: new X.KnowledgeStore(B.SEED, { clock: CLOCK, storage: null, storageKey: 'k' }), region: B.REGION, storage: null }); }
// keep one starting point's first mix in the palette, as it was written
export async function keepStarter(B, s, starterId) { const f = B.ST.fixtures.find((x) => x.id === starterId); await s.ask(f.text, { adapter: X.fixtureAdapter(B.ST.fixtures, 'starter-mixes') }); s.submitProposals(X.clone(f.submission), { source: 'starter-mixes#' + f.id, label: B.ST.label }); return s.keep(s.proposals[0].id); }
// what Customize would be used for before Composition: choose a recorded size, accept the provisional rules, confirm them
export function complete(s, mixId, { confirm = true } = {}) {
  const chosen = [], ops = [];
  for (const x of s.mix(mixId).members) { const opts = x.sizeOptions && x.sizeOptions.radiusM; if (x.radiusM === null && opts) { const o = opts.find((k) => k.tier === 'regional') || opts[0]; ops.push({ type: 'set_parameter', memberId: x.id, field: 'radiusM', value: o.radiusM, refs: o.claimIds, note: 'one of the recorded values, chosen for the solver review' }); chosen.push({ plant: x.plantName, radiusM: o.radiusM, claimIds: o.claimIds, tier: o.tier, recordedValues: opts.length }); } }
  if (ops.length) s.apply({ mixId, edit: { type: 'batch', ops } });
  let provisional = null; try { const t = s.planProvisionalParameters(mixId); provisional = t.rules; s.apply(t); } catch (e) { if (e.code !== 'NO_CHANGE') throw e; }
  if (confirm) s.apply(s.planConfirm(mixId));
  return { chosen, provisional, confirmed: confirm };
}
// the whole case: workspace, the three saved mixes, the palette file and the Spatial Design output they are placed on
export async function mainMallCase({ base = '../../', scenario = 'vancouver-demo', starters = STARTERS, confirm = true } = {}) {
  const B = await loadBasics(base), w = demoWorkspace(B, scenario), e = await mixEngine(B, w), s = e.session, ids = {}, how = {};
  for (const [k, sid] of Object.entries(starters)) { const m = await keepStarter(B, s, sid); ids[k] = m.id; how[k] = complete(s, m.id, { confirm }); }
  return { B, M: B.M, w, mix: e, session: s, ids, how, palette: s.exportPalette(), out: s.out };
}
// A line inside one connected part of a bed, read from the bed's real outline: between its two farthest corners, drawn in
// from both ends until the whole of it lies inside. Stands in for a designer drawing a centreline; nothing about the bed changes.
export function axisLine(out, bedId, part = 0, inset = 0.12) {
  const mp = out.beds.find((b) => b.bedId === bedId).geometry.coordinates, ring = mp[part][0]; let best = null, bd = -1;
  for (let i = 0; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) { const d = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]); if (d > bd) { bd = d; best = [ring[i], ring[j]]; } }
  for (let t = inset; t < 0.45; t += 0.02) { const [p, q] = best, a = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], b = [q[0] - (q[0] - p[0]) * t, q[1] - (q[1] - p[1]) * t], chk = PL.checkLine(mp, [a, b]); if (chk.ok) return { bedId, coordinates: [a.map(PL.r4), b.map(PL.r4)], insetShare: PL.r4(t) }; }
  throw new Error('no straight line fits this part');
}
// The review composition: three methods on the three real demo beds, each where its plants have somewhere to stand.
//   area fill   Low dry carpet       the whole of "Sample across the path" (two parts either side of the path)
//   pattern     Flowering rhythm     the whole of "Sample bands" (two parts), the grid turned to the axis of Main Mall
//   row         Dogwood row          a centreline along "Sample island"
export function threeMethods(C, { seed = 20261130 } = {}) {
  const E = PL.createPlacementEngine({ out: C.out, palette: C.palette, siteDoc: C.M.doc, clock: CLOCK }), ax = C.out.frame.mallAxis.dir, angleDeg = PL.r4((Math.atan2(ax[1], ax[0]) * 180) / Math.PI);
  const area = E.plan.add({ mixId: C.ids.area, target: { kind: 'bed', bedId: 'bed.003' }, seed }).assignment, points = E.plan.add({ mixId: C.ids.points, target: { kind: 'bed', bedId: 'bed.001' }, seed, grid: { angleDeg } }).assignment, row = E.plan.add({ mixId: C.ids.row, line: axisLine(C.out, 'bed.002'), seed }).assignment;
  return { E, area, points, row, angleDeg };
}
export { X, PL };
