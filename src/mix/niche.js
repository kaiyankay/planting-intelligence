// Phase 03.1 · where a plant's stated tolerance can be compared with a site value, and what that comparison gives.
//
// Only the comparisons below are made, each with its assumption written out. Everything else a plant or a site says is
// shown, and listed as NOT COMPARED (conditionLedger). A comparison has exactly three outcomes per fragment, and the areas
// always add up to the scope:
//
//   supported      the site value is known, every source read for the plant states this condition, and the value lies inside
//   not_supported  both are known and NO source read for the plant states this condition
//   unknown        the site value is missing · or the plant states nothing comparable · or the sources read for the plant
//                  differ on exactly this condition · or the site model cannot tell which condition the place has
//                  (never turned into pass or fail; the reason is kept per area)
//
//   field      site value (Phase 02)                          plant claim              assumption
//   LIGHT      sunHours: potential direct sun on the         exposure                 A-L1  full sun >= 6 h, part shade 3 to < 6 h
//              modelled day (clear sky, +/- 0.3 h)                                    A-L2  below 3 h the model only knows "little
//              underCrownOf: under a recorded tree crown                                    direct sun", not why. Under a recorded tree
//                                                                                           crown it is read as FILTERED shade; without a
//                                                                                           crown (buildings) a plant recorded for deep
//                                                                                           shade is supported, one recorded only for
//                                                                                           filtered shade is unknown: open shade and
//                                                                                           deep shade cannot be told apart from hours
//                                                                                     A-L3  "full sun only where the soil stays moist"
//                                                                                           is full sun on moist or wet soil only
//   MOISTURE   soilMoisture: dry / moist / wet,              water_drainage           A-M1  dry->dry, average->moist, moist->moist,
//              stated by the user per area                   (+ resistances)                wet->wet, wide range->all; drought
//                                                                                           tolerance adds dry; wet-soil tolerance adds wet
//   DRAINAGE   drainage: poor ... rapid, stated              soil_type "well drained"  A-D1  needs moderate, well or rapid; a stated
//                                                            (+ resistances)                tolerance of wet or clay soil lifts the need
//   PH         soilPH, stated                                soil_type with a numeric  A-P1  inside the range every source includes;
//                                                            pH range in its statement       "acidic" / "alkaline" as words are not compared
//
// A plant recorded for full sun, part shade and shade by ONE source really is recorded as wide. What is no longer done (R1,
// finding B2) is adding up what different sources say and reading the sum as "any light": a condition only some of the
// sources state is `disputed`, and a fragment in it is unknown, not supported.
//
// LIGHT and MOISTURE are REQUIRED for every plant: a plant with no light claim is unknown everywhere, not fine everywhere.
// DRAINAGE and PH are checked only for a plant that states such a need. Combined, per fragment: not_supported if any known
// check fails; else unknown if any required or applicable check is unknown; else supported. Hardiness is a REGIONAL check
// (validate.js). None of this is a prediction of how a plant will perform.
import { emptyArea, roundArea, areaState, r4, uniq, mark } from './util.js';
import { LIGHT_CLASSES } from './facts.js';

export const ASSUMPTIONS = {
  'A-L1': { field: 'light', text: 'Exposure words are read against potential direct sun on the modelled day: full sun >= 6 h, part shade 3 to < 6 h. A horticultural convention and the limits Phase 02 already uses; the sun model is clear-sky geometry with about +/- 0.3 h granularity and one representative day.' },
  'A-L2': { field: 'light', text: 'Below 3 h of direct sun the model knows the amount of sun, not the kind of shade. Under a recorded tree crown the place is read as filtered shade (crown density and leaf season are not modelled). Without a crown, a plant recorded for deep shade is supported; a plant recorded only for filtered shade is unknown there, because open shade and deep shade cannot be told apart from sun hours.' },
  'A-L3': { field: 'light', text: 'A source that gives full sun only where the soil stays moist is read as: full sun on soil stated as moist or wet; unknown where the soil moisture is unknown; not supported on soil stated as dry.' },
  'A-M1': { field: 'moisture', text: 'Water-need words are read against the three stated soil-moisture classes: dry->dry, average->moist, moist->moist, wet->wet, wide range->all three. A stated drought tolerance adds dry; a stated tolerance of wet soil or winter wet adds wet. Soil moisture exists only where the user stated it.' },
  'A-D1': { field: 'drainage', text: 'A plant described as needing well-drained soil is compared with stated drainage: moderate, well and rapid pass; imperfect and poor fail, unless the plant is also described as tolerating wet or clay soil.' },
  'A-P1': { field: 'ph', text: 'Only a pH range that a claim states in numbers (for example "pH 5.8–7.5") is compared with stated soil pH, both ends included. Where several sources give ranges, the range all of them include is supported and the rest of what any of them gives is unknown. The words "acidic" and "alkaline" alone are too coarse to compare and are shown as description only.' },
  'A-S1': { field: 'size', text: 'Sizes from several sources count as one size only where their ranges overlap or lie within 25 % of each other. Otherwise there is no agreed size and no operational radius until one of the recorded values is chosen.' },
};
export const NICHE_FIELDS = ['light', 'moisture', 'drainage', 'ph'];
export const REQUIRED_FIELDS = ['light', 'moisture'];
export const FIELD_LABEL = { light: 'Light', moisture: 'Soil moisture', drainage: 'Drainage', ph: 'Soil pH' };
export const UNKNOWN_REASONS = { site_unknown: 'site value unknown', plant_silent: 'plant states nothing comparable', sources_differ: 'the sources read for the plant differ on this condition', not_distinguishable: 'the sun model cannot tell open shade from deep shade here', condition_unknown: 'depends on soil moisture, which is unknown here' };
// site fields a scope can hold for which NO comparison with plant records is defined; listed so that "not compared" is visible
export const NOT_COMPARED_SITE = [['slopePct', 'Slope'], ['elevationM', 'Elevation'], ['texture', 'Soil texture'], ['soilDepthM', 'Soil depth'], ['compaction', 'Compaction'], ['organicMatterPct', 'Organic matter'], ['distPathM', 'Distance to path'], ['distTreeTrunkM', 'Distance to tree trunk (root zone)']];
const WATER_SITE = { dry: ['dry'], average: ['moist'], moist: ['moist'], wet: ['wet'], wide_range: ['dry', 'moist', 'wet'] };
// The four light conditions the site model can tell apart, and which of them each exposure word of a source covers.
//   full_sun            >= 6 h of potential direct sun on the modelled day
//   part_shade          3 to < 6 h
//   shade_under_canopy  < 3 h, under a recorded tree crown: read as filtered shade (A-L2)
//   shade_no_canopy     < 3 h, no crown recorded (buildings): open shade or deep shade; the model cannot say which
// "shade" (the bare word of a three-step scale) and "deep shade" cover both shade conditions. "filtered shade" covers shade
// under a canopy and cannot be settled for shade without one.
export const SITE_LIGHT = ['full_sun', 'part_shade', 'shade_under_canopy', 'shade_no_canopy'];
export const SITE_LIGHT_LABEL = { full_sun: 'full sun (>= 6 h)', part_shade: 'part shade (3 to < 6 h)', shade_under_canopy: 'shade under a tree crown (< 3 h)', shade_no_canopy: 'shade without a canopy (< 3 h)' };
export const LIGHT_COVERS = { full_sun: { covers: ['full_sun'] }, part_shade: { covers: ['part_shade'] }, shade: { covers: ['shade_under_canopy', 'shade_no_canopy'] }, deep_shade: { covers: ['shade_under_canopy', 'shade_no_canopy'] }, filtered_shade: { covers: ['shade_under_canopy'], cannotTell: ['shade_no_canopy'] } };
const SITE_MOISTURE = ['dry', 'moist', 'wet'];

// The comparable rules of one plant, each with the claims it was read from. A missing rule means: nothing comparable is stated.
// `value` is what every source read states; `disputed` is what only some of them state.
export function nicheRules(F) {
  const rules = [];
  if (F.light && F.light.length) {
    // Each source is read into the SITE CONDITIONS it covers (LIGHT_COVERS). A condition every source covers is `value`; one that
    // no source rules out but some cannot settle (filtered shade against shade without a canopy) is `undetermined`; one that
    // only some sources cover is `disputed`. A fragment in either of the last two is unknown, never supported.
    const u = F.used.light, voices = u.perSource.map((v) => { const sup = new Set(), und = new Set(); for (const c of v.value) { for (const x of LIGHT_COVERS[c].covers) sup.add(x); for (const x of LIGHT_COVERS[c].cannotTell || []) und.add(x); } return { sup, und }; });
    const value = [], undetermined = [], disputed = [];
    for (const c of SITE_LIGHT) { const nSup = voices.filter((v) => v.sup.has(c)).length, nUnd = voices.filter((v) => !v.sup.has(c) && v.und.has(c)).length, nNo = voices.length - nSup - nUnd; if (!nNo && !nUnd) value.push(c); else if (!nNo) undetermined.push(c); else if (nSup + nUnd) disputed.push(c); }
    // a condition on full sun holds only if every source that states full sun makes it conditional
    const conditional = (u.conditions || []).length > 0 && u.perClaim.filter((p) => p.value.includes('full_sun')).every((p) => p.condition && p.condition.class === 'full_sun');
    const conditions = conditional && (value.includes('full_sun') || disputed.includes('full_sun')) ? [{ class: 'full_sun', field: 'soilMoisture', in: ['moist', 'wet'], assumption: 'A-L3', claimRefs: u.conditions.map((c) => c.claimId) }] : [];
    rules.push({ field: 'sunHours', check: 'light', operator: 'light_class', value, undetermined, disputed, conditions, uses: ['sunHours', 'underCrownOf'], unit: 'site light condition, from h/day of potential direct sun on the modelled day and the recorded tree crowns', claimRefs: u.claimIds.slice(), tier: u.tier, group: u.group, sources: u.sourceIds.length, assumption: conditions.length ? 'A-L1, A-L2, A-L3' : 'A-L1, A-L2', from: LIGHT_CLASSES.filter((k) => F.light.includes(k)) });
  }
  if (F.water && F.water.length) {
    const u = F.used.water, tol = F.tolerates || [], per = u.perSource.map((p) => uniq(p.value.flatMap((w) => WATER_SITE[w] || []))), all = uniq(per.flat()), agreed = new Set(all.filter((k) => per.every((s) => s.includes(k)))), refs = u.claimIds.slice(), from = F.water.slice();
    if (tol.includes('drought')) { agreed.add('dry'); refs.push(...F.used.tolerates.claimIds); from.push('drought tolerance stated'); } if (tol.includes('wet_soil') || tol.includes('winter_wet')) { agreed.add('wet'); refs.push(...F.used.tolerates.claimIds); from.push('wet-soil tolerance stated'); }
    rules.push({ field: 'soilMoisture', check: 'moisture', operator: 'in', value: SITE_MOISTURE.filter((k) => agreed.has(k)), disputed: SITE_MOISTURE.filter((k) => all.includes(k) && !agreed.has(k)), unit: null, claimRefs: uniq(refs), tier: u.tier, group: u.group, sources: u.sourceIds.length, assumption: 'A-M1', from });
  }
  if (F.soil && F.soil.includes('well_drained')) { const tol = F.tolerates || [], lifted = tol.includes('wet_soil') || tol.includes('clay_soil') || tol.includes('winter_wet'); rules.push({ field: 'drainage', check: 'drainage', operator: 'in', value: lifted ? ['poor', 'imperfect', 'moderate', 'well', 'rapid'] : ['moderate', 'well', 'rapid'], disputed: [], unit: null, claimRefs: uniq([...F.used.soil.claimIds, ...(lifted ? F.used.tolerates.claimIds : [])]), tier: F.used.soil.tier, group: F.used.soil.group, assumption: 'A-D1', from: ['well_drained', ...(lifted ? ['tolerates wet or clay soil'] : [])] }); }
  if (F.phRange) { const u = F.used.phRange; rules.push({ field: 'soilPH', check: 'ph', operator: 'range', value: u.agreed ? [{ min: u.agreed.min, max: u.agreed.max }] : [], disputed: u.agreed && u.agreed.min === F.phRange.min && u.agreed.max === F.phRange.max ? [] : [{ min: F.phRange.min, max: F.phRange.max }], unit: 'pH', claimRefs: u.claimIds.slice(), tier: u.tier, group: u.group, assumption: 'A-P1', from: [`pH ${F.phRange.min}–${F.phRange.max}${u.state === 'disagree' ? ' (sources apart)' : ''}`] }); }
  return rules;
}
const isNull = (v) => v === null || v === undefined || v === '';
// the light condition of one fragment, as far as the site model can say
export function siteLight(cond) {
  const h = cond.sunHours; if (isNull(h)) return null;
  return h >= 6 ? 'full_sun' : h >= 3 ? 'part_shade' : (cond.underCrownOf || []).length > 0 ? 'shade_under_canopy' : 'shade_no_canopy';
}
// one rule against the conditions of one fragment -> { state: supported | not_supported | unknown, why? }
export function testRule(rule, cond) {
  const S = { state: 'supported' }, N = { state: 'not_supported' }, U = (why) => ({ state: 'unknown', why });
  if (rule.operator === 'light_class') {
    const L = siteLight(cond); if (!L) return U('site_unknown');
    if (rule.value.includes(L)) { const c = (rule.conditions || []).find((x) => x.class === L); if (!c) return S; const m = cond[c.field]; return isNull(m) ? U('condition_unknown') : c.in.includes(m) ? S : N; }
    if ((rule.undetermined || []).includes(L)) return U('not_distinguishable');
    return (rule.disputed || []).includes(L) ? U('sources_differ') : N;
  }
  const v = cond[rule.field]; if (isNull(v)) return U('site_unknown');
  if (rule.operator === 'in') return rule.value.includes(v) ? S : (rule.disputed || []).includes(v) ? U('sources_differ') : N;
  if (rule.operator === 'range') { const inside = (list) => list.some((r) => v >= r.min && (r.max === null || v <= r.max)); return inside(rule.value) ? S : inside(rule.disputed || []) ? U('sources_differ') : N; }
  return U('plant_silent');
}
// one plant against one fragment -> { light, moisture, drainage, ph, combined, why: { check: reason } }
export function evalFragment(rules, cond) {
  const out = { why: {} }; let fail = false, unknown = false;
  for (const check of NICHE_FIELDS) {
    const rule = rules.find((r) => r.check === check);
    if (!rule) { out[check] = REQUIRED_FIELDS.includes(check) ? 'unknown' : 'not_applicable'; if (REQUIRED_FIELDS.includes(check)) { unknown = true; out.why[check] = 'plant_silent'; } continue; }
    const t = testRule(rule, cond); out[check] = t.state; if (t.state === 'not_supported') fail = true; else if (t.state === 'unknown') { unknown = true; out.why[check] = t.why; }
  }
  out.combined = fail ? 'not_supported' : unknown ? 'unknown' : 'supported'; return out;
}
const AREA_KEY = { supported: 'supported', not_supported: 'notSupported', unknown: 'unknown' };
// Area of a scope where one plant is supported / not supported / unknown, per check and combined, with the reasons for unknown.
// `per` (fragmentId -> combined state) feeds the mix-level union and intersection.
export function coverage(rules, ctx, { byBed = true, byClass = true } = {}) {
  const fields = {}, combined = emptyArea(), per = new Map(), beds = {}, classes = {}, why = {};
  for (const k of NICHE_FIELDS) fields[k] = { applies: REQUIRED_FIELDS.includes(k) || rules.some((r) => r.check === k), plantStates: rules.some((r) => r.check === k), area: emptyArea() };
  for (const f of ctx.fragments) {
    const e = evalFragment(rules, f.conditions); per.set(f.fragmentId, e.combined); combined[AREA_KEY[e.combined]] += f.areaM2;
    for (const k of NICHE_FIELDS) if (e[k] !== 'not_applicable') { fields[k].area[AREA_KEY[e[k]]] += f.areaM2; if (e[k] === 'unknown') { const r = UNKNOWN_REASONS[e.why[k]] || e.why[k]; (why[k] || (why[k] = {}))[r] = ((why[k] || {})[r] || 0) + f.areaM2; } }
    if (byBed) (beds[f.bedId] || (beds[f.bedId] = emptyArea()))[AREA_KEY[e.combined]] += f.areaM2;
    if (byClass) (classes[f.classKey] || (classes[f.classKey] = emptyArea()))[AREA_KEY[e.combined]] += f.areaM2;
  }
  for (const k of NICHE_FIELDS) { fields[k].area = roundArea(fields[k].area); fields[k].state = fields[k].applies ? areaState(fields[k].area) : 'not_applicable'; fields[k].unknownBecause = why[k] ? Object.fromEntries(Object.entries(why[k]).map(([r, a]) => [r, r4(a)])) : {}; }
  const c = roundArea(combined), t = ctx.areaM2 || 1;
  return { areaM2: ctx.areaM2, fields, combined: c, state: areaState(combined), per, byBed: Object.fromEntries(Object.entries(beds).map(([k, a]) => [k, roundArea(a)])), byClass: Object.fromEntries(Object.entries(classes).map(([k, a]) => [k, roundArea(a)])),
    failing: NICHE_FIELDS.filter((k) => fields[k].area.notSupported > 1e-6), mismatchShare: r4(c.notSupported / t), unknownShare: r4(c.unknown / t),
    closes: Math.abs(combined.supported + combined.notSupported + combined.unknown - ctx.areaM2) < 1e-3 };
}
// The four lists the review asked for, for one member on one scope: what was compared and fits, what is known not to fit,
// what is unknown (and why), and what was not compared at all. A plain reading of `coverage`; no new judgement.
export function conditionLedger(rules, cov, ctx) {
  const L = { compared: [], notSupported: [], unknown: [], notCompared: [] };
  for (const k of NICHE_FIELDS) { const f = cov.fields[k], rule = rules.find((r) => r.check === k);
    if (!f.applies) { L.notCompared.push({ what: FIELD_LABEL[k], why: 'the plant states no such need' }); continue; }
    if (f.area.supported > 1e-6) L.compared.push({ check: k, label: FIELD_LABEL[k], areaM2: f.area.supported, rule: rule ? rule.value : null });
    if (f.area.notSupported > 1e-6) L.notSupported.push({ check: k, label: FIELD_LABEL[k], areaM2: f.area.notSupported, rule: rule ? rule.value : null });
    if (f.area.unknown > 1e-6) L.unknown.push({ check: k, label: FIELD_LABEL[k], areaM2: f.area.unknown, because: f.unknownBecause }); }
  for (const [key, label] of NOT_COMPARED_SITE) { const F = ctx.fields && ctx.fields[key]; if (F && F.knownAreaM2 > 1e-6) L.notCompared.push({ what: label, why: 'the site states it; no comparison with plant records is defined in this version' }); }
  for (const [key, F] of Object.entries(ctx.customFields || {})) if (F.knownAreaM2 > 1e-6) L.notCompared.push({ what: F.label || key, why: 'a custom site field; no comparison is defined for it' });
  return L;
}
// Mix-level readings of member coverages. They are different questions and are never merged into one number:
//   anyMember    at least one member is supported there (union). One suited plant does not make the mix suited.
//   allMembers   every member is supported there (intersection).
//   everyRole    every REQUIRED role of the mix has at least one supported member there: a necessary condition for the
//                composition to be built as designed on that fragment, not a sufficient one (quantities and layers are
//                Phase 04). Optional roles do not enter this reading (R1, finding B8).
export function combine(ctx, members, { requiredRoles = null } = {}) {
  const any = emptyArea(), all = emptyArea(), roles = emptyArea(), every = uniq(members.map((m) => m.role)), roleIds = requiredRoles ? every.filter((r) => requiredRoles.includes(r)) : every, used = roleIds.length ? roleIds : every;
  const st = (list, frag, mode) => { let sup = 0, fail = 0, unk = 0; for (const m of list) { const s = m.per.get(frag); if (s === 'supported') sup++; else if (s === 'not_supported') fail++; else unk++; } if (mode === 'any') return sup ? 'supported' : unk ? 'unknown' : 'not_supported'; return fail ? 'not_supported' : unk ? 'unknown' : 'supported'; };
  for (const f of ctx.fragments) {
    any[AREA_KEY[st(members, f.fragmentId, 'any')]] += f.areaM2; all[AREA_KEY[st(members, f.fragmentId, 'all')]] += f.areaM2;
    const perRole = used.map((r) => st(members.filter((m) => m.role === r), f.fragmentId, 'any')); roles[AREA_KEY[perRole.includes('not_supported') ? 'not_supported' : perRole.includes('unknown') ? 'unknown' : 'supported']] += f.areaM2;
  }
  return { anyMember: roundArea(any), allMembers: roundArea(all), everyRole: roundArea(roles), areaM2: ctx.areaM2, rolesRead: used,
    labels: { anyMember: 'at least one member supported (union)', allMembers: 'every member supported (intersection)', everyRole: 'every required role has a supported member (necessary, not sufficient)' } };
}
// Coverage of one member, remembered per (context, rules): an edit that leaves a member's rules alone does not recompute it.
export function coverageOf(member, ctx, cache = null) {
  if (!cache) return coverage(member.nicheRules || [], ctx);
  const key = ctx.key + '|' + mark(member.nicheRules || []); let c = cache.get(key);
  if (c) { cache.hits = (cache.hits || 0) + 1; return c; }
  c = coverage(member.nicheRules || [], ctx); cache.set(key, c); cache.misses = (cache.misses || 0) + 1; return c;
}
// premise rules of a mix or of a composition structure ("meant for places under a tree crown") against the scope -> areas
export function premiseArea(premise, ctx) {
  const a = emptyArea();
  for (const f of ctx.fragments) { let fail = false, unknown = false;
    for (const p of premise) { const c = f.conditions; let s;
      if (p.field === 'underCrown') s = ((c.underCrownOf || []).length > 0) === (p.equals !== false && p.value !== 'open') ? 'supported' : 'not_supported';
      else { const v = c[p.field]; if (isNull(v)) s = 'unknown'; else if (p.in) s = p.in.includes(v) ? 'supported' : 'not_supported'; else if (p.min !== undefined || p.max !== undefined) s = (p.min === undefined || v >= p.min) && (p.max === undefined || v < p.max) ? 'supported' : 'not_supported'; else s = 'unknown'; }
      if (s === 'not_supported') fail = true; else if (s === 'unknown') unknown = true; }
    a[AREA_KEY[fail ? 'not_supported' : unknown ? 'unknown' : 'supported']] += f.areaM2; }
  return roundArea(a);
}
