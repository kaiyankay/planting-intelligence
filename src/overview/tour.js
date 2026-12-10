// Phase 05 · DESIGN TOUR: the camera of the site scene, moved through the committed design. Nothing else.
//
// A tour is a list of stops (a camera each: whole site, a bed, the planted community, a close-up) that the stage works out
// from the committed plants (src/overview/overview.js, tourStops). This file only moves the REAL camera of the real scene
// from stop to stop and, on request, records the canvas while it does. It places, counts and draws no plant; it makes no
// frame of its own and no video that the canvas did not show.
//
//   the move       time based, on requestAnimationFrame: ease in and out, the zoom interpolated by its logarithm, the
//                  azimuth along its shorter way, the place so that it travels evenly ON SCREEN (far when zoomed out, slow
//                  when close). 2.5 to 4 s a leg, then a short hold. With reduced motion the legs are cuts.
//   pause          stops the clock in the middle of a leg; any hand on the canvas (pointer, wheel) pauses, it is never
//                  fought. Resume goes on from where the camera is now, also when the designer moved it meanwhile.
//   exit           the stage's: it stops the tour here and puts back the view and the camera the tour started from.
//   the year       optional: every `monthMs` of PLAYING time the stage is asked for the next month (one month state: the
//                  stage's own; this file keeps none).
//   recording      CanvasRecorder: canvas.captureStream + MediaRecorder (WebM), for exactly one run. Paused with the tour;
//                  a run that is left before its end writes no file.

const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
export const WEBM_TYPES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

// can this browser record a canvas to WebM? -> { ok, type }
export function recordSupport() {
  const C = typeof HTMLCanvasElement !== 'undefined' ? HTMLCanvasElement.prototype : null, MR = typeof window !== 'undefined' ? window.MediaRecorder : null;
  if (!C || typeof C.captureStream !== 'function' || !MR || typeof MR.isTypeSupported !== 'function') return { ok: false, type: null };
  const type = WEBM_TYPES.find((t) => { try { return MR.isTypeSupported(t); } catch { return false; } }) || null;
  return { ok: !!type, type };
}

// the camera between two cameras ({ az, el, zoom, x, y, z } of SiteScene), e in 0..1 (already eased)
export function mixCam(a, b, e) {
  const l0 = Math.log(a.zoom), l1 = Math.log(b.zoom), zoom = Math.exp(l0 + (l1 - l0) * e), daz = ((b.az - a.az + 540) % 360) - 180;
  // the place follows 1 / zoom: a metre travelled counts for what it is on screen at that moment
  const u = Math.abs(l1 - l0) < 0.02 ? e : (1 / zoom - 1 / a.zoom) / (1 / b.zoom - 1 / a.zoom), za = a.z ?? 0, zb = b.z ?? za;
  return { az: (((a.az + daz * e) % 360) + 360) % 360, el: a.el + (b.el - a.el) * e, zoom, x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: za + (zb - za) * u };
}
export const sameCam = (a, b) => !!a && !!b && Math.abs(Math.log(a.zoom / b.zoom)) < 0.004 && Math.abs((((a.az - b.az + 540) % 360) - 180)) < 0.2 && Math.abs(a.el - b.el) < 0.2 && Math.hypot(a.x - b.x, a.y - b.y) * a.zoom < 1.5;
// how long a leg takes: longer for a deeper zoom, a wider turn or a longer way across the screen
export function legMs(a, b) {
  const dz = Math.abs(Math.log(b.zoom / a.zoom)), daz = Math.abs(((b.az - a.az + 540) % 360) - 180), px = Math.hypot(b.x - a.x, b.y - a.y) * Math.min(a.zoom, b.zoom);
  return Math.round(Math.max(2500, Math.min(4000, 2100 + 620 * dz + 9 * daz + 0.5 * px + 14 * Math.abs(b.el - a.el))));
}

// One recording of a canvas. start() -> true | false; finish() -> Promise<{ blob, type } | null>; cancel() writes nothing.
export class CanvasRecorder {
  constructor(canvas, type, { fps = 30, bitsPerSecond = 8e6 } = {}) { this.canvas = canvas; this.type = type; this.fps = fps; this.bps = bitsPerSecond; this.chunks = []; this.mr = null; this.stream = null; this.error = null; }
  get on() { return !!this.mr && this.mr.state !== 'inactive'; }
  start() {
    try {
      this.stream = this.canvas.captureStream(this.fps); this.mr = new MediaRecorder(this.stream, { mimeType: this.type, videoBitsPerSecond: this.bps });
      this.mr.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.mr.onerror = (e) => { this.error = (e.error && e.error.message) || 'the recorder stopped'; };
      this.mr.start(1000); return true;
    } catch (e) { this.error = e.message || String(e); this._end(); return false; }
  }
  pause() { try { if (this.mr && this.mr.state === 'recording') this.mr.pause(); } catch { /* it goes on recording */ } }
  resume() { try { if (this.mr && this.mr.state === 'paused') this.mr.resume(); } catch { /* it stays paused */ } }
  finish() {
    return new Promise((done) => {
      const mr = this.mr; if (!mr || mr.state === 'inactive') { this._end(); done(null); return; }
      mr.onstop = () => { const blob = this.chunks.length ? new Blob(this.chunks, { type: 'video/webm' }) : null; this._end(); done(blob && blob.size > 0 && !this.error ? { blob, type: 'video/webm' } : null); };
      try { mr.stop(); } catch { this._end(); done(null); }
    });
  }
  cancel() { const mr = this.mr; if (mr) { mr.ondataavailable = null; mr.onstop = null; try { if (mr.state !== 'inactive') mr.stop(); } catch { /* already stopped */ } } this.chunks = []; this._end(); }
  _end() { if (this.stream) for (const t of this.stream.getTracks()) t.stop(); this.stream = null; this.mr = null; }
}

// scene: () => SiteScene (getCamera, setCamera, renderNow, _after, _cancelTween) · canvas: the canvas the designer's hand lands on
// onChange(event, detail): 'start' | 'leg' | 'stop' | 'pause' | 'resume' | 'done' | 'recorded' | 'off'
// onMonth(): asked every `monthMs` of playing time while `seasons` is on
export class DesignTour {
  constructor({ scene, canvas, onChange = () => {}, onMonth = null, holdMs = 900, endHoldMs = 1500, monthMs = 1500 }) {
    this.getScene = scene; this.onChange = onChange; this.onMonth = onMonth; this.holdMs = holdMs; this.endHoldMs = endHoldMs; this.monthMs = monthMs;
    this.stops = null; this.mode = 'off'; this.i = 0; this.phase = 'hold'; this.t = 0; this.ms = 0; this.from = null; this.to = null; this.home = null; this.rec = null; this.seasons = false; this.instant = false;
    this.clock = 0; this.mclock = 0; this.frames = 0; this._raf = 0; this._last = 0; this._tick = (now) => this.tick(now);
    const hand = () => { if (this.playing) this.pause('hand'); };
    canvas.addEventListener('pointerdown', hand, true); canvas.addEventListener('wheel', hand, { capture: true, passive: true });
  }
  get scene() { return this.getScene(); }
  get active() { return this.mode !== 'off'; }
  get playing() { return this.mode === 'play'; }
  get paused() { return this.mode === 'paused'; }
  get done() { return this.mode === 'done'; }
  get recording() { return !!this.rec; }
  state() { const s = this.stops && this.stops[this.i]; return { mode: this.mode, index: this.i, of: this.stops ? this.stops.length : 0, phase: this.phase, step: s ? s.key : null, bed: s ? s.bed ?? null : null, progress: this.phase === 'move' && this.ms ? Math.min(1, this.t / this.ms) : 1, recording: this.recording, seasons: this.seasons, playedMs: Math.round(this.clock), frames: this.frames, instant: this.instant }; }

  // stops: [{ key, label, cam, … }] (two or more). record: a CanvasRecorder (not started) or null.
  start(stops, { record = null, seasons = false, instant = false } = {}) {
    this.stop(); if (!stops || stops.length < 2) return false; const sc = this.scene;
    sc._cancelTween(); this.home = sc.getCamera(); this.stops = stops; this.seasons = !!seasons; this.instant = !!instant; this.clock = 0; this.mclock = 0; this.frames = 0; this.mode = 'play';
    if (record) {
      // a recording opens on the whole site: the camera is put there first, then the recorder starts
      sc.setCamera(stops[0].cam); sc._after(); sc.renderNow(); this.i = 0; this.phase = 'hold'; this.t = 0;
      if (!record.start()) { const why = record.error; this.stops = null; this.mode = 'off'; sc.setCamera(this.home); sc._after(); this.onChange('off', { error: why || 'the recorder did not start' }); return false; }
      this.rec = record;
    } else this._leg(0);
    this._last = 0; this._raf = requestAnimationFrame(this._tick); this.onChange('start', this.state()); return true;
  }
  _leg(i, from = this.scene.getCamera()) { this.i = i; this.from = from; this.to = this.stops[i].cam; this.ms = this.instant || sameCam(from, this.to) ? 0 : legMs(from, this.to); this.t = 0; this.phase = 'move'; }
  tick(now) {
    this._raf = 0; if (this.mode !== 'play') return; const sc = this.scene, dt = this._last ? Math.min(100, Math.max(0, now - this._last)) : 16; this._last = now; this.clock += dt; this.frames++;
    if (this.seasons && this.onMonth) { this.mclock += dt; if (this.mclock >= this.monthMs) { this.mclock -= this.monthMs; this.onMonth(); if (this.mode !== 'play') return; } }
    if (this.phase === 'move') {
      this.t += dt; const k = this.ms ? Math.min(1, this.t / this.ms) : 1; sc.setCamera(k >= 1 ? this.to : mixCam(this.from, this.to, ease(k))); sc.renderNow();
      if (k >= 1) { sc._after(); this.phase = 'hold'; this.t = 0; this.onChange('stop', this.state()); }
    } else {
      this.t += dt; if (this.rec) sc.renderNow();                       // a recording needs a frame on every tick, also while the camera rests
      const last = this.i === this.stops.length - 1;
      if (this.t >= (last ? this.endHoldMs : this.holdMs) * (this.instant ? 1.8 : 1)) { if (last) return this._finish(); this._leg(this.i + 1); this.onChange('leg', this.state()); }
    }
    this._raf = requestAnimationFrame(this._tick);
  }
  _finish() {
    this.mode = 'done'; const rec = this.rec, ms = Math.round(this.clock); this.rec = null; this.onChange('done', this.state());
    if (rec) rec.finish().then((r) => this.onChange('recorded', r ? { ...r, ms } : { blob: null, ms, error: rec.error || 'no frame was recorded' }));
  }
  pause(why = 'user') {
    if (this.mode !== 'play') return false; this.mode = 'paused'; if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; this._at = this.scene.getCamera();
    if (this.rec) this.rec.pause(); this.onChange('pause', { ...this.state(), why }); return true;
  }
  resume() {
    if (this.mode !== 'paused') return false; const sc = this.scene, cur = sc.getCamera(); sc._cancelTween();
    // the designer moved the camera while it was paused: the leg starts again from where the camera is now
    if (!sameCam(cur, this._at)) this._leg(this.i, cur);
    this.mode = 'play'; this._last = 0; if (this.rec) this.rec.resume(); this._raf = requestAnimationFrame(this._tick); this.onChange('resume', this.state()); return true;
  }
  // ends the tour where it is: the camera stays, a recording in progress is dropped (-> true when one was dropped)
  stop() {
    if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; const was = this.mode !== 'off', dropped = !!this.rec; if (this.rec) this.rec.cancel(); this.rec = null;
    this.stops = null; this.mode = 'off'; this.phase = 'hold'; this.i = 0; if (was) this.onChange('off', { dropped }); return dropped;
  }
}
