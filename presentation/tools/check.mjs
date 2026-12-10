// Narrative R1 · self-check in a real browser (headless Chrome through playwright-core).
//   PW_FROM=/path/with/node_modules node tools/check.mjs [outDir] [baseUrl]
// Walks every page and step at 1440 x 900 and 1280 x 720, saves a picture of each, and reports: console and network errors,
// anything visible that leaves the window, keyboard forward and back, the wheel, keys while a control has the focus, replay,
// reduced motion, and the film stage with and without a local file (pass FILM=/path/to/a.mp4 to test with one).
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
const require = createRequire((process.env.PW_FROM || process.cwd()) + '/'), { chromium } = require('playwright-core');
const out = process.argv[2] || 'check-out', base = process.argv[3] || 'http://localhost:8890/';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
const report = [], fail = []; const say = (ok, what, detail = '') => { report.push(`${ok ? 'PASS' : 'FAIL'}  ${what}${detail ? '  ' + detail : ''}`); if (!ok) fail.push(what); };
const state = (p) => p.evaluate(() => ({ id: window.NARRATIVE.scene?.id, step: window.NARRATIVE.step, steps: window.NARRATIVE.scene?.steps }));
const settle = (p, ms = 950) => p.waitForTimeout(ms);

async function open(vp, extra = {}, query = 'auto=0') {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, ...extra }), p = await ctx.newPage(), errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', (e) => errs.push(String(e)));
  p.on('requestfailed', (r) => { if (!r.url().startsWith('blob:')) errs.push('request failed ' + r.url()); });   // a removed local film aborts its own blob p.on('response', (r) => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url()); });
  await p.goto(`${base}?${query}`, { waitUntil: 'networkidle' }); await p.waitForFunction(() => window.NARRATIVE && window.NARRATIVE.scene); await settle(p, 500);
  return { ctx, p, errs };
}
// what is visible and leaves the window, or is cut by its own box
const leaks = (p) => p.evaluate(() => { const root = window.NARRATIVE.scene.root, W = innerWidth, H = innerHeight, bad = [];
  const shown = (el) => { for (let e = el; e && e !== document.body; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .05) return false; } return true; };
  for (const el of root.querySelectorAll('h1, p, strong, b, span, li, text, button, figure, img, em')) { if (!shown(el)) continue; const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const label = `${el.tagName.toLowerCase()}.${(el.getAttribute('class') || '').split(' ')[0]} "${(el.textContent || el.alt || '').trim().slice(0, 34)}"`;
    if (r.right > W + 1 || r.left < -1 || r.bottom > H + 1 || r.top < 0) bad.push(`outside ${label} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
    else if (!(el instanceof SVGElement) && el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') bad.push(`cut ${label}`); }
  return bad; });

for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
  const tag = `${vp.width}x${vp.height}`, { ctx, p, errs } = await open(vp);
  const scenes = await p.evaluate(() => window.NARRATIVE.scenes.map((s) => ({ id: s.id, steps: s.steps })));
  for (let k = 0; k < scenes.length; k++) { await p.keyboard.press(String(k + 1)); await settle(p, 1100); const s = await state(p); say(s.id === scenes[k].id, `${tag} key ${k + 1} opens ${scenes[k].id}`, s.id);
    for (let i = 0; i < scenes[k].steps; i++) { await p.evaluate((n) => window.NARRATIVE.setStep(n), i); await settle(p, 1500); await p.screenshot({ path: `${out}/${tag}_${k + 1}_${scenes[k].id}_${i}.png` });
      const bad = await leaks(p); say(!bad.filter((b) => b.startsWith('outside')).length, `${tag} ${scenes[k].id} step ${i} stays in the window`, bad.join(' | ')); } }
  // keyboard: forward through every step to the end, then all the way back
  await p.keyboard.press('Home'); await settle(p, 1200); const total = scenes.reduce((a, s) => a + s.steps, 0) - 1; const walk = [];
  for (let i = 0; i < total; i++) { await p.keyboard.press('ArrowRight'); await settle(p, 700); const s = await state(p); walk.push(`${s.id}:${s.step}`); }
  let s = await state(p); say(s.id === 'conclusion' && s.step === s.steps - 1, `${tag} ArrowRight walks every step to the end`, `${new Set(walk).size + 1} of ${total + 1} states`);
  for (let i = 0; i < total; i++) { await p.keyboard.press('ArrowLeft'); await settle(p, 700); }
  s = await state(p); say(s.id === 'workflow' && s.step === 0, `${tag} ArrowLeft walks back to the start`, `${s.id}:${s.step}`);
  // the wheel turns one page, and pages snap
  await p.mouse.move(vp.width / 2, vp.height / 2); await p.mouse.wheel(0, vp.height * .6); await settle(p, 1400); s = await state(p); const y = await p.evaluate(() => scrollY);
  say(s.id === 'position' && Math.abs(y - vp.height) < 3, `${tag} the wheel turns to the next page and snaps`, `${s.id} at ${Math.round(y)} px`);
  // a focused control keeps its keys
  await p.focus('.lp-handle'); const before = await p.evaluate(() => document.querySelector('.lp-handle').getAttribute('aria-valuenow')); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await settle(p, 500); s = await state(p);
  const after = await p.evaluate(() => document.querySelector('.lp-handle').getAttribute('aria-valuenow')); say(s.id === 'position' && before !== after, `${tag} keys move the focused handle, not the page`, `${before} m to ${after} m`);
  await p.keyboard.press('Escape'); await p.keyboard.press('ArrowDown'); await settle(p, 1200); s = await state(p); say(s.id === 'tools', `${tag} Esc gives the keys back`, s.id);
  // replay, notes
  await p.keyboard.press('ArrowRight'); await settle(p, 400); await p.keyboard.press('.'); await settle(p, 300); s = await state(p); say(s.step === 0, `${tag} "." replays the page`, `step ${s.step}`);
  await p.keyboard.press('n'); await settle(p, 600); say(await p.evaluate(() => document.querySelector('.notes').classList.contains('open') && document.querySelector('.notes .body').textContent.length > 80), `${tag} N opens the notes`);
  await p.keyboard.press('r'); await settle(p, 300); say(await p.evaluate(() => document.querySelectorAll('.notes .body a').length > 2), `${tag} R shows the sources`); await p.keyboard.press('Escape');
  // autoplay: a page entered by scroll plays its steps and stops on the last
  say(!errs.length, `${tag} no console or network errors`, errs.join(' | ')); await ctx.close();
}
{ const { ctx, p, errs } = await open({ width: 1440, height: 900 }, {}, 'scene=knowledge'); await settle(p, 11000); const s = await state(p); say(s.step === s.steps - 1, 'autoplay runs a page to its last step and stops', `${s.id}:${s.step}`); say(!errs.length, 'autoplay: no errors', errs.join(' | ')); await ctx.close(); }
{ const { ctx, p, errs } = await open({ width: 1440, height: 900 }, { reducedMotion: 'reduce' }, ''); const scenes = await p.evaluate(() => window.NARRATIVE.scenes.map((s) => s.id)); let ok = true, seen = [];
  for (let k = 0; k < scenes.length; k++) { await p.keyboard.press(String(k + 1)); await settle(p, 500); const s = await state(p); seen.push(`${s.id}:${s.step}/${s.steps - 1}`); if (s.id !== scenes[k] || s.step !== s.steps - 1) ok = false; }
  await p.screenshot({ path: `${out}/reduced_llm.png` }); say(ok, 'reduced motion: every page opens on its finished state', seen.join(' ')); say(!errs.length, 'reduced motion: no errors', errs.join(' | ')); await ctx.close(); }
{ const { ctx, p, errs } = await open({ width: 1440, height: 900 }, {}, 'scene=demo&auto=0'); await settle(p, 2500);
  say(await p.evaluate(() => document.querySelector('.dm-stage').dataset.state === 'empty' && document.querySelectorAll('.dm-beds path').length === 11), 'film stage: placeholder with the eleven beds');
  const film = process.env.FILM; if (film && existsSync(film)) { await p.setInputFiles('#demo input[type=file]', film); await settle(p, 1500);
    const v = await p.evaluate(() => { const v = document.querySelector('#demo video'); return { state: document.querySelector('.dm-stage').dataset.state, ready: v.readyState, w: v.videoWidth, d: v.duration }; });
    say(v.state === 'film' && v.ready >= 1 && v.w > 0, 'film stage: a local file loads and can play', JSON.stringify(v)); await p.screenshot({ path: `${out}/demo_film.png` });
    await p.focus('#demo video'); await p.keyboard.press('ArrowRight'); await settle(p, 400); const s = await state(p); say(s.id === 'demo', 'film stage: keys stay with the film while it has the focus', s.id);
    await p.click('#demo [data-act="clear"]'); await settle(p, 300); say(await p.evaluate(() => document.querySelector('.dm-stage').dataset.state === 'empty'), 'film stage: Remove returns to the placeholder'); }
  else report.push('SKIP  film stage with a local file (no FILM given)');
  say(!errs.length, 'film stage: no errors', errs.join(' | ')); await ctx.close(); }
await browser.close();
console.log(report.join('\n')); console.log(`\n${report.filter((r) => r.startsWith('PASS')).length} passed, ${fail.length} failed`); process.exit(fail.length ? 1 : 0);
