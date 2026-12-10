// Phase 02.2 · where a request to Claude would go: the project's OWN local server, never a vendor address.
//
// OFFLINE BY DEFAULT. The page holds no key, no vendor URL and no model choice. It can ask the local server (same origin,
// 127.0.0.1) one thing by itself: GET api/ai/health, which reports configuration only and contacts no provider. A request
// that could cost tokens (POST api/ai/turn) is refused HERE, before any network call, unless that health report says the
// server was explicitly switched to live. The server refuses again on its side (AI_LIVE_ENABLED=false is the default).
//
// On the public static preview there is no server at all: `base` is null, nothing is probed, the state is "offline".
//
// A scripted transport (labelled fixture, not model output) can be attached only by the test harness: see attachFixture.
export class AiError extends Error { constructor(code, message) { super(message); this.code = code; } }

export const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]'];

export class ClaudeProvider {
  constructor({ base = null, fetchImpl = null, allowFixture = false } = {}) {
    this.base = base; this.fetchImpl = fetchImpl; this.allowFixture = !!allowFixture;
    this.health = null; this.transport = null; this.fixture = null; this.busy = false; this.lastError = null;
    this.requests = 0;          // POSTs of a turn that left this page
    this.budget = null;         // the server's budget summary, as its last answer stated it
    this.probes = 0;            // GETs of the local health report
  }
  // live = a turn may be sent. True only when the local server reports explicit activation, or a harness fixture is attached.
  get live() { return this.transport ? true : !!(this.health && this.health.liveEnabled === true && this.health.status === 'ready'); }
  // the limits the server states for the spatial steps and for stage 03 (null while there is no server or it says nothing)
  get caps() { const c = this.health && this.health.caps; return c && c.steps ? c.steps : null; }
  get paused() { return !!(this.health && this.health.paused); }
  get spent() { return this.budget || (this.health && this.health.budget) || null; }
  get state() { return this.lastError ? 'error' : !this.live ? 'offline' : this.busy ? 'busy' : 'ready'; }
  get backend() { return this.transport ? 'fixture' : this.health ? 'local' : 'none'; }
  describe() {
    const s = this.state, h = this.health;
    const B = this.spent, out = !this.transport && !!(B && B.exhausted);
    const label = this.transport ? 'Test fixture · not AI' : this.paused ? 'AI paused' : s === 'offline' ? 'AI not enabled' : s === 'error' ? 'AI error' : s === 'busy' ? 'Working…' : out ? 'AI budget used up' : 'AI ready';
    const detail = this.transport ? `Scripted replies from a test fixture (${this.fixture}). No model is involved and nothing leaves this computer.`
      : s === 'error' ? String(this.lastError)
        : s !== 'offline' ? null
          : !this.base ? 'This preview has no AI backend. Nothing is sent anywhere and nothing is generated. Everything on this page works by hand; what you type here stays a local draft.'
            : !h ? 'No local AI server is running. Nothing is sent anywhere. What you type here stays a local draft.'
              : this.paused ? 'AI is paused on the local server. Nothing is sent to any provider until it is resumed. What you type here stays a local draft.'
              : h.status === 'misconfigured' ? `The local server is not ready: ${h.reason || 'configuration incomplete'}. Nothing is sent to any provider.`
                : 'Offline setup: the local server is prepared and switched off (AI_LIVE_ENABLED=false). Nothing is sent to any provider. What you type here stays a local draft.';
    return { state: s, live: this.live, backend: this.backend, label, short: s === 'offline' ? 'Offline setup' : label, detail, model: h ? h.model || null : null, modelVerified: !!(h && h.modelVerified), keyPresent: h ? !!h.keyPresent : null, fixture: this.fixture, paused: this.paused, budget: this.transport ? null : B, exhausted: out };
  }
  // Ask the local server for its configuration status. Never a vendor call; never throws; does nothing on a static host.
  async probe() {
    if (!this.base) return null; const f = this.fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null); if (!f) return null;
    this.probes++;
    try { const r = await f(this.base + '/health', { method: 'GET', cache: 'no-store' }); if (!r.ok) { this.health = null; return null; } const j = await r.json(); this.health = j && j.service === 'planting-intelligence-ai' ? j : null; }
    catch { this.health = null; }
    return this.health;
  }
  // One round of a turn: { sessionId, turnId, step, text?, context?, toolResults? } -> { stop, toolCalls, message, round, usage }.
  // Refused before any I/O while not live. The reply is never trusted: every call in it goes through the tool registry.
  async send(body, { signal = null } = {}) {
    if (!this.live) throw new AiError('AI_DISABLED', 'AI is not enabled. Nothing was sent.');
    for (const k of ['model', 'tools', 'system', 'max_tokens', 'apiKey']) if (body && k in body) throw new AiError('FIELD_NOT_ALLOWED', `the page never chooses ${k}`);
    this.busy = true; this.lastError = null; this.requests++;
    try {
      let reply;
      if (this.transport) reply = await this.transport(body);
      else { const f = this.fetchImpl || fetch.bind(globalThis), r = await f(this.base + '/turn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), ...(signal ? { signal } : {}) }); const j = await r.json().catch(() => null); if (!r.ok) throw new AiError((j && j.error && j.error.code) || 'HTTP_' + r.status, (j && j.error && j.error.message) || `the local server answered ${r.status}`); reply = j; }
      if (!reply || typeof reply !== 'object' || !['tool_use', 'end', 'refusal', 'max_tokens'].includes(reply.stop)) throw new AiError('BAD_REPLY', 'the reply has no recognised stop reason');
      if (!Array.isArray(reply.toolCalls)) reply.toolCalls = [];
      if (reply.budget && !this.transport) this.budget = reply.budget;
      return reply;
    } catch (e) { if (e && e.name === 'AbortError') { const x = new AiError('STOPPED', 'Stopped. Nothing was applied.'); throw x; } if (e && e.code === 'BUDGET_EXHAUSTED' && this.health && this.health.budget) this.health.budget.exhausted = true; this.lastError = e.message || String(e); throw e; } finally { this.busy = false; }
  }
  clearError() { this.lastError = null; }
  // Tell the server to forget an open turn (the designer stopped it, or its answer was dropped). Never a provider request.
  async cancel({ sessionId, turnId, step }) { if (this.transport || !this.base) return null; const f = this.fetchImpl || fetch.bind(globalThis); try { const r = await f(this.base + '/turn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sessionId, turnId, step, cancel: true }) }); return await r.json().catch(() => null); } catch { return null; } }
  // The safe switch of the local server: pause stops every request at once; resume works only where the owner's configuration has live mode on.
  async control(action) { if (!this.base) throw new AiError('NO_SERVER', 'There is no local AI server on this page.'); const f = this.fetchImpl || fetch.bind(globalThis), r = await f(this.base + '/control', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) }), j = await r.json().catch(() => null); if (!r.ok) throw new AiError((j && j.error && j.error.code) || 'HTTP_' + r.status, (j && j.error && j.error.message) || `the local server answered ${r.status}`); await this.probe(); this.lastError = null; return j; }
  // TEST HARNESS ONLY. A scripted transport stands in for the server so that the proposal interface can be exercised offline.
  // Refused unless the page was opened as a harness on a loopback address; the bar then says "Test fixture · not AI" throughout.
  attachFixture(name, transport) {
    if (!this.allowFixture) throw new AiError('FIXTURE_NOT_ALLOWED', 'a fixture transport can only be attached in the local test harness (?harness=fixture on 127.0.0.1)');
    if (typeof transport !== 'function' || !name) throw new AiError('BAD_FIXTURE', 'a fixture needs a name and a function');
    this.transport = transport; this.fixture = String(name); this.lastError = null; return this.describe();
  }
  detachFixture() { this.transport = null; this.fixture = null; }
}

// The provider of the running page. Only a loopback page gets a server address to probe; the harness flag is honoured only there.
export function providerForPage(loc = typeof location !== 'undefined' ? location : null, query = null) {
  const local = !!loc && LOOPBACK.includes(loc.hostname);
  return new ClaudeProvider({ base: local ? 'api/ai' : null, allowFixture: local && !!query && query.get('harness') === 'fixture' });
}
