// Phase 04 · Placement Engine · the three solvers: AREA FILL, POINT PATTERN, ROW.
//
// Independent web implementations. The public documentation of Land Kit's planting components was read for what such a step
// takes and gives (docs/phase-04/LANDKIT_NOTES.md): a fill takes an area, an environment, plants with a radius, a self
// spacing, a cluster radius and a weight, a packing ratio and a buffer; a pattern fill takes points, ignores self spacing
// and reports the points it could not fill; a row stacks plants along a curve by radius + spacing; plants that are already
// there stay where they are. How that product computes any of it is not documented and was not looked for: nothing below is
// its algorithm, and nothing is claimed to behave like it beyond those inputs and outputs.
//
// What every solver holds to:
//   · positions are real coordinates in metres inside the real outline (parts, holes), never snapped to the 1 m cells
//   · a plant is placed only where its centre passes: outline and edge rule, kept elements and existing trunks, the plants
//     that are already there (other assignments, locked plants), its own neighbours, and the environment of the fragment it
//     stands in. "Known not to fit" is never placed. "Unknown" is placed only under the stated policy and is marked.
//   · sizes and spacings are the numbers of the Mix Contract. The size a plant is DRAWN at in Phase 03 is never an input.
//   · the mix is not changed to fill more: where the plant that is due cannot be placed, the solver says so and stops or
//     leaves a gap; it does not hand its place to another plant unless the assignment says so explicitly.
//   · the same input and the same seed give the same plants, in the same order, with the same ids.
import { PlaceError, isNum, r4, rng, partAt, inPoly, distToPoly, bboxOfMP, areaMP, edgeIndex, DiscIndex, requiredDistance, gapOf, lineLength, pointAtArc, segInPoly, LAYERS, LAYER_RULE, standsUnder } from './geometry.js';

export const EPS = 1e-9;
// Coordinates are stored to 0.1 mm. A distance between two stored positions can therefore be off by up to 0.15 mm from the
// distance that was laid out exactly (along a line, on a grid): such positions are compared with this tolerance.
export const STORE_TOL = 2e-4;
// The candidate lattice of an area fill: a sixth of the smallest centre distance of the mix, between 5 and 25 cm.
// SETTLE: how much the room to the SECOND nearest thing counts when a plant chooses its place (a plant that sits against two
// neighbours leaves less waste than one that sits against one). JITTER: the seeded share of a step that breaks near-ties.
export const STEP_DIV = 6, STEP_MIN = 0.05, STEP_MAX = 0.25, SETTLE = 0.5, JITTER = 0.25;
export const EDGE_RULES = ['radius_inside', 'centre_inside'];
export const UNKNOWN_POLICIES = ['place_and_flag', 'skip'];
export const EXHAUSTED_POLICIES = ['stop', 'continue'];
export const REASONS = { outside: 'outside the target', edge: 'too close to the outline for this plant', obstacle: 'on or against an existing tree trunk', fixed_element: 'on or against a kept element of the site', environment: 'known not to fit the conditions here', unknown_environment: 'fit unknown here, and the assignment skips unknown positions', neighbour: 'too close to a plant that is already there', own: 'too close to a plant of this assignment', order: 'the plant due here by the order of the mix could not stand here' };

// ---- what is at a position (once), and whether one plant may stand there ------------------------------------------------------
// C = { region, physical, edges, inner, env: { fragAt, fit }, obstacles: { discs, polygons, paths }, fixed: DiscIndex, rules, reach, maxGap }
//
// BOUNDARY POLICY (Phase 04 final). Two kinds of line bound a plant, and they are not the same thing:
//   PHYSICAL   the outline of the bed itself: its outer edge, its holes, the gap between its parts. Beyond it is paving, lawn
//              or a kept element. The edge rule and the buffer are measured against THIS line, and only this line.
//   INTERNAL   the outline of the assignment where it runs INSIDE a bed: the limit of a zone, a class group, a drawn region,
//              or the line where another assignment took its ground. It decides whose plant a position belongs to: the
//              CENTRE of a plant stays inside its assignment. Its crown may reach over an internal line, as far as the
//              physical outline and the spacing to every other plant allow. How far it reaches is recorded per plant.
// `physical` is the bed (all parts, with holes) the region lies in; when it is not given the region is taken as physical,
// which is what a whole-bed target is.
export function makeContext({ region, physical = null, env, obstacles = null, fixed = null, rules, plants }) {
  if (!region || !region.length) throw new PlaceError('NO_REGION', 'the target has no area');
  const maxR = Math.max(...plants.map((p) => p.radiusM)), maxGap = Math.max(0, ...plants.map(gapOf)), phys = physical && physical.length ? physical : region;
  return { region, physical: phys, edges: edgeIndex(phys, 1), inner: phys === region ? null : edgeIndex(region, 1), env, obstacles: { discs: [], polygons: [], paths: [], ...(obstacles || {}) }, fixed: fixed || new DiscIndex(1), rules, reach: (rules.bufferM || 0) + maxR + 0.01, maxR, maxGap };
}
export function probe(x, y, C) {
  const part = partAt(C.region, x, y); if (part < 0) return { inside: false, part };
  // dB: to the physical outline of the bed. dR: to the outline of the assignment (the same line for a whole bed)
  const P = { inside: true, part, dB: C.edges.dist(x, y, C.reach), dR: C.inner ? C.inner.dist(x, y, C.reach) : null, frag: C.env.fragAt(x, y), discs: [], inFixed: null, dFixed: Infinity, dPath: Infinity };
  if (P.dR === null) P.dR = P.dB; if (C.inner && partAt(C.physical, x, y) < 0) return { inside: false, part: -1 };
  for (const o of C.obstacles.discs) { const d = Math.hypot(o.x - x, o.y - y); if (d <= o.radiusM + C.reach) P.discs.push({ o, d }); }
  for (const f of C.obstacles.polygons) for (const poly of f.mp) { if (inPoly(poly, x, y)) P.inFixed = f.id; const d = distToPoly(poly, x, y); if (d < P.dFixed) { P.dFixed = d; P.fixedId = f.id; } }
  // paving next to the bed: only where a crown could reach it (near the physical outline)
  if (P.dB <= C.reach) for (const f of C.obstacles.paths || []) { if (f.box && (x < f.box[0] - C.reach || x > f.box[2] + C.reach || y < f.box[1] - C.reach || y > f.box[3] + C.reach)) continue; for (const poly of f.mp) { const d = inPoly(poly, x, y) ? 0 : distToPoly(poly, x, y); if (d < P.dPath) { P.dPath = d; P.pathId = f.id; } } }
  return P;
}
// -> { ok, reason?, detail?, slack, fit, overhangM, overPathM, overInternalM }   slack = the room left to the nearest thing of the site (not to plants)
// The edge rule is about the PHYSICAL outline (radius_inside: the whole plant inside the bed; centre_inside: its centre).
// A kept element and an existing trunk are kept clear by the WHOLE plant under either rule: a row may reach over the edge
// of its bed, it may not stand in a trunk or on a kept element.
export function judge(plant, P, C, edge = C.rules.edgeRule) {
  if (!P.inside) return { ok: false, reason: 'outside' };
  const r = plant.radiusM, body = edge === 'radius_inside' ? r : 0, need = (C.rules.bufferM || 0) + body; let slack = P.dB - need;
  if (P.dB < need - EPS) return { ok: false, reason: 'edge', detail: { distanceM: r4(P.dB), neededM: r4(need) } };
  if (P.inFixed) return { ok: false, reason: 'fixed_element', detail: { id: P.inFixed } };
  if (P.dFixed < r - EPS) return { ok: false, reason: 'fixed_element', detail: { id: P.fixedId, distanceM: r4(P.dFixed), neededM: r4(r) } };
  if (P.dFixed - r < slack) slack = P.dFixed - r;
  for (const { o, d } of P.discs) { const n = o.radiusM + r; if (d < n - EPS || (o.radiusM === 0 && d < 1e-6)) return { ok: false, reason: 'obstacle', detail: { id: o.id, distanceM: r4(d), neededM: r4(n) } }; if (d - n < slack) slack = d - n; }
  const fit = C.env.fit(plant, P.frag);
  if (fit.state === 'not_supported') return { ok: false, reason: 'environment', detail: { fragmentId: P.frag ? P.frag.fragmentId : null, checks: fit.checks }, fit };
  if (fit.state === 'unknown' && C.rules.unknownPolicy === 'skip') return { ok: false, reason: 'unknown_environment', detail: { why: fit.why }, fit };
  // what the crown reaches over: the physical outline (overhangM), paving beyond it (overPathM), an internal line (overInternalM)
  return { ok: true, slack, fit, overhangM: Math.max(0, r - P.dB), overPathM: Number.isFinite(P.dPath) ? Math.max(0, r - P.dPath) : 0, overInternalM: C.inner ? Math.max(0, Math.min(r, P.dB) - P.dR) : 0, ...(P.pathId && r > P.dPath ? { pathId: P.pathId } : {}) };
}
// One position for one plant against everything: the site (judge) and every plant that stands (index). Used by the solvers'
// callers for a single edit (a plant moved by hand): the same tests a solver makes, on one point. -> { ok, reason?, detail?, J?, P? }
export function checkPosition(plant, x, y, C, { index = null, req = requiredDistance, ignoreId = null } = {}) {
  const P = probe(x, y, C), J = judge(plant, P, C); if (!J.ok) return { ok: false, reason: J.reason, detail: J.detail || null, P };
  let hit = null; if (index) index.near(x, y, plant.radiusM + index.maxR + Math.max(C.maxGap, 2), (d, dist) => { if (d.id === ignoreId || hit) return; const n = req(plant, d); if (dist < n - EPS) hit = { id: d.id, distanceM: r4(dist), neededM: r4(n), assignmentId: d.assignmentId || null }; });
  return hit ? { ok: false, reason: 'neighbour', detail: hit, P } : { ok: true, J, P };
}
// the plants that were there before this assignment: is the position clear of them -> null, or the one in the way
export function clearOf(index, plant, x, y, C, req = requiredDistance) {
  let hit = null, margin = Infinity; index.near(x, y, plant.radiusM + index.maxR + Math.max(C.maxGap, 2), (d, dist) => { const n = req(plant, d); if (dist < n - EPS) { if (!hit) hit = { id: d.id, distanceM: r4(dist), neededM: r4(n) }; } else if (dist - n < margin) margin = dist - n; });
  return { hit, margin };
}
// one finished plant of a result
export function plantOut(a, plant, x, y, P, J, n, extra = {}) {
  return { id: `${a.id}:p${String(n).padStart(4, '0')}`, assignmentId: a.id, mixId: a.mixId, memberId: plant.memberId, memberKey: plant.memberKey, plantId: plant.plantId, name: plant.name, x: r4(x), y: r4(y), radiusM: plant.radiusM, heightM: plant.heightM ?? null, gapM: plant.gapM ?? null, ...(plant.layer ? { layer: plant.layer, shade: plant.shade || 'unknown' } : {}),
    bedId: P.frag ? P.frag.bedId : null, fragmentId: P.frag ? P.frag.fragmentId : null, cellId: P.frag ? P.frag.cellId : null, part: P.part, fit: J.fit.state === 'supported' ? 'supported' : 'unknown', ...(J.fit.state === 'unknown' ? { fitUnknownBecause: J.fit.why } : {}),
    edgeDistanceM: Number.isFinite(P.dB) ? r4(P.dB) : null, overhangM: r4(J.overhangM || 0), ...(J.overPathM > 0 ? { overPathM: r4(J.overPathM), pathId: J.pathId || null } : {}), ...(J.overInternalM > 0 ? { overInternalM: r4(J.overInternalM) } : {}), locked: false, ...extra };
}
// counts, shares and their distance from what the mix asks for
export function tally(plants, placed) {
  const N = placed.length, tot = plants.reduce((a, p) => a + p.share, 0) || 1, foot = (p) => Math.PI * p.radiusM * p.radiusM, cover = plants.map((p) => placed.filter((q) => q.memberKey === p.memberKey).length * foot(p)), ctot = cover.reduce((a, b) => a + b, 0);
  return { total: N, byMember: plants.map((p, i) => { const n = placed.filter((q) => q.memberKey === p.memberKey).length, target = p.share / tot, got = N ? n / N : null;
    return { memberId: p.memberId, plantId: p.plantId, name: p.name, targetCountShare: r4(target), count: n, achievedCountShare: got === null ? null : r4(got), deviation: got === null ? null : r4(got - target), expectedCount: r4(target * N), radiusM: p.radiusM,
      footprintM2: r4(n * foot(p)), achievedCoverShare: ctot ? r4(cover[i] / ctot) : null, ...(p.proportion && p.proportion.of === 'cover' ? { targetCoverShare: r4(p.proportion.share), coverDeviation: ctot ? r4(cover[i] / ctot - p.proportion.share) : null } : {}) }; }),
    note: 'count shares are what the mix asks for (relative_count). Cover is the sum of the plants\' own discs (π r²): a result of the placement, not a growth prediction.' };
}
const shareOrder = (plants) => { const tot = plants.reduce((a, p) => a + p.share, 0) || 1; return plants.map((p) => p.share / tot); };
// the member that is due next: the one furthest behind its share of the count (ties: the order of the mix)
function due(w, n, N, live) { let best = -1, bv = -Infinity; for (let i = 0; i < w.length; i++) { if (!live[i]) continue; const d = w[i] * (N + 1) - n[i]; if (d > bv + 1e-12) { bv = d; best = i; } } return best; }

// ================================================================================================================ AREA FILL
// spec = { assignment, plants[], region (MP), within (MP | null), seed, rules, env, obstacles, fixed (DiscIndex), locked[] }
// rules = { packingRatio, bufferM, edgeRule, unknownPolicy, onExhausted, candidateStepM }
//
// 1. CANDIDATES. A lattice of possible centres over the target at step h, shifted and jittered by the seed (up to a quarter
//    of a step), kept where it lies inside the target. h is a sixth of the smallest centre distance of the mix, between
//    5 cm and 25 cm unless the assignment sets it: fine enough that a plant can sit against its neighbours.
// 2. WHO MAY STAND WHERE. Per plant of the mix, every candidate is tested once against the outline and the edge rule, kept
//    elements, trunks, the plants that are already there, and the environment of its fragment.
// 3. FILLING. One plant at a time. The plant DUE is the one furthest behind its share of the count. It takes the free
//    candidate with the least room around it (to the nearest thing, and half as much again to the second nearest: a plant
//    that sits against two neighbours wastes less ground than one that sits against one), so the stand grows as a front and
//    closes on itself; near-ties are broken by a seeded number. A smaller plant goes where it takes the fewest remaining
//    positions from the LARGER plants of the mix (the strip along the edge, a corner, the room between larger plants), and
//    among equal positions the tightest: otherwise the small plants would scatter over the ground the large ones need, and
//    the large ones would run out long before the bed is full. With a cluster radius, a plant stays within that radius of the first
//    plant of its group until the group has no room left, then starts a new group as far from its other groups as it can.
//    Distances inside the assignment are the contract's centre distances divided by the square root of the packing ratio
//    (ratio 1 = the spacing as written; 0.5 = each plant claims twice the ground).
// 4. END. When the plant due has no candidate left. Under "stop" (the default) the fill ends there and says which plant ran
//    out: going on with the others would change the mix. Under "continue" the others go on and the result says by how much
//    the shares moved.
export function solveArea(spec) {
  const { assignment: a, plants, region, within = null, seed, rules, locked = [], idStart = 0 } = spec, m = plants.length; if (!m) throw new PlaceError('NO_PLANTS', 'no plant with a share');
  const C = makeContext(spec), rho = rules.packingRatio, widen = 1 / Math.sqrt(rho), req = (p, q) => requiredDistance(p, q) * widen;
  const pitch = plants.map((p) => req(p, p)), minPitch = Math.min(...pitch), hAsked = rules.candidateStepM; let h = isNum(hAsked) ? hAsked : Math.min(STEP_MAX, Math.max(STEP_MIN, minPitch / STEP_DIV));
  const box = bboxOfMP(region), MAXC = 600000; while (((box[2] - box[0]) / h + 2) * ((box[3] - box[1]) / h + 2) > MAXC * 4) h *= 1.25;
  const R = rng(seed), ox = R() * h, oy = R() * h, cols = Math.ceil((box[2] - box[0]) / h) + 2, rows = Math.ceil((box[3] - box[1]) / h) + 2, at = new Int32Array(cols * rows).fill(-1), cx = [], cy = [], gi = [], gj = [], P = [], noise = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const jx = (R() - 0.5) * 0.5 * h, jy = (R() - 0.5) * 0.5 * h, nz = R(), x = r4(box[0] - h + ox + i * h + jx), y = r4(box[1] - h + oy + j * h + jy);   // stored to 0.1 mm, and tested as stored
    if (partAt(region, x, y) < 0 || (within && partAt(within, x, y) < 0)) continue; at[j * cols + i] = cx.length; cx.push(x); cy.push(y); gi.push(i); gj.push(j); noise.push(nz); P.push(null); }
  const Cn = cx.length; if (Cn > MAXC) throw new PlaceError('TOO_FINE', `the candidate step ${r4(h)} m gives ${Cn} candidates on this target: choose a larger candidateStepM`);
  const BIG = 1e6, valid = plants.map(() => new Uint8Array(Cn)), slack = plants.map(() => new Float32Array(Cn).fill(BIG)), slack2 = plants.map(() => new Float32Array(Cn).fill(BIG)), fitOf = plants.map(() => new Uint8Array(Cn)) /* 1 supported · 2 unknown · 3 not supported */, blocked = plants.map(() => ({ edge: 0, obstacle: 0, fixed_element: 0, environment: 0, unknown_environment: 0, neighbour: 0 }));
  for (let c = 0; c < Cn; c++) { const pr = P[c] = probe(cx[c], cy[c], C);
    for (let k = 0; k < m; k++) { const J = judge(plants[k], pr, C); fitOf[k][c] = J.fit ? (J.fit.state === 'supported' ? 1 : J.fit.state === 'unknown' ? 2 : 3) : 0; if (!J.ok) { blocked[k][J.reason]++; continue; }
      const nb = clearOf(C.fixed, plants[k], cx[c], cy[c], C); if (nb.hit) { blocked[k].neighbour++; continue; } valid[k][c] = 1; slack[k][c] = Math.min(J.slack, nb.margin, BIG); } }
  const own = new DiscIndex(Math.max(0.5, minPitch)), placed = [], n = new Array(m).fill(0), live = new Array(m).fill(true), w = shareOrder(plants), care = 3 * h, centres = plants.map(() => []), current = plants.map(() => null);
  // every candidate within `reach` of a position
  const around = (x, y, reach, fn) => { const i0 = Math.max(0, Math.floor((x - reach - box[0] + h - ox) / h) - 1), i1 = Math.min(cols - 1, Math.ceil((x + reach - box[0] + h - ox) / h) + 1), j0 = Math.max(0, Math.floor((y - reach - box[1] + h - oy) / h) - 1), j1 = Math.min(rows - 1, Math.ceil((y + reach - box[1] + h - oy) / h) + 1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = at[j * cols + i]; if (c >= 0) fn(c, Math.hypot(cx[c] - x, cy[c] - y)); } };
  // HARM: for a plant k and a candidate c, how many positions of LARGER plants of the mix a plant k at c would take away.
  // Kept up to date as positions go, so that a smaller plant can be put where it costs the larger ones least.
  const larger = plants.map((p, k) => plants.map((q, j) => j).filter((j) => plants[j].radiusM > p.radiusM + 1e-9)), smaller = plants.map((p, j) => plants.map((q, k) => k).filter((k) => larger[k].includes(j)));
  // The positions of a larger plant are counted on every q-th candidate only (q so that the sample stays about an eighth of the
  // pair's distance apart): the count is used to compare places, and a sample compares them as well as all of them would.
  const stride = plants.map((p, j) => (smaller[j].length ? Math.max(1, Math.floor(Math.min(...smaller[j].map((k) => req(plants[k], p))) / (8 * h))) : 1)), sampled = (j, c) => gi[c] % stride[j] === 0 && gj[c] % stride[j] === 0;
  let work = 0; for (let k = 0; k < m; k++) for (const j of larger[k]) work += (Cn / (stride[j] * stride[j])) * Math.PI * (req(plants[k], plants[j]) / h) ** 2; const useHarm = work > 0 && work < 3e8, harm = plants.map((p, k) => (useHarm && larger[k].length ? new Int32Array(Cn) : null));
  // (the same test as `around` with d < need - EPS, written out: this loop is most of the time of a fill. The squared distance
  //  decides wherever it is clear of the limit; only a distance within rounding of it is measured as before, so no count changes)
  const needOf = plants.map((p) => plants.map((q) => req(p, q)));
  const harmOf = (j, c2, by) => { if (!sampled(j, c2)) return; const x = cx[c2], y = cy[c2];
    for (const k of smaller[j]) { const need = needOf[k][j], H = harm[k], lim = need - EPS, l2 = lim * lim, lo = l2 * (1 - 1e-9), hi = l2 * (1 + 1e-9);
      const i0 = Math.max(0, Math.floor((x - need - box[0] + h - ox) / h) - 1), i1 = Math.min(cols - 1, Math.ceil((x + need - box[0] + h - ox) / h) + 1), j0 = Math.max(0, Math.floor((y - need - box[1] + h - oy) / h) - 1), j1 = Math.min(rows - 1, Math.ceil((y + need - box[1] + h - oy) / h) + 1);
      for (let jj = j0; jj <= j1; jj++) { const row = jj * cols; for (let ii = i0; ii <= i1; ii++) { const c = at[row + ii]; if (c < 0) continue; const dx = cx[c] - x, dy = cy[c] - y, s2 = dx * dx + dy * dy; if (s2 < lo || (s2 <= hi && Math.hypot(dx, dy) < lim)) H[c] += by; } } } };
  if (useHarm) for (let j = 0; j < m; j++) if (smaller[j].length) for (let c = 0; c < Cn; c++) if (valid[j][c]) harmOf(j, c, 1);
  const drop = (j, c) => { if (valid[j][c]) { valid[j][c] = 0; if (useHarm && smaller[j].length) harmOf(j, c, -1); } };
  const mark = (k0, x, y) => { for (let k = 0; k < m; k++) { const need = req(plants[k], plants[k0]), S = slack[k], S2 = slack2[k]; around(x, y, need + care, (c, d) => { if (d < need - EPS) drop(k, c); else { const v = d - need; if (v < S[c]) { S2[c] = S[c]; S[c] = v; } else if (v < S2[c]) S2[c] = v; } }); } };
  // plants kept from an earlier result of this assignment: they stay where they are, are counted, and are checked again
  const lockedOut = [], lockedBad = [];
  // Each is tested again like any position: against the site, against the plants of OTHER assignments (fixed), and against
  // the kept plants before it. One that no longer passes is NOT kept and is NOT dropped in silence: it is listed in
  // `locked.refused` with the reason, and the caller decides (index.js refuses the whole edit when a lock was asked for).
  for (const q of locked) { const k = plants.findIndex((p) => p.memberKey === q.memberKey); if (k < 0) { lockedBad.push({ id: q.id, reason: 'member', note: 'its member is no longer in the mix' }); continue; }
    const pr = probe(q.x, q.y, C), J = judge(plants[k], pr, C); if (!J.ok) { lockedBad.push({ id: q.id, reason: J.reason, detail: J.detail || null }); continue; }
    const nb = clearOf(C.fixed, plants[k], q.x, q.y, C); if (nb.hit) { lockedBad.push({ id: q.id, reason: 'neighbour', detail: nb.hit }); continue; }
    const ow = clearOf(own, plants[k], q.x, q.y, C, req); if (ow.hit && ow.hit.neededM - ow.hit.distanceM > STORE_TOL) { lockedBad.push({ id: q.id, reason: 'own', detail: ow.hit }); continue; }
    lockedOut.push({ ...q, ...(plants[k].layer ? { layer: plants[k].layer, shade: plants[k].shade || 'unknown' } : {}), bedId: pr.frag ? pr.frag.bedId : q.bedId, fragmentId: pr.frag ? pr.frag.fragmentId : q.fragmentId, cellId: pr.frag ? pr.frag.cellId : q.cellId, part: pr.part, fit: J.fit.state === 'supported' ? 'supported' : 'unknown', edgeDistanceM: Number.isFinite(pr.dB) ? r4(pr.dB) : null, overhangM: r4(J.overhangM || 0), locked: true }); own.add({ ...q, radiusM: plants[k].radiusM, gapM: plants[k].gapM, layer: plants[k].layer, shade: plants[k].shade }); n[k]++; mark(k, q.x, q.y); }
  // a new plant never takes the number of a plant that is or was in this assignment: ids stay the identity of one plant
  const numOf = (id) => { const k = /:[pr](\d+)$/.exec(String(id)); return k ? Number(k[1]) : 0; };
  let N = lockedOut.length, seq = Math.max(idStart, 0, ...locked.map((q) => numOf(q.id))), stopped = null; const exhausted = [];
  for (;;) {
    const k = due(w, n, N, live); if (k < 0) { stopped = stopped || { reason: 'every plant of the mix has run out of positions', policy: rules.onExhausted, ...(exhausted.length ? { continuedPast: exhausted.map((e) => e.name), note: 'the plants that ran out first stopped; the others went on, so the shares moved (see counts)' } : {}) }; break; }
    const V = valid[k], S0 = slack[k], S2 = slack2[k], eps = JITTER * h, Rc = plants[k].clusterRadiusM, cap2 = 4 * h, sc = (c) => S0[c] + SETTLE * Math.min(S2[c], cap2); let best = -1, bv = Infinity, newCluster = false;
    if (isNum(Rc) && Rc > 0) { const cc = current[k]; if (cc) for (let c = 0; c < Cn; c++) { if (!V[c] || Math.hypot(cx[c] - cc[0], cy[c] - cc[1]) > Rc) continue; const s = sc(c) + noise[c] * eps; if (s < bv) { bv = s; best = c; } }
      if (best < 0) { newCluster = true; bv = -Infinity; for (let c = 0; c < Cn; c++) { if (!V[c]) continue; let dmin = BIG; for (const q of centres[k]) { const d = Math.hypot(cx[c] - q[0], cy[c] - q[1]); if (d < dmin) dmin = d; } const s = (centres[k].length ? dmin : -sc(c)) + noise[c] * eps; if (s > bv) { bv = s; best = c; } } } }
    else if (harm[k] && larger[k].some((j) => live[j])) { // a smaller plant goes where it takes the fewest remaining positions from the larger plants; among equals, the tightest
      const H = harm[k]; let bh = Infinity; for (let c = 0; c < Cn; c++) { if (!V[c]) continue; const hv = H[c]; if (hv > bh) continue; const s = sc(c) + noise[c] * eps; if (hv < bh || s < bv) { bh = hv; bv = s; best = c; } } }
    else for (let c = 0; c < Cn; c++) { if (!V[c]) continue; const s = sc(c) + noise[c] * eps; if (s < bv) { bv = s; best = c; } }
    if (best < 0) { live[k] = false; if (useHarm && smaller[k].length) for (let c = 0; c < Cn; c++) if (valid[k][c]) harmOf(k, c, -1); exhausted.push({ memberId: plants[k].memberId, name: plants[k].name, afterPlants: N, count: n[k] });
      if (rules.onExhausted === 'stop') { stopped = { reason: `${plants[k].name} is due next and has no position left`, memberId: plants[k].memberId, name: plants[k].name, policy: 'stop', why: blocked[k], note: 'the fill ends here: placing more of the other plants would change the mix' }; break; } continue; }
    const x = cx[best], y = cy[best], J = judge(plants[k], P[best], C); if (newCluster) { current[k] = [x, y]; centres[k].push([x, y]); }
    const q = plantOut(a, plants[k], x, y, P[best], J, ++seq, isNum(Rc) && Rc > 0 ? { cluster: centres[k].length } : {}); placed.push(q); own.add(q); n[k]++; N++; mark(k, x, y);
  }
  // what is left: where a centre could still go, and where the conditions keep every plant out
  let open = 0, envAll = 0, unkAny = 0; const openBy = plants.map(() => 0);
  for (let c = 0; c < Cn; c++) { let any = false, allNo = true, unk = false; for (let k = 0; k < m; k++) { if (valid[k][c]) { any = true; openBy[k]++; } if (fitOf[k][c] !== 3) allNo = false; if (fitOf[k][c] === 2) unk = true; } if (any) open++; if (allNo) envAll++; if (unk) unkAny++; }
  const all = [...lockedOut, ...placed], cell = h * h, T = areaMP(region);
  // LAYERS: the cover of each layer is counted on its own (a crown and the plants under it are not one 100 %), and how many
  // lower plants stand under a crown or a shrub of this assignment
  const lay = new Map(); let under = 0; for (const q of all) { const L = q.layer || 'unlayered', e = lay.get(L) || lay.set(L, { layer: L, plants: 0, discsM2: 0 }).get(L); e.plants++; e.discsM2 += Math.PI * q.radiusM * q.radiusM;
    if (q.layer && q.layer !== 'canopy') { let u = false; own.near(q.x, q.y, q.radiusM + own.maxR, (d, dist) => { if (!u && d.id !== q.id && standsUnder(q, d, dist)) u = true; }); if (u) { under++; q.under = true; } } }
  const layers = [...LAYERS, 'unlayered'].filter((L) => lay.has(L)).map((L) => { const e = lay.get(L); return { layer: L, plants: e.plants, discsM2: r4(e.discsM2), coverShare: T > 0 ? r4(e.discsM2 / T) : 0 }; });
  return { plants: all, counts: tally(plants, all), stopped, exhausted,
    area: { targetM2: r4(T), candidates: Cn, candidateStepM: r4(h), sampledM2: r4(Cn * cell), discsM2: r4(all.reduce((s, q) => s + Math.PI * q.radiusM * q.radiusM, 0)), layers, underCrown: under,
      unresolved: { openCentresM2: r4(open * cell), openCentresByMember: plants.map((p, k) => ({ memberId: p.memberId, m2: r4(openBy[k] * cell) })), noPlantFitsM2: r4(envAll * cell), fitUnknownM2: r4(unkAny * cell),
        note: 'areas of possible CENTRES, counted on the candidate lattice: where one more plant could still stand (left open so the mix stays as asked), where every plant of the mix is known not to fit, and where a fit is unknown' },
      blockedCandidates: plants.map((p, k) => ({ memberId: p.memberId, ...blocked[k] })) },
    locked: { kept: lockedOut.length, refused: lockedBad }, idSeq: seq, rulesUsed: { ...rules, candidateStepM: r4(h), widening: r4(widen), layers: LAYER_RULE.id }, warnings: [] };
}

// ============================================================================================================ POINT PATTERN
// The candidate points of a pattern, generated inside a target: a square or a triangular grid of the mix's spacing, turned by
// the assignment's angle about the assignment's origin (alignment belongs to this one application, not to the mix).
// -> [{ x, y, i, j }] in the order the plants are set: row after row of the grid's own frame, alternate rows reversed, so that
// neighbours in the order are neighbours on the ground.
export function gridPoints(region, { layout, spacingM, angleDeg = 0, origin = null }) {
  if (!isNum(spacingM) || spacingM <= 0) throw new PlaceError('NO_GRID', 'a point grid needs a spacing in metres'); if (!['square', 'triangular'].includes(layout)) throw new PlaceError('NO_GRID', 'a point grid is square or triangular');
  const b = bboxOfMP(region), o = origin || [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], t = (angleDeg * Math.PI) / 180, ex = [Math.cos(t), Math.sin(t)], ey = [-Math.sin(t), Math.cos(t)], reach = Math.hypot(b[2] - b[0], b[3] - b[1]) + Math.hypot(o[0] - (b[0] + b[2]) / 2, o[1] - (b[1] + b[3]) / 2), dy = layout === 'triangular' ? (spacingM * Math.sqrt(3)) / 2 : spacingM, nj = Math.ceil(reach / dy), ni = Math.ceil(reach / spacingM) + 1, rowsOut = [];
  for (let j = -nj; j <= nj; j++) { const row = []; for (let i = -ni; i <= ni; i++) { const u = (i + (layout === 'triangular' && (j & 1) ? 0.5 : 0)) * spacingM, v = j * dy, x = r4(o[0] + u * ex[0] + v * ey[0]), y = r4(o[1] + u * ex[1] + v * ey[1]); if (partAt(region, x, y) >= 0) row.push({ x, y, i, j }); } if (row.length) rowsOut.push(row); }
  return rowsOut.flatMap((row, k) => (k % 2 ? row.slice().reverse() : row));
}
// spec = { assignment, plants[], region, points: [{ x, y, source? }], order: null | { kind: 'explicit', memberKeys: [...] }, rules, env, obstacles, fixed, supplied: bool }
//
// One plant per point, in the order of the points. Which plant stands at point k is decided BEFORE anything is tested: the
// k-th of the explicit repeating unit, or the k-th of the sequence that gives each plant its share of all candidate points,
// spread evenly. A point where its plant cannot stand stays EMPTY and is reported with the reason: nothing is put there
// instead, because that would change the mix. Only when the assignment says so (rules.pointUnfit = 'substitute') does the
// plant furthest behind its share that CAN stand there take the point, and the result says how often that happened.
// The spacing of a single plant is not applied between the plants of the pattern: the points set the distances (overlaps
// are reported, not hidden). Against everything else a point is checked like any position.
export function solvePoints(spec) {
  const { assignment: a, plants, points, order = null, rules, supplied = false } = spec, m = plants.length, C = makeContext(spec), w = shareOrder(plants), n = new Array(m).fill(0), live = new Array(m).fill(true), placed = [], unfilled = [], rejected = [], substitute = rules.pointUnfit === 'substitute'; let N = 0, k = 0;
  const unit = order && order.kind === 'explicit' ? order.memberKeys.map((key) => plants.findIndex((p) => p.memberKey === key)) : null; if (unit && unit.some((i) => i < 0)) throw new PlaceError('BAD_ORDER', 'the order names a member that has no share in this mix');
  // the candidates are the points inside the target; the sequence is laid over them before any plant is tested
  const inside = points.map((p0) => partAt(C.region, r4(p0.x), r4(p0.y)) >= 0), nCand = inside.filter(Boolean).length, plannedSeq = unit ? null : propSeq(w, nCand);
  for (const p0 of points) {
    const pt = { ...p0, x: r4(p0.x), y: r4(p0.y) }, pr = probe(pt.x, pt.y, C);
    if (!pr.inside) { rejected.push({ x: r4(pt.x), y: r4(pt.y), reason: 'outside', note: REASONS.outside }); continue; }   // a supplied point that is not in the target is not a candidate at all
    const tryOne = (i) => { const J = judge(plants[i], pr, C); if (!J.ok) return { i, reason: J.reason, detail: J.detail || null }; const nb = clearOf(C.fixed, plants[i], pt.x, pt.y, C); return nb.hit ? { i, reason: 'neighbour', detail: nb.hit } : { i, ok: true, J }; };
    let got = null; const tried = [];
    const planned = unit ? unit[k % unit.length] : plannedSeq[k]; { const t = tryOne(planned); if (t.ok) got = t; else tried.push(t); }
    if (!got && substitute && !unit) { const rest = live.slice(); rest[planned] = false; for (;;) { const i = due(w, n, N, rest); if (i < 0) break; const t = tryOne(i); if (t.ok) { got = t; break; } tried.push(t); rest[i] = false; } }
    k++;
    if (!got) { unfilled.push({ x: r4(pt.x), y: r4(pt.y), index: k - 1, tried: tried.map((t) => ({ memberId: plants[t.i].memberId, reason: t.reason, detail: t.detail })), planned: plants[planned].memberId, reason: tried.length ? tried[0].reason : 'outside' }); continue; }
    placed.push(plantOut(a, plants[got.i], pt.x, pt.y, pr, got.J, placed.length + 1, { pointIndex: k - 1, ...(isNum(pt.i) ? { gridIJ: [pt.i, pt.j] } : {}), ...(tried.length ? { insteadOf: tried.map((t) => plants[t.i].memberId) } : {}) })); n[got.i]++; N++;
  }
  // the plants of the pattern against each other: reported, since the points and not the plants set the distances
  const idx = new DiscIndex(1); let overlaps = 0, worst = 0; for (const q of placed) { idx.near(q.x, q.y, q.radiusM + C.maxR, (d, dist) => { const o = q.radiusM + d.radiusM - dist; if (o > STORE_TOL) { overlaps++; if (o > worst) worst = o; } }); idx.add(q); }
  const warnings = []; if (overlaps) warnings.push(`${overlaps} pair(s) of plants of the pattern overlap (by up to ${r4(worst)} m): the points are closer than the plants are wide`);
  const reasons = {}; for (const u of unfilled) reasons[u.reason] = (reasons[u.reason] || 0) + 1;
  return { plants: placed, counts: tally(plants, placed), stopped: null, exhausted: [],
    points: { source: supplied ? 'supplied' : 'generated', order: unit ? 'explicit repeating unit' : 'each plant as often as its share over all candidate points, spread evenly', onUnfit: substitute && !unit ? 'substitute' : 'leave_empty', given: points.length, candidates: points.length - rejected.length, filled: placed.length, unfilled, unfilledByReason: reasons, rejected, substituted: placed.filter((q) => q.insteadOf).length, overlappingPairs: overlaps },
    notApplied: ['the spacing of a single plant (self spacing): the points set the distances', 'packing ratio: a pattern has no packing', ...(plants.some((p) => isNum(p.clusterRadiusM)) ? ['cluster radius: a point pattern has no groups'] : [])], rulesUsed: { ...rules }, warnings };
}

// ========================================================================================================================= ROW
// Is a line placeable: at least two points, a length, and every piece of it inside ONE connected part of the bed, never
// across a path, a hole or the gap between two parts. -> { ok, part, lengthM, errors[] }
export function checkLine(bedMP, coords) {
  const errors = []; if (!Array.isArray(coords) || coords.length < 2 || coords.some((q) => !Array.isArray(q) || !isNum(q[0]) || !isNum(q[1]))) return { ok: false, part: -1, lengthM: 0, errors: ['a line is at least two points [x, y] in metres'] };
  const L = lineLength(coords); if (!(L > 0.05)) errors.push('the line has no length');
  const parts = coords.map((q) => partAt(bedMP, q[0], q[1])), first = parts[0];
  if (parts.some((p) => p < 0)) errors.push('a point of the line is outside the bed (or in a hole of it)'); else if (parts.some((p) => p !== first)) errors.push('the line runs from one part of the bed to another: a line stays inside one connected part');
  else for (let i = 0; i < coords.length - 1; i++) if (!segInPoly(bedMP[first], coords[i], coords[i + 1])) { errors.push(`piece ${i + 1} of the line leaves the part it starts in (it crosses the outline or a hole)`); break; }
  return { ok: !errors.length, part: errors.length ? -1 : first, lengthM: r4(L), errors };
}
// spec = { assignment, plants[], region (the ONE part the line is in, as MP), line: [[x, y], ...], order: null | { kind: 'explicit', memberKeys }, rules: { ..., fit: 'from_start' | 'justify', startOffsetM }, env, obstacles, fixed }
//
// Plants are set along the line by ARC LENGTH. The first centre is at the start of the line (plus an offset, if given); each
// next one follows at the contract's centre distance for that pair (rA + rB + the larger edge gap). The order is the mix's:
// an explicit repeating unit, or each plant as often as its share, spread evenly (a mix of several plants that states no
// order at all never gets here: the reader refuses it). For the proportional order the largest number of positions that fits
// the length is found first, and the sequence is laid out for that number.
// "from_start" keeps the spacing as written and reports the length left over at the end; "justify" spreads the same plants
// so that the last one stands at the end of the line (distances grow, never shrink).
// A position where its plant cannot stand is left EMPTY and reported: a row keeps its order, nothing is put there instead.
export function solveRow(spec) {
  const { assignment: a, plants, line, order = null, rules } = spec, m = plants.length, C = makeContext(spec), L = lineLength(line), s0 = rules.startOffsetM || 0, pair = (i, j) => requiredDistance(plants[i], plants[j]), usable = L - s0;
  if (!(usable >= 0)) throw new PlaceError('BAD_LINE', 'the start offset is longer than the line');
  const lay = (seq) => { const s = [0]; for (let k = 1; k < seq.length; k++) s.push(s[k - 1] + pair(seq[k - 1], seq[k])); return s; };
  let seq;
  if (order && order.kind === 'explicit') { const unit = order.memberKeys.map((key) => plants.findIndex((p) => p.memberKey === key)); if (!unit.length || unit.some((i) => i < 0)) throw new PlaceError('BAD_ORDER', 'the order names a member that has no share in this mix');
    seq = [unit[0]]; let s = 0; for (let k = 1; k < 100000; k++) { const nx = unit[k % unit.length], d = pair(seq[k - 1], nx); if (s + d > usable + 1e-9) break; s += d; seq.push(nx); } }
  else if (m === 1) { const d = pair(0, 0); seq = new Array(d > 0 ? Math.floor((usable + 1e-9) / d) + 1 : 1).fill(0); }
  else { const w = shareOrder(plants), minPitch = Math.min(...plants.flatMap((_, i) => plants.map((__, j) => pair(i, j)))); let Nmax = Math.max(1, Math.floor(usable / Math.max(minPitch, 1e-6)) + 1); seq = null;
    for (let N = Nmax; N >= 1 && !seq; N--) { const cand = propSeq(w, N), pos = lay(cand); if (pos[pos.length - 1] <= usable + 1e-9) seq = cand; } seq = seq || [due(w, new Array(m).fill(0), 0, new Array(m).fill(true))]; }
  let pos = lay(seq); const used0 = pos[pos.length - 1], stretch = rules.fit === 'justify' && seq.length > 1 && used0 > 0 ? usable / used0 : 1; if (stretch !== 1) pos = pos.map((s) => s * stretch);
  const own = new DiscIndex(1), placed = [], gaps = [];
  // WHERE THE LINE TURNS, two plants one pitch apart along the line stand a little closer in the air (the chord is shorter than
  // the arc). The plant is then moved on along the line until its centre distance to the plants of this row already set holds
  // (never back, and by less than half its own pitch: a sharper turn leaves the position empty, as before). Every later
  // position moves on by the same length, so the distances along the line stay those of the contract. A straight line never
  // turns, so nothing moves on it: positions are stored to 0.1 mm, which alone can shorten a distance by up to 0.15 mm
  // (TURN_TOL), and only a shortfall beyond that is a turn.
  const TURN_TOL = 1.5e-4; let slid = 0; const slides = [], short = (i, s) => { const [x, y] = pointAtArc(line, s).map(r4), o = clearOf(own, plants[i], x, y, C); return o.hit ? o.hit.neededM - o.hit.distanceM : 0; };
  const slideFor = (i, k, s) => { if (!(short(i, s) > TURN_TOL)) return 0; const max = Math.min(0.5 * (k ? pos[k] - pos[k - 1] : 0), L - s); if (!(max > 0) || short(i, s + max) > 0) return 0; let lo = 0, hi = max; for (let n = 0; n < 24 && hi - lo > 2e-5; n++) { const mid = (lo + hi) / 2; if (short(i, s + mid) > 0) lo = mid; else hi = mid; } return hi; };
  seq.forEach((i, k) => { const add = slideFor(i, k, s0 + pos[k] + slid); if (add) { slid += add; slides.push({ index: k, addedM: r4(add) }); }
    const s = s0 + pos[k] + slid, [x, y] = pointAtArc(line, s).map(r4), pr = probe(x, y, C), J = s > L + 1e-9 ? { ok: false, reason: 'outside' } : pr.inside ? judge(plants[i], pr, C, rules.edgeRule) : { ok: false, reason: 'outside' }; let why = J.ok ? null : { reason: J.reason, detail: J.detail || null };
    if (!why) { const nb = clearOf(C.fixed, plants[i], x, y, C); if (nb.hit) why = { reason: 'neighbour', detail: nb.hit }; }
    if (!why) { const o = clearOf(own, plants[i], x, y, C); if (o.hit && o.hit.neededM - o.hit.distanceM > TURN_TOL) why = { reason: 'own', detail: { ...o.hit, note: 'the line turns so sharply here that two of its plants would stand closer in the air than along the line' } }; }
    if (why) { gaps.push({ index: k, arcM: r4(s), x: r4(x), y: r4(y), memberId: plants[i].memberId, name: plants[i].name, ...why, note: REASONS[why.reason] }); return; }
    const q = plantOut(a, plants[i], x, y, pr, J, placed.length + 1, { arcM: r4(s), rowIndex: k }); placed.push(q); own.add(q); });
  const used = Math.min(pos[pos.length - 1] + slid, L - s0), gapsBy = {}; for (const g of gaps) gapsBy[g.reason] = (gapsBy[g.reason] || 0) + 1;
  return { plants: placed, counts: tally(plants, placed), stopped: null, exhausted: [],
    row: { lengthM: r4(L), startOffsetM: r4(s0), positions: seq.length, placed: placed.length, usedM: r4(s0 + used), remainderM: r4(Math.max(0, L - s0 - used)), fit: rules.fit, stretch: r4(stretch), sequence: seq.map((i) => plants[i].memberId), pitchesM: seq.slice(1).map((i, k) => r4(pair(seq[k], i) * stretch)), gaps, gapsByReason: gapsBy, ...(slides.length ? { movedOn: slides, movedOnM: r4(slid) } : {}),
      note: 'positions by arc length from the start of the line; centre distances are those of the Mix Contract' + (stretch !== 1 ? `, stretched by ${r4(stretch)} so that the last plant stands at the end` : '; the remainder is the length left after the last plant') + (slides.length ? `; where the line turns, ${slides.length} plant(s) were moved on along it (${r4(slid)} m in all) so that the distance between two centres holds in the air as well` : '') },
    notApplied: ['packing ratio: a row has no packing', ...(plants.some((p) => isNum(p.clusterRadiusM)) ? ['cluster radius: a row has no groups'] : [])], rulesUsed: { ...rules }, warnings: [] };
}
// each member as often as its share over n positions, spread evenly (the same rule as proportionalSequence of the mix engine, on indices)
function propSeq(w, n) { const want = w.map((v) => v * n), cnt = want.map(Math.floor); let left = n - cnt.reduce((x, y) => x + y, 0); want.map((v, i) => [v - cnt[i], i]).sort((x, y) => y[0] - x[0] || x[1] - y[1]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
  const used = cnt.map(() => 0), out = []; for (let k = 0; k < n; k++) { let best = -1, bv = Infinity; for (let i = 0; i < w.length; i++) { if (used[i] >= cnt[i]) continue; const d = (used[i] + 0.5) / cnt[i]; if (d < bv - 1e-12) { bv = d; best = i; } } out.push(best); used[best]++; } return out; }
