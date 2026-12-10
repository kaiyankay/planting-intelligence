"""Static preview server for the site model (no caching, so module edits show on reload).

    python3 -I tools/serve.py --port 8801        # http://127.0.0.1:8801/
"""
import argparse, functools, os
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript", ".bin": "application/octet-stream", ".json": "application/json"}

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a, **k):
        pass


def make(port, root=ROOT):
    return ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=root))


if __name__ == "__main__":
    ap = argparse.ArgumentParser(); ap.add_argument("--port", type=int, default=8801); a = ap.parse_args()
    print(f"http://127.0.0.1:{a.port}/"); make(a.port).serve_forever()
