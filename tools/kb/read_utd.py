"""Knowledge Base Expansion · measured crown diameters from the USDA Forest Service Urban Tree Database.

McPherson, E. Gregory; van Doorn, Natalie S.; Peper, Paula J. 2016. Urban tree database. Fort Collins, CO: Forest Service
Research Data Archive. Updated 21 January 2020. https://doi.org/10.2737/RDS-2016-0005
Use constraints (from its metadata): "These data were collected using funding from the U.S. Government and can be used
without additional permissions or fees." Citation requested.

The zip (1.08 MB) is fetched once into tools/.cache/kb/utd/ (git-ignored). TS3_Raw_tree_data.csv holds every measured
street / park tree (species, region, DBH, age, height, two crown diameters and their mean). For each species this keeps:
  - the Pacific Northwest sample (region PacfNW, reference city Longview, WA), when the species was measured there;
  - otherwise all regions pooled (17 US climate regions), said so.
The value is an observation of planted urban trees, not a statement of mature size: min = median crown diameter of the
largest quarter of the sample by DBH, max = the largest crown diameter measured. N, the DBH range and the city go into the claim.

Run:  /Users/kay/miniconda3/bin/python3 -I tools/kb/read_utd.py
"""
import csv, io, json, statistics, sys, urllib.request, zipfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import CACHE, SRC, UA, parse_name

URL = 'https://www.fs.usda.gov/rds/archive/products/RDS-2016-0005/RDS-2016-0005.zip'
ZIP = CACHE / 'utd' / 'RDS-2016-0005.zip'
SHA = 'c0c888e2531ca58b673b7c18a30a01cbd33e90bd'   # first 40 hex of the sha256 the archive lists


def num(x):
    try:
        v = float(x); return v if v > 0 else None
    except (TypeError, ValueError):
        return None


def summarise(rows):
    rows = [r for r in rows if num(r['AvgCdia (m)']) and num(r['DBH (cm)'])]
    if len(rows) < 8: return None
    rows.sort(key=lambda r: num(r['DBH (cm)']))
    top = rows[-max(3, len(rows) // 4):]
    cd = [num(r['AvgCdia (m)']) for r in rows]
    return {'n': len(rows), 'topN': len(top), 'medianTop': round(statistics.median(num(r['AvgCdia (m)']) for r in top), 2), 'max': round(max(cd), 2),
            'dbhTop': [round(num(top[0]['DBH (cm)'])), round(num(top[-1]['DBH (cm)']))], 'heightTop': round(statistics.median(num(r['TreeHt (m)']) or 0 for r in top), 1),
            'ages': sorted({int(float(r['Age'])) for r in top if num(r['Age'])})[-3:]}


def main():
    if not ZIP.exists():
        ZIP.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': UA}), timeout=120) as r: ZIP.write_bytes(r.read())
    import hashlib
    if hashlib.sha256(ZIP.read_bytes()).hexdigest()[:40] != SHA: sys.exit('Urban Tree Database archive does not match the published checksum')
    z = zipfile.ZipFile(ZIP)
    rows = list(csv.DictReader(io.StringIO(z.read('Data/TS3_Raw_tree_data.csv').decode('latin-1'))))
    regions = {r['Region Code'].replace(' ', ''): r for r in csv.DictReader(io.StringIO(z.read('Data/TS1_Regional_information.csv').decode('latin-1')))}
    T = json.loads((SRC / 'kb_taxa.json').read_text())['plants']
    by_name = {}
    for r in rows: by_name.setdefault(r['ScientificName'].strip(), []).append(r)
    out = {}
    for t in T:
        P = t.get('parsed')
        if not P or P.get('infra'): continue
        cv = t.get('cultivar')
        for name, rs in by_name.items():
            if 'cvs' in name or 'spp' in name: continue   # "Prunus cerasifera cvs." pools several cultivars
            q = parse_name(name)
            if not q or q['binomial'].replace('× ', '') != P['binomial'].replace('× ', '') or q.get('infra'): continue
            ncv = name.split("'")[1] if "'" in name else None
            if (ncv or None) != (cv or None): continue
            pnw = [r for r in rs if r['Region'] == 'PacfNW']
            s = summarise(pnw)
            if s:
                reg = regions.get('PacfNW', {})
                out[t['plantId']] = {**s, 'name': name, 'scope': 'pnw', 'where': f"Longview, Washington (the database's Pacific Northwest reference city; its regional table writes the state as {reg.get('State')}); trees measured {reg.get('Data Collection Year', '')}"}
            elif t['plantId'] not in out:
                s = summarise(rs)
                if s: out[t['plantId']] = {**s, 'name': name, 'scope': 'us', 'where': f"{len({r['Region'] for r in rs})} US climate regions pooled (no Pacific Northwest sample)"}
    (CACHE / 'utd_values.json').write_text(json.dumps(out, indent=0))
    print('plants with a measured crown:', len(out), {k: sum(1 for v in out.values() if v['scope'] == k) for k in ('pnw', 'us')}, file=sys.stderr)


if __name__ == '__main__':
    main()
