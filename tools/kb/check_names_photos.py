"""Structural check of the names-and-photos layer (completion rerun, D04). Reads files only: no network, writes nothing
unless --report PATH is given (a Markdown summary).

    python3 -I tools/kb/check_names_photos.py [--report docs/completion/NAMES_PHOTOS_CHECK.md]

It checks, for every record of data/knowledge/names_photos.layer.json:
  - the plant exists among the records the knowledge files hold (seed + the three public layers): no plant is invented;
  - the layer carries only annotation fields (commonNames, commonNameBasis, references), so it changes no fact a design
    was checked against (the store leaves such a layer out of the knowledge revision);
  - a common name added here has a basis: its source, the Wikidata item, the property, the level and the date; a cultivar's
    name is marked as the species' name;
  - a photo reference has its file, its Commons page, a thumbnail on upload.wikimedia.org / thumb.wikimedia.org, an author,
    an open licence (CC0, public domain, CC BY, CC BY-SA) with its licence URL, and is published as a LINK; it is matched
    at species level to the record's own species, and a cultivar's photo is never labelled as the cultivar;
  - no plant already named in the knowledge files has its name replaced.
It does NOT look at the pictures: a file being the right plant is the Commons/Wikidata statement it was read from.
It then lists what is still missing, by reason.
"""
import json, os, re, sys, collections
from urllib.parse import urlparse

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from build_names_photos import plants, binomial, OPEN, K  # noqa: E402  the same reading of the records the builder used

ANNOTATION = {'id', 'commonNames', 'commonNameBasis', 'references'}
REF_FIELDS = ['kind', 'level', 'taxon', 'file', 'pageUrl', 'thumbUrl', 'author', 'licence', 'licenceUrl', 'source', 'via', 'accessed', 'published']


def main(argv):
    L = json.load(open(os.path.join(K, 'names_photos.layer.json')))
    P = plants()
    errors, warn, held = [], [], []
    seen = set()
    for r in L['plants']:
        pid = r['id']
        if pid in seen: errors.append(f'{pid}: twice in the layer')
        seen.add(pid)
        q = P.get(pid)
        if not q: errors.append(f'{pid}: not a plant of the knowledge files'); continue
        extra = set(r) - ANNOTATION
        if extra: errors.append(f'{pid}: non-annotation fields {sorted(extra)}')
        cv = q.get('taxonRank') == 'cultivar' or bool(q.get('cultivar'))
        b = binomial(q)
        if 'commonNames' in r:
            if q['cn']: errors.append(f'{pid}: replaces a name already on record ({q["cn"][0]})')
            B = r.get('commonNameBasis') or {}
            for k in ('level', 'taxon', 'source', 'item', 'property', 'accessed'):
                if not B.get(k): errors.append(f'{pid}: common name without basis.{k}')
            if B.get('taxon') != b: errors.append(f'{pid}: name taken from {B.get("taxon")}, record is {b}')
            if cv and B.get('level') != 'species': errors.append(f'{pid}: a cultivar name not marked species level')
            if cv and not B.get('note'): warn.append(f'{pid}: cultivar name basis has no note')
            if not all(isinstance(c, str) and c.strip() for c in r['commonNames']): errors.append(f'{pid}: empty common name')
        for i, x in enumerate(r.get('references', [])):
            tag = f'{pid} ref {i}'
            pd = bool(re.match(r'^(public domain|pd|cc0)$', (x.get('licence') or '').strip(), re.I))
            for k in REF_FIELDS:
                if k == 'licenceUrl' and pd: continue
                if k == 'author' and not x.get(k):
                    if pd: continue
                    held.append((pid, x.get('licence'))); continue          # the reader does not show it (src/mix/plantref.js)
                if not x.get(k): errors.append(f'{tag}: no {k}')
            if x.get('level') != 'species': errors.append(f'{tag}: level {x.get("level")}')
            if x.get('taxon') != b: errors.append(f'{tag}: photo of {x.get("taxon")}, record is {b}')
            if not OPEN.match((x.get('licence') or '').strip()): errors.append(f'{tag}: licence not open: {x.get("licence")}')
            if x.get('published') != 'link': errors.append(f'{tag}: published as {x.get("published")}, not a link')
            if urlparse(x.get('pageUrl') or '').netloc != 'commons.wikimedia.org': errors.append(f'{tag}: page not on Commons')
            if urlparse(x.get('thumbUrl') or '').netloc not in ('upload.wikimedia.org', 'thumb.wikimedia.org'): errors.append(f'{tag}: thumbnail host {urlparse(x.get("thumbUrl") or "").netloc}')
            if not (x.get('licenceUrl') or '').startswith(('http://', 'https://')) and not re.match(r'^(public domain|pd)$', x.get('licence', ''), re.I): errors.append(f'{tag}: licence URL missing')
            if cv and not x.get('note'): warn.append(f'{tag}: cultivar photo without the "species, not this cultivar" note')

    # coverage, before / after, and what is still missing, by reason
    by = {r['id']: r for r in L['plants']}
    cov = collections.Counter(); missing = collections.defaultdict(list)
    for pid, q in sorted(P.items()):
        r = by.get(pid, {}); cv = q.get('taxonRank') == 'cultivar' or bool(q.get('cultivar')); b = binomial(q)
        has_cn = bool(q['cn']) or bool(r.get('commonNames')); has_ph = bool(r.get('references')) and pid not in {h[0] for h in held}
        cov['plants'] += 1; cov['commonBefore'] += bool(q['cn']); cov['commonAdded'] += bool(r.get('commonNames')); cov['commonAfter'] += has_cn
        cov['photo'] += has_ph; cov['photoSpeciesForCultivar'] += has_ph and cv; cov['photoSpeciesOwn'] += has_ph and not cv
        if has_cn and has_ph: continue
        why = ('not looked up: genus only, unresolved or unreviewed record' if not b else
               'candidate record, not looked up' if q.get('status') == 'candidate' else
               'no exact-name Wikidata item, or the item had no English name and no open image' if pid not in by else
               'item has no English common name / no open-licence image' if not r else
               'item has no English common name' if not has_cn else
               'photo held: attribution licence, no author stated on Commons' if r.get('references') else 'no image with an open licence on the item')
        missing[why].append((pid, q.get('name') or q.get('scientificName') or pid, not has_cn, not has_ph))

    out = [f'plants in the knowledge files: {cov["plants"]}', f'layer records: {len(L["plants"])} · errors {len(errors)} · warnings {len(warn)} · held {len(held)}']
    for e in errors[:40]: out.append('ERROR ' + e)
    for w in warn[:20]: out.append('warn  ' + w)
    print('\n'.join(out)); print(dict(cov)); print({k: len(v) for k, v in missing.items()})
    if '--report' in argv:
        path = argv[argv.index('--report') + 1]
        md = ['# Names and photos · structural check (D04)', '',
              f'Generated by `python3 -I tools/kb/check_names_photos.py --report {path}` from `data/knowledge/names_photos.layer.json` (revision {L.get("revision")}, accessed {L.get("accessed")}). Files only: no network, no picture was opened by this check.', '',
              '| | count |', '|---|---|',
              f'| plants in the knowledge files | {cov["plants"]} |', f'| with a common name before the layer | {cov["commonBefore"]} |',
              f'| common names added (Wikidata CC0, exact taxon) | {cov["commonAdded"]} |', f'| with a common name now | {cov["commonAfter"]} |',
              f'| still without a common name | {cov["plants"] - cov["commonAfter"]} |',
              f'| with a photo reference shown (all species level) | {cov["photo"]} |', f'| photo references held back (CC BY / BY-SA without an author on Commons) | {len(held)} |', f'| · the species’ own photo | {cov["photoSpeciesOwn"]} |',
              f'| · a cultivar shown with its species’ photo (marked so) | {cov["photoSpeciesForCultivar"]} |',
              f'| exact cultivar photos | 0 |', f'| still without a photo | {cov["plants"] - cov["photo"]} |',
              f'| structural errors | {len(errors)} |', f'| warnings | {len(warn)} |', '',
              'Every photo is a link to Wikimedia Commons (page + thumbnail), with author, licence and licence URL as Commons states them; none is copied into the repository. Licences seen: ' +
              ', '.join(f'{k} {v}' for k, v in collections.Counter(x['licence'] for r in L['plants'] for x in r.get('references', [])).most_common()) + '.', '',
              '## Still missing, by reason', '']
        for why, rows in sorted(missing.items(), key=lambda kv: -len(kv[1])):
            md.append(f'### {why} · {len(rows)}'); md.append('')
            md.append(', '.join(f'{n}{" (no name" if a else ""}{" · " if a and p else (" (" if p else "")}{"no photo" if p else ""}{")" if a or p else ""}' for _, n, a, p in rows)); md.append('')
        if errors or warn: md += ['## Errors and warnings', ''] + [f'- {e}' for e in errors + warn]
        open(path, 'w').write('\n'.join(md) + '\n')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
