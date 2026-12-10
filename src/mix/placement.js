// Phase 03.1 · the reader a placement step (Phase 04) will use: from a saved mix to placement-ready input, or to a list of
// what is missing. A minimal consumer that proves the contract can be read without a model and without guessing.
//
// R1: the reader answers with one of three states (concept · provisional · validated_input) and names the SPATIAL INPUT a
// pattern needs: an area fill reads the bed × cell fragments of the scope; a row reads a line and a point pattern reads
// points, and neither exists before Phase 04. For those two the area figures that travel along describe the beds, never the
// row. It still reads palette files of contract 0.1.
//
// It places NOTHING. No plant position, no count, no cover figure comes out of here: those need real geometry, real
// constraints and a placement algorithm (Phase 04). What comes out is the palette object in the terms a placement step works
// with, in metres, with every choice traceable to a claim, a user choice or a stated design assumption.
//
// Reference for the vocabulary: the public documentation of Land Kit's planting components (a plant has a radius, a height,
// a self spacing measured between boundaries, a cluster radius and a relative weight in a recipe; an area fill takes a
// packing ratio; a row takes a curve; a point pattern ignores self spacing). This reader is an independent web adapter: it
// uses no code of that product, makes no claim about how it works inside, and takes no default value from it.
//
// Spacing, as defined by THIS contract (v0.1):
//   center_to_center_m   distance between the centres of two plants of the same member
//   edge_gap_m           distance between their boundaries (operational radius circles)
//   same member          centre distance = 2 r + edge gap                edge gap = centre distance - 2 r
//   two different members   centre distance = rA + rB + max(edge gap of A, edge gap of B)        (a design decision of v0.1)
//   A negative edge gap means the member's own plants overlap by design: allowed, and reported.
import { MixError, isNum, r4, sum } from './util.js';
import { hasShare, spatialInputOf, SPATIAL_INPUT_NOTE, arrangementNeeds, memberOrderOf, ARRANGEMENT_LABEL, normKind, preferredKind, MEMBER_ORDER_KINDS, POINT_LAYOUTS } from './shape.js';
import { UNCONFIRMED_KINDS } from './member.js';

export const radiusFromSpread = (spreadM) => { if (!isNum(spreadM) || spreadM <= 0) throw new MixError('BAD_VALUE', 'a spread is a number of metres > 0'); return r4(spreadM / 2); };
export function edgeGapOf(m) {
  if (!m.spacing) return null; if (!isNum(m.radiusM)) return m.spacing.kind === 'edge_gap_m' ? m.spacing.valueM : null;
  return m.spacing.kind === 'edge_gap_m' ? m.spacing.valueM : r4(m.spacing.valueM - 2 * m.radiusM);
}
export function centerDistance(a, b = a) {
  if (!isNum(a.radiusM) || !isNum(b.radiusM)) throw new MixError('NOT_READY', 'centre distance needs the operational radius of both members');
  const ga = edgeGapOf(a), gb = edgeGapOf(b); if (ga === null || gb === null) throw new MixError('NOT_READY', 'centre distance needs the spacing of both members');
  return a === b || a.id === b.id ? r4(2 * a.radiusM + ga) : r4(a.radiusM + b.radiusM + Math.max(ga, gb));
}
// relative counts -> target shares of the count that add up to 1. Zero weights stay zero; nothing is invented for a missing one.
export function normalizeWeights(members) {
  for (const m of members) if (!isNum(m.weight) || m.weight < 0) throw new MixError('BAD_WEIGHT', m.weight === null ? `member ${m.id}: its count cannot be derived yet (a ground share without a radius)` : `member ${m.id}: a weight is a finite number >= 0`);
  const t = sum(members, (m) => m.weight); if (!(t > 0)) throw new MixError('BAD_WEIGHT', 'at least one weight must be positive');
  return members.map((m) => ({ memberId: m.id, weight: m.weight, share: m.weight / t }));
}

// readPlacementInput(paletteDoc, mixId, { spatialOutput, geometry }) -> { ready, blockers, warnings, input, rules, geometry }
// `ready` repeats the contract's rule for parameters; site fit travels along as information and blocks nothing here.
//
// R2 (contract 0.3.0), backward compatible: a row needs a centreline and a point pattern needs points, and neither belongs to
// the reusable mix. The placement step passes the geometry of ONE application of the mix:
//     geometry: { kind: 'line' | 'points' | 'area', ref: '<assignment id>' }
// With a matching kind the reader no longer blocks on the missing reference; the palette itself is not changed, and
// placementRules.geometryRef stays null. Without the option the reader answers exactly as it did in 0.2. The answer names
// its two halves: `rules` (what the mix itself still lacks) and `geometry` (what the application supplies).
//
// R3.1 (contract 0.4.0), backward compatible: the PLACEMENT KIND belongs to the application too. The placement step says
//     kind: 'area_fill' | 'points' | 'row'   ('area', 'pattern', 'line' are read as the same three)
// and the mix is read FOR THAT KIND from what it really holds (members, shares, radius, spacing), whatever arrangement an
// older mix prefers and also when it names none. What a kind needs beyond the mix comes from the application:
//     application: { memberOrder?, pointPattern?: { layout, spacingM }, pointsSupplied? }
//   order of several plants (row, pattern)   the application's · else the mix's own · else DERIVED: each as often as its share,
//                                            spread evenly (rule P-O1), reported as provisional
//   grid of a pattern                        the application's · else the mix's own · else DERIVED from the sizes the mix holds:
//                                            a square grid at the largest centre distance of its plants (rule P-G1), provisional;
//                                            a plant without a radius gives no grid: blocked (NO_LATTICE), no default is used
// Provisional means: the placement step may run it as an explicit TRIAL only, until the designer states the value at the
// application. Without `kind` the reader answers for the arrangement the mix names, exactly as in 0.3; a mix that names none
// is then not ready (NO_KIND) while its rules are still reported. `needs` lists the same in code form: [{ code, message }].
export function readPlacementInput(palette, mixId, { spatialOutput = null, geometry = null, kind = null, application = null } = {}) {
  const mix = (palette.mixes || []).find((m) => m.id === mixId); if (!mix) throw new MixError('NO_MIX', `no mix ${mixId} in this palette`);
  if (kind !== null && kind !== undefined) { const K = normKind(kind); if (!K) throw new MixError('BAD_KIND', `a placement kind is area, pattern or row; got "${kind}"`); return readMix(palette, mix, { pattern: K, mode: 'kind', spatialOutput, geometry, application: application || {} }); }
  const own = mix.placementRules.pattern; if (own === null || own === undefined) return readMix(palette, mix, { pattern: 'area_fill', mode: 'open', spatialOutput, geometry: null, application: {} });
  return readMix(palette, mix, { pattern: own, mode: 'legacy', spatialOutput, geometry, application: {} });
}
// can this mix be set out as `kind` (with the geometry an application would supply)?
// -> { kind, ready, state, trialOnly, blockers, provisional, derived, needs: [{ code, message }], preferred, arrangement: { memberOrder, pointPattern } }
// `arrangement` shows the order and the grid that would be used and where each comes from (mix · assignment · derived): a derived
// value becomes the designer's by stating it at the application (options.memberOrder, grid.spacingM / layout).
// A cheap question for the screen of Composition: it places nothing and changes nothing.
export function canPlaceAs(palette, mixId, kind, { spatialOutput = null, application = null } = {}) {
  const K = normKind(kind); if (!K) throw new MixError('BAD_KIND', `a placement kind is area, pattern or row; got "${kind}"`);
  const rd = readPlacementInput(palette, mixId, { spatialOutput, kind: K, geometry: { kind: spatialInputOf(K), ref: 'preview' }, application });
  return { kind: K, ready: rd.ready, state: rd.state, stateLabel: rd.stateLabel, trialOnly: rd.ready && rd.state === 'provisional', blockers: rd.blockers, provisional: rd.provisional, derived: rd.derived, needs: rd.needs, preferred: rd.preferredKind === K, arrangement: (rd.input || rd.draftInput).arrangement, note: rd.ready ? (rd.state === 'provisional' ? 'can be placed as a trial: some numbers are proposed or derived and not confirmed' : 'can be placed') : 'cannot be placed as this kind yet: see blockers' };
}
// mode: 'kind' (the application names the kind) · 'legacy' (the arrangement the mix names, as in 0.3) · 'open' (the mix names none and none was given)
function readMix(palette, mix, { pattern, mode, spatialOutput, geometry, application }) {
  const legacy = mode === 'legacy', open = mode === 'open', byKind = mode === 'kind';
  const blockers = [], warnings = [], needs = [], derived = [], P = mix.placementRules, active = mix.members.filter(hasShare), spatialInput = legacy ? P.spatialInput || spatialInputOf(pattern) : spatialInputOf(pattern);
  const N = (code, message, extra = {}) => { needs.push({ code, message, ...extra }); return message; };
  if (mix.validation && mix.validation.readiness === 'stale') blockers.push(N('STALE_MIX', 'the mix is stale: the design or the knowledge changed after it was validated; re-check it first'));
  if (mix.weightBasis !== 'relative_count') blockers.push('unknown weight basis ' + mix.weightBasis);
  if (!active.length) blockers.push(N('NO_MEMBER', 'no member with a positive weight'));
  if (legacy && (pattern === 'custom' || pattern === 'unknown' || !['area_fill', 'row', 'points'].includes(pattern))) blockers.push(N('NO_READER', `pattern "${pattern}" has no reader`));
  const geomBlockers = [], supplied = !open && !!(geometry && geometry.kind === spatialInput && geometry.ref);
  if (open) geomBlockers.push(N('NO_KIND', 'no placement kind: this mix names none, and none was given. Area, pattern or row is chosen where the mix is placed (Composition); none is assumed.'));
  else { if (geometry && !supplied) geomBlockers.push(`the geometry supplied is ${geometry.kind ? 'a ' + geometry.kind : 'unnamed'}; this arrangement needs ${spatialInput === 'line' ? 'a line' : spatialInput === 'points' ? 'points' : 'an ' + spatialInput}`);
    if ((pattern === 'row' || pattern === 'points') && !(legacy && P.geometryRef) && !supplied) geomBlockers.push(N(pattern === 'row' ? 'NO_LINE' : 'NO_POINTS', pattern === 'row' ? 'a row without a centre line cannot be placed' : 'a point pattern without points cannot be placed')); }
  blockers.push(...geomBlockers);
  const need = legacy ? arrangementNeeds(mix) : open ? arrangementNeeds(mix) : arrangementNeeds(mix, pattern); if (legacy && need.supported) for (const b of need.ruleBlockers) blockers.push(N('NO_ORDER', b));
  // the order of several plants and the grid of a pattern: the mix's own, the application's, or derived from what the mix holds
  let order = memberOrderOf(mix), orderBasis = (P.basis || {}).memberOrder || null, orderSource = order ? 'mix' : null;
  let grid = P.pointPattern && isNum(P.pointPattern.spacingM) ? { layout: P.pointPattern.layout, spacingM: P.pointPattern.spacingM, basis: (P.basis || {}).pointPattern || null } : null, gridSource = grid ? 'mix' : null;
  if (byKind) { const app = application || {}, ids = new Set(mix.members.map((m) => m.id));
    if (pattern !== 'area_fill' && active.length > 1) {
      if (app.memberOrder) { const o = app.memberOrder, unit = o.kind === 'explicit' ? (o.memberIds || []).filter((id) => ids.has(id)) : null;
        if (!MEMBER_ORDER_KINDS.includes(o.kind) || (o.kind === 'explicit' && !unit.length)) blockers.push(N('BAD_ORDER', `the order given where the mix is placed is { kind: ${MEMBER_ORDER_KINDS.join(' | ')} }, an explicit one with member ids of this mix`));
        else { order = o.kind === 'explicit' ? { kind: 'explicit', memberIds: unit, dropped: (o.memberIds || []).filter((id) => !ids.has(id)) } : { kind: 'proportional_sequence' }; orderBasis = 'user_selected'; orderSource = 'assignment'; } }
      else if (!order) { order = { kind: 'proportional_sequence' }; orderBasis = 'derived'; orderSource = 'derived'; derived.push('placement.memberOrder (derived where it is placed, rule P-O1: each plant as often as its share, spread evenly)'); } }
    if (pattern === 'points' && !app.pointsSupplied) {
      if (app.pointPattern) { const g = app.pointPattern; if ((g.layout && !POINT_LAYOUTS.includes(g.layout)) || !isNum(g.spacingM) || g.spacingM <= 0) blockers.push(N('BAD_LATTICE', `the grid given where the mix is placed is { layout: ${POINT_LAYOUTS.join(' | ')}, spacingM > 0 }`)); else { grid = { layout: g.layout || (grid && grid.layout) || 'square', spacingM: g.spacingM, basis: 'user_selected' }; gridSource = 'assignment'; } }
      else if (!grid) { const d = active.map((x) => (isNum(x.radiusM) && x.radiusM > 0 ? 2 * x.radiusM + Math.max(0, edgeGapOf(x) ?? 0) : null));
        if (d.length && d.every((v) => v !== null)) { grid = { layout: 'square', spacingM: Math.round(Math.max(...d) * 1000) / 1000, basis: 'derived' }; gridSource = 'derived'; derived.push(`placement.pointPattern (derived where it is placed, rule P-G1: a square grid at the largest centre distance of the plants, ${grid.spacingM} m)`); }
        else blockers.push(N('NO_LATTICE', 'a pattern needs a grid: none is given where the mix is placed, the mix states none, and none can be derived while a plant of it has no radius. No default spacing is used.')); } } }
  for (const m of active) {
    const who = `${m.id} (${m.plantName || m.plantId})`;
    if (m.weight === null) blockers.push(N('NO_COUNT', `${who}: a ground share was chosen; its count cannot be derived without a radius`, { memberId: m.id }));
    if (!isNum(m.radiusM) || m.radiusM <= 0) blockers.push(N('NO_RADIUS', `${who}: no operational radius${m.sizeOptions && m.sizeOptions.radiusM ? ' (the sources are apart: choose one of the recorded values)' : ''}`, { memberId: m.id }));
    if (pattern !== 'points' && !m.spacing) blockers.push(N('NO_SPACING', `${who}: no spacing selected`, { memberId: m.id }));
    if (!isNum(m.heightM)) warnings.push(`${who}: no operational height`);
    if (m.spacing && isNum(m.radiusM) && edgeGapOf(m) < 0) warnings.push(`${m.id}: plants of this member overlap by ${r4(-edgeGapOf(m))} m by design`);
    if (pattern === 'points' && m.spacing) warnings.push(`${m.id}: self spacing has no effect on a point pattern`);
  }
  if (order && order.dropped && order.dropped.length) warnings.push(`the order names member(s) that are no longer in the mix: ${order.dropped.join(', ')}`);
  // the scope must still exist in the design the placement step is looking at
  let targets = null;
  if (spatialOutput) { const s = mix.scope, bed = (id) => spatialOutput.beds.find((b) => b.bedId === id), zs = spatialOutput.zones;
    const list = s.kind === 'allBeds' ? spatialOutput.beds.map((b) => ({ kind: 'bed', bedId: b.bedId, areaM2: b.areaM2 })) : s.kind === 'selectedBeds' ? s.bedIds.map((id) => (bed(id) ? { kind: 'bed', bedId: id, areaM2: bed(id).areaM2 } : { kind: 'bed', bedId: id, missing: true })) : s.kind === 'bed' ? [bed(s.bedId) ? { kind: 'bed', bedId: s.bedId, areaM2: bed(s.bedId).areaM2 } : { kind: 'bed', bedId: s.bedId, missing: true }]
      : s.kind === 'zone' ? [zs.find((z) => z.zoneId === s.zoneId) ? { kind: 'zone', zoneId: s.zoneId, areaM2: zs.find((z) => z.zoneId === s.zoneId).areaM2 } : { kind: 'zone', zoneId: s.zoneId, missing: true }] : zs.filter((z) => z.classKey === s.classKey && (!s.bedIds || s.bedIds.includes(z.bedId))).map((z) => ({ kind: 'zone', zoneId: z.zoneId, areaM2: z.areaM2 }));
    for (const t of list.filter((x) => x.missing)) blockers.push(N('SCOPE_GONE', `the scope names ${t.bedId || t.zoneId}, which is not in the current design; it is not re-aimed at anything else`));
    if (!list.length) blockers.push(N('SCOPE_EMPTY', 'the scope of this mix is empty in the current design')); targets = list; }
  // what is present but not confirmed: provisional values, a model's proposals, the prototype's placeholders. Read for a kind,
  // an order or a grid of the mix counts only where this kind uses it; what was derived for the application is added.
  const usesRule = (k) => legacy || open || (k === 'memberOrder' ? orderSource === 'mix' && pattern !== 'area_fill' && active.length > 1 : k === 'pointPattern' ? gridSource === 'mix' && pattern === 'points' && !(application && application.pointsSupplied) : true);
  const provisional = [...mix.members.flatMap((m) => [...(m.parameterBasis || []).filter((b) => b.field !== 'weight' && UNCONFIRMED_KINDS.includes(b.kind) && m[b.field] !== null && m[b.field] !== undefined).map((b) => `${m.id}.${b.field} (${b.kind})`), ...(m.proportion ? (m.proportion.confirmed ? [] : [`${m.id}.proportion (${m.proportion.basis}, by the ${m.proportion.by})`]) : (m.parameterBasis || []).filter((b) => b.field === 'weight' && UNCONFIRMED_KINDS.includes(b.kind)).map((b) => `${m.id}.weight (${b.kind})`))]), ...Object.entries(P.basis || {}).filter(([k, kind]) => UNCONFIRMED_KINDS.includes(kind) && P[k] !== null && P[k] !== undefined && usesRule(k)).map(([k, kind]) => `placement.${k} (${kind})`), ...derived];
  const ready = !blockers.length, state = blockers.length ? 'concept' : provisional.length ? 'provisional' : 'validated_input';
  const ruleBlockers = blockers.filter((b) => !geomBlockers.includes(b)), rules = { state: ruleBlockers.length ? 'concept' : provisional.length ? 'provisional' : 'validated_input', blockers: ruleBlockers, note: byKind ? 'what the mix holds, read for this kind: sizes, spacing, shares, and the order or grid this kind uses. The kind itself is the application\'s.' : open ? 'what the mix itself says: sizes, spacing, shares. It names no arrangement: the kind is chosen where it is placed.' : 'what the mix itself says: arrangement, sizes, spacing, order. Complete rules can be saved before any geometry exists.' };
  const geom = { required: open ? null : spatialInput, supplied: supplied ? { kind: geometry.kind, ref: geometry.ref, source: 'assignment' } : legacy && P.geometryRef ? { kind: spatialInput, ref: P.geometryRef, source: 'mix (contract 0.2)' } : null, blockers: geomBlockers, needs: need.atAssignment, note: 'geometry belongs to one application of the mix; the reusable mix is not changed by it' };
  let shares = null; try { shares = normalizeWeights(mix.members); } catch { /* reported above */ }
  const share = (id) => (shares ? shares.find((s) => s.memberId === id).share : null), shown = open ? null : pattern, src = (v) => (v && v !== 'mix' ? { source: v } : {});
  const input = { mixId: mix.id, revision: mix.revision, name: mix.name, method: mix.method, state, pattern: shown, ...(legacy ? {} : { kind: shown, kindSource: byKind ? 'assignment' : null, preferredKind: preferredKind(mix) }), spatialInput: open ? null : spatialInput, spatialInputNote: open ? 'the kind (area, pattern or row) is chosen where the mix is placed' : SPATIAL_INPUT_NOTE[spatialInput], provisional,
    arrangement: { pattern: shown, label: (shown && ARRANGEMENT_LABEL[shown]) || null, memberOrder: order ? { kind: order.kind, ...(order.memberIds ? { memberIds: order.memberIds } : {}), basis: orderBasis, ...src(orderSource) } : null, pointPattern: (legacy ? P.pattern === 'points' && P.pointPattern : pattern === 'points' && !open && grid) ? (legacy ? { layout: P.pointPattern.layout, spacingM: P.pointPattern.spacingM, basis: (P.basis || {}).pointPattern || null } : { ...grid, ...src(gridSource) }) : null, notes: need.notes || [] }, geometry: geom,
    roles: mix.roles || null, suitability: mix.validation && mix.validation.suitability ? { state: mix.validation.suitability.state, personalDraft: !!mix.validation.suitability.personalDraft } : null, geometryRef: P.geometryRef ?? null, packingRatio: P.packingRatio ?? null, bufferM: P.bufferM ?? null, seed: P.seed ?? null, layerSequence: (P.layerSequence || []).slice(),
    unset: ['packingRatio', 'bufferM', 'seed'].filter((k) => P[k] === null || P[k] === undefined), unsetNote: 'unset rules are for the placement step to choose and to record; no default is supplied here',
    plants: mix.members.map((m) => ({ memberId: m.id, plantId: m.plantId, name: m.plantName || m.plantId, role: m.role, roleId: m.roleId || null, growthForm: (palette.plantForms || {})[m.plantId] || null, proportion: m.proportion ? { of: m.proportion.intent, share: m.proportion.value, confirmed: !!m.proportion.confirmed } : null, targetCountShare: share(m.id) === null ? null : r4(share(m.id)), radiusM: m.radiusM, heightM: m.heightM, selfEdgeGapM: edgeGapOf(m), selfCenterDistanceM: isNum(m.radiusM) && m.spacing ? centerDistance(m) : null, clusterRadiusM: m.clusterRadiusM ?? null,
      niche: (m.nicheRules || []).map((r) => ({ field: r.field, check: r.check || null, operator: r.operator, value: r.value, disputed: r.disputed || [], ...(r.undetermined ? { undetermined: r.undetermined } : {}), ...(r.conditions ? { conditions: r.conditions } : {}), unit: r.unit ?? null, claimRefs: r.claimRefs })), basis: Object.fromEntries((m.parameterBasis || []).map((b) => [b.field, b.kind])), claimRefs: m.claimRefs })),
    scope: mix.scope, targets, weightBasis: 'relative_count: target shares of the number of plants; real counts and cover result from placement',
    spacingRule: 'same member: centre = 2 r + edge gap; different members: centre = rA + rB + max(edge gaps)', fit: mix.validation && mix.validation.fit ? { kind: mix.validation.fit.kind || (spatialInput === 'area' ? 'area' : 'context_only'), allMembers: mix.validation.fit.allMembers, anyMember: mix.validation.fit.anyMember, everyRole: mix.validation.fit.everyRole, established: spatialInput === 'area' ? mix.validation.fit.established : null, note: spatialInput === 'area' ? null : 'these areas describe the beds of the scope; they are not a fit of the ' + (spatialInput === 'line' ? 'row' : 'points') } : null,
    notProvided: ['plant positions', 'numbers of plants', 'cover or density achieved', 'bed assignment', 'ecological performance'] };
  return { ready, validated: state === 'validated_input', state, rules, geometry: geom, stateLabel: { concept: 'Concept mix available', provisional: 'Provisional placement parameters', validated_input: 'Validated placement input' }[state], blockers, provisional, warnings, input: ready ? input : null, draftInput: ready ? null : input, readiness: mix.validation ? mix.validation.readiness : null, contractVersion: palette.schemaVersion || null,
    ...(legacy ? {} : { kind: shown, kindSource: byKind ? 'assignment' : null, preferredKind: preferredKind(mix), derived }), needs,
    note: state === 'validated_input' ? 'parameters complete and confirmed for a placement step; nothing has been placed' : state === 'provisional' ? 'parameters complete, some provisional: a placement step can run a trial with them; confirm them to make the input validated. Nothing has been placed.' : 'a concept mix: see blockers. The partial input is given for inspection only.' };
}
