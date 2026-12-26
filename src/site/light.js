// THE LIGHT OF THE DRAWING · the site as a paper model standing in the sun.
//
// A way of drawing only. It reads the depth of the frame that is drawn anyway and one depth map seen from the sun, and
// tones what is drawn: a cast shadow where the sun is hidden, a soft shade where surfaces meet. Where the sun reaches, a
// pixel is exactly the pixel of the drawing without light. No object, count, analysis or export reads it; the Sun exposure
// layer of Spatial Planning is computed elsewhere (sun.bin) and is not this picture.
//
//   frame     the scene is drawn into a target with its depth, exactly as it would be drawn to the canvas
//   sun map   what casts (buildings, crowns, plants) is drawn once more as seen from the sun, depth only, fitted to what
//             the frame shows
//   tone      one pass over the frame: where is this pixel in the world, is the sun hidden from it, how enclosed is it
//   settle    while the camera moves the tone is quick and hard. When it rests the same pass is repeated with other sample
//             points and averaged: the penumbra widens with the distance to what casts it and the grain goes away. After
//             SETTLE frames nothing is drawn any more (render on demand, as the scene itself).
import * as THREE from 'three';

export const CAST = 1;               // the layer of what casts a shadow (objects stay on layer 0 as well)
const MAP = 2048, SETTLE = 44, REST_MS = 70;

const VS = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const TONE_F = /* glsl */`
uniform highp sampler2D tDepth; uniform highp sampler2D tSun; uniform sampler2D tPrev;
uniform mat4 uInvProj, uCamWorld, uSunMat; uniform vec3 uSunDir, uEye; uniform vec2 uRes;
uniform float uSeed, uMix, uFast, uTexel, uSpan, uBias, uSoft, uAoR, uAoPx, uOrtho, uMapPx;
varying vec2 vUv;
vec3 worldAt(vec2 uv, float d) { vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); v /= v.w; return (uCamWorld * v).xyz; }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// how much of the sun reaches P (0 none, 1 all of it)
float sunVis(vec3 P, float r0, float r1) {
  vec4 s = uSunMat * vec4(P + uSunDir * uBias, 1.0);
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
  float tx = 1.0 / uMapPx, ang = r0 * 6.2831853, v = 0.0;
  if (uFast > 0.5) { for (int i = 0; i < 4; i++) { float a = ang + float(i) * 1.5707963; v += step(s.z, texture2D(tSun, s.xy + vec2(cos(a), sin(a)) * tx * 1.25).r); } return v * 0.25; }
  // what stands between P and the sun, and how far away: the further, the wider its penumbra
  float search = clamp(uSoft * 14.0 / uTexel, 2.5, 46.0) * tx, zb = 0.0, nb = 0.0;
  for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + r1) / 6.0), a = ang + float(i) * 2.3999632; float z = texture2D(tSun, s.xy + vec2(cos(a), sin(a)) * r * search).r; if (z < s.z) { zb += z; nb += 1.0; } }
  if (nb < 0.5) return 1.0;
  float pen = clamp((s.z - zb / nb) * uSpan * uSoft / uTexel, 1.1, 46.0) * tx;
  for (int i = 0; i < 5; i++) { float r = sqrt((float(i) + fract(r1 + 0.37)) / 5.0), a = ang * 1.7 + float(i) * 2.3999632; v += step(s.z, texture2D(tSun, s.xy + vec2(cos(a), sin(a)) * r * pen).r); }
  return v * 0.2;
}
void main() {
  float d = texture2D(tDepth, vUv).r; vec2 prev = texture2D(tPrev, vUv).rg;
  if (d >= 0.99999) { gl_FragColor = vec4(mix(prev, vec2(1.0), uMix), 0.0, 1.0); return; }
  vec2 fc = gl_FragCoord.xy + uSeed * vec2(5.588238, 3.3613), px = 1.0 / uRes; float r0 = ign(fc), r1 = ign(fc.yx * 1.31 + 17.0);
  vec3 P = worldAt(vUv, d);
  // the surface here, from the nearer neighbour on each axis (an edge does not bend it)
  float dl = texture2D(tDepth, vUv - vec2(px.x, 0.0)).r, dr = texture2D(tDepth, vUv + vec2(px.x, 0.0)).r, dd = texture2D(tDepth, vUv - vec2(0.0, px.y)).r, du = texture2D(tDepth, vUv + vec2(0.0, px.y)).r;
  vec3 ex = abs(dl - d) < abs(dr - d) ? P - worldAt(vUv - vec2(px.x, 0.0), dl) : worldAt(vUv + vec2(px.x, 0.0), dr) - P;
  vec3 ey = abs(dd - d) < abs(du - d) ? P - worldAt(vUv - vec2(0.0, px.y), dd) : worldAt(vUv + vec2(0.0, px.y), du) - P;
  vec3 N = normalize(cross(ex, ey)), V = uOrtho > 0.5 ? normalize((uCamWorld * vec4(0.0, 0.0, 1.0, 0.0)).xyz) : normalize(uEye - P);
  if (dot(N, V) < 0.0) N = -N;
  float vis = sunVis(P, r0, r1);
  // how enclosed: what rises above the surface around P, within reach
  float ppm = uOrtho > 0.5 ? uAoPx : uAoPx / max(0.5, distance(uEye, P)), rPx = clamp(uAoR * ppm, 3.0, 72.0), R = rPx / ppm, occ = 0.0, a0 = r1 * 6.2831853;
  for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + r0) / 6.0), a = a0 + float(i) * 2.3999632; vec2 uv2 = vUv + vec2(cos(a), sin(a)) * r * rPx * px;
    vec3 q = worldAt(uv2, texture2D(tDepth, uv2).r) - P; float l = length(q); occ += max(0.0, dot(N, q) / (l + 1e-4) - 0.14) * smoothstep(R * 1.7, R * 0.5, l); }
  float ao = 1.0 - clamp(occ / 6.0 * 2.1, 0.0, 1.0);
  gl_FragColor = vec4(mix(prev, vec2(vis, ao), uMix), 0.0, 1.0);
}`;
const OUT_F = /* glsl */`
uniform sampler2D tColor; uniform sampler2D tTone; uniform vec3 uShade, uAoTint; uniform float uShadeK, uAoK, uDeep; varying vec2 vUv;
void main() { vec3 c = texture2D(tColor, vUv).rgb; vec2 t = texture2D(tTone, vUv).rg;
  // the drawing is kept as it is drawn (display values); the tone multiplies it. What has colour of its own (foliage, a
  // flower) holds a deeper shade than the white of the model: a leaf in shade is a darker leaf, paper in shade is pale blue.
  float own = smoothstep(0.07, 0.3, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))), k = 1.0 + uDeep * own;
  c *= max(vec3(0.0), mix(vec3(1.0), uShade, (1.0 - t.r) * uShadeK * k)) * max(vec3(0.0), mix(vec3(1.0), uAoTint, (1.0 - t.g) * uAoK * k));
  gl_FragColor = vec4(c, 1.0); }`;

const tri = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); return g; };

export class SunLight {
  // host: { renderer, bounds() -> THREE.Box3 (world) of everything that can cast or receive, casting(on, texelM) }
  constructor(host) {
    this.host = host; const r = host.renderer; this.r = r;
    this.float = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    this.dir = new THREE.Vector3(-0.45, 0.72, 0.52).normalize();          // towards the sun, world
    this.soft = 0.045;                                                    // the sun as drawn: a little larger than the real disc, so a shadow softens as it falls
    this.shade = new THREE.Color(0.86, 0.878, 0.915); this.aoTint = new THREE.Color(0.80, 0.825, 0.84); this.shadeK = 1; this.aoK = 0.6; this.deep = 1.1;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.cam.layers.set(CAST);
    const dt = new THREE.DepthTexture(MAP, MAP, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
    this.map = new THREE.WebGLRenderTarget(MAP, MAP, { depthTexture: dt, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.frame = null; this.tone = null; this.w = 0; this.h = 0; this.n = 0; this.cur = 0; this._raf = 0; this._t = 0; this.sunMat = new THREE.Matrix4(); this.texel = 1; this.span = 1;
    this.fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const mat = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.uT = { tDepth: { value: null }, tSun: { value: dt }, tPrev: { value: null }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uSunMat: { value: this.sunMat }, uSunDir: { value: this.dir }, uEye: { value: new THREE.Vector3() }, uRes: { value: new THREE.Vector2(1, 1) },
      uSeed: { value: 0 }, uMix: { value: 1 }, uFast: { value: 1 }, uTexel: { value: 1 }, uSpan: { value: 1 }, uBias: { value: 0.1 }, uSoft: { value: this.soft }, uAoR: { value: 1 }, uAoPx: { value: 1 }, uOrtho: { value: 1 }, uMapPx: { value: MAP } };
    this.uO = { tColor: { value: null }, tTone: { value: null }, uShade: { value: this.shade }, uAoTint: { value: this.aoTint }, uShadeK: { value: 1 }, uAoK: { value: 1 }, uDeep: { value: 1 } };
    this.toneQ = new THREE.Mesh(tri(), mat(TONE_F, this.uT)); this.outQ = new THREE.Mesh(tri(), mat(OUT_F, this.uO)); this.toneQ.frustumCulled = this.outQ.frustumCulled = false;
    this._settle = this._settle.bind(this); this._pts = Array.from({ length: 8 }, () => new THREE.Vector3()); this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
  }
  setSun(dir) { if (this.dir.distanceToSquared(dir) < 1e-10) return false; this.dir.copy(dir).normalize(); return true; }
  _size() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, s.x), h = Math.max(2, s.y); if (w === this.w && h === this.h && this.frame) return;
    this.w = w; this.h = h;
    if (!this.frame) {
      const dt = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); dt.minFilter = dt.magFilter = THREE.NearestFilter;
      this.frame = new THREE.WebGLRenderTarget(w, h, { samples: 4, depthTexture: dt, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      // the frame holds display values, as the canvas does: the materials write what they write to the canvas, blend as they do there
      // (the flag is how three.js is told that a target takes display values; the buffer itself is plain RGBA8, so nothing is encoded twice)
      this.frame.isXRRenderTarget = true; this.frame.texture.colorSpace = THREE.SRGBColorSpace; this.frame.texture.internalFormat = 'RGBA8';
      const t = () => new THREE.WebGLRenderTarget(w, h, { type: this.float ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      this.tone = [t(), t()];
    } else { this.frame.setSize(w, h); this.tone[0].setSize(w, h); this.tone[1].setSize(w, h); }
    this.uT.uRes.value.set(w, h);
  }
  // the sun's camera: what the frame shows between the lowest ground and the highest crown, kept inside the site
  _fit(camera) {
    const B = this.host.bounds(), L = this.dir, cam = this.cam, a = this._a, b = this._b;
    cam.position.copy(L); cam.up.set(0, 1, 0); if (Math.abs(L.y) > 0.995) cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); const V = cam.matrixWorldInverse;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, i = 0;
    for (const nx of [-1, 1]) for (const ny of [-1, 1]) { a.set(nx, ny, -1).unproject(camera); b.set(nx, ny, 1).unproject(camera).sub(a);
      for (const Y of [B.min.y, B.max.y]) { const p = this._pts[i++]; let t = Math.abs(b.y) > 1e-7 ? (Y - a.y) / b.y : 0; if (!Number.isFinite(t)) t = 0; p.copy(a).addScaledVector(b, t); p.x = Math.max(B.min.x, Math.min(B.max.x, p.x)); p.z = Math.max(B.min.z, Math.min(B.max.z, p.z)); p.y = Y;
        p.applyMatrix4(V); if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x; if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y; } }
    let size = Math.max(x1 - x0, y1 - y0, 4) * 1.04; size = Math.pow(2, Math.ceil(Math.log2(size) * 3) / 3);      // steps of the size, so the map does not swim while the camera moves
    const texel = size / MAP, cx = Math.round((x0 + x1) / 2 / texel) * texel, cy = Math.round((y0 + y1) / 2 / texel) * texel;
    let z0 = Infinity, z1 = -Infinity; for (const X of [B.min.x, B.max.x]) for (const Y of [B.min.y, B.max.y]) for (const Z of [B.min.z, B.max.z]) { const z = a.set(X, Y, Z).applyMatrix4(V).z; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    cam.left = cx - size / 2; cam.right = cx + size / 2; cam.bottom = cy - size / 2; cam.top = cy + size / 2; cam.near = -z1 - 4; cam.far = -z0 + 4; cam.updateProjectionMatrix();
    this.texel = texel; this.span = cam.far - cam.near;
    this.sunMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(V);
  }
  // a frame the scene asked for
  render(scene, camera) {
    cancelAnimationFrame(this._raf); clearTimeout(this._t); this._raf = 0; const r = this.r; this._size(); this._scene = scene; this._camera = camera;
    this._fit(camera); this.host.casting(true, this.texel); r.setRenderTarget(this.map); r.render(scene, this.cam); this.host.casting(false, this.texel);
    r.setRenderTarget(this.frame); r.render(scene, camera);
    this.n = 0; this._tone(camera, true); this._out();
    this._t = setTimeout(() => { this._raf = requestAnimationFrame(this._settle); }, REST_MS);
  }
  _tone(camera, fast) {
    const u = this.uT, r = this.r, ortho = !!camera.isOrthographicCamera, el = Math.max(0.12, this.dir.y);
    u.tDepth.value = this.frame.depthTexture; u.tPrev.value = this.tone[this.cur].texture; u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uCamWorld.value.copy(camera.matrixWorld); u.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    u.uSeed.value = this.n; u.uMix.value = 1 / (this.n + 1); u.uFast.value = fast ? 1 : 0; u.uTexel.value = this.texel; u.uSpan.value = this.span; u.uSoft.value = this.soft; u.uOrtho.value = ortho ? 1 : 0;
    u.uBias.value = 0.035 + this.texel * (1.2 + 0.75 * Math.sqrt(1 - el * el) / el);
    const ppm = ortho ? (camera.zoom * this.h) / (camera.top - camera.bottom) : this.h / (2 * Math.tan((camera.fov * Math.PI) / 360)), at = ortho ? ppm : ppm / Math.max(1, camera.userData.distance || 10);
    u.uAoPx.value = ppm; u.uAoR.value = Math.max(0.42, Math.min(4.5, 15 * (this.h / (this.host.cssHeight() || this.h)) / at));
    const dst = this.tone[1 - this.cur]; r.setRenderTarget(dst); r.render(this.toneQ, this.fsCam); this.cur = 1 - this.cur;
  }
  _out() { const u = this.uO, r = this.r; u.tColor.value = this.frame.texture; u.tTone.value = this.tone[this.cur].texture; u.uShadeK.value = this.shadeK; u.uAoK.value = this.aoK; u.uDeep.value = this.deep; r.setRenderTarget(null); r.render(this.outQ, this.fsCam); }
  _settle() { this._raf = 0; if (!this._camera || !this.frame) return; this.n++; this._tone(this._camera, false); this._out(); if (this.n < (this.float ? SETTLE : 10)) this._raf = requestAnimationFrame(this._settle); }
  // all of it at once (an export reads the canvas in the same task)
  finish() { cancelAnimationFrame(this._raf); clearTimeout(this._t); this._raf = 0; if (!this._camera || !this.frame) return; const N = this.float ? SETTLE : 10; while (this.n < N) { this.n++; this._tone(this._camera, false); } this._out(); }
  get settled() { return this.n >= (this.float ? SETTLE : 10); }
  stop() { cancelAnimationFrame(this._raf); clearTimeout(this._t); this._raf = 0; }
  dispose() { this.stop(); this.map.dispose(); if (this.frame) { this.frame.dispose(); this.tone[0].dispose(); this.tone[1].dispose(); } this.toneQ.geometry.dispose(); this.outQ.geometry.dispose(); this.toneQ.material.dispose(); this.outQ.material.dispose(); }
}

// Where the sun stands: the real position for a latitude, a day of the year and a local solar hour. Astronomy, not a
// forecast: -> { az (degrees clockwise from north), el (degrees above the horizon) }
export function sunAt(latDeg, dayOfYear, hour) {
  const D = Math.PI / 180, decl = -23.44 * D * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365), lat = latDeg * D, H = (hour - 12) * 15 * D;
  const sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H), el = Math.asin(sinEl);
  const az = Math.atan2(-Math.sin(H) * Math.cos(decl), Math.cos(lat) * Math.sin(decl) - Math.sin(lat) * Math.cos(decl) * Math.cos(H));
  return { az: ((az / D) % 360 + 360) % 360, el: el / D };
}
