"""Phase 02.2 pictures of the running interface at four window sizes (headless Chrome over CDP).

    .venv/bin/python tools/phase02_2/shots.py before        # the interface as it was (run on the Phase 02.1 commit)
    .venv/bin/python tools/phase02_2/shots.py after         # the interface of this branch

Writes docs/phase-02-2/qa/<label>/<state>-<width>x<height>.png. Each picture is the real page; nothing is drawn onto it.
States: site, conditions (Lawn 06 selected), beds (demo design, a bed selected), zones (the same bed read by class).
"""
import json, os, sys, threading, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

READY = "document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'"
SIZES = [(1440, 900), (1280, 800), (1024, 768), (390, 844)]
PORT = 8852


def main():
    label = sys.argv[1] if len(sys.argv) > 1 else "after"
    root = sys.argv[2] if len(sys.argv) > 2 else ROOT          # a worktree of another commit can be photographed with the same script
    out = os.path.join(ROOT, "docs", "phase-02-2", "qa", label); os.makedirs(out, exist_ok=True)
    srv = serve.make(PORT, root); threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}/index.html"
    report = {"label": label, "root": os.path.basename(root), "shots": [], "errors": []}
    with Chrome(1440, 900, 1) as c:
        J = lambda e: json.loads(c.eval(f"JSON.stringify({e})"))       # noqa: E731
        settle = lambda t=0.5: (c.eval("new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"), time.sleep(t))  # noqa: E731

        def load(q, size):
            c.resize(size[0], size[1], 1); c.goto(base + "?" + q + ("&" if q else "") + "motion=0"); c.wait_for(READY, timeout=90); settle(0.6)

        def shot(name, size):
            f = f"{name}-{size[0]}x{size[1]}.png"; c.screenshot(os.path.join(out, f)); report["shots"].append(f)

        lawn6 = None
        for size in SIZES:
            load("", size); shot("site", size)
            if lawn6 is None: lawn6 = J("GP.design.lawns().find((l) => l.name === 'Lawn 06').ids")
            load("step=conditions&sel=" + ",".join(lawn6), size); shot("conditions", size)
            load("step=beds", size)
            c.eval("GP.design.ui.instance().loadDemo()"); c.wait_for("GP.design.getBeds().length > 0", timeout=30); settle(0.8)
            c.eval("(() => { const u = GP.design.ui.instance(); u.selectBed(GP.design.getBeds()[0].bedId); u.focusBed(); u.msg = null; u.refresh(); })()"); settle(0.9)
            shot("beds", size)
            # the same bed read by class: the Overlay step before this phase, the Zones view after it
            c.eval("(() => { const u = GP.design.ui.instance(); if (u.setZones) u.setZones(true); else u.setStep('overlay'); u.msg = null; u.refresh(); })()"); settle(0.9)
            shot("zones", size)
        report["errors"] = c.errors[:20]
    json.dump(report, open(os.path.join(out, "shots.json"), "w"), indent=1)
    print(json.dumps(report, indent=1)); srv.shutdown()


if __name__ == "__main__":
    main()
