#!/usr/bin/env python3
"""Knowledge Base Expansion · step 3: typed values from the cached Wikipedia articles (CC BY-SA 4.0), by stated patterns only.

No model writes a value here. Every value comes from a sentence of the article that matches one of the patterns below, and
the sentence (shortened) is kept as the claim's locator so that anyone can check it against the cited revision.

What a sentence must NOT be, to be read for the plant itself:
  * about another taxon: a cultivar ('Name' in quotes, "cultivar", "variety", "forms"), a subspecies or variety (unless the
    plant IS that infraspecific taxon), or another species (an abbreviated binomial "X. y" other than its own);
  * in a section about something else (Taxonomy, Etymology, Similar species, Cultivars, Hybrids, History, Uses as food ...);
  * about an organ when a SIZE is read: leaves, flowers, fruit, seeds, trunk, roots ... ("flowers 3 cm across" is no spread);
  * negated for a condition ("does not tolerate shade" states no light).
For a CULTIVAR the reverse holds: only its own article, or a sentence of the species article that names the cultivar, is read,
and the claim carries the cultivar's name (context.cultivar). A species article's figures are never given to a cultivar.

Readings (each claim's statement names the words it was read from):
  sizes       metres; "up to X" is a maximum (min = max = X, measure 'up to'); "tall and wide" gives height and spread
  light       full sun / part shade (partial, light, semi-, half shade) / filtered shade (dappled) / shade / deep shade (full,
              dense, deep, heavy shade)
  moisture    dry / average / moist / wet, from the words next to soil, ground, sites, habitats ... ; drought tolerance is a
              tolerance (stress:drought), not a moisture class; well-drained is a soil property
  flowering   month names give months (a range is inclusive); season words stay seasons and are never turned into months
  colour      colour words attached to flowers / petals / florets (not for grasses, sedges, rushes or ferns)

  python3 -I tools/kb/extract_wikipedia.py      # writes tools/.cache/kb/wikipedia_values.json
"""
import json, re, sys
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parent))
from kbcommon import SRC, CACHE

SKIP_SECTIONS = re.compile(r'notable|record|champion|specimen|largest|famous|taxonom|etymolog|similar|cultivar|hybrid|varieti|subspeci|histor|culture|chemi|medic|folk|food|culinar|toxic|refer|see also|extern|further|gallery|notes|bibliograph|in art|symbol|name|pest|disease|synonym|phylogen|evolution|fossil|genetic|research|economic|timber|wood|production|literat|mytholog', re.I)
USE_SECTIONS = re.compile(r'cultivat|garden|horticult|uses?\b|landscap|ornamental|propagat|growing|care', re.I)
HABITAT_SECTIONS = re.compile(r'habitat|distribut|ecolog|range|occurren|native', re.I)
ORGANS = re.compile(r'\b(rosettes?|leaf|leaves|leaflets?|blades?|petals?|sepals?|flowers?|florets?|blooms?|corolla|calyx|inflorescences?|panicles?|racemes?|umbels?|heads?|capitul\w*|cones?|fruits?|berr(y|ies)|seeds?|pods?|capsules?|achenes?|trunks?|bark|roots?|rhizomes?|bulbs?|corms?|tubers?|stipes?|fronds?|pinnae|needles?|catkins?|spikelets?|awns?|bracts?|nuts?|acorns?|drupes?|branchlets?|twigs?|buds?|scales?|lobes?|petioles?|ligules?|sheaths?|lemmas?|glumes?|anthers?|stamens?|spurs?|hips?|samaras?|culms? diameter)\b', re.I)
STEMS = re.compile(r'\b(flowering stems?|stems?|stalks?|scapes?|spikes?|culms?|shoots?)\b', re.I)
OTHER_TAXON = re.compile(r"['‘’\"“][A-Z][^'‘’\"”]{1,40}['‘’\"”]|\bcultivars?\b|\bvariet(y|ies)\b|\bforms?\b(?! (clumps?|mats?|colonies|a ))|\bsubsp\b|\b[Vv]ar\.\s|\bsubspecies\b|\bvar\.|\bhybrids?\b|\bselections?\b")
NUMW = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'twelve': 12, 'fifteen': 15, 'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50, 'sixty': 60}
NUM = r"(\d+(?:[.,]\d+)?|\.\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|forty|fifty|sixty)"
UNIT = r"(metres?|meters?|centimetres?|centimeters?|decimetres?|decimeters?|millimetres?|millimeters?|feet|foot|ft|cm|dm|mm|m|inches|inch|in)"
TO_M = {'dm': 0.1, 'decimetre': 0.1, 'decimeter': 0.1, 'm': 1, 'metre': 1, 'meter': 1, 'cm': 0.01, 'centimetre': 0.01, 'centimeter': 0.01, 'mm': 0.001, 'millimetre': 0.001, 'millimeter': 0.001, 'ft': 0.3048, 'foot': 0.3048, 'feet': 0.3048, 'in': 0.0254, 'inch': 0.0254, 'inches': 0.0254}
MEAS = re.compile(r"(?P<pre>\b(?:up to|to|of|reaching|reach|reaches|between|about|around|approximately|averaging|attains?|attaining|grows?|growing|usually|typically|rarely|seldom|over|exceeding|only)\s+)?(?:c\.\s*)?"
                  + NUM + r"(?:\s*(?:–|-|—|to|and)\s*" + NUM + r")?\s*" + UNIT + r"\b(?:\s*\([^)]{0,40}\))?", re.I)
DIM_H = re.compile(r"^\s*(?:\([^)]*\)\s*)?(?:,?\s*(?:or|and)\s+(?:more|less)\s*)?(?:tall|high|in height|height|in stature)\b", re.I)
DIM_W = re.compile(r"^\s*(?:\([^)]*\)\s*)?(?:wide|across|broad|in width|in spread|in diameter|spread|width)\b", re.I)
DIM_HW = re.compile(r"^\s*(?:\([^)]*\)\s*)?(?:tall|high)\s+(?:and|by|x|×)\s+(?:as\s+)?(?:wide|broad|across|in spread)|^\s*(?:\([^)]*\)\s*)?(?:in\s+)?(?:height\s+and\s+(?:spread|width)|tall\s+and\s+(?:wide|broad))(?!\s+(?:from|of|to|up to|about)?\s*[\d.])", re.I)
HEIGHT_OF = re.compile(r"\b(?:heights?|grows? to a height) of\s*(?:up to\s*|about\s*|around\s*)?$", re.I)
SPREAD_OF = re.compile(r"\b(?:(?:spread|width|crown (?:width|spread|diameter)) of|spread(?:s|ing)?(?: from| to| up to| about)?)\s*(?:up to\s*|about\s*|around\s*)?$", re.I)
HS_OF = re.compile(r"\bheight and (?:spread|width) of\s*(?:up to\s*|about\s*|around\s*)?$", re.I)
RECORD = re.compile(r'\b(breast height|dbh|largest|record|champion|tallest|oldest|biggest|known specimens?|was measured|when (last )?measured|national register|registered|famous|individual tree|the tree,|stands \d|virgin|old-growth|occasionally encountered|logs?\b|logged|finest development|(?:may|can) exceed|documented to|(?:have|has) been known to|known to (?:grow|reach|attain))', re.I)
COLONY = re.compile(r'\b(colon(y|ies)|patch(es)?|stands?|thickets?|clones?|groves?|populations?|drifts?|boundar(y|ies)|belts?|strips?|bands?|gaps?|corridors?|zones?|swaths?)\b', re.I)
MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
MON = r"(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)"
SEAS = r"(spring|summer|autumn|fall|winter|midsummer|midwinter)"
QUAL = r"(?:(?:early|mid|late|the end of|the beginning of|the middle of)[- ]+)?"
FLOWER_WORD = re.compile(r'\b(flowers?|flowering|blooms?|blooming|bloomed|flowered|in flower|in bloom|anthesis|florescence)\b', re.I)
COLOURS = {'white': 'white', 'creamy': 'cream', 'cream': 'cream', 'ivory': 'cream', 'yellow': 'yellow', 'golden': 'yellow', 'gold': 'yellow', 'orange': 'orange', 'red': 'red', 'scarlet': 'red', 'crimson': 'red', 'pink': 'pink', 'rose': 'pink', 'rosy': 'pink',
           'magenta': 'magenta', 'purple': 'purple', 'violet': 'violet', 'lilac': 'lavender', 'lavender': 'lavender', 'mauve': 'lavender', 'blue': 'blue', 'green': 'green', 'greenish': 'green', 'brown': 'brown', 'maroon': 'dark-red', 'burgundy': 'dark-red', 'bronze': 'bronze'}
COL = r"(white|creamy|cream|ivory|yellow|golden|gold|orange|red|scarlet|crimson|pink|rose|rosy|magenta|purple|violet|lilac|lavender|mauve|blue|green|greenish|brown|maroon|burgundy|bronze)"
COLMOD = r"(?:(?:pale|light|dark|deep|bright|dull|creamy|pure|vivid|rich|soft|greenish|yellowish|reddish|pinkish|purplish|bluish|whitish|brownish)[- ]+)?"
COLSEQ = COLMOD + COL + r"(?:(?:\s*,\s*|\s+(?:to|or|and|and/or)\s+|-to-|\s*/\s*)" + COLMOD + COL + r"){0,4}"
COLOUR_A = re.compile(r"\b" + COLSEQ + r"(?:[- ]?(?:coloured|colored|tinged|tipped))?\s+(?:to\s+\w+\s+)?(?:\w+\s+)?(flowers|flower|blooms|petals|florets|ray florets|rays|corollas|bracts)\b", re.I)
COLOUR_B = re.compile(r"\b(?:flowers|petals|blooms|florets|corollas|ray florets)\s+(?:are|is|which are|that are|range from|ranging from|vary from|varying from|can be|may be|appear)\s+(?:(?:usually|typically|often|generally|mostly|a|an|in|either|shades of|various shades of)\s+){0,3}" + COLSEQ, re.I)
NEG = re.compile(r"\b(not|n't|no|never|intolerant|avoid|avoids|cannot|unable|poorly|dislikes?|unsuited|unsuitable|sensitive to|suffers?)\b", re.I)
LIGHT_TERMS = [('deep_shade', re.compile(r"\b(deep|full|dense|heavy|complete)\s+shade\b", re.I)), ('filtered_shade', re.compile(r"\bdappled\s+(shade|sun|light|sunlight)\b|\bfiltered\s+(shade|sun|light|sunlight)\b", re.I)),
               ('part_shade', re.compile(r"\b(part(ial)?|light|semi|half|some|open|bright)[- ]+(shade|sun|shaded)\b|\bsemi-?shade\b|\bpartly shaded\b", re.I)), ('full_sun', re.compile(r"\bfull[- ]sun(light)?\b|\bsunny\b|\bdirect sun(light)?\b|\bsun[- ]loving\b|\bin (the )?sun\b|\bsun or\b|\bsun to\b|\bsun and\b", re.I)),
               ('shade', re.compile(r"\bshade[- ]tolerant\b|\b(tolerates?|tolerant of|tolerating|in|or|to|and|grows? in|thrives? in|prefers?|preferring|requires?|needs?)\s+(\w+\s+)?shade\b|\bshady (sites?|places?|areas?|locations?|positions?|gardens?|spots?|conditions|borders?|banks?|slopes?|woodlands?|forests?|ravines?|habitats?)\b|\b(in|to|for)\s+(a\s+|the\s+)?(partly\s+)?shaded\b", re.I))]
LIGHT_EXPO = {'full_sun': 'exposure:full_sun', 'part_shade': 'exposure:part_sun_part_shade', 'filtered_shade': 'exposure:filtered_shade', 'shade': 'exposure:shade', 'deep_shade': 'exposure:deep_shade'}
GROUND = r"(soils?|ground|sites?|habitats?|conditions|places|areas|locations|situations|spots|meadows?|prairies?|woods|woodlands?|forests?|slopes?|banks?|grasslands?|thickets|clearings|sand|gravel|clay|loam|peat|depressions|ditches|shores?|lowlands?|bottomlands?|fields?|hillsides|ridges|flats|openings|scrub|heaths?|moors?|tundra|bogs?|fens?)"
WATER_TERMS = [('wet', re.compile(r"\b(wet|waterlogged|saturated|soggy|boggy|swampy|marshy|poorly[- ]drained)\b(?:[\s,]+(?:to\s+|or\s+|and\s+)?(?:\w+[\s,]+){0,3})?" + GROUND + r"|\b(marsh(es)?|swamps?|bogs?|fens?|wetlands?|shallow water|standing water|stream ?banks|streamsides?|pond (margins|edges)|lake ?shores?|riverbanks?|floodplains?|wet meadows?)\b", re.I)),
               ('moist', re.compile(r"\b(moist|damp|mesic|humus-rich moist|consistently moist|evenly moist|medium[- ]wet|medium[- ]moist)\b(?:[\s,]+(?:to\s+|or\s+|and\s+)?(?:\w+[\s,-]+){0,3})?" + GROUND, re.I)),
               ('average', re.compile(r"\b(average|medium|moderate|ordinary)\s+(?:moisture|soil moisture|garden soils?|water(ing)?|soils?)\b|\bany (reasonable|ordinary|average) (garden )?soil\b", re.I)),
               ('dry', re.compile(r"\b(dry|arid|xeric|droughty|sandy dry|dry sandy|dryish)\b(?:[\s,]+(?:to\s+|or\s+|and\s+)?(?:\w+[\s,-]+){0,3})?" + GROUND, re.I))]
DROUGHT = re.compile(r"\bdrought[- ](tolerant|resistant|hardy)\b|\b(tolerates?|tolerant of|tolerating|withstands?|resistant to)\s+(\w+\s+)?drought\b", re.I)
SOIL_TERMS = [('well_drained', re.compile(r"\bwell[- ]drained\b|\bgood drainage\b|\bsharp(ly)? drain", re.I)), ('acidic', re.compile(r"\b(acid(ic)?|ericaceous)\s+(soils?|conditions|ground|peat|sand)\b|\blime[- ]free\b", re.I)),
              ('alkaline', re.compile(r"\b(alkaline|calcareous|chalky|limestone|lime-rich|basic)\s+(soils?|conditions|ground|substrates?)\b", re.I)), ('sandy', re.compile(r"\bsandy\s+(soils?|loams?|ground|sites?)\b", re.I)),
              ('clay', re.compile(r"\bclay(ey)?\s+(soils?|loams?|ground)\b|\bheavy (clay|soils?)\b", re.I)), ('humus_rich', re.compile(r"\b(humus|humus-rich|organic(ally)? rich|rich in organic|leaf-mould|fertile)\b", re.I))]
PH = re.compile(r"\bpH\s*(?:of\s*|range of\s*|between\s*)?(\d(?:\.\d)?)\s*(?:–|-|to|and)\s*(\d(?:\.\d)?)\b")
EVERG = re.compile(r"\b(semi-evergreen|evergreen|deciduous|semi-deciduous)\s+(shrubs?|trees?|perennials?|plants?|ferns?|grass(es)?|sedges?|conifers?|species|subshrubs?|groundcovers?|ground covers?|herbs?|foliage|leaves|climbers?|vines?|rush(es)?|small trees?|broadleaf)\b|\b(leaves|foliage) (are|is|remain|remains|stay|stays)\s+(semi-evergreen|evergreen|deciduous)\b|\bis (semi-evergreen|evergreen|deciduous)\b", re.I)
EVER_CTX_NEG = re.compile(r"\b(under|beneath|among|amongst|with|near|in|of|below|between|within|and)\s+(\w+\s+){0,2}$", re.I)
COMMON = re.compile(r"\b(?:commonly|also|often|sometimes|popularly|widely|usually|generally)?\s*(?:known|called|referred to)\s+as\s+(?:the\s+)?(.+?)(?:\.|;|\(|\bis\b|\bwhich\b|\bit\b| in the | in North America| in Britain| in the UK|$)", re.I)
COMMON2 = re.compile(r"\bcommon names? (?:include|includes|are|is)\s+(.+?)(?:\.|;|$)", re.I)
USES = [('use:ground_cover', re.compile(r"\bground[- ]?cover", re.I)), ('use:hedge_row', re.compile(r"\bhedg(e|es|ing)\b", re.I)), ('use:erosion_control', re.compile(r"\berosion control|stabili[sz](e|ing|ation) (slopes|banks|soil)", re.I)),
        ('use:specimen_plant', re.compile(r"\bspecimen (tree|shrub|plant)\b", re.I)), ('use:naturalizing', re.compile(r"\bnaturali[sz](e|ing)\b(?! in| as| throughout| widely)", re.I)), ('use:rock_garden', re.compile(r"\brock gardens?\b|\balpine gardens?\b", re.I)),
        ('use:container_planting', re.compile(r"\bcontainers?\b|\bpots?\b(?!ential)", re.I)), ('use:perennial_border', re.compile(r"\b(herbaceous|perennial|mixed) borders?\b", re.I)), ('use:street_boulevard_tree', re.compile(r"\bstreet trees?\b", re.I)),
        ('use:shade_tree', re.compile(r"\bshade trees?\b", re.I)), ('use:cut_flower_or_foliage', re.compile(r"\bcut flowers?\b|\bflower arrang", re.I)), ('use:rain_garden', re.compile(r"\brain gardens?\b|\bbioswales?\b", re.I)),
        ('use:screening', re.compile(r"\bscreen(s|ing)?\b(?! for)", re.I)), ('use:wild_flower_garden', re.compile(r"\b(wildflower|meadow|prairie) (gardens?|plantings?)\b", re.I)), ('use:native_planting', re.compile(r"\bnative (plant )?gardens?\b|\bnative plantings?\b|\brestoration\b", re.I)),
        ('use:waterside_planting', re.compile(r"\b(pond|water) (margins?|edges?|gardens?|side)\b|\bwaterside\b", re.I)), ('use:mass_planting', re.compile(r"\bmass (plantings?|planted)\b|\bdrifts\b", re.I))]
USE_VERB = re.compile(r"\b(used|grown|planted|cultivated|popular|suitable|useful|valued|recommended|makes? (a|an) (good|excellent|fine|attractive|useful)|ideal|good (choice|for)|ornamental|favou?red|employed)\b", re.I)
ECO = [('ecology:pollinator', re.compile(r"\b(attracts?|attracting|visited by|popular with|important (nectar|pollen) source|nectar source|pollen source|food for)\b[^.]{0,60}\b(bees|bumblebees|butterfl\w+|pollinators?|hummingbirds?|moths|insects)\b|\bpollinators?\b[^.]{0,40}\b(attract|visit|use|feed)", re.I)),
       ('ecology:larval_host', re.compile(r"\b(larval|caterpillar) (food|host)|\bhost plant\b|\bfood plant for the (larvae|caterpillars)", re.I)), ('ecology:bird_food', re.compile(r"\b(birds|songbirds|waterfowl)\b[^.]{0,40}\b(eat|feed|food)|\b(fruit|berries|seeds|nuts|acorns)\b[^.]{0,40}\b(eaten|food) (by|for) (birds|songbirds|wildlife)", re.I)),
       ('ecology:wildlife_cover', re.compile(r"\b(cover|shelter|nesting (habitat|sites?))\b[^.]{0,30}\b(birds|wildlife|animals|small mammals)\b", re.I))]
INVASIVE = re.compile(r"\binvasive\b|\bnoxious weed\b", re.I)
INV_PLACE = [('place:bc', re.compile(r"\bBritish Columbia\b|\bB\.C\.|\bVancouver\b", re.I)), ('place:pnw', re.compile(r"\bPacific Northwest\b|\bWashington\b|\bOregon\b|\bwestern North America\b|\bcoastal\b", re.I)), ('place:north_america', re.compile(r"\bNorth America\b|\bUnited States\b|\bCanada\b|\bthe US\b|\bthe U\.S\.", re.I))]
RATE = [('growth_rate:fast', re.compile(r"\b(fast|rapid|quick|vigorous)[- ]growing\b|\bgrows? (quickly|rapidly|fast)\b|\brapid growth\b", re.I)), ('growth_rate:slow', re.compile(r"\bslow[- ]growing\b|\bgrows? slowly\b|\bslow growth\b", re.I))]
HABIT = [('habit:clumping', re.compile(r"\bclump[- ]forming\b|\bforms? (dense |large |small |tight )?clumps\b|\bclumping\b|\btufted\b|\btussocks?\b|\bbunch ?grass\b|\bcaespitose\b", re.I)),
         ('habit:spreading', re.compile(r"\brhizomatous\b|\bspreads? (\w+ ){0,2}(by|via|through|from) (\w+ ){0,2}(rhizomes|stolons|runners|underground stems|suckers|root suckers)\b|\bstoloniferous\b|\bsuckering\b|\bmat[- ]forming\b|\bforms? (dense |extensive |large )?(mats|colonies)\b|\bcreeping\b|\bspreading\b(?! (the|of|its|seeds|crown))", re.I)),
         ('habit:upright', re.compile(r"\b(upright|erect)\b(?! (\w+ )?(stems?|flowering|inflorescences?|panicles?|spikes?|racemes?|flowers?|twigs?|branch(es|lets)?|shoots?|culms?|scapes?|stalks?|leaves|fronds?|hairs?|petals?|sepals?|fruits?|cones?|catkins?))", re.I)), ('habit:arching', re.compile(r"\barching\b(?! (stems?|flowering|inflorescence|panicle))", re.I))]
FORMS = [('form:mounded', re.compile(r"\bmound(s|ed|ing)?[- ]?(forming|shaped)?\b(?! of)", re.I)), ('form:creeping_mat_like', re.compile(r"\bmat[- ]forming\b|\bforms? (dense |low )?mats\b|\bprostrate\b|\btrailing\b", re.I))]
ZONE = re.compile(r"\b(?:USDA\s+)?(?:hardiness\s+)?zones?\s+(\d{1,2})([ab])?(?:\s*(?:–|-|to|through)\s*(\d{1,2})([ab])?)?", re.I)
RHS_H = re.compile(r"\bH([1-7][abc]?)\b(?=[^.]{0,40}\b(hardiness|hardy|RHS)\b)|\b(?:RHS\s+)?hardiness (?:rating )?(?:of )?H([1-7][abc]?)\b", re.I)


def num(t):
    t = t.lower().replace(',', '.')
    return float(NUMW[t]) if t in NUMW else float(t)


def unit_m(u):
    u = u.lower().rstrip('s') if u.lower() not in ('inches', 'feet', 'cm', 'mm', 'ft', 'm') else u.lower()
    return TO_M.get(u) or TO_M.get(u + 's') or TO_M.get(u.rstrip('s'))


def sentences(text):
    """(section, sentence) pairs; the lead has section ''."""
    sec = ''
    for block in re.split(r'\n+', text):
        m = re.match(r'^\s*(=+)\s*(.*?)\s*\1\s*$', block)
        if m: sec = m.group(2); continue
        for s in re.split(r'(?<=[.!?])\s+(?=[A-Z‘\'"(])', block):
            s = s.strip()
            if len(s) > 12: yield sec, s


def short(s, n=170):
    return s if len(s) <= n else s[:n - 1].rsplit(' ', 1)[0] + '…'


class Page:
    def __init__(self, entry, ctx):
        self.e = entry; self.ctx = ctx

    def own(self, sec, s):
        """is this sentence about the plant itself (and not another taxon)?"""
        if self.ctx['mode'] == 'cultivar_in_species':
            # the sentence must be about the cultivar: it opens with its name ("'Osakazuki'; agm tree-like shrub ...",
            # "A. palmatum 'Bloodgood' is ..."), not one that compares another cultivar with it ("similar to 'Bloodgood'")
            return bool(re.match(r"^\W*(?:(?:[A-Z]\.|[A-Z][a-z]+)\s+[a-z×-]+\s+|the cultivar\s+|cultivar\s+)?['‘’\"“]" + re.escape(self.ctx['cultivar']) + r"['‘’\"”]", s, re.I))
        if SKIP_SECTIONS.search(sec or '') and not (self.ctx['mode'] == 'cultivar_article'): return False
        if self.ctx['mode'] == 'species':
            if OTHER_TAXON.search(s): return False
            ab = re.findall(r'\b([A-Z])\.\s+([a-z]{3,})\b', s)
            if any((g, ep) != (self.ctx['genus'][0], self.ctx['epithet']) for g, ep in ab): return False
            for m in re.finditer(r'\b([A-Z][a-z]+)\s+([a-z]{3,})\b', s):
                if m.group(1) == self.ctx['genus'] and m.group(2) not in (self.ctx['epithet'],) and m.group(2) not in ('species', 'plants', 'is', 'was', 'and', 'can', 'has', 'are', 'grows', 'which', 'may', 'will', 'also', 'were', 'have'):
                    return False
        return True


def measures(sec, s, page, organ_ok=False):
    """height / spread readings of one sentence"""
    out = []
    # a size of one recorded individual (the largest, a champion, "the Bermiego Yew") is not the size of the species; a sentence
    # that starts with a pronoun names its subject elsewhere ("They are 8-13 cm wide" are leaves)
    if RECORD.search(s) or re.match(r'^(They|These|Those|Each|Both)\b', s): return out
    if re.search(r'\b(graz\w*|mow\w*|harvest\w*|clip\w*|hill(ed)? up|transplant\w*|offshoots?|stubble|burn(ed|ing)?|trays?|cells?|pots?|containers?|plugs?|furrows?|apart|spacing|spaced|on centers|on centres|cut (back )?to|when (the )?\w+ (is|are|reach\w*))\b', s, re.I): return out
    # "6m to 30m": one unit for both ends
    s = re.sub(r'\b(\d+(?:[.,]\d+)?)\s*' + UNIT + r'\s*(to|–|-)\s*(\d+(?:[.,]\d+)?)\s*\2\b', r'\1 \3 \4 \2', s)
    # a size at an age ("a 10-year-old tree can be 5-6 m", "after ten years", saplings) is not the mature size
    if re.search(r'\b\w+[- ]years?[- ]old\b|\b(after|in|within|at)\s+(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty)\s+years\b|\bseedlings?\b|\bsaplings?\b|\byoung (trees?|plants?|shrubs?)\b|\bfirst (year|season)\b', s, re.I): return out
    for m in MEAS.finditer(s):
        a = num(m.group(2)); b = num(m.group(3)) if m.group(3) else None; u = unit_m(m.group(4))
        if u is None: continue
        if m.group(4).lower() in ('in', 'inch', 'inches') and not re.match(r'^\s*(tall|high|wide|across|broad|\))', s[m.end():]): continue
        after = s[m.end():m.end() + 40]; before = s[max(0, m.start() - 70):m.start()]
        pre = (m.group('pre') or '').strip().lower()
        # an exceptional or occasional size is not the usual size: "10-20 m or exceptionally 28 m", "rarely 4 m"
        # "over 4 feet", "exceeding 35 m", "more than 50 m" give a lower bound and no size
        if pre in ('over', 'exceeding') and b is None: continue
        if re.search(r'\b(more than|greater than|in excess of|at least)\s*$', before, re.I) and b is None: continue
        if pre in ('rarely', 'seldom') or re.search(r'\b(exceptional(ly)?|rarely|occasionally|sometimes|seldom|at most|in rare cases)\s+(?:up\s+)?(?:to\s+)?(?:over\s+)?$', before, re.I): continue
        kind = 'hw' if DIM_HW.match(after) else 'h' if DIM_H.match(after) else 'w' if DIM_W.match(after) else None
        if not kind:
            # "to 28 metres (92 feet), exceptionally to 43 m tall": the usual size borrows the dimension of the exceptional one
            q = re.match(r'^\s*,?\s*(?:or|and)?\s*(?:exceptionally|rarely|occasionally|sometimes|seldom)\s+', s[m.end():])
            if q:
                m2 = MEAS.match(s, m.end() + q.end())
                if m2:
                    a2 = s[m2.end():m2.end() + 40]
                    kind = 'hw' if DIM_HW.match(a2) else 'h' if DIM_H.match(a2) else 'w' if DIM_W.match(a2) else None
        if not kind:
            if HS_OF.search(before): kind = 'hw'
            elif HEIGHT_OF.search(before + (m.group('pre') or '')): kind = 'h'
            elif SPREAD_OF.search(before + (m.group('pre') or '')): kind = 'w'
        if not kind: continue
        near = before[-55:]
        # the organ test reads the whole clause before the number: "The leaves are ovate, 2-6 cm long and 4-6 mm broad" is a leaf
        clause = re.split(r';|\bwhile\b|\bwhereas\b', s[:m.start()])[-1]
        organ = None
        for om in ORGANS.finditer(clause): organ = om
        if organ and re.search(r'\b(plants?|it|shrubs?|trees?|species|perennials?|herbs?|grass(es)?|sedges?|ferns?|clumps?|crowns?|canopy|mounds?|mats?|bush(es)?)\b', clause[organ.end():], re.I): organ = None
        if re.search(r'\blong\s*(?:\([^)]*\)\s*)?(?:and|by|,|x|×)\s*$', s[max(0, m.start() - 30):m.start()], re.I): continue
        stem = STEMS.search(near)
        measure = 'stated'
        if organ and not organ_ok: continue
        if kind in ('w', 'hw') and COLONY.search(near + after): kind = 'h' if kind == 'hw' else None
        if not kind: continue
        if kind == 'w' and re.search(r'\bdiameter\b', after[:20], re.I) and not re.search(r'\b(crown|clump|mat|canopy|mound)\b', near, re.I): continue
        if stem and kind in ('w', 'hw'): kind = 'h' if kind == 'hw' else None   # "stems 5-15 dm tall and 1.5-3 mm wide": the width is a stem's
        if not kind: continue
        if stem and kind == 'h': measure = 'flowering stem height'
        if re.search(r'\bin cultivation\b|\bin gardens?\b|\bcultivated\b', s, re.I): measure = 'in cultivation' if measure == 'stated' else measure + ', in cultivation'
        elif re.search(r'\bin the wild\b|\bin (its )?native\b|\bin nature\b|\bin habitat\b', s, re.I): measure = 'in the wild' if measure == 'stated' else measure + ', in the wild'
        lo, hi = (a * u, b * u) if b is not None else (None, a * u) if pre in ('up to', 'to', 'reaching', 'reach', 'reaches', 'attains', 'attain', 'attaining') else (a * u, a * u)
        if pre in ('up to',) and b is None: measure = (measure + ', ' if measure != 'stated' else '') + 'up to'
        if lo is not None and hi is not None and lo > hi: lo, hi = hi, lo
        if hi is None or hi <= 0 or hi > 120: continue
        rec = {'min': round(lo, 3) if lo is not None else None, 'max': round(hi, 3), 'raw': s[m.start():m.end() + min(len(after), 14)].strip(), 'measure': measure}
        if kind in ('h', 'hw'): out.append(('height', rec))
        if kind in ('w', 'hw'): out.append(('spread', rec))
    return out


def months_of(sec, s):
    if not FLOWER_WORD.search(s): return None
    if re.search(r'southern hemisphere|australia|new zealand|south africa|argentina|chile', s, re.I): return None
    if re.search(r'\b(fruit|seed|ripen|berries|leaves turn|foliage turns)\w*\b[^.]{0,30}\b' + MON, s, re.I) and not re.search(r'\bflower\w*\b[^.]{0,30}\b' + MON, s, re.I): return None
    mons = set(); seas = set(); found = False
    for m in re.finditer(r"\b(from|between|in|during|by|around|throughout|through|until|to|and|or|is|season|time|period|,)?\s*" + QUAL + "(" + MON[1:-1] + "|" + SEAS[1:-1] + r")\b(?:\s*(?:to|until|through|into|and|or|–|-|—)\s*" + QUAL + "(" + MON[1:-1] + "|" + SEAS[1:-1] + r"))?", s, re.I):
        a, b = m.group(2).lower(), (m.group(3) or '').lower()
        # "may" is a verb as often as a month: only "in/from/by/until/to May" or a May in a range counts
        if a == 'may' and not b and (m.group(1) or '').lower() not in ('from', 'in', 'during', 'until', 'to', 'by', 'between', 'through'): continue
        def mi(x):
            for i, n in enumerate(MONTHS):
                if n.startswith(x[:3]) and (len(x) >= 3): return i + 1
            return None
        if mi(a) and (not b or mi(b)):
            found = True; i, j = mi(a), mi(b) if b else mi(a)
            rng = list(range(i, j + 1)) if j >= i else list(range(i, 13)) + list(range(1, j + 1))
            if len(rng) <= 8: mons.update(rng)
        elif not mi(a) or (b and not mi(b)):
            for x in (a, b):
                if not x: continue
                x = {'autumn': 'fall', 'midsummer': 'summer', 'midwinter': 'winter'}.get(x, x)
                if x in ('spring', 'summer', 'fall', 'winter'): seas.add(x); found = True
            if a and b and a in ('spring',) and b in ('autumn', 'fall'): seas.add('summer')
            if a and b and a in ('summer',) and b in ('winter',): seas.add('fall')
    return ({'months': sorted(mons)} if mons else {'seasons': sorted(seas)}) if found and (mons or seas) else None


def colours_of(s):
    if re.search(r'\b(autumn|fall) (colou?r|foliage)|\bleaves\b[^.]{0,30}\bturn\b|\bfruit|\bberr|\bbark\b|\bstems?\b[^.]{0,15}\b(red|purple|brown)', s, re.I) and not re.search(r'flowers?|petals?|florets?', s, re.I): return None
    out = []
    for rx in (COLOUR_A, COLOUR_B):
        for m in rx.finditer(s):
            seg = m.group(0)
            if re.search(r'\b(leaves|foliage|fruit|berries|seeds|stems|bark|anthers|centre|center|eye|throat|veins|disc|disk|cone|stamens|spots?)\b', seg, re.I) and rx is COLOUR_A: continue
            out += [COLOURS[w.lower()] for w in re.findall(COL, seg, re.I)]
    return sorted(set(out)) or None


GENERA = None


def clean_common(n):
    """one listed common name, or None: list words ("or meadow bistort"), brackets left by the sentence ("canoe birch)"),
    family names (Leguminosae), scientific names of this or another plant ("Andropogon virginicus", "Amelanchier × lamarckii")
    and fragments ("though to distinguish") are not names. A name built on an ethnic slur is not repeated."""
    global GENERA
    if GENERA is None:
        GENERA = {x['parsed']['genus'] for x in json.loads((SRC / 'kb_taxa.json').read_text())['plants'] if x.get('parsed')}
    n = re.sub(r'^(or|and|also|sometimes|simply|just|occasionally|commonly|often|the)\s+', '', n.strip(), flags=re.I)
    n = n.strip(' ()[]{}"\'“”‘’.,;:')
    if not n or n.count('(') != n.count(')'): return None
    if re.search(r'(aceae|^Leguminosae|^Compositae|^Gramineae|^Umbelliferae|^Cruciferae|^Labiatae|^Palmae|^Guttiferae)$', n): return None
    if re.search(r'\bsubsp\.|\bvar\.|×|\bx\s+[a-z]', n): return None
    w = n.split()
    if len(w) >= 2 and w[0] in GENERA and re.match(r'^[a-z-]+$', w[1]): return None
    if re.match(r'^(though|but|which|that|while|whereas|although|because|including|such)\b', n, re.I): return None
    if re.search(r'\bsquaw\b', n, re.I): return None
    return n


def scan(page, sents):
    """all readings of one article for one plant"""
    R = {'height': [], 'spread': [], 'light': [], 'water': [], 'soil': [], 'drought': [], 'ph': [], 'flowering': [], 'colour': [], 'evergreen': [], 'common': [], 'uses': [], 'ecology': [], 'invasive': [], 'rate': [], 'habit': [], 'form': [], 'zone': [], 'rhs': []}
    lead = True
    for i, (sec, s) in enumerate(sents):
        if sec: lead = False
        if lead and i < 3 and page.ctx['mode'] != 'cultivar_in_species':
            for rx in (COMMON, COMMON2):
                m = rx.search(s)
                if m:
                    names = [re.sub(r"^(the|a|an)\s+|[\"“”‘’']", '', x.strip(' ,')).strip() for x in re.split(r",\s*|\s+or\s+|\s+and\s+", m.group(1))]
                    names = [clean_common(n) for n in names]
                    names = [n for n in names if n and 1 <= len(n.split()) <= 4 and not re.search(r'\d|\bknown\b|\bspecies\b|\bgenus\b|\bfamily\b|\bnative\b', n, re.I) and n[0].isalpha()]
                    if names: R['common'].append((names[:6], s))
        if not page.own(sec, s): continue
        scope = 'cultivation' if USE_SECTIONS.search(sec or '') else 'habitat' if HABITAT_SECTIONS.search(sec or '') else 'description'
        # a sentence about where it grows wild is habitat wherever it stands ("an understorey tree in shady woodlands")
        if scope == 'description' and re.search(r'\b(understor(e)?y|woodlands?|forests?|thickets?|meadows|prairies?|swamps?|marsh(es)?|bogs?|fens?|riverbanks?|streambanks?|native to|in the wild|occurs?|occurring|found (in|on|along|throughout))\b', s, re.I) and not re.search(r'\b(in cultivation|cultivated|gardens?|landscap\w*)\b', s, re.I): scope = 'habitat'
        for k, rec in measures(sec, s, page): R[k].append((rec, s, scope))
        fl = months_of(sec, s)
        if fl: R['flowering'].append((fl, s, scope))
        if page.e.get('form') not in ('grass', 'sedge', 'fern'):
            c = colours_of(s)
            if c: R['colour'].append((c, s, scope))
        terms = []
        for k, rx in LIGHT_TERMS:
            for m in rx.finditer(s):
                if NEG.search(s[max(0, m.start() - 30):m.start()]): continue
                if k == 'shade' and any(kk in terms for kk in ('deep_shade', 'filtered_shade', 'part_shade')) and re.search(r'(deep|full|dense|heavy|dappled|filtered|part|partial|light|semi|half|some|open|bright)[- ]+shade', s[max(0, m.start() - 12):m.end()], re.I): continue
                terms.append(k)
        terms = sorted(set(terms))
        # light that falls on the plant's own parts ("internal branches overly shaded by its own canopy") is not its exposure
        if re.search(r'\b(its|their) own (canopy|crown|foliage|leaves)\b|\bself-prun|\b(colou?r(ation)?|hue|tint)\b[^.]{0,30}\bin shaded\b', s, re.I): terms = []
        if terms and re.search(r'\b(grow|grows|growing|prefer|prefers|thrive|thrives|toleran|tolerat|requir|need|best|suit|cultivat|plant|found|occur|habitat|position|situation|site|location|conditions|exposure|sun|shade)\w*', s, re.I):
            R['light'].append((terms, s, scope))
        ws = []
        for k, rx in WATER_TERMS:
            for m in rx.finditer(s):
                if NEG.search(s[max(0, m.start() - 25):m.start()]): continue
                ws.append(k)
        if ws: R['water'].append((sorted(set(ws)), s, scope))
        if DROUGHT.search(s) and not NEG.search(s[max(0, DROUGHT.search(s).start() - 25):DROUGHT.search(s).start()]): R['drought'].append((['drought'], s, scope))
        so = []
        for k, rx in SOIL_TERMS:
            m = rx.search(s)
            if m and not NEG.search(s[max(0, m.start() - 25):m.start()]) and re.search(r'\bsoils?\b|\bdrain|\bground\b|\bsubstrat|\bconditions\b|\bloam', s, re.I): so.append(k)
        if so: R['soil'].append((sorted(set(so)), s, scope))
        p = PH.search(s)
        if p and 3 <= float(p.group(1)) < float(p.group(2)) <= 9.5: R['ph'].append(({'min': float(p.group(1)), 'max': float(p.group(2))}, s, scope))
        for m in EVERG.finditer(s):
            if EVER_CTX_NEG.search(s[:m.start()][-40:]): continue
            w = (m.group(1) or m.group(5) or m.group(6) or '').lower()
            if re.search(r'\bforests?\b|\bwoods?\b|\bwoodlands?\b', s[m.end():m.end() + 12], re.I): continue
            R['evergreen'].append((w, s, scope))
        if (USE_SECTIONS.search(sec or '') or lead) and USE_VERB.search(s):
            us = [k for k, rx in USES if rx.search(s) and not NEG.search(s[max(0, rx.search(s).start() - 25):rx.search(s).start()])]
            if us: R['uses'].append((us, s, scope))
        es = [k for k, rx in ECO if rx.search(s)]
        if es: R['ecology'].append((es, s, scope))
        if INVASIVE.search(s) and not NEG.search(s[max(0, INVASIVE.search(s).start() - 30):INVASIVE.search(s).start()]) and not re.search(r'\bpotentially\b|\bcan become\b|\bmay become\b|\bcould\b|\bconcern\b', s, re.I):
            places = [pl for pl, rx in INV_PLACE if rx.search(s)]
            if places: R['invasive'].append((places[0], s, scope))
        rs = [k for k, rx in RATE if rx.search(s)]
        if len(rs) == 1: R['rate'].append((rs[0], s, scope))
        hb = [k for k, rx in HABIT if rx.search(s) and not NEG.search(s[max(0, rx.search(s).start() - 20):rx.search(s).start()])]
        # "erect twigs from prostrate stems": a plant that lies on the ground is not upright because parts of it stand up
        if 'habit:upright' in hb and re.search(r'\b(prostrate|procumbent|decumbent|trailing|creeping|mat[- ]forming|sprawling)\b', s, re.I): hb.remove('habit:upright')
        if hb: R['habit'].append((hb, s, scope))
        fm = [k for k, rx in FORMS if rx.search(s)]
        if fm: R['form'].append((fm, s, scope))
        if re.search(r'\bUSDA\b|\bhardiness zones?\b|\bhardy (in|to|from) zones?\b', s, re.I):
            z = ZONE.search(s)
            if z:
                a, b = int(z.group(1)), int(z.group(3)) if z.group(3) else None
                if 1 <= a <= 13 and (b is None or a <= b <= 13): R['zone'].append(({'min': a, 'max': b if b is not None else None}, s, scope))
        h = RHS_H.search(s)
        if h: R['rhs'].append((('H' + (h.group(1) or h.group(3))).upper(), s, scope))
    return R


def main():
    T = {x['plantId']: x for x in json.loads((SRC / 'kb_taxa.json').read_text())['plants']}
    W = json.loads((CACHE / 'wikipedia.json').read_text())
    forms = {p['id']: p.get('growthForm') for p in json.loads((SRC.parent / 'seed.json').read_text())['plants']}
    out = {}
    for pid, v in W.items():
        t = T[pid]; P = t['parsed']; res = []
        base = {'genus': P['genus'], 'epithet': P['epithet'], 'cultivar': t.get('cultivar')}
        e = {'plantId': pid, 'form': forms.get(pid) or (t.get('form'))}
        if not t.get('cultivar'):
            if v.get('species'): res.append(('species', v['species'], scan(Page(e, {**base, 'mode': 'species'}), list(sentences(v['species']['text'])))))
        else:
            if v.get('cultivar'): res.append(('cultivar_article', v['cultivar'], scan(Page(e, {**base, 'mode': 'cultivar_article'}), list(sentences(v['cultivar']['text'])))))
            if v.get('species'): res.append(('cultivar_in_species', v['species'], scan(Page(e, {**base, 'mode': 'cultivar_in_species'}), list(sentences(v['species']['text'])))))
        out[pid] = [{'mode': mode, 'title': pg['title'], 'pageid': pg['pageid'], 'revid': pg['revid'], 'timestamp': pg['timestamp'], 'url': pg['url'], 'readings': {k: x for k, x in R.items() if x}} for mode, pg, R in res]
    (CACHE / 'wikipedia_values.json').write_text(json.dumps(out, ensure_ascii=False, indent=0))
    from collections import Counter
    c = Counter(k for v in out.values() for pg in v for k in pg['readings'])
    print('plants with a page read:', sum(1 for v in out.values() if v), dict(c.most_common()), file=sys.stderr)


if __name__ == '__main__':
    main()
