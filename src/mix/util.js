// Phase 03.1 · Mix Development Engine · small shared helpers. No DOM, no network.
export class MixError extends Error { constructor(code, message, detail = null) { super(message); this.code = code; this.detail = detail; } }

export const clone = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
export const r2 = (v) => Math.round(v * 100) / 100;
export const r3 = (v) => Math.round(v * 1000) / 1000;
export const r4 = (v) => Math.round(v * 1e4) / 1e4;
export const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const uniq = (a) => [...new Set(a)];
export const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);

// FNV-1a over a string, 8 hex digits: a content mark, not a security hash.
export function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }
// JSON with sorted keys, so that the same content always gives the same text.
export function stable(o) {
  if (o === null || typeof o !== 'object') return JSON.stringify(o === undefined ? null : o);
  if (Array.isArray(o)) return '[' + o.map(stable).join(',') + ']';
  return '{' + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
}
export const mark = (o) => fnv(stable(o));
export const slug = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[×x]\s+/g, 'x-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'x' + fnv(String(s));
export const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[‘’'"`]/g, '').replace(/\s+/g, ' ').trim();

// Three exclusive areas that always add up to the area looked at.
export const emptyArea = () => ({ supported: 0, notSupported: 0, unknown: 0 });
export const roundArea = (a) => ({ supported: r4(a.supported), notSupported: r4(a.notSupported), unknown: r4(a.unknown) });
export const areaTotal = (a) => a.supported + a.notSupported + a.unknown;
// one word for an area triple: all of it supported / all of it not / none of it known / a mixture
export function areaState(a, eps = 1e-6) {
  const t = areaTotal(a); if (t <= eps) return 'not_applicable';
  if (a.supported >= t - eps) return 'supported'; if (a.notSupported >= t - eps) return 'not_supported'; if (a.unknown >= t - eps) return 'unknown'; return 'mixed';
}
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
