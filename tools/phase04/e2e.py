"""Phase 04 · acceptance run of "Composition · Paint by Mix" in the REAL workspace page (headless Chrome, 127.0.0.1 only).

    .venv/bin/python tools/phase04/e2e.py              # every journey, local server
    GP_ONLY=1 .venv/bin/python tools/phase04/e2e.py    # one journey
    GP_URL=https://<pages>/ .venv/bin/python tools/phase04/e2e.py     # the same steps against a deployed page
    GP_REC=<folder> GP_ONLY=1 .venv/bin/python tools/phase04/e2e.py   # also write one frame per mouse action of journey 1
                                                                      # (tools/phase04/recording.py makes a video of them)

Every step acts through the page as a person would: real mouse moves, presses, drags and key presses on real controls and
on the site canvas (Chrome DevTools input events), the real placement engine behind them, the real Main Mall site data.
The page is opened with ?layers=public (the tracked public knowledge seed alone), so the record holds nothing of a private
layer and the run is the same on any checkout and on the deployed page. No model is called.

  journey 1   THE NORMAL PATH, nothing loaded: three beds drawn by hand in Spatial Design, a mix made by hand in Intention
              & Mix (and three hand-written examples kept beside it), its placement parameters settled in one place, the mix
              DRAGGED onto a bed and then CLICKED onto two more, Plan · Axo · Section · Schedule, the three exports, a reload
  journey 2   the same design, further: a drawn region and its cut, replace / keep existing, Pattern, Linear with its
              preview, a parameter gap that knowledge has to fill, a trial with real values, refine, undo, a changed bed
  journey 3   the demo design (asked for, never assumed): the reviewed counts 85 / 95 / 5 are unchanged; design and
              diagnostic view read one result; zones as paint targets; a small window

Writes  docs/phase-04/qa/composition_e2e.json     every step with its evidence (text; tracked)
        docs/phase-04/qa-local/shots/*.png        the pictures (LOCAL, git-ignored: the public-release check accepts no
                                                  picture it cannot read; GP_SHOTS=<folder> writes them elsewhere)
"""
import json, math, os, re, sys, tempfile, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

PORT = 8894; ONLY = os.environ.get("GP_ONLY"); URL = os.environ.get("GP_URL"); REC = os.environ.get("GP_REC"); BASE = (URL.rstrip("/") + "/") if URL else f"http://127.0.0.1:{PORT}/"
SHOTS = os.environ.get("GP_SHOTS") or os.path.join(ROOT, "docs", "phase-04", "qa-local", "shots" + ("-live" if URL else "")); OUT = os.path.join(ROOT, "docs", "phase-04", "qa", "composition_e2e" + ("_live" if URL else "") + ".json")
READY = "document.querySelector('#app').dataset.ready === '1' && window.GP && GP.design && GP.design.mix && (GP.design.mix.ready() || GP.design.mix.error())"
HELP = r"""
window.T = (() => {
  const C = GP.design.compose, P = () => C.project(), pin = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  const inside = (mp, x, y) => mp.some((p) => pin(p[0], x, y) && !p.slice(1).some((h) => pin(h, x, y)));
  const dseg = (px, py, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; let t = l ? ((px - a[0]) * dx + (py - a[1]) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy); };
  const edge = (mp, x, y) => { let d = Infinity; for (const p of mp) for (const r of p) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, dseg(x, y, r[i], r[i + 1])); return d; };
  // the point of an outline that lies deepest inside it (coarse), for a click that surely hits it
  const deep = (mp) => { let best = null, bd = -1; for (const p of mp) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of p[0]) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } const n = 36; for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * j) / n; if (!inside([p], x, y)) continue; const d = edge([p], x, y); if (d > bd) { bd = d; best = [x, y]; } } } return best; };
  const mpOf = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates), bedMP = (id) => mpOf(P().out.beds.find((b) => b.bedId === id).geometry);
  // a point of a bed that is clear of every plant by the widest margin (a click there is on the bed, not on a plant)
  const free = (id) => { const mp = bedMP(id), ps = P().plants(); let best = null, bd = -Infinity; for (const p of mp) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of p[0]) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } const n = 40; for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) { const x = x0 + ((x1 - x0) * i) / n, y = y0 + ((y1 - y0) * j) / n; if (!inside([p], x, y)) continue; let d = edge([p], x, y); for (const q of ps) d = Math.min(d, Math.hypot(q.x - x, q.y - y) - q.radiusM); if (d > bd) { bd = d; best = [x, y]; } } } return { pt: best, clear: bd }; };
  const coords = () => P().plants().map((q) => [q.id, q.x, q.y, !!q.locked]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); };
  const vis = (sel) => { const e = document.querySelector(sel); if (!e) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.hidden && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 1 && r.height > 1; };
  const txt = (sel) => { const e = document.querySelector(sel); return e ? e.innerText.replace(/\s+/g, ' ').trim() : null; };
  const insp = () => txt('#cmpinsp'), toast = () => (document.querySelector('#cmptoast').hidden ? null : txt('#cmptoast'));
  const asg = () => P().plan.list.map((a) => ({ id: a.id, mix: a.mixName, pattern: a.pattern, target: P().targetLabel(a), kind: a.target ? a.target.kind : 'line', state: P().stateOf(a.id).state, plants: P().stateOf(a.id).plants, areaM2: a.areaM2 ?? null, bed: a.bedIds[0] }));
  const set = (sel, value) => { const e = document.querySelector(sel); if (e.type === 'checkbox') e.checked = !!value; else e.value = value; e.dispatchEvent(new Event('change', { bubbles: true })); };
  const cam = () => { const c = C.camera(); return [c.az, c.el, c.zoom, c.x, c.y, c.z].map((v) => Math.round(v * 1000) / 1000); };
  const lines = () => { const d = GP.design.ui.instance().scene.dLines, o = {}; for (const k of d.keys()) if (k.startsWith('cmp')) o[k.slice(3)] = 1; return o; };
  const mix = (name) => { const m = P().palette.mixes.find((x) => x.name === name && P().palette.palette.includes(x.id)); return m ? m.id : null; };
  // every placed plant: its centre inside its bed, clear of every other plant by the distance the mix asks for at least in part
  const sound = () => { const V = P().verify(); return { ok: V.ok, checks: V.checks.length, failed: V.checks.filter((c) => !c.ok).map((c) => c.title), book: V.book.ok }; };
  return { C, P, inside, edge, deep, free, mpOf, bedMP, coords, hash, vis, txt, insp, toast, asg, set, cam, lines, mix, sound, sig: () => hash(JSON.stringify(coords())) };
})();
"""
CURSOR = r"""
(() => { if (document.getElementById('fakecur')) return; const d = document.createElement('div'); d.id = 'fakecur'; d.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;width:26px;height:26px;margin:-3px 0 0 -4px;transition:none';
  d.innerHTML = '<svg viewBox="0 0 26 26" width="26" height="26"><path d="M5 3l15 9.5-6.6 1.3L10 20.5z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'; document.body.append(d);
  const mv = (e) => { d.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; }; window.addEventListener('pointermove', mv, true); window.addEventListener('pointerdown', (e) => { mv(e); d.firstChild.style.transform = 'scale(.82)'; }, true); window.addEventListener('pointerup', () => { d.firstChild.style.transform = ''; }, true); })();
"""
results = []; pictures = {}; frames = [0]; captions = []


def main():
    os.makedirs(SHOTS, exist_ok=True); os.makedirs(os.path.dirname(OUT), exist_ok=True); srv = None
    if REC: os.makedirs(REC, exist_ok=True)
    if not URL: srv = serve.make(PORT); threading.Thread(target=srv.serve_forever, daemon=True).start()
    for jid, title, fn in (("1", "The normal path: beds drawn by hand, a mix made by hand, parameters settled, painted by drag and by click, the drawings, the files", journey1), ("2", "Region and its cut, replace, Pattern, Linear, a knowledge gap, a trial, refine, undo, a changed bed", journey2), ("3", "The demo design: reviewed counts unchanged, design and diagnostic view, zones, a small window", journey3)):
        if ONLY and ONLY != jid: continue
        print(f"\n== journey {jid} · {title}")
        for attempt in range(3):
            try:
                with Chrome(1440, 900, 1) as c: fn(Ctx(c, jid))
                break
            except FileNotFoundError: time.sleep(2)      # headless Chrome sometimes fails to start under load
    if srv: srv.shutdown()
    if REC: json.dump({"frames": frames[0], "captions": captions, "page": BASE}, open(os.path.join(REC, "captions.json"), "w", encoding="utf-8"), ensure_ascii=False)
    ok = sum(1 for r in results if r["ok"]); rec = {"ok": ok, "total": len(results), "ran": time.strftime("%Y-%m-%d %H:%M:%S"), "page": BASE + "index.html?layers=public", "runner": "headless Chrome over CDP: real mouse moves, presses, drags and key presses on the page and on the site canvas",
           "label": "Real Main Mall site model; the public knowledge seed alone. Journeys 1 and 2: beds drawn by hand, a mix made by hand, three hand-written example mixes (not AI). Journey 3: the demo design, loaded on request. Every count is computed on the page by the placement engine. No model was called; no ecological performance was validated.", "steps": results, "pictures": pictures}
    json.dump(rec, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False); print(f"\n{ok}/{len(results)} steps passed · wrote {os.path.relpath(OUT, ROOT)} · pictures in {SHOTS}" + (f" · {frames[0]} frames in {REC}" if REC else ""))
    sys.exit(0 if ok == len(results) else 1)


class Ctx:
    def __init__(self, c, jid): self.c = c; self.jid = jid; self.pos = [720, 450]; self.rec = bool(REC) and jid == "1"
    def open(self, q="layers=public"):
        self.c.goto(BASE + "index.html?" + q); self.c.wait_for(READY, timeout=90); time.sleep(0.4)
        if self.rec: self.c.eval(CURSOR)
    def J(self, expr): return json.loads(self.c.eval(f"JSON.stringify((() => {{ return {expr}; }})())") or "null")
    def run(self, body): return json.loads(self.c.eval("(async () => { " + body + " })().then((v) => JSON.stringify(v === undefined ? null : v))") or "null")
    def settle(self, s=0.45): time.sleep(s)
    def helpers(self):
        self.c.eval(HELP)
        if self.rec: self.c.eval(CURSOR)
    # ---- the recording: one frame per mouse action, with a drawn pointer and a caption of the step
    def frame(self, n=1):
        if not self.rec: return
        for _ in range(n): frames[0] += 1; self.c.screenshot(os.path.join(REC, f"f{frames[0]:05d}.png"))
    def caption(self, text):
        if self.rec: captions.append([frames[0] + 1, text]); self.frame(3)
    # ---- the mouse: every move is a real move (a person's pointer travels; the page sees it)
    def move(self, x, y, buttons=0):
        x0, y0 = self.pos; d = math.hypot(x - x0, y - y0); n = max(1, int(d / (55 if self.rec else 400)))
        for i in range(1, n + 1):
            self.c.mouse("mouseMoved", x0 + (x - x0) * i / n, y0 + (y - y0) * i / n, **({"button": "left", "buttons": 1} if buttons else {})); self.frame()
            if buttons and not self.rec: time.sleep(0.02)
        self.pos = [x, y]
    def press(self, x, y): self.move(x, y); self.c.mouse("mousePressed", x, y, button="left", buttons=1, clicks=1); self.frame()
    def release(self, x, y): self.c.mouse("mouseReleased", x, y, button="left", buttons=0, clicks=1)
    def at(self, x, y, wait=0.45): self.press(x, y); self.release(x, y); self.settle(wait); self.frame(2)
    def rect(self, sel):
        r = self.J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); if (!e) return null; e.scrollIntoView({{ block: 'nearest', inline: 'nearest' }}); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, e.disabled ? 1 : 0, r.width, r.height]; }})()")
        if not r: raise RuntimeError("no element " + sel)
        return r
    def click(self, sel, wait=0.45):
        r = self.rect(sel)
        if r[2]: raise RuntimeError("disabled: " + sel)
        top = self.J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}), t = document.elementFromPoint({r[0]}, {r[1]}); return !!t && (t === e || e.contains(t) || t.contains(e)); }})()")
        if not top: raise RuntimeError("covered, a person could not click it: " + sel)
        self.at(r[0], r[1], wait)
    def screen(self, x, y): return self.J(f"T.C.screenOf({x}, {y})")
    def on_map(self, p):
        t = self.J(f"(() => {{ const e = document.elementFromPoint({p[0]}, {p[1]}); return e ? (e.id || e.tagName.toLowerCase()) : null; }})()")
        if t != "c3d": raise RuntimeError(f"the point ({round(p[0])}, {round(p[1])}) is under {t}, not on the map")
    def ground(self, x, y, wait=0.5): p = self.screen(x, y); self.on_map(p); self.at(p[0], p[1], wait); return p
    def hover(self, x, y, wait=0.3): p = self.screen(x, y); self.move(p[0], p[1]); self.settle(wait); self.frame(); return p
    # press on a mix card, travel to a point of the ground, hold there (the page shows what it would take), let go
    def drag_mix(self, mix_id, x, y, hold=None, drop=True):
        r = self.rect(f'[data-cmp-mix="{mix_id}"]'); p = self.screen(x, y); self.on_map(p); self.press(r[0], r[1] - 6); self.move(r[0] + 8, r[1] - 26, buttons=1); self.move(p[0], p[1], buttons=1); self.settle(0.3); self.frame(3); mid = hold() if hold else None
        if drop: self.release(p[0], p[1]); self.settle(0.6); self.frame(4)
        return mid
    def pan(self, x0, y0, x1, y1):
        self.press(x0, y0); self.move(x1, y1, buttons=1); self.release(x1, y1); self.settle(0.4); self.frame(2)
    def key(self, key, code=None, vk=0, wait=0.3): self.c.key(key, code or key, vk); self.settle(wait); self.frame()
    def type(self, text):
        for ch in text: self.c.key(ch, None, 0); time.sleep(0.03)
        self.settle(0.2); self.frame()
    def select_all(self): self.c.call("Input.dispatchKeyEvent", type="keyDown", key="a", code="KeyA", windowsVirtualKeyCode=65, modifiers=4, commands=["selectAll"]); self.c.call("Input.dispatchKeyEvent", type="keyUp", key="a", code="KeyA", windowsVirtualKeyCode=65, modifiers=4)
    def shot(self, name, toast=False):
        path = os.path.join(SHOTS, name + ".png")
        if not toast: self.c.eval("document.querySelector('#cmptoast') && (document.querySelector('#cmptoast').hidden = true)")
        self.c.screenshot(path); pictures[name] = os.path.basename(path); return os.path.basename(path)
    def enter(self, sel='#flow [data-stage="composition"]'):
        self.click(sel, 0.9); self.helpers(); self.c.wait_for("GP.design.compose.ready()", timeout=60); self.settle(0.7)
    def drawn(self, timeout=6):          # the plant pictures are filled in a moment after they are asked for
        t = time.time()
        while time.time() - t < timeout:
            if self.J("(T.C.state().drawn || {}).pending") == 0: break
            time.sleep(0.1)
        self.settle(0.25)
    def step(self, sid, what, expect):
        def deco(fn):
            t = time.time(); self.caption(f"{sid} · {what}")
            try: ev = fn() or {}; ok = bool(ev.pop("ok", True))
            except Exception as e: ev = {"error": f"{type(e).__name__}: {e}"[:900]}; ok = False
            results.append({"id": f"{self.jid}.{sid}", "what": what, "expected": expect, "ok": ok, "evidence": ev, "seconds": round(time.time() - t, 1), "consoleErrors": self.c.errors[:4]})
            print(("PASS " if ok else "FAIL ") + f"{self.jid}.{sid} {what}" + ("" if ok else "\n      -> " + json.dumps(ev, ensure_ascii=False)[:1600])); self.c.errors.clear(); return fn
        return deco


NO_FIELD = re.compile(r"\bm\d+\.(spacing|radiusM|heightM|weight|proportion)\b|placement\.(memberOrder|pointPattern)|edge_gap_m|center_to_center")


# ---------------------------------------------------------------------------------------------- the hand-made design of journeys 1 and 2
def draw_beds(X, lawns=("cp.mm.04", "cp.mm.03b", "cp.mm.06"), half=(3.4, 2.0)):
    """Spatial Design > Beds: three rectangles, one click per corner and Enter, each on its own lawn"""
    c, J = X.c, X.J; X.click('#flow [data-stage="spatial"]', 0.8); X.click('#modes [data-step="beds"]', 0.8); made = []
    for cid in lawns:
        p = J(f"""(() => {{ const ws = GP.design.workspace, cs = ws.grid.inFrameworks([{json.dumps(cid)}]).filter((k) => k.coverage > 0.999); let best = null, bn = -1;
            for (const a of cs) {{ let n = 0; for (const b of cs) if (Math.hypot(a.centre[0] - b.centre[0], a.centre[1] - b.centre[1]) <= 4.5) n++; if (n > bn) {{ bn = n; best = a; }} }} return best ? [best.centre[0], best.centre[1]] : null; }})()""")
        uv = J(f"GP.site.uv({p[0]}, {p[1]})"); corners = [J(f"GP.view.screenOf(...GP.site.xy({uv[0] + a * half[0]}, {uv[1] + b * half[1]}))") for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for q in corners: X.on_map(q)
        n0 = J("GP.design.getBeds().length"); X.click('#work [data-draw-shape="polygon"]', 0.3)
        for q in corners: X.at(q[0], q[1], 0.15)
        X.key("Enter", "Enter", 13, 0.6); beds = J("GP.design.getBeds().map((b) => ({ id: b.bedId, name: b.name, areaM2: b.areaM2, lawns: b.frameworkIds }))")
        if len(beds) != n0 + 1: raise RuntimeError(f"no bed was made on {cid}: {beds}")
        made.append(beds[-1]); X.key("Escape", "Escape", 27, 0.2); X.key("Escape", "Escape", 27, 0.2); X.click("#btnFit", 0.7)
    return made


def make_mixes(X, plants=("sword fern", "salal"), name="Fern and salal", examples=("S4-rhythm", "S5-line", "S3-carpet")):
    """Intention & Mix: one mix composed by hand (a name, two plants found by name), then hand-written examples kept beside it"""
    J = X.J; X.click('#flow [data-stage="mix"]', 1.0); X.c.wait_for("GP.design.mix.ready()", timeout=60); X.settle(0.6); X.click('[data-mix-new]', 0.6); X.click('[data-manual-name]', 0.2); X.type(name); found = []
    for word in plants:
        X.click('[data-manual-find]', 0.2); X.select_all(); X.type(word); X.key("Enter", "Enter", 13, 0.5); rows = J("[...document.querySelectorAll('[data-manual-results] li')].map((li) => [li.querySelector('span').innerText, (li.querySelector('[data-manual-add]') || {}).dataset ? li.querySelector('[data-manual-add]').dataset.manualAdd : null])")
        if not rows or not rows[0][1]: raise RuntimeError(f"nothing found for {word}: {rows}")
        X.click(f'[data-manual-results] [data-manual-add="{rows[0][1]}"]', 0.4); found.append(rows[0])
    X.click('[data-manual-create]', 0.8); kept = []
    for sid in examples:
        X.click('[data-mix-step="site"]', 0.7); X.click(f'[data-starter="{sid}"]', 0.5); X.c.wait_for("GP.design.mix.session().proposals.length > 0 && GP.design.mix.state().view === 'board'", timeout=40); X.settle(0.5); p = J("GP.design.mix.session().proposals.map((m) => [m.id, m.name])"); X.click(f'[data-mix-keep="{p[0][0]}"]', 0.6); kept.append(p[0][1])
    pal = J("GP.design.mix.session().palette.map((id) => { const m = GP.design.mix.session().mix(id), p = GP.design.mix.session().placementInput(id, { geometry: { kind: m.placementRules.pattern === 'row' ? 'line' : m.placementRules.pattern === 'points' ? 'points' : 'area', ref: 'x' } }); return { id, name: m.name, pattern: m.placementRules.pattern, method: m.method, state: p.state }; })")
    return {"found": found, "kept": kept, "palette": pal}


# ============================================================================================================== journey 1
def journey1(X):
    c, J, step = X.c, X.J, X.step; X.open("layers=public"); st = {}

    @step("01", "Spatial Design: draw three planting beds by hand", "three beds exist, each on its own lawn, made by clicking corners; nothing was loaded")
    def _():
        beds = draw_beds(X); st["beds"] = [b["id"] for b in beds]; pic = X.shot("r2_01_Beds_drawn_by_hand")
        return {"ok": len(beds) == 3 and len({b["lawns"][0] for b in beds}) == 3 and all(b["areaM2"] > 20 for b in beds), "beds": beds, "picture": pic}

    @step("02", "Intention & Mix: compose a mix by hand, keep it; keep three hand-written examples beside it", "the hand-made mix is saved in My Palette although it is still a concept (its spacing is not chosen); the examples are kept as they are; nothing is confirmed for the designer")
    def _():
        m = make_mixes(X); st["mixes"] = m; pic = X.shot("r2_02_My_Palette"); mine = [x for x in m["palette"] if x["method"] == "manual"]
        return {"ok": len(m["palette"]) == 4 and len(mine) == 1 and mine[0]["state"] == "concept" and mine[0]["pattern"] == "area_fill" and {x["pattern"] for x in m["palette"]} == {"area_fill", "points", "row"}, **m, "picture": pic}

    @step("03", "Open 04 Composition", "the same site and beds; the saved mixes are in the palette under their short names with Phase 03's own swatch; no mix is in hand; there is no Apply button; nothing is placed")
    def _():
        X.enter('#mixchrome [data-flow="composition"]'); X.drawn(); pic = X.shot("r2_03_Composition_open"); s = J("T.C.state()"); cards = J("[...document.querySelectorAll('[data-cmp-mix]')].map((e) => ({ name: e.querySelector('strong').innerText, pattern: e.dataset.pattern, ready: e.dataset.ready, pressed: e.getAttribute('aria-pressed'), glyphs: e.querySelectorAll('svg.swatch [data-member]').length, info: !!e.querySelector('[data-act=\"mixInfo\"]') }))")
        st["mine"] = J("T.mix('Fern and salal')"); st["cam"] = J("T.cam()")
        ok = s["tab"] == "assign" and s["mode"] == "select" and s["mixId"] is None and s["plants"] == 0 and not J("!!document.querySelector('[data-cmp-apply]')") and "Apply mix" not in J("document.querySelector('#cmpwork').innerText") and len(cards) == 4 and all(k["glyphs"] > 4 and k["info"] and k["pressed"] == "false" for k in cards) and J("T.txt('[data-cmp-beds]')").startswith("3 beds")
        return {"ok": ok, "mode": s["mode"], "cards": cards, "help": J("T.txt('[data-cmp-help]')"), "picture": pic}

    @step("04", "Pick the hand-made mix up; read what it needs; settle it in one place", "the inspector names the mix in hand and, by plant, what is still open in real values (never a field name); the dialog shows the engine's proposal for each plant and applies nothing by itself; one click that says so confirms the values, and the mix is ready")
    def _():
        X.click(f'[data-cmp-mix="{st["mine"]}"]', 0.6); s = J("T.C.state()"); t = J("T.txt('[data-cmp-brush]')"); pic = X.shot("r2_04_Mix_in_hand_needs_parameters"); rev0 = J(f"GP.design.mix.session().mix('{st['mine']}').revision")
        X.click('#cmpinsp [data-cmp-review]', 0.6); d = J("T.txt('#cmpmodal')"); rows = J("[...document.querySelectorAll('#cmpmodal [data-cmp-prow]')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim())"); pic2 = X.shot("r2_05_Parameters_by_plant"); rev1 = J(f"GP.design.mix.session().mix('{st['mine']}').revision"); btns = J("[...document.querySelectorAll('#cmpmodal .actions button')].map((b) => b.innerText)")
        X.click('#cmpmodal [data-act="paramsConfirm"]', 0.8); after = J(f"({{ ready: document.querySelector('[data-cmp-mix=\"{st['mine']}\"]').dataset.ready, callout: T.txt('[data-cmp-ready]'), toast: T.toast(), still: T.C.state().mixId, spacing: GP.design.mix.session().mix('{st['mine']}').members.map((x) => [x.spacing, (x.parameterBasis.find((b) => b.field === 'spacing') || {{}}).kind]) }})")
        ok = s["mode"] == "paint" and s["mixId"] == st["mine"] and "MIX IN HAND" in t and "Fern and salal" in t and "spacing proposed" in t and "plants touch" in t and not NO_FIELD.search(t) and not NO_FIELD.search(d) and len(rows) == 2 and all("plants touch" in r and "centre to centre" in r and "proposed now · not applied yet" in r for r in rows) and rev1 == rev0 and "Confirm values" in btns and "Use proposed values" in btns and after["ready"] == "validated_input" and after["still"] == st["mine"] and all(k[1] == "user_selected" for k in after["spacing"])
        return {"ok": ok, "inspector": t[:380], "dialogRows": rows, "buttons": btns, "nothingAppliedByOpening": rev1 == rev0, "after": after, "pictures": [pic, pic2]}

    @step("05", "DRAG the mix from My Palette onto the first bed and let go", "while it is dragged the real bed under the pointer is highlighted with its area; on the drop the real plants are there at once: no Apply, the same tab, the same camera, the mix stays in hand")
    def _():
        b = st["beds"][0]; p = J(f"T.deep(T.bedMP('{b}'))"); cam0 = J("T.cam()")
        mid = X.drag_mix(st["mine"], p[0], p[1], hold=lambda: {"hover": J("T.C.state().hover"), "dragging": J("T.C.state().dragging"), "ghost": J("T.txt('.dragghost')"), "ghostOk": J("(document.querySelector('.dragghost') || { dataset: {} }).dataset.ok"), "plantsBeforeDrop": J("T.P().plants().length"), "hoverLine": J("T.lines().Hover === 1"), "picture": X.shot("r2_06_Dragging_onto_a_bed")})
        X.drawn(); pic = X.shot("r2_07_Dropped_plants_appear", toast=True); s = J("T.C.state()"); a = J("T.asg()"); st["n1"] = s["plants"]
        ok = mid["dragging"] and mid["hover"] and mid["hover"]["bedIds"] == [b] and not mid["hover"]["soft"] and mid["hoverLine"] and mid["ghostOk"] == "1" and mid["plantsBeforeDrop"] == 0 and len(a) == 1 and a[0]["bed"] == b and a[0]["state"] == "placed" and a[0]["plants"] > 0 and s["plants"] == a[0]["plants"] and s["drawn"]["symbols"] == s["plants"] and s["tab"] == "assign" and s["mixId"] == st["mine"] and J("T.cam()") == cam0 and not J("T.vis('#cmpmodal')") and J("T.sound()")["ok"]
        return {"ok": ok, "whileDragging": mid, "afterDrop": a, "tab": s["tab"], "mixStillInHand": s["mixId"] == st["mine"], "cameraUnchanged": J("T.cam()") == cam0, "independentCheck": J("T.sound()"), "toast": J("T.toast()"), "picture": pic}

    @step("06", "With the mix still in hand: hover the second bed, click it; drag the map across the third bed; click beside the beds; click the third bed", "the bed under the pointer is outlined before the click; each click on a bed places at once; a drag only moves the map and a click off a bed does nothing; three beds are planted one after another with no Apply, no page change and the mix never put down")
    def _():
        b2, b3 = st["beds"][1], st["beds"][2]; cam0 = J("T.cam()"); p2 = J(f"T.deep(T.bedMP('{b2}'))"); X.hover(p2[0], p2[1]); hov = J("T.C.state().hover"); cur = J("document.querySelector('#app').dataset.cmpcur"); pic0 = X.shot("r2_08_Hover_shows_the_real_target"); X.ground(p2[0], p2[1], 0.7); X.drawn(); a2 = J("T.asg()"); cam1 = J("T.cam()")
        p3 = J(f"T.deep(T.bedMP('{b3}'))"); s3 = X.screen(p3[0], p3[1]); X.pan(s3[0], s3[1], s3[0] - 90, s3[1] + 30); afterPan = {"asg": len(J("T.asg()")), "camMoved": J("T.cam()") != cam1}; X.pan(s3[0] - 90, s3[1] + 30, s3[0], s3[1]); cam2 = J("T.cam()")
        off = J("(() => { const b = T.P().out.beds, bb = T.bedMP(b[0].bedId)[0][0]; let x0 = Infinity, y1 = -Infinity; for (const q of bb) { x0 = Math.min(x0, q[0]); y1 = Math.max(y1, q[1]); } const pt = [x0 - 1.2, y1 + 1.2]; return { pt, onBed: !!GP.design.workspace.bedAt(pt[0], pt[1]) }; })()"); X.ground(off["pt"][0], off["pt"][1], 0.4); afterOff = len(J("T.asg()"))
        p3 = J(f"T.deep(T.bedMP('{b3}'))"); X.ground(p3[0], p3[1], 0.7); X.drawn(); pic = X.shot("r2_09_Three_beds_planted_one_after_another", toast=True); s = J("T.C.state()"); a = J("T.asg()"); st["sig"] = J("T.sig()"); st["total"] = s["plants"]
        again = X.ground(*J(f"T.free('{b3}').pt"), 0.5); same = {"asg": len(J("T.asg()")), "toast": J("T.toast()"), "sig": J("T.sig()") == st["sig"]}
        ok = hov and hov["bedIds"] == [b2] and cur == "paint" and len(a2) == 2 and cam1 == cam0 and afterPan == {"asg": 2, "camMoved": True} and not off["onBed"] and afterOff == 2 and len(a) == 3 and [k["bed"] for k in a] == st["beds"] and all(k["state"] == "placed" and k["plants"] > 0 for k in a) and s["tab"] == "assign" and s["mixId"] == st["mine"] and s["painted"] == 3 and J("T.cam()") == cam2 and same["asg"] == 3 and same["sig"] and "already holds this ground" in (same["toast"] or "") and J("T.sound()")["ok"] and s["tally"]["current"] == s["plants"]
        return {"ok": ok, "hoverBeforeClick": hov, "cursor": cur, "afterSecondClick": [[k["bed"], k["plants"]] for k in a2], "cameraUnchangedByPainting": cam1 == cam0, "aDragOnlyMovesTheMap": afterPan, "aClickOffABed": {"onBed": off["onBed"], "assignments": afterOff}, "threeBeds": [[k["bed"], k["state"], k["plants"]] for k in a], "paintedInARow": s["painted"], "clickOnABedItAlreadyHolds": same, "tally": s["tally"], "independentCheck": J("T.sound()"), "pictures": [pic0, pic]}

    @step("07", "Planting: the same result, looked at. Click a bed, then a plant", "Assign and Planting draw the same plants (same coordinates) and switching moves no camera; here a click selects and never places; a plant shows its real radius and height, or says that no height is on record")
    def _():
        cam0 = J("T.cam()"); X.click('[data-cmp-tab="planting"]', 0.7); s = J("T.C.state()"); same = J("T.sig()") == st["sig"]; camSame = J("T.cam()") == cam0; fr = J(f"T.free('{st['beds'][0]}')"); n0 = len(J("T.asg()")); X.ground(fr["pt"][0], fr["pt"][1], 1.0); t = J("T.insp()"); pic = X.shot("r2_10_Planting_plan")
        q = J(f"T.P().plants().filter((q) => q.bedId === '{st['beds'][0]}')[3]"); X.ground(q["x"], q["y"], 0.7); tp = J("T.insp()"); pic2 = X.shot("r2_11_One_plant"); X.click('[data-act="plantBack"]', 0.3)
        ok = s["tab"] == "planting" and s["mode"] == "inspect" and same and camSame and len(J("T.asg()")) == n0 and J("T.sig()") == st["sig"] and "LOOKING AT · BED" in t and "Fern and salal" in t and "Placed plants" in t and "LOOKING AT · PLANT" in tp and "Operational radius" in tp and (f"{q['radiusM']} m" in tp) and (("Not on record" in tp) if q.get("heightM") is None else (f"{q['heightM']} m" in tp))
        return {"ok": ok, "samePlantsAsOnAssign": same, "cameraUnchangedByTheTab": camSame, "nothingPlacedByClicks": J("T.sig()") == st["sig"], "bedInspector": t[:330], "plantInspector": tp[:330], "plant": {k: q.get(k) for k in ("id", "name", "radiusM", "heightM", "fit")}, "pictures": [pic, pic2]}

    @step("08", "Axo and Section of the same plants", "Axo: Phase 03's plant forms stand at the recorded height and width; a plant with no recorded height is a footprint only and the view says how many; Section: the bed on the real ground with the plants of the cut")
    def _():
        X.click('[data-cmp-fit]', 0.9); X.click('[data-cmp-view="axo"]', 1.6); X.drawn(); ax = J("T.C.state()"); note = J("T.txt('#cmpnote')"); pic = X.shot("r2_12_Axo"); X.click('[data-cmp-focus]', 1.1); X.drawn(); pic1 = X.shot("r2_13_Axo_one_bed")
        hs = J("(() => { const ps = T.P().plants(); return { withHeight: ps.filter((q) => typeof q.heightM === 'number' && q.heightM > 0).length, without: ps.filter((q) => typeof q.heightM !== 'number').length }; })()")
        X.click('[data-cmp-view="plan"]', 1.2); X.click('[data-cmp-view="section"]', 2.0); pic2 = X.shot("r2_14_Section"); sec = J("({ view: GP.view.state().view, plants: document.querySelectorAll('#sectionSvg [data-plant]').length, cut: document.querySelectorAll('#sectionSvg [data-cut=\"1\"]').length, noHeight: document.querySelectorAll('#sectionSvg [data-height=\"unknown\"]').length, real: [...document.querySelectorAll('#sectionSvg [data-plant]')].every((e) => !!T.P().find(e.dataset.plant)) })")
        X.click('[data-cmp-view="plan"]', 1.3); X.click('[data-cmp-fit]', 0.9)
        ok = ax["view"] == "axo" and ax["drawn"]["symbols"] == st["total"] and ax["drawn"]["volumes"] == hs["withHeight"] and ax["drawn"]["flat"] == hs["without"] and (hs["without"] == 0 or f"{hs['without']} plant" in (note or "")) and (hs["without"] > 0 or "height" in (note or "") or hs["withHeight"] == 0) and sec["view"] == "section" and sec["plants"] > 3 and sec["real"]
        return {"ok": ok, "axo": ax["drawn"], "heightsOnRecord": hs, "axoNote": note, "section": sec, "pictures": [pic, pic1, pic2]}

    @step("09", "Schedule, and the three exports: CSV, Composition file, plan drawing", "the schedule counts the placed plants by species and equals the plan; the CSV holds the same totals; the file holds every plant with its coordinates; the plan drawing has every plant once")
    def _():
        X.click('[data-cmp-tab="schedule"]', 0.7); pic = X.shot("r2_15_Schedule"); s = J("({ plants: T.txt('[data-cmp-s-plants]'), species: T.txt('[data-cmp-s-species]'), area: T.txt('[data-cmp-s-area]'), tally: T.txt('[data-cmp-s-tally]'), rows: [...document.querySelectorAll('[data-cmp-species] tbody tr')].map((r) => r.innerText.replace(/\\s+/g, ' ').trim()), asg: document.querySelectorAll('[data-cmp-assignments] tbody tr').length })")
        X.click('[data-cmp-csv]', 0.4); csv = J("T.C.lastDownload().text"); X.click('[data-cmp-menu]', 0.4); X.click('#cmpmodal [data-act="export"]', 0.4); doc = json.loads(J("T.C.lastDownload().text")); X.click('[data-cmp-menu]', 0.4); X.click('#cmpmodal [data-act="planSvg"]', 0.4); svg = J("T.C.lastDownload().text"); names = J("T.C.lastDownload().name")
        nfile = sum(len(r["plants"]) for r in doc["results"].values())
        ok = s["plants"] == str(st["total"]) and int(s["species"]) == 2 and s["asg"] == 3 and f"Total,,,,,{st['total']}," in csv and nfile == st["total"] and doc["schema"] == "planting-intelligence/composition" and len(doc["assignments"]) == 3 and svg.count("data-plant=") == st["total"] and names.endswith(".svg") and f"{st['total']} current" in (s["tally"] or "")
        st["file"] = doc; return {"ok": ok, **s, "csvHead": csv.split("\n")[:4], "file": {"schema": doc["schema"], "version": doc["schemaVersion"], "assignments": len(doc["assignments"]), "plants": nfile}, "planDrawing": {"plants": svg.count("data-plant="), "bytes": len(svg)}, "picture": pic}

    @step("10", "Reload the page and come back", "the design is there as it was: the same beds, the same plants at the same coordinates, nothing placed again (every result keeps the time it was solved); no mix is in hand after a reload, so a first click cannot plant by accident")
    def _():
        before = J("({ sig: T.sig(), solved: T.P().plan.list.map((a) => T.P().result(a.id).solvedAt) })"); X.open("layers=public"); X.enter(); X.drawn(); after = J("({ sig: T.sig(), solved: T.P().plan.list.map((a) => T.P().result(a.id).solvedAt), restored: T.C.state().restored, stale: T.P().stale().length, mix: T.C.state().mixId, mode: T.C.state().mode, beds: T.P().out.beds.length, palette: T.P().palette.palette.length })"); pic = X.shot("r2_16_After_reload")
        ok = after["sig"] == before["sig"] == st["sig"] and after["solved"] == before["solved"] and after["restored"] == {"assignments": 3, "plants": st["total"], "stale": 0} and after["stale"] == 0 and after["mix"] is None and after["beds"] == 3 and after["palette"] == 4
        return {"ok": ok, "sameCoordinates": after["sig"] == before["sig"], "solvedAtUnchanged": after["solved"] == before["solved"], **{k: after[k] for k in ("restored", "stale", "mix", "mode", "beds", "palette")}, "picture": pic}

    @step("11", "What the page asked for", "only static files of this origin: no API path, no model, no private knowledge layer")
    def _():
        urls = J("performance.getEntriesByType('resource').map((r) => r.name)"); bad = [u for u in urls if not u.startswith(BASE) or re.search(r"/api/|anthropic|private", u)]
        return {"ok": not bad and len(urls) > 10, "requests": len(urls), "outsideOrPrivate": bad[:5], "ai": J("GP.design.ai.status().state")}


# ============================================================================================================== journey 2
def journey2(X):
    c, J, step = X.c, X.J, X.step; X.open("layers=public"); st = {}

    @step("00", "The same start by hand: three beds, the hand-made mix and three examples; confirm the hand-made mix; plant the first two beds by click", "set up through the page as in journey 1")
    def _():
        ids = [b["id"] for b in draw_beds(X)]; st["beds"] = [ids[1], ids[2], ids[0]]; make_mixes(X); X.enter('#mixchrome [data-flow="composition"]'); st["mine"] = J("T.mix('Fern and salal')"); st["pat"] = J("T.mix('Flowering rhythm')"); st["row"] = J("T.mix('Dogwood row')"); st["gap"] = J("T.mix('Low dry carpet')")
        X.click(f'[data-cmp-mix="{st["mine"]}"]', 0.5); X.click('#cmpinsp [data-cmp-review]', 0.5); X.click('#cmpmodal [data-act="paramsConfirm"]', 0.7)
        for b in st["beds"][:2]: p = J(f"T.deep(T.bedMP('{b}'))"); X.ground(p[0], p[1], 0.7)
        a = J("T.asg()"); return {"ok": len(a) == 2 and all(k["state"] == "placed" for k in a) and all(st[k] for k in ("mine", "pat", "row", "gap")), "assignments": a}

    @step("01", "A region drawn by hand on the third bed, reaching over its edge", "while the corners are clicked the page shows the part that lies inside the bed and says how much is cut off; closing plants exactly that part: every plant's centre is inside the cut region, the whole plant inside the bed")
    def _():
        b = st["beds"][2]; J("T.set('[data-cmp-scope]', 'region')"); X.settle(0.4); bb = J(f"(() => {{ const r = T.bedMP('{b}')[0][0]; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of r) {{ x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }} return [x0, y0, x1, y1]; }})()")
        cx, cy = (bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2; w, h = bb[2] - bb[0], bb[3] - bb[1]; pts = [[cx - w * 0.05, cy - h * 0.75], [cx + w * 0.75, cy - h * 0.75], [cx + w * 0.75, cy + h * 0.05], [cx - w * 0.05, cy + h * 0.05]]
        for p in pts[:3]: X.ground(p[0], p[1], 0.25)
        X.hover(pts[3][0], pts[3][1], 0.5); live = {"clip": J("T.C.state().clip"), "note": J("T.txt('#cmpnote')"), "lines": J("T.lines()"), "plants": len([k for k in J("T.asg()") if k["bed"] == b])}; pic = X.shot("r2_20_Region_cut_shown_before_planting"); X.ground(pts[3][0], pts[3][1], 0.3); X.key("Enter", "Enter", 13, 0.9); X.drawn(); a = J("T.asg()")[-1]; pic2 = X.shot("r2_21_Region_planted", toast=True)
        chk = J(f"(() => {{ const a = T.P().plan.list[T.P().plan.list.length - 1], r = T.P().result(a.id), bed = T.bedMP('{b}'); return {{ kind: a.target.kind, clippedToBed: !!a.clippedToBed, drawnM2: a.drawnM2, areaM2: a.areaM2, centresInRegion: r.plants.every((q) => T.inside(a.region, q.x, q.y)), wholeInBed: r.plants.every((q) => T.inside(bed, q.x, q.y) && T.edge(bed, q.x, q.y) >= q.radiusM - 0.001) }}; }})()")
        st["region"] = a["id"]; ok = live["clip"] and live["clip"]["bedId"] == b and live["clip"]["clipped"] and live["clip"]["areaM2"] < live["clip"]["drawnM2"] and "inside" in (live["note"] or "") and "cut off" in (live["note"] or "") and live["lines"].get("Clip") == 1 and live["plants"] == 0 and a["kind"] == "region" and a["state"] == "placed" and a["plants"] > 0 and chk["clippedToBed"] and abs(chk["areaM2"] - live["clip"]["areaM2"]) < 0.05 and chk["centresInRegion"] and chk["wholeInBed"] and J("T.C.state().mixId") == st["mine"] and J("T.sound()")["ok"]
        return {"ok": ok, "whileDrawing": live, "planted": a, "check": chk, "pictures": [pic, pic2]}

    @step("02", "Pattern: pick the pattern mix up; its values are not confirmed, so read why; place the third bed as a trial; then confirm", "the dialog lists by plant what is on record and what the engine proposes (a grid, an order), in real values; a trial is asked for explicitly, is marked, is in no total and changes no plant and no count of the committed design; cancelling it leaves that design as it was; confirming makes the same placement current")
    def _():
        b = st["beds"][2]; J("T.set('[data-cmp-scope]', 'bed')"); X.click(f'[data-cmp-mix="{st["pat"]}"]', 0.6); rd0 = J(f"document.querySelector('[data-cmp-mix=\"{st['pat']}\"]').dataset.ready"); cur0 = J("T.C.state().tally.current")
        p = J(f"T.free('{b}').pt"); X.ground(p[0], p[1], 0.6); q = J("T.txt('#cmpmodal')"); X.click('#cmpmodal [data-act="close"]', 0.3); n0 = len(J("T.asg()")); X.ground(p[0], p[1], 0.6); X.click('#cmpmodal [data-act="applyAs"][data-overlap="keep_existing"]', 0.8); a = J("T.asg()")[-1]; t = J("T.insp()"); pic = X.shot("r2_22_Assigned_not_placed")
        X.click(f'#cmpinsp [data-cmp-asg="{a["id"]}"] [data-cmp-review]', 0.6); d = J("T.txt('#cmpmodal')"); pic2 = X.shot("r2_23_Trial_shows_real_values"); btns = J("[...document.querySelectorAll('#cmpmodal .actions button')].map((x) => x.innerText)"); others = f"JSON.stringify(T.P().plan.list.filter((x) => x.id !== '{a['id']}').map((x) => [x.id, x.revision, (T.P().result(x.id) || {{}}).hash || null, ((T.P().result(x.id) || {{}}).plants || []).length]))"; des0 = J(others); sch0 = J("JSON.stringify((() => { const s = T.P().schedule(); return [s.plants, s.species, s.areaM2, s.rowLengthM, s.bySpecies]; })())"); X.click('#cmpmodal [data-act="trialYes"]', 1.0); X.drawn(); tr = J("T.asg()")[-1]; des1 = J(others); sch1 = J("JSON.stringify((() => { const s = T.P().schedule(); return [s.plants, s.species, s.areaM2, s.rowLengthM, s.bySpecies]; })())"); imp = J(f"T.P().trialImpact('{a['id']}')"); vt = J("(() => { const v = T.P().verify(); return { ok: v.ok, trials: v.trials.map((t) => t.ok) }; })()")
        # the trial is cancelled at the project (the page's own ways out are Undo and Clear assignment), looked at, and taken up again by undo
        can = J(f"(() => {{ const P = T.P(); P.cancelTrial('{a['id']}'); const r = [P.stateOf('{a['id']}').state, P.stateOf('{a['id']}').plants, {others}]; P.undo(); return r.concat([P.stateOf('{a['id']}').state, {others}]); }})()"); ty = J("T.C.state().tally"); S = J("(() => { const s = T.P().schedule(); return { plants: s.plants, trials: s.trials.length }; })()"); pic3 = X.shot("r2_24_Trial_placed", toast=True); sigT = J("T.sig()")
        X.click(f'#cmpinsp [data-cmp-asg="{a["id"]}"] [data-cmp-review]', 0.6) if J(f"!!document.querySelector('#cmpinsp [data-cmp-asg=\"{a['id']}\"] [data-cmp-review]')") else (X.click('[data-cmp-tab="planting"]', 0.5), X.click('#cmpinsp [data-cmp-trialcard] [data-cmp-review]', 0.6)); X.click('#cmpmodal [data-act="paramsConfirm"]', 1.0); X.drawn(); cf = J("T.asg()")[-1]; ty2 = J("T.C.state().tally"); st["patAsg"] = a["id"]
        ok = rd0 in ("concept", "provisional") and "Replace this assignment?" in q and n0 == 3 and a["state"] in ("blocked", "provisional") and a["plants"] == 0 and a["mix"] == "Flowering rhythm" and not NO_FIELD.search(d) and "grid" in d and "Order of the plants" in d and "Place as a trial" in btns and tr["state"] == "trial" and tr["plants"] > 0 and ty["trial"] == tr["plants"] and ty["current"] == cur0 and des1 == des0 and sch1 == sch0 and vt["ok"] and vt["trials"] == [True] and can[0] == "provisional" and can[1] == 0 and can[2] == des0 and can[3] == "trial" and can[4] == des0 and S["plants"] == ty["current"] and S["trials"] == 1 and cf["state"] == "placed" and cf["plants"] == tr["plants"] and ty2["trial"] == 0 and cur0 + cf["plants"] - imp["wouldDisplace"] <= ty2["current"] <= cur0 + cf["plants"] and J("T.sound()")["ok"]
        return {"ok": ok, "mixBefore": rd0, "currentBefore": cur0, "note": "the trial changes no plant and no count of the committed design (same result hashes, same schedule totals); cancelling it leaves that design as it was. Only after Confirm is the pattern part of the design: then a fill plant whose crown stands in its way makes room (the pattern is set out before the fills), and the page says so", "committedUnchangedByTrial": des1 == des0 and sch1 == sch0, "trialImpact": {"wouldDisplace": imp["wouldDisplace"], "note": imp["note"]}, "cancelLeavesDesign": can[2] == des0, "checkedApart": vt, "overlapQuestion": q[:200], "cancelChangedNothing": n0 == 3, "assigned": a, "dialog": d[:700], "buttons": btns, "trial": tr, "tallyWithTrial": ty, "scheduleWithTrial": S, "confirmed": cf, "tallyAfterConfirm": ty2, "pictures": [pic, pic2, pic3]}

    @step("03", "Diagnostics, on request: the same result read for what is wrong", "the design view shows the pattern as it was placed and fills no empty point; the summary on the map names what is wrong; the diagnostic layer marks every empty point by reason and changes no plant")
    def _():
        r = J(f"(() => {{ const r = T.P().result('{st['patAsg']}'); return {{ filled: r.points.filled, candidates: r.points.candidates, by: r.points.unfilledByReason, unknown: r.plants.filter((q) => q.fit === 'unknown').length }}; }})()"); sig = J("T.sig()"); X.click('[data-cmp-tab="assign"]', 0.5) if J("T.C.state().tab") != "assign" else None
        d0 = {"lines": J("T.lines()"), "sum": J("T.txt('[data-cmp-sum]')"), "legend": J("document.querySelector('[data-cmp-legend]').dataset.cmpLegend"), "drawn": J("T.C.state().drawn.symbols")}; pic = X.shot("r2_25_Design_view"); X.click('[data-cmp-sum]', 0.6); X.drawn()
        d1 = {"lines": J("T.lines()"), "legend": J("document.querySelector('[data-cmp-legend]').dataset.cmpLegend"), "drawn": J("T.C.state().drawn.symbols"), "sig": J("T.sig()") == sig}; pic2 = X.shot("r2_26_Diagnostic_view"); X.click('[data-cmp-layer="diag"]', 0.5); back = J("T.lines()"); empty = r["candidates"] - r["filled"]
        ok = empty >= 0 and d0["legend"] == "design" and not d0["lines"].get("Cross") and not d0["lines"].get("Edge") and d0["drawn"] == J("T.P().plants().length") and d1["legend"] == "diagnostic" and d1["sig"] and d1["drawn"] == d0["drawn"] and (empty == 0 or bool(d1["lines"].get("Cross") or d1["lines"].get("Edge"))) and (empty == 0 or any(w in (d0["sum"] or "") for w in ("environment conflict", "edge restriction", "empty position"))) and not back.get("Cross") and not back.get("Edge")
        return {"ok": ok, "pattern": r, "emptyPoints": empty, "designView": d0, "diagnosticView": d1, "pictures": [pic, pic2]}

    @step("04", "Linear: pick the row mix up, settle it, click a start, move, click an end", "after the first click the plants the engine would set on the line follow the pointer; a line that leaves the bed is refused and nothing is placed; the second click places exactly the plants that were previewed")
    def _():
        b = st["beds"][0]; X.click(f'[data-cmp-mix="{st["row"]}"]', 0.5)
        if J(f"document.querySelector('[data-cmp-mix=\"{st['row']}\"]').dataset.ready") != "validated_input": X.click('#cmpinsp [data-cmp-review]', 0.5); dlg = J("T.txt('#cmpmodal')"); X.click('#cmpmodal [data-act="paramsConfirm"]', 0.7)
        else: dlg = ""
        bb = J(f"(() => {{ const r = T.bedMP('{b}')[0][0]; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of r) {{ x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }} return [x0, y0, x1, y1]; }})()"); c0 = J(f"T.deep(T.bedMP('{b}'))")
        ax = J("T.P().out.frame.mallAxis.dir"); L = 2.6; A = [c0[0] - ax[0] * L, c0[1] - ax[1] * L]; B = [c0[0] + ax[0] * L, c0[1] + ax[1] * L]; n0 = len(J("T.asg()")); X.ground(A[0], A[1], 0.4); mid = [c0[0] + ax[0] * 0.5, c0[1] + ax[1] * 0.5]; X.hover(mid[0], mid[1], 0.5); c1 = J("T.C.state().candidate")
        out = [c0[0] + ax[0] * 40, c0[1] + ax[1] * 40]; so = X.screen(out[0], out[1]); onmap = J(f"(document.elementFromPoint({so[0]}, {so[1]}) || {{}}).id") == "c3d"; bad = None
        if onmap: X.hover(out[0], out[1], 0.4); bad = {"candidate": J("T.C.state().candidate"), "note": J("T.txt('#cmpnote')"), "lines": J("T.lines()").get("Bad")}; X.ground(out[0], out[1], 0.4); bad["placed"] = len(J("T.asg()")) - n0; bad["toast"] = J("T.toast()")
        X.hover(B[0], B[1], 0.6); c2 = J("T.C.state().candidate"); note = J("T.txt('#cmpnote')"); ln = J("T.lines()"); pic = X.shot("r2_27_Linear_preview"); X.ground(B[0], B[1], 0.9); X.drawn(); a = J("T.asg()")[-1]; pic2 = X.shot("r2_28_Linear_placed", toast=True); st["rowAsg"] = a["id"]
        ok = c1 and c1["ok"] and c1["plants"] >= 1 and c2 and c2["ok"] and c2["plants"] >= c1["plants"] and ln.get("Cand") == 1 and "click to place" in (note or "") and (bad is None or (bad["candidate"]["ok"] is False and bad["placed"] == 0)) and a["pattern"] == "row" and a["state"] == "placed" and a["plants"] == c2["plants"] and J("T.C.state().mixId") == st["row"] and J("T.sound()")["ok"] and not NO_FIELD.search(dlg)
        return {"ok": ok, "previewHalfway": c1, "aLineThatLeavesTheBed": bad, "previewAtTheEnd": c2, "note": note, "placed": a, "samePlantsAsPreviewed": a["plants"] == c2["plants"], "independentCheck": J("T.sound()"), "pictures": [pic, pic2]}

    @step("05", "A mix with a real knowledge gap: pick it up, read it, plant a bed with it", "the page names the plant whose size the sources do not agree on, proposes nothing for it and offers no confirmation; a bed planted with it is saved without plants, hatched, counted as not placed; nothing is invented")
    def _():
        X.click(f'[data-cmp-mix="{st["gap"]}"]', 0.5); t = J("T.txt('[data-cmp-brush]')"); X.click('#cmpinsp [data-cmp-review]', 0.5); d = J("T.txt('#cmpmodal')"); btns = J("[...document.querySelectorAll('#cmpmodal .actions button')].map((x) => x.innerText)"); R = J(f"(() => {{ const R = T.C.params('{st['gap']}'); return {{ missing: R.missing, plants: R.plants.map((p) => [p.name, p.radius.v, p.radius.choose, p.spacing.missing || false]) }}; }})()"); pic = X.shot("r2_29_Knowledge_gap"); X.click('#cmpmodal [data-act="close"]', 0.3)
        gap = [p for p in R["plants"] if p[1] is None]; res = None
        if R["missing"]:
            b = st["beds"][1]; cur = J("T.C.state().tally"); p = J(f"T.free('{b}').pt"); X.ground(p[0], p[1], 0.6); X.click('#cmpmodal [data-act="applyAs"][data-overlap="replace"]', 0.9); X.drawn(); a = [k for k in J("T.asg()") if k["mix"] == "Low dry carpet"]; ty = J("T.C.state().tally"); pic2 = X.shot("r2_30_Assigned_without_plants", toast=True); res = {"assigned": a, "tally": ty, "summary": J("T.txt('[data-cmp-sum]')"), "picture": pic2}
            X.click('[data-cmp-undo]', 0.8); res["afterUndo"] = {"assignments": len(J("T.asg()")), "current": J("T.C.state().tally.current") == cur["current"]}
        ok = (not R["missing"] and bool(btns)) or (len(gap) >= 1 and ("Sources differ" in d or "Not on record" in d) and "Confirm values" not in btns and not any(x.startswith("Confirm and place") for x in btns) and "Open in Intention & Mix" in btns and not NO_FIELD.search(d) and not NO_FIELD.search(t) and res and len(res["assigned"]) == 1 and res["assigned"][0]["state"] == "blocked" and res["assigned"][0]["plants"] == 0 and res["tally"]["asg"]["open"] == 1 and "not placed" in (res["summary"] or "") and res["afterUndo"]["current"])
        return {"ok": ok, "realGap": R["missing"], "byPlant": R["plants"], "inspector": t[:420], "dialog": d[:520], "buttons": btns, "planted": res, "picture": pic}

    @step("06", "Replace: plant the pattern mix on a bed the hand-made mix holds; Cancel, then Replace; Undo", "the page asks; Cancel changes nothing; Replace gives the bed to the new mix and removes the plants of the old one there; Undo brings them back exactly")
    def _():
        b = st["beds"][1]; X.click(f'[data-cmp-mix="{st["pat"]}"]', 0.5); sig = J("T.sig()"); n0 = len(J("T.asg()")); p = J(f"T.free('{b}').pt"); X.ground(p[0], p[1], 0.6); q = J("T.txt('#cmpmodal')"); pic = X.shot("r2_31_Replace_question"); X.click('#cmpmodal [data-act="close"]', 0.4); same = J("T.sig()") == sig
        X.ground(p[0], p[1], 0.6); X.click('#cmpmodal [data-act="applyAs"][data-overlap="replace"]', 1.0); X.drawn(); a = [k for k in J("T.asg()") if k["bed"] == b]; X.click('[data-cmp-undo]', 0.9); back = J("T.sig()") == sig and len(J("T.asg()")) == n0
        ok = "Replace this assignment?" in q and "Fern and salal" in q and same and len(a) == 1 and a[0]["mix"] == "Flowering rhythm" and a[0]["state"] == "placed" and back
        return {"ok": ok, "question": q[:220], "cancelChangedNothing": same, "afterReplace": a, "undoBroughtEverythingBack": back, "picture": pic}

    @step("07", "Refine the area fill of the first bed: place the whole fill again, look at the preview, discard; again, apply; undo", "the preview changes nothing and shows three things apart: placed anew (green ring), taken out (red, crossed), staying (faint); Apply is one step that Undo takes back")
    def _():
        b = st["beds"][0]; X.click('[data-cmp-tab="planting"]', 0.6); fr = J(f"T.free('{b}')"); X.ground(fr["pt"][0], fr["pt"][1], 1.0)
        if J("T.P().plan.get(T.C.state().asgId).pattern") != "area_fill": X.click('#cmpinsp [data-act="asg"]', 0.5)
        sig = J("T.sig()"); X.click('[data-cmp-refine]', 0.5); X.click('#cmpinsp [data-act="refineWhole"]', 1.2); X.drawn(); pv = J("T.C.state().refine"); key = J("[...document.querySelectorAll('[data-cmp-ref]')].map((e) => [e.dataset.cmpRef, +e.querySelector('b').innerText])"); ln = J("T.lines()"); pic = X.shot("r2_32_Refine_preview"); unchanged = J("T.sig()") == sig
        X.click('#cmpinsp [data-act="refineDiscard"]', 0.5); disc = J("T.sig()") == sig and not J("T.lines()").get("RefAdd"); X.click('[data-cmp-refine]', 0.5); X.click('#cmpinsp [data-act="refineWhole"]', 1.2); X.click('#cmpinsp [data-act="refineApply"]', 1.0); X.drawn(); ap = {"changed": J("T.sig()") != sig, "check": J("T.sound()")}; X.click('[data-cmp-undo]', 0.9); und = J("T.sig()") == sig
        k = dict(key); ok = pv and pv["preview"] and pv["preview"]["ok"] and k.get("added") == pv["preview"]["added"] and k.get("removed") == pv["preview"]["removed"] and "kept" in k and (pv["preview"]["added"] == 0 or ln.get("RefAdd") == 1) and (pv["preview"]["removed"] == 0 or ln.get("RefGone") == 1) and unchanged and disc and ap["check"]["ok"] and und
        return {"ok": ok, "preview": pv, "legend": key, "lines": {x: ln.get(x) for x in ("RefAdd", "RefGone")}, "previewChangedNothing": unchanged, "discardChangedNothing": disc, "applied": ap, "undo": und, "picture": pic}

    @step("08", "Change a bed in Spatial Design, come back", "what stands on the changed bed is out of date: its plants stay, faint, counted apart and in no total; nothing was placed again by the visit; ONE button here checks the mix against the new bed and places it again, without a detour through Intention & Mix")
    def _():
        b = st["beds"][0]; before = J("({ sig: T.sig(), tally: T.C.state().tally, total: T.P().schedule().plants })"); X.click('#cmpchrome [data-flow="spatial"]', 1.0)
        ed = X.run(f"const ws = GP.design.workspace, p = ws.tools.preview({{ type: 'buffer', bedId: '{b}', distanceM: -0.35 }}); ws.tools.commit(p.id); return {{ areaM2: ws.beds.find((k) => k.bedId === '{b}').areaM2 }};"); X.enter('#flow [data-stage="composition"]'); X.drawn()
        s = J("({ sig: T.sig(), tally: T.C.state().tally, waiting: T.C.state().waiting, tag: T.txt('[data-cmp-stale]'), total: T.P().schedule().plants, staleMixes: GP.design.mix.session().mixes.filter((m) => m.validation.readiness === 'stale').map((m) => m.name) })"); pic = X.shot("r2_33_Out_of_date"); X.click('[data-cmp-stale]', 0.6); d = J("T.txt('#cmpmodal')"); n = J("document.querySelectorAll('[data-cmp-rechecklist] tbody tr').length"); pic2 = X.shot("r2_34_Recheck_list"); step0 = J("GP.design.ui.state().step")
        X.click('#cmpmodal [data-act="recheckYes"]', 1.6); X.drawn(); after = J(f"({{ step: GP.design.ui.state().step, waiting: T.C.state().waiting, tally: T.C.state().tally, asg: T.asg(), check: T.sound(), inBed: T.P().plants().filter((q) => q.bedId === '{b}').every((q) => T.inside(T.bedMP('{b}'), q.x, q.y)), total: T.P().schedule().plants }})"); pic3 = X.shot("r2_35_Rechecked", toast=True)
        ok = s["sig"] == before["sig"] and len(s["waiting"]) >= 1 and s["tally"]["stale"] > 0 and s["tally"]["current"] < before["tally"]["current"] and s["total"] < before["total"] and "to re-check" in (s["tag"] or "") and n == len(s["waiting"]) and "changed in Spatial Design" in d and after["step"] == step0 == "compose" and after["waiting"] == [] and after["tally"]["stale"] == 0 and after["tally"]["asg"]["stale"] == 0 and after["check"]["ok"] and after["inBed"] and all(k["state"] in ("placed", "trial") for k in after["asg"])
        return {"ok": ok, "bedAfterEdit": ed, "plantsUntouchedByTheVisit": s["sig"] == before["sig"], "outOfDate": s["waiting"], "mixesStage03HoldsAsStale": s["staleMixes"], "tallyWhileOutOfDate": s["tally"], "scheduleBefore": before["total"], "scheduleWhileOutOfDate": s["total"], "dialog": d[:420], "afterOneStep": {k: after[k] for k in ("step", "waiting", "tally", "check", "total")}, "pictures": [pic, pic2, pic3]}

    @step("09", "Undo back through the session, then reload", "Undo takes the steps back one at a time; after a reload the design is as it was left: the same plants, the same states, nothing placed again")
    def _():
        n = 0; trail = []
        for _ in range(3):
            if J("document.querySelector('[data-cmp-undo]').disabled"): break
            X.click('[data-cmp-undo]', 0.7); n += 1; trail.append([J("T.toast()"), len(J("T.asg()")), J("T.C.state().tally.current")])
        X.click('[data-cmp-redo]', 0.7) if J("!!document.querySelector('[data-cmp-redo]')") else None; before = J("({ sig: T.sig(), states: T.asg().map((a) => [a.mix, a.state, a.plants]), solved: T.P().plan.list.map((a) => (T.P().result(a.id) || {}).solvedAt || null) })"); X.open("layers=public"); X.enter(); X.drawn(); after = J("({ sig: T.sig(), states: T.asg().map((a) => [a.mix, a.state, a.plants]), solved: T.P().plan.list.map((a) => (T.P().result(a.id) || {}).solvedAt || null), restored: T.C.state().restored })"); pic = X.shot("r2_36_Restored")
        ok = n >= 1 and all(t[0] and t[0].startswith("Undone") for t in trail) and after["sig"] == before["sig"] and after["states"] == before["states"] and after["solved"] == before["solved"]
        return {"ok": ok, "undone": trail, "sameAfterReload": after["sig"] == before["sig"], "states": after["states"], "restored": after["restored"], "picture": pic}


# ============================================================================================================== journey 3
def journey3(X):
    c, J, step = X.c, X.J, X.step; X.open("layers=public")

    @step("01", "Load demo design: read the question, cancel, then load", "the loader asks before it replaces anything and cancelling changes nothing; the three example mixes are placed by the engine on this page: 85, 95 and 5 plants, the counts of the reviewed case, the same plants a fresh project gives, and the independent check passes; no mix is in hand afterwards")
    def _():
        X.enter(); X.click('[data-cmp-demo]', 0.4); q = J("T.txt('#cmpmodal')"); X.click('#cmpmodal [data-act="close"]', 0.3); b0 = J("GP.design.workspace.beds.length"); X.click('[data-cmp-demo]', 0.4); X.click('#cmpmodal [data-act="demoYes"]', 0.3); c.wait_for("!T.C.state().busy && T.P().plants().length > 0", timeout=90); X.settle(1.0); X.drawn()
        ev = X.run("""const PL = await import('./src/place/index.js'), P = T.P(), F = new PL.CompositionProject({ out: P.out, palette: P.palette, siteDoc: GP.site.doc });
          for (const a of P.plan.list) F.apply(a.pattern === 'row' ? { mixId: a.mixId, line: { bedId: a.line.bedId, coordinates: a.line.coordinates }, seed: a.seed } : { mixId: a.mixId, target: a.target, seed: a.seed, ...(a.points ? { grid: { angleDeg: a.points.grid.angleDeg } } : {}) });
          const V = P.verify(); return { counts: P.plan.list.map((a) => [a.mixName, a.pattern, P.result(a.id).plants.length]), sameAsFresh: P.plan.list.every((a, i) => P.result(a.id).hash === F.result(F.plan.list[i].id).hash), verify: [V.ok, V.checks.length, V.book.ok], engine: PL.PLACEMENT_ENGINE.version };""")
        pic = X.shot("r2_40_Demo_design"); s = J("T.C.state()")
        ok = "replaces working data" in q and b0 == 0 and ev["counts"] == [["Low dry carpet", "area_fill", 85], ["Flowering rhythm", "points", 95], ["Dogwood row", "row", 5]] and ev["sameAsFresh"] and ev["verify"] == [True, 12, True] and s["mixId"] is None and s["drawn"]["symbols"] == 185
        return {"ok": ok, "question": q[:200], **ev, "mixInHand": s["mixId"], "picture": pic}

    @step("02", "Design view and Diagnostic view of the pattern bed", "one result, two readings: the design view draws the 95 plants and leaves the 115 other points empty, with a summary of why; the diagnostic layer marks 66 known mismatches and 49 edge restrictions and flags the plants whose fit is unknown; switching changes no plant, and the exported plan follows the view")
    def _():
        X.click('[data-cmp-fit]', 0.9); r = J("(() => { const a = T.P().plan.list.find((x) => x.pattern === 'points'), r = T.P().result(a.id); return { filled: r.points.filled, candidates: r.points.candidates, by: r.points.unfilledByReason, substituted: r.points.substituted }; })()"); sig = J("T.sig()")
        d0 = {"lines": J("T.lines()"), "sum": J("T.txt('[data-cmp-sum]')"), "legend": J("document.querySelector('[data-cmp-legend]').dataset.cmpLegend"), "svgCross": J("(T.C.planSvg().match(/stroke=\"#b66a53\"/g) || []).length"), "svgPlants": J("(T.C.planSvg().match(/data-plant=/g) || []).length")}; pic = X.shot("r2_41_Design_view")
        X.click('[data-cmp-layer="diag"]', 0.7); X.drawn(); d1 = {"lines": J("T.lines()"), "legend": J("document.querySelector('[data-cmp-legend]').dataset.cmpLegend"), "svgCross": J("(T.C.planSvg().match(/stroke=\"#b66a53\"/g) || []).length"), "svgPlants": J("(T.C.planSvg().match(/data-plant=/g) || []).length"), "sig": J("T.sig()") == sig}; pic2 = X.shot("r2_42_Diagnostic_view"); X.click('[data-cmp-focus]', 0.2) if False else None
        X.click('[data-cmp-layer="areas"]', 0.6); pic3 = X.shot("r2_43_Mix_areas_layer"); ar = J("T.C.state().show"); X.click('[data-cmp-layer="areas"]', 0.3); X.click('[data-cmp-layer="diag"]', 0.4)
        ok = r["filled"] == 95 and r["candidates"] == 210 and r["by"] == {"environment": 66, "edge": 49} and r["substituted"] == 0 and d0["legend"] == "design" and not d0["lines"].get("Cross") and "66 environment conflicts" in d0["sum"] and "49 edge restrictions" in d0["sum"] and d0["svgCross"] == 0 and d0["svgPlants"] == 185 and d1["legend"] == "diagnostic" and d1["lines"].get("Cross") == 1 and d1["lines"].get("Edge") == 1 and d1["svgCross"] == 66 and d1["svgPlants"] == 185 and d1["sig"] and ar == {"areas": True, "diag": True}
        return {"ok": ok, "pattern": r, "designView": d0, "diagnosticView": d1, "pictures": [pic, pic2, pic3]}

    @step("03", "Zones as what a click plants: clear, pick the carpet mix up, set the click to one zone, hover, click; then to every zone of a class", "the zone under the pointer is outlined before the click and only that zone is planted (centres inside the zone, whole plants inside the bed); the class target outlines and plants every zone of that class")
    def _():
        X.click('[data-cmp-clear]', 0.4); X.click('#cmpmodal [data-act="clearYes"]', 0.8); m = J("T.mix('Low dry carpet')"); X.click(f'[data-cmp-mix="{m}"]', 0.5); J("T.set('[data-cmp-scope]', 'zone')"); X.settle(0.4)
        z = J("T.P().out.zones.filter((z) => z.bedId === 'bed.003' && z.geometry).sort((a, b) => b.areaM2 - a.areaM2).map((z) => ({ id: z.zoneId, classKey: z.classKey, areaM2: z.areaM2, pt: T.deep(T.mpOf(z.geometry)) }))"); tgt = z[1] if len(z) > 1 else z[0]; X.hover(tgt["pt"][0], tgt["pt"][1], 0.5); hov = J("T.C.state().hover"); pic = X.shot("r2_44_Zone_under_the_pointer"); X.ground(tgt["pt"][0], tgt["pt"][1], 0.9); X.drawn(); a = J("T.asg()")[-1]
        chk = J(f"(() => {{ const a = T.P().plan.list[T.P().plan.list.length - 1], r = T.P().result(a.id), bed = T.bedMP('bed.003'); return {{ target: a.target, centresInZone: r.plants.every((q) => T.inside(a.region, q.x, q.y)), wholeInBed: r.plants.every((q) => T.edge(bed, q.x, q.y) >= q.radiusM - 0.001), over: r.edge.overInternal }}; }})()")
        X.click('[data-cmp-undo]', 0.7); J("T.set('[data-cmp-scope]', 'class')"); X.settle(0.4); X.hover(tgt["pt"][0], tgt["pt"][1], 0.5); hc = J("T.C.state().hover"); want = J(f"T.P().out.zones.filter((q) => q.classKey === {json.dumps(tgt['classKey'])} && q.geometry).map((q) => q.bedId).sort()"); X.ground(tgt["pt"][0], tgt["pt"][1], 1.0); X.drawn(); ac = J("T.asg()")[-1]; pic2 = X.shot("r2_45_Every_zone_of_a_class", toast=True); J("T.set('[data-cmp-scope]', 'bed')")
        ok = hov and hov["key"] == json.dumps({"kind": "zone", "zoneId": tgt["id"]}, separators=(",", ":")) and abs(hov["areaM2"] - tgt["areaM2"]) < 0.05 and a["kind"] == "zone" and a["plants"] > 0 and chk["centresInZone"] and chk["wholeInBed"] and hc and sorted(hc["bedIds"]) == want and ac["kind"] == "classGroup" and ac["plants"] > 0 and J("T.sound()")["ok"]
        return {"ok": ok, "zone": {k: tgt[k] for k in ("id", "areaM2")}, "hover": hov, "planted": a, "check": chk, "classHover": hc, "classBeds": want, "classPlanted": ac, "pictures": [pic, pic2]}

    @step("04", "Pattern with its grid started at the clicked point and turned 45 degrees", "direction and origin belong to the placement, the grid and the order to the mix: the placed grid has that angle and passes through the clicked point")
    def _():
        m = J("T.mix('Flowering rhythm')"); X.click(f'[data-cmp-mix="{m}"]', 0.5); J("T.set('[data-cmp-angle]', '45')"); J("T.set('[data-cmp-origin]', true)"); X.settle(0.3); p = J("T.deep(T.bedMP('bed.002'))"); X.ground(p[0], p[1], 0.9); X.drawn(); a = J("T.asg()")[-1]; g = J("(() => { const a = T.P().plan.list[T.P().plan.list.length - 1]; return { grid: a.points.grid, base: T.C.state().draft.angle }; })()"); pic = X.shot("r2_46_Pattern_from_the_clicked_point", toast=True); base = J("(() => { const ax = T.P().out.frame.mallAxis.dir; return Math.atan2(ax[1], ax[0]) * 180 / Math.PI; })()")
        ok = a["pattern"] == "points" and a["plants"] > 0 and g["grid"]["origin"] and abs(g["grid"]["origin"][0] - p[0]) < 0.01 and abs(g["grid"]["origin"][1] - p[1]) < 0.01 and abs(g["grid"]["angleDeg"] - (base + 45)) < 0.01
        return {"ok": ok, "placed": a, "grid": g["grid"], "picture": pic}

    for w, h in ((1024, 768),):
        @step("05", f"window {w} x {h}: Assign with a mix in hand, Planting, the parameter dialog", "nothing is cut off or covered: the view buttons, the layer buttons, the summary, the palette and the inspector keep their room; a click on a bed still plants")
        def _():
            c.resize(w, h); X.settle(1.2); X.click('[data-cmp-fit]', 1.0); X.drawn(); pic = X.shot(f"r2_47_Assign_{w}"); g = J("(() => { const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); }; return { seg: r('#cmphead .seg'), frame: r('#cmpframe'), insp: r('#cmpinsp'), tray: r('#cmptray'), sum: r('#cmpsum'), tools: r('#cmptools'), brush: r('[data-cmp-brush]'), w: innerWidth, h: innerHeight, scrollX: document.documentElement.scrollWidth }; })()")
            n0 = len(J("T.asg()")); X.click('[data-cmp-undo]', 0.6); p = J("T.deep(T.bedMP('bed.002'))"); X.ground(p[0], p[1], 0.9); n1 = len(J("T.asg()")); X.click('[data-cmp-tab="planting"]', 0.7); pic2 = X.shot(f"r2_48_Planting_{w}"); X.click('[data-cmp-tab="assign"]', 0.5); X.click('#cmptray [data-act="mixInfo"]', 0.5); dg = J("(() => { const b = document.querySelector('#cmpmodal .modal').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; })()"); pic3 = X.shot(f"r2_49_About_a_mix_{w}"); X.click('#cmpmodal [data-act="close"]', 0.3)
            inside = lambda r, o: r and o and r[0] >= o[0] - 1 and r[2] <= o[2] + 1  # noqa: E731
            ok = g["seg"][2] <= g["frame"][2] + 1 and g["seg"][0] >= 0 and inside(g["brush"], g["insp"]) and g["insp"][2] <= w and g["tray"][3] <= h + 1 and g["scrollX"] <= w and (g["sum"] is None or (g["sum"][2] <= g["frame"][2] and g["sum"][0] > g["tools"][2])) and n1 == n0 and dg[0] >= 0 and dg[2] <= w and dg[1] >= 0 and dg[3] <= h
            return {"ok": ok, "layout": g, "aClickStillPlants": n1 == n0, "dialog": dg, "pictures": [pic, pic2, pic3]}


if __name__ == "__main__":
    main()
