// Phase 04 · Placement Engine · an INDEPENDENT check of placement results against the real geometry.
//
// Written apart from the solvers on purpose. It uses the workspace's own geometry functions (src/design/geomops.js,
// src/lib/geom.js) instead of the solvers' (src/place/geometry.js), reads sizes and conditions from the palette file itself
// instead of from the reader's input, finds the fragment of a plant by searching the fragments instead of the index, and
// compares every pair of plants directly instead of through buckets. Slow and plain: a result that passes here was not
// passed by the code that produced it.
//
//   V01 identity      ids are unique; every plant names an assignment, a member of its mix and that member's plant
//   V02 inside        every plant lies inside the geometry of its assignment (its region, or on its line inside one bed part)
//   V03 edge          the distance to the outline is what the edge rule and the buffer ask
//   V04 spacing       inside one assignment (area fill, row), every pair keeps the contract's centre distance
//   V05 neighbours    between assignments, every pair keeps it too
//   V06 obstacles     no plant on an existing trunk or a kept element
//   V07 environment   no plant where it is known not to fit; "supported" and "unknown" are what the fragment says
//   V08 sizes         radius and height are the mix's, not a drawing's
//   V09 counts        counts and shares in the result are those of the plants in it
//   V10 no double     fills hold disjoint ground; no two plants at one position; a plant belongs to one assignment
//   V11 current       every result was made for the design, the knowledge and the mix revision that are current
//   V12 coordinates   finite numbers, inside a bed of the design
import { pointInMP, intersection, areaMP, toMP } from '../design/geomops.js';
import { segDist } from '../lib/geom.js';
import { evalFragment } from '../mix/niche.js';
import { staleness } from './assignment.js';

const TOL = 1e-6, DT = 2e-4;   // DT: 0.2 mm on distances, because coordinates are stored to 0.1 mm
const outlineDist = (mp, x, y) => { let d = Infinity; for (const p of mp) for (const ring of p) for (let i = 0; i < ring.length - 1; i++) { const v = segDist(x, y, ring[i][0], ring[i][1], ring[i + 1][0], ring[i + 1][1]); if (v < d) d = v; } return d; };
const lineDist = (pts, x, y) => { let d = Infinity; for (let i = 0; i < pts.length - 1; i++) { const v = segDist(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); if (v < d) d = v; } return d; };

export function verifyPlacement({ results }, { out, palette, plan, obstacles = { discs: [], polygons: [] } }) {
  const R = Object.values(results || {}).filter((r) => r && r.ok), all = R.flatMap((r) => r.plants), checks = [], C = (id, title, checked, failures, note = null) => checks.push({ id, title, ok: failures.length === 0, checked, failures: failures.slice(0, 12), failureCount: failures.length, ...(note ? { note } : {}) });
  const asg = new Map(plan.list.map((a) => [a.id, a])), mixOf = (id) => (palette.mixes || []).find((m) => m.id === id), memberOf = (q) => { const m = mixOf(q.mixId); return m ? m.members.find((x) => x.id === q.memberId) : null; };
  const gap = (q) => { const m = memberOf(q); if (!m || !m.spacing || typeof m.radiusM !== 'number') return 0; return m.spacing.kind === 'edge_gap_m' ? m.spacing.valueM : m.spacing.valueM - 2 * m.radiusM; }, full = (a, b) => a.radiusM + b.radiusM + Math.max(gap(a), gap(b));
  // rule L-1, written out again here on purpose (this file re-reads the result without the solver's code): the layer of a plant
  // from the growth form the palette records and the member's height; a lower plant may stand under a crown clear of the trunk
  const forms = palette.plantForms || {}, lay = new Map(), layerOfQ = (q) => { if (lay.has(q.id)) return lay.get(q.id); const m = memberOf(q), gf = String(forms[q.plantId] || '').toLowerCase(), h = typeof q.heightM === 'number' ? q.heightM : null; let L = null;
    if (gf === 'tree') L = 0; else if (gf === 'shrub') L = h !== null && h <= 0.3 ? 3 : 1; else if (gf === 'vine') L = 3; else if (gf) L = h !== null && h <= 0.12 ? 3 : 2;
    const lr = m ? (m.nicheRules || []).find((r) => r.field === 'light' && Array.isArray(r.value)) : null, sunOnly = !!lr && ![...lr.value, ...(lr.disputed || [])].some((c) => c !== 'full_sun'); const v = { L, sunOnly }; lay.set(q.id, v); return v; };
  const need = (a, b) => { const f = full(a, b), A = layerOfQ(a), B = layerOfQ(b); if (A.L === null || B.L === null || A.L === B.L) return f; const [up, lo, U, Lo] = A.L < B.L ? [a, b, A, B] : [b, a, B, A];
    if (U.L === 0) { if (Lo.sunOnly) return f; if (typeof up.heightM === 'number' && typeof lo.heightM === 'number' && lo.heightM > 0.5 * up.heightM) return f; return Math.min(f, Math.max(0.5, 0.15 * up.radiusM) + lo.radiusM); }
    if (U.L === 1 && Lo.L === 3) return Math.min(f, 0.5 * up.radiusM + lo.radiusM); return f; };
  const beds = out.beds.map((b) => ({ id: b.bedId, mp: toMP(b.geometry) })), ruleOf = new Map(R.map((r) => [r.assignmentId, r.inputs.rulesUsed]));
  // V01
  { const f = [], seen = new Set(); for (const q of all) { if (seen.has(q.id)) f.push({ id: q.id, why: 'id twice' }); seen.add(q.id); const a = asg.get(q.assignmentId), m = memberOf(q); if (!a) f.push({ id: q.id, why: 'no such assignment' }); else if (a.mixId !== q.mixId) f.push({ id: q.id, why: 'mix differs from its assignment' }); if (!m) f.push({ id: q.id, why: 'no such member in the mix' }); else if (m.plantId !== q.plantId) f.push({ id: q.id, why: 'plant differs from its member' }); } C('V01', 'identity', all.length, f); }
  // V02 · V03 · V12
  { const f2 = [], f3 = [], f12 = [];
    for (const q of all) { const a = asg.get(q.assignmentId), rules = ruleOf.get(q.assignmentId) || {}; if (!a) continue;
      if (![q.x, q.y, q.radiusM].every(Number.isFinite)) { f12.push({ id: q.id, why: 'not a finite number' }); continue; }
      const bed = beds.find((b) => pointInMP(b.mp, q.x, q.y)); if (!bed) f12.push({ id: q.id, why: 'in no bed of the design' }); else if (bed.id !== q.bedId) f12.push({ id: q.id, why: `says ${q.bedId}, lies in ${bed.id}` });
      if (a.pattern === 'row') { const b = beds.find((x) => x.id === a.line.bedId), part = b ? [b.mp[a.line.part]] : []; if (lineDist(a.line.coordinates, q.x, q.y) > 2e-4) f2.push({ id: q.id, why: 'not on its line' }); else if (!pointInMP(part, q.x, q.y)) f2.push({ id: q.id, why: 'outside the bed part of its line' }); }
      else { if (!pointInMP(a.region, q.x, q.y)) { f2.push({ id: q.id, why: 'outside the region of its assignment' }); continue; }
        // the edge rule is about the PHYSICAL outline: the bed or beds the assignment lies in, not the internal line of a zone or a drawn region
        const phys = a.bedIds.flatMap((id) => (beds.find((b) => b.id === id) || { mp: [] }).mp), d = outlineDist(phys, q.x, q.y), want = (rules.bufferM || 0) + (rules.edgeRule === 'radius_inside' ? q.radiusM : 0); if (!pointInMP(phys, q.x, q.y)) f3.push({ id: q.id, why: 'outside the bed of its assignment' }); else if (d < want - DT) f3.push({ id: q.id, distanceM: d, neededM: want }); } }
    C('V02', 'inside the geometry of its assignment', all.length, f2); C('V03', 'edge rule and buffer, against the physical outline of the bed', all.filter((q) => asg.get(q.assignmentId) && asg.get(q.assignmentId).pattern !== 'row').length, f3, 'the centre of a plant lies inside its assignment (V02); its crown may reach over an internal line. A row is set on its line (centre inside); how far its plants reach over the edge is in each result'); C('V12', 'coordinates', all.length, f12); }
  // V04 · V05 · V10 (positions)
  { const f4 = [], f5 = [], f10 = []; let pairs4 = 0, pairs5 = 0, patternOverlaps = 0;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], dx = a.x - b.x, dy = a.y - b.y; if (Math.abs(dx) > 40 || Math.abs(dy) > 40) continue; const d = Math.hypot(dx, dy);
      if (d < TOL) f10.push({ a: a.id, b: b.id, why: 'two plants at one position' });
      if (a.assignmentId === b.assignmentId) { const A = asg.get(a.assignmentId); if (!A) continue; if (A.pattern === 'points') { if (d < a.radiusM + b.radiusM - DT) patternOverlaps++; continue; }
        const w = (ruleOf.get(a.assignmentId) || {}).widening || 1, n = need(a, b) * (A.pattern === 'area_fill' ? w : 1); pairs4++; if (d < n - DT) f4.push({ a: a.id, b: b.id, distanceM: d, neededM: n }); }
      else { const n = need(a, b); pairs5++; if (d < n - DT) f5.push({ a: a.id, b: b.id, distanceM: d, neededM: n }); } }
    C('V04', 'spacing inside one assignment (area fill, row)', pairs4, f4, patternOverlaps ? `${patternOverlaps} overlapping pair(s) inside point patterns: the points set those distances, and each result reports them` : 'the plants of a point pattern are not compared with each other: the points set those distances');
    C('V05', 'spacing between assignments', pairs5, f5);
    const fills = plan.list.filter((a) => a.pattern !== 'row'); for (let i = 0; i < fills.length; i++) for (let j = i + 1; j < fills.length; j++) { const s = areaMP(intersection(fills[i].region, fills[j].region)); if (s > 1e-4) f10.push({ a: fills[i].id, b: fills[j].id, why: `two fills share ${s} m²` }); }
    C('V10', 'no ground and no plant counted twice', all.length + fills.length, f10); }
  // V06
  { const f = []; for (const q of all) { const body = q.radiusM; for (const o of obstacles.discs) { const d = Math.hypot(o.x - q.x, o.y - q.y); if (d < o.radiusM + body - DT || d < TOL) f.push({ id: q.id, obstacle: o.id, distanceM: d }); } for (const fx of obstacles.polygons) { if (pointInMP(fx.mp, q.x, q.y)) f.push({ id: q.id, obstacle: fx.id, why: 'inside a kept element' }); else if (outlineDist(fx.mp, q.x, q.y) < body - DT) f.push({ id: q.id, obstacle: fx.id, why: 'its crown reaches onto a kept element' }); } } C('V06', 'existing trunks and kept elements, kept clear by the whole plant', all.length * (obstacles.discs.length + obstacles.polygons.length), f); }
  // V07 · V08
  { const f7 = [], f8 = [], byBed = new Map(); let onEdge = 0; for (const fr of out.fragments) (byBed.get(fr.bedId) || byBed.set(fr.bedId, []).get(fr.bedId)).push(fr);
    for (const q of all) { const m = memberOf(q); if (!m) continue;
      // the workspace's point test counts a point within 1 mm of an outline as on it, so a plant next to the line between two cells
      // is found in both: the fragment it names must be one of those, and it is that fragment's conditions that are compared
      const hits = (byBed.get(q.bedId) || []).filter((x) => pointInMP(toMP(x.geometry), q.x, q.y)), fr = hits.find((x) => x.fragmentId === q.fragmentId);
      if (!hits.length) { f7.push({ id: q.id, why: 'in no fragment of its bed' }); continue; } if (!fr) { f7.push({ id: q.id, why: `says ${q.fragmentId}, lies in ${hits.map((x) => x.fragmentId).join(' / ')}` }); continue; } if (hits.length > 1) onEdge++;
      { const st = evalFragment(m.nicheRules || [], fr.conditions || {}).combined; if (st === 'not_supported') f7.push({ id: q.id, why: 'placed where it is known not to fit', fragmentId: fr.fragmentId }); else if ((st === 'supported') !== (q.fit === 'supported')) f7.push({ id: q.id, why: `marked ${q.fit}, the fragment says ${st}` }); }
      if (m.radiusM !== q.radiusM) f8.push({ id: q.id, why: `radius ${q.radiusM}, the mix says ${m.radiusM}` }); if ((m.heightM ?? null) !== (q.heightM ?? null)) f8.push({ id: q.id, why: `height ${q.heightM}, the mix says ${m.heightM}` }); }
    C('V07', 'environment of the fragment each plant stands in', all.length, f7, onEdge ? `${onEdge} plant(s) stand within 1 mm of the line between two cells: each is compared with the cell it names` : null); C('V08', 'sizes are the mix\'s', all.length, f8); }
  // V09
  { const f = []; for (const r of R) { const n = r.plants.length; if (r.counts.total !== n) f.push({ id: r.assignmentId, why: `total ${r.counts.total}, plants ${n}` }); let sum = 0; for (const b of r.counts.byMember) { const real = r.plants.filter((q) => q.memberId === b.memberId).length; sum += real; if (real !== b.count) f.push({ id: r.assignmentId, memberId: b.memberId, why: `count ${b.count}, plants ${real}` }); if (n && Math.abs(real / n - b.achievedCountShare) > 6e-5) f.push({ id: r.assignmentId, memberId: b.memberId, why: 'achieved share is not count / total' }); } if (sum !== n) f.push({ id: r.assignmentId, why: 'a plant belongs to no member of the count' }); } C('V09', 'counts and shares', R.length, f); }
  // V11
  { const f = []; for (const r of R) { const a = asg.get(r.assignmentId); if (!a) { f.push({ id: r.assignmentId, why: 'its assignment is gone' }); continue; } const st = staleness(a, { out, palette }); if (st.stale) f.push({ id: a.id, why: st.reasons.join('; ') }); if (a.revision !== r.assignmentRevision) f.push({ id: a.id, why: `solved for revision ${r.assignmentRevision}, the assignment is at ${a.revision}` }); } C('V11', 'made for the current design, knowledge and mix', R.length, f); }
  checks.sort((a, b) => a.id.localeCompare(b.id));
  return { ok: checks.every((c) => c.ok), plants: all.length, results: R.length, checks, tolerance: '0.2 mm on distances (coordinates are stored to 0.1 mm)', note: 'geometry, spacing, counts and recorded conditions. Not checked, because nothing here can know it: establishment, growth, competition, maintenance, anything below ground.' };
}
