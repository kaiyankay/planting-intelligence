// Gate B trial: the same real crop of the site model drawn two ways from one camera.
//   A  the WebGL scene of the app (src/site/scene.js): depth buffer hides lines, crowns are volumes.
//   B  an SVG built here: every face projected with the same camera, sorted far to near (painter).
// The trial is kept as evidence; the app uses A for Axo/Plan and SVG for the Section drawing.
import { SiteModel } from '../../src/site/model.js';
import { SiteScene } from '../../src/site/scene.js';
import { treeLobes } from '../../src/site/trees.js';
import { polysOf } from '../../src/lib/geom.js';
import { FILL, LINE, TREE_OUTLINE } from '../../src/site/style.js';

const Q = new URLSearchParams(location.search);
const WIN = (Q.get('win') || '58,-46,150,46').split(',').map(Number);     // mall-axis window: lawn panels 03b-05, diagonal paths, both building fronts
const NS = 'http://www.w3.org/2000/svg';
const model = await SiteModel.load('../../data/main-mall/');
const scene = new SiteScene(document.querySelector('#a'), model, { noMotion: true });
const svg = document.querySelector('#b');
let cam = { az: +(Q.get('az') || 292), el: +(Q.get('el') || 38) };

function winPoints() { const p = []; for (const [u, v] of [[WIN[0], WIN[1]], [WIN[2], WIN[1]], [WIN[2], WIN[3]], [WIN[0], WIN[3]]]) { const q = model.xy(u, v); p.push([q[0], q[1], scene.zAt(q[0], q[1])], [q[0], q[1], scene.zAt(q[0], q[1]) + 26]); } return p; }
const inWin = (x, y, pad = 0) => { const [u, v] = model.uv(x, y); return u >= WIN[0] - pad && u <= WIN[2] + pad && v >= WIN[1] - pad && v <= WIN[3] + pad; };
const anyIn = (g, pad) => polysOf(g).some((p) => p[0].some((q) => inWin(q[0], q[1], pad)));

function drawB() {
  const t0 = performance.now(); while (svg.firstChild) svg.removeChild(svg.firstChild);
  svg.setAttribute('viewBox', `0 0 ${scene.w} ${scene.h}`);
  const P = (x, y, z) => scene.project(x, y, z), items = [], d = [];
  const pathOf = (rings, zf) => rings.map((r) => 'M' + r.map((q) => { const p = P(q[0], q[1], zf(q)); return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join('L') + 'Z').join('');
  const zg = (q) => scene.zAt(q[0], q[1]);
  // ground: fills then edges, always under everything else
  const ground = (list, fill, line) => { for (const o of list) if (anyIn(o.geometry, 2)) for (const poly of polysOf(o.geometry)) d.push(`<path d="${pathOf(poly, zg)}" fill="${fill(o)}" fill-rule="evenodd" stroke="${LINE[line][1]}" stroke-width="${LINE[line][0]}"/>`); };
  ground(model.hardscape, (o) => (o.type === 'Driveway' ? FILL.driveway : FILL.pedestrian), 'hard');
  ground(model.softscape, (o) => (o.type === 'Lawn' ? FILL.lawn : FILL.bed), 'soft');
  ground(model.candidates, () => FILL.candidate, 'candidate');
  for (const c of model.doc.terrain.contours.lines) { const pts = c.coordinates.filter((q) => inWin(q[0], q[1], 2)); if (pts.length > 1) d.push(`<polyline points="${pts.map((q) => P(q[0], q[1], zg(q)).slice(0, 2).map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${LINE.contour[1]}" stroke-width="${LINE.contour[0]}"/>`); }
  // buildings: one item per wall and roof, depth = mean of its vertices
  for (const b of model.buildings) for (const part of b.displayParts) {
    if (!anyIn(part.geometry, 0)) continue; const top = b.baseZ + part.heightM;
    for (const poly of polysOf(part.geometry)) {
      const pr = poly[0].map((q) => P(q[0], q[1], top)); items.push({ z: Math.max(...pr.map((p) => p[2])) - 1e-4, s: `<path d="${pathOf(poly, () => top)}" fill="#fff" fill-rule="evenodd" stroke="${LINE.bldMain[1]}" stroke-width="${LINE.bldMain[0]}" stroke-linejoin="round"/>` });
      for (const ring of poly) for (let i = 0; i < ring.length - 1; i++) { const a = ring[i], c = ring[i + 1], q = [P(a[0], a[1], zg(a)), P(c[0], c[1], zg(c)), P(c[0], c[1], top), P(a[0], a[1], top)];
        items.push({ z: (q[0][2] + q[1][2]) / 2, s: `<path d="M${q.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')}Z" fill="${FILL.wallLight}" stroke="${LINE.bldVert[1]}" stroke-width="${LINE.bldVert[0]}" stroke-linejoin="round"/>` }); }
    }
  }
  // trees: projected lobes (an ellipsoid projects to an ellipse under an orthographic camera)
  const el = (scene.getCamera().el * Math.PI) / 180, k = scene.camera.zoom;
  for (const t of model.trees) {
    const c = t.geometry.coordinates; if (!t.present || !inWin(c[0], c[1], 6)) continue; const L = treeLobes(t); if (!L) continue;
    const g0 = P(c[0], c[1], t.groundZ), g1 = P(c[0], c[1], t.groundZ + L.cb + L.ch * 0.3);
    items.push({ z: g0[2], s: `<line x1="${g0[0].toFixed(1)}" y1="${g0[1].toFixed(1)}" x2="${g1[0].toFixed(1)}" y2="${g1[1].toFixed(1)}" stroke="${LINE.trunk[1]}" stroke-width="${LINE.trunk[0]}"/>` });
    const sh = [];
    for (const l of L.lobes) { if (l.cone) { const a = P(l.x, l.y, l.z0), tp = P(l.x, l.y, l.z0 + l.hgt), rx = l.r * k, ry = l.r * k * Math.sin(el);
        sh.push({ z: a[2], d: `M${(a[0] - rx).toFixed(1)},${a[1].toFixed(1)} L${tp[0].toFixed(1)},${tp[1].toFixed(1)} L${(a[0] + rx).toFixed(1)},${a[1].toFixed(1)} A${rx.toFixed(1)},${ry.toFixed(1)} 0 0 1 ${(a[0] - rx).toFixed(1)},${a[1].toFixed(1)}Z` }); }
      else { const p = P(l.x, l.y, l.z); sh.push({ z: p[2], e: [p[0], p[1], l.r * k, Math.hypot(l.ry * Math.cos(el), l.r * Math.sin(el)) * k] }); } }
    const zc = Math.min(...sh.map((s) => s.z)), fill = t.leafHabit.value === 'evergreen' ? FILL.crownEvergreen : FILL.crown;
    const mk = (s, a) => (s.d ? `<path d="${s.d}" ${a}/>` : `<ellipse cx="${s.e[0].toFixed(1)}" cy="${s.e[1].toFixed(1)}" rx="${s.e[2].toFixed(1)}" ry="${s.e[3].toFixed(1)}" ${a}/>`);
    items.push({ z: zc, s: `<g>${sh.map((s) => mk(s, `fill="none" stroke="${TREE_OUTLINE.color}" stroke-width="${TREE_OUTLINE.px * 2}"`)).join('')}${sh.map((s) => mk(s, `fill="${fill}" fill-opacity="0.9"`)).join('')}</g>` });
  }
  items.sort((a, b) => b.z - a.z);
  svg.innerHTML = d.join('') + items.map((i) => i.s).join('');
  return { ms: performance.now() - t0, nodes: svg.querySelectorAll('*').length, sorted: items.length };
}
function run() {
  scene.resize(); scene.setCamera(scene.frame(winPoints(), cam.az, cam.el, { l: 20, r: 20, t: 40, b: 20 }));
  const ta = []; for (let i = 0; i < 20; i++) { const t = performance.now(); scene.renderNow(); scene.renderer.getContext().finish(); ta.push(performance.now() - t); }
  const tb = []; let r; for (let i = 0; i < 5; i++) { r = drawB(); tb.push(r.ms); }
  const med = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];
  const res = { window_uv: WIN, camera: cam, A: { medianFrameMs: +med(ta).toFixed(2), triangles: scene.stats().triangles, drawCalls: scene.stats().calls, hiddenLines: 'depth buffer, exact per pixel' },
    B: { medianRebuildMs: +med(tb).toFixed(2), svgNodes: r.nodes, depthSortedItems: r.sorted, hiddenLines: 'painter order by item depth: wrong where a long wall and a tree interleave' } };
  document.querySelector('#out').textContent = JSON.stringify(res); window.TRIAL = res; document.body.dataset.ready = '1';
}
document.querySelector('#rot').onclick = () => { cam.az = (cam.az + 30) % 360; run(); };
run();
