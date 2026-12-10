"""Run tests/workspace21-tests.html in headless Chrome and write docs/phase-02-1/qa/unit_tests.json.

    .venv/bin/python tools/phase02_1/run_tests.py
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402


def main():
    srv = serve.make(8844); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(1200, 900, 1) as c:
        t = time.time(); c.goto("http://127.0.0.1:8844/tests/workspace21-tests.html")
        try: c.wait_for("document.querySelector('#summary') && document.querySelector('#summary').dataset.done === '1'", timeout=240)
        except TimeoutError: print("page did not finish; console:", c.errors); sys.exit(2)
        res = json.loads(c.eval("JSON.stringify(window.WORKSPACE21_TESTS)")); res["wallSeconds"] = round(time.time() - t, 1); res["consoleErrors"] = c.errors
    srv.shutdown(); by = {}
    for r in res["results"]:
        print(("PASS " if r["ok"] else "FAIL ") + f"[{r['gate']}] " + r["name"] + ("" if r["ok"] else "\n      -> " + r["detail"])); g = by.setdefault(r["gate"], [0, 0]); g[1] += 1; g[0] += 1 if r["ok"] else 0
    res["byGate"] = {k: f"{v[0]}/{v[1]}" for k, v in sorted(by.items())}
    print(f"\n{res['ok']}/{res['total']} passed in {res['wallSeconds']} s; by gate {res['byGate']}; console errors: {res['consoleErrors']}")
    out = os.path.join(ROOT, "docs", "phase-02-1", "qa"); os.makedirs(out, exist_ok=True); res["runner"] = "headless Chrome over CDP"; res["ran"] = time.strftime("%Y-%m-%d %H:%M:%S")
    json.dump(res, open(os.path.join(out, "unit_tests.json"), "w"), indent=1)
    sys.exit(0 if res["ok"] == res["total"] and not res["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
