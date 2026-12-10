// Phase 02.1 · user-defined condition fields: what a person may add to the conditions of the site beyond the
// built-in soil inputs (winter waterlogging, compaction, wind exposure, irrigation coverage, ...). No DOM, no rendering.
//
// A field is a definition only: it holds no value. Values arrive as condition records with a scope, evidence and a
// date, exactly like the built-in inputs. A missing value is null: never 0, never false, never the first category.
export const FIELD_TYPES = ['number', 'category', 'boolean', 'text'];
export const TEMPORAL = ['year-round', 'winter', 'spring', 'summer', 'autumn', 'after rain', 'event days', 'other'];
const slug = (s) => String(s).trim().toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
const E = (code, message) => ({ code, message });

// -> { errors, field }. existing: fields already defined (label and id must be new); reserved: labels of built-in inputs.
export function normalField(def, { existing = [], reserved = [], keepId = null } = {}) {
  const errors = [], d = def && typeof def === 'object' ? def : {}, label = String(d.label || '').trim().replace(/\s+/g, ' ');
  if (label.length < 2) errors.push(E('BAD_LABEL', 'a field needs a name of at least two characters')); else if (label.length > 48) errors.push(E('BAD_LABEL', 'the name is too long (48 characters at most)'));
  const id = keepId || 'fld.' + slug(label);
  if (!keepId && id === 'fld.') errors.push(E('BAD_LABEL', 'the name needs letters or digits'));
  if (!/^fld\.[a-z0-9_]{1,40}$/.test(id)) errors.push(E('BAD_ID', `field id "${id}" is not valid`));
  const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (existing.some((f) => same(f.label, label) || f.fieldId === id)) errors.push(E('DUPLICATE_FIELD', `a field named "${label}" already exists`));
  if (reserved.some((r) => same(r, label))) errors.push(E('RESERVED_FIELD', `"${label}" is a built-in condition; fill it in under Soil instead of defining it again`));
  const type = d.type; if (!FIELD_TYPES.includes(type)) errors.push(E('BAD_TYPE', 'type must be number, category, boolean or text'));
  const out = { fieldId: id, label, type, unit: null, values: null, min: null, max: null, description: String(d.description || '').trim().slice(0, 240) || null,
    temporalContext: String(d.temporalContext || '').trim().slice(0, 60) || null, source: String(d.source || '').trim().slice(0, 160) || null, status: 'user_defined', classify: !!d.classify, breaks: null };
  if (type === 'number') {
    out.unit = String(d.unit || '').trim().slice(0, 16) || null; if (!out.unit) errors.push(E('NO_UNIT', 'a number needs its unit (cm, %, days per year, ...); write "index" for a unitless score'));
    const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v)); out.min = num(d.min); out.max = num(d.max);
    if ((out.min !== null && !Number.isFinite(out.min)) || (out.max !== null && !Number.isFinite(out.max))) errors.push(E('BAD_RANGE', 'the allowed range must be numbers'));
    else if (out.min !== null && out.max !== null && !(out.min < out.max)) errors.push(E('BAD_RANGE', 'the smallest allowed value must be below the largest'));
    const br = Array.isArray(d.breaks) ? [...new Set(d.breaks.map(Number))].sort((a, b) => a - b) : [];
    if (br.some((v) => !Number.isFinite(v) || (out.min !== null && v <= out.min) || (out.max !== null && v >= out.max))) errors.push(E('BAD_BREAKS', 'limits must be numbers inside the allowed range')); else out.breaks = br.length ? br : null;
    if (out.classify && !out.breaks) errors.push(E('NO_BREAKS', 'to sort cells by a number, state at least one limit'));
  } else if (type === 'category') {
    const vals = (Array.isArray(d.values) ? d.values : String(d.values || '').split(/[,;\n]/)).map((v) => String(v).trim().toLowerCase()).filter(Boolean);
    if (new Set(vals).size !== vals.length) errors.push(E('BAD_VALUES', 'a value is listed twice')); else if (vals.length < 2) errors.push(E('BAD_VALUES', 'a category needs at least two values, in order (for example: none, occasional, frequent)')); else if (vals.length > 8 || vals.some((v) => v.length > 24 || v === 'unknown')) errors.push(E('BAD_VALUES', 'at most eight values of at most 24 characters; "unknown" is not a value, it is the absence of one'));
    out.values = vals;
  } else if (type === 'boolean') out.values = ['no', 'yes'];
  else if (type === 'text' && out.classify) errors.push(E('NOT_COMPARABLE', 'free text is kept as evidence and cannot sort cells'));
  return { errors, field: out };
}

// the classification axis of a field, or null when it cannot sort cells (free text; a number without limits is still an axis once limits are given)
export function fieldAxis(f) {
  if (f.type === 'number') return { label: f.label, short: f.label, type: 'number', unit: f.unit && f.unit !== 'index' ? f.unit : '', min: f.min ?? -1e9, max: f.max ?? 1e9, defaultBreaks: f.breaks || [], custom: true };
  if (f.type === 'category') return { label: f.label, short: f.label, type: 'category', order: f.values, custom: true };
  if (f.type === 'boolean') return { label: f.label, short: f.label, type: 'category', order: ['no', 'yes'], labels: { no: `${f.label}: no`, yes: `${f.label}: yes` }, custom: true };
  return null;
}

// one stated value of a field -> { value } or { error, code }
export function checkFieldValue(f, raw) {
  if (f.type === 'number') { const v = typeof raw === 'number' ? raw : Number(String(raw).trim().replace(',', '.')); if (!Number.isFinite(v)) return { code: 'BAD_VALUE', error: `${f.label} must be a number in ${f.unit} (got "${raw}")` }; if ((f.min !== null && v < f.min) || (f.max !== null && v > f.max)) return { code: 'OUT_OF_RANGE', error: `${f.label} must be between ${f.min ?? '−∞'} and ${f.max ?? '∞'} ${f.unit} (got ${v})` }; return { value: v }; }
  if (f.type === 'category') { const v = String(raw).trim().toLowerCase(); return f.values.includes(v) ? { value: v } : { code: 'BAD_VALUE', error: `${f.label} must be one of ${f.values.join(', ')} (got "${raw}")` }; }
  if (f.type === 'boolean') { const v = raw === true ? 'yes' : raw === false ? 'no' : String(raw).trim().toLowerCase(); return v === 'yes' || v === 'no' ? { value: v } : { code: 'BAD_VALUE', error: `${f.label} must be yes or no (got "${raw}")` }; }
  const v = String(raw).trim(); return v.length > 200 ? { code: 'BAD_VALUE', error: `${f.label} is too long (200 characters at most)` } : { value: v };
}
