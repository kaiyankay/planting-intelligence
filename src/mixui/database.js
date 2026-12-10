// Phase 03 · THE PLANT DATABASE, shared by the Plants entry, Customize (add / replace a member) and Composition (a plant
// for one open position). One overlay over the workspace; opening it changes nothing underneath, closing returns to it.
//
// The page is the confirmed one (Phase03_Dynamic_Database_Refined.html): a wide attribute table with the product's own plant
// drawing and a fixed name column, views General / Habitat / Light / Spatial / Custom, one Filter panel, Related highlights,
// a pager, Plant knowledge at the side (closed until asked for), the selection tray and the footer action. Its sample plants,
// demo light values and demo links are NOT here. What is shown comes from:
//   the plants and their attributes   the knowledge store (src/mix/store.js) read through plantFacts (src/mix/facts.js)
//   a value's evidence                the claims that value was read from and their sources
//   site compatibility                the plant's comparable records against the ground of the design scope (src/mix/niche.js)
//   related highlights                recorded relations, recorded recipes, and the designer's own saved mixes. Nothing else.
//   All plants | Related              the same query as a view of the table: the plants of the whole library that are on record
//                                     together with the plants in hand, each with its connection (what, with whom, which source)
//   Must include / Exclude            the project (project.d.plantUse);   Favorite and saved views: this browser (PREFS_KEY)
//   observations                      the designer's own records in the knowledge store (read here, written in Customize)
// A value that is not on record is shown as "—": unknown, never zero and never "unsuitable".
//
//   openDatabase(mx, opts) -> { close(), state(), el }          (see the task contract in mixui.js: openDb)
import { storageFor } from '../project/space.js';
import { plantFacts, regionalEvidence, factField, nicheRules, coverage, operational, NICHE_FIELDS, FIELD_LABEL, LIGHT_CLASSES, MONTHS } from '../mix/index.js';
import { evalFragment } from '../mix/niche.js';
import { FORM_GROUP, GROUP_WORD } from '../mix/assist.js';
import { layerOf, LAYER_WORD } from '../place/geometry.js';
import { specimen, sceneModel, formOf, FORMS } from './forms.js';
import { nameLinesHtml, commonOf, normName, plantRef, refFigureHtml, commonBasisText } from '../mix/plantref.js';

export const PREFS_KEY = 'planting-intelligence.db.prefs.v1';
// Site compatibility, read fragment by fragment (FINAL REFINEMENT, audit C1 / C2). Four kinds of ground are kept apart and never
// folded into one another: where every compared need is known to fit, where the plant fits what is known and the rest of the
// comparison is not known, where it is known not to fit, and where nothing is known. Unknown is neither a fit nor a conflict.
//   conflict   known not to fit more than half of the ground (the same line the Knowledge Assist draws); a hard reading
//   partial    fits somewhere, known not to fit somewhere else: the bar and the beds say where
//   match      every compared need is known to fit, nowhere known not to
//   known      fits what the site knows (for example light); something the comparison needs is not known there
//   unknown    nothing to compare, or nothing known where it could fit. A small known mismatch is said, not turned into a conflict.
export const FIT_RULE = { most: 0.5, eps: 0.005 };

const FIELDS = { form: 'Form', height: 'Height (m)', spread: 'Spread (m)', light: 'Light', moisture: 'Moisture', soil: 'Soil', fit: 'Site compatibility', flowering: 'Flowering', colour: 'Flower colour', evergreen: 'Evergreen', origin: 'Origin', regional: 'Regional record', status: 'Record status', favorite: 'Favorite', project: 'Project use', notes: 'My observations' };
// the site reading stands next to the name in every view, so the plant and what the ground says of it are compared in one glance (1024 too)
const DEFAULTS = { General: ['fit', 'form', 'height', 'spread', 'flowering', 'favorite', 'project'], Habitat: ['fit', 'light', 'moisture', 'soil', 'origin', 'regional', 'favorite', 'project'], Light: ['fit', 'light', 'form', 'height', 'favorite', 'project'], Spatial: ['fit', 'form', 'height', 'spread', 'favorite', 'project'], Custom: ['form', 'height', 'light', 'favorite', 'project'] };
const VIEWS = Object.keys(DEFAULTS), RESERVED = [...VIEWS, '__proto__', 'constructor', 'prototype'];
const SCHEME_VIEW = { habitat: 'Habitat', light: 'Light', phase02: 'Light', spatial: 'Spatial', custom: 'Custom' };
const AXIS_FIELD = [[/^sun|^underCrown/, 'light'], [/^soilMoisture/, 'moisture'], [/^soil/, 'soil'], [/^proximity/, 'spread']];
const FILTER_GROUPS = [
  { key: 'form', title: 'Growth form', items: FORMS.map((f) => [f, f]) },
  { key: 'fit', title: 'Site compatibility', items: [['match', 'Match'], ['known', 'Fits what is known'], ['partial', 'Fits in part'], ['conflict', 'Conflict'], ['unknown', 'Not assessed']] },
  { key: 'pref', title: 'Designer preference', items: [['fav', 'Favorites'], ['required', 'Must include'], ['excluded', 'Excluded']] }];
const USE_WORD = { available: 'Available', required: 'Must include', excluded: 'Exclude' };
const LIGHT_WORD = { full_sun: 'full sun', part_shade: 'part shade', shade: 'shade', filtered_shade: 'filtered shade', deep_shade: 'deep shade' };
const WATER_ORDER = ['dry', 'average', 'moist', 'wet', 'wide_range'];
const LEVEL_WORD = { selection: 'Recommended here', inventory: 'Planted here', description: 'Described here', user_record: 'Your record', origin_only: 'Origin only', sightings: 'Sightings only', mention_only: 'Mentioned only' };
const LEVEL_RANK = ['selection', 'inventory', 'description', 'user_record', 'origin_only', 'sightings', 'mention_only', 'none'];
const STATUS_WORD = { established: 'Established', candidate: 'Candidate', placeholder: 'Placeholder', provisional: 'Your record' };
const CONN_WORD = { relation: 'Recorded plant relationship', recipe: 'Recorded planting recipe', own: 'Your saved mix or own record' }, CONN_SHORT = { relation: 'Relationship', recipe: 'Recipe', own: 'Yours' };
const REL_WORD = { companion: 'companion', co_listed: 'listed together', layered_under: 'layered under', competes: 'competes' };
const EVIDENCE_WORD = { verified: 'verified', documented: 'documented', unverified: 'not verified', unreviewed: 'not reviewed', user_reported: 'your own statement', user_cited_unverified: 'your citation, not verified', user_accepted_unverified: 'accepted by you, not verified', 'name-match lead': 'a name-match lead' };
const SEASON_AT = { winter: 1, spring: 4, summer: 7, fall: 10 };
const DONE = { select: 'Customize selected', add: 'Add to community', replace: 'Replace', position: 'Use at this position' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[x]));
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const fmt = (v) => String(Math.abs(v) >= 1 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);
const rangeText = (r) => (!r ? '—' : r.min === r.max ? fmt(r.min) : `${fmt(r.min)}–${fmt(r.max)}`);
const words = (v) => String(v).replace(/_/g, ' ');
const clip = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const pc = (v) => (v > FIT_RULE.eps ? Math.max(1, Math.round(v * 100)) : 0);
const monthsText = (ms) => { const out = []; let a = null, b = null; for (const m of [...ms].sort((x, y) => x - y)) { if (b !== null && m === b + 1) { b = m; continue; } if (a !== null) out.push([a, b]); a = b = m; } if (a !== null) out.push([a, b]); return out.map(([x, y]) => (x === y ? MONTHS[x - 1] : `${MONTHS[x - 1]}–${MONTHS[y - 1]}`)).join(', '); };
const NO_FORM = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="Growth form not on record"><path d="M14 91H86" stroke="#c7cec0" stroke-width=".8" fill="none"/><path d="M50 91V58" stroke="#b9c1b3" stroke-width=".9" stroke-dasharray="2 3" fill="none"/></svg>';

let OPEN = null;

// The one door. mx = the MixUI instance. A second opening replaces the first (which ends as cancelled).
export function openDatabase(mx, opts = {}) {
  if (!mx || !mx.ui || !mx.ui.app || !mx.engine || !mx.s) throw new Error('The plant database needs the Planting Strategy workspace to be ready.');
  if (OPEN) OPEN.finish('replaced');
  const db = new PlantDb(mx, opts || {}); OPEN = db;
  return { close: () => db.finish('closed'), back: () => db.finish('back'), state: () => db.state(), el: db.el };
}

class PlantDb {
  constructor(mx, o) {
    this.mx = mx; this.o = o; this.st = mx.store; this.mode = Object.hasOwn(DONE, o.mode) ? o.mode : 'select'; this.single = o.single ?? (this.mode === 'replace' || this.mode === 'position');
    const cx = this.cx = o.context || {}, s = mx.s, pid = (id) => this.st.plantId(id) || id; this.pos = cx.position || null;
    this.mix = cx.mixId ? s.mix(cx.mixId) : null; this.member = this.mix && cx.memberId ? this.mix.members.find((x) => x.id === cx.memberId) || null : null;
    this.have = new Set((cx.have || (this.mix ? this.mix.members.map((x) => x.plantId) : [])).map(pid));
    this.near = new Set(((this.pos && this.pos.neighbours) || []).map(pid));
    this.refId = this.mode === 'replace' && this.member ? pid(this.member.plantId) : this.pos && this.pos.insteadOf ? pid(this.pos.insteadOf) : null;
    this.roomM = this.pos && isNum(this.pos.roomM) && this.pos.roomM > 0 ? this.pos.roomM : null;
    this.scope = cx.scope || (this.pos && this.pos.bedId ? { kind: 'bed', bedId: this.pos.bedId } : this.mix && this.mix.scope ? this.mix.scope : s.scope);
    this.contextual = this.mode === 'replace' || this.mode === 'position';
    // what a reopening in this session comes back to; the selection is not part of it
    const S = this.S = mx._db || (mx._db = {}); S.q = S.q || ''; S.filters = S.filters || { form: [], fit: [], pref: [] }; S.sort = S.sort || { key: 'name', dir: 1 }; S.size = S.size || 25; S.page = S.page || 1; S.hints = S.hints !== false; S.custom = S.custom || { cols: DEFAULTS.Custom.slice(), sort: { key: 'name', dir: 1 }, name: 'My view' };
    this.V = this.contextual ? { q: '', filters: { form: [], fit: [], pref: [] } } : S;   // a replacement or an open position starts unfiltered and leaves the session's search alone
    this.onlySel = false; this.sort = this.contextual ? { key: 'rel', dir: 1 } : S.sort; this.page = this.contextual ? 1 : S.page;
    this.prefs = this.loadPrefs(); this.fav = new Set(this.prefs.fav);
    if (!S.viewBy) { S.view = this.inherited(); S.cols = this.defaultCols(S.view); }
    if (S.view && !Object.hasOwn(DEFAULTS, S.view) && !Object.hasOwn(this.prefs.views, S.view)) { S.view = this.inherited(); S.cols = this.defaultCols(S.view); S.viewBy = null; }
    // FINAL IMPLEMENTATION (U04): where the Database was opened from is named on its Back, and what was chosen here is kept for the
    // next opening from the same place until it is used (the footer action) or discarded (Discard). Nothing is chosen behind the designer.
    const ui = mx.ui, open = s.openMixId ? s.mix(s.openMixId) : null;
    this.backTo = o.backLabel || (ui.S.step === 'compose' || this.mode === 'position' ? 'Planting Layout' : this.mix ? this.mix.name : mx.view === 'board' ? 'Discover' : mx.view === 'focus' ? (open ? open.name : 'Customize') : mx.view === 'palette' ? 'My Palette' : 'Intention');
    this.keepKey = [this.mode, this.mix ? this.mix.id : '', this.member ? this.member.id : '', this.pos ? JSON.stringify([this.pos.bedId || '', this.pos.insteadOf || '']) : '', o.title || ''].join('|'); S.kept = S.kept || {};
    this.rows(); const kept = !(o.preselect || []).length && S.kept[this.keepKey] ? S.kept[this.keepKey] : null; this.restored = !!(kept && kept.length);
    this.sel = new Set((kept || o.preselect || []).map(pid).filter((id) => this.byId.has(id) && this.canSelect(id))); if (this.single && this.sel.size > 1) this.sel = new Set([[...this.sel][0]]);
    this.active = null; this.evidence = null; this.tray = false; this.filterOpen = false; this.dlg = null; this.draft = null; this.dragging = null; this.done = false;
    this.relScope = 'all'; this.relKeep = new Set(); this._allAt = null; this._top = null;
    this.build();
  }

  // ---------------------------------------------------------------- the designer's own, outside the knowledge store
  storage() { return storageFor(this.mx.ui.Q); }
  loadPrefs() { const mem = this.S.mem || (this.S.mem = { fav: [], views: {} }), ls = this.storage(); if (!ls) return mem;
    try { const j = JSON.parse(ls.getItem(PREFS_KEY) || '{}') || {}; return { fav: Array.isArray(j.fav) ? j.fav.filter((x) => typeof x === 'string') : [], views: j.views && typeof j.views === 'object' && !Array.isArray(j.views) ? j.views : {} }; } catch { return mem; } }
  savePrefs() { this.prefs.fav = [...this.fav]; this.S.mem = this.prefs; const ls = this.storage(); if (ls) try { ls.setItem(PREFS_KEY, JSON.stringify({ fav: this.prefs.fav, views: this.prefs.views })); } catch { /* storage full or blocked: kept for the session */ } }
  get project() { const P = this.mx.ui.project; return P && P.d ? P : null; }
  useMap() { const P = this.project; return P ? P.d.plantUse || {} : this.S.use || (this.S.use = {}); }
  useOf(id) { const v = this.useMap()[id]; return v === 'required' || v === 'excluded' ? v : 'available'; }
  setUse(id, v) { const P = this.project; let m = this.useMap(); if (P && !P.d.plantUse) m = P.d.plantUse = {}; if (v === 'required' || v === 'excluded') m[id] = v; else delete m[id]; if (P) P.touch('plantUse'); }
  usedAs(v) { return Object.entries(this.useMap()).filter(([id, u]) => u === v && this.byId.has(id)).map(([id]) => id); }

  // ---------------------------------------------------------------- the records: one row per plant of the knowledge store
  rows() {
    const S = this.S, st = this.st, rev = st.revision; if (S.rows && S.rows.rev === rev) { this.byId = S.rows.byId; return S.rows.list; }
    const region = this.mx.engine.region, base = new Map(); try { for (const r of this.mx.facts()) base.set(r.id, r); } catch { /* the finder's cache is a convenience */ }
    const range = (v) => (v && isNum(v.min) && isNum(v.max) ? { min: v.min, max: v.max } : null), list = [];
    for (const p of st.plants()) {
      let F = null, ev = null, op = null; try { F = plantFacts(st, p.id, region); ev = F ? regionalEvidence(F) : null; op = F ? operational(F) : null; } catch { F = null; }
      const H = range(F && F.heightM), W = range(F && F.spreadM), b = base.get(p.id), common = commonOf(p) || null, mid = H ? (H.min + H.max) / 2 : null;
      const opts = op && op.sizeOptions && op.sizeOptions.radiusM ? op.sizeOptions.radiusM.map((x) => x.radiusM * 2).filter((v) => isNum(v) && v > 0) : [];
      list.push({ id: p.id, p, F, title: p.name, common,
        form: p.growthForm ? (b && b.f) || formOf({ growthForm: p.growthForm, heightM: mid }) : null, group: FORM_GROUP[p.growthForm] || null, layer: layerOf({ growthForm: p.growthForm, heightM: mid }), H, W, mid,
        spreadOp: op && isNum(op.radiusM) ? op.radiusM * 2 : null, spreadOpts: opts, light: (F && F.light) || [], water: (F && F.water) || [], soil: (F && F.soil) || [], ph: range(F && F.phRange), months: (F && F.floweringMonths) || [], seasons: (F && F.floweringSeasons) || [], colours: (F && F.flowerColours) || [],
        evergreen: F && typeof F.evergreen === 'boolean' ? F.evergreen : null, origin: p.originStatus || null, level: ev ? ev.level : 'none', regional: !!(ev && ev.supports), ev, status: p.status || null, obs: st.observations(p.id).length,
        hay: normName([p.name, p.scientificName, p.cultivar, ...(p.commonNames || []), ...(p.aliases || []), p.family, p.growthForm].filter(Boolean).join(' | ')) });
    }
    for (const r of list) r.hay += r.form ? ' | ' + r.form.toLowerCase() : '';
    S.rows = { rev, list, byId: new Map(list.map((r) => [r.id, r])), thumbs: new Map() }; S.relIdx = null; this.byId = S.rows.byId; return list;
  }
  row(id) { this.rows(); return this.byId.get(id) || null; }
  thumb(r) { const T = this.S.rows.thumbs; let s = T.get(r.id); if (s === undefined) { try { s = r.form ? specimen(sceneModel([{ id: r.id, plantId: r.id, name: r.p.name, growthForm: r.p.growthForm, heightM: r.mid, flowerColours: r.colours, share: 1 }]).ps[0]) : NO_FORM; } catch { s = NO_FORM; } T.set(r.id, s); } return s; }

  thumbNode(r) { const N = this.S.rows.nodes || (this.S.rows.nodes = new Map()); let n = N.get(r.id); if (!n) { const t = document.createElement('template'); t.innerHTML = this.thumb(r); n = t.content.firstElementChild; N.set(r.id, n); } return n.cloneNode(true); }
  // ---------------------------------------------------------------- the ground of the scope, and a plant against it
  get ctx() { try { return this.mx.s.context(this.scope); } catch { return null; } }
  inherited() { const c = this.ctx, P = c && c.ok && c.priorities && c.priorities[0]; return (P && SCHEME_VIEW[P.scheme]) || 'General'; }
  priority() { const c = this.ctx, L = c && c.ok ? c.priorities || [] : []; return { first: L[0] || null, n: L.length }; }
  defaultCols(view) { if (view !== 'Custom') return (DEFAULTS[view] || DEFAULTS.General).slice();
    const P = this.priority().first, ax = P && P.scheme === 'custom' ? P.axes || [] : [], cols = []; for (const a of ax) { const hit = AXIS_FIELD.find(([re]) => re.test(a.field)); if (hit && !cols.includes(hit[1])) cols.push(hit[1]); }
    return cols.length ? [...cols, ...['fit', 'favorite', 'project'].filter((k) => !cols.includes(k))] : DEFAULTS.Custom.slice(); }
  fit(r) { const S = this.S, c = this.ctx, key = this.st.revision + '|' + (c && c.ok ? c.key : 'none'); if (!S.fit || S.fit.key !== key) S.fit = { key, map: new Map() }; let f = S.fit.map.get(r.id); if (!f) { f = this.readFit(r, c); S.fit.map.set(r.id, f); } return f; }
  readFit(r, c) {
    const NA = (why, reason) => ({ key: 'unknown', label: 'Not assessed', why, reason, sup: 0, no: 0, unk: 0, lines: [], refs: [] });
    if (!c || !c.ok) return NA(c && c.empty ? 'No planting bed has been drawn yet, so there is no ground to compare with.' : 'This scope has no ground to compare with.', 'no_ground');
    let rules = []; try { rules = r.F ? nicheRules(r.F) : []; } catch { rules = []; }
    if (!rules.length) return NA('No light or soil-moisture record of this plant can be compared with the ground. Not assessed is not unsuitable.', 'no_record');
    const cov = coverage(rules, c, { byBed: false, byClass: false }), t = cov.areaM2 || 1, e = FIT_RULE.eps;
    const tot = { sup: 0, part: 0, no: 0, unk: 0 }, per = new Map(), knownBy = new Set();
    for (const f of c.fragments) { const ev = evalFragment(rules, f.conditions); let k = ev.combined === 'supported' ? 'sup' : ev.combined === 'not_supported' ? 'no' : 'unk';
      if (k === 'unk') { const ok = NICHE_FIELDS.filter((x) => ev[x] === 'supported'); if (ok.length) { k = 'part'; ok.forEach((x) => knownBy.add(x)); } }
      tot[k] += f.areaM2; const b = per.get(f.bedId) || per.set(f.bedId, { bedId: f.bedId, sup: 0, part: 0, no: 0, unk: 0, area: 0 }).get(f.bedId); b[k] += f.areaM2; b.area += f.areaM2; }
    const sup = tot.sup / t, part = tot.part / t, no = tot.no / t, unk = tot.unk / t, fits = sup + part;
    const say = (rule) => (rule.check === 'light' ? (rule.from || []).map((k) => LIGHT_WORD[k] || words(k)) : (rule.from || []).map(words)).join(', ');
    const lines = NICHE_FIELDS.filter((k) => cov.fields[k].applies).map((k) => { const f = cov.fields[k], rule = rules.find((x) => x.check === k), a = f.area; return { label: FIELD_LABEL[k], record: rule ? say(rule) : null, sup: a.supported / t, no: a.notSupported / t, unk: a.unknown / t, because: Object.keys(f.unknownBecause || {}) }; });
    const bedName = (id) => { try { return (this.mx.s.out.beds.find((b) => b.bedId === id) || {}).name || id; } catch { return id; } }, prOf = (id) => ((c.priorities || []).find((p) => (p.bedIds || []).includes(id)) || {}).schemeLabel || null;
    const beds = [...per.values()].map((b) => ({ bedId: b.bedId, name: bedName(b.bedId), priority: prOf(b.bedId), areaM2: b.area, sup: b.sup / (b.area || 1), part: b.part / (b.area || 1), no: b.no / (b.area || 1), unk: b.unk / (b.area || 1) })).sort((x, y) => (y.sup + y.part) - (x.sup + x.part) || x.no - y.no);
    const ground = `${c.label || 'this scope'} (${fmt(Math.round(c.areaM2 * 10) / 10)} m²)`, by = [...knownBy].map((k) => FIELD_LABEL[k].toLowerCase()).join(' and '), open = lines.filter((l) => l.unk > e).map((l) => l.label.toLowerCase()).join(' and ');
    const shares = [sup > e ? `known to fit ${pc(sup)} %` : null, part > e ? `fits by ${by} ${pc(part)} % (${open || 'the rest'} not known there)` : null, `known not to fit ${pc(no)} %`, `nothing known ${pc(unk)} %`].filter(Boolean).join(' · '), refs = [...new Set(rules.flatMap((x) => x.claimRefs || []))];
    const out = { sup, part, fits, no, unk, lines, refs, ground, beds, failing: cov.failing.map((k) => FIELD_LABEL[k]) }, Shares = shares.charAt(0).toUpperCase() + shares.slice(1), where = beds.length > 1 && no > e ? ` Mostly on ${[...beds].sort((x, y) => y.no - x.no).filter((b) => b.no > e).slice(0, 2).map((b) => b.name).join(' and ')}.` : '';
    if (no > FIT_RULE.most) return { ...out, key: 'conflict', label: `Conflict · ${pc(no)} %`, why: `Known not to fit ${pc(no)} % of ${ground}${out.failing.length ? ' by ' + out.failing.join(' and ').toLowerCase() : ''}.${where} ${Shares}.` };
    if (fits > e && no > e) return { ...out, key: 'partial', label: `Fits ${pc(fits)} % · not ${pc(no)} %`, why: `On ${ground} it fits in part.${where} ${Shares}.` };
    if (sup > e && part <= e) return { ...out, key: 'match', label: unk > e ? `Match · ${pc(sup)} %` : 'Match', why: `On ${ground}: ${shares}.` };
    if (fits > e) return { ...out, key: 'known', label: sup > e ? `Fits · ${open || 'part'} not known` : `Fits by ${by}`, why: `On ${ground} it fits what is known${open ? `; ${open} is not known on part of the ground, so that part is not confirmed` : ''}. ${Shares}.` };
    return { ...out, key: 'unknown', label: no > e ? `Not known · not on ${pc(no)} %` : 'Not assessed', reason: 'site_unknown', why: `The plant has a record, but what the comparison needs is not known on most of ${ground}. Not known is not unsuitable.${where} ${Shares}.` };
  }
  // the opening of one position against the spread the engine would plant it at (the midpoint of the recorded range)
  opening(r) { if (!this.roomM) return null; const W = 2 * this.roomM, wide = (v) => ({ k: 'wide', rank: 3, label: `too wide for the opening (${fmt(v)} m)` }), fits = { k: 'fits', rank: 0, label: 'fits the opening' };
    if (r.spreadOp !== null) return r.spreadOp <= W + 1e-9 ? fits : wide(r.spreadOp);
    if (r.spreadOpts.length) { const lo = Math.min(...r.spreadOpts), hi = Math.max(...r.spreadOpts); return hi <= W + 1e-9 ? fits : lo > W ? wide(lo) : { k: 'apart', rank: 1, label: `sources differ (${fmt(lo)}–${fmt(hi)} m)` }; }
    return { k: 'none', rank: 2, label: 'spread not on record' }; }
  // relevant first, nothing hidden: a known site conflict last (as the Knowledge Assist orders) · same form group or layer ·
  // fits the opening · Match before Not assessed · a regional record · the name
  sameKind(r) { const ref = this.refId ? this.row(this.refId) : null; if (this.pos && this.pos.layer) return r.layer === this.pos.layer; if (ref && ref.group) return r.group === ref.group; return true; }
  relKey(r) { if (!r._rel || r._rel.at !== this._relAt) { const o = this.opening(r), f = this.fit(r).key; r._rel = { at: this._relAt, k: [f === 'conflict' ? 1 : 0, this.sameKind(r) ? 0 : 1, o ? o.rank : 0, f === 'match' || f === 'known' ? 0 : f === 'partial' ? 0.5 : 1, r.regional ? 0 : 1] }; } return r._rel.k; }

  // ---------------------------------------------------------------- related highlights: recorded relations, recorded recipes, own palette
  anchors() { return new Set([...this.sel, ...this.have, ...this.near]); }
  related() {
    const st = this.st, s = this.mx.s, A = this.anchors(), pal = (s.palette || []).map((id) => s.mix(id)).filter(Boolean), key = [...A].sort().join('|') + '#' + st.revision + '#' + pal.map((m) => m.id + '@' + m.revision).join(',');
    if (this._related && this._related.key === key) return this._related.map;
    const pid = (id) => st.plantId(id) || id; let I = this.S.relIdx;
    if (!I || I.rev !== st.revision) { I = this.S.relIdx = { rev: st.revision, rel: new Map(), rec: new Map() }; const put = (m, k, v) => (m.get(k) || m.set(k, []).get(k)).push(v);
      for (const r of st.relationsAmong(st.plants().map((p) => p.id))) { put(I.rel, r.a, r); put(I.rel, r.b, r); }
      for (const rc of st.recipes) for (const id of new Set((rc.members || []).map((m) => pid(m.plantId)))) put(I.rec, id, rc); }
    const map = new Map(), seen = new Set(), add = (id, a, reason) => { if (id === a || A.has(id) || !this.byId.has(id)) return; const k = `${id}|${a}|${reason.kind}|${reason.ref}`; if (seen.has(k)) return; seen.add(k); (map.get(id) || map.set(id, []).get(id)).push({ ...reason, with: a }); };
    const src = (ids) => ids.filter(Boolean).map((id) => (st.source(id) || {}).title || (id === 'me' ? 'your own record' : id));
    for (const a of A) {
      for (const r of I.rel.get(a) || []) add(r.a === a ? r.b : r.a, a, { kind: 'relation', ref: r.id, type: r.type, statement: r.statement, sources: src([r.source && r.source.id]), own: r.origin === 'user' });
      for (const rc of I.rec.get(a) || []) for (const m of rc.members) add(pid(m.plantId), a, { kind: 'recipe', ref: rc.id, name: rc.name, sources: src(rc.sourceIds || []), own: rc.origin === 'user' || rc.kind === 'personal_recipe' });
      for (const m of pal) if (m.members.some((x) => pid(x.plantId) === a)) for (const x of m.members) add(pid(x.plantId), a, { kind: 'palette', ref: m.id, name: m.name, sources: [], own: true });
    }
    this._related = { key, map }; return map;
  }
  // 2 = a recorded relation between the two plants, or records shared with two or more of the plants in hand; 1 = one shared record
  strength(r) { if (!this.S.hints || this.sel.has(r.id)) return 0; const L = this.related().get(r.id); if (!L) return 0; return L.some((x) => x.kind === 'relation') || new Set(L.map((x) => x.with)).size > 1 ? 2 : 1; }

  // ---- All plants | Related: the table as a view of that query. Related shows the plants of the whole library that are on record
  // together with the plants in hand (never only the page that was open). The search that found those plants is set aside while
  // Related is shown (it would hide every related plant) and comes back with All plants, as do the page and the place that were
  // left; the filters stay. A plant picked inside Related joins the plants in hand and stays in the list.
  setRelScope(k) { if (k === this.relScope) return; const R = this.$('records');
    if (k === 'related') { this._allAt = { page: this.page, top: R.scrollTop, q: this.V.q }; this.V.q = ''; this.page = 1; this._top = 0; } else { const a = this._allAt || { page: 1, top: 0, q: this.V.q }; this.V.q = a.q; this.page = a.page; this._top = a.top; this._allAt = null; if (this.sort.key === 'conn') this.setSort({ key: 'name', dir: 1 }); }
    this.$('search').value = this.V.q; this.relKeep = new Set(); this.relScope = k; }
  // the three kinds a connection can be. None of them says the plants suit one another.
  connKind(x) { return x.kind === 'palette' || x.own ? 'own' : x.kind === 'relation' ? 'relation' : 'recipe'; }
  connOf(r) { const L = this.related().get(r.id) || []; if (!L.length) return null; const rank = { relation: 0, recipe: 1, own: 2 }, S = L.slice().sort((a, b) => rank[this.connKind(a)] - rank[this.connKind(b)]), n = { relation: 0, recipe: 0, own: 0 }; for (const x of L) n[this.connKind(x)]++;
    return { L: S, n, withs: [...new Set(L.map((x) => x.with))], score: n.relation * 1000 + new Set(L.map((x) => x.with)).size * 50 + L.length }; }
  connCell(r) { const c = this.connOf(r), nm = (id) => { const x = this.row(id); return x ? x.title : id; };
    if (!c) return `<span class="conn none">${this.sel.has(r.id) ? 'Selected' : this.have.has(r.id) ? 'In this community' : '—'}</span>`;
    const x = c.L[0], k = this.connKind(x), what = x.kind === 'relation' ? (REL_WORD[x.type] || words(x.type)) : `“${clip(x.name, 26)}”`, w = c.withs.length === 1 ? nm(c.withs[0]) : `${nm(c.withs[0])} + ${c.withs.length - 1}`;
    const tip = c.L.slice(0, 8).map((y) => `${CONN_WORD[this.connKind(y)]}: ${y.kind === 'relation' ? (REL_WORD[y.type] || words(y.type)) : '“' + y.name + '”'} · with ${nm(y.with)}${y.sources.length ? ' · ' + y.sources[0] : ''}`).join('\n') + (c.L.length > 8 ? `\nand ${c.L.length - 8} more` : '');
    return `<button class="conn" data-evidence="conn" data-plant="${esc(r.id)}" title="${esc(tip)}"><span class="ck ${k}">${CONN_SHORT[k]}</span><span class="cw">${esc(what)}</span><small>with ${esc(w)}${c.L.length > 1 ? ` · ${c.L.length} records` : ''}</small></button>`; }

  // ---------------------------------------------------------------- values
  val(r, k) {
    switch (k) {
      case 'form': return r.form || '—';
      case 'height': return rangeText(r.H);
      case 'spread': return rangeText(r.W);
      case 'light': return r.light.length ? LIGHT_CLASSES.filter((c) => r.light.includes(c)).map((c) => LIGHT_WORD[c]).join(' · ') : '—';
      case 'moisture': return r.water.length ? WATER_ORDER.filter((c) => r.water.includes(c)).map(words).join(' · ') : '—';
      case 'soil': return r.soil.length || r.ph ? [...r.soil.map(words), r.ph ? `pH ${rangeText(r.ph)}` : null].filter(Boolean).join(' · ') : '—';
      case 'fit': return this.fit(r).label;
      case 'flowering': return r.months.length ? monthsText(r.months) : r.seasons.length ? `${r.seasons.join(', ')} (season)` : '—';
      case 'colour': return r.colours.length ? r.colours.join(' · ') : '—';
      case 'evergreen': return r.evergreen === null ? '—' : r.evergreen ? 'Yes' : 'No';
      case 'origin': return r.origin || '—';
      case 'regional': return LEVEL_WORD[r.level] || '—';
      case 'status': return STATUS_WORD[r.status] || (r.status ? words(r.status) : '—');
      case 'favorite': return this.fav.has(r.id) ? 'Yes' : 'No';
      case 'project': return USE_WORD[this.useOf(r.id)];
      case 'notes': return r.obs ? String(r.obs) : '—';
      case 'opening': { const o = this.opening(r); return o ? o.label : '—'; }
      default: return '—';
    }
  }
  // what a column sorts by; null = not on record, which stays last in either direction
  sortVal(r, k) {
    switch (k) {
      case 'name': return r.title.toLowerCase();
      case 'height': return r.H ? r.H.max * 1000 + r.H.min : null;
      case 'spread': return r.W ? r.W.max * 1000 + r.W.min : null;
      case 'light': return r.light.length ? LIGHT_CLASSES.findIndex((c) => r.light.includes(c)) * 10 + r.light.length : null;
      case 'moisture': return r.water.length ? WATER_ORDER.findIndex((c) => r.water.includes(c)) * 10 + r.water.length : null;
      case 'fit': { const f = this.fit(r); return ({ match: 0, known: 1, partial: 2, unknown: 3, conflict: 4 }[f.key]) * 10 + (f.key === 'conflict' || f.key === 'unknown' ? f.no : 1 - f.fits); }
      case 'flowering': return r.months.length ? Math.min(...r.months) : r.seasons.length ? Math.min(...r.seasons.map((x) => SEASON_AT[x] || 13)) + 0.5 : null;
      case 'evergreen': return r.evergreen === null ? null : r.evergreen ? 0 : 1;
      case 'regional': return r.level === 'none' ? null : LEVEL_RANK.indexOf(r.level);
      case 'status': return ['established', 'candidate', 'provisional', 'placeholder'].indexOf(r.status);
      case 'favorite': return this.fav.has(r.id) ? 0 : 1;
      case 'project': return ['required', 'available', 'excluded'].indexOf(this.useOf(r.id));
      case 'notes': return r.obs ? -r.obs : null;
      case 'opening': { const o = this.opening(r); return o ? o.rank : null; }
      default: { const v = this.val(r, k); return v === '—' ? null : v.toLowerCase(); }
    }
  }
  cols() { return this.S.cols.filter((k) => Object.hasOwn(FIELDS, k)); }
  canSelect(id) { return !(this.mode === 'add' && this.have.has(id)) && !(this.mode === 'replace' && id === this.refId); }
  tags(r) { const t = []; if (this.mode === 'replace' && r.id === this.refId) t.push(['being replaced', 'warn']); else if (this.have.has(r.id)) t.push(['in this community', '']); if (this.near.has(r.id) && !this.have.has(r.id)) t.push(['next to this position', '']);
    if (!this.cols().includes('project')) { const u = this.useOf(r.id); if (u === 'required') t.push(['must include', '']); if (u === 'excluded') t.push(['excluded', 'warn']); } return t.map(([w, c]) => `<span class="tag ${c}">${w}</span>`).join(''); }
  filtered() {
    const S = this.S, F = this.V.filters, terms = normName(this.V.q).split(/\s+/).filter(Boolean), sort = this.sort, rel = this.relScope === 'related' ? this.related() : null, list = this.rows().filter((r) => terms.every((t) => r.hay.includes(t)) && (!F.form.length || (r.form && F.form.includes(r.form))) && (!F.fit.length || F.fit.includes(this.fit(r).key)) && (!F.pref.length || F.pref.some((f) => (f === 'fav' ? this.fav.has(r.id) : this.useOf(r.id) === f))) && (!this.onlySel || this.sel.has(r.id)) && (!rel || rel.has(r.id) || (this.relKeep.has(r.id) && this.sel.has(r.id))));
    const byName = (a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id);
    if (sort.key === 'rel') { this.fit(list[0] || this.rows()[0]); this._relAt = [this.S.fit ? this.S.fit.key : '', this.refId, this.roomM, this.pos && this.pos.layer].join('|'); return list.sort((a, b) => { const x = this.relKey(a), y = this.relKey(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return byName(a, b); }); }
    const V = new Map(list.map((r) => [r.id, sort.key === 'conn' ? (this.connOf(r) ? -this.connOf(r).score : null) : this.sortVal(r, sort.key)]));
    return list.sort((a, b) => { const x = V.get(a.id), y = V.get(b.id); if (x === null || y === null) return x === null && y === null ? byName(a, b) : x === null ? 1 : -1; const d = typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); return d ? sort.dir * d : byName(a, b); });
  }
  setSort(next) { this.sort = next; if (!this.contextual) this.S.sort = next; }

  // ---------------------------------------------------------------- the frame (built once) and its parts (drawn on every change)
  $(k) { return this.el.querySelector(`[data-pdb="${k}"]`); }
  title() { const o = this.o, nm = (id) => { const r = this.row(id); return r ? r.title : id; }; if (o.title) return o.title;
    return this.mode === 'add' ? `Add to ${this.mix ? this.mix.name : 'the community'}` : this.mode === 'replace' ? `Replace ${this.refId ? nm(this.refId) : 'a plant'}` : this.mode === 'position' ? 'A plant for this position' : 'Plant Database'; }
  build() {
    const el = this.el = document.createElement('div'); el.id = 'pdb'; el.className = 'pdb'; el.dataset.mode = this.mode; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', this.title()); el.tabIndex = -1;
    el.innerHTML = `<header class="pdbhead"><div class="titles"><button class="text backto" data-pdb="back" data-db-back=""></button><h1 data-pdb="title"></h1><p class="muted tiny" data-pdb="subtitle"></p><div class="ctxline" data-pdb="context" hidden></div></div><div class="row"><button class="primary" data-pdb="add" title="A plant the knowledge base does not hold yet, or more knowledge on one it holds">+ Add plant</button></div></header>
<div class="workspace" data-pdb="workspace"><section class="main"><div class="pills" data-pdb="presets" role="group" aria-label="Attribute view"></div>
<div class="toolbar"><input type="search" data-pdb="search" placeholder="Search plants…" aria-label="Search plants"><div class="filterwrap"><button data-pdb="filterbtn" aria-expanded="false">Filter ▾</button><div class="filterpanel" data-pdb="filterpanel" hidden></div></div><div class="scopeseg" data-pdb="relscope" role="group" aria-label="Plants shown" hidden></div><div class="filterchips" data-pdb="filterchips"></div><label class="hint-toggle" title="Tints plants that are on record together with the plants in hand: a recorded relation, a recorded recipe, or one of your saved mixes. A hint, not an order and not a compatibility judgement."><input type="checkbox" data-pdb="hints"> Related highlights</label></div>
<div class="tablewrap" data-pdb="records"></div>
<div class="pager"><span data-pdb="count"></span><div class="row"><span>Rows per page</span><select data-pdb="pagesize" aria-label="Rows per page"><option>25</option><option>50</option><option>100</option></select><button data-pdb="prev" aria-label="Previous page">‹</button><span data-pdb="page"></span><button data-pdb="next" aria-label="Next page">›</button></div></div></section>
<div class="side" data-pdb="knowledge" role="complementary" aria-label="Plant knowledge" hidden><div class="sidetabs"><strong>Plant knowledge</strong><button class="text" data-pdb="closedetail" aria-label="Close plant knowledge">×</button></div><div class="sidebody" data-pdb="inspector"></div></div></div>
<footer class="foot"><div class="left"><button class="selectiontoggle" data-pdb="selectiontoggle" aria-expanded="false"><strong data-pdb="footcount"></strong> <span aria-hidden="true">⌃</span></button><div class="selectiontray" data-pdb="selectiontray" hidden></div><p data-pdb="footsub"></p></div><div class="row"><button class="text" data-pdb="clear">Clear</button><button data-pdb="cancel" title="Close and drop the plants chosen here">Discard</button><button class="primary" data-pdb="done"></button></div></footer>
<div class="modal" data-pdb="modal" hidden><div class="dialog" role="dialog" aria-modal="true"><div class="row between"><h2 data-pdb="mtitle"></h2><button class="text closex" data-pdb="mclose" aria-label="Close">✕</button></div><div data-pdb="mbody"></div></div></div>`;
    this.$('title').textContent = this.title(); this.$('back').textContent = '← Back to ' + this.backTo; this.$('back').title = this.sel.size ? 'Back, keeping the plants chosen here for the next opening' : 'Back to ' + this.backTo; this.$('search').value = this.V.q; this.$('hints').checked = this.S.hints; this.$('pagesize').value = String(this.S.size); this.$('done').textContent = this.o.doneLabel || DONE[this.mode];
    el.addEventListener('click', (e) => this.onClick(e)); el.addEventListener('change', (e) => this.onChange(e));
    el.addEventListener('input', (e) => { if (e.target === this.$('search')) { this.V.q = e.target.value; this.page = 1; this.render(); } });
    // keys stay in the database: the stage underneath has its own shortcuts
    el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset && e.target.dataset.inspect) { e.preventDefault(); this.inspect(e.target.dataset.inspect); } if (e.key !== 'Escape') e.stopPropagation(); });
    this.$('records').addEventListener('scroll', () => { if (!this.contextual) { this.S.top = this.$('records').scrollTop; this.S.left = this.$('records').scrollLeft; } }, { passive: true });
    this._key = (e) => { if (e.key !== 'Escape' || this.done) return; e.preventDefault(); e.stopImmediatePropagation(); this.escape(); };
    this._focus = (e) => { if (!this.done && e.target instanceof Node && !this.el.contains(e.target)) { e.stopPropagation(); this.el.focus({ preventScroll: true }); } };
    document.addEventListener('keydown', this._key, true); document.addEventListener('focusin', this._focus, true);
    this.back = document.activeElement; if (this.mx.ui.S.step === 'mix') el.classList.add('in03'); this.mx.ui.app.append(el); this.render();
    if (!this.contextual) { const r = this.$('records'); r.scrollTop = this.S.top || 0; r.scrollLeft = this.S.left || 0; }
    this.$('search').focus({ preventScroll: true });
  }
  // Esc closes the innermost open thing: dialog, filter, tray, plant knowledge, then the database itself (= cancel)
  escape() { if (this.dlg) return this.closeModal(); if (this.filterOpen) { this.filterOpen = false; return this.renderFilters(); } if (this.tray) { this.tray = false; return this.renderTray(); } if (this.active) { this.active = null; this.evidence = null; return this.render(); } this.finish('back'); }
  finish(why, payload = null) {
    if (this.done) return; this.done = true; if (this.S.kept) { if (why === 'back' && this.sel.size) this.S.kept[this.keepKey] = [...this.sel]; else if (why !== 'replaced') delete this.S.kept[this.keepKey]; }
    if (!this.contextual) this.S.page = this.relScope === 'related' && this._allAt ? this._allAt.page : this.page;
    document.removeEventListener('keydown', this._key, true); document.removeEventListener('focusin', this._focus, true); this.el.remove(); if (OPEN === this) OPEN = null;
    try { if (this.back && this.back.isConnected && this.back.focus) this.back.focus({ preventScroll: true }); } catch { /* nothing to return the focus to */ }
    if (this.o.onFinish) try { this.o.onFinish(why); } catch { /* the stage redraws on its next change */ }
    if (why === 'done') { if (this.o.onDone) this.o.onDone(payload.ids, payload.detail); } else if (why !== 'closed' && this.o.onCancel) this.o.onCancel(why);
  }
  detail() { const ids = [...this.sel], k = (id) => this.fit(this.row(id)).key, ex = this.usedAs('excluded');
    return { conflicts: ids.filter((id) => k(id) === 'conflict'), unknown: ids.filter((id) => k(id) === 'unknown'), required: this.usedAs('required'), excluded: ex, excludedSelected: ids.filter((id) => ex.includes(id)), mode: this.mode, scope: JSON.parse(JSON.stringify(this.scope || null)) }; }
  state() { const list = this.filtered(), n = { match: 0, conflict: 0, unknown: 0 }; for (const r of this.rows()) n[this.fit(r).key]++; const rel = this.related(), hl = {}; for (const r of this.rows()) { const s = this.strength(r); if (s) hl[r.id] = s; }
    return { open: !this.done, mode: this.mode, single: this.single, title: this.title(), view: this.S.view, inherited: this.inherited(), cols: this.cols(), sort: { ...this.sort }, q: this.V.q, filters: { ...JSON.parse(JSON.stringify(this.V.filters)), selected: this.onlySel }, page: this.page, pageSize: this.S.size, visible: list.length, total: this.rows().length, order: list.slice(0, 12).map((r) => r.id),
      selected: [...this.sel], panel: this.active, evidence: this.evidence, tray: this.tray, filterOpen: this.filterOpen, dialog: this.dlg, fit: n, scope: this.scope, relScope: this.relScope, relatedCount: rel.size, hints: this.S.hints, highlighted: hl, relatedTo: Object.fromEntries([...rel].slice(0, 400).map(([id, L]) => [id, L.length])), favorites: [...this.fav], required: this.usedAs('required'), excluded: this.usedAs('excluded'), savedViews: Object.keys(this.prefs.views), detail: this.detail() }; }

  render() {
    const S = this.S, el = this.el; this.rows(); this.renderHead(); this.renderPresets(); this.renderFilters(); this.renderScope(); const rel = this.relScope === 'related';
    const list = this.filtered(), size = S.size, pages = Math.max(1, Math.ceil(list.length / size)); this.page = Math.min(Math.max(1, this.page), pages); const page = this.page, rows = list.slice((page - 1) * size, page * size), total = this.rows().length;
    this.$('count').textContent = `${list.length ? (page - 1) * size + 1 + '–' + Math.min(page * size, list.length) : '0'} of ${list.length} ${rel ? 'related' : 'visible'} · ${total} total`; this.$('page').textContent = `${page} / ${pages}`; this.$('prev').disabled = page === 1; this.$('next').disabled = page === pages;
    const cols = this.cols(), extra = [...(rel ? ['conn'] : []), ...(this.roomM ? ['opening'] : [])], sort = this.sort, arrow = (k) => (sort.key === k ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''), label = (k) => (k === 'opening' ? 'Opening' : k === 'conn' ? 'Connection' : k === 'fit' && this._ground ? `<span title="Read on ${this._ground}">${FIELDS[k]} <span class="thscope">· ${esc((this.ctx && this.ctx.label) || '')}</span></span>` : FIELDS[k]);
    const R = this.$('records'), top = R.scrollTop, left = R.scrollLeft, ae = document.activeElement, box = R.contains(ae) ? R : this.$('inspector').contains(ae) ? this.$('inspector') : null, fk = box ? this.focusKey(ae) : null, free = rows.filter((r) => this.canSelect(r.id));
    const pick = (r) => (this.canSelect(r.id) ? `<input type="${this.single ? 'radio' : 'checkbox'}" ${this.single ? 'name="pdb-pick"' : ''} data-select="${esc(r.id)}" aria-label="Select ${esc(r.title)}" ${this.sel.has(r.id) ? 'checked' : ''}>` : `<input type="checkbox" disabled aria-label="${esc(r.title)} is already in this community" title="Already in this community">`);
    R.innerHTML = `<table><thead><tr><th class="selcol">${this.single ? '' : `<input type="checkbox" data-pdb="selectall" aria-label="Select all rows of this page" ${free.length && free.every((r) => this.sel.has(r.id)) ? 'checked' : ''} ${free.length ? '' : 'disabled'}>`}</th><th class="namecol"><button class="sort" data-sort="name">Plant${arrow('name')}</button></th>${[...extra, ...cols].map((k) => `<th><button class="sort" data-sort="${k}">${label(k)}${arrow(k)}</button></th>`).join('')}</tr></thead><tbody>${rows.map((r) => { const hs = rel ? 0 : this.strength(r); return `<tr data-row="${esc(r.id)}" class="${this.active === r.id ? 'focus' : ''} ${this.sel.has(r.id) ? 'chosen' : ''} ${hs ? 'related related-' + hs : ''}"><td class="selcol">${pick(r)}</td><td class="namecol"><div class="plantname" tabindex="0" role="button" data-inspect="${esc(r.id)}" title="Open plant knowledge"><div class="thumb" data-thumb="${esc(r.id)}"></div><div class="pn">${nameLinesHtml(r.p)}${this.tags(r) ? `<span class="pn-tags">${this.tags(r)}</span>` : ''}</div></div></td>${[...extra, ...cols].map((k) => `<td>${this.cell(r, k)}</td>`).join('')}</tr>`; }).join('')}</tbody></table>${rows.length ? '' : `<div class="empty" data-pdb="empty">${rel ? (this.related().size ? `None of the ${this.related().size} related plants matches the search or the filters. <button class="text" data-pdb="relclear">Show them all</button>` : `No plant in the library is on record together with ${esc(this.anchorWords())}: no recorded relationship, no recorded recipe, none of your saved mixes. That is a gap in the records, not a judgement about the plants. <button class="text" data-relscope="all">Back to all plants</button>`) : `No matching plants. ${total ? 'Change the search or the filters to see the whole library.' : 'The knowledge base holds no plant.'}`}</div>`}`;
    for (const t of R.querySelectorAll('[data-thumb]')) t.append(this.thumbNode(this.byId.get(t.dataset.thumb)));
    R.scrollTop = this._top ?? top; this._top = null; R.scrollLeft = left;
    this.renderSide(); this.renderTray(); this.renderFoot();
    if (fk && !box.contains(document.activeElement)) { const t = box.querySelector(fk); if (t) t.focus({ preventScroll: true }); }
  }
  focusKey(t) { const d = t.dataset || {}; for (const k of ['select', 'inspect', 'sort', 'fav', 'project', 'favcheck', 'addsel', 'review']) if (d[k] !== undefined) return `[data-${k}="${CSS.escape(d[k])}"]`; if (d.evidence) return `[data-evidence="${CSS.escape(d.evidence)}"][data-plant="${CSS.escape(d.plant)}"]`; return d.pdb ? `[data-pdb="${d.pdb}"]` : null; }
  renderHead() {
    const n = this.rows().length, pr = this.priority(), inh = this.inherited(), c = this.ctx, nm = (id) => { const r = this.row(id); return r ? esc(r.title) : esc(id); }, parts = [];
    // GATE B · F04: the count is the subtitle; where the view and the compatibility come from is said by their controls
    // (the view button that 02 opened, the Site compatibility column), not by standing lines under the title
    this.$('subtitle').textContent = this.o.subtitle || plural(n, 'plant');
    this._from02 = pr.first ? (pr.n > 1 ? `Opened from 02, where beds are read by different priorities: ${(c.priorities || []).map((p) => `${p.schemeLabel} (${(p.bedNames || []).join(', ')})`).join(' · ')}` : `Opened on the ${inh === 'General' ? pr.first.schemeLabel || inh : inh} priority set in 02`) : null; this._inh = inh;
    const ground = c && c.ok ? `${esc(c.label || 'this scope')} · ${fmt(Math.round(c.areaM2))} m²` : null;
    if (this.mode === 'replace' && this.refId) { const r = this.row(this.refId); parts.push(`Replacing <b>${nm(this.refId)}</b>${r && r.common ? ` · ${esc(r.common)}` : ''}`); if (this.cx.role || (this.member && this.member.role)) parts.push(`role <b>${esc(this.cx.role || this.member.role)}</b>`); if (this.mix) parts.push(`in ${esc(this.mix.name)}`); if (r && r.group) parts.push(`other ${GROUP_WORD[r.group]}s first`); }
    if (this.mode === 'add') { if (this.cx.role) parts.push(`role <b>${esc(this.cx.role)}</b>`); if (this.cx.system) { const sy = this.st.structure(this.cx.system); if (sy) parts.push(esc(sy.name)); } if (this.have.size) parts.push(`${plural(this.have.size, 'plant')} in this community`); }
    if (this.mode === 'position') { const P = this.pos || {}, bed = P.bedId && c && c.ok ? (this.mx.s.out.beds.find((b) => b.bedId === P.bedId) || {}).name : null; parts.push(`Open position${bed ? ` in <b>${esc(bed)}</b>` : ''}`);
      if (this.roomM) parts.push(`opening of about <b>${fmt(2 * this.roomM)} m</b> across`); if (P.layer) parts.push(`${esc(LAYER_WORD[P.layer] || P.layer)} first`); if (P.reason) parts.push(`“${esc(clip(P.reason, 140))}”`); if (this.near.size) parts.push(`next to ${[...this.near].slice(0, 4).map(nm).join(', ')}`); if (this.refId) parts.push(`instead of ${nm(this.refId)}`); if (this.cx.role) parts.push(`role <b>${esc(this.cx.role)}</b>`); }
    this._ground = ground; if (ground && this._scope0) parts.push(`Site compatibility read on ${ground} <button class="text" data-pdb="fitscopeback">Back to ${esc(this._scope0.label)}</button>`);
    if (this.contextual && this.sort.key !== 'rel') parts.push('<button class="text" data-pdb="relsort">Suggested order</button>');
    const C = this.$('context'); C.hidden = !parts.length; C.innerHTML = parts.map((p) => `<span>${p}</span>`).join('');
  }
  renderPresets() { const v = this.S.view, saved = !Object.hasOwn(DEFAULTS, v); this.$('presets').innerHTML = VIEWS.map((n) => `<button data-view="${n}" class="${v === n || (n === 'Custom' && saved) ? 'on' : ''}" aria-pressed="${v === n || (n === 'Custom' && saved)}"${n === this._inh && this._from02 ? ` title="${esc(this._from02)}" data-pdb-from02` : ''}>${n === 'Custom' ? 'Custom ▾' : n}</button>`).join('') + (saved ? `<span class="savedname">${esc(v)}</span>` : ''); }
  anchorWords() { const A = [...this.anchors()].map((id) => (this.row(id) || {}).title || id); return A.length > 2 ? `${A.slice(0, 2).join(', ')} and ${A.length - 2} more` : A.join(' and '); }
  renderScope() { const A = this.mode === 'position' ? new Set() : this.anchors(), box = this.$('relscope'); if (!A.size && this.relScope === 'related') this.setRelScope('all');   // Composition's own use of the database (a plant for one position) is left as it was
    box.hidden = !A.size; if (!A.size) { box.innerHTML = ''; return; }
    const n = this.related().size, on = this.relScope, hadFocus = box.contains(document.activeElement), whom = this.sel.size ? 'the selected plants' : this.have.size ? 'the plants of this community' : 'the plants next to this position';
    box.innerHTML = `<button data-relscope="all" class="${on === 'all' ? 'on' : ''}" aria-pressed="${on === 'all'}">All plants <span>· ${this.rows().length}</span></button><button data-relscope="related" class="${on === 'related' ? 'on' : ''} ${n ? '' : 'zero'}" aria-pressed="${on === 'related'}" title="${esc(`The plants of the whole library that are on record together with ${whom} (${this.anchorWords()}): a recorded plant relationship, a recorded planting recipe, or one of your saved mixes. Recorded or used together is not a judgement that the plants suit one another.`)}">Related <span>· ${n}</span></button>`;
    if (hadFocus) { const b = box.querySelector('.on'); if (b) b.focus({ preventScroll: true }); } }
  renderFilters() {
    const F = this.V.filters, count = F.form.length + F.fit.length + F.pref.length + Number(this.onlySel), btn = this.$('filterbtn'), P = this.$('filterpanel');
    btn.textContent = 'Filter' + (count ? ` (${count})` : '') + ' ▾'; btn.classList.toggle('on', count > 0); btn.setAttribute('aria-expanded', String(this.filterOpen)); P.hidden = !this.filterOpen;
    this.$('filterchips').innerHTML = FILTER_GROUPS.flatMap((g) => g.items.filter(([k]) => F[g.key].includes(k)).map(([k, label]) => `<button data-chip="${g.key}" data-key="${esc(k)}" aria-label="Remove the filter ${esc(label)}">${esc(label)} <span>×</span></button>`)).join('') + (this.onlySel ? '<button data-chip="selected" aria-label="Remove the filter Selected only">Selected only <span>×</span></button>' : '') + (count ? '<button class="text" data-pdb="clearfilters">Clear filters</button>' : '');
    if (!this.filterOpen) return; const n = { match: 0, known: 0, partial: 0, conflict: 0, unknown: 0 }; for (const r of this.rows()) n[this.fit(r).key]++;
    P.innerHTML = `<div class="row between filtertitle"><strong>Filter plants</strong><button class="text" data-pdb="closefilter" aria-label="Close filters">×</button></div><div class="filtergroups">${FILTER_GROUPS.map((g) => `<section><h3>${g.title}</h3><div class="filteropts">${g.items.map(([k, label]) => `<label><input type="checkbox" data-filter="${g.key}" data-key="${esc(k)}" ${F[g.key].includes(k) ? 'checked' : ''}>${esc(label)}${g.key === 'fit' ? `<small>${n[k]}</small>` : ''}</label>`).join('')}</div></section>`).join('')}<label class="onlyselected"><input type="checkbox" data-filter="selected" ${this.onlySel ? 'checked' : ''}>Selected plants only</label></div><div class="row between filterfoot"><small>Matches any option within a group, and every group.</small><button data-pdb="donefilter">Done</button></div>`;
  }
  useSelect(r) { const u = this.useOf(r.id); return `<select class="status ${u}" aria-label="Project use of ${esc(r.title)}" data-project="${esc(r.id)}" title="Saved with this project">${Object.entries(USE_WORD).map(([v, t]) => `<option value="${v}" ${u === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`; }
  heart(r) { const on = this.fav.has(r.id); return `<button class="heart ${on ? 'liked' : ''}" data-fav="${esc(r.id)}" aria-pressed="${on}" aria-label="Favorite ${esc(r.title)}" title="Favorite: your own, kept in this browser">${on ? '♥' : '♡'}</button>`; }
  cell(r, k) {
    if (k === 'favorite') return this.heart(r); if (k === 'project') return this.useSelect(r);
    if (k === 'fit') { const f = this.fit(r); return `<button class="value ${f.key}" data-evidence="fit" data-plant="${esc(r.id)}" title="${esc(f.why)}">${this.fitBar(f)}<span>${esc(f.label)}</span></button>`; }
    if (k === 'conn') return this.connCell(r);
    if (k === 'opening') { const o = this.opening(r); return `<button class="value ${o.k === 'wide' ? 'conflict' : o.k === 'fits' ? '' : 'unknown'}" data-evidence="opening" data-plant="${esc(r.id)}">${esc(o.label)}</button>`; }
    const v = this.val(r, k); return `<button class="value ${v === '—' ? 'unknown' : ''}" data-evidence="${k}" data-plant="${esc(r.id)}" title="${v === '—' ? 'Not on record' : 'Where this comes from'}">${esc(v)}</button>`;
  }

  // ---------------------------------------------------------------- Plant knowledge
  claimList(ids, max = 5) { const st = this.st, L = [...new Set(ids)].map((id) => st.claim(id)).filter(Boolean); if (!L.length) return '';
    return `<ul>${L.slice(0, max).map((c) => { const sid = c.source && c.source.id, s = sid ? st.source(sid) : null, pl = c.place ? st.place(c.place) : null, who = s ? s.title : sid === 'me' ? 'Your own record' : sid === 'model' ? 'A model statement, not accepted' : sid || 'source not named', ev = EVIDENCE_WORD[st.statusOf(c)] || words(st.statusOf(c) || '');
      return `<li data-claim="${esc(c.id)}"><q>${esc(clip(c.statement, 240))}</q><small>${esc(who)}${pl ? ' · ' + esc(pl.name || c.place) : ''}${ev ? ' · ' + esc(ev) : ''}</small></li>`; }).join('')}</ul>${L.length > max ? `<p class="muted">and ${L.length - max} more of the same kind.</p>` : ''}`; }
  evidenceHtml(r, k) {
    const F = r.F, v = k === 'opening' ? this.val(r, 'opening') : this.val(r, k), none = 'Nothing is on record for this. Unknown is not zero and not unsuitable.'; let how = '', claims = '';
    const fact = { height: 'heightM', spread: 'spreadM', light: 'light', moisture: 'water', soil: 'soil', flowering: r.months.length ? 'floweringMonths' : 'floweringSeasons', colour: 'flowerColours', evergreen: 'evergreen' }[k];
    if (fact) { const u = F && F.used[fact], extra = k === 'soil' && F && F.used.phRange ? F.used.phRange.claimIds : [];
      if (u) { const nS = u.sourceIds.length, nC = u.claimIds.length; how = `Read from ${plural(nC, 'record')} of ${plural(nS, 'source')}.` + (nS > 1 || nC > 1 ? ' The value shown combines them.' : '');
        if ((fact === 'heightM' || fact === 'spreadM') && nS > 1) how += u.agreed ? ` All of them include ${rangeText(u.agreed)} m.` : ' The sources are apart: no range is common to them.';
        else if (u.disagreement) how += fact === 'evergreen' ? ' The sources disagree, so it is treated as unknown.' : ' The sources do not all state the same.';
        if (u.cultivarOnly) how += ' Recorded for a cultivar only.'; if (u.group === 'other' || u.tier === 'elsewhere') how += ' Stated for another region, not for this one.';
        if (fact === 'floweringSeasons') how += ' A season is on record, not months.'; claims = this.claimList([...u.claimIds, ...extra]); }
      else { const raw = F ? this.st.claimsOf(r.id, { field: factField(fact) }) : []; how = raw.length && !['floweringMonths', 'floweringSeasons', 'flowerColours', 'evergreen'].includes(fact) ? `${plural(raw.length, 'record')} under this field could not be read into a comparable value.` : none; if (how !== none) claims = this.claimList(raw.map((c) => c.id), 3); } }
    else if (k === 'form') { how = r.p.growthForm ? `Growth form on record: ${esc(r.p.growthForm)}${r.p.growthFormBasis ? ` (${esc(r.p.growthFormBasis)})` : ''}. Drawn as ${r.form}: one of the six forms of this tool, read from the growth form and the recorded height.` : 'The growth form is not on record, so no form is drawn.'; }
    else if (k === 'origin') { how = r.origin ? `${r.p.originStatusBasis ? esc(r.p.originStatusBasis) + '. ' : ''}An origin is not a suitability.` : none; claims = F ? this.claimList(F.regional.filter((e) => e.kind === 'origin_status').map((e) => e.claimId), 3) : ''; }
    else if (k === 'regional') { how = r.ev ? esc(r.ev.note.charAt(0).toUpperCase() + r.ev.note.slice(1)) + '.' + (r.ev.supports ? '' : ' No regional record is not a finding against the plant.') : none; claims = r.ev ? this.claimList(r.ev.refs, 4) : ''; }
    else if (k === 'status') { how = r.status === 'established' ? 'An entity of the knowledge base with its own records.' : r.status === 'provisional' ? 'Your own record.' : r.status === 'candidate' ? 'Known as a candidate name: little or nothing is recorded about it.' : r.status === 'placeholder' ? 'A placeholder name; its identity is not settled.' : none; if (r.p.note) how += ' ' + esc(r.p.note.charAt(0).toUpperCase() + r.p.note.slice(1)) + '.'; }
    else if (k === 'fit') { const f = this.fit(r); how = esc(f.why); claims = this.fitBeds(f) + (f.lines.length ? `<ul class="fitlines">${f.lines.map((l) => `<li><b>${esc(l.label)}</b>${l.record ? ` · record: ${esc(l.record)}` : ' · the plant states nothing'} → fits ${pc(l.sup)} %, not ${pc(l.no)} %, not known ${pc(l.unk)} %${l.because.length ? ` (${esc(l.because.join('; '))})` : ''}</li>`).join('')}</ul>` : '') + this.claimList(f.refs, 4); }
    else if (k === 'opening') { how = r.spreadOp !== null ? `Compared with ${fmt(r.spreadOp)} m: the middle of the recorded spread, which is what a placement would use. The opening is about ${fmt(2 * this.roomM)} m across.` : r.spreadOpts.length ? `The sources are apart on its spread (${r.spreadOpts.map(fmt).join(' / ')} m); one has to be chosen in Customize before it can be placed.` : 'No spread is on record, so it cannot be compared with the opening.'; claims = F && F.used.spreadM ? this.claimList(F.used.spreadM.claimIds, 3) : ''; }
    else if (k === 'favorite') how = 'Your own preference, kept in this browser across projects. It does not change any plant record.';
    else if (k === 'project') how = 'A constraint of this project, saved with it. Must include and Exclude are passed on with your selection; nothing is swapped for you.';
    else if (k === 'notes') how = r.obs ? 'Your own observations of this plant, listed below.' : 'You have recorded no observation of this plant.';
    return `<div class="evidence" data-pdb-evidence="${k}"><div class="row between"><strong>${k === 'opening' ? 'Opening' : FIELDS[k] || 'Record'}</strong><button class="text" data-pdb="hideev" aria-label="Close">×</button></div><p class="ev ${v === '—' ? 'unknown' : ''}">${esc(v)}</p><p class="muted">${how}</p>${claims}</div>`;
  }
  whyHtml(r) { const rel = this.relScope === 'related'; if ((!this.S.hints && !rel) || this.sel.has(r.id)) return ''; const L = this.related().get(r.id); if (!L || !L.length) return ''; const nm = (id) => { const x = this.row(id); return x ? esc(x.title) : esc(id); };
    const line = (x) => { const src = x.sources.length ? ` · source: ${esc(x.sources.slice(0, 2).join('; '))}${x.sources.length > 2 ? ` and ${x.sources.length - 2} more` : ''}` : ''; return x.kind === 'relation' ? `<li data-conn="${x.own ? 'own' : 'relation'}"><b>${x.own ? 'Your own record' : 'Recorded plant relationship'}</b> · ${esc(REL_WORD[x.type] || words(x.type))} with ${nm(x.with)}${src}${x.statement ? `<br><span class="muted">${esc(clip(x.statement, 200))}</span>` : ''}</li>` : x.kind === 'recipe' ? `<li data-conn="${x.own ? 'own' : 'recipe'}"><b>${x.own ? 'Your recipe' : 'Recorded planting recipe'}</b> · both in “${esc(x.name)}”, with ${nm(x.with)}${src}</li>` : `<li data-conn="own"><b>Your saved mix</b> · both in “${esc(x.name)}”, with ${nm(x.with)}</li>`; };
    return `<div class="association" data-pdb="why"><h3>${rel ? 'Connection to the plants in hand' : 'Why highlighted?'}</h3><ul>${L.slice(0, rel ? 12 : 6).map(line).join('')}</ul>${L.length > (rel ? 12 : 6) ? `<p>and ${L.length - (rel ? 12 : 6)} more of the same kinds.</p>` : ''}<p>Being recorded or used together is not a judgement that the plants are ecologically compatible.</p></div>`; }
  renderSide() {
    const r = this.active ? this.row(this.active) : null, K = this.$('knowledge'); if (!r) this.active = null; K.hidden = !r; this.$('workspace').classList.toggle('has-detail', !!r); if (!r) return;
    const f = this.fit(r), sel = this.sel.has(r.id), can = this.canSelect(r.id), facts = ['form', 'height', 'spread', 'evergreen', 'light', 'moisture', 'origin', 'regional'], o = this.opening(r), obs = this.st.observations(r.id), body = this.$('inspector'), top = body.dataset.for === r.id ? body.scrollTop : 0;
    const strip = r.months.length ? `<div class="months" role="img" aria-label="Flowering months on record: ${esc(monthsText(r.months))}">${MONTHS.map((m, i) => { const ag = r.F.used.floweringMonths.agreed || r.months; return `<div class="month">${m[0]}<i class="${r.months.includes(i + 1) ? (ag.includes(i + 1) ? 'bloom' : 'part') : ''}"></i></div>`; }).join('')}</div><p class="tiny muted" style="margin-top:6px">${esc(monthsText(r.months))}${r.F.used.floweringMonths.disagreement ? ' · hatched: only some sources' : ''}${r.colours.length ? ' · ' + esc(r.colours.join(', ')) : ''}</p>` : `<p class="tiny muted">${r.seasons.length ? `Season on record: ${esc(r.seasons.join(', '))}. No months are recorded, so none are drawn.` : 'Not on record.'}${r.colours.length ? ` Flower colour: ${esc(r.colours.join(', '))}.` : ''}</p>`;
    body.dataset.for = r.id;
    body.innerHTML = `<div class="spec">${this.thumb(r)}</div><div class="row between"><div class="pn pn-head" style="min-width:0"><h2>${nameLinesHtml(r.p)}</h2>${commonBasisText(r.p) ? `<p class="tiny muted pn-basis">${esc(commonBasisText(r.p))}</p>` : ''}</div>${this.heart(r)}</div>${refFigureHtml(plantRef(this.st, r.id), { compact: true })}${this.tags(r) || r.status !== 'established' ? `<p class="tiny" style="margin-top:6px">${this.tags(r)}${r.status !== 'established' ? `<button class="value unknown tiny" data-evidence="status" data-plant="${esc(r.id)}">${esc(this.val(r, 'status'))} record</button>` : ''}</p>` : ''}
${this.whyHtml(r)}<div class="facts">${facts.map((k) => `<div class="fact"><label>${FIELDS[k]}</label><button class="value ${this.val(r, k) === '—' ? 'unknown' : ''}" data-evidence="${k}" data-plant="${esc(r.id)}">${esc(this.val(r, k))}</button></div>`).join('')}</div>${this.evidence ? this.evidenceHtml(r, this.evidence) : ''}
<div class="line"></div><div class="row between"><h3>Flowering record</h3><button class="value tiny unknown" data-evidence="flowering" data-plant="${esc(r.id)}">source</button></div>${strip}
<div class="line"></div><div class="row between"><h3>Site compatibility</h3><button class="value tiny ${f.key}" data-evidence="fit" data-plant="${esc(r.id)}"><i class="fitdot"></i>${esc(f.label)}</button></div>${f.key === 'conflict' ? `<div class="notice">${esc(f.why)}<br><button class="text" data-review="${esc(r.id)}">Review options ↗</button></div>` : `<p class="muted tiny">${esc(f.why)}</p>`}${o ? `<p class="tiny ${o.k === 'wide' ? 'conflict' : 'muted'}" style="margin-top:6px">Opening: ${esc(o.label)}.</p>` : ''}
<div class="line"></div><h3>My preferences</h3><div class="pref"><label><input type="checkbox" data-favcheck="${esc(r.id)}" ${this.fav.has(r.id) ? 'checked' : ''}> Favorite</label><small>Personal</small></div><div class="pref"><span>Project use</span>${this.useSelect(r)}</div>
<h3 style="margin-top:12px">My observations${obs.length ? ' · ' + obs.length : ''}</h3>${obs.length ? `<ul class="obslist">${obs.slice(0, 5).map((c) => `<li>${esc(clip(c.statement, 260))}</li>`).join('')}</ul>` : '<p class="tiny muted">None recorded. An observation is recorded on a plant in Customize and is kept apart from the plant facts.</p>'}
<div class="line"></div><button class="wide ${sel ? '' : 'primary'}" data-addsel="${esc(r.id)}" ${can ? '' : 'disabled'}>${!can ? (r.id === this.refId ? 'The plant being replaced' : 'Already in this community') : sel ? '✓ Selected · remove' : 'Select'}</button>`;
    body.scrollTop = top; if (this.evidence && this._evNew) { this._evNew = false; const ev = body.querySelector('.evidence'); if (ev && ev.scrollIntoView) ev.scrollIntoView({ block: 'nearest' }); }
  }
  // what stands against the selection: said here, resolved by the designer
  issues() { const out = [], nm = (id) => this.row(id).title; for (const id of this.sel) { const f = this.fit(this.row(id)), u = this.useOf(id); if (u === 'excluded') out.push({ id, warn: true, text: `${nm(id)} is excluded in this project` }); if (f.key === 'conflict') out.push({ id, warn: true, text: `${nm(id)}: site conflict on ${pc(f.no)} %${u === 'required' ? ' (must include)' : ''}` }); }
    const req = this.usedAs('required'); for (const id of req) if (!this.sel.has(id) && this.fit(this.row(id)).key === 'conflict') out.push({ id, warn: true, text: `Must include ${nm(id)} has a site conflict` });
    if (!this.single) { const miss = req.filter((id) => !this.sel.has(id) && !this.have.has(id)); if (miss.length) out.push({ id: miss[0], warn: false, text: `Must include, not selected: ${miss.map(nm).join(', ')}` }); } return out; }
  renderTray() { const t = this.$('selectiontray'); t.hidden = !this.tray; this.$('selectiontoggle').setAttribute('aria-expanded', String(this.tray)); if (!this.tray) return;
    t.innerHTML = `<div class="row between"><h3>Selected plants · ${this.sel.size}</h3><button class="text" data-pdb="closetray" aria-label="Close selection">×</button></div>${[...this.sel].map((id) => { const r = this.row(id), f = this.fit(r), u = this.useOf(id); return `<div class="selectionitem"><div data-inspect="${esc(id)}"><strong>${esc(r.title)}</strong><p class="tiny ${f.key}"><i class="fitdot"></i>${esc(f.label)}${u === 'excluded' ? ' · <span class="conflict">excluded in this project</span>' : u === 'required' ? ' · must include' : ''}</p></div><button class="text" data-remove="${esc(id)}" aria-label="Remove ${esc(r.title)}">×</button></div>`; }).join('') || '<p class="tiny muted">No plants selected.</p>'}`; }
  renderFoot() { const n = this.sel.size, req = this.usedAs('required').length, I = this.issues(), warn = I.filter((x) => x.warn), sub = this.$('footsub'), nm = (id) => this.row(id).title;
    this.$('footcount').textContent = (this.single ? (n ? nm([...this.sel][0]) : 'No plant chosen') : `${n} selected`) + (req ? ` · ${req} required` : '');
    sub.className = warn.length ? 'warn' : ''; sub.textContent = I.length ? [...warn, ...I.filter((x) => !x.warn)].map((x) => x.text).join(' · ') : n ? (this.single ? this.fit(this.row([...this.sel][0])).label : [...this.sel].map(nm).join(' · ')) : this.single ? 'Choose one plant. The whole library stays visible.' : ''; sub.title = sub.textContent;
    this.$('done').disabled = !n; this.$('clear').disabled = !n; this.$('clear').hidden = this.single; this.$('cancel').hidden = !n; this.$('back').title = n ? 'Back, keeping the plants chosen here for the next opening' : 'Back to ' + this.backTo; }

  // ---------------------------------------------------------------- what the designer does
  inspect(id, k = null) { this.active = id; this.evidence = k; this._evNew = !!k; this.tray = false; this.render(); }
  toggleSel(id, on = !this.sel.has(id)) { if (!this.canSelect(id)) return; if (on) { if (this.single) this.sel.clear(); this.sel.add(id); if (this.relScope === 'related') this.relKeep.add(id); } else this.sel.delete(id); }
  toggleFav(id) { if (this.fav.has(id)) this.fav.delete(id); else this.fav.add(id); this.savePrefs(); }
  onClick(e) {
    if (e.target === this.$('modal')) return this.closeModal(); if (this.filterOpen && !e.target.closest('.filterwrap')) { this.filterOpen = false; this.renderFilters(); }
    if (this.dlg && e.target.closest('[data-pdb="mbody"]')) return this.onDialog(e);
    const t = e.target.closest('button,[data-inspect]'); if (!t || t.disabled) return; const d = t.dataset, S = this.S;
    if (d.fav) { this.toggleFav(d.fav); return this.render(); } if (d.addsel) { this.toggleSel(d.addsel); return this.render(); } if (d.remove) { this.sel.delete(d.remove); return this.render(); }
    if (d.evidence === 'conn') return this.inspect(d.plant);
    if (d.fitbed) { if (!this._scope0) { const c0 = this.ctx; this._scope0 = { scope: this.scope, label: (c0 && c0.label) || 'the whole scope' }; } this.scope = { kind: 'bed', bedId: d.fitbed }; return this.render(); }
    if (d.evidence) return this.inspect(d.plant, d.evidence); if (d.review) return this.review(this.row(d.review));
    if (d.sort) { this.setSort({ key: d.sort, dir: this.sort.key === d.sort ? -this.sort.dir : 1 }); return this.render(); }
    if (d.inspect) { if (e.target.closest('input,select')) return; return this.inspect(d.inspect); }
    if (d.view) { if (d.view === 'Custom') return this.openCustom(); S.view = d.view; S.viewBy = 'user'; S.cols = this.defaultCols(d.view); if (this.sort.key !== 'name' && this.sort.key !== 'rel' && this.sort.key !== 'opening' && this.sort.key !== 'conn' && !S.cols.includes(this.sort.key)) this.setSort({ key: 'name', dir: 1 }); return this.render(); }
    if (d.relscope) { this.setRelScope(d.relscope); return this.render(); }
    if (d.chip) { if (d.chip === 'selected') this.onlySel = false; else this.V.filters[d.chip] = this.V.filters[d.chip].filter((k) => k !== d.key); this.page = 1; return this.render(); }
    switch (d.pdb) {
      case 'back': case 'close': return this.finish('back');
      case 'cancel': return this.finish('cancel');
      case 'done': if (this.sel.size) this.finish('done', { ids: [...this.sel], detail: this.detail() }); return;
      case 'clear': this.sel.clear(); return this.render();
      case 'add': return this.openAdd();
      case 'filterbtn': this.filterOpen = !this.filterOpen; this.tray = false; this.renderTray(); return this.renderFilters();
      case 'closefilter': case 'donefilter': this.filterOpen = false; return this.renderFilters();
      case 'relclear': this.V.q = ''; this.$('search').value = ''; this.V.filters = { form: [], fit: [], pref: [] }; this.onlySel = false; this.page = 1; return this.render();
      case 'clearfilters': this.V.filters = { form: [], fit: [], pref: [] }; this.onlySel = false; this.page = 1; return this.render();
      case 'prev': this.page--; this.$('records').scrollTop = 0; return this.render();
      case 'next': this.page++; this.$('records').scrollTop = 0; return this.render();
      case 'closedetail': this.active = null; this.evidence = null; return this.render();
      case 'hideev': this.evidence = null; return this.renderSide();
      case 'selectiontoggle': this.tray = !this.tray; return this.renderTray();
      case 'closetray': this.tray = false; return this.renderTray();
      case 'fitscopeback': if (this._scope0) { this.scope = this._scope0.scope; this._scope0 = null; } return this.render();
      case 'relsort': this.setSort({ key: 'rel', dir: 1 }); this.page = 1; return this.render();
      case 'mclose': return this.closeModal();
      default:
    }
  }
  onChange(e) {
    const t = e.target, d = t.dataset, S = this.S; if (this.dlg && t.closest('[data-pdb="mbody"]')) return this.onDialogChange(e);
    if (d.select) { this.toggleSel(d.select, this.single ? true : t.checked); return this.render(); }
    if (d.project) { this.setUse(d.project, t.value); return this.render(); }
    if (d.favcheck) { this.toggleFav(d.favcheck); return this.render(); }
    if (d.filter) { if (d.filter === 'selected') this.onlySel = t.checked; else this.V.filters[d.filter] = t.checked ? [...new Set([...this.V.filters[d.filter], d.key])] : this.V.filters[d.filter].filter((k) => k !== d.key); this.page = 1; return this.render(); }
    if (d.pdb === 'selectall') { const size = S.size, rows = this.filtered().slice((this.page - 1) * size, this.page * size); for (const r of rows) this.toggleSel(r.id, t.checked); return this.render(); }
    if (d.pdb === 'hints') { S.hints = t.checked; return this.render(); }
    if (d.pdb === 'pagesize') { S.size = Number(t.value) || 25; this.page = 1; return this.render(); }
  }

  // ---------------------------------------------------------------- dialogs
  modal(kind, title, html, cls = '') { this.dlg = kind; this.filterOpen = false; this.renderFilters(); const D = this.el.querySelector('.dialog'); D.className = 'dialog ' + cls; D.setAttribute('aria-label', title); this.$('mtitle').textContent = title; this.$('mbody').innerHTML = html; this.$('modal').hidden = false; this._dlgBack = document.activeElement; this.$('mclose').focus(); }
  closeModal() { this.dlg = null; this.draft = null; this.$('modal').hidden = true; this.$('mbody').innerHTML = ''; try { if (this._dlgBack && this.el.contains(this._dlgBack)) this._dlgBack.focus(); } catch { /* the opener was redrawn */ } }
  // the four kinds of ground as one small bar: known to fit · fits what is known · known not to fit · (the rest) nothing known
  fitBar(f) { if (f.fits === undefined) return '<i class="fitdot"></i>'; const w = (v) => `width:${Math.round(v * 1000) / 10}%`; return `<span class="fitbar" aria-hidden="true"><i class="s" style="${w(f.sup)}"></i><i class="p" style="${w(f.part)}"></i><i class="n" style="${w(f.no)}"></i></span>`; }
  // bed by bed, with each bed's own priority: where it fits, where it is known not to, where nothing is known. One bed can be read alone.
  fitBeds(f) { const B = f.beds || []; if (B.length < 2) return ''; return `<table class="fitbeds" data-pdb="fitbeds"><caption>Bed by bed</caption>${B.map((b) => `<tr><th><button class="text" data-fitbed="${esc(b.bedId)}" title="Read site compatibility on this bed alone">${esc(b.name)}</button>${b.priority ? `<small>${esc(b.priority)} · ${fmt(Math.round(b.areaM2))} m²</small>` : `<small>${fmt(Math.round(b.areaM2))} m²</small>`}</th><td>${this.fitBar(b)}</td><td>${[b.sup + b.part > 0.005 ? `fits ${pc(b.sup + b.part)} %` : null, b.no > 0.005 ? `not ${pc(b.no)} %` : null, b.unk > 0.005 ? `not known ${pc(b.unk)} %` : null].filter(Boolean).join(' · ') || 'not known'}</td></tr>`).join('')}</table>`; }
  review(r) { if (!r) return; const f = this.fit(r);
    this.modal('review', 'Review the site conflict', `<p><b>${esc(r.title)}</b> · ${esc(f.why)}</p><div class="options"><button data-opt="match">Show plants that fit<small>Sets the Site compatibility filter to Match and Fits what is known; your selection and the view stay.</small></button><button data-opt="keep" data-id="${esc(r.id)}">Keep my selection<small>${esc(r.title)} stays selected and the conflict is passed on with it.</small></button></div><p class="muted tiny">Nothing is swapped for you.</p>`); }
  // FINAL IMPLEMENTATION (U03): one Add plant, two ways. AI assisted hands the designer's words to the connected model through the stage's
  // own turn (runMixTurn → previewKnowledge): an unknown name is prepared as a new plant, a known one gets statements, every statement
  // waits as unverified under "To confirm" and nothing is kept before the designer confirms. Offline it says so and sends nothing.
  // Manual adds a record through the store's own event (add_plant); a name the base already holds opens that record instead.
  openAdd(tab = null) {
    let pv = null; try { pv = this.mx.ui.provider.describe(); } catch { pv = null; } const live = !!(pv && pv.live), in03 = this.mx.ui.S.step === 'mix', can = live && in03;
    const t = this.addTab = tab || this.addTab || (can ? 'ai' : 'manual');
    const seg = `<div class="addseg" role="tablist" aria-label="How to add">${[['ai', 'AI assisted'], ['manual', 'Manual']].map(([k, l]) => `<button type="button" role="tab" data-addtab="${k}" aria-selected="${t === k}" class="${t === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    const ai = `<form data-pdb="aiform"><label class="field">Plant name, or what you know about it<textarea data-pdb="aitext" rows="4" maxlength="2000" placeholder="A botanical name, or a note on where it grows, its size, what it needs, a source you trust…">${esc(this.aiText || '')}</textarea></label>${!live ? '<p class="tiny formmsg offline" data-ai-offline="">AI is offline: nothing is sent and nothing is filled in. Add the plant with Manual.</p>' : !in03 ? '<p class="tiny formmsg offline" data-ai-offline="elsewhere">AI assisted entry runs in 03 Planting Strategy, where its review waits for you. Add the plant with Manual here.</p>' : '<p class="muted tiny">The assistant finds the plant in the database or prepares it as new, and prepares what your words state. You review it under “To confirm”; nothing is kept before you confirm, and what is not stated stays unknown.</p>'}<p class="tiny formmsg" data-pdb="aimsg" role="status"></p><div class="addfoot">${live ? '' : '<button type="button" class="text" data-addtab="manual">Use Manual</button>'}<button class="primary" type="submit" ${can ? '' : 'disabled'}>Prepare for review</button></div></form>`;
    const man = `<form data-pdb="newform"><label class="field">Plant name<input data-pdb="newname" required maxlength="120" placeholder="Botanical name, or the name you work with"></label><label class="field">Common name (optional)<input data-pdb="newcommon" maxlength="100"></label><label class="field">Growth form<select data-pdb="newform-gf"><option value="">Not stated</option><option value="tree">Tree</option><option value="shrub">Shrub</option><option value="forb">Herbaceous perennial</option><option value="grass">Grass</option><option value="sedge">Sedge</option><option value="fern">Fern</option><option value="bulb">Bulb</option></select></label><p class="muted tiny">Your own record in the database. Every other attribute stays unknown until a record is supplied.</p><p class="tiny formmsg" data-pdb="newmsg" role="status"></p><div class="addfoot"><button class="primary" type="submit">Add to database</button></div></form>`;
    this.modal('add', 'Add plant', seg + (t === 'ai' ? ai : man), 'adddialog');
    if (t === 'ai') { this.$('aiform').addEventListener('submit', (e) => { e.preventDefault(); this.aiAdd(); }); const ta = this.$('aitext'); ta.addEventListener('input', () => { this.aiText = ta.value; }); ta.focus(); }
    else { this.$('newform').addEventListener('submit', (e) => { e.preventDefault(); this.addPlant(); }); this.$('newname').focus(); } }
  aiAdd() { const text = (this.$('aitext').value || '').trim(), msg = this.$('aimsg'), mx = this.mx; if (!text) { msg.textContent = 'Write a plant name or what you know about it first.'; return; }
    let pv = null; try { pv = mx.ui.provider.describe(); } catch { pv = null; } if (!pv || !pv.live || mx.ui.S.step !== 'mix') { msg.textContent = 'AI is offline: nothing was sent.'; return; }
    const framed = `Database · Add plant. The designer wants this plant in the plant database, or more knowledge on it if the database already holds it. Their words: “${text}”. Resolve the name first. Prepare only what their words state, with previewKnowledge on that plant (a name the database does not hold becomes a new plant in the same turn). Every value they did not state stays unknown. Do not propose a mix and do not change one.`;
    this.aiText = ''; this.closeModal(); this.finish('back'); mx.ui.ai.drafts.mix.text = framed; return mx.send(); }
  // a new plant enters by the store's own event (add_plant), as one undoable turn of the mix session
  addPlant() { const name = this.$('newname').value.trim(), common = this.$('newcommon').value.trim(), gf = this.$('newform-gf').value, msg = this.$('newmsg'); if (!name) return;
    const r = this.st.resolve(name); if (r && (r.status === 'known' || (r.matches || []).length === 1) && this.byId.has(this.st.plantId(r.matches[0]) || r.matches[0])) { const id = this.st.plantId(r.matches[0]) || r.matches[0], row = this.row(id); msg.innerHTML = `Already in the database as <b>${esc(row ? row.title : id)}</b>. No second record is made. <button type="button" class="text" data-existing="${esc(id)}">Open its record</button> to add knowledge to it.`; return; }
    const ev = { type: 'add_plant', plant: { name, commonNames: common ? [common] : [], growthForm: gf || null } }, pv = this.st.preview(ev); if (!pv.ok) { msg.textContent = pv.errors[0].message.replace(/^"/, '“').replace(/" is/, '” is'); return; }
    try { this.mx.s.apply({ label: `add ${name} to the plant library`, knowledge: [ev] }); this.mx.save(); } catch (x) { msg.textContent = x.message || 'The plant could not be added.'; return; }
    this.V.q = ''; this.$('search').value = ''; this.V.filters = { form: [], fit: [], pref: [] }; this.onlySel = false; this.closeModal(); this.rows(); this.active = pv.event.plant.id; this.evidence = 'status'; const i = this.filtered().findIndex((x) => x.id === this.active); this.page = i < 0 ? 1 : Math.floor(i / this.S.size) + 1; this.render(); try { this.mx.ui.refresh(); } catch { /* the stage underneath redraws on its next change */ } }
  openCustom() { const S = this.S, saved = !Object.hasOwn(DEFAULTS, S.view); this.draft = { cols: this.cols().slice(), sort: this.sort.key === 'rel' || this.sort.key === 'opening' ? { key: 'name', dir: 1 } : { ...this.sort }, name: saved ? S.view : S.custom.name }; this.modal('custom', 'Customize view', '<div data-pdb="custombody"></div>', 'customdialog'); this.renderCustom(); }
  captureDraft() { const n = this.$('viewname'), k = this.$('sortkey'); if (n) this.draft.name = n.value; if (k) this.draft.sort = { key: k.value, dir: Number(this.$('sortdir').value) === -1 ? -1 : 1 }; }
  normalView(v, name) { const a = Array.isArray(v) ? { cols: v } : v || {}; return { name, cols: [...new Set((Array.isArray(a.cols) ? a.cols : DEFAULTS.Custom).filter((k) => Object.hasOwn(FIELDS, k)))], sort: { key: a.sort && (a.sort.key === 'name' || Object.hasOwn(FIELDS, a.sort.key)) ? a.sort.key : 'name', dir: a.sort && a.sort.dir === -1 ? -1 : 1 } }; }
  renderCustom() {
    const d = this.$('custombody'), D = this.draft, views = this.prefs.views, inh = this.inherited(); if (!d) return; if (D.sort.key !== 'name' && !D.cols.includes(D.sort.key)) D.sort = { key: 'name', dir: 1 };
    d.innerHTML = `<div class="customhead"><div><label class="tiny muted" for="pdb-savedviews">Saved views</label><select id="pdb-savedviews" data-pdb="savedviews"><option value="">Choose a saved view</option>${Object.keys(views).map((n) => `<option value="${esc(n)}" ${D.name === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>${Object.hasOwn(views, D.name) ? '<button class="text" data-pdb="deleteview">Delete this view</button>' : ''}<button data-pdb="resetcustom">Reset to ${inh}</button></div>
<div class="customcolumns"><section><h3>Visible fields</h3><p class="tiny muted">Drag to reorder columns.</p><div class="fieldlist"><div class="fieldrow fixedfield"><span>▣</span><strong>Plant name</strong><small>Fixed</small></div>${D.cols.map((k, i) => `<div class="fieldrow" draggable="true" data-drag="${k}"><span class="grip" title="Drag to reorder">⠿</span><span>${FIELDS[k]}</span><button data-move="-1" data-k="${k}" ${i === 0 ? 'disabled' : ''} aria-label="Move ${FIELDS[k]} up">↑</button><button data-move="1" data-k="${k}" ${i === D.cols.length - 1 ? 'disabled' : ''} aria-label="Move ${FIELDS[k]} down">↓</button><button data-del="${k}" aria-label="Remove ${FIELDS[k]}">×</button></div>`).join('')}</div></section>
<section><h3>Available fields</h3><p class="tiny muted">Add the attributes you want to see.</p><div class="fieldlist availablefields">${Object.keys(FIELDS).filter((k) => !D.cols.includes(k)).map((k) => `<button data-addfield="${k}"><span>${FIELDS[k]}</span><span>+</span></button>`).join('') || '<p class="tiny muted">All fields are visible.</p>'}</div></section></div>
<div class="customsort"><div><label class="tiny muted" for="pdb-sortkey">Sort plants by</label><select id="pdb-sortkey" data-pdb="sortkey">${['name', ...D.cols].map((k) => `<option value="${k}" ${D.sort.key === k ? 'selected' : ''}>${k === 'name' ? 'Plant name' : FIELDS[k]}</option>`).join('')}</select></div><div><label class="tiny muted" for="pdb-sortdir">Order</label><select id="pdb-sortdir" data-pdb="sortdir"><option value="1" ${D.sort.dir === 1 ? 'selected' : ''}>Ascending</option><option value="-1" ${D.sort.dir === -1 ? 'selected' : ''}>Descending</option></select></div></div>
<div class="customsave"><div><label class="tiny muted" for="pdb-viewname">View name</label><input id="pdb-viewname" data-pdb="viewname" maxlength="40" value="${esc(D.name)}"></div><button data-pdb="savecustom">Save view</button><button class="primary" data-pdb="applycustom">Apply view</button></div><p class="tiny muted custommsg" data-pdb="custommsg">Views change visible knowledge, not the Phase 02 priority.</p>`;
    d.querySelectorAll('[data-drag]').forEach((row) => {
      row.ondragstart = (e) => { this.captureDraft(); this.dragging = row.dataset.drag; e.dataTransfer.setData('text/plain', this.dragging); e.dataTransfer.effectAllowed = 'move'; };
      row.ondragover = (e) => { e.preventDefault(); row.classList.add('dragtarget'); }; row.ondragleave = () => row.classList.remove('dragtarget');
      row.ondrop = (e) => { e.preventDefault(); const from = D.cols.indexOf(this.dragging), to = D.cols.indexOf(row.dataset.drag); if (from >= 0 && to >= 0 && from !== to) { D.cols.splice(from, 1); D.cols.splice(to, 0, this.dragging); } this.dragging = null; this.renderCustom(); };
      row.ondragend = () => { this.dragging = null; d.querySelectorAll('.dragtarget').forEach((x) => x.classList.remove('dragtarget')); }; });
  }
  onDialog(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const x = b.dataset, S = this.S;
    if (this.dlg === 'add') { if (x.addtab) return this.openAdd(x.addtab); if (x.existing) { const id = x.existing; this.closeModal(); this.active = id; this.evidence = null; const i = this.filtered().findIndex((r) => r.id === id); if (i < 0) { this.V.q = ''; this.$('search').value = ''; this.V.filters = { form: [], fit: [], pref: [] }; } const j = this.filtered().findIndex((r) => r.id === id); this.page = j < 0 ? 1 : Math.floor(j / this.S.size) + 1; return this.render(); } return; }
    if (this.dlg === 'review') { if (x.opt === 'match') { this.closeModal(); this.V.filters.fit = ['match', 'known']; this.page = 1; return this.render(); } if (x.opt === 'keep') { this.toggleSel(x.id, true); this.closeModal(); return this.render(); } return; }
    if (this.dlg !== 'custom') return; this.captureDraft(); const D = this.draft;
    if (x.addfield) { D.cols.push(x.addfield); return this.renderCustom(); } if (x.del) { D.cols = D.cols.filter((k) => k !== x.del); return this.renderCustom(); }
    if (x.move) { const i = D.cols.indexOf(x.k), j = i + Number(x.move); if (j >= 0 && j < D.cols.length) { [D.cols[i], D.cols[j]] = [D.cols[j], D.cols[i]]; this.renderCustom(); } return; }
    if (x.pdb === 'resetcustom') { D.cols = this.defaultCols(this.inherited()); D.sort = { key: 'name', dir: 1 }; return this.renderCustom(); }
    if (x.pdb === 'deleteview') { const n = D.name; delete this.prefs.views[n]; this.savePrefs(); if (S.view === n) { S.view = 'Custom'; } D.name = S.custom.name; return this.renderCustom(); }
    if (x.pdb === 'applycustom' || x.pdb === 'savecustom') { const save = x.pdb === 'savecustom', n = D.name.trim();
      if (save && (!n || RESERVED.includes(n))) { this.$('custommsg').textContent = 'Choose a unique custom view name.'; return; }
      S.custom = { cols: D.cols.slice(), sort: { ...D.sort }, name: n || 'My view' }; if (save) { this.prefs.views[n] = { cols: D.cols.slice(), sort: { ...D.sort } }; this.savePrefs(); }
      S.cols = D.cols.slice(); this.setSort({ ...D.sort }); S.view = save ? n : 'Custom'; S.viewBy = 'user'; this.page = 1; this.closeModal(); return this.render(); }
  }
  onDialogChange(e) { if (this.dlg === 'custom' && e.target.dataset.pdb === 'savedviews' && e.target.value && Object.hasOwn(this.prefs.views, e.target.value)) { this.draft = this.normalView(this.prefs.views[e.target.value], e.target.value); this.renderCustom(); } }
}
