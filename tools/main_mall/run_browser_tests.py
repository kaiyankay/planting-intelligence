"""Run tests/site-tests.html in headless Chrome and write docs/main-mall/qa/site_tests.json.

    .venv/bin/python tools/main_mall/run_browser_tests.py
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402


def main():
    PAGE = os.environ.get("GP_SITE_TESTS_PAGE", "site-tests.html")      # site-tests-data-1.1.html runs the same test file on site data 1.1
    srv = serve.make(8821); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(1200, 900, 1) as c:
        t = time.time(); c.goto("http://127.0.0.1:8821/tests/" + PAGE)
        try:
            c.wait_for("document.querySelector('#summary') && document.querySelector('#summary').dataset.done === '1'", timeout=180)
        except TimeoutError:
            print("page did not finish; console:", c.errors); sys.exit(2)
        res = json.loads(c.eval("JSON.stringify(window.SITE_TESTS)")); res["wallSeconds"] = round(time.time() - t, 1); res["consoleErrors"] = c.errors
    srv.shutdown()
    for r in res["results"]:
        print(("PASS " if r["ok"] else "FAIL ") + r["name"] + ("" if r["ok"] else "\n      -> " + r["detail"]))
    print(f"\n{res['ok']}/{res['total']} passed in {res['wallSeconds']} s; console errors: {res['consoleErrors']}")
    out = os.environ.get("GP_QA_OUT") or os.path.join(ROOT, "docs", "main-mall", "qa"); os.makedirs(out, exist_ok=True)      # GP_QA_OUT: write a later rerun elsewhere and keep the Phase 01 record
    res["runner"] = "headless Chrome over CDP"; res["ran"] = time.strftime("%Y-%m-%d %H:%M:%S")
    res["page"] = PAGE; json.dump(res, open(os.path.join(out, "site_tests.json" if PAGE == "site-tests.html" else PAGE.replace(".html", ".json").replace("-", "_")), "w"), indent=1)
    sys.exit(0 if res["ok"] == res["total"] and not res["consoleErrors"] else 1)


if __name__ == "__main__":
    main()
