// Phase 03.1 · validation of a mix: what is in order, what is not, and what is simply not known.
//
// Every check ends in one of: supported · not_supported · unknown · not_applicable (and, for checks that are areas, `mixed`,
// with the three areas given). Unknown is never rounded to pass or to fail. Four groups, kept apart on purpose:
//
//   structure   ids, references, proportions, the roles the mix itself requires: can the object be read, is it complete
//   parameters  operational radius, spacing, pattern: what a placement step needs
//   region      does a regional record support growing the plant here; hardiness against the site's zone of the SAME system
//               (USDA and Canadian zones are separate records, never converted); listing as invasive in the source consulted.
//               Regional, not per bed. No regional record is "unknown", never "unsuitable".
//   site        the member's comparable tolerances against the real fragments of the scope, as areas (niche.js), with a
//               ledger per member: compared and fits · known not to fit · unknown (and why) · not compared at all
//
// THREE PLACEMENT STATES (R1). They speak about parameters only:
//   concept           a concept mix is available: members, roles and proportions can be read; something a placement step
//                     needs is still missing (a spacing, a radius the sources do not agree on, a line for a row)
//   provisional       every placement parameter is present, and at least one is provisional: proposed by the engine or by a
//                     model, or a placeholder, and not yet confirmed by the user
//   validated_input   every parameter is present and each one is derived from agreeing claims or confirmed by the user
// `readiness` keeps the words of contract 0.1 for the same three states (draft · conditional · parameter_ready), plus stale.
// "Validated" means the INPUT is complete and confirmed. It does not mean the planting will work.
//
// SUITABILITY is reported beside all that and never folded into it (R1). It is a statement, not a score:
//   known_mismatch        a member is known not to fit anywhere in the scope, or is outside the site's hardiness zone
//   partial_mismatch      a member is known not to fit on part of the scope
//   provisional_concept   nothing is known not to fit, but something required is unknown (soil nobody measured, a plant
//                         without regional records): usable as a clearly labelled concept, neither passed nor failed
//   no_known_mismatch     every comparable check fits everywhere and every member has regional support
// A member the user asked for by name stays in the mix even when it is known not to fit. The mix is then a PERSONAL DRAFT:
// it keeps what the user wants and is never labelled a fitting configuration.
import { plantFacts, regionalEvidence } from './facts.js';
import { coverageOf, combine, conditionLedger, premiseArea, NICHE_FIELDS, FIELD_LABEL, REQUIRED_FIELDS } from './niche.js';
import { basisOf, UNCONFIRMED_KINDS } from './member.js';
import { completeness, rolesOf, roleKey, spatialInputOf, SPATIAL_INPUT_NOTE, hasShare, arrangementNeeds, memberOrderOf, MEMBER_ORDER_KINDS, POINT_LAYOUTS, ARRANGEMENT_GEOMETRY } from './shape.js';
import { isNum, areaState, uniq, r4 } from './util.js';

export const READINESS = ['draft', 'conditional', 'parameter_ready', 'stale'];
export const PLACEMENT_STATES = ['invalid', 'concept', 'provisional', 'validated_input'];
export const PLACEMENT_STATE_LABEL = { invalid: 'Not a readable mix yet', concept: 'Concept mix available', provisional: 'Provisional placement parameters', validated_input: 'Validated placement input' };
export const SUITABILITY_STATES = ['known_mismatch', 'partial_mismatch', 'provisional_concept', 'no_known_mismatch'];
export const SUITABILITY_LABEL = { known_mismatch: 'Known mismatch · not a fitting configuration', partial_mismatch: 'Fits only part of the scope', provisional_concept: 'Provisional concept · conditions unknown, neither passed nor failed', no_known_mismatch: 'No known mismatch on the comparable conditions' };
export const CHECK_STATES = ['supported', 'not_supported', 'unknown', 'not_applicable', 'mixed'];
export const PATTERNS = ['area_fill', 'points', 'row', 'custom', 'unknown'];
export const SPACING_KINDS = ['center_to_center_m', 'edge_gap_m'];

// one plant's hardiness against the site's record of one system -> { state, note, refs }
function hardiness(F, site, key, label) {
  const u = F.used[key]; if (!site || !site.compared || !isNum(site.compared.number)) return { state: 'unknown', refs: u ? u.claimIds : [], note: `no ${label} zone is recorded for the site` };
  const z = site.compared.number, zn = `${site.compared.zone} (${site.compared.period})`;
  if (!u) return { state: 'unknown', refs: [], note: `the site is ${label} zone ${zn}; no claim gives this plant's hardiness on the ${label} scale, and scales are not converted` };
  const inside = (r) => (r.min === null || z >= r.min) && (r.max === null || z <= r.max), a = u.agreed, v = u.value, txt = (r) => `${r.min ?? '?'}–${r.max ?? '?'}`;
  if (inside(a)) return { state: 'supported', refs: u.claimIds.slice(), note: `plant ${label} ${txt(a)}${u.disagreement ? ` (the range every source includes; widest recorded ${txt(v)})` : ''} against site zone ${zn}` };
  if (inside(v)) return { state: 'unknown', refs: u.claimIds.slice(), note: `the sources differ: site zone ${zn} is inside ${txt(v)} given by some and outside ${txt(a)} that all of them include` };
  return { state: 'not_supported', refs: u.claimIds.slice(), note: `plant ${label} ${txt(v)} against site zone ${zn}: outside what any source read gives` };
}

export function validateMix(mix, ctx, store, { cache = null } = {}) {
  const checks = [], structural = [], parametric = [], geometric = [], warnings = [], C = (kind, group, state, extra = {}) => { checks.push({ kind, group, state, refs: [], ...extra }); return state; };
  const region = ctx.region, ids = new Set(), members = mix.members || [];
  // ---- structure -------------------------------------------------------------------------------------------------------
  if (!mix.name || !String(mix.name).trim()) structural.push('the mix has no name');
  if (mix.weightBasis !== 'relative_count') structural.push('weightBasis must be relative_count');
  if (!Array.isArray(mix.members) || !members.length) structural.push('the mix has no member');
  const pending = members.filter((m) => m.weight === null && m.proportion && m.proportion.intent === 'cover'), bad = members.filter((m) => !pending.includes(m) && (!isNum(m.weight) || m.weight < 0)), shares = members.filter(hasShare);
  C('weights', 'structure', !bad.length && shares.length ? (pending.length ? 'unknown' : 'supported') : 'not_supported', { note: bad.length || !shares.length ? 'every proportion must be a finite number >= 0 and at least one must be positive' : pending.length ? `${pending.length} member(s) have a cover share whose count cannot be derived yet (no radius)` : `relative counts; ${shares.length} member(s) with a positive share` });
  if (bad.length || !shares.length) structural.push('weights: finite, not negative, at least one positive');
  for (const m of pending) parametric.push(`${m.id} (${m.plantName || m.plantId}): a cover share was chosen; its count cannot be derived until the member has an operational radius`);
  const done = completeness(mix);
  C('completeness', 'structure', done.status === 'complete' ? 'supported' : 'not_supported', { note: done.status === 'complete' ? `every role this mix requires has a member (${done.basis})${done.optionalOpen.length ? `; optional roles without a member: ${done.optionalOpen.map((r) => r.name).join(', ')}` : ''}` : `required role(s) without a member: ${done.requiredOpen.map((r) => r.name).join(', ')}` });
  if (done.undeclared.length) warnings.push(`member role(s) that the mix does not declare: ${done.undeclared.join(', ')}; they are read as optional`);
  const P = mix.placementRules || {}, pattern = P.pattern, spatialInput = spatialInputOf(pattern);
  // R3.1 (contract 0.4.0): a mix need not name an arrangement. Area fill, pattern or row is chosen where it is placed; here its
  // members, shares, sizes and spacing are checked, and its site fit is read over the area of its scope.
  const kindOpen = pattern === null || pattern === undefined;
  if (kindOpen) C('pattern', 'parameters', 'not_applicable', { note: 'this mix names no arrangement: area fill, pattern or row is chosen where it is placed (Composition)' });
  else if (!PATTERNS.includes(pattern)) structural.push(`unknown placement pattern "${pattern}"`);
  else if (pattern === 'custom' || pattern === 'unknown') { C('pattern', 'parameters', 'not_supported', { note: `pattern "${pattern}" has no reader: the mix stays a concept` }); parametric.push(`placement pattern "${pattern}" is not supported by the placement adapter`); }
  else if ((pattern === 'row' || pattern === 'points') && !P.geometryRef) { C('pattern', 'parameters', 'unknown', { note: pattern === 'row' ? 'a row needs a centre line; none is referenced' : 'a point pattern needs its points; none is referenced' }); geometric.push(pattern === 'row' ? 'a row has no centre line yet (placementRules.geometryRef)' : 'a point pattern has no points yet (placementRules.geometryRef)'); parametric.push(geometric[geometric.length - 1]); }
  else C('pattern', 'parameters', 'supported', { note: pattern });
  // R2: the rules of the arrangement itself (the order of several plants on a line or a point pattern), apart from its geometry
  const need = arrangementNeeds(mix);
  if (need.supported) { for (const b of need.ruleBlockers) parametric.push(b);
    if (P.memberOrder !== null && P.memberOrder !== undefined) { const o = P.memberOrder; if (!o || !MEMBER_ORDER_KINDS.includes(o.kind)) structural.push(`memberOrder.kind is one of ${MEMBER_ORDER_KINDS.join(', ')}`); else if (o.kind === 'explicit' && (!Array.isArray(o.memberIds) || !o.memberIds.length || o.memberIds.some((id) => !members.some((m) => m.id === id)))) structural.push('memberOrder: an explicit order is a list of member ids of this mix'); }
    if (P.pointPattern !== null && P.pointPattern !== undefined) { const g = P.pointPattern; if (!g || !POINT_LAYOUTS.includes(g.layout) || !isNum(g.spacingM) || g.spacingM <= 0) structural.push(`pointPattern is { layout: ${POINT_LAYOUTS.join(' | ')}, spacingM > 0 } or null`); }
    if (!kindOpen && pattern !== 'area_fill') C('arrangement_rules', 'parameters', need.ruleBlockers.length ? 'unknown' : 'supported', { note: need.ruleBlockers.length ? need.ruleBlockers.join('; ') : memberOrderOf(mix) ? `order of the plants: ${memberOrderOf(mix).kind}` : 'one plant: no order is needed' }); }
  for (const k of ['packingRatio', 'bufferM']) if (P[k] !== null && P[k] !== undefined && (!isNum(P[k]) || P[k] < 0 || (k === 'packingRatio' && P[k] === 0))) structural.push(`${k} must be a positive number or null`);
  for (const [k, kind] of Object.entries(P.basis || {})) if (UNCONFIRMED_KINDS.includes(kind) && P[k] !== null && P[k] !== undefined) warnings.push(`placement rule ${k} is ${kind}: not confirmed`);
  const cov = [], assumed = Object.entries(P.basis || {}).filter(([k, kind]) => UNCONFIRMED_KINDS.includes(kind) && P[k] !== null && P[k] !== undefined).map(([k]) => 'placement.' + k), perMember = {}, required = rolesOf(mix).filter((r) => r.required).map((r) => r.id);
  for (const m of members) {
    const ref = { memberId: m.id }; if (ids.has(m.id)) structural.push(`member id ${m.id} twice`); ids.add(m.id);
    const plant = store.plant(m.plantId);
    if (!plant) { C('plant_resolved', 'structure', 'not_supported', { ...ref, note: `no plant ${m.plantId} in the knowledge base` }); structural.push(`${m.id}: plant ${m.plantId} is not in the knowledge base`); continue; }
    C('plant_resolved', 'structure', plant.status === 'established' ? 'supported' : 'unknown', { ...ref, note: plant.status === 'established' ? plant.name : `${plant.name}: ${plant.status} entity; identity not reviewed` });
    if (!m.role || !String(m.role).trim()) structural.push(`${m.id}: no role`);
    const gone = (m.claimRefs || []).filter((id) => !store.claim(id)), inactive = (m.claimRefs || []).filter((id) => store.claim(id) && !store.isActive(store.claim(id)));
    const moved = Object.entries((mix.claimPins || {})).filter(([id, rev]) => (m.claimRefs || []).includes(id) && store.claim(id) && store.claimRev(id) !== rev).map(([id]) => id);
    C('claim_refs', 'structure', gone.length ? 'not_supported' : inactive.length || moved.length ? 'unknown' : 'supported', { ...ref, refs: [...gone, ...inactive, ...moved], note: gone.length ? 'references a claim that does not exist' : inactive.length ? 'references a claim that is retired or excluded now' : moved.length ? 'a pinned claim has changed since the mix was saved' : `${(m.claimRefs || []).length} claim(s) resolve` });
    if (gone.length) structural.push(`${m.id}: claim reference(s) do not resolve: ${gone.join(', ')}`);
    // ---- parameters ----------------------------------------------------------------------------------------------------
    const weighted = hasShare(m);
    for (const f of ['radiusM', 'heightM']) { const ok = isNum(m[f]) && m[f] > 0, b = basisOf(m, f), opts = (m.sizeOptions && m.sizeOptions[f]) || [];
      C(f === 'radiusM' ? 'radius' : 'height', 'parameters', ok ? 'supported' : 'unknown', { ...ref, refs: b.refs || [], note: ok ? `${m[f]} m · ${b.kind}` : `${f} unknown (${b.note || b.kind})`, ...(opts.length && !ok ? { options: opts } : {}) });
      if (!ok && f === 'radiusM' && weighted) parametric.push(`${m.id} (${plant.name}): operational radius unknown${opts.length ? ` (the sources are apart; ${opts.length} recorded values to choose from)` : ''}`);
      if (!ok && f === 'heightM') warnings.push(`${m.id} (${plant.name}): operational height unknown; layering cannot use it`); if (ok && UNCONFIRMED_KINDS.includes(b.kind)) assumed.push(`${m.id}.${f}`); }
    const s = m.spacing, sOk = s && SPACING_KINDS.includes(s.kind) && isNum(s.valueM) && s.valueM >= 0, sb = basisOf(m, 'spacing');
    const overlap = sOk && s.kind === 'center_to_center_m' && isNum(m.radiusM) && s.valueM < 2 * m.radiusM;
    C('spacing', 'parameters', sOk ? 'supported' : 'unknown', { ...ref, note: sOk ? `${s.kind} ${s.valueM} m · ${sb.kind}${overlap ? ' · closer than two radii: plants of this member overlap by design' : ''}` : 'not selected' });
    if (!sOk && weighted && pattern !== 'points') parametric.push(`${m.id} (${plant.name}): spacing not selected`); if (sOk && UNCONFIRMED_KINDS.includes(sb.kind)) assumed.push(`${m.id}.spacing`); if (overlap) warnings.push(`${m.id} (${plant.name}): centre spacing ${s.valueM} m is less than two radii (${r4(2 * m.radiusM)} m)`);
    if (m.clusterRadiusM !== null && m.clusterRadiusM !== undefined) { if (!isNum(m.clusterRadiusM) || m.clusterRadiusM < 0) structural.push(`${m.id}: clusterRadiusM must be a number >= 0 or null`); else if (UNCONFIRMED_KINDS.includes(basisOf(m, 'clusterRadiusM').kind)) assumed.push(`${m.id}.clusterRadiusM`); }
    // the proportion: confirmed when the user chose or confirmed it. A count that follows from a cover share is as confirmed as that share.
    if (m.proportion ? !m.proportion.confirmed : UNCONFIRMED_KINDS.includes(basisOf(m, 'weight').kind)) assumed.push(`${m.id}.${m.proportion ? 'proportion' : 'weight'}`);
    // ---- region --------------------------------------------------------------------------------------------------------
    const F = plantFacts(store, m.plantId, region), ev = regionalEvidence(F), H = region.hardiness || {};
    C('region_evidence', 'region', ev.supports ? 'supported' : 'unknown', { ...ref, refs: ev.refs, note: `${ev.level}: ${ev.note}${ev.supports ? '' : '. Regional applicability unknown: a candidate that needs regional knowledge, not an unsuitable plant'}`, kinds: Object.fromEntries(Object.entries(ev.kinds).map(([k, a]) => [k, a.length])) });
    const hu = hardiness(F, H.usda, 'usda', 'USDA'), hc = hardiness(F, H.canadian, 'canadianZone', 'Canadian');
    C('region_hardiness', 'region', hu.state, { ...ref, refs: hu.refs, note: hu.note, system: 'USDA' });
    C('region_hardiness_canadian', 'region', hc.state, { ...ref, refs: hc.refs, note: hc.note, system: 'Canadian' });
    if (F.used.otherScale) C('region_hardiness_other', 'region', 'not_applicable', { ...ref, refs: F.used.otherScale.claimIds, note: `recorded on another scale (${uniq(F.used.otherScale.perClaim.map((p) => p.value.scale)).join(', ')}): shown, not compared` });
    C('no_listed_restriction', 'region', !F.invasive ? 'unknown' : F.invasive === 'not_listed' ? 'supported' : 'not_supported', { ...ref, refs: F.used.invasive ? F.used.invasive.claimIds : [], note: !F.invasive ? 'no list was consulted for this plant; that is not a clearance' : F.invasive === 'not_listed' ? 'not listed in the source consulted on its date; not a legal clearance, and whether that list applies to the campus is not established' : `listed as ${F.invasive} in the source consulted` });
    const info = perMember[m.id] = { plantId: m.plantId, name: plant.name, role: m.role, requested: m.requested || null, regional: ev.state, regionalLevel: ev.level, hardiness: { usda: hu.state, canadian: hc.state }, site: null, ledger: null };
    // ---- site ----------------------------------------------------------------------------------------------------------
    if (ctx.ok) {
      const c = coverageOf(m, ctx, cache); cov.push({ id: m.id, role: roleKey(m), per: c.per });
      for (const k of NICHE_FIELDS) { const f = c.fields[k]; C('site_' + k, 'site', f.state, { ...ref, refs: ((m.nicheRules || []).find((r) => r.check === k) || { claimRefs: [] }).claimRefs, areaM2: f.area, note: !f.applies ? `${FIELD_LABEL[k]}: the plant states no such need; not compared` : f.plantStates ? `${FIELD_LABEL[k]} against the fragments of the scope` : `${FIELD_LABEL[k]}: the plant states nothing comparable (required check: unknown)`, required: REQUIRED_FIELDS.includes(k), unknownBecause: f.unknownBecause }); }
      C('site_combined', 'site', c.state, { ...ref, areaM2: c.combined, note: 'all comparable checks together: not supported if any known check fails, unknown if any required or applicable check is unknown' });
      info.site = { state: c.state, areaM2: c.combined, mismatchShare: c.mismatchShare, unknownShare: c.unknownShare, failing: c.failing }; info.ledger = conditionLedger(m.nicheRules || [], c, ctx);
    }
  }
  let fit = null, premise = null;
  if (ctx.ok && cov.length) {
    fit = combine(ctx, cov, { requiredRoles: required });
    C('mix_any_member', 'site', areaState(fit.anyMember), { areaM2: fit.anyMember, note: fit.labels.anyMember + ' — one suited plant does not make the mix suited' });
    C('mix_all_members', 'site', areaState(fit.allMembers), { areaM2: fit.allMembers, note: fit.labels.allMembers });
    C('mix_every_role', 'site', areaState(fit.everyRole), { areaM2: fit.everyRole, note: fit.labels.everyRole });
    // where the mix says it is meant for ("under a tree crown"), against the real fragments
    if (Array.isArray(mix.premise) && mix.premise.length) { const a = premiseArea(mix.premise, ctx), none = a.supported <= 1e-6; premise = { conditions: mix.premise, areaM2: a, met: none ? 'nowhere' : a.supported >= ctx.areaM2 - 1e-6 ? 'everywhere' : 'partly' };
      C('mix_premise', 'site', none ? (a.unknown > 1e-6 ? 'unknown' : 'not_supported') : areaState(a), { areaM2: a, note: `the mix is meant for places ${mix.premise.map((p) => p.label || `${p.field} = ${p.value ?? JSON.stringify(p.in || [p.min, p.max])}`).join(' and ')}: ${a.supported} m² of the scope are, ${a.notSupported} m² are not, ${a.unknown} m² unknown` });
      if (none) warnings.push(`the place this mix is meant for (${mix.premise.map((p) => p.label || p.field).join(', ')}) does not occur in its scope`); }
    if (spatialInput !== 'area') C('placement_geometry', 'site', 'unknown', { note: SPATIAL_INPUT_NOTE[spatialInput] });
  } else if (!ctx.ok) C('scope', 'site', 'unknown', { note: ctx.message || 'the scope of this mix cannot be read in the current design' });
  if (!ctx.ok && ctx.reason !== 'NO_BEDS') warnings.push('scope: ' + ctx.message);
  // ---- the three placement states ------------------------------------------------------------------------------------------
  const blockers = uniq([...structural, ...parametric]), state = structural.length ? 'invalid' : parametric.length ? 'concept' : assumed.length ? 'provisional' : 'validated_input';
  // R2: the same three states for the RULES of the mix alone, leaving out the geometry Composition supplies. A row or a point
  // pattern can be complete in its rules, and saved, before any line or point exists; placementState (above) is unchanged and
  // still counts the missing geometry, as it did in contract 0.2.
  const ruleBlockers = uniq(parametric.filter((b) => !geometric.includes(b))), ruleState = structural.length ? 'invalid' : ruleBlockers.length ? 'concept' : assumed.length ? 'provisional' : 'validated_input';
  const geometry = { input: kindOpen ? 'any' : spatialInput, state: kindOpen ? 'at_assignment' : spatialInput === 'unknown' ? 'unsupported' : spatialInput === 'area' ? 'from_assignment_or_scope' : P.geometryRef ? 'referenced' : 'at_assignment', needs: kindOpen ? need.atAssignment : ARRANGEMENT_GEOMETRY[pattern] || null, kind: kindOpen ? null : pattern, kindChosenAt: 'assignment', preferredKind: ARRANGEMENT_GEOMETRY[pattern] ? pattern : null, notes: need.notes || [],
    note: kindOpen ? 'the kind (area fill, pattern, row) and its geometry belong to one application of the mix in Composition; the scope is the area the mix was checked on, not an assignment' : spatialInput === 'area' ? 'an area fill is placed on the area chosen in Composition; the scope is the area it was checked on, not an assignment' : spatialInput === 'unknown' ? 'no reader for this arrangement' : 'this geometry belongs to one application of the mix in Composition and is never written into the mix' };
  const readiness = blockers.length ? 'draft' : assumed.length ? 'conditional' : 'parameter_ready';
  // ---- suitability: a statement, never a score ----------------------------------------------------------------------------
  const M = Object.entries(perMember), nowhere = M.filter(([, i]) => i.site && i.site.mismatchShare >= 1 - 1e-6).map(([id]) => id), partly = M.filter(([, i]) => i.site && i.site.mismatchShare > 1e-6 && i.site.mismatchShare < 1 - 1e-6).map(([id]) => id);
  const cold = M.filter(([, i]) => i.hardiness.usda === 'not_supported' || i.hardiness.canadian === 'not_supported').map(([id]) => id), siteUnknown = M.filter(([, i]) => !i.site || i.site.unknownShare > 1e-6).map(([id]) => id), regionUnknown = M.filter(([, i]) => i.regional !== 'supported').map(([id]) => id);
  const sState = nowhere.length || cold.length ? 'known_mismatch' : partly.length ? 'partial_mismatch' : siteUnknown.length || regionUnknown.length || !ctx.ok ? 'provisional_concept' : 'no_known_mismatch';
  const onRequest = uniq([...nowhere, ...cold, ...partly]).filter((id) => perMember[id].requested && perMember[id].requested.by === 'user');
  const unknownFields = uniq(M.flatMap(([, i]) => (i.ledger ? i.ledger.unknown.flatMap((u) => Object.keys(u.because).map((b) => `${u.label}: ${b}`)) : [])));
  const suitability = { state: sState, label: SUITABILITY_LABEL[sState], maySayFits: sState === 'no_known_mismatch', personalDraft: onRequest.length > 0,
    members: { knownNowhere: nowhere, outsideHardiness: cold, knownPartly: partly, siteUnknown, regionUnknown, keptOnRequest: onRequest }, unknownBecause: unknownFields,
    provisional: sState === 'provisional_concept' ? { why: uniq([...(siteUnknown.length ? ['site conditions a comparison needs are unknown'] : []), ...(regionUnknown.length ? ['regional applicability unknown for ' + regionUnknown.join(', ')] : [])]), note: 'A provisional concept design: usable to think and draw with, clearly labelled. Unknown conditions were not counted as passed and not as failed.' } : null,
    note: onRequest.length ? `Kept as a personal draft: ${onRequest.map((id) => perMember[id].name).join(', ')} ${onRequest.length > 1 ? 'were' : 'was'} asked for by the user and ${onRequest.length > 1 ? 'are' : 'is'} known not to fit ${nowhere.some((id) => onRequest.includes(id)) ? 'this scope' : 'part of this scope'} on the records held. The mix is the user's to keep; it is not a fitting configuration.` : sState === 'known_mismatch' ? 'At least one member is known not to fit on the records held. Not a fitting configuration.' : sState === 'no_known_mismatch' ? 'Every comparable check fits. This is not a prediction of performance: quantities, layers, establishment and everything not compared are open.' : null,
    spatialInput, spatialNote: spatialInput === 'area' ? null : SPATIAL_INPUT_NOTE[spatialInput] };
  return { readiness, placementState: state, placementStateLabel: PLACEMENT_STATE_LABEL[state], ruleState, ruleBlockers, geometry, checks, blockers, structuralBlockers: uniq(structural), parameterBlockers: uniq(parametric), warnings: uniq(warnings), assumed: uniq(assumed), completeness: done, suitability, premise, members: perMember,
    fit: fit ? { ...fit, kind: spatialInput === 'area' ? 'area' : 'context_only', established: spatialInput === 'area' ? fit.allMembers.supported >= ctx.areaM2 - 1e-6 : null, note: spatialInput === 'area' ? 'site fit is reported beside readiness and is not part of it; quantities, layers and long-term behaviour are not assessed' : SPATIAL_INPUT_NOTE[spatialInput] } : null,
    contextKey: ctx.key || null, scopeOk: !!ctx.ok, fingerprint: ctx.fingerprint ? JSON.parse(JSON.stringify(ctx.fingerprint)) : null, scenario: ctx.scenario || null, hypothetical: ctx.hypothetical || [], knowledgeRevision: store.revision,
    meaning: { draft: 'a concept mix: a placement step is missing something', conditional: 'parameters complete; some are provisional and not confirmed', parameter_ready: 'adapter inputs present and confirmed; says nothing about site fit, placement feasibility or ecology', stale: 'computed for an earlier state of the design or the knowledge' }[readiness] };
}
// The claims a mix leans on, with the content mark of each at this moment (the contract's pinned revisions).
export function pinClaims(mix, store) { const pins = {}; for (const m of mix.members) for (const id of m.claimRefs || []) { const rev = store.claimRev(id); if (rev) pins[id] = rev; } return pins; }
