// The Spatial Design workspace on the site canvas (Phase 02.1; regrouped in Phase 02.2). Two levels of workflow: the project
// stages (01 Site Setup, 02 Spatial Design, later stages named only) and, inside Spatial Design, two editing modes that can
// be visited in any order: Conditions and Beds. The overlay of beds and environmental cells is derived automatically and is
// shown as an optional view of Beds called Planting Zones; it is not a step. Also here: selection of physical lawns, the
// drawing states, live geometric feedback, the shared context that the Inspector and the command bar read, and the display.
// It draws and edits; every number comes from DesignWorkspace (workspace.js), every site value from the site model,
// every mode change from the table in state.js, every automatic camera move from camera.js.
import { storageFor } from '../project/space.js';
import { ExampleBuilder } from '../project/example.js';
import { DesignWorkspace, DESIGN_API_VERSION, DESIGN_EXTENSION } from './workspace.js';
import { classColor, SCHEMES } from './cells.js';
import { toMP, fromMP, areaMP, union, intersection, difference, capsule, disc, freehandRing, closeRing, labelPoint, polyArea, vertexCount, ringSelfIntersections, hash8, bboxMP, bboxHit } from './geomops.js';
import { TOOL_SCHEMAS, proposalJSON } from './beds.js';
import { readBedsGeoJson, CRS_OPTIONS } from './importers.js';
import { renderPanel, renderFlow, renderProposal, renderHint, renderSelectionBar, legendBox, inspectRows, layerRows, schemeTitle } from './panels.js';
import { renderInspector } from './inspector.js';
import { initMixUI } from '../mixui/mixui.js';
import { initComposeUI } from '../compose/compose.js';
import { initAiBar, renderAiBar } from './aibar.js';
import { buildTarget, sameTarget, targetLabel, chips as contextChips, fieldById, STEP_PERMISSIONS } from './context.js';
import { guidance } from './suggest.js';
import { providerForPage } from './provider.js';
import { AssistantSession } from './session.js';
import { barState, AI_TABLE } from './aistate.js';
import { spatialDesignOutput, summarize, validateOutput, SPATIAL_SCHEMA, SPATIAL_VERSION } from './contract.js';
import { DesignCamera } from './camera.js';
import { nextBedMode, nextArea, decide, DRAWING_MODES, TARGET_MODES, SHAPES, BED_TABLE, STEP_CAMERA, COMMIT_POLICY } from './state.js';
import { AssistantTools, assistantContext } from './assistant.js';
import { openProject } from '../project/project.js';
import { rawDef, rawGroups } from '../project/conditions.js';
import { renderBedBar } from '../project/spatial.js';
import { renderLayerTree, CONDITION_FIELDS } from '../project/layers.js';
import { stageOf } from '../project/flow.js';
import { initOverviewUI } from '../overview/overview.js';
import { initIntro } from '../intro/intro.js';
import { initSiteSetup } from '../project/sitesetup.js';
import { navTouch } from '../site/touch.js';

export const STEPS = [['site', 'Site Setup'], ['conditions', 'Conditions'], ['beds', 'Beds'], ['mix', 'Planting Strategy'], ['compose', 'Composition'], ['overview', 'Overview']];      // 'overlay' is no longer a step: it opens Beds with the Zones view (setStep)
export const SHAPE_TOOLS = [['polygon', 'Polygon', 'P', 'Click corners; click the first corner or press Enter to close'], ['freehand', 'Freehand', 'D', 'Press, draw around the area, release'], ['brush', 'Brush', 'B', 'Paint with a round brush; [ and ] change its width']];
const PRESET = { overview: { classes: false, grid: false, beds: true, overlay: false }, compose: { classes: false, grid: false, beds: true, overlay: false }, mix: { classes: false, grid: false, beds: true, overlay: false }, site: { classes: false, grid: false, beds: true, overlay: false }, conditions: { classes: true, grid: true, beds: true, overlay: false }, beds: { classes: false, grid: false, beds: true, overlay: false }, overlay: { classes: false, grid: true, beds: true, overlay: true }, zones: { classes: true, grid: true, beds: true, overlay: true } };      // R3.1 refinement: Zones opens as the overlay it is, the whole condition field faint behind the exact bed intersections
const GRID_ZOOM = 9, ID_ZOOM = 34, LABEL_ZOOM = 2.2;      // px per metre: cell edges, cell ids, class numbers
const BED = { fill: '#A9C196', line: '#3F5A35', sel: '#D4573B' };
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function initDesign(ctx) { return new DesignUI(ctx); }

class DesignUI {
  constructor(ctx) {
    Object.assign(this, ctx);                              // model, scene, S, app, h, fmt, applyAll, setView, homeCamera, planAz, axoAz, writeUrl, Q
    if (!this.axoAz) this.axoAz = () => 292;               // the 3D bearing a site states (site.view.axoAzDeg); a host that names none keeps the standard one
    const storage = storageFor(this.Q);
    this.ws = new DesignWorkspace(this.model, { storage, today: todayLocal(), scheme: 'habitat' });
    this.loadInfo = this.ws.load();
    this.mode = 'idle'; this.shape = 'freehand'; this.brushR = 1; this.tolM = 0.15; this.snap = true; this.selBed = null; this.session = null;
    this.draft = null; this.proposal = null; this.cursor = null; this.msg = null; this.area = 'off'; this.vdrag = null; this.drag = null;
    this.cond = { entry: null, fold: null, adv: false };
    this.form = { where: 'focus', geometry: null, values: {}, kind: 'observation', date: this.ws.today, method: '', period: '', preview: null };
    this.fieldForm = { label: '', type: 'category', unit: '', values: '', min: '', max: '', description: '', temporalContext: '', error: null };
    this.more = false; this.ovAll = false; this.ovFiles = false; this.legendScope = 'focus';
    this.imp = null; this.overlayBed = null; this.labels = []; this.labelKey = ''; this.paintKey = '';
    // Phase 02.2 · what was clicked in the Inspector (references of the shared context), and the state of the Inspector and the command bar
    this.fieldRef = null; this.classFocus = null; this.zoneClass = null; this.lastSpatial = 'conditions'; this.drawer = null;
    this.insp = { min: false, info: false, absent: false, details: false, allZones: false };
    this.ai = { drafts: { site: { text: '', target: null }, conditions: { text: '', target: null }, beds: { text: '', target: null }, mix: { text: '', target: null } }, open: false, info: false, focused: false, note: null, noteKind: 'info', lastSuggestion: null };
    // R3.1 · one project: how it was started, the Layers tree, what the Inspector of 01 describes, the raw condition on the map
    this.project = openProject(this.Q); this.siteObj = null; this.rawField = null; this.layerSel = null; this.project.on(() => { if (this.api) this.refresh(); });
    this._dom(); this._bind();
    this.cam = new DesignCamera(this); this.provider = providerForPage(typeof location !== 'undefined' ? location : null, this.Q); this.assistant = new AssistantTools(this.ws, { ui: () => this.assistantUi() });
    this.chat = new AssistantSession({ ws: this.ws, tools: this.assistant, provider: this.provider, target: () => this.aiTarget(), ui: () => this.assistantUi(), onChange: () => this._aiChanged() });
    this.mix = initMixUI(this);                            // Phase 03.2 · the third stage: the R1 mix engine over this same workspace
    this.compose = initComposeUI(this);
    this.overview = initOverviewUI(this);                  // R3.1 · the fifth stage: the committed design through the year, read only (src/overview)
    this.intro = initIntro(this); this.site = initSiteSetup(this);      // R3.1 · the project's start, and the object Inspector of 01                    // Phase 04 · the fourth stage: saved mixes placed on the real beds (src/place, src/compose)
    initAiBar(this); this.provider.probe().then(() => { renderAiBar(this); if (!this.provider.live) return; if (this.intro && this.intro.open) this.intro.render(true); for (const e of document.querySelectorAll('.pitop .aistate')) { e.dataset.aiState = 'live'; e.textContent = 'AI connected'; e.title = this.provider.describe().label || ''; } });      /* the Intro is drawn before the answer comes: its AI state and its Interpret button follow it */      // the local server's configuration status only (loopback pages; no provider is contacted)
    this.ws.setSun(this.S.day, this.S.variant);
    this.ws.on((type, d) => this._changed(type, d));
    this.api = this._api();
    this.example = new ExampleBuilder(this); if (this.example.space === 'example') setTimeout(() => this.example.ensure(), 0);      // the Composition Example makes itself in its own project space
    const dv = this.model.doc.site.dataVersion || '1.0.0', foot = document.querySelector('#foot');
    // the footer names the site of the page: its own source document, and its own note on the data version (sites.js)
    const info = this.model.siteInfo || {}, note = info.dataNote || { href: info.sources || null, title: 'Site data version.' + (this.model.doc.site.provisional ? ' This site model is provisional: see what is still to verify in Site Setup.' : '') };
    if (foot && info.space && info.sources) { const s = foot.querySelector('a'); if (s) s.href = info.sources; }
    if (foot) foot.append(' · ', this.h(note.href ? 'a' : 'span', { ...(note.href ? { href: note.href, target: '_blank', rel: 'noopener' } : {}), title: note.title, 'data-site-data': dv }, 'Site data ' + dv.split('.').slice(0, 2).join('.')));
    if (this.model.ownSiteMissing) this.hint(`The site this project imported (${this.model.ownSiteMissing.name}) is no longer kept in this browser, so the Main Mall model is shown. Build it again under Import a site.`, 'warn');
    else if (this.loadInfo && this.loadInfo.migratedFrom) this.hint(`Your saved design was drawn on site data ${this.loadInfo.migratedFrom}. The plantable area now also holds the lawn beside the diagonal path and at the cairn; your beds are unchanged and the overlay was recomputed.`);
    else if (this.ws.upgradedScheme) this.hint('Classes now combine light and tree crowns (Habitat). Your beds are unchanged; the earlier one-limit sun rule is under Classification › Advanced.');
  }

  // ---------------------------------------------------------------- what is shown, what is in focus
  vis() { const p = this.S.step === 'beds' && this.S.zones ? PRESET.zones : PRESET[this.S.step] || PRESET.site, o = this.S.dl || {}, v = {}; for (const k of Object.keys(p)) v[k] = k in o ? !!o[k] : p[k]; if (this.S.view === 'section' || this.S.step === 'site') return { classes: false, grid: false, beds: false, overlay: false }; return v; }      // Site Setup is the existing site: nothing the designer drew is shown there (it stays saved and returns in 02)
  // R3.3: in Beds and in Composition the planting leads and the site is a faint reference, until Site context is asked for
  // SPATIAL REFINEMENT · 04 is the planting workspace: it keeps a visibility of the site rows of its own
  // (project.d.layers.compose, every row off until the Layers tree shows it), so the beds and what is planted stand alone on
  // the canvas at their real positions. 01, 02 and 05 read S.base as before and never see what 04 hid. Display only: the
  // terrain, the crowns, the conditions and the obstacles are read by the engine exactly as when they are drawn.
  // 05 · DESIGN REVIEW is the picture: its Names row is its own and off until Layers shows it (building and place names, the
  // bed names and the plant codes of the Plan). 01 and 02 keep theirs; the names are display, never data.
  siteVis(k) { if (this.S.step === 'compose') { const c = this.project.d.layers.compose; return !!(c && c[k]); } if (k === 'labels' && this.S.step === 'overview') { const o = this.project.d.overview; return !!(o && o.names); } return !!this.S.base[k]; }
  setSiteVis(k, on) { if (this.S.step === 'compose') { const L = this.project.d.layers; (L.compose || (L.compose = {}))[k] = !!on; this.project.save(); } else if (k === 'labels' && this.S.step === 'overview') { const d = this.project.d; (d.overview || (d.overview = {})).names = !!on; this.project.save(); } else this.S.base[k] = !!on; }
  siteShown() { return ['buildings', 'hardscape', 'softscape', 'existingTrees', 'fixedElements', 'candidatePlantable', 'contours'].some((k) => this.siteVis(k)); }
  focused() { const st = this.S.step; if (this.S.view === 'section') return false; return st === 'compose' ? !this.siteShown() : st === 'beds' && !this.S.context; }
  setContext(on) { this.S.context = !!on; this.applyAll(); }
  theme() { const v = this.vis(); return v.classes || v.overlay ? 'analysis' : this.S.step === 'beds' && this.drawing() ? 'drawing' : this.focused() ? 'focus' : this.S.step === 'overview' ? (this.overview ? this.overview.sceneTheme() : 'design') : this.S.step === 'beds' || this.S.step === 'compose' ? 'design' : null; }
  allIds() { return this.model.candidates.map((c) => c.id); }
  // The selection is the focus: what the user is looking at. It scopes the figures of the legend and the panel; it never limits drawing.
  focusIds() { return this.S.sel.slice(); }
  scopeIds() { return this.S.sel.length && this.legendScope !== 'site' ? this.S.sel.slice() : this.allIds(); }
  scopeLabel() { return this.S.sel.length && this.legendScope !== 'site' ? this.ws.describeIds(this.S.sel) : 'Whole site'; }
  focusLabel() { return this.ws.describeIds(this.S.sel); }
  get areaDraw() { return this.area === 'drawing'; }
  // an operation is in progress: the camera does not move by itself and a step change first ends it
  busy() { return !!(this.drag || this.vdrag || (this.draft && ((this.draft.pts && this.draft.pts.length) || this.draft.mp)) || this.proposal || this.aiPending()); }
  aiPending() { return !!(this.chat && this.chat.phase === 'proposal'); }
  get zones() { return !!this.S.zones; }
  drawing() { return this.S.view !== 'section' && ((this.S.step === 'beds' && DRAWING_MODES.includes(this.mode)) || (this.S.step === 'conditions' && this.areaDraw)); }
  activeTool() { const s = this.S.step, m = this.mode; if (s === 'conditions') return this.areaDraw ? 'area' : 'select'; if (s !== 'beds') return 'select'; return m === 'draw' || m === 'add' || m === 'cut' ? this.shape : m === 'split' || m === 'erase' || m === 'edit' || m === 'whole' ? m : 'select'; }
  bed(id = this.selBed) { return id ? this.ws.beds.find((b) => b.bedId === id) || null : null; }
  // the bed a shape drawn now would change, or null when it would make a new one
  targetBed() { const m = this.mode; if (TARGET_MODES.includes(m)) return this.bed(); if (m === 'draw' && this.shape === 'brush' && this.session) return this.bed(this.session.bedId); return null; }
  assistantUi() { return { step: this.S.step, focusIds: this.S.sel.slice(), activeBedId: this.selBed, mode: this.S.step === 'beds' ? this.mode : this.S.step === 'conditions' ? this.cond.entry : null }; }
  // The shared context (context.js): the step, the lawns in focus and what was clicked. The Inspector, the tools and the command bar read this one description.
  aiTarget() { const step = this.S.step, bed = step === 'beds' ? this.selBed : null; return buildTarget(this.ws, { step, selIds: this.S.sel, bedId: bed, fieldId: this.fieldRef, classId: step === 'conditions' ? this.classFocus : step === 'beds' && !bed ? this.zoneClass : null, zone: bed && this.zoneClass ? { bedId: bed, classId: this.zoneClass } : null }); }

  // ---------------------------------------------------------------- steps and the camera that goes with them (state.js: STEP_CAMERA)
  setStep(step) {
    if (step === 'overlay') { this.S.zones = true; step = 'beds'; if (this.S.step === 'beds') { this.applyAll(); return; } }      // the earlier Overlay step: Beds with the Zones view open
    if (!STEPS.some((s) => s[0] === step) || step === this.S.step) return; const S = this.S, from = S.step, sc = this.scene;
    this.cancelDraft(); if (this.proposal) { this.ws.tools.cancel(this.proposal.id); this.proposal = null; } this.area = nextArea(this.area, 'LEAVE'); this.mode = nextBedMode(this.mode, 'LEAVE', { hasBed: !!this.bed() }); this.session = null; this.cam.pending = null;
    if (from === 'site') this.cam.stepCams.site = { cam: sc.getCamera(), view: S.view, moved: !!sc._userMoved };
    if (from === 'mix') this.mix.leave(); if (from === 'compose') this.compose.leave(); if (from === 'overview') this.overview.leave();
    if (from === 'conditions' || from === 'beds') this.lastSpatial = from === 'beds' && S.zones ? 'zones' : from;      // the way back from stage 03 leads to the mode that was open
    S.step = step; S.dl = {}; this.msg = null; this.ai.note = null; if (step === 'conditions') this.lastSpatial = step; if (step !== 'conditions') this._rawOff();
    if ((step === 'mix' || from === 'mix') && from !== 'site' && step !== 'site') this.cam.target = null;      // between Spatial Design and stage 03 the camera stays exactly where it is: no automatic re-fit
    if (step === 'mix') { S.zones = false; this.mix.enter(from === 'site' ? null : from); }
    if (step === 'compose') { S.zones = false; if (S.view === 'section') S.view = 'plan'; this.compose.enter(from); }
    if (step === 'overview') { S.zones = false; if (S.view === 'section') S.view = 'axo'; this.overview.enter(from); }      // R3.1: the same model and camera, the committed plants, nothing editable      // Phase 04: the same site and beds; the palette is read as it was saved      // Phase 03.2: same site, same camera, same selection; the scope of the conversation is carried over
    if (step !== 'site') { S.inspect = null; if (S.layersOpen && innerWidth < 1200) S.layersOpen = false; }
    if (step === 'site') { const k = this.cam.stepCams.site, view = (k && k.view) || 'axo'; S.view = view; S.viewUser = false; this.cam.target = null; this.applyAll(); if (k && k.moved) { sc.flyTo(k.cam); const t = setInterval(() => { if (!sc._tween) { clearInterval(t); sc._userMoved = true; } }, 60); } else sc.flyTo(this.homeCamera(view)); return; }
    if (from === 'site') { S.view = 'plan'; S.viewUser = false; this.applyAll(); this.cam.fit(S.sel.length ? { kind: 'ids', ids: S.sel.slice() } : { kind: 'site' }, { az: this.planAz(), el: 90 }); return; }
    this.applyAll();                                        // between Conditions, Beds and Overlay the view, the position and the scale stay as they are
  }
  // project stages: Site Setup, or Spatial Design in the mode that was open last
  setStage(id) {
    if (id === 'intro') { if (this.S.step !== 'site') this.setStep('site'); this.intro.show(); return; }
    if (this.intro.open) this.intro.hide();
    if (id === 'site') this.setStep('site'); else if (id === 'spatial') { if (['site', 'mix', 'compose', 'overview'].includes(this.S.step)) this.setSpatialMode(this.lastSpatial); } else if (id === 'mix') this.setStep('mix'); else if (id === 'composition') this.setStep('compose'); else if (id === 'overview') this.setStep('overview');
  }
  // R3.1 · the three peer states of Spatial Design: Conditions | Beds | Zones. One canvas, one design; Zones is the read-only
  // intersection of the current classification and the beds (the Zones view of Beds), never a third data set.
  spatialMode() { return this.S.step === 'conditions' ? 'conditions' : this.S.step === 'beds' ? (this.S.zones ? 'zones' : 'beds') : null; }
  setSpatialMode(m) {
    if (m === this.spatialMode()) return; const S = this.S;
    if (m === 'zones') { this.zonesReturn = false; if (this.mode !== 'idle' && this.mode !== 'bed') this.go('ESC'); S.zones = true; if (S.step !== 'beds') { this.setStep('beds'); return; } this.cancelDraft(); this.mode = this.bed() ? 'bed' : 'idle'; this.applyAll(); if (this.bed() && S.view !== 'section') this.cam.fit({ kind: 'bed', bedId: this.selBed }); return; }      // the bed whose zones are read fills the free canvas
    if (m === 'beds') { S.zones = false; this.zoneClass = null; if (S.step !== 'beds') { this.setStep('beds'); return; } this.applyAll(); return; }
    S.zones = false; this.zoneClass = null; this.setStep('conditions');
  }
  // an individual condition on the map (a raw layer of the analysis domain), or back to the derived classification
  _rawOff() { this.rawField = null; }
  pickRawField(id) {
    if (this.S.step !== 'conditions') this.setSpatialMode('conditions'); const same = this.rawField === id; this.classFocus = null; this.fieldRef = null;
    this.rawField = same || !rawDef(this, id) ? null : id; if (this.rawField && this.S.dl && this.S.dl.classes === false) this.S.dl = { ...this.S.dl, classes: true };
    this.applyAll();
  }
  // DESIGN PRIORITY (Zones): one of the classifications of Conditions. Custom is edited in the rule editor of Conditions,
  // and the way back to Zones is kept; the bed, the scope and the camera stay as they are.
  setPriority(id) { if (id === 'custom') { this.zonesReturn = true; this.pickDerived('custom'); this.cond.fold = 'classify'; this.cond.entry = null; this.panelHidden = false; this.refresh(); return; } if (id !== this.ws.scheme) this.setScheme(id); }
  editPriorityRules() { this.zonesReturn = true; this.setSpatialMode('conditions'); this._rawOff(); this.cond.fold = 'classify'; this.cond.entry = null; this.panelHidden = false; this.applyAll(); }
  backToZones() { this.zonesReturn = false; this.setSpatialMode('zones'); }
  pickDerived(id) { if (this.S.step !== 'conditions') this.setSpatialMode('conditions'); this._rawOff(); this.classFocus = null; if (id !== this.ws.scheme) { this.setScheme(id); return; } this.applyAll(); }
  // Planting Zones: the beds read by the environmental classes inside them. A view of Beds, derived, nothing to run; the camera stays.
  setZones(on) { this.S.zones = !!on; if (!on) this.zoneClass = null; if (this.S.step !== 'beds') { this.setStep('beds'); return; } this.applyAll(); }
  setDrawer(id) { this.drawer = id || null; this.refresh(); requestAnimationFrame(() => this.relayout()); }
  // pointing at things in the Inspector: a reference in the shared context, nothing else. Nothing is written and nothing is sent.
  pickField(id, { focus = false } = {}) { this.fieldRef = id && fieldById(this.ws, id) ? id : null; this.classFocus = null; this.ai.note = null; this.refresh(); if (this.fieldRef && focus) this.focusAi(); }
  pickClass(id) { this.classFocus = id || null; this.fieldRef = null; this.ai.note = null; this.refresh(); }
  // the priority of ONE bed (null = follow the global one). Only that bed's zones are read anew; a class picked in it is dropped
  // because it has a new identity.
  setBedPriority(bedId, scheme) { const ws = this.ws, bed = ws.beds.find((b) => b.bedId === bedId); if (!bed) return; const before = ws.bedScheme(bed).ruleVersion; ws.setBedPriority(bedId, scheme); const now = ws.bedScheme(bed); if (now.ruleVersion === before) { this.refresh(); return; }
    this.zoneClass = null; this.project.note('spatial', `${bed.name}: priority ${now.own ? now.schemeLabel : 'follows the global priority (' + now.schemeLabel + ')'}`); this.applyAll(); }
  pickZone(id) { this.zoneClass = id || null; this.ai.note = null; if (id && !this.S.zones) { this.S.zones = true; this.applyAll(); return; } this.refresh(); }
  // open one of the manual tools on the left (from the Inspector or from the command bar)
  openTool(name, o = {}) {
    const C = this.cond; this.panelHidden = false; this.drawer = 'tools'; if (this.S.step !== 'conditions') this.setStep('conditions');
    if (name === 'classify') { C.fold = 'classify'; C.adv = true; }
    else { C.entry = name; if (name === 'fill') { this.form.where = this.S.sel.length ? 'focus' : 'site'; this.form.preview = null; const f = o.fieldId ? fieldById(this.ws, o.fieldId) : null; if (f) this.focusAfter = `[data-f="${f.key}"], [data-sel="f-${f.key}"]`; } }
    this.refresh();
  }
  // a drawing tool needs the plan: same place, same scale
  toPlan() { if (this.S.view === 'plan') return; const c = this.cam.sameSpot('plan', this.planAz()); this.S.view = 'plan'; this.cam.target = null; this.applyAll(); this.scene.flyTo(c, 380); }
  focus() { const t = this.S.sel.length ? { kind: 'ids', ids: this.S.sel.slice() } : { kind: 'site' }; if (this.S.step === 'site' && !this.S.sel.length) { this.cam.target = null; this.scene.flyTo(this.homeCamera()); return 'done'; } return this.cam.fit(t); }
  focusBed(id = this.selBed) { return id ? this.cam.fit({ kind: 'bed', bedId: id }) : 'none'; }
  backToSite() { if (this.S.step === 'site') { this.cam.target = null; this.scene.flyTo(this.homeCamera()); return; } this.cam.fit({ kind: 'site' }); }
  relayout() { return this.S.step !== 'site' || this.cam.target ? this.cam.relayout() : this.siteRefit ? this.siteRefit() : false; }      // Site step: the frame follows the panels (src/site/app.js siteRefit)
  // A panel changed size by itself (a form opened, the bar grew). The camera moves only if that now COVERS what an automatic fit was showing;
  // never while a tool is armed, a shape or a decision is open, or after the user set the view by hand.
  keepFit() { if (!this.cam || !this.cam.target || this.S.step === 'site' || this.scene._userMoved || this.busy() || this.drawing()) return false; const r = this.cam.report(); return r && r.coveredBy.length ? this.cam.relayout() : false; }

  // ---------------------------------------------------------------- selection of physical lawns (focus), and the working area (an explicit limit)
  pickLawn(candidateId, add) {
    const S = this.S, ids = this.ws.lawnIds([candidateId]), cur = new Set(S.sel), has = ids.every((i) => cur.has(i));
    if (add) { for (const i of ids) if (has) cur.delete(i); else cur.add(i); S.sel = this.allIds().filter((i) => cur.has(i)); } else if (!(has && cur.size === ids.length)) S.sel = ids;
    return S.sel;
  }
  // a site layer was hidden: nothing of it stays selected, highlighted or open in the Inspector (its data stays as it is)
  layerHiddenNow(k) { const S = this.S, id = S.inspect && S.inspect.id ? String(S.inspect.id) : ''; if (this.siteObj === k) this.siteObj = null; if ((k === 'existingTrees' && id.startsWith('tree.')) || (k === 'buildings' && id.startsWith('bld.')) || (k !== 'existingTrees' && k !== 'buildings' && id && !id.startsWith('tree.') && !id.startsWith('bld.'))) S.inspect = null; if (k === 'candidatePlantable') { S.sel = []; if (S.inspect && S.inspect.point) S.inspect = null; } }
  selectAll() { this.S.sel = this.allIds(); this.S.inspect = null; this.applyAll(); }
  clearSelection() { this.S.sel = []; this.S.inspect = null; this.applyAll(); }
  limitToSelection() { if (!this.S.sel.length) return; const w = this.ws.setWorkArea(this.ws.workArea ? [...this.ws.workArea.ids, ...this.S.sel] : this.S.sel); this.hint(w ? `New shapes are now limited to ${this.ws.describeIds(w.ids)}. Lift the limit in the bar below at any time.` : 'The selection is the whole site: there is nothing to limit.'); this.applyAll(); }
  liftLimit() { this.ws.setWorkArea(null); this.hint('The limit is lifted: the whole plantable area can be designed.'); this.applyAll(); }

  // ---------------------------------------------------------------- modes of the Beds step (state.js: BED_TABLE)
  go(event, o = {}) {
    if (event === 'DESCRIBE') { this.focusAi(); return this.mode; }                                 // describing happens in the command bar, in every mode
    if (this.proposal) { if (event === 'ESC') this.cancelProposal(); return this.mode; }           // only resolve or cancel while a decision is open
    const prev = this.mode, next = nextBedMode(prev, event, { hasBed: !!this.bed(), continuous: o.continuous });
    if (next !== prev || event === 'DRAW' || o.shape) this.cancelDraft();
    if (o.shape && SHAPES.includes(o.shape)) this.shape = o.shape;
    if (next !== 'draw' || event === 'DRAW') this.session = null;
    this.mode = next;
    if (next !== prev && this.msg && this.msg.kind !== 'warn') this.msg = null; if (next !== prev) this.ai.note = null;
    if (DRAWING_MODES.includes(next) && this.S.view !== 'plan' && this.S.view !== 'section') this.toPlan(); else this.refresh();
    if (!this.busy()) this.cam.flush();
    return next;
  }
  setShape(s) { if (!SHAPES.includes(s)) return; this.cancelDraft(); this.shape = s; if (s !== 'brush') this.session = null; this.refresh(); }
  hint(text, kind = 'info', action = null) { clearTimeout(this._ht); this.msg = text ? { text, kind, action } : null; if (text && kind === 'info') this._ht = setTimeout(() => { if (this.msg && this.msg.text === text) { this.msg = null; renderHint(this); } }, 6500); renderHint(this); }
  say(text, kind) { this.hint(text, kind); }
  refresh() {
    const k = this.ws.ruleVersion + '|' + this.ws.activeScenarioId; if (k !== this._clsKey) { if (this._clsKey) { this.classFocus = null; this.zoneClass = null; } this._clsKey = k; }      // class numbers belong to one rule and scenario
    if (this.fieldRef && !fieldById(this.ws, this.fieldRef)) this.fieldRef = null;
    const dropped = this.chat.contextChanged(); if (dropped) { this.ai.note = `Proposal dropped: ${dropped}. Nothing was changed.`; this.ai.noteKind = 'warn'; }
    this._cursorStyle(); this.paint(); renderPanel(this); renderInspector(this); renderProposal(this); renderFlow(this); renderHint(this); renderSelectionBar(this); renderAiBar(this); this.mix.renderBoard(); this.compose.render(); this.overview.render(); this.intro.render(); this.site.render(); this._layers(); renderBedBar(this); this.drawEdit();
  }
  // the Layers tree stands on the left of 01 and 02 (04 and 05 host it inside their own pages)
  _layers() { if (this.project.started && !this.intro.assembling) { const b = JSON.stringify(this.S.base); if (b !== this._baseSaved) { this._baseSaved = b; this.project.d.layers.base = { ...this.S.base }; this.project.save(); } }      // which site layers are shown is part of the project
    const el = this.ltree, S = this.S, on = (S.step === 'site' || S.step === 'conditions' || S.step === 'beds') && S.view !== 'section' && !this.intro.open && this.app.dataset.ui !== '0' && !this.legacyNav; this.leftcol.hidden = !on; el.hidden = !on; this.app.dataset.stage = stageOf(this); this.app.dataset.smode = this.spatialMode() || ''; if (on) renderLayerTree(this, el); else el.replaceChildren(); }
  _cursorStyle() { this.app.dataset.draw = this.drawing() ? this.activeTool() : this.mode === 'whole' && this.S.step === 'beds' ? 'whole' : 'select'; this.app.dataset.step = this.S.step; this.app.dataset.mode = this.S.step === 'beds' ? this.mode : ''; this.app.dataset.panel = this.S.step !== 'site' && !this.panelHidden && this.S.view !== 'section' ? '1' : '0'; this.app.dataset.locked = this.ws.workArea ? '1' : '0'; this.app.dataset.zones = this.S.step === 'beds' && this.S.zones ? '1' : '0'; this.app.dataset.inspect = this.S.inspect ? '1' : '0'; this.app.dataset.drawer = this.drawer || 'none'; }

  // called by the app after every state change
  apply() { if (this.S.step !== 'beds' && this.mode !== 'idle' && this.mode !== 'bed') this.mode = this.bed() ? 'bed' : 'idle'; if (this.S.day !== this.ws.day || this.S.variant !== this.ws.variant) this.ws.setSun(this.S.day, this.S.variant); this.refresh(); }
  _changed(type) {
    if (this.selBed && !this.bed()) { this.selBed = null; this.mode = nextBedMode(this.mode, 'BED_GONE', { hasBed: false }); } if (this.session && !this.bed(this.session.bedId)) this.session = null;
    if (this.overlayBed && !this.bed(this.overlayBed)) this.overlayBed = (this.ws.beds[0] && this.ws.beds[0].bedId) || null;
    if (type === 'restore') { this.form.preview = null; this.proposal = null; this.draft = null; this.session = null; }
    if (this._quiet) return; this.applyAll();
  }

  // ---------------------------------------------------------------- draped drawing: class fills, beds, overlay; linework; labels
  paint() {
    const V = this.vis(), ws = this.ws, sc = this.scene, step = this.S.step, all = this.allIds(), sel = this.S.sel, beds = ws.beds, lock = ws.workAreaIds();
    const zonesOn = step === 'beds' && V.overlay, zc = zonesOn ? this.zoneClass : null, cf = step === 'conditions' && V.classes ? this.classFocus : null;
    const need = V.classes || V.overlay || (V.grid && (step === 'conditions' || zonesOn));
    if (need) ws._ensure();
    const key = [step, step === 'compose' ? this.compose.paintKey() : step === 'overview' ? this.overview.paintKey() : '', this.rawField || '', this.mode, JSON.stringify(V), sel.join(','), (lock || []).join(','), ws.changeSeq, ws.condSeq, ws.ruleVersion, ws.activeScenarioId, this.selBed, this.overlayBed, zc, cf, beds.map((b) => b.bedId + ':' + b.revision).join(',')].join('|');
    if (key === this.paintKey) return; this.paintKey = key;
    const g0 = ws.grid, xyOf = (c) => c._xy || (c._xy = g0.xyMP(c.mpUV)), labels = [], m = this.model;
    const hatch = (g, col = 'rgba(70,74,66,.55)') => { const p = document.createElement('canvas'); p.width = p.height = 9; const pg = p.getContext('2d'); pg.strokeStyle = col; pg.lineWidth = 1; pg.beginPath(); pg.moveTo(-2, 11); pg.lineTo(11, -2); pg.moveTo(-6.5, 6.5); pg.lineTo(6.5, -6.5); pg.moveTo(2.5, 15.5); pg.lineTo(15.5, 2.5); pg.stroke(); return g.createPattern(p, 'repeat'); };
    const selSet = new Set(sel), dim = sel.length && sel.length < all.length ? all.filter((i) => !selSet.has(i)) : [];
    sc.designPaint((g, P) => {
      let any = false;
      const add = (path, mp) => { for (const poly of mp) for (const r of poly) { for (let i = 0; i < r.length; i++) { const q = P(r[i][0], r[i][1]); if (i) path.lineTo(q[0], q[1]); else path.moveTo(q[0], q[1]); } path.closePath(); } };
      const pieces = (ids) => { const p = new Path2D(); for (const id of ids) add(p, toMP(m.byId.get(id).geometry)); return p; };
      if (V.classes && step === 'conditions' && this.rawField) {
        // R3.1: an individual condition, drawn on the same cells. Unknown is hatched; nothing is interpolated.
        const groups = rawGroups(this, this.rawField, ws._cells(all)); g.globalAlpha = 0.96;
        for (const e of groups) { const p = new Path2D(); for (const c of e.cells) add(p, xyOf(c)); g.fillStyle = e.color; g.fill(p, 'nonzero'); if (e.unknown) { g.fillStyle = hatch(g, 'rgba(70,74,66,.38)'); g.fill(p, 'nonzero'); } }
        g.globalAlpha = 1; any = any || groups.length > 0; if (dim.length) { g.globalAlpha = 0.5; g.fillStyle = '#FFFFFF'; g.fill(pieces(dim), 'nonzero'); g.globalAlpha = 1; }
      } else if (V.classes) {
        // the classes of the whole framework are always drawn; the focus is brought forward by stepping the rest back, never by hiding it
        const by = new Map(); for (const c of ws._cells(all)) { let e = by.get(c.cls.id); if (!e) by.set(c.cls.id, e = { path: new Path2D(), cls: c.cls }); add(e.path, xyOf(c)); }
        g.globalAlpha = V.overlay ? 0.3 : 0.96; for (const e of by.values()) { g.fillStyle = classColor(e.cls.n); g.fill(e.path, 'nonzero'); if (e.cls.hasUnknown) { g.fillStyle = hatch(g, 'rgba(70,74,66,.38)'); g.fill(e.path, 'nonzero'); } } g.globalAlpha = 1; any = any || by.size > 0;
        if (dim.length) { g.globalAlpha = 0.5; g.fillStyle = '#FFFFFF'; g.fill(pieces(dim), 'nonzero'); g.globalAlpha = 1; }
        if (cf) { g.globalAlpha = 0.66; g.fillStyle = '#FFFFFF'; for (const e of by.values()) if (e.cls.id !== cf) g.fill(e.path, 'nonzero'); g.globalAlpha = 1; }      // a class picked in the Inspector: the others step back
      }
      if (lock && step !== 'site') { const out = all.filter((i) => !lock.includes(i)); if (out.length) { g.fillStyle = hatch(g, 'rgba(96,102,92,.34)'); g.fill(pieces(out), 'nonzero'); any = true; } }      // outside the working area: hatched, still visible
      for (const b of beds) {
        const mp = toMP(b.geometry), path = new Path2D(); add(path, mp);
        if (V.overlay) {
          g.fillStyle = '#FFFFFF'; g.fill(path, 'evenodd');
          const back = zc && this.selBed && b.bedId !== this.selBed;      // a class picked inside the selected bed: the other beds and the other classes step back
          for (const [cid, reg] of ws.bedRegions(b)) { const n = reg.n, rp = new Path2D(), xy = g0.xyMP(reg.mpUV); add(rp, xy); g.fillStyle = classColor(n); g.fill(rp, 'evenodd'); if (reg.hasUnknown) { g.fillStyle = hatch(g); g.fill(rp, 'evenodd'); } if (zc && (back || cid !== zc)) { g.globalAlpha = 0.7; g.fillStyle = '#FFFFFF'; g.fill(rp, 'evenodd'); g.globalAlpha = 1; }
            for (const part of reg.parts) if (part.areaM2 >= 1.2 && part.clearance >= 0.42) { const q = m.xy(part.label[0], part.label[1]); labels.push({ cls: 'cnum', text: cid, x: q[0], y: q[1], w: part.areaM2, r: part.clearance }); } }
          any = true;
        } else if (V.beds && step === 'compose') { this.compose.paintBed(g, P, b, path, add); any = true;
        } else if (V.beds && step === 'overview') { this.overview.paintBed(g, P, b, path, add); any = true;
        } else if (V.beds) { g.globalAlpha = step === 'beds' ? (b.bedId === this.selBed ? 0.92 : 0.78) : step === 'conditions' ? 0.22 : 0.5; g.fillStyle = BED.fill; g.fill(path, 'evenodd'); g.globalAlpha = 1; any = true; }
      }
      return any;
    });
    // linework
    const ringsOf = (mp) => mp.flatMap((p) => p), set = (k, spec) => sc.designLines(k, spec), geomRings = (ids) => ids.flatMap((id) => ringsOf(toMP(m.byId.get(id).geometry)));
    const bedRings = V.beds || V.overlay ? beds.filter((b) => b.bedId !== this.selBed || step === 'site' || step === 'conditions').flatMap((b) => ringsOf(toMP(b.geometry))) : [];
    const ovLand = step === 'overview' && this.overview.landscape;      // R3.3 · a landscape drawing: the bed edge is a thin pale line under the plants
    set('beds', bedRings.length ? { rings: bedRings, color: ovLand ? '#b4beae' : BED.line, width: ovLand ? 0.7 : V.overlay ? 1.9 : step === 'beds' ? 1.5 : 1.25, order: 16, lift: ovLand ? 0.04 : 0.14 } : null);
    const sb = (V.beds || V.overlay) && step === 'beds' ? this.bed() : null;
    set('bedSel', sb ? { rings: ringsOf(toMP(sb.geometry)), color: BED.sel, width: 2.1, order: 17, lift: 0.15 } : null);
    // focus: a quiet dashed outline around the selected lawns. Working area: a firm outline, because it is a limit.
    set('extent', step !== 'site' && sel.length && sel.length < all.length ? { rings: geomRings(sel), color: '#5E6B57', width: 1.2, dashed: true, dash: 1.1, gap: 0.8, order: 12, lift: 0.11 } : null);
    set('lock', lock && step !== 'site' ? { rings: geomRings(lock), color: '#33372F', width: 1.7, order: 12, lift: 0.115 } : null);
    if (V.overlay) { const rr = [], hi = []; for (const b of beds) for (const [cid, reg] of ws.bedRegions(b)) { rr.push(...ringsOf(g0.xyMP(reg.mpUV))); if (zc && cid === zc && (!this.selBed || b.bedId === this.selBed)) hi.push(...ringsOf(g0.xyMP(reg.mpUV))); } set('ovEdges', rr.length ? { rings: rr, color: '#FFFFFF', width: 1.3, order: 15, lift: 0.12 } : null); set('zoneSel', hi.length ? { rings: hi, color: '#2F332C', width: 1.9, order: 18, lift: 0.155, rev: 'z' + zc + this.selBed + ws.changeSeq } : null); } else { set('ovEdges', null); set('zoneSel', null); }
    const zoomOk = sc.camera.zoom >= GRID_ZOOM;
    if (V.grid && V.classes && !V.overlay) set('grid', { rings: ws._cells(all).flatMap((c) => ringsOf(xyOf(c))), color: '#FFFFFF', width: 0.9, order: 13, lift: 0.1, rev: 'c' + all.join(','), visible: zoomOk }); else set('grid', null);
    if (V.grid && V.overlay) set('ovGrid', { rings: beds.flatMap((b) => ws._fragments(b).fragments.flatMap((f) => ringsOf(g0.xyMP(f.mpUV)))), color: '#FFFFFF', width: 0.8, order: 13, lift: 0.1, rev: 'o' + beds.map((b) => b.bedId + ':' + b.revision).join(','), visible: zoomOk }); else set('ovGrid', null);
    // class boundaries: at a distance the eye reads regions, not cells
    if (V.classes && !V.overlay) { const rr = []; for (const [, full] of g0.regions(ws._cells(all), (c) => c.cls.id)) rr.push(...ringsOf(g0.xyMP(full))); set('clsEdges', { rings: rr, color: '#FFFFFF', width: 1.25, order: 14, lift: 0.105, rev: 'k' + ws.ruleVersion + ws.condSeq + ws.activeScenarioId }); const hi = cf ? g0.regions(ws._cells(all), (c) => c.cls.id).get(cf) : null; set('clsSel', hi ? { rings: ringsOf(g0.xyMP(intersection(hi, union(...all.map((id) => g0.frameworkUV.get(id)))))), color: '#2F332C', width: 1.7, order: 18, lift: 0.15, rev: 'f' + cf + ws.ruleVersion + ws.condSeq + ws.activeScenarioId } : null); } else { set('clsEdges', null); set('clsSel', null); }
    const recs = step === 'conditions' ? ws.scenario.records.filter((r) => r.level === 'user') : [];
    set('records', recs.length ? { rings: recs.flatMap((r) => ringsOf(toMP(r.geometry))), color: '#9A4330', width: 1.15, dashed: true, order: 15, lift: 0.13 } : null);
    // labels: class numbers of the larger class regions (all lawns); bed names
    if (V.classes && !V.overlay) { const cells = ws._cells(all), fw = union(...all.map((id) => g0.frameworkUV.get(id))); for (const [cid, full] of g0.regions(cells, (c) => c.cls.id)) for (const poly of intersection(full, fw)) { const a = polyArea(poly); if (a < 9) continue; const l = labelPoint(poly); if (l[2] < 0.9) continue; const q = m.xy(l[0], l[1]); labels.push({ cls: 'cnum', text: cid, x: q[0], y: q[1], w: a, r: l[2] }); } }
    if (V.beds && step !== 'conditions') for (const b of beds) { let big = null; for (const p of toMP(b.geometry)) if (!big || polyArea(p) > polyArea(big)) big = p; const l = labelPoint(big); labels.push({ cls: 'bname' + (zonesOn ? ' ov' : ''), text: step === 'beds' && !zonesOn ? `${b.name} · ${this.fmt(b.areaM2, b.areaM2 < 10 ? 1 : 0)} m²` : b.name, x: l[0], y: l[1], w: zonesOn ? b.areaM2 * 0.05 : 1e6 + b.areaM2 }); }
    labels.sort((a, b) => b.w - a.w);
    for (const l of this.labels) l.e.remove();
    this.labels = labels.map((l) => { const e = this.h('div', { class: 'lab dz ' + l.cls }, l.text); this.labelHost.append(e); return { e, pos: [l.x, l.y, sc.zAt(l.x, l.y) + 0.3], text: l.text, cls: l.cls, r: l.r || 0 }; });
    this.idLabels = null; sc.requestRender();
  }

  // every frame: grid by zoom, label positions, the editing canvas
  afterRender() {
    const sc = this.scene, z = sc.camera.zoom, V = this.vis(); if (this.S.step === 'compose') this.compose.afterRender(); if (this.S.step === 'overview') this.overview.afterRender();
    for (const k of ['grid', 'ovGrid']) { const o = sc.dLines.get(k); if (o && o.o.visible !== (z >= GRID_ZOOM)) { o.o.visible = z >= GRID_ZOOM; sc.requestRender(); } }
    const placed = [], ui = this.app.dataset.ui !== '0'; this.app.dataset.zoom = z >= GRID_ZOOM ? 'near' : z >= 4.2 ? 'mid' : 'far';
    for (const l of this.labels) { const p = sc.project(...l.pos), num = l.cls === 'cnum', w = l.text.length * (num ? 7.4 : 6.2) + 10, r = [p[0] - w / 2, p[1] - 8, p[0] + w / 2, p[1] + 8];
      // semantic zoom: a class number is shown only where its region is large enough on screen to carry it
      const big = !num || (z >= LABEL_ZOOM && l.r * z >= 9);
      const ok = ui && big && p[0] > 4 && p[1] > 4 && p[0] < sc.w - 4 && p[1] < sc.h - 4 && !placed.some((q) => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]));
      l.e.style.display = ok ? '' : 'none'; if (ok) { placed.push(r); l.e.style.left = p[0] + 'px'; l.e.style.top = p[1] + 'px'; } }
    const wantIds = ui && V.grid && (V.classes || V.overlay) && z >= ID_ZOOM, host = this.idHost; host.style.display = wantIds ? '' : 'none';
    if (wantIds) { const g = this.ws.grid, a = sc.groundAt(0, 0), b = sc.groundAt(sc.w, sc.h), c = sc.groundAt(sc.w, 0), d = sc.groundAt(0, sc.h), out = [];
      if (a && b && c && d) { const xs = [a.x, b.x, c.x, d.x], ys = [a.y, b.y, c.y, d.y], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (const cell of g.list) { const s = cell.centre; if (s[0] < x0 || s[0] > x1 || s[1] < y0 || s[1] > y1 || cell.areaM2 < 0.5) continue; out.push(cell); if (out.length > 260) break; } }
      host.replaceChildren(...(out.length <= 260 ? out.map((cell) => { const p = sc.project(cell.centre[0], cell.centre[1], sc.zAt(cell.centre[0], cell.centre[1])); return this.h('div', { class: 'lab dz cid', style: `left:${p[0]}px;top:${p[1] + 13}px` }, cell.id.slice(2)); }) : [])); }
    this.drawEdit();
  }

  // ---------------------------------------------------------------- the editing canvas (screen space, above the model)
  S2(x, y) { const p = this.scene.project(x, y, this.scene.zAt(x, y) + 0.1); return [p[0], p[1]]; }
  _path(g, mp) { g.beginPath(); for (const poly of mp) for (const r of poly) { r.forEach((q, i) => { const p = this.S2(q[0], q[1]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); } }
  _hatch(g, col) { const k = '_h' + col; if (!this[k]) { const p = document.createElement('canvas'); p.width = p.height = 8; const pg = p.getContext('2d'); pg.strokeStyle = col; pg.lineWidth = 1.1; pg.beginPath(); pg.moveTo(-2, 10); pg.lineTo(10, -2); pg.moveTo(-6, 6); pg.lineTo(6, -6); pg.moveTo(2, 14); pg.lineTo(14, 2); pg.stroke(); this[k] = g.createPattern(p, 'repeat'); } return this[k]; }
  drawEdit() {
    const cv = this.editCanvas, sc = this.scene, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(sc.w * dpr) || cv.height !== Math.round(sc.h * dpr)) { cv.width = Math.round(sc.w * dpr); cv.height = Math.round(sc.h * dpr); }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, sc.w, sc.h); if (this.S.view === 'section' || this.app.dataset.ui === '0') { this._tag(null); return; }
    const tool = this.activeTool(), D = this.draft, P = this.proposal, step = this.S.step, mode = this.mode;
    const GREY = 'rgba(120,124,116,.75)', RED = 'rgba(212,87,59,.9)';
    const lost = (mp) => { this._path(g, mp); g.fillStyle = this._hatch(g, GREY); g.fill('evenodd'); g.setLineDash([4, 3]); g.strokeStyle = '#8A8E86'; g.lineWidth = 1; g.stroke(); g.setLineDash([]); };
    const clash = (mp) => { this._path(g, mp); g.fillStyle = 'rgba(212,87,59,.22)'; g.fill('evenodd'); g.fillStyle = this._hatch(g, RED); g.fill('evenodd'); g.strokeStyle = '#D4573B'; g.lineWidth = 1.4; g.stroke(); };
    // a proposal waiting for a decision: what is kept, what the lawn edge cuts off, where it meets another bed
    if (P && step === 'beds') {
      if (P.clipped) lost(P.clipped.geometry);
      const shown = P.results && P.op !== 'erase' ? P.results.map((r) => r.geometry) : [P.geometry];
      for (const mp of shown) { this._path(g, mp); g.fillStyle = 'rgba(150,180,128,.42)'; g.fill('evenodd'); g.strokeStyle = BED.line; g.lineWidth = 1.8; g.stroke(); }
      for (const c of P.conflicts) clash(c.geometry);
    }
    // a proposal from the command bar (in this phase: only a labelled test fixture): existing dashed, proposed outlined, what is added hatched green, what is removed hatched red
    const AP = this.chat && this.chat.proposal; if (AP && AP.delta && step !== 'site') { const G = AP.delta.geometry;
      if (G.existing.length) { this._path(g, G.existing); g.setLineDash([5, 3]); g.strokeStyle = '#6F746B'; g.lineWidth = 1.3; g.stroke(); g.setLineDash([]); }
      if (G.removed.length) clash(G.removed);
      if (G.proposed.length) { this._path(g, G.proposed); g.fillStyle = 'rgba(150,180,128,.30)'; g.fill('evenodd'); g.strokeStyle = BED.line; g.lineWidth = 1.9; g.stroke(); }
      if (G.added.length) { this._path(g, G.added); g.fillStyle = this._hatch(g, 'rgba(63,90,53,.7)'); g.fill('evenodd'); }
      for (const mp of G.records) { this._path(g, mp); g.fillStyle = 'rgba(212,87,59,.10)'; g.fill('evenodd'); g.fillStyle = this._hatch(g, 'rgba(154,67,48,.55)'); g.fill('evenodd'); g.strokeStyle = '#9A4330'; g.lineWidth = 1.5; g.stroke(); } }
    // condition area: drawn outline and the cells a preview would change
    if (step === 'conditions') {
      const f = this.form, pv = f.preview;
      if (pv && pv.ok && pv.draft.geometry) { this._path(g, toMP(pv.draft.geometry)); g.fillStyle = 'rgba(212,87,59,.10)'; g.fill('evenodd'); g.fillStyle = this._hatch(g, 'rgba(154,67,48,.55)'); g.fill('evenodd'); g.strokeStyle = '#9A4330'; g.lineWidth = 1.5; g.stroke(); }
      else if (f.where === 'draw' && f.geometry) { this._path(g, toMP(f.geometry)); g.setLineDash([5, 3]); g.strokeStyle = '#9A4330'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]); }
      for (const p of this.ws.scenario.points) { const q = this.S2(p.x, p.y); g.beginPath(); g.moveTo(q[0], q[1] - 6); g.lineTo(q[0] + 5, q[1]); g.lineTo(q[0], q[1] + 6); g.lineTo(q[0] - 5, q[1]); g.closePath(); g.fillStyle = p.appliedAs ? '#9A4330' : '#fff'; g.fill(); g.strokeStyle = '#9A4330'; g.lineWidth = 1.4; g.stroke(); }
    }
    // corners of the active bed: only while its boundary is being edited
    if (step === 'beds' && mode === 'edit' && !P) { const H = this.handles(); if (H) { if (this.vdrag) { this._path(g, this.vdrag.mp); g.strokeStyle = this.vdrag.bad ? '#D4573B' : BED.line; g.lineWidth = 1.6; g.setLineDash(this.vdrag.bad ? [4, 3] : []); g.stroke(); g.setLineDash([]); }
      for (const q of H.mids) { g.beginPath(); g.arc(q.s[0], q.s[1], 2.6, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#8DA381'; g.lineWidth = 1; g.stroke(); }
      for (const v of H.verts) { g.beginPath(); g.rect(v.s[0] - 3.5, v.s[1] - 3.5, 7, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = BED.sel; g.lineWidth = 1.4; g.stroke(); } } }
    if (!this.drawing()) { this._tag(null); return; }
    const cur = this.cursor, cutting = mode === 'cut' || tool === 'erase', col = cutting ? '#B8442B' : tool === 'area' ? '#9A4330' : BED.line, soft = cutting ? 'rgba(212,87,59,.22)' : tool === 'area' ? 'rgba(212,87,59,.12)' : 'rgba(150,180,128,.42)';
    const L = D && D.live;
    // live geometry of the shape so far: the valid part filled, the part that would be cut off hatched, a meeting with another bed in red
    if (L) { if (L.out && L.out.length) lost(L.out); if (L.keep && L.keep.length) { this._path(g, L.keep); g.fillStyle = soft; g.fill('evenodd'); } for (const c of L.conf || []) clash(c.geometry); }
    if ((tool === 'polygon' || tool === 'area') && D && D.pts.length) {
      const s = D.pts.map((q) => this.S2(q[0], q[1])), c = cur ? this.S2(cur[0], cur[1]) : null;
      g.beginPath(); s.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); if (c) g.lineTo(c[0], c[1]); if (s.length > 1 && !L) { g.fillStyle = soft; g.fill(); } g.strokeStyle = D.bad ? '#D4573B' : col; g.lineWidth = 1.6; g.stroke();
      if (c && s.length > 1) { g.setLineDash([3, 3]); g.beginPath(); g.moveTo(c[0], c[1]); g.lineTo(s[0][0], s[0][1]); g.strokeStyle = col; g.lineWidth = 1; g.stroke(); g.setLineDash([]); }
      s.forEach((p, i) => { g.beginPath(); if (i === 0) g.arc(p[0], p[1], D.closeable ? 6.5 : 4.5, 0, 7); else g.rect(p[0] - 3, p[1] - 3, 6, 6); g.fillStyle = i === 0 && D.closeable ? col : '#fff'; g.fill(); g.strokeStyle = col; g.lineWidth = 1.4; g.stroke(); });
    }
    if (tool === 'freehand' && D && D.pts.length > 1) { g.beginPath(); D.pts.forEach((q, i) => { const p = this.S2(q[0], q[1]); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); if (!L) { g.fillStyle = soft; g.fill(); } g.strokeStyle = col; g.lineWidth = 1.6; g.stroke(); const a = this.S2(...D.pts[0]), b = this.S2(...D.pts[D.pts.length - 1]); g.setLineDash([3, 3]); g.beginPath(); g.moveTo(b[0], b[1]); g.lineTo(a[0], a[1]); g.lineWidth = 1; g.stroke(); g.setLineDash([]); }
    if ((tool === 'brush' || tool === 'erase') && D && D.mp && D.mp.length) { if (D.out && D.out.length) { this._path(g, D.out); g.fillStyle = this._hatch(g, 'rgba(120,124,116,.6)'); g.fill('evenodd'); } this._path(g, D.keep || D.mp); g.fillStyle = soft; g.fill('evenodd'); g.strokeStyle = col; g.lineWidth = 1.2; g.stroke(); }
    if (tool === 'split' && D && D.pts.length === 2) { const a = this.S2(...D.pts[0]), b = this.S2(...D.pts[1]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.strokeStyle = '#D4573B'; g.lineWidth = 1.6; g.setLineDash([6, 3]); g.stroke(); g.setLineDash([]); }
    if (cur && (tool === 'brush' || tool === 'erase')) { g.beginPath(); for (let i = 0; i <= 40; i++) { const t = (i / 40) * 2 * Math.PI, p = this.S2(cur[0] + Math.cos(t) * this.brushR, cur[1] + Math.sin(t) * this.brushR); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.strokeStyle = col; g.lineWidth = 1.2; g.stroke(); }
    if (cur && this.snapHit) { const p = this.S2(cur[0], cur[1]); g.beginPath(); g.arc(p[0], p[1], 7, 0, 7); g.strokeStyle = '#D4573B'; g.lineWidth = 1.2; g.stroke(); }
    this._tag(cur ? this._tagText(tool, D) : null, cur);
  }
  // the figure that travels with the pointer: area so far, what falls off, what it meets
  _tagText(tool, D) {
    const f = (v) => this.fmt(v, v < 10 ? 1 : 0);
    if (!D) return tool === 'brush' || tool === 'erase' ? null : null;
    if (tool === 'split' && D.pts.length === 2) { const l = Math.hypot(D.pts[1][0] - D.pts[0][0], D.pts[1][1] - D.pts[0][1]); return l > 0.2 ? { text: `${this.fmt(l, 1)} m` } : null; }
    if (tool === 'brush' || tool === 'erase') { if (!D.keep && !D.mp) return null; const a = areaMP(D.keep || D.mp), o = D.out ? areaMP(D.out) : 0; return tool === 'erase' ? null : { text: a < 0.05 && o > 0.05 ? 'off the lawn' : `${f(a)} m²`, sub: a >= 0.05 && o > 0.3 ? `${f(o)} m² off the lawn` : null, bad: a < 0.05 && o > 0.05 }; }
    const L = D.live; if (!L) { if ((tool === 'polygon' || tool === 'area') && D.pts.length && this.cursor) { const l = D.pts[D.pts.length - 1], d = Math.hypot(this.cursor[0] - l[0], this.cursor[1] - l[1]); return d > 0.2 ? { text: `${this.fmt(d, 1)} m` } : null; } return null; }
    if (this.mode === 'cut') return { text: L.areaM2 > 0.05 ? `− ${f(L.areaM2)} m²` : 'outside the bed', bad: L.areaM2 <= 0.05 };
    const conf = (L.conf || []).length ? `meets ${L.conf.map((c) => c.name).join(', ')}` : null;
    if (L.areaM2 < 0.05) return { text: L.lockedM2 > 0.05 ? 'outside the working area' : L.outM2 > 0.05 ? 'off the lawn' : null, bad: true };
    return { text: `${tool === 'area' ? '' : this.mode === 'add' ? '+ ' : ''}${f(L.areaM2)} m²`, sub: [L.outM2 > 0.3 ? `${f(L.outM2)} m² off the lawn` : null, conf].filter(Boolean).join(' · ') || null, bad: false };
  }
  _tag(t, cur) { const e = this.tagEl; if (!t || !t.text || !cur) { e.hidden = true; return; } const p = this.S2(cur[0], cur[1]); e.hidden = false; e.className = t.bad ? 'bad' : ''; e.replaceChildren(this.h('b', {}, t.text), t.sub ? this.h('span', {}, t.sub) : ''); e.dataset.text = t.text + (t.sub ? ' · ' + t.sub : ''); const x = Math.min(this.scene.w - 150, p[0] + 16), y = Math.max(8, p[1] - 30); e.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; }
  // valid part, lost part and meetings of the shape drawn so far (throttled; the same clipping as the commit will use)
  _live(force) {
    const D = this.draft, tool = this.activeTool(); if (!D || !D.pts || !(tool === 'freehand' || tool === 'polygon' || tool === 'area')) return;
    const now = performance.now(); if (!force && D.lt && now - D.lt < 70) return; D.lt = now;
    const pts = tool === 'freehand' ? D.pts : this.cursor && !D.closeable ? [...D.pts, this.cursor] : D.pts; if (pts.length < 3) { D.live = null; return; }
    try {
      const ws = this.ws, raw = union([[closeRing(pts)]]), tgt = this.targetBed();
      if (this.mode === 'cut' && tgt) { const k = intersection(raw, toMP(tgt.geometry)); D.live = { keep: k, out: null, conf: [], areaM2: areaMP(k), outM2: 0 }; return; }
      const lock = tool === 'area' ? null : ws.workAreaIds(), fw = ws.tools.frameworkMP(lock || 'all'), keep = intersection(raw, fw), out = difference(raw, fw), bb = bboxMP(keep), conf = [];
      if (tool !== 'area' && keep.length) for (const b of ws.beds) { if (tgt && b.bedId === tgt.bedId) continue; const bm = toMP(b.geometry); if (!bboxHit(bb, bboxMP(bm))) continue; const x = intersection(keep, bm); if (areaMP(x) > 1e-4) conf.push({ bedId: b.bedId, name: b.name, geometry: x }); }
      D.live = { keep, out, conf, areaM2: areaMP(keep), outM2: areaMP(out), lockedM2: lock ? areaMP(intersection(out, ws.tools.frameworkMP('all'))) : 0 };
    } catch { D.live = null; }
  }

  // ---------------------------------------------------------------- pointer: tools take the left button; right drag and wheel stay with the camera
  _dom() {
    const h = this.h, app = this.app, stage = app.querySelector('#stage');
    this.stage = stage; this.canvas = app.querySelector('#c3d');
    this.editCanvas = h('canvas', { id: 'draw', 'aria-hidden': 'true' }); this.tagEl = h('div', { id: 'ctag', hidden: true, 'aria-hidden': 'true' }); stage.append(this.editCanvas, this.tagEl);
    this.labelHost = app.querySelector('#labels'); this.idHost = h('div', { id: 'cellIds' }); this.labelHost.append(this.idHost);
    this.flow = h('nav', { id: 'flow', 'aria-label': 'Project stages' }); this.modes = h('div', { id: 'modes', hidden: true }); this.panel = h('aside', { id: 'work', 'aria-label': 'Tools', hidden: true }); this.inspectEl = h('aside', { id: 'dinspect', 'aria-label': 'Inspector', hidden: true }); this.propbar = h('div', { id: 'propbar', role: 'alertdialog', 'aria-label': 'Decision needed', hidden: true }); this.hintEl = h('div', { id: 'hint', role: 'status', hidden: true });
    this.topEl = h('div', { id: 'sitetop', hidden: true });      // R3.1 corrective: the one top bar of every stage, here for 01 and 02
    const title = app.querySelector('#title'); if (title) title.after(this.topEl, this.flow, this.modes); else app.append(this.topEl, this.flow, this.modes);      // focus order: brand, stages, modes, then the view controls
    this.leftcol = h('div', { id: 'leftcol', hidden: true }); this.ltree = h('aside', { id: 'ltree', 'aria-label': 'Layers', hidden: true }); this.bedbar = h('div', { id: 'bedbar', role: 'toolbar', 'aria-label': 'Bed tools', hidden: true }); this.leftcol.append(this.ltree, this.panel);
    app.append(this.leftcol, this.bedbar, this.inspectEl, this.propbar, this.hintEl);
    // the tools panel grows when a form opens: an automatic fit is kept valid (a view the user set by hand is left alone)
    let rt = 0; new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => this.keepFit(), 160); }).observe(this.panel);
  }
  _bind() {
    const st = this.stage, on = (t, f) => st.addEventListener(t, f, true);
    // TOUCH (src/site/touch.js): two fingers became a pinch. What the first finger had begun is withdrawn: a freehand or brush
    // stroke, a split line, a corner being moved. The corners of a polygon already placed stay (only the press that began the pinch
    // is dropped, so it adds no corner); the reader goes on placing them after zooming.
    addEventListener('pi:gesturestart', () => { const d = this.drag; if (!d) return; this.drag = null;
      if (d.kind !== 'polygon' && d.kind !== 'area') { this.vdrag = null; this.cancelDraft(); }
      this.refresh(); this.cam.flush(); });
    on('pointerdown', (e) => this._down(e)); on('pointermove', (e) => this._move(e)); on('pointerup', (e) => this._up(e)); on('pointercancel', (e) => { if (this.drag) { try { this.canvas.releasePointerCapture(e.pointerId); } catch { /* not captured */ } this.cancelDraft(); this.refresh(); this.cam.flush(); } });
    on('dblclick', (e) => { if (e.target !== this.canvas) return; const t = this.activeTool(); if (this.drawing() && (t === 'polygon' || t === 'area')) { e.stopPropagation(); e.preventDefault(); this.closePolygon(); } });
    this.canvas.addEventListener('pointerleave', () => { if (!this.drag) { this.cursor = null; this.drawEdit(); } });
    this.canvas.addEventListener('contextmenu', (e) => { if (this.S.step === 'beds' && this.mode === 'edit') { const H = this.handles(), p = this._px(e), v = H && this._nearest(H.verts, p, 8)[0]; if (v) { e.preventDefault(); e.stopPropagation(); this.deleteVertex(v); } } }, true);
  }
  _px(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  _nearest(list, p, r) { let best = null, bd = r; for (const q of list) { const d = Math.hypot(q.s[0] - p[0], q.s[1] - p[1]); if (d <= bd) { bd = d; best = q; } } return [best, bd]; }
  _world(e) { const p = this._px(e), g = this.scene.groundAt(p[0], p[1]); return g ? [g.x, g.y] : null; }
  _capture(e) { e.stopPropagation(); e.preventDefault(); try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ } }
  _down(e) {
    if (navTouch(e)) return;      // the view's pointer (a pinch, or a finger while the Pencil draws): the camera takes it
    if (e.button !== 0 || e.target !== this.canvas || this.S.view === 'section') return;
    if (this.proposal) { e.stopPropagation(); e.preventDefault(); this.hint('Decide about the shape in the bar first, or press Esc to cancel it.', 'warn'); return; }      // the canvas does not take new shapes while a decision is open
    if (this.aiPending() && (this.drawing() || this.activeTool() === 'edit')) { e.stopPropagation(); e.preventDefault(); this.hint('Apply or discard the proposal in the bar below first.', 'warn'); return; }
    const tool = this.activeTool(), p = this._px(e);
    if (tool === 'edit') {                       // corners of the active bed take the press; everything else goes to the camera and the app
      const H = this.handles(); if (!H) return;
      const [v0, dv] = this._nearest(H.verts, p, 8), [m0, dm] = this._nearest(H.mids, p, 7), mid = m0 && (!v0 || dm < dv) ? m0 : null, v = mid ? null : v0; if (!v && !mid) return;
      this._capture(e); const mp = toMP(this.bed().geometry); let at = v; if (mid) { mp[mid.pi][mid.ri].splice(mid.i + 1, 0, [mid.x, mid.y]); at = { pi: mid.pi, ri: mid.ri, i: mid.i + 1 }; }
      this.vdrag = { mp, ...at, moved: !!mid, bad: false }; this.drag = { kind: 'vertex' }; this.drawEdit(); return;
    }
    if (!this.drawing()) return;
    this._capture(e); const w = this._world(e); this.drag = { kind: tool, x: p[0], y: p[1], moved: false }; if (!w) return;
    if (this.msg) { this.msg = null; renderHint(this); }
    if (tool === 'freehand') this.draft = { pts: [w] };
    else if (tool === 'brush' || tool === 'erase') { this.draft = { mp: [[disc(w, this.brushR)]], last: w, n: 1 }; this._brushClip(); }
    else if (tool === 'split') this.draft = { pts: [w, w] };
    this.cursor = w; this.drawEdit();
  }
  _move(e) {
    if (!this.drag && navTouch(e)) return;
    if (e.target !== this.canvas && !this.drag) return; const tool = this.activeTool();
    if (!this.drag && !this.drawing()) return;
    const p = this._px(e); let w = this._world(e); if (!w) return;
    if (this.drag) { e.stopPropagation(); if (Math.hypot(p[0] - (this.drag.x ?? p[0]), p[1] - (this.drag.y ?? p[1])) > 4) this.drag.moved = true; }
    if (this.drag && this.drag.kind === 'vertex') { const d = this.vdrag, ring = d.mp[d.pi][d.ri], q = this.snap ? this._snap(w, p, d) : w; ring[d.i] = q; if (d.i === 0) ring[ring.length - 1] = [q[0], q[1]]; d.moved = true; d.bad = ringSelfIntersections(ring).length > 0; this.cursor = q; this._raf(); return; }
    if (tool === 'polygon' || tool === 'area') { w = this.snap ? this._snap(w, p) : w; const D = this.draft; if (D && D.pts.length) { const f = this.S2(...D.pts[0]); D.closeable = D.pts.length >= 3 && Math.hypot(f[0] - p[0], f[1] - p[1]) <= 10; if (D.closeable) w = D.pts[0]; D.bad = D.pts.length >= 3 && ringSelfIntersections(closeRing([...D.pts, w])).length > 0 && !D.closeable; } }
    else this.snapHit = false;
    this.cursor = w;
    if (this.drag && this.draft) {
      const D = this.draft;
      if (tool === 'freehand') { const l = D.pts[D.pts.length - 1]; if (Math.hypot(w[0] - l[0], w[1] - l[1]) > 0.03) D.pts.push(w); }
      else if (tool === 'brush' || tool === 'erase') { if (Math.hypot(w[0] - D.last[0], w[1] - D.last[1]) >= Math.max(0.04, this.brushR / 6)) { try { D.mp = union(D.mp, [[capsule(D.last, w, this.brushR)]]); } catch { /* a failed union of one dab is skipped; the next dab covers it */ } D.last = w; D.n++; this._brushClip(); } }
      else if (tool === 'split') D.pts[1] = w;
    }
    this._live(); this._raf();
  }
  _raf() { if (this._rq) return; this._rq = requestAnimationFrame(() => { this._rq = 0; this.drawEdit(); }); }
  // while painting: the part of the stroke on the lawn (kept) and the part off it (hatched, not painted)
  _brushClip(force) { const D = this.draft; if (this.activeTool() !== 'brush' || this.mode === 'cut') { D.keep = null; D.out = null; return; } const now = performance.now(); if (!force && D.t && now - D.t < 70) return; D.t = now; try { const fw = this.ws.tools.frameworkMP(this.ws.workAreaIds() || 'all'); D.keep = intersection(D.mp, fw); D.out = difference(D.mp, fw); } catch { D.keep = null; D.out = null; } }
  _up(e) {
    const d = this.drag; if (!d) return; this.drag = null; e.stopPropagation(); try { this.canvas.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    const tool = d.kind, w = this._world(e), p = this._px(e);
    if (tool === 'vertex') { const v = this.vdrag; this.vdrag = null; if (v.moved && !v.bad) this.propose({ type: 'editBed', bedId: this.selBed, geometry: fromMP(v.mp), extentIds: 'all', method: 'edit corners' }); else if (v.bad) { this.hint('That would make the outline cross itself. The corner was put back.', 'warn'); this.refresh(); } else this.drawEdit(); this.cam.flush(); return; }
    if (tool === 'polygon' || tool === 'area') { if (d.moved || !w) return; const D = this.draft || (this.draft = { pts: [] }); if (D.closeable) { this.closePolygon(); return; } const q = this.snap ? this._snap(w, p) : w, l = D.pts[D.pts.length - 1]; if (l) { const a = this.S2(...l); if (Math.hypot(a[0] - p[0], a[1] - p[1]) < 4) return; } if (D.bad) { this.hint('That corner would make the outline cross itself.', 'warn'); return; } D.pts.push(q); this._live(true); this.drawEdit(); if (D.pts.length === 1) renderPanel(this); return; }
    const D = this.draft; this.draft = null; if (!D) { this.cam.flush(); return; }
    if (tool === 'freehand') { const ring = d.moved ? freehandRing(D.pts, { toleranceM: this.tolM, smooth: 4 }) : null; if (!ring) { this.hint('Press and draw around the area; release to close the outline.'); this.refresh(); this.cam.flush(); return; } this.shapeDone({ ring: ring.slice(0, -1), resolveSelfIntersections: true, method: 'freehand' }, { raw: D.pts }); return; }
    if (tool === 'brush') { this.shapeDone({ geometry: fromMP(D.mp), method: 'brush' }, { brush: true }); return; }
    if (tool === 'erase') { const b = this.bed(); if (!b) { this.refresh(); return; } this.propose({ type: 'erase', geometry: fromMP(D.mp), bedIds: [b.bedId], method: 'erase' }); return; }      // the eraser only ever touches the active bed
    if (tool === 'split') { if (!this.bed()) { this.refresh(); return; } if (!d.moved) { this.drawEdit(); return; } this.propose({ type: 'split', bedId: this.selBed, line: D.pts }); }
  }
  closePolygon() {
    const D = this.draft, tool = this.activeTool(); if (!D || D.pts.length < 3) { this.hint('An outline needs at least three corners.', 'warn'); return; }
    if (ringSelfIntersections(closeRing(D.pts)).length) { this.hint('The outline crosses itself. Remove the last corner (Backspace) or cancel (Esc).', 'warn'); return; }
    const pts = D.pts.slice(); this.draft = null;
    if (tool === 'area') { this.area = nextArea(this.area, 'CLOSED'); this.form.geometry = { type: 'Polygon', coordinates: [closeRing(pts)] }; this.form.where = 'draw'; this.previewCondition(); this.cam.flush(); return; }
    this.shapeDone({ ring: pts, method: 'polygon' });
  }
  cancelDraft() { this.draft = null; this.drag = null; this.vdrag = null; this.snapHit = false; if (this.tagEl) this.tagEl.hidden = true; }
  // share of what a self-crossing outline encloses that the even-odd rule leaves out (an estimate on a 160 px raster, used only to decide whether to ask)
  _crossLoss(pts) {
    if (!pts || pts.length < 4 || !ringSelfIntersections(closeRing(pts)).length) return 0; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of pts) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    const n = 160, k = (n - 4) / Math.max(x1 - x0, y1 - y0, 1e-6), count = (rule) => { const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.beginPath(); pts.forEach((q, i) => { const x = 2 + (q[0] - x0) * k, y = 2 + (q[1] - y0) * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); g.fill(rule); const d = g.getImageData(0, 0, n, n).data; let s = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) s++; return s; };
    const nz = count('nonzero'), eo = count('evenodd'); return nz ? Math.max(0, 1 - eo / nz) : 0;
  }
  // A finished shape. Ordinary drawing makes a new bed. It changes an existing bed only in the modes that name that bed: add, cut,
  // and a brush stroke that continues the bed this same brush session began.
  shapeDone(o, { brush = false, raw = null } = {}) {
    const mode = this.mode, tgt = this.targetBed();
    if (mode === 'cut' && tgt) return this.propose({ ...o, type: 'difference', bedId: tgt.bedId }, { brush });
    if ((mode === 'add' || (mode === 'draw' && brush && this.session)) && tgt) return this.propose({ ...o, type: 'union', bedId: tgt.bedId }, { brush });
    return this.propose({ ...o, type: 'createBed' }, { brush, crossLoss: raw ? this._crossLoss(raw) : 0 });
  }
  // preview, then by the commit policy (state.js): write at once, ask, or write nothing and say why
  propose(op, { brush = false, crossLoss = 0 } = {}) {
    if (this.proposal) { this.hint('Decide about the shape in the bar first, or press Esc to cancel it.', 'warn'); return null; }      // one decision at a time: nothing else changes the design meanwhile
    if (this.aiPending()) { this.hint('Apply or discard the proposal in the bar below first.', 'warn'); return null; }
    let P; try { P = this.ws.tools.preview(op); } catch (e) { this.hint(e.message, 'warn'); this.refresh(); this.cam.flush(); return null; }
    const d = decide(P, { selfCrossLoss: crossLoss, brush }); P.decision = d; P.crossLoss = crossLoss; this.lastDecision = { op: P.op, ...d, areaM2: P.areaM2, lossShare: P.lossShare || 0 };
    if (d.action === 'reject') { this.ws.tools.cancel(P.id); this.hint(this._why(P), 'warn', P.lockedOut ? { label: 'Lift the limit', run: () => this.liftLimit() } : null); this.refresh(); this.cam.flush(); return P; }
    if (d.action === 'confirm') { this.proposal = P; this.msg = null; this.refresh(); return P; }
    this.commit(P, 'reject'); return P;
  }
  _why(P) {
    const e = P.errors[0], draw = this.mode === 'draw';
    if (e.code === 'SELF_INTERSECTION') return 'That would make the outline cross itself. Nothing was changed.';
    if (e.code === 'OUTSIDE_FRAMEWORK') return P.inputAreaM2 >= 0.01 ? 'Nothing to plant there: the shape lies on paving or outside the lawns. Nothing was changed. Draw on a lawn.' : 'The shape has no area. Nothing was changed.';
    if (e.code === 'OUTSIDE_WORK_AREA') return `That lawn is outside the working area (${this.ws.describeIds(this.ws.workAreaIds())}). Nothing was ${draw ? 'drawn' : 'changed'}.`;
    return e.message + (e.code === 'NOTHING_ERASED' ? '' : '');
  }
  commit(P, conflict = 'reject') {
    let r = null; const before = this.mode, wasNew = !P.target;
    try { this._quiet = true; r = this.ws.tools.commit(P.id, { conflict }); } catch (e) { this._quiet = false; this.proposal = null; this.hint(e.message, 'warn'); this.applyAll(); this.cam.flush(); return null; }
    this._quiet = false; this.proposal = null;
    const id = r.changed.length ? (r.changed.includes(P.target) ? P.target : r.changed[r.changed.length - 1]) : null; if (id) { this.selBed = id; this.overlayBed = id; } if (this.selBed && !this.bed()) this.selBed = null;
    const b = this.bed(), brush = this.shape === 'brush' && (before === 'draw' || before === 'add' || before === 'cut');
    if (before === 'draw' && brush && b) this.session = { bedId: b.bedId, strokes: ((this.session && this.session.strokes) || 0) + 1 };
    this.mode = nextBedMode(before, b ? 'COMMITTED' : 'BED_GONE', { hasBed: !!b, continuous: brush || before === 'erase' || before === 'edit' });
    // one line: what exists now, and what was trimmed
    const m2 = (v) => this.fmt(v, v < 10 ? 1 : 0), cut = P.clipped && P.clipped.areaM2 > 0.05 ? `${m2(P.clipped.areaM2)} m² off the lawn was left out` : null, cross = (P.warnings || []).some((w) => w.code === 'SELF_INTERSECTION_RESOLVED') ? 'the outline crossed itself: doubly enclosed parts were left open' : null;
    const what = !b ? (r.removed.length ? 'The bed was removed.' : 'Done.') : wasNew && P.op !== 'split' ? `${b.name} · ${m2(b.areaM2)} m² drawn` : P.op === 'union' ? `${b.name} · now ${m2(b.areaM2)} m² (+${m2(Math.max(0, P.deltaM2 || 0))})` : P.op === 'difference' || P.op === 'erase' ? `${b.name} · now ${m2(b.areaM2)} m²` : P.op === 'split' ? `Split in ${r.changed.length}: ${r.beds.map((k) => `${k.name} ${m2(k.areaM2)} m²`).join(', ')}` : `${b.name} · ${m2(b.areaM2)} m²`;
    this.hint([what, cut, cross].filter(Boolean).join(' · '), cut || cross ? 'note' : 'info', { label: 'Undo', run: () => this.undo() });
    this.applyAll(); this.cam.flush(); return r;
  }
  cancelProposal(redraw) { if (this.proposal) this.ws.tools.cancel(this.proposal.id); this.proposal = null; this.msg = null; this.refresh(); this.cam.flush(); if (redraw) this.hint('Cancelled. Draw the shape again.'); }
  // R3.1: a bed picked by hand is brought into the part of the drawing that no panel covers
  selectBed(id, o = {}) { const prev = this.selBed; this._selectBed(id); if (this.selBed && this.selBed !== prev && o.fit !== false && !this.drawing() && this.S.view !== 'section' && (this.S.step === 'beds' || this.S.step === 'conditions')) this.cam.fit({ kind: 'bed', bedId: this.selBed }); }
  _selectBed(id) { if (this.proposal) return; this.cancelDraft(); if (id !== this.selBed) { this.zoneClass = null; this.insp.allZones = false; } this.selBed = id && this.bed(id) ? id : null; if (this.selBed) this.overlayBed = this.selBed; this.session = null; this.mode = this.selBed ? 'bed' : 'idle'; this.vdrag = null; this.refresh(); }
  undo() { const l = this.ws.undo(); this.hint(l ? `Undone: ${l}.` : 'Nothing to undo.', 'info', l ? { label: 'Redo', run: () => this.redo() } : null); if (!l) this.refresh(); }
  redo() { const l = this.ws.redo(); this.hint(l ? `Redone: ${l}.` : 'Nothing to redo.'); if (!l) this.refresh(); }
  removeBed(id = this.selBed) { const b = this.bed(id); if (!b) return; this.ws.tools.remove(b.bedId); this.hint(`${b.name} deleted.`, 'info', { label: 'Undo', run: () => this.undo() }); }
  // "Use whole area": the selected lawns as one bed, or the next lawn that is clicked
  useWhole() { if (this.S.sel.length) { this.mode = 'idle'; this.propose({ type: 'wholePiece', extentIds: this.S.sel.slice(), method: 'whole lawn', name: null }); return; } this.go('WHOLE'); }

  // corners of the active bed in screen space (only when they can be told apart)
  handles() {
    const b = this.bed(); if (!b) return null; const mp = this.vdrag ? this.vdrag.mp : toMP(b.geometry), n = vertexCount(mp); if (n > 260) return { verts: [], mids: [], tooMany: n };
    const verts = [], mids = []; let hidden = 0;
    mp.forEach((poly, pi) => poly.forEach((r, ri) => { let last = null; for (let i = 0; i < r.length - 1; i++) { const s = this.S2(r[i][0], r[i][1]); if (!this.vdrag && last && Math.hypot(s[0] - last[0], s[1] - last[1]) < 11) { hidden++; continue; } last = s; verts.push({ pi, ri, i, x: r[i][0], y: r[i][1], s }); const b2 = r[i + 1], t = this.S2(b2[0], b2[1]); if (Math.hypot(t[0] - s[0], t[1] - s[1]) > 34) mids.push({ pi, ri, i, x: (r[i][0] + b2[0]) / 2, y: (r[i][1] + b2[1]) / 2, s: [(s[0] + t[0]) / 2, (s[1] + t[1]) / 2] }); } }));
    return { verts, mids, hidden };      // corners closer than 11 px to the one before are not offered: zoom in to reach them
  }
  deleteVertex(v) { const mp = toMP(this.bed().geometry), r = mp[v.pi][v.ri]; if (r.length - 1 <= 3) { this.hint('An outline needs at least three corners.', 'warn'); return; } r.splice(v.i, 1); if (v.i === 0) r[r.length - 1] = [r[0][0], r[0][1]]; this.propose({ type: 'editBed', bedId: this.selBed, geometry: fromMP(mp), extentIds: 'all', method: 'remove corner' }); }
  // snap a world point to a nearby corner or edge of the lawns and of the beds (within 9 px)
  _snap(w, p, skip) {
    const cand = [], edges = [], take = (mp) => mp.forEach((poly) => poly.forEach((r) => { for (let i = 0; i < r.length - 1; i++) { cand.push(r[i]); edges.push([r[i], r[i + 1]]); } }));
    for (const id of this.allIds()) take(toMP(this.model.byId.get(id).geometry)); for (const b of this.ws.beds) if (!(skip && b.bedId === this.selBed)) take(toMP(b.geometry));
    let best = null, bd = 9;
    for (const q of cand) { const s = this.S2(q[0], q[1]), d = Math.hypot(s[0] - p[0], s[1] - p[1]); if (d < bd) { bd = d; best = [q[0], q[1]]; } }
    if (!best) { bd = 7; for (const [a, b] of edges) { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; if (!l) continue; const t = Math.max(0, Math.min(1, ((w[0] - a[0]) * dx + (w[1] - a[1]) * dy) / l)), q = [a[0] + t * dx, a[1] + t * dy], s = this.S2(q[0], q[1]), d = Math.hypot(s[0] - p[0], s[1] - p[1]); if (d < bd) { bd = d; best = q; } } }
    this.snapHit = !!best; return best || w;
  }

  // a click that the camera did not use (called by the app before its own selection logic). true = handled here
  click(hit, px = null, py = null) {
    const step = this.S.step; if (step === 'mix') return this.mix.pick(hit); if (step === 'compose') return this.compose.pick(hit); if (step === 'overview') return this.overview.pick(hit, px, py);
    if (step === 'site' || !hit || hit.kind !== 'ground') return false;
    if (this.proposal) return true;
    const b = this.ws.bedAt(hit.x, hit.y);
    if (step === 'beds') {
      if (this.mode === 'whole') { const c = this.model.aCand.at(hit.x, hit.y); if (!c) { this.hint('Click a lawn of the plantable area.', 'warn'); return true; } this.propose({ type: 'wholePiece', extentIds: this.ws.lawnIds([c.id]), method: 'whole lawn' }); return true; }
      if (b) { if (b.bedId !== this.selBed || this.mode === 'idle') this.selectBed(b.bedId); return true; }
      if (this.selBed && this.mode !== 'edit') { this.selectBed(null); return !this.model.aCand.at(hit.x, hit.y); }      // a click beside the bed lets it go; on a lawn it also picks that lawn as the focus
      return false;
    }
    return false;
  }
  // double-click: a bed opens for editing, a lawn becomes the focus and is brought into view
  dblclick(hit) {
    if (!hit || this.drawing() || this.proposal) return false; const g = hit.kind === 'ground' ? hit : hit.ground; if (!g) return false;
    if (this.S.step === 'beds') { const b = this.ws.bedAt(g.x, g.y); if (b) { this.selectBed(b.bedId); this.go('EDIT'); return true; } }
    const c = this.model.aCand.at(g.x, g.y); if (!c) return false;
    const ids = this.ws.lawnIds([c.id]); if (!ids.every((i) => this.S.sel.includes(i))) this.S.sel = ids; this.S.inspect = null; this.applyAll(); this.cam.fit({ kind: 'ids', ids: this.S.sel.slice() }); return true;
  }
  key(e) {
    const t = e.target, typing = t && t.matches && t.matches('input, select, textarea, [contenteditable]');
    if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z') && !typing) { e.preventDefault(); if (this.busy() && !this.proposal && !this.aiPending()) { this.cancelDraft(); this.refresh(); return true; } if (e.shiftKey) this.redo(); else this.undo(); return true; }
    if ((e.metaKey || e.ctrlKey) && (e.key === 'y' || e.key === 'Y') && !typing) { e.preventDefault(); this.redo(); return true; }
    if (e.metaKey || e.ctrlKey || e.altKey) return false;
    const step = this.S.step, tool = this.activeTool();
    if (e.key === 'Escape') {
      if (typing) { t.blur(); return true; }
      if (this.proposal) { this.cancelProposal(); return true; }
      if (this.draft || this.drag) { this.cancelDraft(); this.hint('Cancelled.'); this.refresh(); this.cam.flush(); return true; }
      if (this.areaDraw) { this.area = nextArea(this.area, 'ESC'); this.form.where = 'focus'; this.refresh(); return true; }
      if (this.aiPending()) { this.aiDiscard(); return true; }
      if (step === 'conditions' && (this.fieldRef || this.classFocus)) { this.fieldRef = null; this.classFocus = null; this.refresh(); return true; }
      if (step === 'beds' && this.zoneClass) { this.zoneClass = null; this.refresh(); return true; }
      if (step === 'beds' && this.mode !== 'idle') { this.go('ESC'); if (this.mode === 'idle') this.selBed = null, this.refresh(); return true; }
      return false;
    }
    if (typing) return false;                                                                       // while a text field has the focus no drawing shortcut fires
    if (e.key === '/') { e.preventDefault(); this.focusAi(); return true; }
    if (e.key === 'Enter') { if ((tool === 'polygon' || tool === 'area') && this.draft) { this.closePolygon(); return true; } if (this.proposal && !this.proposal.conflicts.length) { this.commit(this.proposal); return true; } if (step === 'beds' && ['edit', 'add', 'cut', 'erase', 'split'].includes(this.mode)) { this.go('DONE'); return true; } if (step === 'beds' && this.mode === 'draw' && this.session) { this.go('DONE'); return true; } return false; }
    if (e.key === 'Backspace' || e.key === 'Delete') { if ((tool === 'polygon' || tool === 'area') && this.draft && this.draft.pts.length) { this.draft.pts.pop(); this.draft.closeable = false; this.draft.bad = false; this._live(true); this.drawEdit(); return true; } if (step === 'beds' && (this.mode === 'bed' || this.mode === 'edit') && this.selBed && !this.proposal) { this.removeBed(); return true; } return false; }
    if (step === 'beds' && !this.proposal && !this.aiPending()) {
      const k = e.key.toUpperCase(), hit = SHAPE_TOOLS.find((x) => x[2] === k);
      if (hit) { if (this.mode === 'add' || this.mode === 'cut') this.setShape(hit[0]); else this.go('DRAW', { shape: hit[0] }); return true; }
      if (k === 'W') { this.useWhole(); return true; } if (k === 'V') { this.go('ESC'); return true; }
      if (this.bed()) { const ev = { E: 'EDIT', A: 'ADD', C: 'CUT', X: 'SPLIT' }[k]; if (ev) { this.go(ev); return true; } }
      if (e.key === '[' || e.key === ']') { this.brushR = Math.max(0.25, Math.min(4, Math.round((this.brushR + (e.key === ']' ? 0.25 : -0.25)) * 4) / 4)); this.refresh(); return true; }
    }
    return false;
  }

  // ---------------------------------------------------------------- conditions: form -> preview -> apply; scenario; fields
  whereIds() { const w = this.form.where; return w === 'site' || !this.S.sel.length ? this.allIds() : this.S.sel.slice(); }
  conditionDraft() { const f = this.form, d = { values: { ...f.values }, evidence: { kind: f.kind, date: f.date, method: f.method, observedPeriod: f.period } }; if (f.where === 'draw') d.geometry = f.geometry; else d.extentIds = this.whereIds(); return d; }
  previewCondition() { const f = this.form; if (f.where === 'draw' && !f.geometry) { f.preview = { ok: false, errors: [{ message: 'Draw the area first.' }] }; } else f.preview = this.ws.previewRecord(this.conditionDraft()); this.cond.entry = this.cond.entry === 'import' ? 'import' : 'fill'; this.panelHidden = false; this.refresh(); return f.preview; }
  applyCondition(ack = false) {
    const f = this.form, before = this.ws.getClassLegend('all'), n0 = before.classCount, axes0 = this.ws.rule.axes.map((x) => ({ ...x }));
    try { const rec = this.ws.applyRecord(f.preview, { acknowledgeConflicts: ack }); f.preview = null; f.values = {}; f.geometry = null; if (f.where === 'draw') f.where = 'focus'; const after = this.ws.getClassLegend('all'), joined = after.axes.filter((x) => !before.axes.some((y) => y.field === x.field));
      // a scheme that follows what is known gains an axis with the first value of a condition: said at once, with the way to keep the classes as they were
      if (joined.length) this.hint(`${rec.id} applied to ${rec.cells} cells. ${joined.map((x) => x.label).join(', ')} now ${joined.length === 1 ? 'takes' : 'take'} part in the classes: ${n0} → ${after.classCount} on the site.`, 'note', { label: 'Keep the earlier classes', run: () => this.setRuleAxes(axes0) });
      else this.hint(`${rec.id} applied to ${rec.cells} cells · ${n0} → ${after.classCount} classes on the site`, 'info', { label: 'Undo', run: () => this.undo() }); } catch (e) { this.hint(e.message, 'warn'); }
    this.applyAll();
  }
  startAreaDraw() { this.cond.entry = 'fill'; this.form.where = 'draw'; this.form.geometry = null; this.form.preview = null; this.area = nextArea(this.area, 'START'); this.draft = null; if (this.S.view !== 'plan') this.toPlan(); else this.refresh(); }
  setScenario(id) { this.form.preview = null; this.ws.setScenario(id); this.hint(id === 'vancouver-demo' ? 'Demo scenario on: assumed regional values, not a measurement of these lawns. They are uniform, so they add no difference between places.' : 'Back to observed data: soil is unknown again.', id === 'vancouver-demo' ? 'note' : 'info'); }
  // a change of the classification is a step that can be undone (the rule, the scheme and the class numbers come back together)
  setScheme(id) { if (id === this.ws.scheme) return; const n = this.ws.undoStack.length; try { this.ws.checkpoint(`classification: ${SCHEMES[id] ? SCHEMES[id].label : id}`, { withRule: true }); this.ws.setScheme(id); this.hint(`Classes now: ${schemeTitle(this.ws)}.`, 'info', { label: 'Undo', run: () => this.undo() }); } catch (e) { this.ws.undoStack.length = n; this.hint(e.message, 'warn'); this.refresh(); } }
  setRuleAxes(axes) { const n = this.ws.undoStack.length, k = this.ws.ruleVersion; try { this.ws.checkpoint('classification rule', { withRule: true }); this.ws.setRule({ axes }); if (this.ws.ruleVersion === k) this.ws.undoStack.length = n; else this.hint(`Classes now: ${schemeTitle(this.ws)}.`, 'info', { label: 'Undo', run: () => this.undo() }); } catch (e) { this.ws.undoStack.length = n; this.hint(e.message, 'warn'); this.refresh(); } }
  defineField() {
    const F = this.fieldForm; try { const f = this.ws.defineField({ label: F.label, type: F.type, unit: F.unit, values: F.values, min: F.min, max: F.max, description: F.description, temporalContext: F.temporalContext }); this.fieldForm = { label: '', type: 'category', unit: '', values: '', min: '', max: '', description: '', temporalContext: '', error: null }; this.cond.entry = 'fill'; this.refresh(); this.hint(`Field “${f.label}” defined. It holds no value yet: state one for an area under Fill in.`, 'info', { label: 'Undo', run: () => this.undo() }); }
    catch (e) { F.error = e.message; this.refresh(); }
  }

  // ---------------------------------------------------------------- the command bar (aibar.js). Typing, suggesting and keeping are local: nothing is sent.
  focusAi() { const t = this.ai.input; if (!t || this.ai.el.hidden) return; t.focus(); const i = t.value.indexOf('…'); if (i >= 0) t.setSelectionRange(i, i + 1); else t.setSelectionRange(t.value.length, t.value.length); }
  _draft() { return this.ai.drafts[this.S.step] || { text: '', target: null }; }      // Composition has no command bar and keeps no draft
  aiTyped(text) { if (this.S.step === 'mix') return this.mix.typed(text); const d = this._draft(), has = !!text.trim(); d.text = text; if (has && !d.target) d.target = this.aiTarget(); if (!has) d.target = null; this.ai.note = null; this.chat.typed(has); renderAiBar(this); }
  aiSuggest(s) {
    if (s.kind === 'dismiss') { this.fieldRef = null; this.ai.note = 'Left unknown. Nothing was written.'; this.ai.noteKind = 'info'; this.refresh(); return; }
    const d = this._draft(), cur = d.text.trim(); d.text = !cur || cur === this.ai.lastSuggestion ? s.draft : d.text.replace(/\s*$/, '') + '\n' + s.draft; this.ai.lastSuggestion = d.text.trim();
    if (!d.target) d.target = this.aiTarget(); this.ai.note = null; this.chat.typed(true); renderAiBar(this); this.focusAi();
  }
  aiManual(m) {
    if (m.id === 'openSpatial') return this.setStage('spatial'); if (m.id === 'manualInput') return this.openTool('fill'); if (m.id === 'manualField') return this.openTool('fill', { fieldId: m.fieldId });
    if (m.id === 'useScope') return this.useAsScope({ classId: this.zoneClass || null, bedId: this.selBed || null });
    if (m.id === 'draw') return this.go('DRAW'); if (m.id === 'useWhole') return this.useWhole(); if (m.id === 'editBed') return this.go('EDIT'); if (m.id === 'offsetBed' && this.bed()) return this.propose({ type: 'buffer', bedId: this.selBed, distanceM: m.distanceM });
  }
  aiRemoveChip(c) { if (c.kind === 'scope') this.clearSelection(); else if (c.kind === 'field') this.pickField(null); else if (c.kind === 'bed') this.selectBed(null); else if (this.S.step === 'conditions') this.pickClass(null); else this.pickZone(null); }
  aiRetarget() { const d = this._draft(); d.target = d.text.trim() ? this.aiTarget() : null; renderAiBar(this); }
  aiClear() { const d = this._draft(); d.text = ''; d.target = null; this.ai.note = null; this.chat.typed(false); renderAiBar(this); }
  aiKeep() { const d = this._draft(), t = d.text.trim(); if (!t) return; this.chat.note('draft', t, { target: targetLabel(d.target || this.aiTarget()) }); d.text = ''; d.target = null; this.chat.typed(false); this.ai.note = 'Kept in the session notes. Nothing was sent.'; this.ai.noteKind = 'info'; renderAiBar(this); }
  // Enter or Send. While AI is not enabled this is refused here, before the session or the provider is reached.
  async aiSend() {
    if (this.S.step === 'mix') return this.mix.send();
    const d = this._draft(), text = d.text.trim(); if (!text || this.chat.busy) return null;
    if (!this.provider.live) { this.ai.note = 'Not sent: AI is not enabled. Your draft stays here.'; this.ai.noteKind = 'warn'; renderAiBar(this); return null; }
    if (d.target && !sameTarget(d.target, this.aiTarget())) { this.ai.note = 'Say first what this draft is about: keep its subject selected, or use the current selection.'; this.ai.noteKind = 'warn'; renderAiBar(this); return null; }
    this.ai.note = null; let p = null;
    try { const run = this.chat.send(text); renderAiBar(this); p = await run; d.text = ''; d.target = null; } catch (e) { this.ai.note = e.message; this.ai.noteKind = 'warn'; }
    this.refresh(); return p;
  }
  aiApply(o) { try { const r = this.chat.apply(o); if (r.beds.length && this.S.step === 'beds' && this.bed(r.beds[0])) this.selBed = r.beds[0], this.mode = 'bed'; this.ai.note = null; this.hint(`Applied: ${r.summary}`, 'info', { label: 'Undo', run: () => this.undo() }); } catch (e) { this.ai.note = e.message; this.ai.noteKind = 'warn'; } this.applyAll(); this.cam.flush(); }
  aiDiscard() { this.chat.discard(); this.ai.note = null; this.refresh(); this.cam.flush(); }
  _aiChanged() { if (this.ai.el) { renderAiBar(this); this.drawEdit(); } }

  // ---------------------------------------------------------------- examples and files
  // A deterministic example made by the same bed engine as a hand drawing: planting bands about 2 m wide along both long edges of one
  // lawn, the middle left as lawn. It is a sample to edit, not a design by anyone, and no language model is involved.
  exampleLawn() { const sel = this.S.sel.find((i) => i.startsWith('cp.')); if (sel) return sel; const sc = this.scene, g = sc.groundAt(sc.w / 2, sc.h / 2), c = g && this.model.aCand.at(g.x, g.y); return c ? c.id : (this.model.byId.get('cp.mm.04') ? 'cp.mm.04' : this.model.candidates[0].id); }
  loadExample() {
    const id = this.exampleLawn(), lawn = this.ws.lawnOf(id), P = this.ws.tools.preview({ type: 'edgeBand', frameworkId: id, sides: 'both', widthM: 2, waveAmplitudeM: 0.5, waveLengthM: 16, name: `Sample bands · ${lawn ? lawn.name : id}`, demo: true, method: 'sample: edge bands (deterministic)' });
    if (this.proposal) this.cancelProposal(); this.mode = this.bed() ? 'bed' : 'idle';
    if (P.errors.length) { this.hint(P.errors[0].message, 'warn'); this.refresh(); return null; }
    if (P.conflicts.length) { this.proposal = P; P.decision = { action: 'confirm', why: 'overlap' }; this.refresh(); return P; }
    const r = this.commit(P, 'reject'); if (r) this.hint(`Sample loaded on ${lawn ? lawn.name : id}: two bands about 2 m wide, the middle left as lawn. Made by the geometry tools, not by AI. Edit it like any bed.`, 'note', { label: 'Undo', run: () => this.undo() }); return P;
  }
  loadSample() { return this.loadExample(); }
  // BED PRESETS (R3.1 corrective): editable shapes on a real lawn of this site, made by the bed engine. Every coordinate comes
  // from the outline of that lawn (its long axis, its width); the engine cuts the shape to the plantable area like any drawing.
  bedPreset(kind) {
    if (kind === 'bands') return this.loadExample();
    const id = this.exampleLawn(), c = this.model.byId.get(id), lawn = this.ws.lawnOf(id); if (!c || !c.geometry) { this.hint('No lawn is in view to place a preset on.', 'warn'); return null; }
    const ring = (c.geometry.type === 'Polygon' ? c.geometry.coordinates : c.geometry.coordinates[0])[0]; let A = 0, cx = 0, cy = 0, far = [0, ring[0], ring[0]];
    for (let i = 0; i < ring.length - 1; i++) { const [x0, y0] = ring[i], [x1, y1] = ring[i + 1], k = x0 * y1 - x1 * y0; A += k; cx += (x0 + x1) * k; cy += (y0 + y1) * k; for (let j = i + 1; j < ring.length - 1; j++) { const d = Math.hypot(ring[j][0] - x0, ring[j][1] - y0); if (d > far[0]) far = [d, ring[i], ring[j]]; } }
    A /= 2; cx /= 6 * A; cy /= 6 * A; const L = far[0], W = Math.abs(A) / (L || 1), ux = (far[2][0] - far[1][0]) / (L || 1), uy = (far[2][1] - far[1][1]) / (L || 1), vx = -uy, vy = ux;
    const blob = (t, off, a, b, ph) => { const r = []; for (let i = 0; i <= 40; i++) { const th = (i % 40) / 40 * 6.2832, k = 1 + 0.13 * Math.sin(3 * th + ph) + 0.06 * Math.sin(5 * th + 2 * ph), du = Math.cos(th) * a * k + t, dv = Math.sin(th) * b * k + off; r.push([Math.round((cx + ux * du + vx * dv) * 1000) / 1000, Math.round((cy + uy * du + vy * dv) * 1000) / 1000]); } r[40] = r[0].slice(); return [r]; };
    const a0 = Math.max(2, Math.min(L * 0.2, 9)), b0 = Math.max(1, Math.min(W * 0.3, 3.4));
    const geometry = kind === 'cluster' ? { type: 'MultiPolygon', coordinates: [blob(-L * 0.27, W * 0.1, a0 * 0.6, b0 * 0.85, 0.4), blob(0, -W * 0.08, a0 * 0.75, b0, 1.7), blob(L * 0.27, W * 0.09, a0 * 0.55, b0 * 0.8, 3.1)] } : { type: 'Polygon', coordinates: blob(0, 0, a0, b0, 0.9) };
    const name = `${kind === 'cluster' ? 'Cluster' : 'Island'} · ${lawn ? lawn.name : id}`, P = this.ws.tools.preview({ type: 'createBed', geometry, name, method: 'preset: ' + kind + ' (deterministic)', extentIds: [id] });
    if (this.proposal) this.cancelProposal(); this.mode = this.bed() ? 'bed' : 'idle';
    if (P.errors.length) { this.hint(P.errors[0].message, 'warn'); this.refresh(); return null; }
    if (P.conflicts.length) { this.proposal = P; P.decision = { action: 'confirm', why: 'overlap' }; this.refresh(); return P; }
    const r = this.commit(P, 'reject'); if (r) this.hint(`${name} added on the real lawn: ${kind === 'cluster' ? 'three islands, one bed' : 'one free-form island'}. Edit it like any bed.`, 'note', { label: 'Undo', run: () => this.undo() }); return P;
  }
  // IMPORT SHAPE with a preview: the file is read and checked (coordinate system, closed rings, inside the plantable area); what
  // can be added is drawn dashed and listed; only "Add" writes beds, and only new ones. The project is never replaced.
  shapeImport(text, name, crs) {
    this.presetOpen = false; const r = readBedsGeoJson(text, this.model, { crs });
    if (r.needsCrs) { this.shapeImp = { state: 'crs', text, name, crsOptions: CRS_OPTIONS }; this.refresh(); return r; }
    if (!r.ok) { this.shapeImp = { state: 'error', name, message: `Not imported: ${r.errors.slice(0, 3).map((e) => (e.line ? e.line + ': ' : '') + e.message).join('; ')}` }; this.refresh(); return r; }
    const items = r.shapes.map((sh, i) => { const nm = sh.name || `${name.replace(/\.[^.]+$/, '')} ${i + 1}`, P = this.ws.tools.preview({ type: 'createBed', geometry: sh.geometry, name: nm, method: 'import: ' + name, extentIds: 'all' }), ok = !P.errors.length && !P.conflicts.length && !P.empty;
      return { ok, source: sh.geometry, name: nm, areaM2: P.areaM2 || 0, clipped: !!P.clipped, mp: ok ? P.geometry : null, why: P.errors.length ? P.errors[0].message : P.conflicts.length ? 'overlaps a bed of this design' : 'outside the plantable area' }; });
    this.shapeImp = { state: 'preview', name, items }; this._shapeLines(); this.refresh(); return r;
  }
  _shapeLines() { const I = this.shapeImp, rings = []; if (I && I.items) for (const x of I.items) if (x.ok && x.mp) for (const poly of x.mp) for (const rg of poly) rings.push(rg); this.scene.designLines('shapeimp', rings.length ? { rings, color: '#B4532A', width: 2, dashed: true, order: 40 } : null); }
  shapeImportAdd() { const I = this.shapeImp; if (!I || I.state !== 'preview') return; let n = 0; this._quiet = true; for (const x of I.items) { if (!x.ok) continue; const P = this.ws.tools.preview({ type: 'createBed', geometry: x.source, name: x.name, method: 'import: ' + I.name, extentIds: 'all' }); if (P.errors.length || P.conflicts.length) continue; this.ws.tools.commit(P.id); n++; } this._quiet = false; this.project.note('spatial', `${n} bed${n === 1 ? '' : 's'} imported from ${I.name}`); this.shapeImportEnd(); this.hint(`${n} bed${n === 1 ? '' : 's'} added from ${I.name}. The other beds are unchanged.`, 'info', { label: 'Undo', run: () => this.undo() }); this.applyAll(); }
  shapeImportEnd() { this.shapeImp = null; this.scene.designLines('shapeimp', null); this.refresh(); }
  // USE AS DESIGN SCOPE: the real selection of Spatial Design (all beds, one bed, a class across beds, one zone) goes to 03 as
  // a scope of the mix session: ids, class identity and area travel with it, not a label.
  useAsScope({ classId = null, bedId = null } = {}) {
    const mix = this.mix; if (!mix.ready || !mix.s) { this.hint('The plant knowledge is still loading. Try again in a moment.', 'warn'); return null; }
    const s = mix.s; s.refresh(); const Z = s.out.zones; let scope;
    if (classId) { const zs = Z.filter((z) => z.classId === classId && (!bedId || z.bedId === bedId)); if (!zs.length) { this.hint('This class holds no ground inside a bed any more. Choose another, or use the beds.', 'warn'); return null; } scope = bedId ? { kind: 'zone', zoneId: zs[0].zoneId } : { kind: 'classGroup', classKey: zs[0].classKey, bedIds: [...new Set(zs.map((z) => z.bedId))] }; }
    else if (bedId) scope = { kind: 'bed', bedId }; else { if (!s.out.beds.length) { this.hint('Draw a bed first: a planting design needs ground to refer to.', 'warn'); return null; } scope = { kind: 'allBeds' }; }
    mix.useScope(scope); this.project.note('spatial', `Design scope chosen: ${scope.kind === 'allBeds' ? 'all beds' : scope.kind === 'bed' ? 'one bed' : scope.kind === 'zone' ? `class ${classId} in one bed` : `class ${classId} across beds`}`); this.setStage('mix'); return scope;
  }
  async loadDemo() { try { const r = await fetch('docs/phase-02-1/demo/main-mall-demo-context.json'); if (!r.ok) throw new Error('the demo file is not on this server (' + r.status + ')'); this.importContextText(await r.text(), 'Demo design loaded: a hypothetical layout with assumed soil values, to show the whole path. Nothing in it is a UBC design or a measurement.'); } catch (e) { this.hint('The demo design could not be loaded: ' + e.message, 'warn'); this.refresh(); } }
  download(name, text, type = 'application/json') { const a = this.h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
  // the Spatial Design output for the next stage (contract.js): data only
  contractSelection() { const t = this.aiTarget(), z = t.refs.find((r) => r.kind === 'zone'), b = t.refs.find((r) => r.kind === 'bed'), c = t.refs.find((r) => r.kind === 'class'); return z ? { kind: 'zone', zoneId: `${z.bedId}/${z.classKey}` } : b ? { kind: 'bed', bedId: b.id } : c && t.step === 'beds' ? { kind: 'classGroup', classKey: c.classKey } : null; }
  exportContract() { const out = spatialDesignOutput(this.ws, { selection: this.contractSelection() }), text = JSON.stringify(out), v = validateOutput(out); this.lastContract = { bytes: text.length, beds: out.beds.length, zones: out.zones.length, fragments: out.fragments.length, closed: out.closure.allClosed, valid: v.ok }; this.download(`main-mall-spatial-design-output-${out.exportedAt.slice(0, 10)}.json`, text); this.hint(`Spatial Design output written: ${out.beds.length} bed${out.beds.length === 1 ? '' : 's'}, ${out.zones.length} zones, ${out.fragments.length} fragments${v.ok ? '' : ' · it did not pass its own check'}. Data only: no plant is chosen in it.`, v.ok ? 'info' : 'warn'); return out; }
  exportContext() { const ctx = this.ws.getDesignContext(); const text = JSON.stringify(ctx); this.lastExport = { bytes: text.length, beds: ctx.beds.length }; this.download(`main-mall-design-context-${ctx.exportedAt.slice(0, 10)}.json`, text); this.hint(`Design context written: ${ctx.beds.length} bed${ctx.beds.length === 1 ? '' : 's'}, ${ctx.cells.length} cells, ${(text.length / 1e6).toFixed(1)} MB.`); this.refresh(); return ctx; }
  importContextText(text, okText) { try { const r = this.ws.importContext(JSON.parse(text)); this.selBed = null; this.mode = 'idle'; this.hint(okText && !r.warnings.length ? okText : `Design loaded: ${r.beds} bed${r.beds === 1 ? '' : 's'}, ${r.records} condition record${r.records === 1 ? '' : 's'}${r.fields ? `, ${r.fields} field${r.fields === 1 ? '' : 's'}` : ''}.${r.warnings.length ? ' ' + r.warnings.join(' ') : ''}${r.overlayMatchesFile ? '' : ' The overlay was recomputed and differs from the one written in the file.'}`, r.warnings.length ? 'note' : 'info', { label: 'Undo', run: () => this.undo() }); } catch (e) { this.hint('The file was not loaded: ' + (e.message || e), 'warn'); } this.applyAll(); }

  _api() {
    const ui = this, ws = this.ws;
    return {
      apiVersion: DESIGN_API_VERSION, extension: DESIGN_EXTENSION, workspace: ws,
      getCells: (extent, o) => ws.getCells(extent, o), getClassLegend: (extent) => ws.getClassLegend(extent), getBeds: () => ws.getBeds(), getBedOverlay: (id, o) => ws.getBedOverlay(id, o), getOverlaySummary: () => ws.getOverlaySummary(),
      getDesignContext: (o) => ws.getDesignContext(o), queryAt: (x, y) => ws.queryAt(x, y), coverage: (extent) => ws.coverage(extent),
      lawns: () => JSON.parse(JSON.stringify(ws.lawns)), fields: () => ws.listFields(), schemes: SCHEMES, scopeStats: (ids) => ws.scopeStats(ids), previewRule: (spec, extent) => ws.previewRule(spec, extent),
      tools: { schemas: TOOL_SCHEMAS, run: (name, args) => ws.tools.run(name, args) },
      // the reserved model connection: real state, real tools, nothing simulated
      assistant: { status: () => ui.provider.describe(), context: () => assistantContext(ws, ui.assistantUi()), tools: (step) => ui.assistant.list(step || ui.S.step), run: (name, args, o) => ui.assistant.run(name, args, o), apply: (id, o) => { const r = ui.assistant.apply(id, o); return r; }, discard: (id) => ui.assistant.discard(id), runCalls: (calls, o) => ui.assistant.runCalls(calls, o) },
      llm: { connected: false, status: 'AI not enabled', note: 'Phase 02.2: offline setup. No request to any model is made by this page. GP.design.ai holds the provider state, the shared context, the guidance and the proposal session.' },
      // Phase 02.2 · the shared context, the command bar and the proposal session; the Spatial Design output; the Zones view
      phase: 'R3.1', stages: ['intro', 'site', 'spatial', 'mix', 'composition', 'overview'], modes: ['conditions', 'beds', 'zones'], mix: ui.mix.api(), compose: ui.compose.api(), overview: ui.overview.api(), project: ui.project, intro: ui.intro.api(), siteSetup: { object: () => ui.siteObj, select: (k) => { ui.siteObj = k || null; ui.applyAll(); }, tab: (t) => { ui.site.tab = t; ui.refresh(); }, stale: () => ui.site.stale(), setTreeStatus: (id, v) => ui.site.setTreeStatus(id, v), set: (k, key, v) => ui.site.set(k, key, v) }, stage: () => stageOf(ui), setStage: (id) => ui.setStage(id), spatial: { mode: () => ui.spatialMode(), set: (m) => ui.setSpatialMode(m), rawField: () => ui.rawField, pickRawField: (id) => ui.pickRawField(id), pickDerived: (id) => ui.pickDerived(id) },
      context: { target: () => ui.aiTarget(), chips: () => contextChips(ui.aiTarget()), permissions: STEP_PERMISSIONS },
      ai: { status: () => ui.provider.describe(), provider: ui.provider, session: ui.chat, table: AI_TABLE,
        state: () => { const d = ui._draft(), g = guidance(ws, ui.chat.proposal ? ui.chat.proposal.target : d.text.trim() && d.target ? d.target : ui.aiTarget(), { tools: new Set(ui.assistant.list(ui.S.step).map((t) => t.name)), proposal: !!ui.chat.proposal, beds: ws.beds.length });
          return { phase: ui.chat.phase, bar: barState(ui.chat.phase, ui.provider.live), live: ui.provider.live, backend: ui.provider.backend, requests: ui.provider.requests, probes: ui.provider.probes, step: ui.S.step, target: ui.aiTarget().key, draft: d.text, draftTarget: d.target ? d.target.key : null, drafts: Object.fromEntries(Object.entries(ui.ai.drafts).map(([k, v]) => [k, v.text])), question: g.question, suggestions: g.suggestions.map((s) => s.label), manual: g.manual.map((m) => m.id), note: ui.ai.note, proposal: ui.chat.proposal ? ui.chat.describe(ui.chat.proposal) : null, history: ui.chat.history.map((e) => ({ kind: e.kind, text: e.text })), lastError: ui.chat.lastError }; },
        send: () => ui.aiSend(), apply: (o) => ui.aiApply(o), discard: () => ui.aiDiscard(), attachFixture: (name, fn) => { const r = ui.provider.attachFixture(name, fn); ui.refresh(); return r; }, detachFixture: () => { ui.provider.detachFixture(); ui.refresh(); } },
      zones: { on: () => !!ui.S.zones, set: (v) => ui.setZones(v), classFocus: () => ui.zoneClass, pick: (id) => ui.pickZone(id) },
      contract: { schema: SPATIAL_SCHEMA, version: SPATIAL_VERSION, get: (o) => spatialDesignOutput(ws, o), summarize: (out, t) => summarize(out, t), validate: (out) => validateOutput(out) },
      camera: { report: (t) => ui.cam.report(t), safeRect: (a) => ui.cam.safeRect(a), obstacles: () => ui.cam.obstacles(), fit: (t, o) => ui.cam.fit(t, o), focus: () => ui.focus(), backToSite: () => ui.backToSite(), target: () => ui.cam.target, pending: () => ui.cam.pending },
      machine: { table: BED_TABLE, stepCamera: STEP_CAMERA, commitPolicy: COMMIT_POLICY },
      ui: { state: () => ({ step: ui.S.step, view: ui.S.view, mode: ui.mode, shape: ui.shape, tool: ui.activeTool(), drawing: ui.drawing(), busy: ui.busy(), brushR: ui.brushR, selBed: ui.selBed, targetBed: ui.targetBed() ? ui.targetBed().bedId : null, session: ui.session, overlayBed: ui.overlayBed, proposal: ui.proposal ? { ...proposalJSON(ui.proposal), decision: ui.proposal.decision } : null, lastDecision: ui.lastDecision || null, draftPoints: ui.draft && ui.draft.pts ? ui.draft.pts.length : 0, live: ui.draft && ui.draft.live ? { areaM2: ui.draft.live.areaM2, outM2: ui.draft.live.outM2, conflicts: (ui.draft.live.conf || []).map((c) => c.bedId) } : null, tag: ui.tagEl.hidden ? null : ui.tagEl.dataset.text, message: ui.msg ? { text: ui.msg.text, kind: ui.msg.kind, action: ui.msg.action ? ui.msg.action.label : null } : null, vis: ui.vis(), selection: ui.S.sel.slice(), focusLabel: ui.focusLabel(), workArea: ws.workAreaIds(), scheme: ws.scheme, scenario: ws.activeScenarioId, cond: { ...ui.cond }, zones: !!ui.S.zones, zoneClass: ui.zoneClass, classFocus: ui.classFocus, fieldRef: ui.fieldRef, inspector: ui.inspectEl.hidden ? null : { ...ui.insp }, ai: barState(ui.chat.phase, ui.provider.live), area: ui.area, loaded: ui.loadInfo, labels: ui.labels.filter((l) => l.e.style.display !== 'none').map((l) => l.text), preview: ui.form.preview ? { ok: ui.form.preview.ok, cells: ui.form.preview.cells, conflicts: (ui.form.preview.conflicts || []).length } : null, assistant: ui.provider.describe().state }),
        setStep: (s) => ui.setStep(s), go: (ev, o) => ui.go(ev, o), selectBed: (id) => ui.selectBed(id, { fit: false }), set: (o) => { Object.assign(ui, o); ui.refresh(); }, handles: () => ui.handles(), instance: () => ui, hash: () => hash8(JSON.stringify(ws.getBeds())), bbox: (id) => bboxMP(toMP(ui.bed(id).geometry)), area: (mp) => areaMP(mp) },
    };
  }
}
