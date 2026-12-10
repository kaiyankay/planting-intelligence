// Interface panels of the workspace (Phase 02.1, regrouped in Phase 02.2). Here: the workflow (project stages and the two
// editing modes of Spatial Design), the TOOLS panel on the left (everything that is done by hand), the hint line, the
// decision bar, the cell rows of the point inspector and the design rows of the Layers panel. What is known is read in the
// Inspector on the right (inspector.js); the command bar at the bottom is aibar.js. DOM only; no calculation.
import { STEPS, SHAPE_TOOLS } from './ui.js';
import { SOIL_INPUTS, EVIDENCE_KINDS } from './workspace.js';
import { AXES, classColor, SCHEMES, axisDef } from './cells.js';
import { FIELD_TYPES, TEMPORAL } from './fields.js';
import { readConditionsCsv, readConditionsGeoJson, readBedsGeoJson, CRS_OPTIONS } from './importers.js';
import { vertexCount, toMP } from './geomops.js';
import { SUN_DAYS, SUN_VARIANTS } from '../site/style.js';
import { zonesPanel } from '../project/spatial.js';
import { STAGES as FLOW_STAGES, stageOf, topBar } from '../project/flow.js';

const pct = (v) => (v >= 0.995 ? '100' : v > 0 && v < 0.005 ? '<1' : String(Math.round(v * 100)));
const m2 = (ui, v) => ui.fmt(v, v < 10 ? 2 : v < 100 ? 1 : 0);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
// append that skips what is not there (Element.append would write the word "null")
const put = (el, ...kids) => { for (const k of kids.flat()) if (k != null && k !== false) el.append(k); return el; };
const valText = (ui, layer, v) => (layer === 'soilPH' ? 'pH ' + v : layer.endsWith('effectiveDepthM') ? v + ' m deep' : layer.endsWith('organicMatterPct') ? v + ' % organic matter' : layer.startsWith('custom.') ? `${(ui.ws.fields.find((f) => 'custom.' + f.fieldId === layer) || { label: layer }).label}: ${v}${(ui.ws.fields.find((f) => 'custom.' + f.fieldId === layer) || {}).unit && typeof v === 'number' ? ' ' + ui.ws.fields.find((f) => 'custom.' + f.fieldId === layer).unit : ''}` : String(v));
const readFile = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(r.error); r.readAsText(file); });
const lawnsOf = (ui, ids) => { const ls = ui.ws.lawns.filter((l) => l.ids.some((i) => ids.includes(i))); return ls.length > 2 ? `${ls.length} lawns` : ls.map((l) => l.name).join(' + '); };
// small line icons, so that a state or a tool is never told by colour alone
const ICONS = { x: 'M4 4l8 8M12 4l-8 8', import: 'M8 2v8M5 7l3 3 3-3M3 13h10', field: 'M3 3h10v10H3zM8 6v4M6 8h4', demo: 'M6 2h4M7 2v4l-3.5 7h9L9 6V2', draw: 'M3 13l1-3 7-7 2 2-7 7-3 1z', polygon: 'M3 6l5-3 5 4-2 6H5z', freehand: 'M2 10c2-6 5-6 6-2s4 3 6-2', brush: 'M10 2l4 4-6 6H5v-3zM3 14h4', whole: 'M3 4h10v8H3z', describe: 'M3 4h10M3 8h10M3 12h6', edit: 'M4 4h8v8H4zM4 4h0M12 4h0M12 12h0M4 12h0', add: 'M8 3v10M3 8h10', cut: 'M3 8h10', split: 'M3 13L13 3', erase: 'M3 11l6-7 4 3-6 7H4z', lock: 'M5 7V5a3 3 0 016 0v2M4 7h8v6H4z', focus: 'M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3', site: 'M2 12l6-8 6 8z', overlay: 'M3 5h10v6H3zM8 5v6', undo: 'M6 4L3 7l3 3M3 7h6a4 4 0 010 8', redo: 'M10 4l3 3-3 3M13 7H7a4 4 0 000 8', ok: 'M3 8l3 3 7-7', warn: 'M8 2l6 11H2zM8 6v4M8 12h0' };
export const icon = (name) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ''); s.append(p); return s; };

// ---------------------------------------------------------------- workflow: project stages (top), and the two editing modes of Spatial Design
// Stages 03 and 04 are named so that the place of this stage in the whole is visible; they are not links and open nothing.
export const STAGES = [['site', '01', 'Site Setup', 'The real site and its plantable framework'], ['spatial', '02', 'Spatial Planning', 'Conditions and beds; planting zones are derived from both'], ['mix', '03', 'Planting Strategy', 'One preference, living knowledge, editable planting mixes'], ['composition', '04', 'Planting Layout', 'Saved mixes placed on the beds: plants with positions, and their schedule']];
export const MODES = [['conditions', 'Conditions', 'What is known about the ground, what you can add, and how it is classed'], ['beds', 'Beds', 'Draw and edit planting beds'], ['zones', 'Zones', 'The current classification inside the beds: read only, derived from both']];
export function renderFlow(ui) {
  const h = ui.h, S = ui.S, stage = stageOf(ui), n = ui.ws.beds.length, recs = ui.ws.scenario.records.filter((r) => r.level === 'user').length, demo = ui.ws.activeScenarioId !== 'observed', mode = ui.spatialMode();
  ui.flow.replaceChildren(...FLOW_STAGES.map(([id, num, label, tip]) => h('button', { 'data-stage': id, 'data-flow': id, 'aria-current': stage === id ? 'step' : null, title: tip, onclick: () => ui.setStage(id) }, num ? h('i', {}, num) : null, h('span', {}, label))));
  // the shared top bar (project/flow.js) for 01 and 02; Display, Fit and Reset of the page stand on its right
  const bar = (stage === 'site' || stage === 'spatial') && !ui.legacyNav && ui.app.dataset.ui !== '0', key = bar ? [stage, ui.project.started, ui.project.d.name || ''].join('|') : '';
  ui.topEl.hidden = !bar; ui.app.dataset.top = bar ? '1' : '0';
  if (key !== ui._topKey) { ui._topKey = key; const tools = ui.app.querySelector('#tools'), views = ui.app.querySelector('#views'); if (bar) { if (!ui._siteNext) { ui._siteNext = h('button', { class: 'wprimary', type: 'button', 'data-site-next': '', title: 'Conditions, beds and zones of this site', onclick: () => ui.setStage('spatial') }, 'Spatial Planning →'); } ui.topEl.replaceChildren(topBar(ui, stage, { slots: { left: stage === 'spatial' ? [ui.modes] : [], center: [views], right: [tools, stage === 'site' ? ui._siteNext : null] } })); } else { for (const e of [views, tools, ui.modes]) if (e && e.parentNode !== ui.app) ui.app.append(e); ui.topEl.replaceChildren(); } }
  ui.modes.hidden = stage !== 'spatial' || S.view === 'section';
  const order = MODES.map((m) => m[0]);
  const tabs = h('div', { class: 'mtabs', role: 'tablist', 'aria-label': 'Spatial Planning mode', onkeydown: (e) => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; e.preventDefault(); const next = order[(order.indexOf(mode) + (e.key === 'ArrowRight' ? 1 : order.length - 1)) % order.length]; ui.setSpatialMode(next); const t = ui.modes.querySelector(`[data-step="${next}"]`); if (t) t.focus(); } },
    MODES.map(([id, label, tip]) => h('button', { role: 'tab', 'data-step': id, 'aria-selected': String(mode === id), tabindex: mode === id ? '0' : '-1', title: tip, onclick: () => ui.setSpatialMode(id) }, label,
    id === 'beds' && n ? h('b', {}, String(n)) : null, id === 'conditions' && (recs || demo) ? h('b', { class: demo ? 'demo' : '' }, demo ? 'demo' : String(recs)) : null)));
  // small windows only (CSS): the two side panels are drawers, one open at a time, so that the drawing stays reachable
  ui.modes.replaceChildren(tabs, h('i', { class: 'drsep', 'aria-hidden': 'true' }), ...[['tools', 'Tools'], ['inspect', 'Inspector']].map(([id, label]) => h('button', { class: 'dr', 'data-drawer-toggle': id, 'aria-pressed': String(ui.drawer === id), 'aria-controls': id === 'tools' ? 'work' : 'dinspect', onclick: () => ui.setDrawer(ui.drawer === id ? null : id) }, label)));
}

// ---------------------------------------------------------------- selection bar. Since Phase 02.2 the selection and the working-area limit are shown
// in the command bar (aibar.js); this element is used only by the Phase 01 reference navigation (?nav=sections), which the site app renders itself.
export function renderSelectionBar(ui) { const el = ui.app.querySelector('#extent'); if (el && !ui.legacyNav) { el.hidden = true; el.replaceChildren(); } }

// ---------------------------------------------------------------- hint line: short, in place, goes away
export function renderHint(ui) {
  const el = ui.hintEl, m = ui.msg, h = ui.h; if (!m || ui.proposal || ui.S.view === 'section') { el.hidden = true; el.replaceChildren(); return; }
  el.hidden = false; el.className = m.kind; el.dataset.kind = m.kind;
  el.replaceChildren(...[icon(m.kind === 'warn' ? 'warn' : 'ok'), h('span', { 'data-msg': '' }, m.text), m.action ? h('button', { class: 'link', 'data-hint-action': m.action.label, onclick: () => { const a = m.action; ui.msg = null; a.run(); if (!ui.msg) renderHint(ui); } }, m.action.label) : null, h('button', { class: 'x', 'aria-label': 'Dismiss', 'data-hint-close': '', onclick: () => { ui.msg = null; renderHint(ui); } }, '×')].filter(Boolean));
}

// ---------------------------------------------------------------- the tools panel (left): what can be done by hand in this mode
export function renderPanel(ui) {
  const el = ui.panel, step = ui.S.step, h = ui.h, keep = el.scrollTop, was = el.dataset.key;
  if (step === 'site' || ui.S.view === 'section') { el.hidden = true; el.replaceChildren(); return; }
  if (step === 'compose' || step === 'overview') { el.hidden = true; el.replaceChildren(); return; }
  if (step === 'mix') { ui.mix.renderPanel(el); return; }      // Phase 03.2: the third stage draws its own panel (src/mixui)
  el.hidden = false; el.dataset.step = step; el.dataset.mode = step === 'beds' ? ui.mode : ui.cond.entry || ''; el.classList.toggle('min', !!ui.panelHidden);
  const ws = ui.ws, sb = ui.bed(), doing = step === 'conditions' ? ({ fill: 'Manual input', import: 'Import data', field: 'Custom field', demo: 'Demo scenario' }[ui.cond.entry] || 'Conditions')
    : ({ draw: 'New bed', whole: 'Whole lawn', edit: 'Editing', add: 'Adding', cut: 'Cutting', split: 'Splitting', erase: 'Erasing' }[ui.mode] || 'Beds');
  const head = h('header', {}, h('h2', {}, 'Tools'), h('span', { class: 'scope', 'data-doing': '', title: 'What the tools here act on right now' }, doing),
    step === 'beds' && !ui.S.zones ? null : h('button', { class: 'ib', 'data-undo': '', disabled: !ws.undoStack.length, title: ws.undoStack.length ? `Undo: ${ws.undoStack[ws.undoStack.length - 1].label} (⌘Z)` : 'Nothing to undo', 'aria-label': 'Undo', onclick: () => ui.undo() }, icon('undo')),
    step === 'beds' && !ui.S.zones ? null : h('button', { class: 'ib', 'data-redo': '', disabled: !ws.redoStack.length, title: 'Redo (⇧⌘Z)', 'aria-label': 'Redo', onclick: () => ui.redo() }, icon('redo')),
    h('button', { class: 'x', 'aria-label': ui.panelHidden ? 'Open tools' : 'Minimise tools', 'aria-expanded': String(!ui.panelHidden), 'data-panel-toggle': '', onclick: () => { ui.panelHidden = !ui.panelHidden; ui.refresh(); requestAnimationFrame(() => ui.relayout()); } }, ui.panelHidden ? '+' : '–'));
  const body = h('div', { class: 'body' });
  const zones = step === 'beds' && ui.S.zones; if (zones) { el.dataset.mode = 'zones'; head.querySelector('h2').textContent = 'Design priority'; head.querySelector('[data-doing]').textContent = ''; }
  if (!ui.panelHidden) { if (step === 'conditions') conditions(ui, body); else if (zones) zonesPanel(ui, body); else beds(ui, body); }
  // R3.3 · MINIMISED: the panel still says what stands, in one line that opens it. No empty box is left on the plan.
  else { const own = ws.beds.filter((b) => b.priority && b.priority !== ws.scheme), text = zones ? `${SCHEMES[ws.scheme].label} for the site${ws.beds.length ? ` · ${ws.beds.length - own.length} of ${ws.beds.length} beds follow it` : ''}${own.length ? ` · ${own.map((b) => `${b.name} ${SCHEMES[b.priority] ? SCHEMES[b.priority].label : b.priority}`).join(', ')}` : ''}`
      : step === 'conditions' ? `${SCHEMES[ws.scheme].label} rules · ${doing}` : sb ? `${sb.name} selected · ${Math.round(sb.areaM2)} m²` : ws.beds.length ? `${ws.beds.length} ${ws.beds.length === 1 ? 'bed' : 'beds'} drawn` : 'No bed drawn yet';
    body.classList.add('minsum'); body.append(h('button', { class: 'minline', 'data-panel-summary': '', title: 'Open', onclick: () => { ui.panelHidden = false; ui.refresh(); requestAnimationFrame(() => ui.relayout()); } }, text)); }
  el.replaceChildren(head, body); el.dataset.key = step + '|' + el.dataset.mode; el.scrollTop = was === el.dataset.key ? keep : 0;
  if (ui.focusAfter) { const t = el.querySelector(ui.focusAfter); ui.focusAfter = null; if (t) { t.focus(); if (t.scrollIntoView) t.scrollIntoView({ block: 'nearest' }); } }
}
const seg = (ui, items, cur, on, attr) => ui.h('div', { class: 'seg', role: 'group' }, items.map(([id, label, tip]) => ui.h('button', { 'aria-pressed': String(cur === id), [attr]: id, title: tip || null, onclick: () => on(id) }, label)));
function sel(ui, options, value, on, name) { const s = ui.h('select', { 'data-sel': name, onchange: (e) => on(e.target.value) }); for (const [v, label] of options) s.append(ui.h('option', { value: v, selected: v === value }, label)); return s; }
// one collapsible section of a panel: a heading that says what is inside while it is closed
function fold(ui, id, open, title, summary, on, build) {
  const h = ui.h, s = h('section', { class: 'fold' + (open ? ' open' : ''), 'data-fold': id });
  s.append(h('button', { class: 'fh', 'aria-expanded': String(open), 'data-fold-toggle': id, onclick: on }, h('span', { class: 'ft' }, title), summary ? h('small', {}, summary) : null, h('i', { class: 'chev' }, open ? '–' : '+')));
  if (open) { const b = h('div', { class: 'fb' }); build(b); s.append(b); }
  return s;
}
// a vertical list of tools: one line each, icon and name, the armed one marked
const toolBtn = (ui, attr, id, label, ic, o = {}) => ui.h('button', { [attr]: id, 'aria-pressed': o.pressed == null ? null : String(o.pressed), title: o.tip || null, disabled: o.disabled || null, onclick: o.on }, icon(ic), ui.h('span', {}, label), o.key ? ui.h('kbd', {}, o.key) : null, o.badge ? ui.h('small', { class: o.badgeCls || null }, o.badge) : null);

// ================================================================ CONDITIONS · manual tools
// Entering, importing and classing are done here by hand. What is known is read in the Inspector (right).
function conditions(ui, el) {
  const h = ui.h, ws = ui.ws, C = ui.cond, sc = ws.scenario, lg = ws.getClassLegend(ui.scopeIds()), recs = sc.records.filter((r) => r.level === 'user');
  const pick = (id) => () => { C.entry = C.entry === id ? null : id; if (id !== 'fill' && ui.areaDraw) { ui.area = 'off'; ui.cancelDraft(); } ui.refresh(); };
  const openFold = (id) => () => { C.fold = C.fold === id ? null : id; ui.refresh(); };
  put(el, h('div', { class: 'toollist', role: 'toolbar', 'aria-label': 'Add what you know' },
    toolBtn(ui, 'data-entry', 'fill', 'Manual input', 'edit', { pressed: C.entry === 'fill', on: pick('fill'), tip: 'State a value for the site, the selection or an area you draw' }),
    toolBtn(ui, 'data-entry', 'import', 'Import data', 'import', { pressed: C.entry === 'import', on: pick('import'), tip: 'Read areas and point samples from a CSV or GeoJSON file' }),
    toolBtn(ui, 'data-entry', 'field', 'Custom field', 'field', { pressed: C.entry === 'field', on: pick('field'), tip: 'A condition of your own: waterlogging, compaction, wind…', badge: ws.fields.length ? String(ws.fields.length) : null }),
    toolBtn(ui, 'data-entry', 'demo', 'Demo scenario', 'demo', { pressed: C.entry === 'demo', on: pick('demo'), tip: 'Assumed regional values, to try the workflow. Not a measurement.', badge: sc.assumption ? 'on' : null, badgeCls: 'demo' })));
  if (C.entry === 'fill') fillForm(ui, el);
  if (C.entry === 'field') fieldForm(ui, el);
  if (C.entry === 'import') importForm(ui, el);
  if (C.entry === 'demo') put(el, h('div', { class: 'cond' }, h('p', { class: 'note' + (sc.assumption ? ' warn' : '') }, 'The Vancouver demo scenario fills texture with the regional description of the upland soil group, and pH 6.5 and “moist” as trial values. None of it is a measurement of these lawns. The values are the same everywhere, so they add no difference between places.'),
    h('div', { class: 'acts' }, h('button', { class: 'btn' + (sc.assumption ? '' : ' pri'), 'data-scenario': sc.assumption ? 'observed' : 'vancouver-demo', onclick: () => ui.setScenario(sc.assumption ? 'observed' : 'vancouver-demo') }, sc.assumption ? 'Switch the demo off' : 'Switch the demo on'), h('small', {}, sc.assumption ? 'on: marked as demo everywhere' : 'off: observed data only'))));
  put(el, fold(ui, 'classify', C.fold === 'classify', 'Rules', SCHEMES[ws.scheme].label, openFold('classify'), (b) => classification(ui, b, lg)));
  if (recs.length || sc.points.length || sc.assumption) put(el, fold(ui, 'records', C.fold === 'records', 'Records', [recs.length ? plural(recs.length, 'record') : null, sc.points.length ? plural(sc.points.length, 'point') : null, sc.assumption ? 'demo values' : null].filter(Boolean).join(' · '), openFold('records'), (b) => records(ui, b)));
}
// the honest short name of the active classification: what it really sorts by now, not what the scheme could hold
export function schemeTitle(ws) {
  const short = { sunExposure: 'Light', underCrown: 'canopy', soilMoisture: 'moisture', soilPH: 'pH', slope: 'slope', 'soilCharacteristics.drainage': 'drainage', 'soilCharacteristics.compaction': 'compaction', 'proximity.path': 'path edge', 'proximity.treeCrown': 'crown edge', 'proximity.fixed': 'fixed elements' };
  const parts = ws.rule.axes.map((a) => short[a.field] || (ws.fields.find((f) => 'custom.' + f.fieldId === a.field) || { label: a.field }).label.toLowerCase());
  const text = parts.join(' + '); return `${SCHEMES[ws.scheme].label} · ${text.charAt(0).toUpperCase() + text.slice(1)}`;
}
function fillForm(ui, b) {
  const h = ui.h, ws = ui.ws, f = ui.form, rowIn = (label, node, tip) => h('label', { class: 'fld', title: tip || null }, h('span', {}, label), node), setVal = (k, v) => { if (v === '' || v == null) delete f.values[k]; else f.values[k] = v; f.preview = null; };
  const add = h('div', { class: 'cond' }), hasSel = ui.S.sel.length > 0, where = f.where === 'focus' && !hasSel ? 'site' : f.where;
  put(add, h('div', { class: 'where', role: 'radiogroup', 'aria-label': 'Where it applies' }, [['site', 'Whole site'], ...(hasSel ? [['focus', ui.focusLabel()]] : []), ['draw', f.geometry ? 'Drawn area' : 'Draw an area']].map(([id, label]) => h('label', { class: 'chk' }, h('input', { type: 'radio', name: 'where', 'data-where': id === 'focus' ? 'selection' : id, checked: where === id, onchange: () => { if (id === 'draw') ui.startAreaDraw(); else { f.where = id; f.preview = null; ui.area = 'off'; ui.cancelDraft(); ui.refresh(); } } }), label)),
    where === 'draw' ? h('button', { class: 'link', 'data-redraw': '', onclick: () => ui.startAreaDraw() }, f.geometry ? 'redraw' : ui.areaDraw ? 'click corners on the plan…' : 'draw') : null));
  const grid = h('div', { class: 'fields' });
  for (const s of SOIL_INPUTS.slice(0, 5)) {
    const cur = f.values[s.layer] ?? '';
    put(grid, rowIn(s.label + (s.unit === 'm' ? ' (m)' : ''), s.type === 'category' ? sel(ui, [['', '—'], ...s.values.map((v) => [v, v])], cur, (v) => { setVal(s.layer, v); ui.refresh(); }, 'f-' + s.key)
      : s.type === 'number' ? h('input', { type: 'text', inputmode: 'decimal', 'data-f': s.key, value: cur, placeholder: '—', oninput: (e) => setVal(s.layer, e.target.value.trim()) })
        : h('input', { type: 'text', 'data-f': s.key, value: cur, placeholder: '—', list: 'dl-' + s.key, oninput: (e) => setVal(s.layer, e.target.value.trim()) })));
    if (s.suggestions) put(grid, h('datalist', { id: 'dl-' + s.key }, s.suggestions.map((v) => h('option', { value: v }))));
  }
  // the user's own fields sit beside the built-in ones
  for (const fd of ws.fields) { const k = 'custom.' + fd.fieldId, cur = f.values[k] ?? '', tip = [fd.description, fd.temporalContext ? 'when: ' + fd.temporalContext : null].filter(Boolean).join(' · ');
    put(grid, rowIn(fd.label + (fd.unit && fd.type === 'number' ? ` (${fd.unit})` : ''), fd.type === 'category' || fd.type === 'boolean' ? sel(ui, [['', '—'], ...fd.values.map((v) => [v, v])], cur, (v) => { setVal(k, v); ui.refresh(); }, 'f-' + fd.fieldId)
      : h('input', { type: 'text', inputmode: fd.type === 'number' ? 'decimal' : null, 'data-f': fd.fieldId, value: cur, placeholder: '—', oninput: (e) => setVal(k, e.target.value.trim()) }), tip)); }
  put(add, grid, h('button', { class: 'link', 'data-new-field': '', onclick: () => { ui.cond.entry = 'field'; ui.refresh(); } }, '+ a condition of your own (waterlogging, compaction, wind…)'),
    h('div', { class: 'fields ev' }, rowIn('Evidence', sel(ui, ['observation', 'measurement', 'assumption'].map((k) => [k, EVIDENCE_KINDS[k].label]), f.kind, (v) => { f.kind = v; f.preview = null; ui.refresh(); }, 'f-kind')), rowIn('Date', h('input', { type: 'date', 'data-f': 'date', value: f.date, max: ws.today, oninput: (e) => { f.date = e.target.value; f.preview = null; } })),
      rowIn(f.kind === 'measurement' ? 'Method (required)' : 'Method / source', h('input', { type: 'text', 'data-f': 'method', value: f.method, placeholder: f.kind === 'measurement' ? 'instrument, lab, depth' : 'how you know', oninput: (e) => { f.method = e.target.value; f.preview = null; } })), rowIn('Observed when', h('input', { type: 'text', 'data-f': 'period', value: f.period, placeholder: 'e.g. after rain, August', oninput: (e) => { f.period = e.target.value; } }))));
  const pv = f.preview;
  if (pv && !pv.ok) put(add, h('p', { class: 'msg warn', 'data-preview-error': '' }, pv.errors.map((e) => e.message).join(' ')));
  if (pv && pv.ok) {
    const lines = Object.entries(pv.changes).map(([, c]) => h('li', {}, h('b', {}, c.label), ' ', Object.entries(c.from).map(([k, a]) => `${k} ${m2(ui, a)} m²`).join(', '), ' → ', h('b', {}, String(c.to)), c.changedM2 ? '' : ' (no change)'));
    put(add, h('div', { class: 'pv', 'data-preview': '' }, h('div', {}, h('b', {}, `${pv.cells} cells · ${m2(ui, pv.cellAreaM2)} m²`), pv.draft.drawn ? h('small', {}, ` drawn ${m2(ui, pv.areaM2)} m²${pv.clippedM2 > 0.01 ? `, ${m2(ui, pv.clippedM2)} m² off the lawn left out` : ''}; a cell changes when its sample point is inside`) : null), h('ul', {}, lines),
      h('small', {}, Object.values(pv.coverageAfter).map((c) => `${c.label} known on ${pct(c.before)} → ${pct(c.after)} % of the site`).join(' · ')),
      pv.conflicts.length ? h('p', { class: 'msg warn', 'data-conflict': '' }, `Differs from ${pv.conflicts.map((c) => `${c.recordId} (${c.label} ${c.theirValue}) on ${m2(ui, c.areaM2)} m²`).join(', ')}. If you apply, the new value takes precedence there and the earlier record is kept.`) : null,
      h('div', { class: 'acts' }, h('button', { class: 'btn pri', 'data-apply': '', onclick: () => ui.applyCondition(pv.conflicts.length > 0) }, pv.conflicts.length ? 'Apply over the earlier record' : 'Apply'), h('button', { class: 'btn', 'data-cancel-preview': '', onclick: () => { f.preview = null; ui.refresh(); } }, 'Cancel'))));
  } else put(add, h('div', { class: 'acts' }, h('button', { class: 'btn pri', 'data-preview-btn': '', onclick: () => ui.previewCondition() }, 'Preview'), h('small', {}, 'you see what changes before it is applied')));
  put(b, add);
}
function fieldForm(ui, b) {
  const h = ui.h, F = ui.fieldForm, rowIn = (label, node) => h('label', { class: 'fld' }, h('span', {}, label), node), set = (k) => (e) => { F[k] = e.target.value; F.error = null; };
  const box = h('div', { class: 'cond', 'data-field-form': '' }, h('p', { class: 'note' }, 'A condition of your own. It holds no value until you state one for an area, with its evidence. It does not change the classes unless you choose it under Classification.'));
  const g = h('div', { class: 'fields' }, rowIn('Name', h('input', { type: 'text', 'data-ff': 'label', value: F.label, placeholder: 'Winter waterlogging', oninput: set('label') })), rowIn('Kind of value', sel(ui, [['category', 'Category (ordered)'], ['boolean', 'Yes / no'], ['number', 'Number'], ['text', 'Free text']], F.type, (v) => { F.type = v; F.error = null; ui.refresh(); }, 'ff-type')));
  if (F.type === 'category') put(g, h('label', { class: 'fld wide' }, h('span', {}, 'Values, in order, separated by commas'), h('input', { type: 'text', 'data-ff': 'values', value: F.values, placeholder: 'none, occasional, frequent', oninput: set('values') })));
  if (F.type === 'number') put(g, rowIn('Unit', h('input', { type: 'text', 'data-ff': 'unit', value: F.unit, placeholder: 'days per year', oninput: set('unit') })), rowIn('Allowed range', h('span', { class: 'pair' }, h('input', { type: 'text', inputmode: 'decimal', 'data-ff': 'min', value: F.min, placeholder: 'min', oninput: set('min') }), h('input', { type: 'text', inputmode: 'decimal', 'data-ff': 'max', value: F.max, placeholder: 'max', oninput: set('max') }))));
  put(g, rowIn('When it applies', h('input', { type: 'text', 'data-ff': 'temporalContext', value: F.temporalContext, placeholder: 'winter', list: 'dl-temporal', oninput: set('temporalContext') })), rowIn('What it means', h('input', { type: 'text', 'data-ff': 'description', value: F.description, placeholder: 'standing water after rain', oninput: set('description') })), h('datalist', { id: 'dl-temporal' }, TEMPORAL.map((v) => h('option', { value: v }))));
  if (F.type === 'text') put(g, h('p', { class: 'note wide' }, 'Free text is kept with its scope and evidence for later reading. It cannot sort cells.'));
  put(box, g); if (F.error) put(box, h('p', { class: 'msg warn', 'data-field-error': '' }, F.error));
  put(box, h('div', { class: 'acts' }, h('button', { class: 'btn pri', 'data-define-field': '', onclick: () => ui.defineField() }, 'Define field'), h('button', { class: 'btn', onclick: () => { ui.cond.entry = 'fill'; ui.refresh(); } }, 'Cancel')));
  if (ui.ws.fields.length) put(box, h('ul', { class: 'recs', 'data-fields': '' }, ui.ws.fields.map((f) => h('li', { 'data-field': f.fieldId }, h('div', {}, h('b', {}, f.label), h('span', { class: 'st user_defined' }, f.type === 'boolean' ? 'yes / no' : f.type)), h('small', {}, [f.type === 'category' ? f.values.join(' · ') : f.type === 'number' ? `${f.unit}${f.min != null || f.max != null ? `, ${f.min ?? '…'} to ${f.max ?? '…'}` : ''}` : null, f.temporalContext, f.description].filter(Boolean).join(' · ') || 'no description'),
    h('button', { class: 'link', 'data-remove-field': f.fieldId, onclick: () => { try { ui.ws.removeField(f.fieldId); ui.hint(`Field “${f.label}” removed.`, 'info', { label: 'Undo', run: () => ui.undo() }); } catch (e) { ui.hint(e.message, 'warn', e.records ? { label: 'Remove with its values', run: () => { ui.ws.removeField(f.fieldId, { withRecords: true }); ui.hint(`Field “${f.label}” and its values removed.`, 'info', { label: 'Undo', run: () => ui.undo() }); } } : null); } } }, 'remove')))));
  put(b, box);
}
function importForm(ui, b) {
  const h = ui.h, ws = ui.ws, imp = ui.imp, pick = (kind) => h('label', { class: 'btn file' }, kind === 'csv' ? 'CSV…' : 'GeoJSON…', h('input', { type: 'file', accept: kind === 'csv' ? '.csv,text/csv' : '.json,.geojson,application/geo+json', 'data-import': kind, onchange: async (e) => { const file = e.target.files[0]; if (!file) return; const text = await readFile(file); importText(ui, kind, text, file.name); } }));
  put(b, h('div', { class: 'cond' }, h('div', { class: 'acts' }, pick('csv'), pick('geojson'), h('small', {}, h('a', { href: 'docs/phase-02/templates/conditions-template.csv', download: '' }, 'CSV template'), ' · ', h('a', { href: 'docs/phase-02/templates/conditions-template.geojson', download: '' }, 'GeoJSON'))), h('p', { class: 'note' }, 'Areas become records after a preview. A point sample stays a point until you give it an area: nothing is spread by itself.')));
  if (imp) {
    const box = h('div', { class: 'pv imp', 'data-import-result': imp.ok ? 'ok' : 'error' }, h('div', {}, h('b', {}, imp.name), ' ', imp.ok ? `${plural(imp.areas.length, 'area')}, ${plural(imp.points.length, 'point')}${imp.crs ? ' · ' + imp.crs : ''}` : 'not imported'));
    if (imp.needsCrs) put(box, h('label', { class: 'fld' }, h('span', {}, 'Coordinates are in'), sel(ui, [['', '— choose —'], ...CRS_OPTIONS], '', (v) => v && importText(ui, imp.kind, imp.text, imp.name, v), 'import-crs')));
    if (!imp.ok) put(box, h('ul', { class: 'errs' }, imp.errors.slice(0, 8).map((e) => h('li', {}, e.line ? h('b', {}, (typeof e.line === 'number' ? 'line ' : '') + e.line + ': ') : null, e.message)), imp.errors.length > 8 ? h('li', {}, `and ${imp.errors.length - 8} more`) : null));
    else { for (const w of imp.warnings) put(box, h('small', {}, w));
      put(box, h('ul', {}, imp.previews.map((p, i) => h('li', { class: p.ok ? '' : 'bad' }, p.ok ? `${Object.entries(p.draft.values).map(([l, v]) => valText(ui, l, v)).join(' · ')} → ${p.cells} cells, ${m2(ui, p.cellAreaM2)} m²${p.conflicts.length ? ' · differs from ' + p.conflicts.map((c) => c.recordId).join(', ') : ''}` : `${imp.areas[i].line}: ${p.errors.map((e) => e.message).join(' ')}`))));
      const bad = imp.previews.some((p) => !p.ok);
      put(box, h('div', { class: 'acts' }, h('button', { class: 'btn pri', 'data-import-apply': '', disabled: bad, title: bad ? 'Correct the file: one of its records cannot be applied' : null, onclick: () => { ui._quiet = true; try { for (const p of imp.previews) ws.applyRecord(p, { acknowledgeConflicts: true }); if (imp.points.length) ws.addPoints(imp.points); ui.hint(`${imp.name}: ${plural(imp.previews.length, 'record')} applied${imp.points.length ? `, ${plural(imp.points.length, 'point')} kept as points` : ''}.`); } catch (x) { ui.hint(x.message, 'warn'); } ui._quiet = false; ui.imp = null; ui.applyAll(); } }, imp.previews.length ? `Apply ${plural(imp.previews.length, 'record')}${imp.points.length ? ' + points' : ''}` : 'Keep the points'), h('button', { class: 'btn', onclick: () => { ui.imp = null; ui.refresh(); } }, 'Cancel'))); }
    if (!imp.ok && !imp.needsCrs) put(box, h('div', { class: 'acts' }, h('button', { class: 'btn', onclick: () => { ui.imp = null; ui.refresh(); } }, 'Close')));
    put(b, box);
  }
}
function records(ui, b) {
  const h = ui.h, ws = ui.ws, sc = ws.scenario, f = ui.form, recs = sc.records, list = h('ul', { class: 'recs', 'data-records': '' });
  for (const r of recs) put(list, h('li', { 'data-record': r.id, class: r.level }, h('div', {}, h('b', {}, Object.entries(r.values).map(([l, v]) => valText(ui, l, v)).join(' · ')), h('span', { class: 'st ' + r.evidence.status }, r.evidence.kind)),
    h('small', {}, r.level === 'base' ? 'scenario value · whole site' : `${r.id} · ${r.cells} cells · ${m2(ui, r.cellAreaM2)} m² · ${r.extent ? lawnsOf(ui, r.extent.ids) : 'drawn area'} · ${r.evidence.date}${r.evidence.method ? ' · ' + r.evidence.method : ''}${r.overrides && r.overrides.length ? ' · over ' + r.overrides.map((o) => o.recordId).join(', ') : ''}`),
    r.level === 'user' ? h('button', { class: 'link', 'data-remove-record': r.id, onclick: () => { ws.removeRecord(r.id); ui.hint(`${r.id} removed.`, 'info', { label: 'Undo', run: () => ui.undo() }); } }, 'remove') : null));
  for (const p of sc.points) put(list, h('li', { 'data-point': p.id, class: 'point' }, h('div', {}, h('b', {}, Object.entries(p.values).map(([l, v]) => valText(ui, l, v)).join(' · ')), h('span', { class: 'st ' + (EVIDENCE_KINDS[p.evidence.kind] || {}).status }, 'point')),
    h('small', {}, `${p.id} · x ${ui.fmt(p.x)} y ${ui.fmt(p.y)} · ${p.frameworkId ? (ws.lawnOf(p.frameworkId) || { name: p.frameworkId }).name : 'not on a plantable lawn'} · ${p.appliedAs ? 'applied as ' + p.appliedAs : 'changes no cell yet'}`),
    !p.appliedAs && p.cellId ? h('span', { class: 'row' }, h('button', { class: 'link', 'data-point-cell': p.id, onclick: () => { try { f.preview = ws.previewRecord(ws.pointDraft(p.id, 'cell')); ui.cond.entry = 'fill'; } catch (e) { ui.hint(e.message, 'warn'); } ui.refresh(); } }, 'use for its cell'), h('button', { class: 'link', 'data-point-piece': p.id, onclick: () => { try { f.preview = ws.previewRecord(ws.pointDraft(p.id, 'piece')); ui.cond.entry = 'fill'; } catch (e) { ui.hint(e.message, 'warn'); } ui.refresh(); } }, 'for its lawn piece'), h('button', { class: 'link', onclick: () => ws.removePoint(p.id) }, 'remove')) : h('button', { class: 'link', onclick: () => ws.removePoint(p.id) }, 'remove')));
  if (recs.length || sc.points.length) put(b, list, recs.some((r) => r.level === 'user') || sc.points.length ? h('button', { class: 'link', 'data-reset-conditions': '', onclick: () => { ws.resetScenario(); ui.hint('Your records were removed.', 'info', { label: 'Undo', run: () => ui.undo() }); } }, 'Remove all mine') : null);
}
// what the active classification really sorts by: its fields with their limits, from the rule as it stands
export const schemeBasis = (lg) => lg.axes.map((a) => a.label + (a.limits ? ` (${a.limits.join(', ')}${a.unit ? ' ' + a.unit : ''})` : '')).join(' × ');
function classification(ui, b, lg) {
  const h = ui.h, ws = ui.ws, rule = ws.rule, X = ws._axisExtra(), C = ui.cond;
  // the scheme itself is chosen in Layers (Habitat, Light, Spatial, Custom); here are its rules only
  if (ui.zonesReturn) put(b, h('button', { class: 'btn pri wide', 'data-back-zones': '', title: 'The zones are read by this rule as it stands', onclick: () => ui.backToZones() }, 'Back to Zones →'));
  if (ws.scheme === 'habitat') { const unk = ['soilMoisture', 'soilPH', 'soilCharacteristics.drainage'].filter((f) => !rule.axes.some((a) => a.field === f)).map((f) => AXES[f].label); put(b, h('p', { class: 'note', 'data-not-known': '' }, unk.length ? `Not known anywhere, so not used: ${unk.join(', ')}. They join the classes as soon as you state them.` : 'Every soil condition of this scheme is known somewhere.')); }
  const box = h('div', { class: 'rule' }), setAxes = (axes) => ui.setRuleAxes(axes);
  const defs = [...Object.keys(AXES), ...Object.keys(X)];
  for (const field of defs) {
    const def = axisDef(field, X), a = rule.axes.find((x) => x.field === field), others = rule.axes.filter((x) => x.field !== field), fd = field.startsWith('custom.') ? ws.fields.find((f) => 'custom.' + f.fieldId === field) : null;
    const add = () => (def.type === 'number' ? { field, breaks: (ui.pendingBreaks && ui.pendingBreaks[field]) || (def.defaultBreaks && def.defaultBreaks.length ? def.defaultBreaks : null) } : { field });
    const row = h('div', { class: 'axis' }, h('label', { class: 'chk', title: def.label }, h('input', { type: 'checkbox', 'data-axis': field, checked: !!a, disabled: !!a && rule.axes.length === 1, onchange: (e) => { const n = add(); if (e.target.checked && def.type === 'number' && !n.breaks) { ui.hint(`Give ${def.label} at least one limit first.`, 'warn'); e.target.checked = false; const inp = row.querySelector('input[type=text]'); if (inp) inp.focus(); return; } if (fd && ws.scheme === 'habitat') { try { ws.updateField(fd.fieldId, { classify: e.target.checked }); } catch (x) { ui.hint(x.message, 'warn'); ui.refresh(); } return; } setAxes(e.target.checked ? [...rule.axes, n] : others); } }), h('span', { class: 'an' }, def.label), fd ? h('span', { class: 'st user_defined' }, 'yours') : null));
    if (def.type === 'number') put(row, h('span', { class: 'lim' }, h('span', { class: 'll' }, 'split'), h('input', { type: 'text', inputmode: 'decimal', 'data-breaks': field, value: a ? a.breaks.join(', ') : (def.defaultBreaks || []).join(', '), 'aria-label': def.label + ' limits', title: 'One or more limits, separated by commas. A value equal to a limit belongs to the upper group.', onchange: (e) => { const br = e.target.value.split(/[,;\s]+/).filter(Boolean).map(Number); if (fd) { try { ws.updateField(fd.fieldId, { breaks: br, ...(a && ws.scheme === 'habitat' ? { classify: true } : {}) }); if (a && ws.scheme !== 'habitat') setAxes(rule.axes.map((x) => (x.field === field ? { field, breaks: br } : x))); } catch (x) { ui.hint(x.message, 'warn'); ui.refresh(); } return; } if (a) setAxes(rule.axes.map((x) => (x.field === field ? { field, breaks: br } : x))); else (ui.pendingBreaks || (ui.pendingBreaks = {}))[field] = br; } }), h('span', { class: 'lu' }, def.unit || '')));
    else put(row, h('span', { class: 'lim none' }, h('span', { class: 'll' }, 'by value')));
    put(box, row);
    if (a && field === 'sunExposure') put(box, h('div', { class: 'axis sub' }, sel(ui, SUN_DAYS, ui.S.day, (v) => { ui.S.day = v; ui.applyAll(); }, 'cday'), sel(ui, SUN_VARIANTS, ui.S.variant, (v) => { ui.S.variant = v; ui.applyAll(); }, 'cvariant')));
  }
  put(b, box, h('p', { class: 'note' }, 'Limits sort the ground; they are not plant thresholds. A missing value is its own group.'));
}
export function importText(ui, kind, text, name, crs) {
  const r = kind === 'csv' ? readConditionsCsv(text, ui.model, { crs }) : readConditionsGeoJson(text, ui.model, { crs });
  ui.imp = { ...r, kind, text, name, previews: r.ok ? r.areas.map((a) => ui.ws.previewRecord(a)) : [] }; ui.cond.entry = 'import'; ui.refresh(); return ui.imp;
}

// ================================================================ BEDS · manual tools
const TARGET_TITLE = { edit: ['Editing', 'Drag a corner to move it, a midpoint to add one; right-click a corner to remove it.'], add: ['Adding to', 'Draw a shape: it is joined to this bed.'], cut: ['Cutting from', 'Draw a shape: it is cut out of this bed, as a notch or a hole.'], split: ['Splitting', 'Drag a straight line across the bed. The larger part keeps its name.'], erase: ['Erasing from', 'Rub parts of this bed away. Other beds are not touched.'] };
function beds(ui, el) {
  const h = ui.h, ws = ui.ws, mode = ui.mode, sb = ui.bed(), lock = ws.workAreaIds();
  const shapeSeg = () => h('div', { class: 'tools3', role: 'toolbar', 'aria-label': 'Shape' }, SHAPE_TOOLS.map(([id, label, key, tip]) => h('button', { 'data-shape': id, 'aria-pressed': String(ui.shape === id), title: `${tip} (${key})`, onclick: () => ui.setShape(id) }, icon(id), label)));
  const width = (label) => h('label', { class: 'fld range' }, h('span', {}, `${label} ${ui.fmt(ui.brushR * 2, 1)} m`), h('input', { type: 'range', min: 0.25, max: 4, step: 0.25, value: ui.brushR, 'data-brush-r': '', 'aria-label': label + ' in metres', oninput: (e) => { ui.brushR = +e.target.value; e.target.previousSibling.textContent = `${label} ${ui.fmt(ui.brushR * 2, 1)} m`; ui.drawEdit(); } }));
  const shapeHint = { polygon: 'Click corners. Click the first corner, double-click or press Enter to close; Backspace takes one back.', freehand: 'Press, draw around the area, release.', brush: 'Paint. The stroke stops at the lawn edge; [ and ] change the width.' };
  const lockNote = () => (lock ? h('p', { class: 'note warn', 'data-lock-note': '' }, icon('lock'), ` New shapes are limited to ${ws.describeIds(lock)}. `, h('button', { class: 'link', 'data-lift-limit': '', onclick: () => ui.liftLimit() }, 'Lift limit')) : null);

  if (mode === 'draw') {
    const ses = ui.session && ui.bed(ui.session.bedId);
    put(el, h('div', { class: 'banner new', 'data-banner': 'draw' }, icon('draw'), h('div', {}, h('b', {}, ses ? `Painting ${ses.name}` : 'New bed'), h('small', {}, ses ? `${m2(ui, ses.areaM2)} m² so far · strokes join this bed until you finish` : sb ? `${sb.name} stays as it is` : 'anywhere on the lawns')), h('button', { class: 'btn' + (ses ? ' pri' : ''), 'data-done': '', title: ses ? 'Finish this bed (Enter)' : 'Stop drawing (Esc)', onclick: () => ui.go(ses ? 'DONE' : 'ESC') }, ses ? 'Done' : 'Cancel')),
      h('p', { class: 'note', 'data-hint': '' }, shapeHint[ui.shape]), ui.shape === 'brush' ? width('Brush width') : null, lockNote());
    return;
  }
  if (mode === 'whole') { put(el, h('div', { class: 'banner new', 'data-banner': 'whole' }, icon('whole'), h('div', {}, h('b', {}, 'Use a whole lawn'), h('small', {}, 'click a lawn: all of it becomes one bed')), h('button', { class: 'btn', 'data-done': '', onclick: () => ui.go('ESC') }, 'Cancel')), lockNote()); return; }
  if (TARGET_TITLE[mode] && sb) {
    const [verb, tip] = TARGET_TITLE[mode];
    put(el, h('div', { class: 'banner target', 'data-banner': mode, 'data-target': sb.bedId }, icon(mode), h('div', {}, h('b', {}, `${verb} ${sb.name}`), h('small', {}, `${m2(ui, sb.areaM2)} m² · only this bed changes`)), h('button', { class: 'btn pri', 'data-done': '', title: 'Leave this mode (Enter or Esc)', onclick: () => ui.go('DONE') }, 'Done')),
      mode === 'add' || mode === 'cut' ? shapeSeg() : null, h('p', { class: 'note', 'data-hint': '' }, mode === 'add' || mode === 'cut' ? `${tip} ${shapeHint[ui.shape]}` : tip),
      (mode === 'erase' || ((mode === 'add' || mode === 'cut') && ui.shape === 'brush')) ? width(mode === 'erase' ? 'Eraser width' : 'Brush width') : null,
      mode === 'edit' ? h('label', { class: 'chk' }, h('input', { type: 'checkbox', 'data-snap': '', checked: ui.snap, onchange: (e) => { ui.snap = e.target.checked; } }), 'Snap to lawn edges and bed corners') : null);
    if (mode === 'edit') { const n = vertexCount(toMP(sb.geometry)); if (n > 260) put(el, h('p', { class: 'note warn' }, `${n} corners are too many to drag. `, h('button', { class: 'link', 'data-simplify': '', onclick: () => ui.propose({ type: 'simplify', bedId: sb.bedId, toleranceM: 0.1 }) }, 'simplify first'))); }
    return;
  }
  // a bed is the active object: the tools that change it come first, by name
  if (mode === 'bed' && sb) {
    const n = vertexCount(toMP(sb.geometry)), go = (ev) => () => ui.go(ev);
    put(el, h('h3', { 'data-bed-tools': sb.bedId }, sb.name, h('small', {}, 'selected')),
      h('div', { class: 'offs' }, h('span', { class: 'ol' }, 'Offset (m)'), ...[-0.5, -0.25, 0.25, 0.5].map((d) => h('button', { class: 'link', 'data-offset': String(d), 'aria-label': `${d > 0 ? 'Grow' : 'Shrink'} the outline by ${Math.abs(d)} metres`, title: `${d > 0 ? 'Grow' : 'Shrink'} the outline by ${Math.abs(d)} m`, onclick: () => ui.propose({ type: 'buffer', bedId: sb.bedId, distanceM: d }) }, (d > 0 ? '+' : '−') + Math.abs(d)))),
      h('div', { class: 'offs' }, h('button', { class: 'link', 'data-simplify': '', title: 'Fewer corners, within 10 cm', onclick: () => ui.propose({ type: 'simplify', bedId: sb.bedId, toleranceM: 0.1 }) }, `Simplify (${n} corners)`), h('button', { class: 'link', 'data-focus-bed': '', onclick: () => ui.focusBed() }, 'Focus'), h('button', { class: 'link del', 'data-delete-bed': sb.bedId, title: 'Delete this bed (it can be undone)', onclick: () => ui.removeBed(sb.bedId) }, 'Delete')));
  }
  put(el, mode === 'bed' && sb ? null : h('p', { class: 'note', 'data-hint': '' }, ws.beds.length ? 'Pick a tool above the plan, or click a bed to change it.' : 'Pick a tool above the plan and draw on any lawn. Lawn without a bed stays lawn.'), lockNote());
  put(el, fold(ui, 'more', !!ui.more, 'Drawing', 'smoothing · snapping', () => { ui.more = !ui.more; ui.refresh(); }, (b) => {
    put(b, h('label', { class: 'fld range' }, h('span', {}, `Freehand smoothing ${ui.fmt(ui.tolM, 2)} m`), h('input', { type: 'range', min: 0.05, max: 0.6, step: 0.05, value: ui.tolM, 'data-tol': '', 'aria-label': 'Freehand simplification tolerance in metres', oninput: (e) => { ui.tolM = +e.target.value; e.target.previousSibling.textContent = `Freehand smoothing ${ui.fmt(ui.tolM, 2)} m`; } })),
      h('label', { class: 'chk' }, h('input', { type: 'checkbox', 'data-snap': '', checked: ui.snap, onchange: (e) => { ui.snap = e.target.checked; } }), 'Snap corners to lawn edges and bed corners'));
  }));
}
export function importBeds(ui, text, name, crs) {
  const r = readBedsGeoJson(text, ui.model, { crs }); ui.bedImp = null;
  if (r.needsCrs) { ui.bedImp = { text, name }; ui.refresh(); return r; }
  if (!r.ok) { ui.hint(`${name} was not imported: ${r.errors.slice(0, 3).map((e) => (e.line ? e.line + ': ' : '') + e.message).join('; ')}`, 'warn'); ui.refresh(); return r; }
  let n = 0, skipped = 0; ui._quiet = true;
  for (const s of r.shapes) { const P = ui.ws.tools.preview({ type: 'createBed', geometry: s.geometry, name: s.name, method: 'import: ' + name, extentIds: 'all' }); if (P.errors.length || P.conflicts.length) { skipped++; continue; } ui.ws.tools.commit(P.id); n++; }
  ui._quiet = false; ui.hint(`${name}: ${plural(n, 'outline')} imported${skipped ? `, ${skipped} left out (outside the plantable area or overlapping a bed)` : ''}.`, skipped ? 'warn' : 'info'); ui.applyAll(); return r;
}

// ================================================================ FILES (the whole design: both modes)
// ---------------------------------------------------------------- decision bar: only when the user must choose
export function renderProposal(ui) {
  const el = ui.propbar, P = ui.proposal, h = ui.h; if (!P || ui.S.step !== 'beds') { el.hidden = true; el.replaceChildren(); return; }
  el.hidden = false; const cut = P.clipped && P.clipped.areaM2 > 0.01, conf = P.conflicts, sum = conf.reduce((a, c) => a + c.areaM2, 0), who = conf.map((c) => c.name).join(', '), tgt = P.target ? ui.bed(P.target) : null, why = (P.decision && P.decision.why) || (conf.length ? 'overlap' : 'loss');
  const what = !tgt ? 'New bed' : P.op === 'union' ? `Add to ${tgt.name}` : P.op === 'difference' ? `Cut from ${tgt.name}` : tgt.name; el.dataset.why = why;
  const text = h('div', { class: 'txt', 'data-proposal': P.op }, icon('warn'), h('b', {}, `${what} · ${m2(ui, P.areaM2)} m²`),
    why === 'overlap' ? h('span', { class: 'warn', 'data-overlap': '' }, ` overlaps ${who} by ${m2(ui, sum)} m² (red). Which one gives way?`) : null,
    why === 'loss' ? h('span', { 'data-cut': '' }, ` · ${pct(P.lossShare)} % of what you drew (${m2(ui, P.clipped.areaM2)} m²) lies off the lawn and would be left out (hatched)`) : null,
    why === 'self-crossing' ? h('span', { 'data-cross': '' }, ` · the outline crosses itself: about ${pct(P.crossLoss)} % of what it encloses would stay open`) : null,
    why !== 'loss' && cut ? h('span', {}, ` · ${m2(ui, P.clipped.areaM2)} m² off the lawn left out`) : null);
  const acts = h('div', { class: 'acts' });
  if (conf.length) put(acts, h('button', { class: 'btn pri', 'data-resolve': 'trim-new', title: `Keep ${who} as it is; this shape gives way`, onclick: () => ui.commit(P, 'trim-new') }, 'Trim this shape'), h('button', { class: 'btn', 'data-resolve': 'trim-existing', title: `This shape stays whole; ${who} gives way`, onclick: () => ui.commit(P, 'trim-existing') }, `Trim ${conf.length === 1 ? conf[0].name : 'the others'}`), h('button', { class: 'btn', 'data-resolve': 'merge', title: 'Join them into one bed', onclick: () => ui.commit(P, 'merge') }, 'Merge'));
  else put(acts, h('button', { class: 'btn pri', 'data-resolve': 'keep', onclick: () => ui.commit(P) }, `Keep ${m2(ui, P.areaM2)} m²`), h('button', { class: 'btn', 'data-resolve': 'redraw', onclick: () => ui.cancelProposal(true) }, 'Redraw'));
  put(acts, h('button', { class: 'btn', 'data-resolve': 'cancel', title: 'Esc', onclick: () => ui.cancelProposal() }, 'Cancel'));
  el.replaceChildren(text, acts);
}

// ---------------------------------------------------------------- legend, inspector, layers
// The class legend moved into the Inspector in Phase 02.2 (inspector.js): one place for the classes, their areas and their conditions.
export function legendBox() { return null; }
export function inspectRows(ui, q, t, row) {
  if (ui.S.step === 'site' && !ui.vis().classes) return;
  const ws = ui.ws, r = ws.queryAt(q.x, q.y), c = r.cell;
  if (c) { t.append(row('Cell', `${c.cellId.slice(2).replace('.', ' · ')}`, { status: 'calculated' }, `column · row of the 1 m grid; ${ui.fmt(c.areaM2, 2)} m² of it is plantable (${pct(c.coverage)} %). Sampled at ${c.sampleMethod === 'cell centre' ? 'its centre' : 'a point inside its plantable part'}. Values above are exact for the clicked point.`),
    row('Class', `${c.classId} · ${c.classLabel}`, { status: 'calculated' }, `${SCHEMES[ws.scheme].label} · rule ${ws.ruleVersion.slice(5)} · scenario ${ws.scenario.kind === 'demo' ? 'Vancouver demo (assumed values)' : 'observed data'}. Not a suitability rating.`));
    for (const f of ws.fields) { const v = c.custom ? c.custom[f.fieldId] : null; t.append(row(f.label, v === null || v === undefined ? '—' : `${v}${f.type === 'number' && f.unit ? ' ' + f.unit : ''}`, { status: v === null || v === undefined ? 'unknown' : 'user_defined' }, v === null || v === undefined ? 'your field: no value stated here' : `your field · ${c.customEvidence[f.fieldId].split(':')[1]}`)); } }
  else t.append(row('Cell', '—', { status: 'calculated' }, 'not on the plantable area: no cell here'));
  if (r.bed) { const o = ws.getBedOverlay(r.bed.bedId, { fragments: false }); t.append(row('Bed', r.bed.name, { status: 'user_defined' }, `${ui.fmt(o.areaM2, 1)} m² · ${o.byClass.map((k) => `${k.classId} ${ui.fmt(k.areaM2, 1)} m²`).join(' · ')}`)); }
}
export function layerRows(ui, el) {
  const h = ui.h, V = ui.vis(), S = ui.S;
  put(el, h('h2', {}, 'Design', Object.keys(S.dl || {}).length ? h('button', { class: 'link', onclick: () => { S.dl = {}; ui.applyAll(); } }, 'as the step') : null));
  const g = h('div', { class: 'grid' });
  for (const [id, label, tip] of [['classes', 'Classes', 'Environmental classes of the 1 m cells'], ['grid', 'Cell grid', 'Cell edges; they appear when you zoom in'], ['beds', 'Beds', 'Planting beds'], ['overlay', 'Zones', 'Planting zones: beds divided by environmental class']]) put(g, h('label', { class: 'chk', title: tip }, h('input', { type: 'checkbox', 'data-design-layer': id, checked: V[id], onchange: (e) => { S.dl = { ...(S.dl || {}), [id]: e.target.checked }; ui.applyAll(); } }), label));
  put(el, g);
}
export { FIELD_TYPES };
