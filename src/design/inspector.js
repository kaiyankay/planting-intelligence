// Phase 02.2 · the Inspector (right): what is known about the thing in focus, and a way to point at any part of it.
//
//   Conditions   the lawns in focus (or the whole site): Light / Ground / Soil / Spatial / your own fields, each with its value or
//                "Unknown"; then the classification as a legend of the classes that are present.
//   Beds         the beds, or the selected bed with its planting zones (the classes found inside it) and the Beds / Zones view switch.
//
// Every row can be clicked. A click only says "this is what I mean": it puts a reference into the shared context, which the
// command bar shows as a chip. Nothing is written and nothing is sent by clicking. Details (source, coverage, evidence, exact
// figures) open on demand. DOM only; every number comes from the workspace.
import { SOIL_INPUTS } from './workspace.js';
import { classColor, SCHEMES } from './cells.js';
import { conditionStats } from './overlay.js';
import { fieldCatalog, FIELD_GROUPS } from './context.js';
import { icon, schemeTitle, schemeBasis } from './panels.js';
import { SUN_DAYS, SUN_VARIANTS } from '../site/style.js';

const pct = (v) => (v >= 0.995 ? '100' : v > 0 && v < 0.005 ? '<1' : String(Math.round(v * 100)));
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : (w.endsWith('s') ? 'es' : 's')}`;
// the short name of a class in a list: its first two conditions; the rest is counted and opens on click
const shortLabel = (c) => { const k = (c && c.conditions) || []; return k.length <= 2 ? c.label : `${k.slice(0, 2).map((x) => x.label).join(' · ')} +${k.length - 2} more`; };
const put = (el, ...kids) => { for (const k of kids.flat()) if (k != null && k !== false) el.append(k); return el; };

import { rawSection } from '../project/conditions.js';
import { bedsOfClass, clearBeds } from '../project/spatial.js';
import { axisDef } from './cells.js';
export function renderInspector(ui) {
  const el = ui.inspectEl, S = ui.S, step = S.step, h = ui.h;
  if (step === 'site' || S.view === 'section' || S.inspect) { el.hidden = true; el.replaceChildren(); return; }      // a point read (the site inspector) takes this place while it is open
  if (step === 'compose' || step === 'overview') { el.hidden = true; el.replaceChildren(); return; }
  if (step === 'mix') { const kb = el.querySelector('.body'), top = kb ? kb.scrollTop : 0, k0 = el.dataset.key; ui.mix.renderInspector(el); el.dataset.key = 'mix|' + ui.mix.view + '|' + (ui.mix.s ? `${ui.mix.s.openMixId}|${ui.mix.s.memberId}` : ''); const nb = el.querySelector('.body'); if (nb && k0 === el.dataset.key) nb.scrollTop = top; return; }      // Phase 03.2
  const keep = el.querySelector('.body') ? el.querySelector('.body').scrollTop : 0, was = el.dataset.key;
  el.hidden = false; el.dataset.step = step; el.classList.toggle('min', !!ui.insp.min);
  const body = h('div', { class: 'body' }), head = step === 'conditions' ? conditionsHead(ui) : bedsHead(ui);
  if (!ui.insp.min) { if (step === 'conditions') conditions(ui, body); else beds(ui, body); }
  el.replaceChildren(head, body); el.dataset.key = step + '|' + (step === 'beds' ? ui.selBed || '' : '');
  body.scrollTop = was === el.dataset.key ? keep : 0;
}
const minBtn = (ui) => ui.h('button', { class: 'x', 'aria-label': ui.insp.min ? 'Open inspector' : 'Minimise inspector', 'aria-expanded': String(!ui.insp.min), 'data-inspector-toggle': '', onclick: () => { ui.insp.min = !ui.insp.min; ui.refresh(); requestAnimationFrame(() => ui.relayout()); } }, ui.insp.min ? '+' : '–');

// ================================================================ CONDITIONS
function conditionsHead(ui) {
  const h = ui.h, ws = ui.ws, ids = ui.scopeIds(), st = ws.scopeStats(ui.S.sel.length && ui.legendScope !== 'site' ? ui.S.sel : null), hasSel = ui.S.sel.length > 0 && ui.S.sel.length < ui.allIds().length;
  return h('header', {}, h('div', { class: 'ttl' }, h('h2', { 'data-inspector-title': '' }, 'Conditions'), h('span', { class: 'num', 'data-inspector-area': '', title: `${ws._cells(ids).length} cells of 1 m` }, `${ui.scopeLabel()} · ${ui.fmt(st.areaM2, 0)}\u00a0m²`)),
    h('div', { class: 'sub' }, ws.scenario.assumption ? h('span', { class: 'st user_defined', title: ws.scenario.description }, 'demo scenario') : null,
      hasSel ? h('button', { class: 'link', 'data-scope-toggle': '', title: 'Read the figures for the selection or for the whole site. The drawing shows every lawn either way.', onclick: () => { ui.legendScope = ui.legendScope === 'site' ? 'focus' : 'site'; ui.applyAll(); } }, ui.legendScope === 'site' ? 'show selection' : 'show whole site') : null),
    minBtn(ui));
}
function conditions(ui, el) {
  if (ui.rawField) { const r = rawSection(ui); if (r) put(el, r); }
  else classes(ui, el, ui.scopeIds());      // the legend of what is on the map comes first; the single conditions follow
  // existing trees removed in 01 change what is read here: said once, where the conditions are read, with the way back to the trees
  { const te = ui.site ? ui.site.treeEffect() : null; if (te && te.removed) { const n = te.removed, t = `${n} existing tree${n === 1 ? '' : 's'} removed in 01`;
    put(el, ui.h('p', { class: 'note treesout' + (te.state === 'recomputed' ? '' : ' warn'), 'data-trees-removed': String(n), 'data-trees-sun': te.state },
      te.state === 'recomputed' ? `Read without ${t}: sun exposure and crown cover are computed for the trees that stand. ` : te.state === 'loading' ? `Read without ${t}: crown cover is computed for the trees that stand; the sun analysis is being read. ` : `${t[0].toUpperCase() + t.slice(1)}: crown cover is computed for the trees that stand; sun exposure is still the one with every tree standing. `,
      ui.h('button', { class: 'link', 'data-trees-open': '', onclick: () => { ui.siteObj = 'existingTrees'; ui.setStep('site'); } }, 'Existing trees'))); } }
  const h = ui.h, ws = ui.ws, ids = ui.scopeIds(), cells = ws._cells(ids), g = ws.grid, items = cells.map((c) => ({ cell: c, areaM2: c.areaM2 })), st = conditionStats(g, items), cov = ws.coverage(ids), total = st.areaM2 || 1;
  const num = (f, d = 1, unit = '') => { const s = st.numeric[f]; return s && s.mean != null ? { text: `${ui.fmt(s.mean, d)}${unit}`, sub: `${ui.fmt(s.min, d)}–${ui.fmt(s.max, d)}` } : null; };
  const catText = (by) => Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, a]) => `${k} ${pct(a / total)}\u00a0%`).join(' · ');
  // value of every field in the scope: { text, sub, known: 0..1 }
  const read = (f) => {
    if (f.id === 'sunExposure') { const v = num('sunExposure', 1, '\u00a0h'); return { ...v, known: 1 }; }
    if (f.id === 'underCrown') return { text: `${ui.fmt(st.underCrownAreaM2, st.underCrownAreaM2 < 100 ? 1 : 0)}\u00a0m²`, sub: `${pct(st.underCrownAreaM2 / total)}\u00a0%`, known: 1 };
    if (f.id === 'slope') return { ...num('slope', 1, '\u00a0%'), known: 1 };
    if (f.id === 'elevation') return { ...num('elevation', 1, '\u00a0m'), known: 1 };
    if (f.origin === 'model') { const v = num(f.id, 1, '\u00a0m'); return v ? { ...v, known: 1 } : { text: '—', known: 0 }; }
    if (f.origin === 'soil') { const L = cov.layers[f.id], k = L.knownFraction; if (!k) return { known: 0 }; const n = st.numeric[f.id], c = st.category[f.id]; return { text: n ? `${f.id === 'soilPH' ? 'pH ' : ''}${ui.fmt(n.mean, 1)}${f.unit === 'm' ? ' m' : ''}` : catText(c.valuesByAreaM2), sub: n && n.min !== n.max ? `${ui.fmt(n.min, 1)}–${ui.fmt(n.max, 1)}` : null, known: k, evidence: L.byEvidenceM2 }; }
    const L = cov.custom && cov.custom[f.key], k = L ? L.knownFraction : 0; if (!k) return { known: 0 };
    const by = {}; let sum = 0, w = 0; for (const c of cells) { const v = g.value(c, f.id); if (v === null || v === undefined || v === '') continue; if (typeof v === 'number') { sum += v * c.areaM2; w += c.areaM2; } else by[v] = (by[v] || 0) + c.areaM2; }
    return { text: w ? `${ui.fmt(sum / w, 1)}${f.unit ? ' ' + f.unit : ''}` : catText(by), known: k };
  };
  const vals = h('div', { class: 'vals', 'data-values': '' });
  const cat = fieldCatalog(ws), sunDay = SUN_DAYS.find((d) => d[0] === ws.day)[1], sunVar = SUN_VARIANTS.find((v) => v[0] === ws.variant)[1].toLowerCase();
  for (const [gid, glabel] of FIELD_GROUPS) {
    const fs = cat.filter((f) => f.group === gid); if (!fs.length && gid !== 'custom') continue;
    const list = h('ul', { class: 'frows', 'data-group': gid });
    for (const f of fs) {
      const v = read(f), on = ui.fieldRef === f.id, state = v.known >= 0.995 ? 'known' : v.known > 0 ? 'partial' : 'unknown';
      const row = h('li', { class: 'frow ' + state + (on ? ' on' : ''), 'data-field': f.id, 'data-state': state },
        h('button', { class: 'fbtn', 'aria-pressed': String(on), 'aria-expanded': String(on), title: f.editable ? (state === 'unknown' ? `Nothing is known about ${f.label.toLowerCase()} here. Click to point at it.` : 'Click to point at it and to see where the value comes from') : 'From the site model. Click to see the source.', onclick: () => ui.pickField(on ? null : f.id) },
          h('span', { class: 'fl' }, f.label), state === 'unknown' ? h('span', { class: 'fv null' }, 'Unknown') : h('span', { class: 'fv', title: v.text }, v.text, v.sub ? h('small', {}, v.sub) : null), state === 'partial' ? h('span', { class: 'fp', title: 'share of this area with a stated value; the rest stays unknown' }, `${pct(v.known)} % known`) : null),
        f.editable ? h('button', { class: 'fadd', 'data-add-field': f.id, 'aria-label': `Add ${f.label}`, title: `Add what you know about ${f.label.toLowerCase()}`, onclick: () => ui.pickField(f.id, { focus: true }) }, icon('add'), state === 'unknown' ? 'Add' : null) : null);
      if (on) put(row, h('div', { class: 'fd', 'data-field-detail': f.id },
        f.origin === 'model' ? h('p', {}, f.source, f.id === 'sunExposure' ? ` Shown: ${sunDay}, ${sunVar}. One clear-sky day, not a year.` : '') : null,
        f.origin === 'model' ? h('p', {}, h('span', { class: 'st ' + f.status }, f.status), ' covers the whole area · read only') : null,
        f.editable && state === 'unknown' ? h('p', {}, 'No record covers this area. It stays unknown until you say otherwise; nothing is filled in.') : null,
        f.editable && state !== 'unknown' ? h('p', {}, `Known on ${pct(v.known)} % of this area`, v.evidence ? ': ' + Object.entries(v.evidence).map(([k, a]) => `${k} ${ui.fmt(a, 0)}\u00a0m²`).join(', ') : '', ws.scenario.assumption ? '. Demo values are assumptions, not observations.' : '.') : null,
        f.temporalContext ? h('p', {}, `Applies: ${f.temporalContext}`) : null));
      put(list, row);
    }
    if (gid === 'custom') put(list, h('li', { class: 'frow add' }, h('button', { class: 'fbtn', 'data-new-field': '', onclick: () => ui.openTool('field') }, icon('add'), h('span', { class: 'fl' }, fs.length ? 'Another condition' : 'A condition of your own'))));
    put(vals, h('h3', {}, glabel, gid === 'soil' && !SOIL_INPUTS.slice(0, 5).some((s) => cov.layers[s.layer].knownFraction > 0) ? h('small', { 'data-soil-status': 'unknown' }, 'no test or observation yet') : null), list);
  }
  // the single values of the scope are a second reading: one line, opened on demand (they stay open while one is being edited)
  const open = !!ui.insp.values || !!ui.fieldRef, sun = num('sunExposure', 1, '\u00a0h'), sl = num('slope', 1, '\u00a0%');
  put(el, h('button', { class: 'valtoggle', 'data-values-toggle': '', 'aria-expanded': String(open), onclick: () => { ui.insp.values = !open; ui.refresh(); } }, h('span', {}, 'Values on this ground'), h('small', {}, [sun ? 'sun\u00a0' + sun.text : null, sl ? 'slope\u00a0' + sl.text : null].filter(Boolean).join(' · ')), h('i', { 'aria-hidden': 'true' }, open ? '–' : '+')));
  if (open) put(el, vals);
  if (ui.rawField) classes(ui, el, ids);
}
// what each classification is for, in the designer's terms. What it really sorts by is read from the rule and listed under it.
const SCHEME_MEANING = { habitat: 'Where a plant community would differ: light, the cover of tree crowns, and soil wherever soil is known.', light: 'How much direct sun the ground gets. Read it when light decides the planting.', spatial: 'Where the ground sits in the layout: beside a path, under a crown. Read it when edges and structure decide.', custom: 'Your own choice of conditions and limits.', phase02: 'Sun exposure with one limit.' };
// the classification: an honest title, what is not in it, and the classes that are present here
function classes(ui, el, ids) {
  const h = ui.h, ws = ui.ws, lg = ws.getClassLegend(ids), present = lg.classes.filter((c) => c.present), absent = lg.classes.filter((c) => !c.present), soil = Object.values(lg.soilNotInRule), unk = soil.filter((s) => s.knownFraction === 0), part = soil.filter((s) => s.knownFraction > 0 && s.knownFraction < 1);
  const X = ws._axisExtra ? ws._axisExtra() : {}, day = SUN_DAYS.find((d) => d[0] === ws.day)[1];
  const groups = (a) => { if (a.limits) { const L = a.limits, u = a.unit ? ' ' + a.unit : ''; return [`under ${L[0]}${u}`, ...L.slice(1).map((v, k) => `${L[k]}–${v}${u}`), `${L[L.length - 1]}${u} or more`]; } const d = axisDef(a.field, X); return (a.groups || d.order || []).map((k) => (d.labels && d.labels[k]) || String(k).replace(/_/g, ' ')); };
  put(el, h('div', { class: 'scheme', 'data-scheme-card': ws.scheme },
    h('div', { class: 'schead' }, h('h3', { class: 'ch first' }, SCHEMES[ws.scheme].label), h('button', { class: 'link', 'data-edit-rule': '', title: 'Fields and limits of this classification', onclick: () => ui.openTool('classify') }, 'Edit rules')),
    // FINAL IMPLEMENTATION (U02): the first level is the rule, its result and the unknowns; what the rule means and sorts by opens on demand
    unk.length === 5 ? h('p', { class: 'scnot', 'data-soil-unknown': '', title: 'No soil value is recorded here, so soil takes no part.' }, h('span', { class: 'st unknown' }, 'Soil unknown')) : unk.length + part.length ? h('p', { class: 'scnot', title: `Outside the classes or only partly known: ${[...unk, ...part].map((x) => x.label.toLowerCase()).join(', ')}.` }, h('span', { class: 'st unknown' }, 'Soil partly known')) : null,
    h('details', { class: 'scmore', 'data-scheme-more': '', open: ui.insp.scmore ? '' : null, ontoggle: (e) => { ui.insp.scmore = e.target.open; } }, h('summary', {}, 'How this is classed'),
      h('p', { class: 'scmean', 'data-scheme-meaning': '' }, SCHEME_MEANING[ws.scheme] || SCHEME_MEANING.custom),
      h('dl', { class: 'scaxes', 'data-class-basis': '' }, lg.axes.flatMap((a) => [h('dt', {}, a.label), h('dd', {}, groups(a).join(' · '), a.field === 'sunExposure' ? h('small', {}, `direct sun on ${day}`) : null)])),
      unk.length === 5 ? h('p', { class: 'scnot' }, 'No soil value is recorded here, so soil takes no part.') : null,
      h('p', { class: 'scnot quiet' }, 'A class groups ground with like conditions. It is not a suitability rating.'))));
  const list = h('ul', { class: 'crows', 'data-classes': '', 'data-scheme': ws.scheme, 'data-partial': String(lg.partial) });
  const row = (c) => { const on = ui.classFocus === c.classId, li = h('li', { class: 'crow' + (c.present ? '' : ' absent') + (on ? ' on' : ''), 'data-class': c.classId, 'data-class-key': c.classKey },
    h('button', { class: 'cbtn', 'aria-pressed': String(on), 'aria-expanded': String(on), disabled: c.present ? null : true, title: c.present ? 'Click to show this class on the drawing; click again to clear' : 'Not present in this area', onclick: () => ui.pickClass(on ? null : c.classId) },
      h('i', { class: 'sw' + (c.hasUnknown ? ' unk' : ''), style: `background-color:${classColor(c.number)}` }), h('b', {}, c.classId), h('span', { class: 'cl', title: c.label }, shortLabel(c)), h('span', { class: 'num' }, c.present ? `${ui.fmt(c.areaM2, c.areaM2 < 100 ? 1 : 0)}\u00a0m²` : '—'), h('span', { class: 'num pc' }, c.present ? pct(c.share) + '\u00a0%' : '')));
    if (on) put(li, h('div', { class: 'fd', 'data-class-detail': c.classId }, h('ul', {}, c.conditions.map((k) => h('li', {}, k.label, k.unknown ? ' (unknown here)' : ''))), h('p', {}, `${c.cellCount} cells · ${ui.fmt(c.areaM2, 1)} m² in ${ui.scopeLabel() === 'Whole site' ? 'the whole site' : ui.scopeLabel()}. A group of like conditions, not a suitability.`)));
    return li; };
  for (const c of present) put(list, row(c));
  if (ui.insp.absent) for (const c of absent) put(list, row(c));
  put(el, list, absent.length ? h('button', { class: 'link', 'data-absent-toggle': '', 'aria-expanded': String(!!ui.insp.absent), onclick: () => { ui.insp.absent = !ui.insp.absent; ui.refresh(); } }, ui.insp.absent ? 'Hide classes not present here' : `${plural(absent.length, 'class')} not present here`) : null);
}

// ================================================================ BEDS
function bedsHead(ui) {
  const h = ui.h, ws = ui.ws, sb = ui.bed(), total = ws.beds.reduce((a, b) => a + b.areaM2, 0);
  if (ui.zones) return h('header', {}, h('div', { class: 'ttl' }, h('h2', { 'data-inspector-title': '' }, 'Zones'), h('span', { class: 'num' }, sb ? sb.name : ws.beds.length ? `${plural(ws.beds.length, 'bed')}` : 'no bed yet')), h('div', { class: 'sub' }, h('span', { 'data-zones-priority': sb ? ws.bedScheme(sb).scheme : ws.scheme }, sb ? `Read by ${ws.bedScheme(sb).schemeLabel}` : `Global priority ${SCHEMES[ws.scheme].label} · conditions inside the beds`)), minBtn(ui));
  if (sb) return h('header', {}, h('div', { class: 'ttl' }, h('i', { class: 'sw bed' }), h('input', { type: 'text', value: sb.name, title: sb.name, 'data-bed-name': sb.bedId, 'aria-label': 'Bed name', onchange: (e) => { try { ws.tools.rename(sb.bedId, e.target.value); } catch (x) { ui.hint(x.message, 'warn'); ui.refresh(); } }, onkeydown: (e) => { if (e.key === 'Enter') e.target.blur(); } }), h('span', { class: 'num', 'data-bed-area': '' }, `${ui.fmt(sb.areaM2, sb.areaM2 < 100 ? 1 : 0)}\u00a0m²`)),
    h('div', { class: 'sub' }, h('span', {}, `${lawnNames(ui, sb.frameworkIds)}${sb.geometry.coordinates.length > 1 ? ` · ${sb.geometry.coordinates.length} parts` : ''}${sb.source && sb.source.demo ? ' · sample' : ''}`), ws.beds.length > 1 ? h('button', { class: 'link', 'data-all-beds': '', onclick: () => ui.selectBed(null) }, 'all beds') : null), minBtn(ui));
  return h('header', {}, h('div', { class: 'ttl' }, h('h2', { 'data-inspector-title': '' }, 'Beds'), h('span', { class: 'num', 'data-beds-total': '' }, ws.beds.length ? `${ws.beds.length} · ${ui.fmt(total, 0)}\u00a0m²` : 'none yet')),
    h('div', { class: 'sub' }, h('span', {}, ws.beds.length ? `of ${ui.fmt(ui.model.getDesignExtent('all').areaM2, 0)} m² plantable; the rest stays lawn` : 'Lawn without a bed stays lawn')), minBtn(ui));
}
const lawnNames = (ui, ids) => { const ls = ui.ws.lawns.filter((l) => l.ids.some((i) => ids.includes(i))); return ls.length > 2 ? `${ls.length} lawns` : ls.map((l) => l.name).join(' + '); };
const zoneBar = (ui, shown, scope) => ui.h('div', { class: 'zbar', 'data-zone-bar': scope, role: 'img', 'aria-label': 'Share of each class by area' }, shown.map((c) => ui.h('i', { style: `flex:${Math.max(c.share, 0.004)};background-color:${c.color}`, title: `${c.classId} · ${pct(c.share)}\u00a0%` })));
// ZONES (R3.1 corrective): the scope first (all beds, or one), then what the ground in it is made of, one class to pick, and
// the same selection handed to 03 as the design scope. Read only: no drawing tool, no bed editing here.
function zonesInspect(ui, el) {
  const h = ui.h, ws = ui.ws, sb = ui.bed();
  put(el, h('div', { class: 'chips zscope', role: 'group', 'aria-label': 'Scope', 'data-zone-scope-pick': '' }, h('button', { class: 'chipbtn2', 'aria-pressed': String(!sb), 'data-scope-bed': '', onclick: () => ui.selectBed(null) }, 'All beds'),
    ws.beds.map((b) => h('button', { class: 'chipbtn2', 'aria-pressed': String(!!sb && sb.bedId === b.bedId), 'data-scope-bed': b.bedId, title: `${ui.fmt(b.areaM2, 1)}\u00a0m²`, onclick: () => ui.selectBed(b.bedId) }, b.name))));
  if (sb) { const BS = ws.bedScheme(sb), cur = ws.bedPriority(sb) && BS.own ? BS.scheme : null;
    put(el, h('div', { class: 'bedprio', 'data-bed-priority': sb.bedId }, h('div', { class: 'bphead' }, h('b', {}, 'Priority for this bed'), h('small', { 'data-bed-priority-state': cur ? 'own' : 'global' }, cur ? 'its own' : 'follows global')),
      h('div', { class: 'chips', role: 'radiogroup', 'aria-label': 'Priority for ' + sb.name }, [[null, `Global · ${SCHEMES[ws.scheme].label}`], ...['habitat', 'light', 'spatial'].filter((id) => id !== ws.scheme).map((id) => [id, SCHEMES[id].label])].map(([id, label]) => h('button', { class: 'chipbtn2', role: 'radio', 'aria-checked': String(cur === id), 'aria-pressed': String(cur === id), 'data-bed-scheme': id || 'global', title: id ? SCHEMES[id].hint : 'Read this bed by the global priority', onclick: () => ui.setBedPriority(sb.bedId, id) }, label))),
      h('p', { class: 'bpbasis', 'data-bed-priority-basis': '' }, BS.axes.map((a) => a.label + (a.limits ? ` (${a.limits.join(', ')}${a.unit ? ' ' + a.unit : ''})` : '')).join(' × ')))); }
  else { const own = ws.beds.filter((b) => ws.bedScheme(b).own); if (own.length) put(el, h('p', { class: 'note', 'data-priority-mixed': '' }, `${own.map((b) => `${b.name} (${SCHEMES[ws.bedPriority(b)].label})`).join(', ')} ${own.length === 1 ? 'is' : 'are'} read by ${own.length === 1 ? 'its' : 'their'} own priority. Classes are joined across beds only where the beds share one rule.`)); }
  const o = sb ? ws.getBedOverlay(sb.bedId, { fragments: false }) : null, S = sb ? null : ws.getOverlaySummary(), rows = sb ? o.byClass : S.byClass.map((c) => ({ ...c, contiguousParts: 0 })), area = sb ? sb.areaM2 : S.bedsAreaM2;
  put(el, h('h3', {}, 'Environmental composition', h('small', { 'data-zone-scope': sb ? 'bed' : 'all' }, `${ui.fmt(area, area < 100 ? 1 : 0)} m² · ${plural(rows.length, 'class')}`)));
  if (!rows.length) { put(el, h('p', { class: 'empty', 'data-zones-empty': '' }, 'No class is read on this ground under the current classification. ', h('button', { class: 'link', onclick: () => ui.setSpatialMode('conditions') }, 'Open Conditions'))); return; }
  zoneRows(ui, el, sb ? 'bed' : 'all', rows);
  if (sb && !o.closure.closed) put(el, h('p', { class: 'note warn', 'data-zone-coverage': 'open' }, `Zones do not add up to the bed (${o.closure.differenceM2} m² apart).`));
  if (!rows.some((c) => c.classId === ui.zoneClass)) put(el, h('button', { class: 'btn pri wide', 'data-use-scope': sb ? 'bed' : 'allBeds', onclick: () => ui.useAsScope(sb ? { bedId: sb.bedId } : {}) }, sb ? 'Design this bed →' : 'Design all beds →'));
}
function zoneRows(ui, list, scope, shown) {
  const h = ui.h, ul = h('ul', { class: 'crows', 'data-zone-classes': scope }), lg = new Map(ui.ws.getClassLegend('all').classes.map((c) => [c.classId, c])); for (const b of ui.ws.beds) if (ui.ws.bedScheme(b).own) for (const c of ui.ws.bedClassLegend(b)) lg.set(c.classId, c);
  put(list, zoneBar(ui, shown, scope));
  for (const c of shown) { const on = ui.zoneClass === c.classId, full = lg.get(c.classId) || c;
    const li = h('li', { class: 'crow' + (on ? ' on' : ''), 'data-class': c.classId }, h('button', { class: 'cbtn', 'aria-pressed': String(on), 'aria-expanded': String(on), title: on ? 'Click to clear' : 'Click to show where this class lies inside ' + (scope === 'bed' ? 'the bed' : 'the beds'), onclick: () => ui.pickZone(on ? null : c.classId) },
      h('i', { class: 'sw' + (c.hasUnknown ? ' unk' : ''), style: `background-color:${c.color}` }), h('b', {}, c.classId), h('span', { class: 'cl', title: c.label }, shortLabel(full)), h('span', { class: 'num' }, `${ui.fmt(c.areaM2, c.areaM2 < 100 ? 1 : 0)}\u00a0m²`), h('span', { class: 'num pc' }, pct(c.share) + '\u00a0%')));
    if (on) put(li, h('div', { class: 'fd', 'data-zone-detail': c.classId }, full.conditions ? h('ul', {}, full.conditions.map((k) => h('li', {}, k.label))) : null, c.contiguousParts > 1 ? h('p', {}, `${c.contiguousParts} separate parts with the same class.`) : null,
      (() => { const rel = bedsOfClass(ui, c.classId); return rel.length ? h('div', { class: 'relbeds', 'data-zone-beds': c.classId }, h('small', {}, `In ${rel.length} bed${rel.length === 1 ? '' : 's'}`), ...rel.map((r) => h('button', { class: 'link', 'data-zone-bed': r.bed.bedId, onclick: (e) => { e.stopPropagation(); ui.selectBed(r.bed.bedId); } }, `${r.bed.name} · ${ui.fmt(r.areaM2, r.areaM2 < 100 ? 1 : 0)}\u00a0m²`))) : null; })(),
      h('button', { class: 'btn pri wide', 'data-use-scope': scope === 'bed' ? 'zone' : 'classGroup', onclick: (e) => { e.stopPropagation(); ui.useAsScope({ classId: c.classId, bedId: scope === 'bed' && ui.bed() ? ui.bed().bedId : null }); } }, scope === 'bed' ? 'Design this zone →' : `Design class ${c.classId} across ${bedsOfClass(ui, c.classId).length > 1 ? 'the beds' : 'its bed'} →`)));
    put(ul, li); }
  put(list, ul);
}
function beds(ui, el) {
  const h = ui.h, ws = ui.ws, sb = ui.bed();
  if (!ws.beds.length) { put(el, h('p', { class: 'empty', 'data-empty': '' }, 'No bed yet. Draw one with the toolbar above the plan, or start from Presets.')); return; }
  if (ui.zones) { zonesInspect(ui, el); return; }
  if (sb) {
    const o = ws.getBedOverlay(sb.bedId, { fragments: false }), soil = SOIL_INPUTS.slice(0, 5).map((s) => [s.label, (s.type === 'number' ? o.stats.numeric[s.layer] : o.stats.category[s.layer]) || { knownFraction: 0 }]);
    // Beds is for the outline. What lies inside is one bar here; reading and choosing a zone is the Zones tab.
    put(el, h('h3', {}, 'Conditions inside', h('small', { 'data-zone-count': '' }, plural(o.classCount, 'class'))), zoneBar(ui, o.byClass, 'bed'),
      h('div', { class: 'acts wrap' }, h('button', { class: 'link', 'data-read-zones': '', onclick: () => ui.setSpatialMode('zones') }, 'Read its zones'), h('button', { class: 'link', 'data-bed-details': '', 'aria-expanded': String(!!ui.insp.details), onclick: () => { ui.insp.details = !ui.insp.details; ui.refresh(); } }, ui.insp.details ? 'Hide details' : 'Details')),
      h('button', { class: 'btn pri wide', 'data-use-scope': 'bed', onclick: () => ui.useAsScope({ bedId: sb.bedId }) }, 'Design this bed →'));
    if (ui.insp.details) {
      const n = (f, d = 1) => (o.stats.numeric[f].mean == null ? '—' : `${ui.fmt(o.stats.numeric[f].mean, d)} (${ui.fmt(o.stats.numeric[f].min, d)}–${ui.fmt(o.stats.numeric[f].max, d)})`);
      put(el, h('div', { class: 'details', 'data-details': '' },
        h('p', { class: 'note ' + (o.closure.closed ? 'ok' : 'warn'), 'data-closure': o.closure.closed ? 'closed' : 'open' }, `${o.fragmentCount} cell fragments add up to ${ui.fmt(o.closure.fragmentAreaM2, 3)} m²; the bed is ${ui.fmt(o.closure.bedAreaM2, 3)} m². ${o.closure.closed ? 'They close.' : 'Not closed.'} Cut cells count with their real part.`),
        h('table', { class: 'kv' }, h('tr', {}, h('td', {}, 'Sun'), h('td', {}, n('sunExposure') + ' h')), h('tr', {}, h('td', {}, 'Slope'), h('td', {}, n('slope') + '\u00a0%')), h('tr', {}, h('td', {}, 'Elevation'), h('td', {}, n('elevation', 2) + ' m')), h('tr', {}, h('td', {}, 'Under crowns'), h('td', {}, `${ui.fmt(o.stats.underCrownAreaM2, 1)}\u00a0m²`)),
          h('tr', {}, h('td', {}, 'Soil'), h('td', { 'data-overlay-soil': '' }, soil.map(([label, st]) => h('div', { class: st.knownFraction ? '' : 'null' }, `${label}: `, st.knownFraction ? (st.valuesByAreaM2 ? Object.entries(st.valuesByAreaM2).map(([k, a]) => `${k} ${ui.fmt(a, 1)}\u00a0m²`).join(', ') : `${ui.fmt(st.mean, 1)} (${ui.fmt(st.min, 1)}–${ui.fmt(st.max, 1)})`) : 'unknown'))))),
        h('p', { class: 'note' }, `Mean (min–max) by area. Rule ${ws.ruleVersion.slice(5)} · ${SCHEMES[ws.scheme].label} · scenario ${ws.scenario.kind === 'demo' ? 'Vancouver demo, assumed values' : 'observed data'} · site data ${ws.modelVersions.data} · bed revision ${sb.revision}.`),
        h('div', { class: 'acts wrap' }, h('button', { class: 'link', 'data-export-contract': '', title: 'The Spatial Design output for the next stage: data only, no plant is chosen in it', onclick: () => ui.exportContract() }, 'Spatial Design output (JSON)'), h('button', { class: 'link', 'data-export': '', onclick: () => ui.exportContext() }, 'Export design'))));
    }
    return;
  }
  // no bed selected: the list, and in Zones view the classes inside all beds together (scope said)
  const list = h('ul', { class: 'beds', 'data-beds': '' });
  for (const b of ws.beds) put(list, h('li', { 'data-bed': b.bedId, tabindex: '0', role: 'button', onclick: () => { if (ui.proposal || ui.drawing()) return; ui.selectBed(b.bedId); }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ui.selectBed(b.bedId); } } }, h('i', { class: 'sw' }), h('b', {}, b.name), h('span', { class: 'num' }, `${ui.fmt(b.areaM2, b.areaM2 < 100 ? 1 : 0)}\u00a0m²`), h('small', {}, `${lawnNames(ui, b.frameworkIds)}${b.geometry.coordinates.length > 1 ? ` · ${b.geometry.coordinates.length} parts` : ''}${b.source && b.source.demo ? ' · sample' : ''}`)));
  put(el, list);
  put(el, h('div', { class: 'acts wrap' }, h('button', { class: 'btn', 'data-use-scope': 'allBeds', onclick: () => ui.useAsScope({}) }, 'Design all beds →'), h('button', { class: 'link', 'data-clear-beds': '', onclick: () => clearBeds(ui) }, 'Clear beds')));
}
