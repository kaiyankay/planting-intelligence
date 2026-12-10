"""Knowledge Base round 2 · read the NC State Extension Gardener Plant Toolbox page of each plant.

Source class CITE-FACTS (docs/knowledge-base/SOURCES.md): the Toolbox states no licence or terms. NC State Extension's own
guidance is that the facts in copyrighted material may be used, though not presented the way the owner did. So each
plant's page is read once, only these labelled facts are kept, and they are written as research records in this
project's own structure, each with its page and the exact label line as its locator:
  Height, Width                    -> mature_height, mature_spread (feet + inches as stated)
  Light                            -> light (Full sun -> full_sun, Partial Shade -> part_shade, Dappled Sunlight -> filtered_shade,
                                      Deep shade -> deep_shade)
  Soil Drainage                    -> moisture: Moist -> moist; Occasionally Wet, Occasional Flooding, Frequent Standing Water
                                      -> wet; Occasionally Dry, Very Dry -> dry. "Good Drainage" is drainage, not moisture: not kept
  Flower Bloom Time                -> flowering_season (the Toolbox names seasons, never months)
  Flower Color                     -> flower_colour (Gold/Yellow -> yellow, Purple/Lavender -> purple, Red/Burgundy -> red, ...)
  Habit/Form                       -> habit (Erect -> upright; Clumping, Mounding, Arching, Vase, Rounded, Columnar, Weeping;
                                      Spreading only for herbs, grasses and groundcovers, since for a tree it means a wide crown;
                                      Prostrate / Creeping -> creeping_mat_like)
  Woody Plant Leaf Characteristics -> evergreen (Evergreen / Deciduous; Semi-evergreen is not kept)
"Plant Diameter" is a size class of the site's search filter, not a stated width, so it is never read.
A cultivar is read only from a page of that cultivar (slug genus-species-cultivar); a species never takes a cultivar's page.

Run:  /Users/kay/miniconda3/bin/python3 -I tools/kb/read_ncstate.py   -> tools/.cache/kb/research/batch_ncs.json
"""
import json, re, sys, unicodedata
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import CACHE, ROOT
from verify_research import fetch

R = CACHE / 'research'
BASE = 'https://plants.ces.ncsu.edu/plants/'
LIGHT = {'full sun': 'full_sun', 'partial shade': 'part_shade', 'dappled sunlight': 'filtered_shade', 'deep shade': 'deep_shade'}
WATER = {'moist': 'moist', 'occasionally wet': 'wet', 'occasional flooding': 'wet', 'frequent standing water': 'wet', 'occasionally dry': 'dry', 'very dry': 'dry'}
COLOUR = {'gold/yellow': 'yellow', 'purple/lavender': 'purple', 'red/burgundy': 'red', 'cream/tan': 'cream', 'brown/copper': 'brown', 'white': 'white', 'pink': 'pink', 'blue': 'blue', 'orange': 'orange', 'green': 'green', 'black': 'black', 'gray/silver': 'grey'}
HABIT = {'erect': 'upright', 'clumping': 'clumping', 'mounding': 'mounding', 'arching': 'arching', 'vase': 'vase', 'rounded': 'rounded', 'columnar': 'columnar', 'weeping': 'weeping', 'spreading': 'spreading', 'prostrate': 'creeping_mat_like', 'creeping': 'creeping_mat_like'}
SEASON = {'spring': 'spring', 'summer': 'summer', 'fall': 'fall', 'winter': 'winter'}


def slugify(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    s = s.lower().replace('×', 'x').replace("'", '').replace('.', '')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def fields(text):
    """label -> list of value lines, from the page's attribute block"""
    lines = [l.strip() for l in text.splitlines() if l.strip()]
    out, cur = {}, None
    for l in lines:
        m = re.match(r'^(Height|Width):\s*(.+)$', l)
        if m: out.setdefault(m.group(1), []).append(l); cur = None; continue
        if l.endswith(':') and len(l) < 60: cur = l[:-1]; out.setdefault(cur, []); continue
        if cur: out[cur].append(l)
    return out


def ftin(line):
    """'Height: 3 ft. 0 in. - 7 ft. 0 in.' -> (3.0, 7.0) in feet"""
    xs = [int(a) + int(b) / 12 for a, b in re.findall(r'(\d+) ft\. (\d+) in\.', line)]
    if not xs: return None
    return round(min(xs), 3), round(max(xs), 3)


def records_for(t, page_url, text):
    F = fields(text); recs = []; form = t['growthForm']; applies = t['cultivar'] or 'species'
    def rec(att, value, raw): recs.append({'plantId': t['plantId'], 'attribute': att, 'value': value, 'raw': raw,
                                          'source': {'name': f"{t['scientificName']}{(' ' + repr(t['cultivar'])) if t['cultivar'] else ''} — NC State Extension Gardener Plant Toolbox", 'publisher': 'NC State Extension', 'url': page_url, 'type': 'extension', 'accessed': '2026-12-06'},
                                          'kind': 'cultivar_specific' if t['cultivar'] else 'horticultural_specification', 'appliesTo': applies, 'conditions': 'in cultivation (North Carolina extension guidance)', 'place': 'north_america', 'placeWhy': '', 'reader': 'read_ncstate.py'})
    for lab, att in (('Height', 'mature_height'), ('Width', 'mature_spread')):
        for line in F.get(lab, [])[:1]:
            v = ftin(line)
            if v and v[1] > 0: rec(att, {'min': v[0], 'max': v[1], 'unit': 'ft'}, line)
    def picks(lab, table):
        vals = F.get(lab, []); got = []
        for line in vals:
            k = line.lower()
            for key, val in table.items():
                if k.startswith(key) and val not in got: got.append(val)
        return got, vals
    v, lines = picks('Light', LIGHT)
    if v: rec('light', v, ' '.join(lines))
    v, lines = picks('Soil Drainage', WATER)
    if v: rec('moisture', v, ' '.join(lines))
    if form not in ('grass', 'sedge', 'fern'):
        v, lines = picks('Flower Bloom Time', SEASON)
        if v: rec('flowering_season', v, ' '.join(lines))
        v, lines = picks('Flower Color', COLOUR)
        if v: rec('flower_colour', v, ' '.join(lines))
    v, lines = picks('Habit/Form', HABIT)
    if form in ('tree', 'shrub'): v = [h for h in v if h != 'spreading']
    if v: rec('habit', v, ' '.join(lines))
    leaf = [l.lower() for l in F.get('Woody Plant Leaf Characteristics', [])]
    ev, dec = any('evergreen' in l and 'semi' not in l for l in leaf), any('deciduous' in l for l in leaf)
    if ev != dec and not any('semi' in l for l in leaf): rec('evergreen', ev, ' '.join(F['Woody Plant Leaf Characteristics']))
    return recs


def main():
    T = json.loads((R / 'targets_all.json').read_text())
    out, nf = [], []
    for t in T:
        if not t.get('scientificName') or (t.get('cultivar') or '').startswith('('): continue
        parts = t['scientificName'].split()
        if len(parts) < 2 and not t.get('cultivar'): continue
        slug = slugify(t['scientificName'] + (' ' + t['cultivar'] if t.get('cultivar') else ''))
        url = BASE + slug + '/'
        st, text = fetch(url)
        if st != 'ok' or 'Dimensions:' not in text or '404 Not Found' in text[:3000]:
            nf.append({'plantId': t['plantId'], 'url': url, 'status': st}); continue
        out += records_for(t, url, text)
    (R / 'batch_ncs.json').write_text(json.dumps({'batch': 'ncs', 'reader': 'tools/kb/read_ncstate.py', 'records': out, 'notFound': nf}, ensure_ascii=False, indent=0))
    print('records', len(out), 'plants', len({r['plantId'] for r in out}), 'no page', len(nf), file=sys.stderr)


if __name__ == '__main__':
    main()
