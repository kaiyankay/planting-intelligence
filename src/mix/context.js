// Phase 03.1 · the scoped context of a mix: what the engine knows about WHERE, from the Spatial Design output of Phase 02.
//
// Nothing about the site is computed again here. The input is the versioned output of src/design/contract.js; this module only
// selects the bed x cell fragments of a scope and adds them up by area. A scope is what the user is talking about:
//
//   allBeds        every drawn bed                      selectedBeds   several named beds
//   bed            one bed                              zone           one environmental class inside one bed
//   classGroup     one class across beds
//
// What comes out keeps the raw values (as area per value or per interval, never only a mean), the evidence status of every
// field as area, the unknown area of every field, and what is hypothetical (sample beds, an assumed soil scenario). A lawn that
// was only selected is not a bed: without beds the context is an explicit empty state, never a made-up site.
import { MixError, r4, mark, sum, isNum } from './util.js';
import { siteRegionRef } from './region.js';
import { prioritiesOf } from '../design/contract.js';

export const SCOPE_KINDS = ['allBeds', 'selectedBeds', 'bed', 'zone', 'classGroup'];
// site fields read from a fragment: [key in fragment.conditions, kind, unit, key of its evidence, label]
export const SITE_FIELDS = [
  ['sunHours', 'number', 'h/day', 'sunExposure', 'Direct sun'], ['slopePct', 'number', '%', 'slope', 'Slope'], ['elevationM', 'number', 'm', 'elevation', 'Elevation'],
  ['soilMoisture', 'category', null, 'soilMoisture', 'Soil moisture'], ['soilPH', 'number', 'pH', 'soilPH', 'Soil pH'], ['texture', 'category', null, 'texture', 'Soil texture'], ['drainage', 'category', null, 'drainage', 'Drainage'],
  ['soilDepthM', 'number', 'm', 'soilDepthM', 'Soil depth'], ['compaction', 'category', null, 'compaction', 'Compaction'], ['organicMatterPct', 'number', '%', 'organicMatterPct', 'Organic matter'],
  ['distPathM', 'number', 'm', 'proximity', 'Distance to path'], ['distTreeTrunkM', 'number', 'm', 'proximity', 'Distance to tree trunk'],
];
const BINS = { sunHours: [0, 3, 6, 9, 24], slopePct: [0, 2, 5, 10, 100], soilPH: [0, 5.5, 6.5, 7.5, 14] };
const isNull = (v) => v === null || v === undefined || v === '';

export function scopeLabel(scope, out) {
  const name = (id) => { const b = out.beds.find((k) => k.bedId === id); return b ? b.name || id : id; };
  if (scope.kind === 'allBeds') return 'All planting beds';
  if (scope.kind === 'selectedBeds') return scope.bedIds.length === 1 ? name(scope.bedIds[0]) : `${scope.bedIds.length} selected beds`;
  if (scope.kind === 'bed') return name(scope.bedId);
  if (scope.kind === 'zone') { const z = out.zones.find((k) => k.zoneId === scope.zoneId); return z ? `${name(z.bedId)} · class ${z.classId}` : scope.zoneId; }
  if (scope.kind === 'classGroup') { const c = out.classes.find((k) => k.classKey === scope.classKey); return `Class ${c ? c.classId : '?'}${scope.bedIds ? ` in ${scope.bedIds.length} bed(s)` : ' in every bed'}`; }
  return scope.kind;
}
// A scope must name things that exist in THIS output; a stale reference is an error, never quietly aimed at something else.
export function checkScope(scope, out) {
  const errors = [], bed = (id) => out.beds.some((b) => b.bedId === id);
  if (!scope || !SCOPE_KINDS.includes(scope.kind)) return [{ code: 'BAD_SCOPE', message: `a scope is one of ${SCOPE_KINDS.join(', ')}` }];
  if (scope.kind === 'selectedBeds') { if (!Array.isArray(scope.bedIds) || !scope.bedIds.length) errors.push({ code: 'EMPTY_SCOPE', message: 'no bed is selected' }); else for (const id of scope.bedIds) if (!bed(id)) errors.push({ code: 'NO_BED', message: `no bed ${id} in this design` }); }
  if (scope.kind === 'bed' && !bed(scope.bedId)) errors.push({ code: 'NO_BED', message: `no bed ${scope.bedId} in this design` });
  if (scope.kind === 'zone' && !out.zones.some((z) => z.zoneId === scope.zoneId)) errors.push({ code: 'NO_ZONE', message: `no zone ${scope.zoneId} in this design (zones change with the classification rule and the conditions)` });
  if (scope.kind === 'classGroup') { if (!out.classes.some((c) => c.classKey === scope.classKey)) errors.push({ code: 'NO_CLASS', message: `no class ${scope.classKey} under the current rule` }); for (const id of scope.bedIds || []) if (!bed(id)) errors.push({ code: 'NO_BED', message: `no bed ${id} in this design` }); }
  return errors;
}
// scope -> the targets of the Phase 02 contract it stands for (bed / zone / classGroup forms, unchanged)
export function scopeTargets(scope, out) {
  if (scope.kind === 'allBeds') return out.beds.map((b) => ({ kind: 'bed', bedId: b.bedId }));
  if (scope.kind === 'selectedBeds') return scope.bedIds.map((bedId) => ({ kind: 'bed', bedId }));
  if (scope.kind === 'bed') return [{ kind: 'bed', bedId: scope.bedId }];
  if (scope.kind === 'zone') return [{ kind: 'zone', zoneId: scope.zoneId }];
  return [{ kind: 'classGroup', classKey: scope.classKey, ...(scope.bedIds ? { bedIds: scope.bedIds.slice() } : {}) }];
}
const pickers = { bed: (t) => (f) => f.bedId === t.bedId, zone: (t) => (f) => `${f.bedId}/${f.classKey}` === t.zoneId, classGroup: (t) => (f) => f.classKey === t.classKey && (!t.bedIds || t.bedIds.includes(f.bedId)) };

// buildContext(spatialDesignOutput, scope, region) -> the context every later step reads
export function buildContext(out, scope, region) {
  if (!out || out.schema !== 'planting-intelligence/spatial-design-output') throw new MixError('BAD_SPATIAL', 'not a Spatial Design output');
  const fp = out.downstream.fingerprint, base = { siteId: out.versions.site.id, siteName: out.versions.site.name, region, siteRegion: siteRegionRef(region), fingerprint: JSON.parse(JSON.stringify(fp)) };
  if (!out.beds.length) return { ...base, ok: false, empty: true, reason: 'NO_BEDS', message: 'No planting bed has been drawn yet. A mix needs a bed to refer to: draw one in Spatial Planning (a selected lawn is not a bed). Nothing is generated for an empty site.', scope: scope || { kind: 'allBeds' }, areaM2: 0, fragments: [], back: { stage: '02 Spatial Design', mode: 'beds' } };
  scope = scope || { kind: 'allBeds' };
  const errors = checkScope(scope, out); if (errors.length) return { ...base, ok: false, empty: false, reason: errors[0].code, message: errors[0].message, errors, scope, areaM2: 0, fragments: [] };
  const targets = scopeTargets(scope, out), tests = targets.map((t) => pickers[t.kind](t)), fragments = out.fragments.filter((f) => tests.some((t) => t(f)));
  const bedIds = [...new Set(fragments.map((f) => f.bedId))].sort(), area = sum(fragments, (f) => f.areaM2);
  // area the scope should have, from the beds and zones of the contract: the fragments must add up to it
  const expected = sum(targets, (t) => t.kind === 'bed' ? out.beds.find((b) => b.bedId === t.bedId).areaM2 : t.kind === 'zone' ? out.zones.find((z) => z.zoneId === t.zoneId).areaM2 : sum(out.zones.filter((z) => z.classKey === t.classKey && (!t.bedIds || t.bedIds.includes(z.bedId))), (z) => z.areaM2));
  const tol = Math.max(0.001, 1e-6 * expected) + 0.0005 * Math.max(1, targets.length) + (scope.kind === 'classGroup' ? 0.0005 * out.zones.filter((z) => z.classKey === scope.classKey).length : 0);
  const fields = {};
  for (const [key, kind, unit, evKey, label] of SITE_FIELDS) {
    const F = { key, label, kind, unit, knownAreaM2: 0, unknownAreaM2: 0, evidence: {} };
    if (kind === 'number') { F.min = Infinity; F.max = -Infinity; F._s = 0; if (BINS[key]) F.bins = BINS[key].slice(0, -1).map((from, i) => ({ from, to: BINS[key][i + 1], areaM2: 0 })); } else F.values = {};
    for (const f of fragments) {
      const v = f.conditions[key], ev = String((f.evidence && f.evidence[evKey]) || 'unknown').split(':')[0]; F.evidence[ev] = (F.evidence[ev] || 0) + f.areaM2;
      if (isNull(v)) { F.unknownAreaM2 += f.areaM2; continue; }
      F.knownAreaM2 += f.areaM2;
      if (kind === 'number') { F.min = Math.min(F.min, v); F.max = Math.max(F.max, v); F._s += v * f.areaM2; if (F.bins) { const b = F.bins.find((k) => v >= k.from && v < k.to) || F.bins[F.bins.length - 1]; b.areaM2 += f.areaM2; } }
      else F.values[v] = (F.values[v] || 0) + f.areaM2;
    }
    if (kind === 'number') { if (F.knownAreaM2 > 0) F.mean = r4(F._s / F.knownAreaM2); else { F.min = null; F.max = null; F.mean = null; } delete F._s; if (F.bins) for (const b of F.bins) b.areaM2 = r4(b.areaM2); }
    else for (const k of Object.keys(F.values)) F.values[k] = r4(F.values[k]);
    F.knownAreaM2 = r4(F.knownAreaM2); F.unknownAreaM2 = r4(F.unknownAreaM2); for (const k of Object.keys(F.evidence)) F.evidence[k] = r4(F.evidence[k]);
    F.knownFraction = area > 0 ? r4(F.knownAreaM2 / area) : 0; fields[key] = F;
  }
  const crown = sum(fragments.filter((f) => (f.conditions.underCrownOf || []).length), (f) => f.areaM2);
  fields.underCrown = { key: 'underCrown', label: 'Under a tree crown', kind: 'category', unit: null, values: { under: r4(crown), open: r4(area - crown) }, knownAreaM2: r4(area), unknownAreaM2: 0, knownFraction: 1, evidence: { calculated: r4(area) } };
  const byClass = new Map(); for (const f of fragments) byClass.set(f.classKey, (byClass.get(f.classKey) || 0) + f.areaM2);
  const sc = out.versions.scenario, demoBeds = out.beds.filter((b) => bedIds.includes(b.bedId) && b.source && b.source.demo).map((b) => b.bedId), hypothetical = [];
  if (demoBeds.length) hypothetical.push({ what: 'beds', ids: demoBeds, note: 'sample beds drawn for demonstration; not an existing or proposed UBC design' });
  if (sc.assumption) hypothetical.push({ what: 'scenario', ids: [sc.id], note: 'the soil values of this scenario are trial values or regional descriptions, not measurements of these lawns' });
  const sun = out.versions.sun;
  return {
    ...base, ok: true, empty: false, scope: JSON.parse(JSON.stringify(scope)), label: scopeLabel(scope, out), targets, bedIds, areaM2: r4(area), fragmentCount: fragments.length, fragments,
    closure: { expectedM2: r4(expected), fragmentM2: r4(area), differenceM2: r4(area - expected), toleranceM2: r4(tol), closed: Math.abs(area - expected) <= tol },
    fields, unknowns: Object.values(fields).filter((F) => F.unknownAreaM2 > 1e-6).map((F) => ({ field: F.key, label: F.label, areaM2: F.unknownAreaM2, share: r4(F.unknownAreaM2 / area) })),
    classes: [...byClass].map(([classKey, a]) => { const c = out.classes.find((k) => k.classKey === classKey) || {}; return { classKey, classId: c.classId || null, label: c.label || null, areaM2: r4(a), share: r4(a / area) }; }).sort((a, b) => b.areaM2 - a.areaM2),
    priorities: prioritiesOf(out, bedIds),
    classNote: 'classes group like conditions under the current rule; they are an aid for reading the site, not a prescription: one mix may span several classes and one class may take several mixes',
    scenario: { id: sc.id, revision: sc.revision, kind: sc.kind, assumption: !!sc.assumption }, hypothetical,
    sun: { day: sun.day, date: sun.date, variant: sun.variant, meaning: 'potential direct sun on one modelled day (clear sky, buildings and tree crowns as recorded); a representative day, not a year of measurement and not field-checked' },
    notVerified: out.unknowns.notVerified.slice(), rule: fp.rule,
    key: mark({ scope, fp: { siteData: fp.siteData, scenario: fp.scenario, fields: fp.fields, rule: scope.kind === 'zone' || scope.kind === 'classGroup' ? fp.rule : null, beds: Object.fromEntries(bedIds.map((id) => [id, fp.beds[id]])) }, n: fragments.length }),
  };
}
// What a language model would be given about the scope: a few hundred characters of summary, never the cells. Detail comes from read tools.
export function summaryForModel(ctx) {
  if (!ctx.ok) return { ok: false, reason: ctx.reason, message: ctx.message, region: ctx.siteRegion.label };
  const f = ctx.fields, num = (F) => F.knownAreaM2 > 0 ? { min: F.min, max: F.max, areaByInterval: (F.bins || []).filter((b) => b.areaM2 > 0).map((b) => `${b.from}–${b.to} ${F.unit}: ${b.areaM2} m²`), unknownM2: F.unknownAreaM2 } : { unknownM2: F.unknownAreaM2 };
  return { ok: true, site: ctx.siteName, region: ctx.siteRegion.label, scope: ctx.label, scopeKind: ctx.scope.kind, areaM2: ctx.areaM2, beds: ctx.bedIds.length,
    light: { ...num(f.sunHours), basis: ctx.sun.meaning }, slopePct: num(f.slopePct), underTreeCrownM2: f.underCrown.values.under,
    soil: { moisture: f.soilMoisture.knownAreaM2 > 0 ? f.soilMoisture.values : 'unknown', pH: f.soilPH.knownAreaM2 > 0 ? num(f.soilPH) : 'unknown', drainage: f.drainage.knownAreaM2 > 0 ? f.drainage.values : 'unknown', texture: f.texture.knownAreaM2 > 0 ? f.texture.values : 'unknown' },
    unknown: ctx.unknowns.map((u) => `${u.label}: ${Math.round(u.share * 100)} % of the scope`), hypothetical: ctx.hypothetical.map((h) => h.note), notVerified: ctx.notVerified,
    ...spatialForModel(ctx),
    note: 'conditions, not suitability; unknown stays unknown; ask the read tools for detail' };
}
// 2026-12-09 · WHERE inside the scope, as Phase 02 computed it (nothing is computed anew, nothing is added to the site):
//   priority      how each bed of the scope divides its ground (the designer's Priority in Zones: global or the bed's own), with
//                 the thresholds of its rule
//   zones         the real Bed x class overlaps of the scope with their areas: the places a mix, or a role of it, can be aimed at
//   pathDistance  the calculated distance from the ground to the nearest path, as area on either side of each threshold a
//                 priority of these beds uses (no threshold is invented: without one only the range is given)
// A model reads this to understand a spatial wish ("low near the paths"); placing plants in a zone is the engine's and the
// designer's, in Composition.
export function spatialForModel(ctx, { maxZones = 40 } = {}) {
  const names = new Map(); for (const P of ctx.priorities || []) (P.bedIds || []).forEach((id, i) => names.set(id, (P.bedNames || [])[i] || id));
  const cls = new Map((ctx.classes || []).map((c) => [c.classKey, c])), byZone = new Map();
  for (const f of ctx.fragments || []) { const k = `${f.bedId}/${f.classKey}`; byZone.set(k, (byZone.get(k) || 0) + f.areaM2); }
  const bedArea = new Map(); for (const f of ctx.fragments || []) bedArea.set(f.bedId, (bedArea.get(f.bedId) || 0) + f.areaM2);
  const zones = [...byZone].filter(([, a]) => a > 1e-4).map(([zoneId, a]) => { const [bedId, classKey] = [zoneId.slice(0, zoneId.indexOf('/')), zoneId.slice(zoneId.indexOf('/') + 1)], c = cls.get(classKey) || {};
    return { zoneId, bed: names.get(bedId) || bedId, class: c.classId || null, label: c.label || null, areaM2: r4(a), shareOfBed: bedArea.get(bedId) ? r4(a / bedArea.get(bedId)) : null }; }).sort((a, b) => a.bed.localeCompare(b.bed) || b.areaM2 - a.areaM2);
  const priority = (ctx.priorities || []).map((P) => ({ beds: P.bedNames || P.bedIds || [], priority: P.schemeLabel || P.scheme, setFor: P.own ? 'these beds (their own)' : 'the whole project (global)', dividesBy: (P.axes || []).map((x) => ({ field: x.field, label: x.label, thresholds: x.limits || null, unit: x.unit || null, groups: x.groups || null })) }));
  const F = ctx.fields && ctx.fields.distPathM, limits = [...new Set((ctx.priorities || []).flatMap((P) => (P.axes || []).filter((x) => x.field === 'proximity.path').flatMap((x) => x.limits || [])))].sort((a, b) => a - b);
  let pathDistance = null;
  if (F) { const frs = (ctx.fragments || []).filter((f) => isNum(f.conditions.distPathM)), at = (L) => ({ thresholdM: L, closerM2: r4(sum(frs.filter((f) => f.conditions.distPathM < L), (f) => f.areaM2)), fartherM2: r4(sum(frs.filter((f) => f.conditions.distPathM >= L), (f) => f.areaM2)) });
    pathDistance = F.knownAreaM2 > 0 ? { minM: F.min, maxM: F.max, knownM2: F.knownAreaM2, unknownM2: F.unknownAreaM2, basis: Object.keys(F.evidence).join(', '), byThreshold: limits.map(at),
      ...(limits.length ? {} : { note: 'no priority of these beds divides the ground by distance to a path; only the range is given' }) } : { unknownM2: F.unknownAreaM2, note: 'distance to a path is not known for this scope' }; }
  return { priority, zones: zones.slice(0, maxZones), ...(zones.length > maxZones ? { zonesLeftOut: zones.length - maxZones } : {}), pathDistance,
    zonesNote: 'zones are the real overlaps of each bed with the classes of its priority (Phase 02), with their areas. A mix, or a role of a mix meant for one part of the ground, can be aimed at a zone; the designer places it there in Composition and the engine positions the plants.' };
}
