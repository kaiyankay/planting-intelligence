# Engine Method · Mix Development Engine 的算法与数据映射

> **R1 说明（2026-11-30）**：本文件写于 R0。以下内容已被 R1 取代，以代码文件头注释与 [r1/HANDOFF_R1.md](r1/HANDOFF_R1.md) 为准：取“最本地一层”并合并为包络的规则（现为：同一来源合并、不同来源取共同部分，尺寸跨所有来源比较，规则 A-S1）；光照规则（现为四种场地光照条件，A-L1 / A-L2 / A-L3）；季节词展开为月份（已取消）；权重假设 A-W1 / A-W2（已取消，无正式配比）；组合器的定位（现为离线原型与测试工具，设计路径是完整 Mix Proposal）；`partial` / `complete`（现按 Mix 自己的必需角色判断）；readiness（新增三种配置状态与适宜性陈述）。

2026-11-30 · 代码 `src/mix/`（19 个模块，无 DOM、无渲染、除读取自身数据文件外无网络）· 入口 `createMixEngine({ workspace })`

本文逐步说明引擎每一步**算了什么、选了什么、假设了什么**。三个词在全文里有固定含义：

- **计算（computed）**：由真实数据按确定的公式得到，同样输入必得同样结果。
- **选择（selected）**：在多个记录之间按一条写明的规则取用，不是质量判断。
- **假设（assumed）**：没有来源支持、由本原型定下的约定。每一条有编号（A-…），出现在结果里，可以被用户改掉。

没有任何一步调用语言模型。离线的“解读”来自手写 fixture 或人手输入的结构。

```
Phase 02 Spatial Design output ─▶ buildContext ─▶ context（scope 内的真实 fragment）
用户的话 ─▶ interpret ─▶ intent ─▶ retrieve ─▶ proposeMixes ─▶ validateMix ─▶ deriveViews
                                                     │                ▲
                                                     └─ applyEdit ────┘      exportPalette ─▶ readPlacementInput（Phase 04）
KnowledgeStore = 只读种子 + 用户增量（所有步骤读它；只有显式的知识事件写增量）
```

## 1. 空间输入：`context.js`

**输入**是 Phase 02.2 的 `planting-intelligence/spatial-design-output` 1.0.0（`src/design/contract.js`，未改动）。引擎不重新计算场地。

| | 做法 | 性质 |
|---|---|---|
| scope | `allBeds` · `selectedBeds` · `bed` · `zone` · `classGroup`，展开成合同原有的 `bed / zone / classGroup` target | – |
| 取哪些面积 | scope 内的 **bed × cell 真实相交 fragment**（演示设计 302 个），不是整格 cell，也不是 class 的全场面积 | 计算 |
| 闭合 | fragment 面积之和对照合同里 bed / zone 的面积，容差沿用 Phase 02 的写法 | 计算 |
| 每个场地字段 | 已知面积、未知面积、最小 / 最大 / 面积加权均值、**按区间的面积**（日照 0–3 / 3–6 / 6–9 h）、各证据状态的面积 | 计算 |
| 未知 | 值为 `null` 的 fragment 记入未知面积，证据写 `unknown`；不产生任何数字 | – |
| 假设标记 | 示例 bed（`source.demo`）与假设场景（`scenario.assumption`）各记一条 `hypothetical` | – |
| 日照 | 写明是“建模日的潜在直射时数（晴空、建筑与树冠按记录）”，不是全年实测 | – |
| 给模型的摘要 | `summaryForModel()`：约 1.3 KB；完整空间文件约 3.1 MB，永不发送 | – |

没有 bed 时返回 `{ ok: false, empty: true, reason: 'NO_BEDS' }` 和回到 Spatial Design 的指向；`ask()` 拒绝，`propose()` 返回 blocked。只选中 Lawn 不构成 scope。指向不存在对象的 scope 报错，不改指别处。

class 只是分组：同一个 mix 的覆盖结果按 class 拆开给出（`byClass`），同一个 class 上可以保存多个 mix。

## 2. 地域：`region.js` + `data/main-mall/region.json`

地域由站点 id 查预设得到，不问用户，不写进任何提示词。预设给出：哪些地点算哪一层、气候常年值的来源与尺度（ECCC 1981–2010，机场站，9.4 km 外，海拔不同，不推导微气候）、管辖说明（校园不在 City of Vancouver 市界内，其清单与条例只是区域参考）、用水规则的记录 id。

**hardiness zone 为 `null`**：Phase 01 没有从来源取得，本轮没有编造。后果是区域耐寒检查一律 `unknown`。不同分区制之间不互相换算。

区域检查与场地检查是两组：区域检查不带面积（“有没有支持在本区域种植的记录”），场地检查全是面积。

## 3. 从 claim 到可计算的事实：`facts.js`

claim 保留来源给的原值。只有算法要用的字段才被读成类型化的值：

| 事实 | 来自字段 | 读法 |
|---|---|---|
| 光 | `exposure` | full_sun / part_shade / shade 三类；`sheltered` 不是光，不读 |
| 水 | `water_drainage` | dry / average / moist / wet / wide_range |
| 土壤词 | `soil_type` | well_drained 等标签；**acidic / alkaline 只作描述，不比较** |
| pH 范围 | `soil_type` 的陈述 | 仅当陈述里写着 “pH a–b” 两个数时读出 |
| 耐受 | `resistances` | drought、wet_soil、winter_wet、clay_soil… |
| 高、幅 | `mature_height`、`mature_spread` | 换算到米的区间；不认识的单位不读 |
| USDA | `hardiness_zone` | 只读单位是 USDA 的；RHS 等级保留不比 |
| 花期月份、常绿、冬季观赏、花色 | `seasonal_interest` | 月份 1–12；带 `resolution`（month / season）|
| 习性 | `habit`、`form`、`behaviour_with_others` | 是否蔓延（三者任一说到）|
| 本地存在 | `vancouver_context`、`in_vancouver_street_tree_list`、`regional_selection`、`origin_status` | 分别归入清单 / 目击 / 区域选入 / 原产 |

一个植物在同一字段上常有多个来源、多个地区的 claim。取用规则（**选择**）：

1. 只用有效的 claim（旧库已退役的、用户排除的不用）。
2. 种级 claim 优先于某个品种的 claim。
3. 取有记录的**最本地一层**：Metro Vancouver > BC / PNW > 北美或未注明 > 别处。
4. 该层内全部采用：类别取并集，区间取包络；来源之间不一致时标 `disagreement`，不取平均。

每个事实带着它用到的 claim id 与所在层。没有可用 claim 的核心事实进 `gaps`。

> pH 的读法是在检查截图时改的：旧库把 USDA 的 “pH 6.0–8.0” 标成了 `alkaline`，按标签比较会把蓍草在 pH 6.5 判为不适配。现在只比较陈述里的数值范围（测试 A6 第 6 项）。

## 4. 生境比较：`niche.js`

只做四种比较，每种一条假设。其他的场地值与植物描述都展示、不比较。

| 检查 | 场地值 | 植物规则 | 假设 |
|---|---|---|---|
| 光（必需）| `sunHours` | 光类别对应的时数区间 | **A-L1** full sun ≥ 6 h，part shade 3–<6 h，shade < 3 h。园艺惯例，也是 Phase 02 已用的界限；日照模型约 ±0.3 h |
| 土壤水分（必需）| `soilMoisture`：dry / moist / wet | 水类别对应的场地类别 | **A-M1** dry→dry，average→moist，moist→moist，wet→wet，wide range→全部；耐旱加 dry，耐湿加 wet |
| 排水（植物有此要求时）| `drainage` | 需排水良好 → moderate / well / rapid | **A-D1** 若同时记载耐湿或耐黏土，则不设限 |
| pH（植物有数值范围时）| `soilPH` | 陈述中的 pH 区间，含两端 | **A-P1** 只比数值范围 |

每个 fragment、每项检查只有三个结果，且面积之和恒等于 scope 面积：

- `supported`：场地值已知、植物耐受已知、且在范围内；
- `not_supported`：两者都已知、在范围外；
- `unknown`：场地值缺失，或植物没有可比较的记录。

**必需**的含义：没有光照 claim 的植物在全场是 `unknown`，不是“到处都行”。排水与 pH 只在植物有此类记录时才检查，否则 `not_applicable`。

合并（每个 fragment）：任一已知检查失败 → `not_supported`；否则任一必需或适用的检查未知 → `unknown`；否则 `supported`。

mix 层面给三个**不同的问题**，不合成一个数：

| 读数 | 含义 |
|---|---|
| `anyMember`（并集）| 至少一个成员 supported。一个植物合适不等于 mix 合适 |
| `allMembers`（交集）| 每个成员都 supported |
| `everyRole` | 每个角色都有至少一个 supported 的成员：按设计组成的必要条件，不是充分条件 |

演示设计、假设土壤场景、全部 bed（213.88 m²）上基底型 mix 的实际结果：并集 181.20 m²，每角色 149.54 m²，交集 0 m²。交集为零是因为 scope 横跨 1.7–7.8 h 日照和一块 wet 区域；这正是不能用均值的原因（均值 4.58 h 会把只耐全日照的 Carex testacea 判为“处处不行”，实际它在 40.51 m² 上 supported）。

不比较、也不声称的：坡度、树冠下、根区、灌溉、耐寒（区域检查）、竞争与长期表现。

## 5. 意图：`intent.js`

单一使用者。没有角色选择、没有权重、没有问卷。一个 intent 是若干 request，每个保留用户原话，种类四选一：`prefer` · `require` · `exclude` · `open`。

把话变成 request **不在这里做**。接口是 `adapter(text, contextSummary) → interpretation`，输出须符合 `INTERPRETATION_SCHEMA`（也是将来 `submitInterpretation` 工具的输入）。本阶段只有两种来源：

| 来源 | `method` | 标注 |
|---|---|---|
| fixture（按原文精确查表）| `test_fixture` | `TEST FIXTURE · interpretation written by hand · not AI` |
| 人手输入的结构 | `manual` | `Structure authored by a person · not AI` |
| 没有解读 | `none` | 整句作为一个 `open` request，只做字面词检索 |

没有关键词表冒充理解。fixture 不认识的句子保持未解读。

request 可带 `query`（在知识库里找什么）与 `compose`（怎样组织）。两者都是开放词汇：引擎不认识的键保留并报告。

记住的偏好只有用户明确要求时才存在；它们作为额外 request 加入并标注“remembered”。首次使用为空。别人的调查回答永远不是当前用户的偏好。

## 6. 检索：`retrieve.js`

确定性的结构化 + 字面词检索。没有向量库，没有模型。结果是**发现**，不是评分。

1. 对每个带 `query` 的 request，逐个植物判断（同一 request 内各键为 AND），命中时记下用到的 claim id。
2. 点名的植物先解析名字：不存在 → 进 `missing`（`canAdd`）；有歧义 → 列出候选，不猜。
3. `open` request 只做字面词检索，轨迹里写明“not interpreted”。
4. 区域门槛：命中且有支持性本地记录 → `matched`；命中但只在别处有记录 → `outside`（展示，附原因，不提供）；没被问到但有本地记录 → `pool`。
5. 上限（默认 24）：超出时保留用户点名的、再按命中 request 数、再按 id；被截掉的列在 `cut`。

F1 fixture 在真实数据上：64 个植物命中某个 request，22 个 `matched`，42 个 `outside`（全是 Detroit 配方里的草与花）。Detroit 的 Sporobolus heterolepis 命中“grasses”，没有被提供。

排序只为可重复，不代表优劣。

## 7. 组合：`compose.js`

离线组合器是**确定性原型**，每个它产生的 mix 都标 `deterministic_prototype`。它做一件可检验的事：拿知识库里的**角色结构**，逐个角色检查检索到的植物有没有该角色要求的记录。

**结构**（`data/knowledge/src/composition_structures.json`）：

| 结构 | 角色 | 出处 |
|---|---|---|
| Matrix based | Long-lived matrix · Emergent forbs · Groundcovers · Dynamic fillers | 讲义 p.34；pp.35–36 |
| True meadow | Cool season growers · Warm season growers · Nitrogen fixers · Dynamic fillers | p.34 |
| Maximal color | Base blocks · Emergents · Ephemerals · Dynamic fillers | p.34 |
| Under trees | Clumping · Clonal spreading · Winter present · Color theme · Ephemerals | p.34；p.32 |
| Single-species row | Row plant | Land Kit 公开文档的 Layout Plant Row；不是讲义的四个之一 |

角色**名称**是讲义术语的转述。每个角色的 `fill`（什么记录算能担任）与 `emphasis`（base / companion / accent）是**本项目的操作化解读**，例如“matrix = 草或莎草，操作高度 ≤ 1 m”。intent 也可以自带结构（fixture F6：两层结构），引擎照用。所以这不是四个预设的菜单。

**步骤**：

1. 候选 = `matched` + `pool`。光照在 scope 的每个 fragment 上都已知不合的候选被排除并说明（用户点名的除外）。
2. 要尝试的结构：intent 指定的；没有指定时是全部面状结构。列植只在被要求时出现。
3. 逐角色填充。尝试顺序（**选择**，不是排名）：用户点名的 → 命中 request 的 → 命中更多 request 的 → 光照不被已知排除的面积更大的（以 10 % 为一档）→ id。每角色默认取 2 个；其余合格者列在 `alternates`。
4. 没人能填的角色保持**空缺**，写明缺什么；不编造植物。
5. 没有任何 base 角色被填上的结构不提出，列在 `notProposed`。
6. intent 提到了植物、而结构里却没有任何命中的植物时，也不提出。
7. 列植：每个合格的植物各成一个备选（F3 得到三个：Cercidiphyllum、Acer palmatum、Cornus nuttallii）。

没有固定的提案数量；提案并列，不排序、不评分。

**权重**（`weightBasis: relative_count`）来自两条假设：

- **A-W1** 每个角色的覆盖份额按 emphasis：base 3 : companion 2 : accent 1，角色内均分。没有来源给比例。
- **A-W2** 相对数量 = 覆盖份额 / (π × 操作半径²)，再缩放到合计 100。半径未知时直接用覆盖份额，并在成员上写明。

每个权重的 `parameterBasis` 都是 `design_assumption`。

## 8. 成员的设计参数：`member.js`

| 参数 | 规则 | basis |
|---|---|---|
| `heightM` | 最本地一层高度区间的中点 | `claim_derived`（附 claim id 与区间）|
| `radiusM` | 最本地一层冠幅区间中点的一半 | `claim_derived` |
| `spacing` | 不提供默认值 | `unknown`，直到用户选择 |
| `clusterRadiusM` | 同上 | `unknown` |
| `weight` | A-W1 / A-W2 | `design_assumption`，用户确认或修改后为 `user_selected` |

操作高度与半径是为这个 mix **选出的一个数**，不是植物事实；植物事实仍是来源的区间。没有 claim 给出的值是 `null`。不使用任何其他软件的默认值。

## 9. 校验：`validate.js`

四组检查，结果是 `supported` · `not_supported` · `unknown` · `not_applicable`，面积类检查另有 `mixed`（三块面积都给出）。

| 组 | 检查 |
|---|---|
| structure | 植物能否解析、引用的 claim 是否存在 / 仍有效 / 自钉住后是否变过、权重是否有限非负且至少一个为正 |
| parameters | 半径、高度、间距、pattern（列植需要中线，点阵需要点集，custom / unknown 没有读取器）|
| region | 本地记录、耐寒（无场地分区 → unknown）、是否在查阅过的入侵清单中 |
| site | 每个成员每项检查的面积、合并面积、mix 的三个读数 |

**readiness 只说参数**：

| 值 | 含义 |
|---|---|
| `draft` | 配置步骤所需的东西缺了（有 blocker）|
| `conditional` | 都有了，但有的还是未经确认的设计假设 |
| `parameter_ready` | 都有了，且每一项是 claim 推导或用户选择 |
| `stale` | 是为设计或知识的较早状态算的 |

场地适配单独放在 `validation.fit`，不并入 readiness。示例 palette 里的基底型 mix 是 `parameter_ready`，同时 `fit.established: false`。

## 10. 关系与视图：`views.js`

视图按需从同一批记录算出，不存图。

**关系**有三种依据，互不混淆：

| basis | 来源 | 例 |
|---|---|---|
| `recorded` | 一条记录这样说 | 来源点名的 companion；同一受访者同列（`co_listed`：同列，不是同植，不是相容）；同在一个记录下来的配方里（`same_recipe`，带地点）|
| `derived` | 由两个成员的可比较字段现算 | 生境重叠 / 不重叠（仅已知字段）、花期接续 / 同期（仅已知月份）、高度分层（区间不相交）|
| `design_proposal` | 本 mix 的角色结构 | emergent 配 matrix；同一角色 |

旧库里由早期模型写下、没有来源的 3 条关系保留可见，标为 `unverified assertion`。没有记录也没有可比较字段的一对成员**没有边**。没有预先生成的 N² 关系表。共享生境范围不是相容、促进或竞争的证据，每条边都带这句提醒。

**季相**：每个成员的花期月份取自最本地一层，并逐来源列出；没有记录的月份是“无记录”，不是“不开花”。**来源**：mix 依赖的每条 claim 及其地点、层级、来源链接、状态，加上用户自己的观察。

## 11. 编辑与知识：`edit.js`、`store.js`、`session.js`

`applyEdit` 返回新的 mix（revision + 1），原对象不动；预览就是尚未采用的结果。

| 操作 | 保留 | 重建 |
|---|---|---|
| `replace_member` | 成员 id、角色、权重；用户选过的间距（标记待复核）| 半径、高度、生境规则、claim 引用（未知保持 `null`）|
| `add_member` · `remove_member` · `set_role` · `set_weight` · `set_parameter` · `confirm` · `set_placement` · `rename` · `set_scope` | 其他成员逐字节不变 | – |
| `batch` | 全部成功或全部不做 | – |

无效的操作、或为旧 revision 做的操作，整体拒绝。未触及成员的覆盖结果从缓存复用。被移除成员的 id 不再使用。

**知识**是只读种子加用户增量。事件：`add_plant`（临时实体）· `add_claim` · `add_observation` · `add_preference`（需 `consent: true`）· `add_source` · `add_recipe` · `add_relation` · `exclude` / `include` · `batch`。引用不存在的植物、来源、地点一律拒绝。种子在内存里被冻结。

一个 **turn** 可以带 mix 编辑、知识事件或两者：先预览，整体应用，一步撤销。“Replace B with Hakonechloa macra” 是一个 turn 里的两件事：知识侧加一个什么都不知道的临时实体，mix 侧换成员；半径、高度、生境规则为 `null`，mix 变回 `draft`。编辑 mix 不记录偏好；只改知识的 turn 不改写 mix，只给它留一条“知识已增长”的提示。

## 12. 合同、失效与 Phase 04 接口

见 [MIX_CONTRACT.md](MIX_CONTRACT.md)。失效沿用 Phase 02 的 `changedSince(fingerprint, out)`，语义不变。

Land Kit 的公开文档（2026-11-29 查阅）只作为**词汇参考**：植物有半径、高度、self spacing（边界之间的距离）、cluster radius、配方里的相对权重；面状填充有 packing ratio；列植要一条曲线；点阵不用 self spacing。本项目的读取器是独立的网页适配器，不使用该产品的代码、不声称其内部算法、不取其默认值。

## 13. 为语言模型准备的工具：`tools.js`

11 个工具定义（5 个只读，6 个提交预览），和一个执行入口 `runMixTool`。**已准备，未接入**：没有注册到 `tools/ai_backend`（其 Phase 02.2 的白名单未动），本阶段不发给任何模型。提交类工具只返回预览，应用留给用户。

## 14. 没有做、也没有声称的

- 没有自然语言理解；fixture 之外的句子不被解读。
- 没有真实模型的测试：模型会不会选对工具、给出合理结构，完全未知。
- 没有生态表现的验证：`supported` 只表示“记录的耐受范围包含这个场地值”。
- 没有植物位置、数量、覆盖度：那是 Phase 04。
- 没有 Phase 03.2 的正式界面；检验台只是开发工具。
