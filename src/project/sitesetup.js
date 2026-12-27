// R3.1 · 01 SITE SETUP, the object Inspector. One object of the Layers tree at a time (or the whole site), read three ways:
//   Geometry     what the site model holds: counts, areas, heights, the frame it is drawn in. Read only.
//   Properties   what the designer states about it. Editable; what is not stated is shown as unknown, never guessed.
//   Source       where the geometry comes from: the records of the site model (data/main-mall), with licence and date.
// A statement that would change an analysis (a building to be changed, proposed grading) does not change any computed value
// here: the analyses it outdates are NAMED as outdated, in 01 and again where they are read in 02. Nothing is recomputed that
// this build cannot recompute, and nothing is shown as if it had been.
// ONE STATEMENT IS ACTED ON: an existing tree stated as "Remove" (trees.js). It is taken out of what the model computes with:
// crown cover at once, and sun exposure on a site that has a shade base. Where it has none, sun exposure is named as outdated.

import { LAYER_EFFECT, removeAssembly } from './assembly.js';
import { siteOf } from './sites.js';
import { syncTrees, removedOf } from './trees.js';
const AREA = (g) => { if (!g) return 0; const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; let a = 0; for (const p of polys) p.forEach((r, i) => { let s = 0; for (let k = 0; k < r.length - 1; k++) s += r[k][0] * r[k + 1][1] - r[k + 1][0] * r[k][1]; a += (i ? -1 : 1) * Math.abs(s) / 2; }); return a; };
const YNU = [['yes', 'Yes'], ['no', 'No'], ['', 'Unknown']];
// the designer statements of each object: [key, label, kind, options | placeholder]
const PROPS = {
  site: [['name', 'Project name', 'text', 'e.g. Main Mall planting study'], ['client', 'Client or course', 'text', ''], ['note', 'Notes', 'note', 'What matters on this site']],
  contours: [['grading', 'Grading basis', 'seg', [['existing', 'Existing'], ['proposed', 'Proposed']]], ['note', 'Notes', 'note', 'Known cut, fill or drainage problems']],
  buildings: [['status', 'Buildings', 'seg', [['existing', 'Stay as they are'], ['change', 'Will change'], ['', 'Unknown']]], ['note', 'Notes', 'note', 'Entrances, overhangs, planned work']],
  hardscape: [['material', 'Surface', 'text', 'e.g. concrete pavers'], ['access', 'Accessible route required', 'seg', YNU], ['note', 'Notes', 'note', '']],
  softscape: [['irrigation', 'Irrigated', 'seg', YNU], ['maintenance', 'Maintenance', 'text', 'e.g. mown weekly'], ['note', 'Notes', 'note', '']],
  existingTrees: [['policy', 'Trees without a statement', 'seg', [['retain', 'Retain'], ['', 'Unknown']]], ['note', 'Notes', 'note', 'Protection, arborist advice']],
  fixedElements: [['note', 'Notes', 'note', 'What must stay reachable or visible']],
  candidatePlantable: [['soilDepth', 'Soil depth', 'text', 'unknown: no survey'], ['services', 'Services below', 'seg', YNU], ['note', 'Notes', 'note', '']],
  labels: [],
};
const NAMES = { site: 'Whole site', contours: 'Terrain', buildings: 'Buildings', hardscape: 'Paths', softscape: 'Lawns and planting', existingTrees: 'Existing trees', fixedElements: 'Fixed elements', candidatePlantable: 'Plantable areas', labels: 'Names' };
const SOURCES = { contours: ['cov-lidar-2022', 'hrdem-2016'], buildings: ['ubc-buildings', 'cov-lidar-2022'], hardscape: ['ubc-landscape'], softscape: ['ubc-landscape'], existingTrees: ['ubc-trees', 'cov-lidar-2022'], fixedElements: ['ubc-waterfeatures', 'ubc-bollards', 'ubc-entrances'], candidatePlantable: ['ubc-landscape', 'ubc-sitemap-annotated'], labels: ['ubc-buildings'] };
const TREE_STATUS = [['retain', 'Retain'], ['remove', 'Remove'], ['', 'Unknown']];
// Source: a record is read by its name, licence and date; everything else the record holds is its full record, opened on demand
const SHORT = (t) => String(t || '').replace(/\s*\([^)]*\)\s*$/, '');
const RECORD = [['title', 'Record'], ['publisher', 'Publisher'], ['version', 'Version'], ['versionDate', 'Version date'], ['accessed', 'Accessed'], ['crs', 'Coordinates'], ['epoch', 'Epoch'], ['resolutionM', 'Resolution', ' m'], ['status', 'Status'], ['redistribution', 'Redistribution'], ['notes', 'Notes']];

export function initSiteSetup(ui) { return new SiteSetup(ui); }
class SiteSetup {
  constructor(ui) { this.ui = ui; this.tab = 'geometry'; this.min = false; this.open = new Set(); this.el = ui.h('aside', { id: 'siteinsp', 'aria-label': 'Site object inspector', hidden: true }); ui.app.append(this.el); }
  get P() { return this.ui.project; }
  feats(k) { const L = this.ui.model.doc.layers[k]; return Array.isArray(L) ? L : (L && L.features) || []; }
  props(k) { const S = this.P.d.site; return S.props[k] || (S.props[k] = {}); }
  set(k, key, v) { const p = this.props(k); if (v === '' || v == null) delete p[key]; else p[key] = v; if (k === 'contours' && key === 'grading') this.P.d.site.terrain = v || 'existing'; this._stale(); this.P.touch('site'); }
  treeStatus(id) { return this.P.d.site.treeStatus[id] || ''; }
  setTreeStatus(id, v) { const T = this.P.d.site.treeStatus; if (!v) delete T[id]; else T[id] = v; this.syncTrees(); this._stale(); this.P.touch('site'); this.ui.applyAll(); }
  // The trees the project removes, taken into the site model (trees.js). Called before every redraw: cheap while nothing changed.
  // When the set of standing trees changes, the trees are drawn again and the design reads its conditions again.
  syncTrees() {
    const ui = this.ui, m = ui.model, again = () => { if (ui.scene && ui.scene.rebuildTrees) ui.scene.rebuildTrees(); if (ui.ws && ui.ws.siteChanged) ui.ws.siteChanged({ trees: m.removedKey }); };
    const changed = syncTrees(m, removedOf(this.P.d.site), () => { again(); this._stale(); ui.applyAll(); });
    if (changed) again(); return changed;
  }
  // what the removed trees did to the analyses: { removed, state, counted, ms } (state as in trees.js)
  treeEffect() { const m = this.ui.model, t = m.treeSun || { state: 'published' }; return { removed: m.removedTrees.size, state: t.state, counted: t.counted ?? null, ms: t.ms ?? null }; }
  // which analyses a statement outdates: [{ field, why }]. The values themselves are left exactly as they were computed.
  stale() {
    const S = this.P.d.site, out = [], rm = Object.values(S.treeStatus).filter((v) => v === 'remove').length, te = this.treeEffect();
    // a removed tree: crown cover is always computed again; sun exposure is outdated only where the page could not compute it again
    if (rm && te.state !== 'recomputed') out.push({ field: 'sunExposure', why: `${rm} existing tree${rm === 1 ? ' is' : 's are'} removed${te.state === 'loading' ? ' and the new analysis is being read' : ', and this site has no shade base to compute the sun again from'}` });
    if ((S.props.contours || {}).grading === 'proposed') for (const f of ['slope', 'sunExposure']) out.push({ field: f, why: 'proposed grading is stated, but no proposed terrain has been imported' });
    if ((S.props.buildings || {}).status === 'change') out.push({ field: 'sunExposure', why: 'buildings are stated to change' });
    return out;
  }
  _stale() { this.P.d.site.stale = [...new Set(this.stale().map((s) => s.field))]; }
  // a sentence for the place where an analysis is read (02 Conditions), or null when nothing outdates it
  staleNote(field) { const s = this.stale().filter((x) => !field || x.field === field); if (!s.length) return null; return `Computed for the site as recorded. Since then: ${[...new Set(s.map((x) => x.why))].join('; ')}. Not recomputed in this build; read the values as the existing condition.`; }
  // a sentence for the same place when the values WERE computed again without the removed trees, or null
  recomputedNote(field) { const te = this.treeEffect(); if (!te.removed || (field && field !== 'sunExposure' && field !== 'underCrown')) return null; const n = te.removed, trees = `${n} existing tree${n === 1 ? '' : 's'} removed in 01`; if (field === 'underCrown') return `Computed without ${trees}.`; return te.state === 'recomputed' ? `Computed again without ${trees}: same method, same grid, the crowns that still stand. Buildings-only values do not depend on a tree.` : null; }
  // the status of one tree, for the tree read that opens when a tree is clicked
  treeControls(tree) {
    const h = this.ui.h, cur = this.treeStatus(tree.id);
    return h('div', { class: 'treestat', 'data-tree-status': tree.id }, h('span', { class: 'cap2' }, 'Design status'), h('div', { class: 'seg', role: 'group', 'aria-label': 'Design status of this tree' }, TREE_STATUS.map(([v, label]) => h('button', { 'aria-pressed': String(cur === v), 'data-tree-set': v || 'unknown', onclick: () => this.setTreeStatus(tree.id, v) }, label))),
      cur === 'remove' ? h('small', { 'data-tree-effect': this.treeEffect().state }, this.treeEffect().state === 'recomputed' ? 'Removed from the design: it is no longer drawn, and sun exposure and crown cover are computed without it. The record keeps the tree; Retain puts it back.' : this.treeEffect().state === 'loading' ? 'Removed from the design: crown cover is computed without it; the sun analysis without it is being read.' : 'Removed from the design: it is no longer drawn and crown cover is computed without it. Sun exposure was computed with this tree standing and is marked as outdated: this site has no shade base to compute it again from.') : null);
  }

  // one record of the site model: name, licence and date as the row; the full record folded under it
  source(s) {
    const h = this.ui.h, lic = s.licence || s.license, date = s.date || s.retrieved || s.accessed, rec = RECORD.map(([key, label, unit]) => [label, s[key] == null || s[key] === '' ? null : String(s[key]) + (unit || '')]).filter((r) => r[1]);
    let host = null; try { host = s.url ? new URL(s.url).hostname : null; } catch { host = null; }
    return h('li', { class: 'rec', 'data-source': s.id }, h('details', { open: this.open.has(s.id) ? '' : null, ontoggle: (e) => { if (e.target.open) this.open.add(s.id); else this.open.delete(s.id); } },
      h('summary', { title: 'Full record' }, h('b', {}, SHORT(s.title || s.name || s.id)), h('small', { class: 'lic' }, lic || 'licence not stated'), date ? h('small', { class: 'when' }, date) : null),
      h('table', { class: 'kv', 'data-source-record': s.id }, rec.map(([label, v]) => h('tr', {}, h('td', {}, label), h('td', {}, v))), host ? h('tr', {}, h('td', {}, 'Published at'), h('td', {}, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, host))) : null)));
  }

  geometry(k) {
    const ui = this.ui, m = ui.model, D = m.doc, f = ui.fmt, rows = [], F = this.feats(k), sum = (a) => a.reduce((s, x) => s + x, 0), rng = (vals, d = 1, u = ' m') => { const v = vals.filter((x) => typeof x === 'number'); return v.length ? `${f(Math.min(...v), d)}–${f(Math.max(...v), d)}${u}` : null; };
    if (k === 'site') {
      const ext = m.getDesignExtent('all'), t = D.terrain.statsInContext;
      rows.push(['Site', D.site.name, D.site.extentDescription], ['Plantable area', `${f(ext.areaM2, 0)} m²`, `${this.feats('candidatePlantable').length} areas in ${D.sections.length} sections`], ['Ground', `${f(t.minM, 1)}–${f(t.maxM, 1)} m`, `mean ${f(t.meanM, 1)} m · ${D.terrain.verticalDatum}`],
        ['Objects', `${this.feats('buildings').length} buildings · ${this.feats('existingTrees').length} trees`, `${this.feats('hardscape').length} paved surfaces · ${this.feats('softscape').length} soft surfaces · ${this.feats('fixedElements').length} fixed elements`]);
    } else if (k === 'contours') { const t = D.terrain.statsInContext, g = D.terrain.grid || {};
      rows.push(['Elevation', `${f(t.minM, 2)}–${f(t.maxM, 2)} m`, `mean ${f(t.meanM, 2)} m · ${D.terrain.verticalDatum}`], ['Surface model', D.terrain.survey.label, g.cellM ? `${g.cellM} m cells` : null], ['Contours', D.terrain.contours && D.terrain.contours.intervalM ? `every ${D.terrain.contours.intervalM} m` : 'drawn from the surface model', null]);
      const A = D.terrain.assembly; if (A) { const pv = A.provenance, st = A.stats, U = { m: 'metres', cm: 'centimetres', mm: 'millimetres', ft: 'feet', in: 'inches' }, C = { local: 'site frame', 'EPSG:26910': 'UTM 10N', 'EPSG:4326': 'longitude, latitude' };
        rows.push(['Layers read', pv.layers.filter((l) => l.role === 'contours' || l.role === 'mesh').map((l) => l.name).join(', '), pv.layers.filter((l) => l.role === 'reference').length ? `reference linework: ${pv.layers.filter((l) => l.role === 'reference').map((l) => l.name).join(', ')}` : null], ['Unified from', `${C[pv.crs]} · ${U[pv.unit]}`, pv.zUnit !== pv.unit ? `heights in ${U[pv.zUnit]}` : 'to local metres, z up'], ['Covers', `${Math.round(st.coverageOfSite * 100)} % of the site`, st.coverageOfSite < 0.98 ? 'the rest keeps the surveyed surface' : null], ['Against the survey', `${f(st.rmsVsPreviousM, 3)} m apart (RMS)`, `${f(st.maxVsPreviousM, 2)} m at most`], ['Describes', pv.grading === 'proposed' ? 'Proposed grading' : 'Existing grading', null]); }
      else rows.push(['Proposed grading', 'none assembled', 'Bring contours or a mesh under Import / input to assemble another surface.']);
    } else if (k === 'buildings') rows.push(['Buildings', String(F.length), F.map((b) => b.shortName || b.name).slice(0, 6).join(', ')], ['Model height', rng(F.map((b) => b.heightM && b.heightM.value)) || '—', 'grade to roof, per building in its own read'], ['Footprints', `${f(sum(F.map((b) => b.footprintAreaM2 || AREA(b.geometry))), 0)} m²`, 'opaque in the sun analysis whether shown or not']);
    else if (k === 'hardscape' || k === 'softscape') { const types = {}; for (const x of F) { const t = x.type || x.kind || x.surfaceType || (k === 'hardscape' ? 'paving' : 'soft surface'); types[t] = (types[t] || 0) + 1; }
      rows.push([k === 'hardscape' ? 'Paved surfaces' : 'Soft surfaces', String(F.length), Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, n]) => `${n} ${t}`).join(' · ')], ['Area', `${f(sum(F.map((x) => x.areaM2 || AREA(x.geometry))), 0)} m²`, 'inside the modelled context']);
    } else if (k === 'existingTrees') { const taxa = new Set(F.map((t) => t.taxon).filter(Boolean)), T = this.P.d.site.treeStatus, n = (v) => Object.values(T).filter((x) => x === v).length;
      rows.push(['Trees on record', String(F.length), `${taxa.size} taxa · ${F.filter((t) => !t.taxon).length} without a recorded taxon`], ['Height', rng(F.map((t) => t.heightM && t.heightM.value)) || '—', 'field record or LiDAR, per tree in its own read'], ['Crown radius', rng(F.map((t) => t.crownRadiusM && t.crownRadiusM.value)) || '—', null], ['Root zones', 'unknown', 'no root survey; no protection radius is assumed'],
        ['Design status', `${n('retain')} retain · ${n('remove')} remove`, `${F.length - n('retain') - n('remove')} without a statement. Click a tree on the model to state its status.`]);
    } else if (k === 'fixedElements') { const kinds = {}; for (const x of F) kinds[x.kind || 'element'] = (kinds[x.kind || 'element'] || 0) + 1; rows.push(['Fixed elements', String(F.length), Object.entries(kinds).map(([t, n]) => `${n} ${t.replace(/([A-Z])/g, ' $1').toLowerCase()}`).join(' · ')], ['Position', 'as published', 'point records; some carry a stated position uncertainty']);
    } else if (k === 'candidatePlantable') { const ext = m.getDesignExtent('all'); rows.push(['Plantable areas', String(F.length), `${f(ext.areaM2, 0)} m² in total`], ['Rule', D.site.plantableFramework && D.site.plantableFramework.rule === 'soft-parcels' ? 'lawns and existing beds minus obstacles' : 'lawn minus obstacles', D.site.plantableFramework && D.site.plantableFramework.statement], ['Largest · smallest', `${f(Math.max(...F.map((x) => x.areaM2 || AREA(x.geometry))), 0)} · ${f(Math.min(...F.map((x) => x.areaM2 || AREA(x.geometry))), 0)} m²`, null], ['Use', 'the analysis domain of 02', 'Conditions are read on these areas whether or not a bed is drawn; beds are drawn inside them.']);
    } else rows.push(['Names', String(this.feats('buildings').length + D.sections.length), 'building and section names, display only']);
    return rows;
  }

  // A narrow window (under 1180 px): the Inspector starts as its title strip, so the model keeps the canvas; one click opens it.
  // Once the designer opens or minimises it, that choice stays. Returns true when the state changed.
  autoMin() { if (this.minUser) return false; const m = innerWidth < 1180; if (m === this.min) return false; this.min = m; return true; }
  render() {
    const ui = this.ui, S = ui.S, h = ui.h, el = this.el, on = S.step === 'site' && !ui.intro.open && S.view !== 'section' && !S.inspect && !S.sel.length && ui.app.dataset.ui !== '0' && !ui.legacyNav;
    el.hidden = !on; if (!on) { el.replaceChildren(); return; }
    const D0 = ui.model.doc, k = ui.siteObj || 'site', P = this.P, demo = P.d.entry === 'demo' || !P.d.entry, stale = this.stale(), keep = el.querySelector('.body') ? el.querySelector('.body').scrollTop : 0, was = el.dataset.key;
    this.autoMin(); el.classList.toggle('min', this.min);
    const head = h('header', {}, h('div', { class: 'ttl' }, h('h2', { 'data-site-object': k }, NAMES[k]), k === 'site' ? h('span', { class: 'st ' + (demo ? 'source' : 'user_defined') }, siteOf(ui.Q).own ? 'imported site · provisional' : demo ? (siteOf(ui.Q).space ? (D0.site.provisional ? 'site model · provisional' : 'site model') : 'Main Mall demo') : P.d.entry === 'import' ? 'assembled inputs' : 'new site') : h('button', { class: 'link', 'data-site-whole': '', onclick: () => { ui.siteObj = null; ui.applyAll(); } }, 'whole site')),
      k === 'existingTrees' || k === 'buildings' ? h('div', { class: 'sub' }, `Click a ${k === 'buildings' ? 'building' : 'tree'} on the model to read it.`) : null,
      h('button', { class: 'x', 'aria-label': this.min ? 'Open inspector' : 'Minimise inspector', 'aria-expanded': String(!this.min), 'data-site-toggle': '', onclick: () => { this.min = !this.min; this.minUser = true; ui.refresh(); requestAnimationFrame(() => ui.relayout()); } }, this.min ? '+' : '–'));
    const body = h('div', { class: 'body' });
    if (!this.min) {
      body.append(h('div', { class: 'seg tabs3', role: 'tablist', 'aria-label': 'What to read' }, [['geometry', k === 'site' ? 'Assembly' : 'Geometry'], ['properties', 'Properties'], ['source', 'Source']].map(([id, label]) => h('button', { role: 'tab', 'aria-selected': String(this.tab === id), 'aria-pressed': String(this.tab === id), 'data-site-tab': id, onclick: () => { this.tab = id; ui.refresh(); } }, label))));
      if (stale.length) body.append(h('p', { class: 'note warn', 'data-site-stale': '' }, `Outdated by your statements: ${[...new Set(stale.map((s) => ({ sunExposure: 'sun exposure', underCrown: 'canopy coverage', slope: 'slope' }[s.field] || s.field)))].join(', ')}. ${[...new Set(stale.map((s) => s.why))].join('; ')}. The values are kept as computed for the recorded site and are marked where they are read.`));
      if (this.tab === 'geometry') {
        const t = h('table', { class: 'kv', 'data-site-geometry': k }); for (const [label, value, note] of this.geometry(k)) t.append(h('tr', {}, h('td', {}, label), h('td', {}, h('div', { class: 'v' }, h('span', { class: value === '—' || value === 'unknown' ? 'null' : '' }, value)), note ? h('small', {}, note) : null)));
        const eff = LAYER_EFFECT[k], asm = ui.model.doc.terrain.assembly, lost = ui.model.assemblyState && ui.model.assemblyState.missing;
        if (eff) body.append(h('p', { class: 'effect', 'data-site-effect': k }, h('b', {}, 'For planting · ' + eff[0]), h('span', {}, eff[1])));
        body.append(t);
        if (k === 'site') { const own = !!siteOf(ui.Q).own, src = (key) => (key === 'contours' && (asm || own) ? ui.model.doc.terrain.survey.label : own ? `Your drawing (${siteOf(ui.Q).file})` : ((ui.model.doc.sources.find((x) => x.id === (SOURCES[key] || [])[0]) || {}).title || 'site record').split(/[,(·]/)[0].trim()), stat = (key) => (key === 'contours' && asm ? ['user_defined', 'assembled'] : own && key === 'candidatePlantable' ? ['calculated', 'computed'] : own && key === 'contours' && /^No terrain/.test(ui.model.doc.terrain.survey.label) ? ['estimated', 'level'] : own ? ['user_defined', 'as drawn'] : (stale.some((x) => x.field === 'slope' && key === 'contours') || (key === 'existingTrees' && ui.model.removedTrees.size > 0)) ? ['estimated', 'changed'] : ['source', 'recorded']);
          // FINAL REFINEMENT: Layers (left) switches what is drawn; this list says what each part of the model is made of. One line a part:
          // what it gives the planting, and whether it is the record, assembled by the designer, or changed by a statement. A click reads the part.
          body.append(h('h3', {}, 'What the model is made of'), h('ul', { class: 'asmlist', 'data-site-assembly': '' }, Object.keys(LAYER_EFFECT).map((key) => { const [cls, word] = stat(key); return h('li', {}, h('button', { class: 'asmrow one', 'data-assembly-layer': key, title: `${src(key)} · ${LAYER_EFFECT[key][1]}`, onclick: () => { ui.siteObj = key; ui.applyAll(); } }, h('b', {}, NAMES[key]), h('small', { class: 'for' }, LAYER_EFFECT[key][0]), h('span', { class: 'st ' + cls }, word))); })));
          // a site model that states what it does not know (tools/site: site.toVerify): read here, with the model, not in a document elsewhere
          const tv = D0.site.toVerify || []; if (tv.length) body.append(h('h3', {}, 'To verify on site', h('small', {}, String(tv.length))), h('ul', { class: 'asmlist verify', 'data-site-verify': '' }, tv.map((v) => h('li', {}, h('div', { class: 'asmrow one', title: v.why }, h('b', {}, v.what), h('small', { class: 'for' }, v.why), h('span', { class: 'st ' + (/unknown/.test(v.state) ? 'unknown' : /provisional/.test(v.state) ? 'estimated' : 'source') }, v.state))))));
          if (ui.model.ownSiteMissing) body.append(h('p', { class: 'note warn', 'data-ownsite-lost': '' }, `The site this project imported (${ui.model.ownSiteMissing.name}) is no longer kept in this browser, so the Main Mall model is shown. Build it again from the drawing under Import a site.`));
          if (lost) body.append(h('p', { class: 'note warn', 'data-assembly-lost': '' }, 'The terrain this project assembled is no longer kept in this browser, so the surveyed surface is shown. Assemble it again under Import / input.')); }
        if (k === 'contours' && asm) body.append(h('div', { class: 'acts wrap' }, h('button', { class: 'link', 'data-assembly-remove': '', title: 'Removes the assembled terrain from this project. The page opens again on the surveyed surface.', onclick: () => removeAssembly(ui) }, 'Use the surveyed surface again')));
        if (k === 'existingTrees') { const T = Object.entries(P.d.site.treeStatus); if (T.length) body.append(h('h3', {}, 'Stated trees', h('small', {}, String(T.length))), h('ul', { class: 'statlist', 'data-tree-list': '' }, T.map(([id, v]) => { const o = ui.model.byId.get(id); return h('li', {}, h('button', { class: 'link', onclick: () => { S.inspect = { id }; ui.applyAll(); } }, (o && (o.commonName || o.taxon)) || id), h('span', { class: 'st ' + (v === 'remove' ? 'user_defined' : 'source') }, v), h('button', { class: 'x', 'aria-label': 'Clear the statement', onclick: () => this.setTreeStatus(id, '') }, '×')); }))); }
      } else if (this.tab === 'properties') {
        const defs = PROPS[k] || [], p = this.props(k), form = h('div', { class: 'propform', 'data-site-props': k });
        if (!defs.length) form.append(h('p', { class: 'note' }, 'Nothing to state for this layer.'));
        for (const [key, label, kind, opt] of defs) {
          const cur = p[key] ?? (k === 'contours' && key === 'grading' ? 'existing' : '');
          if (kind === 'seg') form.append(h('div', { class: 'prow' }, h('span', { class: 'pl' }, label), h('div', { class: 'seg', role: 'group', 'aria-label': label }, opt.map(([v, l]) => h('button', { 'aria-pressed': String(cur === v), 'data-prop': key, 'data-value': v || 'unknown', onclick: () => this.set(k, key, v) }, l)))));
          else if (kind === 'note') form.append(h('label', { class: 'prow col' }, h('span', { class: 'pl' }, label), h('textarea', { rows: 2, 'data-prop': key, placeholder: opt || '', onchange: (e) => this.set(k, key, e.target.value.trim()) }, cur)));
          else form.append(h('label', { class: 'prow col' }, h('span', { class: 'pl' }, label, cur ? null : h('span', { class: 'st unknown' }, 'unknown')), h('input', { type: 'text', value: cur, 'data-prop': key, placeholder: opt || '', onchange: (e) => this.set(k, key, e.target.value.trim()) })));
        }
        if (k === 'contours' && (p.grading === 'proposed')) form.append(h('p', { class: 'note warn' }, 'No proposed surface is in the project. Slope and sun exposure stay those of the existing ground and are marked as outdated.'));
        body.append(form);
      } else {
        const ids = k === 'site' || siteOf(ui.Q).own ? ui.model.doc.sources.map((s) => s.id) : SOURCES[k] || [], list = h('ul', { class: 'srclist', 'data-site-sources': k });
        for (const id of ids) { const s = ui.model.doc.sources.find((x) => x.id === id); if (s) list.append(this.source(s)); }
        body.append(h('h3', {}, 'Records', h('small', {}, String(list.children.length))), list);
        if (k === 'site') { const G = ui.model.doc.georef; body.append(h('table', { class: 'kv', 'data-site-frame': '' }, h('tr', {}, h('td', {}, 'Drawing frame'), h('td', {}, h('div', { class: 'v' }, G.frameId), h('small', {}, G.projectedCrs ? `Local metres (x east, y north). Projected reference ${G.projectedCrs}; coordinates here are local XY, not longitude and latitude.` : `Local metres: ${G.frameNote || 'the frame of the drawing'}.`))))); }
        if (k === 'contours') body.append(h('details', { class: 'srcmore', 'data-source-method': '', open: this.open.has('method') ? '' : null, ontoggle: (e) => { if (e.target.open) this.open.add('method'); else this.open.delete('method'); } }, h('summary', {}, 'Survey method'), h('p', { class: 'note' }, ui.model.doc.terrain.evidence.method)));
        const att = P.attachmentsOf('drawing', 'site-photo'); if (att.length) body.append(h('h3', {}, 'Attached by the designer', h('small', {}, String(att.length))), h('ul', { class: 'srclist' }, att.map((a) => h('li', {}, h('b', {}, a.name), h('small', {}, a.kind === 'drawing' ? 'drawing or model file · staged: kept as a reference, not read by this build' : 'site photo · kept with the project in this browser')))));
        if (siteOf(ui.Q).own) body.append(h('p', { class: 'note', 'data-ownsite-source': '' }, `This site was built in this browser from ${siteOf(ui.Q).file}. The drawing and the site stay here; nothing was sent anywhere.`));
        else body.append(h('p', { class: 'note' }, h('a', { href: siteOf(ui.Q).space ? siteOf(ui.Q).sources : 'https://github.com/kaiyankay/planting-intelligence/blob/main/docs/main-mall/SOURCE_MANIFEST.md', target: '_blank', rel: 'noopener' }, 'Source manifest'), ' lists every record with its checksum and licence.'));
      }
    }
    // the next step stays in sight under whatever is read above it
    const foot = this.min ? null : h('footer', { class: 'acts' }, h('button', { class: 'btn', 'data-site-input': '', onclick: () => ui.intro.siteInput() }, 'Import / input'), (ui.topEl && !ui.topEl.hidden) ? null : h('button', { class: 'btn pri', 'data-site-next': '', onclick: () => ui.setStage('spatial') }, 'Spatial Planning →'));
    el.replaceChildren(...[head, body, foot].filter(Boolean)); el.dataset.key = k + '|' + this.tab; body.scrollTop = was === el.dataset.key ? keep : 0;
  }
}
