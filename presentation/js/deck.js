// Narrative · the deck in Presentation Mode: pages, steps, keys, notes.
//
// A talk, not a website. One page stands on the screen at a time (no scrolling, the wheel never turns a page). Turning
// forward to a page plays its whole sequence at once, with no click, at the page's own pace, and stops on its complete
// final board: it never loops and never turns to the next page by itself. Turning back shows the final board.
//
// Presentation Mode (html.presenting, the default) hides the site's bar and every control: the board has the whole screen.
// The chapters come back with G, or when the pointer rests at the top edge. P or Esc leaves Presentation Mode for the
// site (its bar, the step dots, Pause and Replay); P or the bar's Present button goes back.
//
//   → ↓ PageDown            next page              ← ↑ PageUp           previous page
//   Space · K               pause / resume the page (on the Demo page: play / pause the film)
//   R                       replay the page        E                    end of the page: its final board now
//   Shift+→ / Shift+←       one step on / back inside the page (the page then waits)
//   1–7 · Home · End        a page                 G chapters           N notes · S sources
//   F / F5                  full screen            B / . blank screen   P Presentation Mode on / off
//
// A deep link ?scene=llm&step=3 holds that step (for checking a drawing, never needed in a talk).
//
// A scene object: { id, n, label, title, root, steps, dwell: [ms per step], tail (ms after the last step until the page
//                   is complete), setStep(i, { instant, from }), enter(), replay(), leave(), toggle() (Demo), notes, refs }
// Parts of a scene can name the steps they are present on: data-show="2-" | "1-3" | "0,4" (the deck sets data-on).
import { clock, after } from './clock.js';
export { clock };

export const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const q = new URLSearchParams(location.search);

function shows(spec, i) {
  return String(spec).split(',').some((part) => { const m = part.trim().match(/^(\d+)?(-)?(\d+)?$/); if (!m) return false;
    const a = m[1] === undefined ? 0 : +m[1], b = m[2] ? (m[3] === undefined ? Infinity : +m[3]) : a; return i >= a && i <= b; });
}
const icon = { pause: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3.2 2.2v7.6M8.8 2.2v7.6"/></svg>', play: '<svg viewBox="0 0 12 12" aria-hidden="true"><path class="f" d="M3.4 2.1l6.4 3.9-6.4 3.9z"/></svg>',
  replay: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.6 6.4a3.6 3.6 0 1 0 1.1-2.8"/><path class="f" d="M2.2 1.6l.2 3.1 3-.7z"/></svg>', end: '<svg viewBox="0 0 12 12" aria-hidden="true"><path class="f" d="M2.2 2.4l5 3.6-5 3.6z"/><path d="M9.6 2.2v7.6"/></svg>' };

export function createDeck(scenes) {
  const html = document.documentElement, nav = document.querySelector('.bar nav'), pageno = document.querySelector('.pageno'), ctl = document.querySelector('.present');
  const dots = ctl.querySelector('.dots'), bPause = ctl.querySelector('[data-do="toggle"]'), bReplay = ctl.querySelector('[data-do="replay"]'), bEnd = ctl.querySelector('[data-do="end"]');
  const pmark = document.querySelector('.paused-mark');
  const panel = document.querySelector('.notes'), panelBody = panel.querySelector('.body'), blank = document.querySelector('.blank');
  const played = new Set(), bar = document.querySelector('.bar');
  let cur = -1, step = 0, timer = null, status = 'complete', held = [], mode = 'notes', linked = false;
  bReplay.innerHTML = `${icon.replay}<span>Replay</span>`; bEnd.innerHTML = `${icon.end}<span>End</span>`;

  scenes.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `${s.n ? `<i>${s.n}</i>` : ''}<span>${s.label}</span>`; b.setAttribute('aria-label', s.title); b.addEventListener('click', () => go(i)); nav.append(b); s.navBtn = b;
    s.root.inert = true; s.root.setAttribute('aria-hidden', 'true'); });

  // ---------------------------------------------------------------------------------------------- what the page shows
  function paintStep(s, i) {
    const root = s.root; root.dataset.step = i;
    root.querySelectorAll('[data-show]').forEach((el) => { if (el.closest('[data-scene]') !== root) return; el.toggleAttribute('data-on', shows(el.dataset.show, i)); });
  }
  function show(i, { instant = false, from = step } = {}) {
    const s = scenes[cur]; i = Math.max(0, Math.min(s.steps - 1, i)); step = i;
    paintStep(s, i); s.setStep?.(i, { instant: instant || reduced(), from }); quicken(s);
    [...dots.children].forEach((d, j) => { d.setAttribute('aria-current', j === i ? 'true' : 'false'); d.classList.toggle('done', j < i); });
  }
  // the CSS transitions and Web Animations a step starts run at the page's pace too (they start on the next frames)
  function quicken(s) { const r = s.pace || 1; if (r === 1) return; const go = () => s.root.getAnimations({ subtree: true }).forEach((a) => { if (a.playbackRate !== r) a.playbackRate = r; });
    requestAnimationFrame(() => { go(); requestAnimationFrame(go); }); setTimeout(go, 120); setTimeout(go, 400); }
  // ---------------------------------------------------------------------------------------------- playing
  function setStatus(v) {
    status = v; ctl.dataset.status = v; document.body.dataset.status = v;
    pmark.textContent = v === 'paused' ? 'Paused · Space plays on' : v === 'held' ? 'Held · Space plays on' : '';
    const p = v === 'playing';
    bPause.innerHTML = p ? `${icon.pause}<span>Pause</span>` : `${icon.play}<span>Resume</span>`;
    bPause.title = p ? 'Pause this page (Space)' : 'Resume this page (Space)'; bPause.hidden = v === 'complete'; bEnd.hidden = v === 'complete';
  }
  const dwell = (s, i) => (s.dwell && s.dwell[i]) || 2600;
  function schedule() {
    timer?.cancel(); timer = null; if (status !== 'playing') return; const s = scenes[cur];
    if (step < s.steps - 1) timer = after(dwell(s, step), () => { show(step + 1, { from: step }); schedule(); });
    else timer = after(s.tail || 0, () => setStatus('complete'));
  }
  // the Web Animations and CSS transitions running on the page are held with the clock
  function holdMotion() { const root = scenes[cur]?.root; held = root ? root.getAnimations({ subtree: true }).filter((a) => a.playState === 'running') : []; held.forEach((a) => a.pause()); }
  function freeMotion() { held.forEach((a) => { try { a.play(); } catch { /* an animation the page has since cancelled */ } }); held = []; }
  function release() { if (clock.paused) { freeMotion(); clock.resume(); } }
  function pause() { if (status !== 'playing') return; clock.pause(); holdMotion(); setStatus('paused'); }
  function resume() {
    if (status === 'paused') { freeMotion(); clock.resume(); setStatus('playing'); }
    else if (status === 'held') { setStatus('playing'); schedule(); }
  }
  function toggle() { const s = scenes[cur]; if (s.toggle) { s.toggle(); return; } if (status === 'playing') pause(); else resume(); }
  function replay() { const s = scenes[cur]; timer?.cancel(); release(); s.leave?.(); setStatus('playing'); show(0, { instant: true }); s.replay?.(); schedule(); }
  function end() { const s = scenes[cur]; timer?.cancel(); release(); s.leave?.(); show(s.steps - 1, { instant: true }); setStatus('complete'); }
  // a hand on the page (a dot, a step key, a control of the figure): the page waits at the state the hand gave it
  function hold() { if (status === 'complete') return; timer?.cancel(); timer = null; release(); setStatus('held'); }
  function stepBy(d) { const s = scenes[cur], to = Math.max(0, Math.min(s.steps - 1, step + d)); if (to === step) return; hold(); show(to, { instant: d < 0, from: step }); setStatus(to === s.steps - 1 ? 'complete' : 'held'); }
  function stepTo(j) { const s = scenes[cur]; if (j === step) return; hold(); show(j, { instant: j < step || j > step + 1, from: step }); setStatus(j === s.steps - 1 ? 'complete' : 'held'); }

  // ---------------------------------------------------------------------------------------------- pages
  function enter(i, { back = false } = {}) {
    if (i === cur) return; const prev = scenes[cur];
    timer?.cancel(); timer = null; release();
    if (prev) { prev.leave?.(); prev.root.classList.remove('on'); prev.root.inert = true; prev.root.setAttribute('aria-hidden', 'true'); }
    cur = i; const s = scenes[i]; clock.rate = s.pace || 1;
    s.root.classList.add('on'); s.root.inert = false; s.root.removeAttribute('aria-hidden');
    scenes.forEach((x, j) => x.navBtn.setAttribute('aria-current', j === i ? 'step' : 'false'));
    pageno.textContent = `${String(i + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
    document.body.dataset.scene = s.id; ctl.hidden = !!s.toggle; dots.hidden = s.steps < 2; dots.innerHTML = '';
    for (let j = 0; j < s.steps; j++) { const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', `Step ${j + 1} of ${s.steps}`); d.addEventListener('click', () => stepTo(j)); dots.append(d); }
    s.enter?.();
    if (!linked && q.get('scene') === s.id && q.has('step')) { linked = true; played.add(i); show(+q.get('step'), { instant: true }); setStatus(step === s.steps - 1 ? 'complete' : 'held'); }
    // turning back, or reduced motion: the final board at once. Turning forward: the page plays, every time, with no click.
    // a still page (s.still) stands on its final board at once, every time
    else if (back || reduced() || s.still) { played.add(i); show(s.steps - 1, { instant: true }); setStatus('complete'); }
    else { played.add(i); show(0, { instant: true }); setStatus(s.steps > 1 || s.tail ? 'playing' : 'complete'); schedule(); }
    // the board arrives: its title and figure enter once (css: .scene.arrive)
    s.root.classList.remove('arrive'); void s.root.offsetWidth; s.root.classList.add('arrive');
    if (history.replaceState) history.replaceState(null, '', `${location.pathname}${location.search}#${s.id}`);
    if (panel.classList.contains('open')) paintNotes();
  }
  const go = (i, o) => { if (typeof i === 'string') i = scenes.findIndex((x) => x.id === i); i = Math.max(0, Math.min(scenes.length - 1, i)); if (i !== cur) enter(i, o); };
  const next = () => go(cur + 1), prev = () => go(cur - 1, { back: true });

  // ---------------------------------------------------------------------------------------------- notes and sources
  function paintNotes() {
    const s = scenes[cur]; if (!s) return; panel.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode ? 'true' : 'false'));
    panelBody.innerHTML = `<h2>${s.n ? s.n + ' · ' : ''}${s.label}</h2><h3>${s.title}</h3>` + (mode === 'notes'
      ? `<p>${s.notes || ''}</p><p class="time">${s.time || ''}</p>${s.keys ? `<section><h2>On this page</h2><p>${s.keys}</p></section>` : ''}<section><h2>Presenter keys</h2><p class="keys"><kbd>→</kbd> <kbd>PgDn</kbd> next page · <kbd>←</kbd> <kbd>PgUp</kbd> previous page · <kbd>Space</kbd> pause / resume · <kbd>R</kbd> replay · <kbd>E</kbd> final board · <kbd>Shift</kbd>+<kbd>→</kbd> one step · <kbd>G</kbd> chapters · <kbd>F</kbd> full screen · <kbd>B</kbd> blank · <kbd>P</kbd> Presentation Mode on / off</p><p class="time">Build: presentation design correction, 2026-12-10</p></section>`
      : `${s.refs || '<p>No external source on this page.</p>'}`);
  }
  function toggleNotes(m) { if (panel.classList.contains('open') && mode === m) { panel.classList.remove('open'); return; } mode = m; panel.classList.add('open'); paintNotes(); }
  panel.querySelector('.close').addEventListener('click', () => panel.classList.remove('open'));
  panel.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { mode = b.dataset.mode; paintNotes(); }));
  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => toggleNotes(b.dataset.open)));
  bPause.addEventListener('click', toggle); bReplay.addEventListener('click', replay); bEnd.addEventListener('click', end);

  // ---------------------------------------------------------------------------------------------- the speaker's hands
  // a control pressed on a figure holds the page at what the hand chose
  addEventListener('pointerdown', (e) => { if (e.target.closest?.('[data-scene] button, [data-scene] [role="slider"], [data-scene] input')) hold(); }, true);
  // after a click the control gives the focus back, so the presenter's keys keep turning pages (keyboard focus is kept)
  addEventListener('pointerup', (e) => { const c = e.target.closest?.('button, a, video, summary'); if (c) requestAnimationFrame(() => { if (document.activeElement === c) c.blur(); }); }, true);
  const typing = (t) => t.closest && t.closest('input, select, textarea, [contenteditable], [role="slider"]');
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else html.requestFullscreen?.().catch(() => {}); };
  addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'F5' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); present(true); fullscreen(); return; }   // a clicker's "start show" key, never a reload
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (k === 'Escape') { if (panel.classList.contains('open')) panel.classList.remove('open'); else if (!blank.hidden) blank.hidden = true; else if (chapters) setChapters(false); else if (presenting() && !document.fullscreenElement) present(false); document.activeElement?.blur?.(); return; }
    if (typing(e.target)) return;
    const onButton = e.target.closest && e.target.closest('button, a');
    if (!blank.hidden && k !== 'b' && k !== 'B' && k !== '.') { blank.hidden = true; e.preventDefault(); return; }
    if (e.shiftKey && (k === 'ArrowRight' || k === 'ArrowLeft')) { e.preventDefault(); stepBy(k === 'ArrowRight' ? 1 : -1); return; }
    if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown') { e.preventDefault(); if (!e.repeat) next(); }
    else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp') { e.preventDefault(); if (!e.repeat) prev(); }
    else if (k === ' ' || k === 'Spacebar') { if (onButton) return; e.preventDefault(); if (!e.repeat) toggle(); }
    else if (k === 'k' || k === 'K') toggle();
    else if (k === 'p' || k === 'P') present(!presenting());
    else if (k === 'g' || k === 'G') setChapters(!chapters);
    else if (k === 'r' || k === 'R') replay();
    else if (k === 'e' || k === 'E') end();
    else if (k === 'Home') { e.preventDefault(); go(0); }
    else if (k === 'End') { e.preventDefault(); go(scenes.length - 1); }
    else if (k === 'n' || k === 'N') toggleNotes('notes');
    else if (k === 's' || k === 'S') toggleNotes('refs');
    else if (k === 'f' || k === 'F') { present(true); fullscreen(); }
    else if (k === 'b' || k === 'B' || k === '.') blank.hidden = !blank.hidden;
    else if (/^[1-9]$/.test(k) && +k <= scenes.length) go(+k - 1);
  });
  // the controls and the cursor step out of the picture while nobody moves the mouse
  let idle = 0; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2400); };
  addEventListener('pointermove', wake, { passive: true }); wake();
  // ---------------------------------------------------------------------------------------------- one sheet, any window
  // the 1440 × 900 sheet is scaled to the window; outside Presentation Mode it sits below the site's bar
  const sheet = document.getElementById('deck'); sheet.append(pageno, pmark);
  function fit() { const top = html.classList.contains('presenting') ? 0 : bar.offsetHeight;
    html.style.setProperty('--fit', Math.min(innerWidth / 1440, (innerHeight - top) / 900).toFixed(4)); html.style.setProperty('--fit-top', `${top}px`); }
  addEventListener('resize', fit);
  // ---------------------------------------------------------------------------------------------- Presentation Mode
  // on by default; the site (bar, dots, Pause, Replay) with P or Esc. The chapters: G, or the pointer resting at the top edge.
  let chapters = false, edge = 0;
  const presenting = () => html.classList.contains('presenting');
  function setChapters(v) { chapters = v; html.classList.toggle('chapters', v); }
  function present(v) { html.classList.toggle('presenting', v); setChapters(false); fit(); dispatchEvent(new Event('resize')); try { sessionStorage.setItem('pi-present', v ? '1' : '0'); } catch { /* private window */ } }
  addEventListener('pointermove', (e) => { if (!presenting()) return; clearTimeout(edge);
    // the top edge calls the chapters only in full screen: in a window the pointer crosses it on its way to the tabs
    if (e.clientY < 14 && !chapters && innerHeight >= screen.height - 4) edge = setTimeout(() => setChapters(true), 260);
    else if (chapters && !bar.contains(e.target) && e.clientY > bar.offsetHeight + 40) edge = setTimeout(() => setChapters(false), 700); }, { passive: true });
  nav.addEventListener('click', () => { if (presenting()) setChapters(false); });
  document.querySelector('[data-do="present"]')?.addEventListener('click', () => present(true));
  let stored = null; try { stored = sessionStorage.getItem('pi-present'); } catch { /* private window */ }
  present(q.get('present') !== '0' && stored !== '0');

  // start: a named page in the address, else the first
  const want = q.get('scene') || location.hash.slice(1), at = Math.max(0, scenes.findIndex((s) => s.id === want));
  enter(at);
  return { go, next, prev, pause, resume, toggle, replay, end, hold, stepBy, stepTo, present, get presenting() { return presenting(); }, get status() { return status; }, get scene() { return scenes[cur]; }, get step() { return step; }, played, scenes };
}

// a cancellable list of timed actions inside one step, on the presentation clock: run([[0, fn], [600, fn]]);
// instant (or reduced motion) runs all of them at once
export function sequence() {
  let ts = [];
  return { run(list, instant = false) { this.stop(); for (const [t, fn] of list) { if (instant || reduced()) fn(true); else ts.push(after(t, () => fn(false))); } }, stop() { ts.forEach((t) => t.cancel()); ts = []; } };
}
