"""Common names and plant photo references (overnight 2026-12-07) -> data/knowledge/names_photos.layer.json

    python3 -I tools/kb/build_names_photos.py            # reads the knowledge files, asks Wikidata and Wikimedia Commons once

What it records, and from where
  - Common names: Wikidata (CC0), property P1843 "taxon common name", English only, read for the item whose P225 "taxon name"
    is EXACTLY the plant's accepted binomial. A plant that already has a common name keeps it (nothing is overwritten); a
    cultivar gets the common name of its species, marked as species level, with its own cultivar name kept as the name.
    Genus-only names (Achillea 'Moonshine', Allium 'Big Beauty', unresolved records) get nothing: a genus word would pass for a
    species. Nothing is invented: no hit, no name.
  - Photos: Wikidata P18 (the item's image) of the same exact taxon item, with the file's author, licence and licence URL read
    from Wikimedia Commons (extmetadata). Only open licences (CC0, public domain, CC BY, CC BY-SA) are kept. Stored as LINKS
    (file page + Commons thumbnail URL); no image is copied into the repository. A cultivar gets its species' photo marked
    level "species": it is never labelled as the cultivar.
The requests are a handful of batched API calls with a generic client name; no personal data is sent.
"""
import json, os, re, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
K = os.path.join(ROOT, 'data', 'knowledge')
FILES = ['seed.json', 'usda_characteristics.layer.json', 'core_plant_traits.layer.json', 'horticultural_research.layer.json']
UA = 'PlantingIntelligenceKB/1.0 (research prototype; batched taxon lookup)'
ACCESSED = time.strftime('%Y-%m-%d')
OPEN = re.compile(r'^(cc0|public domain|pd|cc by(-sa)? [0-9.]+( [a-z]+)?|cc by(-sa)?)$', re.I)


def get(url, data=None):
    req = urllib.request.Request(url, data=data, headers={'User-Agent': UA, 'Accept': 'application/json'})
    for i in range(3):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode('utf-8'))
        except Exception as e:  # noqa: BLE001 - a retry, then the error
            if i == 2: raise
            time.sleep(70 if getattr(e, 'code', None) == 429 else 3 + 3 * i)      # the query service asks for one request a minute


def plants():
    P = {}
    for f in FILES:
        for p in json.load(open(os.path.join(K, f))).get('plants', []):
            q = P.setdefault(p['id'], {'id': p['id'], 'cn': []})
            for c in p.get('commonNames') or []:
                if c not in q['cn']: q['cn'].append(c)
            for k in ('taxonRank', 'scientificName', 'cultivar', 'name', 'status', 'profile', 'cultivarOf'):
                if p.get(k) is not None and q.get(k) is None: q[k] = p[k]
    return P


def binomial(q):
    """the accepted species name a record stands for, or None (genus only, unresolved)"""
    if q.get('taxonRank') in ('genus_or_unresolved', 'unreviewed'): return None
    s = re.sub(r"\s+'.*$", '', (q.get('scientificName') or '').strip())
    s = re.sub(r'\s*\(.*\)$', '', s).replace(' x ', ' × ')
    parts = s.split()
    if len(parts) < 2 or not parts[1][0].islower() and parts[1] != '×': return None
    if parts[1] == '×': return ' '.join(parts[:3]) if len(parts) >= 3 else None
    return ' '.join(parts[:4]) if len(parts) >= 4 and parts[2] in ('subsp.', 'var.') else ' '.join(parts[:2])


def order_names(cn, taxon, sister=()):
    """Wikidata lists names in no order and mixes cases. Keep one spelling a name (the lower-case one), drop status words
    that are not names ('introduced sage'), then lead with a name that echoes the epithet (Siberian iris for Iris sibirica)
    and with a name of two or more words over a bare genus word ('Heath')."""
    seen, out = set(), []
    for c in sorted(cn, key=lambda x: (x != x.lower(),)):
        k = c.lower()
        if k in seen or re.match(r'^(introduced|native|invasive)\b', k): continue
        seen.add(k); out.append(c)
    ep = (taxon.split()[1] if len(taxon.split()) > 1 and taxon.split()[1] != '×' else '')[:3].lower()
    # a name that echoes ANOTHER species of the same genus (German iris on Iris sibirica) is that species' name: dropped
    other = [e[:4].lower() for e in sister if e[:3].lower() != ep]
    out = [c for c in out if not any(w[:4].lower() in other for w in re.findall(r'[A-Za-z]{4,}', c))] or out
    return sorted(out, key=lambda c: (not (ep and ep in c.lower()), len(c.split()) < 2))


def wikidata(names):
    out = {}
    names = sorted(set(names))
    for i in range(0, len(names), 400):
        chunk = names[i:i + 400]
        vals = ' '.join('"%s"' % n.replace('"', '') for n in chunk)
        q = ('SELECT ?item ?name ?cn ?img WHERE { VALUES ?name { %s } ?item wdt:P225 ?name . '
             'OPTIONAL { ?item wdt:P1843 ?cn . FILTER(LANG(?cn) = "en") } OPTIONAL { ?item wdt:P18 ?img } }') % vals
        r = get('https://query.wikidata.org/sparql', data=urllib.parse.urlencode({'query': q, 'format': 'json'}).encode())
        for b in r['results']['bindings']:
            n = b['name']['value']; o = out.setdefault(n, {'items': set(), 'cn': [], 'img': []})
            o['items'].add(b['item']['value'].rsplit('/', 1)[1])
            if 'cn' in b and b['cn']['value'] not in o['cn']: o['cn'].append(b['cn']['value'])
            if 'img' in b:
                f = urllib.parse.unquote(b['img']['value'].rsplit('/', 1)[1])
                if f not in o['img']: o['img'].append(f)
        time.sleep(65)
    return out


def commons(files):
    out = {}
    files = sorted(set(files))
    for i in range(0, len(files), 40):
        chunk = files[i:i + 40]
        q = {'action': 'query', 'format': 'json', 'prop': 'imageinfo', 'iiprop': 'url|extmetadata', 'iiurlwidth': '640',
             'titles': '|'.join('File:' + f for f in chunk)}
        r = get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(q))
        norm = {n['to']: n['from'] for n in r['query'].get('normalized', [])}
        for pg in r['query']['pages'].values():
            if 'imageinfo' not in pg: continue
            ii = pg['imageinfo'][0]; md = ii.get('extmetadata', {})
            val = lambda k: re.sub(r'<[^>]+>', '', (md.get(k) or {}).get('value', '') or '').strip()
            title = norm.get(pg['title'], pg['title'])
            out[title[5:]] = {'pageUrl': ii.get('descriptionurl'), 'thumbUrl': ii.get('thumburl'), 'author': val('Artist')[:160] or None,
                              'licence': val('LicenseShortName') or None, 'licenceUrl': val('LicenseUrl') or None, 'credit': val('Credit')[:160] or None}
        time.sleep(1)
    return out


def main():
    P = plants()
    want = {pid: binomial(q) for pid, q in P.items()}
    W = wikidata([b for b in want.values() if b])
    C = commons([f for o in W.values() for f in o['img'][:1]])
    layer_plants, stats = [], {'plants': len(P), 'commonBefore': sum(1 for q in P.values() if q['cn']), 'commonAdded': 0, 'commonSpeciesLevelForCultivar': 0,
                                'photoSpecies': 0, 'photoForCultivarAtSpeciesLevel': 0, 'photoSkippedLicence': 0, 'noBinomial': 0, 'noWikidataItem': 0, 'ambiguousItem': 0, 'skippedCandidate': 0}
    for pid, q in sorted(P.items()):
        b = want[pid]
        if not b: stats['noBinomial'] += 1; continue
        o = W.get(b)
        if not o: stats['noWikidataItem'] += 1; continue
        if len(o['items']) != 1: stats['ambiguousItem'] += 1; continue
        if q.get('status') == 'candidate': stats['skippedCandidate'] += 1; continue
        qid = next(iter(o['items'])); cv = q.get('taxonRank') == 'cultivar' or bool(q.get('cultivar'))
        patch = {'id': pid}
        if not q['cn'] and o['cn']:
            patch['commonNames'] = order_names(o['cn'], b, [x.split()[1] for x in W if x.split()[0] == b.split()[0] and len(x.split()) > 1 and x != b])[:4]
            patch['commonNameBasis'] = {'level': 'species', 'taxon': b, 'source': 'wikidata', 'item': qid, 'property': 'P1843', 'accessed': ACCESSED,
                                        **({'note': f"common name of the species {b}; the cultivar '{q.get('cultivar')}' has no common name of its own on record"} if cv else {})}
            stats['commonAdded'] += 1; stats['commonSpeciesLevelForCultivar'] += 1 if cv else 0
        f = o['img'][0] if o['img'] else None; m = C.get(f) if f else None
        if m and m.get('licence') and OPEN.match(m['licence'].strip()) and m.get('thumbUrl'):
            patch['references'] = [{'kind': 'photo', 'level': 'species', 'taxon': b, 'file': f, **m, 'source': 'wikimedia_commons', 'via': f'wikidata {qid} P18', 'accessed': ACCESSED,
                                    'published': 'link', **({'note': 'a photo of the species, not of this cultivar'} if cv else {})}]
            stats['photoSpecies'] += 1; stats['photoForCultivarAtSpeciesLevel'] += 1 if cv else 0
        elif m: stats['photoSkippedLicence'] += 1
        if len(patch) > 1: layer_plants.append(patch)
    stats['commonAfter'] = stats['commonBefore'] + stats['commonAdded']
    doc = {'format': 'planting-intelligence/knowledge-layer', 'version': '1.0.0', 'id': 'names-photos-2026-12-07', 'title': 'Common names and photo references (Wikidata, Wikimedia Commons)',
           'visibility': 'public', 'revision': 'names-photos-2026-12-07', 'accessed': ACCESSED,
           'licence': 'Names: Wikidata, CC0. Photos: linked, not copied; each file under its own Wikimedia Commons licence as recorded per reference (CC0, public domain, CC BY or CC BY-SA only).',
           'note': 'Built by tools/kb/build_names_photos.py. Exact taxon-name match only; a cultivar gets species-level names and photos, marked as such; genus-only records are left without. Existing common names are never overwritten.',
           'stats': stats,
           'sources': [{'id': 'wikidata', 'title': 'Wikidata', 'url': 'https://www.wikidata.org/', 'licence': 'CC0 1.0', 'type': 'database'},
                       {'id': 'wikimedia_commons', 'title': 'Wikimedia Commons', 'url': 'https://commons.wikimedia.org/', 'licence': 'per file (recorded on each reference)', 'type': 'media repository'}],
           'plants': layer_plants, 'claims': []}
    json.dump(doc, open(os.path.join(K, 'names_photos.layer.json'), 'w'), indent=1, ensure_ascii=False)
    print(json.dumps(stats, indent=1))


if __name__ == '__main__':
    main()
