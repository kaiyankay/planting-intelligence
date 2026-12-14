// Planting Intelligence · fingers and the Apple Pencil on the drawing (02 Spatial Planning, 04 Planting Layout, 01 and 05 views).
//
// THE RULE, as in a drawing app:
//   · two fingers always move the view: pinch to zoom about the fingers, drag to pan. A stroke one finger had begun is withdrawn
//     (quietly: nothing is drawn or painted by a hand that turned out to be a pinch).
//   · with no Pencil, one finger is the tool: it draws, paints, selects; with no drawing tool, it moves the view (OrbitControls:
//     pan in the plan, turn in 3D).
//   · once a Pencil has touched the page (html[data-pen], assets/device.js), the Pencil is the tool and a finger only moves the
//     view and taps to select. A resting palm cannot draw.
// Tools ask navTouch(e) at the start of a stroke and leave the event alone when it says true; the view then takes it.
//
// The two-finger gesture is handled here, before any tool or the camera controls see it (window, capture, registered first):
// its pointer events stop here, the camera moves through the controls' own pan and zoom-to-cursor, and when the hand lifts the
// controls are told the pointers are gone (pointercancel), so the next touch starts clean. Mouse, trackpad and pen are untouched.
const D = window.PIDevice || { pen: false, touch: false };
const touches = new Map();        // pointerId -> { x, y } of every finger now on the drawing
const owned = new Set();          // fingers that belong to a two-finger gesture until they lift
const palms = new Set();          // touches that landed while the Pencil was on the glass: they reach no one until they lift
const synthetic = new WeakSet();
let gesture = null, penDown = 0;

const onDrawing = (t) => !!(t && t.closest && t.closest('#stage, #c3d, #draw, #cmpcplan, .mapframe') && !t.closest('#cmpwork button, #cmpwork [role="toolbar"], .pitop'));
const scene = () => { try { return window.GP && window.GP.view && window.GP.view.scene(); } catch { return null; } };

// asked by the tools at the start of a stroke: is this pointer the view's, not the tool's?
export function navTouch(e) {
  if (!e || e.pointerType !== 'touch') return false;
  return !!(D.pen || gesture || touches.size >= 2 || owned.has(e.pointerId));
}
export const gestureActive = () => !!gesture;

function mid() { const p = [...touches.values()].slice(0, 2); return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1 }; }
function begin() {
  const sc = scene(); if (!sc || !sc.controls) return;
  for (const id of touches.keys()) owned.add(id);
  // whatever a single finger had begun is withdrawn first: tools listen for this and cancel without committing
  dispatchEvent(new CustomEvent('pi:gesturestart'));
  const c = sc.controls; gesture = { m: mid(), enabled: c.enabled }; c.enabled = true; c.state = -1;
  try { sc._cancelTween && sc._cancelTween(); } catch { /* none running */ }
  document.documentElement.setAttribute('data-gesture', '1');
}
function move() {
  const sc = scene(); if (!sc || !gesture || touches.size < 2) return; const c = sc.controls, m = mid(), g = gesture.m;
  const k = m.d / g.d;
  if (Math.abs(k - 1) > 0.002 && c.enableZoom !== false) { c._updateZoomParameters(m.x, m.y); if (k > 1) c._dollyIn(1 / k); else c._dollyOut(k); }
  const dx = m.x - g.x, dy = m.y - g.y; if ((dx || dy) && c.enablePan !== false) c._pan(dx * (c.panSpeed || 1), dy * (c.panSpeed || 1));
  c.update(); gesture.m = m;
}
function end() {
  const sc = scene(); if (sc && sc.controls && gesture) { sc.controls.enabled = gesture.enabled; sc.controls.dispatchEvent({ type: 'end' }); }
  gesture = null; document.documentElement.removeAttribute('data-gesture');
}
// tell everything that listens on the drawing that a finger of the gesture is gone, so no one keeps it (OrbitControls, the tools)
function release(e) {
  const t = document.getElementById('c3d') || e.target;
  const ev = new PointerEvent('pointercancel', { pointerId: e.pointerId, pointerType: 'touch', isPrimary: e.isPrimary, clientX: e.clientX, clientY: e.clientY, bubbles: true, cancelable: false });
  synthetic.add(ev); t.dispatchEvent(ev);
}

function down(e) {
  if (synthetic.has(e)) return;
  if (e.pointerType === 'pen') { penDown++; return; }
  if (e.pointerType !== 'touch' || !onDrawing(e.target)) return;
  if (penDown) { palms.add(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); return; }      // a palm beside a Pencil that is drawing: nothing at all
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2 && !gesture) begin();
  if (gesture) { owned.add(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); }
}
function moved(e) {
  if (synthetic.has(e) || e.pointerType !== 'touch') return;
  if (palms.has(e.pointerId)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  if (!touches.has(e.pointerId)) return;
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (owned.has(e.pointerId)) { e.stopImmediatePropagation(); e.preventDefault(); if (gesture) move(); }
}
function up(e) {
  if (synthetic.has(e)) return;
  if (e.pointerType === 'pen') { penDown = Math.max(0, penDown - 1); return; }
  if (e.pointerType !== 'touch') return;
  if (palms.delete(e.pointerId)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  touches.delete(e.pointerId);
  if (owned.has(e.pointerId)) {
    owned.delete(e.pointerId); e.stopImmediatePropagation(); e.preventDefault(); release(e);
    if (gesture && touches.size < 2) end();
    if (gesture && touches.size >= 2) gesture.m = mid();       // a third finger stays: carry on from where the two now are
  }
}
addEventListener('pointerdown', down, { capture: true, passive: false });
addEventListener('pointermove', moved, { capture: true, passive: false });
addEventListener('pointerup', up, { capture: true, passive: false });
addEventListener('pointercancel', up, { capture: true, passive: false });
// iOS Safari also sends its own gesture events for a pinch: the page itself must not zoom while the drawing does
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => { if (onDrawing(e.target)) e.preventDefault(); }, { passive: false });
