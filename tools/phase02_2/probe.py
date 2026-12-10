"""Open the app in headless Chrome, run a JS snippet file (optional), print console errors and take a picture. Development aid.

    .venv/bin/python tools/phase02_2/probe.py "step=conditions" out.png [snippet.js] [WxH]
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

q = sys.argv[1] if len(sys.argv) > 1 else ""; out = sys.argv[2] if len(sys.argv) > 2 else None; js = sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] != "-" else None
w, h = (int(v) for v in (sys.argv[4] if len(sys.argv) > 4 else "1440x900").split("x"))
srv = serve.make(8853); threading.Thread(target=srv.serve_forever, daemon=True).start()
with Chrome(w, h, 1) as c:
    c.goto(f"http://127.0.0.1:8853/index.html?{q}&motion=0")
    try: c.wait_for("document.querySelector('#app') && document.querySelector('#app').dataset.ready === '1'", timeout=40)
    except TimeoutError: print("NOT READY"); print(c.errors); sys.exit(1)
    time.sleep(0.8)
    if js:
        r = c.eval(open(js).read()); print("JS ->", json.dumps(r)[:6000]); time.sleep(0.8)
    if out: c.screenshot(out)
    print("errors:", c.errors[:8])
srv.shutdown()
