#!/usr/bin/env python3
"""Knowledge Base Expansion · step 2a: the English Wikipedia article of each resolved plant (CC BY-SA 4.0).

For a species: the article under its accepted name, else under the name the record uses (redirects followed). For a cultivar:
an article under the cultivar's own name if one exists ("Acer palmatum 'Bloodgood'"); the species article is kept separately
and is NEVER read as the cultivar's article (see extract.py: a species article's figures are species figures). A page that
is a disambiguation page or a genus page is refused. Plain text, page id and revision id are cached (tools/.cache/kb/).

  python3 -I tools/kb/fetch_wikipedia.py     # writes tools/.cache/kb/wikipedia.json (page texts; not tracked)
"""
import json, sys, urllib.parse
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from kbcommon import ROOT, SRC, CACHE, get

API = 'https://en.wikipedia.org/w/api.php?'


def page(title):
    q = {'action': 'query', 'format': 'json', 'formatversion': '2', 'prop': 'extracts|revisions|pageprops|info', 'explaintext': '1', 'redirects': '1', 'rvprop': 'ids|timestamp', 'inprop': 'url', 'titles': title}
    d = get(API + urllib.parse.urlencode(q), min_gap=0.4)
    if not d: return None
    ps = (d.get('query') or {}).get('pages') or []
    if not ps or ps[0].get('missing') or 'extract' not in ps[0]: return None
    p = ps[0]
    if 'disambiguation' in (p.get('pageprops') or {}): return None
    rev = (p.get('revisions') or [{}])[0]
    return {'title': p['title'], 'pageid': p['pageid'], 'revid': rev.get('revid'), 'timestamp': rev.get('timestamp'), 'url': p.get('fullurl'), 'text': p['extract']}


def main():
    T = json.loads((SRC / 'kb_taxa.json').read_text())['plants']
    out = {}
    for i, x in enumerate(T):
        if not x.get('resolved'): continue
        names = [n for n in [x.get('acceptedName'), x['parsed']['full'], x['parsed']['binomial']] if n]
        sp = None
        for n in dict.fromkeys(names):
            sp = page(n)
            # a species article must be about the species: its title is the name (or redirects from it) and not a bare genus
            if sp and len(sp['title'].split()) >= 2: break
            sp = None
        cv = None
        if x.get('cultivar'):
            for n in [f"{x['parsed']['binomial']} '{x['cultivar']}'", f"{x['parsed']['genus']} '{x['cultivar']}'"]:
                c = page(n)
                if c and "'" in c['title'] or (c and x['cultivar'].lower() in c['title'].lower()): cv = c; break
        out[x['plantId']] = {'species': sp, 'cultivar': cv}
        if i % 40 == 0: print(i, x['plantId'], sp and sp['title'], cv and cv['title'], file=sys.stderr)
    (CACHE / 'wikipedia.json').write_text(json.dumps(out, ensure_ascii=False))
    print('species pages', sum(1 for v in out.values() if v['species']), 'cultivar pages', sum(1 for v in out.values() if v['cultivar']), 'of', len(out), file=sys.stderr)


if __name__ == '__main__':
    main()
