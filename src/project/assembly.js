// R3.2 · 01 SITE SETUP · Site Assembly as the designer meets it. The work itself is src/site/assembly.js.
//
//   restoreAssembly(model, Q)   at start: the terrain a project assembled is put back into the site model before anything is drawn
//   AssemblyDesk                the working part of Import / input: choose a contour or mesh file (or one of the two input drawings
//                               of the Main Mall), see its layers and what each is read as, state unit and coordinate system, see
//                               where it lands and how it compares with the surface in the model, and assemble it
//   LAYER_EFFECT                what each layer of the Site Model does for the planting that follows (Inspector of 01)
//
// IMPORT A SITE (2026-12-26). The same desk reads a LAYERED SITE DRAWING: a file that holds ground of its own (a boundary, a
// lawn, a planting bed) is not terrain for the open site but a site, and is handed to SiteDesk (sitedesk.js), which builds it
// in the page. A file of contours or a mesh alone goes the way it always went. The designer can switch between the two readings.
//
// A file that cannot be read is refused with the reason and what to export instead. It is never swapped for the demo model.
import { storageFor } from './space.js';
import { readInput, recognise, frameGuess, assembleTerrain, referenceLines, contourLines, kindOf, ROLES, UNIT_LABEL, FRAME_LABEL, AssemblyError } from '../site/assembly.js';
import { fileStore } from './project.js';
import { recogniseSite, isSiteDrawing, LAYER_GUIDE } from '../site/sitebuild.js';
import { SiteDesk } from './sitedesk.js';

const KEY = 'gp.project.r31.v1', TERRAIN = 'site.terrain.assembled';
export const SAMPLES = [
  { id: 'contours', label: 'Contours · DXF', file: 'main-mall-contours.dxf', url: 'data/main-mall/inputs/main-mall-contours.dxf', note: 'Contour drawing of the Main Mall: 0.25 m interval, four layers, UTM metres' },
  { id: 'mesh', label: 'Mesh · OBJ', file: 'main-mall-mesh.obj', url: 'data/main-mall/inputs/main-mall-mesh.obj', note: 'Surface mesh of the Main Mall: 3 m triangles, local frame, millimetres' },
  // a layered site drawing (tools/site/export_layers_dxf.mjs): it builds a site of its own; its place is known, so it is filled in
  { id: 'courtyard', label: 'Courtyard layers · DXF', file: 'courtyard-layers.dxf', url: 'data/samples/courtyard-layers.dxf', note: 'A layered drawing of a courtyard: boundary, buildings, paving, lawn, planting beds, trees, water and contours, in metres. It builds a site of its own.', site: { lat: 49.2655, lon: -123.2535, northDeg: 0.19, name: 'Courtyard sample' } },
];
// what a layer of the Site Model gives the planting that follows; read in the Inspector of 01
export const LAYER_EFFECT = {
  contours: ['Slope and elevation', 'Slope is read from this surface in 02 Conditions, and every plant in 04 and 05 stands on it.'],
  buildings: ['Shade', 'Buildings cast the shade behind Sun exposure, and their walls are edges a bed is measured from.'],
  hardscape: ['Edges', 'Paths bound the plantable ground and give Path proximity, which the Spatial priority sorts by.'],
  softscape: ['Plantable ground', 'Existing lawns and planting: the ground a bed can be drawn on.'],
  existingTrees: ['Canopy', 'Crowns give Canopy coverage and shade. Under Trees is offered only where a crown is recorded.'],
  fixedElements: ['Obstacles', 'Fixed elements keep their place: placement in 04 leaves room around them.'],
  candidatePlantable: ['Where beds go', 'The lawns that can be planted. Conditions are computed on them, and a bed is drawn inside them.'],
};

// ---------------------------------------------------------------- persistence
export async function restoreAssembly(model, Q) {
  if (Q && Q.get('store') === '0') return null; let rec = null;
  try { const st = storageFor(Q); const raw = st ? st.getItem(KEY) : null; rec = raw ? (JSON.parse(raw).site || {}).assembly : null; } catch { rec = null; }
  if (!rec) return null;
  try { const buf = await fileStore.get(TERRAIN); if (!buf || buf.byteLength !== model.tz.byteLength) return { missing: true, record: rec }; model.setTerrain(new Int16Array(buf), rec, null); model.doc.terrain.contours = { ...model.doc.terrain.contours, lines: contourLines(model, model.doc.terrain.contours.intervalM, model.doc.terrain.contours.indexEveryM) }; return { record: rec }; }
  catch { return { missing: true, record: rec }; }
}
async function commit(ui, built, reference) { const P = ui.project; await fileStore.put(TERRAIN, built.z.buffer); P.d.site.assembly = { stats: built.stats, provenance: built.provenance }; P.d.site.reference = reference; P.d.site.terrain = built.provenance.grading; (P.d.site.props.contours || (P.d.site.props.contours = {})).grading = built.provenance.grading;
  P.note('site', `Terrain assembled from ${built.provenance.file} (${built.provenance.kind}); covers ${Math.round(built.stats.coverageOfSite * 100)} % of the site`); P.save(); }
export async function removeAssembly(ui) { const P = ui.project; try { await fileStore.del(TERRAIN); } catch { /* nothing kept */ } P.d.site.assembly = null; P.d.site.reference = []; P.note('site', 'Assembled terrain removed; the surveyed surface is back'); P.save(); location.reload(); }

// ---------------------------------------------------------------- the desk
export class AssemblyDesk {
  constructor(ui, redraw) { this.ui = ui; this.redraw = redraw; this.input = null; this.rows = null; this.frame = null; this.set = null; this.error = null; this.busy = null; this.check = null; this.mode = null; this.site = new SiteDesk(ui, redraw); this.preset = null; }
  get model() { return this.ui.model; }
  async sample(id) { const s = SAMPLES.find((x) => x.id === id); if (!s) return; this.busy = 'Reading ' + s.file + '…'; this.error = null; this.redraw(); try { const r = await fetch(s.url); if (!r.ok) throw new Error('not found'); this.read(s.file, await r.text(), s.site || null); } catch (e) { this.busy = null; this.error = { title: s.file, text: 'The input drawing could not be loaded (' + e.message + ').' }; this.redraw(); } }
  async file(f) { this.busy = 'Reading ' + f.name + '…'; this.error = null; this.redraw(); let text = ''; try { text = await f.text(); } catch { text = ''; } this.read(f.name, text); }
  read(name, text, preset = null) {
    this.busy = null; this.input = null; this.check = null; this.mode = null; this.preset = preset;
    try { const input = readInput(name, text), asSite = recogniseSite(input);
      // a drawing with ground of its own is a site: it is built, not laid over the open one
      if (isSiteDrawing(asSite)) { this.input = input; this.mode = 'site'; this.error = null; this.site.take(input, asSite, preset); this.redraw(); return; }
      this.terrain(input); }
    catch (e) { if (!(e instanceof AssemblyError)) throw e; this.error = { title: name, text: e.message, code: e.code }; }
    this.redraw();
  }
  // the two readings of one file: terrain for the open site, or a site of its own
  switchTo(mode) { if (!this.input) return; this.error = null; if (mode === 'site') { this.mode = 'site'; this.site.take(this.input, recogniseSite(this.input), this.preset); } else { try { this.terrain(this.input); } catch (e) { if (!(e instanceof AssemblyError)) throw e; this.error = { title: this.input.name, text: e.message, code: e.code }; } } this.redraw(); }
  terrain(input) {
    this.mode = 'terrain';
    { const rows = recognise(input), frame = frameGuess(this.model, input, rows); this.input = input; this.rows = rows; this.frame = frame; this.error = null;
      this.set = { crs: frame.best ? frame.best.crs : input.crs || 'local', unit: frame.best ? frame.best.unit : input.unit || 'm', zUnit: frame.best ? frame.best.zUnit : input.unit || 'm', grading: this.set ? this.set.grading : 'existing' };
      this.preview(); }
  }
  mapping() { return Object.fromEntries(this.rows.map((r) => [r.name, r.role])); }
  setRole(name, role) { const r = this.rows.find((x) => x.name === name); if (!r) return; r.role = role; r.why = 'set by you'; this.preview(); this.redraw(); }
  setFrame(k, v) { this.set[k] = v; if (k === 'unit' && this.input.format === 'obj') this.set.zUnit = v; this.preview(); this.redraw(); }
  // the surface this reading would give, built now so that what is shown is what would be committed
  preview() { this.check = null; this.built = null; if (!kindOf(this.rows)) { this.check = { ok: false, text: 'No layer is read as terrain. Set one layer to contours or mesh.' }; return; }
    try { this.built = assembleTerrain(this.model, this.input, { mapping: this.mapping(), ...this.set }); this.check = { ok: true, stats: this.built.stats }; }
    catch (e) { if (!(e instanceof AssemblyError)) throw e; this.check = { ok: false, text: e.message }; } }
  async assemble() { if (!this.built) return; this.busy = 'Assembling the site model…'; this.redraw(); const ref = referenceLines(this.model, this.input, { mapping: this.mapping(), ...this.set });
    try { await commit(this.ui, this.built, ref); } catch { this.busy = null; this.error = { title: this.input.name, text: 'The assembled surface could not be kept in this browser (storage is blocked or full). Nothing was changed.' }; this.redraw(); return; }
    const P = this.ui.project; if (!P.started) P.start('import'); P.save();
    // the whole workspace is drawn and analysed from the site model, so it is opened again on the assembled one
    const u = new URL(location.href); u.search = '?step=site'; location.replace(u.toString()); }

  render(h) {
    const pickFile = h('label', { class: 'btn file' }, 'Choose file', h('input', { type: 'file', accept: '.dxf,.obj,.geojson,.json,.dwg,.3dm,.skp,.ifc,.tif,.tiff,.las,.laz,.glb,.stl,.pdf', 'data-assembly-file': '', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) this.file(f); } }));
    const head = h('div', { class: 'row' }, pickFile, h('span', { class: 'or' }, 'or a sample drawing'), ...SAMPLES.map((s) => h('button', { class: 'btn', 'data-assembly-sample': s.id, title: s.note, onclick: () => this.sample(s.id) }, s.label)));
    const out = [head];
    if (this.busy) out.push(h('p', { class: 'asm-busy', role: 'status' }, this.busy));
    if (this.error) out.push(h('div', { class: 'asm-refused', role: 'alert', 'data-assembly-refused': this.error.code || '' }, h('b', {}, this.error.title + ' was not read'), h('span', {}, this.error.text)));
    const I = this.input;
    // before a file: how a site drawing is prepared (the layer names that are recognised)
    if (!I && !this.busy) out.push(h('details', { class: 'asm-guide', 'data-assembly-guide': '' }, h('summary', {}, 'How to prepare a site drawing'),
      h('p', {}, 'Draw the site in Rhino, AutoCAD or QGIS with one layer for each kind of thing, in metres, and save it as DXF (or GeoJSON). The layers are recognised by their names; any other name can be set by hand after the file is read.'),
      h('table', { class: 'asm-layers guide' }, h('thead', {}, h('tr', {}, h('th', {}, 'What'), h('th', {}, 'Layer name'), h('th', {}, 'Draw'))), h('tbody', {}, LAYER_GUIDE.map(([what, names, draw]) => h('tr', {}, h('td', {}, h('b', {}, what)), h('td', {}, names), h('td', {}, draw))))),
      h('p', {}, 'A boundary, or at least one lawn or bed, makes the file a site. Everything else is optional, and what is missing is said: a building without a height casts no shade, a drawing without contours gives level ground.')));
    if (!I || this.busy) return out;
    if (this.mode === 'site') { out.push(this.site.render(h)); if (kindOf(recognise(I))) out.push(h('p', { class: 'asm-switch' }, h('button', { class: 'link', type: 'button', 'data-assembly-mode': 'terrain', title: 'Uses only the contours or the mesh of this file, as the terrain of the site that is open now', onclick: () => this.switchTo('terrain') }, 'Use only its terrain, on the site that is open'))); return out; }
    const kind = kindOf(this.rows), S = this.set, F = this.frame, couldBeSite = recogniseSite(I).some((r) => r.closed + r.circles > 0);
    out.push(h('div', { class: 'asm', 'data-assembly': kind || 'none' },
      h('div', { class: 'asm-file' }, h('b', {}, I.name), h('span', {}, `${{ dxf: 'DXF', obj: 'OBJ', geojson: 'GeoJSON' }[I.format]} · ${this.rows.length} layer${this.rows.length === 1 ? '' : 's'}`), ...I.notes.map((n) => h('small', {}, n))),
      h('h4', {}, '1 · Layers'),
      h('table', { class: 'asm-layers' }, h('thead', {}, h('tr', {}, h('th', {}, 'Layer in the file'), h('th', {}, 'Holds'), h('th', {}, 'Read as'))), h('tbody', {}, this.rows.map((r) => h('tr', { 'data-layer': r.name, class: r.role === 'ignore' ? 'off' : '' }, h('td', {}, h('b', {}, r.name)),
        h('td', {}, r.faces ? `${r.faces.toLocaleString('en-CA')} triangles` : `${r.lines} line${r.lines === 1 ? '' : 's'}${r.heights && r.heights[0] !== r.heights[1] ? ` · heights ${fmt(r.heights[0])}–${fmt(r.heights[1])}` : ''}`),
        h('td', {}, h('select', { 'aria-label': 'Read ' + r.name + ' as', 'data-layer-role': r.name, title: r.why, onchange: (e) => this.setRole(r.name, e.target.value) }, ROLES.filter(([id]) => (id === 'mesh' ? r.faces : id === 'contours' ? r.withHeight : true)).map(([id, label]) => h('option', { value: id, selected: r.role === id ? '' : null }, label)))))))),
      h('h4', {}, '2 · Units and coordinates'),
      h('div', { class: 'asm-frame' },
        sel(h, 'Coordinates', 'crs', S.crs, Object.entries(FRAME_LABEL), (v) => this.setFrame('crs', v)),
        S.crs === 'EPSG:4326' ? null : sel(h, 'Unit', 'unit', S.unit, Object.entries(UNIT_LABEL), (v) => this.setFrame('unit', v)),
        sel(h, 'Heights in', 'zUnit', S.zUnit, Object.entries(UNIT_LABEL), (v) => this.setFrame('zUnit', v)),
        sel(h, 'Describes', 'grading', S.grading, [['existing', 'Existing grading'], ['proposed', 'Proposed grading']], (v) => this.setFrame('grading', v))),
      h('p', { class: 'asm-how' }, F.best ? (F.stated.unit && F.stated.unit === S.unit ? 'The file states its unit. ' : '') + (F.best.crs === S.crs && F.best.unit === S.unit ? 'Found by where the drawing lands: this reading puts it on the site.' : 'You changed the reading the file suggested.') : 'No reading of unit and coordinates puts this drawing on the site. State them yourself.'),
      h('h4', {}, '3 · Check'),
      this.check && this.check.ok ? h('dl', { class: 'asm-check', 'data-assembly-check': 'ok' },
        row(h, 'Covers', `${Math.round(this.check.stats.coverageOfSite * 100)} % of the site`, this.check.stats.coverageOfSite < 0.98 ? 'the rest keeps the surface the model holds' : null),
        row(h, 'Ground', `${fmt(this.check.stats.minM)}–${fmt(this.check.stats.maxM)} m`, `mean ${fmt(this.check.stats.meanM)} m`),
        row(h, 'Against the model', `${fmt(this.check.stats.rmsVsPreviousM, 3)} m apart (RMS)`, `${fmt(this.check.stats.maxVsPreviousM)} m at most`),
        row(h, 'Built by', h('span', { title: this.check.stats.detail || '' }, this.check.stats.method === 'mesh' ? 'Reading the mesh' : 'Interpolating between contours')))   // GATE B · F10: how, on demand
        : h('p', { class: 'asm-refused', 'data-assembly-check': 'no' }, this.check ? this.check.text : ''),
      h('div', { class: 'row end' }, h('small', {}, 'Sun exposure stays as computed for the surveyed ground.'), h('span', { class: 'sp' }),
        h('button', { class: 'btn pri', 'data-assembly-commit': '', title: 'Slope, elevation and every stage after 01 then read this surface', disabled: this.built ? null : true, onclick: () => this.assemble() }, 'Assemble site model'))));
    if (couldBeSite) out.push(h('p', { class: 'asm-switch' }, h('button', { class: 'link', type: 'button', 'data-assembly-mode': 'site', title: 'Reads the closed outlines of this file as the ground, buildings and trees of a site of its own', onclick: () => this.switchTo('site') }, 'Build a new site from this drawing instead')));
    return out;
  }
}
const fmt = (v, d = 2) => Number(v).toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
const sel = (h, label, key, value, options, on) => h('label', { class: 'asm-sel' }, h('span', {}, label), h('select', { 'data-assembly-set': key, onchange: (e) => on(e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: v === value ? '' : null }, l))));
const row = (h, k, v, sub) => [h('dt', {}, k), h('dd', {}, h('b', {}, v), sub ? h('small', {}, sub) : null)];
