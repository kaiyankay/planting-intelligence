"""Knowledge Base Expansion · read stated values from USDA NRCS Plant Guides / Fact Sheets.

Uses exactly the sentence rules of extract_wikipedia.py (same measurement, organ, record, colony and qualifier tests, same
"is this sentence about this species" test), applied to the PDF text that fetch_nrcs_docs.py cached. Only species pages are
read (a cultivar never takes a species document's size). Writes tools/.cache/kb/nrcs_values.json in the same shape as
wikipedia_values.json: {plantId: [{mode, title, url, kind, readings}]}.

Run:  /Users/kay/miniconda3/bin/python3 -I tools/kb/extract_nrcs.py
"""
import json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import CACHE, SRC
import extract_wikipedia as W

# PDF headings that start a part of a Plant Guide whose sizes are not the plant's own
SKIP_HEAD = re.compile(r'^(Cultivars?, Improved,? and Selected Materials.*|Similar Species|References|Literature Cited|Prepared By.*|Citation|Pests and Potential Problems|Control|Weediness|Distribution|Status)\s*$', re.I)
HEADS = re.compile(r'^(Description( and Adaptation)?|General Description|Adaptation|Uses|Establishment|Management|Ethnobotany|Habitat|Plant Production|Environmental Concerns|Seeds and Plant Production|Cultivars?, Improved,? and Selected Materials.*|Similar Species|References|Literature Cited|Prepared By.*|Citation|Pests and Potential Problems|Control|Weediness|Distribution|Status|Alternate Names?)\s*$', re.I)


def blocks(text):
    """(section, joined text) pieces: PDF lines are joined, hyphenated breaks closed, headings kept as sections"""
    sec = ''; buf = []; out = []
    for line in text.splitlines():
        t = line.strip()
        if not t: continue
        if HEADS.match(t):
            if buf: out.append((sec, ' '.join(buf))); buf = []
            sec = t; continue
        buf.append(t)
    if buf: out.append((sec, ' '.join(buf)))
    return [(s, re.sub(r'(\w)- (\w)', r'\1\2', re.sub(r'\s+', ' ', b))) for s, b in out]


def sentences(text):
    for sec, b in blocks(text):
        if SKIP_HEAD.match(sec): continue
        scope = sec
        for s in re.split(r'(?<=[.!?])\s+(?=[A-Z‘\'"(])', b):
            s = s.strip()
            if 12 < len(s) < 600: yield scope, s


def main():
    T = {x['plantId']: x for x in json.loads((SRC / 'kb_taxa.json').read_text())['plants']}
    D = json.loads((CACHE / 'nrcs_docs.json').read_text())
    forms = {p['id']: p.get('growthForm') for p in json.loads((SRC.parent / 'seed.json').read_text())['plants']}
    out = {}
    for pid, docs in D.items():
        t = T.get(pid)
        if not t or t.get('cultivar'): continue
        P = t['parsed']
        e = {'plantId': pid, 'form': forms.get(pid) or t.get('form')}
        page = W.Page(e, {'genus': P['genus'], 'epithet': P['epithet'], 'cultivar': None, 'mode': 'species'})
        res = []
        for d in docs:
            R = W.scan(page, list(sentences(d['text'])))
            # this source is used for size only: other readings stay out of the layer
            R = {k: v for k, v in R.items() if k in ('height', 'spread') and v}
            if R: res.append({'mode': 'species', 'title': f"USDA NRCS {d['kind'].replace('_', ' ')} — {P['binomial']}", 'url': d['url'], 'kind': d['kind'], 'symbol': d['symbol'], 'readings': R})
        if res: out[pid] = res
    (CACHE / 'nrcs_values.json').write_text(json.dumps(out, ensure_ascii=False, indent=0))
    from collections import Counter
    c = Counter(k for v in out.values() for pg in v for k in pg['readings'])
    print('plants with a reading:', len(out), dict(c), file=sys.stderr)


if __name__ == '__main__':
    main()
