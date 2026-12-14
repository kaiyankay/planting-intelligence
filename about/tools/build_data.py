#!/usr/bin/env python3
"""Narrative R1 · build the two data files the scenes draw from. Read-only on every source.

  data/knowledge.json   records copied from the product knowledge base (data/knowledge/*.json of this repo) for
                        scene 03B (one plant followed through six kinds of source) and scene 04 (water records of one mix)
  data/mainmall.json    the committed Main Mall design of 2026-12-09 (Phase 04 Live Design, local folder): bed outlines,
                        one bed's plants at their recorded positions, its light zones, per-species counts

Nothing is written into the knowledge base or the design. Every displayed sentence keeps the claim id it was copied from.

  python3 -I narrative/tools/build_data.py [--design /path/to/Phase04_Live_Design/data]
"""
import json, os, re, sys, collections

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'narrative', 'data')
KB = os.path.join(ROOT, 'data', 'knowledge')
DESIGN = os.path.normpath(os.path.join(ROOT, '..', 'PI_Demo_Studio', 'Phase04_Live_Design', 'data'))
if '--design' in sys.argv: DESIGN = sys.argv[sys.argv.index('--design') + 1]


def load(p):
    with open(p, encoding='utf-8') as f: return json.load(f)


# ------------------------------------------------------------------------------------------------ knowledge
seed = load(os.path.join(KB, 'seed.json'))
claims = list(seed['claims']); plants = {p['id']: p for p in seed['plants']}; sources = {s['id']: s for s in seed['sources']}
layers_read = []
for name in ('usda_characteristics', 'core_plant_traits', 'horticultural_research'):
    p = os.path.join(KB, name + '.layer.json')
    if not os.path.exists(p): continue
    L = load(p); layers_read.append(name); claims += L.get('claims', [])
    for s in L.get('sources', []): sources.setdefault(s['id'], s)
    for pl in L.get('plants', []): plants.setdefault(pl['id'], pl)


def src_title(sid):
    s = sources.get(sid) or {}
    return s.get('short') or s.get('title') or sid


def rec(c, text=None):
    """one claim as a display record; the sentence is the claim's own statement unless a shorter reading is given"""
    return {'claim': c['id'], 'field': c['field'], 'text': text or c['statement'], 'statement': c['statement'], 'source': c['source']['id'],
            'sourceTitle': src_title(c['source']['id']), 'url': c['source'].get('url'), 'place': c.get('place'),
            'status': c.get('evidenceStatus'), 'context': (c.get('context') or {}).get('text')}


def find(subject, field=None, source=None):
    return [c for c in claims if (c.get('subject') == subject or subject in (c.get('subjects') or [])) and (field is None or c['field'] == field) and (source is None or c['source']['id'] == source or c['source']['id'].startswith(source))]


def recipe_members(pid_part):
    out = []
    for r in seed['recipes']:
        for m in r.get('members', []):
            if pid_part in m['plantId']:
                role = next((x['name'] for x in r.get('roles', []) if x['id'] == m.get('roleId')), None)
                out.append({'recipe': r['id'], 'recipeName': r['name'], 'plantId': m['plantId'], 'role': role, 'legend': m.get('legendCode'), 'place': r.get('place'), 'sources': r.get('sourceIds')})
    return out


robertson = [c for c in claims if c['source']['id'] == 'robertson-1929']
survey_sources = sorted(s for s in sources if re.fullmatch(r'survey-r\d+', s))
mv = [c for c in claims if c['source']['id'].startswith('mv-')]
counts = {
    'plants': len(seed['plants']), 'claimsSeed': len(seed['claims']), 'claimsWithLayers': len(claims), 'sources': len(seed['sources']),
    'relations': len(seed['relations']), 'recipes': len(seed['recipes']), 'recipesWithMembers': sum(1 for r in seed['recipes'] if r.get('members')),
    'recipeMembers': {r['name']: len(r.get('members', [])) for r in seed['recipes']},
    'robertsonPlants': len({c['subject'] for c in robertson}), 'surveyRespondents': len(survey_sources), 'mvRecords': len(mv),
    'structures': [{'name': s['name'], 'roles': [r['name'] for r in s.get('roles', [])]} for s in seed['structures']],
    'knowledgeRevision': seed['meta'].get('knowledgeRevision'), 'layersRead': layers_read,
}


def first(lst): return lst[0] if lst else None


def thread(pid, common, latin, picks):
    """picks: source row -> list of display records (or a 'none' statement). Rows: library, literature, recipes, robertson, local, survey"""
    return {'id': pid, 'common': common, 'latin': latin, 'growthForm': (plants.get(pid) or {}).get('growthForm'), 'rows': picks}


def robertson_rec(pid):
    c = first(find(pid, 'has_observation', 'robertson-1929'))
    if not c: return {'state': 'none', 'text': 'No visitor list on record'}
    n = c['value']['data'].get('listed_visitor_taxa')
    return {'state': 'record', 'records': [rec(c, f'{n} insect taxa listed as flower visitors')], 'scope': 'Carlinville, Illinois · c. 1884–1916 · name-match lead, not local evidence'}


mv_flowers = next(c for c in mv if c['id'] == 'mvw:trees-shrubs-flowers')
mv_period = next(c for c in mv if c['id'] == 'mvw:restriction-period')
local_rule = {'state': 'context', 'records': [rec(mv_flowers, 'Stage 1: trees, shrubs and flowers may be watered any day by hand, soaker hose or drip'), rec(mv_period, 'Restrictions apply May 1 to October 15')],
              'scope': 'A rule for the region and the planting type, not a record about this plant'}

# Yarrow
y = 'achillea-millefolium'
y_water = first(find(y, 'water_drainage', 'mobot')); y_exp = first(find(y, 'exposure', 'mobot')); y_h = first(find(y, 'mature_height', 'mobot'))
y_s8 = first(find(y, 'behaviour_with_others', 'survey-r08')); y_s5 = first(find(y, 'vancouver_context', 'survey-r05'))
y_rec = recipe_members('achillea')
yarrow = thread(y, 'Yarrow', 'Achillea millefolium', {
    'library': {'state': 'record', 'records': [rec(y_exp, 'Full sun'), rec(y_water, 'Dry to medium water'), rec(y_h, '0.6–0.9 m tall')], 'scope': 'Missouri Botanical Garden; three more databases agree or differ on record'},
    'literature': {'state': 'design', 'text': 'Emergent forb in a matrix-based mix', 'scope': 'A role in a mix is a design proposal, never a fact about the species', 'basis': 'role structure "Matrix based" (course deck, 2024); the Main Mall mixes place Yarrow as an emergent forb'},
    'recipes': {'state': 'related', 'text': 'Cultivars only: \'Terra Cotta\' in the Matrix plan, \'Moonshine\' in the Block plan', 'members': y_rec, 'scope': 'Oudolf Garden Detroit, 2019–2020 · the species itself is not in a recipe'},
    'robertson': robertson_rec(y),
    'local': local_rule,
    'survey': {'state': 'record', 'records': [rec(y_s8, 'Spreads vigorously under certain conditions, use cautiously; large swathes can be beautiful'), rec(y_s5, 'Native species that does well in this local climate')], 'scope': 'Two respondents · attributed observations, not verified facts'},
})

# Monarda bradburiana: in three Detroit recipes and in Robertson; no survey record
mb = 'taxon:monarda-bradburiana'
mb_claims = [c for c in claims if c.get('subject') == mb]
mb_lib = [c for c in mb_claims if c['field'] in ('exposure', 'water_drainage', 'mature_height') and c['source']['id'] not in ('robertson-1929',)]
mb_rows = {
    'library': ({'state': 'record', 'records': [rec(c) for c in mb_lib[:3]], 'scope': 'As recorded; values not re-read for this board'} if mb_lib else {'state': 'none', 'text': 'No trait record yet'}),
    'literature': {'state': 'none', 'text': 'No design role on record'},
    'recipes': {'state': 'record', 'text': 'Member of three plans: Block, Matrix, Organic grouping', 'members': recipe_members('monarda-bradburiana'), 'scope': 'Oudolf Garden Detroit, 2019–2020 · a drawing role in that plan, not an ecological role'},
    'robertson': robertson_rec(mb),
    'local': local_rule,
    'survey': {'state': 'none', 'text': 'Not named by a respondent'},
}
monarda = thread(mb, 'Eastern beebalm', 'Monarda bradburiana', mb_rows)

# Salal: library, survey, relations; no recipe, no Robertson
sa = 'gaultheria-shallon'
sa_exp = first(find(sa, 'exposure')); sa_w = first(find(sa, 'water_drainage')); sa_h = first(find(sa, 'mature_height'))
sa_survey = [c for c in find(sa) if c['source']['id'].startswith('survey-r')]
sa_rel = [r for r in seed['relations'] if sa in (r['a'], r['b']) and r['type'] == 'layered_under']
salal = thread(sa, 'Salal', 'Gaultheria shallon', {
    'library': {'state': 'record', 'records': [rec(c) for c in (sa_exp, sa_w, sa_h) if c], 'scope': 'As recorded; values not re-read for this board'},
    'literature': {'state': 'design', 'text': 'Evergreen groundcover layer under a canopy', 'scope': 'A model inference on record, marked as such', 'basis': sa_rel[0]['statement'] if sa_rel else None, 'relation': sa_rel[0]['id'] if sa_rel else None},
    'recipes': {'state': 'none', 'text': 'Not in a Detroit recipe'},
    'robertson': robertson_rec(sa),
    'local': local_rule,
    'survey': {'state': 'record', 'records': [rec(c) for c in sa_survey[:2]], 'scope': f'{len({c["source"]["id"] for c in sa_survey})} respondents · attributed observations'},
})

# scene 04 · the water records of one real mix (live Intention B, Part-shade grass matrix)
MIX = [('taxon:carex-sprengelii', "Sprengel's sedge", 'Carex sprengelii', 'Grassy matrix', 50),
       ('carex-oshimensis', 'Oshima sedge', 'Carex oshimensis', 'Grassy matrix', 20),
       ('iris-tenax', 'Toughleaf iris', 'Iris tenax', 'Emerging flowers', 10),
       ('achillea-millefolium', 'Yarrow', 'Achillea millefolium', 'Emerging flowers', 10),
       ('taxon:persicaria-amplexicaulis-firetail', "Persicaria 'Firetail'", "Persicaria amplexicaulis 'Firetail'", 'Emerging flowers', 10)]
mix = []
for pid, common, latin, role, share in MIX:
    w = find(pid, 'water_drainage'); dt = find(pid, 'drought_tolerance'); h = find(pid, 'mature_height')
    def labels(c):
        v = c['value'].get('value_label') or c['value'].get('data'); return v if isinstance(v, list) else [v]
    heights = []
    for c in h:
        dd = c['value']['data']; mx_ = dd.get('max') or dd.get('height_m')
        if mx_: heights.append(mx_)
    mix.append({'id': pid, 'common': common, 'latin': latin, 'role': role, 'share': share, 'growthForm': (plants.get(pid) or {}).get('growthForm'),
                'water': [{'claim': c['id'], 'labels': labels(c), 'source': c['source']['id'], 'sourceTitle': src_title(c['source']['id']), 'statement': c['statement']} for c in w],
                'drought': [{'claim': c['id'], 'level': c['value']['data'].get('level'), 'source': c['source']['id']} for c in dt],
                'heightMaxM': max(heights) if heights else None})

knowledge = {'format': 'pi-narrative/knowledge', 'builtFrom': 'data/knowledge (seed + public layers) of this repository at its checked-out commit', 'counts': counts,
             'threads': [yarrow, monarda, salal], 'mix': {'name': 'Part-shade grass matrix', 'origin': 'Live Intention B, Phase 03 Live Design 2026-12-09; shares as in the mix', 'members': mix},
             'localRules': [rec(c) for c in mv]}
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'knowledge.json'), 'w', encoding='utf-8') as f: json.dump(knowledge, f, ensure_ascii=False, indent=1)
print('knowledge.json', counts['plants'], 'plants', counts['claimsWithLayers'], 'claims;', 'Robertson plants', counts['robertsonPlants'], 'survey', counts['surveyRespondents'])

# ------------------------------------------------------------------------------------------------ Main Mall design
if not os.path.isdir(DESIGN):
    print('design folder not found, mainmall.json left as it is:', DESIGN); sys.exit(0)
P = load(os.path.join(DESIGN, 'final_plants.json')); plan = load(os.path.join(DESIGN, 'final_plan.json'))
beds = load(os.path.join(DESIGN, 'final_beds.geojson')); zones = load(os.path.join(DESIGN, 'final_zones.geojson'))
summary = load(os.path.join(DESIGN, 'final_bed_summary.json')); sym = load(os.path.join(DESIGN, 'plant_symbols', 'index.json'))
asg_bed = {a['id']: a['bed'] for a in plan}; asg = {a['id']: a for a in plan}
FOCUS = 'bed.006'
names = {}
with open(os.path.join(DESIGN, 'final_planting_schedule.csv'), encoding='utf-8') as f:
    import csv
    for row in csv.DictReader(f):
        if (row.get('Quantity') or '').isdigit(): names[row['Plant id']] = {'common': row['Plant'], 'latin': row['Scientific name'], 'qty': int(row['Quantity'])}


def colour(pid):
    fn = (sym.get(pid) or {}).get('file')
    if not fn: return '#b9c4ae'
    m = re.search(r'<circle[^>]*fill="(#[0-9a-fA-F]{6})"', open(os.path.join(DESIGN, fn), encoding='utf-8').read())
    return m.group(1) if m else '#b9c4ae'


r2 = lambda v: round(v, 2)
species = []; idx = {}
focus_plants = []
for p in P:
    if asg_bed.get(p['a']) != FOCUS: continue
    if p['plantId'] not in idx:
        idx[p['plantId']] = len(species); n = names.get(p['plantId'], {})
        species.append({'id': p['plantId'], 'common': n.get('common'), 'latin': n.get('latin'), 'colour': colour(p['plantId']), 'r': p['r'], 'count': 0})
    species[idx[p['plantId']]]['count'] += 1
    focus_plants.append([r2(p['x']), r2(p['y']), idx[p['plantId']], list(asg).index(p['a'])])
bed_out = []
for f in beds['features']:
    pr = f['properties']; ring = f['geometry']['coordinates'][0][0]
    s = next((x for x in summary if x['bed'] == pr['bedId']), {})
    bed_out.append({'id': pr['bedId'], 'name': pr['name'], 'areaM2': r2(pr['areaM2']), 'plants': s.get('plants'), 'perM2': s.get('perM2'), 'species': s.get('species'), 'ring': [[r2(x), r2(y)] for x, y in ring]})
zone_out = []
for f in zones['features']:
    if f['properties']['bedId'] != FOCUS or f['properties']['areaM2'] < 1: continue
    polys = f['geometry']['coordinates'] if f['geometry']['type'] == 'MultiPolygon' else [f['geometry']['coordinates']]
    zone_out.append({'label': f['properties']['label'], 'areaM2': r2(f['properties']['areaM2']), 'rings': [[[r2(x), r2(y)] for x, y in poly[0]] for poly in polys]})
placements = [{'id': a['id'], 'mix': a['mixName'], 'target': a['targetLabel'], 'n': a['n']} for a in plan if a['bed'] == FOCUS]
mainmall = {'format': 'pi-narrative/mainmall', 'source': 'PI_Demo_Studio/Phase04_Live_Design/data (checkpoint p04_final_main_mall, 2026-12-09), product commit d6b453f, AI off, deterministic engine',
            'totals': {'plants': len(P), 'beds': len(bed_out), 'species': len({p['plantId'] for p in P}), 'placements': len(plan), 'areaM2': r2(sum(b['areaM2'] for b in bed_out)), 'fitUnknown': sum(1 for p in P if p.get('fit') == 'unknown')},
            'beds': bed_out, 'focus': {'bed': FOCUS, 'species': species, 'plants': focus_plants, 'zones': zone_out, 'placements': placements}}
with open(os.path.join(OUT, 'mainmall.json'), 'w', encoding='utf-8') as f: json.dump(mainmall, f, ensure_ascii=False, separators=(',', ':'))
print('mainmall.json', mainmall['totals'], 'focus plants', len(focus_plants), [(s['common'], s['count'], s['colour']) for s in species])
