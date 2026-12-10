// Phase 03.2 · schematic drawings of a mix, made from its real members. No DOM dependency beyond SVG strings.
//
// What these drawings are: a SECTION SAMPLE that sets the members side by side at their operational height and width, with
// one line glyph per growth form, and a SHARE BAR of the proportions the mix records. What they are not: a planting layout,
// a number of plants, a cover figure or a rendering. Where a height or a radius is unknown the member is drawn as a dashed
// generic outline and says so; an unknown share is hatched, never drawn as zero.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const FORM_TINT = { grass: '#C9CFA6', sedge: '#C4CDAE', fern: '#A9C3A4', forb: '#D9C3C8', shrub: '#B4C4AB', tree: '#A8BBA6', bulb: '#D6CBDD', null: '#DDDFD8' };
const INK = '#4A4F47';

// one growth-form glyph inside the box (x, base, w, hgt); `dash` marks a size that is not known
function glyph(form, x, base, w, hgt, dash) {
  const cx = x + w / 2, top = base - hgt, st = `fill="none" stroke="${INK}" stroke-width="1" stroke-linecap="round"${dash ? ' stroke-dasharray="3 3"' : ''}`, tint = FORM_TINT[form] || FORM_TINT.null;
  if (form === 'grass' || form === 'sedge') { let d = ''; const n = form === 'sedge' ? 7 : 9; for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1, ex = cx + t * w * 0.48, ey = top + Math.abs(t) * hgt * (form === 'sedge' ? 0.55 : 0.3); d += `M${cx + t * 2},${base} Q${cx + t * w * 0.18},${top + hgt * 0.35} ${ex},${ey} `; } return `<path d="${d}" ${st}/>`; }
  if (form === 'fern') { let d = ''; for (const t of [-1, -0.55, 0.55, 1]) d += `M${cx},${base} Q${cx + t * w * 0.2},${top - hgt * 0.05} ${cx + t * w * 0.5},${top + hgt * 0.5} `; return `<path d="${d}" ${st}/>`; }
  if (form === 'forb' || form === 'bulb') { let s = ''; const k = form === 'bulb' ? [0] : [-0.3, 0, 0.3]; for (const t of k) { const px = cx + t * w, py = top + Math.abs(t) * hgt * 0.25 + 3; s += `<path d="M${cx + t * w * 0.3},${base} L${px},${py + 3}" ${st}/><circle cx="${px}" cy="${py}" r="${form === 'bulb' ? 3.2 : 2.6}" fill="${tint}" stroke="${INK}" stroke-width="1"${dash ? ' stroke-dasharray="2 2"' : ''}/>`; } return s; }
  if (form === 'tree') { const r = Math.min(w * 0.5, hgt * 0.42); return `<path d="M${cx},${base} L${cx},${top + r}" ${st}/><circle cx="${cx}" cy="${top + r}" r="${r}" fill="${tint}" fill-opacity=".55" stroke="${INK}" stroke-width="1"${dash ? ' stroke-dasharray="3 3"' : ''}/>`; }
  if (form === 'shrub') return `<path d="M${cx},${base} L${cx},${base - hgt * 0.25}" ${st}/><ellipse cx="${cx}" cy="${base - hgt * 0.58}" rx="${w * 0.48}" ry="${hgt * 0.42}" fill="${tint}" fill-opacity=".55" stroke="${INK}" stroke-width="1"${dash ? ' stroke-dasharray="3 3"' : ''}/>`;
  return `<rect x="${x + w * 0.15}" y="${top}" width="${w * 0.7}" height="${hgt}" rx="4" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="3 3"/>`;
}
// members: [{ id, name, growthForm, heightM, radiusM }]. Heights are drawn to one scale; trees are capped and marked.
export function sectionSvg(members, { w = 300, h = 96, selected = null, label = true } = {}) {
  const known = members.map((m) => m.heightM).filter((v) => typeof v === 'number'), cap = 3, maxH = Math.max(1, ...known.map((v) => Math.min(v, cap))), base = h - (label ? 16 : 4), room = base - 8, slot = w / Math.max(1, members.length);
  let s = `<line x1="0" y1="${base}" x2="${w}" y2="${base}" stroke="#C9CCC4" stroke-width="1"/>`;
  members.forEach((m, i) => {
    const x = i * slot + slot * 0.1, sw = slot * 0.8, hk = typeof m.heightM === 'number', rk = typeof m.radiusM === 'number', capped = hk && m.heightM > cap;
    const hgt = Math.max(9, (hk ? Math.min(m.heightM, cap) / maxH : 0.38) * room), gw = Math.max(8, Math.min(sw, rk ? (2 * m.radiusM / maxH) * room * 0.9 : sw * 0.55));
    const tip = `${m.name}: height ${hk ? m.heightM + ' m' : 'unknown'}${capped ? ' (drawn shortened)' : ''}, width ${rk ? (2 * m.radiusM).toFixed(2) + ' m' : 'unknown'}${!hk || !rk ? ' — generic outline' : ''}`;
    s += `<g data-member="${esc(m.id)}"${selected === m.id ? ' class="sel"' : ''}><title>${esc(tip)}</title>${selected === m.id ? `<rect x="${i * slot + 1}" y="2" width="${slot - 2}" height="${base - 2}" fill="#F3F4EF" rx="4"/>` : ''}${glyph(m.growthForm, x + (sw - gw) / 2, base, gw, hgt, !hk || !rk)}${capped ? `<path d="M${x + sw / 2 - 5},${base - hgt * 0.5} l10,-4 m-10,8 l10,-4" stroke="${INK}" stroke-width="1" fill="none"/>` : ''}${label ? `<text x="${i * slot + slot / 2}" y="${h - 4}" text-anchor="middle" font-size="9" fill="#868A82">${esc(String(m.id).toUpperCase())}</text>` : ''}</g>`;
  });
  return `<svg class="mixsec" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Schematic section sample of the members; not a planting layout">${s}</svg>`;
}
// the proportions the mix records: one segment per member. shares: [{ id, name, share (0..1 or null), form }]
export function shareBar(shares, { w = 300, h = 10, selected = null } = {}) {
  const known = shares.filter((x) => typeof x.share === 'number'), unknown = shares.length - known.length, tot = known.reduce((a, x) => a + x.share, 0) || 1, uw = unknown ? Math.min(w * 0.3, unknown * 26) : 0; let x = 0, s = `<defs><pattern id="hatchU" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="#B9BDB4" stroke-width="1.4"/></pattern></defs>`;
  for (const k of shares) { const u = typeof k.share !== 'number', sw = u ? uw / unknown : ((w - uw) * k.share) / tot; if (sw <= 0) continue;
    s += `<rect data-member="${esc(k.id)}" x="${x + 0.5}" y="0.5" width="${Math.max(0, sw - 1)}" height="${h - 1}" rx="2" fill="${u ? 'url(#hatchU)' : FORM_TINT[k.form] || FORM_TINT.null}" stroke="${selected === k.id ? INK : '#fff'}" stroke-width="1"><title>${esc(k.name)}: ${u ? 'share not derivable yet' : Math.round((k.share / tot) * 100) + ' %'}</title></rect>`; x += sw; }
  return `<svg class="mixbar" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Recorded proportions of the members">${s}</svg>`;
}
// a small node-link drawing of the relations of one mix: nodes on a circle; line style says where the relation comes from
export function relationSvg(nodes, edges, { size = 250, selected = null, picked = null } = {}) {
  const c = size / 2, R = c - 30, pos = new Map(nodes.map((n, i) => { const a = (i / nodes.length) * Math.PI * 2 - Math.PI / 2; return [n.id, [c + R * Math.cos(a), c + R * Math.sin(a)]]; }));
  const STY = { recorded: 'stroke="#4A4F47" stroke-width="1.6"', derived: 'stroke="#7C8177" stroke-width="1.1" stroke-dasharray="5 4"', design_proposal: 'stroke="#B0553F" stroke-width="1.1" stroke-dasharray="1.5 3.5"' };
  const pairs = new Map(); edges.forEach((e, i) => { const k = e.memberRefs.slice().sort().join('|'), p = pairs.get(k) || pairs.set(k, []).get(k); p.push([e, i]); });
  let s = '';
  for (const list of pairs.values()) list.forEach(([e, i], j) => { const a = pos.get(e.memberRefs[0]), b = pos.get(e.memberRefs[1]); if (!a || !b) return; const off = (j - (list.length - 1) / 2) * 7, mx = (a[0] + b[0]) / 2 + (c - (a[0] + b[0]) / 2) * 0.18 + off, my = (a[1] + b[1]) / 2 + (c - (a[1] + b[1]) / 2) * 0.18 + off;
    s += `<path data-edge="${i}" d="M${a[0]},${a[1]} Q${mx},${my} ${b[0]},${b[1]}" fill="none" ${STY[e.basis] || STY.derived}${picked === i ? ' opacity="1"' : ' opacity=".7"'}><title>${esc(e.kind.replace(/_/g, ' '))} (${esc(e.basis.replace('_', ' '))})</title></path>`; });
  for (const n of nodes) { const [x, y] = pos.get(n.id); s += `<g data-member="${esc(n.id)}"><circle cx="${x}" cy="${y}" r="11" fill="${selected === n.id ? INK : '#fff'}" stroke="${INK}" stroke-width="1"/><text x="${x}" y="${y + 3.5}" text-anchor="middle" font-size="9.5" fill="${selected === n.id ? '#fff' : INK}">${esc(String(n.id).toUpperCase())}</text><title>${esc(n.name)}</title></g>`; }
  return `<svg class="mixrel" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="Relations among the members of this mix">${s}</svg>`;
}
