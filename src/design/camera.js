// Phase 02.1 · panel-aware camera. The floating panels stay where they are and the canvas keeps the whole window;
// what adapts is the camera: a fit puts its target inside the part of the window that no panel covers.
//
// The free part is measured, not assumed: the bounding boxes of the panels that are on screen right now are read
// from the DOM, and the largest free rectangle that suits the target's proportions is found among them. Nothing is
// cropped or shifted with CSS, so a screen position still maps to the same world position (picking is untouched).
//
// The camera moves only when the user asks for something that implies it (a step, Focus, a double-click, Back to
// site, Fit). It never moves while a shape is being drawn, a corner dragged or a confirmation is open: a fit asked
// for in that time waits until the operation ends.

const PANELS = ['#sitetop', '#title', '#flow', '#modes', '#foot', '#work', '#dinspect', '#aibar', '#mixboard', '#mixchrome', '#mixplace', '#cmptools', '#cmpnote', '#leftcol', '#bedbar', '#siteinsp', '#ovwleft', '#ovwright', '#ovwtop', '#ovwseason', '#ovwnote', '#cmpleft', '#cmpright', '#cmpbar', '#cmpdock', '#cmptrial', '#views', '#tools', '#layers', '#inspector', '#legend', '#extent', '#orient', '#north', '#readout', '#propbar', '#hint', '#sectionPane', '.pitop .wtools'];
export const BAR_RESERVE = 150;                // px: the command bar is counted at the height it has when its question and suggestions are open
export const FIT_MARGIN = 18;                 // px between the target and the edge of the free rectangle
export const MAX_FIT_ZOOM = 30;               // px per metre: a small lawn is not blown up past a comfortable drawing scale

// ---------------------------------------------------------------- pure geometry (tested without a browser window)
// Largest empty rectangle among obstacles inside W x H, scored for a target of the given aspect (width / height):
// the score is the scale the target would get, so a wide target prefers a wide gap. Rectangles are [x0, y0, x1, y1].
export function freeRect(W, H, obstacles, aspect = 1, minSide = 60) {
  const obs = obstacles.map((o) => [Math.max(0, o[0]), Math.max(0, o[1]), Math.min(W, o[2]), Math.min(H, o[3])]).filter((o) => o[2] - o[0] > 1 && o[3] - o[1] > 1);
  const xs = [...new Set([0, W, ...obs.flatMap((o) => [o[0], o[2]])])].sort((a, b) => a - b), ys = [...new Set([0, H, ...obs.flatMap((o) => [o[1], o[3]])])].sort((a, b) => a - b);
  const cands = [], a = Math.max(0.05, Math.min(20, aspect || 1)); let top = 0;
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
    const x0 = xs[i], x1 = xs[j], w = x1 - x0; if (w < minSide) continue;
    const band = obs.filter((o) => o[0] < x1 - 0.5 && o[2] > x0 + 0.5);                                // obstacles that reach into this column
    for (let k = 0; k < ys.length; k++) for (let l = k + 1; l < ys.length; l++) {
      const y0 = ys[k], y1 = ys[l], h = y1 - y0; if (h < minSide) continue;
      if (band.some((o) => o[1] < y1 - 0.5 && o[3] > y0 + 0.5)) continue;
      const s = Math.min(w / a, h); if (s > top) top = s; cands.push([s, w * h, x0, y0, x1, y1]);
    }
  }
  // the scale decides, but rectangles within 12 % of the best scale count as equal: among them the roomiest wins, so a target is not
  // squeezed into a tight gap between panels when the open canvas beside it shows it just as large
  let best = null; for (const c of cands) if (c[0] >= top * 0.88 && (!best || c[1] > best[1])) best = c;
  return best ? best.slice(2) : [0, 0, W, H];
}
export const rectInside = (inner, outer, tol = 0.75) => inner[0] >= outer[0] - tol && inner[1] >= outer[1] - tol && inner[2] <= outer[2] + tol && inner[3] <= outer[3] + tol;

export class DesignCamera {
  constructor(ui) { this.ui = ui; this.target = null; this.pending = null; this.last = null; this.stepCams = {}; }
  get scene() { return this.ui.scene; }
  // bounding boxes of the panels on screen, in canvas pixels
  obstacles() {
    const cr = this.ui.canvas.getBoundingClientRect(), out = [];
    for (const sel of PANELS) { const e = document.querySelector(sel); if (!e || e.hidden) continue; const st = getComputedStyle(e); if (st.display === 'none' || st.visibility === 'hidden') continue;
      const boxes = sel === '#legend' ? [...e.children].map((c) => c.getBoundingClientRect()) : [e.getBoundingClientRect()];
      for (const r of boxes) if (r.width > 2 && r.height > 2) out.push({ sel, box: [r.left - cr.left, sel === '#aibar' ? Math.min(r.top, r.bottom - BAR_RESERVE) - cr.top : r.top - cr.top, r.right - cr.left, r.bottom - cr.top] }); }
    return out;
  }
  // screen-space proportions of a set of local points [x, y, z] for a view direction (same construction as SiteScene.frame)
  aspect(points, az, el) {
    const D = Math.PI / 180, ph = Math.max(0.0005, (90 - el) * D), th = -az * D, bx = Math.sin(ph) * Math.sin(th), by = Math.cos(ph), bz = Math.sin(ph) * Math.cos(th);
    let rx = bz, ry = 0, rz = -bx; const rl = Math.hypot(rx, rz); if (rl < 0.7) { rx = Math.cos(th); rz = -Math.sin(th); } else { rx /= rl; rz /= rl; }
    const ux = by * rz - bz * ry, uy = bz * rx - bx * rz, uz = bx * ry - by * rx; let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) { const w = this.scene.W(p[0], p[1], p[2]), a = w.x * rx + w.y * ry + w.z * rz, b = w.x * ux + w.y * uy + w.z * uz; if (a < x0) x0 = a; if (a > x1) x1 = a; if (b < y0) y0 = b; if (b > y1) y1 = b; }
    return (x1 - x0 || 1) / (y1 - y0 || 1);
  }
  safeRect(aspect = 1) { const sc = this.scene; return freeRect(sc.w, sc.h, this.obstacles().map((o) => o.box), aspect); }
  // local points of a target: { kind: 'site' } (the plantable framework and a little of its surroundings), { kind: 'ids', ids },
  // { kind: 'bed', bedId }, { kind: 'points', points }
  points(t) {
    const m = this.ui.model, sc = this.scene, of = (g) => sc.extentPoints(g);
    if (t.kind === 'points') return t.points;
    if (t.kind === 'bed') { const b = this.ui.bed(t.bedId); return b ? of(b.geometry) : []; }
    const ids = t.kind === 'ids' && t.ids.length ? t.ids : m.candidates.map((c) => c.id), pts = ids.flatMap((id) => of(m.byId.get(id).geometry));
    if (t.kind === 'site') { let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity; for (const p of pts) { const [u, v] = m.uv(p[0], p[1]); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } for (const [u, v] of [[u0 - 4, v0 - 9], [u1 + 4, v0 - 9], [u1 + 4, v1 + 9], [u0 - 4, v1 + 9]]) { const q = m.xy(u, v); pts.push([q[0], q[1], sc.zAt(q[0], q[1])]); } }      // the tree rows on both sides stay in the picture
    return pts;
  }
  // the camera that shows a target in the free part of the window, keeping the current direction of view
  // rect: a function giving the rectangle to use instead of the largest free one (a stage that knows its own layout)
  cameraFor(t, { az, el, maxZoom, rect } = {}) {
    const MAXZ = maxZoom || MAX_FIT_ZOOM;
    const sc = this.scene, cur = sc.getCamera(), A = az ?? cur.az, E = el ?? cur.el, pts = this.points(t); if (!pts.length) return null;
    const own = typeof rect === 'function' ? rect() : null, r = own && own[2] - own[0] > 160 && own[3] - own[1] > 120 ? own.slice() : this.safeRect(this.aspect(pts, A, E)), m = FIT_MARGIN;
    // On the Site step the drawing keeps the generous air of the existing-site view (Phase 01): the target also stays 104 px inside the window.
    if (this.ui.S.step === 'site') { const q = [Math.max(r[0], 104 - m), Math.max(r[1], 104 - m), Math.min(r[2], sc.w - 104 + m), Math.min(r[3], sc.h - 104 + m)]; if (q[2] - q[0] > 160 && q[3] - q[1] > 120) { r[0] = q[0]; r[1] = q[1]; r[2] = q[2]; r[3] = q[3]; } }
    const ins = (k) => { const w = Math.max(40, r[2] - r[0] - 2 * m), h = Math.max(40, r[3] - r[1] - 2 * m), dx = (w - w / k) / 2, dy = (h - h / k) / 2; return { l: r[0] + m + dx, r: sc.w - r[2] + m + dx, t: r[1] + m + dy, b: sc.h - r[3] + m + dy }; };
    const cam = sc.frame(pts, A, E, ins(1));
    // a small target is not blown up: the free rectangle is shrunk about its own centre until the scale is the largest allowed
    return cam.zoom > MAXZ ? sc.frame(pts, A, E, ins(cam.zoom / MAXZ)) : cam;
  }
  // Ask for a fit. Returns 'done', 'deferred' (an operation is in progress; it runs when that ends) or 'none'.
  fit(t, { animate = true, az, el, maxZoom, rect } = {}) {
    if (this.ui.busy()) { this.pending = { t, az, el, maxZoom, rect }; return 'deferred'; }
    const cam = this.cameraFor(t, { az, el, maxZoom, rect }); if (!cam) return 'none';
    this.pending = null; this.target = t; this.targetMax = maxZoom || null; this.targetRect = rect || null; this.last = { at: performance.now(), target: t };
    if (animate) this.scene.flyTo(cam); else { this.scene.setCamera(cam); this.scene._after(); }
    return 'done';
  }
  flush() { if (this.pending && !this.ui.busy()) { const p = this.pending; this.pending = null; this.fit(p.t, { az: p.az, el: p.el, maxZoom: p.maxZoom, rect: p.rect }); } }
  // the window or a panel changed size: keep an automatic fit valid, leave a view the user set by hand alone
  relayout() { if (!this.target || this.scene._userMoved) return false; if (this.ui.busy()) { this.pending = { t: this.target }; return true; } const cam = this.cameraFor(this.target, { maxZoom: this.targetMax, rect: this.targetRect }); if (!cam) return false; this.scene.setCamera(cam); this.scene._after(); return true; }
  // same place on the ground, another view: used when a step or a drawing tool needs the plan
  sameSpot(view, planAz, axoAz = 292) { const c = this.scene.getCamera(); return view === 'plan' ? { ...c, az: planAz, el: 90, zoom: c.el < 89 ? c.zoom * 1.12 : c.zoom } : { ...c, az: axoAz, el: 38, zoom: c.el >= 89 ? c.zoom / 1.12 : c.zoom }; }
  // QA: where the target lies on screen against the free rectangle and the panels
  report(t = this.target) {
    if (!t) return null; const sc = this.scene, pts = this.points(t.kind === 'site' ? { kind: 'ids', ids: [] } : t), fitPts = this.points(t); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;      // the framework itself must be inside; the fit also keeps a little of its surroundings
    for (const p of pts) { const s = sc.project(p[0], p[1], p[2]); x0 = Math.min(x0, s[0]); y0 = Math.min(y0, s[1]); x1 = Math.max(x1, s[0]); y1 = Math.max(y1, s[1]); }
    const c = sc.getCamera(), box = [x0, y0, x1, y1], obs = this.obstacles(), safe = this.safeRect(this.aspect(fitPts, c.az, c.el)), hit = obs.filter((o) => o.box[0] < box[2] - 0.5 && o.box[2] > box[0] + 0.5 && o.box[1] < box[3] - 0.5 && o.box[3] > box[1] + 0.5).map((o) => o.sel);
    return { target: t, screenBox: box.map((v) => Math.round(v * 10) / 10), safeRect: safe.map((v) => Math.round(v)), inside: rectInside(box, safe), coveredBy: hit, zoomPxPerM: Math.round(c.zoom * 100) / 100, window: [sc.w, sc.h], panels: obs.map((o) => ({ sel: o.sel, box: o.box.map((v) => Math.round(v)) })) };
  }
}
