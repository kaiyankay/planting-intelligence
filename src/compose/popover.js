// FINAL CORRECTIONS · Composition · THE CONTEXTUAL POPOVER.
//
//   Canvas is for editing. The inspector is for reading. The assistant is for decision support.
//
// One small panel, anchored on the plan to what is selected: an empty position the engine reported (an X) or a placed plant.
// It stands under the object, follows it while the camera moves, flips above it near the lower edge, stays clear of the side
// panels, the toolbar and the command bar, and there is never more than one. A click on blank ground or Escape closes it.
//
//   an X        Replace plant · Adjust position · Ask AI · Keep opening      (only what the reason and the engine allow)
//   a plant     Replace · Move · Delete
//   a trial     what it changes, in one line · Back · Discard · Apply          (the page's one trial: this.refine)
//
// NOTHING NEW IS COMPUTED HERE. Every entry calls an operation this stage already had: the Knowledge Assist candidates
// (assist.js · swapData / swapTry), the substitution of a pattern (previewReplace with pointUnfit), the exchange of picked
// plants (previewSwapPlants), the values of a placement (edit.js · editTry), a kept gap (project.keepGap), Move and Delete.
// EACH ENTRY SAYS ITS REAL SCOPE: a pattern and a row are set by their lattice and their line, so a plant from the records
// replaces the species in the whole placement and a spacing sets out every point again. That is said on the entry, never
// passed off as a change of this one position. What the offline engine cannot do for one position is said as such.
import { PlaceError } from '../place/index.js';
import { MixError } from '../mix/util.js';
import { esc, f2, plural, short, WHY, KIND_WORD } from './shared.js';

const ONE_POS = 'This position only. Every other plant of this placement stays where it is; the mix it came from is not changed.';

const ICON = {
  replace: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 14V8M8 8C8 5.5 6 4 3.5 4 3.5 6.5 5.5 8 8 8ZM8 10c0-2 1.6-3.4 4.5-3.4C12.5 9 10.6 10 8 10Z"/></svg>',
  move: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.8v12.4M1.8 8h12.4M8 1.8 6.2 3.6M8 1.8l1.8 1.8M8 14.2l-1.8-1.8M8 14.2l1.8-1.8M1.8 8l1.8-1.8M1.8 8l1.8 1.8M14.2 8l-1.8-1.8M14.2 8l-1.8 1.8"/></svg>',
  ask: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 2.5 8.3 6.2 12 7.5 8.3 8.8 7 12.5 5.7 8.8 2 7.5 5.7 6.2ZM12.6 2.2l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5Z"/></svg>',
  keep: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.2" class="fill"/></svg>',
  del: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 4.5h9M6.5 4.5V3h3v1.5M4.6 4.5l.6 8.5h5.6l.6-8.5M7 7v4M9 7v4"/></svg>',
};
const m2 = (v) => (typeof v === 'number' ? v.toFixed(2) + ' m' : null);
const COND = { light: 'Light', moisture: 'Soil moisture', drainage: 'Drainage', ph: 'Soil pH', slope: 'Slope', canopy: 'Canopy' };

const popover = {
  // ================================================================ state
  popClose({ keepSel = false } = {}) { if (!this.pop) return; const P = this.pop; this.pop = null; this._popHtml = null; if (this.swap && this.swap.pop) this.swap = null; if (!keepSel && P.kind === 'issue' && this.issue && this.issue.quiet) this.issue = null; const el = this.$('#cmppop'); if (el) { el.hidden = true; el.innerHTML = ''; } },
  // a click on an X of the plan: the position is marked and its menu opens under it. The camera stays where it is, and so
  // does the inspector: the selection of a bed or a placement is not changed by looking at one position.
  issuePick(id, i) {
    const a = this.P.plan.get(id), u = this.issueList(a)[i]; if (!u) return; this.closeModal(); if (this.tool !== 'select') this.setTool('select');
    const same = this.issue && this.issue.asgId === id && this.issue.i === i, panel = same && !this.issue.quiet;
    this.issue = { asgId: id, i, quiet: !panel }; this.plantId = null; this.picks = []; this.moving = false; this.replacing = false; this.swap = null; this.edit = null; this.ui.layerSel = this.ui.layerSel || null;
    this.pop = { kind: 'issue', view: 'menu' }; this.ui.refresh();
  },
  // the world position the popover hangs on, and how far below it the panel starts (metres): -> { x, y, r } or null
  popAnchor() {
    const T = this.pop, P = this.P; if (!T || !P) return null;
    if (T.kind === 'trial') return T.at || null;
    if (T.kind === 'issue') { const I = this.issueNow(); return I ? { x: I.u.x, y: I.u.y, r: 0 } : null; }
    const f = this.plantId ? P.find(this.plantId) : null; return f ? { x: f.q.x, y: f.q.y, r: f.q.radiusM || 0 } : null;
  },

  // ================================================================ what the engine reported, in one line
  issueFacts(I) {
    const u = I.u, a = I.a, T = u.tried || [], d = (T.find((t) => t.memberId === I.due) || T[0] || u).detail || {}, nm = I.due ? this.memberName(a.mixId, I.due) : null, who = nm || 'the plant';
    if (u.reason === 'edge' && m2(d.distanceM)) return `${m2(Math.max(0, d.distanceM))} available · ${who} needs ${m2(d.neededM)}`;
    if ((u.reason === 'neighbour' || u.reason === 'own' || u.reason === 'obstacle') && m2(d.distanceM)) return `${m2(d.distanceM)} to ${u.reason === 'obstacle' ? 'the trunk' : 'the plant there'} · ${m2(d.neededM)} needed`;
    if (u.reason === 'fixed_element') return m2(d.distanceM) ? `${m2(d.distanceM)} to a kept element · ${m2(d.neededM)} needed` : 'On a kept element of the site';
    if (u.reason === 'environment') { const bad = Object.entries(d.checks || {}).filter(([, v]) => v === 'not_supported').map(([k]) => (COND[k] || k).toLowerCase()); return `${who}: ${bad.length ? bad.join(', ') + ' recorded here does not suit it' : 'the recorded conditions do not suit it'}`; }
    if (u.reason === 'unknown_environment') return `No record says ${who} fits here`;
    return nm ? `${nm} was due here` : '';
  },
  // the room the engine measured at the position, as a radius (the same reading the candidates are sorted by)
  issueRoom(I) { const d = ((I.u.tried || []).find((t) => t.memberId === I.due) || {}).detail || {}, mm = (this.s.mix(I.a.mixId) || { members: [] }).members.find((x) => x.id === I.due), r0 = I.radiusM || (mm && typeof mm.radiusM === 'number' ? mm.radiusM : 0);
    return typeof d.distanceM === 'number' && typeof d.neededM === 'number' ? (I.u.reason === 'edge' ? Math.max(0, d.distanceM) : r0 ? Math.max(0, r0 - (d.neededM - d.distanceM)) : null) : null; },
  // which entries one reason has: each is something this stage can really do for it
  issueCan(I) { const a = I.a, u = I.u, placed = this.state(a.id).state === 'placed', kept = !!this.P.gapDecision(a.id, u);
    return { kept, replace: !kept && placed && !!I.due, adjust: !kept && placed && !['environment', 'unknown_environment', 'neighbour', 'obstacle', 'fixed_element'].includes(u.reason) }; },

  // ================================================================ ONE POSITION takes a plant of its own
  // The mix of the placement, in a copy that belongs to this placement alone, gains one member: the plant chosen for the empty
  // position. Its share is nothing: it is not a plant of the mix, it stands where the designer put it. A plant the mix already
  // holds needs no copy at all.
  posVariant(a, dueId, plantId, spreadM = null) {
    const s = this.s, src = s.mix(a.mixId), np = s.store.plant(plantId); if (!src || !np) return null; const nn = (np.commonNames || [])[0] || short(np.name), has = src.members.find((m) => m.plantId === plantId); if (has) return { mixId: src.id, memberId: has.id, plantName: nn, own: true };
    const due = src.members.find((m) => m.id === dueId) || src.members[0], base = `${short(src.name).replace(/ \((with|edited)[^)]*\)( \d+)?$/, '')} (with ${nn} at one position)`, taken = new Set(s.mixes.map((x) => x.name)); let name = base, k = 2; while (taken.has(name)) name = `${base} ${k++}`;
    let v = null; try { v = s.duplicate(src.id, name); const before = new Set(s.mix(v.id).members.map((m) => m.id));
      s.apply({ label: `add ${nn} for one position`, mixId: v.id, expectRevision: v.revision, edit: { type: 'add_member', plant: { id: plantId }, role: due.role, ...(due.roleId ? { roleId: due.roleId } : {}), weight: 0 } });
      const mem = () => s.mix(v.id).members.find((m) => !before.has(m.id)), id = mem().id; let x = mem();
      if (x && !(x.radiusM > 0) && x.sizeOptions && x.sizeOptions.radiusM && x.sizeOptions.radiusM.length) { const O = x.sizeOptions.radiusM, o = O.find((q) => q.tier === 'regional') || O[0]; s.apply({ label: 'choose a recorded spread', mixId: v.id, expectRevision: s.mix(v.id).revision, edit: { type: 'set_parameter', memberId: id, field: 'radiusM', value: o.radiusM, refs: o.claimIds || [o.claimId], note: 'one of the recorded values, taken when the plant was set at one position in Composition; the sources differ' } }); }
      x = mem(); if (x && !(x.radiusM > 0) && spreadM > 0) s.apply({ label: 'state a spread', mixId: v.id, expectRevision: s.mix(v.id).revision, edit: { type: 'set_parameter', memberId: id, field: 'radiusM', value: Math.round((spreadM / 2) * 1000) / 1000, note: `half of a spread of ${spreadM} m stated by the designer in Composition; no source records one; a design choice, not a plant fact` } });
      if (this.mixTurns(v.id, { propose: true, confirm: true }) < 0) throw new MixError('NOT_READY', 'its values could not be recorded');
      this.ui.mix.save(); this.sync(); return { mixId: v.id, memberId: id, plantName: nn, name, own: false }; }
    catch (e) { if (!(e instanceof MixError)) throw e; if (v) { try { s.remove(v.id); this.ui.mix.save(); this.sync(); } catch { /* nothing to take back */ } } this.toast('This plant cannot be set here: ' + e.message, 'warn'); return null; }
  },
  // the trial: the chosen plant at the reported position, everything else as it stands (project.previewPlaceAt)
  posTry({ plantId = null, memberId = null, spreadM = null } = {}) {
    const I = this.issueNow(), P = this.P; if (!I) return; const a = I.a, old = I.due ? this.memberName(a.mixId, I.due) : null;
    const V = memberId ? { mixId: a.mixId, memberId, plantName: this.memberName(a.mixId, memberId) || 'the plant', own: true } : this.posVariant(a, I.due, plantId, spreadM); if (!V) return this.ui.refresh();
    this.holdLayerLocks(); this.trialView = 'trial'; let pv = null; try { pv = P.previewPlaceAt(a.id, V.mixId, V.memberId, { x: I.u.x, y: I.u.y, reason: I.u.reason, planned: I.due || null }); } catch (e) { if (!(e instanceof PlaceError)) throw e; pv = { ok: false, id: a.id, note: e.message, reasons: [e.message] }; }
    this.plantId = null; this.issue = null; this.asgId = a.id;
    this.refine = { id: a.id, drawing: false, pts: [], within: null, preview: pv, swap: { ...(this.swap || {}), asgId: a.id, variantId: V.own ? null : V.mixId, plantId, position: true, oldName: old ? `${old} (empty)` : 'Empty position', newName: V.plantName } }; this.swap = null;
    if (!pv.ok) this.toast(pv.note || 'This cannot be applied: ' + (pv.reasons || []).join('; '), 'warn'); this.ui.refresh();
  },

  // ================================================================ the candidates of the Knowledge Assist, as compact rows
  popSwapOpen(asgId, memberId, from, at) {
    const P = this.P, a = P.plan.get(asgId); if (!a || !memberId) return false;
    if (this.state(asgId).state === 'stale') { this.toast('This placement is out of date. Re-check it first; then its plants can be changed.', 'warn'); return false; }
    if (this.asgLocked && this.asgLocked(a)) { this.toast(`${short(a.mixName)} has a locked layer: its plants are not replaced. Unlock it in Layers first.`, 'warn'); return false; }
    this.swapDrop(); this.swapSweep(); this.swap = { asgId, memberId, from, at, more: false, pop: true, fromPlant: this.plantId || null, fromIssue: this.issue ? { ...this.issue } : null }; return true;
  },
  // a plant of a mix in a popover list: scientific name, then common name (the Database's two lines)
  popMemberName(mixId, memberId, fallback = null) { const m = (this.s.mixes || []).find((k) => k.id === mixId), x = m && m.members.find((y) => y.id === memberId); return x ? this.swapName({ plantId: x.plantId, name: x.plantName || x.plantId, common: null }) : `<b>${esc(fallback || this.memberName(mixId, memberId) || 'A plant of the mix')}</b>`; },
  popRecords() {
    const S = this.swap, D = S && S.pop ? this.swapData() : null; if (!D) return ''; const { a, R } = D, nm = this.memberName(a.mixId, S.memberId) || short(R.old.name), r = this.P.result(a.id), n0 = r && r.ok ? (r.counts.byMember.find((b) => b.memberId === S.memberId) || {}).count || 0 : 0;
    const room = S.at && typeof S.at.roomM === 'number' ? S.at.roomM : null, small = (row) => (room === null || !row.radiusM ? null : row.radiusM <= room + 1e-6), rowsAll = room === null ? R.rows : [...R.rows.filter((x) => small(x)), ...R.rows.filter((x) => !small(x))], nSmall = room === null ? null : R.rows.filter((x) => small(x)).length, FIT = { supported: 'fits here', unknown: 'fit unknown here', not_supported: 'known not to fit here' };
    const rows = rowsAll.slice(0, S.more ? 12 : 4).map((row) => { const here = S.at ? this.fitAt(row.plantId, S.at) : null, sm = small(row), why = [row.radiusM ? `spread ${f2(row.radiusM * 2)} m` : '', sm === null ? '' : sm ? 'small enough here' : 'too wide here', here ? FIT[here] : '', row.role && row.role.because.length ? row.role.because[0] : '', row.regional ? '' : 'no regional record'].filter(Boolean).slice(0, 3).join(' · ');
      return `<div class="poprow" data-cmp-popcand="${esc(row.plantId)}"><span>${this.swapName(row)}<small>${esc(why)}</small></span><button type="button" data-act="popTry" data-how="records" data-plant="${esc(row.plantId)}" title="The engine places it beside the design. Nothing changes until you apply it.">Try</button></div>`; }).join('');
    const scope = S.from === 'issue' ? 'Set at this position only. The plants around it stay.' : `Replaces ${esc(nm)} in this whole ${a.pattern === 'area_fill' ? 'fill' : KIND_WORD[a.pattern] ? esc(String(KIND_WORD[a.pattern]).toLowerCase()) : 'placement'}${n0 ? ` · ${plural(n0, 'plant')}` : ''}`;
    const none = !R.rows.length ? `<p class="popnote warn" data-cmp-popnone>${esc(R.none || 'No other plant of this form has a spread on record.')}</p>` : nSmall === 0 ? `<p class="popnote warn" data-cmp-popnone>None on record is small enough for this position: it has room for a spread of ${f2(room * 2)} m.</p>` : '';
    return `<div class="popsec" data-cmp-poprecords="${R.rows.length}"><div class="poplabel">From the records</div><p class="popscope">${scope}</p>${none}${rows}${!S.more && rowsAll.length > 4 ? `<button type="button" class="poplink" data-act="popMore">${rowsAll.length - 4} more</button>` : ''}</div>`;
  },
  // which plants of the mix of this placement pass AT THIS POSITION (the solver's own tests on the one point; nothing changes)
  popHere(I) {
    const P = this.P, a = I.a, key = [P.rev, a.id, I.i].join('|'); if (this._popHere && this._popHere.key === key) return this._popHere.v; const mix = this.s.mix(a.mixId), v = [];
    for (const m of mix ? mix.members : []) { try { const pv = P.previewPlaceAt(a.id, a.mixId, m.id, { x: I.u.x, y: I.u.y, reason: I.u.reason, planned: I.due || null }, { dry: true }); if (pv && pv.ok) v.push({ memberId: m.id, radiusM: pv.radiusM, fit: pv.fit }); } catch (e) { if (!(e instanceof PlaceError)) throw e; } }
    this._popHere = { key, v }; return v;
  },
  // a pattern: what "the next plant of the mix takes the point" would do AT THIS POINT, read from the engine's own preview
  popSubstitute(I) {
    const P = this.P, a = I.a; if (a.pattern !== 'points' || (a.options && a.options.pointUnfit === 'substitute')) return null; const key = [P.rev, a.id, I.i].join('|'); if (this._popSub && this._popSub.key === key) return this._popSub.v;
    let v = null; try { const pv = P.previewReplace(a.id, a.mixId, [], { label: 'look at the substitution', options: { pointUnfit: 'substitute' }, resolveAll: true });
      if (pv && pv.ok) { const before = this.issueList(a).length, after = pv.result.points ? pv.result.points.unfilled.length : 0, q = pv.result.plants.find((p) => Math.hypot(p.x - I.u.x, p.y - I.u.y) < 0.02) || null; v = { before, after, taken: before - after, here: q ? { memberId: q.memberId, radiusM: q.radiusM } : null }; } else v = { failed: (pv && (pv.note || (pv.reasons || []).join('; '))) || 'the engine refused it' }; }
    catch (e) { if (!(e instanceof PlaceError)) throw e; v = { failed: e.message }; }
    this._popSub = { key, v }; return v;
  },

  // ================================================================ the panel
  popHtml() {
    const T = this.pop, P = this.P; if (!T || !P) return '';
    const head = (title, sub, eyebrow = '') => `<div class="pophead">${eyebrow ? `<small>${esc(eyebrow)}</small>` : ''}<b>${esc(title)}</b>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`, back = (label) => `<button type="button" class="popback" data-act="popView" data-view="menu">‹ ${esc(label)}</button>`;
    const item = (icon, label, attrs, { note = '', off = false, danger = false } = {}) => `<button type="button" class="popitem${danger ? ' danger' : ''}" ${attrs} ${off ? 'disabled' : ''}>${ICON[icon]}<span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span><i aria-hidden="true">›</i></button>`;

    // ---- a trial stands on the plan: its outcome in one line, and the ways out of it
    if (T.kind === 'trial') { const R = this.refine, pv = R && R.preview; if (!pv) return ''; const W = R.swap || {}, d = pv.ok ? pv.added.length - pv.removed.length : 0, a = P.plan.get(R.id);
      const what = W.edit ? W.newName : W.oldName && W.newName ? `${W.oldName} → ${W.newName}` : a ? short(a.mixName) : 'Trial', E = pv.ok && pv.replace && pv.replace.delta && pv.replace.delta.empty && pv.replace.delta.empty.before !== null ? pv.replace.delta.empty : null, line = pv.ok ? `${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)} plants · ${pv.kept} stay${E ? ` · empty positions ${E.before} → ${E.after}` : ` · ${pv.added.length} placed anew`}` : (pv.note || (pv.reasons || []).join('; ') || 'this cannot be applied');
      return `<div class="popbody" data-cmp-pop="trial" data-ok="${pv.ok ? 1 : 0}">${head(what.charAt(0).toUpperCase() + what.slice(1), line, 'Trial · not applied')}${T.scope ? `<p class="popscope">${esc(T.scope)}</p>` : ''}<div class="popbtns"><button type="button" data-act="popBack" data-cmp-popback>‹ Back</button><button type="button" data-act="refineDiscard" data-cmp-popdiscard>Discard</button><button type="button" class="primary" data-act="refineApply" data-cmp-popapply ${pv.ok ? '' : 'disabled'}>Apply</button></div></div>`; }

    // ---- an empty position the engine reported
    if (T.kind === 'issue') { const I = this.issueNow(); if (!I) return ''; const a = I.a, u = I.u, C = this.issueCan(I), nm = I.due ? this.memberName(a.mixId, I.due) : null, title = WHY[u.reason] || u.reason, facts = this.issueFacts(I), row = a.pattern === 'row', n = this.issueList(a).length;
      if (T.view === 'replace' && C.replace) { const room = this.issueRoom(I), S = this.popSubstitute(I), sn = S && S.here ? this.memberName(a.mixId, S.here.memberId) : null;
        const H = this.popHere(I), hereRows = H.slice(0, 4).map((h) => `<div class="poprow" data-cmp-pophere="${esc(h.memberId)}"><span>${this.popMemberName(a.mixId, h.memberId)}<small>passes here${h.radiusM ? ` · spread ${f2(h.radiusM * 2)} m` : ''}${h.fit === 'supported' ? '' : ' · fit unknown here'}</small></span><button type="button" data-act="popTry" data-how="here" data-member="${esc(h.memberId)}">Try</button></div>`).join('');
        const whole = a.pattern === 'points' && !(a.options && a.options.pointUnfit === 'substitute') && S && !S.failed && S.taken > 1 ? `<button type="button" class="poplink" data-act="popTry" data-how="mix" data-cmp-popsub>Or let the next plant of the mix take ${S.taken} of the ${plural(S.before, 'empty point')}…</button>` : '';
        const mix = `<div class="popsec" data-cmp-popmix="${H.length}"><div class="poplabel">From this mix</div>${H.length ? `<p class="popscope">Set at this position only.</p>${hereRows}` : `<p class="popnote" data-cmp-popmixnone>No plant of this mix passes at this position.</p>`}${whole}</div>`;
        return `<div class="popbody wide" data-cmp-pop="issue-replace">${back('Replace plant')}${head(nm ? `${nm} was due here` : 'Replace plant', room !== null ? `Room for a spread of up to ${f2(room * 2)} m` : facts)}${mix}${this.popRecords()}<div class="popsec" data-cmp-popdbsec><div class="poplabel">From the Plant Database</div><button type="button" class="poplink" data-act="popDb" data-cmp-popdb>Search every plant on record…</button><p class="popscope">The same Database as in Planting Strategy. The plant you choose is tried at this position only, beside the design.</p></div></div>`; }
      if (T.view === 'adjust' && C.adjust) { const r = P.result(a.id), g = r && r.geometry && r.geometry.grid ? r.geometry.grid : null, all = r && r.ok ? r.plants.length + n : n;
        const body = row ? `<p class="popnote">A row follows its line and its order: one position is not moved alone.</p><div class="popitems">${item('move', 'Spacing along this row…', 'data-act="popValues"', { note: 'every plant of the row is set out again' })}${item('replace', 'Draw the line again…', 'data-act="issueAgain"', { note: 'the result is shown before it replaces anything' })}</div>`
          : `<p class="popnote">A pattern follows its lattice: one point is not moved alone.</p><form class="popfield" data-cmp-popgrid onsubmit="return false"><label>Grid spacing <input type="text" inputmode="decimal" value="${g ? esc(String(Math.round(g.spacingM * 1000) / 1000)) : ''}" data-pop-grid aria-label="Grid spacing of this pattern, metres"> m</label><button type="button" data-act="popTry" data-how="grid">Try</button></form><p class="popscope">Sets out all ${plural(all, 'point')} of this pattern again. The bed is not changed.</p><button type="button" class="poplink" data-act="popValues">Spread and spacing of its plants…</button>`;
        return `<div class="popbody" data-cmp-pop="issue-adjust">${back('Adjust layout')}${head(title, facts)}${body}</div>`; }
      if (T.view === 'ask') { const X = this.askContext(I), live = !!(this.ui.provider && this.ui.provider.live), kv = (k, v) => (v ? `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>` : '');
        return `<div class="popbody wide" data-cmp-pop="issue-ask">${back('Ask AI')}${head(title, facts)}<div class="poplabel">Goes with the question, with the reason above</div><table class="popkv" data-cmp-popctx><tbody>${kv('Position', `${X.position.x.toFixed(2)}, ${X.position.y.toFixed(2)} m · ${X.site.bed || ''}`)}${kv('Plant due', X.intendedPlant ? `${X.intendedPlant.name}${X.intendedPlant.spreadM ? ` · spread ${f2(X.intendedPlant.spreadM)} m` : ''}` : 'none')}${kv('Placement', `${X.assignment.mix} · ${X.assignment.mode}${X.assignment.gridM ? ` · grid ${f2(X.assignment.gridM)} m` : ''}`)}${kv('Conditions here', X.site.conditionsLine)}</tbody></table>
<form class="popfield col" onsubmit="return false"><input type="text" data-pop-ask placeholder="What should be considered here?" aria-label="Question for the assistant about this position" value="${esc(T.text || '')}"><button type="button" data-act="popAskSend" data-cmp-popasksend>${live ? 'Ask' : 'Keep question'}</button></form>${T.kept ? `<p class="popnote" data-cmp-popkept><b>Kept with the project, not answered.</b> No model is connected in this build: nothing was searched and nothing here was repaired.</p>` : `<p class="popnote">${live ? 'The assistant answers with a proposal you review; it is applied only as a trial.' : 'Offline: the question and this context are kept with the project. No model reads them.'}</p>`}</div>`; }
      // the menu
      const d = C.kept ? P.gapDecision(a.id, u) : null;
      return `<div class="popbody" data-cmp-pop="issue" data-reason="${esc(u.reason)}">${head(title, facts)}<div class="popitems">${C.kept ? `<p class="popnote" data-cmp-popkeptgap>Left empty · your decision${d && d.at ? ' · ' + esc(new Date(d.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })) : ''}</p>${item('keep', 'Reopen', 'data-act="popReopen"')}` : `${C.replace ? item('replace', 'Replace plant', 'data-act="popView" data-view="replace" data-cmp-popreplace') : ''}${C.adjust ? item('move', 'Adjust layout', 'data-act="popView" data-view="adjust" data-cmp-popadjust') : ''}${item('ask', 'Ask AI', 'data-act="popView" data-view="ask" data-cmp-popask')}${item('keep', 'Leave empty', 'data-act="popKeep" data-cmp-popkeep')}`}</div></div>`; }

    // ---- a placed plant (or several, with Shift)
    const f = this.plantId ? P.find(this.plantId) : null; if (!f) return ''; const { a, q } = f, ids = this.picked(), n = ids.length, st = this.styleOf(q), nm = st.common || short(st.latin || q.name), ed = P.editable(q.id), area = a.pattern === 'area_fill';
    if (this.moving) return `<div class="popbody" data-cmp-pop="plant-move">${head(nm, 'Click the new position on the plan. Green passes the tests, red does not.', 'Moving')}<div class="popbtns"><button type="button" data-act="move" data-cmp-popmovecancel>Cancel</button></div></div>`;
    if (T.view === 'replace') { const C = area ? this.swapChoices() : null, rows = C ? C.rows.map((x) => { const s2 = this.styles(a.mixId).get(x.memberId) || {}, name = s2.common || short(s2.latin || this.memberName(a.mixId, x.memberId) || x.memberId), ok = x.check.ok;
        return `<div class="poprow" data-cmp-popmember="${esc(x.memberId)}" data-ok="${ok ? 1 : 0}"><span>${this.popMemberName(a.mixId, x.memberId, name)}<small>${x.radiusM ? `spread ${f2(x.radiusM * 2)} m · ` : ''}${ok ? (x.check.fit === 'unknown' ? 'passes here · fit unknown' : 'passes here') : esc(String(x.check.note || 'does not pass here').replace(/^.*cannot stand (there|where they are) as this plant: /, 'no: '))}</small></span>${ok ? `<button type="button" data-act="popTry" data-how="member" data-member="${esc(x.memberId)}">Try</button>` : ''}</div>`; }).join('') : '';
      const mix = `<div class="popsec" data-cmp-popmix><div class="poplabel">From this mix · ${n === 1 ? 'this position only' : `these ${n} positions only`}</div>${area ? rows || '<p class="popnote">This mix has no other plant.</p>' : `<p class="popnote">${a.pattern === 'row' ? 'The plants of a row follow its order' : 'The plants of a pattern follow its lattice'}: one is not exchanged alone.</p>`}</div>`;
      return `<div class="popbody wide" data-cmp-pop="plant-replace">${back('Replace')}${head(n === 1 ? nm : plural(n, 'plant'), `${this.P.targetLabel(a)} · ${short(a.mixName)}`)}${mix}${this.swap && this.swap.pop ? this.popRecords() : `<div class="popsec"><div class="poplabel">From the records</div><button type="button" class="poplink" data-act="popRecordsOpen" data-cmp-poprecordsopen>Candidates for the role of ${esc(nm)}…</button><p class="popscope">Replaces ${esc(nm)} in this whole placement, not only here.</p></div>`}</div>`; }
    const moveNote = n > 1 ? 'one plant at a time' : ed.ok ? '' : (ed.note || 'cannot be moved');
    // A PLACED PLANT IS LOOKED AT, NOT EDITED. What it is, where it comes from, how it stands here. Changes are made on the brush
    // (Quick Edit) or at a marked position (the red ×); Move and Delete stay in the toolbar as auxiliary tools.
    const mem = (this.s.mix(a.mixId) || { members: [] }).members.find((x) => x.id === q.memberId) || {}, FITW = { supported: 'fits the recorded conditions here', unknown: 'fit not known here', not_supported: 'recorded conditions do not fit here' }, kv = (k, v) => (v ? `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>` : '');
    void moveNote;
    return `<div class="popbody" data-cmp-pop="plant" data-cmp-popinfo data-n="${n}">${n === 1 ? `<div class="pophead pn"><small>Plant</small>${this.swapName({ plantId: q.plantId, name: st.latin || q.name, common: st.common || null })}</div>` : head(plural(n, 'plant'), short(a.mixName))}${n === 1 ? `<table class="popkv" data-cmp-popfacts><tbody>${kv('Spread', `${f2(q.radiusM * 2)} m`)}${kv('Height', q.heightM > 0 ? `${f2(q.heightM)} m` : 'not on record')}${kv('Role', mem.role && mem.role !== 'Unassigned' ? mem.role : '')}${kv('Brush', `${short(a.mixName)} · ${KIND_WORD[a.pattern] || a.pattern}`)}${kv('Bed', this.P.targetLabel(a))}${kv('Here', FITW[q.fit] || '')}</tbody></table>` : ''}<p class="popscope">A click shows a plant. To change the planting, use Quick Edit on its brush; a position the engine left empty is marked with a red ×.</p><div class="popbtns"><button type="button" data-act="quickEdit" data-id="${esc(this.baseMix ? this.baseMix(a.mixId) : a.mixId)}" data-cmp-popquick>Quick Edit brush…</button></div></div>`;
  },
  renderPop() {
    const el = this.$('#cmppop'); if (!el) return; if (this.pop && this.pop.kind === 'trial' && !(this.refine && this.refine.preview)) this.pop = null; if (this.pop && this.pop.kind === 'plant' && !this.picked().length) this.pop = null;
    const html = this.pop && this.tool === 'select' && !this.schedOpen ? this.popHtml() : ''; if (!html) { if (this.pop) this.popClose(); el.hidden = true; if (el.innerHTML) el.innerHTML = ''; this._popHtml = null; return; }
    if (html !== this._popHtml) { el.innerHTML = html; this._popHtml = html; } el.hidden = false; this.popPlace();
  },
  // every frame: under the object, inside the free part of the plan, above it when there is no room below
  popPlace() {
    const el = this.$('#cmppop'); if (!el || el.hidden || !this.pop) return; const A = this.popAnchor(), sc = this.ui.scene; if (!A) return; const wr = this.work.getBoundingClientRect(), s = sc.project(A.x, A.y, sc.zAt(A.x, A.y));
    const box = (sel) => { const e = this.$(sel); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width && r.height ? r : null; }, L = box('#cmpleft'), TL = box('#cmpbar'), R = box('#cmpright'), B = box('#cmptools'), TR = box('#cmptrial'), N = box('#cmpdock') || box('#cmpcmd');
    /* the workbench: the tool strip stands at the left, the view bar at the top, the dock at the bottom; the popover keeps clear of each */
    const x0 = Math.max(L ? L.right - wr.left : 0, TL ? TL.right - wr.left : 0) + 8, x1 = (R ? R.left - wr.left : wr.width) - 8, y0 = Math.max(B ? B.bottom - wr.top : 0, TR ? TR.bottom - wr.top : 0) + 8, y1 = (N ? N.top - wr.top : wr.height) - 8;
    const out = s[0] < x0 - 4 || s[0] > x1 + 4 || s[1] < y0 - 30 || s[1] > y1 + 4 || s[2] > 1; el.style.visibility = out ? 'hidden' : ''; if (out) return;
    const w = el.offsetWidth, h = el.offsetHeight, gap = Math.min(64, Math.max(0, A.r) * (sc.camera.zoom || 1)) + 15; let left = s[0] - w / 2, top = s[1] + gap, side = 'below';
    if (top + h > y1 && s[1] - gap - h >= y0) { top = s[1] - gap - h; side = 'above'; }
    left = Math.max(x0, Math.min(left, x1 - w)); top = Math.max(y0, Math.min(top, y1 - h));
    const key = Math.round(left) + ':' + Math.round(top) + side; if (key === this._popKey) return; this._popKey = key; el.style.left = Math.round(left) + 'px'; el.style.top = Math.round(top) + 'px'; el.dataset.side = side;
  },

  // ================================================================ Ask AI: the position goes with the question
  // The request as a provider will receive it. Read from the engine's report and the site model; nothing is inferred.
  askContext(I) {
    const P = this.P, a = I.a, u = I.u, T = u.tried || [], d = (T.find((t) => t.memberId === I.due) || T[0] || u).detail || {}, mm = (this.s.mix(a.mixId) || { members: [] }).members.find((x) => x.id === I.due) || null, r = P.result(a.id), g = r && r.geometry && r.geometry.grid ? r.geometry.grid : null, bed = this.ui.ws.bedAt(u.x, u.y) || this.bed(a.bedIds[0]) || null;
    let cond = {}; try { const fr = P.E.fragAt(u.x, u.y); cond = (fr && fr.conditions) || {}; } catch { cond = {}; }
    // a condition as the site model names it, said with its unit (sunHours 5.7 -> "sun 5.7 h"); the values are not touched
    const say = (k, v) => { const u = /Pct$/.test(k) ? ' %' : /Deg$/.test(k) ? '°' : /Hours$/.test(k) ? ' h' : /M$/.test(k) ? ' m' : '', w = COND[k] || k.replace(/(Pct|Deg|Hours|M)$/, '').replace(/^dist/, 'to ').replace(/([a-z])([A-Z])/g, '$1 $2'); return `${w.toLowerCase()} ${typeof v === 'number' ? Math.round(v * 10) / 10 : v}${typeof v === 'number' ? u : ''}`; };
    const line = Object.entries(cond).filter(([k, v]) => v !== null && v !== undefined && typeof v !== 'object' && k !== 'elevationM').slice(0, 6).map(([k, v]) => say(k, v)).join(' · ');
    return { kind: 'placement_repair', selected: { type: 'empty_position', assignmentId: a.id, index: I.i }, position: { x: u.x, y: u.y, ...(typeof u.arcM === 'number' ? { alongLineM: u.arcM } : {}) },
      intendedPlant: mm ? { memberId: mm.id, plantId: mm.plantId, name: this.memberName(a.mixId, mm.id) || short(mm.plantName), spreadM: typeof mm.radiusM === 'number' ? mm.radiusM * 2 : null, heightM: mm.heightM ?? null } : null,
      assignment: { id: a.id, mixId: a.mixId, mix: short(a.mixName), mode: KIND_WORD[a.pattern] || a.pattern, pattern: a.pattern, gridM: g ? g.spacingM : null, layout: g ? g.layout || null : null, options: a.options || {} },
      site: { bedId: bed ? bed.bedId : null, bed: bed ? short(bed.name || bed.bedId) : null, conditions: cond, conditionsLine: line || 'none recorded at this position' },
      failure: { reason: u.reason, word: WHY[u.reason] || u.reason, detail: d, alsoTried: T.filter((t) => t.memberId !== I.due).map((t) => ({ memberId: t.memberId, reason: t.reason })) },
      clearance: { availableM: typeof d.distanceM === 'number' ? Math.max(0, d.distanceM) : null, requiredM: typeof d.neededM === 'number' ? d.neededM : null },
      answerAs: 'a proposal the designer reviews; applied only as a trial of the placement engine' };
  },
  askSend() {
    const I = this.issueNow(), el = this.$('#cmppop [data-pop-ask]'), text = el ? el.value.trim() : ''; if (!I || !this.pop) return; const X = { ...this.askContext(I), text, at: Date.now() };
    (this._askLog || (this._askLog = [])).push(X); this.cmd.context = X; this.pop.text = text; this.pop.kept = true;
    this.ui.project.note('composition', `Question kept for the assistant at an empty position (${(WHY[I.u.reason] || I.u.reason).toLowerCase()}${X.intendedPlant ? ', ' + X.intendedPlant.name + ' due' : ''}) in ${this.P.targetLabel(I.a)}${text ? ': ' + text : ''}. The model is off; nothing was searched.`);
    this.ui.refresh();
  },

  // ================================================================ the actions of this file
  // a trial started from the popover keeps the place it was started from, so Apply / Discard stand there and Back returns
  _popTrial(scope, run) {
    const A = this.popAnchor(), from = { kind: this.pop.kind, view: this.pop.view, issue: this.issue ? { ...this.issue } : null, picks: this.picked(), swap: this.swap && this.swap.pop ? { ...this.swap, _key: null, data: null } : null };
    if (this.refine) { this.toast('Apply or discard the trial first.', 'warn'); return; } run();
    if (this.refine && this.refine.preview && A) { this.pop = { kind: 'trial', at: A, from, scope }; this._popHtml = null; } this.ui.refresh();
  },
  popBack() {
    const T = this.pop; if (!T || T.kind !== 'trial') return; const W = this.refine && this.refine.swap, F = T.from; this.refine = null; if (W && W.variantId) this.swapDrop(W.variantId); this.trialView = 'trial'; this.edit = null;
    if (F.kind === 'issue' && F.issue) { this.issue = F.issue; this.plantId = null; this.picks = []; } else { this.picks = F.picks.filter((id) => this.P.find(id)); this.plantId = this.picks[this.picks.length - 1] || null; }
    this.swap = F.swap ? { ...F.swap } : null; this.pop = { kind: F.kind, view: F.view }; this._popHtml = null; this.ui.refresh();
  },
  popRun(act, d, el) {
    const T = this.pop;
    switch (act) {
      case 'popView': { if (!T) return true; const v = d.view; if (v === 'menu') { if (this.swap && this.swap.pop) this.swap = null; T.view = 'menu'; T.kept = false; return this.ui.refresh(), true; }
        if (T.kind === 'issue' && v === 'replace') { const I = this.issueNow(); if (!I || !I.due || !this.popSwapOpen(I.a.id, I.due, 'issue', { x: I.u.x, y: I.u.y, roomM: this.issueRoom(I) })) return true; }
        T.view = v; this.ui.refresh(); if (v === 'ask') { const i = this.$('#cmppop [data-pop-ask]'); if (i) i.focus(); } return true; }
      case 'popRecordsOpen': { const f = this.plantId ? this.P.find(this.plantId) : null; if (f) this.popSwapOpen(f.a.id, f.q.memberId, 'plant', { x: f.q.x, y: f.q.y }); this.ui.refresh(); return true; }
      case 'popDb': { const I = this.issueNow(), S = this.swap; if (!I || !S || !this.ui.mix || !this.ui.mix.openDb) return true; const a = I.a, nm = this.memberName(a.mixId, S.memberId) || 'the plant', kind = a.pattern === 'area_fill' ? 'fill' : String(KIND_WORD[a.pattern] || 'placement').toLowerCase();
        this.ui.mix.openDb({ mode: 'position', single: true, title: 'A plant for this position', subtitle: `${WHY[I.u.reason] || I.u.reason} · ${nm} was due here`, doneLabel: 'Try at this position', context: { mixId: a.mixId, memberId: S.memberId, scope: this.s.mix(a.mixId) ? this.s.mix(a.mixId).scope : null, position: { bedId: a.bedIds[0], x: I.u.x, y: I.u.y, roomM: this.issueRoom(I), reason: WHY[I.u.reason] || I.u.reason, insteadOf: nm } },
          onDone: (ids) => { if (!ids || !ids[0] || !this.pop || !this.issueNow()) return; this._popTrial(ONE_POS, () => this.posTry({ plantId: ids[0] })); } }); return true; }
      case 'popMore': if (this.swap) this.swap.more = true; this.ui.refresh(); return true;
      case 'popKeep': this.gapKeep(); this.popClose(); this.ui.refresh(); return true;
      case 'popReopen': this.gapReopen(); if (this.pop) this.pop.view = 'menu'; this.ui.refresh(); return true;
      case 'popValues': { const I = this.issueNow(); this.popClose({ keepSel: true }); if (I) { this.issue = null; this.editStart(I.a.id); } return true; }
      case 'popAskSend': this.askSend(); return true;
      case 'popBack': this.popBack(); return true;
      case 'popTry': { if (!T) return true; const P = this.P;
        if (d.how === 'records' && T.kind === 'issue') { if (this.issueNow()) this._popTrial(ONE_POS, () => this.posTry({ plantId: d.plant })); return true; }
        if (d.how === 'here') { if (this.issueNow()) this._popTrial(ONE_POS, () => this.posTry({ memberId: d.member })); return true; }
        if (d.how === 'records') { const S = this.swap, a = S ? P.plan.get(S.asgId) : null; if (!a) return true; const nm = this.memberName(a.mixId, S.memberId) || 'the plant'; this._popTrial(`Every ${nm} of this ${a.pattern === 'area_fill' ? 'fill' : String(KIND_WORD[a.pattern] || 'placement').toLowerCase()} is replaced, not only this position.`, () => this.swapTry(d.plant)); return true; }
        if (d.how === 'mix') { const I = this.issueNow(); if (!I) return true; this._popTrial('Set for the whole pattern: every empty point where the plant due cannot stand.', () => this.run('subTry', { id: I.a.id })); return true; }
        if (d.how === 'member') { this._popTrial(this.picked().length === 1 ? 'This position only. Every other plant stays where it is.' : 'The picked positions only. Every other plant stays where it is.', () => this.swapPickedTry(d.member)); return true; }
        if (d.how === 'grid') { const I = this.issueNow(), inp = this.$('#cmppop [data-pop-grid]'), v = inp ? Number(String(inp.value).trim().replace(',', '.')) : NaN; if (!I) return true; const r = P.result(I.a.id), g = r && r.geometry && r.geometry.grid ? r.geometry.grid.spacingM : null;
          if (!(v > 0) || v > 20) { this.toast('Give the grid spacing in metres.', 'warn'); if (inp) inp.focus(); return true; } if (g !== null && Math.abs(v - g) < 1e-6) { this.toast('This is the spacing the pattern has now.', 'warn'); if (inp) inp.focus(); return true; }
          this._popTrial(`Grid ${f2(v)} m: every point of this pattern is set out again.`, () => { const A = I.a.id; this.issue = null; this.editStart(A); if (this.edit) { this.edit.grid = String(v); this.editTry(); } }); return true; }
        return true; }
      // the page's own ways out of a trial: the popover goes with it
      case 'refineApply': case 'refineDiscard': if (T && T.kind === 'trial') { this.pop = null; this._popHtml = null; } return false;
      case 'refineAgain': if (T && T.kind === 'trial') { this.popBack(); return true; } return false;
      case 'deletePlants': if (T && T.kind === 'plant') { this.pop = null; this._popHtml = null; } return false;
      default: return false;
    }
  },
};
export function installPopover(C) { for (const [k, fn] of Object.entries(popover)) C.prototype[k] = fn; }
