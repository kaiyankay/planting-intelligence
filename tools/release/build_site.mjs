// PLANTING INTELLIGENCE · the public site (GitHub Pages), built from this repository as it is checked out.
//
//     node tools/release/build_site.mjs            -> dist/
//
// The Pages workflow (.github/workflows/deploy-pages.yml) runs `npm ci && npm run build` and publishes dist/. This script is
// that build. It copies; it computes nothing about a design.
//
//   /            the Tool: index.html and what it loads at runtime (src, assets, data, vendor, the offline fixtures, the few
//                documents it links). Development material (docs, tests, tools, labs, trials, lab) is not published.
//   /example/    the UBC Main Mall Example: index.html again, with <html data-space="mainmall"> and <base href="../">. Same code,
//                same files; src/project/seed.js fills its own project space from data/examples/ubc-main-mall/project.json.
//   /<folder>/   every further site of the build (src/project/sites.js: a site with a project space and a folder, such as
//                /scarfe/): index.html again, with <html data-space="…"> and <base href="../">, its own site files preloaded.
//                A site added to the registry is published by this loop; nothing here names one.
//   /<example>/  the example of such a site (sites.js `example`, such as /scarfe-example/): index.html once more, in the example's
//                own project space, which seed.js fills from the design the site comes with.
//   /about/      the introduction (about/, made from the Narrative): its own page, its own files. It was served at /presentation/
//                until 2026-12-13; that address forwards here, query and #chapter kept.
//                Its development material (tools/, the .md notes) is not published, and neither is img/local/, the vendor
//                material shown in the room only (about/img/local/README.md): page 03A then shows its redrawn figures.
//   /archive/v4.3/  the V4.3 website that was published here until 2026-12-10 (archive/site-v4.3/), unchanged. Its old addresses
//                (/plants/, /knowledge/, /about/ …) forward to it. /a2/ and /video.html stay where they were.
//
// A DEVELOPMENT PREVIEW · PREVIEW=dev node tools/release/build_site.mjs
// The same build for another address on the same github.io origin (a preview repository). Every application page is marked
// <html data-preview="dev">, so it keeps its projects apart from the released site in the browser's storage (space.js), and
// is marked noindex. The V4.3 archive and any file over 50 MB (the film) are left out; preview.json says what was built.
//
// Never published, whatever is in the checkout: a private knowledge layer (data/knowledge/private/), a secrets file (.env*),
// anything that looks like an API key. The public layer list leaves out every layer marked private.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const ROOT = process.cwd(), OUT = join(ROOT, 'dist');
const PREVIEW = process.env.PREVIEW || null;
if (PREVIEW && !/^[a-z0-9-]{1,24}$/.test(PREVIEW)) throw new Error('PREVIEW: a short name in a-z, 0-9 and - is expected');
const say = (...a) => console.log(...a);
const SKIP = (p) => /(^|[\\/])(\.DS_Store|__pycache__|\.env[^\\/]*|private)([\\/]|$)/.test(p) && !/\.env\.example$/.test(p);
const copy = (from, to = from) => {
  const src = join(ROOT, from); if (!existsSync(src)) throw new Error('missing: ' + from);
  cpSync(src, join(OUT, to), { recursive: true, filter: (p) => !SKIP(relative(ROOT, p)) });
};
const write = (to, text) => { const p = join(OUT, to); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text); };
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p]; });

rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT);

// ---- a faster first opening. The Tool is plain ES modules: a browser finds them one level of imports at a time, a round trip per
// level (about 4 s on GitHub Pages before anything can run). Every module app.js imports statically is listed in the page as a
// modulepreload, so they are all requested at once; the site files it reads first are preloaded too. Nothing else changes: the
// same files, the same code, the same order of execution. A dynamic import() stays lazy.
const IMPORTMAP = { three: 'vendor/three/three.module.js', 'three/addons/': 'vendor/three/addons/' };
function moduleGraph(entry) {
  const seen = new Set(), order = [], todo = [entry];
  while (todo.length) { const f = todo.shift(); if (seen.has(f)) continue; seen.add(f); order.push(f);
    const text = readFileSync(join(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
    for (const m of text.matchAll(/^[ \t]*(?:import|export)\s*(?:[\w$*{}\s,]*?\s*from\s*)?['"]([^'"\n]+)['"]/gm)) { const spec = m[1]; let to = null;      // a static import starts a line in this code
      if (spec.startsWith('.')) to = join(dirname(f), spec).split(sep).join('/');
      else if (spec in IMPORTMAP) to = IMPORTMAP[spec];
      else { const k = Object.keys(IMPORTMAP).find((p) => p.endsWith('/') && spec.startsWith(p)); if (k) to = IMPORTMAP[k] + spec.slice(k.length); }
      if (!to) throw new Error(`${f}: import of "${spec}" is not resolved by the build's import map`);
      if (!existsSync(join(ROOT, to))) throw new Error(`${f}: imports ${spec}, and ${to} does not exist`);
      if (!seen.has(to)) todo.push(to); } }
  return order;
}
const MODULES = moduleGraph('src/site/app.js');
const MAIN_MALL_DATA = ['data/main-mall/v1.1/site.json', 'data/main-mall/terrain.bin', 'data/main-mall/sun.bin'];
const preloadOf = (data) => [...MODULES.map((m) => `<link rel="modulepreload" href="${m}">`), ...data.map((d) => `<link rel="preload" href="${d}" as="fetch" crossorigin>`)].join('\n');
const withPreload = (html, data = MAIN_MALL_DATA) => { if (!/<\/script>\s*<\/head>/.test(html)) throw new Error('index.html: the import map is expected last in <head>'); return html.replace(/<\/head>/, `${preloadOf(data)}\n</head>`); };

// ---- the Tool
for (const p of ['index.html', 'src', 'assets', 'data', 'vendor', 'tests/fixtures']) copy(p);
// the published Tool keeps its project under its own store namespace (space.js): the development previews on the same
// github.io origin saved projects, mixes and palettes under the same keys, and the released Tool must not read them
{ const t = readFileSync(join(OUT, 'index.html'), 'utf8'), u = t.replace(/<html([^>]*)>/, (m, a) => `<html${a} data-store="pi">`); if (u === t) throw new Error('index.html: no <html> element'); write('index.html', withPreload(u)); }
// the documents the Tool links or reads at runtime (footer, Site Setup, 02 templates, the AI notice, the 02 demo context)
for (const p of ['docs/main-mall/SOURCE_MANIFEST.md', 'docs/phase-02/PLANTABLE_AUDIT.md', 'docs/phase-02/templates', 'docs/phase-02-1/CLASSIFICATION_STUDY.md',
  'docs/phase-02-1/demo/main-mall-demo-context.json', 'docs/phase-02-2/API_SETUP.md']) copy(p);
// the public layer list: a layer marked private is never in the published tree, so the list does not name it either
{ const f = 'data/knowledge/layers.json', d = JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
  d.layers = (d.layers || []).filter((L) => (L.visibility || 'public') === 'public'); d.note = (d.note || '') + ' Public build: private layers are left out of this list.';
  write(f, JSON.stringify(d, null, 1) + '\n'); }

// ---- the Example: the same page, its own project space
{ const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
  let ex = html.replace(/<html([^>]*)>/, (m, a) => `<html${a} data-space="mainmall">`)
    .replace(/<head>/, '<head>\n<base href="../">')
    .replace(/<title>[^<]*<\/title>/, '<title>Planting Intelligence · UBC Main Mall Example</title>');
  if (!/data-space="mainmall"/.test(ex) || !/<base href="\.\.\/">/.test(ex)) throw new Error('index.html: the Example could not be made from it');
  write('example/index.html', withPreload(ex)); }

// ---- every further site of the build: the same page in the site's own project space, and the document of its sources
const { SITES } = await import(pathToFileURL(join(ROOT, 'src/project/sites.js')).href);
const SITE_PAGES = [];
for (const s of Object.values(SITES)) { if (!s.space || !s.folder) continue;
  const html = readFileSync(join(ROOT, 'index.html'), 'utf8'), folder = s.folder.replace(/\/+$/, '');
  if (!/^[a-z0-9-]+$/.test(folder) || !/^[a-z0-9-]+$/.test(s.space)) throw new Error(`sites.js: ${s.id} has a folder or a space the build cannot write`);
  for (const f of ['site.json', 'terrain.bin', 'sun.bin']) if (!existsSync(join(ROOT, s.data, f))) throw new Error(`sites.js: ${s.id} has no ${s.data}${f}`);
  const page = html.replace(/<html([^>]*)>/, (m, a) => `<html${a} data-space="${s.space}">`)
    .replace(/<head>/, '<head>\n<base href="../">')
    .replace(/<title>[^<]*<\/title>/, `<title>Planting Intelligence · ${s.name}</title>`);
  if (!page.includes(`data-space="${s.space}"`) || !/<base href="\.\.\/">/.test(page)) throw new Error(`index.html: the page of ${s.id} could not be made from it`);
  write(folder + '/index.html', withPreload(page, ['site.json', 'terrain.bin', 'sun.bin'].map((f) => s.data + f)));
  if (s.sources) copy(s.sources);
  SITE_PAGES.push('/' + folder + '/'); }

// ---- the example of a site: the same page again, in the example's own project space (sites.js `example`, seed.js). Main Mall's is
// example/, written above; every other one is written here. The build stops when an example names a space, a seed, a checkpoint
// file or a picture that is not there, so a published Start page never offers an example that cannot open.
{ const { SEEDS } = await import(pathToFileURL(join(ROOT, 'src/project/seed.js')).href), { SPACES } = await import(pathToFileURL(join(ROOT, 'src/project/space.js')).href);
  for (const s of Object.values(SITES)) { const E = s.example; if (!E) continue;
    const folder = String(E.folder || '').replace(/\/+$/, ''), seed = SEEDS[E.space];
    if (!/^[a-z0-9-]+$/.test(folder) || !/^[a-z0-9-]+$/.test(E.space || '')) throw new Error(`sites.js: the example of ${s.id} has a folder or a space the build cannot write`);
    if (!SPACES[E.space] || !seed) throw new Error(`sites.js: the example of ${s.id} names the space "${E.space}", which space.js or seed.js does not know`);
    if (!existsSync(join(ROOT, seed.url))) throw new Error(`seed.js: ${seed.url} (the example of ${s.id}) does not exist`);
    if (!E.image || !existsSync(join(ROOT, E.image))) throw new Error(`sites.js: the picture of the example of ${s.id} (${E.image}) does not exist`);
    if (folder === 'example') continue;      // the UBC Main Mall Example, written above
    const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const page = html.replace(/<html([^>]*)>/, (m, a) => `<html${a} data-space="${E.space}">`)
      .replace(/<head>/, '<head>\n<base href="../">')
      .replace(/<title>[^<]*<\/title>/, `<title>Planting Intelligence · ${SPACES[E.space]}</title>`);
    if (!page.includes(`data-space="${E.space}"`) || !/<base href="\.\.\/">/.test(page)) throw new Error(`index.html: the example page of ${s.id} could not be made from it`);
    write(folder + '/index.html', withPreload(page, ['site.json', 'terrain.bin', 'sun.bin'].map((f) => s.data + f)));
    SITE_PAGES.push('/' + folder + '/'); } }

// ---- the introduction: its own page, without its development material and without the vendor material
{ const P = join(ROOT, 'about');
  if (!existsSync(join(P, 'index.html'))) throw new Error('missing: about/index.html');
  cpSync(P, join(OUT, 'about'), { recursive: true, filter: (p) => { const r = relative(P, p).split(sep).join('/');
    return !SKIP(relative(ROOT, p)) && !/^(tools|img\/local)(\/|$)/.test(r) && !/\.(md|ps1|command)$/i.test(r) && !/(^|\/)\.gitignore$/.test(r); } }); }

// the introduction's old address: a link already sent keeps working, with its query and its #chapter
write('presentation/index.html', `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Moved · Planting Intelligence</title>\n<meta name="robots" content="noindex">\n<link rel="canonical" href="../about/">\n<meta http-equiv="refresh" content="0; url=../about/">\n<script>location.replace('../about/' + location.search + location.hash)</script></head>\n<body><p>The introduction is now at <a href="../about/">/about/</a>.</p></body></html>\n`);

// ---- the V4.3 website, archived; its addresses keep working
const OLD = join(ROOT, 'archive/site-v4.3');
if (existsSync(OLD) && !PREVIEW) {
  for (const n of readdirSync(OLD)) if (!['a2', 'video.html', 'README.md', 'BUILD.md'].includes(n)) copy(join('archive/site-v4.3', n), join('archive/v4.3', n));
  copy('archive/site-v4.3/a2', 'a2'); copy('archive/site-v4.3/video.html', 'video.html');
  const stub = (to, target) => write(to, `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Moved · Planting Intelligence</title>\n<meta name="robots" content="noindex">\n<meta http-equiv="refresh" content="0; url=${target}">\n<script>location.replace(${JSON.stringify(target)} + location.search + location.hash);</script>\n</head><body><p>This page of the V4.3 website is archived at <a href="${target}">${target}</a>. The current Planting Intelligence is at <a href="${'../'.repeat(to.split('/').length - 1) || './'}">the Tool</a>.</p></body></html>\n`);
  for (const p of walk(OLD)) { const rel = relative(OLD, p).split(sep).join('/');
    if (!rel.endsWith('.html') || rel === 'index.html' || rel === 'video.html' || rel.startsWith('a2/') || existsSync(join(OUT, rel))) continue;
    stub(rel, '../'.repeat(rel.split('/').length - 1) + 'archive/v4.3/' + rel); }
}

// ---- site files
write('.nojekyll', '');
write('404.html', `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Not found · Planting Intelligence</title>\n<meta name="robots" content="noindex">\n<style>body{font:15px/1.55 system-ui,sans-serif;margin:12vh auto;max-width:560px;padding:0 24px;color:#26362d}a{color:#3F5A35}</style></head>\n<body><h1>Page not found</h1><p>Planting Intelligence has two addresses:</p><ul><li><a href="/planting-intelligence/">The Tool</a>: start your own design.</li><li><a href="/planting-intelligence/example/">UBC Main Mall Example</a>: the finished design, open to explore and edit.</li></ul><p>The earlier V4.3 website is archived at <a href="/planting-intelligence/archive/v4.3/">/archive/v4.3/</a>.</p></body></html>\n`);
let commit = process.env.GITHUB_SHA || null; try { commit = commit || execSync('git rev-parse HEAD', { cwd: ROOT }).toString().trim(); } catch { /* not a checkout */ }
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
write('release.json', JSON.stringify({ product: 'Planting Intelligence', version: pkg.version, commit, built: new Date().toISOString(),
  tool: 'https://kaiyankay.github.io/planting-intelligence/', example: 'https://kaiyankay.github.io/planting-intelligence/example/',
  about: 'https://kaiyankay.github.io/planting-intelligence/about/',
  exampleCheckpoint: 'cf_final_main_mall (sha1 1caaebb8c9d665d077b5d3a5f1d5f5b93070fb9a)', liveAI: 'not available on this site: it needs the local backend (tools/ai_backend)' }, null, 1) + '\n');

// ---- a development preview: marked, kept out of search, without the heavy files
if (PREVIEW) { const pages = ['index.html', 'example/index.html', ...SITE_PAGES.map((p) => p.replace(/^\/|\/$/g, '') + '/index.html')], leftOut = [];
  for (const f of pages) { const h0 = readFileSync(join(OUT, f), 'utf8'), h1 = h0.replace(/<html([^>]*)>/, (m, a) => `<html${a} data-preview="${PREVIEW}">`).replace(/<head>/, '<head>\n<meta name="robots" content="noindex">');
    if (!h1.includes(`data-preview="${PREVIEW}"`) || !h1.includes('noindex')) throw new Error(f + ': the preview mark could not be written'); write(f, h1); }
  for (const p of walk(OUT)) if (statSync(p).size > 50 * 1048576) { leftOut.push(relative(OUT, p).split(sep).join('/')); rmSync(p); }
  let branch = null; try { branch = execSync('git rev-parse --abbrev-ref HEAD', { cwd: ROOT }).toString().trim(); } catch { /* not a checkout */ }
  write('preview.json', JSON.stringify({ preview: PREVIEW, sourceCommit: commit, branch, built: new Date().toISOString(), pages: ['/', '/example/', ...SITE_PAGES],
    leftOut: ['archive/v4.3 and its forwarding pages', ...leftOut], note: 'A development preview, not the released site. It keeps its projects apart from the released site in this browser.' }, null, 1) + '\n'); }

// ---- what must never be published
const files = walk(OUT), bad = [];
for (const p of files) { const rel = relative(OUT, p);
  if (/^(about|presentation)[\\/]img[\\/]local([\\/]|$)/.test(rel)) bad.push(rel + ' (vendor material, shown in the room only)');
  else if (/(^|[\\/])(private|private-inputs)[\\/]|(^|[\\/])\.env($|\.)/.test(rel) || /\.(3dm|3dmbak|las|laz|dwg)$/i.test(rel)) bad.push(rel + ' (private or raw file)');
  else if (/\.(html|js|mjs|json|md|css|csv|txt|geojson)$/i.test(rel) && /sk-ant-[A-Za-z0-9_-]{20,}/.test(readFileSync(p, 'utf8'))) bad.push(rel + ' (looks like an API key)'); }
if (bad.length) { rmSync(OUT, { recursive: true, force: true }); throw new Error('refusing to build, these would be published:\n' + bad.join('\n')); }
const mb = files.reduce((s, p) => s + statSync(p).size, 0) / 1048576;
say(`dist/: ${files.length} files, ${mb.toFixed(1)} MB · Tool /, Example /example/,${SITE_PAGES.length ? ' sites ' + SITE_PAGES.join(' ') + ',' : ''} introduction /about/ (/presentation/ forwards), archive /archive/v4.3/ · ${MODULES.length} modules preloaded · commit ${commit || '?'}`);
