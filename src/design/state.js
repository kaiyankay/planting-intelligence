// Phase 02.1 · the interaction states of the workspace, as a table. The interface renders from
// step + selection + mode + active bed + pending proposal; this file says which mode follows which event.
// Pure data and one function, so the table that is documented (docs/phase-02-1/UX_STATE_MACHINE.md) is the table that runs.
//
// Modes of the Beds step (exactly one at a time):
//   idle      nothing armed: the entries are Draw, Use whole area, Describe; a click picks a bed or a lawn
//   draw      a shape tool is armed and makes a NEW bed, whatever bed was selected before
//   whole     the next click on a lawn takes the whole lawn as a new bed
//   bed       one bed is the active object: its actions are offered (edit, add, cut, split, erase, offset, rename, delete)
//   edit      the corners of the active bed can be dragged, added and removed
//   add       a shape tool is armed and its shape is JOINED to the active bed (named in the interface)
//   cut       a shape tool is armed and its shape is CUT OUT of the active bed
//   split     a line dragged across the active bed cuts it in two
//   erase     a round eraser rubs parts of the active bed away (only that bed)
//   describe  the reserved natural-language entry (not connected)
export const BED_MODES = ['idle', 'draw', 'whole', 'bed', 'edit', 'add', 'cut', 'split', 'erase', 'describe'];
export const DRAWING_MODES = ['draw', 'add', 'cut', 'split', 'erase'];           // the left button belongs to the tool, the camera does not move by itself
export const TARGET_MODES = ['bed', 'edit', 'add', 'cut', 'split', 'erase'];     // modes that act on the active bed and must name it
export const SHAPES = ['polygon', 'freehand', 'brush'];

// event -> next mode, per mode. A function receives ctx = { hasBed, shape, continuous } and returns the next mode.
const back = (c) => (c.hasBed ? 'bed' : 'idle');
export const BED_TABLE = {
  idle:     { DRAW: 'draw', WHOLE: 'whole', DESCRIBE: 'describe', PICK_BED: 'bed', DESELECT: 'idle', ESC: 'idle', LEAVE: 'idle', COMMITTED: 'bed' },
  draw:     { DRAW: 'draw', WHOLE: 'whole', DESCRIBE: 'describe', COMMITTED: (c) => (c.continuous ? 'draw' : 'bed'), DONE: back, ESC: back, LEAVE: back, BED_GONE: 'draw' },
  whole:    { DRAW: 'draw', DESCRIBE: 'describe', COMMITTED: 'bed', ESC: back, DONE: back, LEAVE: back },
  bed:      { DRAW: 'draw', WHOLE: 'whole', DESCRIBE: 'describe', PICK_BED: 'bed', DESELECT: 'idle', EDIT: 'edit', ADD: 'add', CUT: 'cut', SPLIT: 'split', ERASE: 'erase', ESC: 'idle', BED_GONE: 'idle', LEAVE: 'bed', COMMITTED: 'bed' },
  edit:     { DONE: 'bed', ESC: 'bed', COMMITTED: 'edit', BED_GONE: 'idle', LEAVE: 'bed', DRAW: 'draw', ADD: 'add', CUT: 'cut', SPLIT: 'split', ERASE: 'erase' },
  add:      { DONE: 'bed', ESC: 'bed', COMMITTED: (c) => (c.continuous ? 'add' : 'bed'), BED_GONE: 'idle', LEAVE: 'bed', DRAW: 'draw', EDIT: 'edit', CUT: 'cut' },
  cut:      { DONE: 'bed', ESC: 'bed', COMMITTED: (c) => (c.continuous ? 'cut' : 'bed'), BED_GONE: 'idle', LEAVE: 'bed', DRAW: 'draw', EDIT: 'edit', ADD: 'add' },
  split:    { DONE: 'bed', ESC: 'bed', COMMITTED: 'bed', BED_GONE: 'idle', LEAVE: 'bed', DRAW: 'draw', EDIT: 'edit' },
  erase:    { DONE: 'bed', ESC: 'bed', COMMITTED: 'erase', BED_GONE: 'idle', LEAVE: 'bed', DRAW: 'draw', EDIT: 'edit' },
  describe: { DONE: back, ESC: back, LEAVE: back, DRAW: 'draw', WHOLE: 'whole', PICK_BED: 'bed', COMMITTED: 'bed' },
};
// -> the next mode, or the same mode when the event means nothing there (an event is never an error for the user)
export function nextBedMode(mode, event, ctx = {}) {
  const row = BED_TABLE[mode] || BED_TABLE.idle, t = row[event]; if (t === undefined) return mode;
  let n = typeof t === 'function' ? t(ctx) : t;
  if (TARGET_MODES.includes(n) && !ctx.hasBed) n = 'idle';                         // a mode that needs an active bed never exists without one
  return n;
}
// While a proposal waits for the user's decision only two things can happen: it is resolved or it is cancelled.
export const WHILE_CONFIRMING = ['RESOLVE', 'CANCEL'];

// Conditions step: three sections, one open at a time, and inside "Add what you know" one entry at a time.
export const COND_SECTIONS = ['understand', 'add', 'classify'];
export const COND_ENTRIES = ['fill', 'import', 'demo', 'describe', 'field'];
// drawing a condition area is its own small machine: off -> drawing -> (closed: preview) | (Esc: off)
export const AREA_TABLE = { off: { START: 'drawing' }, drawing: { CLOSED: 'off', ESC: 'off', LEAVE: 'off', START: 'drawing' } };
export const nextArea = (s, e) => (AREA_TABLE[s] && AREA_TABLE[s][e]) || s;

// Camera rule per step change: [from, to] -> what the camera does (documented and tested; applied in DesignUI.setStep)
export const STEP_CAMERA = {
  'site>conditions': 'plan; fit the selection, or the whole framework when nothing is selected',
  'site>beds': 'plan; fit the selection, or the whole framework when nothing is selected',
  'site>overlay': 'plan; fit the selection, or the whole framework when nothing is selected',
  'conditions>beds': 'keep the position and scale; plan unless the user chose another view',
  'beds>overlay': 'keep the view, the position and the active bed',
  'overlay>beds': 'keep', 'beds>conditions': 'keep', 'overlay>conditions': 'keep', 'conditions>overlay': 'keep',
  '*>site': 'the view the user left the site with (the whole site in axonometry by default)',
};
// When is a shape committed at once, when is the user asked, when is nothing written (W6). All tested.
export const COMMIT_POLICY = {
  lossShare: 0.25, lossM2: 2,                // more than a quarter AND more than 2 m2 of the drawn shape falls off the lawn: ask before keeping the rest
  selfCrossLossShare: 0.15,                  // a self-crossing outline loses more than 15 % of what it encloses to the even-odd rule: ask
  rules: ['errors (no valid area, nothing added, nothing cut, no change, outside the working area): nothing is written, no history entry, a short reason is shown',
    'overlap with another bed: always ask (trim this / trim the other / merge / cancel)',
    'a large part off the lawn, or a large part lost to a self-crossing outline: ask (keep / redraw). A brush stroke does not ask: its paint is shown stopping at the lawn edge while it is laid',
    'otherwise: commit at once; it is one undoable step, and what was trimmed is said in one line'],
};
// -> 'reject' | 'confirm' | 'commit', with the reason
export function decide(P, { selfCrossLoss = 0, brush = false } = {}) {
  if (P.errors && P.errors.length) return { action: 'reject', why: P.errors[0].code };
  if (P.conflicts && P.conflicts.length) return { action: 'confirm', why: 'overlap' };
  if (!brush && P.clipped && P.lossShare > COMMIT_POLICY.lossShare && P.clipped.areaM2 > COMMIT_POLICY.lossM2) return { action: 'confirm', why: 'loss' };      // paint is clipped at the lawn edge while it is being laid, in view: a stroke does not ask again
  if ((P.warnings || []).some((w) => w.code === 'SELF_INTERSECTION_RESOLVED') && selfCrossLoss > COMMIT_POLICY.selfCrossLossShare) return { action: 'confirm', why: 'self-crossing' };
  return { action: 'commit', why: null };
}
