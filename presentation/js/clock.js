// Narrative · the presentation clock.
//
// Every timed thing on the pages runs on this one clock: the deck's step timer, the timed actions of a step (sequence() in
// deck.js), the typing on page 04, the timeline of page 02. Pause stops the clock; CSS transitions and Web Animations that
// are running in the page are held with it (deck.js pauses them through getAnimations()). Resume lets everything go on
// from where it stood, so a speaker can stop a page mid-sentence and pick it up again.
//
// The clock has a rate: at 2 it runs twice as fast as the wall clock, so every step, delay, typed letter and timeline on
// the page takes half as long. The deck sets each page's rate (main.js: pace), which is how the talk is fitted to its time.
//
//   clock.now()            milliseconds of presentation time (does not advance while paused)
//   clock.rate = r         presentation ms per wall-clock ms (default 1)
//   after(ms, fn)          a timer on presentation time: { cancel() }
//   every(ms, fn)          a repeating timer on presentation time: { cancel() }
//   clock.on('pause' | 'resume', fn)

const timers = new Set(), subs = { pause: new Set(), resume: new Set() };
let paused = false, rate = 1, t0 = 0, w0 = performance.now();   // presentation time t0 stood at wall time w0
const wall = () => performance.now();

export const clock = {
  get paused() { return paused; },
  now() { return paused ? t0 : t0 + (wall() - w0) * rate; },
  get rate() { return rate; },
  set rate(r) { r = Math.max(.1, +r || 1); if (r === rate) return; t0 = clock.now(); w0 = wall(); rate = r; if (!paused) for (const t of [...timers]) t.go(); },
  pause() { if (paused) return; t0 = clock.now(); paused = true; for (const t of timers) t.hold(); subs.pause.forEach((f) => f()); },
  resume() { if (!paused) return; w0 = wall(); paused = false; for (const t of [...timers]) t.go(); subs.resume.forEach((f) => f()); },
  on(ev, fn) { subs[ev].add(fn); return () => subs[ev].delete(fn); },
};

export function after(ms, fn) {
  const t = { due: clock.now() + ms, id: 0,
    hold() { clearTimeout(t.id); t.id = 0; },
    go() { t.hold(); t.id = setTimeout(fire, Math.max(0, (t.due - clock.now()) / rate)); },
    cancel() { t.hold(); timers.delete(t); } };
  const fire = () => { timers.delete(t); t.id = 0; fn(); };
  timers.add(t); if (!paused) t.go();
  return t;
}

export function every(ms, fn) {
  let cur = null, live = true;
  const tick = () => { if (!live) return; cur = after(ms, () => { fn(); tick(); }); };
  tick();
  return { cancel() { live = false; cur?.cancel(); } };
}
