// Narrative · the words of each chapter (Kay's, 2026-12-12, verbatim) and the ways they are set.
//
//   head(id, kind)   the chapter's number, name and title. Where it stands differs from chapter to chapter (kind is a
//                    class the page's CSS places): there is no header band shared by every page.
//   beats(id)        the paragraph, one sentence at a time, on a reel that travels with the scroll through a window of the
//                    page while the drawing holds still beside it (deck.js moves the reel). Each sentence names the steps
//                    of the page it belongs to (data-lit, written like data-show): it crosses the middle of the window as
//                    those steps play, and is in ink while they do.
//   para(id)         the same paragraph set still, for a page that reads it whole.
// In the sentences, <b> marks a term the drawing shows: set in the Tool's green, or warm (class w) for the designer's work.
const CH = {
  workflow: { n: '01', k: 'Workflow', t: 'Understanding the Planting Design Workflow', p: [
    ['In landscape design, <b>spatial design</b> and <b>planting design</b> are closely connected.', '0'],
    ['The process often begins with defining planting zones and their intended functions, followed by exploring plant selection and composition.', '1'],
    ['As the planting design develops, designers may adjust the spatial layout, refine zone boundaries, or reconsider their original intentions.', '2-3'],
    ['Through this iterative process, the design gradually develops into a <b>detailed planting plan</b>, with individual plants placed and quantified.', '4'] ] },
  review: { n: '02', k: 'Design Challenge', t: 'Rethinking the Iterative Process', p: [
    ['Iteration is an essential part of planting design, but not every task within this process needs to be <b class="w">repeated manually</b>.', '0'],
    ['As the design changes, designers often spend time <b class="w">revisiting plant information, checking site suitability, and reviewing planting relationships</b>.', '1-4'],
    ['By making this knowledge more accessible throughout the design process, designers can spend less time on repetitive tasks and more time <b>exploring possibilities and making design decisions</b>.', '5'] ] },
  tools: { n: '03', k: 'Design Methods', t: 'Learning from Existing Tools', p: [
    ['Existing planting design tools offer different ways of working with plants, from organizing plant information and defining planting mixes to generating layouts based on environmental conditions and ecological objectives.', '0-3'],
    ['By studying these approaches, Planting Intelligence identifies design methods that can be brought together within a more flexible planting design workflow.', '4'] ] },
  knowledge: { n: '04', k: 'Plant Knowledge', t: 'Connecting Knowledge to Design', p: [
    ['Planting decisions draw on more than plant attributes.', '0'],
    ['Design literature, planting precedents, ecological research, local guidelines and designers’ own experience all contribute different kinds of knowledge.', '0'],
    ['<b>Bringing these sources together</b> makes them more useful throughout the design process.', '1-'] ] },
  llm: { n: '05', k: 'LLM Integration', t: 'Integrating Large Language Models' },
  demo: { n: '06', k: 'Design Application', t: 'Planting Intelligence in Practice', p: [
    ['Planting Intelligence brings together <b>computational design methods, planting knowledge and natural language interaction</b> within a single design environment.', '0'],
    ['Using UBC Main Mall as a design exploration, this demonstration presents the workflow from site analysis and planting composition to detailed planting layouts and design review.', '0'] ] },
  // lede: Kay's sentence for the page itself (2026-12-12); p closes the site at its foot
  conclusion: { n: '07', k: 'Conclusion', t: 'Returning to the Design Workflow',
    lede: 'Planting Intelligence brings planting proposals back into the <b>existing design workflow</b>, where <b class="w">designers can review, refine and develop them</b> into <b>detailed planting plans</b>.', p: [
    ['Planting Intelligence is designed to work within the existing landscape design workflow.', '0'],
    ['Designers can review, modify and refine planting proposals before exporting the results to their preferred design software for further development and documentation.', '1-5'],
    ['Throughout the process, <b>AI supports design exploration and decision making</b>, while <b class="w">designers remain in control of the design</b>.', '6'] ] },
};
export const chapterOf = (id) => CH[id];
const plain = (s) => s.replace(/<[^>]+>/g, '');

export function head(id, kind = 'col') {
  const c = CH[id];
  return `<header class="ch ${kind}"><p class="ch-id"><span class="ch-n">${c.n}</span><span class="ch-k">/ ${c.k}</span></p><h1>${c.t}</h1></header>`;
}
// the first and last step a sentence belongs to ("1-" runs to the end of the page)
const span = (at) => { const m = String(at).match(/^(\d+)(-)?(\d+)?/); if (!m) return [0, 0]; return [+m[1], m[3] !== undefined ? +m[3] : m[2] ? 99 : +m[1]]; };
export function beats(id) {
  const c = CH[id];
  return `<div class="beats"><p class="sr">${plain(c.p.map(([s]) => s).join(' '))}</p><div class="reel" aria-hidden="true">${c.p.map(([s, at], k) => `<p class="beat${k ? '' : ' lead'}" data-lit="${at}" data-a="${span(at)[0]}" data-b="${span(at)[1]}">${s}</p>`).join('')}</div></div>`;
}
export function para(id, cls = '') {
  const c = CH[id];
  return `<p class="ch-p ${cls}">${c.p.map(([s, at]) => `<span data-lit="${at}">${s}</span>`).join(' ')}</p>`;
}
