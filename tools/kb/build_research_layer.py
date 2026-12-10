#!/usr/bin/env python3
"""Knowledge Base round 2 · the PUBLIC layer data/knowledge/horticultural_research.layer.json.

Input: research records checked by verify_research.py (tools/.cache/kb/research/verified.json) and the source register
tools/kb/research_sources.json (publisher, home page, terms class and the terms text found). Only records with check.status
'ok' are used, and only from a source of class OPEN or CITE-FACTS (never RESTRICTED).

One record -> one claim, in the existing knowledge-layer format, read by plantFacts() with no engine change:
  mature_height / mature_spread -> {min, max, unit 'm'} (feet and inches converted, the locator keeps the source's words)
  light                         -> exposure:full_sun | part_sun_part_shade | shade | deep_shade
  moisture                      -> water:dry | average | moist | wet
  flowering_months / _season    -> seasonal_interest {flowering_months} or {resolution 'season', flowering_seasons}
  flower_colour                 -> seasonal_interest {flower_colour}
  evergreen                     -> seasonal_interest {evergreen}
  habit                         -> habit:<word>  (creeping_mat_like -> form:creeping_mat_like)
  regional_record               -> regional_selection (a programme) or a description at the region's place
Each claim keeps: the source page, the locator, knowledgeKind (recorded_botanical, horticultural_specification,
cultivar_specific, trial_measurement, regional_observation), the conditions the source states, and the cultivar it applies
to. A cultivar record sits on the cultivar with context.cultivar set; a species record never goes onto a cultivar.

Rules
  R-1  a record is kept only if verify_research.py found its locator on the cited page and (sizes) its numbers in the locator
  R-2  the same source and attribute for one plant -> one claim (the widest range of that source's statements)
  R-3  "up to X" (no minimum) is written only where no other source of this layer gives a range for the plant: the engine
       reads a one-sided figure as X–X (facts.js range()), and must not let it narrow an agreement
  R-4  a size outside the growth form's plausible band (build_layer.BAND_H / BAND_W) is refused and listed in out/research_qc.json
  R-6  a record from a site whose terms explicitly forbid software collection (research_sources.json restricted_hosts: KPU,
       Missouri Botanical Garden, standard Shopify shop terms ...) is never a claim. Where an independent source of this layer
       states the same attribute, it is listed on that claim as crossChecks [{publisher, url, agrees}], with no text kept.
  R-5  a size stated at an age (Great Plant Picks 10-year size, a trial plant after N years, a patent plant) is a different
       measure from a mature size: it is written only where no other public source holds a mature size of that dimension
       for the plant (seed, earlier layers, core layer except Wikipedia, this layer). Otherwise it is listed in
       out/research_qc.json, so the engine's A-S1 comparison never sets a 10-year size against a mature range.

  python3 -I tools/kb/build_research_layer.py
"""
import json, re, sys
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import ROOT, CACHE, seed, sha, slug
from build_layer import BAND_H, BAND_W

OUT = ROOT / 'data/knowledge/horticultural_research.layer.json'
REG = Path(__file__).resolve().parent / 'research_sources.json'
QC = ROOT / 'tools/kb/out/research_qc.json'
LAYER_ID = 'horticultural-research-2026-12-06'
TITLE = 'Horticultural research (per-plant sources)'
TO_M = {'m': 1.0, 'cm': 0.01, 'mm': 0.001, 'ft': 0.3048, 'in': 0.0254}
LIGHT = {'full_sun': 'exposure:full_sun', 'part_shade': 'exposure:part_sun_part_shade', 'shade': 'exposure:shade', 'filtered_shade': 'exposure:filtered_shade', 'deep_shade': 'exposure:deep_shade'}
LIGHT_LABEL = {'exposure:full_sun': 'Full sun', 'exposure:part_sun_part_shade': 'Part sun/part shade', 'exposure:shade': 'Shade', 'exposure:filtered_shade': 'Filtered shade', 'exposure:deep_shade': 'Deep shade'}
WATER = {'dry', 'average', 'moist', 'wet'}
HABIT = {'upright', 'clumping', 'spreading', 'mounding', 'arching', 'vase', 'rounded', 'columnar', 'weeping', 'creeping_mat_like'}
MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split()
KIND_WORD = {'recorded_botanical': 'botanical description', 'horticultural_specification': 'horticultural specification', 'cultivar_specific': 'cultivar description',
             'trial_measurement': 'trial measurement', 'regional_observation': 'regional observation'}
PLACE = {'global': 'place:global', 'north_america': 'place:north_america', 'pnw': 'place:pnw', 'bc': 'place:bc', 'vancouver': 'place:vancouver', 'uk': 'place:uk'}


def fm(x):
    return f'{x:.2f}'.rstrip('0').rstrip('.')


def main():
    S = seed(); plants = {p['id']: p for p in S['plants']}
    core = json.loads((ROOT / 'data/knowledge/core_plant_traits.layer.json').read_text())
    for p in core['plants']: plants.setdefault(p['id'], p)
    reg = json.loads(REG.read_text())
    srcs = {s['id']: s for s in reg['sources']}
    recs = json.loads((CACHE / 'research/verified.json').read_text())
    qc, groups, refs = [], defaultdict(list), defaultdict(list)
    for r in recs:
        pid, att = r.get('plantId'), r.get('attribute')
        if (r.get('check', {}).get('status') == 'restricted_source' or any(h in ((r.get('source') or {}).get('url') or '') for h in reg['restricted_hosts'])) and pid in plants:
            # R-6 reference only: a site whose terms forbid software collection is a cross-check, never a basis (no text kept)
            cvr, ap = cultivar_of(plants[pid]), (r.get('appliesTo') or 'species').strip("'\" ")
            if bool(cvr) == (ap.lower() != 'species'): refs[(pid, ATT_KEY.get(att, att))].append(r)
            qc.append({'plantId': pid, 'attribute': att, 'source': {'url': (r.get('source') or {}).get('url')}, 'refused': 'R-6 reference only: terms forbid software collection; used as a cross-check, never a basis'}); continue
        if r.get('check', {}).get('status') != 'ok': qc.append({**r, 'refused': 'check ' + r.get('check', {}).get('status', '?')}); continue
        if pid not in plants: qc.append({**r, 'refused': 'unknown plant'}); continue
        sid = source_id(r, reg)
        if not sid: qc.append({**r, 'refused': 'publisher not in research_sources.json'}); continue
        if srcs[sid]['class'] not in ('OPEN', 'CITE-FACTS'): qc.append({**r, 'refused': 'source class ' + srcs[sid]['class']}); continue
        p = plants[pid]; cv = cultivar_of(p)
        applies = (r.get('appliesTo') or 'species').strip("'\" ")
        if cv and applies.lower() == 'species': qc.append({**r, 'refused': 'a species statement is not written onto a cultivar'}); continue
        if not cv and applies.lower() != 'species': qc.append({**r, 'refused': 'a cultivar statement is not written onto the species'}); continue
        if att in ('flowering_months', 'flowering_season', 'flower_colour') and (plants[pid].get('scientificName') or '').split(' ')[0] in GYMNOSPERMS:
            qc.append({**r, 'refused': 'a gymnosperm has cones or catkins, not flowers'}); continue
        groups[(pid, att, sid)].append(r)
    claims, used_src, n_of = [], set(), defaultdict(int)
    ranged = {(pid, att) for (pid, att, sid), rs in groups.items() if att in ('mature_height', 'mature_spread') for r in rs if isinstance((r.get('value') or {}).get('min'), (int, float))}
    # R-5: sizes held elsewhere (seed, earlier public layers, the core layer's non-Wikipedia claims, this layer's undated sizes)
    held = set()
    for doc in [S] + [json.loads((ROOT / 'data/knowledge' / f).read_text()) for f in ('usda_characteristics.layer.json', 'core_plant_traits.layer.json') if (ROOT / 'data/knowledge' / f).exists()]:
        for c in doc.get('claims', []):
            if c.get('field') in ('mature_height', 'mature_spread') and (c.get('source') or {}).get('id') != 'wikipedia' and (c.get('knowledgeKind') != 'inherited_attribute'):
                held.add((c['subject'], c['field']))
    two_sided = lambda rs: any(isinstance((r.get('value') or {}).get('min'), (int, float)) for r in rs)
    sized = {k: rs for k, rs in groups.items() if k[1] in ('mature_height', 'mature_spread')}
    ranged_undated = {(pid, att) for (pid, att, sid), rs in sized.items() if not all(aged(r) for r in rs) and two_sided(rs)}
    for (pid, att, sid), rs in sized.items():
        if not all(aged(r) for r in rs) and (two_sided(rs) or (pid, att) not in ranged_undated): held.add((pid, att))
    # R-3 then compares only with the sizes that stay: undated ranges, and dated ranges that R-5 keeps
    ranged = ranged_undated | {(pid, att) for (pid, att, sid), rs in sized.items() if all(aged(r) for r in rs) and two_sided(rs) and (pid, att) not in held}
    for (pid, att, sid), rs in sorted(groups.items()):
        p = plants[pid]; cv = cultivar_of(p); form = p.get('growthForm')
        if att in ('mature_height', 'mature_spread') and all(aged(r) for r in rs) and (pid, att) in held:
            for r in rs: qc.append({**r, 'refused': 'R-5 a size at a stated age (10-year, trial or patent plants) beside a mature size of another source'})
            continue
        r0 = rs[0]; src = srcs[sid]
        kind = r0.get('kind') if r0.get('kind') in KIND_WORD else 'horticultural_specification'
        place = PLACE.get(r0.get('place'), 'place:global')
        if place in ('place:pnw', 'place:bc', 'place:vancouver') and not src.get('regional'):
            place = 'place:north_america' if src.get('country') in ('US', 'CA') else 'place:global'
        cond = '; '.join(sorted({(x.get('conditions') or '').strip() for x in rs if (x.get('conditions') or '').strip()}))
        value, label = None, ''
        if att in ('mature_height', 'mature_spread'):
            lo = [x['value']['min'] * TO_M[x['value']['unit']] for x in rs if isinstance(x['value'].get('min'), (int, float))]
            hi = [x['value']['max'] * TO_M[x['value']['unit']] for x in rs if isinstance(x['value'].get('max'), (int, float))]
            if not hi: qc.append({**r0, 'refused': 'no maximum'}); continue
            if not lo and (pid, att) in ranged: qc.append({**r0, 'refused': 'R-3 one-sided figure where another source of this layer gives a range'}); continue
            mn, mx = (round(min(lo), 3) if lo else None), round(max(hi), 3)
            band = (BAND_H if att == 'mature_height' else BAND_W).get(form)
            if band and mx > band: qc.append({**r0, 'refused': f'R-4 outside the {form} band ({band} m)'}); continue
            if mx < (0.03 if att == 'mature_height' else 0.05): qc.append({**r0, 'refused': 'R-4 below the size floor'}); continue
            value = {'kind': 'quantitative', 'data': {'min': mn, 'max': mx, 'unit': 'm', 'raw': ' | '.join(x['raw'] for x in rs), 'measure': KIND_WORD[kind] + (' (stated maximum)' if mn is None else '')}}
            label = (f'up to {fm(mx)} m' if mn is None else f'{fm(mn)} m' if mn == mx else f'{fm(mn)}–{fm(mx)} m')
            field = att
        elif att == 'light':
            v = sorted({LIGHT[x] for x in rs for x in (x['value'] or []) if x in LIGHT}, key=list(LIGHT.values()).index)
            if not v: qc.append({**r0, 'refused': 'no light class'}); continue
            value = {'kind': 'categorical', 'data': v, 'value_label': [LIGHT_LABEL[x] for x in v]}; label = ', '.join(LIGHT_LABEL[x].lower() for x in v); field = 'exposure'
        elif att == 'moisture':
            v = [w for w in ('dry', 'average', 'moist', 'wet') if any(w in (x['value'] or []) for x in rs)]
            if not v: qc.append({**r0, 'refused': 'no moisture class'}); continue
            value = {'kind': 'categorical', 'data': ['water:' + w for w in v], 'value_label': v}; label = ', '.join(v) + ' soil'; field = 'water_drainage'
        elif att == 'flowering_months':
            v = sorted({int(m) for x in rs for m in (x['value'] or []) if str(m).isdigit() and 1 <= int(m) <= 12})
            if not v: qc.append({**r0, 'refused': 'no month'}); continue
            value = {'kind': 'qualitative', 'data': {'resolution': 'month', 'flowering_months': v}}; label = 'flowers ' + ', '.join(MONTHS[m - 1].title() for m in v); field = 'seasonal_interest'
        elif att == 'flowering_season':
            v = sorted({str(s).lower().replace('autumn', 'fall') for x in rs for s in (x['value'] or [])} & {'spring', 'summer', 'fall', 'winter'})
            if not v: qc.append({**r0, 'refused': 'no season'}); continue
            value = {'kind': 'qualitative', 'data': {'resolution': 'season', 'flowering_seasons': v}}; label = 'flowers in ' + ', '.join(v); field = 'seasonal_interest'
        elif att == 'flower_colour':
            v = sorted({str(c).lower().strip() for x in rs for c in (x['value'] or []) if str(c).strip()})
            if not v: continue
            value = {'kind': 'qualitative', 'data': {'flower_colour': v}}; label = 'flower colour ' + ', '.join(v); field = 'seasonal_interest'
        elif att == 'evergreen':
            vals = {x['value'] for x in rs if isinstance(x['value'], bool)}
            if len(vals) != 1: continue
            value = {'kind': 'qualitative', 'data': {'evergreen': vals.pop()}}; label = 'evergreen' if value['data']['evergreen'] else 'deciduous'; field = 'seasonal_interest'
        elif att == 'habit':
            v = sorted({h for x in rs for h in (x['value'] or []) if h in HABIT})
            if not v: qc.append({**r0, 'refused': 'no habit word'}); continue
            if v == ['creeping_mat_like']: value = {'kind': 'categorical', 'data': ['form:creeping_mat_like'], 'value_label': ['creeping, mat-like']}; field = 'form'
            else: value = {'kind': 'categorical', 'data': ['habit:' + h for h in v if h != 'creeping_mat_like'], 'value_label': [h for h in v if h != 'creeping_mat_like']}; field = 'habit'
            label = 'habit ' + ', '.join(v)
        elif att == 'regional_record':
            v = r0.get('value') or {}
            if src.get('regional') is not True: qc.append({**r0, 'refused': 'a regional record needs a source that speaks for the region'}); continue
            if v.get('kind') == 'regional_selection' and v.get('programme'):
                value = {'kind': 'categorical', 'data': {'programme': v['programme'], 'list': v.get('list')}}; field = 'regional_selection'
            else:
                value = {'kind': 'qualitative', 'data': {'note': (v.get('text') or '')[:200], 'kind': v.get('kind')}}; field = 'regional_description'
            label = 'regional record: ' + (v.get('programme') or v.get('kind') or 'description')
            if place not in ('place:pnw', 'place:bc', 'place:vancouver'): place = 'place:pnw'
        else:
            qc.append({**r0, 'refused': 'unknown attribute'}); continue
        n_of[(pid, field)] += 1
        who = p.get('scientificName') or p.get('name')
        statement = f"{src['title']}: {who}{(' ' + repr(cv)) if cv else ''} — {label}" + (f" ({cond})" if cond else '') + '.'
        claims.append({'id': f'{pid}:{field}:res{n_of[(pid, field)]:02d}', 'subject': pid, 'subjects': [pid], 'objects': [], 'field': field, 'value': value, 'statement': statement, 'place': place,
                       'context': {'text': f"{KIND_WORD[kind]} from {src['title']}" + (f"; {cond}" if cond else '') + ('; ' + r0['placeWhy'] if r0.get('placeWhy') and place != 'place:global' else ''), 'time': [], 'conditions': [cond] if cond else [], 'cultivar': cv or None, 'scope': 'cultivar' if cv else 'source'},
                       'source': {'id': sid, 'type': src['type'], 'url': r0['source']['url'], 'accessed': fetched_on(r0['source']['url']), 'also': sorted({x['source']['url'] for x in rs[1:]} - {r0['source']['url']}), 'locator': [x['raw'] for x in rs][:3], 'checked': r0['check']['how']},
                       'evidenceStatus': 'unverified', 'active': True, 'knowledgeKind': kind, 'confidence': 0.7 if kind in ('trial_measurement', 'recorded_botanical') else 0.65, 'origin': 'layer', 'layer': TITLE, 'basis': 'recorded'})
        claims[-1]['_att'] = ATT_KEY.get(att, att)
        used_src.add(sid)
    # R-6: cross-checks from reference-only sites on claims that rest on an independent source
    crossed = set()
    for c in claims:
        rs = refs.get((c['subject'], c.pop('_att')), [])
        if not rs: continue
        c['crossChecks'] = [{'publisher': re.sub(r'^www\.', '', re.match(r'https?://([^/]+)', r['source']['url']).group(1)), 'url': r['source']['url'], 'agrees': agrees(c, r), 'note': 'reference only (terms forbid software collection): read once by a research agent, not re-fetched by script, no text kept'} for r in rs]
        crossed.add((c['subject'], ATT_KEY.get(rs[0].get('attribute'), rs[0].get('attribute'))))
    n_ref_only = sum(1 for k in refs if k not in crossed)
    sources = [{k: srcs[s][k] for k in ('id', 'title', 'url', 'type', 'licence') if k in srcs[s]} for s in sorted(used_src)]
    body = {'sources': sources, 'claims': claims}
    layer = {'format': 'planting-intelligence/knowledge-layer', 'version': '1.0.0', 'id': LAYER_ID, 'title': TITLE, 'visibility': 'public', 'revision': 'res-' + sha(body), 'accessed': '2026-12-06',
             'licence': 'Facts researched plant by plant from horticultural, botanical, government, trial and nursery sources and written in this project\'s own structure. Each claim names its source page and keeps a short locator so a reader can check it; no descriptive text, image or data structure of a source is reproduced. Sources whose terms forbid incorporating their data (KPU Plant Database) are never a basis. Terms of each source: docs/knowledge-base/SOURCES.md.',
             'note': 'Built by tools/kb/build_research_layer.py from records checked by tools/kb/verify_research.py against the cited pages (protocol: tools/kb/RESEARCH_PROTOCOL.md).',
             'predicates': {}, 'sources': sources, 'plants': [], 'claims': claims}
    OUT.write_text(json.dumps(layer, ensure_ascii=False, indent=0) + '\n')
    QC.parent.mkdir(exist_ok=True); QC.write_text(json.dumps([{**{k: v for k, v in q.items() if not k.startswith('_')}, 'source': {**(q.get('source') or {}), 'accessed': fetched_on((q.get('source') or {}).get('url'))}} for q in qc], ensure_ascii=False, indent=0))
    L = json.loads((ROOT / 'data/knowledge/layers.json').read_text())
    entry = {'id': LAYER_ID, 'path': OUT.name, 'optional': True, 'visibility': 'public', 'why': 'Knowledge Base round 2, 2026-12-06: mature size, light, moisture, flowering, colour and habit researched plant by plant (extension services, botanic gardens, trial reports, breeders and nurseries, government publications), each claim with its source page and a locator checked against that page; rebuilt by tools/kb/build_research_layer.py'}
    L['layers'] = [l for l in L['layers'] if not l['id'].startswith('horticultural-research-')]
    at = next((i + 1 for i, l in enumerate(L['layers']) if l['id'].startswith('core-plant-traits')), 1)
    L['layers'].insert(at, entry)
    (ROOT / 'data/knowledge/layers.json').write_text(json.dumps(L, indent=1, ensure_ascii=False) + '\n')
    from collections import Counter
    print('cross-checked claims', sum(1 for c in claims if c.get('crossChecks')), 'reference-only attributes without an independent source', n_ref_only, file=sys.stderr)
    print('claims', len(claims), 'plants', len({c['subject'] for c in claims}), 'sources', len(sources), 'refused', len(qc), dict(Counter(c['field'] for c in claims)), file=sys.stderr)


GYMNOSPERMS = {'Taxus', 'Ginkgo', 'Metasequoia', 'Pinus', 'Thuja', 'Tsuga', 'Pseudotsuga', 'Abies', 'Picea', 'Juniperus', 'Sequoia', 'Sequoiadendron', 'Chamaecyparis', 'Cupressus', 'Larix', 'Taxodium', 'Cedrus', 'Calocedrus'}
ATT_KEY = {'flowering_season': 'flowering_months'}


def agrees(c, r):
    """Does a reference record agree with the claim? Sizes: ranges meet within 25 % (rule A-S1); sets: share a value."""
    d, v = c['value']['data'], r.get('value')
    try:
        if c['field'] in ('mature_height', 'mature_spread'):
            k = TO_M[v['unit']]; lo2, hi2 = (v['min'] if isinstance(v.get('min'), (int, float)) else v['max']) * k, v['max'] * k
            lo1, hi1 = (d['min'] if d['min'] is not None else d['max']), d['max']
            lo, hi = max(lo1, lo2), min(hi1, hi2)
            return lo <= hi or (lo - hi) / lo <= 0.25
        if c['field'] == 'exposure': return bool(set(d) & {LIGHT[x] for x in v if x in LIGHT})
        if c['field'] == 'water_drainage': return bool(set(d) & {'water:' + x for x in v})
        if c['field'] in ('habit', 'form'): return bool({x.split(':')[1] for x in d} & set(v))
        if 'flowering_months' in d: return bool(set(d['flowering_months']) & {int(m) for m in v if str(m).isdigit()}) if r.get('attribute') == 'flowering_months' else None
        if 'flowering_seasons' in d: return bool(set(d['flowering_seasons']) & {str(x).lower().replace('autumn', 'fall') for x in v}) if r.get('attribute') == 'flowering_season' else None
        if 'flower_colour' in d: return bool({w for x in d['flower_colour'] for w in x.split()} & {w for x in v for w in str(x).lower().split()})
        if 'evergreen' in d: return d['evergreen'] == v
    except Exception:
        return None
    return None


def fetched_on(url):
    """the date the page was read, from the research page cache (the agent's own 'accessed' field is not trusted)"""
    import hashlib
    m = CACHE / 'research' / 'pages' / (hashlib.sha1((url or '').encode()).hexdigest()[:16] + '.json')
    try: return json.loads(m.read_text()).get('fetched') or '2026-12-06'
    except (OSError, ValueError): return '2026-12-06'


def aged(r):
    """A size stated at an age: Great Plant Picks' 10-year sizes, trial plants measured after N years, patent plants."""
    t = ' '.join([r.get('conditions') or '', r.get('raw') or ''])
    return (r.get('reader') == 'read_gpp.py' or r.get('kind') == 'trial_measurement' or 'patents.google.com' in ((r.get('source') or {}).get('url') or '')
            or bool(re.search(r'\b(\d+|one|two|three|four|five|six|seven|eight|ten)[- ](year|yr)', t, re.I)))


def cultivar_of(p):
    """The plant's cultivar: its own field, or (seed entities kept at species rank by P-1, such as
    "Hylotelephium 'Herbstfreude' (Autumn Joy)") the quoted cultivar name inside its scientific name."""
    if p.get('cultivar'): return p['cultivar']
    m = re.search(r"'([^']+)'", p.get('scientificName') or p.get('name') or '')
    return m.group(1) if m else None


def source_id(r, reg):
    url = (r.get('source') or {}).get('url') or ''
    for s in reg['sources']:
        if any(h in url for h in s.get('hosts', [])): return s['id']
    if 'fs.usda.gov' in url or 'fs.fed.us' in url: return 'usfs_feis' if '/feis' in url else None
    return None


if __name__ == '__main__':
    main()
