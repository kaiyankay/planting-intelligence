// Phase 03.1 R1 · what a mix says about ITSELF: its roles, which of them it requires, what kind of space it is placed on.
//
// A mix is complete when the roles IT declares as required have members. No template decides that from outside: the four
// role structures of the course deck are composition knowledge to draw on, and a mix may use one, combine several, rename
// roles or invent its own. A role nobody declared required is optional: leaving it empty is a remark, not a defect.
import { isNum, slug, uniq } from './util.js';

export const SPATIAL_INPUTS = { area_fill: 'area', row: 'line', points: 'points', custom: 'unknown', unknown: 'unknown' };
export const SPATIAL_INPUT_NOTE = {
  area: 'placed by filling an area: the scope\'s bed × cell fragments are the spatial input, and site fit is read as area',
  line: 'placed along a line: the spatial input is a centre line that Phase 04 will hold. No line exists yet; the area figures of the scope describe the beds the line would run through, they are NOT a fit of the row',
  points: 'placed on given points: the spatial input is a point set that Phase 04 will hold. No points exist yet; area figures describe the beds, not the points',
  unknown: 'no reader for this pattern',
};
// A mix that names no arrangement (contract 0.4.0) is checked against the area of its scope: that is what its site fit reads.
// How it is set out (area, pattern, row) is chosen where it is placed, and says nothing here.
export const spatialInputOf = (pattern) => (pattern === null || pattern === undefined ? 'area' : SPATIAL_INPUTS[pattern] || 'unknown');
export const roleKey = (m) => m.roleId || slug(m.role || '');

// The role list of a mix. A mix made before R1 (or by hand, member by member) declares none: then every role its members
// name is one of its roles, and all of them are required, because that is all the mix says about itself.
export function rolesOf(mix) {
  if (Array.isArray(mix.roles) && mix.roles.length) return mix.roles;
  return uniq((mix.members || []).map(roleKey)).map((id) => { const m = mix.members.find((x) => roleKey(x) === id); return { id, name: m.role, required: true, declared: false }; });
}
// -> { status: complete | incomplete, requiredOpen, optionalOpen, filled, undeclared }
export function completeness(mix) {
  const roles = rolesOf(mix), has = (r) => (mix.members || []).some((m) => roleKey(m) === r.id || m.role === r.name), anyOf = mix.requiredAnyOf || [];
  const requiredOpen = roles.filter((r) => r.required && !has(r)).map((r) => ({ roleId: r.id, name: r.name, reason: r.openReason || 'no member holds this required role', lacks: r.lacks || [] }));
  for (const group of anyOf) if (!group.some((id) => { const r = roles.find((x) => x.id === id); return r && has(r); })) requiredOpen.push({ roleId: group.join('|'), name: group.map((id) => (roles.find((x) => x.id === id) || { name: id }).name).join(' or '), reason: 'the mix requires at least one of these roles and none has a member', lacks: [] });
  const optionalOpen = roles.filter((r) => !r.required && !has(r) && !anyOf.some((g) => g.includes(r.id))).map((r) => ({ roleId: r.id, name: r.name, reason: r.openReason || 'optional role without a member', lacks: r.lacks || [] }));
  const undeclared = uniq((mix.members || []).filter((m) => !roles.some((r) => r.id === roleKey(m) || r.name === m.role)).map((m) => m.role));
  return { status: requiredOpen.length ? 'incomplete' : 'complete', basis: Array.isArray(mix.roles) && mix.roles.length ? 'the roles this mix declares' : 'the roles its members name (none declared)', requiredOpen, optionalOpen, filled: roles.filter(has).map((r) => r.id), required: roles.filter((r) => r.required).map((r) => r.id), undeclared,
    note: 'complete means: every role THIS mix requires has a member. It is not a comparison with any template and says nothing about site fit.' };
}
// does a member count as present for proportions: a positive count, or a cover share still waiting for a radius
export const hasShare = (m) => (isNum(m.weight) && m.weight > 0) || (m.weight === null && m.proportion && m.proportion.intent === 'cover' && m.proportion.value > 0);

// ---- R2 (contract 0.3.0) · ARRANGEMENT: how a mix is meant to be set out. A property of the MIX, never of one plant. ----------
// Three arrangements have a reader: area_fill, points (a regular point pattern) and row (along a centreline). "custom" and
// "unknown" are kept as they are and reported as unsupported; nothing turns them into one of the three.
//
// Two things are kept apart:
//   the RULES of the mix   what the mix itself must say: sizes, spacing, and for several plants on a line or on a point
//                          pattern, their ORDER (placementRules.memberOrder). A mix can be complete in its rules and saved.
//   the GEOMETRY           where it goes: an area, a centreline, a set of points. It belongs to one application of the mix on
//                          the site (Phase 04, "assignment") and is never written into the reusable mix.
export const ARRANGEMENTS = ['area_fill', 'points', 'row'];
export const ARRANGEMENT_LABEL = { area_fill: 'Area fill', points: 'Pattern fill', row: 'Linear planting' };
export const ARRANGEMENT_INPUT = { area_fill: 'Choose a planting area', points: 'Choose area and point pattern', row: 'Choose or draw a centreline' };
export const ARRANGEMENT_GEOMETRY = {
  area_fill: 'a bed, a zone of one, or a clipped part of a bed, chosen in Composition',
  points: 'candidate points inside a chosen area: generated there from the grid of this mix (placementRules.pointPattern), or supplied there',
  row: 'a centreline drawn or chosen in Composition, wholly inside one connected part of a bed',
};
export const MEMBER_ORDER_KINDS = ['proportional_sequence', 'explicit'];
export const POINT_LAYOUTS = ['square', 'triangular'];
export const arrangementLabel = (pattern) => ARRANGEMENT_LABEL[pattern] || (pattern === 'custom' ? 'Custom arrangement · no reader' : pattern === null || pattern === undefined ? 'Area, pattern or row · chosen in Composition' : 'Arrangement not set');
// ---- R3.1 (contract 0.4.0) · the PLACEMENT KIND belongs to one application of a mix, not to the mix -------------------------
// A mix holds members, proportions, roles, sizes and spacing. Whether it is set out as an area fill, on a point pattern or
// along a row is said where it is placed (the assignment of Composition). placementRules.pattern is optional: where an older
// mix has one it is kept as its HISTORICAL PREFERENCE (a suggestion for Composition) and is no longer a rule of the mix.
export const PLACEMENT_KINDS = ARRANGEMENTS;
const KIND_ALIASES = { area: 'area_fill', area_fill: 'area_fill', fill: 'area_fill', points: 'points', pattern: 'points', point_pattern: 'points', row: 'row', line: 'row', linear: 'row' };
// 'area' | 'pattern' | 'row' and their engine names -> 'area_fill' | 'points' | 'row'; anything else -> null. Never a default.
export const normKind = (k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(KIND_ALIASES, k) ? KIND_ALIASES[k] : null);
// the kind an older mix suggests, or null: a suggestion for the screen, never applied without being chosen
export const preferredKind = (mix) => { const p = mix && mix.placementRules ? mix.placementRules.pattern : null; return ARRANGEMENTS.includes(p) ? p : null; };
// The order of several members along a line or over a point pattern, as the mix states it; null = not stated.
//   proportional_sequence   one position after the other, each member as often as its target share of the count, spread evenly
//   explicit                a repeating unit of member ids given by the designer, e.g. [m1, m1, m2]
export function memberOrderOf(mix) {
  const o = mix.placementRules && mix.placementRules.memberOrder; if (!o || !MEMBER_ORDER_KINDS.includes(o.kind)) return null;
  if (o.kind === 'explicit') { const ids = new Set((mix.members || []).map((m) => m.id)), unit = (o.memberIds || []).filter((id) => ids.has(id)); return unit.length ? { kind: 'explicit', memberIds: unit, dropped: (o.memberIds || []).filter((id) => !ids.has(id)) } : null; }
  return { kind: 'proportional_sequence' };
}
// What the arrangement of a mix still needs. -> { pattern, label, supported, spatialInput, ruleBlockers[], atAssignment, notes[] }
// ruleBlockers are about the mix itself; atAssignment is the geometry Composition supplies. Nothing here is a default.
// R3.1: with `kind` (the kind of ONE application) the needs are those of that kind whatever the mix prefers, and an order or a
// grid the mix does not state is no blocker of the mix: `atPlacement` lists what the application supplies or the reader derives.
// A mix that names no arrangement needs nothing here: its kind is chosen in Composition.
export function arrangementNeeds(mix, kind = null) {
  const P = mix.placementRules || {}, pattern = kind || P.pattern, supported = ARRANGEMENTS.includes(pattern), active = (mix.members || []).filter(hasShare), ruleBlockers = [], notes = [];
  if (!kind && (pattern === null || pattern === undefined)) return { pattern: null, label: arrangementLabel(null), supported: true, kindOpen: true, spatialInput: 'area', ruleBlockers, atAssignment: 'the kind (area, pattern or row) and its geometry are chosen in Composition', atPlacement: [], notes: ['this mix names no arrangement: area, pattern or row is chosen where it is placed'] };
  if (kind) { const atPlacement = [];
    if (pattern !== 'area_fill' && active.length > 1 && !memberOrderOf(mix)) atPlacement.push('memberOrder');
    if (pattern === 'points' && !(P.pointPattern && isNum(P.pointPattern.spacingM))) atPlacement.push('pointPattern');
    return { pattern, label: ARRANGEMENT_LABEL[pattern] || arrangementLabel(pattern), supported, spatialInput: SPATIAL_INPUTS[pattern] || 'unknown', ruleBlockers, atAssignment: ARRANGEMENT_GEOMETRY[pattern] || null, atPlacement, notes }; }
  if (!supported) return { pattern, label: arrangementLabel(pattern), supported: false, spatialInput: 'unknown', ruleBlockers: [`arrangement "${pattern}" has no reader: choose Area fill, Pattern fill or Linear planting to place this mix`], atAssignment: null, notes };
  if (pattern !== 'area_fill' && active.length > 1 && !memberOrderOf(mix)) ruleBlockers.push(pattern === 'row' ? 'a line with several plants needs their order along the line (placementRules.memberOrder)' : 'a point pattern with several plants needs their order over the points (placementRules.memberOrder)');
  if (pattern === 'points') { const g = P.pointPattern; if (!g || !isNum(g.spacingM)) notes.push('no grid is set in this mix: its points must be supplied in Composition'); else notes.push(`${g.layout} grid, ${g.spacingM} m between points; direction and position are chosen where the mix is applied`); }
  if (pattern === 'points') notes.push('the spacing of a single plant has no effect on a point pattern: the points set the distances');
  return { pattern, label: ARRANGEMENT_LABEL[pattern], supported: true, spatialInput: SPATIAL_INPUTS[pattern], ruleBlockers, atAssignment: ARRANGEMENT_GEOMETRY[pattern], notes };
}
// n positions shared out among weighted keys and spread evenly: the deterministic sequence behind proportional_sequence.
// shares: [{ key, share }] (any positive numbers). Counts by largest remainder; order by lowest "next due" position.
export function proportionalSequence(shares, n) {
  const S = shares.filter((s) => isNum(s.share) && s.share > 0), tot = S.reduce((a, s) => a + s.share, 0); if (!S.length || !(n > 0)) return [];
  const want = S.map((s) => (s.share / tot) * n), cnt = want.map(Math.floor); let left = n - cnt.reduce((a, b) => a + b, 0);
  want.map((v, i) => [v - cnt[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left > 0) { cnt[i]++; left--; } });
  const used = cnt.map(() => 0), out = [];
  for (let k = 0; k < n; k++) { let best = -1, bv = Infinity; for (let i = 0; i < S.length; i++) { if (used[i] >= cnt[i]) continue; const due = (used[i] + 0.5) / cnt[i]; if (due < bv - 1e-12) { bv = due; best = i; } } out.push(S[best].key); used[best]++; }
  return out;
}
