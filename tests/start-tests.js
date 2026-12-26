// THE START PAGE · run in a browser. Offline: files of this repository only, no model, no server.
//
// Three ways in: two bring a site of the designer's own (Import a site, Choose a site), the third opens the examples of
// the build. A site of the build is an example, not a way in of its own.
//   A. the registry: every example has a space, a seed, a checkpoint that holds a project, and a picture
//   B. the page of a site's own project: three cards, in this order; the examples in their place when asked for
//   C. the page of an example: its own picture opens the finished design, the other example is a link
//   D. an address that asks for an empty project on the site starts one, once
// The pages are opened with store=0 where a project would be written, so the test leaves nothing in this browser.
import { SITES, DEFAULT_SITE, siteOf, siteHref, exampleHref } from '../src/project/sites.js';
import { SPACES } from '../src/project/space.js';
import { SEEDS } from '../src/project/seed.js';

const results = [], info = [];
const T = async (name, fn) => { try { const d = await fn(); results.push({ name, ok: d === true || d === undefined, detail: d === true || d === undefined ? '' : String(d) }); } catch (e) { results.push({ name, ok: false, detail: String(e.stack || e).slice(0, 500) }); } };
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error(`${what}: expected ${y}, got ${x}`); };
const yes = (c, what) => { if (!c) throw new Error('not true: ' + what); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const Q = (s) => new URLSearchParams(s);
const WITH = Object.values(SITES).filter((s) => s.example);

// ---- A. the registry
await T('A1 the two sites of the build each come with one example', () => { eq(WITH.map((s) => s.id), ['ubc-main-mall-s3-5', 'ubc-scarfe-courtyard'], 'sites with an example'); });
await T('A2 every example names a space the application knows and a seed that fills it', () => { for (const s of WITH) { const E = s.example; yes(SPACES[E.space], E.space + ' in space.js'); yes(SEEDS[E.space], E.space + ' in seed.js'); yes(/^[a-z0-9-]+\/$/.test(E.folder), E.folder + ' is one folder'); yes(E.name && E.line && E.image && E.alt, 'name, line, picture and its words'); } });
await T('A3 an example space is never a site\'s own project space, and no two examples share one', () => { const own = Object.values(SITES).map((s) => s.space).filter(Boolean), ex = WITH.map((s) => s.example.space); eq(new Set(ex).size, ex.length, 'distinct'); yes(ex.every((x) => !own.includes(x)), 'apart from the sites\' own spaces'); });
await T('A4 the page of an example space is on that example\'s site', () => { for (const s of WITH) eq(siteOf(Q('project=' + s.example.space)).id, s.id, s.example.space); eq(siteOf(Q('')).id, DEFAULT_SITE, 'no space'); eq(siteOf(Q('project=scarfe')).id, 'ubc-scarfe-courtyard', 'the site\'s own space'); eq(siteOf(Q('project=nothing')).id, DEFAULT_SITE, 'an unknown space'); });
await T('A5 the checkpoint of every example can be read and holds a project of that site', async () => { for (const s of WITH) { const S = SEEDS[s.example.space]; let D = await (await fetch('../' + S.url)).json();
  if (S.scheme) { const sc = D.schemes.find((x) => x.id === S.scheme); yes(sc, `${S.url} holds ${S.scheme}`); eq(D.siteId, s.id, 'the schemes file is of this site'); D = { localStorage: sc.keys }; }
  const K = Object.keys(D.localStorage); yes(K.includes('gp.project.r31.v1'), 'a project record'); yes(K.includes(`gp.composition.${s.id}.v1`) && K.includes(`gp.design.${s.id}.v1`), 'the beds and the planting of ' + s.id); info.push(`${s.example.name}: ${S.url}${S.scheme ? ' › ' + S.scheme : ''}, ${K.length} keys`); } });
await T('A6 the picture of every example is in the repository', async () => { for (const s of WITH) { const im = new Image(); im.src = '../' + s.example.image; await im.decode(); yes(im.naturalWidth >= 800 && Math.abs(im.naturalWidth / im.naturalHeight - 1.6) < 0.01, `${s.example.image}: ${im.naturalWidth} × ${im.naturalHeight}`); } });
await T('A7 in the source tree an example opens at its finished design, and "start empty" asks the site\'s page to start', () => { const S = SITES['ubc-scarfe-courtyard'], M = SITES[DEFAULT_SITE];
  yes(exampleHref(S).endsWith('?project=scarfe-example&step=overview'), exampleHref(S)); yes(exampleHref(M).endsWith('?project=mainmall&step=overview'), exampleHref(M));
  yes(siteHref(S, 'site').endsWith('?project=scarfe&start=site'), siteHref(S, 'site')); yes(siteHref(M, 'site').endsWith('?start=site'), siteHref(M, 'site')); yes(!siteHref(S).includes('start='), 'no start unless asked'); });

// ---- B, C, D. the page itself, in a frame
const frame = document.createElement('iframe'); document.body.append(frame);
const open = async (query, ready = (d) => d.querySelector('#intro [data-intro-entries], #intro [data-intro-examples]')) => { frame.src = '../?' + query; await new Promise((r) => { frame.onload = r; });
  for (let i = 0; i < 200; i++) { await sleep(100); const d = frame.contentDocument; if (d && ready(d, frame.contentWindow)) return d; } throw new Error('the page did not get there: ' + query); };
const cards = (d) => [...d.querySelectorAll('#intro .ways > .way')].map((c) => c.querySelector('h2').textContent);

let d = null;
await T('B1 the Start page of a project shows three ways in: Import a site, Choose a site, Open an example', async () => { d = await open('project=scarfe&intro=1&store=0'); eq(cards(d), ['Import a site', 'Choose a site', 'Open an example'], 'the cards'); eq(d.querySelector('#intro .ways').dataset.ways, '3', 'three'); });
await T('B2 no site of the build is a way in of its own, and no finished design is offered beside the cards', () => { yes(!d.querySelector('#intro .ways [data-start="demo"]'), 'no site card'); yes(!d.querySelector('#intro [data-intro-schemes]') && !d.querySelector('#intro .links [data-example-open]'), 'no other link to an example'); });
await T('B3 Choose a site says that it is not in this build, and starts nothing', async () => { d.querySelector('[data-start="choose"]').click(); await sleep(150); const m = d.querySelector('#intro [data-intro-msg="warn"]'); yes(m && /not available in this build/.test(m.textContent), 'said'); yes(!frame.contentWindow.GP.design.ui.instance().project.started, 'no project started'); });
await T('B4 Open an example shows one picture per example in place of the cards, and the way back', async () => { d.querySelector('[data-intro-examples-open]').click(); await sleep(200); yes(!d.querySelector('#intro .ways'), 'the cards are replaced'); eq([...d.querySelectorAll('#intro .excard')].map((c) => c.dataset.example), WITH.map((s) => s.id), 'the examples'); eq([...d.querySelectorAll('#intro .excard h2')].map((x) => x.textContent), ['UBC Main Mall', 'Scarfe Courtyard'], 'their names'); yes(d.querySelector('[data-intro-examples-back]'), 'a way back'); });
await T('B5 each picture is a link to that example\'s own space; the line under it starts an empty project on the site', () => { const of = (id) => d.querySelector(`#intro .excard[data-example="${id}"]`), sc = of('ubc-scarfe-courtyard'), mm = of(DEFAULT_SITE);
  yes(sc.querySelector('a.extile').getAttribute('href').endsWith('?project=scarfe-example&step=overview'), 'Scarfe picture'); yes(mm.querySelector('a.extile').getAttribute('href').endsWith('?project=mainmall&step=overview'), 'Main Mall picture');
  const here = sc.querySelector(':scope > .link'), there = mm.querySelector(':scope > .link'); eq([here.tagName, here.dataset.start, here.textContent], ['BUTTON', 'demo', 'Start empty on this site'], 'this site: started here'); yes(there.tagName === 'A' && there.getAttribute('href').endsWith('?start=site'), 'the other site: its own page, asked to start'); });
await T('B6 the way back shows the three cards again', async () => { d.querySelector('[data-intro-examples-back]').click(); await sleep(150); eq(cards(d), ['Import a site', 'Choose a site', 'Open an example'], 'the cards'); });
await T('B7 the Tool on Main Mall shows the same three ways in', async () => { d = await open('intro=1&store=0'); eq(cards(d), ['Import a site', 'Choose a site', 'Open an example'], 'the cards'); });

await T('C1 the Scarfe Courtyard Example opens its own space with the finished design: started, five beds', async () => { d = await open('project=scarfe-example&intro=1&examples=1', (dd, w) => dd.querySelector('#intro [data-intro-examples]') && w.GP && w.GP.design && w.GP.design.ui.instance().ws.beds.length > 0); const ui = frame.contentWindow.GP.design.ui.instance(); eq([ui.model.id, ui.example.space, ui.project.started, ui.ws.beds.length], ['ubc-scarfe-courtyard', 'scarfe-example', true, 5], 'site, space, started, beds'); });
await T('C2 there, its own picture is the finished design and the other example is a link', () => { const sc = d.querySelector('#intro .excard[data-example="ubc-scarfe-courtyard"] .extile'), mm = d.querySelector(`#intro .excard[data-example="${DEFAULT_SITE}"] .extile`); eq([sc.tagName, sc.dataset.start, sc.querySelector('small').textContent], ['BUTTON', 'demo', 'The finished design'], 'its own'); eq(mm.tagName, 'A', 'the other'); yes(!d.querySelector('#intro [data-intro-continue]'), 'no "continue" in an example'); });
await T('C3 "start empty" in an example leads to the site\'s own project, never into the example', () => { const l = d.querySelector('#intro .excard[data-example="ubc-scarfe-courtyard"] > .link'); yes(l.tagName === 'A' && l.getAttribute('href').endsWith('?project=scarfe&start=site'), l.getAttribute('href')); });
await T('C4 its picture opens 05 Design Review on the design: 500 plants, every check of the engine passed', async () => { d.querySelector('#intro .excard[data-example="ubc-scarfe-courtyard"] .extile').click(); await sleep(600); const ui = frame.contentWindow.GP.design.ui.instance(); eq(ui.S.step, 'overview', 'the stage'); yes(d.querySelector('#intro').hidden, 'Start is closed');
  for (let i = 0; i < 300 && !(ui.compose && ui.compose.P); i++) await sleep(100); yes(ui.compose && ui.compose.P, 'the composition was read'); const P = ui.compose.P, v = P.verify(); eq([P.plants().length, v.ok, P.stale().length], [500, true, 0], 'plants, checks, stale'); });

await T('D1 an address that asks for it starts an empty project on the site, and the mark leaves the address', async () => { d = await open('project=scarfe&start=site&store=0', (dd, w) => w.GP && w.GP.design && w.GP.design.ui.instance().project.started); const w = frame.contentWindow, ui = w.GP.design.ui.instance(); eq([ui.model.id, ui.project.started, ui.ws.beds.length], ['ubc-scarfe-courtyard', true, 0], 'site, started, no bed'); yes(!new URLSearchParams(w.location.search).has('start'), 'the address: ' + w.location.search); });

frame.remove();
const ok = results.filter((r) => r.ok).length;
document.getElementById('count').textContent = `${ok}/${results.length}`;
document.getElementById('list').innerHTML = results.map((r) => `<div class="${r.ok ? 'ok' : 'no'}">${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.detail ? ' -> ' + r.detail.replace(/</g, '&lt;') : ''}</div>`).join('');
document.getElementById('info').innerHTML = info.map((t) => `<div>${t.replace(/</g, '&lt;')}</div>`).join('');
window.__results = { ok, n: results.length, failed: results.filter((r) => !r.ok), info };
