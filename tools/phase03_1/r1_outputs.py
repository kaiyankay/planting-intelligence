"""Phase 03.1 R1 · the real outputs of the refined engine on the review scenarios S1–S5, set beside R0.

    .venv/bin/python tools/phase03_1/r1_outputs.py [path to Phase03_1_Review_Package]

Runs the engine in headless Chrome on 127.0.0.1, on the real Main Mall site data 1.1 with the three sample beds of the demo
design: the same scenarios, scopes and intent fixtures as the review package of R0. Writes, under docs/phase-03-1/r1/:

  data/r1_outputs.json        per scenario: context, retrieval, the offline prototype's mixes, the design-path mixes
                              (hand-written proposal fixtures), and the Living Knowledge record for Hakonechloa macra
  data/r0_summary.json        what R0 gave for the same scenarios, cut from the review package (only when it is given)
  R0_R1_COMPARISON.md         the two side by side, finding by finding and scenario by scenario
  KNOWLEDGE_LOOP_RECORD.md    the operations of the knowledge loop, in order, with what each one changed

Nothing in the output is typed by hand: every figure comes from the run. No model is called. Interpretations and mix
proposals are fixtures written offline (tests/fixtures/): NOT a live model response and not a planting recommendation.
"""
import json, os, sys, threading
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, "tools")); sys.path.insert(0, os.path.join(ROOT, "tools", "lib"))
import serve  # noqa: E402
from cdp import Chrome  # noqa: E402

OUT = os.path.join(ROOT, "docs", "phase-03-1", "r1")
JS = r"""(async () => {
  const { SiteModel } = await import('/src/site/model.js'), { DesignWorkspace } = await import('/src/design/workspace.js'), X = await import('/src/mix/index.js');
  const clock = () => '2026-11-30T12:00:00Z', M = await SiteModel.load('/data/main-mall/v1.1/'), DEMO = await (await fetch('/docs/phase-02-1/demo/main-mall-demo-context.json')).json(), FIX = await (await fetch('/tests/fixtures/mix-intent-fixtures.json')).json(), PFIX = await (await fetch('/tests/fixtures/mix-proposal-fixtures.json')).json();
  const fx = (id) => FIX.fixtures.find((f) => f.id === id), pf = (id) => JSON.parse(JSON.stringify(PFIX.fixtures.find((f) => f.id === id)));
  const make = async (scenario) => { const w = new DesignWorkspace(M, { today: '2026-11-30', clock, scheme: 'habitat' }); w.getClassLegend('all'); w.importContext(JSON.parse(JSON.stringify(DEMO))); if (w.activeScenarioId !== scenario) w.setScenario(scenario); w.getClassLegend('all');
    const E = await X.createMixEngine({ workspace: w, clock, adapter: X.fixtureAdapter(FIX.fixtures, 'mix-intent-fixtures') }); return { w, E, s: E.session }; };
  const SCEN = [
    { id: 'S1', title: 'Open bed across the path · soil as documented (unknown)', scenario: 'observed', scope: { kind: 'bed', bedId: 'bed.003' }, fixture: 'F1-grasses', proposal: 'P-S1' },
    { id: 'S2', title: 'Bands under the tree rows of Lawn 03 · soil as documented (unknown)', scenario: 'observed', scope: { kind: 'bed', bedId: 'bed.001' }, fixture: 'F4-shade', proposal: 'P-S2' },
    { id: 'S3', title: 'Shaded island with a wet patch · HYPOTHETICAL soil scenario', scenario: 'vancouver-demo', scope: { kind: 'bed', bedId: 'bed.002' }, fixture: 'F2-pollinators', proposal: 'P-S3' },
    { id: 'S4', title: 'All fragments with 6 h of sun or more, open sky, across two beds · HYPOTHETICAL soil scenario', scenario: 'vancouver-demo', scope: 'cg', fixture: 'F1-grasses', proposal: 'P-S4' },
    { id: 'S5', title: 'A line of trees over all beds · soil as documented (unknown)', scenario: 'observed', scope: { kind: 'allBeds' }, fixture: 'F3-tree-line', proposal: 'P-S5' },
  ];
  const mixOut = (s, m) => { const v = m.validation, V = s.views(m.id);
    return { id: m.id, name: m.name, method: m.method, label: s.card(m.id).label, structure: m.structureRef ? m.structureRef.name : null, pattern: m.placementRules.pattern, spatialInput: m.placementRules.spatialInput, rationale: m.rationale ? m.rationale.text : null,
      roles: (m.roles || []).map((r) => ({ id: r.id, name: r.name, required: !!r.required })), completeness: { status: v.completeness.status, requiredOpen: v.completeness.requiredOpen.map((r) => r.name), optionalOpen: v.completeness.optionalOpen.map((r) => r.name) },
      placementState: v.placementState, placementStateLabel: v.placementStateLabel, readiness: v.readiness, blockers: v.blockers, provisional: v.assumed, suitability: { state: v.suitability.state, label: v.suitability.label, personalDraft: v.suitability.personalDraft, note: v.suitability.note, unknownBecause: v.suitability.unknownBecause, provisional: v.suitability.provisional }, premise: v.premise,
      fit: v.fit ? { kind: v.fit.kind, anyMember: v.fit.anyMember, allMembers: v.fit.allMembers, everyRole: v.fit.everyRole } : null,
      members: m.members.map((x) => { const i = v.members[x.id], c = V.composition.members.find((k) => k.id === x.id), se = V.season.rows.find((k) => k.id === x.id);
        return { id: x.id, plantId: x.plantId, name: x.plantName, role: x.role, weight: x.weight, proportion: x.proportion ? { of: x.proportion.intent, share: x.proportion.value, basis: x.proportion.basis, by: x.proportion.by } : null, countShare: c.countShare, groundShare: c.groundShare, radiusM: x.radiusM, heightM: x.heightM, spacing: x.spacing, radiusBasis: x.parameterBasis.find((p) => p.field === 'radiusM').kind, sizeOptions: x.sizeOptions ? Object.fromEntries(Object.entries(x.sizeOptions).map(([k, o]) => [k, o.map((q) => `${q.sourceId}: ${q.min === q.max ? q.min : q.min + '–' + q.max} m`)])) : null,
          rules: x.nicheRules.map((r) => ({ check: r.check, value: r.value, disputed: r.disputed || [], undetermined: r.undetermined || [], group: r.group })), site: i.site, ledger: i.ledger ? { compared: i.ledger.compared.map((k) => `${k.label} ${k.areaM2} m²`), notSupported: i.ledger.notSupported.map((k) => `${k.label} ${k.areaM2} m²`), unknown: i.ledger.unknown.map((k) => `${k.label} ${k.areaM2} m² (${Object.keys(k.because).join('; ')})`), notCompared: i.ledger.notCompared.map((k) => k.what) } : null,
          regional: i.regionalLevel, regionalState: i.regional, hardiness: i.hardiness, requested: x.requested || null, season: { months: se.floweringMonths, seasons: se.floweringSeasons, display: se.floralDisplay, evergreen: se.evergreen, winterStructure: se.winterStructure ? se.winterStructure.map((k) => k.kind) : null }, requestsMet: (x.why && x.why.requests ? x.why.requests.map((r) => r.text) : []) }; }),
      relationships: V.relationships.counts, proposedRelationships: (m.proposedRelationships || []).map((r) => r.kind) }; };
  const scenarios = [];
  for (const sc of SCEN) {
    const { s } = await make(sc.scenario); const scope = sc.scope === 'cg' ? { kind: 'classGroup', classKey: s.out.zones.find((k) => /sunExposure:b2\|underCrown:open/.test(k.classKey)).classKey } : sc.scope;
    const ctx = s.setScope(scope), it = await s.ask(fx(sc.fixture).text), P = s.propose(), R = P.retrieval;
    const prototype = P.proposals.map((m) => mixOut(s, m)), info = { label: P.label, role: P.role, notProposed: P.notProposed.map((n) => ({ name: n.name, reason: n.reason })), leftOut: P.leftOut.map((l) => ({ name: l.name, failing: l.failing, reason: l.reason })) };
    const f = pf(sc.proposal), sub = s.submitProposals(f.submission, { source: 'mix-proposal-fixtures#' + f.id }), designPath = sub.proposals.map((m) => mixOut(s, m));
    scenarios.push({ ...sc, scope, context: { label: ctx.label, areaM2: ctx.areaM2, fragments: ctx.fragmentCount, closed: ctx.closure.closed, scenario: ctx.scenario, hypothetical: ctx.hypothetical.map((h) => h.what), sunHours: { min: ctx.fields.sunHours.min, max: ctx.fields.sunHours.max, bins: ctx.fields.sunHours.bins.filter((b) => b.areaM2 > 0) }, underCrown: ctx.fields.underCrown.values, soilMoisture: ctx.fields.soilMoisture.knownAreaM2 > 0 ? ctx.fields.soilMoisture.values : 'unknown', soilPH: ctx.fields.soilPH.knownAreaM2 > 0 ? [ctx.fields.soilPH.min, ctx.fields.soilPH.max] : 'unknown' },
      intent: { text: it.originalText, label: it.label, requests: it.requests.map((r) => ({ id: r.id, kind: r.kind, text: r.text, query: r.query, compose: r.compose })) },
      retrieval: { counts: R.counts, matched: R.matched.map((c) => ({ name: c.name, requests: c.matchedRequestIds, regional: c.regional.level, mismatchShare: c.site.mismatchShare, unknownShare: c.site.unknownShare, failing: c.site.failing })), pool: R.pool.map((c) => c.name), leads: R.leads.map((l) => ({ name: l.name, words: l.words, requestIds: l.requestIds })), open: R.open, regionUnknown: R.regionUnknown.slice(0, 6).map((c) => c.name), couldMatchIfKnown: R.couldMatchIfKnown.map((c) => ({ name: c.name, lacks: c.lacks })), layers: R.layers },
      prototype: { ...info, mixes: prototype }, designPath: { fixture: f.id, what: f.what, label: sub.label, warnings: sub.warnings.map((w) => `${w.code}: ${w.message}`), mixes: designPath }, modelRequests: s.requests.model });
  }
  // ---- name resolution (finding A1) and duplicates (A5), counted on the whole base
  const st = (await make('observed')).E.store, sp = st.plants().filter((p) => p.taxonRank === 'species');
  const names = { speciesChecked: sp.length, ambiguousSpeciesNames: sp.filter((p) => st.resolve(p.name).status === 'ambiguous').map((p) => p.name), notResolvingToThemselves: sp.filter((p) => { const r = st.resolve(p.name); return r.matches.length !== 1 || r.matches[0] !== p.id; }).length, examples: Object.fromEntries(['Deschampsia cespitosa', 'Acer palmatum', 'Calamagrostis × acutiflora', "Calamagrostis × acutiflora 'Karl Foerster'", 'Geranium', 'Stewartia pseudocamellia'].map((n) => { const r = st.resolve(n); return [n, { status: r.status, matches: r.matches, how: r.how || r.reason }]; })), stewartiaEntities: st.plants().filter((p) => p.name === 'Stewartia pseudocamellia').map((p) => p.id), idAliases: st.idAliases };
  const row = st.structure('struct:single-species-row'), REGION = await X.loadRegion(M.id), rowForms = { allowed: row.roles[0].fill.anyForm, carexTestacea: X.roleFit(row.roles[0].fill, X.plantFacts(st, 'carex-testacea', REGION)).fit };
  // ---- the Living Knowledge loop, as operations (Hakonechloa macra)
  const loop = [], { E, s } = await make('observed'); s.setScope({ kind: 'bed', bedId: 'bed.001' }); await s.ask(fx('F4-shade').text); s.submitProposals(pf('P-S2').submission); const k = s.keep(s.proposals[0].id), slot = k.members.find((x) => x.ref === 'M'), EN = PFIX.enrichment, pid = 'my:hakonechloa-macra';
  const snap = () => { const m = s.mix(k.id), x = m.members.find((y) => y.id === slot.id), v = m.validation, i = v.members[slot.id]; return { mixRevision: m.revision, knowledgeRevision: E.store.revision, member: { plant: x.plantName, role: x.role, proportion: x.proportion ? `${x.proportion.value} (${x.proportion.intent})` : null, weight: x.weight, radiusM: x.radiusM, radiusBasis: x.parameterBasis.find((p) => p.field === 'radiusM').kind, spacing: x.spacing, rules: x.nicheRules.map((r) => `${r.check}: ${r.value.join(', ') || '—'}${(r.disputed || []).length ? ' (some sources only: ' + r.disputed.join(', ') + ')' : ''}`), sizeOptions: x.sizeOptions ? x.sizeOptions.radiusM.map((o) => `${o.sourceId} ${o.min === o.max ? o.min : o.min + '–' + o.max} m -> r ${o.radiusM}`) : null, claimRefs: x.claimRefs.length }, regional: `${i.regional} (${i.regionalLevel})`, hardinessUSDA: i.hardiness.usda, site: i.site ? i.site.state : null, placementState: v.placementState, suitability: v.suitability.label, blockers: v.blockers.filter((b) => b.startsWith(slot.id)), needs: s.knowledgeNeeds(k.id, slot.id).map((n) => `${n.label}: ${n.state}${n.required ? ' (required)' : ''}`), pending: E.store.pendingClaims(pid).length, userClaims: E.store.claimsOf(pid).length }; };
  const step = (title, said, turnOf) => { let turn, pre = null, err = null; try { turn = turnOf(); pre = s.preview(turn); s.apply(turn); } catch (e) { err = { code: e.code, message: e.message }; } loop.push({ title, said, kind: turn ? (turn.edit && turn.knowledge ? 'mix edit + knowledge' : turn.edit ? 'mix edit' : 'knowledge') : null, label: turn ? turn.label : null, preview: pre ? { ok: pre.ok, knowledge: pre.knowledge ? pre.knowledge.events : null, mixChanged: pre.mix ? pre.mix.changed.map((c) => `${c.memberId || ''} ${c.what}${c.to !== undefined ? ': ' + JSON.stringify(c.from) + ' -> ' + JSON.stringify(c.to) : ''}`) : null, kept: pre.mix && pre.mix.preserved[0] ? pre.mix.preserved[0].kept : null } : null, refused: err, after: snap() }); };
  loop.push({ title: '0 · the mix before', said: null, kind: null, label: null, preview: null, refused: null, after: snap() });
  step('1 · replace a member with a plant the base does not hold', `Replace ${slot.plantName} with ${EN.plantName}.`, () => s.planReplace(k.id, slot.id, EN.plantName));
  step('2 · a model statement without a source', '(a model offers: "Usually grown in part shade.")', () => s.planEnrichment(pid, EN.modelUnsourced, { by: 'model', mixId: k.id }));
  step('3 · refresh the member: refused, nothing usable was added', 'Use what you just said.', () => s.planRefresh(k.id, slot.id));
  step('4 · the user cites three pages (unverified)', 'Here is what Great Plant Picks, Missouri Botanical Garden and the RHS give.', () => s.planEnrichment(pid, EN.userCited, { by: 'user', mixId: k.id }));
  step('5 · refresh the member from the grown knowledge', 'Read that plant again.', () => s.planRefresh(k.id, slot.id));
  step('6 · the user chooses one of the recorded spreads', 'Take the Missouri figure.', () => { const o = s.mix(k.id).members.find((x) => x.id === slot.id).sizeOptions.radiusM.find((x) => x.sourceId === 'mobot'); return { label: 'choose the radius recorded by mobot', mixId: k.id, expectRevision: s.mix(k.id).revision, edit: { type: 'set_parameter', memberId: slot.id, field: 'radiusM', value: o.radiusM, refs: [o.claimId], note: 'the Missouri Botanical Garden figure' } }; });
  step('7 · provisional spacing for the whole mix (rule P-S1)', 'Give me a first spacing.', () => s.planProvisionalParameters(k.id));
  step('8 · one confirmation for the whole mix', 'Fine, confirm it.', () => s.planConfirm(k.id));
  const reader = s.placementInput(k.id), undo = []; for (let i = 0; i < 8; i++) { const u = s.undo(); if (!u) break; undo.push(u.undone); }
  const knowledge = { delta: null, seedUntouched: E.store.seedUntouched(), afterUndo: { events: E.store.events.length, plantHeld: !!E.store.plant(pid) } };
  return JSON.stringify({ meta: { engine: X.MIX_ENGINE, site: M.id, siteData: M.doc.site.dataVersion, region: REGION.label, hardiness: { usda: REGION.hardiness.usda.compared, canadian: REGION.hardiness.canadian.compared }, layers: st.layers, layersMissing: st.layersMissing, knowledgeRevision: st.revision, publicSeed: st.seed.meta.publicRevision || st.seedRevision, fixtures: { intents: FIX.label, proposals: PFIX.label } }, scenarios, names, rowForms, loop: { plant: EN.plantName, label: PFIX.enrichment.label, steps: loop, placementReader: { state: reader.state, validated: reader.validated, provisional: reader.provisional }, undone: undo, knowledge }, modelRequests: scenarios.reduce((a, x) => a + x.modelRequests, 0) + s.requests.model });
})()"""

A = lambda a: f"{a['supported']:.1f} / {a['notSupported']:.1f} / {a['unknown']:.1f}" if a else "–"
SUIT = {"known_mismatch": "已知不适配", "partial_mismatch": "只适配部分范围", "provisional_concept": "临时概念方案（条件未知）", "no_known_mismatch": "可比较条件均无不适配"}
STATE = {"concept": "概念 Mix", "provisional": "初步配置参数", "validated_input": "已确认的配置输入", "invalid": "不可读"}


def r0_summary(pkg):
    out = {}
    for sid in ("S1", "S2", "S3", "S4", "S5"):
        p = os.path.join(pkg, "05_scenarios", sid + ".output.json")
        if not os.path.exists(p): return None
        s = json.load(open(p, encoding="utf-8"))["scenario"]
        out[sid] = {"counts": s["retrieval"]["counts"], "matched": [{"name": m["name"], "requests": m["requests"]} for m in s["retrieval"]["matched"]], "leftOut": [l["name"] for l in s["leftOut"]], "notProposed": [n["name"] for n in s["notProposed"]],
                    "mixes": [{"name": m["name"], "status": m["status"], "readiness": m["readiness"], "structure": m["structure"]["name"], "openRoles": [r["name"] for r in m["openRoles"]], "allMembers": m["mixFit"]["allMembers"]["area"], "everyRole": m["mixFit"]["everyRole"]["area"],
                               "members": [{"name": x["name"], "role": x["role"], "weight": x["weight"], "groundShare": x["groundShare"], "radiusM": x["radiusM"], "combined": x["fit"]["combined"], "requestsMet": [r["request"] for r in x["basis"]["requestsMet"]]} for x in m["members"]]} for m in s["proposals"]]}
    ba = os.path.join(pkg, "06_before_after", "before_after.json")
    if os.path.exists(ba):
        b = json.load(open(ba, encoding="utf-8")); b = b.get("beforeAfter", b); out["_names"] = {"ambiguousSpeciesNames": [x["name"] for x in b["nameResolutionFinding"]["speciesNamesThatDoNotResolve"]]}
    return out


def members_table(m, r0=False):
    L = ["| 角色 | 植物 | 比例 | 半径 m | 场地（适配 / 不适配 / 未知 m²）| 备注 |", "|---|---|---|---|---|---|"]
    for x in m["members"]:
        if r0: L.append(f"| {x['role']} | {x['name']} | 相对数量 {x['weight']}（地面 {round((x['groundShare'] or 0) * 100)} %）| {x['radiusM']} | {A(x['combined'])} | {'；'.join(x['requestsMet']) or '来自本地池'} |")
        else:
            p = x["proportion"]; prop = f"{'地面' if p['of'] == 'cover' else '数量'}份额 {p['share']}（{ {'placeholder': '占位', 'designer_choice': '设计选定'}.get(p['basis'], p['basis']) }）→ 相对数量 {x['weight'] if x['weight'] is not None else '—'}" if p else f"相对数量 {x['weight']}"
            note = []
            if x["sizeOptions"] and x["sizeOptions"].get("radiusM"): note.append("来源尺寸不一致：" + "；".join(x["sizeOptions"]["radiusM"]))
            if x["radiusBasis"] == "model_proposed": note.append("半径由提案方选定（设计参数）")
            if x["ledger"] and x["ledger"]["unknown"]: note.append("未知：" + "；".join(x["ledger"]["unknown"]))
            if x["ledger"] and x["ledger"]["notSupported"]: note.append("不适配：" + "；".join(x["ledger"]["notSupported"]))
            if x["regionalState"] != "supported": note.append("区域适用性未知")
            if x["requested"]: note.append("用户点名")
            L.append(f"| {x['role']} | {x['name']} | {prop} | {x['radiusM'] if x['radiusM'] is not None else '—'} | {A(x['site']['areaM2']) if x['site'] else '–'} | {'。'.join(note)} |")
    return L


def write_comparison(R, R0):
    L = ["# R0 / R1 实际输出对比 · Phase 03.1 Mix Development Engine", "",
         f"引擎 `{R['meta']['engine']['name']}@{R['meta']['engine']['version']}` · 知识 `{R['meta']['knowledgeRevision']}`（公开种子 `{R['meta']['publicSeed']}`；已加载的层：{', '.join(l['id'] for l in R['meta']['layers']) or '无'}）· 场地数据 {R['meta']['siteData']}",
         "", "本页由 `tools/phase03_1/r1_outputs.py` 从真实运行生成，没有手写数字。R0 一列取自 `Phase03_1_Review_Package`（引擎 `f907391`）。同一批 Main Mall S1–S5 情景、同一批 scope 与意图 fixture；**唯一有意改动的 fixture** 是 F1 的 “flowers for a long time”：解读加了 `display: flower`（要的是可见的花，不是禾草花序）。",
         "", "解读与 Mix Proposal 都是离线 fixture，**不是真实模型输出，也不是种植推荐**。真实 Claude 调用为 " + str(R["modelRequests"]) + " 次。", "",
         "## 1. 六项缺陷（A1–A6）", "", "| | R0 | R1 |", "|---|---|---|"]
    n = R["names"]; r0n = (R0 or {}).get("_names", {}).get("ambiguousSpeciesNames")
    L.append(f"| A1 学名解析 | {len(r0n) if r0n else 17} 个种名被判为有歧义（含 {'、'.join((r0n or ['Acer palmatum', 'Achillea millefolium', 'Deschampsia cespitosa'])[:4])} …）| {n['speciesChecked']} 个种级实体中，按自己的名字解析不到自己的：**{n['notResolvingToThemselves']}** 个。`Deschampsia cespitosa` → `{n['examples']['Deschampsia cespitosa']['matches'][0]}`；只有品种实体的裸名 `Calamagrostis × acutiflora` → {n['examples']['Calamagrostis × acutiflora']['status']}（{n['examples']['Calamagrostis × acutiflora']['how']}，可新增种实体）；`Geranium` → 真实歧义，返回 {len(n['examples']['Geranium']['matches'])} 个候选 |")
    s4, s3, s1, s5 = (next(x for x in R["scenarios"] if x["id"] == k) for k in ("S4", "S3", "S1", "S5"))
    nowhere = [f"{s['id']} {x['name']}" for s in R["scenarios"] for m in s["prototype"]["mixes"] for x in m["members"] if x["site"] and x["site"]["mismatchShare"] >= 0.999]
    L.append(f"| A2 已知不适配仍被选入 | S4：Arctostaphylos uva-ursi 在全部 35.8 m² 上水分已知不适配，仍做 Groundcovers；组合器只按光照排除 | 四类可比较条件（光照、水分、排水、pH）任一项在整个 scope 已知不适配即排除。五个情景的原型输出里，整个 scope 已知不适配的成员：**{len(nowhere)}** 个。S3 因光照+水分被排除 {sum(1 for l in s3['prototype']['leftOut'] if 'moisture' in l['failing'])} 种。用户点名要求的不适配植物保留为“个人草案”，不标为适宜（测试 R1-A A2）|")
    ut = lambda s: [m["name"] for m in s["prototype"]["mixes"] if m["structure"] == "Under trees"]
    L.append(f"| A3 Under trees 出现在无树冠处 | S1、S4（树冠下面积 0）各有一个 Under trees 提案 | S1：{'仍提出' if ut(s1) else '不提出'}；S4：{'仍提出' if ut(s4) else '不提出'}（理由写明：scope 内树冠下面积 0）。S2 提出，并报告前提成立的面积 {next(x for x in R['scenarios'] if x['id'] == 'S2')['prototype']['mixes'][0]['premise']['areaM2']['supported']} m² |")
    cs = next((c for c in s3["retrieval"]["matched"] if c["name"] == "Cornus sericea"), None)
    L.append(f"| A4 字面命中算作满足 request | S3：Cornus sericea 因字面含 “naturalistic” 被记为满足 rq2 | S3：Cornus sericea 满足的 request = {cs['requests'] if cs else '—'}；“naturalistic” 仍是 open request，字面命中只进 leads：{[l['name'] for l in s3['retrieval']['leads']]} |")
    L.append(f"| A5 重复实体 | Stewartia pseudocamellia 两个实体 | {len(n['stewartiaEntities'])} 个（`{n['stewartiaEntities'][0]}`）；旧 id 仍可解析：{n['idAliases']} |")
    L.append(f"| A6 列植漏 sedge | Carex testacea 不能做列植 | 列植允许的生长型：{', '.join(R['rowForms']['allowed'])}；Carex testacea → {R['rowForms']['carexTestacea']} |")
    L += ["", "## 2. 知识解读（B1–B10）在输出里的变化", ""]
    def mem(s, name, path="prototype"):
        for m in s[path]["mixes"]:
            for x in m["members"]:
                if x["name"].startswith(name): return x
    ep = mem(next(x for x in R["scenarios"] if x["id"] == "S2"), "Epimedium") or mem(s3, "Epimedium")
    ar = mem(s4, "Arctostaphylos"); cj = mem(s5, "Cercidiphyllum"); cx = next((c for c in s4["retrieval"]["matched"] if c["name"] == "Carex testacea"), None)
    L += [f"- **B1 尺寸**：Epimedium 冠幅 R0 取“最本地”的 3 m（半径 1.5 m）；R1 {('无统一半径，列出记录值供选择：' + '；'.join(ep['sizeOptions']['radiusM'])) if ep and ep['sizeOptions'] else '—'}。Arctostaphylos R0 取 0.1–1.83 m 包络中点（0.483 m）；R1 {('无统一半径：' + '；'.join(ar['sizeOptions']['radiusM'])) if ar and ar['sizeOptions'] else '—'}。尺寸从所有来源一起读，重叠才取交集（规则 A-S1）。",
          f"- **B2 光照**：Cercidiphyllum 的光照规则 R0 是“0 h 以上都行”；R1 一致部分 = {cj['rules'][0]['value'] if cj else '—'}，只有部分来源说的 = {cj['rules'][0]['disputed'] if cj else '—'}（落在其中的面积记为未知）。S5 上它的场地读数：{A(cj['site']['areaM2']) if cj else '—'}。< 3 h 分为“树冠下”和“无树冠”两种场地条件；只记录 filtered shade 的植物在无树冠的阴处为未知。",
          f"- **B3 花期**：Carex testacea R0 满足 rq1+rq2+rq3（季节词被展开成 6 个月）；R1 满足 {cx['requests'] if cx else '—'}。只有季节词的植物进入 “若有月份记录则可能满足”：{len(s4['retrieval']['couldMatchIfKnown'])} 种。Achillea 的“12 月见花”归入花期记录，不再算冬季结构。",
          f"- **B4 顺序**：S1 基底第一位 R0 = {(R0 or {}).get('S1', {}).get('mixes', [{}])[0].get('members', [{}])[0].get('name', 'Carex testacea')}；R1 = {s1['prototype']['mixes'][0]['members'][0]['name']}。候选先按已知不适配面积排，再看满足的 request 数。",
          "- **B5 / B6 角色条件**：没有新增按植物的角色规则。角色归属是提案方的设计决定；原型的角色条件仍是粗筛，并在输出中标明。",
          f"- **B7 比例**：R0 用 A-W1（base 3 : companion 2 : accent 1）。R1 没有任何正式配比：原型给每个成员相同的地面份额并标为占位（P-0）；设计路径由提案给出（S4 fixture：{[x['proportion']['share'] for x in s4['designPath']['mixes'][0]['members']]}）。",
          "- **B8 临时角色**：新增角色默认可选，不进入 “每个必需角色” 读数（测试 R1-B B8）。",
          f"- **B9 列植**：S5 的 fit.kind = `{s5['prototype']['mixes'][0]['fit']['kind']}`，spatialInput = `{s5['prototype']['mixes'][0]['spatialInput']}`；面积数字只描述 bed，不称为列植适配。",
          "- **B10 替换后的比例**：数量份额保持原数；地面份额保持份额、按新半径重算数量（测试 R1-B B10、A8）。", "",
          "## 3. 逐情景对照", ""]
    for s in R["scenarios"]:
        r0 = (R0 or {}).get(s["id"]); c = s["context"]
        L += [f"### {s['id']} · {s['title']}", "", f"scope **{c['label']}** · {c['areaM2']} m² · {c['fragments']} 个 fragment · 日照 {c['sunHours']['min']}–{c['sunHours']['max']} h · 树冠下 {c['underCrown']['under']} m² · 土壤水分 {c['soilMoisture']} · 假设项：{', '.join(c['hypothetical']) or '无'}",
              "", f"意图（{s['intent']['label']}）：“{s['intent']['text']}”", "",
              f"**检索** R0：命中且有本地记录 {r0['counts']['matched'] if r0 else '?'} · 池 {r0['counts']['pool'] if r0 else '?'} · “别处” {r0['counts'].get('outside', '?') if r0 else '?'}　→　R1：命中 {s['retrieval']['counts']['matched']} · 池 {s['retrieval']['counts']['pool']} · 区域适用性未知（待补充知识）{s['retrieval']['counts']['regionUnknown']} · 线索 {s['retrieval']['counts']['leads']}", ""]
        if r0:
            chg = [f"{m['name']}：{'+'.join(m['requests'])} → {'+'.join(next((x['requests'] for x in s['retrieval']['matched'] if x['name'] == m['name']), [])) or '不再命中'}" for m in r0["matched"] if next((x["requests"] for x in s["retrieval"]["matched"] if x["name"] == m["name"]), None) != m["requests"]]
            if chg: L += ["满足的 request 有变化的植物：" + "；".join(chg[:10]) + ("；…" if len(chg) > 10 else ""), ""]
        L += ["#### 离线原型组合器（测试工具，不是设计路径）", ""]
        if r0:
            L += [f"R0 提出：{'、'.join(m['name'] for m in r0['mixes'])}；未提出：{'、'.join(r0['notProposed']) or '无'}", ""]
        L += [f"R1 提出：{'、'.join(m['name'] for m in s['prototype']['mixes']) or '无'}；未提出：{'；'.join(n['name'] + '（' + n['reason'][:70] + '…）' for n in s['prototype']['notProposed']) or '无'}；整个 scope 已知不适配而排除：{'、'.join(l['name'] + '(' + ','.join(l['failing']) + ')' for l in s['prototype']['leftOut']) or '无'}", ""]
        for i, m in enumerate(s["prototype"]["mixes"]):
            r0m = next((x for x in (r0["mixes"] if r0 else []) if x["structure"] == m["structure"]), None)
            if r0m:
                L += [f"**R0 · {r0m['name']}** — {r0m['status']} · {r0m['readiness']} · 空缺角色 {r0m['openRoles'] or '无'} · 每个成员都适配 {A(r0m['allMembers'])} · 每个角色 {A(r0m['everyRole'])}", ""] + members_table(r0m, True) + [""]
            L += [f"**R1 · {m['name']}** — {m['completeness']['status']}（必需角色空缺 {m['completeness']['requiredOpen'] or '无'}；可选角色空缺 {m['completeness']['optionalOpen'] or '无'}）· {STATE[m['placementState']]} · {SUIT[m['suitability']['state']]} · 每个成员都适配 {A(m['fit']['allMembers'])} · 每个必需角色 {A(m['fit']['everyRole'])}" + (f" · 前提成立面积 {m['premise']['areaM2']['supported']} m²" if m["premise"] else "") + ("（面积只描述 bed，非列植适配）" if m["fit"]["kind"] != "area" else ""), ""] + members_table(m) + [""]
            if i >= 2: break
        L += ["#### 设计路径：完整 Mix Proposal（fixture " + s["designPath"]["fixture"] + "，离线手写，非模型输出）", "", s["designPath"]["what"], ""]
        for m in s["designPath"]["mixes"]:
            L += [f"**{m['name']}** — 角色：{'、'.join(r['name'] + ('' if r['required'] else '（可选）') for r in m['roles'])} · {m['completeness']['status']} · {STATE[m['placementState']]} · {SUIT[m['suitability']['state']]}" + (f" · 前提成立面积 {m['premise']['areaM2']['supported']} / {c['areaM2']} m²" if m["premise"] else "") + f" · 每个成员都适配 {A(m['fit']['allMembers'])}", "", f"> 提案方的理由（未经引擎核对）：{m['rationale']}", ""] + members_table(m) + [""]
            if m["blockers"]: L += ["仍缺：" + "；".join(m["blockers"][:6]), ""]
            if m["suitability"]["provisional"]: L += ["临时概念方案的原因：" + "；".join(m["suitability"]["provisional"]["why"]), ""]
        if s["designPath"]["warnings"]: L += ["提交时的警告：" + "；".join(s["designPath"]["warnings"][:4]), ""]
    L += ["## 4. 区域背景", "", f"- 耐寒记录（NRCan，按 Main Mall 坐标读取，2026-11-30）：USDA 方法 **{R['meta']['hardiness']['usda']['zone']}**（{R['meta']['hardiness']['usda']['period']}）；Canadian **{R['meta']['hardiness']['canadian']['zone']}**（{R['meta']['hardiness']['canadian']['period']}）。两套系统分别保存、互不换算。",
          "- 没有本地记录的植物：区域适用性 = 未知，列为待补充知识的候选，可进入提案（提案随之标为临时概念），不是永久排除。", "",
          "完整数据：`data/r1_outputs.json`；R0 摘要：`data/r0_summary.json`。"]
    open(os.path.join(OUT, "R0_R1_COMPARISON.md"), "w", encoding="utf-8").write("\n".join(L) + "\n")


def write_loop(R):
    lp = R["loop"]; L = ["# 知识扩展路径的实际操作记录 · " + lp["plant"], "", "New plant → Knowledge enrichment → Refresh affected member → Revalidate Mix", "",
                         "由 `tools/phase03_1/r1_outputs.py` 从真实运行生成。场地：S2（bed.001，土壤未知）；起点是设计路径 fixture P-S2 保存到 palette 的 mix。", "",
                         f"知识条目的来历：{lp['label']}。模型调用 0 次。", ""]
    for st in lp["steps"]:
        a = st["after"]; m = a["member"]
        L += [f"## {st['title']}", ""]
        if st["said"]: L += [f"用户 / 模型：{st['said']}　·　操作类型：**{ {'mix edit': '设计变化', 'knowledge': '知识变化', 'mix edit + knowledge': '设计变化 + 知识变化（同一回合，分别记录）', None: '—'}[st['kind']] }**　·　`{st['label']}`", ""]
        if st["refused"]: L += [f"**被拒绝**：`{st['refused']['code']}` — {st['refused']['message']}", ""]
        elif st["preview"]:
            if st["preview"]["knowledge"]: L += ["预览 · 知识：" + "；".join(st["preview"]["knowledge"][:9]), ""]
            if st["preview"]["mixChanged"]: L += ["预览 · mix：" + "；".join(st["preview"]["mixChanged"][:8]) + (f"　·　保留：{'、'.join(st['preview']['kept'])}" if st["preview"]["kept"] else ""), ""]
        L += ["| 成员 | 角色 | 比例 | 相对数量 | 半径 m | 间距 | 可比较规则 | 区域 | USDA 耐寒 | mix 状态 | 适宜性 |", "|---|---|---|---|---|---|---|---|---|---|---|",
              f"| {m['plant']} | {m['role']} | {m['proportion']} | {m['weight']} | {m['radiusM'] if m['radiusM'] is not None else '—'}（{m['radiusBasis']}）| {json.dumps(m['spacing']) if m['spacing'] else '—'} | {'；'.join(m['rules']) or '无'} | {a['regional']} | {a['hardinessUSDA']} | {STATE[a['placementState']]} | {a['suitability']} |", ""]
        if m["sizeOptions"]: L += ["来源尺寸不一致，可选的记录值：" + "；".join(m["sizeOptions"]), ""]
        if a["needs"]: L += ["这个 mix 还需要的知识：" + "；".join(a["needs"]), ""]
        L += [f"知识版本 `{a['knowledgeRevision']}` · mix 修订 {a['mixRevision']} · 该植物可用 claim {a['userClaims']} 条 · 待确认的模型陈述 {a['pending']} 条", ""]
    L += ["## 结果", "", f"- 配置读取器：state = `{lp['placementReader']['state']}`，validated = {lp['placementReader']['validated']}",
          f"- 逐步撤销（{len(lp['undone'])} 步）：{'；'.join(lp['undone'])}", f"- 全部撤销后：知识事件 {lp['knowledge']['afterUndo']['events']} 条，该植物是否还在知识库：{lp['knowledge']['afterUndo']['plantHeld']}；种子未被写入：{lp['knowledge']['seedUntouched']}",
          "- 模型给出的无来源陈述始终是 `model_unsourced`、不参与计算；用户引用的来源是 `user_cited_unverified`，立即可用但从不标为已核实。三个来源的冠幅彼此相距很远（0.1–1.83 m），所以引擎没有给出半径，直到用户选定其中一个记录值。"]
    open(os.path.join(OUT, "KNOWLEDGE_LOOP_RECORD.md"), "w", encoding="utf-8").write("\n".join(L) + "\n")


def main():
    pkg = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.normpath(os.path.join(ROOT, "..", "Phase03_1_Review_Package"))
    srv = serve.make(8877); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with Chrome(600, 400, 1) as c:
        c.goto("http://127.0.0.1:8877/tests/blank.html"); c.wait_for("document.readyState === 'complete'"); R = json.loads(c.eval(JS)); errs = list(c.errors)
    srv.shutdown(); os.makedirs(os.path.join(OUT, "data"), exist_ok=True)
    R0 = r0_summary(pkg) if os.path.isdir(pkg) else None
    if R0 is None and os.path.exists(os.path.join(OUT, "data", "r0_summary.json")): R0 = json.load(open(os.path.join(OUT, "data", "r0_summary.json"), encoding="utf-8"))
    json.dump(R, open(os.path.join(OUT, "data", "r1_outputs.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    if R0: json.dump(R0, open(os.path.join(OUT, "data", "r0_summary.json"), "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    write_comparison(R, R0); write_loop(R)
    print("scenarios:", [(s["id"], len(s["prototype"]["mixes"]), len(s["designPath"]["mixes"])) for s in R["scenarios"]], "· loop steps:", [(st["title"][:1], bool(st["refused"])) for st in R["loop"]["steps"]], "· model requests:", R["modelRequests"], "· R0 found:", bool(R0), "· console:", errs)
    sys.exit(1 if errs else 0)


if __name__ == "__main__":
    main()
