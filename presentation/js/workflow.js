// Narrative · 01 Professional workflow.
//   Spatial concept  <->  Planting design  ->  Detailed design
// Three plan drawings of one piece of the Main Mall: the same extent, size, scale and direction. What differs is the
// stage of design: a bubble diagram, a preliminary planting plan, a planting plan in CAD manner.
// The motion is the work between the first two: the planting tests the concept, the concept is drawn again, twice.
// The site and the final planting are real (bed B06 and its neighbours); the sequence of revisions is an illustration
// (said in the Sources panel, not beside the title). The sketches carry their pencil wobble in the geometry: no SVG
// turbulence filter is left to be computed again on every repaint.
import { el, r1, hash, dPath } from './draw.js';
import { sequence } from './deck.js';
import { head, beats } from './chapter.js';
import { loadSite, plan, handP, stroke, pencil, loop2, drop, ellPts, every, pace, ring, symbol, threadPts, SP, CODE, FORB } from './site.js';

const W = 1000, H = 730, SW = 760, SH = 196, X0 = 240, ROWS = [0, 252, 504], EXT = { x0: -1.2, y0: -2.45, x1: 41.2 }, S = SW / (EXT.x1 - EXT.x0);
const NAMES = ['Spatial design', 'Planting design', 'Detailed plan'];
// what the planting shows in each state of the illustration (site.js spAt): a first try, the accent moved, the design
const PSTATE = [0, 1, 3];

export async function mountWorkflow(root) {
  const B = await loadSite(), { len, wid } = B;
  root.innerHTML = `<p class="wordmark">Planting Intelligence</p><div class="fig"></div><div class="ch-col">${head('workflow', 'col')}${beats('workflow')}</div>`;
  const svg = el('svg', { class: 'wf', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'One piece of the Main Mall drawn three times at the same size and scale: a bubble diagram, a preliminary planting plan and a detailed planting plan' }, root.querySelector('.fig'));
  el('defs', {}, svg, `<filter id="st-goo" x="-5%" y="-30%" width="110%" height="160%"><feGaussianBlur in="SourceGraphic" stdDeviation="4.2"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -8"/></filter>
    <clipPath id="wf-sheet"><rect x="0" y="0" width="${SW}" height="${SH}"/></clipPath>`);
  const P = plan(S, -EXT.x0 * S, -EXT.y0 * S), wob = pencil(1, 20, 7), others = B.beds.filter((b) => !b.focus && b.R.some(([x]) => x > EXT.x0 && x < EXT.x1));
  const sheets = ROWS.map((y, i) => { const g = el('g', { class: `wf-row r${i}`, transform: `translate(${X0} ${y})` }, svg); 
    const inner = el('g', { 'clip-path': 'url(#wf-sheet)' }, g); 
    const name = el('text', { class: 'wf-name', x: 0, y: y + SH / 2 + 9 }, svg, NAMES[i]); return { g, inner, name, y }; });
  const layer = (parent, cls) => el('g', { class: `wf-v ${cls || ''}` }, parent);

  // ------------------------------------------------------------------------------------------ 1 · the bubble diagram
  const C = sheets[0].inner, k = S / 15.7;
  { const base = el('g', {}, C);
    for (const b of [B]) { const pts = pace(b.R, 1.6).map(([x, y]) => P(x, y)); el('path', { class: 'ck-site', d: handP(pts, 3, 1.8, wob) }, base); el('path', { class: 'ck-site thin', d: handP(pts, 8, 3, wob) }, base); } }
  // a zone of the bed: the bed's own outline between two stations, drawn loose; or any ring of points
  const cut = (pts, x0, x1) => { const side = (poly, keep, at) => { const out = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = keep(p), b = keep(q); if (a) out.push(p); if (a !== b) { const t = (at - p[0]) / (q[0] - p[0]); out.push([at, p[1] + t * (q[1] - p[1])]); } }); return out; };
    return side(side(pts, (p) => p[0] >= x0, x0), (p) => p[0] <= x1, x1); };
  const grow = (pts, kx, ky) => { const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, y]) => [cx + (x - cx) * kx, cy + (y - cy) * ky]); };
  let bid = 0;
  const bubble = (g, pts, cls, seed, { hatch = 1, d: gap = 1.9 } = {}) => { const q = pace(pts, gap).map(([x, y]) => P(x, y)), d = handP(q, seed, 3.4 * k, wob), id = `wf-b${bid++}`, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    el('path', { class: `ck-fill ${cls}`, d }, g);
    if (hatch) { el('clipPath', { id }, g, `<path d="${d}"/>`); let h = ''; const lean = hatch * (y1 - y0 + 1) * .62; for (let x = x0 - Math.abs(lean) - 1; x < x1 + Math.abs(lean) + 1; x += 0.6) h += stroke([P(x, y1 + .5), P(x + lean + hash(x * 9) * .4, y0 - .5)], wob, 12); el('path', { class: `ck-hatch ${cls}`, d: h, 'clip-path': `url(#${id})` }, g); }
    el('path', { class: `ck-line ${cls}`, d }, g); el('path', { class: `ck-line thin ${cls}`, d: handP(q, seed + 50, 6 * k, wob) }, g); };
  const word = (g, t, x, y, cls = '') => { const p = P(x, y); return el('text', { class: `ck-word ${cls}`, x: r1(p[0]), y: r1(p[1] + 5), 'text-anchor': 'middle' }, g, t); };
  const drift = (list) => { const n = list.length, cx = list.reduce((a, p) => a + p.x, 0) / n, cy = list.reduce((a, p) => a + p.y, 0) / n; return { cx, cy, rx: Math.sqrt(list.reduce((a, p) => a + (p.x - cx) ** 2, 0) / n) * 1.45, ry: Math.min(2.2, Math.sqrt(list.reduce((a, p) => a + (p.y - cy) ** 2, 0) / n) * 1.5) }; };
  const osh = B.plants.filter((p) => p.sp.id === SP.O), drifts = [drift(osh.filter((p) => p.x < 19.5)), drift(osh.filter((p) => p.x >= 19.5))];
  const ax0 = B.accent.cx - B.accent.rx, ax1 = B.accent.cx + B.accent.rx, zone = (x0, x1) => grow(cut(B.R, x0, x1), 1.0, 1.1);
  const treeC = { cx: B.tree.cx, cy: B.tree.cy, rx: B.tree.r, ry: B.tree.r };
  // movement along the Mall, on either side of the bed: the bed's two long edges, set off from it
  const upper = B.R.filter(([x, y]) => y < wid * .5).sort((a, b) => a[0] - b[0]), lower = B.R.filter(([x, y]) => y >= wid * .5).sort((a, b) => a[0] - b[0]);
  const flow = (edge, off, x0, x1) => { const pts = every(edge.filter(([x]) => x >= x0 && x <= x1), 2).map(([x, y]) => P(x, y + off)); return pts.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join(''); };
  const cLayers = [0, 1, 2].map((v) => { const g = layer(C, 'c'), sk = el('g', {}, g);
    if (v === 0) { bubble(sk, zone(-1, 28.6), 'open', 11); bubble(sk, zone(28.2, 37.4), 'accent', 23, { hatch: -1, d: 1.3 }); }
    else { bubble(sk, zone(-1, ax0 + .5), 'open', 11); bubble(sk, zone(ax1 - .5, len + 1), 'open', 13); bubble(sk, zone(ax0, ax1), 'accent', 29, { hatch: -1 });
}
    for (const z of B.zones) if (z.crown) for (const q of z.rings) bubble(sk, q, 'shade', 41 + q.length, { hatch: -1, d: 1 });
    el('path', { class: 'ck-bed', d: handP(pace(B.R, 1.4).map(([x, y]) => P(x, y)), 3, 1.8, wob) }, sk);
    if (v >= 2) { drifts.forEach((c, i) => bubble(sk, ellPts(c, 30, .72), 'drift', 71 + i, { hatch: 0, d: 1.5 })); el('path', { class: 'ck-thread', d: stroke(threadPts(B, 30).map(([x, y]) => P(x, y)), wob, 8) }, sk); }
    return g; });

  // ------------------------------------------------------------------------------------------ 2 · the planting design
  const D = sheets[1].inner, bedD = ring(B.R, P), canopy = P(B.tree.cx, B.tree.cy), cr = B.tree.r * S;
  el('path', { class: 'pp-bed', d: bedD }, D); el('clipPath', { id: 'wf-bed' }, svg.querySelector('defs'), `<path d="${bedD}"/>`);
  const pLayers = PSTATE.map((v) => { const g = layer(D, 'p'), mass = el('g', { 'clip-path': 'url(#wf-bed)' }, g), bySp = {};
    for (const p of B.plants) (bySp[B.spAt(p, v).id] ||= []).push(p);
    el('path', { class: 'pp-matrix', d: bedD }, mass);
    for (const id of [SP.O, SP.Y, SP.I, SP.P]) if (bySp[id]) el('g', { class: 'pp-mass', filter: 'url(#st-goo)', fill: B.byId[id].colour }, mass, bySp[id].map((p) => { const q = P(p.x, p.y); return `<circle cx="${r1(q[0])}" cy="${r1(q[1])}" r="${r1(Math.max(5.5, B.byId[id].r * S * (id === SP.P ? 1.15 : 1.7)))}"/>`; }).join(''));
    el('g', { class: 'pp-plants' }, g, B.plants.slice().sort((a, b) => (FORB[B.spAt(a, v).id] || 0) - (FORB[B.spAt(b, v).id] || 0)).map((p) => { const q = P(p.x, p.y); return symbol(B.spAt(p, v), q[0], q[1], S, p.i); }).join(''));
    return g; });
  const notes = [];

  // ------------------------------------------------------------------------------------------ 3 · the detailed design
  const T = el('g', { class: 'wf-cad' }, sheets[2].g);   // not clipped: the dimension stands above the sheet
  {
    let ticks = '', rings = '', marks = ''; const at = {};
    for (const p of B.plants) { const sp = p.sp, [X, Y] = P(p.x, p.y); (at[sp.id] ||= []).push(p);
      if (FORB[sp.id]) { const r = sp.r * S; rings += `M${r1(X - r)} ${r1(Y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0`; marks += `M${r1(X - 1.6)} ${r1(Y)}h3.2M${r1(X)} ${r1(Y - 1.6)}v3.2`; }
      else ticks += sp.id === SP.S ? `M${r1(X - 1.5)} ${r1(Y)}h3M${r1(X)} ${r1(Y - 1.5)}v3` : `M${r1(X - 1.3)} ${r1(Y - 1.3)}l2.6 2.6M${r1(X - 1.3)} ${r1(Y + 1.3)}l2.6 -2.6`; }
    el('path', { class: 'cad tick', d: ticks }, T); el('path', { class: 'cad ring', d: rings }, T); el('path', { class: 'cad mark', d: marks }, T);
    // tags: quantity and code on a leader, set out along the open side of the bed
    const ids = [SP.S, SP.O, SP.P, SP.I, SP.Y], slot = [3.2, 9.6, 14.4, 31.2, 35.6];
    const base = P(0, 8.7)[1];
    ids.forEach((id, i) => { const tx = slot[i], near = at[id].slice().sort((a, b) => (Math.abs(a.x - tx) * 1.4 - a.y) - (Math.abs(b.x - tx) * 1.4 - b.y))[0], a = P(near.x, near.y);
      el('path', { class: 'cad lead', d: `M${r1(a[0])} ${r1(a[1])}V${r1(base - 15)}` }, T); el('circle', { class: 'cad dot', cx: r1(a[0]), cy: r1(a[1]), r: 1.6 }, T); el('text', { class: 'cad-tag', x: r1(a[0]), y: r1(base), 'text-anchor': 'middle' }, T, `<tspan class="n">${at[id].length}</tspan> ${CODE[id]}`); });
    // the long dimension
    const d0 = P(0, -1.75), d1 = P(len, -1.75); let dd = `M${r1(d0[0])} ${r1(d0[1])}H${r1(d1[0])}`; for (let x = 0; x <= len + .01; x += 5) { const q = P(x, -1.75); dd += `M${r1(q[0])} ${r1(q[1] - 4)}v8`; } dd += `M${r1(d1[0])} ${r1(d1[1] - 4)}v8M${r1(d0[0])} ${r1(d0[1] - 4)}V${r1(P(0, 2.2)[1])}M${r1(d1[0])} ${r1(d1[1] - 4)}V${r1(P(0, 2.6)[1])}`;
    el('path', { class: 'cad dim', d: dd }, T); const dm = P(len / 2, -1.75); el('text', { class: 'cad-tag dimt', x: r1(dm[0]), y: r1(dm[1] - 10), 'text-anchor': 'middle' }, T, `${len.toFixed(1)} m`);
  }

  // ------------------------------------------------------------------------------------------ the relation, on the axis of the names
  // Spatial concept <-> Planting design goes both ways; Planting design -> Detailed design goes one way. Both arrows
  // stand on the vertical axis through the middle of the three names, and are there from the first frame.
  const mY = ROWS.map((y) => y + SH / 2), rel = el('g', { class: 'wf-rel' }, svg);
  const two = loop2(0, mY[0] + 36, mY[1] - 30), one = drop(0, mY[1] + 36, mY[2] - 30);
  rel.innerHTML = `<g class="two"><path class="ar-l" d="${two.down}"/><path class="ar-l" d="${two.downHead}"/><path class="ar-l" d="${two.up}"/><path class="ar-l" d="${two.upHead}"/><path class="ar-run" pathLength="100" d="${two.down}"/><path class="ar-run" pathLength="100" d="${two.up}"/></g>
    <g class="one"><path class="ar-l" d="${one.shaft}"/><path class="ar-l" d="${one.head}"/><path class="ar-run" pathLength="100" d="${one.shaft}"/></g>`;
  const runs = [...rel.querySelectorAll('.ar-run')];
  const axis = () => { const w = sheets[0].name.getComputedTextLength(); rel.setAttribute('transform', `translate(${r1((w || 170) / 2)} 0)`); }; axis(); document.fonts?.ready?.then(axis);
  // a short stroke runs along an arrow in the direction the work is going: up with what the planting showed, down with the change
  // the loop: down along its right arc (runs[0]), up along its left (runs[1]); to the detailed plan: runs[2]
  const pulse = (which, dir) => (inst) => { if (inst) return; const n = which === 0 ? runs[dir > 0 ? 0 : 1] : runs[2]; n.style.stroke = dir < 0 ? 'var(--warm-ink)' : 'var(--green)';
    n.animate([{ strokeDashoffset: 18, opacity: 1 }, { strokeDashoffset: -100, opacity: 1 }], { duration: 1150, easing: 'cubic-bezier(.45,0,.25,1)' }); };

  const seq = sequence();
  function paint({ c, p, note = -1, detail = false }) {
    cLayers.forEach((g, v) => g.classList.toggle('on', v === c)); pLayers.forEach((g, v) => g.classList.toggle('on', v === p)); notes.forEach((g, i) => g.classList.toggle('on', i === note));
    sheets[1].g.classList.toggle('wait', p < 0); sheets[1].name.classList.toggle('wait', p < 0); sheets[2].g.classList.toggle('wait', !detail); sheets[2].name.classList.toggle('wait', !detail);
    rel.classList.toggle('live', p >= 0); rel.classList.toggle('done', detail);
  }
  function setStep(i, { instant = false } = {}) {
    root.classList.toggle('instant', instant);
    // one turn of the iteration: the planting shows something, it goes up to the concept, the concept is drawn again, the change comes down
    const loop = (c0, p0, n) => [[0, () => paint({ c: c0, p: p0, note: n })], [650, pulse(0, -1)], [1700, () => paint({ c: c0 + 1, p: p0, note: n })], [2450, pulse(0, 1)], [3300, () => paint({ c: c0 + 1, p: p0 + 1 })]];
    if (i === 0) seq.run([[0, () => paint({ c: 0, p: -1 })]], instant);
    else if (i === 1) seq.run([[0, () => paint({ c: 0, p: 0 })], [0, pulse(0, 1)]], instant);
    else if (i === 2) seq.run(instant ? [[0, () => paint({ c: 1, p: 1 })]] : loop(0, 0, 0), instant);
    else if (i === 3) seq.run(instant ? [[0, () => paint({ c: 2, p: 2 })]] : loop(1, 1, 1), instant);
    else seq.run([[0, () => paint({ c: 2, p: 2, detail: true })], [0, pulse(1, 1)]], instant);
  }
  setStep(0, { instant: true });
  return { setStep, dwell: [2400, 3000, 6200, 6200], leave() { seq.stop(); } };
}
