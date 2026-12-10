// Phase 03.1 · one member of a mix: a plant in a role, with the design parameters a placement step needs.
//
// A member separates three things that are easy to blur:
//   plant facts        what sources say about the species (claims; never edited here)
//   design parameters  one operational radius, one operational height, a spacing, a proportion: CHOSEN for this mix.
//                      Each records where it came from (parameterBasis):
//                        claim_derived      computed here from claims, by the stated rule below
//                        user_selected      chosen or confirmed by the user
//                        provisional        proposed by the engine from a stated rule, to be confirmed (R1)
//                        model_proposed     proposed by a language model as a design parameter, to be confirmed (R1)
//                        design_assumption  a placeholder of the offline prototype, to be confirmed or replaced
//                        size_derived       a count computed from a chosen cover share and the operational radius (R1)
//                        unknown            nothing gives it; left empty
//   niche rules        the comparable tolerances read from the claims (niche.js), with their claim ids
//
// Rules for the claim-derived sizes (a selection rule, stated; not a botanical statement):
//   heightM  the midpoint of the height range EVERY source read includes (facts.js, rule A-S1)
//   radiusM  half the midpoint of the spread range every source read includes
// Where the sources are apart there is NO agreed size (R1, finding B1): the value stays null and the recorded values are
// listed under `sizeOptions` for someone to choose from. Nothing is filled from a default, and no figure from any other
// software is used as if it were a plant fact.
//
// PROPORTION (R1, finding B10). A member's share is one of two different things, and the mix says which:
//   count   the designer chose a share of the NUMBER of plants. It stays what it is when the plant is replaced.
//   cover   the designer chose a share of the GROUND. The relative count is then derived: cover share / (pi r²); it is
//           recomputed when the radius changes, and it is null (not guessed) while the member has no radius.
import { plantFacts, regionalEvidence } from './facts.js';
import { nicheRules } from './niche.js';
import { r3, uniq, isNum } from './util.js';

export const BASIS_KINDS = ['claim_derived', 'user_selected', 'provisional', 'model_proposed', 'design_assumption', 'size_derived', 'unknown'];
export const UNCONFIRMED_KINDS = ['provisional', 'model_proposed', 'design_assumption'];
export const PROPORTION_INTENTS = ['count', 'cover'];
const mid = (r) => r3((r.min + r.max) / 2);

function sized(F, key, field, toValue, word) {
  const u = F.used[key]; if (!u) return { value: null, basis: { field, kind: 'unknown', refs: [], note: `no ${word} claim` }, options: [] };
  const options = u.perSource.map((p) => ({ claimId: p.claimIds[0], claimIds: p.claimIds, sourceId: p.sourceId, place: p.place, tier: p.tier, min: p.value.min, max: p.value.max, measure: p.value.measure || null, [field]: toValue(p.value) }));
  const where = u.group === 'all' ? `all sources read: ${u.sourceIds.join(', ')}` : u.group === 'local' ? 'regional records' : 'records from elsewhere only';
  if (u.agreed) return { value: toValue(u.agreed), options, basis: { field, kind: 'claim_derived', refs: u.claimIds.slice(), note: `${field === 'radiusM' ? 'half the midpoint' : 'midpoint'} of ${u.agreed.min}–${u.agreed.max} m, the ${word} ${u.state === 'single' ? 'one source gives' : u.state === 'near' ? 'between two sources that lie within 25 % of each other' : `range all ${u.perSource.length} sources include`} (${where}${u.cultivarOnly ? '; cultivar records only' : ''}${u.measures && u.measures.length ? '; ' + u.measures.join(', ') : ''}); an operational ${field === 'radiusM' ? 'radius' : 'height'} for this mix, not a plant fact` } };
  return { value: null, options, basis: { field, kind: 'unknown', refs: u.claimIds.slice(), note: `the sources are apart (${options.map((o) => `${o.sourceId}: ${o.min === o.max ? o.min : o.min + '–' + o.max} m`).join('; ')}); no agreed ${word} by rule A-S1: choose one of the recorded values` } };
}
export function operational(F) {
  const h = sized(F, 'heightM', 'heightM', mid, 'height'), r = sized(F, 'spreadM', 'radiusM', (x) => r3(mid(x) / 2), 'spread');
  return { heightM: h.value, radiusM: r.value, basis: [h.basis, r.basis], sizeOptions: { heightM: h.options, radiusM: r.options }, apart: [...(h.value === null && h.options.length ? ['heightM'] : []), ...(r.value === null && r.options.length ? ['radiusM'] : [])] };
}
export function setParameter(m, field, value, kind, refs = [], note = null) {
  m[field] = value; const i = m.parameterBasis.findIndex((b) => b.field === field), b = { field, kind, refs: refs.slice(), ...(note ? { note } : {}) };
  if (i >= 0) m.parameterBasis[i] = b; else m.parameterBasis.push(b); return m;
}
export const basisOf = (m, field) => m.parameterBasis.find((b) => b.field === field) || { field, kind: 'unknown', refs: [] };
export const footprintM2 = (m) => (isNum(m.radiusM) && m.radiusM > 0 ? Math.PI * m.radiusM * m.radiusM : null);
const WHO = { user: 'user_selected', model: 'model_proposed', prototype: 'design_assumption' };
// Write the relative count that follows from the member's proportion. One member at a time: nothing here looks at the others,
// so changing one member never moves another member's number.
export function applyProportion(m) {
  const p = m.proportion; if (!p) return m;
  if (p.intent === 'count') return setParameter(m, 'weight', p.value, p.confirmed ? 'user_selected' : WHO[p.by] || 'design_assumption', p.refs || [], p.note || `a share of the number of plants, chosen by the ${p.by === 'model' ? 'model as a design proposal' : p.by === 'prototype' ? 'offline prototype as a placeholder' : 'user'}`);
  const fp = footprintM2(m);
  if (fp) return setParameter(m, 'weight', r3(p.value / fp), 'size_derived', basisOf(m, 'radiusM').refs || [], `derived: cover share ${p.value} / footprint of r = ${m.radiusM} m (pi r²). The cover share is the design choice (${p.basis}${p.by ? ', by the ' + p.by : ''}); this count follows from it and changes with the radius`);
  return setParameter(m, 'weight', null, 'unknown', [], `a cover share (${p.value}) was chosen; a count cannot be derived from it until this member has an operational radius`);
}
// Build (or rebuild) the plant-derived part of a member. Role, proportion, spacing and other choices come in through `keep`.
export function buildMember(store, region, plantId, { id, role = null, roleId = null, weight = 1, proportion = null, keep = {} } = {}) {
  const F = plantFacts(store, plantId, region); if (!F) return null;
  const op = operational(F), rules = nicheRules(F), basis = op.basis.slice();
  const m = { id, plantId: F.plantId, plantName: F.plant.name, role, roleId, weight, radiusM: op.radiusM, heightM: op.heightM, spacing: null, clusterRadiusM: null,
    claimRefs: uniq([...rules.flatMap((r) => r.claimRefs), ...basis.flatMap((b) => b.refs), ...regionalEvidence(F).refs.slice(0, 6)]),
    parameterBasis: basis, nicheRules: rules.map((r) => ({ field: r.field, operator: r.operator, value: r.value, disputed: r.disputed || [], ...(r.undetermined && r.undetermined.length ? { undetermined: r.undetermined } : {}), ...(r.from ? { from: r.from } : {}), ...(r.conditions && r.conditions.length ? { conditions: r.conditions } : {}), unit: r.unit, claimRefs: r.claimRefs, check: r.check, assumption: r.assumption, tier: r.tier, group: r.group })) };
  if (op.apart.length) m.sizeOptions = Object.fromEntries(op.apart.map((k) => [k, op.sizeOptions[k]]));
  basis.push({ field: 'spacing', kind: 'unknown', refs: [], note: 'not selected' }, { field: 'clusterRadiusM', kind: 'unknown', refs: [], note: 'not selected' });
  // choices carried over from an earlier state of this member (a user's radius stays the user's)
  for (const k of ['radiusM', 'heightM', 'spacing', 'clusterRadiusM']) if (keep[k] && keep[k].kind && keep[k].kind !== 'claim_derived' && keep[k].kind !== 'unknown') setParameter(m, k, keep[k].value, keep[k].kind, keep[k].refs || [], keep[k].note || null);
  if (proportion) { m.proportion = { ...proportion }; applyProportion(m); }
  return m;
}
