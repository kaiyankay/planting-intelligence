// Phase 03.1 · the Mix Palette file: writing it, reading it back, checking what it refers to, and knowing when it is out of date.
//
// A palette file holds the mixes one user chose to keep, the intents behind them, the fingerprint of the spatial design they
// were validated against and the revision of the knowledge they were made from. It holds no bed assignment and no plant
// position: "which mix goes where" is Phase 04.
//
// OUT OF DATE follows the fingerprint semantics of Phase 02 unchanged (src/design/contract.js: changedSince):
//   a bed of the scope was edited, split, merged or deleted      -> the mixes scoped to it are stale
//   a bed was added                                              -> only "all beds" scopes are stale (their summary changed)
//   a condition record or the scenario changed, a field changed  -> every mix is stale (cell values changed)
//   the classification rule changed                              -> only zone and class-group scopes are stale: class identity
//                                                                   changed; raw cell values and bed geometry did not
//   the selection or the working area changed                    -> nothing
// A stale mix keeps its composition; only its validation is redone. A scope that no longer exists is reported as missing and
// is never quietly re-aimed at another bed or class.
import { changedSince } from '../design/contract.js';
import { PALETTE_SCHEMA, PALETTE_SCHEMA_ID, PALETTE_VERSION, PALETTE_VERSIONS_READ, checkSchema } from './schema.js';
import { PROPOSAL_METHODS } from './proposal.js';
import { hasShare } from './shape.js';
import { checkScope } from './context.js';
import { intentForContract } from './intent.js';
import { ASSUMPTIONS } from './niche.js';
import { WEIGHT_ASSUMPTIONS } from './compose.js';
import { MixError, clone, isNum, uniq } from './util.js';

export const ENGINE_VERSION = '0.3.0';
export const PARAMETER_RULES = { 'P-S1': { field: 'spacing', text: 'Provisional spacing: where a member has an operational radius, edge gap 0 (plants of the member touch at that radius; centre distance 2 r). Proposed by the engine, marked provisional, confirmed or changed by the user. A design parameter, not a plant fact.' } };
// a mix as it goes into the file: the contract fields first, the explanatory extras kept under `provenance`
export function mixForContract(mix) {
  const m = clone(mix), { proposal, why, history, memberSeq, ...rest } = m; void why;
  rest.members = rest.members.map(({ why: w, replaces, ...mm }) => ({ ...mm, ...(replaces ? { replaces } : {}), ...(w ? { selection: { requests: (w.requests || []).map((r) => r.requestId), regional: w.regional ? w.regional.level : null, fromPool: !!w.fromPool, named: !!w.named, cited: w.cited || [] } } : {}) }));
  // a reference is its id (contract: strings); mixes built before 2026-12-09 may hold { id, kind } here
  if (Array.isArray(rest.compositionRefs)) rest.compositionRefs = rest.compositionRefs.map((x) => (x && typeof x === 'object' ? x.id : x)).filter(Boolean);
  rest.provenance = { method: mix.method, label: (proposal && proposal.label) || { deterministic_prototype: 'Offline prototype composer · test tool · not AI, not a recommendation', manual: 'Made by hand', ...PROPOSAL_METHODS }[mix.method] || mix.method, proposal: proposal ? { ...(proposal.followUpsSeen !== undefined ? { followUpsSeen: proposal.followUpsSeen } : {}), status: proposal.status, structureId: proposal.structureId, openRoles: proposal.openRoles, optionalOpen: proposal.optionalOpen || [], assumptions: proposal.assumptions, label: proposal.label || null, source: proposal.source || null, submission: proposal.submission || null } : null, history: history || [], memberSeq: memberSeq || null };
  return rest;
}
export function exportPalette({ mixes, palette, intents, region, out, store, now = null, includeDelta = true }) {
  const kept = palette.map((id) => mixes.find((m) => m.id === id)).filter(Boolean), intentIds = new Set(kept.flatMap((m) => m.intentRefs));
  const userPlants = uniq(kept.flatMap((m) => m.members.map((x) => x.plantId)).filter((id) => store.plant(id) && store.plant(id).origin === 'user'));
  return {
    schema: PALETTE_SCHEMA_ID, schemaVersion: PALETTE_VERSION, exportedAt: now || new Date().toISOString(),
    producedBy: { stage: '03 Intention & Mix', product: 'Planting Intelligence', engine: 'mix-engine@' + ENGINE_VERSION, note: 'Mixes are reusable design objects. Nothing in this file places a plant or assigns a mix to a bed.' },
    siteRegion: { siteId: region.siteId, regionId: region.regionId, label: region.label, sourceRefs: region.sourceRefs.slice() },
    spatialRef: { schema: out.schema, schemaVersion: out.schemaVersion, site: out.versions.site.id }, spatialFingerprint: clone(out.downstream.fingerprint),
    knowledgeRevision: store.revision, knowledgeSeed: store.seedRevision, knowledgeLayers: store.layers.map((l) => ({ id: l.id, revision: l.revision, visibility: l.visibility })),
    intents: intents.filter((i) => intentIds.has(i.id)).map(intentForContract), mixes: kept.map(mixForContract), palette: kept.map((m) => m.id),
    // the growth form of every plant of the palette, as the knowledge base records it: the placement step reads the LAYER of a plant from it
    plantForms: Object.fromEntries(uniq(kept.flatMap((m) => m.members.map((x) => x.plantId))).map((id) => [id, (store.plant(id) || {}).growthForm || null])),
    sources: uniq(kept.flatMap((m) => m.members.flatMap((x) => (x.claimRefs || []).map((id) => (store.claim(id) ? store.claim(id).source.id : null)).filter(Boolean)))).sort(),
    assumptions: { ...ASSUMPTIONS, ...Object.fromEntries(Object.entries(WEIGHT_ASSUMPTIONS).map(([k, text]) => [k, { field: 'proportion', text }])), ...PARAMETER_RULES },
    knowledgeDelta: includeDelta && store.events.length ? { ...store.export(), why: userPlants.length ? `the palette refers to ${userPlants.length} plant(s) the user added; they are in this delta` : 'the user\'s own additions at the time of export' } : null,
    notes: ['weightBasis relative_count: target shares of the number of plants; actual numbers and cover come from placement. member.proportion says whether the designer chose a count share or a ground share; a count derived from a ground share is null until the member has a radius.', 'placementState: concept (something a placement step needs is missing) · provisional (all present, some not confirmed) · validated_input (all present and confirmed). It speaks about parameters only.', 'validation.suitability is a statement, not a rating: known_mismatch · partial_mismatch · provisional_concept · no_known_mismatch. A mix kept at the user\'s request despite a known mismatch is a personal draft.', 'Contract 0.4.0: how a mix is set out (area fill, pattern, row) is chosen where it is placed, in Composition, and recorded on that assignment. placementRules.pattern is optional; where a mix has one it is its older preference, a suggestion only.', 'A row or a point pattern is placed on geometry that Phase 04 holds (placementRules.spatialInput). The area figures of such a mix describe the beds of its scope, not the row.', 'A check that reads "unknown" is unknown. It was not assumed to pass.'],
  };
}
// Structure (schema) + references + meaning. -> { ok, errors: [...], warnings: [...] }; errors make a file unusable, warnings do not.
export function checkPalette(doc, { store = null, out = null } = {}) {
  const errors = checkSchema(PALETTE_SCHEMA, doc).map((e) => `${e.path} ${e.message}`), warnings = [];
  if (errors.length) return { ok: false, errors, warnings, stage: 'schema' };
  const mixIds = new Set(), intentIds = new Set(doc.intents.map((i) => i.id));
  for (const id of doc.palette) if (!doc.mixes.some((m) => m.id === id)) errors.push(`palette names ${id}, which is not among the mixes`);
  for (const mix of doc.mixes) {
    if (mixIds.has(mix.id)) errors.push(`mix id ${mix.id} twice`); mixIds.add(mix.id);
    for (const r of mix.intentRefs) if (!intentIds.has(r)) errors.push(`${mix.id}: intent ${r} is not in the file`);
    const mem = new Set(); let pos = 0;
    for (const m of mix.members) { if (mem.has(m.id)) errors.push(`${mix.id}: member id ${m.id} twice`); mem.add(m.id); if (!isNum(m.weight) && !(m.weight === null && m.proportion && m.proportion.intent === 'cover')) errors.push(`${mix.id}/${m.id}: weight is not a finite number`); if (hasShare(m)) pos++;
      if (store) { if (!store.plant(m.plantId)) errors.push(`${mix.id}/${m.id}: plant ${m.plantId} is not in the knowledge base (is the user's delta missing?)`); for (const c of m.claimRefs) { if (!store.claim(c)) errors.push(`${mix.id}/${m.id}: claim ${c} does not exist`); else if (mix.claimPins && mix.claimPins[c] && store.claimRev(c) !== mix.claimPins[c]) warnings.push(`${mix.id}/${m.id}: claim ${c} changed since it was pinned`); } }
      for (const b of m.parameterBasis) if (b.kind === 'claim_derived' && !b.refs.length) errors.push(`${mix.id}/${m.id}: ${b.field} is claim-derived without a claim`);
      if (m.spacing && m.spacing.kind === 'center_to_center_m' && isNum(m.radiusM) && m.spacing.valueM < 2 * m.radiusM) warnings.push(`${mix.id}/${m.id}: centre spacing below two radii`); }
    if (!pos) errors.push(`${mix.id}: no member has a positive weight`);
    for (const r of [...mix.relationships, ...(mix.proposedRelationships || [])]) for (const x of r.memberRefs) if (!mem.has(x)) errors.push(`${mix.id}: a relationship names member ${x}, which is not in the mix`);
    for (const m of mix.members) if (Array.isArray(mix.roles) && mix.roles.length && m.roleId && !mix.roles.some((r) => r.id === m.roleId) ) warnings.push(`${mix.id}/${m.id}: role ${m.roleId} is not among the roles the mix declares`);
    if (mix.validation.placementState === 'validated_input' && (mix.validation.assumed || []).length) errors.push(`${mix.id}: validated_input with unconfirmed parameters`);
    if ((mix.placementRules.pattern === 'row' || mix.placementRules.pattern === 'points') && !mix.placementRules.geometryRef && mix.validation.readiness === 'parameter_ready') errors.push(`${mix.id}: a ${mix.placementRules.pattern} pattern without geometry cannot be parameter_ready`);
    if (mix.validation.readiness === 'parameter_ready' && mix.validation.blockers.length) errors.push(`${mix.id}: parameter_ready with blockers`);
    if (out) { for (const e of checkScope(mix.scope, out)) warnings.push(`${mix.id}: scope: ${e.message}`); }
  }
  if (store && doc.knowledgeRevision !== store.revision) warnings.push(`made from knowledge ${doc.knowledgeRevision}; the knowledge here is ${store.revision}`);
  if (out) { if (doc.siteRegion.siteId !== out.versions.site.id) errors.push(`the palette is for site ${doc.siteRegion.siteId}, the design is ${out.versions.site.id}`); const ch = changedSince(doc.spatialFingerprint, out); if (ch.length) warnings.push('the spatial design changed since this file was written: ' + ch.join(', ')); }
  return { ok: !errors.length, errors, warnings, stage: errors.length ? 'references' : 'ok' };
}
// What changed in the design, and does it touch THIS scope? -> { stale, reasons, scopeMissing, changed, unaffectedBy }
export function staleness(fingerprint, scope, out) {
  const changed = changedSince(fingerprint, out), reasons = [], ignored = [], missing = checkScope(scope, out);
  const beds = changed.filter((c) => c.startsWith('bed:')).map((c) => c.slice(4)), classScoped = scope.kind === 'zone' || scope.kind === 'classGroup';
  const inScope = (id) => scope.kind === 'allBeds' ? true : scope.kind === 'selectedBeds' ? scope.bedIds.includes(id) : scope.kind === 'bed' ? scope.bedId === id : scope.kind === 'zone' ? scope.zoneId.startsWith(id + '/') : !scope.bedIds || scope.bedIds.includes(id);
  for (const c of changed) {
    if (c === 'siteData') reasons.push('the site data version changed');
    else if (c === 'scenario') reasons.push('condition records or the scenario changed: cell values may differ');
    else if (c === 'fields') reasons.push('a condition field was defined, changed or removed');
    else if (c === 'rule') { if (classScoped) reasons.push('the classification rule changed: the class this scope names has a new identity'); else ignored.push('rule: raw cell values and bed geometry are unchanged; a scope of whole beds does not depend on classes'); }
  }
  for (const c of changed) if (c.startsWith('bedRule:')) { const id = c.slice(8); if (!inScope(id)) ignored.push(`priority of bed ${id}: outside this scope`); else if (classScoped) reasons.push(`the priority of bed ${id} changed: the class this scope names has a new identity`); else ignored.push(`priority of bed ${id}: a scope of whole beds does not depend on classes`); }
  for (const id of beds) { const was = fingerprint.beds[id], now = out.downstream.fingerprint.beds[id]; if (!inScope(id)) { ignored.push(`bed ${id}: outside this scope`); continue; } reasons.push(was === undefined ? `bed ${id} was added: the summary over all beds changed` : now === undefined ? `bed ${id} no longer exists` : `bed ${id} changed (revision ${was} -> ${now})`); }
  return { stale: reasons.length > 0 || missing.length > 0, reasons, scopeMissing: missing.map((e) => e.message), changed, unaffectedBy: ignored };
}
export function readPalette(doc, { store, out = null, applyDelta = true } = {}) {
  if (!doc || doc.schema !== PALETTE_SCHEMA_ID) throw new MixError('BAD_FILE', 'not a mix palette file');
  if (!PALETTE_VERSIONS_READ.includes(doc.schemaVersion)) throw new MixError('BAD_FILE', `mix palette version ${doc.schemaVersion} is not read by this engine (${PALETTE_VERSIONS_READ.join(', ')})`);
  // the knowledge of the file is merged on a scratch copy, the palette is checked against that copy, and only a usable file is
  // taken: a refused file (an ambiguous plant, a reference that does not resolve) leaves the knowledge here exactly as it was
  // a file written before 2026-12-09 may hold composition references as { id, kind }: they are read as their ids, and that is said
  let legacyRefs = 0; doc = { ...doc, mixes: (doc.mixes || []).map((m) => Array.isArray(m.compositionRefs) && m.compositionRefs.some((x) => x && typeof x === 'object') ? (legacyRefs++, { ...m, compositionRefs: m.compositionRefs.map((x) => (x && typeof x === 'object' ? x.id : x)).filter(Boolean) }) : m) };
  let delta = null, K = null;
  if (applyDelta && doc.knowledgeDelta && doc.knowledgeDelta.events && doc.knowledgeDelta.events.length) K = store.previewImport(doc.knowledgeDelta, { mode: 'merge', from: `palette file exported ${doc.exportedAt || '(no date)'} · ${(doc.mixes || []).map((m) => m.name).slice(0, 4).join(', ')}` });
  const chk = checkPalette(doc, { store: K ? K.store : store, out }); if (!chk.ok) throw new MixError('BAD_FILE', 'the palette file cannot be used: ' + chk.errors.slice(0, 4).join('; '), chk);
  if (K) delta = store.adoptImport(K);
  const mixes = doc.mixes.map((m) => { const { provenance, ...rest } = clone(m); return { ...rest, proposal: provenance && provenance.proposal ? { optionalOpen: [], ...provenance.proposal, order: 'not_ranked' } : null, history: (provenance && provenance.history) || [], memberSeq: (provenance && provenance.memberSeq) || undefined }; });
  return { mixes, palette: doc.palette.slice(), intents: clone(doc.intents).map((i) => ({ ...i, status: 'interpreted', open: !i.requests.some((r) => r.kind !== 'open'), unread: [], label: null, contextKey: null })), warnings: [...chk.warnings, ...(legacyRefs ? [`${legacyRefs} mix(es) written with composition references as objects (before 2026-12-09); read as their ids`] : []), ...(doc.schemaVersion !== PALETTE_VERSION ? [`written as mix palette ${doc.schemaVersion}; read as ${PALETTE_VERSION}: re-check the mixes to get placement state and suitability`] : [])], delta, fingerprint: clone(doc.spatialFingerprint), knowledgeRevision: doc.knowledgeRevision, fromVersion: doc.schemaVersion };
}
