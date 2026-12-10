// Completion rerun · regression tests of the shared plant name and photo rule (src/mix/plantref.js), run in a browser.
// D01: scientific name on line 1 (Latin in italics, ranks and cultivars upright, hybrid ×, typographic cultivar quotes),
//      common name on line 2; a common name kept as a record's name stays upright.
// D02/D04: a CC BY / BY-SA photo whose Commons page names no author is not shown; public domain / CC0 need none.
// Every input below is made up for one question (SYNTHETIC); the real 413 records are checked by tools/kb/check_names_photos.py.
import { sciParts, sciHtml, nameLinesHtml, commonOf, plantRef, normName } from '../src/mix/plantref.js';

const results = [];
const T = (name, fn) => { try { const d = fn(); results.push({ name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d) }); } catch (e) { results.push({ name, ok: false, detail: String(e.stack || e).slice(0, 400) }); } };
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what}: expected ${y}, got ${x}`); };
const parts = (n) => sciParts(n).map((o) => (o.i ? `[${o.t}]` : o.t)).join('');

T('species: genus and epithet in italics', () => eq(parts('Achillea millefolium'), '[Achillea millefolium]', 'parts'));
T('cultivar: quotes made typographic and upright, the record unchanged', () => { const n = "Acer palmatum 'Bloodgood'"; eq(parts(n), '[Acer palmatum] ‘Bloodgood’', 'parts'); eq(n, "Acer palmatum 'Bloodgood'", 'record'); });
T('cultivar with an apostrophe inside', () => eq(parts("Achillea filipendulina 'Parker's Variety'"), '[Achillea filipendulina] ‘Parker’s Variety’', 'parts'));
T('hybrid: a plain x becomes ×, set upright between the italic names', () => eq(parts("Eryngium x zabelii 'Big Blue'"), '[Eryngium] × [zabelii] ‘Big Blue’', 'parts'));
T('rank words upright between italic names', () => eq(parts('Allium carinatum subsp. pulchellum'), '[Allium carinatum] subsp. [pulchellum]', 'parts'));
T('a common name kept as the record name is not set in italics', () => eq(parts('cat grass (Dactylis)'), 'cat grass (Dactylis)', 'parts'));
T('html escapes and wraps only the Latin', () => eq(sciHtml("Acer palmatum 'A<b>'"), '<i>Acer palmatum</i> ‘A&lt;b&gt;’', 'html'));
T('two lines: scientific first, common second (capitalised)', () => { const h = nameLinesHtml({ name: 'Acer palmatum', commonNames: ['japanese maple'] }); const i = h.indexOf('pn-sci'), j = h.indexOf('pn-com'); if (!(i >= 0 && j > i)) return 'order ' + h; if (!/>Japanese maple</.test(h)) return 'common ' + h; });
T('no common name: the second line is empty and hidden from assistive technology', () => { const h = nameLinesHtml({ name: "Eryngium x zabelii 'Big Blue'", commonNames: [] }); if (!/pn-com" aria-hidden="true"><\//.test(h)) return h; eq(commonOf({ commonNames: [] }), '', 'commonOf'); });
T('search normalises curly quotes', () => eq(normName('Parker’s Variety'), normName("parker's variety"), 'normName'));
const store = (refs) => ({ plant: () => ({ name: 'Iris tenax', commonNames: ['toughleaf iris'], references: refs }) });
const ph = (o) => ({ kind: 'photo', thumbUrl: 'https://upload.wikimedia.org/x/330px-a.jpg', pageUrl: 'https://commons.wikimedia.org/wiki/File:a.jpg', ...o });
T('CC BY-SA photo with its author is shown', () => eq(plantRef(store([ph({ licence: 'CC BY-SA 4.0', author: 'A. Person' })]), 'iris-tenax').photo.author, 'A. Person', 'author'));
T('CC BY-SA photo without an author is held back', () => eq(plantRef(store([ph({ licence: 'CC BY-SA 4.0' })]), 'iris-tenax').photo, null, 'photo'));
T('the next photo with an author is used instead', () => eq(plantRef(store([ph({ licence: 'CC BY 3.0' }), ph({ licence: 'CC BY 3.0', author: 'B' })]), 'iris-tenax').photo.author, 'B', 'author'));
T('public domain / CC0 need no author', () => { const r = plantRef(store([ph({ licence: 'Public domain' })]), 'iris-tenax'); if (!r.photo) return 'held'; const s = plantRef(store([ph({ licence: 'CC0' })]), 'iris-tenax'); if (!s.photo) return 'CC0 held'; });
T('an unknown plant gives an empty reference, not an error', () => eq(plantRef({ plant: () => null }, 'nope').photo, null, 'photo'));

const ok = results.filter((r) => r.ok).length;
document.getElementById('count').textContent = `${ok}/${results.length}`;
document.getElementById('list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' -> ' + r.detail.replace(/</g, '&lt;') : ''}</div>`).join('');
window.__results = results;
