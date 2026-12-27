// 01 · IMPORT A SITE, as the designer meets it. The work itself is src/site/sitebuild.js.
//
//   SiteDesk   the part of Import / input that builds a SITE from a layered drawing: what each layer is read as, the unit,
//              where north is and where the site is, the heights the drawing leaves out, a plan of what was understood, the
//              check, and "Build site". The built site is kept in this browser (ownsite.js) and the page opens again on it,
//              at 01 Site Setup, as it opens on any other site.
//
// Building a site starts a new project: a project stands on one site, so the beds, mixes and placements made on another site
// cannot move with it. That is said, and asked, before anything is replaced. Nothing is uploaded: the drawing is read, the
// site is built and the sun is computed in this page.
import { planSite, buildSite, unitGuess, looksLikeLonLat, SITE_ROLES, ROLE_LABEL } from '../site/sitebuild.js';
import { UNIT_LABEL, AssemblyError } from '../site/assembly.js';
import { saveOwnSite } from './ownsite.js';
import { spaceOf, homeHref, SPACES } from './space.js';

const AREA_ROLES = ['boundary', 'buildings', 'paving', 'lawn', 'planting', 'water'];
const fmt = (v, d = 0) => Number(v).toLocaleString('en-CA', { minimumFractionDigits: d, maximumFractionDigits: d });
const plural = (n, one, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
// "49.2655, -123.2535" · "49.2655 N 123.2535 W" · "49.2655°N, 123.2535°W" -> { lat, lon }
export function parseWhere(text) {
  const m = [...String(text || '').matchAll(/(-?\d+(?:\.\d+)?)\s*°?\s*([NSEWnsew])?/g)].filter((x) => x[1] !== undefined).slice(0, 2); if (m.length < 2) return null;
  let [a, b] = m.map((x) => { const v = Number(x[1]), c = (x[2] || '').toUpperCase(); return { v: c === 'S' || c === 'W' ? -Math.abs(v) : v, c }; });
  if ((a.c === 'E' || a.c === 'W') && (b.c === 'N' || b.c === 'S')) [a, b] = [b, a];
  return Number.isFinite(a.v) && Number.isFinite(b.v) ? { lat: a.v, lon: b.v } : null;
}
// what a layer can be read as, by what it holds
const canBe = (r, role) => (role === 'mesh' ? r.faces > 0 : role === 'contours' ? r.withHeight > 0 : AREA_ROLES.includes(role) ? r.closed + r.circles > 0 : role === 'trees' ? r.points + r.circles + r.closed > 0 : true);
const holds = (r) => (r.role === 'contours' && r.heights ? `${plural(r.lines, 'line')} · heights ${fmt(r.heights[0], 1)}–${fmt(r.heights[1], 1)}` : null) || [r.closed ? plural(r.closed, 'outline') : null, r.circles ? plural(r.circles, 'circle') : null, r.points ? plural(r.points, 'point') : null, r.open ? plural(r.open, 'open line') : null, r.faces ? plural(r.faces, 'triangle') : null].filter(Boolean).join(' · ') || 'nothing';

export class SiteDesk {
  constructor(ui, redraw) { this.ui = ui; this.redraw = redraw; this.input = null; this.rows = null; this.set = null; this.plan = null; this.busy = null; this.error = null; this.heights = {}; this.habits = {}; this.ask = false; }
  // a drawing that was just read; `preset` = the place of a sample drawing of this build (its location is known)
  take(input, rows, preset = null) {
    this.input = input; this.rows = rows; this.error = null; this.busy = null; this.ask = false; this.heights = {}; this.habits = {};
    const map = this.mapping(), lonlat = looksLikeLonLat(input, map), U = unitGuess(input, map);
    this.set = { crs: lonlat ? 'EPSG:4326' : 'local', unit: U.unit, unitHow: U.how, zUnit: lonlat ? 'm' : U.unit, where: preset ? `${preset.lat}, ${preset.lon}` : '', northDeg: preset ? preset.northDeg : 0, name: (preset && preset.name) || input.name.replace(/\.[a-z0-9]+$/i, '') };
    this.replan();
  }
  mapping() { return Object.fromEntries(this.rows.map((r) => [r.name, r.role])); }
  setRole(name, role) { const r = this.rows.find((x) => x.name === name); if (!r) return; r.role = role; r.why = 'set by you'; this.changed(); }
  setOpt(k, v) { this.set[k] = v; if (k === 'unit') { this.set.zUnit = v; this.set.unitHow = 'set by you'; } this.changed(); }
  setHeight(name, v) { const n = Number(v); if (v === '' || !Number.isFinite(n) || n <= 0) delete this.heights[name]; else this.heights[name] = n; this.changed(); }
  setHabit(name, v) { if (v) this.habits[name] = v; else delete this.habits[name]; this.changed(); }
  changed() { this.ask = false; this.error = null; this.replan(); this.redraw(); }
  replan() {
    const loc = parseWhere(this.set.where), S = this.set;
    try { this.plan = planSite(this.input, { mapping: this.mapping(), unit: S.unit, zUnit: S.zUnit, crs: S.crs, lat: loc ? loc.lat : null, lon: loc ? loc.lon : null, northDeg: Number(S.northDeg) || 0, heights: this.heights, habits: this.habits, name: S.name }); }
    catch (e) { console.warn('site plan', e); this.plan = { ok: false, problems: ['The drawing could not be put together as a site (' + (e && e.message ? e.message : 'geometry error') + '). Check that the outlines do not cross themselves.'], warnings: [], summary: null, draft: null }; }
  }
  tick() { const el = document.querySelector('[data-site-progress]'); if (!el || !this.busy) return; el.firstChild.textContent = `${this.busy.text} · ${Math.round(this.busy.f * 100)} %`; const bar = el.querySelector('i'); if (bar) bar.style.width = `${Math.round(this.busy.f * 100)}%`; }
  async build() {
    const P = this.ui.project, plan = this.plan; if (!plan || !plan.ok || this.busy) return;
    if (!P.storage) { this.error = 'This page keeps nothing in the browser (store=0), so a built site could not be opened again. Open the page without it.'; this.redraw(); return; }
    if (P.started && !this.ask) { this.ask = true; this.redraw(); return; }
    this.ask = false; this.busy = { text: 'Building the site model', f: 0 }; this.error = null; this.redraw();
    let built = null, own = null;
    try {
      let metro = null; try { const r = await fetch('data/main-mall/region.json'); metro = r.ok ? await r.json() : null; } catch { metro = null; }
      built = await buildSite(plan.draft, { metroRegion: metro, onProgress: (text, f) => { this.busy = { text, f }; this.tick(); } });
    } catch (e) { console.warn('site build', e); this.busy = null; this.error = e instanceof AssemblyError ? e.message : 'The site could not be built (' + (e && e.message ? e.message : 'error') + '). Nothing was changed.'; this.redraw(); return; }
    try { own = await saveOwnSite(built); } catch { this.busy = null; this.error = 'The site was built, but this browser could not keep it (storage is blocked or full). Nothing was changed.'; this.redraw(); return; }
    // the project of this page now stands on the built site: what was designed on the site before is removed, the words stay
    const text = (P.d.intro.text || '').trim(), kept = P.d.intro.kept; P.startNew();
    P.d.intro.text = text; P.d.intro.kept = kept || text || null; P.d.site.own = own; P.start('import');
    P.note('site', `Site built from ${own.file}: ${fmt(built.report.boundaryM2)} m², ${built.report.candidates} plantable area${built.report.candidates === 1 ? '' : 's'}, sun computed in ${(built.report.sunMs / 1000).toFixed(1)} s`); P.save();
    const u = new URL(location.href); u.search = '?step=site'; location.replace(u.toString());
  }

  // ---- drawing
  // the plan of what was understood: every object the site will hold, coloured by what it was read as
  planSvg() {
    const D = this.plan && this.plan.draft; if (!D) return null;
    const [x0, y0, x1, y1] = D.ctxBox, w = x1 - x0, hh = y1 - y0, n = (v) => Math.round(v * 100) / 100, sw = Math.max(w, hh) / 420;
    const path = (mp) => mp.map((p) => p.map((r) => 'M' + r.map((q) => `${n(q[0] - x0)} ${n(y1 - q[1])}`).join('L') + 'Z').join('')).join('');
    const fill = (list, color, extra = '') => (list.length ? `<path d="${list.map((o) => path(o.mp)).join('')}" fill="${color}" fill-rule="evenodd" ${extra}/>` : '');
    const lawn = D.soft.filter((s) => s.type === 'Lawn'), beds = D.soft.filter((s) => s.type !== 'Lawn'), a = (D.northDeg * Math.PI) / 180, nx = w - 22 * sw, ny = 30 * sw, L = 11 * sw;
    return `<svg viewBox="0 0 ${n(w)} ${n(hh)}" role="img" aria-label="Plan of the drawing as it was read" preserveAspectRatio="xMidYMid meet">`
      + `<rect width="${n(w)}" height="${n(hh)}" fill="#EFEFEA"/><path d="${path(D.ctxMP)}" fill="#F8F8F5" stroke="#B9BCB3" stroke-width="${n(sw * 0.8)}" stroke-dasharray="${n(sw * 4)} ${n(sw * 3)}"/>` + fill(D.hardP, '#DCDCD5') + fill(lawn, '#DDE8C9') + fill(beds, '#B9D39A')
      + fill(D.cands, 'none', `stroke="#4F7F3A" stroke-width="${n(sw * 1.3)}"`) + fill(D.waterP, '#A9CBE0') + fill(D.fixedP, '#8E8E86') + fill(D.buildings, '#8B8F88')
      + D.trees.map((t) => `<circle cx="${n(t.x - x0)}" cy="${n(y1 - t.y)}" r="${n(t.a || Math.max(0.6, sw * 2))}" fill="${t.habit === 'evergreen' ? '#2F5D3A' : '#5E9A4B'}" fill-opacity=".38" stroke="#2F5D3A" stroke-width="${n(sw * 0.6)}"/>`).join('')
      + D.fixedPts.map((p) => `<circle cx="${n(p.x - x0)}" cy="${n(y1 - p.y)}" r="${n(sw * 1.6)}" fill="#55584F"/>`).join('')
      + `<path d="${path(D.boundary)}" fill="none" stroke="#D4573B" stroke-width="${n(sw * 1.6)}" ${D.drawn ? '' : `stroke-dasharray="${n(sw * 5)} ${n(sw * 4)}"`}/>`
      + `<g stroke="#3B3F38" stroke-width="${n(sw)}" fill="none"><path d="M${n(nx - Math.sin(a) * L)} ${n(ny + Math.cos(a) * L)}L${n(nx + Math.sin(a) * L)} ${n(ny - Math.cos(a) * L)}"/></g><text x="${n(nx + Math.sin(a) * L * 1.5)}" y="${n(ny - Math.cos(a) * L * 1.5)}" font-size="${n(sw * 9)}" text-anchor="middle" dominant-baseline="middle" fill="#3B3F38">N</text></svg>`;
  }
  render(h) {
    const I = this.input, S = this.set, P = this.plan, Z = P && P.summary, space = spaceOf(this.ui.Q), started = this.ui.project.started;
    const num = (label, key, value, { wide = false, ...attrs } = {}) => h('label', { class: 'asm-sel' + (wide ? ' wide' : '') }, h('span', {}, label), h('input', { type: 'text', inputmode: 'decimal', value: value ?? '', 'data-site-set': key, ...attrs, onchange: (e) => this.setOpt(key, e.target.value.trim()) }));
    const sel = (label, key, value, options) => h('label', { class: 'asm-sel' }, h('span', {}, label), h('select', { 'data-site-set': key, onchange: (e) => this.setOpt(key, e.target.value) }, options.map(([v, l]) => h('option', { value: v, selected: v === value ? '' : null }, l))));
    // what a layer still needs from the designer: a height its objects do not carry, the leaf habit its name does not say
    const extra = (r) => { if (r.role !== 'buildings' && r.role !== 'trees') return null; const total = r.role === 'trees' ? r.points + r.circles + r.closed : r.closed + r.circles, miss = total - r.stated, out = [];
      out.push(miss > 0 ? h('input', { type: 'text', inputmode: 'decimal', class: 'hgt', placeholder: 'height, m', value: this.heights[r.name] ?? '', 'data-layer-height': r.name, 'aria-label': `Height in metres for the ${miss} without one on ${r.name}`, title: `${miss} of ${total} carry no height of their own. One height for those, in metres. Left empty, they cast no shade.`, onchange: (e) => this.setHeight(r.name, e.target.value.trim()) }) : h('small', { title: 'Every object on this layer carries its own height' }, 'heights in the file'));
      if (r.role === 'trees' && !r.habit) out.push(h('select', { class: 'hab', 'data-layer-habit': r.name, 'aria-label': 'Leaf habit of ' + r.name, title: 'Deciduous trees cast shade only while in leaf', onchange: (e) => this.setHabit(r.name, e.target.value) }, [['', 'habit not stated'], ['deciduous', 'Deciduous'], ['evergreen', 'Evergreen']].map(([v, l]) => h('option', { value: v, selected: (this.habits[r.name] || '') === v ? '' : null }, l))));
      return out; };
    const loc = parseWhere(S.where), lonlat = S.crs === 'EPSG:4326';
    const plan = (() => { const svg = this.planSvg(); if (!svg) return null; const d = h('div', { class: 'asm-plan', 'data-site-plan': '' }); d.innerHTML = svg;
      return h('figure', { class: 'asm-fig' }, d, h('figcaption', {}, [['#D4573B', 'Site boundary'], ['#4F7F3A', 'Plantable'], ['#DCDCD5', 'Paving'], ['#8B8F88', 'Buildings'], ['#5E9A4B', 'Trees'], ['#A9CBE0', 'Water']].map(([c, l]) => h('span', {}, h('i', { style: `background:${c}` }), l)), h('span', { class: 'dash' }, 'dashed: the area analysed for sun'))); })();
    const row = (k, v, sub) => [h('dt', {}, k), h('dd', {}, h('b', {}, v), sub ? h('small', {}, sub) : null)];
    const check = Z ? h('dl', { class: 'asm-check', 'data-site-check': P.ok ? 'ok' : 'no' },
      row('Site', `${fmt(Z.boundary.areaM2)} m²`, `${fmt(Z.boundary.sizeM[0])} × ${fmt(Z.boundary.sizeM[1])} m · ${Z.boundary.drawn ? 'the boundary of the drawing' : 'no boundary drawn: the rectangle around the ground'}`),
      row('Plantable', `${plural(Z.plantable.n, 'area')} · ${fmt(Z.plantable.areaM2)} m²`, Z.plantable.framework === 'open-ground' ? 'all open ground inside the boundary' : 'lawns and beds, minus paving, buildings and water'),
      row('Ground', `${fmt(Z.lawn.areaM2)} m² lawn · ${fmt(Z.planting.areaM2)} m² beds`, `${fmt(Z.paving.areaM2)} m² paving${Z.water.n ? ` · ${fmt(Z.water.areaM2)} m² water` : ''}${Z.unclassifiedM2 >= 1 ? ` · ${fmt(Z.unclassifiedM2)} m² on no layer` : ''}`),
      row('Buildings', String(Z.buildings.n), Z.buildings.n ? `${Z.buildings.withHeight} with a height` : 'none in the drawing: nothing but trees casts shade'),
      row('Trees', String(Z.trees.n), Z.trees.n ? `${Z.trees.withHeight} with a height · ${Z.trees.withCrown} with a crown` : null),
      row('Terrain', Z.terrain.kind === 'mesh' ? `Mesh · ${fmt(Z.terrain.faces)} triangles` : Z.terrain.kind === 'contours' ? `Contours · ${fmt(Z.terrain.contours)} lines` : 'None: level ground', Z.terrain.kind ? null : 'slope stays unknown'),
      row('Sun', Z.location ? `${Z.location.lat.toFixed(4)}°, ${Z.location.lon.toFixed(4)}°` : 'place not stated', `analysed on ${Z.context.sizeM[0]} × ${Z.context.sizeM[1]} m, 1 m cells`)) : null;
    const act = space
      ? h('p', { class: 'asm-how', 'data-site-elsewhere': space }, `This page holds the ${SPACES[space]} project, which keeps its own site. A site of your own is built in the Tool: `, h('a', { class: 'link go', href: homeHref() + '?start=import', 'data-site-home': '' }, 'open the Tool to import →'))
      : this.busy ? h('p', { class: 'asm-progress', role: 'status', 'data-site-progress': '' }, h('span', {}, `${this.busy.text} · ${Math.round(this.busy.f * 100)} %`), h('b', {}, h('i', { style: `width:${Math.round(this.busy.f * 100)}%` })))
      : this.ask ? h('div', { class: 'asm-refused ask', role: 'alertdialog', 'aria-label': 'Start a new project on this site', 'data-site-confirm': '' }, h('b', {}, 'Building this site starts a new project.'), h('span', {}, 'The project saved in this browser stands on another site: its beds, condition records, mixes and placements are removed here. Export the design file first (Project menu) if you need it again. Your own plant knowledge is not removed, but it stays with the site it was entered on: the new site starts without it.'),
          h('div', { class: 'row' }, h('button', { class: 'btn pri', 'data-site-build-confirm': '', onclick: () => this.build() }, 'Build site and start a new project'), h('button', { class: 'link', 'data-site-build-cancel': '', onclick: () => { this.ask = false; this.redraw(); } }, 'Cancel')))
      : h('div', { class: 'row end' }, h('small', {}, 'Built and kept in this browser. Nothing is uploaded.'), h('span', { class: 'sp' }),
          h('button', { class: 'btn pri', 'data-site-build': '', title: P && P.ok ? 'Builds the site model, its terrain and its sun exposure, and opens it at 01 Site Setup' : 'Resolve what is marked above first', disabled: P && P.ok ? null : true, onclick: () => this.build() }, started ? 'Build site · new project' : 'Build site'));
    return h('div', { class: 'asm site', 'data-sitedesk': P && P.ok ? 'ok' : 'no' },
      h('div', { class: 'asm-file' }, h('b', {}, I.name), h('span', {}, `${{ dxf: 'DXF', obj: 'OBJ', geojson: 'GeoJSON' }[I.format]} · ${plural(this.rows.length, 'layer')} · read as a site`), ...I.notes.map((n) => h('small', {}, n))),
      h('h4', {}, '1 · Layers'),
      h('table', { class: 'asm-layers site' }, h('thead', {}, h('tr', {}, h('th', {}, 'Layer in the file'), h('th', {}, 'Holds'), h('th', {}, 'Read as'), h('th', {}, ''))), h('tbody', {}, this.rows.map((r) => h('tr', { 'data-layer': r.name, 'data-role': r.role, class: r.role === 'ignore' || r.role === 'reference' ? 'off' : '' }, h('td', {}, h('b', {}, r.name)), h('td', {}, holds(r)),
        h('td', {}, h('select', { 'aria-label': 'Read ' + r.name + ' as', 'data-layer-role': r.name, title: r.why, onchange: (e) => this.setRole(r.name, e.target.value) }, SITE_ROLES.filter(([id]) => id === r.role || canBe(r, id)).map(([id, label]) => h('option', { value: id, selected: r.role === id ? '' : null }, label)))),
        h('td', { class: 'more' }, extra(r)))))),
      h('h4', {}, '2 · Scale and place'),
      h('div', { class: 'asm-frame site' },
        sel('Coordinates', 'crs', S.crs, [['local', 'Drawing units'], ['EPSG:4326', 'Longitude, latitude']]),
        lonlat ? null : sel('Unit', 'unit', S.unit, Object.entries(UNIT_LABEL)),
        sel('Heights in', 'zUnit', S.zUnit, Object.entries(UNIT_LABEL)),
        lonlat ? null : num('North, ° from the top', 'northDeg', S.northDeg, { title: 'The direction of true north in the drawing, in degrees clockwise from the top of the sheet. 0 when north is up.' }),
        lonlat ? null : num('Where it is · latitude, longitude', 'where', S.where, { inputmode: 'text', placeholder: 'e.g. 49.2655, -123.2535', wide: true, title: 'For the sun only. Right-click the place in a web map and copy its coordinates. It stays in this browser.' }),
        num('Name of the site', 'name', S.name, { inputmode: 'text', wide: true })),
      h('p', { class: 'asm-how' }, lonlat ? 'The file is in longitude and latitude: the place and north are read from it.' : `Unit: ${S.unitHow}. ` + (loc ? '' : 'State where the site is: the sun is computed for that place.')),
      h('h4', {}, '3 · Check'), plan, check,
      ...(P ? P.problems : []).map((t) => h('p', { class: 'asm-refused', role: 'alert', 'data-site-problem': '' }, t)),
      P && P.warnings.length ? h('ul', { class: 'asm-warn', 'data-site-warnings': String(P.warnings.length) }, P.warnings.map((t) => h('li', {}, t))) : null,
      this.error ? h('p', { class: 'asm-refused', role: 'alert', 'data-site-error': '' }, this.error) : null,
      act);
  }
}
export { ROLE_LABEL };
