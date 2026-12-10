"""Run a JS snippet against the engine in headless Chrome (there is no Node in this project). Development aid.

    .venv/bin/python tools/phase03_1/jsrun.py snippet.js [out.json]

The snippet is the body of an async function. It may use `await import('/src/mix/index.js')` and must `return` something
JSON-serialisable. Served from 127.0.0.1 only; nothing else is contacted.
"""
import json, os, sys, threading
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402


def run(js, port=8874, timeout=240):
    srv = serve.make(port); threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        with Chrome(600, 400, 1) as c:
            c.goto(f"http://127.0.0.1:{port}/tests/blank.html"); c.wait_for("document.readyState === 'complete'")
            wrapped = "(async () => { try { const __r = await (async () => {" + js + "\n})(); return JSON.stringify({ ok: true, value: __r === undefined ? null : __r }); } catch (e) { return JSON.stringify({ ok: false, error: String(e && e.stack || e), code: e && e.code }); } })()"
            return json.loads(c.eval(wrapped, timeout=timeout) if "timeout" in c.eval.__code__.co_varnames else c.eval(wrapped)), list(c.errors)
    finally:
        srv.shutdown()


if __name__ == "__main__":
    res, errs = run(open(sys.argv[1], encoding="utf-8").read())
    if len(sys.argv) > 2: json.dump(res, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(res, ensure_ascii=False, indent=1)[:12000])
    if errs: print("console:", errs[:6])
    sys.exit(0 if res.get("ok") and not errs else 1)
