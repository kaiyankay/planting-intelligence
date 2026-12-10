"""Start the Phase 03.1 development lab of the Mix Development Engine.

    python3 -I tools/phase03_1/lab.py                 # http://127.0.0.1:8803/lab/mix/
    python3 -I tools/phase03_1/lab.py --port 8810

A static server on 127.0.0.1 only. The lab page computes everything in the browser from the real Main Mall data and the
knowledge seed; no model is called and nothing is sent anywhere. It is a development tool, not the product interface, and it
is not part of the public preview.
"""
import argparse, os, sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import serve  # noqa: E402

if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--port", type=int, default=8803); a = ap.parse_args()
    print(f"Mix Engine Lab: http://127.0.0.1:{a.port}/lab/mix/   (offline; model requests: 0)", flush=True)
    serve.make(a.port).serve_forever()
