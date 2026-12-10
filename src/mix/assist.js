// R3.2 · KNOWLEDGE ASSIST: one reader for 03 Intention & Mix and 04 Composition.
//
// Two questions come up in both stages and are answered here once, by rule, from the records the knowledge base holds:
//
//   replacementsFor   which plants could take the place of one member of a mix ON A STATED GROUND
//   pathsFor          what can be done when a member lacks a size or a record
//
// Nothing outside the knowledge base is searched and nothing is inferred. A plant that has no record of something is said
// to have none; it is never counted as fitting. With the product's model switched off, the path that would ask a model or
// the web is named as unavailable instead of being imitated.
//
// HOW A REPLACEMENT IS FOUND (fixed, and written out in `rule` so that the page can say it):
//   1. the same growth-form group as the plant it replaces (a grass for a grass, a tree for a tree);
//      where the mix follows a planting system and its role states criteria (`fill`), a plant known to fail them is left out
//   2. not already a member of the mix
//      (where fewer than three of its own form can be placed, the other ground-layer plants of a similar height are read too)
//   3. a plant known NOT to fit more than half of the ground comes last, whatever else is on record for it
//   4. ordered by: a spread on record (it can be placed now) · less of the ground where it is known NOT to fit ·
//      more of the ground where it is known to fit · a regional record · the nearer height · the name
// The ground is a scope context (src/mix/context.js): a bed, several beds or a zone, with the conditions of its fragments.
import { plantFacts, regionalEvidence } from './facts.js';
import { buildMember } from './member.js';
import { coverage } from './niche.js';
import { roleFit } from './compose.js';
import { r4 } from './util.js';

export const ASSIST_VERSION = '1.0.0';
export const FORM_GROUP = { tree: 'tree', shrub: 'shrub', grass: 'graminoid', sedge: 'graminoid', rush: 'graminoid', fern: 'fern', forb: 'herbaceous', bulb: 'herbaceous', vine: 'vine' };
export const GROUP_WORD = { tree: 'tree', shrub: 'shrub', graminoid: 'grass or sedge', fern: 'fern', herbaceous: 'herbaceous perennial', vine: 'climber' };
export const ASSIST_RULE = 'Same growth-form group as the plant replaced; not already in the mix; a plant known not to fit more than half of the ground comes last; then ordered by: spread on record, least ground where it is known not to fit, most ground where it is known to fit, a regional record, the nearer height, the name. Read from the records held. No model and no search.';

const share = (cov) => { const t = cov.areaM2 || 1; return { supported: r4(cov.combined.supported / t), unknown: r4(cov.combined.unknown / t), notSupported: r4(cov.combined.notSupported / t), failing: cov.failing.slice() }; };
const mid = (v) => (typeof v === 'number' ? v : null);

// one plant read as a possible member, on a ground -> a row, or null where nothing is recorded for it
function rowOf(store, region, ctx, plantId, { fill = null, ref = null, coverShare = null } = {}) {
  let F = null; try { F = plantFacts(store, plantId, region); } catch { return null; } if (!F) return null;
  const m = buildMember(store, region, plantId, { id: 'x', weight: 1 }); if (!m) return null;
  const cov = ctx && ctx.ok !== false && ctx.fragments ? coverage(m.nicheRules, ctx, { byBed: false, byClass: false }) : null, ev = regionalEvidence(F), role = fill ? roleFit(fill, F) : null, p = F.plant;
  const r = mid(m.radiusM), h = mid(m.heightM), per = r && coverShare ? coverShare / (Math.PI * r * r) : null;
  return { plantId, name: p.name, common: (p.commonNames || [])[0] || null, growthForm: p.growthForm || null, group: FORM_GROUP[p.growthForm] || null, radiusM: r, heightM: h,
    sizeApart: !!(m.sizeOptions && m.sizeOptions.radiusM), spreadOnRecord: r !== null,
    // where the sources are apart on its spread, the recorded values themselves (full widths), for a reference of the form
    spreadsRecorded: r !== null ? [r4(r * 2)] : m.sizeOptions && m.sizeOptions.radiusM ? m.sizeOptions.radiusM.map((o) => r4(o.radiusM * 2)).filter((v) => v > 0) : [], fit: cov ? share(cov) : null, regional: !!(ev && ev.supports), regionalLevel: ev ? ev.level : 'none',
    role: role ? { fit: role.fit, because: role.because.map((b) => b.detail), lacks: role.lacks } : null,
    // what the same ground share would mean in plants per 100 m², from the footprint (pi r²); null without a radius or a ground share
    per100M2: per === null ? null : r4(per * 100), heightRatio: ref && ref.heightM && h ? r4(h / ref.heightM) : null,
    light: F.light || null, water: F.water || null, floweringMonths: F.floweringMonths || null, evergreen: F.evergreen === true, claimRefs: m.claimRefs.slice(0, 8) };
}

// Which plants could take the place of `memberId` in `mix` on the ground `ctx`?
// -> { old, rows[], withoutSpread[], total, rule, ground: { label, areaM2 }, none: reason | null }
export function replacementsFor(store, region, mix, memberId, ctx, { fill = null, limit = 8 } = {}) {
  const x = mix.members.find((k) => k.id === memberId); if (!x) return { old: null, rows: [], withoutSpread: [], order: [], total: 0, rule: ASSIST_RULE, ground: null, none: 'no such member in this mix' };
  const cs = x.proportion && x.proportion.intent === 'cover' ? x.proportion.value : null, old = rowOf(store, region, ctx, x.plantId, { coverShare: cs }) || { plantId: x.plantId, name: x.plantName, group: null, radiusM: x.radiusM ?? null, heightM: x.heightM ?? null, fit: null };
  // the member's own numbers come first: a radius the designer stated for it is what stands on the plan
  old.radiusM = typeof x.radiusM === 'number' ? x.radiusM : old.radiusM; old.heightM = typeof x.heightM === 'number' ? x.heightM : old.heightM; old.role = x.role || null; old.coverShare = cs; old.per100M2 = cs && old.radiusM ? r4((cs / (Math.PI * old.radiusM * old.radiusM)) * 100) : null;
  const have = new Set(mix.members.map((k) => k.plantId)), rows = [];
  for (const p of store.plantList) { if (have.has(p.id) || !p.growthForm) continue; if (old.group && FORM_GROUP[p.growthForm] !== old.group) continue;
    const row = rowOf(store, region, ctx, p.id, { fill, ref: old, coverShare: cs }); if (!row) continue; if (row.role && row.role.fit === 'no') continue; rows.push(row); }
  // FEW OF ITS OWN FORM (a fern among two ferns): the plants of the same LAYER are read as well, and that is said. The ground
  // layer is fern, grass, sedge and herbaceous perennial; a plant counts as of the same layer between 0.4 and 2.5 times the height.
  let widened = null; const LOW = ['fern', 'graminoid', 'herbaceous'];
  if (rows.filter((r) => r.radiusM !== null).length < 3 && LOW.includes(old.group) && old.heightM) { const seen = new Set(rows.map((r) => r.plantId)); let n = 0;
    for (const p of store.plantList) { if (have.has(p.id) || seen.has(p.id) || !LOW.includes(FORM_GROUP[p.growthForm])) continue; const row = rowOf(store, region, ctx, p.id, { fill, ref: old, coverShare: cs }); if (!row || row.radiusM === null || !row.heightRatio || row.heightRatio < 0.4 || row.heightRatio > 2.5) continue; if (row.role && row.role.fit === 'no') continue; row.widened = true; rows.push(row); n++; }
    if (n) widened = `Few plants of its own form (${GROUP_WORD[old.group]}) have a spread on record. Also read: ${n} other ground-layer plants between 0.4 and 2.5 times its height.`; }
  const hd = (r) => (r.heightRatio ? Math.abs(Math.log(r.heightRatio)) : 9), bad = (r) => (r.fit ? r.fit.notSupported : 1), good = (r) => (r.fit ? r.fit.supported : 0);
  const most = (r) => Number(bad(r) > 0.5 && !!r.fit);
  rows.sort((a, b) => most(a) - most(b) || Number(b.spreadOnRecord) - Number(a.spreadOnRecord) || Number(!!a.widened) - Number(!!b.widened) || bad(a) - bad(b) || good(b) - good(a) || Number(b.regional) - Number(a.regional) || hd(a) - hd(b) || a.name.localeCompare(b.name));
  const withSpread = rows.filter((r) => r.spreadOnRecord), without = rows.filter((r) => !r.spreadOnRecord);
  return { old, rows: withSpread.slice(0, limit), withoutSpread: without.slice(0, limit), order: rows, total: withSpread.length, widened, shown: Math.min(limit, withSpread.length), rule: ASSIST_RULE + (fill ? ' The role of this planting system states criteria; a plant known to fail them is left out.' : ''),
    ground: ctx && ctx.fragments ? { label: ctx.label || null, areaM2: ctx.areaM2 } : null,
    none: rows.length ? null : old.group ? `No other ${GROUP_WORD[old.group]} is on record in the knowledge base.` : 'The growth form of this plant is not on record, so nothing can be compared with it.' };
}

// What can be done about a member that lacks something a placement needs. Three paths, always the same three, in both stages:
//   knowledge    add a record for the plant (a source, or the designer's own statement; never marked verified)
//   replacement  another plant for the same role that has the record
//   assumption   a number stated by the designer for THIS mix: a design choice, recorded as such, not a plant fact
// `live` says whether a model is connected; offline, the fourth thing a designer might expect (looking it up) is named as off.
export function pathsFor(store, region, mix, memberId, ctx, { field = 'radiusM', live = false, fill = null } = {}) {
  const x = mix.members.find((k) => k.id === memberId); if (!x) return null; const R = replacementsFor(store, region, mix, memberId, ctx, { fill, limit: 5 }), what = field === 'radiusM' ? 'spread' : field === 'heightM' ? 'height' : field;
  return { memberId, plantId: x.plantId, name: x.plantName, field, missing: !(typeof x[field] === 'number' && x[field] > 0), apart: !!(x.sizeOptions && x.sizeOptions[field]),
    paths: [
      { id: 'knowledge', label: `Add a ${what} record`, note: `A source you name, or your own statement. It is kept as a record of this plant, never marked verified, and every mix that uses the plant reads it.`, available: true },
      { id: 'replacement', label: 'Another plant for this role', note: R.rows.length ? `${R.rows.length} of the same form with a ${what} on record.` : R.none || `None of the same form has a ${what} on record.`, available: R.rows.length > 0, rows: R.rows },
      { id: 'assumption', label: `State a ${what} for this mix`, note: 'A design assumption: your number, for this mix only. It is recorded as your choice and is not a fact about the plant.', available: true } ],
    lookup: live ? null : 'Looking it up needs the model, which is off. Nothing is searched and nothing is guessed in its place.' };
}
