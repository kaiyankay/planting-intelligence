#!/usr/bin/env python3
"""R3.2 · a PUBLIC knowledge layer from USDA PLANTS characteristics (tools/r3_2/usda_raw.json, read by usda_fetch.py).

What goes in, per species the seed already holds and PLANTS gives a characteristics table for (no cultivar rows):
  active growth period · nitrogen fixation · lifespan · seed spread rate · duration · drought tolerance · bloom period (season words) ·
  leaf retention · mature height (ONLY where the seed holds no height) · growth form as habit (ONLY where the seed holds none)
What stays out, and why:
  shade tolerance             the service codes it Low / Medium / High, which does not match the published vocabulary
                              (Intolerant / Intermediate / Tolerant); the meaning of the code is not certain, so it is not used
  spread                      PLANTS holds no crown width
Every claim is 'unverified', placed at North America (a national description: it is NOT a regional record for the site),
and keeps the raw PLANTS value. No plant is added and no plant is promoted.

  python3 -I tools/r3_2/build_usda_layer.py
"""
import json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RAW = json.loads(Path(__file__).with_name('usda_raw.json').read_text())
SEED = json.loads((ROOT / 'data/knowledge/seed.json').read_text())
OUT = ROOT / 'data/knowledge/usda_characteristics.layer.json'
SEASON = {'spring': 'spring', 'summer': 'summer', 'fall': 'fall', 'winter': 'winter'}
HABIT = {'Rhizomatous': 'spreading', 'Stoloniferous': 'spreading', 'Colonizing': 'spreading', 'Thicket Forming': 'spreading', 'Bunch': 'clumping', 'Single Crown': 'clumping', 'Single Stem': 'upright', 'Multiple Stem': 'upright'}


def seasons(text):
    t = (text or '').lower()
    if 'year' in t: return ['spring', 'summer', 'fall', 'winter']
    return [s for s in ('spring', 'summer', 'fall', 'winter') if s in t]


def main():
    have_h = {c['subject'] for c in SEED['claims'] if c['field'] == 'mature_height'}
    have_habit = {c['subject'] for c in SEED['claims'] if c['field'] in ('habit', 'form')}
    claims = []

    def claim(pid, v, field, value, statement, kind='attribute'):
        claims.append({'id': f'{pid}:{field}:usda01', 'subject': pid, 'subjects': [pid], 'objects': [], 'field': field, 'value': value, 'statement': statement, 'place': 'place:north_america',
                       'context': {'text': f"USDA PLANTS characteristics, symbol {v['symbol']}; a national description, not a record for any region", 'time': [], 'conditions': [], 'cultivar': None, 'scope': 'source'},
                       'source': {'id': 'usda_plants', 'type': 'database', 'url': f"https://plants.usda.gov/plant-profile/{v['symbol']}/characteristics", 'accessed': v.get('accessed'), 'also': []},
                       'evidenceStatus': 'unverified', 'active': True, 'knowledgeKind': kind, 'confidence': 0.7, 'origin': 'layer', 'layer': 'USDA PLANTS characteristics'})

    n = 0
    for pid, v in sorted(RAW.items()):
        ch = {r['name']: r['value'] for r in v.get('characteristics') or []}
        if not ch: continue
        n += 1; nm = v['usdaName'].split(' ')[0] + ' ' + v['usdaName'].split(' ')[1]
        ag = ch.get('Active Growth Period')
        if ag and seasons(ag): claim(pid, v, 'active_growth_period', {'kind': 'categorical', 'data': {'seasons': seasons(ag), 'raw': ag}}, f'USDA PLANTS gives the active growth period of {nm} as "{ag}".')
        nf = ch.get('Nitrogen Fixation')
        if nf: claim(pid, v, 'nitrogen_fixation', {'kind': 'categorical', 'data': {'level': nf.lower(), 'raw': nf}}, f'USDA PLANTS gives nitrogen fixation of {nm} as "{nf}".')
        ls, ss = ch.get('Lifespan'), ch.get('Seed Spread Rate')
        if ls: claim(pid, v, 'lifespan', {'kind': 'categorical', 'data': {'class': ls.lower(), 'raw': ls, 'durations': [d.lower() for d in v.get('durations') or []]}}, f'USDA PLANTS gives the lifespan of {nm} as "{ls}"' + (f" (duration: {', '.join(v['durations'])})." if v.get('durations') else '.'))
        if ss: claim(pid, v, 'seed_spread_rate', {'kind': 'categorical', 'data': {'rate': ss.lower(), 'raw': ss, 'vegetative': (ch.get('Vegetative Spread Rate') or '').lower() or None}}, f'USDA PLANTS gives the seed spread rate of {nm} as "{ss}"' + (f" and the vegetative spread rate as \"{ch['Vegetative Spread Rate']}\"." if ch.get('Vegetative Spread Rate') else '.'))
        dt = ch.get('Drought Tolerance')
        if dt in ('None', 'Low', 'Medium', 'High'): claim(pid, v, 'drought_tolerance', {'kind': 'categorical', 'data': {'level': dt.lower(), 'raw': dt}}, f'USDA PLANTS gives the drought tolerance of {nm} as "{dt}".')
        bp, lr = ch.get('Bloom Period'), ch.get('Leaf Retention')
        d = {}
        if bp and seasons(bp): d.update({'resolution': 'season', 'flowering_seasons': seasons(bp), 'raw_bloom_period': bp})
        if lr in ('Yes', 'No'): d['evergreen'] = lr == 'Yes'
        if d: claim(pid, v, 'seasonal_interest', {'kind': 'qualitative', 'data': d}, f'USDA PLANTS: {nm}' + (f', bloom period "{bp}"' if bp else '') + (f', leaf retention "{lr}"' if lr else '') + '.')
        h = ch.get('Height, Mature (feet)')
        if h and pid not in have_h:
            try: hm = round(float(h) * 0.3048, 2)
            except ValueError: hm = None
            if hm: claim(pid, v, 'mature_height', {'kind': 'quantitative', 'data': {'height_m': hm, 'unit': 'm', 'raw': f'{h} ft'}}, f'USDA PLANTS gives {nm} a mature height of {h} ft ({hm} m).')
        gfm = ch.get('Growth Form')
        if gfm in HABIT and pid not in have_habit: claim(pid, v, 'habit', {'kind': 'categorical', 'data': 'habit:' + HABIT[gfm], 'value_label': HABIT[gfm].capitalize(), 'raw': gfm}, f'USDA PLANTS gives the growth form of {nm} as "{gfm}"; read here as a {HABIT[gfm]} habit.')
    body = json.dumps(claims, sort_keys=True)
    layer = {'format': 'planting-intelligence/knowledge-layer', 'id': 'usda-characteristics-2026-12-03', 'title': 'USDA PLANTS characteristics', 'visibility': 'public', 'revision': 'usda-' + hashlib.sha256(body.encode()).hexdigest()[:10],
             'note': 'Characteristics of species the seed already holds, as given by the USDA PLANTS Database (U.S. Department of Agriculture; public domain information, credit requested). National descriptions: they say what a plant is like, not that it suits this region. Shade tolerance is left out because the coding of the service is not certain; PLANTS holds no spread. Built by tools/r3_2/build_usda_layer.py from tools/r3_2/usda_raw.json. Dropping this file removes the layer; the engine then runs on the seed alone.',
             'predicates': {'active_growth_period': {'label': 'Active growth period', 'group': 'time'}, 'nitrogen_fixation': {'label': 'Nitrogen fixation', 'group': 'ecology'}, 'lifespan': {'label': 'Lifespan', 'group': 'time'}, 'seed_spread_rate': {'label': 'Seed spread rate', 'group': 'time'}, 'drought_tolerance': {'label': 'Drought tolerance', 'group': 'condition'}},
             'sources': [], 'plants': [], 'claims': claims}
    OUT.write_text(json.dumps(layer, indent=1) + '\n')
    L = json.loads((ROOT / 'data/knowledge/layers.json').read_text())
    if not any(e['id'] == layer['id'] for e in L['layers']):
        L['layers'].insert(0, {'id': layer['id'], 'path': 'usda_characteristics.layer.json', 'optional': True, 'visibility': 'public', 'why': 'USDA PLANTS characteristics (public domain): growth season, nitrogen fixation, lifespan, seed spread, bloom period, leaf retention, height where the seed holds none'})
        (ROOT / 'data/knowledge/layers.json').write_text(json.dumps(L, indent=1) + '\n')
    from collections import Counter
    print('species', n, 'claims', len(claims), Counter(c['field'] for c in claims))


if __name__ == '__main__':
    main()
