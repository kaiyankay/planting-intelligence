// Phase 04 · PLACEMENT ENGINE · from saved mixes and real geometry to plants with coordinates.
//
//     Spatial Design output (Phase 02)  +  Mix Palette (Phase 03, contract 0.4.0)  +  assignments  ->  placement results
// R3.1: the placement KIND (area fill, pattern, row) is the assignment's own (spec.kind), not the mix's: see assignment.js.
//
// The engine reads; it changes neither of its two inputs. A mix is read through the placement reader of the Mix Contract
// (src/mix/placement.js, readPlacementInput), which is handed the geometry of the assignment and says whether the mix can be
// placed and with which numbers. What the reader blocks is not placed here either:
//
//   missing radius, spacing or weight          the result is "blocked", with the reader's own list. No plant.
//   provisional numbers (proposed, unconfirmed) blocked too, unless the assignment is an explicit TRIAL (options.trial):
//                                              then the result is marked as a trial and lists what was provisional
//   a stale mix, a stale design                blocked: solve again after re-checking
//
// What the Mix Contract leaves for "the placement step to choose and to record" is chosen here, in the open (rulesFor):
//   packing ratio unset  -> 1   the spacing as the mix writes it; nothing is made denser or looser
//   buffer unset         -> 0 m no extra distance from the outline beyond the edge rule
//   seed                 the assignment's own (a mix's seed, where it has one, is used when the assignment gives none)
//   edge rule            radius_inside for a fill and a pattern (the whole plant stays in the target); centre_inside for a
//                        row (the line is the geometry; a crown may reach over the edge, and by how much is reported)
//   unknown fit          place_and_flag: placed, marked "unknown", counted apart. Never reported as verified.
//   the plant due has no position left   stop: the mix is not changed to fill more
// Each can be set per assignment (options). None of them is a density or clustering control added to the mix.
//
// Order of solving: rows, then patterns, then area fills; within one kind, the order in which they were applied. What is
// solved earlier stands, and what comes later keeps its distance from it. So no plant is counted twice and no ground is
// filled twice: fills hold disjoint regions (assignment.js), and a row's plants are neighbours of the fill around them.
import { readPlacementInput, canPlaceAs } from '../mix/placement.js';
import { PlaceError, isNum, r4, hashText, DiscIndex, areaMP, partAt, layerOf, shadeOf, LAYER_RULE } from './geometry.js';
import { fragmentIndex, fitChecker, obstaclesFromSite } from './environment.js';
import { solveArea, solvePoints, solveRow, gridPoints, EDGE_RULES, UNKNOWN_POLICIES, EXHAUSTED_POLICIES } from './solvers.js';
import { Composition, staleness, operationsFor } from './assignment.js';
import { verifyPlacement } from './verify.js';
import { toMP } from '../design/geomops.js';

export * from './geometry.js';
export * from './environment.js';
export * from './solvers.js';
export * from './assignment.js';
export * from './verify.js';
export * from './project.js';
export * from './estimate.js';

export const PLACEMENT_ENGINE = { name: 'placement-engine', version: '1.1.0', phase: '04', resultSchema: 'planting-intelligence/placement-result', resultVersion: '1.0.0',
  note: 'Area fill, point pattern and row on real geometry, with the boundary policy of solvers.js (physical outline apart from internal lines). Used by the Composition workspace through src/place/project.js. No model is called and nothing is sent anywhere.' };

// the reader's plants as the solvers take them; only members with a share of the count
export function plantsOf(input, { all = false } = {}) {
  /* all: also a member with no share (a plant the designer set at one position by hand; no fill or pattern places it) */
  return input.plants.filter((p) => (isNum(p.targetCountShare) && p.targetCountShare > 0) || (all && isNum(p.radiusM) && p.radiusM > 0)).map((p) => ({ memberKey: `${input.mixId}:${p.memberId}`, memberId: p.memberId, plantId: p.plantId, name: p.name, share: p.targetCountShare, radiusM: p.radiusM, heightM: p.heightM ?? null, gapM: p.selfEdgeGapM ?? null, clusterRadiusM: p.clusterRadiusM ?? null, niche: p.niche || [], proportion: p.proportion || null, basis: p.basis || {}, growthForm: p.growthForm || null, layer: layerOf(p), shade: shadeOf(p.niche) }));
}
// the rules of one solve: the mix's where it has them, the placement step's choice where the contract leaves them open
export function rulesFor(a, input) {
  const o = a.options || {}, pick = (k, mixV, def, why) => (o[k] !== undefined && o[k] !== null ? { value: o[k], source: 'assignment' } : mixV !== null && mixV !== undefined ? { value: mixV, source: 'mix' } : { value: def, source: 'placement step', why });
  const R = { packingRatio: pick('packingRatio', input.packingRatio, 1, 'unset in the mix: the spacing as written'), bufferM: pick('bufferM', input.bufferM, 0, 'unset in the mix: no extra distance from the outline'),
    edgeRule: pick('edgeRule', null, a.pattern === 'row' ? 'centre_inside' : 'radius_inside', a.pattern === 'row' ? 'a row is set on its line; how far a plant reaches over the edge is reported' : 'the whole plant stays inside the target'),
    unknownPolicy: pick('unknownPolicy', null, 'place_and_flag', 'unknown is placed and marked; it is never counted as verified'), onExhausted: pick('onExhausted', null, 'stop', 'the mix is not changed to fill more'),
    ...(a.pattern === 'area_fill' ? { candidateStepM: pick('candidateStepM', null, null, 'a sixth of the smallest centre distance, between 0.05 and 0.25 m') } : {}), ...(a.pattern === 'points' ? { pointUnfit: pick('pointUnfit', null, 'leave_empty', 'a point where its plant cannot stand stays empty: the mix is not changed to fill more') } : {}), ...(a.pattern === 'row' ? { fit: pick('fit', null, 'from_start', 'the spacing as written; the length left over is reported'), startOffsetM: pick('startOffsetM', null, 0, 'the first plant stands at the start of the line') } : {}) };
  if (!(R.packingRatio.value > 0)) throw new PlaceError('BAD_OPTION', 'packingRatio is a number > 0'); if (!(R.bufferM.value >= 0)) throw new PlaceError('BAD_OPTION', 'bufferM is a number >= 0');
  if (!EDGE_RULES.includes(R.edgeRule.value)) throw new PlaceError('BAD_OPTION', `edgeRule is one of ${EDGE_RULES.join(', ')}`); if (!UNKNOWN_POLICIES.includes(R.unknownPolicy.value)) throw new PlaceError('BAD_OPTION', `unknownPolicy is one of ${UNKNOWN_POLICIES.join(', ')}`); if (!EXHAUSTED_POLICIES.includes(R.onExhausted.value)) throw new PlaceError('BAD_OPTION', `onExhausted is one of ${EXHAUSTED_POLICIES.join(', ')}`);
  if (R.pointUnfit && !['leave_empty', 'substitute'].includes(R.pointUnfit.value)) throw new PlaceError('BAD_OPTION', 'pointUnfit is leave_empty or substitute');
  if (R.fit && !['from_start', 'justify'].includes(R.fit.value)) throw new PlaceError('BAD_OPTION', 'fit is from_start or justify');
  return { values: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, v.value])), record: R };
}

export function createPlacementEngine({ out, palette, siteDoc = null, obstacles = null, clock = null } = {}) {
  if (!out || out.schema !== 'planting-intelligence/spatial-design-output') throw new PlaceError('BAD_SPATIAL', 'the placement engine needs a Spatial Design output'); if (!palette || palette.schema !== 'planting-intelligence/mix-palette') throw new PlaceError('BAD_PALETTE', 'the placement engine needs a Mix Palette file');
  const E = { out, palette, plan: new Composition({ out, palette }), results: new Map(), info: PLACEMENT_ENGINE, now: clock || (() => new Date().toISOString()) };
  let frags = fragmentIndex(out), obst = obstacles || (siteDoc ? obstaclesFromSite(siteDoc, out) : { discs: [], polygons: [], unknownTrunk: [], note: 'no site model given: no trunk and no kept element is known to this run' });
  E.obstacles = () => obst; E.operations = () => operationsFor(E.palette, { spatialOutput: E.out });
  // a newer design or palette: assignments are kept as they are and reported stale where what they were made against moved
  E.refresh = ({ out: o2 = E.out, palette: p2 = E.palette, siteDoc: s2 = null } = {}) => { E.out = o2; E.palette = p2; frags = fragmentIndex(o2); if (s2) obst = obstaclesFromSite(s2, o2); return E.plan.refresh({ out: o2, palette: p2 }); };
  // R3.1: the mix is read FOR THE KIND OF THE ASSIGNMENT (a.pattern), with what the application itself states: an order of the
  // plants (options.memberOrder), a grid set here (points.grid.spacingM / layout), or supplied points.
  E.applicationOf = (a) => ({ memberOrder: (a.options && a.options.memberOrder) || null, pointPattern: a.points && a.points.grid && isNum(a.points.grid.spacingM) ? { layout: a.points.grid.layout || null, spacingM: a.points.grid.spacingM } : null, pointsSupplied: !!(a.points && a.points.source === 'supplied') });
  E.read = (a) => readPlacementInput(E.palette, a.mixId, { spatialOutput: E.out, kind: a.pattern, geometry: { kind: a.pattern === 'row' ? 'line' : a.pattern === 'points' ? 'points' : 'area', ref: a.id }, application: E.applicationOf(a) });
  // can this saved mix be placed as this kind? Nothing is placed and nothing changes. -> { kind, ready, state, trialOnly, blockers, provisional, derived, needs, preferred }
  E.can = (mixId, kind, application = null) => { E.plan.mix(mixId); try { return canPlaceAs(E.palette, mixId, kind, { spatialOutput: E.out, application }); } catch (e) { throw new PlaceError(e.code || 'BAD_KIND', e.message); } };

  // solve one assignment against the plants that already stand (fixed) -> a placement result
  // the physical ground an assignment stands on: every part (with its holes) of the bed or beds it lies in
  E.physicalOf = (a) => a.bedIds.flatMap((id) => { const b = E.out.beds.find((x) => x.bedId === id); return b ? toMP(b.geometry) : []; });
  E.fragAt = (x, y) => frags.at(x, y);
  E.solveOne = (a, { fixed = [], locked = [], within = null, idStart = 0 } = {}) => {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now()), st = staleness(a, E), rd = E.read(a), head = { schema: PLACEMENT_ENGINE.resultSchema, schemaVersion: PLACEMENT_ENGINE.resultVersion, engine: `${PLACEMENT_ENGINE.name}@${PLACEMENT_ENGINE.version}`, assignmentId: a.id, assignmentRevision: a.revision, assignmentKey: a.key, mix: { id: a.mixId, revision: a.mixRevision, name: a.mixName }, pattern: a.pattern, kindSource: a.kindSource || 'mix-legacy', seed: a.seed, fingerprint: a.fingerprint, solvedAt: E.now() };
    const blocked = (code, reasons, extra = {}) => ({ ...head, ok: false, blocked: { code, reasons }, plants: [], counts: { total: 0, byMember: [] }, ...extra, note: 'nothing was placed' });
    if (st.stale) return blocked('STALE', st.reasons);
    if (!rd.ready) return blocked('NOT_READY', rd.blockers, { reader: { state: rd.state, rules: rd.rules, geometry: rd.geometry } });
    const trial = rd.state === 'provisional'; if (trial && !(a.options && a.options.trial === true)) return blocked('PROVISIONAL', ['the mix has numbers that were proposed and not confirmed: ' + rd.provisional.join(', '), 'confirm them in the mix, or apply it as an explicit trial (options.trial)'], { reader: { state: rd.state, provisional: rd.provisional } });
    const input = rd.input, plants = plantsOf(input), rules = rulesFor(a, input), seed = Number.isInteger(a.seed) ? a.seed : input.seed, fixedIdx = new DiscIndex(1); for (const q of fixed) fixedIdx.add(q);
    const env = { fragAt: (x, y) => frags.at(x, y), fit: fitChecker() }, order = input.arrangement.memberOrder && input.arrangement.memberOrder.kind === 'explicit' ? { kind: 'explicit', memberKeys: input.arrangement.memberOrder.memberIds.map((id) => `${input.mixId}:${id}`) } : null;
    let S, geometry;
    if (a.pattern === 'area_fill') { S = solveArea({ assignment: a, plants, region: a.region, physical: E.physicalOf(a), within, seed, rules: rules.values, env, obstacles: obst, fixed: fixedIdx, locked, idStart }); geometry = { kind: 'area', target: a.target, areaM2: r4(areaMP(a.region)), parts: a.region.length, bedIds: a.bedIds }; }
    else if (a.pattern === 'points') { let pts, grid = null, supplied = a.points.source === 'supplied';
      if (supplied) pts = a.points.coordinates.map((q) => ({ x: q[0], y: q[1] })); else { const g = input.arrangement.pointPattern; if (!g) return blocked('NO_POINTS', ['no grid: the mix sets none, the assignment sets none and supplies no points: there is nothing to place on'], { reader: { state: rd.state } }); grid = { layout: g.layout, spacingM: g.spacingM, angleDeg: a.points.grid.angleDeg, origin: a.points.grid.origin, originRule: a.points.grid.originRule, basis: g.basis, ...(g.source ? { source: g.source } : {}) }; pts = gridPoints(a.region, grid); }
      S = solvePoints({ assignment: a, plants, region: a.region, physical: E.physicalOf(a), points: pts, order, rules: rules.values, env, obstacles: obst, fixed: fixedIdx, supplied }); geometry = { kind: 'points', target: a.target, areaM2: r4(areaMP(a.region)), bedIds: a.bedIds, grid, points: pts.length }; }
    else { const bedMP = toMP(E.out.beds.find((b) => b.bedId === a.line.bedId).geometry); S = solveRow({ assignment: a, plants, region: [bedMP[a.line.part]], line: a.line.coordinates, order, rules: rules.values, env, obstacles: obst, fixed: fixedIdx }); geometry = { kind: 'line', bedId: a.line.bedId, part: a.line.part, lengthM: a.line.lengthM, coordinates: a.line.coordinates }; }
    const unknown = S.plants.filter((q) => q.fit === 'unknown').length, over = S.plants.filter((q) => q.overhangM > 1e-6), overPath = S.plants.filter((q) => q.overPathM > 1e-6), overIn = S.plants.filter((q) => q.overInternalM > 1e-6);
    const res = { ...head, ok: true, trial, ...(trial ? { provisional: rd.provisional, trialNote: 'a TRIAL: some numbers of this mix were proposed and not confirmed. The positions show what those numbers would give; they are not a confirmed placement.' } : {}),
      geometry, inputs: { reader: { state: rd.state, contractVersion: rd.contractVersion, spacingRule: input.spacingRule, weightBasis: input.weightBasis, arrangement: input.arrangement }, rules: rules.record, rulesUsed: S.rulesUsed, plants: plants.map((p) => ({ memberId: p.memberId, plantId: p.plantId, name: p.name, targetCountShare: r4(p.share), radiusM: p.radiusM, heightM: p.heightM, selfEdgeGapM: p.gapM, clusterRadiusM: p.clusterRadiusM, basis: p.basis })), neighbours: fixed.length, obstacles: { trunks: obst.discs.length, keptElements: obst.polygons.length, trunkRadiusUnknown: obst.unknownTrunk.length }, glyphSizesUsed: false },
      plants: S.plants, counts: S.counts, fit: { supported: S.plants.length - unknown, unknown, notSupportedPlaced: 0, note: unknown ? `${unknown} plant(s) stand where their fit is unknown (a site value or a plant record is missing). Unknown is not verified.` : 'every plant stands where its comparable conditions are known to fit. That is a comparison of records, not a prediction.' },
      edge: { rule: rules.values.edgeRule, policy: 'the edge rule is measured against the physical outline of the bed; the centre of a plant stays inside its assignment, its crown may reach over an internal line', overhanging: over.length, maxOverhangM: r4(Math.max(0, ...over.map((q) => q.overhangM))), overPath: overPath.length, maxOverPathM: r4(Math.max(0, ...overPath.map((q) => q.overPathM))), overInternal: overIn.length, maxOverInternalM: r4(Math.max(0, ...overIn.map((q) => q.overInternalM))) }, stopped: S.stopped, exhausted: S.exhausted, ...(S.area ? { area: S.area, locked: S.locked, idSeq: S.idSeq } : {}), ...(S.points ? { points: S.points } : {}), ...(S.row ? { row: S.row } : {}), notApplied: S.notApplied || [], warnings: S.warnings || [] };
    res.hash = hashText(JSON.stringify(res.plants.map((q) => [q.memberId, q.x, q.y]))); res.ms = Math.round(((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
    return res;
  };
  // every assignment, in the solving order; each sees the plants of those before it. -> { results, plants, summary }
  E.solveAll = ({ only = null } = {}) => {
    const fixed = [], results = {}; E.results.clear();
    for (const a of E.plan.ordered()) { if (only && !only.includes(a.id)) { const prev = E.lastResults && E.lastResults[a.id]; if (prev && prev.ok) { results[a.id] = prev; fixed.push(...prev.plants); } continue; }
      const res = E.solveOne(a, { fixed }); results[a.id] = res; E.results.set(a.id, res); if (res.ok) fixed.push(...res.plants); }
    E.lastResults = results; const plants = Object.values(results).flatMap((r) => r.plants), ledger = E.plan.ledger();
    return { results, plants, summary: { assignments: E.plan.list.length, solved: Object.values(results).filter((r) => r.ok).length, blocked: Object.values(results).filter((r) => !r.ok).map((r) => ({ id: r.assignmentId, ...r.blocked })), plants: plants.length, byAssignment: Object.values(results).map((r) => ({ id: r.assignmentId, mix: r.mix.name, pattern: r.pattern, ok: r.ok, plants: r.plants.length, trial: !!r.trial })), ground: ledger, operations: E.operations().operations } };
  };
  // Solve one area fill again in a part of its ground only: plants outside `within` stay exactly where they are.
  E.regenerateWithin = (id, withinMP, { seed = null } = {}) => {
    const a = E.plan.get(id), prev = E.lastResults && E.lastResults[id]; if (!a || a.pattern !== 'area_fill') throw new PlaceError('BAD_OPTION', 'local regeneration is implemented for an area fill'); if (!prev || !prev.ok) throw new PlaceError('NO_RESULT', 'there is no result to keep plants from: solve first');
    const keep = prev.plants.filter((q) => partAt(withinMP, q.x, q.y) < 0), others = Object.entries(E.lastResults).filter(([k, r]) => k !== id && r.ok).flatMap(([, r]) => r.plants), a2 = seed === null ? a : { ...a, seed };
    const res = E.solveOne(a2, { fixed: others, locked: keep, within: withinMP }); if (res.ok) { let n = 0; const used = new Set(keep.map((q) => q.id)); for (const q of res.plants) if (!q.locked) { do n++; while (used.has(`${a.id}:r${String(n).padStart(4, '0')}`)); q.id = `${a.id}:r${String(n).padStart(4, '0')}`; used.add(q.id); } res.regenerated = { withinM2: r4(areaMP(withinMP)), kept: keep.length, removed: prev.plants.length - keep.length, added: res.plants.filter((q) => !q.locked).length }; E.lastResults[id] = res; }
    return res;
  };
  E.verify = (solved = null) => verifyPlacement(solved || { results: E.lastResults || {} }, { out: E.out, palette: E.palette, plan: E.plan, obstacles: obst });
  return E;
}
