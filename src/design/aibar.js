// Phase 02.2 · the command bar (bottom): ONE place to say what you mean about the thing in focus, in every step.
//
// It is not a chat window. It always shows what it is about (the scope and what was clicked, as removable chips), asks one
// guiding question, and offers a few starts of a sentence that the tools of this step can really carry out. Clicking a
// suggestion fills the editable draft; nothing is sent by clicking, selecting, navigating, loading or typing.
//
// OFFLINE IN THIS PHASE: the status reads "AI not enabled", the send button is disabled, and the draft stays local. The same
// row offers what can be done by hand for the same target. The proposal card (Apply / Discard / scope check) is reached only
// through the test harness with a labelled fixture; there is no generated content in the interface.
//
// The selection and the working-area limit live here too, so that one compact line says where work applies and the limit can
// be lifted from any window size.
import { chips, sameTarget, targetLabel } from './context.js';
import { guidance } from './suggest.js';
import { barState } from './aistate.js';
import { icon } from './panels.js';
import { SCHEMES } from './cells.js';
import { briefState, applyBrief } from '../project/brief.js';

const put = (el, ...kids) => { for (const k of kids.flat()) if (k != null && k !== false) el.append(k); return el; };
const STEP_NAME = { site: 'Site Setup', conditions: 'Conditions', beds: 'Beds', mix: 'Planting Strategy' };
const PLACEHOLDER = { site: 'Note something about this site…', conditions: 'Describe what you know…', beds: 'Describe your design intent…', zones: 'Describe what matters for this planting…' };

export function initAiBar(ui) {
  const h = ui.h, A = ui.ai, el = h('section', { id: 'aibar', 'aria-label': 'Command bar', 'data-state': 'offline' });
  A.el = el;
  A.status = h('button', { class: 'aist', 'data-ai-status': '', 'aria-expanded': 'false', 'aria-controls': 'aiinfo', onclick: () => { A.info = !A.info; if (A.info) A.open = false; renderAiBar(ui); } });
  A.chips = h('div', { class: 'aichips', 'data-ai-context': '', role: 'group', 'aria-label': 'What this is about' });
  A.histBtn = h('button', { class: 'ib', 'data-ai-history': '', 'aria-expanded': 'false', 'aria-controls': 'aihist', title: 'Session notes: drafts you kept and proposals of this session', onclick: () => { A.open = !A.open; if (A.open) A.info = false; renderAiBar(ui); requestAnimationFrame(() => ui.relayout()); } });
  A.infoEl = h('div', { id: 'aiinfo', class: 'aiinfo', hidden: true });
  A.pin = h('div', { class: 'aipin', hidden: true, role: 'status' });
  A.q = h('p', { class: 'aiq', 'data-ai-question': '' });
  A.sugs = h('div', { class: 'aisugs', 'data-ai-suggestions': '' });
  A.prop = h('div', { class: 'aiprop', hidden: true });
  A.input = h('textarea', { rows: 1, 'data-ai-input': '', 'aria-label': 'Describe what you mean', spellcheck: 'true',
    oninput: (e) => { ui.aiTyped(e.target.value); grow(A.input); },
    title: 'Press / to come here from the drawing, Esc to go back. Enter does not send while AI is not enabled.',
    onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ui.aiSend(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (A.info) A.info = false; A.input.blur(); } } });
  A.sendBtn = h('button', { class: 'btn pri', 'data-ai-send': '', onclick: () => ui.aiSend() }, 'Send');
  A.keepBtn = h('button', { class: 'btn', 'data-ai-keep': '', title: 'Keep this text in the session notes. It is not sent anywhere.', onclick: () => ui.aiKeep() }, 'Keep note');
  A.msg = h('p', { class: 'aimsg', role: 'status', 'aria-live': 'polite', hidden: true });
  A.hist = h('div', { id: 'aihist', class: 'aihist', hidden: true, 'data-ai-log': '' });
  put(el, A.hist, h('div', { class: 'aitop' }, A.status, A.chips, A.histBtn), A.infoEl, A.pin, A.prop, A.q, A.sugs, h('div', { class: 'airow' }, A.input, A.keepBtn, A.sendBtn), A.msg);
  ui.app.append(el);
  // the status note closes like any popover: Escape, or a press anywhere outside the bar
  document.addEventListener('pointerdown', (e) => { if (A.info && !el.contains(e.target)) { A.info = false; renderAiBar(ui); } }, true);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape' && A.info) { A.info = false; renderAiBar(ui); A.status.focus(); e.stopPropagation(); } });
  // the bar stays open while the focus is anywhere inside it (so that its suggestions can be reached with the keyboard) and closes when the focus leaves it
  // A press inside the bar must reach its target: while the pointer is down nothing here is rebuilt or moved (a rebuild between
  // press and release would put another node under the pointer and the click would be lost). The bar opens after the click.
  const later = () => setTimeout(() => { A.down = false; if (A.pending) { A.pending = false; renderAiBar(ui); } }, 0);
  el.addEventListener('pointerdown', () => { A.down = true; }, true); document.addEventListener('pointerup', later, true); document.addEventListener('pointercancel', later, true);
  el.addEventListener('focusin', () => { if (A.focused) return; A.focused = true; if (A.down) A.pending = true; else renderAiBar(ui); });
  el.addEventListener('focusout', () => setTimeout(() => { const inside = el.contains(document.activeElement); if (!inside && A.focused && !A.down) { A.focused = false; renderAiBar(ui); } }, 140));
  // the hint line and the decision bar sit just above the bar, whatever its height
  let rt = 0; new ResizeObserver(() => { ui.app.style.setProperty('--aibar-h', el.offsetHeight + 'px'); clearTimeout(rt); rt = setTimeout(() => { if (el.offsetHeight > 170) ui.keepFit(); }, 180); }).observe(el);      // taller than the height the camera already allows for: keep an automatic fit valid
  return el;
}
const grow = (t) => { t.style.height = 'auto'; t.style.height = Math.min(96, Math.max(30, t.scrollHeight + 2)) + 'px'; };

export function renderAiBar(ui) {
  const A = ui.ai, el = A.el, h = ui.h, S = ui.S, step = S.step, ws = ui.ws; if (!el) return;
  if ((S.view === 'section' && step !== 'mix') || ui.legacyNav || ui.app.dataset.ui === '0' || step === 'site' || step === 'compose' || step === 'overview' || (ui.intro && ui.intro.open)) { el.hidden = true; return; }      // 01 has no resident command bar: what the designer states about the site is written in the Inspector      // Composition is an offline workspace: it has no command bar
  el.hidden = false;
  if (step === 'mix') { ui.mix.renderBar(A, el); return; }      // Phase 03.2: the same bar, about the scope, the mix or the member
  A.histBtn.hidden = false; A.input.disabled = false;
  const chat = ui.chat, P = chat.proposal, pv = ui.provider.describe(), live = ui.aiTarget(), d = A.drafts[step], pinned = d.text.trim() && d.target ? d.target : null, shown = P ? P.target : pinned || live, moved = !!pinned && !sameTarget(pinned, live);
  const state = barState(chat.phase, pv.live); el.dataset.state = state; el.dataset.step = step; el.dataset.live = String(pv.live); el.dataset.backend = pv.backend; el.dataset.target = shown.key;
  // status: the truth about the connection, one click for the detail
  A.status.replaceChildren(h('i', { class: 'dot ' + pv.state }), h('b', {}, 'Claude'), h('span', { 'data-ai-label': '' }, pv.label)); A.status.setAttribute('aria-expanded', String(!!A.info)); A.status.title = pv.detail || pv.label; A.status.dataset.state = pv.state;
  A.infoEl.hidden = !A.info;
  if (A.info) A.infoEl.replaceChildren(h('p', { 'data-ai-detail': '' }, pv.detail || 'A local server is connected.'),
    h('p', { class: 'sm' }, pv.backend === 'local' ? `Local server: ${pv.keyPresent ? 'a key is configured' : 'no key configured'} · model setting ${pv.model || '—'} (${pv.modelVerified ? 'verified' : 'not verified against the account'}) · requests to a provider this session: 0` : pv.backend === 'fixture' ? 'Fixture replies are written by hand for tests. They are not AI output.' : 'Selecting, clicking a suggestion and typing never send anything.'),
    h('p', { class: 'sm' }, h('a', { href: 'https://github.com/kaiyankay/planting-intelligence/blob/main/docs/phase-02-2/API_SETUP.md', target: '_blank', rel: 'noopener' }, 'How the AI connection is prepared and switched on')));
  // context chips: step, scope, what was clicked; then the working-area limit, always with its way out
  const out = [h('span', { class: 'chip step', 'data-chip': 'step' }, step === 'beds' && S.zones ? 'Zones' : STEP_NAME[step])];
  const pc = ui.project ? ui.project.contextLine() : ''; if (pc) out.push(h('button', { class: 'chipbtn', 'data-chip': 'project', title: 'The project context from the Intro travels with the conversation. Click to read or change it.', onclick: () => ui.setStage('intro') }, h('span', { class: 'ct' }, pc)));      // R3.1: one conversation chain
  // THE SITE'S STARTING BRIEF (project/brief.js): while conditions of it are not records yet, one button makes them records, each
  // an ASSUMPTION with the brief as its source. They are then listed, edited and removed in Conditions like any other record.
  { const SB = ui.siteBrief, used = ui.project && ui.project.d.intro && ui.project.d.intro.briefFrom, st = SB && used && used.siteId === SB.siteId ? briefState(ws, SB) : null;
    if (st && st.open.length && (step === 'conditions' || step === 'beds')) out.push(h('button', { class: 'chipbtn', 'data-chip': 'brief', 'data-brief-apply': String(st.open.length), title: `${SB.disclosure || ''} Adds ${st.open.length} condition record${st.open.length === 1 ? '' : 's'}, each marked as an assumption. Nothing about the soil or the terrain is stated.`.trim(), onclick: () => { const r = applyBrief(ws, SB); ws.save(); ui.hint(r.records.length ? `${r.records.length} condition record${r.records.length === 1 ? '' : 's'} added from the ${SB.hypothetical ? 'hypothetical ' : ''}brief, each as an assumption. Edit or remove them in Conditions.` : `Nothing was added: ${(r.skipped[0] && r.skipped[0].why) || 'the brief holds no condition'}.`, r.records.length ? 'info' : 'warn'); ui.applyAll(); } }, h('span', { class: 'ct' }, `Apply the ${SB.hypothetical ? 'hypothetical ' : ''}brief as conditions · ${st.open.length}`)));
    else if (st && st.total && st.applied && step === 'conditions') out.push(h('span', { class: 'chip', 'data-chip': 'brief', 'data-brief-applied': String(st.applied), title: SB.disclosure || '' }, h('span', { class: 'ct' }, `${SB.hypothetical ? 'Hypothetical brief' : 'Brief'}: ${st.applied} assumption${st.applied === 1 ? '' : 's'} recorded`))); }
  if (step === 'beds' && S.zones) out.push(h('span', { class: 'chip class', 'data-chip': 'priority', title: 'Design priority: the classification the zones are read by' }, h('span', { class: 'ct' }, 'Priority: ' + (ui.bed() ? ws.bedScheme(ui.bed()).schemeLabel : SCHEMES[ws.scheme].label))));
  for (const c of chips(shown)) out.push(h('span', { class: 'chip ' + c.kind, 'data-chip': c.kind, 'data-chip-id': c.id || '', title: c.label }, h('span', { class: 'ct' }, c.label),
    c.removable && !P && !moved ? h('button', { class: 'cx', 'aria-label': `Remove ${c.label}`, title: c.kind === 'scope' ? 'Clear the selection: the whole site again' : 'Remove', onclick: () => ui.aiRemoveChip(c) }, icon('x')) : null));
  const lock = ws.workAreaIds(), sel = S.sel, whole = !sel.length || sel.length === ui.allIds().length;
  if (lock) out.push(h('span', { class: 'chip lock', 'data-workarea': lock.join(','), title: 'A limit you set: new shapes are clipped to these lawns. Existing beds are not changed by it.' }, icon('lock'), h('span', { class: 'ct' }, `Limit: ${ws.describeIds(lock)}`), h('button', { class: 'link', 'data-lift-limit': '', onclick: () => ui.liftLimit() }, 'Lift')));
  else if (step === 'beds' && !whole && !P) out.push(h('button', { class: 'chipbtn', 'data-limit': '', title: 'Optional: clip new shapes to the selected lawns until you lift the limit. The selection alone never limits drawing.', onclick: () => ui.limitToSelection() }, icon('lock'), 'Limit work here'));
  if (step === 'site' && !sel.length) out.push(h('span', { class: 'tip', 'data-select-tip': '' }, 'click a lawn · Shift adds'));
  A.chips.replaceChildren(...out);
  // a draft keeps the target it was written for; a new selection never re-aims it silently
  A.pin.hidden = !moved || !!P;
  if (moved && !P) A.pin.replaceChildren(h('span', { 'data-ai-pinned': '' }, `Draft is for ${targetLabel(pinned)}. Now selected: ${targetLabel(live)}.`), h('button', { class: 'link', 'data-ai-retarget': '', onclick: () => ui.aiRetarget() }, 'Use the current selection'), h('button', { class: 'link', 'data-ai-clear': '', onclick: () => ui.aiClear() }, 'Clear draft'));
  // proposal card
  A.prop.hidden = !P;
  if (P) proposalCard(ui, A.prop, P);
  // guidance: one question, a few suggestions that the tools of this step can carry out, and the manual route
  const g = guidance(ws, shown, { tools: new Set(ui.assistant.list(step).map((t) => t.name)), proposal: !!P, beds: ws.beds.length, zones: step === 'beds' && !!S.zones }), hasRef = shown.refs.length > 0, open = !!P || A.focused || !!d.text.trim() || !!A.wide;      // a selection alone does not unfold the bar over the plan
  el.dataset.open = String(open); A.q.hidden = !open || moved; A.sugs.hidden = !open || moved || !!P;
  A.q.textContent = g.question; if (g.note && open) A.q.append(' ', h('small', {}, g.note));
  // while AI is not enabled the working route is by hand: it comes first, and questions that nothing could answer are left out
  const sugs = g.suggestions.filter((s) => pv.live || !s.ask).map((s) => h('button', { class: 'sug' + (s.kind === 'dismiss' ? ' quiet' : ''), 'data-suggest': s.label, 'data-kind': s.kind, title: s.kind === 'dismiss' ? s.title : 'Puts this into the box below for you to edit. Nothing is sent.', onclick: () => ui.aiSuggest(s) }, s.label)),
    hand = g.manual.map((m) => h('button', { class: 'sug hand', 'data-manual': m.id, title: 'By hand, with the tools of this page', onclick: () => ui.aiManual(m) }, m.label)), sep = sugs.length && hand.length ? [h('span', { class: 'sep', 'aria-hidden': 'true' })] : [];
  A.sugs.replaceChildren(...(pv.live ? [...sugs, ...sep, ...hand] : [...hand, ...sep, ...sugs])); A.sugs.dataset.order = pv.live ? 'suggest-first' : 'hand-first';
  // the draft: local, kept per step
  if (A.input.value !== d.text) A.input.value = d.text;
  A.input.placeholder = P ? (pv.live ? 'Say what to change, or apply the proposal…' : 'Apply or discard the proposal') : PLACEHOLDER[step === 'beds' && S.zones ? 'zones' : step]; grow(A.input);
  const has = !!d.text.trim(), busy = chat.busy;
  A.sendBtn.disabled = !pv.live || !has || busy; A.sendBtn.title = !pv.live ? 'AI is not enabled. Nothing is sent; the text stays here as a draft.' : busy ? 'Working…' : 'Send (Enter)'; A.sendBtn.textContent = P && pv.live ? 'Refine' : 'Send';
  A.keepBtn.hidden = !has || pv.live; A.input.disabled = busy;
  A.msg.hidden = !A.note; A.msg.textContent = A.note || ''; A.msg.dataset.kind = A.noteKind || 'info';
  // session notes: a drawer above the bar, capped, scrolling inside itself
  const n = chat.history.length; A.histBtn.replaceChildren(icon('describe')); if (n) A.histBtn.append(h('small', {}, String(n))); A.histBtn.setAttribute('aria-expanded', String(!!A.open)); A.histBtn.setAttribute('aria-label', `Session notes (${n})`);
  A.hist.hidden = !A.open;
  if (A.open) { const NAME = { user: 'You', draft: 'Draft kept', tool: 'Read', proposal: 'Proposal', applied: 'Applied', discarded: 'Dropped', error: 'Problem', assistant: 'Answer', note: 'Note' };
    A.hist.replaceChildren(h('header', {}, h('b', {}, 'Session notes'), h('small', {}, 'this window only; nothing is sent or stored elsewhere'), h('button', { class: 'x', 'aria-label': 'Close notes', onclick: () => { A.open = false; renderAiBar(ui); requestAnimationFrame(() => ui.relayout()); } }, '×')),
      n ? h('ol', {}, chat.history.map((e) => h('li', { class: e.kind, 'data-log': e.kind }, h('b', {}, NAME[e.kind] || e.kind), e.fixture ? h('span', { class: 'st fixture' }, 'fixture') : null, e.target ? h('small', {}, e.target) : null, h('p', {}, e.text)))) : h('p', { class: 'empty' }, 'Nothing yet. A draft you keep, and any proposal, is listed here.'));
    const ol = A.hist.querySelector('ol'); if (ol) ol.scrollTop = ol.scrollHeight; }
}

// A proposal: what would change, where, and whether it stays inside what was asked about. Drawn on the plan at the same time.
function proposalCard(ui, el, P) {
  const h = ui.h, d = P.delta, kv = (k, v) => h('span', { class: 'kv1' }, h('small', {}, k), v);
  el.dataset.ok = String(P.ok); el.dataset.aiProposal = P.id; el.dataset.scopeOk = String(P.scope.ok);
  el.replaceChildren(...[h('div', { class: 'ph' }, h('b', {}, 'Proposal'), P.fixture ? h('span', { class: 'st fixture', 'data-fixture': P.fixture, title: 'Scripted for a test. Not written by a model.' }, 'test fixture · not AI') : null, h('span', { class: 'ps', 'data-proposal-summary': '' }, P.summary)),
    P.ok ? h('div', { class: 'pd', 'data-proposal-delta': '' }, kv('Operations', String(P.ops.length)), d.beds.added.length + d.beds.changed.length + d.beds.removed.length ? kv('Bed area', `${d.bedsAreaDeltaM2 >= 0 ? '+' : '−'}${ui.fmt(Math.abs(d.bedsAreaDeltaM2), 1)} m²`) : null, d.records.length ? kv('Cells', String(d.records.reduce((a, r) => a + r.cells, 0))) : null, d.classes.before !== d.classes.after ? kv('Classes', `${d.classes.before} → ${d.classes.after}`) : null, kv('Scope', targetLabel(P.target)),
      h('span', { class: 'key' }, h('i', { class: 'k ex' }), 'existing', h('i', { class: 'k ad' }), 'added', h('i', { class: 'k rm' }), 'removed')) : null,
    P.message ? h('p', { class: 'pm' }, P.message) : null,
    !P.ok ? h('p', { class: 'pe', 'data-proposal-error': P.error.code }, P.error.message) : null,
    P.ok && !P.scope.ok ? h('p', { class: 'pe', 'data-scope-mismatch': '' }, `Beyond what was selected: ${P.scope.reasons.join('; ')}.`) : null,
    h('div', { class: 'acts' }, P.ok && P.scope.ok ? h('button', { class: 'btn pri', 'data-ai-apply': '', onclick: () => ui.aiApply() }, 'Apply') : null,
      P.ok && !P.scope.ok ? h('button', { class: 'btn', 'data-ai-apply-scope': '', title: 'Apply although it reaches outside the selection', onclick: () => ui.aiApply({ allowScope: true }) }, 'Apply to that scope too') : null,
      h('button', { class: 'btn', 'data-ai-discard': '', onclick: () => ui.aiDiscard() }, 'Discard'), h('small', {}, P.ok ? 'One step; Undo takes all of it back.' : 'Nothing can be applied.'))].filter(Boolean));
}
