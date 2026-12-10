#!/usr/bin/env python3
"""Narrative R1 · cut the Tool's own screens for the 'How I use it' row of 03A (real product, real project state).
Sources are local captures of the Tool on the Main Mall project (PI_Demo_Studio, 2026-12-08/09). Read-only.

  python3 -I narrative/tools/build_crops.py
"""
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(os.path.join(HERE, '..', 'img'))
STUDIO = os.path.normpath(os.path.join(HERE, '..', '..', '..', 'PI_Demo_Studio'))
CROPS = [
    # name, source, box (x0, y0, x1, y1) in source pixels, output width
    ('use_palette_card.png', 'Phase03_Additional_Capture/frames/x03_parametric/T3_01_palette_original.png', (338, 276, 628, 540), 580),
    ('use_palette_dock.png', 'Phase04_Live_Design/frames/s07_final/s07_03_final_plan_zones.png', (20, 992, 1008, 1060), 1400),
    ('use_zones.png', 'Visual_Direction_02/capture/raw/ui_zones_mixed.png', (760, 900, 2760, 1240), 1400),
    ('use_tools.png', 'Phase04_Live_Design/frames/s07_final/s07_03_final_plan_zones.png', (16, 122, 56, 302), 80),
    ('use_intention.png', 'Phase03_Live_Design/frames/sC_open_B09/D03_typed_before_send.png', (478, 204, 1442, 378), 1400),
    ('use_season.png', 'Phase04_Live_Design/frames/s07_final/s07_03_final_plan_zones.png', (1088, 942, 1452, 984), 728),
    ('use_axo.png', 'Phase04_Live_Design/frames/s07_final/s07_05_final_axo_mid_B06-B07.png', (640, 180, 1340, 700), 1000),
    ('use_zones_b.png', 'Visual_Direction_02/capture/raw/ui_zones_mixed.png', (1720, 900, 2760, 1240), 1040),
    ('use_plan_b06.png', 'Phase04_Live_Design/frames/s07_final/s07_01_final_plan_individual.png', (915, 440, 1425, 620), 1020),
    ('use_plan.png', 'Phase04_Live_Design/frames/s07_final/s07_01_final_plan_individual.png', (110, 430, 1870, 630), 1760),
]
os.makedirs(OUT, exist_ok=True)
for name, src, box, w in CROPS:
    p = os.path.join(STUDIO, src)
    if not os.path.exists(p): print('missing', src); continue
    im = Image.open(p).convert('RGB').crop(box)
    if im.width != w: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(OUT, name), optimize=True); print(name, im.size, os.path.getsize(os.path.join(OUT, name)) // 1024, 'KB')
