"""Shrink the QA pictures for the repository: width limited to 2160 px, 256-colour adaptive palette.
Linework survives this unchanged to the eye; analysis ramps get light dithering (they are evidence
pictures, the values live in the model).   .venv/bin/python tools/main_mall/optimize_shots.py
"""
import os, sys
from PIL import Image
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
Q = os.path.join(ROOT, "docs", "main-mall", "qa"); before = after = 0
for d, _, files in os.walk(Q):
    for f in files:
        if not f.endswith(".png"):
            continue
        p = os.path.join(d, f); before += os.path.getsize(p); im = Image.open(p)
        if im.mode == "P":
            after += os.path.getsize(p); continue
        im = im.convert("RGB")
        if im.width > 2160:
            im = im.resize((2160, round(im.height * 2160 / im.width)), Image.LANCZOS)
        im.quantize(256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(p, optimize=True); after += os.path.getsize(p)
print(f"{before / 1e6:.1f} MB -> {after / 1e6:.1f} MB")
