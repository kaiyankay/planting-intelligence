"""Knowledge Base Expansion · USDA NRCS Plant Guides and Fact Sheets (US public domain).

The PLANTS profile of a species lists its Plant Guide / Fact Sheet PDFs (PlantGuideUrls, FactSheetUrls). This reads the
profile already cached by fetch_usda.py, fetches each PDF once (raw bytes cached under tools/.cache/kb/nrcs/, git-ignored),
turns it into text with pypdf and writes tools/.cache/kb/nrcs_docs.json  {plantId: [{url, kind, symbol, text}]}.
Values are read from that text by extract_nrcs.py; nothing here interprets the documents.

Run:  /Users/kay/miniconda3/bin/python3 -I tools/kb/fetch_nrcs_docs.py      (needs pypdf)
"""
import json, sys, time, hashlib, urllib.parse, urllib.request
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import CACHE, UA, get

API = 'https://plantsservices.sc.egov.usda.gov/api/'
BASE = 'https://plants.sc.egov.usda.gov'
PDF_DIR = CACHE / 'nrcs'


def pdf_bytes(url):
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    f = PDF_DIR / (hashlib.sha256(url.encode()).hexdigest()[:24] + '.pdf')
    if f.exists(): return f.read_bytes() or None
    for attempt in range(3):
        time.sleep(0.4)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60) as r:
                b = r.read()
            if not b.startswith(b'%PDF'): b = b''
            f.write_bytes(b); return b or None
        except urllib.error.HTTPError as e:
            if e.code in (403, 404, 410): f.write_bytes(b''); return None
            time.sleep(2 * (attempt + 1))
        except Exception:
            time.sleep(2 * (attempt + 1))
    return None


def pdf_text(b):
    import io, pypdf
    try:
        r = pypdf.PdfReader(io.BytesIO(b))
        return '\n'.join((p.extract_text() or '') for p in r.pages)
    except Exception:
        return None


def main():
    U = json.loads((CACHE / 'usda.json').read_text())
    out = {}; n = 0
    for pid, u in U.items():
        if not u or not u.get('symbol'): continue
        prof = get(API + 'PlantProfile?symbol=' + urllib.parse.quote(u['symbol']), min_gap=0.12)
        if not prof: continue
        docs = []
        for kind, key in (('plant_guide', 'PlantGuideUrls'), ('fact_sheet', 'FactSheetUrls')):
            for path in prof.get(key) or []:
                if not path.lower().endswith('.pdf'): continue
                url = BASE + path
                b = pdf_bytes(url)
                t = pdf_text(b) if b else None
                if t and len(t) > 400: docs.append({'url': url, 'kind': kind, 'symbol': u['symbol'], 'text': t}); n += 1
        if docs: out[pid] = docs
    (CACHE / 'nrcs_docs.json').write_text(json.dumps(out, ensure_ascii=False))
    print('plants with an NRCS document:', len(out), 'documents:', n, file=sys.stderr)


if __name__ == '__main__':
    main()
