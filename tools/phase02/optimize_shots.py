"""Shrink the Phase 02 QA pictures for the repository (256-colour adaptive palette, as for Phase 01).
    .venv/bin/python tools/phase02/optimize_shots.py
"""
import os
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Q = os.path.join(ROOT, "docs", "phase-02"); before = after = 0      # qa/ and audit/
for d, _, files in os.walk(Q):
    for f in files:
        if not f.endswith(".png"): continue
        p = os.path.join(d, f); before += os.path.getsize(p); im = Image.open(p)
        if im.mode == "P": after += os.path.getsize(p); continue
        im.convert("RGB").quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True); after += os.path.getsize(p)
print(f"{before / 1e6:.1f} MB -> {after / 1e6:.1f} MB")
