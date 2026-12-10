"""Phase 03.1 R1 · the practice notes of the newer survey export, as a PRIVATE knowledge layer.

    python3 -I tools/phase03_1/make_survey_experience.py /path/to/responses-2026-11-30.csv

The public seed holds the newer export as names and counts only. Some responses also carry a note from practice (question D2:
what the respondent knows about one plant from use). Such a note is experience, and experience is what the survey was for;
it is also a respondent's own sentence. So it is migrated in two steps, and only the first is done here:

  1. PRIVATE, now: for each note that the public base does not hold yet, a PARAPHRASE (hand-written, kept in
     data/knowledge/private/src/survey_experience_paraphrases.json) becomes one claim of the private layer
     data/knowledge/private/survey_experience.layer.json: field practitioner_experience, status respondent_reported, the
     respondent's role class (practitioner or student) and the basis they ticked. No response id, no date, no original sentence.
     The script checks each paraphrase against the export, so that nothing is attached to a note that is not there.
  2. PUBLIC, later, by the researcher: review the wording, then move the layer's claims into the public build.

The engine shows such a claim with the plant as SOMEONE ELSE'S experience: never as the current user's observation, never
as a preference, never as a fact about the species. Reads the export where the user keeps it; never inside the repository.
"""
import csv, hashlib, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PRIVATE = os.path.join(ROOT, "data", "knowledge", "private")
TABLE = os.path.join(PRIVATE, "src", "survey_experience_paraphrases.json")
OUT = os.path.join(PRIVATE, "survey_experience.layer.json")
BASIS = {"Used in my own project": "used in their own project", "Observed in person": "observed in person", "Read or learned from another source": "read or learned from another source", "A combination of these": "a combination of use, observation and reading"}


def slug(s):
    return re.sub(r"-+", "-", re.sub(r"[^a-z0-9]+", "-", s.lower())).strip("-")


def main():
    if len(sys.argv) < 2: sys.exit(__doc__)
    src = os.path.abspath(sys.argv[1])
    if src.startswith(ROOT + os.sep): sys.exit("refusing: the private export must not be kept inside the repository")
    rows = list(csv.DictReader(open(src, encoding="utf-8-sig"))); table = json.load(open(TABLE, encoding="utf-8")); claims = []
    for n in table["notes"]:
        hit = [r for r in rows if r["d2_plant"].strip().lower() == n["plantAsTyped"].lower() and r["d2"].strip()]
        if len(hit) != 1: sys.exit(f"paraphrase for {n['plantAsTyped']!r}: expected exactly one such note in the export, found {len(hit)}")
        r = hit[0]; role = "a practising landscape designer" if "Landscape designer" in r["a1"] else "a student"
        claims.append({"id": "survey30:experience:" + slug(n["plantAsTyped"]), "subject": n["entityId"], "subjects": [n["entityId"]], "objects": [], "field": "practitioner_experience",
                       "value": {"kind": "qualitative", "data": {"aspects": n.get("aspects", []), "respondentRole": role, "basis": BASIS.get(r["d2_basis"].strip(), "not stated")}},
                       "statement": n["paraphrase"], "place": "place:vancouver",
                       "context": {"text": "anonymous survey, export of 2026-11-30; paraphrased; one respondent's experience", "time": [], "conditions": n.get("conditions", []), "cultivar": None, "scope": "source"},
                       "source": {"id": "survey", "type": "survey", "url": None, "accessed": "2026-11-30", "also": []}, "evidenceStatus": "respondent_reported", "active": True, "knowledgeKind": "observation", "confidence": None,
                       "origin": "layer", "layer": "survey experience 2026-11-30", "legacyRef": None, "review": "paraphrase written 2026-11-30; wording not yet reviewed by the researcher"})
    doc = {"format": "planting-intelligence/knowledge-layer", "version": "1.0.0", "id": "survey-experience-2026-11-30", "title": "survey experience 2026-11-30", "visibility": "private",
           "licence": "survey responses collected by the researcher; paraphrased; publication awaits the researcher's review of the wording",
           "note": "Practice notes of the newer survey export that the public base does not hold, as paraphrases. Someone else's experience: not the current user's, not a fact about a species. " + table["alreadyInPublicBase"],
           "predicates": {"practitioner_experience": {"label": "Experience reported by a survey respondent (paraphrased)", "group": "practice", "note": "one person's experience in their context; not the current user's and not a fact about the species"}},
           "sources": [], "places": [], "plants": [], "claims": claims}
    body = json.dumps({k: doc[k] for k in ("plants", "claims", "predicates")}, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    doc["revision"] = "kl-" + hashlib.sha256(body.encode("utf-8")).hexdigest()[:12]
    json.dump(doc, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    assert not re.search(r"[0-9a-f]{8}-[0-9a-f]{4}-", json.dumps(doc)), "a response id leaked"
    print(doc["revision"], "·", len(claims), "experience claim(s) ->", os.path.relpath(OUT, ROOT), "· responses read:", len(rows), "· notes in the export:", sum(1 for r in rows if r["d2"].strip()), "· already in the public base: the notes of r01–r15")


if __name__ == "__main__":
    main()
