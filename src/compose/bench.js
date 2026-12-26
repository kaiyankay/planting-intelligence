// Phase 04–05 · DESIGN IN CONTEXT · the workbench of Composition, around one continuous canvas.
//
// The whole of Main Mall stays on the canvas: every bed, what is planted in it, the site around it. A bed or a zone is the
// SCOPE of an action, never a page; a click selects and does not move the camera (Fit site and Fit selection do, when asked).
//
//   left      a light strip of tools: Select · Paint · Fill · Draw line · Pattern | Move · Erase · Trim | Layers.
//             The four brush tools follow the ARRANGEMENT of the recipe in hand (Area: Paint or Fill · Row: Draw line ·
//             Pattern: Pattern). What a tool needs (brush size, scope, angle) stands beside it, only while it is held.
//   top       the drawing: Plan (Community · Individual) and 3D (Axo · Perspective), Fit site, Fit selection, and the
//             display options that are not needed all the time (line or tone, diagnostics, mix areas, site context).
//   bottom    one compact dock: Compositions | Plants, the twelve months, and three numbers of the design.
//             COMPOSITIONS  the executable brushes of My Palette. A recipe that is still a draft is shown as one and
//                           leads back to Customize; it is never offered as ready and never placed as Area by default.
//             PLANTS        the plants of the placement that is selected: colour, name, real count, share. Changing a
//                           share or the density here is the Quick Edit of THAT placement: Try shows it beside the
//                           design (Original | Trial), Apply keeps it, and no other placement of the same brush is read.
//   right     the Inspector, only while something is selected.
//
// Nothing here computes a position. Every button reaches the same actions the page already had (compose.js · run): the
// recipe, the engine, the trial and the undo stack are the ones of Phase 03 and of src/place.
import { esc, f1, plural, short, KIND_WORD, legacyKind, ANGLES, OPEN_STATES, kindWord } from './shared.js';
import { axisOf } from '../project/sites.js';
import { BRUSH } from './brush.js';
import { DENSITIES } from './edit.js';
import { renderLayerTree } from '../project/layers.js';
import { lookOf } from '../overview/overview.js';
import { navTouch } from '../site/touch.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const I = (d, extra = '') => `<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round">${d}${extra}</svg>`;
const ICON = {
  select: I('<path d="M5 3.5l9.5 6.2-4.3 1 2.6 4.8-1.9 1-2.6-4.9-3.3 3z"/>'),
  paint: I('<path d="M12.2 3.2l4.6 4.6-6.3 6.3-4.6-4.6z"/><path d="M7.4 11l-2.2 2.2c-1.1 1.1-.6 2.4-2 3.3 2.3.6 4.5.2 5.6-.9l2.2-2.2"/>'),
  fill: I('<path d="M9.2 3.4l6 6-5.6 5.6a1.6 1.6 0 0 1-2.2 0L3.8 11.4a1.6 1.6 0 0 1 0-2.2z"/><path d="M4.2 10.6h10.2"/><path d="M16.4 12.6c.9 1.3 1.3 2.1 1.3 2.8a1.3 1.3 0 0 1-2.6 0c0-.7.4-1.5 1.3-2.8z"/>'),
  row: I('<path d="M3.5 15.5L16.5 4.5"/>', '<circle cx="3.5" cy="15.5" r="1.6" fill="#fff"/><circle cx="10" cy="10" r="1.6" fill="#fff"/><circle cx="16.5" cy="4.5" r="1.6" fill="#fff"/>'),
  single: I('<circle cx="10" cy="10" r="5.6"/><path d="M10 1.8v2.6M10 15.6v2.6M1.8 10h2.6M15.6 10h2.6"/>', '<circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none"/>'),
  pattern: I('', '<g fill="currentColor" stroke="none"><circle cx="5" cy="5" r="1.25"/><circle cx="10" cy="5" r="1.25"/><circle cx="15" cy="5" r="1.25"/><circle cx="7.5" cy="10" r="1.25"/><circle cx="12.5" cy="10" r="1.25"/><circle cx="5" cy="15" r="1.25"/><circle cx="10" cy="15" r="1.25"/><circle cx="15" cy="15" r="1.25"/></g>'),
  move: I('<path d="M10 2.8v14.4M2.8 10h14.4"/><path d="M7.8 5l2.2-2.2L12.2 5M7.8 15l2.2 2.2 2.2-2.2M5 7.8L2.8 10 5 12.2M15 7.8l2.2 2.2-2.2 2.2"/>'),
  erase: I('<path d="M11.6 3.6l4.8 4.8-7.4 7.4H6.2l-2.6-2.6a1.4 1.4 0 0 1 0-2z"/><path d="M7.4 7.8l4.8 4.8M9 15.8h7.5"/>'),
  trim: I('<path d="M4 4.5h9.5l2.5 5-3.5 6H5.5L3 10z" stroke-dasharray="2.2 2"/><path d="M7.5 8l5 4M12.5 8l-5 4"/>'),
  layers: I('<path d="M10 3.2l7 3.6-7 3.6-7-3.6z"/><path d="M3 10.4l7 3.6 7-3.6M3 13.8l7 3.6 7-3.6"/>'),
  fit: I('<path d="M3.5 7.5v-4h4M16.5 7.5v-4h-4M3.5 12.5v4h4M16.5 12.5v4h-4"/>'),
  sel: I('<path d="M3.5 7v-3.5H7M16.5 7v-3.5H13M3.5 13v3.5H7M16.5 13v3.5H13"/><rect x="7" y="7" width="6" height="6" rx="1"/>'),
  more: I('', '<g fill="currentColor" stroke="none"><circle cx="5" cy="10" r="1.3"/><circle cx="10" cy="10" r="1.3"/><circle cx="15" cy="10" r="1.3"/></g>'),
};
const TOOLS = [
  ['select', 'Select', 'Select a bed, a planted area or a plant. It places nothing.'],
  ['paint', 'Paint', 'Paint an Area brush over a bed: the plants come up where the brush passes.'],
  ['fill', 'Fill', 'Fill a whole bed or zone with an Area brush, in one click.'],
  ['row', 'Draw line', 'Draw the line of a Row brush inside a bed: start, then end.'],
  ['pattern', 'Pattern', 'Set a Pattern brush out on a bed: a lattice with an origin and a direction.'],
  ['single', 'Plant one', 'Set one plant of the brush in hand where you click: a tree, a shrub, one accent. Any brush can be held.'],
  null,
  ['move', 'Move', 'Move the selected plant. Its new position is tested before it is taken.'],
  ['erase', 'Erase', 'Click a planted area to take its planting away. Undo brings it back.'],
  ['trim', 'Trim', 'Draw an area to exclude from the selected planting. The bed itself is not changed.'],
];
const BRUSH_KIND = { paint: 'area_fill', fill: 'area_fill', row: 'row', pattern: 'points' };
const pc = (v) => Math.round(v * 100);

export function installBench(ComposeUI) {
  const P0 = ComposeUI.prototype, B = { renderSum: P0.renderSum, sync: P0.sync, pickAssign: P0.pickAssign, renderTrial: P0.renderTrial, strokeCancel: P0.strokeCancel, render: P0.render, renderTools: P0.renderTools, renderInspector: P0.renderInspector, setTool: P0.setTool, pick: P0.pick, onMove: P0.onMove, pickUp: P0.pickUp, enter: P0.enter, leave: P0.leave, fit: P0.fit, brushRun: P0.brushRun, monthPlay: P0.monthPlay, cursorState: P0.cursorState, helpText: P0.helpText, syncScene: P0.syncScene, setView: P0.setView };
  Object.assign(P0, {
    // ---------------------------------------------------------------- DOM added to the page (once)
    benchDom() {
      if (this._bench) return; this._bench = true; const wrap = this.work.querySelector('.cwrap'), left = this.$('#cmpleft');
      const dock = document.createElement('section'); dock.id = 'cmpdock'; dock.setAttribute('aria-label', 'Compositions, plants and months'); wrap.append(dock);
      const opts = document.createElement('div'); opts.id = 'cmpopts'; opts.hidden = true; left.prepend(opts);
      if (!this.rep) this.rep = 'community'; this.dockTab = this.dockTab || 'compositions'; this.layersOpen = false; this.viewMore = false; this._lastBrush = {}; this.cmdOpen = false;
      // a slider answers while it is dragged (the month, the brush, a share)
      this.work.addEventListener('input', (e) => { const t = e.target.closest && e.target.closest('[data-input]'); if (t) this.run(t.dataset.input, { ...t.dataset, value: t.value, live: '1' }, t); });
      // the wheel over the dock scrolls its row sideways
      dock.addEventListener('wheel', (e) => { const row = e.target.closest && e.target.closest('.dk-row'); if (row && Math.abs(e.deltaY) > Math.abs(e.deltaX) && row.scrollWidth > row.clientWidth) { row.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    },
    // what is to report is one quiet count in the dock (renderDock); the line over the canvas is there while the checks are shown,
    // or while a placement waits to be re-checked
    renderSum() { B.renderSum.call(this); const el = this.$('#cmpsum'); if (el && !el.hidden && !this.show.diag && !(this.P && this.waiting().length)) el.hidden = true; },
    // 04 has a camera of its own. It opens on the WORKING SCALE (fitWork: the bed in hand, the scope chosen in 03, or the bed that
    // is still open with its neighbours) and, coming back from another stage, on the view the designer left it in.
    enter(from) { B.enter.call(this, from); this.focusOn = false; const ui = this.ui, W = this._camWork, fresh = !W || !!this.pendingBrush; this._opened = false;
      if (this.P) setTimeout(() => { if (!this.on) return; this._opened = true; if (fresh) return this.fitWork(false); if (W.view === 'axo' && ui.S.view !== 'axo') this.setView('axo'); setTimeout(() => { if (!this.on) return; ui.scene._cancelTween(); ui.cam.target = null; ui.scene.setCamera(W.cam); if (ui.scene._after) ui.scene._after(); ui.scene._userMoved = true; }, W.view === 'axo' ? 60 : 0); }, 80);
      if (this.pendingBrush && this.P && this.mix(this.pendingBrush)) { const id = this.pendingBrush; this.pendingBrush = null; setTimeout(() => this.on && this.pickUp(id), 60); } },

    leave() { if (this.P && this._opened) this._camWork = { cam: this.ui.scene.getCamera(), view: this.ui.S.view === 'axo' ? 'axo' : 'plan' }; return B.leave.call(this); },

    // ---------------------------------------------------------------- the recipe as a brush: can it be run as it stands
    // Phase 03 decides (recipe.js · recipeOf, and the required roles of its system); the engine's own reading says stale.
    // -> { state: 'ready' | 'confirm' | 'stale' | 'draft', ok, word, why }
    brushState(m) {
      const mx = this.ui.mix, k = legacyKind(m); let R = null, open = [];
      try { R = mx.recipeOf(m); open = (mx.model(m).V.composition.completeness || {}).requiredOpen || []; } catch { R = null; }
      if (!k || !R || !R.arrangement) return { state: 'draft', ok: false, word: 'Draft · no arrangement', why: 'No arrangement is set. Choose Area, Row or Pattern for it in Customize.' };
      if (R.blockers && R.blockers.length) return { state: 'draft', ok: false, word: 'Draft', why: `${plural(R.blockers.length, 'value')} to settle in Customize, first: ${String(R.blockers[0]).replace(/^\S+ \(([^)]+)\): /, '$1: ')}.` };
      if (open.length) return { state: 'draft', ok: false, word: 'Draft', why: `${plural(open.length, 'required role')} without a plant: ${open.map((r) => r.name).slice(0, 3).join(', ')}.` };
      const rd = this.readiness(m, k);
      if (rd && rd.state === 'unsupported') return { state: 'draft', ok: false, word: 'Cannot be placed', why: (rd.blockers || [])[0] || 'The engine has no way to set it out.' };
      if (rd && rd.state === 'stale') return { state: 'stale', ok: true, word: 'Re-checked when used', why: 'The design moved on since this recipe was checked. It is checked again, unchanged, when it is first used.' };
      if (rd && rd.state !== 'validated_input') return { state: 'confirm', ok: true, word: 'Values to confirm', why: 'Some values are proposed, not stated. They are shown for confirmation when it is first placed.' };
      return { state: 'ready', ok: true, word: 'Ready', why: 'The engine can run this recipe as it stands.' };
    },
    pickUp(id) {
      const m = this.mix(id); if (!m) return; const st = this.brushState(m);
      if (!st.ok) { this.toast(`${short(m.name)} is a draft: ${st.why} Open it in Customize to finish it.`, 'warn'); this.dockTab = 'compositions'; this.ui.refresh(); return; }
      const k = legacyKind(m); this._lastBrush[k] = id; if (k === 'area_fill' && !this.paintMode) this.paintMode = 'paint'; this.edit = null; this.pop = null; this.issue = null;
      // FINAL IMPLEMENTATION (U08): the first time an Area brush is taken up, the view turns once to Plan · Individual, where each plant of a
      // stroke can be seen; any later choice of view is the designer's and is kept (no switch per stroke or per brush)
      if (k === 'area_fill' && !this._paintViewSet) { this._paintViewSet = true; this.rep = 'individual'; if (this.ui.S.view !== 'plan') this.setView('plan'); }
      return B.pickUp.call(this, id);
    },

    // ---------------------------------------------------------------- tools
    benchTool() { const T = this.tool; if (this.moving) return 'move'; if (T === 'trim') return 'trim'; if (T === 'erase') return 'erase'; if (T === 'place' && this.mix() && this.single) return 'single'; if (T === 'place' && this.mix()) return this.kind === 'row' ? 'row' : this.kind === 'points' ? 'pattern' : (this.paintMode || 'paint') === 'fill' ? 'fill' : 'paint'; return 'select'; },
    setTool(t) {
      if (t === 'erase') { B.setTool.call(this, 'select'); this.tool = 'erase'; this.plantId = null; this.picks = []; this.pop = null; this.issue = null; return this.ui.refresh(); }
      if (t === 'select') this.single = false;
      return B.setTool.call(this, t);
    },
    benchSet(t) {
      if (this.stroke && t !== 'paint') this.strokeCancel(true);
      if (t === 'layers') { this.layersOpen = !this.layersOpen; return this.ui.refresh(); }
      if (t === 'select' || t === 'trim' || t === 'erase') { if (t === 'trim' && !this.trimTargets().length) { this.toast('Select a planted area first: Trim excludes a part of it.', 'warn'); return; } return this.setTool(t); }
      if (t === 'move') return this.run('move');
      // PLANT ONE: not an arrangement of a recipe but a way to use any brush: one plant of it, where the designer clicks
      if (t === 'single') { let m = this.mix(this.mixId); if (!m || !this.brushState(m).ok) { const last = this._lastBrush.single, c = last ? this.mix(last) : null; m = c && this.brushState(c).ok ? c : null; }
        if (!m) { const any = this.mixes().some((x) => !this.isLocal(x.id) && this.brushState(x).ok); this.dockTab = 'compositions'; this.wantTool = 'single'; this.single = true; this.toast(any ? 'Pick a brush in Compositions: Plant one sets one plant of it where you click.' : 'No brush is ready yet. A plant chosen in Planting Strategy becomes a brush of its own.', any ? 'info' : 'warn'); return this.ui.refresh(); }
        this.single = true; this._lastBrush.single = m.id; this.strokeCancel && this.stroke && this.strokeCancel(true); return this.pickUp(m.id); }
      this.single = false; this.wantTool = null;
      const kind = BRUSH_KIND[t]; if (!kind) return; let m = this.mix(this.mixId);
      if (!m || legacyKind(m) !== kind) { const last = this._lastBrush[kind], c = last ? this.mix(last) : null; m = c && this.brushState(c).ok ? c : null; }
      if (!m) { const any = this.mixes().some((x) => !this.isLocal(x.id) && legacyKind(x) === kind && this.brushState(x).ok); this.dockTab = 'compositions'; this.wantTool = t;
        this.toast(any ? `Pick ${kind === 'area_fill' ? 'an Area' : 'a ' + KIND_WORD[kind]} brush in Compositions: ${t === 'row' ? 'Draw line' : t[0].toUpperCase() + t.slice(1)} uses the arrangement of the recipe.` : `No ${KIND_WORD[kind]} brush is ready. A recipe gets its arrangement in Customize.`, any ? 'info' : 'warn'); return this.ui.refresh(); }
      if (kind === 'area_fill') { this.paintMode = t; if (t === 'fill') this.brushRing(null); }
      return this.pickUp(m.id);
    },
    // ERASE: the planting under the pointer goes (the engine's own remove; Undo brings it back). A locked layer is kept.
    erasePick(x, y) { const a = this.asgAt(x, y); if (!a) { this.toast('Nothing is planted here.'); return true; } this._hoverKey = ''; this.hover = null; this.run('remove', { id: a.id }); return true; },
    pick(hit) {
      if (this.heldTrial() && hit && hit.kind === 'ground') { this.toast('Apply or discard the trial first. The plan can be moved, zoomed and fitted meanwhile.', 'warn'); return true; }
      if (this.tool === 'erase' && this.P && hit && hit.kind === 'ground' && !this.schedOpen) return this.erasePick(hit.x, hit.y);
      const had = this.asgId, hadBed = this.bedId; const r = B.pick.call(this, hit);
      if (this.tool === 'select' && this.bedId && this.bedId !== hadBed && !this.plantId) setTimeout(() => this.focusBedSoft(), 120);      /* a plant picked on the plan is under the pointer already: the view is left alone */
      // a planted area was selected by hand: its plants are what the dock shows
      if (this.tool === 'select' && this.asgId && this.asgId !== had && this.dockTab !== 'plants' && !this.edit) { this.dockTab = 'plants'; this.renderDock(); }
      return r;
    },
    onMove(e) {
      if (this.heldTrial()) { this.setHover(null); return; }
      if (this.tool === 'erase' && this.on && this.P && !e.buttons) { const r = this.ui.canvas.getBoundingClientRect(), g = this.ui.scene.groundAt(e.clientX - r.left, e.clientY - r.top), a = g ? this.asgAt(g.x, g.y) : null; this.setHover(a ? this.asgHover(a) : null); return; }
      return B.onMove.call(this, e);
    },
    cursorState() { B.cursorState.call(this); if (this.tool === 'erase') this.ui.app.dataset.cmpcur = 'erase'; },
    helpText() {
      if (this.heldTrial()) return 'Trial on the plan, not in the design: Apply or Discard it in the panel. Meanwhile drag, zoom, Fit and Original / Trial look at it; nothing else changes.';
      if (this.tool === 'erase') return 'Click a planted area to take its planting away. Undo brings it back. Esc returns to Select.';
      const t = this.benchTool(), m = this.mix(this.mixId), nm = m ? short(m.name) : '';
      if (t === 'paint' && !this.stroke && this.scope !== 'region') return `${nm}: drag over a bed to paint it. Dragging elsewhere, or with the right button, moves the view.`;
      if (t === 'single') return `${nm}: click inside a bed to set one plant. Dragging moves the view; Esc puts the brush down.`;
      if (t === 'fill' && this.scope !== 'region') return `${nm}: click ${this.scope === 'zone' ? 'a zone' : this.scope === 'class' ? 'a zone: every zone of its class is planted' : 'a bed'} to fill it.`;
      if (t === 'select' && !this.moving && !(this.refine && this.refine.drawing)) return this.P && this.P.plan.list.length ? '' : 'Pick a brush in Compositions, then paint or fill a bed.';
      return B.helpText.call(this);
    },

    // ---------------------------------------------------------------- actions of the workbench
    brushRun(act, d, el) {
      const ui = this.ui, ov = ui.overview;
      switch (act) {
        case 'btool': this.benchSet(d.tool); return true;
        case 'dockTab': this.dockTab = d.value === 'plants' ? 'plants' : 'compositions'; this.renderDock(); return true;
        case 'viewMore': this.viewMore = !this.viewMore; this.renderTools(); return true;
        case 'lens3d': { if (ov) { ov.o.lens = d.value === 'persp' ? 'persp' : 'ortho'; ui.project.save(); } if (ui.S.view !== 'axo') this.setView('axo'); else ui.refresh(); return true; }
        case 'fit': this.focusOn = false; this.fitSite(); this.renderTools(); return true;
        case 'fitSel': if (this.trialPv()) { this.heldFocus(); return true; } // falls through
        case 'focus': if (d.id && this.bed(d.id)) { this.bedId = d.id; this.asgId = (this.P.inBed(d.id)[0] || {}).id || null; this.plantId = null; ui.layerSel = null; } this.fitSel(); if (d.id) ui.refresh(); return true;
        case 'month3d': if (d.live) { if (ov) ov.setMonth(Number(d.value)); this.syncScene(); this.dockMonth(); return true; } return B.brushRun.call(this, act, d, el);
        case 'benchClose': this.pop = null; this.swap = null; this.edit = null; this.issue = null; this.plantId = null; this.picks = []; this.asgId = null; this.bedId = null; ui.layerSel = null; this.moving = false; this.inspOpen = false; ui.refresh(); return true;
        case 'inspOpen': this.inspOpen = !this.inspOpen; ui.refresh(); return true;
        case 'brushR': if (d.live) { const v = Number(d.value); if (v >= BRUSH.min && v <= BRUSH.max) this.brushR = v; const o = el && el.parentElement.querySelector('output'); if (o) o.textContent = f1(this.brushR) + ' m'; return true; } return B.brushRun.call(this, act, d, el);
        case 'openDraft': ui.setStage('mix'); if (ui.mix.ready && ui.mix.s.mix(d.id)) { ui.mix.reviewOpen = true; ui.mix.open(d.id, 'palette'); } return true;
        case 'askOpen': this.cmdOpen = !this.cmdOpen; this.renderDock(); if (this.cmdOpen) { const i = this.$('#cmpcmdin'); if (i) i.focus(); } return true;
        // PLANTS: the Quick Edit of the selected placement, from the dock
        case 'dockShare': case 'dockDensity': case 'dockGrid': this.dockEditSet(act, d); return true;
        case 'dockReset': this.edit = null; ui.refresh(); return true;
        case 'dockTry': if (this.edit && this.edit.dock) { this.edit.dock = false; this.editTry(); if (this.edit) this.edit.dock = true; } return true;
        case 'dockValues': { const a = this.asgId ? this.P.plan.get(this.asgId) : null; if (!a) return true; if (this.edit && this.edit.dock && this.edit.asgId === a.id) { this.edit.dock = false; ui.refresh(); } else this.editStart(a.id); return true; }
        case 'dockReplace': if (this.asgId) this.swapStart(this.asgId, d.member, 'dock'); return true;
        case 'dockRemove': this.dockRemove(d.member); return true;
        default: return B.brushRun.call(this, act, d, el);
      }
    },
    monthPlay(on) { clearInterval(this._mplay); this._mplay = null; const ov = this.ui.overview; if (on && ov) this._mplay = setInterval(() => { if (!this.on) return this.monthPlay(false); ov.setMonth((ov.month + 1) % 12); this.syncScene(); this.dockMonth(); }, 1100); },
    setView(v) { const r = B.setView.call(this, v); return r; },
    // the camera: the whole design, or what is selected, in the part of the window no panel covers. The direction of view of
    // the 3D drawing is kept (the designer turned it); the plan stays the mall-aligned plan.
    fitDir() { const ui = this.ui; return ui.S.view === 'axo' ? {} : { az: ui.planAz(), el: 90 }; },
    // the ground of some beds as points, with air about them (pad: a share of their extent along and across the mall, 3 m at least)
    bedPts(ids, pad = 0) {
      const ui = this.ui, m = ui.model, sc = ui.scene, pts = []; for (const id of ids) { const b = this.bed(id); if (b) pts.push(...sc.extentPoints(b.geometry)); } if (!pts.length || !pad) return pts;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const p of pts) { const [u, v] = m.uv(p[0], p[1]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const du = Math.max(3, (u1 - u0) * pad), dv = Math.max(3, (v1 - v0) * pad); for (const [u, v] of [[u0 - du, v0 - dv], [u1 + du, v0 - dv], [u1 + du, v1 + dv], [u0 - du, v1 + dv]]) { const q = m.xy(u, v); pts.push([q[0], q[1], sc.zAt(q[0], q[1])]); } return pts;
    },
    // the beds 04 opens on: the bed in hand; else the scope carried from 03; else the bed that is still open, or the first
    // one, with its two nearest neighbours. Never an empty stretch of the site.
    workBeds() {
      const P = this.P, beds = P.out.beds; if (!beds.length) return []; if (this.bedId && this.bed(this.bedId)) return [this.bedId];
      try { const sc = this.ui.mix.s.scope || {}; if (sc.kind === 'bed' && this.bed(sc.bedId)) return [sc.bedId]; if (sc.kind === 'selectedBeds') { const ids = (sc.bedIds || []).filter((id) => this.bed(id)); if (ids.length) return ids; } if (sc.kind === 'zone') { const z = P.out.zones.find((x) => x.zoneId === sc.zoneId); if (z && this.bed(z.bedId)) return [z.bedId]; } } catch { /* no scope to read */ }
      if (beds.length <= 3) return beds.map((b) => b.bedId);
      const planted = new Set(P.plan.list.flatMap((a) => a.bedIds)), c = (b) => { const p = this.ui.scene.extentPoints(b.geometry); let x = 0, y = 0; for (const q of p) { x += q[0]; y += q[1]; } return [x / (p.length || 1), y / (p.length || 1)]; }, T = beds.find((b) => !planted.has(b.bedId)) || beds[0], ct = c(T);
      return [T, ...beds.filter((b) => b !== T).map((b) => ({ b, d: Math.hypot(c(b)[0] - ct[0], c(b)[1] - ct[1]) })).sort((a, b) => a.d - b.d).slice(0, 2).map((x) => x.b)].map((b) => b.bedId);
    },
    fitTo(points, animate = true, maxZoom = 44) { const ui = this.ui; if (!points.length) return; ui.scene._cancelTween(); ui.scene._userMoved = false; ui.cam.fit({ kind: 'points', points }, { animate, maxZoom, ...this.fitDir() }); },
    fitWork(animate = true) { const P = this.P; if (!this.on || !P) return; const ids = this.workBeds(); if (!ids.length) return this.ui.cam.fit({ kind: 'site' }, { animate, ...this.fitDir() }); this.fitTo(this.bedPts(ids, ids.length === 1 ? 0.3 : 0.05), animate); },
    // the page's own first fit (compose.js · render) is the opening view of the stage
    fit(animate = true) { if (this.ui.S.view === 'section') return B.fit.call(this, animate); if (this.focusOn && this.bed()) return this.fitSel(animate); if (this._opened) return; this._opened = true; if (this.ui.scene._userMoved || (this._camWork && !this.pendingBrush)) return; /* a camera named by the link, or the view 04 was left in */ return this.fitWork(false); },
    // ALL BEDS: every planting bed of the design, in the part of the window no panel covers
    fitSite(animate = true) { const P = this.P; if (!this.on || !P) return; const ids = P.out.beds.map((b) => b.bedId); if (!ids.length) return this.ui.cam.fit({ kind: 'site' }, { animate, ...this.fitDir() }); this.fitTo(this.bedPts(ids, 0.02), animate, 30); },
    fitSel(animate = true) {
      const P = this.P, a = this.asgId ? P.plan.get(this.asgId) : null, b = this.bed(a ? a.bedIds[0] : this.bedId); if (!b) { this.toast('Select a bed or a planted area first.'); return; }
      this.fitTo(this.bedPts([b.bedId], 0.06), animate, 64);
    },
    // another bed was selected: the view goes to it only when it is not already well in sight (off the free part of the window, or
    // small in it), and keeps its neighbours in the picture. Never while a brush is held or something is being drawn.
    focusBedSoft(id = this.bedId) {
      const ui = this.ui, sc = ui.scene, b = this.bed(id); if (!b || !this.on || this.tool !== 'select' || this.stroke || this.moving || ui.busy() || (this.refine && this.refine.drawing) || sc._tween) return false;
      const pts = sc.extentPoints(b.geometry); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { const s = sc.project(p[0], p[1], p[2]); x0 = Math.min(x0, s[0]); y0 = Math.min(y0, s[1]); x1 = Math.max(x1, s[0]); y1 = Math.max(y1, s[1]); }
      const S = ui.cam.safeRect((x1 - x0 || 1) / (y1 - y0 || 1)), sw = S[2] - S[0], sh = S[3] - S[1], big = Math.max((x1 - x0) / sw, (y1 - y0) / sh), ox = Math.max(0, Math.min(x1, S[2]) - Math.max(x0, S[0])), oy = Math.max(0, Math.min(y1, S[3]) - Math.max(y0, S[1])), seen = (ox * oy) / Math.max(1, (x1 - x0) * (y1 - y0));
      if (big >= 1 && seen > 0.2) return false;                    /* a close view inside the bed: left alone */
      if (seen >= 0.8 && big >= 0.34) return false;                /* well in sight already */
      this.fitTo(this.bedPts([b.bedId], 0.3), true); return true;
    },
    syncScene() { const ui = this.ui, ov = ui.overview; if (ui.scene.setLens) ui.scene.setLens(ui.S.view === 'axo' && !!ov && ov.o.lens === 'persp'); return B.syncScene.call(this); },

    // ---------------------------------------------------------------- THE SOLVE, off the page's thread
    // One worker holds a copy of the project (solve.worker.js). It is given the three documents again whenever the page reads
    // them again (sync), and the plan whenever its revision moved. Without workers the page solves as before.
    sync() { const r = B.sync.call(this); this._wkBasis = null; return r; },
    _solver() {
      if (this._wk !== undefined) return this._wk;
      try { const w = new Worker(new URL('./solve.worker.js', import.meta.url), { type: 'module' }); this._wkJobs = new Map(); this._wkSeq = 0;
        w.onmessage = (e) => { const j = this._wkJobs.get(e.data && e.data.id); if (!j) return; this._wkJobs.delete(e.data.id); if (e.data.error) j.rej(new Error(e.data.error)); else j.res(e.data); };
        w.onerror = () => { const jobs = [...this._wkJobs.values()]; this._wkJobs.clear(); this._wk = null; for (const j of jobs) j.rej(new Error('the solver stopped')); }; this._wk = w; }
      catch { this._wk = null; }
      return this._wk;
    },
    // -> Promise<{ pv, ms, thread: 'worker' | 'page', rev }>   rev: the revision of the plan the answer was computed on
    solveAsync(spec, overlap = 'reject') {
      const P = this.P, rev = P.rev, w = this._solver(), page = () => { const t0 = performance.now(), pv = P.preview(spec, { overlap }); return { pv, ms: Math.round(performance.now() - t0), thread: 'page', rev }; };
      if (!w) return new Promise((res) => setTimeout(() => res(page()), 30));
      const msg = { id: ++this._wkSeq, spec, overlap };
      if (!this._wkBasis) { msg.init = { out: P.out, palette: P.palette, siteDoc: this.ui.model.placementDoc }; this._wkBasis = 1; this._wkRev = null; }
      if (this._wkRev !== rev) { msg.state = P.export(); this._wkRev = rev; }
      return new Promise((res, rej) => { this._wkJobs.set(msg.id, { res, rej }); try { w.postMessage(msg); } catch (e) { this._wkJobs.delete(msg.id); rej(e); } })
        .then((d) => ({ pv: d.pv, ms: d.ms, thread: 'worker', rev }), () => { this._wkBasis = null; return page(); });
    },
    // ---------------------------------------------------------------- PAINT and FILL on one presolved result
    // The pointer goes down: the stroke exists at once (the ring, the path under the pointer), the engine sets the whole
    // target out in the worker, and the plants come up along the path as soon as the answer is there. What is kept on Complete
    // is that answer itself (project.applySolved): Fill of the same target with the same brush gives the same plants.
    strokeDown(e) {
      if (navTouch(e)) return;      // a pinch, or a finger while the Pencil paints: the view's, not the brush's
      if (e.button !== 0 || e.target !== this.ui.canvas || !this.canStroke()) return; const g = this.gAt(e); if (!g) return; const T = this.targetAt(g.x, g.y); if (!T) return; let S = this.stroke;
      if (S && S.T.key !== T.key) { this._strokeAt = performance.now(); this.toast(`${this.bedName(S.T.bedIds[0])} is being painted: complete it or cancel it first.`, 'warn'); return; }
      if (!S) { const P = this.P, m = this.mix(), rd = this.readiness(m, 'area_fill');
        // values still open (a draft, values to confirm, a stale check): the first press is answered at once with the same
        // one-step settle the click opens (paint.js -> readiness.js settleDialog), never a silent drag
        if (!rd || rd.state !== 'validated_input') { if (P.plan.list.some((a) => a.pattern !== 'row' && a.bedIds.some((id) => T.bedIds.includes(id)) && P.at(g.x, g.y).includes(a.id))) return;      // planted ground: the click asks Replace / Keep / Cancel
          e.stopPropagation(); this._strokeAt = performance.now(); this.paint({ target: T.target }); return; }
        if (P.plan.list.some((a) => a.pattern !== 'row' && a.bedIds.some((id) => T.bedIds.includes(id)) && P.at(g.x, g.y).includes(a.id))) return;      // planted ground: the click asks Replace / Keep / Cancel
        const A = this.application('area_fill', m.id), spec = { mixId: m.id, kind: 'area_fill', seed: this.nextSeed(), createdBy: 'designer', ...(Object.keys(A.options).length ? { options: A.options } : {}), target: T.target };
        S = this.stroke = { spec, T, mixId: m.id, plants: null, hash: null, shown: new Set(), rev: P.rev, ms: 0, passes: 0, path: [], t0: performance.now() }; this.bedId = T.bedIds[0];
        this.solveAsync(spec).then((r) => { if (this.stroke !== S) return; if (r.rev !== this.P.rev || !r.pv.ok || !r.pv.result || !r.pv.result.ok || !r.pv.result.plants.length) { const why = r.pv && !r.pv.ok ? r.pv.message : r.pv && r.pv.result && !r.pv.result.ok ? (r.pv.result.reasons || [])[0] : null; this.strokeCancel(true); this.toast(r.pv && r.pv.code === 'OVERLAP' ? 'This ground is planted already: click it to replace or keep what is there.' : `Nothing could be set out here${why ? ': ' + why : '.'}`, 'warn'); return; }
          S.solved = { pv: r.pv, rev: r.rev }; S.plants = r.pv.result.plants; S.hash = r.pv.result.hash; S.ms = r.ms; S.thread = r.thread; S.wait = Math.round(performance.now() - S.t0);
          for (let i = 0; i < S.path.length; i++) { const a = S.path[Math.max(0, i - 1)], b = S.path[i]; this.strokeReveal(a[0], a[1], b[0], b[1]); } if (!S.shown.size && S.path.length) this.strokeNearest(S.path[S.path.length - 1]); S.path = []; this._trailKey = ''; this.ui.paint();
          if (!this._stroking && S.shown.size >= S.plants.length) return this.strokeComplete(); this.strokeDraw(true); this.ui.refresh(); }); }
      S.passes++; this._stroking = { id: e.pointerId, last: [g.x, g.y] }; this.ui.scene.controls.enabled = false; this._hoverKey = ''; this.hover = null;
      if (S.plants) { if (!this.strokeReveal(g.x, g.y, g.x, g.y) && !S.shown.size) this.strokeNearest([g.x, g.y]); } else { S.path.push([g.x, g.y]); this.strokeTrail(true); } this.brushRing(g); this.strokeDraw(true); if (!S.plants) this.renderTrial();
    },
    strokeMove(e) {
      const K = this._stroking; if (!K) { if (this.on && this._brushBound && e.target === this.ui.canvas && !e.buttons && this.canStroke()) this.brushRing(this.gAt(e)); else if (this._ring) this.brushRing(null); return; }
      if (e.pointerId !== K.id || !this.stroke) return; const g = this.gAt(e); if (!g) return; const S = this.stroke; let n = 0;
      if (S.plants) n = this.strokeReveal(K.last[0], K.last[1], g.x, g.y); else { S.path.push([g.x, g.y]); this.strokeTrail(false); } K.last = [g.x, g.y]; this.brushRing(g); if (n) this.strokeDraw(false);
    },
    strokeUp(e) {
      const K = this._stroking; if (!K || e.pointerId !== K.id) return; this._stroking = null; this.ui.scene.controls.enabled = true; this._strokeAt = performance.now(); clearTimeout(this._sd); this._sd = null; const S = this.stroke; if (!S) return;
      if (S.plants && S.shown.size >= S.plants.length) { this.strokeComplete(); return; } this.ui.refresh();
    },
    /* the way of the brush while the bed is still being set out: drawn on the ground at once, so the first drag is answered */
    strokeTrail(now) { const run = () => { this._tt = null; const S = this.stroke; this._trailKey = S && !S.plants ? 't' + S.path.length : ''; if (this.on) this.ui.paint(); }; if (now) { clearTimeout(this._tt); return run(); } if (!this._tt) this._tt = setTimeout(run, 40); },
    /* a stroke that passed no plant of the result: nothing is drawn for it (overnight P0·2: no plant away from the stroke is shown
       as if the brush had hit it). The trail stays; the page says so once, in a short line. */
    strokeNearest() { const S = this.stroke; if (!S || !S.plants || S._saidEmpty) return 0; S._saidEmpty = true; this.toast('No plant of this mix falls under the stroke yet: paint on, or Complete sets the whole bed out.'); return 0; },
    strokePlants() { const S = this.stroke; if (!S) return []; if (S.rev !== this.P.rev || this.mixId !== S.mixId || this.tool !== 'place') { this.stroke = null; return []; } return S.plants ? S.plants.filter((q) => S.shown.has(q.id)) : []; },
    strokeComplete() {
      const S = this.stroke; if (!S) return null; if (!S.plants) { this.toast('The bed is still being set out: one moment.'); return null; }
      this.stroke = null; this._stroking = null; this.ui.scene.controls.enabled = true; this.brushRing(null); const t0 = performance.now();
      const res = this.paint({ mixId: S.mixId, kind: 'area_fill', target: S.T.target, seed: S.spec.seed, keepCamera: true, solved: S.solved });
      this._strokeDone = res && res.result ? { hash: res.result.hash, same: res.result.hash === S.hash, reused: !!res.reused, plants: res.result.plants.length, shownBefore: S.shown.size, passes: S.passes, solveMs: S.ms, thread: S.thread, waitMs: S.wait, commitMs: Math.round(performance.now() - t0) } : null;
      if (res && res.result && S.hash && res.result.hash !== S.hash) this.toast('The bed was set out again when it was completed: something else had changed in between. What is drawn now is what is kept.', 'warn');
      return res;
    },
    renderTrial() {
      const S = this.stroke; if (!S || S.plants || (this.refine && this.refine.preview)) return B.renderTrial.call(this);
      const el = this.$('#cmptrial'), m = this.mix(S.mixId); el.hidden = false; el.dataset.cmpTrial = 'stroke';
      el.innerHTML = `<span class="what" data-cmp-stroke data-shown="0" data-total=""><b>${esc(short(m ? m.name : ''))}</b> on ${esc(this.bedName(S.T.bedIds[0]))} · <span class="solving" data-cmp-solving>setting the bed out…</span> your stroke is kept: the plants come up along it · <i>nothing is in the design yet</i></span><button type="button" data-act="strokeCancel" data-cmp-strokecancel>Cancel</button>`;
    },
    // FILL: the same solve, asked for with a click. Values still open, planted ground, a region or a pattern go the page's own way.
    pickAssign(x, y, b) {
      const m = this.mix(), d = this.draft;
      if (m && this.single) return this.pickSingle(x, y, b);
      if (m && this.kind === 'area_fill' && this.scope !== 'region' && !this.stroke && !this._filling && performance.now() - (this._strokeAt || 0) >= 350) { const T = this.targetAt(x, y), rd = T ? this.readiness(m, 'area_fill') : null, P = this.P;
        if (T && rd && rd.state === 'validated_input' && !P.plan.list.some((a) => a.pattern !== 'row' && P.at(x, y).includes(a.id))) { const A = this.application('area_fill', m.id), spec = { mixId: m.id, kind: 'area_fill', seed: this.nextSeed(), createdBy: 'designer', ...(Object.keys(A.options).length ? { options: A.options } : {}), target: T.target };
          this._filling = { key: T.key, t0: performance.now() }; this.bedId = T.bedIds[0]; this.toast(`Setting ${short(m.name)} out on ${this.dropWord ? this.dropWord(T) : 'the bed'}…`); this.ui.app.dataset.cmpbusy = '1';
          this.solveAsync(spec).then((r) => { const F = this._filling; this._filling = null; delete this.ui.app.dataset.cmpbusy; if (!this.on || this.mixId !== m.id) return; const ok = r.rev === this.P.rev && r.pv.ok;
            const res = this.paint({ mixId: m.id, kind: 'area_fill', target: T.target, seed: spec.seed, keepCamera: true, ...(ok ? { solved: { pv: r.pv, rev: r.rev } } : {}) }); this._fillDone = res && res.result ? { hash: res.result.hash, reused: !!res.reused, plants: res.result.plants.length, solveMs: r.ms, thread: r.thread, waitMs: Math.round(performance.now() - F.t0) } : null; });
          return true; } }
      void d; return B.pickAssign.call(this, x, y, b);
    },

    // PLANT ONE: the click is the position. Not on a bed: nothing is planted outside a bed, and nothing changes.
    pickSingle(x, y, b) {
      const m = this.mix(), x1 = Math.round(x * 1e4) / 1e4, y1 = Math.round(y * 1e4) / 1e4; if (!b) { this.toast('Not on a bed: click inside a bed to set the plant. Nothing was placed.', 'warn'); return true; }
      const mem = this.singleMember(m); if (!mem) { this.toast(`${short(m.name)} has no plant with a spread on record: give it one in Customize.`, 'warn'); return true; }
      this.bedId = b.bedId; this.paint({ mixId: m.id, kind: 'points', single: { bedId: b.bedId, x: x1, y: y1, memberId: mem.id } }, 'replace'); return true;
    },

    // ---------------------------------------------------------------- render
    render() {
      if (this.on) this.benchDom(); B.render.call(this); const app = this.ui.app; if (!this.on) { delete app.dataset.bench; return; }
      app.dataset.bench = '1'; if (!this.P || this.schedOpen) return;
      if (this._benchFit !== this._fit) { this._benchFit = this._fit; for (const ms of [140, 420]) setTimeout(() => this.on && this.ui.scene.requestRender(), ms); }
      const L = this.ui.layerSel || null, sel = !!(this.plantId || L || this.bedId || this.asgId || this.edit && !this.edit.dock || this.swap && !this.swap.pop || (this.issue && !this.issue.quiet && !this.pop)), placing = this.tool === 'place';
      const showInsp = this.heldTrial() || (placing ? !!this.inspOpen : sel && this.tool !== 'erase'); this.$('#cmpright').hidden = !showInsp; this.work.dataset.insp = showInsp ? '1' : '0';
      this.renderOpts();
    },
    // LEFT: the strip of tools
    renderBar() {
      const el = this.$('#cmpbar'), T = this.benchTool(), m = this.mix(this.mixId), k = m && this.tool === 'place' ? this.kind : null, nSel = this.picked().length, R = this.refine;
      const btn = (id, label, tip, { on = T === id, dim = false } = {}) => `<button type="button" class="${on ? 'on' : ''}${dim ? ' dim' : ''}" aria-pressed="${on}" data-act="btool" data-tool="${id}" data-cmp-btool="${id}" ${id === 'select' || id === 'trim' ? `data-cmp-tool="${id}"` : ''} aria-label="${esc(label)}" title="${esc(label + ' · ' + tip)}">${ICON[id]}</button>`;
      const has = (kind) => this.mixes().some((x) => !this.isLocal(x.id) && legacyKind(x) === kind && this.brushState(x).ok);
      el.setAttribute('aria-orientation', 'vertical'); el.dataset.cmpInhand = this.mixId || ''; el.dataset.cmpKindnow = this.kind || ''; el.dataset.cmpToolnow = this.tool; el.dataset.benchTool = T;
      el.innerHTML = TOOLS.map((t) => { if (!t) return '<span class="tooldivider" aria-hidden="true"></span>'; const [id, label, tip] = t, bk = BRUSH_KIND[id];
        if (id === 'single') return btn(id, label, tip, { dim: !this.mixes().some((x) => !this.isLocal(x.id) && this.brushState(x).ok) });
        if (bk) return btn(id, label, tip, { on: T === id, dim: !(k === bk) && !has(bk) });
        if (id === 'move') return btn(id, label, nSel === 1 ? tip : 'Select one plant first, then Move.', { dim: nSel !== 1 });
        if (id === 'trim') return btn(id, label, tip, { dim: !this.trimTargets().length });
        return btn(id, label, tip, { on: id === 'select' ? T === 'select' && !(R && R.drawing) : T === id }); }).join('') + `<span class="tooldivider" aria-hidden="true"></span><button type="button" class="${this.layersOpen ? 'on' : ''}" aria-pressed="${this.layersOpen}" data-act="btool" data-tool="layers" data-cmp-btool="layers" aria-label="Layers" title="Layers · the site (buildings, paths, existing trees, terrain) and what is planted: show, hide, lock">${ICON.layers}</button>`;
    },
    // beside the strip: what the tool in hand needs, and nothing while Select is held
    renderOpts() {
      const el = this.$('#cmpopts'); if (!el) return; const T = this.benchTool(), m = this.mix(this.mixId), P = this.P, d = this.draft, R = this.refine, tr = this.trim, hasZ = P.out.zones.length > 0; let h = '';
      const scopeSel = () => `<label class="op-row"><span>Scope</span><select data-change="scope" data-cmp-scopesel data-cmp-scope="${this.scope}" aria-label="What a click plants">${[['bed', 'Whole bed', true], ['zone', 'One zone', hasZ], ['class', 'A class of zones', hasZ], ['region', 'An area you draw', true]].map(([v, n, ok]) => `<option value="${v}" ${this.scope === v ? 'selected' : ''} ${ok ? '' : 'disabled'}>${n}</option>`).join('')}</select></label>`;
      const head = (word) => m ? `<div class="op-head"><span class="op-sw">${this.swatch(m)}</span><div><strong data-cmp-brush="${esc(m.id)}" title="${esc(m.name)}">${esc(short(m.name))}</strong><small>${word}</small></div><button type="button" class="op-x" data-act="brushDown" aria-label="Put the brush down" title="Put the brush down">×</button></div>` : '';
      const draw = (finish, cancel, ok) => `<div class="op-acts">${finish ? `<button type="button" class="go" data-act="${finish}" data-cmp-finish ${ok ? '' : 'disabled'}>Finish</button>` : ''}<button type="button" data-act="${cancel[0]}" ${cancel[1] ? `data-tool="${cancel[1]}"` : ''} data-cmp-cancel>Cancel</button></div>`;
      if (R && R.drawing) h = `<div class="op-head"><div><strong>Local area</strong><small>Click its corners on the plan</small></div></div>${draw('refineClose', ['refineDiscard'], R.pts.length >= 3)}`;
      else if (T === 'paint' || T === 'fill') { const Rr = this.brushR || BRUSH.start, region = this.scope === 'region';
        h = `${head(`Area · ${T === 'paint' ? 'paint' : 'fill'}`)}${T === 'paint' && !region ? `<label class="op-row brushsize" title="Width of the brush on the ground. It decides how much one pass shows; the result is the same at any size."><span>Brush</span><input type="range" min="${BRUSH.min}" max="${BRUSH.max}" step="${BRUSH.step}" value="${Rr}" data-input="brushR" data-change="brushR" data-cmp-brushsize aria-label="Brush radius in metres"><output>${f1(Rr)} m</output></label>` : ''}${scopeSel()}${region && d.region.length ? draw('closeRegion', ['clearRegion'], d.region.length >= 3) : ''}`; } // N05: the left panel gives the parameters; what a click or a drag does is said once, in the line over the canvas
      else if (T === 'row') h = `${head('Row · along a line')}${d.line.length ? draw(null, ['clearLine']) : ''}`;
      else if (T === 'pattern') h = `${head('Pattern · lattice')}${scopeSel()}<label class="op-row"><span>Direction</span><select data-change="angle" aria-label="Direction of the lattice, from the axis of ${esc(axisOf(this.ui.model.siteInfo).of)}">${ANGLES.map(([v, n]) => `<option value="${v}" ${Number(d.angle) === v ? 'selected' : ''}>${v === 0 ? esc(axisOf(this.ui.model.siteInfo).word) : n}</option>`).join('')}</select></label><label class="op-check"><input type="checkbox" data-change="origin" ${d.pickOrigin ? 'checked' : ''}> Origin at the click</label><p class="op-hint">Click a bed: the lattice is set out from ${d.pickOrigin ? 'the point you click' : 'the corner of the bed'}.</p>${this.scope === 'region' && d.region.length ? draw('closeRegion', ['clearRegion'], d.region.length >= 3) : ''}`;
      else if (T === 'single') { const L = this.singleMembers(m), cur = this.singleMember(m), nmOf = (x) => this.memberName(m.id, x.id) || x.plantName || x.id;
        h = `${head('One plant · where you click')}${L.length > 1 ? `<label class="op-row"><span>Plant</span><select data-change="singleMember" data-cmp-singlemember aria-label="Which plant of the brush is set">${L.map((x) => `<option value="${esc(x.id)}" ${cur && cur.id === x.id ? 'selected' : ''}>${esc(short(nmOf(x)))}</option>`).join('')}</select></label>` : ''}${cur ? `<p class="op-hint" data-cmp-singlesize>Spread ${f1(cur.radiusM * 2)} m${typeof cur.heightM === 'number' ? ` · height ${f1(cur.heightM)} m` : ''}, as the brush records it. Change it in Recipe details or with Edit values on the placed plant.</p>` : ''}<p class="op-hint">Click inside a bed. The position is tested; a fill around it keeps its distance, and a ground layer may run under a crown, clear of the trunk.</p>`; }
      else if (T === 'trim') h = `<div class="op-head"><div><strong>Trim</strong><small>Exclude an area of the selected planting</small></div></div>${draw('trimClose', ['btool', 'select'], tr && tr.pts.length >= 3)}`;
      else if (T === 'erase') h = `<div class="op-head"><div><strong>Erase</strong><small>Click a planted area</small></div></div><p class="op-hint">Its planting is taken away. Undo brings it back. Locked layers stay.</p>`;
      else if (T === 'move') h = `<div class="op-head"><div><strong>Move</strong><small>Click the new position</small></div></div><p class="op-hint">The position is tested before it is taken. Esc cancels.</p>`;
      if (m && this.tool === 'place') h += `<button type="button" class="op-link" data-act="inspOpen" aria-pressed="${!!this.inspOpen}">${this.inspOpen ? 'Hide recipe details' : 'Recipe details'}</button>`;
      const key = h; el.hidden = !h; if (key !== this._optsHtml) { this._optsHtml = key; el.innerHTML = h; }
      // LAYERS, on demand
      const tree = this.$('#cmptree'); tree.hidden = !this.layersOpen; if (this.layersOpen) renderLayerTree(this.ui, tree, { onClose: () => { this.layersOpen = false; this.ui.refresh(); } });
    },
    renderLeft() { /* the Layers open from the tool strip (renderOpts); My Palette is the Compositions tab of the dock */ },
    // TOP: the drawing
    renderTools() {
      const ui = this.ui, ov = ui.overview, v = ui.S.view, now = this.repNow(), persp = !!ov && ov.o.lens === 'persp', three = v === 'axo', st = ov ? ov.style : 'B', L = this._live3d;
      const b = (on, act, data, label, tip, extra = '') => `<button type="button" class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="${act}" ${data} title="${esc(tip)}" ${extra}>${label}</button>`;
      const more = this.viewMore ? `<div class="vb-more" data-cmp-viewmore><div class="vb-sec"><span>3D drawing</span><div class="seg">${b(st === 'B', 'style3d', 'data-value="B" data-cmp-style="B"', 'Tone', 'Plants as volumes in light')}${b(st === 'A', 'style3d', 'data-value="A" data-cmp-style="A"', 'Line', 'Fine-line drawing')}</div></div>${[['layer', 'data-layer="diag" data-cmp-layer="diag"', this.show.diag, 'Diagnostics', 'Empty positions, edge restrictions, plants whose fit is unknown'], ['layer', 'data-layer="areas" data-cmp-layer="areas"', this.show.areas, 'Mix areas', 'Which brush holds which ground']].map(([act, data, on, label, tip]) => `<button type="button" class="vb-check" role="menuitemcheckbox" aria-checked="${!!on}" data-act="${act}" ${data} title="${esc(tip)}"><i aria-hidden="true">${on ? '✓' : ''}</i>${label}</button>`).join('')}${L && L.estimated ? `<small class="vb-note">${L.estimated} drawn at an estimated size (no height on record)</small>` : ''}</div>` : '';
      const box = this.$('#cmptools'); box.dataset.cmpRep = now; box.setAttribute('role', 'toolbar'); box.setAttribute('aria-label', 'Drawing');
      // FINAL IMPLEMENTATION (U07): Plan and 3D are the two views; under Plan, Community | Individual. 3D is one entry: it opens the
      // projection last used (ortho by default); the lens stays a property of the 3D camera, not a second choice in the bar.
      box.innerHTML = `<div class="vb-g vb-main" role="group" aria-label="View">${b(!three, 'rep', `data-value="${now === '3d' ? (this.rep || 'community') : now}" data-cmp-view="plan"`, 'Plan', 'Plan: the planting as a drawing seen from above')}${b(three, 'rep', 'data-value="3d" data-cmp-rep="3d" data-cmp-view="axo"', '3D', 'The same plants as standing forms')}</div>${!three ? `<span class="vb-sep" aria-hidden="true"></span><div class="vb-g vb-sec2" role="group" aria-label="Plan drawing">${b(now === 'community', 'rep', 'data-value="community" data-cmp-rep="community"', 'Community', 'Community plan: neighbouring plants of one species as one group, with its count')}${b(now === 'individual', 'rep', 'data-value="individual" data-cmp-rep="individual"', 'Individual', 'Individual plan: every plant as its symbol, at its position and spread')}</div>` : ''}`;
      const fx = this.$('#cmpfit'); if (fx) fx.innerHTML = `<button type="button" data-act="fit" data-cmp-fit title="All beds · every planting bed of the design">${ICON.fit}<span>All beds</span></button><button type="button" data-act="fitSel" data-cmp-focus ${this.bedId || this.asgId || this.trialPv() ? '' : 'disabled'} title="Fit selection · the selected bed or planted area">${ICON.sel}<span>Selection</span></button><span class="vb-sep" aria-hidden="true"></span><button type="button" class="${this.viewMore || this.show.diag || this.show.areas ? 'on' : ''}" aria-expanded="${this.viewMore}" data-act="viewMore" data-cmp-more aria-label="Display options" title="Display options">${ICON.more}</button>${more}`;
    },
    renderInspector() {
      const E = this.edit; if (E && E.dock) { this.edit = null; try { B.renderInspector.call(this); } finally { this.edit = E; } } else B.renderInspector.call(this);
      const el = this.$('#cmpinsp'); if (el && !this.heldTrial() && !el.querySelector('.insp-x')) el.insertAdjacentHTML('afterbegin', `<button type="button" class="insp-x" data-act="${this.tool === 'place' ? 'inspOpen' : 'benchClose'}" aria-label="Close the inspector" title="Close">×</button>`);
    },

    // ---------------------------------------------------------------- BOTTOM: the dock
    dockMonth() { const ov = this.ui.overview, el = this.$('#cmpdock'); if (!ov || !el) return; const mo = ov.month; for (const b of el.querySelectorAll('[data-month]')) { const on = Number(b.dataset.month) === mo; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } const r = el.querySelector('[data-cmp-month]'); if (r && Number(r.value) !== mo) r.value = mo; const p = el.querySelector('[data-cmp-monthplay]'); if (p) { p.setAttribute('aria-pressed', !!this._mplay); p.textContent = this._mplay ? '❚❚' : '▶'; } const fl = el.querySelector('[data-dk-flower]'); if (fl) fl.textContent = this.flowerLine(); },
    flowerLine() { const ov = this.ui.overview, P = this.P; if (!ov || !P) return ''; const seen = new Set(); let fl = 0, rest = 0; for (const q of P.plants()) { const k = q.mixId + '|' + q.memberId; if (seen.has(k)) continue; seen.add(k); const s = lookOf(ov.infoOf(q), ov.month).state; if (s === 'flower' || s === 'season') fl++; else if (s === 'rest' || s === 'quiet') rest++; } return seen.size ? `${fl} in flower${rest ? ` · ${rest} at rest` : ''}` : ''; },
    renderDock() {
      const el = this.$('#cmpdock'); if (!el) return; const P = this.P, ov = this.ui.overview, mo = ov ? ov.month : 6, tab = this.dockTab, t = this.tally(), beds = P.out.beds, cur = P.plants({ current: true }), planted = new Set(cur.map((q) => q.bedId).filter(Boolean)).size || new Set(P.plan.list.filter((a) => { const k = this.state(a.id).state; return k === 'placed' && (P.result(a.id) || { plants: [] }).plants.length; }).flatMap((a) => a.bedIds)).size, staleBeds = new Set(P.plan.list.filter((a) => this.state(a.id).state === 'stale').flatMap((a) => a.bedIds)).size, species = new Set(cur.map((q) => q.plantId)).size, notes = this.issueParts(t).filter(Boolean);
      const keepX = el.querySelector('.dk-row') && el.dataset.tab === tab ? el.querySelector('.dk-row').scrollLeft : 0; el.dataset.tab = tab;
      const tabs = `<div class="dk-tabs" role="tablist">${[['compositions', 'Compositions'], ['plants', 'Plants']].map(([v, n]) => `<button type="button" role="tab" class="${tab === v ? 'on' : ''}" aria-selected="${tab === v}" data-act="dockTab" data-value="${v}" data-cmp-docktab="${v}">${n}</button>`).join('')}</div>`;
      const time = `<div class="dk-time" role="group" aria-label="Month"><button type="button" class="dk-play" data-act="playMonths" aria-pressed="${!!this._mplay}" aria-label="Play the twelve months" data-cmp-monthplay>${this._mplay ? '❚❚' : '▶'}</button><div class="dk-months"><input type="range" min="0" max="11" step="1" value="${mo}" data-input="month3d" data-change="month3d" data-cmp-month aria-label="Month"><div class="dk-ml">${MONTHS.map((n, i) => `<button type="button" class="${i === mo ? 'on' : ''}" aria-pressed="${i === mo}" data-act="month3d" data-value="${i}" data-month="${i}" title="${n}">${n[0]}</button>`).join('')}</div></div><span class="dk-flower" data-dk-flower title="By the flowering and growth seasons on record for the plants placed">${esc(this.flowerLine())}</span></div>`;
      const stats = `<div class="dk-stats" data-cmp-total><span data-cmp-current="${t.current}"><b>${t.current.toLocaleString('en')}</b> plants</span><span><b>${species}</b> species</span><span data-cmp-beds title="Beds that hold current plants${staleBeds ? `; ${staleBeds} more hold only plants made against an earlier state of the design` : ''}"><b>${planted}</b> of ${beds.length} beds planted</span>${t.trial || t.asg.trial ? `<span class="tr" data-cmp-trialcount="${t.trial}"><b>${t.trial}</b> on trial</span>` : ''}${notes.length || this.show.diag ? `<button type="button" class="dk-check" data-act="layer" data-layer="diag" data-cmp-checks="${notes.length}" aria-pressed="${!!this.show.diag}" title="${esc(notes.join(' · ') || 'Nothing to report')}\n${this.show.diag ? 'Back to the design view' : 'Mark where on the canvas'}">${this.show.diag ? 'Hide checks' : `${notes.length} check${notes.length === 1 ? '' : 's'}`}</button>` : ''}</div>`;
      const ask = `<button type="button" class="dk-ask ${this.cmdOpen ? 'on' : ''}" data-act="askOpen" aria-pressed="${!!this.cmdOpen}" data-cmp-ask title="Note a design change for what is selected. Offline: it is kept with the project and no model reads it.">Ask AI</button>`;
      el.innerHTML = `<header class="dk-head">${tabs}${time}${stats}${ask}</header><div class="dk-body" role="tabpanel" data-cmp-dock="${tab}">${tab === 'plants' ? this.dockPlants() : this.dockCompositions()}</div>`;
      const row = el.querySelector('.dk-row'); if (row) row.scrollLeft = keepX;
      // the command bar: only when asked for
      const note = this.$('#cmpnote'), cmd = this.$('#cmpcmd'); if (cmd) cmd.hidden = !this.cmdOpen && !this.cmd.reply; if (note) note.dataset.cmd = this.cmdOpen ? '1' : '0';
      if (this.cmdOpen || this.cmd.reply) { const ctx = this.$('[data-cmp-cmdctx]'), rep = this.$('[data-cmp-cmdreply]'), C = this.cmdContext(); if (ctx) ctx.innerHTML = C.map((c) => `<span class="chip" data-cmp-ctx="${c.k}">${esc(c.t)}</span>`).join(''); const r = this.cmd.reply; if (rep) { rep.hidden = !r; rep.innerHTML = r ? `<p><b>Kept with the project, not carried out.</b> No model is connected in this build: nothing read “${esc(r.text)}” and nothing in the design changed.</p><button type="button" class="link" data-act="cmdClear">Dismiss</button>` : ''; } }
    },
    dockCompositions() {
      const all = this.mixes(), ms = all.filter((x) => !this.isLocal(x.id)), placing = this.tool === 'place';
      if (!ms.length) return `<div class="dk-empty" data-cmp-nomix><span>No recipe is saved yet. Brushes are made in Planting Strategy and kept in My Palette.</span><button type="button" class="primary" data-act="stage" data-stage="mix">Open Planting Strategy</button></div>`;
      const used = new Map(); for (const a of this.P.plan.list) { const k = this.baseMix(a.mixId); used.set(k, (used.get(k) || 0) + 1); }
      const card = (x) => { const st = this.brushState(x), k = legacyKind(x), on = x.id === this.mixId && placing, n = used.get(x.id) || 0;
        return st.ok ? `<div class="dk-card ${on ? 'on' : ''}" role="button" tabindex="0" data-act="mix" data-id="${x.id}" data-cmp-mix="${x.id}" data-pattern="${k}" data-kind="${k}" data-ready="${st.state}" aria-pressed="${on}" aria-label="${on ? 'In hand' : 'Use as brush'}: ${esc(x.name)}" title="${esc(x.name)} · ${KIND_WORD[k]} · ${esc(st.why)} Click to take it as the brush, or drag it onto a bed.">${this.swatch(x)}<div class="dk-m"><strong>${esc(short(x.name))}</strong><small><span class="dk-k">${KIND_WORD[k]}</span>${st.state === 'ready' ? '' : ` · <span class="rw">${esc(st.word)}</span>`}${n ? ` · placed ${n}×` : ''}</small></div><button type="button" class="dk-i" data-act="mixInfo" data-id="${x.id}" aria-label="About ${esc(x.name)}" title="About this recipe">i</button></div>`
          : `<div class="dk-card draft" role="button" tabindex="0" data-act="openDraft" data-id="${x.id}" data-cmp-draft="${x.id}" data-ready="draft" title="${esc(x.name)} · ${esc(st.why)} Click to finish it in Customize.">${this.swatch(x)}<div class="dk-m"><strong>${esc(short(x.name))}</strong><small><span class="rw">${esc(st.word)}</span> · finish in Customize →</small></div></div>`; };
      const ready = ms.filter((x) => this.brushState(x).ok), drafts = ms.filter((x) => !this.brushState(x).ok);
      return `<div class="dk-row" data-cmp-cards>${ready.map(card).join('')}${drafts.length ? `<span class="dk-div" aria-hidden="true"></span>${drafts.map(card).join('')}` : ''}<button type="button" class="dk-new" data-act="stage" data-stage="mix" data-palette="1" title="Make or change a recipe in Planting Strategy">＋ New</button></div>`;
    },
    // the values of the selected placement as the dock holds them while a share is dragged (the same object edit.js reads)
    dockEdit(a) { if (this.edit && this.edit.asgId === a.id) return this.edit; const keep = { swap: this.swap, plantId: this.plantId, picks: this.picks, issue: this.issue }, r = this.ui.refresh; this.ui.refresh = () => {}; try { this.editStart(a.id); } finally { this.ui.refresh = r; } const E = this.edit; if (E) E.dock = true; Object.assign(this, keep); return E; },
    dockEditSet(act, d) {
      const P = this.P, a = this.asgId ? P.plan.get(this.asgId) : null; if (!a) return; if (this.refine) { if (!d.live) this.toast('Apply or discard the trial first.', 'warn'); return; }
      const fresh = !(this.edit && this.edit.asgId === a.id), E = this.dockEdit(a); if (!E) return; if (fresh) E.base = JSON.stringify({ m: E.m, density: E.density, grid: E.grid });
      if (act === 'dockShare') { E.m[d.member] = E.m[d.member] || {}; E.m[d.member].share = String(Math.max(0, Math.min(100, Math.round(Number(d.value) || 0)))); }
      else if (act === 'dockDensity') E.density = String(d.value); else if (act === 'dockGrid') E.grid = String(d.value ?? '').trim();
      if (d.live) { const row = this.$(`[data-dk-plant="${CSS.escape(d.member || '')}"] output`); if (row) row.textContent = E.m[d.member].share + ' %'; const bar = this.$('[data-dk-edit]'); if (bar) bar.hidden = false; return; }
      this.renderDock(); this.renderInspector();
    },
    dockDirty() { const E = this.edit; return !!(E && E.dock && E.base && E.base !== JSON.stringify({ m: E.m, density: E.density, grid: E.grid })); },
    // a plant taken out of THIS placement: a local version of its recipe without it, tried beside the design first
    dockRemove(memberId) {
      const P = this.P, s = this.s, a = this.asgId ? P.plan.get(this.asgId) : null, src = a ? s.mix(a.mixId) : null; if (!a || !src) return; if (this.refine) { this.toast('Apply or discard the trial first.', 'warn'); return; }
      if (this.asgLocked && this.asgLocked(a)) { this.toast(`${short(a.mixName)} has a locked layer. Unlock it in Layers first.`, 'warn'); return; }
      const old = this.memberName(a.mixId, memberId) || 'the plant', where = P.targetLabel(a), base = `${short(src.name).replace(/ \((with|edited)[^)]*\)( \d+)?$/, '')} (edited in ${short(where)})`, taken = new Set(s.mixes.map((x) => x.name)); let name = base, k = 2, v = null; while (taken.has(name)) name = `${base} ${k++}`;
      try { v = s.duplicate(src.id, name); s.apply({ label: `remove ${old} in ${where}`, mixId: v.id, expectRevision: v.revision, edit: { type: 'remove_member', memberId } }); if (this.mixTurns(v.id, { propose: true, confirm: true }) < 0) throw new Error('its values could not be recorded'); this.ui.mix.save(); this.sync(); }
      catch (e) { if (v) { try { s.remove(v.id); this.ui.mix.save(); this.sync(); } catch { /* nothing to take back */ } } this.toast(`${old} cannot be taken out of this planting: ${e.message || e}`, 'warn'); return; }
      this.holdLayerLocks(); this.trialView = 'trial'; this.edit = null; let pv;
      try { pv = P.previewReplace(a.id, v.id, [], { label: `remove ${old} in ${where}`, resolveAll: true }); } catch (e) { pv = { ok: false, id: a.id, note: e.message, reasons: [e.message] }; }
      this.refine = { id: a.id, drawing: false, pts: [], within: null, preview: pv, swap: { asgId: a.id, edit: true, variantId: v.id, oldName: short(a.mixName), newName: `without ${old} · whole placement set out again`, reach: 'all' } };
      if (!pv.ok) this.toast('This cannot be applied: ' + (pv.note || (pv.reasons || []).join('; ')), 'warn'); this.ui.refresh();
    },
    dockPlants() {
      const P = this.P, ov = this.ui.overview, mo = ov ? ov.month : 6, a = this.asgId ? P.plan.get(this.asgId) : null, pv = this.refine && this.refine.preview && this.refine.preview.ok && a && this.refine.id === a.id && this.trialView !== 'original' ? this.refine.preview : null;
      const flower = (q) => { if (!ov) return ''; const s = lookOf(ov.infoOf(q), mo).state; return s === 'flower' || s === 'season' ? `<i class="dk-fl" title="In flower in ${MONTHS[mo]}, by its record"></i>` : ''; };
      // nothing selected: the plants of the whole design, to read
      if (!a) { const by = new Map(); for (const q of P.plants({ current: true })) {      // the design as it stands: plants made against an earlier state are counted apart (re-check)
        const e = by.get(q.plantId) || { q, n: 0 }; e.n++; by.set(q.plantId, e); } const list = [...by.values()].sort((x, y) => y.n - x.n), tot = list.reduce((s, e) => s + e.n, 0), b = this.bed();
        if (!list.length) { const old = P.plants().length; return `<div class="dk-empty"><span>${old ? `No current plants. ${old.toLocaleString('en')} plants were made against an earlier state of the design: re-check them, or paint or fill a bed.` : 'Nothing is planted yet. Take a brush from Compositions and paint or fill a bed.'}</span></div>`; }
        return `<div class="dk-row" data-cmp-plants="site"><div class="dk-lead"><strong>${b ? esc(short(b.name || b.bedId)) + ' · not planted' : 'Whole design'}</strong><small>Select a planted area to change its plants</small></div>${list.map((e) => { const st = this.styleOf(e.q); return `<div class="dk-plant ro" title="${esc(st.latin || e.q.name || '')}"><i class="dot" style="background:${this.planColour(e.q) || st.color}"></i><div class="dk-m"><strong>${esc(this.nameOf(e.q))}${flower(e.q)}</strong><small><b>${e.n}</b> · ${pc(e.n / tot)} %</small></div></div>`; }).join('')}</div>`; }
      const r = P.result(a.id), plants = pv ? pv.result.plants : r && r.ok ? r.plants : [], before = r && r.ok ? r.plants : [], cnt = (list) => { const m = new Map(); for (const q of list) m.set(q.memberId, (m.get(q.memberId) || 0) + 1); return m; }, now = cnt(plants), was = cnt(before), total = plants.length || 1, stt = this.state(a.id).state, open = OPEN_STATES.includes(stt) || stt === 'stale';
      const E = this.edit && this.edit.asgId === a.id ? this.edit : null, can = !this.refine && !open && stt === 'placed', srcMix = this.s.mix(pv && this.refine.swap && this.refine.swap.variantId ? this.refine.swap.variantId : a.mixId), st = this.styles(srcMix ? srcMix.id : a.mixId), local = this.isLocal(a.mixId), same = P.plan.list.filter((x) => x.id !== a.id && this.baseMix(x.mixId) === this.baseMix(a.mixId)).length;
      const members = srcMix ? srcMix.members.filter((x) => (x.proportion && x.proportion.value > 0) || (typeof x.weight === 'number' && x.weight > 0) || now.has(x.id)) : [];
      const cards = members.map((x) => { const s = st.get(x.id) || {}, n = now.get(x.id) || 0, w = was.get(x.id) || 0, cover = !!(x.proportion && x.proportion.intent === 'cover'), cur = cover ? Math.round(x.proportion.value * 100) : null, val = E && E.m[x.id] && E.m[x.id].share !== '' ? Math.round(Number(E.m[x.id].share)) : cur, d = pv ? n - w : 0, q = plants.find((p) => p.memberId === x.id) || { mixId: srcMix.id, memberId: x.id, plantId: x.plantId };
        return `<div class="dk-plant" data-dk-plant="${esc(x.id)}" data-count="${n}" title="${esc(s.latin || x.plantName || '')}"><i class="dot" style="background:${(q.plantId && this.planColour(q)) || s.color || '#9aa893'}"></i><div class="dk-m"><strong>${esc(s.common || short(s.latin || x.plantName || x.plantId))}${flower(q)}</strong><small><b data-dk-count>${n}</b>${d ? ` <em class="${d > 0 ? 'up' : 'dn'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</em>` : ''} · ${pc(n / total)} % of plants</small>${cover ? `<label class="dk-share" title="Share of the ground this plant takes in THIS planting. The others are scaled to make 100 %."><input type="range" min="0" max="100" step="1" value="${val}" data-input="dockShare" data-change="dockShare" data-member="${esc(x.id)}" ${can ? '' : 'disabled'} aria-label="Ground share of ${esc(s.common || x.plantId)}, per cent"><output>${val} %</output></label>` : ''}</div>${can ? `<div class="dk-pa"><button type="button" data-act="dockReplace" data-member="${esc(x.id)}" title="Replace this plant in this planting only" aria-label="Replace">⇄</button><button type="button" data-act="dockRemove" data-member="${esc(x.id)}" title="Take this plant out of this planting only" aria-label="Remove" ${members.length > 1 ? '' : 'disabled'}>−</button></div>` : ''}</div>`; }).join('');
      const dens = a.pattern === 'area_fill' ? `<label class="dk-field" title="How densely this placement is filled, against the spacing of its plants"><span>Density</span><select data-change="dockDensity" data-cmp-dockdensity aria-label="Density of this planting" ${can ? '' : 'disabled'}>${DENSITIES.map(([v, t]) => `<option value="${v}" ${Math.abs(v - (Number(E ? E.density : (a.options && a.options.packingRatio) || 1) || 1)) < 1e-6 ? 'selected' : ''}>${Math.round(v * 100)} %</option>`).join('')}</select></label>` : a.pattern === 'points' && r && r.geometry && r.geometry.grid ? `<label class="dk-field" title="The lattice of this pattern"><span>Grid</span><input type="text" inputmode="decimal" value="${esc(E ? E.grid : String(r.geometry.grid.spacingM))}" data-change="dockGrid" ${can ? '' : 'disabled'} aria-label="Grid spacing, metres"><i>m</i></label>` : '';
      const dirty = this.dockDirty();
      const lead = `<div class="dk-lead" data-cmp-plants="${a.id}"><strong title="${esc(a.mixName)}">${esc(short(a.mixName))}</strong><small>${esc(P.targetLabel(a))} · ${kindWord(a) || a.pattern} · <b>${plants.length}</b> plant${plants.length === 1 ? '' : 's'}${a.pattern !== 'row' && a.areaM2 > 0 && !a.options?.single ? ` · ${f1(plants.length / a.areaM2)}/m²` : ''}</small><small class="dk-scope">${pv ? 'Trial · not in the design yet' : open ? 'No current placement' : same ? `This planting only · ${plural(same, 'other')} of this brush stay${same === 1 ? 's' : ''} as ${same === 1 ? 'it is' : 'they are'}` : local ? 'Local version of its brush' : 'This planting only'}</small></div>`;
      const acts = `<div class="dk-acts">${dens}<div class="dk-edit" data-dk-edit ${dirty ? '' : 'hidden'}><button type="button" class="primary" data-act="dockTry" data-cmp-docktry title="Set this planting out with these values, beside the design: Original | Trial, then Apply or Discard">Try</button><button type="button" data-act="dockReset">Reset</button></div><button type="button" data-act="dockValues" ${can ? '' : 'disabled'} title="Spread, spacing and every other value of this planting">Values…</button>${a.pattern === 'area_fill' ? `<button type="button" data-act="redistribute" data-id="${a.id}" ${can ? '' : 'disabled'} title="Set this planting out again with another seed, as a trial">Redistribute</button>` : ''}${local && can ? `<button type="button" data-act="variantAsk" data-mix="${esc(a.mixId)}" title="Keep this local version as a recipe of My Palette. Nothing placed changes.">Save as variant…</button>` : ''}</div>`;
      return `<div class="dk-row plants" data-cmp-plants="${a.id}">${lead}${cards}${acts}</div>`;
    },
  });
}
