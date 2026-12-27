// THE DESIGNER'S OWN SITE · a site built in the page from a drawing (src/site/sitebuild.js), kept in this browser.
//
// A site of the build is a folder of files on the server. A site the designer imports exists only where it was built: its
// site model, terrain, sun analysis, shade base and region are kept as ONE record in a small store of this browser
// (IndexedDB), and the project names it (`site.own` in the project record). At start the page reads the project, finds the
// name, and opens that site in place of the built-in one. Nothing leaves the browser.
//
//   saveOwnSite(built)   keep the result of buildSite()                   -> the name the project record holds
//   loadOwnSite(Q)       at start: the site of this page's project        -> null | { model, info, record } | { missing, record }
//   dropOwnSite()        remove it (a new project on a site of the build)
//
// It belongs to the project of the Tool's own page only: a project space (Scarfe, an example) has its site by definition.
// One store per page family (the released Tool, a development preview, the source tree), as for every other key (space.js).
// It is a store of its own, not the file store of the project (project.js): that one is emptied when a project is reset,
// and a site is built before the project that stands on it is started.
import { storageFor, spaceOf, previewScope, storeNamespace } from './space.js';
import { setOwnSite } from './sites.js';
import { SiteModel } from '../site/model.js';

const KEY = 'gp.project.r31.v1', RECORD = 'site';
const dbName = () => { const s = previewScope(), n = storeNamespace(); return 'gp.ownsite.v1' + (s || n ? '::' + s + (n || 'own') : ''); };
const open = () => new Promise((res, rej) => { try { const r = indexedDB.open(dbName(), 1); r.onupgradeneeded = () => r.result.createObjectStore('s'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); } catch (e) { rej(e); } });
const tx = async (mode, fn) => { const db = await open(); try { return await new Promise((res, rej) => { const t = db.transaction('s', mode), q = fn(t.objectStore('s')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = t.onabort = () => rej(t.error); }); } finally { db.close(); } };

// keep a built site; throws when the browser gives no store (the caller says so and changes nothing)
export async function saveOwnSite(built) {
  const s = built.doc.site, rec = { v: 1, id: s.id, savedAt: new Date().toISOString(), doc: built.doc, terrain: built.terrain, sun: built.sun, baseMeta: built.sunBase.meta, baseBuf: built.sunBase.buf, region: built.region, report: built.report };
  await tx('readwrite', (st) => st.put(rec, RECORD));
  return { id: s.id, name: s.name, file: built.report.file, builtAt: s.built };
}
export async function readOwnSite() { try { return (await tx('readonly', (st) => st.get(RECORD))) || null; } catch { return null; } }
export async function dropOwnSite() { try { await tx('readwrite', (st) => st.delete(RECORD)); } catch { /* nothing kept */ } }
// the name of the own site in the project record of this page, or null (a project space, a page that keeps nothing, no own site)
export function ownRecordOf(Q) {
  if (spaceOf(Q) || (Q && Q.get && Q.get('store') === '0')) return null;
  try { const st = storageFor(Q), raw = st ? st.getItem(KEY) : null; return raw ? (JSON.parse(raw).site || {}).own || null : null; } catch { return null; }
}
// what the application asks of a site (sites.js), for a site that has no folder
export function infoOf(rec) {
  const s = rec.doc.site, file = (rec.report && rec.report.file) || 'a drawing';
  return { id: s.id, own: true, data: null, dataVersions: {}, card: s.shortName, name: s.name, line: `${s.name} · imported site`, file, region: null, regionDoc: rec.region, sources: null, space: null, folder: null,
    sunBase: { meta: rec.baseMeta, buf: rec.baseBuf },      // the shade base built with the site: removing a tree in 01 recomputes the sun (trees.js)
    dataNote: { href: null, title: `Built in this browser from ${file}. The site model is provisional: see what is still to verify in Site Setup.` } };
}
// At start, before anything reads the site. A project that names an own site which the browser no longer holds is told so
// (`missing`): the page then opens the site of the build, and says that the imported one has to be built again.
export async function loadOwnSite(Q) {
  const own = ownRecordOf(Q); if (!own) return null;
  const rec = await readOwnSite(); if (!rec || rec.id !== own.id) return { missing: true, record: own };
  try { const model = new SiteModel(rec.doc, rec.terrain, rec.sun), info = infoOf(rec); setOwnSite(info); return { model, info, record: own, report: rec.report }; }
  catch (e) { console.warn('own site', e); return { missing: true, record: own }; }
}
