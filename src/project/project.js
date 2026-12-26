// R3.1 · ONE PROJECT. What the stages share and no engine holds: how the project was started, the words and files of the
// Intro, what the designer stated about site objects, the state of the Layers tree, where Overview looks, and which visual
// assets were confirmed. Geometry, conditions and beds stay in the design workspace (src/design/workspace.js), mixes in the
// mix session (src/mix/session.js), placed plants in the composition project (src/place/project.js): nothing is copied here.
//
// Saved to this browser only. An attached picture or drawing is kept as a file in this browser's own store (IndexedDB), so
// it is still there after a reload; where the browser gives no such store it is kept for the session only, and the page
// says so. The designer can remove each one; a project reset clears them all. Nothing here is sent anywhere and nothing
// here is written to the repository.
import { storageFor } from './space.js';
export const PROJECT_SCHEMA = 'gp.project', PROJECT_VERSION = '0.1.0';
const KEY = 'gp.project.r31.v1';
const fresh = () => ({
  schema: PROJECT_SCHEMA, version: PROJECT_VERSION,
  entry: null,                       // 'demo' | 'import' | 'create' | null (not started)
  intro: { text: '', kept: null },   // the designer's words; `kept` is the text that was saved as the project context
  attachments: [],                   // [{ id, name, kind: 'site-photo' | 'reference' | 'drawing', mime, bytes, staged, note }]
  site: { terrain: 'existing', props: {}, treeStatus: {}, stale: [], assembly: null, reference: [] },   // `assembly`: the record of the input drawing the terrain was assembled from (R3.2); `reference`: its linework kept as reference
  // designer statements about site objects; `stale` names analyses they outdate
  placing: {},                       // 04: the order and grid accepted once for a mix as a kind ('mixId|kind' -> { revision, order, spacingM, layout })
  layers: { folders: {}, hidden: {}, locked: {}, compose: {} },   // the Layers tree: open folders, hidden and locked functional layers ('mixId' or 'mixId|roleId'); `compose`: the site rows that are shown in 04 (its own visibility, all off until asked for)
  overview: { focus: null, month: null, view: 'axo', realistic: false },
  assets: { confirmed: {}, photos: {} },   // plant identity -> { status: 'approximate', by: 'designer', at }; photos hold names only
  log: [],                           // confirmed decisions that travel with the conversation: [{ at, stage, text }]
});
// the files themselves: one small store, keyed by the attachment id
const FILES = 'gp.project.files.v1';
const files = () => new Promise((res, rej) => { try { const r = indexedDB.open(FILES, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
const tx = async (mode, fn) => { const db = await files(); try { return await new Promise((res, rej) => { const t = db.transaction('f', mode), q = fn(t.objectStore('f')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = t.onabort = () => rej(t.error); }); } finally { db.close(); } };
// R3.2 · the same store keeps the terrain surface a Site Assembly built (one binary record), so that it is there after a reload
export const fileStore = { get: (id) => tx('readonly', (st) => st.get(id)), put: (id, v) => tx('readwrite', (st) => st.put(v, id)), del: (id) => tx('readwrite', (st) => st.delete(id)) };
const merge = (base, saved) => { for (const [k, v] of Object.entries(saved || {})) { if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) merge(base[k], v); else base[k] = v; } return base; };

export class Project {
  constructor(storage = null) { this.storage = storage; this.d = fresh(); this.urls = new Map(); this.fns = new Set(); this.load(); this.restoreFiles(); }
  // the kept files come back after a reload; one that is no longer there is marked, never shown as kept
  async restoreFiles() { if (!this.storage) return; let ch = false; for (const a of this.d.attachments) { if (a.kind === 'demo-photo' || this.urls.has(a.id) || !/^image\//.test(a.mime || '')) continue; let blob = null; if (a.kept) { try { blob = await tx('readonly', (st) => st.get(a.id)); } catch { blob = null; } } if (blob) this.urls.set(a.id, URL.createObjectURL(blob)); else if (a.kept !== false) a.kept = false; ch = true; } if (ch) this.touch('attach'); }
  async keepFile(a, file) { let ok = false; if (this.storage) { try { await tx('readwrite', (st) => st.put(file, a.id)); ok = true; } catch { ok = false; } } a.kept = ok; this.touch('attach'); }
  dropFile(id) { if (this.storage) tx('readwrite', (st) => st.delete(id)).catch(() => {}); }
  load() { if (!this.storage) return; try { const raw = this.storage.getItem(KEY); if (raw) { const s = JSON.parse(raw); if (s && s.schema === PROJECT_SCHEMA) this.d = merge(fresh(), s); } } catch { /* an unreadable project is left alone and a new one is used */ } }
  save() { if (!this.storage) return; try { this.storage.setItem(KEY, JSON.stringify(this.d)); } catch { /* storage full or blocked: the project stays in memory */ } }
  on(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  touch(what = 'change') { this.save(); for (const f of this.fns) f(what); }
  get started() { return !!this.d.entry; }
  start(entry, site = null) { this.d.entry = entry; if (site && site.space) this.d.siteId = site.id; if (entry !== 'demo') this.d.attachments = this.d.attachments.filter((a) => a.kind !== 'demo-photo'); this.note('intro', entry === 'demo' ? (site && site.space ? `Started on the ${site.name} site model` : 'Started with the Main Mall demo') : 'Started with an input drawing'); }
  reset() { for (const u of this.urls.values()) URL.revokeObjectURL(u); this.urls.clear(); if (this.storage) tx('readwrite', (st) => st.clear()).catch(() => {}); this.d = fresh(); this.touch('reset'); }
  // A NEW PROJECT: the project and everything designed in it (beds and condition records, mixes and palette, placements) leave
  // this browser. The designer's own plant knowledge is not part of one project and stays. The caller reloads the page.
  startNew() { for (const u of this.urls.values()) URL.revokeObjectURL(u); this.urls.clear(); const st = this.storage; if (!st) { this.d = fresh(); return 0; } let n = 0;
    try { const keys = []; for (let i = 0; i < st.length; i++) keys.push(st.key(i)); for (const k of keys) if (/^(gp\.project\.|gp\.design\.|gp\.composition\.|planting-intelligence\.mix\.)/.test(k || '')) { st.removeItem(k); n++; } } catch { /* storage not available */ }
    tx('readwrite', (s2) => s2.clear()).catch(() => {}); this.d = fresh(); return n; }
  // a file attached by the designer: kept for the session, named in the project. Never read into the saved state.
  attach(file, kind) { const id = 'att.' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), image = /^image\//.test(file.type || ''); if (image) this.urls.set(id, URL.createObjectURL(file)); const a = { id, name: file.name, kind, mime: file.type || '', bytes: file.size || 0, staged: !image, note: image ? null : 'staged: not read by this build', kept: null }; this.d.attachments.push(a); this.touch('attach'); this.keepFile(a, file); return a; }
  detach(id) { const u = this.urls.get(id); if (u) { URL.revokeObjectURL(u); this.urls.delete(id); } this.dropFile(id); this.d.attachments = this.d.attachments.filter((a) => a.id !== id); this.touch('attach'); }
  urlOf(id) { return this.urls.get(id) || (this.d.attachments.find((a) => a.id === id) || {}).url || null; }
  // the photograph of the demo site (attached by earlier versions of the Intro) is a picture of the place, not an aesthetic reference
  attachmentsOf(...kinds) { return this.d.attachments.filter((a) => kinds.includes(a.kind)); }
  note(stage, text) { this.d.log.push({ at: new Date().toISOString(), stage, text }); if (this.d.log.length > 60) this.d.log.shift(); this.touch('log'); }
  // one line that says where the conversation stands: carried into the command bar of the later stages
  contextLine() { const t = (this.d.intro.kept || '').trim(), n = this.d.attachments.filter((a) => a.kind !== 'demo-photo' && a.kind !== 'plant-photo').length; return [t ? `“${t.length > 90 ? t.slice(0, 88) + '…' : t}”` : null, n ? `${n} attachment${n === 1 ? '' : 's'}` : null].filter(Boolean).join(' · '); }
}
export function openProject(Q) { return new Project(storageFor(Q)); }
