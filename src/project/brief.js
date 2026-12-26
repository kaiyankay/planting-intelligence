// A SITE'S STARTING BRIEF · words to begin a project with when no client has spoken, and the conditions they imply.
//
// A site of the build may carry a brief file (sites.js: brief). The file says what it is: `hypothetical: true` means nobody
// was asked, and the page says so wherever the brief shows. A brief does two things, both through doors the product already has:
//   - its text becomes the project brief of the Intro (kept with the project, travelling with the conversation);
//   - its conditions become CONDITION RECORDS of Spatial Planning (workspace.applyRecord), each with evidence "assumption",
//     the brief as its source and the date it was written. They are ordinary records: listed, edited and removed in
//     Conditions like any other. A brief never states a fact about the site: soil, light and terrain stay what the site model says.
// Applying is idempotent: a condition of the brief that is already a record is not added twice (records carry `brief:<key>`).
import { SITES } from './sites.js';

export const BRIEF_SCHEMA = 'planting-intelligence/site-brief';
const CACHE = new Map();
export async function loadBrief(site) {
  const s = typeof site === 'string' ? SITES[site] : site; if (!s || !s.brief) return null; if (CACHE.has(s.id)) return CACHE.get(s.id);
  let B = null; try { const r = await fetch(s.brief, { cache: 'no-cache' }); if (r.ok) { const d = await r.json(); if (d && d.schema === BRIEF_SCHEMA && d.siteId === s.id && typeof d.text === 'string') B = d; } } catch { B = null; }
  CACHE.set(s.id, B); return B;
}
const tag = (c) => 'brief:' + c.key;
// which conditions of the brief are records of this workspace already, and which are not
export function briefState(ws, brief) {
  if (!ws || !brief || !Array.isArray(brief.conditions)) return { total: 0, applied: 0, open: [] };
  const have = new Set(ws.listRecords().map((r) => r.origin).filter(Boolean)); const open = brief.conditions.filter((c) => !have.has(tag(c)));
  return { total: brief.conditions.length, applied: brief.conditions.length - open.length, open };
}
// -> { fields: [labels defined now], records: [ids added now], skipped: [{ key, why }] }. One step of undo per record, as by hand.
export function applyBrief(ws, brief, { date = null } = {}) {
  const out = { fields: [], records: [], skipped: [] }; if (!ws || !brief) return out; const day = date || ws.today, src = `${brief.label || 'Brief'}${brief.hypothetical ? ' (hypothetical: not a client\'s words)' : ''}`;
  const fieldOf = (label) => ws.listFields().find((f) => f.label.toLowerCase() === String(label).toLowerCase()) || null;
  for (const def of brief.fields || []) { if (fieldOf(def.label)) continue; try { ws.defineField({ ...def }); out.fields.push(def.label); } catch (e) { out.skipped.push({ key: 'field ' + def.label, why: e.message }); } }
  for (const c of briefState(ws, brief).open) {
    const values = {}; let bad = null; for (const [label, v] of Object.entries(c.values || {})) { const f = fieldOf(label); if (!f) { bad = `no condition named "${label}"`; break; } values['custom.' + f.fieldId] = v; }
    if (bad) { out.skipped.push({ key: c.key, why: bad }); continue; }
    try { const rec = ws.applyRecord({ values, extentIds: c.extentIds, note: c.note || null, origin: tag(c), evidence: { kind: 'assumption', date: day, source: src } }, { acknowledgeConflicts: true }); out.records.push(rec.id); }
    catch (e) { out.skipped.push({ key: c.key, why: e.message }); }
  }
  return out;
}
