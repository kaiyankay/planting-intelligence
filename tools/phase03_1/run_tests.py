"""Run tests/mix-engine-tests.html in headless Chrome and write docs/phase-03-1/qa/engine_tests.json (results + evidence).

    .venv/bin/python tools/phase03_1/run_tests.py            # all gates
    .venv/bin/python tools/phase03_1/run_tests.py --no-write  # print only
    .venv/bin/python tools/phase03_1/run_tests.py --public    # the tracked seed alone, no knowledge layer: what a public checkout can run

Offline: the page is served from 127.0.0.1 and the tests themselves assert that nothing else was contacted (gate A12).
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402


def main():
    srv = serve.make(8871); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(1200, 900, 1) as c:
        t = time.time(); public = "--public" in sys.argv; c.goto("http://127.0.0.1:8871/tests/mix-engine-tests.html" + ("?public=1" if public else ""))
        try: c.wait_for("document.querySelector('#summary') && document.querySelector('#summary').dataset.done === '1'", timeout=300)
        except TimeoutError: print("page did not finish; console:", c.errors); sys.exit(2)
        res = json.loads(c.eval("JSON.stringify(window.MIX_ENGINE_TESTS)")); res["wallSeconds"] = round(time.time() - t, 1); res["consoleErrors"] = c.errors
    srv.shutdown(); by = {}
    for r in res["results"]:
        print(("PASS " if r["ok"] else "FAIL ") + f"[{r['gate']}] " + r["name"] + ("" if r["ok"] else "\n      -> " + r["detail"][:900])); g = by.setdefault(r["gate"], [0, 0]); g[1] += 1; g[0] += 1 if r["ok"] else 0
    order = lambda g: (2, g) if g.startswith("R1") else (3, g) if g.startswith("R2") else (1, g) if g == "D" else (0, f"{int(g[1:] or 0):03d}")
    res["byGate"] = {k: f"{v[0]}/{v[1]}" for k, v in sorted(by.items(), key=lambda kv: order(kv[0]))}
    print(f"\n{res['ok']}/{res['total']} passed in {res['wallSeconds']} s; by gate {res['byGate']}; console errors: {res['consoleErrors']}")
    if "--public" in sys.argv:
        print("PUBLIC MODE (no knowledge layer loaded): the engine runs on the tracked seed alone. Tests that need plants of the private regional layer fail here by design; the full suite needs that layer on this machine."); sys.exit(0)
    if "--no-write" not in sys.argv:
        out = os.path.join(ROOT, "docs", "phase-03-1", "qa"); os.makedirs(out, exist_ok=True); res["runner"] = "headless Chrome over CDP, 127.0.0.1 only"; res["ran"] = time.strftime("%Y-%m-%d %H:%M:%S")
        res["label"] = "Tests of deterministic code on real site data and migrated claims. Interpretations and mix proposals are fixtures written offline, NOT a live model. No live model was tested; no ecological performance was validated."
        json.dump(res, open(os.path.join(out, "engine_tests.json"), "w"), indent=1, ensure_ascii=False)
    sys.exit(0 if res["ok"] == res["total"] and not res["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
