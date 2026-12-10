// Phase 02.2 · the Spatial Design output: what this stage hands to the next one (03 Design Intention & Knowledge), as data.
//
// It is a versioned VIEW over the design context of Phase 02 (workspace.getDesignContext, schema 0.1.0, unchanged and still
// exported and imported as before). Nothing is computed differently here; the same cells, beds and exact intersections are
// arranged so that a later stage can say what it is talking about:
//
//   environment   every 1 m cell with its raw values, their evidence and its nulls            (raw + stated by the user)
//   beds          the designer's geometry, with ids and revisions                             (raw: authored)
//   zones         per bed, the area of each environmental class inside it, as exact geometry  (derived)
//   fragments     the exact bed x cell intersections behind the zones, with area closure      (derived)
//   targets       how a later stage refers to a subject: a whole bed, a class group, one zone
//
// It holds no plant, no recommendation and no assignment. A class is a group of like conditions under a stated rule; it is not
// a suitability and not a planting mix: one mix may span several zones, and one class may receive different mixes.
import { DESIGN_SCHEMA, DESIGN_SCHEMA_VERSION, DESIGN_API_VERSION } from './workspace.js';

export const SPATIAL_SCHEMA = 'planting-intelligence/spatial-design-output';
export const SPATIAL_VERSION = '1.0.0';
export const TARGET_KINDS = ['bed', 'classGroup', 'zone'];

// What makes a result computed downstream from this file out of date. Read by people and by a later stage alike.
export const INVALIDATION = [
  { change: 'a bed is edited, split, merged or deleted (its revision changes or its id disappears)', invalidates: 'everything that refers to that bed, its zones and its fragments', check: 'fingerprint.beds[bedId]' },
  { change: 'a bed is added', invalidates: 'nothing existing; summaries over all beds', check: 'fingerprint.beds' },
  { change: 'a condition record is added, removed or changed, or the scenario is switched', invalidates: 'cell values, and with them classes, zones and every summary of conditions', check: 'fingerprint.scenario' },
  { change: 'the classification rule or scheme is changed', invalidates: 'class identity (classKey), zones and class groups; raw cell values and bed geometry stay valid', check: 'fingerprint.rule' },
  { change: 'a condition field is defined, changed or removed', invalidates: 'that field in every cell; classes when the field takes part in them', check: 'fingerprint.fields' },
  { change: 'the site data version changes', invalidates: 'everything; designs are migrated by the workspace on import', check: 'fingerprint.siteData' },
  { change: 'the working-area limit or the selection changes', invalidates: 'nothing: they are aids of the session, not properties of the site or the design', check: null },
];

const r4 = (v) => Math.round(v * 1e4) / 1e4;

export function spatialDesignOutput(ws, { selection = null } = {}) {
  const ctx = ws.getDesignContext({ fragments: true }), lg = ctx.classLegend, zones = [], fragments = [], perBed = [], unknownPerBed = {};
  const SOIL = [['soilMoisture', 'soilMoisture'], ['soilPH', 'soilPH'], ['texture', 'soilCharacteristics.texture'], ['drainage', 'soilCharacteristics.drainage'], ['soilDepthM', 'soilCharacteristics.effectiveDepthM']];
  const bedPrio = {}, bedClasses = new Map();
  for (const b of ctx.beds) {
    const P = ctx.overlay.byBed[b.bedId].priority; bedPrio[b.bedId] = { scheme: P.scheme, schemeLabel: P.label, own: P.own, ruleVersion: ctx.overlay.byBed[b.bedId].ruleVersion, axes: P.axes };
    if (P.own) for (const c of ws.bedClassLegend(ws.beds.find((k) => k.bedId === b.bedId))) if (!bedClasses.has(c.classKey)) bedClasses.set(c.classKey, { classId: c.classId, classKey: c.classKey, label: c.label, conditions: c.conditions, hasUnknown: c.hasUnknown, presentOnSite: true, siteAreaM2: null, scheme: P.scheme, bedRule: true });
    const o = ctx.overlay.byBed[b.bedId], byClass = new Map(o.byClass.map((c) => [c.classId, c])), reg = new Map(o.regions.map((r) => [r.classId, r])), ids = new Map();
    for (const f of o.fragments) { fragments.push(f); (ids.get(f.classId) || ids.set(f.classId, []).get(f.classId)).push(f.fragmentId); }
    for (const c of o.byClass) { const r = reg.get(c.classId);
      zones.push({ zoneId: `${b.bedId}/${c.classKey}`, bedId: b.bedId, bedRevision: b.revision, priority: bedPrio[b.bedId].scheme, ruleVersion: bedPrio[b.bedId].ruleVersion, classId: c.classId, classKey: c.classKey, label: c.label, hasUnknown: c.hasUnknown, areaM2: c.areaM2, shareOfBed: c.share, contiguousParts: c.contiguousParts, parts: r ? r.parts : [], geometry: r ? r.geometry : null, fragmentIds: ids.get(c.classId) || [], conditions: c.stats }); }
    perBed.push({ bedId: b.bedId, bedRevision: b.revision, ...o.closure });
    unknownPerBed[b.bedId] = SOIL.filter(([, layer]) => { const st = o.stats.numeric[layer] || o.stats.category[layer]; return !st || st.knownFraction < 1; }).map(([k, layer]) => { const st = o.stats.numeric[layer] || o.stats.category[layer]; return { field: k, unknownAreaM2: st ? st.unknownAreaM2 : b.areaM2, knownFraction: st ? st.knownFraction : 0 }; });
    void byClass;
  }
  const first = ctx.beds[0], firstZone = zones[0], groups = new Map(); for (const z of zones) (groups.get(z.classKey) || groups.set(z.classKey, []).get(z.classKey)).push(z);
  return {
    schema: SPATIAL_SCHEMA, schemaVersion: SPATIAL_VERSION, exportedAt: ctx.exportedAt,
    producedBy: { stage: '02 Spatial Design', product: 'Planting Intelligence', designContext: `${DESIGN_SCHEMA}@${DESIGN_SCHEMA_VERSION}`, designApiVersion: DESIGN_API_VERSION, note: 'a view over the design context; the design context export of Phase 02 is unchanged and remains the file that is imported back' },
    versions: { site: ctx.site, grid: ctx.grid.version, scenario: { id: ctx.scenario.id, revision: ctx.scenario.revision, kind: ctx.scenario.kind, assumption: ctx.scenario.assumption }, classification: { scheme: ctx.classification.scheme, schemeLabel: ctx.classification.schemeLabel, ruleVersion: ctx.rule.version, ruleRevision: ctx.rule.revision, axes: lg.axes, scope: 'global', byBed: bedPrio, note: 'the global Design Priority reads every bed that has none of its own; byBed states the classification each bed is actually read by. Classes are merged across beds only under one and the same rule (classKey carries the rule).' }, sun: ctx.sun, extensions: ctx.extensions },
    frame: ctx.frame, units: ctx.units,
    provenance: {
      raw: { 'environment.cells[].conditions (elevation, slope, sun, distances, crowns)': 'site model: surveyed or calculated, see environment.evidenceCatalog', 'environment.cells[].conditions (soil) and .custom': 'stated by the user in environment.records, each with scope and evidence; null where nothing was stated', 'beds[].geometry': 'authored by the designer', lawns: 'site model' },
      derived: { 'environment.cells[].classId / classKey': 'from the cell values by classification.rule', classes: 'from the rule and the active scenario', zones: 'exact intersection of bed and cells, grouped by class', fragments: 'exact intersection of one bed and one cell', closure: 'area check of fragments against beds' },
      nulls: 'a missing value is null (never 0, false or a default); its evidence reads "unknown"',
    },
    environment: { cellSizeM: ctx.grid.cellM ?? 1, cells: ctx.cells, coverage: ctx.coverage, customFields: ctx.customFields, records: ctx.scenario.records, points: ctx.scenario.points, evidenceCatalog: ctx.evidenceCatalog, rule: ctx.rule },
    classes: lg.classes.map((c) => ({ classId: c.classId, classKey: c.classKey, label: c.label, conditions: c.conditions, hasUnknown: c.hasUnknown, presentOnSite: c.present, siteAreaM2: c.areaM2 })).concat([...bedClasses.values()]),
    classNote: 'classId is a short alias that is stable for one rule and scenario; classKey (group keys @ rule version) is the identity. A class is not a suitability rating and not a planting mix.',
    lawns: ctx.lawns, framework: ctx.framework,
    beds: ctx.beds.map((b) => ({ bedId: b.bedId, name: b.name, revision: b.revision, priority: bedPrio[b.bedId].scheme, ownPriority: bedPrio[b.bedId].own, ruleVersion: bedPrio[b.bedId].ruleVersion, areaM2: b.areaM2, frameworkIds: b.frameworkIds, geometry: b.geometry, source: b.source || null, createdAt: b.createdAt || null, updatedAt: b.updatedAt || null })),
    zones, fragments,
    closure: { perBed, allClosed: perBed.every((c) => c.closed), note: 'the fragments of a bed add up to the bed within toleranceM2; cut cells count with their real part' },
    targets: {
      kinds: TARGET_KINDS,
      forms: { bed: { kind: 'bed', bedId: '<bedId>' }, classGroup: { kind: 'classGroup', classKey: '<classKey>', bedIds: ['<bedId>', '…'] }, zone: { kind: 'zone', zoneId: '<bedId>/<classKey>' } },
      note: 'A later stage names its subject explicitly with one of these. A subject is a scope for intention and knowledge, not a planting prescription: nothing here says that a zone needs its own mix.',
      selection, examples: [first ? { kind: 'bed', bedId: first.bedId } : null, firstZone ? { kind: 'zone', zoneId: firstZone.zoneId } : null, firstZone ? { kind: 'classGroup', classKey: firstZone.classKey, bedIds: groups.get(firstZone.classKey).map((z) => z.bedId) } : null].filter(Boolean),
    },
    unknowns: { site: Object.entries(ctx.coverage.layers).filter(([, L]) => L.knownFraction < 1).map(([layer, L]) => ({ field: layer, label: L.label, knownFraction: L.knownFraction, unknownAreaM2: L.unknownAreaM2 })), perBed: unknownPerBed, notVerified: ctx.constraints.notVerified },
    constraints: { ...ctx.constraints, workingArea: ctx.workingArea, workingAreaNote: 'a limit of the drawing session, not a property of the site' },
    downstream: {
      intent: null, knowledge: null, mixes: null,
      note: 'Design intention, plant knowledge and planting mixes belong to later stages and are not part of this file.',
      rules: ['No plant is recommended or assigned by this stage.', 'The same mix may be used across several zones and beds.', 'The same class may receive different mixes under different design intentions.', 'Raw cell values are kept so that a later stage can reason from conditions directly, without recomputing the site.'],
      invalidation: INVALIDATION,
      fingerprint: { siteData: ctx.site.dataVersion, rule: ctx.rule.version, scenario: `${ctx.scenario.id}#${ctx.scenario.revision}`, fields: ctx.customFields.map((f) => `${f.fieldId}:${f.revision || 1}`).join(','), beds: Object.fromEntries(ctx.beds.map((b) => [b.bedId, b.revision])), bedRules: Object.fromEntries(ctx.beds.filter((b) => bedPrio[b.bedId].own).map((b) => [b.bedId, bedPrio[b.bedId].ruleVersion])) },
    },
  };
}

// A summary of one subject of the output: a bed, a class group or a zone. Area-weighted, from the exact fragments.
export function summarize(out, target) {
  const pick = target.kind === 'bed' ? (f) => f.bedId === target.bedId : target.kind === 'zone' ? (f) => `${f.bedId}/${f.classKey}` === target.zoneId : target.kind === 'classGroup' ? (f) => f.classKey === target.classKey && (!target.bedIds || target.bedIds.includes(f.bedId)) : null;
  if (!pick) throw new Error(`unknown target kind ${target && target.kind}`);
  const fr = out.fragments.filter(pick); if (!fr.length) return { target, found: false, areaM2: 0, fragmentCount: 0 };
  const area = fr.reduce((a, f) => a + f.areaM2, 0), byClass = {}, beds = new Set(), num = {}, cat = {}, unknown = {};
  const NUM = ['sunHours', 'slopePct', 'elevationM', 'soilPH', 'soilDepthM', 'distPathM'], CAT = ['soilMoisture', 'texture', 'drainage'];
  for (const f of fr) { beds.add(f.bedId); byClass[f.classKey] = (byClass[f.classKey] || 0) + f.areaM2;
    for (const k of NUM) { const v = f.conditions[k]; if (v === null || v === undefined) { unknown[k] = (unknown[k] || 0) + f.areaM2; continue; } const e = num[k] || (num[k] = { w: 0, s: 0, min: Infinity, max: -Infinity }); e.w += f.areaM2; e.s += v * f.areaM2; e.min = Math.min(e.min, v); e.max = Math.max(e.max, v); }
    for (const k of CAT) { const v = f.conditions[k]; if (v === null || v === undefined || v === '') { unknown[k] = (unknown[k] || 0) + f.areaM2; continue; } const e = cat[k] || (cat[k] = {}); e[v] = (e[v] || 0) + f.areaM2; } }
  return { target, found: true, areaM2: r4(area), fragmentCount: fr.length, bedIds: [...beds], classes: Object.entries(byClass).map(([classKey, a]) => ({ classKey, classId: (out.classes.find((c) => c.classKey === classKey) || {}).classId || null, areaM2: r4(a), share: r4(a / area) })).sort((a, b) => b.areaM2 - a.areaM2),
    numeric: Object.fromEntries(Object.entries(num).map(([k, e]) => [k, { mean: r4(e.s / e.w), min: e.min, max: e.max, knownAreaM2: r4(e.w) }])), category: Object.fromEntries(Object.entries(cat).map(([k, e]) => [k, Object.fromEntries(Object.entries(e).map(([v, a]) => [v, r4(a)]))])),
    unknown: Object.fromEntries(Object.entries(unknown).map(([k, a]) => [k, { areaM2: r4(a), share: r4(a / area) }])), note: 'conditions, not suitability; unknown areas are stated, not filled in' };
}

// Internal consistency of an output file: references resolve and areas close. -> { ok, errors }
export function validateOutput(out) {
  const errors = [], bad = (m) => errors.push(m);
  if (out.schema !== SPATIAL_SCHEMA) bad('schema is not ' + SPATIAL_SCHEMA);
  if (!/^1\./.test(String(out.schemaVersion))) bad('unsupported schemaVersion ' + out.schemaVersion);
  const cells = new Set((out.environment.cells || []).map((c) => c.cellId)), beds = new Map(out.beds.map((b) => [b.bedId, b])), classes = new Set(out.classes.map((c) => c.classKey)), frag = new Map(out.fragments.map((f) => [f.fragmentId, f]));
  for (const f of out.fragments) { if (!beds.has(f.bedId)) bad(`fragment ${f.fragmentId}: no bed ${f.bedId}`); if (!cells.has(f.cellId)) bad(`fragment ${f.fragmentId}: no cell ${f.cellId}`); if (!classes.has(f.classKey)) bad(`fragment ${f.fragmentId}: no class ${f.classKey}`); if (beds.has(f.bedId) && beds.get(f.bedId).revision !== f.bedRevision) bad(`fragment ${f.fragmentId}: made for another revision of its bed`); }
  for (const z of out.zones) { if (!beds.has(z.bedId)) bad(`zone ${z.zoneId}: no bed`); if (!classes.has(z.classKey)) bad(`zone ${z.zoneId}: no class`); let s = 0; for (const id of z.fragmentIds) { const f = frag.get(id); if (!f) { bad(`zone ${z.zoneId}: no fragment ${id}`); continue; } if (f.classKey !== z.classKey || f.bedId !== z.bedId) bad(`zone ${z.zoneId}: fragment ${id} belongs elsewhere`); s += f.areaM2; } if (Math.abs(s - z.areaM2) > 0.001) bad(`zone ${z.zoneId}: fragments add up to ${r4(s)} m², the zone says ${z.areaM2}`); }
  for (const b of out.beds) { const zs = out.zones.filter((z) => z.bedId === b.bedId), s = zs.reduce((a, z) => a + z.areaM2, 0), tol = Math.max(0.001, 1e-6 * b.areaM2) + 0.0005 * zs.length; if (Math.abs(s - b.areaM2) > tol) bad(`bed ${b.bedId}: zones add up to ${r4(s)} m², the bed is ${b.areaM2}`); }
  for (const c of out.closure.perBed) if (!c.closed) bad(`bed ${c.bedId}: fragments do not close on the bed`);
  const fp = out.downstream.fingerprint; for (const b of out.beds) if (fp.beds[b.bedId] !== b.revision) bad(`fingerprint of ${b.bedId} does not match its revision`);
  for (const k of ['intent', 'knowledge', 'mixes']) if (out.downstream[k] !== null) bad(`downstream.${k} must be empty in a Spatial Design output`);
  return { ok: !errors.length, errors };
}
// Has a design moved on since an output was written? -> the list of what changed (empty = still current)
export function changedSince(fingerprint, out) {
  const now = out.downstream.fingerprint, ch = [];
  for (const k of ['siteData', 'rule', 'scenario', 'fields']) if (fingerprint[k] !== now[k]) ch.push(k);
  for (const id of new Set([...Object.keys(fingerprint.beds), ...Object.keys(now.beds)])) if (fingerprint.beds[id] !== now.beds[id]) ch.push('bed:' + id);
  const a = fingerprint.bedRules || {}, b = now.bedRules || {}; for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[id] !== b[id] && now.beds[id] !== undefined) ch.push('bedRule:' + id);
  return ch;
}

// The Design Priority the beds of a scope are read by: [{ scheme, schemeLabel, own, ruleVersion, axes, bedIds, bedNames }].
// One entry when every bed follows the same classification; several when a bed has a priority of its own.
export function prioritiesOf(out, bedIds = null) {
  const C = out.versions.classification, by = new Map();
  for (const b of out.beds) { if (bedIds && !bedIds.includes(b.bedId)) continue; const P = (C.byBed && C.byBed[b.bedId]) || { scheme: C.scheme, schemeLabel: C.schemeLabel, own: false, ruleVersion: C.ruleVersion, axes: C.axes };
    const e = by.get(P.ruleVersion) || by.set(P.ruleVersion, { ...P, bedIds: [], bedNames: [] }).get(P.ruleVersion); e.bedIds.push(b.bedId); e.bedNames.push(b.name); e.own = e.own && P.own; }
  return [...by.values()];
}
