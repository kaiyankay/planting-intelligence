// R3.3 · Phase 04 · A PLACED ASSIGNMENT STAYS EDITABLE.
//
// The designer opens the placement in hand and changes what it was placed with: the spread a plant is given, the spacing
// between plants, the density of the fill, the ground shares, the grid of a pattern. Nothing of this sends them back to
// Intention & Mix, and nothing of it touches the mix in My Palette or any other placement.
//
//   values of a plant (spread, spacing, share)   a LOCAL VERSION of the mix is made through the mix session (the same edit
//                                                 operations Customize uses) and named "<mix> (edited · <bed>)"
//   density, grid spacing                        options of this assignment alone
//
// The engine then places the assignment again beside the design (project.previewReplace): Original / Trial on the plan, the
// counts before and after by plant, Apply or Discard, and Undo after Apply. Other assignments are not read and not written.
// An ESTIMATE (src/place/estimate.js) is shown while the values are typed, so that a spread that would give two hundred
// plants per square metre is seen before anything is placed.
//
// FINAL · TWO WAYS TO CHANGE A PLACED AREA FILL, chosen in the panel and said in words:
//   Preserve layout   only the plants whose values change are set out again; every other plant stays where it is
//   Redistribute      the whole placement is set out again; kept (locked) plants and excluded areas stay
// QUICK EDIT (a button on every card of My Palette) opens the same fields without a visit to Intention & Mix. With a placement
// of that mix selected it is the edit of that placement (a trial, then Apply). With none it edits the values of the mix: an
// estimate on real ground while typing, then saved as a mix of My Palette. Saving a mix and changing a placement are two
// separate acts: a save never touches a placement, and a mix that is placed is never overwritten (a new mix is saved).
import { PlaceError, estimatePlacement, layerOf, LAYER_WORD, DENSE_PER_M2 } from '../place/index.js';
import { MixError } from '../mix/util.js';
import { hasShare } from '../mix/shape.js';
import { esc, f1, f2, plural, short, KIND_WORD, LOCAL_RE, kindWord, isOne } from './shared.js';

const num = (v) => { const t = String(v ?? '').trim().replace(',', '.'); if (!t) return null; const n = Number(t); return Number.isFinite(n) ? n : null; };
const r3 = (v) => Math.round(v * 1000) / 1000, pc = (v) => Math.round(v * 100) + ' %';
export const DENSITIES = [[1, 'As the spacing says'], [0.75, 'Three quarters'], [0.5, 'Half as dense'], [0.25, 'A quarter']];
const centreOf = (x) => (x.spacing && typeof x.radiusM === 'number' ? (x.spacing.kind === 'edge_gap_m' ? 2 * x.radiusM + x.spacing.valueM : x.spacing.valueM) : null);
const explicitSpacing = (x) => { const c = centreOf(x); return c !== null && Math.abs(c - 2 * x.radiusM) > 1e-6 ? c : null; };

const edit = {
  spacingOf(mixId, memberId) { const m = this.s.mix(mixId), x = m ? m.members.find((q) => q.id === memberId) : null; return x ? centreOf(x) : null; },
  isLocal(mixId) { const m = this.s.mix(mixId); return !!(m && m.copiedFrom && LOCAL_RE.test(m.name)); },
  // the values of a placement, as text fields: what stands now
  editStart(asgId) {
    const P = this.P, a = P.plan.get(asgId), src = a ? this.s.mix(a.mixId) : null, r = a ? P.result(a.id) : null; if (!a || !src) return; if (this.refine) { this.toast('Apply or discard the trial first.', 'warn'); return; }
    const m = {}; for (const x of src.members.filter(hasShare)) m[x.id] = { spread: typeof x.radiusM === 'number' && x.radiusM > 0 ? String(r3(x.radiusM * 2)) : '', spacing: explicitSpacing(x) !== null ? String(r3(explicitSpacing(x))) : '', share: x.proportion && x.proportion.intent === 'cover' ? String(Math.round(x.proportion.value * 1000) / 10) : '' };
    const g = r && r.geometry && r.geometry.grid ? r.geometry.grid : null;
    this.edit = { asgId, mixId: a.mixId, m, density: String((a.options && a.options.packingRatio) || 1), grid: a.pattern === 'points' && g ? String(r3(g.spacingM)) : '', mode: 'preserve' };
    this.swap = null; this.plantId = null; this.picks = []; this.replacing = false; this.issue = null; this.asgId = asgId; this.bedId = a.bedIds[0]; this.ui.refresh();
  },
  // the mix a placement was made from (a local version points back to it)
  baseMix(mixId) { const m = this.s.mix(mixId); return m && m.copiedFrom && LOCAL_RE.test(m.name) ? (m.copiedFrom.mixId || m.copiedFrom) : mixId; },
  placementsOf(mixId) { return this.P.plan.list.filter((a) => a.mixId === mixId || this.baseMix(a.mixId) === mixId); },
  quickEdit(mixId) {
    const P = this.P, src = this.s.mix(mixId); if (!src) return; if (this.refine) { this.toast('Apply or discard the trial first.', 'warn'); return; }
    const sel = this.asgId ? P.plan.get(this.asgId) : null, mine = sel && (sel.mixId === mixId || this.baseMix(sel.mixId) === mixId) && this.state(sel.id).state === 'placed';
    if (this.tool !== 'select') this.setTool('select'); if (mine) return this.editStart(sel.id);
    const m = {}; for (const x of src.members.filter(hasShare)) m[x.id] = { spread: typeof x.radiusM === 'number' && x.radiusM > 0 ? String(r3(x.radiusM * 2)) : '', spacing: explicitSpacing(x) !== null ? String(r3(explicitSpacing(x))) : '', share: x.proportion && x.proportion.intent === 'cover' ? String(Math.round(x.proportion.value * 1000) / 10) : '' };
    this.edit = { asgId: null, mixId, m, density: '1', grid: '', mode: 'preserve' }; this.swap = null; this.plantId = null; this.picks = []; this.replacing = false; this.issue = null; this.ui.layerSel = null; this.ui.refresh();
  },
  // real ground for the estimate of a mix that is not being placed: the bed that is looked at, whole; else a plain 100 m²
  quickGround() { const b = this.bed(); return b && b.areaM2 > 0 ? { areaM2: b.areaM2, label: `${short(b.name || b.bedId)} · ${f1(b.areaM2)} m², whole bed` } : { areaM2: 100, label: 'per 100 m²' }; },
  // the members of the placement's mix with the values typed, for the estimate and the table
  editRows(E = this.edit) {
    const a = E.asgId ? this.P.plan.get(E.asgId) : null, mixId = a ? a.mixId : E.mixId, src = this.s.mix(mixId), st = this.styles(mixId);
    return src.members.filter(hasShare).map((x) => { const v = E.m[x.id] || {}, sp = num(v.spread), sc = num(v.spacing), sh = num(v.share), plant = this.s.store.plant(x.plantId) || {}, cover = !!(x.proportion && x.proportion.intent === 'cover'), s = st.get(x.id) || {};
      return { id: x.id, x, name: s.common || short(s.latin || x.plantName || x.plantId), color: s.color || '#9aa893', spreadM: sp > 0 ? sp : null, spacingM: sc > 0 ? sc : null, cover, share: cover ? (sh !== null && sh >= 0 ? sh / 100 : x.proportion.value) : x.weight,
        layer: layerOf({ growthForm: plant.growthForm, heightM: x.heightM }), was: { spreadM: typeof x.radiusM === 'number' ? x.radiusM * 2 : null, spacingM: explicitSpacing(x), share: cover ? x.proportion.value : null } }; });
  },
  editEstimate(E = this.edit) {
    const a = this.P.plan.get(E.asgId), r = this.P.result(a.id), g = r && r.geometry && r.geometry.grid ? r.geometry.grid : null;
    return estimatePlacement({ kind: a.pattern, areaM2: a.pattern === 'row' ? null : a.areaM2, lengthM: a.pattern === 'row' ? a.line.lengthM : null, members: this.editRows(E), packingRatio: num(E.density) || 1, gridM: num(E.grid), layout: (g && g.layout) || 'square' });
  },
  // one line that says what a placement would come to; shared with the values review before a first placement
  estimateHtml(est, { now = null, open = 0, ground = null } = {}) {
    const head = `<div class="eyebrow">Estimate · before placing${ground ? ' · ' + esc(ground) : ''}</div>`;
    if (!est.ok) return `<div class="estimate" data-cmp-estimate="open">${head}<p class="small" data-cmp-estopen>${open || est.missing.length ? `${plural(open || est.missing.length, 'spread')} still open: a count, a density and a cover follow as soon as ${(open || est.missing.length) === 1 ? 'it is' : 'they are'} decided.` : 'Not enough is stated to estimate a count.'}</p></div>`;
    const dens = est.perM2 !== null ? [est.perM2 >= 10 ? String(Math.round(est.perM2)) : f1(est.perM2), 'per m²'] : est.perM !== undefined ? [f1(est.perM), 'per metre'] : ['', ''], sp = est.byMember.map((b) => b.spacingM).filter((v) => v > 0), lo = sp.length ? Math.min(...sp) : null, hi = sp.length ? Math.max(...sp) : null;
    const lay = est.layers.filter((L) => L.layer !== 'all').map((L) => `${LAYER_WORD[L.layer] || 'one plane'} ${pc(L.coverShare)}`).join(' · ') || (est.layers[0] && !est.overlap ? `crowns ${pc(est.layers[0].coverShare)} of the ground` : '');
    return `<div class="estimate${est.dense ? ' dense' : ''}" data-cmp-estimate="${est.count}">${head}<div class="estrow"><div><b data-cmp-estcount>${est.count.toLocaleString('en')}</b><span class="small">plants, about</span></div><div><b data-cmp-estdensity>${esc(dens[0])}</b><span class="small">${esc(dens[1])}</span></div>${lo !== null ? `<div><b data-cmp-estspacing>${lo === hi ? f2(lo) : f2(lo) + '–' + f2(hi)}</b><span class="small">m centre to centre</span></div>` : ''}${now !== null ? `<div><b>${now.toLocaleString('en')}</b><span class="small">placed now</span></div>` : ''}</div>${lay ? `<p class="small" data-cmp-estcover>Cover: ${esc(lay)}.</p>` : ''}${est.overlap ? '<p class="small warn">A spread is wider than the grid: neighbouring crowns overlap.</p>' : ''}${est.dense ? `<p class="small warn" data-cmp-dense>More than ${DENSE_PER_M2} plants per m², about ${f2(Math.sqrt(1 / est.perM2))} m apart. The count follows 1 ÷ spread²: a wider spread, a wider spacing or a lower density brings it down.</p>` : ''}<p class="minor">${open ? `${plural(open, 'spread')} still open. ` : ''}${esc(est.note)}</p></div>`;
  },
  // the fields of one mix, shared by the edit of a placement and by Quick Edit
  editTable(rows, E, est, { pts = false } = {}) {
    const cover = rows.some((x) => x.cover), tot = rows.filter((x) => x.cover).reduce((s, x) => s + x.share, 0), byId = new Map((est.byMember || []).map((b) => [b.id, b]));
    const inp = (id, field, val, ph, label) => `<input type="text" inputmode="decimal" class="edin" value="${esc(val)}" placeholder="${esc(ph)}" data-change="editSet" data-member="${esc(id)}" data-field="${field}" aria-label="${esc(label)}">`;
    const body = rows.map((x) => { const v = E.m[x.id], b = byId.get(x.id); return `<tr data-cmp-editrow="${esc(x.id)}"><td><i class="dot" style="background:${x.color}"></i>${esc(x.name)}${x.layer ? `<span class="lay">${esc(LAYER_WORD[x.layer])}</span>` : ''}</td><td>${inp(x.id, 'spread', v.spread, '–', `Spread of ${x.name}, metres`)}</td>${pts ? '' : `<td>${inp(x.id, 'spacing', v.spacing, x.spreadM ? f2(x.spreadM) : '–', `Spacing of ${x.name}, centre to centre, metres`)}</td>`}${cover ? `<td>${x.cover ? inp(x.id, 'share', v.share, '', `Ground share of ${x.name}, per cent`) : ''}</td>` : ''}<td class="n">${b ? b.count.toLocaleString('en') : '–'}</td></tr>`; }).join('');
    return `<table class="ptable edt"><thead><tr><th>Plant</th><th title="The full width one plant is given">Spread m</th>${pts ? '' : '<th title="Centre to centre between two plants. Empty: the plants touch (spacing = spread)">Spacing m</th>'}${cover ? '<th title="Share of the ground">Share %</th>' : ''}<th class="n" title="Estimated count">≈</th></tr></thead><tbody>${body}</tbody></table>
<p class="small edkey" data-cmp-edkey><b>Spread</b> is the width one plant is given. <b>Spacing</b> is centre to centre between two plants; empty means they touch.${pts ? ' <b>Grid</b> is the lattice of this pattern, set below.' : ' The grid of a Pattern is set where it is placed, not in the mix.'}</p>${cover && Math.abs(tot - 1) > 0.005 ? `<p class="small" data-cmp-editshares>The shares add up to ${pc(tot)}; the ones you did not change are scaled so that they make 100 %.</p>` : ''}`;
  },
  // QUICK EDIT of a mix of My Palette, with no placement in hand
  quickPanel() {
    const E = this.edit, P = this.P, src = this.s.mix(E.mixId); if (!src) { this.edit = null; return this.inspPlanting(); }
    const rows = this.editRows(E), G = this.quickGround(), est = estimatePlacement({ kind: 'area_fill', areaM2: G.areaM2, lengthM: null, members: rows, packingRatio: 1, gridM: null, layout: 'square' }), used = this.placementsOf(E.mixId), placed = used.filter((a) => this.state(a.id).state === 'placed');
    const list = placed.map((a) => `<button class="wide left" data-act="editAsg" data-id="${a.id}" data-cmp-quickasg="${a.id}" title="The values of this placement, tried beside the design first"><span>${esc(P.targetLabel(a))}${this.isLocal(a.mixId) ? ' · local version' : ''}</span><span class="minor">${plural(P.result(a.id).plants.length, 'plant')} · edit ›</span></button>`).join('');
    return `<div class="section edit" data-cmp-quick="${esc(E.mixId)}"><button class="link" data-act="editBack">← Back</button><h2 style="margin-top:12px">${esc(short(src.name))}</h2><div class="eyebrow">Quick edit · My Palette</div><p class="minor">The values this mix is placed with. No visit to Intention &amp; Mix is needed.</p>
${this.editTable(rows, E, est)}
${this.estimateHtml(est, { ground: G.label })}
${placed.length ? `<div class="eyebrow">Placed with this mix · ${placed.length}</div><div class="issuerows">${list}</div><p class="small" data-cmp-quickused>${placed.length === 1 ? 'This placement stays' : 'These placements stay'} as ${placed.length === 1 ? 'it is' : 'they are'} when the values are saved. Open one to change it: a trial first, then Apply.</p>` : ''}
<div class="inline">${used.length ? `<button class="primary" data-act="quickSave" data-how="copy" data-cmp-quicksave="copy" title="A new mix with these values is added to My Palette. ${esc(short(src.name))} and what is placed with it stay as they are.">Save as a new mix</button>` : `<button class="primary" data-act="quickSave" data-how="same" data-cmp-quicksave="same" title="Nothing is placed with this mix yet: its values are changed in My Palette">Save to this mix</button><button data-act="quickSave" data-how="copy" data-cmp-quicksave="copy" title="A new mix with these values; this one stays as it is">Save as a new mix</button>`}<button data-act="editBack">Cancel</button></div><p class="minor">${used.length ? `${esc(short(src.name))} is placed, so it is not overwritten: the values are saved as a new mix.` : 'Saving changes no bed and no placement.'}</p></div>`;
  },
  quickSave(how) {
    const E = this.edit, s = this.s, src = E && !E.asgId ? s.mix(E.mixId) : null; if (!src) return; const { ops } = this.editOps(this.editRows(E), E, 'My Palette'); if (!ops.length) { this.toast('No value was changed.', 'warn'); return; }
    if (this.placementsOf(src.id).length) how = 'copy'; let target = src, made = null, name = src.name;
    try { if (how === 'copy') { const base = `${src.name} (revised)`, taken = new Set(s.mixes.map((x) => x.name)); name = base; let k = 2; while (taken.has(name)) name = `${base} ${k++}`; made = s.duplicate(src.id, name); target = made; }
      s.apply({ label: 'values changed in Composition (Quick Edit)', mixId: target.id, expectRevision: target.revision, edit: ops.length > 1 ? { type: 'batch', ops } : ops[0] });
      if (this.mixTurns(target.id, { propose: true, confirm: true }) < 0) throw new MixError('NOT_READY', 'the values could not be recorded'); this.ui.mix.save(); this.sync(); }
    catch (e) { if (!(e instanceof MixError)) throw e; if (made) { try { s.remove(made.id); this.ui.mix.save(); this.sync(); } catch { /* nothing to take back */ } } this.toast('These values cannot be used: ' + e.message, 'warn'); return; }
    this.edit = null; this._styles.clear(); this.toast(how === 'copy' ? `${name} saved in My Palette · ${short(src.name)} and every placement are unchanged` : `${short(src.name)} saved with the new values · no placement was changed`);
    this.ui.project.note('composition', how === 'copy' ? `Quick Edit: ${name} saved from ${short(src.name)}` : `Quick Edit: values of ${short(src.name)} changed`); this.ui.refresh();
  },
  // what was typed, as edit operations of the mix session (the operations Customize uses)
  editOps(rows, E, where) {
    const ops = [], changed = new Set(); let sharesChanged = false;
    for (const x of rows) { const v = E.m[x.id];
      if (x.spreadM !== null && (x.was.spreadM === null || Math.abs(x.spreadM - x.was.spreadM) > 1e-6)) { ops.push({ type: 'set_parameter', memberId: x.id, field: 'radiusM', value: r3(x.spreadM / 2), note: `half of a spread of ${x.spreadM} m stated for ${where} in Composition; a design choice, not a plant fact` }); changed.add(x.id); }
      if (String(v.spacing).trim() === '' ? x.was.spacingM !== null : x.spacingM !== null && (x.was.spacingM === null || Math.abs(x.spacingM - x.was.spacingM) > 1e-6)) { const sp = x.spreadM || x.was.spreadM; ops.push({ type: 'set_parameter', memberId: x.id, field: 'spacing', value: x.spacingM !== null ? { kind: 'center_to_center_m', valueM: r3(x.spacingM) } : { kind: 'edge_gap_m', valueM: 0 }, note: x.spacingM !== null ? `${x.spacingM} m centre to centre, stated for ${where} in Composition` : `plants touch (spacing = spread${sp ? ' ' + sp + ' m' : ''}), stated for ${where} in Composition` }); changed.add(x.id); }
      if (x.cover && Math.abs(x.share - x.was.share) > 0.0005) sharesChanged = true; }
    if (sharesChanged) { const fixed = rows.filter((x) => x.cover && Math.abs(x.share - x.was.share) > 0.0005), free = rows.filter((x) => x.cover && !fixed.includes(x)), f = fixed.reduce((t, x) => t + x.share, 0), o = free.reduce((t, x) => t + x.share, 0), all = rows.filter((x) => x.cover).reduce((t, x) => t + x.share, 0);
      const k = free.length && f < 1 && o > 0 ? (1 - f) / o : null; for (const x of rows.filter((q) => q.cover)) { const nv = Math.round((k !== null ? (fixed.includes(x) ? x.share : x.share * k) : x.share / all) * 10000) / 10000; if (Math.abs(nv - x.was.share) > 0.00005) ops.push({ type: 'set_cover_share', memberId: x.id, coverShare: nv, note: `ground share stated for ${where} in Composition` }); } }
    return { ops, changed, sharesChanged };
  },
  editPanel() {
    const E = this.edit, P = this.P; if (E && !E.asgId) return this.quickPanel(); const a = E ? P.plan.get(E.asgId) : null, r = a ? P.result(a.id) : null; if (!a || !r) { this.edit = null; return this.inspPlanting(); }
    const rows = this.editRows(E), est = this.editEstimate(E), area = a.pattern === 'area_fill', one = isOne(a), pts = a.pattern === 'points' && !one, locks = r.plants.filter((q) => q.locked).length, cuts = typeof P.exclusions === 'function' ? P.exclusions(a.id).length : 0;
    const dens = area ? `<label class="edline"><span>Density</span><select data-change="editSet" data-field="density" data-cmp-editdensity>${DENSITIES.map(([v, t]) => `<option value="${v}" ${Math.abs(v - (num(E.density) || 1)) < 1e-6 ? 'selected' : ''}>${Math.round(v * 100)} % · ${t}</option>`).join('')}</select></label>` : '';
    const grid = pts ? `<label class="edline"><span>Grid spacing</span><span class="numfield"><input type="text" inputmode="decimal" class="edin" value="${esc(E.grid)}" data-change="editSet" data-field="grid" data-cmp-editgrid aria-label="Grid spacing, metres"><i>m</i></span></label>` : '';
    return `<div class="section edit" data-cmp-edit="${esc(a.id)}"><button class="link" data-act="editBack">← Back</button><h2 style="margin-top:12px">${esc(short(a.mixName))}</h2><div class="eyebrow">Edit · this placement only</div><p class="minor">${esc(P.targetLabel(a))} · ${a.pattern === 'row' ? f1(a.line.lengthM) + ' m line' : f1(a.areaM2) + ' m²'} · ${esc(kindWord(a) || a.pattern)}. My Palette keeps the mix as it is.</p>
${this.editTable(rows, E, est, { pts })}${dens}${grid}
<p class="small" data-cmp-editmode="auto">${area ? `How far a change reaches is decided by the engine and said with the trial: a changed spread or spacing sets only those plants out again and every other plant stays; a share or the density sets the whole placement out again${locks || cuts ? ` (${[locks ? plural(locks, 'kept plant') : '', cuts ? plural(cuts, 'excluded area') : ''].filter(Boolean).join(' and ')} stay${locks + cuts === 1 ? 's' : ''})` : ''}.` : one ? 'One plant, set by hand: it stays at its position and is tested there again with the new values. A fill around it makes room where a neighbour would now stand too close; its other plants stay.' : `${pts ? 'A pattern is set by its lattice' : 'A row is set by its line and its order'}: every position is set out again with the new values.`}</p>
${this.estimateHtml(est, { now: r.plants.length })}
<div class="inline"><button class="primary" data-act="editTry" data-cmp-edittry>Try these values</button><button data-act="editBack">Cancel</button></div><p class="minor">Original and Trial are shown on the plan before anything is applied. Other placements are not read and not changed.</p></div>`;
  },
  // the edit as a trial beside the design
  editTry() {
    const E = this.edit, P = this.P, s = this.s, a = E ? P.plan.get(E.asgId) : null, src = a ? s.mix(a.mixId) : null; if (!a || !src) return;
    const rows = this.editRows(E), where = P.targetLabel(a), { ops, changed, sharesChanged } = this.editOps(rows, E, where), redo = false;
    const dNow = (a.options && a.options.packingRatio) || 1, d = num(E.density) || 1, options = Math.abs(d - dNow) > 1e-6 ? { packingRatio: d } : null, r = P.result(a.id), gNow = r && r.geometry && r.geometry.grid ? r.geometry.grid.spacingM : null, g = num(E.grid), gridSpacingM = a.pattern === 'points' && g > 0 && (gNow === null || Math.abs(g - gNow) > 1e-6) ? r3(g) : null;
    // Redistribute with the values as they are: the placement set out again as it stands (the engine's own refine, a trial)
    if (!ops.length && !options && gridSpacingM === null) { if (redo) { this.edit = null; return this.run('redistribute', { id: a.id }); } this.toast('No value was changed.', 'warn'); return; }
    let variantId = null, name = null;
    if (ops.length) { const base = `${short(src.name.replace(LOCAL_RE, ''))} (edited in ${short(where)})`, taken = new Set(s.mixes.map((x) => x.name)); name = base; let k = 2; while (taken.has(name)) name = `${base} ${k++}`; let v = null;
      try { v = s.duplicate(src.id, name); s.apply({ label: `values for ${where}`, mixId: v.id, expectRevision: v.revision, edit: ops.length > 1 ? { type: 'batch', ops } : ops[0] }); if (this.mixTurns(v.id, { propose: true, confirm: true }) < 0) throw new MixError('NOT_READY', 'the values could not be recorded'); this.ui.mix.save(); this.sync(); variantId = v.id; }
      catch (e) { if (!(e instanceof MixError)) throw e; if (v) { try { s.remove(v.id); this.ui.mix.save(); this.sync(); } catch { /* nothing to take back */ } } this.toast('These values cannot be used: ' + e.message, 'warn'); return; } }
    const ids = [...changed], resolveAll = redo || sharesChanged || !!options || gridSpacingM !== null, what = [redo ? 'redistributed' : '', changed.size ? `${plural(changed.size, 'plant')} resized or respaced` : '', sharesChanged ? 'shares' : '', options ? `density ${Math.round(d * 100)} %` : '', gridSpacingM !== null ? `grid ${f2(gridSpacingM)} m` : ''].filter(Boolean).join(', ');
    this.holdLayerLocks(); this.trialView = 'trial'; let pv = null;
    // THE REACH OF THE CHANGE IS THE ENGINE'S: first only the plants that changed (the others stay where they are); where that
    // cannot be done, or a share, the density or the grid changed, the whole placement is set out again. The trial says which.
    const tryAs = (all) => { try { return P.previewReplace(a.id, variantId || a.mixId, ids, { label: `change values in ${where} (${what})`, options, gridSpacingM, resolveAll: all }); } catch (e) { if (!(e instanceof PlaceError)) throw e; return { ok: false, id: a.id, note: e.message, reasons: [e.message] }; } };
    let reach = resolveAll ? 'all' : 'changed'; pv = tryAs(resolveAll); if (!pv.ok && !resolveAll && a.pattern === 'area_fill') { const again = tryAs(true); if (again.ok) { pv = again; reach = 'all-fallback'; } }
    const reachWord = a.pattern !== 'area_fill' ? 'every position set out again' : reach === 'changed' ? 'only the changed plants set out again, the others stay' : reach === 'all' ? 'whole placement set out again' : 'whole placement set out again (the changed plants alone did not fit)';
    this.refine = { id: a.id, drawing: false, pts: [], within: null, preview: pv, swap: { asgId: a.id, edit: true, variantId, oldName: short(a.mixName), newName: `${what} · ${reachWord}`, reach, values: E } }; this.edit = null;
    if (!pv.ok) this.toast('This cannot be applied: ' + (pv.note || (pv.reasons || []).join('; ')), 'warn'); this.ui.refresh();
  },
  editApply() {
    const R = this.refine, pv = R && R.preview, W = R && R.swap; if (!pv || !pv.ok || !W) return; this.refine = null; this.trialView = 'trial';
    const r = this.act(() => this.P.commitRefine(pv), `Values changed: ${W.newName} · Undo available`); if (r) { this._styles.clear(); this.swapSweep(); if (this.syncLayerState) this.syncLayerState(); this.ui.project.note('composition', `values changed in ${this.P.targetLabel(this.P.plan.get(pv.id))}: ${W.newName}`); this.ui.refresh(); }
  },
  // back from the trial to the fields, with what was typed
  editAgain() { const W = this.refine && this.refine.swap; if (!W || !W.edit) return; this.refine = null; this.swapDrop(W.variantId); this.trialView = 'trial'; if (W.values) { this.edit = W.values; this.ui.refresh(); } else this.editStart(W.asgId); },
  editRun(act, d) {
    switch (act) {
      case 'editAsg': this.editStart(d.id || this.asgId); return true;
      case 'editBack': this.edit = null; this.ui.refresh(); return true;
      case 'editSet': { const E = this.edit; if (!E) return true; if (d.member) { E.m[d.member] = E.m[d.member] || {}; E.m[d.member][d.field] = String(d.value ?? '').trim(); } else E[d.field] = String(d.value ?? '').trim(); this.ui.refresh(); return true; }
      case 'editTry': this.editTry(); return true;
      // the same values, the other way of changing the placement: the trial is run again
      case 'editRedo': { const W = this.refine && this.refine.swap; if (!W || !W.edit || !W.values) return true; this.refine = null; this.swapDrop(W.variantId); this.trialView = 'trial'; this.edit = W.values; this.edit.mode = d.mode === 'redistribute' ? 'redistribute' : 'preserve'; this.editTry(); return true; }
      case 'editMode': if (this.edit) { this.edit.mode = d.mode === 'redistribute' ? 'redistribute' : 'preserve'; this.ui.refresh(); } return true;
      case 'quickEdit': this.quickEdit(d.id); return true;
      case 'quickSave': this.quickSave(d.how); return true;
      default: return false;
    }
  },
};

export function installEdit(C) { Object.assign(C.prototype, edit); }
