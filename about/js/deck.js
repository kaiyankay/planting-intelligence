// Narrative · the deck in Presentation Mode: pages, steps, keys, notes.
//
// A WEBSITE (Kay, 2026-12-12; html.scroll): the chapters follow one another down the page; each one holds still on the
// screen while the reader scrolls through its steps (stepH of the window's height each, half by default), and the drawing
// plays each step as it is reached; its sentences travel past on a reel (travel()). No bar: a rail of chapter marks at
// the right edge and a button to the next chapter. The talk below is kept only behind ?present=1, for checking a board.
//
// In a talk one page stands on the screen at a time (no scrolling, the wheel never turns a page). Turning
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
//   1–7 · Home · End        a chapter                              G chapters           N notes · S sources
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
  const html = document.documentElement, nav = Object.assign(document.createElement('nav'), { className: 'rail' }), pageno = document.querySelector('.pageno'), ctl = document.querySelector('.present');
  const dots = ctl.querySelector('.dots'), bPause = ctl.querySelector('[data-do="toggle"]'), bReplay = ctl.querySelector('[data-do="replay"]'), bEnd = ctl.querySelector('[data-do="end"]');
  const pmark = document.querySelector('.paused-mark');
  const panel = document.querySelector('.notes'), panelBody = panel.querySelector('.body'), blank = document.querySelector('.blank');
  const played = new Set(), bar = document.querySelector('.bar');
  let cur = -1, step = 0, timer = null, status = 'complete', held = [], mode = 'notes', linked = false;
  bReplay.innerHTML = `${icon.replay}<span>Replay</span>`; bEnd.innerHTML = `${icon.end}<span>End</span>`;

  // every page stands in a track of its own: in the website the track is as tall as the page's steps need, and the page holds
  // still in it (sticky) while they are scrolled through; in a talk the track and its stage take no room at all
  scenes.forEach((s) => { const track = document.createElement('div'), stage = document.createElement('div'); track.className = 'track'; stage.className = 'stage';
    track.style.setProperty('--n', s.steps); track.style.setProperty('--sh', s.stepH || .5); track.dataset.for = s.id; s.root.before(track); track.append(stage); stage.append(s.root); s.track = track; s.stage = stage; });
  const scrolling = () => !html.classList.contains('presenting');
  // DEVICES (2026-12-14). assets/device.js names the screen (html[data-dev]); every branch below asks for it first, so the
  // desktop runs exactly as before. tablet-l keeps the scaled board, made for a finger (TOUCH, below). phone-p, phone-l and
  // tablet-p READ (html.rd, css/devices.css): no --fit, the sheet is the window's width, the chapters in normal flow, the
  // page scrolls natively, and a chapter's drawing plays its sequence once as it comes into view (READING, below).
  const DEV = () => (window.PIDevice && window.PIDevice.dev) || 'desktop';
  const reading = () => scrolling() && /^(phone-p|phone-l|tablet-p)$/.test(DEV());
  // per chapter, while reading: fresh (not yet played) · playing · done (on its final board); how much of its drawing is seen
  const rd = { state: scenes.map(() => 'fresh'), vis: scenes.map(() => 0), at: -1, lastY: 0, anchor: null, bar: false };
  const cue = document.createElement('button'); cue.type = 'button'; cue.className = 'cue'; cue.setAttribute('aria-label', 'Next chapter');
  cue.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/></svg>'; document.body.append(cue);
  cue.addEventListener('click', () => go(cur + 1));
  // the chapters, as a quiet rail at the right edge (there is no bar): a mark for each, its name on hover
  nav.setAttribute('aria-label', 'Chapters'); document.body.append(nav);
  scenes.forEach((s, i) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<span>${s.label}</span>`; b.setAttribute('aria-label', `${s.n} ${s.label}`); b.addEventListener('click', () => go(i)); nav.append(b); s.navBtn = b;
    s.root.inert = true; s.root.setAttribute('aria-hidden', 'true'); });

  // ---------------------------------------------------------------------------------------------- what the page shows
  function paintStep(s, i) {
    const root = s.root; root.dataset.step = i; root.toggleAttribute('data-final', i >= s.steps - 1);
    root.querySelectorAll('[data-show]').forEach((el) => { if (el.closest('[data-scene]') !== root) return; el.toggleAttribute('data-on', shows(el.dataset.show, i)); });
    // the sentence of the chapter's paragraph that belongs to this step is read in ink (chapter.js)
    root.querySelectorAll('[data-lit]').forEach((el) => el.toggleAttribute('data-lit-on', shows(el.dataset.lit, i)));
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
    if (v !== 'playing' && reading()) rdSettled();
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
  function enter(i, { back = false, at = 0 } = {}) {
    if (i === cur) return; const prev = scenes[cur];
    timer?.cancel(); timer = null; release();
    if (prev) { prev.leave?.(); prev.root.classList.remove('on'); prev.root.inert = true; prev.root.setAttribute('aria-hidden', 'true');
      // in the website the page left behind stays in view: it is set at the step it was left at, finished (no sequence half run)
      if (scrolling()) { paintStep(prev, step); prev.setStep?.(step, { instant: true }); } }
    cur = i; const s = scenes[i]; clock.rate = s.pace || 1;
    s.root.classList.add('on'); s.root.inert = false; s.root.removeAttribute('aria-hidden');
    scenes.forEach((x, j) => x.navBtn.setAttribute('aria-current', j === i ? 'step' : 'false'));
    pageno.textContent = `${String(i + 1).padStart(2, '0')} / ${String(scenes.length).padStart(2, '0')}`;
    document.body.dataset.scene = s.id; ctl.hidden = !!s.toggle; dots.hidden = s.steps < 2; dots.innerHTML = '';
    for (let j = 0; j < s.steps; j++) { const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', `Step ${j + 1} of ${s.steps}`); d.addEventListener('click', () => stepTo(j)); dots.append(d); }
    s.enter?.();
    document.body.toggleAttribute('data-last', i === scenes.length - 1);
    if (scrolling()) { played.add(i); show(at, { instant: true }); setStatus(step === s.steps - 1 ? 'complete' : 'held');
      if (history.replaceState) history.replaceState(null, '', `${location.pathname}${location.search}#${s.id}`); return; }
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
  const trackTop = (s) => s.track.offsetTop;   // #deck is static: the tracks' own offsets are the page's
  // where the stop of step k is: a chapter's first stop is its start, the others stand in their step where its drawing and
  // its sentence are both in place
  const stepY = (s, k) => trackTop(s) + (k ? (k + .45) * (s.stepH || .5) * innerHeight : 0);
  const go = (i, o) => { if (typeof i === 'string') i = scenes.findIndex((x) => x.id === i); i = Math.max(0, Math.min(scenes.length - 1, i));
    if (reading()) { rdGo(i, o); return; }
    // in the website a chapter is reached by scrolling to it; the page then plays as the reader scrolls on
    if (scrolling()) { const y = stepY(scenes[i], o?.end ? scenes[i].steps - 1 : 0); if (o?.jump) scrollTo(0, y); else glide(y); return; }
    if (i !== cur) enter(i, o); };
  const next = () => go(cur + 1), prev = () => go(cur - 1, { back: true });

  // ---------------------------------------------------------------------------------------------- notes and sources
  function paintNotes() {
    // from the foot of the site: the sources of every chapter, in order
    if (mode === 'all') { panelBody.innerHTML = scenes.map((x) => `<section><h2>${x.n} · ${x.label}</h2>${x.refs || '<p>No external source on this page.</p>'}</section>`).join(''); return; }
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
  addEventListener('pointerdown', (e) => { const c = e.target.closest?.('[data-scene] button, [data-scene] [role="slider"], [data-scene] input'); if (!c) return;
    if (reading() && (cur < 0 || !scenes[cur].root.contains(c) || c.closest('.rd-foot, .dv-pager'))) return; hold(); }, true);
  // after a click the control gives the focus back, so the presenter's keys keep turning pages (keyboard focus is kept)
  addEventListener('pointerup', (e) => { const c = e.target.closest?.('button, a, video, summary'); if (c) requestAnimationFrame(() => { if (document.activeElement === c) c.blur(); }); }, true);
  const typing = (t) => t.closest && t.closest('input, select, textarea, [contenteditable], [role="slider"]');
  const fullscreen = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else html.requestFullscreen?.().catch(() => {}); };
  addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'F5' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); present(true); fullscreen(); return; }   // a clicker's "start show" key, never a reload
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (k === 'Escape' && !dvList.hidden) { listOpen(false); return; }
    if (k === 'Escape') { if (panel.classList.contains('open')) panel.classList.remove('open'); else if (!blank.hidden) blank.hidden = true; else if (chapters) setChapters(false); else if (presenting() && !document.fullscreenElement) present(false); document.activeElement?.blur?.(); return; }
    if (typing(e.target)) return;
    const onButton = e.target.closest && e.target.closest('button, a');
    // in the website the page scrolls as any page does; → and ← go to the next and the previous chapter
    // reading (phones, iPad upright): the keys scroll the page as the browser does; → and ← still go from chapter to chapter
    if (reading() && blank.hidden) {
      if (k === 'ArrowRight') { e.preventDefault(); go(rd.at + 1); } else if (k === 'ArrowLeft') { e.preventDefault(); go(rd.at - 1); }
      else if (/^[1-9]$/.test(k) && +k <= scenes.length) go(+k - 1); else if (k === 's' || k === 'S') toggleNotes('refs');
      return; }
    if (scrolling() && blank.hidden) {
      if (k === 'ArrowDown' || k === 'PageDown' || (k === ' ' && !e.shiftKey && !onButton)) { e.preventDefault(); stopTo(1); return; }
      if (k === 'ArrowUp' || k === 'PageUp' || (k === ' ' && e.shiftKey && !onButton)) { e.preventDefault(); stopTo(-1); return; }
      if (k === 'Home' || k === 'End') { e.preventDefault(); const a = stops(); scrollTo(0, k === 'Home' ? a[0] : a[a.length - 1]); return; }
      if (k === 'ArrowRight') { e.preventDefault(); go(cur + 1); } else if (k === 'ArrowLeft') { e.preventDefault(); go(cur - 1); }
      else if (k === 'r' || k === 'R') go(cur); else if (k === 'e' || k === 'E') go(cur, { end: true });
      else if (k === 'n' || k === 'N') toggleNotes('notes'); else if (k === 's' || k === 'S') toggleNotes('refs');
      else if (/^[1-9]$/.test(k) && +k <= scenes.length) go(+k - 1);
      return; }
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
    // 1–7 a chapter by its number (the cover is 0); a deck without numbers by its place
    else if (/^[0-9]$/.test(k)) { const j = scenes.findIndex((x) => (x.n || '00') === k.padStart(2, '0')); if (j >= 0) go(j); else if (+k >= 1 && +k <= scenes.length) go(+k - 1); }
  });
  // the controls and the cursor step out of the picture while nobody moves the mouse
  let idle = 0; const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => document.body.classList.add('idle'), 2400); };
  addEventListener('pointermove', wake, { passive: true }); wake();
  // ---------------------------------------------------------------------------------------------- one sheet, any window
  // the 1440 × 900 sheet is scaled to the window; outside Presentation Mode it sits below the site's bar
  const sheet = document.getElementById('deck'); sheet.append(pageno, pmark);
  // with the Adjust panel open the sheet keeps to the room left of it
  // in the website the sheet keeps a strip free at the foot of the screen for the button to the next chapter
  function fit() { html.classList.toggle('rd', reading());
    // reading: the sheet is the window's width and is never scaled
    if (reading()) { html.style.setProperty('--side', '0px'); html.style.setProperty('--fit', '1'); html.style.setProperty('--fit-top', '0px'); return; }
    const top = html.classList.contains('presenting') ? 0 : bar.offsetHeight, side = html.classList.contains('adjusting') ? 360 : 0, foot = 0;
    html.style.setProperty('--side', `${side}px`); html.style.setProperty('--fit', Math.min((innerWidth - side) / 1440, (innerHeight - top - foot) / 900).toFixed(4)); html.style.setProperty('--fit-top', `${top}px`); }
  addEventListener('resize', fit);
  // ---------------------------------------------------------------------------------------------- Presentation Mode
  // on by default; the site (bar, dots, Pause, Replay) with P or Esc. The chapters: G, or the pointer resting at the top edge.
  let chapters = false, edge = 0;
  const presenting = () => html.classList.contains('presenting');
  function setChapters(v) { chapters = v; html.classList.toggle('chapters', v); }
  function present(v) { const was = presenting(); html.classList.toggle('presenting', v); html.classList.toggle('scroll', !v); setChapters(false); fit(); dispatchEvent(new Event('resize')); try { sessionStorage.setItem('pi-present', v ? '1' : '0'); } catch { /* private window */ }
    if (cur < 0 || was === v) return; const c = cur;
    // a talk takes over at the page that was being read, on its final board; the website opens again at that chapter
    if (v) { scenes.forEach((s, j) => { if (j !== c) { s.root.inert = true; s.root.classList.remove('on'); } }); cur = -1; enter(c, { back: true }); }
    else { scenes.forEach((s) => { s.root.inert = false; }); requestAnimationFrame(() => { go(c, { jump: true }); sync(); }); } }
  addEventListener('pointermove', (e) => { if (!presenting()) return; clearTimeout(edge);
    // the top edge calls the chapters only in full screen: in a window the pointer crosses it on its way to the tabs
    if (e.clientY < 14 && !chapters && innerHeight >= screen.height - 4) edge = setTimeout(() => setChapters(true), 260);
    else if (chapters && !bar.contains(e.target) && e.clientY > bar.offsetHeight + 40) edge = setTimeout(() => setChapters(false), 700); }, { passive: true });
  nav.addEventListener('click', () => { if (presenting()) setChapters(false); });
  document.querySelector('[data-do="present"]')?.addEventListener('click', () => present(true));
  let stored = null; try { stored = sessionStorage.getItem('pi-present'); } catch { /* private window */ }
  // the Narrative is a website (Kay, 2026-12-12): the talk is kept only behind ?present=1, for checking a board whole
  void stored; present(q.get('present') === '1');

  // start: a named page in the address, else the first
  const want = q.get('scene') || location.hash.slice(1), at = Math.max(0, scenes.findIndex((s) => s.id === want));
  // ---------------------------------------------------------------------------------------------- the website: scrolling
  // the step of a page follows how far its track has been scrolled: one step for every half screen
  function sync() {
    ticking = false; if (!scrolling()) return; if (reading()) { rdSync(); return; } const mid = innerHeight / 2;
    let i = scenes.findIndex((s) => { const r = s.track.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    // past the last chapter (the close of the site) the last chapter is the one being read
    if (i < 0) i = scenes[scenes.length - 1].track.getBoundingClientRect().bottom <= mid ? scenes.length - 1 : Math.max(0, cur);
    const s = scenes[i], d = -s.track.getBoundingClientRect().top, want = Math.max(0, Math.min(s.steps - 1, Math.floor(d / (innerHeight * (s.stepH || .5)))));
    if (i !== cur) enter(i, { at: want });
    else if (want !== step) show(want, { instant: want < step || want > step + 1, from: step });
    document.body.toggleAttribute('data-final', step >= scenes[cur].steps - 1);
    travel();
  }
  // ---------------------------------------------------------------------------------------------- words on the scroll
  // every page in view: its reel of sentences moves with the scroll (chapter.js beats). The sentences stand one under
  // another; while the steps a sentence belongs to are scrolled through it holds at the reading line, and between two
  // sentences the reel slides on to the next, in step with the scroll. The sentences around it stay readable, quieter.
  // A page that moves sideways (s.onScroll) is told how far its steps have been scrolled, as a number of steps.
  function lay() {}
  // each reel's sentences and where they stand, measured once (again on resize and when the fonts have come in)
  const measure = (s) => [...s.root.querySelectorAll('.reel')].map((reel) => { const bs = [...reel.children];
    return { reel, bs, A: bs.map((b) => +b.dataset.a), B: bs.map((b) => Math.min(+b.dataset.b, s.steps - 1)), y: bs.map((b) => b.offsetTop + b.offsetHeight / 2) }; });
  const remeasure = () => { scenes.forEach((s) => { s.reels = null; }); travel(); };
  document.fonts?.ready?.then(remeasure);
  function travel() {
    if (reading()) return;   // reading: the sentences stand as paragraphs, nothing travels
    const H = innerHeight;
    scenes.forEach((s) => { const r = s.track.getBoundingClientRect(); if (r.bottom < -H || r.top > 2 * H) return; const p = -r.top / ((s.stepH || .5) * H);
      (s.reels ||= measure(s)).forEach(({ reel, bs, A, B, y }) => {
        // knots: each sentence held from a quarter into its first step to most of the way through its last
        const knots = bs.flatMap((b, k) => [[A[k] + .2, y[k]], [B[k] + .75, y[k]]]); let at = knots[0][1];
        for (let j = 0; j < knots.length; j++) { if (p >= knots[j][0]) at = knots[j][1]; if (j < knots.length - 1 && p >= knots[j][0] && p < knots[j + 1][0]) { const t = (p - knots[j][0]) / (knots[j + 1][0] - knots[j][0]), e = t * t * (3 - 2 * t); at = knots[j][1] + (knots[j + 1][1] - knots[j][1]) * e; break; } }
        reel.style.transform = `translateY(${(-at).toFixed(1)}px)`;
        bs.forEach((b, k) => { const far = p < A[k] ? A[k] - p : p > B[k] + 1 ? p - B[k] - 1 : 0; b.style.opacity = Math.max(.3, 1 - far * .9).toFixed(3); }); });
      s.onScroll?.(Math.max(0, p)); });
  }
  addEventListener('resize', () => { lay(); remeasure(); });
  // FIXED STOPS (Kay, 2026-12-12: every scroll has its stop; it was sometimes too fast, sometimes too slow; then: it still
  // stuck, and sometimes jumped where it could not be held). In the website each gesture moves the page one stop on: a
  // stop for every step of every chapter (stepY), then the close of the site and its foot.
  //   A gesture is one swipe of the trackpad with the glide that follows it, one notch of a mouse wheel, one swipe on a
  //   screen or one key. A new swipe is seen at once, even during the last one's glide (its deltas rise again), and moves
  //   one stop further on from where the page is going: it is never held back and never lost.
  //   The page always eases out to the stop, at one pace. A scrollbar drag settles on the nearest stop.
  const stops = () => { const end = document.documentElement.scrollHeight - innerHeight, fin = document.querySelector('.finale');
    const a = scenes.flatMap((s) => Array.from({ length: s.steps }, (_, k) => stepY(s, k))); if (fin) a.push(fin.offsetTop); a.push(end);
    return [...new Set(a.map((y) => Math.round(Math.max(0, Math.min(end, y)))))].sort((p, q) => p - q); };
  let gliding = false, aim = null, touched = false, gT = 0;
  // the glide is the browser's own smooth scroll: it runs apart from the page's work, so the page keeps moving evenly even
  // while a large drawing repaints (a glide driven frame by frame from here stuttered with it). A new stop takes over the
  // glide under way.
  function glide(y) { aim = y; if (reduced()) { scrollTo(0, y); aim = null; return; }
    gliding = true; scrollTo({ top: y, behavior: 'smooth' }); clearTimeout(gT); gT = setTimeout(() => { gliding = false; aim = null; }, 1500); }
  addEventListener('scrollend', () => { if (gliding && aim != null && Math.abs(scrollY - aim) < 3) { gliding = false; aim = null; clearTimeout(gT); } });
  // one stop on from where the page is going (the stop it is gliding to), or from where it stands
  function stopTo(dir) { touched = true; const a = stops(), y = gliding && aim != null ? aim : scrollY, t = dir > 0 ? a.find((v) => v > y + 2) : a.slice().reverse().find((v) => v < y - 2); if (t != null) glide(t); }
  const own = (t) => t.closest?.('.notes, .adj, [data-own-scroll]');   // panels that scroll themselves
  let lastSeen = 0, lastT = 0, lastDir = 0, lastMag = 0, peak = 0, sum = 0, fired = false, lastNotch = 0;
  addEventListener('wheel', (e) => { if (!scrolling() || e.ctrlKey || own(e.target) || reading()) return; e.preventDefault();
    const now = e.timeStamp || performance.now(), d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1), mag = Math.abs(d), dir = Math.sign(d); if (!dir) return;
    // a mouse wheel's notch: whole multiples of 120 in the old wheelDelta, each its own gesture (but not faster than a stop a fifth of a second)
    if (e.wheelDeltaY && Math.abs(e.wheelDeltaY) % 120 === 0 && mag >= 50) { lastT = now; if (now - lastNotch > 200) { lastNotch = now; stopTo(dir); } return; }
    // a new gesture: the other way; or the deltas grow again (a new swipe, even during the last one's glide); or, after a
    // pause, they start again small and no longer shrink (a pause in a dying glide or in the rise of a swipe, a slow frame,
    // is still the same gesture)
    const gap = now - lastT, fresh = dir !== lastDir || gap > 700 || (gap > 160 && mag >= lastMag && mag < peak * .5) || (mag > lastMag * 1.6 && mag >= 10 && lastMag < peak * .5);
    if (fresh) { peak = 0; sum = 0; fired = false; }
    peak = Math.max(peak, mag); sum += d; lastT = now; lastSeen = performance.now(); lastDir = dir; lastMag = mag;
    if (!fired && Math.abs(sum) >= 6) { fired = true; stopTo(dir); } }, { passive: false });
  // a screen of the desktop size: as before. Phones and iPads: TOUCH and READING, below.
  let touchY = null;
  addEventListener('touchstart', (e) => { if (DEV() !== 'desktop') return; touchY = own(e.target) ? null : e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', (e) => { if (DEV() !== 'desktop') return; if (scrolling() && touchY != null) e.preventDefault(); }, { passive: false });
  addEventListener('touchend', (e) => { if (DEV() !== 'desktop') return; if (!scrolling() || touchY == null) return; const dy = touchY - e.changedTouches[0].clientY; touchY = null; if (Math.abs(dy) > 30) stopTo(Math.sign(dy)); });
  const settle = () => { if (!scrolling() || gliding || performance.now() - lastSeen < 300 || reading() || finger) return; const a = stops(), y = scrollY, near = a.reduce((u, v) => (Math.abs(v - y) < Math.abs(u - y) ? v : u)); if (Math.abs(near - y) > 2) glide(near); };
  addEventListener('scrollend', settle); let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(settle, 250); });
  let ticking = false; addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(sync); } }, { passive: true });
  // ---------------------------------------------------------------------------------------------- TOUCH (tablet-l)
  // The iPad held sideways keeps the board, and a finger works it as the wheel does: one swipe, one stop. While the finger is
  // down the board follows it a little (never more than a third of the way to the next stop, so no step turns under the
  // finger); let go, and it glides on to the next stop the way the swipe went, or back to its own stop when the swipe was
  // short and slow. A swipe during a glide counts from where the glide is going. The board moves only by stops, so there is
  // no momentum to fight. Two fingers are a pinch (the browser's); the film and the panels keep their own gestures. 03, which
  // moves sideways, also turns its panels with a sideways swipe.
  let finger = null;
  const nearStop = (a, y) => a.reduce((u, v) => (Math.abs(v - y) < Math.abs(u - y) ? v : u), a[0]);
  const stopFrom = (a, y, dir) => (dir > 0 ? a.find((v) => v > y + 2) : a.slice().reverse().find((v) => v < y - 2));
  addEventListener('touchstart', (e) => {
    if (DEV() === 'desktop' || !scrolling() || reading()) return;
    if (e.touches.length > 1 || own(e.target) || e.target.closest?.('video')) { finger = null; return; }
    const t = e.touches[0], a = stops();
    finger = { x: t.clientX, y: t.clientY, oy: t.clientY, y0: scrollY, from: gliding && aim != null ? aim : nearStop(a, scrollY), a, axis: '', v: 0, ly: t.clientY, lt: e.timeStamp };
  }, { passive: true });
  addEventListener('touchmove', (e) => {
    const F = finger; if (!F) return; if (e.touches.length > 1) { finger = null; return; }
    const t = e.touches[0], dx = t.clientX - F.x, dy = t.clientY - F.y; e.preventDefault();
    const dt = e.timeStamp - F.lt; if (dt > 0) F.v = .5 * F.v + .5 * ((t.clientY - F.ly) / dt); F.ly = t.clientY; F.lt = e.timeStamp;
    if (!F.axis) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; F.axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x'; F.y0 = scrollY; F.oy = t.clientY; }
    if (F.axis !== 'y') return;
    const to = stopFrom(F.a, F.from, dy < 0 ? 1 : -1), room = to != null ? Math.abs(to - F.from) / 3 : 28, off = -(t.clientY - F.oy) * .5;
    if (gliding) { gliding = false; aim = null; clearTimeout(gT); }
    scrollTo(0, Math.round(F.y0 + Math.max(-room, Math.min(room, off))));
  }, { passive: false });
  const lift = (e) => { const F = finger; finger = null; if (!F || !F.axis) return; touched = true;
    const t = e.changedTouches && e.changedTouches[0], dx = t ? t.clientX - F.x : 0, dy = t ? t.clientY - F.y : 0, ended = e.type === 'touchend';
    if (F.axis === 'y') { const on = ended && (Math.abs(dy) > 44 || (Math.abs(dy) > 14 && Math.abs(F.v) > .3)); glide((on ? stopFrom(F.a, F.from, dy < 0 ? 1 : -1) : null) ?? F.from); return; }
    if (ended && Math.abs(dx) > 44 && scenes[cur]?.id === 'tools') stopTo(dx < 0 ? 1 : -1); };
  addEventListener('touchend', lift, { passive: true }); addEventListener('touchcancel', lift, { passive: true });
  // the rail on a touch screen: a finger has no hover, so the names show while it rests on the rail and a moment after
  let railT = 0;
  nav.addEventListener('touchstart', () => { if (DEV() === 'desktop') return; clearTimeout(railT); nav.classList.add('touching'); }, { passive: true });
  nav.addEventListener('touchend', () => { if (DEV() === 'desktop') return; clearTimeout(railT); railT = setTimeout(() => nav.classList.remove('touching'), 1600); }, { passive: true });

  // ---------------------------------------------------------------------------------------------- READING (phones, iPad upright)
  // The page scrolls as any page does. Each chapter is its number and title, its sentences as paragraphs, its drawing at
  // the column's width (css/devices.css). A drawing plays its whole sequence once, at the chapter's own pace, the first time
  // it is well in view, and stops on its final board. One plays at a time; one that leaves the screen is finished at once.
  // Replay under it (or a tap on a drawing that has no controls of its own) plays it again. With reduced motion every
  // chapter stands on its final board. A slim bar at the top names the chapter and opens the list of chapters; it steps out
  // of the way while the reader reads on (scrolls down) and comes back when they scroll up.
  const PLAYS = { workflow: '.fig', review: '.fig.rv', knowledge: '.kb-fig', llm: '.lm', conclusion: '.fig' };
  const TAPS = { workflow: '.fig', review: '.rv-bed, .fig.rv', conclusion: '.fig' };   // pure drawings: a tap replays them
  const plays = (s) => !!PLAYS[s.id] && s.steps > 1;
  const rdFinal = (s) => { paintStep(s, s.steps - 1); s.setStep?.(s.steps - 1, { instant: true }); };
  const rdFirst = (s) => { paintStep(s, 0); s.setStep?.(0, { instant: true }); };
  const rdMark = () => scenes.forEach((s, i) => { s.root.dataset.rd = rd.state[i]; });
  function rdPlay(i) {   // chapter i from its first step, at its pace, to its final board
    const p = rd.state.indexOf('playing'); if (p >= 0 && p !== i) rdFinish(p);
    cur = i; clock.rate = scenes[i].pace || 1; rd.state[i] = 'playing'; rdMark(); replay();
  }
  function rdFinish(i) {   // one that leaves the screen while it plays: its final board, at once
    if (rd.state[i] !== 'playing') return; rd.state[i] = 'done';
    if (cur === i) { timer?.cancel(); timer = null; release(); scenes[i].leave?.(); status = 'complete'; }
    rdFinal(scenes[i]); rdMark();
  }
  // the chapter that played has come to its end (or a hand on one of its controls held it): done; another may play now
  function rdSettled() { if (cur >= 0 && rd.state[cur] === 'playing') { rd.state[cur] = 'done'; rdMark(); } requestAnimationFrame(rdTick); }
  function rdTick() {
    if (!reading()) return;
    const p = rd.state.indexOf('playing'); if (p >= 0 && rd.vis[p] < .15) rdFinish(p);
    if (rd.state.includes('playing') || reduced()) return;
    let best = -1; scenes.forEach((s, i) => { if (rd.state[i] === 'fresh' && plays(s) && rd.vis[i] >= .55 && (best < 0 || rd.vis[i] > rd.vis[best])) best = i; });
    if (best >= 0) rdPlay(best);
  }
  // how much of each drawing is on the screen, as a share of what can be (a drawing taller than the screen counts as whole
  // when it fills it)
  const rdIO = new IntersectionObserver((es) => { es.forEach((e) => { const i = scenes.findIndex((s) => s.root.contains(e.target)); if (i < 0) return;
    const h = Math.min(e.boundingClientRect.height, (e.rootBounds && e.rootBounds.height) || innerHeight) || 1; rd.vis[i] = e.isIntersecting ? Math.min(1, e.intersectionRect.height / h) : 0; });
    rdTick(); }, { threshold: Array.from({ length: 21 }, (_, k) => k / 20) });
  // a chapter's head comes in once, as it is reached (the desktop's arrive, for a page of any height)
  const rdSeen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting && reading()) e.target.closest('.scene')?.classList.add('arrive'); }), { rootMargin: '0px 0px -6% 0px' });

  // the bar: the site's name, and the chapter being read, which opens the list of chapters
  const dvBar = document.createElement('div'); dvBar.className = 'dv-bar';
  dvBar.innerHTML = `<a class="dv-brand" href="#workflow">Planting Intelligence</a><button type="button" class="dv-now" aria-expanded="false" aria-controls="dv-list"><span class="dv-n"></span><span class="dv-k"></span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.6l3 3 3-3"/></svg></button>`;
  const dvList = document.createElement('nav'); dvList.className = 'dv-list'; dvList.id = 'dv-list'; dvList.setAttribute('aria-label', 'Chapters'); dvList.hidden = true;
  dvList.innerHTML = scenes.map((s, i) => `<button type="button" data-i="${i}"><span class="n">${s.n}</span><span>${s.label}</span></button>`).join('');
  document.body.append(dvBar, dvList);
  const dvN = dvBar.querySelector('.dv-n'), dvK = dvBar.querySelector('.dv-k'), dvNow = dvBar.querySelector('.dv-now');
  function barShow(v) { if (!v && !dvList.hidden) return; rd.bar = v; dvBar.classList.toggle('on', v); }
  function listOpen(v) { dvList.hidden = !v; dvNow.setAttribute('aria-expanded', String(v)); dvBar.classList.toggle('open', v); if (v) barShow(true); }
  dvNow.addEventListener('click', () => listOpen(dvList.hidden));
  dvList.addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; listOpen(false); go(+b.dataset.i); });
  dvBar.querySelector('.dv-brand').addEventListener('click', (e) => { e.preventDefault(); listOpen(false); go(0); });
  addEventListener('pointerdown', (e) => { if (!dvList.hidden && !dvList.contains(e.target) && !dvBar.contains(e.target)) listOpen(false); }, true);

  // where a chapter starts for the reader: its head, a little air above it
  // where things are on the page, from the layout itself (offsets): a transform on its way out (the board's, as reading
  // begins) never moves them
  const docTop = (e) => { let y = 0; for (; e; e = e.offsetParent) y += e.offsetTop; return y; };
  const rdTop = (i) => { if (i <= 0) return 0; const h = scenes[i].root.querySelector('.ch') || scenes[i].root; return Math.max(0, Math.round(docTop(h) - Math.min(72, innerHeight * .1))); };
  // the glide to a chapter, checked once it comes to rest (a picture above may have loaded on the way): a few pixels out,
  // it is set right; a finger or the wheel on the way stops the check, the page is theirs
  function rdGo(i, o) { touched = true; scrollTo({ top: rdTop(i), behavior: o?.jump || reduced() ? 'auto' : 'smooth' });
    clearTimeout(rd.goT); rd.goI = i; const t0 = performance.now();
    const fix = () => { if (!reading() || rd.goI !== i) return; rd.goI = -1; const t = rdTop(i); if (Math.abs(scrollY - t) > 6) scrollTo({ top: t, behavior: 'instant' }); };
    if ('onscrollend' in window) { const end = () => { removeEventListener('scrollend', end); clearTimeout(rd.goT); fix(); }; addEventListener('scrollend', end); rd.goT = setTimeout(end, 3000); }
    else { let last = NaN, still = 0; const check = () => { const y = scrollY; still = Math.abs(y - last) < 1 ? still + 1 : 0; last = y;
      if (still < 4 && performance.now() - t0 < 3000) { rd.goT = setTimeout(check, 120); return; } fix(); }; rd.goT = setTimeout(check, 240); } }
  ['touchstart', 'wheel'].forEach((t) => addEventListener(t, () => { rd.goI = -1; clearTimeout(rd.goT); }, { passive: true }));
  function rdSync() {
    const y = scrollY, line = innerHeight * .38;
    const box = (e) => { const t = docTop(e) - y; return { top: t, bottom: t + e.offsetHeight, height: e.offsetHeight }; };
    let i = scenes.findIndex((s) => { const r = box(s.track); return r.top <= line && r.bottom > line; });
    if (i < 0) i = box(scenes[scenes.length - 1].track).bottom <= line ? scenes.length - 1 : 0;
    if (i !== rd.at) { rd.at = i; const s = scenes[i]; dvN.textContent = s.n; dvK.textContent = s.label;
      dvList.querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-current', j === i ? 'true' : 'false'));
      scenes.forEach((x, j) => x.navBtn.setAttribute('aria-current', j === i ? 'step' : 'false'));
      if (history.replaceState) history.replaceState(null, '', `${location.pathname}${location.search}#${s.id}`); }
    // what a turn of the phone keeps in view: the chapter, and how far into it the reading line is
    if (performance.now() > (rd.freeze || 0)) { const r = box(scenes[i].track); rd.anchor = { i, f: r.height ? (line - r.top) / r.height : 0 }; }
    const d = y - rd.lastY; rd.lastY = y; const head = scenes[0].root.querySelector('.ch'), opening = y < (head ? docTop(head) + head.offsetHeight : 200);
    // a head already passed (a jump down the page, a turn of the phone) is in, whether or not it was seen go by
    const fin = document.querySelector('.finale'); if (fin && !fin.classList.contains('in') && box(fin).top < innerHeight * .8) fin.classList.add('in');
    scenes.forEach((x) => { if (!x.root.classList.contains('arrive')) { const h = x.root.querySelector('.ch'); if (h && box(h).top < innerHeight * .94) x.root.classList.add('arrive'); } });
    if (!dvList.hidden && Math.abs(d) > 2 && !rd.listGo) listOpen(false);
    // the bar comes back once the reader has gone a little way up (not for a finger's wobble), and goes on the way down
    rd.up = d < 0 ? (rd.up || 0) - d : 0;
    if (opening) barShow(false); else if (d > 3) barShow(false); else if (rd.up > 40) barShow(true);
  }

  // sideways: a row of cards (03) and a drawing wider than the column (04) carry a pager of hairline marks, the rail's own
  function pager(scroller, into, title, items, at) {
    const pg = document.createElement('div'); pg.className = 'dv-pager'; pg.setAttribute('role', 'group'); pg.setAttribute('aria-label', title);
    pg.innerHTML = items.map((t) => `<button type="button" aria-label="${t}"></button>`).join(''); into.append(pg);
    const bs = [...pg.children], max = () => scroller.scrollWidth - scroller.clientWidth;
    const now = () => { const m = max(); pg.hidden = m < 8; const a = at().map((v) => Math.max(0, Math.min(m, v))), x = scroller.scrollLeft; let k = 0; a.forEach((v, j) => { if (x >= v - 24) k = j; }); if (x >= m - 4) k = a.length - 1;
      bs.forEach((b, j) => b.setAttribute('aria-current', j === k ? 'true' : 'false')); };
    bs.forEach((b, k) => b.addEventListener('click', () => scroller.scrollTo({ left: Math.max(0, Math.min(max(), at()[k])), behavior: reduced() ? 'auto' : 'smooth' })));
    let rq = 0; scroller.addEventListener('scroll', () => { cancelAnimationFrame(rq); rq = requestAnimationFrame(now); }, { passive: true });
    new ResizeObserver(() => requestAnimationFrame(now)).observe(scroller); return now;
  }
  const leftIn = (scroller, el) => el.getBoundingClientRect().left - scroller.getBoundingClientRect().left + scroller.scrollLeft - (parseFloat(getComputedStyle(scroller).paddingLeft) || 0);
  let rdBuilt = false;
  function rdBuild() {   // once: Replay under each drawing that plays, the pagers, what is watched
    if (rdBuilt) return; rdBuilt = true;
    scenes.forEach((s, i) => { const fig = PLAYS[s.id] && s.root.querySelector(PLAYS[s.id]); if (!fig) return;
      const foot = document.createElement('div'); foot.className = 'rd-foot'; s.root.append(foot); s.rdFoot = foot;
      if (plays(s)) { foot.insertAdjacentHTML('beforeend', `<button type="button" class="rd-replay" aria-label="Play the drawing of ${s.n} ${s.label} again">${icon.replay}<span>Replay</span></button>`);
        foot.querySelector('.rd-replay').addEventListener('click', () => { if (reading() && !reduced()) rdPlay(i); });
        if (TAPS[s.id]) s.root.querySelectorAll(TAPS[s.id]).forEach((t) => t.addEventListener('click', (e) => { if (!reading() || reduced() || e.target.closest('button, a, input, video') || rd.state[i] !== 'done') return; rdPlay(i); }));
        rdIO.observe(fig); } });
    const K = scenes.find((s) => s.id === 'knowledge'), kfig = K && K.root.querySelector('.kb-fig');
    if (kfig) { const hs = [...kfig.querySelectorAll('.kb-h')]; K.rdPager = pager(kfig, K.rdFoot, 'The four parts of the drawing', hs.map((h) => h.textContent.trim()), () => hs.map((h) => leftIn(kfig, h) - 4)); }
    const C = scenes.find((s) => s.id === 'conclusion'), cfig = C && C.root.querySelector('.fig');
    if (cfig) C.rdPager = pager(cfig, C.rdFoot, 'The drawing', ['Designer review', 'CAD block output'], () => [0, 1e6]);
    scenes.forEach((s) => { const h = s.root.querySelector('.ch'); if (h) rdSeen.observe(h); });
  }
  function rdTools() {   // 03's tools as a row the finger swipes (tools.js layout); its pager once the row is there
    const T = scenes.find((s) => s.id === 'tools'), row = T && T.root.querySelector('.tc-row'); if (!row || T.rdPager) return;
    const cards = [...row.querySelectorAll('.tc-tool')]; T.rdPager = pager(row, row.parentElement, 'Tools', cards.map((c) => c.querySelector('.tc-name')?.textContent || ''), () => cards.map((c) => leftIn(row, c)));
  }
  // into reading (the first frame, or a turn from the board): every chapter open to the reader; those already read on
  // their final board, those still ahead fresh (reduced motion: all final)
  function rdEnterMode(fromBoard) {
    const c = fromBoard ? Math.max(0, cur) : -1, p = status === 'playing';
    if (p) { timer?.cancel(); timer = null; release(); scenes[cur]?.leave?.(); status = 'complete'; }
    rdBuild(); scenes.forEach((s) => s.layout?.(true)); rdTools();
    scenes.forEach((s, i) => { s.root.inert = false; s.root.removeAttribute('aria-hidden'); s.root.classList.add('on');
      const done = reduced() || !plays(s) || i <= c; rd.state[i] = done ? 'done' : 'fresh'; if (done) rdFinal(s); else rdFirst(s);
      s.reels = null; s.root.querySelectorAll('.reel').forEach((r) => { r.style.transform = ''; [...r.children].forEach((b) => { b.style.opacity = ''; }); }); });
    cur = -1; rd.at = -1; rdMark();
    if (fromBoard) { rd.freeze = performance.now() + 600; const go2 = () => scrollTo(0, rdTop(c)); requestAnimationFrame(go2); setTimeout(go2, 320); }
  }
  // out of reading (an iPad turned sideways): the board again, at the chapter that was being read
  function rdLeaveMode() {
    const p = rd.state.indexOf('playing'); if (p >= 0) rdFinish(p);
    const c = Math.max(0, rd.at); listOpen(false); barShow(false);
    scenes.forEach((s) => { s.layout?.(false); delete s.root.dataset.rd; s.root.inert = true; s.root.setAttribute('aria-hidden', 'true'); s.root.classList.remove('on'); });
    cur = -1; remeasure();
    const go2 = () => { scrollTo(0, stepY(scenes[c], 0)); sync(); }; requestAnimationFrame(go2); setTimeout(() => { if (!reading()) go2(); }, 320);
  }
  let rdWas = null;
  function rdMode() {   // at the start, and whenever the device changes (a phone or an iPad turned, a window resized)
    if (!scrolling()) { rdWas = null; return; }
    const now = reading(), A = rd.anchor; fit();
    if (now && rdWas !== true) rdEnterMode(rdWas === false);
    else if (!now && rdWas === true) rdLeaveMode();
    else if (now) { scenes.forEach((s) => s.layout?.(true)); rdTools();
      // phone upright ↔ sideways: both read; the same place stays under the reading line
      if (A) { rd.freeze = performance.now() + 600; const back = () => { const t = scenes[A.i].track; scrollTo(0, Math.round(t.offsetTop + A.f * t.offsetHeight - innerHeight * .38)); }; requestAnimationFrame(back); setTimeout(back, 320); } }
    rdWas = now;
  }
  window.PIDevice?.on?.(() => rdMode());

  // a chapter's head comes in once, the first time the chapter is scrolled into view
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; e.target.querySelector('.scene').classList.add('arrive'); seen.unobserve(e.target); }), { threshold: .18 });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  if (scrolling()) {
    scenes.forEach((s) => { paintStep(s, 0); s.setStep?.(0, { instant: true }); seen.observe(s.stage); }); lay();
    if (DEV() !== 'desktop') rdMode();
    // the browser's own jump to #id (the chapter inside its held stage) lands further down: go to the chapter's start again
    const land = () => { if (!reading()) scenes.forEach((s) => { s.stage.scrollTop = 0; s.stage.scrollLeft = 0; s.root.scrollTop = 0; }); if (at > 0 && (!q.has('step') || reading()) && !touched) { scrollTo(0, reading() ? rdTop(at) : stepY(scenes[at], 0)); sync(); } }; land();
    // reading: the page below the fold settles a little later (the 04 board's size, the fonts); the link's chapter is found again
    if (reading()) { setTimeout(land, 400); setTimeout(land, 1200); document.fonts?.ready.then(() => requestAnimationFrame(land)); }
    // the page may still be loading (the film, the pictures) when the reader starts: from then on it is theirs
    ['wheel', 'keydown', 'touchstart', 'pointerdown'].forEach((t) => addEventListener(t, () => { touched = true; }, { once: true, passive: true }));
    addEventListener('load', () => requestAnimationFrame(land), { once: true }); setTimeout(land, 60);
    if (q.has('step') && reading()) { const s = scenes[at], k = Math.max(0, Math.min(s.steps - 1, +q.get('step'))); rd.state[at] = 'done'; paintStep(s, k); s.setStep?.(k, { instant: true }); rdMark(); scrollTo(0, rdTop(at)); }
    else if (q.has('step')) { scrollTo(0, stepY(scenes[at], +q.get('step'))); }
    sync(); if (cur < 0 && !reading()) enter(at);
  } else enter(at);
  // PLAY (Kay, 2026-12-13): the reader may let the site move on by itself. A play button stands beside the cue on the
  // first screen, drawn like it; pressed, the page goes from stop to stop, each step held as long as its new sentence
  // takes to read (about 290 ms a word, never under 3.4 s; the film's page 5.2 s), and stops at the close. A thin ring
  // round the button fills as the story plays. Any wheel, key, touch or click elsewhere pauses it; the button resumes.
  const play = document.createElement('button'); play.type = 'button'; play.className = 'play'; play.setAttribute('aria-label', 'Play the story');
  play.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="pl-ring" cx="20" cy="20" r="19.5" pathLength="1"/><path class="pl-go" d="M16.8 14.2v11.6l9.4-5.8z"/><path class="pl-stop" d="M17 15v10M23 15v10"/></svg>';
  document.body.append(play);
  const words = (el) => (el.textContent.trim().match(/\S+/g) || []).length;
  const readFor = (s, k) => { const fresh = [...s.root.querySelectorAll('[data-lit]')].filter((el) => shows(el.dataset.lit, k) && !(k > 0 && shows(el.dataset.lit, k - 1)));
    return Math.max(s.id === 'demo' ? 5200 : 3400, 1400 + fresh.reduce((a, el) => a + words(el), 0) * 290) + (k === 0 ? 1200 : 0); };
  const playList = () => { const end = document.documentElement.scrollHeight - innerHeight, fin = document.querySelector('.finale'), L = [];
    scenes.forEach((s) => { for (let k = 0; k < s.steps; k++) L.push({ y: stepY(s, k), ms: readFor(s, k) }); }); if (fin) L.push({ y: fin.offsetTop, ms: 0 });
    return L.map((o) => ({ ...o, y: Math.round(Math.max(0, Math.min(end, o.y))) })); };
  let playing = false, pList = [], pIdx = 0, pT = 0, pFrom = 0, pMs = 1, pRaf = 0;
  const playState = (v) => { if (v) document.body.dataset.play = v; else delete document.body.dataset.play; play.setAttribute('aria-label', v === 'on' ? 'Pause the story' : 'Play the story'); play.setAttribute('aria-pressed', String(v === 'on')); };
  const ring = () => { const f = pList.length > 1 ? (pIdx + (playing ? Math.min(1, (performance.now() - pFrom) / pMs) : 0)) / (pList.length - 1) : 0; play.style.setProperty('--p', Math.min(1, f).toFixed(4)); if (playing) pRaf = requestAnimationFrame(ring); };
  function playAt(i) { clearTimeout(pT); if (!playing) return; pIdx = i; if (i >= pList.length - 1) { playing = false; playState(null); play.style.removeProperty('--p'); return; }
    const far = Math.abs(scrollY - pList[i].y) > 3; if (far) glide(pList[i].y);
    pT = setTimeout(() => { pFrom = performance.now(); pMs = pList[i].ms; pT = setTimeout(() => playAt(i + 1), pMs); }, far && !reduced() ? 1100 : 0); }
  function startPlay() { pList = playList(); const y = scrollY; let i = pList.findIndex((o) => o.y >= y - 3); if (i < 0) i = 0;
    playing = true; touched = true; playState('on'); pFrom = performance.now(); pMs = 1; cancelAnimationFrame(pRaf); ring(); playAt(i); }
  function pausePlay() { if (!playing) return; cancelAnimationFrame(pRaf); ring(); cancelAnimationFrame(pRaf); playing = false; clearTimeout(pT); playState('paused'); }
  play.addEventListener('click', () => (playing ? pausePlay() : startPlay()));
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach((t) => addEventListener(t, (e) => { if (playing && !play.contains(e.target)) pausePlay(); }, { capture: true, passive: true }));
  const topFlag = () => document.body.toggleAttribute('data-top', scrollY < innerHeight * .5); addEventListener('scroll', topFlag, { passive: true }); topFlag();
  // the website: to a step of a page, by scrolling to it
  const toStep = (id, k) => { const s = scenes.find((x) => x.id === id); glide(stepY(s, k)); };
  return { toStep, go, next, prev, pause, resume, toggle, replay, end, hold, stepBy, stepTo, present, get presenting() { return presenting(); }, get status() { return status; }, get scene() { return scenes[cur]; }, get step() { return step; }, played, scenes };
}

// a cancellable list of timed actions inside one step, on the presentation clock: run([[0, fn], [600, fn]]);
// instant (or reduced motion) runs all of them at once
export function sequence() {
  let ts = [];
  return { run(list, instant = false) { this.stop(); for (const [t, fn] of list) { if (instant || reduced()) fn(true); else ts.push(after(t, () => fn(false))); } }, stop() { ts.forEach((t) => t.cancel()); ts = []; } };
}
