// R3.1 · INDIVIDUAL CONDITIONS on the map. A raw layer of the analysis domain (the 1 m cells of the plantable framework):
// sun hours, canopy, distance to a path, soil moisture, soil pH, slope, and the designer's own fields. They exist with or
// without beds; a bed never changes them. Values are read from the design workspace (ws.grid.value), nothing is computed
// here; a missing value is "unknown", drawn hatched, never filled in.
//
// The groups of a numeric layer use the limits of the current classification rule where the rule has that axis (so the
// 3 h / 6 h and 1 m limits adjusted in Conditions are the ones drawn), otherwise the limits stated below.
import { AXES, CLASS_COLORS } from '../design/cells.js';
import { fieldAxis } from '../design/fields.js';

const LIMITS = { sunExposure: [3, 6], 'proximity.path': [1, 3], slope: [2, 5, 10], soilPH: [6, 7] };
const COLORS = {
  sunExposure: ['#8FA3A8', '#D7D9B5', '#F1D27A'], 'proximity.path': ['#D08C6C', '#E7CDB4', '#F3EFE6'], slope: ['#EEF0E8', '#D5DCC2', '#B5A77D', '#8C6B4A'], soilPH: ['#E2B6A0', '#E9E3C8', '#A9B8D6'],
  soilMoisture: { dry: '#E8D9B5', moist: '#A9C6B8', wet: '#5C8FA6' }, underCrown: { open: '#F0EFE4', under: '#86A070' },
};
const SOURCE = {
  sunExposure: 'Computed by the site model from buildings, terrain and tree crowns, for the chosen day.',
  underCrown: 'Existing tree crowns on record (trunk position and crown spread of the tree inventory).',
  'proximity.path': 'Distance to the nearest paved surface of the site model.',
  slope: 'Derived from the terrain model of the site.',
  soilMoisture: 'No survey exists. Unknown unless entered by hand or imported; demo values are marked as assumptions.',
  soilPH: 'No survey exists. Unknown unless entered by hand or imported; demo values are marked as assumptions.',
};
const UNKNOWN = '#E4E5E0';
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, t) => '#' + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const ramp = (cols, n) => (n === cols.length ? cols.slice() : Array.from({ length: n }, (_, i) => { const t = n === 1 ? 0 : (i / (n - 1)) * (cols.length - 1), k = Math.min(cols.length - 2, Math.floor(t)); return mix(cols[k], cols[k + 1], t - k); }));
const num = (v) => (Math.abs(v) >= 10 || Number.isInteger(v) ? String(Math.round(v * 10) / 10) : v.toFixed(1));

// what a raw layer is: its name, unit, groups and where the values come from
export function rawDef(ui, id) {
  const ws = ui.ws, custom = id.startsWith('custom.'); let f = null, ax = AXES[id] || null;
  if (custom) { f = ws.fields.find((k) => k.fieldId === id.slice(7)); if (!f) return null; ax = fieldAxis(f) || { label: f.label, type: 'category', order: [] }; }
  if (!ax) return null;
  const label = custom ? f.label : ({ underCrown: 'Canopy coverage', 'proximity.path': 'Path proximity' }[id] || ax.label), unit = custom ? f.unit || '' : id === 'sunExposure' ? 'h' : ax.unit || '';
  if (ax.type === 'number') {
    const ra = (ws.rule && ws.rule.axes || []).find((a) => a.field === id), breaks = (ra && ra.breaks && ra.breaks.length ? ra.breaks : custom ? (f.breaks && f.breaks.length ? f.breaks : ax.defaultBreaks || []) : LIMITS[id] || ax.defaultBreaks || []).slice().sort((a, b) => a - b);
    const cols = ramp(COLORS[id] || ['#EEF0E8', '#8FA98A'], breaks.length + 1), u = unit ? ' ' + unit : '';
    const bins = cols.map((color, i) => ({ key: 'b' + i, color, label: breaks.length === 0 ? 'all values' : i === 0 ? `under ${num(breaks[0])}${u}` : i === breaks.length ? `${num(breaks[i - 1])}${u} and more` : `${num(breaks[i - 1])}–${num(breaks[i])}${u}` }));
    return { id, label, unit, type: 'number', breaks, bins, fromRule: !!(ra && ra.breaks && ra.breaks.length), binOf: (v) => { let i = 0; while (i < breaks.length && v >= breaks[i]) i++; return 'b' + i; }, source: custom ? 'A field defined by the designer in this project.' : SOURCE[id], custom };
  }
  const order = (ax.order || []).slice(), pal = COLORS[id] || null;
  return { id, label, unit, type: 'category', order, bins: order.map((k, i) => ({ key: k, color: pal ? pal[k] : CLASS_COLORS[i % CLASS_COLORS.length], label: (ax.labels && ax.labels[k]) || k })), binOf: (v) => String(v), source: custom ? 'A field defined by the designer in this project.' : SOURCE[id], custom, open: !order.length };
}
// the cells of a set grouped by the value they hold: [{ key, label, color, unknown, cells, areaM2 }]
export function rawGroups(ui, id, cells) {
  const def = rawDef(ui, id); if (!def) return [];
  const g = ui.ws.grid, by = new Map(def.bins.map((b) => [b.key, { ...b, unknown: false, cells: [], areaM2: 0 }])), unk = { key: 'unknown', label: 'unknown', color: UNKNOWN, unknown: true, cells: [], areaM2: 0 };
  for (const c of cells) { let v; try { v = g.value(c, id); } catch { v = null; } if (v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v))) { unk.cells.push(c); unk.areaM2 += c.areaM2; continue; }
    const k = def.binOf(v); let e = by.get(k); if (!e) by.set(k, e = { key: k, label: k, color: CLASS_COLORS[by.size % CLASS_COLORS.length], unknown: false, cells: [], areaM2: 0 }); e.cells.push(c); e.areaM2 += c.areaM2; }
  return [...by.values(), unk].filter((e) => e.cells.length);
}
// the same as figures for a scope (the selection, or the whole analysis domain)
export function rawSummary(ui, id, ids) {
  const def = rawDef(ui, id); if (!def) return null; const cells = ui.ws._cells(ids), groups = rawGroups(ui, id, cells), total = cells.reduce((a, c) => a + c.areaM2, 0), unknownM2 = groups.filter((e) => e.unknown).reduce((a, e) => a + e.areaM2, 0);
  let lo = null, hi = null, sum = 0, w = 0; if (def.type === 'number') for (const c of cells) { let v; try { v = ui.ws.grid.value(c, id); } catch { v = null; } if (typeof v !== 'number' || Number.isNaN(v)) continue; lo = lo === null ? v : Math.min(lo, v); hi = hi === null ? v : Math.max(hi, v); sum += v * c.areaM2; w += c.areaM2; }
  return { def, totalM2: total, unknownM2, knownFraction: total ? 1 - unknownM2 / total : 0, mean: w ? sum / w : null, min: lo, max: hi, groups: groups.map((e) => ({ key: e.key, label: e.label, color: e.color, unknown: e.unknown, areaM2: e.areaM2, share: total ? e.areaM2 / total : 0 })) };
}
// the Inspector's reading of the raw layer on the map
export function rawSection(ui) {
  const h = ui.h, id = ui.rawField, S = rawSummary(ui, id, ui.scopeIds()); if (!S) return null; const d = S.def, u = d.unit ? ' ' + d.unit : '', f = (v, n = 1) => ui.fmt(v, n);
  const box = h('section', { class: 'rawbox', 'data-raw': id },
    h('h3', {}, d.label, h('small', {}, d.unit ? (id === 'sunExposure' ? 'hours of direct sun' : d.unit) : d.type === 'category' ? 'class' : '')),
    h('ul', { class: 'rawbins', 'data-raw-bins': '' }, S.groups.map((e) => h('li', { 'data-raw-bin': e.key }, h('i', { class: 'sw' + (e.unknown ? ' unk' : ''), style: `background-color:${e.color}` }), h('span', { class: 'cl' }, e.label), h('span', { class: 'num' }, `${f(e.areaM2, e.areaM2 < 100 ? 1 : 0)} m²`), h('span', { class: 'num pc' }, `${Math.round(e.share * 100)} %`)))),
    S.mean !== null ? h('p', { class: 'note', 'data-raw-range': '' }, `Area mean ${f(S.mean)}${u} · ${f(S.min)}–${f(S.max)}${u} in ${ui.scopeLabel().toLowerCase()}.`) : null,
    S.unknownM2 > 0.05 ? h('p', { class: 'note warn', 'data-raw-unknown': '' }, `${Math.round((1 - S.knownFraction) * 100)} % has no value. Unknown stays unknown: it is hatched on the map and never read as a favourable value.`) : null,
    h('p', { class: 'note', 'data-raw-source': '' }, h('b', {}, 'Source  '), d.source),
    ui.site && ui.site.staleNote(id) ? h('p', { class: 'note warn', 'data-raw-stale': '' }, ui.site.staleNote(id)) : null,
    ui.site && ui.site.recomputedNote(id) ? h('p', { class: 'note', 'data-raw-recomputed': '' }, ui.site.recomputedNote(id)) : null,
    d.type === 'number' && d.breaks.length ? h('p', { class: 'note' }, `Drawn in groups split at ${d.breaks.map((b) => num(b) + u).join(' and ')}${d.fromRule ? ' (the limits of the current classification rule)' : ''}. `, h('button', { class: 'link', 'data-raw-rule': '', onclick: () => ui.openTool('classify') }, 'Adjust limits')) : null,
    h('div', { class: 'acts wrap' }, !d.custom && (id === 'soilMoisture' || id === 'soilPH') ? h('button', { class: 'btn', 'data-raw-fill': '', onclick: () => ui.openTool('fill') }, 'Manual input') : null, !d.custom && (id === 'soilMoisture' || id === 'soilPH') ? h('button', { class: 'btn', 'data-raw-import': '', onclick: () => ui.openTool('import') }, 'Import data') : null,
      h('button', { class: 'link', 'data-raw-off': '', onclick: () => ui.pickRawField(id) }, 'Back to the classification')));
  return box;
}
