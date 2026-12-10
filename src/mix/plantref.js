// ONE READER for a plant's name and photo reference, by plantId (overnight 2026-12-07). 03 Customize, 04 inspection and 05
// Realistic View call it; nothing here is drawn into a plan or a 3D form, the product's line drawings stay what they are.
//   name     the first common name on record, with its level ('species' when a cultivar carries its species' name)
//   photo    the first photo reference: a LINK to Wikimedia Commons (file page + thumbnail), author and licence as recorded,
//            level 'species' always for now (a cultivar never gets a photo labelled as itself)
// A plant without a reference gets null: the page says "no photo reference on record", it never borrows a similar plant.
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function plantRef(store, plantId) {
  let p = null; try { p = store && store.plant ? store.plant(plantId) : null; } catch { p = null; }
  if (!p) return { plantId, name: null, common: null, commonLevel: null, cultivar: null, photo: null };
  // a CC BY / BY-SA file must be shown with its author: one whose Commons page states none is held back (completion rerun D04)
  const ph = (p.references || []).find((r) => r && r.kind === 'photo' && r.thumbUrl && (r.author || !/^cc by/i.test(String(r.licence || '').trim()))) || null, cv = p.taxonRank === 'cultivar' || !!p.cultivar;
  return { plantId, name: p.name, common: (p.commonNames || [])[0] || null, commonLevel: p.commonNameBasis ? p.commonNameBasis.level : null, cultivar: cv ? p.cultivar || null : null,
    photo: ph ? { thumbUrl: ph.thumbUrl, pageUrl: ph.pageUrl, author: ph.author || 'author not recorded', licence: ph.licence, licenceUrl: ph.licenceUrl || null, level: ph.level || 'species', taxon: ph.taxon || null, cultivarPlant: cv } : null };
}

// a small figure: the photo (loaded lazily, one at a time), what it shows, who made it and under which licence. If the image
// cannot load the figure says so in one line instead of a broken picture. Commons serves fixed thumbnail widths: 330 px is
// enough for an inspector, so the 960 px link on record is asked for at 330 (same file, same page, same licence).
export const thumbAt = (url, w = 330) => String(url || '').replace(/\/(\d+)px-([^/?]+)(\?.*)?$/, (m, n, f) => `/${Math.min(+n, w)}px-${f}`);
export function refFigureHtml(ref, { compact = false } = {}) {
  if (!ref || !ref.photo) return `<p class="plantphoto none" data-plant-ref="none">No photo reference on record.</p>`;
  const f = ref.photo, what = f.cultivarPlant ? `Species photo${f.taxon ? ' · ' + f.taxon : ''} · not this cultivar` : `Photo · ${f.taxon || 'the species'}`;
  return `<figure class="plantphoto${compact ? ' compact' : ''}" data-plant-ref="${esc(f.level)}"><a href="${esc(f.pageUrl)}" target="_blank" rel="noopener noreferrer" title="Open the file on Wikimedia Commons"><img src="${esc(thumbAt(f.thumbUrl))}" alt="${esc(what)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('figure').classList.add('failed')"></a><figcaption><span class="pp-what">${esc(what)}</span> · ${esc(f.author)} · ${f.licenceUrl ? `<a href="${esc(f.licenceUrl)}" target="_blank" rel="noopener noreferrer">${esc(f.licence)}</a>` : esc(f.licence)} · <a href="${esc(f.pageUrl)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a><span class="pp-fail"> · the image could not be loaded</span></figcaption></figure>`;
}

// ---------------------------------------------------------------- the plant's name, one rule everywhere (completion rerun)
// Line 1 is always the full scientific name as recorded (with its cultivar); line 2 the first English common name on record,
// or nothing. Never a family, a rank or a genus in its place. Italic only where the name is Latin: the cultivar (from its
// opening quote on), a parenthesis and the rank words (var., subsp., ×, …) stay upright.
const RANKS = new Set(['x', '×', 'var.', 'subsp.', 'ssp.', 'f.', 'cv.', 'sp.', 'spp.', 'agg.', 'aff.', 'cf.', 's.l.', 's.s.', 'group', 'hybrid', 'hybrids']);
export function sciParts(name) {
  const n = String(name ?? '').trim(); if (!n) return [];
  const m = n.search(/\s[‘'"(]/), latin = m < 0 ? n : n.slice(0, m), rest = m < 0 ? '' : n.slice(m), out = [];
  // a hybrid sign recorded as a plain 'x' is shown as ×; a name that does not open with a capital (a common name kept as the
  // record's name, e.g. 'cat grass (…)') is not Latin and stays upright
  const notLatin = !/^[A-Z×]/.test(latin);
  latin.split(/(\s+)/).forEach((w) => { if (!w) return; if (w === 'x' || w === 'X') w = '×'; const last = out[out.length - 1], sp = /^\s+$/.test(w), it = sp ? !!(last && last.i) : !(notLatin || RANKS.has(w.toLowerCase()) || /^\(/.test(w)); if (last && last.i === it) last.t += w; else out.push({ t: w, i: it }); });
  // a trailing space belongs to the upright part, so the italic run ends on a letter
  for (const o of out) if (o.i && /\s$/.test(o.t)) { const sp = o.t.match(/\s+$/)[0]; o.t = o.t.slice(0, -sp.length); out.splice(out.indexOf(o) + 1, 0, { t: sp, i: false }); }
  // records hold 'Cultivar' and ‘Cultivar’ alike: shown with typographic quotes, the record itself is not changed
  if (rest) out.push({ t: rest.replace(/(^|[\s(])'/g, '$1‘').replace(/'(?=[\s),]|$)/g, '’').replace(/(\w)'(\w)/g, '$1’$2'), i: false });
  return out.filter((o) => o.t);
}
export function sciHtml(name) { return sciParts(name).map((o) => (o.i ? `<i>${esc(o.t)}</i>` : esc(o.t))).join(''); }
// shown with a capital first letter (records hold 'hedge maple' and 'Hedge maple' alike); the record itself is not changed
export const cap1 = (t) => { const c = String(t ?? '').trim(); return c ? c[0].toLocaleUpperCase('en') + c.slice(1) : ''; };
export function commonOf(p) { const c = p && Array.isArray(p.commonNames) && p.commonNames[0] ? String(p.commonNames[0]).trim() : ''; return c ? c[0].toLocaleUpperCase('en') + c.slice(1) : ''; }
// the two lines as HTML: <span class="pn-sci">…</span><span class="pn-com">…</span> (the second empty when no common name)
export function nameLinesHtml(p, { tag = 'span' } = {}) { const c = commonOf(p); return `<${tag} class="pn-sci">${sciHtml(p ? p.name : '')}</${tag}><${tag} class="pn-com"${c ? '' : ' aria-hidden="true"'}>${esc(c)}</${tag}>`; }
// a one-line plain label (aria, tooltips): "Scientific name · Common name"
export function nameLabel(p) { const c = commonOf(p); return p ? (c ? `${p.name} · ${c}` : p.name) : ''; }
// what the common name stands for, said once in a detail view (never as a badge on every row)
export function commonBasisText(p) { if (!p || !commonOf(p)) return ''; const b = p.commonNameBasis || {}, cv = p.taxonRank === 'cultivar' || !!p.cultivar; if (cv && b.level === 'species') return `“${commonOf(p)}” is the common name of the species${p.scientificName ? ' ' + p.scientificName : ''}; this cultivar has no common name of its own on record.`; return ''; }
// search text: straight and curly quotes read alike
export function normName(s) { return String(s ?? '').replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').toLowerCase(); }
