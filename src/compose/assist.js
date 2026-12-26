// R3.2 · Composition · changing the planting where it stands.
//
// REPLACE A PLANT IN PLACE. From a selected plant, from an empty position the engine reported, or from a fill that ended
// short of its mix: the candidates come from the shared Knowledge Assist (src/mix/assist.js), each read on the ground of THIS
// placement. Choosing one makes a variant of the mix (the mix itself is one thing wherever it is placed and is not edited),
// and the engine computes the placement with it beside the design: Original | Trial. Apply commits it as one step; Undo
// takes it back. By default only this placement changes: the plants of the other members stay where they are, and no other
// placement, bed or locked layer is read or written. "Only an area I draw" keeps even this placement, outside that area.
//
// A GAP THAT IS KEPT IS A DECISION. "Leave it as a gap" and "Accept the fill as it ended" are recorded in the Composition
// project with the reason the engine gave, shown as decided, counted apart, and reopened or undone like any step.
import { PlaceError } from '../place/index.js';
import { MixError } from '../mix/util.js';
import { replacementsFor, GROUP_WORD } from '../mix/assist.js';
import { roleFillOf } from '../mix/candidates.js';
import { evalFragment } from '../mix/niche.js';
import { buildMember } from '../mix/member.js';
import { esc, f1, f2, plural, short, KIND_WORD, WHY, LOCAL_RE, kindWord } from './shared.js';
import { nameLinesHtml } from '../mix/plantref.js';

const pc = (v) => Math.round(v * 100) + ' %';
const FIT_WORD = { supported: 'fits here', unknown: 'fit unknown here', not_supported: 'known not to fit here' };

const assist = {
  // the ground of one placement, as the scope context Intention & Mix uses (one bed, several beds, or one zone)
  groundOf(a) { const s = this.s, t = a.target || null; try { return s.context(t && t.kind === 'zone' ? { kind: 'zone', zoneId: t.zoneId } : a.bedIds.length === 1 ? { kind: 'bed', bedId: a.bedIds[0] } : { kind: 'selectedBeds', bedIds: a.bedIds }); } catch { return null; } },
  // the criteria of the member's role, where its mix follows a planting system that states them
  fillOf(mix, x) { try { const st = mix.structureRef ? this.s.store.structure(mix.structureRef) : null, role = st ? st.roles.find((r) => r.id === x.roleId || r.name === x.role) : null; return role ? roleFillOf(this.ui.mix.DIR || null, st, role) : null; } catch { return null; } },

  // ================================================================ replace: candidates
  swapStart(asgId, memberId, from = 'plant', at = null) {
    const P = this.P, a = P.plan.get(asgId); if (!a) return; if (this.state(asgId).state === 'stale') { this.toast('This placement is out of date. Re-check it first; then its plants can be changed.', 'warn'); return; }
    if (!memberId) { const r = P.result(asgId), S = r && r.stopped && r.stopped.memberId; memberId = S || null; } if (!memberId) return;
    if (this.asgLocked && this.asgLocked(a)) { this.toast(`${short(a.mixName)} has a locked layer: its plants are not replaced. Unlock it in Layers first.`, 'warn'); return; }
    this.swapDrop(); this.swapSweep(); this.refine = null; this.moving = false; this.closeModal(); if (this.tool !== 'select') this.setTool('select');
    this.swap = { asgId, memberId, from, at, more: false, fromPlant: this.plantId || null, fromIssue: this.issue ? { ...this.issue } : null }; this.asgId = asgId; this.bedId = a.bedIds[0]; this.ui.refresh();
  },
  swapData() { const S = this.swap, P = this.P; if (!S) return null; const a = P.plan.get(S.asgId), mix = a ? this.s.mix(a.mixId) : null; if (!a || !mix) return null; const key = [a.id, a.mixId, mix.revision, S.memberId, this.s.store.revision].join('|');
    if (S._key !== key) { const ctx = this.groundOf(a), x = mix.members.find((k) => k.id === S.memberId); S._key = key; S.data = x ? replacementsFor(this.s.store, this.s.region, mix, S.memberId, ctx, { fill: this.fillOf(mix, x), limit: 24 }) : null; }
    return S.data ? { a, mix, R: S.data } : null; },
  // one candidate at one position: the engine's own comparison of its recorded tolerances with the fragment there
  fitAt(plantId, at) { if (!at) return null; try { const fr = this.P.E.fragAt(at.x, at.y), m = buildMember(this.s.store, this.s.region, plantId, { id: 'x', weight: 1 }); return fr && m ? evalFragment(m.nicheRules, fr.conditions || {}).combined : null; } catch { return null; } },
  swapPanel() {
    const S = this.swap, D = this.swapData(); if (!D) { this.swap = null; return this.inspPlanting(); } const { a, R } = D, old = R.old, nm = this.memberName(a.mixId, S.memberId) || short(old.name), role = this.roleOf(a.mixId, S.memberId).label, r = this.P.result(a.id), n0 = r && r.ok ? (r.counts.byMember.find((b) => b.memberId === S.memberId) || {}).count || 0 : 0, area = a.pattern === 'row' ? null : a.areaM2;
    const why = S.from === 'issue' ? 'It was due at an empty position and does not fit there.' : S.from === 'fill' ? 'The fill ended early because this plant is known not to fit part of the ground.' : '';
    const fitBar = (f) => (f ? `<span class="fitbar" title="Share of this ground, by the recorded conditions"><i style="width:${f.supported * 100}%" class="ok"></i><i style="width:${f.unknown * 100}%" class="un"></i><i style="width:${f.notSupported * 100}%" class="no"></i></span>` : ''), fitWord = (f) => (f ? [f.supported > 0.005 ? `fits ${pc(f.supported)}` : '', f.unknown > 0.005 ? `unknown ${pc(f.unknown)}` : '', f.notSupported > 0.005 ? `does not fit ${pc(f.notSupported)}` : ''].filter(Boolean).join(' · ') : 'no ground to compare');
    const about = (row) => (a.pattern === 'area_fill' && row.per100M2 && area ? `about ${Math.round((row.per100M2 * area) / 100)} here` : ''), size = (row) => [row.radiusM ? `spread ${f2(row.radiusM * 2)} m` : 'no spread on record', row.heightM ? `height ${f2(row.heightM)} m` : 'height not on record'].join(' · ');
    const room = S.at && typeof S.at.roomM === 'number' ? S.at.roomM : null, small = (row) => (room === null || !row.radiusM ? null : row.radiusM <= room + 1e-6), ordered = room === null ? R.rows : [...R.rows.filter((x) => small(x)), ...R.rows.filter((x) => !small(x))], nSmall = room === null ? 0 : R.rows.filter((x) => small(x)).length;
    const roomNote = room === null || !R.rows.length ? '' : nSmall ? `<p class="small" data-cmp-swaproomnote="${nSmall}">This position has room for a spread of up to ${f2(room * 2)} m: ${plural(nSmall, 'plant')} below ${nSmall === 1 ? 'is' : 'are'} small enough and listed first.</p>` : `<div class="callout warn" data-cmp-swaproomnote="0"><strong>No recorded plant is small enough for this position</strong><p>There is room for a spread of ${f2(room * 2)} m here; the smallest one below needs ${f2(Math.min(...R.rows.filter((x) => x.radiusM).map((x) => x.radiusM)) * 2)} m. Another plant changes the rest of this placement and leaves this position empty. Adjust the spacing instead, or keep the opening.</p><div class="inline"><button class="btn-sm" data-act="swapToEdit" data-cmp-swaptoedit>Adjust spacing…</button><button class="btn-sm" data-act="swapToKeep" data-cmp-swaptokeep>Keep opening</button></div></div>`;
    const rows = (S.more ? ordered : ordered.slice(0, 6)).map((row) => { const here = S.at ? this.fitAt(row.plantId, S.at) : null, sm = small(row);
      return `<div class="swaprow" data-cmp-swaprow="${esc(row.plantId)}"><div class="swaphead pn">${this.swapName(row)}</div><p class="small">${esc(size(row))}${about(row) ? ' · ' + esc(about(row)) : ''}</p>${fitBar(row.fit)}<p class="small">${esc(fitWord(row.fit))}${here ? ` · <b data-cmp-swaphere="${here}">${esc(FIT_WORD[here])}</b>` : ''}${row.regional ? '' : ' · no regional record'}${sm === null ? '' : sm ? ' · <b data-cmp-swaproom="1">small enough for this position</b>' : ' · <span data-cmp-swaproom="0">too wide for this position</span>'}</p>${row.role && row.role.because.length ? `<p class="small">Role: ${esc(row.role.because.slice(0, 2).join('; '))}.</p>` : ''}<div class="inline"><button class="btn-sm${row.fit && row.fit.notSupported > 0.5 ? '' : ' primary'}" data-act="swapTry" data-plant="${esc(row.plantId)}" data-cmp-swaptry title="The engine places it beside the design. Nothing changes until you apply it.">${row.fit && row.fit.notSupported > 0.5 ? 'Try it anyway' : 'Try in this placement'}</button>${a.pattern === 'row' ? '' : `<button class="btn-sm" data-act="swapLocal" data-plant="${esc(row.plantId)}" title="Draw a local area: only there the mix carries this plant. The rest of this placement stays as it is.">Only in an area I draw…</button>`}</div></div>`; }).join('');
    const none = R.rows.length ? '' : `<div class="callout warn" data-cmp-swapnone><strong>No candidate can be placed</strong><p>${esc(R.none || `No other ${GROUP_WORD[old.group] || 'plant of this form'} has a spread on record.`)}${R.withoutSpread.length ? ` ${plural(R.withoutSpread.length, 'plant')} of the same form ${R.withoutSpread.length === 1 ? 'has' : 'have'} none: ${R.withoutSpread.length === 1 ? 'it is' : 'they are'} listed below, to be tried with a spread you state.` : ''}</p></div>`;
    return `<div class="section swap" data-cmp-swap="${a.id}:${esc(S.memberId)}"><button class="link" data-act="swapBack">← Back</button><h2 class="pn" style="margin-top:12px">${old.plantId ? this.swapName(old) : esc(nm)}</h2><div class="eyebrow">Replace · ${esc(role)}</div><p class="minor">${esc(this.P.targetLabel(a))} · ${esc(short(a.mixName))} · ${plural(n0, 'plant')} of it stand here. ${esc(why)}</p>
<div class="callout" data-cmp-swapold><strong>Now</strong><p>${esc(size(old))}${old.fit ? ' · ' + esc(fitWord(old.fit)) : ''}</p>${fitBar(old.fit)}</div>
<div class="inline swapdb"><button class="btn-sm" data-act="swapDb" data-cmp-swapdb title="The shared Plant Database, opened for this role on this ground: search, filter and compare any plant; the one chosen is tried here beside the design.">Choose from the Plant Database…</button></div>
<div class="eyebrow">With a spread on record · ${R.rows.length}${R.total > R.rows.length ? ` of ${R.total}` : ''}</div>${R.widened ? `<p class="small" data-cmp-swapwide>${esc(R.widened)}</p>` : ''}${none}${roomNote}${rows}${!S.more && R.rows.length > 6 ? `<button class="link" data-act="swapMore">Show ${R.rows.length - 6} more</button>` : ''}${R.withoutSpread.length ? `<details class="swapopen" data-cmp-swapnospread ${R.rows.length ? '' : 'open'}><summary>Of the same form, no spread on record · ${R.withoutSpread.length}</summary><p class="small">Each can take the role once you state a spread: your number, a design assumption for this placement, not a plant fact.</p>${R.withoutSpread.map((row) => `<div class="swaprow" data-cmp-swaprow="${esc(row.plantId)}"><div class="swaphead pn">${this.swapName(row)}</div><p class="small">${row.heightM ? `height ${f2(row.heightM)} m` : 'height not on record'} · ${esc(fitWord(row.fit))}${row.regional ? '' : ' · no regional record'}</p>${fitBar(row.fit)}<div class="inline"><label class="numfield">Spread <input type="number" inputmode="decimal" step="0.05" min="0.05" max="20" data-swap-spread="${esc(row.plantId)}" aria-label="Spread of ${esc(row.common || short(row.name))}: its full width in metres" placeholder="0.00"> m</label><button class="btn-sm" data-act="swapTryOwn" data-plant="${esc(row.plantId)}">Try</button></div></div>`).join('')}</details>` : ''}
<details class="swaprule"><summary>How these were found</summary><p class="small">${esc(R.rule)}</p><p class="small">Only this placement changes: the plants of the other members stay where they are. ${esc(short(a.mixName))} itself, and every other place it is planted, stay as they are.</p></details></div>`;
  },

  // the shared naming rule (plantref.js): the scientific name first, the English common name under it, blank when none is recorded
  swapName(row) { const p = this.s.store.plant ? this.s.store.plant(row.plantId) : null; return nameLinesHtml(p || { name: row.name, commonNames: row.common ? [row.common] : [] }); },
  // Replace through the shared Plant Database (the same door as Plants / Add / Replace in Intention & Mix and the single-position
  // replace of an empty point): opened for this member on this bed; the plant chosen comes back here as a trial of this placement
  swapDb() { const S = this.swap, a = S ? this.P.plan.get(S.asgId) : null; if (!a || !this.ui.mix || !this.ui.mix.openDb) return; const nm = this.memberName(a.mixId, S.memberId) || 'the plant', key = S.asgId + '|' + S.memberId;
    this.ui.mix.openDb({ mode: 'replace', single: true, title: `Replace ${nm}`, subtitle: `${this.P.targetLabel(a)} · ${short(a.mixName)} · ${this.roleOf(a.mixId, S.memberId).label}`, doneLabel: 'Try in this placement', context: { mixId: a.mixId, memberId: S.memberId, scope: { kind: 'bed', bedId: a.bedIds[0] } },
      onDone: (ids) => { const T = this.swap; if (!ids || !ids[0] || !T || T.asgId + '|' + T.memberId !== key) return; this.swapTry(ids[0]); } }); },
  // ================================================================ replace: the variant, the trial, apply and discard
  // a variant of the placement's mix in which one member holds another plant. Made through the mix session, like any edit.
  swapVariant(a, memberId, plantId, spreadM = null) {
    const s = this.s, src = s.mix(a.mixId), np = s.store.plant(plantId); if (!src || !np) return null; const nn = (np.commonNames || [])[0] || short(np.name), base = `${short(src.name).replace(/ \(with [^)]*\)$/, '')} (with ${nn})`, taken = new Set(s.mixes.map((x) => x.name)); let name = base, k = 2; while (taken.has(name)) name = `${base} ${k++}`;
    let v = null; try { v = s.duplicate(src.id, name); s.apply({ label: `replace ${this.memberName(a.mixId, memberId) || memberId} with ${nn}`, mixId: v.id, expectRevision: v.revision, edit: { type: 'replace_member', memberId, plant: { id: plantId } } });
      const x = s.mix(v.id).members.find((m) => m.id === memberId);
      // the sources are apart on its spread: the regional record, else the first, is taken for this variant and said so (the designer can change it in the mix)
      if (x && !(x.radiusM > 0) && x.sizeOptions && x.sizeOptions.radiusM && x.sizeOptions.radiusM.length) { const O = x.sizeOptions.radiusM, o = O.find((q) => q.tier === 'regional') || O[0]; s.apply({ label: 'choose a recorded spread', mixId: v.id, expectRevision: s.mix(v.id).revision, edit: { type: 'set_parameter', memberId, field: 'radiusM', value: o.radiusM, refs: o.claimIds || [o.claimId], note: 'one of the recorded values, taken when the plant was placed as a replacement in Composition; the sources differ' } }); }
      // no source records a spread: the designer's number, stated when the plant was chosen, is a design assumption of this variant
      { const y = s.mix(v.id).members.find((m) => m.id === memberId); if (y && !(y.radiusM > 0) && spreadM > 0) s.apply({ label: 'state a spread', mixId: v.id, expectRevision: s.mix(v.id).revision, edit: { type: 'set_parameter', memberId, field: 'radiusM', value: Math.round((spreadM / 2) * 1000) / 1000, note: `half of a spread of ${spreadM} m stated by the designer in Composition; no source records one; a design choice, not a plant fact` } }); }
      if (this.mixTurns(v.id, { propose: true, confirm: true }) < 0) throw new MixError('NOT_READY', 'its values could not be recorded');
      this.ui.mix.save(); this.sync(); return { mixId: v.id, name, plantName: nn }; }
    catch (e) { if (!(e instanceof MixError)) throw e; if (v) { try { s.remove(v.id); this.ui.mix.save(); this.sync(); } catch { /* nothing to take back */ } } this.toast('This plant cannot take the role: ' + e.message, 'warn'); return null; }
  },
  swapTry(plantId, spreadM = null) {
    const S = this.swap, P = this.P, a = S ? P.plan.get(S.asgId) : null; if (!a) return; const old = this.memberName(a.mixId, S.memberId) || 'the plant', V = this.swapVariant(a, S.memberId, plantId, spreadM); if (!V) return this.ui.refresh();
    this.holdLayerLocks(); this.trialView = 'trial'; let pv = null; try { pv = P.previewReplace(a.id, V.mixId, [S.memberId], { label: `replace ${old} with ${V.plantName} in ${P.targetLabel(a)}` }); } catch (e) { if (!(e instanceof PlaceError)) throw e; pv = { ok: false, id: a.id, note: e.message, reasons: [e.message] }; }
    this.plantId = null; this.issue = null; this.asgId = a.id;
    this.refine = { id: a.id, drawing: false, pts: [], within: null, preview: pv, swap: { ...S, variantId: V.mixId, plantId, oldName: old, newName: V.plantName } }; this.swap = null;
    if (!pv.ok) this.toast('This cannot be applied: ' + (pv.note || (pv.reasons || []).join('; ')), 'warn'); this.ui.refresh();
  },
  // the variant is put in hand for a drawn local area of the same bed: the existing "replace only there" path, without leaving the page
  swapLocal(plantId) {
    const S = this.swap, a = S ? this.P.plan.get(S.asgId) : null; if (!a) return; const V = this.swapVariant(a, S.memberId, plantId); if (!V) return this.ui.refresh();
    this.swap = null; this.plantId = null; this.issue = null; this.mixId = V.mixId; this.kind = a.pattern; this.kindUser = true; this.app = { spacing: '', layout: null, order: false }; this.tool = 'place'; this.bedId = a.bedIds[0]; this.scope = 'region'; this.resetDraft();
    this.toast(`${V.name} is in hand as ${kindWord(a)}. Draw the local area: it replaces ${short(a.mixName)} only there.`); if (this.ui.S.view !== 'plan') return this.setView('plan'); this.ui.refresh();
  },
  // a variant made for a trial that was not applied is taken out of the palette again (nothing was placed with it)
  swapDrop(variantId = null) { const id = variantId || (this.refine && this.refine.swap && this.refine.swap.variantId) || null; if (!id || !this.P) return; if (this.P.plan.list.some((x) => x.mixId === id)) return; try { this.s.remove(id); this.ui.mix.save(); this.sync(); } catch { /* already gone */ } },
  // a variant no placement uses any more (its placement took another plant, or was undone) leaves the palette too
  swapSweep() { const s = this.s, used = new Set(this.P.plan.list.map((x) => x.mixId)); let n = 0; for (const m of s.mixes.slice()) if (m.copiedFrom && LOCAL_RE.test(m.name) && !used.has(m.id) && m.id !== this.mixId && !this.P.undoStack.concat(this.P.redoStack).some((u) => String(u.state.plan).includes(`"${m.id}"`))) { try { s.remove(m.id); n++; } catch { /* kept */ } } if (n) { this.ui.mix.save(); this.sync(); } return n; },
  swapApply() {
    const R = this.refine, pv = R && R.preview, W = R && R.swap; if (!pv || !pv.ok || !W) return; this.refine = null; this.trialView = 'trial';
    const said = W.position ? `${W.newName} set at one empty position` : `${W.oldName} replaced by ${W.newName}`, r = this.act(() => this.P.commitRefine(pv), `${said} · Undo available`); if (r) { this._styles.clear(); this.swapSweep(); if (this.syncLayerState) this.syncLayerState(); this.ui.project.note('composition', `${said} in ${this.P.targetLabel(this.P.plan.get(pv.id))}`); this.ui.refresh(); }
  },
  // the before / after of a replacement trial, by plant: what the designer watches before applying
  swapDelta(pv, edit = false) {
    const D = pv.replace.delta, a = this.P.plan.get(pv.id), nm = (x) => (x ? this.speciesName(x.plantId).common || short(x.name) : '–'), sz = (x) => (x && x.radiusM ? `${f2(x.radiusM * 2)} m` : '–');
    // an edit of values: the spacing of a plant is named beside its spread when it is the spacing that changed
    const W = this.refine && this.refine.swap, vid = edit && W && W.variantId && this.spacingOf ? W.variantId : null, spc = (id) => { if (!vid) return ''; const s0 = this.spacingOf(a.mixId, id), s1 = this.spacingOf(vid, id); return s0 !== null && s1 !== null && Math.abs(s0 - s1) > 1e-6 ? `<span class="spc" data-cmp-deltaspacing>spacing ${f2(s0)} → <b>${f2(s1)} m</b></span>` : ''; };
    const rows = D.byMember.map((m) => `<tr class="${m.changed ? 'chg' : ''}" data-cmp-deltarow="${esc(m.memberId)}"><td>${m.changed && !(m.before && m.after && m.before.plantId === m.after.plantId) ? `${esc(nm(m.before))} → <b>${esc(nm(m.after))}</b>` : esc(nm(m.after || m.before))}</td><td>${m.before ? m.before.count : 0} → <b>${m.after ? m.after.count : 0}</b></td><td>${m.changed && sz(m.before) !== sz(m.after) ? `${sz(m.before)} → <b>${sz(m.after)}</b>` : sz(m.after || m.before)}${spc(m.memberId)}</td></tr>`).join('');
    const m2 = a.pattern !== 'row' && a.areaM2 > 0 ? a.areaM2 : null, short2 = this.heldBack && pv.result && this.heldBack(pv.result) ? 'the fill still ends short of its mix' : '';
    const line = [m2 ? `density ${f1(D.plants.before / m2)} → ${f1(D.plants.after / m2)} per m²` : '', D.cover.before !== null && D.cover.after !== null ? `crown cover ${pc(D.cover.before)} → ${pc(D.cover.after)}` : '', short2, D.empty.before !== null ? `empty positions ${D.empty.before} → ${D.empty.after}` : '', `fit unknown ${D.fitUnknown.before} → ${D.fitUnknown.after}`].filter(Boolean).join(' · ');
    return `<table class="ptable delta" data-cmp-swapdelta><thead><tr><th>Plant</th><th>Count</th><th>Spread</th></tr></thead><tbody>${rows}</tbody></table><p class="small">${plural(D.plants.before, 'plant')} → <b>${D.plants.after}</b> · ${esc(line)}.</p>${(pv.others || []).length ? `<p class="small warn" data-cmp-others>${pv.others.map((o) => `<b>${esc(short(o.name))}</b>: ${plural(o.takenOut, 'plant')} in the way of the new ${a.pattern === 'row' ? 'row' : 'pattern'} ${o.takenOut === 1 ? 'is' : 'are'} taken out and ${o.placedAnew ?? '–'} placed anew around it, ${o.before} → <b>${o.after}</b>; its other plants stay where they are`).join('. ')}. They are drawn on the plan (green: placed anew, red crossed: taken out), and Apply commits exactly these positions.</p>` : ''}<p class="small">${(pv.others || []).length ? 'Besides that, only' : 'Only'} ${esc(this.P.targetLabel(a))} changes: ${a.pattern === 'area_fill' ? `${pv.kept} ${pv.replace.picked ? 'other plants stay' : edit ? 'plants stay' : 'plants of the other members stay'} exactly where they are` : `a ${a.pattern === 'row' ? 'row is set by its line and its order' : 'pattern is set by its lattice'}, so every position is set out again with the new ${edit ? 'values' : 'plant'}; the ${a.pattern === 'row' ? 'line stays' : edit ? 'bed and the origin of the lattice stay' : 'points stay'} where ${a.pattern === 'row' ? 'it is' : 'they are'} and the counts follow the new ${edit ? 'spacing' : 'size'}`}${pv.replace.locksReleased.length ? `; ${plural(pv.replace.locksReleased.length, 'kept plant')} of the ${edit ? 'changed' : 'replaced'} kind cannot stay and ${pv.replace.locksReleased.length === 1 ? 'is' : 'are'} released` : ''}. Plan, Axo and the schedule follow when you apply.</p>`;
  },

  // DENSITY, read from the result: plants per m² and what the largest count follows from. The count of a ground share is
  // share × area ÷ crown area (pi r²), so it grows with 1 ÷ spread²: a small stated spread is named, not judged.
  densityLine(a, r) { if (!r || !r.ok || a.pattern === 'row' || !(a.areaM2 > 0) || !r.plants.length) return ''; const A = a.areaM2, by = r.counts.byMember.filter((x) => x.count > 0), tot = r.plants.length / A, small = by.filter((x) => x.radiusM && x.radiusM < 0.1), top = by.slice().sort((x, y) => y.count - x.count)[0], nm = (x) => this.memberName(a.mixId, x.memberId) || short(x.name);
    return `<p class="small density" data-cmp-density="${tot.toFixed(2)}">${f1(tot)} plants per m² on ${f1(A)} m².${top && top.radiusM ? ` ${esc(nm(top))}: ${top.count} at a spread of ${f2(top.radiusM * 2)} m (${f1(top.count / A)} per m²).` : ''}${small.length ? ` ${esc(small.map(nm).join(', '))} ${small.length === 1 ? 'stands' : 'stand'} at under 0.2 m across; a count grows with 1 ÷ spread².` : ''}${tot > 30 || small.length ? ` <button class="link" data-act="editAsg" data-id="${a.id}" data-cmp-densityedit>Change spread, spacing or density…</button>` : ''}</p>`; },

  // ================================================================ gaps kept by decision
  gapKeep() { const I = this.issueNow(); if (!I) return; const r = this.act(() => this.P.keepGap(I.a.id, I.u), 'Kept as a gap · recorded as your decision · Undo available'); if (r) this.ui.project.note('composition', `A gap kept by decision in ${this.P.targetLabel(I.a)} (${(WHY[I.u.reason] || I.u.reason).toLowerCase()})`); },
  gapReopen() { const I = this.issueNow(); if (!I) return; this.act(() => this.P.reopenGap(I.a.id, I.u) || (() => { throw new PlaceError('NO_CHANGE', 'This gap was not decided.'); })(), 'Reopened · it counts as to review again'); },
  gapKeepAll(id, reason) { const P = this.P, a = P.plan.get(id); if (!a) return; const list = this.issueList(a).filter((u) => u.reason === reason && !P.gapDecision(id, u)); if (!list.length) return;
    this.act(() => P._do(`keep ${list.length} gaps`, () => { for (const u of list) P.decisions.set(P.gapKey(id, u), { assignmentId: id, kind: 'position', x: u.x, y: u.y, reason: u.reason, memberId: u.planned || u.memberId || null, decision: 'kept_as_gap', note: null, by: 'designer', at: P.now() }); return { kept: list.length }; }), `${plural(list.length, 'gap')} kept by decision · Undo available`); },
  fillAccept(id) { const a = this.P.plan.get(id); if (!a) return; const F = this.P.fillReport(id); this.act(() => this.P.keepGap(id, 'fill', { reason: F ? F.flags.join(' ') : null, memberId: F && F.stoppedAt ? F.stoppedAt.memberId : null }), 'Accepted as it ended · recorded as your decision · Undo available'); },
  fillReopen(id) { this.act(() => this.P.reopenGap(id, 'fill') || (() => { throw new PlaceError('NO_CHANGE', 'Nothing was decided for this fill.'); })(), 'Reopened'); },

  // ================================================================ a member without a spread, before the mix is placed
  // The same three paths as in Intention & Mix (src/mix/assist.js · pathsFor): the designer's own number (in the values
  // dialog itself), a record added for the plant, or another plant for the role. The placement that waits is kept and goes on.
  settleGround() { const S = this.settle || this.settleKeep, q = S && S.req, id = q ? (q.line ? q.line.bedId : q.target && (q.target.bedId || (this.targetOf && (this.targetOf(q.target) || { bedIds: [] }).bedIds[0]))) : null, a = S && S.asgId ? this.P.plan.get(S.asgId) : null; return a ? this.groundOf(a) : this.groundOf({ bedIds: [id || this.bedId || (this.P.out.beds[0] || {}).bedId], target: q ? q.target : null }); },
  settleSwap(memberId) {
    const S = this.settle, mix = S ? this.s.mix(S.mixId) : null, x = mix ? mix.members.find((k) => k.id === memberId) : null; if (!x) return; const ctx = this.settleGround(), R = replacementsFor(this.s.store, this.s.region, mix, memberId, ctx, { fill: this.fillOf(mix, x), limit: 8 }), nm = this.memberName(S.mixId, memberId) || short(x.plantName);
    const fit = (f) => (f ? [f.supported > 0.005 ? `fits ${pc(f.supported)}` : '', f.unknown > 0.005 ? `unknown ${pc(f.unknown)}` : '', f.notSupported > 0.005 ? `does not fit ${pc(f.notSupported)}` : ''].filter(Boolean).join(' · ') : '');
    const rows = R.rows.map((r) => `<tr data-cmp-swaprow="${esc(r.plantId)}"><td><b>${esc(r.common || short(r.name))}</b><small class="latin">${esc(short(r.name))}</small></td><td>${f2(r.radiusM * 2)} m${r.heightM ? ` · ${f2(r.heightM)} m high` : ''}</td><td>${esc(fit(r.fit))}${r.regional ? '' : '<small>no regional record</small>'}</td><td><button class="btn-sm primary" data-act="settleSwapUse" data-member="${esc(memberId)}" data-plant="${esc(r.plantId)}">Use</button></td></tr>`).join('');
    this.settleKeep = { ...S }; this.ask(`Another plant for ${nm}`, `<div data-cmp-settleswap="${esc(memberId)}"><p class="minor">${esc(nm)} has no spread on record. These plants of the same form have one${ctx && ctx.label ? `, compared here with ${esc(ctx.label)}` : ''}. Choosing one makes a variant of ${esc(short(mix.name))}; the mix itself stays as it is.</p>${R.rows.length ? `<table class="ptable"><thead><tr><th>Plant</th><th>Spread</th><th>On this ground</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : `<div class="callout warn"><strong>None on record</strong><p>${esc(R.none || 'No plant of the same form has a spread on record.')}</p></div>`}<p class="small">${esc(R.rule)}</p></div>`, [{ label: 'Back to the values', act: 'settleBack' }], { cancel: null, wide: true });
  },
  // A REFERENCE for a spread no source records: the spreads recorded for the other plants of the same form group (of a similar
  // height where enough of them have one). It is read from the records and said to be what it is: a range of the form, not a
  // value of this plant. With fewer than three records there is no range.
  spreadRef(mixId, memberId) {
    const mix = this.s.mix(mixId), x = mix ? mix.members.find((k) => k.id === memberId) : null; if (!x) return null; let R = null; try { R = replacementsFor(this.s.store, this.s.region, mix, memberId, null, { limit: 200 }); } catch (e) { if (!(e instanceof MixError)) throw e; return null; }
    const all = R.order.filter((r) => !r.widened && r.spreadsRecorded && r.spreadsRecorded.length), near = all.filter((r) => r.heightRatio && r.heightRatio >= 0.5 && r.heightRatio <= 2), use = near.length >= 3 ? near : all; if (use.length < 3) return null;
    // one value per plant: its spread, or the middle of the spreads its sources record
    const v = use.map((r) => { const o = r.spreadsRecorded.slice().sort((p, q) => p - q); return o[Math.floor((o.length - 1) / 2)]; }).sort((p, q) => p - q), g = R.old && R.old.group ? GROUP_WORD[R.old.group] : null; if (!g) return null;
    return { n: v.length, min: v[0], max: v[v.length - 1], median: v[Math.floor((v.length - 1) / 2)], word: `${g === 'grass or sedge' ? 'grasses and sedges' : g + 's'}${use === near ? ' of a similar height' : ''}`, plantIds: use.map((r) => r.plantId) };
  },
  // LOOKING IT UP is the assistant's work. The request is made here as the provider will receive it (what is asked, of which
  // plant, for which ground). With the model off it is kept with the project and said to be kept: nothing is searched.
  settleLookup(memberId) {
    const S = this.settle, mix = S ? this.s.mix(S.mixId) : null, x = mix ? mix.members.find((k) => k.id === memberId) : null; if (!x) return; const ctx = this.settleGround(), live = !!(this.ui.provider && this.ui.provider.live);
    const request = { kind: 'knowledge_lookup', field: 'mature_spread', unit: 'm', plantId: x.plantId, plantName: x.plantName, neededFor: 'the spread of a placement', mixId: S.mixId, ground: ctx && ctx.label ? ctx.label : null, answerAs: 'a proposal with its source, reviewed by the designer before anything is recorded' };
    // what was typed is read first: a note to the project draws the page again
    const typed = [...this.modalEl.querySelectorAll('[data-settle-spread]')].map((i) => [i.dataset.settleSpread, i.value, i.dataset.fromRef || '']);
    (this._lookupLog || (this._lookupLog = [])).push(request); (this._lookups || (this._lookups = new Set())).add(S.mixId + '|' + memberId);
    this.ui.project.note('composition', `Question kept for the assistant: the mature spread of ${short(x.plantName)}${request.ground ? ' (' + request.ground + ')' : ''}. ${live ? 'Ask it in the command bar.' : 'The model is off; nothing was searched.'}`);
    this.settleDialog(S.mixId, S.asgId, { req: S.req, overlap: S.overlap, kind: S.kind });
    for (const [id, v, f] of typed) { const i = this.modalEl.querySelector(`[data-settle-spread="${CSS.escape(id)}"]`); if (i) { i.value = v; if (f) i.dataset.fromRef = f; } } this.settleEst();
  },
  settleBack() { const S = this.settleKeep; this.settleKeep = null; if (!S) return this.closeModal(); return this.settleDialog(S.mixId, S.asgId, { req: S.req, overlap: S.overlap, kind: S.kind }); },
  settleSwapUse(memberId, plantId) {
    const S = this.settleKeep; if (!S) return; const V = this.swapVariant({ mixId: S.mixId }, memberId, plantId); if (!V) return; this.settleKeep = null; this.settle = null; this.closeModal();
    this.mixId = V.mixId; this.kind = S.kind; this.kindUser = true; this.toast(`${V.name} is in hand: ${short(this.s.mix(S.mixId).name)} itself is unchanged.`);
    if (S.req) return this.paint({ ...S.req, mixId: V.mixId, kind: S.kind }, S.overlap); this.ui.refresh();
  },
  settleRecord(memberId) {
    const S = this.settle, mix = S ? this.s.mix(S.mixId) : null, x = mix ? mix.members.find((k) => k.id === memberId) : null; if (!x) return; const nm = this.memberName(S.mixId, memberId) || short(x.plantName); this.settleKeep = { ...S };
    this.ask(`A spread record for ${nm}`, `<div data-cmp-settlerecord="${esc(memberId)}"><p class="minor">Kept as a record of <i>${esc(short(x.plantName))}</i> in your knowledge layer: your statement, or a source you name. It is never marked verified, the shared base is not changed, and every mix that uses this plant reads it from now on.</p><div class="recform"><label class="numfield">Spread from <input type="number" step="0.05" min="0.05" max="40" data-rec="min" aria-label="Smallest spread in metres"> m</label><label class="numfield">to <input type="number" step="0.05" min="0.05" max="40" data-rec="max" aria-label="Largest spread in metres"> m</label></div><label class="recline">Source, if you have one<input type="text" data-rec="title" placeholder="title of the book, list or page"></label><label class="recline">Its address<input type="text" data-rec="url" placeholder="https://"></label><p class="small" data-cmp-recmsg hidden></p><p class="small">Placements that stand were checked against the knowledge as it was: after a new record they are shown out of date until you re-check them, in one step.</p></div>`, [{ label: 'Back to the values', act: 'settleBack' }, { label: 'Add the record', act: 'settleRecordYes', data: { member: memberId }, primary: true }], { cancel: null, wide: true });
  },
  settleRecordYes(memberId) {
    const S = this.settleKeep, el = this.modalEl, s = this.s, mix = S ? s.mix(S.mixId) : null, x = mix ? mix.members.find((k) => k.id === memberId) : null; if (!x) return; const v = (k) => (el.querySelector(`[data-rec="${k}"]`) || {}).value || '', say = (t) => { const p = el.querySelector('[data-cmp-recmsg]'); if (p) { p.hidden = false; p.textContent = t; p.className = 'small warnline'; } };
    let lo = Number(v('min')), hi = Number(v('max')); if (!(lo > 0) && hi > 0) lo = hi; if (!(hi > 0) && lo > 0) hi = lo; if (!(lo > 0) || hi < lo || hi > 40) return say('Give the spread in metres: one number, or a range from the smaller to the larger.');
    const title = v('title').trim(), url = v('url').trim();
    try { s.apply(s.planEnrichment(x.plantId, [{ field: 'mature_spread', value: { kind: 'quantitative', data: { min: lo, max: hi, unit: 'm' } }, statement: `Stated in Composition for ${x.plantName}: mature spread ${lo === hi ? lo : lo + '–' + hi} m.`, place: 'place:vancouver', neededFor: 'the operational radius of a placement', ...(title ? { source: { title, url: url || null } } : {}) }], { by: 'user', mixId: S.mixId }));
      try { s.apply(s.planRefresh(S.mixId, memberId)); } catch (e) { if (!(e instanceof MixError) || e.code !== 'NO_CHANGE') throw e; } this.ui.mix.save(); this.sync(); }
    catch (e) { if (!(e instanceof MixError)) throw e; return say(e.message); }
    this.ui.project.note('composition', `A spread record added for ${short(x.plantName)}${title ? ' (' + title + ')' : ' (the designer’s statement)'}`); return this.settleBack();
  },

  // ================================================================ the actions of this file
  assistRun(act, d, el = null) {
    switch (act) {
      case 'swap': { const f = d.id ? this.P.find(d.id) : null; if (f) return this.swapStart(f.a.id, f.q.memberId, 'plant', { x: f.q.x, y: f.q.y }), true; return true; }
      // FINAL · the room the engine measured at this position goes with the question, so each candidate is said to be small
      // enough for it or not: the shortfall of the plant that was due, taken from its own radius
      case 'swapToEdit': this.swap = null; return this.run('issueEdit'), true;
      case 'swapToKeep': this.swap = null; return this.run('gapKeep'), true;
      case 'swapIssue': { const I = this.issueNow(); if (I && I.due) { const d = ((I.u.tried || []).find((t) => t.memberId === I.due) || {}).detail || {}, mm = (this.s.mix(I.a.mixId) || { members: [] }).members.find((x) => x.id === I.due), r0 = I.radiusM || (mm && typeof mm.radiusM === 'number' ? mm.radiusM : 0), room = typeof d.distanceM === 'number' && typeof d.neededM === 'number' ? (I.u.reason === 'edge' ? Math.max(0, d.distanceM) : r0 ? Math.max(0, r0 - (d.neededM - d.distanceM)) : null) : null; this.swapStart(I.a.id, I.due, 'issue', { x: I.u.x, y: I.u.y, roomM: room }); } return true; }
      case 'swapFill': this.swapStart(d.id, d.member || null, 'fill'); return true;
      case 'swapMember': this.swapStart(d.id, d.member, 'list'); return true;
      case 'swapBack': { const S = this.swap; this.swap = null; if (S) { this.plantId = S.fromPlant && this.P.find(S.fromPlant) ? S.fromPlant : null; this.issue = S.fromIssue; } this.ui.refresh(); return true; }
      case 'swapMore': if (this.swap) this.swap.more = true; this.ui.refresh(); return true;
      case 'swapTry': this.swapTry(d.plant); return true;
      case 'swapDb': this.swapDb(); return true;
      case 'swapTryOwn': { const inp = el && el.closest('.swaprow') ? el.closest('.swaprow').querySelector('[data-swap-spread]') : null, v = inp ? Number(inp.value) : NaN; if (!(v > 0) || v > 20) { this.toast('State its spread first: the full width in metres. No source records one.', 'warn'); if (inp) inp.focus(); return true; } this.swapTry(d.plant, v); return true; }
      case 'swapLocal': this.swapLocal(d.plant); return true;
      case 'settleSwap': this.settleSwap(d.member); return true;
      case 'settleEst': this.settleEst(); return true;
      case 'settleRefUse': this.settleRefUse(d.member, d.value); return true;
      case 'settleRefAll': this.settleRefAll(); return true;
      case 'settleLookup': this.settleLookup(d.member); return true;
      case 'settleSwapUse': this.settleSwapUse(d.member, d.plant); return true;
      case 'settleRecord': this.settleRecord(d.member); return true;
      case 'settleRecordYes': this.settleRecordYes(d.member); return true;
      case 'settleBack': this.settleBack(); return true;
      case 'issueEdit': { const I = this.issueNow(); if (!I) return true; this.issue = null; this.editStart(I.a.id); return true; }
      // the next plant of the mix at the points where the one due cannot stand: as a trial, beside the design
      case 'subTry': { const P = this.P, a = P.plan.get(d.id); if (!a) return true; if (this.refine) { this.toast('Apply or discard the trial first.', 'warn'); return true; } this.issue = null; this.holdLayerLocks(); this.trialView = 'trial'; let pv = null;
        try { pv = P.previewReplace(a.id, a.mixId, [], { label: `let another plant of the mix take the unfit points in ${P.targetLabel(a)}`, options: { pointUnfit: 'substitute' }, resolveAll: true }); } catch (e) { if (!(e instanceof PlaceError)) throw e; pv = { ok: false, id: a.id, note: e.message, reasons: [e.message] }; }
        this.asgId = a.id; this.refine = { id: a.id, drawing: false, pts: [], within: null, preview: pv, swap: { asgId: a.id, edit: true, variantId: null, oldName: short(a.mixName), newName: 'the next plant of the mix takes the points where the one due cannot stand', values: null } }; this.ui.refresh(); return true; }
      case 'subAsk': { const a = this.P.plan.get(d.id), r = a ? this.P.result(a.id) : null; if (!r || !r.points) return true; const n = r.points.unfilled.length; this.ask('Let another plant of the mix take the points?', `<p class="minor">${plural(n, 'point')} of ${esc(short(a.mixName))} ${n === 1 ? 'is' : 'are'} empty because the plant due there cannot stand. With this, the next plant of the mix that passes at such a point takes it; a point where none passes stays empty, with its reason.</p><div class="callout warn">The shares of the mix move away from what it asks for, and the placement reports by how much. Only this placement changes. Undo takes it back.</div>`, [{ label: 'Place again this way', act: 'subYes', data: { id: d.id }, primary: true }]); return true; }
      case 'subYes': { this.closeModal(); const before = (this.P.result(d.id).points || { unfilled: [] }).unfilled.length; this.issue = null; this.act(() => this.P.setOptions(d.id, { pointUnfit: 'substitute' }, 'let another plant of the mix take the unfit points'), (r) => { const p = r.result && r.result.points; return p ? `${before - p.unfilled.length} of ${before} points taken by another plant of the mix · ${p.unfilled.length} stay empty · Undo available` : 'Placed again'; }); return true; }
      case 'gapKeep': this.gapKeep(); return true;
      case 'gapReopen': this.gapReopen(); return true;
      case 'gapKeepAll': this.gapKeepAll(d.id, d.reason); return true;
      case 'fillAccept': this.fillAccept(d.id); return true;
      case 'fillReopen': this.fillReopen(d.id); return true;
      default: return false;
    }
  },
};
export function installAssist(C) { for (const [k, fn] of Object.entries(assist)) C.prototype[k] = fn; }
