// Phase 02.2 · what the command bar offers for the thing in focus. A deterministic registry: no model is asked.
//
// From the target (context.js) and the tools that really exist in the step (assistant.js) it returns
//
//   question      one guiding question
//   suggestions   up to three starts of a sentence. Clicking one only fills the editable draft; it never sends and never edits.
//                 A suggestion is offered only when every tool it would need is in the registry for this step.
//   manual        what can be done by hand right now for the same target (always works, with or without AI)
//
// "I don't know" is an action, not a draft: it lets go of the field and leaves the value unknown. Nothing is written.
import { fieldById } from './context.js';

// per soil input: the question, and the two ways of knowing it (described, measured)
const SOIL_GUIDE = {
  soilMoisture: { q: 'How wet is the ground here, and does it change through the year?', a: ['Describe seasonal moisture', (w) => `Soil moisture on ${w}: in summer it is …, in winter it is …. I know this from …`], b: ['Note what you observed', (w) => `Soil moisture on ${w} is … (dry, moist or wet), observed on … after …`] },
  soilPH: { q: 'Has the pH been measured here?', a: ['Enter measured pH', (w) => `pH … on ${w}, measured on … with … at a depth of … cm`], b: ['Describe what suggests it', (w) => `On ${w} the soil is probably … because …`] },
  'soilCharacteristics.texture': { q: 'What is the soil like in the hand: sandy, loamy, clayey?', a: ['Describe the texture', (w) => `Soil texture on ${w}: …, judged by … on …`], b: ['Note a lab result', (w) => `Texture on ${w}: … (lab result of …, sample depth … cm)`] },
  'soilCharacteristics.drainage': { q: 'Does water stand here after rain, and for how long?', a: ['Describe drainage after rain', (w) => `After rain, water on ${w} …; it is gone after …. Seen on …`], b: ['State a drainage class', (w) => `Drainage on ${w} is … (well, moderate or poor), because …`] },
  'soilCharacteristics.effectiveDepthM': { q: 'How deep is the soil before something stops the roots?', a: ['Note a probed depth', (w) => `Soil depth on ${w}: … m, probed on … with …`], b: ['Describe what limits it', (w) => `On ${w} the rooting depth is limited by … at about … m`] },
};
const need = (tools, ...names) => names.every((n) => tools.has(n));

// target: from buildTarget(). caps: { tools: Set of tool names of the step, proposal: bool, beds: number, zones: bool }
export function guidance(ws, target, caps) {
  const tools = caps.tools, where = target.scope.label === 'Whole site' ? 'the whole site' : target.scope.label, out = { question: '', suggestions: [], manual: [], note: null };
  const say = (label, draft, ...needs) => { if (need(tools, ...needs) && out.suggestions.length < 3) out.suggestions.push({ kind: 'draft', label, draft }); };
  // a question to the model: worth offering only when something can answer it (the bar leaves these out while AI is not enabled)
  const ask = (label, draft, ...needs) => { if (need(tools, ...needs) && out.suggestions.length < 3) out.suggestions.push({ kind: 'draft', ask: true, label, draft }); };
  const field = target.refs.find((r) => r.kind === 'field'), bed = target.refs.find((r) => r.kind === 'bed'), zone = target.refs.find((r) => r.kind === 'zone'), cls = target.refs.find((r) => r.kind === 'class');
  if (caps.proposal) { out.question = 'A proposal is shown on the drawing. Apply it, discard it, or say what to change.'; return out; }

  if (target.step === 'site') {
    out.question = target.scope.kind === 'lawns' ? `${target.scope.label} is in focus. Spatial Planning is where conditions and beds are worked on.` : 'Pick a lawn to look at, or open Spatial Planninn.';
    ask('What is known here?', `What is known about ${where}, and what is still unknown?`, 'getContext');
    out.manual.push({ id: 'openSpatial', label: 'Open Spatial Planning' });
    return out;
  }

  if (target.step === 'conditions') {
    if (field) {
      const f = fieldById(ws, field.id);
      if (!f || !f.editable) { out.question = `${field.label} is read from the site model and cannot be edited here.`; return out; }
      const g = SOIL_GUIDE[f.id];
      if (g) { out.question = g.q; say(g.a[0], g.a[1](where), 'proposeConditionRecord'); say(g.b[0], g.b[1](where), 'proposeConditionRecord'); }
      else { out.question = `What do you know about ${f.label.toLowerCase()} here${f.temporalContext ? ` (${f.temporalContext})` : ''}?`; say('Describe what you observed', `${f.label} on ${where}: …, observed on …`, 'proposeConditionRecord'); }
      out.suggestions.push({ kind: 'dismiss', label: 'I don’t know', title: 'Leave it unknown. Nothing is written.' });
      out.manual.push({ id: 'manualField', label: 'Enter by hand', fieldId: f.id });
      return out;
    }
    if (cls) {
      out.question = `${cls.label} groups cells with like conditions. It is not a suitability and not a planting mix.`;
      say('Add what is known here', `In the ${cls.label.toLowerCase()} area of ${where}, …`, 'readClassRegion', 'proposeConditionRecord');
      ask('Why is this area in this class?', `Why are these cells of ${where} in ${cls.label.toLowerCase()}?`, 'readConditions');
      return out;
    }
    out.question = target.scope.kind === 'lawns' ? `What do you know about ${target.scope.label}?` : 'What do you know about this ground?';
    say('Describe what you know', `On ${where}, …. I know this from …`, 'proposeConditionRecord');
    say('Add a condition of your own', `Record a new condition for ${where}: … (for example winter waterlogging: none, occasional, frequent)`, 'defineField');
    out.manual.push({ id: 'manualInput', label: 'Manual input' });
    return out;
  }

  // Zones: the assistant helps with priority and scope here; it does not edit a boundary
  if (caps.zones) {
    const pick = zone || cls;
    out.question = pick ? `${pick.label}: design this scope, or read another class.` : 'Which conditions should lead the planting here? Choose a priority on the left and a scope on the right.';
    ask('Which priority fits my intention?', `For ${where}: which classification should lead the planting (light, habitat, layout or my own conditions), and why?`, 'getContext');
    out.manual.push({ id: 'useScope', label: pick ? 'Design this scope' : bed ? 'Design this bed' : 'Design all beds' });
    return out;
  }

  // beds
  if (zone) {
    const b = ws.beds.find((k) => k.bedId === zone.bedId), name = b ? b.name : 'this bed';
    out.question = `Class ${zone.classId} inside ${name}. Keep the bed as it is, or change it where this class lies?`;
    out.note = null;
    say('Make this zone its own bed', `Cut the class ${zone.classId} part out of ${name} and make it a separate bed`, 'readClassRegion', 'difference', 'createBed');
    say('Remove this zone from the bed', `Remove the class ${zone.classId} part from ${name}`, 'readClassRegion', 'difference');
    out.manual.push({ id: 'editBed', label: 'Edit boundary' });
    return out;
  }
  if (bed) {
    out.question = `What should change about ${bed.label}?`;
    say('Widen this bed', `Widen ${bed.label} by 0.5 m`, 'buffer');
    say('Refine boundary', `Smooth the outline of ${bed.label} and keep it off the path edge by … m`, 'readBed', 'editBed');
    say('Split it in two', `Split ${bed.label} in two across its middle`, 'readBed', 'split');
    out.manual.push({ id: 'editBed', label: 'Edit boundary' }, { id: 'offsetBed', label: 'Offset +0.5 m', distanceM: 0.5 });
    return out;
  }
  if (cls) {
    out.question = `${cls.label} on ${where}. A class describes conditions; whether to plant there is your decision.`;
    say('Create a bed from this class', `Make one bed that follows the class ${cls.classId} area of ${where}`, 'readClassRegion', 'createBed');
    out.manual.push({ id: 'draw', label: 'Draw' });
    return out;
  }
  if (target.scope.kind === 'lawns') {
    out.question = `Where should planting go on ${target.scope.label}?`;
    say('Create an edge planting strip', `Create a planting strip about 2 m wide along one long edge of ${target.scope.label}`, 'readLawn', 'edgeBand');
    say('Keep the center open', `Planting along both long edges of ${target.scope.label}, about 2 m wide, the middle left as lawn`, 'readLawn', 'edgeBand');
    say('Use the whole lawn', `Make all of ${target.scope.label} one bed`, 'wholePiece');
    out.manual.push({ id: 'draw', label: 'Draw' }, { id: 'useWhole', label: 'Use selection' });
    return out;
  }
  out.question = caps.beds ? 'Click a bed or a lawn to work on it, or describe a new bed.' : 'Click a lawn to work on it, or draw a bed with the tools on the left.';
  say('Describe a bed', 'A bed on … (which lawn), about … m², placed …', 'readLawn', 'createBed');
  out.manual.push({ id: 'draw', label: 'Draw' });
  return out;
}
