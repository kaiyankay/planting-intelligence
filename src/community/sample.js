// Phase 03 · THE PLANTING SAMPLE of a recipe: the mix set out by the placement engine on a plain sample plot, at real scale.
//
// A recipe (a mix with its arrangement: Area, Row or Pattern, and the numbers that arrangement needs) is a rule, not a
// drawing. To show what the rule gives, the SAME solvers that place it on a bed in Composition (src/place/solvers.js) are
// run here on a rectangle with no site conditions and no obstacles: an area fill of the rectangle, a point pattern on the
// grid of the mix, or a row along its middle. The result is real instances in metres (id, plant, x, y, radius, height),
// drawn by the shared Community Plan and Individual Plan.
//
// What a sample is NOT: it is not a bed, it knows no light or soil (every fit reads "unknown" and is not shown), and its
// coordinates are never copied or scaled onto a bed. Composition solves the recipe again on the real outline.
// The same recipe, arrangement, plot and seed give the same sample.
import { readPlacementInput } from '../mix/placement.js';
import { plantsOf, rulesFor } from '../place/index.js';
import { solveArea, solvePoints, solveRow, gridPoints } from '../place/solvers.js';
import { DiscIndex } from '../place/geometry.js';
import { fitChecker } from '../place/environment.js';
import { applyProportion, setParameter } from '../mix/member.js';

export const SAMPLE_SEED = 20261205, SAMPLE_TARGET_PLANTS = 110, SAMPLE_MAX_SIDE = 36;
const r2 = (v) => Math.round(v * 100) / 100, KIND = { area_fill: 'area', points: 'pattern', row: 'row' };
const cache = new Map();

// the plot: wide enough for the widest plant several times over, small enough to stay readable (about SAMPLE_TARGET_PLANTS plants)
function plotFor(plants, pattern, grid) {
  const d = plants.map((p) => 2 * p.radiusM + Math.max(0, p.gapM || 0)), dmax = Math.max(...d), tot = plants.reduce((t, p) => t + p.share, 0) || 1, per = plants.reduce((t, p) => t + (p.share / tot) * Math.PI * p.radiusM * p.radiusM, 0);
  if (pattern === 'row') { const step = plants.reduce((t, p, i) => t + (p.share / tot) * d[i], 0), n = plants.length > 1 ? Math.max(6, plants.length * 3) : 6, w = Math.min(SAMPLE_MAX_SIDE * 2, Math.max(4, step * (n - 1) + dmax * 1.4)), h = Math.max(1.6, dmax * 1.6); return { w: r2(w), h: r2(h) }; }
  if (pattern === 'points' && grid) { const s = grid.spacingM, cols = Math.max(4, Math.min(22, Math.round(Math.sqrt(SAMPLE_TARGET_PLANTS * 1.8)))), w = Math.min(SAMPLE_MAX_SIDE, Math.max(dmax * 3, s * cols)); return { w: r2(w), h: r2(Math.max(dmax * 2, w * 0.56)) }; }
  const area = Math.max(per * SAMPLE_TARGET_PLANTS * 1.25, 6), w = Math.min(SAMPLE_MAX_SIDE, Math.max(Math.sqrt(area / 0.56), dmax * 3.2, 3)); return { w: r2(w), h: r2(w * 0.56) };
}

// mix: the mix object as the session holds it (a proposal, a draft or a saved one) · kind: 'area_fill' | 'points' | 'row' (default: the
// arrangement the recipe names) -> { ok, kind, plot, ring, plants, counts, provisional, blockers, result, line?, grid?, ms }
export function solveSample(mix, { kind = null, seed = SAMPLE_SEED, plot = null, packingRatio = null } = {}) {
  const pattern = kind || (mix.placementRules && mix.placementRules.pattern) || null; if (!pattern) return { ok: false, kind: null, code: 'NO_ARRANGEMENT', blockers: ['No arrangement is set: choose Area, Row or Pattern.'], plants: [] };
  const key = JSON.stringify([mix.id, mix.revision, pattern, seed, plot, packingRatio, mix.members.map((m) => [m.id, m.plantId, m.weight, m.proportion && m.proportion.value, m.radiusM, m.spacing, m.clusterRadiusM, m.heightM]), mix.placementRules]);
  if (cache.has(key)) return cache.get(key); if (cache.size > 80) cache.clear();
  const t0 = performance.now(), palette = { schema: 'planting-intelligence/mix-palette', schemaVersion: '0.4.0', mixes: [mix], palette: [mix.id] }; let rd, out;
  const done = (v) => { v.ms = Math.round(performance.now() - t0); cache.set(key, v); return v; };
  try { rd = readPlacementInput(palette, mix.id, { kind: KIND[pattern], geometry: { kind: pattern === 'row' ? 'line' : pattern === 'points' ? 'points' : 'area', ref: 'sample' }, application: {} }); } catch (e) { return done({ ok: false, kind: pattern, code: e.code || 'READ', blockers: [String(e.message || e)], plants: [] }); }
  if (!rd.ready) return done({ ok: false, kind: pattern, code: 'NOT_READY', blockers: rd.blockers.slice(), needs: rd.needs || [], plants: [] });
  try {
    const input = rd.input, plants = plantsOf(input), a = { id: 'sample', mixId: mix.id, mixRevision: mix.revision, pattern, seed, options: packingRatio ? { packingRatio } : {} }, rules = rulesFor(a, input).values;
    if (!plants.length || plants.some((p) => !(p.radiusM > 0))) return done({ ok: false, kind: pattern, code: 'NO_SIZE', blockers: ['A plant has no spread set: the sample cannot be drawn to scale.'], plants: [] });
    const grid0 = input.arrangement && input.arrangement.pointPattern ? input.arrangement.pointPattern : null, P = plot || plotFor(plants, pattern, grid0), ring = [[0, 0], [P.w, 0], [P.w, P.h], [0, P.h], [0, 0]], region = [[ring]];
    const env = { fragAt: () => null, fit: fitChecker() }, obstacles = { discs: [], polygons: [], unknownTrunk: [] }, fixed = new DiscIndex(1);
    const order = input.arrangement.memberOrder && input.arrangement.memberOrder.kind === 'explicit' ? { kind: 'explicit', memberKeys: input.arrangement.memberOrder.memberIds.map((id) => `${input.mixId}:${id}`) } : null;
    let S, extra = {};
    if (pattern === 'area_fill') S = solveArea({ assignment: a, plants, region, physical: region, within: null, seed, rules, env, obstacles, fixed, locked: [], idStart: 0 });
    else if (pattern === 'points') { if (!grid0) return done({ ok: false, kind: pattern, code: 'NO_GRID', blockers: ['No grid is set for the pattern.'], plants: [] }); const grid = { layout: grid0.layout, spacingM: grid0.spacingM, angleDeg: 0, origin: null }, pts = gridPoints(region, grid); S = solvePoints({ assignment: a, plants, region, physical: region, points: pts, order, rules, env, obstacles, fixed, supplied: false }); extra = { grid: { ...grid, points: pts.length } }; }
    else { const y = P.h / 2, inset = Math.max(...plants.map((p) => p.radiusM)) * 0.7, line = [[r2(inset), r2(y)], [r2(P.w - inset), r2(y)]]; S = solveRow({ assignment: a, plants, region: [region[0]], line, order, rules, env, obstacles, fixed }); extra = { line }; }
    out = { ok: true, kind: pattern, plot: P, ring, plants: S.plants, counts: S.counts, provisional: rd.state === 'provisional' ? rd.provisional.slice() : [], derived: rd.derived || [], arrangement: input.arrangement, rules, seed, stopped: S.stopped || null, area: S.area || null, points: S.points || null, row: S.row || null, notApplied: S.notApplied || [], perM2: r2(S.plants.length / (P.w * P.h)), ...extra };
  } catch (e) { return done({ ok: false, kind: pattern, code: e.code || 'SOLVE', blockers: [String(e.message || e)], plants: [] }); }
  return done(out);
}

// A COPY of a recipe that can be drawn before every number is chosen (Discover, a draft in Customize). Nothing is written to
// the mix: the copy is used for the sample only, and what was assumed for it is listed so the page can say so.
//   a member without a chosen spread     one of its recorded values (the regional one first); where none is on record, the
//                                        visual estimate of its growth form (estimateSpread), named as an estimate
//   a member without a spacing           plants of the member touch at that spread (rule P-S1, the engine's own proposal)
// -> { mix, assumed: [{ memberId, name, field, value, basis }] }
export function previewRecipe(mix, { estimateSpread = null } = {}) {
  const m = JSON.parse(JSON.stringify(mix)), assumed = [];
  for (const x of m.members) {
    x.parameterBasis = x.parameterBasis || []; const name = x.plantName || x.plantId;
    if (!(x.radiusM > 0)) { const opts = x.sizeOptions && x.sizeOptions.radiusM, o = opts && opts.length ? opts.find((k) => k.tier === 'regional') || opts[0] : null, est = !o && estimateSpread ? estimateSpread(x) : null;
      if (o && o.radiusM > 0) { setParameter(x, 'radiusM', o.radiusM, 'design_assumption', [], 'sample only'); assumed.push({ memberId: x.id, name, field: 'spread', value: r2(o.radiusM * 2), basis: 'a recorded value, not chosen yet' }); }
      else if (est > 0) { setParameter(x, 'radiusM', r2(est / 2), 'design_assumption', [], 'sample only'); assumed.push({ memberId: x.id, name, field: 'spread', value: r2(est), basis: 'no spread on record: a visual estimate of its growth form' }); }
      if (x.radiusM > 0) applyProportion(x); }
    if (!x.spacing && x.radiusM > 0) { x.spacing = { kind: 'edge_gap_m', valueM: 0 }; assumed.push({ memberId: x.id, name, field: 'spacing', value: r2(x.radiusM * 2), basis: 'plants touch at their spread (rule P-S1), not confirmed' }); }
  }
  return { mix: m, assumed };
}
