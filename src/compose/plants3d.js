// Phase 04 · the placed plants in the site scene. One layer, read by Plan and Axo alike (the Section reads the same list).
//
// Every plant is drawn at its own position and at its own radius, in metres, in the scene of the site model. The drawing of a
// plant is Phase 03's: the six plant forms of src/mixui/forms.js (Tree · Shrub · Grass · Groundcover · Perennial · Fern) in
// the identifying colour the mix gives each member. Nothing is redrawn here; the same glyph function draws both stages.
//
//   plan      the TOP VIEW of the plant's form, lying on the ground, scaled to its operational radius, with a thin circle
//             at exactly that radius. Seen from above it is the plan.
//   axo       where the mix records a HEIGHT: the SIDE VIEW of the form standing at that height and that width, over a
//             plain footprint circle. A plant without a recorded height gets no standing form: its top view on the ground is
//             all that is known, and the view says so. No height is assumed.
//             R3.3 · the circle under a standing form is HELPER GEOMETRY: it is drawn only where it is asked for (the plant
//             that is selected, or the diagnostic layer). The working view shows forms, not footprints.
//   landscape R3.3 · Overview. The same plants at the same places and sizes, drawn as plants (src/overview/landforms.js):
//             crossed upright drawings that stand where they are (they do not turn with the camera), foliage on the ground,
//             a crown seen from above. NO circle of any kind is made in this mode: the footprint is not a thing in a garden.
//   diag      only when the diagnostic layer asks for it (styleOf -> flag): a plant whose fit to the conditions is unknown
//             is drawn paler, with a dashed circle. The design view draws every placed plant alike.
// Nothing here decides a position: the list is the placement result, drawn.
import * as THREE from 'three';
import { glyph } from '../mixui/forms.js';
import { landSide, landTop } from '../overview/landforms.js';

const GW = 30, GR = 14.6;      // Phase 03 draws a top view at w = 30 (its swatch size); the drawing reaches about 14.6 from its centre
const NS = 'http://www.w3.org/2000/svg';
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const n3 = (v) => Math.round(v * 1000) / 1000;

// one plant in plan, as an SVG fragment: the circle of its real radius r and Phase 03's top view of its form inside it.
// flagged: the diagnostic drawing of a plant whose fit is unknown (paler, dashed). Used by the tray, the inspector, the
// schedule, the exported plan drawing and (through a texture) the scene.
export function symbolSvg(color, form, x, y, r, known = true, seed = 1, ring = true) {
  const k = r / GR, sw = Math.max(0.012, r * 0.035);
  return `<g transform="translate(${n3(x)} ${n3(y)})">${ring ? `<circle r="${n3(r)}" fill="${color}" fill-opacity="${known ? 0.24 : 0.07}" stroke="${known ? '#6f8467' : '#a3ad9d'}" stroke-width="${n3(sw)}"${known ? '' : ` stroke-dasharray="${n3(r * 0.16)} ${n3(r * 0.1)}"`}/>` : `<circle r="${n3(r * 0.92)}" fill="${color}" fill-opacity=".16"/>`}<g transform="scale(${n3(k)})"${known ? '' : ' opacity=".5"'}>${glyph({ f: form, c: color }, 0, 0, GW, 0, seed, true)}</g></g>`;
}
// a plain footprint: the circle of the real radius alone (under a standing form in Axo)
const footSvg = (color, known) => `<circle r="1" fill="${color}" fill-opacity="${known ? 0.2 : 0.07}" stroke="${known ? '#7f9177' : '#a3ad9d'}" stroke-width=".04"${known ? '' : ' stroke-dasharray=".16 .1"'}/>`;
// Phase 03's side view of a form, standing wM wide and hM high. -> { svg, wM, hM, baseM }: the picture and the size of its frame in metres
function sideSvg(color, form, wM, hM, known) {
  const U = 78 / Math.max(wM, hM, 0.05), w = Math.max(6, wM * U), h = Math.max(4, hM * U), padX = 11, padTop = 12 + h * 0.15, padBot = 3, W = w + 2 * padX, H = h + padTop + padBot;
  return { svg: `<svg xmlns="${NS}" viewBox="${n3(-W / 2)} ${n3(-(h + padTop))} ${n3(W)} ${n3(H)}"><g${known ? '' : ' opacity=".5"'}>${glyph({ f: form, c: color }, 0, 0, w, h, 1)}</g></svg>`, wM: W / U, hM: H / U, baseM: padBot / U, px: [Math.round(Math.min(512, Math.max(96, W * 3.2))), Math.round(Math.min(512, Math.max(96, H * 3.2)))] };
}

// n upright unit cards through one vertical axis (foot at y = 0, one unit wide and high), for the landscape drawing
function crossGeometry(n) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, b = i * 4; pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}

export class PlantLayer {
  constructor(scene) {
    this.sc = scene; this.group = new THREE.Group(); this.group.name = 'planting'; scene.scene.add(this.group); this.tex = new Map(); this.key = null; this.count = 0; this.volumes = 0; this.flat = 0; this.pending = 0; this.upright = []; this._az = null;
    this.quad = new THREE.PlaneGeometry(2, 2); this.quad.rotateX(-Math.PI / 2);
    this.card = new THREE.PlaneGeometry(1, 1); this.card.translate(0, 0.5, 0);      // a standing card: its foot on the ground line, one unit wide and high
    this.cross = [2, 3].map((n) => crossGeometry(n));      // R3.3 · landscape: two (herbs) or three (woody) upright drawings through one axis
  }
  // a picture drawn by Phase 03's code, as a texture. It is filled in when the browser has drawn it (a moment later).
  _svgTexture(key, svg, w, h) {
    let t = this.tex.get(key); if (t) return t; const c = document.createElement('canvas'); c.width = w; c.height = h; t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.sc.renderer.capabilities.getMaxAnisotropy(); this.tex.set(key, t);
    const img = new Image(); this.pending++; img.onload = () => { c.getContext('2d').drawImage(img, 0, 0, w, h); t.needsUpdate = true; this.pending--; this.sc.requestRender(); }; img.onerror = () => { this.pending--; };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); return t;
  }
  _top(color, form, known, v, ring = true) { return this._svgTexture(['top', color, form, known, v, ring].join('|'), `<svg xmlns="${NS}" viewBox="-1.04 -1.04 2.08 2.08">${symbolSvg(color, form, 0, 0, 1, known, v + 1, ring)}</svg>`, 192, 192); }
  _foot(color, known) { return this._svgTexture(['foot', color, known].join('|'), `<svg xmlns="${NS}" viewBox="-1.04 -1.04 2.08 2.08">${footSvg(color, known)}</svg>`, 128, 128); }
  clear() { for (const o of [...this.group.children]) { this.group.remove(o); if (o.material) o.material.dispose(); if (o.dispose) o.dispose(); } this.count = this.volumes = this.flat = 0; this.upright = []; }
  // plants: [{ id, x, y, radiusM, heightM, fit }], styleOf(q) -> { color, form, opacity?, flag? }. key: anything that changes when the list does
  // mode: 'working' (Plan, Composition Axo) | 'landscape' (Overview Axo and Realistic). footprints: draw the helper circles of
  // every standing plant; selectedId: the plant (species) whose helper circles are drawn although footprints is off
  set(plants, styleOf, { key = null, volumes = false, mode = 'working', footprints = false, selectedId = null, rings = true } = {}) {
    const k = [key, volumes, mode, footprints, selectedId || '', rings].join('|'); if (key !== null && k === this.key) return; this.key = k; this.clear(); this.mode = mode; this.circles = 0; this.plants = plants;
    if (mode === 'landscape' && volumes) return this._landscape(plants, styleOf);
    const sc = this.sc, by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), T = new THREE.Vector3();
    for (const q of plants) { const st = styleOf(q), known = !st.flag, tall = volumes && typeof q.heightM === 'number' && q.heightM > 0, v = tall ? 0 : Math.floor(hash(q.id + 'v') * 2), op = st.opacity ?? 1, ring = (!volumes && rings) || footprints || !known || (selectedId && q.plantId === selectedId) ? 1 : 0, kk = [st.color, st.form, known, tall ? 'f' : 't' + v, op, ring].join('|'); let e = by.get(kk); if (!e) by.set(kk, e = { st, known, tall, v, op, ring, list: [] }); e.list.push(q); }
    for (const e of by.values()) {
      if (e.tall && !e.ring) { this._stand(e); this.count += e.list.length; continue; }      // a standing form without its helper circle
      if (e.ring && volumes) this.circles += e.list.length;
      const mat = new THREE.MeshBasicMaterial({ map: e.tall ? this._foot(e.st.color, e.known) : this._top(e.st.color, e.st.form, e.known, e.v, !!e.ring), transparent: true, opacity: e.op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
      const mesh = new THREE.InstancedMesh(this.quad, mat, e.list.length); mesh.renderOrder = 19.2; mesh.frustumCulled = false;      // before the crowns of the existing trees (their depth pass is 20): planting under a crown is seen through its veil, like the bed itself
      // each symbol lies ON the ground where it stands: tilted to the slope under it (four heights at its rim), a little above it
      e.list.forEach((q, i) => { const r = q.radiusM, z0 = sc.zAt(q.x, q.y), zE = sc.zAt(q.x + r, q.y), zW = sc.zAt(q.x - r, q.y), zN = sc.zAt(q.x, q.y + r), zS = sc.zAt(q.x, q.y - r), w = sc.W(q.x, q.y, Math.max(z0, (zE + zW + zN + zS) / 4) + 0.08 + r * 0.03);
        N.set(-(zE - zW) / (2 * r), 1, (zN - zS) / (2 * r)).normalize(); Q.setFromUnitVectors(up, N); Q2.setFromAxisAngle(up, hash(q.id) * 6.2832); Q.multiply(Q2); S.set(r * 1.04, 1, r * 1.04); M.compose(T.copy(w), Q, S); mesh.setMatrixAt(i, M); }); mesh.instanceMatrix.needsUpdate = true; this.group.add(mesh); this.count += e.list.length;
      if (volumes && !e.tall) this.flat += e.list.length;
      if (e.tall) this._stand(e);
    }
    this._az = null; this.face(); sc.requestRender();
  }
  // the standing forms of the working view: one picture per radius and height of a member (plants of one member share both)
  // R3.2 · the ink of a standing form writes depth: a plant in front covers the one behind it, whatever the drawing order
  _stand(e) {
    const sizes = new Map(); for (const q of e.list) { const sk = q.radiusM + '|' + q.heightM; (sizes.get(sk) || sizes.set(sk, []).get(sk)).push(q); }
    for (const [sk, list] of sizes) { const q0 = list[0], G = sideSvg(e.st.color, e.st.form, q0.radiusM * 2, q0.heightM, e.known), tex = this._svgTexture(['side', e.st.color, e.st.form, e.known, sk].join('|'), G.svg, G.px[0], G.px[1]);
      const body = new THREE.InstancedMesh(this.card, new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: e.op, depthWrite: true, alphaTest: 0.08, side: THREE.DoubleSide }), list.length); body.renderOrder = 19.6; body.frustumCulled = false; body.userData = { list, G }; this.group.add(body); this.upright.push(body); this.volumes += list.length; }
  }
  // R3.3 · LANDSCAPE. Every plant of the list, where it stands and at its own spread and height, as a plant.
  //   on the ground   its foliage seen from above (no circle), lying on the slope: what covers the soil
  //   standing        its side drawing on crossed upright planes, turned by a fixed angle of its own (never by the camera),
  //                   so the planting has depth and the same plant looks the same from where you came from
  //   crown           a tree or shrub also carries its crown seen from above at the height of the crown
  // The leaf tints are opaque and write depth: what stands in front covers what stands behind. Nothing is moved or resized.
  _landscape(plants, styleOf) {
    const sc = this.sc, by = new Map(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), N = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), S = new THREE.Vector3(), T = new THREE.Vector3();
    for (const q of plants) { const st = styleOf(q), tall = typeof q.heightM === 'number' && q.heightM > 0, op = st.opacity ?? 1, kk = [st.kindKey || q.plantId || '', st.form, st.state || '', st.color, st.leafColor || '', st.flowerTone || '', op, q.radiusM, tall ? q.heightM : 'flat'].join('|'); let e = by.get(kk); if (!e) by.set(kk, e = { st: { ...st, kindKey: st.kindKey || q.plantId || st.form }, tall, op, kk, list: [] }); e.list.push(q); }
    for (const e of by.values()) {
      const woody = e.st.form === 'Tree' || e.st.form === 'Shrub', q0 = e.list[0], tk = [e.st.kindKey, e.st.form, e.st.state, e.st.color, e.st.leafColor, e.st.flowerTone].join('|');
      // the foliage on the ground: herbs always; a woody plant only where no height is known (then it is all that can be drawn)
      if (!woody || !e.tall) {
        const mat = new THREE.MeshBasicMaterial({ map: this._svgTexture('ltop|' + tk, landTop(e.st, 0), 256, 256), transparent: true, opacity: e.op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
        const mesh = new THREE.InstancedMesh(this.quad, mat, e.list.length); mesh.renderOrder = 19.2; mesh.frustumCulled = false;
        e.list.forEach((q, i) => { const r = q.radiusM, z0 = sc.zAt(q.x, q.y), zE = sc.zAt(q.x + r, q.y), zW = sc.zAt(q.x - r, q.y), zN = sc.zAt(q.x, q.y + r), zS = sc.zAt(q.x, q.y - r), w = sc.W(q.x, q.y, Math.max(z0, (zE + zW + zN + zS) / 4) + 0.06 + r * 0.03);
          N.set(-(zE - zW) / (2 * r), 1, (zN - zS) / (2 * r)).normalize(); Q.setFromUnitVectors(up, N); Q2.setFromAxisAngle(up, hash(q.id) * 6.2832); Q.multiply(Q2); S.set(r * 1.06, 1, r * 1.06); M.compose(T.copy(w), Q, S); mesh.setMatrixAt(i, M); }); mesh.instanceMatrix.needsUpdate = true; this.group.add(mesh);
        if (!e.tall) this.flat += e.list.length;
      }
      this.count += e.list.length; if (!e.tall) continue;
      const G = landSide(e.st, q0.radiusM * 2, q0.heightM, 0), tex = this._svgTexture('lside|' + tk + '|' + q0.radiusM + '|' + q0.heightM, G.svg, G.px[0], G.px[1]);
      const body = new THREE.InstancedMesh(this.cross[woody ? 1 : 0], new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: e.op, depthWrite: true, alphaTest: 0.2, side: THREE.DoubleSide }), e.list.length); body.renderOrder = 19.6; body.frustumCulled = false;
      e.list.forEach((q, i) => { const w = sc.W(q.x, q.y, sc.zAt(q.x, q.y) + 0.02 - G.baseM), mirror = hash(q.id + 'm') < 0.5 ? -1 : 1; Q.setFromAxisAngle(up, hash(q.id + 'a') * 6.2832); S.set(G.wM * mirror, G.hM, G.wM); M.compose(w, Q, S); body.setMatrixAt(i, M); }); body.instanceMatrix.needsUpdate = true; this.group.add(body); this.volumes += e.list.length;
      if (woody && e.st.state !== 'rest' && e.st.state !== 'quiet') {      // the crown from above, at the height where the side drawing carries it
        const cap = new THREE.InstancedMesh(this.quad, new THREE.MeshBasicMaterial({ map: this._svgTexture('lcap|' + tk, landTop(e.st, 1), 384, 384), transparent: true, opacity: e.op, depthWrite: true, alphaTest: 0.2, side: THREE.DoubleSide }), e.list.length); cap.renderOrder = 19.7; cap.frustumCulled = false;
        const hk = e.st.form === 'Tree' ? 0.7 : 0.62; e.list.forEach((q, i) => { const w = sc.W(q.x, q.y, sc.zAt(q.x, q.y) + q.heightM * hk); Q.setFromAxisAngle(up, hash(q.id + 'c') * 6.2832); S.set(q.radiusM * 0.98, 1, q.radiusM * 0.98); M.compose(w, Q, S); cap.setMatrixAt(i, M); }); cap.instanceMatrix.needsUpdate = true; this.group.add(cap);
      }
    }
    sc.requestRender();
  }
  // the standing forms turn about their own foot to face the viewer (they are drawings of a side view, not solids)
  face() {
    if (!this.upright.length) return; const cam = this.sc.camera, tg = this.sc.controls.target, az = Math.atan2(cam.position.x - tg.x, cam.position.z - tg.z); if (this._az !== null && Math.abs(az - this._az) < 0.004) return; this._az = az;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), az), S = new THREE.Vector3(), sc = this.sc;
    for (const body of this.upright) { const { list, G } = body.userData; S.set(G.wM, G.hM, 1); list.forEach((q, i) => { const w = sc.W(q.x, q.y, sc.zAt(q.x, q.y) + 0.03 - G.baseM); M.compose(w, Q, S); body.setMatrixAt(i, M); }); body.instanceMatrix.needsUpdate = true; }
    sc.requestRender();
  }
  show(on) { if (this.group.visible !== !!on) { this.group.visible = !!on; this.sc.requestRender(); } }
}
