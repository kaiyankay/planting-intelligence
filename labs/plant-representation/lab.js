// Plant Representation Lab · three scenes over ONE plant geometry renderer (src/plantgeo).
//
//   Plant Library     one plant at a time, turned and measured: does its geometry hold from every side?
//   Plant Community   a small designed community: do the plants read as a landscape when they stand together?
//   Actual Bed        a bed as the placement engine of Planting Intelligence placed it (data/*.json, exported from the
//                     product, see tools/export-bed.js): every plant where it is, at its recorded size.
// The lab only arranges what the renderer is given. It never moves, adds or resizes a plant of the Actual Bed.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PlantRenderer, STYLES } from '../../src/plantgeo/renderer.js';
import { SPECIES, FORM, habitOf } from '../../src/plantgeo/species.js';
import { rng, hash } from '../../src/plantgeo/build.js';
import { communityLayout } from './community.js';

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DEG = Math.PI / 180;
const SEASON_OF = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'];
const SEASON_TONE = '#c4b6c2', LEAF_TONE = '#9fb38f', NEUTRAL_TONE = '#b7bcb0';      // the product's own tones (src/overview/overview.js)
const f2 = (v) => String(+(+v).toFixed(2));

// How a plant is drawn in one month. The rule is Planting Intelligence's own (src/overview/overview.js · lookOf): only what
// is on record changes the drawing; a plant without a flowering record is drawn whole and uncoloured.
function lookOf(rec, month, form) {
  if (!rec) return { state: 'none', flower: null };
  const fl = Array.isArray(rec.flowering) ? rec.flowering : null, winter = month === 11 || month <= 1, S = SEASON_OF[month], sea = !fl && rec.seasons && rec.seasons.length ? rec.seasons : null, grow = rec.growth && rec.growth.length ? rec.growth : null, herb = !/tree|shrub/i.test(form || '');
  if (fl && fl[month]) return { state: 'flower', flower: rec.flowerTone || null };
  if (sea && sea.includes(S)) return { state: 'season', flower: rec.flowerTone || SEASON_TONE };
  if (winter && rec.evergreen === false) return { state: 'rest', flower: null };
  if (grow && !grow.includes(S) && rec.evergreen !== true && herb) return { state: 'quiet', flower: null };
  if (fl || sea) return { state: 'leaf', flower: null };
  return { state: 'none', flower: null };
}
const STATE_WORD = { flower: 'in flower (month on record)', season: 'in its flowering season (on record)', leaf: 'in leaf', quiet: 'outside its recorded season of growth', rest: 'leafless (recorded as deciduous)', none: 'no flowering record: drawn whole, uncoloured' };

// ------------------------------------------------------------------------------------------------ stage
const canvas = $('#view'), stage = $('#stage');
let gl; try { gl = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: true, powerPreference: 'high-performance' }); } catch (e) { stage.insertAdjacentHTML('beforeend', '<p class="fail">This drawing needs WebGL, which this browser has not made available.</p>'); throw e; }
const DPR = Math.min(window.devicePixelRatio || 1, 2); gl.setPixelRatio(DPR);
const scene = new THREE.Scene(), plants = new PlantRenderer(), groundG = new THREE.Group(); scene.add(groundG, plants.group);
const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000), persp = new THREE.PerspectiveCamera(30, 1, 0.05, 2000);
let camera = ortho, controls = null, dirty = true, whole = false;      // whole: the view is a fit nobody has moved, so a new stage size fits again
const S = { scene: 'community', view: 'axo', style: 'A', month: 6, scale: 'whole', lib: { key: 'sporobolus-heterolepis', height: null, spread: null, detail: 'auto', specimen: 0 }, bedId: null };
const DATA = { records: {}, beds: [], bed: null }, cur = { list: [], bounds: new THREE.Box3(), focus: null };
const view = { target: new THREE.Vector3(), az: 45 * DEG, half: 4 };      // half: metres from the centre of the view to its top
const POLAR = { plan: 0.0005, axo: 52 * DEG, persp: 66 * DEG };

function bind() {
  if (controls) controls.dispose(); camera = S.view === 'persp' ? persp : ortho;
  controls = new OrbitControls(camera, canvas); controls.enableDamping = true; controls.dampingFactor = 0.12; controls.zoomToCursor = true; controls.screenSpacePanning = true;
  controls.minPolarAngle = S.view === 'plan' ? 0 : 4 * DEG; controls.maxPolarAngle = S.view === 'plan' ? 0.001 : 89 * DEG; controls.minZoom = 1 / 120; controls.maxZoom = 1 / 0.12; controls.minDistance = 0.4; controls.maxDistance = 600;
  controls.addEventListener('change', () => { dirty = true; }); controls.addEventListener('start', () => { whole = false; });
  place(POLAR[S.view]);
}
// the camera, from the view: its target, its azimuth, how much it shows
function place(polar) {
  const dir = new THREE.Vector3(Math.sin(polar) * Math.sin(view.az), Math.cos(polar), Math.sin(polar) * Math.cos(view.az));
  if (camera === ortho) { ortho.zoom = 1 / view.half; ortho.position.copy(view.target).addScaledVector(dir, 400); } else persp.position.copy(view.target).addScaledVector(dir, view.half / Math.tan((persp.fov * DEG) / 2));
  camera.up.set(0, 1, 0); controls.target.copy(view.target); camera.lookAt(view.target); camera.updateProjectionMatrix(); controls.update(); dirty = true;
}
// what the camera shows now, back into the view (so that a change of view keeps the place and the scale)
function read() { view.target.copy(controls.target); view.az = controls.getAzimuthalAngle(); view.half = camera === ortho ? 1 / ortho.zoom : camera.position.distanceTo(controls.target) * Math.tan((persp.fov * DEG) / 2); }
function resize() { const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return; gl.setSize(w, h, false); const a = w / h; ortho.left = -a; ortho.right = a; ortho.top = 1; ortho.bottom = -1; ortho.updateProjectionMatrix(); persp.aspect = a; persp.updateProjectionMatrix(); dirty = true; if (whole && controls) fit(cur.bounds, { pad: S.scene === 'library' ? 1.22 : 1.08 }); }
// fit a box to the stage, seen from where the camera stands
function fit(box = cur.bounds, { polar = null, pad = 1.1 } = {}) {
  if (box.isEmpty()) return; read(); const p = polar ?? (S.view === 'plan' ? POLAR.plan : controls.getPolarAngle()), c = box.getCenter(new THREE.Vector3());
  const dir = new THREE.Vector3(Math.sin(p) * Math.sin(view.az), Math.cos(p), Math.sin(p) * Math.cos(view.az)), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(); if (right.lengthSq() < 0.5) right.set(Math.cos(view.az), 0, -Math.sin(view.az));
  const up = new THREE.Vector3().crossVectors(dir, right).normalize(), a = stage.clientWidth / Math.max(1, stage.clientHeight), v = new THREE.Vector3(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  const see = (x, y, z, r) => { v.set(x, y, z).sub(c); const px = v.dot(right), py = v.dot(up); x0 = Math.min(x0, px - r); x1 = Math.max(x1, px + r); y0 = Math.min(y0, py - r * Math.cos(p)); y1 = Math.max(y1, py + r * Math.cos(p)); };
  // the plants themselves (foot and top of each), not the corners of their box: a flat bed with one tree fills the stage
  if (box === cur.bounds && cur.list.length) { for (const q of cur.list) { see(q.x, q.y, q.z, q.spread / 2); see(q.x, q.y + q.height, q.z, q.spread / 2); } for (const g of cur.ground || []) see(g[0], g[1], g[2], 0); }
  else for (let i = 0; i < 8; i++) see(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 0);
  view.target.copy(c).addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2); view.half = Math.max((y1 - y0) / 2, (x1 - x0) / 2 / a) * pad * (camera === persp ? 1.16 : 1); place(p); whole = true;   // a perspective draws the near side larger: more room
}

// ------------------------------------------------------------------------------------------------ ground
const lineMat = new THREE.LineBasicMaterial({ color: 0xaeb5a8 }), groundMat = new THREE.MeshBasicMaterial({ color: 0xf6f4ee, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
function clearGround() { for (const o of [...groundG.children]) { groundG.remove(o); o.geometry.dispose(); if (o.material.map) { o.material.map.dispose(); o.material.dispose(); } } }
const lines = (pts, loop = false) => { const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), o = new (loop ? THREE.LineLoop : THREE.LineSegments)(g, lineMat); o.renderOrder = 1; groundG.add(o); return o; };
// a level bed inside a ring [[x, z]]
function flatGround(ring) { const sh = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, -z))), g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, groundMat); m.renderOrder = 0; groundG.add(m); lines(ring.map(([x, z]) => [x, 0.004, z]), true); }
// the ground of an actual bed: its real heights on a grid, cut to its outline
function bedGround(B) {
  const G = B.ground, nx = G.nx, nz = G.ny, g = new THREE.PlaneGeometry(1, 1, nx - 1, nz - 1), pos = g.attributes.position;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) pos.setXYZ(j * nx + i, G.x0 + i * G.step, G.z[j * nx + i], -(G.y0 + j * G.step));
  const cv = document.createElement('canvas'), k = Math.min(2048 / ((nx - 1) * G.step), 2048 / ((nz - 1) * G.step), 60); cv.width = Math.ceil((nx - 1) * G.step * k); cv.height = Math.ceil((nz - 1) * G.step * k); const c = cv.getContext('2d'); c.fillStyle = '#fff';
  for (const ring of B.rings) { c.beginPath(); ring.forEach(([x, y], i) => { const px = (x - G.x0) * k, py = (y - G.y0) * k; if (i) c.lineTo(px, py); else c.moveTo(px, py); }); c.closePath(); c.fill(); }
  const tex = new THREE.CanvasTexture(cv); tex.flipY = false; const uv = g.attributes.uv; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) uv.setXY(j * nx + i, i / (nx - 1), j / (nz - 1));
  g.computeBoundingSphere(); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: groundMat.color, alphaMap: tex, alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })); m.userData.ground = true; groundG.add(m);
  for (const ring of B.rings) lines(ring.map(([x, y, z]) => [x, z + 0.01, -y]), true);
}
// the measure of a single plant: its spread on the ground, its height on a staff beside it
function measure(H, Sp) { const r = Sp / 2, x = -r - Math.max(0.08, Sp * 0.14), t = Math.max(0.02, H * 0.02), seg = [[-r, 0, 0], [r, 0, 0], [-r, 0, -t], [-r, 0, t], [r, 0, -t], [r, 0, t], [x, 0, 0], [x, H, 0]], step = H > 3 ? 1 : H > 0.6 ? 0.5 : 0.1;
  for (let y = 0; y <= H + 1e-6; y += step) seg.push([x - t, y, 0], [x + t, y, 0]); seg.push([x - t * 1.6, H, 0], [x + t * 1.6, H, 0]); lines(seg); return seg; }
function paint() { const s = STYLES[S.style]; gl.setClearColor(s.paper); groundMat.color.set(s.ground); lineMat.color.set(s.edge); for (const o of groundG.children) if (o.userData.ground) o.material.color.set(s.ground); plants.setStyle(S.style); dirty = true; }

// ------------------------------------------------------------------------------------------------ scenes
const recOf = (plantId) => DATA.records[String(plantId || '').replace(/^(taxon|cand):/, '')] || null;
const specimenId = (key, n) => { for (let i = 0; i < 400; i++) { const id = `lib-${key}-${i}`; if (Math.floor(hash(id + 'v') * 3) === n) return id; } return `lib-${key}`; };
const libDef = (key) => (SPECIES[key] ? { key, ...SPECIES[key] } : { key, ...FORM[key.replace('form:', '')] });
function libPlant() {
  const L = S.lib, d = libDef(L.key), rec = d.level === 'species' ? recOf(d.plantId || L.key) : null, form = d.gen, k = lookOf(rec, S.month, form);
  if (L.height === null) { const into = (v, rg) => (rg ? Math.max(rg[0], Math.min(rg[1], v)) : v); L.height = into(d.trial.height, rec && rec.heightRange); L.spread = into(d.trial.spread, rec && rec.spreadRange); }   // the size on record where there is one, else the lab's trial size
  return { def: d, rec, look: k, plant: { id: specimenId(L.key, L.specimen), plantId: d.level === 'species' ? L.key : null, form, x: 0, y: 0, z: 0, height: L.height, spread: L.spread, color: (rec && rec.leaf) || LEAF[d.gen], flower: k.flower, state: S.lib.state || k.state } };
}
const LEAF = { grass: '#a9b78d', perennial: '#93aa82', fern: '#74946c', groundcover: '#7f9b73', shrub: '#71906a', tree: '#9cb680' };

function build({ keepView = false } = {}) {
  clearGround(); let list = [], box = new THREE.Box3(), caption = ''; cur.ground = null;
  if (S.scene === 'library') { const { def, plant, look } = libPlant(); list = [plant]; cur.ground = measure(plant.height, plant.spread); plants.setDetail(S.lib.detail === 'auto' ? 'auto' : +S.lib.detail);
    caption = `<b>${esc(def.label)}</b>${def.latin ? `<i>${esc(def.latin)}</i>` : ''}<span class="tag">${def.level === 'species' ? 'Species habit · parametric' : 'General growth form'}</span>`; cur.look = look; }
  else if (S.scene === 'community') { const C = communityLayout(); flatGround(C.ring); plants.setDetail('auto'); cur.ground = C.ring.map(([x, z]) => [x, 0, z]);
    list = C.plants.map((q) => { const rec = recOf(q.plantId), k = lookOf(rec, S.month, q.form); return { ...q, color: (rec && rec.leaf) || q.color, flower: k.flower, state: k.state }; }); }
  else if (DATA.bed) { const B = DATA.bed; bedGround(B); plants.setDetail('auto'); cur.ground = B.rings.flatMap((ring) => ring.map(([x, y, z]) => [x, z, -y]));
    // the state of each species in this month is the product's own (exported per month); a perennial it draws neutral keeps green leaves here
    list = B.plants.map((q) => { const sp = B.species[q.plantId] || {}, st = (sp.states && sp.states[S.month]) || 'none', hb = habitOf({ plantId: q.plantId, form: sp.form }), trial = !(q.heightM > 0);
      return { id: q.id, plantId: q.plantId, form: sp.form, x: q.x, y: q.z, z: -q.y, height: trial ? hb.trial.height : q.heightM, spread: q.radiusM * 2, color: !sp.color || sp.color === NEUTRAL_TONE ? LEAF_TONE : sp.color, flower: st === 'flower' || st === 'season' ? sp.flowerTone : null, state: st, trial }; }); }
  for (const q of list) { box.expandByPoint(new THREE.Vector3(q.x - q.spread / 2, q.y, q.z - q.spread / 2)); box.expandByPoint(new THREE.Vector3(q.x + q.spread / 2, q.y + q.height, q.z + q.spread / 2)); }
  cur.list = list; cur.bounds = box; plants.set(list); $('#caption').innerHTML = caption; if (!keepView) scale(S.scene === 'library' ? 'whole' : S.scale); dirty = true;
}
// three scales of looking: all of it, a community of plants, one plant close
function scale(name) {
  S.scale = name; if (name === 'whole' || S.scene === 'library') { fit(cur.bounds, { polar: POLAR[S.view], pad: S.scene === 'library' ? 1.22 : 1.08 }); return; }
  const c = new THREE.Vector3(); cur.list.forEach((q) => c.add(new THREE.Vector3(q.x, q.y, q.z))); c.divideScalar(Math.max(1, cur.list.length));
  // the herb nearest the middle of the planting: a place where plants stand together
  let best = null, bd = 1e9; for (const q of cur.list) { if (q.height > 2.2) continue; const d = Math.hypot(q.x - c.x, q.z - c.z); if (d < bd) { bd = d; best = q; } } if (!best) best = cur.list[0]; if (!best) return;
  whole = false; read(); view.target.set(best.x, best.y + (name === 'close' ? best.height * 0.45 : 0.4), best.z); view.half = name === 'close' ? Math.max(0.7, best.height * 1.25) : 3.4; place(S.view === 'plan' ? POLAR.plan : name === 'close' ? 62 * DEG : POLAR[S.view]);
}

// ------------------------------------------------------------------------------------------------ panel
const seg = (group, items, on) => `<div class="seg" data-group="${group}">${items.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(v) === String(on)}">${t}</button>`).join('')}</div>`;
const seasonBlock = (note = '') => `<section><h2>Season</h2><div class="field"><label for="month">Month</label><output>${MON[S.month]}</output><input id="month" type="range" min="0" max="11" step="1" value="${S.month}"><div class="months">${MON.map((m, i) => `<span class="${i === S.month ? 'on' : ''}">${m[0]}</span>`).join('')}</div></div>${note ? `<p class="hint">${note}</p>` : ''}</section>`;
const scaleBlock = () => `<section><h2>Scale</h2><div class="row wide">${seg('scale', [['whole', S.scene === 'bed' ? 'Whole bed' : 'Whole'], ['community', 'Community'], ['close', 'Close-up']], S.scale)}</div></section>`;
function schedule(list, nameOf) { const by = new Map(); for (const q of list) { const k = q.plantId || q.form; by.set(k, (by.get(k) || 0) + 1); } const rows = [...by.entries()].sort((a, b) => b[1] - a[1]);
  return `<div class="sched">${rows.map(([k, n]) => `<span>${nameOf(k)}</span><span>${n}</span>`).join('')}<span class="sum">Plants</span><span>${list.length}</span></div>`; }
// a size slider: its note says what the record gives, and when the slider has left it
const sizeNote = (what, v, rg) => (!rg ? `no ${what} on record · lab trial value` : `on record ${rg[0] === rg[1] ? f2(rg[0]) : f2(rg[0]) + '–' + f2(rg[1])} m${v < rg[0] - 0.005 || v > rg[1] + 0.005 ? ' · <i class="flag">outside the record</i>' : ''}`);
const sizeField = (id, label, v, trial, rg) => `<div class="field"><label for="${id}">${label}</label><output>${f2(v)} m</output><input id="${id}" type="range" min="${Math.min(trial * 0.35, rg ? rg[0] * 0.6 : 1e9).toFixed(2)}" max="${Math.max(trial * 2, rg ? rg[1] * 1.3 : 0).toFixed(2)}" step="0.01" value="${v}"><span class="note">${sizeNote(id, v, rg)}</span></div>`;
function panel() {
  const P = $('#panel'); let h = '';
  if (S.scene === 'library') { const L = S.lib, { def, rec, look } = libPlant(), t = def.trial, hr = rec && rec.heightRange, sr = rec && rec.spreadRange, pick = (k, d) => `<button type="button" data-lib="${k}" aria-pressed="${k === L.key}">${esc(d.label)}<small>${d.latin ? esc(d.latin) : ''}</small></button>`;
    h = `<section><h2>Species habit</h2><div class="pick">${Object.entries(SPECIES).map(([k, d]) => pick(k, d)).join('')}</div></section>
<section><h2>General growth form</h2><div class="pick">${Object.entries(FORM).map(([k, d]) => pick('form:' + k, d)).join('')}</div></section>
<section><h2>Size</h2>
${sizeField('height', 'Height', L.height, t.height, hr)}${sizeField('spread', 'Spread', L.spread, t.spread, sr)}</section>
<section><h2>Geometry</h2><div class="row"><span>Detail</span>${seg('detail', [['auto', 'Auto'], [0, 'Far'], [1, 'Mid'], [2, 'Close']], L.detail)}</div><div class="row"><span>Specimen</span>${seg('specimen', [[0, '1'], [1, '2'], [2, '3']], L.specimen)}</div></section>
${rec && (rec.flowering || rec.seasons || rec.evergreen === false) ? seasonBlock(esc(MON[S.month] + ' · ' + STATE_WORD[look.state])) : `<section><h2>Season</h2><p class="hint" style="margin:0">${def.level === 'species' ? 'No season on record for this plant: drawn whole, flower uncoloured.' : 'A general form carries no season record.'}</p></section>`}`; }
  else if (S.scene === 'community') { const C = communityLayout(); h = `${scaleBlock()}${seasonBlock()}<section><h2>Community</h2>${schedule(C.plants, (k) => esc((libDef(habitOf({ plantId: k }).key).label)))}<p class="hint">A study layout for representation, the same in both styles. Not a planting recommendation.</p></section>`; }
  else { const B = DATA.bed; if (!B) h = '<section><h2>Actual bed</h2><p class="hint" style="margin:0">No exported bed is available.</p></section>';
    else { const trial = new Set(cur.list.filter((q) => q.trial).map((q) => q.plantId)), name = (k) => { const sp = B.species[k] || {}; return `${esc(sp.common || sp.latin || k)}${trial.has(k) ? ' <i class="flag">*</i>' : ''}<br><i>${esc(({ species: 'species habit', genus: 'habit of its genus' })[habitOf({ plantId: k, form: sp.form }).level] || 'general ' + String(sp.form || '').toLowerCase())}${['rest', 'quiet'].includes(sp.states && sp.states[S.month]) ? ' · dormant in ' + MON[S.month] : ''}</i>`; };
      h = `${DATA.beds.length > 1 ? `<section><h2>Bed</h2><div class="pick">${DATA.beds.map((b) => `<button type="button" data-bed="${esc(b.id)}" aria-pressed="${b.id === S.bedId}">${esc(b.title)}<small class="n">${b.plants.toLocaleString()}</small></button>`).join('')}</div></section>` : ''}${scaleBlock()}${seasonBlock()}
<section><h2>${esc(B.title)}</h2>${schedule(cur.list, name)}${trial.size ? `<p class="hint"><i class="flag">*</i> no height on record: drawn at a lab trial height, not written back.</p>` : ''}<p class="hint">${esc(B.source)}</p></section>`; } }
  P.innerHTML = h;
}
function chrome() { $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.scene === S.scene))); $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === S.view))); $$('[data-style]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.style === S.style))); $('#lab').dataset.scene = S.scene; }

document.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, g = b.closest('[data-group]')?.dataset.group;
  if (d.scene) { S.scene = d.scene; S.scale = 'whole'; chrome(); build(); panel(); }
  else if (d.view) { const w = whole; read(); S.view = d.view; chrome(); bind(); if (w) fit(cur.bounds, { polar: POLAR[S.view], pad: S.scene === 'library' ? 1.22 : 1.08 }); }
  else if (d.style) { S.style = d.style; chrome(); paint(); }
  else if (d.act === 'fit') { S.scale = 'whole'; fit(cur.bounds, { pad: S.scene === 'library' ? 1.22 : 1.08 }); panel(); }
  else if (d.lib) { S.lib.key = d.lib; S.lib.height = null; build(); panel(); }
  else if (d.bed) { loadBed(d.bed).then(() => { build(); panel(); }); }
  else if (g === 'detail') { S.lib.detail = d.v; build({ keepView: true }); panel(); }
  else if (g === 'specimen') { S.lib.specimen = +d.v; build({ keepView: true }); panel(); }
  else if (g === 'scale') { scale(d.v); panel(); }
});
document.addEventListener('input', (e) => { const t = e.target; if (t.id === 'month') { S.month = +t.value; build({ keepView: true }); panel(); $('#month').focus(); }
  else if (t.id === 'height' || t.id === 'spread') { S.lib[t.id] = +t.value; t.previousElementSibling.textContent = f2(+t.value) + ' m'; const rec = libPlant().rec; t.nextElementSibling.innerHTML = sizeNote(t.id, +t.value, rec && rec[t.id + 'Range']); build({ keepView: true }); } });

// ------------------------------------------------------------------------------------------------ data and loop
async function json(url) { try { const r = await fetch(url); return r.ok ? await r.json() : null; } catch { return null; } }
async function loadBed(id) { const b = DATA.beds.find((x) => x.id === id); if (!b) return; DATA.bed = await json('./data/' + b.file); S.bedId = id; }
// While the camera moves on a slow graphics card the drawing goes lighter (fewer pixels, the costliest plants one step
// simpler) and comes back whole as soon as it rests. On a fast card nothing changes.
let last = 0, ms = 16, drawn = 0, run = 0, light = false;
function quality(on) { if (light === on) return; light = on; gl.setPixelRatio(on ? Math.min(DPR, 1.25) : DPR); gl.setSize(stage.clientWidth, stage.clientHeight, false); plants.budget = on ? 1.0e6 : 7e6; dirty = true; }
function frame(t) {
  requestAnimationFrame(frame); controls.update(); if (camera === persp) persp.userData.distance = persp.position.distanceTo(controls.target);
  if (!dirty && light && t - drawn > 220) quality(false);
  if (!dirty) return; dirty = false; const dt = t - drawn; drawn = t;
  if (dt < 120) { run++; ms = ms * 0.75 + dt * 0.25; if (!light && run > 5 && ms > 24) quality(true); } else { run = 0; ms = 16; }
  plants.update(camera, stage.clientWidth, stage.clientHeight, gl.getPixelRatio()); gl.render(scene, camera);
  if (t - last > 250) { last = t; const s = plants.stats, lod = ['far', 'mid', 'close'].filter((_, i) => s.lod[i]).join(' + '); $('#readout').textContent = `${s.plants.toLocaleString()} plant${s.plants === 1 ? '' : 's'} · ${s.drawn.toLocaleString()} in view · detail ${lod || '–'} · ${(s.verts / 1e6).toFixed(2)} M vertices`; }
}
async function start() {
  const Q0 = new URLSearchParams(location.search);
  const [rec, beds] = await Promise.all([json('./data/records.json'), json('./data/beds.json')]); DATA.records = (rec && rec.records) || {}; DATA.beds = (beds && beds.beds) || []; if (DATA.beds.length) await loadBed(Q0.get('bed') && DATA.beds.some((b) => b.id === Q0.get('bed')) ? Q0.get('bed') : (DATA.beds.find((b) => b.plants >= 200) || DATA.beds[0]).id);
  // a link can open the lab on a given scene, view, style, month, scale and plant (?scene=library&plant=acer-palmatum&style=B)
  const Q = new URLSearchParams(location.search), has = (k, list) => Q.has(k) && list.includes(Q.get(k));
  if (has('scene', ['library', 'community', 'bed'])) S.scene = Q.get('scene'); if (has('view', ['plan', 'axo', 'persp'])) S.view = Q.get('view'); if (has('style', ['A', 'B'])) S.style = Q.get('style'); if (has('scale', ['whole', 'community', 'close'])) S.scale = Q.get('scale');
  if (Q.has('month')) S.month = Math.max(0, Math.min(11, (+Q.get('month') || 1) - 1)); if (Q.has('plant') && (SPECIES[Q.get('plant')] || FORM[Q.get('plant').replace('form:', '')])) S.lib.key = Q.get('plant'); if (has('detail', ['0', '1', '2'])) S.lib.detail = Q.get('detail'); if (Q.has('az')) view.az = +Q.get('az') * DEG; if (has('state', ['flower', 'leaf', 'rest'])) S.lib.state = Q.get('state'); if (has('specimen', ['0', '1', '2'])) S.lib.specimen = +Q.get('specimen');
  resize(); new ResizeObserver(resize).observe(stage); chrome(); bind(); paint(); build(); panel(); requestAnimationFrame(frame); $('#lab').dataset.ready = '1';
  window.PlantLab = { S, plants, view, cur, gl, scene, get camera() { return camera; }, get light() { return light; }, get ms() { return ms; }, fit, scale, build, rng };
}
start();
