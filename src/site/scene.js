// Linework renderer of the site model: orthographic camera, opaque white massing, depth-tested feature
// edges, crowns as outlined volumes. It only draws the model; it owns no site data.
// World (three.js, y up) = (x - cx, z - z0, -(y - cy)) in metres, vertical scale 1:1.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { polysOf } from '../lib/geom.js';
import { treeLobes, rng } from './trees.js';
import { FILL, LINE, TREE_OUTLINE, POINT, PAPER, ACCENT, NODATA_RGBA } from './style.js';
import { paintClassed } from './analysis.js';
import { SunLight, CAST } from './light.js';

const GROUND_STEP = 2;          // m, display mesh (queries use the 1 m grid)
const LIFT = 0.04;              // m, lines above the surface they lie on
const DEG = Math.PI / 180;
// THE CUT-AWAY OF THE CROWNS (setReveal). Where a crown stands between the eye and ground that is being shown (the planted
// beds of Design Review), it is not drawn: its outline ends there and what grows under it is seen. The crown is still there
// for the sun, so its shade lies on the planting. tReveal: R = how much the ground at a place is shown (feathered), G = its
// height; the place is where the line of sight through the crown meets the ground.
const REVEAL_GLSL = `uniform sampler2D tReveal; uniform mat3 uRevealMat; uniform vec4 uRevealV; uniform vec3 uRevealEye; uniform vec3 uRevealK; uniform vec4 uRevealCol[4]; uniform vec4 uRevealColY;
float revealAt(vec3 wp) { if (uRevealK.x < 0.5) return 0.0; vec3 d = uRevealV.w > 0.5 ? uRevealV.xyz : normalize(wp - uRevealEye); float r = 0.0;
  // what stands tall in the design (a tree): the line of sight passes through its column
  float dd = dot(d.xz, d.xz); for (int i = 0; i < 4; i++) { vec4 c = uRevealCol[i]; if (c.z <= 0.0) continue; vec2 o = c.xy - wp.xz; float s = dd > 1e-6 ? max(0.0, dot(o, d.xz) / dd) : 0.0, y = wp.y + d.y * s - uRevealColY[i];
    r = max(r, (1.0 - smoothstep(c.z, c.z + 1.4, length(o - d.xz * s))) * step(-0.6, y) * (1.0 - smoothstep(c.w, c.w + 1.2, y))); }
  // the ground that is shown: the line of sight ends on it
  if (d.y > -0.03) return r;
  float y = uRevealK.y + 0.5 * uRevealK.z; vec4 t = vec4(0.0); for (int i = 0; i < 2; i++) { vec3 g = wp + d * ((y - wp.y) / d.y); t = texture2D(tReveal, (uRevealMat * vec3(g.xz, 1.0)).xy); y = uRevealK.y + t.g * uRevealK.z; } return max(r, t.r); }`;
const REVEAL_PX = 2, REVEAL_GROW = 1.0, REVEAL_FEATHER = 2.4;      // px per metre of the map · metres a shown bed reaches beyond its edge · metres of feather
const CROWN_LIT = 0.9;              // how solid a crown is drawn while the drawing is lit
const LENS_MIN = 3.2, LENS_EYE = 1.6;      // the perspective lens: metres between the eye and the point looked at, and the least height of the eye above the ground
export const VIEW_PRESETS = { axo: { az: 292, el: 38 }, plan: { az: 0, el: 90 } };

const ease = (t) => 1 - Math.pow(1 - t, 3);

export class SiteScene {
  constructor(canvas, model, opts = {}) {
    this.canvas = canvas; this.m = model; this.opts = opts;
    const [u0, v0, u1, v1] = opts.crop || model.ctxUV; this.uvBox = [u0, v0, u1, v1];
    const c = model.xy((u0 + u1) / 2, (v0 + v1) / 2); this.cx = c[0]; this.cy = c[1];
    this.z0 = model.doc.terrain.statsInContext.meanM;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: true, preserveDrawingBuffer: !!opts.preserve, powerPreference: 'high-performance' });
    this.renderer.setClearColor(PAPER, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -3000, 3000);
    this.controls = new OrbitControls(this.camera, canvas);
    Object.assign(this.controls, { enableDamping: false, zoomToCursor: true, screenSpacePanning: true, minZoom: 0.6, maxZoom: 240, maxPolarAngle: 86 * DEG, rotateSpeed: 0.7, zoomSpeed: 1.4 });
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.addEventListener('change', () => { this._userMoved = true; this.requestRender(); });
    this.controls.addEventListener('start', () => { this._cancelTween(); });
    this.lineMats = []; this.layers = {}; this.frames = 0; this._raf = 0; this._tween = null; this.onRender = null;
    this.treeMode = 'veil'; this.view = 'axo'; this.fills = { ...FILL }; this.crownK = 1; this._paintCache = new Map();
    this.vis = { buildings: true, hardscape: true, softscape: true, existingTrees: true, fixedElements: true, candidatePlantable: true, contours: true, sections: false, baseFills: true };
    this.lit = false; this.sun = null; this.sunCasters = new Set(); this.leafOn = 1;
    this._build();
    this.resize();
  }

  // ---------------------------------------------------------------- coordinates
  W(x, y, z) { return new THREE.Vector3(x - this.cx, z - this.z0, -(y - this.cy)); }
  w3(x, y, z, out, o) { out[o] = x - this.cx; out[o + 1] = z - this.z0; out[o + 2] = -(y - this.cy); }
  local(v) { return [v.x + this.cx, -v.z + this.cy, v.y + this.z0]; }
  zAt(x, y) { const z = this.m.sampleZ(x, y); return z === null ? this.z0 : z; }
  inBox(x, y, pad = 0) { const [u, v] = this.m.uv(x, y), b = this.uvBox; return u >= b[0] - pad && u <= b[2] + pad && v >= b[1] - pad && v <= b[3] + pad; }
  get wpp() { return 1 / this.camera.zoom; }                  // world metres per CSS pixel

  // ---------------------------------------------------------------- build
  _group(name) { const g = new THREE.Group(); g.name = name; this.scene.add(g); this.layers[name] = g; return g; }
  _lines(group, key, segs, opts = {}) {
    if (!segs.length) return null;
    const [w, color] = LINE[key];
    const geo = new LineSegmentsGeometry(); geo.setPositions(segs);
    const mat = new LineMaterial({ color, linewidth: w, worldUnits: false, alphaToCoverage: true, dashed: !!opts.dashed, dashSize: opts.dash || 1.2, gapSize: opts.gap || 0.9, depthTest: opts.depthTest !== false });
    this.lineMats.push(mat);
    const o = new LineSegments2(geo, mat); if (opts.dashed) o.computeLineDistances();
    o.renderOrder = opts.order ?? 5; o.frustumCulled = false; o.userData.style = key; group.add(o); return o;
  }
  // polyline in local xy draped on the terrain -> segment list
  _drape(ring, out, lift = LIFT, clip = true) {
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / 2));
      for (let k = 0; k < n; k++) {
        const x0 = a[0] + ((b[0] - a[0]) * k) / n, y0 = a[1] + ((b[1] - a[1]) * k) / n, x1 = a[0] + ((b[0] - a[0]) * (k + 1)) / n, y1 = a[1] + ((b[1] - a[1]) * (k + 1)) / n;
        if (clip && !(this.inBox(x0, y0, 0.01) && this.inBox(x1, y1, 0.01))) continue;
        const o = out.length; out.length += 6; this.w3(x0, y0, this.zAt(x0, y0) + lift, out, o); this.w3(x1, y1, this.zAt(x1, y1) + lift, out, o + 3);
      }
    }
  }
  _ringsOf(geometry) { const r = []; for (const p of polysOf(geometry)) for (const ring of p) r.push(ring); return r; }
  // is this ring edge on the context boundary? (clipped features should not draw the cut as a kerb)
  _onBoundary(a, b) { const m = this.m, B = m.ctxUV, e = 0.02, p = m.uv(a[0], a[1]), q = m.uv(b[0], b[1]);
    return (Math.abs(p[0] - B[0]) < e && Math.abs(q[0] - B[0]) < e) || (Math.abs(p[0] - B[2]) < e && Math.abs(q[0] - B[2]) < e) || (Math.abs(p[1] - B[1]) < e && Math.abs(q[1] - B[1]) < e) || (Math.abs(p[1] - B[3]) < e && Math.abs(q[1] - B[3]) < e); }
  _drapeGeom(geometry, out, lift) { for (const ring of this._ringsOf(geometry)) { let run = [ring[0]]; for (let i = 0; i < ring.length - 1; i++) { if (this._onBoundary(ring[i], ring[i + 1])) { if (run.length > 1) this._drape(run, out, lift); run = [ring[i + 1]]; } else run.push(ring[i + 1]); } if (run.length > 1) this._drape(run, out, lift); } }

  _build() {
    const m = this.m;
    this._buildGround();
    // ground linework
    let seg = []; for (const h of m.hardscape) this._drapeGeom(h.geometry, seg); this._lines(this._group('hardscape'), 'hard', seg);
    seg = []; for (const s of m.softscape) this._drapeGeom(s.geometry, seg, LIFT + 0.01); this._lines(this._group('softscape'), 'soft', seg);
    seg = []; for (const c of m.candidates) this._drapeGeom(c.geometry, seg, LIFT + 0.02); this._lines(this._group('candidatePlantable'), 'candidate', seg);
    const gc = this._group('contours'); seg = []; const segI = [];
    for (const c of m.doc.terrain.contours.lines) { const out = c.index ? segI : seg; const pts = c.coordinates; for (let i = 0; i < pts.length - 1; i++) { if (!(this.inBox(pts[i][0], pts[i][1]) && this.inBox(pts[i + 1][0], pts[i + 1][1]))) continue; const o = out.length; out.length += 6; this.w3(pts[i][0], pts[i][1], this.zAt(pts[i][0], pts[i][1]) + LIFT, out, o); this.w3(pts[i + 1][0], pts[i + 1][1], this.zAt(pts[i + 1][0], pts[i + 1][1]) + LIFT, out, o + 3); } }
    this._lines(gc, 'contour', seg, { order: 4 }); this._lines(gc, 'contourIndex', segI, { order: 4 });
    seg = []; for (const s of m.sections) this._drapeGeom(s.geometry, seg, LIFT + 0.06); this._lines(this._group('sections'), 'section', seg, { dashed: true, dash: 1.6, gap: 1.1 });
    this._buildBuildings(); this._buildTrees(); this._buildFixed(); this._buildScaleBar();
    this.anaG = this._group('analysis'); this._buildDesign(); this.hi = this._group('highlight'); this.cutG = this._group('cut');
    this.applyVisibility();
  }

  _buildGround() {
    const m = this.m, [u0, v0, u1, v1] = this.uvBox, nu = Math.round((u1 - u0) / GROUND_STEP), nv = Math.round((v1 - v0) / GROUND_STEP);
    const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx = [];
    const zEdge = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const [x, y] = m.xy(u0 + (i * (u1 - u0)) / nu, v0 + (j * (v1 - v0)) / nv), z = this.zAt(x, y), k = j * (nu + 1) + i;
      this.w3(x, y, z, pos, k * 3); uv[k * 2] = i / nu; uv[k * 2 + 1] = j / nv;
      if (i === 0 || j === 0 || i === nu || j === nv) zEdge.push(z);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, d, a, d, c); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const k = Math.min(18, 4096 / (u1 - u0)); this.gk = k;
    const mk = () => { const c = document.createElement('canvas'); c.width = Math.round((u1 - u0) * k); c.height = Math.round((v1 - v0) * k); return c; };
    this.gCanvas = mk(); this.ok = k / 2; this.oCanvas = document.createElement('canvas'); this.oCanvas.width = Math.round((u1 - u0) * this.ok); this.oCanvas.height = Math.round((v1 - v0) * this.ok);
    const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
    this.gTex = tex(this.gCanvas); this.oTex = tex(this.oCanvas);
    const g = this._group('ground');
    this.ground = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.gTex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); this.ground.renderOrder = 0; g.add(this.ground);
    this.overlay = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.oTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); this.overlay.renderOrder = 10; this.overlay.visible = false; g.add(this.overlay);
    // thin terrain edge: real relief along the boundary, a light skirt below it
    const zb = Math.min(...zEdge) - 0.7, ring = [];
    for (let i = 0; i <= nu; i++) ring.push(m.xy(u0 + (i * (u1 - u0)) / nu, v0)); for (let j = 1; j <= nv; j++) ring.push(m.xy(u1, v0 + (j * (v1 - v0)) / nv));
    for (let i = nu - 1; i >= 0; i--) ring.push(m.xy(u0 + (i * (u1 - u0)) / nu, v1)); for (let j = nv - 1; j >= 0; j--) ring.push(m.xy(u0, v0 + (j * (v1 - v0)) / nv));
    const sp = [], si = [], top = [], bot = [], vert = [];
    for (let i = 0; i < ring.length - 1; i++) {
      const a = ring[i], b = ring[i + 1], za = this.zAt(a[0], a[1]), zbb = this.zAt(b[0], b[1]), o = sp.length / 3;
      for (const [p, z] of [[a, za], [b, zbb], [b, zb], [a, zb]]) { const t = [0, 0, 0]; this.w3(p[0], p[1], z, t, 0); sp.push(...t); }
      si.push(o, o + 1, o + 2, o, o + 2, o + 3);
      let q = top.length; top.length += 6; this.w3(a[0], a[1], za + 0.01, top, q); this.w3(b[0], b[1], zbb + 0.01, top, q + 3);
      q = bot.length; bot.length += 6; this.w3(a[0], a[1], zb, bot, q); this.w3(b[0], b[1], zb, bot, q + 3);
    }
    for (const [u, v] of [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]) { const p = m.xy(u, v), q = vert.length; vert.length += 6; this.w3(p[0], p[1], this.zAt(p[0], p[1]), vert, q); this.w3(p[0], p[1], zb, vert, q + 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setIndex(si);
    const skirt = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: '#FAFAF8', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); g.add(skirt);
    this._lines(g, 'context', top, { order: 6 }); this._lines(g, 'contextThin', bot); this._lines(g, 'contextThin', vert);
    this.zBase = zb;
    this.paintGround();
  }
  _path(geometry, k = this.gk) { const p = new Path2D(), b = this.uvBox; for (const ring of this._ringsOf(geometry)) { ring.forEach((q, i) => { const [u, v] = this.m.uv(q[0], q[1]), x = (u - b[0]) * k, y = (b[3] - v) * k; if (i) p.lineTo(x, y); else p.moveTo(x, y); }); p.closePath(); } return p; }
  paintGround() {
    const m = this.m, c = this.gCanvas, g = c.getContext('2d'), V = this.vis;
    const F = this.fills; g.fillStyle = F.paper; g.fillRect(0, 0, c.width, c.height);
    if (V.baseFills && !this.exploded) {
      if (V.hardscape) for (const h of m.hardscape) { g.fillStyle = h.type === 'Driveway' ? F.driveway : h.type === 'Concrete' ? F.concrete : F.pedestrian; g.fill(this._path(h.geometry), 'evenodd'); }
      if (V.softscape) for (const s of m.softscape) { g.fillStyle = s.type === 'Lawn' ? F.lawn : F.bed; g.fill(this._path(s.geometry), 'evenodd'); }
      if (V.candidatePlantable) for (const k of m.candidates) { g.fillStyle = F.candidate; g.fill(this._path(k.geometry), 'evenodd'); }
      if (V.fixedElements) for (const f of m.fixed) if (f.kind === 'waterFeature') { g.fillStyle = F.water; g.fill(this._path(f.geometry), 'evenodd'); }
    }
    if (this.quiet && !this.exploded) { const b = this.uvBox, k = this.gk, W = c.width, H = c.height; g.save(); g.lineWidth = 1;
      for (const [step, col] of [[5, '#F0F1EC'], [25, '#E4E7DF']]) { g.strokeStyle = col; g.beginPath(); for (let u = Math.ceil(b[0] / step) * step; u <= b[2]; u += step) { const x = Math.round((u - b[0]) * k) + 0.5; g.moveTo(x, 0); g.lineTo(x, H); } for (let v = Math.ceil(b[1] / step) * step; v <= b[3]; v += step) { const y = Math.round((b[3] - v) * k) + 0.5; g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); }
      g.restore(); }
    this.gTex.needsUpdate = true; this.requestRender();
  }

  _buildBuildings() {
    const m = this.m, g = this._group('buildings'), pos = [], col = [], idx = [], owner = [];
    const roof = new THREE.Color(FILL.roof), wl = new THREE.Color(FILL.wallLight), wd = new THREE.Color(FILL.wallDark), tmp = new THREE.Color();
    const main = [], vert = [], base = []; const light = [Math.cos(215 * DEG), Math.sin(215 * DEG)];   // fixed drawing light, plan direction only
    const wn = [], pushV = (x, y, z, c, nx = 0, ny = 0) => { const o = pos.length; pos.length += 3; this.w3(x, y, z, pos, o); col.push(c.r, c.g, c.b); wn.push(nx, ny); return o / 3; };
    this.bldTop = new Map();
    for (const b of m.buildings) {
      const parts = b.displayParts || b.parts; let best = null;
      for (const p of parts) {
        const top = b.baseZ + p.heightM, low = b.baseZ - 2.5;
        for (const poly of polysOf(p.geometry)) {
          if (!poly[0].some((q) => this.inBox(q[0], q[1], 1))) continue;
          const strip = (r) => r.slice(0, -1).map((q) => new THREE.Vector2(q[0], q[1]));
          const contour = strip(poly[0]), holes = poly.slice(1).map(strip), all = contour.concat(...holes), start = pos.length / 3, f0 = idx.length / 3;
          for (const v of all) pushV(v.x, v.y, top, roof);
          for (const t of THREE.ShapeUtils.triangulateShape(contour, holes)) idx.push(start + t[0], start + t[1], start + t[2]);
          for (const [ri, ring] of poly.entries()) {
            const n = ring.length - 1; let area = 0; for (let i = 0; i < n; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
            const out = (area > 0 ? 1 : -1) * (ri ? -1 : 1);            // +1: outward normal is (dy, -dx)
            for (let i = 0; i < n; i++) {
              const a = ring[i], c = ring[i + 1], dx = c[0] - a[0], dy = c[1] - a[1], len = Math.hypot(dx, dy) || 1;
              const t = 0.5 + 0.5 * out * ((dy / len) * light[0] - (dx / len) * light[1]);
              tmp.copy(wd).lerp(wl, Math.max(0, Math.min(1, t)));
              const ox = (out * dy) / len, oy = (-out * dx) / len, v0 = pushV(a[0], a[1], low, tmp, ox, oy), v1 = pushV(c[0], c[1], low, tmp, ox, oy), v2 = pushV(c[0], c[1], top, tmp, ox, oy), v3 = pushV(a[0], a[1], top, tmp, ox, oy);
              idx.push(v0, v1, v2, v0, v2, v3);
              let o = main.length; main.length += 6; this.w3(a[0], a[1], top, main, o); this.w3(c[0], c[1], top, main, o + 3);
              // wall corner: only where the plan really turns and the faces are not pixel steps
              const p0 = ring[(i - 1 + n) % n], l0 = Math.hypot(a[0] - p0[0], a[1] - p0[1]), turn = Math.abs(Math.atan2((a[0] - p0[0]) * dy - (a[1] - p0[1]) * dx, (a[0] - p0[0]) * dx + (a[1] - p0[1]) * dy));
              if (turn > 28 * DEG && (len > 1.6 || l0 > 1.6)) { o = vert.length; vert.length += 6; this.w3(a[0], a[1], this.zAt(a[0], a[1]), vert, o); this.w3(a[0], a[1], top, vert, o + 3); }
            }
            this._drape(ring, base, LIFT + 0.03);
          }
          for (let f = f0; f < idx.length / 3; f++) owner[f] = b.id;
          if (!best || p.heightM > best.h) { let sx = 0, sy = 0; for (const v of contour) { sx += v.x; sy += v.y; } best = { h: p.heightM, x: sx / contour.length, y: sy / contour.length, z: top }; }
        }
      }
      if (best) this.bldTop.set(b.id, best);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    this.bldMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
    this.bldMesh.userData.owner = owner; this.bldMesh.layers.enable(CAST); this.bldWall = new Float32Array(wn); g.add(this.bldMesh);
    this._lines(g, 'bldBase', base); this._lines(g, 'bldVert', vert); this._lines(g, 'bldMain', main, { order: 6 });
  }

  _buildTrees() {
    const m = this.m, g = this._group('existingTrees'), sph = [], cone = [], trunk = [], vein = [];
    this.treeOf = { sphere: [], cone: [] }; this.treeHead = new Map();
    for (const t of m.trees) {
      if (!t.present || m.removedTrees.has(t.id)) continue; const c = t.geometry.coordinates; if (!this.inBox(c[0], c[1], 0)) continue;      // a tree the designer removes (01) is not drawn; the record keeps it
      const L = treeLobes(t); if (!L) continue;
      const gz = t.groundZ, h = t.heightM.value;
      let o = trunk.length; trunk.length += 6; this.w3(c[0], c[1], gz, trunk, o); this.w3(c[0], c[1], gz + L.cb + (t.form === 'conifer' ? 0 : L.ch * 0.3), trunk, o + 3);
      this.treeHead.set(t.id, { x: c[0], y: c[1], z: gz + h, r: t.crownRadiusM.value, zm: gz + L.cb + L.ch / 2 });
      const R = rng(t.id + 'v');
      for (const [i, l] of L.lobes.entries()) {
        if (l.cone) { cone.push(l); this.treeOf.cone.push(t.id); continue; }
        sph.push(l); this.treeOf.sphere.push(t.id);
        if (i === 0 && l.r > 1.6) { // a few branch-like arcs on the surface of the main lobe (hidden on the far side by depth)
          const k = l.r > 4 ? 3 : 2, a0 = R() * 6.283;
          for (let j = 0; j < k; j++) { const az = a0 + (j / k) * 6.283 + (R() - 0.5) * 0.9, p0 = 2.75, p1 = 0.75 + R() * 0.5; let prev = null;
            for (let s = 0; s <= 8; s++) { const ph = p0 + ((p1 - p0) * s) / 8, q = [l.x + l.r * 1.015 * Math.sin(ph) * Math.cos(az + s * 0.035), l.y + l.r * 1.015 * Math.sin(ph) * Math.sin(az + s * 0.035), l.z + l.ry * 1.015 * Math.cos(ph)];
              if (prev) { o = vein.length; vein.length += 6; this.w3(prev[0], prev[1], prev[2], vein, o); this.w3(q[0], q[1], q[2], vein, o + 3); } prev = q; } }
        }
      }
    }
    this._lines(g, 'trunk', trunk); this.veins = this._lines(g, 'vein', vein);
    const hullMat = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, uniforms: { uW: { value: 0.1 }, uBias: { value: 1.1 }, uColor: { value: new THREE.Color(TREE_OUTLINE.color) } },
      // outline = back faces pushed out by a constant screen width; their depth is pushed back by about one lobe radius,
      // so a lobe's rim is hidden where another lobe of the crown lies behind it and only the outline of the whole crown is drawn
      vertexShader: 'uniform float uW; uniform float uBias; varying vec3 vRevW; void main(){ mat3 m3 = mat3(instanceMatrix); vec3 s2 = vec3(dot(m3[0],m3[0]), dot(m3[1],m3[1]), dot(m3[2],m3[2])); vec3 nW = normalize(mat3(modelMatrix) * (m3 * (normal / s2))); vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vRevW = wp.xyz; wp.xyz += nW * uW; gl_Position = projectionMatrix * viewMatrix * wp; gl_Position.z += uBias * sqrt(s2.x) * (-projectionMatrix[2][2]); }',
      fragmentShader: 'uniform vec3 uColor; varying vec3 vRevW;\n' + REVEAL_GLSL + '\nvoid main(){ if (revealAt(vRevW) > 0.46) discard; gl_FragColor = vec4(uColor, 1.0); \n#include <colorspace_fragment>\n }' });
    this.revealU = { tReveal: { value: null }, uRevealMat: { value: new THREE.Matrix3() }, uRevealV: { value: new THREE.Vector4(0, -1, 0, 1) }, uRevealEye: { value: new THREE.Vector3() }, uRevealK: { value: new THREE.Vector3(0, 0, 1) }, uRevealCol: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uRevealColY: { value: new THREE.Vector4() } };
    Object.assign(hullMat.uniforms, this.revealU);
    this.hullMat = hullMat;
    this.crownDepth = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
    this.crownDepth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.revealU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRevW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRevW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRevW;\n' + REVEAL_GLSL).replace('#include <color_fragment>', '#include <color_fragment>\nif (revealAt(vRevW) > 0.5) discard;'); };
    this.crownFill = new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    // lit (setLit): a crown is a pale body in the sun, toned on the side turned away from it; a deciduous crown with its leaves
    // down is drawn fainter. Unlit (uSunK 0) it is the flat veil it always was.
    this.crownSun = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunK: { value: 0 }, uSunShade: { value: new THREE.Color(1, 1, 1) }, uLeaf: { value: 1 } };
    this.crownFill.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, this.crownSun, this.revealU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aDecid; varying vec3 vSunN; varying float vDecid; varying vec3 vRevW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRevW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n{ mat3 m3 = mat3(instanceMatrix); vec3 s2 = vec3(dot(m3[0], m3[0]), dot(m3[1], m3[1]), dot(m3[2], m3[2])); vSunN = normalize(mat3(modelMatrix) * (m3 * (normal / s2))); vDecid = aDecid; }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSunN; varying float vDecid; varying vec3 vRevW; uniform vec3 uSun, uSunShade; uniform float uSunK, uLeaf;\n' + REVEAL_GLSL).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= 1.0 - smoothstep(0.06, 0.5, revealAt(vRevW));\n{ float l = smoothstep(-0.3, 0.5, dot(normalize(vSunN), uSun)); diffuseColor.rgb *= mix(vec3(1.0), mix(uSunShade, vec3(1.0), l), uSunK); diffuseColor.a *= mix(1.0, mix(1.0, mix(0.3, 1.0, uLeaf), vDecid), uSunK); }'); };
    const mat4 = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    const make = (geo, list, kind) => {
      if (!list.length) return [];
      const out = [], dec = new Float32Array(list.length); list.forEach((l, i) => { const t = m.byId.get(this.treeOf[kind][i]); dec[i] = t && t.leafHabit && t.leafHabit.value === 'evergreen' ? 0 : 1; }); geo.setAttribute('aDecid', new THREE.InstancedBufferAttribute(dec, 1));
      for (const [mat, order] of [[this.crownDepth, 20], [this.crownFill, 21], [hullMat, 22]]) {
        const im = new THREE.InstancedMesh(geo, mat, list.length); im.frustumCulled = false; im.renderOrder = order; im.userData.kind = kind;
        list.forEach((l, i) => {
          if (l.cone) mat4.compose(this.W(l.x, l.y, l.z0 + l.hgt / 2), q, new THREE.Vector3(l.r, l.hgt, l.r)); else mat4.compose(this.W(l.x, l.y, l.z), q, new THREE.Vector3(l.r, l.ry, l.r));
          im.setMatrixAt(i, mat4);
          if (mat === this.crownFill) { const t = m.byId.get(this.treeOf[kind][i]); im.setColorAt(i, col.set(t.leafHabit.value === 'evergreen' ? FILL.crownEvergreen : FILL.crown)); }
        });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; g.add(im); out.push(im);
      }
      return out;
    };
    const coneGeo = new THREE.ConeGeometry(1, 1, 14, 1, false), cp = coneGeo.attributes.position, cn = coneGeo.attributes.normal;
    for (let i = 0; i < cp.count; i++) if (cn.getY(i) < -0.9) { const r = Math.hypot(cp.getX(i), cp.getZ(i)); if (r > 0.5) cn.setXYZ(i, cp.getX(i) / r, 0, cp.getZ(i) / r); }   // base rim pushes outwards, so a cone keeps its outline in plan
    this.crownMeshes = [...make(new THREE.IcosahedronGeometry(1, 3), sph, 'sphere'), ...make(coneGeo, cone, 'cone')];
    this.pickCrowns = this.crownMeshes.filter((o) => o.material === this.crownDepth);
    for (const o of this.pickCrowns) o.layers.enable(CAST);
    // what a crown casts: not a solid. Light falls through it in patches the size of its boughs, and through a deciduous
    // crown almost freely while its leaves are down (uLeaf: 0 bare .. 1 in full leaf).
    this.crownCast = new THREE.ShaderMaterial({ uniforms: { uLeaf: { value: 1 }, uDense: { value: 0.74 } }, side: THREE.BackSide,      // the far side casts: the side in the sun never shades itself
     
      vertexShader: 'attribute float aDecid; varying vec3 vW; varying float vD; void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = wp.xyz; vD = aDecid; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: 'uniform float uLeaf, uDense; varying vec3 vW; varying float vD; float h31(vec3 p){ p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); } float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); } void main(){ float n = 0.6 * vn(vW * 0.9) + 0.4 * vn(vW * 2.3 + 7.0); float keep = uDense * mix(1.0, mix(0.2, 1.0, uLeaf), vD); if (smoothstep(0.28, 0.72, n) > keep) discard; gl_FragColor = vec4(1.0); }' });
  }

  // the existing trees drawn again after the set of standing trees changed (01: a tree removed or put back). The group is
  // built anew from the model; the theme and the tree mode are applied again by the caller's next restyle.
  rebuildTrees() {
    const g = this.layers.existingTrees, pos = g ? g.position.clone() : null, vis = g ? g.visible : true;
    if (g) { for (const o of [...g.children]) { g.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material && o.material.isLineMaterial) { const i = this.lineMats.indexOf(o.material); if (i >= 0) this.lineMats.splice(i, 1); o.material.dispose(); } } this.scene.remove(g); for (const mt of [this.hullMat, this.crownDepth, this.crownFill]) if (mt) mt.dispose(); }
    this._buildTrees(); const n = this.layers.existingTrees; if (pos) n.position.copy(pos); n.visible = vis;
    this._themeKey = null; this.setTreeMode(this.treeMode); this.resize(); this.requestRender();
  }

  _buildFixed() {
    const m = this.m, g = this._group('fixedElements'), seg = [];
    for (const f of m.fixed) if (f.geometry.type !== 'Point') this._drapeGeom(f.geometry, seg, LIFT + 0.03);
    this._lines(g, 'fixed', seg);
    for (const kind of Object.keys(POINT)) {
      const pts = [];
      for (const f of m.fixed) if (f.kind === kind && this.inBox(...f.geometry.coordinates)) { const c = f.geometry.coordinates, o = pts.length; pts.length += 3; this.w3(c[0], c[1], this.zAt(c[0], c[1]) + 0.25, pts, o); }
      if (!pts.length) continue;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: POINT[kind][0], size: POINT[kind][1], sizeAttenuation: false })); p.renderOrder = 7; p.userData.kind = kind; g.add(p);
    }
  }
  _buildScaleBar() { // a 20 m bar lying on the ground just outside the model edge: true in every view
    const m = this.m, b = this.uvBox, g = this._group('scale'), seg = [], v = b[1] - 5, u1 = b[2] - 4, u0 = u1 - 20, z = this.zBase + 0.7;
    const add = (ua, va, ub, vb) => { const p = m.xy(ua, va), q = m.xy(ub, vb), o = seg.length; seg.length += 6; this.w3(p[0], p[1], z, seg, o); this.w3(q[0], q[1], z, seg, o + 3); };
    add(u0, v, u1, v); for (const u of [u0, u0 + 10, u1]) add(u, v - 1.2, u, v + 1.2); add(u0 + 5, v - 0.6, u0 + 5, v + 0.6);
    this._lines(g, 'scale', seg);
    this.scaleBar = { a: [...m.xy(u0, v - 4), z], b: [...m.xy(u1, v - 4), z], mid: [...m.xy(u0 + 10, v - 4), z] };
  }

  // ---------------------------------------------------------------- visibility and display modes
  applyVisibility() {
    for (const k of ['buildings', 'hardscape', 'softscape', 'existingTrees', 'fixedElements', 'candidatePlantable', 'contours', 'sections']) if (this.layers[k]) this.layers[k].visible = !!this.vis[k];
    this.paintGround(); this.requestRender();
  }
  // R3.2 · EXPLODED AXONOMETRIC. The layers of the one model, lifted apart so that what the Site Model is assembled from can be
  // read: terrain, surfaces, plantable areas, buildings, trees. The same groups, moved; nothing is rebuilt, no query changes,
  // and picking is switched off by the caller while it is shown.
  explodeLevels() {
    const m = this.m, b = this.uvBox, top = Math.max(0, ...m.buildings.map((x) => Math.max(0, ...(x.displayParts || x.parts || []).map((q) => q.heightM || 0)))), g = 20;
    const lv = [['contours', 'Terrain', 0, ['ground', 'contours']], ['hardscape', 'Paths, lawns and planting', g, ['hardscape', 'softscape']], ['candidatePlantable', 'Plantable areas', g * 2, ['candidatePlantable', 'fixedElements']], ['buildings', 'Buildings', g * 3, ['buildings']], ['existingTrees', 'Existing trees', g * 3 + Math.min(34, top) + 10, ['existingTrees']]];
    const c = m.xy(b[0], b[3]); return lv.map(([key, label, dy, groups]) => ({ key, label, dy, groups, pos: [c[0], c[1], this.z0 + dy] }));
  }
  // lift: 0 = assembled, 1 = fully apart. setExplode(on) is the end state at once; fitFly moves to it.
  setExplode(on, lift) {
    on = !!on; const k = lift ?? (on ? 1 : 0); if (!!this.exploded === on && k === (this.liftK || 0)) return; const was = !!this.exploded; this.exploded = on;
    if (on && !this.plateG) { const m = this.m, b = this.uvBox, g = new THREE.Group(); g.name = 'plates'; this.plateG = g; this.scene.add(g);
      const ring = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([u, v]) => m.xy(u, v));
      for (const l of this.explodeLevels().slice(1)) { const lg = new THREE.Group(); lg.userData.dy = l.dy; g.add(lg); const seg = [], pos = [];      // each plate is drawn at its level's ground and lifted with it
        for (let i = 0; i < 4; i++) { const a = ring[i], q = ring[(i + 1) % 4], o = seg.length; seg.length += 6; this.w3(a[0], a[1], this.z0 - 0.6, seg, o); this.w3(q[0], q[1], this.z0 - 0.6, seg, o + 3); const t = [0, 0, 0]; this.w3(a[0], a[1], this.z0 - 0.7, t, 0); pos.push(...t); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
        const plate = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#FDFDFB', transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide })); plate.renderOrder = 1; lg.add(plate); this._lines(lg, 'contextThin', seg, { order: 6 }); }
      this._res(); }
    if (!on && this.plateG) { this.scene.remove(this.plateG); this.plateG.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.plateG = null; }
    this.setLift(on ? k : 0); if (was !== on) this.paintGround(); this.requestRender();
  }
  setLift(k) {
    this.liftK = k; for (const l of this.explodeLevels()) for (const n of l.groups) if (this.layers[n]) this.layers[n].position.y = l.dy * k;
    if (this.plateG) for (const c of this.plateG.children) c.position.y = c.userData.dy * k;
    this.requestRender();
  }
  // A FITTED MOVE of the Site Setup camera (a view change, Exploded and back): the lift goes k0 → k1 while the direction of view
  // turns to az1 / el1, and every frame is the camera camAt(k, az, el) that frames the model as it is then, so it stays whole in
  // the free canvas all the way. The scale follows one steady curve from start to end; where the fit needs less (a turn shows the
  // long site across the diagonal) the curve takes one smooth dip, measured on the path beforehand, instead of following every
  // wobble of the fit. A camera the user moved by hand is left gradually.
  fitFly(k1, camAt, { az1, el1, ms = 900, onEnd } = {}) {
    this._cancelTween(); if (k1 > 0) this.setExplode(true, this.liftK || 0);
    const k0 = this.exploded ? this.liftK || 0 : 0, from = this.getCamera(), moved = !!this._userMoved, daz = ((az1 - from.az + 540) % 360) - 180, el0 = from.el;
    const z0 = from.zoom, z1 = camAt(k1, az1, el1).zoom, base = (e) => Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * e);
    let dip = 0; for (let i = 1; i < 24; i++) { const e = i / 24, f = camAt(k0 + (k1 - k0) * e, from.az + daz * e, el0 + (el1 - el0) * e).zoom / base(e); if (f < 1) dip = Math.max(dip, (1 - f) / Math.sqrt(Math.sin(Math.PI * e))); }
    dip = Math.min(0.8, dip * 1.02);
    const done = () => { this._tweenEnd = null; if (k1 > 0) this.setLift(k1); else this.setExplode(false); this.setCamera(camAt(k1, from.az + daz, el1)); this._after(); if (onEnd) onEnd(); };
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || ms <= 0 || this.opts.noMotion) { done(); return; }
    const t0 = performance.now(); this._tweenEnd = done;
    const step = (now) => {
      const t = Math.max(0, Math.min(1, (now - t0) / ms)), e = ease(t), k = k0 + (k1 - k0) * e; if (this.exploded) this.setLift(k);
      const c = camAt(k, from.az + daz * e, el0 + (el1 - el0) * e);
      c.zoom = Math.min(c.zoom, base(e) * (1 - dip * Math.sqrt(Math.sin(Math.PI * e))));
      if (moved) { const w = (1 - e) * (1 - e); for (const q of ['x', 'y', 'z']) c[q] = c[q] + (from[q] - c[q]) * w; }
      this.setCamera(c); this._render(); if (t < 1) this._tween = requestAnimationFrame(step); else { this._tween = null; done(); }
    };
    this._tween = requestAnimationFrame(step);
  }
  // The stack at lift k, each object at its own level: the block and the scale stay on the ground, the surface corners stand at
  // every plate, buildings rise with the buildings, roofs and crowns with the trees (no object lifted further than its layer).
  explodePoints(k = 1) {
    const L = this.explodeLevels(), lift = (key) => { const l = L.find((x) => x.groups.includes(key)); return (l ? l.dy : 0) * k; }, out = [];
    for (const q of this.sitePoints(true)) {
      const kind = q[3];
      if (kind === 'surf') { out.push(q); for (const l of L.slice(1)) out.push([q[0], q[1], Math.max(q[2], this.z0) + l.dy * k]); }
      else if (kind === 'bld') out.push([q[0], q[1], q[2] + lift('buildings')]);
      else if (kind === 'tree' || kind === 'crown') out.push([q[0], q[1], q[2] + lift('existingTrees')]);
      else out.push(q);
    }
    return out;
  }
  setLayer(id, on) { if (this.vis[id] === !!on) return; this.vis[id] = !!on; this.applyVisibility(); }
  // A QUIET GROUND (04 with no site layer shown): the terrain surface stays where it is and carries the beds; its edge lines and
  // skirt step out and a light 5 m grid, square to the mall, gives the scale. A way of drawing: no geometry changes.
  setQuiet(on) { on = !!on; if (!!this.quiet === on) return; this.quiet = on; const g = this.layers.ground; if (g) for (const c of g.children) if (c !== this.ground && c !== this.overlay) c.visible = !on; this.paintGround(); }
  setTreeMode(mode) { // solid | veil | outline
    this.treeMode = mode; const f = this.crownFill;
    f.opacity = mode === 'solid' ? 1 : mode === 'veil' ? (this.view === 'plan' ? 0.26 : 0.5) * this.crownK : 0; f.visible = mode !== 'outline';
    if (this.lit && this.view !== 'plan') { f.opacity = CROWN_LIT; f.visible = true; }      // in the light a crown is a body, whatever the emphasis
    f.needsUpdate = true; this.requestRender();
  }

  // display emphasis: line weights, line colours and ground fills. Geometry and data are not touched.
  // theme = { lines: { styleKey: [width px, colour] }, fills: { ... }, treeOutline, crownOpacity }
  restyle(theme = {}) {
    const key = JSON.stringify(theme); if (key === this._themeKey) return; this._themeKey = key;
    const L = theme.lines || {};
    this.scene.traverse((o) => { const k = o.userData && o.userData.style; if (k && LINE[k] && o.material && o.material.isLineMaterial) { const s = L[k] || LINE[k]; o.material.linewidth = s[0]; o.material.color.set(s[1]); } if (o.isPoints && o.userData && POINT[o.userData.kind]) o.material.color.set(theme.points || POINT[o.userData.kind][0]); });
    this.fills = { ...FILL, ...(theme.fills || {}) };
    this.hullMat.uniforms.uColor.value.set(theme.treeOutline || TREE_OUTLINE.color);
    this.crownK = theme.crownOpacity ?? 1; this.setTreeMode(this.treeMode); this.paintGround();
  }

  // ---------------------------------------------------------------- overlay (analysis layers and selection), display only
  // specs, drawn in order, each optionally clipped to `clip` (list of geometries: the display scope):
  //   { type:'classed', lattice, classes, key }   values quantised into classes (see analysis.js)
  //   { type:'field', lattice, ramp, domain }     continuous ramp
  //   { type:'hatch', geometries, color }  { type:'fill', geometries, color }
  setOverlay(specs) {
    const c = this.oCanvas, g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    const b = this.uvBox, k = this.ok;
    for (const s of specs || []) {
      g.save(); g.globalAlpha = s.opacity ?? 1;
      if (s.clip) { const cp = new Path2D(); for (const geo of s.clip) cp.addPath(this._path(geo, k)); g.clip(cp, 'evenodd'); }
      if (s.type === 'classed') {
        let im = s.key && this._paintCache.get(s.key);
        if (!im) { im = document.createElement('canvas'); im.width = c.width; im.height = c.height; const ig = im.getContext('2d'); ig.putImageData(paintClassed(ig, s.lattice, s.classes, b, k), 0, 0);
          if (s.key) { if (this._paintCache.size >= 6) this._paintCache.delete(this._paintCache.keys().next().value); this._paintCache.set(s.key, im); } }
        g.imageSmoothingEnabled = false; g.drawImage(im, 0, 0);
      } else if (s.type === 'field') {
        const L = s.lattice, im = document.createElement('canvas'); im.width = L.nu; im.height = L.nv; const ig = im.getContext('2d'), d = ig.createImageData(L.nu, L.nv), [lo, hi] = s.domain;
        for (let j = 0; j < L.nv; j++) for (let i = 0; i < L.nu; i++) { const v = L.values[j * L.nu + i], o = ((L.nv - 1 - j) * L.nu + i) * 4; const col = Number.isNaN(v) ? NODATA_RGBA : [...s.ramp((v - lo) / (hi - lo || 1)), 255]; d.data[o] = col[0]; d.data[o + 1] = col[1]; d.data[o + 2] = col[2]; d.data[o + 3] = col[3]; }
        ig.putImageData(d, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        g.drawImage(im, (L.u0 - b[0]) * k, (b[3] - (L.v0 + L.nv * L.cellM)) * k, L.nu * L.cellM * k, L.nv * L.cellM * k);
      } else if (s.type === 'hatch') {
        const p = document.createElement('canvas'); p.width = p.height = 10; const pg = p.getContext('2d'); pg.strokeStyle = s.color || '#9A9E95'; pg.lineWidth = 0.9; pg.beginPath(); pg.moveTo(-2, 12); pg.lineTo(12, -2); pg.moveTo(-7, 7); pg.lineTo(7, -7); pg.moveTo(3, 17); pg.lineTo(17, 3); pg.stroke();
        g.fillStyle = g.createPattern(p, 'repeat'); for (const geo of s.geometries) g.fill(this._path(geo, k), 'evenodd');
      } else if (s.type === 'fill') { g.fillStyle = s.color; for (const geo of s.geometries) g.fill(this._path(geo, k), 'evenodd'); }
      g.restore();
    }
    this.overlay.visible = !!(specs && specs.length); this.oTex.needsUpdate = true; this.requestRender();
  }
  // analysis linework lying on the terrain, in screen-pixel widths like every other line of the drawing.
  // sets: [{ segs: Float32Array [u0, v0, u1, v1, ...] in the mall frame, color, width, dashed, lift }]
  setAnalysisLines(sets) {
    const grp = this.anaG;
    for (const o of [...grp.children]) { grp.remove(o); o.geometry.dispose(); const i = this.lineMats.indexOf(o.material); if (i >= 0) this.lineMats.splice(i, 1); o.material.dispose(); }
    for (const s of sets || []) {
      const out = [], q = s.segs;
      for (let i = 0; i < q.length; i += 4) this._drape([this.m.xy(q[i], q[i + 1]), this.m.xy(q[i + 2], q[i + 3])], out, s.lift ?? LIFT + 0.05, false);
      if (!out.length) continue;
      const geo = new LineSegmentsGeometry(); geo.setPositions(out);
      const mat = new LineMaterial({ color: s.color, linewidth: s.width, worldUnits: false, alphaToCoverage: true, dashed: !!s.dashed, dashSize: 1.0, gapSize: 0.8 });
      this.lineMats.push(mat); const o = new LineSegments2(geo, mat); if (s.dashed) o.computeLineDistances(); o.renderOrder = s.order ?? 12; o.frustumCulled = false; grp.add(o);
    }
    this._res(); this.requestRender();
  }
  // ---------------------------------------------------------------- design layers (Phase 02), display only
  // A second draped texture, over the plantable framework only and finer than the site overlay, for class
  // fills, beds and overlay fragments; and keyed linework given in local metres. The mesh uses the vertices of
  // the ground mesh it lies on, so it has exactly the ground's depth in every view.
  _buildDesign() {
    const m = this.m, B = this.uvBox; let b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of m.candidates) for (const r of this._ringsOf(c.geometry)) for (const q of r) { const [u, v] = m.uv(q[0], q[1]); b = [Math.min(b[0], u), Math.min(b[1], v), Math.max(b[2], u), Math.max(b[3], v)]; }
    // The ground mesh divides its box into a whole number of steps, so its step is GROUND_STEP only where the box is a multiple of
    // it (a 91 m box is cut into 46 steps of 1.978 m). The vertices here are taken at the ground's own indices, with the ground's
    // own expression, so the two surfaces are the same surface on every site. Where the step is exactly GROUND_STEP nothing differs.
    const NU = Math.round((B[2] - B[0]) / GROUND_STEP), NV = Math.round((B[3] - B[1]) / GROUND_STEP), su = (B[2] - B[0]) / NU, sv = (B[3] - B[1]) / NV, gu = (i) => B[0] + (i * (B[2] - B[0])) / NU, gv = (j) => B[1] + (j * (B[3] - B[1])) / NV;
    const i0 = Math.max(0, Math.floor((b[0] - 3 - B[0]) / su)), i1 = Math.min(NU, Math.ceil((b[2] + 3 - B[0]) / su)), j0 = Math.max(0, Math.floor((b[1] - 3 - B[1]) / sv)), j1 = Math.min(NV, Math.ceil((b[3] + 3 - B[1]) / sv));
    const u0 = gu(i0), v0 = gv(j0), u1 = gu(i1), v1 = gv(j1), nu = i1 - i0, nv = j1 - j0;
    this.dBox = [u0, v0, u1, v1]; this.dk = Math.min(24, 4096 / (u1 - u0));
    const pos = new Float32Array((nu + 1) * (nv + 1) * 3), uv = new Float32Array((nu + 1) * (nv + 1) * 2), idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [x, y] = m.xy(gu(i0 + i), gv(j0 + j)), k = j * (nu + 1) + i; this.w3(x, y, this.zAt(x, y), pos, k * 3); uv[k * 2] = i / nu; uv[k * 2 + 1] = j / nv; }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, bb = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, bb, d, a, d, c); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    this.dCanvas = document.createElement('canvas'); this.dCanvas.width = Math.round((u1 - u0) * this.dk); this.dCanvas.height = Math.round((v1 - v0) * this.dk);
    this.dTex = new THREE.CanvasTexture(this.dCanvas); this.dTex.colorSpace = THREE.SRGBColorSpace; this.dTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy(); this.dTex.generateMipmaps = true; this.dTex.minFilter = THREE.LinearMipmapLinearFilter;
    this.dMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: this.dTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }));
    // THE GRAIN OF SOIL (setGrain): where a stage paints soil on this surface, it is crumbed and flecked in metres of the ground,
    // at any zoom (the painted canvas alone is a blur close up). Off, the surface is exactly what is painted.
    this.grainU = { uGrain: { value: new THREE.Vector3(0, (u1 - u0), (v1 - v0)) } };
    this.dMesh.material.onBeforeCompile = (sh) => { sh.uniforms.uGrain = this.grainU.uGrain;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uGrain;
float gh21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gvn(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(gh21(i), gh21(i + vec2(1.0, 0.0)), f.x), mix(gh21(i + vec2(0.0, 1.0)), gh21(i + vec2(1.0, 1.0)), f.x), f.y); }`).replace('#include <map_fragment>', `#include <map_fragment>
  if (uGrain.x > 0.0) { vec2 gm = vMapUv * uGrain.yz; float gw = max(fwidth(gm.x), fwidth(gm.y)), k1 = clamp(1.5 - gw * 18.0, 0.0, 1.0), k2 = clamp(1.5 - gw * 52.0, 0.0, 1.0);
    float crumb = 0.55 * gvn(gm * 8.0) + 0.45 * gvn(gm * 21.0 + 7.3), speck = gvn(gm * 58.0 + 3.1);
    diffuseColor.rgb *= 1.0 + uGrain.x * ((crumb - 0.5) * 0.34 * k1 + (0.2 * smoothstep(0.66, 0.9, speck) - 0.3 * smoothstep(0.64, 0.9, 1.0 - speck)) * k2); }`); };
    this.dMesh.renderOrder = 11; this.dMesh.visible = false; this.layers.ground.add(this.dMesh);
    this.designG = this._group('design'); this.dLines = new Map();
  }
  // fn(g, P, k): g = cleared 2D context of the design canvas, P(x, y) -> its pixel for a local point, k = pixels per metre. Return false if nothing was drawn.
  designPaint(fn) {
    const c = this.dCanvas, g = c.getContext('2d'), b = this.dBox, k = this.dk, m = this.m; g.clearRect(0, 0, c.width, c.height);
    const any = fn ? fn(g, (x, y) => { const [u, v] = m.uv(x, y); return [(u - b[0]) * k, (b[3] - v) * k]; }, k) !== false : false;
    this.dMesh.visible = any; this.dTex.needsUpdate = true; this.requestRender();
  }
  // One keyed set of lines lying on the terrain. spec = { rings: [[[x, y], ...], ...], color, width, dashed, order, lift, rev, visible }; null removes it.
  // With an unchanged `rev` only colour, width and visibility are updated.
  designLines(key, spec) {
    const old = this.dLines.get(key);
    if (old && spec && spec.rev !== undefined && old.rev === spec.rev) { old.o.material.color.set(spec.color); old.o.material.linewidth = spec.width; old.o.visible = spec.visible !== false; this.requestRender(); return; }
    if (old) { this.designG.remove(old.o); old.o.geometry.dispose(); const i = this.lineMats.indexOf(old.o.material); if (i >= 0) this.lineMats.splice(i, 1); old.o.material.dispose(); this.dLines.delete(key); }
    if (spec) {
      const out = []; for (const r of spec.rings) this._drape(r, out, spec.lift ?? LIFT + 0.09, false);
      if (out.length) {
        const geo = new LineSegmentsGeometry(); geo.setPositions(out);
        const mat = new LineMaterial({ color: spec.color, linewidth: spec.width, worldUnits: false, alphaToCoverage: true, dashed: !!spec.dashed, dashSize: spec.dash || 0.6, gapSize: spec.gap || 0.45 });
        this.lineMats.push(mat); const o = new LineSegments2(geo, mat); if (spec.dashed) o.computeLineDistances(); o.renderOrder = spec.order ?? 14; o.frustumCulled = false; o.visible = spec.visible !== false; this.designG.add(o); this.dLines.set(key, { o, rev: spec.rev });
      }
    }
    this._res(); this.requestRender();
  }
  designLineKeys() { return [...this.dLines.keys()]; }
  _swap(group, key, segs, opts) { for (const o of [...group.children]) { group.remove(o); o.geometry.dispose(); const i = this.lineMats.indexOf(o.material); if (i >= 0) this.lineMats.splice(i, 1); o.material.dispose(); } const o = this._lines(group, key, segs, opts); this._res(); return o; }
  // accent outlines: candidate pieces, one building, one tree
  setHighlight({ candidateIds = [], objectId = null } = {}) {
    const m = this.m, seg = [];
    for (const id of candidateIds) this._drapeGeom(m.byId.get(id).geometry, seg, LIFT + 0.08);
    const o = objectId && m.byId.get(objectId);
    if (o && o.id.startsWith('bld.')) { for (const p of o.displayParts || o.parts) for (const ring of this._ringsOf(p.geometry)) for (let i = 0; i < ring.length - 1; i++) { const q = seg.length; seg.length += 6; this.w3(ring[i][0], ring[i][1], o.baseZ + p.heightM + 0.05, seg, q); this.w3(ring[i + 1][0], ring[i + 1][1], o.baseZ + p.heightM + 0.05, seg, q + 3); } }
    else if (o && o.id.startsWith('tree.')) { const c = o.geometry.coordinates, r = o.crownRadiusM.value || 1, H = o.heightM.value || 2, ring = [], N = 48; for (let i = 0; i <= N; i++) ring.push([c[0] + Math.cos((i / N) * 6.283) * r, c[1] + Math.sin((i / N) * 6.283) * r]); this._drape(ring, seg, LIFT + 0.08, false);
      // the crown as a volume: its widest ring and two upright outlines, on the recorded height and crown radius; then the trunk
      const zc = o.groundZ + H * 0.62, b = H * 0.38, line = (p0, p1) => { const q = seg.length; seg.length += 6; this.w3(p0[0], p0[1], p0[2], seg, q); this.w3(p1[0], p1[1], p1[2], seg, q + 3); }, at = (i, f) => { const t = (i / N) * 6.283; return f(Math.cos(t), Math.sin(t)); };
      for (let i = 0; i < N; i++) { line(at(i, (x, y) => [c[0] + x * r, c[1] + y * r, zc]), at(i + 1, (x, y) => [c[0] + x * r, c[1] + y * r, zc])); line(at(i, (x, y) => [c[0] + x * r, c[1], zc + y * b]), at(i + 1, (x, y) => [c[0] + x * r, c[1], zc + y * b])); line(at(i, (x, y) => [c[0], c[1] + x * r, zc + y * b]), at(i + 1, (x, y) => [c[0], c[1] + x * r, zc + y * b])); }
      line([c[0], c[1], o.groundZ], [c[0], c[1], zc - b]); }
    else if (o && o.geometry && o.geometry.type !== 'Point') this._drapeGeom(o.geometry, seg, LIFT + 0.08);
    this._swap(this.hi, 'select', seg, { order: 30 });
    this.requestRender();
  }
  setCut(cut) { const seg = []; if (cut) this._drape([[cut[0], cut[1]], [cut[2], cut[3]]], seg, 0.25, false); this._swap(this.cutG, 'cut', seg, { order: 31, depthTest: false }); this.cut = cut; this.requestRender(); }
  setMarker(p) { this.marker = p; this.requestRender(); }

  // ---------------------------------------------------------------- camera
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1, dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(w, h, false); this.w = w; this.h = h;
    Object.assign(this.camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 }); this.camera.updateProjectionMatrix(); this._res(); this.requestRender();
  }
  _res() { for (const m of this.lineMats) m.resolution.set(this.w || 1, this.h || 1); }
  getCamera() {
    const t = this.controls.target, p = this.camera.position, d = p.clone().sub(t), r = d.length();
    const el = 90 - Math.acos(Math.max(-1, Math.min(1, d.y / r))) / DEG, th = Math.atan2(d.x, d.z);
    return { az: ((-th / DEG) % 360 + 360) % 360, el, zoom: this.camera.zoom, x: t.x + this.cx, y: -t.z + this.cy, z: t.y + this.z0 };
  }
  setCamera(c) {
    const el = Math.max(4, Math.min(90, c.el)), ph = Math.max(0.0005, (90 - el) * DEG), th = -c.az * DEG, t = this.W(c.x, c.y, c.z ?? this.z0), r = 900;
    this.controls.target.copy(t); this.camera.position.set(t.x + r * Math.sin(ph) * Math.sin(th), t.y + r * Math.cos(ph), t.z + r * Math.sin(ph) * Math.cos(th));
    this.camera.zoom = c.zoom; this.camera.up.set(0, 1, 0); this.camera.lookAt(t); this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    this.requestRender();
  }
  // camera that shows the given local points [x, y, z] inside the canvas minus insets (CSS px)
  frame(points, az, el, inset = { l: 24, r: 24, t: 24, b: 24 }) {
    const ph = Math.max(0.0005, (90 - el) * DEG), th = -az * DEG;
    const back = new THREE.Vector3(Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th));
    const right = new THREE.Vector3(0, 1, 0).cross(back).normalize(); if (right.lengthSq() < 0.5) right.set(Math.cos(th), 0, -Math.sin(th));
    const up = back.clone().cross(right).normalize();
    // a point may carry a screen-space half size [x, y, z, kind, halfWidthPx, halfHeightPx] (a label drawn at it): it is fitted
    // with that size, which needs the scale, so the fit is repeated twice from the scale without it
    const proj = points.map((p) => { const w = this.W(p[0], p[1], p[2]); return [w.dot(right), w.dot(up), p[4] || 0, p[5] || 0]; }), padded = proj.some((q) => q[2] || q[3]);
    const aw = Math.max(40, this.w - inset.l - inset.r), ah = Math.max(40, this.h - inset.t - inset.b);
    let x0, x1, y0, y1, zoom = 0;
    for (let it = 0; it < (padded ? 3 : 1); it++) {
      x0 = Infinity; x1 = -Infinity; y0 = Infinity; y1 = -Infinity;
      for (const [a, b, hw, hh] of proj) { const dx = zoom ? hw / zoom : 0, dy = zoom ? hh / zoom : 0; if (a - dx < x0) x0 = a - dx; if (a + dx > x1) x1 = a + dx; if (b - dy < y0) y0 = b - dy; if (b + dy > y1) y1 = b + dy; }
      zoom = Math.min(aw / (x1 - x0 || 1), ah / (y1 - y0 || 1));
    }
    const cxp = (x0 + x1) / 2 + (inset.r - inset.l) / 2 / zoom, cyp = (y0 + y1) / 2 + (inset.t - inset.b) / 2 / zoom;
    const ctr = right.clone().multiplyScalar(cxp).add(up.clone().multiplyScalar(cyp));
    // slide along the view direction onto the mean ground plane so orbiting pivots on the site
    const k = back.y > 1e-4 ? ctr.y / back.y : 0; ctr.sub(back.clone().multiplyScalar(k));
    return { az, el, zoom, x: ctr.x + this.cx, y: -ctr.z + this.cy, z: ctr.y + this.z0 };
  }
  extentPoints(geometry) { const pts = []; if (geometry) for (const r of this._ringsOf(geometry)) for (const q of r) pts.push([q[0], q[1], this.zAt(q[0], q[1])]); return pts; }
  // all: every object of the site, whatever is shown now (a frame that does not jump while layers are switched or assembled)
  sitePoints(all = false) {
    const m = this.m, b = this.uvBox, pts = [];
    for (const [u, v] of [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]) { const p = m.xy(u, v); pts.push([p[0], p[1], this.zBase, 'base']); pts.push([p[0], p[1], this.zAt(p[0], p[1]), 'surf']); }
    if (all || this.vis.buildings) for (const bld of m.buildings) for (const p of bld.displayParts || bld.parts) for (const ring of this._ringsOf(p.geometry)) for (const q of ring) if (this.inBox(q[0], q[1], 1)) pts.push([q[0], q[1], bld.baseZ + p.heightM, 'bld']);
    if (all || this.vis.existingTrees) for (const [, h] of this.treeHead) pts.push([h.x, h.y, h.z, 'tree']);
    if (all) for (const [, h] of this.treeHead) for (const [dx, dy] of [[-h.r, 0], [h.r, 0], [0, -h.r], [0, h.r]]) pts.push([h.x + dx, h.y + dy, h.zm, 'crown']);      // the crowns' reach, not only their tops
    pts.push(this.scaleBar.a, this.scaleBar.b);
    return pts;
  }
  flyTo(cam, ms = 520) {
    this._cancelTween();
    const from = this.getCamera(), reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || ms <= 0 || this.opts.noMotion) { this.setCamera(cam); this._after(); return; }
    let daz = ((cam.az - from.az + 540) % 360) - 180; const t0 = performance.now();
    const step = (now) => {
      const k = Math.min(1, (now - t0) / ms), e = ease(k);
      this.setCamera({ az: from.az + daz * e, el: from.el + (cam.el - from.el) * e, zoom: Math.exp(Math.log(from.zoom) + (Math.log(cam.zoom) - Math.log(from.zoom)) * e), x: from.x + (cam.x - from.x) * e, y: from.y + (cam.y - from.y) * e, z: from.z + (cam.z - from.z) * e });
      this._render(); if (k < 1) this._tween = requestAnimationFrame(step); else { this._tween = null; this._after(); }
    };
    this._tween = requestAnimationFrame(step);
  }
  _after() { this.controls.update(); this._userMoved = false; this.requestRender(); }
  _cancelTween() { if (this._tween) { cancelAnimationFrame(this._tween); this._tween = null; } if (this._tweenEnd) { const f = this._tweenEnd; this._tweenEnd = null; f(); } }      // a movement that is cut short still ends in its own state (an explode never stays half lifted)
  setView(view) { // axo | plan: same scene, same camera object
    this.view = view; const plan = view === 'plan';
    this.controls.enableRotate = !plan; this.controls.minPolarAngle = 0; this.controls.maxPolarAngle = plan ? 0.0006 : 86 * DEG;
    this.controls.mouseButtons.LEFT = plan ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE; this.controls.touches.ONE = plan ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
    this.setTreeMode(this.treeMode);
  }

  // ---------------------------------------------------------------- render on demand (no idle loop)
  requestRender() { if (this._raf || this._tween) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this._render(); }); }
  _render() {
    const z = this.camera.zoom;
    this.hullMat.uniforms.uW.value = TREE_OUTLINE.px / z;
    if (this.veins) this.veins.visible = z > 3.2;                   // level of detail: arcs only when a crown is large on screen
    if (this.revealU.uRevealK.value.x) { const c = this.drawCamera, d = this._rv || (this._rv = new THREE.Vector3()); c.getWorldDirection(d); this.revealU.uRevealV.value.set(d.x, d.y, d.z, c.isOrthographicCamera ? 1 : 0); this.revealU.uRevealEye.value.setFromMatrixPosition(c.matrixWorld); }
    if (this.onBefore) this.onBefore();      // what must follow the camera before a frame is drawn (the plant geometry of Overview: what is in view, at which detail)
    if (this.lit && this.sun) this.sun.render(this.scene, this.drawCamera); else this.renderer.render(this.scene, this.drawCamera);
    this.frames++;
    if (this.onRender) this.onRender();
  }
  // settled: the light is brought to rest in this call (what an export reads from the canvas)
  renderNow(settled = false) { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; } this._render(); if (settled && this.lit && this.sun) this.sun.finish(); }
  // ---------------------------------------------------------------- the light of the drawing (src/site/light.js): a way of drawing, on or off
  // The frame is drawn as before and toned by the sun: cast shadows, a soft shade where surfaces meet. Off, nothing of it runs.
  setLit(on) {
    on = !!on; if (on === this.lit) return; if (on && !this.sun) { try { this.sun = new SunLight({ renderer: this.renderer, bounds: () => this.worldBounds(), casting: (c, texel) => this._casting(c, texel), cssHeight: () => this.h }); } catch (e) { console.warn('light', e); this.sun = null; on = false; } }
    this.lit = on && !!this.sun; if (!this.lit && this.sun) this.sun.stop(); this._walls(this.lit && this.sunAz !== undefined ? this.sunAz : 235); this.crownSun.uSunK.value = this.lit ? 1 : 0; this.setTreeMode(this.treeMode); if (this.onLit) this.onLit(this.lit); this.requestRender();
  }
  // where the sun stands: azimuth clockwise from grid north and elevation above the horizon, in degrees
  setSun(azDeg, elDeg) {
    const a = azDeg * DEG, e = Math.max(3, Math.min(89, elDeg)) * DEG, d = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); this.sunDir = d; this.sunAz = azDeg; this.sunEl = elDeg;
    // a low sun is a weak sun: its shadows are long, so they are paler and softer (the drawing is never one dark stripe)
    if (this.sun) { const k = Math.max(0, Math.min(1, (elDeg - 12) / 30)), s = k * k * (3 - 2 * k); this.sun.shadeK = 0.42 + 0.58 * s; this.sun.soft = 0.085 - 0.04 * s; }
    if (this.lit) this._walls(azDeg); this.crownSun.uSun.value.copy(d); if (this.sun) { this.sun.setSun(d); const c = this.sun.shade; this.crownSun.uSunShade.value.setRGB(Math.pow(c.r, 2.2), Math.pow(c.g, 2.2), Math.pow(c.b, 2.2)); } if (this.onLit) this.onLit(this.lit); this.requestRender();
  }
  // the walls of the massing are lighter towards the light: the sun while the drawing is lit, else the fixed drawing light (from 235 degrees)
  _walls(azDeg) {
    const col = this.bldMesh.geometry.attributes.color, wn = this.bldWall, wl = new THREE.Color(FILL.wallLight), wd = new THREE.Color(FILL.wallDark), t = new THREE.Color(), lx = Math.sin(azDeg * DEG), ly = Math.cos(azDeg * DEG);
    for (let i = 0; i < col.count; i++) { const nx = wn[i * 2], ny = wn[i * 2 + 1]; if (!nx && !ny) continue; t.copy(wd).lerp(wl, Math.max(0, Math.min(1, 0.5 + 0.5 * (nx * lx + ny * ly)))); col.setXYZ(i, t.r, t.g, t.b); } col.needsUpdate = true;
  }
  // leaves on the deciduous crowns of the site, 0 (bare) to 1 (full): only how much light their shadow lets through
  setLeaf(k) { k = Math.max(0, Math.min(1, k)); if (k === this.leafOn) return; this.leafOn = k; this.crownCast.uniforms.uLeaf.value = k; this.crownSun.uLeaf.value = k; this.requestRender(); }
  worldBounds() {
    if (!this._wb) { const b = new THREE.Box3(); for (const q of this.sitePoints(true)) b.expandByPoint(this.W(q[0], q[1], q[2])); b.min.y = Math.min(b.min.y, this.zBase - this.z0); b.max.y += 2; b.expandByVector(new THREE.Vector3(6, 0, 6)); this._wb = b; }
    return this._wb;
  }
  // THE CUT-AWAY: the ground that is being shown (geometries in local metres), or null. A crown between the eye and it is not drawn.
  // the grain of soil on the design surface: 0 (none, the default) .. 1
  setGrain(k) { const u = this.grainU && this.grainU.uGrain.value; if (!u || u.x === k) return; u.x = k; this.requestRender(); }
  // what stands tall in the shown design: up to four columns [{ x, y (site metres), r, top (m) }], or none. A crown in front of one opens too.
  setRevealColumns(list) {
    const U = this.revealU, C = U.uRevealCol.value, Y = U.uRevealColY.value, key = (list || []).map((q) => [q.x, q.y, q.r, q.top].join(',')).join('|'); if (key === this._revealCols) return; this._revealCols = key;
    for (let i = 0; i < 4; i++) { const q = list && list[i]; if (q) { C[i].set(q.x - this.cx, -(q.y - this.cy), q.r, q.top); Y.setComponent(i, this.zAt(q.x, q.y) - this.z0); } else C[i].set(0, 0, 0, 0); } this.requestRender();
  }
  setReveal(geoms, key = '') {
    const U = this.revealU; if (!geoms || !geoms.length) { if (U.uRevealK.value.x) { U.uRevealK.value.x = 0; this._revealKey = ''; this.requestRender(); } return; }
    if (key && key === this._revealKey) { if (!U.uRevealK.value.x) { U.uRevealK.value.x = 1; this.requestRender(); } return; } this._revealKey = key;
    const m = this.m, b = this.uvBox, k = REVEAL_PX, W = Math.max(2, Math.round((b[2] - b[0]) * k)), H = Math.max(2, Math.round((b[3] - b[1]) * k));
    if (!this.rCanvas) { this.rCanvas = document.createElement('canvas'); this.rCanvas.width = W; this.rCanvas.height = H; this.rTex = new THREE.CanvasTexture(this.rCanvas); this.rTex.generateMipmaps = false; this.rTex.minFilter = this.rTex.magFilter = THREE.LinearFilter; U.tReveal.value = this.rTex;
      // the height of the ground, once (G), and where a place of the scene lies in the map
      const zs = new Float32Array(W * H); let lo = Infinity, hi = -Infinity; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const [x, y] = m.xy(b[0] + (i + 0.5) / k, b[3] - (j + 0.5) / k), z = this.zAt(x, y); zs[j * W + i] = z; if (z < lo) lo = z; if (z > hi) hi = z; }
      const im = new ImageData(W, H); for (let q = 0; q < W * H; q++) { im.data[q * 4 + 1] = Math.round(((zs[q] - lo) / (hi - lo || 1)) * 255); im.data[q * 4 + 3] = 255; } this._revealBase = im; U.uRevealK.value.set(1, lo - this.z0, hi - lo || 1);
      const at = (X, Z) => { const [u, v] = m.uv(X + this.cx, this.cy - Z); return [(u - b[0]) / (b[2] - b[0]), (v - b[1]) / (b[3] - b[1])]; }, o = at(0, 0), ax = at(1, 0), az = at(0, 1);
      U.uRevealMat.value.set(ax[0] - o[0], az[0] - o[0], o[0], ax[1] - o[1], az[1] - o[1], o[1], 0, 0, 1); }
    const g = this.rCanvas.getContext('2d'); g.globalCompositeOperation = 'source-over'; g.filter = 'none'; g.putImageData(this._revealBase, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.fillStyle = g.strokeStyle = '#ff0000'; g.lineJoin = 'round';
    const paths = geoms.map((geo) => this._path(geo, k));
    if (typeof g.filter === 'string') { g.filter = `blur(${(REVEAL_FEATHER * k) / 2}px)`; g.lineWidth = (REVEAL_GROW + REVEAL_FEATHER / 2) * 2 * k; for (const p of paths) { g.fill(p, 'evenodd'); g.stroke(p); } g.filter = 'none'; }
    else { for (const p of paths) g.fill(p, 'evenodd'); const N = 6; g.globalAlpha = 1 / N; for (let i = 1; i <= N; i++) { g.lineWidth = (REVEAL_GROW + (REVEAL_FEATHER * i) / N) * 2 * k; for (const p of paths) g.stroke(p); } g.globalAlpha = 1; }
    g.globalCompositeOperation = 'source-over'; this.rTex.needsUpdate = true; U.uRevealK.value.x = 1; this.requestRender();
  }
  // the sun's own look at the scene: crowns let light through, and whoever draws plants hands them over as casters
  _casting(on, texel) {
    for (const o of this.pickCrowns) o.material = on ? this.crownCast : this.crownDepth;
    for (const f of this.sunCasters) f(on, texel);
  }
  project(x, y, z) { const v = this.W(x, y, z).project(this.drawCamera); return [(v.x * 0.5 + 0.5) * this.w, (-v.y * 0.5 + 0.5) * this.h, v.z]; }
  // AN OPTIONAL LENS (05 Overview, Axo). The orthographic camera and its controls stay the one camera of the site: place,
  // direction and scale are read and set there as before. With the lens on, the frame is drawn through a perspective
  // camera that stands on the same line of sight, at the distance where the ground under the target has the same scale
  // (a little further, as the Plant Representation Lab does: what is near is drawn larger and needs room).
  setLens(on) { if (!!this.lens === !!on) return; this.lens = on ? new THREE.PerspectiveCamera(30, 1, 0.05, 6000) : null; this.requestRender(); }
  get drawCamera() {
    const L = this.lens; if (!L) return this.camera; const t = this.controls.target.clone(), d = this.camera.position.clone().sub(t).normalize(), dist = Math.max(LENS_MIN, ((this.h || 1) / 2 / this.camera.zoom / Math.tan((L.fov * DEG) / 2)) * 1.16);
    // A lens has a place in space, the parallel camera does not: the point looked at is put on the ground (the parallel camera
    // may hold its target anywhere along its axis), the eye stays LENS_MIN metres away from it and at eye height above the ground
    // at least, and what stands closer to the eye than a sixth of that distance is not drawn. So a zoom never ends inside a
    // plant or under the terrain.
    const gy = (X, Z) => { const z = this.zAt(X + this.cx, this.cy - Z); return (Number.isFinite(z) ? z : this.z0) - this.z0; };
    if (d.y > 0.05) for (let i = 0; i < 3; i++) t.addScaledVector(d, -(t.y - gy(t.x, t.z)) / d.y);
    L.position.copy(t).addScaledVector(d, dist); const low = gy(L.position.x, L.position.z) + LENS_EYE; if (L.position.y < low) L.position.y = low;
    L.aspect = (this.w || 1) / (this.h || 1); L.near = Math.max(0.3, dist * 0.16); L.far = dist + 3000; L.up.set(0, 1, 0); L.lookAt(t); L.updateProjectionMatrix(); L.updateMatrixWorld(); L.userData.distance = dist; return L;
  }

  // ---------------------------------------------------------------- picking: against world geometry, never against what is on screen
  _ray(px, py) {
    if (this.lens) { const L = this.drawCamera, o = L.position.clone(), d = new THREE.Vector3((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1, 0.5).unproject(L).sub(o).normalize(); return { o, d }; }      // through the lens every ray leaves the eye
    const o = new THREE.Vector3((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1, -1).unproject(this.camera), d = new THREE.Vector3(); this.camera.getWorldDirection(d); return { o, d };
  }
  groundAt(px, py) {
    const { o, d } = this._ray(px, py), m = this.m; if (d.y > -1e-4) return null;
    const zTop = this.z0 + 80, t0 = (zTop - this.z0 - o.y) / d.y, step = 0.5; let prev = null;
    for (let t = t0; t < t0 + 900; t += step) {
      const p = o.clone().addScaledVector(d, t), [x, y, z] = this.local(p), g = m.sampleZ(x, y);
      if (g !== null && z <= g) {
        let a = prev ?? t - step, b = t; for (let i = 0; i < 18; i++) { const mid = (a + b) / 2, q = this.local(o.clone().addScaledVector(d, mid)), gz = m.sampleZ(q[0], q[1]); if (gz !== null && q[2] <= gz) b = mid; else a = mid; }
        const q = this.local(o.clone().addScaledVector(d, b)); return { x: q[0], y: q[1], z: m.sampleZ(q[0], q[1]), t: b };
      }
      prev = t; if (z < this.z0 - 40) break;
    }
    return null;
  }
  pick(px, py, { objects = true, only = null } = {}) {
    const g = this.groundAt(px, py); let best = g && this.inBox(g.x, g.y) ? { kind: 'ground', ...g } : null;
    if (objects) {
      const { o, d } = this._ray(px, py), rc = new THREE.Raycaster(o.clone().addScaledVector(d, -1500), d, 0, 6000), list = [];
      if (this.vis.buildings && only !== 'tree') list.push(this.bldMesh); if (this.vis.existingTrees && only !== 'building') list.push(...this.pickCrowns);
      const save = this.pickCrowns.map((c) => c.material); this.pickCrowns.forEach((c) => (c.material = this._pickMat || (this._pickMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))));
      const hits = rc.intersectObjects(list, false); this.pickCrowns.forEach((c, i) => (c.material = save[i]));
      if (hits.length) {
        const h = hits[0], t = h.distance - 1500;
        if (!best || t < best.t) { const p = this.local(h.point); const id = h.object === this.bldMesh ? this.bldMesh.userData.owner[h.faceIndex] : this.treeOf[h.object.userData.kind][h.instanceId];
          best = { kind: h.object === this.bldMesh ? 'building' : 'tree', id, x: p[0], y: p[1], z: p[2], t, ground: g && this.inBox(g.x, g.y) ? g : null }; }
      }
    }
    return best;
  }
  stats() { const i = this.renderer.info; return { frames: this.frames, calls: i.render.calls, triangles: i.render.triangles, lines: this.lineMats.length, geometries: i.memory.geometries, textures: i.memory.textures, zoom: this.camera.zoom }; }
  dispose() { this._cancelTween(); if (this._raf) cancelAnimationFrame(this._raf); if (this.sun) this.sun.dispose(); this.controls.dispose(); this.renderer.dispose(); }
}
export { ACCENT };
