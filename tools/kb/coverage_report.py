#!/usr/bin/env python3
"""Summarise one or two coverage audits (tools/kb/audit_coverage.js output) into the before/after table.

  python3 -I tools/kb/coverage_report.py before.json [after.json] [--md out.md] [--json out.json]

The CORE criterion (Knowledge Base Expansion brief, section 10) is computed from what plantFacts() reads, never from the layer files:
  identity      a scientific name at species or cultivar rank
  growth form   the plant's growthForm
  height        a recorded mature height (any source)       spread  a recorded mature spread
  light         a recorded exposure                         moisture  a recorded water / moisture class
  season        flowering months or seasons; for a fern (no flowers) a recorded leaf retention instead
  regional      any regional evidence level other than none (selection, inventory, description, origin, sightings, mention), or an origin status
  traceable     every one of those facts carries claim ids with a source id (true by construction of plantFacts; checked anyway)
Design assumptions, Lab trial sizes and proposals are never part of the store, so they cannot be counted here.
"""
import json, sys
from collections import Counter

ATTRS = [
    ('Total plants', lambda r: True),
    ('Scientific identity', lambda r: bool(r['sci']) and r['rank'] in ('species', 'cultivar')),
    ('Common name', lambda r: r['common'] > 0),
    ('Family', lambda r: bool(r['family'])),
    ('Growth form', lambda r: bool(r['form'])),
    ('Mature height', lambda r: bool(r['height'])),
    ('Mature height (sources agree)', lambda r: bool(r['heightAgreed'])),
    ('Mature spread', lambda r: bool(r['spread'])),
    ('Mature spread (sources agree)', lambda r: bool(r['spreadAgreed'])),
    ('Light', lambda r: bool(r['light'])),
    ('Moisture', lambda r: bool(r['water'])),
    ('Soil / Drainage', lambda r: bool(r['soil'])),
    ('pH', lambda r: bool(r['ph'])),
    ('Flowering period (months or seasons)', lambda r: bool(r['months'] or r['seasons'])),
    ('Flowering period (months)', lambda r: bool(r['months'])),
    ('Flower colour', lambda r: bool(r['colours'])),
    ('Evergreen / Deciduous', lambda r: r['evergreen'] is not None),
    ('Growth habit', lambda r: bool(r['habit'] or r['formFact'])),
    ('Hardiness zone (USDA)', lambda r: bool(r['usda'])),
    ('Regional evidence (any)', lambda r: r['regional'] != 'none' or bool(r['origin'])),
    ('Regional evidence (supports)', lambda r: bool(r['regionalSupports'])),
    ('Landscape use', lambda r: bool(r['uses'])),
    ('Source-linked claims (plants with ≥1)', lambda r: r['sourced'] > 0),
    ('Pollinator records (Robertson)', lambda r: r['observations'] > 0),
    ('Plant relations on record', lambda r: r['relations'] > 0),
    ('Plant community records (recipe member)', lambda r: r['recipes'] > 0),
]


def season_ok(r):
    if r['form'] == 'fern': return r['evergreen'] is not None
    return bool(r['months'] or r['seasons'])


def core(r):
    return {'identity': bool(r['sci']) and r['rank'] in ('species', 'cultivar'), 'form': bool(r['form']), 'height': bool(r['height']), 'spread': bool(r['spread']),
            'light': bool(r['light']), 'moisture': bool(r['water']), 'season': season_ok(r), 'regional': r['regional'] != 'none' or bool(r['origin']),
            'traceable': all(r[k] for k in ('heightSrc', 'spreadSrc', 'lightSrc', 'waterSrc')) if r['height'] and r['spread'] and r['light'] and r['water'] else False}


TERTIARY = {'wikipedia'}


def ev_class(e):
    """one used claim -> recorded | unverified | inferred. Inferred: a reading by stated rule (KB-L1/KB-W1), an inherited
    cultivar attribute, or a model statement. Unverified: a tertiary source (Wikipedia). Recorded: any other sourced claim."""
    src, basis, kind, status = (list(e) + [None] * 4)[:4]
    if basis in ('reading', 'inherited') or kind == 'inherited_attribute' or src == 'model': return 'inferred'
    if src in TERTIARY: return 'unverified'
    return 'recorded' if src else 'inferred'


ORDER = ['recorded', 'unverified', 'inferred']
EV_ATTRS = [('Mature height', 'heightM'), ('Mature spread', 'spreadM'), ('Light', 'light'), ('Moisture', 'water'), ('Flowering period', 'season'), ('Flower colour', 'flowerColours'), ('Growth habit', 'habit')]


def best(r, k):
    ev = r.get('ev') or {}
    if k == 'season':
        keys = ['evergreen'] if r['form'] == 'fern' else ['floweringMonths', 'floweringSeasons']
        es = [e for kk in keys for e in ev.get(kk, [])]
    else: es = ev.get(k, [])
    cs = {ev_class(e) for e in es}
    return next((c for c in ORDER if c in cs), None)


def strict_core(r):
    """core-complete where every size, light, moisture and season fact rests on at least one recorded (non-tertiary, non-inferred) claim"""
    c = core(r)
    return all(c.values()) and all(best(r, k) == 'recorded' for k in ('heightM', 'spreadM', 'light', 'water', 'season'))


def summary(doc, core_ids=None):
    rows = doc['rows'] if core_ids is None else [r for r in doc['rows'] if r['id'] in core_ids]
    out = {'attrs': {name: sum(1 for r in rows if f(r)) for name, f in ATTRS}}
    C = [core(r) for r in rows]
    out['coreComplete'] = sum(1 for c in C if all(c.values()))
    out['coreMissing'] = dict(Counter(k for c in C for k, v in c.items() if not v))
    out['missingSizeOrEnv'] = sum(1 for r in rows if not (r['height'] and r['spread'] and r['light'] and r['water']))
    out['byForm'] = dict(Counter(r['form'] or 'unknown' for r in rows))
    out['completeByForm'] = dict(Counter(r['form'] or 'unknown' for r, c in zip(rows, C) if all(c.values())))
    out['byRank'] = dict(Counter(r['rank'] for r in rows))
    out['completeByRank'] = dict(Counter(r['rank'] for r, c in zip(rows, C) if all(c.values())))
    out['claims'] = sum(r['claims'] for r in rows)
    if rows and 'ev' in rows[0]:
        out['evidence'] = {name: {c: sum(1 for r in rows if best(r, k) == c) for c in ORDER} for name, k in EV_ATTRS}
        out['coreCompleteRecorded'] = sum(1 for r in rows if strict_core(r))
        out['operationalHeight'] = sum(1 for r in rows if isinstance((r.get('op') or {}).get('heightM'), (int, float)))
        out['operationalRadius'] = sum(1 for r in rows if isinstance((r.get('op') or {}).get('radiusM'), (int, float)))
        out['operationalBoth'] = sum(1 for r in rows if isinstance((r.get('op') or {}).get('heightM'), (int, float)) and isinstance((r.get('op') or {}).get('radiusM'), (int, float)))
        out['sizesApart'] = sum(1 for r in rows if (r.get('op') or {}).get('apart'))
    return out


def core_set(doc):
    """Plants the product leans on: recipe members, plants with a regional profile (planting-db profiled/candidate), Lab species."""
    lab = {'sporobolus-heterolepis', 'echinacea-purpurea', 'achillea-millefolium', 'geranium-maculatum', 'mertensia-virginica', 'polystichum-munitum', 'arctostaphylos-uva-ursi', 'gaultheria-shallon', 'acer-palmatum'}
    return {r['id'] for r in doc['rows'] if r['recipes'] > 0 or r['profile'] in ('profiled', 'candidate', 'regional_supplement') or r['id'] in lab}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    opt = {sys.argv[i]: sys.argv[i + 1] for i in range(1, len(sys.argv) - 1) if sys.argv[i].startswith('--')}
    docs = [json.load(open(a))['value'] if 'value' in json.load(open(a)) else json.load(open(a)) for a in args[:2] if not a in opt.values()]
    cs = core_set(docs[0])
    res = {'all': [summary(d) for d in docs], 'core': [summary(d, cs) for d in docs], 'coreSetSize': len(cs), 'revisions': [d['revision'] for d in docs], 'claims': [d['claims'] for d in docs], 'sources': [d['sources'] for d in docs]}
    lines = ['| Attribute | ' + ' | '.join(f'{lab} all' for lab in (['Before', 'After'][:len(docs)])) + ' | ' + ' | '.join(f'{lab} core' for lab in (['Before', 'After'][:len(docs)])) + ' |', '|---|' + '---|' * (2 * len(docs))]
    for name, _ in ATTRS:
        lines.append(f'| {name} | ' + ' | '.join(str(s['attrs'][name]) for s in res['all']) + ' | ' + ' | '.join(str(s['attrs'][name]) for s in res['core']) + ' |')
    lines.append('| **Core-complete plants** | ' + ' | '.join(str(s['coreComplete']) for s in res['all']) + ' | ' + ' | '.join(str(s['coreComplete']) for s in res['core']) + ' |')
    if all('evidence' in x for x in res['all']):
        lines += ['', '| How the fact is held (plants) | ' + ' | '.join(f'{lab} all' for lab in (['Before', 'After'][:len(docs)])) + ' | ' + ' | '.join(f'{lab} core' for lab in (['Before', 'After'][:len(docs)])) + ' |', '|---|' + '---|' * (2 * len(docs))]
        for name, _ in EV_ATTRS:
            for c in ORDER:
                lab = {'recorded': 'recorded source', 'unverified': 'unverified only (Wikipedia)', 'inferred': 'inferred only (rule reading / inherited)'}[c]
                lines.append(f'| {name} — {lab} | ' + ' | '.join(str(x['evidence'][name][c]) for x in res['all']) + ' | ' + ' | '.join(str(x['evidence'][name][c]) for x in res['core']) + ' |')
        for key, lab in (('operationalHeight', 'Operational planting height'), ('operationalRadius', 'Operational planting radius (spread)'), ('operationalBoth', 'Operational height and radius'), ('sizesApart', 'Sizes apart (sources disagree; designer chooses)'), ('coreCompleteRecorded', '**Core-complete on recorded sources only**')):
            lines.append(f'| {lab} | ' + ' | '.join(str(x[key]) for x in res['all']) + ' | ' + ' | '.join(str(x[key]) for x in res['core']) + ' |')
    md = '\n'.join(lines)
    print(md); print()
    for k in ('all', 'core'):
        for i, s in enumerate(res[k]): print(k, i, 'missing:', s['coreMissing'], 'byForm:', s['byForm'], 'completeByForm:', s['completeByForm'], 'byRank:', s['byRank'], 'completeByRank:', s['completeByRank'], 'missingSizeOrEnv:', s['missingSizeOrEnv'])
    print('revisions', res['revisions'], 'claims', res['claims'], 'sources', res['sources'], 'core set', len(cs))
    if '--md' in opt: open(opt['--md'], 'w').write(md + '\n')
    if '--json' in opt: json.dump(res, open(opt['--json'], 'w'), indent=1)


if __name__ == '__main__':
    main()
