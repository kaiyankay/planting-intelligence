# Phase 03.1 R1 · Targeted Engine Refinement · 交接报告

2026-11-30 · 分支 `feature/phase-03-1-mix-engine`（基于 `34cb341`）· **只在本地：未推送、未合并、未部署、未开始 Phase 03.2** · 真实 Claude 调用 **0** 次，没有读取 API key

代码提交 `0394b5a`（工作分支，含旧历史，**不可推送**）。另有本地分支 `release/phase-03-1-public`：同一份文件树、从公开基线 `b6caecd` 起只有一个提交、历史里没有受限数据，已由脚本逐 blob 检查；同样**没有推送**，将来公开时推它（见 [DATA_LICENSING.md](DATA_LICENSING.md)）。

停在审核节点。先看 [R0_R1_COMPARISON.md](R0_R1_COMPARISON.md)（真实输出的前后对比），再看本页第 4 节（仍然存在的限制）。

## 1. 一条命令

```bash
cd Generative-Planting-Dev
.venv/bin/python tools/phase03_1/run_tests.py            # 89 项引擎测试（63 项原有 + 26 项 R1）
.venv/bin/python tools/phase03_1/r1_outputs.py           # 重新生成 S1–S5 输出、R0/R1 对比、知识扩展记录
python3 -I tools/phase03_1/lab.py                        # 开发检验台 http://127.0.0.1:8803/lab/mix/（含 5 个 Proposal fixture 按钮）
.venv/bin/python tools/phase03_1/run_tests.py --public   # 只用公开种子、不加载任何私有层
```

## 2. 交付物

| 要求 | 位置 |
|---|---|
| 修正后的代码与测试 | `src/mix/`（新增 `proposal.js`、`enrich.js`、`shape.js`、`prompt.js`；其余 14 个模块有改动）· `tests/mix-engine-tests.js` · `tests/fixtures/mix-proposal-fixtures.json` |
| R0 / R1 实际输出对比 | [R0_R1_COMPARISON.md](R0_R1_COMPARISON.md) · 数据 `data/r1_outputs.json`、`data/r0_summary.json` |
| 更新后的 Mix Contract（0.2.0）| [../MIX_CONTRACT.md](../MIX_CONTRACT.md) 顶部的 R1 表 · `../contract/mix-palette.schema.json` · 两个 example |
| 完整 LLM Mix Proposal 接口与系统提示词草案 | [LLM_MIX_PROPOSAL.md](LLM_MIX_PROPOSAL.md) · `../contract/mix-proposal.schema.json` · `../contract/system-prompt.draft.txt` |
| 知识扩展路径的实际操作记录 | [KNOWLEDGE_LOOP_RECORD.md](KNOWLEDGE_LOOP_RECORD.md)（Hakonechloa macra，9 步，由真实运行生成）|
| 数据许可与干净历史 | [DATA_LICENSING.md](DATA_LICENSING.md) · `tools/phase03_1/make_public_branch.sh` |
| 测试记录 | [../TEST_REPORT.md](../TEST_REPORT.md) · `../qa/engine_tests.json` · `../qa/regression/` |

## 3. 逐项对应任务书

**§1 保留的架构**：Spatial Context、Knowledge Store、MixSession、原子编辑与撤销、知识增量、局部关系视图、Mix Contract、版本失效、Phase 04 Reader 都在原处。Phase 01 / 02 的文件相对基线 `b6caecd` 没有任何改动；回归结果见第 5 节。

**§2 六项缺陷**（每项一项独立回归测试 `R1-A`）
- A1 名称解析改为三层索引（实体自己的全名 / 种级实体的学名 / 别名与俗名）。176 个种级实体全部按自己的名字解析到自己；明确的品种名解析到品种；只有品种实体的裸学名返回候选并允许新增种实体；`Geranium` 这类真实歧义仍返回候选。
- A2 整个 scope 上任何一项可比较条件（光照、水分、排水、pH）已知不适配的植物不再入选。用户点名要求的保留，标 `keptDespiteKnownMismatch`，Mix 的适宜性为 `known_mismatch` + `personalDraft`，永不标为适宜。
- A3 结构可以声明它所指的场地条件（`context`）。Under trees 在没有树冠下面积的 scope 上不提出；有则报告前提成立的面积；用户明确要求时保留并标明“这个地方在 scope 里不存在”。完整 Proposal 用 `intendedFor` 表达同一件事。
- A4 字面命中只进 `leads`，不计入“满足的 request”，不参与排序。
- A5 构建时合并同名种实体（Stewartia），旧 id 经 `idAliases` 仍可解析；构建脚本拒绝再出现同名实体。
- A6 列植允许 sedge、bulb；测试断言所有有本地记录的生长型都能列植。
- 顺带修了一个 R0 就有、但没被发现的错误：用户点名要求、却不符合任何角色条件的植物，会被组合器悄悄丢掉。

**§3 Composer 的角色**：见 [LLM_MIX_PROPOSAL.md](LLM_MIX_PROPOSAL.md)。Composer 降为离线原型与测试工具；正式路径是完整 Mix Proposal → 确定性校验 → 可编辑 Mix。不强制讲义四结构、不强制填满角色、没有 3 : 2 : 1；讲义结构是可检索可重组的 Composition Knowledge（`readCompositionKnowledge`）；必需 / 可选角色由 Mix 自己声明；不做多方权衡、评分、排名。

**§4 知识解读**
- 同一来源的多条 claim 先合并（一个来源一个声音）；不同来源取**共同部分**，只有部分来源说的记为 `disputed`，落在其中的面积是“未知”，不是“适配”。
- 尺寸跨所有来源比较（规则 A-S1：区间重叠或相距 ≤ 25 % 才算一致）。不一致时**没有**操作半径，列出各来源的记录值，由用户或提案方选定并引用该 claim。本地来源不再自动胜出。
- 光照按四种场地条件比较：全日照、半阴、树冠下的阴、无树冠的阴。filtered shade 只在树冠下成立；无树冠的阴处模型分不清 open / deep，记为未知。三级量表里的裸词 “shade” 是泛指的阴。“全日照但需土壤湿润”作为条件处理。
- 季节词保留为季节词，不展开成月份；要求“花期 ≥ n 个月”只看给出月份的来源。花期 / 是否为观赏性的花（禾草与莎草是花序）/ 常绿 / 冬季结构 / 冬季开花记录 五者分开。
- 候选顺序：用户点名 → 已知不适配面积少者 → 满足 request → id。
- 比例区分 `count`（株数份额）与 `cover`（地面份额）；替换时前者保持、后者按新半径重算。
- `area_fill` 与 `row` / `points` 的空间输入分开；列植的面积读数只描述 bed。
- recorded / derived / design proposal 三种关系的区分保留；提案方只能提交 design proposal。
- 没有为任何植物新写角色规则。

**§5 Vancouver 语境**：`data/main-mall/region.json` 记录了按 Main Mall 坐标（49.2655 N, 123.2535 W）从 Natural Resources Canada 读取的耐寒分区：USDA 方法 **8b**（1981–2010），Canadian **9a**（1991–2020）/ 8b（1981–2010）/ 8a（1961–1990），两套系统分别保存、分别比较、互不换算。本地推荐 / 公共树木清单 / 原产状态 / 目击记录四类记录分开统计（`regionalEvidence().kinds`）。没有本地记录 = 区域适用性未知，列为待补充知识的候选，可进入 Proposal，不是排除。土壤未知时 Mix 标为 `provisional_concept`；每个成员给出四份清单：已比较且适配 / 已知不适配 / 未知（及原因）/ 尚未比较。

**§6 Living Knowledge 闭环**：`knowledgeNeeds`（按当前 Mix 实际用到的属性）→ `planEnrichment`（来源、语境、状态）→ `planRefresh`（直接刷新成员，新编辑类型 `refresh_member`）→ 自动重新校验。模型陈述无来源 = `model_unsourced`、带来源 = `model_cited_unverified`，都待用户接受后才参与计算，且永远不能标为 verified；旧库里来源为 `model` 的占位记录同样不再参与计算。知识变化与设计变化各自预览、确认、撤销。实际操作见 [KNOWLEDGE_LOOP_RECORD.md](KNOWLEDGE_LOOP_RECORD.md)。Survey：新导出比公开基础多出的使用经验只有 1 条，以转述形式进了私有层。

**§7 配置参数**：三种状态 `concept` / `provisional` / `validated_input`（合同里同时保留旧的 `readiness`）。`planProvisionalParameters` 按规则 P-S1 给有半径的成员提出初步间距（明确标 `provisional`）；`planConfirm` 一次确认整个 Mix；没有半径的成员不给任何值，Mix 保持 `concept`。不提出 cluster radius（没有依据）。合同 0.2.0，0.1.0 的文件仍可读。

**§8 数据许可**：见 [DATA_LICENSING.md](DATA_LICENSING.md)。

**§9 验收**：见第 5 节与 [R0_R1_COMPARISON.md](R0_R1_COMPARISON.md)。

## 4. 仍然存在的限制（请重点看）

1. **设计路径从未被真实模型走过。** 5 份 Mix Proposal 和 Hakonechloa 的知识条目是我（开发代理）离线写的测试输入，不是通过产品调用模型得到的，更不是种植推荐。它们证明接口能收、能拒、能校验；不证明模型会提出好的 Mix，也不证明提示词草案有效。
2. **“未知”和“概念”明显变多了，这是修正的直接后果。** 例：S5 上 Cercidiphyllum 的光照在全部 213.9 m² 都是未知（各来源对阴处说法不一）；Cercidiphyllum、Arctostaphylos、Epimedium、Cornus sericea 等因来源尺寸不一致而没有半径或高度；所以多数 Mix 停在 `concept`，要用户选定一个记录值才能往下走。是否过于保守、A-S1 的 25 % 是否合适，需要你判断。
3. **数据太少，不同偏好仍可能得到相同成员。** 全部 bed 的 scope 上，F1（禾草）与 F2（传粉者）的 Matrix 原型成员相同，只有其他结构不同。
4. **B5 / B6 没有用规则解决**（按任务书要求）。原型里 Achillea 仍可能做 Clonal spreading / Groundcovers / Base blocks；Under trees 的 Clumping 仍只有 Polystichum。这些现在只是原型的粗筛，正式路径里角色由提案方决定。
5. **耐寒记录是从地图服务图像按颜色读的**（NRCan 没有点查询）。USDA 方法在校园点上无数据，取的是 150–250 m 外的相邻陆地格；1991–2020 的 USDA 图层渲染不可靠，没有记录。Canadian 分区目前没有任何植物记录可比。需要你核对后再引用。
6. **光照规则的几个取舍是本项目的读法**：6 h / 3 h 界限、树冠下 = filtered shade、无树冠的阴 = 分辨不了。写在 `ASSUMPTIONS` A-L1 – A-L3。
7. **原型的“必需角色”是本项目的读法**（`composition_structures.json` 的 `required`），讲义没有规定。
8. 讲义结构里 Dynamic fillers、Ephemerals、True meadow 的角色仍然没有任何有本地记录的植物可填。
9. 自定义场地字段（如 demo 里的 winter waterlogging）没有任何比较，也没有出现在“尚未比较”清单里。
10. 只用公开种子时 89 项测试通过 49 项；其余需要私有区域层。公开仓库的读者暂时无法复现完整结果。
11. R0 的三份长文档（ENGINE_METHOD、KNOWLEDGE_AUDIT、HANDOFF）没有重写，只在顶部加了 R1 说明。
12. 测试与实现仍出自同一作者；只在无头 Chrome 里运行过。

## 5. 测试与回归

- 引擎：**89 / 89**（`A1–A12`、`D01–D10` 共 63 项，其中 21 项的预期值随修正更新；`R1-*` 26 项）。
- Phase 01 / 02 回归（R1 完成后重跑，全部通过）：Phase 01 管线 23 · 站点模型 45/45 · 真实输入旅程 28/28；Phase 02 数据 13 · 设计引擎 42/42；Phase 02.1 23/23；Phase 02.2 20/20 · 本地 AI 后端 46 · 工具白名单一致 · 真实输入旅程 68/68（该旅程记录的 AI 请求数为 0）。命令与输出原文见 [../TEST_REPORT.md](../TEST_REPORT.md) 第 3 节与 `../qa/regression/`。旧阶段的源文件相对 `b6caecd` 无差异；这些脚本改写的旧 QA 记录已还原。
- 开发检验台截图 21 张重拍（`../qa/shots/`）：其中 15 号的说明已改正（该 mix 现在停在概念状态），19–21 是 R1 的设计路径。
- 模型请求 0；网络调用全部是本机静态文件的 GET（A12）。

## 6. 需要你决定

1. 第 4 节第 2 点：来源不一致时“不给值、由人选”的严格程度是否合适。
2. 数据许可（[DATA_LICENSING.md](DATA_LICENSING.md) 第 4 节的三件事），以及何时用干净分支公开。
3. 耐寒记录是否采纳（第 4 节第 5 点）。
4. F1 fixture 的 “flowers for a long time” 现在解读为 `display: flower`，是否符合你的原意。
5. 新 survey 那条使用经验的转述措辞（私有层），是否可以进入公开基础。
6. 是否授权在 03.2 用真实模型测试 Proposal 接口与提示词草案（至今 0 次调用）。
