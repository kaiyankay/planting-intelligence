#!/usr/bin/env python3
"""R3.2 · two INPUT DRAWINGS of the Main Mall, written from the site data the project already holds.

They exist so that Site Assembly (src/site/assembly.js) can be used and checked with real files of the two kinds a designer
brings: a contour drawing and a surface mesh. Both describe the same ground (data/main-mall/terrain.bin, City of Vancouver
LiDAR 2022), in the form such a file usually arrives in, so the assembly has real work to do:

  main-mall-contours.dxf   ASCII DXF, LWPOLYLINE with elevation; layers C-TOPO-MAJR (1 m), C-TOPO-MINR (0.25 m), A-BLDG-OTLN
                           (building outlines) and X-FRAME (a drawing frame); UTM 10N metres (EPSG:26910), $INSUNITS = 6
  main-mall-mesh.obj       triangle mesh on a 3 m lattice, local site frame, MILLIMETRES, Z up

  python3 -I tools/r3_2/make_site_inputs.py
"""
import json
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'data/main-mall/v1.1/site.json'
OUT = ROOT / 'data/main-mall/inputs'


def contours(z, x0, y0, cell, levels):
    """marching squares on cell centres -> {level: [polyline]} in local metres"""
    ny, nx = z.shape
    out = {}
    for lv in levels:
        segs = []
        a = z[:-1, :-1] - lv; b = z[:-1, 1:] - lv; c = z[1:, 1:] - lv; d = z[1:, :-1] - lv
        idx = (a > 0).astype(int) | ((b > 0).astype(int) << 1) | ((c > 0).astype(int) << 2) | ((d > 0).astype(int) << 3)
        js, is_ = np.nonzero((idx > 0) & (idx < 15))
        for j, i in zip(js, is_):
            va, vb, vc, vd = a[j, i], b[j, i], c[j, i], d[j, i]
            def e(k):  # edge crossing point: 0 bottom (a-b), 1 right (b-c), 2 top (d-c), 3 left (a-d)
                if k == 0: t = va / (va - vb); return (i + t, j)
                if k == 1: t = vb / (vb - vc); return (i + 1, j + t)
                if k == 2: t = vd / (vd - vc); return (i + t, j + 1)
                t = va / (va - vd); return (i, j + t)
            case = int(idx[j, i])
            table = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 2), (0, 1)], 6: [(0, 2)], 7: [(3, 2)], 8: [(2, 3)], 9: [(2, 0)], 10: [(0, 3), (1, 2)], 11: [(2, 1)], 12: [(1, 3)], 13: [(1, 0)], 14: [(0, 3)]}
            for p, q in table[case]:
                segs.append((e(p), e(q)))
        # chain segments into polylines
        from collections import defaultdict
        key = lambda p: (round(p[0] * 1000), round(p[1] * 1000))
        ends = defaultdict(list)
        for n, (p, q) in enumerate(segs):
            ends[key(p)].append(n); ends[key(q)].append(n)
        used = [False] * len(segs); lines = []
        for n0 in range(len(segs)):
            if used[n0]: continue
            used[n0] = True; line = [segs[n0][0], segs[n0][1]]
            for rev in (False, True):
                while True:
                    tip = line[0] if rev else line[-1]; nxt = None
                    for m in ends[key(tip)]:
                        if not used[m]: nxt = m; break
                    if nxt is None: break
                    used[nxt] = True; p, q = segs[nxt]; other = q if key(p) == key(tip) else p
                    if rev: line.insert(0, other)
                    else: line.append(other)
            if len(line) >= 4:
                lines.append([(x0 + (p[0] + 0.5) * cell, y0 + (p[1] + 0.5) * cell) for p in line])
        out[lv] = lines
    return out


def main():
    doc = json.loads(SRC.read_text()); g = doc['terrain']['grid']; E0, N0 = doc['georef']['originEN']
    raw = np.frombuffer((SRC.parent / g['file']).resolve().read_bytes(), dtype='<i2').reshape(g['ny'], g['nx'])
    z = g['zOffsetM'] + raw.astype(np.float64) * g['zScale']
    OUT.mkdir(parents=True, exist_ok=True)

    # ---- contours: 1 m lattice (mean of 2 x 2 cells), 0.25 m interval
    z1 = (z[0::2, 0::2] + z[1::2, 0::2] + z[0::2, 1::2] + z[1::2, 1::2]) / 4
    lo, hi = np.floor(z1.min() * 4) / 4, np.ceil(z1.max() * 4) / 4
    levels = [round(v, 2) for v in np.arange(lo + 0.25, hi, 0.25)]
    C = contours(z1, g['x0'], g['y0'], g['cellM'] * 2, levels)
    ents = []
    def lw(layer, pts, elev, closed=False):
        s = ['0', 'LWPOLYLINE', '8', layer, '90', str(len(pts)), '70', '1' if closed else '0', '38', '%.3f' % elev]
        for x, y in pts: s += ['10', '%.3f' % (x + E0), '20', '%.3f' % (y + N0)]
        ents.append('\n'.join(s))
    nmaj = nmin = 0
    for lv, lines in C.items():
        major = abs(lv - round(lv)) < 1e-9
        for ln in lines:
            ln = ln[::2] + ([ln[-1]] if len(ln) % 2 == 0 else [])            # 2 m vertex spacing is ample for a 0.25 m interval
            lw('C-TOPO-MAJR' if major else 'C-TOPO-MINR', ln, lv); nmaj += major; nmin += (not major)
    for b in doc['layers']['buildings']:
        geo = b['geometry']; polys = [geo['coordinates']] if geo['type'] == 'Polygon' else geo['coordinates']
        for poly in polys: lw('A-BLDG-OTLN', poly[0][:-1], 0.0, True)
    x0, y0, x1, y1 = g['x0'], g['y0'], g['x0'] + g['nx'] * g['cellM'], g['y0'] + g['ny'] * g['cellM']
    lw('X-FRAME', [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], 0.0, True)
    layers = ['C-TOPO-MAJR', 'C-TOPO-MINR', 'A-BLDG-OTLN', 'X-FRAME']
    head = ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1015', '9', '$INSUNITS', '70', '6', '0', 'ENDSEC',
            '0', 'SECTION', '2', 'TABLES', '0', 'TABLE', '2', 'LAYER', '70', str(len(layers))]
    for L in layers: head += ['0', 'LAYER', '2', L, '70', '0', '62', '7', '6', 'CONTINUOUS']
    head += ['0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES']
    (OUT / 'main-mall-contours.dxf').write_text('\n'.join(head) + '\n' + '\n'.join(ents) + '\n0\nENDSEC\n0\nEOF\n')

    # ---- mesh: 3 m lattice of the same surface, local frame, millimetres, Z up
    step = 6; zs = z[::step, ::step]; ny, nx = zs.shape
    lines = ['# UBC Main Mall, ground surface. Units: millimetres. Frame: UBC-MM-LOCAL-2026 (x east, y north, z up).', '# Written from data/main-mall/terrain.bin by tools/r3_2/make_site_inputs.py', 'o ground']
    for j in range(ny):
        for i in range(nx):
            lines.append('v %d %d %d' % (round((g['x0'] + (i * step + 0.5) * g['cellM']) * 1000), round((g['y0'] + (j * step + 0.5) * g['cellM']) * 1000), round(zs[j, i] * 1000)))
    for j in range(ny - 1):
        for i in range(nx - 1):
            a = j * nx + i + 1; b = a + 1; c = a + nx; d = c + 1
            lines.append('f %d %d %d' % (a, b, d)); lines.append('f %d %d %d' % (a, d, c))
    (OUT / 'main-mall-mesh.obj').write_text('\n'.join(lines) + '\n')
    (OUT / 'README.md').write_text('# Input drawings of the Main Mall\n\nTwo files of the kind a designer brings to 01 Site Setup, written from the site data of this project by `tools/r3_2/make_site_inputs.py`.\nThey describe the same ground (City of Vancouver LiDAR 2022, data/main-mall/terrain.bin) and are read by Site Assembly (`src/site/assembly.js`).\n\n- `main-mall-contours.dxf`: contours at 0.25 m, layers C-TOPO-MAJR / C-TOPO-MINR, building outlines on A-BLDG-OTLN, a frame on X-FRAME. UTM 10N metres (EPSG:26910).\n- `main-mall-mesh.obj`: triangle mesh on a 3 m lattice. Local site frame, millimetres, Z up.\n')
    print('contours', nmaj, 'major', nmin, 'minor;', 'mesh', nx * ny, 'vertices', (nx - 1) * (ny - 1) * 2, 'faces')
    for f in OUT.iterdir(): print(f.name, f.stat().st_size)


if __name__ == '__main__':
    main()
