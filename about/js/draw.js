// Narrative R1 · drawing helpers shared by the figures.
// Plants are drawn with the Tool's own six forms (tool/forms.js, a copy of src/mixui/forms.js: glyph()).
import { glyph } from '../tool/forms.js';
export { glyph };

export const NS = 'http://www.w3.org/2000/svg';
export function el(tag, attrs = {}, parent = null, html = null) {
  const n = document.createElementNS(NS, tag); for (const k in attrs) if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]);
  if (html !== null) n.innerHTML = html; if (parent) parent.append(n); return n;
}
export const r1 = (v) => Math.round(v * 10) / 10;
export const pts = (a) => a.map((p) => `${r1(p[0])},${r1(p[1])}`).join(' ');
export const dPath = (a, close = true) => a.map((p, i) => `${i ? 'L' : 'M'}${r1(p[0])} ${r1(p[1])}`).join('') + (close ? 'Z' : '');
export const area = (poly) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
export const smooth = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

// An axonometric of a ground plane: plan turned by phi, seen from elev above the horizon. Heights stay vertical.
export function axo({ phi = 22, elev = 27, S = 37, ox = 0, oy = 0 } = {}) {
  const c = Math.cos(phi * Math.PI / 180), s = Math.sin(phi * Math.PI / 180), k = Math.sin(elev * Math.PI / 180), cz = Math.cos(elev * Math.PI / 180);
  const P = (x, y, z = 0) => [ox + (x * c - y * s) * S, oy + (x * s + y * c) * k * S - z * cz * S];
  P.depth = (x, y) => x * s + y * c; P.S = S; P.cz = cz; P.axisY = [-s * S, c * k * S]; P.axisX = [c * S, s * k * S];
  return P;
}

// A value that follows its target (exponential easing, as a hand would move it). step(dt) says whether it is still moving.
export class Eased {
  constructor(v, tau = 0.26) { this.v = v; this.t = v; this.tau = tau; }
  set(t, instant = false) { this.t = t; if (instant) this.v = t; }
  step(dt) { const d = this.t - this.v; if (Math.abs(d) < 0.002) { this.v = this.t; return false; } this.v += d * (1 - Math.exp(-dt / this.tau)); return true; }
}

// One loop per figure: runs only while something moves and the figure is on screen.
export function ticker(host, tick) {
  let raf = 0, last = 0, visible = true, want = false;
  const frame = (now) => { raf = 0; const dt = Math.min(1 / 30, Math.max(0, (now - last) / 1000)) || 1 / 60; last = now; const moving = tick(dt); if (moving && visible) raf = requestAnimationFrame(frame); else want = moving; };
  const kick = () => { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } else if (!visible) want = true; };
  new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && want) { want = false; kick(); } }, { rootMargin: '120px 0px' }).observe(host);
  return { kick };
}

// client point -> the svg's own coordinates
export function local(svg, e) { const m = svg.getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, p.y]; }

// the Tool's muted plant tones (src/mixui/forms.js TONE)
export const TONE = { Tree: '#9eb299', Shrub: '#829a78', Grass: '#899c6b', Grass2: '#bdc49b', Groundcover: '#a0b78e', Fern: '#79936b', Pink: '#bd98ab', Gold: '#c3b57e', Violet: '#a89ab9', Ochre: '#c6a46a', Cream: '#c9c4a6', Blue: '#9aa8c0', Red: '#b48c98' };
