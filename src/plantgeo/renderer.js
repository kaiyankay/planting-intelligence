// Plant Geometry Renderer.
//
// It DRAWS a planting model; it decides nothing about it. What comes in is a list of plants, each with
//   id · plantId · form · x, y, z (metres, y up: where its foot stands) · height · spread · color (leaf) · flower (or null)
//   · state ('flower' | 'season' | 'leaf' | 'none' | 'quiet' | 'rest')
// and every plant is drawn where it stands, at its own height and spread. Position, number and size are never changed.
//
// How it draws
//   geometry    real geometry in space per plant kind (forms.js), built once per kind, size class, state, variant and level
//               of detail, and INSTANCED: one draw call each for the leaf surfaces and for the stems and ink of a kind.
//   variation   a few seeded variants per kind and a turn about its own axis per plant, both from the plant's id: the same
//               plant always looks the same, and two of a kind are not copies.
//   detail      chosen from how large a plant is on screen (three levels, with hysteresis); plants outside the view are
//               not submitted at all, so a close view of a bed of thousands costs what is seen.
//   style       'A' fine-line botanical drawing · 'B' soft illustrated landscape. One geometry, two sets of uniforms.
//   shadow      style B: the leaf surfaces and stems cast onto the ground plane of each plant, once (stencil), softly.
//   volume      style B only: a plant also has BODIES of foliage (role 6, toned in leaf clumps, their outline broken into
//               leaves) and foliage that fills it out (role 7: more blades, leaves over the bodies). Style A draws neither,
//               so the fine-line drawing is exactly what it was.
//   sun         with a sun given (setLit) the plants are lit from it and are drawn once more, depth only, for the sun map of
//               the site's light (src/site/light.js) instead of their own flat shadow: they shade the ground, each other and
//               what stands under them. A body of foliage lets part of the light through.
//   grow        uGrow: every plant can be drawn rising from its foot (0 .. 1), in a wave that runs out from one point. Drawing
//               only: the plant, its height and its spread are what they are.
//   ground      style B: under every plant that is not a tree the ground is toned in the plant's own leaf colour, as far as
//               its spread reaches (a wash with a soft, lobed edge, deeper under the plant than at the reach of its leaves).
//               Plants that stand shoulder to shoulder close the ground between them, as they do in a bed; where the model
//               leaves room, the soil shows. It is the plant's own spread drawn on the ground: nothing is added. A plant at
//               rest leaves only a faint mark. `tilt` ([rise per metre along x, along z]) lays the wash on sloping ground.
//   dim         a plant may come with `dim` (0..1): it is drawn that much nearer to the paper, so that a picked plant or a
//               focused bed reads against the rest. A way of drawing only; the default 0 changes nothing.
import * as THREE from 'three';
import { GENERATORS } from './forms.js';
import { habitOf } from './species.js';
import { hash } from './build.js';

export const STYLES = {
  A: { name: 'Fine-line botanical drawing', paper: '#fbfaf6', ink: '#3c4a41', wash: [0.14, 0.2, 0.55, 0.3], lit: 0.25, ao: 0.45, vary: 0.25, linePx: 1.0, inkTone: 0.22, inkAlpha: 1, inner: 0.55, shadow: 0, ground: '#f6f4ee', edge: '#aeb5a8' },
  B: { name: 'Toned landscape, plants as volumes', paper: '#fbfaf6', ink: '#3c4a41', wash: [1, 1, 1, 1], lit: 1, ao: 1, vary: 1, linePx: 0.8, inkTone: 0.92, inkAlpha: 0.55, inner: 0.5, shadow: 0.2, mass: 1, minPx: 1.6, sat: 1.16, wide: 1.9, ground: '#ebe5d6', edge: '#a9ad98', soil: '#927f68', under: 1 },
};
const STATE = { flower: 'full', season: 'full', none: 'full', leaf: 'leaf', quiet: 'rest', rest: 'rest' };
const STEP = 1.14, quant = (v) => Math.pow(STEP, Math.round(Math.log(Math.max(v, 0.02)) / Math.log(STEP)));
const NEUTRAL = new THREE.Color('#d9d8cc'), LOD_PX = [42, 150], VARIANTS = 3;

const COMMON = /* glsl */`
uniform vec3 uLight; uniform vec3 uPaper; uniform vec3 uInk; uniform vec4 uWash; uniform float uLit, uAO, uVary, uMass, uSat; uniform vec3 uSunTint;
vec3 roleColor(float role, vec3 leaf, vec3 flower) {
  if (role > 6.5) return leaf * vec3(1.07, 1.1, 0.95) + 0.025;
  if (role > 5.5) return leaf * vec3(0.8, 0.85, 0.76);
  if (role < 0.5) return mix(leaf, leaf * vec3(1.1, 1.12, 0.98) + 0.03, uMass); if (role < 1.5) return mix(leaf, vec3(0.50, 0.53, 0.40), 0.45) * 0.9;
  if (role < 2.5) return vec3(0.62, 0.58, 0.52); if (role < 3.5) return flower;
  if (role < 4.5) return mix(flower * 0.6, vec3(0.50, 0.36, 0.26), 0.62); return vec3(0.82, 0.77, 0.62);
}
// the texture of a body of foliage (role 6), in the plant's own space: clumps of leaf at the scale of its leaves
float h31(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float roleWash(float role) { return role < 1.5 ? uWash.x : role < 2.5 ? uWash.y : role < 4.5 ? uWash.z : uWash.w; }
vec3 toned(float role, vec3 leaf, vec3 flower, float shade, float vary, float lit) {
  vec3 base = roleColor(role, leaf, flower) * (1.0 + (role > 5.5 && role < 6.5 ? 0.0 : vary * (role > 6.5 ? 0.13 : 0.09)) * uVary);
  float lum = dot(base, vec3(0.3, 0.59, 0.11)); base = max(vec3(0.0), mix(vec3(lum), base, uSat)) * mix(1.0, 0.93, uMass) * uSunTint;
  base *= mix(1.0, mix(mix(0.72, 0.6, uMass), 1.07, shade), uAO) * mix(1.0, lit, uLit);
  return mix(uPaper * mix(1.0, mix(0.955, 1.0, shade), uAO), base, roleWash(role));
}`;
const INSTANCE = /* glsl */`
attribute vec3 iPos; attribute vec4 iRS; attribute vec3 iLeaf; attribute vec3 iFlower;
uniform vec4 uGrow;      // x, z: where the wave starts · z: how far it has run (m) · w: the width of its front (m)
float grown() { float g = clamp((uGrow.z - distance(iPos.xz, uGrow.xy)) / uGrow.w, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g); return g + 0.11 * sin(g * 3.14159265) * (1.0 - g) * 2.0; }
vec3 placed(vec3 p) { p *= vec3(iRS.y, iRS.z, iRS.y) * grown(); float c = cos(iRS.x), s = sin(iRS.x); return vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x) + iPos; }
vec3 turned(vec3 v) { float c = cos(iRS.x), s = sin(iRS.x); return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x); }
vec3 shadowAt(vec3 p) { float h = max(p.y - iPos.y, 0.0); return vec3(p.x - uLight.x / uLight.y * h, iPos.y + 0.015, p.z - uLight.z / uLight.y * h); }`;

const FILL_V = /* glsl */`
attribute vec3 a; varying vec3 vN; varying vec3 vA; varying vec3 vLeaf; varying vec3 vFlower; varying float vDim; varying vec4 vObj; varying float vRim; uniform float uOrtho;
${COMMON}${INSTANCE}
void main() { if (a.x > 5.5 && uMass < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec3 p = placed(position);
#ifdef SHADOW
  p = shadowAt(p);
#endif
  vN = turned(normal); vA = a; vLeaf = iLeaf; vFlower = iFlower; vDim = iRS.w; vObj = vec4(position * vec3(iRS.y, iRS.z, iRS.y), iRS.x); vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // how far a body of foliage turns away from the eye here (0 facing it, 1 at its outline)
  vec3 nv = normalize((modelViewMatrix * vec4(vN, 0.0)).xyz); vRim = 1.0 - abs(dot(nv, uOrtho > 0.5 ? vec3(0.0, 0.0, 1.0) : normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv; }`;
const FILL_F = /* glsl */`
varying vec3 vN; varying vec3 vA; varying vec3 vLeaf; varying vec3 vFlower; varying float vDim; varying vec4 vObj; varying float vRim; uniform vec4 uShadow;
${COMMON}
void main() {
#if defined(DEPTH)
  // seen from the sun: a body of foliage is not a wall. Light falls through it between its clumps.
  if (vA.x > 5.5 && vA.x < 6.5) { vec3 q = vObj.xyz / (max(abs(vA.z), 0.008) * 2.6) + vObj.w * 7.31; if (0.6 * vnoise(q) + 0.4 * vnoise(q * 2.2 + 11.0) < 0.43) discard; }
  gl_FragColor = vec4(1.0);
#elif defined(SHADOW)
  gl_FragColor = uShadow;
#else
  vec3 n = normalize(vN); float lit;
  if (vA.x > 5.5 && vA.x < 6.5) {
    // A BODY OF FOLIAGE is not a solid: it is toned in clumps the size of the plant's leaves, darker between them, and its
    // outline is broken into leaves instead of ending on the edge of a hull. vA.z: the size of a clump in metres (negative:
    // blades, the tone runs along them). Where a clump is smaller than a pixel the texture fades out instead of flickering.
    float cell = max(abs(vA.z), 0.008); vec3 q = vObj.xyz / cell + vObj.w * 7.31; if (vA.z < 0.0) q.y *= 0.22;
    float fw = max(fwidth(q.x), max(fwidth(q.y), fwidth(q.z))), sharp = clamp(1.6 - fw * 1.25, 0.0, 1.0);
    float c = vnoise(q * 0.62 + vec3(1.9 * sin(q.y * 0.9), 1.3 * sin(q.z * 0.8), 1.9 * cos(q.x * 0.85))), fine = vnoise(q * 1.9 + 17.0), m = 0.58 * c + 0.42 * fine;
    if (sharp > 0.2 && m < smoothstep(0.4, 0.96, vRim) * 0.86) discard;
    float t = mix(0.5, smoothstep(0.34, 0.66, m), sharp), deep = smoothstep(0.24, 0.4, m);
    lit = (0.76 + 0.34 * dot(n, uLight) + 0.1 * n.y) * mix(0.82, 1.13, t) * mix(1.0, mix(0.8, 1.0, deep), sharp) * (gl_FrontFacing ? 1.0 : 0.72);
    // the shade behind the leaves of a tree's bough (6.25): deeper and quieter, so that the leaves over it carry the light
    if (vA.x > 6.2) lit = mix(lit, 0.8, 0.45) * 0.78;
  } else { if (n.y < 0.0) n = -n; lit = 0.8 + 0.32 * dot(n, uLight); }
  gl_FragColor = vec4(mix(toned(vA.x, vLeaf, vFlower, vA.y, vA.z, lit), uPaper, vDim), 1.0);
  #include <colorspace_fragment>
#endif
}`;
// THE GROUND UNDER A PLANT (style B). One quad per plant, lying on the ground at its foot. UNDER_EXT: the half side of the
// quad in units of the plant's radius (the lobes and the feather of the wash reach beyond the radius itself).
const UNDER_EXT = 1.62, UNDER = { flower: 1, season: 1, none: 1, leaf: 1, quiet: 0.62, rest: 0.2 };
const UNDER_V = /* glsl */`
attribute vec3 gPos; attribute vec4 gRS; attribute vec3 gCol; attribute vec2 gTilt; uniform vec4 uGrow;
varying vec2 vQ; varying vec3 vCol; varying vec3 vK; varying vec2 vW;
void main() {
  float g = clamp((uGrow.z - distance(gPos.xz, uGrow.xy)) / uGrow.w, 0.0, 1.0); g = g * g * (3.0 - 2.0 * g);
  // a wide plant (a shrub) covers its own ground: its wash ends at its spread and does not run out over what lies beside the bed
  vec2 o = position.xy * gRS.x * ${UNDER_EXT.toFixed(2)} * mix(0.3, 1.0, g) * mix(1.0, 0.84, smoothstep(0.3, 0.75, gRS.x)); vec3 p = gPos + vec3(o.x, 0.03 + dot(gTilt, o), o.y);
  vQ = position.xy * ${UNDER_EXT.toFixed(2)}; vCol = gCol; vK = vec3(gRS.y, gRS.z * g, gRS.w); vW = p.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const UNDER_F = /* glsl */`
uniform vec3 uPaper; uniform vec3 uSunTint; uniform float uSat, uUnder; varying vec2 vQ; varying vec3 vCol; varying vec3 vK; varying vec2 vW;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float d = length(vQ), ang = atan(vQ.y, vQ.x), s = vK.x * 6.2832;
  // the edge of the wash is not a circle: leaves reach out here and stay back there
  float lobe = 1.0 + 0.11 * sin(ang * 3.0 + s * 5.0) + 0.07 * sin(ang * 5.0 - s * 9.0) + 0.045 * sin(ang * 8.0 + s * 3.0);
  // and it is not flat: leaf and gap, in metres of the ground (it fades where a leaf is smaller than a pixel)
  float fw = max(fwidth(vW.x), fwidth(vW.y)), n = mix(0.5, 0.6 * vn(vW * 11.0 + s) + 0.4 * vn(vW * 29.0 - s), clamp(1.5 - fw * 24.0, 0.0, 1.0));
  float r = d / lobe + (n - 0.5) * 0.28, a = (1.0 - smoothstep(0.74, 1.2, r)) * vK.y * uUnder; if (a < 0.004) discard;
  // deeper under the plant than at the reach of its leaves
  vec3 c = vCol * vec3(0.8, 0.86, 0.74) * mix(0.72, 0.98, smoothstep(0.1, 1.05, r)) * (0.92 + 0.16 * n);
  float lum = dot(c, vec3(0.3, 0.59, 0.11)); c = max(vec3(0.0), mix(vec3(lum), c, uSat)) * uSunTint;
  gl_FragColor = vec4(mix(c, uPaper, vK.z), a * (1.0 - 0.75 * vK.z));
  #include <colorspace_fragment>
}`;
const STROKE_V = /* glsl */`
attribute vec3 tangent3; attribute vec4 s; attribute vec3 a; varying vec3 vA; varying vec3 vLeaf; varying vec3 vFlower; varying vec4 vS; varying float vDim;
uniform float uUpp, uOrtho, uLinePx, uMinPx, uDpr, uWide;
${COMMON}${INSTANCE}
void main() { if (a.x > 5.5 && uMass < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec3 p = placed(position), t = turned(tangent3 * vec3(iRS.y, iRS.z, iRS.y));
#ifdef SHADOW
  vec3 q = shadowAt(p + t * 0.01); p = shadowAt(p); t = q - p;
  if (s.z > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
#endif
#ifdef DEPTH
  if (s.z > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }      // a drawn line casts nothing
#endif
  vDim = iRS.w; vec4 mv = modelViewMatrix * vec4(p, 1.0); vec2 d = (modelViewMatrix * vec4(t, 0.0)).xy; float dl = length(d); d = dl > 1e-6 ? d / dl : vec2(0.0, 1.0); vec2 perp = vec2(-d.y, d.x);
  float upp = uOrtho > 0.5 ? uUpp : uUpp * -mv.z, rail = s.x * iRS.y * grown() * (s.z < 0.5 && (a.x < 1.5 || a.x > 6.5) ? uWide : 1.0), hw = 0.0;
  if (s.z < 0.5) { rail = sign(s.x) * max(abs(rail), uMinPx * 0.5 * upp); }
  else { hw = uLinePx * mix(0.62, 1.0, min(1.0, s.w)) * 0.5; mv.z += 0.008 + abs(rail) * 0.5; }
  mv.xy += perp * (rail + s.y * (hw + 1.0 / uDpr) * upp);
  vS = vec4(s.y * (hw + 1.0 / uDpr), s.z, s.w, hw); vA = a; vLeaf = iLeaf; vFlower = iFlower; gl_Position = projectionMatrix * mv; }`;
const STROKE_F = /* glsl */`
varying vec3 vA; varying vec3 vLeaf; varying vec3 vFlower; varying vec4 vS; varying float vDim; uniform float uInkTone, uInkAlpha, uInner, uDpr; uniform vec4 uShadow;
${COMMON}
void main() {
#if defined(DEPTH)
  gl_FragColor = vec4(1.0);
#elif defined(SHADOW)
  gl_FragColor = uShadow;
#else
  if (vS.y < 0.5) { gl_FragColor = vec4(toned(vA.x, vLeaf, vFlower, vA.y, vA.z, 1.0 - 0.16 * vS.z), 1.0); }
  else { float cov = clamp((vS.w - abs(vS.x)) * uDpr + 0.5, 0.0, 1.0); if (cov < 0.04) discard;
    // a weak line is not a faint one: it leans toward the colour of the leaf it is drawn on
    float k = uInkAlpha * mix(0.62, 1.0, min(1.0, vS.z)) * mix(uInner, 1.0, vA.y); vec3 own = roleColor(vA.x, vLeaf, vFlower);
    gl_FragColor = vec4(mix(toned(vA.x, vLeaf, vFlower, vA.y, vA.z, 1.0), mix(uInk, own * 0.56, uInkTone), k), cov); }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uPaper, vDim);
  #include <colorspace_fragment>
#endif
}`;

export class PlantRenderer {
  constructor({ style = 'A' } = {}) {
    this.group = new THREE.Group(); this.group.name = 'plants'; this.kinds = new Map(); this.geos = new Map(); this.detail = 'auto'; this.budget = 7e6; this.stats = { plants: 0, drawn: 0, kinds: 0, calls: 0, verts: 0, lod: [0, 0, 0], trial: 0 };
    this.u = { uLight: { value: new THREE.Vector3(-0.3, 0.88, 0.36).normalize() }, uPaper: { value: new THREE.Color() }, uInk: { value: new THREE.Color() }, uWash: { value: new THREE.Vector4() }, uLit: { value: 0 }, uAO: { value: 0 }, uVary: { value: 0 },
      uUpp: { value: 0.01 }, uOrtho: { value: 1 }, uLinePx: { value: 1 }, uMinPx: { value: 1.1 }, uDpr: { value: 1 }, uInkTone: { value: 0 }, uInkAlpha: { value: 1 }, uInner: { value: 0.5 }, uMass: { value: 0 }, uSat: { value: 1 }, uWide: { value: 1 }, uShadow: { value: new THREE.Vector4(0.36, 0.38, 0.34, 0) }, uGrow: { value: new THREE.Vector4(0, 0, 1e9, 1) }, uSunTint: { value: new THREE.Vector3(1, 1, 1) }, uUnder: { value: 0 } };
    this.sun = false; this.reach = 0; this._light0 = this.u.uLight.value.clone();
    const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vs, fragmentShader: fs, side: THREE.DoubleSide, ...o });
    const shadow = { defines: { SHADOW: 1 }, transparent: true, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
    this.mats = { fill: mat(FILL_V, FILL_F, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), stroke: mat(STROKE_V, STROKE_F, { alphaToCoverage: true }), fillShadow: mat(FILL_V, FILL_F, shadow), strokeShadow: mat(STROKE_V, STROKE_F, shadow),
      fillDepth: mat(FILL_V, FILL_F, { defines: { DEPTH: 1 } }), strokeDepth: mat(STROKE_V, STROKE_F, { defines: { DEPTH: 1 } }),
      under: mat(UNDER_V, UNDER_F, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }) };
    this.underMesh = null;
    this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._sp = new THREE.Sphere(); this.setStyle(style);
  }
  setStyle(name) { const s = STYLES[name] || STYLES.A, u = this.u; this.style = name; this.styleDef = s; u.uUnder.value = s.under || 0; if (this.underMesh) this.underMesh.visible = u.uUnder.value > 0; u.uPaper.value.set(s.paper); u.uInk.value.set(s.ink); u.uWash.value.set(...s.wash); u.uLit.value = s.lit; u.uAO.value = s.ao; u.uVary.value = s.vary; u.uLinePx.value = s.linePx; u.uInkTone.value = s.inkTone; u.uInkAlpha.value = s.inkAlpha; u.uInner.value = s.inner; u.uMass.value = s.mass || 0; u.uSat.value = (s.sat || 1) * (this.sun ? 1.14 : 1); u.uWide.value = s.wide || 1; u.uMinPx.value = s.minPx || 1.1; u.uShadow.value.w = s.shadow; this._dirty = true; }
  setDetail(d) { this.detail = d; this._dirty = true; }
  // THE SUN of the site's light (a unit vector towards it, world), or null: the renderer's own fixed light and flat shadows
  setLit(dir) { const on = !!dir, s = this.styleDef; this.u.uSat.value = (s.sat || 1) * (on ? 1.14 : 1); if (on) this.u.uSunTint.value.set(1.13, 1.1, 1.0); else this.u.uSunTint.value.set(1, 1, 1); if (on) { this.u.uLight.value.copy(dir).normalize(); this.reach = Math.min(5, Math.sqrt(Math.max(0, 1 - dir.y * dir.y)) / Math.max(0.15, dir.y)); } else { this.u.uLight.value.copy(this._light0); this.reach = 0; } this.sun = on; this._dirty = true; }
  // seen from the sun (the sun map of light.js): the same instances, depth only, a blade at least one texel wide
  depthPass(on, texelM = 0.05) {
    const u = this.u; if (on) { this._save = [u.uUpp.value, u.uOrtho.value]; u.uUpp.value = texelM; u.uOrtho.value = 1; } else if (this._save) { [u.uUpp.value, u.uOrtho.value] = this._save; this._save = null; }
    for (const k of this.kinds.values()) { const L = k.lods[k.lod]; if (!L || !(k.vis > 0)) continue; for (const m of L.meshes) { if (m.userData.shadow) continue; m.material = on ? m.userData.depth : m.userData.main; } }
  }
  // the wave of growth: from (x, z), `run` metres out, a front `front` metres wide. run = Infinity: every plant stands whole.
  setGrow(x, z, run, front = 6) { this.u.uGrow.value.set(x, z, Number.isFinite(run) ? run : 1e9, Math.max(0.01, front)); }

  // the planting model, as given. Nothing is added, moved or resized.
  set(plants) {
    this.clear(); const kinds = this.kinds; let trial = 0;
    for (const q of plants) { const hb = habitOf(q), st = STATE[q.state] || 'full', H0 = quant(q.height), S0 = quant(q.spread), v = Math.floor(hash(q.id + 'v') * VARIANTS), key = [hb.key, st, H0.toFixed(3), S0.toFixed(3), v].join('|');
      let k = kinds.get(key); if (!k) kinds.set(key, k = { key, hb, st, H0, S0, v, list: [], lods: [], lod: -1 }); k.list.push(q); if (q.trial) trial++; }
    const col = new THREE.Color();
    for (const k of kinds.values()) { const n = k.list.length; k.n = n; k.src = { pos: new Float32Array(n * 3), rs: new Float32Array(n * 4), leaf: new Float32Array(n * 3), flower: new Float32Array(n * 3) }; k.rad = Math.max(k.H0, k.S0) * 1.2;
      k.list.forEach((q, i) => { k.src.pos.set([q.x, q.y, q.z], i * 3); k.src.rs.set([hash(q.id + 'a') * 6.2832, q.spread / k.S0, q.height / k.H0, Math.max(0, Math.min(1, q.dim || 0))], i * 4);
        col.set(q.color || '#9fb38f'); k.src.leaf.set([col.r, col.g, col.b], i * 3); if (q.flower) col.set(q.flower); else col.copy(NEUTRAL); k.src.flower.set([col.r, col.g, col.b], i * 3); });
      k.attr = { iPos: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), iRS: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), iLeaf: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), iFlower: new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3) };
      for (const a of Object.values(k.attr)) a.setUsage(THREE.DynamicDrawUsage); }
    this._under(plants); this.stats.plants = plants.length; this.stats.kinds = kinds.size; this.stats.trial = trial; this._dirty = true;
  }
  // the ground under the plants (see `ground` above): every plant that is not a tree, one quad each, in one draw call
  _under(plants) {
    if (this.underMesh) { this.group.remove(this.underMesh); this.underMesh.geometry.dispose(); this.underMesh = null; }
    const list = plants.filter((q) => q.form !== 'Tree' && q.spread > 0 && (UNDER[q.state] ?? 1) > 0), n = list.length; this.stats.under = n; if (!n) return;
    const pos = new Float32Array(n * 3), rs = new Float32Array(n * 4), col = new Float32Array(n * 3), tilt = new Float32Array(n * 2), c = new THREE.Color();
    list.forEach((q, i) => { pos.set([q.x, q.y, q.z], i * 3); rs.set([q.spread / 2, hash(q.id + 'u'), UNDER[q.state] ?? 1, Math.max(0, Math.min(1, q.dim || 0))], i * 4); c.set(q.color || '#9fb38f'); col.set([c.r, c.g, c.b], i * 3); if (q.tilt) tilt.set(q.tilt, i * 2); });
    const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); geo.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [name, a, size] of [['gPos', pos, 3], ['gRS', rs, 4], ['gCol', col, 3], ['gTilt', tilt, 2]]) geo.setAttribute(name, new THREE.InstancedBufferAttribute(a, size)); geo.instanceCount = n;
    const m = new THREE.Mesh(geo, this.mats.under); m.frustumCulled = false; m.renderOrder = 12; m.visible = this.u.uUnder.value > 0; this.underMesh = m; this.group.add(m);
  }
  clear() { for (const k of this.kinds.values()) for (const L of k.lods) if (L) for (const m of L.meshes) { this.group.remove(m); m.geometry.dispose(); } this.kinds.clear(); if (this.underMesh) { this.group.remove(this.underMesh); this.underMesh.geometry.dispose(); this.underMesh = null; } }
  // one plant of a kind as plain arrays (cached): the geometry every instance of that kind and level shares
  built(k, lod) { const key = k.key + '|' + lod; let g = this.geos.get(key); if (!g) { g = GENERATORS[k.hb.gen](k.H0, k.S0, Math.floor(hash(k.hb.key) * 1e6) + k.v * 7919 + 13, lod, k.st, k.hb.p).arrays(); this.geos.set(key, g); if (this.geos.size > 900) this.geos.delete(this.geos.keys().next().value); } return g; }
  _level(k, lod) {
    if (k.lods[lod]) return k.lods[lod]; const g = this.built(k, lod), meshes = [];
    const make = (src, names, mat, shadowMat, order) => { if (!src.index.length) return; const geo = new THREE.InstancedBufferGeometry(); for (const [n, size, as] of names) geo.setAttribute(as || n, new THREE.BufferAttribute(src[n], size)); geo.setIndex(new THREE.BufferAttribute(src.index, 1)); for (const [n, a] of Object.entries(k.attr)) geo.setAttribute(n, a);
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.layers.enable(1); m.userData.main = mat; m.userData.depth = mat === this.mats.fill ? this.mats.fillDepth : this.mats.strokeDepth; const sh = new THREE.Mesh(geo, shadowMat); sh.frustumCulled = false; sh.renderOrder = 2; sh.userData.shadow = true; meshes.push(m, sh); this.group.add(m, sh); };
    make(g.fill, [['position', 3], ['normal', 3], ['a', 3]], this.mats.fill, this.mats.fillShadow, 10); make(g.stroke, [['position', 3], ['tangent', 3, 'tangent3'], ['s', 4], ['a', 3]], this.mats.stroke, this.mats.strokeShadow, 11);
    return (k.lods[lod] = { meshes, verts: g.fill.position.length / 3 + g.stroke.position.length / 3 });
  }
  // called every frame the camera or the planting changed: what is in view, at which detail
  update(camera, width, height, dpr = 1) {
    const u = this.u; u.uDpr.value = dpr; const ortho = !!camera.isOrthographicCamera; camera.updateMatrixWorld(); this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const sig = this._m.elements.join(',') + '|' + width + '|' + height; if (!this._dirty && sig === this._sig) return false; this._sig = sig; this._dirty = false;
    let ppm; if (ortho) { u.uUpp.value = (camera.top - camera.bottom) / camera.zoom / height; ppm = 1 / u.uUpp.value; } else { u.uUpp.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / height; ppm = 1 / (u.uUpp.value * Math.max(0.5, camera.userData.distance || 10)); }
    u.uOrtho.value = ortho ? 1 : 0; this._fr.setFromProjectionMatrix(this._m); const S = this.stats, sp = this._sp, shadows = this.styleDef.shadow > 0 && !this.sun, reach = this.reach; S.drawn = 0; S.calls = 0; S.verts = 0; S.lod = [0, 0, 0]; S.ppm = ppm;
    const live = [];
    for (const k of this.kinds.values()) { const { pos, rs, leaf, flower } = k.src, A = k.attr; let c = 0;
      for (let i = 0; i < k.n; i++) { sp.center.set(pos[i * 3], pos[i * 3 + 1] + k.H0 * 0.5, pos[i * 3 + 2]); sp.radius = k.rad + k.H0 * reach; if (!this._fr.intersectsSphere(sp)) continue;
        A.iPos.array.set(pos.subarray(i * 3, i * 3 + 3), c * 3); A.iRS.array.set(rs.subarray(i * 4, i * 4 + 4), c * 4); A.iLeaf.array.set(leaf.subarray(i * 3, i * 3 + 3), c * 3); A.iFlower.array.set(flower.subarray(i * 3, i * 3 + 3), c * 3); c++; }
      k.vis = c; for (const a of Object.values(A)) { a.clearUpdateRanges?.(); a.needsUpdate = true; }
      const px = Math.max(k.H0, k.S0) * ppm * (k.hb.lodScale || 1), h = k.lod === 2 ? 0.88 : 1, h1 = k.lod >= 1 ? 0.88 : 1; let lod = this.detail === 'auto' ? (px > LOD_PX[1] * h ? 2 : px > LOD_PX[0] * h1 ? 1 : 0) : this.detail; k.want = lod; if (c) live.push(k); }
    // a budget on what is submitted: the kinds that cost most step down first
    const cost = (k, l) => this._peek(k, l) * k.vis; let total = live.reduce((s, k) => s + cost(k, k.want), 0), guard = 0;
    while (total > this.budget && guard++ < 200) { let worst = null, wc = 0; for (const k of live) if (k.want > 0) { const c = cost(k, k.want); if (c > wc) { wc = c; worst = k; } } if (!worst) break; total -= wc; worst.want--; total += cost(worst, worst.want); }
    for (const k of this.kinds.values()) { const on = k.vis > 0; if (on) { k.lod = k.want; this._level(k, k.lod); }
      k.lods.forEach((L, l) => { if (!L) return; const show = on && l === k.lod; for (const m of L.meshes) { m.visible = show && (!m.userData.shadow || shadows); if (show) m.geometry.instanceCount = k.vis; } if (show) { S.drawn += k.vis; S.lod[l] += k.vis; S.calls += L.meshes.length * (shadows ? 1 : 0.5); S.verts += L.verts * k.vis; } }); }
    return true;
  }
  _peek(k, lod) { const L = k.lods[lod]; if (L) return L.verts; const g = this.built(k, lod); return g.fill.position.length / 3 + g.stroke.position.length / 3; }
  dispose() { this.clear(); for (const m of Object.values(this.mats)) m.dispose(); this.geos.clear(); }
}
