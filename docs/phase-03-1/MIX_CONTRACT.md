# Mix Palette · Phase 03 → Phase 04 的数据合同

> **R2（2026-11-30）· 合同版本 `0.3.0` · Arrangement**。只增不改：`0.1.0`、`0.2.0` 的文件仍可读取。测试 `R2-ARR`（9 项）与验收旅程 7（`R01`–`R04`）。
>
> Arrangement 是 **Mix 的属性**，不是单株植物的属性，取值就是已有的 `placementRules.pattern`：`area_fill`（Area fill）· `points`（Pattern fill）· `row`（Linear planting）。`custom` / `unknown` 原样保留并报告为“没有读取器”，任何地方都不会把它悄悄当成 area fill。三种是系统**支持的能力**，不是每次推荐必须凑齐的三类：一次回答里所有 Mix 用同一种是合法的。
>
> | 0.3.0 新增 | 含义 |
> |---|---|
> | `placementRules.memberOrder` `{ kind: proportional_sequence \| explicit, memberIds? }` 或 `null` | 多个成员在线上 / 点阵上的**次序**。`proportional_sequence`：每个成员按其目标株数份额出现，均匀穿插（最大余数法定数量，确定性）；`explicit`：设计师给出的重复单元，如 `[m1, m1, m2]`。多成员的 row / points 没有它 → 规则 blocker，不代填 |
> | `placementRules.pointPattern` `{ layout: square \| triangular, spacingM }` 或 `null` | 点阵的网格。方向与原点属于某一次应用（Phase 04 的 assignment），不在 Mix 里。为 `null` 时点必须在 Composition 里提供 |
> | `validation.ruleState` · `ruleBlockers` | **Mix 自身规则**的状态（concept · provisional · validated_input），不计入 Composition 才提供的几何 |
> | `validation.geometry` `{ input, state, needs, notes }` | 这种 arrangement 需要的几何及其来处：`at_assignment`（线 / 点在 Composition 里给）· `referenced`（0.2 文件里带着 `geometryRef`）· `from_assignment_or_scope`（面积）· `unsupported` |
>
> **规则就绪 ≠ 几何就绪。** row / points 可以在没有任何线或点的情况下定义完整并保存；`placementState` / `readiness`（0.2 的字段）含义不变，仍把缺少的几何算作 blocker，所以旧的消费者读到的结果和以前一样。
>
> **读取器向后兼容地扩展：** `readPlacementInput(palette, mixId, { spatialOutput, geometry })`，`geometry = { kind: 'line' \| 'points' \| 'area', ref: '<assignment id>' }` 是某一次应用的几何。种类相符时读取器不再因为缺少 `geometryRef` 而阻塞；**palette 文件不被改写，`geometryRef` 仍为 `null`**（Phase 03 不伪造引用，Phase 04 画线也不改动可复用的 Mix）。不传 `geometry` 时返回与 0.2 完全相同。返回里新增 `rules { state, blockers }`、`geometry { required, supplied, blockers, needs }`、`input.arrangement { pattern, label, memberOrder, pointPattern, notes }`。
>
> **初步默认值只能明示：** `planProvisionalParameters` 现在还会提出 `P-O1`（多成员无次序 → `proportional_sequence`）和 `P-G1`（点阵无网格 → 正方网格，间距 = 成员中最大的 `2r + 边距`），都记为 `provisional`，需要用户确认；没有半径时不提出。scope 的面积读数对 row / points 只是 bed 的背景（`fit.kind = context_only`），从不称为线或点的适配。

> **R1（2026-11-30）· 合同版本 `0.2.0`**。只增不改：`0.1.0` 的文件仍可读取（`readPalette` 返回 `fromVersion` 并提示重新校验；配置读取器对缺少的字段给出相同含义的默认读法）。测试 `R1-L` 用一份降回 0.1.0 的文件验证了这一点。本节之后的正文是 R0 写的 0.1.0 说明，凡与下表不同处以下表为准。
>
> | 0.2.0 新增 | 含义 |
> |---|---|
> | `mix.roles[] { id, name, required }`、`requiredAnyOf` | Mix 自己声明的角色与必需 / 可选。完整性按它判断，不按任何模板 |
> | `mix.rationale`、`compositionRefs`、`proposedRelationships[]`、`premise[]` | 提案方的理由（未核对）、引用的组合知识、它意图的关系（永远是 `design_proposal`）、这个 Mix 为哪种场地条件而设计 |
> | `member.proportion { intent: count \| cover, value, basis, by, confirmed }` | 设计师选定的是**株数份额**还是**地面份额**。`cover` 时 `weight` 由 `份额 / (π r²)` 推导，basis 为 `size_derived`；没有半径时 `weight` 为 `null`（不编造）|
> | `member.sizeOptions` | 各来源尺寸不一致时，没有统一半径 / 高度，这里列出各来源的记录值供选择 |
> | `member.requested` | 用户点名要求的成员（用于 personal draft）|
> | `parameterBasis.kind` 增加 `provisional`、`model_proposed`、`size_derived` | 引擎按规则提出的初步值 · 模型提出的设计参数 · 由地面份额推导的株数。前两者与 `design_assumption` 一样需要用户确认 |
> | `nicheRules[]`：`operator: light_class`、`disputed`、`undetermined`、`conditions` | 光照规则的值是四种场地光照条件（`full_sun`、`part_shade`、`shade_under_canopy`、`shade_no_canopy`）；`value` = 所有来源都说的，`disputed` = 只有部分来源说的，`undetermined` = 场地模型分辨不了的。后两者上的面积记为未知 |
> | `placementRules.spatialInput`（`area \| line \| points \| unknown`）| 这种 pattern 需要的空间输入。`row` / `points` 的线与点由 Phase 04 持有；它们的面积读数只描述 bed，`fit.kind = context_only`、`fit.established = null` |
> | `validation.placementState`（`concept \| provisional \| validated_input`）| 三种配置状态。与原有 `readiness`（`draft \| conditional \| parameter_ready`）一一对应，旧字段保留 |
> | `validation.suitability { state, personalDraft, members, provisional }` | 适宜性陈述：`known_mismatch \| partial_mismatch \| provisional_concept \| no_known_mismatch`。不是评分；与配置状态互不折算 |
> | `validation.completeness`、`validation.premise`、`validation.members{}` | 按自身定义的完整性 · 前提成立的面积 · 每个成员的四类条件清单（已比较且适配 / 已知不适配 / 未知及原因 / 尚未比较）|
> | 顶层 `knowledgeLayers[]` | 这份 palette 是用哪些知识层做的（id、revision、visibility）|
> | `assumptions` | 去掉 A-W1 / A-W2（3 : 2 : 1 已取消）；新增 A-L2、A-L3、A-S1、P-0、P-1、P-S1 |
>
> 配置读取器（`readPlacementInput`）新增返回：`state`、`validated`、`provisional[]`、`input.spatialInput`、`input.roles`、`input.suitability`、每株的 `proportion`。`ready` 的含义不变（参数齐全）。仍然不产生任何坐标、株数或填充结果。

2026-11-30 · schema `planting-intelligence/mix-palette` · version `0.1.0` · 代码 `src/mix/schema.js`、`palette.js`、`placement.js`

这是 “Intention & Mix” 阶段交给 “Composition” 阶段的东西：**使用者选定保留的若干 mix，作为可复用的设计对象**。里面没有植物位置，没有数量，没有“哪个 mix 放在哪个 bed”。同一个 mix 可以用在多个 bed；同一个 class 可以用不同的 mix。

| 文件 | |
|---|---|
| [contract/mix-palette.schema.json](contract/mix-palette.schema.json) | JSON Schema，由 `src/mix/schema.js` 写出 |
| [contract/mix-palette.example.json](contract/mix-palette.example.json) | 真实运行导出的 palette：两个 mix，一个 `parameter_ready`，一个列植 `draft` |
| [contract/placement-input.example.json](contract/placement-input.example.json) | 读取器对这两个 mix 的输出 |
| [contract/retrieval.example.json](contract/retrieval.example.json) | 第一个 mix 背后的检索结果（长列表截短）|
| [contract/mix-tool-schemas.json](contract/mix-tool-schemas.json) | 为后续接入模型准备的工具定义（未注册、未发送）|

示例由 `tools/phase03_1/make_examples.py` 在真实 Main Mall 数据 1.1 上生成，用的是**假设的**演示设计（示例 bed、假设土壤场景）和手写 fixture（不是 AI）。它们不是种植建议，也不是 UBC 的设计。

## 1. 结构

```jsonc
{
  "schema": "planting-intelligence/mix-palette", "schemaVersion": "0.1.0", "exportedAt": "…",
  "producedBy": { "stage": "03 Intention & Mix", "engine": "mix-engine@0.1.0" },
  "siteRegion": { "siteId", "regionId", "label", "sourceRefs": [] },      // 来自站点预设
  "spatialRef": { "schema", "schemaVersion", "site" },
  "spatialFingerprint": { "siteData", "rule", "scenario", "fields", "beds": { "<bedId>": revision } },   // Phase 02 的 fingerprint，结构与语义原样
  "knowledgeRevision": "kb-…+Ne:…", "knowledgeSeed": "kb-…",
  "intents": [ { "id", "originalText", "scope", "method", "requests": [ { "text", "kind", "query?", "compose?", "from" } ] } ],
  "mixes": [ /* 见 §2 */ ],
  "palette": [ "mix.001", "mix.002" ],                                   // 选中的 mix id；不是 bed 分配
  "sources": [ "gpp", "growgreen", … ],
  "assumptions": { "A-L1": …, "A-M1": …, "A-D1": …, "A-P1": …, "A-W1": …, "A-W2": … },
  "knowledgeDelta": { … } | null                                         // palette 引用到的用户自加知识
}
```

## 2. 一个 mix

| 字段 | 内容 |
|---|---|
| `id` · `revision` · `name` | 稳定 id；每次编辑 revision + 1 |
| `method` | `manual` · `deterministic_prototype` · `test_fixture` · `live_model` |
| `intentRefs` | 指向 `intents[]` |
| `scope` | `allBeds` · `selectedBeds` · `bed` · `zone` · `classGroup`：mix 被**校验**时面对的范围，不是分配 |
| `weightBasis` | 恒为 `relative_count` |
| `members[]` | 见下 |
| `recipeRefs` | 用到的角色结构与配方 id |
| `relationships[]` | `{ kind, memberRefs, basis: recorded \| derived \| design_proposal, refs, method? }` |
| `placementRules` | `pattern`（`area_fill` · `points` · `row` · `custom` · `unknown`）· `packingRatio` · `seed` · `bufferM` · `layerSequence` · `geometryRef` |
| `validation` | `readiness` · `checks[]` · `blockers[]` · `warnings[]` · `assumed[]` · `fit` · `fingerprint` · `knowledgeRevision` |
| `claimPins` | mix 依赖的每条 claim 的内容标记 |
| `structureRef` · `provenance` | 所用结构及其出处；方法标签、空缺角色、编辑历史 |

成员：

| 字段 | 内容 |
|---|---|
| `id` | 槽位 id（`m1`…）。替换植物时**不变**；被移除后不再使用 |
| `plantId` · `plantName` | 知识库里的实体 |
| `role` · `roleId` | 在本 mix 里的角色（用法，不是植物学分类）|
| `weight` | 相对数量，有限且 ≥ 0 |
| `radiusM` · `heightM` | 操作半径与高度，米；未知为 `null` |
| `spacing` | `{ kind: center_to_center_m \| edge_gap_m, valueM }` 或 `null`（未选）|
| `clusterRadiusM` | 米或 `null` |
| `claimRefs` | 这个成员依赖的 claim id |
| `parameterBasis[]` | 每个参数的来历：`claim_derived` · `user_selected` · `design_assumption` · `unknown`，附 `refs` 与说明 |
| `nicheRules[]` | 可比较的耐受规则：`{ field, operator, value, unit, claimRefs, check, assumption, tier }` |

`null` 就是未知。合同里没有任何地方用默认值顶替。

## 3. readiness 的含义

| 值 | 含义 |
|---|---|
| `draft` | 配置步骤需要的东西缺了；`blockers` 逐条说明 |
| `conditional` | 参数齐了，但有的仍是未经确认的设计假设（列在 `assumed`）|
| `parameter_ready` | 参数齐了，且每一项是 claim 推导或用户选择 |
| `stale` | 是为设计或知识的较早状态算的 |

**`parameter_ready` 只说明读取器的输入齐备**，不说明场地适配、配置可行或长期表现。场地适配在 `validation.fit`：三个并列的面积读数（`anyMember` 并集 · `allMembers` 交集 · `everyRole` 每角色）和 `established`。示例里的第一个 mix 是 `parameter_ready`，同时 `fit.established` 为 `false`。

## 4. 间距与权重的约定（v0.1 的设计决定）

| | 约定 |
|---|---|
| `center_to_center_m` | 同一成员两株中心之间的距离 |
| `edge_gap_m` | 同一成员两株边界（操作半径圆）之间的距离 |
| 同一成员 | 中心距 = 2r + 边距；边距 = 中心距 − 2r |
| 两个不同成员 | 中心距 = rA + rB + max(A 的边距, B 的边距) |
| 负边距 | 同一成员的植株按设计重叠：允许，并报告 |
| 权重 | `relative_count`：数量的目标份额，归一后合计为 1。实际株数与覆盖由配置产生 |
| `packingRatio` · `bufferM` · `seed` | 未设为 `null`，由配置步骤选择并记录；这里不给默认值 |

“两个不同成员取较大的边距”是 v0.1 的决定，不来自任何来源，Phase 04 可以改。

## 5. 运行时检查（`checkPalette`）

schema 只查结构。读入时还要查：

- `palette` 里的 id 都在 `mixes` 里；`intentRefs` 都能解析；成员 id 不重复；
- 每个 `plantId` 在知识库里（用户自加的植物靠文件里的 `knowledgeDelta` 带过来）；
- 每个 `claimRefs` 存在；内容标记与 `claimPins` 不同的列为警告（“钉住之后变过”）；
- `claim_derived` 的参数必须有 claim；至少一个权重为正；关系的 `memberRefs` 都是本 mix 的成员；
- 没有几何的 `row` / `points` 不能是 `parameter_ready`；有 blocker 的不能是 `parameter_ready`；
- 给了当前空间设计时：站点一致；scope 指向的对象存在（不存在是警告，不改指）；fingerprint 的变化列为警告。

错误使文件不可用；警告不使文件不可用。导出 → 读入 → 再导出，除时间戳外逐字节相同（测试 A10）。

## 6. 什么时候作废

沿用 Phase 02 的 `changedSince(fingerprint, out)`，语义不变：

| 变化 | 哪些 mix 变 `stale` |
|---|---|
| scope 内的 bed 被编辑、切分、合并、删除 | scope 含该 bed 的 mix |
| 新增 bed | 只有 `allBeds` 与“不限 bed 的 classGroup”（它们是全体 bed 的汇总）|
| 条件记录增删改、切换 scenario、字段定义改变 | 全部（cell 值可能变了）|
| 分类规则改变 | 只有 `zone` 与 `classGroup`（class 身份变了）；整块 bed 的 scope **不作废**，原始值与几何仍有效 |
| 选择、工作范围改变 | 无 |

作废的 mix **保留成员与配比**，只重做校验（`revalidate()` 只碰作废的那些）。scope 指向的 bed 被删除、或 zone 在新规则下不存在时，mix 报告 scope 缺失，停在 `draft`，**不会被悄悄改指到别的 bed 或 class**。

## 7. Phase 04 的最小读取器（`readPlacementInput`）

`readPlacementInput(palette, mixId, { spatialOutput })` → `{ ready, blockers, warnings, input }`。不需要模型。

给出的 `input`：`pattern`、`geometryRef`、`packingRatio`、`bufferM`、`seed`、`layerSequence`、未设项清单；每个植物的 `memberId`、`plantId`、`role`、`targetCountShare`、`radiusM`、`heightM`、`selfEdgeGapM`、`selfCenterDistanceM`、`clusterRadiusM`、`niche`、各参数的 basis、`claimRefs`；scope 在当前设计里对应的 bed / zone 及面积；`fit`。

不给出：植物位置、株数、覆盖度、bed 分配、生态表现（列在 `notProvided`）。

blocker 的例子（都来自真实运行）：`m1 (Carex testacea): no spacing selected` · `a row without a centre line cannot be placed` · `pattern "custom" has no reader` · `… no operational radius` · `the mix is stale …` · `the scope names bed.003, which is not in the current design; it is not re-aimed at anything else`。

## 8. 相对任务包建议稿的改动

建议稿是 `MIX_CONTRACT.schema.json` 0.1.0。实现时的改动都是增加或澄清，没有删掉建议稿的字段：

| 改动 | 原因 |
|---|---|
| 顶层增加 `schema` | 与 Spatial Design output 一致：文件自己说明是什么 |
| 检查状态增加 `mixed` | 面积类检查常常既有适配又有不适配，四个值说不清；三块面积同时给出 |
| 成员增加 `plantName`、`roleId`、`targetCountShare`；niche 规则增加 `check`、`assumption`、`tier` | 可读性；说明规则由哪条假设、哪一层的 claim 得来 |
| mix 增加 `structureRef`、`provenance`、`claimPins` | 结构出处；方法标签与历史；钉住 claim 的修订 |
| `validation` 增加 `warnings`、`assumed`、`fit`、`fingerprint`、`knowledgeRevision`、`contextKey` | readiness 只说参数，适配另放；知道是对哪个状态算的 |
| 顶层增加 `producedBy`、`exportedAt`、`spatialRef`、`sources`、`assumptions`、`knowledgeDelta` | 自描述；用户自加的植物随文件走 |
| `intents[].requests[]` 增加 `query`、`compose`、`from` | 保留结构化的请求与“来自记住的偏好”的标记 |

版本号保持 `0.1.0`：建议稿没有被发布或消费过，这是它的第一个实现。

## Addendum · contract 0.4.0 (R3.1, 2026-12-02): the placement kind belongs to the assignment

A mix holds members, proportions, roles, knowledge, radius and spacing. **How it is set out (area fill, pattern, row) is
chosen where it is placed**, in Composition, and is recorded on that one application (the assignment). One saved mix can be
placed as an area in one bed, as a pattern in another and as a row in a third.

| | 0.3.0 | 0.4.0 |
|---|---|---|
| `placementRules.pattern` | required | optional (absent or `null`). Where an older mix has one it is kept as its **historical preference**: a suggestion for the screen, never applied unless chosen |
| kind of an application | read from the mix | `spec.kind` of `plan.add` / `P.apply`: `area` · `pattern` · `row` (also `area_fill`, `points`, `line`). Stored as `assignment.pattern` (name unchanged) with `kindSource: 'assignment' \| 'mix-legacy'` |
| no kind anywhere | not possible | refused: `NO_KIND`. Area is never assumed |
| reader | `readPlacementInput(palette, mixId, { geometry })` | `+ { kind, application: { memberOrder, pointPattern: { layout, spacingM }, pointsSupplied } }`; without `kind` it answers as in 0.3 |

What a kind needs beyond the mix:

- **area**: radius and spacing of every member.
- **row**: radius and spacing; for several plants their order: `options.memberOrder` of the assignment, else the mix's own,
  else derived by rule P-O1 (each plant as often as its share, spread evenly).
- **pattern**: radius; a grid: `grid.spacingM` / `grid.layout` of the assignment, else the mix's own `pointPattern`, else
  derived by rule P-G1 from the sizes the mix holds (square, at the largest centre distance); supplied points need none.
  Several plants need an order as for a row.

A derived order or grid is reported as **provisional**: the engine places it only as an explicit trial
(`options.trial`), until the designer states it at the assignment. Where a size is missing nothing is derived and the reader
blocks with a named need (`NO_RADIUS`, `NO_SPACING`, `NO_LATTICE`); no default spacing exists anywhere.

Questions the screen can ask without placing anything: `P.can(mixId, kind, application?)` →
`{ kind, ready, state, trialOnly, blockers, provisional, derived, needs: [{ code, message }], preferred, arrangement }`,
and `P.operations()` → `{ operations, mixesByOperation, byMix: { mixId: { preferred, kinds } }, preferredByMix, unsupported }`.

Compatibility: palettes 0.1.0–0.3.0 and Composition files 1.0.0 are read unchanged. An older mix applied without a kind is
placed by the arrangement it names (`kindSource: 'mix-legacy'`). Validation of a mix that names an arrangement is as in
0.3.0; a mix that names none is checked on members, shares, sizes and spacing (`validation.geometry.input: 'any'`,
check `pattern: not_applicable`). The proposal tool no longer requires `placement.pattern` (prompt 1.1.0, exported
offline to `tools/ai_backend/`; no request was made). Tests: gate K of `tests/placement-tests.js`.
