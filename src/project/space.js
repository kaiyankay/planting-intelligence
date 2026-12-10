// A PROJECT SPACE · where one project keeps what it holds in this browser.
//
// The designer's own project uses the browser's storage as it always did. An address that names a space (?project=example)
// reads and writes the same keys under a prefix, so the Main Mall Composition Example lives BESIDE the designer's project
// and can be opened, changed, broken and rebuilt without touching it. `?store=0` still means: keep nothing.
//
// RELEASE 1.0 · a page may also DECLARE its space: <html data-space="mainmall"> (example/index.html, written by the build from
// the same index.html as the Tool). That page is the UBC Main Mall Example: the same application, another project space, which
// is filled once from a finished checkpoint (seed.js). A declared space wins over ?project=.
export const SPACES = { example: 'Main Mall · Composition Example', mainmall: 'UBC Main Mall Example' };
export const declaredSpace = () => { try { const v = document.documentElement.dataset.space; return v && SPACES[v] ? v : null; } catch { return null; } };
export const spaceOf = (Q) => { const d = declaredSpace(); if (d) return d; const v = Q && Q.get ? Q.get('project') : null; return v && SPACES[v] ? v : null; };
// where "My project" leads from inside a space: the Tool's own address (for a declared space, the folder its <base> names)
export const homeHref = () => { if (declaredSpace()) { try { return new URL('.', document.baseURI).pathname; } catch { return '../'; } } return location.pathname; };
export function storageFor(Q) {
  let ls = null; try { ls = Q && Q.get && Q.get('store') === '0' ? null : window.localStorage; } catch { ls = null; }
  const space = spaceOf(Q); if (!ls || !space) return ls; const pre = `gp.space.${space}::`;
  const keys = () => { const out = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(pre)) out.push(k.slice(pre.length)); } return out; };
  return { space, getItem: (k) => ls.getItem(pre + k), setItem: (k, v) => ls.setItem(pre + k, v), removeItem: (k) => ls.removeItem(pre + k), key: (i) => keys()[i] ?? null, get length() { return keys().length; }, clear: () => { for (const k of keys()) ls.removeItem(pre + k); } };
}
