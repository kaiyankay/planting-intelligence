// R3.1 · Composition · THE WORKBENCH. One page instead of three tabs: what stands around the plan, and the behaviours that
// used to be pages of their own.
//
//   left      the Layers tree of the project (src/project/layers.js) and, under it, My Palette in a compact list
//   top       one row of tools in two groups: PLACE AS (Area · Pattern · Row, and the Local area scope) | EDIT (Select · Move ·
//             Delete). Move and Delete act on the plant that is SELECTED, never on what the camera happens to show. Everything
//             else (replace, values, redistribute, exclude an area, delete the assignment) is offered by the inspector of
//             what is selected. While something is drawn the row also carries Finish and Cancel.
//   right     the inspector of what is in hand or selected (paint.js · renderInspector)
//   bottom    the command bar. OFFLINE: what is typed is kept with the project; no model reads it and nothing here answers
//             as if one had. What can be done by hand for the selection is offered as plain buttons.
//
// THE KIND IS HELD, NOT STORED IN THE MIX. this.kind is the tool; `application()` is what this placement states beyond the
// mix (a grid, an order). Both go to the engine with the placement; readiness is the engine's answer for that kind.
//
// FUNCTIONAL LAYERS come from the roles of the mixes that are placed: one folder per mix, one row per role.
//   Show / Hide, Isolate   display only, in Plan and Axo: nothing is placed, counted or exported differently
//   Lock                   area fills: the plants of the layer are KEPT by the engine (the project's own locks), so a
//                          redistribution, a re-check or a neighbour placed later leaves them where they are. A pattern and
//                          a row have no free positions to keep (the lattice and the line set them); for those the lock
//                          protects the placements of the mix from Trim, Erase and Clear on this page. Both are said.
//   Trim                   a drawn region is cut out of a placement: its ground is free again, its plants go, the rest stays
//
// ORIGINAL | TRIAL. A trial stands beside the design: the preview of a redistribution (the engine computes it, the project
// does not hold it) or a trial placement (held apart by the engine, in no total and no schedule row of the design).
// Nothing here computes a position: every plant, lock and count is the engine's (src/place).
import { PlaceError, ARRANGEMENT_NAME, areaMP, r4 } from '../place/index.js';
import { toMP, intersection, strokeMP } from '../design/geomops.js';
import { renderLayerTree, layerHidden, layerLocked } from '../project/layers.js';
import { esc, f1, f2, plural, short, KINDS, KIND_WORD, KIND_TIP, legacyKind, OPEN_STATES, WHY, kindWord } from './shared.js';

const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const READY = { validated_input: 'ready', provisional: 'values to confirm', concept: 'values to confirm', stale: 'checked again when placed', unsupported: 'cannot be placed', nokind: '' };
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const splitKey = (key) => { const i = String(key).indexOf('|'); return i < 0 ? [String(key), null] : [key.slice(0, i), key.slice(i + 1)]; };

const workbench = {
  // ================================================================ the tool and the kind in hand
  setTool(t) {
    if (!['select', 'place', 'move', 'trim', 'delete'].includes(t)) return; this.closeMenu(); if (t === 'move') return this.run('move'); if (t === 'delete') return this.run('deletePlants');
    if (t !== 'select') { this.issue = null; this.pop = null; } this.swap = null; this.edit = null; this.schedOpen = false; this.moving = false; this.refine = null; this.cand = null; this._clip = null; this._hoverKey = ''; this.hover = null; this.cursor = null; this.resetDraft(); this.trialView = 'trial';
    this.tool = t; this.trim = t === 'trim' ? { pts: [] } : null; this.replacing = false; if (t !== 'select') { this.plantId = null; this.picks = []; }
    if (t === 'trim' && this.ui.S.view !== 'plan') return this.setView('plan'); this.ui.refresh();
  },
  // Area · Pattern · Row: chosen by hand, for the placements that follow. It belongs to no mix and changes none.
  setKind(k) {
    if (!KINDS.includes(k)) return; this.closeMenu(); this.kind = k; this.kindUser = true; this.schedOpen = false; this.moving = false; this.refine = null; this.trim = null; this.plantId = null; this.cand = null; this._clip = null; this._hoverKey = ''; this.hover = null;
    if (k === 'row' && this.scope !== 'bed') this.scope = 'bed'; this.resetDraft(); this.tool = 'place'; this.ui.layerSel = null; if (k === 'row' && this.ui.S.view !== 'plan') return this.setView('plan'); this.ui.refresh();
  },
  // ONE PLANT (Individual planting): which plant of the brush in hand a click sets. The one chosen beside the tool; else the
  // largest of the brush (a recipe with a tree in it is held for its tree), so that a single-plant brush needs no choice.
  singleMembers(m) { return m ? m.members.filter((x) => typeof x.radiusM === 'number' && x.radiusM > 0) : []; },
  singleMember(m = this.mix()) { const L = this.singleMembers(m); if (!L.length) return null; return L.find((x) => x.id === this.singleMemberId) || L.slice().sort((a, b) => b.radiusM - a.radiusM || (b.heightM || 0) - (a.heightM || 0))[0]; },
  // the kind a mix would be placed as now: the one chosen by hand; else what an older mix was saved with (a suggestion); else none
  // Without either, Area: the kind is a tool, and a tool has a first position (the toolbar shows it pressed).
  kindWhen(m) { return this.kindUser && this.kind ? this.kind : legacyKind(m) || 'area_fill'; },
  // ACCEPTED FOR A MIX AS A KIND (readiness.js · settle): the order and the grid the designer accepted once, with the values on
  // the screen. Kept with the project, for the mix as it was then: a mix that was edited since is asked about again.
  accepted(mixId, kind) { const A = this.ui.project && this.ui.project.d.placing, e = A && A[mixId + '|' + kind], m = e ? this.mix(mixId) : null; return e && m && e.revision === m.revision ? e : null; },
  accept(mixId, kind, v) { const pr = this.ui.project; if (!pr) return; const d = pr.d; d.placing = d.placing || {}; if (v) d.placing[mixId + '|' + kind] = v; else delete d.placing[mixId + '|' + kind]; pr.save(); },
  // what THIS placement states beyond the mix. -> { options, grid } as the engine takes them (src/place/assignment.js)
  application(kind, mixId = this.mixId) {
    const hand = mixId === this.mixId, A = hand ? this.app : { spacing: '', layout: null, order: false }, K = this.accepted(mixId, kind), options = {}, grid = {};
    if (kind === 'points') { const v = Number(A.spacing); if (A.spacing !== '' && v > 0) { grid.spacingM = r4(v); grid.layout = A.layout || (K && K.layout) || 'square'; } else if (K && K.spacingM) { grid.spacingM = K.spacingM; grid.layout = K.layout || 'square'; } }
    if ((kind === 'points' || kind === 'row') && (A.order || (K && K.order))) options.memberOrder = { kind: 'proportional_sequence' }; return { options, grid };
  },
  // an assignment that does not exist, for the engine's reader: "this mix, as this kind, with what the placement in hand states"
  pseudo(m, kind) { if (kind === 'single') { const x = this.singleMember(m); return { id: 'asg.asked', mixId: m.id, pattern: 'points', options: { single: true, edgeRule: 'centre_inside', ...(x ? { memberOrder: { kind: 'explicit', memberIds: [x.id] } } : {}) }, points: { source: 'supplied', coordinates: [[0, 0]] } }; }
    const A = this.application(kind, m.id); return { id: 'asg.asked', mixId: m.id, pattern: kind, options: A.options, ...(kind === 'points' ? { points: { source: 'generated', grid: { angleDeg: 0, origin: null, ...(A.grid.spacingM ? { ...A.grid, spacingSource: 'assignment' } : {}) } } } : {}) }; },
  // the derived values of the engine's reader, as a list
  derivedLines(rd) { return rd && rd.derived && rd.derived.length ? `<ul class="plist">${rd.derived.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''; },
  // STATE, for one placement, the order or the grid the engine derived for it. The order is an option of the assignment; a
  // grid is part of how it was applied, so the placement is applied again on the same target with the grid stated (one step).
  confirmHere(id) {
    const P = this.P, a = P.plan.get(id); if (!a) return null; const rd = this.readiness(this.mix(a.mixId), a.pattern, a) || {}, o = rd.order && rd.order.source === 'derived' ? { memberOrder: { kind: rd.order.kind || 'proportional_sequence', ...(rd.order.memberIds ? { memberIds: rd.order.memberIds } : {}) } } : null, g = a.pattern === 'points' && rd.grid && rd.grid.source === 'derived' ? { spacingM: rd.grid.spacingM, layout: rd.grid.layout || 'square' } : null;
    if (!o && !g) { this.toast('Nothing is derived for this placement: its values are stated or come from the mix.'); return null; }
    const said = [g ? `grid ${g.spacingM} m ${g.layout}` : '', o ? 'order by share' : ''].filter(Boolean).join(' · ');
    if (!g) return this.act(() => P.setOptions(id, o, 'state the order of the plants'), `Stated for this placement: ${said}`);
    const r = this.act(() => this.batch('state the grid of the placement', () => { const old = a.points && a.points.grid ? a.points.grid : {}, spec = { mixId: a.mixId, kind: a.pattern, seed: a.seed, createdBy: a.createdBy || 'designer', target: a.target, grid: { angleDeg: old.angleDeg || 0, ...(old.origin ? { origin: old.origin } : {}), ...g }, options: (() => { const x = { ...(a.options || {}), ...(o || {}) }; delete x.trial; return x; })() }; P.remove(id);   // stated values make it a part of the design: it is no trial any more
      return P.apply(spec, { overlap: 'keep_existing' }); }), `Stated for this placement: ${said}`);
    if (r && r.assignment) { this.asgId = r.assignment.id; this.ui.refresh(); } return r;
  },
  // several steps of the engine as ONE step of undo (the steps inside are the engine's own; only their bookkeeping is folded)
  batch(label, fn) { const P = this.P, stack = P.undoStack.slice(), redo = P.redoStack.slice(); try { return P._do(label, () => { const r = fn(); P.undoStack = stack.slice(); return r; }); } catch (e) { P.undoStack = stack; P.redoStack = redo; throw e; } },

  // ================================================================ functional layers: the roles of the placed mixes
  roleOf(mixId, memberId) {
    let M = this._roleMap.get(mixId); if (!M) { M = new Map(); let m = (this.s && this.s.mix(mixId)) || this.mix(mixId); if (!m && this.P) { try { m = this.P.plan.mix(mixId); } catch { m = null; } }
      if (m) for (const x of m.members || []) { const id = x.roleId || x.role || 'plants', def = (m.roles || []).find((r) => r.id === id); M.set(x.id, { id, label: cap((def && def.name) || x.role || 'Plants') }); } this._roleMap.set(mixId, M); }
    return M.get(memberId) || { id: 'plants', label: 'Plants' };
  },
  // the Planting design rows of the Layers tree: one folder per placed mix, one row per role, with what stands now
  layerNodes() {
    const P = this.P; if (!P) return []; if (this._ln && this._ln.rev === P.rev) return this._ln.v; const by = new Map();
    for (const a of P.plan.list) { if (by.has(a.mixId)) continue; const N = { key: a.mixId, label: short(a.mixName), count: 0, roles: new Map() }, m = (this.s && this.s.mix(a.mixId)) || this.mix(a.mixId); by.set(a.mixId, N);
      if (m) { N.label = short(m.name); for (const x of m.members || []) { const r = this.roleOf(a.mixId, x.id); if (!N.roles.has(r.id)) N.roles.set(r.id, { key: a.mixId + '|' + r.id, label: r.label, count: 0 }); } } }
    for (const q of P.plants()) { const N = by.get(q.mixId); if (!N) continue; N.count++; const r = this.roleOf(q.mixId, q.memberId); let c = N.roles.get(r.id); if (!c) { c = { key: q.mixId + '|' + r.id, label: r.label, count: 0 }; N.roles.set(r.id, c); } c.count++; }
    const v = [...by.values()].map((N) => ({ key: N.key, label: N.label, count: N.count, children: [...N.roles.values()] })); this._ln = { rev: P.rev, v }; return v;
  },
  layerPlants(key) { const [mixId, roleId] = splitKey(key); return this.P.plants().filter((q) => q.mixId === mixId && (roleId === null || this.roleOf(mixId, q.memberId).id === roleId)); },
  layerLabel(key) { const [mixId, roleId] = splitKey(key), N = this.layerNodes().find((n) => n.key === mixId), m = this.mix(mixId), c = N && roleId !== null ? N.children.find((x) => x.key === key) : null; return (N ? N.label : m ? short(m.name) : mixId) + (roleId !== null ? ' · ' + (c ? c.label : cap(roleId)) : ''); },
  // is this plant not drawn: its layer is hidden, or another layer is isolated. Display only.
  hiddenPlant(q) { const r = this.roleOf(q.mixId, q.memberId).id, iso = this.isolate; if (iso) { const [m, ro] = splitKey(iso); return q.mixId !== m || (ro !== null && ro !== r); } return layerHidden(this.ui.project, q.mixId, r); },
  layerKey() { return JSON.stringify(this.ui.project.d.layers.hidden) + '~' + (this.isolate || ''); },
  // any lock on a mix (the whole mix or one of its layers) keeps its placements from Trim, Erase and Clear on this page
  asgLocked(a) { const L = this.ui.project.d.layers.locked; return Object.keys(L).some((k) => L[k] && (k === a.mixId || k.startsWith(a.mixId + '|'))); },
  // locks of the engine, many at once and as one step (what project.setLock does for one plant)
  _setLocks(add, del, label) {
    const P = this.P; if (!add.length && !del.length) return 0; const A = new Set(add), D = new Set(del);
    P._do(label, () => { for (const id of A) P.locks.add(id); for (const id of D) P.locks.delete(id); for (const a of P.plan.list) { const r = P.results.get(a.id); if (!r || !r.ok || !r.plants.some((q) => A.has(q.id) || D.has(q.id))) continue; P.results.set(a.id, { ...r, plants: r.plants.map((q) => (A.has(q.id) ? { ...q, locked: true } : D.has(q.id) ? { ...q, locked: false } : q)) }); } return { locked: A.size, released: D.size }; });
    this.save(); return A.size + D.size;
  },
  // the plants the engine can keep: those of a current area fill
  _lockable() { const P = this.P, stale = new Set(P.stale().map((s) => s.id)), ok = new Set(P.plan.list.filter((a) => a.pattern === 'area_fill' && !stale.has(a.id)).map((a) => a.id)); return (q) => ok.has(q.assignmentId); },
  // the tree changed the lock of a layer: the engine's locks follow. Said: how many are kept, and what a lock cannot be for
  lockLayer(key) {
    const pr = this.ui.project, can = this._lockable(), qs = this.layerPlants(key), add = [], del = []; let fixed = 0;
    for (const q of qs) { if (!can(q)) { fixed++; continue; } const want = layerLocked(pr, q.mixId, this.roleOf(q.mixId, q.memberId).id); if (want && !q.locked) add.push(q.id); else if (!want && q.locked) del.push(q.id); }
    const on = !!pr.d.layers.locked[key]; try { this._setLocks(add, del, on ? 'lock a layer' : 'unlock a layer'); } catch (e) { if (!(e instanceof PlaceError)) throw e; this.toast(e.message, 'warn'); return; }
    const nm = this.layerLabel(key), tail = fixed ? ` · ${plural(fixed, 'plant')} in a pattern or a row: their positions are set by the lattice and the line, and the lock keeps their placement from Trim, Erase and Clear` : '';
    this.toast(on ? `${nm} locked · ${plural(qs.length - fixed, 'plant')} kept where ${qs.length - fixed === 1 ? 'it is' : 'they are'} when the bed is placed again${tail}` : `${nm} unlocked${del.length ? ` · ${plural(del.length, 'plant')} released` : ''}`);
  },
  // plants placed after a layer was locked are kept too, before anything is placed again
  holdLayerLocks() { const P = this.P, pr = this.ui.project; if (!P || !Object.keys(pr.d.layers.locked).length) return 0; const can = this._lockable(), add = []; for (const q of P.plants()) if (!q.locked && can(q) && layerLocked(pr, q.mixId, this.roleOf(q.mixId, q.memberId).id)) add.push(q.id); if (add.length) this._setLocks(add, [], 'keep the locked layer'); return add.length; },
  // after an undo, a redo or a file: a layer whose plants the engine no longer keeps is not shown as locked
  syncLayerState() { const P = this.P, pr = this.ui.project, L = pr.d.layers.locked; if (!P) return; const can = this._lockable(); let ch = false; for (const key of Object.keys(L)) { const qs = this.layerPlants(key).filter(can); if (qs.length && !qs.some((q) => q.locked)) { delete L[key]; ch = true; } } if (this.ui.layerSel && !P.plan.list.some((a) => a.mixId === splitKey(this.ui.layerSel)[0])) this.ui.layerSel = null; if (this.isolate && !P.plan.list.some((a) => a.mixId === splitKey(this.isolate)[0])) this.isolate = null; if (ch) pr.save(); },
  // the tree calls this: select (key or null) · lock (the tree has already toggled the mark) · menu
  layerAction(action, key, el) {
    if (action === 'select') { this.closeMenu(); if (key) { this.plantId = null; this.moving = false; this.refine = null; if (this.tool !== 'select') { this.tool = 'select'; this.trim = null; this.resetDraft(); } } return; }
    if (action === 'lock') return this.lockLayer(key);
    if (action === 'menu') return this.menu && this.menu.key === key ? this.closeMenu() : this.openMenu(key, el);
  },
  layerDo(what, key) {
    const ui = this.ui, pr = ui.project, L = pr.d.layers, flip = (map) => { if (map[key]) delete map[key]; else map[key] = true; }; this.closeMenu();
    switch (what) {
      case 'tree': this.treeMin = !this.treeMin; ui.refresh(); return requestAnimationFrame(() => ui.relayout && ui.relayout());
      case 'hide': case 'show': flip(L.hidden); return pr.touch('layers');
      case 'isolate': this.isolate = this.isolate === key ? null : key; return ui.refresh();
      case 'showAll': this.isolate = null; L.hidden = {}; return pr.touch('layers');
      case 'lock': case 'unlock': flip(L.locked); this.lockLayer(key); return pr.touch('layers');
      case 'select': ui.layerSel = key; this.layerAction('select', key); return ui.refresh();
      case 'unselect': ui.layerSel = null; return ui.refresh();
      case 'trim': { const [mixId, roleId] = splitKey(key); ui.layerSel = mixId; this.plantId = null; if (roleId !== null) this.toast('Trim cuts ground out of the whole mix there. To take one layer out in one place, make a local variant of the mix.'); return this.setTool('trim'); }
      case 'variant': return this.variantDialog(null, splitKey(key)[0]);
      case 'delete': { const [mixId, roleId] = splitKey(key), n = this.P.plan.list.filter((a) => a.mixId === mixId).length, nm = this.layerLabel(mixId); if (!n) return;
        if (roleId !== null) return this.ask('Delete this layer?', `<p class="minor"><b>${esc(this.layerLabel(key))}</b> is a part of the mix ${esc(nm)}: a mix is one thing wherever it is placed, and Composition never changes its plants. Two things can be done.</p><div class="callout"><strong>Without this layer, in one place</strong><p>Make a local variant of the mix, take the layer out of it in Planting Strategy, and place the variant on the local area.</p></div><div class="callout warn"><strong>Clear the mix</strong><p>${plural(n, 'placement')} of ${esc(nm)} with all its layers. Undo restores them.</p></div>`, [{ label: `Clear ${plural(n, 'placement')}`, act: 'clearMixYes', data: { mix: mixId } }, { label: 'Make a local variant', act: 'variantMix', data: { mix: mixId }, primary: true }]);
        return this.ask('Clear this mix from the plan?', `<p class="minor">${plural(n, 'placement')} of ${esc(nm)} and ${plural(this.layerPlants(mixId).length, 'plant')} are removed. The saved mix and the beds stay. Undo restores everything.</p>`, [{ label: `Clear ${plural(n, 'placement')}`, act: 'clearMixYes', data: { mix: mixId }, primary: true }]); }
      default: return undefined;
    }
  },
  clearMixYes(mixId) {
    this.closeModal(); const P = this.P, list = P.plan.list.filter((a) => a.mixId === mixId); if (!list.length) return null; if (list.some((a) => this.asgLocked(a))) { this.toast('A layer of this mix is locked. Unlock it in Layers first.', 'warn'); return null; }
    const nm = short(list[0].mixName); this.plantId = null; this.refine = null; if (list.some((a) => a.id === this.asgId)) this.asgId = null; if (this.ui.layerSel && splitKey(this.ui.layerSel)[0] === mixId) this.ui.layerSel = null; if (this.isolate && splitKey(this.isolate)[0] === mixId) this.isolate = null;
    return this.act(() => this.batch(`clear ${nm}`, () => { for (const a of list) P.remove(a.id); return { removed: list.length }; }), `${nm} cleared · ${plural(list.length, 'placement')} · Undo available`);
  },
  openMenu(key, el) {
    const L = this.ui.project.d.layers, [, roleId] = splitKey(key), hidden = !!L.hidden[key], locked = !!L.locked[key], host = this.$('#cmpmenu'), wr = this.work.getBoundingClientRect(), r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
    const item = (what, label, cls = '') => `<button role="menuitem" class="${cls}" data-act="layerDo" data-do="${what}" data-key="${esc(key)}">${label}</button>`;
    host.innerHTML = `<div class="menuhead">${esc(this.layerLabel(key))}</div>${item(hidden ? 'show' : 'hide', hidden ? 'Show' : 'Hide <small>display only</small>')}${item('isolate', this.isolate === key ? 'Show all layers' : 'Isolate')}${item(locked ? 'unlock' : 'lock', locked ? 'Unlock' : 'Lock')}${item('select', 'Select')}<hr>${item('trim', 'Trim…')}${item('variant', roleId !== null ? 'Replace or remove locally…' : 'Make a local variant…')}${item('delete', 'Delete…', 'danger')}`;
    host.hidden = false; host.dataset.cmpMenu = key; this.menu = { key }; const x = r ? r.right + 6 - wr.left : 276, y = r ? r.top - 4 - wr.top : 120; host.style.left = Math.round(x) + 'px'; host.style.top = Math.round(Math.max(6, Math.min(y, wr.height - host.offsetHeight - 8))) + 'px';
    if (!this._menuOff) { this._menuOff = (e) => { if (this.menu && !(e.target.closest && (e.target.closest('#cmpmenu') || e.target.closest('[data-lt-menu]')))) this.closeMenu(); }; window.addEventListener('pointerdown', this._menuOff, true); }
  },
  closeMenu() { if (!this.menu) return; this.menu = null; const el = this.work && this.work.querySelector('#cmpmenu'); if (el) { el.hidden = true; el.innerHTML = ''; delete el.dataset.cmpMenu; } },

  // ================================================================ Trim and Erase
  // what Trim cuts: the placements of the selected layer's mix, else the selected placement. Never a row, never a locked mix.
  trimTargets() { const P = this.P, LS = this.ui.layerSel || null, one = this.asgId ? P.plan.get(this.asgId) : null, list = LS ? P.plan.list.filter((a) => a.mixId === splitKey(LS)[0]) : one ? [one] : []; return list.filter((a) => a.pattern !== 'row' && a.region && !this.asgLocked(a)); },
  _cutMP(pts) { return [[[...pts, pts[0]].map((q) => [r4(q[0]), r4(q[1])])]]; },
  trimArea() { const T = this.trim; if (!T) return 0; const pts = T.pts.concat(this.cursor ? [this.cursor] : []); if (pts.length < 3) return 0; try { const cut = this._cutMP(pts); return this.trimTargets().reduce((s, a) => s + areaMP(intersection(a.region, cut)), 0); } catch { return 0; } },
  trimPick(x, y) {
    const P = this.P, ui = this.ui; if (!this.trim) this.trim = { pts: [] };
    if (!this.trimTargets().length) { const id = P.at(x, y)[0], a = id ? P.plan.get(id) : null;
      if (a && this.asgLocked(a)) this.toast(`${short(a.mixName)} has a locked layer: it is not trimmed. Unlock it in Layers first.`, 'warn');
      else if (a) { ui.layerSel = null; this.asgId = a.id; this.bedId = a.bedIds[0]; this.plantId = null; this.toast(`Trimming ${short(a.mixName)}: click the corners of the region to cut out.`); }
      else this.toast('Click a placed area or pattern first: Trim cuts a region out of it. A row is not trimmed: clear it and draw its line again.', 'warn');
      ui.refresh(); return true; }
    const T = this.trim.pts; if (T.length >= 3 && Math.hypot(T[0][0] - x, T[0][1] - y) * ui.scene.camera.zoom < 10) { this.trimClose(); return true; } T.push([r4(x), r4(y)]); ui.refresh(); return true;
  },
  trimClose() { const T = this.trim; if (!T || T.pts.length < 3) { this.toast('A region needs at least three corners.', 'warn'); return null; } return this.trimDo(T.pts.slice()); },
  // CUT a drawn region out of the placements. Each piece is taken with the engine's own Replace (the same mix, the same kind,
  // on the drawn ground) and that piece is then cleared: what is left is what the engine itself keeps of the placement.
  trimDo(pts) {
    const P = this.P, targets = this.trimTargets(); if (!pts || pts.length < 3) { this.toast('A region needs at least three corners.', 'warn'); return null; }
    if (!targets.length) { this.toast('Select a placed area or pattern first: Trim cuts a region out of it.', 'warn'); return null; }
    let cut; const jobs = []; try { cut = this._cutMP(pts); for (const a of targets) { const part = intersection(a.region, cut); if (areaMP(part) > 0.005) jobs.push({ a, part }); } } catch { jobs.length = 0; }
    if (!jobs.length) { this.toast('This region does not touch the selected placement. Nothing was cut.', 'warn'); return null; }
    this.holdLayerLocks(); const ids0 = new Set(P.plants().map((q) => q.id)), before = P.plants().length, name = short(jobs[0].a.mixName), bedOf = (a, poly) => { if (a.bedIds.length === 1) return a.bedIds[0]; let best = a.bedIds[0], m2 = -1; for (const id of a.bedIds) { const b = this.bed(id); if (!b) continue; const v = areaMP(intersection(toMP(b.geometry), [poly])); if (v > m2) { m2 = v; best = id; } } return best; };
    const r = this.act(() => this.batch(`trim ${name}`, () => { let m2 = 0, gone = 0; for (const { a, part } of jobs) { for (const poly of part) { const n0 = P.plants().length, res = P.apply({ mixId: a.mixId, kind: a.pattern, seed: a.seed, createdBy: 'trim', target: { kind: 'region', bedId: bedOf(a, poly), geometry: { type: 'Polygon', coordinates: poly } } }, { overlap: 'replace' }), cutM2 = res.assignment.areaM2 || 0; m2 += cutM2; P.remove(res.assignment.id);
          // the cut is recorded on the placement it was taken from: ground of the bed kept free of this mix (the bed itself is unchanged)
          if (P.plan.get(a.id) && typeof P.noteExclusion === 'function') { const ring = poly[0] || [], cx = ring.reduce((s, p) => s + p[0], 0) / Math.max(1, ring.length), cy = ring.reduce((s, p) => s + p[1], 0) / Math.max(1, ring.length); P.noteExclusion(a.id, { areaM2: cutM2, x: cx, y: cy, plants: Math.max(0, before - P.plants().length) }); } void n0; } if (!P.plan.get(a.id)) gone++; } const ids1 = new Set(P.plants().map((q) => q.id)); let out = 0, anew = 0; for (const id of ids0) if (!ids1.has(id)) out++; for (const id of ids1) if (!ids0.has(id)) anew++; return { cutM2: r4(m2), removedPlacements: gone, removedPlants: out, setAgain: anew }; }),
      (x) => `${f1(x.cutM2)} m² kept free of ${name} · ${plural(x.removedPlants, 'plant')} taken out${x.setAgain ? ` · ${plural(x.setAgain, 'plant')} set again along the new edge` : ''}${x.removedPlacements ? ` · ${plural(x.removedPlacements, 'placement')} gone whole` : ''} · the bed outline is unchanged · Undo available`);
    if (r) { this.trim = this.tool === 'trim' ? { pts: [] } : null; this.cursor = null; if (this.asgId && !P.plan.get(this.asgId)) this.asgId = null; this.ui.refresh(); } return r;
  },
  // the placement under a point: a row near its line (a row holds no ground), else the fill that holds the ground there
  asgAt(x, y) { const P = this.P; let best = null, bd = Infinity; for (const a of P.plan.list) { if (a.pattern !== 'row') continue; const c = a.line.coordinates; for (let i = 0; i < c.length - 1; i++) { const d = segDist(x, y, c[i], c[i + 1]); if (d < bd) { bd = d; best = a; } } } if (best && bd <= Math.max(0.35, 8 / this.ui.scene.camera.zoom)) return best; const id = P.at(x, y)[0]; return id ? P.plan.get(id) : null; },
  asgHover(a) { let mp; try { mp = a.pattern === 'row' ? strokeMP(a.line.coordinates, 0.3) : a.region; } catch { mp = null; } if (!mp || !mp.length) return null; const byBed = new Map(a.bedIds.map((id) => [id, mp])); return { key: 'erase:' + a.id + ':' + a.revision, mp, byBed, bedIds: a.bedIds, areaM2: a.areaM2 || 0, erase: true, target: { kind: 'assignment', id: a.id } }; },
  // ================================================================ the picked plants: one, or several with Shift
  // What Replace, Move and Delete act on. Nothing is guessed from the zoom: a plant is picked by a click on it.
  picked() { const P = this.P; if (!P || !this.plantId || !P.find(this.plantId)) return []; const ids = (this.picks || []).filter((id) => P.find(id)); return ids.includes(this.plantId) ? ids : [this.plantId]; },
  pickPlant(q, add = false) {
    const P = this.P, a0 = this.plantId ? (P.find(this.plantId) || {}).a : null; let set = new Set(add ? this.picked() : []);
    // several plants are picked within one placement: a click with Shift in another placement starts again there
    if (add && a0 && a0.id !== q.assignmentId) set = new Set(); if (add && set.has(q.id)) set.delete(q.id); else set.add(q.id);
    this.picks = [...set]; this.plantId = set.has(q.id) ? q.id : this.picks[this.picks.length - 1] || null; this.moving = false; this.replacing = false; this.swap = null; this.edit = null;
    if (this.plantId) { const a = P.find(this.plantId).a; this.asgId = a.id; this.bedId = a.bedIds[0]; }
  },
  // DELETE the picked plants. The others stay where they are; the bed and the ground of the placement are not touched; each
  // position is recorded as an opening the designer made (project.erasePlants). A whole placement is deleted from its own
  // inspector (Delete assignment), never from here.
  deletePicked() {
    const P = this.P, ids = this.picked(); if (!ids.length) { this.toast('Select a plant first: click it on the plan. Shift adds more.', 'warn'); return null; }
    const fs = ids.map((id) => P.find(id)).filter(Boolean), kept = fs.filter((f) => f.q.locked), lay = fs.find((f) => this.asgLocked(f.a));
    if (lay) { this.toast(`${short(lay.a.mixName)} has a locked layer: nothing of it is deleted. Unlock it in Layers first.`, 'warn'); return null; }
    if (kept.length) { this.toast(kept.length === 1 && ids.length === 1 ? 'This plant is kept by you: unlock its location first.' : `${plural(kept.length, 'plant')} of the selection ${kept.length === 1 ? 'is' : 'are'} kept by you: unlock ${kept.length === 1 ? 'it' : 'them'} first.`, 'warn'); return null; }
    const what = ids.length === 1 ? this.memberName(fs[0].a.mixId, fs[0].q.memberId) || 'Plant' : plural(ids.length, 'plant'); this.plantId = null; this.picks = []; this.moving = false; this.replacing = false;
    return this.act(() => P.erasePlants(ids), `${what} deleted · every other plant stays where it is · Undo available`);
  },
  // REPLACE the picked plants where they stand, by another plant of the same mix: every member, tested at those positions
  swapChoices() {
    const P = this.P, ids = this.picked(), f = ids.length ? P.find(ids[0]) : null; if (!f) return null; const key = [P.rev, ids.join(','), f.a.mixId].join('|'); if (this._swc && this._swc.key === key) return this._swc.v;
    const r = P.result(f.a.id), here = new Set(ids.map((id) => (P.find(id) || { q: {} }).q.memberId)), rows = [];
    for (const b of (r && r.ok ? r.counts.byMember : [])) { if (here.size === 1 && here.has(b.memberId)) continue; let c; try { c = P.previewSwapPlants(f.a.id, ids, b.memberId, { dry: true }); } catch (e) { if (!(e instanceof PlaceError)) throw e; c = { ok: false, note: e.message, code: e.code }; } if (c.code === 'NO_CHANGE') continue; rows.push({ memberId: b.memberId, radiusM: b.radiusM ?? null, count: b.count, check: c }); }
    const v = { a: f.a, q: f.q, ids, rows }; this._swc = { key, v }; return v;
  },
  swapPickedTry(memberId) {
    const P = this.P, ids = this.picked(), f = ids.length ? P.find(ids[0]) : null; if (!f) return; if (this.refine) { this.toast('Apply or discard the trial first.', 'warn'); return; }
    if (this.asgLocked(f.a)) { this.toast(`${short(f.a.mixName)} has a locked layer: its plants are not replaced. Unlock it in Layers first.`, 'warn'); return; }
    const old = ids.length === 1 ? this.memberName(f.a.mixId, f.q.memberId) || 'the plant' : plural(ids.length, 'plant'), nn = this.memberName(f.a.mixId, memberId) || 'another plant'; this.holdLayerLocks(); this.trialView = 'trial'; let pv = null;
    try { pv = P.previewSwapPlants(f.a.id, ids, memberId); } catch (e) { if (!(e instanceof PlaceError)) throw e; pv = { ok: false, id: f.a.id, note: e.message, reasons: [e.message] }; }
    this.refine = { id: f.a.id, drawing: false, pts: [], within: null, preview: pv, swap: { asgId: f.a.id, picked: ids.slice(), oldName: old, newName: nn } }; this.replacing = false; this.plantId = null; this.asgId = f.a.id;
    if (!pv.ok) this.toast('This cannot be applied: ' + (pv.note || (pv.reasons || []).join('; ')), 'warn'); this.ui.refresh();
  },
  // ================================================================ what is to review, by bed (for the plan seen from far)
  // -> Map(bedId -> { n, open, stale, empty, held, trial, unknown, parts[] }); n counts what needs a decision, not unknown fit
  bedIssues() {
    const P = this.P; if (this._bi && this._bi.rev === P.rev) return this._bi.v; const v = new Map(), at = (id) => { let e = v.get(id); if (!e) { e = { n: 0, open: 0, stale: 0, empty: 0, held: 0, trial: 0, unknown: 0, parts: [] }; v.set(id, e); } return e; }, bedOf = (a, u) => (a.bedIds.length === 1 ? a.bedIds[0] : (this.ui.ws.bedAt(u.x, u.y) || {}).bedId || a.bedIds[0]);
    for (const a of P.plan.list) { const st = P.stateOf(a.id).state, r = P.result(a.id); for (const id of a.bedIds) { const e = at(id); if (st === 'stale') e.stale++; else if (OPEN_STATES.includes(st)) e.open++; else if (st === 'trial') e.trial++; }
      if (!r || !r.ok || st === 'stale') continue; for (const u of r.points ? r.points.unfilled : r.row ? r.row.gaps : []) { if (P.gapDecision(a.id, u)) at(bedOf(a, u)).kept = (at(bedOf(a, u)).kept || 0) + 1; else at(bedOf(a, u)).empty++; } for (const q of r.plants) if (q.fit === 'unknown') at(bedOf(a, q)).unknown++; if (this.heldBack(r)) at(a.bedIds[0]).held++; }
    for (const e of v.values()) { e.n = e.open + e.stale + e.empty + e.held; e.parts = [e.open ? `${plural(e.open, 'placement')} not placed` : '', e.stale ? `${e.stale} out of date` : '', e.empty ? plural(e.empty, 'empty position') : '', e.held ? `${plural(e.held, 'fill')} short of its mix` : '', e.trial ? plural(e.trial, 'trial') : '', e.unknown ? `${e.unknown} fit unknown` : '', e.kept ? `${plural(e.kept, 'gap')} kept by decision` : ''].filter(Boolean); }
    this._bi = { rev: P.rev, v }; return v;
  },

  // ================================================================ a reported position, looked at
  // Only what the engine reported is ever listed: the empty points of a pattern and the gaps of a row, each with the reason
  // it gave. An area fill reports areas and no positions, so it has none here (its end report is in its own inspector).
  issueList(a) { const r = a ? this.P.result(a.id) : null; if (!r || !r.ok || this.state(a.id).state === 'stale') return []; return r.points ? r.points.unfilled : r.row ? r.row.gaps : []; },
  issueNow() { const I = this.issue; if (!I || !this.P) return null; const a = this.P.plan.get(I.asgId), list = this.issueList(a), u = list[I.i]; if (!u) { this.issue = null; return null; }
    const due = u.planned || u.memberId || null, R = due ? this.params(a.mixId, a.pattern, a) : null, pr = R ? R.plants.find((p) => p.memberId === due) : null; return { a, i: I.i, u, list, due, radiusM: pr && typeof pr.radius.v === 'number' ? pr.radius.v : 0 }; },
  issueAt(x, y) { if (!this._marks || this.tool !== 'select') return null; const P = this.P, b = this.bed(), sc = this._marks.scope, set = sc === 'all' ? P.plan.list : sc === 'bed' && b ? P.inBed(b.bedId) : this.issue ? [P.plan.get(this.issue.asgId)].filter(Boolean) : []; let best = null, bd = Math.max(0.32, 10 / (this.ui.scene.camera.zoom || 1));
    for (const a of set) this.issueList(a).forEach((u, i) => { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; best = { id: a.id, i }; } }); return best; },
  issueShow(id, i) { const P = this.P, ui = this.ui, a = P.plan.get(id), u = this.issueList(a)[i]; if (!u) return; this.closeModal(); if (this.tool !== 'select') this.setTool('select'); this.issue = { asgId: id, i }; this.pop = { kind: 'issue', view: 'menu' }; this.asgId = id; this.bedId = (ui.ws.bedAt(u.x, u.y) || {}).bedId || a.bedIds[0]; this.plantId = null; ui.layerSel = null; this.moving = false; this.refine = null;
    if (ui.S.view === 'section') this.setView('plan'); const k = 2.6, z = ui.scene.zAt(u.x, u.y), dir = ui.S.view === 'axo' ? { az: ui.axoAz(), el: 38 } : { az: ui.planAz(), el: 90 }; ui.scene._cancelTween(); ui.scene._userMoved = false; this.focusOn = true;
    ui.cam.fit({ kind: 'points', points: [[u.x - k, u.y - k, z], [u.x + k, u.y - k, z], [u.x + k, u.y + k, z], [u.x - k, u.y + k, z]] }, { animate: true, ...dir }); ui.refresh(); },
  issueWhy(u, a) { const T = u.tried || [], d = (T.find((t) => t.memberId === (u.planned || u.memberId)) || T[0] || u).detail || {}, m = (v) => (typeof v === 'number' ? v.toFixed(2) + ' m' : null);
    if (u.reason === 'edge' && m(d.distanceM)) return `${m(d.distanceM)} from the outline; this plant needs ${m(d.neededM)}.`;
    if ((u.reason === 'neighbour' || u.reason === 'own' || u.reason === 'obstacle') && m(d.distanceM)) return `${m(d.distanceM)} from ${u.reason === 'obstacle' ? 'the trunk' : 'the plant that is there'}; ${m(d.neededM)} is needed between the two.`;
    if (u.reason === 'fixed_element') return m(d.distanceM) ? `${m(d.distanceM)} from a kept element; ${m(d.neededM)} is needed.` : 'The position is on a kept element of the site.';
    if (u.reason === 'environment') { const W = { light: 'light', moisture: 'soil moisture', drainage: 'drainage', ph: 'soil pH' }, bad = Object.entries(d.checks || {}).filter(([, v]) => v === 'not_supported').map(([k]) => W[k] || k); return bad.length ? `Recorded conditions here do not suit it: ${bad.join(', ')}.` : 'The recorded conditions here are known not to suit it.'; }
    if (u.reason === 'unknown_environment') return 'Nothing is recorded that says it fits here, and this placement skips such positions.';
    return ''; },
  inspIssue(I) { const a = I.a, u = I.u, n = I.list.length, row = a.pattern === 'row', nm = I.due ? this.memberName(a.mixId, I.due) : null, tried = (u.tried || []).filter((t) => t.memberId !== I.due), why = this.issueWhy(u, a), kept = this.P.gapDecision(a.id, u), same = I.list.filter((k) => k.reason === u.reason && !this.P.gapDecision(a.id, k)).length;
    return `<div class="section issue" data-cmp-issue="${a.id}:${I.i}" data-reason="${esc(u.reason)}"><button class="link" data-act="issueBack">← Back to the placement</button><h2 style="margin-top:12px">${esc(WHY[u.reason] || u.reason)}</h2><div class="eyebrow">Looking at · empty ${row ? 'position' : 'point'}</div><p class="minor">${esc(short(a.mixName))} · ${esc(ARRANGEMENT_NAME[a.pattern])} · ${I.i + 1} of ${n}${n > 1 ? ` <span class="pager"><button class="btn-sm" data-act="issueStep" data-step="-1" aria-label="Previous empty position">‹</button><button class="btn-sm" data-act="issueStep" data-step="1" aria-label="Next empty position">›</button></span>` : ''}</p>
<div class="callout warn"><strong>${nm ? `${esc(nm)} was due here` : 'No plant stands here'}</strong><p>${esc(why || (u.note ? u.note.charAt(0).toUpperCase() + u.note.slice(1) + '.' : ''))}${row && typeof u.arcM === 'number' ? ` ${u.arcM.toFixed(1)} m along the line.` : ''}</p>${tried.length ? `<p class="small">Also tried: ${tried.map((t) => `${esc(this.memberName(a.mixId, t.memberId) || '')} (${esc((WHY[t.reason] || t.reason).toLowerCase())})`).join(', ')}.</p>` : ''}</div>
${kept ? `<div class="callout" data-cmp-gapkept><strong>Kept as a gap · your decision</strong><p>Recorded with this placement${kept.at ? ' on ' + esc(new Date(kept.at).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' })) : ''}. It stays empty, is counted apart from the positions to review, and is written into the Composition file.</p><button class="btn-sm" data-act="gapReopen">Reopen</button></div>` : `${same > 1 ? `<button class="link" data-act="gapKeepAll" data-id="${a.id}" data-reason="${esc(u.reason)}" data-cmp-gapkeepall>Keep all ${same} with this reason</button>` : ''}`}<p class="small foot" data-cmp-issuewhere>Reported by the placement engine. What can be done is offered at the position on the plan; every change is a trial first.</p></div>`; },
  // the empty positions of one placement, by reason: each row opens the first of its kind on the plan
  issueRows(a) { const list = this.issueList(a), by = new Map(); list.forEach((u, i) => { const e = by.get(u.reason) || { n: 0, first: i, kept: 0 }; e.n++; if (this.P.gapDecision(a.id, u)) e.kept++; else if (e.open === undefined) { e.open = i; } by.set(u.reason, e); }); if (!list.length) return '';
    return `<div class="issuerows" data-cmp-issuerows>${[...by.entries()].sort((x, y) => y[1].n - x[1].n).map(([k, e]) => `<button class="wide left" data-act="issue" data-id="${a.id}" data-i="${e.open ?? e.first}" data-cmp-issuerow="${esc(k)}"><span>${esc(WHY[k] || k)}</span><span class="minor">${e.n}${e.kept ? ` · ${e.kept} kept` : ''} · show ›</span></button>`).join('')}</div>`; },

  // ================================================================ history: every step, and back to any of them
  historyDialog() {
    const P = this.P, U = P.undoStack, R = P.redoStack; if (!U.length && !R.length) return;
    const rows = [...R.map((u, i) => `<li class="redo" data-cmp-hist="redo"><span>${esc(cap(u.label))}</span><small>${i === R.length - 1 ? 'undone · Redo brings it back' : 'undone'}</small></li>`), ...U.map((u, i) => ({ u, n: U.length - i })).reverse().map(({ u, n }) => `<li data-cmp-hist="${n}"><span>${esc(cap(u.label))}</span><button class="btn-sm" data-act="historyTo" data-n="${n}">${n === 1 ? 'Undo' : `Back to before this (${n})`}</button></li>`)];
    this.ask('History', `<p class="minor">Every step of this composition, the latest first. Going back undoes that step and all after it; Redo brings them back one by one. A trial is a step like any other; the committed design never contains it.</p><ol class="histlist" data-cmp-histlist>${rows.join('')}</ol>`, R.length ? [{ label: 'Redo', act: 'historyRedo', primary: true }] : [], { cancel: 'Close', wide: true });
  },

  // ================================================================ a local replacement makes a VARIANT of the mix
  variantDialog(plantId, mixId = null) {
    const P = this.P, f = plantId ? P.find(plantId) : null, src = f ? f.a.mixId : mixId, m = src ? this.mix(src) : null; if (!m) return; const kind = f ? f.a.pattern : null;
    this.ask('A local variant of the mix', `<p class="minor">${f ? `<b>${esc(this.nameOf(f.q))}</b> stands here as a part of ${esc(short(m.name))}. ` : ''}A mix is one thing wherever it is placed, and Composition never changes its plants. Replacing or removing a plant in one place therefore makes a <b>variant</b> of the mix, placed on the local area only. ${esc(short(m.name))} and its other placements stay exactly as they are.</p><div class="callout"><strong>What happens</strong><p>1 · A copy, “${esc(short(m.name))} (local variant)”, is added to My Palette.<br>2 · Planting Strategy opens on it: replace or remove the plant there, with what is known about the plants, and save.<br>3 · Back in Composition it is in hand${kind ? ` as ${KIND_WORD[kind]}` : ''}: draw the local area it takes. It replaces the mix only there.</p></div>`, [{ label: 'Make the variant', act: plantId ? 'variantYes' : 'variantMix', data: plantId ? { id: plantId } : { mix: src }, primary: true }], { wide: true });
  },
  variantMake(plantId, mixId = null) {
    this.closeModal(); const P = this.P, ui = this.ui, s = this.s, f = plantId ? P.find(plantId) : null, srcId = f ? f.a.mixId : mixId, src = srcId ? s.mix(srcId) : null; if (!src) return null;
    // no ' · ' in the name: Composition shortens a name at that mark, and the variant must read apart from its source
    const base = short(src.name) + ' (local variant)', taken = new Set(s.mixes.map((x) => x.name)); let name = base, k = 2; while (taken.has(name)) name = `${base} ${k++}`;
    let v; try { v = s.duplicate(srcId, name); } catch (e) { this.toast('The variant could not be made: ' + (e.message || e), 'warn'); return null; }
    ui.mix.save(); this.sync(); const sel = this.asgId ? P.plan.get(this.asgId) : null, a = f ? f.a : sel && sel.mixId === srcId ? sel : P.plan.list.find((x) => x.mixId === srcId) || null;
    this.pendingVariant = { mixId: v.id, from: srcId, kind: a ? a.pattern : this.kindUser ? this.kind : legacyKind(src), bedId: a ? a.bedIds[0] : this.bedId }; this.plantId = null; this.moving = false;
    ui.project.note('composition', `Local variant “${name}” made from ${short(src.name)}`); this.run('stage', { stage: 'mix', mix: v.id }); return { mixId: v.id, name };
  },

  // ================================================================ drawing the workbench
  renderLeft() {
    const host = this.$('#cmptree'); host.dataset.min = this.treeMin ? '1' : '0';
    if (this.treeMin) host.innerHTML = `<button type="button" class="lt-open" data-act="layerDo" data-do="tree" data-cmp-treeopen aria-expanded="false" title="Show the Layers">Layers <i aria-hidden="true">›</i></button>`;
    else renderLayerTree(this.ui, host, { onClose: () => this.layerDo('tree') });
    this.renderPalette();
  },
  // ONE ROW, TWO GROUPS. Place as: the kind is a tool, pressed with or without a mix in hand; with a mix in hand each kind
  // carries the engine's answer for that mix. Edit: Select · Move · Trim · Erase. Local area is a scope of both, not a mode.
  renderBar() {
    const el = this.$('#cmpbar'), P = this.P, m = this.mix(this.mixId), T = this.tool, placing = T === 'place', a = this.asgId ? P.plan.get(this.asgId) : null, d = this.draft, R = this.refine, tr = this.trim;
    const kinds = KINDS.map((k) => { const rd = m ? this.readiness(m, k) : null, on = placing && this.kind === k; return `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="kind" data-kind="${k}" data-cmp-kind="${k}" data-ready="${rd ? rd.state : ''}" title="${esc(KIND_TIP[k])}${rd && READY[rd.state] ? ' · ' + esc(short(m.name)) + ': ' + READY[rd.state] : ''}">${KIND_WORD[k]}${rd ? `<i class="rd" data-state="${rd.state}" aria-hidden="true"></i>` : ''}</button>`; }).join('');
    // LOCAL AREA IS A SCOPE, NOT A FOURTH KIND. While placing: WHERE a click plants (the bed, a zone, a class, an area that
    // is drawn). With a placed area fill selected: the same word offers to set a local area of it out again, as a trial.
    const localRefine = !placing && a && a.pattern === 'area_fill' && !OPEN_STATES.includes(this.state(a.id).state), hasZ = P.out.zones.length > 0, row = this.kind === 'row';
    const scope = placing ? `<label class="scopesel" title="Where a click plants. A scope of Area and Pattern, not a kind of its own."><span>on</span><select data-change="scope" data-cmp-scopesel data-cmp-scope="${row ? 'line' : this.scope}" ${row ? 'disabled' : ''} aria-label="Where a click plants">${row ? '<option>A line you draw</option>' : [['bed', 'Whole bed', true], ['zone', 'One zone', hasZ], ['class', 'A class of zones', hasZ], ['region', 'Local area (draw)', true]].map(([v, n, ok]) => `<option value="${v}" ${this.scope === v ? 'selected' : ''} ${ok ? '' : 'disabled'}>${n}</option>`).join('')}</select></label>` : '';
    const local = localRefine ? `<button type="button" class="${R && (R.drawing || R.within) ? 'on' : ''}" aria-pressed="${!!(R && (R.drawing || R.within))}" data-cmp-local data-act="refineLocal" data-id="${a.id}" title="Draw a local area of the selected fill: only the plants inside it are placed again, as a trial first">Local area</button>` : '';
    const tool = (t, n, tip, on = T === t) => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="tool" data-tool="${t}" data-cmp-tool="${t}" title="${tip}">${n}</button>`;
    const nSel = this.picked().length, act = (t, n, tip, on, ok) => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="tool" data-tool="${t}" data-cmp-tool="${t}" ${ok ? '' : 'disabled'} title="${tip}">${n}</button>`;
    const edit = tool('select', 'Select', 'A click selects a bed, a placement, a plant or a marked position. Shift adds plants. It places nothing.', T === 'select' && !this.moving) + act('move', 'Move', nSel === 1 ? 'Move the selected plant: its new position is tested before it is taken' : nSel > 1 ? 'Move takes one plant at a time' : 'Select a plant first', this.moving, nSel === 1) + act('delete', 'Delete', nSel ? `Delete the selected ${nSel === 1 ? 'plant' : nSel + ' plants'}: every other plant stays where it is` : 'Select a plant first', false, nSel > 0);
    let draw = '';
    if (R && R.drawing) draw = `<button type="button" class="go" data-act="refineClose" data-cmp-finish ${R.pts.length >= 3 ? '' : 'disabled'}>Finish</button><button type="button" data-act="refineDiscard" data-cmp-cancel>Cancel</button>`;
    else if (T === 'trim') draw = `<span class="glabel" data-cmp-excluding>Exclude an area</span><button type="button" class="go" data-act="trimClose" data-cmp-finish ${tr && tr.pts.length >= 3 ? '' : 'disabled'}>Finish</button><button type="button" data-act="tool" data-tool="select" data-cmp-cancel>Cancel</button>`;
    else if (placing && this.kind !== 'row' && this.scope === 'region' && d.region.length) draw = `<button type="button" class="go" data-act="closeRegion" data-cmp-finish ${d.region.length >= 3 ? '' : 'disabled'}>Finish</button><button type="button" data-act="clearRegion" data-cmp-cancel>Cancel</button>`;
    else if (placing && this.kind === 'row' && d.line.length) draw = `<button type="button" data-act="clearLine" data-cmp-cancel>Cancel</button>`;
    el.dataset.cmpInhand = this.mixId || ''; el.dataset.cmpKindnow = this.kind || ''; el.dataset.cmpToolnow = T;
    el.innerHTML = `<div class="toolgroup" data-cmp-group="place" role="group" aria-label="Brush">${this.brushBar(m, placing, scope)}</div><span class="tooldivider" aria-hidden="true"></span><div class="toolgroup" data-cmp-group="edit" role="group" aria-label="Edit">${edit}</div>${draw ? `<span class="tooldivider" aria-hidden="true"></span><div class="toolgroup" data-cmp-group="draw" role="group" aria-label="Drawing">${draw}</div>` : ''}`;
  },
  // ORIGINAL | TRIAL, with what the trial changes. The ways out of it (Apply, Discard) are the Inspector's
  renderTrial() {
    const el = this.$('#cmptrial'), P = this.P, R = this.refine, pv = R && R.preview ? R.preview : null, trials = pv ? [] : P.trials(), view = this.trialView;
    const seg = `<div class="seg" role="group" aria-label="What is drawn" data-cmp-trialview="${view}"><button type="button" class="${view === 'original' ? 'on' : ''}" aria-pressed="${view === 'original'}" data-act="trialView" data-value="original">Original</button><button type="button" class="${view === 'trial' ? 'on' : ''}" aria-pressed="${view === 'trial'}" data-act="trialView" data-value="trial">Trial</button></div>`;
    // GATE B · a new placement held as a trial: the same bar as an edit trial (what is drawn, what changes); Apply / Discard are the Inspector's
    if (this.heldTrial && this.heldTrial()) { const H = this.held, hv = H.pv, a = hv.assignment, n = hv.result && hv.result.ok ? hv.result.plants.length : 0, O = this.heldRows(hv), d = n + O.reduce((s, o) => s + o.after - o.before, 0);
      el.hidden = false; el.dataset.cmpTrial = 'new'; el.innerHTML = `${seg}<span class="what" data-cmp-trialwhat><b>${esc(short(a.mixName))} as ${kindWord(a) || 'a placement'}</b> (new, ${esc(short(this.bedName(a.bedIds[0])))}) · <span data-cmp-delta="${d}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} plants</span> · ${n} placed${O.map((o) => ` · <span data-cmp-trialother="${esc(o.assignmentId)}">${esc(short(o.mix || o.name.split(' · ')[0]))} ${o.before} → ${o.after} (−${o.takenOut}${o.cleared ? ', replaced' : ` +${o.placedAnew}`})</span>`).join('')} · <i>not in the design, not in the schedule</i></span>`; return; }
    if (pv) { const a = P.plan.get(R.id), d = pv.ok ? pv.added.length - pv.removed.length : 0;
      el.hidden = false; el.dataset.cmpTrial = R.swap ? (R.swap.edit ? 'edit' : 'replace') : 'refine'; el.innerHTML = `${seg}<span class="what" data-cmp-trialwhat><b>${esc(R.swap && R.swap.edit ? `${R.swap.oldName} · ${R.swap.newName}` : R.swap ? `${R.swap.oldName} → ${R.swap.newName}` : a ? short(a.mixName) : '')}</b> · ${pv.ok ? `<span data-cmp-delta="${d}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} plants</span> · ${pv.added.length} placed anew · ${pv.removed.length} taken out · ${pv.kept} stay${a && a.pattern !== 'row' && a.areaM2 > 0 ? ` · <span data-cmp-trialdensity>${f1((pv.result.plants.length - d) / a.areaM2)} → ${f1(pv.result.plants.length / a.areaM2)} per m²</span>` : ''}${(pv.others || []).map((o) => ` · <span data-cmp-trialother="${esc(o.assignmentId)}">${esc(short(o.name.split(' · ')[0]))} ${o.before} → ${o.after} (−${o.takenOut} +${o.placedAnew ?? 0})</span>`).join('')}` : `<span data-cmp-trialfail>${(() => { const C = (pv.conflicts || []).map((c) => c.names[c.assignmentIds.findIndex((x) => x !== R.id)] || null).filter(Boolean); return C.length ? `does not pass: too close to ${esc([...new Set(C.map((n) => short(n.split(' · ')[0])))].join(', '))}` : 'does not pass'; })()} · the reason is in the panel</span>`} · <i>not in the design, not in the schedule</i></span>`; return; }      // GATE B · F08: the bar shows what is drawn and what changes; Apply and Discard are in the Inspector (or the popover the trial was started from), once
    if (trials.length) { const id = trials.includes(this.asgId) ? this.asgId : trials[0], a = P.plan.get(id), n = trials.reduce((s, t) => s + (P.stateOf(t).plants || 0), 0);
      el.hidden = false; el.dataset.cmpTrial = 'placement'; el.innerHTML = `${seg}<span class="what" data-cmp-trialwhat>${trials.length === 1 ? `<b>${esc(short(a.mixName))}</b> is a trial` : `${trials.length} trial placements · <b>${esc(short(a.mixName))}</b>`} · <span data-cmp-delta="${n}">+${n} plants</span> · <i>in no total, not in the committed design</i></span><button type="button" data-act="trialCancel" data-id="${id}" data-cmp-trialdiscard>Discard</button><button type="button" class="primary" data-act="params" data-mix="${a.mixId}" data-id="${id}" data-cmp-trialapply title="Review the values of this mix and confirm them: the trial becomes part of the design">Apply…</button>`; return; }
    el.hidden = true; el.innerHTML = ''; delete el.dataset.cmpTrial; if (this.trialView !== 'trial' && !(this.held && this.held.kind === 'trial')) this.trialView = 'trial';
  },
  // what the command bar would carry with a message: where the project stands and what is selected
  cmdContext() { const P = this.P, b = this.bed(), a = this.asgId ? P.plan.get(this.asgId) : null, ids = this.picked(), f = ids.length ? P.find(this.plantId) : null, L = this.ui.layerSel || null, m = this.tool === 'place' ? this.mix(this.mixId) : null, I = this.tool === 'select' ? this.issueNow() : null, E = this.edit, R = this.refine && this.refine.preview ? this.refine : null;
    return [f ? { k: 'plant', t: ids.length > 1 ? `${ids.length} plants` : this.nameOf(f.q) } : null, I ? { k: 'issue', t: `Empty position · ${(WHY[I.u.reason] || I.u.reason).toLowerCase()}` } : null, E ? { k: 'values', t: E.asgId ? 'Editing values' : 'Quick Edit · My Palette' } : null, R ? { k: 'trial', t: 'Trial on the plan' } : null, L ? { k: 'layer', t: this.layerLabel(L) } : null, m ? { k: 'hand', t: `${short(m.name)}${this.kind ? ' as ' + KIND_WORD[this.kind] : ''}${this.kind && this.kind !== 'row' ? ' · ' + ({ bed: 'whole bed', zone: 'one zone', class: 'a class of zones', region: 'local area' }[this.scope] || this.scope) : ''}` } : a ? { k: 'placement', t: `${short(a.mixName)} · ${kindWord(a)}` } : null, { k: 'bed', t: b ? short(b.name || b.bedId) : 'Whole site' }].filter(Boolean); },
  renderDock() {
    const ctx = this.$('[data-cmp-cmdctx]'), rep = this.$('[data-cmp-cmdreply]'); if (!ctx || !rep) return; const line = this.ui.project ? this.ui.project.contextLine() : '', C = this.cmdContext();
    ctx.innerHTML = `${line ? `<span class="chip pj" data-cmp-ctxproject title="The project context kept in the Intro">${esc(line)}</span>` : ''}${C.map((c) => `<span class="chip" data-cmp-ctx="${c.k}">${esc(c.t)}</span>`).join('')}`;
    const r = this.cmd.reply; rep.hidden = !r; rep.innerHTML = r ? `<p><b>Kept with the project, not carried out.</b> No model is connected in this build: nothing read “${esc(r.text)}” and nothing in the design changed.</p>${r.acts.length ? `<div class="btnset" data-cmp-cmdacts><span class="small">By hand, for what is selected:</span>${r.acts.map(([label, act, data]) => `<button type="button" data-act="${act}" ${Object.entries(data).map(([k, v]) => `data-${k}="${esc(v)}"`).join(' ')}>${esc(label)}</button>`).join('')}</div>` : ''}<button type="button" class="link" data-act="cmdClear">Dismiss</button>` : '';
  },
  // OFFLINE. The words are kept in the project log with what was selected; nothing interprets them. The buttons offered are
  // the page's own actions for the current selection: a list, not an answer.
  cmdSend() {
    const inp = this.$('#cmpcmdin'), text = (inp.value || '').trim(); if (!text) { inp.focus(); return null; } const P = this.P, a = this.asgId ? P.plan.get(this.asgId) : null, acts = [], C = this.cmdContext().map((c) => c.t).join(' · ');
    if (a && a.pattern === 'area_fill' && !OPEN_STATES.includes(this.state(a.id).state)) acts.push(['Redistribute', 'redistribute', { id: a.id }], ['Local area…', 'refineLocal', { id: a.id }]); if (a && a.pattern !== 'row') acts.push(['Trim…', 'trimAsg', { id: a.id }]); if (this.plantId) acts.push(['Replace here…', 'swap', { id: this.plantId }]); if (P.undoStack.length) acts.push(['History', 'history', {}]);
    inp.value = ''; this.cmd.reply = { text, acts, at: Date.now() }; this.ui.project.note('composition', `${text}${C ? ` [${C}]` : ''}`); this.renderDock(); return this.cmd.reply;
  },

  // ---------------------------------------------------------------- the inspector: the site, a layer, a tool
  // THE WHOLE SITE: every bed with what is placed in it and what is to review there. A click fits the bed.
  inspSite() {
    const P = this.P, beds = P.out.beds, I = this.bedIssues(), count = new Map(); for (const a of P.plan.list) { const n = P.stateOf(a.id).plants || 0; for (const id of a.bedIds) count.set(id, (count.get(id) || 0) + (a.bedIds.length === 1 ? n : 0)); }
    return `<div class="section" data-cmp-inspect="" data-cmp-site><h2>${plural(beds.length, 'planting bed')}</h2><div class="eyebrow">Looking at · whole site</div><p class="minor">${beds.length ? 'From here each bed carries a short summary. Click a bed, or zoom in, for what is placed in it; closer still, single plants.' : 'This design has no planting bed yet. Beds are drawn in Spatial Design.'}</p><div class="bedlist" data-cmp-bedlist>${beds.map((b) => { const e = I.get(b.bedId), k = P.inBed(b.bedId).length; return `<button type="button" class="bedrow" data-act="focus" data-id="${b.bedId}" data-cmp-bedrow="${b.bedId}" data-issues="${e ? e.n : 0}"><span class="bn"><b>${esc(short(b.name || b.bedId))}</b>${e && e.n ? `<span class="tag warn">${e.n} to review</span>` : ''}</span><small>${f1(b.areaM2)} m² · ${k ? `${plural(k, 'placement')} · ${plural(count.get(b.bedId) || 0, 'plant')}` : 'not planted'}</small>${e && e.parts.length ? `<small class="parts">${esc(e.parts.slice(0, 3).join(' · '))}</small>` : ''}</button>`; }).join('')}</div></div>`;
  },
  // A FUNCTIONAL LAYER: a mix on the plan, or one role of it
  inspLayer(key) {
    const P = this.P, pr = this.ui.project, L = pr.d.layers, [mixId, roleId] = splitKey(key), qs = this.layerPlants(key), asgs = P.plan.list.filter((a) => a.mixId === mixId); if (!asgs.length) { this.ui.layerSel = null; return this.inspPlanting(); }
    const can = this._lockable(), free = qs.filter(can), kept = free.filter((q) => q.locked).length, fixed = qs.length - free.length, hidden = roleId !== null ? layerHidden(pr, mixId, roleId) : !!L.hidden[mixId], locked = roleId !== null ? layerLocked(pr, mixId, roleId) : !!L.locked[mixId], own = !!L.locked[key], iso = this.isolate === key, by = new Map();
    for (const q of qs) { const e = by.get(q.memberId) || { n: 0, q }; e.n++; by.set(q.memberId, e); }
    const btn = (what, label, extra = '') => `<button type="button" data-act="layerDo" data-do="${what}" data-key="${esc(key)}" ${extra}>${label}</button>`;
    return `<div class="section" data-cmp-layer="${esc(key)}"><button type="button" class="link" data-act="layerDo" data-do="unselect" data-key="${esc(key)}">← Back</button><h2 data-cmp-layername style="margin-top:12px">${esc(this.layerLabel(key))}</h2><div class="eyebrow">Looking at · layer</div><p class="minor"><span data-cmp-layercount="${qs.length}">${plural(qs.length, 'plant')}</span> in ${plural(asgs.length, 'placement')}${hidden ? ' · <b>hidden</b> (display only)' : ''}${iso ? ' · <b>isolated</b>' : ''}</p>
${[...by.values()].sort((x, y) => y.n - x.n).map((e) => { const st = this.styleOf(e.q); return `<div class="count-row"><span><i class="dot" style="background:${st.color}"></i>${esc(this.nameOf(e.q))}</span><b>${e.n}</b></div>`; }).join('')}
<div class="btnset" style="margin-top:10px">${btn(hidden && L.hidden[key] ? 'show' : 'hide', L.hidden[key] ? 'Show' : 'Hide', `data-cmp-layerhide aria-pressed="${!!L.hidden[key]}"`)}${btn('isolate', iso ? 'Show all' : 'Isolate', `data-cmp-layeriso aria-pressed="${iso}"`)}${btn(own ? 'unlock' : 'lock', own ? 'Unlock' : 'Lock', `data-cmp-layerlock aria-pressed="${own}"`)}${btn('trim', 'Trim…')}${btn('variant', roleId !== null ? 'Replace locally…' : 'Local variant…')}${btn('delete', 'Delete…', 'class="danger"')}</div>
<p class="small" data-cmp-lockstate="${locked ? 'locked' : 'open'}" data-kept="${kept}" data-fixed="${fixed}">${locked ? `Locked: ${kept} of ${plural(free.length, 'plant')} in area fills ${kept === 1 ? 'is' : 'are'} kept by the placement engine and stay${free.length === 1 ? 's' : ''} where ${free.length === 1 ? 'it is' : 'they are'} when the bed is placed again.` : `Lock keeps the plants of an area fill where they are when the bed is placed again${kept ? ` (${kept} kept one by one now)` : ''}.`}${fixed ? ` ${plural(fixed, 'plant')} stand${fixed === 1 ? 's' : ''} in a pattern or a row: the lattice and the line set those positions, so there is nothing to keep free; the lock keeps their placement from Trim, Erase and Clear.` : ''} Hiding changes the drawing only.</p></div>
<div class="section"><div class="eyebrow">Where it is placed</div>${asgs.map((a) => `<button type="button" class="wide left" data-act="asg" data-id="${a.id}">${esc(P.targetLabel(a))} <span class="minor">· ${kindWord(a)} · ${plural(P.stateOf(a.id).plants || 0, 'plant')}</span></button>`).join('')}</div>`;
  },
  inspTool() {
    if (this.tool === 'trim') { const T = this.trimTargets(), n = this.trim ? this.trim.pts.length : 0, names = [...new Set(T.map((a) => short(a.mixName)))].join(', ');
      return `<div class="section brush" data-cmp-toolpanel="trim" data-targets="${T.length}"><div class="eyebrow">Exclude an area</div>${T.length ? `<h2>${esc(names)}</h2><p class="minor">Click the corners of a region on the plan: that ground is cut out of ${T.length === 1 ? 'this placement' : `these ${T.length} placements`} and the plants on it go. Plants further off stay where they are; along the new edge the engine may set a few again where the ground came free. One step of Undo.</p>` : '<h2>Choose a placement</h2><p class="minor">Click a placed area or pattern on the plan. A row is not trimmed: clear it and draw its line again. A locked layer is not trimmed.</p>'}<div class="inline">${n >= 3 ? '<button type="button" class="btn-sm primary" data-act="trimClose" data-cmp-trimfinish>Finish and cut</button>' : ''}${n ? '<button type="button" class="btn-sm" data-act="trimClear">Clear</button>' : ''}<button type="button" class="btn-sm" data-act="tool" data-tool="select">Done</button></div></div>`; }
    return '';
  },
};
export function installWorkbench(C) { for (const [k, fn] of Object.entries(workbench)) C.prototype[k] = fn; }
