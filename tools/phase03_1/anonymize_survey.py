"""Phase 03.1 · reduce the PRIVATE survey candidate export to an anonymous list of names.

    python3 -I tools/phase03_1/anonymize_survey.py /path/to/plant_candidates-2026-11-30.json

Reads the private export where the user keeps it (never inside this repository) and writes
data/knowledge/src/survey_candidates_2026-11-30.json with, per candidate key: the name as displayed, how many times it was
named and in which respondent-given role. NOT written: response ids, timestamps, the reasons respondents typed, the notes
they attached, who listed what together. The output is a discovery list: names are as typed and not botanically reviewed.
"""
import hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, "data", "knowledge", "src", "survey_candidates_2026-11-30.json")
ALLOWED_CANDIDATE_KEYS = {"key", "slug", "displayName", "mentions", "roles", "reviewStatus"}


def slug(s):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s.lower())).strip("-") or "x" + hashlib.sha256(s.encode("utf-8")).hexdigest()[:8]


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    src = os.path.abspath(sys.argv[1])
    if src.startswith(ROOT + os.sep) and os.sep + "private-inputs" + os.sep not in src: sys.exit("refusing: the private export must not be kept inside the repository (private-inputs/ is the one ignored place)")
    d = json.load(open(src, encoding="utf-8")); out = []
    for c in d["candidates"]:
        rp, rr = c["respondent_provided"], c.get("researcher_reviewed") or {}
        out.append({"key": c["key"], "slug": slug(c["key"]), "displayName": rr.get("reviewed_name") or rr.get("display_name") or c["key"], "mentions": int(rp["mentions"]), "roles": dict(sorted((rp.get("roles") or {}).items())), "reviewStatus": rr.get("status")})
    for c in out: assert set(c) <= ALLOWED_CANDIDATE_KEYS
    out.sort(key=lambda c: c["slug"])
    doc = {"format": "planting-intelligence/survey-candidates", "version": "1.0.0", "export": "2026-11-30 (UTC)", "responses": d.get("responses"), "candidateKeys": len(out), "mentions": sum(c["mentions"] for c in out),
           "note": "Names as typed by anonymous respondents, with counts only. Not reviewed botanically, not co-planting evidence, not anyone's stored preference. Reasons, notes, response ids and dates stay in the private export.", "candidates": out}
    json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1); print(len(out), "candidate keys,", doc["mentions"], "mentions ->", os.path.relpath(OUT, ROOT))


if __name__ == "__main__":
    main()
