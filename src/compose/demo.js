// Phase 04 · the DEMO DESIGN, loaded on request and never by itself.
//
// It is the review case of the placement engine (tests/cases/main-mall-case.js), made in the live workspace through the same
// doors a designer uses: the three sample beds of Phase 02 are opened as the design, three hand-written example mixes of
// Phase 03 are kept in the palette and completed the way Customize would (a recorded size chosen, the proposed spacing,
// order and grid accepted and confirmed), a fourth is kept as it is (a concept: it shows what a mix without numbers does
// here), and then each mix is APPLIED with the engine. Nothing is replayed: the plants are computed on this page.
// Examples, not AI and not a recommendation; the beds are samples, not an existing planting.
import { fixtureAdapter, clone } from '../mix/index.js';
import { checkLine, r4 } from '../place/index.js';

export const DEMO_SEED = 20261130;
export const DEMO_MIXES = [{ key: 'area', starter: 'S3-carpet', name: 'Low dry carpet', complete: true }, { key: 'points', starter: 'S4-rhythm', name: 'Flowering rhythm', complete: true }, { key: 'row', starter: 'S5-line', name: 'Dogwood row', complete: true }, { key: 'concept', starter: 'S1-meadow', name: 'Grass matrix', complete: false }];

// what Customize would be used for before Composition: choose a recorded size, accept the proposed rules, confirm them
function complete(s, mixId) {
  const ops = []; for (const x of s.mix(mixId).members) { const opts = x.sizeOptions && x.sizeOptions.radiusM; if (x.radiusM === null && opts) { const o = opts.find((k) => k.tier === 'regional') || opts[0]; ops.push({ type: 'set_parameter', memberId: x.id, field: 'radiusM', value: o.radiusM, refs: o.claimIds, note: 'one of the recorded values, chosen for the demo design' }); } }
  if (ops.length) s.apply({ mixId, edit: { type: 'batch', ops } });
  try { s.apply(s.planProvisionalParameters(mixId)); } catch (e) { if (e.code !== 'NO_CHANGE') throw e; }
  try { s.apply(s.planConfirm(mixId)); } catch (e) { if (e.code !== 'NO_CHANGE') throw e; }
}
// A line inside one connected part of a bed, read from its real outline: between its two farthest corners, drawn in from both
// ends until the whole of it lies inside. Stands in for a designer drawing a centreline.
export function axisLine(out, bedId, part = 0, inset = 0.12) {
  const mp = out.beds.find((b) => b.bedId === bedId).geometry.coordinates, ring = mp[part][0]; let best = null, bd = -1;
  for (let i = 0; i < ring.length; i++) for (let j = i + 1; j < ring.length; j++) { const d = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]); if (d > bd) { bd = d; best = [ring[i], ring[j]]; } }
  for (let t = inset; t < 0.45; t += 0.02) { const [p, q] = best, a = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], b = [q[0] - (q[0] - p[0]) * t, q[1] - (q[1] - p[1]) * t]; if (checkLine(mp, [a, b]).ok) return { bedId, coordinates: [a.map(r4), b.map(r4)] }; }
  throw new Error('no straight line fits this part');
}

// cmp: the ComposeUI. -> { plants, assignments }
export async function loadDemo(cmp, { base = './' } = {}) {
  const ui = cmp.ui, ws = ui.ws, DEMO = await (await fetch(base + 'docs/phase-02-1/demo/main-mall-demo-context.json')).json(), ST = cmp.ui.mix.ST || await (await fetch(base + 'src/mixui/starters.json')).json();
  // 1 · the sample beds become the design (Spatial Design's own import), with the demo conditions they were described under
  ws.getClassLegend('all'); ws.importContext(clone(DEMO)); if (ws.activeScenarioId !== 'vancouver-demo' && ws.scenarios['vancouver-demo']) ws.setScenario('vancouver-demo'); ws.getClassLegend('all'); ws.save();
  // 2 · the example mixes are kept in the palette, through the session's own path
  const s = ui.mix.s; s.refresh(); try { s.setScope({ kind: 'allBeds' }); } catch { /* the scope stays as it is */ }
  const ids = {};
  for (const d of DEMO_MIXES) { const have = s.palette.map((id) => s.mix(id)).find((m) => m && m.name === d.name && m.source && String(m.source.ref || m.source.source || '').includes(d.starter)) || s.palette.map((id) => s.mix(id)).find((m) => m && m.name === d.name);
    // a mix that is already in the palette is used as it is. The beds were just replaced, so Phase 03 holds it as stale: it is
    // re-checked against the beds that are there now (the session's own re-check; nothing of the mix is changed)
    if (have) { ids[d.key] = have.id; try { s.revalidate(have.id); } catch { /* it stays as the session has it; the reader will say what is missing */ } if (d.complete && s.placementInput(have.id).state !== 'validated_input') complete(s, have.id); continue; }
    const f = ST.fixtures.find((x) => x.id === d.starter); await s.ask(f.text, { adapter: fixtureAdapter(ST.fixtures, 'starter-mixes') }); s.submitProposals(clone(f.submission), { source: 'starter-mixes#' + f.id, label: ST.label }); const m = s.keep(s.proposals.find((p) => p.name === d.name) ? s.proposals.find((p) => p.name === d.name).id : s.proposals[0].id); ids[d.key] = m.id; if (d.complete) complete(s, m.id); }
  ui.mix.save();
  // 3 · each mix is applied by the engine, on the real geometry
  cmp.sync(); const P = cmp.P; P.clear(); const ax = P.out.frame.mallAxis.dir, angleDeg = r4((Math.atan2(ax[1], ax[0]) * 180) / Math.PI);
  P.apply({ mixId: ids.area, target: { kind: 'bed', bedId: 'bed.003' }, seed: DEMO_SEED, createdBy: 'demo design' });
  P.apply({ mixId: ids.points, target: { kind: 'bed', bedId: 'bed.001' }, seed: DEMO_SEED, grid: { angleDeg }, createdBy: 'demo design' });
  P.apply({ mixId: ids.row, line: axisLine(P.out, 'bed.002'), seed: DEMO_SEED, createdBy: 'demo design' });
  P.undoStack.length = 0; P.redoStack.length = 0;
  return { ids, plants: P.plants().length, assignments: P.plan.list.length };
}
