// SCHEMES · named states of one project, kept beside the working design, to return to and to compare.
//
// A scheme is the design as the product saves it: the keys of this project's storage (project, spatial design, mixes,
// composition, plan palette) copied under a name, with the figures of the design at that moment (src/overview/stats.js).
// Nothing is recomputed when a scheme is opened: its keys become the working design again and the page reads them.
//
//   - one list per project space (the storage of the space carries the prefix, so the Main Mall Example, the Scarfe
//     project and the designer's own project never see each other's schemes);
//   - a scheme belongs to a site (siteId): it is listed and opened only on the site it was made on;
//   - a site may COME WITH schemes (sites.js `schemes`, a file written by the product: SITE_SCHEMES_FORMAT). They are read from
//     their file, never copied into the browser's list, listed first and cannot be deleted; opening one copies its design into
//     the working design like any other scheme;
//   - the browser's storage is small. A scheme that does not fit is NOT kept half: the list is left as it was and the
//     caller is told (code FULL); the same scheme can be kept as a file instead (file / addFile).
import { hash8 } from '../design/geomops.js';

export const SCHEMES_KEY = 'gp.schemes.v1';
export const SCHEME_FORMAT = 'planting-intelligence/scheme';
export const SITE_SCHEMES_FORMAT = 'planting-intelligence/site-schemes';
const PENDING_KEY = 'gp.schemes.open';
// the schemes a site comes with, by site id, once their file has been read (loadSiteSchemes)
const SHIPPED = new Map(), LOADING = new Map();
export class SchemeError extends Error { constructor(code, message) { super(message); this.code = code; } }
// the keys of a design: the product's own, of this space only (another space's keys carry `gp.space.` or a namespace)
const OWN = (k) => (k.startsWith('gp.') || k.startsWith('planting-intelligence.')) && !k.startsWith('gp.space.') && !k.startsWith('gp.schemes.') && k !== 'gp.seed' && !k.includes('::');

// read the schemes a site comes with (once per page). A site without any, or a file that cannot be read, gives an empty list.
export function loadSiteSchemes(site) {
  if (!site || !site.schemes) return Promise.resolve([]); if (SHIPPED.has(site.id)) return Promise.resolve(SHIPPED.get(site.id)); if (LOADING.has(site.id)) return LOADING.get(site.id);
  const p = fetch(site.schemes, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).then((D) => {
    const ok = (s) => s && typeof s.id === 'string' && s.id.startsWith('site.') && s.keys && typeof s.keys === 'object' && Object.keys(s.keys).every((k) => OWN(k) && typeof s.keys[k] === 'string');
    const list = D && D.format === SITE_SCHEMES_FORMAT && D.siteId === site.id && Array.isArray(D.schemes) ? D.schemes.filter(ok).map((s) => ({ ...s, siteId: site.id, shipped: true, hash: Schemes.hashOf(s.keys) })) : [];
    SHIPPED.set(site.id, list); return list; }).catch(() => { SHIPPED.set(site.id, []); return []; });
  LOADING.set(site.id, p); return p;
}

export class Schemes {
  constructor(storage, { siteId = null, clock = () => new Date().toISOString() } = {}) { this.st = storage; this.siteId = siteId; this.clock = clock; }
  get available() { return !!this.st; }
  _read() { try { const v = JSON.parse((this.st && this.st.getItem(SCHEMES_KEY)) || 'null'); if (v && Array.isArray(v.list)) return v; } catch { /* an unreadable list is an empty list */ } return { version: 1, seq: 0, working: {}, list: [] }; }
  _write(v) { try { this.st.setItem(SCHEMES_KEY, JSON.stringify(v)); if (this.st.getItem(SCHEMES_KEY) === null) throw new Error('not kept'); return true; } catch (e) { throw new SchemeError('FULL', 'this browser has no room left for the scheme: keep it as a file instead'); } }
  keysNow() { const out = {}; if (!this.st) return out; const names = []; for (let i = 0; i < this.st.length; i++) { const k = this.st.key(i); if (k && OWN(k)) names.push(k); } for (const k of names.sort()) { const v = this.st.getItem(k); if (v !== null) out[k] = v; } return out; }
  // the hash of the DESIGN in a set of keys: the spatial design, the mixes, the knowledge additions and the composition. The project
  // record (which stage is open, the month shown) and the plan colours are kept with a scheme but are not a change of the design.
  static hashOf(keys) { return hash8(Object.keys(keys).filter((k) => !k.startsWith('gp.project.') && !k.startsWith('gp.plan.')).sort().map((k) => k + '\u0001' + keys[k]).join('\u0002')); }
  _base() { return (this.siteId && SHIPPED.get(this.siteId)) || []; }
  _all(v = this._read()) { return [...this._base(), ...v.list]; }
  get pending() { try { return (this.st && this.st.getItem(PENDING_KEY)) || null; } catch { return null; } }
  list() { return this._all().filter((s) => !this.siteId || !s.siteId || s.siteId === this.siteId).map(({ keys, ...s }) => ({ ...s, sizeChars: Object.values(keys || {}).reduce((t, v) => t + v.length, 0) })); }
  get(id) { return this._all().find((s) => s.id === id) || null; }
  // where the working design stands: the scheme it was saved as or opened from, and whether it changed since
  // (the mark keeps the name and the hash of the scheme, so a scheme of the site is known here before its file has been read)
  working() { const v = this._read(), w = v.working[this.siteId || '*'] || null, s = w ? this._all(v).find((x) => x.id === w.id) || (w.id.startsWith('site.') && w.hash ? w : null) : null; if (!s) return { from: null, changed: true }; return { from: { id: s.id, name: s.name }, changed: Schemes.hashOf(this.keysNow()) !== s.hash }; }
  save(name, { note = '', stats = null } = {}) {
    if (!this.st) throw new SchemeError('NO_STORAGE', 'this page keeps nothing (store=0): a scheme cannot be saved');
    name = String(name || '').trim().slice(0, 60); if (!name) throw new SchemeError('NO_NAME', 'a scheme needs a name');
    const v = this._read(), before = JSON.stringify(v), keys = this.keysNow(); if (!Object.keys(keys).length) throw new SchemeError('EMPTY', 'there is no design to save yet');
    v.seq = (v.seq || 0) + 1; const s = { id: 'scheme.' + String(v.seq).padStart(3, '0'), name, note: String(note || '').slice(0, 400), siteId: this.siteId, at: this.clock(), stats, hash: Schemes.hashOf(keys), keys };
    v.list.push(s); v.working[this.siteId || '*'] = { id: s.id, at: s.at, name: s.name, hash: s.hash };
    try { this._write(v); } catch (e) { try { this.st.setItem(SCHEMES_KEY, before); } catch { /* the list as it was could not be written back either: it is still what the storage holds */ } throw e; }
    return { id: s.id, name: s.name, at: s.at };
  }
  // OPENING IS DONE AT THE NEXT START OF THE PAGE. The running page holds the working design in memory and may still write it
  // (a pending save) while it is being left; so opening only leaves a request, the caller reloads, and the request is carried
  // out before the application reads its storage (applyPending, called from the page's start). Nothing can write over it then.
  requestOpen(id) { const s = this.get(id); if (!s) throw new SchemeError('NO_SCHEME', `no scheme ${id}`); if (this.siteId && s.siteId && s.siteId !== this.siteId) throw new SchemeError('OTHER_SITE', 'this scheme was made on another site'); this.st.setItem(PENDING_KEY, id); return { id: s.id, name: s.name }; }
  applyPending() { let id = null; try { id = this.st && this.st.getItem(PENDING_KEY); } catch { id = null; } if (!id) return null; try { this.st.removeItem(PENDING_KEY); return this.open(id); } catch (e) { return { failed: true, error: (e && e.message) || String(e) }; } }
  // the working design becomes this scheme. What the working design held and was not saved as a scheme is gone: the caller asks first.
  open(id) {
    const v = this._read(), s = this._all(v).find((x) => x.id === id); if (!s) throw new SchemeError('NO_SCHEME', `no scheme ${id}`); if (this.siteId && s.siteId && s.siteId !== this.siteId) throw new SchemeError('OTHER_SITE', 'this scheme was made on another site');
    for (const k of Object.keys(this.keysNow())) if (!(k in s.keys)) this.st.removeItem(k);
    for (const [k, val] of Object.entries(s.keys)) this.st.setItem(k, val);
    v.working[this.siteId || '*'] = { id: s.id, at: this.clock(), name: s.name, hash: s.hash }; this._write(v); return { id: s.id, name: s.name };
  }
  remove(id) { const v = this._read(), n = v.list.length; v.list = v.list.filter((x) => x.id !== id); if (v.list.length === n) return false; for (const k of Object.keys(v.working)) if (v.working[k] && v.working[k].id === id) delete v.working[k]; this._write(v); return true; }
  rename(id, name) { const v = this._read(), s = v.list.find((x) => x.id === id); name = String(name || '').trim().slice(0, 60); if (!s || !name) return false; s.name = name; this._write(v); return true; }
  // a scheme as a file, and back
  file(id) { const s = this.get(id); if (!s) throw new SchemeError('NO_SCHEME', `no scheme ${id}`); const { shipped, ...plain } = s; return JSON.stringify({ format: SCHEME_FORMAT, version: 1, scheme: plain }); }
  // the file a site's own schemes are read from: the named schemes of this list, as they are, under ids of the site
  siteFile(ids) { const L = ids.map((id) => this.get(id)); if (L.some((s) => !s)) throw new SchemeError('NO_SCHEME', 'a scheme of the list is not here'); return JSON.stringify({ format: SITE_SCHEMES_FORMAT, version: 1, siteId: this.siteId, schemes: L.map(({ shipped, addedFromFile, ...s }, i) => ({ ...s, id: 'site.' + String(i + 1).padStart(3, '0') })) }); }
  addFile(text) {
    let D = null; try { D = JSON.parse(text); } catch { throw new SchemeError('BAD_FILE', 'the file is not a scheme file (not JSON)'); }
    const s = D && D.format === SCHEME_FORMAT ? D.scheme : null; if (!s || !s.keys || typeof s.keys !== 'object' || !Object.keys(s.keys).every((k) => OWN(k) && typeof s.keys[k] === 'string')) throw new SchemeError('BAD_FILE', 'the file is not a scheme file of this product');
    if (this.siteId && s.siteId && s.siteId !== this.siteId) throw new SchemeError('OTHER_SITE', 'this scheme was made on another site');
    const v = this._read(), before = JSON.stringify(v); v.seq = (v.seq || 0) + 1; const n = { ...s, id: 'scheme.' + String(v.seq).padStart(3, '0'), name: String(s.name || 'Scheme').slice(0, 60), hash: Schemes.hashOf(s.keys), addedFromFile: this.clock() }; v.list.push(n);
    try { this._write(v); } catch (e) { try { this.st.setItem(SCHEMES_KEY, before); } catch { /* as above */ } throw e; }
    return { id: n.id, name: n.name };
  }
}
