"""Knowledge Base round 2 · Great Plant Picks (Elisabeth C. Miller Botanical Garden), the maritime Pacific Northwest selection.

Source class CITE-FACTS (docs/knowledge-base/SOURCES.md): the site publishes only an image and logo policy; text and photos
are © Great Plant Picks. Its pages are rendered by JavaScript, so they are opened in headless Chrome as a visitor would:
the name is typed into the site's own search box, the result row is clicked, and the detail page's "Quick Facts" lines are
read. Nothing else is taken (no descriptions, combinations, notes or photos).

Which plants: the site's autocomplete names (typed letters a e i o u y, 865 names on 2026-12-06) matched exactly to this
project's plants, cultivar for cultivar (23 plants). Each matched plant gives:
  regional_record    the plant is a Great Plant Pick: a regional selection for gardens west of the Cascades, Eugene to Vancouver BC
  mature_height / mature_spread   "Plant Height (10-year)", "Plant Width/Spread (10-year)": a size after ten years in the region
  light, moisture, flowering_season, flower_colour, habit, evergreen from the labelled lines
The rendered text of every page is kept in the research page cache, so verify_research.py checks these records like any other.

Run:  ../Generative-Planting-Dev/.venv/bin/python tools/kb/read_gpp.py   (needs Chrome; tools/lib/cdp.py)
"""
import hashlib, json, re, sys, time, unicodedata
from pathlib import Path
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE)); sys.path.insert(0, str(HERE.parent / 'lib'))
from kbcommon import CACHE
from cdp import Chrome

R = CACHE / 'research'; PAGES = R / 'pages'
SEARCH = 'https://www.greatplantpicks.org/searchnav'
LIGHT = [('full sun', 'full_sun'), ('part shade', 'part_shade'), ('partial shade', 'part_shade'), ('light shade', 'part_shade'), ('dappled', 'part_shade'), ('full shade', 'shade'), ('shade', 'shade')]
WATER = [('drought tolerant', 'dry'), ('occasional', 'average'), ('regular', 'moist'), ('moist', 'moist'), ('wet', 'wet'), ('boggy', 'wet')]
HABIT = {'upright': 'upright', 'clumping': 'clumping', 'mounding': 'mounding', 'arching': 'arching', 'vase': 'vase', 'rounded': 'rounded', 'columnar': 'columnar', 'weeping': 'weeping', 'spreading': 'spreading', 'groundcover': 'creeping_mat_like', 'prostrate': 'creeping_mat_like'}


def key(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower().replace('×', ' ').replace(' x ', ' ')
    return ' '.join(re.sub(r'[^a-z ]', '', s).split())


def names(c):
    out = set()
    for ch in 'aeiouy':
        c.goto(SEARCH); time.sleep(4)
        c.eval("document.querySelector('input[placeholder=\"Enter botanical or common name\"]').focus()")
        c.key(ch); time.sleep(3)
        out |= set(json.loads(c.eval("JSON.stringify([...document.querySelectorAll('.suggestions-container li')].map(l=>l.innerText.trim()))")))
    return sorted(out)


def detail(c, name):
    c.goto(SEARCH); time.sleep(4)
    c.eval("document.querySelector('input[placeholder=\"Enter botanical or common name\"]').focus()")
    for ch in name: c.key(ch); time.sleep(0.03)
    time.sleep(3)
    r = json.loads(c.eval(f"JSON.stringify((()=>{{const l=[...document.querySelectorAll('.suggestions-container li')].find(l=>l.innerText.trim()==={json.dumps(name)}); if(!l) return null; const b=l.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];}})())"))
    if not r: return None, None
    c.click(*r); time.sleep(6)
    r = json.loads(c.eval("JSON.stringify((()=>{const e=document.querySelector('td span.genus'); if(!e) return null; const b=e.getBoundingClientRect(); return [b.x+b.width/2,b.y+b.height/2];})())"))
    if not r: return None, None
    c.click(*r); time.sleep(6)
    return c.eval('location.href'), c.eval('document.body.innerText')


def cache(url, text):
    PAGES.mkdir(parents=True, exist_ok=True)
    k = hashlib.sha1(url.encode()).hexdigest()[:16]
    (PAGES / f'{k}.json').write_text(json.dumps({'url': url, 'status': 'ok', 'fetched': time.strftime('%Y-%m-%d'), 'via': 'headless Chrome (JavaScript page)'}))
    (PAGES / f'{k}.txt').write_text(text)


def records(t, url, text):
    line = lambda lab: next((l.strip() for l in text.splitlines() if l.strip().startswith(lab)), None)
    applies = t['cultivar'] or 'species'; out = []
    def rec(att, value, raw, kind='regional_observation', cond='Great Plant Picks quick facts; gardens west of the Cascades, Eugene OR to Vancouver BC'):
        out.append({'plantId': t['plantId'], 'attribute': att, 'value': value, 'raw': raw, 'source': {'name': 'Great Plant Picks — ' + (t['scientificName'] + (f" '{t['cultivar']}'" if t['cultivar'] else '')), 'publisher': 'Great Plant Picks (Elisabeth C. Miller Botanical Garden)', 'url': url, 'type': 'botanic_garden', 'accessed': time.strftime('%Y-%m-%d')},
                    'kind': kind, 'appliesTo': applies, 'conditions': cond, 'place': 'pnw', 'placeWhy': 'Great Plant Picks selects plants for maritime Pacific Northwest gardens, Eugene to Vancouver BC', 'reader': 'read_gpp.py'})
    title = next((l.strip() for l in text.splitlines() if l.strip() and key(l.strip()).startswith(key(t['scientificName']).split()[0])), None)
    if title: rec('regional_record', {'kind': 'regional_selection', 'programme': 'Great Plant Picks', 'list': None, 'text': 'a Great Plant Pick for maritime Pacific Northwest gardens'}, title)
    for lab, att in (('Plant Height (10-year):', 'mature_height'), ('Plant Width/Spread (10-year):', 'mature_spread')):
        l = line(lab)
        m = l and re.search(r'(\d+) ft\. (\d+) in\.', l)
        if m: rec(att, {'min': round(int(m.group(1)) + int(m.group(2)) / 12, 3), 'max': round(int(m.group(1)) + int(m.group(2)) / 12, 3), 'unit': 'ft'}, l, cond='size after 10 years in maritime Pacific Northwest gardens (Great Plant Picks)')
    l = line('Sun/Light Exposure:')
    if l:
        v = []; low = l.lower()
        for w, c in LIGHT:
            if w in low and c not in v and not (c == 'shade' and ('part shade' in low or 'partial shade' in low or 'light shade' in low) and 'full shade' not in low): v.append(c)
        if v: rec('light', v, l)
    l = line('Water Requirements:')
    if l:
        v = []; low = l.lower()
        for w, c in WATER:
            if w in low and c not in v: v.append(c)
        if v: rec('moisture', v, l)
    l = line('Flowering Time:')
    if l and t['growthForm'] not in ('grass', 'sedge', 'fern'):
        ss = [s for s in ('winter', 'spring', 'summer', 'fall') if s in l.lower() or (s == 'fall' and 'autumn' in l.lower())]
        if ss: rec('flowering_season', ss, l)
    l = line('Flower Color:')
    if l and t['growthForm'] not in ('grass', 'sedge', 'fern'):
        cs = [w for w in re.split(r'[,/;]| and ', l.split(':', 1)[1].lower()) if w.strip()]
        if cs: rec('flower_colour', [w.strip() for w in cs], l)
    l = line('Growth Habit:')
    if l:
        hs = [HABIT[w] for w in HABIT if w in l.lower()]
        if t['growthForm'] in ('tree', 'shrub'): hs = [h for h in hs if h != 'spreading']
        if hs: rec('habit', sorted(set(hs)), l)
    l = line('Foliage Type:')
    if l and ('evergreen' in l.lower()) != ('deciduous' in l.lower()) and 'semi' not in l.lower(): rec('evergreen', 'evergreen' in l.lower(), l)
    return out


def main():
    T = json.loads((R / 'targets_all.json').read_text())
    with Chrome() as c:
        N = names(c)
        NS = {key(n): n for n in N}
        hits = []
        for t in T:
            if not t.get('scientificName') or (t.get('cultivar') or '').startswith('('): continue
            k = key(t['scientificName'] + (' ' + t['cultivar'] if t.get('cultivar') else ''))
            if k in NS: hits.append((t, NS[k]))
        out, nf = [], []
        for t, name in hits:
            url, text = detail(c, name)
            if not url or 'Quick Facts' not in (text or ''): nf.append({'plantId': t['plantId'], 'name': name}); continue
            cache(url, text); out += records(t, url, text)
    (R / 'batch_gpp.json').write_text(json.dumps({'batch': 'gpp', 'reader': 'tools/kb/read_gpp.py', 'gppNames': len(N), 'matched': len(hits), 'records': out, 'notFound': nf}, ensure_ascii=False, indent=0))
    print('names', len(N), 'matched', len(hits), 'records', len(out), 'not opened', len(nf), file=sys.stderr)


if __name__ == '__main__':
    main()
