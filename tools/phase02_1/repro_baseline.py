"""Reproduce the drawing problem the user reported, on the Phase 02 baseline (c75b87c), with real pointer input.

    git worktree add /tmp/gp-base c75b87c
    .venv/bin/python tools/phase02_1/repro_baseline.py --root /tmp/gp-base

Steps (as in the user's screenshot): Beds, cp.mm.01 selected, "Load editable sample" (Sample bands, 76 m2),
Freehand + "Add to bed", then a closed stroke on the neighbouring lawn cp.mm.02. Writes what the page showed to
docs/phase-02-1/qa/before/repro.json and screenshots next to it. It drives the OLD interface, so it is run against a
checkout of the baseline, not against this branch.
"""
import argparse, json, math, os, sys, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--root", required=True); ap.add_argument("--port", type=int, default=8841)
    ap.add_argument("--out", default=os.path.join(ROOT, "docs", "phase-02-1", "qa", "before")); a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    srv = serve.make(a.port, a.root); threading.Thread(target=srv.serve_forever, daemon=True).start()
    log = {"baseline": "c75b87c (feature/phase-02-spatial-overlay)", "viewport": [1440, 900], "steps": []}
    with Chrome(1440, 900, 1) as c:
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))  # noqa: E731
        settle = lambda t=0.3: (c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"), time.sleep(t))  # noqa: E731

        def rect(sel):
            return J(f"(() => {{ const e = document.querySelector({json.dumps(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height, r.left, r.top]; }})()")

        def tap(sel):
            r = rect(sel); c.click(r[0], r[1]); settle(0.2)

        c.goto(f"http://127.0.0.1:{a.port}/index.html?step=beds&view=plan&sel=cp.mm.01&store=0&motion=0"); c.wait_for(READY, timeout=90); settle(0.5)
        c.key("f", "KeyF", 70); settle(0.6)
        c.screenshot(os.path.join(a.out, "01-beds-selected-lawn.png"))
        panel = rect("#work"); lawn = J("(() => { const g = GP.site.byId.get('cp.mm.01').geometry.coordinates[0]; let x0 = 1e9, x1 = -1e9; for (const q of g) { const s = GP.view.screenOf(q[0], q[1]); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); } return [x0, x1]; })()")
        log["steps"].append({"step": "fit the selected lawn (F)", "panelRightEdgePx": panel[4] + panel[2], "lawnScreenXRange": lawn, "lawnHiddenUnderPanelPx": max(0, panel[4] + panel[2] - lawn[0])})
        tap("[data-sample]"); beds = J("GP.design.getBeds().map((b) => [b.bedId, b.name, b.areaM2])")
        log["steps"].append({"step": "Load editable sample", "beds": beds})
        tap('[data-tool="freehand"]'); tap('[data-mode="add"]'); st = J("GP.design.ui.state()")
        log["steps"].append({"step": "Freehand, Add to bed", "mode": st["mode"], "selBed": st["selBed"]})
        # a closed stroke on the neighbouring lawn cp.mm.02 (a valid plantable piece), radius about 3 m around a point well inside it
        ctr = J("(() => { const g = GP.site.byId.get('cp.mm.02').geometry.coordinates[0]; let x = 0, y = 0; for (const q of g.slice(0, -1)) { x += q[0]; y += q[1]; } return [x / (g.length - 1), y / (g.length - 1)]; })()")
        # as in the screenshot: zoom out and pan (real wheel and right-drag) until the neighbouring lawn is in the free part of the window
        for _ in range(3): c.wheel(820, 450, 240); settle(0.15)
        s0 = J(f"GP.view.screenOf({ctr[0]}, {ctr[1]})"); c.drag(s0[0], s0[1], 900, 470, steps=8, button="right"); settle(0.4)
        log["steps"].append({"step": "wheel out, right-drag so the neighbouring lawn is in view", "neighbourCentrePx": J(f"GP.view.screenOf({ctr[0]}, {ctr[1]})"), "zoomPxPerM": J("GP.view.camera().zoom")})
        pts = [J(f"GP.view.screenOf({ctr[0] + 3.2 * math.cos(t / 20 * 2 * math.pi)}, {ctr[1] + 3.2 * math.sin(t / 20 * 2 * math.pi)})") for t in range(21)]
        on = J(f"GP.site.aCand.at({ctr[0]}, {ctr[1]}).id")
        c.path(pts, steps=3); settle(0.5)
        st = J("GP.design.ui.state()"); bar = J("(() => { const e = document.querySelector('#propbar'); return e && !e.hidden ? e.innerText : null; })()"); msg = J("(() => { const e = document.querySelector('#work [data-msg]'); return e ? e.innerText : null; })()")
        after = J("GP.design.getBeds().map((b) => [b.bedId, b.name, b.areaM2])")
        c.screenshot(os.path.join(a.out, "02-add-to-bed-on-neighbour-lawn.png"))
        P = st.get("proposal") or {}
        log["steps"].append({"step": "freehand loop on the neighbouring lawn", "strokeCentreOn": on, "proposalBarText": bar, "panelMessage": msg, "proposal": {k: P.get(k) for k in ("op", "bedId", "areaM2")}, "cutOffM2": (P.get("cutOffByFramework") or {}).get("areaM2"), "bedsAfter": after,
                             "observed": "the stroke lies on a valid lawn, yet all of it is reported as off the plantable area and the bar offers to keep the bed at its old area: nothing would change, and no new bed appears"})
        log["reproduced"] = bool(bar and "Keep" in bar and P.get("areaM2") == beds[0][2])
    json.dump(log, open(os.path.join(a.out, "repro.json"), "w"), indent=1); print(json.dumps(log, indent=1)); srv.shutdown()


if __name__ == "__main__":
    main()
