// The tool boundary of a language model (Claude). Phase 02.1 reserved it; Phase 02.2 completes it for an OFFLINE setup:
// no request to any model is made by this phase. The running page uses provider.js (ClaudeProvider) and session.js
// (AssistantSession); AssistantProvider below is the Phase 02.1 adapter, kept unchanged for its tests. What is here:
//
//   AssistantProvider   where a request would go. Its state is read from configuration, never assumed:
//                       notConfigured (now) · ready · busy · error. With no endpoint it refuses to send.
//   assistantContext()  the small, stated set of facts a request carries (step, focus, working area, active bed,
//                       revisions, a summary of conditions). No geometry dump, no files, no secrets.
//   AssistantTools      the tools a model may call, by step. Each returns a proposal: computed by the same
//                       engine as a hand drawing or a filled-in form, written nowhere. Only apply() writes, as one
//                       undoable step, and it refuses a proposal made against an older state of the design.
//
// Nothing in this file imitates a model. There is no template matching and no canned answer: with no provider the
// interface says "AI not connected · API pending" and its send button is disabled. No DOM, no rendering.
import { TOOL_SCHEMAS, proposalJSON } from './beds.js';
import { SOIL_INPUTS } from './workspace.js';
import { SCHEMES } from './cells.js';
import { FIELD_TYPES } from './fields.js';
import { toMP, fromMP, areaMP, intersection, union, vertexCount, bboxMP } from './geomops.js';

export const ASSISTANT_STATES = ['notConfigured', 'ready', 'busy', 'error'];
class AssistantError extends Error { constructor(code, message) { super(message); this.code = code; } }

// Configuration comes from the page (index.html: <meta name="gp-assistant-endpoint">) or from the caller. The endpoint is a
// server of the project's own that holds the key; the browser never sees a key and no model id is assumed here.
export class AssistantProvider {
  constructor(config = {}) { this.endpoint = String(config.endpoint || '').trim() || null; this.model = String(config.model || '').trim() || null; this.transport = config.transport || null; this.lastError = null; this.busy = false; }
  get state() { return this.lastError ? 'error' : !this.endpoint ? 'notConfigured' : this.busy ? 'busy' : 'ready'; }
  describe() {
    const s = this.state;
    return { state: s, connected: s === 'ready' || s === 'busy', endpoint: this.endpoint, model: this.model,
      label: s === 'notConfigured' ? 'AI not connected · API pending' : s === 'error' ? 'AI connection error' : s === 'busy' ? 'Waiting for the model…' : 'AI connected',
      detail: s === 'notConfigured' ? 'The Claude API for this project has been requested and is not available yet. Nothing here is sent anywhere, and nothing is generated. Everything on this page works by hand.' : s === 'error' ? String(this.lastError) : null };
  }
  // One request to the project's server: { step, text, context, tools } -> { toolCalls: [{ name, arguments }], message }.
  // Not reachable without an endpoint; the reply is never trusted: every tool call goes through AssistantTools.run.
  async send(request) {
    if (!this.endpoint) throw new AssistantError('NOT_CONFIGURED', 'No language model is connected (API pending). Nothing was sent.');
    if (!this.model) throw new AssistantError('NO_MODEL', 'The server configuration names no model; set it on the server once access is confirmed.');
    this.busy = true; this.lastError = null;
    try {
      const send = this.transport || (async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new AssistantError('HTTP_' + r.status, `the assistant server answered ${r.status}`); return r.json(); });
      const reply = await send(this.endpoint, { model: this.model, ...request });
      if (!reply || !Array.isArray(reply.toolCalls)) throw new AssistantError('BAD_REPLY', 'the assistant server returned no tool calls');
      return reply;
    } catch (e) { this.lastError = e.message || String(e); throw e; } finally { this.busy = false; }
  }
}
export function providerFromPage(doc = typeof document !== 'undefined' ? document : null) {
  const meta = (n) => { const e = doc && doc.querySelector(`meta[name="${n}"]`); return e ? e.getAttribute('content') : ''; };
  return new AssistantProvider({ endpoint: meta('gp-assistant-endpoint'), model: meta('gp-assistant-model') });
}

// ---------------------------------------------------------------- what a request may carry
// ui: { step, focusIds, activeBedId, mode } (plain values from the interface; all optional)
export function assistantContext(ws, ui = {}) {
  ws._ensure(); const step = ui.step || 'site', focus = ui.focusIds && ui.focusIds.length ? ws.lawnIds(ui.focusIds) : null, scope = focus || ws.workAreaIds() || 'all', cov = ws.coverage(scope), lg = ws.getClassLegend(scope), bed = ui.activeBedId ? ws.beds.find((b) => b.bedId === ui.activeBedId) : null;
  const known = (L) => ({ knownFraction: L.knownFraction, unknownAreaM2: L.unknownAreaM2 });
  return {
    schema: 'generative-planting/assistant-context', version: '0.1.0', step, mode: ui.mode || null,
    frame: { name: 'UBC-MM-LOCAL-2026', units: 'metres', axes: 'x = grid east, y = grid north (local); areas in m2' },
    focus: { ids: focus, label: ws.describeIds(focus), note: 'the focus is where the user is looking; it does not limit what may be drawn' },
    workingArea: { locked: !!ws.workArea, ids: ws.workAreaIds(), note: ws.workArea ? 'new shapes are clipped to these lawns until the user lifts the limit' : 'the whole plantable framework can be designed' },
    lawns: ws.lawns.map((l) => ({ lawnId: l.lawnId, name: l.name, frameworkIds: l.ids, areaM2: l.areaM2 })),
    activeBed: bed ? { bedId: bed.bedId, name: bed.name, revision: bed.revision, areaM2: bed.areaM2, frameworkIds: bed.frameworkIds } : null,
    beds: ws.beds.map((b) => ({ bedId: b.bedId, name: b.name, revision: b.revision, areaM2: b.areaM2, frameworkIds: b.frameworkIds })),
    conditions: { scenarioId: ws.activeScenarioId, scenarioIsAssumption: !!ws.scenario.assumption, scenarioRevision: ws.scenario.revision, scopeAreaM2: cov.areaM2, soil: Object.fromEntries(SOIL_INPUTS.map((s) => [s.layer, known(cov.layers[s.layer])])), customFields: ws.fields.map((f) => ({ fieldId: f.fieldId, label: f.label, type: f.type, unit: f.unit, values: f.values, classify: f.classify, ...(cov.custom ? known(cov.custom[f.fieldId]) : {}) })),
      records: ws.scenario.records.filter((r) => r.level === 'user').map((r) => ({ id: r.id, values: r.values, evidence: r.evidence.kind, date: r.evidence.date, cells: r.cells, areaM2: r.cellAreaM2 })) },
    classification: { scheme: ws.scheme, ruleVersion: ws.ruleVersion, axes: lg.axes, classes: lg.classes.filter((c) => c.present).map((c) => ({ classId: c.classId, classKey: c.classKey, label: c.label, areaM2: c.areaM2, hasUnknown: c.hasUnknown })), partial: lg.partial, note: 'classes are not suitability ratings' },
    revisions: { model: ws.modelVersions, rule: ws.ruleVersion, scenario: ws.scenario.revision, fields: ws.fieldsRev, beds: Object.fromEntries(ws.beds.map((b) => [b.bedId, b.revision])) },
    onDemand: ['getCells(extent)', 'getBedOverlay(bedId)', 'queryAt(x, y)'], notIncluded: 'cell lists, bed outlines, imported files and anything the user typed elsewhere are not sent unless a tool is called for them',
  };
}

// ---------------------------------------------------------------- tools
const EXT = { type: 'array', items: { type: 'string' }, description: "where it applies: lawn ids ('lawn.mm.03'), framework piece ids ('cp.mm.04') or 'all'" };
const GEOM = { type: 'object', description: 'GeoJSON Polygon or MultiPolygon in local metres (frame UBC-MM-LOCAL-2026), rings closed', properties: { type: { enum: ['Polygon', 'MultiPolygon'] }, coordinates: { type: 'array' } }, required: ['type', 'coordinates'] };
const EVID = { type: 'object', description: 'how the statement is known', properties: { kind: { enum: ['observation', 'measurement', 'assumption'] }, date: { type: 'string', description: 'YYYY-MM-DD, not in the future' }, method: { type: 'string', description: 'required for a measurement' }, observedPeriod: { type: 'string' }, source: { type: 'string' } }, required: ['kind', 'date'] };
export const CONDITION_TOOLS = [
  { name: 'readConditions', step: 'conditions', writes: false, description: 'What is known and unknown about an area: coverage of every soil and user-defined condition, the records that state them, and the active classification. Reads only.', input_schema: { type: 'object', properties: { extentIds: EXT }, required: [] } },
  { name: 'defineField', step: 'conditions', writes: true, description: 'Propose a new condition field (for example winter waterlogging). A definition holds no value; values need a record with a scope and evidence.', input_schema: { type: 'object', properties: { label: { type: 'string' }, type: { enum: FIELD_TYPES }, unit: { type: 'string', description: 'required for numbers' }, values: { type: 'array', items: { type: 'string' }, description: 'ordered values of a category' }, min: { type: 'number' }, max: { type: 'number' }, description: { type: 'string' }, temporalContext: { type: 'string' }, source: { type: 'string' } }, required: ['label', 'type'] } },
  { name: 'proposeConditionRecord', step: 'conditions', writes: true, description: 'Propose values of soil or user-defined conditions for an area, with their evidence. Returns the cells and area affected, old and new values and conflicts with earlier records. Never interpolates: a point sample is not an area.', input_schema: { type: 'object', properties: { values: { type: 'object', description: "condition -> value. Soil: soilMoisture (dry | moist | wet), soilPH (0–14), soilCharacteristics.texture / .drainage / .effectiveDepthM / .compaction / .organicMatterPct. User-defined: 'custom.<fieldId>'." }, evidence: EVID, extentIds: EXT, geometry: GEOM, note: { type: 'string' } }, required: ['values', 'evidence'] } },
  { name: 'previewClassification', step: 'conditions', writes: false, description: 'What a classification scheme or a hand-made rule would give for an area: classes and their areas. Changes nothing.', input_schema: { type: 'object', properties: { scheme: { enum: Object.keys(SCHEMES).filter((k) => k !== 'custom') }, axes: { type: 'array', description: "[{ field, breaks? }] for a hand-made rule" }, extentIds: EXT }, required: [] } },
];
const BED_TOOL_NAMES = ['createBed', 'wholePiece', 'edgeBand', 'editBed', 'union', 'difference', 'erase', 'buffer', 'split', 'clip', 'merge', 'simplify', 'validate'];
export const BED_TOOLS = TOOL_SCHEMAS.filter((t) => BED_TOOL_NAMES.includes(t.name)).map((t) => ({ ...t, step: 'beds', writes: t.name !== 'validate' }));
export const COMMON_TOOLS = [
  { name: 'getContext', step: '*', writes: false, description: 'The current design context summary (step, focus, working area, active bed, conditions, classes, revisions).', input_schema: { type: 'object', properties: {}, required: [] } },
  { name: 'queryAt', step: '*', writes: false, description: 'Everything known at one point: site query, cell, class, bed.', input_schema: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' } }, required: ['x', 'y'] } },
  // Phase 02.2 · reading tools that hand out real geometry, so that a model never has to guess a coordinate
  { name: 'readLawn', step: '*', writes: false, description: 'One physical lawn: its outline in local metres, area, extent along and across the mall axis, the beds on it and the environmental classes present on it. Reads only.', input_schema: { type: 'object', properties: { lawnId: { type: 'string', description: "a lawn id ('lawn.mm.03') or one of its framework piece ids ('cp.mm.04')" } }, required: ['lawnId'] } },
  { name: 'readBed', step: '*', writes: false, description: 'One planting bed: its outline in local metres, revision, area, the lawns it lies on and its planting zones (area of each environmental class inside it, exact intersections). Reads only.', input_schema: { type: 'object', properties: { bedId: { type: 'string' } }, required: ['bedId'] } },
  { name: 'readClassRegion', step: '*', writes: false, description: 'The outline of one environmental class in local metres: inside a bed (bedId), or inside lawns (extentIds), or on the whole site. Use it before proposing a shape that follows a class. A class is a group of like conditions, not a suitability and not a planting mix. Reads only.', input_schema: { type: 'object', properties: { classId: { type: 'string', description: "the class number as shown, for example '03'" }, bedId: { type: 'string' }, extentIds: EXT }, required: ['classId'] } },
];
export const READ_TOOL_MAX_VERTICES = 1500;      // a tool result larger than this is refused with a hint to narrow the extent
const ALL = [...COMMON_TOOLS, ...CONDITION_TOOLS, ...BED_TOOLS];

export class AssistantTools {
  constructor(ws, { ui = () => ({}) } = {}) { this.ws = ws; this.ui = ui; this.pending = new Map(); this.seq = 0; this.log = []; }
  // tools offered in a step (what a request would declare)
  list(step) { return ALL.filter((t) => t.step === '*' || t.step === step).map(({ step: s, writes, ...t }) => ({ ...t, writes })); }
  // 'read' | 'write' for a tool that may be used in this step, otherwise the reason it may not (never throws)
  kindOf(name, step) { const t = ALL.find((k) => k.name === name); if (!t) return 'NO_TOOL'; if (step && t.step !== '*' && t.step !== step) return 'WRONG_STEP'; if (step === 'site' && t.writes) return 'READ_ONLY_STEP'; return t.writes ? 'write' : 'read'; }
  has(name, step) { const k = this.kindOf(name, step); return k === 'read' || k === 'write'; }
  _check(name, args, step) {
    const t = ALL.find((k) => k.name === name); if (!t) throw new AssistantError('NO_TOOL', `unknown tool ${name}`);
    if (step && t.step !== '*' && t.step !== step) throw new AssistantError('WRONG_STEP', `${name} belongs to the ${t.step} step; the user is in ${step}`);
    if (step === 'site' && t.writes) throw new AssistantError('READ_ONLY_STEP', 'Site Setup is read only');
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new AssistantError('BAD_ARGUMENTS', 'arguments must be an object');
    const props = t.input_schema.properties || {}; for (const k of Object.keys(args)) if (!(k in props)) throw new AssistantError('BAD_ARGUMENTS', `${name} has no argument ${k}`);
    for (const k of t.input_schema.required || []) if (args[k] === undefined || args[k] === null) throw new AssistantError('BAD_ARGUMENTS', `${name} needs ${k}`);
    return t;
  }
  _hold(kind, payload, summary) { const id = 'ap.' + ++this.seq; this.pending.set(id, { id, kind, payload, createdAt: this.ws.now() }); if (this.pending.size > 30) this.pending.delete(this.pending.keys().next().value); return { proposalId: id, kind, applied: false, ...summary }; }
  _ids(extentIds) { return extentIds && extentIds.length && !extentIds.includes('all') ? this.ws.lawnIds(extentIds.map((i) => { const l = this.ws.lawns.find((k) => k.lawnId === i); return l ? l.ids : [i]; }).flat()) : this.ws.model.candidates.map((c) => c.id); }
  // Run one tool call. Reading tools answer; writing tools return a proposal and change nothing.
  run(name, args = {}, { step = null } = {}) {
    const t = this._check(name, args, step), ws = this.ws; this.log.push({ at: ws.now(), name, writes: t.writes });
    if (name === 'getContext') return assistantContext(ws, this.ui());
    if (name === 'queryAt') { const q = ws.queryAt(args.x, args.y); return { x: q.x, y: q.y, plantable: q.plantable, frameworkId: q.frameworkId, classId: q.classId, classLabel: q.classLabel, bed: q.bed, conditions: q.cell ? q.cell.conditions : null, custom: q.cell ? q.cell.custom || null : null }; }
    if (name === 'readLawn') {
      const lawn = ws.lawns.find((l) => l.lawnId === args.lawnId) || ws.lawnOf(args.lawnId); if (!lawn) throw new AssistantError('NO_LAWN', `no lawn ${args.lawnId}`);
      const mp = union(...lawn.ids.map((id) => toMP(ws.model.byId.get(id).geometry))), bb = bboxMP(mp); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const poly of mp) for (const q of poly[0]) { const [u, v] = ws.model.uv(q[0], q[1]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const lg = ws.getClassLegend(lawn.ids), r2 = (v) => Math.round(v * 100) / 100;
      return { lawnId: lawn.lawnId, name: lawn.name, frameworkIds: lawn.ids, areaM2: lawn.areaM2, geometry: fromMP(mp), bbox: bb.map(r2), alongMallM: [r2(u0), r2(u1)], acrossMallM: [r2(v0), r2(v1)], frameNote: 'geometry and bbox are x, y in local metres; alongMallM / acrossMallM are the same extent measured along and across the mall axis',
        beds: ws.beds.filter((b) => b.frameworkIds.some((i) => lawn.ids.includes(i))).map((b) => ({ bedId: b.bedId, name: b.name, revision: b.revision, areaM2: b.areaM2 })), classes: lg.classes.filter((c) => c.present).map((c) => ({ classId: c.classId, classKey: c.classKey, label: c.label, areaM2: c.areaM2, hasUnknown: c.hasUnknown })) };
    }
    if (name === 'readBed') {
      const b = ws.beds.find((k) => k.bedId === args.bedId); if (!b) throw new AssistantError('NO_BED', `no bed ${args.bedId}`); const o = ws.getBedOverlay(b.bedId, { fragments: false });
      return { bedId: b.bedId, name: b.name, revision: b.revision, areaM2: b.areaM2, frameworkIds: b.frameworkIds, geometry: b.geometry, zones: o.byClass.map((c) => ({ classId: c.classId, classKey: c.classKey, label: c.label, areaM2: c.areaM2, share: c.share, contiguousParts: c.contiguousParts, hasUnknown: c.hasUnknown })), closure: o.closure, ruleVersion: o.ruleVersion, scenarioId: o.scenarioId, note: 'zones are exact intersections of the bed with the 1 m environmental cells, grouped by class; they are derived and cannot be written' };
    }
    if (name === 'readClassRegion') {
      ws._ensure(); const lg = ws.getClassLegend('all'), c = lg.classes.find((k) => k.classId === args.classId); if (!c) throw new AssistantError('NO_CLASS', `no class ${args.classId} under the current rule`);
      let mpUV, scope;
      if (args.bedId) { const b = ws.beds.find((k) => k.bedId === args.bedId); if (!b) throw new AssistantError('NO_BED', `no bed ${args.bedId}`); const reg = ws.bedRegions(b).get(c.classId); mpUV = reg ? reg.mpUV : []; scope = { bedId: b.bedId, name: b.name, revision: b.revision }; }
      else { const ids = this._ids(args.extentIds), g = ws.grid, full = g.regions(ws._cells(ids), (k) => k.cls.id).get(c.classId); mpUV = full ? intersection(full, union(...ids.map((id) => g.frameworkUV.get(id)))) : []; scope = { extentIds: args.extentIds && args.extentIds.length ? ids : 'all' }; }
      const mp = ws.grid.xyMP(mpUV), n = vertexCount(mp); if (n > READ_TOOL_MAX_VERTICES) throw new AssistantError('TOO_LARGE', `the outline of class ${c.classId} here has ${n} corners; ask for one lawn or one bed`);
      return { classId: c.classId, classKey: c.classKey, label: c.label, hasUnknown: c.hasUnknown, scope, areaM2: Math.round(areaMP(mp) * 1e4) / 1e4, parts: mp.length, geometry: fromMP(mp), ruleVersion: lg.ruleVersion, scenarioId: lg.scenarioId, note: 'a class groups cells with like conditions under the current rule; it is not a suitability rating and not a planting mix' };
    }
    if (name === 'readConditions') { const ids = this._ids(args.extentIds), c = assistantContext(ws, { ...this.ui(), focusIds: ids }); return { extent: c.focus, conditions: c.conditions, classification: c.classification }; }
    if (name === 'previewClassification') { if (!args.scheme && !args.axes) throw new AssistantError('BAD_ARGUMENTS', 'previewClassification needs scheme or axes'); return ws.previewRule(args.scheme || { axes: args.axes }, this._ids(args.extentIds)); }
    if (name === 'defineField') { const P = ws.previewField(args); if (!P.ok) return { ok: false, errors: P.errors, applied: false }; return this._hold('field', { def: args, basis: { fieldsRev: ws.fieldsRev } }, { ok: true, field: P.field }); }
    if (name === 'proposeConditionRecord') {
      if (!args.extentIds && !args.geometry) throw new AssistantError('BAD_ARGUMENTS', 'proposeConditionRecord needs extentIds or geometry');
      const P = ws.previewRecord({ values: args.values, evidence: args.evidence, note: args.note, origin: 'assistant', ...(args.geometry ? { geometry: args.geometry } : { extentIds: this._ids(args.extentIds) }) });
      const sum = { ok: P.ok, errors: P.errors, cells: P.cells, cellAreaM2: P.cellAreaM2, changes: P.changes, conflicts: P.conflicts, coverageAfter: P.coverageAfter || null };
      return P.ok ? this._hold('record', { preview: P, basis: P.basis }, sum) : { ...sum, applied: false };
    }
    // bed tools: the bed engine's own contract, unchanged
    const r = ws.tools.run(name, args); if (name === 'validate') return r;
    return r.ok ? this._hold('bed', { bedProposalId: r.proposalId }, { ok: true, bed: r }) : { ok: false, errors: r.errors, bed: r, applied: false };
  }
  // The user's Apply: writes one proposal as one undoable step, or refuses it when the design moved on.
  apply(proposalId, { conflict = 'reject', acknowledgeConflicts = false } = {}) {
    const p = this.pending.get(proposalId), ws = this.ws; if (!p) throw new AssistantError('NO_PROPOSAL', 'no such proposal (already applied, discarded or replaced)');
    const stale = (why) => { this.pending.delete(proposalId); return new AssistantError('STALE_PROPOSAL', `The design changed since this proposal was made (${why}). Ask for it again.`); };
    let result;
    if (p.kind === 'field') { if (p.payload.basis.fieldsRev !== ws.fieldsRev) throw stale('the condition fields changed'); result = { field: ws.defineField(p.payload.def) }; }
    else if (p.kind === 'record') { const b = p.payload.basis; if (b.scenarioId !== ws.activeScenarioId || b.scenarioRevision !== ws.scenario.revision || b.fieldsRev !== ws.fieldsRev) throw stale('the conditions changed'); const rec = ws.applyRecord(p.payload.preview, { acknowledgeConflicts }); result = { recordId: rec.id, cells: rec.cells }; }
    else { try { const r = ws.tools.commit(p.payload.bedProposalId, { conflict }); result = { changed: r.changed, removed: r.removed, beds: r.beds.map((b) => ({ bedId: b.bedId, name: b.name, areaM2: b.areaM2, revision: b.revision })) }; } catch (e) { if (e.code === 'STALE_PROPOSAL' || e.code === 'NO_PROPOSAL') this.pending.delete(proposalId); throw e; } }
    this.pending.delete(proposalId); return { applied: true, kind: p.kind, undo: 'workspace.undo() takes this back as one step', ...result };
  }
  discard(proposalId) { const p = this.pending.get(proposalId); if (p && p.kind === 'bed') this.ws.tools.cancel(p.payload.bedProposalId); return this.pending.delete(proposalId); }
  // Run the tool calls of one model reply. Used by the fixture tests and, later, by the live path. Every call is checked as above;
  // a failing call is reported and does not stop the others. Nothing is applied here.
  runCalls(calls, { step = null } = {}) { return (calls || []).map((c) => { try { return { name: c.name, ok: true, result: this.run(c.name, c.arguments || {}, { step }) }; } catch (e) { return { name: c && c.name, ok: false, error: { code: e.code || 'ERROR', message: e.message } }; } }); }
}
export { proposalJSON };
