// Phase 04 · Composition · PAINT BY MIX. The interaction of the stage, and what it draws on the site.
//
//   pick up a mix (click its card)  ->  click a bed, and another, and another: each click places the real plants at once
//   or drag a mix from My Palette onto a bed: the real ground it would take is shown under the pointer, the drop places it
//
// There is no Apply step, no change of page and no camera move: the mix stays in hand, the view stays where it is.
// Three kinds of action are kept apart, so that none of them changes the design by accident:
//
//   PAINT     only on the Assign tab and only with a mix in hand: a CLICK on a bed (or a zone, or a drawn region, or the two
//             ends of a centreline). Without a mix in hand a click selects and nothing else.
//   INSPECT   the Planting tab: a click selects a bed or a plant. It never places anything.
//   NAVIGATE  a DRAG on the map moves the view, the wheel zooms. A drag is never a click (src/site/app.js), so it never paints.
//
// R3.1 · THE KIND IS IN THE HAND, NOT IN THE MIX. Area · Pattern · Row is the tool the designer holds (this.kind); any saved
// mix can be tried as any of the three, and the engine answers for that kind. What an older mix names as its arrangement is
// only the kind suggested when none was chosen by hand. Without a kind nothing is placed and the designer is asked.
//
// What needed a decision before still asks: ground another mix holds (Replace · Keep existing · Cancel), a trial with
// unconfirmed numbers, continuing past a plant that ran out. Every placement is the engine's (src/place): this file calls
// project.apply for the real thing and project.preview for what a centreline would give while it is drawn.
//
// ONE RESULT, TWO READINGS. Assign and Planting draw the same placement results. The DESIGN view is the default: the plants,
// in Phase 03's forms, at their real position and radius. Mix areas and Diagnostics are layers on request. The design view
// never fills a position the engine left empty; what is wrong is always named in a short summary on the map and in the
// inspector, and the Diagnostics layer shows where.
import { ARRANGEMENT_NAME, PlaceError, checkLine, areaMP, r4, targetPreview, fillReportOf, singleSpec, isSingle, REASONS } from '../place/index.js';
import { toMP, difference } from '../design/geomops.js';
import { plan as mixPlan } from '../mixui/forms.js';
import { PlantLayer } from './plants3d.js';
import { hasShare } from '../mix/shape.js';
import { MixError } from '../mix/util.js';
import { esc, f1, int, plural, ringOf, short, ANGLES, SEED0, OPEN_STATES, KINDS, KIND_WORD, KIND_TIP, legacyKind, idSig, kindWord } from './shared.js';
import { axisOf } from '../project/sites.js';

const ringsOf = (mp) => mp.flatMap((p) => p);
const READY_WORD = { stale: 'ready', concept: 'values to confirm', unsupported: 'cannot be placed', provisional: 'values to confirm', nokind: 'choose a kind', validated_input: 'ready' };
const SCOPE_WORD = { bed: 'the whole bed', zone: 'one zone', class: 'a class of zones', region: 'a local area you draw' };

const paint = {
  // ---------------------------------------------------------------- the mix in hand
  // The swatch of a mix is Phase 03's own plan swatch (src/mixui/forms.js): the same members, forms, colours and the same way
  // of setting them out (a carrying plant with others scattered in it, interleaved grasses, groups; an even grid; a line).
  // A sign for the mix, not a placement: no count and no position is read from it.
  swatch(m, cls = '') { const M = this.styles(m.id).scene; return (M ? mixPlan(M, { cls: 'swatch ' + cls }) : `<svg class="swatch ${cls}" viewBox="0 0 500 180"><rect x="10" y="7" width="480" height="166" rx="3" fill="#fafbf8" stroke="#dce2d7" stroke-width=".7"/></svg>`).replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" '); },
  nextSeed() { return SEED0 + this.P.plan.seq; },
  pickUp(id) { const m = this.mix(id); if (!m) return; if (id !== this.mixId) this.app = { spacing: '', layout: null, order: false }; this.mixId = id; this.kind = this.kindWhen(m); if (this.kind === 'row' && this.scope !== 'bed') this.scope = 'bed'; this.resetDraft(); this.plantId = null; this.moving = false; this.refine = null; this.trim = null; this.cand = null; this._clip = null; this._hoverKey = ''; this.hover = null; this.schedOpen = false; this.tool = 'place'; this.ui.layerSel = null; if (this.ui.S.view === 'section') { this.ui.S.view = 'plan'; this.ui.applyAll(); return; } this.ui.refresh(); },
  putDown() { this.mixId = null; this.single = false; if (this.tool === 'place') this.tool = 'select'; if (!this.kindUser) this.kind = null; this.resetDraft(); this.cand = null; this._clip = null; this._hoverKey = ''; this.hover = null; this.ui.refresh(); },

  // ---------------------------------------------------------------- real ground under the pointer
  // the ground a click or a drop at (x, y) names for the paint target that is set: the bed there, its zone, or the class of that zone
  targetAt(x, y, scope = this.scope) {
    const P = this.P, b = this.ui.ws.bedAt(x, y); if (!b) return null; let target = { kind: 'bed', bedId: b.bedId };
    if (scope === 'zone' || scope === 'class') { const f = P.E.fragAt(x, y), z = f && f.bedId === b.bedId ? P.out.zones.find((q) => q.zoneId === `${b.bedId}/${f.classKey}` && q.geometry) : null; if (z) target = scope === 'zone' ? { kind: 'zone', zoneId: z.zoneId } : { kind: 'classGroup', classKey: z.classKey }; }
    return this.targetOf(target);
  },
  // the geometry of a target, read from the Spatial Design output (never drawn by hand). byBed: its ground in each bed
  targetOf(target) {
    const key = JSON.stringify(target), ck = key + '|' + this.P.rev; this._tc = this._tc || new Map(); if (this._tc.has(ck)) return this._tc.get(ck); let v = null;
    try { const T = targetPreview(this.P.out, target), byBed = new Map(); if (target.kind === 'classGroup') { for (const z of this.P.out.zones) if (z.classKey === target.classKey && z.geometry) byBed.set(z.bedId, [...(byBed.get(z.bedId) || []), ...toMP(z.geometry)]); } else byBed.set(T.bedIds[0], T.mp);
      v = { target, key, mp: T.mp, areaM2: T.areaM2, bedIds: T.bedIds, byBed, parts: T.parts }; } catch (e) { if (!(e instanceof PlaceError)) throw e; }
    if (this._tc.size > 60) this._tc.clear(); this._tc.set(ck, v); return v;
  },
  setHover(h) { const k = h ? h.key + (h.soft ? '~' : '') : ''; if (k === (this._hoverKey || '')) return; this._hoverKey = k; this.hover = h; this.ui.paint(); this.syncLines(); this.cursorState(); },
  cursorState() { const m = this.tab === 'assign' ? this.mix() : null, T = this.tool; this.ui.app.dataset.cmpcur = this.moving ? 'move' : T === 'trim' || (this.refine && this.refine.drawing) || (m && this.kind && (this.kind === 'row' || this.scope === 'region')) ? 'draw' : m && this.kind && this.hover && !this.hover.soft ? 'paint' : ''; this.ui.app.dataset.cmpbrush = m ? '1' : '0'; },
  // the pointer moves over the map with no button down (a pressed move is the camera's)
  onMove(e) {
    if (!this.on || !this.P || this.schedOpen || this.dragging || e.buttons) return;
    const ui = this.ui, r = ui.canvas.getBoundingClientRect(), g = ui.scene.groundAt(e.clientX - r.left, e.clientY - r.top), d = this.draft, m = this.tab === 'assign' ? this.mix() : null, pat = m ? this.kind : null, trimming = this.tool === 'trim' && this.trim && this.trim.pts.length > 0;
    const drawing = this.moving || trimming || (this.refine && this.refine.drawing) || (m && (d.line.length === 1 || d.region.length > 0));
    if (drawing) { this.cursor = g ? [g.x, g.y] : null; if (pat === 'row' && d.line.length === 1) this.candidate(); this.syncLines(); this.noteNow(); }
    if (!m || !pat || this.modal || this.heldTrial()) { this.setHover(null); return; }
    if (pat === 'row' || this.scope === 'region') { const b = g && !drawing ? ui.ws.bedAt(g.x, g.y) : null, T = b ? this.targetOf({ kind: 'bed', bedId: b.bedId }) : null; this.setHover(T ? { ...T, soft: true } : null); return; }
    this.setHover(g ? this.targetAt(g.x, g.y) : null);
  },
  // LINEAR · while the centreline is drawn: the plants the engine would set on it, at their positions (a preview; nothing is kept)
  candidate() {
    const d = this.draft, c = this.cursor, b = this.bed(), m = this.mix(); this.cand = null; if (!c || !b || !m || d.line.length !== 1) return; const line = [d.line[0], [r4(c[0]), r4(c[1])]]; if (Math.hypot(line[1][0] - line[0][0], line[1][1] - line[0][1]) < 0.05) return;
    const chk = checkLine(toMP(b.geometry), line); if (!chk.ok) { this.cand = { ok: false, note: 'The line must stay inside one connected part of the bed.' }; return; }
    const A = this.application('row'), pv = this.P.preview({ mixId: m.id, kind: 'row', seed: this.nextSeed(), line: { bedId: b.bedId, coordinates: line }, ...(Object.keys(A.options).length ? { options: A.options } : {}) });
    this.cand = pv.ok && pv.result.ok ? { ok: true, plants: pv.result.plants, gaps: pv.result.row ? pv.result.row.gaps : [], lengthM: chk.lengthM } : { ok: pv.ok, blocked: pv.ok, lengthM: chk.lengthM, note: pv.ok ? `${f1(chk.lengthM)} m line · this mix cannot be placed yet: its parameters are incomplete or not confirmed.` : pv.message };
  },
  // DRAWN REGION · what of the drawing lies inside a bed (the bed it covers most): this, and nothing else, would be planted
  regionClip() {
    const d = this.draft, pts = d.region.concat(this.cursor ? [this.cursor] : []); if (pts.length < 3) return null; const geometry = { type: 'Polygon', coordinates: [[...pts, pts[0]].map((q) => [r4(q[0]), r4(q[1])])] }; let best = null;
    for (const b of this.P.out.beds) { try { const T = targetPreview(this.P.out, { kind: 'region', bedId: b.bedId, geometry }); if (!best || T.areaM2 > best.areaM2) best = { ...T, bedId: b.bedId, target: { kind: 'region', bedId: b.bedId, geometry } }; } catch (e) { if (!(e instanceof PlaceError)) throw e; } }
    return best;
  },
  closeRegion() { this.cursor = null; const C = this.regionClip(); if (!C) { this.toast(this.draft.region.length < 3 ? 'A region needs at least three corners.' : 'This region touches no bed: nothing is planted outside a bed.', 'warn'); return; } this.paint({ target: C.target }); },

  // ---------------------------------------------------------------- a click on the map while assigning
  pickAssign(x, y, b) {
    const P = this.P, ui = this.ui, m = this.mix(), d = this.draft;
    if (!m) { if (b) { this.bedId = b.bedId; this.asgId = P.at(x, y)[0] || (P.inBed(b.bedId)[0] || {}).id || null; ui.refresh(); } return true; }      // no mix in hand: a click only selects
    const pattern = this.kind; if (!pattern) { this.toast(`${short(m.name)} has no arrangement yet: choose Area, Row or Pattern for it in Customize.`, 'warn'); if (b) this.bedId = b.bedId; ui.refresh(); return true; }
    if (pattern === 'row') { if (ui.S.view !== 'plan') { this.toast('Draw a centreline in Plan view.', 'warn'); return true; }
      if (d.line.length !== 1) { if (!b) { this.toast('Not on a bed: click the start of the line inside a bed. Nothing was placed.', 'warn'); return true; } this.bedId = b.bedId; this.asgId = null; d.line = [[r4(x), r4(y)]]; this.cand = null; this._hoverKey = ''; this.hover = null; ui.refresh(); return true; }
      const line = [d.line[0], [r4(x), r4(y)]], bed = this.bed(), chk = bed ? checkLine(toMP(bed.geometry), line) : { ok: false }; if (!chk.ok) { this.toast('The centreline must stay inside one connected part of the bed. Click its end inside that part, or press Esc.', 'warn'); return true; }
      this.paint({ line: { bedId: bed.bedId, coordinates: line } }); return true; }
    if (this.scope === 'region') { if (ui.S.view !== 'plan') { this.toast('Draw a region in Plan view.', 'warn'); return true; } const r = d.region; if (r.length >= 3 && Math.hypot(r[0][0] - x, r[0][1] - y) * ui.scene.camera.zoom < 10) { this.closeRegion(); return true; } r.push([r4(x), r4(y)]); this._hoverKey = ''; this.hover = null; ui.refresh(); return true; }
    const T = this.targetAt(x, y); if (!T) { this.toast(`Not on a bed: click inside a bed to place ${short(m.name)}. Nothing was placed.`, 'warn'); return true; }      // not on a bed: nothing is planted outside a bed, and nothing changes
    this.paint({ target: T.target, ...(pattern === 'points' && d.pickOrigin ? { origin: [x, y] } : {}) }); return true;
  },
  // PLACE the mix in hand on real ground, now, AS THE KIND IN HAND. req: { target } | { line }, optionally { mixId, kind, origin }.
  // The kind, and what this placement states beyond the mix (a grid, an order), go to the engine with the application; the
  // mix is not changed. Without a kind nothing is placed: none is assumed.
  paint(req, overlap = 'reject') {
    const P = this.P, m = this.mix(req.mixId || this.mixId); if (!m) return null; const pattern = req.kind || this.kind, nm = short(m.name);
    if (!KINDS.includes(pattern)) { this.toast(`${nm} has no arrangement yet: choose Area, Row or Pattern for it in Customize.`, 'warn'); this.ui.refresh(); return null; }
    // VALUES STILL OPEN for this kind: nothing is saved without plants. The mix is checked again if the design moved on since
    // (that changes nothing in it); what is left is settled in one step with the values on the screen (readiness.js · settle).
    if (!req.settled) { const rk = req.single ? 'single' : pattern; let rd = this.readiness(m, rk); if (rd && rd.state === 'stale') { try { this.s.revalidate(m.id); this.ui.mix.save(); this.sync(); } catch (e) { if (!(e instanceof MixError)) throw e; } rd = this.readiness(this.mix(m.id), rk); }
      if (rd && rd.state === 'unsupported') { this.toast(`${nm} cannot be placed as ${KIND_WORD[pattern]}: ${(rd.blockers || [])[0] || 'the engine has no way to set it out'}`, 'warn'); this.ui.refresh(); return null; }
      if (rd && rd.state !== 'validated_input') { this._hoverKey = ''; this.hover = null; return this.settleDialog(m.id, null, { req: { ...req, mixId: m.id }, overlap, kind: pattern }); } }
    // ONE PLANT where the designer clicked (Individual planting): the engine's own pattern on one supplied point. It takes the
    // ground of its stem from a fill that is there (that fill makes room, its other plants stay) and is refused, with the
    // reason, where the plant cannot stand; nothing is kept of a click that places nothing.
    if (req.single) { const S = req.single, sp = singleSpec({ mixId: m.id, memberId: S.memberId, bedId: S.bedId, x: S.x, y: S.y, seed: req.seed ?? this.nextSeed() }), who = short(this.memberName(m.id, S.memberId) || nm); let pv = req.committed || null;
      if (!pv) { try { pv = P.previewApply(sp, { overlap: 'replace' }); } catch (e) { if (!(e instanceof PlaceError)) throw e; this.toast(e.code === 'OCCUPIED' ? 'A plant set by hand already stands here. Move or delete it first.' : e.message, 'warn'); this.ui.refresh(); return null; } }
      if (!pv.ok) { this.toast(pv.code === 'OCCUPIED' ? 'A plant set by hand already stands here. Move or delete it first. Nothing was placed.' : `${pv.message || 'This position did not pass the checks'}. Nothing was placed.`, 'warn'); this.ui.refresh(); return null; }
      const r1 = pv.result, got = r1 && r1.ok ? r1.plants.length : 0;
      if (!got) { const u = r1 && r1.points && r1.points.unfilled[0]; this.toast(`${who} cannot stand here: ${u ? String(REASONS[u.reason] || u.reason).toLowerCase() : ((r1 && r1.reasons && r1.reasons[0]) || 'the brush cannot be placed as it is now')}. Nothing was placed.`, 'warn'); this.ui.refresh(); return null; }
      if (!req.committed && (pv.others.length || (pv.replaced || []).some((x) => x.removed))) return this.holdTrial({ req: { ...req, mixId: m.id, kind: 'points', seed: sp.seed }, overlap: 'replace', spec: sp, pv });
      let res = null; try { res = P.commitApply(pv); } catch (e) { if (!(e instanceof PlaceError)) throw e; this.toast(e.message, 'warn'); this.ui.refresh(); return null; }
      this.save(); this.pending = null; this.asgId = res.assignment.id; this.bedId = res.assignment.bedIds[0]; this.plantId = null; this._hoverKey = ''; this.hover = null; this.painted = (this.painted || 0) + 1;
      const q = res.result.plants[0]; this.toast(`${who} placed${q && q.fit === 'unknown' ? ' · its fit to this ground is not known (a site value is missing)' : ''}. The brush stays in hand: click again for another, or Select to move it.`); this.ui.refresh(); return res; }
    const A = this.application(pattern, m.id), spec = { mixId: m.id, kind: pattern, seed: req.seed ?? this.nextSeed(), createdBy: 'designer', ...(Object.keys(A.options).length || req.options ? { options: { ...A.options, ...(req.options || {}) } } : {}) };
    if (pattern === 'row') { if (!req.line) { this.toast(`${nm} as a Row: click the start and the end of its line inside a bed.`); return null; } spec.line = { bedId: req.line.bedId, coordinates: req.line.coordinates.map((q) => [r4(q[0]), r4(q[1])]) }; }
    else { if (!req.target) return null; spec.target = req.target; if (pattern === 'points') spec.grid = { angleDeg: r4(this.baseAngle() + this.draft.angle), ...(req.origin ? { origin: req.origin.map(r4) } : {}), ...A.grid };
      // the same mix already holds all of this ground: nothing is placed twice, and a mix is not replaced by itself
      if (overlap === 'reject') { const T = this.targetOf(req.target), mine = P.plan.list.filter((a) => a.pattern === pattern && a.mixId === m.id); if (T && mine.length) { let rest = T.mp; for (const a of mine) rest = difference(rest, a.region);
        if (areaMP(rest) < 1e-3) { const a = mine.find((x) => x.bedIds.some((id) => T.bedIds.includes(id))) || mine[0]; this.asgId = a.id; this.bedId = a.bedIds[0]; this.toast(`${nm} already holds this ground as ${KIND_WORD[pattern]}. To set it out again, select it and use Redistribute.`); this.ui.refresh(); return null; } } } }
    this.holdLayerLocks();
    // FINAL TARGETED FIX · F01: a row or a pattern is solved before the fills, so laying one down can take plants out of a fill that
    // is already set out and set that fill out again. It is run once as a trial (the same apply, on a copy): when it changes another
    // placement the trial is held and drawn for the designer to apply or discard; when it changes nothing else it is committed at
    // once from that same result, as before (one click, nothing solved twice).
    if (pattern !== 'area_fill' && !req.committed && !req.solved && typeof P.previewApply === 'function') { const pv = P.previewApply(spec, { overlap });
      if (pv.ok && (pv.others.length || (pv.replaced || []).length)) return this.holdTrial({ req: { ...req, mixId: m.id, kind: pattern, seed: spec.seed }, overlap, spec, pv });
      if (pv.ok) req = { ...req, committed: pv }; }
    // GATE B · UNIFIED PLACEMENT CONFIRMATION: an area fill that replaces or clips a placement already set out (Replace assignment)
    // is a trial first as well. Replace / Keep existing choose how the conflict is handled; they do not confirm the positions.
    if (pattern === 'area_fill' && overlap !== 'reject' && !req.committed && !req.solved && !req.partial && typeof P.previewApply === 'function') { const pv = P.previewApply(spec, { overlap });
      if (pv.ok && (pv.others.length || (pv.replaced || []).length)) return this.holdTrial({ req: { ...req, mixId: m.id, kind: pattern, seed: spec.seed }, overlap, spec, pv }); }
    // COMPLETION RERUN · P0·2: an area fill that ends early because a plant's recorded conditions do not fit the ground is decided
    // BEFORE it enters the design. The engine's result is held (drawn, not committed: totals, undo and exports do not see it) and
    // the designer chooses: Keep partial, Continue with the others (previewed first), Replace a plant here, Decide later, or
    // Discard (nothing was committed, so the design is exactly as it was).
    if (pattern === 'area_fill' && !req.partial && !req.committed) { let pv = req.solved && req.solved.rev === P.rev ? req.solved.pv : null; if (!pv) { try { pv = P.preview(spec, { overlap }); } catch { pv = null; } }
      const r0 = pv && pv.ok && pv.result; if (r0 && r0.ok && r0.stopped && r0.stopped.policy === 'stop') { const w = r0.stopped.why || {}; if ((w.environment || 0) >= Math.max(w.edge || 0, w.neighbour || 0)) return this.holdPartial({ req: { ...req, mixId: m.id, kind: pattern, seed: spec.seed, solved: { pv, rev: P.rev } }, overlap, spec, pv }); } }
    let res = null; try { res = req.committed ? P.commitApply(req.committed) : req.solved && typeof P.applySolved === 'function' ? P.applySolved(spec, req.solved.pv, { overlap, baseRev: req.solved.rev }) : P.apply(spec, { overlap }); }
    catch (e) { if (!(e instanceof PlaceError)) throw e;
      if (e.code === 'OVERLAP') { const w = e.detail.with.map((x) => P.plan.get(x.id)).filter(Boolean); this.pending = { ...req, mixId: m.id }; this._hoverKey = ''; this.hover = null;
        return this.ask('Replace this assignment?', `<p class="minor">${esc(w.map((a) => a.mixName).join(', '))} ${w.length === 1 ? 'is' : 'are'} already assigned to this ground (${f1(e.detail.with.reduce((s, x) => s + x.sharedM2, 0))} m² shared). Replace it there, or keep it and give ${esc(m.name)} only the free ground. The bed boundary and the saved mixes stay unchanged.</p>`, [{ label: 'Keep existing', act: 'applyAs', data: { overlap: 'keep_existing' } }, { label: 'Replace assignment', act: 'applyAs', data: { overlap: 'replace' }, primary: true }]); }
      this.toast(e.message, 'warn'); this.ui.refresh(); return null; }
    // an engine that does not take the kind from the placement would have set the mix out as its own arrangement: not what was asked
    if (res.assignment.pattern !== pattern) { P.undo(); P.redoStack.length = 0; this.toast(`This build of the placement engine cannot set ${nm} out as ${KIND_WORD[pattern]}. Nothing was placed.`, 'warn'); this.ui.refresh(); return null; }
    this.save(); this.pending = null; const id = res.assignment.id, st = P.stateOf(id), r = res.result; this.asgId = id; this.bedId = res.assignment.bedIds[0]; this.plantId = null; this.cand = null; this._clip = null; this.cursor = null; this._hoverKey = ''; this.hover = null;
    this.resetDraft(); this.painted = (this.painted || 0) + 1;      // the mix stays in hand and so does the paint target
    // R3.2 · seen from the whole site, the bed just planted is brought close: its plants and its open positions can be read and picked
    /* Phase 04-05: the canvas is continuous, a placement does not move the camera */
    for (const n of res.notes || []) if (n.kind === 'resettled') this.toast(n.note, 'warn');
    if (req.trial && st.state === 'provisional') { this.trialYes(id); return res; }      // asked for as a trial (readiness.js · settleTrial)
    if ((st.state === 'placed' || st.state === 'trial' || st.state === 'empty') && r && r.ok && r.stopped && r.stopped.policy === 'stop') { const who = this.memberName(m.id, r.stopped.memberId) || 'one plant', w = r.stopped.why || {}, env = (w.environment || 0) >= Math.max(w.edge || 0, w.neighbour || 0);
      // a plant whose recorded conditions do not fit the ground ends the fill early: said as a warning. A plant that simply finds
      // no room left is the ordinary end of a fill: said once, plainly, with the count.
      if (req.partial) { /* decided before it entered the design (holdPartial): the caller says what was done */ }
      else if (env) this.partialDialog(id, who, st.plants || 0);      // overnight P0·2: a fill that ended early asks at once, it is not a quiet success
      else this.toast(`${nm} as ${KIND_WORD[pattern]}: ${plural(st.plants || 0, 'plant')} placed. The fill ended when ${who}, due next, found no room left.`, 'info'); }
    else if (st.state === 'placed' || st.state === 'trial') { const empty = r && r.ok ? (r.points ? r.points.unfilled.length : r.row ? r.row.gaps.length : 0) : 0; this.toast(`${nm} placed as ${KIND_WORD[pattern]} · ${plural(st.plants, 'plant')}${empty ? ` · ${plural(empty, pattern === 'row' ? 'position' : 'point')} left empty` : ''}`, empty ? 'warn' : 'info'); }
    else if (st.state === 'blocked') this.toast(`${nm} is assigned here, and no plant was placed: placement parameters are missing. Review them in the inspector.`, 'warn');
    else if (st.state === 'provisional') this.toast(`${nm} is assigned here as ${KIND_WORD[pattern]}, and no plant was placed: some values are proposed or derived, not stated. Place it as a trial, or state them, in the inspector.`, 'warn');
    else if (st.state === 'empty') this.toast(`${nm} is assigned here, and no plant could be placed. The reasons are in the inspector.`, 'warn');
    this.ui.refresh(); return res;
  },

  // ---------------------------------------------------------------- dragging a mix from My Palette onto the map
  dragDown(e) { const card = e.target.closest && e.target.closest('[data-cmp-mix]'); if (!card || e.button !== 0 || e.target.closest('[data-act="mixInfo"]') || !this.on) return; this._drag = { id: card.dataset.cmpMix, x0: e.clientX, y0: e.clientY, on: false, ghost: null }; },
  dragMove(e) {
    const D = this._drag; if (!D) return;
    if (!D.on) { if (Math.hypot(e.clientX - D.x0, e.clientY - D.y0) < 6) return; const m = this.mix(D.id); if (!m || this.modal || this.heldTrial() || (this.refine && this.refine.preview)) { this._drag = null; return; } D.on = true; this.dragging = true; D.ghost = document.createElement('div'); D.ghost.className = 'cx dragghost'; D.ghost.innerHTML = `${this.swatch(m)}<strong>${esc(short(m.name))}</strong><small></small>`; document.body.append(D.ghost); this.ui.app.dataset.cmpdrag = '1'; const sel = window.getSelection && window.getSelection(); if (sel && sel.removeAllRanges) sel.removeAllRanges(); }
    e.preventDefault(); D.ghost.style.left = e.clientX + 'px'; D.ghost.style.top = e.clientY + 'px';
    const T = this.dropTarget(e, D.id); D.ghost.dataset.ok = T ? '1' : '0'; D.ghost.lastChild.textContent = T ? (T.row ? 'Drop, then draw its line' : `${this.dropWord(T)} · ${f1(T.areaM2)} m²${this.kindWhen(this.mix(D.id)) ? ' · ' + KIND_WORD[this.kindWhen(this.mix(D.id))] : ' · choose a kind'}`) : 'Drop on a planting bed'; this.setHover(T ? (T.row ? { ...T, soft: true } : T) : null);
  },
  dropWord(T) { return T.target.kind === 'bed' ? short(this.bedName(T.bedIds[0])) : T.target.kind === 'zone' ? 'Zone of ' + short(this.bedName(T.bedIds[0])) : `Class in ${plural(T.bedIds.length, 'bed')}`; },
  // the real ground under a dragged mix: a bed (or the zone / class the paint target is set to); a linear mix names its bed
  dropTarget(e, id) {
    const ui = this.ui, r = ui.canvas.getBoundingClientRect(), m = this.mix(id); if (!m || this.tab === 'schedule' || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    const el = document.elementFromPoint(e.clientX, e.clientY); if (el && el !== ui.canvas && el.closest && (el.closest('.cx') || el.closest('#cmpleft'))) return null;      // over a panel of the page, not over the plan
    const g = ui.scene.groundAt(e.clientX - r.left, e.clientY - r.top); if (!g) return null; const row = this.kindWhen(m) === 'row', T = this.targetAt(g.x, g.y, row || this.scope === 'region' ? 'bed' : this.scope); return T ? { ...T, row, x: g.x, y: g.y } : null;
  },
  dragUp(e) {
    const D = this._drag; this._drag = null; if (!D || !D.on) return; this.dragging = false; D.ghost.remove(); this.ui.app.dataset.cmpdrag = '0'; this._dragEnd = performance.now(); const T = e.type === 'pointercancel' ? null : this.dropTarget(e, D.id); this._hoverKey = ''; this.hover = null;
    if (!T) { this.ui.paint(); this.syncLines(); return; }
    const m = this.mix(D.id); if (D.id !== this.mixId) this.app = { spacing: '', layout: null, order: false }; this.mixId = D.id; this.kind = this.kindWhen(m); this.plantId = null; this.moving = false; this.refine = null; this.trim = null; this.resetDraft(); this.schedOpen = false; this.tool = 'place'; this.ui.layerSel = null;      // the dropped mix is the mix in hand; the plan and the camera stay as they are
    if (!this.kind) { this.bedId = T.bedIds[0]; this.toast(`Choose how ${short(m.name)} is placed: Area, Pattern or Row. Then click the bed.`, 'warn'); this.ui.refresh(); return; }
    if (T.row) { this.bedId = T.bedIds[0]; this.toast(`${short(m.name)} as a Row: click the start and the end of its line in the bed.`); this.ui.refresh(); return; }
    this.paint({ target: T.target, mixId: D.id });
  },

  // ---------------------------------------------------------------- counts by state, and what is wrong (always said, never hidden)
  // current: placed and counted · trial: placed with unconfirmed numbers, in no total · stale: the last result of an assignment
  // that is out of date, in no total · open: assigned, nothing placed
  tally() {
    const P = this.P, t = { current: 0, trial: 0, stale: 0, asg: { current: 0, trial: 0, stale: 0, open: 0 }, empty: 0, emptyBy: {}, unknown: 0, stopped: 0, under: 0, off: 0 };
    for (const a of P.plan.list) { const st = P.stateOf(a.id), r = P.result(a.id), k = st.state === 'placed' ? 'current' : st.state === 'trial' ? 'trial' : st.state === 'stale' ? 'stale' : 'open'; t.asg[k]++; if (k !== 'open') t[k] += st.plants || 0;
      if (r && r.ok && k !== 'stale') { const list = r.points ? r.points.unfilled : r.row ? r.row.gaps : []; t.empty += list.length; for (const u of list) t.emptyBy[u.reason] = (t.emptyBy[u.reason] || 0) + 1; t.unknown += r.plants.filter((q) => q.fit === 'unknown').length; const hb = this.heldBack(r); if (hb) { if (hb.endedEarly) t.stopped++; if (hb.underfilled) t.under++; if (hb.shares.off) t.off++; } } }
    return t;
  },
  // An area fill always ends when the plant that is due finds no room: that is its normal end and no fault. It is reported
  // only where the ENVIRONMENT kept that plant out (the engine's own count of refused positions), or where ground is left on
  // which no plant of the mix is known to fit.
  // how an area fill ended, as the project reports it (src/place/project.js · fillReportOf). null when there is nothing to say
  // a fill that ended short of its mix and still waits for the designer; decided = true: the ones the designer accepted as they ended
  heldBack(r, decided = false) { const F = fillReportOf(r); if (!F || F.normal) return null; const acc = !!(this.P && this.P.decisions.get(`${r.assignmentId}|fill`)); return decided === acc ? F : null; },
  // the report's sentences with the plant named as the page names it
  // PARTIAL RESULT (overnight P0·2). The fill ended early because the plant due next is known not to fit this ground. The plants
  // that stand are the engine's real answer; nothing is redistributed, replaced or filled without the designer. The four ways
  // on are the existing ones: Continue with the others (continueAsk: the shares move, said first), Replace it here (swapFill:
  // tried beside the design), Keep partial (fillAccept: recorded as a decision), Discard (Undo of this placement).
  // ---- the held partial result (completion rerun) -------------------------------------------------------------------------
  holdPartial(H) {
    const P = this.P, m = this.mix(H.req.mixId), r = H.pv.result, stop = r.stopped || {}; this.held = { ...H, rev: P.rev, shown: r.plants, cont: null }; this.stroke = null; this._hoverKey = ''; this.hover = null;
    const who = this.memberName(m.id, stop.memberId) || 'one plant', F = fillReportOf(r), L = F ? this.fillLines({ mixId: m.id }, F) : [], open = (r.area && r.area.unresolved && r.area.unresolved.openCentresByMember) || [], can = open.some((o) => o.m2 > 0.02 && o.memberId !== stop.memberId);
    const T = this.targetOf ? this.targetOf(H.spec.target) : null, where = T && T.bedIds ? this.bedName(T.bedIds[0]) : 'this ground';
    this.held.can = can; this.held.who = who;
    this.ask(`${short(m.name)} ended early on ${where}`, `<div data-cmp-partial="held" data-cmp-held="${r.plants.length}" data-cmp-hash="${esc(r.hash || '')}" data-cmp-seed="${H.spec.seed}"><p class="minor"><b>${plural(r.plants.length, 'plant')}</b> could be set out. <b>${esc(who)}</b> was due next and its recorded conditions do not fit this ground, so the fill stopped to keep the shares of the mix.</p>${L[0] ? `<p class="small">${esc(L[0])}</p>` : ''}${this.shareTable(m.id, r)}<p class="small" data-cmp-heldnote><b>Not in the design yet.</b> The plants on the plan are this result; nothing is committed until you choose.</p></div>`,
      [...(can ? [{ label: 'Continue with the others…', act: 'heldContinue' }] : []), { label: 'Replace it here…', act: 'heldReplace' }, { label: 'Decide later', act: 'heldLater' }, { label: 'Keep partial', act: 'heldKeep', primary: true }], { cancel: 'Discard', wide: true, side: true });
    this.ui.refresh(); return { held: true, plants: r.plants.length, hash: r.hash };
  },
  shareTable(mixId, r, r2 = null) { const pc = (v) => (v === null || v === undefined ? '–' : Math.round(v * 100) + ' %'), by = (r.counts && r.counts.byMember) || [], by2 = r2 ? new Map(((r2.counts && r2.counts.byMember) || []).map((c) => [c.memberId, c])) : null;
    const rows = by.map((c) => { const c2 = by2 ? by2.get(c.memberId) || { count: 0, achievedCountShare: 0 } : null; return `<tr><td>${esc(this.memberName(mixId, c.memberId) || c.name || c.memberId)}</td><td class="num">${c.count}</td><td class="num">${pc(c.achievedCountShare)}</td>${c2 ? `<td class="num"><b>${c2.count}</b></td><td class="num"><b>${pc(c2.achievedCountShare)}</b></td>` : ''}<td class="num">${pc(c.targetCountShare)}</td></tr>`; }).join('');
    return rows ? `<table class="ptable" data-cmp-sharetable><thead><tr><th>Plant</th><th class="num">${r2 ? 'Now' : 'Placed'}</th><th class="num">Share</th>${r2 ? '<th class="num">Continued</th><th class="num">Share</th>' : ''}<th class="num">Mix asks</th></tr></thead><tbody>${rows}</tbody>${r2 ? `<tfoot><tr><td>Total</td><td class="num">${r.plants.length}</td><td></td><td class="num"><b>${r2.plants.length}</b></td><td></td><td></td></tr></tfoot>` : ''}</table>` : ''; },
  heldOk() { const H = this.held; if (!H || H.rev !== this.P.rev) { const tr = this.heldTrial(); this.held = null; if (!tr) this.closeModal(); this.toast('The design changed in the meantime: set the bed out again.', 'warn'); this.ui.refresh(); return null; } return H; },
  // FINAL TARGETED FIX · F01/F08: every plant a trial changes -> { added, removed, moved, touched (assignment ids) }. A trial of an
  // edit (previewReplace) gives its own plants placed anew / taken out and those of the placements it settles; a trial of a NEW
  // placement (previewApply, whole = true) gives all of its plants as placed anew.
  trialDiff(pv, whole = false) { const O = whole ? this.heldRows(pv) : pv.others || [], own = whole ? { added: (pv.result && pv.result.ok ? pv.result.plants : []), removed: [] } : { added: pv.added || [], removed: pv.removed || [] };
    return { added: [...own.added, ...O.flatMap((o) => o.addedPlants || [])], removed: [...own.removed, ...O.flatMap((o) => o.removedPlants || [])], moved: O.flatMap((o) => o.movedPlants || []), touched: new Set([whole ? pv.assignment.id : pv.id, ...O.map((o) => o.assignmentId)]) }; },
  // a NEW placement that would change placements already set out (a row or a pattern laid over a fill) is not committed on the
  // click: its trial, kept whole by the engine, is drawn on the plan and the designer applies or discards it. Apply commits exactly
  // what is drawn (project.js · commitApply); Discard leaves the design as it was. Nothing is committed in between.
  // GATE B · UNIFIED TRIAL: the trial is a working state, not a dialog. The plan stays free (pan, zoom, Fit, Original / Trial); the
  // bar above the plan says what is drawn, the Inspector what changes, with the one Apply / Discard. Nothing else is changed until
  // the trial is applied or discarded (compose.js · run, pick). The camera is brought to the plants that change, beside the Inspector.
  heldTrial() { return !!(this.held && this.held.kind === 'trial'); },
  // every placement a trial of a new placement changes: those it replaces wholly (all their plants taken out) and those it settles
  heldRows(pv) { const P = this.P, gone = (pv.replaced || []).filter((x) => x.removed).map((x) => { const a = P.plan.get(x.id), r = P.result(x.id), qs = r && r.ok ? r.plants : [];
      return { assignmentId: x.id, mix: a ? a.mixName : x.id, name: a ? `${a.mixName} · ${P.targetLabel(a)}` : x.id, takenOut: qs.length, placedAnew: 0, before: qs.length, after: 0, cleared: true, removedPlants: qs, addedPlants: [], movedPlants: [] }; });
    return [...gone, ...(pv.others || [])]; },
  holdTrial(H) {
    const P = this.P; this.held = { ...H, kind: 'trial', rev: P.rev }; this.resetDraft(); this.stroke = null; this._hoverKey = ''; this.hover = null; this.cand = null; this.cursor = null; this.trialView = 'trial'; this.pop = null; this.moveNote = null; this.setHover(null);
    const pv = H.pv, r = pv.result, O = this.heldRows(pv); this.ui.refresh();
    return { held: true, trial: true, plants: r && r.ok ? r.plants.length : 0, others: O.map((o) => ({ assignmentId: o.assignmentId, takenOut: o.takenOut, placedAnew: o.placedAnew, cleared: !!o.cleared })) };
  },
  // the camera on every plant the trial changes (a new placement held, or an edit / replacement of placed plants), in the part of the window the Inspector and the bars leave free
  trialPv() { return this.held && this.held.kind === 'trial' ? this.held.pv : this.refine && this.refine.preview && this.refine.preview.ok ? this.refine.preview : null; },
  heldFocus(animate = true) { const tp = this.trialPv(); if (!tp || !this.on) return false; const D = this.heldTrial() ? this.trialDiff(tp, true) : this.trialDiff(tp), sc = this.ui.scene, qs = [...D.added, ...D.removed, ...D.moved]; if (!qs.length) return false;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of qs) { x0 = Math.min(x0, q.x - q.radiusM); y0 = Math.min(y0, q.y - q.radiusM); x1 = Math.max(x1, q.x + q.radiusM); y1 = Math.max(y1, q.y + q.radiusM); }
    const m = Math.max(1.5, 0.08 * Math.max(x1 - x0, y1 - y0)), pts = [[x0 - m, y0 - m], [x1 + m, y0 - m], [x1 + m, y1 + m], [x0 - m, y1 + m]].map(([x, y]) => [x, y, sc.zAt(x, y)]); this.place(); sc.resize(); this.fitTo(pts, animate, 44); return true; },
  heldPanel() {
    const H = this.held, P = this.P, pv = H.pv, r = pv.result, n = r && r.ok ? r.plants.length : 0, m = this.mix(H.req.mixId), a = pv.assignment, O = this.heldRows(pv), kw = kindWord(a) || 'a placement', where = short(this.bedName(a.bedIds[0]));
    const len = a.line ? ` on ${f1(Math.hypot(...[0, 1].map((k) => a.line.coordinates[1][k] - a.line.coordinates[0][k])))} m` : '', cleared = O.filter((o) => o.cleared), out = O.reduce((s, o) => s + o.takenOut, 0), anew = O.reduce((s, o) => s + o.placedAnew, 0);
    const rows = `<tr data-cmp-trialnew="${esc(a.id)}"><td><b>${esc(short(m ? m.name : a.mixName))}</b> <span class="small">new</span></td><td class="num">–</td><td class="num">${n}</td><td class="num">0 → <b>${n}</b></td></tr>` + O.map((o) => `<tr data-cmp-trialother="${esc(o.assignmentId)}" ${o.cleared ? 'data-cmp-cleared' : ''}><td>${esc(o.name)}${o.cleared ? ' <span class="small">replaced</span>' : ''}</td><td class="num">${o.takenOut}</td><td class="num">${o.placedAnew}</td><td class="num">${o.before} → <b>${o.after}</b></td></tr>`).join('');
    const said = cleared.length ? `It replaces ${esc(cleared.map((o) => short(o.mix)).join(', '))} on this ground: ${cleared.length === 1 ? 'its' : 'their'} plants are taken out.` : 'Where they stand, plants already set out are taken out and their fill is set out again around them; every other plant stays where it is.';
    return `<div class="section refine" data-cmp-refinepanel="new" data-cmp-newtrial="${esc(a.id)}" data-cmp-held="${n}" data-ok="1"><h3>${esc(short(m ? m.name : a.mixName))} as ${kw}</h3><div class="eyebrow">Trial · not applied</div><p class="minor"><b>${plural(n, 'plant')}</b>${len} in ${esc(where)}. ${said}</p>
<div class="refkey"><div data-cmp-ref="added"><i class="rk add"></i><b>${n + anew}</b><span class="small">Placed anew</span></div><div data-cmp-ref="removed"><i class="rk gone"></i><b>${out}</b><span class="small">Taken out</span></div><div data-cmp-ref="placements"><b>${O.length}</b><span class="small">${O.length === 1 ? 'Placement' : 'Placements'} changed</span></div></div>
<table class="ptable" data-cmp-trialtable><thead><tr><th>Placement</th><th class="num">Out</th><th class="num">Anew</th><th class="num">Plants</th></tr></thead><tbody>${rows}</tbody></table>
${r && r.ok && r.stopped && r.stopped.policy === 'stop' && ((w) => (w.environment || 0) >= Math.max(w.edge || 0, w.neighbour || 0))(r.stopped.why || {}) ? `<p class="small warn" data-cmp-heldstop>The fill ends early: ${esc(this.memberName(a.mixId, r.stopped.memberId) || 'one plant')} was due next and its recorded conditions do not fit this ground. After Apply it is listed to review (keep it partial, continue with the others, or replace that plant).</p>` : ''}<p class="small" data-cmp-heldnote>On the plan: green rings are placed anew, red crossed rings are taken out; Original shows the design as it is. Apply commits exactly these positions, as one step of Undo. The plan can be moved, zoomed and fitted meanwhile; other changes wait until the trial is applied or discarded.</p>
<div class="inline"><button class="primary" data-act="heldApply" data-cmp-heldapply>Apply</button><button data-act="heldDiscard" data-cmp-helddiscard>Discard</button></div></div>`;
  },
  heldOriginal() { if (!this.heldTrial()) return; this.trialView = this.trialView === 'original' ? 'trial' : 'original'; this.ui.refresh(); },
  heldApply() { const H = this.heldOk(); if (!H || H.kind !== 'trial') return null; this.held = null; this.trialView = 'trial'; return this.paint({ ...H.req, committed: H.pv }, H.overlap); },
  heldDiscard() { const H = this.held; this.held = null; this.trialView = 'trial'; if (H && H.kind !== 'trial') this.closeModal(); if (H) this.toast('Discarded · nothing was changed in the design.'); this.ui.refresh(); },
  heldKeep(decide = true) { const H = this.heldOk(); if (!H) return null; this.held = null; this.closeModal(); const P = this.P, U0 = P.undoStack.length, mark = U0 ? P.undoStack[U0 - 1] : null; const res = this.paint({ ...H.req, partial: decide ? 'keep' : 'later' }, H.overlap); if (res && res.assignment && decide) { this.fillAccept(res.assignment.id);
      // X02: the placement and the decision to keep it partial are one step of the history: one Undo takes both back
      const U = P.undoStack, i = mark ? U.lastIndexOf(mark) : -1; if ((mark ? i >= 0 : true) && U.length - 1 - i === 2) { U.pop(); U[U.length - 1].label = 'keep a partial fill'; this.ui.refresh(); } } else if (res && res.assignment) this.toast(`${plural(res.result.plants.length, 'plant')} placed · ended early, listed to review and counted apart from a complete planting.`, 'warn'); return res; },
  // Continue with the others: the engine sets the same fill out again with the plant that ran out left behind; the result is
  // drawn in place of the held one and its shares are shown beside the first before anything is applied
  heldContinue() { const H = this.heldOk(); if (!H) return; let pv = null; const spec2 = { ...H.spec, options: { ...(H.spec.options || {}), onExhausted: 'continue' } }; try { pv = this.P.preview(spec2, { overlap: H.overlap }); } catch { pv = null; }
    if (!pv || !pv.ok || !pv.result || !pv.result.ok) { this.toast('The other plants could not be set out further here.', 'warn'); return; }
    const m = this.mix(H.req.mixId), r = H.pv.result, r2 = pv.result; H.cont = { spec: spec2, pv }; H.shown = r2.plants; this.ui.refresh();
    this.ask('Continue with the other plants?', `<div data-cmp-partial="continue" data-cmp-before="${r.plants.length}" data-cmp-after="${r2.plants.length}"><p class="minor">Previewed, not applied: <b>${r2.plants.length}</b> plants instead of ${r.plants.length} (+${r2.plants.length - r.plants.length}). ${esc(H.who)} stays where it fits; the others take the ground still open, so the shares move away from what the mix asks.</p>${this.shareTable(m.id, r, r2)}<p class="small">The plan shows the continued result. Apply puts it in the design; Back returns to the first result.</p></div>`,
      [{ label: '← Back', act: 'heldReturn' }, { label: 'Apply continued', act: 'heldContinueApply', primary: true }], { cancel: 'Discard', wide: true, side: true }); },
  heldReturn() { const H = this.heldOk(); if (!H) return; const pv = H.pv; this.held = null; return this.holdPartial({ req: H.req, overlap: H.overlap, spec: H.spec, pv }); },
  heldContinueApply() { const H = this.heldOk(); if (!H || !H.cont) return null; this.held = null; this.closeModal(); const A = this.application('area_fill', H.req.mixId), cur = A.options || {};
    // the placement states the option itself (the mix is not changed): the application carries onExhausted for this one placement
    const res = this.paint({ ...H.req, partial: 'continue', solved: { pv: H.cont.pv, rev: this.P.rev }, options: { ...cur, onExhausted: 'continue' } }, H.overlap);
    if (res && res.assignment) { const a = this.P.plan.get(res.assignment.id); if (a && !(a.options && a.options.onExhausted === 'continue')) { try { this.P.setOptions(a.id, { onExhausted: 'continue' }, 'continue past the plant that ran out'); } catch { /* the result already holds the continued plants */ } } this.toast(`${plural(res.result.plants.length, 'plant')} placed · the other plants went on, the shares moved (Undo takes it back).`); }
    return res; },
  // Replace: the held result enters the design so a plant can be swapped on its real ground (shared Database, its role and
  // the conditions there), as a trial beside it; Discard of that trial, then Undo, return the design to before
  heldReplace() { const H = this.heldOk(); if (!H) return; const member = (H.pv.result.stopped && H.pv.result.stopped.memberId) || ''; const res = this.heldKeep(false); if (res && res.assignment) this.run('swapFill', { id: res.assignment.id, member }); },
  partialDialog(id, who, n) {
    const P = this.P, a = P.plan.get(id), r = P.result(id); if (!a || !r) return; const F = P.fillReport(id), L = F ? this.fillLines(a, F) : [], open = (r.area && r.area.unresolved && r.area.unresolved.openCentresByMember) || [], can = open.some((o) => o.m2 > 0.02 && o.memberId !== (r.stopped && r.stopped.memberId));
    const by = (r.counts && r.counts.byMember) || [], pc = (v) => (v === null || v === undefined ? '–' : Math.round(v * 100) + ' %'), rows = by.map((c) => `<tr><td>${esc(this.memberName(a.mixId, c.memberId) || c.name || c.memberId)}</td><td class="num">${c.count}</td><td class="num">${pc(c.achievedCountShare)}</td><td class="num">${pc(c.targetCountShare)}</td></tr>`).join('');
    this.ask(`${short(a.mixName)} ended early on ${this.P.targetLabel(a)}`, `<div data-cmp-partial="${a.id}"><p class="minor">${plural(n, 'plant')} stand. <b>${esc(who)}</b> was due next and its recorded conditions do not fit this ground, so the fill stopped to keep the shares of the mix.</p>${L[0] ? `<p class="small">${esc(L[0])}</p>` : ''}${rows ? `<table class="ptable"><thead><tr><th>Plant</th><th class="num">Placed</th><th class="num">Share</th><th class="num">Mix asks</th></tr></thead><tbody>${rows}</tbody></table>` : ''}<p class="small">Until you decide, it is listed as to review and counted apart from a complete planting.</p></div>`,
      [...(can ? [{ label: 'Continue with the others…', act: 'continueAsk', data: { id } }] : []), { label: 'Replace it here…', act: 'swapFill', data: { id, member: (r.stopped && r.stopped.memberId) || '' } }, { label: 'Discard', act: 'partialDiscard', data: { id } }, { label: 'Keep partial', act: 'fillAccept', data: { id }, primary: true }], { cancel: 'Decide later', wide: true });
  },
  fillLines(a, F) { const nm = F.stoppedAt && F.stoppedAt.memberId ? this.memberName(a.mixId, F.stoppedAt.memberId) : null, sw = (t) => (nm && F.stoppedAt.name ? t.split(F.stoppedAt.name).join(nm) : t); return F.lines.map((t) => { for (const b of F.shares.byMember) { const k = this.memberName(a.mixId, b.memberId); if (k && b.name) t = t.split(b.name).join(k); } return sw(t); }); },
  tallyHtml(t = this.tally()) { return [`<span data-cmp-current="${t.current}"><b>${int(t.current)}</b> current</span>`, t.trial || t.asg.trial ? `<span class="trialc" data-cmp-trialn="${t.trial}"><b>${int(t.trial)}</b> trial</span>` : '', t.stale || t.asg.stale ? `<span class="stalec" data-cmp-stalen="${t.stale}"><b>${int(t.stale)}</b> out of date</span>` : '', t.asg.open ? `<span class="openc" data-cmp-openn="${t.asg.open}"><b>${t.asg.open}</b> not placed</span>` : ''].filter(Boolean).join('<i>·</i>'); },
  // the short summary of what is not as the mixes ask, for the map (the Diagnostics layer shows where)
  issueParts(t = this.tally()) { const env = t.emptyBy.environment || 0, edge = t.emptyBy.edge || 0, rest = t.empty - env - edge; return [env ? `${int(env)} environment conflict${env === 1 ? '' : 's'}` : '', edge ? `${int(edge)} edge restriction${edge === 1 ? '' : 's'}` : '', rest ? `${plural(rest, 'empty position')}` : '', t.asg.open ? `${plural(t.asg.open, 'assignment')} not placed` : '', t.asg.stale ? `${int(t.asg.stale)} out of date` : '', t.stopped ? `${plural(t.stopped, 'fill')} ended early: conditions` : '', t.under ? `${plural(t.under, 'fill')} clearly underfilled` : '', t.off ? `${plural(t.off, 'fill')} off the mix proportions` : '', t.unknown ? `${int(t.unknown)} fit unknown` : ''].filter(Boolean); },
  // one assignment's own short summary
  asgIssues(a) { const r = this.P.result(a.id); if (!r || !r.ok) return ''; const list = r.points ? r.points.unfilled : r.row ? r.row.gaps : [], u = r.plants.filter((q) => q.fit === 'unknown').length; return [list.length ? `${plural(list.length, a.pattern === 'row' ? 'position' : 'point')} left empty` : '', (() => { const hb = this.heldBack(r); return hb ? this.fillLines(a, hb).join(' ') : ''; })(), u ? `${u} fit unknown` : ''].filter(Boolean).join(' · '); },

  // ================================================================ drawing the page: the line of help, the summary, the view tools, the palette
  // one line that says what a click on the plan does now
  helpText() {
    const m = this.mix(this.mixId), nm = m ? short(m.name) : '', k = this.kind;
    if (this.moving) return 'Click a free position inside the bed for this plant. Esc cancels.';
    if (this.refine && this.refine.drawing) return 'Click the corners of the local area to place again, then Finish. Esc cancels.';
    if (this.tool === 'trim') return 'Exclude an area: click its corners inside the selected placement, then Finish. The bed is not changed. Esc cancels.';
    if (this.tool === 'place') {
      if (!this.mixes().length) return 'Save a mix in Planting Strategy to plant these beds.'; if (!m) return 'Pick a recipe in My Palette: it is the brush. Its arrangement comes with it.'; if (!k) return `${nm} has no arrangement yet: set Area, Row or Pattern for it in Customize.`;
      if (k === 'row') return `In hand: ${nm} as a Row. Click the start and the end of its line inside one bed. Dragging moves the plan.`;
      if (this.scope === 'region') return `In hand: ${nm} as ${KIND_WORD[k]}. Click the corners of a local area: what lies inside a bed is planted. The first corner or Enter closes it.`;
      if (k === 'area_fill' && (this.paintMode || 'paint') === 'paint') return this.stroke ? '' /* N05: the stroke bar beside the drawing says how far it is and how to finish */ : `Brush: ${nm} · Area. Drag over ${this.scope === 'zone' ? 'a zone' : this.scope === 'class' ? 'a zone of a class' : 'a bed'} to paint it: the engine sets the whole of it out first and the plants appear under the brush. Dragging outside a bed moves the plan.`;
      return `In hand: ${nm} as ${KIND_WORD[k]}. Click ${this.scope === 'zone' ? 'a zone of a bed' : this.scope === 'class' ? 'a zone: every zone of its class is planted' : 'a bed'} to plant it, then the next. Dragging moves the plan.`; }
    return this.level === 'site' ? 'Click a bed to look at it. Pick a mix in My Palette to plant.' : 'Click a plant or a bed to inspect it. With Select, a click places nothing.';
  },
  // the bed overlay when the design has no bed
  renderEmpty() {
    const P = this.P, empty = this.$('#cmpempty'), noBeds = !P.out.beds.length; empty.hidden = !noBeds; this.ui.app.dataset.cmpempty = noBeds ? '1' : '0';
    if (noBeds) empty.innerHTML = `<h2 data-cmp-nobeds>Draw a planting bed first</h2><p class="minor">Mixes are placed on planting beds. Beds are drawn in Spatial Planning; none is made here.</p><div class="actions"><button class="primary" data-act="stage" data-stage="spatial">Go to Spatial Planning</button><button data-act="demoAsk">Load demo design</button></div>`;
    this.noteNow(); this.renderSum();
  },
  // the line over the command bar: what a line, a region or a cut being drawn would give; else what a click does now
  noteNow() {
    const el = this.$('#cmplive'); if (!el) return; const v = this.ui.S.view, L = this.layer, d = this.draft, c = this.cand, C = this._clip, assign = this.tab === 'assign' && !!this.mix() && !!this.kind, T = this.trim; let t = '', kind = '';
    if (assign && d.line.length === 1) { t = !c ? 'Move to the end of the line.' : c.ok && c.plants ? `${plural(c.plants.length, 'plant')} on ${f1(c.lengthM)} m${c.gaps.length ? ` · ${plural(c.gaps.length, 'position')} left empty` : ''} · click to place` : c.note || ''; kind = c && (!c.ok || c.blocked) ? 'warn' : 'live'; }
    else if (assign && this.scope === 'region' && d.region.length) { t = C ? `${f1(C.areaM2)} m² inside ${short(this.bedName(C.bedId))} would be planted${C.clipped ? ` · ${f1(Math.max(0, C.drawnM2 - C.areaM2))} m² outside it is cut off` : ''}` : d.region.length + (this.cursor ? 1 : 0) >= 3 ? 'This region touches no bed.' : 'Click the next corner.'; kind = C ? 'live' : d.region.length >= 3 ? 'warn' : 'live'; }
    else if (this.tool === 'trim' && T && T.pts.length) { const n = T.pts.length + (this.cursor ? 1 : 0), cut = n >= 3 ? this.trimArea() : 0; t = n < 3 ? 'Click the next corner.' : cut > 0.005 ? `${f1(cut)} m² would be cut out of the placement · Finish or Enter` : 'This region does not touch the selected placement.'; kind = n >= 3 && cut <= 0.005 ? 'warn' : 'live'; }
    else if (v === 'axo' && L && L.flat && this.tool === 'select') { t = `Standing forms are at the recorded height. ${plural(L.flat, 'plant')} ${L.flat === 1 ? 'has' : 'have'} no recorded height: footprint only.`; kind = 'help'; }
    else { t = this.helpText(); kind = 'help'; }
    el.hidden = !t; el.textContent = t; el.dataset.kind = kind; el.dataset.cmpHelp = ''; el.dataset.cmpMode = this.tool === 'place' ? (this.mix() && this.kind ? 'paint' : 'select') : this.tool === 'select' ? 'inspect' : this.tool;
  },
  // WHAT IS NOT AS THE MIXES ASK, said at the scale that is looked at. The whole site: one line for the design (and a count
  // under each bed, afterRender). A bed: what is open in that bed. Plants: the same, with every position marked where it is.
  // It also opens the Diagnostics layer, which marks everything at any scale.
  renderSum() {
    const el = this.$('#cmpsum'); if (!el) return; const parts = this.issueParts(), on = this.show.diag, lv = this.level, b = lv !== 'site' ? this.bed() : null, local = b ? (this.bedIssues().get(b.bedId) || { parts: [] }).parts : null, stale = this.P ? this.waiting().length : 0; el.hidden = (!parts.length && !on && !stale) || this.ui.S.view === 'section';
    const text = local ? `${short(b.name || b.bedId)} · ${local.length ? local.slice(0, 3).join(' · ') : 'nothing to report here'}` : parts.length ? parts.slice(0, 4).join(' · ') : 'Nothing to report';
    const re = stale ? `<button class="restale" data-act="recheckAsk" data-cmp-stale title="Made against an earlier state of the design or of a mix. See them all and re-check them in one step.">${stale} to re-check</button>` : '';
    el.innerHTML = `${re}${parts.length || on ? `<button data-act="layer" data-layer="diag" data-cmp-sum data-level="${lv}" data-scope="${local ? 'bed' : 'site'}" aria-pressed="${on}" title="${on ? 'Back to the design view' : 'Mark where: empty positions, edge restrictions, plants whose fit is unknown, internal lines'}"><span class="sumtext">${esc(text)}</span><span class="sumact">${on ? 'Hide diagnostics' : 'Show diagnostics'}</span></button>` : ''}`;
  },
  // view tools, beside the Layers: Plan · Axo, fit, zoom, and the two layers over the same result
  renderTools() {
    const v = this.ui.S.view;
    this.$('#cmptools').innerHTML = `<div class="seg" role="group" aria-label="Drawing view">${[['plan', 'Plan'], ['axo', 'Axo']].map(([k, n]) => `<button class="${v === k ? 'on' : ''}" aria-pressed="${v === k}" data-act="view" data-view="${k}" data-cmp-view="${k}">${n}</button>`).join('')}</div><button data-act="fit" class="${!this.focusOn ? 'on' : ''}" data-cmp-fit title="The whole design">Fit all</button><button data-act="focus" class="${this.focusOn ? 'on' : ''}" data-cmp-focus ${this.bedId ? '' : 'disabled'} title="The selected bed, in the part of the plan no panel covers">Fit bed</button><span class="zoomrow"><button aria-label="Zoom in" data-act="zoom" data-k="1.35">+</button><button aria-label="Zoom out" data-act="zoom" data-k="0.7407">−</button></span><span class="toolsep" aria-hidden="true"></span><button data-act="layer" data-layer="areas" class="${this.show.areas ? 'on' : ''}" aria-pressed="${this.show.areas}" data-cmp-layer="areas" title="Which mix holds which ground">Mix areas</button><button data-act="layer" data-layer="diag" class="${this.show.diag ? 'on' : ''}" aria-pressed="${this.show.diag}" data-cmp-layer="diag" title="Empty positions, edge restrictions, unknown fit">Diagnostics</button><button data-act="context" class="${this.ui.S.context ? 'on' : ''}" aria-pressed="${!!this.ui.S.context}" data-cmp-context title="Buildings, paving, tree crowns and terrain lines at full strength again, and every bed alike. A view only.">Site context</button>`;
  },
  renderFoot() {
    const P = this.P, out = P.out, tot = out.beds.reduce((s, b) => s + b.areaM2, 0), t = this.tally(), diag = this.show.diag, hid = this._hiddenCount || 0;
    const legend = (diag ? '<span><i class="dot"></i>Recorded fit</span><span><i class="dot unknown"></i>Fit unknown</span><span><span class="cross">×</span> Could not be placed</span><span><i class="dot edge"></i>Edge</span>' : '<span><i class="dot plant"></i>Plant, at its radius</span>') + (t.asg.open || t.asg.stale ? '<span><i class="dot hatch"></i>Assigned · no current placement</span>' : '') + (this.show.areas ? '<span><i class="dot" style="background:#9fb98d"></i>Mix area</span>' : '') + (P.locks.size ? '<span><i class="dot lock"></i>Kept</span>' : '');
    this.$('#cmpfoot').innerHTML = `<span class="tallies" data-cmp-total>${this.tallyHtml(t)}</span><span class="small" data-cmp-beds>${plural(out.beds.length, 'bed')} · ${f1(tot)} m²${hid ? ` · <span data-cmp-hidden="${hid}">${plural(hid, 'plant')} hidden (display only)</span>` : ''}</span><div class="legend" data-cmp-legend="${diag ? 'diagnostic' : 'design'}">${legend}</div>`;
  },
  // ---------------------------------------------------------------- My Palette, compact, under the Layers: the mixes to place
  // A card says nothing about HOW the mix is placed: that is the tool in hand. It names the kind that would be used now and
  // what the engine answers for it; a mix that suggests none says so.
  renderPalette() {
    const all = this.mixes(), ms = all.filter((x) => !this.isLocal(x.id)), locals = all.filter((x) => this.isLocal(x.id)), placing = this.tool === 'place', el = this.$('#cmppal'), top = el.querySelector('.mixlist') ? el.querySelector('.mixlist').scrollTop : 0;
    el.innerHTML = `<div class="palhead"><h2>My Palette</h2><span class="small" data-cmp-saved>${plural(ms.length, 'saved mix', 'saved mixes')}</span><button class="link" data-act="paletteInfo" data-cmp-manage title="Every mix, and how it stands for Area, Pattern and Row">Manage</button></div>
<div class="mixlist" data-cmp-cards data-cmp-operations="${ms.length ? KINDS.join(' ') : ''}">${((card) => ms.map(card).join('') + (locals.length ? `<details class="pallocal" data-cmp-locals="${locals.length}" ${this._localsOpen || locals.some((x) => x.id === this.mixId) ? 'open' : ''}><summary title="Made in Composition for one placement: a plant replaced or values changed there. My Palette keeps the mixes above as they are.">${plural(locals.length, 'local version')} · changed in Composition</summary>${locals.map(card).join('')}</details>` : ''))((x) => { const on = x.id === this.mixId, k = on && this.kind ? this.kind : this.kindWhen(x), rd = this.readiness(x, k), sug = legacyKind(x); return `<div class="mixcard mini ${on ? 'on' : ''}" role="button" tabindex="0" data-act="mix" data-id="${x.id}" data-cmp-mix="${x.id}" data-pattern="${sug || ''}" data-kind="${k || ''}" data-ready="${rd.state}" aria-pressed="${!!(on && placing)}" aria-label="${on && placing ? 'In hand' : 'Pick up'}: ${esc(x.name)}" title="${esc(x.name)} · click to pick it up, or drag it onto a bed">${this.swatch(x)}<div class="mm"><strong>${esc(this.isLocal(x.id) ? x.name.replace(/^.*? \(/, '(') : x.name)}</strong><small>${k ? `${KIND_WORD[k]} · <span class="${rd.state === 'validated_input' ? '' : 'rw'}">${READY_WORD[rd.state] || rd.state}</span>` : 'Area · Pattern · Row: choose'}</small></div>${this.isLocal(x.id) ? '' : `<button class="qe" data-act="quickEdit" data-id="${x.id}" data-cmp-quickedit aria-label="Quick Edit: ${esc(x.name)}" title="Spread, spacing, density and shares of this mix, here in Composition. With one of its placements selected: tried on that placement first.">Quick Edit</button>`}<button class="info" data-act="mixInfo" data-id="${x.id}" aria-label="About ${esc(x.name)}" title="About this mix">i</button></div>`; }) || `<div class="tray-empty" data-cmp-nomix><strong>No saved mix yet</strong><span class="minor">Mixes are made and saved in Planting Strategy. Composition places the ones you keep.</span><button class="primary" data-act="stage" data-stage="mix">Go to Planting Strategy</button></div>`}</div>`;
    const list = el.querySelector('.mixlist'); if (list) list.scrollTop = top;
  },


  // ---------------------------------------------------------------- the inspector
  // CONTEXTUAL: the mix in hand while placing; else what is selected (a plant, a layer, a placement, a bed); else the site
  renderInspector() { if (this.heldTrial()) { const el = this.$('#cmpinsp'), h = this.heldPanel(); if (el.dataset.cmpContext !== 'trial' || this._heldHtml !== h) { el.innerHTML = h; this._heldHtml = h; el.scrollTop = 0; } el.dataset.cmpContext = 'trial'; this._inspKey = 'held'; return; } this._heldHtml = null;
    const el = this.$('#cmpinsp'), top = el.scrollTop, L = this.ui.layerSel || null, I = this.tool === 'select' && !(this.issue && this.issue.quiet) ? this.issueNow() : null, key = [this.tool, this.plantId, this.replacing ? 'r' : '', this.edit ? 'e' + (this.edit.asgId || this.edit.mixId) : '', this.asgId, this.mixId, this.bedId, L, I ? 'i' + I.a.id + ':' + I.i : ''].join('|'), ctx = this.tool === 'place' ? 'placing' : I ? 'issue' : this.plantId ? 'plant' : L ? 'layer' : this.asgId && this.bedId ? 'placement' : this.bedId ? 'bed' : 'site';
    el.innerHTML = this.tool === 'place' ? this.inspAssign() : (this.tool === 'trim' ? this.inspTool() : '') + (this.edit ? this.editPanel() : this.swap && !this.swap.pop ? this.swapPanel() : I ? this.inspIssue(I) : this.plantId ? this.inspPlant() : L ? this.inspLayer(L) : this.inspPlanting()); el.dataset.cmpContext = ctx; el.scrollTop = key === this._inspKey ? top : 0; this._inspKey = key; },
  asgCard(a, { actions = true } = {}) {
    const st = this.state(a.id), r = this.P.result(a.id), word = { placed: plural(st.plants, 'plant') + ' placed', trial: `Trial · ${plural(st.plants, 'plant')}`, empty: 'No plant could be placed', blocked: 'Assigned · parameters needed', provisional: 'Assigned · numbers not confirmed', stale: `Out of date${st.plants ? ` · ${plural(st.plants, 'plant')} of the last result` : ''}`, unsolved: 'Assigned · not placed yet' }[st.state];
    const rdy = st.state === 'blocked' && (this.readiness(this.mix(a.mixId), a.pattern, a) || {}).ready, btn = rdy ? `<button class="btn-sm" data-act="recheck" data-id="${a.id}" data-cmp-placenow>Place now</button>` : st.state === 'blocked' ? `<button class="btn-sm" data-act="params" data-mix="${a.mixId}" data-id="${a.id}" data-cmp-review>Review parameters</button>` : st.state === 'provisional' ? `<button class="btn-sm" data-act="params" data-mix="${a.mixId}" data-id="${a.id}" data-cmp-review>Review · place as a trial…</button>` : st.state === 'stale' ? `<button class="btn-sm" data-act="recheck" data-id="${a.id}" data-cmp-recheck>Re-check and place again</button>` : '';
    const issues = ['placed', 'trial'].includes(st.state) ? this.asgIssues(a) : '';
    const early = !!(r && r.ok && r.stopped && r.stopped.policy === 'stop' && ['placed', 'trial'].includes(st.state));
    return `<div class="callout ${['blocked', 'provisional', 'stale', 'empty'].includes(st.state) ? 'warn' : ''}" data-cmp-asg="${a.id}" data-state="${st.state}"><strong>${esc(short(a.mixName))}</strong><p>${esc(this.P.targetLabel(a))} · ${word}</p>${issues ? `<p class="small" data-cmp-asgissues>${esc(issues)}</p>` : ''}${st.state === 'stale' ? `<p>${esc(this.staleWhy(st.reasons))}</p>` : ''}${actions ? `<div class="inline" style="margin-top:8px">${btn}${early ? `<button class="btn-sm" data-act="continueAsk" data-id="${a.id}" data-cmp-continue title="Place more of the other plants; the shares move and the result says by how much">Continue with the others…</button><button class="btn-sm" data-act="variantMix" data-mix="${a.mixId}" data-cmp-fixvariant title="A local variant of the mix without this plant, for this ground only">Replace it here…</button>` : ''}<button class="link danger" data-act="remove" data-id="${a.id}">Clear assignment</button></div>` : ''}${r && r.ok && r.trial ? '<span class="tag warn">TRIAL</span>' : ''}</div>`;
  },
  // PLACING · two things side by side and never mixed up: the mix in hand with the kind it is placed as (what a click
  // plants), and what is being looked at. The kind and what this placement states (a grid, an order) are set HERE, for the
  // placement; the mix is not changed by any of it.
  inspAssign() {
    const P = this.P, m = this.mix(), b = this.bed(), beds = P.out.beds, d = this.draft, chip = (act, v, n, on, extra = '') => `<button class="${on ? 'on' : ''}" aria-pressed="${!!on}" data-act="${act}" data-value="${v}" ${extra}>${n}</button>`; let s = '';
    if (!this.mixes().length) s += `<div class="section" data-cmp-brush=""><h2>No saved mix</h2><div class="eyebrow">Mix in hand</div><p class="minor">Save a mix in Planting Strategy to place it here.</p><button class="primary wide" data-act="stage" data-stage="mix">Go to Planting Strategy</button></div>`;
    else if (!m) s += `<div class="section" data-cmp-brush=""><h2>None</h2><div class="eyebrow">Mix in hand</div><p class="minor">Click a mix in My Palette to pick it up${this.kind ? ` (it will be placed as ${KIND_WORD[this.kind]})` : ''}, then click beds to plant them one after another. Or drag a mix straight onto a bed.</p></div>`;
    else { const k = this.kind, rd = this.readiness(m, k), many = m.members.filter(hasShare).length > 1, sug = legacyKind(m); let set = '';
      const kinds = `<p class="modeline" data-cmp-kindnow="${k || ''}" data-cmp-arr="${k || ''}">${k ? `Placed as <b>${KIND_WORD[k]}</b>${k === 'row' ? ' along a line you draw' : ` on <b>${SCOPE_WORD[this.scope]}</b>`}.` : ''} <span class="small">The arrangement comes with the recipe; where it goes is set in the toolbar.</span></p>`;
      if (!k) set = `<div class="callout warn" data-cmp-askkind><strong>Choose how it is placed</strong><p>Area, Pattern or Row. The kind belongs to this placement, not to the mix, and none is assumed.</p></div>`;
      else if (k === 'row') set = `<div class="callout" data-cmp-linehint>${d.line.length === 1 ? 'Now click the end of the line, inside the same connected part of the bed. The plants it would carry are shown as you move.' : 'Click the start and the end of the line inside one bed part. It may not cross a path or a hole. The spacing follows from the plants along the line.'}</div>${d.line.length ? '<button class="btn-sm" data-act="clearLine">Clear line</button>' : ''}`;
      else { set = '';
        if (this.scope === 'zone' || this.scope === 'class') set += `<p class="small">${this.scope === 'zone' ? 'The zone under the pointer is outlined before you click.' : 'Every zone of the class under the pointer, in all beds, is outlined before you click.'} The line of a zone is not a physical edge: a plant’s centre stays inside it, its crown may reach over.</p>`;
        if (this.scope === 'region') set += `<div class="callout" data-cmp-regionhint>${d.region.length ? `${plural(d.region.length, 'corner')} · the outlined part inside the bed is what gets planted. Click the first corner again, or Finish.` : 'Click the corners of the local area on the plan. It is cut to the bed, and you see the cut before it is planted.'}</div><div class="inline">${d.region.length >= 3 ? '<button class="btn-sm primary" data-act="closeRegion" data-cmp-closeregion>Finish and plant</button>' : ''}${d.region.length ? '<button class="btn-sm" data-act="clearRegion">Clear</button>' : ''}</div>`;
        if (k === 'points') { const g = rd.grid, stated = this.app.spacing !== '' && Number(this.app.spacing) > 0, src = !g ? 'none' : g.source === 'assignment' ? 'stated' : g.source === 'derived' ? 'derived' : 'mix';
          set += `<div class="metric"><span>Grid spacing</span><span class="numfield"><input type="number" inputmode="decimal" step="0.05" min="0.05" value="${esc(this.app.spacing)}" placeholder="${g && src !== 'stated' ? g.spacingM : ''}" data-change="gridSpacing" data-cmp-gridspacing aria-label="Grid spacing of this placement, in metres"> m</span></div><p class="small" data-cmp-gridsrc="${src}">${src === 'stated' ? `${g.spacingM} m ${esc(g.layout || '')} · stated for this placement.` : src === 'mix' ? `${g.spacingM} m ${esc(g.layout || '')} · the grid of the mix. A value typed here is used for this placement only.` : src === 'derived' ? `${g.spacingM} m ${esc(g.layout || '')} · derived from the plant sizes, not stated. <button class="link" data-act="gridUse" data-v="${g.spacingM}" data-layout="${esc(g.layout || '')}" data-cmp-griduse>State ${g.spacingM} m here</button>` : 'No grid: the mix states none and none can be derived while a plant has no radius. No default is used.'}</p><div class="metric col"><span>Lattice</span><div class="chips" data-cmp-layout>${['square', 'triangular'].map((v) => chip('gridLayout', v, v[0].toUpperCase() + v.slice(1), stated ? (this.app.layout || (g && g.layout) || 'square') === v : !!(g && g.layout === v), stated ? '' : 'disabled title="Set with a spacing stated here"')).join('')}</div></div><div class="metric col"><span>Direction</span><div class="chips" data-cmp-angle="${d.angle}">${ANGLES.map(([v, n]) => chip('angle', v, v === 0 ? axisOf(this.ui.model.siteInfo).word : n, d.angle === v)).join('')}</div></div><label class="switchline"><input type="checkbox" data-change="origin" data-cmp-origin ${d.pickOrigin ? 'checked' : ''}> Start the grid at the point I click</label>`; } }
      if (k && k !== 'area_fill' && many) { const o = rd.order, src = !o ? 'none' : o.source === 'assignment' ? 'stated' : o.source === 'derived' ? 'derived' : 'mix'; set += `<div class="metric"><span>Order of the plants</span><span class="chips"><button class="${this.app.order ? 'on' : ''}" aria-pressed="${this.app.order}" data-act="orderHere" data-cmp-orderhere title="Each plant as often as its share, spread evenly">By share, evenly</button></span></div><p class="small" data-cmp-ordersrc="${src}">${src === 'stated' ? 'Stated for this placement.' : src === 'derived' ? 'Derived (each plant as often as its share), not stated: press the button to state it here.' : src === 'mix' ? `The order of the mix${o.kind === 'explicit' ? ' (a repeating sequence)' : ' (by share)'}.` : ''}</p>`; }
      s += `<div class="section brush" data-cmp-brush="${m.id}"><h2 data-cmp-mixname title="${esc(m.name)}">${esc(short(m.name))}</h2><div class="eyebrow">Mix in hand</div><div class="swatchbox">${this.swatch(m, 'big')}</div>${kinds}${set}${k ? this.readyCallout(m, rd) : ''}<div class="inline links"><button class="link" data-act="mixInfo" data-id="${m.id}">About this mix</button><button class="link" data-act="brushDown" data-cmp-putdown>Put down</button></div></div>`; }
    if (!b) s += `<div class="section" data-cmp-inspect=""><div class="eyebrow">Looking at</div><p class="minor">${beds.length ? (m ? 'The bed you plant is shown here.' : 'Click a planting bed on the plan.') : 'This design has no planting bed yet.'}</p></div>`;
    else { const parts = toMP(b.geometry).length, here = P.inBed(b.bedId);
      s += `<div class="section" data-cmp-inspect="${b.bedId}"><h2 data-cmp-bed="${b.bedId}">${esc(b.name || b.bedId)}</h2><div class="eyebrow">Looking at</div><p class="minor">${f1(b.areaM2)} m² · ${plural(parts, 'connected part')}</p>${here.length ? here.map((a) => this.asgCard(a)).join('') : '<p class="minor" data-cmp-unassigned>Not planted yet.</p>'}</div>`; }
    const withPlants = new Set(P.plants({ current: true }).map((q) => q.bedId)), done = beds.filter((x) => withPlants.has(x.bedId)).length;      // a bed counts as planted when it holds current plants, not an out-of-date assignment
    s += `<div class="section"><div class="metric"><span>Planted beds</span><strong data-cmp-assigned>${done} / ${beds.length}</strong></div><div class="bar"><span style="width:${beds.length ? (done / beds.length) * 100 : 0}%;background:#a4bc96"></span></div><div class="tallies tcol" data-cmp-tally>${this.tallyHtml()}</div></div>`;
    return s;
  },


  // ================================================================ the site scene: ground, plants, lines
  paintKey() { const P = this.P, ov = this.ui.overview; return P ? [P.rev, this.show.areas, this._hoverKey || '', this.trialView, this.ui.S.view, ov ? ov.style : '', this._trailKey || ''].join('~') : 'x'; },
  // the ground of one bed: pale; the colour of a mix where the Mix areas layer is on; hatched where an assignment has no
  // current placement (always: that is not a diagnostic detail); a tint where the mix in hand would be planted
  paintBed(g, Pp, b, path, add) {
    const P = this.P; g.globalAlpha = 1; g.fillStyle = '#f4f7f0'; g.fill(path, 'evenodd'); if (!P) return; g.save(); g.clip(path, 'evenodd');
    // in the toned 3D drawing planted ground is ground, not paper: the plants stand on it as bodies, and what is not planted yet stays pale
    const ov = this.ui.overview, soil = this.ui.S.view === 'axo' && ov && ov.style === 'B';
    for (const a of P.plan.list) { if (a.pattern === 'row' || !a.bedIds.includes(b.bedId)) continue; const p = new Path2D(); add(p, a.region); const st = this.state(a.id).state;
      if (soil && !OPEN_STATES.includes(st)) { g.fillStyle = '#e6e2d0'; g.fill(p, 'evenodd'); }
      if (this.show.areas) { g.globalAlpha = 0.5; g.fillStyle = this.mixColor(a.mixId); g.fill(p, 'evenodd'); g.globalAlpha = 1; }
      if (OPEN_STATES.includes(st) || st === 'stale') { g.fillStyle = this._hatch(g); g.fill(p, 'evenodd'); } }
    const h = this.hover, mp = h && h.byBed ? h.byBed.get(b.bedId) : null; if (mp) { const p = new Path2D(); add(p, mp); g.globalAlpha = h.soft ? 0.09 : h.erase ? 0.22 : 0.3; g.fillStyle = h.erase ? '#b5553c' : '#496c40'; g.fill(p, 'evenodd'); g.globalAlpha = 1; }
    /* PAINT, while the engine sets the bed out: the way the brush went, at its width, inside the bed. The plants come up along it. */
    const S = this.stroke; if (S && !S.plants && S.path && S.path.length && S.T.bedIds.includes(b.bedId)) { const R = this.brushR || 1.5, o0 = Pp(0, 0), o1 = Pp(1, 0), k = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]); g.beginPath(); S.path.forEach(([x, y], i) => { const q = Pp(x, y); if (i) g.lineTo(q[0], q[1]); else { g.moveTo(q[0], q[1]); g.lineTo(q[0] + 0.01, q[1]); } }); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 2 * R * k; g.globalAlpha = 0.2; g.strokeStyle = '#6f8f62'; g.stroke(); g.globalAlpha = 1; }
    g.restore();
  },
  syncScene() {
    const P = this.P, ui = this.ui, sc = ui.scene; if (!this.layer) this.layer = new PlantLayer(sc);
    // ORIGINAL | TRIAL. A trial stands beside the design: the trial of a refinement is a preview the engine computed and the
    // project does not hold; a trial placement is held apart by the engine. "Original" draws the committed design alone.
    const orig = this.trialView === 'original', pvAll = this.refine && this.refine.preview && this.refine.preview.ok ? this.refine.preview : null, pv = orig ? null : pvAll, diag = this.show.diag, stale = new Set(P.stale().map((s) => s.id)), trials = orig ? new Set(P.trials()) : null;
    // FINAL TARGETED FIX · F01/F08: the trial draws EVERY plant it changes, in the placement edited and in the placements it settles
    // around it (taken out, placed anew, moved): the very positions Apply commits (project.js · previewReplace / previewApply).
    if (this.held && this.held.rev !== P.rev) this.held = null; const HT = this.held && this.held.kind === 'trial' ? this.held : null, D = pv ? this.trialDiff(pv) : HT && !orig ? this.trialDiff(HT.pv, true) : null;
    const gone = D ? new Set([...D.removed, ...D.moved].map((q) => q.id)) : null, fresh = D ? new Set(D.added.map((q) => q.id)) : null, touched = D ? D.touched : null;
    let plants = P.plants(); if (trials && trials.size) plants = plants.filter((q) => !trials.has(q.assignmentId)); if (D) plants = plants.filter((q) => !gone.has(q.id)).concat(D.added, D.moved);
    // a hidden layer is not drawn, in Plan and in Axo alike. Nothing else of it changes: its plants stay placed, counted and exported
    if (this.held && !HT && !pv) plants = plants.concat(this.held.shown || this.held.pv.result.plants);
    if (this.stroke && !pv) plants = plants.concat(this.strokePlants());      // PAINT: the plants of the engine's result that the brush has passed over
    const all = plants.length; plants = plants.filter((q) => !this.hiddenPlant(q)); this._hiddenCount = all - plants.length;
    // DESIGN: every placed plant alike. DIAGNOSTICS: a plant whose fit is unknown is flagged. A stale result is always faint;
    // in a refine preview the plants that stay are faint so that what is new and what goes can be read
    // R3.3 · the bed looked at leads: with one bed in focus, what is planted in the others steps back (drawing only)
    const fb = this.focusOn && this.bedId && this.tool !== 'place' && !ui.S.context ? this.bedId : null, inFocus = (q) => { const a = P.plan.get(q.assignmentId); return !a || a.bedIds.includes(fb); };
    this.layer.set(plants, (q) => { const st = this.styleOf(q); return { color: st.color, form: st.form, opacity: stale.has(q.assignmentId) ? 0.3 : D && touched.has(q.assignmentId) && !fresh.has(q.id) ? 0.34 : fb && !inFocus(q) ? 0.28 : 1, flag: diag && q.fit === 'unknown' }; }, { key: [P.rev, diag, pv ? pv.result.hash : HT && !orig ? 'held:' + HT.pv.result.hash : '', orig, this.layerKey(), [...stale].join(','), fb || '', this.stroke ? this.stroke.shown.size : '', this.live3dWanted()].join('|'), volumes: ui.S.view === 'axo' && !this.live3dWanted(), selectedId: this.plantId || null, footprints: diag });
    this.layer.show(true); this._plantsShown = plants; this.ui.app.dataset.cmpShownIds = idSig(plants); this.ui.app.dataset.cmpCommittedIds = idSig(P.plants({ current: true })); this.syncRep(plants); this.syncLines();
  },
  // everything drawn as lines on the ground (each before the crowns of the existing trees, order < 20)
  syncLines() {
    if (!this.on || !this.P || this.schedOpen) return; const P = this.P, sc = this.ui.scene, set = (k, spec) => sc.designLines('cmp' + k, spec), planting = this.tab === 'planting', b = this.bed(), a = this.asgId ? P.plan.get(this.asgId) : null, d = this.draft, m = !planting ? this.mix() : null, pat = m ? this.kind : null, diag = this.show.diag, h = this.hover, lv = this.level, orig = this.trialView === 'original';
    // what is looked at (thin): the assignment, else the bed. What the mix in hand would take (strong): the real target under the pointer
    const sel = a && a.pattern !== 'row' ? ringsOf(a.region) : b ? ringsOf(toMP(b.geometry)) : [];
    set('Sel', sel.length ? { rings: sel, color: '#4b7045', width: planting ? 2.3 : 1.4, order: 19, lift: 0.16 } : null);
    set('Hover', h ? { rings: ringsOf(h.mp), color: h.erase ? '#b5553c' : h.soft ? '#86a07c' : '#2f5931', width: h.soft ? 1.5 : 3.4, order: 19.86, lift: 0.2 } : null);
    const zb = m && pat !== 'row' && (this.scope === 'zone' || this.scope === 'class') ? (h ? h.bedIds : b ? [b.bedId] : []) : [], zr = zb.flatMap((id) => this.zonesOf(id).flatMap((z) => ringsOf(toMP(z.geometry)))); set('Zones', zr.length ? { rings: zr, color: '#8ea387', width: 0.9, dashed: true, dash: 0.5, gap: 0.35, order: 17, lift: 0.13 } : null);
    // the internal lines of assignments that hold only part of a bed: with the mix areas or the diagnostics
    const ir = this.show.areas || diag ? P.plan.list.filter((x) => x.pattern !== 'row' && x.target.kind !== 'bed').flatMap((x) => ringsOf(x.region)) : []; set('Asg', ir.length ? { rings: ir, color: '#7d9474', width: 1, dashed: true, dash: 0.7, gap: 0.4, order: 17, lift: 0.135 } : null);
    const rows = P.plan.list.filter((x) => x.pattern === 'row').map((x) => x.line.coordinates); set('Rows', rows.length ? { rings: rows, color: '#51774b', width: 1.1, dashed: true, dash: 0.55, gap: 0.4, order: 18, lift: 0.15 } : null);
    // being drawn: a centreline with the plants it would carry; a region as drawn (thin) and as cut to the bed (strong)
    const dr = [], bad = [], clip = [], cand = [], candGap = []; this._clip = null;
    if (m) { if (d.line.length === 1) { if (this.cursor) (this.cand && !this.cand.ok ? bad : dr).push([d.line[0], this.cursor]); dr.push(ringOf(d.line[0][0], d.line[0][1], 0.22, 14)); if (this.cand && this.cand.plants) { for (const q of this.cand.plants) cand.push(ringOf(q.x, q.y, q.radiusM, 22), ringOf(q.x, q.y, 0.05, 6)); for (const u of this.cand.gaps) { const k = 0.12; candGap.push([[u.x - k, u.y - k], [u.x + k, u.y + k]], [[u.x - k, u.y + k], [u.x + k, u.y - k]]); } } }
      if (this.scope === 'region' && d.region.length) { const pts = d.region.concat(this.cursor ? [this.cursor] : []); dr.push(pts.length >= 3 ? [...pts, pts[0]] : pts.slice()); for (const p of d.region) dr.push(ringOf(p[0], p[1], 0.16, 10)); const C = this.regionClip(); this._clip = C; if (C) clip.push(...ringsOf(C.mp)); } }
    const T = this.trim; if (this.tool === 'trim' && T && T.pts.length) { const pts = T.pts.concat(this.cursor ? [this.cursor] : []); bad.push(pts.length >= 3 ? [...pts, pts[0]] : pts.slice()); for (const p of T.pts) bad.push(ringOf(p[0], p[1], 0.16, 10)); }
    const R = this.refine, add = [], rem = []; if (R && planting) { if (R.drawing && R.pts.length) { dr.push(this.cursor ? [...R.pts, this.cursor] : R.pts.slice()); for (const p of R.pts) dr.push(ringOf(p[0], p[1], 0.16, 10)); } if (R.preview && R.preview.within && R.within) dr.push(...ringsOf(R.preview.within)); } const RD = R && R.preview && R.preview.ok && !orig ? this.trialDiff(R.preview) : this.held && this.held.kind === 'trial' && !orig ? this.trialDiff(this.held.pv, true) : null;
    if (RD) { for (const q of RD.added) add.push(ringOf(q.x, q.y, q.radiusM + 0.03, 20)); for (const q of RD.removed) { const k = q.radiusM * 0.55; rem.push(ringOf(q.x, q.y, q.radiusM, 20), [[q.x - k, q.y - k], [q.x + k, q.y + k]], [[q.x - k, q.y + k], [q.x + k, q.y - k]]); } if (this.held && this.held.kind === 'trial' && this.held.pv.assignment.line) dr.push(this.held.pv.assignment.line.coordinates); }
    set('Draft', dr.length ? { rings: dr.filter((r) => r.length > 1), color: '#2f5931', width: 1.4, dashed: this.scope === 'region' && !planting, dash: 0.3, gap: 0.2, order: 19.85, lift: 0.2 } : null);
    set('Bad', bad.length ? { rings: bad, color: '#b66a53', width: 1.6, dashed: true, dash: 0.3, gap: 0.2, order: 19.85, lift: 0.2 } : null);
    set('Clip', clip.length ? { rings: clip, color: '#2f5931', width: 3.4, order: 19.87, lift: 0.21 } : null);
    set('Cand', cand.length ? { rings: cand, color: '#2f5931', width: 1.5, order: 19.88, lift: 0.21 } : null); set('CandGap', candGap.length ? { rings: candGap, color: '#b66a53', width: 1.5, order: 19.88, lift: 0.21 } : null);
    // REFINE PREVIEW: placed anew (solid green ring) · taken out (red, dashed, crossed) · the rest stays, faint
    set('RefAdd', add.length ? { rings: add, color: '#2f7a3a', width: 2.1, order: 19.88, lift: 0.21 } : null); set('RefGone', rem.length ? { rings: rem, color: '#b5553c', width: 1.3, dashed: true, dash: 0.14, gap: 0.09, order: 19.88, lift: 0.21 } : null);
    // DIAGNOSTICS: positions the engine left empty, by reason (a cross: the plant cannot stand there; a ring: the edge)
    // WHERE: with the Diagnostics layer, everywhere. Without it the marks follow the scale: none over the whole site (the
    // beds carry a count), those of the bed that is looked at from a bed on, all of them among single plants. A mark is always
    // a position the engine reported; none is drawn from anything else.
    // FINAL · every position the engine left empty is an X that can be clicked, the same size on the screen at every zoom; a
    // gap kept by decision is a quiet ring. An area fill that ended short has no position, so it gets no mark.
    const kx = Math.max(0.12, 6.5 / (sc.camera.zoom || 1)); this._markZoom = Math.round(Math.log2(sc.camera.zoom || 1) * 4);
    const IS = this.issueNow(), marked = diag || lv === 'plant' ? P.plan.list : lv === 'bed' && b ? P.inBed(b.bedId) : IS ? [IS.a] : [], cross = [], edge = []; for (const x of marked) { const r = P.result(x.id); if (!r || !r.ok) continue; const list = r.points ? r.points.unfilled : r.row ? r.row.gaps : []; for (const u of list) { if (P.gapDecision(x.id, u)) edge.push(ringOf(u.x, u.y, kx * 0.8, 14)); else cross.push([[u.x - kx, u.y - kx], [u.x + kx, u.y + kx]], [[u.x - kx, u.y + kx], [u.x + kx, u.y - kx]]); } }
    this._marks = { cross: cross.length / 2, edge: edge.length, scope: diag ? 'all' : lv === 'plant' ? 'all' : lv === 'bed' && b ? 'bed' : 'none' };
    set('Cross', cross.length ? { rings: cross, color: '#b5553c', width: 2, order: 19.7, lift: 0.17, rev: 'c' + P.rev + cross.length + 'z' + this._markZoom } : null); set('Edge', edge.length ? { rings: edge, color: '#8d9d87', width: 1.3, order: 19.7, lift: 0.17, rev: 'e' + P.rev + edge.length + 'z' + this._markZoom } : null);
    // the reported position that is looked at: one strong ring, and the plant that was due there as a faint crown
    set('Issue', IS ? { rings: [ringOf(IS.u.x, IS.u.y, 0.3, 24), ...(IS.radiusM ? [ringOf(IS.u.x, IS.u.y, IS.radiusM, 28)] : [])], color: '#b5553c', width: 2.4, order: 19.9, lift: 0.22, rev: 'I' + P.rev + IS.a.id + IS.i } : null);
    // kept plants and the selected plant (Planting)
    // a selected functional layer: every plant of it, ringed (a hidden one stays hidden)
    const LS = this.ui.layerSel || null, lr = LS && planting ? this.layerPlants(LS).filter((q) => !this.hiddenPlant(q)).map((q) => ringOf(q.x, q.y, q.radiusM + 0.04, 16)) : []; set('Layer', lr.length ? { rings: lr, color: '#2f5931', width: 1.2, order: 19.82, lift: 0.19, rev: 'L' + P.rev + LS + lr.length } : null);
    const kept = planting ? P.plants().filter((q) => q.locked && q.id !== this.plantId && !this.hiddenPlant(q)).map((q) => ringOf(q.x, q.y, q.radiusM + 0.05, 20)) : []; set('Kept', kept.length ? { rings: kept, color: '#7b8c63', width: 1.2, dashed: true, dash: 0.16, gap: 0.1, order: 19.8, lift: 0.19, rev: 'k' + P.rev + kept.length } : null);
    const f = planting && this.plantId ? P.find(this.plantId) : null, pr = []; if (f) { pr.push(ringOf(f.q.x, f.q.y, f.q.radiusM + 0.07, 28)); for (const id of this.picked()) { const o = id !== f.q.id ? P.find(id) : null; if (o) pr.push(ringOf(o.q.x, o.q.y, o.q.radiusM + 0.07, 28)); } if (this.moving && this.cursor) { const c = P.checkMove(f.q.id, this.cursor[0], this.cursor[1]); this._moveOk = c.ok; pr.push(ringOf(this.cursor[0], this.cursor[1], f.q.radiusM, 24)); } }
    // MOVE (final refinement): where the plant stands is one mark (dashed, its own colour), where it would go is another (the ring at the
    // pointer, green or red), and a line ties the two, so the eye can follow from the origin to the target.
    const mv = this.moving && f ? { from: [ringOf(f.q.x, f.q.y, f.q.radiusM + 0.07, 28)], to: this.cursor ? [ringOf(this.cursor[0], this.cursor[1], f.q.radiusM, 24)] : [], tie: this.cursor ? [[[f.q.x, f.q.y], [this.cursor[0], this.cursor[1]]]] : [], no: this.moveNote ? [ringOf(this.moveNote.x, this.moveNote.y, f.q.radiusM, 24)] : [] } : null;
    // the crowns over an Under Trees placement, on request (C4): the edge above the plants, a ring at each plant under a crown
    { const ca = this.show.crowns && planting && a && this.underTreesNamed(a) ? a : null, R = ca ? this.crownRead(P.plants().filter((q) => q.assignmentId === ca.id)) : null;
      // the edge is drawn where it runs over the ground of this placement only: outside it the crown says nothing about these plants
      const G = ca ? (ca.pattern !== 'row' && ca.region ? ringsOf(ca.region) : ca.bedIds.flatMap((id) => { const bb = this.bed(id); return bb ? ringsOf(toMP(bb.geometry)) : []; })) : [];
      const inside = (x, y) => { let c = false; for (const rg of G) for (let i = 0, j = rg.length - 1; i < rg.length; j = i++) { const xi = rg[i][0], yi = rg[i][1], xj = rg[j][0], yj = rg[j][1]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
      const edge = []; if (R) for (const t of R.near) { let run = []; for (const pt of ringOf(t.x, t.y, t.r, 96)) { if (inside(pt[0], pt[1])) run.push(pt); else { if (run.length > 1) edge.push(run); run = []; } } if (run.length > 1) edge.push(run); }
      set('Crowns', edge.length ? { rings: edge, color: '#2b4a5e', width: 2.2, dashed: true, dash: 0.42, gap: 0.2, order: 21.5, lift: 0.3 } : null);
      set('CrownIn', R && R.under.length ? { rings: R.under.map((q) => ringOf(q.x, q.y, Math.max(0.06, q.radiusM), 10)), color: '#4f7186', width: 0.9, order: 21.4, lift: 0.28 } : null); }
    if (mv) { set('Plant', mv.to.length ? { rings: mv.to, color: this._moveOk ? '#2f5931' : '#b66a53', width: 2.4, order: 19.9, lift: 0.21 } : null); set('MoveFrom', { rings: [...mv.from, ...mv.tie], color: '#4a5a48', width: 1.6, dashed: true, dash: 0.16, gap: 0.12, order: 19.8, lift: 0.21 }); set('MoveNo', mv.no.length ? { rings: mv.no, color: '#b66a53', width: 1.4, dashed: true, dash: 0.1, gap: 0.1, order: 19.7, lift: 0.21 } : null); }
    else { set('MoveFrom', null); set('MoveNo', null); set('Plant', pr.length ? { rings: pr, color: '#2f5931', width: 2, dashed: !!(f && f.q.locked), dash: 0.2, gap: 0.12, order: 19.9, lift: 0.21 } : null); }
  },
};
export function installPaint(C) { for (const [k, fn] of Object.entries(paint)) C.prototype[k] = fn; }
