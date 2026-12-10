"""Screenshots of the Gate B linework trial (trials/linework): A = WebGL, B = SVG, same crop and camera.

    .venv/bin/python tools/main_mall/trial_shots.py [--tag before]
"""
import argparse, json, os, sys, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--tag", default="trial"); ap.add_argument("--port", type=int, default=8818); a = ap.parse_args()
    out = os.path.join(ROOT, "docs", "main-mall", "qa"); os.makedirs(out, exist_ok=True)
    srv = serve.make(a.port); threading.Thread(target=srv.serve_forever, daemon=True).start()
    res = {}
    with Chrome(1800, 900, 2) as c:
        for name, q in (("default", ""), ("rotated", "az=22&el=32")):
            c.goto(f"http://127.0.0.1:{a.port}/trials/linework/index.html?{q}")
            c.wait_for("document.body.dataset.ready === '1'", timeout=90); time.sleep(0.4)
            c.screenshot(os.path.join(out, f"{a.tag}-ab-{name}.png")); res[name] = json.loads(c.eval("JSON.stringify(window.TRIAL)"))
            print(name, res[name])
        print("errors", c.errors)
    json.dump(res, open(os.path.join(out, f"{a.tag}-ab.json"), "w"), indent=1); srv.shutdown()


if __name__ == "__main__":
    main()
