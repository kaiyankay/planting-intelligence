#!/usr/bin/env python3
"""Knowledge Base Expansion · step 1: who is each plant? Taxonomy matching for the seed plants and the listed additions.

For every plant the seed holds (and every name in data/knowledge/src/kb_additions.json) the botanical name is parsed and
matched against two open name authorities:
  GBIF Backbone Taxonomy   accepted name, synonym status, family (CC BY 4.0; GBIF Secretariat)
  VASCAN                   accepted name in Canada, provincial distribution (BC native / introduced), English names (CC0)
A plant whose own record names only a genus or an unresolved label (Calamagrostis spp., 'cat grass', 'unidentified shrub')
is NOT matched: no species is chosen for it. A cultivar is matched through its species; the cultivar epithet is kept apart.
Only an EXACT (or exact-after-synonymy) match at the plant's own rank is accepted; fuzzy and higher-rank matches are listed
for review and give the plant no identity.

  python3 -I tools/kb/taxa.py        # writes data/knowledge/src/kb_taxa.json (re-run is offline once the cache is filled)
"""
import json, re, sys, urllib.parse
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from kbcommon import ROOT, SRC, get, seed, parse_name, slug

OUT = SRC / 'kb_taxa.json'
# Names the record spells differently from the authority. Each line says why; nothing else is renamed.
ORTHOGRAPHY = {
    'Andropogon gerardii': ('Andropogon gerardi', "GBIF Backbone spells the epithet 'gerardi' (Vitman's original spelling); 'gerardii' is the common horticultural spelling"),
    'Aster subspicata': ('Aster subspicatus', "Aster is masculine: the epithet is 'subspicatus' (now Symphyotrichum subspicatum)"),
    'Limonium latifolium': ('Limonium platyphyllum', "L. latifolium (Sm.) Kuntze is a later homonym; the plant sold under it is L. platyphyllum Lincz."),
    'Viburnum davidii': ('Viburnum davidi', "GBIF Backbone keeps Franchet's original spelling 'davidi'"),
    'Pennisetum alopecuroides': ('Cenchrus purpurascens', 'Pennisetum alopecuroides (L.) Spreng. is treated as Cenchrus purpurascens Thunb. by the GBIF Backbone'),
}


def gbif_match(name, rank=None):
    q = {'name': name, 'kingdom': 'Plantae', 'verbose': 'false'}
    if rank: q['rank'] = rank
    m = get('https://api.gbif.org/v1/species/match?' + urllib.parse.urlencode(q))
    if not m or m.get('matchType') in (None, 'NONE'): return None
    out = {k: m.get(k) for k in ('usageKey', 'acceptedUsageKey', 'scientificName', 'canonicalName', 'rank', 'status', 'confidence', 'matchType', 'family', 'genus', 'species')}
    if m.get('status') == 'SYNONYM' and m.get('acceptedUsageKey'):
        a = get(f"https://api.gbif.org/v1/species/{m['acceptedUsageKey']}")
        if a: out['accepted'] = {'key': a.get('key'), 'scientificName': a.get('scientificName'), 'canonicalName': a.get('canonicalName'), 'rank': a.get('rank'), 'family': a.get('family')}
    return out


def vascan(name):
    d = get('https://data.canadensys.net/vascan/api/0.1/search.json?q=' + urllib.parse.quote(name))
    if not d or not d.get('results'): return None
    ms = d['results'][0].get('matches') or []
    best = None
    for m in ms:
        if (m.get('canonicalName') or '').lower() == name.lower(): best = m; break
    if not best: return None
    ta = (best.get('taxonomicAssertions') or [{}])[0]
    bc = [x for x in best.get('distribution') or [] if x.get('locality') == 'BC']
    acc_id = ta.get('acceptedNameUsageID')
    out = {'taxonID': best.get('taxonID'), 'scientificName': best.get('scientificName'), 'status': ta.get('taxonomicStatus'), 'accepted': ta.get('acceptedNameUsage'), 'acceptedID': acc_id,
           'bc': bc[0] if bc else None, 'url': f"https://data.canadensys.net/vascan/taxon/{best.get('taxonID')}",
           'english': [v['vernacularName'] for v in best.get('vernacularNames') or [] if v.get('language') == 'en'][:6]}
    if ta.get('taxonomicStatus') == 'synonym' and acc_id and not bc:
        # the province list sits on the accepted taxon
        d2 = get(f'https://data.canadensys.net/vascan/api/0.1/search.json?q=' + urllib.parse.quote(re.sub(r'\s+[A-Z(].*$', '', ta.get('acceptedNameUsage') or '')))
        for m in (d2 or {}).get('results', [{}])[0].get('matches', []) if d2 else []:
            if m.get('taxonID') == acc_id:
                b2 = [x for x in m.get('distribution') or [] if x.get('locality') == 'BC']; out['bc'] = b2[0] if b2 else None
                out['english'] = out['english'] or [v['vernacularName'] for v in m.get('vernacularNames') or [] if v.get('language') == 'en'][:6]
    return out


def resolve(entry):
    p = parse_name(entry['sci'])
    if not p: return {**entry, 'resolved': False, 'why': 'no species-rank botanical name in the record (genus only or an unresolved label)'}
    name = p['full'] if p['infra'] else p['binomial']
    fix = ORTHOGRAPHY.get(name)
    if fix: name = fix[0]
    g = gbif_match(name.replace('× ', '×'), 'SUBSPECIES' if p['rank'] == 'subsp.' else 'VARIETY' if p['rank'] == 'var.' else 'SPECIES') or gbif_match(name)
    ok = bool(g) and g['matchType'] == 'EXACT' and (g.get('rank') or '').upper() in ('SPECIES', 'SUBSPECIES', 'VARIETY', 'FORM')
    acc = (g.get('accepted') or {}) if g else {}
    accepted = acc.get('canonicalName') if g and g.get('status') == 'SYNONYM' else (g or {}).get('canonicalName')
    v = vascan(name.replace('× ', '×')) or (vascan(accepted) if accepted and accepted != name else None)
    return {**entry, 'parsed': p, 'query': name, 'orthography': fix[1] if fix else None, 'resolved': ok, 'why': None if ok else ('no exact GBIF match at species rank' if g else 'GBIF found no match'),
            'gbif': g, 'acceptedName': accepted if ok else None, 'family': (acc.get('family') or (g or {}).get('family')) if ok else None, 'vascan': v}


def main():
    S = seed(); items = []
    for p in S['plants']:
        sci = p.get('scientificName') or (p['name'] if p.get('taxonRank') == 'unreviewed' else None)
        if p.get('taxonRank') == 'genus_or_unresolved' or (sci or '').lower().startswith('unidentified'): sci = None
        items.append({'plantId': p['id'], 'sci': sci, 'cultivar': p.get('cultivar') if p.get('cultivar') not in (None, '(unrecorded)', 'spec.', 'mixed') else None, 'rank': p.get('taxonRank'), 'origin': 'seed'})
    A = json.loads((SRC / 'kb_additions.json').read_text())
    for n in A['plants']: items.append({'plantId': 'kb:' + slug(n), 'sci': n, 'cultivar': None, 'rank': 'species', 'origin': 'addition'})
    out = []
    for i, e in enumerate(items):
        r = resolve(e); out.append(r)
        if i % 25 == 0: print(i, e['plantId'], r.get('resolved'), r.get('acceptedName'), file=sys.stderr)
    doc = {'format': 'planting-intelligence/kb-taxa', 'version': '1.0.0', 'note': 'Taxonomy matching of the knowledge base plants (tools/kb/taxa.py). GBIF Backbone Taxonomy (CC BY 4.0, GBIF Secretariat, https://doi.org/10.15468/39omei) and VASCAN, Database of Vascular Plants of Canada (CC0, Brouillet et al., https://data.canadensys.net/vascan). An unresolved plant gets no identity and no species attributes.', 'plants': out}
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')
    from collections import Counter
    print(Counter((x['origin'], x['resolved']) for x in out), file=sys.stderr)
    print('synonyms:', [(x['plantId'], x['query'], x['acceptedName']) for x in out if x.get('gbif') and x['gbif'].get('status') == 'SYNONYM'], file=sys.stderr)
    print('unresolved with name:', [(x['plantId'], x['sci'], x['why'], (x.get('gbif') or {}).get('matchType')) for x in out if not x['resolved'] and x.get('sci')], file=sys.stderr)


if __name__ == '__main__':
    main()
