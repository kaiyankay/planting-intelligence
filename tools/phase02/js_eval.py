"""Evaluate a JavaScript module snippet in headless Chrome against the repository (development helper).

    .venv/bin/python tools/phase02/js_eval.py snippet.js          # the snippet may use top-level await and `import()`;
                                                                  # its last expression must be `return value` (wrapped in an async function)
Paths in import() are relative to the repository root, e.g. await import('/src/design/geomops.js').
"""
import json, os, sys, threading
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402


def main():
    code = open(sys.argv[1]).read() if len(sys.argv) > 1 else sys.stdin.read()
    port = int(os.environ.get("GP_PORT", "8829"))
    srv = serve.make(port); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(900, 600, 1) as c:
        c.goto(f"http://127.0.0.1:{port}/tests/blank.html"); c.wait_for("document.readyState === 'complete'")
        try:
            out = c.eval("(async () => {" + code + "\n})().then((v) => JSON.stringify(v === undefined ? null : v))")
            print(json.dumps(json.loads(out), indent=1) if out else out)
        except Exception as e:  # noqa: BLE001
            print("ERROR", str(e)[:3000]); print("console:", c.errors[-5:]); sys.exit(1)
        if c.errors: print("console:", c.errors[-5:])
    srv.shutdown()


if __name__ == "__main__":
    main()
