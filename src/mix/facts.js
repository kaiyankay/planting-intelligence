// Phase 03.1 · from claims to the few typed facts the engine can compute with.
//
// A claim keeps the value its source gave, in the source's own shape. Only where an algorithm needs a number or a category is
// that value read into a typed form here (normalize). A plant has many claims on one field, from different sources and
// regions. Which of them are read, and how several are put together, is a stated RULE, not a judgement of quality (R1):
//
//   1. usable claims only: retired and user-excluded ones are left out, and so is every statement made by a model that the
//      user has not accepted (store.isPending);
//   2. claims on the species before claims on one cultivar (a cultivar's size is not the species' size);
//   3. LOCAL claims, if there are any: everything recorded for Metro Vancouver, BC or the coastal Pacific Northwest, taken
//      TOGETHER. A Metro Vancouver figure does not outrank a Pacific Northwest one: being nearer does not make one number
//      right. Only when nothing local exists are the claims from elsewhere read, and the fact says so (group: other).
//      SIZES (height, spread) are read from ALL sources, wherever they were recorded (group: all): a regional figure that
//      stands apart from every other source is a disagreement to show, not the answer;
//   4. one source is one voice: several claims of the SAME source on a field are read together (they complement each other);
//      different sources are never merged into one figure by taking the widest range:
//        categories (light, water ...)  `agreed` = what every source states, `disputed` = what only some state;
//        ranges (height, spread, pH)    `agreed` = the range every source includes (rule A-S1, below), or null when the
//                                       sources are apart; `value` keeps the whole recorded span for description only;
//        flowering                      months only from claims that give months. Season words ("spring, summer") are kept
//                                       as seasons and are never expanded into months.
//
//   A-S1  Sizes from several sources count as one size only where their ranges overlap, or lie within 25 % of each other
//         (then the agreed range is the gap between them). Otherwise there is no agreed size: the member has no operational
//         radius until someone chooses one of the recorded values.
//
// Five things that are easy to blur stay apart: flowering period · whether the flower is a display at all (a grass has an
// inflorescence, a fern has none) · evergreen foliage · winter structure (standing seed heads, coloured stems) · a record
// of flowering in winter. Each fact carries the ids of the claims behind it. A field with no usable claim is absent and
// listed in `gaps`: unknown stays unknown.
import { tierOf } from './region.js';
import { isNum, uniq } from './util.js';

const tail = (id) => String(id).split(':').slice(1).join(':');
const arr = (v) => (v === null || v === undefined ? [] : Array.isArray(v) ? v : [v]);
// `shade` is the bare word of a source whose scale has only sun / part sun / shade: shade of an unstated kind
const LIGHT = { 'exposure:full_sun': 'full_sun', 'exposure:full_sun_only_if_soil_kept_moist': 'full_sun', 'exposure:part_sun_part_shade': 'part_shade', 'exposure:shade': 'shade', 'exposure:filtered_shade': 'filtered_shade', 'exposure:deep_shade': 'deep_shade' };
export const LIGHT_CLASSES = ['full_sun', 'part_shade', 'shade', 'filtered_shade', 'deep_shade'];
export const SIZE_TOLERANCE = 0.25;
export const SEASONS = ['winter', 'spring', 'summer', 'fall'];
const M_PER = { m: 1, cm: 0.01, mm: 0.001 };
const GRAMINOID = ['grass', 'sedge', 'rush'];
export const WINTER_STRUCTURE_KINDS = ['persistent_inflorescence', 'stem_or_bark_colour'];

function range(d, single) {
  if (!d || typeof d !== 'object') return null; const k = M_PER[d.unit] ?? (String(d.unit || '').startsWith('m') ? 1 : null); if (k === null) return null;
  let min = isNum(d.min) ? d.min : null, max = isNum(d.max) ? d.max : null;
  for (const key of single) if (isNum(d[key])) { min = min ?? d[key]; max = max ?? d[key]; }
  if (min === null && max === null) return null; if (min === null) min = max; if (max === null) max = min; if (min > max) [min, max] = [max, min];
  return { min: min * k, max: max * k, measure: d.measure || null };
}
// claim -> typed reading, or null when the value is not one the engine computes with. The claim itself is never changed.
export function normalize(c) {
  const v = c.value || {}, d = v.data;
  switch (c.field) {
    case 'exposure': { const light = uniq(arr(d).map((x) => LIGHT[x]).filter(Boolean)); return light.length ? { light, lightCondition: arr(d).includes('exposure:full_sun_only_if_soil_kept_moist') && !arr(d).includes('exposure:full_sun') ? { class: 'full_sun', needs: 'moist soil', text: 'full sun only where the soil stays moist' } : null } : null; }
    case 'water_drainage': { const water = uniq(arr(d).map(tail).filter((x) => ['dry', 'average', 'moist', 'wet', 'wide_range'].includes(x))); return water.length ? { water } : null; }
    case 'soil_type': {
      // "acidic" / "alkaline" are coarse tags (a source giving pH 6.0–8.0 was tagged alkaline): they are kept as description and
      // never compared. A pH RANGE is read only where the claim's own statement gives two numbers after "pH".
      const soil = uniq(arr(d).map(tail)), m = /\bpH\s*(\d+(?:\.\d+)?)\s*[–-]\s*(\d+(?:\.\d+)?)/.exec(c.statement || ''), o = {}; if (soil.length) o.soil = soil;
      if (m && Number(m[1]) < Number(m[2]) && Number(m[2]) <= 14) o.phRange = { min: Number(m[1]), max: Number(m[2]) };
      return Object.keys(o).length ? o : null;
    }
    case 'resistances': { const tolerates = uniq(arr(d).map(tail)); return tolerates.length ? { tolerates } : null; }
    case 'mature_height': { const r = range(d, ['height_m', 'typical_max_m']); return r ? { heightM: r } : null; }
    case 'mature_spread': { const r = range(d, ['spread_m']); return r ? { spreadM: r } : null; }
    case 'hardiness_zone': {
      // every hardiness system is its own scale: USDA zones, Canadian zones and RHS ratings are never converted into each other
      if (!d || typeof d !== 'object') return null; const unit = String(d.unit || '');
      if (unit === 'USDA') { const min = isNum(d.min) ? d.min : isNum(d.usda_min) ? d.usda_min : null, max = isNum(d.max) ? d.max : null; return min === null && max === null ? null : { usda: { min, max } }; }
      if (/^canad/i.test(unit)) { const min = isNum(d.min) ? d.min : null, max = isNum(d.max) ? d.max : null; return min === null && max === null ? null : { canadianZone: { min, max } }; }
      return d.rating || isNum(d.min) || isNum(d.max) ? { otherScale: { scale: unit || 'unnamed', rating: d.rating ?? null, min: isNum(d.min) ? d.min : null, max: isNum(d.max) ? d.max : null } } : null;
    }
    case 'seasonal_interest': {
      if (!d || typeof d !== 'object' || Array.isArray(d)) return null; const o = {};
      const seasonOnly = d.resolution === 'season' || (!Array.isArray(d.flowering_months) && Array.isArray(d.flowering_seasons));
      if (seasonOnly && Array.isArray(d.flowering_seasons)) { const s = uniq(d.flowering_seasons.map((x) => (x === 'autumn' ? 'fall' : String(x).toLowerCase())).filter((x) => SEASONS.includes(x))); if (s.length) o.floweringSeasons = s; }
      else if (Array.isArray(d.flowering_months) && d.flowering_months.every((m) => Number.isInteger(m) && m >= 1 && m <= 12)) o.floweringMonths = uniq(d.flowering_months).sort((a, b) => a - b);
      if (typeof d.evergreen === 'boolean') o.evergreen = d.evergreen; else if (typeof d.evergreen === 'string') o.evergreenNote = d.evergreen;
      // winter interest is typed (by the layer that wrote it, or by data/knowledge/src/value_typing.json). An untyped one is description only.
      if (d.winter_interest) o.winterInterest = [{ kind: d.winter_interest_kind || (c.typed && c.typed.winterInterest && c.typed.winterInterest.kind) || 'untyped', note: d.winter_interest === true ? null : String(d.winter_interest) }];
      if (d.fall_colour) o.fallColour = d.fall_colour === true ? true : String(d.fall_colour);
      if (Array.isArray(d.flower_colour)) o.flowerColours = d.flower_colour.map((x) => String(x).toLowerCase());
      if (Array.isArray(d.foliage_colour)) o.foliageColours = d.foliage_colour.map((x) => String(x).toLowerCase());
      if (d.fruit) o.fruit = String(d.fruit);
      return Object.keys(o).length ? o : null;
    }
    // R3.2 · characteristics a planting system asks for (USDA PLANTS layer; any layer may write the same fields)
    case 'active_growth_period': { const ss = d && Array.isArray(d.seasons) ? uniq(d.seasons.map((x) => String(x).toLowerCase()).filter((x) => SEASONS.includes(x))) : []; return ss.length ? { growthSeasons: ss } : null; }
    case 'nitrogen_fixation': { const l = d && d.level ? String(d.level).toLowerCase() : null; return l ? { nFixation: l } : null; }
    case 'lifespan': { const k = d && d.class ? String(d.class).toLowerCase() : null, du = d && Array.isArray(d.durations) ? d.durations.map((x) => String(x).toLowerCase()) : []; return k || du.length ? { lifespan: { class: k, durations: du } } : null; }
    case 'drought_tolerance': { const l = d && d.level ? String(d.level).toLowerCase() : null; return l ? { droughtTolerance: l } : null; }
    case 'seed_spread_rate': { const r = d && d.rate ? String(d.rate).toLowerCase() : null; return r ? { seedSpread: r } : null; }
    case 'habit': { const habit = uniq(arr(d).map(tail)); return habit.length ? { habit } : null; }
    case 'form': { const form = uniq(arr(d).map(tail)); return form.length ? { form } : null; }
    case 'landscape_use': { const uses = uniq(arr(d).map(tail)); return uses.length ? { uses } : null; }
    case 'ecological_value': { const ecology = uniq(arr(d).map(tail)); return ecology.length ? { ecology } : null; }
    case 'invasive_status': { const s = arr(d).map(tail)[0]; return s ? { invasive: s } : null; }
    case 'maintenance_level': { const s = arr(d).map(tail)[0]; return s ? { maintenance: s } : null; }
    case 'growth_rate': { const s = arr(d).map(tail)[0]; return s ? { growthRate: s } : null; }
    case 'behaviour_with_others': return d && typeof d === 'object' && (d.spread || d.spreads) ? { spreads: String(d.spread || d.spreads) } : null;
    case 'in_vancouver_street_tree_list': return { localPresence: { kind: 'street_tree_list' } };
    case 'vancouver_context': {
      if (!d || typeof d !== 'object') return null;
      if (isNum(d.public_trees_count)) return { localPresence: { kind: 'public_inventory', n: d.public_trees_count } };
      if (isNum(d.licensed_verifiable_observations)) return { localPresence: { kind: 'sightings', n: d.licensed_verifiable_observations } };
      return null;
    }
    // Knowledge Base Expansion · GBIF occurrence records inside a box around the region: presence (mostly wild or naturalised), never suitability
    case 'regional_occurrence': return d && isNum(d.n) && d.n > 0 ? { localPresence: { kind: 'sightings', n: d.n } } : null;
    case 'regional_selection': return d && d.programme ? { regionalSelection: { programme: d.programme, list: d.list || null } } : null;
    case 'origin_status': return d && d.status ? { originStatus: String(d.status), originPlace: c.place } : null;
    default: return null;
  }
}

const FACT_KEYS = ['light', 'water', 'soil', 'phRange', 'tolerates', 'heightM', 'spreadM', 'usda', 'canadianZone', 'floweringMonths', 'floweringSeasons', 'evergreen', 'winterInterest', 'fallColour', 'flowerColours', 'habit', 'form', 'uses', 'ecology', 'invasive', 'maintenance', 'growthRate', 'spreads', 'growthSeasons', 'nFixation', 'lifespan', 'seedSpread', 'droughtTolerance'];
const SET_KEYS = new Set(['growthSeasons', 'light', 'water', 'soil', 'tolerates', 'flowerColours', 'floweringSeasons', 'habit', 'form', 'uses', 'ecology']);
const RANGE_KEYS = new Set(['heightM', 'spreadM', 'phRange']);
const FIELD_OF = { growthSeasons: 'active_growth_period', nFixation: 'nitrogen_fixation', lifespan: 'lifespan', seedSpread: 'seed_spread_rate', droughtTolerance: 'drought_tolerance', light: 'exposure', water: 'water_drainage', soil: 'soil_type', phRange: 'soil_type', tolerates: 'resistances', heightM: 'mature_height', spreadM: 'mature_spread', usda: 'hardiness_zone', canadianZone: 'hardiness_zone', floweringMonths: 'seasonal_interest', floweringSeasons: 'seasonal_interest', evergreen: 'seasonal_interest', winterInterest: 'seasonal_interest', flowerColours: 'seasonal_interest', habit: 'habit', form: 'form', uses: 'landscape_use', ecology: 'ecological_value', invasive: 'invasive_status' };
// the facts an engine operation may need; a plant without one of them shows it as a gap
export const CORE_FACTS = ['light', 'water', 'heightM', 'spreadM', 'floweringMonths', 'evergreen', 'usda'];
const LOCAL_TIERS = ['direct', 'regional'], TIER_ORDER = ['direct', 'regional', 'broader', 'elsewhere', 'none'];

// several ranges -> what all of them include (rule A-S1), with how they stand to each other
export function agreeRanges(list, tolerance = SIZE_TOLERANCE) {
  const env = { min: Math.min(...list.map((r) => r.min)), max: Math.max(...list.map((r) => r.max)) };
  if (list.length === 1) return { state: 'single', agreed: { min: list[0].min, max: list[0].max }, envelope: env };
  const lo = Math.max(...list.map((r) => r.min)), hi = Math.min(...list.map((r) => r.max));
  if (lo <= hi) return { state: 'agree', agreed: { min: lo, max: hi }, envelope: env };
  if ((lo - hi) / lo <= tolerance) return { state: 'near', agreed: { min: hi, max: lo }, envelope: env, gap: (lo - hi) / lo };
  return { state: 'disagree', agreed: null, envelope: env, gap: (lo - hi) / lo };
}

// All typed facts of one plant for one region, with their claim ids. Cached per store revision.
export function plantFacts(store, plantId, region) {
  plantId = store.plantId(plantId) || plantId;
  const key = plantId + '|' + region.regionId; if (store._facts.has(key)) return store._facts.get(key);
  const plant = store.plant(plantId); if (!plant) return null;
  const claims = store.claimsOf(plantId), read = [];
  for (const c of claims) { const n = normalize(c); if (n) read.push({ c, n, tier: tierOf(region, c.place, store.places), cultivar: !!(c.context && c.context.cultivar) }); }
  const F = { plantId, plant, gaps: [], coarse: [], used: {}, all: {}, regional: [], claimCount: claims.length, tiersSeen: uniq(claims.map((c) => tierOf(region, c.place, store.places))) };
  for (const k of FACT_KEYS) {
    const have = read.filter((x) => x.n[k] !== undefined && x.n[k] !== null); if (!have.length) { if (CORE_FACTS.includes(k)) F.gaps.push(k); continue; }
    const species = have.filter((x) => !x.cultivar), pool = species.length ? species : have, local = pool.filter((x) => LOCAL_TIERS.includes(x.tier)), sizes = k === 'heightM' || k === 'spreadM', use = sizes ? pool : local.length ? local : pool;
    F.all[k] = have.map((x) => ({ claimId: x.c.id, tier: x.tier, place: x.c.place, sourceId: x.c.source && x.c.source.id, cultivar: x.c.context ? x.c.context.cultivar : null, value: x.n[k] }));
    const tiers = uniq(use.map((x) => x.tier)).sort((a, b) => TIER_ORDER.indexOf(a) - TIER_ORDER.indexOf(b));
    const u = { group: sizes ? 'all' : local.length ? 'local' : 'other', tier: tiers[0], tiers, claimIds: use.map((x) => x.c.id), sourceIds: uniq(use.map((x) => x.c.source && x.c.source.id)), cultivarOnly: !species.length, otherTiers: uniq(pool.filter((x) => !use.includes(x)).map((x) => x.tier)),
      perClaim: use.map((x) => ({ claimId: x.c.id, sourceId: x.c.source && x.c.source.id, place: x.c.place, tier: x.tier, value: x.n[k], evidenceStatus: store.statusOf(x.c), ...(k === 'light' && x.n.lightCondition ? { condition: x.n.lightCondition } : {}) })) };
    // one source = one voice: its claims on this field are read together before sources are compared
    const groups = new Map(); for (const x of use) { const s = (x.c.source && x.c.source.id) || '?'; (groups.get(s) || groups.set(s, []).get(s)).push(x); }
    const voices = [...groups].map(([sourceId, xs]) => ({ sourceId, claimIds: xs.map((x) => x.c.id), place: xs[0].c.place, tier: xs[0].tier, xs }));
    if (SET_KEYS.has(k)) { for (const v of voices) v.value = uniq(v.xs.flatMap((x) => x.n[k])); u.value = uniq(voices.flatMap((v) => v.value)); u.agreed = u.value.filter((val) => voices.every((v) => v.value.includes(val))); u.disputed = u.value.filter((val) => !u.agreed.includes(val)); u.disagreement = u.disputed.length > 0;
      if (k === 'light') u.conditions = use.filter((x) => x.n.lightCondition).map((x) => ({ ...x.n.lightCondition, claimId: x.c.id, sourceId: x.c.source && x.c.source.id })); }
    else if (RANGE_KEYS.has(k)) { for (const v of voices) v.value = { min: Math.min(...v.xs.map((x) => x.n[k].min)), max: Math.max(...v.xs.map((x) => x.n[k].max)), measure: uniq(v.xs.map((x) => x.n[k].measure).filter(Boolean)).join('; ') || null }; const a = agreeRanges(voices.map((v) => v.value)); u.value = a.envelope; u.agreed = a.agreed; u.state = a.state; u.disagreement = a.state === 'disagree' || a.state === 'near'; u.measures = uniq(use.map((x) => x.n[k].measure).filter(Boolean)); }
    else if (k === 'usda' || k === 'canadianZone') { const mins = use.map((x) => x.n[k].min).filter(isNum), maxs = use.map((x) => x.n[k].max).filter(isNum); u.value = { min: mins.length ? Math.min(...mins) : null, max: maxs.length ? Math.max(...maxs) : null }; u.agreed = { min: mins.length ? Math.max(...mins) : null, max: maxs.length ? Math.min(...maxs) : null }; u.disagreement = uniq(mins).length > 1 || uniq(maxs).length > 1; }
    else if (k === 'floweringMonths') { for (const v of voices) v.value = uniq(v.xs.flatMap((x) => x.n[k])); u.value = uniq(use.flatMap((x) => x.n[k])).sort((a, b) => a - b); u.agreed = u.value.filter((m) => voices.every((v) => v.value.includes(m))); u.disagreement = u.agreed.length !== u.value.length; u.resolution = 'month'; }
    else if (k === 'evergreen') { const vals = uniq(use.map((x) => x.n[k])); u.value = vals.length === 1 ? vals[0] : null; u.disagreement = vals.length > 1; if (u.disagreement) u.note = 'sources disagree; treated as unknown'; }
    else if (k === 'winterInterest') { u.value = use.flatMap((x) => x.n[k].map((w) => ({ ...w, claimId: x.c.id }))); u.disagreement = false; }
    else { u.value = use[0].n[k]; u.disagreement = uniq(use.map((x) => JSON.stringify(x.n[k]))).length > 1; }
    u.perSource = voices.map((v) => ({ sourceId: v.sourceId, claimIds: v.claimIds, place: v.place, tier: v.tier, ...(v.value !== undefined ? { value: v.value } : {}) }));
    F.used[k] = u; F[k] = u.value;
  }
  // flowering: months where a source gives months; otherwise only the season words, which stay coarse and prove no month
  F.floweringResolution = F.floweringMonths ? 'month' : F.floweringSeasons ? 'season' : null;
  if (!F.floweringMonths && F.floweringSeasons) F.coarse.push('floweringMonths');
  // is the flower a display? A stated reading by growth form, not a claim about any one species
  F.floralDisplay = GRAMINOID.includes(plant.growthForm) ? 'inflorescence' : plant.growthForm === 'fern' ? 'none' : (F.floweringMonths || F.floweringSeasons || F.flowerColours) ? 'flower' : null;
  F.floralDisplayBasis = GRAMINOID.includes(plant.growthForm) ? `growth form ${plant.growthForm}: wind-pollinated flower heads, not a flower display` : plant.growthForm === 'fern' ? 'growth form fern: no flowers' : F.floralDisplay ? 'a source records flowering or a flower colour' : null;
  F.winterStructure = (F.winterInterest || []).filter((w) => WINTER_STRUCTURE_KINDS.includes(w.kind));
  F.winterFloweringRecord = (F.winterInterest || []).filter((w) => w.kind === 'flowering_record');
  // regional evidence: records that tie this plant to the region. Each kind says what it is, and what it is not.
  for (const x of read) {
    if (x.n.localPresence && x.tier === 'direct') F.regional.push({ kind: x.n.localPresence.kind, claimId: x.c.id, place: x.c.place, n: x.n.localPresence.n ?? null, sourceId: x.c.source.id });
    if (x.n.regionalSelection && (x.tier === 'direct' || x.tier === 'regional')) F.regional.push({ kind: 'regional_selection', claimId: x.c.id, place: x.c.place, programme: x.n.regionalSelection.programme, sourceId: x.c.source.id });
    if (x.n.originStatus) F.regional.push({ kind: 'origin_status', claimId: x.c.id, place: x.c.place, status: x.n.originStatus, sourceId: x.c.source.id });
  }
  F.practice = [];
  for (const c of claims) {
    const t = tierOf(region, c.place, store.places), src = String((c.source && c.source.id) || '');
    if (c.origin === 'user') { if (t === 'direct' || t === 'regional') F.regional.push({ kind: c.proposedBy === 'model' ? 'accepted_model_statement' : 'user_record', claimId: c.id, place: c.place, field: c.field, sourceId: src }); continue; }
    if (['practitioner_note', 'long_term_performance', 'practitioner_experience'].includes(c.field) || (src.startsWith('survey') && ['behaviour_with_others', 'local_mature_size', 'time_to_intended_size'].includes(c.field))) F.practice.push({ claimId: c.id, field: c.field, statement: c.statement, sourceId: src, place: c.place });
    if (['survey_mention', 'selection_reason', 'practitioner_note', 'practitioner_experience'].includes(c.field)) { F.regional.push({ kind: 'practitioner_mention', claimId: c.id, place: c.place, field: c.field, sourceId: src }); continue; }
    if (t !== 'direct' && t !== 'regional') continue;
    if (['vancouver_context', 'in_vancouver_street_tree_list', 'regional_selection', 'origin_status', 'invasive_status', 'regional_occurrence', 'native_range'].includes(c.field)) continue;
    const n = normalize(c), nativeOnly = c.field === 'ecological_value' && n && n.ecology.every((x) => x === 'native');
    if (nativeOnly) F.regional.push({ kind: 'origin_status', claimId: c.id, place: c.place, status: 'native', sourceId: src });
    else if (src.startsWith('survey')) F.regional.push({ kind: 'practitioner_mention', claimId: c.id, place: c.place, field: c.field, sourceId: src });   // a designer named or described it for a hypothetical list: not a suitability
    else if (src === 'inat') F.regional.push({ kind: 'sightings', claimId: c.id, place: c.place, field: c.field, sourceId: src });                         // timing of local sightings: presence, not suitability
    else F.regional.push({ kind: 'regional_description', claimId: c.id, place: c.place, field: c.field, sourceId: src });
  }
  if (plant.originStatus) F.origin = { status: plant.originStatus, basis: plant.originStatusBasis };
  F.spreading = (F.habit || []).includes('spreading') || (F.form || []).includes('creeping_mat_like') || !!F.spreads ? true : (F.habit || F.form) ? false : null;
  F.spreadingRefs = uniq([...(F.used.habit ? F.used.habit.claimIds : []), ...(F.used.form ? F.used.form.claimIds : []), ...(F.used.spreads ? F.used.spreads.claimIds : [])]);
  // R3.2 · readings of this project, each from one recorded field and said as a reading wherever it is shown:
  //   growth season   cool = the recorded active growth lies in spring / fall / winter and not in summer;
  //                   warm = it lies in summer (and fall) and not in spring; active across spring AND summer = 'long', which
  //                   counts for neither role (a plant is not given a season the record does not single out)
  //   nitrogen fixer  the record gives a fixation level other than none
  //   dynamic filler  a short lifespan, an annual or biennial duration, or a rapid seed spread
  const gs = F.growthSeasons || null; F.growthSeason = !gs ? null : gs.includes('summer') ? (gs.includes('spring') ? 'long' : 'warm') : 'cool';
  F.nFixer = F.nFixation === undefined || F.nFixation === null ? null : F.nFixation !== 'none';
  const LS = F.lifespan || null, short = !!LS && (LS.class === 'short' || (LS.durations || []).some((x) => x === 'annual' || x === 'biennial'));
  F.dynamic = !LS && !F.seedSpread ? null : short || F.seedSpread === 'rapid';
  F.dynamicWhy = F.dynamic ? [short ? (LS.class === 'short' ? 'a short lifespan' : `${LS.durations.filter((x) => x !== 'perennial').join(' / ')} duration`) : null, F.seedSpread === 'rapid' ? 'a rapid seed spread' : null].filter(Boolean).join(' and ') : null;
  F.observations = store.observations(plantId).map((c) => c.id);
  F.pending = store.pendingClaims(plantId).map((c) => ({ claimId: c.id, field: c.field, status: c.evidenceStatus }));
  store._facts.set(key, F); return F;
}
export const factField = (k) => FIELD_OF[k] || k;

// What ties a plant to the region. Four kinds of record that mean different things and are never added up (R1):
//   recommended   a regional programme chose it for this region (Great Plant Picks, Grow Green Guide): a recommendation for
//                 the region, not for any one bed
//   planted       it stands in the public tree inventory or street-tree list of the region: someone planted it and it is
//                 recorded; nothing about how it does
//   described     a source describes it for BC or the coastal Pacific Northwest (conditions, size, flowering)
//   origin        it is recorded as native or exotic here: an origin is not a suitability
//   sighted       casual sightings: someone saw it
//   mentioned     survey respondents named it: a mention is not a suitability
// `supports` is true when it is recommended, planted or described here (or the user recorded it here). When it is false the
// regional applicability is UNKNOWN, not negative: no record is not a finding. Such a plant stays a candidate that needs
// regional knowledge; it is never excluded for good.
export function regionalEvidence(F) {
  const by = (k) => F.regional.filter((e) => e.kind === k);
  const sel = by('regional_selection'), inv = [...by('public_inventory'), ...by('street_tree_list')], desc = by('regional_description'), ori = by('origin_status'), see = by('sightings');
  const men = by('practitioner_mention'), own = [...by('user_record'), ...by('accepted_model_statement')];
  const level = sel.length ? 'selection' : inv.length ? 'inventory' : desc.length ? 'description' : own.length ? 'user_record' : ori.length || F.origin ? 'origin_only' : see.length ? 'sightings' : men.length ? 'mention_only' : 'none';
  const refs = uniq([...sel, ...inv, ...desc.slice(0, 12), ...own.slice(0, 6), ...ori, ...see.slice(0, 4), ...men.slice(0, 4)].map((e) => e.claimId));
  const supports = ['selection', 'inventory', 'description', 'user_record'].includes(level);
  return { level, supports, state: supports ? 'supported' : 'unknown', refs,
    counts: { selection: sel.length, inventory: inv.length, description: desc.length, userRecords: own.length, origin: ori.length + (F.origin ? 1 : 0), sightings: see.length, mentions: men.length },
    kinds: { recommended: sel.map((e) => e.claimId), planted: inv.map((e) => e.claimId), described: desc.map((e) => e.claimId), userRecorded: own.map((e) => e.claimId), origin: ori.map((e) => e.claimId), sighted: see.map((e) => e.claimId), mentioned: men.map((e) => e.claimId) },
    enrich: supports ? null : 'regional applicability unknown: a record for Metro Vancouver or the coastal Pacific Northwest (a regional recommendation, a local planting record, a regional description) would settle it; its absence is not a finding against the plant',
    note: { selection: 'recommended by a regional programme for this region', inventory: 'planted and recorded in the public tree inventory of the region', description: 'described by a source for BC or the coastal Pacific Northwest', user_record: 'recorded for this region by the user', origin_only: 'only an origin status is recorded; native or exotic says nothing about fit', sightings: 'only sightings are recorded; a sighting is not a suitability', mention_only: 'only named by survey respondents; a mention is not a suitability', none: 'no regional record; what is known was stated for another region or for none' }[level] };
}
