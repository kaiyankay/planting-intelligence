// Narrative · 03B Knowledge Transfer, as one sheet read from left to right:
//
//   EXISTING KNOWLEDGE    six kinds of source, each drawn as the thing it is: a record card, a role structure, a planting
//                         plan with its legend, a list of flower visitors, a calendar of a local rule, a designer's remark
//   KNOWLEDGE EXTRACTED   what kind of knowledge was taken from each source, and what state it is in for the plant
//                         followed: a record about the plant, a design proposal, reached by relation, applies by place,
//                         or nothing on record (the thread stops and says so)
//   KNOWLEDGE BASE        the extracted claims filed under one plant
//   DESIGN APPLICATION    the four design uses the knowledge base is called for, each answered from the sources that
//                         hold that kind of knowledge: plant selection, planting composition, ecological considerations,
//                         site-specific decisions. Every source feeds exactly one use.
// A piece of knowledge is written out once: as the source has it on the left, and as the design use reads it on the right.
// The middle names its kind and state only.
// Every sentence about a plant is a record copied by tools/build_data.py from data/knowledge of this repository (claim ids
// are kept in data/knowledge.json). The grouping into four design uses is the page's own illustration of how the knowledge
// base is called; it is not a product feature and no model is called here. The Personal Notebook belongs to page 04.
import { el, r1, glyph, TONE } from './draw.js';
import { sequence, reduced } from './deck.js';
import { head, para } from './chapter.js';

const W = 1440, H = 680, ROW0 = 92, ROWH = 94, AX = 168, AW = 234, AH = 76, NX = 420, LX = 436, LW = 204, BX = 652, PX = 776, PR = 72, QX = 934, QW = 506;
const Y = (i) => ROW0 + i * ROWH, PY = Y(2.5);
const ROWS = [
  { k: 'library', name: 'Plant library', kind: 'Plant attributes and growing requirements' },
  { k: 'literature', name: 'Design literature', kind: 'Spatial function and community design principles' },
  { k: 'recipes', name: 'Detroit planting recipes', kind: 'Plant combinations and planting roles' },
  { k: 'robertson', name: 'Robertson (1929)', kind: 'Plant and insect relations' },
  { k: 'local', name: 'Metro Vancouver', kind: 'Local design constraints' },
  { k: 'survey', name: 'Designer survey', kind: 'Personal experience and preferences' },
];
const STATE_WORD = { record: 'record about the plant', design: 'design proposal', related: 'reached by relation', context: 'applies by place', none: 'nothing on record' };
const APPS = [
  { name: 'Plant selection', ask: 'Will it grow here?', calls: ['library', 'survey'] },
  { name: 'Planting composition', ask: 'What does it do in the mix?', calls: ['literature', 'recipes'] },
  { name: 'Ecological considerations', ask: 'Who does it feed?', calls: ['robertson'] },
  { name: 'Site-specific design decisions', ask: 'What do the local rules allow?', calls: ['local'] },
];
const FIELD = { exposure: 'Exposure', water_drainage: 'Water', mature_height: 'Height', mature_spread: 'Spread', bloom_time: 'Bloom', soil: 'Soil' };
const LOOK = { 'achillea-millefolium': { f: 'Perennial', c: TONE.Cream }, 'taxon:monarda-bradburiana': { f: 'Perennial', c: TONE.Pink }, 'gaultheria-shallon': { f: 'Shrub', c: TONE.Shrub } };
// a raw statement on record ("Source: Plant — value (context).") is cut to its value; curated lines pass through
const tidy = (s) => { s = String(s || ''); const i = s.indexOf('— '); let v = i >= 0 && i < 80 ? s.slice(i + 2) : s; v = v.replace(/\s*\(in cultivation[\s\S]*$/, '').replace(/^[^:]{3,40}:\s*/, '').replace(/\.$/, ''); return v.charAt(0).toUpperCase() + v.slice(1); };
const uniq = (a) => [...new Set(a)];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const shortSrc = (t) => String(t || '').split(/[:(—]/)[0].trim();

export async function mountKnowledge(root) {
  const K = await (await fetch('data/knowledge.json')).json(), C = K.counts; let plant = 0, focus = -1, step = 0;
  root.innerHTML = `<div class="fig kb-fig"><div class="kb-stage" style="width:${W}px;height:${H}px"></div></div>
    <footer class="kb-cap">${head('knowledge', 'cap')}${para('knowledge')}</footer>`;
  const fig = root.querySelector('.kb-fig'), stage = root.querySelector('.kb-stage');
  const svg = el('svg', { class: 'kb-svg', viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' }, stage);
  const html = document.createElement('div'); html.className = 'kb-html'; stage.append(html);

  // ---------------------------------------------------------------------------------- the four parts, named once
  html.insertAdjacentHTML('beforeend', `<div class="kb-h" style="left:0;top:0">Existing knowledge</div><div class="kb-h" data-show="1-" style="left:${LX}px;top:0">Knowledge extracted</div>
    <div class="kb-h mid" data-show="1-" style="left:${PX - 130}px;top:0;width:260px">Knowledge base</div><div class="kb-h" data-show="2-" style="left:${QX}px;top:0">Design application</div>`);
  // ---------------------------------------------------------------------------------- the six sources and their artefacts
  ROWS.forEach((r, i) => { html.insertAdjacentHTML('beforeend', `<div class="kb-src" style="left:0;top:${Y(i) - 22}px;--i:${i}"><div><strong>${r.name}</strong></div></div><div class="kb-art" data-row="${r.k}" style="left:${AX}px;top:${Y(i) - AH / 2}px;width:${AW}px;height:${AH}px;--i:${i}"></div>`); });
  const arts = Object.fromEntries([...html.querySelectorAll('.kb-art')].map((a) => [a.dataset.row, a]));
  // ---------------------------------------------------------------------------------- threads, kinds and the plant
  const gThreads = el('g', { class: 'kb-threads' }, svg), threads = {}, nodes = {};
  ROWS.forEach((r, i) => { const a = (-50 + i * 20) * Math.PI / 180, ex = PX - (PR + 5) * Math.cos(a), ey = PY + (PR + 5) * Math.sin(a), y = Y(i);
    threads[r.k] = el('path', { class: 'kb-thread', 'data-row': r.k, pathLength: 1, d: `M${NX} ${y}H${BX}C${BX + 44} ${y} ${r1(ex - 44)} ${r1(ey)} ${r1(ex)} ${r1(ey)}`, style: `--i:${i}` }, gThreads);
    el('path', { class: 'kb-stub', d: `M${AX + AW} ${y}H${NX - 7}`, style: `--i:${i}` }, gThreads); nodes[r.k] = el('g', { class: 'kb-node', 'data-row': r.k, transform: `translate(${NX} ${y})`, style: `--i:${i}` }, gThreads, '<circle r="6"/><path d="M-3.2 -3.2L3.2 3.2M3.2 -3.2L-3.2 3.2"/>');
    html.insertAdjacentHTML('beforeend', `<div class="kb-claim kb-kind" data-row="${r.k}" style="left:${LX}px;top:${y - 41}px;width:${LW}px;--i:${i}"><b>${r.kind}</b><span></span></div>`); });
  const claims = Object.fromEntries([...html.querySelectorAll('.kb-claim')].map((a) => [a.dataset.row, a]));
  const gPlant = el('g', { class: 'kb-plant', 'data-show': '1-' }, svg); el('circle', { class: 'kb-ring', cx: PX, cy: PY, r: PR + 5 }, gPlant); el('circle', { class: 'kb-disc', cx: PX, cy: PY, r: PR }, gPlant); const gSpec = el('g', {}, gPlant);
  html.insertAdjacentHTML('beforeend', `<div class="kb-name" data-show="1-" style="left:${PX - 130}px;top:${PY + PR + 14}px;width:260px"><strong></strong><em></em></div>
    <div class="kb-pick" data-show="1-" style="left:${PX - 170}px;top:${PY + PR + 74}px;width:340px"><span class="seg" role="group" aria-label="Plant to follow">${K.threads.map((t, i) => `<button type="button" data-plant="${i}" aria-pressed="${i === 0}">${esc(t.common)}</button>`).join('')}</span></div>
    <p class="kb-note" data-show="1-" style="left:${PX - 120}px;top:26px;width:240px">The claims of all six sources, filed under one plant.</p>`);
  // ---------------------------------------------------------------------------------- the four design uses and their answers
  const gCalls = el('g', { class: 'kb-calls', 'data-show': '2-' }, svg), calls = APPS.map((_, i) => el('path', { class: 'kb-call', pathLength: 1, 'data-app': i, style: `--i:${i}` }, gCalls));
  html.insertAdjacentHTML('beforeend', `<div class="kb-apps" data-show="2-" style="left:${QX}px;top:34px;width:${QW}px">${APPS.map((a, i) => `<section class="kb-app" data-app="${i}" style="--i:${i}"><button type="button" class="kb-q" data-app="${i}" aria-pressed="false"><i></i>${a.name}<span class="kb-ask">${a.ask}</span></button><div class="kb-answer" aria-live="polite"></div></section>`).join('')}</div>`);
  const apps = [...html.querySelectorAll('.kb-app')], nameEl = html.querySelector('.kb-name'), qBtns = [...html.querySelectorAll('.kb-q')], pBtns = [...html.querySelectorAll('.kb-pick button')];
  // what belongs to which step (the deck toggles data-on on [data-show])
  [['.kb-threads', '1-'], ['.kb-claim', '1-']].forEach(([s, v]) => stage.querySelectorAll(s).forEach((n) => n.setAttribute('data-show', v)));

  // ---------------------------------------------------------------------------------- the artefacts, drawn from the records
  function artefacts(t) {
    const lib = t.rows.library, recs = (lib.records || []).filter((r, i, a) => a.findIndex((x) => x.field === r.field) === i).slice(0, 3);
    // the source as it is, not its sentences: those are written once, where a design use reads them (right)
    const took = new Set(recs.map((r) => r.field));
    arts.library.innerHTML = `<ul class="fields">${Object.keys(FIELD).map((f) => `<li class="${took.has(f) ? 'on' : ''}"><i></i>${FIELD[f]}</li>`).join('')}</ul><cite>${esc(cut([...new Set(recs.map((r) => shortSrc(r.sourceTitle)))].join(', '), 44))}</cite>`;
    const S = C.structures[0], lit = t.rows.literature, hit = S.roles.findIndex((role) => lit.state !== 'none' && new RegExp(role.split(' ')[0].replace(/s$/, ''), 'i').test(lit.text));
    arts.literature.innerHTML = `<b>${esc(S.name)}</b><ul>${S.roles.map((role, i) => `<li class="${i === hit ? 'on' : ''}"><i></i>${esc(role)}</li>`).join('')}</ul>`;
    const rec = t.rows.recipes, mem = rec.members || [], rn = mem.length ? mem[mem.length > 1 ? 1 : 0].recipeName : 'B beds — Matrix plan', codes = [...new Set(mem.filter((m) => m.recipeName === rn).map((m) => m.legend))], tones = [TONE.Grass2, TONE.Pink, TONE.Gold, TONE.Violet, TONE.Fern, TONE.Cream, TONE.Blue];
    let sw = ''; for (let j = 0, k = 0; j < 3; j++) for (let i = 0; i < 5; i++, k++) { const on = codes.length && (k === 6 || k === 12); sw += `<rect x="${3 + i * 21 + (j % 2) * 6}" y="${3 + j * 21}" width="${j % 2 && i === 4 ? 13 : 19}" height="19" rx="6" fill="${tones[(k * 3 + j) % tones.length]}" fill-opacity="${on ? 0.95 : 0.38}" ${on ? 'stroke="#52634f" stroke-width="1.1"' : ''}/>${on ? `<text x="${12.5 + i * 21 + (j % 2) * 6}" y="${16.5 + j * 21}" text-anchor="middle">${esc(codes[k === 6 ? 0 : codes.length - 1])}</text>` : ''}`; }
    arts.recipes.innerHTML = `<svg viewBox="0 0 114 68" width="114" height="68">${sw}</svg><div><b>${esc(rn.split(' — ')[1] || rn)}</b><span>${C.recipeMembers[rn] || ''} plants, ${esc(rn.split(' — ')[0])}</span><cite>Oudolf Garden Detroit</cite></div>`;
    const rob = t.rows.robertson, n = rob.records ? parseInt(rob.records[0].text, 10) || 0 : 0; let dots = ''; for (let k = 0; k < 50; k++) dots += `<circle cx="${4.5 + (k % 25) * 8.45}" cy="${5 + Math.floor(k / 25) * 10}" r="2.8" class="${k < n ? 'on' : ''}"/>`;
    arts.robertson.innerHTML = `<b>${n ? 'Flower-visitor list' : 'No list for this plant'}</b><svg viewBox="0 0 212 20" width="212" height="20">${dots}</svg><cite>Carlinville, Illinois, c. 1884–1916</cite>`;
    const cal = 'JFMAMJJASOND'.split('').map((m, i) => `<rect x="${i * 17.6}" y="0" width="16.6" height="17" rx="2" class="${i >= 4 && i <= 9 ? 'on' : ''}${i === 9 ? ' half' : ''}"/><text x="${i * 17.6 + 8.3}" y="12.5" text-anchor="middle">${m}</text>`).join('');
    arts.local.innerHTML = `<b>Watering restrictions</b><svg viewBox="0 0 212 18" width="212" height="18">${cal}</svg><cite>Metro Vancouver</cite>`;
    const sv = t.rows.survey, q = sv.records ? sv.records[0] : null;
    const ABOUT = { behaviour_with_others: 'how it behaves beside other plants', maintenance: 'its care', establishment: 'how it establishes' };
    arts.survey.innerHTML = q ? `<b>Written answer</b><q class="about">On ${esc(ABOUT[q.field] || 'using it in planting')}</q><cite>${esc(q.sourceTitle.replace('anonymous survey response', 'respondent'))}</cite>` : `<q class="none">${esc(sv.text)}</q>`;
    for (const k in arts) arts[k].dataset.state = t.rows[k].state;
  }
  function claimText(k, v) {
    if (k === 'local') return v.records ? tidy(v.records[1]?.text || v.records[0].text) : v.text;
    return v.records ? uniq(v.records.slice(0, 3).map((r) => tidy(r.text))).map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join('; ') : v.text;
  }
  function paint() {
    const t = K.threads[plant], look = LOOK[t.id] || { f: 'Perennial', c: TONE.Pink };
    artefacts(t);
    ROWS.forEach((r) => { const v = t.rows[r.k]; for (const n of [threads[r.k], nodes[r.k], claims[r.k]]) n.dataset.state = v.state; claims[r.k].querySelector('span').textContent = STATE_WORD[v.state]; });
    gSpec.innerHTML = glyph({ f: look.f, c: look.c }, PX, PY + PR * 0.62, PR * 1.55, PR * 1.5, 1);
    nameEl.querySelector('strong').textContent = t.common; nameEl.querySelector('em').textContent = t.latin;
    pBtns.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.plant === plant)));
    apps.forEach((sec, i) => { sec.querySelector('.kb-answer').innerHTML = APPS[i].calls.map((k) => { const v = t.rows[k], r = ROWS.find((x) => x.k === k), far = v.state === 'related' || v.state === 'context';
      return `<div class="kb-ans" data-state="${v.state}"><i></i><div><span>${r.name}, ${STATE_WORD[v.state]}</span><b>${esc(claimText(k, v))}</b>${far && v.scope ? `<em>${esc(v.scope)}</em>` : ''}</div></div>`; }).join(''); });
    // a line from the plant's entry to each design use, to where its heading now stands
    apps.forEach((sec, i) => { const y = 34 + sec.offsetTop + 18; calls[i].setAttribute('d', `M${PX + PR + 5} ${PY}C${PX + PR + 60} ${PY} ${QX - 62} ${y} ${QX - 8} ${y}`); });
    light();
  }
  // which design use is being read: its sources stand out on the left; -1 = all four
  function light() { ROWS.forEach((r) => { const on = focus < 0 || APPS[focus].calls.includes(r.k); for (const n of [threads[r.k], nodes[r.k], claims[r.k]]) n.classList.toggle('called', on); });
    apps.forEach((sec, i) => { sec.classList.toggle('dim', focus >= 0 && i !== focus); calls[i].classList.toggle('dim', focus >= 0 && i !== focus); }); qBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === focus))); }
  const swap = () => { root.classList.add('kb-swap'); paint(); requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('kb-swap'))); };
  pBtns.forEach((b) => b.addEventListener('click', (e) => { plant = +b.dataset.plant; mine.onHand?.(); seq.stop(); swap(); if (e.detail) b.blur(); }));
  qBtns.forEach((b, i) => b.addEventListener('click', (e) => { focus = focus === i ? -1 : i; mine.onHand?.(); seq.stop(); light(); if (e.detail) b.blur(); }));

  function fit() {
    // DEVICES (2026-12-14): where the site is read (a phone, an iPad upright) css/devices.css names the size the board is
    // read at (--kb-s); the board keeps it, or the column's width if that is larger, and is swiped sideways where it is wider
    const want = parseFloat(getComputedStyle(fig).getPropertyValue('--kb-s'));
    if (want > 0) { const w0 = fig.clientWidth, ins = stage.offsetLeft; if (!w0) return; const s = Math.max(want, (w0 - 2 * ins) / W), hh = `${Math.ceil(H * s)}px`;
      stage.style.transform = `scale(${s.toFixed(4)})`; if (fig.style.height !== hh) fig.style.height = hh; fig.style.setProperty('--kb-sw', `${Math.ceil(W * s + 2 * ins)}px`); return; }
    if (fig.style.height) { fig.style.height = ''; fig.style.removeProperty('--kb-sw'); }
    const w = fig.clientWidth, h = fig.clientHeight; if (!w || !h) return; const s = Math.min(w / W, h / H); stage.style.transform = `translate(${r1((w - W * s) / 2)}px, ${r1((h - H * s) / 2)}px) scale(${s.toFixed(4)})`; }
  new ResizeObserver(fit).observe(fig); fit(); paint(); document.fonts?.ready?.then(paint);
  const seq = sequence();
  const mine = { onHand: null, counts: C, tail: 900 + APPS.length * 1500 + 700, leave() { seq.stop(); }, layout() { requestAnimationFrame(fit); },
    // step 2 reads the four design uses one after another, each lighting the sources it is answered from, then shows all
    setStep(i, { instant = false, from = 0 } = {}) { step = i; root.dataset.step = i; seq.stop(); focus = -1; light();
      if (i === 2 && !instant && !reduced() && from === 1) seq.run([...APPS.map((_, k) => [900 + k * 1500, () => { focus = k; light(); }]), [900 + APPS.length * 1500, () => { focus = -1; light(); }]]); } };
  return mine;
}
