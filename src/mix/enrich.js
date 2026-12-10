// Phase 03.1 R1 · the Living Knowledge loop:  new plant -> knowledge enrichment -> refresh the member -> revalidate the mix.
//
// A plant does not need a profile to be in a mix. What it needs is the handful of records THIS mix uses. This module
// answers "what would this mix need to know about its members?" and turns an answer into knowledge events:
//
//   knowledgeNeeds(mix, ...)     per member: which records the current mix lacks, what each is needed for, and the shape a
//                                claim on that field takes. Nothing is asked that the mix does not use.
//   enrichmentEvents(items, ...) one or several claims on one plant -> knowledge events, each with its source, its context
//                                and its status. A claim from a model with no source is kept as `model_unsourced`; one with
//                                a source the model names is `model_cited_unverified`. Both are PENDING: nothing is computed
//                                from them until the user accepts them (store.isPending). Nothing typed here is ever
//                                "verified": verification is a review of a source, not a field.
//
// After the events are applied, session.planRefresh() rebuilds the affected member from the grown knowledge (edit.js,
// refresh_member) and the mix is validated again. Knowledge and design stay two records: each can be previewed, confirmed
// and undone on its own.
import { plantFacts, regionalEvidence } from './facts.js';
import { basisOf } from './member.js';
import { MixError, slug, clone } from './util.js';

// how a claim on each field is written (the typed shapes facts.js reads). Kept small: only what a mix computes with.
export const CLAIM_SHAPES = {
  exposure: { value: { kind: 'categorical', data: ['exposure:full_sun', 'exposure:part_sun_part_shade', 'exposure:filtered_shade', 'exposure:deep_shade'] }, note: 'any subset; exposure:full_sun_only_if_soil_kept_moist for a conditional full sun' },
  water_drainage: { value: { kind: 'categorical', data: ['water:dry', 'water:average', 'water:moist', 'water:wet'] }, note: 'any subset' },
  mature_spread: { value: { kind: 'quantitative', data: { min: 0.3, max: 0.6, unit: 'm', measure: 'what the source measures, e.g. "10-year size"' } }, note: 'metres; min = max for a single figure' },
  mature_height: { value: { kind: 'quantitative', data: { min: 0.3, max: 0.5, unit: 'm' } }, note: 'metres' },
  hardiness_zone: { value: { kind: 'quantitative', data: { min: 5, max: 9, unit: 'USDA' } }, note: 'unit names the SYSTEM: "USDA", "Canadian", or the scale the source uses; systems are never converted' },
  seasonal_interest: { value: { kind: 'categorical', data: { flowering_months: [7, 8], evergreen: false, flower_colour: ['green'] } }, note: 'months only where the source gives months; otherwise flowering_seasons: ["summer"] with resolution: "season"' },
  regional_selection: { value: { kind: 'categorical', data: { programme: 'name of the regional programme', list: 'name of its list' } }, note: 'a regional recommendation; needs a place of the region' },
  soil_type: { value: { kind: 'categorical', data: ['soil:well_drained'] }, note: 'a pH range is read only from two numbers after "pH" in the statement' },
};
const NEED = {
  light: { field: 'exposure', label: 'light exposure', neededFor: 'site comparison: light (required)', required: true },
  water: { field: 'water_drainage', label: 'soil moisture tolerance', neededFor: 'site comparison: soil moisture (required)', required: true },
  spreadM: { field: 'mature_spread', label: 'spread', neededFor: 'placement: operational radius', required: true },
  heightM: { field: 'mature_height', label: 'height', neededFor: 'layer sequence', required: false },
  usda: { field: 'hardiness_zone', label: 'hardiness (USDA system)', neededFor: 'regional check: hardiness against the site\'s USDA-approach zone', required: false },
};

// What the current mix would need to know. -> [{ memberId, plantId, plantName, key, field, label, neededFor, required, state, detail, shape }]
export function knowledgeNeeds(mix, store, region, { memberId = null } = {}) {
  const out = [];
  for (const m of mix.members) {
    if (memberId && m.id !== memberId) continue; const F = plantFacts(store, m.plantId, region); if (!F) continue;
    const add = (key, state, detail, extra = {}) => out.push({ memberId: m.id, plantId: m.plantId, plantName: F.plant.name, key, ...NEED[key], ...extra, state, detail, shape: CLAIM_SHAPES[(extra.field || (NEED[key] || {}).field)] || null });
    for (const key of ['light', 'water', 'spreadM', 'heightM']) {
      const u = F.used[key];
      if (!u) { if (key === 'spreadM' && basisOf(m, 'radiusM').kind !== 'unknown' && m.radiusM !== null) continue; if (key === 'heightM' && m.heightM !== null) continue; add(key, 'missing', `no usable claim gives the ${NEED[key].label} of this plant`); }
      else if ((key === 'spreadM' || key === 'heightM') && u.state === 'disagree' && m[key === 'spreadM' ? 'radiusM' : 'heightM'] === null) add(key, 'sources_apart', `${u.perSource.length} sources give values that are apart (rule A-S1): choose one of them for this mix, or add a source that settles it`, { required: key === 'spreadM', choose: u.perSource.map((p) => ({ claimId: p.claimIds[0], sourceId: p.sourceId, min: p.value.min, max: p.value.max })) });
      else if (u.group === 'other') add(key, 'non_local_only', `recorded only for another region (${u.tiers.join(', ')}): usable, and a regional record would be better`, { required: false });
    }
    if (region.hardiness && region.hardiness.usda && region.hardiness.usda.compared && !F.used.usda) add('usda', 'missing', 'no claim gives hardiness on the USDA scale; the site has a USDA-approach zone on record');
    const ev = regionalEvidence(F); if (!ev.supports) out.push({ memberId: m.id, plantId: m.plantId, plantName: F.plant.name, key: 'regional', field: 'regional_selection', label: 'a regional record', neededFor: 'regional applicability (now unknown; not a finding against the plant)', required: false, state: 'missing', detail: ev.enrich, shape: CLAIM_SHAPES.regional_selection });
    if (F.coarse.includes('floweringMonths')) out.push({ memberId: m.id, plantId: m.plantId, plantName: F.plant.name, key: 'floweringMonths', field: 'seasonal_interest', label: 'flowering months', neededFor: 'season view; any request about how long it flowers', required: false, state: 'coarse', detail: `only season words are recorded (${F.floweringSeasons.join(', ')}); they prove no month`, shape: CLAIM_SHAPES.seasonal_interest });
    for (const p of F.pending) out.push({ memberId: m.id, plantId: m.plantId, plantName: F.plant.name, key: 'pending', field: p.field, label: 'a model statement waiting for the user', neededFor: 'nothing is computed from it until it is accepted', required: false, state: 'pending_model_statement', detail: `${p.claimId} (${p.status})`, shape: null, claimId: p.claimId });
  }
  return out;
}

// items: [{ field, value, statement, place?, context?, source?: { id } | { url, title, accessed?, locator? }, neededFor? }]
// by: 'user' (their own statement, or a source they cite) | 'model' (a model's statement: pending until accepted)
export function enrichmentEvents(store, plantId, items, { by = 'user', mixRef = null } = {}) {
  if (!['user', 'model'].includes(by)) throw new MixError('BAD_EVENT', 'knowledge comes from the user or from a model');
  if (!Array.isArray(items) || !items.length) throw new MixError('BAD_EVENT', 'nothing to add');
  const events = [], sources = new Map();
  for (const it of items) {
    if (!it || !it.field || !it.statement) throw new MixError('BAD_EVENT', 'each item needs a field and a statement');
    for (const k of Object.keys(it)) if (!['field', 'value', 'statement', 'place', 'context', 'source', 'neededFor', 'original'].includes(k)) throw new MixError('BAD_EVENT', `unexpected key "${k}" in a knowledge item (a status or "verified" cannot be handed in)`);
    let src = null;
    if (it.source && it.source.id) src = { id: it.source.id, url: it.source.url || null, accessed: it.source.accessed || null, locator: it.source.locator || null };
    else if (it.source && (it.source.url || it.source.title)) { const id = 'my:src:' + slug(it.source.title || it.source.url).slice(0, 48); if (!store.source(id) && !sources.has(id)) { if (!it.source.title) throw new MixError('BAD_EVENT', 'a cited source needs a title'); sources.set(id, { type: 'add_source', source: { id, title: it.source.title, url: it.source.url || null, type: by === 'model' ? 'model_cited' : 'user_cited', accessed: it.source.accessed || null } }); } src = { id, url: it.source.url || null, accessed: it.source.accessed || null, locator: it.source.locator || null }; }
    events.push({ type: 'add_claim', claim: { subject: plantId, field: it.field, value: it.value === undefined ? null : clone(it.value), statement: it.statement, place: it.place || null, context: it.context ? clone(it.context) : undefined, source: src || undefined, proposedBy: by, neededFor: it.neededFor || undefined, original: it.original || undefined, mixRef: mixRef || undefined } });
  }
  return [...sources.values(), ...events];
}
