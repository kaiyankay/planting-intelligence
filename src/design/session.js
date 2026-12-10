// Phase 02.2 · one conversation turn with a model, from the request to a validated proposal, and the proposal's life after that.
//
// With the provider not live, send() refuses before anything leaves the page. Live, the loop below talks to the project's own
// local server; the test harness exercises it with scripted fixture replies.
//
//   request ─▶ reply with READ tool calls ─▶ the browser answers them from the real design ─▶ next round   (at most MAX_ROUNDS)
//           └▶ reply with WRITE tool calls ─▶ ONE proposal of all of them ─▶ dry run in a transaction that is rolled back
//                                              ─▶ shown on the drawing: Apply | Discard | Refine
//
// A model chooses tools and arguments. It writes nothing: every number, clip, overlap and area comes from the same engine as a
// hand drawing. A proposal of several operations is applied whole or not at all, as one undo step. A proposal is refused when the
// design or the selection changed after it was made (it is never quietly re-aimed), and when it reaches outside what was asked
// about until the user says so.
import { nextAi, AI_BUSY } from './aistate.js';
import { sameTarget, staleReasons, revisions, targetLabel } from './context.js';
import { assistantContext } from './assistant.js';
import { AiError } from './provider.js';
import { toMP, areaMP, union, difference } from './geomops.js';

export const MAX_ROUNDS = 3;            // rounds of one turn (the local server enforces its own cap as well)
export const MAX_CALLS_PER_REPLY = 12;  // tool calls accepted from one reply
export const MAX_OPS = 8;               // writing operations in one proposal
export const MAX_RESULT_CHARS = 60000;  // one tool result sent back; larger results are replaced by an error asking for a narrower read

const r2 = (v) => Math.round(v * 100) / 100;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

export class AssistantSession {
  // target: () => the current context target (context.js); ui: () => plain interface values for the context summary
  constructor({ ws, tools, provider, target, ui = () => ({}), onChange = () => {} }) {
    this.ws = ws; this.tools = tools; this.provider = provider; this.target = target; this.ui = ui; this.onChange = onChange;
    this.phase = 'idle'; this.proposal = null; this.lastApplied = null; this.lastError = null; this.refused = null;
    this.history = []; this.seq = 0; this.turns = 0; this.sessionId = 's' + Math.random().toString(36).slice(2, 10);
  }
  get live() { return this.provider.live; }
  get busy() { return AI_BUSY.includes(this.phase); }
  _go(event) { const r = nextAi(this.phase, event, { live: this.live }); this.refused = r.refused; if (r.changed) { this.phase = r.phase; this.onChange(event); } return r; }
  note(kind, text, meta = {}) { const e = { id: 'h' + ++this.seq, at: this.ws.now(), kind, text, ...meta }; this.history.push(e); if (this.history.length > 120) this.history.shift(); return e; }
  // typing is local: it moves idle <-> composing and never anything else
  typed(hasText) { this._go(hasText ? 'TYPE' : 'CLEAR'); }
  reset() { if (!this.busy && this.phase !== 'proposal') this._go('RESET'); this.lastError = null; this.provider.clearError(); }

  // ------------------------------------------------------------------ a turn
  async send(text) {
    const t = String(text || '').trim(); if (!t) throw new AiError('EMPTY', 'Nothing to send.');
    if (this.busy) throw new AiError('BUSY', 'A request is already running.');
    const refine = this.phase === 'proposal', go = this._go(refine ? 'REFINE' : 'SEND');
    if (go.refused) throw new AiError('AI_DISABLED', 'AI is not enabled. Nothing was sent; your text stays here as a draft.');
    const target = this.target(), step = target.step, turnId = 't' + ++this.turns, pending = refine && this.proposal ? this.describe(this.proposal) : null;
    this.note('user', t, { target: targetLabel(target), fixture: this.provider.fixture || null }); this.lastError = null;
    let body = { sessionId: this.sessionId, turnId, step, text: t, context: { target: this._lean(target), design: assistantContext(this.ws, this.ui()), ...(pending ? { pendingProposal: pending } : {}) } };
    // the rounds of a turn are the server's to state (GET api/ai/health -> caps.steps.default); the constant when it says nothing
    const caps = this.provider.caps, max = caps && caps.default && caps.default.maxRounds ? caps.default.maxRounds : MAX_ROUNDS;
    try {
      for (let round = 1; ; round++) {
        if (round > max) throw new AiError('ROUND_LIMIT', `No proposal after ${max} rounds. Nothing was changed.`);
        const reply = await this.provider.send(body);
        if (!sameTarget(target, this.target())) throw new AiError('TARGET_CHANGED', 'The selection changed while the request was running. Its answer was dropped; nothing was changed.');
        if (reply.stop === 'refusal') throw new AiError('REFUSED', reply.message || 'The model declined this request. Nothing was changed.');
        if (reply.stop === 'max_tokens') throw new AiError('TRUNCATED', 'The answer was cut off before it was complete. Nothing was proposed.');
        const calls = reply.toolCalls.slice(0, MAX_CALLS_PER_REPLY), reads = [], writes = [], rejected = [];
        for (const c of calls) { const k = this.tools.kindOf(c && c.name, step); if (k === 'read') reads.push(c); else if (k === 'write') writes.push(c); else rejected.push({ id: c && c.id, name: c && c.name, code: k }); }
        if (writes.length) {
          if (refine && this.proposal) this.proposal = null;                               // the refined proposal replaces the one it started from
          const p = this.propose(writes, target, { message: reply.message || null, rejected, rounds: round });
          this.proposal = p; this._go('PROPOSAL'); this.note('proposal', p.summary, { proposalId: p.id, ok: p.ok, fixture: p.fixture }); this.onChange('PROPOSAL'); return p;
        }
        if (reads.length || rejected.length) {
          this._go('TOOL_CALLS');
          const results = [...reads.map((c) => this._read(c, step)), ...rejected.map((c) => ({ toolUseId: c.id || null, name: c.name, ok: false, content: { error: { code: c.code, message: c.code === 'WRONG_STEP' ? 'this tool is not available in this step' : 'this tool is not available' } } }))];
          this.note('tool', reads.map((c) => c.name).join(', ') || 'no usable tool call', { round, rejected: rejected.map((c) => c.name) });
          this._go('TOOL_RESULTS'); body = { sessionId: this.sessionId, turnId, step, toolResults: results }; continue;
        }
        this._go('MESSAGE'); this.note('assistant', reply.message || '(no text)', { fixture: this.provider.fixture || null }); this.onChange('MESSAGE'); return null;
      }
    } catch (e) { this.lastError = { code: e.code || 'ERROR', message: e.message || String(e) }; this._go('FAIL'); this.note('error', this.lastError.message, { code: this.lastError.code }); this.onChange('FAIL'); throw e; }
  }
  _lean(t) { return { step: t.step, scope: { kind: t.scope.kind, lawnIds: t.scope.lawnIds, label: t.scope.label, areaM2: t.scope.areaM2 }, workingArea: t.workingArea, refs: t.refs.map(({ kind, id, label, bedId, classId, classKey }) => ({ kind, id, label, ...(bedId ? { bedId } : {}), ...(classId ? { classId, classKey } : {}) })), permissions: t.permissions }; }
  _read(c, step) {
    try { const content = this.tools.run(c.name, c.arguments || {}, { step }), size = JSON.stringify(content).length; if (size > MAX_RESULT_CHARS) return { toolUseId: c.id || null, name: c.name, ok: false, content: { error: { code: 'TOO_LARGE', message: `the result has ${size} characters; ask for one lawn, one bed or one class` } } }; return { toolUseId: c.id || null, name: c.name, ok: true, content }; }
    catch (e) { return { toolUseId: c.id || null, name: c.name, ok: false, content: { error: { code: e.code || 'ERROR', message: e.message } } }; }
  }

  // ------------------------------------------------------------------ proposal: validate by a dry run, describe the difference
  _snapshot() {
    const ws = this.ws;
    return { beds: new Map(ws.beds.map((b) => [b.bedId, { bedId: b.bedId, name: b.name, revision: b.revision, areaM2: b.areaM2, frameworkIds: b.frameworkIds.slice(), mp: toMP(b.geometry) }])),
      records: new Map(ws.scenario.records.filter((r) => r.level === 'user').map((r) => [r.id, { id: r.id, values: { ...r.values }, cells: r.cells, areaM2: r.cellAreaM2, ids: r.extent ? r.extent.ids.slice() : null, mp: toMP(r.geometry), evidence: r.evidence.kind }])),
      fields: new Map(ws.fields.map((f) => [f.fieldId, f.label])), classCount: ws.getClassLegend('all').classCount, bedsAreaM2: ws.beds.reduce((a, b) => a + b.areaM2, 0) };
  }
  // run the writing operations in order against the live workspace (always inside a transaction: see propose and apply)
  _runOps(ops, step) {
    const out = [];
    ops.forEach((op, i) => {
      const fail = (code, message) => { const e = new AiError(code, message); e.opIndex = i; e.op = op.name; return e; };
      let r; try { r = this.tools.run(op.name, op.args, { step }); } catch (e) { throw fail(e.code || 'ERROR', e.message); }
      if (r.ok === false) { const x = (r.errors && r.errors[0]) || { code: 'INVALID', message: 'the operation is not valid' }; throw fail(x.code, x.message); }
      if (r.kind === 'bed' && r.bed && r.bed.conflicts && r.bed.conflicts.length) throw fail('OVERLAP', `it overlaps ${r.bed.conflicts.map((c) => c.name).join(', ')}`);
      if (r.kind === 'record' && r.conflicts && r.conflicts.length) throw fail('CONDITION_CONFLICT', `it differs from ${r.conflicts.map((c) => `${c.recordId} (${c.label} ${c.theirValue})`).join(', ')}`);
      try { out.push({ name: op.name, result: this.tools.apply(r.proposalId, { conflict: 'reject' }) }); } catch (e) { throw fail(e.code || 'ERROR', e.message); }
    });
    return out;
  }
  propose(writes, target, { message = null, rejected = [], rounds = 1 } = {}) {
    const ws = this.ws, ops = writes.map((c) => ({ name: c.name, args: c.arguments || {} })), id = 'px.' + ++this.seq;
    const p = { id, ops, target, basis: revisions(ws), message, rejected, rounds, fixture: this.provider.fixture || null, createdAt: ws.now(), ok: false, error: null, delta: null, scope: { ok: true, reasons: [] }, summary: '' };
    if (ops.length > MAX_OPS) { p.error = { code: 'TOO_MANY_OPERATIONS', message: `A proposal holds at most ${MAX_OPS} operations; this one has ${ops.length}.` }; p.summary = p.error.message; return p; }
    if (rejected.length) { p.error = { code: rejected[0].code, message: `The answer used ${rejected.map((c) => c.name || 'an unnamed tool').join(', ')}, which ${rejected.length === 1 ? 'is' : 'are'} not available here. Nothing of it can be applied.` }; p.summary = p.error.message; return p; }
    const before = this._snapshot(); let after = null;
    try { after = ws.transaction('dry run', () => { this._runOps(ops, target.step); return this._snapshot(); }, { commit: false }); }
    catch (e) { p.error = { code: e.code || 'ERROR', message: `${ops.length > 1 && e.opIndex != null ? `Operation ${e.opIndex + 1} of ${ops.length} (${e.op}): ` : ''}${e.message}`, opIndex: e.opIndex ?? null }; p.summary = `Not valid: ${p.error.message}`; return p; }
    p.delta = this._delta(before, after); p.scope = this._scope(p.delta, target); p.ok = !p.delta.empty;
    if (p.delta.empty) p.error = { code: 'NO_CHANGE', message: 'The proposal would change nothing.' };
    p.summary = p.ok ? p.delta.text : p.error.message; return p;
  }
  _delta(a, b) {
    const added = [], removed = [], changed = [], ex = [], pr = [];
    for (const [id, x] of b.beds) { const o = a.beds.get(id); if (!o) { added.push(x); pr.push(x.mp); } else if (o.revision !== x.revision) { changed.push({ ...x, beforeM2: o.areaM2, deltaM2: r2(x.areaM2 - o.areaM2) }); ex.push(o.mp); pr.push(x.mp); } }
    for (const [id, o] of a.beds) if (!b.beds.has(id)) { removed.push(o); ex.push(o.mp); }
    const recs = [...b.records.values()].filter((r) => !a.records.has(r.id)), fields = [...b.fields].filter(([id]) => !a.fields.has(id)).map(([, label]) => label);
    const existing = ex.length ? union(...ex) : [], proposed = pr.length ? union(...pr) : [], strip = ({ mp, ...x }) => x;
    const parts = [];
    if (added.length) parts.push(`${plural(added.length, 'new bed')} · ${r2(added.reduce((s, x) => s + x.areaM2, 0))} m²`);
    for (const c of changed) parts.push(`${c.name} ${c.deltaM2 >= 0 ? '+' : '−'}${Math.abs(c.deltaM2)} m²`);
    if (removed.length) parts.push(`${removed.map((x) => x.name).join(', ')} removed`);
    if (fields.length) parts.push(`new field ${fields.join(', ')}`);
    for (const r of recs) parts.push(`${Object.entries(r.values).map(([k, v]) => `${k.replace(/^soilCharacteristics\.|^custom\.fld\./, '').replace(/^soil/, '').toLowerCase()} ${v}`).join(', ')} on ${r.cells} cells`);
    return { beds: { added: added.map(strip), removed: removed.map(strip), changed: changed.map(strip) }, bedsAreaDeltaM2: r2(b.bedsAreaM2 - a.bedsAreaM2), records: recs.map(strip), fields, classes: { before: a.classCount, after: b.classCount },
      geometry: { existing, proposed, added: proposed.length ? difference(proposed, existing) : [], removed: existing.length ? difference(existing, proposed) : [], records: recs.map((r) => r.mp) },
      objects: added.length + removed.length + changed.length + recs.length + fields.length, empty: !(added.length + removed.length + changed.length + recs.length + fields.length), text: parts.join(' · ') };
  }
  // a proposal must stay inside what was asked about: the lawns in focus and, when a bed was the subject, that bed
  _scope(delta, target) {
    const ws = this.ws, reasons = [], ids = target.scope.ids, names = (list) => ws.describeIds(ws.lawnIds(list));
    const bedRef = target.refs.find((r) => r.kind === 'bed' || r.kind === 'zone'), bedId = bedRef ? (bedRef.kind === 'bed' ? bedRef.id : bedRef.bedId) : null;
    if (ids) { const out = new Set(); for (const b of [...delta.beds.added, ...delta.beds.changed, ...delta.beds.removed]) for (const f of b.frameworkIds) if (!ids.includes(f)) out.add(f); for (const r of delta.records) for (const f of r.ids || []) if (!ids.includes(f)) out.add(f); if (out.size) reasons.push(`it reaches ${names([...out])}, outside ${target.scope.label}`); }
    if (bedId) { const other = [...delta.beds.changed, ...delta.beds.removed].filter((b) => b.bedId !== bedId); if (other.length) reasons.push(`it also changes ${other.map((b) => b.name).join(', ')}, which ${other.length === 1 ? 'was' : 'were'} not selected`); }
    if (target.step === 'conditions' && !ids && delta.records.some((r) => !r.ids)) { /* a drawn area on the whole site: nothing to compare against */ }
    return { ok: !reasons.length, reasons };
  }
  // what a proposal says about itself, without geometry (history, tests, a refine request)
  describe(p) { return { id: p.id, ok: p.ok, error: p.error, operations: p.ops.map((o) => o.name), summary: p.summary, delta: p.delta ? { beds: p.delta.beds, bedsAreaDeltaM2: p.delta.bedsAreaDeltaM2, records: p.delta.records, fields: p.delta.fields, classes: p.delta.classes, objects: p.delta.objects } : null, scope: p.scope, target: targetLabel(p.target), fixture: p.fixture, rounds: p.rounds }; }

  // The design or the selection moved on: a waiting proposal is dropped, never re-aimed. Called by the interface after every change.
  contextChanged() {
    const p = this.proposal; if (!p || this.phase !== 'proposal' || this._applying) return null;
    let why = null; if (!sameTarget(p.target, this.target())) why = 'the selection changed'; else { const st = this._stale(p); if (st.length) why = st[0]; }
    if (!why) return null;
    this.proposal = null; this._go(why === 'the selection changed' ? 'TARGET_CHANGED' : 'STALE'); this.note('discarded', `Proposal dropped: ${why}. Nothing was changed.`, { proposalId: p.id, reason: why }); this.onChange('STALE'); return why;
  }
  _stale(p) { const now = revisions(this.ws), was = p.basis, out = staleReasons(p.target, this.ws); for (const k of ['rule', 'scenario', 'fields', 'workArea']) if (now[k] !== was[k] && !out.length) out.push('the design changed'); if (JSON.stringify(now.beds) !== JSON.stringify(was.beds) && !out.length) out.push('the beds changed'); return out; }

  // The user's Apply: all operations or none, one undo step.
  apply({ allowScope = false } = {}) {
    const p = this.proposal; if (!p || this.phase !== 'proposal') throw new AiError('NO_PROPOSAL', 'There is no proposal to apply.');
    if (!p.ok) throw new AiError('INVALID_PROPOSAL', p.error ? p.error.message : 'This proposal is not valid.');
    if (!sameTarget(p.target, this.target())) { this.contextChanged(); throw new AiError('TARGET_CHANGED', 'The selection is no longer what this proposal was made for. It was dropped; nothing was changed.'); }
    const st = this._stale(p); if (st.length) { this.contextChanged(); throw new AiError('STALE_PROPOSAL', `The design changed since this proposal was made (${st[0]}). It was dropped; nothing was changed.`); }
    if (!p.scope.ok && !allowScope) throw new AiError('SCOPE_MISMATCH', `This proposal goes beyond what was selected: ${p.scope.reasons.join('; ')}.`);
    const label = `${p.fixture ? 'fixture proposal' : 'proposal'}: ${p.summary}`; let steps;
    this._applying = true;                                                                // the interface repaints when the transaction commits; the proposal being applied is not stale
    try { steps = this.ws.transaction(label, () => this._runOps(p.ops, p.target.step), { commit: true }); }
    catch (e) { this._applying = false; this.lastError = { code: 'ATOMIC_FAILED', message: `Nothing was changed: ${e.message}` }; this.proposal = null; this._go('FAIL'); this.note('error', this.lastError.message, { proposalId: p.id }); this.onChange('FAIL'); const x = new AiError('ATOMIC_FAILED', this.lastError.message); x.cause = e; throw x; }
    this._applying = false; this.proposal = null; this.lastApplied = { id: p.id, label, summary: p.summary, operations: steps.length, beds: [...p.delta.beds.added, ...p.delta.beds.changed].map((b) => b.bedId) };
    this._go('APPLY'); this.note('applied', p.summary, { proposalId: p.id, operations: steps.length, fixture: p.fixture }); this.onChange('APPLY'); return this.lastApplied;
  }
  discard() { const p = this.proposal; if (!p) return false; this.proposal = null; this._go('DISCARD'); this.note('discarded', 'Proposal discarded. Nothing was changed.', { proposalId: p.id }); this.onChange('DISCARD'); return true; }
}
