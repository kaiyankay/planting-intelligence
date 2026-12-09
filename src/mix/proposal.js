// Phase 03.1 R1 · the complete MIX PROPOSAL: how a language model (later) or a person (now) hands in whole mixes at once.
//
//     individual preference + spatial context + living knowledge
//         -> Mix Proposal (this file: one atomic submission, one or several independent mixes)
//         -> deterministic validation (validate.js)
//         -> editable mixes
//
// The proposer DESIGNS: it names the composition and says why, chooses plants by their stable ids, gives them roles it
// defines itself (required or optional), proportions, relationships it intends, and placement parameters. The engine CHECKS
// and COMPUTES: identity, every reference, the site comparison, the regional check, readiness. The line between the two is
// enforced here, because a fluent proposal is exactly where a design choice can pass for a fact:
//
//   - a proposal has NO field for a plant fact, for a computed area, for a fit, for a readiness or for "verified". A key
//     that is not in the schema is an error, not ignored (code UNEXPECTED_KEY);
//   - every reference must name a record that exists. A claim cited for a member must be about that member's plant. Nothing
//     can be cited from memory (UNKNOWN_REF, REF_NOT_ABOUT_PLANT);
//   - sizes are computed by the engine from the claims. A proposer may CHOOSE a radius or height (where the sources are
//     apart, or to depart from them); it is then recorded as model_proposed, shown beside what the claims give, and never
//     as claim_derived;
//   - spacing, cluster radius, packing: design parameters, recorded as model_proposed until the user confirms them;
//   - a relationship in a proposal is always a design proposal. Recorded and derived relations are found by the engine;
//   - the rationale is kept as the proposer's words and marked unchecked.
//
// Nothing here is a template. The four role structures of the course deck are composition knowledge the proposer may cite
// (knowledgeRefs: "struct:matrix-based#matrix"), combine, rename or ignore. No role has to be filled, no ratio is prescribed,
// and a mix is complete when the roles IT requires have members.
//
// Atomic: one submission is taken whole or refused whole, with every error listed so that it can be corrected and sent again.
// NO MODEL IS CALLED HERE OR ANYWHERE IN THIS PHASE. Offline, a submission is a labelled fixture or something a person typed.
import { checkScope } from './context.js';
import { buildMember, setParameter, basisOf, applyProportion } from './member.js';
import { plantFacts, regionalEvidence } from './facts.js';
import { completeness, spatialInputOf } from './shape.js';
import { SPACING_KINDS } from './validate.js';
import { clone, isNum, slug, uniq } from './util.js';

export const PROPOSAL_METHODS = { knowledge_candidate: 'Candidate · built by rule from the knowledge held · checked by the engine · not AI', test_fixture: 'TEST FIXTURE · proposal written offline for testing · not a live model response, not a recommendation', manual: 'Proposal typed by a person', live_model: 'Proposed by a language model · validated by the engine' };
export const PREMISE_FIELDS = ['underCrown', 'sunHours', 'soilMoisture', 'drainage', 'soilPH', 'slopePct'];
const str = (max, description) => ({ type: 'string', minLength: 1, maxLength: max, ...(description ? { description } : {}) }), refs = { type: 'array', maxItems: 40, items: { type: 'string', minLength: 1 }, description: 'ids of records in the knowledge base (claims, relations, recipes, structures, roles such as "struct:matrix-based#matrix"). Every id must exist.' };
// The shape a model or a person hands in. Also the input schema of the tool `submitMixProposal`.
export const MIX_PROPOSAL_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['proposals'],
  properties: {
    note: str(600, 'a remark on the whole submission; kept, not checked'),
    proposals: { type: 'array', minItems: 1, maxItems: 6, description: 'one or several INDEPENDENT mixes; alternatives side by side, never ranked', items: {
      type: 'object', additionalProperties: false, required: ['name', 'rationale', 'roles', 'members'],
      properties: {
        system: str(80, 'optional: the id of the planting system (role structure) this mix is an instance of, e.g. struct:matrix-based. Checked against the knowledge base.'), direction: { type: 'object', description: 'optional: which direction of the system this candidate takes (id, name, idea, differs); kept, not checked' },
        name: str(80), rationale: str(1200, 'why this composition, in your own words. Design reasoning: it is shown as yours and is not checked. Do not state site areas, fit or readiness here; the engine computes them.'),
        intendedFor: { type: 'array', maxItems: 6, description: 'where the mix is meant for, as conditions of the scope; compared with the real fragments', items: { type: 'object', additionalProperties: false, required: ['field'], properties: { field: { enum: PREMISE_FIELDS }, value: {}, in: { type: 'array' }, min: { type: 'number' }, max: { type: 'number' }, label: str(80) } } },
        knowledgeRefs: refs,
        roles: { type: 'array', minItems: 1, maxItems: 12, description: 'the functional roles of THIS mix. Yours to define. `required: false` marks a role the mix can do without.', items: { type: 'object', additionalProperties: false, required: ['id', 'name', 'required'], properties: { id: str(40), name: str(60), required: { type: 'boolean' }, description: str(300), knowledgeRefs: refs } } },
        members: { type: 'array', minItems: 1, maxItems: 24, items: { type: 'object', additionalProperties: false, required: ['ref', 'role', 'proportion'], properties: {
          ref: str(20, 'your own short handle for this member inside the proposal (A, B, ...)'), plantId: str(120, 'the stable id from the knowledge base'), plantName: str(120, 'only for a plant the knowledge base does not hold: it becomes a provisional name with nothing known'),
          role: str(40, 'the id of one of the roles above'),
          proportion: { type: 'object', additionalProperties: false, required: ['share', 'of'], properties: { share: { type: 'number', minimum: 0 }, of: { enum: ['count', 'cover'], description: 'count: a share of the number of plants. cover: a share of the ground; the engine derives the count from the radius' }, basis: str(300, 'why this share') } },
          requestedByUser: { type: 'boolean', description: 'true only for a plant the user asked for by name in this intent; the engine checks it' }, knowledgeRefs: refs, note: str(400) } } },
        relationships: { type: 'array', maxItems: 40, description: 'relations you INTEND between members. Always recorded as a design proposal.', items: { type: 'object', additionalProperties: false, required: ['kind', 'between'], properties: { kind: str(40), between: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string' } }, note: str(300), knowledgeRefs: refs } } },
        placement: { type: 'object', additionalProperties: false, properties: {
          pattern: { enum: ['area_fill', 'row', 'points'], description: 'OPTIONAL suggestion. How a mix is set out (area_fill over an area, points on a regular pattern, row along a line) is chosen by the designer where the mix is placed, in Composition, not in the mix. Give it only when the intention itself asks for a row or a regular pattern; leave it out otherwise' }, packingRatio: { type: ['number', 'null'] }, bufferM: { type: ['number', 'null'] }, layerSequence: { type: 'array', items: { type: 'string' } }, note: str(400),
          memberOrder: { type: 'object', additionalProperties: false, required: ['kind'], description: 'for a row or a point pattern with several members: their order. proportional_sequence = each member as often as its share, spread evenly; explicit = a repeating unit of member refs', properties: { kind: { enum: ['proportional_sequence', 'explicit'] }, refs: { type: 'array', maxItems: 48, items: { type: 'string' } } } },
          pointPattern: { type: 'object', additionalProperties: false, required: ['layout', 'spacingM'], description: 'for a point pattern: the grid. Its direction and position are chosen where the mix is applied', properties: { layout: { enum: ['square', 'triangular'] }, spacingM: { type: 'number', exclusiveMinimum: 0 } } },
          members: { type: 'array', maxItems: 24, items: { type: 'object', additionalProperties: false, required: ['ref'], properties: { ref: { type: 'string' }, spacing: { type: 'object', additionalProperties: false, required: ['kind', 'valueM'], properties: { kind: { enum: SPACING_KINDS }, valueM: { type: 'number', minimum: 0 } } }, clusterRadiusM: { type: 'number', minimum: 0 }, radiusM: { type: 'number' }, heightM: { type: 'number' }, note: str(300), knowledgeRefs: refs } } } } },
        knowledgeNeeds: { type: 'array', maxItems: 24, description: 'what you would want to know to do this better; a request for knowledge, not knowledge', items: { type: 'object', additionalProperties: false, required: ['plant', 'what'], properties: { plant: { type: 'string' }, what: str(120), why: str(300) } } },
      } } },
  },
};

// Strict structural check against the schema above: unknown keys, wrong types, missing fields. -> [{ path, code, message }]
function structure(schema, data, path, out) {
  const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
  if (schema.enum && !schema.enum.includes(data)) { out.push({ path, code: 'BAD_VALUE', message: `must be one of ${schema.enum.join(', ')}` }); return out; }
  if (schema.type) { const want = [].concat(schema.type), t = typeOf(data); if (!want.includes(t)) { out.push({ path, code: 'BAD_TYPE', message: `must be ${want.join(' or ')}, is ${t}` }); return out; } }
  if (typeof data === 'string') { if (schema.minLength && data.trim().length < schema.minLength) out.push({ path, code: 'EMPTY', message: 'must not be empty' }); if (schema.maxLength && data.length > schema.maxLength) out.push({ path, code: 'TOO_LONG', message: `at most ${schema.maxLength} characters` }); }
  if (typeof data === 'number') { if (!Number.isFinite(data)) out.push({ path, code: 'BAD_VALUE', message: 'must be finite' }); if (schema.minimum !== undefined && data < schema.minimum) out.push({ path, code: 'BAD_VALUE', message: `must be >= ${schema.minimum}` }); }
  if (Array.isArray(data)) { if (schema.minItems !== undefined && data.length < schema.minItems) out.push({ path, code: 'TOO_FEW', message: `needs at least ${schema.minItems}` }); if (schema.maxItems !== undefined && data.length > schema.maxItems) out.push({ path, code: 'TOO_MANY', message: `at most ${schema.maxItems}` }); if (schema.items) data.forEach((x, i) => structure(schema.items, x, `${path}[${i}]`, out)); }
  if (data && typeof data === 'object' && !Array.isArray(data) && schema.properties) {
    for (const k of schema.required || []) if (!(k in data)) out.push({ path: `${path}.${k}`, code: 'MISSING', message: 'is required' });
    for (const k of Object.keys(data)) { if (!(k in schema.properties)) out.push({ path: `${path}.${k}`, code: 'UNEXPECTED_KEY', message: `"${k}" is not part of a mix proposal. A proposal carries design choices only: plant facts, areas, fit, readiness and verification are the engine's to compute and cannot be handed in.` }); else structure(schema.properties[k], data[k], `${path}.${k}`, out); }
  }
  return out;
}
// what kind of record an id names, if any
function refKind(store, id) {
  if (store.claim(id)) return 'claim'; if (store.relationList.some((r) => r.id === id)) return 'relation'; if (store.recipes.some((r) => r.id === id)) return 'recipe'; if (store.structure(id)) return 'structure';
  const [sid, rid] = String(id).split('#'); const st = rid ? store.structure(sid) : null; if (st && st.roles.some((r) => r.id === rid)) return 'role';
  return store.source(id) ? 'source' : null;
}

// checkMixProposals(doc, { store, region, out, scope, intent }) -> { ok, errors, warnings, proposals: [resolved], newPlants }
// Errors refuse the whole submission. Warnings travel with the mix and are shown.
export function checkMixProposals(doc, { store, out = null, scope = null, intent = null } = {}) {
  const errors = structure(MIX_PROPOSAL_SCHEMA, doc, '$', []), warnings = [], resolved = [], newPlants = [];
  if (errors.length) return { ok: false, stage: 'structure', errors, warnings, proposals: [], newPlants };
  const E = (i, path, code, message, detail = null) => errors.push({ proposal: i, path: `$.proposals[${i}]${path}`, code, message, ...(detail ? { detail } : {}) }), W = (i, path, code, message) => warnings.push({ proposal: i, path: `$.proposals[${i}]${path}`, code, message });
  const requiredByUser = new Set(); for (const r of (intent && intent.requests) || []) if (r.kind === 'require' && r.query) { for (const id of r.query.plantIds || []) requiredByUser.add(store.plantId(id) || id); for (const n of r.query.plants || []) { const x = store.resolve(n.name); if (x.matches.length === 1) requiredByUser.add(x.matches[0]); } }
  const names = new Set();
  doc.proposals.forEach((p, i) => {
    if (names.has(p.name.trim().toLowerCase())) E(i, '.name', 'DUPLICATE_NAME', 'two proposals of one submission have the same name'); names.add(p.name.trim().toLowerCase());
    const cite = (list, path, plantId = null) => (list || []).map((id) => { const kind = refKind(store, id); if (!kind) { E(i, path, 'UNKNOWN_REF', `"${id}" names no record in the knowledge base. A reference must point at a record that exists; nothing can be cited from memory.`); return null; }
      if (kind === 'claim') { const c = store.claim(id); if (plantId && !(c.subjects || [c.subject]).includes(plantId)) E(i, path, 'REF_NOT_ABOUT_PLANT', `claim ${id} is about ${c.subject}, not about ${plantId}: it cannot support this member`); else if (store.isPending(c)) W(i, path, 'PENDING_REF', `claim ${id} is a model statement the user has not accepted; nothing is computed from it`); else if (!store.isActive(c)) W(i, path, 'INACTIVE_REF', `claim ${id} is retired or excluded`); }
      if (kind === 'relation' && plantId) { const r = store.relationList.find((x) => x.id === id); if (r.a !== plantId && r.b !== plantId) E(i, path, 'REF_NOT_ABOUT_PLANT', `relation ${id} does not involve ${plantId}`); }
      return { id, kind }; }).filter(Boolean);
    const roleIds = new Set(); for (const [k, r] of p.roles.entries()) { if (roleIds.has(r.id)) E(i, `.roles[${k}].id`, 'DUPLICATE_ROLE', `role id ${r.id} twice`); roleIds.add(r.id); }
    const roles = p.roles.map((r, k) => ({ id: r.id, name: r.name.trim(), required: r.required, ...(r.description ? { description: r.description } : {}), knowledgeRefs: cite(r.knowledgeRefs, `.roles[${k}].knowledgeRefs`).map((x) => x.id) }));
    if (p.system && !store.structure(p.system)) E(i, '.system', 'UNKNOWN_REF', `"${p.system}" is not a planting system of the knowledge base`);
    const R = { system: p.system || null, direction: p.direction ? clone(p.direction) : null, name: p.name.trim(), rationale: p.rationale.trim(), roles, members: [], relationships: [], knowledgeRefs: cite(p.knowledgeRefs, '.knowledgeRefs').map((x) => x.id), premise: null, placement: null, knowledgeNeeds: clone(p.knowledgeNeeds || []), scope: scope ? clone(scope) : null };
    if (scope && out) for (const e of checkScope(scope, out)) E(i, '.scope', e.code, e.message);
    for (const [k, c] of (p.intendedFor || []).entries()) if (c.value === undefined && !Array.isArray(c.in) && c.min === undefined && c.max === undefined) E(i, `.intendedFor[${k}]`, 'BAD_VALUE', 'a condition needs value, in, or min / max');
    if (p.intendedFor && p.intendedFor.length) R.premise = p.intendedFor.map((c) => ({ ...c, ...(c.field === 'underCrown' && c.label === undefined ? { label: c.value === 'open' || c.value === false ? 'open sky, not under a tree crown' : 'under a recorded tree crown' } : {}) }));
    const seenRef = new Set(), seenPlant = new Set(), of = uniq(p.members.map((m) => m.proportion.of));
    if (of.length > 1) E(i, '.members', 'MIXED_PROPORTIONS', 'within one mix every share is of the same thing: all "count" or all "cover"');
    if (!p.members.some((m) => m.proportion.share > 0)) E(i, '.members', 'NO_SHARE', 'at least one member needs a positive share');
    p.members.forEach((m, k) => {
      const at = `.members[${k}]`; if (seenRef.has(m.ref)) E(i, at + '.ref', 'DUPLICATE_REF', `member handle ${m.ref} twice`); seenRef.add(m.ref);
      if (!roleIds.has(m.role)) E(i, at + '.role', 'UNKNOWN_ROLE', `member ${m.ref} names role "${m.role}", which this proposal does not declare`);
      let plantId = null, fresh = null;
      if (m.plantId && m.plantName) E(i, at, 'TWO_IDENTITIES', 'give plantId for a plant of the knowledge base, or plantName for one it does not hold; not both');
      else if (m.plantId) { plantId = store.plantId(m.plantId); if (!plantId) E(i, at + '.plantId', 'UNKNOWN_PLANT', `"${m.plantId}" is not an id of the knowledge base. Ids are not invented: read them from retrieval, or give plantName for a plant the base does not hold.`); }
      else if (m.plantName) { const r = store.resolve(m.plantName); if (r.status === 'ambiguous') E(i, at + '.plantName', 'AMBIGUOUS_PLANT', `"${m.plantName}": ${r.note}`, { choices: r.matches, canAdd: !!r.canAdd }); else if (r.status === 'unknown') { fresh = m.plantName.trim(); plantId = 'my:' + slug(fresh); if (!newPlants.includes(fresh)) newPlants.push(fresh); W(i, at + '.plantName', 'NEW_PLANT', `"${fresh}" is not in the knowledge base: it would be added as a provisional name with nothing known about it`); } else { plantId = r.matches[0]; W(i, at + '.plantName', 'NAME_RESOLVED', `"${m.plantName}" was resolved to ${plantId}; use the id`); } }
      else E(i, at, 'NO_PLANT', 'a member needs plantId (or plantName for a plant the base does not hold)');
      if (plantId) { if (seenPlant.has(plantId)) E(i, at, 'DUPLICATE_PLANT', `${plantId} is a member twice`); seenPlant.add(plantId); }
      let requested = false; if (m.requestedByUser) { if (plantId && requiredByUser.has(plantId)) requested = true; else W(i, at + '.requestedByUser', 'NOT_REQUESTED', `the intent does not require ${plantId || m.plantName} by name; the mark was dropped`); }
      R.members.push({ ref: m.ref, plantId, newPlant: fresh, role: m.role, proportion: { share: m.proportion.share, of: m.proportion.of, basis: m.proportion.basis || null }, requested, knowledgeRefs: fresh ? [] : cite(m.knowledgeRefs, at + '.knowledgeRefs', plantId).map((x) => x.id), note: m.note || null });
    });
    // Final AI Integration: a plant the designer asked for by name is theirs to drop, not the proposer's
    for (const id of requiredByUser) if (!seenPlant.has(id)) W(i, '.members', 'REQUIRED_PLANT_MISSING', `the designer asked for ${store.plant(id) ? store.plant(id).name : id} by name and this mix does not hold it. A plant they named is kept; if it is known not to fit, say so and let them decide.`);
    for (const r of roles) if (r.required && !p.members.some((m) => m.role === r.id)) W(i, '.roles', 'REQUIRED_ROLE_OPEN', `the proposal requires the role "${r.name}" and gives it no member: the mix will be incomplete by its own definition`);
    (p.relationships || []).forEach((r, k) => { const at = `.relationships[${k}]`; if (r.between[0] === r.between[1]) E(i, at, 'BAD_VALUE', 'a relationship is between two different members'); for (const x of r.between) if (!seenRef.has(x)) E(i, at + '.between', 'UNKNOWN_MEMBER', `no member ${x} in this proposal`); R.relationships.push({ kind: r.kind.trim(), between: r.between.slice(), note: r.note || null, knowledgeRefs: cite(r.knowledgeRefs, at + '.knowledgeRefs').map((x) => x.id) }); });
    if (p.placement) { const pl = p.placement; for (const k of ['packingRatio', 'bufferM']) if (pl[k] !== undefined && pl[k] !== null && (!isNum(pl[k]) || pl[k] < 0 || (k === 'packingRatio' && pl[k] === 0))) E(i, `.placement.${k}`, 'BAD_VALUE', `${k} is a positive number or null`);
      R.placement = { pattern: pl.pattern ?? null, packingRatio: pl.packingRatio ?? null, bufferM: pl.bufferM ?? null, layerSequence: pl.layerSequence || null, note: pl.note || null, members: [] };
      if (pl.memberOrder) { const o = pl.memberOrder; if (o.kind === 'explicit') { if (!Array.isArray(o.refs) || !o.refs.length) E(i, '.placement.memberOrder.refs', 'BAD_VALUE', 'an explicit order is a list of member refs'); else for (const x of o.refs) if (!seenRef.has(x)) E(i, '.placement.memberOrder.refs', 'UNKNOWN_MEMBER', `no member ${x} in this proposal`); } R.placement.memberOrder = { kind: o.kind, refs: o.kind === 'explicit' ? (o.refs || []).slice() : null }; }
      if (pl.pointPattern) { const g = pl.pointPattern; if (!isNum(g.spacingM) || g.spacingM <= 0) E(i, '.placement.pointPattern.spacingM', 'BAD_VALUE', 'the grid spacing is a number of metres > 0'); R.placement.pointPattern = { layout: g.layout, spacingM: g.spacingM }; }
      (pl.members || []).forEach((x, k) => { const at = `.placement.members[${k}]`, mem = R.members.find((m) => m.ref === x.ref); if (!mem) { E(i, at + '.ref', 'UNKNOWN_MEMBER', `no member ${x.ref} in this proposal`); return; }
        for (const f of ['radiusM', 'heightM']) if (x[f] !== undefined && !(isNum(x[f]) && x[f] > 0)) E(i, `${at}.${f}`, 'BAD_VALUE', `${f} is a number of metres > 0`);
        R.placement.members.push({ ref: x.ref, spacing: x.spacing ? { kind: x.spacing.kind, valueM: x.spacing.valueM } : null, clusterRadiusM: x.clusterRadiusM ?? null, radiusM: x.radiusM ?? null, heightM: x.heightM ?? null, note: x.note || null, knowledgeRefs: mem.newPlant ? [] : cite(x.knowledgeRefs, at + '.knowledgeRefs', mem.plantId).map((c) => c.id) }); }); }
    resolved.push(R);
  });
  return { ok: !errors.length, stage: errors.length ? 'references' : 'ok', errors, warnings, proposals: resolved, newPlants };
}

// One checked proposal -> a mix object. Every plant-derived value is computed here from the knowledge; every design value
// the proposer gave is recorded with who gave it. `by` is 'model' (also for a fixture that stands in for one) or 'user'.
export function buildProposedMix(R, { store, region, id, method, intentId = null, scope, by = 'model', label = null, source = null, warnings = [] }) {
  const kind = by === 'user' ? 'user_selected' : 'model_proposed', cover = R.members[0].proportion.of === 'cover', notes = [];
  const members = R.members.map((x, i) => {
    const role = R.roles.find((r) => r.id === x.role), m = buildMember(store, region, x.plantId, { id: 'm' + (i + 1), role: role.name, roleId: role.id, weight: cover ? null : x.proportion.share,
      proportion: { intent: x.proportion.of, value: x.proportion.share, basis: 'designer_choice', by, confirmed: by === 'user', note: x.proportion.basis || `a share of the ${cover ? 'ground' : 'number of plants'}, proposed by the ${by}` } });
    const ev = regionalEvidence(plantFacts(store, x.plantId, region));
    m.ref = x.ref; m.knowledgeRefs = x.knowledgeRefs.slice(); if (x.note) m.rationale = { text: x.note, by, checked: false };
    m.why = { role: [{ criterion: 'proposed', detail: `placed in this role by the ${by}: a design decision, not a property of the species`, claimIds: x.knowledgeRefs.filter((r) => store.claim(r)) }], requests: [], regional: { level: ev.level, supports: ev.supports, state: ev.state, note: ev.note, refs: ev.refs }, named: x.requested ? 'named by the user' : null, fromPool: false, cited: x.knowledgeRefs.slice() };
    if (x.requested) m.requested = { by: 'user', how: 'required in the intent' };
    return m; });
  const byRef = new Map(R.members.map((x, i) => [x.ref, members[i]]));
  for (const x of (R.placement && R.placement.members) || []) { const m = byRef.get(x.ref);
    for (const f of ['radiusM', 'heightM']) if (x[f] !== null) { const was = m[f], wb = basisOf(m, f); setParameter(m, f, x[f], kind, x.knowledgeRefs, `${x.note ? x.note + ' · ' : ''}chosen by the ${by} as a design parameter${was !== null ? `; the claims give ${was} m (${wb.kind})` : m.sizeOptions && m.sizeOptions[f] ? '; the sources are apart and the engine had no agreed value' : '; no claim gives one'}. Not a plant fact.`); if (was !== null && Math.abs(was - x[f]) / was > 0.25) notes.push(`${m.id} (${m.plantName}): the proposed ${f} ${x[f]} m departs from the ${was} m the claims give`); if (m.sizeOptions) { delete m.sizeOptions[f]; if (!Object.keys(m.sizeOptions).length) delete m.sizeOptions; } }
    if (x.radiusM !== null) applyProportion(m);   // a count that follows from a cover share follows this radius too
    if (x.spacing) setParameter(m, 'spacing', x.spacing, kind, x.knowledgeRefs, `${x.note ? x.note + ' · ' : ''}proposed by the ${by} as a design parameter; not a plant fact`);
    if (x.clusterRadiusM !== null) setParameter(m, 'clusterRadiusM', x.clusterRadiusM, kind, x.knowledgeRefs, `${x.note ? x.note + ' · ' : ''}proposed by the ${by} as a design parameter; not a plant fact`); }
  const P = R.placement || { pattern: null, packingRatio: null, bufferM: null, layerSequence: null }, basis = {}; for (const k of ['packingRatio', 'bufferM']) if (P[k] !== null && P[k] !== undefined) basis[k] = kind;
  const order = P.memberOrder ? (P.memberOrder.kind === 'explicit' ? { kind: 'explicit', memberIds: P.memberOrder.refs.map((x) => byRef.get(x).id) } : { kind: 'proportional_sequence' }) : null; if (order) basis.memberOrder = kind; if (P.pointPattern) basis.pointPattern = kind;
  const mix = { id, revision: 1, name: R.name, method, intentRefs: intentId ? [intentId] : [], scope: clone(scope), weightBasis: 'relative_count', members,
    roles: R.roles.map((r) => ({ id: r.id, name: r.name, required: r.required, ...(r.description ? { description: r.description } : {}), knowledgeRefs: r.knowledgeRefs })),
    rationale: { text: R.rationale, by, checked: false, note: 'the proposer\'s reasoning in its own words; the engine has not checked it and it is not a statement about any plant' },
    premise: R.premise, compositionRefs: R.knowledgeRefs.slice(), recipeRefs: uniq([...R.knowledgeRefs, ...R.roles.flatMap((r) => r.knowledgeRefs)].map((x) => String(x).split('#')[0]).filter((x) => store.structure(x) || store.recipes.some((r) => r.id === x))), relationships: [],
    proposedRelationships: R.relationships.map((r) => ({ kind: r.kind, memberRefs: r.between.map((x) => byRef.get(x).id), basis: 'design_proposal', by, note: r.note, refs: r.knowledgeRefs.slice() })),
    placementRules: { ...(P.pattern ? { pattern: P.pattern, spatialInput: spatialInputOf(P.pattern) } : { pattern: null }), packingRatio: P.packingRatio ?? null, seed: null, bufferM: P.bufferM ?? null, layerSequence: P.layerSequence || uniq(members.slice().sort((a, b) => (b.heightM ?? -1) - (a.heightM ?? -1)).map((m) => m.role)), geometryRef: null, ...(order ? { memberOrder: order } : {}), ...(P.pointPattern ? { pointPattern: { layout: P.pointPattern.layout, spacingM: P.pointPattern.spacingM } } : {}), ...(Object.keys(basis).length ? { basis } : {}), ...(P.note ? { note: P.note } : {}) },
    validation: null, structureRef: null };
  const ST = R.system ? store.structure(R.system) : null; if (ST) { mix.structureRef = { id: ST.id, name: ST.name, source: ST.source, proposed: false }; if (ST.requiredAnyOf) mix.requiredAnyOf = ST.requiredAnyOf; }
  const done = completeness(mix);
  mix.proposal = { status: done.status, structureId: ST ? ST.id : null, direction: R.direction || null, requestId: null, openRoles: done.requiredOpen, optionalOpen: done.optionalOpen, alternates: {}, order: 'not_ranked', assumptions: cover ? ['P-1'] : [], label: label || PROPOSAL_METHODS[method] || method, source,
    submission: { by, warnings: [...warnings.map((w) => w.message), ...notes], knowledgeNeeds: R.knowledgeNeeds, newPlants: R.members.filter((x) => x.newPlant).map((x) => x.newPlant) },
    why: 'A complete mix proposal: composition, roles, proportions, relationships and placement parameters are design choices of the proposer. Identity, references, site comparison and regional checks were computed by the engine.' };
  return mix;
}
