#!/usr/bin/env python3
"""Knowledge Base Expansion · step 2b: USDA PLANTS profiles and characteristics for every resolved species (US public domain).

Extends tools/r3_2/usda_fetch.py (which read 141 seed species) to the accepted names of kb_taxa.json, additions included.
A profile is accepted only when its binomial is the plant's own binomial or its accepted name; for a synonym profile the
accepted profile is read. Infraspecific taxa are read at the species profile only when PLANTS holds no profile of their own,
and then marked as species-level. Only the species' own characteristics are taken (no cultivar rows).

  python3 -I tools/kb/fetch_usda.py       # writes tools/.cache/kb/usda.json
"""
import json, re, sys, urllib.parse
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from kbcommon import SRC, CACHE, get

API = 'https://plantsservices.sc.egov.usda.gov/api/'


def binomial(name):
    t = re.sub(r'<[^>]+>', '', name or '')
    m = re.match(r'\s*([A-Z][a-z-]+)\s+(×\s*)?([a-z-]+)', t)
    return (m.group(1) + ' ' + m.group(3)).lower() if m else None


def find(name):
    g, s = name.replace('× ', '').replace('×', '').split()[:2]
    base = (g[:2] + s[:2]).upper(); miss = 0
    for suffix in [''] + [str(i) for i in range(2, 30)]:
        prof = get(API + 'PlantProfile?symbol=' + urllib.parse.quote(base + suffix), min_gap=0.12)
        if not prof or not prof.get('Id'):
            if suffix: miss += 1
            if miss >= 5: return None
            continue
        miss = 0
        if binomial(prof.get('ScientificName')) == f'{g} {s}'.lower() and (prof.get('Rank') or '').lower() == 'species': return prof
    return None


def main():
    T = json.loads((SRC / 'kb_taxa.json').read_text())['plants']
    out = {}
    for i, x in enumerate(T):
        if not x.get('resolved'): continue
        names = list(dict.fromkeys(n for n in [x['parsed']['binomial'], x.get('acceptedName') and ' '.join(x['acceptedName'].split()[:2])] if n))
        prof = None
        for n in names:
            prof = find(n)
            if prof: break
        if prof and prof.get('AcceptedSymbol') and prof.get('AcceptedSymbol') != prof.get('Symbol'):
            acc = get(API + 'PlantProfile?symbol=' + urllib.parse.quote(prof['AcceptedSymbol']), min_gap=0.12)
            if acc and acc.get('Id'): prof = {**acc, 'viaSynonym': prof.get('Symbol')}
        if not prof: out[x['plantId']] = None; continue
        ch = None
        if prof.get('HasCharacteristics'):
            ch = get(API + f"PlantCharacteristics/{prof['Id']}", min_gap=0.12)
        fam = next((a.get('ScientificName') for a in prof.get('Ancestors') or [] if a.get('Rank') == 'Family'), None)
        out[x['plantId']] = {'symbol': prof.get('Symbol'), 'id': prof.get('Id'), 'name': re.sub(r'<[^>]+>', '', prof.get('ScientificName') or ''), 'common': prof.get('CommonName'),
                             'family': re.sub(r'<[^>]+>', '', fam or '') or None, 'durations': prof.get('Durations'), 'habits': prof.get('GrowthHabits'), 'native': prof.get('NativeStatuses'),
                             'viaSynonym': prof.get('viaSynonym'), 'infraspecificAtSpecies': bool(x['parsed'].get('infra')),
                             'characteristics': [{'name': c.get('PlantCharacteristicName'), 'value': c.get('PlantCharacteristicValue'), 'category': c.get('PlantCharacteristicCategory')} for c in (ch or []) if not c.get('CultivarName') and not c.get('SynonymName')] if isinstance(ch, list) else []}
        if i % 40 == 0: print(i, x['plantId'], prof.get('Symbol'), len(out[x['plantId']]['characteristics']), file=sys.stderr)
    (CACHE / 'usda.json').write_text(json.dumps(out, ensure_ascii=False))
    print('profiles', sum(1 for v in out.values() if v), 'with characteristics', sum(1 for v in out.values() if v and v['characteristics']), 'of', len(out), file=sys.stderr)


if __name__ == '__main__':
    main()
