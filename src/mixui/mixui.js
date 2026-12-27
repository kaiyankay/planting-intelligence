// Phase 03.2 · "Intention & Mix" inside the same workspace: the third project stage, on the same site, camera and selection.
//
// This file draws nothing of its own invention. Every mix, check, relation, month and area it shows is read from the R1 engine
// (src/mix: MixSession over the Spatial Design output of this very workspace and the knowledge store). Every change goes
// through a turn of that session: previewed, applied whole or not at all, undone as one step.
//
// R3.1 CORRECTIVE: the stage is drawn as the confirmed review page (planting_intelligence_review_R3_1.html and its delta
// reference): the shared top bar, a step bar with the design scope, and below it one of four steps. Layout and component
// structure are the review page's; every name, number, state and map on the page comes from the engine, the knowledge base and
// the Spatial Design output.
//   view 'site'     1 INTENTION   one card over the dimmed site: the words, a reference image, four planting systems, Discover
//   view 'board'    2 DISCOVER    strategies as cards (plan + form, roles, fit); a card opens the STRATEGY DETAIL, still here
//   view 'focus'    3 CUSTOMIZE   one screen: the community (drawings, ratio, plants, season, site fit) + Plant knowledge
//   view 'palette'  4 MY PALETTE  the saved communities as compact cards under their planting system; Compare
//   pending         one trial of a change (Original / Trial): Apply, Save both, Discard, Undo, History
//
// A MODEL IS REACHED ONLY THROUGH THE LOCAL SERVER, when its owner has switched it on (Final AI Integration). Then a sentence in
// the bar starts one bounded turn (src/mixui/live.js): what comes back are draft proposals on the board and ONE review of every
// change it prepared (`review`), for the designer to confirm. On the public page there is no server: the bar says "AI not
// enabled" and never answers. Two honest routes exist without a model: composing and editing by hand, and STARTING POINTS (src/mixui/starters.json): a sentence, a hand-written reading of it and whole mixes written offline
// from plants the public seed holds, fed through the same engine path as any proposal and labelled as examples, not AI.
// With ?demo=fixtures the test inputs of the development harness are listed as well.
import { plantRef, refFigureHtml, nameLinesHtml, commonBasisText } from '../mix/plantref.js';
import { storageFor } from '../project/space.js';
import { seedOf as spaceSeed } from '../project/seed.js';
import { siteOf } from '../project/sites.js';
import { createMixEngine, fixtureAdapter, plantFacts, regionalEvidence, coverageOf, MONTHS, MixError, buildReview, previewPart, applyPart, reviewStale, deriveViews, completeness, slug } from '../mix/index.js';
import * as MIX from '../mix/index.js';
import { sceneModel, section, plan, specimen, specimenOfForm, glyph, shareBarHtml, formOf, FORMS, MODE_WORD } from './forms.js';
import { runMixTurn, mixLimits } from './live.js';
import { icon } from '../design/panels.js';
import { topBar } from '../project/flow.js';
import { SYSTEM_IDS, SYSTEM_TITLE, SYSTEM_FORMS, SYSTEM_USE, systemSketch, BASIS_WORD, REL_WORD, REL_NOTE, systemsOf, systemOf, rolesWithPlants, systemTree } from './r31.js';
import { traceData, renderTrace, renderDerivation, seasonStrip } from './trace.js';
import { LOCAL_RE } from '../compose/shared.js';
import { buildCandidates, directionAsks } from '../mix/candidates.js';
import { readPlantChoices, checkPlantChoices } from '../mix/prefs.js';
import { replacementsFor } from '../mix/assist.js';
import { installRecipe, ARR_NAME } from './recipe.js';

export const MIX_TABS = [['composition', 'Composition'], ['season', 'Season'], ['relationships', 'Relationships'], ['conditions', 'Site fit'], ['sources', 'Knowledge']];
const VIEW_WORD = { site: 'Intention', board: 'Discover', focus: 'Customize', palette: 'My Palette' };
const STATE_WORD = { invalid: 'Not readable', concept: 'Sizes incomplete', provisional: 'Sizes provisional', validated_input: 'Sizes confirmed' };
const SUIT_WORD = { known_mismatch: 'Known not to fit', partial_mismatch: 'Known not to fit on part of the scope', provisional_concept: 'Fit unverified', no_known_mismatch: 'No known mismatch' };
// the same four states on a card, after the area of the target place
const FIT_SHORT = { known_mismatch: 'plants known not to fit', partial_mismatch: 'plants known not to fit on part of it', provisional_concept: 'plant fit unverified', no_known_mismatch: 'no known plant mismatch' };
// R2 · the arrangement of a mix in the words of the page; the geometry itself is chosen in Composition (stage 04)
// The three arrangements an older mix may carry, in the words of the page. Named here and not imported: the placement kind is
// leaving the mix contract (R3.1), and this page must not depend on what the engine still exports about it.
const ARRANGEMENTS = ['area_fill', 'points', 'row'], ARR_WORD = { area_fill: 'Area', points: 'Pattern', row: 'Row' }, arrangementLabel = (k) => ARR_WORD[k] || 'not set';
const memberOrderOf = (m) => { try { return typeof MIX.memberOrderOf === 'function' ? MIX.memberOrderOf(m) : null; } catch { return null; } };
const ARR_CAPS = { area_fill: ['Form', 'Concept plan'], points: ['Form', 'Concept plan · earlier preference: pattern'], row: ['Form · along a line', 'Concept plan · earlier preference: row'], other: ['Form', 'Concept plan'] };
const arrOf = (m) => (m.placementRules && m.placementRules.pattern) || null, arrKnown = (m) => ARRANGEMENTS.includes(arrOf(m)), drawArr = (m) => (arrKnown(m) ? arrOf(m) : 'area_fill'), rs = (m) => m.validation.ruleState || m.validation.placementState;
// R3.1 · AREA / PATTERN / ROW IS NOT A PROPERTY OF A MIX. It is chosen for each placement in Composition (stage 04), and the same
// mix can be placed in different ways. What this stage still says about readiness is about the sizes and spacing of the plants
// only: a blocker that is about an arrangement is not counted here. A pattern an older mix carries is shown as a note at most.
const ARR_BLOCK = /arrangement|memberOrder|pointPattern|order along the line|order over the points|centreline|has no reader/i;
const sizesOf = (m) => { const v = m.validation, all = v.ruleBlockers || v.parameterBlockers || v.blockers || [], blockers = all.filter((b) => !ARR_BLOCK.test(b)), st = rs(m); return { blockers, state: st === 'invalid' && (v.structuralBlockers || []).some((b) => !ARR_BLOCK.test(b)) ? 'invalid' : blockers.length ? 'concept' : (v.assumed || []).length ? 'provisional' : 'validated_input' }; };
const METHOD_WORD = { knowledge_candidate: 'Candidate · built by rule, not AI', manual: 'Made by hand', deterministic_prototype: 'Offline prototype · not AI', test_fixture: 'Example · hand-authored, not AI', live_model: 'Proposed by a model, checked by the engine' };
const FIELD_FORMS = { exposure: 'light', water_drainage: 'water', mature_spread: 'range', mature_height: 'range', hardiness_zone: 'zone', regional_selection: 'text', seasonal_interest: 'months' };
const m2 = (v) => (Math.round(v * 10) / 10).toFixed(1);
// the level of a regional record in plain words (the engine's words are identifiers)
const LEVELS = { selection: 'a regional selection programme', inventory: 'the public inventory of the region', description: 'described for the region', user_record: 'your own record', origin_only: 'origin only', sightings: 'sightings only', mention_only: 'a mention only', none: 'none' };
const lvl = (k) => LEVELS[k] || String(k || 'none').replace(/_/g, ' ');
const pct = (v) => Math.round(v * 100) + ' %';
const put = (el, ...kids) => { for (const k of kids.flat(3)) if (k != null && k !== false) el.append(k.nodeType ? k : document.createTextNode(k)); return el; };
const svg = (str, cls = '') => { const d = document.createElement('div'); d.className = 'svgw ' + cls; d.innerHTML = str; return d; };
const svgs = (str, cls = '') => { const d = document.createElement('span'); d.className = 'svgi ' + cls; d.innerHTML = str; return d; };
// display only: the short name of a mix or a plant (the full name stays in the data and in the title)
const shortName = (n) => String(n || '').split(' · ')[0].replace(/ var\..*$/, '');
// a candidate is named `System · Direction`: under the system's own heading the direction is the name that tells the cards apart
const nameIn = (m, sys) => { const p = String(m.name || '').split(' · '); return p.length > 1 && sys && p[0].toLowerCase() === String(sys.name).toLowerCase() ? p.slice(1).join(' · ').replace(/ var\..*$/, '') : shortName(m.name); };
const shareOf = (x) => (x.proportion && typeof x.proportion.value === 'number' ? x.proportion.value : typeof x.countShare === 'number' ? x.countShare : typeof x.weight === 'number' ? x.weight : null);
const seedOf = (m) => m.members.map((x) => x.plantId).join('+');
const html = (str) => { const d = document.createElement('div'); d.innerHTML = str; return d.firstChild; };
const cap = (t) => { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); };
// a model's closing text as plain words: the note under the bar shows text, not Markdown
const plain = (t) => (t ? String(t).replace(/\*\*|__|`/g, '').replace(/(^|\s)[*_]([^*_\n]+)[*_](?=[\s.,;:)]|$)/g, '$1$2').replace(/^\s*[-•]\s+/gm, '').replace(/^#+\s*/gm, '').replace(/\s*\n+\s*/g, ' ').trim() : t);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));


export function initMixUI(ui) { installRecipe(MixUI); return new MixUI(ui); }

class MixUI {
  constructor(ui) {
    this.ui = ui; this.engine = null; this.ready = false; this.error = null;
    // children may be nested lists (a table row with its form, a group with its buttons): flattened here, whatever the shell's helper does
    this.h = (tag, attrs, ...kids) => ui.h(tag, attrs, ...kids.flat(4));
    this.view = 'site'; this.sub = 'landing'; this.tab = 'composition'; this.pending = null; this.note = null;
    this.demo = ui.Q.get('demo') === 'fixtures'; this.FIX = null; this.PFIX = null; this.demoRun = null; this.ST = null; this.from = 'board'; this.lastOpen = null;
    // the chosen planting system (optional inspiration), the open dialog, the plant finder, the selected pair of plants, what Discover last showed
    this.know = null; this.system = null; this.scopeOpen = false; this.modal = null; this.fd = null; this.pair = null; this.disc = null; this.words = ''; this.handScope = null; this.obs = null; this.cardInfo = new Map(); this._facts = null; this.folds = {}; this.fitOpen = false;
    this.chrome = this.h('div', { id: 'mixchrome', class: 'mx', hidden: true }); this.emptyEl = this.h('div', { id: 'mixempty', class: 'mx', hidden: true });
    this.board = this.h('section', { id: 'mixboard', class: 'mx', 'aria-label': 'Planting Strategy', hidden: true });
    this.modalEl = this.h('div', { id: 'mixmodal', class: 'mx', hidden: true });
    // Final AI Integration: everything a model turn prepared, in one place, waiting for the designer
    this.review = null; this.heldAccept = 'all'; this.abort = null; this.progress = null; this.reviewEl = this.h('aside', { id: 'mixreview', class: 'mx', 'aria-label': 'To confirm', hidden: true });
    ui.app.append(this.chrome, this.emptyEl, this.board, this.reviewEl, this.modalEl);
    this.modalEl.addEventListener('mousedown', (e) => { if (e.target === this.modalEl && !this.pending) this.closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.S.step === 'mix' && (this.modal || this.scopeOpen) && !this.pending) { e.preventDefault(); this.closeModal(); } });
    document.addEventListener('mousedown', (e) => { if (this.scopeOpen && !e.target.closest('.scopebuttons')) { this.scopeOpen = false; this.ui.refresh(); } });
    this.stopBtn = this.h('button', { class: 'btn', 'data-ai-stop': '', hidden: true, title: 'Gives the request up. Its answer is dropped and nothing is applied.', onclick: () => this.stop() }, 'Stop');
    queueMicrotask(() => { if (ui.ai && ui.ai.sendBtn) ui.ai.sendBtn.before(this.stopBtn); });
    this._load();
  }
  get s() { return this.engine ? this.engine.session : null; }
  get store() { return this.engine.store; }
  async _load() {
    try {
      const storage = storageFor(this.ui.Q);
      // ?layers=public: the tracked public seed alone, without the local knowledge layers (what a public checkout has)
      this.engine = await createMixEngine({ workspace: this.ui.ws, base: './', storage, provider: this.ui.provider, region: (siteOf(this.ui.Q) || {}).regionDoc || null, layers: this.ui.Q.get('layers') === 'public' ? false : undefined, extraLayers: (spaceSeed(this.ui.Q) || {}).layers || (siteOf(this.ui.Q) || {}).knowledge || null });      // a seeded space's layers, else those its site comes with (sites.js)
      this.s.setPlantChoices(() => this.plantPrefs());   // GATE B · F03: the same choices travel with every AI request of this stage
      try { this.ST = await (await fetch('./src/mixui/starters.json')).json(); } catch { this.ST = null; }
      try { const r = await fetch('./data/knowledge/system_directions.json'); this.DIR = r.ok ? await r.json() : null; } catch { this.DIR = null; }
      if (this.DIR && Object.keys(this.store.cases).length) this.DIR = { ...this.DIR, cases: this.store.casesFor(this.DIR) };      // cases a knowledge layer of this space names, after the public ones
      if (this.demo) { this.FIX = await (await fetch('./tests/fixtures/mix-intent-fixtures.json')).json(); this.PFIX = await (await fetch('./tests/fixtures/mix-proposal-fixtures.json')).json(); }
      try { this.s.load(); } catch (e) { this.note = { kind: 'warn', text: 'The mixes saved in this browser could not be read and were left alone: ' + e.message }; }
      this._uiStore = storage; this._restore();
      this.ready = true; if (this.ui.S.step === 'mix') this.enter(null); this.ui.refresh();
    } catch (e) { this.error = e.message || String(e); this.ui.refresh(); }
  }
  // WHERE THE DESIGNER WAS in this stage (the step, the workspace of Intention, the planting system, the open community, the words):
  // kept in this browser beside the mixes, so a reload comes back to the same place. A view, never a design decision.
  _remember() { const st = this._uiStore, s = this.s; if (!st || !s) return; const v = JSON.stringify({ view: this.view, sub: this.sub, system: this.system || null, mode: this.discMode || null, open: s.openMixId || this.lastOpen || null, openName: (s.openMixId && s.mix(s.openMixId) && s.mix(s.openMixId).name) || null, openRev: (s.openMixId && s.mix(s.openMixId) && s.mix(s.openMixId).revision) || null, words: this.words || '' }); if (v === this._uiSaved) return; this._uiSaved = v; try { st.setItem('planting-intelligence.mixui.' + this.engine.region.siteId, v); } catch { /* the view is a convenience */ } }
  _restore() { const st = this._uiStore, s = this.s; if (!st || !s) return; let v = null; try { v = JSON.parse(st.getItem('planting-intelligence.mixui.' + this.engine.region.siteId) || 'null'); } catch { v = null; } if (!v) return;
    this.sub = ['methods', 'open'].includes(v.sub) ? v.sub : 'landing'; this.words = typeof v.words === 'string' ? v.words : ''; if (v.system && this.store.structure(v.system)) this.system = v.system; this.discMode = v.mode || null;
    if (v.open && s.mix(v.open)) this.lastOpen = v.open;
    if (v.view === 'focus' && v.open && s.mix(v.open)) { try { s.open(v.open); this.view = 'focus'; this.from = s.palette.includes(v.open) ? 'palette' : 'board'; } catch { this.view = 'site'; } }
    else if (v.view === 'palette') this.view = 'palette';
    // a candidate that was open in Customize but not added to the palette is not stored either: the candidates are built again and
    // the same one is opened again when nothing had been changed on it; a changed one is said to be gone, never shown as kept
    else if (v.view === 'focus' && v.openName) this._reboard = { system: this.system || null, mode: this.discMode, reopen: { name: v.openName, rev: v.openRev } };
    else if (v.view === 'board') this._reboard = { system: this.system || null, mode: this.discMode };      // the candidates are not stored: they are built again by the same rules
  }
  save() { if (!this.s) return; if (!this.s.save() && this.s.storage) this.note = { kind: 'warn', text: 'Could not save to this browser (storage full or blocked). Export the palette to keep your work.' }; }
  // ---- entering and leaving the stage: the site, the camera and the selection stay; the scope is the one handed over from
  // Spatial Design (a zone, a class across beds, selected beds), else the bed that was selected there, else the one of the last visit
  useScope(scope) { this.handScope = scope ? JSON.parse(JSON.stringify(scope)) : null; }
  enter(from) {
    if (!this.ready) return; const s = this.s, ui = this.ui; this.stale = s.refresh(); this.pending = null; this.modal = null; if (!this.camBefore) this.camBefore = ui.scene.getCamera(); this.fitTick = (this.fitTick || 0) + 1;
    const beds = s.out.beds; if (!beds.length) { this.view = 'site'; return; }
    const sel = ui.selBed && beds.some((b) => b.bedId === ui.selBed) ? { kind: 'bed', bedId: ui.selBed } : null, hand = this.handScope; this.handScope = null;
    try { if (hand) s.setScope(hand); else if (sel && from) s.setScope(sel); else s.setScope(s.scope); } catch { s.setScope({ kind: 'allBeds' }); }
    if (hand) { this.view = 'site'; this.sub = 'landing'; s.openMixId = null; s.memberId = null; this._reboard = null; }
    if (s.openMixId && !s.mix(s.openMixId)) { s.openMixId = null; s.memberId = null; }
    if (this.view === 'focus' && !s.openMixId) this.view = 'site';
    if (this.view === 'board' && !s.proposals.length) this.view = 'site';
    if (this.lastOpen && !s.mix(this.lastOpen)) this.lastOpen = null;
    if (this._reboard) { const b = this._reboard; this._reboard = null; if (!ui.provider.describe().live && this.view === 'site' && !s.proposals.length) queueMicrotask(() => { this.system = b.system; this.discMode = b.mode; ui.ai.drafts.mix.text = this.words || ''; Promise.resolve(this.discover()).then(() => { if (ui.ai.drafts.mix.text === (this.words || '')) ui.ai.drafts.mix.text = ''; if (!b.reopen) { this.ui.refresh(); return; } const m = this.s.proposals.find((x) => x.name === b.reopen.name); if (m && m.revision === b.reopen.rev) this.open(m.id, 'board'); else { this.note = { kind: 'warn', text: `“${b.reopen.name}” was a candidate with changes that had not been added to My Palette, so they were not kept. The candidates were built again.` }; this.ui.refresh(); } }); }); }
  }
  leave() { if (this.camBefore) { this.ui.cam.target = null; this.ui.scene.setCamera(this.camBefore); if (this.ui.scene._after) this.ui.scene._after(); this.camBefore = null; this.fitKey = null; }
    this.pending = null; this.modal = null; this.scopeOpen = false; this.board.hidden = true; this.reviewEl.hidden = true; this.chrome.hidden = true; this.emptyEl.hidden = true; this.modalEl.hidden = true; this.ui.app.dataset.mixview = ''; this.ui.app.dataset.mixempty = ''; }
  act(fn, ok = null) { try { const r = fn(); this.note = ok ? { kind: 'info', text: ok } : null; this.save(); this.ui.refresh(); return r; } catch (e) { if (!(e instanceof MixError)) throw e; this.note = { kind: 'warn', text: e.message, code: e.code }; this.ui.refresh(); return null; } }
  setScope(scope) { this.scopeOpen = false; const r = this.act(() => { this.s.setScope(scope); this.fitTick = (this.fitTick || 0) + 1; return true; }); if (r && this.view === 'board') this.discover(); }
  closeModal() { this.modal = null; this.scopeOpen = false; this.fd = null; this.ui.refresh(); }
  // a confirmed decision of this stage travels with the project (the same conversation in every stage)
  say(text) { try { if (this.ui.project && this.ui.project.note) this.ui.project.note('mix', text); } catch { /* the project log is a convenience */ } }
  keep(id, ok = 'Saved to My Palette.') { const r = this.act(() => this.s.keep(id), ok); if (r) this.say(`Saved “${shortName(r.name)}” to My Palette`); return r; }
  // a click on the site canvas while in this stage: a bed becomes the scope (focus only: nothing is assigned)
  // the designer's plant choices, as the candidate builder reads them: Must include / Exclude of this project (Database, Project use) and
  // the personal favourites kept in this browser. Read at the moment candidates are built; changing them and discovering again rebuilds.
  // GATE B · F03: one reader (src/mix/prefs.js) for the rule path and the AI-assisted path
  plantPrefs() { const P = this.ui.project; let ls = null; try { ls = storageFor(this.ui.Q); } catch { ls = null; }      /* the favourites of THIS project space (database.js writes them there) */ return readPlantChoices((P && P.d && P.d.plantUse) || {}, ls); }
  // GATE B · F03: the same check on what a model handed in: a Must include left out is said with the mixes, never added for them
  aiChoicesNote(mixes) { const C = this.plantPrefs(), nm = (id) => { const p = this.store.plant(id); return p ? p.name : id; }; if (!(C.required.length || C.favorite.length) || !mixes.length) return '';
    const per = mixes.map((m) => checkPlantChoices(m.members.map((x) => x.plantId), C)), miss = C.required.filter((id) => per.every((c) => c.missing.some((x) => x.plantId === id))), fav = [...new Set(per.flatMap((c) => c.favorite))];
    return [miss.length ? `Must include ${miss.map(nm).join(', ')}: not in any of these mixes. Add it yourself in Customize if it still belongs; nothing was added for you.` : C.required.length ? `Must include: in ${per.filter((c) => c.required.length).length} of ${mixes.length} mixes.` : '', fav.length ? `Favourites used: ${fav.map(nm).join(', ')}.` : ''].filter(Boolean).join(' '); }
  // what those choices did to the candidates shown, in plain lines: left out, placed, and (never silently) not placed with the reason
  prefsNote(cand, info) { const nm = (id) => { const p = this.store.plant(id); return p ? p.name : id; }, out = [], built = [...cand.values()].filter(Boolean).flatMap((C) => C.built), any = [...cand.values()].find(Boolean); if (!any) return out;
    const P = any.prefs || {}; if ((P.excluded || []).length) out.push({ text: `${P.excluded.length} excluded plant${P.excluded.length === 1 ? '' : 's'} left out of every candidate` });
    for (const id of P.required || []) { const inN = built.filter((b) => b.prefs && b.prefs.required.includes(id)).length, miss = built.map((b) => b.prefs && b.prefs.missing.find((m) => m.plantId === id)).find(Boolean);
      if (inN) out.push({ text: `Must include ${nm(id)}: placed in ${inN} of ${built.length} candidate${built.length === 1 ? '' : 's'}${inN < built.length ? '; where it is missing, ' + (miss ? miss.reason : 'no role takes it') : ''}`, warn: inN < built.length });
      else out.push({ warn: true, text: `Must include ${nm(id)}: not placed, ${miss ? miss.reason : 'no candidate could be built'}. Add it yourself in Customize if you still want it; the conflict then travels with the mix.` }); }
    const favN = new Set(built.flatMap((b) => (b.prefs && b.prefs.favorite) || [])); if (favN.size) out.push({ text: `${favN.size} favourite${favN.size === 1 ? '' : 's'} chosen where a role takes ${favN.size === 1 ? 'it' : 'them'}: ${[...favN].slice(0, 4).map(nm).join(', ')}` });
    return out; }
  pick(hit) { if (!this.ready || !hit || hit.kind !== 'ground' || this.view !== 'site') return true; const b = this.ui.ws.bedAt(hit.x, hit.y); if (b) this.setScope({ kind: 'bed', bedId: b.bedId }); return true; }
  open(mixId, from = null) { this.act(() => { this.s.open(mixId); if (from) this.from = from; else if (this.view !== 'focus') this.from = this.view === 'palette' ? 'palette' : 'board'; this.view = 'focus'; this.lastOpen = mixId; this.pending = null; this.modal = null; this.pair = null; this.know = null; this.obs = null; }); }
  // INTENTION shows the beds one is asked about: the camera frames the beds of the scope. The view of Spatial Design is put back on leaving.
  fitBeds() { const ui = this.ui; if (!this.ready || ui.S.step !== 'mix' || this.view !== 'site') return; const c = this.s.context(); if (!c.ok) return;
    const ids = new Set(c.fragments.map((f) => f.bedId)), pts = this.s.out.beds.filter((b) => ids.has(b.bedId)).flatMap((b) => ui.scene.extentPoints(b.geometry)); if (pts.length) { ui.scene._userMoved = false; ui.cam.fit({ kind: 'points', points: pts }, { animate: false }); } }
  // the four steps of the stage. Discover without anything to show first composes its cards; Customize needs a mix that was opened.
  go(view) { const s = this.s; if (!s) return; this.modal = null; this.scopeOpen = false; this.fd = null;
    if (view === 'board' && !s.proposals.length && s.context().ok) { this.discover(); return; }
    if (view === 'focus') { const id = s.openMixId || (this.lastOpen && s.mix(this.lastOpen) ? this.lastOpen : null); if (id) this.open(id, this.from); return; }
    if (view === 'site') this.fitTick = (this.fitTick || 0) + 1;
    if (this.view === 'focus') { s.openMixId = null; s.memberId = null; } this.view = view; this.pending = null; this.note = null; this.ui.refresh(); }
  select(memberId) { this.act(() => { this.s.select(memberId); this.know = null; this.obs = null; this.pair = null; }); }
  back() { const s = this.s; if (this.view === 'focus') { s.openMixId = null; s.memberId = null; this.view = this.from === 'palette' && s.palette.length ? 'palette' : s.proposals.length ? 'board' : s.palette.length ? 'palette' : 'site'; } else this.view = 'site'; this.pending = null; this.modal = null; this.ui.refresh(); }
  // ---- turns: preview first; Apply, Save both and Discard are the designer's. A change to a strategy that is not in the palette
  // yet saves it there first (it is the designer's copy that changes; the card on Discover stays as it was proposed).
  propose(turnOf) { try { const turn = turnOf(), pre = this.s.preview(turn); this.pending = { turn, pre }; this.modal = null; this.fd = null; this.note = pre.ok ? null : { kind: 'warn', text: pre.errors.map((e) => e.message).join(' · '), code: pre.errors[0].code }; if (!pre.ok) this.pending = null; } catch (e) { if (!(e instanceof MixError)) throw e; this.pending = null; this.note = { kind: 'warn', text: e.message, code: e.code }; } this.ui.refresh(); return !!this.pending; }
  _own(turn) { const s = this.s; if (turn.mixId && !s.palette.includes(turn.mixId)) { const k = s.keep(turn.mixId); this.say(`Saved “${shortName(k.name)}” to My Palette`); return true; } return false; }
  apply() { const p = this.pending; if (!p) return; this.pending = null; let kept = false; const r = this.act(() => { kept = this._own(p.turn); return this.s.apply(p.turn); }, null);
    if (r) { this.note = { kind: 'info', text: `${kept ? 'Saved to My Palette and applied' : 'Applied'}: ${p.turn.label || 'change'}. Undo takes it back.` }; this.say('Applied: ' + (p.turn.label || 'change')); }
    if (r && r.affects && r.affects.length && !p.turn.edit) {
      // knowledge was confirmed: the plants it concerns are not rewritten silently. Where a mix is open, the refresh it makes possible is offered at once as the next previewed change.
      const s = this.s, mid = s.openMixId; let offered = false;
      if (this.view === 'focus' && mid && s.palette.includes(mid)) { try { const turn = s.planRefresh(mid, s.memberId || undefined), pre = s.preview(turn); if (pre.ok && pre.mix && pre.mix.changed && pre.mix.changed.length) { this.pending = { turn, pre }; offered = true; } } catch (e) { if (!(e instanceof MixError)) throw e; } }
      this.note = { kind: 'info', text: offered ? 'Knowledge saved. The plant is not rewritten yet: what reading it again would change is shown for you to apply.' : 'Knowledge saved.' }; }
    this.know = null; this.obs = null; this.ui.refresh(); }
  discard() { this.pending = null; this.note = { kind: 'info', text: 'Discarded. Nothing was changed.' }; this.ui.refresh(); }
  // SAVE BOTH: the mix stays as it is, and the previewed change is saved beside it as a new mix of the palette
  saveBoth() { const p = this.pending, s = this.s; if (!p || !p.turn.edit || !p.turn.mixId) return null; this.pending = null; let name = '';
    const r = this.act(() => { this._own(p.turn); const src = s.mix(p.turn.mixId), copy = s.duplicate(src.id, shortName(src.name) + ' (revision)'); try { s.apply({ ...p.turn, mixId: copy.id, expectRevision: copy.revision }); } catch (e) { s.undo(); throw e; } name = shortName(src.name); s.openMixId = copy.id; s.memberId = null; this.lastOpen = copy.id; return copy; }, 'Saved both: the community as it was, and the changed one beside it as a new one (open now).');
    if (r) this.say(`Saved a revision of “${name}” beside the original`); return r; }
  // HISTORY: every kept, edited, copied or removed mix of this stage, newest first; going back is undo, k times
  backTo(k) { const s = this.s; this.pending = null; return this.act(() => { let n = 0; for (let i = 0; i < k; i++) { if (!s.undo()) break; n++; } if (!n) throw new MixError('NO_CHANGE', 'Nothing to undo in this stage.'); if (s.openMixId && !s.mix(s.openMixId)) { s.openMixId = null; s.memberId = null; this.view = this.from === 'palette' ? 'palette' : s.proposals.length ? 'board' : 'site'; } return n; }, `Went back ${k} step${k === 1 ? '' : 's'}. Redo brings ${k === 1 ? 'it' : 'them'} forward again.`); }
  undo() { this.act(() => { const u = this.s.undo(); if (!u) throw new MixError('NO_CHANGE', 'Nothing to undo in this stage.'); if (this.s.openMixId && !this.s.mix(this.s.openMixId)) { this.s.openMixId = null; this.view = this.from === 'palette' ? 'palette' : this.s.proposals.length ? 'board' : 'site'; } return u; }, 'Undone.'); }
  redo() { this.act(() => { const u = this.s.redo(); if (!u) throw new MixError('NO_CHANGE', 'Nothing to redo.'); return u; }, 'Redone.'); }
  // ---- the command bar (Discover, Customize): a local draft, never sent while no model is connected
  typed(text) { const d = this.ui.ai.drafts.mix; d.text = text; if (this.s) this.s.setDraft(text); this.ui.ai.note = null; this.renderBar(this.ui.ai, this.ui.ai.el); }
  starter(text) { const k = String(text).trim().toLowerCase(); return this.ST ? this.ST.fixtures.find((f) => f.text.trim().toLowerCase() === k) || null : null; }
  demoFixture(text) { const k = String(text).trim().toLowerCase(); return this.demo && this.FIX ? this.FIX.fixtures.find((f) => f.text.trim().toLowerCase() === k) || null : null; }
  async send() {
    const A = this.ui.ai, text = A.drafts.mix.text.trim(); if (!text || !this.ready) return null;
    if (this.ui.provider.describe().live) {
      // What may leave this computer: the public knowledge seed, the public site data and what the designer typed. A knowledge layer
      // whose licence is not settled is never sent to a model: with one loaded, a real request is refused here, before anything is built.
      const priv = this.ui.provider.describe().backend === 'local' ? (this.store.layers || []).filter((L) => (L.visibility || 'public') !== 'public') : [];
      if (priv.length) { A.note = `Not sent: this page has ${priv.length} local knowledge layer${priv.length === 1 ? '' : 's'} loaded whose licence is not settled, and those are never sent to a model. Open the page with ?layers=public to use Claude on the public knowledge.`; A.noteKind = 'warn'; this.lastLive = { error: 'PRIVATE_LAYERS', message: A.note, rounds: 0 }; this.renderBar(A, A.el); this.ui.refresh(); return this.lastLive; }
      return this.sendLive(text);
    }
    const f = this.demoFixture(text); if (f) return this.runDemo(f.id);
    // offline: nobody reads the words. They are kept with the project as a note, and that is said.
    this.say('Note (read by no model): ' + text.slice(0, 300)); A.drafts.mix.text = ''; if (this.s) this.s.setDraft('');
    A.note = this.view === 'focus' ? 'AI is offline: the note was kept with the project and changed nothing. Use Add plant, Replace or the table to change this community.' : 'AI is offline: the note was kept with the project and changed nothing. The cards are rule drafts and hand-written examples.'; A.noteKind = 'info'; this.renderBar(A, A.el); return null;
  }
  async sendLive(text) {
    const A = this.ui.ai, s = this.s, fx = this.ui.provider.describe().backend === 'fixture', tag = fx ? '[test fixture, not AI] ' : ''; if (this.busy) return null;
    this.busy = true; A.note = null; this.abort = typeof AbortController !== 'undefined' ? new AbortController() : null; this.progress = { round: 1, of: mixLimits(this.ui.provider).rounds, phase: 'asking' }; this.renderBar(A, A.el);
    this.liveId = this.liveId || 'mix' + Math.random().toString(36).slice(2, 10); this.liveTurns = (this.liveTurns || 0) + 1;
    if (!fx) { s.requests.network++; s.requests.model++; }
    const had = !!this.review; s.say('user', text); s.noteFollowUp(text);
    try {
      const r = await runMixTurn({ provider: this.ui.provider, session: s, text, sessionId: this.liveId, turnId: 't' + this.liveTurns, signal: this.abort ? this.abort.signal : null, onProgress: (p) => { this.progress = p; this.renderBar(A, A.el); } }); this.lastLive = r;
      A.drafts.mix.text = ''; s.setDraft(''); if (r.proposalsTaken) { this.view = 'board'; this.pending = null; }
      // the words a proposal answers: its intent's first words and the follow-ups said up to this turn (2026-12-09)
      if (r.proposalsTaken && s.intent) for (const m of s.proposals) if (m.proposal && (m.intentRefs || []).some((x) => (typeof x === 'string' ? x : x && x.id) === s.intent.id)) m.proposal.followUpsSeen = (s.intent.followUps || []).length;
      // one review of everything that was prepared; a review that was still waiting is replaced, and that is said
      this.review = null; this.pending = null; if (r.previews.length) this.review = this.makeReview(r, fx);
      if (r.held) this.heldAccept = 'all';
      const n = this.review ? this.review.parts.length : 0, did = [r.proposalsTaken ? `draft proposals on the board: ${s.proposals.map((m) => m.name).join(', ')}` : null, r.held && s.held ? `a submission with new plants (${s.held.newPlants.map((p) => p.name).join(', ')}) waits for the designer` : null, n ? `prepared for confirmation: ${this.review.parts.map((p) => p.title).join('; ')}` : null].filter(Boolean).join(' · ');
      s.say('assistant', r.message || '(no text)', did || 'nothing was prepared');
      const said = [plain(r.message), r.proposalsTaken ? 'Mixes were handed in and checked by the engine. They are proposals: nothing is in your palette.' : null, r.held && s.held ? `The proposal uses ${s.held.newPlants.length === 1 ? 'a plant' : 'plants'} the knowledge base does not hold. It waits for you under “To confirm”.` : null,
        n === 1 ? 'One change was prepared for you to confirm.' : n > 1 ? `${n} sets of changes were prepared; all are shown together for you to confirm.` : null, had && (n || r.held) ? 'It replaces what was waiting before.' : null, r.stop === 'round_limit' ? 'The turn used all its requests; what was prepared so far is shown.' : null, r.restoredBoard ? 'The mixes you had on the board were kept.' : null,
        r.rejected.length ? `${r.rejected.length} tool call(s) were refused (${[...new Set(r.rejected.map((x) => x.code))].join(', ')}).` : null].filter(Boolean).join(' ');
      const ch = r.proposalsTaken ? this.aiChoicesNote(s.proposals) : ''; A.note = tag + (said || 'No change was proposed.') + (ch ? ' ' + ch : ''); A.noteKind = ch && /not in/.test(ch) ? 'warn' : 'info';
    } catch (e) { const pa = e.partial || {}, shown = !!pa.proposalsTaken; this.lastLive = { error: e.code || 'ERROR', message: e.message, proposalsTaken: shown, held: !!pa.held, rounds: pa.rounds || 0, calls: pa.calls || [], previews: pa.previews || [], usage: pa.usage || null, budget: pa.budget || null }; if (shown) { this.view = 'board'; this.pending = null; }
      // what a turn prepared before it failed is not offered: a half-finished set of changes is not a proposal
      s.say('assistant', `(the turn ended early: ${e.code || 'ERROR'})`, shown ? 'draft proposals were shown before that' : 'nothing was prepared');
      A.note = tag + e.message + (shown ? ' The mixes handed in before that are shown as proposals. Nothing in your palette was changed.' : ' Nothing in your palette was changed.'); A.noteKind = 'warn'; }
    finally { this.busy = false; this.abort = null; this.progress = null; this.save(); this.ui.refresh(); }
    return this.lastLive;
  }
  // the designer's Stop: the request is given up, its answer is dropped, nothing is applied
  stop() { if (this.abort) this.abort.abort(); }

  // ================================================================ TO CONFIRM · one review of what a turn prepared
  makeReview(r, fixture) { const s = this.s, R = buildReview(s, r.previews), word = { mix: (p) => `${p.ops.length} change${p.ops.length === 1 ? '' : 's'} to ${shortName(s.mix(p.mixId).name)}`, knowledge: () => 'statements about plants', observation: () => 'your observation', preference: () => 'a preference to remember' };
    for (const p of R.parts) { p.title = word[p.kind](p); p.on = true; p.accept = 'all'; }
    return { id: 'rv' + Date.now().toString(36), at: s.now(), fixture: !!fixture, message: r.message || null, parts: R.parts, basis: R.basis, said: ((s.intentionConvo().filter((c) => c.role === 'user').pop()) || {}).text || null }; }
  reviewParts() { return this.review ? this.review.parts : []; }
  // tick or untick one model statement of a part (accepting is the designer's; unticked statements stay pending)
  toggleAccept(part, claimId, all) { const cur = part.accept === 'all' ? all.slice() : (part.accept || []).slice(), i = cur.indexOf(claimId); if (i >= 0) cur.splice(i, 1); else cur.push(claimId); part.accept = cur; this.ui.refresh(); }
  applyReview(partId = null) {
    const R = this.review, s = this.s; if (!R) return null; const todo = R.parts.filter((p) => (partId ? p.id === partId : p.on)), done = [];
    for (const p of todo) { try { const x = applyPart(s, p, { accept: p.accept }); done.push(p);
        // 2026-12-09: a change confirmed from a live turn keeps the designer's words with the revision it made (the mix's own record of what it answers)
        const mm = p.kind === 'mix' && p.mixId ? s.mix(p.mixId) : null, last = mm && mm.history && mm.history[mm.history.length - 1]; if (last && R.said && !last.request) last.request = { text: R.said.slice(0, 700), by: 'designer', via: R.fixture ? 'test fixture turn' : 'live turn' }; s.say('event', `the designer confirmed: ${p.title}`, x.accepted.length ? `${x.accepted.length} model statement(s) accepted to work with (unverified)` : null); }
      catch (e) { if (!(e instanceof MixError)) throw e; R.parts = R.parts.filter((q) => !done.includes(q)); this.note = { kind: 'warn', text: `${cap(p.title)} could not be applied: ${e.message}`, code: e.code }; this.save(); this.ui.refresh(); return { applied: done.length, error: e.code }; } }
    R.parts = R.parts.filter((q) => !done.includes(q)); if (!R.parts.length) this.review = null; this.stale = s.recheck();
    this.note = { kind: 'info', text: done.length ? `Applied: ${done.map((p) => p.title).join('; ')}. Undo takes it back${done.length > 1 ? ', one step for each' : ''}.` : 'Nothing was selected.' }; this.save(); this.ui.refresh(); return { applied: done.length };
  }
  discardReview(partId = null) { const R = this.review; if (!R) return; const gone = R.parts.filter((p) => !partId || p.id === partId); R.parts = R.parts.filter((p) => !gone.includes(p)); for (const p of gone) this.s.say('event', `the designer discarded: ${p.title}`); if (!R.parts.length) this.review = null; this.note = { kind: 'info', text: 'Discarded. Nothing was changed.' }; this.save(); this.ui.refresh(); }
  // the waiting submission: add its plants, accept what is ticked, build the mixes. One step, one undo.
  confirmHeld() { const s = this.s; if (!s.held) return null;
    // statements about plants the base already holds, prepared in the same turn, are applied in the same press (ticked = accepted)
    const R = this.review; for (const p of R ? R.parts.filter((q) => q.kind === 'knowledge' && q.on) : []) { try { applyPart(s, p, { accept: p.accept }); R.parts = R.parts.filter((q) => q !== p); s.say('event', `the designer confirmed: ${p.title}`); } catch (e) { if (!(e instanceof MixError)) throw e; this.note = { kind: 'warn', text: `${cap(p.title)} could not be applied: ${e.message}`, code: e.code }; this.ui.refresh(); return null; } }
    if (R && !R.parts.length) this.review = null;
    const names = s.held.newPlants.map((p) => p.name).join(', '), r = this.act(() => s.confirmHeld({ accept: this.heldAccept }), null); if (!r) return null;
    s.say('event', `the designer confirmed adding ${names}; the mixes of that proposal are on the board`, `${r.accepted.length} model statement(s) accepted to work with (unverified), ${r.pendingLeft.length} left pending`);
    this.view = 'board'; this.pending = null; this.heldAccept = 'all'; this.note = { kind: 'info', text: `Added ${names} as provisional name${r.added.length === 1 ? '' : 's'}${r.accepted.length ? ` and accepted ${r.accepted.length} model statement${r.accepted.length === 1 ? '' : 's'} to work with (not verified)` : ''}. The mixes are proposals: nothing is in your palette. Undo takes all of it back.` }; this.save(); this.ui.refresh(); return r; }
  discardHeld() { const s = this.s; if (!s.held) return; s.say('event', `the designer discarded the proposal with ${s.held.newPlants.map((p) => p.name).join(', ')}`); s.discardHeld(); this.note = { kind: 'info', text: 'Discarded. Nothing was added to the knowledge and no mix was built.' }; this.save(); this.ui.refresh(); }
  // add a draft to the palette and make its proposed parameters the designer's own in the same press
  keepConfirmed(id) { const s = this.s; const r = this.act(() => { const m = s.keep(id); let n = 0; try { const a = s.apply(s.planConfirm(m.id)); n = a.changed.length; } catch (e) { if (!(e instanceof MixError) || e.code !== 'NO_CHANGE') throw e; } return { m, n }; }, null); if (!r) return null;
    const v = s.mix(id).validation, st = v.ruleState || v.placementState; s.say('event', `the designer added ${r.m.name} to their palette and confirmed its parameters`);
    this.note = { kind: 'info', text: `Added to My Palette${r.n ? `; ${r.n} proposed value${r.n === 1 ? ' is' : 's are'} now your choice` : ''}. ${st === 'validated_input' ? 'Its rules are complete: it can be placed in Composition.' : 'Composition will still ask for: ' + (v.ruleBlockers || v.blockers || []).slice(0, 2).join('; ') + '.'} Whether the plants fit the site is a separate reading: ${SUIT_WORD[v.suitability.state].toLowerCase()}.` }; this.save(); this.ui.refresh(); return r; }
  renderReview() {
    const ui = this.ui, h = this.h, el = this.reviewEl, s = this.s, on = ui.S.step === 'mix' && this.ready && !!s && (!!s.held || !!(this.review && this.review.parts.length)) && s.context().ok;
    el.hidden = !on; ui.app.dataset.mixreview = on ? '1' : ''; if (!on) { el.replaceChildren(); return; }
    const fx = (this.review && this.review.fixture) || (s.held && s.held.method === 'test_fixture'), keep = el.scrollTop, stale = this.review ? reviewStale(s, this.review) : [], kids = [];
    const stateLine = (v) => h('span', { class: 'rvstate' }, h('span', { class: 'stt', 'data-rules': v.ruleState || v.placementState, title: 'About the parameters of the mix only' }, STATE_WORD[v.ruleState || v.placementState]), h('span', { class: 'stt' + (v.suitability.state === 'known_mismatch' ? ' warn' : ''), 'data-suitability': v.suitability.state, title: v.suitability.label }, SUIT_WORD[v.suitability.state]));
    const field = (f) => ({ exposure: 'light', water_drainage: 'soil moisture', mature_spread: 'spread', mature_height: 'height', hardiness_zone: 'hardiness', seasonal_interest: 'season', regional_selection: 'regional record', soil_type: 'soil' }[f] || String(f).replace(/_/g, ' '));
    const stmt = (x, checked, toggle) => h('li', { class: 'rvstmt', 'data-review-statement': x.claimId }, x.byModel ? h('label', {}, h('input', { type: 'checkbox', checked, 'data-review-accept': x.claimId, onchange: toggle }), h('span', {}, h('b', {}, shortName(x.plantName) + ' · ' + field(x.field)), ' ', x.statement)) : h('span', {}, h('b', {}, shortName(x.plantName) + ' · ' + field(x.field)), ' ', x.statement),
      h('small', { 'data-statement-status': x.status }, x.byModel ? (x.source ? 'model statement · source named, not checked · not verified' : 'model statement · no source · not verified') : x.kind === 'observation' ? 'your own observation · not a fact about the species' : 'from you'));
    kids.push(h('header', {}, h('h3', {}, 'To confirm'), h('p', { class: 'rvfrom', 'data-review-from': fx ? 'fixture' : 'model' }, fx ? 'TEST FIXTURE · scripted, not AI' : 'Prepared by the model · checked by the engine · nothing is applied until you say so')));
    // ---- a proposal that names plants the knowledge base does not hold
    if (s.held) { const H = s.held, P = s.heldPreview({ accept: this.heldAccept }), all = P.statements.filter((x) => x.byModel).map((x) => x.claimId), sel = this.heldAccept === 'all' ? all : this.heldAccept;
      kids.push(h('section', { class: 'rvpart', 'data-review-part': 'held', 'data-held': H.id }, h('h4', {}, `A proposal with ${H.newPlants.length === 1 ? 'a new plant' : H.newPlants.length + ' new plants'}`),
        h('p', { class: 'cap' }, 'New to the knowledge base. Confirming adds each as a provisional name in your own layer; the shared base is not changed.'), h('ul', { class: 'rvplants', 'data-review-newplants': '' }, H.newPlants.map((p) => h('li', {}, h('b', {}, p.name), h('small', {}, ' provisional name · identity not reviewed')))),
        P.statements.length ? [h('h5', {}, 'What the mix would need to know about them'), h('ul', {}, P.statements.map((x) => stmt(x, sel.includes(x.claimId), () => { const cur = sel.slice(), i = cur.indexOf(x.claimId); if (i >= 0) cur.splice(i, 1); else cur.push(x.claimId); this.heldAccept = cur; ui.refresh(); }))), h('p', { class: 'cap' }, 'A tick accepts a statement to work with. It stays unverified. Unticked statements are kept as pending and nothing is computed from them.')] : h('p', { class: 'cap', 'data-held-noknowledge': '' }, 'Nothing is stated about them yet: the mixes would be concepts until sizes and tolerances are known.'),
        h('h5', {}, P.ok ? 'The mixes, as they would be' : 'The mixes'), P.ok ? h('ul', { 'data-held-mixes': '' }, P.mixes.map((m) => h('li', {}, h('b', {}, shortName(m.name)), ' ', stateLine(m.validation)))) : h('p', { class: 'hint warn' }, P.errors.map((e) => e.message).join(' · ')),
        h('div', { class: 'acts' }, h('button', { class: 'btn pri', 'data-held-confirm': '', disabled: !P.ok, title: this.reviewParts().some((q) => q.kind === 'knowledge' && q.on) ? 'Also applies the statements about plants listed below, as they are ticked.' : '', onclick: () => this.confirmHeld() }, this.reviewParts().some((q) => q.kind === 'knowledge' && q.on) ? 'Confirm all and show the mixes' : 'Confirm and show the mixes'), h('button', { class: 'btn', 'data-held-discard': '', onclick: () => this.discardHeld() }, 'Discard')))); }
    // ---- the changes a turn prepared
    for (const p of this.reviewParts()) { const bad = stale.find((x) => x.partId === p.id); let P = null, err = bad ? bad.why : null;
      if (!bad) { try { P = previewPart(s, p, { accept: p.accept }); if (!P.pre.ok) err = P.pre.errors.map((e) => e.message).join(' · '); } catch (e) { if (!(e instanceof MixError)) throw e; err = e.message; } }
      const S = P ? P.statements : { statements: [], plants: [], preferences: [] }, all = S.statements.filter((x) => x.byModel).map((x) => x.claimId), sel = p.accept === 'all' ? all : p.accept || [], mx = P && P.pre.mix, m = p.kind === 'mix' ? s.mix(p.mixId) : null;
      kids.push(h('section', { class: 'rvpart' + (err ? ' bad' : ''), 'data-review-part': p.kind, 'data-part-id': p.id, ...(p.mixId ? { 'data-part-mix': p.mixId } : {}) },
        h('h4', {}, this.reviewParts().length > 1 || s.held ? h('label', {}, h('input', { type: 'checkbox', checked: p.on && !err, disabled: !!err, 'data-review-on': p.id, onchange: (e) => { p.on = e.target.checked; ui.refresh(); } }), ' ', cap(p.title)) : cap(p.title)),
        err ? h('p', { class: 'hint warn', 'data-review-error': '' }, err) : null,
        S.plants.length ? h('ul', { class: 'rvplants', 'data-review-newplants': '' }, S.plants.map((x) => h('li', {}, h('b', {}, x.name), h('small', {}, ' new to the knowledge base · added as a provisional name')))) : null,
        mx ? h('ul', { class: 'rvchanges', 'data-review-changes': '' }, mx.changed.map((c) => this.changeLine(c, mx))) : null,
        p.kind === 'mix' && p.ops.some((o) => o.note) ? h('ul', { class: 'rvwhy', 'data-review-why': '' }, p.ops.filter((o) => o.note).map((o) => { const mem = o.memberId && m ? m.members.find((k) => k.id === o.memberId) : null; return h('li', {}, h('small', {}, (mem ? shortName(mem.plantName) + ': ' : '') + String(o.note).slice(0, 300))); })) : null,
        S.statements.length ? h('ul', {}, S.statements.map((x) => stmt(x, sel.includes(x.claimId), () => this.toggleAccept(p, x.claimId, all)))) : null,
        (S.preferences || []).map((x) => h('p', { class: 'rvpref', 'data-review-preference': x.id }, 'Remember for later designs: “' + x.text + '”', h('small', {}, ` ${x.kind} · ${x.scope} · yours to change or remove`))),
        all.length ? h('p', { class: 'cap' }, 'A tick accepts a model statement to work with; it stays unverified. Unticked, it is kept as pending.') : null,
        mx && mx.after ? h('p', { class: 'cap', 'data-review-after': '' }, 'After this: ', stateLine(mx.after.validation), mx.unknown && mx.unknown.length ? ' · stays unknown: ' + mx.unknown.map((u) => u.field).join(', ') : '') : null,
        this.reviewParts().length > 1 ? h('div', { class: 'acts small' }, h('button', { class: 'link', 'data-part-apply': p.id, disabled: !!err, onclick: () => this.applyReview(p.id) }, 'Apply this'), h('button', { class: 'link', 'data-part-discard': p.id, onclick: () => this.discardReview(p.id) }, 'Leave this out')) : null));
    }
    if (this.reviewParts().length) { const n = this.reviewParts().filter((p) => p.on).length; kids.push(h('div', { class: 'acts', 'data-mix-pending': '' }, h('button', { class: 'btn pri', 'data-pending-apply': '', disabled: !n, onclick: () => this.applyReview() }, this.reviewParts().length > 1 ? `Apply ${n === this.reviewParts().length ? 'all' : n + ' selected'}` : 'Apply'), h('button', { class: 'btn', 'data-pending-discard': '', onclick: () => this.discardReview() }, this.reviewParts().length > 1 ? 'Discard all' : 'Discard'))); }
    el.replaceChildren(...kids.flat(3).filter(Boolean)); el.scrollTop = keep;
  }
  // one line of a previewed change, in the words of the page (shared by the review and the pending card)
  changeLine(c, mx) { const h = this.h, mem = c.memberId ? (mx.after.members || []).find((k) => k.id === c.memberId) : null, who = mem ? shortName(mem.plantName) + ' · ' : c.memberId ? c.memberId.toUpperCase() + ' ' : '', share = /coverShare/i.test(String(c.what)) && typeof c.to === 'number', nm = (id) => { const x = this.store.plant(id), k = (mx.after.members || []).find((q) => q.plantId === id); return x ? shortName(x.name) : k ? shortName(k.plantName) : id; };
    const val = (q) => (share && typeof q === 'number' ? Math.round(q * 100) + ' %' : q && typeof q === 'object' && q.kind && typeof q.valueM === 'number' ? `${q.valueM} m ${q.kind === 'edge_gap_m' ? 'between plants' : 'centre to centre'}` : typeof q === 'number' ? String(q) : q === null || q === undefined ? 'not set' : JSON.stringify(q));
    if (c.what === 'placement.pattern') return h('li', { 'data-pending-arrangement': c.to }, `Arrangement: ${arrangementLabel(c.from)} → ${arrangementLabel(c.to)} (plants and proportions are kept)`);
    if (c.what === 'placement.memberOrder') return h('li', {}, `Order of the plants: ${c.to ? (c.to.kind === 'explicit' ? 'a set repeating order' : 'each as often as its share, spread evenly') : 'not set'}${c.why ? ' (' + c.why + ')' : ''}`);
    if (c.what === 'placement.pointPattern') return h('li', {}, `Point grid: ${c.to ? `${c.to.layout}, ${c.to.spacingM} m between points` : 'not set'}`);
    if (c.what === 'roles') return h('li', {}, c.added ? `Adds the role “${c.added}” (${c.required ? 'required' : 'optional'})` : 'The roles of the mix change');
    if (c.what === 'plant') return h('li', {}, `${nm(c.from)} → ${nm(c.to)}`);
    if (c.what === 'added') return h('li', {}, `Adds ${nm(c.to)}`);
    if (c.what === 'removed') return h('li', {}, `Removes ${c.from ? nm(c.from) : who}`);
    if (c.what === 'claimRefs' || c.what === 'nicheRules') return h('li', {}, `${who}${c.what === 'claimRefs' ? 'records it leans on' : 'tolerances compared with the site'}: read again${c.why ? ' (' + c.why + ')' : ''}`);
    const label = { radiusM: 'radius (m)', heightM: 'height (m)', spacing: 'spacing', clusterRadiusM: 'cluster radius (m)', weight: 'share of the count', name: 'name', role: 'role' }[c.what] || c.what;
    return h('li', {}, `${who}${share ? 'ground share' : label}${c.to !== undefined ? ': ' + val(c.from) + ' → ' + val(c.to) : ''}${c.why ? ' (' + c.why + ')' : ''}`); }
  // OFFLINE DEMO: a listed test input goes through the same engine path a model's answer would take. Labelled everywhere.
  async runDemo(intentId, proposalId = null) {
    if (!this.ready) return null; const s = this.s, st = this.ST ? this.ST.fixtures.find((x) => x.id === intentId) : null, f = st || (this.demo && this.FIX ? this.FIX.fixtures.find((x) => x.id === intentId) : null); if (!f) return null;
    try { await s.ask(f.text, { adapter: fixtureAdapter(st ? this.ST.fixtures : this.FIX.fixtures, st ? 'starter-mixes' : 'mix-intent-fixtures') });
      const P = !st && proposalId ? this.PFIX.fixtures.find((x) => x.id === proposalId) : null;
      if (st) s.submitProposals(JSON.parse(JSON.stringify(st.submission)), { source: 'starter-mixes#' + st.id, label: this.ST.label });
      else if (P) s.submitProposals(JSON.parse(JSON.stringify(P.submission)), { source: 'mix-proposal-fixtures#' + P.id }); else s.propose();
      this.demoRun = { intentId, proposalId: P ? P.id : null }; if (this.view === 'focus') { s.openMixId = null; s.memberId = null; } this.view = 'board'; this.ui.ai.drafts.mix.text = ''; s.setDraft(''); this.note = null;
    } catch (e) { if (!(e instanceof MixError)) throw e; this.note = { kind: 'warn', text: (e.detail && e.detail.errors ? e.detail.errors.slice(0, 2).map((x) => x.message).join(' · ') : e.message) }; if (this.view === 'site') { this.ui.ai.note = this.note.text; this.ui.ai.noteKind = 'warn'; } }
    this.ui.refresh(); return this.demoRun;
  }
  // ================================================================ DISCOVER WITHOUT A MODEL
  // One board of starting points for the scope, each a whole community the engine built and checked:
  //   rule drafts   the role definitions of the four planting systems, filled by the engine's rule composer from regionally
  //                 recorded plants (the chosen system first);
  //   examples      the hand-written starter communities (src/mixui/starters.json), through the same check as any proposal;
  //                 one whose target place does not occur in the scope is listed, not shown as a card.
  // A system the rules cannot fill is shown as what it is: its roles, what the knowledge lacks, and a way to build it by hand.
  // Nothing here is AI, nothing is ranked, and nothing is in the palette until the designer saves it.
  sig(m) { return shortName(m.name) + '|' + m.members.map((x) => x.plantId + ':' + (x.roleId || x.role)).sort().join(','); }
  twin(m) { const s = this.s; if (s.palette.includes(m.id)) return s.mixes.find((x) => x.id === m.id) || null; const k = this.sig(m); return s.mixes.find((x) => s.palette.includes(x.id) && this.sig(x) === k) || null; }
  async discover() {
    if (!this.ready || this.busy) return null; const s = this.s, ui = this.ui, A = ui.ai, ctx = s.context(); if (!ctx.ok) return null;
    const typed = A.drafts.mix.text.trim(); if (this.view === 'site') this.words = typed; const words = this.words || '';
    if (ui.provider.describe().live && this.view === 'site' && typed) return this.send();
    const sysAll = systemsOf(this.store), disp = this.system ? [sysAll.find((x) => x.id === this.system), ...sysAll.filter((x) => x.id !== this.system)].filter(Boolean) : sysAll;
    const seq0 = s.mixSeq, info = new Map(), ex = [], hidden = [], rule = new Map(), why = new Map(), cand = new Map(); let n = seq0;
    try {
      for (const f of this.ST ? this.ST.fixtures : []) {
        await s.ask(f.text, { adapter: fixtureAdapter(this.ST.fixtures, 'starter-mixes') }); let P = null; s.mixSeq = n; try { P = s.previewProposals(JSON.parse(JSON.stringify(f.submission)), { method: 'test_fixture' }); } finally { s.mixSeq = seq0; }
        if (!P || !P.ok || !P.mixes) continue; n += P.mixes.length;
        for (const m of P.mixes) { if (m.proposal) { m.proposal.label = this.ST.label; m.proposal.source = 'starter-mixes#' + f.id; } const pr = m.validation.premise;
          if (pr && pr.met === 'nowhere') hidden.push({ name: shortName(m.name), why: cap(pr.conditions.map((c) => c.label || String(c.field)).join(' and ')) }); else { ex.push(m); info.set(m.id, { kind: 'example', set: f.title }); } }
      }
      for (const x of disp.slice().reverse()) {
        await s.ask({ text: words || `${x.name} planting`, interpretation: { requests: [{ text: `Planting system: ${x.name}`, kind: 'prefer', facet: 'planting system', compose: { structure: x.id } }, ...(words ? [{ text: words.slice(0, 300), kind: 'open', facet: 'your words' }] : [])], note: 'The planting system was set by the page. The words were read by no model: they are kept as an open request.' } });
        // R3.2 · candidates of the system: its directions, filled by rule from the records held and checked like any proposal
        const C = this.DIR ? buildCandidates(this.store, ctx, s.region, this.DIR, x.id, this.plantPrefs()) : null; cand.set(x.id, C);
        if (C && C.built.length) { let P = null; s.mixSeq = n; try { P = s.previewProposals({ proposals: C.built.map((b) => b.proposal) }, { method: 'knowledge_candidate' }); } finally { s.mixSeq = seq0; }
          if (P && P.ok && P.mixes && P.mixes.length) { n += P.mixes.length; rule.set(x.id, P.mixes); P.mixes.forEach((m, i) => { const B = C.built[i];
            // the reasons the builder recorded travel with the member: the criteria it met (with the records), the case, the caution
            m.members.forEach((mm, k) => { const pk = B.picks[k]; if (!pk || pk.plantId !== mm.plantId) return; mm.why = { ...mm.why, role: pk.because.length ? pk.because : mm.why.role, case: pk.case ? { recipeId: pk.case.recipeId, recipeName: pk.case.recipeName, roleWord: pk.case.roleWord } : null, fromRecords: true }; });
            m.proposal.candidate = { tried: C.tried, dryFirst: !!C.dryFirst, asks: directionAsks(this.store, this.DIR, x.id, B.direction.id), cases: ((this.DIR.cases || {})[x.id] || []).map((id) => { const r = this.store.recipes.find((q) => q.id === id); return r ? { id, name: r.name } : null; }).filter(Boolean), fillBasis: this.DIR.roleFillBasis, casesBasis: this.DIR.casesBasis };
            m.proposal.candidate.prefs = B.prefs; info.set(m.id, { kind: 'candidate', direction: B.direction, picks: B.picks, open: B.open, prefs: B.prefs }); }); continue; }
          if (P && !P.ok) C.refused = (P.errors || []).map((e) => e.message).slice(0, 3); }
        let r = null; s.mixSeq = n; try { r = s.propose(); } finally { s.mixSeq = seq0; }
        n += r.proposals.length; rule.set(x.id, r.proposals); for (const m of r.proposals) info.set(m.id, { kind: 'rule' });
        if (!r.proposals.length) why.set(x.id, (r.notProposed || []).find((q) => q.structureId === x.id) || null);
      }
    } catch (e) { s.mixSeq = Math.max(seq0, n); if (!(e instanceof MixError)) throw e; this.note = { kind: 'warn', text: e.message, code: e.code }; ui.refresh(); return null; }
    const keyOf = (m) => systemOf(m, this.store).key, rank = (k) => { const i = disp.findIndex((x) => x.id === k); return i < 0 ? disp.length : i; };
    const all = [...disp.flatMap((x) => rule.get(x.id) || []), ...ex].map((m, i) => ({ m, i, r: rank(keyOf(m)) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.m);
    const shown = new Set(all.map(keyOf)), empty = disp.filter((x) => !shown.has(x.id)).map((x) => ({ id: x.id, why: why.get(x.id) || null }));
    s.proposals = all; s.proposalInfo = { notProposed: [...why.values()].filter(Boolean), leftOut: [], method: 'deterministic_prototype', label: 'Offline · rule drafts and hand-written examples · not AI', role: 'starting points side by side', order: 'not_ranked', note: 'Not ranked, not scored.', structuresTried: disp.map((x) => x.id), assumptions: [], intentId: s.intent ? s.intent.id : null, contextKey: ctx.key };
    s.mixSeq = Math.max(seq0, n);
    // the asks above are bookkeeping: only the requests a mix still refers to are kept
    const used = new Set([...s.mixes, ...all].flatMap((m) => (m.intentRefs || []).map((r) => (typeof r === 'string' ? r : r && r.id)))); if (s.intent) used.add(s.intent.id); s.intents = s.intents.filter((i) => used.has(i.id));
    this.cardInfo = info; this.disc = { words, system: this.system, empty, hidden, contextKey: ctx.key, prefs: this.prefsNote(cand, info), notBuilt: Object.fromEntries([...cand].filter(([, C]) => C).map(([id, C]) => [id, { tried: C.tried, refused: C.refused || null, list: C.notBuilt.map((q) => ({ name: q.direction.name, reason: q.reason, lacks: q.lacks })) }])) }; this.systemRun = this.system ? { id: this.system, name: SYSTEM_TITLE[this.system] || this.system, proposals: (rule.get(this.system) || []).length } : null; this.demoRun = null;
    if (this.view === 'focus') { s.openMixId = null; s.memberId = null; } if (this.lastOpen && !s.mix(this.lastOpen)) this.lastOpen = null;
    this.view = 'board'; this.modal = null; this.pending = null; this.note = null; A.note = null; A.drafts.mix.text = ''; s.setDraft(''); if (words) this.say('Intention: ' + words.slice(0, 300)); this.save(); ui.refresh();
    return { proposals: all.length, empty: empty.length, hidden: hidden.length };
  }
  async runSystem(id) { if (!this.store.structure(id)) return null; this.system = id; this.discMode = 'one'; await this.discover(); return this.systemRun; }
  // A SYSTEM BUILT BY HAND: the first plant is chosen in the finder; the roles of the system are declared on the new community,
  // so a required role without a plant is said (an incomplete draft), not hidden.
  startByHand(systemId, roleName = null) { const st = this.store.structure(systemId); if (!st) return; this.fd = { mode: 'first', system: systemId, mixId: null, memberId: null, q: '', chips: new Set(), forms: new Set(), role: (st.roles.find((r) => r.name === roleName) || st.roles.find((r) => r.required) || st.roles[0]).name, share: '' }; this.modal = { kind: 'finder' }; this.pending = null; this.ui.refresh(); }
  createFrom(systemId, plantId, roleName) { const st = this.store.structure(systemId), s = this.s; if (!st) return null; const title = SYSTEM_TITLE[st.id] || st.name;
    const made = this.act(() => { const m = s.create({ name: `${title} (by hand)`, members: [{ plant: { id: plantId }, role: roleName, weight: 1 }] }), live = s.mix(m.id) || m;
      live.structureRef = { id: st.id, name: st.name, source: st.source, proposed: !!st.proposed };      // chosen by the designer, so it is a record, not a guess from role names
      try { s.apply({ label: `roles of ${title}`, mixId: m.id, expectRevision: m.revision, edit: { type: 'set_roles', roles: st.roles.map((r) => ({ id: r.id, name: r.name, required: !!r.required })), ...(st.requiredAnyOf ? { requiredAnyOf: st.requiredAnyOf } : {}) } }); } catch (e) { if (!(e instanceof MixError)) throw e; }
      return s.mix(m.id) || m; }, null);
    if (made) { this.fd = null; this.modal = null; this.say(`Started “${made.name}” by hand`); this.open(made.id, 'palette'); this.note = { kind: 'info', text: 'Started by hand and saved to My Palette as a draft. Add plants to the open roles.' }; this.ui.refresh(); } return made; }
  search(q) { const st = this.store, out = [], seen = new Set(), add = (id, how) => { const p = st.plant(id); if (!p || seen.has(p.id)) return; seen.add(p.id); out.push({ plantId: p.id, name: p.name, how }); };
    const r = st.resolve(q); for (const id of r.matches || []) add(id, 'name'); for (const id of r.related || []) add(id, 'a selection of it'); for (const h of st.search(q, { limit: 12 }).hits.filter((x) => x.where.includes('name'))) add(h.plantId, 'name contains the words');
    return { q, status: r.status, note: r.note || null, rows: out.slice(0, 10) }; }
  exportPalette() { const doc = this.s.exportPalette(), chk = this.s.check(doc), blob = new Blob([JSON.stringify(doc, null, 1)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mix-palette-${this.engine.region.siteId}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); this.lastExport = { bytes: blob.size, mixes: doc.palette.length, schemaVersion: doc.schemaVersion, ok: chk.ok, warnings: chk.warnings.length }; this.note = { kind: chk.ok ? 'info' : 'warn', text: chk.ok ? `Palette exported (${doc.palette.length} communities). It holds your own additions to the knowledge: keep it local.` : 'Exported, but the file check reports: ' + chk.errors.slice(0, 2).join(' · ') }; this.ui.refresh(); return doc; }
  // one line on what a merge did: communities added or already here, plants reused (not added twice), what knowledge joined, and the
  // records kept side by side; the full report stays on lastImport for the history and for tests
  importPalette(text) { const r = this.act(() => { const r = this.s.importPalette(JSON.parse(text), { mode: 'merge' }); if (this.view === 'focus') { this.s.openMixId = null; this.s.memberId = null; } this.view = 'palette'; return r; }); if (!r) return null; this.lastImport = r;
    const K = r.knowledge, pl = (n, w) => `${n} ${n === 1 ? w : w === 'community' ? 'communities' : w + 's'}`, parts = [r.added.length ? `${pl(r.added.length, 'community')} added` : 'no community added', r.alreadyHere.length ? `${r.alreadyHere.length} already in your palette` : null,
      K && K.reused.length ? `${K.reused.map((x) => shortName(x.name)).join(', ')} reused, not added twice` : null, K && K.annotated.length ? `${pl(K.annotated.length, 'plant')} completed where nothing was recorded` : null,
      K && K.alsoRecorded.length ? `${pl(K.alsoRecorded.length, 'record')} kept beside a different one, each with its source` : null, K && K.conflicts.length ? `${pl(K.conflicts.length, 'difference')} kept as it is here` : null].filter(Boolean);
    this.note = { kind: 'info', text: 'Palette file read: ' + parts.join(' · ') + '.' }; this.ui.refresh(); return r; }

  // ================================================================ THE PAGE OF THE STAGE
  // The layout is the confirmed review page: the shared top bar, a step bar with the design scope, and below it Intention (one
  // card over the dimmed site), Discover (cards + Strategy Detail), Customize (study + Plant knowledge) or My Palette.
  renderPanel(el) { el.hidden = true; el.replaceChildren(); }
  renderInspector(el) { el.hidden = true; el.replaceChildren(); }
  renderChrome() {
    const ui = this.ui, h = this.h, on = ui.S.step === 'mix'; this.chrome.hidden = !on; if (!on) { this.emptyEl.hidden = true; ui.app.dataset.mixempty = ''; return; }
    const s = this.s, ready = this.ready, ctx = ready ? s.context() : null, ok = !!(ctx && ctx.ok), nP = ready ? s.palette.filter((id) => { const m = s.mix(id); return !(m && m.copiedFrom && LOCAL_RE.test(m.name)); }).length : 0      /* a local variant made in Composition is kept, not counted as a brush */, openId = ready ? (s.openMixId || (this.lastOpen && s.mix(this.lastOpen) ? this.lastOpen : null)) : null;
    // FINAL IMPLEMENTATION (v2 shell, N03 / U06): Database is a tab of its own beside Intention, Discover, Customize and My Palette;
    // the Database opens over the stage under this row and is marked here while it is open. The scope belongs to the places that read
    // the ground (Intention, Discover, Customize); My Palette is a library and shows none.
    const dbOpen = !!this.dbOpen, cur = (id) => (id === 'db' ? dbOpen : !dbOpen && this.view === id);
    const step = (id, label, enabled) => h('button', { class: cur(id) ? 'on' : '', 'data-mix-step': id, 'aria-current': cur(id) ? 'step' : null, disabled: !enabled, onclick: () => { if (id === 'db') { if (!dbOpen) this.plantsEntry(); return; } this.closeDb(); if (id === 'site') this.sub = 'landing'; this.go(id); } }, label);
    this.chrome.replaceChildren(topBar(ui, 'mix'), h('div', { class: 'subbar' }, h('nav', { class: 'steps', 'aria-label': 'Steps of Planting Strategy' }, step('db', 'Database', ok), step('site', 'Intention', ok), step('board', 'Discover', ok), step('focus', 'Customize', ok && !!openId), step('palette', nP ? `My Palette · ${nP}` : 'My Palette', ok)), ok && this.view !== 'palette' && !dbOpen ? this.scopeButtons(ctx) : null), h('div', { class: 'barstrip', 'aria-hidden': 'true' }));
    const empty = !ok; this.emptyEl.hidden = !empty; ui.app.dataset.mixempty = empty ? '1' : '';
    if (empty) this.emptyEl.replaceChildren(...(ready ? this.emptyCard() : [h('p', { 'data-mix-loading': '' }, this.error ? 'The knowledge could not be loaded: ' + this.error : 'Reading the knowledge…')]));
  }
  // the design scope: all beds, one bed, a zone, or a condition class across beds. The same scope Spatial Design hands over.
  scopeButtons(ctx) {
    const h = this.h, s = this.s, O = s.scopeOptions(), cur = JSON.stringify(s.scope), same = (o) => JSON.stringify(o.scope) === cur, all = O.find((o) => o.scope.kind === 'allBeds'), beds = O.filter((o) => o.scope.kind === 'bed'), zones = O.filter((o) => o.scope.kind === 'zone'), classes = O.filter((o) => o.scope.kind === 'classGroup');
    const key = (o) => o.scope.kind + (o.scope.bedId ? ':' + o.scope.bedId : o.scope.zoneId ? ':' + o.scope.zoneId : o.scope.classKey ? ':' + o.scope.classKey : ''), clsName = (o) => { const c = s.out.classes.find((k) => k.classKey === o.scope.classKey); return c ? `Class ${c.classId} · ${c.label}` : o.label; };
    const btn = (o, label) => h('button', { class: same(o) ? 'on' : '', 'data-scope-opt': key(o), 'aria-pressed': String(same(o)), title: `${label || o.label} · ${m2(o.areaM2)} m²`, onclick: () => this.setScope(o.scope) }, label || o.label);
    const inline = [all, ...beds.slice(0, beds.length > 3 ? 2 : 3)].filter(Boolean), more = O.filter((o) => !inline.includes(o)), row = (o, label) => h('button', { class: same(o) ? 'on' : '', 'data-scope-opt': key(o), title: label || o.label, onclick: () => this.setScope(o.scope) }, h('span', {}, cutTo(label || o.label, 44)), h('i', {}, m2(o.areaM2) + ' m²'));
    const group = (title, list, lab) => (list.length ? [h('h3', {}, title), list.map((o) => row(o, lab ? lab(o) : null))] : []);
    return h('div', { class: 'scopebuttons', 'data-mix-scope': s.scope.kind, role: 'group', 'aria-label': 'Design scope' }, h('small', {}, 'Scope'), inline.map((o) => btn(o, o.scope.kind === 'allBeds' ? 'All beds' : null)),
      inline.some(same) ? null : h('button', { class: 'on', 'data-scope-current': '', title: `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}` }, ctx.label),
      more.length ? h('button', { 'data-scope-more': '', 'aria-expanded': String(this.scopeOpen), onclick: () => { this.scopeOpen = !this.scopeOpen; this.ui.refresh(); } }, 'More ▾') : null,
      this.scopeOpen ? h('div', { class: 'scopemenu', 'data-scope-menu': '' }, group('Beds', beds.filter((o) => !inline.includes(o))), group('Condition classes across beds', classes, clsName), group('Zones', zones)) : null);
  }
  emptyCard() { const ui = this.ui, h = this.h, n = this.s.palette.length;
    return [h('h2', { 'data-mix-empty': '' }, 'No planting bed yet'), h('p', {}, 'A community is checked against the conditions of a bed.' + (n ? ` Your ${n} saved communit${n === 1 ? 'y is' : 'ies are'} kept.` : '')), h('button', { class: 'primary', 'data-return-spatial': '', onclick: () => (ui.setSpatialMode ? ui.setSpatialMode('beds') : ui.setStep('beds')) }, 'Draw beds in Spatial Planning')]; }
  // THE COMMAND BAR of this stage (the shared bar, on Discover and Customize only): one line of context, the box, Send.
  renderBar(A, el) {
    const ui = this.ui, h = this.h, pv = ui.provider.describe(), d = A.drafts.mix; el.dataset.step = 'mix'; el.dataset.live = String(pv.live); el.dataset.backend = pv.backend; el.dataset.state = pv.live ? (this.busy ? 'busy' : 'ready') : 'offline'; el.dataset.hero = 'false'; el.dataset.open = String(!!A.focused || !!d.text.trim());
    A.status.replaceChildren(h('i', { class: 'dot ' + pv.state }), h('b', {}, 'Claude'), h('span', { 'data-ai-label': '' }, this.busy ? (this.progress ? (this.progress.phase === 'tools' ? `Reading and checking · request ${this.progress.round} of ${this.progress.of}` : `Thinking · request ${this.progress.round} of ${this.progress.of}`) : 'Working…') : pv.live ? pv.label : this.demo ? 'AI offline · demo inputs' : 'AI offline')); A.status.setAttribute('aria-expanded', String(!!A.info)); A.status.title = pv.detail || pv.label;
    A.infoEl.hidden = !A.info; if (A.info) A.infoEl.replaceChildren(h('p', { 'data-ai-detail': '' }, pv.detail || pv.label), h('p', { class: 'sm' }, pv.backend === 'fixture' ? 'Scripted test fixture of the local harness: no model is involved and nothing leaves this computer.' : pv.live ? 'When you send, your words and a summary of the scope go to this project’s local server, which passes them to the model. What comes back is a proposal or a preview: nothing is kept or applied without you.' : 'No model is connected: nothing you type, select or open is sent anywhere. A note you send is kept with the project.'));
    A.prop.hidden = true; A.pin.hidden = true; A.hist.hidden = true; A.histBtn.hidden = true; A.q.hidden = true; A.sugs.hidden = true; A.sugs.replaceChildren(); A.keepBtn.hidden = true;
    if (!this.ready) { A.chips.replaceChildren(); A.sendBtn.disabled = true; return; }
    const s = this.s, b = s.bar(); el.dataset.level = b.level; el.dataset.target = JSON.stringify([b.target.level, b.target.mixId, b.target.memberId]);
    A.chips.replaceChildren(...b.chips.map((c) => h('span', { class: 'chip ' + c.kind, 'data-chip': c.kind, title: c.label }, h('span', { class: 'ct' }, (c.kind === 'member' ? shortName(String(c.label).split(' · ').slice(1).join(' · ') || c.label) : c.kind === 'mix' ? shortName(c.label) : c.label) + (c.kind === 'scope' && c.areaM2 ? ` · ${m2(c.areaM2)} m²` : '')))));
    if (A.input.value !== d.text) A.input.value = d.text; A.input.disabled = false; A.input.placeholder = this.view === 'focus' ? 'Describe a change to this community…' : 'Explore another strategy, or adjust the intention…';
    const has = !!d.text.trim();
    A.sendBtn.textContent = pv.live && pv.backend === 'fixture' ? 'Run fixture' : 'Send'; A.sendBtn.disabled = !has || !!this.busy || !!(pv.live && pv.exhausted); A.sendBtn.dataset.demo = 'false';
    A.sendBtn.title = pv.live ? (pv.backend === 'fixture' ? 'Runs the scripted test fixture. Not AI.' : pv.exhausted ? 'The budget of the local server is used up. Nothing is sent.' : 'Sends your words and the context of this stage to the local server, which asks the model.') : 'AI is offline: the words are kept with the project as a note. Nothing is sent and nothing is changed.';
    this.stopBtn.hidden = !(this.busy && pv.live);
    A.msg.hidden = !A.note; A.msg.textContent = A.note || ''; A.msg.dataset.kind = A.noteKind || 'info';
    requestAnimationFrame(() => { const hgt = Math.round(el.getBoundingClientRect().height); if (hgt && !el.matches(':focus-within')) ui.app.style.setProperty('--mixbar-h', hgt + 'px'); });      // the page keeps the room of the compact bar; an opened bar lies over the page
    // what the local server has spent and may still spend, and the switch that stops it (only where there is a local server)
    if (A.info && pv.backend === 'local') { const B = pv.budget, hl = ui.provider.health || {};
      put(A.infoEl, B ? h('p', { class: 'sm', 'data-ai-budget': B.exhausted ? 'exhausted' : 'open' }, `Used on this computer since ${String(B.since || '').slice(0, 10)}: ${B.usedRequests} of ${B.maxRequests} requests, about US$ ${Number(B.usedUsd).toFixed(2)} of ${Number(B.maxUsd).toFixed(2)}.${B.exhausted ? ' The limit is reached: nothing more is sent until its owner raises it.' : ''}`) : null,
        hl.model ? h('p', { class: 'sm', 'data-ai-model': '' }, `Model: ${hl.modelSeen || hl.model}${hl.modelVerified ? '' : ' (not yet confirmed by a reply)'} · at most ${mixLimits(ui.provider).rounds} requests for one of your messages.`) : null,
        hl.liveEnabled ? h('p', { class: 'sm' }, h('button', { class: 'link', 'data-ai-pause': pv.paused ? 'resume' : 'pause', onclick: async () => { try { await ui.provider.control(pv.paused ? 'resume' : 'pause'); } catch (e) { A.note = e.message; A.noteKind = 'warn'; } ui.refresh(); } }, pv.paused ? 'Resume AI' : 'Pause AI'), pv.paused ? ' Paused: nothing is sent.' : ' Pausing stops every request at once; nothing else changes.') : null); }
  }
  renderBoard() {
    const ui = this.ui, el = this.board, on = ui.S.step === 'mix'; ui.app.dataset.mixview = on ? this.view : ''; this.renderChrome(); this.renderReview();
    const ok = on && this.ready && this.s.context().ok; el.hidden = !ok; if (!ok) { el.replaceChildren(); this.modalEl.hidden = true; this.modalEl.replaceChildren(); return; }
    const s = this.s; if (this.view === 'focus' && !(s.openMixId && s.mix(s.openMixId))) this.view = s.proposals.length ? 'board' : 'site';
    const key = this.view + '|' + (s.openMixId || ''), keep = el.dataset.key === key ? el.scrollTop : 0; el.dataset.view = this.view; ui.app.dataset.mixview = this.view; if (this.view !== 'site') delete el.dataset.sub;
    const INNER = ['.custom .know', '.custom .mixgrid > .study', '.custom .side'], ikey = key + '|' + (s.memberId || ''), kept = el.dataset.key === key ? INNER.map((q, i) => { const e = el.querySelector(q); return e && (i > 0 || el.dataset.ikey === ikey) ? e.scrollTop : 0; }) : null;
    const root = this.view === 'site' ? this.intentionView() : this.view === 'board' ? this.boardView() : this.view === 'palette' ? this.paletteView() : this.focusView();
    el.replaceChildren(root); el.dataset.key = key; el.dataset.ikey = ikey; el.scrollTop = keep; if (kept) INNER.forEach((q, i) => { const e = el.querySelector(q); if (e && kept[i]) e.scrollTop = kept[i]; }); this.renderModal(); this._remember();
    if (this.view === 'site') { const fk = (this.fitTick || 0) + '|' + JSON.stringify(s.scope); if (this.fitKey !== fk) { this.fitKey = fk; requestAnimationFrame(() => this.fitBeds()); } }
  }
  noteEl() { const h = this.h; return this.note ? h('p', { class: 'note-line' + (this.note.kind === 'warn' ? ' warn' : ''), 'data-mix-note': this.note.code || '', role: 'status' }, this.note.text) : null; }
  // what the drawings need of a mix: its members with form, height, share and a recorded flower colour
  sceneMembers(V) { const sea = new Map(V.season.rows.map((r) => [r.id, r])); return V.composition.members.map((x) => { const r = sea.get(x.id) || {}; return { id: x.id, name: x.commonName || shortName(x.name), latin: x.name, plantId: x.plantId, growthForm: x.growthForm, heightM: x.heightM, radiusM: x.radiusM, share: shareOf(x), role: x.role, evergreen: r.evergreen, flowerColours: r.flowerColours, flowering: r.flowering || null }; }); }
  model(m) { const V = this.s.views(m.id), ms = this.sceneMembers(V); return { V, ms, M: sceneModel(ms, { arrangement: drawArr(m), order: memberOrderOf(m) }) }; }
  whyOf(m, M) { const r = m.rationale; return (r ? (typeof r === 'string' ? r : r.text) : null) || MODE_WORD[M.mode] + '.'; }
  // where a community is meant for and how its plants stand on the scope: one short line
  fitLine(m) { const h = this.h, v = m.validation, P = v.premise, S3 = v.suitability, ctx = this.s.context(m.scope);
    const where = P ? `${cap(P.conditions.map((c) => c.label || String(c.field)).join(' and '))} · ${m2(P.areaM2.supported)} m² here` : `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}`;
    return h('div', { class: 'fitline' + (S3.state === 'known_mismatch' ? ' warn' : ''), 'data-suitability': S3.state, title: S3.label }, where + ' · ' + (FIT_SHORT[S3.state] || SUIT_WORD[S3.state])); }
  // the art of a Discover card: the Community Plan of the candidate's sample, small, over its Form. It is the SAME solved sample
  // Explore draws large (one sampleOf key: candidate, revision, arrangement), so positions, groups and outlines are the same.
  cardArt(m, M, onopen) { const d = this.h('div', { class: 'svgw art cardart', 'data-card-art': m.id, onclick: onopen }, this.sampleFigure(m, M, { mode: 'community', kind: this.arrOf(m) || 'area_fill', cls: 'cardplan', caption: false, scale: 0.5, labels: 'few', concept: true }), html(section(M))); return d; }
  art(M, cls, onopen, order = ['plan', 'section']) { const d = svg(order.map((k) => (k === 'section' ? section(M) : plan(M))).join(''), cls); if (onopen) d.addEventListener('click', onopen); return d; }
  // the months each plant flowers on record; a plant without a monthly record is hatched, not empty
  calendar(V, M, sel = null, onPick = null) { const h = this.h, ps = new Map(M.ps.map((p) => [p.id, p])), kids = [h('span', {})]; for (const mo of 'JFMAMJJASOND') kids.push(h('span', { class: 'month' }, mo));
    for (const r of V.season.rows) { const p = ps.get(r.id) || {}, nm = p.name || shortName(r.name);
      kids.push(onPick ? h('button', { class: 'name' + (sel === r.id ? ' on' : ''), 'data-season-row': r.id, title: r.name, onclick: () => onPick(r.id) }, nm) : h('span', { class: 'name', title: r.name }, nm));
      for (let i = 0; i < 12; i++) { const on = r.known && r.flowering && r.flowering[i]; kids.push(h('i', { class: r.known ? '' : 'unk', title: `${MONTHS[i] || ''}: ${r.known ? (on ? 'flowering on record' : 'no flowering recorded') : 'no monthly record'}`, ...(on ? { style: `background:${p.c || '#b9a6c9'}` } : {}) })); } }
    return h('div', { class: 'calendar', 'data-season': '' }, kids); }

  // ---------------------------------------------------------------- 01 INTENTION
  intentionViewR31() {
    const ui = this.ui, h = this.h, d = ui.ai.drafts.mix, pv = ui.provider.describe(), S = systemsOf(this.store), refs = ui.project && ui.project.attachmentsOf ? ui.project.attachmentsOf('reference') : [];
    const ta = h('textarea', { 'data-intent-text': '', 'aria-label': 'Design intention', placeholder: 'A low evergreen carpet under the maples, with something flowering in summer…', oninput: (e) => { d.text = e.target.value; if (this.s) this.s.setDraft(d.text); }, onkeydown: (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); this.discover(); } } }); ta.value = d.text || '';
    // a planting strategy is a way in, not a setting: one click goes to Discover with the scope, the words and the priority as they are
    const ill = (x) => h('span', { class: 'ill sketch', 'aria-hidden': 'true' }, html(systemSketch(x.id)));
    return h('div', { class: 'intention', 'data-mix-intention': '' }, h('h1', {}, 'What would you like to achieve here?'),
      h('div', { class: 'prompt' }, ta, h('div', { class: 'row between wrap' }, h('div', { class: 'row wrap' },
        ui.project && ui.project.attach ? h('label', { class: 'file', title: 'Attach a reference image to this intention. It stays in this browser.' }, '＋ Reference image', h('input', { type: 'file', accept: 'image/*', 'data-intent-reference': '', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) ui.project.attach(f, 'reference'); } })) : null,
        refs.map((a) => h('span', { class: 'refchip', 'data-reference': a.id, title: a.name }, ui.project.urlOf && ui.project.urlOf(a.id) ? h('img', { src: ui.project.urlOf(a.id), alt: '' }) : null, h('span', {}, a.name), h('button', { class: 'iconbtn', 'aria-label': 'Remove ' + a.name, onclick: () => ui.project.detach(a.id) }, '×')))),
        h('button', { class: 'green', 'data-mix-discover': '', disabled: !!this.busy, onclick: () => { this.system = null; this.discover(); } }, this.busy ? 'Working…' : 'Discover →'))),
      S.length ? [h('h3', {}, 'Planting strategies'), h('div', { class: 'preset', role: 'group', 'aria-label': 'Planting strategies', 'data-systems': '' }, S.map((x) => h('button', { 'data-system': x.id, disabled: !!this.busy, title: `${x.name}: ${x.roles.map((r) => r.name).join(', ')}`, onclick: () => this.runSystem(x.id) }, ill(x), h('b', {}, x.name), h('small', { class: 'use', 'data-system-use': '' }, SYSTEM_USE[x.id] || ''), h('span', { class: 'go', 'aria-hidden': 'true' }, '→'))))] : null,
      this.noteEl());
  }

  // ---------------------------------------------------------------- 02 DISCOVER
  card(m) {
    const h = this.h, { V, M } = this.model(m), sys = systemOf(m, this.store), roles = rolesWithPlants(V, M), tw = this.twin(m), I = this.cardInfo.get(m.id), openD = () => { this.modal = { kind: 'detail', id: m.id }; this.ui.refresh(); };
    const src = m.method === 'live_model' ? 'Model proposal' : m.method === 'knowledge_candidate' ? 'Candidate' : m.method === 'deterministic_prototype' ? 'Rule draft' : I && I.kind === 'example' ? 'Offline example' : m.method === 'test_fixture' ? (this.ui.provider.describe().backend === 'fixture' ? 'Test fixture' : 'Offline example') : 'By hand';
    return h('article', { class: 'card', 'data-mix-card': m.id, 'data-system': sys.key, 'data-card-source': m.method }, this.cardArt(m, M, openD),
      h('div', { class: 'body' }, h('div', { class: 'caprow' }, h('span', { class: 'cap', title: sys.note }, sys.name), h('small', {}, src)), h('h2', {}, h('button', { class: 'title', 'data-mix-open': m.id, onclick: openD }, nameIn(m, sys))), h('p', { class: 'concept', 'data-card-concept': '' }, I && I.direction ? I.direction.idea : this.whyOf(m, M)), h('p', { class: 'differs' + (I && I.direction ? '' : ' none'), 'data-card-differs': I && I.direction ? I.direction.id : '', title: 'What sets this candidate apart from the others of the same system' }, I && I.direction ? I.direction.differs : src === 'Offline example' ? 'a hand-written example, not built for your words' : 'no other candidate of this system to set it against'), html(shareBarHtml(M)),
        h('div', { class: 'roles' }, roles.map((r) => h('span', { class: r.open && r.required ? 'open' : '', title: r.members.map((p) => p.name).join(', ') || 'no plant yet' }, r.members[0] ? h('i', { class: 'dot', style: `background:${r.members[0].c}` }) : null, `${r.name} ${r.open ? '–' : r.shareKnown ? r.pct + '%' : ''}`))),
        this.fitLine(m), h('div', { class: 'acts' }, h('button', { 'data-mix-explore': m.id, onclick: openD }, 'Explore →'), tw ? h('button', { 'data-mix-saved': tw.id, title: 'Opens your saved copy', onclick: () => this.open(tw.id, 'board') }, '✓ In palette') : h('button', { class: 'green', 'data-mix-keep': m.id, onclick: () => this.keep(m.id) }, '＋ Palette'))));
  }
  // A SYSTEM THE RULES COULD NOT FILL, as what it is: its roles, which of them the records can fill, what is not on record for the
  // others, the plants that come close, and the way on by hand. `wide` = it is the system the designer chose.
  sysCard(e, wide = false) { const h = this.h, st = systemsOf(this.store).find((x) => x.id === e.id); if (!st) return null; const W = e.why || {}, open = new Map((W.openRoles || []).map((r) => [r.roleId, r])), pool = this.facts().filter((r) => r.regional).length, nm = (id) => { const p = this.store.plant(id); return p ? shortName(p.commonName || p.name) : id; };
    const row = (r) => { const o = open.get(r.id), lacks = o ? (o.lacks || []).map((t) => String(t).replace(/ as a structured claim$/, '')) : [], near = o ? (o.couldFillIfKnown || []).slice(0, 3) : [];
      return h('li', { 'data-system-role': r.id, class: o ? 'open' : '' }, h('div', { class: 'row between' }, h('span', {}, h('b', {}, r.name), h('small', {}, r.required ? ' · required' : ' · optional')), h('button', { class: 'link', 'data-system-role-hand': r.id, onclick: () => this.startByHand(e.id, r.name) }, 'Choose a plant →')),
        h('small', {}, !W.openRoles ? 'not tried for this scope' : !o ? 'the records hold plants for this role' : lacks.length ? `not on record: ${lacks.slice(0, 2).join('; ')}` : 'no plant on record meets this role'),
        near.length ? h('small', {}, `Close, if it were known: ${near.map((c) => `${nm(c.plantId)} (${(c.lacks || []).slice(0, 1).join('')})`).join(', ')}`) : null); };
    return h('article', { class: 'card sysempty' + (wide ? ' wide' : ''), 'data-system-empty': e.id }, h('div', { class: 'body' }, wide ? null : [h('div', { class: 'caprow' }, h('span', { class: 'cap' }, st.name), h('small', {}, 'Not complete from the records')), h('h2', {}, st.name)],
      h('p', {}, W.reason ? cap(W.reason) + '.' : 'The rules could not fill the roles of this system for this scope.'),
      h('ul', {}, st.roles.map(row)),
      h('div', { class: 'acts' }, h('small', {}, `${pool} regionally recorded plants to choose from`), h('button', { class: wide ? 'green' : '', 'data-system-hand': e.id, onclick: () => this.startByHand(e.id) }, 'Build by hand →')))); }
  // the planting systems of Discover: which one is shown, the way to another, and all of them side by side
  setSystem(id, mode = 'one') { if (id && !this.store.structure(id)) return; if (id) this.system = id; if (this.disc) { if (id) this.disc.system = id; } this.discMode = mode; this.modal = null; this.save(); this.ui.refresh(); const b = this.board; if (b) b.scrollTop = 0; }
  // from Customize or My Palette: to the candidates of a system, without going back through Intention. The intention, the scope,
  // the saved mixes and every placement stay as they are; if nothing was discovered for this scope yet, it is built now.
  exploreSystems(id = null, mode = null) { const s = this.s; if (!s) return; if (id) this.system = id; this.discMode = mode || (id ? 'one' : 'compare'); if (!s.proposals.length || (this.disc && this.disc.contextKey !== s.context().key)) { this.view = 'board'; return this.discover(); } if (id && this.disc) this.disc.system = id; this.go('board'); }
  systemNav(chosen, compare, ps, D) { const h = this.h, S4 = systemsOf(this.store), keyOf = (m) => systemOf(m, this.store).key;
    return h('div', { class: 'sysnav', role: 'group', 'aria-label': 'Planting system', 'data-discover-systems': compare ? 'compare' : chosen }, h('span', { class: 'lbl' }, chosen && !compare ? 'Switch system' : 'Planting system'),
      S4.map((x) => { const n = ps.filter((m) => keyOf(m) === x.id).length, on = !compare && chosen === x.id; return h('button', { class: on ? 'on' : '', 'data-discover-system': x.id, 'aria-pressed': String(on), title: `${x.name}: ${x.roles.map((r) => r.name).join(', ')}`, onclick: () => this.setSystem(x.id) }, SYSTEM_TITLE[x.id] || x.name, h('small', {}, n ? String(n) : '–')); }),
      h('button', { class: 'cmp' + (compare ? ' on' : ''), 'data-discover-compare': '', 'aria-pressed': String(compare), onclick: () => this.setSystem(null, compare && chosen ? 'one' : 'compare'), disabled: compare && !chosen }, 'Compare systems')); }
  boardView() {
    const h = this.h, s = this.s, ps = s.proposals, I = s.proposalInfo || {}, off = I.method === 'deterministic_prototype', D = this.disc && off ? this.disc : { empty: [], hidden: [], words: '', system: null }, ctx = s.context(), words = D.words || (!off && s.intent ? s.intent.text : '');
    const cls = (s.out && s.out.versions && s.out.versions.classification) || null, chosen = D.system || null, keyOf = (m) => systemOf(m, this.store).key;
    const origin = I.method === 'live_model' ? 'Model proposals · checked by the engine' : I.method === 'test_fixture' ? I.label || 'Test input' : 'Offline · candidates built by rule, and examples';
    // R3.3 · ONE SYSTEM AT A TIME. The system chosen on Intention is what Discover shows: its candidates and nothing else.
    // The other systems are one explicit step away (the system row), or side by side under Compare systems, each as its own
    // group. Switching never touches the intention, the scope, the saved mixes or what is placed: it is a way of looking.
    const S4 = systemsOf(this.store), compare = !chosen || this.discMode === 'compare', mine = chosen ? ps.filter((m) => keyOf(m) === chosen) : [], eMine = chosen ? D.empty.filter((e) => e.id === chosen) : [];
    const groups = compare ? (() => { const ks = [...S4.map((x) => x.id)]; for (const m of ps) if (!ks.includes(keyOf(m))) ks.push(keyOf(m)); return ks.map((k) => ({ id: k, name: SYSTEM_TITLE[k] || (ps.find((m) => keyOf(m) === k) ? systemOf(ps.find((m) => keyOf(m) === k), this.store).name : k), mixes: ps.filter((m) => keyOf(m) === k), empty: D.empty.filter((e) => e.id === k) })).filter((g) => g.mixes.length || g.empty.length); })() : [];
    return h('div', { class: 'fullpage discoverpage', 'data-mix-discover-page': '', 'data-discover-system': chosen || '' }, h('div', { class: 'heading' }, h('div', {}, h('h1', { 'data-discover-title': '' }, words ? `“${cutTo(words, 90)}”` : 'Planting strategies'),
      h('p', { class: 'ctxline', 'data-discover-context': '' }, h('span', {}, `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}`), cls ? h('span', { 'data-discover-priority': '' }, `Priority ${ctx.priorities && ctx.priorities.length ? ctx.priorities.map((c) => c.schemeLabel + (ctx.priorities.length > 1 ? ` (${c.bedNames.join(', ')})` : '')).join(' · ') : cls.schemeLabel || cls.scheme}`) : null, h('span', { class: 'tag', 'data-discover-origin': I.method || '', title: off ? 'Candidates: the directions of each planting system, filled by rule from the records held. Examples: hand-written. Both are checked by the same engine. Not AI, not ranked.' : null }, origin))), h('button', { 'data-mix-edit-intention': words ? 'open' : 'methods', onclick: () => { this.sub = words ? 'open' : 'methods'; this.go('site'); } }, words ? 'Edit intention' : 'Method Library')),
      this.noteEl(),
      this.systemNav(chosen, compare, ps, D),
      compare ? groups.map((g) => { const st = S4.find((x) => x.id === g.id), cardsOf = [...g.mixes.map((m) => this.card(m)), ...g.empty.map((e) => this.sysCard(e))];
        return h('section', { class: 'sysgroup', 'data-discover-group': g.id }, h('header', {}, st ? h('span', { class: 'ill sketch', 'aria-hidden': 'true' }, html(systemSketch(g.id))) : null, h('div', { class: 'grow' }, h('h2', {}, g.name), h('small', {}, [st ? SYSTEM_USE[g.id] || null : 'Roles named by the author of the example', g.mixes.length ? `${g.mixes.length} for this scope` : 'no complete community from the records'].filter(Boolean).join(' · '))), st ? h('button', { 'data-discover-only': g.id, onclick: () => this.setSystem(g.id) }, 'Show only this system') : null), h('div', { class: 'cards' }, cardsOf)); })
      : [h('h2', { class: 'grouphead', 'data-discover-group': 'chosen' }, SYSTEM_TITLE[chosen] || chosen, h('small', {}, [SYSTEM_USE[chosen] || null, mine.length ? `${mine.length} candidate${mine.length === 1 ? '' : 's'} for this scope` : 'no complete community from the records'].filter(Boolean).join(' · '))),
        eMine.map((e) => this.sysCard(e, true)), mine.length ? h('div', { class: 'cards' }, mine.map((m) => this.card(m))) : null],
      D.prefs && D.prefs.length ? h('p', { class: 'prefsnote', 'data-discover-prefs': String(D.prefs.length) }, h('b', {}, 'Your plant choices'), D.prefs.map((t) => h('span', { class: t.warn ? 'warn' : '' }, t.text))) : null,
      (() => { const NB = D.notBuilt || {}, ids = compare ? Object.keys(NB) : [chosen], rows = ids.flatMap((id) => ((NB[id] || {}).list || []).map((q) => ({ id, ...q }))); if (!rows.length) return null;
        return h('details', { class: 'more', 'data-candidates-not-built': String(rows.length) }, h('summary', {}, `${rows.length} direction${rows.length === 1 ? '' : 's'} not built from the records held`), h('ul', {}, rows.map((q) => h('li', {}, h('b', {}, `${compare ? (SYSTEM_TITLE[q.id] || q.id) + ' · ' : ''}${q.name}`), ` · ${q.reason}${q.lacks && q.lacks.length ? ` Not on record: ${q.lacks.slice(0, 3).join('; ')}.` : ''}`)))); })(),
      D.hidden.length ? h('details', { class: 'more', 'data-discover-hidden': String(D.hidden.length) }, h('summary', {}, `${D.hidden.length} example${D.hidden.length === 1 ? '' : 's'} not shown: the place ${D.hidden.length === 1 ? 'it is' : 'they are'} written for does not occur in this scope`), h('ul', {}, D.hidden.map((x) => h('li', {}, `${x.name} · for ${x.why.toLowerCase()}`)))) : null);
  }
  // ---------------------------------------------------------------- dialogs
  renderModal() {
    const el = this.modalEl, on = this.ui.S.step === 'mix' && this.ready && (!!this.pending || !!this.modal); let body = null;
    if (on) { const k = this.pending ? 'trial' : this.modal.kind; try { body = k === 'trial' ? this.trialView() : k === 'detail' ? this.detailView(this.modal.id) : k === 'finder' ? this.finderView() : k === 'history' ? this.historyView() : k === 'compare' ? this.compareView() : k === 'know' ? this.knowDialog() : null; } catch (e) { if (!(e instanceof MixError)) throw e; body = null; this.note = { kind: 'warn', text: e.message }; } }
    const keep = el.firstChild ? el.firstChild.scrollTop : 0, was = el.dataset.kind, kind = body ? (this.pending ? 'trial' : this.modal.kind) : ''; el.hidden = !body; el.dataset.kind = kind; if (!body) { el.replaceChildren(); if (!this.pending) this.modal = null; return; }
    el.replaceChildren(body); if (was === kind) body.scrollTop = keep;
  }
  dialog(cls, label, head, ...kids) { const h = this.h; return h('div', { class: 'dialog ' + cls, role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, h('header', {}, head, this.pending ? null : h('button', { class: 'iconbtn', 'aria-label': 'Close', 'data-dialog-close': '', onclick: () => this.closeModal() }, '×')), kids); }
  // STRATEGY DETAIL: one strategy larger, still inside Discover. Read only; it is changed in Customize.
  // Left: the design outcome (plan and form, composition, the year of the community, the fit on the scope). Right: the knowledge
  // behind it as a trace whose parts open what they rest on (src/mixui/trace.js). The species table and calendar are Customize's.
  detailView(id) {
    const h = this.h, s = this.s, m = s.proposals.find((x) => x.id === id) || s.mix(id); if (!m) return null;
    const { V, M } = this.model(m), sys = systemOf(m, this.store), roles = rolesWithPlants(V, M), tw = this.twin(m), ctx = s.context(m.scope), P = m.validation.premise, S3 = m.validation.suitability, F = m.validation.fit && m.validation.fit.allMembers, claims = V.sources.claims || [], unv = claims.filter((c) => c.evidenceStatus === 'unverified').length;
    const srcs = (() => { const by = new Map(); for (const c of claims) by.set(c.sourceId, (by.get(c.sourceId) || 0) + 1); const T = new Map((V.sources.sources || []).map((x) => [x.id, x])); return [...by].sort((a, b) => b[1] - a[1]).map(([sid, n]) => ({ n, S: T.get(sid) || { id: sid, title: sid } })); })();
    const bar = F ? (() => { const t = F.supported + F.notSupported + F.unknown || 1; return h('div', { class: 'a3', title: `every plant fits ${m2(F.supported)} m² · one is known not to fit ${m2(F.notSupported)} m² · not known ${m2(F.unknown)} m²` }, h('i', { class: 'ok', style: `width:${(F.supported / t) * 100}%` }), h('i', { class: 'no', style: `width:${(F.notSupported / t) * 100}%` }), h('i', { class: 'un', style: `width:${(F.unknown / t) * 100}%` })); })() : null;
    const goCustom = (memberId = null) => { this.open(tw ? tw.id : m.id, 'board'); const o = s.mix(s.openMixId); if (memberId && o && o.members.some((x) => x.id === memberId)) this.select(memberId); };
    const D = traceData(this, m, { V, M, sys, roles }), behind = h('div', { class: 'behind', 'data-detail-knowledge': '' }); if (this.modal.node === undefined) this.modal.node = null;
    const cp = h('div', { class: 'detailplan', 'data-detail-plan': '' }), pickNode = (k) => { this.modal.node = this.modal.node === k ? null : k; draw(); };
    // the Community Plan of the same candidate, linked to the graph: what is lit there (a plant, the plants of a role, the plants one kind of
    // evidence speaks for) stays drawn, the rest steps back; a group of the plan selects its plant in the graph
    const drawPlan = () => { const lit = new Set(); if (this.modal.node && this.modal.node !== 'all') behind.querySelectorAll('.tr-node.plant.on, .tr-node.plant.lit').forEach((n) => { const x = m.members.find((k) => 'plant:' + k.id === n.dataset.kg); if (x) lit.add(x.plantId); });
      cp.replaceChildren(this.sampleFigure(m, M, { mode: 'community', kind: this.arrOf(m) || 'area_fill', now: !this._sampleWorker(), focus: lit.size ? lit : null, legend: true, cls: 'mid', scale: 0.75, labels: true, onPick: (mid) => { if (mid) pickNode('plant:' + mid); else if (this.modal.node) pickNode(this.modal.node); } })); cp.dataset.focus = String(lit.size); };
    const draw = () => { behind.replaceChildren(h('div', { class: 'cap' }, 'Community knowledge · how this mix came about'), renderDerivation(h, html, D, this.modal.node, pickNode, (pid) => goCustom(pid))); drawPlan(); }; draw();
    const under = sys && sys.key === 'struct:under-trees' ? this.crownThumb(ctx) || { svg: null } : null;
    const why = this.whyOf(m, M).split(' Built by rule:')[0], mode = MODE_WORD[M.mode] + '.', same = why.trim().replace(/\.$/, '') === mode.replace(/\.$/, '');
    return this.dialog('detaildlg', 'Strategy detail', h('div', {}, h('h1', { 'data-detail-name': m.id }, nameIn(m, sys)), h('div', { class: 'cap' }, `${sys.name} · strategy detail`)),
      h('div', { class: 'detail2', 'data-mix-detail': m.id }, h('div', { class: 'outcome' }, h('div', { class: 'cap' }, 'Design outcome'),
        h('div', { class: 'pair planpair' }, h('div', {}, h('div', { class: 'planhead' }, h('small', {}, under ? 'Community plan · a sample plot under one crown' : 'Community plan')), cp), h('div', { class: 'formfig' }, h('small', {}, 'Form'), svg(section(M, { crown: !!under })))),
        // GATE B · F05: the sample is a diagram; the real relation of crown and understorey on this scope is drawn from the site
        under && under.svg ? h('div', { class: 'crownsite', 'data-detail-crowns': '' }, under.svg, h('p', {}, h('b', {}, `On ${under.label}`), h('br'), under.underM2 > 0 ? `under recorded crowns ${m2(under.underM2)} m² of ${m2(under.areaM2)} m² (filled). The community is written for that ground; elsewhere it is outside its premise.` : 'no recorded crown over this scope: the community has no ground of its own here.')) : null,
        h('p', { class: 'strategyline' }, same ? why : `${why} ${mode}`),
        h('div', { class: 'block' }, h('div', { class: 'cap' }, 'Composition'), html(shareBarHtml(M)), roles.map((r) => h('div', { class: 'line' + (r.open && r.required ? ' warnc' : '') }, r.members[0] ? h('i', { class: 'dot', style: `background:${r.members[0].c}` }) : h('i', { class: 'dot' }), h('span', { class: 'grow' }, r.name, h('small', {}, r.required ? '' : ' · optional')), h('span', {}, r.open ? 'no plant yet' : r.shareKnown ? r.pct + '%' : `${r.members.length} plant${r.members.length === 1 ? '' : 's'}`)))),
        h('div', { class: 'block' }, h('div', { class: 'cap' }, 'Through the year'), seasonStrip(h, V)),
        h('div', { class: 'block', 'data-detail-fit': '' }, h('div', { class: 'cap' }, 'Fit on the scope'), h('div', { class: 'row between' }, h('span', {}, `${ctx.label}${ctx.areaM2 ? ` · ${m2(ctx.areaM2)} m²` : ''}`), h('b', { 'data-suitability': S3.state }, SUIT_WORD[S3.state])), bar,
          P ? h('small', {}, `Written for ${P.conditions.map((c) => c.label || String(c.field)).join(' and ').toLowerCase()}: ${m2(P.areaM2.supported)} m² of this scope`) : null,
          (S3.unknownBecause || []).length ? h('small', {}, `Not known: ${S3.unknownBecause.slice(0, 2).join('; ').toLowerCase()}`) : null),
        h('details', { class: 'block', 'data-detail-sources': '' }, h('summary', {}, `Sources · ${claims.length} plant record${claims.length === 1 ? '' : 's'}${unv ? `, ${unv} not verified` : ''}`), h('p', {}, h('small', {}, METHOD_WORD[m.method] || m.method)),
          h('ul', { class: 'tr-src' }, srcs.map(({ n, S }) => h('li', {}, S.url ? h('a', { href: S.url, target: '_blank', rel: 'noopener' }, S.title || S.id) : S.title || S.id, h('small', {}, ` · ${n} record${n === 1 ? '' : 's'}`)))))),
        behind),
      h('div', { class: 'end' }, h('button', { 'data-detail-back': '', onclick: () => this.closeModal() }, 'Back to Discover'), h('span', { class: 'grow' }), tw ? h('span', { class: 'savedstate', 'data-detail-saved': tw.id, 'data-brush': this.recipeOf(tw).executable ? 'ready' : 'draft' }, this.recipeOf(tw).executable ? 'Brush ready' : 'Draft saved') : h('button', { 'data-mix-keep': m.id, onclick: () => this.saveRecipe(m) }, this.recipeOf(m).executable ? 'Save Brush' : 'Save draft'), h('button', { class: 'green', 'data-detail-customize': m.id, onclick: () => goCustom() }, 'Customize →')));
  }

  // ---------------------------------------------------------------- 03 CUSTOMIZE
  // One screen: the community (drawings, ratio, plants, season, site fit) and, beside it, what is known about the selected plant
  // and between plants. Every change is a trial first.
  focusView() {
    const h = this.h, s = this.s, m = s.mix(s.openMixId), { V, M } = this.model(m), sys = this.sysOf(m), inPal = s.palette.includes(m.id), C = V.composition, roles = rolesWithPlants(V, M), sel = s.memberId, open = (C.completeness && C.completeness.requiredOpen) || [], ps = new Map(M.ps.map((p) => [p.id, p]));
    const pickFrom = (e) => { const g = e.target.closest('[data-member]'); if (g) this.select(g.dataset.member === sel ? null : g.dataset.member); }, mark = (w) => { if (!sel) return w; for (const v of w.querySelectorAll('svg')) v.classList.add('dim'); for (const g of w.querySelectorAll('[data-member]')) if (g.dataset.member === sel) g.classList.add('on'); return w; };
    const drawing = (title, str) => { const w = svg(str); w.addEventListener('click', pickFrom); return h('div', {}, h('div', { class: 'cap' }, title), mark(w)); }, bar = html(shareBarHtml(M, { selected: sel })); bar.addEventListener('click', pickFrom);
    const finder = (mode, x = null, role = null) => { this.fd = { mode, mixId: m.id, memberId: x ? x.id : null, system: null, q: '', chips: new Set(mode === 'replace' ? ['form'] : []), forms: new Set(), role, share: '' }; this.modal = { kind: 'finder' }; this.ui.refresh(); };
    const T = (label, edit) => ({ label, mixId: m.id, expectRevision: m.revision, edit });
    const noRole = C.members.length === 1 && this.arrOf(m) === 'row' && !m.structureRef;
    const rows = C.members.map((x) => { const p = ps.get(x.id) || {}; return h('tr', { class: 'selectable' + (sel === x.id ? ' selected' : ''), 'data-member-row': x.id, onclick: () => this.select(sel === x.id ? null : x.id) }, h('td', {}, h('span', { class: 'row' }, h('i', { class: 'dot', style: `background:${p.c || '#ccc'}` }), html(`<span class="pn">${nameLinesHtml(this.store.plant(x.plantId) || { name: x.name, commonNames: x.commonName ? [x.commonName] : [] })}</span>`))), h('td', { class: x.role === 'Unassigned' ? 'unkv' : '' }, noRole ? '' : x.role), h('td', {}, p.shareKnown ? p.pct + '%' : h('span', { class: 'unkv' }, 'not set')),
      h('td', { class: 'acts' }, h('button', { 'data-row-replace': x.id, title: 'Choose another plant for this place in the community from the Database. It comes back as a trial.', onclick: (e) => { e.stopPropagation(); this.dbReplace(m, x); } }, 'Replace'), h('button', { class: 'iconbtn', 'data-row-remove': x.id, 'aria-label': `Remove ${x.commonName || x.name}`, title: 'Remove from this community', disabled: C.members.length < 2, onclick: (e) => { e.stopPropagation(); this.propose(() => T(`remove ${x.commonName || shortName(x.name)}`, { type: 'remove_member', memberId: x.id })); } }, '×'))); });
    const gaps = roles.filter((r) => r.open).map((r) => h('tr', { 'data-role-open': r.id }, h('td', { class: r.required ? 'warnc' : 'unkv' }, 'No plant yet'), h('td', {}, r.name), h('td', {}, h('small', {}, r.required ? 'required' : 'optional')), h('td', { class: 'acts' }, h('button', { 'data-role-fill': r.id, onclick: () => this.dbAdd(m, r.name) }, '＋ Add'))));
    // one screen: the drawings stay, the member table and the calendar scroll on their own, the knowledge of the selection is beside them
    return h('div', { class: 'fullpage custom', 'data-mix-customize': m.id }, h('div', { class: 'heading' }, h('div', { class: 'row namerow' }, h('h1', { 'data-mix-name': m.id, title: this.whyOf(m, M) }, nameIn(m, sys)), h('span', { class: 'tag', title: sys.note }, sys.name + (sys.basis === 'inferred' ? ' · inferred' : ''))),
        h('div', { class: 'row wrap' }, open.length ? h('span', { class: 'tag warn', 'data-mix-incomplete': '' }, `Incomplete draft · needs ${open.map((r) => r.name).join(', ')}`) : null, h('button', { class: 'link', 'data-custom-explore': '', title: 'The other candidates of this planting system. This mix, the intention and the scope stay as they are.', onclick: () => this.exploreSystems(SYSTEM_IDS.includes(sys.key) ? sys.key : null) }, 'Other candidates'), (() => { const sel = h('select', { class: 'syssel', 'data-custom-system': '', 'aria-label': 'Switch planting system', onchange: (e) => { const v = e.target.value; if (v) this.exploreSystems(v === 'compare' ? null : v, v === 'compare' ? 'compare' : null); } }, h('option', { value: '' }, 'Switch system…'), systemsOf(this.store).map((x) => h('option', { value: x.id }, SYSTEM_TITLE[x.id] || x.name)), h('option', { value: 'compare' }, 'Compare systems')); return sel; })(), h('button', { class: 'link', 'data-mix-history': '', onclick: () => { this.modal = { kind: 'history' }; this.ui.refresh(); } }, 'History'), (() => { const R = this.recipeOf(m); return inPal ? h('span', { class: 'savedstate', 'data-mix-saved': m.id, 'data-brush': R.executable ? 'ready' : 'draft', title: R.executable ? 'Saved in My Palette. Ready to paint in Composition.' : 'Saved in My Palette as a draft: Review lists what Composition still needs.' }, R.executable ? 'Brush ready' : 'Draft saved') : h('button', { class: R.executable ? 'green' : '', 'data-mix-keep': m.id, 'data-brush': R.executable ? 'ready' : 'draft', title: R.executable ? 'Saves this recipe to My Palette, ready to paint in Composition.' : 'Saves it to My Palette as a draft. Composition can paint it once Review is settled.', onclick: () => this.saveRecipe(m) }, R.executable ? 'Save Brush' : 'Save draft'); })(), inPal ? h('button', { 'data-open-palette': '', onclick: () => this.go('palette') }, 'My Palette →') : null)),
      this.noteEl(),
      h('div', { class: 'mixgrid' }, h('section', { class: 'study', 'aria-label': 'Community' }, h('div', { class: 'cphead' }, h('div', { class: 'cap' }, 'Concept plan'), this.arrangementBar(m)), h('div', { class: 'large recipe' }, this.conceptPlan(m, M, sel), drawing('Form', section(M))), bar,
          h('div', { class: 'lower' }, h('div', { class: 'members' }, h('div', { class: 'row between sticky' }, h('h3', {}, 'Community composition'), h('button', { 'data-row-add': '', title: 'Add one or several plants from the Database. They come back as a trial of this community.', onclick: () => this.dbAdd(m) }, '＋ Add plant')),
              h('table', { class: 'table', 'data-mix-members': '' }, h('thead', {}, h('tr', {}, h('th', {}, 'Plant'), h('th', {}, noRole ? '' : 'Role'), h('th', {}, 'Target'), h('th', {}))), h('tbody', {}, rows, gaps))),
            h('div', { class: 'side' }, h('h3', {}, 'Seasonal calendar'), this.calendar(V, M, sel, (id) => this.select(sel === id ? null : id)), this.fitBlock(m, V, M, sel)))),
        this.knowPanel(m, V, M)));
  }
  fitMap(m, sel) {
    const s = this.s, ctx = s.context(m.scope), mem = m.members.filter((x) => !sel || x.id === sel), cov = mem.map((x) => coverageOf(x, ctx, s.cache).per), state = (id) => { let unk = false; for (const per of cov) { const st = per.get(id); if (st === 'not_supported') return 'no'; if (st !== 'supported') unk = true; } return unk ? 'unk' : 'ok'; };
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const ax = (this.ui.ws.grid && this.ui.ws.grid.m && this.ui.ws.grid.m.ax) || { ox: 0, oy: 0, dx: 1, dy: 0 }, uv = ([x, y]) => [(x - ax.ox) * ax.dx + (y - ax.oy) * ax.dy, -(x - ax.ox) * ax.dy + (y - ax.oy) * ax.dx];
    const ring = (g, fn) => { for (const poly of g.coordinates) for (const r of poly) fn(r.map(uv)); }, ext = (g) => ring(g, (r) => { for (const [x, y] of r) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } });
    const beds = s.out.beds, inScope = new Set(ctx.fragments.map((f) => f.bedId)); for (const b of beds) if (inScope.has(b.bedId)) ext(b.geometry); if (!isFinite(x0)) return '';
    const pad = Math.max(1.5, (x1 - x0) * 0.06), W = 520, sc = W / (x1 - x0 + 2 * pad), Hh = Math.max(120, Math.round((y1 - y0 + 2 * pad) * sc)), X = (x) => ((x - x0 + pad) * sc).toFixed(1), Y = (y) => ((y1 - y + pad) * sc).toFixed(1);
    const d = (g) => { let out = ''; ring(g, (r) => { out += 'M' + r.map(([x, y]) => X(x) + ' ' + Y(y)).join('L') + 'Z'; }); return out; }, FILL = { ok: '#a8bd9c', no: '#d9a393', unk: 'url(#fitunk)' };
    let body = '<defs><pattern id="fitunk" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#f3f5f0"/><line x1="0" y1="0" x2="0" y2="5" stroke="#cfd6ca" stroke-width="1.6"/></pattern></defs>';
    for (const f of ctx.fragments) body += `<path d="${d(f.geometry)}" fill="${FILL[state(f.fragmentId)]}" stroke="#fff" stroke-width=".25" fill-rule="evenodd"/>`;
    for (const b of beds) if (inScope.has(b.bedId)) body += `<path d="${d(b.geometry)}" fill="none" stroke="#5f7a57" stroke-width="1.1" fill-rule="evenodd"><title>${esc(b.name)}</title></path>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="fitmap" data-fit-map="" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="The scope by what is known about the fit of ${sel ? 'the selected plant' : 'every plant of this community'}">${body}</svg>`;
  }
  // site fit, folded: a map of the scope and one bar a plant. Opened on demand (the map is computed then).
  fitBlock(m, V, M, sel) { const h = this.h, S3 = m.validation.suitability, ctx = this.s.context(m.scope), mem = new Map(V.conditions.members.map((x) => [x.id, x])), open = !!this.fitOpen; let map = null; if (open) { try { map = html(this.fitMap(m, sel)); } catch { map = null; } }
    const a3 = (x) => { const c = x.combined, t = c.supported + c.notSupported + c.unknown || 1; return h('div', { class: 'a3', title: `fits ${m2(c.supported)} m² · known not to fit ${m2(c.notSupported)} m² · unknown ${m2(c.unknown)} m²` }, h('i', { class: 'ok', style: `width:${(c.supported / t) * 100}%` }), h('i', { class: 'no', style: `width:${(c.notSupported / t) * 100}%` }), h('i', { class: 'un', style: `width:${(c.unknown / t) * 100}%` })); };
    const el = h('details', { class: 'fitrow', 'data-mix-fit': S3.state }, h('summary', {}, `Site fit on ${ctx.label} · ${SUIT_WORD[S3.state].toLowerCase()}`), open ? h('div', { class: 'fitlayout' }, h('div', {}, map, h('div', { class: 'legendk', style: 'margin-top:6px' }, h('span', {}, h('i', { class: 'ok' }), sel ? 'the selected plant fits' : 'every plant fits'), h('span', {}, h('i', { class: 'no' }), 'a plant is known not to fit'), h('span', {}, h('i', { class: 'un' }), 'not known'))),
      h('div', {}, M.ps.map((p) => (mem.get(p.id) ? h('div', { style: 'margin-bottom:6px' }, h('small', {}, p.name + (mem.get(p.id).failing && mem.get(p.id).failing.length ? ' · ' + mem.get(p.id).failing.join(', ') : '')), a3(mem.get(p.id))) : null)))) : null);
    el.open = open; el.addEventListener('toggle', () => { if (el.open !== !!this.fitOpen) { this.fitOpen = el.open; this.ui.refresh(); } }); return el; }

  // PLANT KNOWLEDGE (the right side of Customize): what is said between the plants of this community, and about the selected one
  // R3.3 · what counts as a line between two plants: a source record, an inference from two records, or a relation the author of
  // the mix states for exactly these two. Holding the same role, or one role being planned over another, is the STRUCTURE of the
  // mix (shown by the grouping of the ring and the role under each name); it is not a relation between two species and no line is
  // drawn for it.
  relEdges(V) { return (V.relationships.edges || []).filter((e) => e.kind !== 'same_role' && e.kind !== 'planned_structure'); }
  relPairs(V) { const P = new Map(), rank = { recorded: 3, design_proposal: 2, derived: 1 }; this.relEdges(V).forEach((e) => { const [a, b] = e.memberRefs || []; if (!a || !b || a === b) return; const k = [a, b].sort().join('|'), g = P.get(k) || P.set(k, { key: k, a, b, edges: [], basis: e.basis }).get(k); g.edges.push(e); if ((rank[e.basis] || 0) > (rank[g.basis] || 0)) g.basis = e.basis; }); return P; }
  // The plants of the community as their own drawings, set by role around a ring; a line is a relation that is on record, computed
  // or intended, and nothing else is drawn. The relations of the selected plant (or the selected pair) carry their word.
  relGraph(V, M, sel, pair, big = false) {
    const roleOf = new Map(V.composition.members.map((x) => [x.id, x.role])), rl = [...new Set(M.ps.map((p) => roleOf.get(p.id)))], ord = rl.flatMap((r) => M.ps.filter((p) => roleOf.get(p.id) === r));
    // the ring: names stand OUTSIDE it, beside their plant (left of the left half, right of the right half, above the top, below the
    // bottom), and the ring grows with the number of plants, so two names never share a place
    const n = ord.length, few = n <= 2, W = big ? 600 : 372, R = n > 9 ? (big ? 17 : 14) : big ? 21 : 18, H = few ? (big ? 200 : 150) : Math.max(big ? 360 : 250, (big ? 150 : 120) + n * (big ? 30 : 23)), cx = W / 2, cy = H / 2 + (few ? 8 : 0), rx = few ? W / 2 - (big ? 96 : 74) : W / 2 - (big ? 186 : 128), ry = few ? H / 2 - (big ? 62 : 54) : H / 2 - R - 24, a0 = n === 2 ? Math.PI : -Math.PI / 2 + (n % 4 === 0 ? Math.PI / n : 0), ang = (i) => a0 + (i * 2 * Math.PI) / n, pos = new Map(ord.map((p, i) => [p.id, n === 1 ? [cx, cy] : [cx + rx * Math.cos(ang(i)), cy + ry * Math.sin(ang(i))]])), DASH = { recorded: '', derived: ' stroke-dasharray="4 3"', design_proposal: ' stroke-dasharray="1.5 3"' };
    const word = (P) => { const e = ['recorded', 'design_proposal', 'derived'].flatMap((b) => P.edges.filter((k) => k.basis === b))[0]; return e ? cutTo(String(e.kind || '').replace(/_/g, ' '), 24) : ''; }, f1 = (v) => v.toFixed(1);
    const PAIRS = this.relPairs(V), near = new Set(); if (pair) pair.split('|').forEach((x) => near.add(x)); else if (sel) { near.add(sel); for (const P of PAIRS.values()) if (P.a === sel || P.b === sel) { near.add(P.a); near.add(P.b); } }
    let g = `<rect data-blank="" x="0" y="0" width="${W}" height="${H}" fill="#fff" fill-opacity="0"/>`, labels = ''; for (const P of PAIRS.values()) { const A = pos.get(P.a), B = pos.get(P.b); if (!A || !B) continue; const on = pair === P.key, mine = !pair && sel && (P.a === sel || P.b === sel), dim = (pair && !on) || (!pair && sel && !mine);
      g += `<g data-edge="${esc(P.key)}"${dim ? ' opacity=".3"' : ''}><line x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}" stroke="${on ? '#D4573B' : mine ? (P.basis === 'recorded' ? '#4f6e46' : '#7f8f77') : P.basis === 'recorded' ? '#8fa486' : '#b9c2b3'}" stroke-width="${on ? 2 : mine ? 1.5 : 0.9}"${DASH[P.basis] || ''}/><line x1="${f1(A[0])}" y1="${f1(A[1])}" x2="${f1(B[0])}" y2="${f1(B[1])}" stroke="#000" stroke-opacity="0" stroke-width="12"/><title>${esc(REL_WORD[P.basis] || P.basis)}: ${esc(word(P))}${P.edges.length > 1 ? ` · ${P.edges.length} relations` : ''}</title></g>`;
      // the word of a line is shown for the line that is clicked, and for the one under the pointer; never for all at once
      { const t = word(P), w = Math.max(30, t.length * 4.9 + 10), k = 0.5, mx = A[0] + (B[0] - A[0]) * k, my = A[1] + (B[1] - A[1]) * k; if (t) labels += `<g data-edge="${esc(P.key)}" data-edge-label="${on ? 'on' : ''}"><rect x="${f1(mx - w / 2)}" y="${f1(my - 7.5)}" width="${f1(w)}" height="15" rx="7.5" fill="#fff" stroke="${on ? '#D4573B' : '#c9d2c2'}" stroke-width=".8"/><text x="${f1(mx)}" y="${f1(my + 3.2)}" font-size="9" text-anchor="middle" fill="${on ? '#9a3d27' : '#56624f'}">${esc(t)}</text></g>`; } }
    let nodes = ''; ord.forEach((p, i) => { const [x, y] = pos.get(p.id), on = p.id === sel && !pair, inPair = pair && pair.split('|').includes(p.id), role = roleOf.get(p.id) || '', c = few ? 0 : Math.cos(ang(i)), sn = few ? 1 : Math.sin(ang(i)), side = !few && Math.abs(c) > 0.3;
      const anchor = side ? (c > 0 ? 'start' : 'end') : 'middle', tx = side ? x + Math.sign(c) * (R + 7) : x, ny = side ? y - 1 : sn > 0 ? y + R + 13 : y - R - 15, fs = big ? 11 : 10, fr = big ? 9.5 : 8.5;
      nodes += `<g data-member="${esc(p.id)}"${near.size && !near.has(p.id) ? ' opacity=".38"' : ''}><circle cx="${f1(x)}" cy="${f1(y)}" r="${R}" fill="${on || inPair ? '#f1f5ed' : '#fff'}" stroke="${on ? '#3B3F38' : inPair ? '#D4573B' : '#aab5a4'}" stroke-width="${on || inPair ? 1.8 : 1}"/>${glyph(p, x, y + R * 0.62, R * 1.4, p.f === 'Groundcover' ? R * 0.62 : R * 1.36, 1)}<text x="${f1(tx)}" y="${f1(ny)}" font-size="${fs}" text-anchor="${anchor}" fill="#3b3f38"${on ? ' font-weight="600"' : ''}>${esc(cutTo(p.name, big ? 28 : 20))}</text><text x="${f1(tx)}" y="${f1(ny + (big ? 12 : 10.5))}" font-size="${fr}" text-anchor="${anchor}" fill="#7d8878">${esc(cutTo(role, big ? 32 : 24))}</text><title>${esc(p.name)} · ${esc(role)}</title></g>`; });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="The plants of this community by role, and the relations between them">${g}${nodes}${labels}</svg>`;
  }
  knowPanel(m, V, M, big = false) {
    const h = this.h, s = this.s, sel = s.memberId && M.ps.some((p) => p.id === s.memberId) ? s.memberId : null, pairs = this.relPairs(V), pair = this.pair && pairs.has(this.pair) ? this.pair : null, graph = svg(this.relGraph(V, M, sel, pair, big), 'graph'), nm = (id) => (M.ps.find((p) => p.id === id) || { name: id }).name;
    // a plant: it and its direct relations stay, the rest steps back. A line: its knowledge and its source. The empty ground: everything back.
    graph.addEventListener('click', (e) => { const ed = e.target.closest('[data-edge]'), nd = e.target.closest('[data-member]'); if (nd) { this.pair = null; if (s.memberId === nd.dataset.member) this.ui.refresh(); else this.select(nd.dataset.member); } else if (ed) { this.pair = this.pair === ed.dataset.edge ? null : ed.dataset.edge; this.ui.refresh(); } else if (this.pair || s.memberId) { this.pair = null; if (s.memberId) this.select(null); else this.ui.refresh(); } });
    const hover = (k) => { for (const l of graph.querySelectorAll('[data-edge-label]')) l.classList.toggle('show', !!k && l.dataset.edge === k); };
    graph.addEventListener('mouseover', (e) => { const ed = e.target.closest('[data-edge]'); hover(ed ? ed.dataset.edge : null); }); graph.addEventListener('mouseleave', () => hover(null));
    const of = sel ? [...pairs.values()].filter((P) => P.a === sel || P.b === sel) : [...pairs.values()], rec = of.filter((P) => P.basis === 'recorded'), wordOf = (P) => { const e = ['recorded', 'design_proposal', 'derived'].flatMap((b) => P.edges.filter((k) => k.basis === b))[0]; return e ? String(e.kind || '').replace(/_/g, ' ') : ''; };
    const overview = h('div', { class: 'relsum', 'data-rel-summary': sel || '' }, h('p', {}, h('small', {}, sel ? `${nm(sel)}: ${of.length ? `something is known with ${of.length} other plant${of.length === 1 ? '' : 's'} of this community (${of.reduce((t, P) => t + P.edges.length, 0)} relation${of.reduce((t, P) => t + P.edges.length, 0) === 1 ? '' : 's'})${rec.length ? `, ${rec.length} from a source record` : ', none from a source record'}.` : 'no relation with another plant of this community is on record or computable. That is unknown, not “no relation”.'}` : `${M.ps.length} plants${pairs.size ? ` · ${pairs.size} pair${pairs.size === 1 ? '' : 's'} with something known between them${rec.length ? `, ${rec.length} from a source record` : ''}` : ''}. Select a plant for what is known about it, or a line for the relation and its source. The ring groups the plants by role; a role is not drawn as a relation.`)),
      (sel ? of : rec).length ? h('ul', { class: 'rellist' }, (sel ? of : rec).slice(0, big ? 12 : 5).map((P) => h('li', {}, h('button', { class: 'link', 'data-rel-open': P.key, onclick: () => { this.pair = P.key; this.ui.refresh(); } }, `${nm(P.a === sel ? P.b : P.a)}${sel ? '' : ' × ' + nm(P.b)}`), h('small', {}, ` · ${wordOf(P)} · ${(REL_WORD[P.basis] || P.basis).toLowerCase()}`)))) : null);
    const kinds = [...new Set([...pairs.values()].map((P) => P.basis))];
    return h('section', { class: 'study know', 'data-mix-knowledge': '', 'aria-label': 'Plant knowledge' }, h('div', { class: 'row between' }, h('h3', {}, 'Plant knowledge'), big ? null : h('button', { class: 'link', 'data-know-expand': '', onclick: () => { this.modal = { kind: 'know' }; this.ui.refresh(); } }, 'Expand')),
      M.ps.length > 1 ? [graph, pairs.size ? h('div', { class: 'relkey', 'data-rel-key': '' }, ['recorded', 'derived', 'design_proposal'].filter((b) => kinds.includes(b)).map((b) => h('span', { class: 'reltag ' + b, title: REL_NOTE[b] }, REL_WORD[b]))) : h('small', {}, 'No relation between these plants is on record or computable. That is unknown, not “no relation”.')] : null,
      // one thing at a time: a line gives the relation, a plant gives the plant, the empty ground gives the relations of the whole
      pair ? this.edgePanel(pairs.get(pair), M, V) : sel ? this.plantPanel(m, V, M, sel, M.ps.length > 1 ? { n: of.reduce((t, P) => t + P.edges.length, 0), plants: of.length } : null) : M.ps.length > 1 ? overview : M.ps[0] ? this.plantPanel(m, V, M, M.ps[0].id) : null);
  }
  edgePanel(P, M, V = null) { const h = this.h, nm = (id) => (M.ps.find((p) => p.id === id) || { name: id }).name, CL = new Map(((V && V.sources.claims) || []).map((c) => [c.claimId || c.id, c])), SR = new Map(((V && V.sources.sources) || []).map((x) => [x.id, x]));
    // the sources of a relation: the records it refers to, by the source that holds them (folded; opened on request)
    // A record is found by its claim id in the view of this mix, else in the knowledge base itself; a relation that is itself the
    // record (a survey co-listing) names its source directly.
    const known = (f) => { try { return f() || null; } catch { return null; } };
    const srcOf = (e) => { const by = new Map(); for (const r of e.refs || []) { const c = CL.get(r), k = c || SR.has(r) ? null : known(() => this.store.claim(r)), sid = c ? c.sourceId : SR.has(r) ? r : k && k.source ? k.source.id : null; if (sid) by.set(sid, (by.get(sid) || 0) + 1); }
      if (!by.size && e.sourceId) by.set(e.sourceId, 1);
      return [...by].map(([sid, n]) => ({ n, S: SR.get(sid) || known(() => this.store.source(sid)) || { id: sid, title: sid } })); };
    // a line is read under three words: the relation itself, the kind of evidence it is, and the records it rests on
    const kv = (k, ...v) => h('tr', {}, h('td', {}, k), h('td', {}, v));
    return h('div', { 'data-edge-detail': P.key }, h('div', { class: 'row between' }, h('h2', {}, `${nm(P.a)} × ${nm(P.b)}`), h('button', { class: 'link', 'data-edge-back': '', onclick: () => { this.pair = null; this.ui.refresh(); } }, this.s.memberId ? 'Back to plant' : 'All relations')),
      ['recorded', 'design_proposal', 'derived'].flatMap((b) => P.edges.filter((e) => e.basis === b)).map((e) => { const ss = srcOf(e), n = (e.refs || []).length;
        return h('table', { class: 'kv relkv', 'data-rel-basis': e.basis }, h('tbody', {},
          kv('Relation', h('b', {}, cap(String(e.kind || '').replace(/_/g, ' '))), e.statement ? h('p', {}, e.statement) : null),
          kv('Evidence', h('span', { class: 'reltag ' + e.basis, title: REL_NOTE[e.basis] }, REL_WORD[e.basis] || e.basis), e.method ? h('p', {}, h('small', {}, `How: ${e.method}.`)) : null, e.caution ? h('p', {}, h('small', {}, cap(e.caution) + '.')) : null),
          kv('Source', ss.length ? h('ul', { class: 'tr-src', 'data-edge-sources': '' }, ss.map(({ n: k, S }) => h('li', {}, S.url ? h('a', { href: S.url, target: '_blank', rel: 'noopener' }, S.title || S.id) : S.title || S.id, h('small', {}, ` · ${k} record${k === 1 ? '' : 's'}`))))
            : h('span', { class: 'unkv', 'data-edge-sources': 'none' }, e.basis === 'design_proposal' ? 'Stated by the author of this mix; no source record.' : n ? `${n} record${n === 1 ? '' : 's'}; the source is not named` : 'No source record')))); })); }
  plantPanel(m, V, M, id, rel = null) {
    const h = this.h, s = this.s, x = m.members.find((k) => k.id === id), cx = V.composition.members.find((k) => k.id === id), p = M.ps.find((k) => k.id === id); if (!x || !p || !cx) return null;
    let F = null, ev = null; try { F = plantFacts(this.store, x.plantId, this.engine.region); ev = regionalEvidence(F); } catch { F = null; }
    // what is not on record is said as Unknown (with the reason where there is one); a size of zero is not a size
    const unk = (t = '') => h('span', { class: 'unkv', title: t || 'not on record' }, 'Unknown', t ? h('small', {}, ' · ' + t) : null), rng = (r) => (r && typeof r.min === 'number' && typeof r.max === 'number' && r.max > 0 ? (r.min === r.max ? `${r.min} m` : `${r.min}–${r.max} m`) : null), size = (v) => typeof v === 'number' && v > 0, words = (a) => (Array.isArray(a) && a.length ? a.map((v) => String(v).replace(/^[a-z]+:/, '').replace(/_/g, ' ')).join(', ') : null);
    const sea = V.season.rows.find((r) => r.id === id) || {}, fit = V.conditions.members.find((k) => k.id === id), cover = !!(x.proportion && x.proportion.intent === 'cover'), T = (label, edit) => ({ label, mixId: m.id, expectRevision: m.revision, edit });
    const kv = (k, v) => h('tr', {}, h('td', {}, k), h('td', {}, v));
    // target share: a ground share is set as the percentage shown; the others keep their ratio and fill the rest (one change, tried whole)
    const val = h('b', {}, p.shareKnown ? p.pct + '%' : 'not set'), go = h('button', { 'data-member-share-set': '', hidden: true }, 'Try this share');
    const range = cover ? h('input', { type: 'range', min: '5', max: '90', step: '1', value: String(p.pct), 'aria-label': 'Target share of the ground in percent', 'data-member-share': '', oninput: (e) => { val.textContent = Math.round(Number(e.target.value)) + '%'; go.hidden = false; } }) : h('input', { type: 'number', min: '0', step: 'any', value: x.proportion ? x.proportion.value : x.weight, 'aria-label': 'Relative number of plants', 'data-member-share': '', oninput: () => { go.hidden = false; } });
    go.onclick = () => { const n = Number(range.value); if (!cover) { this.propose(() => T(`change the relative number of ${p.name}`, { type: 'set_weight', memberId: x.id, weight: n })); return; }
      const P = Math.round(n) / 100, own = { type: 'set_cover_share', memberId: x.id, coverShare: P }, others = m.members.filter((k) => k.id !== x.id && k.proportion && k.proportion.intent === 'cover' && typeof k.proportion.value === 'number'), sumO = others.reduce((a, k) => a + k.proportion.value, 0);
      const ops = P > 0 && P < 1 && others.length && sumO > 0 ? [own, ...others.map((k) => ({ type: 'set_cover_share', memberId: k.id, coverShare: Math.round((k.proportion.value * (1 - P) / sumO) * 10000) / 10000 }))] : [own];
      this.propose(() => T(`set ${p.name} to ${Math.round(n)} % of the ground` + (ops.length > 1 ? '; the others fill the rest in their ratio' : ''), ops.length > 1 ? { type: 'batch', ops } : own)); };
    const roleNames = [...new Set([...(V.composition.declaredRoles || []).map((r) => r.name), x.role])], roleSel = h('select', { 'data-member-role': '', 'aria-label': 'Role', onchange: (e) => { const t = e.target.value; if (t !== x.role) this.propose(() => T(`role of ${p.name}: ${t}`, { type: 'set_role', memberId: x.id, role: t })); } }, roleNames.map((r) => h('option', { value: r, selected: r === x.role }, r)));
    // a community of the designer's own plants has no method behind it: a role is optional there and may be named freely
    const ownRoles = !(V.composition.declaredRoles || []).some((r) => r.required), roleCell = ownRoles ? h('span', { class: 'rolecell' }, roleSel, h('input', { type: 'text', placeholder: 'or name a role', maxlength: '40', 'data-member-role-own': '', 'aria-label': 'Name a role of your own', onchange: (e) => { const t = e.target.value.trim(); if (t && t !== x.role) this.propose(() => T(`role of ${p.name}: ${t}`, { type: 'set_role', memberId: x.id, role: t })); } })) : roleSel;
    const sizes = cx.sizeOptions || x.sizeOptions, claims = (V.sources.claims || []).filter((c) => (c.memberIds || []).includes(id)), needs = s.knowledgeNeeds(m.id, id), obs = this.store.observations ? this.store.observations(x.plantId) : [];
    const gapList = needs.filter((n) => n.state !== 'pending_model_statement' && n.state !== 'non_local_only');
    const gapsFirst = gapList.some((n) => n.required), gapsEl = gapList.length ? (() => { const row = (n) => h('div', { class: 'gap' + (n.required ? ' req' : ''), 'data-gap': n.key, 'data-gap-state': n.state }, h('div', {}, h('b', {}, cap(n.label)), h('small', {}, ` · ${String(n.state).replace(/_/g, ' ')}${n.required ? ' · needed for ' + String(n.neededFor || '').split(':')[0] : ''}`)),
          h('div', { class: 'row wrap' }, h('button', { class: 'link', 'data-gap-find': n.field, title: 'Looks in the records held; with a model connected, asks it for a cited statement that you review', onclick: () => this.findInfo(m, x, p, n) }, 'Find information'),
            h('button', { class: 'link', 'data-gap-replace': n.field, title: 'Plants of a similar form that have this on record', onclick: () => this.replaceFor(m, x, n) }, 'Recommend replacement'),
            FIELD_FORMS[n.field] ? h('button', { class: 'link', 'data-gap-enter': n.field, title: 'Your own value, kept as your statement and never marked verified', onclick: () => { this.know = { field: n.field, neededFor: n.neededFor, statement: '', src: '', url: '', v: {} }; this.folds.ev = true; this.ui.refresh(); } }, 'Enter my value') : null), this.know && this.know.field === n.field ? this.knowForm(m, x) : null);
        const req = gapList.filter((n) => n.required), opt = gapList.filter((n) => !n.required);
        return h('div', { class: 'gaps', 'data-member-gaps': String(gapList.length) }, h('div', { class: 'cap' }, req.length ? `Missing for this plant · ${req.length} needed` : `Not on record · ${opt.length} optional`), req.map(row), opt.length && req.length ? this.det('gapopt', `${opt.length} more, not needed to go on`, opt.map(row)) : opt.map(row)); })() : null;
    return h('div', { 'data-plant-detail': id }, html(refFigureHtml(plantRef(this.store, x.plantId), { compact: true })), h('div', { class: 'plant' }, h('div', { class: 'pic' }, html(specimen(p))), h('div', {}, html(`<h2 class="pn" data-member-name="${String(id).replace(/[&<>"]/g, '')}">${nameLinesHtml(this.store.plant(x.plantId) || { name: cx.name || p.name, commonNames: cx.commonName ? [cx.commonName] : [] })}</h2>`), commonBasisText(this.store.plant(x.plantId)) ? h('small', { class: 'pn-basis' }, commonBasisText(this.store.plant(x.plantId))) : null, p.typical ? h('small', {}, 'Height not on record: drawn as a typical form.') : null)),
      // the plant itself, in the order it is asked for: role, size, form, season, what it needs; then what is known of it here
      h('table', { class: 'kv', 'data-member-facts': '' }, h('tbody', {}, kv('Role', roleCell),
        // the sizes on record; what this mix draws and counts with is said apart, and never stands in for a record
        kv('Height / Spread', [h('span', { 'data-fact': 'height' }, (F && rng(F.heightM)) || unk()), ' / ', h('span', { 'data-fact': 'spread' }, (F && rng(F.spreadM)) || unk()),
          size(x.heightM) || size(x.radiusM) ? h('small', { title: 'The size this plant is drawn and counted with in this mix' }, 'In this mix: ' + [size(x.heightM) ? `${size(x.radiusM) ? '' : 'height '}${x.heightM} m` : null, size(x.radiusM) ? `radius ${x.radiusM} m` : null].filter(Boolean).join(' · ')) : null]),
        kv('Growth form', p.f + (cx.growthForm ? ` · ${cx.growthForm}` : '')),
        kv('Flowering', sea.known && sea.floweringMonths && sea.floweringMonths.length ? sea.floweringMonths.map((k) => (MONTHS[k - 1] || String(k)).slice(0, 3)).join(' ') : unk('no monthly record')), kv('Leaf', sea.evergreen === true ? 'evergreen' : sea.evergreen === false ? 'not evergreen' : unk()),
        kv('Light', (F && words(F.light)) || unk()), kv('Water', (F && words(F.water)) || unk()), F && words(F.soil) ? kv('Soil', words(F.soil)) : null,
        kv('Regional record', ev && ev.supports ? cap(lvl(ev.level)) : unk('applicability not known')), fit ? kv('On this scope', `fits ${m2(fit.combined.supported)} m² · not ${m2(fit.combined.notSupported)} m² · unknown ${m2(fit.combined.unknown)} m²`) : null,
        rel ? kv('Relations', rel.n ? `${rel.n} with ${rel.plants} other plant${rel.plants === 1 ? '' : 's'} of this community · select a line` : unk('none on record or computable')) : null)),
      gapsFirst ? gapsEl : null,
      h('div', { class: 'field' }, h('div', { class: 'lab2' }, h('span', {}, cover ? 'Target share of the ground' : 'Relative number of plants'), val), range, go),
      // what the knowledge lacks for this plant, each with the three ways on: look for it, take another plant, or state it yourself
      gapsFirst ? null : gapsEl,
      sizes ? Object.entries(sizes).map(([f, opts]) => h('div', { class: 'opts', 'data-size-options': f }, h('p', {}, `The sources give different ${f === 'radiusM' ? 'spreads' : 'heights'}. None is taken for you:`), opts.map((o) => h('button', { 'data-size-pick': `${f}:${o.sourceId}`, onclick: () => this.propose(() => T(`use the ${f === 'radiusM' ? 'spread' : 'height'} recorded by ${o.sourceId}`, { type: 'set_parameter', memberId: x.id, field: f, value: o[f], refs: [o.claimId], note: `the value recorded by ${o.sourceId}` })) }, `${o.sourceId}: ${o.min === o.max ? o.min : o.min + '–' + o.max} m`)))) : null,
      this.det('ev', `Evidence & experience · ${claims.length} record${claims.length === 1 ? '' : 's'}${needs.length ? ` · ${needs.length} gap${needs.length === 1 ? '' : 's'}` : ''}`, [
        claims.length ? h('ul', { 'data-member-records': '' }, claims.slice(0, this.modal && this.modal.kind === 'know' ? 40 : 5).map((c) => h('li', { title: c.statement || '' }, h('b', {}, String(c.field).replace(/_/g, ' ')), ` · ${c.sourceId}${c.tier ? ' · ' + c.tier : ''}${c.evidenceStatus === 'unverified' ? ' · not verified' : ''}`, c.url ? [' ', h('a', { href: c.url, target: '_blank', rel: 'noopener' }, 'source')] : null)), claims.length > 5 && !(this.modal && this.modal.kind === 'know') ? h('li', {}, h('small', {}, `${claims.length - 5} more under Expand`)) : null) : h('p', {}, 'No record of the knowledge base is used for this plant.'),
        obs.length ? h('ul', { 'data-member-observations': '' }, obs.map((o) => h('li', {}, h('b', {}, 'My observation'), ' · ' + (o.statement || o.text || '')))) : null,
        needs.length ? h('ul', { 'data-member-needs': '' }, needs.map((n) => h('li', { 'data-need': n.key, 'data-need-state': n.state }, h('b', {}, n.label), h('small', {}, ` ${String(n.state).replace(/_/g, ' ')}${n.required ? ' · needed' : ''} `), FIELD_FORMS[n.field] && n.state !== 'pending_model_statement' ? h('button', { class: 'link', 'data-need-add': n.field, onclick: () => { this.know = { field: n.field, neededFor: n.neededFor, statement: '', src: '', url: '', v: {} }; this.folds.ev = true; this.ui.refresh(); } }, 'Add what I know') : n.claimId ? h('button', { class: 'link', 'data-need-accept': n.claimId, onclick: () => this.propose(() => s.planAccept(n.claimId)) }, 'Accept this statement') : null))) : null,
        this.know && !gapList.some((n) => n.field === this.know.field) ? this.knowForm(m, x) : null,
        this.obs ? h('div', { class: 'knowform', 'data-obs-form': '' }, h('textarea', { 'data-member-obs': '', placeholder: 'What you have seen of this plant…', oninput: (e) => { this.obs.text = e.target.value; } }, this.obs.text), h('label', {}, h('input', { type: 'checkbox', 'data-obs-remember': '', checked: this.obs.remember, onchange: (e) => { this.obs.remember = e.target.checked; } }), ' Remember as my preference for later projects'),
          h('div', { class: 'row' }, h('button', { class: 'primary', 'data-member-obs-set': '', onclick: () => { const t = String(this.obs.text || '').trim(), rem = this.obs.remember; if (!t) return; this.propose(() => (rem ? s.planRemember(t, { kind: 'prefer', scope: 'personal', plantIds: [x.plantId] }) : s.planObservation(t, { plantId: x.plantId, mixId: m.id }))); } }, 'Review note'), h('button', { class: 'link', onclick: () => { this.obs = null; this.ui.refresh(); } }, 'Cancel')), h('small', {}, 'Kept as your observation, apart from plant facts.'))
          : h('button', { 'data-member-obs-open': '', onclick: () => { this.obs = { text: '', remember: false }; this.folds.ev = true; this.ui.refresh(); } }, '＋ Add observation'),
        h('button', { class: 'link', 'data-member-refresh': '', title: 'Read this plant again from the knowledge as it is now; role, share and your choices stay', onclick: () => this.propose(() => s.planRefresh(m.id, x.id)) }, 'Read again from the knowledge')], !!this.know || !!this.obs));
  }
  // FIND INFORMATION for a gap. With a model connected the request is written into the command bar, where the existing turn sends
  // it and whatever comes back waits in the review. Offline nothing is searched: the records held are opened and that is said.
  findInfo(m, x, p, n) { const A = this.ui.ai, live = this.ui.provider.describe().live, F = this.folds || (this.folds = {}); F.ev = true;
    if (live) { this.typed(`Find a cited source for the ${n.label} of ${x.plantName || p.name}. Hand it in as a statement for me to review.`); this.note = { kind: 'info', text: 'The request is in the command bar below. Nothing is sent until you press Send; what the model states waits for your review.' }; this.ui.refresh(); const t = A.el && A.el.querySelector('textarea'); if (t) t.focus(); return 'drafted'; }
    const cs = (this.s.views(m.id).sources.claims || []).filter((c) => (c.memberIds || []).includes(x.id)), srcN = new Set(cs.map((c) => c.sourceId)).size;
    this.note = { kind: 'info', code: 'FIND_OFFLINE', text: cs.length ? `No model is connected, so nothing was searched. ${cs.length} record${cs.length === 1 ? '' : 's'} from ${srcN} source${srcN === 1 ? '' : 's'} ${cs.length === 1 ? 'is' : 'are'} held for ${p.name} (under Evidence & experience); none gives the ${n.label}. A value you find elsewhere can be entered here with its source.` : `No model is connected, so nothing was searched, and the knowledge base holds no record for ${p.name}. A value you find elsewhere can be entered here with its source.` };
    if (FIELD_FORMS[n.field]) this.know = { field: n.field, neededFor: n.neededFor, statement: '', src: '', url: '', v: {} }; this.ui.refresh(); return 'offline'; }
  // RECOMMEND A REPLACEMENT for a plant with a gap: the finder, set to a similar form with that record on file. Rules, not AI.
  replaceFor(m, x, n) { const has = { mature_spread: 'hasSpread', mature_height: 'hasHeight', exposure: 'hasLight', water_drainage: 'hasWater', seasonal_interest: 'hasMonths', regional_selection: 'regional' }[n.field];
    this.fd = { mode: 'replace', mixId: m.id, memberId: x.id, system: null, q: '', chips: new Set(['form', ...(has ? [has] : [])]), forms: new Set(), role: null, share: '' }; this.modal = { kind: 'finder' }; this.ui.refresh(); }
  det(key, title, kids, open = false) { const h = this.h, F = this.folds || (this.folds = {}), d = h('details', { 'data-fold': key }, h('summary', {}, title), kids); d.open = key in F ? F[key] : open; if (open) d.open = true; d.addEventListener('toggle', () => { F[key] = d.open; }); return d; }
  knowForm(m, x) {
    const h = this.h, K = this.know, kind = FIELD_FORMS[K.field], v = K.v, chk = (key, val, label) => h('label', {}, h('input', { type: 'checkbox', 'data-know': `${key}:${val}`, checked: (v[key] || []).includes(val), onchange: (e) => { const a = new Set(v[key] || []); if (e.target.checked) a.add(val); else a.delete(val); v[key] = [...a]; } }), ' ' + label), num = (key, ph) => h('input', { type: 'number', step: 'any', min: '0', placeholder: ph, 'data-know': key, value: v[key] ?? '', oninput: (e) => { v[key] = e.target.value; } });
    const inputs = kind === 'light' ? [chk('light', 'exposure:full_sun', 'full sun'), chk('light', 'exposure:part_sun_part_shade', 'part shade'), chk('light', 'exposure:filtered_shade', 'filtered shade'), chk('light', 'exposure:deep_shade', 'deep shade')]
      : kind === 'water' ? [chk('water', 'water:dry', 'dry'), chk('water', 'water:average', 'average'), chk('water', 'water:moist', 'moist'), chk('water', 'water:wet', 'wet')]
      : kind === 'range' ? [num('min', 'from (m)'), num('max', 'to (m)')] : kind === 'zone' ? [num('min', 'hardy from zone'), num('max', 'to zone'), h('small', {}, ' USDA system')] : kind === 'months' ? [h('input', { type: 'text', placeholder: 'months, e.g. 7, 8', 'data-know': 'months', value: v.months || '', oninput: (e) => { v.months = e.target.value; } })] : [h('input', { type: 'text', placeholder: 'which regional list or programme', 'data-know': 'programme', value: v.programme || '', oninput: (e) => { v.programme = e.target.value; } })];
    const build = () => { const n = (k) => (v[k] === '' || v[k] === undefined ? null : Number(v[k])); let value = null;
      if (kind === 'light') value = { kind: 'categorical', data: v.light || [] }; else if (kind === 'water') value = { kind: 'categorical', data: v.water || [] }; else if (kind === 'range') value = { kind: 'quantitative', data: { min: n('min') ?? n('max'), max: n('max') ?? n('min'), unit: 'm' } }; else if (kind === 'zone') value = { kind: 'quantitative', data: { min: n('min'), max: n('max'), unit: 'USDA' } }; else if (kind === 'months') value = { kind: 'categorical', data: { flowering_months: String(v.months || '').split(/[^0-9]+/).filter(Boolean).map(Number).filter((k) => k >= 1 && k <= 12) } }; else value = { kind: 'categorical', data: { programme: v.programme || '', list: v.programme || '' } };
      const empty = (kind === 'light' && !value.data.length) || (kind === 'water' && !value.data.length) || (kind === 'range' && value.data.min === null) || (kind === 'zone' && value.data.min === null && value.data.max === null) || (kind === 'months' && !value.data.flowering_months.length) || (kind === 'text' && !v.programme);
      if (empty) throw new MixError('BAD_VALUE', 'Give a value first.');
      return [{ field: K.field, value, statement: K.statement.trim() || `Stated by the user for ${x.plantName}: ${K.field.replace(/_/g, ' ')}.`, place: 'place:vancouver', neededFor: K.neededFor, ...(K.src.trim() ? { source: { title: K.src.trim(), url: K.url.trim() || null } } : {}) }]; };
    return h('div', { class: 'knowform', 'data-know-form': K.field }, h('b', {}, 'What I know: ' + K.field.replace(/_/g, ' ')), h('div', { class: 'row wrap' }, inputs),
      h('textarea', { 'data-know-statement': '', placeholder: 'In your words (optional)', oninput: (e) => { K.statement = e.target.value; } }, K.statement),
      h('input', { type: 'text', 'data-know-source': '', placeholder: 'Source, if you have one (title)', value: K.src, oninput: (e) => { K.src = e.target.value; } }), h('input', { type: 'text', 'data-know-url': '', placeholder: 'its address', value: K.url, oninput: (e) => { K.url = e.target.value; } }),
      h('small', {}, 'Kept as your statement; never marked verified. The shared base is not changed.'),
      h('div', { class: 'row' }, h('button', { class: 'primary', 'data-know-preview': '', onclick: () => this.propose(() => this.s.planEnrichment(x.plantId, build(), { by: 'user', mixId: m.id })) }, 'Review'), h('button', { class: 'link', onclick: () => { this.know = null; this.ui.refresh(); } }, 'Cancel')));
  }
  // EXPAND: the same knowledge with room: every relation of the community and every record of the selected plant
  knowDialog() { const h = this.h, s = this.s, m = s.mix(s.openMixId); if (!m) return null; const { V, M } = this.model(m), nm = (id) => (M.ps.find((p) => p.id === id) || { name: id }).name, E = this.relEdges(V);
    return this.dialog('wide', 'Plant knowledge', h('div', {}, h('h1', {}, shortName(m.name))), h('div', { class: 'pair' }, this.knowPanel(m, V, M, true),
      (() => { const sel = s.memberId, F = this.relFilter || 'all', keyOf = (e) => (e.memberRefs || []).slice().sort().join('|'), kinds = ['recorded', 'derived', 'design_proposal'].filter((b) => E.some((e) => e.basis === b));
        // the canvas beside the graph: every relation of the community, narrowed by the plant that is selected and by its basis;
        // a row selects the pair in the graph, so the list and the drawing are one thing explored from two sides
        const list = ['recorded', 'design_proposal', 'derived'].flatMap((b) => E.filter((e) => e.basis === b)).filter((e) => (F === 'all' || e.basis === F) && (!sel || (e.memberRefs || []).includes(sel)));
        return h('section', { class: 'study relcanvas', 'data-know-relations': String(list.length) }, h('div', { class: 'row between wrap', style: 'margin-bottom:8px' }, h('h3', {}, sel ? `Relations of ${nm(sel)} · ${list.length}` : `Relations in this community · ${list.length}`), h('div', { class: 'row wrap', role: 'group', 'aria-label': 'Basis' }, [['all', 'All'], ...kinds.map((b) => [b, REL_WORD[b]])].map(([k, t]) => h('button', { class: 'chipbtn' + (F === k ? ' on' : ''), 'data-rel-filter': k, 'aria-pressed': String(F === k), onclick: () => { this.relFilter = k; this.ui.refresh(); } }, t)), sel ? h('button', { class: 'link', 'data-rel-all': '', onclick: () => this.select(null) }, 'All plants') : null)),
          list.length ? h('div', { class: 'rows' }, list.map((e) => h('button', { class: 'line relrow' + (this.pair === keyOf(e) ? ' on' : ''), 'data-rel-row': keyOf(e), onclick: () => { this.pair = this.pair === keyOf(e) ? null : keyOf(e); this.ui.refresh(); } }, h('span', { class: 'row wrap' }, h('span', { class: 'reltag ' + e.basis }, REL_WORD[e.basis] || e.basis), h('b', {}, (e.memberRefs || []).map(nm).join(' × ')), h('small', {}, String(e.kind || '').replace(/_/g, ' '))), h('span', { class: 'st' }, e.statement || '')))) : h('p', {}, sel ? 'Nothing is on record or computable between this plant and the others. That is unknown, not “no relation”.' : 'No relation is recorded or computable.'),
          h('p', { style: 'margin-top:10px' }, h('small', {}, 'Only a record of the knowledge base is called a source record. An inference is computed here from comparable records; a design intent is a relation the author of the mix states for two plants. Roles are shown by the grouping of the ring, not as relations.'))); })())); }

  // ---------------------------------------------------------------- the plant finder (Add · Replace · the first plant of a system)
  // Candidates come from the knowledge base by what is on record: form, height, light, water, flowering months, leaf, a regional
  // record. Words typed here are matched to those traits and to plant names by fixed rules; no model reads them. A trait that is
  // not on record for a plant never counts as met.
  facts() { const st = this.store; if (this._facts && this._facts.rev === st.revision) return this._facts.rows; const rows = [];
    for (const p of st.plants()) { let F = null, ev = null; try { F = plantFacts(st, p.id, this.engine.region); ev = regionalEvidence(F); } catch { continue; }
      const H = F.heightM && typeof F.heightM.min === 'number' && typeof F.heightM.max === 'number' ? F.heightM : null;
      rows.push({ id: p.id, name: p.name, common: (p.commonNames || [])[0] || null, f: formOf({ growthForm: p.growthForm, heightM: H ? (H.min + H.max) / 2 : null }), hMin: H ? H.min : null, hMax: H ? H.max : null, light: F.light || [], water: F.water || [], months: F.floweringMonths || [], evergreen: F.evergreen === true, regional: !!(ev && ev.supports), level: ev ? ev.level : 'none', spread: !!(F.spreadM && typeof F.spreadM.max === 'number') }); }
    this._facts = { rev: st.revision, rows }; return rows; }
  finderRows() {
    const fd = this.fd, s = this.s, m = fd.mixId ? s.mix(fd.mixId) : null, all = this.facts(), have = new Set(m ? m.members.map((x) => x.plantId) : []), old = m && fd.memberId ? m.members.find((x) => x.id === fd.memberId) : null, ref = old ? all.find((r) => r.id === old.plantId) || null : null, W = readWords(fd.q);
    const chips = new Set([...fd.chips, ...W.chips]), forms = new Set([...fd.forms, ...W.forms]), flower = new Set(m ? this.model(m).V.season.rows.flatMap((r) => r.floweringMonths || []) : []), gap = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((k) => k >= 3 && k <= 10 && !flower.has(k));
    const mid = (r) => (r.hMax === null ? null : (r.hMin + r.hMax) / 2), T = {
      form: (r) => !ref || r.f === ref.f, height: (r) => !ref || mid(ref) === null || (mid(r) !== null && mid(r) >= mid(ref) * 0.6 && mid(r) <= mid(ref) * 1.6), taller: (r) => !ref || mid(ref) === null || (mid(r) !== null && mid(r) > mid(ref) * 1.15), lower: (r) => !ref || mid(ref) === null || (mid(r) !== null && mid(r) < mid(ref) * 0.85),
      shade: (r) => r.light.some((v) => /shade/.test(v)), sun: (r) => r.light.includes('full_sun'), dry: (r) => r.water.some((v) => /dry|wide_range/.test(v)), moist: (r) => r.water.some((v) => /moist|wet|wide_range/.test(v)), evergreen: (r) => r.evergreen, gap: (r) => r.months.some((k) => gap.includes(k)), regional: (r) => r.regional, hasSpread: (r) => r.spread, hasHeight: (r) => r.hMax !== null, hasLight: (r) => r.light.length > 0, hasWater: (r) => r.water.length > 0, hasMonths: (r) => r.months.length > 0 };
    const LAB = { form: 'similar form', height: 'similar height', taller: 'taller', lower: 'lower', shade: 'tolerates shade', sun: 'full sun', dry: 'tolerates dry', moist: 'moist to wet', evergreen: 'evergreen', gap: 'flowers in a gap', regional: 'regional record', hasSpread: 'spread on record', hasHeight: 'height on record', hasLight: 'light on record', hasWater: 'soil moisture on record', hasMonths: 'flowering months on record' };
    const tests = [...chips].filter((c) => T[c]).map((c) => ({ label: LAB[c], fn: T[c], w: c.startsWith('has') ? 0.5 : 1 }));   // a record asked for by name is given up last if (forms.size) tests.push({ label: [...forms].join(' / ').toLowerCase(), fn: (r) => forms.has(r.f), w: 0 }); if (W.months.length) tests.push({ label: 'flowering in ' + W.months.map((k) => MONTHS[k - 1]).join(' '), fn: (r) => r.months.some((k) => W.months.includes(k)), w: 2 });
    const q = fd.q.trim(), named = q ? this.search(q).rows.map((x) => all.find((r) => r.id === x.plantId)).filter(Boolean) : [], free = all.filter((r) => !have.has(r.id)), match = (ts) => free.filter((r) => ts.every((t) => t.fn(r)));
    // nothing has all of it on record: the trait that is recorded for the fewest plants is left out, and that is said
    let active = tests.slice(), pool = match(active); const relaxed = [];
    while (!pool.length && active.length > 1) { const k = active.reduce((bi, t, i) => (t.w >= active[bi].w ? i : bi), 0); relaxed.push(active.splice(k, 1)[0].label); pool = match(active); }
    // REPLACING a member: the order and the fit on this scope come from the shared Knowledge Assist (src/mix/assist.js), the
    // same reader 04 Composition uses, so that a plant is recommended for the same reasons in both stages
    let assist = null; if (old) { const key = `${m.id}@${m.revision}|${old.id}|${JSON.stringify(m.scope || null)}|${this.store.revision || ''}`; if (!this._asst || this._asst.key !== key) { let A = null; try { A = replacementsFor(this.store, s.region, m, old.id, s.context(m.scope), { limit: 999 }); } catch { A = null; } this._asst = { key, A, rank: new Map(A ? A.order.map((r, i) => [r.plantId, { i, row: r }]) : []) }; } assist = this._asst.A ? this._asst : null; }
    const rk = (r) => (assist && assist.rank.has(r.id) ? assist.rank.get(r.id).i : 1e6);
    pool.sort((a, b) => rk(a) - rk(b) || Number(b.regional) - Number(a.regional) || a.name.localeCompare(b.name));
    const rows = [...named.filter((r) => !have.has(r.id)), ...pool.filter((r) => !named.includes(r))];
    return { rows: rows.slice(0, 40), total: rows.length, named: named.length, read: W, ref, gap, relaxed, assist, unread: !!q && !named.length && !W.chips.size && !W.forms.size && !W.months.length };
  }
  finderView() {
    const h = this.h, s = this.s, fd = this.fd; if (!fd) return null; const m = fd.mixId ? s.mix(fd.mixId) : null, old = m && fd.memberId ? m.members.find((x) => x.id === fd.memberId) : null, st = fd.system ? this.store.structure(fd.system) : null, R = this.finderRows(), live = this.ui.provider.describe().live, re = () => this.ui.refresh();
    const oldName = old ? ((this.model(m).M.ps.find((k) => k.id === old.id) || {}).name || shortName(old.plantName)) : '';
    const title = fd.mode === 'replace' ? `Replace ${(old ? oldName : '')}` : fd.mode === 'first' ? `${SYSTEM_TITLE[fd.system] || (st && st.name)} · the first plant` : 'Add a plant', roles = fd.mode === 'add' && m ? (m.roles && m.roles.length ? m.roles : s.views(m.id).composition.declaredRoles).map((r) => ({ ...r, open: !m.members.some((x) => (x.roleId || x.role) === r.id || x.role === r.name) })) : fd.mode === 'first' && st ? st.roles.map((r) => ({ ...r, open: true })) : [];
    const role = () => String(fd.role || '').trim() || (roles.find((r) => r.open && r.required) || roles.find((r) => r.open) || roles[0] || { name: 'Added' }).name, cover = !!m && m.members.length > 0 && m.members.every((x) => x.proportion && x.proportion.intent === 'cover');
    // adding with a ground share: the new plant gets it, the others keep their ratio and fill the rest (one change, tried whole)
    const addTurn = (plant, name, knowledge = null) => { const n = Number(fd.share), P = cover ? (n > 0 && n < 100 ? Math.round(n) / 100 : 0.1) : null, add = { type: 'add_member', plant, role: role(), ...(cover ? { coverShare: P } : { weight: n > 0 ? n : 1 }) };
      const others = cover ? m.members.filter((k) => k.proportion && typeof k.proportion.value === 'number') : [], sumO = others.reduce((a, k) => a + k.proportion.value, 0), ops = cover && sumO > 0 ? [...others.map((k) => ({ type: 'set_cover_share', memberId: k.id, coverShare: Math.round((k.proportion.value * (1 - P) / sumO) * 10000) / 10000 })), add] : [add];
      return { label: `add ${name}${knowledge ? ' as a new plant' : ''} as ${role()}` + (cover ? ` at ${Math.round(P * 100)} % of the ground; the others fill the rest in their ratio` : ''), mixId: m.id, expectRevision: m.revision, ...(knowledge ? { knowledge, needs: ['spread (for the operational radius)', 'light exposure and soil moisture tolerance (for the site comparison)', 'a regional record'] } : {}), edit: ops.length > 1 ? { type: 'batch', ops } : add }; };
    const use = (r) => { if (fd.mode === 'first') return this.createFrom(fd.system, r.id, role()); const nm = r.common || shortName(r.name);
      if (fd.mode === 'replace') return this.propose(() => { const t = s.planReplace(m.id, old.id, r.name); t.label = `replace ${oldName} with ${nm}`; return t; }); return this.propose(() => addTurn({ id: r.id }, nm)); };
    const byName = (q) => { if (fd.mode === 'replace') return this.propose(() => { const t = s.planReplace(m.id, old.id, q); t.label = `replace ${oldName} with ${q}`; return t; }); return this.propose(() => addTurn({ id: 'my:' + slug(q) }, q, [{ type: 'add_plant', plant: { name: q } }])); };
    const pc = (v) => Math.round(v * 100), fitNote = (r) => { const a = R.assist && R.assist.rank.get(r.id), f = a && a.row.fit; if (!f) return null; const parts = [f.supported > 0.005 ? `fits ${pc(f.supported)} %` : null, f.notSupported > 0.005 ? `known not to fit ${pc(f.notSupported)} %` : null, f.unknown > 0.005 ? `not known ${pc(f.unknown)} %` : null].filter(Boolean);
      return h('div', { class: 'fitnote' + (f.notSupported > 0.005 ? ' warn' : ''), 'data-candidate-fit': r.id }, h('small', {}, `On this ground: ${parts.join(' · ')}${a.row.spreadOnRecord ? '' : ' · no spread on record'}`)); };
    const chip = (id, label, set = fd.chips) => { const auto = set === fd.chips ? R.read.chips.has(id) : R.read.forms.has(id), on = set.has(id) || auto; return h('button', { class: on ? 'on' : '', 'data-trait': id, 'aria-pressed': String(on), title: auto && !set.has(id) ? 'Read from your words' : '', onclick: () => { if (set.has(id)) set.delete(id); else set.add(id); re(); } }, label); };
    const traits = [...(R.ref ? [['form', 'Similar form'], ['height', 'Similar height'], ['taller', 'Taller'], ['lower', 'Lower']] : []), ['shade', 'Tolerates shade'], ['sun', 'Full sun'], ['dry', 'Tolerates dry'], ['moist', 'Moist to wet'], ['evergreen', 'Evergreen'], ...(m && R.gap.length ? [['gap', `Flowers in a gap (${R.gap.map((k) => (MONTHS[k - 1] || '').slice(0, 3)).join(' ')})`]] : []), ['regional', 'Regional record'], ...[['hasSpread', 'Spread on record'], ['hasHeight', 'Height on record'], ['hasLight', 'Light on record'], ['hasWater', 'Soil moisture on record'], ['hasMonths', 'Flowering months on record']].filter(([k]) => fd.chips.has(k))];
    const facts = (r) => [r.f, r.hMax === null ? 'height not on record' : r.hMin === r.hMax ? `${r.hMax} m` : `${r.hMin}–${r.hMax} m`, r.light.length ? r.light.map((v) => v.replace(/_/g, ' ')).join(', ') : 'light not on record', r.months.length ? 'flowers ' + r.months.map((k) => (MONTHS[k - 1] || '').slice(0, 3)).join(' ') : null, r.evergreen ? 'evergreen' : null, r.regional ? null : 'no regional record'].filter(Boolean).join(' · ');
    const ta = h('textarea', { 'data-finder-text': '', 'aria-label': 'Describe the plant or enter a name', placeholder: fd.mode === 'replace' ? 'Describe a replacement or enter a plant name: “something taller for shade”, “sword fern”…' : 'Describe the plant or enter a name: “an evergreen grass”, “flowers in July”, “yarrow”…', oninput: (e) => { fd.q = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); re(); } } }); ta.value = fd.q;
    const manual = h('input', { type: 'text', 'data-finder-new': '', placeholder: 'Name of a plant the knowledge base does not hold' });
    return this.dialog('', title, h('div', {}, h('h1', {}, title), h('div', { class: 'cap' }, fd.mode === 'first' ? 'Build by hand' : shortName(m.name))), h('div', { class: 'finder', 'data-mix-finder': fd.mode },
      h('div', { class: 'prompt' }, ta, h('div', { class: 'row between' }, h('small', {}, live ? 'Matched to the records of the knowledge base' : 'Local knowledge matching · AI offline'), h('button', { class: 'primary', 'data-finder-find': '', onclick: re }, 'Find candidates →'))),
      h('div', { class: 'btnset', role: 'group', 'aria-label': 'Traits on record' }, traits.map(([id, label]) => chip(id, label)), FORMS.map((f) => chip(f, f, fd.forms))),
      roles.length ? h('div', { class: 'row wrap', role: 'group', 'aria-label': 'Role of the plant' }, h('small', {}, 'Role'), h('div', { class: 'btnset' }, roles.map((r) => h('button', { class: role() === r.name ? 'on' : '', 'data-finder-role': r.id, 'aria-pressed': String(role() === r.name), title: (r.required ? 'required' : 'optional') + (r.open ? ' · no plant yet' : ''), onclick: () => { fd.role = r.name; re(); } }, r.name + (r.open && fd.mode === 'add' ? ' · open' : '')))),
        fd.mode === 'add' ? [h('input', { type: 'number', min: '0', step: 'any', style: 'width:64px', 'data-finder-share': '', value: fd.share, placeholder: cover ? '10' : '1', 'aria-label': cover ? 'Share of the ground in percent' : 'Relative number of plants', oninput: (e) => { fd.share = e.target.value; } }), h('small', {}, cover ? '% of the ground' : 'relative number')] : null) : null,
      R.relaxed.length && R.rows.length ? h('p', { class: 'note-line', style: 'margin:0', 'data-finder-relaxed': '' }, `No plant has all of this on record. Shown without: ${R.relaxed.join(', ')}.`) : null,
      R.unread ? h('p', { class: 'note-line warn', 'data-finder-unread': '' }, 'No trait and no plant name was recognised in these words. Use the traits above, or a plant name.') : null,
      R.assist && R.assist.A.ground ? h('p', { class: 'asstrule', 'data-assist-rule': '1', title: R.assist.A.rule }, `Ordered for ${R.assist.A.ground.label || 'this scope'}: plants known not to fit most of it last; then a spread on record, then the least ground known not to fit.${R.assist.A.widened ? ' ' + R.assist.A.widened : ''}`) : null,
      h('div', { class: 'cands', 'data-finder-rows': String(R.total) }, R.rows.length ? R.rows.map((r) => h('div', { class: 'line', 'data-candidate': r.id }, html(specimenOfForm(r.f)), h('div', { class: 'grow' }, h('b', {}, r.common || shortName(r.name)), r.common ? h('small', { class: 'latin', style: 'font-style:italic;margin-left:6px' }, shortName(r.name)) : null, h('div', {}, h('small', {}, facts(r))), fitNote(r)), h('button', { 'data-candidate-use': r.id, onclick: () => use(r) }, fd.mode === 'first' ? 'Start with this' : 'Preview'))) : h('p', { style: 'padding:10px 0' }, 'No plant of the knowledge base has all of these on record. Remove a trait.')),
      h('small', {}, `${R.total} candidate${R.total === 1 ? '' : 's'}${R.total > R.rows.length ? `, first ${R.rows.length} shown` : ''}. A trait counts only where it is on record.`),
      fd.mode === 'first' ? null : h('details', { 'data-finder-manual': '' }, h('summary', {}, 'Enter a plant by hand'), h('div', { class: 'stack' }, h('div', { class: 'row' }, manual, h('button', { 'data-finder-new-use': '', onclick: () => { const q = manual.value.trim(); if (q) byName(q); } }, 'Preview')), h('small', {}, 'It becomes a provisional name: nothing is assumed about it, and what a placement needs is listed afterwards.')))));
  }
  // ---------------------------------------------------------------- COMMUNITY REVISION · one trial of a change
  // what a change does to the community, from the two derived views: only rows that differ are returned
  trialDelta(cur, Va, Ma, after, Vb, Mb) {
    const out = [], ra = rolesWithPlants(Va, Ma), rb = rolesWithPlants(Vb, Mb), names = [...new Set([...ra, ...rb].map((r) => r.name))], sh = (r) => (!r || r.open ? 'no plant' : r.shareKnown ? r.pct + ' %' : `${r.members.length} plant${r.members.length === 1 ? '' : 's'}`);
    for (const nm of names) { const a = ra.find((r) => r.name === nm), b = rb.find((r) => r.name === nm), A = `${sh(a)}${a && !a.open ? ' · ' + a.members.map((p) => p.name).join(', ') : ''}`, B = `${sh(b)}${b && !b.open ? ' · ' + b.members.map((p) => p.name).join(', ') : ''}`; if (A !== B) out.push({ k: 'role', label: nm, a: A, b: B }); }
    const mo = (V) => { const on = new Set(); for (const r of V.season.rows) for (const k of r.floweringMonths || []) on.add(k); return on; }, sa = mo(Va), sb = mo(Vb), gained = [...sb].filter((k) => !sa.has(k)).sort((x, y) => x - y), lost = [...sa].filter((k) => !sb.has(k)).sort((x, y) => x - y), mn = (ks) => ks.map((k) => (MONTHS[k - 1] || String(k)).slice(0, 3)).join(' ');
    if (gained.length || lost.length) out.push({ k: 'season', label: 'Flowering on record', a: `${sa.size} month${sa.size === 1 ? '' : 's'}`, b: `${sb.size} month${sb.size === 1 ? '' : 's'}${gained.length ? ' · gains ' + mn(gained) : ''}${lost.length ? ' · loses ' + mn(lost) : ''}` });
    const hs = (M) => { const v = M.ps.map((p) => p.h).filter((x) => typeof x === 'number'); return v.length ? [Math.min(...v), Math.max(...v)] : null; }, ha = hs(Ma), hb = hs(Mb), hw = (r) => (r ? (r[0] === r[1] ? `${r[1]} m` : `${r[0]}–${r[1]} m`) : 'not on record'); if (hw(ha) !== hw(hb)) out.push({ k: 'height', label: 'Heights drawn', a: hw(ha), b: hw(hb) });
    const fa = cur.validation.fit && cur.validation.fit.allMembers, fb = after.validation.fit && after.validation.fit.allMembers, fw = (f) => `fits ${m2(f.supported)} · not ${m2(f.notSupported)} · unknown ${m2(f.unknown)} m²`; if (fa && fb && fw(fa) !== fw(fb)) out.push({ k: 'fit', label: 'Ground where every plant', a: fw(fa), b: fw(fb) });
    if (cur.validation.suitability.state !== after.validation.suitability.state) out.push({ k: 'suit', label: 'Site fit', a: SUIT_WORD[cur.validation.suitability.state], b: SUIT_WORD[after.validation.suitability.state] });
    const rc = (V) => { const c = { recorded: 0, derived: 0, design_proposal: 0 }; for (const P of this.relPairs(V).values()) c[P.basis] = (c[P.basis] || 0) + 1; return c; }, ca = rc(Va), cb = rc(Vb), rw = (c) => `${c.recorded} source · ${c.derived} inferred · ${c.design_proposal} intended`; if (rw(ca) !== rw(cb)) out.push({ k: 'rel', label: 'Relations between plants', a: rw(ca), b: rw(cb) });
    return out;
  }
  trialView() {
    const h = this.h, s = this.s, p = this.pending, pre = p.pre, mx = pre.mix, both = !!(mx && p.turn.edit && p.turn.mixId); let pair = null, open = [], delta = [];
    if (mx) { try { const cur = s.mix(mx.mixId), cm = this.model(cur), A = cm.M, Vt = deriveViews(mx.after, s.context(mx.after.scope), this.store, { cache: s.cache }), B = sceneModel(this.sceneMembers(Vt), { arrangement: drawArr(mx.after), order: memberOrderOf(mx.after) });
        const ka = this.arrOf(cur), kb = this.arrOf(mx.after), So = ka ? this.sampleOf(cur, { kind: ka, now: true }) : null, plot = So && So.ok && ka === kb ? So.plot : null;
        const side = (cap2, M, key, mm, o) => h('div', { 'data-trial-side': key }, h('div', { class: 'cap' }, cap2, mm && (ka || kb) ? h('small', {}, ' · ' + (this.arrOf(mm) ? ARR_NAME[this.arrOf(mm)] : 'no arrangement')) : null), ka || kb ? h('div', { class: 'two sample' }, this.sampleFigure(mm, M, { mode: 'individual', now: true, cls: 'mid', ...o }), svg(section(M))) : h('div', { class: 'two' }, svg(plan(M)), svg(section(M))), html(shareBarHtml(M)));
        pair = h('div', { class: 'pair', 'data-pending-compare': '' }, side('Original', A, 'original', cur, { kind: ka }), side('Trial', B, 'trial', mx.after, { kind: kb, plot }));
        delta = this.trialDelta(cur, cm.V, A, mx.after, Vt, B); open = completeness(mx.after).requiredOpen; } catch { pair = null; } }
    const fresh = mx && !s.palette.includes(mx.mixId);
    return this.dialog('trial wide', 'Community revision', h('div', {}, h('h1', {}, cap(p.turn.label || 'change')), h('div', { class: 'cap' }, 'Community revision · trial')), h('div', { 'data-mix-pending': '', role: 'alertdialog' }, pair,
      delta.length ? h('table', { class: 'kv delta', 'data-pending-delta': String(delta.length) }, h('thead', {}, h('tr', {}, h('th', {}, 'What changes'), h('th', {}, 'Original'), h('th', {}, 'Trial'))), h('tbody', {}, delta.map((d) => h('tr', { 'data-delta': d.k }, h('td', {}, d.label), h('td', {}, d.a), h('td', {}, h('b', {}, d.b)))))) : mx ? h('p', { class: 'quietline', 'data-pending-delta': '0' }, 'Composition, season and site fit of the community stay as they are.') : null,
      p.turn.resolution && p.turn.resolution.note ? h('p', { style: 'margin-top:10px' }, p.turn.resolution.note) : null,
      pre.knowledge ? h('ul', { class: 'changes', 'data-pending-knowledge': '' }, pre.knowledge.events.map((e) => h('li', {}, e)), h('li', {}, h('small', {}, 'Added to your own layer of knowledge. The shared base is not changed.'))) : null,
      mx ? h('details', { class: 'changesfold', 'data-pending-records': '' }, h('summary', {}, `Record of the change · ${mx.changed.length} line${mx.changed.length === 1 ? '' : 's'}`), h('ul', { class: 'changes', 'data-pending-mix': '' }, mx.changed.map((c) => this.changeLine(c, mx)), mx.unknown && mx.unknown.length ? h('li', {}, h('small', {}, 'Stays unknown: ' + mx.unknown.map((u) => u.field).join(', '))) : null)) : null,
      mx ? h('p', { class: 'quietline' }, h('small', {}, 'Plants already placed in Composition stay as they are until that placement is re-worked there.')) : null,
      p.turn.needs ? h('p', { style: 'margin-top:8px' }, h('small', {}, 'Still needed afterwards: ' + p.turn.needs.join('; '))) : null,
      open.length ? h('p', { class: 'note-line warn', style: 'margin:12px 0 0', 'data-pending-required': open.map((r) => r.roleId).join(' ') }, `After this change a required role has no plant: ${open.map((r) => r.name).join(', ')}. It can be kept as an incomplete draft.`) : null,
      h('div', { class: 'end' }, h('button', { class: 'link', 'data-pending-undo': '', disabled: !s.undoStack.length, title: s.undoStack.length ? `Discards this trial and takes back: ${s.undoStack[s.undoStack.length - 1].label}` : 'Nothing was applied yet', onclick: () => { this.pending = null; this.undo(); } }, 'Undo last applied'), h('button', { class: 'link', 'data-pending-history': '', onclick: () => { this.pending = null; this.modal = { kind: 'history' }; this.ui.refresh(); } }, 'History'), h('span', { class: 'grow' }),
        h('button', { 'data-pending-discard': '', onclick: () => this.discard() }, 'Discard'), both ? h('button', { 'data-pending-both': '', title: 'Keeps the community as it is and saves the changed one beside it as a new one of your palette.', onclick: () => this.saveBoth() }, 'Save both') : null,
        h('button', { class: 'green', 'data-pending-apply': '', 'data-required-open': String(open.length), title: fresh ? 'Saves this strategy to My Palette and applies the change to your copy.' : '', onclick: () => this.apply() }, open.length ? 'Apply as draft' : fresh ? 'Save & apply' : 'Apply'))));
  }
  historyView() { const h = this.h, s = this.s, U = s.undoStack;
    return this.dialog('narrow', 'History', h('div', {}, h('h1', {}, 'History')), U.length ? h('ol', { class: 'histlist', 'data-mix-history-panel': '' }, U.slice().reverse().map((u, i) => h('li', {}, h('span', {}, cap(u.label)), h('button', { class: 'link', 'data-history-back': String(i + 1), title: i === 0 ? 'Takes this change back' : `Takes back this change and the ${i} after it`, onclick: () => { this.backTo(i + 1); } }, i === 0 ? 'Undo' : 'Back to before this')))) : h('p', { 'data-history-empty': '' }, 'No changes yet in this stage.'),
      h('div', { class: 'end' }, s.redoStack.length ? h('button', { 'data-history-redo': '', onclick: () => this.redo() }, `Redo (${s.redoStack.length})`) : null, h('span', { class: 'grow' }), h('small', {}, 'Communities saved, changed, copied or removed here. Plants placed in Composition are not changed from here.'))); }
  compareView() { const h = this.h, s = this.s, rows = s.mixes.filter((m) => s.palette.includes(m.id)).map((m) => ({ m, sys: systemOf(m, this.store), ...this.model(m) })), rng = (xs) => { const k = xs.filter((v) => typeof v === 'number'); return k.length ? (Math.min(...k) === Math.max(...k) ? `${Math.min(...k)} m` : `${Math.min(...k)}–${Math.max(...k)} m`) + (k.length < xs.length ? ` · ${xs.length - k.length} unknown` : '') : null; };
    return this.dialog('wide', 'Compare', h('div', {}, h('h1', {}, 'Compare')), h('table', { class: 'compare', 'data-mix-compare-table': '' }, h('thead', {}, h('tr', {}, h('th', {}, 'Community'), h('th', {}, 'System'), h('th', {}, 'Plants · roles'), h('th', {}, 'Heights on record'), h('th', {}, 'Fit on its scope'), h('th', {}, 'Flowering · J–D'))),
      h('tbody', {}, rows.map(({ m, sys, V, M }) => { const roles = rolesWithPlants(V, M), open = V.composition.completeness.requiredOpen, any = V.season.rows.some((r) => r.flowering);
        return h('tr', { 'data-compare-row': m.id }, h('td', {}, h('button', { class: 'title', onclick: () => this.open(m.id, 'palette') }, h('b', {}, shortName(m.name))), html(shareBarHtml(M))), h('td', {}, sys.name, sys.basis === 'recorded' ? null : h('small', {}, sys.basis === 'inferred' ? ' · inferred' : '')),
          h('td', {}, `${M.ps.length} · ${roles.map((r) => `${r.name}${r.open ? ' (open)' : r.shareKnown ? ' ' + r.pct + '%' : ''}`).join(', ')}`, open.length ? h('small', { class: 'warnc' }, ` · needs ${open.map((r) => r.name).join(', ')}`) : null), h('td', {}, rng(V.composition.members.map((x) => x.heightM)) || h('span', { class: 'unkv' }, 'not on record')),
          h('td', { 'data-suitability': m.validation.suitability.state }, SUIT_WORD[m.validation.suitability.state]), h('td', {}, h('span', { class: 'months' + (any ? '' : ' unk') }, V.season.perMonth.map((mo) => h('i', { class: mo.flowering.length ? 'on' : '', title: `${mo.name}: ${any ? (mo.flowering.length ? mo.flowering.length + ' plant(s) flowering on record' : 'no record') : 'no monthly record'}` }))))); }))),
      h('p', { style: 'margin-top:10px' }, h('small', {}, 'Read from the communities, the engine and the knowledge base. Nothing is ranked; a value that is not on record is left open.'))); }

  // ---------------------------------------------------------------- 04 MY PALETTE
  // MY PALETTE: the library of brushes. A READY BRUSH is a recipe the placement engine can run as it stands (plants, shares,
  // sizes, an arrangement); it is what Composition paints with. Everything else is a DRAFT and is kept apart, so a community
  // that was only started (from the Database, by hand, from an older version) never passes for a brush. Nothing is removed,
  // re-set or given an arrangement by this page.
  paletteView() {
    const h = this.h, s = this.s, ui = this.ui, all = s.mixes.filter((m) => s.palette.includes(m.id)), isLocal = (m) => !!m.copiedFrom && LOCAL_RE.test(m.name), saved = all.filter((m) => !isLocal(m)), locals = all.filter(isLocal), stale = new Set((this.stale || []).filter((x) => x.stale).map((x) => x.mixId));
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'data-palette-import': '', onchange: async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { this.importPalette(await f.text()); } catch (er) { this.note = { kind: 'warn', text: 'The file could not be read: ' + er.message }; ui.refresh(); } } });
    const info = saved.map((m) => { const { V, M } = this.model(m), sys = this.sysOf(m), R = this.recipeOf(m), open = V.composition.completeness.requiredOpen || []; return { m, V, M, sys, R, open, ready: R.ready && !open.length }; }), ready = info.filter((x) => x.ready), drafts = info.filter((x) => !x.ready);
    const pcard = (x) => { const { m, M, R, open, sys } = x, go = () => this.open(m.id, 'palette'), method = sys.mine ? sys.name : SYSTEM_IDS.includes(sys.key) ? sys.name + (sys.basis === 'inferred' ? ' · inferred' : '') : m.structureRef ? sys.name : 'Own selection';
      const word = x.ready ? (R.state === 'validated_input' ? 'Ready' : 'Ready · proposed values') : open.length ? `Needs ${open.map((r) => r.name).join(', ')}` : !R.arrangement ? 'Arrangement not set' : 'Sizes or spacing open';
      const tip = x.ready ? R.lines.concat(R.provisional || []).join('\n') : open.length ? 'A required role has no plant yet.' : R.arrangement ? R.blockers.map((b) => String(b).replace(/^m\d+ \(([^)]+)\): /, '$1: ')).join('\n') : 'Area, Row or Pattern is chosen in Customize, beside the Concept Plan.';
      return h('article', { class: 'card brushcard' + (x.ready ? '' : ' draft'), 'data-palette-card': m.id, 'data-recipe': R.state, 'data-recipe-arrangement': R.arrangement || 'none', 'data-brush-ready': String(x.ready) },
        h('div', { class: 'preview', onclick: go, title: R.arrangement ? 'The recipe set out on a sample plot by the placement engine' : 'A concept sketch of its plants: no arrangement is set yet' }, this.sampleFigure(m, M, { cls: 'thumb', caption: false, scale: 0.5, concept: true })),
        h('div', { class: 'body' }, h('h2', {}, h('button', { class: 'title', 'data-mix-open': m.id, onclick: go }, shortName(m.name))), h('small', { class: 'bmethod', title: sys.note || '' }, `${method} · ${M.ps.length} plant${M.ps.length === 1 ? '' : 's'}`), html(shareBarHtml(M)),
          h('div', { class: 'stateline', 'data-recipe-line': '', title: tip }, R.arrangement ? h('b', {}, R.name) : null, h('span', { class: 'recipe-state ' + (x.ready ? R.state : 'concept') }, word), stale.has(m.id) ? h('span', { class: 'tag warn', title: 'Checked against an earlier state of the beds or of the knowledge. Opening it checks it again; its values are not changed for you.' }, 'To re-check') : null),
          // FINAL IMPLEMENTATION (U06): one main action per state. Stale: re-check first (Customize checks it again and previews what
          // changes before anything is applied). Ready: use as brush. Draft: complete it in Customize. Customize is not offered twice.
          stale.has(m.id) ? h('button', { class: 'use', 'data-palette-recheck': m.id, title: 'Opens it in Customize, where it is checked against the beds and knowledge as they are now; what would change is shown before anything is applied.', onclick: go }, 'Re-check →')
            : x.ready ? h('button', { class: 'green use', 'data-palette-use': m.id, title: `Opens Planting Layout with this recipe as the brush: ${R.name}. Nothing is placed until you paint or fill.`, onclick: () => this.useInComposition(m.id) }, 'Use as brush')
            : h('button', { class: 'use', 'data-palette-complete': m.id, title: tip, onclick: go }, 'Complete in Customize →'),
          h('div', { class: 'row minor' }, x.ready && !stale.has(m.id) ? h('button', { class: 'link', 'data-palette-open': m.id, onclick: go }, 'Customize') : null, h('button', { class: 'link', 'data-palette-copy': m.id, title: 'Makes a copy and opens it in Customize. This one stays as it is.', onclick: () => { const r = this.act(() => s.duplicate(m.id), 'A copy to change. The original is unchanged.'); if (r && r.id) this.open(r.id, 'palette'); } }, 'Duplicate'), h('span', { class: 'grow' }), h('button', { class: 'iconbtn', 'data-palette-remove': m.id, 'aria-label': `Remove ${shortName(m.name)}`, title: 'Remove from My Palette (History can take it back)', onclick: () => this.act(() => s.remove(m.id), `Removed “${shortName(m.name)}”. History can take it back.`) }, '×')))); };
    const group = (id, title, sub, list) => (list.length ? h('section', { class: 'palgroup', 'data-palette-group': id }, h('div', { class: 'palhead' }, h('h2', {}, title), h('small', {}, sub)), h('div', { class: 'brushes' }, list.map(pcard))) : null);
    return h('div', { class: 'fullpage palette-page', 'data-mix-palette': String(saved.length), 'data-palette-ready': String(ready.length), 'data-palette-drafts': String(drafts.length) }, h('div', { class: 'heading' }, h('div', {}, h('h1', {}, 'My Palette'), h('p', {}, saved.length ? `${ready.length} ready brush${ready.length === 1 ? '' : 'es'}${drafts.length ? ` · ${drafts.length} draft${drafts.length === 1 ? '' : 's'}` : ''}` : 'Nothing saved yet.')),
        h('div', { class: 'row wrap palacts' }, file, saved.length > 1 ? h('button', { class: 'link', 'data-mix-compare': '', onclick: () => { this.modal = { kind: 'compare' }; ui.refresh(); } }, 'Compare') : null, h('button', { class: 'link', onclick: () => file.click() }, 'Import'), saved.length ? h('button', { class: 'link', 'data-palette-export': '', onclick: () => this.exportPalette() }, 'Export') : null, s.undoStack.length || s.redoStack.length ? h('button', { class: 'link', 'data-mix-history': '', onclick: () => { this.modal = { kind: 'history' }; ui.refresh(); } }, 'History') : null,
          h('button', { 'data-palette-new': '', title: 'Back to the three starting points. Your palette, scope and words stay as they are.', onclick: () => { this.sub = 'landing'; this.go('site'); } }, '＋ New design'), h('button', { class: 'primary', 'data-open-composition': '', disabled: !all.length, onclick: () => (ready.length === 1 ? this.useInComposition(ready[0].m.id) : ui.setStage('composition')) }, 'Planting Layout →'))),
      this.noteEl(),
      group('ready', 'Ready brushes', 'Use as brush opens Planting Layout with the recipe in hand', ready), group('drafts', 'Drafts', 'not a brush yet: an arrangement, a plant or a size is still open', drafts),
      saved.length ? null : h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { this.sub = 'landing'; this.go('site'); } }, 'Start a design →')),
      locals.length ? h('details', { class: 'more pallocals', 'data-palette-locals': String(locals.length) }, h('summary', {}, `${locals.length} local version${locals.length === 1 ? '' : 's'} · changed in Composition for one placement`), h('p', {}, h('small', {}, 'A local version belongs to the placement it was made for. The mix it came from is unchanged.')), h('ul', {}, locals.map((m) => { const src = m.copiedFrom && s.mix(m.copiedFrom.mixId); return h('li', {}, h('button', { class: 'link', 'data-palette-local': m.id, onclick: () => this.open(m.id, 'palette') }, m.name), src ? h('small', {}, ` · from ${shortName(src.name)}`) : null); }))) : null);
  }
  // to Composition with one mix in hand (the designer still decides where and how it is placed)
  useInComposition(mixId) { const ui = this.ui; if (!this.s.mix(mixId)) return; try { if (ui.compose) ui.compose.pendingVariant = { mixId, kind: this.arrOf(this.s.mix(mixId)), plain: true }; } catch { /* Composition opens without a mix in hand */ } ui.setStage('composition'); }
  // what tests and the next stages can ask this stage (GP.design.mix)
  // THE DATABASE (Phase 03-05 integration): one plant table for Select (the Plants entry), Add and Replace (Customize) and
  // the replacement at a position of Composition. It opens over the work in hand and gives the choice back to the caller;
  // the draft, the trial and the filters stay as they were. -> a promise of the open database
  openDb(opts = {}) { return import('./database.js').then((m) => { const o = { ...opts, onFinish: () => { this.dbOpen = null; if (this.ui.S.step === 'mix') this.renderChrome(); } }; const r = m.openDatabase(this, o); this.dbOpen = r; if (this.ui.S.step === 'mix') this.renderChrome(); return r; }); }
  // the Database closes (its selection kept for the next opening) when another tab of the stage is chosen
  closeDb() { const d = this.dbOpen; this.dbOpen = null; if (d) d.back(); }
  api() { const self = this; return { openDb: (o) => self.openDb(o), ready: () => self.ready, error: () => self.error, demo: () => self.demo, session: () => self.s, engine: () => self.engine, state: () => (self.ready ? { view: self.view, tab: self.tab, scope: self.s.scope, level: self.s.target().level, openMixId: self.s.openMixId, memberId: self.s.memberId, proposals: self.s.proposals.map((m) => m.id), palette: self.s.palette.slice(), pending: !!self.pending || !!(self.review && self.review.parts.length), modal: self.pending ? 'trial' : self.modal ? self.modal.kind : null, system: self.system, systemRun: self.systemRun || null, discover: self.disc ? { words: self.disc.words, empty: self.disc.empty.map((e) => e.id), hidden: self.disc.hidden.length } : null, compare: !!(self.modal && self.modal.kind === 'compare'), pair: self.pair, review: self.review ? self.review.parts.map((p) => ({ id: p.id, kind: p.kind, title: p.title, mixId: p.mixId || null, ops: p.ops ? p.ops.map((o) => o.type) : [], on: p.on })) : [], held: self.s.held ? { id: self.s.held.id, newPlants: self.s.held.newPlants, mixes: self.s.held.mixes } : null, restored: self.s.restored, busy: !!self.busy, note: self.note, requests: self.s.requests, knowledgeRevision: self.store.revision, events: self.store.events.length, draft: self.ui.ai.drafts.mix.text, lastExport: self.lastExport || null, lastLive: self.lastLive || null } : { ready: false, error: self.error }),
    applyReview: (id) => self.applyReview(id || null), discardReview: (id) => self.discardReview(id || null), confirmHeld: () => self.confirmHeld(), keepConfirmed: (id) => self.keepConfirmed(id), stop: () => self.stop(), go: (v) => self.go(v), discover: () => self.discover(), useScope: (sc) => self.useScope(sc),
    open: (id) => self.open(id), select: (id) => self.select(id), setScope: (sc) => self.setScope(sc), runDemo: (a, b) => self.runDemo(a, b), runSystem: (id) => self.runSystem(id), composeSystem: (id) => self.startByHand(id), systems: () => systemsOf(self.store), systemOf: (id) => { const m = self.s.mix(id); return m ? systemOf(m, self.store) : null; }, saveBoth: () => self.saveBoth(), backTo: (k) => self.backTo(k), exportDoc: () => self.s.exportPalette(), placement: (id) => self.s.placementInput(id) }; }
}
// words typed into the plant finder, matched to traits on record by fixed rules (no model reads them)
function readWords(q) { const t = String(q || '').toLowerCase(), chips = new Set(), forms = new Set(), months = [], has = (re) => re.test(t);
  if (has(/shade|shady|under (the )?tree/)) chips.add('shade'); if (has(/\bsun\b|sunny/)) chips.add('sun'); if (has(/\bdry\b|drought/)) chips.add('dry'); if (has(/\bwet\b|moist|damp/)) chips.add('moist'); if (has(/evergreen|winter green|all year/)) chips.add('evergreen');
  if (has(/taller|higher/)) chips.add('taller'); if (has(/lower|shorter|smaller/)) chips.add('lower'); if (has(/similar|same form|alike/)) chips.add('form'); if (has(/native|regional|local/)) chips.add('regional'); if (has(/\bgap\b/)) chips.add('gap');
  if (has(/grass|sedge/)) forms.add('Grass'); if (has(/fern/)) forms.add('Fern'); if (has(/shrub|bush/)) forms.add('Shrub'); if (has(/ground ?cover|carpet|creeping/)) forms.add('Groundcover'); if (has(/\btree\b/)) forms.add('Tree'); if (has(/perennial|forb|flowering plant/)) forms.add('Perennial');
  ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].forEach((k, i) => { if (new RegExp('\\b' + k).test(t)) months.push(i + 1); });
  if (has(/\bspring\b/)) months.push(3, 4, 5); if (has(/\bsummer\b/)) months.push(6, 7, 8); if (has(/\bautumn\b|\bfall\b/)) months.push(9, 10, 11);
  return { chips, forms, months: [...new Set(months)] }; }
const cutTo = (t, n) => { t = String(t || ''); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
