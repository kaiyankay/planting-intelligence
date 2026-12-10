// ONE DROPDOWN for the whole product (final refinement). Every single <select> keeps being a real <select>: its value, its
// change event, its label, its place in the tab order and what a screen reader says about it are untouched, and no page has
// to be rewritten. Only the heavy system menu is replaced: a press, Space, Enter or an arrow key opens a quiet list in the
// product's own type, under the control. The list is a listbox (arrow keys, Home / End, type to find, Enter, Escape, Tab);
// choosing writes the value to the <select> and fires input + change, exactly as the system menu would.
// Opt out with <select data-native>. Multiple selects and list boxes (size > 1) are left alone.

let open = null;   // { sel, list, opts, active }

const usable = (s) => s && s.tagName === 'SELECT' && !s.multiple && !(s.size > 1) && !s.disabled && !('native' in s.dataset);

function close(focusBack) {
  if (!open) return; const { sel, list } = open; open = null; list.remove(); sel.removeAttribute('aria-expanded');
  window.removeEventListener('resize', onAway, true); window.removeEventListener('scroll', onScroll, true); document.removeEventListener('pointerdown', onPointer, true);
  if (focusBack && sel.isConnected) sel.focus({ preventScroll: true });
}
const onAway = () => close(false);
const onScroll = (e) => { if (open && !open.list.contains(e.target)) close(false); };
const onPointer = (e) => { if (open && !open.list.contains(e.target) && e.target !== open.sel) close(false); };

function setActive(i, scroll = true) {
  if (!open) return; const n = open.opts.length; if (!n) return; i = Math.max(0, Math.min(n - 1, i)); open.active = i;
  open.opts.forEach((o, k) => o.el.classList.toggle('act', k === i)); open.list.setAttribute('aria-activedescendant', open.opts[i].el.id);
  if (scroll) open.opts[i].el.scrollIntoView({ block: 'nearest' });
}
function step(from, d) { const o = open.opts; let i = from; for (let k = 0; k < o.length; k++) { i += d; if (i < 0 || i >= o.length) return from; if (!o[i].opt.disabled) return i; } return from; }
function choose(i) {
  if (!open) return; const { sel, opts } = open, o = opts[i]; if (!o || o.opt.disabled) return; const changed = sel.selectedIndex !== o.opt.index;
  close(true); if (!changed) return; sel.selectedIndex = o.opt.index; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true }));
}

let uid = 0, typed = '', typedAt = 0;
function show(sel) {
  if (open && open.sel === sel) { close(true); return; } close(false);
  const list = document.createElement('div'); list.className = 'pisel'; list.setAttribute('role', 'listbox'); list.tabIndex = -1; const id = `pisel${++uid}`; list.id = id;
  const lab = sel.getAttribute('aria-label') || (sel.labels && sel.labels[0] && sel.labels[0].textContent.trim()) || sel.title || ''; if (lab) list.setAttribute('aria-label', lab);
  const opts = []; const add = (opt, parent) => { if (opt.hidden) return; const el = document.createElement('div'); el.className = 'pisel-o'; el.id = `${id}-${opts.length}`; el.setAttribute('role', 'option'); el.setAttribute('aria-selected', String(opt.selected)); if (opt.disabled) el.setAttribute('aria-disabled', 'true'); el.textContent = opt.label || opt.textContent; const k = opts.length; el.addEventListener('pointermove', () => { if (open && open.active !== k && !opt.disabled) setActive(k, false); }); el.addEventListener('click', () => choose(k)); parent.append(el); opts.push({ el, opt }); };
  for (const c of sel.children) {
    if (c.tagName === 'OPTGROUP') { const g = document.createElement('div'); g.className = 'pisel-g'; g.setAttribute('role', 'group'); const t = document.createElement('div'); t.className = 'pisel-gl'; t.textContent = c.label; g.setAttribute('aria-label', c.label); g.append(t); for (const o of c.children) add(o, g); list.append(g); }
    else if (c.tagName === 'OPTION') add(c, list);
  }
  document.body.append(list); open = { sel, list, opts, active: -1 }; sel.setAttribute('aria-expanded', 'true');
  // under the control when there is room, above it when there is not; never wider than the window, at least as wide as the control
  const r = sel.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, below = vh - r.bottom - 12, above = r.top - 12, up = below < 160 && above > below;
  list.style.minWidth = `${Math.round(r.width)}px`; list.style.maxHeight = `${Math.max(120, Math.min(340, up ? above : below))}px`;
  const w = list.offsetWidth, hgt = list.offsetHeight; list.style.left = `${Math.round(Math.max(8, Math.min(r.left, vw - w - 8)))}px`; list.style.top = `${Math.round(up ? Math.max(8, r.top - hgt - 4) : r.bottom + 4)}px`;
  const cur = opts.findIndex((o) => o.opt.selected); setActive(cur >= 0 ? cur : step(-1, 1)); list.focus({ preventScroll: true });
  list.addEventListener('keydown', (e) => {
    const k = e.key; if (k === 'ArrowDown') { e.preventDefault(); setActive(step(open.active, 1)); } else if (k === 'ArrowUp') { e.preventDefault(); setActive(step(open.active, -1)); }
    else if (k === 'Home' || k === 'PageUp') { e.preventDefault(); setActive(step(-1, 1)); } else if (k === 'End' || k === 'PageDown') { e.preventDefault(); setActive(step(opts.length, -1)); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); choose(open.active); } else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (k === 'Tab') { close(true); }
    else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { const now = Date.now(); typed = now - typedAt > 700 ? k : typed + k; typedAt = now; const q = typed.toLowerCase(), from = typed.length === 1 ? open.active + 1 : open.active; for (let n = 0; n < opts.length; n++) { const i = (from + n) % opts.length; if (!opts[i].opt.disabled && opts[i].el.textContent.trim().toLowerCase().startsWith(q)) { setActive(i); break; } } }
  });
  list.addEventListener('focusout', (e) => { if (open && open.list === list && !list.contains(e.relatedTarget) && e.relatedTarget !== sel) close(false); });
  window.addEventListener('resize', onAway, true); window.addEventListener('scroll', onScroll, true); document.addEventListener('pointerdown', onPointer, true);
}

if (typeof document !== 'undefined' && !window.__piSelect) {
  window.__piSelect = true;
  document.addEventListener('mousedown', (e) => { const s = e.target && e.target.closest ? e.target.closest('select') : null; if (!usable(s) || e.button !== 0) return; e.preventDefault(); s.focus({ preventScroll: true }); show(s); }, true);
  document.addEventListener('keydown', (e) => { const s = e.target; if (!usable(s) || e.metaKey || e.ctrlKey) return; if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(s); } }, true);
}
export const closeSelect = () => close(false);
