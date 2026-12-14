// Narrative · 02 Research Position: why the work between concept and planting is worth assisting.
//
// One drawing, bed B06, large: the planting plan, with the spatial concept lying on it as a sketch. The page is one
// continuous animation and a sentence under the drawing says what is happening in it:
//
//   the designer develops a planting proposal to test the spatial concept
//   the planting does not achieve the intended spatial character
//   the designer goes back to the spatial concept and revises it
//   the plants under the changed line are reconsidered: selection, composition, layout
//   ... and again, and again
//
// Real: the bed, its 667 plants and their positions (the last state is the design itself).
// Illustration: the three revisions, their order and the three remarks (site.js spAt and rework).
// Nothing is counted or measured on this page: the earlier tally of plants made again is gone, because the amount of
// repeated work was never measured.
//
// The whole page is one timeline, a pure function of time: render(t). The deck's steps are stops on it.
// Performance: the sketches carry their pencil wobble in the geometry (no SVG filter), and a plant's nodes are written
// only on the frames in which that plant changes.
import { el, r1, hash } from './draw.js';
import { reduced, clock } from './deck.js';
import { loadSite, plan, handP, stroke, pencil, arrow, ellPts, pace, ring, symbol, spanAt, threadPts, SP, FORB } from './site.js';

const W = 1440, H = 742, S = 35.4, OX = 22, OY = 150;
const SHARE = [.18, .18, .24, .40];   // within one pass over the plants: find, select, compose, lay out
const FINDING = [null, 'Accent wants part shade', 'Matrix reads flat', 'Flower in one place only'];
// what each revision changed, in the concept and then in the planting (site.js spAt: the illustration's three states)
const CHANGE = [null, 'Accent zone moved; Persicaria replanted in it', 'Drifts added; Carex oshimensis planted in them', 'Flower thread added; Iris and Achillea along it'];
// the timeline, in ms: [start, length]. PASS k = the planting made (k = 0) or reconsidered; FIND k = what the planting
// shows; REV k = the concept drawn again. END[i] is where step i rests.
const PASS = [[1700, 6500], [12900, 4200], [20500, 3000], [26100, 2400]];
const FIND = [null, [8200, 2300], [17100, 1700], [23500, 1300]];
const REV = [null, [10500, 2400], [18800, 1700], [24800, 1300]];
const END = [1400, 8200, 10500, 12900, 17100, 28500, 30200];
const SAY = [
  'Develop a planting proposal to test the spatial concept.',
  'The planting does not achieve the intended spatial character.',
  'Return to the spatial concept and revise it.',
  'Reconsider plant <tspan class="w">selection</tspan>, <tspan class="w">composition</tspan> and <tspan class="w">layout</tspan>.',
  'Keep these iterations. Reduce the repeated work of redrawing the planting after each one.',
];
// when each sentence stands: [sentence, from, to]. A sentence stays through the rest that follows its phase.
const SPANS = [[0, PASS[0][0] - 200, FIND[1][0]]];
for (let k = 1; k < 4; k++) SPANS.push([1, FIND[k][0], REV[k][0]], [2, REV[k][0], PASS[k][0]], [3, PASS[k][0], k < 3 ? FIND[k + 1][0] : END[5] + 300]);
SPANS.push([4, END[5] + 300, Infinity]);
const clamp = (v) => Math.max(0, Math.min(1, v)), ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };

export async function mountPosition(root) {
  const B = await loadSite(), { len, wid } = B, P = plan(S, OX, OY), wob = pencil(1.2, 26, 3);
  root.innerHTML = '<div class="head"><h1>Research Position</h1><p class="sub">Spatial concept and planting design, revised in turn</p></div><div class="fig"></div>';
  // the frame is cut to the drawing (the stage line to the closing sentence), so the board carries no empty band
  const svg = el('svg', { class: 'rp', viewBox: `0 12 ${W} 652`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': 'Bed B06 as a planting plan with its spatial concept sketched over it. The planting is developed to test the concept, falls short of it, the concept is revised, and the plants under the change are reconsidered. This happens three times.' }, root.querySelector('.fig'));
  const bedD = ring(B.R, P);
  el('path', { class: 'rp-bed', d: bedD }, svg);
  const gFill = el('g', { class: 'rp-cfill' }, svg), gPlants = el('g', { class: 'rp-plants' }, svg), gLine = el('g', { class: 'rp-cline' }, svg), gWord = el('g', { class: 'rp-cword' }, svg);
  el('path', { class: 'rp-edge', d: bedD }, svg);

  // ------------------------------------------------------------------------------------------ the concept, four states
  const cut = (pts, x0, x1) => { const side = (poly, keep, at) => { const out = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], a = keep(p), b = keep(q); if (a) out.push(p); if (a !== b) { const t = (at - p[0]) / (q[0] - p[0]); out.push([at, p[1] + t * (q[1] - p[1])]); } }); return out; };
    return side(side(pts, (p) => p[0] >= x0, x0), (p) => p[0] <= x1, x1); };
  const grow = (pts, ky) => { const cy = pts.reduce((a, p) => a + p[1], 0) / pts.length; return pts.map(([x, y]) => [x, cy + (y - cy) * ky]); };
  const zone = (x0, x1) => grow(cut(B.R, x0, x1), 1.07), ax0 = B.accent.cx - B.accent.rx, ax1 = B.accent.cx + B.accent.rx;
  const osh = B.plants.filter((p) => p.sp.id === SP.O), drift = (list) => { const n = list.length, cx = list.reduce((a, p) => a + p.x, 0) / n, cy = list.reduce((a, p) => a + p.y, 0) / n; return { cx, cy, rx: Math.sqrt(list.reduce((a, p) => a + (p.x - cx) ** 2, 0) / n) * 1.05, ry: Math.min(1.7, Math.sqrt(list.reduce((a, p) => a + (p.y - cy) ** 2, 0) / n) * 1.1) }; };
  const drifts = [drift(osh.filter((p) => p.x < 19.5)), drift(osh.filter((p) => p.x >= 19.5))];
  let bid = 0; const mid = (x) => spanAt(B.R, x)[2];
  const cLayers = [0, 1, 2, 3].map((v) => { const f = el('g', {}, gFill), l = el('g', {}, gLine), w = el('g', {}, gWord);
    const bubble = (pts, cls, seed, lean = 1, gap = 1.6) => { const q = pace(pts, gap).map(([x, y]) => P(x, y)), d = handP(q, seed, 5, wob), id = `rp-b${bid++}`, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      el('path', { class: `ck-fill ${cls}`, d }, f);
      if (lean) { el('clipPath', { id }, f, `<path d="${d}"/>`); let h = ''; const dx = lean * (y1 - y0 + 1) * .62; for (let x = x0 - Math.abs(dx) - 1; x < x1 + Math.abs(dx) + 1; x += 0.5) h += stroke([P(x, y1 + .5), P(x + dx + hash(x * 9) * .3, y0 - .5)], wob, 14); el('path', { class: `ck-hatch ${cls}`, d: h, 'clip-path': `url(#${id})` }, f); }
      el('path', { class: `ck-line ${cls}`, d }, l); el('path', { class: `ck-line thin ${cls}`, d: handP(q, seed + 50, 9, wob) }, l); };
    const word = (t, x, y, cls = '') => { const p = P(x, y); el('text', { class: `ck-word ${cls}`, x: r1(p[0]), y: r1(p[1] + 6), 'text-anchor': 'middle' }, w, t); };
    if (v === 0) { bubble(zone(-1, 28.6), 'open', 11); bubble(zone(28.2, 37.4), 'accent', 23, -1, 1.2); word('Open matrix', 13, mid(13)); word('Accent', 31.6, mid(31.6), 'warm'); }
    else { bubble(zone(-1, ax0 + .4), 'open', 11); bubble(zone(ax1 - .4, len + 1), 'open', 13); bubble(zone(ax0, ax1), 'accent', 29, -1);
      el('path', { class: 'ck-ghost', d: handP(pace(zone(28.2, 37.4), 1.2).map(([x, y]) => P(x, y)), 23, 4, wob) }, l);
      word('Open matrix', ax0 * .5, mid(ax0 * .5) - (v >= 2 ? 1.5 : 0)); word('Open matrix', (ax1 + len) / 2 - 1.5, mid((ax1 + len) / 2 - 1.5) - (v >= 2 ? 1.1 : 0)); word('Accent', B.accent.cx, mid(B.accent.cx), 'warm'); }
    if (v >= 2) { drifts.forEach((c, i) => bubble(ellPts(c, 30), 'drift', 71 + i, 0, 1.3)); word('Drifts', drifts[0].cx, drifts[0].cy + .2, 'small'); word('Drifts', drifts[1].cx, drifts[1].cy + .2, 'small'); }
    if (v >= 3) { el('path', { class: 'ck-thread', d: stroke(threadPts(B, 36).map(([x, y]) => P(x, y)), wob, 8) }, l); word('Flower thread', len * .86, spanAt(B.R, len * .86)[0] - .75, 'warm small'); }
    return [f, l, w]; });

  // ------------------------------------------------------------------------------------------ the plants
  // every plant: a place mark (the dot that is found, coloured, moved) and one drawn symbol for each plant it has been
  const PASSES = [new Set(B.plants.map((p) => p.i)), ...B.rework];
  const nodes = B.plants.slice().sort((a, b) => (FORB[a.sp.id] || 0) - (FORB[b.sp.id] || 0)).map((p) => { const [X, Y] = P(p.x, p.y), g = el('g', { transform: `translate(${r1(X)} ${r1(Y)})` }, gPlants);
    const passes = PASSES.map((s, k) => (s.has(p.i) ? k : -1)).filter((k) => k >= 0), syms = {}, was = {};
    for (const k of passes) { const sp = B.spAt(p, k); if (!syms[sp.id]) { const s = el('g', { class: 'rp-sym' }, g, symbol(sp, 0, 0, S, p.i)); s.style.display = 'none'; if (!FORB[sp.id]) s.dataset.line = ''; syms[sp.id] = s; was[sp.id] = ['0', '']; } }
    const dot = el('circle', { class: 'rp-dot', r: 2.7 }, g); dot.style.display = 'none';
    return { p, syms, was, dot, dw: ['0', '', ''], passes, loose: [(hash(p.i * 3 + 1) - .5) * 46, (hash(p.i * 7 + 2) - .5) * 32] }; });
  // the order in which a pass reaches its plants: along the bed, a little uneven
  const order = PASSES.map((s) => { const xs = B.plants.filter((p) => s.has(p.i)).map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs); return (p) => clamp(((p.x - x0) / (x1 - x0 || 1)) * .8 + hash(p.i + 17) * .2); });
  // a node is written only when the value it would get differs from the one it has
  // a mark at 0 is taken out of the drawing and a mark at 1 carries no opacity: only the marks in the middle of a fade are
  // composited on their own, which keeps a frame of 02 cheap (a few hundred marks fade at once, a thousand stand still)
  // A sedge is one stroked path and the place dot a plain circle: they fade by stroke and fill opacity, which costs no layer.
  // A flower glyph sets its own fill opacities inside, so it fades as a whole.
  const fade = (n, o) => { const v = o === '0' || o === '0.00' ? 0 : o === '1' || o === '1.00' ? 1 : o; n.style.display = v === 0 ? 'none' : ''; if (v === 0) return;
    const x = v === 1 ? '' : v; if (n.tagName === 'circle') { n.style.fillOpacity = x; n.style.strokeOpacity = x; } else if ('line' in n.dataset) n.style.strokeOpacity = x; else n.style.opacity = x; };
  const sym = (nd, id, o, tr) => { const w = nd.was[id]; if (w[0] !== o) { w[0] = o; fade(nd.syms[id], o); } if (w[1] !== tr) { w[1] = tr; if (tr) nd.syms[id].setAttribute('transform', tr); else nd.syms[id].removeAttribute('transform'); } };
  const dotSet = (nd, o, fill, tr) => { const w = nd.dw; if (w[0] !== o) { w[0] = o; fade(nd.dot, o); } if (o === '0' || o === '0.00') return; if (w[1] !== fill) { w[1] = fill; nd.dot.style.fill = fill; } if (w[2] !== tr) { w[2] = tr; nd.dot.setAttribute('transform', tr); } };

  // ------------------------------------------------------------------------------------------ what the designer sees
  const rings = [null, { ...B.first, rx: B.first.rx * 1.5, ry: B.first.ry * 1.7 }, { cx: len * .27, cy: wid * .5, rx: len * .16, ry: wid * .5 }, { cx: B.accent.cx, cy: B.accent.cy, rx: B.accent.rx * 1.12, ry: B.accent.ry * 1.25 }];
  const notes = rings.map((c, k) => { if (!c) return null; const g = el('g', { class: 'rp-note' }, svg), at = P(c.cx, wid);
    g.innerHTML = `<path class="wf-ring" d="${handP(pace(ellPts(c, 40), 1.3).map(([x, y]) => P(x, y)), 5 + k, 5, wob)}"/><text class="rp-say" x="${r1(at[0])}" y="${r1(Math.max(at[1], P(0, c.cy + c.ry)[1]) + 31)}" text-anchor="middle">${FINDING[k]}</text>`; g.style.opacity = 0; return g; });

  // ------------------------------------------------------------------------------------------ where the work is, and what is happening
  const SY = 52;
  const stage = el('g', { class: 'rp-stage' }, svg, `<text class="c" x="0" y="${SY}">Spatial concept</text><path class="ar-l"/><path class="ar-h"/><text class="p" x="244" y="${SY}">Planting design</text>`);
  // the arrow stands between the two names, the same distance from each, whatever the font measures
  const layStage = () => { const w = stage.querySelector('.c').getComputedTextLength() || 150, x0 = w + 16, x1 = x0 + 62, a = arrow(x0, SY - 7, x1, SY - 7, true, 9, 3.3);
    stage.querySelector('.ar-l').setAttribute('d', a.shaft); stage.querySelector('.ar-h').setAttribute('d', a.heads); stage.querySelector('.p').setAttribute('x', r1(x1 + 16)); };
  layStage(); document.fonts?.ready?.then(layStage);
  // the record of the revisions: each finding and what it changed, kept on the board once it has happened
  const PB = OY + wid * S, RY = PB + 126, CY = PB + 214, CW = W / 3;
  const record = [1, 2, 3].map((k) => { const g = el('g', { class: 'rp-rec', transform: `translate(${r1((k - 1) * CW)} ${r1(RY)})` }, svg);
    g.innerHTML = `<circle class="rp-num" cx="11" cy="-6" r="11"/><text class="rp-numt" x="11" y="-1.2" text-anchor="middle">${k}</text><text class="rp-find" x="32" y="0">${FINDING[k]}</text><text class="rp-chg" x="32" y="27">${CHANGE[k]}</text>`;
    g.style.opacity = 0; return { g, chg: g.querySelector('.rp-chg') }; });
  // the same numbers stand on the plan, where each finding was made
  // each stands just above the bed's edge, over the middle of the place it names
  const pins = [1, 2, 3].map((k) => { const c = rings[k], e = P(c.cx, spanAt(B.R, c.cx)[0]), at = [e[0], e[1] - 22], g = el('g', { class: 'rp-pin', transform: `translate(${r1(at[0])} ${r1(at[1])})` }, svg);
    g.innerHTML = `<circle class="rp-num" r="11"/><text class="rp-numt" y="4.8" text-anchor="middle">${k}</text>`; g.style.opacity = 0; return g; });
  const says = SAY.map((t) => { const n = el('text', { class: 'rp-cap', x: 0, y: r1(CY) }, svg, t); n.style.opacity = 0; return n; });
  const words = [...says[3].querySelectorAll('.w')]; let wordNow = -2, stageNow = '', recNow = -2;

  // ------------------------------------------------------------------------------------------ render(t)
  const phase = (k, t) => { const [s, L] = PASS[k], u = (t - s) / L, T = []; let acc = 0, now = -1; for (let j = 0; j < 4; j++) { T.push(clamp((u - acc) / SHARE[j])); if (u >= acc && u < acc + SHARE[j]) now = j; acc += SHARE[j]; } return { T, now, u }; };
  const gone0 = (k) => REV[k][0] + REV[k][1] * .55;   // when the plants under a revised line are let go
  const op = (n, v, memo) => { const s = v.toFixed(2); if (memo.v !== s) { memo.v = s; n.style.opacity = s; } };
  const memo = { fill: {}, line: {}, word: {}, plants: {}, c: cLayers.map(() => ({})), n: notes.map(() => ({})), s: says.map(() => ({})), rec: [{}, {}, {}], chg: [{}, {}, {}], pin: [{}, {}, {}] };
  function render(t) {
    // the concept: which sketch is on the bed; it comes forward while it is being revised and steps back while the planting is worked
    const cw = [1, 0, 0, 0]; let rev = 0, k0 = 0;
    for (let k = 1; k < 4; k++) { const [s, L] = REV[k], x = ease((t - s - L * .2) / (L * .5)); if (x > 0) { cw[k] = x; cw[k - 1] = 1 - x; for (let j = 0; j < k - 1; j++) cw[j] = 0; } rev = Math.max(rev, ease((t - s) / 420) * (1 - ease((t - PASS[k][0] + 80) / 480))); if (t > FIND[k][0]) k0 = k; }
    const draw0 = ease(t / 1300), fwd = Math.max(1 - ease((t - PASS[0][0]) / 1100), rev), fin = ease((t - END[5] - 200) / 900);
    cLayers.forEach((L, v) => { const o = (v === 0 ? Math.min(cw[0], draw0) : cw[v]).toFixed(2); if (memo.c[v].v !== o) { memo.c[v].v = o; L.forEach((g) => { g.style.opacity = o; }); } });
    op(gFill, (.42 + .58 * fwd) * (1 - .35 * fin), memo.fill); op(gLine, (.6 + .4 * fwd) * (1 - .3 * fin), memo.line); op(gWord, (.55 + .45 * fwd) * (1 - .45 * fin), memo.word); op(gPlants, 1 - .7 * rev, memo.plants);
    notes.forEach((g, k) => { if (g) op(g, ease((t - FIND[k][0]) / 450) * (1 - ease((t - PASS[k][0]) / 450)), memo.n[k]); });
    // the plants
    const ph = PASS.map((_, k) => phase(k, t)); let live = -1;
    ph.forEach(({ u, now }) => { if (u >= 0 && u < 1) live = now; });
    for (const nd of nodes) { const { p } = nd; let k = -1; for (const q of nd.passes) if (t >= (q === 0 ? PASS[0][0] : gone0(q))) k = q;
      if (k < 0) { for (const id in nd.syms) sym(nd, id, '0', ''); dotSet(nd, '0'); continue; }
      const { T, u } = ph[k], sp = B.spAt(p, k), prev = k > 0 ? B.spAt(p, k - 1) : null;
      if (u >= 1) { for (const id in nd.syms) sym(nd, id, id === sp.id ? '1' : '0', ''); dotSet(nd, '0'); continue; }
      const d = order[k](p) * .62, win = (x) => clamp((x - d) / .38), fi = win(T[0]), se = win(T[1]), ar = ease(win(T[2])), dr = ease(win(T[3]));
      const gone = k > 0 ? clamp((t - gone0(k) - d * REV[k][1] * .3) / 420) : 1, old = (1 - gone * .84) * (1 - fi);
      for (const id in nd.syms) { const isNew = id === sp.id, isOld = prev && id === prev.id, o = Math.max(isNew ? dr : 0, isOld ? old : 0);
        sym(nd, id, o >= .995 ? '1' : o <= .005 ? '0' : o.toFixed(2), isNew && dr > 0 && dr < 1 && !(isOld && old > dr) ? `scale(${(.55 + .45 * dr).toFixed(2)})` : ''); }
      const dO = fi * (1 - dr); dotSet(nd, dO <= .005 ? '0' : dO.toFixed(2), se > 0 ? sp.colour : '#fff', `translate(${Math.round(nd.loose[0] * (1 - ar))} ${Math.round(nd.loose[1] * (1 - ar))})`);
    }
    // the sentence, and which of its three words the drawing is at
    says.forEach((n, i) => { let o = 0; for (const [j, s, e] of SPANS) if (j === i) o = Math.max(o, ease((t - s - 180) / 300) * (1 - ease((t - e) / 200))); op(n, o, memo.s[i]); });
    const w = live < 0 ? -1 : live < 2 ? 0 : live - 1; if (w !== wordNow) { wordNow = w; words.forEach((n, i) => n.classList.toggle('now', i === w)); }
    const at = t > END[5] + 300 ? 'both' : t < PASS[0][0] - 200 || rev > .5 ? 'c' : 'p'; if (at !== stageNow) { stageNow = at; stage.dataset.at = at; }
    // the record: an entry comes with its finding, its change line with the revised concept; the round in hand is in ink
    record.forEach((r, j) => { const k = j + 1; op(r.g, ease((t - FIND[k][0]) / 450), memo.rec[j]); op(r.chg, ease((t - REV[k][0] - REV[k][1] * .35) / 450), memo.chg[j]); op(pins[j], ease((t - FIND[k][0]) / 450), memo.pin[j]); });
    const rc = fin > .5 ? 0 : k0; if (rc !== recNow) { recNow = rc; record.forEach((r, j) => r.g.classList.toggle('past', rc > 0 && j + 1 < rc)); }
  }

  // ------------------------------------------------------------------------------------------ playing
  let now = 0, target = 0, raf = 0, last = 0;
  const frame = () => { raf = 0; if (clock.paused) return; const ts = clock.now(), dt = Math.min(64, ts - last); last = ts; now = Math.min(target, now + dt); render(now); if (now < target) raf = requestAnimationFrame(frame); };
  clock.on('resume', () => { if (now < target && !raf) { last = clock.now(); raf = requestAnimationFrame(frame); } });
  const seek = (t) => { cancelAnimationFrame(raf); raf = 0; now = target = t; render(t); };
  function setStep(i, { instant = false, from = 0 } = {}) {
    if (instant || reduced() || i !== from + 1) return seek(END[i]);
    now = Math.max(now, END[from]); target = END[i]; if (!raf) { last = clock.now(); raf = requestAnimationFrame(frame); }
  }
  // ------------------------------------------------------------------------------------------ the board: four rounds
  // The page stands still (main.js still: true), so the loop is laid out in space instead of time: the same bed after the
  // first proposal and after each of the three revisions, one under the other. Each round shows the concept line it was
  // drawn to; the plants drawn again in that round stand in colour, the rest of the bed is greyed.
  const ROUND = ['Planting proposal', 'Revision 1', 'Revision 2', 'Revision 3'], AT = [END[1], PASS[1][0] + PASS[1][1], PASS[2][0] + PASS[2][1], PASS[3][0] + PASS[3][1]];
  const board = document.createElement('div'); board.className = 'rr';
  AT.forEach((t, k) => { seek(t);
    const c = svg.cloneNode(true); c.setAttribute('class', 'rp rr-bed'); c.setAttribute('viewBox', '14 126 1412 326'); c.setAttribute('aria-hidden', 'true'); c.setAttribute('preserveAspectRatio', 'xMinYMid meet');
    c.querySelectorAll('.rp-stage, .rp-rec, .rp-pin, .rp-cap, .rp-note, .rp-cword').forEach((n) => n.remove());
    if (k) { const g = c.querySelector('.rp-plants').children; nodes.forEach((nd, i) => { if (!PASSES[k].has(nd.p.i)) g[i].classList.add('rr-kept'); }); }
    const row = document.createElement('div'); row.className = 'rr-row';
    row.innerHTML = `<div class="rr-txt"><p class="rr-n"><span class="rr-k">${k}</span>${ROUND[k]}</p>${k ? `<p class="rr-find">${FINDING[k]}</p><p class="rr-chg">${CHANGE[k]}</p>` : '<p class="rr-chg">The planting is drawn to test the spatial concept.</p>'}</div>`;
    row.append(c); board.append(row); });
  board.insertAdjacentHTML('beforeend', `<p class="rr-key"><span class="rr-sw"></span>Plants drawn again in that round<span class="rr-ln"></span>Spatial concept</p><p class="rr-say">${SAY[4]}</p>`);
  root.querySelector('.fig').append(board);
  seek(END[0]);
  // the deck's pace: each step stands until the timeline has reached it, then a breath for the sentence to be read
  const HOLD = [1600, 1300, 1300, 900, 1000, 1500], dwell = END.slice(0, -1).map((e, i) => (i ? e - END[i - 1] : 0) + HOLD[i]);
  return { setStep, seek, render, END, steps: END.length, dwell, tail: END[6] - END[5] + 500, enter() {}, leave() { cancelAnimationFrame(raf); raf = 0; if (now < target) seek(target); } };
}
