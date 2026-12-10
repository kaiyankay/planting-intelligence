// Phase 03 · THE BRUSH RECIPE (Phase 03–05 integration, 2026-12-05).
//
// Phase 03 designs the brush, Phase 04 paints with it. A recipe is a saved mix together with HOW it is set out: Area, Row or
// Pattern, and the numbers that arrangement really uses (spread and spacing, shares, the order along a row, the grid of a
// pattern, the density of an area fill). The arrangement is written on the mix itself (placementRules.pattern, an edit like
// any other: trial, apply, undo, history); Composition reads it and no longer asks for it.
//
// This file adds to the Mix UI (src/mixui/mixui.js), without replacing anything there:
//   recipeOf(m)            what the recipe says and whether the engine can run it as it stands
//   sampleOf(m)            the Planting Sample: the recipe solved by the placement engine on a sample plot (src/community/sample.js)
//   sampleFigure(...)      that sample drawn as a Community Plan or an Individual Plan (the shared drawing of 04 and 05)
//   arrangementBar(m)      Area / Row / Pattern beside the Concept Plan, with the parameters that arrangement uses
//   plantsEntry()          the Plants entry: Database -> Customize, with no Discover, no method and no role forced on it
//   dbAdd / dbReplace      Add and Replace of Customize through the same Database
import { solveSample, previewRecipe } from '../community/sample.js';
import { plantingDrawing } from '../community/drawing.js';
import { canPlaceAs } from '../mix/placement.js';
import { MixError } from '../mix/util.js';
import { glyph, plan } from './forms.js';
import { habitOf } from '../plantgeo/species.js';
import { systemsOf, systemOf, systemSketch, SYSTEM_USE, SYSTEM_TITLE } from './r31.js';

export const ARR = [['area_fill', 'Area'], ['row', 'Row'], ['points', 'Pattern']];
export const ARR_NAME = { area_fill: 'Area', row: 'Row', points: 'Pattern' };
const ARR_TIP = { area_fill: 'Fills a bed, a zone or a drawn part of one. The plants are set by their shares, spread and spacing.', row: 'Plants set along a centreline drawn in Composition, at their spacing, in their order.', points: 'Plants set on the points of a grid. Origin and direction are chosen in Composition.' };
const KIND = { area_fill: 'area', row: 'row', points: 'pattern' };
export const DENSITY = [[1, 'As spaced'], [0.75, '¾'], [0.5, '½'], [0.25, '¼']];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = (v) => Math.round(v * 100) / 100, f1 = (v) => (Math.round(v * 10) / 10).toString();
const short = (n) => String(n || '').split(' · ')[0];
const html = (str) => { const d = document.createElement('div'); d.innerHTML = str; return d.firstChild; };
// the three ways in. None is "more AI" than another: they differ in what the designer brings first.
const ENTRIES = [['plants', 'Plants', 'Start with plants you know or want to explore.'], ['methods', 'Methods', 'Start with a way of organising a plant community.'], ['open', 'Open exploration', 'Start with an idea, a description or a reference.']];
// the three entry drawings, in the product's own linework: three plant forms (forms.js), the section of a method (r31.js), words beside a reference
const entryArt = (id) => (id === 'plants' ? `<svg viewBox="0 0 240 112" aria-hidden="true">${glyph({ f: 'Perennial', c: '#bd98ab' }, 52, 100, 64, 80, 1)}${glyph({ f: 'Grass', c: '#899c6b' }, 122, 100, 68, 86, 2)}${glyph({ f: 'Fern', c: '#79936b' }, 192, 100, 72, 62, 3)}<path d="M14 101H226" stroke="#a6afa0" stroke-width=".65"/></svg>`
  : id === 'methods' ? systemSketch('struct:matrix-based')
  : '<svg viewBox="0 0 240 112" aria-hidden="true"><g fill="none" stroke="#52634f" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"><rect x="22" y="20" width="196" height="76" rx="5" stroke="#a6afa0"/><path d="M38 40H128M38 54H110M38 68H122M38 82H84"/><rect x="146" y="36" width="56" height="44" rx="3"/><path d="M150 74l13-15l9 9l8-8l18 14"/><circle cx="160" cy="48" r="3.4" fill="#bd98ab" fill-opacity=".5"/></g></svg>');
const arrOf = (m) => { const p = m && m.placementRules ? m.placementRules.pattern : null; return ARR_NAME[p] ? p : null; };
const centre = (x) => (x.radiusM > 0 && x.spacing ? r2(x.spacing.kind === 'edge_gap_m' ? 2 * x.radiusM + x.spacing.valueM : x.spacing.valueM) : null);

export function installRecipe(MixUI) {
  Object.assign(MixUI.prototype, {
    arrOf,
    // ---- what the recipe says, and whether it can be run ----------------------------------------------------------------
    // -> { arrangement, name, state: 'none' | 'concept' | 'provisional' | 'validated_input', ready, executable, blockers, needs, provisional, lines }
    recipeOf(m) {
      const k = arrOf(m); if (!k) return { arrangement: null, name: 'not set', state: 'none', ready: false, executable: false, blockers: ['No arrangement is set.'], needs: [], provisional: [], lines: [] };
      const key = m.id + '@' + m.revision + '|' + ((m.validation && m.validation.readiness) || '') + '|' + JSON.stringify([m.placementRules, m.members.map((x) => [x.plantId, x.radiusM, x.spacing, x.weight, x.proportion, (x.parameterBasis || []).map((b) => b.field + ':' + b.kind).join(',')])]); this._rc = this._rc || new Map(); if (this._rc.has(key)) return this._rc.get(key); if (this._rc.size > 60) this._rc.clear();
      let c; try { c = canPlaceAs({ schema: 'planting-intelligence/mix-palette', schemaVersion: '0.4.0', mixes: [m], palette: [m.id] }, m.id, KIND[k], { application: null }); } catch (e) { c = { ready: false, state: 'concept', blockers: [String(e.message || e)], needs: [], provisional: [] }; }
      // a centreline, an area or points are what Composition supplies: they are not something the recipe lacks
      const geo = /without a centre line|without points|geometry supplied/i, blockers = (c.blockers || []).filter((b) => !geo.test(b)), needs = (c.needs || []).filter((n) => !['NO_LINE', 'NO_POINTS'].includes(n.code));
      const P = m.placementRules, act = m.members.filter((x) => (typeof x.weight === 'number' && x.weight > 0) || (x.proportion && x.proportion.value > 0)), lines = [];
      if (k === 'points') lines.push(P.pointPattern ? `${P.pointPattern.layout} grid · ${P.pointPattern.spacingM} m` : 'grid not set');
      if (k === 'row') lines.push(act.length === 1 ? (centre(act[0]) ? `${centre(act[0])} m apart` : 'spacing not set') : 'each plant at its spacing');
      if (k !== 'area_fill' && act.length > 1) lines.push(P.memberOrder ? (P.memberOrder.kind === 'explicit' ? 'order as written' : 'order by share, spread evenly') : 'order not set');
      if (k === 'area_fill') lines.push(P.packingRatio && P.packingRatio !== 1 ? `density × ${P.packingRatio}` : 'density as spaced');
      const state = blockers.length ? 'concept' : (c.provisional || []).length ? 'provisional' : 'validated_input';
      const out = { arrangement: k, name: ARR_NAME[k], state, ready: !blockers.length, executable: state === 'validated_input', blockers, needs, provisional: c.provisional || [], lines }; this._rc.set(key, out); return out;
    },
    // the estimate of a spread that is nowhere on record: the trial spread of the plant's habit in the plant renderer. Sample only.
    _estSpread(x) { try { const p = this.store.plant(x.plantId) || {}, hb = habitOf({ plantId: p.name || x.plantId, form: null }); const h2 = hb.level === 'form' ? habitOf({ plantId: x.plantId, form: this._formOf(x) }) : hb; return h2 && h2.trial ? h2.trial.spread : null; } catch { return null; } },
    _formOf(x) { const r = (this.facts() || []).find((q) => q.id === x.plantId); return r ? r.f : 'Perennial'; },

    // ---- the Planting Sample -------------------------------------------------------------------------------------------
    // -> the solved sample, or null while it is being set out (lazy: one sample per tick, then the page is drawn again)
    sampleOf(m, { kind = null, plot = null, now = false, packingRatio = null } = {}) {
      const k = kind || arrOf(m) || 'area_fill', key = [m.id, m.revision, k, JSON.stringify(plot), packingRatio, JSON.stringify(m.members.map((x) => [x.plantId, x.weight, x.radiusM, x.spacing, x.clusterRadiusM, x.proportion && x.proportion.value])), JSON.stringify(m.placementRules)].join('|');
      this._samples = this._samples || new Map(); if (this._samples.has(key)) return this._samples.get(key);
      const prep = () => { const pv = previewRecipe(m, { estimateSpread: (x) => this._estSpread(x) }); return { pv, opts: { kind: k, plot, packingRatio: packingRatio ?? (m.placementRules && m.placementRules.packingRatio) ?? null } }; };
      const fin = (S, pv) => { S.assumed = k === 'points' ? pv.assumed.filter((a) => a.field !== 'spacing') : pv.assumed; S.own = arrOf(m) === k; if (this._samples.size > 120) this._samples.clear(); this._samples.set(key, S); return S; };
      const run = () => { const { pv, opts } = prep(); return fin(solveSample(pv.mix, opts), pv); };
      this._sq = this._sq || new Map();
      if (now) { this._sq.delete(key); return run(); }
      if (this._sq.has(key)) { this._sq.get(key).t = Math.round(performance.now() / 300); return null; }
      // set out off the page's thread where the browser can (a sample takes seconds to solve); otherwise one a tick, as before.
      // One sample at a time, the one asked for last first: what is on the page now is not kept waiting by what was left.
      if (this._sampleWorker()) { try { const { pv, opts } = prep(); this._sq.set(key, { run, fin: (S) => fin(S, pv), job: { key, mix: pv.mix, opts }, t: Math.round(performance.now() / 300), sent: false }); this._samplePump(); return null; } catch { this._sq.delete(key); } }
      this._sq.set(key, { run, t: Math.round(performance.now() / 300) }); if (!this._sqT) this._sqT = setTimeout(() => this._sampleTick(), 30); return null;
    },
    _samplePump() { const W = this._sw; if (!W || this._swBusy) return; let next = null; for (const [, q] of this._sq) if (q.job && !q.sent && (!next || q.t > next.t)) next = q; if (!next) return;
      try { next.sent = true; this._swBusy = next.job.key; W.postMessage(next.job); } catch { this._swOff(); } },
    _sampleWorker() { if (this._sw !== undefined) return this._sw; try { const w = new Worker(new URL('../community/sample.worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (e) => { const { key, S } = e.data || {}, q = this._sq && this._sq.get(key); this._swBusy = null;
          if (q) { this._sq.delete(key); try { q.fin(S && Array.isArray(S.plants) ? S : { ok: false, blockers: ['The sample could not be set out.'], plants: [] }); } catch { /* the next look at it solves it on the page */ } this._sampleShow(); }
          this._samplePump(); };
        w.onerror = () => this._swOff(); w.onmessageerror = () => this._swOff(); this._sw = w; } catch { this._sw = null; } return this._sw; },
    // the worker could not be used (an old browser, a blocked script): what it was given is set out on the page instead
    _swOff() { try { if (this._sw) this._sw.terminate(); } catch { /* gone already */ } this._sw = null; this._swBusy = null; if (!this._sq) return; let any = false; for (const [, q] of this._sq) if (q.job) { q.job = null; q.sent = false; any = true; } if (any && !this._sqT) this._sqT = setTimeout(() => this._sampleTick(), 30); },
    // a sample has arrived: the figures that were waiting for it are drawn where they stand. The page is not drawn again, so
    // nothing the designer is pointing at moves or is replaced under the hand.
    _sampleShow() { if (this._ssT) return; this._ssT = setTimeout(() => { this._ssT = null; const W = [...(this._waits || [])]; this._waits = new Set();
      for (const w of W) { if (!w.box.isConnected) continue; let el = null; try { el = w.again(); } catch { el = null; } if (el) w.box.replaceWith(el); } }, 60); },
    _sampleTick() { this._sqT = null; let next = null; for (const [key, q] of this._sq) if (!q.job && (!next || q.t > next[1].t)) next = [key, q]; if (!next) return; const [key, q] = next; this._sq.delete(key); try { q.run(); } catch { this._samples.set(key, { ok: false, blockers: ['The sample could not be set out.'], plants: [] }); }
      if ([...this._sq.values()].some((x) => !x.job)) this._sqT = setTimeout(() => this._sampleTick(), 16); else this._sampleShow(); },
    // colour and name of a plant of this mix, as its drawings use them
    _look(m, M) { const col = new Map(), nm = new Map(), mem = new Map(); m.members.forEach((x) => { const p = M.ps.find((q) => q.id === x.id); const rec = this.store.plant(x.plantId) || {}; col.set(x.plantId, p ? p.c : '#9fb38f'); nm.set(x.plantId, { latin: rec.name || x.plantName, common: (rec.commonNames || [])[0] || null }); mem.set(x.plantId, x.id); }); return { colorOf: (id) => col.get(id), nameOf: (id) => nm.get(id), memberOf: (id) => mem.get(id) }; },
    // the line under a drawing: area · plants · density (· groups), and one short word when something on it is not confirmed.
    // What is assumed, and why, is one click away (the ⓘ carries it), not spelled out under every drawing.
    sampleCaption(S) { if (!S) return 'Setting out the sample…'; if (!S.ok) return null; const a = S.plot.w * S.plot.h;
      return [`${a >= 20 ? Math.round(a) : f1(a)} m²`, `${S.plants.length} plant${S.plants.length === 1 ? '' : 's'}`, S.kind === 'area_fill' ? `${S.perM2}/m²` : null].filter(Boolean).join(' · '); },
    sampleNotes(S) { const est = (S.assumed || []).filter((a) => a.field === 'spread'), prov = (S.assumed || []).filter((a) => a.field === 'spacing'), N = [`Sample plot ${f1(S.plot.w)} × ${f1(S.plot.h)} m: a plain plot, not a bed.`];
      if (S.own === false) N.push(`Shown as ${ARR_NAME[S.kind]}; the arrangement is chosen in Customize.`); if (est.length) N.push(`${est.length} spread${est.length === 1 ? '' : 's'} assumed for the drawing: ${est.map((a) => `${short(a.name)} ${a.value} m (${a.basis})`).join('; ')}.`); if (!est.length && prov.length) N.push('Spacing proposed, not confirmed.');
      return { notes: N, open: S.own === false || est.length > 0 || prov.length > 0 }; },
    // the sample as a drawing. mode: 'community' | 'individual'. -> an element (never throws: what cannot be drawn says why)
    // Both modes read the SAME solved sample (src/community/drawing.js): nothing is solved again to change the way it is drawn.
    // concept: where there is no sample to scale (no arrangement yet, or a size is missing) the concept sketch of these very
    // plants is shown instead, and named as what it is: not solved, not to scale.
    sampleFigure(m, M, opt = {}) {
      const { mode = 'community', sel = null, focus = null, kind = null, plot = null, now = false, onPick = null, cls = '', legend = false, caption = true, packingRatio = null, scale = 1, concept = false, labels = null } = opt;
      const h = this.h, k = kind || arrOf(m), box = h('div', { class: 'cfig ' + cls + (k ? '' : ' none'), 'data-sample': m.id, 'data-sample-kind': k || 'none', 'data-sample-mode': mode });
      const dress = (el, key) => { if (onPick) el.addEventListener('click', (e) => { const g = e.target.closest('[data-member],[data-plant]'); if (!g) { onPick(null); return; } onPick(g.dataset.member || null); }); return el; };
      const sketch = (why) => { box.dataset.sampleOk = '0'; if (!concept) { box.append(h('p', { class: 'cfig-msg' }, why)); return box; }
        box.classList.add('sketch'); const t = document.createElement('template'); t.innerHTML = plan(M); const el = dress(t.content.firstElementChild); if (sel) { el.classList.add('dim'); for (const g of el.querySelectorAll('[data-member]')) if (g.dataset.member === sel) g.classList.add('on'); }
        box.append(el, caption ? h('p', { class: 'cfig-cap', 'data-sample-caption': 'concept' }, h('span', { class: 'tag prov' }, 'Concept sketch'), ' not solved, not to scale · ', why) : h('span', { class: 'tag prov over', title: 'Not solved, not to scale: ' + why }, 'Concept sketch')); return box; };
      if (!k) return sketch('choose Area, Row or Pattern to set these plants out at their real spread.');
      const S = this.sampleOf(m, { kind: k, plot, now, packingRatio }); if (!S) { box.append(h('p', { class: 'cfig-msg wait' }, 'Setting out the sample…')); (this._waits = this._waits || new Set()).add({ box, again: () => this.sampleFigure(m, M, opt) }); return box; }
      if (!S.ok) return sketch((S.blockers || []).slice(0, 2).map((b) => String(b).replace(/^m\d+ \(([^)]+)\): /, '$1: ')).join(' · ') || 'no sample to scale yet.');
      const L = this._look(m, M), by = new Map(M.ps.map((p) => [p.id, p])), selPlant = focus || (sel ? (m.members.find((x) => x.id === sel) || {}).plantId || null : null), isOn = (pid) => !!selPlant && (selPlant instanceof Set ? selPlant.has(pid) : selPlant === pid); box._sample = S; box.dataset.sampleN = String(S.plants.length); box.dataset.sampleHash = S._sig || (S._sig = (() => { let h = 2166136261; for (const q of S.plants) for (const c of `${q.plantId}:${Math.round(q.x * 100)}:${Math.round(q.y * 100)};`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h.toString(16); })());
      // one drawing a sample, a mode and a size: a refresh of the page reuses it
      this._dc = this._dc || new WeakMap(); let C = this._dc.get(S); if (!C) this._dc.set(S, (C = new Map())); const lab = labels ?? (scale >= 0.8), dk = mode + '|' + scale + '|' + lab + '|' + M.ps.map((p) => p.id + p.c + p.f).join(',');
      let D = C.get(dk); if (!D) { D = plantingDrawing(S.plants, { plot: S.plot, mode, scale, labels: lab, line: S.line || null, pOf: (q) => by.get(q.memberId), nameOf: L.nameOf, uid: 'pd' + String(m.id).replace(/\W/g, '') + mode[0] + k[0] + String(scale).replace(/\W/g, ''), attrs: `role="img" aria-label="${mode === 'individual' ? 'Individual plan of the sample: every plant at its position and spread' : 'Community plan of the sample: neighbouring plants of one species drawn as one outlined group with its count, single plants as marks'}"` }); C.set(dk, D); }
      const t = document.createElement('template'); t.innerHTML = D.svg; const el = dress(t.content.firstElementChild); box.append(el);
      if (selPlant) { el.classList.add('dim'); for (const g of el.querySelectorAll('[data-plant]')) if (isOn(g.dataset.plant)) g.classList.add('on'); }
      box.dataset.samplePlants = String(S.plants.length); box.dataset.sampleGroups = String(D.shown.groups); box.dataset.sampleDrifts = String(D.shown.drifts); box._legend = D.legend;
      const R = this.recipeOf(m), illus = S.own === false || (S.assumed || []).length > 0 || R.state !== 'validated_input';
      if (caption) { const N = this.sampleNotes(S), grp = mode === 'community' ? (D.shown.drifts ? `${D.shown.inGroups} of ${S.plants.length} plants stand in ${D.shown.drifts} group${D.shown.drifts === 1 ? '' : 's'}.` : 'No groups: the plants stand mixed.') + ' A group: three or more neighbouring plants of one species.' : null, state = illus ? (N.open || R.state !== 'validated_input' ? 'not confirmed' : null) : null, tip = [...N.notes, grp, illus ? 'It becomes an executable recipe when the arrangement and every size are confirmed in Customize.' : null].filter(Boolean).join('\n');
        box.append(h('p', { class: 'cfig-cap', 'data-sample-caption': '' }, h('span', { class: 'cfig-stat' }, this.sampleCaption(S)), mode === 'community' ? h('span', { class: 'cfig-groups cfig-stat', 'data-sample-groups': String(D.shown.drifts) }, D.shown.drifts ? ` · ${D.shown.drifts} group${D.shown.drifts === 1 ? '' : 's'}` : ' · mixed') : null, state ? h('span', { class: 'tag prov', 'data-sample-illustrative': '' }, state) : null, h('span', { class: 'cfig-why', tabindex: '0', role: 'note', 'aria-label': tip, title: tip }, 'ⓘ'))); }
      if (legend && box._legend) box.append(h('div', { class: 'cfig-legend cols', 'data-sample-legend': '', role: 'table', 'aria-label': 'Plants on this drawing' }, h('div', { class: 'cleg-h', role: 'row' }, h('span', {}), h('span', {}, 'Code'), h('span', {}, 'Plant'), h('span', { class: 'n' }, 'Plants'), h('span', { class: 'n' }, 'Groups')),
        box._legend.map((r) => { const nm = short((L.nameOf(r.plantId) || {}).common || r.name); return h('button', { class: 'cleg' + (isOn(r.plantId) ? ' on' : ''), role: 'row', 'data-plant': r.plantId, 'data-legend-n': String(r.plants), title: `${(L.nameOf(r.plantId) || {}).latin || r.name}: ${r.plants} in the sample${r.drifts ? ` · ${r.inDrifts} in ${r.drifts} group${r.drifts === 1 ? '' : 's'}` : ''}${r.scattered ? ` · ${r.scattered} standing alone or in pairs` : ''}`, onclick: onPick ? () => onPick(r.memberId) : null },
          html(`<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">${glyph(r.p, 9, 9, 15, 0, 1, true)}</svg>`), h('b', {}, r.abbr.a), h('span', { class: 'nm' }, nm), h('span', { class: 'n' }, String(r.plants)), h('span', { class: 'n g' }, r.drifts ? String(r.drifts) : r.layer === 'canopy' || r.plants < 3 ? '–' : 'mixed')); })));
      if (legend && box._legend && mode === 'community') box.append(h('p', { class: 'cfig-key', 'data-sample-key': '' }, 'Colour and mark identify a plant on this drawing. They are not its flower colour.'));
      return box;
    },

    // the Concept Plan of Customize: always the Individual Plan (every plant at its position and spread). Before an arrangement
    // is chosen it is the concept sketch of the chosen plants; nothing is written to the recipe by looking at it.
    conceptPlan(m, M, sel) { const pick = (id) => this.select(id && id !== sel ? id : null); return this.h('div', { class: 'conceptplan', 'data-concept-plan': '' }, this.h('div', { class: 'cap' }, 'Plan'), this.sampleFigure(m, M, { mode: 'individual', sel, now: true, onPick: pick, cls: 'main', concept: true })); },

    // ---- Arrangement, beside the Concept Plan -----------------------------------------------------------------------------
    // the edit that names (or changes) the arrangement, with what that arrangement needs and the mix can state from its own numbers
    arrangementTurn(m, k) {
      const P = m.placementRules || {}, act = m.members.filter((x) => (typeof x.weight === 'number' && x.weight > 0) || (x.proportion && x.proportion.value > 0)), ops = [{ type: 'set_placement', patch: { pattern: k } }], said = [];
      if (k !== 'area_fill' && act.length > 1 && !P.memberOrder) { ops.push({ type: 'set_placement', patch: { memberOrder: { kind: 'proportional_sequence' } } }); said.push('order: each plant as often as its share, spread evenly'); }
      if (k === 'points' && !P.pointPattern) { const d = act.map((x) => (x.radiusM > 0 ? centre(x) || 2 * x.radiusM : null)); if (d.length && d.every((v) => v !== null)) { const sp = Math.round(Math.max(...d) * 100) / 100; ops.push({ type: 'set_placement', patch: { pointPattern: { layout: 'square', spacingM: sp } } }); said.push(`grid: square, ${sp} m (the widest centre distance of its plants)`); } }
      if (k !== 'points') for (const x of act) if (!x.spacing && x.radiusM > 0) { ops.push({ type: 'set_parameter', memberId: x.id, field: 'spacing', value: { kind: 'edge_gap_m', valueM: 0 }, note: `plants touch at their spread (${r2(2 * x.radiusM)} m centre to centre); set with the arrangement` }); }
      if (ops.some((o) => o.type === 'set_parameter')) said.push('spacing: plants touch at their spread, where none was set');
      return { label: `set out as ${ARR_NAME[k]}${said.length ? ' · ' + said.join(' · ') : ''}`, mixId: m.id, expectRevision: m.revision, edit: ops.length === 1 ? ops[0] : { type: 'batch', ops } };
    },
    // what the recipe still lacks and the records can state: a spread that was never chosen (a recorded value, the regional one
    // first) and a spacing (plants of one species touch: rule P-S1). Proposed, marked provisional, confirmed by the designer.
    proposeValuesTurn(m) {
      const ops = []; let nR = 0, nS = 0, nE = 0;
      const apart = this.spreadConflicts(m);
      for (const x of m.members) { let r = x.radiusM; if (apart.has(x.id)) continue;      // sources that disagree are the designer's choice, never picked here
        if (!(r > 0)) { const opts = x.sizeOptions && x.sizeOptions.radiusM, o = opts && opts.length ? opts.find((k) => k.tier === 'regional') || opts[0] : null; if (o && o.radiusM > 0) { r = o.radiusM; nR++; ops.push({ type: 'set_parameter', memberId: x.id, field: 'radiusM', value: o.radiusM, basis: 'provisional', note: `spread ${r2(2 * o.radiusM)} m: a recorded value${o.tier ? ' (' + o.tier + ')' : ''}, proposed for the recipe; not confirmed` }); }
          else { const est = this._estSpread(x); if (est > 0) { r = r2(est / 2); nE++; ops.push({ type: 'set_parameter', memberId: x.id, field: 'radiusM', value: r, basis: 'provisional', note: `spread ${r2(est)} m: NO spread is on record for this plant; this is the estimate of its growth form, a design assumption to confirm or correct, not a plant fact` }); } } }
        if (!x.spacing && r > 0) { nS++; ops.push({ type: 'set_parameter', memberId: x.id, field: 'spacing', value: { kind: 'edge_gap_m', valueM: 0 }, basis: 'provisional', note: `P-S1: plants of this member touch at their spread (${r2(2 * r)} m centre to centre); proposed, not confirmed` }); } }
      if (!ops.length) return null;
      return { label: `propose ${[nR ? `${nR} spread${nR === 1 ? '' : 's'} from the records` : null, nE ? `${nE} spread${nE === 1 ? '' : 's'} estimated from the growth form (none on record)` : null, nS ? `${nS} spacing${nS === 1 ? '' : 's'} (plants touch)` : null].filter(Boolean).join(' and ')}`, mixId: m.id, expectRevision: m.revision, edit: ops.length === 1 ? ops[0] : { type: 'batch', ops }, count: ops.length };
    },
    // ---- RECIPE REVIEW (overnight P0·1): what the engine still needs before the brush can be painted, in one list ----------
    // Read from recipeOf (canPlaceAs, the one readiness of the mix): nothing here decides readiness on its own.
    //   propose  a value the records or a stated rule can give (proposed, then accepted by the designer in one press)
    //   choose   recorded sources that disagree: the designer picks one, nothing is picked for them
    //   missing  nothing on record and no rule: completed from knowledge (Add plant record / Replace), never filled in
    //   confirm  a value already proposed that is still not the designer's choice
    srcWord(id) { try { const d = this.s.store.source(id); return d ? String(d.short || d.title || id).split(/: | — | \(/)[0] : id; } catch { return id; } },
    spreadConflicts(m) { const R = this.recipeOf(m), out = new Set(); for (const n of R.needs || []) if (n.code === 'NO_RADIUS' && /apart|choose/i.test(n.message || '')) { const x = m.members.find((y) => y.id === n.memberId); if (x && x.sizeOptions && (x.sizeOptions.radiusM || []).length > 1) out.add(n.memberId); } return out; },
    recipeNeeds(m) {
      const R = this.recipeOf(m), apart = this.spreadConflicts(m), T = this.proposeValuesTurn(m), cm = (() => { try { return new Map(this.s.views(m.id).composition.members.map((x) => [x.id, x.commonName])); } catch { return new Map(); } })(), name = (id) => { const x = m.members.find((y) => y.id === id); return x ? cm.get(id) || short(x.plantName || x.plantId) : id; };
      const rows = new Map(), add = (id, what, kind, extra = {}) => { const k = id + '|' + kind; if (!rows.has(k)) rows.set(k, { memberId: id, name: id ? name(id) : '', what: [], kind, ...extra }); rows.get(k).what.push(what); };
      const ops = T ? (T.edit.type === 'batch' ? T.edit.ops : [T.edit]) : [], prop = new Map(); for (const o of ops) { const v = prop.get(o.memberId) || {}; v[o.field] = o; prop.set(o.memberId, v); }
      for (const n of R.needs || []) { const id = n.memberId || null;
        if (n.code === 'NO_COUNT') continue;      // follows from the spread
        if (n.code === 'STALE_MIX') { add(null, 'checked against an earlier design or knowledge: re-check it against the design as it is now', 'stale'); continue; }
        if (id && apart.has(id) && (n.code === 'NO_RADIUS' || n.code === 'NO_SPACING')) { const x = m.members.find((y) => y.id === id); if (n.code === 'NO_RADIUS') add(id, 'sources differ on the spread', 'choose', { opts: x.sizeOptions.radiusM }); continue; }
        const p = id ? prop.get(id) : null;
        if (n.code === 'NO_SPACING' && p && p.spacing) { add(id, 'spacing: plants touch at their spread (rule P-S1)', 'propose'); continue; }
        if (n.code === 'NO_RADIUS' && p && p.radiusM) { add(id, `spread ${r2(2 * p.radiusM.value)} m · ${/estimate/.test(p.radiusM.note) ? 'estimated from its growth form (design assumption)' : 'recorded value'}`, 'propose'); continue; }
        add(id, String(n.message || '').replace(/^\S+ \([^)]+\): /, ''), 'missing'); }
      const blockersLeft = (R.blockers || []).filter((b) => !(R.needs || []).some((n) => n.message === b)); for (const b of blockersLeft) add(null, String(b).replace(/^\S+ \([^)]+\): /, ''), 'missing');
      const nProv = (R.provisional || []).length; return { R, rows: [...rows.values()], turn: T, nProv, open: R.state !== 'validated_input' };
    },
    // one press: the proposals listed become the designer's choice, and every value already proposed is confirmed with them
    acceptRecipeValues(m) {
      const s = this.s; let kept = false; const r = this.act(() => { const T = this.proposeValuesTurn(m); if (T || this.recipeOf(m).state === 'provisional') kept = this._own({ mixId: m.id }); if (T) s.apply({ ...T, expectRevision: s.mix(m.id).revision }); let n = 0; try { n = s.apply(s.planConfirm(m.id)).changed.length; } catch (e) { if (!(e instanceof MixError) || e.code !== 'NO_CHANGE') throw e; } return n; }, null); if (r === null) return;
      const R = this.recipeOf(this.s.mix(m.id)); this.note = { kind: 'info', text: `${kept ? 'Saved to My Palette. ' : ''}Proposed values accepted as your choice. ${R.executable ? 'The brush is ready to paint in Composition.' : 'Still to decide: ' + this.recipeNeeds(this.s.mix(m.id)).rows.map((x) => x.name || x.what[0]).join(', ') + '.'} Undo takes it back.` }; this.save(); this.ui.refresh(); },
    chooseSpread(m, memberId, o) {
      const s = this.s; let kept = false; const r = this.act(() => { kept = this._own({ mixId: m.id }); return s.apply({ label: `spread ${r2(2 * o.radiusM)} m chosen from ${this.srcWord(o.sourceId)}`, mixId: m.id, expectRevision: s.mix(m.id).revision, edit: { type: 'set_parameter', memberId, field: 'radiusM', value: o.radiusM, basis: 'user_selected', note: `chosen by the designer among recorded values (${o.sourceId || 'source'}${o.tier ? ', ' + o.tier : ''})` } }); }, null); if (r === null) return;
      this.note = { kind: 'info', text: `${kept ? 'Saved to My Palette. ' : ''}Spread chosen. Undo takes it back.` }; this.save(); this.ui.refresh(); },
    // Save: Ready -> Save Brush; otherwise Save draft, and the note says exactly what Composition will still need
    saveRecipe(m) { const R = this.recipeOf(m), k = this.keep(m.id, R.executable ? 'Saved as a brush: ready to paint in Composition.' : null); if (!k) return;
      if (!R.executable) { const N = this.recipeNeeds(m), c = (k) => N.rows.filter((x) => x.kind === k).length, parts = [c('propose') ? `${c('propose')} proposed value${c('propose') === 1 ? '' : 's'} to accept` : '', c('choose') ? `${c('choose')} spread${c('choose') === 1 ? '' : 's'} to choose` : '', c('missing') ? `${c('missing')} missing record${c('missing') === 1 ? '' : 's'}` : '', !N.rows.length && R.state === 'provisional' ? 'the proposed values to accept' : '', c('stale') ? 'a re-check against the current design' : ''].filter(Boolean); this.reviewOpen = true; this.note = { kind: 'warn', text: `Saved as a draft. Before it can be painted: ${parts.join(', ') || 'see Review'}.` }; this.ui.refresh(); } },
    // a stale mix is re-checked here, in 03, as in Composition: the validation is derived again; members, roles and shares stay
    recheckRecipe(m) { const r = this.act(() => this.s.revalidate(m.id), null); if (r === null) return; const x = this.s.mix(m.id), R = this.recipeOf(x), left = R.executable ? [] : this.recipeNeeds(x).rows.map((y) => y.name || y.what[0]);
      this.note = { kind: R.executable ? 'info' : 'warn', text: `Re-checked against the design as it is now; the plants and shares are unchanged. ${R.executable ? 'The brush is ready to paint in Composition.' : 'Still to settle: ' + (left.join(', ') || 'see Review') + '.'}` }; this.save(); this.ui.refresh(); },
    recipeReview(m) {
      const h = this.h, N = this.recipeNeeds(m); if (!N.open || !arrOf(m)) return null; const nProp = N.rows.filter((x) => x.kind === 'propose').length, canAccept = nProp > 0 || (N.R.state === 'provisional');
      const row = (x) => h('li', { class: 'rv-' + x.kind, 'data-recipe-need': x.kind }, x.name ? h('b', {}, x.name) : null, h('span', {}, x.what.join(' · ')),
        x.kind === 'choose' ? h('span', { class: 'rvchoose' }, x.opts.map((o) => h('button', { class: 'link', 'data-recipe-choose': x.memberId, title: `${o.sourceId}${o.place ? ' · ' + String(o.place).replace(/^place:/, '').replace(/_/g, ' ') : ''}${o.tier ? ' · ' + o.tier : ''}`, onclick: () => this.chooseSpread(m, x.memberId, o) }, `${r2(2 * o.radiusM)} m · ${this.srcWord(o.sourceId)}`))) : x.kind === 'missing' && x.memberId ? h('button', { class: 'link', onclick: () => this.select(x.memberId) }, 'Show plant') : x.kind === 'stale' ? h('button', { class: 'link', 'data-recipe-recheck': m.id, title: 'Checks this mix again against the beds and the knowledge as they are now. The plants, roles and shares stay as they are.', onclick: () => this.recheckRecipe(m) }, 'Re-check now') : null);
      const sum = N.R.state === 'provisional' && !N.rows.length ? `${N.nProv} proposed value${N.nProv === 1 ? '' : 's'} to accept before it can be painted` : `${N.rows.length} to settle before it can be painted`;
      const d = h('details', { class: 'recipereview', 'data-recipe-review': String(N.rows.length) }, h('summary', {}, sum),
        N.rows.length ? h('ul', {}, N.rows.map(row)) : null,
        canAccept ? h('div', { class: 'rvacts' }, h('button', { class: 'green', 'data-recipe-accept': String(nProp), title: 'The values listed as proposed, and every value already proposed, become your design choice for this mix. Nothing about the site is verified by it. Undo takes it back.', onclick: () => this.acceptRecipeValues(m) }, nProp ? `Accept ${nProp} proposed` : 'Accept proposed values'), h('small', { class: 'muted' }, 'Choices and missing records stay open until you settle them.')) : null);
      d.open = !!this.reviewOpen; d.addEventListener('toggle', () => { this.reviewOpen = d.open; }); return d;
    },
    arrangementBar(m) {
      const h = this.h, k = arrOf(m), R = this.recipeOf(m), T = (label, edit) => ({ label, mixId: m.id, expectRevision: m.revision, edit }), P = m.placementRules || {};
      const act = m.members.filter((x) => (typeof x.weight === 'number' && x.weight > 0) || (x.proportion && x.proportion.value > 0));
      const seg = h('div', { class: 'seg arrseg', role: 'group', 'aria-label': 'Arrangement', 'data-arrangement': k || 'none' }, ARR.map(([id, word]) => h('button', { class: id === k ? 'on' : '', 'data-arr': id, 'aria-pressed': String(id === k), title: ARR_TIP[id], onclick: () => { if (id !== k) this.propose(() => this.arrangementTurn(m, id)); } }, word)));
      const num = (v, attrs, on) => { const i = h('input', { type: 'number', step: '0.05', min: '0.05', ...attrs, onchange: (e) => { const n = Number(e.target.value); if (Number.isFinite(n) && n > 0 && n !== v) on(n); else e.target.value = v ?? ''; } }); i.value = v ?? ''; return i; };
      let params = null;
      if (k === 'area_fill') { const cur = P.packingRatio || 1; params = h('label', { class: 'arrp', title: 'How closely the area is filled. “As spaced” keeps every plant at its spacing; a lower density opens the planting. The spread of a plant is never reduced.' }, 'Density', h('select', { 'data-arr-density': '', onchange: (e) => { const v = Number(e.target.value); this.propose(() => T(`density of the area fill: ${DENSITY.find((d) => d[0] === v)[1]}`, { type: 'set_placement', patch: { packingRatio: v === 1 ? null : v } })); } }, DENSITY.map(([v, w]) => h('option', { value: String(v), selected: v === cur }, w)))); }
      else if (k === 'row') { const one = act.length === 1 ? act[0] : null, sel = act.find((x) => x.id === this.s.memberId) || one, c = sel ? centre(sel) : null;
        params = sel ? h('label', { class: 'arrp', title: 'Distance from one plant to the next along the line, centre to centre. Never less than nothing: a value under the spread lets the crowns overlap, and the page says so.' }, one ? 'Spacing' : `Spacing · ${short(sel.plantName || sel.plantId).split(' ').slice(0, 2).join(' ')}`, sel.radiusM > 0 ? num(c, { 'data-arr-spacing': sel.id, 'aria-label': 'Spacing along the row in metres' }, (n) => this.propose(() => T(`spacing along the row: ${n} m`, { type: 'set_parameter', memberId: sel.id, field: 'spacing', value: { kind: 'center_to_center_m', valueM: n } }))) : h('span', { class: 'unkv' }, 'set its spread first'), h('span', {}, 'm')) : h('span', { class: 'arrp quiet' }, 'Select a plant to set its spacing'); }
      else if (k === 'points') { const g = P.pointPattern;
        params = h('span', { class: 'arrp' }, h('label', { title: 'Distance between the points of the grid. On a pattern the grid sets the distances; the spacing of a single plant has no effect.' }, 'Grid', num(g ? g.spacingM : null, { 'data-arr-grid': '', 'aria-label': 'Grid spacing in metres' }, (n) => this.propose(() => T(`grid of the pattern: ${n} m`, { type: 'set_placement', patch: { pointPattern: { layout: (g && g.layout) || 'square', spacingM: n } } }))), h('span', {}, 'm')),
          h('select', { 'data-arr-layout': '', 'aria-label': 'Grid layout', disabled: !g, onchange: (e) => this.propose(() => T(`grid layout: ${e.target.value}`, { type: 'set_placement', patch: { pointPattern: { layout: e.target.value, spacingM: g.spacingM } } })) }, ['square', 'triangular'].map((v) => h('option', { value: v, selected: !!g && g.layout === v }, v === 'square' ? 'Square' : 'Triangular')))); }
      const word = { none: 'Arrangement not set', concept: 'Not executable yet', provisional: 'Proposed values · not confirmed', validated_input: 'Executable recipe' }[R.state];
      const fix = R.state === 'provisional' || R.state === 'concept' ? h('button', { class: 'link', 'data-recipe-reviewlink': R.state, onclick: () => { this.reviewOpen = !this.reviewOpen; this.ui.refresh(); } }, this.reviewOpen ? 'Hide' : 'Review') : null;
      const chip = h('span', { class: 'recipe-state ' + R.state, 'data-recipe-state': R.state, title: R.state === 'concept' ? R.blockers.map((b) => String(b).replace(/^m\d+ \(([^)]+)\): /, '$1: ')).join('\n') : R.state === 'provisional' ? R.provisional.join('\n') : R.lines.join(' · ') }, word);
      return h('div', { class: 'arrwrap' }, h('div', { class: 'arrbar', 'data-arrangement-bar': '' }, seg, params, h('span', { class: 'grow' }), chip, fix), this.recipeReview(m));
    },

    // ---- Intention: three ways in, one Customize --------------------------------------------------------------------------
    // Phase 03 corrective. Three starting points of equal standing, told apart by what the designer brings first:
    //   Plants             Plant Database -> Customize (no Discover, no method or role forced on a plant)
    //   Methods            Method Library -> Discover -> Customize
    //   Open exploration   Design Intention (words, a reference) -> Discover -> Customize
    // The landing shows the three and nothing else: nothing is selected, nothing unfolds under a card. The Method Library and
    // the Design Intention are views of their own inside this step (this.sub), with one way back. Going back clears nothing:
    // the words, the references, the scope, the drafts and the palette stay. The scope, the conditions and the Designer
    // Priority of Phase 02 travel with each of the three.
    intentionView() { const sub = ['methods', 'open'].includes(this.sub) ? this.sub : 'landing'; this.board.dataset.sub = sub; return sub === 'methods' ? this.methodLibraryView() : sub === 'open' ? this.designIntentionView() : this.landingView(); },
    toSub(sub) { this.sub = sub; this.methodForm = null; this.note = null; if (sub === 'landing') this.fitTick = (this.fitTick || 0) + 1; this.ui.refresh(); if (this.board) this.board.scrollTop = 0; },
    backLink() { return this.h('button', { class: 'backlink', 'data-intention-back': '', onclick: () => this.toSub('landing') }, '← Intention'); },
    landingView() {
      const h = this.h, start = (id) => { if (this.s) { this.s.startIntention(id, ENTRIES.find((e) => e[0] === id)[1]); this.save(); } },   // 2026-12-09: each entry begins a design intention of its own
        go = { plants: () => { start('plants'); this.plantsEntry(); }, methods: () => { start('methods'); this.toSub('methods'); }, open: () => { start('open'); this.toSub('open'); } };
      return h('div', { class: 'intention landing', 'data-mix-intention': 'landing' }, h('h1', {}, 'How would you like to start?'),
        h('div', { class: 'entries3', role: 'group', 'aria-label': 'Where to start', 'data-entries': '' }, ENTRIES.map(([id, title, line]) => h('button', { class: 'entry3', 'data-entry': id, disabled: !!this.busy, onclick: go[id] }, h('span', { class: 'eart' }, html(entryArt(id))), h('b', {}, title), h('span', { class: 'eline' }, line), h('span', { class: 'go', 'aria-hidden': 'true' }, '→')))), this.noteEl());
    },
    // the scope as a small plan: the beds of the project, the part that is the design scope filled. Real outlines, nothing drawn for show.
    scopeThumb() {
      const s = this.s, ctx = s.context(); if (!ctx.ok) return null; const ax = (this.ui.ws.grid && this.ui.ws.grid.m && this.ui.ws.grid.m.ax) || { ox: 0, oy: 0, dx: 1, dy: 0 }, uv = ([x, y]) => [(x - ax.ox) * ax.dx + (y - ax.oy) * ax.dy, -(x - ax.ox) * ax.dy + (y - ax.oy) * ax.dx];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const each = (g, fn) => { for (const poly of g.coordinates) for (const r of poly) fn(r.map(uv)); };
      for (const b of s.out.beds) each(b.geometry, (r) => { for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }); if (!Number.isFinite(x0)) return null;
      const W = 240, pad = 5, sc = (W - 2 * pad) / Math.max(1, x1 - x0), H = Math.max(34, Math.min(150, Math.round((y1 - y0) * sc + 2 * pad))), oy = (H - (y1 - y0) * sc) / 2, d = (g) => { let out = ''; each(g, (r) => { out += 'M' + r.map(([x, y]) => `${((x - x0) * sc + pad).toFixed(1)} ${((y1 - y) * sc + oy).toFixed(1)}`).join('L') + 'Z'; }); return out; };
      let body = ''; for (const b of s.out.beds) body += `<path d="${d(b.geometry)}" fill="#f3f5f0" stroke="#c3cbbc" stroke-width=".8" fill-rule="evenodd"/>`;
      for (const f of ctx.fragments) body += `<path d="${d(f.geometry)}" fill="#a8bd9c" stroke="#5f7a57" stroke-width=".5" fill-rule="evenodd"/>`;
      return html(`<svg xmlns="http://www.w3.org/2000/svg" class="scopethumb" data-scope-thumb="" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="The beds of the project; the design scope is filled">${body}</svg>`);
    },
    // GATE B · F05 · THE REAL CROWNS OF THE SCOPE beside a community written for ground under a tree crown: the beds, the parts of
    // the scope under a recorded crown filled, the rest left light. Read from the same fragments the fit is computed on.
    crownThumb(ctx) {
      const s = this.s; if (!ctx || !ctx.ok) return null; const under = ctx.fragments.filter((f) => ((f.conditions && f.conditions.underCrownOf) || []).length > 0); const ax = (this.ui.ws.grid && this.ui.ws.grid.m && this.ui.ws.grid.m.ax) || { ox: 0, oy: 0, dx: 1, dy: 0 }, uv = ([x, y]) => [(x - ax.ox) * ax.dx + (y - ax.oy) * ax.dy, -(x - ax.ox) * ax.dy + (y - ax.oy) * ax.dx];
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const each = (g, fn) => { for (const poly of g.coordinates) for (const r of poly) fn(r.map(uv)); };
      for (const f of ctx.fragments) each(f.geometry, (r) => { for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }); if (!Number.isFinite(x0)) return null;
      const W = 200, pad = 4, sc = (W - 2 * pad) / Math.max(1, x1 - x0), H = Math.max(30, Math.min(120, Math.round((y1 - y0) * sc + 2 * pad))), oy = (H - (y1 - y0) * sc) / 2, d = (g) => { let out = ''; each(g, (r) => { out += 'M' + r.map(([x, y]) => `${((x - x0) * sc + pad).toFixed(1)} ${((y1 - y) * sc + oy).toFixed(1)}`).join('L') + 'Z'; }); return out; };
      // the cells are filled without edges (no grid is drawn); the outline of each bed of the scope is drawn over them
      const ids = new Set(ctx.fragments.map((f) => f.bedId).filter(Boolean)), beds = s.out.beds.filter((b) => !ids.size || ids.has(b.bedId));
      let body = ''; for (const f of ctx.fragments) body += `<path d="${d(f.geometry)}" fill="#f3f5f0" stroke="#f3f5f0" stroke-width=".4" fill-rule="evenodd"/>`; for (const f of under) body += `<path d="${d(f.geometry)}" fill="#b9cbad" stroke="#b9cbad" stroke-width=".4" fill-rule="evenodd"/>`;
      for (const b of beds) body += `<path d="${d(b.geometry)}" fill="none" stroke="#8c9786" stroke-width=".8" fill-rule="evenodd"/>`;
      const a = under.reduce((n, f) => n + (f.areaM2 || 0), 0);
      return { svg: html(`<svg xmlns="http://www.w3.org/2000/svg" class="crownthumb" data-crown-thumb="" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="The scope on the site; the parts under a recorded tree crown are filled">${body}</svg>`), underM2: a, areaM2: ctx.areaM2 || 0, label: ctx.label };
    },
    // DESIGN INTENTION · the Open exploration workspace: words, references, the real scope, Discover
    designIntentionView() {
      const ui = this.ui, h = this.h, s = this.s, d = ui.ai.drafts.mix, pv = ui.provider.describe(), ctx = s.context(), refs = ui.project && ui.project.attachmentsOf ? ui.project.attachmentsOf('reference') : [], cls = (s.out && s.out.versions && s.out.versions.classification) || null;
      // the words belong to this page (this.words). They are handed to the assistant's draft only for the run, so that they never
      // sit in the bar of Customize as if they were a message waiting to be sent
      const run = () => { this.system = null; this.discMode = 'compare'; d.text = this.words || ''; const live = pv.live; Promise.resolve(this.discover()).then(() => { if (!live && d.text === (this.words || '')) { d.text = ''; if (this.s) this.s.setDraft(''); this.ui.refresh(); } }); };
      const ta = h('textarea', { 'data-intent-text': '', 'aria-label': 'Design intention', placeholder: 'A planting community with a soft, natural character, seasonal colour and interest throughout the year…', oninput: (e) => { this.words = e.target.value; this._remember(); }, onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); run(); } } }); ta.value = this.words || '';
      const pri = cls ? (ctx.priorities && ctx.priorities.length ? ctx.priorities.map((c) => c.schemeLabel + (ctx.priorities.length > 1 ? ` (${c.bedNames.join(', ')})` : '')).join(' · ') : cls.schemeLabel || cls.scheme) : null;
      // GATE B · F05: the composer of Start (words, attachments, one send arrow, the hint under it). The send arrow is Discover.
      // The hint says what happens to the words only where it matters (AI offline: kept, not interpreted). The scope is set in
      // the bar above; here it is shown, not explained.
      const hint = pv.live ? (ui.ai && ui.ai.note && !this.busy ? h('p', { class: 'msg' + (ui.ai.noteKind === 'warn' ? ' warn' : ''), 'data-live-note': '', role: 'status' }, ui.ai.note, ' ', h('button', { class: 'link', onclick: () => this.go('board') }, 'Candidates built by rule are in Discover.')) : null)
        : h('p', { class: 'msg', 'data-entry-provider': 'offline' }, h('i', { class: 'dot off' }), `AI offline: your words${refs.length ? ' and references' : ''} are kept with the project, not interpreted. Discover builds candidates by rule.`);
      return h('div', { class: 'fullpage subpage', 'data-mix-intention': 'open' }, this.backLink(), h('h1', {}, 'Design Intention'), this.noteEl(),
        h('div', { class: 'prompt composer' }, ta,
          refs.length ? h('div', { class: 'atts row wrap', 'data-attachments': '' }, refs.map((a) => h('span', { class: 'refchip', 'data-reference': a.id, title: a.name }, ui.project.urlOf && ui.project.urlOf(a.id) ? h('img', { src: ui.project.urlOf(a.id), alt: '' }) : null, h('span', {}, a.name), h('button', { class: 'iconbtn', 'aria-label': 'Remove ' + a.name, onclick: () => ui.project.detach(a.id) }, '×')))) : null,
          h('div', { class: 'row' }, ui.project && ui.project.attach ? h('label', { class: 'btn file', title: 'A reference image for this intention. It stays in this browser.' }, '+ Reference', h('input', { type: 'file', accept: 'image/*', 'data-intent-reference': '', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) ui.project.attach(f, 'reference'); } })) : null, h('span', { class: 'sp' }),
            h('button', { class: 'btn send', type: 'button', 'data-mix-discover': '', disabled: !!this.busy, 'aria-label': this.busy ? 'Working' : 'Discover', title: pv.live ? 'Discover: a model reads your words with the records; what it proposes is checked by the engine' : 'Discover: candidates built by rule from the records', onclick: run }, this.busy ? '…' : '↑'))),
        hint,
        h('div', { class: 'scopecard', 'data-intent-scope': s.scope.kind }, this.scopeThumb(), h('div', {}, h('b', {}, ctx.label), h('span', { class: 'area' }, ctx.areaM2 ? ` · ${f1(ctx.areaM2)} m²` : ''), pri ? h('p', {}, `Priority ${pri}`) : null)));
    },
    // METHOD LIBRARY · the Methods workspace. A method is a reusable way of organising plants by roles, not a plant list and not
    // an arrangement. The four built-in methods have rules that build candidates from the records; a method of the designer's
    // own is a record of roles (recorded · by hand) until rules are written for it, and the page never pretends otherwise.
    methodLibraryView() {
      const h = this.h, S = systemsOf(this.store), mine = this.myMethods(), roles = (x) => x.roles.map((r) => r.name).join(' · ');
      const adapt = (x) => { this.methodForm = { id: null, name: `${SYSTEM_TITLE[x.id] || x.name} · adapted`, roles: x.roles.map((r) => r.name).join(', '), note: `Adapted from the built-in method ${SYSTEM_TITLE[x.id] || x.name}. The built-in method is unchanged.`, from: '', adapted: x.id }; this.ui.refresh(); requestAnimationFrame(() => { const f = this.board.querySelector('[data-method-form]'); if (f) f.scrollIntoView({ block: 'center' }); }); };
      const edit = (x) => { this.methodForm = { id: x.id, name: x.name, roles: x.roles.map((r) => r.name).join(', '), note: x.note || '', from: '' }; this.ui.refresh(); };
      return h('div', { class: 'fullpage subpage', 'data-mix-intention': 'methods' }, this.backLink(), h('h1', {}, 'Method Library'), h('p', { class: 'lead' }, 'Choose how you would like to organise your plant community.'), this.noteEl(),
        h('div', { class: 'methods', role: 'group', 'aria-label': 'Planting methods', 'data-systems': '' }, S.map((x) => h('article', { class: 'method', 'data-method': x.id }, h('button', { class: 'mbody', 'data-system': x.id, disabled: !!this.busy, title: 'Discover the candidates this method builds for the scope', onclick: () => this.runSystem(x.id) }, h('span', { class: 'ill sketch', 'aria-hidden': 'true' }, html(systemSketch(x.id))), h('b', {}, SYSTEM_TITLE[x.id] || x.name), h('span', { class: 'use', 'data-system-use': '' }, SYSTEM_USE[x.id] || ''), h('small', { class: 'roles' }, roles(x)), h('span', { class: 'go', 'aria-hidden': 'true' }, '→')),
          h('footer', {}, h('span', { class: 'tag' }, 'Built-in · builds candidates'), h('button', { class: 'link', 'data-method-adapt': x.id, title: 'Starts a method of your own from these roles. The built-in method stays as it is.', onclick: () => adapt(x) }, 'Adapt as my method'))))),
        h('div', { class: 'row between mmhead' }, h('h2', {}, 'My methods', h('small', {}, mine.length ? ` · ${mine.length}` : '')), this.methodForm ? null : h('div', { class: 'row wrap' }, h('button', { 'data-my-method-new': '', onclick: () => { this.methodForm = { id: null, name: '', roles: '', note: '', from: '' }; this.ui.refresh(); } }, '＋ Record a method'), this.s.palette.length ? h('button', { 'data-my-method-from': '', onclick: () => { this.methodForm = { id: null, name: '', roles: '', note: '', from: this.s.palette[0] }; this.myMethodFrom(this.s.palette[0]); this.ui.refresh(); } }, '＋ From a saved community') : null)),
        this.methodForm ? this.myMethodForm() : null,
        mine.length ? h('div', { class: 'methods mine', 'data-my-methods': String(mine.length) }, mine.map((x) => h('article', { class: 'method mine', 'data-my-method': x.id }, h('div', { class: 'mbody' }, h('b', {}, x.name), h('small', { class: 'roles' }, roles(x)), x.note ? h('span', { class: 'use' }, x.note) : null),
          h('footer', {}, h('span', { class: 'tag', title: 'A record of roles. No rule builds candidates for it: its plants are chosen by hand in the Database and go straight to Customize.' }, 'Recorded · by hand'), h('span', { class: 'grow' }), h('button', { class: 'link', 'data-my-method-use': x.id, onclick: () => this.startMyMethod(x.id) }, 'Choose plants →'), h('button', { class: 'link', 'data-my-method-edit': x.id, onclick: () => edit(x) }, 'Edit'), h('button', { class: 'iconbtn', 'aria-label': 'Remove ' + x.name, 'data-my-method-remove': x.id, onclick: () => this.removeMyMethod(x.id) }, '×')))))
          : this.methodForm ? null : h('p', { class: 'quiet', 'data-my-methods': '0' }, 'None yet. A method you record is kept as a record of roles; it is used by hand until rules are written for it.'));
    },
    // MY METHODS · a method the designer records: a name and its roles, kept with the project. Recorded, not executable: no rule
    // builds candidates for it, so a community of it is started by hand from the Database with those roles declared.
    myMethods() { const d = this.ui.project.d; return Array.isArray(d.methods) ? d.methods : []; },
    // the method a community is shown under: the system it was composed from; a community started from one of the designer's
    // own methods says that method (a record of roles), never a built-in system guessed from the names of its roles
    sysOf(m) { const sys = systemOf(m, this.store); if (sys.basis === 'recorded') return sys; const mine = this.myMethods().find((x) => (x.used || []).includes(m.id)); return mine ? { key: 'own', name: mine.name, basis: 'own', mine: true, note: 'Your recorded method: a record of roles. The plants were chosen by hand; no rule builds candidates from it.' } : sys; },
    myMethodFrom(mixId) { const m = this.s.mix(mixId), f = this.methodForm; if (!m || !f) return; const roles = (m.roles && m.roles.length ? m.roles.map((r) => r.name) : [...new Set(m.members.map((x) => x.role))]).filter((r) => r && r !== 'Unassigned'); f.from = mixId; f.name = f.name || `${m.name} · method`; f.roles = roles.join(', '); f.note = `Roles taken from the saved community “${m.name}” (revision ${m.revision}).`; },
    myMethodForm() { const h = this.h, f = this.methodForm, ui = this.ui, s = this.s; const inp = (k, ph, w) => { const i = h('input', { type: 'text', placeholder: ph, style: `flex:${w}`, ['data-method-' + k]: '', oninput: (e) => { f[k] = e.target.value; } }); i.value = f[k] || ''; return i; };
      return h('div', { class: 'methodform', 'data-method-form': f.id || 'new' }, h('div', { class: 'cap' }, f.id ? 'Edit my method' : f.adapted ? 'Adapt a built-in method' : f.from ? 'A method from a saved community' : 'Record a method'), f.from ? h('select', { 'aria-label': 'Saved community', onchange: (e) => { f.name = ''; this.myMethodFrom(e.target.value); ui.refresh(); } }, s.palette.map((id) => h('option', { value: id, selected: id === f.from }, (s.mix(id) || {}).name || id))) : null, h('div', { class: 'row' }, inp('name', 'Name of the method', 2), inp('roles', 'Roles, separated by commas', 3)), h('div', { class: 'row' }, inp('note', 'Source or note (optional)', 1), h('button', { onclick: () => { this.methodForm = null; ui.refresh(); } }, 'Cancel'), h('button', { class: 'green', 'data-method-save': '', onclick: () => this.saveMyMethod() }, f.id ? 'Save' : 'Record')));
    },
    saveMyMethod() { const f = this.methodForm, pr = this.ui.project, name = String(f.name || '').trim().slice(0, 60), roles = [...new Set(String(f.roles || '').split(',').map((r) => r.trim()).filter(Boolean))].slice(0, 8); if (!name || !roles.length) { this.note = { kind: 'warn', text: 'A method needs a name and at least one role.' }; this.ui.refresh(); return; }
      const rec = { name, roles: roles.map((r) => ({ id: r.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: r, required: false })), note: String(f.note || '').trim().slice(0, 240) || null }, list = this.myMethods();
      if (f.id && list.some((x) => x.id === f.id)) pr.d.methods = list.map((x) => (x.id === f.id ? { ...x, ...rec, updatedAt: new Date().toISOString() } : x));
      else pr.d.methods = list.concat([{ id: 'my.' + Date.now().toString(36), ...rec, from: f.from || null, adaptedFrom: f.adapted || null, state: 'recorded', recordedAt: new Date().toISOString() }]);
      pr.touch('methods'); this.methodForm = null; this.note = { kind: 'info', text: f.id ? `“${name}” saved.` : `“${name}” recorded as your method. It is a record of roles: plants are chosen by hand.` }; this.ui.refresh(); },
    removeMyMethod(id) { const pr = this.ui.project; pr.d.methods = this.myMethods().filter((x) => x.id !== id); pr.touch('methods'); this.ui.refresh(); },
    startMyMethod(id) { const M = this.myMethods().find((x) => x.id === id); if (!M) return; return this.openDb({ mode: 'select', title: `Plants for “${M.name}”`, subtitle: `Your recorded method · roles: ${M.roles.map((r) => r.name).join(', ')}`, doneLabel: 'Customize selected', onDone: (ids, d) => { const made = this.createFromPlants(ids, d); if (!made) return; try { const live = this.s.mix(made.id); this.s.apply({ label: `roles of ${M.name}`, mixId: live.id, expectRevision: live.revision, edit: { type: 'set_roles', roles: M.roles.concat([{ id: 'unassigned', name: 'Unassigned', required: false }]) } }); live.rationale = live.rationale || null; this.s.save(); const pr = this.ui.project; pr.d.methods = this.myMethods().map((x) => (x.id === M.id ? { ...x, used: [...new Set([...(x.used || []), live.id])] } : x)); pr.touch('methods'); } catch { /* the community stays as it was started */ } this.ui.refresh(); } }); },

    // ---- the Plants entry: Database -> Customize ------------------------------------------------------------------------
    plantsEntry() { return this.openDb({ mode: 'select', title: 'Plant Database', doneLabel: 'Customize selected', onDone: (ids, d) => this.createFromPlants(ids, d) }); },
    // a community of the designer's own plants: no method, no role forced on a plant (every member starts "Unassigned"), no arrangement assumed
    createFromPlants(ids, detail = null) {
      const s = this.s, st = this.store, list = (ids || []).filter((id) => st.plant(id)); if (!list.length) return null;
      const name = list.length === 1 ? short(((st.plant(list[0]).commonNames || [])[0]) || st.plant(list[0]).name) : `Own selection · ${list.length} plants`;
      const made = this.act(() => s.create({ name, members: list.map((id) => ({ plant: { id }, role: 'Unassigned', weight: 1 })) }), null);
      if (made) { const c = detail && detail.conflicts ? detail.conflicts.length : 0; this.say(`Started “${made.name}” from the Database`); this.open(made.id, 'site'); this.note = { kind: c ? 'warn' : 'info', text: `Your own selection, saved to My Palette as a draft. Choose Area, Row or Pattern beside the Concept Plan.${c ? ` ${c} plant${c === 1 ? ' is' : 's are'} known not to fit part of this scope: kept as you chose, shown under Site fit.` : ''}` }; this.ui.refresh(); }
      return made;
    },
    // Add and Replace of Customize, through the same Database. The choice comes back as a trial of the open community.
    dbAdd(m, role = null) {
      const have = m.members.map((x) => x.plantId), cover = m.members.some((x) => x.proportion && x.proportion.intent === 'cover');
      return this.openDb({ mode: 'add', context: { mixId: m.id, role, have, scope: m.scope, system: (m.structureRef || {}).id || null }, onDone: (ids) => { const add = ids.filter((id) => !have.includes(id)); if (!add.length) return;
        const R = role || ((m.roles || []).length ? null : 'Unassigned'), rn = (i) => R || ((m.roles || [])[0] || {}).name || 'Unassigned', share = cover ? Math.round(100 / (m.members.length + add.length)) / 100 : null;
        const ops = add.map((id, i) => ({ type: 'add_member', plant: { id }, role: rn(i), ...(cover ? { coverShare: share } : { weight: 1 }) }));
        this.propose(() => ({ label: add.length === 1 ? `add ${short((this.store.plant(add[0]) || {}).name)}` : `add ${add.length} plants`, mixId: m.id, expectRevision: m.revision, edit: ops.length === 1 ? ops[0] : { type: 'batch', ops } })); } });
    },
    dbReplace(m, x) {
      return this.openDb({ mode: 'replace', single: true, context: { mixId: m.id, memberId: x.id, role: x.role, have: m.members.map((q) => q.plantId), scope: m.scope, system: (m.structureRef || {}).id || null }, onDone: (ids) => { const id = ids[0]; if (!id || id === x.plantId) return; this.propose(() => { const nm = (this.store.plant(id) || {}).name || id, T = this.s.planReplace(m.id, x.id, nm); T.label = `replace ${short(x.plantName || (this.store.plant(x.plantId) || {}).name || x.plantId)} with ${short(nm)}`; return T; }); } });
    },
  });
}
