// R3.1 · 02 SPATIAL DESIGN, what the three peer states add to the existing tools.
//   Beds        the drawing tools as one floating row above the drawing, in groups (make · change · history)
//   Zones       read only: the current classification inside the beds. Rules are edited in Conditions.
// The tools themselves are the ones of Phase 02 (ui.go, ui.propose, ws.tools): nothing is re-implemented here.
import { icon, schemeBasis } from '../design/panels.js';
import { SCHEMES } from '../design/cells.js';

const arrow = () => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', 'M4 2.5l8 5.2-3.6.9-1.5 3.6z'); s.append(p); return s; };
export function renderBedBar(ui) {
  const el = ui.bedbar, h = ui.h, S = ui.S, on = S.step === 'beds' && !S.zones && S.view !== 'section' && !ui.intro.open && ui.app.dataset.ui !== '0';
  el.hidden = !on; if (!on) { el.replaceChildren(); return; }
  const ws = ui.ws, sb = ui.bed(), mode = ui.mode, busy = !!ui.proposal;
  const b = (id, label, ic, { on: fn, pressed = null, disabled = false, tip = '', key = '' } = {}) => h('button', { 'data-bedtool': id, 'aria-pressed': pressed === null ? null : String(!!pressed), disabled: disabled || busy || null, title: tip + (key ? ` (${key})` : ''), onclick: fn }, ic === 'select' ? arrow() : ic ? icon(ic) : null, h('span', {}, label));
  const group = (name, ...kids) => h('div', { class: 'toolgroup', role: 'group', 'aria-label': name, 'data-toolgroup': name }, kids.filter(Boolean));
  const draw = (shape) => () => ui.go('DRAW', { shape }), need = sb ? '' : 'Select a bed first. ';
  el.replaceChildren(
    group('Select', b('select', 'Select', 'select', { on: () => { if (mode !== 'idle' && mode !== 'bed') ui.go('ESC'); else ui.refresh(); }, pressed: mode === 'idle' || mode === 'bed', tip: 'Click a bed to select it; click a lawn to focus it', key: 'Esc' })),
    h('i', { class: 'tooldivider', 'aria-hidden': 'true' }),
    group('New bed', b('whole', 'Whole bed', 'whole', { on: () => ui.useWhole(), pressed: mode === 'whole', tip: S.sel.length ? `Make ${ui.focusLabel()} one bed` : 'Click a plantable area: all of it becomes one bed', key: 'W' }),
      b('polygon', 'Polygon', 'polygon', { on: draw('polygon'), pressed: mode === 'draw' && ui.shape === 'polygon', tip: 'Click corners; Enter closes', key: 'P' }),
      b('freehand', 'Freehand', 'freehand', { on: draw('freehand'), pressed: mode === 'draw' && ui.shape === 'freehand', tip: 'Press, draw around the area, release', key: 'D' }),
      b('brush', 'Brush', 'brush', { on: draw('brush'), pressed: mode === 'draw' && ui.shape === 'brush', tip: 'Paint the bed with a round brush', key: 'B' }),
      // IMPORT SHAPE: closed outlines from a file (GeoJSON / JSON polygons). Read, checked and shown first; added to this design, never replacing it.
      h('label', { class: 'filebtn', 'data-bedtool': 'import', title: 'Import shape: closed outlines from a GeoJSON or JSON file. They are checked and shown before anything is added.' }, icon('import'), h('span', {}, 'Import shape'), h('input', { type: 'file', accept: '.json,.geojson,application/json,application/geo+json', 'data-import-shape': '', disabled: busy || null, onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) ui.shapeImport(await f.text(), f.name); } })),
      b('presets', 'Presets', null, { on: () => { ui.presetOpen = !ui.presetOpen; ui.refresh(); }, pressed: !!ui.presetOpen, tip: 'Editable bed shapes made on the lawn in view by the geometry tools' })),
    h('i', { class: 'tooldivider', 'aria-hidden': 'true' }),
    group('Change the selected bed', b('edit', 'Edit', 'edit', { on: () => ui.go('EDIT'), pressed: mode === 'edit', disabled: !sb, tip: need + 'Move, add and remove corners', key: 'E' }),
      b('add', 'Add', 'add', { on: () => ui.go('ADD'), pressed: mode === 'add', disabled: !sb, tip: need + 'Join a shape to this bed', key: 'A' }),
      b('cut', 'Trim', 'cut', { on: () => ui.go('CUT'), pressed: mode === 'cut', disabled: !sb, tip: need + 'Cut a notch or a hole out of this bed', key: 'C' }),
      b('split', 'Split', 'split', { on: () => ui.go('SPLIT'), pressed: mode === 'split', disabled: !sb, tip: need + 'Cut this bed in two along a line', key: 'X' }),
      b('erase', 'Erase', 'erase', { on: () => ui.go('ERASE'), pressed: mode === 'erase', disabled: !sb, tip: need + 'Rub parts of this bed away' })),
    h('i', { class: 'tooldivider', 'aria-hidden': 'true' }),
    group('History', b('undo', 'Undo', 'undo', { on: () => ui.undo(), disabled: !ws.undoStack.length, tip: ws.undoStack.length ? `Undo: ${ws.undoStack[ws.undoStack.length - 1].label}` : 'Nothing to undo', key: '⌘Z' }),
      b('redo', 'Redo', 'redo', { on: () => ui.redo(), disabled: !ws.redoStack.length, tip: 'Redo', key: '⇧⌘Z' })),
    ...[ui.presetOpen ? presetMenu(ui) : null, ui.shapeImp ? importCard(ui) : null].filter(Boolean));
}
// PRESETS: three editable shapes on the lawn in view (or the selected one), made by the same geometry tools as a hand drawing
const PRESETS = [['bands', 'Edge bands', 'Two flowing bands along the long edges; the middle stays lawn'], ['island', 'Island', 'One free-form island in the middle of the lawn'], ['cluster', 'Cluster', 'Three islands along the lawn, as one bed']];
function presetMenu(ui) {
  const h = ui.h, id = ui.exampleLawn(), lawn = ui.ws.lawnOf(id);
  return h('div', { class: 'bedpop', 'data-preset-menu': '', role: 'menu' }, h('p', { class: 'cap2' }, `On ${lawn ? lawn.name : id}`, h('small', {}, ui.S.sel.length ? ' · the selected lawn' : ' · the lawn in the middle of the view')),
    PRESETS.map(([k, name, what]) => h('button', { role: 'menuitem', 'data-preset': k, onclick: () => { ui.presetOpen = false; ui.bedPreset(k); } }, h('b', {}, name), h('small', {}, what))),
    h('p', { class: 'note' }, 'Added to this design as a bed you can edit. Nothing else changes; Undo takes it back.'));
}
// IMPORT SHAPE, before anything is added: what the file holds, what can be added here, and why the rest cannot
function importCard(ui) {
  const h = ui.h, I = ui.shapeImp, ok = (I.items || []).filter((x) => x.ok);
  return h('div', { class: 'bedpop imp', 'data-shape-import': I.state, role: 'dialog', 'aria-label': 'Import shape' }, h('p', { class: 'cap2' }, 'Import shape', h('small', {}, ' · ' + I.name)),
    I.state === 'crs' ? h('label', { class: 'fld' }, h('span', {}, 'The file does not state its coordinate system. Which one is it?'), h('select', { 'data-shape-crs': '', onchange: (e) => { if (e.target.value) ui.shapeImport(I.text, I.name, e.target.value); } }, [['', '— choose —'], ...I.crsOptions].map(([v, l]) => h('option', { value: v }, l)))) : null,
    I.state === 'error' ? h('p', { class: 'note warn', 'data-shape-error': '' }, I.message) : null,
    I.state === 'preview' ? h('ul', { class: 'implist' }, I.items.map((x) => h('li', { class: x.ok ? '' : 'off' }, h('b', {}, x.name), h('span', { class: 'num' }, x.ok ? `${ui.fmt(x.areaM2, 1)} m²` : ''), h('small', {}, x.ok ? (x.clipped ? 'cut to the plantable area' : 'inside the plantable area') : x.why)))) : null,
    I.state === 'preview' ? h('p', { class: 'note' }, ok.length ? 'Shown dashed on the plan. Added as new beds; the beds you have stay as they are.' : 'None of these outlines can be added here.') : null,
    h('div', { class: 'acts' }, h('button', { class: 'btn', 'data-shape-cancel': '', onclick: () => ui.shapeImportEnd() }, I.state === 'preview' && ok.length ? 'Cancel' : 'Close'), I.state === 'preview' && ok.length ? h('button', { class: 'btn pri', 'data-shape-add': '', onclick: () => ui.shapeImportAdd() }, `Add ${ok.length} bed${ok.length === 1 ? '' : 's'}`) : null));
}
// Clearing beds removes drawn design areas only. The analysis domain, the condition layers and the rule are not touched.
export function clearBeds(ui) { const n = ui.ws.beds.length; if (!n) return; ui.ws.tools.clear(); ui.project.note('spatial', `${n} bed${n === 1 ? '' : 's'} cleared; conditions kept`); ui.hint(`${n} bed${n === 1 ? '' : 's'} removed. Conditions and classification are unchanged; Zones are empty until a bed exists.`, 'info', { label: 'Undo', run: () => ui.undo() }); }

// the left panel in Zones: DESIGN PRIORITY. One of the classifications of Conditions (presets, or the designer's own rule),
// what it really sorts by now, and the condition field outside the beds as context. Choosing a priority re-reads the same
// bed outlines by another classification: no geometry and no source value is changed, and the fit of a plant still reads
// every condition of the ground, whichever priority is shown.
export function zonesPanel(ui, el) {
  const h = ui.h, ws = ui.ws, n = ws.beds.length, lg = ws.getClassLegend('all'), V = ui.vis();
  const own = ws.beds.filter((b) => ws.bedPriority(b) && ws.bedScheme(b).own);
  el.append(...[
    h('p', { class: 'priohead', 'data-priority-scope': 'global' }, h('b', {}, 'Global priority'), h('small', {}, own.length ? `${n - own.length} of ${n} beds follow it` : n ? 'read by every bed' : 'for every bed drawn later')),
    h('div', { class: 'prio', role: 'radiogroup', 'aria-label': 'Global design priority', 'data-zones-scheme': '' }, ['habitat', 'light', 'spatial', 'custom'].map((id) => h('button', { class: 'priobtn', role: 'radio', 'aria-checked': String(ws.scheme === id), 'aria-pressed': String(ws.scheme === id), 'data-scheme': id, title: SCHEMES[id].hint, onclick: () => ui.setPriority(id) }, h('i', { class: 'leaf-mark', 'aria-hidden': 'true' }), h('span', {}, SCHEMES[id].label)))),
    h('p', { class: 'priorule', 'data-priority-rule': '' }, h('span', {}, schemeBasis(lg)), lg.classes.some((c) => c.present && c.hasUnknown) ? h('span', { class: 'st unknown', title: 'A condition of this priority is unknown on part of the ground; that ground keeps its own class' }, 'unknown kept') : null),
    h('div', { class: 'acts wrap' }, h('button', { class: 'btn', 'data-zones-rules': '', title: 'Fields and limits of this priority, in the rule editor of Conditions. You come back to Zones from there.', onclick: () => ui.editPriorityRules() }, 'Edit rules'), n ? null : h('button', { class: 'btn', 'data-zones-beds': '', onclick: () => ui.setSpatialMode('beds') }, 'Draw a bed')),
    own.length ? h('ul', { class: 'prioown', 'data-priority-own': '' }, own.map((b) => h('li', {}, h('button', { class: 'link', 'data-priority-bed': b.bedId, title: 'Open this bed: its own priority is set, or given back to the global one, in the bed panel', onclick: () => ui.selectBed(b.bedId) }, b.name), h('span', {}, SCHEMES[ws.bedPriority(b)].label)))) : null,
    h('label', { class: 'chk ctx', title: 'The global classification on the ground outside the beds, shown faint. Display only.' }, h('input', { type: 'checkbox', 'data-zones-context': '', checked: !!V.classes, onchange: (e) => { ui.S.dl = { ...(ui.S.dl || {}), classes: e.target.checked }; ui.applyAll(); } }), 'Conditions outside the beds'),
    n ? null : h('p', { class: 'note warn', 'data-zones-empty': '' }, 'No bed yet, so there is no zone. Conditions can be read without beds.')].filter(Boolean));
}
// the beds that hold a class, for the Inspector: [{ bed, areaM2, share }]
export function bedsOfClass(ui, classId) { const out = []; for (const b of ui.ws.beds) { const o = ui.ws.getBedOverlay(b.bedId, { fragments: false }), z = o.byClass.find((k) => k.classId === classId); if (z) out.push({ bed: b, areaM2: z.areaM2, share: z.share }); } return out.sort((a, c) => c.areaM2 - a.areaM2); }
