// A PROJECT SPACE · where one project keeps what it holds in this browser.
//
// The designer's own project uses the browser's storage as it always did. An address that names a space (?project=example)
// reads and writes the same keys under a prefix, so the Main Mall Composition Example lives BESIDE the designer's project
// and can be opened, changed, broken and rebuilt without touching it. `?store=0` still means: keep nothing.
//
// RELEASE 1.0 · a page may also DECLARE its space: <html data-space="mainmall"> (example/index.html, written by the build from
// the same index.html as the Tool). That page is the UBC Main Mall Example: the same application, another project space, which
// is filled once from a finished checkpoint (seed.js). A declared space wins over ?project=.
//
// RELEASE 1.0.1 · a page may also declare a STORE NAMESPACE: <html data-store="pi"> (the published Tool, written by the build).
// Every site on kaiyankay.github.io shares one browser storage, so without it the released Tool would read the projects, mixes
// and palettes that the development previews saved there under the same keys. With it, the Tool keeps its project under
// pi::<key> and starts clean. The source tree served locally declares none and keeps the keys it always had.
export const SPACES = { example: 'Main Mall · Composition Example', mainmall: 'UBC Main Mall Example', scarfe: 'Neville Scarfe Courtyard', 'scarfe-example': 'Scarfe Courtyard Example' };
export const declaredSpace = () => { try { const v = document.documentElement.dataset.space; return v && SPACES[v] ? v : null; } catch { return null; } };
export const spaceOf = (Q) => { const d = declaredSpace(); if (d) return d; const v = Q && Q.get ? Q.get('project') : null; return v && SPACES[v] ? v : null; };
// where "My project" leads from inside a space: the Tool's own address (for a declared space, the folder its <base> names)
export const storeNamespace = () => { try { const v = document.documentElement.dataset.store; return v && /^[a-z0-9-]{1,24}$/.test(v) ? v : null; } catch { return null; } };
// A DEVELOPMENT PREVIEW declares itself: <html data-preview="dev"> (written by the build, PREVIEW=dev). It is served from the same
// github.io origin as the released site and so shares its browser storage; with the mark, every key of the page, those of the
// project spaces included, is kept under dev~…, and a design changed in a preview is never read by the released pages.
export const previewScope = () => { try { const v = document.documentElement.dataset.preview; return v && /^[a-z0-9-]{1,24}$/.test(v) ? v + '~' : ''; } catch { return ''; } };
export const homeHref = () => { if (declaredSpace()) { try { return new URL('.', document.baseURI).pathname; } catch { return '../'; } } return location.pathname; };
// a page of the released site (the Tool or the Example) rather than the source tree served for development
export const releasedPage = () => !!(declaredSpace() || storeNamespace());

// RELEASE 1.0.1 · A SEEDED SPACE READS ITS STARTING DESIGN FROM THE FILE, NOT FROM THE BROWSER. Every site on kaiyankay.github.io
// shares one browser storage of about 5.2 million characters (Chrome); the finished Main Mall design alone is 3.8 million, so
// copying it into storage failed in any browser that already held other projects. seed.js hands the checkpoint's keys to
// registerBase() on every opening (the file is cached by the browser); storage then holds only what the visitor changed:
//   read    the visitor's own value (this tab, then this browser) or else the value of the checkpoint
//   write   a value equal to the checkpoint's is not stored; another is stored, or, when the storage is full, kept for this tab
//           (onFull says so once). A removed checkpoint key is remembered as removed.
const BASES = {}, MEM = {}, GONE = '\u0000removed';
export function registerBase(space, entries, onFull = null) { BASES[space] = { base: new Map(Object.entries(entries || {})), onFull, told: false }; MEM[space] = MEM[space] || new Map(); }
export const unsavedIn = (space) => (MEM[space] ? MEM[space].size : 0);
function overlay(ls, space, pre) {
  const B = BASES[space], M = MEM[space], own = () => { const out = []; if (ls) for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(pre)) out.push(k.slice(pre.length)); } return out; };
  const raw = (k) => { if (M.has(k)) return M.get(k); try { return ls ? ls.getItem(pre + k) : null; } catch { return null; } };
  const full = (e) => { if (B.told) return; B.told = true; try { if (B.onFull) B.onFull(e); } catch { /* said nowhere */ } };
  const put = (k, v) => { try { if (!ls) throw new Error('no storage'); ls.setItem(pre + k, v); M.delete(k); } catch (e) { M.set(k, v); full(e); } };
  const names = () => { const s = new Set([...B.base.keys(), ...own(), ...M.keys()]); return [...s].filter((k) => raw(k) !== GONE); };
  return { space, namespace: null, seeded: true,
    getItem: (k) => { const v = raw(k); if (v === GONE) return null; if (v !== null && v !== undefined) return v; return B.base.has(k) ? B.base.get(k) : null; },
    setItem: (k, v) => { v = String(v); if (B.base.get(k) === v) { M.delete(k); try { if (ls) ls.removeItem(pre + k); } catch { /* nothing kept */ } return; } put(k, v); },
    removeItem: (k) => { if (B.base.has(k)) put(k, GONE); else { M.delete(k); try { if (ls) ls.removeItem(pre + k); } catch { /* nothing kept */ } } },
    key: (i) => names()[i] ?? null, get length() { return names().length; },
    // back to the checkpoint: the visitor's values go, in this tab and in this browser
    clear: () => { M.clear(); for (const k of own()) try { ls.removeItem(pre + k); } catch { /* nothing kept */ } },
    // what this browser keeps for the space (the seed mark), outside the overlay
    rawGet: (k) => { try { return ls ? ls.getItem(pre + k) : null; } catch { return null; } }, rawSet: (k, v) => { try { if (ls) ls.setItem(pre + k, v); return true; } catch { return false; } } };
}
export function storageFor(Q) {
  let ls = null; try { ls = Q && Q.get && Q.get('store') === '0' ? null : window.localStorage; } catch { ls = null; }
  const space = spaceOf(Q), ns = space ? null : storeNamespace(), scope = previewScope();
  if (space && BASES[space]) return overlay(ls, space, `${scope}gp.space.${space}::`);
  if (!ls || (!space && !ns && !scope)) return ls; const pre = scope + (space ? `gp.space.${space}::` : `${ns || 'own'}::`);
  const keys = () => { const out = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(pre)) out.push(k.slice(pre.length)); } return out; };
  return { space, namespace: ns, getItem: (k) => ls.getItem(pre + k), setItem: (k, v) => ls.setItem(pre + k, v), removeItem: (k) => ls.removeItem(pre + k), key: (i) => keys()[i] ?? null, get length() { return keys().length; }, clear: () => { for (const k of keys()) ls.removeItem(pre + k); } };
}
