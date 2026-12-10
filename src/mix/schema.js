// Phase 03.1 · the Mix Palette contract (what Phase 03 hands to Phase 04), as a JSON Schema, and a small checker for it.
//
// Started from the proposal in the task package (MIX_CONTRACT.schema.json, 0.1.0). Refinements made while implementing, all
// additive or clarifying; each is listed in docs/phase-03-1/MIX_CONTRACT.md:
//   + `schema` names the document type                    + check state `mixed` for checks that are areas
//   + member: plantName, roleId, targetCoverShare, check / assumption / tier on a niche rule
//   + mix: structureRef, provenance, claimPins (the content mark of every claim a mix leans on)
//   + placementRules.basis; validation: warnings, assumed, fit, contextKey, fingerprint, knowledgeRevision
//   + top level: producedBy, exportedAt, spatialRef, sources, assumptions, knowledgeDelta (the user's own additions a mix refers to)
// 0.2.0 (R1), additive: a 0.1.0 file is still read (palette.js upgrades it on reading).
// 0.3.0 (R2), additive: 0.1.0 and 0.2.0 files are still read.
//   + placementRules.memberOrder   { kind: proportional_sequence | explicit, memberIds? } | null   the order of several plants on a line / a point pattern
//   + placementRules.pointPattern  { layout: square | triangular, spacingM } | null                 the grid of a point pattern (direction and position are set where it is applied)
//   + validation.ruleState, ruleBlockers, geometry     the rules of the mix apart from the geometry Composition supplies
//   + member: weight may be null while a cover share waits for a radius; proportion { intent: count | cover, value, basis, by,
//     confirmed }; sizeOptions; requested; parameterBasis kinds provisional, model_proposed, size_derived
//   + niche rule: operator light_class; disputed; conditions
//   + mix: roles [{ id, name, required }], requiredAnyOf, rationale, premise, compositionRefs, proposedRelationships
//   + placementRules.spatialInput (area | line | points | unknown)
//   + validation: placementState (concept | provisional | validated_input), suitability, completeness, premise, members
// 0.4.0 (R3.1), additive: 0.1.0 to 0.3.0 files are still read, unchanged.
//   ~ placementRules.pattern is OPTIONAL (absent or null). The placement kind (area fill, pattern, row) belongs to one
//     application of the mix in Composition (the assignment), not to the mix. A pattern an older mix names is kept as its
//     historical preference: a suggestion for Composition, never applied without being chosen there.
//   ~ the reader takes the kind of the application: readPlacementInput(palette, mixId, { kind, geometry, application })
// The schema checks STRUCTURE only. References, weights, scope and staleness are checked at run time (palette.js checkPalette).
export const PALETTE_SCHEMA_ID = 'planting-intelligence/mix-palette';
export const PALETTE_VERSION = '0.4.0';
export const PALETTE_VERSIONS_READ = ['0.1.0', '0.2.0', '0.3.0', '0.4.0'];

const refs = { type: 'array', uniqueItems: true, items: { type: 'string', minLength: 1 } };
const nullablePositive = { type: ['number', 'null'], exclusiveMinimum: 0 };
const nullableNonnegative = { type: ['number', 'null'], minimum: 0 };
const area = { type: 'object', required: ['supported', 'notSupported', 'unknown'], properties: { supported: { type: 'number', minimum: 0 }, notSupported: { type: 'number', minimum: 0 }, unknown: { type: 'number', minimum: 0 } } };
const scope = { type: 'object', required: ['kind'], properties: { kind: { enum: ['allBeds', 'selectedBeds', 'bed', 'zone', 'classGroup'] }, bedIds: refs, bedId: { type: 'string' }, zoneId: { type: 'string' }, classKey: { type: 'string' } } };
const member = { type: 'object', required: ['id', 'plantId', 'role', 'weight', 'radiusM', 'heightM', 'spacing', 'clusterRadiusM', 'claimRefs', 'parameterBasis'], properties: {
  id: { type: 'string', minLength: 1 }, plantId: { type: 'string', minLength: 1 }, plantName: { type: 'string' }, role: { type: 'string', minLength: 1 }, roleId: { type: ['string', 'null'] }, weight: { type: ['number', 'null'], minimum: 0 }, targetCoverShare: { type: 'number', minimum: 0 }, proportion: { type: 'object', required: ['intent', 'value'], properties: { intent: { enum: ['count', 'cover'] }, value: { type: 'number', minimum: 0 }, basis: { type: 'string' }, by: { type: 'string' }, confirmed: { type: 'boolean' } } }, sizeOptions: { type: 'object' }, requested: { type: 'object' },
  radiusM: nullablePositive, heightM: nullablePositive, spacing: { type: ['object', 'null'], required: ['kind', 'valueM'], properties: { kind: { enum: ['center_to_center_m', 'edge_gap_m'] }, valueM: { type: 'number', minimum: 0 } } }, clusterRadiusM: nullableNonnegative, claimRefs: refs,
  parameterBasis: { type: 'array', items: { type: 'object', required: ['field', 'kind', 'refs'], properties: { field: { type: 'string' }, kind: { enum: ['claim_derived', 'user_selected', 'provisional', 'model_proposed', 'design_assumption', 'size_derived', 'unknown'] }, refs, note: { type: 'string' } } } },
  nicheRules: { type: 'array', items: { type: 'object', required: ['field', 'operator', 'value', 'claimRefs'], properties: { field: { type: 'string' }, operator: { enum: ['in', 'range', 'light_class', 'min', 'max', 'equals', 'custom'] }, disputed: { type: 'array' }, undetermined: { type: 'array' }, conditions: { type: 'array' }, unit: { type: ['string', 'null'] }, claimRefs: refs, check: { type: 'string' }, assumption: { type: 'string' }, tier: { type: 'string' } } } } } };
const check = { type: 'object', required: ['kind', 'state', 'refs'], properties: { kind: { type: 'string' }, group: { type: 'string' }, state: { enum: ['supported', 'not_supported', 'unknown', 'not_applicable', 'mixed'] }, memberId: { type: 'string' }, refs, note: { type: 'string' }, areaM2: area } };
const mix = { type: 'object', required: ['id', 'revision', 'name', 'method', 'intentRefs', 'scope', 'weightBasis', 'members', 'recipeRefs', 'relationships', 'placementRules', 'validation'], properties: {
  id: { type: 'string', minLength: 1 }, revision: { type: 'integer', minimum: 1 }, name: { type: 'string', minLength: 1 }, method: { enum: ['manual', 'deterministic_prototype', 'knowledge_candidate', 'test_fixture', 'live_model'] }, intentRefs: refs, scope, weightBasis: { const: 'relative_count' },
  members: { type: 'array', minItems: 1, items: member }, recipeRefs: refs,
  roles: { type: 'array', items: { type: 'object', required: ['id', 'name', 'required'], properties: { id: { type: 'string', minLength: 1 }, name: { type: 'string', minLength: 1 }, required: { type: 'boolean' } } } }, requiredAnyOf: { type: 'array' }, rationale: { type: ['object', 'null'] }, premise: { type: ['array', 'null'] }, compositionRefs: refs,
  proposedRelationships: { type: 'array', items: { type: 'object', required: ['kind', 'memberRefs', 'basis'], properties: { kind: { type: 'string' }, memberRefs: refs, basis: { const: 'design_proposal' } } } },
  relationships: { type: 'array', items: { type: 'object', required: ['kind', 'memberRefs', 'basis', 'refs'], properties: { kind: { type: 'string' }, memberRefs: refs, basis: { enum: ['recorded', 'derived', 'design_proposal'] }, refs, method: { type: 'string' } } } },
  placementRules: { type: 'object', required: ['packingRatio', 'seed'], properties: { pattern: { enum: ['area_fill', 'points', 'row', 'custom', 'unknown', null] }, spatialInput: { enum: ['area', 'line', 'points', 'unknown'] }, packingRatio: nullablePositive, seed: { type: ['integer', 'null'] }, bufferM: nullableNonnegative, layerSequence: { type: 'array', items: { type: 'string' } }, geometryRef: { type: ['string', 'null'] }, memberOrder: { type: ['object', 'null'], properties: { kind: { enum: ['proportional_sequence', 'explicit'] }, memberIds: { type: 'array', items: { type: 'string' } } } }, pointPattern: { type: ['object', 'null'], properties: { layout: { enum: ['square', 'triangular'] }, spacingM: { type: 'number', exclusiveMinimum: 0 } } } } },
  validation: { type: 'object', required: ['readiness', 'checks', 'blockers'], properties: { readiness: { enum: ['draft', 'conditional', 'parameter_ready', 'stale'] }, placementState: { enum: ['invalid', 'concept', 'provisional', 'validated_input'] }, ruleState: { enum: ['invalid', 'concept', 'provisional', 'validated_input'] }, ruleBlockers: { type: 'array', items: { type: 'string' } }, geometry: { type: 'object' }, suitability: { type: 'object', required: ['state'], properties: { state: { enum: ['known_mismatch', 'partial_mismatch', 'provisional_concept', 'no_known_mismatch'] }, personalDraft: { type: 'boolean' } } }, completeness: { type: 'object' }, checks: { type: 'array', items: check }, blockers: { type: 'array', items: { type: 'string' } }, warnings: { type: 'array', items: { type: 'string' } } } },
  claimPins: { type: 'object' } } };
export const PALETTE_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'urn:planting-intelligence:mix-palette:0.4.0', title: 'Planting Intelligence · Mix Palette (Phase 03 -> Phase 04)',
  description: 'Reusable mixes chosen by one user for one site: members, roles, relative counts, operational parameters, placement rules, and what is and is not known. No plant position, no bed assignment, and (0.4.0) no placement kind: area fill, pattern or row is chosen where a mix is placed. Structural validation only; it is not ecological or placement validation.',
  type: 'object', required: ['schema', 'schemaVersion', 'siteRegion', 'spatialFingerprint', 'knowledgeRevision', 'intents', 'mixes', 'palette'],
  properties: {
    schema: { const: PALETTE_SCHEMA_ID }, schemaVersion: { enum: PALETTE_VERSIONS_READ }, exportedAt: { type: 'string' },
    siteRegion: { type: 'object', required: ['siteId', 'regionId', 'label', 'sourceRefs'], properties: { siteId: { type: 'string' }, regionId: { type: 'string' }, label: { type: 'string' }, sourceRefs: refs } },
    spatialFingerprint: { type: 'object', required: ['siteData', 'rule', 'scenario', 'fields', 'beds'], description: 'the fingerprint of the Phase 02 Spatial Design output, unchanged in structure and meaning' },
    knowledgeRevision: { type: 'string', minLength: 1 },
    intents: { type: 'array', items: { type: 'object', required: ['id', 'originalText', 'scope', 'requests'], properties: { id: { type: 'string' }, originalText: { type: 'string' }, scope: { enum: ['project', 'mix', 'personal'] }, requests: { type: 'array', items: { type: 'object', required: ['text', 'kind'], properties: { text: { type: 'string' }, kind: { enum: ['prefer', 'require', 'exclude', 'open'] } } } } } } },
    mixes: { type: 'array', items: mix }, palette: { type: 'array', uniqueItems: true, items: { type: 'string' }, description: 'ids of the mixes the user keeps. Not bed assignments.' },
    sources: refs, knowledgeDelta: { type: ['object', 'null'] },
  },
};

// A checker for the subset of JSON Schema used above: type, const, enum, required, properties, items, minItems, minLength,
// minimum, exclusiveMinimum, uniqueItems. -> list of { path, message } (empty = structurally valid)
export function checkSchema(schema, data, path = '$', out = []) {
  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
  if (schema.const !== undefined && data !== schema.const) out.push({ path, message: `must be ${JSON.stringify(schema.const)}` });
  if (schema.enum && !schema.enum.includes(data)) out.push({ path, message: `must be one of ${schema.enum.map((v) => (v === null ? 'null' : v)).join(', ')}` });
  if (schema.type) { const want = [].concat(schema.type), t = typeOf(data); if (!want.includes(t) && !(t === 'integer' && want.includes('number'))) { out.push({ path, message: `must be ${want.join(' or ')}, is ${t}` }); return out; } }
  if (typeof data === 'number') { if (schema.minimum !== undefined && data < schema.minimum) out.push({ path, message: `must be >= ${schema.minimum}` }); if (schema.exclusiveMinimum !== undefined && data <= schema.exclusiveMinimum) out.push({ path, message: `must be > ${schema.exclusiveMinimum}` }); if (!Number.isFinite(data)) out.push({ path, message: 'must be finite' }); }
  if (typeof data === 'string' && schema.minLength !== undefined && data.length < schema.minLength) out.push({ path, message: 'must not be empty' });
  if (Array.isArray(data)) { if (schema.minItems !== undefined && data.length < schema.minItems) out.push({ path, message: `needs at least ${schema.minItems} item(s)` }); if (schema.uniqueItems && new Set(data.map((x) => JSON.stringify(x))).size !== data.length) out.push({ path, message: 'items must be unique' }); if (schema.items) data.forEach((x, i) => checkSchema(schema.items, x, `${path}[${i}]`, out)); }
  if (data && typeof data === 'object' && !Array.isArray(data)) { for (const k of schema.required || []) if (!(k in data)) out.push({ path: `${path}.${k}`, message: 'is required' }); for (const [k, s] of Object.entries(schema.properties || {})) if (k in data) checkSchema(s, data[k], `${path}.${k}`, out); }
  return out;
}
