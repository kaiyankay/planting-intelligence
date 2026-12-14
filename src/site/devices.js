// Planting Intelligence · the Tool and the Example on phones and tablets: what the device layouts need besides CSS.
//
// The four modes come from assets/device.js (html[data-dev] = phone-p | phone-l | tablet-p | tablet-l | desktop, html[data-touch],
// html[data-pen]); the layout of each mode is in src/site/devices.css. This module adds, and only on phones and tablets:
//   · THE STAGE MENU (phones): the six stages fold into one button in the bar (flow.js topBar adds it, CSS shows it on a phone).
//     The button opens them as a list: number, name and what the stage is for, then the way back to the reader's own project.
//     A choice clicks the stage's own button in the bar, so the stage changes exactly as it does on the desktop.
//   · THE DOCK GRIP (phones, 04): the dock of mixes and plants folds down to its tab row so the plan has the screen; a grip opens it.
//   · A QUIET HINT (phone held upright, 02 and 04): drawing has more room with the phone turned sideways. Shown once per visit.
//   · A NEW FIT when the device turns: the stages fit their drawing to the window on a resize; a turn is one more resize.
// On a desktop nothing here runs: no element is added, and once the device marks are cleared a change of the page schedules nothing.
const D = window.PIDevice || { dev: 'desktop', touch: false, on() {} };
const html = document.documentElement;
const isPhone = () => D.dev === 'phone-p' || D.dev === 'phone-l';
const active = () => D.dev !== 'desktop';
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const shownTop = () => [...document.querySelectorAll('.pitop')].find((t) => t.getClientRects().length && getComputedStyle(t).visibility !== 'hidden');

// ---------------------------------------------------------------- the stage menu
let menu = null, scrim = null;
function closeMenu() {
  if (!menu) return; menu.remove(); scrim.remove(); menu = scrim = null; html.removeAttribute('data-stagemenu');
  for (const b of document.querySelectorAll('[data-stage-menu]')) b.setAttribute('aria-expanded', 'false');
}
function openMenu(trigger) {
  const top = trigger.closest('.pitop') || shownTop(); if (!top) return;
  const stages = [...top.querySelectorAll('.workflow button')];
  menu = el('div', 'pi-stagemenu'); menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Project stages');
  const brand = top.querySelector('.brand'), space = brand && brand.querySelector('small');
  const head = el('div', 'psm-head'); head.append(el('b', '', 'Planting Intelligence')); if (space && space.textContent) head.append(el('small', '', space.textContent)); menu.append(head);
  for (const b of stages) {
    const it = el('button', 'psm-item'); it.type = 'button'; it.setAttribute('role', 'menuitem'); if (b.classList.contains('active')) { it.classList.add('on'); it.setAttribute('aria-current', 'step'); }
    const num = b.querySelector('i'), name = b.querySelector('span');
    it.append(el('i', '', num ? num.textContent : '')); const t = el('span'); t.append(el('b', '', name ? name.textContent : b.textContent.trim()), el('small', '', b.title || '')); it.append(t);
    it.addEventListener('click', () => { closeMenu(); if (!b.classList.contains('active')) b.click(); });
    menu.append(it);
  }
  const back = top.querySelector('.spaceback');
  if (back) { const f = el('div', 'psm-foot'), a = el('a', 'psm-link', 'My project'); a.href = back.href; a.title = back.title; f.append(a, el('small', '', 'Your own project, kept apart from this example')); menu.append(f); }
  scrim = el('div', 'pi-scrim'); scrim.addEventListener('pointerdown', (e) => { e.preventDefault(); closeMenu(); });
  document.body.append(scrim, menu); html.setAttribute('data-stagemenu', 'open'); trigger.setAttribute('aria-expanded', 'true');
  const r = trigger.getBoundingClientRect(); menu.style.setProperty('--psm-top', `${Math.round(r.bottom + 6)}px`); menu.style.setProperty('--psm-left', `${Math.max(8, Math.round(r.left))}px`);
  const on = menu.querySelector('.psm-item.on') || menu.querySelector('.psm-item'); if (on) on.focus({ preventScroll: true });
}
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-stage-menu]'); if (!t) return;
  e.preventDefault(); e.stopPropagation(); if (menu) closeMenu(); else openMenu(t);
}, true);
addEventListener('keydown', (e) => {
  if (!menu) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const t = document.querySelector('[data-stage-menu][aria-expanded="true"]'); closeMenu(); if (t) t.focus(); return; }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const items = [...menu.querySelectorAll('.psm-item, .psm-link')], i = items.indexOf(document.activeElement); const n = items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]; if (n) n.focus(); }
}, true);
addEventListener('resize', () => { if (menu) closeMenu(); });

// ---------------------------------------------------------------- the Layers column on a phone: folded to its title, a tap opens it
document.addEventListener('click', (e) => {
  if (!isPhone()) return; const t = e.target.closest && e.target.closest('#ltree > .lt-top'); if (!t) return;
  if (html.getAttribute('data-pi-ltree') === 'open') html.removeAttribute('data-pi-ltree'); else html.setAttribute('data-pi-ltree', 'open');
  t.setAttribute('aria-expanded', String(html.getAttribute('data-pi-ltree') === 'open')); dispatchEvent(new Event('resize'));
});
// a layer chosen on a phone held upright folds the column again, so the drawing it changed can be seen
document.addEventListener('click', (e) => {
  if (D.dev !== 'phone-p' || html.getAttribute('data-pi-ltree') !== 'open') return;
  if (e.target.closest && e.target.closest('#ltree [data-lt-select]')) setTimeout(() => { html.removeAttribute('data-pi-ltree'); dispatchEvent(new Event('resize')); }, 120);
});

// ---------------------------------------------------------------- the dock grip (04 on a phone)
function dockGrip() {
  const dock = document.getElementById('cmpdock');
  if (!dock || !isPhone()) { if (dock) dock.querySelector(':scope > .pi-grip')?.remove(); return; }
  if (dock.querySelector(':scope > .pi-grip')) return;
  const g = el('button', 'pi-grip'); g.type = 'button'; g.setAttribute('aria-label', 'Show or hide the mixes and plants');
  g.setAttribute('aria-expanded', html.getAttribute('data-dock') === 'open' ? 'true' : 'false');
  g.addEventListener('click', () => { const open = html.getAttribute('data-dock') !== 'open'; if (open) html.setAttribute('data-dock', 'open'); else html.removeAttribute('data-dock'); g.setAttribute('aria-expanded', String(open)); dispatchEvent(new Event('resize')); });
  dock.prepend(g);
}
// a mix picked up from the dock on a phone folds the dock again, so the plan where it is put down can be seen (the card's own
// small buttons, such as its information, leave the dock as it is)
document.addEventListener('click', (e) => {
  if (!isPhone() || html.getAttribute('data-dock') !== 'open') return;
  const card = e.target.closest && e.target.closest('#cmpdock .dk-card'); if (!card) return;
  const btn = e.target.closest('button'); if (btn && card.contains(btn) && btn !== card) return;
  setTimeout(() => { html.removeAttribute('data-dock'); document.querySelector('#cmpdock > .pi-grip')?.setAttribute('aria-expanded', 'false'); dispatchEvent(new Event('resize')); }, 80);
}, true);
// the folded dock is as tall as what it holds: the tool strip above it (a phone upright) is placed where the dock really ends
let dockRO = null, dockEl = null, dockTop = -1;
function dockMeasure() {
  const dock = document.getElementById('cmpdock');
  if (!dock || !isPhone()) { if (dockTop !== -1) { dockTop = -1; html.style.removeProperty('--pi-dock-top'); } return; }
  if (dock === dockEl) return; dockEl = dock; if (dockRO) dockRO.disconnect();
  const read = () => { const r = dock.getBoundingClientRect(); if (!r.height) return; const t = Math.round(innerHeight - r.top); if (t !== dockTop) { dockTop = t; html.style.setProperty('--pi-dock-top', t + 'px'); } };
  dockRO = new ResizeObserver(read); dockRO.observe(dock); read();
}

// ---------------------------------------------------------------- the hint for a phone held upright
let hinted = false;
function hint() {
  if (hinted || D.dev !== 'phone-p') return; const step = document.getElementById('app')?.dataset.step;
  if (step !== 'compose' && step !== 'beds') return;
  try { if (sessionStorage.getItem('pi-hint-turn')) { hinted = true; return; } } catch { /* private window */ }
  hinted = true; const n = el('div', 'pi-hint'); n.setAttribute('role', 'status');
  n.append(el('span', '', 'Drawing has more room with the phone turned sideways.')); const x = el('button', '', 'OK'); x.type = 'button'; n.append(x);
  const done = () => { n.classList.add('out'); setTimeout(() => n.remove(), 300); try { sessionStorage.setItem('pi-hint-turn', '1'); } catch { /* ignore */ } };
  x.addEventListener('click', done); setTimeout(done, 7000); document.body.append(n);
}

// ---------------------------------------------------------------- keep it current
let raf = 0;
// a row of steps or tools that scrolls sideways keeps the current one in view (03 steps, the tool rows of a phone)
let lastOn = null;
function keepCurrentInView() {
  if (!D.phone && D.dev !== "tablet-p") return;
  const on = document.querySelector('#mixchrome .subbar .steps [aria-current="step"]');
  if (on && on !== lastOn) { lastOn = on; const row = on.parentElement, r = on.getBoundingClientRect(), rr = row.getBoundingClientRect(); if (r.left < rr.left || r.right > rr.right) row.scrollTo({ left: row.scrollLeft + (r.left - rr.left) - (rr.width - r.width) / 2, behavior: 'instant' }); }
}
// a row that scrolls sideways shows a soft edge where more of it is hidden (and only there)
const ROWS = '.pitop .wbar, #mixchrome .subbar, #mixchrome .subbar .steps, #ovwtop .ovbar, #bedbar, #cmpdock .dk-row, #cmpbar';
const watched = new Set(), rowRO = new ResizeObserver((es) => { for (const e of es) edge(e.target); });
function edge(r) { const l = r.scrollLeft > 2, rt = r.scrollWidth - r.clientWidth - r.scrollLeft > 2; const v = (l ? 'l' : '') + (rt ? 'r' : ''); if ((r.dataset.piMore || '') !== v) { if (v) r.dataset.piMore = v; else delete r.dataset.piMore; } }
function rows() {
  for (const r of watched) if (!r.isConnected) { rowRO.unobserve(r); watched.delete(r); }      // a row the page has drawn anew
  for (const r of document.querySelectorAll(ROWS)) {
    if (!watched.has(r)) { watched.add(r); r.addEventListener('scroll', () => edge(r), { passive: true }); rowRO.observe(r); }
    edge(r);
  }
}
// a menu that drops from a row that scrolls sideways would be cut off by the row: while it is open it is pinned to the screen
// where it stands (kept inside the window), and the row drops its soft edges
const POPS = '.vb-more, .disppop, .rvpop, .bedpop, [role="menu"], [role="listbox"]';
const PIN = ['position', 'left', 'top', 'right', 'bottom', 'transform', 'max-height', 'overflow-y'];
function unpin(p) { for (const k of PIN) p.style.removeProperty(k); delete p.dataset.piPinned; }
function pins() {
  for (const r of document.querySelectorAll(ROWS)) {
    let open = false;
    for (const p of r.querySelectorAll(POPS)) {
      const cs = getComputedStyle(p), shown = cs.display !== 'none' && cs.visibility !== 'hidden' && !p.closest('[hidden]');
      if (!shown) { if (p.dataset.piPinned) unpin(p); continue; }
      open = true; if (p.dataset.piPinned) continue;
      const b = p.getBoundingClientRect(); if (!b.width) continue;
      const left = Math.round(Math.min(Math.max(8, b.left), innerWidth - b.width - 8)), top = Math.round(Math.max(8, b.top));
      Object.assign(p.style, { position: 'fixed', left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto', transform: 'none', maxHeight: (innerHeight - top - 8) + 'px', overflowY: 'auto' });
      p.dataset.piPinned = '1';
    }
    if (open) r.dataset.piPop = '1'; else if (r.dataset.piPop) delete r.dataset.piPop;
  }
}
let clean = false;      // a desktop whose device marks are cleared: nothing to do until the mode changes
function tick() { raf = 0; if (!active()) { closeMenu(); for (const p of document.querySelectorAll('[data-pi-pinned]')) unpin(p); for (const r of document.querySelectorAll('[data-pi-pop], [data-pi-more]')) { delete r.dataset.piPop; delete r.dataset.piMore; } clean = true; return; } clean = false; dockGrip(); dockMeasure(); hint(); keepCurrentInView(); rows(); pins(); }
// the next frame, or a quarter second at most (a page in a background tab is given no frames)
const schedule = () => { if (raf || (clean && !active())) return; raf = requestAnimationFrame(() => { if (raf) tick(); }); setTimeout(() => { if (raf) { cancelAnimationFrame(raf); tick(); } }, 250); };
new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
// a menu may open by a class or an attribute only (no new elements): a tap is followed by a look as well
document.addEventListener('click', () => schedule(), true);
// the window turns or changes size: a pinned menu is measured again where it now stands
addEventListener('resize', () => { for (const p of document.querySelectorAll('[data-pi-pinned]')) unpin(p); schedule(); });
D.on(() => { closeMenu(); for (const p of document.querySelectorAll('[data-pi-pinned]')) unpin(p); schedule(); requestAnimationFrame(() => dispatchEvent(new Event('resize'))); });
schedule();
