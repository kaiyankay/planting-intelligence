#!/usr/bin/env python3
"""Knowledge Base Expansion · step 4: the PUBLIC knowledge layer data/knowledge/core_plant_traits.layer.json.

Reads only caches of openly licensed sources (tools/.cache/kb/) and the tracked public files; never a private layer.
Writes plants (identity patches and the listed additions), sources and claims in the existing knowledge-layer format, so the
product reads them through KnowledgeStore.load -> composeKnowledge -> plantFacts() with no other change.

Rules (each one is written into the claims it produces):
  P-1  a patch never overwrites a value the seed holds: it fills an empty common name, family, growth form, origin, cultivarOf
  P-2  a growth form is set only from a source: USDA PLANTS growth habit, or the lead of the plant's article, with the family
       for graminoids and ferns; the basis says which. No form is guessed from a name.
  P-3  a plant is 'established' only when its name matched the GBIF Backbone exactly (kb_taxa.json) and it has a growth form
  KB-L1  USDA shade tolerance Low -> full sun; Medium -> full sun, part shade; High -> part shade, shade (sun not stated)
  KB-W1  USDA drought tolerance High -> dry, average; Medium -> average; Low/None -> moist. Anaerobic tolerance High -> moist,
         wet; Medium -> moist. The moisture classes are the union. A reading of two tolerances, never a measured moisture need.
  KB-I1  a CULTIVAR inherits from its species, attribute by attribute, ONLY light, moisture, soil and pH, hardiness, leaf
         retention, growth season, nitrogen fixation, lifespan and drought tolerance, and only where it has no record of its own
         for that attribute. Height, spread, flower colour, flowering time, habit and form are NEVER inherited. Each inherited
         claim names the species claim it copies (inheritedFrom) and is marked knowledgeKind 'inherited_attribute'.
         Round 2: a species record of the research layer (horticultural_research.layer.json) may be inherited the same way,
         and a cultivar's own researched record of an attribute stops inheritance of that attribute.
  KB-S2  a new size (Wikipedia, NRCS, Urban Tree Database) is written only for a plant whose seed and earlier public layers hold
         no size of that kind: the engine reads "up to 30 cm" as 0.3 m, and a tertiary figure must not break the agreement (A-S1)
         of the sources the seed already holds. The same holds for a Wikipedia habit where the seed has a habit or form.
  KB-S3  (round 2) Wikipedia is auxiliary: where horticultural_research.layer.json holds a recorded size, light, moisture or
         habit/form of a plant, no Wikipedia value of that attribute is written, and no USDA rule reading (KB-L1 / KB-W1) of light
         or moisture either: a recorded value comes before a reading. Flowering and colour readings stay (they add months).
  KB-S1  a size outside the plausible band of its growth form (forb height > 3.5 m, tree spread > 40 m ...) is not taken;
         it is listed in tools/kb/out/qc.json for review. A band is a QC limit, never a value.

  python3 -I tools/kb/build_layer.py
"""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from kbcommon import ROOT, SRC, CACHE, seed, sha, slug

OUT = ROOT / 'data/knowledge/core_plant_traits.layer.json'
QC = ROOT / 'tools/kb/out'
LAYER_ID = 'core-plant-traits-2026-12-06'
TITLE = 'Core plant traits (open sources)'
ACCESSED = '2026-12-06'
FERN_FAMILIES = {'Dryopteridaceae', 'Aspleniaceae', 'Blechnaceae', 'Onocleaceae', 'Osmundaceae', 'Pteridaceae', 'Polypodiaceae', 'Athyriaceae', 'Thelypteridaceae', 'Dennstaedtiaceae', 'Woodsiaceae', 'Cystopteridaceae', 'Equisetaceae'}
GRAMINOID = {'Poaceae': 'grass', 'Cyperaceae': 'sedge', 'Juncaceae': 'grass', 'Typhaceae': 'grass', 'Sparganiaceae': 'grass'}
BAND_H = {'forb': 3.5, 'grass': 5, 'sedge': 3, 'bulb': 2.5, 'fern': 3, 'shrub': 15, 'tree': 120}
BAND_W = {'forb': 3, 'grass': 3, 'sedge': 3, 'bulb': 1, 'fern': 4, 'shrub': 15, 'tree': 40}
INHERIT_FIELDS = {'exposure', 'water_drainage', 'soil_type', 'hardiness_zone', 'active_growth_period', 'nitrogen_fixation', 'lifespan', 'drought_tolerance', 'resistances'}
LIGHT_LABEL = {'exposure:full_sun': 'Full sun', 'exposure:part_sun_part_shade': 'Part sun/part shade', 'exposure:filtered_shade': 'Filtered shade', 'exposure:shade': 'Shade', 'exposure:deep_shade': 'Deep shade'}

SOURCES = [
    {'id': 'usda_plants', 'title': 'USDA PLANTS Database', 'url': 'https://plants.usda.gov/', 'licence': 'US public domain (USDA policies: public domain information may be freely distributed or copied; credit requested: "USDA, NRCS. The PLANTS Database"). Read through the PLANTS web service, 2026-12-06.', 'type': 'database'},
    {'id': 'wikipedia', 'title': 'Wikipedia, the free encyclopedia (English)', 'url': 'https://en.wikipedia.org/', 'licence': 'CC BY-SA 4.0. Values are facts read from the article revision named in each claim (source.revid); the locator is a short quotation of that revision under the same licence, with attribution to the Wikipedia contributors. A tertiary source: it is cited, not treated as authoritative.', 'type': 'encyclopedia'},
    {'id': 'gbif', 'title': 'GBIF Backbone Taxonomy and GBIF occurrence index', 'url': 'https://www.gbif.org/', 'licence': 'GBIF Backbone Taxonomy CC BY 4.0 (GBIF Secretariat, https://doi.org/10.15468/39omei). Occurrence counts are read from the GBIF API; individual records keep their own licences (CC0 / CC BY / CC BY-NC), and only counts are kept here.', 'type': 'database'},
    {'id': 'vascan', 'title': 'VASCAN, the Database of Vascular Plants of Canada', 'url': 'https://data.canadensys.net/vascan/', 'licence': 'CC0 1.0 (Brouillet L., Desmet P., Coursol F., Meades S.J., Favreau M., Anions M., Bélisle P., Gendreau C., Shorthouse D. and contributors. Database of Vascular Plants of Canada).', 'type': 'database'},
    {'id': 'wcvp', 'title': 'World Checklist of Vascular Plants (via GBIF distributions)', 'url': 'https://doi.org/10.15468/6h8ucr', 'licence': 'CC BY 4.0 (Govaerts R. et al., WCVP, Royal Botanic Gardens, Kew). Read from the GBIF species distributions service; POWO itself refused automated access (bot challenge), so it was not read.', 'type': 'database'},
    {'id': 'usda_nrcs', 'title': 'USDA NRCS Plant Guides and Plant Fact Sheets', 'url': 'https://plants.usda.gov/', 'licence': 'US public domain (works of the US Government; credit: "USDA, NRCS. Plant Guide / Plant Fact Sheet", with the authors named in each document). The PDF linked from the species\' PLANTS profile was read; each claim names it and quotes the sentence.', 'type': 'government_guide'},
    {'id': 'usda_fs_utd', 'title': 'Urban Tree Database (USDA Forest Service, McPherson, van Doorn & Peper 2016, updated 2020)', 'url': 'https://doi.org/10.2737/RDS-2016-0005', 'licence': 'US Government data: "can be used without additional permissions or fees"; citation: McPherson, E. Gregory; van Doorn, Natalie S.; Peper, Paula J. 2016. Urban tree database. Fort Collins, CO: Forest Service Research Data Archive. Updated 21 January 2020. https://doi.org/10.2737/RDS-2016-0005', 'type': 'measurement_dataset'},
    {'id': 'cov_trees', 'title': 'City of Vancouver public trees (street and park trees)', 'url': 'https://opendata.vancouver.ca/explore/dataset/public-trees/', 'licence': 'Open Government Licence – Vancouver (attribution: "Contains information licensed under the Open Government Licence – Vancouver").', 'type': 'municipal'},
]

# KB-I1 copies values only from openly licensed sources and (round 2) from research-layer claims, which are cited fact by fact;
# a seed claim from MOBOT, RHS, OSU, GPP or E-Flora stays on its species
OPEN_SOURCES = {'usda_plants', 'usda_nrcs', 'usda_fs_utd', 'wikipedia', 'vascan', 'gbif', 'wcvp', 'cov_trees'}
TAG = {'usda_plants': 'usda', 'usda_fs_utd': 'utd', 'usda_nrcs': 'nrcs', 'wikipedia': 'wiki', 'vascan': 'vascan', 'gbif': 'gbif', 'wcvp': 'wcvp', 'cov_trees': 'cov'}


def claim(pid, field, n, src, value, statement, place, ctx_text, url, kind='attribute', conf=0.6, cultivar=None, scope='source', basis='recorded', extra=None, **srcx):
    c = {'id': f'{pid}:{field}:{TAG[src]}{n}', 'subject': pid, 'subjects': [pid], 'objects': [], 'field': field, 'value': value, 'statement': statement, 'place': place,
         'context': {'text': ctx_text, 'time': [], 'conditions': [], 'cultivar': cultivar, 'scope': scope}, 'source': {'id': src, 'type': next(s['type'] for s in SOURCES if s['id'] == src), 'url': url, 'accessed': ACCESSED, 'also': [], **srcx},
         'evidenceStatus': 'unverified', 'active': True, 'knowledgeKind': kind, 'confidence': conf, 'origin': 'layer', 'layer': TITLE, 'basis': basis}
    if extra: c.update(extra)
    return c


def fm(x):
    return f'{x:.2f}'.rstrip('0').rstrip('.')


def rng(d):
    lo, hi = d.get('min'), d.get('max')
    return f'{fm(hi)} m' if lo is None or lo == hi else f'{fm(lo)}–{fm(hi)} m'


def main():
    S = seed(); seedP = {p['id']: p for p in S['plants']}
    T = {x['plantId']: x for x in json.loads((SRC / 'kb_taxa.json').read_text())['plants']}
    U = json.loads((CACHE / 'usda.json').read_text())
    WV = json.loads((CACHE / 'wikipedia_values.json').read_text())
    WP = json.loads((CACHE / 'wikipedia.json').read_text())
    UV = json.loads((CACHE / 'utd_values.json').read_text()) if (CACHE / 'utd_values.json').exists() else {}
    NV = json.loads((CACHE / 'nrcs_values.json').read_text()) if (CACHE / 'nrcs_values.json').exists() else {}
    RG = json.loads((CACHE / 'regional.json').read_text())
    OLD = json.loads((ROOT / 'data/knowledge/usda_characteristics.layer.json').read_text())
    A = json.loads((SRC / 'kb_additions.json').read_text())
    oldf = defaultdict(set)
    for c in OLD['claims']: oldf[c['subject']].add(c['field'])
    seedf = defaultdict(set)
    for c in S['claims']: seedf[c['subject']].add(c['field'])
    # KB-S3 (round 2): Wikipedia is an auxiliary source. Where the per-plant research layer holds a recorded value of a size,
    # light, moisture or habit/form, no Wikipedia value of that attribute is written (it would only widen or break agreement)
    RESP = ROOT / 'data/knowledge/horticultural_research.layer.json'
    RES = json.loads(RESP.read_text()) if RESP.exists() else {'claims': [], 'sources': []}
    resf = defaultdict(set)
    for c in RES['claims']: resf[c['subject']].add(c['field'])
    AUX = {'mature_height', 'mature_spread', 'exposure', 'water_drainage', 'habit', 'form'}
    claims, plants, qc = [], {}, {'dropped_sizes': [], 'notes': []}

    # ---------------------------------------------------------------- identities: additions and patches
    species_by_name = {}
    for p in S['plants']:
        if p.get('taxonRank') == 'species' and p.get('scientificName'): species_by_name[p['scientificName'].lower()] = p['id']
    add_ids = {}
    for n in A['plants']:
        t = T['kb:' + slug(n)]
        if not t.get('resolved'): qc['notes'].append(f'addition {n}: not added, name not resolved ({t["why"]})'); continue
        if n.lower() in species_by_name or (t.get('acceptedName') or '').lower() in species_by_name: qc['notes'].append(f'addition {n}: already held as {species_by_name.get(n.lower()) or species_by_name.get(t["acceptedName"].lower())}'); continue
        pid = slug(n)
        if pid in seedP: pid = 'kb:' + pid
        add_ids['kb:' + slug(n)] = pid; species_by_name[n.lower()] = pid

    def pid_of(tid): return add_ids.get(tid, tid)

    def form_of(tid):
        t = T[tid]; u = U.get(tid) or {}; fam = t.get('family') or u.get('family'); hab = set(u.get('habits') or [])
        sp = (WP.get(tid) or {}).get('species'); lead = (sp['text'][:600] if sp else '').lower()
        if fam in FERN_FAMILIES: return 'fern', f'family {fam} (a fern family, GBIF Backbone)'
        if fam in GRAMINOID: return GRAMINOID[fam], f'family {fam} (GBIF Backbone): a graminoid' + (' (a rush, grouped with grasses as in the seed)' if fam == 'Juncaceae' else '')
        if re.search(r'\bbulb(ous)?\b|\bcorm\b|\bgeophyte\b', lead) and not hab & {'Tree', 'Shrub'}: return 'bulb', 'the lead of its Wikipedia article calls it bulbous / a geophyte'
        if hab:
            if hab & {'Tree'} and hab & {'Shrub', 'Subshrub'}:
                it, ish = lead.find(' tree'), lead.find(' shrub')
                if it >= 0 and (ish < 0 or it < ish): return 'tree', 'USDA PLANTS growth habit Tree/Shrub; the lead of its Wikipedia article calls it a tree first'
                return 'shrub', 'USDA PLANTS growth habit Tree/Shrub; the lead of its Wikipedia article calls it a shrub first, or does not say'
            if 'Tree' in hab: return 'tree', 'USDA PLANTS growth habit Tree'
            if hab & {'Shrub', 'Subshrub'}: return 'shrub', 'USDA PLANTS growth habit ' + '/'.join(sorted(hab & {'Shrub', 'Subshrub'}))
            if hab & {'Forb/herb'}: return 'forb', 'USDA PLANTS growth habit Forb/herb'
        m = re.search(r'\b(tree|shrub|subshrub|fern|perennial|herb|forb|wildflower|annual|biennial)\b', lead)
        if m: return ({'tree': 'tree', 'shrub': 'shrub', 'subshrub': 'shrub', 'fern': 'fern'}.get(m.group(1), 'forb')), f'the lead of its Wikipedia article ("{m.group(1)}")'
        return None, None

    def commons(tid):
        t = T[tid]; u = U.get(tid) or {}; out = []
        if u.get('common'): out.append(u['common'])
        for e in (t.get('vascan') or {}).get('english') or []: out.append(e)
        for pg in WV.get(tid) or []:
            for names, _ in pg['readings'].get('common', []): out += names
        sp = (WP.get(tid) or {}).get('species')
        if sp and sp['title'].lower() not in ((t.get('acceptedName') or '').lower(), t['parsed']['binomial'].lower()) and len(sp['title'].split()) <= 4 and not re.match(r'^[A-Z][a-z]+ [a-z]+$', sp['title']) and not sp['title'].startswith(t['parsed']['genus'] + ' ') and not re.search(r'×|\bsubsp\.|\bvar\.', sp['title']): out.insert(0, sp['title'])
        seen, res = set(), []
        for x in out:
            k = x.lower().strip()
            if k and k not in seen and len(res) < 5: seen.add(k); res.append(x.strip())
        return res

    def bc_origin(tid):
        v = (T[tid].get('vascan') or {}); b = v.get('bc')
        if not b: return None
        st = b.get('establishmentMeans') or b.get('occurrenceStatus')
        return {'native': 'native', 'introduced': 'non-native'}.get(st), st, v.get('url')

    for tid, t in T.items():
        if t['origin'] == 'addition' and tid not in add_ids: continue
        pid = pid_of(tid); base = seedP.get(pid); patch = {}
        rank_ok = t.get('resolved')
        if t['origin'] == 'addition':
            form, why = form_of(tid)
            o = bc_origin(tid)
            patch = {'id': pid, 'name': t['sci'], 'scientificName': t['sci'], 'cultivar': None, 'taxonRank': 'species', 'commonNames': commons(tid), 'aliases': [], 'family': t.get('family'), 'growthForm': form, 'growthFormBasis': why,
                     'originStatus': o[0] if o and o[0] else None, 'originStatusBasis': f'VASCAN: {o[1]} in British Columbia; an origin, not a suitability' if o and o[0] else None, 'cultivarOf': None,
                     'status': 'established' if form else 'candidate', 'profile': 'kb_core', 'layer': TITLE, 'origin': 'layer',
                     'note': 'added in the Knowledge Base Expansion round as a common Metro Vancouver / coastal Pacific Northwest landscape plant (data/knowledge/src/kb_additions.json); the selection is this project\'s, the attributes are the sources\''}
            if t.get('acceptedName') and t['acceptedName'].lower() != t['sci'].lower() and len(t['acceptedName'].split()) == 2: patch['aliasesAdd'] = [t['acceptedName']]
        elif rank_ok:
            if not base.get('commonNames') and not t.get('cultivar') and base.get('taxonRank') != 'cultivar':
                cn = commons(tid)
                if cn: patch['commonNames'] = cn
            if not base.get('family') and t.get('family'): patch['family'] = t['family']
            if not base.get('growthForm'):
                form, why = form_of(tid)
                if base.get('taxonRank') == 'cultivar' or t.get('cultivar'):
                    sp = base.get('cultivarOf') and seedP.get(base['cultivarOf'])
                    if sp and sp.get('growthForm'): form, why = sp['growthForm'], f'the growth form of its species {sp["name"]} (a growth form is the same for a cultivar)'
                if form: patch['growthForm'] = form; patch['growthFormBasis'] = why
            if base.get('taxonRank') == 'unreviewed':
                patch.update({'scientificName': t['sci'], 'taxonRank': 'species', 'name': t['sci']})
            if not base.get('originStatus') and base.get('taxonRank') != 'cultivar':
                o = bc_origin(tid)
                if o and o[0]: patch['originStatus'] = o[0]; patch['originStatusBasis'] = f'VASCAN: {o[1]} in British Columbia; an origin, not a suitability'
            if t.get('acceptedName') and base.get('taxonRank') == 'species' and t['acceptedName'].lower() != (t['parsed']['binomial'].lower()) and len(t['acceptedName'].split()) == 2: patch['aliasesAdd'] = [t['acceptedName']]
            if patch: patch['id'] = pid
        if rank_ok and (patch or t['origin'] == 'addition'):
            g = t['gbif']; u = U.get(tid) or {}
            patch['identity'] = {'authority': 'GBIF Backbone Taxonomy', 'matched': g.get('scientificName'), 'status': g.get('status'), 'accepted': t.get('acceptedName'), 'gbifKey': (g.get('accepted') or {}).get('key') or g.get('usageKey'),
                                 'vascan': (t.get('vascan') or {}).get('url'), 'usdaSymbol': u.get('symbol'), 'orthography': t.get('orthography')}
            plants[pid] = patch
    # cultivars: link to the species entity when the seed leaves cultivarOf empty
    for p in S['plants']:
        if (p.get('taxonRank') == 'cultivar' or p.get('cultivar')) and not p.get('cultivarOf') and p.get('scientificName'):
            sid = species_by_name.get(p['scientificName'].lower())
            if sid and sid != p['id']: plants.setdefault(p['id'], {'id': p['id']})['cultivarOf'] = sid
    forms = {pid: (plants.get(pid, {}).get('growthForm') or (seedP.get(pid) or {}).get('growthForm')) for pid in set(seedP) | set(plants)}

    # ---------------------------------------------------------------- USDA PLANTS (public domain)
    for tid, u in U.items():
        if not u or tid not in T or (T[tid]['origin'] == 'addition' and tid not in add_ids): continue
        pid = pid_of(tid); t = T[tid]
        if t.get('cultivar') or (seedP.get(pid) or {}).get('taxonRank') == 'cultivar': continue
        ch = {r['name']: r['value'] for r in u['characteristics']}
        url = f"https://plants.usda.gov/plant-profile/{u['symbol']}/characteristics"; nm = u['name'].split(' ')[0] + ' ' + u['name'].split(' ')[1]
        ctx = f"USDA PLANTS characteristics, symbol {u['symbol']}" + (f" (profile of the accepted name; the record's name is a synonym, {u['viaSynonym']})" if u.get('viaSynonym') else '') + ('; species-level profile for an infraspecific taxon' if u.get('infraspecificAtSpecies') else '') + '; a national description, not a record for any region'
        have = oldf[pid] | ({f for f in seedf[pid]} if False else set())
        C = lambda field, value, st, basis='recorded', kind='attribute', conf=0.7: claims.append(claim(pid, field, '02', 'usda_plants', value, st, 'place:north_america', ctx, url, kind=kind, conf=conf, basis=basis))
        st_ = ch.get('Shade Tolerance')
        if st_ in ('Low', 'Medium', 'High') and 'exposure' not in resf[pid]:   # KB-S3: a rule reading is not written beside a recorded light
            L = {'Low': ['exposure:full_sun'], 'Medium': ['exposure:full_sun', 'exposure:part_sun_part_shade'], 'High': ['exposure:part_sun_part_shade', 'exposure:shade']}[st_]
            C('exposure', {'kind': 'categorical', 'data': L, 'value_label': [LIGHT_LABEL[x] for x in L], 'raw': st_}, f'USDA PLANTS gives the shade tolerance of {nm} as "{st_}"; read by rule KB-L1 as {", ".join(LIGHT_LABEL[x].lower() for x in L)}' + (' (tolerance of full sun is not stated by this field).' if st_ == 'High' else '.'), basis='reading', conf=0.55)
        dt, an = ch.get('Drought Tolerance'), ch.get('Anaerobic Tolerance')
        if dt in ('None', 'Low', 'Medium', 'High') or an in ('None', 'Low', 'Medium', 'High'):
            W = set()
            if dt == 'High': W |= {'dry', 'average'}
            elif dt == 'Medium': W |= {'average'}
            elif dt in ('Low', 'None'): W |= {'moist'}
            if an == 'High': W |= {'moist', 'wet'}
            elif an == 'Medium': W |= {'moist'}
            if W and 'water_drainage' not in resf[pid]:   # KB-S3: a rule reading is not written beside a recorded moisture
                Wl = [w for w in ('dry', 'average', 'moist', 'wet') if w in W]
                C('water_drainage', {'kind': 'categorical', 'data': ['water:' + w for w in Wl], 'value_label': [w.capitalize() for w in Wl], 'raw': {'drought_tolerance': dt, 'anaerobic_tolerance': an}}, f'USDA PLANTS gives {nm} drought tolerance "{dt}" and anaerobic tolerance "{an}"; read by rule KB-W1 as soil moisture {", ".join(Wl)}. A reading of two tolerances, not a measured moisture need.', basis='reading', conf=0.5)
        soil = [k for k, lab in (('Adapted to Coarse Textured Soils', 'sandy'), ('Adapted to Medium Textured Soils', 'loamy'), ('Adapted to Fine Textured Soils', 'clay')) if ch.get(k) == 'Yes' for k in [lab]]
        pmin, pmax = ch.get('pH, Minimum'), ch.get('pH, Maximum')
        if soil or (pmin and pmax):
            ph = f' pH {pmin}–{pmax}.' if pmin and pmax else ''
            C('soil_type', {'kind': 'categorical', 'data': ['soil:' + s for s in soil], 'value_label': [{'sandy': 'Coarse-textured (sandy)', 'loamy': 'Medium-textured (loamy)', 'clay': 'Fine-textured (clay)'}[s] for s in soil], 'ph': {'min': float(pmin), 'max': float(pmax)} if pmin and pmax else None},
              f'USDA PLANTS: {nm} adapted to ' + (', '.join({'sandy': 'coarse', 'loamy': 'medium', 'clay': 'fine'}[s] for s in soil) + '-textured soils;' if soil else 'soil texture not given;') + ph)
        si = {}
        if ch.get('Flower Color') and forms.get(pid) not in ('grass', 'sedge', 'fern'): si['flower_colour'] = [ch['Flower Color'].lower()]
        if 'seasonal_interest' not in have:
            bp, lr = ch.get('Bloom Period'), ch.get('Leaf Retention')
            ss = ['spring', 'summer', 'fall', 'winter'] if bp and 'year' in bp.lower() else [s for s in ('spring', 'summer', 'fall', 'winter') if bp and s in bp.lower()]
            if ss: si.update({'resolution': 'season', 'flowering_seasons': ss, 'raw_bloom_period': bp})
            if lr in ('Yes', 'No'): si['evergreen'] = lr == 'Yes'
        if si: C('seasonal_interest', {'kind': 'qualitative', 'data': si}, f'USDA PLANTS: {nm}' + (f", flower colour \"{ch['Flower Color']}\"" if si.get('flower_colour') else '') + (f", bloom period \"{si.get('raw_bloom_period')}\"" if si.get('raw_bloom_period') else '') + (f", leaf retention \"{ch.get('Leaf Retention')}\"" if 'evergreen' in si else '') + '.')
        h = ch.get('Height, Mature (feet)')
        if h and 'mature_height' not in have and 'mature_height' not in seedf[pid]:
            try: hm = round(float(h) * 0.3048, 2)
            except ValueError: hm = None
            if hm and hm <= BAND_H.get(forms.get(pid), 120): C('mature_height', {'kind': 'quantitative', 'data': {'height_m': hm, 'unit': 'm', 'raw': f'{h} ft', 'measure': 'mature height (USDA)'}}, f'USDA PLANTS gives {nm} a mature height of {h} ft ({hm} m).')
        gr = ch.get('Growth Rate')
        if gr in ('Slow', 'Moderate', 'Rapid') and 'growth_rate' not in seedf[pid]: C('growth_rate', {'kind': 'categorical', 'data': 'growth_rate:' + {'Slow': 'slow', 'Moderate': 'moderate', 'Rapid': 'fast'}[gr], 'value_label': gr}, f'USDA PLANTS gives the growth rate of {nm} as "{gr}".')
        ft = ch.get('Foliage Texture')
        if ft in ('Fine', 'Medium', 'Coarse') and 'texture' not in seedf[pid]: C('texture', {'kind': 'categorical', 'data': 'texture:' + ft.lower(), 'value_label': ft}, f'USDA PLANTS gives the foliage texture of {nm} as "{ft}".')
        HAB = {'Rhizomatous': 'spreading', 'Stoloniferous': 'spreading', 'Colonizing': 'spreading', 'Thicket Forming': 'spreading', 'Bunch': 'clumping', 'Single Crown': 'clumping', 'Single Stem': 'upright', 'Multiple Stem': 'upright'}
        g = ch.get('Growth Form')
        if g in HAB and 'habit' not in have and not seedf[pid] & {'habit', 'form'}: C('habit', {'kind': 'categorical', 'data': 'habit:' + HAB[g], 'value_label': HAB[g].capitalize(), 'raw': g}, f'USDA PLANTS gives the growth form of {nm} as "{g}"; read as a {HAB[g]} habit.', basis='reading')
        if 'active_growth_period' not in have and ch.get('Active Growth Period'):
            ag = ch['Active Growth Period']; ss = ['spring', 'summer', 'fall', 'winter'] if 'year' in ag.lower() else [s for s in ('spring', 'summer', 'fall', 'winter') if s in ag.lower()]
            if ss: C('active_growth_period', {'kind': 'categorical', 'data': {'seasons': ss, 'raw': ag}}, f'USDA PLANTS gives the active growth period of {nm} as "{ag}".')
        if 'nitrogen_fixation' not in have and ch.get('Nitrogen Fixation'): C('nitrogen_fixation', {'kind': 'categorical', 'data': {'level': ch['Nitrogen Fixation'].lower(), 'raw': ch['Nitrogen Fixation']}}, f'USDA PLANTS gives nitrogen fixation of {nm} as "{ch["Nitrogen Fixation"]}".')
        if 'lifespan' not in have and ch.get('Lifespan'): C('lifespan', {'kind': 'categorical', 'data': {'class': ch['Lifespan'].lower(), 'raw': ch['Lifespan'], 'durations': [d.lower() for d in u.get('durations') or []]}}, f'USDA PLANTS gives the lifespan of {nm} as "{ch["Lifespan"]}".')
        if 'seed_spread_rate' not in have and ch.get('Seed Spread Rate'): C('seed_spread_rate', {'kind': 'categorical', 'data': {'rate': ch['Seed Spread Rate'].lower(), 'raw': ch['Seed Spread Rate'], 'vegetative': (ch.get('Vegetative Spread Rate') or '').lower() or None}}, f'USDA PLANTS gives the seed spread rate of {nm} as "{ch["Seed Spread Rate"]}".')
        if 'drought_tolerance' not in have and dt in ('None', 'Low', 'Medium', 'High'): C('drought_tolerance', {'kind': 'categorical', 'data': {'level': dt.lower(), 'raw': dt}}, f'USDA PLANTS gives the drought tolerance of {nm} as "{dt}".')

    def size_readings(R, form, pid):
        """KB-S1: one document's height / spread mentions -> at most one value each. Cultivation figures win over wild ones;
        a figure outside the growth form's band or under the floor is an organ or a record the patterns missed and is dropped,
        and so is a page whose mentions lie more than 12x apart. A tree "width" under a tenth of its height is a trunk."""
        out = []; hmax = None
        for key, field, band in (('height', 'mature_height', BAND_H), ('spread', 'mature_spread', BAND_W)):
            recs = [(r, s, sc) for r, s, sc in R.get(key, []) if not re.search(r'\b(seedlings?|saplings?|young|juvenile|first year|first season|at maturity of the leaves)\b', s, re.I)]
            if not recs: continue
            cult = [x for x in recs if 'cultivation' in x[0]['measure']]
            wild = [x for x in recs if 'wild' in x[0]['measure']]
            use = cult or ([x for x in recs if x not in wild] or wild)
            lim = band.get(form, 120)
            floor = 0.03 if key == 'height' else 0.05   # no plant is 1 cm wide; a smaller figure is an organ the patterns missed
            ok = [x for x in use if x[0]['max'] <= lim and x[0]['max'] >= floor]
            if key == 'spread' and form == 'tree' and hmax:
                for x in [x for x in ok if x[0]['max'] < 0.1 * hmax]:
                    ok.remove(x); qc['dropped_sizes'].append({'plantId': pid, 'field': field, 'value': x[0], 'why': 'a tree width under a tenth of its height reads as a trunk', 'sentence': x[1][:200]})
            for x in use:
                if x[0]['max'] > lim or x[0]['max'] < floor: qc['dropped_sizes'].append({'plantId': pid, 'field': field, 'value': x[0], 'form': form, 'limit': lim, 'sentence': x[1][:200]})
            if not ok: continue
            mins = [x[0]['min'] for x in ok if x[0]['min'] is not None]; mx = max(x[0]['max'] for x in ok)
            lo = min(mins) if mins else None
            if lo is not None and mx / max(lo, 0.01) > 12: qc['dropped_sizes'].append({'plantId': pid, 'field': field, 'value': {'min': lo, 'max': mx}, 'why': 'mentions in one document too far apart', 'sentences': [x[1][:160] for x in ok]}); continue
            if key == 'height': hmax = mx
            meas = sorted(set(x[0]['measure'] for x in ok))
            d = {'min': round(lo, 3), 'max': round(mx, 3), 'unit': 'm', 'raw': '; '.join(x[0]['raw'] for x in ok[:3]), 'measure': ', '.join(meas)} if lo is not None else {'max': round(mx, 3), 'unit': 'm', 'raw': '; '.join(x[0]['raw'] for x in ok[:3]), 'measure': ', '.join(meas)}
            out.append((field, d, meas, ok))
        return out

    # ---------------------------------------------------------------- Wikipedia (CC BY-SA 4.0)
    for tid, pages in WV.items():
        if tid not in T or (T[tid]['origin'] == 'addition' and tid not in add_ids): continue
        pid = pid_of(tid); form = forms.get(pid)
        for pi, pg in enumerate(pages):
            if pg['mode'] == 'species' and (seedP.get(pid) or {}).get('taxonRank') == 'cultivar': continue   # a cultivar entity with no usable cultivar name gets no species figures
            R = pg['readings']; cv = T[tid].get('cultivar') if pg['mode'] != 'species' else None
            n = f'{pi + 1:02d}'; url = f"{pg['url']}?oldid={pg['revid']}"
            ctx = f"Wikipedia article \"{pg['title']}\", revision {pg['revid']} ({pg['timestamp'][:10]})" + (f"; read for the cultivar '{cv}' only" + (' from the sentences of the species article that name it' if pg['mode'] == 'cultivar_in_species' else '') if cv else '') + '; a general description, not a record for any region'
            def W(field, value, st, locs, scope='description', basis='recorded', conf=0.55, place='place:global'):
                if field in AUX and field in resf[pid]: return   # KB-S3
                claims.append(claim(pid, field, n, 'wikipedia', value, st, place, ctx, url, conf=conf, cultivar=cv, scope=scope, basis=basis, revid=pg['revid'], title=pg['title'], locator=[s[:220] for s in locs[:2]]))
            who = f"'{cv}'" if cv else pg['title']
            for field, d, meas, ok in size_readings(R, form, pid):
                if field in seedf[pid] or field in oldf[pid]: continue   # KB-S2: a new size fills a gap; it never joins sizes the seed already holds
                W(field, {'kind': 'quantitative', 'data': d}, f"Wikipedia ({who}): {'height' if field == 'mature_height' else 'spread'} {'up to ' if d.get('min') is None else ''}{rng(d)}" + (f' ({", ".join(m for m in meas if m != "stated")})' if any(m != 'stated' for m in meas) else '') + '.', [x[1] for x in ok], scope=ok[0][2])
            if R.get('light'):
                terms = sorted({t for ts, _, _ in R['light'] for t in ts}, key=['full_sun', 'part_shade', 'filtered_shade', 'shade', 'deep_shade'].index)
                if 'shade' in terms and len(terms) > 1 and any(x in terms for x in ('part_shade', 'filtered_shade', 'deep_shade')) and not any(re.search(r'\bshade[- ]tolerant|\bshady|\btolerat\w* (\w+ )?shade\b|\b(sun|sunny) or shade\b', s, re.I) for _, s, _ in R['light']): terms.remove('shade')
                L = [{'full_sun': 'exposure:full_sun', 'part_shade': 'exposure:part_sun_part_shade', 'filtered_shade': 'exposure:filtered_shade', 'shade': 'exposure:shade', 'deep_shade': 'exposure:deep_shade'}[t] for t in terms]
                scopes = sorted({sc for _, _, sc in R['light']})
                W('exposure', {'kind': 'categorical', 'data': L, 'value_label': [LIGHT_LABEL[x] for x in L]}, f"Wikipedia ({who}): grows in {', '.join(LIGHT_LABEL[x].lower() for x in L)}" + (' (described for its native habitat)' if scopes == ['habitat'] else '') + '.', [s for _, s, _ in R['light']], scope='habitat' if scopes == ['habitat'] else 'cultivation' if 'cultivation' in scopes else 'description')
            if R.get('water'):
                ws = sorted({w for ts, _, _ in R['water'] for w in ts}, key=['dry', 'average', 'moist', 'wet'].index)
                scopes = sorted({sc for _, _, sc in R['water']})
                W('water_drainage', {'kind': 'categorical', 'data': ['water:' + w for w in ws], 'value_label': [w.capitalize() for w in ws]}, f"Wikipedia ({who}): soil moisture {', '.join(ws)}" + (' (described for its native habitat)' if scopes == ['habitat'] or (scopes and 'cultivation' not in scopes) else '') + '.', [s for _, s, _ in R['water']], scope='habitat' if 'cultivation' not in scopes else 'cultivation')
            if R.get('drought') and 'resistances' not in seedf[pid]:
                W('resistances', {'kind': 'categorical', 'data': ['stress:drought'], 'value_label': ['Drought']}, f'Wikipedia ({who}): tolerates drought.', [s for _, s, _ in R['drought']])
            so = sorted({x for ts, _, _ in R.get('soil', []) for x in ts}); ph = R.get('ph')
            if so or ph:
                phs = f" pH {fm(ph[0][0]['min'])}–{fm(ph[0][0]['max'])}." if ph else ''
                W('soil_type', {'kind': 'categorical', 'data': ['soil:' + x for x in so], 'value_label': [x.replace('_', ' ').capitalize() for x in so], 'ph': ph[0][0] if ph else None}, f"Wikipedia ({who}): soil " + (', '.join(x.replace('_', '-') for x in so) if so else 'not characterised') + '.' + phs, [s for _, s, _ in R.get('soil', [])] + [s for _, s, _ in (ph or [])])
            si = {}
            fl = R.get('flowering') or []
            mons = sorted({m for v, _, _ in fl for m in v.get('months', [])}); seas = sorted({m for v, _, _ in fl for m in v.get('seasons', [])}, key=['spring', 'summer', 'fall', 'winter'].index)
            if mons and len(mons) <= 8: si['flowering_months'] = mons
            elif seas: si.update({'resolution': 'season', 'flowering_seasons': seas})
            cols = sorted({c for v, _, _ in R.get('colour', []) for c in v})
            if cols and len(cols) <= 4: si['flower_colour'] = cols
            ev = {w for w, _, _ in R.get('evergreen', [])}
            if ev == {'evergreen'}: si['evergreen'] = True
            elif ev == {'deciduous'}: si['evergreen'] = False
            elif ev and ev <= {'semi-evergreen', 'semi-deciduous'}: si['evergreen'] = 'semi-evergreen'
            if si:
                MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
                parts = ([f"flowers {MN[mons[0] - 1]}–{MN[mons[-1] - 1]}" if len(mons) > 1 else f'flowers in {MN[mons[0] - 1]}'] if si.get('flowering_months') else [f"flowers in {', '.join(seas)}"] if si.get('flowering_seasons') else []) + ([f"flower colour {', '.join(cols)}"] if si.get('flower_colour') else []) + ([{True: 'evergreen', False: 'deciduous'}.get(si['evergreen'], str(si['evergreen']))] if 'evergreen' in si else [])
                W('seasonal_interest', {'kind': 'qualitative', 'data': si}, f"Wikipedia ({who}): " + '; '.join(parts) + '.', [s for _, s, _ in fl] + [s for _, s, _ in R.get('colour', [])] + [s for _, s, _ in R.get('evergreen', [])])
            if R.get('uses'):
                us = sorted({x for ts, _, _ in R['uses'] for x in ts})
                W('landscape_use', {'kind': 'categorical', 'data': us, 'value_label': [x.split(':')[1].replace('_', ' ') for x in us]}, f"Wikipedia ({who}): used as/for {', '.join(x.split(':')[1].replace('_', ' ') for x in us)}.", [s for _, s, _ in R['uses']], scope='cultivation')
            if R.get('ecology'):
                es = sorted({x for ts, _, _ in R['ecology'] for x in ts})
                W('ecological_value', {'kind': 'categorical', 'data': es, 'value_label': [x.split(':')[1].replace('_', ' ') for x in es]}, f"Wikipedia ({who}): {', '.join(x.split(':')[1].replace('_', ' ') for x in es)} (a description; no observation in this region).", [s for _, s, _ in R['ecology']])
            if R.get('invasive') and not cv:
                pl = sorted({p for p, _, _ in R['invasive']}, key=['place:bc', 'place:pnw', 'place:north_america'].index)[0]
                W('invasive_status', {'kind': 'categorical', 'data': ['invasive:reported_invasive'], 'value_label': ['Reported invasive']}, f"Wikipedia ({who}): reported as invasive ({ {'place:bc': 'British Columbia', 'place:pnw': 'Pacific Northwest', 'place:north_america': 'North America'}[pl] }).", [s for p, s, _ in R['invasive'] if p == pl], place=pl, conf=0.5)
            rs = {x for x, _, _ in R.get('rate', [])}
            if len(rs) == 1 and 'growth_rate' not in seedf[pid]:
                r = rs.pop(); W('growth_rate', {'kind': 'categorical', 'data': r, 'value_label': r.split(':')[1]}, f"Wikipedia ({who}): {r.split(':')[1]}-growing.", [s for _, s, _ in R['rate']])
            hb = sorted({x for ts, _, _ in R.get('habit', []) for x in ts})
            if hb and not (seedf[pid] | oldf[pid]) & {'habit', 'form'}: W('habit', {'kind': 'categorical', 'data': hb, 'value_label': [x.split(':')[1] for x in hb]}, f"Wikipedia ({who}): habit {', '.join(x.split(':')[1] for x in hb)}.", [s for _, s, _ in R['habit']])
            fo = sorted({x for ts, _, _ in R.get('form', []) for x in ts})
            if fo and not (seedf[pid] | oldf[pid]) & {'habit', 'form'}: W('form', {'kind': 'categorical', 'data': fo, 'value_label': [x.split(':')[1].replace('_', ' ') for x in fo]}, f"Wikipedia ({who}): form {', '.join(x.split(':')[1].replace('_', ' ') for x in fo)}.", [s for _, s, _ in R['form']])
            if R.get('zone'):
                z = R['zone'][0][0]
                W('hardiness_zone', {'kind': 'quantitative', 'data': {'min': z['min'], 'max': z['max'], 'unit': 'USDA'}}, f"Wikipedia ({who}): USDA hardiness zone {z['min']}" + (f"–{z['max']}" if z['max'] else '') + '.', [R['zone'][0][1]])
            elif R.get('rhs'):
                W('hardiness_zone', {'kind': 'qualitative', 'data': {'rating': R['rhs'][0][0], 'unit': 'RHS'}}, f"Wikipedia ({who}): RHS hardiness rating {R['rhs'][0][0]}.", [R['rhs'][0][1]])

    # ---------------------------------------------------------------- USDA NRCS Plant Guides / Fact Sheets (public domain): size only
    for tid, docs in NV.items():
        if tid not in T or (T[tid]['origin'] == 'addition' and tid not in add_ids): continue
        pid = pid_of(tid); form = forms.get(pid)
        if (seedP.get(pid) or {}).get('taxonRank') == 'cultivar' or T[tid].get('cultivar'): continue
        for di, doc in enumerate(docs):
            n = f'{di + 1:02d}'
            ctx = f"{doc['title']} (PDF linked from the PLANTS profile {doc['symbol']}); a description of the species across its US range, not a record for any region"
            for field, d, meas, ok in size_readings(doc['readings'], form, pid):
                if field in seedf[pid] or field in oldf[pid]: continue   # KB-S2
                st = f"USDA NRCS {doc['kind'].replace('_', ' ')}: {'height' if field == 'mature_height' else 'spread'} {'up to ' if d.get('min') is None else ''}{rng(d)}" + (f' ({", ".join(m for m in meas if m != "stated")})' if any(m != 'stated' for m in meas) else '') + '.'
                claims.append(claim(pid, field, n, 'usda_nrcs', {'kind': 'quantitative', 'data': d}, st, 'place:global', ctx, doc['url'], conf=0.6, scope=ok[0][2], document=doc['kind'], locator=[x[1][:220] for x in ok[:2]]))

    # ---------------------------------------------------------------- Urban Tree Database (USDA FS): measured crowns of planted trees
    for tid, v in UV.items():
        if tid not in T or (T[tid]['origin'] == 'addition' and tid not in add_ids): continue
        pid = pid_of(tid)
        if (seedP.get(pid) or {}).get('taxonRank') == 'cultivar' and not T[tid].get('cultivar'): continue
        if 'mature_spread' in seedf[pid] or 'mature_spread' in oldf[pid]: continue   # KB-S2
        d = {'min': v['medianTop'], 'max': v['max'], 'unit': 'm', 'raw': f"{v['n']} trees; largest quarter by DBH ({v['dbhTop'][0]}–{v['dbhTop'][1]} cm): median crown {v['medianTop']} m; largest crown {v['max']} m",
             'measure': 'measured crown diameter of planted urban trees', 'n': v['n'], 'dbh_cm': v['dbhTop'], 'height_m_median': v['heightTop']}
        st = (f"Urban Tree Database: {v['n']} planted {v['name']} measured in {v['where']}; the largest quarter by trunk diameter has a median crown of {v['medianTop']} m, "
              f"and the widest crown measured was {v['max']} m.")
        claims.append(claim(pid, 'mature_spread', '01', 'usda_fs_utd', {'kind': 'quantitative', 'data': d}, st, 'place:pnw' if v['scope'] == 'pnw' else 'place:north_america',
                            f"Measured street and park trees ({v['where']}); an observation of planted trees of the ages sampled, not a statement of the largest size the species reaches", 'https://doi.org/10.2737/RDS-2016-0005',
                            conf=0.7, cultivar=T[tid].get('cultivar'), scope='urban_planting', basis='observation', table='TS3_Raw_tree_data.csv', speciesName=v['name']))

    # ---------------------------------------------------------------- regional records
    for tid, t in T.items():
        if not t.get('resolved') or t.get('cultivar') or (t['origin'] == 'addition' and tid not in add_ids): continue
        pid = pid_of(tid)
        if (seedP.get(pid) or {}).get('taxonRank') == 'cultivar': continue
        v = t.get('vascan') or {}; b = v.get('bc')
        if b:
            st = b.get('establishmentMeans') or b.get('occurrenceStatus')
            claims.append(claim(pid, 'origin_status', '01', 'vascan', {'kind': 'categorical', 'data': {'status': st, 'occurrence': b.get('occurrenceStatus')}}, f"VASCAN lists {t['query']} as {st} in British Columbia (occurrence status: {b.get('occurrenceStatus')}).", 'place:bc', 'VASCAN provincial distribution; an origin, not a suitability', v.get('url'), conf=0.85))
        names = {t['parsed']['binomial'].lower(), (t.get('acceptedName') or '').lower()}
        n = next((RG['cov'][k] for k in names if k in RG['cov']), None)
        if n and not seedf[pid] & {'vancouver_context', 'in_vancouver_street_tree_list'}:
            claims.append(claim(pid, 'vancouver_context', '02', 'cov_trees', {'kind': 'quantitative', 'data': {'public_trees_count': n}}, f"{t['query']}: {n} trees in the City of Vancouver public tree inventory (street and park trees; read 2026-12-06). Planted and recorded; nothing about how they do.", 'place:city_of_vancouver', 'City of Vancouver public-trees open data, grouped by genus and species; cultivars counted with their species', 'https://opendata.vancouver.ca/explore/dataset/public-trees/', conf=0.9))
        gb = (RG['gbif'].get(tid) or {})
        if gb.get('count'):
            claims.append(claim(pid, 'regional_occurrence', '01', 'gbif', {'kind': 'quantitative', 'data': {'n': gb['count'], 'box': '49.00–49.45 N, 123.30–122.40 W', 'taxonKey': gb['taxonKey']}}, f"GBIF holds {gb['count']} occurrence records of {t['query']} in a box around Metro Vancouver (read 2026-12-06). Presence (mostly wild or naturalised plants), not suitability.", 'place:vancouver', 'GBIF occurrence index, geometry 49.00–49.45 N, 123.30–122.40 W, records without geospatial issues; counts only', f"https://www.gbif.org/occurrence/search?taxon_key={gb['taxonKey']}&geometry=POLYGON((-123.30%2049.00,-122.40%2049.00,-122.40%2049.45,-123.30%2049.45,-123.30%2049.00))", conf=0.6))
        wc = RG['wcvp'].get(tid) or []
        nat = sorted({r['locality'] for r in wc if not r.get('establishmentMeans') and (r.get('status') or '').upper() != 'DOUBTFUL' and r.get('locality')})   # WCVP flags what is introduced; an unflagged area is native
        intro = sorted({r['locality'] for r in wc if (r.get('establishmentMeans') or '').upper() in ('INTRODUCED', 'NATURALISED', 'INVASIVE') and r.get('locality')})
        if nat:
            claims.append(claim(pid, 'native_range', '01', 'wcvp', {'kind': 'categorical', 'data': {'native': nat, 'introduced': intro}}, f"WCVP native range of {t['query']}: {', '.join(nat[:12])}{' …' if len(nat) > 12 else ''}" + (f"; introduced in {', '.join(intro[:8])}{' …' if len(intro) > 8 else ''}" if intro else '') + '.', 'place:global', 'World Checklist of Vascular Plants distribution (TDWG level-3 areas) through GBIF; an origin, not a suitability', f"https://www.gbif.org/species/{(t['gbif'].get('accepted') or {}).get('key') or t['gbif'].get('usageKey')}", conf=0.8))

    # ---------------------------------------------------------------- KB-I1: attribute-level inheritance for cultivars
    # the per-plant research layer (build_research_layer.py, run first): a cultivar's own researched record blocks inheritance
    # of that attribute, and a species' researched light / moisture / leaf retention may be inherited like an open record
    res_src = {s_['id'] for s_ in RES['sources']}
    allc = S['claims'] + OLD['claims'] + claims + RES['claims']
    by = defaultdict(list)
    for c in allc: by[c['subject']].append(c)
    allp = {**seedP}
    for pid, p in plants.items(): allp[pid] = {**allp.get(pid, {}), **p}
    inh = []
    for pid, p in allp.items():
        if not (p.get('taxonRank') == 'cultivar' or p.get('cultivar')): continue
        sid = p.get('cultivarOf') or species_by_name.get((p.get('scientificName') or '').lower())
        if not sid or sid == pid or sid not in allp: continue
        own = {c['field'] for c in by[pid]}
        own_si = [c for c in by[pid] if c['field'] == 'seasonal_interest' and isinstance(c['value'].get('data'), dict) and 'evergreen' in c['value']['data']]
        for c in by[sid]:
            f = c['field']
            if c.get('context', {}).get('cultivar') or c.get('active') is False or c.get('origin') == 'user': continue
            if (c.get('source') or {}).get('id') not in OPEN_SOURCES | res_src: continue   # values of sources without a reuse licence are not copied to another entity
            if (c.get('context') or {}).get('scope') == 'habitat': continue   # where the species grows wild is no guidance for a garden cultivar
            if f in INHERIT_FIELDS and f not in own:
                val = c['value']
            elif f == 'seasonal_interest' and not own_si and isinstance(c['value'].get('data'), dict) and isinstance(c['value']['data'].get('evergreen'), bool):
                val = {'kind': 'qualitative', 'data': {'evergreen': c['value']['data']['evergreen']}}
            else: continue
            sname = allp[sid].get('name')
            x = {**json.loads(json.dumps(c)), 'id': f"{pid}:{f}:inh:{c['id']}", 'subject': pid, 'subjects': [pid], 'value': val,
                 'statement': f"Inherited from the species {sname} (rule KB-I1): {c['statement']} Not recorded for the cultivar itself.",
                 'knowledgeKind': 'inherited_attribute', 'basis': 'inherited', 'origin': 'layer', 'layer': TITLE, 'confidence': round((c.get('confidence') or 0.6) * 0.9, 2),
                 'inheritedFrom': {'plantId': sid, 'claimId': c['id'], 'rule': 'KB-I1', 'limits': 'a cultivar is taken to share the site needs of its species; a cultivar bred for a different tolerance would differ'}}
            x['context'] = {**c.get('context', {}), 'cultivar': None, 'scope': 'inherited_from_species', 'text': f"inherited from {sname}; " + (c.get('context') or {}).get('text', '')}
            x.pop('legacyRef', None); x.pop('typed', None)
            inh.append(x)
    claims += inh

    # ---------------------------------------------------------------- write
    ids = Counter(c['id'] for c in claims)
    dup = [k for k, v in ids.items() if v > 1]
    if dup: raise SystemExit(f'duplicate claim ids: {dup[:5]}')
    seed_ids = {c['id'] for c in S['claims']} | {c['id'] for c in OLD['claims']}
    clash = [c['id'] for c in claims if c['id'] in seed_ids]
    if clash: raise SystemExit(f'claim ids already in the seed / USDA layer: {clash[:5]}')
    claims.sort(key=lambda c: c['id'])
    plist = sorted(plants.values(), key=lambda p: p['id'])
    body = {'plants': plist, 'claims': claims}
    layer = {'format': 'planting-intelligence/knowledge-layer', 'version': '1.0.0', 'id': LAYER_ID, 'title': TITLE, 'visibility': 'public', 'revision': 'core-' + sha(body), 'accessed': ACCESSED,
             'licence': 'Built only from openly licensed sources: USDA PLANTS (US public domain), GBIF Backbone / GBIF occurrence counts (CC BY 4.0), VASCAN (CC0), WCVP via GBIF (CC BY 4.0), City of Vancouver open data (OGL – Vancouver) and Wikipedia (CC BY-SA 4.0; values with revision and a short attributed locator). This layer as a whole is offered under CC BY-SA 4.0 because of the Wikipedia locators. KPU, Missouri Botanical Garden, NC State, Great Plant Picks, E-Flora BC and PFAF were NOT read in bulk: their terms forbid it or give no licence (see docs/knowledge-base/SOURCES.md).',
             'note': 'Knowledge Base Expansion (2026-12-06). Identity patches, 125 regional additions, and source-linked claims on height, spread, light, moisture, soil, pH, flowering, flower colour, leaf retention, habit, uses, ecology, invasive status, origin, native range and Metro Vancouver presence. Rules P-1..P-3, KB-L1, KB-W1, KB-I1, KB-S1 are stated in tools/kb/build_layer.py and docs/knowledge-base/KNOWLEDGE_HANDOFF.md. Every claim is unverified until a person checks it; readings and inherited values say so. Built by tools/kb/build_layer.py; drop this file and the engine runs without it.',
             'predicates': {'regional_occurrence': {'label': 'Occurrence records in the region (GBIF)', 'group': 'place', 'note': 'presence, not suitability'}, 'native_range': {'label': 'Native range (WCVP)', 'group': 'place', 'note': 'an origin, not a suitability'}, 'origin_status': {'label': 'Origin status in the region', 'group': 'place', 'note': 'native or not, as a source lists it; an origin is not a suitability'}},
             'sources': SOURCES + [x for x in RES['sources'] if x['id'] in {c['source']['id'] for c in claims}], 'plants': plist, 'claims': claims}
    OUT.write_text(json.dumps(layer, indent=0, ensure_ascii=False) + '\n')
    QC.mkdir(parents=True, exist_ok=True)
    (QC / 'qc.json').write_text(json.dumps(qc, indent=1, ensure_ascii=False))
    L = json.loads((ROOT / 'data/knowledge/layers.json').read_text())
    entry = {'id': LAYER_ID, 'path': 'core_plant_traits.layer.json', 'optional': True, 'visibility': 'public', 'why': 'Knowledge Base Expansion 2026-12-06: identity, size, light, moisture, soil, season, regional presence and inherited cultivar attributes from openly licensed sources (USDA PLANTS, USDA NRCS Plant Guides, USDA Forest Service Urban Tree Database, GBIF, VASCAN, WCVP, City of Vancouver open data, Wikipedia); rebuilt by tools/kb/build_layer.py'}
    L['layers'] = [e for e in L['layers'] if e['id'] != LAYER_ID]
    L['layers'].insert(1, entry)
    (ROOT / 'data/knowledge/layers.json').write_text(json.dumps(L, indent=1, ensure_ascii=False) + '\n')
    print('plants', len(plist), '(additions', len(add_ids), ') claims', len(claims), 'inherited', len(inh), 'by source', dict(Counter(c['source']['id'] for c in claims)), 'dropped sizes', len(qc['dropped_sizes']), file=sys.stderr)
    print(dict(Counter(c['field'] for c in claims if c.get('basis') != 'inherited')), file=sys.stderr)
    for n in qc['notes']: print(' note:', n, file=sys.stderr)


if __name__ == '__main__':
    main()
