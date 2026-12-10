// Narrative R1 · 04 Large Language Model (R3: title, and fewer labels; composition and interaction unchanged). One request, replayed on one real bed of the Main Mall project (B06 Mid Wave North).
// The sentence has two halves. "reduce watering" is a question to the Knowledge Base: the board shows the water records it
// holds for the five plants of the mix, a regional rule, and the thing it does not hold. "planting character" is a question
// to the Tool: the board shows the bed, the mix, its roles, and the same change as a Trial beside the Original.
// The lower band, My Planting Notebook, is a RESEARCH DIRECTION and is labelled so: how the Knowledge Base could grow into
// knowledge the designer maintains. It holds no invented note and no invented knowledge. Every line points at something
// already on the board (the missing soil moisture, the regional rule, a water record, the decision of this replay), and
// the same small sign stands on the board beside that thing.
// The page names the three things the model adds where they happen: natural language interaction (the request),
// knowledge expansion and user-editable knowledge (the Notebook).
//
// REPLAY, NOT A MODEL CALL. Plants, positions, counts, shares, heights and water records are read from data/*.json
// (tools/build_data.py). The proposal itself (replace one member with another already in the mix) and the designer's note are
// written for this board and are marked as an example; nothing here claims a saving.
import { sceneModel, section, glyph } from '../tool/forms.js';
import { sequence, reduced } from './deck.js';
import { every } from './clock.js';
import { r1 } from './draw.js';
import { mainMall } from './site.js';

const ASK = [['', 'Can we '], ['k', 'reduce watering'], ['', ' without losing the '], ['t', 'planting character'], ['', '?']];
const ASK_LEN = ASK.reduce((n, s) => n + s[1].length, 0);
const WATER = ['dry', 'average', 'moist', 'wet'];
const OUT = "taxon:persicaria-amplexicaulis-firetail", IN = 'achillea-millefolium';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function mountLLM(root) {
  const [K, M] = await Promise.all([fetch('data/knowledge.json').then((r) => r.json()), mainMall()]);
  const F = M.focus, bed = M.beds.find((b) => b.id === F.bed), mix = K.mix, mem = mix.members;
  const colour = Object.fromEntries(F.species.map((s) => [s.id, s.colour])), count = Object.fromEntries(F.species.map((s) => [s.id, s.count]));
  const outM = mem.find((m) => m.id === OUT), inM = mem.find((m) => m.id === IN), total = F.plants.length;

  // ------------------------------------------------------------------ the two mixes, drawn by the Tool's own section()
  const asMembers = (list) => list.map((m) => ({ id: m.id, name: m.common, growthForm: m.growthForm, heightM: m.heightMaxM, share: m.share }));
  const model = (list) => { const S = sceneModel(asMembers(list)); S.ps.forEach((p) => { p.c = colour[p.id] || p.c; }); return S; };
  const trialList = mem.filter((m) => m.id !== OUT).map((m) => (m.id === IN ? { ...m, share: m.share + outM.share } : m));
  const S0 = model(mem), S1 = model(trialList);
  const roles = [...new Set(mem.map((m) => m.role))], roleShare = (list, r) => list.filter((m) => m.role === r).reduce((a, m) => a + m.share, 0);
  const tallest = (list) => list.reduce((a, m) => (m.heightMaxM > a.heightMaxM ? m : a));
  const bar = (list) => roles.map((r) => `<span class="lm-role" style="flex:${roleShare(list, r)}"><span class="segs">${list.filter((m) => m.role === r).map((m) => `<i style="flex:${m.share};background:${colour[m.id]}" title="${esc(m.common)} ${m.share} %"></i>`).join('')}</span><b>${esc(r)} <span class="num">${roleShare(list, r)} %</span></b></span>`).join('');

  // ------------------------------------------------------------------ the bed in plan: every plant where the design has it
  const ring = bed.ring, n = ring.length, mx = ring.reduce((a, p) => a + p[0], 0) / n, my = ring.reduce((a, p) => a + p[1], 0) / n;
  let sxx = 0, syy = 0, sxy = 0; for (const [x, y] of ring) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my); }
  const ang = -0.5 * Math.atan2(2 * sxy, sxx - syy), ca = Math.cos(ang), sa = Math.sin(ang), k = 10;
  const T = ([x, y]) => [((x - mx) * ca - (y - my) * sa) * k, ((x - mx) * sa + (y - my) * ca) * k];
  const R = ring.map(T), xs = R.map((p) => p[0]), ys = R.map((p) => p[1]), pad = 8;
  const vb = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad];
  const outIdx = F.species.findIndex((s) => s.id === OUT), inSp = F.species.find((s) => s.id === IN), order = F.plants.map((p, i) => i).sort((a, b) => F.species[F.plants[a][2]].r - F.species[F.plants[b][2]].r);
  let dots = '', marks = '';
  for (const i of order) { const p = F.plants[i], sp = F.species[p[2]], [x, y] = T(p), swap = p[2] === outIdx;
    dots += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(sp.r * k * (swap ? 1 : .92))}" fill="${sp.colour}"${swap ? ` class="lm-swap" style="--to:${inSp.colour};--r1:${r1(inSp.r * k)}px"` : ''}/>`;
    if (swap) marks += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(sp.r * k + 3.2)}" class="lm-flag"/>`; }
  const planSvg = `<svg viewBox="${vb.map(r1).join(' ')}" role="img" aria-label="Plan of bed B06 Mid Wave North: ${total} plants where the design has them">
    <path class="lm-bed" d="${R.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join('')}Z"/><g class="lm-dots">${dots}</g><g>${marks}</g>
    <g class="lm-scale" transform="translate(${r1(vb[0] + pad)} ${r1(vb[1] + vb[3] - 5)})"><path d="M0 0h50M0 -3v6M50 -3v6"/><text x="56" y="3.5">5 m</text></g></svg>`;

  // ------------------------------------------------------------------ water on record, one strip per plant
  const srcs = new Set(); let nRec = 0;
  const rows = mem.map((m, i) => { const by = Object.fromEntries(WATER.map((w) => [w, 0])); let wide = false; m.water.forEach((w) => { srcs.add(w.source); nRec++; w.labels.forEach((l) => { if (l in by) by[l]++; else if (l === 'wide_range') wide = true; }); });
    const top = Math.max(...Object.values(by), 1), only = m.id === OUT;
    return `<div class="lm-w" style="--i:${i}" data-member="${esc(m.id)}"${only ? ' data-flag' : ''}>
      <svg class="g" viewBox="-16 -16 32 32" aria-hidden="true">${glyph({ f: S0.ps[i].f, c: colour[m.id] }, 0, 0, 27, 0, i, true)}</svg>
      <div class="nm"><strong>${esc(m.common)}</strong><em class="latin">${esc(m.latin.length > 26 ? m.latin.replace(/^(\w)\w+ /, '$1. ') : m.latin)}</em></div>
      <div class="strip${wide ? ' wide' : ''}">${WATER.map((w) => `<i${by[w] ? ` style="--a:${r1(.38 + .62 * by[w] / top)}"` : ' class="off"'} title="${w}: ${by[w]} of ${m.water.length} records"></i>`).join('')}</div>
      <div class="src num">${m.water.length} ${m.water.length === 1 ? 'record' : 'records'}${only ? '<b>moist to wet only</b>' : m.drought.length ? `<span>drought tolerance ${esc(m.drought[0].level)}</span>` : ''}</div></div>`; }).join('');
  const rule = K.localRules.find((r) => r.claim === 'mvw:trees-shrubs-flowers'), period = K.localRules.find((r) => r.claim === 'mvw:restriction-period');

  const sign = (k, body) => `<svg class="lm-mk ${k}" viewBox="0 0 16 16" aria-hidden="true">${body}</svg>`;
  // signs of the three ways the model extends the Tool; the Notebook's signs stand again on the board beside what they act on
  const MK = { ask: sign('ask', '<path d="M2.5 3.5h11v7h-6l-3 2.6v-2.6h-2z"/>'), route: sign('route', '<path d="M2 8h4.5M6.5 8l3.5-4h3.5M6.5 8l3.5 4h3.5"/>'), prop: sign('prop', '<path d="M2.5 3.5h4.6v9h-4.6zM8.9 3.5h4.6v9h-4.6z"/><path class="d" d="M10.2 8h2"/>'), ext: sign('ext', '<path d="M2.5 2.5h6.5v11h-6.5zM6.5 8h7.5M11.6 5.6L14 8l-2.4 2.4"/>'), org: sign('org', '<path d="M2.5 4h11M2.5 8h11M2.5 12h11"/>'), add: sign('add', '<circle cx="8" cy="8" r="6.3"/><path d="M8 5v6M5 8h6"/>'),
    ok: sign('ok', '<circle cx="8" cy="8" r="6.3"/><path d="M5.1 8.2l2 2.1L11 6"/>'), pen: sign('pen', '<path d="M2.8 13.2l.7-2.8 7-7 2.1 2.1-7 7zM9.3 4.6l2.1 2.1"/>'), me: sign('me', '<circle cx="8" cy="8" r="6.3"/><circle class="f" cx="8" cy="8" r="2.5"/>') };
  const mk = (k, show) => `<span class="lm-at" data-show="${show}">${MK[k]}</span>`;

  root.innerHTML = `
    <div class="head"><h1>Large Language Model</h1><p class="sub">The Web Tool and the Knowledge Base work without a model. The model extends them in three ways.</p></div>
    <div class="lm">
      <div class="lm-ask">
        <div class="lm-composer" role="img" aria-label="Request: Can we reduce watering without losing the planting character?"><p class="lm-q" aria-hidden="true"></p><i class="lm-send" aria-hidden="true"></i></div><span class="lm-tag">Replay</span></div>
      <svg class="lm-threads" aria-hidden="true"><path class="k"/><path class="t"/></svg>

      <section class="lm-col lm-tool" aria-label="In the Web Tool">
        <header><strong>Web Tool</strong><span class="lm-tag" data-show="3-">Illustrative trial</span>
          <span class="seg" role="group" aria-label="Design state"><button type="button" data-view="original" aria-pressed="true">Original</button><button type="button" data-view="trial" aria-pressed="false" disabled>Trial</button></span></header>
        <div class="lm-plan">${planSvg}</div>
        <div class="lm-sec"><div data-v="original">${section(S0)}</div><div data-v="trial">${section(S1)}</div></div>
        <div class="lm-bar" data-show="2-"><div data-v="original">${bar(mem)}</div><div data-v="trial">${bar(trialList)}</div></div>
        <div class="lm-op" data-show="3-">
          <p class="what"><b>Replace</b> ${esc(outM.common)} <i class="to"></i> ${esc(inM.common)}<span class="num">${count[OUT]} of ${total} plants</span>${mk('me', '5-')}</p>
          <ul><li>Roles stay ${roles.map((r) => roleShare(mem, r)).join(' / ')}</li><li>Mix of ${mem.length} becomes ${trialList.length}</li><li class="mine">Tallest ${tallest(mem).heightMaxM.toFixed(1)} m becomes ${tallest(trialList).heightMaxM.toFixed(1)} m</li></ul>
          <span class="acts"><button type="button" class="pill" data-act="discard">Discard</button><button type="button" class="pill go" data-act="apply">Apply</button></span>
        </div>
      </section>

      <section class="lm-col lm-know" aria-label="In the Knowledge Base">
        <header data-show="1-"><strong>Knowledge Base</strong></header>
        <div class="lm-scalehead" data-show="1-"><span></span><span></span><div>${WATER.map((w) => `<i>${w}</i>`).join('')}</div><span>${mk('org', '4-')}</span></div>
        <div class="lm-rows" data-show="1-">${rows}</div>
        <div class="lm-ctx" data-show="1-">
          <p data-state="context"><i class="node"></i><span><b>Metro Vancouver, Stage 1.</b> Flower beds may be watered any day by hand, soaker hose or drip. Sprinklers 5 to 9 am. May 1 to October 15.</span>${mk('ok', '5-')}</p>
          <p data-state="none"><i class="node"></i><span><b>Soil moisture of this bed.</b> Not recorded. Stated, not guessed.</span>${mk('add', '4-')}</p>
        </div>
      </section>

      <div class="lm-note">
        <div class="lm-nh now"><span class="lm-tag">In the Tool, replayed here</span></div>
        <div class="lm-nh nb" data-show="4-"><strong>My Planting Notebook</strong><span class="lm-tag warm">Research direction</span></div>
        <section class="lm-way-c">
          <h3>Natural language interaction</h3>
          <p style="--i:0" data-show="0-">${MK.ask}<b>Ask</b> in the designer’s own words</p>
          <p style="--i:0" data-show="1-">${MK.route}<b>Route</b> each half of the request to what can answer it</p>
          <p style="--i:0" data-show="3-">${MK.prop}<b>Propose</b> an editable trial; the designer applies it</p>
        </section>
        <section class="lm-grow" data-show="4-">
          <h3>Knowledge expansion</h3>
          <p style="--i:0">${MK.ext}<b>Extract</b> claims from a new source, with the source</p>
          <p style="--i:1">${MK.org}<b>Organise</b> the five plants’ records by question</p>
          <p style="--i:2">${MK.add}<b>Supplement</b> the gap: soil moisture of this bed</p>
        </section>
        <section class="lm-own" data-show="5-">
          <h3>User-editable knowledge</h3>
          <p style="--i:0">${MK.ok}<b>Review</b> what the model brings, before it is kept</p>
          <p style="--i:1">${MK.pen}<b>Edit</b> a record, kept beside its source</p>
          <p style="--i:2">${MK.me}<b>Add experience</b> ${esc(outM.common.replace(/^Persicaria /, ''))} replaced by ${esc(inM.common)}, ${esc(bed.name.split(' ')[0])}</p>
        </section>
      </div>
    </div>`;

  const q = root.querySelector('.lm-q'), lm = root.querySelector('.lm'), seq = sequence(), threads = root.querySelector('.lm-threads');
  const views = [...root.querySelectorAll('.lm-tool .seg button')], applyBtn = root.querySelector('[data-act="apply"]'), discardBtn = root.querySelector('[data-act="discard"]');
  let typed = ASK_LEN, typeTimer = null, step = 0;

  function paintAsk(nChars) { let left = nChars, h = ''; for (const [cls, text] of ASK) { const part = text.slice(0, Math.max(0, left)); left -= text.length; if (!part) break; h += cls ? `<mark class="${cls}">${esc(part)}</mark>` : esc(part); }
    q.innerHTML = h + (nChars < ASK_LEN ? '<i class="caret"></i>' : ''); }
  function type(instant) { typeTimer?.cancel?.(); if (instant) { typed = ASK_LEN; paintAsk(typed); route(); return; } typed = 0; paintAsk(0);
    typeTimer = every(26, () => { typed = Math.min(ASK_LEN, typed + 1); paintAsk(typed); if (typed >= ASK_LEN) { typeTimer.cancel(); route(); } }); }

  // the two halves of the sentence, each led to the side that answers it
  function route() { const box = lm.getBoundingClientRect(); if (!box.width) return; threads.setAttribute('viewBox', `0 0 ${r1(box.width)} ${r1(box.height)}`);
    for (const [cls, sel] of [['k', '.lm-know header strong'], ['t', '.lm-tool header strong']]) { const m = q.querySelector(`mark.${cls}`), to = root.querySelector(sel), p = threads.querySelector(`path.${cls}`); if (!m || !to) { p.removeAttribute('d'); continue; }
      const a = m.getBoundingClientRect(), b = to.getBoundingClientRect(), x0 = a.left + a.width / 2 - box.left, y0 = a.bottom + 6 - box.top, x1 = b.left + b.width / 2 - box.left, y1 = b.top - 6 - box.top, ym = y0 + (y1 - y0) * .46, r = Math.min(9, Math.abs(x1 - x0) / 2, (y1 - y0) / 4), dir = x1 < x0 ? -1 : 1;
      // a drafting lead: down from the words, across, down to the side that answers them
      p.setAttribute('d', `M${r1(x0)} ${r1(y0)}V${r1(ym - r)}q0 ${r1(r)} ${r1(dir * r)} ${r1(r)}H${r1(x1 - dir * r)}q${r1(dir * r)} 0 ${r1(dir * r)} ${r1(r)}V${r1(y1)}`); p.setAttribute('pathLength', 1); } }
  addEventListener('resize', route);

  function view(v) { root.dataset.view = v; views.forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v ? 'true' : 'false')); }
  function decided(d) { root.dataset.decided = d || ''; applyBtn.textContent = d === 'apply' ? 'Applied' : 'Apply'; }
  views.forEach((b) => b.addEventListener('click', () => { if (!b.disabled) view(b.dataset.view); }));
  applyBtn.addEventListener('click', () => { view('trial'); decided('apply'); });
  discardBtn.addEventListener('click', () => { view('original'); decided(''); });

  function setStep(i, { instant = false, from = 0 } = {}) {
    step = i; seq.stop(); const still = instant || reduced();
    views[1].disabled = i < 3;
    if (i === 0) { view('original'); decided(''); }
    else { if (typed < ASK_LEN) type(true); if (i < 3) { view('original'); decided(''); } }
    root.querySelector('.lm-rows .lm-w[data-member="achillea-millefolium"]')?.classList.toggle('editable', i >= 5);
    if (i === 3) { decided(''); seq.run([[still ? 0 : 900, () => view('trial')]], still); }
    if (i >= 4) { view('trial'); seq.run([[still ? 0 : 500, () => decided('apply')]], still); }
    requestAnimationFrame(route);
  }
  paintAsk(ASK_LEN);
  document.fonts?.ready?.then(route);
  return { setStep, dwell: [2600, 4600, 3400, 5200, 4200], enter() { type(reduced()); }, replay() { type(reduced()); }, leave() { typeTimer?.cancel(); seq.stop(); if (typed < ASK_LEN) { typed = ASK_LEN; paintAsk(typed); } } };
}
