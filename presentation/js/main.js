// Narrative · the pages in order. Each scene module mounts its own figure and answers setStep.
// dwell: how long each step stands before the next one plays (ms); tail: how long the last step takes to settle into the
// final board (page 02 keeps its timeline in js/position.js). pace: how much faster than written the whole page plays,
// timeline, steps, typing and transitions together (2 = twice as fast). The paces below fit pages 01–04 into about
// 50 s of motion, for a talk of one to two minutes before the Demo; the page is complete when its motion stops.
import { createDeck } from './deck.js';
import { mountWorkflow } from './workflow.js';
import { mountPosition } from './position.js';
import { mountTools } from './tools.js';
import { mountKnowledge } from './knowledge.js';
import { mountLLM } from './llm.js';
import { mountDemo } from './demo.js';
import { mountConclusion } from './conclusion.js';
import { NOTES } from './notes.js';

const $ = (s) => document.querySelector(s);
const timing = {}, t0 = performance.now(), timed = (k, p) => Promise.resolve(p).then((v) => { timing[k] = Math.round(performance.now() - t0); return v; });
const [flow, pos, knowledge, llm, demo, end] = await Promise.all([timed('workflow', mountWorkflow($('#workflow'))), timed('position', mountPosition($('#position'))), timed('knowledge', mountKnowledge($('#knowledge'))), timed('llm', mountLLM($('#llm'))), timed('demo', mountDemo($('#demo'))), timed('conclusion', mountConclusion($('#conclusion')))]);
const tools = mountTools($('#tools'));

const scenes = [
  { id: 'workflow', pace: 4, n: '01', label: 'Workflow', title: 'Professional Workflow', root: $('#workflow'), steps: 5, dwell: flow.dwell, tail: 1500, setStep: flow.setStep, leave: flow.leave },
  { id: 'position', still: true, n: '02', label: 'Position', title: 'Research Position', root: $('#position'), steps: pos.steps, dwell: pos.dwell, tail: pos.tail, setStep: pos.setStep, enter: pos.enter, leave: pos.leave },
  { id: 'tools', pace: 4, n: '03', label: 'Method Transfer', title: 'Method Transfer', root: $('#tools'), steps: 5, dwell: [2400, 4200, 4800, 4200], tail: 1800, setStep: tools.setStep, leave: tools.leave },
  { id: 'knowledge', pace: 4, n: '03', label: 'Knowledge Transfer', title: 'Knowledge Transfer', root: $('#knowledge'), steps: 3, dwell: [3000, 4200], tail: knowledge.tail, setStep: knowledge.setStep, leave: knowledge.leave },
  { id: 'llm', pace: 4, n: '04', label: 'Large Language Model', title: 'Large Language Model', root: $('#llm'), steps: 6, dwell: llm.dwell, tail: 1600, setStep: llm.setStep, enter: llm.enter, replay: llm.replay, leave: llm.leave },
  { id: 'demo', n: '', label: 'Demo', title: 'UBC Main Mall', root: $('#demo'), steps: 1, setStep: demo.setStep, leave: demo.leave, toggle: demo.toggle },
  { id: 'conclusion', pace: 4, n: '05', label: 'Integration', title: 'Workflow Integration', root: $('#conclusion'), steps: 7, dwell: end.dwell, tail: 1400, setStep: end.setStep, leave: end.leave },
];
scenes.forEach((s) => Object.assign(s, NOTES[s.id] || {}));
document.documentElement.classList.add('ready');
const deck = createDeck(scenes);
for (const m of [pos, tools, knowledge]) m.onHand = () => deck.hold();
timing.all = Math.round(performance.now() - t0); deck.timing = timing;
window.NARRATIVE = deck;
