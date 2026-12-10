// Phase 04 · Composition · PLACEMENT READINESS in one place: what a mix still needs before the engine can place it, said
// by plant and in real values, and the short ways to settle it without leaving the stage.
//
// Nothing here is a second source of truth. Every value is read from the mix as Phase 03 holds it (the Mix Contract: a
// member's operational radius, height, spacing and the basis of each; the placement rules of the mix) and every change goes
// through the mix session's own interface, the one Customize uses:
//
//   planProvisionalParameters   what the engine's stated rules propose where a basis exists (spacing from the radius; an
//                               order and a grid for a line or a pattern). Read here to SHOW the proposal; applied only
//                               when the designer says so, and then recorded as proposed, not confirmed.
//   planConfirm                 everything proposed becomes the designer's choice. Never called without a click that says
//                               exactly that, with the values on the screen.
//   revalidate                  a mix checked against an earlier design is checked again against the design as it is.
//
// What no rule can propose (a radius no source records, a radius the sources disagree on) is named as missing and is filled
// in nowhere: that is completed in Intention & Mix, from knowledge. A trial shows the proposed VALUES, not field names.
//
// R3.1 · readiness is asked FOR A KIND (Area · Pattern · Row), the kind of the placement, never for "the arrangement of the
// mix". What a pattern or a row needs beyond the plants (a grid, an order) is read from the engine's own reader for that
// kind: the placement's statement, else the mix's, else DERIVED from what the mix holds and shown as derived, not stated.
import { PlaceError, ARRANGEMENT_NAME, estimatePlacement, layerOf } from '../place/index.js';
import { MixError } from '../mix/util.js';
import { hasShare, memberOrderOf } from '../mix/shape.js';
import { UNCONFIRMED_KINDS } from '../mix/member.js';
import { section as mixSection } from '../mixui/forms.js';
import { esc, f1, plural, short, FALLBACK, OPEN_STATES, KIND_WORD } from './shared.js';

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const BASIS = { claim_derived: 'from the records', user_selected: 'your choice', provisional: 'proposed · not confirmed', model_proposed: 'model proposal · not confirmed', design_assumption: 'assumed · not confirmed', size_derived: 'derived from the size', derived: 'derived for this placement · not stated', unknown: '' };
const m2 = (v) => String(Math.round(v * 100) / 100);
const spacingWord = (s) => (s.gapM === null ? `${m2(s.centreM)} m centre to centre` : `${Math.abs(s.gapM) < 1e-9 ? 'plants touch' : s.gapM < 0 ? `plants overlap by ${m2(-s.gapM)} m` : `${m2(s.gapM)} m between plants`}${s.centreM !== null ? ` · ${m2(s.centreM)} m centre to centre` : ''}`);
// why an assignment is out of date, in the designer's words
const STALE_WORD = (t) => (/no longer exists/.test(t) ? 'its bed was removed' : /^bed .* changed/.test(t) ? 'its bed was changed in Spatial Planning' : /site data/.test(t) ? 'the site data changed' : /conditions|condition field/.test(t) ? 'the conditions changed' : /classification rule|^the priority of bed/.test(t) ? 'the zones were classified anew' : /no longer in the palette/.test(t) ? 'its mix is no longer in My Palette' : /^mix .* changed/.test(t) ? 'its mix was edited' : /knowledge changed/.test(t) ? 'the plant knowledge changed' : /stale/.test(t) ? 'its mix was checked against an earlier design' : t);

const readiness = {
  staleWhy(reasons = []) { const w = [...new Set(reasons.map(STALE_WORD))]; return w.length ? w[0].charAt(0).toUpperCase() + w[0].slice(1) + (w.length > 1 ? `, and ${w.length - 1} more` : '') + '.' : 'Made against an earlier state of the design.'; },
  // what a placement needs of one mix: by plant, then the rules of the mix. Values as they are; proposals as the session's
  // own rule would make them; what stays missing after those proposals.
  params(mixId, kind = undefined, a = null) {
    const s = this.s, x0 = s.mix(mixId), m = this.mix(mixId); if (!x0 || !m) return null; let turn = null; try { turn = s.planProvisionalParameters(mixId); } catch (e) { if (!(e instanceof MixError)) throw e; }
    const ops = turn ? turn.edit.ops : [], pat = a ? a.pattern : kind === undefined ? (mixId === this.mixId && this.kind ? this.kind : this.kindWhen(m)) : kind, kindOf = (x, f) => ((x.parameterBasis || []).find((b) => b.field === f) || {}).kind || 'unknown', styles = this.styles(mixId), active = x0.members.filter(hasShare), rd = this.readiness(m, pat, a);
    const plants = active.map((x) => { const st = styles.get(x.id) || FALLBACK, r = num(x.radiusM) && x.radiusM > 0 ? x.radiusM : null, sp = x.spacing || null, op = ops.find((o) => o.type === 'set_parameter' && o.memberId === x.id && o.field === 'spacing');
      const gap = (v) => (v.kind === 'edge_gap_m' ? v.valueM : r !== null ? v.valueM - 2 * r : null), centre = (v) => (v.kind === 'edge_gap_m' ? (r !== null ? 2 * r + v.valueM : null) : v.valueM), pk = x.proportion ? (x.proportion.confirmed ? 'user_selected' : 'provisional') : kindOf(x, 'weight');
      return { id: x.id, plantId: x.plantId, common: st.common || '', name: st.common || short(st.latin || x.plantName || x.plantId), latin: st.latin || x.plantName || '', color: st.color, form: st.form, share: { v: st.share, kind: pk },
        radius: { v: r, kind: kindOf(x, 'radiusM'), choose: r === null && !!(x.sizeOptions && x.sizeOptions.radiusM) },
        spacing: pat === 'points' ? { na: true } : sp ? { gapM: gap(sp), centreM: centre(sp), kind: kindOf(x, 'spacing') } : op ? { proposed: true, gapM: gap(op.value), centreM: centre(op.value) } : { missing: true },
        height: { v: num(x.heightM) ? x.heightM : null, kind: kindOf(x, 'heightM') } }; });
    const rules = [], nameOf = (id) => (plants.find((p) => p.id === id) || {}).name || id, src = (v) => ({ kind: v.source === 'derived' ? 'derived' : v.source === 'assignment' ? 'user_selected' : v.basis || 'unknown', derived: v.source === 'derived', here: v.source === 'assignment' });
    if ((pat === 'row' || pat === 'points') && active.length > 1) { const o = rd.order, word = (v) => (v.kind === 'explicit' && v.memberIds ? 'repeating: ' + v.memberIds.map(nameOf).join(' → ') : 'each plant as often as its share, spread evenly'); rules.push({ label: 'Order of the plants', ...(o ? { text: word(o), ...src(o) } : { missing: true }) }); }
    if (pat === 'points') { const g = rd.grid, word = (v) => `${v.layout || 'square'} grid, ${m2(v.spacingM)} m between points`; rules.push({ label: 'Grid of the pattern', ...(g ? { text: word(g), ...src(g) } : { missing: true }) }); }
    // what would still block after the proposals, as the mix validation itself says it
    let left = rd.blockers.slice(); if (turn) { const pre = s.preview(turn); if (pre.ok && pre.mix) left = (pre.mix.after.validation.ruleBlockers || []).slice(); }
    const other = left.filter((t) => !/radius|spacing/i.test(t)).map((t) => { const k = /^(\S+) \((.+?)\): (.+)$/.exec(t); return k ? `${nameOf(k[1])}: ${k[3]}` : t; });
    const proposed = plants.some((p) => p.spacing.proposed), derived = rules.some((r) => r.derived), unconfirmed = derived || plants.some((p) => UNCONFIRMED_KINDS.includes(p.radius.kind) || UNCONFIRMED_KINDS.includes(p.spacing.kind) || UNCONFIRMED_KINDS.includes(p.share.kind)) || rules.some((r) => UNCONFIRMED_KINDS.includes(r.kind)) || (rd.provisional || []).length > 0;
    return { mixId, pattern: pat, plants, rules, other, proposed, derived, unconfirmed, missing: left.length > 0, state: rd.state, stale: rd.state === 'stale' };
  },
  // the same, as one short line by plant (for the inspector)
  paramLines(R) { const L = []; for (const p of R.plants) { const w = [p.radius.v === null ? (p.radius.choose ? 'radius: the sources differ, choose one' : 'radius not on record') : '', p.spacing.missing ? 'spacing not chosen' : p.spacing.proposed ? `spacing proposed (${spacingWord(p.spacing)})` : UNCONFIRMED_KINDS.includes(p.spacing.kind) ? 'spacing not confirmed' : ''].filter(Boolean); if (w.length) L.push(`<li><b>${esc(p.name)}</b> · ${esc(w.join('; '))}</li>`); }
    for (const r of R.rules) if (r.missing || r.derived || UNCONFIRMED_KINDS.includes(r.kind)) L.push(`<li><b>${esc(r.label)}</b> · ${r.missing ? 'not set' : r.derived ? 'derived for this placement, not stated' : 'not confirmed'}</li>`); for (const t of R.other) L.push(`<li>${esc(t)}</li>`); return L.length ? `<ul class="plist">${L.join('')}</ul>` : ''; },
  // the note under the mix in hand: is it ready, and if not, what by plant, and the one button that settles it
  readyCallout(m, rd) {
    if (rd.state === 'nokind') return `<div class="callout warn" data-cmp-ready="nokind"><strong>Choose how it is placed</strong><p>Area, Pattern or Row. None is assumed.</p></div>`;
    if (rd.state === 'validated_input') return `<p class="small ok" data-cmp-ready="validated_input">Ready to place as ${esc(KIND_WORD[rd.kind] || 'this kind')}.</p>`;
    if (rd.state === 'stale') return `<div class="callout warn" data-cmp-mixstale data-cmp-ready="stale"><strong>Checked against an earlier design</strong><p>The beds or the knowledge changed after this mix was checked. Checking it again changes nothing in the mix.</p><button class="btn-sm" data-act="mixRecheck" data-mix="${m.id}" data-cmp-mixrecheck>Re-check this mix</button></div>`;
    if (rd.state === 'unsupported') return `<div class="callout warn" data-cmp-ready="unsupported"><strong>This cannot be placed</strong><p>${esc((rd.blockers || [])[0] || '')}</p></div>`;
    // values are open: nothing to study here. The click on a bed shows them on one page and asks once.
    const C = this.sizeChoices(m.id).filter((c) => c.required), free = C.filter((c) => !c.opts.length);
    return `<div class="callout" data-cmp-ready="${rd.state}" ${rd.state === 'provisional' ? 'data-cmp-provisional' : 'data-cmp-needs'}><strong>Values to confirm when you plant</strong><p>${free.length ? `${esc(free.map((c) => c.name).join(', '))}: no spread on record. You are asked for your own value, or replace the plant.` : C.length ? `The sources differ on the size of ${esc(C.map((c) => c.name).join(', '))}: you choose one recorded value.` : `Spacing${rd.kind !== 'area_fill' ? ', order and grid follow' : ' follows'} from the plant sizes on record.`} Click a bed: they are shown once, then it is planted.</p><button class="btn-sm" data-act="params" data-mix="${m.id}" data-cmp-review>See the values…</button></div>`;
  },
  paramTable(R) {
    const cell = (cls, main, sub) => `<td class="${cls}">${main}${sub ? `<small>${esc(sub)}</small>` : ''}</td>`, unc = (k) => UNCONFIRMED_KINDS.includes(k);
    const rows = R.plants.map((p) => `<tr data-cmp-prow="${esc(p.id)}"><td><span class="pname"><i class="dot" style="background:${p.color}"></i><span class="pn">${this.swapName({ plantId: p.plantId, name: p.latin || p.name, common: p.common || null })}</span></span></td>${cell(unc(p.share.kind) ? 'prop' : '', Math.round(p.share.v * 100) + ' %', unc(p.share.kind) ? 'not confirmed' : '')}${p.radius.v === null ? cell('miss', p.radius.choose ? 'Sources differ' : 'Not on record', p.radius.choose ? 'choose one recorded value in Planting Strategy' : 'add a spread in Planting Strategy') : cell(unc(p.radius.kind) ? 'prop' : '', m2(p.radius.v) + ' m', BASIS[p.radius.kind])}${p.spacing.na ? cell('na', '—', 'set by the grid') : p.spacing.missing ? cell('miss', 'Not chosen', p.radius.v === null ? 'follows from the radius' : '') : p.spacing.proposed ? cell('prop', esc(spacingWord(p.spacing)), 'proposed now · not applied yet') : cell(unc(p.spacing.kind) ? 'prop' : '', esc(spacingWord(p.spacing)), BASIS[p.spacing.kind])}${p.height.v === null ? cell('na', 'Not on record', 'footprint only in Axo') : cell('', m2(p.height.v) + ' m', BASIS[p.height.kind])}</tr>`).join('');
    const rules = R.rules.map((r) => `<tr><td colspan="2"><b>${esc(r.label)}</b></td><td colspan="3" class="${r.missing ? 'miss' : r.derived || unc(r.kind) ? 'prop' : ''}" data-cmp-rule="${r.missing ? 'missing' : r.derived ? 'derived' : r.here ? 'stated' : 'mix'}">${r.missing ? 'Not set' : esc(r.text)}<small>${r.missing ? '' : r.here ? 'stated for this placement' : esc(BASIS[r.kind] || '')}</small></td></tr>`).join('');
    return `<table class="ptable" data-cmp-ptable><thead><tr><th>Plant</th><th>Share</th><th>Radius <small>half the spread</small></th><th>Spacing</th><th>Height</th></tr></thead><tbody>${rows}${rules}</tbody></table>${R.other.length ? `<div class="callout warn"><strong>Also needed</strong>${R.other.map((t) => `<p>${esc(t)}</p>`).join('')}</div>` : ''}`;
  },
  // ONE dialog for a mix: what it is, what it needs by plant, and what can be done about it here. asgId: opened for one assignment.
  paramsDialog(mixId, asgId = null, { info = false } = {}) {
    const P = this.P, a = asgId ? P.plan.get(asgId) : null, R = this.params(mixId, a ? a.pattern : undefined, a), m = this.mix(mixId); if (!R || !m) return; if (!info && !R.stale && R.pattern && R.state !== 'validated_input' && R.state !== 'unsupported') return this.settleDialog(mixId, asgId); const st = a ? this.state(a.id) : null, mine = P.plan.list.filter((x) => x.mixId === mixId), pat = R.pattern, M = this.styles(mixId).scene, kindWord = pat ? `As ${KIND_WORD[pat]}` : 'No kind chosen yet';
    const settle = !R.missing && (R.proposed || R.unconfirmed), ready = R.state === 'validated_input';
    const lead = R.stale ? 'This mix was checked against an earlier state of the design. Re-check it first; the values below are as it holds them.' : R.missing ? 'Some sizes this mix needs are not there, and nothing on record gives a basis to propose them. They are completed in Planting Strategy, from knowledge; nothing is filled in here.' : R.proposed ? 'Sizes come from the records of each plant. Where the mix has not chosen a value yet, the stated rule of the mix engine proposes one. It is shown below and applied only if you choose so.' : R.derived ? 'Every number is there. An order or a grid was derived for this kind from what the mix holds: it is not stated yet. State it for the placement, or try it.' : R.unconfirmed ? 'Every number this mix needs is there. Some were proposed and are not confirmed yet.' : 'Every number this mix needs is there and confirmed.';
    const note = this.mixNote(m), head = `${info ? `<div class="mixabout"><div class="selected-tag">${esc(kindWord)} · ${plural(R.plants.length, 'plant')}${m.name !== short(m.name) ? ` · ${esc(m.name)}` : ''}</div>${note ? `<p class="minor">${esc(note)}</p>` : ''}${M ? `<div class="mixfig">${this.swatch(m, 'big')}${mixSection(M, { cls: 'mixsec' })}</div><p class="small">Concept drawings of the mix (Planting Strategy). Positions and numbers exist only where it is placed.</p>` : ''}</div>` : `<div class="selected-tag" data-cmp-pkind="${pat || ''}">${esc(kindWord)}${a ? ' · this placement' : ''}</div>`}<p class="minor" data-cmp-plead>${pat ? lead : 'How a mix is placed (Area, Pattern or Row) is chosen in Composition, for each placement. The values of the plants are below; what a kind needs beyond them is shown once it is chosen.'}</p>`;
    const foot = R.missing || ready || R.stale ? '' : `<div class="callout ${a && OPEN_STATES.includes(st.state) ? 'warn' : ''}"><strong>Confirm, or try</strong><p>Confirming makes these values your design choice for this mix. It verifies nothing about the site: the recorded fit of each plant stays as it is.${a ? ' A trial shows what the proposed values give: it is marked on the plan, listed apart in the schedule and counted in no total.' : ''}</p></div>`;
    const actions = [{ label: 'Open in Planting Strategy', act: 'stage', data: { stage: 'mix', mix: mixId } }];
    if (a && R.derived && !R.missing && !R.stale) actions.push({ label: 'State the derived values here', act: 'confirmHere', data: { id: asgId } });
    if (R.stale) actions.push({ label: 'Re-check this mix', act: 'mixRecheck', data: { mix: mixId }, primary: true });
    else if (settle) { if (a && (OPEN_STATES.includes(st.state) || st.state === 'stale')) actions.push({ label: 'Place as a trial', act: 'trialYes', data: { id: asgId } }); else if (!a && R.proposed) actions.push({ label: 'Use proposed values', act: 'paramsUse', data: { mix: mixId } });
      actions.push({ label: mine.length ? `Confirm and place (${mine.length})` : 'Confirm values', act: 'paramsConfirm', data: { mix: mixId }, primary: true }); }
    else if (info && this.mixId !== mixId) actions.push({ label: 'Pick up this mix', act: 'mix', data: { id: mixId }, primary: true });
    this.ask(info ? short(m.name) : `Placement parameters · ${short(m.name)}`, `<div data-cmp-params="${mixId}" data-state="${R.state}" data-kind="${pat || ''}">${head}${this.paramTable(R)}${foot}</div>`, actions, { cancel: 'Close', wide: true });
  },
  // ================================================================ SETTLE: one step from "values are open" to real plants
  // A click on a bed with a mix whose values are open does not save an assignment without plants. It opens THIS: every value
  // the kind needs, read from the plant records and the mix, on one page. Where the sources of a size are apart, the recorded
  // values are listed with their source and one is chosen. Where no source records a spread, nothing is filled in: the
  // designer may state an own value (kept as "your choice"), or replace the plant. Accepting records every value as the
  // designer's choice (never as a verified fact) and places at once; a trial places with the values still marked as proposed.
  //   ctx: { req, overlap } the placement that waits for it (paint.js); or asgId, an assignment saved earlier without plants
  sizeChoices(mixId) {
    const s = this.s, x0 = s.mix(mixId), st = this.styles(mixId), out = []; if (!x0) return out; const srcName = (id) => { const d = s.store.source(id); return d ? short(d.short || d.title || id).split(/: | — | \(/)[0] : id; }, place = (p) => String(p || '').replace(/^place:/, '').replace(/_/g, ' ');
    for (const x of x0.members.filter(hasShare)) { const sty = st.get(x.id) || FALLBACK, name = sty.common || short(sty.latin || x.plantName || x.plantId), O = x.sizeOptions || {};
      for (const f of ['radiusM', 'heightM']) { const has = num(x[f]) && x[f] > 0, opts = (O[f] || []).map((o) => ({ v: o[f], min: o.min, max: o.max, refs: o.claimIds || [o.claimId], source: srcName(o.sourceId), tier: o.tier, place: place(o.place) }));
        if (!has && (opts.length || f === 'radiusM')) out.push({ memberId: x.id, name, field: f, opts, required: f === 'radiusM', pre: opts.length ? Math.max(0, opts.findIndex((o) => o.tier === 'regional')) : -1 }); } }
    return out;
  },
  settleDialog(mixId, asgId = null, ctx = {}) {
    const P = this.P, a = asgId ? P.plan.get(asgId) : null, m = this.mix(mixId); if (!m) return; const kind = a ? a.pattern : ctx.kind || this.kind || this.kindWhen(m), R = this.params(mixId, kind, a); if (!R) return;
    this.settle = { mixId, asgId, kind, req: ctx.req || null, overlap: ctx.overlap || 'reject' };
    const C = this.sizeChoices(mixId), need = C.filter((c) => c.required), free = need.filter((c) => !c.opts.length), unc = (k) => UNCONFIRMED_KINDS.includes(k), by = (id, f) => C.find((c) => c.memberId === id && c.field === f), range = (o) => (o.min === o.max ? m2(o.min) : m2(o.min) + '–' + m2(o.max));
    const live = !!(this.ui.provider && this.ui.provider.live), refs = new Map(free.map((c) => [c.memberId, this.spreadRef(mixId, c.memberId)])), kept = this._lookups || (this._lookups = new Set());
    // ---- TO DECIDE: only what a placement cannot do without. A spread no source records, or sources that are apart.
    const card = (c) => { const p = R.plants.find((q) => q.id === c.memberId), ref = refs.get(c.memberId), ch = by(c.memberId, 'heightM'), known = [`${Math.round(p.share.v * 100)} % of the mix`, p.height.v !== null ? `height ${m2(p.height.v)} m on record` : ch ? 'height: the sources differ' : 'no height on record'].join(' · ');
      const body = c.opts.length ? `<p class="mvwhy">The sources record different spreads. Choose the one this design follows:</p><div class="choose" data-cmp-choose="${esc(c.memberId)}|radiusM">${c.opts.map((o, i) => `<label><input type="radio" name="st-${esc(c.memberId)}-radiusM" value="${i}" data-change="settleEst" ${i === c.pre ? 'checked' : ''}> <b>${range(o)} m</b> <small>${esc(o.source)}${o.place ? ' · ' + esc(o.place) : ''}${o.tier === 'regional' ? ' · regional record' : ''}</small></label>`).join('')}</div>`
        : `<p class="mvwhy">No source records a spread for it.</p><div class="mvfill" data-cmp-own="${esc(c.memberId)}"><label class="numfield">Spread <input type="text" inputmode="decimal" class="edin" data-settle-spread="${esc(c.memberId)}" data-change="settleEst" aria-label="Spread of ${esc(c.name)}: the full width of one plant, in metres" placeholder="–"> m</label><span class="small">your assumption for this mix · full width of one plant</span></div>
${ref ? `<p class="mvref" data-cmp-spreadref="${esc(c.memberId)}">On record for ${ref.n} other ${esc(ref.word)}: spread <b>${m2(ref.min)}–${m2(ref.max)} m</b>, middle ${m2(ref.median)} m. A reference of its form, not a value of this plant. <button type="button" class="link" data-act="settleRefUse" data-member="${esc(c.memberId)}" data-value="${m2(ref.median)}" data-cmp-refuse>Use ${m2(ref.median)} m</button></p>` : `<p class="mvref norange" data-cmp-spreadref="">Fewer than three other plants of its form have a spread on record: no reference range can be given.</p>`}
<div class="mvpaths" data-cmp-paths="${esc(c.memberId)}"><button type="button" class="btn-sm" data-act="settleSwap" data-member="${esc(c.memberId)}" title="Plants for the same role that have a spread on record, compared with this ground. Makes a local version; the mix stays as it is.">Replace with a recorded plant…</button><button type="button" class="btn-sm" data-act="settleRecord" data-member="${esc(c.memberId)}" title="A source you name, or your own statement: kept as a record of this plant, never marked verified">Add a record…</button><button type="button" class="btn-sm" data-act="settleLookup" data-member="${esc(c.memberId)}" data-cmp-lookup="${live ? 'live' : 'off'}" title="${live ? 'Sends the question through the assistant; its answer comes back as a proposal you review' : 'The model is off in this build. The question is kept with the project; nothing is searched and nothing is guessed.'}">${kept.has(mixId + '|' + c.memberId) ? 'Question kept ✓' : 'Ask the assistant…'}</button></div>${kept.has(mixId + '|' + c.memberId) ? '<p class="small" data-cmp-lookupkept>Kept with the project for the assistant. The model is off: nothing was searched and no value was filled in.</p>' : ''}`;
      return `<div class="mvcard" data-cmp-missing="${esc(c.memberId)}"><div class="mvhead"><span class="pname"><i class="dot" style="background:${p.color}"></i><span class="pn">${this.swapName({ plantId: p.plantId, name: p.latin || p.name, common: p.common || null })}</span></span><span class="small">${esc(known)}</span></div>${body}</div>`; };
    const withRef = free.filter((c) => refs.get(c.memberId)), batch = withRef.length >= 2 ? `<button type="button" class="btn-sm" data-act="settleRefAll" data-cmp-refall title="Fills every open spread with the middle of the recorded spreads of its own form. Each stays your assumption; change any of them before you accept.">Fill ${withRef.length} from the reference of their form</button>` : '';
    // ---- ON RECORD: one quiet table. Spread is the full width; spacing is centre to centre.
    const cell = (cls, main, sub) => `<td class="${cls}">${main}${sub ? `<small>${esc(sub)}</small>` : ''}</td>`, spc = (sp) => (sp.centreM !== null && sp.centreM !== undefined ? `${m2(sp.centreM)} m` : 'plants touch'), spSub = (sp, t) => (sp.gapM !== null && sp.gapM !== undefined && Math.abs(sp.gapM) < 1e-9 ? 'plants touch · ' : '') + t;
    const rows = R.plants.map((p) => { const cr = by(p.id, 'radiusM'), ch = by(p.id, 'heightM');
      return `<tr data-cmp-prow="${esc(p.id)}"><td><span class="pname"><i class="dot" style="background:${p.color}"></i><span><b>${esc(p.name)}</b></span></span></td>${cell('', Math.round(p.share.v * 100) + ' %', '')}${cr ? cell('miss', 'To decide', 'above') : cell(unc(p.radius.kind) ? 'prop' : '', m2(p.radius.v * 2) + ' m', BASIS[p.radius.kind])}${p.spacing.na ? cell('na', '—', 'set by the grid') : cr ? cell('na', '—', 'follows the spread') : p.spacing.missing ? cell('prop', m2(p.radius.v * 2) + ' m', 'plants touch · rule P-S1') : p.spacing.proposed ? cell('prop', spc(p.spacing), spSub(p.spacing, 'proposed · rule P-S1')) : cell(unc(p.spacing.kind) ? 'prop' : '', spc(p.spacing), spSub(p.spacing, BASIS[p.spacing.kind] || ''))}${ch ? `<td class="prop"><select class="choose" name="st-${esc(p.id)}-heightM" data-cmp-choose="${esc(p.id)}|heightM" aria-label="Height of ${esc(p.name)}">${ch.opts.map((o, i) => `<option value="${i}" ${i === ch.pre ? 'selected' : ''}>${range(o)} m · ${esc(o.source)}</option>`).join('')}<option value="">Leave open</option></select><small>the sources differ</small></td>` : p.height.v === null ? cell('na', '—', 'not on record') : cell('', m2(p.height.v) + ' m', BASIS[p.height.kind])}</tr>`; }).join('');
    const rules = R.rules.map((r) => `<tr><td colspan="2"><b>${esc(r.label)}</b></td><td colspan="3" class="${r.missing || r.derived || unc(r.kind) ? 'prop' : ''}" data-cmp-rule="${r.missing ? 'missing' : r.derived ? 'derived' : r.here ? 'stated' : 'mix'}">${r.missing ? (r.label.startsWith('Grid') ? 'Square grid at the largest centre distance of the plants' : 'Each plant as often as its share, spread evenly') : esc(r.text)}<small>${r.missing ? 'follows from the sizes above · rule ' + (r.label.startsWith('Grid') ? 'P-G1' : 'P-O1') : r.here ? 'stated for this placement' : r.derived ? 'derived from this mix · not stated yet' : esc(BASIS[r.kind] || '')}</small></td></tr>`).join('');
    const where = a ? P.targetLabel(a) : ctx.req ? (ctx.req.line ? `a line in ${short(this.bedName(ctx.req.line.bedId))}` : this.targetWord(ctx.req.target)) : '', canTrial = !need.length && !R.other.length && !!(a || ctx.req), onRec = R.plants.length - need.length;
    const lead = need.length ? `${where ? `Nothing is planted in <b>${esc(where)}</b> yet. ` : ''}<b>${plural(need.length, 'plant')}</b> of ${R.plants.length} ${need.length === 1 ? 'needs' : 'need'} a decision before ${esc(KIND_WORD[kind])} can be placed. Everything else is on record.` : `${where ? `Nothing is planted in <b>${esc(where)}</b> yet. ` : ''}Every value ${esc(KIND_WORD[kind])} needs is on record. Accepting makes them your design choice for this mix; it verifies nothing about the site.`;
    this.ask(`${short(m.name)} as ${KIND_WORD[kind]} · before planting`, `<div class="mvr" data-cmp-settle="${mixId}" data-kind="${kind}" data-need="${need.length}" data-free="${free.length}"><p class="minor" data-cmp-settlelead>${lead}</p>
${need.length ? `<div class="mvsec"><div class="eyebrow">To decide · ${need.length}</div>${batch}</div>${need.map(card).join('')}` : ''}
<details class="mvknown" data-cmp-known ${need.length ? '' : 'open'}><summary>${need.length ? `On record · ${plural(onRec, 'plant')}${R.rules.length ? ' · ' + R.rules.map((r) => r.label.toLowerCase()).join(', ') : ''}` : 'The values'}</summary><table class="ptable settle" data-cmp-ptable><thead><tr><th>Plant</th><th>Share</th><th title="The full width of one plant">Spread</th><th title="Centre to centre">Spacing</th><th>Height</th></tr></thead><tbody>${rows}${rules}</tbody></table><p class="small">Spread is the full width of one plant. Spacing is measured centre to centre.</p></details>
<div data-cmp-settleest>${this.settleEstimateHtml()}</div>
${R.other.length ? `<div class="callout warn" data-cmp-settleother><strong>Not settled here</strong>${R.other.map((t) => `<p>${esc(t)}</p>`).join('')}<p>This is part of the mix itself: open it in Planting Strategy.</p></div>` : ''}<p class="small" data-cmp-settlemsg hidden></p></div>`,
      [{ label: 'Open the mix', act: 'stage', data: { stage: 'mix', mix: mixId } }, ...(canTrial ? [{ label: 'Try as a trial', act: 'settleTrial' }] : []), { label: a || ctx.req ? 'Accept and plant' : 'Accept values', act: 'settleYes', primary: true }], { cancel: 'Cancel', wide: true });
  },
  // what the values on the page would come to on the ground that waits: read from the page, so it follows what is typed
  settleEstimateHtml() {
    const S = this.settle; if (!S) return ''; const P = this.P, a = S.asgId ? P.plan.get(S.asgId) : null, q = S.req, x0 = this.s.mix(S.mixId), el = this.modalEl, C = this.sizeChoices(S.mixId); if (!x0) return '';
    const T = a ? null : q && q.target && this.targetOf ? this.targetOf(q.target) : null, line = a ? a.line : q ? q.line : null, areaM2 = a ? a.areaM2 : T ? T.areaM2 : null, lengthM = line ? line.lengthM || null : null;
    if (S.kind !== 'row' && !(areaM2 > 0)) return ''; if (S.kind === 'row' && !(lengthM > 0)) return '';
    const typed = (id) => { const c = C.find((k) => k.memberId === id && k.field === 'radiusM'); if (!c || !el) return null; if (c.opts.length) { const r = el.querySelector(`input[name="st-${CSS.escape(id)}-radiusM"]:checked`), o = r ? c.opts[Number(r.value)] : c.opts[c.pre] || null; return o ? o.v * 2 : null; } const inp = el.querySelector(`[data-settle-spread="${CSS.escape(id)}"]`), v = inp ? Number(String(inp.value).replace(',', '.')) : NaN; return v > 0 ? v : null; };
    const rd = this.readiness(this.mix(S.mixId), S.kind, a), members = x0.members.filter(hasShare).map((x) => { const r = num(x.radiusM) && x.radiusM > 0 ? x.radiusM * 2 : typed(x.id), sp = x.spacing && r ? (x.spacing.kind === 'edge_gap_m' ? r + x.spacing.valueM : x.spacing.valueM) : null, plant = this.s.store.plant(x.plantId) || {}, cover = !!(x.proportion && x.proportion.intent === 'cover');
      return { id: x.id, spreadM: r, spacingM: sp, cover, share: cover ? x.proportion.value : x.weight, layer: layerOf({ growthForm: plant.growthForm, heightM: x.heightM }) }; });
    const grid = S.kind === 'points' ? (rd.grid ? rd.grid.spacingM : Math.max(0, ...members.map((k) => k.spacingM || k.spreadM || 0)) || null) : null;
    return this.estimateHtml(estimatePlacement({ kind: S.kind, areaM2: S.kind === 'row' ? null : areaM2, lengthM, members, gridM: grid, layout: (rd.grid && rd.grid.layout) || 'square' }), { open: members.filter((k) => !k.spreadM).length, ground: S.kind === 'row' ? `${f1(lengthM)} m line` : `${f1(areaM2)} m²` });
  },
  settleEst() { const el = this.modalEl && this.modalEl.querySelector('[data-cmp-settleest]'); if (el) el.innerHTML = this.settleEstimateHtml(); },
  // a spread from the reference of the plant's own form: typed into the field, where it stays the designer's assumption
  settleRefUse(memberId, value) { const inp = this.modalEl && this.modalEl.querySelector(`[data-settle-spread="${CSS.escape(memberId)}"]`); if (!inp) return; inp.value = value; inp.dataset.fromRef = '1'; this.settleEst(); inp.focus(); },
  settleRefAll() { for (const b of this.modalEl.querySelectorAll('[data-cmp-refuse]')) { const inp = this.modalEl.querySelector(`[data-settle-spread="${CSS.escape(b.dataset.member)}"]`); if (inp && !String(inp.value).trim()) { inp.value = b.dataset.value; inp.dataset.fromRef = '1'; } } this.settleEst(); },
  targetWord(t) { if (!t) return ''; if (t.kind === 'bed') return short(this.bedName(t.bedId)); const T = this.targetOf ? this.targetOf(t) : null; return t.kind === 'region' ? `a local area of ${short(this.bedName(t.bedId))}` : T && T.bedIds && T.bedIds.length === 1 ? `a zone of ${short(this.bedName(T.bedIds[0]))}` : 'the zones of this class'; },
  // read the dialog: the sizes chosen. -> { ops } or { error }
  settleRead(mixId) {
    const C = this.sizeChoices(mixId), el = this.modalEl, ops = [];
    for (const c of C) { if (c.opts.length) { const r = el.querySelector(`input[name="st-${CSS.escape(c.memberId)}-${c.field}"]:checked, select[name="st-${CSS.escape(c.memberId)}-${c.field}"]`), o = r && r.value !== '' ? c.opts[Number(r.value)] : null; if (!o) { if (c.required) return { error: `Choose one of the recorded sizes of ${c.name}.` }; continue; }
        ops.push({ type: 'set_parameter', memberId: c.memberId, field: c.field, value: o.v, refs: o.refs, note: `one of the recorded values (${o.source}), chosen by the designer in Composition` }); }
      else { const inp = el.querySelector(`[data-settle-spread="${CSS.escape(c.memberId)}"]`), v = inp ? Number(String(inp.value).trim().replace(',', '.')) : NaN; if (!(v > 0) || v > 20) return { error: `${c.name} is still open: give its spread (the full width of one plant, in metres), use the reference, add a record, or replace it.`, focus: inp };
        ops.push({ type: 'set_parameter', memberId: c.memberId, field: 'radiusM', value: Math.round((v / 2) * 1000) / 1000, note: `half of a spread of ${v} m stated by the designer in Composition${inp.dataset.fromRef ? ' (the middle of the spreads recorded for other plants of its form)' : ''}; no source records one for this plant; a design choice, not a plant fact` }); } }
    return { ops };
  },
  settleSay(text, focus = null) { const p = this.modalEl.querySelector('[data-cmp-settlemsg]'); if (p) { p.hidden = false; p.textContent = text; p.className = 'small warnline'; } if (focus) focus.focus(); },
  // the sizes chosen go into the mix (one step of its own history), then the engine's proposals, then (only on Accept) their confirmation
  settleMix(mixId, ops, { confirm }) {
    const s = this.s; try { if (ops.length) { s.apply({ label: 'choose the sizes of the plants', mixId, expectRevision: s.mix(mixId).revision, edit: { type: 'batch', ops } }); this.ui.mix.save(); this.sync(); } }
    catch (e) { if (!(e instanceof MixError)) throw e; return e.message; }
    return this.mixTurns(mixId, { propose: true, confirm }) < 0 ? 'The values could not be recorded for this mix.' : null;
  },
  settleYes() {
    const S = this.settle; if (!S) return; const got = this.settleRead(S.mixId); if (got.error) return this.settleSay(got.error, got.focus);
    const err = this.settleMix(S.mixId, got.ops, { confirm: true }); if (err) return this.settleSay(err);
    const P = this.P, m = this.mix(S.mixId), rd = this.readiness(m, S.kind); if (!rd.ready) return this.settleSay((rd.blockers || [])[0] || 'This mix still cannot be placed as ' + KIND_WORD[S.kind] + '.');
    // what was derived for this kind is now stated: for the placements that follow, and for those that wait
    const o = rd.order && rd.order.source === 'derived', g = S.kind === 'points' && rd.grid && rd.grid.source === 'derived' ? rd.grid : null, was = this.accepted(S.mixId, S.kind) || {};
    if (o || g || was.order || was.spacingM) this.accept(S.mixId, S.kind, { revision: m.revision, order: !!(o || was.order), spacingM: g ? g.spacingM : was.spacingM || null, layout: g ? g.layout || 'square' : was.layout || null });
    this.settle = null; this.closeModal(); let plants = 0, placed = 0; const failed = [];
    const ids = this.notCurrent(S.mixId); if (ids.length) { const r = this.placeAll(ids); failed.push(...r.failed); }
    for (const a of P.plan.list.filter((x) => x.mixId === S.mixId && x.pattern === S.kind).slice()) { const st = P.stateOf(a.id).state; if (st === 'provisional' || st === 'trial') this.stateDerived(a.id); }
    for (const a of P.plan.list.filter((x) => x.mixId === S.mixId)) { const st = P.stateOf(a.id); if (st.state === 'placed') { placed++; plants += st.plants || 0; } }
    let res = null; if (S.req) res = this.paint({ ...S.req, mixId: S.mixId, kind: S.kind, settled: true }, S.overlap);
    if (!S.req) this.toast(failed.length ? `Values accepted. ${failed.length} could not be placed: ${failed[0].why}` : placed ? `Values accepted · ${plural(placed, 'placement')} · ${plural(plants, 'plant')}` : `Values accepted: ${short(m.name)} is ready as ${KIND_WORD[S.kind]}.`, failed.length ? 'warn' : 'info');
    this.ui.refresh(); return res;
  },
  // a trial: the values are recorded as proposed (not confirmed), the ground is planted and marked, and nothing is counted
  settleTrial() {
    const S = this.settle; if (!S) return; const err = this.settleMix(S.mixId, [], { confirm: false }); if (err) return this.settleSay(err);
    this.settle = null; this.closeModal(); if (S.asgId) return this.trialYes(S.asgId);
    const res = S.req ? this.paint({ ...S.req, mixId: S.mixId, kind: S.kind, settled: true, trial: true }, S.overlap) : null; this.ui.refresh(); return res;
  },
  // state, for one placement, what the engine derived for it (workbench.js · confirmHere), without a message of its own
  stateDerived(id) { const t = this.toast; this.toast = () => {}; try { return this.confirmHere(id); } finally { this.toast = t; } },

  // apply the session's own turns to a mix: its proposals, and (only on the designer's word) their confirmation. -> turns applied, -1 on refusal
  mixTurns(mixId, { propose = true, confirm = false } = {}) {
    const s = this.s, skip = (e) => { if (!(e instanceof MixError) || e.code !== 'NO_CHANGE') throw e; }; let n = 0;
    try { if (propose) { try { s.apply(s.planProvisionalParameters(mixId)); n++; } catch (e) { skip(e); } } if (confirm) { try { s.apply(s.planConfirm(mixId)); n++; } catch (e) { skip(e); } } }
    catch (e) { if (!(e instanceof MixError)) throw e; this.toast(e.message, 'warn'); return -1; }
    if (n) { this.ui.mix.save(); this.sync(); } return n;
  },
  // every assignment of a mix that holds no current placement is pointed at the mix as it is now and placed. -> { done, failed }
  placeAll(ids, { trialId = null } = {}) {
    const P = this.P, done = [], failed = []; this.holdLayerLocks();      // a locked layer is kept through a re-check
    for (const id of ids) { const a = P.plan.get(id); if (!a) continue; try { const rv = P.revalidate(id); for (const n of (rv && rv.notes) || []) if (n.kind === 'resettled') this.toast(n.note, 'warn'); if (id === trialId && P.stateOf(id).state === 'provisional') P.setOptions(id, { trial: true }, 'place as a trial'); done.push(id); } catch (e) { if (!(e instanceof PlaceError)) throw e; failed.push({ id, mix: a.mixName, why: e.message }); } }
    this.save(); return { done, failed };
  },
  // the assignments of a mix that hold no current placement (after a change of the mix: all of them)
  notCurrent(mixId) { const P = this.P; return P.plan.list.filter((a) => a.mixId === mixId && !['placed', 'trial', 'empty'].includes(P.stateOf(a.id).state)).map((a) => a.id); },
  paramsUse(mixId) { this.closeModal(); const n = this.mixTurns(mixId, { propose: true }); if (n < 0) return; const ids = this.notCurrent(mixId); if (ids.length) this.placeAll(ids); this.toast(n ? 'Proposed values recorded for this mix · not confirmed. Its beds can be placed as a trial.' : 'Nothing was left to propose.'); this.ui.refresh(); },
  paramsConfirm(mixId) {
    this.closeModal(); const n = this.mixTurns(mixId, { propose: true, confirm: true }); if (n < 0) return; const P = this.P, ids = this.notCurrent(mixId), r = ids.length ? this.placeAll(ids) : { done: [], failed: [] }, plants = r.done.reduce((k, id) => k + (P.stateOf(id).plants || 0), 0);
    if (r.failed.length) this.toast(`Values confirmed. ${r.failed.length} could not be placed: ${r.failed[0].why}`, 'warn'); else this.toast(ids.length ? `Values confirmed · ${plural(r.done.length, 'assignment')} placed · ${plural(plants, 'plant')}` : 'Values confirmed: this mix is ready to place.'); this.ui.refresh();
  },
  trialYes(id) {
    this.closeModal(); const P = this.P, a = P.plan.get(id); if (!a) return; const n = this.mixTurns(a.mixId, { propose: true }); if (n < 0) return;
    try { if (P.stateOf(id).state !== 'provisional') P.revalidate(id); if (P.stateOf(id).state === 'provisional') P.setOptions(id, { trial: true }, 'place as a trial'); } catch (e) { if (!(e instanceof PlaceError)) throw e; this.toast(e.message, 'warn'); this.ui.refresh(); return; }
    this.save(); const st = P.stateOf(id); this.asgId = id; const imp = st.state === 'trial' ? P.trialImpact(id) : null; this.toast(st.state === 'trial' ? `Placed as a trial · ${plural(st.plants, 'plant')} · counted in no total · the committed design is unchanged${imp && imp.wouldDisplace ? ` · confirming would take ${plural(imp.wouldDisplace, 'plant')} out of ${imp.byAssignment.map((b) => short(b.mix)).join(', ')}` : ''}` : 'It could not be placed as a trial: see the inspector.', st.state === 'trial' ? 'info' : 'warn'); this.ui.refresh();
  },
  mixRecheck(mixId) { this.closeModal(); const s = this.s; try { s.revalidate(mixId); } catch (e) { if (!(e instanceof MixError)) throw e; this.toast(e.message, 'warn'); return; } this.ui.mix.save(); this.sync(); const rd = this.readiness(this.mix(mixId)); this.toast(rd && rd.ready ? 'Re-checked against the design as it is now.' : 'Re-checked. It still needs parameters before it can be placed.', rd && rd.ready ? 'info' : 'warn'); this.ui.refresh(); },

  // ---------------------------------------------------------------- out of date: one list, one step
  // the assignments that wait for the designer: out of date, or held back by a mix that has since become ready
  waiting() { const P = this.P; return P.plan.list.map((a) => ({ a, st: P.stateOf(a.id) })).filter(({ a, st }) => st.state === 'stale' || (st.state === 'blocked' && ((st.reasons || []).some((t) => /stale/.test(t)) || (this.readiness(this.mix(a.mixId), a.pattern, a) || {}).ready))); },
  recheckDialog() {
    const W = this.waiting(); if (!W.length) return; const P = this.P;
    this.ask(`Re-check ${plural(W.length, 'assignment')}`, `<p class="minor">These were made against an earlier state of the design or of a mix. Their last plants stay on the plan, faint, and are in no total until they are checked again.</p><table class="ptable" data-cmp-rechecklist><thead><tr><th>Mix</th><th>Where</th><th>Why</th><th class="num">Last result</th></tr></thead><tbody>${W.map(({ a, st }) => `<tr data-asg="${a.id}"><td><b>${esc(short(a.mixName))}</b></td><td>${esc(P.targetLabel(a))}</td><td>${esc(st.state === 'stale' ? this.staleWhy(st.reasons) : 'Its mix is ready now.')}</td><td class="num">${st.plants ? plural(st.plants, 'plant') : '—'}</td></tr>`).join('')}</tbody></table><div class="callout"><strong>What re-checking does</strong><p>Each mix is checked against the beds as they are now (nothing of the mix changes), and each assignment is placed again on the current outline. Plants you kept by hand stay where they still pass. Undo takes each step back.</p></div>`,
      [{ label: `Re-check and place again (${W.length})`, act: 'recheckYes', data: { ids: W.map((w) => w.a.id).join(',') }, primary: true }], { wide: true });
  },
  // the re-check itself: the stale mixes involved are validated again by the mix session, then each assignment is placed again.
  // FINAL REFINEMENT (audit C3): where that would change plants already on the plan, nothing is replaced before the designer has
  // seen the difference. The new result is solved, taken back at once (the engine's own undo), and shown beside the last result:
  // plants and species before → after. "Apply the re-check" brings exactly that result (redo); "Keep the last result" leaves the
  // plan as it was, still marked out of date. An assignment with no plants yet has nothing to compare and is placed directly.
  recheckCounts(ids) { const P = this.P, out = new Map(); for (const id of ids) { const r = P.result(id), by = new Map(); if (r && r.ok) for (const q of r.plants) { const e = by.get(q.plantId) || by.set(q.plantId, { name: q.name, n: 0 }).get(q.plantId); e.n++; } out.set(id, { plants: r && r.ok ? r.plants.length : 0, by }); } return out; },
  recheck(ids, { confirmed = false } = {}) {
    this.closeModal(); const P = this.P, s = this.s, list = ids.map((id) => P.plan.get(id)).filter(Boolean); let re = 0;
    for (const id of new Set(list.map((a) => a.mixId))) { const x = s.mixes.find((k) => k.id === id); if (x && x.validation && x.validation.readiness === 'stale') { try { s.revalidate(id); re++; } catch (e) { if (!(e instanceof MixError)) throw e; } } }
    if (re) { this.ui.mix.save(); this.sync(); }
    const before = this.recheckCounts(list.map((a) => a.id)), depth = P.undoStack.length;
    const r = this.placeAll(list.map((a) => a.id)), open = r.done.filter((id) => OPEN_STATES.includes(P.stateOf(id).state)), plants = r.done.reduce((k, id) => k + (P.stateOf(id).plants || 0), 0);
    const after = this.recheckCounts(r.done), rows = r.done.map((id) => { const a = P.plan.get(id), b = before.get(id) || { plants: 0, by: new Map() }, c = after.get(id), ids2 = new Set([...b.by.keys(), ...c.by.keys()]);
      const sp = [...ids2].map((k) => ({ name: (c.by.get(k) || b.by.get(k)).name, was: (b.by.get(k) || { n: 0 }).n, now: (c.by.get(k) || { n: 0 }).n })).filter((x) => x.was !== x.now).sort((x, y) => Math.abs(y.now - y.was) - Math.abs(x.now - x.was));
      return { id, mix: a ? a.mixName : id, where: a ? P.targetLabel(a) : '', was: b.plants, now: c.plants, state: P.stateOf(id).state, sp }; });
    const changes = rows.filter((x) => x.was > 0 && (x.was !== x.now || x.sp.length)), steps = P.undoStack.length - depth;
    if (!confirmed && changes.length && steps > 0 && steps === r.done.length) {
      for (let i = 0; i < steps; i++) P.undo(); this.save(); this._recheck = { ids: list.map((a) => a.id), steps, rev: P.rev };
      const d = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0'), was = changes.reduce((k, x) => k + x.was, 0), now = changes.reduce((k, x) => k + x.now, 0), same = rows.length - changes.length;
      this.ask('Re-check changes the planting', `<p class="minor">Checked against the design as it is now, ${plural(changes.length, 'placement')} would not come back the same. Nothing has been replaced yet: the plan still shows the last result.</p><table class="ptable" data-cmp-recheckdiff><thead><tr><th>Mix</th><th>Where</th><th class="num">Last result</th><th class="num">Re-checked</th><th class="num">Change</th></tr></thead><tbody>${changes.map((x) => `<tr data-asg="${x.id}"><td><b>${esc(short(x.mix))}</b>${x.sp.length ? `<small class="spdiff">${x.sp.slice(0, 5).map((q) => `${esc(short(q.name))} ${q.was} → ${q.now}`).join(' · ')}${x.sp.length > 5 ? ` · ${x.sp.length - 5} more` : ''}</small>` : ''}</td><td>${esc(x.where)}</td><td class="num">${x.was}</td><td class="num">${x.state === 'placed' || x.state === 'empty' || x.state === 'trial' ? x.now : '—'}</td><td class="num"><b>${x.state === 'placed' || x.state === 'empty' || x.state === 'trial' ? d(x.now - x.was) : 'needs values'}</b></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="2">In all</td><td class="num">${was}</td><td class="num">${now}</td><td class="num"><b>${d(now - was)}</b></td></tr></tfoot></table>${same ? `<p class="minor">${plural(same, 'other placement')} ${same === 1 ? 'comes' : 'come'} back with the same plants, or had none yet.</p>` : ''}<div class="callout"><strong>Your choice</strong><p>Apply places the re-checked result (one Undo step each). Keep leaves the last result on the plan, faint and out of any total, until you re-check.</p></div>`,
        [{ label: 'Apply the re-check', act: 'recheckApply', primary: true }], { wide: true, cancel: 'Keep the last result' });
      this.ui.refresh(); return { ...r, pending: true, changes };
    }
    if (r.failed.length) this.toast(`${r.failed[0].mix} could not be re-checked: ${r.failed[0].why}`, 'warn'); else if (open.length) this.toast(`Re-checked. ${plural(open.length, 'assignment')} still ${open.length === 1 ? 'needs' : 'need'} parameters: see the inspector.`, 'warn'); else this.toast(`Re-checked on the current design · ${plural(r.done.length, 'assignment')} · ${plural(plants, 'plant')}`);
    this.ui.refresh(); return r;
  },
  // the designer has seen the difference and takes the re-checked result: the very result that was solved (redo), or a fresh run if the plan moved on meanwhile
  recheckApply() { const K = this._recheck, P = this.P; this._recheck = null; this.closeModal(); if (!K) return null;
    if (P.rev === K.rev && P.redoStack.length >= K.steps) { for (let i = 0; i < K.steps; i++) P.redo(); this.save(); const n = K.ids.reduce((k, id) => k + (P.stateOf(id).plants || 0), 0); this.toast(`Re-checked on the current design · ${plural(K.ids.length, 'assignment')} · ${plural(n, 'plant')}`); this.ui.refresh(); return { done: K.ids, failed: [] }; }
    return this.recheck(K.ids, { confirmed: true }); },
};
export function installReadiness(C) { for (const [k, fn] of Object.entries(readiness)) C.prototype[k] = fn; }
