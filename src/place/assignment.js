// Phase 04 · Placement Engine · ASSIGNMENTS: one application of one mix to real geometry of the site.
//
// The Mix Palette (Phase 03) holds reusable mixes and no geometry. The Spatial Design output (Phase 02) holds beds, zones and
// fragments and no plants. An assignment joins the two, and it is the only place where they are joined:
//
//   { id, revision, mixId, mixRevision, pattern, kindSource, which mix, at which revision, set out how (R3.1: the KIND is the
//                                                           assignment's own: spec.kind; `pattern` keeps its name. kindSource
//                                                           says who chose it: 'assignment' | 'mix-legacy')
//     target | line | points,                               the geometry of THIS application, in metres
//     region,                                               the area it holds after overlaps were resolved (area fill, pattern)
//     seed, options,                                        what the placement step chose, written down
//     fingerprint: { spatial, knowledge, mix } }            what it was made against: when one of these moves, it is stale
//
//   area_fill   target = a whole bed (all its parts) · a zone · a class group · a clipped region inside one bed
//   points      the same kinds of target, plus the grid alignment of this application (angle, origin) or supplied points
//   row         a line wholly inside one connected part of one bed
//
// The mix is never changed by an assignment: no geometry reference is written into it, one mix may be applied to many beds,
// and a bed may hold several assignments. No bed is created here: a target that is not in the Spatial Design output is refused,
// and to change an outline one goes back to Spatial Design.
//
// OVERLAP. Two assignments that fill ground (area fill, pattern) may not hold the same ground. Adding one over another is
// refused unless the caller says what should happen: "replace" (the new one takes the shared ground, the old one keeps the
// rest, or goes if nothing is left) or "keep_existing" (the new one takes only what is free). Either way it is one step that
// undo takes back. A row lies ON the ground of a fill: it is solved first and the fill keeps its distance from the row's plants.
import { PlaceError, isNum, r4, partAt, areaMP, hashText } from './geometry.js';
import { intersection, difference, toMP, clean } from '../design/geomops.js';
import { checkLine } from './solvers.js';
import { normKind, preferredKind, MEMBER_ORDER_KINDS, POINT_LAYOUTS } from '../mix/shape.js';
import { canPlaceAs } from '../mix/placement.js';

export const PLACEMENT_PATTERNS = ['area_fill', 'points', 'row'];
export const TARGET_KINDS = ['bed', 'zone', 'classGroup', 'region'];
export const OVERLAP_POLICIES = ['reject', 'replace', 'keep_existing'];
export const SOLVE_ORDER = { row: 0, points: 1, area_fill: 2 };
const clone = (v) => JSON.parse(JSON.stringify(v));
const MIN_OVERLAP_M2 = 1e-4;

// ONE PLANT SET BY HAND (Individual planting). No fourth kind of placement: it is a pattern whose one point the designer
// supplies, on a small disc of ground around that point, marked options.single. What makes it its own thing:
//   - it HOLDS only the ground its stem stands on (SINGLE_HOLD_M): a fill of the same bed keeps that disc free and sets its own
//     plants out around it by the layer rule (geometry.js · LAYER_RULE), so a ground layer runs under a crown, clear of the trunk;
//   - a fill applied later never asks "replace or keep": the plant stays, the fill takes the rest of the bed;
//   - its position is the designer's, so it can be moved, replaced and deleted by hand (project.js).
// Nothing here is special to a tree: a shrub or one accent plant is set the same way.
export const SINGLE_HOLD_M = 0.3;
export const isSingle = (a) => !!(a && a.pattern === 'points' && a.points && a.points.source === 'supplied' && a.options && a.options.single === true);
export function singleTarget(bedId, x, y, holdM = SINGLE_HOLD_M) { const ring = []; for (let i = 0; i < 16; i++) { const t = (i / 16) * 2 * Math.PI; ring.push([r4(x + holdM * Math.cos(t)), r4(y + holdM * Math.sin(t))]); } ring.push(ring[0].slice()); return { kind: 'region', bedId, geometry: { type: 'Polygon', coordinates: [ring] } }; }
// the application of one plant, as add() takes it: { mixId, memberId, bedId, x, y, seed, createdBy? }
export function singleSpec({ mixId, memberId = null, bedId, x, y, seed, createdBy = 'designer', options = null }) {
  return { mixId, kind: 'points', target: singleTarget(bedId, x, y), points: [[r4(x), r4(y)]], seed, createdBy, options: { ...(options || {}), single: true, edgeRule: 'centre_inside', ...(memberId ? { memberOrder: { kind: 'explicit', memberIds: [memberId] } } : {}) } };
}

// What Composition has to offer for a palette. R3.1 (contract 0.4.0): the placement kind is chosen where a mix is placed, so
// every saved mix is offered as an area fill, a pattern and a row, each with its own readiness read from what the mix holds.
//   operations        the three kinds, as soon as one mix is saved (none for an empty palette)
//   mixesByOperation  per kind, the saved mixes that can be placed as that kind now (ready; `trialOnly` where only as a trial)
//   byMix             { mixId: { preferred, kinds: { area_fill | points | row: { ready, state, trialOnly, blockers, needs } } } }
//   preferredByMix    the arrangement an older mix names: a suggestion for the screen, never applied without being chosen
//   unsupported       mixes whose own arrangement has no reader ("custom"): they are still placed by choosing a kind
export function operationsFor(palette, { spatialOutput = null } = {}) {
  const kept = (palette.palette || []).map((id) => (palette.mixes || []).find((m) => m.id === id)).filter(Boolean), by = Object.fromEntries(PLACEMENT_PATTERNS.map((k) => [k, []])), byMix = {};
  for (const m of kept) { const kinds = {}; for (const k of PLACEMENT_PATTERNS) { let c; try { c = canPlaceAs(palette, m.id, k, { spatialOutput }); } catch (e) { c = { kind: k, ready: false, state: 'concept', trialOnly: false, blockers: [String((e && e.message) || e)], provisional: [], needs: [] }; } kinds[k] = { ready: c.ready, state: c.state, trialOnly: !!c.trialOnly, blockers: c.blockers, needs: c.needs || [] }; if (c.ready) by[k].push(m.id); } byMix[m.id] = { preferred: preferredKind(m), kinds }; }
  return { operations: kept.length ? PLACEMENT_PATTERNS.slice() : [], mixesByOperation: by, byMix, preferredByMix: Object.fromEntries(kept.map((m) => [m.id, preferredKind(m)])),
    unsupported: kept.filter((m) => m.placementRules.pattern !== null && m.placementRules.pattern !== undefined && !PLACEMENT_PATTERNS.includes(m.placementRules.pattern)).map((m) => ({ mixId: m.id, pattern: m.placementRules.pattern })), mixes: kept.length,
    note: 'the kind (area fill, pattern, row) belongs to one application of a mix; any saved mix can be asked for any of the three' };
}

// the real geometry a target names, read from the Spatial Design output -> { bedIds, mp, areaM2 }
export function resolveTarget(out, target) {
  if (!target || !TARGET_KINDS.includes(target.kind)) throw new PlaceError('BAD_TARGET', `a target is one of ${TARGET_KINDS.join(', ')}`);
  const bed = (id) => { const b = out.beds.find((x) => x.bedId === id); if (!b) throw new PlaceError('NO_BED', `${id} is not a bed of the current design. Beds are drawn in Spatial Planning; none is made here.`); return b; };
  if (target.kind === 'bed') { const b = bed(target.bedId), mp = toMP(b.geometry); return { bedIds: [b.bedId], mp, areaM2: r4(areaMP(mp)) }; }
  if (target.kind === 'zone') { const z = out.zones.find((x) => x.zoneId === target.zoneId); if (!z || !z.geometry) throw new PlaceError('NO_ZONE', `${target.zoneId} is not a zone of the current design`); const mp = toMP(z.geometry); return { bedIds: [z.bedId], mp, areaM2: r4(areaMP(mp)) }; }
  if (target.kind === 'classGroup') { const zs = out.zones.filter((z) => z.classKey === target.classKey && (!target.bedIds || target.bedIds.includes(z.bedId)) && z.geometry); if (!zs.length) throw new PlaceError('NO_ZONE', 'no zone of this class in the current design');
    const mp = zs.flatMap((z) => toMP(z.geometry)); return { bedIds: [...new Set(zs.map((z) => z.bedId))], mp, areaM2: r4(areaMP(mp)) }; }
  // a clipped region: whatever was drawn, cut to the bed it was drawn in. What lies outside the bed is not planted.
  const b = bed(target.bedId), drawn = clean(toMP(target.geometry)); if (!drawn.length) throw new PlaceError('BAD_TARGET', 'a region needs a polygon');
  const mp = intersection(toMP(b.geometry), drawn); if (areaMP(mp) < MIN_OVERLAP_M2) throw new PlaceError('EMPTY_TARGET', 'the region drawn does not touch the bed: nothing is planted outside a bed');
  return { bedIds: [b.bedId], mp, areaM2: r4(areaMP(mp)), drawnM2: r4(areaMP(drawn)), clipped: areaMP(drawn) - areaMP(mp) > 1e-6 };
}
// the part of the fingerprints an assignment depends on
export function fingerprintFor(out, palette, mix, bedIds) {
  const fp = out.downstream.fingerprint; return { spatial: { siteData: fp.siteData, rule: fp.rule, scenario: fp.scenario, fields: fp.fields, beds: Object.fromEntries(bedIds.map((id) => [id, fp.beds[id]])) }, knowledge: palette.knowledgeRevision || null, mix: { id: mix.id, revision: mix.revision } };
}
// Has what an assignment was made against moved? -> { stale, reasons[] }. A stale assignment keeps its geometry and its
// last result; neither is trusted until it is solved again.
export function staleness(a, { out, palette }) {
  const reasons = [], now = out.downstream.fingerprint, was = a.fingerprint.spatial;
  for (const [id, rev] of Object.entries(was.beds)) { if (now.beds[id] === undefined) reasons.push(`bed ${id} no longer exists`); else if (now.beds[id] !== rev) reasons.push(`bed ${id} changed (revision ${rev} -> ${now.beds[id]}): its outline or its fragments are not what this was placed on`); }
  for (const k of ['siteData', 'scenario', 'fields']) if (was[k] !== now[k]) reasons.push(`${k === 'siteData' ? 'the site data' : k === 'scenario' ? 'the conditions (scenario or a condition record)' : 'a condition field'} changed: the environment each plant was checked against is not current`);
  if (was.rule !== now.rule && a.target && (a.target.kind === 'zone' || a.target.kind === 'classGroup')) reasons.push('the classification rule changed: the zone this was placed on has a new identity');
  const mix = (palette.mixes || []).find((m) => m.id === a.mixId);
  if (!mix || !(palette.palette || []).includes(a.mixId)) reasons.push(`mix ${a.mixId} is no longer in the palette`); else if (mix.revision !== a.fingerprint.mix.revision) reasons.push(`mix ${a.mixId} changed (revision ${a.fingerprint.mix.revision} -> ${mix.revision})`);
  // R3.3: a mix that was checked against an earlier design (the terrain was assembled anew, a bed moved) cannot be placed
  // again as it stands, so what was placed with it is out of date too, and says so instead of refusing every change
  else if (mix.validation && mix.validation.readiness === 'stale') reasons.push(`mix ${a.mixId} is stale: it was checked against an earlier design`);
  if ((palette.knowledgeRevision || null) !== a.fingerprint.knowledge) reasons.push('the knowledge changed: sizes and conditions of the plants may have been read differently');
  return { stale: reasons.length > 0, reasons };
}

// The assignments of one design, with undo. Holds geometry and references only; results are computed from it (index.js).
export class Composition {
  constructor({ out, palette }) { this.out = out; this.palette = palette; this.list = []; this.seq = 0; this.undoStack = []; this.redoStack = []; }
  _snap() { return JSON.stringify({ list: this.list, seq: this.seq }); }
  _restore(s) { const v = JSON.parse(s); this.list = v.list; this.seq = v.seq; }
  _checkpoint(label) { this.undoStack.push({ label, state: this._snap() }); this.redoStack.length = 0; }
  undo() { const u = this.undoStack.pop(); if (!u) return null; this.redoStack.push({ label: u.label, state: this._snap() }); this._restore(u.state); return { undone: u.label }; }
  redo() { const u = this.redoStack.pop(); if (!u) return null; this.undoStack.push({ label: u.label, state: this._snap() }); this._restore(u.state); return { redone: u.label }; }
  get(id) { return this.list.find((a) => a.id === id) || null; }
  mix(id) { const m = (this.palette.mixes || []).find((x) => x.id === id); if (!m || !(this.palette.palette || []).includes(id)) throw new PlaceError('NO_MIX', `${id} is not a saved mix of the palette`); return m; }
  // use a newer design or palette: nothing is recomputed and nothing is re-aimed; see stale()
  refresh({ out = this.out, palette = this.palette } = {}) { this.out = out; this.palette = palette; return this.stale(); }
  stale() { return this.list.map((a) => ({ id: a.id, ...staleness(a, this) })); }
  ordered() { return this.list.slice().sort((a, b) => SOLVE_ORDER[a.pattern] - SOLVE_ORDER[b.pattern] || a.order - b.order); }
  // what ground do the filling assignments hold, without counting any of it twice
  ledger() { const fills = this.list.filter((a) => a.pattern !== 'row'), per = fills.map((a) => ({ id: a.id, mixId: a.mixId, pattern: a.pattern, areaM2: r4(areaMP(a.region)) })); let shared = 0;
    for (let i = 0; i < fills.length; i++) for (let j = i + 1; j < fills.length; j++) shared += areaMP(intersection(fills[i].region, fills[j].region));
    return { assignments: per, totalM2: r4(per.reduce((s, x) => s + x.areaM2, 0)), sharedM2: r4(shared), rows: this.list.filter((a) => a.pattern === 'row').map((a) => ({ id: a.id, mixId: a.mixId, lengthM: a.line.lengthM, bedId: a.line.bedId })) }; }

  // add({ mixId, kind, target | line, points?, grid?, seed, options }, { overlap }) -> { assignment, replaced, clipped }
  //   kind      'area' | 'pattern' | 'row' (also 'area_fill', 'points', 'line'): how THIS application is set out. Without it the
  //             arrangement an older mix names is used and recorded as kindSource 'mix-legacy'; a mix that names none and an
  //             application that names none is refused (NO_KIND). No kind is assumed.
  //   grid      a pattern: { angleDeg, origin } and, to set the grid here, { spacingM, layout: square | triangular }
  //   options   may carry memberOrder { kind: proportional_sequence | explicit, memberIds? } for a pattern or a row
  add(spec, { overlap = 'reject' } = {}) {
    if (!OVERLAP_POLICIES.includes(overlap)) throw new PlaceError('BAD_OPTION', `overlap is one of ${OVERLAP_POLICIES.join(', ')}`);
    const mix = this.mix(spec.mixId), own = mix.placementRules.pattern, asked = spec.kind !== undefined && spec.kind !== null; let pattern, kindSource;
    if (asked) { pattern = normKind(spec.kind); if (!pattern) throw new PlaceError('BAD_KIND', `a placement kind is area, pattern or row; got "${spec.kind}"`); kindSource = 'assignment'; }
    else if (PLACEMENT_PATTERNS.includes(own)) { pattern = own; kindSource = 'mix-legacy'; }
    else if (own === null || own === undefined) throw new PlaceError('NO_KIND', `${mix.name} names no arrangement and none was chosen here: say how it is placed (kind: area, pattern or row). None is assumed.`);
    else throw new PlaceError('NO_READER', `the arrangement "${own}" of ${mix.id} cannot be placed: it has no reader. Choose a kind here (area, pattern or row).`);
    const mo = spec.options && spec.options.memberOrder; if (mo !== undefined && mo !== null && (!MEMBER_ORDER_KINDS.includes(mo.kind) || (mo.kind === 'explicit' && (!Array.isArray(mo.memberIds) || !mo.memberIds.length || mo.memberIds.some((id) => !mix.members.some((m) => m.id === id)))))) throw new PlaceError('BAD_OPTION', `memberOrder is { kind: ${MEMBER_ORDER_KINDS.join(' | ')} }; an explicit order lists member ids of this mix`);
    if (!Number.isInteger(spec.seed)) throw new PlaceError('NO_SEED', 'an assignment records its seed (a whole number): the placement step chooses it, it is not left to chance');
    const base = { id: null, revision: 1, order: 0, mixId: mix.id, mixRevision: mix.revision, mixName: mix.name, pattern, kindSource, seed: spec.seed, options: clone(spec.options || {}), createdBy: spec.createdBy || 'placement step' };
    let a, replaced = [], clipped = null;
    if (pattern === 'row') {
      if (!spec.line || !spec.line.bedId) throw new PlaceError('NO_LINE', 'a row needs a line: { bedId, coordinates } in metres');
      const T = resolveTarget(this.out, { kind: 'bed', bedId: spec.line.bedId }), chk = checkLine(T.mp, spec.line.coordinates); if (!chk.ok) throw new PlaceError('BAD_LINE', chk.errors.join('; '), chk);
      a = { ...base, line: { bedId: spec.line.bedId, part: chk.part, coordinates: spec.line.coordinates.map((q) => [q[0], q[1]]), lengthM: chk.lengthM }, bedIds: [spec.line.bedId], fingerprint: fingerprintFor(this.out, this.palette, mix, [spec.line.bedId]) };
    } else {
      if (!spec.target) throw new PlaceError('NO_TARGET', `${pattern === 'points' ? 'a pattern' : 'an area fill'} needs a target: a bed, a zone, a class group, or a region drawn inside one bed`);
      const T = resolveTarget(this.out, spec.target); let region = T.mp; const one = pattern === 'points' && !!(spec.options && spec.options.single === true);
      if (one && !(Array.isArray(spec.points) && spec.points.length === 1)) throw new PlaceError('BAD_POINTS', 'one plant set by hand is one supplied point: [[x, y]] in metres');
      // a plant set by hand keeps the ground it stands on: what fills ground takes the rest of its target, without a question
      if (!one) { for (const x of this.list) if (isSingle(x)) region = difference(region, x.region); if (areaMP(region) < MIN_OVERLAP_M2) throw new PlaceError('EMPTY_TARGET', 'nothing of this target is free: plants set by hand hold all of it'); }
      const taken = this.list.filter((x) => x.pattern !== 'row' && (one || !isSingle(x))).map((x) => ({ x, shared: areaMP(intersection(x.region, region)) })).filter((e) => e.shared > MIN_OVERLAP_M2);
      if (one) { const other = taken.find((e) => isSingle(e.x)); if (other) throw new PlaceError('OCCUPIED', `a plant set by hand already stands here (${other.x.mixName}): move or delete it first`, { with: [{ id: other.x.id }] }); }
      if (taken.length && overlap === 'reject') throw new PlaceError('OVERLAP', `this target shares ${taken.map((e) => `${r4(e.shared)} m² with ${e.x.id} (${e.x.mixName})`).join(', ')}. Say what should happen: replace it there, or keep it and take only the free ground.`, { with: taken.map((e) => ({ id: e.x.id, mixId: e.x.mixId, sharedM2: r4(e.shared) })) });
      a = { ...base, target: clone(spec.target), targetAreaM2: T.areaM2, ...(T.clipped ? { clippedToBed: true, drawnM2: T.drawnM2 } : {}), bedIds: T.bedIds, region: null, fingerprint: fingerprintFor(this.out, this.palette, mix, T.bedIds) };
      if (pattern === 'points') { if (spec.points) { if (!Array.isArray(spec.points) || spec.points.some((q) => !Array.isArray(q) || !isNum(q[0]) || !isNum(q[1]))) throw new PlaceError('BAD_POINTS', 'supplied points are [x, y] pairs in metres'); a.points = { source: 'supplied', coordinates: spec.points.map((q) => [q[0], q[1]]) }; }
        else { const g = spec.grid || {}; if (g.angleDeg !== undefined && !isNum(g.angleDeg)) throw new PlaceError('BAD_GRID', 'the angle of a grid is a number of degrees'); if (g.origin && (!isNum(g.origin[0]) || !isNum(g.origin[1]))) throw new PlaceError('BAD_GRID', 'the origin of a grid is [x, y] in metres'); const own = g.spacingM !== undefined && g.spacingM !== null; if (own && (!isNum(g.spacingM) || g.spacingM <= 0)) throw new PlaceError('BAD_GRID', 'the spacing of a grid is a number of metres > 0'); if (g.layout !== undefined && g.layout !== null && (!own || !POINT_LAYOUTS.includes(g.layout))) throw new PlaceError('BAD_GRID', `a grid set here is { spacingM > 0, layout: ${POINT_LAYOUTS.join(' | ')} }`);
          a.points = { source: 'generated', grid: { angleDeg: g.angleDeg ?? 0, origin: g.origin ? [g.origin[0], g.origin[1]] : null, originRule: g.origin ? 'given' : 'the centre of the target\'s bounding box', ...(own ? { spacingM: g.spacingM, layout: g.layout || null, spacingSource: 'assignment' } : {}) } }; } }
      this._checkpoint(`apply ${mix.name}`);
      if (taken.length && overlap === 'replace') { for (const { x, shared } of taken) { const rest = difference(x.region, region); if (areaMP(rest) < MIN_OVERLAP_M2) { this.list = this.list.filter((y) => y.id !== x.id); replaced.push({ id: x.id, mixId: x.mixId, removed: true, takenM2: r4(shared) }); } else { x.region = rest; x.revision++; if (one) x.areaM2 = r4(areaMP(rest));      /* a plant set by hand takes the ground of its stem: the fill's area says so */ x.clippedBy = [...(x.clippedBy || []), null]; replaced.push({ id: x.id, mixId: x.mixId, removed: false, takenM2: r4(shared), leftM2: r4(areaMP(rest)) }); } } }
      if (taken.length && overlap === 'keep_existing') { for (const { x } of taken) region = difference(region, x.region); clipped = { byExisting: taken.map((e) => e.x.id), leftM2: r4(areaMP(region)) }; if (areaMP(region) < MIN_OVERLAP_M2) { this.undoStack.pop(); throw new PlaceError('EMPTY_TARGET', 'nothing of this target is free: the assignments that are there hold all of it'); } }
      a.region = region; a.areaM2 = r4(areaMP(region));
    }
    if (pattern === 'row') this._checkpoint(`apply ${mix.name}`);
    a.id = 'asg.' + String(++this.seq).padStart(3, '0'); a.order = this.seq; for (const r of replaced) { const x = this.get(r.id); if (x) x.clippedBy[x.clippedBy.length - 1] = a.id; }
    a.key = hashText(JSON.stringify([a.mixId, a.mixRevision, a.pattern, a.target || null, a.line || null, a.points || null, a.region || null, a.seed, a.options]));
    this.list.push(a); return { assignment: a, replaced, clipped };
  }
  remove(id) { const a = this.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); this._checkpoint(`clear ${a.mixName}`); this.list = this.list.filter((x) => x.id !== id); return { removed: id, note: 'ground it had taken from another assignment is not given back: apply that mix again where it is wanted' }; }
  // which assignment holds this position (a fill), for a click on the plan
  at(x, y) { return this.list.filter((a) => a.pattern !== 'row' && partAt(a.region, x, y) >= 0).map((a) => a.id); }
  export() { return { schema: 'planting-intelligence/composition-assignments', schemaVersion: '0.1.0', spatialFingerprint: clone(this.out.downstream.fingerprint), knowledgeRevision: this.palette.knowledgeRevision || null, assignments: clone(this.list), note: 'geometry and references of each application of a mix. No plant is in this file: positions are computed from it by the placement engine and can be computed again.' }; }
}
