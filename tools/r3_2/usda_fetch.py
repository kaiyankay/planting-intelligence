#!/usr/bin/env python3
"""R3.2 · read USDA PLANTS characteristics for the species the public knowledge seed already holds.

The source is the one the seed registers as `usda_plants` (US public domain). Nothing is guessed: a species is taken only
when the PLANTS profile under the symbol returns the SAME binomial, and only the rows PLANTS gives for the species itself
(no cultivar rows). Species without a characteristics table are listed as such and get no claim.

  python3 -I tools/r3_2/usda_fetch.py            # writes tools/r3_2/usda_raw.json (cache; re-run resumes)
"""
import json, re, sys, time, urllib.request, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = Path(__file__).with_name('usda_raw.json')
API = 'https://plantsservices.sc.egov.usda.gov/api/'
KEEP = {'Active Growth Period', 'Height, Mature (feet)', 'Nitrogen Fixation', 'Lifespan', 'Seed Spread Rate', 'Vegetative Spread Rate',
        'Growth Form', 'Bloom Period', 'Shade Tolerance', 'Leaf Retention', 'pH, Minimum', 'pH, Maximum', 'Flower Conspicuous',
        'Flower Color', 'Fall Conspicuous', 'Drought Tolerance', 'Moisture Use', 'Foliage Texture', 'Growth Rate', 'Anaerobic Tolerance',
        'Shape and Orientation', 'Foliage Porosity Winter', 'Foliage Porosity Summer', 'C:N Ratio'}


def get(path):
    req = urllib.request.Request(API + path, headers={'User-Agent': 'Mozilla/5.0 (research client)', 'Accept': 'application/json'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code in (400, 404):
                return None
            time.sleep(1.5 * (attempt + 1))
        except Exception:
            time.sleep(1.5 * (attempt + 1))
    return None


def binomial(name):
    t = re.sub(r'<[^>]+>', '', name or '')
    m = re.match(r'\s*([A-Z][a-z-]+)\s+([a-z-]+)', t)
    return (m.group(1) + ' ' + m.group(2)).lower() if m else None


def main():
    seed = json.loads((ROOT / 'data/knowledge/seed.json').read_text())
    done = json.loads(OUT.read_text()) if OUT.exists() else {}
    todo = [p for p in seed['plants'] if p.get('taxonRank') == 'species' and p.get('growthForm') and re.match(r'^[A-Z][a-z-]+ [a-z-]+$', p.get('scientificName') or '')]
    for p in todo:
        if p['id'] in done:
            continue
        g, s = p['scientificName'].split(' ')
        base = (g[:2] + s[:2]).upper()
        found = None
        for suffix in [''] + [str(i) for i in range(2, 26)]:
            prof = get('PlantProfile?symbol=' + urllib.parse.quote(base + suffix))
            time.sleep(0.12)
            if not prof or not prof.get('Id'):
                if suffix and int(suffix) > 6 and not prof:
                    # symbols are dense: several misses in a row after the first numbers mean the species is not there
                    miss = locals().get('miss', 0) + 1
                    if miss >= 4:
                        break
                    locals()['miss'] = miss
                continue
            if binomial(prof.get('ScientificName')) == p['scientificName'].lower():
                found = prof
                break
        if not found:
            done[p['id']] = {'scientificName': p['scientificName'], 'symbol': None}
        else:
            rows = get('PlantCharacteristics/%d' % found['Id']) or []
            keep = [{'name': r['PlantCharacteristicName'], 'value': r['PlantCharacteristicValue']} for r in rows if not r.get('CultivarName') and not r.get('SynonymName') and r['PlantCharacteristicName'] in KEEP]
            done[p['id']] = {'scientificName': p['scientificName'], 'symbol': found['Symbol'], 'usdaId': found['Id'], 'usdaName': re.sub(r'<[^>]+>', '', found['ScientificName']), 'commonName': found.get('CommonName'),
                             'durations': found.get('Durations'), 'growthHabits': found.get('GrowthHabits'), 'characteristics': keep, 'accessed': time.strftime('%Y-%m-%d')}
            time.sleep(0.12)
        OUT.write_text(json.dumps(done, indent=1))
        print(p['id'], done[p['id']].get('symbol'), len(done[p['id']].get('characteristics') or []), flush=True)
    print('species', len(todo), 'with symbol', sum(1 for v in done.values() if v.get('symbol')), 'with characteristics', sum(1 for v in done.values() if v.get('characteristics')))


if __name__ == '__main__':
    sys.exit(main())
