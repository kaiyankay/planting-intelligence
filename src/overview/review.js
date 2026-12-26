// DESIGN REVIEW · STATISTICS AND SCHEMES · the panel that Design Review opens from its bar.
//
//   This design   the figures of the committed design (stats.js): plants, species and diversity, mature size, cover, the
//                 flowering year, evergreen and origin by the records, suitability, cost (unknown without price records),
//                 the beds one by one, and feedback sentences that lead back to the stage where each is settled.
//   Schemes       the working design saved under a name (schemes.js), opened again, kept as a file, and compared: one
//                 column a scheme, one row a figure, the cells that differ from the working design marked.
//
// The panel reads; it places nothing and changes no plant. Opening a scheme replaces the working design and is asked first.
import { designStats, compareRows, LAYERS, LAYER_NAME } from './stats.js';
import { Schemes, SchemeError, loadSiteSchemes } from '../project/schemes.js';
import { plantFacts } from '../mix/facts.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'], MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const STAGE = { spatial: '02 Spatial Planning', mix: '03 Planting Strategy', composition: '04 Planting Layout' };
const num = (v, unit = '') => (v === null || v === undefined ? '<span class="unk">Unknown</span>' : `${esc(typeof v === 'number' ? v.toLocaleString('en') : v)}${unit ? ` <small>${esc(unit)}</small>` : ''}`);
const when = (iso) => { try { return new Date(iso).toLocaleString('en-CA', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch { return iso || ''; } };

export const schemesOf = (ov) => { if (!ov._schemes) ov._schemes = new Schemes(ov.ui.project.storage, { siteId: ov.ui.model.id }); return ov._schemes; };

// the figures of the committed design as Design Review reads it now (cached until a plant or a bed changes)
export function statsOf(ov) {
  const P = ov.P, D = ov.D; if (!P) return designStats({});
  const key = [P.rev, D.plants.length, D.left.length, P.out.beds.length].join('|'); if (ov._stats && ov._stats.key === key) return ov._stats.v;
  const mx = ov.ui.mix, species = new Map();
  for (const s of D.species.values()) { const i = s.info || {}; let origin = null; try { const F = plantFacts(mx.s.store, s.plantId, mx.s.region), o = F && (F.regional || []).find((x) => x.kind === 'origin_status'); origin = o ? String(o.status) : null; } catch { origin = null; }
    species.set(s.plantId, { name: ov.name(s), latin: i.latin || null, flowering: Array.isArray(i.flowering) ? i.flowering.map(Boolean) : null, evergreen: typeof i.evergreen === 'boolean' ? i.evergreen : null, origin, costPerPlant: null }); }
  const plants = D.plants.map((q) => ({ ...q, bedId: D.bedOf.get(q.id) || q.bedId }));
  const v = designStats({ plants, beds: P.out.beds, species, left: D.left.length }); ov._stats = { key, v }; return v;
}

const designHtml = (ov, S) => {
  if (!S.plants.total) return `<p class="rvempty" data-ovw-statsempty>No committed plant yet. The figures appear once a brush is placed in Planting Layout.</p>`;
  const L = S.plants.byLayer, layers = [...LAYERS, 'unlayered'].filter((k) => L[k]).map((k) => `<tr><td>${LAYER_NAME[k]}</td><td class="n">${L[k].toLocaleString('en')}</td></tr>`).join('');
  const top = S.diversity.top.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${t.count.toLocaleString('en')} <small>${Math.round(t.share * 100)} %</small></td></tr>`).join('');
  const F = S.flowering, mx = Math.max(1, ...F.speciesByMonth), cal = F.known ? `<div class="rvcal" role="img" aria-label="Species in flower, month by month" data-ovw-statscal>${F.speciesByMonth.map((n, m) => `<span title="${MONTHS[m]}: ${n} species, ${F.plantsByMonth[m].toLocaleString('en')} plants in flower on record"><i style="height:${Math.round((n / mx) * 34) + (n ? 3 : 0)}px" class="${n ? '' : 'z'}"></i><b>${n || '·'}</b><em>${MON[m]}</em></span>`).join('')}</div>` : '<p><span class="unk">Unknown</span> · no plant of the design has flowering months on record.</p>';
  const C = S.cover, why = Object.entries(S.fit.reasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${esc(k)} (${n.toLocaleString('en')})`).join(', ');
  const beds = S.beds.perBed.map((b) => `<tr><td>${esc(b.name)}</td><td class="n">${b.areaM2}</td><td class="n">${b.plants.toLocaleString('en')}</td><td class="n">${b.plants ? num(b.coverPct, '%') : '–'}</td><td class="n">${b.plants ? num(b.canopyPct, '%') : '–'}</td></tr>`).join('');
  const fb = S.feedback.map((f) => `<li class="${f.level}" data-ovw-feedback="${f.stage || ''}"><span>${esc(f.text)}</span>${f.stage && STAGE[f.stage] ? `<button type="button" data-ov="statsGo" data-stage="${f.stage}" title="Opens that stage; the design is not changed">${STAGE[f.stage]} →</button>` : ''}</li>`).join('');
  const O = S.origin, E = S.evergreen, N = S.plants.total;
  return `<div class="rvheads" data-ovw-statshead><div><b>${N.toLocaleString('en')}</b><span>plants</span></div><div><b>${S.diversity.species}</b><span>species</span></div><div><b>${S.beds.planted} of ${S.beds.count}</b><span>beds planted</span></div><div><b>${S.beds.areaM2.toLocaleString('en')} m²</b><span>bed area</span></div></div>
<div class="rvgrid">
<section data-ovw-stat="layers"><h3>Plants by layer</h3><table>${layers}</table></section>
<section data-ovw-stat="diversity"><h3>Species diversity</h3><table><tr><td title="Shannon index, from the number of plants of each species">Shannon H′</td><td class="n">${num(S.diversity.shannon)}</td></tr><tr><td title="1 = every species equally numerous">Evenness</td><td class="n">${num(S.diversity.evenness)}</td></tr>${top}</table></section>
<section data-ovw-stat="size"><h3>Mature size <small>as recorded</small></h3><table><tr><td>Tallest</td><td class="n">${S.size.tallest ? `${esc(S.size.tallest.name)} · ${S.size.tallest.heightM} m` : num(null)}</td></tr><tr><td>Widest spread</td><td class="n">${S.size.widest ? `${esc(S.size.widest.name)} · ${S.size.widest.spreadM} m` : num(null)}</td></tr><tr><td>Species without a height</td><td class="n">${S.size.heightUnknownSpecies}</td></tr></table></section>
<section data-ovw-stat="cover"><h3>Cover <small>at the recorded spreads</small></h3><table><tr><td>Bed area under plants</td><td class="n">${num(C.anyPct, '%')}</td></tr><tr><td>Under tree crowns</td><td class="n">${num(C.canopyPct, '%')}</td></tr><tr><td>Tree crown area</td><td class="n">${num(C.canopyCrownM2, 'm²')}</td></tr><tr><td>Under shrubs</td><td class="n">${num(C.shrubPct, '%')}</td></tr><tr><td>Under the lower layers</td><td class="n">${num(C.lowPct, '%')}</td></tr></table><p class="rvnote">Calculated: ${esc(C.method)}. Crowns of existing trees are not counted: their spread is not measured.</p></section>
<section class="wide" data-ovw-stat="flowering"><h3>Flowering through the year <small>species in flower, by the months on record</small></h3>${cal}${F.known ? `<p class="rvnote">${F.monthsWithout.length ? `No flower on record in ${esc(F.monthsWithoutText)}.` : 'A plant is in flower in every month, on record.'}${F.noRecordSpecies ? ` ${F.noRecordSpecies} species have no months on record and are not in the calendar.` : ''}</p>` : ''}</section>
<section data-ovw-stat="records"><h3>By the records</h3><table><tr><td>Evergreen plants</td><td class="n">${Math.round((100 * E.yes) / N)} % <small>${E.unknown ? `${Math.round((100 * E.unknown) / N)} % unknown` : ''}</small></td></tr><tr><td>Species native on record</td><td class="n">${O.native.species} of ${S.diversity.species}</td></tr><tr><td>Recorded otherwise</td><td class="n">${O.other.species}</td></tr><tr><td>No origin record</td><td class="n">${O.unknown.species}</td></tr></table></section>
<section data-ovw-stat="fit"><h3>Plant suitability</h3><table><tr><td>Fit confirmed by recorded conditions</td><td class="n">${S.fit.supported.toLocaleString('en')} <small>${num(S.fit.supportedPct, '%')}</small></td></tr><tr><td>Fit unknown</td><td class="n">${S.fit.unknown.toLocaleString('en')}</td></tr>${S.fit.other ? `<tr><td>Not supported</td><td class="n">${S.fit.other.toLocaleString('en')}</td></tr>` : ''}</table>${why ? `<p class="rvnote">Unknown because the site has no record for: ${why}.</p>` : ''}</section>
<section data-ovw-stat="cost"><h3>Estimated cost</h3><p data-ovw-cost="${S.cost.state}">${S.cost.state === 'calculated' ? `<b>${S.cost.total.toLocaleString('en')}</b> · ${esc(S.cost.basis)}` : `<span class="unk">Unknown</span> · ${esc(S.cost.reason)}. No figure is made up.`}</p></section>
<section class="wide" data-ovw-stat="beds"><h3>Bed by bed</h3><table class="rvbeds"><thead><tr><th>Bed</th><th class="n">Area m²</th><th class="n">Plants</th><th class="n">Under plants</th><th class="n">Under tree crowns</th></tr></thead><tbody>${beds}</tbody></table></section>
<section class="wide" data-ovw-stat="feedback"><h3>Design feedback <small>computed from the figures above</small></h3><ul class="rvfb">${fb || '<li>Nothing to report.</li>'}</ul></section>
</div>`;
};

const schemesHtml = (ov, S) => {
  const SC = schemesOf(ov), R = ov._rv || (ov._rv = {});
  // the schemes the site comes with are read from their file the first time this list is shown
  if (!R.base) { R.base = 'loading'; loadSiteSchemes(ov.ui.model.siteInfo).then(() => { R.base = 'read'; if (ov.modal === 'stats' && ov.on) ov.renderModal(); }); }
  const list = SC.list(), W = SC.working(), any = S.plants.total > 0;
  const state = !SC.available ? 'This page keeps nothing (store=0): schemes cannot be saved.' : W.from ? `Working design: ${W.changed ? 'changed since' : 'the same as'} “${esc(W.from.name)}”.` : 'The working design is not saved as a scheme yet.';
  const ask = R.ask ? (() => { const s = list.find((x) => x.id === R.ask.id); if (!s) return ''; return R.ask.what === 'open'
    ? `<div class="rvask" role="alertdialog" aria-label="Open a scheme" data-ovw-schemeask="open"><p><b>Open “${esc(s.name)}”?</b> It becomes the working design${W.changed ? '. <b>The working design has changes that are not saved as a scheme: they will be gone.</b> Save it first to keep it' : ''}.</p><div><button type="button" class="primary" data-ov="schemeOpenGo" data-id="${s.id}" data-ovw-schemeopengo>Open scheme</button><button type="button" data-ov="schemeAsk" data-id="">Cancel</button></div></div>`
    : `<div class="rvask" role="alertdialog" aria-label="Delete a scheme" data-ovw-schemeask="delete"><p><b>Delete “${esc(s.name)}”?</b> The saved scheme is removed from this browser. The working design is not touched.</p><div><button type="button" class="primary" data-ov="schemeDeleteGo" data-id="${s.id}">Delete scheme</button><button type="button" data-ov="schemeAsk" data-id="">Cancel</button></div></div>`; })() : '';
  const rows = list.map((s) => `<tr data-ovw-scheme="${s.id}"><td><b>${esc(s.name)}</b>${W.from && W.from.id === s.id ? ` <small class="tag">${W.changed ? 'working design started here' : 'open now'}</small>` : ''}${s.shipped ? ' <small class="tag" data-ovw-schemeshipped>comes with the site</small>' : ''}${s.note ? `<br><small>${esc(s.note)}</small>` : ''}</td><td><small>${esc(when(s.at))}</small></td><td class="n">${s.stats ? `${s.stats.plants.total.toLocaleString('en')} plants · ${s.stats.diversity.species} species` : ''}</td><td class="acts"><button type="button" data-ov="schemeAsk" data-what="open" data-id="${s.id}" data-ovw-schemeopen>Open</button><button type="button" data-ov="schemeFile" data-id="${s.id}" title="Keeps this scheme as a file on this computer">File ↓</button>${s.shipped ? '' : `<button type="button" data-ov="schemeAsk" data-what="delete" data-id="${s.id}" aria-label="Delete ${esc(s.name)}">Delete</button>`}</td></tr>`).join('');
  // the comparison: the working design, then every saved scheme that carries figures
  const cols = [{ name: 'Working design', sub: 'now', stats: S }, ...list.filter((s) => s.stats).map((s) => ({ name: s.name, sub: when(s.at), stats: s.stats }))], CR = compareRows(cols.map((c) => c.stats));
  const cell = (v, unit) => (v === null || v === undefined ? '<span class="unk">Unknown</span>' : `${esc(typeof v === 'number' ? v.toLocaleString('en') : v)}${unit && typeof v === 'number' ? ` <small>${esc(unit)}</small>` : ''}`);
  const cmp = cols.length > 1 ? `<h3>Comparison <small>cells that differ from the working design are marked</small></h3><div class="rvscroll"><table class="rvcmp" data-ovw-compare><thead><tr><th></th>${cols.map((c) => `<th>${esc(c.name)}<small>${esc(c.sub)}</small></th>`).join('')}</tr></thead><tbody>${CR.map((r) => `<tr data-row="${r.key}"><td title="${esc(r.note)}">${esc(r.label)}</td>${r.values.map((v, i) => `<td class="n${i && JSON.stringify(v) !== JSON.stringify(r.values[0]) ? ' diff' : ''}">${cell(v, r.unit)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="rvnote">Every figure is computed from the design each scheme held when it was saved. Which scheme is better is not said here.</p>` : `<p class="rvnote" data-ovw-comparenone>Save the working design as a scheme, change the planting, and the two are compared here figure by figure.</p>`;
  return `<p class="rvstate" data-ovw-schemestate>${state}</p>
<form class="rvsave" data-ovw-schemesave onsubmit="return false"><input type="text" maxlength="60" placeholder="Name of this scheme" value="${esc(R.name || '')}" aria-label="Name of the scheme" data-ovw-schemename ${SC.available && any ? '' : 'disabled'}><input type="text" maxlength="200" placeholder="Note (optional): what this scheme tries" value="${esc(R.note || '')}" aria-label="Note" data-ovw-schemenote ${SC.available && any ? '' : 'disabled'}><button type="button" class="primary" data-ov="schemeSave" data-ovw-schemesavego ${SC.available && any ? '' : 'disabled'}>Save working design as a scheme</button></form>
${R.msg ? `<p class="rvmsg ${R.msg.kind}" role="status" data-ovw-schememsg>${esc(R.msg.text)}</p>` : ''}${ask}
${list.length ? `<table class="rvlist" data-ovw-schemes><tbody>${rows}</tbody></table>` : ''}
<p><button type="button" data-ov="schemeAdd" data-ovw-schemeadd ${SC.available ? '' : 'disabled'}>Add a scheme file…</button></p>
${cmp}`;
};

export function renderStats(ov) {
  const el = ov.modalEl; el.hidden = false; ov._xKey = null; const S = statsOf(ov), tab = ov._rvTab || 'design', top = el.querySelector('.rvbody') ? el.querySelector('.rvbody').scrollTop : 0;
  el.innerHTML = `<div class="modal-back"><div class="modal rvmodal" role="dialog" aria-modal="true" aria-labelledby="ovwsth" tabindex="-1" data-ovw-stats="${tab}"><header class="xhead"><h2 id="ovwsth">Statistics</h2><div class="rvtabs" role="tablist"><button type="button" role="tab" aria-selected="${tab === 'design'}" class="${tab === 'design' ? 'on' : ''}" data-ov="statsTab" data-tab="design" data-ovw-statstab="design">This design</button><button type="button" role="tab" aria-selected="${tab === 'schemes'}" class="${tab === 'schemes' ? 'on' : ''}" data-ov="statsTab" data-tab="schemes" data-ovw-statstab="schemes">Schemes · compare</button></div><button type="button" class="xclose" data-ov="closeModal" aria-label="Close">×</button></header>
<div class="rvbody">${tab === 'design' ? designHtml(ov, S) : schemesHtml(ov, S)}</div></div></div>`;
  const body = el.querySelector('.rvbody'); if (body) body.scrollTop = top; const dlg = el.querySelector('[role="dialog"]'); if (dlg && !dlg.contains(document.activeElement)) dlg.focus();
}

// the actions of the panel -> true when the action was one of them
export function runStats(ov, act, d = {}) {
  const R = ov._rv || (ov._rv = {}), keep = () => { const n = ov.modalEl.querySelector('[data-ovw-schemename]'), t = ov.modalEl.querySelector('[data-ovw-schemenote]'); if (n) R.name = n.value; if (t) R.note = t.value; };
  const again = () => { renderStats(ov); return true; }, fail = (e) => { if (!(e instanceof SchemeError)) throw e; R.msg = { kind: 'warn', text: e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.' }; return again(); };
  switch (act) {
    case 'stats': ov.pause(); ov.modal = 'stats'; R.msg = null; R.ask = null; ov.renderBar(); return again();
    case 'statsTab': keep(); ov._rvTab = d.tab === 'schemes' ? 'schemes' : 'design'; R.ask = null; return again();
    case 'statsGo': ov.modal = null; ov.renderModal(); ov.renderBar(); ov.ui.setStage(d.stage); return true;
    case 'schemeSave': { keep(); const SC = schemesOf(ov); try { const s = SC.save(R.name, { note: R.note, stats: statsOf(ov) }); R.msg = { kind: 'ok', text: `Saved as “${s.name}”. The working design goes on from here; the scheme stays as it is now.` }; R.name = ''; R.note = ''; } catch (e) { return fail(e); } return again(); }
    case 'schemeAsk': keep(); R.ask = d.id ? { id: d.id, what: d.what } : null; R.msg = null; return again();
    case 'schemeOpenGo': { const SC = schemesOf(ov); try { SC.requestOpen(d.id); } catch (e) { return fail(e); } const u = new URL(location.href); u.searchParams.set('step', 'overview'); location.replace(u.pathname + u.search); return true; }
    case 'schemeDeleteGo': { const SC = schemesOf(ov); try { SC.remove(d.id); R.msg = { kind: 'ok', text: 'Scheme deleted.' }; } catch (e) { return fail(e); } R.ask = null; return again(); }
    case 'schemeFile': { const SC = schemesOf(ov), s = SC.get(d.id); if (!s) return true; ov.download(`${ov.fileBase()}_${s.name.replace(/[^A-Za-z0-9]+/g, '_')}.scheme.json`, SC.file(d.id), 'application/json'); return true; }
    case 'schemeAdd': { keep(); const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json'; f.onchange = async () => { const file = f.files[0]; if (!file) return; try { const s = schemesOf(ov).addFile(await file.text()); R.msg = { kind: 'ok', text: `Added “${s.name}” from the file.` }; } catch (e) { if (!(e instanceof SchemeError)) throw e; R.msg = { kind: 'warn', text: e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.' }; } renderStats(ov); }; f.click(); return true; }
    default: return false;
  }
}
