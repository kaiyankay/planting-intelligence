// Phase 04 · COMPOSITION PROJECT: the assignments of one design together with the plants that were actually placed for them.
//
// The engine (index.js) solves; this file keeps what was solved. One project holds
//
//   assignments   which saved mix was applied to which real geometry (assignment.js)
//   results       per assignment, the placement result as it was computed: every plant with its coordinates
//   locks         the plants the designer said to keep where they are
//
// and changes the three TOGETHER: one step of undo takes back assignments, results and locks as one.
//
// WHAT IS SOLVED AGAIN, AND WHAT IS LEFT ALONE. A result is a record, not a view: it is not recomputed because the page
// was reloaded, a camera moved, a file was imported or another stage was visited. An assignment is solved when it is applied,
// when the designer changes it (trial, continue, re-check) or refines it, and when something solved BEFORE it in the solving
// order now stands in its way (a row laid over a fill): then only the plants in the way go, the others stay where they are,
// and the gaps are filled. A plant that is locked stands for everyone: a later row leaves a gap rather than take its place.
//
// STALE. When the bed, the conditions, the knowledge or the mix an assignment was made against has moved, the assignment is
// stale. Its last result stays on the plan, marked, and is counted in no schedule. Nothing is re-aimed in silence: the
// designer re-checks it (revalidate), and only then is it placed again on what is there now.
//
// EDITS OF ONE PLANT. Only for an area fill: there a position is the solver's choice among many, so another one that passes
// the same tests is as good. In a point pattern and a row the position IS the pattern or the order; moving one plant would
// break what the mix asks for, so it is not offered. A move is tested like any position of the solver (outline, kept
// elements, trunks, conditions, every other plant) and refused with the reason when it fails; nothing is nudged to fit.
// After every edit the independent check (verify.js) runs over the whole design, and an edit that does not pass is undone.
//
// TRIAL, APART FROM THE DESIGN (R2 freeze). A trial is an assignment placed with numbers that were proposed and not confirmed
// (options.trial, and the mix still reads provisional). It is a question, not a part of the design, so:
//   - no plant of the committed design is moved, removed or placed again because a trial exists, starts, changes or ends.
//     The committed assignments are settled among themselves, as if the trial were not there; the trial is settled after
//     them, at its own place in the solving order, so it shows exactly what committing it would give;
//   - where committing it would take plants of the committed design out (a row laid through a fill), those plants STAY, and
//     the trial says how many it would take (trialImpact). The trial's plants are drawn over them until then;
//   - totals, the schedule, edits and the independent check of the committed design do not see the trial. The trial is
//     checked apart, in the design it would be committed into;
//   - it becomes part of the design only when its numbers are confirmed in the mix and the assignment is re-checked: an
//     explicit act of the designer. Then, and only then, the committed plants in its way make room, and the note says so;
//   - cancelTrial (or undo, or clearing the assignment) ends it: the committed design is what it was, plant for plant.
//
// HOW AN AREA FILL ENDED (R2 freeze). The solver ends a fill when the plant that is due has no position left; that is its
// normal end and stays so. fillReportOf reads the result the solver wrote and says, without solving anything, whether that
// end was the ground being full, or the conditions keeping the due plant out while ground stayed open (an early end), whether
// the fill is clearly underfilled, and whether the shares came out away from what the mix asks for.
import { PlaceError, r4, hashText, DiscIndex, partAt, areaMP, requiredDistance } from './geometry.js';
import { makeContext, checkPosition, plantOut, checkLine, tally, REASONS, STORE_TOL } from './solvers.js';
import { staleness, resolveTarget, fingerprintFor, SOLVE_ORDER, isSingle, singleSpec, SINGLE_HOLD_M } from './assignment.js';
import { fitChecker } from './environment.js';
import { verifyPlacement } from './verify.js';
import { createPlacementEngine, plantsOf, rulesFor, PLACEMENT_ENGINE } from './index.js';
import { intersection, difference, union, toMP, clean } from '../design/geomops.js';

export const COMPOSITION_DOC = { schema: 'planting-intelligence/composition', schemaVersion: '1.1.0' };   // 1.1.0 (R3.1): an assignment records who chose its kind (kindSource); 1.0.0 files are read as they are
export const ARRANGEMENT_NAME = { area_fill: 'Area fill', points: 'Pattern fill', row: 'Linear planting' };
const clone = (v) => JSON.parse(JSON.stringify(v));
const MIN_M2 = 1e-4, UNDO_MAX = 40;
const pc = (v) => `${Math.round(v * 100)} %`, sq = (v) => `${Math.round(v * 10) / 10} m²`;

// What counts as worth saying about the end of an area fill. Choices of the reporting, not of the solver: nothing here changes
// where a plant stands.
export const FILL_REPORT = { earlyOpenShare: 0.02, underfillShare: 0.1, shareDeviation: 0.05,
  note: 'early end: the due plant is known not to fit part of the ground AND at least earlyOpenShare of the ground could still take another plant of the mix. Underfilled: at least underfillShare of the ground could still take a plant, or is closed to every plant of the mix by the conditions. Proportions off: a share differs from the mix by more than shareDeviation (and, for count shares, by at least one whole plant).' };
// Read one area-fill result as the solver wrote it. Nothing is solved and nothing is changed. -> null for anything but an area fill
export function fillReportOf(r) {
  if (!r || !r.ok || !r.area || !r.area.unresolved) return null;
  const A = r.area, U = A.unresolved, S = r.stopped || null, cell = (A.candidateStepM || 0) ** 2, ground = A.sampledM2 || A.targetM2 || 0, sh = (v) => (ground > 0 ? r4(v / ground) : 0), N = r.plants.length;
  const due = S && S.policy === 'stop' && S.memberId ? S.memberId : null, bc = (due && (A.blockedCandidates || []).find((b) => b.memberId === due)) || {}, dueClosedM2 = r4((bc.environment || 0) * cell), openM2 = U.openCentresM2 || 0, noFitM2 = U.noPlantFitsM2 || 0;
  const early = !!due && dueClosedM2 > 0 && sh(openM2) >= FILL_REPORT.earlyOpenShare, end = !S ? 'not_ended' : due ? (early ? 'environment' : 'capacity') : 'all_ran_out';
  const by = r.counts.byMember, cover = by.length > 0 && by.every((x) => typeof x.targetCoverShare === 'number'), rows = by.map((x) => ({ memberId: x.memberId, plantId: x.plantId, name: x.name, count: x.count, expectedCount: x.expectedCount, target: cover ? x.targetCoverShare : x.targetCountShare, achieved: cover ? x.achievedCoverShare : x.achievedCountShare, deviation: cover ? x.coverDeviation : x.deviation }));
  const maxDev = r4(Math.max(0, ...rows.map((x) => Math.abs(x.deviation || 0)))), offBy = r4(Math.max(0, ...by.map((x) => Math.abs(x.count - x.expectedCount)))), sharesOff = N > 0 && maxDev > FILL_REPORT.shareDeviation && (cover || offBy >= 1);
  const underOpen = sh(openM2) >= FILL_REPORT.underfillShare, underClosed = sh(noFitM2) >= FILL_REPORT.underfillShare, underfilled = underOpen || underClosed, name = S && S.name ? S.name : null, worst = rows.slice().sort((x, y) => Math.abs(y.deviation || 0) - Math.abs(x.deviation || 0))[0];
  const flags = [early ? 'ended_early_environment' : '', underfilled ? 'underfilled' : '', sharesOff ? 'shares_off' : ''].filter(Boolean), lines = [];
  if (early) lines.push(`Ended early because of the conditions: ${name} was due next and is known not to fit ${pc(sh(dueClosedM2))} of this ground, while ${sq(openM2)} could still take another plant of the mix. The fill stopped there to keep the mix.`);
  else if (end === 'capacity') lines.push(`Ended at capacity: ${name} was due next and no room is left for it.`);
  else if (end === 'all_ran_out') lines.push('Ended when every plant of the mix had run out of positions (it went on past the first plant that ran out).');
  if (underfilled) lines.push(`Clearly underfilled: ${[underOpen ? `${sq(openM2)} (${pc(sh(openM2))}) could still take a plant` : '', underClosed ? `on ${sq(noFitM2)} (${pc(sh(noFitM2))}) no plant of this mix is known to fit` : ''].filter(Boolean).join('; ')}. ${A.layers && A.layers.length > 1 ? 'Cover by layer: ' + A.layers.map((L) => `${L.layer} ${pc(L.coverShare)}`).join(', ') + '.' : `The crowns placed cover ${pc(A.targetM2 > 0 ? A.discsM2 / A.targetM2 : 0)} of the ground.`}`);
  if (sharesOff && worst) lines.push(`Proportions off the mix: ${worst.name} is ${pc(worst.achieved)} of the ${cover ? 'crown area' : 'plants'} where the mix asks for ${pc(worst.target)}.`);
  const word = { ended_early_environment: 'ended early: conditions', underfilled: 'clearly underfilled', shares_off: 'proportions off the mix' };
  return { assignmentId: r.assignmentId, end, endedEarly: early, normal: flags.length === 0, flags, summary: flags.map((f) => word[f]).join(' · '), lines, plants: N, ...(r.refined && !r.refined.whole ? { partial: true, partialNote: 'the last solve covered a part of this assignment only: the open and closed ground below is of that part' } : {}),
    stoppedAt: S && S.memberId ? { memberId: S.memberId, name: S.name, policy: S.policy } : null,
    ground: { targetM2: A.targetM2, examinedM2: ground, crownsM2: A.discsM2, coverShare: A.targetM2 > 0 ? r4(A.discsM2 / A.targetM2) : 0, layers: A.layers || null, underCrown: A.underCrown || 0, openM2, openShare: sh(openM2), noPlantFitsM2: noFitM2, noPlantFitsShare: sh(noFitM2), dueClosedByConditionsM2: dueClosedM2, dueClosedByConditionsShare: sh(dueClosedM2) },
    underfilled, underfilledBecause: [underOpen ? 'open_ground' : '', underClosed ? 'closed_by_conditions' : ''].filter(Boolean),
    shares: { basis: cover ? 'cover' : 'count', maxDeviation: maxDev, offByPlants: offBy, off: sharesOff, byMember: rows }, thresholds: { earlyOpenShare: FILL_REPORT.earlyOpenShare, underfillShare: FILL_REPORT.underfillShare, shareDeviation: FILL_REPORT.shareDeviation },
    note: 'Read from the placement result: areas are areas of possible plant centres on the candidate lattice, not uncovered ground. A report of how the fill ended, not a judgement of the planting.' };
}
const keyOf = (a) => hashText(JSON.stringify([a.mixId, a.mixRevision, a.pattern, a.target || null, a.line || null, a.points || null, a.region || null, a.seed, a.options]));

export class CompositionProject {
  constructor({ out, palette, siteDoc = null, clock = null }) {
    this.E = createPlacementEngine({ out, palette, siteDoc, clock });
    this.results = new Map(); this.locks = new Set(); this.decisions = new Map(); this.undoStack = []; this.redoStack = []; this.rev = 0;
  }
  get plan() { return this.E.plan; }
  get out() { return this.E.out; }
  get palette() { return this.E.palette; }
  now() { return this.E.now(); }
  operations() { return this.E.operations(); }
  // R3.1: can this saved mix be placed as this kind ('area' | 'pattern' | 'row')? -> { kind, ready, state, trialOnly, blockers, provisional, derived, needs, preferred }
  // `application` may carry what the application would state: { memberOrder, pointPattern: { layout, spacingM }, pointsSupplied }. Nothing is placed.
  can(mixId, kind, application = null) { return this.E.can(mixId, kind, application); }
  // a newer design or palette: nothing is solved and nothing is re-aimed. -> the stale assignments
  refresh({ out = this.E.out, palette = this.E.palette, siteDoc = null } = {}) { this.E.refresh({ out, palette, siteDoc }); this.rev++; return this.stale(); }
  stale() { return this.plan.list.map((a) => ({ id: a.id, ...staleness(a, this.E) })).filter((s) => s.stale); }

  // ---- one step: assignments, results and locks move together -----------------------------------------------------------------
  _snap() { return { plan: this.plan._snap(), results: new Map(this.results), locks: [...this.locks], decisions: new Map(this.decisions) }; }
  _restore(s) { this.plan._restore(s.plan); this.results = new Map(s.results); this.locks = new Set(s.locks); this.decisions = new Map(s.decisions || []); this.rev++; }
  _do(label, fn) { const before = this._snap(); try { const r = fn(); this.plan.undoStack.length = 0; this.plan.redoStack.length = 0; this.undoStack.push({ label, state: before }); if (this.undoStack.length > UNDO_MAX) this.undoStack.shift(); this.redoStack.length = 0; this.rev++; return r; } catch (e) { this._restore(before); throw e; } }
  undo() { const u = this.undoStack.pop(); if (!u) return null; this.redoStack.push({ label: u.label, state: this._snap() }); this._restore(u.state); return { undone: u.label }; }
  redo() { const u = this.redoStack.pop(); if (!u) return null; this.undoStack.push({ label: u.label, state: this._snap() }); this._restore(u.state); return { redone: u.label }; }

  // ---- reading ----------------------------------------------------------------------------------------------------------------
  result(id) { return this.results.get(id) || null; }
  // placed · trial · empty · blocked (numbers missing) · provisional (numbers not confirmed) · stale · unsolved
  stateOf(id) {
    const a = this.plan.get(id); if (!a) return { state: 'none' }; const r = this.results.get(id), st = staleness(a, this.E), n = r && r.ok ? r.plants.length : 0;
    if (st.stale) return { state: 'stale', reasons: st.reasons, plants: n };
    if (!r) return { state: 'unsolved', plants: 0 };
    if (!r.ok) return { state: r.blocked.code === 'PROVISIONAL' ? 'provisional' : r.blocked.code === 'STALE' ? 'stale' : 'blocked', code: r.blocked.code, reasons: r.blocked.reasons, provisional: (r.reader && r.reader.provisional) || [], plants: 0 };
    return { state: !n ? 'empty' : r.trial ? 'trial' : 'placed', plants: n, trial: !!r.trial };
  }
  // every plant on the plan. Stale results are included (they are still drawn) unless current: true
  plants({ current = false } = {}) { const out = []; for (const a of this.plan.list) { const r = this.results.get(a.id); if (!r || !r.ok) continue; if (current && staleness(a, this.E).stale) continue; out.push(...r.plants); } return out; }
  find(plantId) { for (const a of this.plan.list) { const r = this.results.get(a.id); if (!r || !r.ok) continue; const q = r.plants.find((x) => x.id === plantId); if (q) return { a, r, q }; } return null; }
  // the assignments that lie in a bed (a fill by its ground, a row by its line)
  inBed(bedId) { return this.plan.list.filter((a) => a.bedIds.includes(bedId)); }
  at(x, y) { return this.plan.at(x, y); }
  targetLabel(a) {
    const bed = (id) => { const b = this.out.beds.find((x) => x.bedId === id); return b ? b.name || id : id; };
    if (a.pattern === 'row') return bed(a.line.bedId); const t = a.target;
    if (t.kind === 'bed') return bed(t.bedId); if (t.kind === 'zone') { const z = this.out.zones.find((x) => x.zoneId === t.zoneId); return `${bed(a.bedIds[0])} · ${z ? z.label : 'zone'}`; }
    if (t.kind === 'classGroup') { const z = this.out.zones.find((x) => x.classKey === t.classKey); return `${z ? z.label : 'class'} · ${a.bedIds.length} bed${a.bedIds.length === 1 ? '' : 's'}`; }
    if (isSingle(a)) return `${bed(t.bedId)} · set by hand`;
    return `${bed(t.bedId)} · drawn region`;
  }

  // ---- solving ----------------------------------------------------------------------------------------------------------------
  _solve(a, { fixed, keep = [] }) {
    const prev = this.results.get(a.id), notes = [], res = this.E.solveOne(a, { fixed, locked: keep, idStart: Math.max(a.idSeq || 0, (prev && prev.idSeq) || 0) });
    if (res.ok) { for (const q of res.plants) q.locked = this.locks.has(q.id); if (res.idSeq) a.idSeq = res.idSeq;
      for (const bad of (res.locked && res.locked.refused) || []) { const was = this.locks.delete(bad.id); notes.push({ kind: was ? 'lock_refused' : 'plant_dropped', assignmentId: a.id, plantId: bad.id, reason: bad.reason, note: REASONS[bad.reason] || bad.note || bad.reason }); } }
    else for (const id of [...this.locks]) if (id.startsWith(a.id + ':')) this.locks.delete(id);
    this.results.set(a.id, res); return notes;
  }
  // Walk the assignments in the solving order. `dirty` names those to solve: 'fresh' (only locked plants are kept) or 'keep'
  // (every plant that still stands clear is kept and the gaps are filled). Any other assignment is left exactly as it is
  // unless a plant of it now stands in the way of what is solved before it. -> notes for the designer
  _settle(dirty = new Map(), given = null) {
    const notes = [], ordered = this.plan.ordered(), trial = new Map(ordered.map((a) => [a.id, this._isTrial(a)])), lockedOf = (a) => { const r = this.results.get(a.id); return r && r.ok ? r.plants.filter((q) => this.locks.has(q.id)) : []; }, standing = (a) => { const r = this.results.get(a.id); return r && r.ok ? r.plants : []; };
    // one assignment among `peers` (those it shares the ground with, in the solving order): the old rule, unchanged
    const step = (a, peers) => { const i = peers.indexOf(a), prev = this.results.get(a.id), how = dirty.get(a.id) || null;
      if (staleness(a, this.E).stale && !how) return;   // kept as it is, visibly stale; its plants still stand on the plan
      const fixed = [...peers.slice(0, i).flatMap(standing), ...peers.slice(i + 1).flatMap(lockedOf)]; let need = !!how || !prev, keep = [];
      if (prev && prev.ok && prev.plants.length) { const idx = new DiscIndex(1); for (const q of fixed) idx.add(q); const clash = new Set();
        for (const q of prev.plants) idx.near(q.x, q.y, q.radiusM + idx.maxR + 3, (d, dist) => { if (dist < requiredDistance(q, d) - STORE_TOL) clash.add(q.id); });
        const gone = a.pattern === 'row' ? [] : prev.plants.filter((q) => partAt(a.region, q.x, q.y) < 0);
        if ((clash.size || gone.length) && !how) { need = true; notes.push({ kind: 'resettled', assignmentId: a.id, mix: a.mixName, removed: clash.size + gone.length, ...(trial.get(a.id) ? { trial: true } : {}), note: `${a.mixName}${trial.get(a.id) ? ' (trial)' : ''}: ${clash.size + gone.length} plant(s) stood in the way of what is set out before it and were taken out; the others stay where they were` }); }
        if (a.pattern === 'area_fill') keep = how === 'fresh' ? prev.plants.filter((q) => this.locks.has(q.id)) : prev.plants.filter((q) => !clash.has(q.id) && partAt(a.region, q.x, q.y) >= 0); }
      // a result the same engine already computed for exactly this fresh assignment on exactly this plan (applySolved) is taken as it is
      const g = given && how === 'fresh' && !prev ? given.get(a.id) : null;
      if (g) { for (const q of g.plants) q.locked = this.locks.has(q.id); if (g.idSeq) a.idSeq = g.idSeq; this.results.set(a.id, g); return; }
      if (need) notes.push(...this._solve(a, { fixed, keep })); };
    // 1. the committed design, among itself: a trial is not there for it
    const formal = ordered.filter((a) => !trial.get(a.id)); for (const a of formal) step(a, formal);
    // 2. each trial at its own place in the whole order, against the committed design as it now stands. Nothing committed is touched.
    for (const a of ordered) if (trial.get(a.id)) step(a, ordered);
    return notes;
  }
  // ---- trial, apart from the design ---------------------------------------------------------------------------------------------
  // is this assignment a trial: the designer asked for one, and its mix still has numbers that are not confirmed
  _isTrial(a) { if (!a || !a.options || a.options.trial !== true) return false; const r = this.results.get(a.id); if (staleness(a, this.E).stale) return !!(r && r.ok && r.trial); try { return this.E.read(a).state === 'provisional'; } catch (e) { if (!(e instanceof PlaceError)) throw e; return false; } }
  trials() { return this.plan.list.filter((a) => this._isTrial(a)).map((a) => a.id); }
  // GATE B · F01/F08: what did not pass, named by PLACEMENT, so the designer can find it on the plan. The spacing checks (V04 in one
  // placement, V05 between two) list plant pairs; a plant id begins with its assignment id. -> { conflicts: [...], note }
  _cf(V, label) { const C = this.conflictsOf(V, label); return { conflicts: C.conflicts, note: C.note }; }
  conflictsOf(V, label = 'the change') {
    if (!V || V.ok) return { conflicts: [], note: null }; const asgOf = (pid) => String(pid || '').split(':')[0], by = new Map();
    for (const c of V.checks.filter((x) => !x.ok && (x.id === 'V04' || x.id === 'V05'))) for (const f of c.failures) { const A = asgOf(f.a), B = asgOf(f.b), k = [A, B].sort().join('|'); const e = by.get(k) || { assignmentIds: [...new Set([A, B])], check: c.id, pairs: 0, plantIds: new Set(), tightestM: Infinity }; e.pairs++; e.plantIds.add(f.a); e.plantIds.add(f.b); e.tightestM = Math.min(e.tightestM, (f.distanceM ?? 0) - (f.neededM ?? 0)); by.set(k, e); }
    // the checks list at most a dozen failures each: the full count is the check's own
    const total = (id) => (V.checks.find((x) => x.id === id) || { failureCount: 0 }).failureCount;
    const conflicts = [...by.values()].map((e) => ({ ...e, plantIds: [...e.plantIds], tightestM: r4(e.tightestM), names: e.assignmentIds.map((id) => { const a = this.plan.get(id); return a ? `${a.mixName} · ${this.targetLabel(a)}` : id; }) }));
    const other = V.checks.filter((c) => !c.ok && c.id !== 'V04' && c.id !== 'V05').map((c) => c.title);
    const spacing = conflicts.length ? `plants stand closer than their spacing allows between ${conflicts.map((c) => c.names.join(' and ')).join('; ')} (${[total('V05') ? `${total('V05')} pair${total('V05') === 1 ? '' : 's'} between placements` : '', total('V04') ? `${total('V04')} inside one` : ''].filter(Boolean).join(', ')})` : '';
    return { conflicts, note: `${label} did not pass the independent check: ${[spacing, ...other].filter(Boolean).join('; ')}. Nothing was changed.` };
  }
  // the plants an edit or a check of assignment `a` has to respect: a committed assignment does not see the trials
  _worldPlants(a) { const tr = this._isTrial(a), out = []; for (const x of this.plan.list) { if (!tr && x.id !== a.id && this._isTrial(x)) continue; const r = this.results.get(x.id); if (r && r.ok) out.push(...r.plants); } return out; }
  // What committing this trial would take out of the committed design: the plants of assignments solved AFTER it that stand
  // closer to its plants than the spacing allows. They stay where they are while it is a trial. Locked plants are never taken
  // (the trial left room for them). Nothing is changed. -> null when it is not a trial that holds plants
  trialImpact(id) {
    const a = this.plan.get(id), r = this.results.get(id); if (!a || !r || !r.ok || !r.trial) return null; const ordered = this.plan.ordered(), i = ordered.indexOf(a), idx = new DiscIndex(1), by = []; for (const q of r.plants) idx.add(q);
    for (const x of ordered.slice(i + 1)) { if (this._isTrial(x)) continue; const rx = this.results.get(x.id); if (!rx || !rx.ok) continue; const hit = [];
      for (const q of rx.plants) { if (this.locks.has(q.id)) continue; let c = false; idx.near(q.x, q.y, q.radiusM + idx.maxR + 3, (d, dist) => { if (dist < requiredDistance(q, d) - STORE_TOL) c = true; }); if (c) hit.push(q.id); }
      if (hit.length) by.push({ assignmentId: x.id, mix: x.mixName, target: this.targetLabel(x), plants: hit.length, plantIds: hit }); }
    const n = by.reduce((k, b) => k + b.plants, 0);
    return { assignmentId: id, wouldDisplace: n, byAssignment: by, note: n ? `Committing this trial would take ${n} plant(s) out of ${by.map((b) => b.mix).join(', ')}; they stand untouched while it is a trial, and the gaps would be filled again where the mix allows.` : 'Committing this trial would take no plant out of the committed design.' };
  }
  // End a trial without committing it: the assignment goes back to "numbers not confirmed" and holds no plant. One step of undo.
  // The committed design is not read and not written: it is what it was before, during and after the trial.
  cancelTrial(id) {
    const a = this.plan.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); if (!a.options || a.options.trial !== true) throw new PlaceError('NOT_A_TRIAL', 'this assignment is not a trial');
    return this._do('cancel the trial', () => { const o = { ...a.options }; delete o.trial; a.options = o; a.revision++; a.key = keyOf(a); const notes = this._settle(new Map([[id, 'fresh']])); return { result: this.results.get(id), notes }; });
  }

  // ---- assignments ------------------------------------------------------------------------------------------------------------
  // apply one saved mix to real geometry and place it. spec as Composition.add; overlap: reject | replace | keep_existing
  apply(spec, { overlap = 'reject' } = {}) {
    const name = this.plan.mix(spec.mixId).name;
    return this._do(`apply ${name}`, () => { const r = this.plan.add(spec, { overlap }), dirty = new Map([[r.assignment.id, 'fresh']]);
      for (const x of r.replaced) { if (x.removed) this._forget(x.id); else dirty.set(x.id, 'keep'); }
      const notes = this._settle(dirty); return { ...r, result: this.results.get(r.assignment.id), notes }; });
  }
  // APPLY WHAT WAS PREVIEWED. `pv` is the answer of preview(spec) (from this project, or from a copy of it that held the same
  // plan: the solve worker of Composition). Where the application is still exactly the one that was previewed (the plan has
  // not moved, nothing is replaced, the assignment and its ground are the same), the previewed result is kept as it is and
  // nothing is solved twice. In every other case the engine solves again, as apply does. -> as apply, with { reused }
  applySolved(spec, pv, { overlap = 'reject', baseRev = null } = {}) {
    const name = this.plan.mix(spec.mixId).name, rev0 = this.rev;
    return this._do(`apply ${name}`, () => { const r = this.plan.add(spec, { overlap }), a = r.assignment, dirty = new Map([[a.id, 'fresh']]);
      for (const x of r.replaced) { if (x.removed) this._forget(x.id); else dirty.set(x.id, 'keep'); }
      const same = !!(pv && pv.ok && pv.result && pv.result.ok && pv.assignment && baseRev === rev0 && !r.replaced.length && pv.assignment.id === a.id && JSON.stringify(pv.assignment.fingerprint) === JSON.stringify(a.fingerprint) && pv.result.assignmentId === a.id && JSON.stringify(pv.assignment.region || pv.assignment.line || null) === JSON.stringify(a.region || a.line || null));
      const notes = this._settle(dirty, same ? new Map([[a.id, clone(pv.result)]]) : null); return { ...r, result: this.results.get(a.id), notes, reused: same }; });
  }
  // ---- FINAL TARGETED FIX · F01/F08: one set of plant positions for a trial and its Apply ----------------------------------------
  // the placements other than `id` whose plants a step changed: every plant taken out, placed anew or moved, by placement
  _changedOthers(before, id, notes = []) { const out = [], took = new Map(notes.filter((n) => n.kind === 'resettled').map((n) => [n.assignmentId, n.removed]));
    for (const x of this.plan.list) { if (x.id === id) continue; const was = before.results.get(x.id), now = this.results.get(x.id); if (was === now) continue; const W = was && was.ok ? was.plants : [], N = now && now.ok ? now.plants : [], wi = new Map(W.map((q) => [q.id, q])), ni = new Map(N.map((q) => [q.id, q]));
      const removed = W.filter((q) => !ni.has(q.id)), added = N.filter((q) => !wi.has(q.id)), moved = N.filter((q) => { const o = wi.get(q.id); return o && (Math.abs(o.x - q.x) > 1e-9 || Math.abs(o.y - q.y) > 1e-9); }); if (!removed.length && !added.length && !moved.length) continue;
      out.push({ assignmentId: x.id, mix: x.mixName, name: `${x.mixName} · ${this.targetLabel(x)}`, takenOut: took.get(x.id) ?? removed.length, placedAnew: added.length, before: W.length, after: N.length, removedPlants: removed, addedPlants: added, movedPlants: moved }); }
    return out; }
  // what a step left in every placement other than `id` that it changed: results, id counters and locks, to be committed as they are
  _settledOf(before, id) { const results = {}, idSeq = {}; for (const x of this.plan.list) { if (x.id === id) continue; const now = this.results.get(x.id); if (now !== before.results.get(x.id)) { results[x.id] = now; idSeq[x.id] = x.idSeq || 0; } } return { results, idSeq, locks: [...this.locks] }; }
  _takeSettled(S) { for (const [k, r] of Object.entries(S.results)) { if (!this.plan.get(k)) continue; this.results.set(k, clone(r)); this.plan.get(k).idSeq = Math.max(this.plan.get(k).idSeq || 0, S.idSeq[k] || 0); } this.locks = new Set(S.locks); }
  // TRIAL of a NEW application, run exactly as apply runs it (the same plan.add, the same settle) on a copy of the state, and kept
  // whole: the new placement and every plant of every placement it changes. Nothing of the project changes. commitApply puts the
  // kept state in place as it is, so what was shown is what is committed. -> { ok, rev, assignment, result, others, notes,
  // verification } | { ok: false, code, message, detail }
  previewApply(spec, { overlap = 'reject' } = {}) {
    const before = this._snap(), nu = this.undoStack.length, redo = this.redoStack.slice(), rev = this.rev, pu = this.plan.undoStack.slice(), pr = this.plan.redoStack.slice();
    try { const r = this.apply(spec, { overlap }), a = r.assignment, others = this._changedOthers(before, a.id, r.notes), V = this.verify(), after = { plan: this.plan._snap(), results: new Map(this.results), locks: [...this.locks], decisions: new Map(this.decisions) };
      return { ok: true, rev, label: `apply ${a.mixName}`, assignment: clone(a), result: r.result, replaced: r.replaced, clipped: r.clipped, notes: r.notes, others, verification: { ok: V.ok }, after }; }
    catch (e) { if (!(e instanceof PlaceError)) throw e; return { ok: false, code: e.code, message: e.message, detail: e.detail || null }; }
    finally { this._restore(before); this.undoStack.length = nu; this.redoStack = redo; this.rev = rev; this.plan.undoStack = pu; this.plan.redoStack = pr; }
  }
  commitApply(pv) { if (!pv || !pv.ok || !pv.after) throw new PlaceError('BAD_PREVIEW', 'this trial did not pass and cannot be applied'); if (pv.rev !== this.rev) throw new PlaceError('OUTDATED_PREVIEW', 'the design changed since this trial was made: draw it again');
    return this._do(pv.label, () => { const S = pv.after; this.plan._restore(S.plan); this.results = new Map(S.results); this.locks = new Set(S.locks); this.decisions = new Map(S.decisions); const a = this.plan.get(pv.assignment.id);
      return { assignment: a, replaced: pv.replaced || [], clipped: pv.clipped, result: this.results.get(a.id), notes: pv.notes || [], fromTrial: true }; }); }
  // PREVIEW of one application: what the engine would place for this spec on what stands now. Nothing of the project changes
  // (assignments, results, locks, undo and revision are put back). Only the new assignment is solved, against the plants that
  // would be solved before it and the kept plants of the others; what a real apply re-settles around it is not previewed.
  // -> { ok, assignment, result, replaced } | { ok: false, code, message, detail }
  preview(spec, { overlap = 'reject' } = {}) {
    const before = this._snap(), nu = this.undoStack.length, redo = this.redoStack.slice(), rev = this.rev, pu = this.plan.undoStack.slice(), pr = this.plan.redoStack.slice();
    try { const r = this.plan.add(spec, { overlap }), a = r.assignment, gone = new Set(r.replaced.filter((x) => x.removed).map((x) => x.id)), fixed = [];
      const tr = this._isTrial(a); for (const x of this.plan.ordered()) { if (x.id === a.id || gone.has(x.id) || (!tr && this._isTrial(x))) continue; const res = this.results.get(x.id); if (!res || !res.ok) continue; const first = SOLVE_ORDER[x.pattern] < SOLVE_ORDER[a.pattern] || (SOLVE_ORDER[x.pattern] === SOLVE_ORDER[a.pattern] && x.order < a.order); fixed.push(...(first ? res.plants : res.plants.filter((q) => this.locks.has(q.id)))); }
      const result = this.E.solveOne(a, { fixed, idStart: 0 }); return { ok: true, assignment: clone(a), result, replaced: r.replaced, clipped: r.clipped }; }
    catch (e) { if (!(e instanceof PlaceError)) throw e; return { ok: false, code: e.code, message: e.message, detail: e.detail || null }; }
    finally { this._restore(before); this.undoStack.length = nu; this.redoStack = redo; this.rev = rev; this.plan.undoStack = pu; this.plan.redoStack = pr; }
  }
  _forget(id) { this.results.delete(id); for (const k of [...this.locks]) if (k.startsWith(id + ':')) this.locks.delete(k); for (const k of [...this.decisions.keys()]) if (k.startsWith(id + '|')) this.decisions.delete(k); }
  remove(id) { const a = this.plan.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); return this._do(`clear ${a.mixName}`, () => { const dirty = isSingle(a) ? this._release(a) : null; this.plan.list = this.plan.list.filter((x) => x.id !== id); this._forget(id); const notes = dirty && dirty.size ? this._settle(dirty) : []; return { removed: id, notes }; }); }
  // ---- ONE PLANT SET BY HAND (assignment.js · isSingle) -----------------------------------------------------------------------
  // The ground a plant set by hand held goes back to the fill around it when the plant leaves (deleted or moved): the fill
  // whose own target covers that ground and whose plants stand around it. Ground that was trimmed out of a fill, or that
  // another placement holds, is not given to anyone. -> the assignments to settle again (their plants stay, the gap is filled)
  _release(a) {
    const dirty = new Map(), pt = a.points && a.points.coordinates && a.points.coordinates[0]; if (!pt) return dirty;
    const ring = (r) => { const c = []; for (let i = 0; i < 24; i++) { const t = (i / 24) * 2 * Math.PI; c.push([r4(pt[0] + r * Math.cos(t)), r4(pt[1] + r * Math.sin(t))]); } c.push(c[0].slice()); return [[c]]; }, around = difference(ring(SINGLE_HOLD_M + 0.15), a.region), A = areaMP(around);
    for (const x of this.plan.list) { if (x.id === a.id || x.pattern === 'row' || isSingle(x) || !x.region) continue; let T; try { T = resolveTarget(this.out, x.target); } catch { continue; }
      if (A <= 0 || areaMP(intersection(x.region, around)) < 0.5 * A) continue;      // it does not stand around the plant: trimmed there, or another bed
      let back = intersection(T.mp, a.region); for (const y of this.plan.list) if (y.id !== x.id && y.id !== a.id && y.pattern !== 'row' && y.region) back = difference(back, y.region); if (areaMP(back) < 1e-6) continue;
      x.region = union(x.region, back); x.areaM2 = r4(areaMP(x.region)); if (x.clippedBy) { x.clippedBy = x.clippedBy.filter((c) => c !== a.id); if (!x.clippedBy.length) delete x.clippedBy; } x.revision++; x.key = keyOf(x); dirty.set(x.id, 'keep'); break; }
    return dirty;
  }
  bedAt(x, y) { return this.out.beds.find((b) => partAt(toMP(b.geometry), x, y) >= 0) || null; }
  // why a point of a pattern stayed empty, as a sentence
  _whyEmpty(res) { const u = res && res.points && res.points.unfilled && res.points.unfilled[0]; if (!res || !res.ok) return (res && res.reasons && res.reasons[0]) || 'the mix cannot be placed as it is now'; return u ? (REASONS[u.reason] || u.reason) : 'no plant fits there'; }
  // MOVE the plant of a single placement to (x, y), in the same bed or another: its old ground goes back to the fill around it,
  // the new position is tested like any position of the engine, and a fill it now stands in makes room (its other plants stay).
  // One step of undo. Its identity (assignment and plant id) is kept.
  _moveSingle(f, x, y) {
    const a0 = f.a, q0 = f.q; x = r4(x); y = r4(y); const bed = this.bedAt(x, y); if (!bed) throw new PlaceError('BAD_MOVE', 'that position is not on a bed: nothing is planted outside a bed');
    const dirty = this._release(a0), old = clone(a0); this.plan.list = this.plan.list.filter((z) => z.id !== a0.id); this._forget(a0.id);
    const mo = old.options && old.options.memberOrder, seq0 = this.plan.seq, u0 = this.plan.undoStack.length;
    const r = this.plan.add(singleSpec({ mixId: old.mixId, memberId: q0.memberId || (mo && mo.memberIds && mo.memberIds[0]) || null, bedId: bed.bedId, x, y, seed: old.seed, createdBy: old.createdBy, options: old.options }), { overlap: 'replace' });
    this.plan.undoStack.length = u0; const a = r.assignment, newId = a.id; a.id = old.id; a.order = old.order; a.revision = (old.revision || 1) + 1; a.idSeq = old.idSeq || 0; this.plan.seq = seq0; a.key = keyOf(a);
    for (const z of this.plan.list) if (z.clippedBy) z.clippedBy = z.clippedBy.map((c) => (c === newId ? a.id : c));
    dirty.set(a.id, 'fresh'); for (const z of r.replaced) { if (z.removed) this._forget(z.id); else dirty.set(z.id, 'keep'); }
    const notes = this._settle(dirty), res = this.results.get(a.id); if (!res || !res.ok || !res.plants.length) throw new PlaceError('BAD_MOVE', this._whyEmpty(res), { reason: res && res.points && res.points.unfilled[0] ? res.points.unfilled[0].reason : 'blocked' });
    const moved = { ...res.plants[0], id: q0.id, moved: { from: (q0.moved && q0.moved.from) || [q0.x, q0.y], times: ((q0.moved && q0.moved.times) || 0) + 1 } }; this.results.set(a.id, this._recount({ ...res, plants: [moved], edited: { moves: ((f.r.edited && f.r.edited.moves) || 0) + 1, at: this.now() } }));
    return { plant: moved, notes };
  }
  // the same move, tried and taken back: nothing of the project changes
  _dry(fn) { const snap = this._snap(), rev = this.rev; try { return fn(); } finally { this._restore(snap); this.rev = rev; } }
  clear() { if (!this.plan.list.length) return null; return this._do('clear the composition', () => { const n = this.plan.list.length; this.plan.list = []; this.results.clear(); this.locks.clear(); this.decisions.clear(); return { removed: n }; }); }
  // what the placement step may choose for one assignment, and nothing of the mix: trial, continue past an exhausted plant
  setOptions(id, patch, label = 'change an option') {
    const a = this.plan.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); if (staleness(a, this.E).stale) throw new PlaceError('STALE', 'this assignment is stale: re-check it first');
    return this._do(label, () => { a.options = { ...a.options, ...clone(patch) }; a.revision++; a.key = keyOf(a); const notes = this._settle(new Map([[id, 'trial' in patch ? 'fresh' : 'keep']])); return { result: this.results.get(id), notes }; });
  }
  // A stale assignment, re-checked by the designer: it is pointed at what is there NOW (the bed as it is, the mix as it is)
  // and placed again. Refused, with the reason, when what it needs is gone: then it is cleared and applied again by hand.
  revalidate(id) {
    const a = this.plan.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); const mix = this.plan.mix(a.mixId), pattern = a.pattern;   // R3.1: the kind is the assignment's own; what the mix prefers now does not re-aim it
    return this._do(`re-check ${mix.name}`, () => {
      if (a.pattern === 'row') { const T = resolveTarget(this.out, { kind: 'bed', bedId: a.line.bedId }), chk = checkLine(T.mp, a.line.coordinates); if (!chk.ok) throw new PlaceError('BAD_LINE', 'the centreline no longer lies inside one part of the bed: ' + chk.errors.join('; ')); a.line.part = chk.part; a.line.lengthM = chk.lengthM; a.bedIds = [a.line.bedId]; }
      else { const T = resolveTarget(this.out, a.target); let region = T.mp; for (const x of this.plan.list) if (x.id !== a.id && x.pattern !== 'row') region = difference(region, x.region); if (areaMP(region) < MIN_M2) throw new PlaceError('EMPTY_TARGET', 'nothing of this target is free any more');
        a.region = region; a.areaM2 = r4(areaMP(region)); a.targetAreaM2 = T.areaM2; a.bedIds = T.bedIds; a.pattern = pattern; if (pattern === 'points' && !a.points) a.points = { source: 'generated', grid: { angleDeg: 0, origin: null, originRule: 'the centre of the target\'s bounding box' } }; if (pattern !== 'points') delete a.points; }
      a.mixRevision = mix.revision; a.mixName = mix.name; a.fingerprint = fingerprintFor(this.out, this.palette, mix, a.bedIds);
      // a trial was asked for the numbers that were unconfirmed then. Once the mix reads otherwise (confirmed, or no longer placeable) the
      // assignment is an ordinary one again: a later proposal does not become a trial without the designer asking for it
      if (a.options && a.options.trial === true && this.E.read(a).state !== 'provisional') { const o = { ...a.options }; delete o.trial; a.options = o; }
      a.revision++; a.key = keyOf(a);
      const notes = this._settle(new Map([[id, 'fresh']])); return { result: this.results.get(id), notes }; });
  }

  // ---- one plant --------------------------------------------------------------------------------------------------------------
  // may this plant be edited by hand: only in an area fill that is current
  editable(plantId) { const f = this.find(plantId); if (!f) return { ok: false, reason: 'no such plant' }; if (staleness(f.a, this.E).stale) return { ok: false, reason: 'stale', note: 'This assignment is stale. Re-check it before editing.' };
    if (isSingle(f.a)) return { ok: true, single: true, ...f };      // set by hand: its position is the designer's
    if (f.a.pattern === 'points') return { ok: false, reason: 'pattern', note: 'Its position is a point of the pattern. Moving it would break the pattern the mix asks for.' }; if (f.a.pattern === 'row') return { ok: false, reason: 'row', note: 'Its position follows the order and spacing of the row. Moving it would break the row.' }; return { ok: true, ...f }; }
  setLock(plantId, on) { const e = this.editable(plantId); if (!e.ok) throw new PlaceError('NOT_EDITABLE', e.note || e.reason); const { a, r } = e; if (this.locks.has(plantId) === !!on) return { locked: !!on };
    return this._do(on ? 'keep a plant' : 'release a plant', () => { if (on) this.locks.add(plantId); else this.locks.delete(plantId); this.results.set(a.id, { ...r, plants: r.plants.map((q) => (q.id === plantId ? { ...q, locked: !!on } : q)) }); return { locked: !!on }; }); }
  // the ground a plant of this assignment stands on: its region; a row has none of its own, it runs inside the bed part of
  // its line, as the engine solves it (src/place/index.js)
  _regionOf(a) { if (a.region && a.region.length) return a.region; if (a.pattern === 'row' && a.line) { const b = this.out.beds.find((x) => x.bedId === a.line.bedId), mp = b ? toMP(b.geometry) : []; return mp[a.line.part] ? [mp[a.line.part]] : null; } return a.region; }
  _ctx(a, all = false) { const rd = this.E.read(a); if (!rd.ready) throw new PlaceError('NOT_READY', 'the mix of this assignment cannot be placed as it is now'); const plants = plantsOf(rd.input, { all }), rules = rulesFor(a, rd.input).values;
    return { plants, rules, widen: 1 / Math.sqrt(rules.packingRatio), C: makeContext({ region: this._regionOf(a), physical: this.E.physicalOf(a), env: { fragAt: this.E.fragAt, fit: fitChecker() }, obstacles: this.E.obstacles(), rules, plants }) }; }
  // would this plant pass at (x, y)? The solver's own tests on one point. Nothing is changed.
  checkMove(plantId, x, y) {
    const e = this.editable(plantId); if (!e.ok) return e;
    if (e.single) { try { const r = this._dry(() => this._moveSingle(e, x, y)); return { ok: true, x: r.plant.x, y: r.plant.y, fit: r.plant.fit, a: e.a, q: e.q, single: true }; } catch (err) { if (!(err instanceof PlaceError)) throw err; return { ok: false, reason: (err.detail && err.detail.reason) || err.code, note: err.message }; } }
    const { a, q } = e, { C, plants, widen } = this._ctx(a), plant = plants.find((p) => p.memberId === q.memberId); if (!plant) return { ok: false, reason: 'member', note: 'its member is no longer in the mix' };
    x = r4(x); y = r4(y); const idx = new DiscIndex(1); for (const o of this._worldPlants(a)) if (o.id !== plantId) idx.add(o);
    const chk = checkPosition(plant, x, y, C, { index: idx, req: (p, d) => requiredDistance(p, d) * (d.assignmentId === a.id ? widen : 1) });
    if (chk.ok) return { ok: true, x, y, fit: chk.J.fit.state, a, q, plant, chk };
    // GATE B · F08: a refused position names the plant and the placement it would stand on, so the designer can find it
    const hit = chk.reason === 'neighbour' && chk.detail ? chk.detail : null, ha = hit ? this.plan.get(hit.assignmentId || String(hit.id).split(':')[0]) : null, blocker = hit ? { plantId: hit.id, assignmentId: ha ? ha.id : hit.assignmentId, name: ha ? `${ha.mixName} · ${this.targetLabel(ha)}` : null, distanceM: hit.distanceM, neededM: hit.neededM } : null;
    return { ok: false, reason: chk.reason, detail: chk.detail, blocker, note: (REASONS[chk.reason] || chk.reason) + (blocker && blocker.name ? ` (${blocker.name}${blocker.assignmentId === a.id ? ', this placement' : ''}: ${blocker.distanceM} m where ${blocker.neededM} m is needed)` : '') };
  }
  // move one plant of an area fill. It keeps its identity and is kept (locked) where it was put.
  move(plantId, x, y) {
    const m = this.checkMove(plantId, x, y); if (!m.ok) throw new PlaceError('BAD_MOVE', m.note || m.reason, m);
    if (m.single) return this._do('move a plant', () => { const r = this._moveSingle(this.find(plantId), x, y), V = this.verify(); if (!V.ok) throw new PlaceError('VERIFY_FAILED', this.conflictsOf(V, 'the move').note, V); return { ...r, verification: V }; });
    return this._do('move a plant', () => { const { a, q, plant, chk } = m, r = this.results.get(a.id), moved = { ...plantOut(a, plant, m.x, m.y, chk.P, chk.J, 0), id: q.id, locked: true, moved: { from: (q.moved && q.moved.from) || [q.x, q.y], times: ((q.moved && q.moved.times) || 0) + 1 }, ...(q.cluster ? { cluster: q.cluster } : {}) };
      this.locks.add(plantId); this.results.set(a.id, this._recount({ ...r, plants: r.plants.map((p) => (p.id === plantId ? moved : p)), edited: { moves: ((r.edited && r.edited.moves) || 0) + 1, at: this.now() } })); if (this.trials().length) this._settle();
      const V = this.verify(); if (!V.ok) throw new PlaceError('VERIFY_FAILED', this.conflictsOf(V, 'the move').note, V); return { plant: moved, verification: V }; });
  }
  // ERASE plants by hand (R3.3). They leave the result and the counts follow; nothing else of the placement moves, and the
  // bed and the ground of the assignment stay as they are. Each position is recorded as an opening the designer made, so the
  // schedule and the Composition file can say that it is empty on purpose. A later re-placement of the assignment sets its
  // plants out anew and these openings end with the result they belonged to.
  erasePlants(ids) {
    const by = new Map(), ones = []; for (const pid of ids) { const f = this.find(pid); if (!f) continue; if (staleness(f.a, this.E).stale) throw new PlaceError('STALE', 'this assignment is stale: re-check it first'); if (isSingle(f.a)) { ones.push(f); continue; } if (!by.has(f.a.id)) by.set(f.a.id, []); by.get(f.a.id).push(f.q); }
    const n = [...by.values()].reduce((s, l) => s + l.length, 0) + ones.length; if (!n) throw new PlaceError('NO_CHANGE', 'no placed plant was chosen');
    return this._do(n === 1 ? 'erase a plant' : `erase ${n} plants`, () => { const out = [];
      // a plant set by hand leaves with its placement: the ground it held goes back to the fill around it, which closes the gap
      if (ones.length) { const dirty = new Map(); for (const f of ones) { for (const [k, v] of this._release(f.a)) dirty.set(k, v); this.plan.list = this.plan.list.filter((x) => x.id !== f.a.id); this._forget(f.a.id); out.push(f.q.id); } if (dirty.size) this._settle(dirty); }
      for (const [id, qs] of by) { const a = this.plan.get(id), r = this.results.get(id), gone = new Set(qs.map((q) => q.id)), left = r.plants.filter((q) => !gone.has(q.id)), { plants } = this._ctx(a), discs = qs.reduce((s, q) => s + Math.PI * q.radiusM * q.radiusM, 0);
        for (const q of qs) { this.locks.delete(q.id); this.decisions.set(`${id}|erased|${q.id}`, { assignmentId: id, kind: 'erased', plantId: q.id, x: r4(q.x), y: r4(q.y), reason: 'erased', memberId: q.memberId, decision: 'kept_as_gap', note: null, by: 'designer', at: this.now() }); out.push(q.id); }
        this.results.set(id, this._recount({ ...r, plants: left, counts: tally(plants, left), ...(r.area ? { area: { ...r.area, discsM2: r4(Math.max(0, r.area.discsM2 - discs)) } } : {}), edited: { ...(r.edited || {}), moves: (r.edited && r.edited.moves) || 0, erased: ((r.edited && r.edited.erased) || 0) + qs.length, at: this.now() } })); }
      if (this.trials().length) this._settle(); const V = this.verify(); if (!V.ok) throw new PlaceError('VERIFY_FAILED', 'the change did not pass the independent check: ' + V.checks.filter((c) => !c.ok).map((c) => c.title).join(', '), V);
      return { erased: out, verification: V }; });
  }
  _recount(r) { const unknown = r.plants.filter((q) => q.fit === 'unknown').length, over = r.plants.filter((q) => q.overhangM > 1e-6), overPath = r.plants.filter((q) => q.overPathM > 1e-6), overIn = r.plants.filter((q) => q.overInternalM > 1e-6);
    return { ...r, fit: { ...r.fit, supported: r.plants.length - unknown, unknown }, edge: { ...r.edge, overhanging: over.length, maxOverhangM: r4(Math.max(0, ...over.map((q) => q.overhangM))), overPath: overPath.length, maxOverPathM: r4(Math.max(0, ...overPath.map((q) => q.overPathM))), overInternal: overIn.length, maxOverInternalM: r4(Math.max(0, ...overIn.map((q) => q.overInternalM))) }, hash: hashText(JSON.stringify(r.plants.map((q) => [q.memberId, q.x, q.y]))) }; }

  // ---- refine an area fill in one place ------------------------------------------------------------------------------------------
  // PREVIEW: nothing of the project changes. Plants outside `withinMP` stay exactly where they are; inside it, locked plants
  // stay and the rest is placed again with another seed. withinMP = null: the whole assignment.
  // -> { ok, id, rev, result, kept, removed[], added[], verification } | { ok: false, reason, ... }
  previewRefine(id, withinMP = null, { seed = null } = {}) {
    const a = this.plan.get(id), prev = this.results.get(id); if (!a || a.pattern !== 'area_fill') throw new PlaceError('BAD_OPTION', 'placing again in one place is for an area fill: a pattern and a row are set by their points and their order');
    if (staleness(a, this.E).stale) throw new PlaceError('STALE', 'this assignment is stale: re-check it first'); if (!prev || !prev.ok) throw new PlaceError('NO_RESULT', 'there is no placement to refine yet');
    const W = withinMP ? intersection(a.region, clean(withinMP)) : a.region; if (areaMP(W) < MIN_M2) throw new PlaceError('EMPTY_TARGET', 'the region drawn does not touch this assignment');
    const keep = prev.plants.filter((q) => partAt(W, q.x, q.y) < 0 || this.locks.has(q.id)), keepIds = new Set(keep.map((q) => q.id)), fixed = this._worldPlants(a).filter((q) => q.assignmentId !== id), a2 = { ...a, seed: Number.isInteger(seed) ? seed : (prev.seed || a.seed) + 1 };
    const res = this.E.solveOne(a2, { fixed, locked: keep, within: W, idStart: Math.max(a.idSeq || 0, prev.idSeq || 0) }); if (!res.ok) return { ok: false, id, reason: res.blocked.code, reasons: res.blocked.reasons };
    for (const q of res.plants) q.locked = this.locks.has(q.id);
    const refused = res.locked.refused; if (refused.length) return { ok: false, id, reason: 'KEPT_PLANT_REFUSED', reasons: refused.map((b) => `${b.id}: ${REASONS[b.reason] || b.reason}`), refused, note: 'a plant that was to stay where it is no longer passes there. Nothing was changed.' };
    res.refined = { withinM2: r4(areaMP(W)), whole: !withinMP, kept: keep.length, removed: prev.plants.length - keep.length, added: res.plants.length - keep.length, seed: a2.seed };
    const V = verifyPlacement({ results: { ...this._currentResults({ trials: this._isTrial(a) }), [id]: res } }, { out: this.out, palette: this.palette, plan: this.plan, obstacles: this.E.obstacles() });
    return { ok: V.ok, id, rev: this.rev, result: res, within: W, kept: keep.length, removed: prev.plants.filter((q) => !keepIds.has(q.id)), added: res.plants.filter((q) => !keepIds.has(q.id)), verification: V, ...(V.ok ? {} : { reason: 'VERIFY_FAILED', reasons: V.checks.filter((c) => !c.ok).map((c) => c.title), ...this._cf(V, 'the preview') }) };
  }
  commitRefine(P) { if (!P || !P.ok) throw new PlaceError('BAD_PREVIEW', 'this preview did not pass and cannot be applied'); if (P.rev !== this.rev) throw new PlaceError('OUTDATED_PREVIEW', 'the design changed since this preview was made: preview again');
    if (P.replace) return this._do(P.replace.label || 'replace a plant', () => { const a = this.plan.get(P.id), R = P.replace; Object.assign(a, clone(R.assignment)); a.idSeq = Math.max(a.idSeq || 0, P.result.idSeq || 0); for (const id of R.locksReleased) this.locks.delete(id); this.results.set(P.id, P.result);
      // a pattern or a row placed again may now stand where a later fill has plants. FINAL TARGETED FIX · F01: the trial already
      // settled them on a copy of this very state (P.rev === this.rev); its results are committed as they were shown, and the
      // settle that follows finds nothing left to do. A trial without them (older callers) is settled as after any apply.
      if (P.settled) this._takeSettled(P.settled);
      const notes = P.result.pattern !== 'area_fill' || this.trials().length ? this._settle() : []; if (P.settled) notes.push(...(P.others || []).map((o) => ({ kind: 'resettled', assignmentId: o.assignmentId, mix: o.mix, removed: o.takenOut, fromTrial: true, note: `${o.mix}: ${o.takenOut} plant(s) stood in the way and were taken out, ${o.placedAnew} placed anew around it, as the trial showed; the others stay where they were` }))); return { result: this.results.get(P.id), notes, replaced: { from: R.fromMixId, to: R.mixId, memberIds: R.memberIds } }; });
    return this._do('refine placement', () => { const a = this.plan.get(P.id); a.idSeq = Math.max(a.idSeq || 0, P.result.idSeq || 0); this.results.set(P.id, P.result); const notes = this.trials().length ? this._settle() : []; return { result: P.result, notes }; }); }

  // ---- R3.2 · another plant for a member, in THIS placement only ---------------------------------------------------------------
  // The assignment is pointed at a VARIANT of its mix: the same members under the same member ids, of which `memberIds` now hold
  // another plant. The mix it came from, and every other placement of that mix, are not read and not written.
  // PREVIEW: nothing of the project changes. An area fill keeps every plant of the unchanged members exactly where it stands
  // (kept or not); the plants of the changed members are taken out and the variant fills the ground they leave, by its own
  // shares and sizes. A pattern and a row are set by their points and their order: they are placed again on the same lattice
  // or line. A kept (locked) plant of a changed member cannot stay: its lock is released, and that is said.
  // -> the shape of previewRefine, with `replace` and a before/after table by member
  // R3.3 · the same path carries a change of VALUES: `options` (packingRatio …) and `gridSpacingM` belong to this assignment
  // alone and may be given with the same mix; the caller then names every member in `memberIds`, so nothing is kept in place.
  previewReplace(id, mixId, memberIds = [], { label = null, options = null, gridSpacingM = null, resolveAll = false } = {}) {
    const a0 = this.plan.get(id), prev = this.results.get(id); if (!a0) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); if (staleness(a0, this.E).stale) throw new PlaceError('STALE', 'this assignment is stale: re-check it first'); if (!prev || !prev.ok) throw new PlaceError('NO_RESULT', 'there is no placement to change yet');
    const mix = this.plan.mix(mixId), changed = new Set(memberIds), fromMixId = a0.mixId, patched = !!options || gridSpacingM !== null; if (mixId === fromMixId && !patched) throw new PlaceError('NO_CHANGE', 'this placement already uses that mix');
    const before = this._snap(), nu = this.undoStack.length, redo = this.redoStack.slice(), rev = this.rev, pu = this.plan.undoStack.slice(), pr = this.plan.redoStack.slice();
    try { const a = this.plan.get(id); Object.assign(a, { mixId: mix.id, mixRevision: mix.revision, mixName: mix.name, fingerprint: fingerprintFor(this.out, this.palette, mix, a.bedIds) }); if (options) a.options = { ...(a.options || {}), ...options }; if (gridSpacingM !== null && a.points && a.points.grid) a.points = { ...a.points, grid: { ...a.points.grid, spacingM: gridSpacingM, layout: a.points.grid.layout || (prev.geometry && prev.geometry.grid && prev.geometry.grid.layout) || 'square', spacingSource: 'assignment' } }; a.revision++; a.key = keyOf(a);
      const tr = this._isTrial(a), fixed = []; let res, keep = [];
      if (a.pattern === 'area_fill') { fixed.push(...this._worldPlants(a).filter((q) => q.assignmentId !== id)); keep = prev.plants.filter((q) => !changed.has(q.memberId) && (!resolveAll || this.locks.has(q.id))).map((q) => ({ ...q, mixId: mix.id, memberKey: `${mix.id}:${q.memberId}` }));
        res = this.E.solveOne(a, { fixed, locked: keep, idStart: Math.max(a.idSeq || 0, prev.idSeq || 0) }); }
      else { for (const x of this.plan.ordered()) { if (x.id === id || (!tr && this._isTrial(x))) continue; const rx = this.results.get(x.id); if (!rx || !rx.ok) continue; const first = SOLVE_ORDER[x.pattern] < SOLVE_ORDER[a.pattern] || (SOLVE_ORDER[x.pattern] === SOLVE_ORDER[a.pattern] && x.order < a.order); fixed.push(...(first ? rx.plants : rx.plants.filter((q) => this.locks.has(q.id)))); }
        res = this.E.solveOne(a, { fixed, idStart: 0 }); }
      if (!res.ok) return { ok: false, id, reason: res.blocked.code, reasons: res.blocked.reasons, note: (res.blocked.reasons || []).join('; ') };
      const refused = (res.locked && res.locked.refused) || []; if (refused.length) return { ok: false, id, reason: 'KEPT_PLANT_REFUSED', reasons: refused.map((b) => `${b.id}: ${REASONS[b.reason] || b.reason}`), refused, note: `${refused.length} plant(s) of the other members no longer pass beside the new plant. Nothing was changed.` };
      const keepIds = new Set(keep.map((q) => q.id)), locksReleased = prev.plants.filter((q) => this.locks.has(q.id) && !res.plants.some((n) => n.id === q.id)).map((q) => q.id); for (const q of res.plants) q.locked = this.locks.has(q.id) && keepIds.has(q.id);
      res.replacedFrom = { mixId: fromMixId, memberIds: [...changed], kept: keep.length, at: this.now() };
      // GATE B · F01: THE TRIAL IS CHECKED AS IT WOULD BE APPLIED. A row or a pattern is solved before the fills; on Apply
      // (commitRefine) the plants of a later fill that now stand in its way are taken out and that fill is set out again around
      // it, every other plant staying where it was (_settle). The trial runs the same step on this copy of the state, so that the
      // trial and the Apply use one rule, and says which placement it touches. The state is restored in `finally`.
      // FINAL TARGETED FIX · F01/F08: what that step computed is KEPT with the trial (every plant of every placement it changes,
      // `settled`), drawn on the plan before Apply, and Apply commits exactly these results (commitRefine): one set of positions.
      let others = [], settled = null; if (a.pattern !== 'area_fill') { for (const k of locksReleased) this.locks.delete(k); this.results.set(id, res); const notes = this._settle(); others = this._changedOthers(before, id, notes); settled = this._settledOf(before, id); }
      const V = verifyPlacement({ results: { ...this._currentResults({ trials: tr }), [id]: res } }, { out: this.out, palette: this.palette, plan: this.plan, obstacles: this.E.obstacles() }), CF = this.conflictsOf(V, 'the trial');
      const cnt = (r) => new Map(r.counts.byMember.map((b) => [b.memberId, b])), B = cnt(prev), N = cnt(res), cover = (r) => (r.area && r.area.targetM2 > 0 ? r4(r.area.discsM2 / r.area.targetM2) : null);
      const byMember = [...new Set([...B.keys(), ...N.keys()])].map((k) => { const b = B.get(k) || null, n = N.get(k) || null; return { memberId: k, changed: changed.has(k), before: b ? { plantId: b.plantId, name: b.name, count: b.count, radiusM: b.radiusM ?? null } : null, after: n ? { plantId: n.plantId, name: n.name, count: n.count, radiusM: n.radiusM ?? null } : null }; });
      const unknownOf = (r) => r.plants.filter((q) => q.fit === 'unknown').length, emptyOf = (r) => (r.points ? r.points.unfilled.length : r.row ? r.row.gaps.length : null);
      return { ok: V.ok, id, rev, result: res, within: null, kept: keep.length, removed: prev.plants.filter((q) => !keepIds.has(q.id)), added: res.plants.filter((q) => !keepIds.has(q.id)), verification: V, others, settled, ...(V.ok ? {} : { reason: 'VERIFY_FAILED', reasons: V.checks.filter((c) => !c.ok).map((c) => c.title), conflicts: CF.conflicts, note: CF.note }),
        replace: { mixId: mix.id, mixName: mix.name, fromMixId, fromMixName: a0.mixName, memberIds: [...changed], assignment: clone(a), locksReleased, label,
          delta: { plants: { before: prev.plants.length, after: res.plants.length }, cover: { before: cover(prev), after: cover(res) }, fitUnknown: { before: unknownOf(prev), after: unknownOf(res) }, empty: { before: emptyOf(prev), after: emptyOf(res) }, byMember },
          scope: 'this placement only: the plants of the other members stay where they are; no other placement and no other bed is read or changed' } }; }
    catch (e) { if (!(e instanceof PlaceError)) throw e; return { ok: false, id, reason: e.code, reasons: [e.message], note: e.message }; }
    finally { this._restore(before); this.undoStack.length = nu; this.redoStack = redo; this.rev = rev; this.plan.undoStack = pu; this.plan.redoStack = pr; }
  }

  // ---- FINAL · PICKED PLANTS take another plant OF THE SAME MIX, where they stand ----------------------------------------------------
  // PREVIEW: nothing of the project changes. Each picked plant of an area fill is tested as the other member at its own
  // position with the solver's own tests (edge, neighbours, trunks, kept elements, recorded conditions) against everything
  // that stays. One refusal refuses the trial and gives the engine's reason; no plant is nudged. Every other plant of the
  // placement, and every other placement, stays exactly as it is. dry: only the tests, for a list of candidates.
  // -> the shape of previewReplace (commitRefine applies it)
  previewSwapPlants(id, plantIds, memberId, { dry = false } = {}) {
    const a = this.plan.get(id), prev = this.results.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); if (staleness(a, this.E).stale) throw new PlaceError('STALE', 'this assignment is stale: re-check it first'); if (!prev || !prev.ok) throw new PlaceError('NO_RESULT', 'there is no placement to change yet');
    if (a.pattern !== 'area_fill') throw new PlaceError('NOT_EDITABLE', a.pattern === 'row' ? 'the plants of a row follow its order: replace the plant for the whole row instead' : 'the plants of a pattern follow its lattice: replace the plant for the whole pattern instead');
    const { C, plants, widen } = this._ctx(a), plant = plants.find((p) => p.memberId === memberId); if (!plant) throw new PlaceError('BAD_OPTION', 'that plant is not a member of the mix of this placement');
    const ids = new Set(plantIds), old = prev.plants.filter((q) => ids.has(q.id) && q.memberId !== memberId); if (!old.length) throw new PlaceError('NO_CHANGE', 'no picked plant would change');
    const gone = new Set(old.map((q) => q.id)), idx = new DiscIndex(1); for (const o of this._worldPlants(a)) if (!gone.has(o.id)) idx.add(o);
    const req = (p, d) => requiredDistance(p, d) * (d.assignmentId === a.id ? widen : 1), made = new Map(), refused = [];
    for (const q of old) { const chk = checkPosition(plant, q.x, q.y, C, { index: idx, req }); if (!chk.ok) { refused.push({ id: q.id, reason: chk.reason, detail: chk.detail }); continue; } const n = { ...plantOut(a, plant, q.x, q.y, chk.P, chk.J, 0), id: q.id, locked: this.locks.has(q.id), replaced: { fromMemberId: q.memberId } }; made.set(q.id, n); idx.add(n); }
    const why = [...new Set(refused.map((b) => REASONS[b.reason] || b.reason))];
    if (refused.length) return { ok: false, id, reason: 'POSITION_REFUSED', refused, reasons: why, note: `${old.length === 1 ? 'It cannot stand there as this plant' : `${refused.length} of ${old.length} cannot stand where they are as this plant`}: ${why.join('; ')}` };
    if (dry) return { ok: true, id, count: old.length, fit: [...made.values()].some((q) => q.fit === 'unknown') ? 'unknown' : 'supported' };
    const list = prev.plants.map((q) => made.get(q.id) || q), dDisc = old.reduce((t, q) => t + Math.PI * (made.get(q.id).radiusM ** 2 - q.radiusM ** 2), 0);
    const res = this._recount({ ...prev, plants: list, counts: tally(plants, list), ...(prev.area ? { area: { ...prev.area, discsM2: r4(Math.max(0, prev.area.discsM2 + dDisc)) } } : {}), edited: { ...(prev.edited || {}), moves: (prev.edited && prev.edited.moves) || 0, swapped: ((prev.edited && prev.edited.swapped) || 0) + old.length, at: this.now() } });
    const V = verifyPlacement({ results: { ...this._currentResults({ trials: this._isTrial(a) }), [id]: res } }, { out: this.out, palette: this.palette, plan: this.plan, obstacles: this.E.obstacles() });
    const cnt = (r) => new Map(r.counts.byMember.map((b) => [b.memberId, b])), B = cnt(prev), N = cnt(res), cover = (r) => (r.area && r.area.targetM2 > 0 ? r4(r.area.discsM2 / r.area.targetM2) : null), touched = new Set([memberId, ...old.map((q) => q.memberId)]);
    const byMember = [...new Set([...B.keys(), ...N.keys()])].map((k) => { const b = B.get(k) || null, n = N.get(k) || null; return { memberId: k, changed: touched.has(k), before: b ? { plantId: b.plantId, name: b.name, count: b.count, radiusM: b.radiusM ?? null } : null, after: n ? { plantId: n.plantId, name: n.name, count: n.count, radiusM: n.radiusM ?? null } : null }; });
    const unknownOf = (r) => r.plants.filter((q) => q.fit === 'unknown').length;
    return { ok: V.ok, id, rev: this.rev, result: res, within: null, kept: prev.plants.length - old.length, removed: old, added: [...made.values()], verification: V, ...(V.ok ? {} : { reason: 'VERIFY_FAILED', reasons: V.checks.filter((c) => !c.ok).map((c) => c.title), ...this._cf(V, 'the change') }),
      replace: { mixId: a.mixId, mixName: a.mixName, fromMixId: a.mixId, fromMixName: a.mixName, memberIds: [memberId], picked: old.map((q) => q.id), assignment: clone(a), locksReleased: [], label: old.length === 1 ? 'replace a plant where it stands' : `replace ${old.length} plants where they stand`,
        delta: { plants: { before: prev.plants.length, after: res.plants.length }, cover: { before: cover(prev), after: cover(res) }, fitUnknown: { before: unknownOf(prev), after: unknownOf(res) }, empty: { before: null, after: null }, byMember },
        scope: 'the picked plants only: every other plant of this placement stays where it is; no other placement and no bed is read or changed' } };
  }

  // ---- ONE EMPTY POSITION takes a plant of its own (the red × of a pattern or a row) -----------------------------------------------
  // PREVIEW: nothing of the project changes. `mixId` is the mix of the placement, or a VARIANT of it that holds one more member
  // (the plant chosen for this position); `memberId` is that member. Every plant of the placement stays exactly where it
  // stands, under its own member id. The new plant is tested AT THE REPORTED POSITION with the solver's own tests on one point
  // (edge, neighbours, trunks, kept elements, recorded conditions) against everything that stands; if it passes it stands
  // there and the position leaves the list of empty positions. Nothing else is set out again, no other position is read.
  // A later re-placement of the whole assignment sets its plants out anew, as after any edit by hand.
  // -> the shape of previewReplace (commitRefine applies it)
  previewPlaceAt(id, mixId, memberId, u, { dry = false } = {}) {
    const a0 = this.plan.get(id), prev = this.results.get(id); if (!a0) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); if (staleness(a0, this.E).stale) throw new PlaceError('STALE', 'this assignment is stale: re-check it first'); if (!prev || !prev.ok) throw new PlaceError('NO_RESULT', 'there is no placement to change yet');
    if (!u || !Number.isFinite(u.x) || !Number.isFinite(u.y)) throw new PlaceError('BAD_OPTION', 'a position is needed');
    const mix = this.plan.mix(mixId), fromMixId = a0.mixId, before = this._snap(), nu = this.undoStack.length, redo = this.redoStack.slice(), rev = this.rev, pu = this.plan.undoStack.slice(), pr = this.plan.redoStack.slice();
    try { const a = this.plan.get(id); if (mix.id !== fromMixId) { Object.assign(a, { mixId: mix.id, mixRevision: mix.revision, mixName: mix.name, fingerprint: fingerprintFor(this.out, this.palette, mix, a.bedIds) }); a.revision++; a.key = keyOf(a); }
      const { C, plants, widen } = this._ctx(a, true), plant = plants.find((p) => p.memberId === memberId); if (!plant) throw new PlaceError('BAD_OPTION', 'that plant is not a member of the mix of this placement, or has no spread recorded');
      const x = r4(u.x), y = r4(u.y), idx = new DiscIndex(1); for (const o of this._worldPlants(a)) idx.add(o);
      const chk = checkPosition(plant, x, y, C, { index: idx, req: (p, d) => requiredDistance(p, d) * (d.assignmentId === a.id ? widen : 1) });
      if (!chk.ok) return { ok: false, id, reason: 'POSITION_REFUSED', refused: [{ reason: chk.reason, detail: chk.detail }], reasons: [REASONS[chk.reason] || chk.reason], note: `${plant.name} cannot stand at this position: ${REASONS[chk.reason] || chk.reason}` };
      if (dry) return { ok: true, id, dry: true, fit: chk.J.fit.state, radiusM: plant.radiusM };
      const top = prev.plants.reduce((m, p) => Math.max(m, Number(String(p.id).split(':p')[1]) || 0), 0), seq = Math.max(a.idSeq || 0, prev.idSeq || 0, top, (prev.points && prev.points.given) || 0) + 1, q = { ...plantOut(a, plant, x, y, chk.P, chk.J, seq), locked: false, placedAt: { by: 'designer', reason: u.reason || null, insteadOf: u.planned || null } };
      const near = (p) => Math.hypot(p.x - u.x, p.y - u.y) < 0.02, list = [...prev.plants.map((p) => (mix.id === fromMixId ? p : { ...p, mixId: mix.id, memberKey: `${mix.id}:${p.memberId}` })), q];
      const res = this._recount({ ...prev, assignmentRevision: a.revision, assignmentKey: a.key, mix: { id: a.mixId, revision: a.mixRevision, name: a.mixName }, fingerprint: a.fingerprint, plants: list, counts: tally(plants, list), idSeq: seq,
        ...(prev.points ? { points: { ...prev.points, filled: (prev.points.filled || 0) + 1, unfilled: prev.points.unfilled.filter((p) => !near(p)), ...(prev.points.unfilledByReason && u.reason && prev.points.unfilledByReason[u.reason] ? { unfilledByReason: { ...prev.points.unfilledByReason, [u.reason]: prev.points.unfilledByReason[u.reason] - 1 } } : {}) } } : {}),
        ...(prev.row && Array.isArray(prev.row.gaps) ? { row: { ...prev.row, gaps: prev.row.gaps.filter((g) => !near(g)) } } : {}),
        edited: { ...(prev.edited || {}), moves: (prev.edited && prev.edited.moves) || 0, placed: ((prev.edited && prev.edited.placed) || 0) + 1, at: this.now() } });
      if (mix.id !== fromMixId) res.replacedFrom = { mixId: fromMixId, memberIds: [memberId], kept: prev.plants.length, at: this.now() };
      /* the independent check re-reads this placement and every placement that has a plant within 12 m of the position: one plant cannot bear on anything further off */
      const cur = this._currentResults({ trials: this._isTrial(a) }), nearBy = {}; for (const [k, r] of Object.entries(cur)) if (k !== id && r && r.ok && r.plants.some((p) => Math.abs(p.x - x) < 12 && Math.abs(p.y - y) < 12)) nearBy[k] = r;
      const V = verifyPlacement({ results: { ...nearBy, [id]: res } }, { out: this.out, palette: this.palette, plan: this.plan, obstacles: this.E.obstacles() });
      const cnt = (r) => new Map(r.counts.byMember.map((b) => [b.memberId, b])), B = cnt(prev), N = cnt(res), emptyOf = (r) => (r.points ? r.points.unfilled.length : r.row && r.row.gaps ? r.row.gaps.length : null), unknownOf = (r) => r.plants.filter((p) => p.fit === 'unknown').length;
      const byMember = [...new Set([...B.keys(), ...N.keys()])].map((k) => { const b = B.get(k) || null, n = N.get(k) || null; return { memberId: k, changed: k === memberId, before: b ? { plantId: b.plantId, name: b.name, count: b.count, radiusM: b.radiusM ?? null } : null, after: n ? { plantId: n.plantId, name: n.name, count: n.count, radiusM: n.radiusM ?? null } : null }; });
      return { ok: V.ok, id, rev, result: res, within: null, kept: prev.plants.length, removed: [], added: [q], verification: V, ...(V.ok ? {} : { reason: 'VERIFY_FAILED', reasons: V.checks.filter((c) => !c.ok).map((c) => c.title), ...this._cf(V, 'the plant there') }),
        replace: { mixId: mix.id, mixName: mix.name, fromMixId, fromMixName: a0.mixName, memberIds: [memberId], picked: [q.id], position: { x, y }, assignment: clone(a), locksReleased: [], label: `set ${plant.name} at one empty position`,
          delta: { plants: { before: prev.plants.length, after: res.plants.length }, cover: { before: null, after: null }, fitUnknown: { before: unknownOf(prev), after: unknownOf(res) }, empty: { before: emptyOf(prev), after: emptyOf(res) }, byMember },
          scope: 'this position only: every plant of this placement stays where it is; no other position, no other placement and no bed is read or changed' } }; }
    catch (e) { if (!(e instanceof PlaceError)) throw e; return { ok: false, id, reason: e.code, reasons: [e.message], note: e.message }; }
    finally { this._restore(before); this.undoStack.length = nu; this.redoStack = redo; this.rev = rev; this.plan.undoStack = pu; this.plan.redoStack = pr; }
  }

  // ---- R3.2 · a gap that is kept is a design decision ---------------------------------------------------------------------------
  // The engine reports an empty point of a pattern, a gap of a row, or an area fill that ended short of its mix. Leaving it so
  // is a choice of the designer: it is recorded with the reason the engine gave, kept in the Composition file, counted apart
  // and taken back like any step. A decision belongs to one reported position (or to the fill as a whole); when the placement
  // is solved again and no longer reports it, the decision has nothing to stand on and is not listed.
  gapKey(id, u) { return u === 'fill' ? `${id}|fill` : `${id}|${Number(u.x).toFixed(2)},${Number(u.y).toFixed(2)}`; }
  gapDecision(id, u) { return this.decisions.get(this.gapKey(id, u)) || null; }
  keepGap(id, u, { note = null, reason = null, memberId = null } = {}) { const a = this.plan.get(id); if (!a) throw new PlaceError('NO_ASSIGNMENT', `no assignment ${id}`); const k = this.gapKey(id, u);
    return this._do(u === 'fill' ? 'accept the fill as it ended' : 'keep a gap', () => { const d = { assignmentId: id, kind: u === 'fill' ? 'fill' : 'position', ...(u === 'fill' ? {} : { x: r4(u.x), y: r4(u.y) }), reason: reason || (u !== 'fill' && u.reason) || null, memberId: memberId || (u !== 'fill' && (u.planned || u.memberId)) || null, decision: 'kept_as_gap', note: note || null, by: 'designer', at: this.now() }; this.decisions.set(k, d); return d; }); }
  reopenGap(id, u) { const k = this.gapKey(id, u); if (!this.decisions.has(k)) return null; return this._do('reopen a kept gap', () => { this.decisions.delete(k); return { reopened: k }; }); }
  // the decisions that still stand on something the current result reports
  // R3.3 · TRIM IS A PLANTING EXCLUSION. A region cut out of a placement is ground of the bed kept free of that mix: the
  // placement's own region shrinks, the bed outline of Spatial Design is never touched, and the cut is kept here as the
  // designer's decision (it stands while the placement stands, travels with the project and is undone with the trim).
  noteExclusion(id, { areaM2, x, y, plants = 0 }) { if (!this.plan.get(id)) return null; const d = { assignmentId: id, kind: 'trim', x: r4(x), y: r4(y), areaM2: r4(areaM2), plants, reason: 'trimmed', decision: 'kept_free', note: null, by: 'designer', at: this.now() }; this.decisions.set(`${id}|${Number(d.x).toFixed(2)},${Number(d.y).toFixed(2)}`, d); return d; }
  exclusions(id = null) { return [...this.decisions.values()].filter((d) => d.kind === 'trim' && (!id || d.assignmentId === id) && this.plan.get(d.assignmentId)); }
  keptGaps(id = null) { const out = []; for (const [k, d] of this.decisions) { if (id && d.assignmentId !== id) continue; if (d.kind === 'trim') continue; const a = this.plan.get(d.assignmentId), r = this.results.get(d.assignmentId); if (!a || !r || !r.ok) continue;
      if (d.kind === 'fill') { if (a.pattern === 'area_fill' && fillReportOf(r) && !fillReportOf(r).normal) out.push({ key: k, ...d }); continue; }
      // an erased plant stands as an opening while the result it was taken from stands
      if (d.kind === 'erased') { if (r.edited && r.edited.erased && !r.plants.some((q) => q.id === d.plantId)) out.push({ key: k, ...d }); continue; }
      const list = r.points ? r.points.unfilled : r.row ? r.row.gaps : []; if (list.some((u) => this.gapKey(d.assignmentId, u) === k)) out.push({ key: k, ...d }); }
    return out; }

  // ---- checking ---------------------------------------------------------------------------------------------------------------
  _currentResults({ trials = true } = {}) { const o = {}; for (const a of this.plan.list) { const r = this.results.get(a.id); if (r && r.ok && !staleness(a, this.E).stale && (trials || !r.trial)) o[a.id] = r; } return o; }
  // The independent check and the bookkeeping of this project. The committed design is checked by itself. Each trial is
  // checked apart, in the design it would be committed into: the committed results solved before it, the trials before it
  // and itself; against the kept (locked) plants solved after it, which it has to leave standing.
  verify() {
    const ctx = { out: this.out, palette: this.palette, plan: this.plan, obstacles: this.E.obstacles() }, cur = this._currentResults(), formal = Object.fromEntries(Object.entries(cur).filter(([, r]) => !r.trial)), ordered = this.plan.ordered(), trials = [];
    const V = verifyPlacement({ results: formal }, ctx), ids = new Set(), dup = [], all = [...this.results.values()].filter((r) => r.ok).flatMap((r) => r.plants);
    for (const a of ordered) { const r = cur[a.id]; if (!r || !r.trial) continue; const i = ordered.indexOf(a), world = { [a.id]: r }; for (const x of ordered.slice(0, i)) if (cur[x.id]) world[x.id] = cur[x.id];
      const T = verifyPlacement({ results: world }, ctx), idx = new DiscIndex(1), onKept = []; for (const q of r.plants) idx.add(q);
      for (const x of ordered.slice(i + 1)) { const rx = cur[x.id]; if (!rx) continue; for (const q of rx.plants) if (this.locks.has(q.id)) idx.near(q.x, q.y, q.radiusM + idx.maxR + 3, (d, dist) => { if (dist < requiredDistance(q, d) - STORE_TOL) onKept.push({ kept: q.id, trialPlant: d.id }); }); }
      trials.push({ assignmentId: a.id, ok: T.ok && !onKept.length, plants: r.plants.length, failed: T.checks.filter((c) => !c.ok).map((c) => ({ id: c.id, title: c.title, failureCount: c.failureCount })), onKeptPlants: onKept }); }
    for (const q of all) { if (ids.has(q.id)) dup.push(q.id); ids.add(q.id); } const lost = [...this.locks].filter((id) => !ids.has(id)), flag = all.filter((q) => !!q.locked !== this.locks.has(q.id)).map((q) => q.id), orphan = [...this.results.keys()].filter((id) => !this.plan.get(id));
    const book = { ok: !dup.length && !lost.length && !flag.length && !orphan.length, duplicateIds: dup, locksWithoutPlant: lost, lockFlagDiffers: flag, resultsWithoutAssignment: orphan };
    return { ...V, ok: V.ok && book.ok && trials.every((t) => t.ok), book, trials };
  }
  // how the area fill of one assignment ended, read from its result (fillReportOf). null for a pattern, a row, or no result
  fillReport(id) { const a = this.plan.get(id), r = this.results.get(id); return a && a.pattern === 'area_fill' ? fillReportOf(r) : null; }

  // ---- schedule: counted from the plants that stand, never from a swatch --------------------------------------------------------
  schedule() {
    const rows = [], species = new Map(), trials = [], blocked = [], stale = []; let areaM2 = 0, rowM = 0, plants = 0, unknown = 0;
    for (const a of this.plan.list) { const r = this.results.get(a.id), st = this.stateOf(a.id), base = { assignmentId: a.id, target: this.targetLabel(a), bedIds: a.bedIds, mixId: a.mixId, mix: a.mixName, pattern: a.pattern, arrangement: isSingle(a) ? 'One plant, set by hand' : ARRANGEMENT_NAME[a.pattern], ...(isSingle(a) ? { single: true } : {}), areaM2: a.pattern === 'row' ? null : a.areaM2, lengthM: a.pattern === 'row' ? a.line.lengthM : null, state: st.state };
      if (st.state === 'stale') { stale.push({ ...base, plants: st.plants, reasons: st.reasons }); rows.push({ ...base, placed: null, unknown: null }); continue; }
      if (st.state === 'blocked' || st.state === 'provisional' || st.state === 'unsolved') { blocked.push({ ...base, code: st.code || null, reasons: st.reasons || [] }); rows.push({ ...base, placed: null, unknown: null }); continue; }
      const n = r.plants.length, u = r.plants.filter((q) => q.fit === 'unknown').length, row = { ...base, placed: n, unknown: u, trial: !!r.trial, ...(this.keptGaps(a.id).length ? { keptGaps: this.keptGaps(a.id).filter((d) => d.kind === 'position').length, fillAccepted: this.keptGaps(a.id).some((d) => d.kind === 'fill') } : {}), ...(r.points ? { emptyPoints: r.points.unfilled.length, candidatePoints: r.points.candidates, emptyByReason: r.points.unfilledByReason } : {}), ...(r.row ? { remainderM: r.row.remainderM, gaps: r.row.gaps.length } : {}), ...(r.stopped ? { stopped: r.stopped.reason } : {}), ...(r.area ? { openCentresM2: r.area.unresolved.openCentresM2 } : {}), ...(a.pattern === 'area_fill' && fillReportOf(r) ? { fill: (({ end, endedEarly, underfilled, flags, summary, lines, ground, shares }) => ({ end, endedEarly, underfilled, sharesOff: shares.off, maxDeviation: shares.maxDeviation, flags, summary, lines, openShare: ground.openShare, noPlantFitsShare: ground.noPlantFitsShare, coverShare: ground.coverShare }))(fillReportOf(r)) } : {}) }; rows.push(row);
      if (r.trial) { trials.push({ ...row, impact: this.trialImpact(a.id), provisional: r.provisional || [], byPlant: r.counts.byMember.map((b) => ({ plantId: b.plantId, name: b.name, count: b.count })) }); continue; }   // a trial is shown apart and counted in no total
      if (a.pattern === 'row') rowM += a.line.lengthM; else areaM2 += a.areaM2; plants += n; unknown += u;
      for (const q of r.plants) { let s = species.get(q.plantId); if (!s) species.set(q.plantId, s = { plantId: q.plantId, name: q.name, quantity: 0, unknown: 0, radii: new Set(), mixes: new Map(), assignments: new Set() }); s.quantity++; if (q.fit === 'unknown') s.unknown++; s.radii.add(q.radiusM); s.mixes.set(q.mixId, a.mixName); s.assignments.add(a.id); } }
    const sp = [...species.values()].map((s) => ({ plantId: s.plantId, name: s.name, quantity: s.quantity, unknown: s.unknown, radiiM: [...s.radii].sort((x, y) => x - y), mixes: [...s.mixes.values()], mixIds: [...s.mixes.keys()], assignments: [...s.assignments] })).sort((x, y) => y.quantity - x.quantity || String(x.name).localeCompare(String(y.name)));
    return { plants, species: sp.length, unknown, areaM2: r4(areaM2), rowLengthM: r4(rowM), bySpecies: sp, assignments: rows, trials, blocked, stale,
      note: 'Counted from the plants of the current placement results by plant id. A plant used by several mixes is one line. The assigned area is the ground the fills hold (no ground twice); a row has a length, not an area. Trials, blocked and stale assignments are listed apart and are in no total; a trial changes no plant and no count of the committed design. For an area fill, `fill` says how it ended (capacity, or early because of the conditions), whether it is clearly underfilled and whether its shares are off the mix. A placement snapshot: not a confirmation of establishment or performance.' };
  }
  csv(names = null) {
    const S = this.schedule(), cell = (v) => { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, L = [], nm = (id, fb) => (names && names(id)) || { common: fb, latin: '' };
    L.push(['Plant', 'Scientific name', 'Plant id', 'Mixes', 'Radius (m)', 'Quantity', 'Fit unknown'].join(','));
    for (const s of S.bySpecies) { const n = nm(s.plantId, s.name); L.push([n.common || s.name, n.latin || '', s.plantId, s.mixes.join(' / '), s.radiiM.join(' / '), s.quantity, s.unknown].map(cell).join(',')); }
    L.push(['Total', '', '', '', '', S.plants, S.unknown].join(',')); L.push('');
    L.push(['Target', 'Mix', 'Arrangement', 'Area (m2)', 'Row length (m)', 'Placed', 'Fit unknown', 'State', 'Note'].join(','));
    for (const r of S.assignments) L.push([r.target, r.mix, r.arrangement, r.areaM2 ?? '', r.lengthM ?? '', r.placed ?? '', r.unknown ?? '', r.trial ? 'trial (not in totals)' : r.state, r.emptyPoints ? `${r.emptyPoints} of ${r.candidatePoints} points empty${r.keptGaps ? ` (${r.keptGaps} kept as gaps by the designer)` : ''}` : r.remainderM !== undefined ? `${r.remainderM} m of the line left` : r.fill ? r.fill.summary : r.stopped || ''].map(cell).join(','));
    return L.join('\n') + '\n';
  }

  // ---- the Composition file: assignments, the plants as placed, locks ------------------------------------------------------------
  export() {
    return { ...COMPOSITION_DOC, savedAt: this.now(), engine: `${PLACEMENT_ENGINE.name}@${PLACEMENT_ENGINE.version}`, siteId: (this.out.site && (this.out.site.id || this.out.site.siteId)) || null,
      fingerprints: { spatial: clone(this.out.downstream.fingerprint), knowledge: this.palette.knowledgeRevision || null, mixes: Object.fromEntries((this.palette.palette || []).map((id) => [id, ((this.palette.mixes || []).find((m) => m.id === id) || {}).revision ?? null])) },
      seq: this.plan.seq, assignments: clone(this.plan.list), results: Object.fromEntries([...this.results].map(([k, v]) => [k, clone(v)])), locks: [...this.locks].sort(), decisions: [...this.decisions.values()].map((d) => clone(d)),
      note: 'Assignments (which saved mix on which real geometry, with seed and options), the placement result of each as it was computed (every plant with its coordinates in metres, its fit state, trial state), and the plants that are locked. Reading this file places nothing again: positions are restored as they are. What it was made against is in fingerprints; where that has moved, an assignment is shown stale until it is re-checked.' };
  }
  static check(doc) {
    const errors = []; if (!doc || doc.schema !== COMPOSITION_DOC.schema) return ['this is not a Composition file']; if (String(doc.schemaVersion).split('.')[0] !== COMPOSITION_DOC.schemaVersion.split('.')[0]) errors.push(`version ${doc.schemaVersion} cannot be read (this page reads ${COMPOSITION_DOC.schemaVersion})`);
    if (!Array.isArray(doc.assignments) || typeof doc.results !== 'object' || !doc.results || !Array.isArray(doc.locks)) { errors.push('assignments, results or locks are missing'); return errors; }
    const ids = new Set(); for (const a of doc.assignments) { if (!a || !a.id || !a.mixId || !a.pattern || !a.fingerprint || !Array.isArray(a.bedIds)) { errors.push('an assignment is incomplete'); continue; } if (ids.has(a.id)) errors.push(`assignment ${a.id} twice`); ids.add(a.id); }
    const pids = new Set(); for (const [k, r] of Object.entries(doc.results)) { if (!ids.has(k)) errors.push(`a result for ${k}, which is not an assignment`); if (!r || r.assignmentId !== k || !Array.isArray(r.plants)) { errors.push(`the result of ${k} is not a placement result`); continue; }
      for (const q of r.plants) { if (!q || ![q.x, q.y, q.radiusM].every(Number.isFinite) || !q.id) { errors.push(`a plant of ${k} has no position`); break; } if (pids.has(q.id)) { errors.push(`plant ${q.id} twice`); break; } if (q.assignmentId !== k) { errors.push(`plant ${q.id} names another assignment`); break; } pids.add(q.id); } }
    for (const id of doc.locks) if (!pids.has(id)) { errors.push(`a lock on ${id}, which is not a plant of this file`); break; }
    return errors;
  }
  // restore a file as it is: no plant is placed again. -> { assignments, plants, stale }
  import(doc, { undoable = true } = {}) {
    const errors = CompositionProject.check(doc); if (errors.length) throw new PlaceError('BAD_FILE', errors[0], { errors });
    const put = () => { this.plan.list = clone(doc.assignments); this.plan.seq = Math.max(doc.seq || 0, ...doc.assignments.map((a) => Number(String(a.id).split('.')[1]) || 0)); this.results = new Map(Object.entries(clone(doc.results))); this.locks = new Set(doc.locks); this.decisions = new Map((Array.isArray(doc.decisions) ? doc.decisions : []).filter((d) => d && d.assignmentId).map((d) => [d.kind === 'fill' ? `${d.assignmentId}|fill` : `${d.assignmentId}|${Number(d.x).toFixed(2)},${Number(d.y).toFixed(2)}`, clone(d)])); return { assignments: this.plan.list.length, plants: this.plants().length, stale: this.stale().length }; };
    if (undoable) return this._do('open a composition', put); const r = put(); this.undoStack.length = 0; this.redoStack.length = 0; this.rev++; return r;
  }
}
// the ground a whole-bed, zone or class target would take, for a preview before it is applied (nothing is recorded)
export function targetPreview(out, target) { const T = resolveTarget(out, target); return { ...T, parts: T.mp.length }; }
export { toMP as geometryToMP };
