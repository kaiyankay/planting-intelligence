// Final AI Integration · the turn loop of "Intention & Mix" for a connected model.
//
// Reached only when the page's provider is live: the local server was switched on by its owner (AI_LIVE_ENABLED=true and a key
// in the server's own environment), or, in the local test harness, a scripted TEST FIXTURE is attached (labelled "Test fixture
// · not AI" wherever its output is shown).
//
//   your words + the context of the stage ─▶ local server ─▶ reply with tool calls ─▶ the page answers each call from the real
//   session (src/mix/tools.js, the same operations the buttons use) ─▶ next round            as many rounds as the server allows
//
// What a tool call can do here: read; hand in complete mixes (they appear as draft proposals, checked by the engine, not kept;
// a submission with plants the base does not hold is HELD until the designer confirms); prepare PREVIEWS of changes. Nothing in
// this file applies a change, keeps a mix or accepts a statement: those stay with the designer. Every preview of a turn is
// returned (never only the first), for one review. The page sends no key, no model name, no tool list and no system text.
//
// Safe ends: the designer's selection or the mix changed while the request ran (the answer is dropped), the designer pressed
// Stop, the provider failed, the rounds ran out. In each case what was already shown stays labelled as it is, the board the
// designer had is put back if the turn produced no new proposal, and nothing was applied.
import { runMixTool, MODEL_TOOLS, summaryForModel, MixError, mixForModel, mark } from '../mix/index.js';
import { CONVO_SENT } from '../mix/session.js';
import { AiError } from '../design/provider.js';

export const MIX_MAX_ROUNDS = 6;             // rounds of one turn when the server does not say (the local server enforces its own cap)
export const MIX_MAX_CALLS_PER_REPLY = 12;   // tool calls answered from one reply; the rest are reported as not run
export const MIX_MAX_RESULT_CHARS = 40000;   // one tool result sent back
export const MIX_MAX_ROUND_CHARS = 56000;    // all results of one round together when the server does not say (a body of 64 KB)
const NAMES = new Set(MODEL_TOOLS.map((t) => t.name)), PROPOSE = new Set(MODEL_TOOLS.filter((t) => t.kind === 'propose').map((t) => t.name));

// the limits of a turn as the server states them (GET api/ai/health -> caps.steps.mix); the constants above when it says nothing
export function mixLimits(provider) {
  const c = provider && provider.health && provider.health.caps && provider.health.caps.steps ? provider.health.caps.steps.mix : null;
  return { rounds: c && c.maxRounds ? c.maxRounds : MIX_MAX_ROUNDS, roundChars: c && c.maxBodyBytes ? Math.max(20000, Math.floor(c.maxBodyBytes * 0.6)) : MIX_MAX_ROUND_CHARS, outputTokens: c ? c.maxOutputTokens || null : null, fromServer: !!c };
}
const targetMark = (session) => { const t = session.target(), m = t.mixId ? session.mix(t.mixId) : null; return mark([t.level === 'proposals' ? 'site' : t.level, t.mixId, t.memberId, t.scope, m ? m.revision : null]); };

// What travels with the first round: the target of the bar, the scope summary the engine builds for a model, the designer's own
// notes, what is on the board and in the palette (names and states only), and the conversation of the CURRENT design intention
// (2026-12-09; earlier intentions of the project stay with it and are not sent). No plant knowledge: a model asks for that with
// the reading tools.
export function mixContextForModel(session, { limits = null } = {}) {
  const t = session.target(), ctx = session.context(), m = t.mixId ? session.mix(t.mixId) : null, st = (x) => ({ placement: x.validation ? x.validation.ruleState || x.validation.placementState : null, site: x.validation && x.validation.suitability ? x.validation.suitability.state : null });
  const H = session.held;
  return { schema: 'planting-intelligence/mix-turn-context', version: '1.2', step: 'mix', intention: session.intentionForModel(), target: { level: t.level, mixId: t.mixId || null, memberId: t.memberId || null, revision: m ? m.revision : null },
    scope: ctx.ok ? summaryForModel(ctx) : { unavailable: true, reason: 'no bed in the scope' },
    designerNotes: session.designerNotes(),
    palette: session.palette.map((id) => { const x = session.mix(id); return { mixId: id, name: x.name, revision: x.revision, readiness: x.validation ? x.validation.readiness : null, ...st(x) }; }),
    proposalsShown: session.proposals.map((x) => ({ mixId: x.id, name: x.name, inPalette: session.palette.includes(x.id), ...st(x), members: x.members.map((k) => k.plantName) })),
    ...(session.proposals.length ? { proposalsNote: 'draft proposals on the board; a new submitMixProposal replaces them' } : {}),
    ...(H ? { waitingForDesigner: { heldId: H.id, mixes: H.mixes, newPlants: H.newPlants, statements: H.knowledge.reduce((n, k) => n + k.events.filter((e) => e.type === 'add_claim').length, 0), note: 'a submission with new plants is waiting for the designer to confirm; it is not on the board yet' } } : {}),
    ...(m ? { openMix: mixForModel(session, m) } : {}),
    conversation: session.intentionConvo().slice(-CONVO_SENT).map((c) => ({ role: c.role, text: c.text, ...(c.did ? { did: c.did } : {}) })),
    ...(limits ? { limits: { requestsThisTurn: limits.rounds, note: 'tool calls of one reply are answered together; the last request should be your short final text' } } : {}) };
}

// One turn. Returns what happened; throws AiError when nothing could be sent, the turn was stopped, or the provider failed.
// The session is changed only by what the tools themselves do (an interpretation taken, draft proposals shown, a submission
// held): never a kept mix, never an applied edit. An error carries what happened so far (`partial`).
export async function runMixTurn({ provider, session, text, sessionId, turnId, signal = null, onProgress = () => {} }) {
  const limits = mixLimits(provider), fixture = provider.describe().backend === 'fixture';
  const out = { rounds: 0, stop: null, message: null, calls: [], rejected: [], proposalsTaken: false, held: false, previews: [], fixture, usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, budget: null, model: null, limits, restoredBoard: false };
  const before = session.draftSnapshot(), at = targetMark(session), T = { newPlants: new Map() }, userTexts = [...session.intentionConvo().filter((c) => c.role === 'user').map((c) => c.text), text];
  let body = { sessionId, turnId, step: 'mix', text, context: mixContextForModel(session, { limits }) }, open = false;
  // a turn that produced nothing puts back the board the designer had, if that board belongs to the SAME design intention (2026-12-09):
  // a board of an earlier intention is not brought back with its intent over the new words
  const sameIntention = !session.thread || !before.intent || !before.intent.threadId || before.intent.threadId === session.thread.id;
  const settle = () => { if (!out.proposalsTaken && !out.held && before.proposals.length && !session.proposals.length && sameIntention) { session.restoreDraft(before); out.restoredBoard = true; } };
  const drop = async () => { if (open) { open = false; try { await provider.cancel({ sessionId, turnId, step: 'mix' }); } catch { /* the server forgets the turn by itself */ } } };
  try { const r = await rounds(); settle(); return r; } catch (e) { await drop(); settle(); e.partial = out; throw e; }

  async function rounds() { for (let round = 1; ; round++) {
    if (signal && signal.aborted) throw new AiError('STOPPED', 'Stopped. Nothing was applied.');
    onProgress({ round, of: limits.rounds, phase: 'asking' });
    let reply; try { reply = await provider.send(body, { signal }); } catch (e) { if (signal && signal.aborted) throw new AiError('STOPPED', 'Stopped. Nothing was applied.'); throw e; }
    out.rounds = round; out.stop = reply.stop; open = reply.stop === 'tool_use'; if (reply.message) out.message = String(reply.message).slice(0, 2400); if (reply.budget) out.budget = reply.budget; if (reply.model) out.model = reply.model;
    if (reply.usage) { out.usage.input += reply.usage.input_tokens || 0; out.usage.output += reply.usage.output_tokens || 0; out.usage.cacheRead += reply.usage.cache_read_input_tokens || 0; out.usage.cacheWrite += reply.usage.cache_creation_input_tokens || 0; }
    for (const r of reply.rejectedCalls || []) out.rejected.push({ name: r.name, code: r.code, by: 'server' });
    if (signal && signal.aborted) throw new AiError('STOPPED', 'Stopped. Its answer was dropped; nothing was applied.');
    if (targetMark(session) !== at) throw new AiError('TARGET_CHANGED', 'What you were asking about changed while the request was running. Its answer was dropped; nothing was applied.');
    if (reply.stop === 'refusal') throw new AiError('REFUSED', out.message || 'The model declined this request.');
    if (reply.stop === 'max_tokens') throw new AiError('TRUNCATED', 'The answer was cut off at the length limit before it was complete.');
    if (reply.stop !== 'tool_use') return out;
    const results = []; let left = limits.roundChars; onProgress({ round, of: limits.rounds, phase: 'tools', tools: reply.toolCalls.map((c) => c.name) });
    for (const [i, c] of reply.toolCalls.entries()) {
      let ok = true, content;
      if (i >= MIX_MAX_CALLS_PER_REPLY) { ok = false; content = { error: { code: 'TOO_MANY_CALLS', message: `at most ${MIX_MAX_CALLS_PER_REPLY} tool calls are answered from one reply` } }; }
      else if (!NAMES.has(c.name)) { ok = false; content = { error: { code: 'NO_TOOL', message: 'this step has no tool with that name' } }; }   // the page checks again, whatever the server let through
      else {
        try {
          content = await runMixTool(session, c.name, c.arguments || {}, { by: 'model', turn: T, userTexts });
          const size = JSON.stringify(content).length, big = size > MIX_MAX_RESULT_CHARS || size > left;
          if (c.name === 'submitMixProposal') { if (content.held) out.held = true; else out.proposalsTaken = true;
            if (big) content = content.held ? { taken: false, held: true, heldId: content.heldId, newPlants: content.newPlants, note: 'held for the designer; the full answer was left out for size' } : { taken: true, kept: false, proposals: session.proposals.map((m) => ({ mixId: m.id, name: m.name, placement: m.validation.ruleState || m.validation.placementState, site: m.validation.suitability.state })), note: 'the full answer was left out for size; read a mix with readMix' }; }   // the mixes ARE shown: never report that as a failure
          else if (big) { ok = false; content = { error: { code: 'RESULT_TOO_LARGE', message: size > MIX_MAX_RESULT_CHARS ? 'the result is too large; ask for something narrower' : 'the results of this round are too large together; ask for this one again in the next round' } }; }
          else if (content && content.held) out.held = true;
          else if (PROPOSE.has(c.name) && c.name !== 'submitInterpretation' && content && content.ok !== false) {
            // a preview the designer can look at and apply or discard: the turn the tool built
            const a = c.arguments || {}, turn = content.turn || (c.name === 'previewMixEdit' ? { mixId: a.mixId, edit: a.edit, expectRevision: a.expectRevision ?? null } : null);
            if (turn) out.previews.push({ tool: c.name, turn: { ...turn, label: turn.label || c.name } });
          }
          if (content && content.turn) { const { turn: _t, ...rest } = content; void _t; content = rest; }   // the model does not need its own change handed back
        } catch (e) { if (!(e instanceof MixError)) throw e; ok = false; content = { error: { code: e.code, message: e.message, ...(e.detail && e.detail.errors ? { errors: e.detail.errors.slice(0, 12) } : {}), ...(e.detail && e.detail.choices ? { choices: e.detail.choices } : {}) } }; }
      }
      if (!ok) out.rejected.push({ name: c.name, code: content.error.code, by: 'page' });
      left -= JSON.stringify(content).length; out.calls.push({ round, name: c.name, ok, ...(ok ? {} : { code: content.error.code }) }); results.push({ toolUseId: c.id || null, name: c.name, ok, content });
    }
    // the rounds of this turn are used up: what was prepared stays, and the turn ends here instead of failing
    if (round >= limits.rounds || reply.roundsRemaining === 0) { await drop(); out.stop = 'round_limit'; return out; }
    body = { sessionId, turnId, step: 'mix', toolResults: results };
  } }
}
