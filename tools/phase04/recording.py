"""Phase 04 · a video of the acceptance run's journey 1, from the frames it wrote (one per real mouse action).

    GP_REC=<frames folder> GP_ONLY=1 .venv/bin/python tools/phase04/e2e.py     # writes the frames and captions.json
    .venv/bin/python tools/phase04/recording.py <frames folder> <out.mp4>       # this script

Each frame is the page as it was (headless Chrome, 1440 x 900) with a drawn pointer, because a headless page has none.
Nothing is laid over the page: the step a frame belongs to is written in a strip UNDER it. Frames are not interpolated;
the video is as long as the actions were many (10 frames a second). Needs Pillow, and macOS for the encoder (swift).
"""
import json, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont

def main(src, out, fps=10, bar=44):
    cap = json.load(open(os.path.join(src, "captions.json"), encoding="utf-8")); marks = sorted(cap["captions"]); files = sorted(f for f in os.listdir(src) if f.endswith(".png")); tmp = tempfile.mkdtemp()
    font = None
    for path in ("/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/HelveticaNeue.ttc", "/Library/Fonts/Arial.ttf"):
        try: font = ImageFont.truetype(path, 19); break
        except OSError: pass
    font = font or ImageFont.load_default(); k = 0; text = ""
    for i, f in enumerate(files, 1):
        while k < len(marks) and marks[k][0] <= i: text = marks[k][1]; k += 1
        im = Image.open(os.path.join(src, f)).convert("RGB"); W, H = im.size; canvas = Image.new("RGB", (W, H + bar), "#1f2d24"); canvas.paste(im, (0, 0)); d = ImageDraw.Draw(canvas); t = text
        while d.textlength(t, font=font) > W - 40 and len(t) > 10: t = t[:-2]
        d.text((20, H + 11), t + ("…" if t != text else ""), fill="#ffffff", font=font); canvas.save(os.path.join(tmp, f))
    here = os.path.dirname(os.path.abspath(__file__)); subprocess.check_call(["swift", os.path.join(here, "frames_to_mp4.swift"), tmp, out, str(fps)])

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
