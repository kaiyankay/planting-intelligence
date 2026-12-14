// Narrative · the Adjust panel (A). Changes the boards while they are on the screen:
//
//   THIS PAGE   the pace of the page's motion
//   BOARD TEXT  any text on the board, its title included (outside the drawings), edited in place: click it and type
//   STYLE       the size of the page titles, the green and the warm colour
//
// Every change shows at once and is kept as a draft in this browser. "Save to project" writes the whole of it to
// data/adjust.json through the local server (tools/serve.py, POST /__adjust); the Narrative reads that file at start, so
// a saved change is part of the Narrative from then on, here and wherever it is published. The panel opens only on
// localhost; a published copy applies data/adjust.json and shows no panel.
//
// The settings: { style: {title, green, warm}, pages: {id: {pace}},
//                 text: {id: {path: {tag, html}}} }   (path: the element's place under its page, child index by index)
import { clock } from './deck.js';

const DRAFT = 'pi-adjust-draft';
export const STYLE0 = { title: 0, green: '#354a32', warm: '#8a6244' };
const clone = (o) => JSON.parse(JSON.stringify(o));
const blank = () => ({ version: 1, style: {}, pages: {}, text: {} });

// ------------------------------------------------------------------------------------------ reading
export async function loadAdjust() {
  let file = blank();
  try { const r = await fetch('data/adjust.json', { cache: 'no-store' }); if (r.ok) file = { ...blank(), ...(await r.json()) }; } catch { /* no file yet */ }
  let draft = null; try { draft = JSON.parse(localStorage.getItem(DRAFT) || 'null'); } catch { /* private window */ }
  return { file, cur: draft ? { ...blank(), ...draft } : clone(file), dirty: !!draft };
}
// the paces of the pages
export function applyPages(A, scenes) { for (const s of scenes) { const p = A.cur.pages[s.id]; if (p?.pace) s.pace = +p.pace; } }
// after the pages are mounted: the text edited on the boards, and the style
const pathOf = (root, el) => { const out = []; while (el && el !== root) { const par = el.parentElement; if (!par) return null; out.unshift([...par.children].indexOf(el)); el = par; } return el === root ? out.join('.') : null; };
const atPath = (root, path) => { let el = root; for (const i of path.split('.')) { el = el?.children[+i]; if (!el) return null; } return el; };
export function applyText(A, scenes) { for (const s of scenes) { const t = A.cur.text[s.id]; if (!t) continue; for (const [path, v] of Object.entries(t)) { const el = atPath(s.root, path); if (el && el.tagName === v.tag) el.innerHTML = v.html; } } }
export function applyStyle(A) {
  const st = { ...STYLE0, ...A.cur.style }, r = document.documentElement.style;
  if (st.title) r.setProperty('--t-title', `${st.title}px`); else r.removeProperty('--t-title');
  r.setProperty('--green', st.green); r.setProperty('--warm-ink', st.warm);
}

// ------------------------------------------------------------------------------------------ the panel
export function mountAdjust(A, scenes, deck) {
  if (!/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  const html = document.documentElement, panel = document.createElement('aside');
  panel.className = 'adj'; panel.setAttribute('aria-label', 'Adjust'); document.body.append(panel);
  let editing = false;
  const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const st = () => ({ ...STYLE0, ...A.cur.style });
  const scene = () => deck.scene;
  const page = (s) => (A.cur.pages[s.id] ||= {});
  function keep() { A.dirty = true; try { localStorage.setItem(DRAFT, JSON.stringify(A.cur)); } catch { /* full */ } status(); }
  function status(msg) { const el = panel.querySelector('.adj-status'); if (el) el.textContent = msg || (A.dirty ? 'Unsaved changes (kept in this browser)' : 'Saved in the project'); el?.classList.toggle('dirty', A.dirty && !msg); }

  function paint() {
    const s = scene(), S = st(), pace = s.pace || 1;
    panel.innerHTML = `<header><b>Adjust</b><span>${s.n ? `${s.n} · ` : ''}${esc(s.label)}</span><button type="button" class="adj-x" data-a="close" aria-label="Close">×</button></header>
      <p class="adj-status"></p>
      <section><h3>This page</h3>
        ${s.steps > 1 || s.tail ? `<label class="row">Pace <input type="range" data-f="pace" min="0.5" max="5" step="0.1" value="${pace}"><output>${pace.toFixed(1)}×</output></label>
        <p class="adj-hint">Higher plays the page faster. 1× is the speed as written.</p>
        <div class="adj-btns"><button type="button" data-a="replay">Replay page</button><button type="button" data-a="end">Final board</button></div>` : ''}
      </section>
      <section><h3>Board text</h3>
        <label class="check"><input type="checkbox" data-a="edit"${editing ? ' checked' : ''}> Edit text on the board</label>
        <p class="adj-hint">Click any text on the board, the title too, and type. Labels inside the drawings are not editable here; ask for those.</p>
        <div class="adj-btns"><button type="button" data-a="reset-text">Undo this page's text edits</button></div>
      </section>
      <section><h3>Style · all pages</h3>
        <label class="row">Title size <input type="range" data-s="title" min="24" max="56" step="0.5" value="${S.title || titleNow()}"><output>${S.title || titleNow()}</output></label>
        <label class="row">Green <input type="color" data-s="green" value="${S.green}"></label>
        <label class="row">Warm <input type="color" data-s="warm" value="${S.warm}"></label>
      </section>
      <footer><button type="button" class="go" data-a="save">Save to project</button><button type="button" data-a="export">Export</button><button type="button" data-a="reset-all">Reset all</button></footer>`;
    status();
  }

  // ---------------------------------------------------------------------------------------- what the fields do
  panel.addEventListener('input', (e) => {
    const t = e.target, s = scene();
    if (t.dataset.f === 'pace') { const v = +t.value; s.pace = v; page(s).pace = v; clock.rate = v; t.nextElementSibling.textContent = `${v.toFixed(1)}×`; keep(); return; }
    if (t.dataset.s) { const k = t.dataset.s; A.cur.style[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value; if (t.type === 'range') t.nextElementSibling.textContent = t.value; applyStyle(A); keep(); }
  });
  panel.addEventListener('change', (e) => { if (e.target.dataset.a === 'edit') setEdit(e.target.checked); });
  panel.addEventListener('click', async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a || a === 'edit') return; const s = scene();
    if (a === 'close') open(false);
    else if (a === 'replay') { setEdit(false); deck.replay(); paint(); }
    else if (a === 'end') deck.end();
    else if (a === 'reset-text') { delete A.cur.text[s.id]; keep(); status('Reloading to undo the text edits…'); setTimeout(() => location.reload(), 250); }
    else if (a === 'reset-all') { if (!confirm('Reset every adjustment to the saved project? Unsaved changes are lost.')) return; try { localStorage.removeItem(DRAFT); } catch { /* */ } location.reload(); }
    else if (a === 'export') { const b = new Blob([JSON.stringify(A.cur, null, 2)], { type: 'application/json' }), u = URL.createObjectURL(b), l = document.createElement('a'); l.href = u; l.download = 'adjust.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); }
    else if (a === 'save') {
      status('Saving…');
      try { const r = await fetch('__adjust', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(A.cur) }); if (!r.ok) throw new Error(r.status);
        A.dirty = false; try { localStorage.removeItem(DRAFT); } catch { /* */ } status('Saved to data/adjust.json'); setTimeout(() => status(), 2600); }
      catch { status('Could not save: start the Narrative with START_NARRATIVE.command (tools/serve.py). Use Export instead.'); }
    }
  });
  // the title size as the sheet draws it now (it follows the sheet's unit until a size is set here)
  const titleNow = () => { const h = scene().root.querySelector('.head h1'); return h ? Math.round(parseFloat(getComputedStyle(h).fontSize) * 2) / 2 : 40; };

  // ---------------------------------------------------------------------------------------- text edited on the board
  // the editable elements: under the page, outside its head, outside drawings and controls, holding text of their own
  const own = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  function setEdit(on) {
    editing = on; html.classList.toggle('adj-editing', on);
    document.querySelectorAll('[data-adj-ed]').forEach((el) => { el.removeAttribute('contenteditable'); el.removeAttribute('data-adj-ed'); });
    if (!on) return; const s = scene(); deck.end();
    s.root.querySelectorAll('*').forEach((el) => { if (el.closest('svg, button, a, input, select, textarea, video, [role="slider"]')) return; if (!own(el)) return; el.setAttribute('contenteditable', 'plaintext-only'); el.dataset.adjEd = ''; });
  }
  document.addEventListener('input', (e) => { const el = e.target.closest?.('[data-adj-ed]'); if (!el) return; const s = scenes.find((x) => x.root.contains(el)); if (!s) return;
    const path = pathOf(s.root, el); if (!path) return; const c = el.cloneNode(true); c.querySelectorAll('[data-adj-ed]').forEach((n) => { n.removeAttribute('contenteditable'); n.removeAttribute('data-adj-ed'); });
    (A.cur.text[s.id] ||= {})[path] = { tag: el.tagName, html: c.innerHTML }; keep(); });
  // Esc while typing on the board leaves the text, not Presentation Mode
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && e.target.closest?.('[data-adj-ed], .adj')) { e.stopPropagation(); e.target.blur(); } }, true);

  // ---------------------------------------------------------------------------------------- opening
  function open(v) { html.classList.toggle('adjusting', v); if (v) paint(); else setEdit(false); dispatchEvent(new Event('resize')); }
  addEventListener('keydown', (e) => { if ((e.key === 'a' || e.key === 'A') && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.('input, textarea, select, [contenteditable]')) { e.preventDefault(); open(!html.classList.contains('adjusting')); } });
  // the panel follows the page on the screen
  for (const s of scenes) { const e0 = s.enter; s.enter = () => { e0?.(); if (html.classList.contains('adjusting')) { setEdit(false); paint(); } }; }
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'adj-open'; btn.textContent = 'Adjust'; btn.title = 'Adjust (A)'; btn.addEventListener('click', () => open(true)); document.body.append(btn);
  status();
}
