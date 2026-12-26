// R3.1 · 05 OVERVIEW: the committed design, looked at. Read only.
//
// The same site model, camera and plant forms as the other stages; nothing is placed, moved or computed here.
//
//   what is shown   the COMMITTED placement of Composition (src/place/project.js): assignments whose state is "placed".
//                   A trial, an out-of-date result and an assignment without a placement are not drawn and are in no
//                   count; the page says how many were left out.
//   focus           one bed that holds committed plants (the bed last looked at in Composition, else the first one), or
//                   the whole site. A focus is a place for the camera: it filters nothing.
//   the year        Jan to Dec, played or picked. The instances are the same all year: same ids, positions and counts. Only
//                   their drawing changes, and only from what is on record for the plant (flowering months given as months;
//                   leaf drop where a source records the plant as deciduous). A plant without a monthly record is drawn
//                   neutral all year, and the page says so. Nothing is forecast.
//   the drawing     the Plant Geometry Renderer (src/plantgeo): every committed plant as real geometry at its own place,
//                   height and spread, in one of two drawing styles. This file only hands it the committed list (the
//                   adapter in syncScene); it places, counts and sizes nothing. 'Footprints' brings the working drawing
//                   of Composition back. A plant without a recorded height stands at a visual estimate that is said on
//                   the page and can be switched off; no record, count or export reads it.
//   Realistic       the same drawing seen low.
//                   It is not photoreal and says so. Per plant identity the designer can confirm the approximate form or
//                   attach a photo (kept for the session; only its name is saved). No model matches anything.
//   Design Tour     the camera of this scene moved from the whole site to a bed, its planted community and a close-up
//                   (src/overview/tour.js); on request the canvas is recorded for one run (WebM). No plant is touched.
//   export          one entry, three classes. Everything written is the committed design; coordinates are the site's local
//                   metres and are labelled as such, never as WGS84. No share link is made.
//
// The shell (src/design/ui.js) calls: enter(from), leave(), render(), afterRender(), resized(), pick(hit) -> bool,
// paintKey() -> string, paintBed(g, P, bed, path, add), api().
import { toMP } from '../design/geomops.js';
import { plantFacts } from '../mix/facts.js';
import { glyph } from '../mixui/forms.js';
import { PlantLayer, symbolSvg } from '../compose/plants3d.js';
import { PlantRenderer, STYLES } from '../plantgeo/renderer.js';
import { habitOf } from '../plantgeo/species.js';
import { topBar } from '../project/flow.js';
import { plantRef, refFigureHtml, nameLinesHtml, cap1, thumbAt } from '../mix/plantref.js';
import { renderLayerTree, layerHidden } from '../project/layers.js';
import { DesignTour, CanvasRecorder, recordSupport, mixCam } from './tour.js';
import { renderStats, runStats, statsOf, schemesOf } from './review.js';
import { axisOf } from '../project/sites.js';
import { sunAt } from '../site/light.js';

// THE EXAMPLE'S RENDER (2026-12-13): the Main Mall design in early May, rendered into the photograph of the site: its camera
// matched to the site model, the design's 3D drawn from it, the planting painted inside the beds by an image model, every
// other pixel the photograph (assets/demo/CREDITS.md). Only the Example carries one; the Tool has no render service, so its
// Render stays off. Shown after Render, once every plant reference is confirmed: the last step of the workflow.
const EXAMPLE_RENDER = { space: 'mainmall', w: 2400, h: 1600, src: 'assets/demo/main-mall-render-may-1600.jpg',
  srcset: 'assets/demo/main-mall-render-may-1600.jpg 1600w, assets/demo/main-mall-render-may-2400.jpg 2400w',
  alt: 'The UBC Main Mall planting design in early May, rendered into a photograph of the site',
  photo: 'https://commons.wikimedia.org/wiki/File:UBC-Main-Mall.jpg', licence: 'https://creativecommons.org/licenses/by-sa/4.0' };
const ARROW_L = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8H3.5M7.5 3.8 3.3 8l4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function initOverviewUI(ui) { return new OverviewUI(ui); }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], MON = MONTHS.map((m) => m.slice(0, 3));
const VIEWS = [['plan', 'Plan'], ['axo', 'Axo'], ['realistic', 'Realistic']];
const STYLE_NAME = { A: 'Fine-line', B: 'Soft illustrated' }, HABIT_WORD = { species: 'Habit of this species · parametric', genus: 'Habit borrowed from its genus', form: 'General growth form' };
const KIND = { area_fill: 'Area', points: 'Pattern', row: 'Row' };
const kindOf = (a) => (a && a.pattern === 'points' && a.points && a.points.source === 'supplied' && a.options && a.options.single === true ? 'One plant' : KIND[a.pattern] || a.pattern);
// recorded flower colour words -> the muted tone of the same family (the tones of src/mixui/forms.js)
const FLOWER = { white: '#c9c4a6', cream: '#cfc59c', pink: '#bd98ab', red: '#b48c98', purple: '#a89ab9', violet: '#a89ab9', blue: '#9aa8c0', yellow: '#c3b57e', orange: '#c6a46a', bronze: '#b89c74' };
const LEAF = '#9fb38f', REST = '#cfc9b2', NEUTRAL = '#b7bcb0';
// TONE · the colours of the toned drawing (style B), where a plant is a body in light and not a line on paper. The same
// records as the line drawing, in fuller natural tones: a recorded flower colour word, a recorded foliage colour word, a
// recorded fall colour. What no source records does not change: a plant with no fall colour on record stays in leaf colour
// in October, and one with no flowering record never flowers. The small shift of green between species (from the id) only
// tells neighbours apart; it claims nothing about the plant.
const T_FLOWER = { white: '#f3f0e2', cream: '#efe2b4', pink: '#dc8fae', rose: '#d67c98', red: '#c4504c', magenta: '#c0508e', purple: '#8d6bb8', violet: '#8468c2', lavender: '#a892d0', lilac: '#b39ad2', blue: '#6c8fcc', yellow: '#e6c83e', gold: '#e2b534', orange: '#e2953a', bronze: '#b5803f', brown: '#9a7350', green: '#a9bf72', maroon: '#8e4458' };
const T_LEAF = { Tree: '#6d9358', Shrub: '#67895a', Grass: '#93ab63', Perennial: '#7b9f62', Fern: '#6c9a58', Groundcover: '#789a60' };
const T_FOLIAGE = { 'dark green': '#52774a', 'blue-green': '#7fa093', blue: '#86a3a0', grey: '#a3b39c', gray: '#a3b39c', silver: '#b3c0ae', 'grey-green': '#93a88c', 'gray-green': '#93a88c', yellow: '#b9c25c', chartreuse: '#b3c458', gold: '#c5bd5a', purple: '#7d5c70', burgundy: '#7c4d58', red: '#99574e', bronze: '#8f7a52', variegated: '#9db583' };
const T_FALL = { yellow: '#d9b440', gold: '#d6a838', orange: '#d68a3a', red: '#b9483c', scarlet: '#c0432f', crimson: '#a83a44', purple: '#84506a', burgundy: '#883f4c', bronze: '#a9793e', brown: '#a07a4c', russet: '#a8643a' };
const T_FALL_ANY = '#cfa244', T_STRAW = '#cdbb86', T_REST = '#b9a67c';
const hx = (c) => { const n = parseInt(String(c).slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }, toHex = (v) => '#' + v.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
const blend = (a, b, t) => { const A = hx(a), B = hx(b); return toHex(A.map((x, i) => x + (B[i] - x) * t)); };
const hueOf = (id) => { let h = 2166136261; for (const ch of String(id || '')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };
const wordIn = (table, words) => { for (const w of words || []) { const k = String(w).toLowerCase().trim(); if (table[k]) return table[k]; for (const part of k.split(/[\s,/-]+/)) if (table[part]) return table[part]; } return null; };
export function toneOf(info, month, look) {
  const t = hueOf(info.plantId || info.latin || info.memberId), base = wordIn(T_FOLIAGE, info.foliage) || T_LEAF[info.form] || T_LEAF.Perennial;
  // neighbours of one form differ a little: towards a yellower or a bluer green, and lighter or deeper
  let leaf = blend(blend(base, t < 0.5 ? '#a8b45a' : '#5f8f78', Math.abs(t - 0.5) * 0.5), t * 7 % 1 < 0.5 ? '#3f5f3c' : '#b9c98f', 0.12);
  const fallRec = info.fall ? (typeof info.fall === 'string' ? wordIn(T_FALL, info.fall.split(/[\s,;/]+/)) || T_FALL_ANY : T_FALL_ANY) : null;
  // a fall colour on record: turning in September, full in October and November (the months the region calls fall)
  if (fallRec && month >= 8 && month <= 10 && look.state !== 'rest') leaf = blend(leaf, fallRec, month === 8 ? 0.35 : 0.9);
  /* at rest (winter, not evergreen): straw or tan. Quiet (outside the season of growth on record, not yet winter): fading, part of its green kept */
  if (look.state === 'rest') leaf = info.form === 'Grass' ? T_STRAW : T_REST; else if (look.state === 'quiet') leaf = blend(leaf, info.form === 'Grass' ? T_STRAW : T_REST, 0.58);
  const flower = look.state === 'flower' || look.state === 'season' ? wordIn(T_FLOWER, info.flowerColours) || (info.form === 'Grass' ? '#d8c99a' : look.color) : null;
  return { leaf, flower: flower && look.state === 'season' ? blend(flower, '#e9e4d2', 0.3) : flower, fall: !!(fallRec && month >= 8 && month <= 10) };
}
// The camera of the drawing. A fit may reach FIT_ZOOM px per metre (a bed fills the free part of the window); a close-up
// and the zoom reach MAX_ZOOM, where the renderer draws a plant of 0.5 m at its close level of detail. CLOSE_EL: the
// elevation of a close-up (the Plant Representation Lab looks from 28 degrees above the ground).
const FIT_ZOOM = 240, MAX_ZOOM = 640, CLOSE_EL = 28, SUN_HOUR = 14, SUN_MIN = 24;
// DESIGN TOUR · the steps of a tour, how many beds one tour visits, and what ends or pauses it (an action that sets its own
// camera ends it; a hand on the camera pauses it)
const TOUR_STEPS = [['site', 'Site'], ['bed', 'Bed'], ['community', 'Community'], ['close', 'Close-up']], TOUR_BEDS = 4, TOUR_END = ['scale', 'lens', 'estimate'], TOUR_PAUSE = ['fit', 'zoom', 'export', 'fullscreen'];
const NO_REC = 'This browser cannot record the canvas.';
const sizeWord = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' kB');
const STATE_WORD = { flower: 'In flower (month on record)', season: 'In its flowering season (season on record, no month)', leaf: 'In leaf', quiet: 'Outside its recorded season of active growth', rest: 'Leafless (recorded as deciduous)', none: 'No flowering record · drawn neutral' };
// R3.2 · a record that names a SEASON (not months) is drawn for the three months of that season, paler than a month on
// record, and is always called a season record. Winter is December to February, as the knowledge base reads it.
const SEASON_OF = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'];
const HERB = ['Perennial', 'Grass', 'Fern', 'Groundcover'];
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const short = (n) => String(n || '').split(' · ')[0].replace(/ var\..*$/, '');
const int = (n) => (Number.isFinite(+n) && n !== '' && n !== null ? Number(n).toLocaleString('en') : String(n ?? ''));
const plural = (n, one, many = one + 's') => `${int(n)} ${n === 1 ? one : many}`;
const f1 = (n) => Number(n).toFixed(1), f2 = (n) => Number(n).toFixed(2), n3 = (v) => Math.round(v * 1000) / 1000;
const word = (s) => String(s || '').replace(/[_-]+/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const ringOf = (x, y, r, n = 28) => { const o = []; for (let i = 0; i <= n; i++) o.push([x + Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r]); return o; };
const csvCell = (v) => { v = v === null || v === undefined ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const EMPTY = () => ({ asg: [], plants: [], trial: 0, stale: 0, open: 0, left: [], beds: new Map(), species: new Map(), bedOf: new Map() });

// How one member is drawn in one month (0..11). Only what is on record changes the drawing.
export function lookOf(info, month) {
  const rec = info.flowering, winter = month === 11 || month <= 1, S = SEASON_OF[month], sea = !rec && Array.isArray(info.seasons) && info.seasons.length ? info.seasons : null, grow = Array.isArray(info.growth) && info.growth.length ? info.growth : null;
  if (rec && rec[month]) return { state: 'flower', color: info.flowerTone || info.color, opacity: 1 };
  if (sea && sea.includes(S)) return { state: 'season', color: info.flowerTone || '#c4b6c2', opacity: 0.9 };
  if (winter && info.evergreen === false) return { state: 'rest', color: REST, opacity: 0.62 };
  // a herbaceous plant outside the season of active growth a source records for it: drawn quiet, never removed (it is still planted there)
  if (grow && !grow.includes(S) && info.evergreen !== true && HERB.includes(info.form)) return { state: 'quiet', color: REST, opacity: 0.7 };
  if (rec || sea) return { state: 'leaf', color: info.form === 'Perennial' ? LEAF : info.color, opacity: 1 };
  return { state: 'none', color: info.form === 'Perennial' ? NEUTRAL : info.color, opacity: 1 };
}

class OverviewUI {
  constructor(ui) {
    this.ui = ui; this.panel = null; this.sel = null; this.layersOpen = false; this.playing = false; this.timer = null; this.modal = null; this.layer = null; this.D = EMPTY(); this.shown = []; this.photos = new Map(); this._mi = new Map(); this._fit = 0; this._fitDone = 0; this.camBefore = null; this.lastDownload = null; this._bl = new Map(); this.loadError = null; this.pendingPhoto = null; this.geo = null; this._geoKey = null; this._hab = new Map(); this.displayOpen = false; this.noHeight = 0; this._light = false; this._ms = 16; this._run = 0; this._drawnAt = 0;
    this._tone = new Map(); this.tour = null; this.tourSeasons = false; this._tourFrom = null; this._cmpCam = null; this._sceneView = null; this._recSup = null;
    this._dom();
  }
  get on() { return this.ui.S.step === 'overview'; }
  get cmp() { return this.ui.compose; }
  get P() { return this.cmp ? this.cmp.P : null; }
  get o() { return this.ui.project.d.overview; }
  get assets() { const a = this.ui.project.d.assets; a.confirmed = a.confirmed || {}; a.photos = a.photos || {}; a.noSystem = a.noSystem || {}; return a; }
  // a plant's reference for this project: the designer's own photo (kept in this browser with the project's files), else the
  // system photo on record (unless the designer set it aside), else none. Nothing here leaves the browser or changes the knowledge base.
  refState(plantId) { const A = this.assets, ph = A.photos[plantId], own = ph ? (ph.att ? this.ui.project.urlOf(ph.att) : this.photos.get(plantId)) || null : null, st = this.ui.mix && this.ui.mix.store, sys = plantRef(st, plantId), sysOn = !!sys.photo && !A.noSystem[plantId], c = A.confirmed[plantId] || null;
    return { own: ph || null, ownUrl: own, sys, sysOn, kind: ph ? 'own' : sysOn ? 'system' : 'form', confirmed: c, store: st }; }
  plantRec(plantId, info) { let p = null; try { p = this.ui.mix.store.plant(plantId); } catch { p = null; } return p || { name: (info && info.latin) || plantId, commonNames: info && info.common ? [info.common] : [] }; }
  // the month drawn: the one the designer picked (saved with the project); until one is picked, July, when the planting stands in growth
  get month() { const m = this.o.month; return Number.isInteger(m) && m >= 0 && m < 12 ? m : 6; }
  get view() { return VIEWS.some((v) => v[0] === this.o.view) ? this.o.view : 'axo'; }
  get focus() { return this.o.focus || 'site'; }
  // R3.3 · REPRESENTATION. Plan is the technical drawing. Axo and Realistic draw the planting as plants: no footprint circle,
  // no selection ring, a quiet bed edge, the site as pale context. 'Footprints' brings the working drawing of Composition
  // back (the circle of every plant's real spread): the same plants, the same places, another way of drawing them.
  get footprints() { return !!this.o.footprints; }
  get landscape() { return !this.footprints; }
  // PLAN in Overview is the plan of Composition: the Community Plan (the same drawing component, colours and short names),
  // or the Individual plan (every plant at its position and spread). Chosen in Display; kept with the project.
  get planDraw() { return this.o.planDraw === 'individual' ? 'individual' : 'community'; }
  get cplanOn() { return this.view === 'plan' && !this.real && this.planDraw === 'community' && !!(this.cmp && this.cmp.cplanGuest); }
  get style() { return this.o.style === 'A' ? 'A' : 'B'; }     // the toned drawing is how a planting is first seen; the line drawing is one click away
  // a plant without a recorded height: stands at a visual estimate (said on the page), or lies as ground foliage
  get estimate() { return this.o.estimate !== false; }
  get close() { return this.o.scale === 'close' && !!this.focusBed() && !this.real; }
  // REALISTIC is a separate output: a photo-level render made from the committed design and the plant references the
  // designer confirmed. It is not a camera of the 3D drawing. While no image generation is connected it says so and draws nothing.
  get real() { return this.view === 'realistic'; }
  // the lens of Axo: orthographic (the drawing as measured) or, by choice, a perspective on the same geometry
  get lens() { return this.o.lens === 'persp' && this.view === 'axo' && this.landscape; }
  // THE LIGHT · 3D in the toned drawing stands in the sun (src/site/light.js). Where the sun stands is astronomy for the site's
  // latitude: the middle of the month, two in the afternoon by the sun; in midwinter the hour moves towards noon until the
  // sun clears SUN_MIN degrees, so the drawing is never one long shadow. m may be fractional (the sun glides between months).
  get lit() { return this.on && this.view === 'axo' && this.landscape && !this.real && !this.cplanOn && this.style === 'B' && this.o.light !== false; }
  sunOf(m) {
    const g = this.ui.model.doc.georef || {}, lat = (g.siteLonLat || g.originLonLat || [0, 49.26])[1], day = ((m % 12) + 12) % 12 * 30.4375 + 15; let hour = SUN_HOUR, s = sunAt(lat, day, hour);
    while (s.el < SUN_MIN && hour > 12.01) { hour = Math.max(12, hour - 0.1); s = sunAt(lat, day, hour); }
    return { az: s.az, el: Math.max(s.el, 6), hour };
  }
  // what the light of the drawing is, said in words (the month's tooltip): a drawn sun, not a reading
  sunWord(m) { const h = this.sunOf(m).hour, hh = Math.floor(h + 1e-6), mm = Math.round((h - hh) * 60); return `Sun drawn for mid-${MONTHS[m]}, ${((hh + 11) % 12) + 1}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${hh >= 12 ? 'pm' : 'am'} solar time`; }
  // leaves on the deciduous crowns of the site by month: only how much light their shadow lets through (bare from December to February)
  leafOf(m) { const L = [0, 0, 0.25, 0.7, 1, 1, 1, 1, 1, 0.8, 0.35, 0], a = Math.floor(((m % 12) + 12) % 12), f = m - Math.floor(m); return L[a] + (L[(a + 1) % 12] - L[a]) * f; }
  applyLight(m = this.month) {
    const sc = this.ui.scene, on = this.lit; if (!this._caster) this._caster = (c, texel) => { const g = this.geo; if (g && g.group.visible) g.depthPass(c, texel); };
    if (!on) { this.motionStop(); this._sunM = null; if (sc.lit) { sc.setLit(false); sc.sunCasters.delete(this._caster); } sc.setReveal(null); sc.setRevealColumns(null); return; }
    sc.onLit = (lit) => { if (this.geo) this.geo.setLit(lit ? sc.sunDir : null); };
    sc.sunCasters.add(this._caster);
    // a new month: the sun glides to it (the opening, while it runs, holds the sun itself and ends on the month shown)
    if (!this._op) { if (this._sunM == null || this.still || !sc.lit) this.sunSet(m); else if (m !== this._sunGoal) this.glide(m); }
    this._sunGoal = m; sc.setLit(true);
    // the crowns of the site open over the beds that hold the design (scene.setReveal): the planting is the subject
    const beds = this.bedsWith(); sc.setReveal(beds.map((b) => b.geometry), beds.map((b) => b.bedId + ':' + b.revision).join('|'));
    // and in front of what stands tall in it (the four tallest plants over 2.5 m: a new tree is seen whole from any side)
    sc.setRevealColumns((this.drawn || []).filter((q) => q.heightM >= 2.5).sort((a, b) => b.heightM - a.heightM).slice(0, 4).map((q) => ({ x: q.x, y: q.y, r: q.radiusM + 0.5, top: q.heightM })));
  }
  // ---- motion of the light. None of it with reduced motion, and none of it changes what is drawn once it has ended.
  get still() { const sc = this.ui.scene; return !!(sc.opts && sc.opts.noMotion) || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
  sunSet(f, at = null) { const sc = this.ui.scene, s = at || this.sunOf(f); sc.setSun(s.az, s.el); sc.setLeaf(this.leafOf(f)); this._sunM = f; }
  // the sun GLIDES from the month shown to the month asked for, the short way round the year
  glide(m) {
    const from = this._sunM; let d = (((m - from) % 12) + 12) % 12; if (d > 6) d -= 12; cancelAnimationFrame(this._gl || 0); this._gl = 0; if (!d) return;
    const t0 = performance.now(), dur = 420 + 260 * Math.min(2, Math.abs(d)), step = () => { this._gl = 0; if (!this.lit || this._op) return; const t = Math.min(1, (performance.now() - t0) / dur); this.sunSet(t < 1 ? from + d * t * t * (3 - 2 * t) : m); if (t < 1) this._gl = requestAnimationFrame(step); };
    this._gl = requestAnimationFrame(step);
  }
  // THE OPENING of the lit drawing, once per visit: the sun comes round from the morning to where it stands for the month,
  // and the planting stands up under it from the middle outwards. It is a way in to the drawing: no plant is grown or
  // forecast by it, and when it ends the drawing is exactly the one that opens without it.
  opening() {
    const sc = this.ui.scene, geo = this.geo; if (this._opened || !this.lit || !geo || !geo.group.visible || !this.drawn || !this.drawn.length) return; this._opened = true; if (this.still) return;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const q of this.drawn) { const x = q.x - sc.cx, z = -(q.y - sc.cy); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, far = Math.hypot(x1 - x0, z1 - z0) / 2 + 0.5, front = Math.max(2.5, far * 0.5), m = this.month, end = this.sunOf(m);
    const g = this.ui.model.doc.georef || {}, lat = (g.siteLonLat || g.originLonLat || [0, 49.26])[1], day = m * 30.4375 + 15; let h0 = 7.5; while (h0 < end.hour - 1.5 && sunAt(lat, day, h0).el < 10) h0 += 0.25;
    // it waits for the page to come to rest (a frame that follows the one before it closely; the first load is busy), then runs by the clock
    let t0 = 0, last = performance.now(); const born = last, dur = 2600, out = (t) => 1 - Math.pow(1 - t, 3);
    const step = () => { this._op = 0; if (!this.lit || this.geo !== geo) return this.motionStop(); const now = performance.now();
      if (!t0) { if (now - last < 60 || now - born > 1800) t0 = now; else { last = now; sc.requestRender(); this._op = requestAnimationFrame(step); return; } }
      const t = Math.min(1, (now - t0) / dur);
      if (t >= 1) { geo.setGrow(0, 0, Infinity); this.sunSet(this.month); sc.requestRender(); return; }
      const s = sunAt(lat, day, h0 + (end.hour - h0) * out(t)); this.sunSet(m, { az: s.az, el: Math.max(s.el, 6) }); geo.setGrow(cx, cz, (far + front) * out(Math.min(1, t / 0.86)), front); sc.requestRender(); this._op = requestAnimationFrame(step); };
    { const s = sunAt(lat, day, h0); this.sunSet(m, { az: s.az, el: Math.max(s.el, 6) }); } geo.setGrow(cx, cz, 0, front); this._op = requestAnimationFrame(step);
  }
  motionStop() { if (this._gl) cancelAnimationFrame(this._gl); if (this._op) cancelAnimationFrame(this._op); this._gl = this._op = 0; if (this.geo) this.geo.setGrow(0, 0, Infinity); }
  sceneTheme() { return this.landscape && !(this.focusBed() && this.o.context === 'site') ? 'landscape' : 'design'; }
  // CONTEXT · the planted community is the subject: the existing trees, the buildings and the contours are left out of THIS
  // view until 'Site context' asks for them (at every scale: whole site, a bed, a close-up), and while one bed is looked
  // at the plants of the other beds step back. It is a way of drawing: the site, the Layers and every count stay as they are.
  get isolating() { return !!this.focusBed() && this.o.context !== 'site'; }
  contextVis(vis) { if (!this.on || !this.isolating) return; vis.existingTrees = false; vis.buildings = false; vis.contours = false; }
  focusBed() { const f = this.focus; return f === 'site' || !this.P ? null : this.P.out.beds.find((b) => b.bedId === f) || null; }

  // ---------------------------------------------------------------- the page elements (built once; filled by render)
  _dom() {
    const ui = this.ui, mk = (tag, id, label = null) => { const e = document.createElement(tag); e.id = id; e.className = 'ov'; e.hidden = true; if (label) e.setAttribute('aria-label', label); ui.app.append(e); return e; };
    this.top = mk('div', 'ovwtop'); this.left = mk('aside', 'ovwleft', 'Layers (read only)'); this.right = mk('aside', 'ovwright', 'Plants'); this.season = mk('div', 'ovwseason', 'The year'); this.noteEl = mk('div', 'ovwnote'); this.realEl = mk('section', 'ovwreal', 'Realistic rendering'); this.modalEl = mk('div', 'ovwmodal'); this.toastEl = mk('div', 'ovwtoast'); this.toastEl.setAttribute('role', 'status');
    // the Realistic View starts under the bar, however tall it is: at narrow widths the stage bar wraps to two rows
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { const h = this.top.offsetHeight; if (h > 0) this.realEl.style.setProperty('--rtop', h + 'px'); }).observe(this.top);
    const head = this.head = document.createElement('div'); head.className = 'ovhead';      // the one top bar of the product (src/project/flow.js), filled by renderBar
    this.bar = document.createElement('div'); this.bar.className = 'ovbar'; this.top.append(head, this.bar);
    this.season.innerHTML = `<div class="trow" data-ovw-tour></div><div class="srow"><button type="button" class="play" data-ov="play" data-ovw-play aria-label="Play the year">▶</button><input type="range" min="0" max="11" step="1" value="0" data-ovw-range aria-label="Month"><b data-ovw-month></b></div>
<div class="months" role="group" aria-label="Pick a month">${MON.map((m, i) => `<button type="button" data-ov="month" data-m="${i}" data-ovw-m="${i}" title="${MONTHS[i]}">${m}</button>`).join('')}</div>
<div class="skey" data-ovw-key></div>`;
    this.range = this.season.querySelector('[data-ovw-range]'); this.range.addEventListener('input', () => this.setMonth(Number(this.range.value)));
    for (const root of [this.top, this.left, this.right, this.season, this.noteEl, this.realEl, this.modalEl]) {
      root.addEventListener('click', (e) => { const t = e.target.closest('[data-ov]'); if (!t || t.disabled) { if (root === this.modalEl && e.target.classList.contains('modal-back')) this.run('closeModal'); return; } e.preventDefault(); this.run(t.dataset.ov, t.dataset, t); });
    }
    this.file = document.createElement('input'); this.file.type = 'file'; this.file.accept = 'image/*'; this.file.hidden = true; this.file.id = 'ovwfile'; ui.app.append(this.file);
    this.file.addEventListener('change', () => { const f = this.file.files[0]; this.file.value = ''; if (f && this.pendingPhoto) this.attachPhoto(this.pendingPhoto, f); this.pendingPhoto = null; });
    window.addEventListener('keydown', (e) => { if (!this.on) return; if (e.key === 'Escape') { if (this.modal) this.run('closeModal'); else if (this.reviewOpen) this.run('review'); else if (this.displayOpen) this.run('display'); else if (this.tour && this.tour.active) this.run('tourExit'); else if (this.panel) this.run('panel', { panel: '' }); else if (this.layersOpen) this.run('layers'); } });
    document.addEventListener('pointerdown', (e) => { if (this.on && this.displayOpen && !e.target.closest('[data-ovw-display]')) { this.displayOpen = false; this.renderBar(); } if (this.on && this.reviewOpen && !e.target.closest('[data-ovw-reviewwrap]')) { this.reviewOpen = false; this.renderBar(); } });
    document.addEventListener('fullscreenchange', () => { if (this.on) { this.renderBar(); requestAnimationFrame(() => { this.ui.scene.resize(); this.ui.relayout(); }); } });
  }

  // ---------------------------------------------------------------- entering and leaving the stage
  enter(from) {
    const ui = this.ui; if (!this.camBefore) this.camBefore = { cam: ui.scene.getCamera(), view: ui.S.view === 'section' ? 'plan' : ui.S.view };
    this._opened = false; this._sunM = null;
    this._mi.clear(); this._gen = (this._gen || 0) + 1; this._bp = null; this.loadError = null; if (ui.mix.ready && this.cmp) { try { this.cmp.sync(); } catch (e) { this.loadError = e.message || String(e); } }
    // the bed last looked at in Composition is where the overview opens, when it holds committed plants (resolveFocus checks)
    this._hint = null;
    this.panel = null; this.sel = null; this.modal = null; ui.S.viewUser = false;
    // SAME SCENE (Phase 05) · from Composition the designer goes on looking where they were looking: the camera of the last
    // frame Composition drew (kept by beforeFrame), and Plan stays Plan. Nothing is fitted. From any other stage the planting
    // is fitted as before. The month is the project's own (overview.month), so it is the same on both sides.
    const hand = from === 'compose' ? this._cmpCam : null; this._cmpCam = null;
    /* SPATIAL REFINEMENT · Overview is the presentation: it opens on the whole site with the site layers as they are, on its own
       camera (fitted to the part of the window no control covers). Plan stays Plan and 3D stays 3D; the working camera of
       Composition is Composition's and is put back there. */
    { const o = this.o; if (hand) { o.view = hand.view === 'plan' ? 'plan' : 'axo'; o.realistic = false; } else if (o.view === 'realistic') o.view = 'axo'; o.focus = 'site'; o.scale = 'bed'; ui.cam.target = null; ui.scene._cancelTween(); ui.S.view = this.view === 'plan' ? 'plan' : 'axo'; this._fit++; }
    this._maxZoom = ui.scene.controls.maxZoom; ui.scene.controls.maxZoom = MAX_ZOOM;      // a close-up reaches the close level of detail of the renderer (the site stages stop at 240 px per metre)
  }
  leave() {
    const ui = this.ui; if (this.tour) this.tour.stop(); this._tourFrom = null; this._iso = false; this.pause(); if (this.cmp && this.cmp._cpGuest) this.cmp.cplanOff(); for (const e of [this.top, this.left, this.right, this.season, this.noteEl, this.realEl, this.modalEl, this.toastEl]) e.hidden = true; this.modal = null;
    this.motionStop(); this._sunM = null;
    ui.scene.setLens(false); if (ui.scene.lit) { ui.scene.setLit(false); if (this._caster) ui.scene.sunCasters.delete(this._caster); } ui.scene.setReveal(null); ui.scene.setRevealColumns(null); ui.scene.setGrain(0); if (this._maxZoom) { ui.scene.controls.maxZoom = this._maxZoom; this._maxZoom = null; }
    for (const e of this._bl.values()) e.remove(); this._bl.clear(); if (this.layer) this.layer.show(false); this.clearLines(); this.displayOpen = false; this.releaseGeo();
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    // the view and the camera of the stage one came from are put back (as Composition does)
    if (this.camBefore) { ui.cam.target = null; ui.S.view = this.camBefore.view; ui.scene.setCamera(this.camBefore.cam); if (ui.scene._after) ui.scene._after(); this.camBefore = null; }
  }
  resized() { this._light = false; if (this.geo) { this.geo.budget = 7e6; this.geo._dirty = true; } this.ui.cam.relayout(); }
  clearLines() { const sc = this.ui.scene; for (const k of sc.designLineKeys()) if (k.startsWith('ovw')) sc.designLines(k, null); this._lineKey = null; }

  // ---------------------------------------------------------------- reading: the committed design, as it stands
  // what the mix records about one member, and how Phase 03 draws it (colour, form, height)
  mixInfo(mixId) {
    let c = this._mi.get(mixId); if (c) return c; c = new Map(); this._mi.set(mixId, c); const mx = this.ui.mix, m = mx && mx.s && mx.s.mix ? mx.s.mix(mixId) : null; if (!m) return c;
    try {
      const { V, ms, M } = mx.model(m), rows = new Map(((V && V.season && V.season.rows) || []).map((r) => [r.id, r]));
      M.ps.forEach((p, i) => { const x = ms[i] || {}, r = rows.get(p.id) || {}, mm = (m.members || []).find((k) => k.id === p.id) || {}, fl = Array.isArray(x.flowering) ? x.flowering : Array.isArray(r.flowering) ? r.flowering : null, cols = x.flowerColours || r.flowerColours || null;
        c.set(p.id, { mixId, mixName: m.name, memberId: p.id, plantId: x.plantId || mm.plantId || null, common: x.name ? cap1(x.name) : null, latin: x.latin || null, form: p.f, color: p.c, h: p.h, typical: !!p.typical, share: p.share, pct: p.pct, radiusM: typeof x.radiusM === 'number' ? x.radiusM : null, heightM: typeof x.heightM === 'number' ? x.heightM : null, role: x.role || mm.role || null, roleKey: mm.roleId || mm.role || x.role || 'member',
          flowering: fl, evergreen: x.evergreen ?? r.evergreen ?? null, flowerColours: cols, flowerTone: (cols || []).map((w) => FLOWER[String(w).toLowerCase()]).find(Boolean) || null, winterStructure: !!r.winterStructure, seasons: r.floweringSeasons || null, display: r.floralDisplay || null }); });
      // R3.2 · what the records say by SEASON, read once per plant from the same facts Intention & Mix reads
      for (const e of c.values()) { if (!e.plantId) continue; try { const F = plantFacts(mx.s.store, e.plantId, mx.s.region); if (!F) continue; if (!e.seasons && Array.isArray(F.floweringSeasons) && F.floweringSeasons.length) e.seasons = F.floweringSeasons.slice(); e.growth = Array.isArray(F.growthSeasons) && F.growthSeasons.length ? F.growthSeasons.slice() : null; e.fall = F.fallColour || null; e.foliage = Array.isArray(F.foliageColours) && F.foliageColours.length ? F.foliageColours.slice() : null; if (e.evergreen === null && typeof F.evergreen === 'boolean') e.evergreen = F.evergreen; } catch { /* no facts: nothing is added */ } }
    } catch { /* a mix the session cannot draw keeps the fallback */ }
    return c;
  }
  infoOf(q) { return this.mixInfo(q.mixId).get(q.memberId) || { mixId: q.mixId, mixName: q.mixId, memberId: q.memberId, plantId: q.plantId, common: null, latin: q.name || null, form: 'Perennial', color: '#a8b8a0', h: 0.8, typical: true, radiusM: q.radiusM, heightM: null, role: null, roleKey: 'member', flowering: null, evergreen: null, flowerColours: null, flowerTone: null, winterStructure: false, seasons: null, growth: null, display: null }; }
  read() {
    const P = this.P, D = EMPTY(); if (!P) { this.D = D; return D; }
    for (const a of P.plan.list) {
      const st = P.stateOf(a.id).state;
      // FINAL IMPLEMENTATION (U10 / X07): what the committed design leaves out is kept by assignment, with its bed, recipe and count, for the one Review entry
      if (st === 'trial' || st === 'stale' || (st !== 'placed' && st !== 'empty')) { const k = st === 'trial' || st === 'stale' ? st : 'open', r0 = P.result(a.id); D[k]++; D.left.push({ id: a.id, state: k, bedIds: a.bedIds || [], mixName: a.mixName || a.mixId, n: r0 && r0.ok ? r0.plants.length : 0 }); continue; }
      if (st !== 'placed') continue;
      const r = P.result(a.id); if (!r || !r.ok || r.trial) continue; D.asg.push(a);
      for (const q of r.plants) { const bedId = q.bedId || a.bedIds[0], info = this.infoOf(q); D.plants.push(q); D.bedOf.set(q.id, bedId);
        let b = D.beds.get(bedId); if (!b) D.beds.set(bedId, b = { bedId, count: 0, species: new Set() }); b.count++; b.species.add(q.plantId);
        let s = D.species.get(q.plantId); if (!s) D.species.set(q.plantId, s = { plantId: q.plantId, info, count: 0, byBed: new Map(), roles: new Set(), mixes: new Map(), radii: new Set(), heights: new Set(), members: new Map() });
        s.count++; s.byBed.set(bedId, (s.byBed.get(bedId) || 0) + 1); if (info.role) s.roles.add(info.role); s.mixes.set(q.mixId, info.mixName || a.mixName); s.radii.add(q.radiusM); if (typeof q.heightM === 'number') s.heights.add(q.heightM); s.members.set(q.mixId + ':' + q.memberId, info); }
    }
    this.D = D; return D;
  }
  // the beds that hold committed plants, in the order of the design
  // X07: a bed whose only placement is out of date, a trial or not placed is named so under its outline; an empty bed has no name
  labelBeds() { const P = this.P, D = this.D, m = new Map(); for (const x of D.left) for (const id of x.bedIds) if (!D.beds.has(id) && !m.has(id)) m.set(id, x.state === 'stale' ? 'out of date' : x.state === 'trial' ? 'trial only' : 'not placed'); this._leftBeds = m; return P ? P.out.beds.filter((b) => D.beds.has(b.bedId) || m.has(b.bedId)) : []; }
  bedsWith() { const P = this.P; return P ? P.out.beds.filter((b) => this.D.beds.has(b.bedId)) : []; }
  resolveFocus() {
    const o = this.o, D = this.D, has = (id) => !!id && D.beds.has(id);
    if (this._hint) { if (has(this._hint)) o.focus = this._hint; this._hint = null; }
    if (o.focus && o.focus !== 'site' && !has(o.focus)) o.focus = null;
    if (!o.focus) { const first = (this.bedsWith()[0] || {}).bedId; o.focus = [this.cmp && this.cmp.bedId, this.ui.selBed, first].find(has) || (D.plants.length ? 'site' : null); }
    if (this.sel && !D.species.has(this.sel.plantId)) { this.sel = null; if (this.panel === 'plant') this.panel = null; }
  }
  hidden(q) { const pr = this.ui.project, info = this.infoOf(q); return layerHidden(pr, q.mixId, info.roleKey) || (info.role && info.role !== info.roleKey && layerHidden(pr, q.mixId, info.role)); }
  name(s) { const i = s.info; return i.common ? cap1(i.common) : short(i.latin || s.plantId); }
  speciesList() { return [...this.D.species.values()].sort((a, b) => b.count - a.count || this.name(a).localeCompare(this.name(b))); }
  allConfirmed() { const c = this.assets.confirmed; return this.D.species.size > 0 && [...this.D.species.keys()].every((id) => c[id]); }

  // ---------------------------------------------------------------- actions (buttons carry data-ov)
  run(act, d = {}) {
    const ui = this.ui, T = this.tour;
    if (T && T.active) { if (TOUR_END.includes(act)) this.tourOff(); else if (TOUR_PAUSE.includes(act)) T.pause('action'); }
    switch (act) {
      case 'mode': if (d.mode === 'export') return this.run('export'); if (this.modal) { this.modal = null; this.renderModal(); } if (d.mode === 'real') return this.setView(this.real ? this._sceneView || 'axo' : 'realistic'); return this.real ? this.setView(this._sceneView || 'axo') : this.renderBar();
      case 'tourGo': if (this.modal) { this.modal = null; this.renderModal(); } if (T && T.active) return this.tourExit(); if (this.real) { this.setView(this._sceneView || 'axo'); return setTimeout(() => { if (this.on && !this.real) this.tourPlay(); }, 140); } return this.tourPlay();
      case 'tour': return this.tourPlay();
      case 'tourRecord': return this.tourPlay({ record: true });
      case 'tourPause': return T ? T.pause() : false;
      case 'tourResume': return this.tourResume();
      case 'tourExit': return this.tourExit();
      case 'tourSeasons': this.tourSeasons = !this.tourSeasons; if (T) T.seasons = this.tourSeasons; if (this.tourSeasons && T && T.active) this.pause(); return this.renderSeason();
      case 'sitePhoto': this.o.sitePhoto = d.id; ui.project.save(); return this.renderReal();
      case 'focus': return this.setFocus(d.id);
      case 'context': this.o.context = this.o.context === 'site' ? 'bed' : 'site'; ui.project.save(); return ui.applyAll();
      case 'footprints': this.o.footprints = !this.o.footprints; ui.project.save(); return ui.applyAll();
      case 'display': this.displayOpen = !this.displayOpen; return this.renderBar();
      case 'plandraw': this.o.planDraw = d.draw === 'individual' ? 'individual' : 'community'; ui.project.save(); return ui.applyAll();
      case 'style': if (!STYLES[d.style]) return; this.o.style = d.style; ui.project.save(); return ui.applyAll();
      case 'estimate': this.o.estimate = !this.estimate; ui.project.save(); ui.applyAll(); return this.fit(true);
      case 'lens': this.o.lens = d.lens === 'persp' ? 'persp' : 'ortho'; ui.project.save(); ui.applyAll(); return this.fit(true);
      case 'scale': if (!this.focusBed()) { const b = this.sel && this.sel.id ? this.D.bedOf.get(this.sel.id) : (this.bedsWith()[0] || {}).bedId; if (!b) return; this.o.focus = b; } this.o.scale = this.o.scale === 'close' ? 'bed' : 'close'; ui.project.save(); ui.applyAll(); return this.fit(true);
      case 'view': return this.setView(d.view);
      case 'month': this.pause(); if (T && T.active) { this.tourSeasons = false; T.seasons = false; if (this._tourFrom) this._tourFrom.month = null; } return this.setMonth(Number(d.m));      // a month picked by hand stands, also after the tour
      case 'play': if (T && T.active) return this.run('tourSeasons'); return this.playing ? this.pause() : this.play();      // while a tour plays, the year plays with it: one switch
      case 'panel': return this.openPanel(d.panel || null);
      case 'plant': return this.selectPlant(d.id);
      case 'layers': this.layersOpen = !this.layersOpen; ui.refresh(); return this.relayoutSoon();
      case 'fit': return this.fit(true);
      case 'zoom': { const c = ui.scene.getCamera(); ui.cam.target = null; ui.scene.flyTo({ ...c, zoom: Math.max(0.6, Math.min(MAX_ZOOM, c.zoom * Number(d.k))) }, 180); return; }
      case 'fullscreen': return this.fullscreen();
      case 'stage': this.modal = null; ui.setStage(d.stage); if (d.mix) { try { if (ui.mix.ready && ui.mix.s.mix(d.mix) && typeof ui.mix.open === 'function') ui.mix.open(d.mix, 'palette'); } catch { /* the mix stage opens where it was */ } } return;
      case 'confirm': this.refSel = d.id; return this.confirm(d.id, !this.assets.confirmed[d.id]);
      case 'sysOff': this.assets.noSystem[d.id] = true; if (this.assets.confirmed[d.id] && this.assets.confirmed[d.id].ref === 'system') delete this.assets.confirmed[d.id]; return ui.project.touch('assets');
      case 'sysOn': delete this.assets.noSystem[d.id]; return ui.project.touch('assets');
      case 'refShow': this.refSel = d.id; return this.renderReal();
      case 'render': if (!this.canRender) return; this.realShow = 'render'; this.renderReal(); { const b = this.realEl.querySelector('[data-ovw-realback]'); if (b) b.focus({ preventScroll: true }); } return;
      case 'realBack': this.realShow = null; this.renderReal(); { const b = this.realEl.querySelector('[data-ovw-generate]'); if (b) b.focus({ preventScroll: true }); } return;
      case 'confirmAll': for (const id of this.D.species.keys()) if (!this.assets.confirmed[id]) this.assets.confirmed[id] = { status: 'approximate', by: 'designer', ref: this.refState(id).kind, at: new Date().toISOString() }; return ui.project.touch('assets');
      case 'photo': this.pendingPhoto = d.id; return this.file.click();
      case 'photoOff': { const u = this.photos.get(d.id), ph = this.assets.photos[d.id]; if (u) URL.revokeObjectURL(u); this.photos.delete(d.id); if (ph && ph.att) ui.project.detach(ph.att); delete this.assets.photos[d.id]; const c = this.assets.confirmed[d.id]; if (c && c.ref === 'own') delete this.assets.confirmed[d.id]; this.refSel = d.id; return ui.project.touch('assets'); }
      case 'export': this.pause(); this.modal = 'export'; this.renderBar(); return this.renderModal();
      case 'closeModal': { this.modal = null; this.renderBar(); this.renderModal(); const x = this.bar.querySelector('[data-ovw-open="export"]'); if (x) x.focus(); return; }      // X03: focus goes back to Export
      case 'review': this.reviewOpen = !this.reviewOpen; return this.renderBar();
      // the Review entry's way to repair: Planting Layout, on the bed of that placement, with it selected
      case 'reviewGo': { const a = this.P && this.P.plan.get(d.id), c = this.cmp; this.reviewOpen = false; if (!a || !c) return; ui.setStage('composition'); setTimeout(() => { try { if (a.bedIds[0]) c.run('focus', { id: a.bedIds[0] }); c.asgId = a.id; ui.refresh(); } catch { /* Planting Layout opens where it was */ } }, 60); return; }
      case 'reviewRecheck': { const c = this.cmp; this.reviewOpen = false; if (!c) return; ui.setStage('composition'); setTimeout(() => { try { c.run('recheckAsk'); } catch { /* the re-check stays in Planting Layout's own bar */ } }, 60); return; }
      case 'realDone': return this.setView(this._sceneView || 'axo');
      case 'dl': return this.exportAs(d.what);
      default: runStats(this, act, d); return undefined;      // Statistics and Schemes (review.js)
    }
  }
  relayoutSoon() { requestAnimationFrame(() => { if (this.on) this.ui.relayout(); }); }
  setFocus(id) { const o = this.o; if (id !== 'site' && !this.D.beds.has(id)) return false; this.tourOff(); o.focus = id; o.scale = 'bed'; this.ui.project.save(); this.ui.applyAll(); this.fit(true); return true; }
  setView(v) {
    if (!VIEWS.some((x) => x[0] === v)) return; const ui = this.ui, o = this.o, wasReal = this.view === 'realistic'; this.tourOff(); if (!wasReal) this._sceneView = this.view; if (v === 'realistic' && !wasReal) this._realBack = { view: this.view, cam: ui.scene.getCamera(), month: this.month }; o.view = v; o.realistic = v === 'realistic'; ui.project.save();
    if (v === 'realistic') { this.pause(); this.panel = null; this.sel = null; this.displayOpen = false; }      // its own page: the references of the plants and the state of the render
    ui.S.view = v === 'plan' ? 'plan' : 'axo'; ui.S.viewUser = false; ui.applyAll();
    // X04: back from the Realistic View to the drawing it was opened from: its camera and its month, not a new framing
    const B = wasReal && v !== 'realistic' ? this._realBack : null; if (wasReal) this._realBack = null;
    if (B && B.view === v && B.cam) { if (B.month !== this.month) this.setMonth(B.month); ui.cam.target = null; ui.scene._cancelTween(); ui.scene.setCamera(B.cam); if (ui.scene._after) ui.scene._after(); return; }
    this.fit(true);
  }
  setMonth(m) { if (!Number.isInteger(m) || m < 0 || m > 11) return; this.o.month = m; this.ui.project.save(); if (!this.on || !this.P) return; this.syncScene(); this.renderSeason(); if (this.panel) this.renderRight(); }
  play() { if (this.playing) return; this.playing = true; this.timer = setInterval(() => this.setMonth((this.month + 1) % 12), 900); this.renderSeason(); }
  pause() { if (this.timer) clearInterval(this.timer); this.timer = null; if (this.playing) { this.playing = false; if (this.on) this.renderSeason(); } }
  openPanel(p) { this.panel = this.panel === p ? null : p; if (this.panel !== 'plant') this.sel = null; this.ui.refresh(); this.relayoutSoon(); }
  selectPlant(plantId, instanceId = null) { if (!this.D.species.has(plantId)) return false; this.sel = { plantId, id: instanceId }; const was = this.panel; this.panel = 'plant'; this.ui.refresh(); if (!was) this.relayoutSoon(); return true; }
  confirm(plantId, on = true) { if (!this.D.species.has(plantId)) return false; const c = this.assets.confirmed; if (on) c[plantId] = { status: 'approximate', by: 'designer', ref: this.refState(plantId).kind, at: new Date().toISOString() }; else delete c[plantId]; this.ui.project.touch('assets'); return true; }
  // the designer's own photo of a plant: kept with the project's files in this browser (IndexedDB, like a site photo), never uploaded,
  // never written into the knowledge base. Replacing it removes the earlier one.
  attachPhoto(plantId, file) { if (!/^image\//.test(file.type || '')) { this.toast('A plant photo is an image file.'); return; } if ((file.size || 0) > 12e6) { this.toast('This photo is larger than 12 MB. Use a smaller copy.'); return; }
    const pr = this.ui.project, old = this.assets.photos[plantId], u = this.photos.get(plantId); if (u) { URL.revokeObjectURL(u); this.photos.delete(plantId); } if (old && old.att) pr.detach(old.att);
    const a = pr.attach(file, 'plant-photo'); a.plantId = plantId; this.assets.photos[plantId] = { name: file.name, bytes: file.size || 0, att: a.id, at: new Date().toISOString() }; this.assets.confirmed[plantId] = { status: 'approximate', by: 'designer', ref: 'own', at: new Date().toISOString() }; this.refSel = plantId; pr.touch('assets'); }
  fullscreen() { const el = this.ui.app; if (document.fullscreenElement) { if (document.exitFullscreen) document.exitFullscreen(); } else if (el.requestFullscreen) el.requestFullscreen().catch(() => this.toast('This browser did not allow the full screen.')); else this.toast('This browser has no full-screen mode.'); }
  toast(text) { const t = this.toastEl; t.textContent = text; t.hidden = !this.on; clearTimeout(this._tt); this._tt = setTimeout(() => { t.hidden = true; }, 4200); }
  // the camera: the focused bed (or the whole site) in the part of the window that no panel covers
  fit(animate = true) {
    const ui = this.ui, P = this.P; if (!this.on || !P || this.real || (this.tour && this.tour.playing)) return; const v = this.view, dir = v === 'plan' ? { az: ui.planAz(), el: 90 } : { az: ui.axoAz(), el: 38 }, b = this.focusBed();
    ui.scene._cancelTween(); ui.scene._userMoved = false; const rect = () => this.freeBox(), std = v !== 'plan', all = this.drawn || [];
    // THE SUBJECT IS THE PLANTED COMMUNITY: the plants as they are drawn (spread, height, and the visual estimate where a
    // height is not on record), fitted to the part of the window no panel covers. It is not held at the drawing scale of a
    // lawn (30 px per metre, Spatial Design): at that scale every plant falls to the far level of detail of the renderer.
    // Whole site: every planted bed. A bed: its plants; a bed with nothing drawn falls back to its outline.
    if (!b) { const pts = this.sitePoints(); if (pts) ui.cam.fit({ kind: 'points', points: pts }, { animate, rect, maxZoom: FIT_ZOOM, ...dir }); else ui.cam.fit({ kind: 'site' }, { animate, rect, ...dir }); return; }
    const mine = all.filter((q) => this.D.bedOf.get(q.id) === b.bedId);
    // Close-up, as the Plant Representation Lab frames it: one plant and what stands around it, a window about two and a
    // half times its height, from a little lower. The picked plant, else one in the open middle of the planting.
    if (this.close && mine.length) { const c = this.closePlant(mine, dir.az, CLOSE_EL); ui.cam.fit({ kind: 'points', points: this.closePoints(c, std) }, { animate, rect, az: dir.az, el: std ? CLOSE_EL : 90, maxZoom: MAX_ZOOM }); return; }
    ui.cam.fit({ kind: 'points', points: mine.length ? this.plantPoints(mine, std) : ui.scene.extentPoints(b.geometry) }, { animate, rect, maxZoom: FIT_ZOOM, ...dir });
  }
  // GATE B · F06 · THE WHOLE SITE AS A DESIGN DRAWING: the beds that hold the design and the edges of the mall around them, not the
  // whole plantable framework (which leaves a small design in a corner, under the buildings). Along the axis a little air
  // (6 % of the planted length, at least 5 m); across it 4 m each side, so the paths that frame the planting stay in the
  // drawing while the buildings stay at its edges. The plants stand in the frame with their heights.
  // null when nothing is planted (the site fit is used).
  sitePoints() { const m = this.ui.model, sc = this.ui.scene, beds = this.bedsWith(); if (!beds.length || !m || !m.uv) return null; const pts = beds.flatMap((b) => sc.extentPoints(b.geometry)); if (!pts.length) return null;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const p of pts) { const [u, v] = m.uv(p[0], p[1]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const du = Math.max(5, (u1 - u0) * 0.06), dv = 4; for (const [u, v] of [[u0 - du, v0 - dv], [u1 + du, v0 - dv], [u1 + du, v1 + dv], [u0 - du, v1 + dv]]) { const q = m.xy(u, v); pts.push([q[0], q[1], sc.zAt(q[0], q[1])]); }
    return pts.concat(this.view === 'plan' ? [] : this.plantPoints(this.drawn || [], true)); }
  // the window of a close-up: about two and a half times the height of the plant, about its middle (standing) or across it (plan)
  closePoints(c, std = true) { const z = this.ui.scene.zAt(c.x, c.y), h = c.heightM > 0 ? c.heightM : 0.3, half = Math.max(0.7, h * 1.25) / (std ? Math.cos((CLOSE_EL * Math.PI) / 180) : 1), mid = std ? z + h * 0.45 : z; return std ? [[c.x, c.y, mid - half], [c.x, c.y, mid + half]] : [[c.x, c.y - half, z], [c.x, c.y + half, z]]; }
  // the part of the window this stage keeps for the drawing: under the bar, above the year, between the open panels
  freeBox() { const cr = this.ui.canvas.getBoundingClientRect(), bx = (e) => (e && !e.hidden ? e.getBoundingClientRect() : null), t = bx(this.top), s = bx(this.season), l = bx(this.left), r = bx(this.right); return [l ? l.right - cr.left : 0, t ? t.bottom - cr.top : 0, r ? r.left - cr.left : cr.width, s ? s.top - cr.top : cr.height]; }
  plantPoints(list, standing) { const sc = this.ui.scene, pts = []; for (const q of list) { const z = sc.zAt(q.x, q.y), r = q.radiusM, h = standing && q.heightM > 0 ? q.heightM : 0; pts.push([q.x - r, q.y, z], [q.x + r, q.y, z], [q.x, q.y - r, z], [q.x, q.y + r, z]); if (h) pts.push([q.x - r, q.y, z + h * 0.92], [q.x + r, q.y, z + h * 0.92], [q.x, q.y, z + h]); } return pts; }
  // the plant of a close-up: the picked plant, else the plant nearest to the middle of the planting. Trees pass through
  // the frame (their trunks are part of the picture); the frame is set by what grows under and beside them.
  closePlant(mine, az = this.ui.axoAz(), el = 28) {
    const low = mine.filter((q) => !(q.heightM > 2.5)), pool = low.length >= 3 ? low : mine, pick = this.sel && this.sel.id ? mine.find((q) => q.id === this.sel.id) : null; let c = pick;
    const rs = pool.map((q) => q.radiusM).sort((a, b) => a - b), R = Math.max(1.4, Math.min(4.5, rs[rs.length >> 1] * 9));
    // no plant picked: near the middle of the planting, where no crown stands between the lens and the plants (a crown in
    // front hides the rest). The crowns are not moved or hidden: the lens is put where the planting can be seen.
    if (!c) { const sc = this.ui.scene, o = sc.W(0, 0, 0), ex = sc.W(1, 0, 0).sub(o), ey = sc.W(0, 1, 0).sub(o), a = (-az * Math.PI) / 180, dx = Math.sin(a) * ex.x + Math.cos(a) * ex.z, dy = Math.sin(a) * ey.x + Math.cos(a) * ey.z, reach = 1 / Math.tan((Math.max(8, el) * Math.PI) / 180);
      const tall = mine.filter((q) => q.heightM > 2.5), xs = pool.map((q) => q.x).sort((p, q) => p - q), ys = pool.map((q) => q.y).sort((p, q) => p - q), mx = xs[xs.length >> 1], my = ys[ys.length >> 1]; let bs = Infinity;
      for (const q of pool) { let block = 0; for (const t of tall) { const vx = t.x - q.x, vy = t.y - q.y, al = vx * dx + vy * dy, lat = Math.abs(vx * dy - vy * dx); if (al > -(t.radiusM + R) && al < t.heightM * reach + t.radiusM + R && lat < t.radiusM + R) block++; } const s = block * 1000 + Math.hypot(q.x - mx, q.y - my); if (s < bs) { bs = s; c = q; } } }
    return c;
  }

  // ================================================================ DESIGN TOUR
  // The camera of THIS scene, moved through the committed design: the whole site, a bed, its planted community, a close-up.
  // src/overview/tour.js moves it; this file says where to, from the plants as they are drawn. No plant is placed, moved or
  // counted for it, the lens stays the one chosen in Display, and the year it may play is the stage's own month.
  _tour() { if (!this.tour) this.tour = new DesignTour({ scene: () => this.ui.scene, canvas: this.ui.canvas, onChange: (ev, d) => this.tourEvent(ev, d), onMonth: () => this.setMonth((this.month + 1) % 12) }); return this.tour; }
  // The stops: the site, then for the bed looked at (or, with the whole site looked at, for each planted bed in turn, the
  // TOUR_BEDS most planted at most) the bed as it is fitted, the plants around the plant of the close-up, and that close-up
  // exactly as Close-up frames it, so the renderer reaches its close level of detail.
  tourStops() {
    const ui = this.ui, TOUR_AZ = ui.axoAz(), all = this.drawn || [], fb = this.focusBed(), rect = () => this.freeBox(), cam = (points, o) => ui.cam.cameraFor({ kind: 'points', points }, { rect, ...o });
    let beds = fb ? [fb] : this.bedsWith(); if (beds.length > TOUR_BEDS) { const keep = new Set(beds.slice().sort((a, b) => this.D.beds.get(b.bedId).count - this.D.beds.get(a.bedId).count).slice(0, TOUR_BEDS).map((b) => b.bedId)); beds = beds.filter((b) => keep.has(b.bedId)); }
    const sp = this.sitePoints(), site = (sp ? ui.cam.cameraFor({ kind: 'points', points: sp }, { rect, az: TOUR_AZ, el: 38, maxZoom: FIT_ZOOM }) : ui.cam.cameraFor({ kind: 'site' }, { rect, az: TOUR_AZ, el: 38 })) || cam(this.plantPoints(all, true), { az: TOUR_AZ, el: 38, maxZoom: FIT_ZOOM }), stops = [{ key: 'site', label: 'Site', cam: site }]; let n = 0;
    for (const b of beds) {
      const mine = all.filter((q) => this.D.bedOf.get(q.id) === b.bedId); if (!mine.length) continue;
      const bed = cam(this.plantPoints(mine, true), { az: TOUR_AZ, el: 38, maxZoom: FIT_ZOOM }), c = this.closePlant(mine, TOUR_AZ + 24, CLOSE_EL), close = cam(this.closePoints(c, true), { az: TOUR_AZ + 24, el: CLOSE_EL, maxZoom: MAX_ZOOM });
      const rs = mine.map((q) => q.radiusM).sort((p, q) => p - q), R = Math.max(2.4, Math.min(7, rs[rs.length >> 1] * 14)), near = mine.filter((q) => q === c || (Math.hypot(q.x - c.x, q.y - c.y) <= R && !(q.heightM > 2.5)));
      let com = cam(this.plantPoints(near.length >= 3 ? near : mine, true), { az: TOUR_AZ + 10, el: 33, maxZoom: MAX_ZOOM / 2 }); if (!bed || !close || !com) continue;
      if (!(com.zoom > bed.zoom * 1.25 && com.zoom < close.zoom / 1.25)) com = mixCam(bed, close, 0.5);      // a small bed: the community is the step between the two
      const at = { bed: n++, bedId: b.bedId, name: short(b.name || b.bedId) }; stops.push({ key: 'bed', label: 'Bed', cam: bed, ...at }, { key: 'community', label: 'Community', cam: com, ...at }, { key: 'close', label: 'Close-up', cam: close, plant: c.id, ...at });
    }
    if (!site || !n) return null; stops.beds = n; return stops;
  }
  tourPlay({ record = false } = {}) {
    const ui = this.ui, o = this.o; if (!this.on || !this.P || !this.D.plants.length || this.real) return false; const T = this._tour(), from = this._tourFrom; if (T.active) T.stop(); this._tourFrom = from;      // a replay keeps where the first run started
    let rec = null; if (record) { const s = recordSupport(); if (!s.ok) { this.toast(NO_REC); return false; } rec = new CanvasRecorder(ui.canvas, s.type); }
    this.pause(); this.modal = null; this.displayOpen = false; ui.scene._cancelTween();
    if (!this._tourFrom) this._tourFrom = { cam: ui.scene.getCamera(), view: this.view, month: this.month, target: ui.cam.target, moved: !!ui.scene._userMoved };
    // the tour is the drawing in three dimensions: Plan becomes Axo for it (Exit puts Plan back), the lens stays as chosen
    if (this.view !== 'axo') { o.view = 'axo'; o.realistic = false; ui.S.view = 'axo'; ui.S.viewUser = false; ui.project.save(); ui.applyAll(); } else { this.renderBar(); this.renderModal(); }
    const stops = this.tourStops(); if (!stops) { this.toast('No planted bed to tour yet.'); this._tourFrom = null; return false; }
    ui.cam.target = null; const still = !!(ui.scene.opts && ui.scene.opts.noMotion) || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    return T.start(stops, { record: rec, seasons: this.tourSeasons, instant: still });
  }
  tourResume() { const T = this.tour; if (!T || !T.paused) return false; this.ui.scene._cancelTween(); this.ui.cam.target = null; return T.resume(); }
  // ends a tour where it is (an action that sets its own camera took over): nothing is put back
  tourOff() { const T = this.tour; this._tourFrom = null; if (T && T.active) T.stop(); }
  // Exit: the view, the camera and the month the tour started from
  tourExit() {
    const T = this.tour, F = this._tourFrom, ui = this.ui; if (!T || !T.active) return false; this._tourFrom = null; T.stop(); if (!F) return true;
    if (F.month !== null && F.month !== this.month) this.setMonth(F.month);
    if (F.view !== this.view) { this.o.view = F.view; ui.S.view = F.view === 'plan' ? 'plan' : 'axo'; ui.S.viewUser = false; ui.project.save(); ui.applyAll(); }
    ui.scene._cancelTween(); ui.scene.setCamera(F.cam); ui.scene._after(); ui.cam.target = F.target; ui.scene._userMoved = F.moved; return true;
  }
  tourEvent(ev, d = {}) {
    if (ev === 'recorded') { if (d.blob) { const name = `${this.fileBase()}_design_tour.webm`; this.download(name, d.blob, 'video/webm'); this.toast(`Design tour recorded: ${f1(d.ms / 1000)} s, ${sizeWord(d.blob.size)}, WebM. Saved as ${name}.`); } else this.toast('No frame was recorded: no file was written.'); }
    else if (ev === 'off' && d.error) this.toast('The recording could not start: ' + d.error);
    else if (ev === 'off' && d.dropped) this.toast('The tour was left before its end: no video file was written.');
    if (this.on) { this.renderSeason(); if (ev !== 'leg') this.renderBar(); }
  }
  renderTour() {
    const el = this.season.querySelector('[data-ovw-tour]'); if (!el) return; const T = this.tour, st = T && T.active ? T.state() : null, sup = this._recSup || (this._recSup = recordSupport());
    const stop = st ? T.stops[st.index] : null, cur = st ? TOUR_STEPS.findIndex((s) => s[0] === st.step) : -1, nb = st ? T.stops.beds : this.focusBed() ? 1 : Math.min(TOUR_BEDS, this.bedsWith().length);
    const steps = `<ol class="tsteps" data-ovw-toursteps="${st ? st.step : ''}" aria-label="Steps of the tour">${TOUR_STEPS.map(([k, name], i) => `<li data-k="${k}" class="${i === cur ? 'on' : st && (i < cur || st.mode === 'done') ? 'was' : ''}"${i === cur ? ' aria-current="step"' : ''}>${name}</li>`).join('')}</ol>`;
    const seasons = `<label class="tchk" title="The year advances while the tour plays: the same month as the control below."><input type="checkbox" data-ov="tourSeasons" data-ovw-tourseasons ${this.tourSeasons ? 'checked' : ''}><span>Play seasons</span></label>`;
    el.dataset.mode = st ? st.mode : 'off';
    if (!st) { el.innerHTML = ''; return; }
    const a = st.mode === 'play' ? ['tourPause', 'Ⅱ Pause'] : st.mode === 'done' ? ['tour', '↻ Replay'] : ['tourResume', '▶ Resume'];
    el.innerHTML = `<button type="button" class="tgo" data-ov="${a[0]}" data-ovw-tourplay>${a[1]}</button><button type="button" data-ov="tourExit" data-ovw-tourexit title="Back to the view the tour started from">Exit</button>${steps}${stop && stop.name ? `<span class="tat" data-ovw-tourat title="${esc(stop.name)}">${nb > 1 ? `${stop.bed + 1} of ${nb} · ` : ''}${esc(stop.name)}</span>` : ''}${seasons}${st.recording ? '<span class="trec" data-ovw-tourrecording><i></i>Recording</span>' : `<button type="button" data-ov="tourRecord" data-ovw-tourrec ${sup.ok ? '' : 'disabled'} title="${sup.ok ? 'Plays the tour once more and records the model canvas as this browser draws it (WebM). The file is written here; nothing is uploaded.' : NO_REC}">Record</button>`}`;
  }

  // ---------------------------------------------------------------- a click on the site canvas: a plant, else a bed. Nothing is changed.
  pick(hit, px = null, py = null) {
    if (!this.P) return true; let best = this.landscape && px !== null ? this.pickForm(px, py) : null;
    if (!best && hit && hit.kind === 'ground') { let bd = Infinity; for (const q of this.shown) { const d = Math.hypot(q.x - hit.x, q.y - hit.y); if (d <= q.radiusM && d < bd) { bd = d; best = q; } } }
    if (best) { this.selectPlant(best.plantId, best.id); return true; }
    if (!hit || hit.kind !== 'ground') return true;
    if (this.panel === 'plant') this.openPanel(null);
    return true;
  }
  // PICKING ADAPTER for the standing geometry. The renderer draws instanced geometry with its own shaders, so nothing on
  // screen can be asked which plant it is; the click is tested against the committed model instead: the ray of the click
  // against every drawn plant as an upright body of its own height and spread, the nearest to the eye wins. (A tree is its
  // trunk below the crown.) Plants lying on the ground are found by the ground point, as before.
  pickForm(px, py) {
    const sc = this.ui.scene, { o, d } = sc._ray(px, py), b = d.y, den = 1 - b * b; let best = null, bt = Infinity;
    for (const q of this.drawn || []) { const h = q.heightM; if (!(h > 0)) continue; const wx = o.x - (q.x - sc.cx), wy = o.y - (sc.zAt(q.x, q.y) - sc.z0), wz = o.z + (q.y - sc.cy), dw = d.x * wx + d.y * wy + d.z * wz;
      let sy = den > 1e-9 ? (wy - b * dw) / den : h; sy = Math.max(0, Math.min(h, sy)); const t = sy * b - dw, ex = wx + t * d.x, ey = wy + t * d.y - sy, ez = wz + t * d.z, dist = Math.hypot(ex, ey, ez);
      const r = q.radiusM * (this.infoOf(q).form === 'Tree' && sy < h * 0.3 ? 0.2 : 0.92); if (dist <= r && t < bt) { bt = t; best = q; } }
    return best;
  }

  // ================================================================ the site scene
  paintKey() { const P = this.P; return P ? [P.rev, this.focus, this.isolating ? 'i' : '', this.landscape ? 'l' + this.style : '', this.soil ? 's' : ''].join('~') : 'x'; }
  // how the ground lies under a plant: its rise per metre to the east and to the south (the scene's x and z). The wash under
  // the plant lies on the ground with it.
  tiltOf(q) { const T = this._tilt || (this._tilt = new Map()), key = q.id + '|' + q.x + '|' + q.y; let t = T.get(key); if (!t) { if (T.size > 20000) T.clear(); const sc = this.ui.scene, e = Math.max(0.2, q.radiusM); t = [(sc.zAt(q.x + e, q.y) - sc.zAt(q.x - e, q.y)) / (2 * e), (sc.zAt(q.x, q.y - e) - sc.zAt(q.x, q.y + e)) / (2 * e)]; T.set(key, t); } return t; }
  // THE GROUND OF A BED. In the toned 3D (style B) a bed is SOIL, not paper: an earth tone with lighter and darker patches,
  // shaded along its edge (a bed lies a little below what surrounds it). The plants stand in it and tone it (the renderer's
  // ground wash); where the model leaves room between them, the soil is what shows. Everywhere else: the pale ground as before.
  get soil() { return this.view === 'axo' && this.landscape && !this.real && !this.cplanOn && !!STYLES[this.style].soil; }
  soilTile() {
    if (this._soilTile) return this._soilTile; const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let s = 20261226;
    const rnd = () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    for (let i = 0; i < 90; i++) { const x = rnd() * N, y = rnd() * N, r = 8 + rnd() * rnd() * 46, light = rnd() < 0.46, a = 0.05 + rnd() * 0.09;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox + r < 0 || x + ox - r > N || y + oy + r < 0 || y + oy - r > N) continue; const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, light ? `rgba(236,214,178,${a})` : `rgba(58,40,24,${a})`); gr.addColorStop(1, light ? 'rgba(236,214,178,0)' : 'rgba(58,40,24,0)'); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } }
    return (this._soilTile = c);
  }
  paintBed(g, P, b, path) {
    g.globalAlpha = 1; const S = STYLES[this.style]; if (!this.soil) { g.fillStyle = this.landscape ? S.ground : '#f4f7f0'; g.fill(path, 'evenodd'); return; }
    const k = this.ui.scene.dk || 12; g.fillStyle = S.soil; g.fill(path, 'evenodd'); g.save(); g.clip(path, 'evenodd');
    g.fillStyle = g.createPattern(this.soilTile(), 'repeat'); g.fill(path, 'evenodd');
    g.strokeStyle = '#3f2f1e'; g.lineJoin = 'round'; g.globalAlpha = 0.075; for (const w of [0.1, 0.22, 0.38, 0.58, 0.82]) { g.lineWidth = w * 2 * k; g.stroke(path); }
    g.restore(); g.globalAlpha = 1;
  }
  // THE RENDERER, in this scene. One PlantRenderer lives as long as the page; its group hangs in the site scene and is
  // told the camera before every frame (scene.onBefore). Leaving the stage frees what it holds on the graphics card.
  _geo() {
    const sc = this.ui.scene; if (!this.geo) this.geo = new PlantRenderer({ style: this.style });
    if (this._geoScene !== sc) { this._geoScene = sc; sc.scene.add(this.geo.group); this._hookScene = sc; sc.onBefore = () => this.beforeFrame(); }
    if (this.geo.style !== this.style) { this.geo.setStyle(this.style); sc.requestRender(); }
    return this.geo;
  }
  releaseGeo() { clearTimeout(this._qt); if (!this.geo) return; this.quality(false); this.geo.group.visible = false; this.geo.clear(); this._geoKey = null; this._liveKey = null; }
  // While the camera moves on a slow graphics card the drawing goes lighter (fewer pixels, the costliest plants one step
  // simpler) and comes back whole as soon as it rests: the rule of the Plant Representation Lab, unchanged.
  _hook() { const sc = this.ui.scene; if (sc && this._hookScene !== sc) { this._hookScene = sc; sc.onBefore = () => this.beforeFrame(); } }
  beforeFrame() {
    // what Composition shows, frame by frame: the camera 05 opens with when the designer comes from there (enter)
    if (this.ui.S.step === 'compose') this._cmpCam = { cam: this.ui.scene.getCamera(), view: this.ui.S.view === 'plan' ? 'plan' : 'axo' };
    if (this.on && this.cmp && this.cmp._cpGuest) this.cmp.cplanFrame();      /* the Community Plan follows the camera of this stage */
    const g = this.geo, sc = this.ui.scene; if (!g || !g.group.visible || !(this.on || this._live)) return; const t = performance.now(), dt = t - this._drawnAt; this._drawnAt = t;
    if (dt < 120) { this._run++; this._ms = this._ms * 0.75 + dt * 0.25; if (!this._light && this._run > 5 && this._ms > 24) this.quality(true); } else { this._run = 0; this._ms = 16; }
    if (this._light) { clearTimeout(this._qt); this._qt = setTimeout(() => this.quality(false), 240); }
    g.update(sc.drawCamera, sc.w, sc.h, sc.renderer.getPixelRatio());
  }
  quality(on) { if (this._light === on || !this.geo || (on && this.tour && this.tour.recording)) return; this._light = on; const sc = this.ui.scene, dpr = Math.min(window.devicePixelRatio || 1, 2); sc.renderer.setPixelRatio(on ? Math.min(dpr, 1.25) : dpr); sc.renderer.setSize(sc.w, sc.h, false); this.geo.budget = on ? 1.0e6 : 7e6; this.geo._dirty = true; sc.requestRender(); }
  // LIVE (Phase 03-05 integration) · the SAME renderer, in the same scene, draws the working planting of Composition: the
  // committed plants, a trial, and the plants a brush stroke has shown so far. Composition hands over the instances it holds
  // (never a copy that is solved again); the adapter, the habits, the month rule and the estimate of an unrecorded height are
  // the ones of this file, so 04 and 05 cannot draw one plant in two ways. -> { drawn, standing, flat, estimated, ms }
  // the leaf and flower colour one member is drawn in: the line drawing keeps its pale washes, the toned drawing reads toneOf
  colours(info, month, look, style) {
    if (style === 'B') { const k = info.memberId + '|' + info.mixId + '|' + info.plantId + '|' + month + '|' + look.state; let c = this._tone.get(k); if (!c) { if (this._tone.size > 4000) this._tone.clear(); this._tone.set(k, c = toneOf(info, month, look)); } return c; }
    return { leaf: info.form === 'Perennial' || !info.color || info.color === NEUTRAL ? LEAF : info.color, flower: look.state === 'flower' || look.state === 'season' ? look.color : null };
  }
  liveSet(plants, { key, month = this.month, style = this.style, dimOf = null, estimate = true } = {}) {
    const sc = this.ui.scene, geo = this._geo(); this._live = true; if (geo.style !== style) { geo.setStyle(style); this._liveKey = null; }
    const k = [key, month, style, estimate].join('|'); if (k === this._liveKey && geo.group.visible) return this._liveStats;
    const t0 = performance.now(), list = [], flat = []; let est = 0; this._mi.clear();
    for (const q0 of plants) { let q = q0; if (!(q.heightM > 0)) { if (!estimate) { flat.push(q); continue; } q = { ...q0, heightM: this.habit(q0).hb.trial.height, estimated: true }; est++; }
      const info = this.infoOf(q), look = lookOf(info, month), c = this.colours(info, month, look, style);
      list.push({ id: q.id, plantId: this.habit(q).ref.plantId, form: info.form, x: q.x - sc.cx, y: sc.zAt(q.x, q.y) - sc.z0, z: -(q.y - sc.cy), height: q.heightM, spread: q.radiusM * 2, tilt: this.tiltOf(q), color: c.leaf, flower: c.flower, state: look.state, dim: dimOf ? dimOf(q0) : 0, trial: !!q.estimated }); }
    geo.set(list); this._liveList = list; geo.group.visible = true; this._liveKey = k; this._geoKey = null; this._listKey = null; sc.requestRender();
    return (this._liveStats = { drawn: plants.length, standing: list.length, flat, estimated: est, ms: Math.round(performance.now() - t0), stats: geo.stats });
  }
  liveOff() { if (!this._live) return; this._live = false; this._liveKey = null; if (!this.on) this.releaseGeo(); this.ui.scene.requestRender(); }
  liveStats() { return this._live && this.geo ? { ...this._liveStats, ...this.geo.stats, light: this._light } : null; }
  // which habit draws a plant: by its id, else by its scientific name, else the general form of its growth form
  habit(q) { let c = this._hab.get(q.plantId); if (c) return c; const info = this.infoOf(q); let ref = { plantId: q.plantId, form: info.form }, hb = habitOf(ref); if (hb.level === 'form' && info.latin) { const r2 = { plantId: info.latin, form: info.form }, h2 = habitOf(r2); if (h2.level !== 'form') { ref = r2; hb = h2; } } this._hab.set(q.plantId, c = { ref, hb }); return c; }
  syncScene() {
    const P = this.P, ui = this.ui, sc = ui.scene; if (!P) return; if (!this.layer) this.layer = new PlantLayer(sc); const geo = this._geo();
    const iso = this.isolating, fid = iso && this.focusBed() ? this.focus : null, ik = iso ? 'i' + this.view : ''; if (ik !== (this._iso || '')) { this._iso = ik; ui.applyAll(); return; }      // the surroundings follow the focus (view only)
    sc.setLens(this.lens); this.applyLight(); sc.setGrain(this.soil ? 1 : 0);
    const month = this.month, real = false, selId = this.panel === 'plant' && this.sel ? this.sel.plantId : null, L = ui.project.d.layers, hk = JSON.stringify(L.hidden || {}), land = this.landscape, est = this.estimate;
    const lk = [this._gen || 0, P.rev, hk, land, est].join('|'); if (lk !== this._listKey) { this._listKey = lk; const shown = this.D.plants.filter((q) => !this.hidden(q)), none = new Set();
      // a plant whose height is not on record: a visual estimate (the trial height of its habit) for THIS drawing only, when
      // the estimate is on. The copy drawn carries it; the committed plant, the counts and every export keep "not on record".
      this.shown = shown; this.drawn = shown.map((q) => { if (typeof q.heightM === 'number' && q.heightM > 0) return q; none.add(q.plantId); return land && est ? { ...q, heightM: this.habit(q).hb.trial.height, estimated: true } : q; }); this.noHeight = none.size; this.assumedHeights = land && est ? none.size : 0; }
    // PLAN · COMMUNITY: the drawing of Composition (compose/cplan.js) of the committed plants that are shown (Layers apply).
    // The standing forms step out while it is up: one drawing of the planting at a time.
    if (this.cplanOn) { if (geo.group.visible) { geo.group.visible = false; geo.clear(); this._geoKey = null; } this.layer.show(false); this.clearLines(); this.cmp.cplanGuest(this.shown, 'ovw|' + lk); sc.requestRender(); return; }
    if (this.cmp && this.cmp._cpGuest) this.cmp.cplanOff();
    // Realistic draws nothing from the 3D scene: its page says what a render would be made from and that none can be made yet
    if (this.real) { if (geo.group.visible) { geo.group.visible = false; geo.clear(); this._geoKey = null; } this.layer.show(false); this.clearLines(); sc.requestRender(); return; }
    const dimOf = (q) => Math.max(selId && q.plantId !== selId ? 0.62 : 0, fid && this.D.bedOf.get(q.id) !== fid ? 0.8 : 0);
    // PLAN · INDIVIDUAL: a plan, as the plan of Customize: every plant at its position and spread as the plan symbol of its growth
    // form (seen from above, line drawn), never the standing forms of the 3D seen from overhead; Footprints adds the spread circles
    const sym = this.view === 'plan';
    if (land && !sym) {
      // ADAPTER: the committed placement -> what the renderer draws. Site metres (x east, y north, z up) become the scene's
      // (x, up, -y) about the scene's own origin; id, species, position, height and spread go through as they are.
      const gk = [lk, month, selId || '', fid || '', this.style].join('|');
      if (gk !== this._geoKey) { this._geoKey = gk; const list = [], flat = [];
        for (const q of this.drawn) { if (!(q.heightM > 0)) { flat.push(q); continue; } const info = this.infoOf(q), k = lookOf(info, month), c = this.colours(info, month, k, this.style);
          list.push({ id: q.id, plantId: this.habit(q).ref.plantId, form: info.form, x: q.x - sc.cx, y: sc.zAt(q.x, q.y) - sc.z0, z: -(q.y - sc.cy), height: q.heightM, spread: q.radiusM * 2, tilt: this.tiltOf(q), color: c.leaf, flower: c.flower, state: k.state, dim: dimOf(q), trial: !!q.estimated }); }
        geo.set(list);
        // what has no height and no estimate lies as ground foliage (the drawing of R3.3), never as a standing form
        this.layer.set(flat, (q) => { const info = this.infoOf(q), k = lookOf(info, month); return { color: k.color, form: info.form, state: k.state, leafColor: info.color, flowerTone: info.flowerTone || null, kindKey: q.plantId, opacity: Math.max(k.opacity, 0.85) * (1 - dimOf(q) * 0.9) }; }, { key: gk, volumes: true, mode: 'landscape', footprints: false }); this._flat = flat.length; }
      geo.group.visible = true; this.layer.show(this._flat > 0); sc.requestRender(); this.opening();
    } else {
      if (geo.group.visible) { geo.group.visible = false; geo.clear(); this._geoKey = null; }
      this.layer.set(this.drawn, (q) => { const info = this.infoOf(q), k = lookOf(info, month); return { color: k.color, form: info.form, state: k.state, leafColor: info.color, flowerTone: info.flowerTone || null, kindKey: q.plantId, opacity: k.opacity * (selId && q.plantId !== selId ? 0.26 : 1) * (fid && this.D.bedOf.get(q.id) !== fid ? 0.2 : 1) }; }, { key: [lk, month, selId || '', fid || ''].join('|'), volumes: ui.S.view === 'axo', mode: 'working', footprints: sym ? this.footprints : true, rings: sym ? this.footprints : true });
      this.layer.show(true);
    }
    // what is looked at: the focused bed (thin), the picked plant (a ring at its real radius)
    const b = this.focusBed(), q = this.sel && this.sel.id ? this.shown.find((x) => x.id === this.sel.id) : null, key = [b ? b.bedId + ':' + b.revision : '', q ? q.id : '', real, land, this.style].join('|');
    // landscape: the bed edge is a thin pale line and a picked plant is shown by the others stepping back, not by a ring
    if (key !== this._lineKey) { this._lineKey = key; sc.designLines('ovwFocus', b && !(real && !land) ? { rings: toMP(b.geometry).flatMap((p) => p), color: land ? STYLES[this.style].edge : '#4b7045', width: land ? 0.8 : 1.6, order: 19, lift: land ? 0.05 : 0.16 } : null); sc.designLines('ovwSel', q && !land ? { rings: [ringOf(q.x, q.y, q.radiusM + 0.04)], color: '#D4573B', width: 2.2, order: 19.9, lift: 0.22 } : null); }
  }
  // every frame: the standing forms face the viewer; with Names shown, the name of each planted bed sits below its outline
  afterRender() {
    if (this.layer) this.layer.face(); const ui = this.ui, sc = ui.scene, beds = ui.siteVis('labels') ? this.labelBeds() : [], host = ui.labelHost;      // names off (05 default): the drawing alone
    for (const [id, e] of this._bl) if (!beds.some((b) => b.bedId === id)) { e.remove(); this._bl.delete(id); }
    for (const b of beds) { let e = this._bl.get(b.bedId); if (!e) { e = document.createElement('div'); e.className = 'lab dz ovwbed'; e.setAttribute('role', 'button'); e.tabIndex = 0; e.dataset.ovwBedlabel = b.bedId; const go = (ev) => { ev.stopPropagation(); if (this.focus !== b.bedId) this.setFocus(b.bedId); }; e.addEventListener('click', go); e.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(ev); } }); host.append(e); this._bl.set(b.bedId, e); }
      /* GATE B · F06: a planted bed is reached from its name on the drawing */ e.title = b.bedId === this.focus ? '' : 'Look at this bed'; const lo = this._leftBeds.get(b.bedId), name = short(b.name || b.bedId) + (lo ? ` · ${lo}` : ''); if (e.textContent !== name) e.textContent = name; e.dataset.left = lo ? '1' : '0';
      this._bp = this._bp || new Map(); const k = b.bedId + ':' + b.revision; let pts = this._bp.get(k); if (!pts) this._bp.set(k, pts = sc.extentPoints(b.geometry));
      let x0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of pts) { const s = sc.project(p[0], p[1], p[2]); if (s[0] < x0) x0 = s[0]; if (s[0] > x1) x1 = s[0]; if (s[1] > y1) y1 = s[1]; }
      const x = (x0 + x1) / 2, y = y1 + 13, ok = x > 30 && x < sc.w - 30 && y > 10 && y < sc.h - 6; e.style.display = ok ? '' : 'none'; if (ok) { e.style.left = x + 'px'; e.style.top = y + 'px'; e.dataset.sel = b.bedId === this.focus ? '1' : '0'; } }
  }

  // ================================================================ drawing the page
  render() {
    const ui = this.ui, on = this.on, els = [this.top, this.left, this.right, this.season, this.noteEl, this.realEl, this.modalEl, this.toastEl]; this._hook();
    if (!on) { if (!this.top.hidden || !this.noteEl.hidden) for (const e of els) e.hidden = true; if (this.layer) this.layer.show(false); if (this.geo && this.geo.group.visible && !this._live) this.releaseGeo(); return; }      // Composition draws its plants with the same renderer (liveSet): they are its to release
    if (ui.mix.ready && !this.P && !this._syncing && this.cmp) { this._syncing = true; try { this.cmp.sync(); } catch (e) { this.loadError = e.message || String(e); } this._syncing = false; }
    this.top.hidden = false;
    if (!this.P) { this.D = EMPTY(); this.renderBar(); this.left.hidden = this.right.hidden = this.season.hidden = this.modalEl.hidden = this.realEl.hidden = true; this.noteEl.hidden = false; this.noteEl.innerHTML = `<div class="ncard" data-ovw-loading><p>${ui.mix.error || this.loadError ? 'The design could not be read: ' + esc(ui.mix.error || this.loadError) : 'Reading the design and the saved mixes…'}</p></div>`; return; }
    this.read(); this.resolveFocus(); this.syncScene(); this.renderBar(); this.renderLeft(); this.renderRight(); this.renderSeason(); this.renderNote(); this.renderReal(); this.renderModal();
    if (this._fit !== this._fitDone) { this._fitDone = this._fit; setTimeout(() => { if (!this.on) return; const sv = this.view === 'plan' ? 'plan' : 'axo'; if (ui.S.view !== sv) { ui.S.view = sv; ui.applyAll(); } ui.scene.resize(); this.fit(false); }, 60); }
  }
  renderBar() {
    const key = `${this.ui.project.started}|${this.D.plants.length > 0}`; if (this._headKey !== key || !this.head.firstChild) { this._headKey = key; this.head.replaceChildren(topBar(this.ui, 'overview')); }
    const D = this.D, f = this.focus, v = this.view, beds = this.bedsWith(), any = D.plants.length > 0, full = !!document.fullscreenElement;
    const T = this.tour, touring = !!(T && T.active), seg = [['plan', 'Plan'], ['axo', '3D']];
    // FINAL REFINEMENT (reference: Phase 05 Overview v3): the three outputs lead, left: Plan / 3D / Realistic View. Right: what serves
    // the drawing (Layers, zoom, Fit) and the way out (Export). The Design Tour is a presentation and lives in Export; while it
    // runs, the bar offers the way back. The figures of the design are one quiet line, not a statistics card.
    const tab = (k, n, on, extra = '') => `<button type="button" role="tab" aria-selected="${on}" aria-pressed="${on}" class="${on ? 'on' : ''}" ${extra}>${n}</button>`;
    const fa = this.bar.contains(document.activeElement) ? document.activeElement : null, fk = fa ? ['ovwOpen', 'ovwView', 'ovwMode'].map((k) => fa.dataset[k] ? `[data-${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}="${fa.dataset[k]}"]` : '').find(Boolean) : null;      // a control that had the focus keeps it when the bar is drawn again (X03)
    this.bar.innerHTML = `<div class="ovtabs" role="tablist" aria-label="Overview" data-ovw-viewseg>${seg.map(([k, n]) => tab(k, n, !this.real && v === k, `data-ov="view" data-view="${k}" data-ovw-view="${k}" ${any ? '' : ''}`)).join('')}${tab('real', 'Realistic View', this.real, `data-ov="mode" data-mode="real" data-ovw-mode="real" data-ovw-view="realistic" ${any ? '' : 'disabled'} title="The plant references a photo-level picture would be made from"`)}</div>
<div class="ovtotal"></div>
<div class="viewmenu">${this.reviewHtml()}${touring ? `<button type="button" class="on" aria-pressed="true" data-ov="tourGo" data-ovw-mode="tour" title="Leaves the tour: back to the view it started from">Leave tour</button>` : ''}${this.real ? '' : this.scaleHtml()}${this.real || v !== 'plan' || !any ? '' : this.planDrawHtml()}${this.real ? '' : `<button type="button" data-ov="layers" data-ovw-open="layers" class="${this.layersOpen ? 'on' : ''}" aria-expanded="${this.layersOpen}" title="The site and the planting: show and hide. It changes no plant and no count.">Layers</button><span class="zoomset" role="group" aria-label="Camera"><button type="button" data-ov="zoom" data-k="0.8" aria-label="Zoom out">−</button><button type="button" data-ov="fit" title="The whole site">Fit</button><button type="button" data-ov="zoom" data-k="1.25" aria-label="Zoom in">+</button></span>`}<button type="button" class="${this.modal === 'stats' ? 'on' : ''}" aria-haspopup="dialog" aria-expanded="${this.modal === 'stats'}" data-ov="stats" data-ovw-open="stats" title="The figures of the committed design, and its saved schemes side by side">Statistics</button><button type="button" class="xbtn ${this.modal === 'export' ? 'on' : ''}" aria-haspopup="dialog" aria-expanded="${this.modal === 'export'}" data-ov="mode" data-mode="export" data-ovw-mode="export" data-ovw-open="export" ${any ? '' : 'disabled'}>Export <span aria-hidden="true">↗</span></button></div>`;
    if (fk) { const n = this.bar.querySelector(fk); if (n) n.focus(); }
  }
  // PLAN · COMMUNITY or INDIVIDUAL: the two drawings of the same committed plants, a choice of drawing kept with the project.
  // Community = neighbouring plants of one species as one outlined group (the plan of Composition); Individual = every plant.
  planDrawHtml() { const d = this.planDraw;
    return `<span class="zoomset" role="group" aria-label="Plan drawing" data-ovw-plandrawset>${[['community', 'Community', 'Neighbouring plants of one species as one outlined group: the plan of Planting Layout'], ['individual', 'Individual', 'Every plant at its position and spread']].map(([k, n, t]) => `<button type="button" data-ov="plandraw" data-draw="${k}" data-ovw-plandraw="${k}" class="${d === k ? 'on' : ''}" aria-pressed="${d === k}" title="${esc(t)}">${n}</button>`).join('')}</span>`; }
  // GATE B · F06 · SITE ↔ BED ↔ CLOSE-UP: shown only while a bed is looked at (from the whole site a bed is reached from its
  // name on the drawing). The same group style as the camera controls; nothing here changes the design.
  scaleHtml() { const b = this.focusBed(); if (!b || (this.tour && this.tour.active)) return ''; const cl = this.o.scale === 'close';
    return `<span class="zoomset scaleset" role="group" aria-label="Scale" data-ovw-scale><button type="button" data-ov="focus" data-id="site" title="Back to every planted bed">Whole site</button><button type="button" class="${cl ? '' : 'on'}" aria-pressed="${!cl}" ${cl ? 'data-ov="scale"' : 'disabled'} data-ovw-scalebed>${esc(short(b.name || b.bedId))}</button><button type="button" class="${cl ? 'on' : ''}" aria-pressed="${cl}" ${cl ? 'disabled' : 'data-ov="scale"'} data-ovw-scaleclose title="One plant and what stands around it">Close-up</button></span>`; }
  // ONE REVIEW ENTRY (U09 / U10 / N06 / X07). The bar carries no standing counts. What the committed design leaves out (placements
  // made against an earlier state, trials, assignments without a placement) and the heights drawn at an estimate are one list,
  // shown only when there is something in it: each row names the bed, the recipe and the count, and leads to the repair.
  reviewItems() {
    const D = this.D, P = this.P, out = []; if (!P) return out; const bn = (id) => { const b = P.out.beds.find((x) => x.bedId === id); return b ? short(b.name || b.bedId) : id; };
    for (const x of D.left) out.push({ kind: x.state, id: x.id, bed: x.bedIds.map(bn).join(', ') || 'No bed', mix: short(x.mixName || ''), n: x.n });
    if (D.plants.length && this.landscape && this.noHeight && !this.real && this.view !== 'plan') out.push({ kind: 'height', n: this.noHeight });
    return out;
  }
  reviewHtml() {
    const L = this.reviewItems(); if (!L.length || this.real) { this.reviewOpen = false; return ''; } const open = !!this.reviewOpen, stale = L.filter((x) => x.kind === 'stale').length;
    const what = { stale: (x) => `${plural(x.n, 'plant')} made against an earlier state of the design · not drawn, not counted`, trial: (x) => `Trial placement${x.n ? ` of ${plural(x.n, 'plant')}` : ''} · not committed, not drawn`, open: () => 'No placement yet · nothing drawn' };
    const rows = L.map((x) => x.kind === 'height'
      ? `<li data-ovw-review="height"><div><b>${plural(x.n, 'species', 'species')} without a recorded height</b><small>${this.estimate ? 'Drawn standing at a visual estimate' : 'Drawn as ground foliage'} in this view only; nothing is written to the design.</small></div><button type="button" data-ov="estimate" data-ovw-estnote="${this.estimate ? 'estimate' : 'ground'}">${this.estimate ? 'Ground foliage' : 'Estimate'}</button></li>`
      : `<li data-ovw-review="${x.kind}" data-id="${esc(x.id)}"><div><b>${esc(x.bed)} · ${esc(x.mix)}</b><small>${what[x.kind](x)}</small></div><button type="button" data-ov="reviewGo" data-id="${esc(x.id)}" data-ovw-reviewgo title="Opens Planting Layout on this bed with the placement selected">Open in Planting Layout</button></li>`).join('');
    return `<span class="rvwrap" data-ovw-reviewwrap><button type="button" class="rvbtn ${open ? 'on' : ''}" data-ov="review" data-ovw-open="review" aria-haspopup="dialog" aria-expanded="${open}" title="What the drawing leaves out or shows at an estimate">Review <b data-ovw-reviewcount>${L.length}</b></button>${open ? `<div class="rvpop" role="dialog" aria-label="Review" data-ovw-reviewpop><p class="small">Design Review draws the committed design only.</p><ul>${rows}</ul>${stale ? `<button type="button" class="wide" data-ov="reviewRecheck" data-ovw-reviewrecheck>Re-check out-of-date placements…</button>` : ''}</div>` : ''}</span>`;
  }
  renderLeft() {
    const on = this.layersOpen && !this.real; this.left.hidden = !on; if (!on) { this.left.replaceChildren(); return; }
    renderLayerTree(this.ui, this.left, { readOnly: true, onClose: () => this.run('layers') });
    const n = this.D.plants.length - this.shown.length, p = document.createElement('p'); p.className = 'lnote'; p.dataset.ovwLayernote = ''; p.textContent = 'Showing and hiding changes what is drawn here. It changes no plant and no count.' + (this.isolating ? ' Existing trees, buildings and contours are left out of this view: Site context in the bar brings them back.' : '') + (n ? ` ${plural(n, 'plant')} hidden now.` : ''); this.left.append(p);
  }
  spec(info, look, cls = 'ovspec') { return `<svg viewBox="0 0 100 100" class="${cls}" aria-hidden="true">${glyph({ f: info.form, c: look.color }, 50, 91, 75, info.form === 'Groundcover' ? 34 : 75, 1)}</svg>`; }
  bloomStrip(info) { const rec = info.flowering, sea = !rec && info.seasons && info.seasons.length ? info.seasons : null, m = this.month; return `<div class="bloom" data-ovw-bloom="${rec ? 'months' : sea ? 'season' : 'none'}">${MON.map((x, i) => { const s = sea && sea.includes(SEASON_OF[i]); return `<i class="${rec ? (rec[i] ? 'f' : '') : sea ? (s ? 's' : '') : 'u'}${i === m ? ' now' : ''}" style="${rec && rec[i] ? `background:${info.flowerTone || info.color}` : ''}" title="${MONTHS[i]}: ${rec ? (rec[i] ? 'flowering on record' : 'no record for this month') : sea ? (s ? 'in the flowering season a source gives (' + SEASON_OF[i] + '); the month itself is not on record' : 'outside the recorded season') : 'no month is on record'}"><b>${x[0]}</b></i>`; }).join('')}</div>`; }
  assetLine(plantId) { const c = this.assets.confirmed[plantId], ph = this.assets.photos[plantId]; return (c ? 'Approximate form · confirmed by the designer' : 'Approximate form · not confirmed') + (ph ? ` · photo: ${ph.name}` : ''); }
  assetRows(list) { const m = this.month; return `<div class="alist" data-ovw-assets>${list.map((s) => { const c = this.assets.confirmed[s.plantId], ph = this.assets.photos[s.plantId], url = this.refState(s.plantId).ownUrl, k = lookOf(s.info, m);
        return `<div class="arow" data-ovw-assetrow="${esc(s.plantId)}" data-confirmed="${c ? 1 : 0}">${url ? `<img src="${esc(url)}" alt="">` : this.spec(s.info, k, 'ovspec sm')}<div class="grow"><b>${esc(this.name(s))}</b><small>${esc(HABIT_WORD[this.habit({ plantId: s.plantId, mixId: [...s.mixes.keys()][0], memberId: s.info.memberId }).hb.level])} · ${c ? 'confirmed · approximate' : 'needs confirmation · approximate'}</small>${ph ? `<small class="ph-name">Photo: ${esc(ph.name)}${url ? '' : ' (the file is no longer in this browser)'} <button type="button" class="link" data-ov="photoOff" data-id="${esc(s.plantId)}">remove</button></small>` : ''}<div class="btns"><button type="button" data-ov="confirm" data-id="${esc(s.plantId)}" data-ovw-confirm="${esc(s.plantId)}" class="${c ? 'on' : ''}" aria-pressed="${!!c}">${c ? 'Confirmed ✓' : 'Confirm'}</button><button type="button" data-ov="photo" data-id="${esc(s.plantId)}">${ph ? 'Replace photo' : 'Photo…'}</button></div></div></div>`; }).join('')}</div>`; }
  // Plant References: one placed species at a time (the chips pick it), its reference and the designer's choice about it
  // PLANT REFERENCES (Realistic View, 2026-12-13): the page is the photos. One card per species of the committed design, in the
  // white card language of My Palette: the photo a render would read (from the plant database, or the designer's own), the name,
  // the credit the licence asks for, Confirm and Use my photo. A species with no photo shows its drawn form and says so in one
  // line; nothing is filled in to look complete. The plant count and the per-card state words are gone: the order (most planted
  // first) and the Confirm button carry them.
  refsHtml(list, done) {
    const R = new Map(list.map((s) => [s.plantId, this.refState(s.plantId)])), n = list.filter((s) => R.get(s.plantId).kind === 'system').length, miss = list.filter((s) => R.get(s.plantId).kind === 'form').length;      // X05 / N07: counted by the reference in use now, not by what the library holds
    const cards = list.map((s) => { const r = R.get(s.plantId), c = r.confirmed, id = esc(s.plantId), f = r.sys.photo, latin = s.info.latin || this.name(s);
      // the photo; its tag says what it is when that is not the plant itself (the designer's file, or the species for a cultivar)
      const img = r.own ? (r.ownUrl ? `<img src="${esc(r.ownUrl)}" alt="Your photo of ${esc(latin)}">` : '<span class="noimg">File no longer in this browser</span>') : r.sysOn ? `<a href="${esc(f.pageUrl)}" target="_blank" rel="noopener noreferrer" title="Open the file on Wikimedia Commons"><img src="${esc(thumbAt(f.thumbUrl, 500))}" alt="${esc(f.taxon || latin)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('.rthumb').classList.add('failed')"></a><span class="noimg fail">Image could not be loaded</span>` : `<span class="noimg" data-ovw-nophoto>${this.spec(s.info, lookOf(s.info, this.month), 'rspec')}<em>${f ? 'Photo set aside' : 'No photo on record'}</em>${f ? `<button type="button" class="link" data-ov="sysOn" data-id="${id}" data-ovw-syson>Restore photo</button>` : ''}</span>`;
      const tag = r.own ? '<span class="rtag" title="Kept in this browser with the project">Your photo</span>' : r.sysOn && f.cultivarPlant ? '<span class="rtag" title="No photo of this cultivar is on record: this one shows the species">Species photo</span>' : '';
      const off = r.own ? `<button type="button" class="roff" data-ov="photoOff" data-id="${id}" data-ovw-photooff>Remove</button>` : r.sysOn ? `<button type="button" class="roff" data-ov="sysOff" data-id="${id}" data-ovw-sysoff title="Set this photo aside: the render reads the drawn form">Remove</button>` : '';
      const author = String(f && f.author || '').replace(/&amp;/g, '&'), credit = r.own ? `<small class="rcredit">${esc(r.own.name)}</small>` : r.sysOn ? `<small class="rcredit"><a href="${esc(f.pageUrl)}" target="_blank" rel="noopener noreferrer" title="${esc(author)} · Wikimedia Commons">${esc(author)}</a> · ${f.licenceUrl ? `<a href="${esc(f.licenceUrl)}" target="_blank" rel="noopener noreferrer">${esc(f.licence)}</a>` : esc(f.licence)}</small>` : '';
      return `<li class="rcard" data-ovw-refplant="${id}" data-ovw-asset="${id}" data-ref-kind="${r.kind}" data-ref-confirmed="${c ? 1 : 0}"><div class="rthumb" data-plant-ref="${r.own ? 'own' : r.sysOn ? esc(f.level) : f ? 'off' : 'none'}">${img}${tag}${off}</div>
<div class="rname pn">${nameLinesHtml(this.plantRec(s.plantId, s.info))}${credit}</div>
<div class="racts"><button type="button" data-ov="confirm" data-id="${id}" data-ovw-confirm="${id}" class="${c ? 'on' : ''}" aria-pressed="${!!c}">${c ? 'Confirmed ✓' : 'Confirm'}</button><button type="button" data-ov="photo" data-id="${id}" data-ovw-upload="${id}">${r.own ? 'Replace photo' : 'Use my photo'}</button></div></li>`; }).join('');
    return `<header class="rhead"><div><h1>Plant references</h1><p data-ovw-photorefs="${n}"><span data-ovw-assetcount><b>${done}</b> of ${list.length} confirmed</span>${miss ? ` · <span data-ovw-missing="${miss}">${miss} without a photo</span>` : ''}</p></div>${done < list.length ? `<button type="button" data-ov="confirmAll" data-ovw-confirmall>Confirm all</button>` : ''}</header><ul class="rgrid" data-ovw-assets>${cards}</ul>`;
  }
  // the render this project has, if any: the Example's (EXAMPLE_RENDER); the Tool has none
  get renderFile() { return this.ui.example && this.ui.example.space === EXAMPLE_RENDER.space ? EXAMPLE_RENDER : null; }
  // Render reads the confirmed references: it opens once every plant of the design has one
  get canRender() { const list = this.speciesList(); return !!this.renderFile && list.length > 0 && list.every((s) => this.assets.confirmed[s.plantId]); }
  // THE REALISTIC VIEW. It covers the drawing with what a photo-level picture is made from: the references of the plants, confirmed
  // by the designer, and the committed design as it stands. Render is the last step: in the Example, once every reference is
  // confirmed, it shows the render of this design in the site photograph; in the Tool no render service is connected, so the
  // button stays off and says so on hover. Nothing is shown in place of a render that does not exist.
  renderReal() {
    const el = this.realEl, on = this.real && this.D.plants.length > 0; el.hidden = !on; if (!on) { if (el.firstChild) el.innerHTML = ''; el.classList.remove('rendered'); return; }
    const D = this.D, list = this.speciesList(), done = list.filter((s) => this.assets.confirmed[s.plantId]).length, file = this.renderFile, can = this.canRender;
    if (this.realShow === 'render' && !can) this.realShow = null;      // a reference was unconfirmed: back to the references
    const show = this.realShow === 'render';
    el.classList.toggle('rendered', show);
    if (show) {
      const R = file, key = 'render|' + R.src; if (this._realKey === key && el.firstChild) return; this._realKey = key;
      // the picture fills the page from edge to edge, framed on the planting (its lower half); the credit its licence asks for sits in the bar
      el.innerHTML = `<section class="rrender" data-ovw-realstep="result"><img src="${esc(R.src)}" srcset="${esc(R.srcset)}" sizes="100vw" width="${R.w}" height="${R.h}" alt="${esc(R.alt)}" decoding="async" data-ovw-render></section>
<footer class="rfoot" data-ovw-realstep="render"><div class="rfin"><button type="button" class="rback" data-ov="realBack" data-ovw-realback>${ARROW_L}Plant references</button><small class="rcred" data-ovw-rendercredit>Site photo: <a href="${esc(R.photo)}" target="_blank" rel="noopener noreferrer">Xicotencatl</a> · Wikimedia Commons · <a href="${esc(R.licence)}" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></small></div></footer>`;
      return;
    }
    this._realKey = null;
    const top = el.scrollTop;
    const pr = this.ui.project, shots = pr.attachmentsOf('site-photo', 'demo-photo'), shot = shots.find((a) => a.id === this.o.sitePhoto) || shots.find((a) => a.kind === 'site-photo') || shots[0] || null, surl = shot ? pr.urlOf(shot.id) : null;
    // GATE B · F07: the references are the page: the title with the progress and Confirm all, then the cards. Render is one bar at
    // the foot, as the Database's selection bar. Plan and 3D in the tab row go back to the drawing (X04), so the bar has no Done of
    // its own. A site photo, when the project has one, is named in the bar; with none, nothing is asked for here.
    const sp = shot ? `<span class="rphoto" data-ovw-sitephoto="${esc(shot.id)}">${surl ? `<img src="${esc(surl)}" alt="">` : ''}Site photo: <b>${esc(shot.name)}</b></span>${shots.length > 1 ? `<span class="rpick" role="group" aria-label="Site photo to use">${shots.map((a) => `<button type="button" data-ov="sitePhoto" data-id="${esc(a.id)}" class="${a === shot ? 'on' : ''}" aria-pressed="${a === shot}">${esc(a.name)}</button>`).join('')}</span>` : ''}` : '';
    const state = !file ? 'unavailable' : can ? 'ready' : 'waiting', tip = !file ? 'Render is not available in this build' : can ? '' : 'Confirm every plant reference to render';
    el.innerHTML = `<div class="rwrap"><section data-ovw-realstep="references">${this.refsHtml(list, done)}</section></div>
<footer class="rfoot" data-ovw-realstep="render"><div class="rfin">${sp ? `<span class="rsite">${sp}</span>` : ''}<button type="button" class="primary" ${can ? 'data-ov="render"' : 'disabled'} data-ovw-generate data-ovw-realstate="${state}"${tip ? ` title="${tip}"` : ''}>Render</button></div></footer>`;
    el.scrollTop = top;
  }
  renderRight() {
    const D = this.D, p = this.real ? null : this.panel, el = this.right, m = this.month, fb = this.focusBed(); el.hidden = !p; el.dataset.panel = p || ''; if (!p) { el.innerHTML = ''; return; }
    const top = el.scrollTop, head = (t, back = false) => `<header class="ph">${back ? '<button type="button" class="back" data-ov="panel" data-panel="plants" aria-label="All plants">←</button>' : ''}<h2>${t}</h2><button type="button" class="x" data-ov="panel" data-panel="${esc(p)}" data-ovw-close aria-label="Close">×</button></header>`;
    if (p === 'plants') {
      const list = this.speciesList(), hid = D.plants.length - this.shown.length;
      el.innerHTML = `${head('Plants')}<p class="small" data-ovw-count>${plural(D.plants.length, 'plant')} · ${D.species.size} species · committed design${fb ? ` · ${plural(D.beds.get(fb.bedId).count, 'plant')} in ${esc(short(fb.name || fb.bedId))}` : ''}</p>${hid ? `<p class="small">${plural(hid, 'plant')} hidden by Layers (still counted).</p>` : ''}
<div class="plist" data-ovw-plants>${list.map((s) => { const k = lookOf(s.info, m), nf = fb ? s.byBed.get(fb.bedId) || 0 : null; return `<button type="button" class="prow" data-ov="plant" data-id="${esc(s.plantId)}" data-ovw-plant="${esc(s.plantId)}" data-state="${k.state}"><svg viewBox="0 0 40 40" aria-hidden="true">${symbolSvg(k.color, s.info.form, 20, 20, 14)}</svg><span class="grow"><b>${esc(this.name(s))}</b><i>${esc(s.info.latin || '')}</i></span><span class="n"><b>${fb ? nf : s.count}</b>${fb ? `<small>of ${s.count}</small>` : ''}</span></button>`; }).join('')}</div>
<p class="small foot">${MONTHS[m]}: drawn from what is on record for each plant. A click opens the plant.</p>`;
    } else if (p === 'plant') {
      const s = D.species.get(this.sel.plantId), info = s.info, k = lookOf(info, m), hs = [...s.heights].sort((a, b) => a - b), rs = [...s.radii].sort((a, b) => a - b), roles = [...s.roles], nf = fb ? s.byBed.get(fb.bedId) || 0 : null;
      const hab = this.habit({ plantId: s.plantId, mixId: [...s.mixes.keys()][0], memberId: info.memberId }).hb, noH = !hs.length;
      const size = `${hs.length ? (hs.length > 1 ? `${f2(hs[0])}–${f2(hs[hs.length - 1])}` : f2(hs[0])) + ' m high' : 'Height not on record'} · ${rs.length > 1 ? `${f2(rs[0] * 2)}–${f2(rs[rs.length - 1] * 2)}` : f2(rs[0] * 2)} m across`;
      el.innerHTML = `${head(`<span class="pn">${nameLinesHtml(this.plantRec(s.plantId, info))}</span>`, true)}<div class="fig">${this.spec(info, k)}<span class="st" data-ovw-state="${k.state}">${MONTHS[m]} · ${esc(STATE_WORD[k.state])}</span></div>
<dl class="kv" data-ovw-plantcard="${esc(s.plantId)}"><dt>Role</dt><dd data-k="role">${roles.length ? esc(roles.map(word).join(', ')) : '<span class="unk">not recorded</span>'}</dd><dt>Count</dt><dd data-k="count"><b>${s.count}</b> in the design${fb ? ` · ${nf} in ${esc(short(fb.name || fb.bedId))}` : ''}</dd><dt>Size</dt><dd data-k="size">${size}<small>Placed at an operational radius of ${rs.map((r) => f2(r)).join(' / ')} m.</small>${noH && this.landscape ? `<small class="est" data-ovw-est="${this.estimate ? 'estimate' : 'ground'}">${this.estimate ? `Drawn ${f2(hab.trial.height)} m high: a visual estimate for this drawing only. The design and the exports keep “not on record”.` : 'Drawn as ground foliage: no height is assumed.'}</small>` : ''}</dd><dt>Form</dt><dd>${esc(info.form)}${info.evergreen === true ? ' · evergreen' : info.evergreen === false ? ' · deciduous' : ''}</dd><dt>Drawing</dt><dd data-k="habit" data-ovw-habit="${hab.level}">${esc(HABIT_WORD[hab.level] || HABIT_WORD.form)}${hab.level === 'genus' && hab.latin ? ` (<i>${esc(hab.latin)}</i>)` : ''}</dd><dt>Source mix</dt><dd data-k="mix">${[...s.mixes].map(([id, n]) => `<button type="button" class="link" data-ov="stage" data-stage="mix" data-mix="${esc(id)}" title="Open this mix in Planting Strategy">${esc(short(n))}</button>`).join(' · ')}</dd></dl>
<div class="eyebrow">Bloom</div>${this.bloomStrip(info)}<p class="small">${info.flowering ? 'Months a source gives for flowering' + (info.flowerColours ? ` (${esc(info.flowerColours.join(', '))})` : '') + '. A recorded month is not a forecast for this site.' : info.seasons ? `No month is on record; a source gives the season: ${esc(info.seasons.join(', '))}. The three months of a season are drawn paler, as a season record, never as recorded months.` : 'No flowering record is held for this plant. It is drawn neutral all year.'}${info.growth ? ` Active growth on record: ${esc(info.growth.join(', '))}.` : ''}</p>
<div class="eyebrow">Visual asset</div><p class="small" data-ovw-asset="${this.assets.confirmed[s.plantId] ? 'confirmed' : 'open'}">${esc(this.assetLine(s.plantId))}</p><button type="button" class="wide" data-ov="view" data-view="realistic">Plant references · Realistic…</button>`;
    } else {
      const list = this.speciesList(), done = list.filter((s) => this.assets.confirmed[s.plantId]).length;
      el.innerHTML = `${head('Visual assets')}<p class="small">Each plant is drawn from a parametric habit at its recorded size: the habit of its species where one is written, else of its growth form. An approximate morphology, not a photoreal model. Confirm the approximation, or attach your own photo as a reference.</p><p class="small" data-ovw-assetcount><b>${done}</b> of ${list.length} confirmed${done < list.length ? ` · <button type="button" class="link" data-ov="confirmAll" data-ovw-confirmall>Confirm all as approximate</button>` : ''}</p>
${this.assetRows(list)}
<p class="small foot" data-ovw-llm>Matching assets by a language model is not enabled in this build. Your photo is kept in this browser with the project, as a reference. It makes no 3D model, changes no plant and is not sent anywhere.</p>`;
    }
    el.scrollTop = top;
  }
  renderSeason() {
    const D = this.D, m = this.month, el = this.season, any = D.plants.length > 0 && !this.real; el.hidden = !any; if (!any) return;
    this.renderTour(); const T = this.tour, playing = this.playing || !!(T && T.playing && this.tourSeasons);
    const play = el.querySelector('[data-ovw-play]'); play.textContent = playing ? 'Ⅱ' : '▶'; play.setAttribute('aria-label', playing ? 'Pause' : 'Play the year'); play.setAttribute('aria-pressed', String(playing));
    if (Number(this.range.value) !== m) this.range.value = String(m); this.range.setAttribute('aria-valuetext', MONTHS[m]); el.querySelector('[data-ovw-month]').textContent = MONTHS[m]; el.dataset.month = String(m);
    for (const b of el.querySelectorAll('[data-ovw-m]')) { const on = Number(b.dataset.ovwM) === m; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const sp = [...D.species.values()]; let fl = 0; for (const x of sp) if (lookOf(x.info, m).state === 'flower') fl++; el.querySelector('[data-ovw-key]').innerHTML = ''; el.querySelector('[data-ovw-month]').title = `${fl} of ${sp.length} species in flower on record` + (this.lit ? ` · ${this.sunWord(m)}` : '');
  }
  renderNote() {
    const D = this.D, el = this.noteEl, parts = [], out = [D.trial ? plural(D.trial, 'trial placement') : null, D.stale ? plural(D.stale, 'out-of-date assignment') : null, D.open ? plural(D.open, 'assignment') + ' without a placement' : null].filter(Boolean);
    if (!D.plants.length) parts.push(`<div class="ncard" data-ovw-empty><h2>No committed planting yet</h2><p>Overview shows what Composition has placed and kept: plants with positions, through the year.${out.length ? ` Not shown: ${out.join(', ')}.` : ''}</p><button type="button" class="primary" data-ov="stage" data-stage="composition" data-ovw-go="composition">Go to Planting Layout</button></div>`);
    else {
      /* what was said here as two pills (heights at an estimate; what is not shown) is the bar's one Review entry */
    }
    el.hidden = !parts.length; el.dataset.empty = D.plants.length ? '0' : '1'; el.innerHTML = parts.join('');
  }
  // EXPORT (final implementation, reference 03_Design_Review: four equal cards, six formats). 2D Drawings writes the plan as it is
  // drawn now (Community or Individual), Planting Data the schedule, Design Report opens the existing printable page. DXF, OBJ
  // and IFC are named as the intended handoff and are off: nothing is written for them. Planting geometry, the model, the mix
  // specification, the bloom calendar, the view as PNG and the Design Tour stay in the Project menu of this stage.
  // The pictures of 2D and 3D are artwork of the kind of file; the schedule card is read from this design.
  renderModal() {
    if (this.modal === 'stats' && this.on) return renderStats(this);      // Statistics and Schemes (review.js)
    const el = this.modalEl, on = this.modal === 'export' && this.on; el.hidden = !on; if (!on) { el.innerHTML = ''; this._xKey = null; return; }
    const D = this.D, cp = this.planDraw === 'community', key = [D.plants.length, D.species.size, cp, this.month].join('|'); if (this._xKey === key && el.firstChild) return; this._xKey = key;
    const dl = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1.5v6.2M3.4 5.2 6 7.8l2.6-2.6M2 10.2h8" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const fmt = (ext, what, tip) => what ? `<button type="button" class="xfmt" data-ov="dl" data-what="${what}" data-ovw-dl="${what}" data-ovw-format="${ext}" title="${esc(tip)}"><span>${ext}</span>${dl}</button>` : `<button type="button" class="xfmt off" aria-disabled="true" data-ovw-format="${ext}" data-ovw-future="${ext}" aria-label="${ext}: ${esc(tip)}" title="${esc(tip)}"><span>${ext}</span>${dl}</button>`;
    const card = (cls, title, art, btns) => `<section class="xcard" data-ovw-class="${cls}"><div class="xart" aria-hidden="true">${art}</div><h3>${title}</h3><div class="xfmts">${btns}</div></section>`;
    const img = (f) => `<img src="${new URL(`./art/${f}`, import.meta.url).href}" alt="" decoding="async">`;
    const sp = this.speciesList(), top = sp.slice(0, 5), bloom = (info) => `<span class="xbl">${MON.map((x, i) => `<i class="${info.flowering && info.flowering[i] ? 'f' : ''}"></i>`).join('')}</span>`;
    const sched = `<div class="xsheet"><b>Plant schedule</b><table><thead><tr><th>Species</th><th>Qty.</th><th>Spread</th><th>Bloom</th></tr></thead><tbody>${top.map((x) => { const rs = [...x.radii].filter((r) => typeof r === 'number'), r = rs.length ? Math.max(...rs) : null; return `<tr><td><i style="background:${esc(x.info.color || '#a8b8a0')}"></i>${esc(this.name(x))}</td><td>${x.count.toLocaleString('en')}</td><td>${r ? f1(r * 2) + ' m' : '–'}</td><td>${bloom(x.info)}</td></tr>`; }).join('')}</tbody></table><small><span>${plural(sp.length, 'species', 'species')}</span><span>${plural(D.plants.length, 'plant')}</span></small></div>`;
    const lines = (n) => Array.from({ length: n }, () => '<i class="ln"></i>').join('');
    const report = `<div class="xreport"><div class="xpage"><small>Planting Intelligence</small><b>Planting<br>design</b>${img('export-plan.svg')}${lines(3)}</div><div class="xpage"><small>Planting Intelligence</small><b>Plant<br>community</b>${img('export-3d.svg')}${lines(3)}</div></div>`;
    el.innerHTML = `<div class="modal-back"><div class="modal xport xcards" role="dialog" aria-modal="true" aria-labelledby="ovwxh" tabindex="-1" data-ovw-export><header class="xhead"><h2 id="ovwxh">Export</h2><button type="button" class="xclose" data-ov="closeModal" data-ovw-closemodal aria-label="Close">×</button></header>
<div class="xgrid">${card('drawings', '2D Drawings', img('export-plan.svg'), fmt('.svg', cp ? 'community' : 'plan', `The ${cp ? 'Community' : 'Individual'} plan as drawn now, of the whole committed design: 1 unit = 1 m, with legend and scale. Layers that are hidden are still in the file.`) + fmt('.dxf', null, 'Planned: DXF is not written by this build.'))}
${card('model', '3D & BIM', img('export-3d.svg'), fmt('.obj', null, 'Planned: OBJ is not written by this build.') + fmt('.ifc', null, 'Planned: IFC is not written by this build.'))}
${card('schedule', 'Planting Data', sched, fmt('.csv', 'schedule', 'The planting schedule: every species with its quantity, spread and the months on record for flowering.'))}
${card('report', 'Design Report', report, fmt('.pdf', 'print', 'Opens the printable page of this design in a new tab: plan, schedule, mixes and bloom calendar. Print it or save it as PDF there. It is not yet the full report with 3D and seasonal views.'))}</div></div></div>`;
    const dlg = el.querySelector('[role="dialog"]');
    if (!el._trap) { el._trap = true; el.addEventListener('keydown', (e) => {      // X03: Tab and Shift+Tab stay in the dialog
      if (e.key !== 'Tab' || this.modal !== 'export') return; const f = [...el.querySelectorAll('button, a[href], [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent !== null); if (!f.length) return;
      const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); } }); }
    if (dlg && !dlg.contains(document.activeElement)) dlg.focus();
  }

  // ================================================================ export: the committed design, written by this browser
  frame() { const P = this.P, f = (P && P.out && P.out.frame) || {}; return { name: f.name || 'local site frame', units: f.units || 'metres', crs: f.crs || null, definition: f.definition || 'x east, y north, metres', originEN: f.originEN || null }; }
  siteName() { const d = this.ui.model && this.ui.model.doc; return (d && d.site && d.site.name) || 'Site'; }
  fileBase() { return this.siteName().replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Site'; }
  download(name, text, type, href = null) { const blob = typeof Blob !== 'undefined' && text instanceof Blob ? text : null, url = href || URL.createObjectURL(blob || new Blob([text], { type })), a = document.createElement('a'); a.href = url; a.download = name; this.lastDownload = { name, type, bytes: blob ? blob.size : text.length, text: href || blob ? null : text }; document.body.append(a); a.click(); a.remove(); if (!href) setTimeout(() => URL.revokeObjectURL(url), blob ? 30000 : 500); }
  exportAs(what) {
    const base = this.fileBase(); if (!this.D.plants.length) return null;
    switch (what) {
      case 'community': case 'communityBed': { const fb = what === 'communityBed' ? this.focusBed() : null, R = what === 'communityBed' && !fb ? null : this.communityPlan(fb ? fb.bedId : null); if (!R) return null; return this.download(`${base}_community_plan${fb ? '_' + (short(fb.name || fb.bedId).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'bed') : ''}.svg`, R.svg, 'image/svg+xml'); }
      case 'tour': this.modal = null; this.renderBar(); this.renderModal(); return this.tourPlay({ record: true });      // the recording is written when the run ends (tourEvent)
      case 'plan': return this.download(`${base}_planting_plan.svg`, this.planSvg(), 'image/svg+xml');
      case 'schedule': return this.download(`${base}_planting_schedule.csv`, this.scheduleCsv(), 'text/csv');
      case 'mixes': return this.download(`${base}_mix_specification.json`, JSON.stringify(this.mixSpec(), null, 1), 'application/json');
      case 'bloom': return this.download(`${base}_bloom_calendar.csv`, this.bloomCsv(), 'text/csv');
      case 'model': return this.download(`${base}_planting_model.json`, JSON.stringify(this.modelJson(), null, 1), 'application/json');
      case 'geometry': return this.download(`${base}_planting_local_xy.json`, JSON.stringify(this.geometryJson(), null, 1), 'application/json');
      // PNG through a Blob, not a data: URL: a canvas of a few megabytes as a data: link is refused as a download by Chromium
      // (the old path: the button answered and nothing was saved). The frame is drawn and taken in the same task.
      case 'png': { const sc = this.ui.scene, cv = this.ui.canvas, name = `${base}_${this.view}_${MON[this.month]}.png`; sc.renderNow(true); if (!cv || !cv.toBlob) { this.toast('The view could not be read from the canvas in this browser.'); return null; }
        try { cv.toBlob((b) => { if (!b || b.size < 200) { this.toast('The view could not be read from the canvas in this browser.'); return; } this.download(name, b, 'image/png'); this.toast(`Saved ${name} · ${Math.round(b.size / 1024)} KB`); }, 'image/png'); } catch { this.toast('The view could not be read from the canvas in this browser.'); } return { name }; }
      // PRINTABLE PAGE (final refinement): the old path wrote the page into a blank window and called print() on it from this page, which
      // froze this tab behind the print dialog. The page is now a document of its own (a Blob) opened in a separate tab that this page
      // holds no handle to (noopener): it has its own button "Print or save as PDF" and prints itself. This tab stays live.
      case 'print': { const html = this.packageHtml(), blob = new Blob([html], { type: 'text/html' }), url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.append(a); a.click(); a.remove(); this.lastDownload = { name: 'print', type: 'text/html', bytes: html.length, text: html, url }; setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000); this.toast('The printable page opened in a new tab: use its button to print or save it as PDF.'); return { name: 'print', url }; }
      default: return null;
    }
  }
  // The plan as a drawing (SVG, 1 unit = 1 m, mall aligned): the beds as they are and every committed plant at its position
  // and radius, with the symbol of its form in the colour of the design.
  planSvg() {
    const P = this.P, m = this.ui.model, beds = P.out.beds, D = this.D, U = (x, y) => { const [u, v] = m.uv(x, y); return [u, -v]; }, pts = beds.flatMap((b) => toMP(b.geometry).flatMap((p) => p[0])).map((q) => U(q[0], q[1])); if (!pts.length) return '';
    const x0 = Math.min(...pts.map((p) => p[0])) - 4, x1 = Math.max(...pts.map((p) => p[0])) + 4, y0 = Math.min(...pts.map((p) => p[1])) - 4, y1 = Math.max(...pts.map((p) => p[1])) + 7, path = (mp) => mp.map((poly) => poly.map((r) => 'M' + r.map((q) => U(q[0], q[1]).map(n3).join(',')).join('L') + 'Z').join('')).join(''), font = 'font-family="Instrument Sans, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif"';
    let g = `<rect x="${n3(x0)}" y="${n3(y0)}" width="${n3(x1 - x0)}" height="${n3(y1 - y0)}" fill="#fff"/>`;
    for (const b of beds) { const mp = toMP(b.geometry), c = mp.flatMap((p) => p[0]).map((q) => U(q[0], q[1])); g += `<path d="${path(mp)}" fill="#f4f7f0" fill-rule="evenodd" stroke="#3f5a35" stroke-width=".08"/><text x="${n3((Math.min(...c.map((p) => p[0])) + Math.max(...c.map((p) => p[0]))) / 2)}" y="${n3(Math.max(...c.map((p) => p[1])) + 1.5)}" font-size=".9" text-anchor="middle" fill="#5e7358" ${font}>${esc(short(b.name || b.bedId))}</text>`; }
    for (const a of D.asg) if (a.pattern === 'row') g += `<path d="M${a.line.coordinates.map((q) => U(q[0], q[1]).map(n3).join(',')).join('L')}" fill="none" stroke="#51774b" stroke-width=".06" stroke-dasharray=".3 .2"/>`;
    const pc = (q, i) => (this.cmp && this.cmp.planColour ? this.cmp.planColour(q) : null) || i.color;      /* the plan colour of the project: the same plant, the same colour on both plans */
    for (const q of D.plants) { const i = this.infoOf(q), [x, y] = U(q.x, q.y); g += `<g data-plant="${esc(q.id)}">${symbolSvg(pc(q, i), i.form, n3(x), n3(y), q.radiusM, true, 1 + (q.id.charCodeAt(q.id.length - 1) % 2))}</g>`; }
    g += `<g transform="translate(${n3(x1 - 12)} ${n3(y1 - 1.6)})"><path d="M0 0H10M0 -.4V.4M10 -.4V.4" fill="none" stroke="#71836c" stroke-width=".07"/><text x="5" y="-.6" text-anchor="middle" font-size=".8" fill="#71836c" ${font}>10 m</text></g><text x="${n3(x0 + 1)}" y="${n3(y1 - 1.2)}" font-size=".8" fill="#71836c" ${font}>${esc(this.siteName())} · planting plan · committed design · ${D.plants.length} plants of ${D.species.size} species · mall aligned · 1 unit = 1 m</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n3(x0)} ${n3(y0)} ${n3(x1 - x0)} ${n3(y1 - y0)}" width="${Math.round((x1 - x0) * 12)}" height="${Math.round((y1 - y0) * 12)}" role="img" aria-label="Planting plan" data-plants="${D.plants.length}">${g}</svg>`;
  }
  // COMMUNITY PLAN (the drawing of src/community/plan.js): the committed plants of every planted bed, or of one bed, read as
  // drifts of one species inside the real bed outlines, in the mall-aligned frame of the Individual Plan (1 unit = 1 m).
  // Around the drawing: a title, north and a scale bar, and the legend (short name, species, drifts, plants) whose plants
  // add up to the schedule. No plant is placed, moved or left out for it; a trial is in no drawing.
  communityPlan(bedId = null) {
    const m = this.ui.model, D = this.D, cmp = this.cmp, beds = this.bedsWith().filter((b) => !bedId || b.bedId === bedId), ids = new Set(beds.map((b) => b.bedId)); if (!beds.length || !cmp || !cmp.cplanSheet) return null;
    const plants = D.plants.filter((q) => ids.has(D.bedOf.get(q.id))), S = cmp.cplanSheet(plants), L = S.legend, total = L.reduce((t, r) => t + r.plants, 0), groups = L.reduce((t, r) => t + r.groups, 0);
    // the sheet's frame: mall aligned (u along the mall, v across), y down. The drawings are made in site metres and turned
    // into it as a whole; the names on them are turned back so they read upright.
    const a = m.uv(0, 0), b = m.uv(1, 0), c = m.uv(0, 1), M = [b[0] - a[0], -(b[1] - a[1]), -(c[0] - a[0]), c[1] - a[1], a[0], -a[1]], th = (Math.atan2(M[1], M[0]) * 180) / Math.PI, U = (x, y) => { const [u, v] = m.uv(x, y); return [u, -v]; };
    const pts = [...beds.flatMap((bd) => toMP(bd.geometry).flatMap((p) => p[0])).map((q) => U(q[0], q[1])), ...plants.flatMap((q) => { const [x, y] = U(q.x, q.y), r = q.radiusM || 0; return [[x - r, y - r], [x + r, y + r]]; })];
    const X0 = Math.min(...pts.map((p) => p[0])) - 1, X1 = Math.max(...pts.map((p) => p[0])) + 1, Y0 = Math.min(...pts.map((p) => p[1])) - 1, Y1 = Math.max(...pts.map((p) => p[1])) + 2.4, W = X1 - X0, H = Y1 - Y0;
    const f = Math.max(0.3, Math.max(W, H) / 70), font = 'font-family="Instrument Sans, -apple-system, BlinkMacSystemFont, Helvetica Neue, Arial, sans-serif"', ink = '#3B3F38', mut = '#71836c';
    const upright = (svg) => svg.replace(/<g class="cl"([^>]*)><text x="([-\d.]+)" y="([-\d.]+)"/g, (_, at, x, y) => `<g class="cl"${at} transform="rotate(${n3(-th)} ${x} ${y})"><text x="${x}" y="${y}"`);
    const o0 = m.uv(0, 0), o1 = m.uv(0, 1), north = (Math.atan2(o1[0] - o0[0], o1[1] - o0[1]) * 180) / Math.PI, bar = [1, 2, 5, 10, 20, 50, 100, 200].reduce((k0, k) => (k <= Math.max(1, W / 4) ? k : k0), 1), by = Y0 + H + f * 2.4, bx = X0 + W - bar;
    let g = `<text x="${n3(X0)}" y="${n3(Y0 - f * 2.5)}" font-size="${n3(f * 1.3)}" font-weight="600" fill="${ink}" ${font}>${esc(this.siteName())} · Community plan</text><text x="${n3(X0)}" y="${n3(Y0 - f * 0.9)}" font-size="${n3(f * 0.8)}" fill="${mut}" ${font}>${esc(bedId ? short(beds[0].name || bedId) : plural(beds.length, 'planted bed'))} · committed design · ${plural(total, 'plant')} of ${L.length} species · mall aligned · 1 unit = 1 m (metres)</text>`;
    g += `<g data-drawings="${S.parts.length}" transform="matrix(${M.map(n3).join(' ')})">${S.parts.map((p) => upright(p.svg)).join('')}</g>`;
    for (const bd of beds) { const cc = toMP(bd.geometry).flatMap((p) => p[0]).map((q) => U(q[0], q[1])); g += `<text x="${n3((Math.min(...cc.map((p) => p[0])) + Math.max(...cc.map((p) => p[0]))) / 2)}" y="${n3(Math.max(...cc.map((p) => p[1])) + 1.3)}" font-size="${n3(Math.min(0.9, f * 0.8))}" text-anchor="middle" fill="#5e7358" ${font}>${esc(short(bd.name || bd.bedId))}</text>`; }
    g += `<g fill="none" stroke="${mut}" stroke-width="${n3(f * 0.07)}"><path d="M${n3(bx)} ${n3(by)}H${n3(bx + bar)}M${n3(bx)} ${n3(by - f * 0.4)}V${n3(by + f * 0.4)}M${n3(bx + bar)} ${n3(by - f * 0.4)}V${n3(by + f * 0.4)}"/><g transform="translate(${n3(bx - f * 3)} ${n3(by - f * 0.2)}) rotate(${n3(north)})"><path d="M0 ${n3(f * 1.1)}V${n3(-f * 1.1)}M${n3(-f * 0.4)} ${n3(-f * 0.45)}L0 ${n3(-f * 1.1)}L${n3(f * 0.4)} ${n3(-f * 0.45)}"/></g></g><text x="${n3(bx + bar / 2)}" y="${n3(by - f * 0.6)}" text-anchor="middle" font-size="${n3(f * 0.8)}" fill="${mut}" ${font}>${bar} m</text><text x="${n3(bx - f * 3 + Math.sin((north * Math.PI) / 180) * f * 1.75)}" y="${n3(by - f * 0.2 - Math.cos((north * Math.PI) / 180) * f * 1.75 + f * 0.28)}" text-anchor="middle" font-size="${n3(f * 0.8)}" fill="${mut}" ${font}>N</text>`;
    // the legend, in columns that hold: mark · code · plant · plants · groups. The most planted first; the last row is the schedule's total
    const rows = Math.max(1, Math.ceil(L.length / 2)), colW = Math.max(f * 34, Math.min(W / 2, f * 46)), ty = Y0 + H + f * 5.2, rh = f * 1.75, cell = (x, y, t, o = '', fill = ink) => `<text x="${n3(x)}" y="${n3(y)}" font-size="${n3(f * 0.82)}" fill="${fill}" ${font} ${o}>${t}</text>`;
    const cols = L.length > 12 ? 2 : 1, perCol = cols === 2 ? rows : L.length, cxOf = (k) => { const x = X0 + k * (colW + f * 3); return [x, x + f * 2.3, x + f * 6.6, x + colW - f * 6, x + colW]; }, rule = (cx, y, w = 0.05) => `<path d="M${n3(cx[0])} ${n3(y)}H${n3(cx[4])}" stroke="#c9d1c4" stroke-width="${n3(f * w)}" fill="none"/>`;
    /* a name that holds its column: the common name, then the scientific one where it differs and there is room; a long one ends in … */
    const room = Math.max(12, Math.floor((colW - f * 6.6 - f * 9.5) / (f * 0.82 * 0.5))), cut = (t, n) => (t.length > n ? t.slice(0, Math.max(1, n - 1)).trimEnd() + '…' : t), nameCell = (r) => { const c0 = r.common ? short(r.common) : '', l0 = r.latin ? short(r.latin) : '', same = c0 && l0 && c0.toLowerCase() === l0.toLowerCase(), c = cut(c0 || l0, room), left = room - c.length - 3, l = c0 && l0 && !same && left >= 6 ? cut(l0, left) : ''; return `${c0 ? esc(c) : `<tspan font-style="italic">${esc(c)}</tspan>`}${l ? ` · <tspan font-style="italic" fill="${mut}">${esc(l)}</tspan>` : ''}`; };
    g += '<g data-legend="community">'; for (let k = 0; k < cols; k++) { const cx = cxOf(k); g += `${cell(cx[1], ty, 'Code', '', mut)}${cell(cx[2], ty, 'Plant', '', mut)}${cell(cx[3], ty, 'Plants', 'text-anchor="end"', mut)}${cell(cx[4], ty, 'Groups', 'text-anchor="end"', mut)}${rule(cx, ty + f * 0.55, 0.08)}`; }
    L.forEach((r, i) => { const k = Math.floor(i / perCol), cx = cxOf(k), y = ty + rh * ((i % perCol) + 1) + f * 0.2, gs = f * 1.5;
      g += `<g data-legend-row="${esc(r.plantId)}" data-plants="${r.plants}" data-groups="${r.groups}"><svg x="${n3(cx[0])}" y="${n3(y - f * 1.05)}" width="${n3(gs)}" height="${n3(gs)}" viewBox="0 0 18 18">${glyph(r.p, 9, 9, 15, 0, 1, true)}</svg>${cell(cx[1], y, esc(r.abbr.a), 'font-weight="600"')}${cell(cx[2], y, nameCell(r))}${cell(cx[3], y, r.plants, 'text-anchor="end"')}${cell(cx[4], y, r.groups || (r.layer === 'canopy' || r.plants < 3 ? '–' : 'mixed'), 'text-anchor="end"', r.groups ? ink : mut)}</g>`; });
    const yt = ty + rh * (perCol + 1) + f * 0.35, cx0 = cxOf(0), y1 = yt + f * 3.6;
    g += `${rule(cx0, yt - f * 1.2, 0.08)}${cell(cx0[1], yt, 'Total', 'font-weight="600"')}${cell(cx0[3], yt, total, 'text-anchor="end" font-weight="600"')}${cell(cx0[4], yt, groups, 'text-anchor="end" font-weight="600"')}<text font-size="${n3(f * 0.7)}" fill="${mut}" ${font}><tspan x="${n3(cx0[0])}" y="${n3(yt + f * 1.7)}">A group: three or more neighbouring plants of one species, one outline with its count. The others stand singly, mixed.</tspan><tspan x="${n3(cx0[0])}" y="${n3(yt + f * 2.7)}">Colour and mark identify a plant on this plan; they are not its flower colour. Counted from the committed placement, as in the schedule.</tspan></text></g>`;
    const VX = X0 - f, VY = Y0 - f * 4.6, VW = Math.max(W, cols * (colW + f * 3)) + f * 2, VH = y1 - VY;
    return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n3(VX)} ${n3(VY)} ${n3(VW)} ${n3(VH)}" width="${Math.round(VW * 14)}" height="${Math.round(VH * 14)}" role="img" aria-label="Community plan" data-plan="community" data-scope="${esc(bedId || 'all')}" data-plants="${total}" data-species="${L.length}" data-groups="${groups}" data-drifts="${groups}"><rect x="${n3(VX)}" y="${n3(VY)}" width="${n3(VW)}" height="${n3(VH)}" fill="#fff"/>${g}</svg>`, legend: L, total, drifts: groups, groups, beds: beds.map((bd) => bd.bedId), shown: { drifts: groups, plants: total } };
  }
  scheduleRows() { return this.speciesList().map((s) => ({ plantId: s.plantId, common: this.name(s), latin: s.info.latin || '', roles: [...s.roles].map(word), mixes: [...s.mixes.values()].map(short), radiiM: [...s.radii].sort((a, b) => a - b), heightsM: [...s.heights].sort((a, b) => a - b), quantity: s.count })); }
  assignmentRows() { const P = this.P; return this.D.asg.map((a) => ({ id: a.id, target: P.targetLabel(a), mix: a.mixName, kind: kindOf(a), areaM2: a.pattern === 'row' ? null : a.areaM2, lengthM: a.pattern === 'row' ? a.line.lengthM : null, placed: P.result(a.id).plants.length, decisions: this.gapDecisions(a.id) })); }
  // design decisions recorded in 04 that still stand on this placement: a position kept empty on purpose, a fill accepted as it ended
  gapDecisions(id) { const P = this.P, ex = typeof P.exclusions === 'function' ? P.exclusions(id).map((d) => ({ kind: 'trimmed: kept free of this mix', x: d.x, y: d.y, areaM2: d.areaM2, reason: 'trimmed', note: null, by: d.by, at: d.at })) : []; return [...(typeof P.keptGaps === 'function' ? P.keptGaps(id).map((d) => ({ kind: d.kind === 'fill' ? 'fill accepted as it ended' : 'gap kept', ...(d.kind === 'fill' ? {} : { x: d.x, y: d.y }), reason: d.reason || null, note: d.note || null, by: d.by, at: d.at })) : []), ...ex]; }
  scheduleCsv() {
    const L = [], rows = this.scheduleRows(); L.push(['Plant', 'Scientific name', 'Plant id', 'Role', 'Mixes', 'Radius (m)', 'Height (m)', 'Quantity'].join(','));
    for (const r of rows) L.push([r.common, r.latin, r.plantId, r.roles.join(' / '), r.mixes.join(' / '), r.radiiM.join(' / '), r.heightsM.length ? r.heightsM.join(' / ') : 'not on record', r.quantity].map(csvCell).join(','));
    L.push(['Total', '', '', '', '', '', '', this.D.plants.length].join(',')); L.push(''); L.push(['Target', 'Mix', 'Placement', 'Area (m2)', 'Row length (m)', 'Placed', 'Kept by decision'].join(','));
    for (const r of this.assignmentRows()) L.push([r.target, r.mix, r.kind, r.areaM2 ?? '', r.lengthM ?? '', r.placed, r.decisions.length ? r.decisions.map((d) => d.kind).join(' / ') : ''].map(csvCell).join(','));
    L.push(''); L.push(csvCell('Committed placements only. Counted from the placed plants; a placement snapshot, not a confirmation of establishment.')); return L.join('\n') + '\n';
  }
  mixSpec() {
    const P = this.P, ids = [...new Set(this.D.asg.map((a) => a.mixId))];
    return { schema: 'gp.overview.mixes', version: '0.1.0', scope: 'the mixes of the committed placements', mixes: ids.map((id) => { const info = [...this.mixInfo(id).values()], pm = ((P.palette && P.palette.mixes) || []).find((x) => x.id === id) || {}, used = this.D.asg.filter((a) => a.mixId === id);
      return { id, name: pm.name || (info[0] && info[0].mixName) || id, revision: pm.revision ?? null, members: info.map((i) => ({ memberId: i.memberId, plantId: i.plantId, name: i.common, scientificName: i.latin, role: i.role, form: i.form, shareOfMix: typeof i.share === 'number' ? Math.round(i.share * 1000) / 1000 : null, radiusM: i.radiusM, heightM: i.heightM })), placed: used.map((a) => ({ assignmentId: a.id, target: P.targetLabel(a), placement: kindOf(a), plants: P.result(a.id).plants.length })) }; }) };
  }
  bloomRows() { return this.speciesList().map((s) => ({ plantId: s.plantId, common: this.name(s), latin: s.info.latin || '', months: s.info.flowering ? s.info.flowering.map(Boolean) : null, seasonMonths: !s.info.flowering && s.info.seasons && s.info.seasons.length ? MON.map((_, i) => s.info.seasons.includes(SEASON_OF[i])) : null, growth: s.info.growth || null, record: s.info.flowering ? 'months on record' : s.info.seasons ? 'season on record, no month: ' + s.info.seasons.join(', ') : 'no flowering record', leaf: s.info.evergreen === true ? 'evergreen' : s.info.evergreen === false ? 'deciduous' : 'not on record' })); }
  bloomCsv() { const L = [['Plant', 'Scientific name', ...MON, 'Record', 'Leaf'].join(',')]; for (const r of this.bloomRows()) L.push([r.common, r.latin, ...MON.map((_, i) => (r.months ? (r.months[i] ? 'flowering' : '') : r.seasonMonths ? (r.seasonMonths[i] ? 'season' : '') : '?')), r.record, r.leaf].map(csvCell).join(',')); L.push(''); L.push(csvCell('"flowering": a month a source gives. "season": a month of the flowering season a source gives; the month itself is not on record. An empty month is "no record", not "does not flower"; "?" means nothing is on record. Not a forecast for this site.')); return L.join('\n') + '\n'; }
  coordNote() { const F = this.frame(); return { frame: F.name, units: F.units, definition: F.definition, projectedCrs: F.crs, originEN: F.originEN, note: 'Coordinates are local site metres in this frame. They are NOT WGS84 longitude and latitude.' }; }
  modelJson() {
    const P = this.P, D = this.D, pr = this.ui.project.d, d = this.ui.model.doc || {};
    return { schema: 'gp.overview.model', version: '0.1.0', savedAt: new Date().toISOString(), site: { id: (d.site && d.site.id) || null, name: this.siteName() }, coordinates: this.coordNote(), units: 'metres', scope: 'Committed placements only. Trials, out-of-date results and assignments without a placement are not in this file.',
      counts: { plants: D.plants.length, species: D.species.size, beds: D.beds.size, assignments: D.asg.length },
      beds: P.out.beds.map((b) => ({ bedId: b.bedId, name: b.name || null, areaM2: b.areaM2 ?? null, plants: (D.beds.get(b.bedId) || { count: 0 }).count, geometry: b.geometry })),
      assignments: D.asg.map((a) => ({ id: a.id, mixId: a.mixId, mixRevision: a.mixRevision ?? null, mixName: a.mixName, placement: kindOf(a), pattern: a.pattern, arrangement: KIND[a.pattern] || null, bedIds: a.bedIds, target: a.target || null, line: a.line || null, areaM2: a.pattern === 'row' ? null : a.areaM2, seed: a.seed, plants: P.result(a.id).plants.length, decisions: this.gapDecisions(a.id) })),
      plants: D.plants.map((q) => { const i = this.infoOf(q); return { id: q.id, assignmentId: q.assignmentId, bedId: D.bedOf.get(q.id), mixId: q.mixId, memberId: q.memberId, plantId: q.plantId, name: i.latin || q.name, role: i.role, x: q.x, y: q.y, radiusM: q.radiusM, heightM: typeof q.heightM === 'number' ? q.heightM : null }; }),
      mixes: this.mixSpec().mixes,
      project: { entry: pr.entry, intent: (pr.intro && pr.intro.kept) || null, attachments: (pr.attachments || []).map((a) => ({ name: a.name, kind: a.kind })), assets: { confirmed: Object.keys(this.assets.confirmed), photos: Object.fromEntries(Object.entries(this.assets.photos).map(([k, v]) => [k, v.name])) } } };
  }
  geometryJson() {
    const P = this.P, D = this.D, F = [];
    for (const b of P.out.beds) F.push({ type: 'Feature', properties: { layer: 'Beds', bedId: b.bedId, name: b.name || null, areaM2: b.areaM2 ?? null }, geometry: b.geometry });
    for (const a of D.asg) if (a.pattern === 'row') F.push({ type: 'Feature', properties: { layer: 'Rows', assignmentId: a.id, mix: a.mixName, lengthM: a.line.lengthM }, geometry: { type: 'LineString', coordinates: a.line.coordinates } });
    for (const q of D.plants) { const i = this.infoOf(q); F.push({ type: 'Feature', properties: { layer: 'Plants', id: q.id, plantId: q.plantId, name: i.latin || q.name, role: i.role, mix: i.mixName, radiusM: q.radiusM, heightM: typeof q.heightM === 'number' ? q.heightM : null }, geometry: { type: 'Point', coordinates: [q.x, q.y] } }); }
    return { type: 'FeatureCollection', name: this.siteName() + ' · committed planting · local XY', coordinates: this.coordNote(), note: 'Feature geometry uses local site metres, so this is not standard geographic GeoJSON: do not load it as longitude and latitude.', features: F };
  }
  // one printable page: plan, schedule, mixes, bloom calendar
  packageHtml() {
    const D = this.D, S = this.scheduleRows(), A = this.assignmentRows(), B = this.bloomRows(), X = this.mixSpec().mixes, F = this.frame(), svg = this.planSvg().replace(/ width="\d+" height="\d+"/, '');
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(this.siteName())} · planting package</title><style>@font-face{font-family:"Instrument Sans";src:url("${new URL('assets/fonts/instrument-sans/InstrumentSans-wdth-wght.ttf', document.baseURI).href}") format("truetype");font-weight:400 700;font-style:normal}@font-face{font-family:"Instrument Sans";src:url("${new URL('assets/fonts/instrument-sans/InstrumentSans-Italic-wdth-wght.ttf', document.baseURI).href}") format("truetype");font-weight:400 700;font-style:italic}body{font:12px/1.45 "Instrument Sans","Helvetica Neue",Arial,sans-serif;color:#26362d;margin:28px}h1{font-size:20px;font-weight:600;margin:0 0 2px}h2{font-size:14px;font-weight:600;margin:26px 0 8px;color:#354a32}.pbar{position:sticky;top:0;display:flex;align-items:center;gap:12px;margin:-28px -28px 20px;padding:10px 28px;background:#f4f6f1;border-bottom:1px solid #d9e0d5}.pbar button{font:inherit;font-weight:600;color:#fff;background:#354a32;border:0;border-radius:5px;padding:8px 14px;cursor:pointer}.pbar span{color:#6e7b6a}@media print{.pbar{display:none}}p{margin:0 0 8px;color:#6e7b6a}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:5px 8px 5px 0;border-bottom:1px solid #d9e0d5;vertical-align:top}th{font-weight:600;font-size:11px}td.n,th.n{text-align:right}svg{width:100%;height:auto;border:1px solid #d9e0d5}i{color:#6e7b6a}.cal td{padding:3px 0;text-align:center;width:4.2%}.cal td:first-child{text-align:left;width:auto}.f{background:#cfd9c6}.u{color:#a9b0a4}@media print{body{margin:12mm}h2{break-after:avoid}table{break-inside:auto}tr{break-inside:avoid}}</style></head><body>
<div class="pbar" data-package-bar><button type="button" onclick="window.print()">Print or save as PDF</button><span>${esc(this.siteName())} · ${plural(D.plants.length, 'plant')} · A4 or Letter, landscape suits the plan</span></div>
<h1>${esc(this.siteName())} · planting package</h1><p>Committed design · ${plural(D.plants.length, 'plant')} of ${D.species.size} species in ${plural(D.beds.size, 'bed')} · written ${new Date().toISOString().slice(0, 10)}. A working design, not a construction document.</p>
<h2>Plan</h2>${svg}<p>${esc(axisOf(this.ui.model.siteInfo).word)}, 1 unit = 1 m. Positions are local site metres (${esc(F.name)}), not WGS84.</p>
<h2>Schedule</h2><table data-package="schedule"><thead><tr><th>Plant</th><th>Role</th><th>Mixes</th><th class="n">Radius (m)</th><th class="n">Quantity</th></tr></thead><tbody>${S.map((r) => `<tr><td><i style="color:#26362d">${esc(r.latin)}</i>${r.common ? `<br>${esc(r.common)}` : ''}</td><td>${esc(r.roles.join(', '))}</td><td>${esc(r.mixes.join(' · '))}</td><td class="n">${r.radiiM.join(' / ')}</td><td class="n"><b>${r.quantity}</b></td></tr>`).join('')}</tbody><tfoot><tr><td colspan="4"><b>Total</b></td><td class="n"><b data-package-total>${D.plants.length}</b></td></tr></tfoot></table>
<h2>Placements</h2><table><thead><tr><th>Target</th><th>Mix</th><th>Placement</th><th class="n">Area / length</th><th class="n">Placed</th></tr></thead><tbody>${A.map((r) => `<tr><td>${esc(r.target)}</td><td>${esc(r.mix)}</td><td>${esc(r.kind)}</td><td class="n">${r.lengthM != null ? f1(r.lengthM) + ' m' : f1(r.areaM2) + ' m²'}</td><td class="n">${r.placed}${r.decisions.length ? `<br><small>${esc([...new Set(r.decisions.map((d) => d.kind))].map((k) => `${r.decisions.filter((d) => d.kind === k).length} × ${k}`).join(', '))} · your decision</small>` : ''}</td></tr>`).join('')}</tbody></table>
<h2>Mix specification</h2>${X.map((x) => `<p><b style="color:#26362d">${esc(x.name)}</b></p><table><thead><tr><th>Plant</th><th>Role</th><th class="n">Share of the mix</th><th class="n">Radius (m)</th><th class="n">Height (m)</th></tr></thead><tbody>${x.members.map((k) => `<tr><td><i style="color:#26362d">${esc(k.scientificName || k.name || '')}</i>${k.scientificName && k.name && k.name !== k.scientificName ? ` · ${esc(k.name)}` : ''}</td><td>${esc(word(k.role || ''))}</td><td class="n">${k.shareOfMix == null ? '–' : Math.round(k.shareOfMix * 100) + ' %'}</td><td class="n">${k.radiusM ?? '–'}</td><td class="n">${k.heightM ?? 'not on record'}</td></tr>`).join('')}</tbody></table>`).join('')}
<h2>Bloom calendar</h2><table class="cal" data-package="bloom"><thead><tr><th>Plant</th>${MON.map((m) => `<th>${m[0]}</th>`).join('')}</tr></thead><tbody>${B.map((r) => `<tr><td><i style="color:#26362d">${esc(r.latin)}</i>${r.common ? ` · ${esc(r.common)}` : ''}</td>${MON.map((_, i) => (r.months ? `<td class="${r.months[i] ? 'f' : ''}">${r.months[i] ? '●' : ''}</td>` : r.seasonMonths ? `<td class="${r.seasonMonths[i] ? 's' : ''}">${r.seasonMonths[i] ? '○' : ''}</td>` : '<td class="u">?</td>')).join('')}</tr>`).join('')}</tbody></table><p>● a month a source gives for flowering · ○ a month of the flowering season a source gives (no month on record) · empty: no record for the month · ?: nothing on record. Not a forecast for this site.</p></body></html>`;
  }

  // ---------------------------------------------------------------- for the acceptance run and the console
  api() {
    const self = this;
    return { ready: () => !!(self.on && self.P), stats: () => statsOf(self), schemes: () => schemesOf(self),
      state: () => { const D = self.D, m = self.month; return { on: self.on, focus: self.focus, view: self.view, sceneView: self.ui.S.view, month: m, monthName: MONTHS[m], playing: self.playing, panel: self.panel, sel: self.sel, layersOpen: self.layersOpen, modal: self.modal, committed: D.plants.length, species: D.species.size, assignments: D.asg.length, trial: D.trial, stale: D.stale, open: D.open, beds: self.bedsWith().map((b) => ({ bedId: b.bedId, name: b.name || null, plants: D.beds.get(b.bedId).count })), shown: self.shown.length, drawn: self.layer ? { symbols: self.layer.count, volumes: self.layer.volumes, visible: self.layer.group.visible, pending: self.layer.pending } : null, geo: self.geo ? { visible: self.geo.group.visible, style: self.geo.style, light: self._light, ...self.geo.stats } : null, style: self.style, lens: self.lens ? 'persp' : 'ortho', real: self.real, footprints: self.footprints, estimate: self.estimate, noHeight: self.noHeight, assumedHeights: self.assumedHeights || 0, confirmed: Object.keys(self.assets.confirmed).length, photos: Object.keys(self.assets.photos).length, camera: self.ui.scene.getCamera() }; },
      instances: () => self.shown.map((q) => ({ id: q.id, plantId: q.plantId, x: q.x, y: q.y, radiusM: q.radiusM })),
      looks: (month = self.month) => self.speciesList().map((s) => ({ plantId: s.plantId, name: self.name(s), count: s.count, ...lookOf(s.info, month), flowering: s.info.flowering, evergreen: s.info.evergreen })),
      species: () => self.speciesList().map((s) => ({ plantId: s.plantId, name: self.name(s), latin: s.info.latin, count: s.count, roles: [...s.roles], mixes: [...s.mixes.keys()], form: s.info.form })),
      setFocus: (id) => self.setFocus(id), setView: (v) => self.setView(v), setMonth: (m) => { self.pause(); self.setMonth(m); }, play: () => self.play(), pause: () => self.pause(), open: (p) => { if (self.panel !== p) self.openPanel(p); }, close: () => { if (self.panel) self.openPanel(self.panel); },
      selectPlant: (plantId, id = null) => self.selectPlant(plantId, id), pick: (x, y) => self.pick({ kind: 'ground', x, y }), confirm: (plantId, on = true) => self.confirm(plantId, on), layers: (on) => { if (self.layersOpen !== !!on) self.run('layers'); }, fit: () => self.fit(false), run: (act, d) => self.run(act, d), setStyle: (k) => self.run('style', { style: k }), pickAt: (px, py) => { const q = self.pickForm(px, py); return q ? { id: q.id, plantId: q.plantId } : null; }, drawnList: () => (self.drawn || []).map((q) => ({ id: q.id, plantId: q.plantId, x: q.x, y: q.y, radiusM: q.radiusM, heightM: q.heightM ?? null, estimated: !!q.estimated })),
      screenOf: (x, y) => { const sc = self.ui.scene, p = sc.project(x, y, sc.zAt(x, y)), r = self.ui.canvas.getBoundingClientRect(); return [r.left + p[0], r.top + p[1]]; },
      exports: { planSvg: () => self.planSvg(), scheduleCsv: () => self.scheduleCsv(), scheduleRows: () => self.scheduleRows(), mixSpec: () => self.mixSpec(), bloomCsv: () => self.bloomCsv(), modelJson: () => self.modelJson(), geometryJson: () => self.geometryJson(), packageHtml: () => self.packageHtml(), communityPlan: (bedId = null) => self.communityPlan(bedId) },
      tour: { support: () => recordSupport(), state: () => (self.tour ? self.tour.state() : { mode: 'off' }), stops: () => (self.tourStops() || []).map((s) => ({ key: s.key, bedId: s.bedId || null, name: s.name || null, cam: s.cam })), play: () => self.tourPlay(), record: () => self.tourPlay({ record: true }), pause: () => (self.tour ? self.tour.pause() : false), resume: () => self.tourResume(), exit: () => self.tourExit(), seasons: (on) => { if (self.tourSeasons !== !!on) self.run('tourSeasons'); return self.tourSeasons; } }, lastDownload: () => (self.lastDownload ? { name: self.lastDownload.name, type: self.lastDownload.type, bytes: self.lastDownload.bytes } : null) };
  }
}
