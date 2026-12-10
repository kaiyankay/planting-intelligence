// Phase 02.2 tests of the contextual workspace, run in a browser on the real Main Mall data (site data 1.1). OFFLINE:
// nothing here contacts a model or any other host. Where a "reply" is needed it comes from a scripted transport defined in
// this file or in fixtures/assistant22-turns.json: written by hand, labelled, NOT model output. The interface itself is
// tested with real input by tools/phase02_2/e2e.py. The Phase 02 and 02.1 tests are unchanged and still run.
//
// Gates: X1 shared context · X2 guidance registry · X3 command-bar states · X4 provider gate (zero requests) ·
//        X5 proposal session (bounded loop, atomic apply, stale, scope, permissions) · X6 reading tools ·
//        X7 transactions · X8 Spatial Design output · X9 zones · X10 server allowlist in step with the page · X11 source hygiene
import { SiteModel } from '../src/site/model.js';
import { DesignWorkspace, DESIGN_SCHEMA_VERSION } from '../src/design/workspace.js';
import { AssistantTools, COMMON_TOOLS, CONDITION_TOOLS, BED_TOOLS } from '../src/design/assistant.js';
import { buildTarget, targetKey, sameTarget, chips, staleReasons, fieldCatalog, STEP_PERMISSIONS, revisions } from '../src/design/context.js';
import { guidance } from '../src/design/suggest.js';
import { AI_TABLE, AI_PHASES, NEEDS_LIVE, nextAi, barState } from '../src/design/aistate.js';
import { ClaudeProvider, providerForPage } from '../src/design/provider.js';
import { AssistantSession, MAX_ROUNDS, MAX_OPS } from '../src/design/session.js';
import { spatialDesignOutput, summarize, validateOutput, changedSince, SPATIAL_SCHEMA, INVALIDATION } from '../src/design/contract.js';
import { toMP, areaMP } from '../src/design/geomops.js';

const results = [];
const T = (gate, name, fn) => { const t0 = performance.now(); try { const d = fn(); results.push({ gate, name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d), ms: Math.round(performance.now() - t0) }); } catch (e) { results.push({ gate, name, ok: false, detail: String(e.message || e), ms: Math.round(performance.now() - t0) }); } };
const TA = async (gate, name, fn) => { const t0 = performance.now(); try { await fn(); results.push({ gate, name, ok: true, detail: '', ms: Math.round(performance.now() - t0) }); } catch (e) { results.push({ gate, name, ok: false, detail: String(e.message || e), ms: Math.round(performance.now() - t0) }); } };
const near = (a, b, tol, what = '') => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${what} expected ${b} +/- ${tol}, got ${a}`); };
const eq = (a, b, what = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };
const throws = (fn, code, what = '') => { try { fn(); } catch (e) { if (code && e.code !== code) throw new Error(`${what} expected error ${code}, got ${e.code}: ${e.message}`); return e; } throw new Error(what + ' expected an error' + (code ? ' ' + code : '')); };
const rejects = async (p, code, what = '') => { try { await p; } catch (e) { if (code && e.code !== code) throw new Error(`${what} expected error ${code}, got ${e.code}: ${e.message}`); return e; } throw new Error(what + ' expected an error' + (code ? ' ' + code : '')); };
const mem = () => { const m = new Map(); let writes = 0; return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { writes++; m.set(k, String(v)); }, removeItem: (k) => m.delete(k), get writes() { return writes; } }; };
const REC = {};

// every network call of this page is counted: the tests assert that none goes anywhere but this server's static files
const NET = { calls: [] }, realFetch = window.fetch.bind(window);
window.fetch = (u, o) => { NET.calls.push({ url: String(u), method: (o && o.method) || 'GET' }); return realFetch(u, o); };

const M = await SiteModel.load('../data/main-mall/v1.1/');
const FX = await (await fetch('fixtures/assistant22-turns.json')).json(), DEMO = await (await fetch('../docs/phase-02-1/demo/main-mall-demo-context.json')).json();
// the class numbers of the default rule are registered when the cells are first classed: done here, so that a snapshot taken by a test compares designs, not that bookkeeping
const fresh = (opts = {}) => { const w = new DesignWorkspace(M, { today: '2026-11-29', clock: () => '2026-11-29T12:00:00Z', scheme: 'habitat', ...opts }); w.getClassLegend('all'); return w; };
const uvRing = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => M.xy(u, v));
const uvGeom = (u0, v0, u1, v1) => { const r = uvRing(u0, v0, u1, v1); return { type: 'Polygon', coordinates: [[...r, r[0]]] }; };
const bedAt = (w, u0, v0, u1, v1, o = {}) => { const P = w.tools.preview({ type: 'createBed', ring: uvRing(u0, v0, u1, v1), ...o }); return P.errors.length ? P : w.tools.commit(P.id).beds[0]; };
const mid = (id) => { let a = 1e9, b = -1e9; for (const q of M.byId.get(id).geometry.coordinates[0]) { const u = M.uv(q[0], q[1])[0]; a = Math.min(a, u); b = Math.max(b, u); } return (a + b) / 2; };
const L04 = mid('cp.mm.04'), L06 = mid('cp.mm.06'), EV = { kind: 'observation', date: '2026-11-20' };
const lawn = (w, name) => w.lawns.find((l) => l.name === name);
// a scripted transport: replies in order, the last one repeated; every body it was given is kept. NOT a model.
const script = (replies) => { const log = []; const fn = async (body) => { log.push(JSON.parse(JSON.stringify(body))); return JSON.parse(JSON.stringify(replies[Math.min(log.length - 1, replies.length - 1)])); }; fn.log = log; return fn; };
const call = (id, name, args) => ({ id, name, arguments: args });
const use = (...calls) => ({ stop: 'tool_use', toolCalls: calls, message: null });
// a workspace with a session wired to a fixture provider; `at` is the interface state the context is built from
const rig = (at, replies, w = fresh()) => { const A = new AssistantTools(w, { ui: () => ({ step: at.step, focusIds: at.selIds || [], activeBedId: at.bedId || null }) }), p = new ClaudeProvider({ allowFixture: true }), tr = replies ? script(replies) : null; if (tr) p.attachFixture('unit-test', tr); let changes = 0;
  const s = new AssistantSession({ ws: w, tools: A, provider: p, target: () => buildTarget(w, at), ui: () => ({ step: at.step, focusIds: at.selIds || [], activeBedId: at.bedId || null }), onChange: () => { changes++; } }); return { w, A, p, s, tr, at, changes: () => changes }; };
const fill = (o, map) => JSON.parse(JSON.stringify(o), (k, v) => (typeof v === 'string' && v in map ? map[v] : v));

// ================================================================ X1 shared context
T('X1', 'the target names step, scope and what was clicked in stable references; the selection is a focus and grants no write', () => {
  const w = fresh(), l6 = lawn(w, 'Lawn 06'), t0 = buildTarget(w, { step: 'site' }), t1 = buildTarget(w, { step: 'conditions', selIds: l6.ids, fieldId: 'soilMoisture' });
  eq([t0.step, t0.stage, t0.scope.kind, t0.scope.label, t0.refs, t0.permissions.writes], ['site', 'site', 'site', 'Whole site', [], []], 'Site Setup is read only');
  eq([t1.stage, t1.scope.kind, t1.scope.label, t1.scope.lawnIds, t1.refs.map((r) => [r.kind, r.id, r.label])], ['spatial', 'lawns', 'Lawn 06', [l6.lawnId], [['field', 'soilMoisture', 'Soil moisture']]]); near(t1.scope.areaM2, l6.areaM2, 0.01);
  eq(t1.permissions.writes, ['conditionRecord', 'field']); eq(buildTarget(w, { step: 'beds' }).permissions.writes, ['bed']); eq(Object.keys(STEP_PERMISSIONS), ['site', 'conditions', 'beds', 'mix']); eq(STEP_PERMISSIONS.mix.writes, [], 'Phase 03.2: stage 03 is a step of the workflow and writes nothing of the spatial design');   // expectation changed in Phase 03.2 (was three steps)
  eq(chips(t1).map((c) => [c.kind, c.label, c.removable]), [['scope', 'Lawn 06', true], ['field', 'Soil moisture', true]]); eq(chips(t0)[0].removable, false, 'the whole site cannot be removed'); eq(chips(buildTarget(w, { step: 'conditions', fieldId: 'soilPH' })).map((c) => c.kind), ['field'], 'no "Whole site" chip beside a named thing');
  eq(buildTarget(w, { step: 'conditions', fieldId: 'no.such.field' }).refs, [], 'an unknown field is not a reference'); eq(buildTarget(w, { step: 'beds', fieldId: 'soilMoisture' }).refs, [], 'a field is a reference of Conditions only');
  yes(fieldCatalog(w).filter((f) => f.origin === 'model').every((f) => !f.editable) && fieldCatalog(w).filter((f) => f.origin === 'soil').length === 5, 'model fields are read only; five soil inputs');
});
T('X1', 'identity and staleness: the key ignores versions; a bed edit, a new record, a rule change and a deleted bed are each told', () => {
  const w = fresh(), b = bedAt(w, L04 - 4, -2, L04 + 4, 2), at = { step: 'beds', selIds: ['cp.mm.04'], bedId: b.bedId }, t = buildTarget(w, at);
  eq(t.key, `beds|cp.mm.04|bed:${b.bedId}`); eq(targetKey(t), t.key); eq(staleReasons(t, w), []);
  w.tools.commit(w.tools.preview({ type: 'buffer', bedId: b.bedId, distanceM: 0.25 }).id); const t2 = buildTarget(w, at); yes(sameTarget(t, t2), 'same subject after an edit'); yes(staleReasons(t, w).some((s) => s.includes('was changed')), 'the edit is told');
  yes(!sameTarget(t, buildTarget(w, { ...at, selIds: ['cp.mm.05'] })) && !sameTarget(t, buildTarget(w, { ...at, bedId: null })), 'another lawn or no bed is another subject');
  const c = buildTarget(w, { step: 'conditions', selIds: ['cp.mm.06'], classId: '03' }); eq(c.refs.map((r) => [r.kind, r.classId]), [['class', '03']]); yes(c.refs[0].classKey.endsWith('@' + w.ruleVersion), 'a class reference carries the rule version');
  w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: EV, extentIds: ['cp.mm.06'] }); yes(staleReasons(c, w).length >= 1, 'a new record makes a conditions target stale'); w.undo();
  w.setScheme('light'); yes(staleReasons(c, w).includes('the classification changed'), 'rule change'); w.setScheme('habitat'); eq(staleReasons(c, w), [], 'back to the same rule: current again');
  w.tools.remove(b.bedId); yes(staleReasons(t2, w).some((s) => s.includes('no longer exists')), 'deleted bed'); eq(buildTarget(w, at).refs, [], 'a deleted bed is no reference');
  const r0 = revisions(w); w.transaction('dry', () => { bedAt(w, L06 - 3, -2, L06 + 3, 2); }, { commit: false }); eq(revisions(w), r0, 'revisions survive a dry run');
});

// ================================================================ X2 guidance registry
T('X2', 'guidance follows the target and offers only what the tools of the step can do; "I don\'t know" is an action, not a draft', () => {
  const w = fresh(), l6 = lawn(w, 'Lawn 06'), A = new AssistantTools(w), caps = (step, o = {}) => ({ tools: new Set(A.list(step).map((t) => t.name)), beds: w.beds.length, ...o });
  const g = (at, o) => guidance(w, buildTarget(w, at), caps(at.step, o));
  const f = g({ step: 'conditions', selIds: l6.ids, fieldId: 'soilMoisture' }); eq(f.suggestions.map((s) => [s.kind, s.label]), [['draft', 'Describe seasonal moisture'], ['draft', 'Note what you observed'], ['dismiss', 'I don’t know']]); yes(f.suggestions[0].draft.includes('Lawn 06') && f.question.endsWith('?'), 'the draft names the scope; one question'); eq(f.manual.map((m) => [m.id, m.fieldId]), [['manualField', 'soilMoisture']]);
  eq(g({ step: 'conditions', selIds: l6.ids, fieldId: 'soilPH' }).suggestions[0].label, 'Enter measured pH');
  const m = g({ step: 'conditions', fieldId: 'sunExposure' }); eq([m.suggestions.length, m.manual.length], [0, 0], 'a model field offers no edit'); yes(/cannot be edited/.test(m.question), 'and says so');
  const none = guidance(w, buildTarget(w, { step: 'conditions', fieldId: 'soilMoisture' }), { tools: new Set(['getContext']), beds: 0 }); eq(none.suggestions.map((s) => s.kind), ['dismiss'], 'without the record tool no draft is suggested');
  eq(g({ step: 'beds', selIds: l6.ids }).suggestions.map((s) => s.label), ['Create an edge planting strip', 'Keep the center open', 'Use the whole lawn']);
  const b = bedAt(w, L04 - 4, -2, L04 + 4, 2), gb = g({ step: 'beds', bedId: b.bedId }); eq(gb.suggestions.map((s) => s.label), ['Widen this bed', 'Refine boundary', 'Split it in two']); yes(gb.suggestions.every((s) => s.draft.includes(b.name)), 'drafts name the bed'); eq(gb.manual.map((x) => x.id), ['editBed', 'offsetBed']);
  const all = [f, m, gb, g({ step: 'beds' }), g({ step: 'site' }), g({ step: 'conditions' })].flatMap((x) => x.suggestions.map((s) => s.label + ' ' + (s.draft || ''))).join(' | '); yes(!/all beds|every bed|both beds|merge/i.test(all), 'nothing is offered for several beds at once: there is no multi-bed selection');
  const z = g({ step: 'beds', bedId: b.bedId, zone: { bedId: b.bedId, classId: w.getBedOverlay(b.bedId, { fragments: false }).byClass[0].classId } }); eq(z.suggestions.map((s) => s.label), ['Make this zone its own bed', 'Remove this zone from the bed']);
  const zc = guidance(w, buildTarget(w, { step: 'beds', classId: '03' }), { tools: new Set(A.list('beds').map((t) => t.name).filter((n) => n !== 'readClassRegion')), beds: 1 }); eq(zc.suggestions.length, 0, '"Create a bed from this class" needs the extraction tool'); eq(g({ step: 'beds', classId: '03' }).suggestions.map((s) => s.label), ['Create a bed from this class']);
  eq(g({ step: 'site' }).manual.map((x) => x.id), ['openSpatial']); eq(g({ step: 'beds', bedId: b.bedId }, { proposal: true }).suggestions, [], 'while a proposal waits nothing else is suggested');
  yes([f, m, gb, z].every((x) => x.suggestions.length <= 3), 'at most three'); REC.guidance = { field: f.question, bed: gb.question };
});

// ================================================================ X3 states of the command bar
T('X3', 'state table: typing stays local; sending and refining need a live connection; a proposal ends applied or discarded; context change drops it', () => {
  eq(AI_PHASES, Object.keys(AI_TABLE)); eq(NEEDS_LIVE, ['SEND', 'REFINE']);
  eq([nextAi('idle', 'TYPE').phase, nextAi('composing', 'TYPE').phase, nextAi('composing', 'CLEAR').phase], ['composing', 'composing', 'idle']);
  for (const ph of AI_PHASES) for (const ev of ['TYPE', 'CLEAR', 'SELECT', 'NAVIGATE', 'LOAD', 'SUGGEST', 'FOCUS_REF']) yes(!['sending', 'toolQuery', 'refining'].includes(nextAi(ph, ev, { live: true }).phase) || ['sending', 'toolQuery', 'refining'].includes(ph), `${ev} in ${ph} starts no request`);
  eq(nextAi('composing', 'SEND', { live: false }), { phase: 'composing', changed: false, refused: 'AI_DISABLED' }); eq(nextAi('proposal', 'REFINE', { live: false }).refused, 'AI_DISABLED'); eq(nextAi('composing', 'SEND', { live: true }).phase, 'sending');
  eq(['TOOL_CALLS', 'TOOL_RESULTS', 'PROPOSAL', 'APPLY'].reduce((p, e) => nextAi(p, e, { live: true }).phase, 'sending'), 'applied'); eq([nextAi('proposal', 'DISCARD').phase, nextAi('proposal', 'STALE').phase, nextAi('proposal', 'TARGET_CHANGED').phase, nextAi('sending', 'FAIL').phase], ['discarded', 'discarded', 'discarded', 'error']);
  eq([barState('idle', false), barState('composing', false), barState('idle', true), barState('proposal', false)], ['offline', 'composing', 'idle', 'proposal']);
});

// ================================================================ X4 the provider gate: zero requests while not live
await TA('X4', 'offline: send is refused before any I/O, on a static host and with a local server that is switched off, a key present or not; health is the only thing ever asked', async () => {
  const spy = () => { const calls = []; const f = async (url, o) => { calls.push({ url, method: (o && o.method) || 'GET' }); return f.reply(url, o); }; f.calls = calls; return f; };
  const stat = new ClaudeProvider({}); eq([stat.state, stat.live, stat.backend, stat.describe().label, stat.describe().short], ['offline', false, 'none', 'AI not enabled', 'Offline setup']); eq(await stat.probe(), null, 'a static page probes nothing'); eq(stat.probes, 0);
  await rejects(stat.send({ step: 'beds', text: 'x' }), 'AI_DISABLED'); eq(stat.requests, 0);
  const health = (h) => { const f = spy(); f.reply = async (url) => (url.endsWith('/health') ? { ok: true, json: async () => ({ service: 'planting-intelligence-ai', ...h }) } : { ok: true, json: async () => ({ stop: 'end', toolCalls: [], message: 'this must never be reached while offline' }) }); return f; };
  for (const h of [{ status: 'offline', liveEnabled: false, keyPresent: false }, { status: 'offline', liveEnabled: false, keyPresent: true }, { status: 'misconfigured', liveEnabled: true, keyPresent: false, reason: 'no key' }, { status: 'ready', liveEnabled: false, keyPresent: true }, { status: 'ready', liveEnabled: 'true', keyPresent: true }]) {
    const f = health(h), p = new ClaudeProvider({ base: 'api/ai', fetchImpl: f }); await p.probe(); eq([p.live, p.state], [false, 'offline'], JSON.stringify(h)); await rejects(p.send({ step: 'beds', text: 'x' }), 'AI_DISABLED'); eq([f.calls.map((c) => c.method + ' ' + c.url), p.requests], [['GET api/ai/health'], 0], 'only the health report was read: ' + JSON.stringify(h)); yes(!JSON.stringify(p.describe()).includes('sk-'), 'no key material in the description'); }
  const down = spy(); down.reply = async () => ({ ok: false, status: 404, json: async () => ({}) }); const pd = new ClaudeProvider({ base: 'api/ai', fetchImpl: down }); eq(await pd.probe(), null); eq(pd.live, false); const boom = spy(); boom.reply = async () => { throw new Error('refused'); }; const pb = new ClaudeProvider({ base: 'api/ai', fetchImpl: boom }); eq(await pb.probe(), null, 'a failing probe is not an error state'); eq(pb.state, 'offline');
  const other = spy(); other.reply = async () => ({ ok: true, json: async () => ({ service: 'something-else', liveEnabled: true, status: 'ready' }) }); const po = new ClaudeProvider({ base: 'api/ai', fetchImpl: other }); await po.probe(); eq(po.live, false, 'a reply that is not this project\'s server is ignored');
  // the later, explicitly activated state, simulated with a stand-in for the LOCAL server (no provider anywhere): the page still never names model, tools or key
  const on = health({ status: 'ready', liveEnabled: true, keyPresent: true, model: 'configured-on-the-server' }), pl = new ClaudeProvider({ base: 'api/ai', fetchImpl: on }); await pl.probe(); eq([pl.live, pl.state], [true, 'ready']);
  for (const k of ['model', 'tools', 'system', 'max_tokens', 'apiKey']) await rejects(pl.send({ step: 'beds', text: 'x', [k]: 'y' }), 'FIELD_NOT_ALLOWED', k); eq(on.calls.filter((c) => c.method === 'POST').length, 0, 'a forbidden field is stopped before the request');
  const r = await pl.send({ sessionId: 's', turnId: 't', step: 'beds', text: 'x', context: {} }); eq([r.stop, on.calls[on.calls.length - 1].method + ' ' + on.calls[on.calls.length - 1].url, pl.requests], ['end', 'POST api/ai/turn', 1]);
  throws(() => new ClaudeProvider({}).attachFixture('x', async () => ({})), 'FIXTURE_NOT_ALLOWED', 'a fixture cannot be attached outside the harness');
  const pg = providerForPage({ hostname: 'kaiyankay.github.io' }, new URLSearchParams('harness=fixture')); eq([pg.base, pg.allowFixture], [null, false], 'the public preview: no server address, no harness'); const pl2 = providerForPage({ hostname: '127.0.0.1' }, new URLSearchParams('')); eq([pl2.base, pl2.allowFixture], ['api/ai', false]); eq(providerForPage({ hostname: '127.0.0.1' }, new URLSearchParams('harness=fixture')).allowFixture, true);
});
await TA('X4', 'a session with the provider offline refuses to send: no request, no history entry, no proposal, the workspace untouched', async () => {
  const k = rig({ step: 'beds', selIds: ['cp.mm.06'] }, null), snap = k.w._snap(true); k.s.typed(true); eq(k.s.phase, 'composing');
  const e = await rejects(k.s.send('Create an edge planting strip'), 'AI_DISABLED'); yes(/Nothing was sent/.test(e.message), 'says so'); eq([k.s.phase, k.s.history.length, k.s.proposal, k.p.requests, k.w._snap(true) === snap, k.w.undoStack.length], ['composing', 0, null, 0, true, 0]);
});

// ================================================================ X5 the proposal session (scripted replies; not a model)
await TA('X5', 'conditions: a read round, then a record proposal. The preview writes nothing; Apply is one undo step; Undo takes it back', async () => {
  const w = fresh(), l6 = lawn(w, 'Lawn 06'), k = rig({ step: 'conditions', selIds: l6.ids, fieldId: 'soilMoisture' }, fill(FX.conditionsRecord.replies, { $LAWN06: l6.lawnId }), w), st = mem(); w.storage = st; const before = w._snap(true), heard = []; w.on((t) => heard.push(t));
  const p = await k.s.send(FX.conditionsRecord.request); eq([k.s.phase, p.ok, p.ops.map((o) => o.name), p.rounds, p.fixture, k.p.requests], ['proposal', true, ['proposeConditionRecord'], 2, 'unit-test', 2]);
  eq([k.tr.log.length, Object.keys(k.tr.log[0]).sort(), Object.keys(k.tr.log[1]).sort(), k.tr.log[1].toolResults.map((r) => [r.toolUseId, r.name, r.ok])], [2, ['context', 'sessionId', 'step', 'text', 'turnId'], ['sessionId', 'step', 'toolResults', 'turnId'], [['fx.1', 'readConditions', true]]], 'round 1 carries text and context; round 2 only the tool results');
  yes(!JSON.stringify(k.tr.log[0]).includes('"coordinates"') && JSON.stringify(k.tr.log[0]).length < 14000, 'the first request holds a summary, no geometry'); eq(k.tr.log[1].toolResults[0].content.conditions.soil.soilMoisture.knownFraction, 0, 'the read tool answered from the real design: unknown');
  eq([w._snap(true) === before, w.undoStack.length, w.scenario.records.length, heard, st.writes], [true, 0, 0, [], 0], 'the dry run left no trace: state, history, listeners, storage');
  eq([p.delta.records.length, p.delta.records[0].values, p.delta.records[0].cells > 300, p.scope.ok, p.delta.geometry.records.length], [1, { soilMoisture: 'wet' }, true, true, 1]); near(p.delta.records[0].areaM2, l6.areaM2, 2);
  const r = k.s.apply(); eq([k.s.phase, r.operations, w.scenario.records.length, w.scenario.records[0].origin, w.undoStack.length, heard], ['applied', 1, 1, 'assistant', 1, ['transaction']], 'one step, one event'); yes(w.undoStack[0].label.startsWith('fixture proposal:'), 'the undo entry says it came from a fixture');
  yes(w.getClassLegend(l6.ids).classes.some((c) => c.present && c.label.includes('Wet')), 'the classes follow by themselves'); w.undo(); eq([w._snap(true) === before, w.scenario.records.length], [true, 0], 'undo restores everything'); throws(() => k.s.apply(), 'NO_PROPOSAL');
  eq(k.s.history.map((e) => e.kind), ['user', 'tool', 'proposal', 'applied']);
});
await TA('X5', 'beds: several operations are one proposal, applied whole as one undo step; the dry run does not consume ids', async () => {
  const w = fresh(), k = rig({ step: 'beds' }, fill(FX.bedsTwoOps.replies, { $GEOM_L04: uvGeom(L04 - 4, -2, L04 + 4, 2) }), w), seq = w.bedSeq;
  const p = await k.s.send(FX.bedsTwoOps.request); eq([p.ok, p.ops.map((o) => o.name), p.delta.beds.added.length, p.delta.objects, w.beds.length, w.bedSeq, w.undoStack.length], [true, ['edgeBand', 'createBed'], 2, 2, 0, seq, 0]);
  near(p.delta.bedsAreaDeltaM2, p.delta.beds.added.reduce((a, b) => a + b.areaM2, 0), 0.02); near(areaMP(p.delta.geometry.added), p.delta.bedsAreaDeltaM2, 0.05, 'the drawn "added" area is the area delta'); eq(areaMP(p.delta.geometry.removed), 0);
  const ids = p.delta.beds.added.map((b) => b.bedId), r = k.s.apply(); eq([r.operations, w.beds.map((b) => b.bedId), w.undoStack.length], [2, ids, 1], 'the applied beds are the previewed beds, in one step'); w.undo(); eq([w.beds.length, w.bedSeq], [0, seq]);
  w.redo(); eq(w.beds.length, 2, 'redo brings both back'); const o = w.getBedOverlay(w.beds[0].bedId, { fragments: false }); yes(o.closure.closed && o.classCount >= 1, 'zones exist for an applied bed without any further step');
});
await TA('X5', 'atomic: when one operation of several is invalid nothing is proposed as applicable and nothing is written; overlap and too many operations likewise', async () => {
  const w = fresh(), b0 = bedAt(w, L04 - 4, -2, L04 + 4, 2), snap = w._snap(true), k = rig({ step: 'beds' }, [use(call('a', 'edgeBand', { frameworkId: 'cp.mm.06', sides: 'left', widthM: 2 }), call('b', 'buffer', { bedId: 'bed.999', distanceM: 0.5 }))], w);
  const p = await k.s.send('x'); eq([p.ok, p.error.opIndex, /Operation 2 of 2 \(buffer\)/.test(p.error.message), w._snap(true) === snap, w.undoStack.length, w.beds.length], [false, 1, true, true, 1, 1], 'the valid first operation was rolled back with the invalid second'); throws(() => k.s.apply(), 'INVALID_PROPOSAL'); eq(w._snap(true), snap); k.s.discard();
  const k2 = rig({ step: 'beds' }, [use(call('a', 'createBed', { geometry: uvGeom(L04 - 2, -1, L04 + 6, 3) }))], w), p2 = await k2.s.send('x'); eq([p2.ok, p2.error.code, /overlaps/.test(p2.error.message), w._snap(true) === snap], [false, 'OVERLAP', true, true], 'an overlap with an existing bed is not applied silently');
  const many = Array.from({ length: MAX_OPS + 1 }, (_, i) => call('m' + i, 'simplify', { bedId: b0.bedId, toleranceM: 0.1 })), k3 = rig({ step: 'beds' }, [use(...many)], w), p3 = await k3.s.send('x'); eq([p3.ok, p3.error.code, w._snap(true) === snap], [false, 'TOO_MANY_OPERATIONS', true]);
  const k4 = rig({ step: 'beds' }, [use(call('a', 'clip', { bedId: b0.bedId, extentIds: ['cp.mm.04'] }))], w), p4 = await k4.s.send('x'); eq([p4.ok, p4.error && p4.error.code, w._snap(true) === snap], [false, 'NO_CHANGE', true], 'an operation that would change nothing is not a proposal');
});
await TA('X5', 'stale and re-aimed proposals are dropped, never redirected: a hand edit, a new record, a changed selection; a used proposal cannot be applied twice', async () => {
  const w = fresh(), b = bedAt(w, L04 - 4, -2, L04 + 4, 2), at = { step: 'beds', selIds: ['cp.mm.04'], bedId: b.bedId }, grow = [use(call('a', 'buffer', { bedId: b.bedId, distanceM: 0.5 }))];
  let k = rig(at, grow, w), p = await k.s.send('Widen this bed'); eq([p.ok, p.delta.beds.changed.length, p.delta.beds.changed[0].deltaM2 > 0, p.scope.ok], [true, 1, true, true]);
  w.tools.commit(w.tools.preview({ type: 'buffer', bedId: b.bedId, distanceM: -0.2 }).id); const a0 = w.beds[0].areaM2; const e = throws(() => k.s.apply(), 'STALE_PROPOSAL'); yes(/dropped; nothing was changed/.test(e.message), 'says what happened'); eq([k.s.phase, k.s.proposal, w.beds[0].areaM2], ['discarded', null, a0]);
  k = rig(at, grow, w); await k.s.send('Widen this bed'); w.applyRecord({ values: { soilMoisture: 'dry' }, evidence: EV, extentIds: ['cp.mm.04'] }); eq(k.s.contextChanged(), 'the condition records changed'); eq([k.s.phase, k.s.proposal], ['discarded', null]); w.undo();
  k = rig(at, grow, w); await k.s.send('Widen this bed'); at.selIds = ['cp.mm.05']; eq(k.s.contextChanged(), 'the selection changed'); eq(k.s.history[k.s.history.length - 1].kind, 'discarded'); at.selIds = ['cp.mm.04'];
  k = rig(at, grow, w); await k.s.send('Widen this bed'); at.bedId = null; throws(() => k.s.apply(), 'TARGET_CHANGED'); eq(w.beds[0].areaM2, a0, 'nothing was written for another target'); at.bedId = b.bedId;
  k = rig(at, grow, w); await k.s.send('Widen this bed'); eq(k.s.contextChanged(), null, 'unchanged context: the proposal stays'); const r = k.s.apply(); yes(r.operations === 1 && w.beds[0].areaM2 > a0, 'applied'); throws(() => k.s.apply(), 'NO_PROPOSAL', 'a proposal is used once');
});
await TA('X5', 'scope: a proposal that reaches outside the lawns in focus, or changes a bed that was not the subject, needs the user\'s explicit word', async () => {
  const w = fresh(), b = bedAt(w, L04 - 4, -2, L04 + 4, 2), other = bedAt(w, L06 - 3, -2, L06 + 3, 2);
  let k = rig({ step: 'beds', selIds: ['cp.mm.06'] }, [use(call('a', 'buffer', { bedId: b.bedId, distanceM: 0.5 }))], w), p = await k.s.send('x'); eq([p.ok, p.scope.ok], [true, false]); yes(/Lawn 04/.test(p.scope.reasons[0]) && /outside Lawn 06/.test(p.scope.reasons[0]), p.scope.reasons[0]);
  const a0 = w.beds[0].areaM2; throws(() => k.s.apply(), 'SCOPE_MISMATCH'); eq([k.s.phase, w.beds[0].areaM2, !!k.s.proposal], ['proposal', a0, true], 'refused, and still there to decide'); k.s.apply({ allowScope: true }); yes(w.beds[0].areaM2 > a0, 'applied after the explicit word'); w.undo();
  k = rig({ step: 'beds', bedId: b.bedId }, [use(call('a', 'buffer', { bedId: other.bedId, distanceM: 0.3 }))], w); p = await k.s.send('x'); yes(!p.scope.ok && /not selected/.test(p.scope.reasons[0]), 'another bed than the subject');
  const l4 = lawn(w, 'Lawn 04'); k = rig({ step: 'conditions', selIds: ['cp.mm.06'] }, [use(call('a', 'proposeConditionRecord', { values: { soilPH: 6.2 }, evidence: { kind: 'measurement', date: '2026-11-20', method: 'lab' }, extentIds: [l4.lawnId] }))], w); p = await k.s.send('x'); eq([p.ok, p.scope.ok], [true, false], 'a record for another lawn than the one in focus');
});
await TA('X5', 'permissions and untrusted input: Site Setup writes nothing; a tool of another step, an unknown tool and bad arguments are refused; a pH of 19 is an error, not a guess', async () => {
  const w = fresh(), snap = w._snap(true);
  const end = { stop: 'end', toolCalls: [], message: 'fixture: gave up' }, codes = (k) => k.tr.log[1].toolResults.map((r) => [r.name, r.ok, r.content.error.code]);
  // a call that is not allowed in the step is never run: it is answered as an error (the model may try again within the round limit) and yields no proposal
  let k = rig({ step: 'site' }, [use(call('a', 'wholePiece', { extentIds: ['cp.mm.06'] })), end], w), p = await k.s.send('x'); eq([p, codes(k), k.s.proposal, w._snap(true) === snap], [null, [['wholePiece', false, 'WRONG_STEP']], null, true], 'Site Setup'); eq(k.A.list('site').filter((t) => t.writes).length, 0, 'no writing tool is offered in Site Setup'); eq(k.A.kindOf('proposeConditionRecord', 'site'), 'WRONG_STEP'); throws(() => k.A.run('wholePiece', { extentIds: ['cp.mm.06'] }, { step: 'site' }), 'WRONG_STEP');
  k = rig({ step: 'conditions' }, [use(call('a', 'createBed', { geometry: uvGeom(L04 - 4, -2, L04 + 4, 2) })), end], w); p = await k.s.send('x'); eq([p, codes(k), w._snap(true) === snap], [null, [['createBed', false, 'WRONG_STEP']], true], 'a bed tool in Conditions');
  // mixed with a valid operation, the whole answer is unusable: nothing of it can be applied
  k = rig({ step: 'beds' }, [use(call('a', 'wholePiece', { extentIds: ['cp.mm.06'] }), call('b', 'defineField', { label: 'Wind', type: 'text' }), call('c', 'deleteEverything', {}))], w); p = await k.s.send('x'); eq([p.ok, p.error.code, w._snap(true) === snap], [false, 'WRONG_STEP', true]); yes(/defineField, deleteEverything/.test(p.error.message), p.error.message); throws(() => k.s.apply(), 'INVALID_PROPOSAL');
  k = rig({ step: 'beds' }, [use(call('a', 'buffer', { bedId: 'bed.001', distanceM: 0.5, andAlso: 'x' }))], w); p = await k.s.send('x'); eq([p.ok, p.error.code], [false, 'BAD_ARGUMENTS']);
  k = rig({ step: 'conditions' }, [use(call('a', 'proposeConditionRecord', { values: { soilPH: 19 }, evidence: EV, extentIds: ['all'] }))], w); p = await k.s.send('x'); eq([p.ok, p.error.code, w._snap(true) === snap], [false, 'OUT_OF_RANGE', true]);
  k = rig({ step: 'conditions' }, [use(call('a', 'proposeConditionRecord', { values: { soilMoisture: 'wet' }, evidence: { kind: 'measurement', date: '2026-11-20' }, extentIds: ['all'] }))], w); p = await k.s.send('x'); yes(!p.ok, 'a measurement without a method is refused: ' + p.error.code);
  k = rig({ step: 'beds' }, [use(call('r', 'readConditions', {}), call('q', 'nope', {})), { stop: 'end', toolCalls: [], message: 'done' }], w); eq(await k.s.send('x'), null); eq(k.tr.log[1].toolResults.map((r) => [r.name, r.ok, r.content.error.code]), [['readConditions', false, 'WRONG_STEP'], ['nope', false, 'NO_TOOL']], 'a refused read is answered as an error, not run'); eq(k.s.phase, 'idle');
});
await TA('X5', 'bounded loop and honest endings: the round limit, a refusal, a truncated answer and a transport failure each end in an error with nothing changed; a refine replaces the proposal', async () => {
  const w = fresh(), snap = w._snap(true), read = use(call('r', 'getContext', {}));
  let k = rig({ step: 'beds' }, [read], w), e = await rejects(k.s.send('x'), 'ROUND_LIMIT'); eq([k.p.requests, k.tr.log.length, k.s.phase, k.s.proposal, w._snap(true) === snap], [MAX_ROUNDS, MAX_ROUNDS, 'error', null, true]); yes(/Nothing was changed/.test(e.message), e.message);
  k = rig({ step: 'beds' }, [{ stop: 'refusal', toolCalls: [], message: null }], w); await rejects(k.s.send('x'), 'REFUSED'); eq(k.s.phase, 'error');
  k = rig({ step: 'beds' }, [{ stop: 'max_tokens', toolCalls: [call('a', 'wholePiece', { extentIds: ['cp.mm.06'] })], message: null }], w); await rejects(k.s.send('x'), 'TRUNCATED'); eq([k.s.proposal, w._snap(true) === snap], [null, true], 'a cut-off answer is not used, even if it held a tool call');
  k = rig({ step: 'beds' }, [{ toolCalls: [] }], w); await rejects(k.s.send('x'), 'BAD_REPLY'); eq(k.p.state, 'error'); k.s.reset(); eq([k.s.phase, k.p.state], ['idle', 'ready']);
  const at = { step: 'beds' }; k = rig(at, [read], w); const run = k.s.send('x'); at.selIds = ['cp.mm.05']; await rejects(run, 'TARGET_CHANGED'); eq(k.p.requests, 1, 'the answer for the earlier selection was dropped after one round');
  k = rig({ step: 'beds' }, [use(call('a', 'edgeBand', { frameworkId: 'cp.mm.06', sides: 'left', widthM: 2 })), use(call('b', 'edgeBand', { frameworkId: 'cp.mm.06', sides: 'left', widthM: 3 }))], w); const p1 = await k.s.send('strip'); const p2 = await k.s.send('wider'); yes(p2.id !== p1.id && k.s.proposal === p2 && p2.delta.beds.added[0].areaM2 > p1.delta.beds.added[0].areaM2, 'the refined proposal replaces the first'); eq(k.tr.log[1].context.pendingProposal.id, p1.id, 'the refine request names the proposal it starts from'); eq(k.s.history.filter((h) => h.kind === 'proposal').length, 2); k.s.discard(); eq([k.s.phase, w._snap(true) === snap], ['discarded', true]);
  await rejects(k.s.send('  '), 'EMPTY');
});

// ================================================================ X6 reading tools hand out real geometry
T('X6', 'readLawn, readBed and readClassRegion return the real outlines and areas; they write nothing and are offered in every step', () => {
  const w = fresh(), A = new AssistantTools(w), l6 = lawn(w, 'Lawn 06'), l3 = lawn(w, 'Lawn 03'), snap = w._snap(true);
  for (const s of ['site', 'conditions', 'beds']) yes(['readLawn', 'readBed', 'readClassRegion', 'getContext', 'queryAt'].every((n) => A.kindOf(n, s) === 'read'), 'reading tools in ' + s);
  const a = A.run('readLawn', { lawnId: l6.lawnId }, { step: 'site' }); near(areaMP(toMP(a.geometry)), l6.areaM2, 0.01, 'outline area'); near(a.classes.reduce((s, c) => s + c.areaM2, 0), l6.areaM2, 0.02, 'classes close on the lawn'); yes(a.alongMallM[1] > a.alongMallM[0] && a.beds.length === 0, 'extent along the mall');
  eq(A.run('readLawn', { lawnId: 'cp.mm.03a' }, { step: 'beds' }).frameworkIds, l3.ids, 'a piece id finds its whole lawn'); throws(() => A.run('readLawn', { lawnId: 'lawn.none' }), 'NO_LAWN'); throws(() => A.run('readLawn', {}), 'BAD_ARGUMENTS');
  const b = bedAt(w, L06 - 5, -3, L06 + 5, 3), rb = A.run('readBed', { bedId: b.bedId }, { step: 'beds' }); near(rb.zones.reduce((s, z) => s + z.areaM2, 0), b.areaM2, 0.002, 'zones close on the bed'); yes(rb.closure.closed && rb.geometry && rb.revision === 1, 'geometry and revision');
  const lg = w.getClassLegend(l6.ids), c = lg.classes.find((k) => k.present), r = A.run('readClassRegion', { classId: c.classId, extentIds: [l6.lawnId] }, { step: 'conditions' }); near(r.areaM2, c.areaM2, 0.02, 'the class outline has the area the legend states'); eq(r.classKey, c.classKey);
  const z = rb.zones[0], rz = A.run('readClassRegion', { classId: z.classId, bedId: b.bedId }, { step: 'beds' }); near(rz.areaM2, z.areaM2, 0.002, 'inside a bed: the zone'); eq(rz.scope.bedId, b.bedId); throws(() => A.run('readClassRegion', { classId: '99' }), 'NO_CLASS');
  eq([w.beds.length, w.undoStack.length], [1, 1]); w.undo(); eq(w._snap(true), snap, 'reading wrote nothing'); yes(/not a suitability/.test(r.note), 'a class is described as conditions');
});

// ================================================================ X7 transactions
T('X7', 'a transaction is all or nothing: a dry run and a failure restore state, counters, histories and classification exactly; a commit is one undo entry; listeners and storage wait', () => {
  const st = mem(), w = fresh({ storage: st }); bedAt(w, L04 - 4, -2, L04 + 4, 2); w.undo(); w.redo(); bedAt(w, L06 - 3, -2, L06 + 3, 2); w.undo();      // some history in both stacks
  const snap = w._snap(true), u = w.undoStack.length, r = w.redoStack.length, heard = [], n0 = st.writes; w.on((t) => heard.push(t));
  const out = w.transaction('dry', () => { bedAt(w, L06 - 3, -2, L06 + 3, 2); w.setScheme('light'); w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: EV, extentIds: ['cp.mm.06'] }); w.setWorkArea(['cp.mm.04']); return w.beds.length; }, { commit: false });
  eq([out, w._snap(true) === snap, w.undoStack.length, w.redoStack.length, w.scheme, w.workAreaIds(), heard, st.writes - n0], [2, true, u, r, 'habitat', null, [], 0]);
  throws(() => w.transaction('fails', () => { bedAt(w, L06 - 3, -2, L06 + 3, 2); throw Object.assign(new Error('boom'), { code: 'BOOM' }); }), 'BOOM'); eq([w._snap(true) === snap, w.undoStack.length, w.redoStack.length, heard], [true, u, r, []]);
  throws(() => w.transaction('outer', () => w.transaction('inner', () => 1)), 'NESTED_TRANSACTION'); eq(w._snap(true), snap);
  w.transaction('two beds and a record', () => { bedAt(w, L06 - 3, -2, L06 + 3, 2); bedAt(w, L06 + 5, -2, L06 + 8, 2); w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: EV, extentIds: ['cp.mm.06'] }); });
  eq([w.beds.length, w.scenario.records.length, w.undoStack.length, w.redoStack.length, heard, w.undoStack[u].label], [3, 1, u + 1, 0, ['transaction'], 'two beds and a record']); yes(st.writes > n0, 'saved once committed'); w.undo(); eq(w._snap(true), snap, 'one undo takes all of it back');
});

// ================================================================ X8 the Spatial Design output
T('X8', 'the output is a versioned view of the real design: references resolve, zones and fragments close on the beds, unknowns are stated, nothing about plants', () => {
  const w = fresh(); w.importContext(DEMO); const out = spatialDesignOutput(w), v = validateOutput(out); eq([out.schema, out.schemaVersion, v.ok, v.errors], [SPATIAL_SCHEMA, '1.0.0', true, []]);
  eq([out.beds.length, out.closure.allClosed, out.environment.cells.length, out.frame.name, out.units.area], [w.beds.length, true, w.getCells('all').length, 'UBC-MM-LOCAL-2026', 'm2']);
  for (const b of out.beds) { const zs = out.zones.filter((z) => z.bedId === b.bedId); near(zs.reduce((a, z) => a + z.areaM2, 0), b.areaM2, 0.01, b.bedId + ' zones'); near(out.fragments.filter((f) => f.bedId === b.bedId).reduce((a, f) => a + f.areaM2, 0), b.areaM2, 0.001, b.bedId + ' fragments'); yes(zs.every((z) => z.zoneId === `${b.bedId}/${z.classKey}` && z.bedRevision === b.revision && z.geometry && z.fragmentIds.length), 'zone ids, revision, geometry'); }
  yes(out.zones.some((z) => z.contiguousParts > 1), 'a class in separate parts stays one zone of its bed, with its parts counted'); yes(out.classes.every((c) => c.classKey.endsWith('@' + out.versions.classification.ruleVersion)), 'class identity carries the rule version');
  const cell = out.environment.cells[0]; yes('soilPH' in cell.conditions && 'drainage' in cell.conditions && cell.evidence && cell.classKey, 'cells keep raw values, evidence and class'); yes(out.environment.cells.some((c) => c.conditions.drainage === null && c.evidence.drainage === 'unknown'), 'an unknown value is null with evidence "unknown"');
  yes(out.unknowns.site.some((u) => u.knownFraction < 1) && Object.keys(out.unknowns.perBed).length === out.beds.length, 'unknowns are listed for the site and per bed'); eq([out.downstream.intent, out.downstream.knowledge, out.downstream.mixes], [null, null, null]);
  const keys = new Set(); JSON.stringify(out, (k, val) => { keys.add(k); return val; }); yes(![...keys].some((k) => /plant(?!able)|species|taxon|cultivar|recommend/i.test(k)), 'no key about plants or recommendations'); eq(out.targets.kinds, ['bed', 'classGroup', 'zone']); eq(INVALIDATION.length, out.downstream.invalidation.length);
  REC.contract = { bytes: JSON.stringify(out).length, beds: out.beds.length, zones: out.zones.length, fragments: out.fragments.length, cells: out.environment.cells.length };
});
T('X8', 'summaries by bed, by zone and by class group come from the exact fragments; a design change shows in the fingerprint; the Phase 02 export is unchanged and imports back', () => {
  const w = fresh(); w.importContext(DEMO); const out = spatialDesignOutput(w, { selection: { kind: 'bed', bedId: w.beds[0].bedId } }), b = out.beds[0], z = out.zones.find((k) => k.bedId === b.bedId);
  const sb = summarize(out, { kind: 'bed', bedId: b.bedId }); near(sb.areaM2, b.areaM2, 0.001); near(sb.classes.reduce((a, c) => a + c.share, 0), 1, 0.001); yes(sb.numeric.sunHours.min <= sb.numeric.sunHours.mean && sb.numeric.sunHours.mean <= sb.numeric.sunHours.max, 'sun statistics'); yes('drainage' in sb.unknown && sb.unknown.drainage.share === 1, 'unknown drainage is stated for the whole bed');
  const sz = summarize(out, { kind: 'zone', zoneId: z.zoneId }); near(sz.areaM2, z.areaM2, 0.001); eq(sz.classes.length, 1); const sg = summarize(out, { kind: 'classGroup', classKey: z.classKey }); yes(sg.areaM2 >= sz.areaM2 - 1e-6 && sg.bedIds.includes(b.bedId), 'a class group spans the beds that hold the class'); near(sg.areaM2, out.zones.filter((k) => k.classKey === z.classKey).reduce((a, k) => a + k.areaM2, 0), 0.001);
  eq(summarize(out, { kind: 'bed', bedId: 'bed.none' }).found, false); throws(() => summarize(out, { kind: 'mix' })); eq(out.targets.selection, { kind: 'bed', bedId: b.bedId });
  const fp = JSON.parse(JSON.stringify(out.downstream.fingerprint)); eq(changedSince(fp, spatialDesignOutput(w)), []); w.tools.commit(w.tools.preview({ type: 'buffer', bedId: b.bedId, distanceM: -0.25 }).id); eq(changedSince(fp, spatialDesignOutput(w)), ['bed:' + b.bedId]); w.setScheme('light'); yes(changedSince(fp, spatialDesignOutput(w)).includes('rule'), 'a rule change is told'); w.setScheme('habitat');
  const bad = JSON.parse(JSON.stringify(out)); bad.zones[0].areaM2 += 1; bad.fragments[0].bedId = 'bed.none'; yes(validateOutput(bad).errors.length >= 2, 'a broken file fails its check');
  const ctx = w.getDesignContext(); eq([ctx.schemaVersion, DESIGN_SCHEMA_VERSION, 'spatialDesign' in ctx], ['0.1.0', '0.1.0', false], 'the design context keeps its schema and gained no block'); const w2 = fresh(), r = w2.importContext(JSON.parse(JSON.stringify(ctx))); eq([r.beds, w2.beds.length], [w.beds.length, w.beds.length], 'export and import still work');
});

// ================================================================ X9 zones are derived, exact and current
T('X9', 'zones follow a bed edit, a new record and a rule change without any step; a bed in like conditions has one class; class numbers do not depend on the selection', () => {
  const w = fresh(), b = bedAt(w, L06 - 5, -3, L06 + 5, 3), o1 = w.getBedOverlay(b.bedId, { fragments: false }); yes(o1.closure.closed, 'closed');
  w.tools.commit(w.tools.preview({ type: 'buffer', bedId: b.bedId, distanceM: 0.5 }).id); const o2 = w.getBedOverlay(b.bedId, { fragments: false }); yes(o2.areaM2 > o1.areaM2 && o2.closure.closed && o2.bedRevision === 2, 'recomputed for the new outline');
  const n = o2.classCount; w.applyRecord({ values: { soilMoisture: 'wet' }, evidence: EV, geometry: uvGeom(L06 - 5, -3, L06, 3) }); const o3 = w.getBedOverlay(b.bedId, { fragments: false }); yes(o3.classCount > n && o3.closure.closed, `a record over half of the bed adds classes (${n} -> ${o3.classCount})`); w.undo();
  w.setScheme('light'); const o4 = w.getBedOverlay(b.bedId, { fragments: false }); yes(o4.ruleVersion !== o2.ruleVersion && o4.closure.closed, 'recomputed under another rule'); w.setScheme('habitat');
  const small = bedAt(w, L04 - 1, -0.5, L04 + 1, 0.5), os = w.getBedOverlay(small.bedId, { fragments: false }); eq([os.classCount, os.closure.closed], [1, true], 'a single class is a valid result');
  const all = w.getClassLegend('all'), one = w.getClassLegend(['cp.mm.06']); for (const c of one.classes) eq([c.classId, c.classKey], [all.classes[c.number - 1].classId, all.classes[c.number - 1].classKey]); REC.zones = { classes: o2.byClass.map((c) => [c.classId, c.areaM2]) };
});

// ================================================================ X10 the server's allowlist is the page's tool list
await TA('X10', 'tools/ai_backend/tool_schemas.json holds exactly the tools of the page, with the same step rules; Site Setup has no writing tool', async () => {
  const doc = await (await fetch('../tools/ai_backend/tool_schemas.json')).json(), page = [...COMMON_TOOLS, ...CONDITION_TOOLS, ...BED_TOOLS], A = new AssistantTools(fresh());
  // Phase 03.2: the file also holds the tools of the step "mix" (MODEL_TOOLS of src/mix/tools.js). The spatial part is compared
  // exactly as before; the mix part against its own source; and neither side appears in the other's steps.
  const spatial = doc.tools.filter((t) => t.step !== 'mix'), mixT = doc.tools.filter((t) => t.step === 'mix'), MT = (await import('../src/mix/tools.js')).MODEL_TOOLS;
  eq(spatial.map((t) => [t.name, t.step, t.writes]), page.map((t) => [t.name, t.step, !!t.writes])); eq(spatial.map((t) => t.input_schema), page.map((t) => JSON.parse(JSON.stringify(t.input_schema))), 'schemas');
  eq(mixT.map((t) => [t.name, t.writes]), MT.map((t) => [t.name, t.kind === 'propose']), 'mix tools'); eq(mixT.map((t) => t.input_schema), MT.map((t) => JSON.parse(JSON.stringify(t.input_schema))), 'mix schemas'); eq(doc.steps.mix, MT.map((t) => t.name), 'mix step');
  yes(!doc.tools.some((t) => t.name === 'proposeMixes'), 'the offline prototype composer is not a model tool'); yes(['site', 'conditions', 'beds'].every((k) => doc.steps[k].every((n) => !mixT.some((t) => t.name === n))) && doc.steps.mix.every((n) => !spatial.some((t) => t.name === n)), 'spatial steps and the mix step share no tool');
  for (const s of ['site', 'conditions', 'beds']) eq(doc.steps[s], A.list(s).filter((t) => s !== 'site' || !t.writes).map((t) => t.name), s); yes(doc.steps.site.every((n) => !doc.tools.find((t) => t.name === n).writes), 'site: reading only'); yes(!doc.tools.some((t) => t.name === 'commit'), 'Apply is the user\'s, not a tool'); REC.tools = { version: doc.version, counts: Object.fromEntries(Object.entries(doc.steps).map(([k, v]) => [k, v.length])) };
});

// ================================================================ X11 source hygiene and the network record of this page
await TA('X11', 'no provider address, key or key header in the page sources; this test page fetched only this server\'s own files and sent nothing', async () => {
  const files = ['../index.html', '../src/site/app.js', ...['ui', 'panels', 'inspector', 'aibar', 'assistant', 'provider', 'session', 'context', 'suggest', 'aistate', 'contract', 'workspace', 'beds', 'camera'].map((n) => `../src/design/${n}.js`)];
  for (const f of files) { const text = await (await fetch(f)).text(); yes(text.length > 200, f + ' was read'); for (const [re, what] of [[/api\.anthropic\.com/i, 'a provider address'], [/sk-ant-[A-Za-z0-9_-]{8,}/, 'something like a key'], [/x-api-key/i, 'a key header'], [/anthropic-version/i, 'a provider header'], [/claude-(sonnet|opus|haiku|fable)-\d/i, 'a model id']]) yes(!re.test(text), `${f} holds ${what}`); }
  const here = location.origin; yes(NET.calls.every((c) => c.method === 'GET' && new URL(c.url, location.href).origin === here), 'only GET requests to this server: ' + JSON.stringify(NET.calls.filter((c) => c.method !== 'GET').slice(0, 3))); yes(!NET.calls.some((c) => /\/api\/|\/turn|\/health/.test(c.url)), 'no API path was requested by the tests'); REC.network = { requests: NET.calls.length, methods: [...new Set(NET.calls.map((c) => c.method))], origins: [...new Set(NET.calls.map((c) => new URL(c.url, location.href).origin))] };
});

// ---------------------------------------------------------------- report
const ok = results.filter((r) => r.ok).length;
window.WORKSPACE22_TESTS = { ok, total: results.length, results, record: REC, siteData: M.doc.site.dataVersion, offline: true };
document.querySelector('#count').textContent = `${ok} / ${results.length}`;
document.querySelector('#list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} [${r.gate}] ${r.name} <small>${r.ms} ms</small>${r.ok ? '' : '<br>&nbsp;&nbsp;&nbsp;-> ' + r.detail.replace(/</g, '&lt;')}</div>`).join('');
document.querySelector('#summary').dataset.done = '1';
