// Main Mall site model: application shell. One state object, three views of one model.
import { SiteModel, SOIL_FIELDS, SITE_API_VERSION } from './model.js';
import { SiteScene, VIEW_PRESETS } from './scene.js';
import { renderSection, wind } from './sectionview.js';
import { RAMPS, cssRgb, ENV_LAYERS, BASE_LAYERS, SUN_DAYS, SUN_VARIANTS, PROX_TARGETS, THEMES, SCOPES } from './style.js';
import { initDesign } from '../design/ui.js';
import '../lib/select.js';   // one dropdown for every <select> of the product
import './devices.js';       // phones and tablets: the stage menu, sheets and the dock grip (layout itself is in devices.css)
import { restoreAssembly } from '../project/assembly.js';
import { restoreTrees } from '../project/trees.js';
import { loadOwnSite } from '../project/ownsite.js';
import { seedSpace, seedFailed } from '../project/seed.js';
import { releasedPage, storageFor } from '../project/space.js';
import { Schemes, loadSiteSchemes } from '../project/schemes.js';
import { siteOf, axisOf } from '../project/sites.js';
import { legendBox, inspectRows, layerRows, renderSelectionBar } from '../design/panels.js';
import { classesFor, displayLattice, latticeAt, isolines, clipSegments, simplifySegments, classShares, PROXIMITY, LINE_COLOR, NODATA_FILL } from './analysis.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v); } for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k)); return e; };
const fmt = (v, d = 1) => (v === null || v === undefined || Number.isNaN(v) ? '—' : Number(v).toFixed(d));
const Q = new URLSearchParams(location.search);
const BASE_DEFAULT = { buildings: true, hardscape: true, softscape: true, existingTrees: true, fixedElements: true, candidatePlantable: true, contours: true, sections: false, labels: true };
const INSET = () => (innerWidth < 760 ? { l: 14, r: 14, t: 96, b: 70 } : { l: 40, r: 40, t: 74, b: 78 });

const app = $('#app');
const S = {                       // the whole view state; data never lives here
  view: 'axo', base: { ...BASE_DEFAULT }, env: {}, solo: null, day: 'summer-solstice', variant: 'seasonal', target: 'path',
  trees: 'veil', sel: [], inspect: null, cut: null, cutPreset: 'cross-4', ve: 1, layersOpen: false,
  planNorth: false,                // plan camera: false = mall aligned (default), true = grid north up. Camera only.
  focus: 'planting',               // display emphasis without analysis: 'planting' | 'site'
  scope: 'plantable',              // where analysis layers are drawn: 'site' | 'plantable' | 'selected'. Display mask only.
  step: 'site',                    // Phase 02 workflow: 'site' | 'conditions' | 'beds' | 'overlay'. The design itself lives in the design workspace, not here.
  dl: {},                          // design display layers switched by hand: { classes, grid, beds, overlay }; empty = as the step shows them
  zones: false,                    // Beds: read the beds by the environmental classes inside them (Planting Zones, the derived overlay)
  viewUser: false,                 // the user chose the view by hand inside the design steps: a step change then leaves it alone
};
// ?nav=sections keeps the Phase 01 bar (S3 / S4 / S5 chips, piece-by-piece selection) as a reference navigation. The default bar selects physical lawns.
const legacyNav = Q.get('nav') === 'sections';
let model, scene, sectionApi = null, cams = {}, design = null;

// ---------------------------------------------------------------- start
async function main() {
  // RELEASE 1.0 · the UBC Main Mall Example (example/, <html data-space="mainmall">): the finished checkpoint becomes the base of
  // its own project space before anything reads it. Like the Tool, a visit without a stage in the address opens at the Intro.
  const seeded = await seedSpace(Q);
  // site data versions: 1.1 (default) corrects the plantable framework; 1.0 is the Phase 01 record. ?data=1.0 opens the older one, a path opens any other folder.
  // the site of this page's project (sites.js): Main Mall for the Tool and its Example, another site for a project space of its own
  // a site the designer imported (ownsite.js) is read from this browser and registered before the page asks which site it is on
  const own = await loadOwnSite(Q);
  const SITE = siteOf(Q), DATA = SITE.dataVersions || {};
  // a scheme asked for before this start (Design Review · Schemes) becomes the working design now, before anything reads the storage
  try { const SC = new Schemes(storageFor(Q), { siteId: SITE.id }); if (SC.pending) { if (SC.pending.startsWith('site.')) await loadSiteSchemes(SITE); SC.applyPending(); } } catch (e) { console.warn('scheme', e); }
  model = own && own.model ? own.model : await SiteModel.load(DATA[Q.get('data')] || Q.get('data') || SITE.data); model.siteInfo = SITE;
  if (own && own.missing) model.ownSiteMissing = own.record;      // the project names an imported site this browser no longer holds: said in 01 and at start, never replaced silently
  model.assemblyState = await restoreAssembly(model, Q);      // R3.2: a terrain the project assembled from an input drawing is in the model before anything is drawn or analysed
  await restoreTrees(model, Q);                               // the existing trees this project removes are out of the model, and the sun analysis is the one without them, before anything is drawn or analysed
  if (Q.get('ui') === '0') app.dataset.ui = '0';
  scene = new SiteScene($('#c3d'), model, { noMotion: Q.get('motion') === '0', preserve: Q.has('preserve') });
  { const pre = model.sectionPresets(); if (model.doc.site.defaultCut) S.cutPreset = model.doc.site.defaultCut; S.cut = (pre.find((p) => p.id === S.cutPreset) || pre[0]).cut; if (!pre.some((p) => p.id === S.cutPreset)) S.cutPreset = pre[0].id; }
  design = initDesign({ model, scene, S, app, h, fmt, Q, legacyNav, applyAll: () => applyAll(), setView: (v) => setView(v), fit: () => fit(), homeCamera: (v) => homeCamera(v), siteRefit: () => siteRefit(), planAz: () => planAz(), axoAz: () => AXO_AZ(), writeUrl: () => writeUrl() });
  buildChrome(); readUrl();
  if (!Q.has('base') && design.project.started && design.project.d.layers.base) for (const k of Object.keys(S.base)) if (k in design.project.d.layers.base) S.base[k] = !!design.project.d.layers.base[k];      // R3.1: the layer visibility of the project, unless the address states one
  scene.onRender = afterRender;
  // a new window size: an automatic fit is fitted again into what the panels now leave free; a view the user set by hand is left alone
  new ResizeObserver(() => { if (measureTop()) requestAnimationFrame(() => siteRefit()); }).observe($('#sitetop')); measureTop();
  new ResizeObserver(() => { scene.resize(); if (S.step === 'compose') { design.compose.resized(); drawSection(); return; } if (S.step === 'overview') { design.overview.resized(); return; } if (S.step !== 'site' && S.view !== 'section') design.relayout(); else { if (S.step === 'site' && design.site && design.site.autoMin()) design.refresh(); if (!scene._userMoved && !Q.has('zoom')) scene.setCamera(homeCamera()); } drawSection(); }).observe($('#stage'));
  bindPointer(); bindKeys();
  applyAll(true);
  if (Q.get('step') === 'compose' || Q.get('step') === 'overview') design.setStep(Q.get('step'));      // R3.1: a reload inside 04 or 05 comes back to that stage (the design is read from what was saved)
  window.GP = { apiVersion: SITE_API_VERSION, site: model, view: viewApi(), design: design.api };
  scene.renderNow(); app.dataset.ready = '1';
  if (seeded.state === 'failed') seedFailed(seeded);
}

// plan azimuth that lays the mall horizontally, Agricultural Road on the left (as on the official site map)
const mallAz = () => (model.doc.georef.mallAxis.bearingGridDeg - 90 + 360) % 360, planAz = () => (S.planNorth ? 0 : mallAz());
// the 3D viewing direction: the one the site model states (a courtyard is looked into from its open side), else the preset
const AXO_AZ = () => model.doc.site.view?.axoAzDeg ?? VIEW_PRESETS.axo.az;
function homeCamera(view = S.view) {
  // in the design steps "home" is the plantable framework, fitted into the part of the window the floating panels leave free
  if (design && design.cam && S.step !== 'site' && view !== 'section') { const c = design.cam.cameraFor({ kind: 'site' }, view === 'plan' ? { az: planAz(), el: 90 } : { az: AXO_AZ(), el: VIEW_PRESETS.axo.el }); if (c) return c; }
  if (view === 'section') return scene.frame(scene.sitePoints().filter((q) => q[2] < scene.z0 + 6), mallAz(), 90, innerWidth < 760 ? { l: 10, r: 10, t: 92, b: 8 } : { l: 30, r: 30, t: 62, b: 14 });
  if (S.step === 'site' && design && design.cam) { const c = siteCamera(view); if (c) return c; }
  const left = 40;
  if (view === 'axo') return scene.frame(scene.sitePoints(), AXO_AZ(), VIEW_PRESETS.axo.el, INSET());
  // plan sheet: the drawing on the left, a column on the right for the legends (the site is height-limited, so this costs no scale)
  return scene.frame(scene.sitePoints().filter((q) => q[2] < scene.z0 + 6), S.planNorth ? 0 : mallAz(), 90, innerWidth < 900 ? INSET() : { l: left, r: 292, t: innerHeight < 640 ? 74 : 92, b: innerHeight < 640 ? 66 : 84 });
}
// SITE SETUP FRAMING. The whole site model (every object, whatever layer is shown: the frame does not jump while the model assembles)
// is fitted into the part of the canvas the stage leaves free, measured on screen now: below the top bar, between the Layers column
// and the right panel (Inspector or Display). A right panel that is only a title strip (the Inspector minimised) is a band at the
// top instead of a column, when that shows the model larger. The model gets the same air on all four sides, so its projected
// bounds are centred in that area. The canvas keeps the whole window, so picking is untouched. When the panels leave too narrow a
// gap the largest free rectangle among them is used (src/design/camera.js).
const EXPLODE_EL = 30;
function siteRects() {
  const cr = $('#c3d').getBoundingClientRect(), W = scene.w, H = scene.h;
  const box = (e) => { if (!e || e.closest('[hidden]')) return null; const st = getComputedStyle(e); if (st.display === 'none' || st.visibility === 'hidden') return null; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2 ? [r.left - cr.left, r.top - cr.top, r.right - cr.left, r.bottom - cr.top] : null; };
  let y0 = 0; for (const e of [$('#sitetop'), $('#views'), $('#tools'), ...document.querySelectorAll('.wbar')]) { const b = box(e); if (b && b[1] < H * 0.3) y0 = Math.max(y0, b[3]); }      // the top bar and its tool row
  // PHONES (assets/device.js): the Layers column folded to its title is a chip, not a column; a panel that rises from the bottom
  // edge is a sheet, and the model takes the band above it; the smallest useful area is a phone's, not a desktop window's
  const phone = /^phone/.test(document.documentElement.dataset.dev || ''), L0 = box($('#leftcol'));
  const L = phone && L0 && L0[3] - L0[1] < 64 ? null : L0, R = box($('#layers')) || box($('#siteinsp')), x0 = L && L[2] < W * 0.5 ? L[2] : 0, out = [];
  const ok = (r) => r[2] - r[0] >= (phone ? Math.min(200, W * 0.5) : Math.max(320, W * 0.36)) && r[3] - r[1] >= (phone ? 150 : 240);
  if (phone && R && R[1] > H * 0.45 && R[2] - R[0] >= W * 0.6) { const band = [0, Math.max(y0, L0 ? L0[3] : 0), W, R[1]]; out.push(ok(band) ? band : [0, y0, W, R[1]]); }      // the Layers column open down to the sheet: the band from the bar
  else if (!R || (R[0] <= W * 0.5 && R[2] - R[0] < W * 0.6)) out.push([x0, y0, W, H]);
  else if (R[0] <= W * 0.5) { const by = Math.max(y0, R[3]), band = [L && L[3] > by ? x0 : 0, by, W, H]; out.push(ok(band) ? band : [x0, y0, W, H]); }      // a drawer across the canvas (small windows): the model in the band it leaves
  else { out.push([x0, y0, R[0], H]); if (R[3] - R[1] < (H - y0) * 0.25) out.push([x0, Math.max(y0, R[3]), W, H]); }      // a title strip: a column beside it, or a band under it
  // a tall window on a touch device (an iPad upright): the columns end high up, so the band under all of them is offered too
  if (!phone && document.documentElement.dataset.dev === 'tablet-p') { const by = Math.max(y0, L ? L[3] : 0, R ? R[3] : 0); if (by < H * 0.5) out.push([0, by, W, H]); }
  return out.filter(ok);
}
const LSIZE = new WeakMap();      // half width and height of a label as drawn (fixed type sizes: measured once)
function labelSize(e) { let z = LSIZE.get(e); if (z) return z; const was = e.style.display; if (was === 'none') e.style.display = ''; const w = e.offsetWidth, hh = e.offsetHeight; e.style.display = was; if (w > 0) { z = [w / 2 + 2, hh / 2 + 2]; LSIZE.set(e, z); } return z || null; }
const siteAir = (r) => Math.round(Math.max(24, Math.min(64, 0.06 * Math.min(r[2] - r[0], r[3] - r[1]))));
// the Site Setup camera of a view; k = lift of the exploded stack (0 assembled … 1 apart); rect: keep this free area (a movement)
function siteCamera(view = S.view, k = scene.exploded ? scene.liftK ?? 1 : 0, az, el, rect) {
  const plan = view === 'plan', A = az ?? (plan ? planAz() : AXO_AZ()), E = el ?? (plan ? 90 : VIEW_PRESETS.axo.el + (EXPLODE_EL - VIEW_PRESETS.axo.el) * k);
  const pts = k > 0 ? scene.explodePoints(k) : scene.sitePoints(true);      // seen from above a roof or a crown lands on its own ground, so one set serves every direction (and every step of a turn)
  // the words drawn on the model are part of the picture: the scale always, the names where the view shows them (not while the
  // stack is apart). Each is fitted at its drawn size around its anchor, so a name at the edge keeps the same air as the drawing.
  const names = k === 0 && innerWidth >= 760 && (design.siteVis('labels') || !!(design.intro && design.intro.assembling));
  for (const l of labels) if (l.layer === null || names) { const z = labelSize(l.e); if (z) pts.push([l.pos[0], l.pos[1], l.pos[2], 'label', z[0], z[1]]); }
  const rs = rect ? [rect] : siteRects(); if (!rs.length) return design.cam.cameraFor({ kind: 'points', points: pts }, { az: A, el: E, maxZoom: 240 });
  let best = null; for (const r of rs) { const a = siteAir(r), c = scene.frame(pts, A, E, { l: r[0] + a, r: scene.w - r[2] + a, t: r[1] + a, b: scene.h - r[3] + a }); c.rect = r; if (!best || c.zoom > best.zoom * 1.04) best = c; }      // the column first, the band only when it shows the model clearly larger
  return best;
}
// a panel opened, closed or minimised on the Site step: an automatic frame follows what the panels now leave free; a view the user set is left alone
function siteRefit() { if (S.step !== 'site' || S.view === 'section' || scene._userMoved || scene._tween || Q.has('zoom') || (design.intro && design.intro.open)) return false; scene.flyTo(homeCamera()); return true; }
// the stage's panels begin under the top bar as it is laid out now (it wraps to two rows in a narrow window)
function measureTop() { const w = [...document.querySelectorAll('#sitetop .wbar, .pitop .wbar')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 2); if (!w.length) return false; const v = Math.round(Math.max(...w.map((r) => r.bottom)) + 19) + 'px'; if (app.style.getPropertyValue('--site-top') === v) return false; app.style.setProperty('--site-top', v); return true; }
// Exploded and back: the lift and the camera move together, so the stack stays whole in the free canvas while it opens and closes
let explodeGoal = false, introWas = false;
function explodeTo(on, first) {
  explodeGoal = on; const anim = !first && S.step === 'site' && S.view !== 'section';
  if (anim) scene._tweenEnd = null;      // a movement under way is turned around from where it is, not snapped to its end first
  scene._cancelTween(); if (on) explodeLabels(true);
  const off = () => { if (!on) explodeLabels(false); };
  if (!anim) { scene.setExplode(on); off(); if (!first) scene.flyTo(homeCamera()); return; }
  siteFly(S.view, on ? 1 : 0, { ms: 900, onEnd: off });
}
// a fitted move to a view of the Site step (and a lift): one free area for the whole move, so the frame never switches area half-way
function siteFly(view, k1, { ms = 640, onEnd } = {}) {
  const plan = view === 'plan', az1 = plan ? planAz() : AXO_AZ(), el1 = plan ? 90 : k1 > 0 ? EXPLODE_EL : VIEW_PRESETS.axo.el, rect = siteCamera(view, k1, az1, el1).rect;
  scene.fitFly(k1, (k, az, el) => siteCamera(view, k, az, el, rect), { az1, el1, ms, onEnd });
}

// ---------------------------------------------------------------- state -> everything
function applyAll(first) {
  if (design && design.site) design.site.syncTrees();      // the project's removed trees and the model agree before anything is drawn (a new project, a cleared statement)
  app.dataset.view = S.view; app.dataset.layers = S.layersOpen ? '1' : '0';
  for (const b of document.querySelectorAll('#orient button')) b.setAttribute('aria-pressed', String((b.dataset.orient === 'north') === S.planNorth));
  $('#sectionPane').hidden = S.view !== 'section';
  for (const b of $('#views').children) b.setAttribute('aria-selected', String(b.dataset.v === S.view));
  scene.setView(S.view === 'axo' ? 'axo' : 'plan');
  const ex = !!S.explode && S.step === 'site' && S.view === 'axo' && !(design.intro && design.intro.open); if (ex !== explodeGoal) explodeTo(ex, first); app.dataset.explode = ex ? '1' : '0';
  for (const b of document.querySelectorAll('#views [data-explode]')) b.setAttribute('aria-selected', String(ex));
  if (ex) for (const b of $('#views').children) if (!('explode' in b.dataset)) b.setAttribute('aria-selected', 'false');
  const dth = design.theme(), analysis = Object.keys(S.env).length > 0 || dth === 'analysis';      // class fills and overlays are read like an analysis layer: the site steps back
  app.dataset.analysis = analysis ? '1' : '0'; app.dataset.planNorth = S.planNorth ? '1' : '0';
  for (const k of Object.keys(scene.vis)) if (k in S.base) scene.vis[k] = S.solo ? false : design.siteVis(k);      // show alone = the data and nothing else · 04 reads its own visibility of the site (design.siteVis)
  if (S.env.elevation && !S.solo) scene.vis.contours = false;                                               // the elevation drawing brings its own 0.5 m contours
  if (S.step === 'overview') design.overview.contextVis(scene.vis);                                         // 05, one bed looked at: the surroundings step out of this view only (S.base is not touched)
  if (design.focused() && S.step !== 'compose' && !S.solo) { scene.vis.contours = false; }
  scene.setQuiet(S.step === 'compose' && design.focused() && !S.solo);                                       // 04 with no site layer shown: the beds on a quiet ground with a light measured grid                                          // the planting leads: terrain lines step out of this view (S.base is not touched)
  { const cb = document.getElementById('ctxbtn'); if (cb) { cb.hidden = !(S.step === 'beds' && S.view !== 'section'); cb.setAttribute('aria-pressed', String(!!S.context)); cb.dataset.on = S.context ? '1' : '0'; } }
  scene.restyle(analysis ? THEMES.analysis : dth === 'drawing' ? THEMES.drawing : dth === 'focus' ? THEMES.focus : dth === 'landscape' ? THEMES.landscape : dth === 'design' ? THEMES.design : S.focus === 'site' ? THEMES.site : THEMES.planting);
  scene.vis.baseFills = !S.solo; scene.applyVisibility();
  scene.setTreeMode(analysis && S.trees !== 'solid' ? 'outline' : S.trees);
  scene.resize();
  const urlCam = first ? camFromUrl() : null;
  if (first) { scene.setCamera(urlCam || homeCamera()); if (urlCam) scene._userMoved = true; }
  applyOverlay(); applySelection(); scene.setCut(S.view === 'section' ? S.cut : null);
  design.apply(); if (S.step === 'compose') design.compose.afterApply(); $('#title p').textContent = `${model.siteInfo.name} · ${S.step === 'site' ? 'Existing site' : 'Working design'}`;
  renderLayers(); renderExtent(); renderInspector(); renderLegend(); drawSection(); writeUrl();
  // the Start page closed onto Site Setup: the stage's panels are now on screen, so the site is fitted into what they leave free
  { const io = !!(design.intro && design.intro.open); if (introWas && !io) measureTop(); if (introWas && !io && S.step === 'site' && !scene._userMoved && !scene._tween && !Q.has('zoom')) scene.setCamera(homeCamera()); introWas = io; }
  // a page opened inside a design step: now that the panels are laid out, fit the selection (or the framework) into what they leave free
  if (first && !urlCam && S.step !== 'site' && S.view !== 'section') design.cam.fit(S.sel.length ? { kind: 'ids', ids: S.sel.slice() } : { kind: 'site' }, { animate: false });
}
function setView(v, byUser) {
  if (v === S.view) return;
  const prev = S.view; cams[S.view] = scene.getCamera(); const moved = scene._userMoved;
  if (byUser && S.step !== 'site') S.viewUser = true;
  S.view = v; applyAll();
  // while designing, Axo and Plan are two looks at the same place: the position and the scale stay
  if (S.step !== 'site' && v !== 'section' && prev !== 'section') { design.cam.target = null; scene.flyTo(design.cam.sameSpot(v, planAz(), AXO_AZ())); return; }
  if (S.step === 'site' && scene._tweenEnd) { /* the explode move started by applyAll carries the camera to this view */ }
  else if (S.step === 'site' && v !== 'section' && prev !== 'section' && !(cams[v] && cams[v].moved)) siteFly(v, scene.exploded ? 1 : 0);
  else scene.flyTo(cams[v] && cams[v].moved ? cams[v] : homeCamera(v));
  if (cams[S.view]) cams[S.view].moved = false;
  cams[Object.keys(cams).find((k) => k !== v) || v].moved = moved;
}
function resetAll() { design.cancelDraft(); if (design.proposal) design.cancelProposal(); design.mode = 'idle'; design.area = 'off'; design.selBed = null; design.session = null; design.msg = null; design.cam.target = null; design.cam.pending = null; S.viewUser = false; S.step = 'site'; S.zones = false; S.dl = {}; S.base = { ...BASE_DEFAULT }; S.env = {}; S.solo = null; S.trees = 'veil'; S.sel = []; S.inspect = null; S.day = 'summer-solstice'; S.variant = 'seasonal'; S.target = 'path'; S.ve = 1; S.planNorth = false; S.focus = 'planting'; S.scope = 'plantable'; cams = {}; applyAll(); scene.flyTo(homeCamera()); }
function setPlanNorth(up) { if (S.planNorth === up) return; S.planNorth = up; applyAll(); if (S.view === 'plan') scene.flyTo(S.step !== 'site' ? design.cam.sameSpot('plan', planAz()) : homeCamera()); }
// Fit: the selection, or the whole site. Everywhere the target goes into the part of the window that no panel covers (src/design/camera.js).
function fit() { return design.focus(); }

// ---------------------------------------------------------------- analysis drawing (display only: every value comes from the model)
function envDomain(id) {
  const def = ENV_LAYERS.find((l) => l.id === id);
  if (id === 'sunExposure') return [0, model.sunDays.get(S.day).windowHours];
  if (def.domain) return def.domain;
  const f = model.field(id, {}); return [f.min, f.max];
}
const envOpts = (id) => (id === 'sunExposure' ? { day: S.day, variant: S.variant } : id === 'proximity' ? { target: S.target } : {});
const envClasses = (id) => classesFor(id, id === 'elevation' ? { range: [model.field('elevation', {}).min, model.field('elevation', {}).max] } : envOpts(id));
const fieldIds = () => Object.keys(S.env).filter((id) => ENV_LAYERS.find((l) => l.id === id)?.kind === 'field');
// Where the analysis layers are drawn. A display mask: queries, fields and the shade analysis never read it.
function scopeInfo() {
  let mode = S.scope, fallback = false;
  if (mode === 'selected' && !S.sel.length) { mode = 'plantable'; fallback = true; }
  const ids = mode === 'selected' ? S.sel.slice() : mode === 'plantable' ? model.candidates.map((c) => c.id) : null, set = ids && new Set(ids);
  return { mode, requested: S.scope, fallback, ids, geoms: ids ? ids.map((id) => model.byId.get(id).geometry) : null,
    inside: ids ? (u, v) => { const [x, y] = model.xy(u, v), c = model.aCand.at(x, y); return !!c && set.has(c.id); } : null,
    areaM2: ids ? model.getDesignExtent(ids).areaM2 : model.doc.georef.contextExtent.areaM2 };
}
const joinF32 = (list) => { let n = 0; for (const a of list) n += a.length; const out = new Float32Array(n); let o = 0; for (const a of list) { out.set(a, o); o += a.length; } return out; };
const ringSegs = (rings) => { const out = []; for (const r of rings) for (let i = 0; i < r.length - 1; i++) { const a = model.uv(r[i][0], r[i][1]), b = model.uv(r[i + 1][0], r[i + 1][1]); out.push(a[0], a[1], b[0], b[1]); } return new Float32Array(out); };
const circle = (c, r, n = 28) => { const ring = []; for (let i = 0; i <= n; i++) ring.push([c[0] + Math.cos((i / n) * 6.2832) * r, c[1] + Math.sin((i / n) * 6.2832) * r]); return ring; };
// the real geometry a distance is measured to: edges, crown circles, trunk and element positions
function targetSegs(t) {
  const rings = [], poly = (g) => { for (const p of (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [])) for (const r of p) rings.push(r); };
  if (t === 'path') for (const h of model.hardscape) poly(h.geometry);
  else if (t === 'building') for (const b of model.buildings) poly(b.geometry);
  else if (t === 'water') { for (const f of model.fixed) if (f.kind === 'waterFeature') poly(f.geometry); }
  else if (t === 'fixed') { for (const f of model.fixed) { if (f.geometry.type === 'Point') rings.push(circle(f.geometry.coordinates, 0.45, 12)); else poly(f.geometry); } }
  else if (t === 'treeTrunk') for (const tr of model.liveTrees) rings.push(circle(tr.geometry.coordinates, 0.35, 12));
  else if (t === 'treeCrown') { for (const tr of model.liveTrees) if (tr.crownRadiusM.value != null) rings.push(circle(tr.geometry.coordinates, tr.crownRadiusM.value, 40)); }
  const B = model.ctxUV; return clipSegments(ringSegs(rings), (u, v) => u >= B[0] && u <= B[2] && v >= B[1] && v <= B[3]);
}
const lineCache = new Map();
function isoSegs(id, o, L, levels, sc) {
  const key = id + JSON.stringify(o) + '|' + levels.join(',') + '|' + (sc.ids ? sc.ids.join(',') : 'site'); if (lineCache.has(key)) return lineCache.get(key);
  const out = []; for (const [, s] of isolines(L, levels)) { const c = sc.inside ? clipSegments(s, sc.inside) : s; if (c.length) out.push(simplifySegments(c, 0.04)); }
  const r = joinF32(out); if (lineCache.size > 40) lineCache.delete(lineCache.keys().next().value); lineCache.set(key, r); return r;
}
let display = null, dynLabels = [], lastLines = '', lastLabels = '';
function applyOverlay() {
  const specs = [], lines = [], labs = [], sc = scopeInfo(), fids = fieldIds(), top = fids[fids.length - 1] || null, clip = sc.geoms, sk = sc.ids ? sc.ids.join(',') : 'site';
  display = { scope: { mode: sc.mode, requested: sc.requested, fallback: sc.fallback, areaM2: sc.areaM2, ids: sc.ids }, top, layers: {} };
  for (const id of fids) {
    const on = S.env[id], o = envOpts(id), L = displayLattice(model, id, o), C = envClasses(id), isTop = id === top, cont = on.mode === 'continuous', ko = id + JSON.stringify(o);
    display.layers[id] = { role: isTop ? 'fill' : 'lines', mode: isTop && cont ? 'continuous' : 'classed', cellM: L.cellM, breaks: C.breaks, classes: C.classes.map((c) => c.label), note: L.note };
    if (isTop) specs.push(cont ? { type: 'field', lattice: L, ramp: RAMPS[id], domain: envDomain(id), opacity: on.opacity, clip } : { type: 'classed', lattice: L, classes: C, key: ko, opacity: on.opacity, clip });
    if (id === 'elevation') {
      const idx = C.breaks.filter((b) => Math.abs(b - Math.round(b)) < 1e-6), minor = C.breaks.filter((b) => Math.abs(b - Math.round(b)) > 1e-6);
      lines.push({ key: ko + 'm' + sk, segs: isoSegs(id, o, L, minor, sc), color: isTop ? '#A3926F' : LINE_COLOR.elevation, width: 0.6 }, { key: ko + 'i' + sk, segs: isoSegs(id, o, L, idx, sc), color: isTop ? '#86734F' : LINE_COLOR.elevation, width: 1.05 });
      // labels: index contours where they cross the lawn axis; spot levels are plain queries of the terrain
      for (const lv of idx) for (const v of [0, 3, -3, 5, -5]) { let hit = null;
        for (let u = L.u0 + L.cellM; u < L.u0 + L.nu * L.cellM - L.cellM && !hit; u += L.cellM) { const a = latticeAt(L, u, v), b = latticeAt(L, u + L.cellM, v); if (a === a && b === b && (a - lv) * (b - lv) < 0) { const uc = u + (L.cellM * (lv - a)) / (b - a); if (!sc.inside || sc.inside(uc, v)) hit = [uc, v]; } }
        if (hit) { const [x, y] = model.xy(hit[0], hit[1]); labs.push({ cls: 'lev', text: String(Math.round(lv)), x, y }); break; } }
      for (const c of model.candidates) { if (sc.ids && !sc.ids.includes(c.id)) continue; const q = c.geometry.type === 'Polygon' ? c.geometry.coordinates[0] : c.geometry.coordinates[0][0]; let x = 0, y = 0; for (const p of q.slice(0, -1)) { x += p[0]; y += p[1]; } x /= q.length - 1; y /= q.length - 1;
        const z = model.aCand.at(x, y) ? model.sampleZ(x, y) : null; if (z !== null) labs.push({ cls: 'spot', text: '+ ' + z.toFixed(2), x, y }); }
    } else if (!isTop || id === 'proximity') {
      lines.push({ key: ko + 'b' + sk + (isTop ? 't' : ''), segs: isoSegs(id, o, L, C.breaks, sc), color: isTop ? '#6F9897' : LINE_COLOR[id], width: isTop ? 0.55 : 0.85 });
    }
    if (id === 'proximity') { const k = 'target' + S.target; if (!lineCache.has(k)) lineCache.set(k, targetSegs(S.target)); lines.push({ key: k, segs: lineCache.get(k), color: '#5F8C8D', width: 0.75, order: 13 }); }
  }
  for (const def of ENV_LAYERS) {
    const on = S.env[def.id]; if (!on || def.kind === 'field') continue;
    specs.push({ type: 'hatch', geometries: clip || model.softscape.map((s) => s.geometry), opacity: on.opacity, color: '#A3A79E' });
    const ov = model.listOverrides().filter((o) => o.layer === def.id || o.layer.startsWith(def.id + '.'));
    if (ov.length) specs.push({ type: 'fill', geometries: ov.map((o) => o.geometry), color: 'rgba(212,87,59,0.22)', opacity: 1, clip });
    if (!labs.some((l) => l.cls === 'unk')) for (const s of model.sections) { const cs = model.candidates.filter((k) => k.sectionId === s.id && (!sc.ids || sc.ids.includes(k.id))); if (!cs.length) continue; const pts = cs.flatMap((k) => k.geometry.coordinates.flat(k.geometry.type === 'Polygon' ? 1 : 2)); let x = 0, y = 0; for (const q of pts) { x += q[0]; y += q[1]; } x /= pts.length; y /= pts.length; labs.push({ cls: 'unk', text: 'Unknown', x, y }); }
  }
  if (S.sel.length && !Object.keys(S.env).length && S.step === 'site') specs.push({ type: 'fill', geometries: S.sel.map((id) => model.byId.get(id).geometry), color: 'rgba(212,87,59,0.11)', opacity: 1 });
  scene.setOverlay(specs);
  const lk = lines.map((l) => l.key + l.color + l.width).join('~'); if (lk !== lastLines) { lastLines = lk; scene.setAnalysisLines(lines.filter((l) => l.segs.length)); }
  const bk = labs.map((l) => l.cls + l.text + l.x.toFixed(1) + l.y.toFixed(1)).join('~');
  if (bk !== lastLabels) { lastLabels = bk; for (const l of dynLabels) l.e.remove(); dynLabels = labs.map((l) => { const e = h('div', { class: 'lab dyn ' + l.cls }, l.text); $('#labels').append(e); return { e, pos: [l.x, l.y, scene.zAt(l.x, l.y) + 0.3] }; }); }
}
// while designing, the working extent is drawn by the design layer (a quiet dashed outline); the accent belongs to the selected bed
function applySelection() { scene.setHighlight({ candidateIds: S.step === 'site' ? S.sel : [], objectId: S.inspect && S.inspect.id ? S.inspect.id : null }); scene.setMarker(S.inspect && S.inspect.point ? S.inspect.point : null); }

// ---------------------------------------------------------------- chrome
function buildChrome() {
  const v = $('#views'); for (const [id, label] of [['plan', 'Plan'], ['axo', '3D'], ['section', 'Section']]) v.append(h('button', { role: 'tab', 'data-v': id, onclick: () => { if (S.explode) { S.explode = false; if (id === S.view) { applyAll(); return; } } setView(id, true); } }, label));
  v.append(h('button', { role: 'tab', 'data-explode': '', title: 'Exploded axonometric: the layers the site model is assembled from, lifted apart. A view of the same model.', onclick: () => { S.explode = true; if (S.view !== 'axo') setView('axo', true); else applyAll(); } }, 'Exploded'));
  $('#btnLayers').addEventListener('click', () => { S.layersOpen = !S.layersOpen; $('#btnLayers').setAttribute('aria-expanded', String(S.layersOpen)); $('#layers').hidden = !S.layersOpen; app.dataset.layers = S.layersOpen ? '1' : '0'; writeUrl(); requestAnimationFrame(() => design.relayout()); });
  $('#btnFit').addEventListener('click', fit); $('#btnReset').addEventListener('click', resetAll);
  $('#north').addEventListener('click', () => { if (S.view === 'plan') setPlanNorth(!S.planNorth); });
  const or = h('div', { id: 'orient', class: 'seg', role: 'group', 'aria-label': 'Plan orientation' }, h('button', { 'data-orient': 'mall', title: axisOf(model.siteInfo).tip, onclick: () => setPlanNorth(false) }, axisOf(model.siteInfo).word), h('button', { 'data-orient': 'north', title: 'Grid north up. Camera only.', onclick: () => setPlanNorth(true) }, 'North up')); app.append(or);
  app.append(h('button', { id: 'ctxbtn', type: 'button', hidden: '', 'aria-pressed': 'false', title: 'Buildings, paving, tree crowns and terrain lines at full strength again. A view only: the model and every analysis stay as they are.', onclick: () => design.setContext(!S.context) }, 'Site context'));
  const lab = $('#labels'); labels = [];
  const add = (cls, text, pos, layer) => { const e = h('div', { class: 'lab ' + cls }, text); lab.append(e); labels.push({ e, pos, layer }); };
  for (const b of model.buildings) { const t = scene.bldTop.get(b.id); if (t) add('', (b.shortName || b.name).replace(/ Building.*| - .*/, ''), [t.x, t.y, t.z + 1], 'buildings'); }
  for (const s of model.sections) { const c = model.candidates.filter((k) => k.sectionId === s.id).flatMap((k) => k.geometry.coordinates.flat(2)); let x = 0, y = 0; for (const q of c) { x += q[0]; y += q[1]; } x /= c.length; y /= c.length; add('sec', '0' + s.name.slice(-1), [x, y, scene.zAt(x, y) + 0.3], 'sections*'); }
  for (const f of model.fixed) if (f.kind === 'waterFeature') { const c = f.geometry.coordinates.flat(1); let x = 0, y = 0; for (const q of c) { x += q[0]; y += q[1]; } x /= c.length; y /= c.length; add('', f.name.replace(' Fountain', ' fountain'), [x, y, scene.zAt(x, y) + 0.3], 'fixedElements'); }
  add('scale', '0', scene.scaleBar.a, null); add('scale', '20 m', scene.scaleBar.b, null);
  const hd = $('#handles'); for (const k of [0, 1]) { const e = h('div', { class: 'handle', tabindex: 0, role: 'slider', 'aria-label': k ? 'Section end A′' : 'Section end A' }, k ? 'A′' : 'A'); hd.append(e); bindHandle(e, k); }
}
let labels = [], exLabels = [];
// the names of the lifted layers, at the corner of each plate
function explodeLabels(on) { for (const l of exLabels) l.e.remove(); exLabels = on ? scene.explodeLevels().map((l) => { const e = h('button', { class: 'lab exlab', 'data-explode-layer': l.key, onclick: () => { design.siteObj = l.key; applyAll(); } }, l.label); $('#labels').append(e); return { e, pos: l.pos, dy: l.dy }; }) : []; }
function afterRender() {
  if (exLabels.length) { const k = scene.liftK ?? 1, el = scene.getCamera().el, o = Math.max(0, Math.min(1, (k - 0.45) / 0.4)) * Math.max(0, Math.min(1, (72 - el) / 14));      // the layer names come in as the layers part and leave as they close (or as the view turns to the plan), never piled on each other
    for (const l of exLabels) { const p = scene.project(l.pos[0], l.pos[1], l.pos[2] - l.dy * (1 - k)); l.e.style.left = p[0] + 'px'; l.e.style.top = p[1] + 'px'; l.e.style.opacity = o.toFixed(3); l.e.style.visibility = o < 0.02 ? 'hidden' : ''; } }
  const c = scene.getCamera(), showNames = design.siteVis('labels') && app.dataset.ui !== '0' && innerWidth >= 760 && !scene.exploded;
  if (scene.layers.scale) scene.layers.scale.visible = S.step !== 'overview' || showNames;      // 05 with Names off: no scale bar on the picture either
  for (const l of labels) {
    const vis = l.layer === null ? (S.step === 'overview' && l.e.classList.contains('scale') ? showNames : true) : S.solo ? false : l.layer === 'sections*' ? showNames : showNames && design.siteVis(l.layer) && scene.vis[l.layer] !== false;      // a name follows what is drawn: none for a thing a view leaves out
    if (!vis) { l.e.style.display = 'none'; continue; }
    const p = scene.project(...l.pos); const ok = p[0] > -40 && p[1] > -20 && p[0] < scene.w + 40 && p[1] < scene.h + 20;
    l.e.style.display = ok ? '' : 'none'; if (ok) { l.e.style.left = p[0] + 'px'; l.e.style.top = p[1] + 'px'; }
  }
  const placed = [];   // analysis labels: earlier ones (contour levels) win where two would overlap
  for (const l of dynLabels) { const p = scene.project(...l.pos), w = l.e.textContent.length * 6.2 + 12, r = [p[0] - w / 2, p[1] - 8, p[0] + w / 2, p[1] + 8];
    const ok = p[0] > 0 && p[1] > 0 && p[0] < scene.w && p[1] < scene.h && !placed.some((q) => !(r[2] < q[0] || r[0] > q[2] || r[3] < q[1] || r[1] > q[3]));
    l.e.style.display = ok ? '' : 'none'; if (ok) { placed.push(r); l.e.style.left = p[0] + 'px'; l.e.style.top = p[1] + 'px'; } }
  $('#northNeedle').setAttribute('transform', `rotate(${-c.az})`); app.dataset.names = S.view === 'section' ? '0' : '1';
  const hs = $('#handles').children;
  if (S.view === 'section' && S.cut) for (const k of [0, 1]) { const x = S.cut[k * 2], y = S.cut[k * 2 + 1], p = scene.project(x, y, scene.zAt(x, y) + 0.3); hs[k].style.display = ''; hs[k].style.left = p[0] + 'px'; hs[k].style.top = p[1] + 'px'; } else for (const e of hs) e.style.display = 'none';
  design.afterRender();
  clearTimeout(afterRender.t); afterRender.t = setTimeout(writeUrl, 250);
}

function renderLayers() {
  const el = $('#layers'); el.hidden = !S.layersOpen; $('#btnLayers').setAttribute('aria-expanded', String(S.layersOpen)); el.replaceChildren();
  const st = model.layerStatus();
  el.append(h('h2', {}, 'Base', h('button', { class: 'link', onclick: resetAll }, 'reset')));
  const fo = h('div', { class: 'seg', role: 'group', 'aria-label': 'Emphasis' });
  for (const [id, label, tip] of [['planting', 'Planting focus', 'The plantable area leads; buildings and existing trees step back'], ['site', 'Existing site', 'The existing-site drawing, all layers at their normal weight']]) fo.append(h('button', { 'aria-pressed': String(S.focus === id), 'data-focus': id, title: tip, onclick: () => { S.focus = id; applyAll(); } }, label));
  el.append(h('div', { class: 'optrow' }, fo));
  const g = h('div', { class: 'grid' });
  for (const L of BASE_LAYERS) g.append(h('label', { class: 'chk' }, h('input', { type: 'checkbox', 'data-base': L.id, checked: S.base[L.id], onchange: (e) => { S.base[L.id] = e.target.checked; applyAll(); } }), L.label));
  el.append(g);
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Tree crowns' });
  for (const [id, label] of [['veil', 'Veil'], ['solid', 'Solid'], ['outline', 'Outline']]) seg.append(h('button', { 'aria-pressed': String(S.trees === id), 'data-trees': id, onclick: () => { S.trees = id; applyAll(); } }, label));
  el.append(h('div', { style: 'margin:-6px 0 14px;color:var(--muted);font-size:11.5px' }, 'Crowns ', seg));
  layerRows(design, el);
  el.append(h('h2', {}, 'Environment'));
  const sg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Analysis scope' });
  for (const [id, label] of SCOPES) sg.append(h('button', { 'aria-pressed': String(S.scope === id), 'data-scope': id, title: 'Where the layers are drawn. Display only: values and queries do not change.', onclick: () => { S.scope = id; applyAll(); } }, label.replace('Entire site', 'Site').replace(' areas', '').replace(' area', '')));
  el.append(h('div', { class: 'optrow' }, h('span', { class: 'cap2' }, 'Show in'), sg));
  for (const L of ENV_LAYERS) {
    const on = S.env[L.id], status = st[L.id].status.split(' ')[0];
    const row = h('div', { class: 'row' }, h('label', { class: 'chk' }, h('input', { type: 'checkbox', 'data-env': L.id, checked: !!on, onchange: (e) => { if (e.target.checked) S.env[L.id] = { opacity: L.kind === 'field' ? 0.85 : 1 }; else { delete S.env[L.id]; if (S.solo === L.id) S.solo = null; } applyAll(); } }), L.label), h('span', { class: 'st ' + status }, status.replace('_', ' ')));
    const box = h('div', { class: 'env' }, row);
    if (on) {
      const more = h('div', { class: 'more' });
      if (L.id === 'sunExposure') { more.append(sel(SUN_DAYS, S.day, (v) => { S.day = v; applyAll(); }, 'day'), sel(SUN_VARIANTS, S.variant, (v) => { S.variant = v; applyAll(); }, 'variant')); }
      if (L.id === 'proximity') more.append(sel(PROX_TARGETS, S.target, (v) => { S.target = v; applyAll(); }, 'target'));
      more.append(h('input', { type: 'range', min: 0.15, max: 1, step: 0.05, value: on.opacity, 'aria-label': L.label + ' opacity', 'data-opacity': L.id, oninput: (e) => { on.opacity = +e.target.value; applyOverlay(); writeUrl(); } }));
      more.append(h('button', { class: 'link', 'data-solo': L.id, title: 'Only this layer, no site linework', onclick: () => { if (S.solo === L.id) S.solo = null; else { S.solo = L.id; S.env = { [L.id]: on }; } applyAll(); } }, S.solo === L.id ? 'show with site' : 'show alone'));
      if (L.kind === 'field') more.append(h('button', { class: 'link', 'data-mode': L.id, title: 'Classes with stated limits, or a continuous ramp', onclick: () => { on.mode = on.mode === 'continuous' ? 'classed' : 'continuous'; applyAll(); } }, on.mode === 'continuous' ? 'classes' : 'continuous'));
      box.append(more);
    }
    el.append(box);
  }
}
function sel(options, value, on, name) { const s = h('select', { 'data-sel': name, onchange: (e) => on(e.target.value) }); for (const [v, label] of options) s.append(h('option', { value: v, selected: v === value }, label)); return s; }

const shareCache = new Map();
function renderLegend() { renderLegendBoxes(); app.style.setProperty('--legend-h', $('#legend').offsetHeight + 'px'); }
function renderLegendBoxes() {
  const el = $('#legend'); el.replaceChildren(); const dbox = legendBox(design); if (dbox) el.append(dbox);
  if (!display || !Object.keys(S.env).length) return;
  const sc = scopeInfo(), sk = sc.ids ? sc.ids.join(',') : 'site', d = model.sunDays.get(S.day);
  const scopeText = sc.mode === 'site' ? 'Entire site' : sc.mode === 'plantable' ? 'Plantable areas' : `Selected area · ${sc.ids.length} piece${sc.ids.length > 1 ? 's' : ''}`;
  el.append(h('div', { class: 'lg scope', 'data-legend': 'scope', 'data-scope-mode': sc.mode }, h('div', {}, h('span', { class: 'cap2' }, 'Shown in'), ' ', h('b', {}, scopeText), ' ', h('span', { class: 'num' }, `${fmt(sc.areaM2, 0)} m²`)),
    sc.fallback ? h('small', { class: 'warn' }, 'Nothing is selected: showing all plantable areas. Click a lawn or S3 / S4 / S5.') : null,
    h('small', {}, sc.mode === 'site' ? 'All valid values; buildings and paths stay as reference.' : 'A display mask. Values, queries and the shade analysis are the same in every scope.')));
  for (const L of ENV_LAYERS) {
    const on = S.env[L.id]; if (!on) continue;
    const box = h('div', { class: 'lg', 'data-legend': L.id });
    if (L.kind === 'field') {
      const D = display.layers[L.id], o = envOpts(L.id), C = envClasses(L.id), lat = displayLattice(model, L.id, o), P = L.id === 'proximity' ? PROXIMITY[S.target] : null;
      const title = L.id === 'sunExposure' ? `Sun exposure · ${SUN_DAYS.find((q) => q[0] === S.day)[1]}` : P ? `Distance to ${P.label.toLowerCase()}` : L.label, status = L.id === 'elevation' ? 'source' : 'calculated';
      box.dataset.role = D.role; box.dataset.mode = D.mode;
      box.append(h('div', {}, h('b', {}, title), ' ', h('span', { class: 'st ' + status }, status)));
      const key = L.id + JSON.stringify(o) + sk; if (!shareCache.has(key)) { if (shareCache.size > 30) shareCache.delete(shareCache.keys().next().value); shareCache.set(key, classShares(lat, C, sc.inside)); }
      const sh = shareCache.get(key);
      if (D.role === 'lines') {
        box.append(h('div', { class: 'ln' }, h('i', { style: `border-top-color:${LINE_COLOR[L.id]}` }), L.id === 'elevation' ? 'contours every 0.5 m, heavier every 1 m' : `class limits at ${C.breaks.join(', ')} ${C.unit}`),
          h('small', { class: 'act' }, 'Drawn as lines because another layer is filled. ', h('button', { class: 'link', 'data-front': L.id, onclick: () => { const v = S.env[L.id]; delete S.env[L.id]; S.env[L.id] = v; applyAll(); } }, 'fill this layer')));
      } else if (D.mode === 'continuous') {
        const [a, b] = envDomain(L.id), stops = [0, 0.25, 0.5, 0.75, 1].map((t) => `${cssRgb(RAMPS[L.id](t))} ${t * 100}%`).join(',');
        box.append(h('div', { class: 'bar', style: `background:linear-gradient(90deg,${stops})` }), h('div', { class: 'ends' }, h('span', {}, `${fmt(a, L.id === 'elevation' ? 1 : 0)} ${L.unit}`), h('span', {}, `${fmt(b, L.id === 'elevation' ? 1 : 0)}${L.id === 'slope' || L.id === 'proximity' ? '+' : ''} ${L.unit}`)));
      } else if (L.id === 'elevation') {
        const n = C.classes.length, stops = C.classes.map((c, i) => `${c.color} ${(i / n) * 100}% ${((i + 1) / n) * 100}%`).join(','), ticks = h('div', { class: 'ticks' });
        for (let z = Math.ceil(C.lo); z <= Math.floor(C.hi); z++) ticks.append(h('span', { style: `left:${((z - C.lo) / (C.hi - C.lo)) * 100}%` }, String(z)));
        let lo = Infinity, hi = -Infinity; sh.counts.forEach((k, i) => { if (k) { lo = Math.min(lo, C.lo + i * C.step); hi = Math.max(hi, C.lo + (i + 1) * C.step); } });
        box.append(h('div', { class: 'bar stepped', style: `background:linear-gradient(90deg,${stops})` }), ticks,
          h('div', { class: 'ln' }, h('i', { style: 'border-top-color:#A3926F;border-top-width:1px' }), '0.5 m contour ', h('i', { style: 'border-top-color:#86734F;border-top-width:2px' }), '1 m contour'),
          h('div', { class: 'ends' }, h('span', {}, '0.5 m bands'), h('span', {}, Number.isFinite(lo) ? `here ${lo.toFixed(1)}–${hi.toFixed(1)} m` : '')));
      } else {
        const ul = h('ul', { class: 'sw' });
        C.classes.forEach((c, i) => ul.append(h('li', { class: sh.counts[i] ? '' : 'absent', 'data-class': String(i), title: sh.counts[i] ? `${fmt((sh.counts[i] / sh.total) * 100, 0)} % of the cells shown` : 'not present in this scope' }, h('i', { style: `background:${c.color};opacity:${on.opacity}` }), c.label)));
        if (L.id !== 'proximity') ul.append(h('li', { class: 'wide' + (sh.nodata ? '' : ' absent'), 'data-class': 'nodata' }, h('i', { style: `background:${NODATA_FILL}` }), 'no value · under a building'));
        box.append(ul);
        if (P) box.append(h('div', { class: 'ln' }, h('i', { style: 'border-top-color:#5F8C8D;border-top-width:1.5px' }), L.id === 'proximity' && (S.target === 'treeTrunk' || S.target === 'fixed') ? 'real position or edge of the target' : 'real edge of the target'));
      }
      const note = L.id === 'sunExposure' ? `Hours of potential direct sun summed over the day, clear sky. Not a shadow at one moment. ${model.sun.variants[S.variant].split(':')[0]}. Window ${d.windowLocalStandardTime.join('–')} PST (${d.windowHours} h). 1 m lattice, 10 min steps. Same classes on every date.`
        : L.id === 'elevation' ? `Metres ${model.doc.terrain.verticalDatum}. Bare earth, ${model.doc.terrain.survey.label}. Bands and contours come from the same grid, smoothed over ${model.doc.terrain.contours.smoothingSigmaM} m for drawing; spot levels are plain queries. Under buildings not drawn.`
        : L.id === 'slope' ? `Horn gradient over a ${3 * (model.doc.environment.slope.stepM ?? model.tg.cellM)} m window, 1 m lattice. The classes are drawing classes taken from the values of this site, not thresholds.`
        : `Distance to the nearest ${P.noun} only; bands never add up. Drawn from a ${lat.cellM} m raster of the real geometry, the point query is exact. Not a setback, a root zone or a permission.`;
      box.append(h('small', {}, note)); box.title = note;      // small windows hide the note; it stays on hover
    } else {
      const n = model.listOverrides().filter((o) => o.layer === L.id || o.layer.startsWith(L.id + '.')).length;
      box.append(h('div', {}, h('b', {}, L.label), ' ', h('span', { class: 'st unknown' }, 'unknown')), h('ul', { class: 'sw' }, h('li', { class: 'wide' }, h('i', { class: 'hatch' }), 'Unknown · no value is drawn')),
        h('small', {}, `No measurement or observation for this site. Nothing is interpolated or assumed. ${n ? n + ' user-defined area(s) shown in red tint, with their own source.' : 'Coverage 0 %.'}`));
    }
    el.append(box);
  }
}

// ---------------------------------------------------------------- extent
function renderExtent() {
  if (!legacyNav) { renderSelectionBar(design); return; }      // the default bar: physical lawns, focus, working area (src/design/panels.js)
  const el = $('#extent'); el.replaceChildren(h('span', { class: 'cap', title: 'Plantable area = existing lawn minus known obstacles (a candidate mask). It is not a planting bed: beds are drawn by the designer in a later phase.' }, 'Plantable area'));
  const set = new Set(S.sel);
  for (const s of model.sections) {
    const ids = model.resolveCandidateIds([s.id]), n = ids.filter((i) => set.has(i)).length;
    el.append(h('button', { 'data-extent': s.id, 'aria-pressed': n === ids.length ? 'true' : n ? 'mixed' : 'false', title: `${s.name}: ${ids.length} lawn piece(s). Shift-click to add.`, onclick: (e) => toggleExtent(ids, e.shiftKey) }, 'S' + s.name.slice(-1)));
  }
  const all = model.resolveCandidateIds('all');
  el.append(h('button', { 'data-extent': 'all', 'aria-pressed': String(S.sel.length === all.length), onclick: () => { S.sel = S.sel.length === all.length ? [] : all; S.inspect = null; applyAll(); } }, 'All'));
  const ext = S.sel.length ? model.getDesignExtent(S.sel) : null;
  el.append(h('span', { class: 'sum', 'data-extent-sum': '' }, ext ? `${ext.ids.length} piece${ext.ids.length > 1 ? 's' : ''} · ${fmt(ext.areaM2, 0)} m²` : `${fmt(model.getDesignExtent('all').areaM2, 0)} m² · click a lawn`));
  if (ext) el.append(h('button', { class: 'link', onclick: () => { S.sel = []; applyAll(); } }, 'clear'));
}
function toggleExtent(ids, add) {
  const cur = new Set(S.sel), allIn = ids.every((i) => cur.has(i));
  if (!add) S.sel = allIn && cur.size === ids.length ? [] : ids;
  else { for (const i of ids) if (allIn) cur.delete(i); else cur.add(i); S.sel = model.candidates.map((c) => c.id).filter((i) => cur.has(i)); }
  S.inspect = null; applyAll();
}

// ---------------------------------------------------------------- inspector (only when something is selected)
const HEIGHT_CHECK = { agrees: 'agrees with the field record', recordAboveLidar: 'nothing inside the crown reaches the field record', lidarAboveRecord: 'higher than the field record: growth, or a taller neighbour overhanging', noVegetationReturn: 'no vegetation return here at the survey date', noRecord: 'no field height on record' };
const chip = (ev) => h('span', { class: 'st ' + (ev?.status || 'unknown') }, (ev?.status || 'unknown').replace('_', ' '));
function row(label, value, ev, note) { return h('tr', {}, h('td', {}, label), h('td', {}, h('div', { class: 'v' }, h('span', { class: value === '—' ? 'null' : '' }, value), ev ? chip(ev) : null), note ? h('small', {}, note) : null)); }
function renderInspector() {
  const el = $('#inspector'), I = S.inspect;
  if (!I && (!S.sel.length || S.step !== 'site')) { el.hidden = true; el.replaceChildren(); return; }      // while designing, the step panel speaks for the extent; the inspector opens for a clicked point
  el.hidden = false; el.replaceChildren();
  const close = h('button', { class: 'x', 'aria-label': 'Close', onclick: () => { S.inspect = null; if (!I) S.sel = []; applyAll(); } }, '×');
  const t = h('table', { class: 'kv' });
  if (I && I.id && I.id.startsWith('tree.')) {
    const o = model.byId.get(I.id);
    el.append(h('header', {}, h('div', {}, h('h3', {}, o.taxon || 'Tree, taxon not recorded'), h('div', { class: 'sub' }, `${o.commonName || 'Existing tree'} · ${o.id}`)), close));
    t.append(row('Height', fmt(o.heightM.value) + ' m', o.heightM.evidence, o.heightM.evidence.replaces ? `field record ${fmt(o.heightM.evidence.replaces.value)} m not used: no LiDAR return inside the crown reaches it` : o.heightM.evidence.method), row('Crown radius', fmt(o.crownRadiusM.value) + ' m', o.crownRadiusM.evidence, o.crownRadiusM.evidence.method),
      row('Crown base', fmt(o.crownBaseM.value) + ' m', o.crownBaseM.evidence), row('Stem diameter', o.dbhCm == null ? '—' : fmt(o.dbhCm, 0) + ' cm', o.dbhCm == null ? { status: 'unknown' } : { status: 'measured' }),
      row('Leaf habit', o.leafHabit.value || '—', o.leafHabit.evidence, 'used by the seasonal sun variant'), row(`${model.doc.terrain.survey.short} top`, o.lidarHeightM == null ? '—' : fmt(o.lidarHeightM) + ' m', { status: o.lidarHeightM == null ? 'unknown' : 'calculated' }, HEIGHT_CHECK[o.heightCheck?.result] || 'check value only; may read a neighbour'),
      row('Position', `${fmt(o.geometry.coordinates[0])}, ${fmt(o.geometry.coordinates[1])}`, o.evidence, o.evidence.uncertainty), row('Root zone', '—', o.rootZone.evidence, 'no root survey; no protection radius assumed'), row('Record', o.alive === false ? 'recorded dead' : 'existing tree', { status: 'source' }));
    el.append(t, design.site.treeControls(o)); return;
  } else if (I && I.id && I.id.startsWith('bld.')) {
    const o = model.byId.get(I.id);
    el.append(h('header', {}, h('div', {}, h('h3', {}, o.name), h('div', { class: 'sub' }, `Building · ${o.id}`)), close));
    t.append(row('Model height', fmt(o.heightM.value) + ' m', o.heightM.evidence, `${o.parts.length} roof zone(s): ${o.parts.map((p) => fmt(p.heightM, 0)).join(', ')} m`), row('UBC record', o.ubcHeightM == null ? '—' : fmt(o.ubcHeightM) + ' m', { status: 'source' }, 'grade to highest point of roof'),
      row(model.doc.terrain.survey.short, o.lidarHeightM ? `median ${fmt(o.lidarHeightM.p50)} · p90 ${fmt(o.lidarHeightM.p90)} m` : '—', { status: 'calculated' }), row('Base elevation', fmt(o.baseZ, 2) + ' m', { status: 'calculated' }, 'median ground along the footprint'),
      row('Footprint', fmt(o.footprintAreaM2, 0) + ' m²', o.evidence), row('Role', 'shade and context', null, 'opaque in the sun analysis whether or not it is displayed'));
  } else if (I && I.point) {
    const q = I.q || (I.q = model.querySiteAt(I.point[0], I.point[1], { day: S.day, variant: S.variant })), ll = model.toLonLatApprox(q.x, q.y);
    const surf = q.surface === 'softscape' ? `${q.softscapeType === 'Lawn' ? 'Lawn' : 'Planting bed'} (${q.softscapeId})` : q.surface === 'hardscape' ? `${q.hardscapeType} paving (${q.hardscapeId})` : q.surface === 'building' ? model.byId.get(q.buildingId).name : q.surface || 'outside the model';
    const sec = q.sectionId ? 'Section ' + q.sectionId.slice(-1) + (q.inOfficialPerimeter ? '' : ' (lawn edge just outside the official event outline)') : 'outside Sections 3–5';
    // 01 SITE SETUP reads the place as geometry and structure: what the surface is and what it means for planting come first.
    // Coordinates and the environmental readings of the point are one fold away; evaluating them is the work of 02.
    const site01 = S.step === 'site' && !legacyNav, main = t, more = site01 ? h('table', { class: 'kv' }) : t;
    el.append(h('header', {}, h('div', {}, h('h3', {}, site01 ? surf.replace(/ \([^)]*\)$/, '') : surf), h('div', { class: 'sub' }, site01 ? sec : `x ${fmt(q.x)} · y ${fmt(q.y)} m · ${ll[1].toFixed(5)}°, ${ll[0].toFixed(5)}°`)), close));
    if (site01) {
      if (q.candidatePlantable) { const ext = model.getDesignExtent([q.candidateId]); main.append(row('Plantable', `yes · ${fmt(ext.areaM2, 0)} m²`, { status: 'calculated' }, `${q.candidateId}: existing lawn minus known obstacles. Beds are drawn inside it in 02.`)); }
      else if (q.surface === 'hardscape') main.append(row('Role', 'path · boundary', { status: 'source' }, 'Not plantable. Planting areas end at its edge.'));
      else if (q.surface === 'building') main.append(row('Role', 'building · obstacle', { status: 'source' }, 'Not plantable. Opaque in the sun analysis.'));
      else main.append(row('Plantable', 'no', { status: 'calculated' }, q.surface === 'softscape' ? (q.softscapeType === 'Lawn' ? 'A lawn outside the plantable areas of Sections 3–5.' : 'An existing planting bed, kept as it is.') : 'Outside the modelled surfaces.'));
    } else main.append(row('Candidate', q.candidatePlantable ? `yes · ${q.candidateId}` : 'no', { status: 'calculated' }, `${sec}. Candidate = existing lawn minus known obstacles; not a planting bed.`));
    main.append(row('Elevation', q.elevation.value == null ? '—' : fmt(q.elevation.value, 2) + ' m', q.elevation.evidence, site01 ? null : model.doc.terrain.verticalDatum + ' · ' + model.doc.terrain.survey.label));
    main.append(row('Slope', q.slope.value == null ? '—' : `${fmt(q.slope.value)} % (${fmt(q.slope.degrees)}°)`, q.slope.evidence, q.aspect.value == null ? 'aspect: flat or not available' : `falls towards ${wind(q.aspect.value)} (${fmt(q.aspect.value, 0)}°)`));
    const P = q.proximity, d = (k) => (P[k].value == null ? '—' : fmt(P[k].value) + ' m');
    if (site01 && q.candidatePlantable) main.append(row('Trees', q.underCrownOf.length ? `under ${q.underCrownOf.length} crown${q.underCrownOf.length > 1 ? 's' : ''}` : 'open to the sky', P.treeCrown.evidence, `trunk ${d('treeTrunk')} · crown edge ${d('treeCrown')}`), row('Edges', `path ${d('path')} · building ${d('building')}`, P.path.evidence));
    if (site01) more.append(row('Position', `x ${fmt(q.x)} · y ${fmt(q.y)} m`, null, `${ll[1].toFixed(5)}°, ${ll[0].toFixed(5)}° · ${model.doc.terrain.verticalDatum} · ${model.doc.terrain.survey.label}`));
    const se = q.sunExposure;
    more.append(row('Sun exposure', se.value == null ? '—' : `${fmt(se.value)} h of ${fmt(se.windowHours)} h`, se.evidence, se.value == null ? se.evidence.uncertainty : `${SUN_DAYS.find((d) => d[0] === se.day)[1]}, ${se.variant}. Range ${fmt(se.bounds.allCanopy)}–${fmt(se.bounds.buildingsOnly)} h (all crowns opaque – buildings only). Clear sky.`));
    if (!site01 || q.surface === 'softscape') {
      more.append(row('Soil moisture', q.soilMoisture.value ?? '—', q.soilMoisture.evidence, q.soilMoisture.value == null ? 'no observation; not inferred from terrain' : q.soilMoisture.evidence.method));
      more.append(row('Soil pH', q.soilPH.value ?? '—', q.soilPH.evidence, q.soilPH.value == null ? 'no soil test' : q.soilPH.evidence.method));
      const sc = SOIL_FIELDS.map((f) => `${f.replace(/([A-Z])/g, ' $1').replace(' M', ' (m)').replace(' Pct', ' (%)').toLowerCase()} ${q.soilCharacteristics[f].value ?? '—'}`).join(' · ');
      more.append(row('Soil', SOIL_FIELDS.some((f) => q.soilCharacteristics[f].value != null) ? 'partly known' : '—', { status: SOIL_FIELDS.some((f) => q.soilCharacteristics[f].value != null) ? 'user_defined' : 'unknown' }, sc));
      inspectRows(design, q, more, row);
    }
    if (!site01 || !q.candidatePlantable) more.append(row('Distances', `path ${d('path')} · building ${d('building')}`, P.path.evidence, `tree trunk ${d('treeTrunk')} · crown edge ${d('treeCrown')}${q.underCrownOf.length ? ' (under ' + q.underCrownOf.length + ' crown' + (q.underCrownOf.length > 1 ? 's' : '') + ')' : ''} · fixed element ${d('fixed')}${P.fixed.positionUncertaintyM ? ' (±' + P.fixed.positionUncertaintyM + ')' : ''}`));
    if (site01) { const det = h('details', { class: 'pointmore', 'data-point-more': '' }, h('summary', {}, q.surface === 'softscape' ? 'Position and conditions at this point' : 'Position and readings at this point'), more, q.surface === 'softscape' ? h('small', {}, 'Conditions are evaluated over whole areas in 02 Spatial Design.') : null); det.open = !!renderInspector.more; det.addEventListener('toggle', () => { renderInspector.more = det.open; }); el.append(main, det); return; }
  } else {
    const ext = model.getDesignExtent(S.sel), sm = model.summarize(S.sel, { day: S.day, variant: S.variant, stepM: ext.areaM2 > 900 ? 1 : 0.5 });
    el.append(h('header', {}, h('div', {}, h('h3', {}, `Design extent · ${fmt(ext.areaM2, 0)} m²`), h('div', { class: 'sub' }, `${ext.ids.join(', ')}`)), close));
    const r = (o, d = 1) => (o.mean == null ? '—' : `${fmt(o.mean, d)} (${fmt(o.min, d)}–${fmt(o.max, d)})`);
    t.append(row('Sections', ext.sectionIds.map((s) => s.slice(-1)).join(', '), { status: 'source' }, 'existing lawn pieces; paths and site stay as they are'), row('Elevation', r(sm.elevation, 2) + ' m', { status: 'source' }), row('Slope', r(sm.slope) + ' %', { status: 'calculated' }),
      row('Sun exposure', r(sm.sunExposure) + ' h', { status: 'calculated' }, `${SUN_DAYS.find((d) => d[0] === S.day)[1]}, ${S.variant}; window ${sm.sunExposure.windowHours} h`), row('Under crowns', fmt(sm.underCrownFraction * 100, 0) + ' % of area', { status: 'calculated' }),
      row('To a path', r(sm.proximity.path) + ' m', { status: 'calculated' }), row('To a building', r(sm.proximity.building) + ' m', { status: 'calculated' }),
      row('Soil moisture', sm.soil.soilMoisture.knownFraction ? fmt(sm.soil.soilMoisture.knownFraction * 100, 0) + ' % known' : '—', { status: sm.soil.soilMoisture.knownFraction ? 'user_defined' : 'unknown' }, `unknown for ${fmt(sm.soil.soilMoisture.unknownFraction * 100, 0)} % of the area`),
      row('Soil pH', sm.soil.soilPH.knownFraction ? fmt(sm.soil.soilPH.knownFraction * 100, 0) + ' % known' : '—', { status: sm.soil.soilPH.knownFraction ? 'user_defined' : 'unknown' }, `unknown for ${fmt(sm.soil.soilPH.unknownFraction * 100, 0)} % of the area`));
    t.append(h('tr', {}, h('td', { colspan: 2 }, h('small', {}, `Area-weighted over ${sm.samples} samples at ${sm.stepM} m. Mean (min–max).`))));
  }
  el.append(t);
}

// ---------------------------------------------------------------- section
function drawSection() {
  if (S.view !== 'section' || !S.cut) { sectionApi = null; return; }
  const bar = $('#sectionBar'); bar.replaceChildren(h('span', { class: 'cap' }, 'Cut'));
  if (S.step !== 'compose') for (const p of model.sectionPresets()) bar.append(h('button', { class: 'btn', 'data-cut': p.id, 'aria-pressed': String(S.cutPreset === p.id), onclick: () => { S.cutPreset = p.id; S.cut = p.cut; scene.setCut(S.cut); drawSection(); writeUrl(); } }, p.label));
  bar.append(h('button', { class: 'btn', 'data-ve': '', 'aria-pressed': String(S.ve !== 1), title: 'Vertical exaggeration for reading relief; display only', onclick: () => { S.ve = S.ve === 1 ? 5 : 1; drawSection(); writeUrl(); } }, S.ve === 1 ? 'Vertical 1 : 1' : 'Vertical 5×'));
  const ro = h('span', { class: 'ro', id: 'sectionRead' }, 'drag A or A′ in the plan'); bar.append(ro);
  const svg = $('#sectionSvg'); const r = svg.getBoundingClientRect();
  sectionApi = renderSection(svg, model, S.cut, { ve: S.ve, width: Math.max(320, r.width), height: Math.max(160, r.height), selectedIds: S.sel, ...(S.step === 'compose' ? design.compose.sectionOptions() : {}) });
  svg.onpointermove = (e) => { const a = sectionApi && sectionApi.at(e.clientX); ro.textContent = a ? `${fmt(a.s)} m from A · ${fmt(a.z, 2)} m · ${a.label}${a.id ? ' · ' + a.id : ''}` : 'drag A or A′ in the plan'; scene.setMarker(a ? [a.x, a.y] : null); };
  svg.onpointerleave = () => { sectionApi && sectionApi.leave(); ro.textContent = 'drag A or A′ in the plan'; };
}
function bindHandle(e, k) {
  let drag = false;
  e.addEventListener('pointerdown', (ev) => { drag = true; e.setPointerCapture(ev.pointerId); ev.preventDefault(); });
  e.addEventListener('pointermove', (ev) => {
    if (!drag) return; const r = $('#c3d').getBoundingClientRect(), g = scene.groundAt(ev.clientX - r.left, ev.clientY - r.top); if (!g) return;
    const c = S.cut.slice(); c[k * 2] = g.x; c[k * 2 + 1] = g.y; if (Math.hypot(c[2] - c[0], c[3] - c[1]) < 4) return;
    S.cut = c; S.cutPreset = null; scene.setCut(c); cancelAnimationFrame(bindHandle.raf); bindHandle.raf = requestAnimationFrame(drawSection);
  });
  const end = () => { if (drag) { drag = false; writeUrl(); } }; e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end);
  e.addEventListener('keydown', (ev) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key]; if (!d) return; ev.preventDefault(); const c = S.cut.slice(); c[k * 2] += d[0]; c[k * 2 + 1] += d[1]; S.cut = c; S.cutPreset = null; scene.setCut(c); drawSection(); writeUrl(); });
}

// ---------------------------------------------------------------- pointer: clicks pick world geometry; drags belong to the camera
function bindPointer() {
  const c = $('#c3d'); let down = null;
  c.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now(), b: e.button }; });
  c.addEventListener('pointerup', (e) => {
    if (!down || down.b !== 0) { down = null; return; } const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (moved > 4) return;
    const r = c.getBoundingClientRect(); click(e.clientX - r.left, e.clientY - r.top, e.shiftKey);
  });
  c.addEventListener('pointermove', (e) => {
    if (e.buttons) return; cancelAnimationFrame(bindPointer.raf);
    bindPointer.raf = requestAnimationFrame(() => { const r = c.getBoundingClientRect(), g = scene.groundAt(e.clientX - r.left, e.clientY - r.top); const ro = $('#readout');
      if (!g || !model.inContext(g.x, g.y)) { ro.textContent = ''; return; }
      const cand = model.aCand.at(g.x, g.y), hard = !cand && model.aHard.at(g.x, g.y), soft = !cand && !hard && model.aSoft.at(g.x, g.y);
      ro.textContent = `${fmt(g.x)}, ${fmt(g.y)} · ${fmt(g.z, 2)} m · ${cand ? cand.id : hard ? 'paved' : soft ? (soft.type === 'Lawn' ? 'lawn' : 'bed') : 'ground'}`; });
  });
  c.addEventListener('pointerleave', () => { $('#readout').textContent = ''; });
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  // double-click: bring a lawn into view (and select it); in Beds, open the bed under the pointer for editing
  c.addEventListener('dblclick', (e) => { const r = c.getBoundingClientRect(); design.dblclick(scene.pick(e.clientX - r.left, e.clientY - r.top, { objects: false })); });
}
function click(px, py, shift) {
  // while designing, a click means the ground under the crowns. In 01 it means the ground and the plantable areas too: trees
  // and buildings answer only after their layer is selected in Layers (they stand in front of almost everything).
  const want = S.step === 'site' && !legacyNav ? ({ existingTrees: 'tree', buildings: 'building' })[design.siteObj] || null : null;
  const hit = scene.pick(px, py, { objects: S.step === 'site' && (legacyNav || !!want), only: want });
  if (design.click(hit, px, py)) return;
  if (!hit) { S.inspect = null; applyAll(); return; }
  if (hit.kind === 'ground') {
    const cand = model.aCand.at(hit.x, hit.y), selBefore = S.sel.join(',');
    if (cand && !legacyNav) design.pickLawn(cand.id, shift);              // click = this physical lawn; shift-click = add or remove it. A lawn cut by a section line is still one lawn.
    else if (cand && (shift || !S.sel.includes(cand.id) || S.sel.length > 1)) { // reference navigation: click = this piece; shift-click = add or remove
      if (shift) { const cur = new Set(S.sel); cur.has(cand.id) ? cur.delete(cand.id) : cur.add(cand.id); S.sel = model.candidates.map((k) => k.id).filter((i) => cur.has(i)); } else S.sel = [cand.id];
    }
    // Site: a click selects and reads the point (as in Phase 01). While designing, a click that changes the selection only selects, so the
    // inspector does not drop over the drawing; a click on what is already selected reads that point. In Beds a click never opens it.
    S.inspect = S.step === 'beds' || (S.step !== 'site' && !legacyNav && (shift || S.sel.join(',') !== selBefore)) ? null : { point: [hit.x, hit.y] };
  } else S.inspect = { id: hit.id };
  applyAll();
}
function bindKeys() {
  addEventListener('keydown', (e) => {
    if (design.key(e)) return;
    if (e.target.matches('input, select, textarea, .handle') || e.metaKey || e.ctrlKey) return;
    if (e.key === 'Escape') { if (S.inspect) S.inspect = null; else if (S.layersOpen) S.layersOpen = false; else S.sel = []; applyAll(); }
    else if (e.key === '1') setView('axo', true); else if (e.key === '2') setView('plan', true); else if (e.key === '3') setView('section', true);
    else if (e.key === 'f' || e.key === 'F') fit(); else if (e.key === 'r' || e.key === 'R') resetAll(); else if (e.key === 'l' || e.key === 'L') $('#btnLayers').click();
  });
}

// ---------------------------------------------------------------- URL <-> state (every picture of the model has an address)
function camFromUrl() { if (!Q.has('zoom')) return null; return { az: +Q.get('az'), el: +Q.get('el'), zoom: +Q.get('zoom'), x: +Q.get('cx'), y: +Q.get('cy'), z: Q.has('cz') ? +Q.get('cz') : undefined }; }
function readUrl() {
  if (Q.get('view')) S.view = Q.get('view');
  if (S.view === 'section' && !legacyNav && Q.get('step') !== 'compose') S.view = 'plan';      // R3.1 offers Plan and Axo; an old address that names the section view opens the plan (it had no way out and hid the command bar)
  if (Q.has('base')) { const on = new Set(Q.get('base').split(',').filter(Boolean)); for (const k of Object.keys(S.base)) S.base[k] = on.has(k); }
  if (Q.get('env')) for (const p of Q.get('env').split(',')) { const [id, o, m] = p.split(':'); if (ENV_LAYERS.some((l) => l.id === id)) S.env[id] = { opacity: o ? +o : 0.85, ...(m === 'c' ? { mode: 'continuous' } : {}) }; }
  for (const k of ['day', 'variant', 'target', 'trees', 'solo']) if (Q.get(k)) S[k] = Q.get(k);
  if (Q.get('north') === 'up') S.planNorth = true; else if (Q.get('north') === 'mall') S.planNorth = false;
  if (SCOPES.some((s) => s[0] === Q.get('scope'))) S.scope = Q.get('scope'); if (Q.get('focus') === 'site') S.focus = 'site';
  if (S.target && !PROX_TARGETS.some((q) => q[0] === S.target)) S.target = 'path';
  if (Q.get('sel')) { S.sel = model.resolveCandidateIds(Q.get('sel').split(',')); if (!legacyNav) S.sel = design.ws.lawnIds(S.sel); }
  if (Q.get('at')) { const [x, y] = Q.get('at').split(',').map(Number); S.inspect = { point: [x, y] }; }
  if (Q.get('obj')) S.inspect = { id: Q.get('obj') };
  if (Q.get('cut')) { const c = Q.get('cut').split(','); if (c.length === 4) { S.cut = c.map(Number); S.cutPreset = null; } else { const p = model.sectionPresets().find((q) => q.id === c[0]); if (p) { S.cut = p.cut; S.cutPreset = p.id; } } }
  if (Q.get('ve')) S.ve = +Q.get('ve'); if (Q.get('layers') === '1') S.layersOpen = true;
  if (['conditions', 'beds', 'mix'].includes(Q.get('step'))) S.step = Q.get('step');
  if (Q.get('step') === 'overlay') { S.step = 'beds'; S.zones = true; }      // an address of the earlier Overlay step opens Beds with the Zones view
  if (Q.get('zones') === '1') S.zones = true;
  if (S.step !== 'site' && !Q.get('view')) S.view = 'plan';      // a page opened inside a design step starts in the plan unless its address says otherwise
  if (Q.get('dl')) for (const k of Q.get('dl').split(',')) { const off = k.startsWith('-'), id = off ? k.slice(1) : k; if (['classes', 'grid', 'beds', 'overlay'].includes(id)) S.dl[id] = !off; }
}
function writeUrl() {
  if (!scene) return; const p = new URLSearchParams(), c = scene.getCamera();
  if (S.view !== 'axo' || S.step !== 'site') p.set('view', S.view);
  if (JSON.stringify(S.base) !== JSON.stringify(BASE_DEFAULT)) p.set('base', Object.keys(S.base).filter((k) => S.base[k]).join(','));
  const env = Object.entries(S.env).map(([k, v]) => `${k}:${v.opacity}${v.mode === 'continuous' ? ':c' : ''}`).join(','); if (env) p.set('env', env);
  if (env && S.scope !== 'plantable') p.set('scope', S.scope); if (S.focus !== 'planting') p.set('focus', S.focus);
  if (S.env.sunExposure) { p.set('day', S.day); p.set('variant', S.variant); } if (S.env.proximity) p.set('target', S.target);
  if (S.trees !== 'veil') p.set('trees', S.trees); if (S.solo) p.set('solo', S.solo); if (S.sel.length) p.set('sel', S.sel.join(','));
  if (S.inspect?.point) p.set('at', S.inspect.point.map((v) => v.toFixed(2)).join(',')); if (S.inspect?.id) p.set('obj', S.inspect.id);
  if (S.view === 'section') { p.set('cut', S.cutPreset || S.cut.map((v) => v.toFixed(2)).join(',')); if (S.ve !== 1) p.set('ve', S.ve); }
  if (S.layersOpen) p.set('layers', '1'); if (S.planNorth) p.set('north', 'up');
  if (S.step !== 'site' || (releasedPage() && !(design && design.intro && design.intro.open))) p.set('step', S.step);      /* the released pages open at the Intro when no stage is named: inside them, 01 is named too, so a reload stays there */ if (S.step === 'beds' && S.zones) p.set('zones', '1'); if (Object.keys(S.dl).length) p.set('dl', Object.entries(S.dl).map(([k, v]) => (v ? k : '-' + k)).join(','));
  if (scene._userMoved) { p.set('az', c.az.toFixed(1)); p.set('el', c.el.toFixed(1)); p.set('zoom', c.zoom.toFixed(3)); p.set('cx', c.x.toFixed(1)); p.set('cy', c.y.toFixed(1)); p.set('cz', c.z.toFixed(1)); }
  for (const k of ['ui', 'motion', 'data', 'preserve', 'store', 'nav', 'harness', 'layers', 'project']) if (Q.has(k)) p.set(k, Q.get(k)); if (Q.get('intro') === '0') p.set('intro', '0');   // layers: which knowledge the page was opened with stays in the address, so that a reload does not load more
  const s = p.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
}

// ---------------------------------------------------------------- programmatic view API (tests, screenshots, later phases)
function viewApi() {
  return {
    state: () => JSON.parse(JSON.stringify({ ...S, inspect: S.inspect ? { id: S.inspect.id || null, point: S.inspect.point || null } : null })),
    set(patch) { for (const [k, v] of Object.entries(patch)) { if (k === 'view') S.view = v; else if (k === 'base') Object.assign(S.base, v); else if (k === 'env') S.env = v; else if (k === 'sel') S.sel = model.resolveCandidateIds(v); else if (k === 'inspect') S.inspect = v; else if (k in S) S[k] = v; } applyAll(); scene.renderNow(); return this.state(); },
    setView, fit, reset: resetAll, camera: () => scene.getCamera(), setCamera: (c) => { scene.setCamera(c); scene._userMoved = true; scene.renderNow(); }, home: () => { scene.setCamera(homeCamera()); scene._userMoved = false; scene.renderNow(); },
    screenOf: (x, y, z) => scene.project(x, y, z ?? scene.zAt(x, y)).slice(0, 2), pickAt: (px, py) => scene.pick(px, py), groundAt: (px, py) => scene.groundAt(px, py),
    stats: () => scene.stats(), section: () => sectionApi && { lengthM: sectionApi.profile.lengthM, bearingDeg: sectionApi.profile.bearingDeg, runs: sectionApi.profile.runs, trees: sectionApi.profile.trees.length, pxPerM: sectionApi.pxPerM, ve: sectionApi.ve },
    scene: () => scene,
    display: () => JSON.parse(JSON.stringify(display)), setPlanNorth,
  };
}
main().catch((e) => { console.error(e); app.dataset.ready = 'error'; document.body.append(h('pre', { style: 'position:fixed;left:20px;bottom:20px;color:#b00;white-space:pre-wrap;max-width:80%' }, String(e.stack || e))); });
