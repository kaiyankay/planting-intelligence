"""Knowledge Base round 2 · check research records against the pages they cite.

For every record in tools/.cache/kb/research/batch_*.json this script:
  1. fetches the cited page once, then reads it from the cache (tools/.cache/kb/research/pages/, git-ignored), as plain
     text from HTML or from PDF (pypdf);
  2. looks for the record's `raw` locator on that page (exact after normalising case, dashes, quotes and spaces; otherwise
     every number and every content word of the locator inside one 260-character window);
  3. checks that the numbers of a size value are the numbers of the locator (in the locator's own unit or converted);
  4. checks the source against the use classes of docs/knowledge-base/SOURCES.md (a RESTRICTED source is never a basis).
It writes tools/.cache/kb/research/verified.json: each record with `check` = {status, how, note}. Only status `ok` goes
into the layer. Pages that refuse automated reading are reported as `unreadable`, never worked around.

Run:  python3 -I tools/kb/verify_research.py [--offline]
"""
import hashlib, html, io, json, re, sys, time, urllib.error, urllib.request
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import CACHE, UA

R = CACHE / 'research'
PAGES = R / 'pages'
# hosts that are never fetched by software: their terms forbid mining or incorporating their data (SOURCES.md)
NEVER_FETCH = ('plantdatabase.kpu.ca',)
# sources whose data may not be the basis of a public record (SOURCES.md, class RESTRICTED)
RESTRICTED_HOSTS = ('plantdatabase.kpu.ca',) + tuple(json.loads((Path(__file__).resolve().parent / 'research_sources.json').read_text())['restricted_hosts'])
OFFLINE = '--offline' in sys.argv
# seconds a host asks software to wait between two requests (its robots.txt Crawl-delay, kept in research_sources.json as
# `crawlDelay`); one second where none is recorded
DELAY = {h: s['crawlDelay'] for s in json.loads((Path(__file__).resolve().parent / 'research_sources.json').read_text())['sources'] if s.get('crawlDelay') for h in s.get('hosts', [])}
_last = {}


def wait_for(h):
    d = next((v for k, v in DELAY.items() if k in h), 1.0)
    if h in _last: time.sleep(max(0.0, d - (time.time() - _last[h])))


def host(url):
    m = re.match(r'https?://([^/]+)', url or '')
    return m.group(1).lower() if m else ''


def fetch(url):
    """(status, text). Cached by URL; a failure is cached as its status so a rerun does not ask again."""
    PAGES.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha1(url.encode()).hexdigest()[:16]
    meta, body = PAGES / f'{key}.json', PAGES / f'{key}.txt'
    if meta.exists():
        m = json.loads(meta.read_text())
        return m['status'], body.read_text() if body.exists() else ''
    if OFFLINE: return 'not_cached', ''
    if any(h in host(url) for h in NEVER_FETCH):
        return 'not_fetched_by_rule', ''
    status, text = 'ok', ''
    wait_for(host(url))
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,application/pdf,*/*'})
        with urllib.request.urlopen(req, timeout=40) as r:
            data, ctype, cs = r.read(), r.headers.get('Content-Type', ''), r.headers.get_content_charset()
        if data[:4] == b'%PDF' or 'pdf' in ctype:
            from pypdf import PdfReader
            text = '\n'.join((p.extract_text() or '') for p in PdfReader(io.BytesIO(data)).pages)
        else:
            try: s = data.decode(cs or 'utf-8')
            except (UnicodeDecodeError, LookupError): s = data.decode('cp1252', 'replace')
            s = re.sub(r'(?is)<(script|style|noscript)[^>]*>.*?</\1>', ' ', s)
            s = re.sub(r'(?i)<br\s*/?>|</(p|div|li|tr|td|th|h\d|dd|dt|span)>', '\n', s)
            text = html.unescape(re.sub(r'<[^>]+>', ' ', s))
            if re.search(r'(?i)(verify you are human|cf-chl|captcha|access denied|enable javascript and cookies)', text) and len(text) < 20000:
                status = 'unreadable'
    except urllib.error.HTTPError as e:
        status = f'http_{e.code}'
    except Exception as e:  # network, TLS, PDF
        status = 'error:' + type(e).__name__
    meta.write_text(json.dumps({'url': url, 'status': status, 'fetched': time.strftime('%Y-%m-%d')}))
    if text: body.write_text(text)
    _last[host(url)] = time.time()
    return status, text


def norm(s):
    s = (s or '').lower()
    s = re.sub(r'[‐-―−]', '-', s)
    s = re.sub(r'[‘’′]', "'", s); s = re.sub(r'[“”″]', '"', s)
    s = s.replace(' ', ' ').replace('½', '.5').replace('¼', '.25').replace('¾', '.75')
    s = re.sub(r'\s*-\s*', '-', s)
    return re.sub(r'\s+', ' ', s).strip()


NUM = re.compile(r'\d+(?:\.\d+)?|\.\d+')
STOP = set('a an the to of and or in on with for is are be by at from as its it this that up about feet foot ft inches inch in cm m meters metres tall wide high'.split())


def found(raw, text):
    r, t = norm(raw), norm(text)
    if not r: return None
    if r in t: return 'exact'
    nums = NUM.findall(r)
    words = [w for w in re.findall(r"[a-z][a-z'-]+", r) if w not in STOP and len(w) > 2]
    if not nums and not words: return None
    anchor = nums[0] if nums else words[0]
    for m in re.finditer(re.escape(anchor), t):
        win = t[max(0, m.start() - 130): m.end() + 130]
        if all(n in NUM.findall(win) for n in nums) and all(w in win for w in words): return 'window'
    return None


TO_M = {'m': 1.0, 'cm': 0.01, 'mm': 0.001, 'ft': 0.3048, 'in': 0.0254}


def size_ok(rec):
    """the value's numbers are the locator's numbers (same unit, or converted to metres within 3 %)"""
    v = rec.get('value') or {}
    vals = [x for x in (v.get('min'), v.get('max')) if isinstance(x, (int, float))]
    if not vals: return False, 'no number in value'
    raw = norm(rec.get('raw', ''))
    rn = [float(x) for x in NUM.findall(raw)]
    # "1 ft. 6 in." (NC State) and "1' 6\"" are one figure: feet plus inches
    for a, b in re.findall(r"(\d+(?:\.\d+)?)\s*(?:ft\.?|feet|foot|')\s*(\d+(?:\.\d+)?)\s*(?:in\.?|inches|\")", raw):
        rn += [float(a) + float(b) / 12, (float(a) * 12 + float(b))]
    if not rn: return False, 'no number in locator'
    unit = v.get('unit')
    if unit not in TO_M: return False, f'unknown unit {unit}'
    for x in vals:
        if any(abs(x - y) < 1e-6 for y in rn): continue
        xm = x * TO_M[unit]
        if any(abs(xm - y * TO_M[u]) <= 0.03 * xm for y in rn for u in TO_M): continue
        return False, f'value {x} {unit} is not a number of the locator'
    return True, ''


VALUE_WORDS = {
    'light': {'full_sun': ['full sun', 'sun'], 'part_shade': ['part', 'partial', 'light shade', 'semi-shade', 'dappled', 'half'], 'shade': ['shade'], 'deep_shade': ['deep shade', 'full shade', 'dense shade'], 'filtered_shade': ['dappled', 'filtered']},
    'moisture': {'dry': ['dry', 'drought'], 'average': ['medium', 'average', 'moderate', 'mesic', 'well-drained', 'well drained', 'normal', 'occasional'], 'moist': ['moist', 'medium-wet', 'damp', 'consistent', 'regular'], 'wet': ['wet', 'flood', 'standing water', 'saturated', 'boggy', 'marsh']},
    'habit': {'upright': ['upright', 'erect', 'vertical'], 'clumping': ['clump', 'tuft', 'bunch'], 'spreading': ['spread', 'rhizomat', 'stolon', 'colon', 'runner'], 'mounding': ['mound'], 'arching': ['arch'], 'vase': ['vase'], 'rounded': ['round'], 'columnar': ['column'], 'weeping': ['weep', 'pendulous'], 'creeping_mat_like': ['creep', 'mat', 'prostrate', 'trailing', 'ground cover', 'groundcover']},
}
MONTH_WORDS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']


def value_in_locator(rec):
    """a categorical value must be said by its own locator: a short label that names nothing (\"Flower Bloom Time:\") is no evidence"""
    att, v, raw = rec.get('attribute'), rec.get('value'), norm(rec.get('raw', ''))
    if att in VALUE_WORDS:
        vs = v if isinstance(v, list) else []
        miss = [x for x in vs if not any(w in raw for w in VALUE_WORDS[att].get(x, [x.replace('_', ' ')]))]
        return (not miss and bool(vs)), ('locator does not say ' + ', '.join(miss) if miss else '')
    if att == 'flowering_months':
        ms = {MONTH_WORDS.index(m[:3]) + 1 for m in re.findall(r'(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*', raw)}
        if not ms: return False, 'no month named in the locator'
        vs = set(v or [])
        lo, hi = min(ms), max(ms)
        span = set(range(lo, hi + 1)) if lo <= hi else set(range(lo, 13)) | set(range(1, hi + 1))
        return (vs <= span and bool(vs)), ('months outside the named span' if not vs <= span else '')
    if att == 'flowering_season':
        miss = [x for x in (v or []) if (x if x != 'fall' else 'fall') not in raw and not (x == 'fall' and 'autumn' in raw)]
        return not miss, ('locator does not say ' + ', '.join(miss) if miss else '')
    if att == 'flower_colour':
        miss = [x for x in (v or []) if x.lower() not in raw]
        return not miss, ('locator does not say ' + ', '.join(miss) if miss else '')
    if att == 'evergreen':
        w = 'evergreen' if v is True else 'deciduous'
        return w in raw, ('' if w in raw else f'locator does not say {w}')
    return True, ''


def main():
    recs = []
    for f in sorted(R.glob('batch_*.json')):
        doc = json.loads(f.read_text())
        for i, rec in enumerate(doc.get('records', doc if isinstance(doc, list) else [])):
            rec['_file'], rec['_i'] = f.name, i; recs.append(rec)
    out, tally = [], {}
    for rec in recs:
        url = (rec.get('source') or {}).get('url') or ''
        chk = {'status': 'ok', 'how': None, 'note': ''}
        if not url.startswith('http'): chk = {'status': 'no_url', 'how': None, 'note': ''}
        elif 'plants.ces.ncsu.edu' in url and rec.get('reader') != 'read_ncstate.py': chk = {'status': 'superseded', 'how': None, 'note': 'NC State pages are read by read_ncstate.py from the labelled fields'}
        elif any(h in host(url) for h in RESTRICTED_HOSTS): chk = {'status': 'restricted_source', 'how': None, 'note': 'terms forbid incorporating this data'}
        else:
            st, text = fetch(url)
            if st != 'ok': chk = {'status': 'unreadable' if st in ('unreadable', 'http_403', 'http_429') else 'fetch_failed', 'how': None, 'note': st}
            else:
                how = found(rec.get('raw', ''), text)
                if not how: chk = {'status': 'locator_not_on_page', 'how': None, 'note': ''}
                else:
                    chk['how'] = how
                    if rec.get('attribute') in ('mature_height', 'mature_spread'):
                        ok, why = size_ok(rec)
                        if not ok: chk = {'status': 'value_mismatch', 'how': how, 'note': why}
                        elif re.search(r'(?i)plant diameter|spacing|apart|space plants', rec.get('raw', '')): chk = {'status': 'not_a_size', 'how': how, 'note': 'a filter size class or a spacing, not a stated size'}
                    else:
                        ok, why = value_in_locator(rec)
                        if not ok: chk = {'status': 'value_not_in_locator', 'how': how, 'note': why}
        rec['check'] = chk; out.append(rec)
        tally[chk['status']] = tally.get(chk['status'], 0) + 1
    (R / 'verified.json').write_text(json.dumps(out, ensure_ascii=False, indent=0))
    print('records', len(out), tally, file=sys.stderr)


if __name__ == '__main__':
    main()
