# 完整 Mix Proposal 接口与系统提示词草案 · Phase 03.1 R1

**状态：接口已实现并离线测试；没有接入任何模型；提示词是草案，从未对任何模型运行过。** 真实 Claude 调用 0 次，没有读取 API key。

代码：`src/mix/proposal.js`（schema、检查、构建）· `src/mix/session.js`（`previewProposals` / `submitProposals`）· `src/mix/tools.js`（`submitMixProposal` 等工具定义，未注册到 `tools/ai_backend`）· `src/mix/prompt.js`（提示词草案）。
可核对的文件：`../contract/mix-proposal.schema.json`、`../contract/mix-proposal.example.json`、`../contract/system-prompt.draft.txt`、`../contract/mix-tool-schemas.json`。

## 1. 设计路径

```
个人偏好（intent） + 空间语境（scope 的 bed × cell fragments） + Living Knowledge
      → LLM 提交完整 Mix Proposal（一次提交，可含多个独立 Mix）
      → 确定性校验（身份、引用、场地比较、区域检查、完整性、配置状态）
      → 可编辑的 Mix
```

确定性 Composer（`src/mix/compose.js`）保留为 **offline prototype 和测试工具**：每个它产出的 mix 都标 `deterministic_prototype`，标签是 “Offline prototype composer · test tool · not AI, not a recommendation”；工具表里它的 kind 是 `prototype`，不在交给模型的 `MODEL_TOOLS` 里。

## 2. 一次提交里有什么

`submitMixProposal` 的输入（完整 schema 见 `mix-proposal.schema.json`）：

| 字段 | 谁决定 | 说明 |
|---|---|---|
| `proposals[]` | 提案方 | 1–6 个**独立** Mix，并列，不排序、不评分 |
| `name`、`rationale` | 提案方 | 理由按原话保存，标记 `checked: false`（引擎没有核对它）|
| `members[].plantId` | 提案方选，引擎核对 | 必须是知识库里的稳定 id。知识库没有的植物用 `plantName`，它会成为“只有名字的临时植物”，且需要用户确认（`addPlants: true`）|
| `roles[]`（`id`、`name`、`required`）| 提案方 | **Mix 自己定义角色**，并区分必需 / 可选。可以引用讲义结构里的角色（`knowledgeRefs: ["struct:matrix-based#matrix"]`），可以重组、改名或完全自拟 |
| `members[].proportion`（`share`、`of: count \| cover`、`basis`）| 提案方 | `count` = 株数份额；`cover` = 地面份额（引擎按半径推导株数）。没有标准配比 |
| `relationships[]` | 提案方 | 永远记为 `design_proposal`。记录的关系与推导的关系由引擎自己找，提案方无法提交 |
| `placement`（pattern、spacing、clusterRadiusM、radiusM…）| 提案方 | 设计参数，记为 `model_proposed`，等用户确认。来源尺寸不一致时可以选定其中一个并引用该 claim |
| `intendedFor[]` | 提案方 | 这个 Mix 是为哪种场地条件设计的（树冠下、≥ 6 h…），引擎按真实 fragment 计算前提成立的面积 |
| `knowledgeRefs`（各层都有）| 提案方引用，引擎核对 | 每个引用必须是存在的记录；引用在成员上的 claim 必须是关于该成员植物的 |
| `knowledgeNeeds[]` | 提案方 | “想知道但知识库没有的”，是请求，不是知识 |

**没有的字段**：植物事实（尺寸、耐受性、花期）、任何面积、fit、readiness、suitable、verified。这些不是“不建议填”，而是 schema 里不存在；出现未知键即 `UNEXPECTED_KEY`，整次提交被拒绝。

## 3. 引擎怎么检查（全有或全无）

任何一条错误都拒绝**整次**提交，并列出全部错误以便改正后重交；同一次提交里合格的 Mix 也不会被单独收下。

| 错误码 | 含义 |
|---|---|
| `UNEXPECTED_KEY` | 提交了 schema 之外的键（事实、计算结果、状态）|
| `UNKNOWN_REF` | 引用了知识库里不存在的记录（不能凭记忆引用）|
| `REF_NOT_ABOUT_PLANT` | 引用的 claim / relation 不是关于这个成员的植物 |
| `UNKNOWN_PLANT`、`AMBIGUOUS_PLANT` | id 不存在；名称有真实歧义（返回候选）|
| `UNKNOWN_ROLE`、`DUPLICATE_ROLE`、`DUPLICATE_PLANT`、`DUPLICATE_REF` | 结构问题 |
| `MIXED_PROPORTIONS`、`NO_SHARE` | 一个 Mix 内 count 与 cover 混用；没有正的份额 |
| `NEEDS_KNOWLEDGE` | 含知识库没有的植物，而用户尚未确认添加 |
| `NOT_LIVE` | 没有连接模型时，提交不能标为 `live_model`（fixture 无法冒充真实模型）|

通过检查后，引擎自己计算：成员的可比较规则与操作尺寸（来自 claim）、每个成员在 scope 上的适配 / 不适配 / 未知面积及原因、区域适用性与两套耐寒系统、Mix 的完整性（按它自己的必需角色）、配置状态与适宜性陈述。返回的是卡片；**用户 Keep 之前什么都不保存**。

警告不阻止提交，随 Mix 一起显示：`NEW_PLANT`、`NAME_RESOLVED`、`PENDING_REF`、`REQUIRED_ROLE_OPEN`、`NOT_REQUESTED`（标了 `requestedByUser` 但 intent 里没有点名要求）。

## 4. 返回的三样东西（互不折算）

1. **完整性**：`complete / incomplete`，依据是这个 Mix 自己声明的必需角色，不是任何模板。
2. **配置状态**：`concept`（概念 Mix 可用，配置还缺东西）· `provisional`（参数齐全，有未确认的初步值）· `validated_input`（齐全且已确认）。只谈参数。
3. **适宜性陈述**（不是评分）：`known_mismatch` · `partial_mismatch` · `provisional_concept`（条件未知，既不算通过也不算失败）· `no_known_mismatch`。用户点名要求、但已知不适配的植物会保留，Mix 标为 **personal draft**，不标为适宜配置。

## 5. 其余给模型的工具

读：`readMixContext`、`retrieveForIntent`（候选带稳定 id、区域记录级别、在 scope 上的不适配 / 未知面积份额）、`searchKnowledge`、`readPlant`、`readCompositionKnowledge`、`readMix`、`readMixView`、`readKnowledgeNeeds`。
提议（全部只返回预览）：`submitInterpretation`、`submitMixProposal`、`previewMixEdit`、`previewReplaceByName`、`previewObservation`、`previewRememberPreference`、`previewKnowledge`（模型给出的知识：无来源 → `model_unsourced`，带来源 → `model_cited_unverified`，两者都待用户接受后才参与计算，永不标为 verified）、`previewRefreshMember`、`previewProvisionalParameters`。

## 6. 系统提示词草案

版本：`draft-0.1 (2026-11-30) · not tested against any model`。全文在 `src/mix/prompt.js`，导出副本在 `../contract/system-prompt.draft.txt`。要点：

- 一个用户、一个偏好；不问身份，不做多方权衡、评分或排名。
- 只能通过工具看到场地与植物；地域来自站点预设，提示词里不写地点（测试断言了这一点）。
- 设计由你提出；事实、面积、适配、readiness 由引擎计算，不要预测也不要美化。
- 讲义结构是可检索、可重组的知识，不是模板；没有必须填满的角色，没有标准配比。
- 未知就是未知；没有本地记录 ≠ 不适宜；已知不适配 ≠ 可以推荐；用户坚持要的不适配植物 = personal draft。
- “Under trees” 需要 scope 里真的有树冠下的面积。列植的面积数字只描述 bed。
- 月份是月份，季节词不是月份；禾草是花序不是花；常绿、冬季结构、冬季开花是三件事。
- Canadian 与 USDA 耐寒分区是两套系统，永不换算。
- 不编造引用；模型自己的陈述会以“模型陈述”保存并待用户接受。

**这份草案能让模型做到什么，目前完全未知**，要到 03.2 在你授权后用真实模型测试才知道。

## 7. 离线怎么测的

`tests/fixtures/mix-proposal-fixtures.json`：S1–S5 各一份提交（S1 含两个独立 Mix）。它们是开发过程中由开发代理离线写成的测试输入，**不是通过产品调用模型得到的，也不是种植推荐**；每个文件和每张卡片都这样标注。覆盖：自定义角色、非固定配比（count 与 cover 两种）、非讲义结构、一次多个 Mix、来源尺寸不一致时由提案方选定、列植、缺半径的概念 Mix、知识库没有的植物。对应测试是 `R1-P` 组 6 项（见 `../TEST_REPORT.md`）。
