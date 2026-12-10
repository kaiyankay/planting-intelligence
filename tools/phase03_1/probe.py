"""Open the lab in headless Chrome, optionally run a JS snippet, print console errors and take a picture. Development aid.

    .venv/bin/python tools/phase03_1/probe.py "scenario=vancouver-demo" out.png [snippet.js] [WxH]
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

q = sys.argv[1] if len(sys.argv) > 1 else ""; out = sys.argv[2] if len(sys.argv) > 2 else None; js = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != "-" else None
w, h = (int(v) for v in (sys.argv[4] if len(sys.argv) > 4 else "1500x950").split("x"))
srv = serve.make(8873); threading.Thread(target=srv.serve_forever, daemon=True).start()
with Chrome(w, h, 1) as c:
    c.goto(f"http://127.0.0.1:8873/lab/mix/index.html?{q}")
    try: c.wait_for("document.querySelector('#lab') && document.querySelector('#lab').dataset.ready === '1'", timeout=40)
    except TimeoutError: print("NOT READY"); print(c.errors); sys.exit(1)
    time.sleep(0.3)
    if js:
        r = c.eval("(async () => {" + open(js).read() + "\n})()"); print("JS ->", json.dumps(r)[:3000]); time.sleep(0.4)
    if out: c.screenshot(out)
    print("errors:", c.errors[:8])
srv.shutdown()
