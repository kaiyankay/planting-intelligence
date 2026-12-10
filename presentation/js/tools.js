// Narrative · 03A Method Transfer. One comparison matrix, always whole: three tools side by side, the same six questions.
//
//   Nature · Environment and prerequisites · Workflow · Design scope · Core capabilities · Methods to transfer
//
// The research judgement is shown as HIGHLIGHT inside the matrix: the last row names the methods taken as reference; the
// same colour marks the capability each one is drawn from and rings the piece of real material that shows it. There is no fourth column and no screen of
// Planting Intelligence. Land Kit is the main computational reference and carries four methods.
//
// TWO VERSIONS OF THE FIGURES
//   classroom  real material from the vendors' own public pages, cropped and set on the white page. The files live in
//              img/local/tools/, which git ignores: they are shown in the room, never published. See img/local/README.md.
//   public     where those files are absent (the published preview) the three figures REDRAWN for R3 take their place.
//              ?figures=drawn shows this version on a machine that has the files.
// Every statement is taken from the vendor's own public pages (links in the Sources panel). The Design scope row is my
// reading of those pages.
import { glyph, hash, r1, TONE } from './draw.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const LOCAL = 'img/local/tools/';
// natural sizes of the local files, needed to place a crop without waiting for the image
const SIZE = { 'vw_area.png': [582, 282], 'vw_area2.png': [599, 198], 'vw_massing.png': [479, 228], 'vw_data.png': [349, 205],
  'lk_workflow.png': [2500, 1528], 'lk_sun.png': [750, 802], 'lk_pattern.png': [750, 734],
  'pp_plan.webp': [1024, 640], 'pp_plants.webp': [1024, 640], 'pp_garden.png': [1024, 640], 'pp_painting.webp': [1024, 640] };
// THE FIGURE OF EACH TOOL: one main picture and two details, in the same three cells for all three tools.
// a crop: file, [x0, y0, x1, y1] in the file's pixels, the cell it stands in, then m = the method (index into take) this
// piece of material is evidence for; it is ringed when that tool is highlighted. 'night' turns a dark screen to paper,
// 'soft' quietens a false-colour analysis render. An optional [x0, y0, x1, y1] after the tone is a corner of the crop left
// out (clipped to the white page), where a neighbouring figure of the same help page runs into it.
// (The Land Kit screenshot holds a filled-in key field between y 380 and 760 of its panel. No crop may touch that band.)
const A = 1.95, CELL = { main: [0, 0, 60, 100], d1: [63, 0, 37, 47.5], d2: [63, 52.5, 37, 47.5], d2a: [63, 52.5, 37, 23.5], d2b: [63, 78, 37, 22] };
// WHAT EACH ROW HOLDS
//   type, need, scope   short: the basic facts
//   flow                the tool's own steps, each with what happens in it
//   can                 what the tool does, as its own pages state it; [text, m] ties a capability to the method drawn from it
//   take                the method taken as reference, as a name only: the capability above it is its evidence, so the
//                       two rows do not say the same thing twice
const TOOLS = [
  { id: 'vw', name: 'Vectorworks Landmark', real: 'Vectorworks 2026 help', src: 'Redrawn from the Vectorworks 2026 help',
    type: 'Desktop CAD and BIM software for landscape architecture.',
    need: 'A workstation, a paid licence and CAD training.',
    flow: [['Plant styles', 'from the office or a plant catalog'], ['Site model', 'the terrain'], ['Landscape areas', 'areas that hold a plant mix'], ['Plant tool', 'places the plants'], ['Tags and schedules', 'read from the drawing']],
    scope: 'The whole landscape project. The designer decides the planting; the software draws, counts and reports.',
    can: [['A plant object: 2D symbol, 3D form, botanical data', 0], ['A landscape area: a mix by rate and percentage', 1], ['Placement: single plants, arrays, edges, hedgerows'], ['Tags, schedules and water budget reports']],
    take: ['Plant as a data object', 'Mix as percentage and density'],
    // as the help shows it: plant symbols in plan and in 3D; a landscape area tagged with its mix, and the same area in 3D
    crops: [['vw_area.png', [140, 0, 470, 282], 'main', 0], ['vw_area2.png', [0, 0, 345, 198], 'd1', 1, '', [296, 58, 345, 198]], ['vw_area2.png', [300, 58, 599, 198], 'd2', 1]] },
  { id: 'lk', name: 'Land Kit', real: 'landkit.design', src: 'Redrawn from landkit.design',
    type: 'Parametric landscape toolkit: a Grasshopper plug-in for Rhino.',
    need: 'Rhino and a Land Kit licence. The packaged workflows need no scripting.',
    flow: [['Environment', 'topography and planting areas'], ['Analysis layers', 'conditions computed across the site'], ['Plant list', 'from a file, or from a prompt (beta)'], ['Niche rules', 'each plant tied to its conditions'], ['Constrained layout', 'placed, then baked to a plan']],
    scope: 'Planting, from site analysis to a baked plan. The designer sets the rules; the tool places every plant.',
    can: [['Planting Workflow: components packaged as a mini app', 0], ['Environment layers: sun exposure, soil moisture, pH', 1], ['Niche constraints keep each plant in its conditions', 1], ['Per plant: weight, spacing, packing ratio, buffer', 2], ['Fill areas or patterns, plant rows, pack plants', 3], ['Schedules and a bloom calendar']],
    take: ['Preset workflows', 'Environmental constraints', 'Plant parameters', 'Placement methods'],
    // as Rhino shows it, on its own dark viewport: the baked plan with its species count; the Planting Workflow panel and
    // its plant filter (the panel's key field, between them, is never shown)
    crops: [['lk_workflow.png', [150, 60, 1820, 1487], 'main', 3], ['lk_workflow.png', [1944, 30, 2484, 195], 'd1', 0], ['lk_workflow.png', [1944, 945, 2484, 1300], 'd2', 2]] },
  { id: 'pp', name: 'Pollinator Pathmaker', real: 'pollinator.art, an artwork by Alexandra Daisy Ginsberg', src: 'Redrawn from pollinator.art, an artwork by Alexandra Daisy Ginsberg',
    type: 'An artwork by Alexandra Daisy Ginsberg: an online tool that designs a garden for pollinators.',
    need: 'A web browser. Free up to 15 × 15 m.',
    flow: [['Your garden', 'location and plot size'], ['Soil', 'the plot’s soil'], ['Light', 'the plot’s light'], ['Empathy', 'three sliders'], ['Planting instructions', 'a 3D view and a planting plan']],
    scope: 'One garden plot. The gardener gives the conditions; the algorithm chooses and arranges every plant.',
    can: [['Plants for the most pollinator species possible', 0], ['Flower shapes matched to pollinator mouthparts', 0], ['Flowering staggered through the seasons', 1], ['Seedheads kept through winter', 1], ['Sliders: plant species, pattern, flight paths'], ['Regional plant palettes']],
    take: ['Explicit ecological objective', 'Diversity through the year'],
    // as the artwork shows it: the painted garden it grows, its planting plan, its plant paintings
    crops: [['pp_garden.png', [140, 0, 889, 640], 'main', 1], ['pp_plan.webp', [0, 0, 1024, 640], 'd1', 0], ['pp_plants.webp', [0, 15, 1024, 625], 'd2']] },
];

// each crop is fitted whole into its cell, flush left and centred in height
// a bottom-right corner left out of the picture, in the file's pixels; the white of the crop shows through
const clip = ([a, b], nw, nh) => { const X = r1(a / nw * 100), Y = r1(b / nh * 100); return `;clip-path:polygon(0 0,100% 0,100% ${Y}%,${X}% ${Y}%,${X}% 100%,0 100%)`; };
function collage(t) {
  return `<div class="tb-real">${t.crops.map(([f, [x0, y0, x1, y1], cell, m, tone, cut]) => {
    const [L, T, CW, CH] = CELL[cell], [nw, nh] = SIZE[f], w = x1 - x0, h = y1 - y0, a = w / h, Wd = a >= CW / CH * A ? CW : CH * a / A, top = T + (CH - Wd * A / a) / 2;
    return `<span class="tb-crop${tone ? ' ' + tone : ''}"${m != null ? ` data-m="${m}"` : ''} style="left:${L}%;top:${r1(top)}%;width:${r1(Wd)}%;aspect-ratio:${w}/${h}"><img src="${LOCAL}${f}" alt="" draggable="false" style="width:${r1(nw / w * 100)}%;left:${r1(-x0 / w * 100)}%;top:${r1(-y0 / h * 100)}%${cut ? clip(cut, nw, nh) : ''}"></span>`;
  }).join('')}</div>`;
}

// ------------------------------------------------------------------------------------------------ the three redrawn figures
const VB = [440, 236];
const sv = (body) => `<svg viewBox="0 0 ${VB[0]} ${VB[1]}" role="img" preserveAspectRatio="xMinYMid meet">${body}</svg>`;
const hl = (x, y, w, h) => `<rect class="t-hl" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`;

function figVW() {   // a landscape area with its plant symbols and percentage tag, a plant style, a schedule
  const bed = 'M24 132C22 86 58 52 108 50C150 48 170 76 206 72C246 68 262 96 258 132C254 176 214 204 164 200C128 197 112 214 78 208C44 202 26 170 24 132Z';
  const pts = []; for (let j = 0; j < 9; j++) for (let i = 0; i < 12; i++) pts.push([30 + i * 20 + (j % 2) * 10 + (hash(i * 3.1 + j) - .5) * 9, 56 + j * 17.5 + (hash(i * 7.7 + j * 2.3) - .5) * 8, i + j * 12]);
  let sym = `<clipPath id="vw-bed"><path d="${bed}"/></clipPath><path class="t-bed" d="${bed}"/><g clip-path="url(#vw-bed)">`;
  const inDrift = (x, y) => Math.abs((y - 60) - (x - 20) * .52 - 18 * Math.sin(x * .03)) < 26;
  pts.forEach(([x, y, i]) => { const d = inDrift(x, y), h = hash(i * 1.37); if (!d && h < .12) return; sym += d ? glyph({ f: 'Perennial', c: h < .5 ? TONE.Pink : TONE.Violet }, r1(x), r1(y), 21, 21, i, true) : glyph({ f: 'Grass', c: h < .55 ? TONE.Grass : TONE.Grass2 }, r1(x), r1(y), 20, 20, i, true); });
  sym += '</g>'; [[70, 92], [112, 172], [214, 112]].forEach(([x, y], i) => { sym += `<circle class="t-under" cx="${x}" cy="${y}" r="25"/>` + glyph({ f: 'Shrub', c: TONE.Shrub }, x, y, 50, 50, i + 3, true); });
  const X = 290;
  const style = `<g data-h>${hl(X, 8, 146, 52)}<rect class="t-box" x="${X}" y="8" width="146" height="52" rx="2"/><text class="t-b" x="${X + 10}" y="29">Plant style</text><text class="t-q" x="${X + 10}" y="48">2D, 3D, data</text>${glyph({ f: 'Shrub', c: TONE.Shrub }, X + 122, 34, 32, 32, 1, true)}</g>`;
  const tag = `<g data-h><path class="t-line" d="M172 126L${X - 8} 100h8"/><circle class="t-dot" cx="172" cy="126" r="2.4"/>${hl(X, 70, 146, 78)}<rect class="t-box" x="${X}" y="70" width="146" height="78" rx="2"/><text class="t-b" x="${X + 10}" y="90">Landscape area</text><text x="${X + 10}" y="108">50 % grass</text><text x="${X + 10}" y="124">30 % perennial</text><text x="${X + 10}" y="140">20 % shrub</text></g>`;
  const rows = [['58', 'Grass'], ['34', 'Perennial'], ['3', 'Shrub']];
  const sched = `<g><text class="t-b" x="${X}" y="174">Plant schedule</text><path class="t-rule" d="M${X} 181h146"/>${rows.map(([n, p], i) => `<text class="t-num" x="${X + 22}" y="${197 + i * 15.5}" text-anchor="end">${n}</text><text x="${X + 32}" y="${197 + i * 15.5}">${p}</text>`).join('')}</g>`;
  return sv(sym + style + tag + sched);
}

function figLK() {   // an environment layer under the bed, plants laid out by pattern inside their niches, the workflow panel
  const bed = 'M20 60C70 34 150 30 212 46C252 56 268 92 262 132C256 178 208 210 142 208C84 206 30 186 18 140C12 112 8 80 20 60Z';
  const sun = (x, y) => Math.max(0, Math.min(1, 0.5 + 0.55 * Math.sin(x * 0.021 + 0.6) * Math.cos(y * 0.027 - 0.4) + (x - 140) * 0.0016));
  let cells = '', dots = '';
  for (let y = 28; y < 216; y += 12) for (let x = 8; x < 272; x += 12) { const s = sun(x + 6, y + 6); cells += `<rect x="${x}" y="${y}" width="11.4" height="11.4" fill="${s > .66 ? '#f3e6b4' : s > .4 ? '#e9ecd2' : '#cfdae2'}"/>`; }
  for (let j = 0, y = 34; y < 212; y += 10.4, j++) for (let x = 14 + (j % 2) * 6; x < 268; x += 12) { const s = sun(x, y), h = hash(x * 1.7 + y * 3.3); if (h < 0.16) continue; const c = s > .66 ? (h < .6 ? '#d9b45a' : '#c58fa6') : s > .4 ? (h < .55 ? '#9db384' : '#a89ab9') : (h < .6 ? '#6f8f84' : '#8aa0b8'); dots += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${s > .66 ? 3.4 : 3}" fill="${c}"/>`; }
  const plan = `<clipPath id="lk-bed"><path d="${bed}"/></clipPath><g clip-path="url(#lk-bed)">${cells}${dots}</g><path class="t-edge" d="${bed}"/><g data-h><path class="t-hl-line" d="${bed}"/></g><circle class="t-tree" cx="92" cy="112" r="30"/><circle class="t-tree" cx="196" cy="150" r="24"/><path class="t-line" d="M92 107v10M87 112h10M196 145v10M191 150h10"/>`;
  const X = 286, Wd = 150, row = (y, a, b) => `<text class="t-q" x="${X + 10}" y="${y}">${a}</text><text x="${X + Wd - 10}" y="${y}" text-anchor="end">${b}</text>`;
  const panel = `<rect class="t-box" x="${X}" y="8" width="${Wd}" height="222" rx="2"/>
    <g data-h>${hl(X + 3, 11, Wd - 6, 50)}<text class="t-b" x="${X + 10}" y="29">Planting Workflow</text><text class="t-tab on" x="${X + 10}" y="50">Plants</text><text class="t-tab" x="${X + 54}" y="50">Rules</text><text class="t-tab" x="${X + 92}" y="50">Layout</text></g><path class="t-rule" d="M${X} 63h${Wd}"/>
    <g data-h>${hl(X + 3, 66, Wd - 6, 62)}<text class="t-b" x="${X + 10}" y="84">Niche</text>${row(103, 'Sun exposure', '')}<path class="t-slide" d="M${X + 10} 116h${Wd - 20}"/><path class="t-range" d="M${X + 46} 116h62"/><circle class="t-knob" cx="${X + 46}" cy="116" r="4.5"/><circle class="t-knob" cx="${X + 108}" cy="116" r="4.5"/></g><path class="t-rule" d="M${X} 131h${Wd}"/>
    <g data-h>${hl(X + 3, 134, Wd - 6, 93)}<text class="t-b" x="${X + 10}" y="152">Layout</text>${row(170, 'Pattern', 'Hex grid')}${row(186, 'Pack plants', 'On')}${row(202, 'Spacing', 'By plant')}${row(218, 'Weights', '3 : 2 : 1')}</g>`;
  return sv(plan + panel);
}

function figPP() {   // the pixel planting plan, the three sliders, and the same planting through the year
  const tones = ['#c57aa0', '#a48fc4', '#e2c765', '#dc9d62', '#f4eee2', '#e3b1c4']; let px = '';
  for (let j = 0; j < 14; j++) for (let i = 0; i < 16; i++) { const a = Math.floor(hash(Math.floor(i / 2.4) * 7.3 + Math.floor(j / 2.2) * 13.1 + 1) * 6), b = Math.floor(hash(i * 5.1 + j * 9.7) * 6), t = hash(i * 3.3 + j * 1.9) < 0.72 ? a : b, x = 10 + i * 15.4, y = 10 + j * 15.4;
    px += `<rect x="${r1(x)}" y="${r1(y)}" width="14.7" height="14.7" fill="${tones[t]}"/>${hash(i * 11 + j * 17) < 0.6 ? `<circle cx="${r1(x + 7.4)}" cy="${r1(y + 7.4)}" r="2.1" fill="${t === 4 ? '#b9c7a2' : '#fff'}" fill-opacity=".9"/>` : ''}`; }
  const X = 276, Wd = 156, sl = (y, name, a, b, k) => `<text class="t-b" x="${X}" y="${y}">${name}</text><path class="t-slide" d="M${X} ${y + 12}h${Wd}"/><circle class="t-knob y" cx="${X + Wd * k}" cy="${y + 12}" r="5.5"/><text class="t-q" x="${X}" y="${y + 28}">${a}</text><text class="t-q" x="${X + Wd}" y="${y + 28}" text-anchor="end">${b}</text>`;
  const sliders = sl(19, 'Plant species', 'Less', 'More', .72) + sl(68, 'Pattern', 'Bold', 'Intricate', .4) + sl(117, 'Flight paths', 'Paths', 'Patches', .58);
  const seasons = [['Spring', ['#b9c99a', '#d9cf8a', '#c9b7d6']], ['Summer', ['#c57aa0', '#a48fc4', '#dc9d62']], ['Autumn', ['#b79ccb', '#c9a36a', '#a78a8f']], ['Winter', ['#b7a58c', '#c2b49c', '#a9997f']]];
  let yr = ''; seasons.forEach(([name, c], i) => { const x = X + 20 + i * 38.6; for (let k = 0; k < 3; k++) yr += glyph({ f: 'Perennial', c: c[k], h: 0.6 + k * 0.25 }, x - 10 + k * 10, 212, 14, (i === 3 ? 16 : 22) + k * (i === 0 ? 4 : 8), i * 5 + k); if (i % 3 === 0) yr += `<text class="t-q" x="${i ? X + Wd : X}" y="229" text-anchor="${i ? 'end' : 'start'}">${name}</text>`; });
  return sv(`<g>${px}</g>${sliders}<g data-h>${hl(X - 6, 164, Wd + 12, 70)}${yr}<path class="t-rule" d="M${X} 213h${Wd}"/></g>`);
}
const FIG = { vw: figVW, lk: figLK, pp: figPP };

export function mountTools(root) {
  const row = (label, f, cls = '') => `<div class="tb-row ${cls}" role="row"><div class="tb-l" role="rowheader">${label}</div>${TOOLS.map((t) => `<div class="tb-c" role="cell" data-tool="${t.id}">${f(t)}</div>`).join('')}</div>`;
  const can = (a) => `<ul class="tb-can">${a.map(([c, m]) => `<li${m != null ? ` data-m="${m}"` : ''}>${esc(c)}</li>`).join('')}</ul>`;
  const take = (a) => `<ul class="tb-take">${a.map((c, i) => `<li data-m="${i}" style="--i:${i}"><mark>${esc(c)}</mark></li>`).join('')}</ul>`;
  root.innerHTML = `<div class="head"><h1>Method Transfer</h1></div>
    <div class="fig tb" role="table" aria-label="Vectorworks Landmark, Land Kit and Pollinator Pathmaker compared on nature, environment and prerequisites, workflow, design scope, core capabilities and the methods taken as reference">
      ${row('', (t) => `<button type="button" class="tb-name" data-tool="${t.id}" aria-pressed="false">${t.name}</button><p class="tb-what">${esc(t.type)}</p>`, 'tb-head')}
      ${row('', (t) => `<figure class="tb-fig">${collage(t)}<div class="tb-drawn">${FIG[t.id]()}</div><figcaption><span class="tb-real-cap">${t.real}</span><span class="tb-drawn-cap">${t.src}</span></figcaption></figure>`, 'tb-figs')}
      ${row('Nature', (t) => esc(t.type), 'tb-fact tb-nat')}
      ${row('Environment and prerequisites', (t) => esc(t.need), 'tb-fact tb-env')}
      ${row('Workflow', (t) => `<ol class="tb-steps">${t.flow.map(([s, g]) => `<li><b>${s}</b> ${esc(g)}</li>`).join('')}</ol>`)}
      ${row('Design scope', (t) => esc(t.scope), 'tb-fact')}
      ${row('Core capabilities', (t) => can(t.can), 'tb-core')}
      ${row('Methods to transfer', (t) => take(t.take), 'tb-last')}
    </div>`;
  // the public version: no local material, or asked for by ?figures=drawn
  const drawn = () => { root.dataset.figs = 'drawn'; };
  if (new URLSearchParams(location.search).get('figures') === 'drawn') drawn();
  else root.querySelectorAll('.tb-real img').forEach((im) => im.addEventListener('error', drawn, { once: true }));

  const names = [...root.querySelectorAll('.tb-name')], ORDER = ['', 'vw', 'lk', 'pp', 'all'];
  const show = (h) => { root.dataset.hl = h; names.forEach((b) => b.setAttribute('aria-pressed', String(h === b.dataset.tool))); };
  // after a click with the mouse the button lets go of the focus, so the arrow keys keep turning the page during a talk
  names.forEach((b) => b.addEventListener('click', (e) => { show(root.dataset.hl === b.dataset.tool ? 'all' : b.dataset.tool); mine.onHand?.(); if (e.detail) b.blur(); }));
  const mine = { onHand: null, setStep(i) { show(ORDER[i] ?? 'all'); }, leave() {} };
  show('');
  return mine;
}
