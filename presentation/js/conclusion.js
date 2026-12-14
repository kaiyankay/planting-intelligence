// Narrative · 05 Workflow Integration. Bed B06 Mid Wave North again, as the plant axonometric the Designer approved in R2:
// every plant where the design has it (data/mainmall.json).
//
//   Planting design -> Detailed design      the second relation of page 01, written once above the drawings
//
//   HUMAN REVIEW happens ON the plant drawing, with no sheet lifted above it and no leaders:
//     Select    a group is selected: its plants keep their colour, the rest step back, a marquee lies on the ground
//     Modify    four plants of the group are moved; where they stood stays as a dashed mark
//     Verify    the bed's recorded tree-crown zone (real data) is laid under the group to check it against
//     Confirm   the selection is released and the bed is drawn firm
//   The group, the move and the order are an illustration of a review; nobody is claimed to have signed anything.
//
//   DETAILED DESIGN: the same bed as a planting plan in CAD manner, every plant a block, with the legend of its blocks.
//   It is drawn here from the same plant positions. CAD block output is a FUTURE DIRECTION and is labelled so; the Tool
//   does not export blocks today.
import { head, chapterOf } from './chapter.js';
import { el, axo, dPath, r1, glyph, hash } from './draw.js';
import { loadSite, drop, SP, CODE, FORB } from './site.js';

const W = 1440; let H = 742;   // H is set to the drawing's own height once it is laid out
const circle = (x, y, r) => `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0`;
// one plant as a drafting symbol, a different one for each species
function block(id, x, y, r) {
  if (id === SP.S) return circle(x, y, r) + `M${r1(x - .6)} ${r1(y)}h1.2`;
  if (id === SP.O) return circle(x, y, r) + `M${r1(x - r * .7)} ${r1(y + r * .7)}L${r1(x + r * .7)} ${r1(y - r * .7)}`;
  if (id === SP.I) return circle(x, y, r) + `M${r1(x - r)} ${r1(y)}h${r1(2 * r)}M${r1(x)} ${r1(y - r)}v${r1(2 * r)}`;
  if (id === SP.Y) return circle(x, y, r) + circle(x, y, r * .5);
  const n = 9, q = (k) => [x + Math.cos(k / n * 2 * Math.PI) * r, y + Math.sin(k / n * 2 * Math.PI) * r], rr = r * .4; let d = `M${r1(q(0)[0])} ${r1(q(0)[1])}`;
  for (let k = 1; k <= n; k++) d += `A${r1(rr)} ${r1(rr)} 0 0 1 ${r1(q(k)[0])} ${r1(q(k)[1])}`;
  return d + `M${r1(x - 3)} ${r1(y)}h6M${r1(x)} ${r1(y - 3)}v6`;
}

export async function mountConclusion(root) {
  const B = await loadSite(), { R, len, wid, plants, bed, species } = B;
  root.innerHTML = `${head('conclusion', 'line')}<p class="cn-lede">${chapterOf('conclusion').lede}</p><div class="fig"></div>`;
  // the sentence stands in the upper right: its top on the title's top, its left edge on the CAD block column below it
  { const h = root.querySelector('.ch h1'), l = root.querySelector('.cn-lede'), al = () => { const t = root.querySelector('.cb .cn-name'); if (!t) return;
      const S = root.getBoundingClientRect(), f = S.width / (root.offsetWidth || 1); if (!(f > 0)) return;
      l.style.left = `${((t.getBoundingClientRect().left - S.left) / f).toFixed(1)}px`; l.style.top = `${((h.getBoundingClientRect().top - S.top) / f).toFixed(1)}px`; };
    requestAnimationFrame(() => requestAnimationFrame(al)); document.fonts?.ready?.then(al); addEventListener('resize', al); }
  const svg = el('svg', { class: 'cn', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMin meet', role: 'img', 'aria-label': `Bed ${bed.name} as a plant axonometric, reviewed by the designer on the drawing itself: select, modify, verify, confirm. Below it the same bed as a detailed planting plan in CAD manner; CAD block output is a future direction.` }, root.querySelector('.fig'));

  // ---------------------------------------------------------------- the page as page 01 drew it: the stage names on the left, the drawings beside them
  // X0 and the names' column are those of page 01; the review is named once, above the drawing it happens on.
  const X0 = 280, DW = W - X0, SY = 30;
  const VERBS = [];   // the drawing shows the four acts (select, modify, verify, confirm): they are not listed
  const review = el('g', { class: 'cn-review', transform: `translate(${X0} 0)` }, svg, `<text class="cn-hr" x="0" y="${SY}">Designer Review</text>` + VERBS.map((v, i) => `<text class="cn-verb v${i + 1}" y="${SY}">${v}</text>`).join(''));
  const layReview = () => { let x = (review.querySelector('.cn-hr').getComputedTextLength() || 150) + 34; review.querySelectorAll('.cn-verb').forEach((t) => { t.setAttribute('x', r1(x)); x += (t.getComputedTextLength() || 60) + 26; }); };

  // ---------------------------------------------------------------- Detailed design sits at the foot; its size sets what is left for the axonometric
  const Sd = 19.8, PW = len * Sd, PH = wid * Sd, x0 = X0; let yD = 0;

  // ---------------------------------------------------------------- the plant axonometric of R2, set beside its name
  // Kay (2026-12-12): the axonometric and the plan must read as one bed. The axonometric is turned square to the plan
  // (phi 0) and drawn at the plan's own scale, straight above it, so every point of the bed stands over its point in the
  // plan; thin projection lines join the two. No sheet is drawn under the axonometric.
  const P = axo({ phi: 0, elev: 50, S: 21.6, ox: 0, oy: 0 }), m = 0;
  const corners = [[-m, -m], [len + m, -m], [len + m, wid + m], [-m, wid + m]].map(([x, y]) => P(x, y, 0)), xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
  const K = Sd / P.S, SHX = x0;
  // from the top: the review's name, the axonometric, the plan; the drawing is as tall as it needs (the page sets it
  // straight under Kay's sentence)
  const SHY = 100 - Math.min(...ys) * K; yD = SHY + Math.max(...ys) * K + 96; H = yD + PH + 64; svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  const axMid = SHY + ((Math.min(...ys) + Math.max(...ys)) / 2) * K, planMid = yD + PH / 2, axTop = SHY + Math.min(...ys) * K;
  review.setAttribute('transform', `translate(${X0} ${r1(Math.max(0, axTop - 70 - SY))})`);
  const stage = el('g', { class: 'cn-stage' }, svg, `<text class="p" x="0" y="${r1(axMid + 9)}">Planting design</text><text class="d" x="0" y="${r1(planMid + 9)}">Detailed plan</text><path class="ar-l s"/><path class="ar-l h"/>`);
  // the one-way arrow of page 01, on the axis through the middle of the names
  const layStage = () => { const w = stage.querySelector('.p').getComputedTextLength() || 170, a = drop(w / 2, axMid + 36, planMid - 30); stage.querySelector('.ar-l.s').setAttribute('d', a.shaft); stage.querySelector('.ar-l.h').setAttribute('d', a.head); };
  layStage(); layReview(); document.fonts?.ready?.then(() => { layStage(); layReview(); });
  const proj = el('g', { class: 'cn-proj', 'data-show': '5-' }, svg);   // filled once the plan is placed, below
  const ax = el('g', { transform: `translate(${r1(SHX)} ${r1(SHY)}) scale(${K.toFixed(4)})` }, svg);
  const g0 = el('g', { class: 'cn-ground' }, ax);
  el('path', { class: 'cn-bed', d: dPath(R.map(([x, y]) => P(x, y, 0))) }, g0);
  el('path', { class: 'cn-firm', 'data-show': '4-', d: dPath(R.map(([x, y]) => P(x, y, 0))) }, g0);

  // the group under review, and the four of it that the designer moves
  const grp = plants.filter((p) => p.sp.id === SP.P), inGrp = new Set(grp.map((p) => p.i));
  const moved = grp.slice().sort((p, q) => q.x - p.x).slice(0, 4), movedTo = new Map(moved.map((p, k) => [p.i, [p.x + 1.5 + k * .45, Math.max(.9, Math.min(wid - 1.6, p.y + (k % 2 ? .55 : -.4)))]]));
  const draw = (p, x, y) => { const [X, Y] = P(x, y, 0), hM = FORB[p.sp.id];
    if (hM) return glyph({ f: 'Perennial', c: p.sp.colour, h: hM }, X, Y, 9 + hM * 6, hM * 22.5, p.i);
    const h = 11 + hash(p.i) * 5, w = 4 + hash(p.i + 9) * 1.8; return `<path d="M${r1(X)} ${r1(Y)}q${r1(-w * .5)} ${r1(-h * .6)} ${r1(-w)} ${r1(-h * .9)}M${r1(X)} ${r1(Y)}q0 ${r1(-h * .7)} ${r1(w * .15)} ${r1(-h)}M${r1(X)} ${r1(Y)}q${r1(w * .5)} ${r1(-h * .6)} ${r1(w * 1.05)} ${r1(-h * .82)}" stroke="${p.sp.colour === '#bdc49b' ? '#9aa87a' : '#72875a'}"/>`; };
  const base = (x, y, cls) => { const [X, Y] = P(x, y, 0); return `<ellipse class="${cls}" cx="${r1(X)}" cy="${r1(Y)}" rx="4.6" ry="2.1"/>`; };
  const order = plants.slice().sort((p, q) => P.depth(p.x, p.y) - P.depth(q.x, q.y)); let rest = '', sel = '', was = '', now = '', marks = '', ghosts = '', moves = '';
  for (const p of order) { if (!inGrp.has(p.i)) { rest += draw(p, p.x, p.y); continue; }
    const to = movedTo.get(p.i);
    if (!to) { sel += draw(p, p.x, p.y); marks += base(p.x, p.y, 'cn-pick'); continue; }
    was += draw(p, p.x, p.y); now += draw(p, to[0], to[1]); ghosts += base(p.x, p.y, 'cn-ghost'); marks += base(to[0], to[1], 'cn-pick moved');
    const s = P(p.x, p.y, 0), e = P(to[0], to[1], 0); moves += `<path class="cn-move" d="M${r1(s[0])} ${r1(s[1])}L${r1(e[0])} ${r1(e[1])}"/>`; }
  // Verify: the bed's recorded tree-crown zone, laid on the ground under the group
  const crowns = B.zones.filter((z) => z.crown).flatMap((z) => z.rings).sort((p, q) => q.length - p.length), crown = crowns[0];
  if (crown) { const g = el('g', { class: 'cn-zone', 'data-show': '3' }, g0); for (const q of crowns) el('path', { d: dPath(q.map(([x, y]) => P(x, y, 0))) }, g);
    const low = crown.reduce((u, q) => (P(q[0], q[1], 0)[1] > P(u[0], u[1], 0)[1] ? q : u)), t = P(low[0], low[1], 0); el('text', { class: 'cn-zt', x: r1(t[0] + 8), y: r1(t[1] + 15) }, g, 'Recorded tree-crown zone'); }
  // Select: a marquee on the ground around the group
  const gx0 = Math.min(...grp.map((p) => p.x)) - .7, gx1 = Math.max(...grp.map((p) => p.x)) + .7, gy0 = Math.max(-.2, Math.min(...grp.map((p) => p.y)) - .6), gy1 = Math.min(wid + .2, Math.max(...grp.map((p) => p.y)) + .6);
  const marq = dPath([[gx0, gy0], [gx1, gy0], [gx1, gy1], [gx0, gy1]].map(([x, y]) => P(x, y, 0)));
  el('path', { class: 'cn-marq', 'data-show': '1-3', d: marq }, g0);
  // Confirm leaves its trace on the board: the group reviewed, with the four plants where the designer put them
  const tagAt = P(gx1, gy0, 0); el('g', { class: 'cn-done', 'data-show': '4-' }, g0, `<path class="cn-done-line" d="${marq}"/>`);
  el('g', { 'data-show': '1-3' }, g0, marks.replace(/<ellipse class="cn-pick moved"[^>]*>/g, '')); el('g', { 'data-show': '2-3' }, g0, ghosts + moves + (marks.match(/<ellipse class="cn-pick moved"[^>]*>/g) || []).join(''));
  el('g', { class: 'cn-plants cn-rest' }, g0, rest); el('g', { class: 'cn-plants cn-sel' }, g0, sel);
  el('g', { class: 'cn-plants cn-was' }, g0, was); el('g', { class: 'cn-plants cn-now' }, g0, now);

  // ---------------------------------------------------------------- Detailed design: the bed as a planting plan in CAD manner
  const dp = (x, y) => [x0 + x * Sd, yD + y * Sd];
  const g2 = el('g', { class: 'hd', 'data-show': '5-' }, svg), d = el('g', {}, g2);
  // projection lines: from the two tips of the bed and the two sides of the reviewed group, down from the axonometric's
  // ground to the same points in the plan
  { const onAx = (x, y) => { const [X, Y] = P(x, y, 0); return [SHX + X * K, SHY + Y * K]; };
    const tipL = R.reduce((u, q) => (q[0] < u[0] ? q : u)), tipR = R.reduce((u, q) => (q[0] > u[0] ? q : u));
    let a = ''; for (const [x, y] of [tipL, tipR]) { const t = onAx(x, y), b = dp(x, y); a += `M${r1(t[0])} ${r1(t[1] + 6)}V${r1(b[1] - 6)}`; }
    let w = ''; for (const x of [gx0, gx1]) { const t = onAx(x, gy1), b = dp(x, gy0); w += `M${r1(t[0])} ${r1(t[1] + 6)}V${r1(b[1] - 4)}`; }
    proj.innerHTML = `<path class="cn-pl" d="${a}"/><path class="cn-pl w" d="${w}"/>`;
    el('path', { class: 'hd-grp', d: dPath([[gx0, gy0], [gx1, gy0], [gx1, gy1], [gx0, gy1]].map(([x, y]) => dp(x, y))) }, d); }
  let gridX = ''; for (let gx = 0; gx <= len; gx += 5) for (const gy of [0, 5]) { const [X, Y] = dp(gx, gy); gridX += `M${r1(X - 4)} ${r1(Y)}h8M${r1(X)} ${r1(Y - 4)}v8`; }
  el('path', { class: 'hd-grid', d: gridX }, d);
  for (const z of B.zones) for (const q of z.rings) el('path', { class: 'hd-zone', d: dPath(q.map(([x, y]) => dp(x, y))) }, d);
  el('path', { class: 'hd-line', d: dPath(R.map(([x, y]) => dp(x, y))) }, d);
  for (const sp of species) { let b = ''; for (const p of plants) if (p.sp.id === sp.id) { const to = movedTo.get(p.i), [X, Y] = to ? dp(to[0], to[1]) : dp(p.x, p.y); b += block(sp.id, X, Y, sp.r * Sd); } el('path', { class: `hd-blk ${CODE[sp.id].toLowerCase()}`, d: b }, d); }
  // one tag for each species, standing evenly under the plan, pointing at a plant of its kind near the lower edge
  const tags = species.map((sp) => { const list = plants.filter((p) => p.sp.id === sp.id); return { sp, list, mx: list.reduce((q, p) => q + p.x, 0) / list.length }; }).sort((u, v) => u.mx - v.mx);
  // every line goes straight down from its plant; where two tags would touch, the lower end of a line steps aside
  const ty = yD + PH + 26, put = tags.map((t, i) => { const tx = x0 + 70 + i * (PW - 260) / (tags.length - 1), wx = (tx - x0) / Sd, cost = (p) => Math.abs(p.x - wx) * 1.4 - p.y, at = t.list.filter((p) => !movedTo.has(p.i)).sort((p, q) => cost(p) - cost(q))[0], [X, Y] = dp(at.x, at.y); return { t, X, Y, L: X }; }).sort((u, v) => u.X - v.X);
  for (let k = 1; k < put.length; k++) put[k].L = Math.max(put[k].L, put[k - 1].L + 84);
  put.forEach(({ t, X, Y, L }) => { const knee = ty - 34;
    el('path', { class: 'hd-lead', d: L === X ? `M${r1(X)} ${r1(Y)}V${r1(ty - 16)}` : `M${r1(X)} ${r1(Y)}V${r1(knee)}L${r1(L)} ${r1(knee + 10)}V${r1(ty - 16)}` }, d); el('circle', { class: 'hd-pt', cx: r1(X), cy: r1(Y), r: 1.7 }, d);
    el('text', { class: 'hd-t hd-b', x: r1(L), y: r1(ty), 'text-anchor': 'middle' }, d, `${t.list.length} ${CODE[t.sp.id]}`); });
  const sbx = x0 + PW - 5 * Sd, sby = yD + PH + 20; el('g', {}, d, `<path class="hd-thin" d="M${r1(sbx)} ${r1(sby)}h${5 * Sd}M${r1(sbx)} ${r1(sby - 4)}v8M${r1(sbx + 5 * Sd)} ${r1(sby - 4)}v8"/><text class="hd-q" x="${r1(sbx - 8)}" y="${r1(sby + 4)}" text-anchor="end">5 m</text>`);

  // ---------------------------------------------------------------- the legend of its blocks: CAD block output, a future direction
  const g3 = el('g', { class: 'cb', 'data-show': '6-' }, svg), LX = x0 + PW + 48, LW = W - LX, ly = yD - 34, rows = species.slice().sort((u, v) => v.count - u.count), short = (sp) => sp.latin.replace("amplexicaulis 'Firetail'", '‘Firetail’'), RH = 37;
  g3.innerHTML = `<text class="cn-name" x="${LX}" y="${ly - 24}">CAD block output</text><text class="cn-future" x="${LX}" y="${ly}">Future direction</text><path class="hd-rule" d="M${LX} ${ly + 12}h${LW}"/>` +
    rows.map((sp, i) => { const y = ly + 22 + i * RH, q = 30, cx = LX + q / 2, cy = y + q / 2;
      return `<rect class="cb-cell" x="${LX}" y="${y}" width="${q}" height="${q}"/><path class="cb-ins" d="M${cx - 5} ${cy}h10M${cx} ${cy - 5}v10"/><path class="hd-blk cb-blk" d="${block(sp.id, cx, cy, Math.min(11, sp.r * 34))}"/><text class="hd-t hd-b" x="${LX + 46}" y="${cy + 4.5}">${CODE[sp.id]}</text><text class="hd-t hd-latin" x="${LX + 80}" y="${cy + 4.5}">${short(sp)}</text><text class="hd-t hd-num" x="${W}" y="${cy + 4.5}" text-anchor="end">${sp.count}</text>`; }).join('');
  { const [tx, ty] = [SHX + tagAt[0] * K, SHY + tagAt[1] * K];
    el('g', { class: 'cn-done', 'data-show': '4-' }, svg, `<path class="cn-done-lead" d="M${r1(tx)} ${r1(ty)}l14 -22h10"/><svg class="cn-ok" x="${r1(tx + 26)}" y="${r1(ty - 31)}" width="18" height="18" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6.6"/><path d="M5 8.3l2.1 2.1L11.2 6"/></svg><text class="cn-done-t" x="${r1(tx + 50)}" y="${r1(ty - 17)}">Reviewed: ${grp.length} <tspan class="latin">Persicaria</tspan>, ${moved.length} moved</text>`); }
  return { setStep() {}, dwell: [2400, 2600, 2800, 2800, 2600, 4200], leave() {} };
}
