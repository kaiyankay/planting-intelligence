// COMMUNITY PLAN IN COMPOSITION · the drawing of Phase 03 (src/community/drawing.js: plantingDrawing) on the real ground.
//
//   one drawing per PLACEMENT   the plants of one placement are grouped among themselves, on the outline of the ground that
//                               placement was given (its bed, or the part of it). Two placements never share a group: a group
//                               that ran across the gap between two beds would be a drawing of something that is not there.
//   on the real coordinates     each drawing is made in metres at one fixed size (PPM pixels to a metre) and carried by the
//                               camera. Which plants form a group does not depend on the zoom: the groups are worked out once
//                               for the plants as they stand, and kept until a plant is added, moved or removed.
//   level of detail             what a plant is drawn as (linework, mark, point) and where the names go follows its size on
//                               the screen, so the drawing is made again when the zoom has changed by a step, and only for the
//                               placements that are on the screen.
//   colours                     the project's kept plan colours (src/community/palette.js): one plant, one colour and mark on
//                               every bed, here, in Overview and on an exported sheet.
//   crowns                      shrubs and trees are not cut at the outline of the bed: a crown may reach over its edge.
import { plantingDrawing } from '../community/drawing.js';
import { isOne } from './shared.js';
// A plant set by hand (Individual planting) stands IN a fill, not beside it: its drawing goes over the fills, a tree over a shrub,
// so that the crown reads over the ground layer it stands in. The order of every other placement is as it was.
const overRank = (a, L) => (isOne(a) ? ((L || []).some((q) => q.layer === 'canopy') ? 4e6 : (L || []).some((q) => q.layer === 'shrub') ? 3e6 : 2e6) : 0);
import { PlanPalette } from '../community/palette.js';
import { idSig } from './shared.js';

const PPM = 36, NS = 'http://www.w3.org/2000/svg';

export function installCplan(ComposeUI) {
  const enter0 = ComposeUI.prototype.enter;
  ComposeUI.prototype.enter = function enter(...a) { this.cpMirror(); return enter0.apply(this, a); };
  Object.assign(ComposeUI.prototype, {
    planPalette() {
      if (!this._pal) { let saved = null; try { saved = JSON.parse(this.storage.getItem('gp.plan.palette') || 'null'); } catch { saved = null; }
        this._pal = new PlanPalette(saved, (d) => { try { this.storage.setItem('gp.plan.palette', JSON.stringify(d)); } catch { /* not kept */ } }); }
      return this._pal;
    },
    // the plan colour of a plant (for a legend, a row of the Plants tab): the same as on the drawing
    planColour(q) { const pal = this.planPalette(), st = this.styleOf(q); if (!pal.colours.has(q.plantId)) pal.ensure([{ plantId: q.plantId, f: st.form || 'Perennial', c: st.color }]); return pal.hex(q.plantId); },
    // what every drawing of this project is made with: the plants as the mix draws them, their names, the kept colours,
    // marks and short names. One place, so the plan on the screen, the plan of Overview and an exported sheet cannot differ.
    cpOpts(arr) {
      const pal = this.planPalette(), scene = (q) => { const S = this.styles(q.mixId).scene; return S ? S.ps.find((p) => p.id === q.memberId) : null; }, first = new Map(); for (const q of arr) if (!first.has(q.plantId)) first.set(q.plantId, q);
      const nameOf = (pid) => { const q = first.get(pid), st = q ? this.styleOf(q) : null; return st ? { latin: st.latin || q.name, common: st.common } : null; };
      pal.ensureNames([...first.keys()].filter((id) => !pal.names.has(id)).map((id) => ({ plantId: id, ...(nameOf(id) || {}) })));
      return { mode: 'community', palette: pal, overhang: true, pOf: scene, nameOf, abbrOf: (pid) => pal.name(pid) };
    },
    cpBox(L, rings) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const grow = (x, y, r = 0) => { if (x - r < x0) x0 = x - r; if (y - r < y0) y0 = y - r; if (x + r > x1) x1 = x + r; if (y + r > y1) y1 = y + r; };
      for (const q of L) grow(q.x, q.y, q.radiusM || 0); if (rings) for (const r of rings) for (const p of r) grow(p[0], p[1]); return [x0 - 0.6, y0 - 0.6, x1 + 0.6, y1 + 0.6]; },
    // A SHEET (Overview, Export): the same drawings, one a placement, at full size and not tied to the screen. plants: the
    // committed plants to draw. -> { parts: [{ id, svg, box }], legend: [{ plantId, abbr, latin, common, plants, groups, p, mark, colour, layer }], groups, plants }
    // Each part is an <svg> placed in site metres (x east, y down = -north): the caller sets the sheet's frame around them.
    cplanSheet(plants) {
      const P = this.P, by = new Map(); for (const q of plants) { const id = q.assignmentId || '·'; (by.get(id) || by.set(id, []).get(id)).push(q); }
      const order = (id) => { const a = P.plan.get(id); return (a && a.pattern === 'row' ? 1e6 : 0) + overRank(a, by.get(id)) + (a ? a.order || 0 : 5e5); }, parts = [], leg = new Map(); let groups = 0;
      for (const id of [...by.keys()].sort((a, b) => order(a) - order(b))) { const L = by.get(id), rings = this.cpRings(id, L), b = this.cpBox(L, rings), plot = { w: b[2] - b[0], h: b[3] - b[1] }, O = this.cpOpts(L);
        const D = plantingDrawing(L, { ...O, plot, origin: { x: b[0], y: b[1] }, ring: rings, W: Math.max(8, Math.round(plot.w * PPM)), scale: 1, labels: true, bar: false, paper: !!rings, uid: 'cs' + id.replace(/\W/g, ''), attrs: `x="${b[0]}" y="${-b[3]}" width="${plot.w}" height="${plot.h}" overflow="visible" data-placement="${id}"` });
        parts.push({ id, svg: D.svg, box: b, ppm: PPM }); groups += D.shown.drifts;
        for (const r of D.legend) { const n = O.nameOf(r.plantId) || {}, x = leg.get(r.plantId) || leg.set(r.plantId, { plantId: r.plantId, abbr: r.abbr, latin: n.latin || r.name, common: n.common || '', plants: 0, groups: 0, p: r.p, mark: r.mark, colour: r.colour, layer: r.layer }).get(r.plantId); x.plants += r.plants; x.groups += r.drifts || 0; } }
      return { parts, legend: [...leg.values()].sort((a, b) => b.plants - a.plants || a.abbr.a.localeCompare(b.abbr.a)), groups, plants: plants.length };
    },
    // the outline of the ground of a placement, as rings in metres (outer rings and holes, even-odd); null for a row
    // GATE B · a placement held as a trial is not in the plan yet: its drawing is made from the trial's own assignment (a row has
    // no ground of its own, a pattern its region), never from the whole bed, whose paper would cover the placements beneath it
    cpAsg(id) { const a = this.P.plan.get(id); if (a) return a; const H = this.held; return H && H.kind === 'trial' && H.pv && H.pv.assignment && H.pv.assignment.id === id ? H.pv.assignment : null; },
    cpRings(id, L) {
      const P = this.P, a = this.cpAsg(id), res = P.results.get(id), g = res && res.geometry; if (g && g.kind === 'line') return null; if (a && a.pattern === 'row') return null; if (isOne(a)) return null;      /* one plant set by hand has no ground of its own to draw: only the plant */
      const mp = (a && a.region && (a.region.coordinates || a.region)) || null; let polys = Array.isArray(mp) && mp.length && Array.isArray(mp[0]) && Array.isArray(mp[0][0]) && Array.isArray(mp[0][0][0]) ? mp : null;
      if (!polys) { const ids = new Set((a && a.bedIds) || L.map((q) => q.bedId).filter(Boolean)); polys = []; for (const b of P.out.beds) if (ids.has(b.bedId)) { const c = b.geometry.coordinates; (b.geometry.type === 'Polygon' ? [c] : c).forEach((poly) => polys.push(poly)); } }
      const rings = []; for (const poly of polys) for (const r of poly) if (r && r.length > 2) rings.push(r); return rings.length ? rings : null;
    },
    cpZoom() { const sc = this.ui.scene, z = sc.z0, a = sc.project(0, 0, z), b = sc.project(1, 0, z); return Math.max(0.01, Math.hypot(b[0] - a[0], b[1] - a[1])); },
    cplanSet(plants, key) {
      const el = this.cplanEl(); el.style.display = ''; this._cpPlants = plants; this._cpBase = key; this._cpO = [0, 0];
      let root = el.firstElementChild; if (!root || !root.hasAttribute('data-cplan-g') || !this._cpParts) { el.innerHTML = ''; root = document.createElementNS(NS, 'g'); root.setAttribute('data-cplan-g', ''); el.append(root); this._cpParts = new Map(); }
      const by = new Map(); for (const q of plants) { const id = q.assignmentId || '·'; (by.get(id) || by.set(id, []).get(id)).push(q); }
      for (const [id, part] of this._cpParts) if (!by.has(id)) { part.g.remove(); this._cpParts.delete(id); }
      const P = this.P, order = (id) => { const a = this.cpAsg(id); return (a && a.pattern === 'row' ? 1e6 : 0) + overRank(a, by.get(id)) + (a ? a.order || 0 : 5e5); }, ids = [...by.keys()].sort((a, b) => order(a) - order(b)); let moved = false;
      ids.forEach((id, i) => { const L = by.get(id); let cs = 0; for (const q of L) cs += q.x * 13.1 + q.y * 7.3 + q.radiusM * 3.7; const a = P.plan.get(id), sig = [L.length, Math.round(cs * 100), L[0].id, L[L.length - 1].id, a ? a.mixId + '@' + a.mixRevision : ''].join('|');
        let part = this._cpParts.get(id); if (!part) { const g = document.createElementNS(NS, 'g'); g.setAttribute('data-cplan-asg', id); part = { id, g, sig: null, zb: null, n: 0 }; this._cpParts.set(id, part); moved = true; }
        if (part.sig !== sig) { part.sig = sig; part.arr = L.slice(); part.rings = this.cpRings(id, L); part.dirty = true;
          part.box = this.cpBox(L, part.rings); }
        part.i = i; });
      if (moved || ids.some((id, i) => root.children[i] !== this._cpParts.get(id).g)) for (const id of ids) root.append(this._cpParts.get(id).g);
      this.cpMirror(); this.cpOverlay(); this.cplanFrame(); this.cpDraw();
    },
    // the groups of a placement as the Community Plan draws them now: [{ id, plantId, layer, count, instanceIds }]. They are the
    // committed instances themselves, by id: the Individual plan, the 3D drawing and the schedule read the same ones.
    cplanGroups(id) { const part = this._cpParts && this._cpParts.get(id); return part && part.list ? part.list.map((g) => ({ ...g, instanceIds: g.instanceIds.slice() })) : null; },
    // make the drawings that are out of date and on the screen
    cpDraw() {
      const el = this._cp; if (!el || el.style.display === 'none' || !this._cpParts) return; const sc = this.ui.scene, z = this.cpZoom(), zb = Math.round(Math.log2(z) * 2), W = el.clientWidth || 1, H = el.clientHeight || 1; this._cpZb = zb;
      let groups = 0, plants = 0, made = 0; const t0 = performance.now();
      for (const part of this._cpParts.values()) {
        const b = part.box, C = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].map(([x, y]) => sc.project(x, y, sc.z0)), on = Math.max(...C.map((p) => p[0])) > -120 && Math.min(...C.map((p) => p[0])) < W + 120 && Math.max(...C.map((p) => p[1])) > -120 && Math.min(...C.map((p) => p[1])) < H + 120; part.on = on;
        const nm = this._cpGuest && !this.ui.siteVis('labels');      // 05 with Names off: the same drawing without its codes
        if (on && (part.dirty || part.zb !== zb || !!part.nm !== nm)) { const plot = { w: b[2] - b[0], h: b[3] - b[1] }, Wp = Math.max(8, Math.round(plot.w * PPM)), scale = z / PPM;
          try { const D = plantingDrawing(part.arr, { ...this.cpOpts(part.arr), plot, origin: { x: b[0], y: b[1] }, ring: part.rings, W: Wp, scale, zoomable: true, labels: nm ? false : z >= 15 ? true : z >= 6 ? 'few' : false, bar: false, paper: !!part.rings, uid: 'c4' + part.id.replace(/\W/g, ''),
              attrs: `x="${b[0]}" y="${-b[3]}" width="${plot.w}" height="${plot.h}" overflow="visible"` });
            part.g.innerHTML = D.svg; part.groups = D.shown.drifts; part.list = D.groups; part.n = part.arr.length; made++; }
          catch (e) { console.warn('community plan', part.id, e); part.g.innerHTML = ''; part.groups = 0; }
          part.dirty = false; part.zb = zb; part.nm = nm; part.th = null; }
        groups += part.groups || 0; plants += part.arr.length; }
      el.dataset.groups = String(groups); el.dataset.plants = String(plants); el.dataset.ids = idSig([...this._cpParts.values()].flatMap((p) => p.arr || [])); if (made) { this._cpMs = Math.round(performance.now() - t0); this._cpTh = null; this.cplanFrame(); }
    },
    // THE MARKS OF THE STAGE ON THE DRAWING. The brush ring, a drawn line, the ring of a selected plant, a position the engine
    // left empty (the red ×), the plants of a trial: the stage draws them as lines of the scene (scene.designLines 'cmp…'),
    // which lie under the paper of this drawing. The same lines, from the same call, are drawn once more on top of it.
    cpMirror() {
      const sc = this.ui.scene; if (sc._cpMirror) return; sc._cpMirror = true; const orig = sc.designLines.bind(sc), ui = this;
      sc.designLines = (key, spec) => { const r = orig(key, spec); if (typeof key === 'string' && key.startsWith('cmp')) ui.cpLines(key, spec); return r; };
    },
    cpLines(key, spec) {
      const M = this._cpOv || (this._cpOv = new Map()); let o = M.get(key); if (!spec || !spec.rings || !spec.rings.length) { if (o) { if (o.el) o.el.remove(); M.delete(key); } return; }
      const R = spec.rings, a = R[0][0] || [0, 0], zl = R[R.length - 1], z = zl[zl.length - 1] || [0, 0], sig = [R.length, a[0], a[1], z[0], z[1], zl.length, spec.color, spec.width, spec.dashed ? 1 : 0].join('|'); if (!o) { o = { el: null, sig: null }; M.set(key, o); } if (o.sig === sig && o.el) return; o.sig = sig; o.spec = spec; o.dirty = true;
      if (this._cp && this._cp.style.display !== 'none') this.cpOverlay();
    },
    cpOverlay() {
      const el = this._cp, root = el && el.firstElementChild, M = this._cpOv; if (!root || !M) return; let g = this._cpOvG; if (!g || g.parentNode !== root) { g = document.createElementNS(NS, 'g'); g.setAttribute('data-cplan-ovl', ''); g.setAttribute('fill', 'none'); g.setAttribute('stroke-linecap', 'round'); g.setAttribute('stroke-linejoin', 'round'); this._cpOvG = g; for (const o of M.values()) { o.el = null; o.dirty = true; } }
      if (root.lastElementChild !== g) root.append(g);
      for (const [key, o] of M) { if (!o.dirty && o.el) continue; o.dirty = false; if (!o.el) { o.el = document.createElementNS(NS, 'path'); o.el.setAttribute('data-ovl', key); g.append(o.el); }
        let d = ''; for (const r of o.spec.rings) { if (!r || r.length < 2) continue; d += 'M' + r.map((p) => `${Math.round(p[0] * 1000) / 1000} ${Math.round(-p[1] * 1000) / 1000}`).join('L'); }
        o.el.setAttribute('d', d); o.el.setAttribute('stroke', o.spec.color || '#2f5931'); o.el.setAttribute('stroke-width', String(o.spec.width || 1.4)); if (o.spec.dashed) o.el.setAttribute('stroke-dasharray', '5 4'); else o.el.removeAttribute('stroke-dasharray'); }
    },
    cplanOff() { if (this._cp && this._cp.style.display !== 'none') this._cp.style.display = 'none'; this._cpPlants = null; this._cpGuest = false; },
    // Overview shows the same drawing of the same committed plants: it calls this, and cplanFrame from its own frame
    cplanGuest(plants, key) { this._cpGuest = true; this.cplanSet(plants, key); },
    cplanFrame() {
      const el = this._cp, o = this._cpO; if (!el || el.style.display === 'none' || !o || !this._cpParts) return; const sc = this.ui.scene, z = sc.z0, a = sc.project(o[0], o[1], z), b = sc.project(o[0] + 1, o[1], z), c = sc.project(o[0], o[1] - 1, z), g = el.firstElementChild; if (!g) return;
      const m = `matrix(${b[0] - a[0]} ${b[1] - a[1]} ${c[0] - a[0]} ${c[1] - a[1]} ${a[0]} ${a[1]})`; if (m !== this._cpM) { this._cpM = m; g.setAttribute('transform', m); }
      // the lettering stays upright whatever way the plan is turned
      const th = Math.round(Math.atan2(b[1] - a[1], b[0] - a[0]) * 1800 / Math.PI) / 10;
      if (th !== this._cpTh) { this._cpTh = th; for (const part of this._cpParts.values()) { if (part.th === th) continue; part.th = th; for (const L of part.g.querySelectorAll('.cl')) { const t = L.querySelector('text'); if (t) L.setAttribute('transform', `rotate(${-th} ${t.getAttribute('x')} ${t.getAttribute('y')})`); } } }
      // after a zoom or a pan the placements that came on the screen, or changed size, are drawn again (not while the camera moves)
      const zb = Math.round(Math.log2(this.cpZoom()) * 2), drift = Math.abs(zb - (this._cpZb ?? zb)) >= 2; if (drift !== this._cpDrift) { this._cpDrift = drift; g.classList.toggle('cp-zooming', drift); }   /* while the camera travels far, the names wait for the drawing made at the new size */
      const nm = this._cpGuest && !this.ui.siteVis('labels');      // Names switched in 05: drawn again with or without the codes
      if (zb !== this._cpZb || m !== this._cpSeen || nm !== !!this._cpNm) { this._cpSeen = m; this._cpNm = nm; clearTimeout(this._cpT); this._cpT = setTimeout(() => { if ((this.on || this._cpGuest) && this._cpPlants) this.cpDraw(); }, 150); }
    },
  });
}
