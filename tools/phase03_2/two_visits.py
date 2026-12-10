"""Run one JS snippet on the real page twice in the SAME browser profile, with a reload between: what the first visit saved
must be there on the second. Development aid of Phase 03.2 (storage is on: no store=0). 127.0.0.1 only.

    .venv/bin/python tools/phase03_2/two_visits.py "step=beds&demo=fixtures" snippet.js [out.png]
"""
import json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

q, js = sys.argv[1], open(sys.argv[2]).read(); out = sys.argv[3] if len(sys.argv) > 3 else None
READY = "document.querySelector('#app').dataset.ready === '1' && window.GP && GP.design && GP.design.mix && (GP.design.mix.ready() || GP.design.mix.error())"
srv = serve.make(8882); threading.Thread(target=srv.serve_forever, daemon=True).start()
with Chrome(1440, 900, 1) as c:
    for visit in (1, 2):
        c.goto(f"http://127.0.0.1:8882/index.html?{q}&visit={visit}"); c.wait_for(READY, timeout=60); time.sleep(0.5)
        r = c.eval("(async () => {" + js + "\n})()"); print(f"visit {visit} ->", json.dumps(r, ensure_ascii=False)[:3600]); time.sleep(0.6)
    if out: c.screenshot(out)
    print("errors:", c.errors[:8])
srv.shutdown()
