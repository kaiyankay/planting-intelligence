// Phase 02.2 · the states of the command bar, as a table (the documented table is the table that runs).
//
// Two things are kept apart:
//   connection   offline (this phase, always) | ready (a later phase, after explicit activation)
//   phase        what the bar is doing with the user's text
//
//   idle        nothing typed
//   composing   a local draft is being written. Costs nothing, sends nothing.
//   sending     a request is on its way to the project's own server          (needs connection = ready)
//   toolQuery   the model asked to read something; the browser is answering   (needs connection = ready)
//   proposal    a validated proposal is shown on the drawing: Apply / Discard / Refine
//   refining    the user asked to change the proposal                         (needs connection = ready)
//   applied     the proposal was written as one undoable step
//   discarded   the proposal was dropped, by the user or because the design or the target changed
//   error       something failed; the draft is kept
//
// Nothing here sends anything. Selecting, navigating, loading, clicking a suggestion and typing are not events that reach "sending".
export const AI_PHASES = ['idle', 'composing', 'sending', 'toolQuery', 'proposal', 'refining', 'applied', 'discarded', 'error'];
export const NEEDS_LIVE = ['SEND', 'REFINE'];            // events that would cost tokens: refused while the connection is offline

export const AI_TABLE = {
  idle:      { TYPE: 'composing', SEND: 'sending' },
  composing: { TYPE: 'composing', CLEAR: 'idle', SEND: 'sending' },
  sending:   { TOOL_CALLS: 'toolQuery', PROPOSAL: 'proposal', MESSAGE: 'idle', FAIL: 'error' },
  toolQuery: { TOOL_RESULTS: 'sending', FAIL: 'error' },
  proposal:  { APPLY: 'applied', DISCARD: 'discarded', STALE: 'discarded', TARGET_CHANGED: 'discarded', REFINE: 'refining', FAIL: 'error' },
  refining:  { TOOL_CALLS: 'toolQuery', PROPOSAL: 'proposal', MESSAGE: 'proposal', FAIL: 'error' },
  applied:   { TYPE: 'composing', RESET: 'idle', SEND: 'sending' },
  discarded: { TYPE: 'composing', RESET: 'idle', SEND: 'sending' },
  error:     { TYPE: 'composing', RESET: 'idle', CLEAR: 'idle', SEND: 'sending' },
};

// -> { phase, changed, refused }. An event that means nothing in a phase leaves it as it is; an event that needs a live
// connection is refused while offline, with the reason, and leaves the phase as it is.
export function nextAi(phase, event, { live = false } = {}) {
  const row = AI_TABLE[phase] || AI_TABLE.idle, to = row[event];
  if (to === undefined) return { phase, changed: false, refused: null };
  if (NEEDS_LIVE.includes(event) && !live) return { phase, changed: false, refused: 'AI_DISABLED' };
  return { phase: to, changed: to !== phase, refused: null };
}
// What the bar calls its state, for display and for tests.
export const barState = (phase, live) => (!live && (phase === 'idle' || phase === 'composing') ? (phase === 'idle' ? 'offline' : 'composing') : phase);
// While these phases last, the bar does not accept a new request and the design must not be changed from under them.
export const AI_BUSY = ['sending', 'toolQuery', 'refining'];
