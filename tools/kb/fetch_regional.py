#!/usr/bin/env python3
"""Knowledge Base Expansion · step 2c: regional records for Metro Vancouver.

  City of Vancouver public trees   planted trees per genus + species in the City's street-tree inventory
                                   (Open Government Licence – Vancouver; opendata.vancouver.ca, dataset public-trees)
  GBIF occurrences                 occurrence records of each resolved species inside a box around Metro Vancouver
                                   (49.00–49.45 N, 123.30–122.40 W); counts only (GBIF.org, CC BY 4.0 for the index;
                                   the records keep their own licences). Presence, never suitability: wild and naturalised
                                   records, cultivated plants are mostly not recorded.
  GBIF distributions (WCVP)        native range as the World Checklist of Vascular Plants gives it through GBIF (CC BY 4.0)

  python3 -I tools/kb/fetch_regional.py     # writes tools/.cache/kb/regional.json
"""
import json, sys, urllib.parse
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from kbcommon import SRC, CACHE, get

BOX = 'POLYGON((-123.30 49.00,-122.40 49.00,-122.40 49.45,-123.30 49.45,-123.30 49.00))'


def cov():
    out = {}
    for off in range(0, 2000, 100):
        d = get('https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/public-trees/records?' + urllib.parse.urlencode({'select': 'genus_name,species_name,count(*) as n', 'group_by': 'genus_name,species_name', 'order_by': 'n desc', 'limit': 100, 'offset': off}))
        rs = (d or {}).get('results') or []
        for r in rs: out[f"{r['genus_name']} {r['species_name']}".lower().replace(' x ', ' × ').strip()] = r['n']
        if len(rs) < 100: break
    return out


def main():
    T = json.loads((SRC / 'kb_taxa.json').read_text())['plants']
    out = {'cov': cov(), 'gbif': {}, 'wcvp': {}}
    for x in T:
        if not x.get('resolved') or x.get('cultivar'): continue
        g = x['gbif']; key = (g.get('accepted') or {}).get('key') or g.get('usageKey')
        d = get('https://api.gbif.org/v1/occurrence/search?' + urllib.parse.urlencode({'limit': 0, 'taxonKey': key, 'geometry': BOX, 'hasGeospatialIssue': 'false'}), min_gap=0.15)
        out['gbif'][x['plantId']] = {'taxonKey': key, 'count': (d or {}).get('count')}
        ds = get(f'https://api.gbif.org/v1/species/{key}/distributions?limit=300', min_gap=0.15)
        w = [r for r in (ds or {}).get('results', []) if 'WCVP' in (r.get('source') or '')]
        out['wcvp'][x['plantId']] = [{'locality': r.get('locality'), 'locationId': r.get('locationId'), 'establishmentMeans': r.get('establishmentMeans'), 'status': r.get('status')} for r in w]
    (CACHE / 'regional.json').write_text(json.dumps(out, ensure_ascii=False))
    print('cov species', len(out['cov']), 'gbif counted', sum(1 for v in out['gbif'].values() if v['count']), 'wcvp', sum(1 for v in out['wcvp'].values() if v), file=sys.stderr)


if __name__ == '__main__':
    main()
