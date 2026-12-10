"""Phase 03.2 · checks and the one transformed file of the PUBLIC copy of this repository. Local; nothing is sent anywhere.

    python3 -I tools/phase03_2/public_release.py scan <git ref> [--base <public ref>]   exit 1 if the ref carries a trace
    python3 -I tools/phase03_2/public_release.py fixtures <git ref>                     the public proposal fixtures, to stdout
    python3 -I tools/phase03_2/public_release.py history <base>..<ref>                  every blob of every commit in the range

Why: the working branches hold, in files added since Phase 03.1, values and sentences taken from regional sources whose
licence is not settled (the private knowledge layers under data/knowledge/private/, git-ignored), and outputs computed from
them. Whether those short derived values may be published is the researcher's decision and has not been made. Until then the
public copy leaves them out. This script is how "leaves them out" is verified instead of assumed.

`scan` reads the private layers of THIS machine to know what to look for (it needs them: without them it refuses to say
"clean"), and looks at every text file of the ref that is new or changed since the public base for
    1  the id of a record of a private layer
    2  a sentence of a private layer (20 characters or more) that was not already public in the base
    3  a number next to the name of one of the restricted sources (a derived value with its attribution)
    4  a number with a unit next to a plant that only the private layers hold
and at the knowledge seed for records of the restricted sources that were not already public in the base.
It prints file names and counts, never the matched text.
"""
import glob, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PRIVATE = os.path.join(ROOT, "data", "knowledge", "private")
BASE_DEFAULT = "origin/feature/phase-02-2-claude-integration"          # the last commit that was public before Phase 03
LEGACY_SEED = "legacy/generative-planting/knowledge/data/seed.json"   # public since the Knowledge Workspace
BINARY = (".png", ".webp", ".jpg", ".jpeg", ".gif", ".glb", ".bin", ".woff2", ".ico", ".pdf", ".zip")
# files that name the patterns or the sources and hold no value of them
NAMES_ONLY = {"tools/phase03_2/public_release.py", "tools/phase03_2/make_public_branch.sh", "tools/phase03_1/make_public_branch.sh",
              "docs/phase-03-2/PUBLIC_RELEASE.md", "data/knowledge/seed.json"}
SOURCE = r"(gpp\d*|gg\d+|growgreen|grow green|great plant picks|greatplantpicks|eflora|e-flora|iscbc|mobot|missouri botanical|rhs)"
NUM = r"\d+(?:\.\d+)?"
MARK = "proposed 2026-11-29; value and licence not yet reviewed"       # the fixed note of every record of the regional supplement
NEAR = re.compile(r"\b" + SOURCE + r"\b[^\n]{0,80}?\b" + NUM + r"\s*(?:m|cm|ft|zones?|h|%)\b|\b\d+\.\d+\b[^\n]{0,40}?\b" + SOURCE + r"\b", re.I)
PAIR = re.compile(r"\[\s*['\"]" + SOURCE + r"['\"]\s*,\s*[\d.]+", re.I)


def git(*a, text=True):
    r = subprocess.run(["git", "-C", ROOT, *a], capture_output=True)
    return r.stdout.decode("utf-8", "replace") if text else r.stdout


def private():
    files = sorted(glob.glob(os.path.join(PRIVATE, "*.layer.json")))
    if not files:
        sys.exit("the private layers are not on this machine: this check cannot know what to look for, so it does not pass")
    ids, sentences, plants, names = set(), set(), set(), set()
    for p in files:
        d = json.load(open(p, encoding="utf-8"))
        for c in d.get("claims", []):
            ids.add(c["id"])
            for k in ("statement", "original"):
                v = c.get(k)
                if isinstance(v, str) and len(v) >= 20: sentences.add(v)
        for pl in d.get("plants", []):
            plants.add(pl["id"])
            if pl.get("name"): names.add(pl["name"])
    return ids, sentences, plants, names


def scan(ref, base):
    ids, sentences, plants, names = private()
    legacy = git("show", f"{base}:{LEGACY_SEED}")
    sentences = {s for s in sentences if s not in legacy}
    try: public_seed = json.loads(git("show", f"{ref}:data/knowledge/seed.json"))
    except ValueError: sys.exit("the ref has no readable data/knowledge/seed.json")
    public_ids = {p["id"] for p in public_seed["plants"]}; only = plants - public_ids; only_names = {n for n in names if not any(p.get("name") == n for p in public_seed["plants"])}
    plant_num = re.compile(r"(?:" + "|".join(re.escape(x) for x in sorted(only | only_names, key=len, reverse=True)) + r")[^\n]{0,60}?\b" + NUM + r"\s*(?:m|cm)\b", re.I) if only | only_names else None
    rows, files = [], [f for f in git("diff", "--name-only", "--diff-filter=AM", base, ref).split("\n") if f]
    for f in files:
        if f.lower().endswith(BINARY) or f in NAMES_ONLY: continue
        t = git("show", f"{ref}:{f}")
        a = sum(1 for i in ids if i in t); b = sum(1 for s in sentences if s in t); c = len(NEAR.findall(t)) + len(PAIR.findall(t)); d = len(plant_num.findall(t)) if plant_num else 0
        if a or b or c or d: rows.append((f, a, b, c, d))
    # the seed: nothing of a layer, and no record of a restricted source that the base did not already publish
    seed_bad = [c["id"] for c in public_seed["claims"] if c.get("origin") != "seed"]
    rx = re.compile(r"gpp|growgreen|grow green|great plant picks|greatplantpicks", re.I)
    seed_new = [c["id"] for c in public_seed["claims"] if rx.search(json.dumps(c, ensure_ascii=False)) and (c.get("statement") or "") not in legacy]
    images = [f for f in files if f.lower().endswith(BINARY) and not f.startswith("docs/phase-03-2/review/")]
    print(f"{ref}: {len(files)} files new or changed since {base} · looked for {len(ids)} private record ids, {len(sentences)} sentences, {len(only)} layer-only plants")
    for r in sorted(rows, key=lambda r: -sum(r[1:])): print("  TRACE  %-70s ids %d · sentences %d · source+number %d · plant+number %d" % r)
    if seed_bad: print(f"  TRACE  data/knowledge/seed.json holds {len(seed_bad)} record(s) that are not of the seed")
    if seed_new: print(f"  TRACE  data/knowledge/seed.json holds {len(seed_new)} record(s) of a restricted source that were not public before")
    for f in images: print(f"  IMAGE  {f}   (a picture added since the base cannot be read by this check: only docs/phase-03-2/review/, taken from the public site, is accepted)")
    ok = not (rows or seed_bad or seed_new or images)
    print("clean: no trace of the private layers in what is new since the public base" if ok else "NOT CLEAN")
    return ok


def fixtures(ref):
    """The proposal fixtures without anything of the private layers: only submissions whose plants and records the public seed holds."""
    ids, sentences, plants, _ = private()
    doc = json.loads(git("show", f"{ref}:tests/fixtures/mix-proposal-fixtures.json")); seed = json.loads(git("show", f"{ref}:data/knowledge/seed.json"))
    pub_plants = {p["id"] for p in seed["plants"]}; pub_claims = {c["id"] for c in seed["claims"]}
    keep, left = [], []
    for f in doc["fixtures"]:
        text = json.dumps(f, ensure_ascii=False); members = [m.get("plantId") for p in f["submission"]["proposals"] for m in p.get("members", [])]
        refs = set(re.findall(r'"([a-z0-9-]+:[a-z_]+:[a-z]+\d+)"', text))
        if all(m in pub_plants for m in members) and refs <= pub_claims and not any(i in text for i in ids) and not any(s in text for s in sentences): keep.append(f)
        else: left.append(f["id"])
    out = {"format": doc["format"], "label": doc["label"],
           "note": doc.get("note", "") + " PUBLIC COPY: the submissions that name plants or records of the local knowledge layers (" + ", ".join(left) + ") and the enrichment examples are left out; the complete file is in the private working copy.",
           "fixtures": keep, "enrichment": []}
    return json.dumps(out, indent=1, ensure_ascii=False) + "\n"


def history(rng, base):
    """Every blob reachable from the commits of the range: the same trace search, on all of history that would be pushed."""
    ids, sentences, _, _ = private(); legacy = git("show", f"{base}:{LEGACY_SEED}"); sentences = {s for s in sentences if s not in legacy}
    bad, n = [], 0
    for line in git("rev-list", "--objects", rng).split("\n"):
        sha, _, path = line.partition(" ")
        if not path or path.lower().endswith(BINARY): continue
        if git("cat-file", "-t", sha).strip() != "blob": continue
        t = git("cat-file", "-p", sha); n += 1
        if path == "data/knowledge/seed.json":          # the seed names the sources legitimately; it must hold no record of a layer
            if any(i in t for i in ids) or '"origin": "layer"' in t or MARK in t: bad.append(path)
            continue
        if path in NAMES_ONLY: continue
        if "data/knowledge/private/" in path or any(i in t for i in ids) or any(s in t for s in sentences) or NEAR.search(t) or PAIR.search(t): bad.append(path)
    paths = set(git("log", "--name-only", "--pretty=format:", rng).split("\n"))
    restricted = sorted(p for p in paths if re.search(r"regional_research_2026-11-29\.json|regional_supplement(\.r0)?\.json|data/knowledge/private/|qa-local/", p))
    print(f"{rng}: {n} text blobs in {len(git('rev-list', rng).split())} commit(s)")
    for p in sorted(set(bad)): print("  TRACE in history:", p)
    for p in restricted: print("  RESTRICTED PATH in history:", p)
    ok = not bad and not restricted
    print("history clean" if ok else "HISTORY NOT CLEAN")
    return ok


if __name__ == "__main__":
    a = sys.argv[1:]; base = a[a.index("--base") + 1] if "--base" in a else BASE_DEFAULT
    if len(a) >= 2 and a[0] == "scan": sys.exit(0 if scan(a[1], base) else 1)
    if len(a) >= 2 and a[0] == "fixtures": sys.stdout.write(fixtures(a[1])); sys.exit(0)
    if len(a) >= 2 and a[0] == "history": sys.exit(0 if history(a[1], base) else 1)
    sys.exit(__doc__)
