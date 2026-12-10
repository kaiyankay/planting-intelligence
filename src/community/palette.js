// THE PLAN COLOURS OF A PROJECT. A plant keeps the colour and the mark it was first given on a plan of this project, on every
// bed, in Composition, in Overview and on an exported sheet: the legend of one drawing reads on the next.
// The rule that gives a colour is drawing.js: planColours / planMarks (by form and by id; a new plant keeps clear of the ones
// already given). Here they are only kept. They identify a plant on a drawing; they are not its flower colour.
import { planColours, planMarks } from './drawing.js';
import { abbrev } from './plan.js';

// RULE: the version of the colour rule (drawing.js: BAND). Colours kept under an older rule are given again by the present one,
// so every drawing of a project stays in one key; the marks and the short names are kept as they were.
const RULE = 2;
export class PlanPalette {
  // saved: { c: [[plantId, [r, g, b]]], m: [[plantId, mark]] } | null; onChange(saved) is called when a plant is added
  constructor(saved = null, onChange = null) { this.colours = new Map((saved && saved.v === RULE && saved.c) || []); this.marks = new Map((saved && saved.m) || []); this.names = new Map((saved && saved.a) || []); this.onChange = onChange; }
  // THE SHORT NAME of a plant on the plans of this project (Ach, Cor nut): given once, kept, and never shared by two plants,
  // so the legend of one bed reads on the next. list: [{ plantId, latin, common }]
  ensureNames(list) {
    const miss = list.filter((x) => x && x.plantId && !this.names.has(x.plantId)); if (!miss.length) return false; const taken = new Set([...this.names.values()].map((a) => a.a));
    for (const x of miss) { const a = { ...abbrev(x.latin, x.common) }; if (taken.has(a.a)) { const t = (a.b || '').replace(/[^A-Za-z]/g, '').slice(0, 3); let n = t ? `${a.a} ${t}` : a.a, k = 2; while (taken.has(n)) n = `${a.a}${t ? ' ' + t : ''}${k++}`; a.a = n; } taken.add(a.a); this.names.set(x.plantId, a); }
    if (this.onChange) this.onChange(this.export()); return true;
  }
  name(plantId) { return this.names.get(plantId) || null; }
  // species: [{ plantId, f, c }] -> true when a plant was added
  ensure(species) {
    const miss = species.filter((sp) => sp && sp.plantId && !this.colours.has(sp.plantId)); if (!miss.length) return false;
    const c = planColours(miss, this.colours), m = planMarks(miss, this.marks); for (const sp of miss) { this.colours.set(sp.plantId, c.get(sp.plantId)); this.marks.set(sp.plantId, m.get(sp.plantId)); }
    if (this.onChange) this.onChange(this.export()); return true;
  }
  hex(plantId) { const c = this.colours.get(plantId); return c ? '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('') : null; }
  export() { return { v: RULE, c: [...this.colours], m: [...this.marks], a: [...this.names] }; }
}
