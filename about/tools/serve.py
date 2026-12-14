#!/usr/bin/env python3
"""Narrative R1 · local preview server. Serves the narrative folder alone (it is self-contained), no cache, range requests
for the film. No API, no proxy. One write path: POST /__adjust writes the Adjust panel's settings to data/adjust.json
(valid JSON only, at most 2 MB; the server listens on 127.0.0.1 only).

  python3 -I narrative/tools/serve.py --port 8890      then open http://localhost:8890/
"""
import http.server, os, sys, re, json

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
PORT = int(sys.argv[sys.argv.index('--port') + 1]) if '--port' in sys.argv else 8890


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); self.send_header('Accept-Ranges', 'bytes'); super().end_headers()
    def do_POST(self):
        if self.path.split('?')[0] != '/__adjust': return self.send_error(405)
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > 2_000_000: return self.send_error(413)
        body = self.rfile.read(n)
        try: data = json.loads(body.decode('utf-8'))
        except Exception: return self.send_error(400, 'not JSON')
        if not isinstance(data, dict): return self.send_error(400, 'not an object')
        out = os.path.join(ROOT, 'data', 'adjust.json'); tmp = out + '.tmp'
        with open(tmp, 'w', encoding='utf-8') as f: json.dump(data, f, ensure_ascii=False, indent=2); f.write('\n')
        os.replace(tmp, out)
        self.send_response(204); self.end_headers()
    def send_head(self):
        rng = self.headers.get('Range'); path = self.translate_path(self.path)
        if not rng or not os.path.isfile(path): return super().send_head()
        m = re.match(r'bytes=(\d*)-(\d*)', rng); size = os.path.getsize(path)
        if not m: return super().send_head()
        a = int(m.group(1)) if m.group(1) else 0; b = int(m.group(2)) if m.group(2) else size - 1; b = min(b, size - 1)
        if a > b: self.send_error(416); return None
        f = open(path, 'rb'); f.seek(a); self.send_response(206); self.send_header('Content-Type', self.guess_type(path))
        self.send_header('Content-Range', f'bytes {a}-{b}/{size}'); self.send_header('Content-Length', str(b - a + 1)); self.end_headers()
        self._left = b - a + 1; return f
    def copyfile(self, src, out):
        left = getattr(self, '_left', None)
        if left is None: return super().copyfile(src, out)
        while left > 0:
            chunk = src.read(min(65536, left))
            if not chunk: break
            out.write(chunk); left -= len(chunk)
        self._left = None
    def log_message(self, *a): pass


if __name__ == '__main__':
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    with http.server.ThreadingHTTPServer(('127.0.0.1', PORT), H) as s:
        print(f'Narrative preview: http://localhost:{PORT}/'); s.serve_forever()
