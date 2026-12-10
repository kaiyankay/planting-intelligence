"""Contact sheet of QA pictures (review aid, like Hairline's look sheet).  usage: contact_sheet.py out.png name1 name2 ... [--dir docs/main-mall/qa] [--cols 3]"""
import argparse, os
from PIL import Image, ImageDraw
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ap = argparse.ArgumentParser(); ap.add_argument("out"); ap.add_argument("names", nargs="+"); ap.add_argument("--dir", default=os.path.join(ROOT, "docs", "main-mall", "qa")); ap.add_argument("--cols", type=int, default=3); ap.add_argument("--w", type=int, default=960)
a = ap.parse_args()
ims = []
for n in a.names:
    im = Image.open(os.path.join(a.dir, n if n.endswith(".png") else n + ".png")).convert("RGB"); h = round(im.height * a.w / im.width); ims.append((n, im.resize((a.w, h), Image.LANCZOS)))
rows = [ims[i:i + a.cols] for i in range(0, len(ims), a.cols)]
H = sum(max(im.height for _, im in r) + 26 for r in rows)
sheet = Image.new("RGB", (a.w * a.cols, H), "white"); d = ImageDraw.Draw(sheet); y = 0
for r in rows:
    for i, (n, im) in enumerate(r):
        sheet.paste(im, (i * a.w, y + 26)); d.text((i * a.w + 8, y + 6), n, fill=(60, 60, 60))
    y += max(im.height for _, im in r) + 26
sheet.save(a.out); print(a.out, sheet.size)
