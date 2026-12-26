#!/usr/bin/env python3
"""Design-case records · what Design Review could not say about the plants of the two worked cases.

Output: data/knowledge/design_case_records.layer.json (public), and for the two plants that live in the Main Mall Example's
own layer, data/examples/ubc-main-mall/knowledge/case_records.layer.json (read for that space only).

The layer holds DISPLAY RECORDS only (src/mix/store.js displayOnly): when a plant flowers, whether it keeps its leaves, and
whether it is native to British Columbia. No check of a design reads these, so the layer is left out of the knowledge
revision and no placement goes out of date when it is added. The build refuses anything else, and says why:

  C-1  a plant gets a record only for what data/knowledge/src/design_case_plants.json lists as missing for it
  C-2  flowering months and evergreen come from research records checked by verify_research.py against the cited page
       (batch_case_*.json in tools/.cache/kb/research): status ok only, a registered source of class OPEN or CITE-FACTS,
       never a reference-only site; a species record never goes onto a cultivar and the reverse
  C-3  one claim per plant, attribute and source; where two sources disagree both are written, and the engine reads the
       disagreement as it always does (flowering: the months of all; evergreen: unknown)
  C-4  a record stated FOR the Pacific Northwest or British Columbia is refused here: such a record is also a regional
       description, which the regional check of a mix reads. It belongs in a layer that counts, and the designs made before
       it would have to be re-checked (kept in tools/kb/out/case_qc.json, not lost)
  C-5  "semi-evergreen" is neither evergreen nor deciduous and is not written
  C-6  origin in British Columbia: VASCAN's provincial list where it holds the species (the Canadian flora, CC0). Where VASCAN
       lists no British Columbia record, the WCVP native range ALREADY in the knowledge is read: British Columbia not among
       its native or introduced areas is written as "not native", with the claim it was read from. Where neither is held and
       VASCAN lists the species for other provinces only, that is written as "not native" (occurrence: absent). VASCAN keeps
       the provinces on the lowest taxa: for a species with varieties in Canada the varieties are read. A cultivar gets no origin.
  C-7  publishers that contradict each other on a yes-or-no fact leave it unknown: evergreen at one and deciduous at another is
       refused by the build itself; evergreen at one and semi-evergreen at another (which no record can say) is held back where
       the needs file says so (`hold`), with the reason. The records stay in tools/kb/out/case_qc.json.

  python3 -I tools/kb/verify_research.py      (first: checks every record against its page)
  python3 -I tools/kb/build_case_layer.py
"""
import html, json, re, sys
import urllib.parse
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import ROOT, CACHE, get, seed, sha
from build_research_layer import source_id, cultivar_of, fetched_on, KIND_WORD, MONTHS, REG
from taxa import vascan

LAYER_ID = 'design-case-records-2026-12-26'
TITLE = 'Design case records (flowering, foliage, origin)'
OUT = ROOT / 'data/knowledge/design_case_records.layer.json'
XDIR = ROOT / 'data/examples/ubc-main-mall/knowledge'
XOUT = XDIR / 'case_records.layer.json'
XID = 'example-case-records-2026-12-26'
QC = ROOT / 'tools/kb/out/case_qc.json'
ACCESSED = '2026-12-26'
NO_REGION = {'global': 'place:global', 'north_america': 'place:north_america'}      # src/mix/store.js NO_REGION_PLACES
ATT_NEED = {'flowering_months': 'flowering_months', 'evergreen': 'evergreen'}
LICENCE = ('Facts researched plant by plant and written in this project\'s own structure. Each claim names its source page and keeps a short locator so a reader can '
           'check it; no descriptive text, image or data structure of a source is reproduced. VASCAN is CC0; WCVP is CC BY 4.0. Terms of each source: '
           'tools/kb/research_sources.json and docs/knowledge-base/SOURCES.md.')


def vascan_bc(name):
    """(status, occurrence, url, said) for British Columbia, or None. VASCAN keeps the provinces on the lowest accepted taxa: a species
    with subspecies or varieties in Canada has no list of its own, and its page says 'Distribution computed from that of lower
    taxa'. Then the lower taxa named on that page are read, and a status is written only where all of them that occur in
    British Columbia (native, introduced or ephemeral: an excluded or doubtful report is not an occurrence) have the same one."""
    v = vascan(name.replace('× ', '×')) or {}
    if not v.get('taxonID'): return None
    if v.get('bc'):
        b = v['bc']; st = b.get('establishmentMeans') or b.get('occurrenceStatus')
        return st, b.get('occurrenceStatus'), v['url'], f"VASCAN lists {name} as {st} in British Columbia (occurrence status: {b.get('occurrenceStatus')})."
    page = get(v['url'], kind='text') or ''
    text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', page))))
    if 'computed from that of lower taxa' not in text: return None
    lower = sorted(set(re.findall(r'(?:Variety|Subspecies) (' + re.escape(name) + r' (?:var\.|subsp\.) [a-z-]+)', text)))
    hits = []
    for ln in lower:
        w = vascan(ln) or {}
        if w.get('bc') and w['bc'].get('occurrenceStatus') in ('native', 'introduced', 'ephemeral'): hits.append((ln, w['bc'].get('establishmentMeans') or w['bc'].get('occurrenceStatus'), w['bc'].get('occurrenceStatus'), w.get('url')))
    if not hits or len({h[1] for h in hits}) != 1: return None
    st = hits[0][1]
    return st, hits[0][2], v['url'], f"VASCAN lists {' and '.join(h[0] for h in hits)} as {st} in British Columbia; it keeps the provinces on the lower taxa of {name} and computes the species from them."


PROVINCE = {'AB': 'Alberta', 'BC': 'British Columbia', 'MB': 'Manitoba', 'NB': 'New Brunswick', 'NL_N': 'Newfoundland', 'NL_L': 'Labrador', 'NS': 'Nova Scotia', 'NT': 'Northwest Territories',
            'NU': 'Nunavut', 'ON': 'Ontario', 'PE': 'Prince Edward Island', 'QC': 'Quebec', 'SK': 'Saskatchewan', 'YT': 'Yukon', 'PM': 'Saint-Pierre and Miquelon', 'GL': 'Greenland'}


def vascan_absent(name):
    """(url, said) where VASCAN holds the accepted species, lists the provinces it grows in (its own list, or those of its lower
    taxa) and British Columbia is not one of them. VASCAN is the checklist of the vascular plants of Canada by province, so a
    species it lists elsewhere and not for British Columbia is not part of that province's flora. None in every other case."""
    v = vascan(name) or {}
    if not v.get('taxonID') or v.get('status') != 'accepted' or v.get('bc'): return None

    def provinces(n):
        d = get('https://data.canadensys.net/vascan/api/0.1/search.json?q=' + urllib.parse.quote(n)) or {}
        m = next((m for m in (d.get('results') or [{}])[0].get('matches') or [] if (m.get('canonicalName') or '').lower() == n.lower()), None)
        return [(x.get('locality'), x.get('occurrenceStatus')) for x in (m or {}).get('distribution') or []]
    own = provinces(name)
    if not own:
        page = get(v['url'], kind='text') or ''
        text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', page))))
        if 'computed from that of lower taxa' not in text: return None
        for ln in sorted(set(re.findall(r'(?:Variety|Subspecies) (' + re.escape(name) + r' (?:var\.|subsp\.) [a-z-]+)', text))): own += provinces(ln)
    if not own or any(loc == 'BC' for loc, _ in own): return None
    where = sorted({f"{PROVINCE.get(loc, loc)} ({st})" for loc, st in own if st in ('native', 'introduced', 'ephemeral')})
    if not where: return None
    return v['url'], f"VASCAN, the checklist of the vascular plants of Canada by province, lists {name} for {', '.join(where[:6])}{f' and {len(where) - 6} more' if len(where) > 6 else ''} and gives no British Columbia record."


def main():
    S = seed(); plants = {p['id']: p for p in S['plants']}
    docs = [S]
    for f in ('usda_characteristics.layer.json', 'core_plant_traits.layer.json', 'horticultural_research.layer.json'):
        d = json.loads((ROOT / 'data/knowledge' / f).read_text()); docs.append(d)
        for p in d.get('plants', []): plants.setdefault(p['id'], p)
    hapa = json.loads((XDIR / 'hapa_supplement.layer.json').read_text())
    xplants = {p['id']: p for p in hapa.get('plants', [])}
    taken = {c['id'] for d in docs + [hapa] for c in d.get('claims', [])}
    held_origin = {c['subject'] for d in docs for c in d.get('claims', []) if c['field'] == 'origin_status'}
    native_range = {c['subject']: c for d in docs for c in d.get('claims', []) if c['field'] == 'native_range'}
    reg = json.loads(REG.read_text()); srcs = {s['id']: s for s in reg['sources']}
    cases = json.loads((ROOT / 'data/knowledge/src/design_case_plants.json').read_text())['plants']
    need = {p['id']: set(p['needs']) for p in cases}; space = {p['id']: p.get('space') for p in cases}
    hold = {(p['id'], a): why for p in cases for a, why in (p.get('hold') or {}).items()}      # C-7: found, and not written; the reason is in the needs file
    for pid in need:
        if pid not in plants and pid not in xplants: sys.exit(f'unknown plant {pid}')
    P = lambda pid: plants.get(pid) or xplants[pid]

    recs = [r for r in json.loads((CACHE / 'research/verified.json').read_text()) if str(r.get('_file', '')).startswith('batch_case_')]
    qc, groups = [], defaultdict(list)
    no = lambda r, why: qc.append({k: v for k, v in r.items() if not k.startswith('_')} | {'refused': why})
    for r in recs:
        pid, att, url = r.get('plantId'), r.get('attribute'), (r.get('source') or {}).get('url') or ''
        if pid not in need: no(r, 'C-1 not a plant of the design cases'); continue
        if ATT_NEED.get(att) not in need[pid]: no(r, 'C-1 not listed as missing for this plant'); continue
        if r.get('check', {}).get('status') == 'restricted_source' or any(h in url for h in reg['restricted_hosts']): no(r, 'C-2 reference only: the terms of this site forbid software collection'); continue
        if r.get('check', {}).get('status') != 'ok': no(r, 'C-2 check ' + r.get('check', {}).get('status', '?') + ((': ' + r['check'].get('note')) if r.get('check', {}).get('note') else '')); continue
        sid = source_id(r, reg)
        if not sid: no(r, 'C-2 publisher not in research_sources.json'); continue
        if srcs[sid]['class'] not in ('OPEN', 'CITE-FACTS'): no(r, 'C-2 source class ' + srcs[sid]['class']); continue
        cv, applies = cultivar_of(P(pid)), (r.get('appliesTo') or 'species').strip("'\" ")
        if cv and applies.lower() == 'species': no(r, 'C-2 a species statement is not written onto a cultivar'); continue
        if not cv and applies.lower() != 'species': no(r, 'C-2 a cultivar statement is not written onto the species'); continue
        if cv and applies.lower() != cv.lower(): no(r, f'C-2 the record is about {applies!r}, the plant is {cv!r}'); continue
        if srcs[sid].get('regional') or r.get('place') not in NO_REGION: no(r, 'C-4 stated for a region: a regional description, which a design check reads'); continue
        if att == 'evergreen' and re.search(r'(?i)semi[- ]?evergreen|semi[- ]?deciduous', r.get('raw') or ''): no(r, 'C-5 semi-evergreen is neither'); continue
        if (pid, ATT_NEED.get(att)) in hold: no(r, 'C-7 held: ' + hold[(pid, ATT_NEED.get(att))]); continue
        groups[(pid, att, sid)].append(r)
    # C-7, without being told: one publisher says evergreen and another says deciduous for the same plant -> neither is written
    for pid in sorted({k[0] for k in groups if k[1] == 'evergreen'}):
        ks = [k for k in groups if k[0] == pid and k[1] == 'evergreen']
        if len({x.get('value') for k in ks for x in groups[k] if isinstance(x.get('value'), bool)}) > 1:
            said = '; '.join(f"{srcs[k[2]]['title']}: {'evergreen' if groups[k][0].get('value') else 'deciduous'}" for k in ks)
            for k in ks:
                for r in groups.pop(k): no(r, f'C-7 held: publishers contradict each other ({said}); left unknown')

    out, xout, used, xused, n_of = [], [], set(), set(), defaultdict(int)

    def add(pid, field, tag, value, statement, place, ctx, source, kind, conf, basis='recorded', cv=None):
        n_of[(pid, field, tag)] += 1
        cid = f'{pid}:{field}:{tag}{n_of[(pid, field, tag)]:02d}'
        if cid in taken: sys.exit(f'claim id {cid} is already used')
        taken.add(cid)
        c = {'id': cid, 'subject': pid, 'subjects': [pid], 'objects': [], 'field': field, 'value': value, 'statement': statement, 'place': place,
             'context': {'text': ctx, 'time': [], 'conditions': [], 'cultivar': cv, 'scope': 'cultivar' if cv else 'source'}, 'source': source,
             'evidenceStatus': 'unverified', 'active': True, 'knowledgeKind': kind, 'confidence': conf, 'origin': 'layer', 'layer': TITLE, 'basis': basis}
        (xout if space.get(pid) == 'example' else out).append(c); (xused if space.get(pid) == 'example' else used).add(source['id'])
        return c

    for (pid, att, sid), rs in sorted(groups.items()):
        p = P(pid); cv = cultivar_of(p); src = srcs[sid]; r0 = rs[0]
        who = (p.get('scientificName') or p.get('name')) + (f' {cv!r}' if cv and cv not in (p.get('scientificName') or p.get('name')) else '')
        kind = r0.get('kind') if r0.get('kind') in KIND_WORD else 'horticultural_specification'
        cond = '; '.join(sorted({(x.get('conditions') or '').strip() for x in rs if (x.get('conditions') or '').strip()}))
        if att == 'flowering_months':
            v = sorted({int(m) for x in rs for m in (x.get('value') or []) if str(m).isdigit() and 1 <= int(m) <= 12})
            if not v: no(r0, 'no month'); continue
            value = {'kind': 'qualitative', 'data': {'resolution': 'month', 'flowering_months': v}}; label = 'flowers ' + ', '.join(MONTHS[m - 1].title() for m in v)
        else:
            vals = {x.get('value') for x in rs if isinstance(x.get('value'), bool)}
            if len(vals) != 1: no(r0, 'the pages of this source do not agree'); continue
            value = {'kind': 'qualitative', 'data': {'evergreen': vals.pop()}}; label = 'evergreen' if value['data']['evergreen'] else 'deciduous'
        c = add(pid, 'seasonal_interest', 'case', value, f"{src['title']}: {who} — {label}" + (f' ({cond})' if cond else '') + '.', NO_REGION[r0['place']],
                f"{KIND_WORD[kind]} from {src['title']}" + (f'; {cond}' if cond else ''),
                {'id': sid, 'type': src['type'], 'url': r0['source']['url'], 'accessed': fetched_on(r0['source']['url']) if fetched_on(r0['source']['url']) != '2026-12-06' else ACCESSED,
                 'also': sorted({x['source']['url'] for x in rs[1:]} - {r0['source']['url']}), 'locator': list(dict.fromkeys(x['raw'] for x in rs))[:3], 'checked': r0['check']['how']},
                kind, 0.7 if kind in ('trial_measurement', 'recorded_botanical') else 0.65, cv=cv or None)
        if cond: c['context']['conditions'] = [cond]

    # C-6 origin in British Columbia
    origin_log = []
    for pid in sorted(need):
        if 'origin' not in need[pid]: continue
        p = P(pid)
        if cultivar_of(p) or p.get('taxonRank') == 'cultivar': origin_log.append((pid, 'cultivar: no origin')); continue
        if pid in held_origin: origin_log.append((pid, 'already held')); continue
        name = p.get('scientificName') or p.get('name')
        v = vascan(name.replace('× ', '×')) or {}; b = vascan_bc(name)
        if b:
            st, occ, url, said = b
            add(pid, 'origin_status', 'vascan', {'kind': 'categorical', 'data': {'status': st, 'occurrence': occ}}, said, 'place:bc', 'VASCAN provincial distribution; an origin, not a suitability',
                {'id': 'vascan', 'type': 'database', 'url': url, 'accessed': ACCESSED, 'also': []}, 'attribute', 0.85)
            origin_log.append((pid, f'VASCAN {st}')); continue
        nr = native_range.get(pid)
        if not nr:
            ab = vascan_absent(name)
            if not ab: origin_log.append((pid, 'no VASCAN record for British Columbia and no native range held: left unknown')); continue
            add(pid, 'origin_status', 'vascan', {'kind': 'categorical', 'data': {'status': 'not native', 'occurrence': 'absent'}}, ab[1], 'place:bc', 'VASCAN provincial distribution; an origin, not a suitability',
                {'id': 'vascan', 'type': 'database', 'url': ab[0], 'accessed': ACCESSED, 'also': []}, 'attribute', 0.8, basis='derived')
            origin_log.append((pid, 'VASCAN absent: not native')); continue
        d = nr['value']['data']; nat, intro = d.get('native') or [], d.get('introduced') or []
        st = 'native' if 'British Columbia' in nat else 'introduced' if 'British Columbia' in intro else 'not native'
        said = ', '.join(nat[:6]) + (f' and {len(nat) - 6} more areas' if len(nat) > 6 else '')
        add(pid, 'origin_status', 'wcvp', {'kind': 'categorical', 'data': {'status': st, 'occurrence': None, 'readFrom': nr['id']}},
            f"WCVP gives the native range of {name} as {said}" + ('.' if st == 'native' else '; British Columbia is listed as introduced.' if st == 'introduced' else '; British Columbia is not in it.') + ' VASCAN lists no British Columbia record for it.',
            'place:bc', f"read from the WCVP native range already held ({nr['id']}): the list of areas where the species is native; an origin, not a suitability",
            {'id': 'wcvp', 'type': 'database', 'url': nr['source'].get('url'), 'accessed': nr['source'].get('accessed'), 'also': [v['url']] if v.get('url') else []}, 'attribute', 0.75, basis='derived')
        origin_log.append((pid, f'WCVP {st}'))

    core_src = {s['id']: s for s in json.loads((ROOT / 'data/knowledge/core_plant_traits.layer.json').read_text())['sources']}
    src_def = lambda sid: ({k: srcs[sid][k] for k in ('id', 'title', 'url', 'type', 'licence') if k in srcs[sid]} if sid in srcs else core_src[sid])

    def layer(lid, title, claims, used_ids, note):
        for c in claims: c['layer'] = title
        sources = [src_def(s) for s in sorted(used_ids)]
        return {'format': 'planting-intelligence/knowledge-layer', 'version': '1.0.0', 'id': lid, 'title': title, 'visibility': 'public', 'revision': 'case-' + sha({'sources': sources, 'claims': claims}),
                'accessed': ACCESSED, 'licence': LICENCE, 'note': note, 'predicates': {}, 'sources': sources, 'plants': [], 'claims': claims}

    note = ('Display records only (src/mix/store.js displayOnly): flowering months, evergreen or deciduous, origin in British Columbia. No check of a design reads them, so this layer is left out of '
            'the knowledge revision. Built by tools/kb/build_case_layer.py from records checked by tools/kb/verify_research.py against the cited pages, from VASCAN, and from the WCVP native ranges already held. '
            'The plants and what was missing for each: data/knowledge/src/design_case_plants.json.')
    OUT.write_text(json.dumps(layer(LAYER_ID, TITLE, out, used, note), ensure_ascii=False, indent=0) + '\n')
    L = json.loads((ROOT / 'data/knowledge/layers.json').read_text())
    L['layers'] = [l for l in L['layers'] if not l['id'].startswith('design-case-records-')]
    at = next((i + 1 for i, l in enumerate(L['layers']) if l['id'].startswith('names-photos')), len(L['layers']))
    L['layers'].insert(at, {'id': LAYER_ID, 'path': OUT.name, 'optional': True, 'visibility': 'public',
                            'why': 'Design cases, 2026-12-26: flowering months, evergreen or deciduous and origin in British Columbia for the plants of the two worked cases, each with its source page and a locator checked against that page. Display records only: no design check reads them, so designs made before stay current; rebuilt by tools/kb/build_case_layer.py'})
    (ROOT / 'data/knowledge/layers.json').write_text(json.dumps(L, indent=1, ensure_ascii=False) + '\n')
    X = json.loads((XDIR / 'layers.json').read_text()); X['layers'] = [l for l in X['layers'] if not l['id'].startswith('example-case-records-')]
    if xout:
        XOUT.write_text(json.dumps(layer(XID, 'Design case records · Main Mall Example plants', xout, xused, note + ' This file holds the two plants that live in the Example\'s own layer.'), ensure_ascii=False, indent=0) + '\n')
        X['layers'].append({'id': XID, 'path': XOUT.name, 'optional': True, 'visibility': 'public', 'why': 'flowering months and evergreen or deciduous for the two plants of the Example\'s own layer; display records only'})
    elif XOUT.exists(): XOUT.unlink()
    (XDIR / 'layers.json').write_text(json.dumps(X, indent=1, ensure_ascii=False) + '\n')
    QC.parent.mkdir(exist_ok=True); QC.write_text(json.dumps(qc, ensure_ascii=False, indent=0) + '\n')

    from collections import Counter
    got = defaultdict(set)
    for c in out + xout:
        d = c['value']['data']; got[c['subject']].add('origin' if c['field'] == 'origin_status' else 'flowering_months' if 'flowering_months' in d else 'evergreen')
    left = {pid: sorted(need[pid] - got[pid]) for pid in sorted(need) if need[pid] - got[pid]}
    print('claims', len(out), '+ example', len(xout), 'sources', sorted(used | xused), file=sys.stderr)
    print('refused', len(qc), dict(Counter(q['refused'].split(':')[0][:60] for q in qc)), file=sys.stderr)
    print('origin', origin_log, file=sys.stderr)
    print('still missing', json.dumps(left, ensure_ascii=False), file=sys.stderr)


if __name__ == '__main__':
    main()
