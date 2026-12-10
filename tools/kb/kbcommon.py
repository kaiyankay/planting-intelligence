"""Knowledge Base Expansion · shared helpers: paths, a polite cached HTTP reader, name parsing.

Every response a build reads is cached under tools/.cache/kb/ (git-ignored), keyed by URL. A rebuild therefore never needs
the network once the cache is filled, and the cache can be deleted at any time.
"""
import hashlib, json, re, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tools/.cache/kb'
SRC = ROOT / 'data/knowledge/src'
UA = 'PlantingKnowledgeBase/1.0 (academic landscape-design research prototype; non-commercial)'
_last = {}


def get(url, kind='json', min_gap=0.25, retries=3, headers=None):
    """GET with an on-disk cache keyed by URL. Returns parsed JSON, text, or None (404 / unreadable)."""
    CACHE.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(url.encode()).hexdigest()[:24]
    f = CACHE / (key + ('.json' if kind == 'json' else '.txt'))
    if f.exists():
        t = f.read_text(encoding='utf-8')
        if t == '__NONE__': return None
        return json.loads(t) if kind == 'json' else t
    host = urllib.parse.urlparse(url).netloc
    for attempt in range(retries):
        gap = time.time() - _last.get(host, 0)
        if gap < min_gap: time.sleep(min_gap - gap)
        _last[host] = time.time()
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/json' if kind == 'json' else '*/*', **(headers or {})})
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read().decode('utf-8', errors='replace')
            f.write_text(body, encoding='utf-8')
            return json.loads(body) if kind == 'json' else body
        except urllib.error.HTTPError as e:
            if e.code in (400, 404, 410):
                f.write_text('__NONE__'); return None
            time.sleep(2 * (attempt + 1))
        except Exception:
            time.sleep(2 * (attempt + 1))
    return None


def seed():
    return json.loads((ROOT / 'data/knowledge/seed.json').read_text())


def sha(obj):
    return hashlib.sha256(json.dumps(obj, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


HYBRID = re.compile(r'\s+[x×]\s+', re.I)


def parse_name(sci):
    """'Salvia x sylvestris' -> {'genus':'Salvia','epithet':'×sylvestris','infra':None,'binomial':'Salvia × sylvestris'};
    'Allium carinatum subsp. pulchellum' keeps the infraspecific rank. Returns None for genus-only or unresolved text."""
    if not sci: return None
    t = re.sub(r'\(.*?\)', '', sci).strip()
    t = HYBRID.sub(' × ', t)
    m = re.match(r"^([A-Z][a-z-]+)\s+(×\s*)?([a-z-]+)(?:\s+(subsp\.|var\.|ssp\.|f\.)\s+([a-z-]+))?", t)
    if not m: return None
    g, hyb, ep, rank, infra = m.groups()
    rank = 'subsp.' if rank == 'ssp.' else rank
    binom = f'{g} {"× " if hyb else ""}{ep}'
    return {'genus': g, 'epithet': ep, 'hybrid': bool(hyb), 'rank': rank, 'infra': infra, 'binomial': binom, 'full': binom + (f' {rank} {infra}' if infra else '')}


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
