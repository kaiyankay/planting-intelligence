"""Run tests/placement-tests.html in headless Chrome and write docs/phase-04/qa/placement_tests.json (results and evidence).

    .venv/bin/python tools/phase04/run_tests.py             # all gates, writes the record
    .venv/bin/python tools/phase04/run_tests.py --no-write   # print only

The page reads the Main Mall site model, the demo design of Phase 02 and the PUBLIC knowledge seed alone, so the record holds
nothing of a private knowledge layer and the run is the same on any checkout. Offline: served from 127.0.0.1, and the last
test asserts that nothing else was contacted. No model is called.
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

GATES = {"K": "the placement kind belongs to the assignment", "C": "contract and assignments", "A": "area fill", "P": "point pattern", "R": "row", "M": "the Main Mall composition", "S": "stale inputs", "B": "boundary policy", "E": "edits of a placed design", "T": "trial, blocked and exhausted", "F": "the Composition file and the schedule", "N": "no network, no model"}


def main():
    srv = serve.make(8892); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(1200, 900, 1) as c:
        t = time.time(); c.goto("http://127.0.0.1:8892/tests/placement-tests.html")
        try: c.wait_for("document.querySelector('#summary') && document.querySelector('#summary').dataset.done === '1'", timeout=400)
        except TimeoutError: print("page did not finish; console:", c.errors); sys.exit(2)
        res = json.loads(c.eval("JSON.stringify(window.PLACEMENT_TESTS)")); res["wallSeconds"] = round(time.time() - t, 1); res["consoleErrors"] = c.errors
    srv.shutdown(); by = {}
    for r in res["results"]:
        print(("PASS " if r["ok"] else "FAIL ") + f"[{r['gate']}] " + r["name"] + f"  ({r['ms']} ms)" + ("" if r["ok"] else "\n      -> " + r["detail"][:1100])); g = by.setdefault(r["gate"], [0, 0]); g[1] += 1; g[0] += 1 if r["ok"] else 0
    res["byGate"] = {f"{k} · {GATES.get(k, k)}": f"{v[0]}/{v[1]}" for k, v in by.items()}
    print(f"\n{res['ok']}/{res['total']} passed in {res['wallSeconds']} s; by gate {res['byGate']}; console errors: {res['consoleErrors']}")
    if "--no-write" not in sys.argv:
        out = os.path.join(ROOT, "docs", "phase-04", "qa"); os.makedirs(out, exist_ok=True)
        res["ran"] = time.strftime("%Y-%m-%d %H:%M:%S"); res["runner"] = "headless Chrome over CDP, 127.0.0.1 only"
        res["label"] = "Real Main Mall site model and demo beds, public knowledge seed alone, hand-written example mixes (not AI). Tests marked SYNTHETIC use made-up outlines, sizes or conditions and say so. No model was called; no ecological performance was validated."
        json.dump(res, open(os.path.join(out, "placement_tests.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False); print("wrote docs/phase-04/qa/placement_tests.json")
    sys.exit(0 if res["ok"] == res["total"] and not res["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
