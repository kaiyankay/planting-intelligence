// Phase 04 · PAINT THE LANDSCAPE (Phase 03-05 integration).
//
// THE BRUSH IS THE RECIPE. A mix of My Palette comes with its arrangement (Area, Row or Pattern) and the numbers that go with
// it, decided once in Customize. Picking it up here takes that arrangement: Composition offers no second choice of kind. A mix
// saved without an arrangement is sent back to Customize to be completed.
//
// PAINT. With an Area brush, a drag over a bed first has the placement engine set out THE WHOLE TARGET (CompositionProject
// .preview: the same solver, seed and rules that keep it), and then shows the plants of that result as the brush passes over
// them. Nothing is invented for the stroke and nothing is solved again while the pointer moves. A bed is never left half
// planted: "Complete bed" (or a stroke that reached every plant) keeps the result, with the same seed, and the engine's own
// hash is compared; "Cancel" leaves the design as it was. Fill sets the whole target out in one click, as before.
//
// ONE SET OF INSTANCES, THREE DRAWINGS. Community Plan (neighbouring plants of one species as one outlined group with its
// count, src/community/plan.js), Individual Plan (every plant as its symbol) and 3D (the plant renderer of the Plant
// Representation Lab, src/plantgeo, through the one renderer Overview also uses) all draw the plants this stage holds: the
// committed design, a trial, or the plants a stroke has shown so far.
import { groupInstances, communityMarkup } from '../community/plan.js';
import { esc, f1, short, ringOf, KIND_WORD, legacyKind, idSig } from './shared.js';
import { navTouch } from '../site/touch.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const BRUSH = { min: 0.5, max: 6, step: 0.25, start: 1.5 };
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, t = L > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L)) : 0; return Math.hypot(px - ax - t * dx, py - ay - t * dy); };

export function installBrush(ComposeUI) {
  const P0 = ComposeUI.prototype, renderTrial0 = P0.renderTrial, renderTools0 = P0.renderTools, pickUp0 = P0.pickUp, pickAssign0 = P0.pickAssign;
  Object.assign(P0, {
    // the kind a mix is placed as: the arrangement of its recipe, and nothing else
    kindWhen(m) { return legacyKind(m); },
    pickUp(id) {
      const m = this.mix(id); if (m && !legacyKind(m)) { this.toast(`${short(m.name)} has no arrangement yet. Open it in Customize and choose Area, Row or Pattern there: the brush follows the recipe.`, 'warn'); return; }
      this.stroke = null; this.kindUser = false; this.brushBind(); return pickUp0.call(this, id);
    },
    // a click that ends a stroke is the stroke's, not a fill of the whole bed
    pickAssign(x, y, b) { if (performance.now() - (this._strokeAt || 0) < 350) return true; if (this.stroke) { this.toast('A bed is being painted: complete it or cancel it first.', 'warn'); return true; } return pickAssign0.call(this, x, y, b); },

    // ---------------------------------------------------------------- the toolbar: the brush in hand
    brushBar(m, placing, scope) {
      if (!m) return `<span class="glabel">Brush</span><span class="brushnone" data-cmp-nobrush>Pick a recipe in My Palette</span>`;
      const k = this.kind, area = k === 'area_fill', pm = this.paintMode || 'paint', R = this.brushR || BRUSH.start, P = m.placementRules || {};
      const says = k === 'area_fill' ? (P.packingRatio && P.packingRatio !== 1 ? `density × ${P.packingRatio}` : 'density as spaced') : k === 'points' ? (P.pointPattern ? `${P.pointPattern.layout} grid, ${P.pointPattern.spacingM} m` : 'grid set when placed') : 'each plant at its spacing along the line';
      const mode = area && placing ? `<span class="pmode" role="group" aria-label="How the bed is planted">${[['paint', 'Paint', 'Drag over a bed. The engine sets out the whole bed first; its plants come up where the brush passes. The bed is completed before anything is kept.'], ['fill', 'Fill', 'A click sets out the whole target at once.']].map(([v, n, tip]) => `<button type="button" class="${pm === v ? 'on' : ''}" aria-pressed="${pm === v}" data-act="paintMode" data-value="${v}" data-cmp-paintmode="${v}" title="${tip}">${n}</button>`).join('')}</span>` : '';
      const size = area && placing && pm === 'paint' ? `<label class="brushsize" title="Width of the brush on the ground. It decides how much of the result one pass shows; it changes nothing in the result."><span>Size</span><input type="range" min="${BRUSH.min}" max="${BRUSH.max}" step="${BRUSH.step}" value="${R}" data-change="brushR" data-cmp-brushsize aria-label="Brush radius in metres"><output>${f1(R)} m</output></label>` : '';
      return `<span class="glabel" title="The brush is the recipe saved in My Palette: its plants, their shares and spacing, and its arrangement.">Brush</span><button type="button" class="${placing ? 'on' : ''}" aria-pressed="${placing}" data-act="tool" data-tool="place" data-cmp-kind="${k || ''}" data-cmp-brush="${esc(m.id)}" title="${esc(m.name)} · ${KIND_WORD[k] || 'no arrangement'} · ${esc(says)}. The arrangement belongs to the recipe: it is changed in Customize, not here.">${esc(short(m.name))} · ${KIND_WORD[k] || '–'}</button>${mode}${size}${scope}`;
    },
    // what the brush module answers of the page's actions
    brushRun(act, d) {
      const ui = this.ui, ov = ui.overview;
      switch (act) {
        case 'paintMode': if (d.value === 'paint' || d.value === 'fill') { this.paintMode = d.value; if (d.value === 'fill') this.strokeCancel(true); this.brushRing(null); ui.refresh(); } return true;
        case 'brushR': { const v = Number(d.value); if (v >= BRUSH.min && v <= BRUSH.max) this.brushR = v; ui.refresh(); return true; }
        case 'rep': if (d.value === '3d') { this.setView('axo'); } else if (d.value === 'community' || d.value === 'individual') { this.rep = d.value; if (ui.S.view !== 'plan') this.setView('plan'); else ui.refresh(); } return true;
        case 'strokeComplete': this.strokeComplete(); return true;
        case 'strokeCancel': this.strokeCancel(); return true;
        case 'month3d': this.monthPlay(false); if (ov) ov.setMonth(Number(d.value)); ui.refresh(); return true;
        case 'playMonths': this.monthPlay(!this._mplay); ui.refresh(); return true;
        case 'style3d': if (ov && (d.value === 'A' || d.value === 'B')) { ov.o.style = d.value; ui.project.save(); ui.refresh(); } return true;
        default: return false;
      }
    },
    monthPlay(on) { clearInterval(this._mplay); this._mplay = null; const ov = this.ui.overview; if (on && ov) this._mplay = setInterval(() => { if (!this.on || this.ui.S.view !== 'axo') return this.monthPlay(false); ov.setMonth((ov.month + 1) % 12); this.ui.refresh(); }, 1100); },
    // Plan · Axo becomes Community · Individual · 3D: three drawings of the same plants. In 3D the month and the style of the renderer.
    renderTools() {
      renderTools0.call(this); const box = this.$('#cmptools'), seg = box && box.querySelector('.seg[aria-label="Drawing view"]'); if (!seg) return; const now = this.repNow(), ov = this.ui.overview;
      seg.setAttribute('aria-label', 'Drawing of the plants'); seg.dataset.cmpRep = now;
      seg.innerHTML = [['community', 'Community', 'Community plan: neighbouring plants of one species as one outlined group, with its count', 'plan'], ['individual', 'Individual', 'Individual plan: every plant as its symbol, at its position and spread', 'plan'], ['3d', '3D', 'The same plants as standing forms, at their recorded size, in the month chosen', 'axo']].map(([v, n, tip, view]) => `<button class="${now === v ? 'on' : ''}" aria-pressed="${now === v}" data-act="rep" data-value="${v}" data-cmp-rep="${v}" data-cmp-view="${view}" title="${tip}">${n}</button>`).join('');
      if (now === '3d' && ov) { const mo = ov.month, st = ov.style, L = this._live3d;
        seg.insertAdjacentHTML('afterend', `<div class="rep3d" data-cmp-3d><div class="monthrow" title="The month the plants are drawn in. Shared with Overview."><button type="button" data-act="playMonths" aria-pressed="${!!this._mplay}" aria-label="${this._mplay ? 'Pause the months' : 'Play the months'}" data-cmp-monthplay>${this._mplay ? '❚❚' : '▶'}</button><input type="range" min="0" max="11" step="1" value="${mo}" data-change="month3d" data-cmp-month aria-label="Month"><output>${MONTHS[mo]}</output></div><div class="seg stylerow" role="group" aria-label="Drawing style">${[['A', 'Line'], ['B', 'Tone']].map(([v, n]) => `<button class="${st === v ? 'on' : ''}" aria-pressed="${st === v}" data-act="style3d" data-value="${v}" data-cmp-style="${v}">${n}</button>`).join('')}</div>${L && L.estimated ? `<small class="repnote" title="A plant without a recorded height or spread is drawn at the estimate of its growth form.">${L.estimated} drawn at an estimated size</small>` : ''}</div>`); }
    },
    repNow() { return this.ui.S.view === 'axo' ? '3d' : this.rep === 'community' ? 'community' : 'individual'; },
    live3dWanted() { const ov = this.ui.overview; return this.ui.S.view === 'axo' && !!ov && typeof ov.liveSet === 'function'; },

    // ---------------------------------------------------------------- the same plants, drawn three ways
    syncRep(plants) {
      this.brushBind(); const ui = this.ui, ov = ui.overview, view = ui.S.view, pv = this.refine && this.refine.preview && this.refine.preview.ok ? this.refine.preview.result.hash : this.held && this.held.kind === 'trial' ? 'held:' + this.held.pv.result.hash : '';
      const key = [this.P.rev, this.layerKey(), this.stroke ? this.stroke.shown.size : '', pv, this.trialView, plants.length].join('|');
      if (this.live3dWanted()) { try { this._live3d = ov.liveSet(plants, { key }); ui.app.dataset.cmp3dIds = ov._liveList ? idSig(ov._liveList) : ''; this.layer.show(!!this.show.diag); } catch (e) { this._live3d = null; console.warn('3D drawing', e); } }
      else { if (ov && ov.liveOff) ov.liveOff(); this._live3d = null; delete ui.app.dataset.cmp3dIds; }
      if (view === 'plan' && this.rep === 'community') { this.layer.show(!!this.show.diag); this.cplanSet(plants, key); } else this.cplanOff();
      this.hookFrame();
    },
    repOff() { const ov = this.ui.overview; if (ov && ov.liveOff && ov._live) ov.liveOff(); this._live3d = null; this.cplanOff(); this.monthPlay(false); this.brushRing(null); },
    hookFrame() { const sc = this.ui.scene; if (this._frameHook && sc.onBefore === this._frameHook) return; const prev = sc.onBefore; this._frameHook = () => { if (prev) prev(); if (this.on) this.cplanFrame(); }; sc.onBefore = this._frameHook; },
    // COMMUNITY PLAN over the plan view: drawn in metres about the centre of the plants, and carried by the camera every frame
    cplanEl() { if (!this._cp) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.id = 'cmpcplan'; s.setAttribute('class', 'cplan'); s.setAttribute('aria-hidden', 'true'); this.ui.canvas.insertAdjacentElement('afterend', s); this._cp = s; } return this._cp; },
    cplanSet(plants, key) {
      const sc = this.ui.scene, z = sc.camera.zoom, zb = Math.round(Math.log2(Math.max(z, 0.5)) * 3), k = key + '|' + zb, el = this.cplanEl(); el.style.display = ''; this._cpPlants = plants; this._cpBase = key; this._cpZb = zb;
      if (k !== this._cpKey) { this._cpKey = k;
        if (!plants.length) { el.innerHTML = ''; this._cpO = null; el.dataset.groups = '0'; el.dataset.plants = '0'; }
        else { let ox = 0, oy = 0; for (const q of plants) { ox += q.x; oy += q.y; } ox /= plants.length; oy /= plants.length; const col = new Map(), nm = new Map();
          const local = plants.map((q) => { if (!col.has(q.plantId)) { const st = this.styleOf(q); col.set(q.plantId, st.color); nm.set(q.plantId, { latin: st.latin || q.name, common: st.common }); } return { ...q, x: q.x - ox, y: q.y - oy }; });
          const G = groupInstances(local), M = communityMarkup(G, { colorOf: (id) => col.get(id), nameOf: (id) => nm.get(id), uid: 'c4', fontM: 10.5 / z, labels: z >= 8, minGroup: 3 });
          el.innerHTML = `<defs>${M.defs}</defs><g data-cplan-g>${M.body}</g>`; this._cpO = [ox, oy]; el.dataset.groups = String(G.groups.length); el.dataset.plants = String(plants.length); } }
      this.cplanFrame();
    },
    cplanOff() { if (this._cp && this._cp.style.display !== 'none') { this._cp.style.display = 'none'; } this._cpPlants = null; },
    cplanFrame() {
      const el = this._cp, o = this._cpO; if (!el || el.style.display === 'none' || !o) return; const sc = this.ui.scene, z = sc.z0, a = sc.project(o[0], o[1], z), b = sc.project(o[0] + 1, o[1], z), c = sc.project(o[0], o[1] - 1, z), g = el.lastElementChild;
      if (g) g.setAttribute('transform', `matrix(${b[0] - a[0]} ${b[1] - a[1]} ${c[0] - a[0]} ${c[1] - a[1]} ${a[0]} ${a[1]})`);
      // the lettering stays upright whatever way the plan is turned
      const th = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 1800 / Math.PI) / 10; if (g && (th !== this._cpTh || g !== this._cpG)) { this._cpTh = th; this._cpG = g; for (const L of g.querySelectorAll('.cl')) { const t = L.querySelector('text'); if (t) L.setAttribute('transform', `rotate(${-th} ${t.getAttribute('x')} ${t.getAttribute('y')})`); } }
      // the lettering keeps its size on the screen: after a zoom the drawing is made again (not while the camera still moves)
      const zb = Math.round(Math.log2(Math.max(sc.camera.zoom, 0.5)) * 3); if (zb !== this._cpZb && this._cpPlants) { clearTimeout(this._cpT); this._cpT = setTimeout(() => { if (this.on && this._cpPlants) this.cplanSet(this._cpPlants, this._cpBase); }, 140); }
    },

    // ---------------------------------------------------------------- PAINT: the stroke
    brushBind() {
      if (this._brushBound) return; this._brushBound = true;
      window.addEventListener('pointerdown', (e) => this.strokeDown(e), true); window.addEventListener('pointermove', (e) => this.strokeMove(e), true);
      window.addEventListener('pointerup', (e) => this.strokeUp(e), true); window.addEventListener('pointercancel', (e) => this.strokeUp(e), true);
      window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.on && this.stroke) { e.stopPropagation(); this.strokeCancel(); } }, true);
      // two fingers became a pinch: the pass the first finger began ends where it is (the painted passes before it are kept)
      window.addEventListener('pi:gesturestart', () => { if (this._stroking) this.strokeUp({ pointerId: this._stroking.id }); });
    },
    canStroke() { return !!(this.on && this.P && !this.heldTrial() && this.tab === 'assign' && this.tool === 'place' && !this.single && this.kind === 'area_fill' && (this.paintMode || 'paint') === 'paint' && this.scope !== 'region' && !this.modal && !this.schedOpen && this.ui.S.view !== 'section' && !(this.refine && (this.refine.preview || this.refine.drawing)) && this.mix()); },
    gAt(e) { const r = this.ui.canvas.getBoundingClientRect(); return this.ui.scene.groundAt(e.clientX - r.left, e.clientY - r.top); },
    brushRing(g) { const on = !!g; if (!on && !this._ring) return; this._ring = on; const R = this.brushR || BRUSH.start; this.ui.scene.designLines('cmpBrush', on ? { rings: [ringOf(g.x, g.y, R, 40)], color: '#2f5931', width: 1.5, order: 19.9, lift: 0.22 } : null); },
    // the engine sets out the whole target, once: -> the stroke, or null where a stroke cannot start (the click path says why)
    strokeBegin(T) {
      const P = this.P, m = this.mix(), rd = this.readiness(m, 'area_fill'); if (!rd || rd.state !== 'validated_input') return null;
      const A = this.application('area_fill', m.id), spec = { mixId: m.id, kind: 'area_fill', seed: this.nextSeed(), createdBy: 'designer', ...(Object.keys(A.options).length ? { options: A.options } : {}), target: T.target };
      const t0 = performance.now(), pv = P.preview(spec, { overlap: 'reject' }); if (!pv.ok || !pv.result || !pv.result.ok || !pv.result.plants.length) return null;
      return (this.stroke = { spec, T, mixId: m.id, plants: pv.result.plants, hash: pv.result.hash, shown: new Set(), rev: P.rev, ms: Math.round(performance.now() - t0), passes: 0 });
    },
    strokeDown(e) {
      if (navTouch(e)) return;      // a pinch, or a finger while the Pencil paints: the view's, not the brush's
      if (e.button !== 0 || e.target !== this.ui.canvas || !this.canStroke()) return; const g = this.gAt(e); if (!g) return; const T = this.targetAt(g.x, g.y); if (!T) return; let S = this.stroke;
      if (S && S.T.key !== T.key) { this._strokeAt = performance.now(); this.toast(`${this.bedName(S.T.bedIds[0])} is being painted: complete it or cancel it first.`, 'warn'); return; }
      if (!S) { S = this.strokeBegin(T); if (!S) return; this.bedId = T.bedIds[0]; }
      S.passes++; this._stroking = { id: e.pointerId, last: [g.x, g.y] }; this.ui.scene.controls.enabled = false; this._hoverKey = ''; this.hover = null;
      this.strokeReveal(g.x, g.y, g.x, g.y); this.brushRing(g); this.strokeDraw(true);
    },
    strokeReveal(ax, ay, bx, by) { const S = this.stroke, R = this.brushR || BRUSH.start; let n = 0; for (const q of S.plants) { if (S.shown.has(q.id)) continue; if (segDist(q.x, q.y, ax, ay, bx, by) <= R + q.radiusM * 0.5) { S.shown.add(q.id); n++; } } return n; },
    strokeMove(e) {
      const K = this._stroking; if (!K) { if (this.on && this._brushBound && e.target === this.ui.canvas && !e.buttons && this.canStroke()) this.brushRing(this.gAt(e)); else if (this._ring) this.brushRing(null); return; }
      if (e.pointerId !== K.id || !this.stroke) return; const g = this.gAt(e); if (!g) return; const n = this.strokeReveal(K.last[0], K.last[1], g.x, g.y); K.last = [g.x, g.y]; this.brushRing(g); if (n) this.strokeDraw(false);
    },
    // the plants shown so far are drawn at most once a frame (in 3D the whole renderer is rebuilt: a little less often)
    strokeDraw(now) { const run = () => { this._sd = null; if (!this.on || !this.stroke) return; this.syncScene(); this.strokeNote(); }; if (now) { clearTimeout(this._sd); return run(); } if (this._sd) return; this._sd = setTimeout(run, this.ui.S.view === 'axo' ? 110 : 16); },
    strokeNote() { const S = this.stroke, el = this.$('#cmptrial'), c = el && el.querySelector('[data-cmp-strokecount]'); if (S && c) { c.textContent = `${S.shown.size} of ${S.plants.length} plants`; c.parentElement.dataset.shown = String(S.shown.size); const k = el.querySelector('[data-cmp-strokeleft]'); if (k) k.textContent = S.plants.length > S.shown.size ? ` · ${S.plants.length - S.shown.size} more` : ''; } else this.renderTrial(); },
    strokeUp(e) {
      const K = this._stroking; if (!K || e.pointerId !== K.id) return; this._stroking = null; this.ui.scene.controls.enabled = true; this._strokeAt = performance.now(); clearTimeout(this._sd); this._sd = null; const S = this.stroke; if (!S) return;
      if (S.shown.size >= S.plants.length) { this.strokeComplete(); return; } this.ui.refresh();
    },
    // KEEP: the same target, mix and seed go to the engine as a placement. Its hash is the hash of what was painted.
    strokeComplete() {
      const S = this.stroke; if (!S) return null; this.stroke = null; this._stroking = null; this.ui.scene.controls.enabled = true; this.brushRing(null);
      const res = this.paint({ mixId: S.mixId, kind: 'area_fill', target: S.T.target, seed: S.spec.seed, keepCamera: true }); this._strokeDone = res && res.result ? { hash: res.result.hash, same: res.result.hash === S.hash, plants: res.result.plants.length, shownBefore: S.shown.size, passes: S.passes, solveMs: S.ms } : null;
      if (res && res.result && S.hash && res.result.hash !== S.hash) this.toast('The bed was set out again when it was completed: something else had changed in between. What is drawn now is what is kept.', 'warn');
      return res;
    },
    strokeCancel(quiet = false) { if (!this.stroke) return; this.stroke = null; this._stroking = null; this._trailKey = ''; this.ui.scene.controls.enabled = true; this.brushRing(null); if (!quiet) this.toast('The painted preview was removed. Nothing was placed.'); this.ui.refresh(); },
    strokePlants() { const S = this.stroke; if (!S) return []; if (S.rev !== this.P.rev || this.mixId !== S.mixId || this.tool !== 'place') { this.stroke = null; return []; } return S.plants.filter((q) => S.shown.has(q.id)); },
    renderTrial() {
      const S = this.stroke; if (!S || (this.refine && this.refine.preview)) return renderTrial0.call(this);
      const el = this.$('#cmptrial'), m = this.mix(S.mixId), n = S.shown.size, N = S.plants.length; el.hidden = false; el.dataset.cmpTrial = 'stroke';
      el.innerHTML = `<span class="what" data-cmp-stroke data-shown="${n}" data-total="${N}"><b>${esc(short(m ? m.name : ''))}</b> on ${esc(this.bedName(S.T.bedIds[0]))} · <span data-cmp-strokecount>${n} of ${N} plants</span> shown · keep painting, or complete the bed · <i>nothing is in the design yet</i></span><button type="button" data-act="strokeCancel" data-cmp-strokecancel title="Takes the painted preview away. Nothing was placed; the other beds are as they were. Esc does the same.">Cancel</button><button type="button" class="primary" data-act="strokeComplete" data-cmp-strokecomplete title="Keeps the whole result the engine set out for this bed: the plants already shown stay exactly where they are, the rest appear.">Complete bed<span data-cmp-strokeleft>${N > n ? ` · ${N - n} more` : ''}</span></button>`;
    },
  });
}
