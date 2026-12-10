// Phase 03.1 · one working session of "Intention & Mix": the backstage of the interface that Phase 03.2 will draw.
//
// Everything the planned workspace does has its operation here, so that the interface can be built later without inventing
// behaviour: carry the scope over from Spatial Design or switch it; take what the user says; propose mixes; keep, copy, rename
// and drop mixes in "My palette"; open a mix and a member; replace a plant, change a ratio; record an experience; remember a
// preference when asked to; undo and redo; save, export and import; re-check after the spatial design changed; hand a mix to
// the placement reader.
//
//   Spatial Design output (Phase 02) ─▶ scope ─▶ context
//   words ─▶ intent ─▶ retrieval ─▶ proposals ─▶ (keep) ─▶ palette ─▶ contract ─▶ placement input
//                                        ▲ edit · knowledge patch · undo/redo
//
// R1 · THE DESIGN PATH is: what the user said + the scope + the knowledge -> a complete Mix Proposal (submitProposals) ->
// validation -> editable mixes. `propose()` runs the offline prototype composer instead: a test tool that stands in for the
// proposer when there is no model, labelled as such on every mix it makes. The knowledge loop is: a new plant ->
// knowledgeNeeds -> planEnrichment -> planRefresh -> the mix is validated again.
//
// NOTHING HERE CONTACTS A MODEL. `adapter` is the seam where an interpretation arrives; offline it is a labelled fixture or a
// structure a person authored. Clicking, opening and switching never start a request of any kind.
// One "turn" may carry an edit of a mix, additions to the knowledge, or both. It is previewed first, applied whole or not at
// all, and undone as one step. A mix edit never writes knowledge by itself, and nothing is remembered as a preference unless
// the turn says so explicitly.
import { buildContext, summaryForModel, scopeLabel, checkScope } from './context.js';
import { interpret } from './intent.js';
import { retrieve } from './retrieve.js';
import { proposeMixes, PROTOTYPE_LABEL } from './compose.js';
import { checkMixProposals, buildProposedMix, PROPOSAL_METHODS } from './proposal.js';
import { knowledgeNeeds, enrichmentEvents } from './enrich.js';
import { KnowledgeStore } from './store.js';
import { PLACEMENT_STATE_LABEL } from './validate.js';
import { validateMix, pinClaims } from './validate.js';
import { deriveViews, deriveRelationships, relationshipsForContract } from './views.js';
import { applyEdit } from './edit.js';
import { exportPalette, readPalette, staleness, checkPalette } from './palette.js';
import { readPlacementInput, canPlaceAs } from './placement.js';
import { describeEvent } from './store.js';
import { MixError, clone, slug, mark } from './util.js';
import { plantChoicesForModel } from './prefs.js';
import { memberOrderOf } from './shape.js';

export const CONVO_KEPT = 60;   // entries of the conversation kept with the project (2026-12-09: 16 -> 60, so earlier design tasks stay traceable)
export const CONVO_SENT = 10;   // entries of the CURRENT design intention that travel with a request

export const SESSION_FORMAT = 'planting-intelligence/mix-session';
export const QUESTIONS = {
  empty: { question: 'Draw a planting bed first.', placeholder: 'A mix needs a bed to refer to. Go back to Spatial Planning › Beds.' },
  site: { question: 'What kind of planting would you like?', placeholder: 'Describe a style, plants you like, or your experience…' },
  proposals: { question: 'Explore, select or refine a mix.', placeholder: 'Add to my palette or describe a change…' },
  mix: { question: 'Replace a plant, change a ratio, add experience.', placeholder: 'Describe a change to this mix…' },
  member: { question: 'Replace a plant, change a ratio, add experience.', placeholder: 'Replace this plant with one I usually use…' },
};

export class MixSession {
  // spatial: () => the current Spatial Design output of Phase 02 (src/design/contract.js). provider: optional ClaudeProvider (read for its state only).
  constructor({ store, region, spatial, storage = null, storageKey = null, clock = null, adapter = null, provider = null }) {
    this.store = store; this.region = region; this.spatial = spatial; this.storage = storage; this._clock = clock; this.adapter = adapter; this.provider = provider;
    this.storageKey = storageKey || `planting-intelligence.mix.${region.siteId}`;
    this.scope = { kind: 'allBeds' }; this.intents = []; this.intent = null; this.retrieval = null; this.proposals = []; this.proposalInfo = null;
    this.mixes = []; this.palette = []; this.openMixId = null; this.memberId = null; this.mixSeq = 0;
    this.undoStack = []; this.redoStack = []; this.draft = null; this.cache = new Map(); this._ctx = new Map(); this._out = null; this.log = []; this.listeners = new Set();
    this.requests = { model: 0, network: 0 };       // turns this page sent to a connected model
    // Final AI Integration: a submission waiting for the designer (it names plants the base does not hold), what was said in
    // this stage (for the context of the next turn), and the note of a draft that was put back after a reload
    this.held = null; this.heldSeq = 0; this.convo = []; this.restored = null;
    // 2026-12-09 · the current DESIGN INTENTION (one design task: Plants, Methods or Open exploration, started on the landing of
    // stage 03). Its conversation is what travels with a request; the conversation of earlier tasks stays with the project and is
    // not sent. Shared knowledge (the knowledge base, the designer's notes, plant choices) and the saved palette are not part of it
    // and stay available to every task.
    this.thread = null;
  }
  now() { return this._clock ? this._clock() : new Date().toISOString(); }
  // the next id for a NEW mix of the palette (2026-12-09): never one a draft proposal on the board holds. A board proposal's id is the
  // id it keeps when it is kept, so a palette mix under the same id would make the draft look kept, and the detail view and Keep
  // would open the other mix.
  _nextMixId() { const used = new Set([...this.mixes.map((m) => m.id), ...this.proposals.map((m) => m.id)]); let id; do { id = 'mix.' + String(++this.mixSeq).padStart(3, '0'); } while (used.has(id)); return id; }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(type, detail = {}) { for (const fn of this.listeners) fn({ type, ...detail }); }
  note(kind, text, meta = {}) { this.log.push({ at: this.now(), kind, text, ...meta }); if (this.log.length > 200) this.log.shift(); }

  // ---- space ---------------------------------------------------------------------------------------------------------------
  get out() { if (!this._out) this._out = this.spatial(); return this._out; }
  // read the spatial design again (after the user went back to Spatial Design and changed something)
  refresh() { this._out = this.spatial(); this._ctx.clear(); this.cache.clear(); return this.recheck(); }
  context(scope = this.scope) { const k = JSON.stringify(scope); let c = this._ctx.get(k); if (!c) { c = buildContext(this.out, scope, this.region); this._ctx.set(k, c); } return c; }
  setScope(scope) { const errs = this.out.beds.length ? checkScope(scope, this.out) : []; if (errs.length) throw new MixError(errs[0].code, errs[0].message); this.scope = clone(scope); this._emit('scope'); return this.context(); }
  // what the scope chip can be switched to, from the real design: every bed, every zone, every class present in a bed
  scopeOptions() {
    const o = this.out; if (!o.beds.length) return [];
    const groups = new Map(); for (const z of o.zones) (groups.get(z.classKey) || groups.set(z.classKey, []).get(z.classKey)).push(z);
    return [{ scope: { kind: 'allBeds' }, label: 'All planting beds', areaM2: o.beds.reduce((a, b) => a + b.areaM2, 0) },
      ...o.beds.map((b) => ({ scope: { kind: 'bed', bedId: b.bedId }, label: b.name || b.bedId, areaM2: b.areaM2 })),
      ...o.zones.map((z) => ({ scope: { kind: 'zone', zoneId: z.zoneId }, label: scopeLabel({ kind: 'zone', zoneId: z.zoneId }, o), areaM2: z.areaM2 })),
      ...[...groups].map(([classKey, zs]) => ({ scope: { kind: 'classGroup', classKey }, label: `Class ${zs[0].classId} in ${zs.length} bed(s)`, areaM2: zs.reduce((a, z) => a + z.areaM2, 0) }))];
  }
  // carry over what was selected in Spatial Design (a contract target). A lawn is not a bed: it carries nothing over.
  scopeFromSelection(sel) {
    if (!sel) return this.setScope({ kind: 'allBeds' });
    if (sel.kind === 'bed') return this.setScope({ kind: 'bed', bedId: sel.bedId });
    if (sel.kind === 'beds') return this.setScope(sel.bedIds.length === 1 ? { kind: 'bed', bedId: sel.bedIds[0] } : { kind: 'selectedBeds', bedIds: sel.bedIds });
    if (sel.kind === 'zone') return this.setScope({ kind: 'zone', zoneId: sel.zoneId });
    if (sel.kind === 'classGroup') return this.setScope({ kind: 'classGroup', classKey: sel.classKey, ...(sel.bedIds ? { bedIds: sel.bedIds } : {}) });
    this.note('scope', `a selected ${sel.kind} is not a planting bed; the scope stays "${this.context().label || 'all beds'}"`); return this.context();
  }

  // ---- intent, retrieval, proposals ----------------------------------------------------------------------------------------
  personal() { return this.store.preferences({ scope: 'personal' }).concat(this.store.preferences({ scope: 'project', projectId: this.region.siteId })); }
  async ask(input, { adapter = this.adapter } = {}) {
    const ctx = this.context(); if (!ctx.ok && ctx.empty) throw new MixError('NO_BEDS', ctx.message);
    const it = await interpret(input, ctx, this.personal(), { adapter, contextSummary: ctx.ok ? summaryForModel(ctx) : null }); if (this.thread) it.threadId = this.thread.id;
    this.intents = this.intents.filter((x) => x.id !== it.id).concat(it); this.intent = it; this.retrieval = null; this.proposals = []; this.proposalInfo = null; this._emit('intent'); return it;
  }
  retrieveNow(opts = {}) { if (!this.intent) throw new MixError('NO_INTENT', 'nothing has been asked yet'); this.retrieval = retrieve(this.intent, this.context(), this.store, opts); return this.retrieval; }
  propose(opts = {}) {
    const ctx = this.context(); if (!ctx.ok) return { blocked: { reason: ctx.reason, message: ctx.message }, proposals: [], notProposed: [], leftOut: [] };
    if (!this.intent) throw new MixError('NO_INTENT', 'nothing has been asked yet');
    const R = this.retrieveNow(opts.retrieval), P = proposeMixes(this.intent, R, ctx, this.store, { ...opts, idStart: this.mixSeq + 1 });
    this.proposals = P.proposals.map((m) => this._derive(m)); this.proposalInfo = { notProposed: P.notProposed, leftOut: P.leftOut, method: P.method, label: P.label, role: P.role, order: P.order, note: P.note, structuresTried: P.structuresTried, assumptions: P.assumptions, intentId: this.intent.id, contextKey: ctx.key };
    this._emit('proposals'); return { ...this.proposalInfo, proposals: this.proposals, retrieval: R };
  }
  // ---- the design path: complete mix proposals ------------------------------------------------------------------------
  // Check a submission without taking it: every error and warning, and (when nothing has to be added to the knowledge first)
  // what each mix would be after validation. Nothing in the session changes.
  previewProposals(doc, { method = 'test_fixture' } = {}) {
    const ctx = this.context(); if (!ctx.ok) return { ok: false, blocked: { reason: ctx.reason, message: ctx.message }, errors: [], warnings: [], cards: [] };
    const chk = checkMixProposals(doc, { store: this.store, out: this.out, scope: this.scope, intent: this.intent }), needs = chk.newPlants.map((name) => ({ type: 'add_plant', plant: { name } }));
    if (!chk.ok || needs.length) return { ok: chk.ok, stage: chk.stage, errors: chk.errors, warnings: chk.warnings, newPlants: chk.newPlants, needsKnowledge: needs, cards: [], note: chk.ok ? 'the submission names plants the knowledge base does not hold; they must be added (as provisional names, on the user\'s confirmation) before the mixes can be built' : 'refused whole: correct the errors and submit again' };
    const mixes = this._buildProposals(chk, method, null, null, this.mixSeq + 1);
    return { ok: true, stage: 'ok', errors: [], warnings: chk.warnings, newPlants: [], needsKnowledge: [], cards: mixes.map((m) => this._card(m)), mixes };
  }
  _buildProposals(chk, method, label, source, idStart, scope = this.scope) { const by = method === 'manual' ? 'user' : method === 'knowledge_candidate' ? 'rule' : 'model';
    return chk.proposals.map((R, i) => this._derive(buildProposedMix(R, { store: this.store, region: this.region, id: 'mix.' + String(idStart + i).padStart(3, '0'), method, intentId: this.intent ? this.intent.id : null, scope, by, label, source, warnings: chk.warnings.filter((w) => w.proposal === i) }))); }
  // Take a submission: one or several independent mixes, all or none. `addPlants: true` is the user's confirmation that names
  // the base does not hold may be added as provisional plants (a knowledge change, recorded and undone on its own).
  submitProposals(doc, { method = 'test_fixture', label = null, source = null, addPlants = false } = {}) {
    if (!PROPOSAL_METHODS[method]) throw new MixError('BAD_PROPOSAL', `a proposal is one of: ${Object.keys(PROPOSAL_METHODS).join(', ')}`);
    if (method === 'live_model' && !(this.provider && this.provider.describe().live)) throw new MixError('NOT_LIVE', 'no model is connected: a submission cannot be labelled as coming from a live model. Offline it is a test fixture or a proposal typed by a person.');
    const ctx = this.context(); if (!ctx.ok) throw new MixError(ctx.reason, ctx.message);
    const chk = checkMixProposals(doc, { store: this.store, out: this.out, scope: this.scope, intent: this.intent });
    if (!chk.ok) { const e = new MixError('BAD_PROPOSAL', `the submission was refused whole (${chk.errors.length} error(s)): ${chk.errors.slice(0, 3).map((x) => `${x.path} ${x.message}`).join(' · ')}`, { errors: chk.errors, warnings: chk.warnings }); throw e; }
    let knowledge = null;
    if (chk.newPlants.length) { if (!addPlants) throw new MixError('NEEDS_KNOWLEDGE', `the submission names ${chk.newPlants.length} plant(s) the knowledge base does not hold: ${chk.newPlants.join(', ')}. Adding them is a knowledge change the user confirms (addPlants: true).`, { newPlants: chk.newPlants });
      const ev = chk.newPlants.map((name) => ({ type: 'add_plant', plant: { name } })); this._checkpoint('add ' + chk.newPlants.join(', '), 1); this.store.apply(ev.length === 1 ? ev[0] : { type: 'batch', events: ev }); knowledge = chk.newPlants.slice(); }
    const idStart = this.mixSeq + 1, mixes = this._buildProposals(chk, method, label, source, idStart);
    this.proposals = mixes; this.proposalInfo = { notProposed: [], leftOut: [], method, label: label || PROPOSAL_METHODS[method], role: 'the design path: a complete mix proposal, validated by the engine', order: 'not_ranked', note: 'Independent mixes side by side. Not ranked, not scored.', submission: { note: doc.note || null, warnings: chk.warnings, source }, intentId: this.intent ? this.intent.id : null, contextKey: ctx.key, knowledgeAdded: knowledge,
      draft: { doc: clone(doc), labelArg: label, idStart, scope: clone(this.scope), at: this.now() } };
    this.held = null; this.restored = null;   // a new submission replaces the draft, also one that was waiting
    this._emit('proposals'); const { draft, ...info } = this.proposalInfo; void draft; return { ...info, proposals: mixes, warnings: chk.warnings };
  }
  _derive(mix) { const ctx = this.context(mix.scope); mix.validation = validateMix(mix, ctx, this.store, { cache: this.cache }); mix.relationships = ctx.ok ? relationshipsForContract(deriveRelationships(mix, ctx, this.store)) : []; if (!mix.claimPins) mix.claimPins = pinClaims(mix, this.store); return mix; }
  mix(id) { return this.mixes.find((m) => m.id === id) || this.proposals.find((m) => m.id === id) || null; }
  _need(id) { const m = this.mix(id); if (!m) throw new MixError('NO_MIX', `no mix ${id}`); return m; }
  views(id) { const m = this._need(id); return deriveViews(m, this.context(m.scope), this.store, { cache: this.cache }); }
  // what a proposal card shows before any detail is opened: members by role, and four short readings
  card(id) { return this._card(this._need(id)); }
  _card(m) { const v = m.validation, f = v.fit;
    return { id: m.id, name: m.name, method: m.method, label: m.method === 'deterministic_prototype' ? PROTOTYPE_LABEL : (m.proposal && m.proposal.label) || PROPOSAL_METHODS[m.method] || m.method, status: m.proposal ? m.proposal.status : v.completeness.status, inPalette: this.palette.includes(m.id), readiness: v.readiness, placementState: v.placementState, placementStateLabel: PLACEMENT_STATE_LABEL[v.placementState],
      suitability: { state: v.suitability.state, label: v.suitability.label, personalDraft: v.suitability.personalDraft, maySayFits: v.suitability.maySayFits }, rationale: m.rationale ? m.rationale.text : null,
      members: m.members.map((x) => ({ id: x.id, name: x.plantName, role: x.role, weight: x.weight, proportion: x.proportion ? { of: x.proportion.intent, share: x.proportion.value, basis: x.proportion.basis } : null, requested: !!x.requested })), roles: v.completeness.required, openRoles: v.completeness.requiredOpen.map((r) => r.name), optionalOpen: v.completeness.optionalOpen.map((r) => r.name),
      coverage: f ? { areaM2: f.areaM2, everyMember: f.allMembers, anyMember: f.anyMember, kind: f.kind } : null, regionEvidence: v.checks.filter((c) => c.kind === 'region_evidence').map((c) => ({ memberId: c.memberId, state: c.state })),
      light: v.checks.filter((c) => c.kind === 'site_light').map((c) => ({ memberId: c.memberId, state: c.state, areaM2: c.areaM2 })), unknownSoil: v.checks.filter((c) => c.kind === 'site_moisture').map((c) => ({ memberId: c.memberId, state: c.state, unknownM2: c.areaM2 ? c.areaM2.unknown : null })), rank: null }; }

  // ---- my palette ----------------------------------------------------------------------------------------------------------
  _snap() { return JSON.stringify({ mixes: this.mixes, palette: this.palette, openMixId: this.openMixId, memberId: this.memberId, mixSeq: this.mixSeq }); }
  _restore(j) { const s = JSON.parse(j); this.mixes = s.mixes; this.palette = s.palette; this.openMixId = s.openMixId; this.memberId = s.memberId; this.mixSeq = Math.max(this.mixSeq, s.mixSeq); }
  _checkpoint(label, knowledge = 0) { this.undoStack.push({ label, state: this._snap(), knowledge }); if (this.undoStack.length > 60) this.undoStack.shift(); this.redoStack.length = 0; return this.undoStack[this.undoStack.length - 1]; }
  keep(proposalId) {
    const p = this.proposals.find((m) => m.id === proposalId); if (!p) throw new MixError('NO_MIX', `no proposal ${proposalId}`); if (this.palette.includes(p.id)) return this.mix(p.id);
    this._checkpoint('keep ' + p.name); const m = clone(p); m.claimPins = pinClaims(m, this.store); m.keptAt = this.now(); this.mixes.push(m); this.palette.push(m.id); this.mixSeq = Math.max(this.mixSeq, Number(m.id.split('.')[1]) || 0); this._emit('palette'); return m;
  }
  // a mix made by hand, without a proposal: the manual route, available with no model and no proposal at all
  // R3.1: `pattern` is optional. A mix made by hand names no arrangement unless one is given: its kind is chosen in Composition.
  create({ name, members, pattern = null, scope = this.scope }) {
    if (pattern !== null && pattern !== undefined && !['area_fill', 'points', 'row', 'custom', 'unknown'].includes(pattern)) throw new MixError('BAD_VALUE', 'pattern is area_fill, points, row, custom, unknown, or left out');
    if (!Array.isArray(members) || !members.length) throw new MixError('BAD_EDIT', 'a mix needs at least one member');
    const id = this._nextMixId(); let mix = { id, revision: 1, name: String(name || 'New mix').slice(0, 80), method: 'manual', intentRefs: [], scope: clone(scope), weightBasis: 'relative_count', members: [], recipeRefs: [], relationships: [], placementRules: { ...(pattern ? { pattern, spatialInput: pattern === 'row' ? 'line' : pattern === 'points' ? 'points' : pattern === 'area_fill' ? 'area' : 'unknown' } : { pattern: null }), packingRatio: null, seed: null, bufferM: null, layerSequence: [], geometryRef: null }, validation: null, structureRef: null, proposal: null, history: [] };
    const first = members[0], shell = { ...mix, members: [{ id: 'm0', plantId: '-', role: '-', weight: 1, parameterBasis: [], claimRefs: [] }] };
    let r = applyEdit(shell, { type: 'batch', ops: members.map((x) => ({ type: 'add_member', plant: x.plant, role: x.role, ...(x.coverShare !== undefined ? { coverShare: x.coverShare } : { weight: x.weight ?? 1 }) })) }, { store: this.store, region: this.region, at: this.now() }); void first;
    mix = r.mix; mix.members = mix.members.filter((x) => x.id !== 'm0'); mix.revision = 1; mix.history = [];
    this._checkpoint('create ' + mix.name); this._derive(mix); mix.claimPins = pinClaims(mix, this.store); this.mixes.push(mix); this.palette.push(mix.id); this._emit('palette'); return mix;
  }
  duplicate(mixId, name = null) { const src = this._need(mixId); this._checkpoint('copy ' + src.name); const m = clone(src); m.id = this._nextMixId(); m.revision = 1; m.name = name || src.name + ' (copy)'; m.copiedFrom = { mixId: src.id, revision: src.revision }; m.history = []; this.mixes.push(m); this.palette.push(m.id); this._emit('palette'); return m; }
  remove(mixId) { const m = this.mixes.find((x) => x.id === mixId); if (!m) throw new MixError('NO_MIX', `no mix ${mixId} in the palette`); this._checkpoint('remove ' + m.name); this.mixes = this.mixes.filter((x) => x.id !== mixId); this.palette = this.palette.filter((id) => id !== mixId); if (this.openMixId === mixId) { this.openMixId = null; this.memberId = null; } this._emit('palette'); }
  // keep a saved mix as a personal recipe in the knowledge base: explicit, and still not a claim that it performs
  promote(mixId) { const m = this._need(mixId); return this.apply({ label: 'keep as personal recipe', knowledge: { type: 'add_recipe', recipe: { name: m.name, fromMix: { mixId: m.id, revision: m.revision }, place: 'place:ubc_vancouver', members: m.members.map((x) => ({ plantId: x.plantId, role: x.role, weight: x.weight })) } } }); }

  // ---- what is open, and what the bar says ---------------------------------------------------------------------------------
  open(mixId) { this._need(mixId); this.openMixId = mixId; this.memberId = null; this._emit('open'); return this.views(mixId); }
  select(memberId) { const m = this._need(this.openMixId); if (memberId !== null && !m.members.some((x) => x.id === memberId)) throw new MixError('NO_MEMBER', `no member ${memberId} in ${m.id}`); this.memberId = memberId; this._emit('select'); return this.target(); }
  back() { if (this.memberId) this.memberId = null; else this.openMixId = null; this._emit('open'); return this.target(); }   // back to the mix, then back to the site: scope, proposals and palette stay
  target() { const ctx = this.context(), m = this.openMixId ? this.mix(this.openMixId) : null;
    return { level: !ctx.ok && ctx.empty ? 'empty' : m ? (this.memberId ? 'member' : 'mix') : this.proposals.length ? 'proposals' : 'site', scope: clone(this.scope), scopeLabel: ctx.ok ? ctx.label : null, mixId: m ? m.id : null, mixRevision: m ? m.revision : null, memberId: m ? this.memberId : null }; }
  bar() {
    const t = this.target(), q = QUESTIONS[t.level], ctx = this.context(), m = t.mixId ? this.mix(t.mixId) : null, mem = m && t.memberId ? m.members.find((x) => x.id === t.memberId) : null, chips = [];
    if (t.level === 'empty') chips.push({ kind: 'state', label: 'No beds yet' });
    else if (!m) { chips.push({ kind: 'scope', label: ctx.label, areaM2: ctx.areaM2, switchable: true }); if (t.level === 'proposals') chips.push({ kind: 'state', label: `Mix proposals · ${this.proposals.length}` }); }
    else { chips.push({ kind: 'mix', label: m.name, mixId: m.id }); if (mem) chips.push({ kind: 'member', label: `${mem.role} · ${mem.plantName}`, memberId: mem.id }); }
    const d = this.provider ? this.provider.describe() : { state: 'offline', live: false, label: 'AI not enabled', detail: 'No model is connected in this phase. Nothing is sent anywhere and nothing is generated.' };
    return { level: t.level, question: q.question, placeholder: mem ? `Replace ${mem.plantName.split(' ')[0]} with a plant I usually use…` : q.placeholder, chips, target: t, ai: { state: d.state, live: !!d.live, label: d.label, detail: d.detail },
      canSend: !!d.live, sendsOnClick: false, back: t.level === 'empty' ? { stage: '02 Spatial Design', mode: 'beds' } : null, firstTime: !this.personal().length, preferenceNote: this.personal().length ? `${this.personal().length} remembered preference(s) join every request` : 'No preference yet',
      palette: this.palette.length ? `${this.palette.length} mix(es)` : 'My mixes · empty', draft: this.draftState() };
  }
  // a typed draft belongs to the thing it was typed about; opening something else does not move it there
  setDraft(text) { this.draft = text ? { text: String(text), target: this.target() } : null; return this.draftState(); }
  draftState() { if (!this.draft) return null; const now = this.target(), same = mark([now.level === 'proposals' ? 'site' : now.level, now.mixId, now.memberId, now.scope]) === mark([this.draft.target.level === 'proposals' ? 'site' : this.draft.target.level, this.draft.target.mixId, this.draft.target.memberId, this.draft.target.scope]); return { text: this.draft.text, target: this.draft.target, onCurrentTarget: same, note: same ? null : 'this draft was written about something else; re-aim it explicitly to use it here' }; }
  retargetDraft() { if (this.draft) this.draft.target = this.target(); return this.draftState(); }

  // ---- turns: mix edit and / or knowledge additions, previewed, applied whole, undone as one --------------------------------
  // turn = { label?, mixId?, edit?, expectRevision?, knowledge?: event | [events] }
  _events(turn) { const k = turn.knowledge; return !k ? [] : Array.isArray(k) ? k : [k]; }
  preview(turn) {
    const events = this._events(turn), out = { ok: true, errors: [], knowledge: null, mix: null, label: turn.label || null };
    // knowledge first, on a scratch copy of the delta: the edit may need a plant the same turn adds
    const before = this.store.events.length, redo0 = this.store.redoStack.slice(), seq0 = this.store.seq;
    try {
      if (events.length) { const ev = events.length === 1 ? events[0] : { type: 'batch', events }; const p = this.store.preview(ev); if (!p.ok) { out.ok = false; out.errors.push(...p.errors.map((e) => ({ ...e, part: 'knowledge' }))); return out; } out.knowledge = { effect: p.effect, events: p.event.type === 'batch' ? p.event.events.map(describeEvent) : [describeEvent(p.event)], seedChanged: false }; this.store.apply(ev); }
      if (turn.edit) {
        const m = this._need(turn.mixId), r = applyEdit(m, turn.edit, { store: this.store, region: this.region, expectRevision: turn.expectRevision ?? null, at: this.now() }), next = r.mix, ctx = this.context(next.scope);
        next.validation = validateMix(next, ctx, this.store, { cache: this.cache });
        out.mix = { mixId: m.id, fromRevision: m.revision, toRevision: next.revision, changed: r.changed, preserved: r.preserved, unknown: r.unknown, untouchedMembers: r.untouchedMembers, readiness: { from: m.validation ? m.validation.readiness : null, to: next.validation.readiness }, blockers: next.validation.blockers, fit: { from: m.validation && m.validation.fit ? m.validation.fit.allMembers : null, to: next.validation.fit ? next.validation.fit.allMembers : null }, after: next };
      }
    } catch (e) { if (!(e instanceof MixError)) throw e; out.ok = false; out.errors.push({ code: e.code, message: e.message, detail: e.detail || null, part: 'mix' }); }
    finally { while (this.store.events.length > before) this.store.undo(); this.store.redoStack.length = 0; this.store.redoStack.push(...redo0); this.store.seq = seq0; }
    return out;
  }
  apply(turn) {
    const events = this._events(turn), pre = this.preview(turn); if (!pre.ok) { const e = new MixError(pre.errors[0].code, pre.errors[0].message, pre.errors[0].detail); e.preview = pre; throw e; }
    const cp = this._checkpoint(turn.label || (turn.edit ? turn.edit.type : 'knowledge'), events.length ? 1 : 0), h0 = this.cache.hits || 0, m0 = this.cache.misses || 0;
    try {
      if (events.length) this.store.apply(events.length === 1 ? events[0] : { type: 'batch', events });
      let mix = null;
      if (turn.edit) { const cur = this._need(turn.mixId), isSaved = this.mixes.includes(cur), r = applyEdit(cur, turn.edit, { store: this.store, region: this.region, expectRevision: turn.expectRevision ?? null, at: this.now() }); mix = r.mix; this._derive(mix); mix.claimPins = pinClaims(mix, this.store);
        if (isSaved) this.mixes[this.mixes.indexOf(cur)] = mix; else this.proposals[this.proposals.indexOf(cur)] = mix;
        if (this.memberId && !mix.members.some((x) => x.id === this.memberId)) this.memberId = null; }
      else if (events.length) for (const m of this.mixes) this._flagKnowledge(m);
      if (events.length && turn.rebuildDrafts && this.proposalInfo && this.proposalInfo.draft) { cp.rebuild = true; this.rebuildProposals(); }
      // which members the new knowledge is about: the ones to refresh (planRefresh). Nothing is refreshed by itself.
      const touched = events.length ? KnowledgeStore.plantsTouched(this.store.events[this.store.events.length - 1]) : [];
      const affects = touched.length ? [...this.mixes, ...this.proposals].map((m) => ({ mixId: m.id, memberIds: m.members.filter((x) => touched.includes(x.plantId)).map((x) => x.id) })).filter((a) => a.memberIds.length) : [];
      this._emit('apply'); this.note('apply', turn.label || (turn.edit ? turn.edit.type : 'knowledge'));
      return { applied: true, mix, knowledge: pre.knowledge, affects, refreshHint: affects.length && !turn.edit ? 'knowledge about member plants changed; the mixes were not rewritten. Use planRefresh(mixId, memberId) to read these members again.' : null, changed: pre.mix ? pre.mix.changed : [], recomputed: { coverageComputed: (this.cache.misses || 0) - m0, coverageReused: (this.cache.hits || 0) - h0 }, knowledgeRevision: this.store.revision, undo: cp.label };
    } catch (e) { this._restore(cp.state); this.undoStack.pop(); if (cp.knowledge && this.store.events.length) { /* the knowledge event was taken before the edit failed: take it back */ this.store.undo(); this.store.redoStack.length = 0; } throw e; }
  }
  // knowledge moved on under a saved mix: say so, change nothing in the mix (a knowledge-only edit never rewrites a mix)
  _flagKnowledge(m) { const moved = Object.entries(m.claimPins || {}).filter(([id, rev]) => this.store.claimRev(id) !== rev).map(([id]) => id); m.knowledgeNote = { revisionNow: this.store.revision, madeWith: m.validation ? m.validation.knowledgeRevision : null, pinnedClaimsChanged: moved, note: moved.length ? 'claims this mix leans on have changed; re-check it' : 'the knowledge has grown since this mix was validated; none of its pinned claims changed' }; }
  _draftState() { return { held: this.held, proposals: this.proposals, proposalInfo: this.proposalInfo }; }
  _swapDraft(u) { if (!u.extra) return null; const now = this._draftState(); this.held = u.extra.held; this.proposals = u.extra.proposals; this.proposalInfo = u.extra.proposalInfo; return now; }
  undo() { const u = this.undoStack.pop(); if (!u) return null; const back = { label: u.label, state: this._snap(), knowledge: u.knowledge, rebuild: u.rebuild }; this._restore(u.state); if (u.knowledge) this.store.undo(); const x = this._swapDraft(u); if (x) back.extra = x; else if (u.rebuild) this.rebuildProposals(); this.redoStack.push(back); this._emit('undo'); return { undone: u.label, knowledgeRevision: this.store.revision }; }
  redo() { const u = this.redoStack.pop(); if (!u) return null; const back = { label: u.label, state: this._snap(), knowledge: u.knowledge, rebuild: u.rebuild }; this._restore(u.state); if (u.knowledge) this.store.redo(); const x = this._swapDraft(u); if (x) back.extra = x; else if (u.rebuild) this.rebuildProposals(); this.undoStack.push(back); this._emit('redo'); return { redone: u.label, knowledgeRevision: this.store.revision }; }

  // turns for the things the diagrams show; each returns a turn to preview / apply, and applies nothing by itself
  // "Replace B with <name>": resolve the name; an unknown plant becomes a provisional entity in the same turn. No preference is recorded.
  planReplace(mixId, memberId, name) {
    const m = this._need(mixId), r = this.store.resolve(name), turn = { label: `replace ${memberId} with ${name}`, mixId, expectRevision: m.revision, resolution: { status: r.status, note: r.note || null, matches: r.matches, related: r.related || [] } };
    if (r.status === 'ambiguous') throw new MixError('AMBIGUOUS_PLANT', `"${name}": ${r.note} (${r.matches.join(', ')})`, { choices: r.matches, reason: r.reason, canAdd: !!r.canAdd });
    if (r.status === 'unknown') { turn.knowledge = [{ type: 'add_plant', plant: { name } }]; turn.edit = { type: 'replace_member', memberId, plant: { id: 'my:' + slug(name) } }; turn.needs = ['spread (for the operational radius)', 'light exposure and soil moisture tolerance (for the site comparison)', 'a regional record (regional applicability is unknown until then)']; turn.next = 'after applying: knowledgeNeeds(mixId, memberId) lists exactly what this mix lacks; planEnrichment adds it; planRefresh reads the member again'; turn.resolution.note = 'not in the knowledge base: it will be added as a provisional name with nothing known about it; the claims a placement needs are listed in `needs`'; }
    else turn.edit = { type: 'replace_member', memberId, plant: { id: r.matches[0] } };
    return turn;
  }
  // "I use this grass a lot; it flops after heavy rain in my projects": an observation of the user, tied to the plant, not a fact about the species
  planObservation(text, { plantId, newPlantName = null, mixId = null, scope = 'personal', place = null, conditions = [], time = [], by = null } = {}) { return { label: 'record an observation', knowledge: [...(newPlantName ? [{ type: 'add_plant', plant: { name: newPlantName, ...(String(newPlantName).trim().split(/\s+/).length === 1 ? { taxonRank: 'genus_or_unresolved' } : {}) } }] : []), { type: 'add_observation', claim: { subjects: [plantId], statement: text, original: text, place, context: { scope, conditions, time }, mixRef: mixId, extraction: by === 'model' ? { method: 'model_relayed', note: 'the designer\'s words, handed in by the model; shown to the designer before it was kept' } : { method: 'not_run', note: 'kept as written; no model structured it' } } }] }; }
  // only on an explicit "remember this"
  planRemember(text, { kind = 'prefer', scope = 'personal', query = null, plantIds = [], mixId = null } = {}) { return { label: 'remember a preference', knowledge: [{ type: 'add_preference', preference: { text, kind, scope, query, plantIds, mixId, projectId: scope === 'project' ? this.region.siteId : null, consent: true } }] }; }

  // ---- the knowledge loop (R1): needs -> enrichment -> refresh -> the mix is validated again ------------------------------------
  // what THIS mix would need to know about its members; nothing a mix does not use is asked for
  knowledgeNeeds(mixId, memberId = null) { return knowledgeNeeds(this._need(mixId), this.store, this.region, { memberId }); }
  // claims on one plant, from the user (used at once, shown as theirs) or from a model (pending until the user accepts them)
  planEnrichment(plantId, items, { by = 'user', mixId = null, label = null } = {}) { const id = this.store.plantId(plantId); if (!id) throw new MixError('UNKNOWN_PLANT', `no plant ${plantId} in the knowledge base`); return { label: label || `add knowledge on ${this.store.plant(id).name} (${by === 'model' ? 'model statements: pending until accepted' : 'from the user'})`, knowledge: enrichmentEvents(this.store, id, items, { by, mixRef: mixId }) }; }
  // the user decides to work with model statements. Accepting is not verifying: the claims stay marked as unverified
  planAccept(claimIds) { const ids = [].concat(claimIds); return { label: `accept ${ids.length} model statement(s) to work with`, knowledge: ids.map((target) => ({ type: 'accept_claim', target })) }; }
  // read one member (or every member the knowledge now says more about) again from the knowledge; role, proportion and the user's choices stay
  planRefresh(mixId, memberId = null) { const m = this._need(mixId); return { label: memberId ? `refresh ${memberId} from the knowledge` : 'refresh the members from the knowledge', mixId, expectRevision: m.revision, edit: { type: 'refresh_member', ...(memberId ? { memberId } : {}) } }; }
  // ---- placement parameters (R1): provisional values where there is a basis, confirmed in one step ---------------------------
  // Rule P-S1: where a member has an operational radius, a spacing of "edge gap 0" (plants of the member touch at that radius;
  // centre distance 2 r) is proposed as PROVISIONAL. A design parameter with a stated rule, not a plant fact. A member without
  // a radius gets nothing: its parameter stays empty and the mix stays a concept. No cluster radius is proposed: nothing
  // recorded gives a basis for one.
  planProvisionalParameters(mixId) { const m = this._need(mixId), ops = [], skipped = [];
    for (const x of m.members) { if (x.spacing) continue; if (typeof x.radiusM === 'number' && x.radiusM > 0) ops.push({ type: 'set_parameter', memberId: x.id, field: 'spacing', value: { kind: 'edge_gap_m', valueM: 0 }, basis: 'provisional', note: `P-S1: plants of this member touch at the operational radius (centre distance ${Math.round(2 * x.radiusM * 1000) / 1000} m); provisional, proposed by the engine from the radius; not a plant fact` }); else skipped.push({ memberId: x.id, name: x.plantName, why: x.sizeOptions && x.sizeOptions.radiusM ? 'no agreed radius: the sources are apart; choose one of the recorded values first' : 'no radius: no spread is recorded' }); }
    // R2 · the rules an arrangement needs beyond single plants, proposed as PROVISIONAL and recorded as such (never silently final):
    //   P-O1  several plants on a line or a point pattern, no order stated: each as often as its share, spread evenly
    //   P-G1  a point pattern without a grid: a square grid at the largest centre distance of its plants (2 r + edge gap; 2 r where no spacing is set)
    const P = m.placementRules, act = m.members.filter((x) => (typeof x.weight === 'number' && x.weight > 0) || (x.proportion && x.proportion.value > 0)), rules = [];
    if ((P.pattern === 'row' || P.pattern === 'points') && act.length > 1 && !memberOrderOf(m)) { ops.push({ type: 'set_placement', patch: { memberOrder: { kind: 'proportional_sequence' } }, basis: 'provisional' }); rules.push('P-O1'); }
    if (P.pattern === 'points' && !P.pointPattern) { const d = act.map((x) => (typeof x.radiusM === 'number' && x.radiusM > 0 ? 2 * x.radiusM + Math.max(0, x.spacing ? (x.spacing.kind === 'edge_gap_m' ? x.spacing.valueM : x.spacing.valueM - 2 * x.radiusM) : 0) : null));
      if (d.length && d.every((v) => v !== null)) { ops.push({ type: 'set_placement', patch: { pointPattern: { layout: 'square', spacingM: Math.round(Math.max(...d) * 1000) / 1000 } }, basis: 'provisional' }); rules.push('P-G1'); } else skipped.push({ memberId: null, name: 'point grid', why: 'a plant of the pattern has no radius: no grid can be derived' }); }
    if (!ops.length) throw new MixError('NO_CHANGE', skipped.length ? 'no member has both a radius and no spacing; nothing can be proposed' : 'every member has a spacing already');
    const sp = ops.some((o) => o.type === 'set_parameter');
    return { label: sp && !rules.length ? 'propose provisional spacing (rule P-S1)' : `propose provisional ${[sp ? 'spacing (P-S1)' : null, rules.includes('P-O1') ? 'order of the plants (P-O1)' : null, rules.includes('P-G1') ? 'point grid (P-G1)' : null].filter(Boolean).join(', ')}`, mixId, expectRevision: m.revision, edit: { type: 'batch', ops }, skipped, rule: 'P-S1', rules: [...(sp ? ['P-S1'] : []), ...rules], note: 'cluster radius is not proposed: nothing recorded gives a basis for one' }; }
  // everything provisional in the mix becomes the user's choice, in one step
  planConfirm(mixId, memberId = null) { const m = this._need(mixId); return { label: memberId ? `confirm the parameters of ${memberId}` : 'confirm all provisional parameters of the mix', mixId, expectRevision: m.revision, edit: { type: 'confirm', ...(memberId ? { memberId } : {}) } }; }

  // ---- files, re-checking, hand-over ---------------------------------------------------------------------------------------
  exportPalette(opts = {}) { return exportPalette({ mixes: this.mixes, palette: this.palette, intents: this.intents, region: this.region, out: this.out, store: this.store, now: this.now(), ...opts }); }
  check(doc = this.exportPalette()) { return checkPalette(doc, { store: this.store, out: this.out }); }
  importPalette(doc, { mode = 'replace' } = {}) {
    const r = readPalette(doc, { store: this.store, out: this.out }); this._checkpoint('import palette');
    // MERGE keeps every reference of the file pointing at what it meant (2026-12-09):
    //   an intent whose id is here with other words is taken under a new id, and the mixes of the file follow it (never re-aimed at
    //   the intent of another design task); a mix that is here already (same content) is not added twice; a mix id that is taken
    //   gets the next free id. Nothing that is here is changed.
    const sameIntent = (a, b) => mark([a.originalText, (a.requests || []).map((q) => [q.text, q.kind])]) === mark([b.originalText, (b.requests || []).map((q) => [q.text, q.kind])]);
    // the design content of a mix (what it is, not where it was read): two mixes with the same content are the same design
    const content = (m) => mark({ name: m.name, method: m.method, revision: m.revision, scope: m.scope, roles: m.roles || null, placementRules: m.placementRules || null, members: (m.members || []).map((x) => [x.id, x.plantId, x.role || null, x.roleId || null, x.weight ?? null, x.proportion || null, x.radiusM ?? null, x.spacing || null]) });
    const report = { added: [], alreadyHere: [], renamedMixIds: [], renamedIntents: [] };
    if (mode === 'replace') { this.mixes = r.mixes; this.palette = r.palette; for (const i of r.intents) if (!this.intents.some((x) => x.id === i.id)) this.intents.push(i); }
    else {
      const intentMap = new Map();
      for (const i of r.intents) { const here = this.intents.find((x) => x.id === i.id); if (!here) { this.intents.push(i); continue; } if (sameIntent(here, i)) continue;
        let k = 2; while (this.intents.some((x) => x.id === `${i.id}~${k}`)) k++; const id = `${i.id}~${k}`; intentMap.set(i.id, id); this.intents.push({ ...i, id, importedId: i.id }); report.renamedIntents.push({ from: i.id, to: id }); }
      for (const m of r.mixes) { m.intentRefs = (m.intentRefs || []).map((x) => (typeof x === 'string' ? intentMap.get(x) || x : x && intentMap.has(x.id) ? { ...x, id: intentMap.get(x.id) } : x));
        const twin = this.mixes.find((x) => content(x) === content(m)); if (twin) { report.alreadyHere.push({ file: m.id, here: twin.id, name: m.name }); continue; }
        if (this.mixes.some((x) => x.id === m.id) || this.proposals.some((x) => x.id === m.id)) { const was = m.id; m.id = this._nextMixId(); m.importedId = was; report.renamedMixIds.push({ from: was, to: m.id }); }
        this.mixes.push(m); this.palette.push(m.id); report.added.push({ id: m.id, name: m.name }); }
    }
    this.mixSeq = Math.max(this.mixSeq, ...this.mixes.map((m) => Number(m.id.split('.')[1]) || 0));
    this.openMixId = null; this.memberId = null; this._emit('palette'); return { mixes: mode === 'replace' ? r.mixes.length : report.added.length, ...report, knowledge: r.delta, warnings: r.warnings, stale: this.recheck() };
  }
  // Which saved mixes are out of date for the current spatial design? Marks them stale; keeps their composition; recomputes nothing.
  recheck() {
    const out = this.out, report = [];
    for (const m of this.mixes) { const fp = m.validation && m.validation.fingerprint; if (!fp) { report.push({ mixId: m.id, stale: true, reasons: ['never validated'], scopeMissing: [] }); continue; }
      const s = staleness(fp, m.scope, out); if (s.stale) { if (m.validation.readiness !== 'stale') m.validation.readinessBeforeStale = m.validation.readiness; m.validation.readiness = 'stale'; m.validation.staleReasons = s.reasons; m.validation.scopeMissing = s.scopeMissing; } report.push({ mixId: m.id, name: m.name, scope: m.scope, ...s }); }
    return report;
  }
  // Redo the validation of one mix, or of every stale one; the others are not touched. The members and weights stay as they are.
  revalidate(mixId = null) {
    const done = [], skipped = [];
    for (const m of this.mixes) { if (mixId ? m.id !== mixId : !(m.validation && m.validation.readiness === 'stale')) { skipped.push(m.id); continue; } const before = mark(m.members.map((x) => [x.id, x.plantId, x.role, x.weight])); this._derive(m); done.push({ mixId: m.id, readiness: m.validation.readiness, scopeOk: m.validation.scopeOk, compositionUnchanged: before === mark(m.members.map((x) => [x.id, x.plantId, x.role, x.weight])) }); }
    return { revalidated: done, untouched: skipped };
  }
  // geometry (R2): the line, points or area of ONE application of the mix in Composition; never written into the mix
  // R3.1: `kind` ('area' | 'pattern' | 'row') reads the mix for one kind of application; without it the arrangement the mix names (if any)
  placementInput(mixId, { geometry = null, kind = null, application = null } = {}) { return readPlacementInput(this.exportPalette({ includeDelta: false }), mixId, { spatialOutput: this.out, geometry, kind, application }); }
  // can this mix be placed as this kind? -> { kind, ready, state, trialOnly, blockers, provisional, derived, needs, preferred }
  canPlaceAs(mixId, kind, application = null) { return canPlaceAs(this.exportPalette({ includeDelta: false }), mixId, kind, { spatialOutput: this.out, application }); }
  // local persistence of this browser: palette and intents; the knowledge delta is saved by the store itself
  state() { const I = this.proposalInfo, d = I && I.draft && this.proposals.length ? { doc: I.draft.doc, method: I.method, labelArg: I.draft.labelArg, source: I.submission ? I.submission.source : null, idStart: I.draft.idStart, scope: I.draft.scope, at: I.draft.at, intentId: I.intentId } : null;
    return { format: SESSION_FORMAT, version: '1.0.0', savedAt: this.now(), siteId: this.region.siteId, scope: this.scope, intents: this.intents, mixes: this.mixes, palette: this.palette, mixSeq: this.mixSeq, knowledgeRevision: this.store.revision, draft: d, held: this.held, convo: this.convo.slice(-CONVO_KEPT), thread: this.thread }; }
  save() { if (!this.storage) return false; try { this.storage.setItem(this.storageKey, JSON.stringify(this.state())); this.store.save(); return true; } catch { return false; } }
  // ================================================================ Final AI Integration
  // ---- drafts: rebuilt from the submission itself, never patched --------------------------------------------------------------
  // The proposals on the board are DRAFTS. They are rebuilt from the submission that made them when the knowledge they lean on
  // has grown (a statement was accepted, a plant was added) and after a reload: same ids, validated again on what is there now.
  rebuildProposals() {
    const I = this.proposalInfo, D = I && I.draft; if (!D) return { rebuilt: false };
    const chk = checkMixProposals(D.doc, { store: this.store, out: this.out, scope: D.scope, intent: this.intent });
    if (!chk.ok || chk.newPlants.length || !this.context(D.scope).ok) { this.proposals = []; this.proposalInfo = null; this._emit('proposals'); return { rebuilt: false, dropped: true, errors: chk.errors }; }
    this.proposals = this._buildProposals(chk, I.method, D.labelArg, I.submission ? I.submission.source : null, D.idStart, D.scope); if (I.submission) I.submission.warnings = chk.warnings;
    // a draft whose ids a DIFFERENT mix of the palette now holds (an import or a new mix took them while the draft waited) moves to
    // free ids; a draft that was kept keeps its id (the palette copy is its twin: same name and plants)
    const same = (a, b) => a.name === b.name && a.members.map((x) => x.plantId).join() === b.members.map((x) => x.plantId).join();
    if (this.proposals.some((p) => { const k = this.mixes.find((x) => x.id === p.id); return k && !same(k, p); })) { const top = Math.max(this.mixSeq, ...this.mixes.map((m) => Number(m.id.split('.')[1]) || 0)); D.idStart = top + 1;
      this.proposals = this._buildProposals(chk, I.method, D.labelArg, I.submission ? I.submission.source : null, D.idStart, D.scope); this.note('draft', `the waiting draft moved to ${this.proposals.map((p) => p.id).join(', ')}: its ids are held by other mixes of the palette`); }
    if (this.openMixId && !this.mix(this.openMixId)) { this.openMixId = null; this.memberId = null; }
    this._emit('proposals'); return { rebuilt: true };
  }
  _restoreDraft(s) {
    this.restored = null; this.held = null;
    if (s.held && s.held.doc && !checkScope(s.held.scope, this.out).length) { this.held = s.held; this.heldSeq = Math.max(this.heldSeq, Number(String(s.held.id).split('.')[1]) || 0); this.restored = { what: 'held', at: s.held.at }; }
    const d = s.draft; if (!d || !d.doc || !this.out.beds.length || checkScope(d.scope, this.out).length) return;
    this.intent = this.intents.find((x) => x.id === d.intentId) || null;
    this.proposalInfo = { notProposed: [], leftOut: [], method: d.method, label: d.labelArg || PROPOSAL_METHODS[d.method], role: 'the design path: a complete mix proposal, validated by the engine', order: 'not_ranked', note: 'Independent mixes side by side. Not ranked, not scored.', submission: { note: d.doc.note || null, warnings: [], source: d.source || null }, intentId: d.intentId || null, contextKey: null, knowledgeAdded: null, draft: { doc: d.doc, labelArg: d.labelArg || null, idStart: d.idStart, scope: d.scope, at: d.at } };
    const r = this.rebuildProposals(); this.restored = r.rebuilt ? { what: this.held ? 'held and proposals' : 'proposals', at: d.at, count: this.proposals.length } : this.restored || { what: 'dropped', at: d.at, why: 'the design or the knowledge changed and the earlier proposals no longer check' };
  }
  // put the board back as it was (a turn that ended without a new proposal must not have cost the designer the old one)
  draftSnapshot() { return { intent: this.intent, retrieval: this.retrieval, proposals: this.proposals, proposalInfo: this.proposalInfo, held: this.held }; }
  restoreDraft(d) { this.intent = d.intent; this.retrieval = d.retrieval; this.proposals = d.proposals; this.proposalInfo = d.proposalInfo; this.held = d.held; this._emit('proposals'); }

  // ---- a submission that names plants the base does not hold: kept whole until the designer decides -----------------------------
  // Nothing is added to the knowledge and no mix is built. The submission, the plants it would add and the statements a model
  // made about them wait together; heldPreview() shows what confirming would give; confirmHeld() does it as one undoable step.
  holdSubmission(doc, { method = 'test_fixture', label = null, source = null } = {}) {
    const ctx = this.context(); if (!ctx.ok) throw new MixError(ctx.reason, ctx.message);
    const chk = checkMixProposals(doc, { store: this.store, out: this.out, scope: this.scope, intent: this.intent });
    if (!chk.ok) throw new MixError('BAD_PROPOSAL', `the submission was refused whole (${chk.errors.length} error(s)): ${chk.errors.slice(0, 3).map((x) => `${x.path} ${x.message}`).join(' · ')}`, { errors: chk.errors, warnings: chk.warnings });
    if (!chk.newPlants.length) throw new MixError('NO_CHANGE', 'this submission names no new plant; hand it in as it is');
    const before = this.held && this.held.knowledge ? this.held.knowledge.filter((k) => chk.newPlants.some((n) => 'my:' + slug(n) === k.plantId)) : [];
    this.held = { id: 'held.' + ++this.heldSeq, doc: clone(doc), method, label, source, scope: clone(this.scope), intentId: this.intent ? this.intent.id : null, at: this.now(), newPlants: chk.newPlants.map((name) => ({ name, plantId: 'my:' + slug(name) })), knowledge: before, mixes: chk.proposals.map((p) => p.name), warnings: chk.warnings };
    this._emit('held'); return this.held;
  }
  // a plant of the waiting submission, by the name it was given or by the id it will get
  heldPlant(nameOrId) { const H = this.held; if (!H) return null; const k = String(nameOrId || '').trim().toLowerCase(); return H.newPlants.find((p) => p.plantId === nameOrId || p.name.toLowerCase() === k || p.plantId === 'my:' + slug(nameOrId)) || null; }
  // statements about a plant of the waiting submission (from a model: pending until the designer accepts them)
  holdKnowledge(nameOrId, items, { by = 'model' } = {}) {
    const p = this.heldPlant(nameOrId); if (!p) throw new MixError('UNKNOWN_PLANT', `"${nameOrId}" is not a plant of the submission that is waiting`);
    const events = enrichmentEvents(this.store, p.plantId, items, { by }), all = [...this.held.knowledge.filter((k) => k.plantId !== p.plantId).flatMap((k) => k.events), ...events];
    const chk = this.store.preview({ type: 'batch', events: [...this.held.newPlants.map((x) => ({ type: 'add_plant', plant: { name: x.name } })), ...all] }); if (!chk.ok) throw new MixError(chk.errors[0].code, chk.errors[0].message);
    this.held.knowledge = [...this.held.knowledge.filter((k) => k.plantId !== p.plantId), { plantId: p.plantId, name: p.name, by, events }]; this._emit('held'); return this.heldPreview();
  }
  _heldBatch(accept = 'all') {
    const H = this.held; if (!H) throw new MixError('NO_HELD', 'no submission is waiting');
    const base = [...H.newPlants.map((p) => ({ type: 'add_plant', plant: { name: p.name } })), ...H.knowledge.flatMap((k) => k.events)], p = this.store.preview({ type: 'batch', events: base });
    if (!p.ok) throw new MixError(p.errors[0].code, p.errors[0].message);
    const claims = p.event.events.filter((e) => e.type === 'add_claim'), take = claims.filter((e) => e.claim.proposedBy === 'model' && (accept === 'all' || (accept || []).includes(e.claim.id))).map((e) => e.claim.id);
    return { events: [...base, ...take.map((target) => ({ type: 'accept_claim', target }))], accepted: take,
      statements: claims.map((e) => ({ claimId: e.claim.id, plantId: e.claim.subject, plantName: (H.newPlants.find((x) => x.plantId === e.claim.subject) || {}).name || e.claim.subject, field: e.claim.field, value: e.claim.value, statement: e.claim.statement, status: e.claim.evidenceStatus, byModel: e.claim.proposedBy === 'model', neededFor: e.claim.neededFor || null })) };
  }
  // run fn with knowledge events applied, then take them back (the same scratch the turn preview uses)
  _scratch(events, fn) { const before = this.store.events.length, redo0 = this.store.redoStack.slice(), seq0 = this.store.seq; try { if (events.length) this.store.apply(events.length === 1 ? events[0] : { type: 'batch', events }); return fn(); } finally { while (this.store.events.length > before) this.store.undo(); this.store.redoStack.length = 0; this.store.redoStack.push(...redo0); this.store.seq = seq0; } }
  // what confirming would give: the plants added, each statement, and the mixes as the engine would validate them
  heldPreview({ accept = 'all' } = {}) {
    const H = this.held; if (!H) return null; let B; try { B = this._heldBatch(accept); } catch (e) { if (!(e instanceof MixError)) throw e; return { ok: false, errors: [{ code: e.code, message: e.message }], heldId: H.id, newPlants: H.newPlants, statements: [], mixes: [] }; }
    return this._scratch(B.events, () => { const chk = checkMixProposals(H.doc, { store: this.store, out: this.out, scope: H.scope, intent: this.intent });
      if (!chk.ok || chk.newPlants.length) return { ok: false, errors: chk.errors.length ? chk.errors : [{ code: 'NEEDS_KNOWLEDGE', message: 'a plant of the submission could not be added' }], heldId: H.id, newPlants: H.newPlants, statements: B.statements, mixes: [] };
      const mixes = this._buildProposals(chk, H.method, H.label, H.source, this.mixSeq + 1, H.scope); return { ok: true, errors: [], heldId: H.id, newPlants: H.newPlants, statements: B.statements, accepted: B.accepted, mixes, warnings: chk.warnings }; });
  }
  // the designer's confirmation: the plants are added as provisional names, the statements they ticked are accepted to work
  // with (still unverified), the others stay pending, and the mixes of the submission are built. One undoable step.
  confirmHeld({ accept = 'all' } = {}) {
    const H = this.held, B = this._heldBatch(accept), cp = this._checkpoint(`add ${H.newPlants.map((p) => p.name).join(', ')} and build the proposals`, 1); cp.extra = this._draftState();
    try {
      this.store.apply({ type: 'batch', events: B.events });
      const chk = checkMixProposals(H.doc, { store: this.store, out: this.out, scope: H.scope, intent: this.intent }); if (!chk.ok || chk.newPlants.length) throw new MixError('BAD_PROPOSAL', 'the submission no longer checks: ' + chk.errors.slice(0, 2).map((x) => x.message).join(' · '));
      const idStart = this.mixSeq + 1, mixes = this._buildProposals(chk, H.method, H.label, H.source, idStart, H.scope);
      this.proposals = mixes; this.proposalInfo = { notProposed: [], leftOut: [], method: H.method, label: H.label || PROPOSAL_METHODS[H.method], role: 'the design path: a complete mix proposal, validated by the engine', order: 'not_ranked', note: 'Independent mixes side by side. Not ranked, not scored.', submission: { note: H.doc.note || null, warnings: chk.warnings, source: H.source }, intentId: H.intentId, contextKey: this.context(H.scope).key, knowledgeAdded: H.newPlants.map((p) => p.name), draft: { doc: H.doc, labelArg: H.label, idStart, scope: H.scope, at: H.at } };
      this.held = null; this.restored = null; this._emit('proposals'); this.note('apply', cp.label);
      return { applied: true, proposals: mixes, added: H.newPlants, accepted: B.accepted, pendingLeft: B.statements.filter((x) => x.byModel && !B.accepted.includes(x.claimId)).map((x) => x.claimId), knowledgeRevision: this.store.revision, undo: cp.label };
    } catch (e) { const i = this.undoStack.indexOf(cp); if (i >= 0) this.undoStack.splice(i, 1); const last = this.store.events[this.store.events.length - 1]; if (last && last.type === 'batch' && last.events.some((x) => x.type === 'add_plant' && H.newPlants.some((p) => p.plantId === x.plant.id))) { this.store.undo(); this.store.redoStack.length = 0; } throw e; }
  }
  discardHeld() { if (!this.held) return false; this.held = null; this._emit('held'); return true; }

  // ---- what the designer brought: preferences and observations, for the context of every request --------------------------------
  // GATE B · F03: the designer's plant choices (Favorite / Must include / Exclude), read where the candidate builder reads them.
  // The page that holds the project hands in the reader (setPlantChoices); without one there are none.
  setPlantChoices(fn) { this._plantChoices = typeof fn === 'function' ? fn : null; }
  plantChoices() { if (!this._plantChoices) return null; try { const c = this._plantChoices(); return c && ((c.excluded || []).length || (c.required || []).length || (c.favorite || []).length) ? c : null; } catch { return null; } }
  designerNotes({ max = 24 } = {}) {
    const prefs = this.personal().map((p) => ({ id: p.id, text: p.text, kind: p.kind, scope: p.scope, plantIds: p.plantIds || [] }));
    const obs = this.store.observations().slice(-max).map((c) => ({ claimId: c.id, plantId: c.subject, plantName: (this.store.plant(c.subject) || {}).name || c.subject, statement: String(c.statement).slice(0, 400), scope: c.context ? c.context.scope : 'personal' }));
    const pc = this.plantChoices(), plantChoices = pc ? plantChoicesForModel(pc, (id) => (this.store.plant(id) || {}).name || id) : null;
    return { preferences: prefs.slice(-max), observations: obs, ...(plantChoices ? { plantChoices } : {}), note: 'The designer\'s own. An observation is what they saw in their practice, about that plant in that context: not a fact about the species. A preference was remembered because they asked for it.' };
  }
  // ---- what was said in this stage (kept short; travels with the next request so that a follow-up can refer to it) --------------
  say(role, text, did = null) { const e = { at: this.now(), role, text: String(text || '').slice(0, 700), ...(did ? { did } : {}), ...(this.thread ? { thread: this.thread.id } : {}) }; this.convo.push(e); if (this.convo.length > CONVO_KEPT) this.convo.splice(0, this.convo.length - CONVO_KEPT); return e; }
  // ---- design intentions (2026-12-09) ----------------------------------------------------------------------------------------------
  // A new intention begins when the designer chooses one of the three entries. Nothing is cleared: the conversation so far, the
  // palette, the board and the knowledge stay; only what travels with the next request is this intention's own.
  startIntention(entry, label = null) {
    const prev = this.thread, id = 'th.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    this.thread = { id, entry: String(entry || 'open'), label: label ? String(label).slice(0, 120) : null, startedAt: this.now(), after: prev ? prev.id : null };
    this.convo.push({ at: this.thread.startedAt, role: 'event', text: `A new design intention began (${this.thread.entry}${label ? ': ' + this.thread.label : ''})`, thread: id, intentionStart: true }); if (this.convo.length > CONVO_KEPT) this.convo.splice(0, this.convo.length - CONVO_KEPT);
    this._emit('intention'); return this.thread;
  }
  // the conversation of the current intention (before any intention was started: what was said without one, as before)
  intentionConvo() { const cur = this.thread ? this.thread.id : null; return this.convo.filter((c) => (c.thread || null) === cur && !c.intentionStart); }
  // a later sentence of the designer in the same intention is kept with its intent: it is part of what the proposals answer
  noteFollowUp(text) { const it = this.intent, t = String(text || '').trim(); if (!it || !t || !this.thread || it.threadId !== this.thread.id || t === String(it.originalText || '').trim()) return null;
    const f = { text: t.slice(0, 700), at: this.now() }; it.followUps = [...(it.followUps || []), f]; return f; }
  intentionForModel() {
    const T = this.thread, mine = this.intentionConvo(), earlier = new Set(this.convo.filter((c) => c.thread && (!T || c.thread !== T.id)).map((c) => c.thread)).size + (this.convo.some((c) => !c.thread) && T ? 1 : 0);
    return { entry: T ? T.entry : null, startedAt: T ? T.startedAt : null, turnsSoFar: mine.filter((c) => c.role === 'user').length, earlierIntentionsInProject: earlier,
      note: T ? 'The designer started this design intention from the entry named here. `conversation` holds this intention only. Earlier intentions of the project are not part of it: their wishes and plant lists do not apply unless the designer refers to them now. Their results are the saved mixes under `palette`; read one with readMix when the designer names it. Shared knowledge (the knowledge base, designerNotes) applies to every intention.' : 'No intention was started explicitly; `conversation` is what was said in this stage.' };
  }

  load() { if (!this.storage) return false; let raw = null; try { raw = this.storage.getItem(this.storageKey); } catch { return false; } if (!raw) return false; const s = JSON.parse(raw); if (s.format !== SESSION_FORMAT || s.siteId !== this.region.siteId) return false; this.store.load(); this.mixes = s.mixes; this.palette = s.palette; this.intents = s.intents; this.mixSeq = s.mixSeq; this.scope = checkScope(s.scope, this.out).length ? { kind: 'allBeds' } : s.scope; this.recheck();
    this.convo = Array.isArray(s.convo) ? s.convo.slice(-CONVO_KEPT) : []; this.thread = s.thread && s.thread.id ? s.thread : null; this._restoreDraft(s); return true; }
}
