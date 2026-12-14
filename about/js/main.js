// Narrative · the pages in order. Each scene module mounts its own figure and answers setStep.
//   01 Workflow     spatial design ⇄ planting design → detailed plan: the quality is in the iteration
//   02 Review       every revision starts the review of planting knowledge again: where an AI-assisted tool can help
//   03 Methods      methods transferred from three precedents          04 Knowledge   knowledge transfer
//   05 Model        why a language model, for the Tool and the Method  06 Demo        the Tool on the UBC Main Mall
//   07 Integration  the result in the designer's real workflow, and what comes next
// dwell: how long each step stands before the next one plays (ms); tail: how long the last step takes to settle into the
// final board. pace: how much faster than written the whole page plays. Paces and words can be changed live with the
// Adjust panel (A, on localhost) and are kept in data/adjust.json.
import { createDeck } from './deck.js';
import { mountWorkflow } from './workflow.js';
import { mountReview } from './review.js';
import { mountTools } from './tools.js';
import { mountKnowledge } from './knowledge.js';
import { mountLLM } from './llm.js';
import { mountDemo } from './demo.js';
import { mountConclusion } from './conclusion.js';
import { NOTES } from './notes.js';
import { chapterOf } from './chapter.js';
import { loadAdjust, applyPages, applyText, applyStyle, mountAdjust } from './adjust.js';

const $ = (s) => document.querySelector(s);
const timing = {}, t0 = performance.now(), timed = (k, p) => Promise.resolve(p).then((v) => { timing[k] = Math.round(performance.now() - t0); return v; });
const adjusting = loadAdjust();
const [flow, review, knowledge, llm, demo, end] = await Promise.all([timed('workflow', mountWorkflow($('#workflow'))), timed('review', mountReview($('#review'))), timed('knowledge', mountKnowledge($('#knowledge'))), timed('llm', mountLLM($('#llm'))), timed('demo', mountDemo($('#demo'))), timed('conclusion', mountConclusion($('#conclusion')))]);
const tools = mountTools($('#tools'));

const scenes = [
  { id: 'workflow', pace: 3, stepH: .6, n: '01', label: 'Workflow', title: 'Understanding the Planting Design Workflow', root: $('#workflow'), steps: 5, dwell: flow.dwell, tail: 1500, setStep: flow.setStep, leave: flow.leave },
  { id: 'review', pace: 1.4, stepH: .55, n: '02', label: 'Iteration', title: 'Rethinking the Iterative Process', root: $('#review'), steps: review.steps, dwell: review.dwell, tail: review.tail, setStep: review.setStep },
  { id: 'tools', pace: 4, n: '03', label: 'Design Methods', title: 'Learning from Existing Tools', root: $('#tools'), steps: 5, stepH: .8, onScroll: tools.onScroll, layout: tools.layout, dwell: [2400, 4200, 4800, 4200], tail: 1800, setStep: tools.setStep, leave: tools.leave },
  { id: 'knowledge', pace: 4, n: '04', label: 'Design Knowledge', title: 'Connecting Knowledge to Design', root: $('#knowledge'), steps: 3, dwell: [3000, 4200], tail: knowledge.tail, setStep: knowledge.setStep, leave: knowledge.leave, layout: knowledge.layout },
  { id: 'llm', pace: 4, stepH: .6, n: '05', label: 'LLM Integration', title: 'Integrating Large Language Models', root: $('#llm'), steps: 6, dwell: llm.dwell, tail: 1600, setStep: llm.setStep, enter: llm.enter, replay: llm.replay, leave: llm.leave },
  { id: 'demo', n: '06', label: 'Demonstration', title: 'Planting Intelligence in Practice', root: $('#demo'), steps: 1, setStep: demo.setStep, leave: demo.leave, toggle: demo.toggle },
  { id: 'conclusion', pace: 4, n: '07', label: 'Conclusion', title: 'Returning to the Design Workflow', root: $('#conclusion'), steps: 7, dwell: end.dwell, tail: 1400, setStep: end.setStep, leave: end.leave },
];
scenes.forEach((s) => Object.assign(s, NOTES[s.id] || {}));
// the Adjust panel's saved paces, board text and style (data/adjust.json, or this browser's draft)
const A = await adjusting;
applyPages(A, scenes); applyText(A, scenes); applyStyle(A);
document.documentElement.classList.add('ready');
// the close of the site: 07's words, read whole once its drawing has played, and the way into the Tool
const TOOL = 'https://kaiyankay.github.io/planting-intelligence/';
$('#deck').insertAdjacentHTML('afterend', `<footer class="finale" aria-label="Planting Intelligence"><div class="finale-a">
  <div class="finale-site" role="img" aria-label="The eleven planting beds of the Main Mall example, in plan"></div>
  <div class="finale-b"><div class="finale-l">
  <p class="finale-p reveal">${chapterOf('conclusion').p.map(([t]) => t).join(' ')}</p>
  <p class="finale-cta reveal"><a class="dm-go first" href="${TOOL}" target="_blank" rel="noopener">Open Planting Intelligence<span aria-hidden="true">↗</span></a><a class="dm-go" href="${TOOL}example/" target="_blank" rel="noopener">Explore the Main Mall example<span aria-hidden="true">↗</span></a></p></div>
  <aside class="finale-r reveal" aria-label="About this work">
    <a class="finale-tool" href="${TOOL}example/" target="_blank" rel="noopener" aria-label="The Main Mall design rendered into a photograph of the site in early May, a design visualisation: open the example"><img src="img/mainmall_render.jpg" alt="" loading="lazy" draggable="false"></a>
    <p class="finale-credit"><span class="fc-work">Planting Intelligence</span><span>Kaiyan Huang</span><span>Instructor: Xun Liu</span><span>ARCH 540 Studio</span></p>
  </aside></div></div>
  <div class="finale-foot"><strong>Planting Intelligence</strong><button type="button" data-open="all">Sources</button><a href="${TOOL}" target="_blank" rel="noopener">Tool ↗</a></div></footer>`);
new IntersectionObserver((es, o) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); o.disconnect(); } }), { threshold: .25 }).observe($('.finale'));
// the whole Main Mall as the example finished it: the eleven beds (every part of them) drawn on, then every one of its 4,781 plants planted
// along the Mall (data/mainmall_plan.json, from the final checkpoint). The reader has followed one bed of it.
Promise.all([import('./site.js').then(({ mainMall }) => mainMall()), fetch('data/mainmall_plan.json').then((r) => r.json())]).then(([M, PL]) => {
  const all = M.beds.flatMap((b) => b.ring), n = all.length, mx = all.reduce((a, p) => a + p[0], 0) / n, my = all.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of all) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const ang = -0.5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(ang), sa = Math.sin(ang), T = ([x, y]) => [((x - mx) * ca - (y - my) * sa) * 10, ((x - mx) * sa + (y - my) * ca) * 10];
  const beds = PL.beds.flatMap((b) => b.rings.map((r) => r.map(T))), pts = beds.flat(), x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const f = (v) => Math.round(v * 10) / 10, order = beds.map((R, i) => [Math.min(...R.map((p) => p[0])), i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const vb = `${f(x0 - 8)} ${f(y0 - 8)} ${f(x1 - x0 + 16)} ${f(y1 - y0 + 16)}`, box = $('.finale-site');
  box.style.aspectRatio = `${f(x1 - x0 + 16)} / ${f(y1 - y0 + 16)}`;
  // one path per plant, so 4,781 plants are 25 elements; each plant at its real radius, in the Tool's plan colour, a shade deeper
  const d = PL.species.map(() => []);
  for (const [x, y, s, r] of PL.plants) { const [u, v] = T([x, y]), R = f(Math.max(r, .16) * 10); d[s].push(`M${f(u - R)} ${f(v)}a${R} ${R} 0 1 0 ${f(2 * R)} 0a${R} ${R} 0 1 0 ${f(-2 * R)} 0`); }
  const ink = (c) => `rgb(${c.map((k) => Math.round(k * .86)).join(' ')})`;
  box.innerHTML = `<svg class="fs-beds" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${beds.map((R, i) => `<path style="--i:${order.indexOf(i)}" pathLength="1" d="${R.map((p, j) => `${j ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join('')}Z"/>`).join('')}</svg>`
    + `<svg class="fs-plants" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">${PL.species.map(([, , c], i) => `<path fill="${ink(c)}" d="${d[i].join('')}"/>`).join('')}</svg>`;
});
const deck = createDeck(scenes);
for (const m of [tools, knowledge]) m.onHand = () => deck.hold();
tools.jump = (k) => deck.toStep('tools', k);
timing.all = Math.round(performance.now() - t0); deck.timing = timing;
window.NARRATIVE = deck;
mountAdjust(A, scenes, deck);
