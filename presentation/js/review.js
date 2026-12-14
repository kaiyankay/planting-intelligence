// Narrative · 02 Iterative Review: once the planting is revised, the review of planting knowledge starts again.
//
// One bed (B06), drawn as the planting proposal and its three revisions (the drawings of js/position.js; the plants that
// changed in that round in colour, the rest grey). Under it the same review, once per round, filled question by question
// by hand (warm: the designer's work) and begun again from nothing each time the plants change. Last, the review turns
// green: with the tool the eight answers arrive together, with their sources, and what is left to the designer in each round
// is the decision (the warm mark at the end of every row).
// Illustration on the real bed and its final planting; nothing is timed or counted.
import { mountPosition } from './position.js';
import { head, beats } from './chapter.js';

const ASK = [
  ['Light', '<circle cx="12" cy="12" r="4.2"/><path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.6 5.6l1.7 1.7M16.7 16.7l1.7 1.7M5.6 18.4l1.7-1.7M16.7 7.3l1.7-1.7"/>'],
  ['Moisture', '<path d="M12 3.5c3.4 4.4 5.6 7.6 5.6 10.4a5.6 5.6 0 0 1-11.2 0C6.4 11.1 8.6 7.9 12 3.5z"/>'],
  ['Size', '<path d="M4 20h16M8 20V9M8 9l-2.3 2.4M8 9l2.3 2.4M13 14.5h7M13 14.5l2.2-2M13 14.5l2.2 2M20 14.5l-2.2-2M20 14.5l-2.2 2"/>'],
  ['Flowering', '<rect x="3.5" y="5" width="17" height="15" rx="1.6"/><path d="M3.5 9.5h17M8 3v4M16 3v4M7 14h3M12 14h5"/>'],
  ['Role in mix', '<circle cx="8" cy="9" r="3.2"/><circle cx="16.5" cy="8" r="2.2"/><circle cx="14" cy="16" r="3.6"/><circle cx="6.5" cy="17" r="1.6"/>'],
  ['Spacing', '<circle cx="6" cy="6" r="1.4"/><circle cx="12" cy="6" r="1.4"/><circle cx="18" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="6" cy="18" r="1.4"/><circle cx="12" cy="18" r="1.4"/><circle cx="18" cy="18" r="1.4"/>'],
  ['Local rules', '<path d="M6 3.5h9l3.5 3.5v13.5H6z"/><path d="M15 3.5V7h3.5M9 11.5h6.5M9 15h6.5"/>'],
  ['Wildlife', '<path d="M12 8.5v10M12 9c-2-4-6.8-4.3-7.5-1.6-.7 2.8 3.6 4.8 7.5 3.8M12 9c2-4 6.8-4.3 7.5-1.6.7 2.8-3.6 4.8-7.5 3.8M12 12.5c-2.4.6-5.2 2.8-4.3 4.6.9 1.7 3.3.4 4.3-1.6M12 12.5c2.4.6 5.2 2.8 4.3 4.6-.9 1.7-3.3.4-4.3-1.6"/>'],
];
const ROUNDS = ['Proposal', 'Revision 1', 'Revision 2', 'Revision 3'];
const OK = '<svg class="rv-ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.7 2.7L16.2 9.4"/></svg>';
const AGAIN = '<svg class="rv-again" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.1-5"/><path d="M17.6 3.2l-.6 4-4-.6"/></svg>';

export async function mountReview(root) {
  const scratch = document.createElement('div'); await mountPosition(scratch);
  const beds = [...scratch.querySelectorAll('svg.rr-bed')];
  root.innerHTML = `<div class="rv-top">${head('review', 'corner')}<div class="rv-bed"></div></div><div class="rv-low"><div class="fig rv"><div class="rv-q"></div><div class="rv-rows"></div></div>${beats('review')}</div>`;
  const bedBox = root.querySelector('.rv-bed');
  beds.forEach((b, k) => { b.setAttribute('class', 'rp rr-bed'); b.dataset.r = k; bedBox.append(b); });
  root.querySelector('.rv-q').innerHTML = `<b class="rv-mode"><span class="hand">By hand</span><span class="ai">With the tool</span></b>` + ASK.map(([n], c) => `<span style="--c:${c}">${n}</span>`).join('') + '<b class="rv-dec">Designer decides</b>';
  root.querySelector('.rv-rows').innerHTML = ROUNDS.map((name, k) => `<div class="rv-row" data-r="${k}"><b>${name}</b>${k ? AGAIN : '<i></i>'}<div class="rv-icons"><span class="rv-line"></span>${ASK.map(([, icon], c) => `<svg style="--c:${c}" viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>`).join('')}</div>${OK}</div>`).join('');

  // step 0 the proposal; 1 its review; 2–4 a revision and its review again from nothing; 5 the review assisted
  function setStep(i, { instant = false } = {}) {
    root.classList.toggle('instant', instant);
    const round = Math.min(3, Math.max(0, i - 1));
    root.querySelectorAll('.rv-bed svg').forEach((b) => b.classList.toggle('on', +b.dataset.r === (i === 0 ? 0 : round)));
    root.querySelectorAll('.rv-row').forEach((r) => { const k = +r.dataset.r; r.dataset.state = i >= 1 && k < round ? 'done' : i >= 1 && k === round ? 'now' : 'wait'; });
    root.dataset.assist = i >= 5 ? '1' : '0';
  }
  setStep(0, { instant: true });
  return { setStep, steps: 6, dwell: [1000, 2200, 2200, 2200, 2400], tail: 1600 };
}
