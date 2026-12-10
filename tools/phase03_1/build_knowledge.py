"""Phase 03.1 · build the knowledge seed of the Mix Development Engine (data/knowledge/seed.json).

    python3 -I tools/phase03_1/build_knowledge.py            # rebuild from the inputs; prints the counts
    python3 -I tools/phase03_1/build_knowledge.py --check    # rebuild in memory and compare with the committed seed

A MIGRATION, not a new plant library. Inputs, all read-only:

  1. the PUBLIC copy of the Knowledge Workspace base (repo kaiyankay/Generative-Planting, knowledge/data/seed.json):
     the ten planting-db plants and their claims, the survey candidates of 2026-11-14, the plant relations, the
     Detroit recipes (roles per recipe), the Robertson 1929 leads and the Metro Vancouver water records.
     Path: --old-seed, default ../Generative-Planting-knowledge-public/knowledge/data/seed.json
  2. data/knowledge/src/composition_structures.json  role structures paraphrased from the course deck
  3. data/knowledge/src/survey_candidates_2026-11-30.json  anonymised candidate names of the newer survey export
  4. data/knowledge/src/value_typing.json  typed readings of a few free-text values, by claim id

R1: the regional supplement (Great Plant Picks, Grow Green Guide, ...) is NOT part of this file any more. Its licence is not
settled, so it is built as a private layer (tools/phase03_1/make_supplement.py -> data/knowledge/private/) that the engine
reads when present (data/knowledge/layers.json). This seed is the public base and works on its own.

R1: an entity that the old base holds twice (a survey candidate and a recipe taxon of the same species name) is merged into
one; the dropped id is kept in `idAliases` and in the entity's `mergedIds`, so that older references still resolve.

Idempotent: the same inputs give the same file, byte for byte, and the same knowledgeRevision. Record ids are kept, so a
personal layer made on one build still points at the same records after a rebuild. Nothing is fetched from a network.
The restricted material of the old base (Robertson rows, Metro Vancouver verbatim quotes) is not in its public copy and
therefore not here either. Raw survey responses are never read by this script.
"""
import argparse, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, "data", "knowledge", "src")
OUT = os.path.join(ROOT, "data", "knowledge", "seed.json")
REPORT = os.path.join(ROOT, "data", "knowledge", "build_report.json")
OLD_DEFAULT = os.path.normpath(os.path.join(ROOT, "..", "Generative-Planting-knowledge-public", "knowledge", "data", "seed.json"))

RELATION_PREDICATES = {"companion", "co_listed", "layered_under", "competes"}
RECIPE_PREDICATES = {"fills_role", "has_role"}
PLANT_LAYERS = {"planting-db plant": "profiled", "Detroit model taxon": "recipe_only", "Phase 02A taxon": "recipe_only", "survey candidate": "candidate", "planting-db kg": "cultivar_label"}
FORM = {"growth_form:tree": "tree", "growth_form:shrub": "shrub", "growth_form:fern": "fern", "growth_form:herbaceous_perennial": "forb"}
ORIGIN = {"origin:native_bc_west_of_cascades": "native to BC west of the Cascades", "origin:native_north_america": "native to North America", "origin:non_native": "non-native"}


def sha(path):
    h = hashlib.sha256(); h.update(open(path, "rb").read()); return h.hexdigest()


def load(path, need=True):
    if not os.path.exists(path):
        if need: sys.exit(f"missing input: {path}")
        return None
    return json.load(open(path, encoding="utf-8"))


def claim_from_record(r):
    ref = (r.get("sourceRefs") or [{}])[0]; ctx = r.get("context") or {}
    return {
        "id": r["id"], "subject": r["subjects"][0] if r.get("subjects") else None, "subjects": r.get("subjects") or [], "objects": r.get("objects") or [],
        "field": r["predicate"], "value": r.get("value"), "statement": r.get("statement"),
        "place": ctx.get("place"), "context": {"text": ctx.get("text"), "time": ctx.get("time") or [], "conditions": ctx.get("conditions") or [], "cultivar": ctx.get("cultivar"), "scope": ctx.get("scope") or "source"},
        "source": {"id": ref.get("sourceId"), "type": ref.get("sourceType"), "url": ref.get("url"), "accessed": ref.get("accessed"), "also": [x.get("sourceId") for x in (r.get("sourceRefs") or [])[1:]]},
        "evidenceStatus": r.get("evidenceStatus"), "active": bool(r.get("active", True)), "knowledgeKind": r.get("knowledgeKind"), "confidence": r.get("confidence"),
        "origin": "seed", "layer": r.get("layer"), "legacyRef": r.get("legacyRef"),
    }


def build(old_path):
    old = load(old_path); structures = load(os.path.join(SRC, "composition_structures.json"))
    supplement = {"sources": [], "plants": [], "claims": [], "places": []}   # R1: built as a private layer, see make_supplement.py
    typing = load(os.path.join(SRC, "value_typing.json"), need=False) or {"claims": {}}
    survey = load(os.path.join(SRC, "survey_candidates_2026-11-30.json"), need=False) or {"candidates": []}
    region = load(os.path.join(ROOT, "data", "main-mall", "region.json"))
    ent = {e["id"]: e for e in old["entities"]}
    rel_by = {}
    for r in old["relations"]: rel_by.setdefault((r["predicate"], r["from"]), []).append(r)

    # ---- places: the old place tree, plus the places the region preset adds -------------------------------------------
    places = [{"id": e["id"], "name": e["name"], "parent": e.get("parent") if str(e.get("parent", "")).startswith("place:") else None} for e in old["entities"] if e.get("facet") == "place"]
    for p in region["places"].get("added", []) + supplement.get("places", []):
        if not any(q["id"] == p["id"] for q in places): places.append({"id": p["id"], "name": p["name"], "parent": p.get("parent")})

    # ---- plants ----------------------------------------------------------------------------------------------------
    plants, skipped_entities = [], {}
    for e in old["entities"]:
        if e["type"] not in ("plant", "cultivar"): skipped_entities[e["type"]] = skipped_entities.get(e["type"], 0) + 1; continue
        profile = PLANT_LAYERS.get(e["layer"], "other"); le = (e.get("legacy") or {}).get("entity") or {}
        form = basis = None
        for r in rel_by.get(("is_growth_form", e["id"]), []): form, basis = FORM.get(r["to"]), "planting-db growth form (rule M29)"
        if not form and e.get("plantType"): form, basis = e["plantType"], e.get("plantTypeBasis")
        origin_status = None
        for r in rel_by.get(("has_origin", e["id"]), []): origin_status = ORIGIN.get(r["to"], r["to"])
        parent = None
        for r in rel_by.get(("cultivar_of", e["id"]), []): parent = r["to"]
        rank = "cultivar" if e["type"] == "cultivar" or e.get("cultivar") else "genus_or_unresolved" if "not given" in e["name"] or "spp." in e["name"] or "unspecified" in e["name"] or "unresolved" in e["name"] else "species"
        plants.append({
            "id": e["id"], "name": e["name"], "scientificName": e.get("scientificName") or (e["name"] if rank == "species" else None), "cultivar": e.get("cultivar"), "taxonRank": rank,
            "commonNames": [e["commonName"]] if e.get("commonName") else [], "aliases": e.get("aliases") or [], "family": le.get("family"),
            "growthForm": form, "growthFormBasis": basis, "originStatus": origin_status, "originStatusBasis": "planting-db entity (E-Flora BC / source review); an origin, not a suitability" if origin_status else None,
            "cultivarOf": parent, "status": e.get("status"), "profile": profile, "layer": e["layer"], "origin": "seed",
            "note": e.get("note"), "legacyRef": e.get("legacyRef"),
        })
    # ---- claims, relations, recipes --------------------------------------------------------------------------------
    claims, relations, recipe_rows, role_rows, dropped = [], [], [], [], {}
    plant_ids = {p["id"] for p in plants}
    for r in old["records"]:
        p = r["predicate"]
        if p in RELATION_PREDICATES:
            d = (r.get("value") or {}).get("data") or {}; ref = (r.get("sourceRefs") or [{}])[0]; ctx = r.get("context") or {}
            relations.append({"id": r["id"], "type": p, "a": r["subjects"][0], "b": r["objects"][0], "direction": d.get("direction"), "statement": r.get("statement"), "place": ctx.get("place"), "contextText": ctx.get("text"),
                              "source": {"id": ref.get("sourceId"), "type": ref.get("sourceType"), "url": ref.get("url"), "accessed": ref.get("accessed")}, "evidenceStatus": r.get("evidenceStatus"), "active": bool(r.get("active", True)), "basis": "recorded", "origin": "seed", "legacyRef": r.get("legacyRef")})
        elif p == "fills_role": recipe_rows.append(r)
        elif p == "has_role": role_rows.append(r)
        else: claims.append(claim_from_record(r))
    recipes = []
    for e in old["entities"]:
        if e["type"] != "planting_system": continue
        roles = [{"id": x["id"], "name": x.get("roleName") or x["name"], "kind": "drawing_role", "note": x.get("note")} for x in old["entities"] if x["type"] == "role" and x.get("system") == e["id"]]
        role_ids = {x["id"] for x in roles}
        members = [{"plantId": r["subjects"][0], "roleId": r["objects"][0], "recordId": r["id"], "legendCode": ((r.get("value") or {}).get("data") or {}).get("legendCode"), "ecologicalRole": ((r.get("value") or {}).get("data") or {}).get("ecologicalRole")} for r in recipe_rows if r["objects"] and r["objects"][0] in role_ids]
        srcs = sorted({x.get("sourceId") for r in recipe_rows if r["objects"] and r["objects"][0] in role_ids for x in r.get("sourceRefs") or []})
        recipes.append({"id": e["id"], "name": e["name"], "kind": "recorded_recipe", "place": "place:detroit", "version": e.get("version"), "style": e.get("style"), "sourceIds": srcs, "roles": roles, "members": members, "proportions": None,
                        "note": "Roles are the legend grouping of this plan (how a taxon is drawn there), not ecological roles and not a property of the species. Proportions are not recorded. Evidence of how a composition was organised in Detroit; not evidence that any member suits Vancouver.", "origin": "seed"})
    # relations of the old base that the engine derives on demand or does not use
    for r in old["relations"]: dropped[r["predicate"] + " (" + str(r.get("formation")) + ")"] = dropped.get(r["predicate"] + " (" + str(r.get("formation")) + ")", 0) + 1

    # ---- sources ---------------------------------------------------------------------------------------------------
    sources = [{"id": s["id"], "title": s.get("title") or s.get("name") or ("anonymous survey response " + s["id"].split("-")[-1] if s["id"].startswith("survey-r") else s["id"]), "url": s.get("url"), "licence": s.get("licence") or s.get("license"), "type": s.get("type") or s.get("source_type"), "layer": s.get("layer"), "origin": "seed"} for s in old["sources"]]
    known = {s["id"] for s in sources}
    for s in structures["sources"] + supplement.get("sources", []) + region.get("sources", []):
        if s["id"] in known:
            i = next(k for k, x in enumerate(sources) if x["id"] == s["id"]); sources[i] = {**sources[i], **{k: v for k, v in s.items() if v is not None}}
        else: sources.append({**s, "origin": "seed"}); known.add(s["id"])

    # ---- regional supplement (this phase) --------------------------------------------------------------------------
    for p in supplement.get("plants", []):
        if p["id"] in plant_ids:
            i = next(k for k, x in enumerate(plants) if x["id"] == p["id"])
            plants[i] = {**plants[i], **{k: v for k, v in p.items() if v is not None and k not in ("id", "aliasesAdd")}, "aliases": plants[i].get("aliases", []) + [x for x in p.get("aliasesAdd", []) if x not in plants[i].get("aliases", [])], "status": "established" if plants[i]["status"] == "candidate" else plants[i]["status"],
                         "profile": "regional_supplement" if plants[i]["profile"] in ("candidate", "recipe_only", "other") else plants[i]["profile"], "promotedFrom": plants[i]["profile"]}
        else: plants.append({"aliases": [], "commonNames": [], "cultivar": None, "family": None, "originStatus": None, "originStatusBasis": None, "cultivarOf": None, "status": "established", "profile": "regional_supplement", "layer": "Phase 03.1 regional supplement", "origin": "seed", "note": None, "legacyRef": None, **p}); plant_ids.add(p["id"])
    have = {c["id"] for c in claims}
    for c in supplement.get("claims", []):
        if c["id"] in have: sys.exit("supplement claim id already exists: " + c["id"])
        if c["subject"] not in plant_ids: sys.exit("supplement claim on unknown plant: " + c["subject"])
        if c["source"]["id"] not in known: sys.exit("supplement claim with unknown source: " + str(c["source"]["id"]))
        claims.append({"subjects": [c["subject"]], "objects": [], "context": {"text": None, "time": [], "conditions": [], "cultivar": None, "scope": "source"}, "evidenceStatus": "unverified", "active": True, "knowledgeKind": "attribute", "confidence": None, "origin": "seed", "layer": "Phase 03.1 regional supplement", "legacyRef": None, **c}); have.add(c["id"])

    # ---- one entity per species name (R1, finding A5) --------------------------------------------------------------------
    rank_of = {"profiled": 0, "regional_supplement": 1, "recipe_only": 2, "cultivar_label": 3, "candidate": 4, "other": 5}
    groups, id_alias, merged = {}, {}, []
    for p in plants:
        if p["taxonRank"] != "species" or p.get("cultivar"): continue
        groups.setdefault((p.get("scientificName") or p["name"]).strip().lower(), []).append(p)
    for key, grp in sorted(groups.items()):
        if len(grp) < 2: continue
        grp.sort(key=lambda p: (0 if p["status"] == "established" else 1, rank_of.get(p["profile"], 9), p["id"])); keep = grp[0]
        for d in grp[1:]:
            id_alias[d["id"]] = keep["id"]
            keep["aliases"] = keep.get("aliases", []) + [a for a in d.get("aliases", []) if a not in keep.get("aliases", [])]
            keep["commonNames"] = keep.get("commonNames", []) + [a for a in d.get("commonNames", []) if a not in keep.get("commonNames", [])]
            for k in ("family", "growthForm", "growthFormBasis", "originStatus", "originStatusBasis"):
                if keep.get(k) is None and d.get(k) is not None: keep[k] = d[k]
            keep["mergedIds"] = keep.get("mergedIds", []) + [d["id"]]
            keep["note"] = ((keep.get("note") + " " if keep.get("note") else "") + f"Merged with the {d['layer']} entity {d['id']} of the same species name; its records now point here.")
            merged.append({"kept": keep["id"], "dropped": d["id"], "name": keep["name"], "droppedLayer": d["layer"]})
        plants[:] = [p for p in plants if p["id"] not in id_alias]
    plant_ids = {p["id"] for p in plants}
    fix = lambda i: id_alias.get(i, i)
    for c in claims:
        if c["subject"] in id_alias: c["legacySubject"] = c["subject"]
        c["subject"] = fix(c["subject"]); c["subjects"] = [fix(x) for x in c["subjects"]]; c["objects"] = [fix(x) for x in c["objects"]]
    for r in relations: r["a"], r["b"] = fix(r["a"]), fix(r["b"])
    for r in recipes:
        for m in r["members"]: m["plantId"] = fix(m["plantId"])
    names_seen = {}
    for p in plants:
        k = p["name"].strip().lower()
        if k in names_seen: sys.exit(f"two entities share the name {p['name']!r}: {names_seen[k]} and {p['id']}")
        names_seen[k] = p["id"]
    # ---- typed readings of free-text values (R1): added beside the value, never instead of it ---------------------------
    by_id = {c["id"]: c for c in claims}
    for cid, t in typing["claims"].items():
        if cid not in by_id: sys.exit("value_typing.json names a claim that is not in the base: " + cid)
        by_id[cid]["typed"] = {**t, "by": "data/knowledge/src/value_typing.json"}

    # ---- newer survey export: names only, as discovery records ---------------------------------------------------------
    alias = {}
    for p in plants:
        for n in [p["name"], p.get("scientificName")] + p.get("aliases", []) + p.get("commonNames", []):
            if n: alias.setdefault(n.strip().lower(), p["id"])
    survey_new = []
    for c in survey.get("candidates", []):
        pid = c.get("entityId") or alias.get(c["displayName"].strip().lower()) or alias.get(c["key"].strip().lower())
        if not pid:
            pid = "cand:" + c["slug"]
            if pid not in plant_ids:
                plants.append({"id": pid, "name": c["displayName"], "scientificName": c.get("scientificName"), "cultivar": None, "taxonRank": c.get("taxonRank") or "unreviewed", "commonNames": [], "aliases": [c["key"]], "family": None, "growthForm": None, "growthFormBasis": None,
                               "originStatus": None, "originStatusBasis": None, "cultivarOf": None, "status": "candidate", "profile": "candidate", "layer": "survey candidate 2026-11-30", "origin": "seed", "note": "named by a survey respondent; identity not reviewed; nothing else is known here", "legacyRef": None}); plant_ids.add(pid); survey_new.append(pid)
        claims.append({"id": f"survey30:{c['slug']}", "subject": pid, "subjects": [pid], "objects": [], "field": "survey_mention", "value": {"kind": "quantitative", "data": {"mentions": c["mentions"], "respondentRoles": c["roles"]}}, "statement": f"Named {c['mentions']} time(s) in the plant lists of the survey export of 2026-11-30 (16 anonymous responses). A mention is a discovery record: it is not a recommendation, not a verified attribute and not the current user's preference.",
                       "place": None, "context": {"text": "anonymous survey, hypothetical plant lists; aggregate of names only", "time": [], "conditions": [], "cultivar": None, "scope": "source"}, "source": {"id": "survey", "type": "survey", "url": None, "accessed": "2026-11-30", "also": []},
                       "evidenceStatus": "unreviewed", "active": True, "knowledgeKind": "list_membership", "confidence": None, "origin": "seed", "layer": "survey candidate 2026-11-30", "legacyRef": None})

    predicates = dict(old["predicates"]); predicates["survey_mention"] = {"label": "Named in the survey (aggregate)", "group": "practice", "note": "discovery record, not a preference of the current user"}
    predicates["regional_selection"] = {"label": "Selected by a regional programme", "group": "place", "note": "a regional list chose this plant for its region; not a statement about any one site"}
    for k, v in supplement.get("predicates", {}).items(): predicates[k] = v

    for lst, key in ((plants, "id"), (claims, "id"), (relations, "id"), (recipes, "id"), (sources, "id"), (places, "id")): lst.sort(key=lambda x: x[key])
    seed = {
        "format": "planting-intelligence/knowledge-seed", "version": "1.1.0",
        "meta": {"builtBy": "tools/phase03_1/build_knowledge.py",
                 "inputs": {"oldBase": {"repo": "kaiyankay/Generative-Planting", "file": "knowledge/data/seed.json", "copy": old["meta"].get("copy"), "baseVersion": old["meta"].get("baseVersion"), "sha256": sha(old_path), "plantingDbSha": old["meta"]["plantingDb"]["sha"]},
                            "compositionStructures": sha(os.path.join(SRC, "composition_structures.json")),
                            "valueTyping": sha(os.path.join(SRC, "value_typing.json")) if os.path.exists(os.path.join(SRC, "value_typing.json")) else None,
                            "surveyCandidates": sha(os.path.join(SRC, "survey_candidates_2026-11-30.json")) if os.path.exists(os.path.join(SRC, "survey_candidates_2026-11-30.json")) else None},
                 "note": "Read-only PUBLIC base of the Mix Development Engine. Optional knowledge layers (data/knowledge/layers.json) are added to it in memory when their files are present; a user's additions live in a separate, versioned delta (src/mix/store.js). Neither changes this file."},
        "places": places, "sources": sources, "predicates": predicates, "plants": plants, "claims": claims, "relations": relations, "recipes": recipes, "idAliases": dict(sorted(id_alias.items())),
        "structures": structures["structures"], "structureNote": structures["note"], "fillVocabulary": structures["fillVocabulary"],
    }
    body = json.dumps({k: seed[k] for k in seed if k != "meta"}, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    seed["meta"]["knowledgeRevision"] = "kb-" + hashlib.sha256(body.encode("utf-8")).hexdigest()[:12]

    def cnt(lst, key):
        out = {}
        for x in lst: out[str(key(x))] = out.get(str(key(x)), 0) + 1
        return dict(sorted(out.items()))
    report = {
        "knowledgeRevision": seed["meta"]["knowledgeRevision"], "inputs": seed["meta"]["inputs"],
        "before": {"oldBase": {"entities": len(old["entities"]), "entitiesByType": cnt(old["entities"], lambda e: e["type"]), "records": len(old["records"]), "recordsActive": sum(1 for r in old["records"] if r.get("active", True)), "relations": len(old["relations"]), "sources": len(old["sources"]), "datasets": len(old.get("datasets", [])), "aiChecks": len(old.get("aiChecks", {}))},
                   "supplement": "not in the seed since R1: a private layer, see make_supplement.py", "structures": len(structures["structures"]), "surveyCandidateNames": len(survey.get("candidates", []))},
        "after": {"plants": len(plants), "plantsByProfile": cnt(plants, lambda p: p["profile"]), "plantsByForm": cnt(plants, lambda p: p["growthForm"]), "claims": len(claims), "claimsActive": sum(1 for c in claims if c["active"]), "claimsByLayer": cnt(claims, lambda c: c["layer"]), "claimsByField": cnt(claims, lambda c: c["field"]), "claimsByPlace": cnt(claims, lambda c: c["place"]),
                  "relations": len(relations), "relationsByType": cnt(relations, lambda r: r["type"] + (" (retired)" if not r["active"] else "")), "recipes": len(recipes), "recipeMembers": sum(len(r["members"]) for r in recipes), "recipeRoles": sum(len(r["roles"]) for r in recipes), "structures": len(structures["structures"]), "sources": len(sources), "places": len(places), "newSurveyCandidates": survey_new, "mergedDuplicates": merged, "typedValues": len(typing["claims"])},
        "mapping": {"records -> claims": len(old["records"]) - len(relations) - len(recipe_rows) - len(role_rows), "records -> relations": len(relations), "records -> recipe members (fills_role)": len(recipe_rows), "records -> recipe roles (has_role)": len(role_rows)},
        "notMigrated": {"entities": {**skipped_entities, "why": "ontology concepts, datasets, topics and roles are not plant entities; concept labels stay on each claim value (value_label), recipe roles are inside each recipe"},
                        "relationsOfTheOldBase": {**dict(sorted(dropped.items())), "why": "ontology hierarchy and the rule-derived links (KG-R1/R2/R4/R5 height bands, suited_for, occupies_layer) are not copied: this engine derives relations from the claims on demand, with their supporting ids; growth form, origin and cultivar_of are read into the plant entity"},
                        "aiChecks": "an earlier model's reading of each source; not verification and not used by the engine",
                        "datasets": "Robertson 1929 rows are restricted and absent from the public copy; the 38 per-plant leads are kept as claims (has_observation)",
                        "personalLayer": "the old workspace keeps personal records in each browser (IndexedDB); none exists in any repository, so none was migrated. A workspace file exported from the old page can be read by src/mix/store.js importLegacyWorkspace()."},
    }
    return seed, report


def dump(o):
    return json.dumps(o, ensure_ascii=False, indent=1, sort_keys=False) + "\n"


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--old-seed", default=OLD_DEFAULT); ap.add_argument("--check", action="store_true"); a = ap.parse_args()
    seed, report = build(a.old_seed)
    if a.check:
        same = os.path.exists(OUT) and open(OUT, encoding="utf-8").read() == dump(seed)
        print("seed.json is", "identical to a fresh build" if same else "DIFFERENT from a fresh build", "·", seed["meta"]["knowledgeRevision"]); sys.exit(0 if same else 1)
    open(OUT, "w", encoding="utf-8").write(dump(seed)); open(REPORT, "w", encoding="utf-8").write(dump(report))
    print(seed["meta"]["knowledgeRevision"], "·", os.path.getsize(OUT), "bytes"); print(json.dumps(report["after"], ensure_ascii=False)[:1400])


if __name__ == "__main__":
    main()
