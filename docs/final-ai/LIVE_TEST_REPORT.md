# Final AI Integration · 真实 API 测试记录（Task F · Task G）

2026-12-01，本机，真实 Claude。下面每一段模型的话、每一次工具调用都来自 Claude 本身，没有手写、没有回放。输入用真实键盘事件打进页面，点击是真实鼠标事件（headless Chrome）。

- 逐回合的记录（已审阅；按本仓库的发布规则，与受限来源名称或未公开知识层植物同一行的尺寸数字已标为 `[figure withheld]`，完整版只在本机 `Final_AI_Integration_Review/live/`）：[qa/live_experiments.json](qa/live_experiments.json)
- 脱敏的工具调用记录（只有工具名、参数名、成功与否、用量；没有任何文本）：[qa/live_tool_trace.json](qa/live_tool_trace.json)
- 录屏与截图（本机，不进仓库，沿用之前各轮的做法）：`ARCH540/Final_AI_Integration_Review/live/`
  - `Real_Claude_full_path_beds_to_composition.mp4`（209 秒，从手绘 Bed 到最终配置，连续）
  - `Real_Claude_experiment01_first_run.mp4`（85 秒，Experiment 01 的另一次完整路径）
  - 49 张关键截图（`M01…M32`、`L01…L10`、`p_*`、`N01`）
- 原始记录（含全文）只留在本机 `.ai-usage/`，git 忽略，没有上传。

## 1. 用量

| 项 | 数值 |
|---|---|
| 模型（每一条回复自己报告的） | `claude-sonnet-5-5` × 47 |
| API 版本 | `anthropic-version: 2026-10-21` |
| 真实请求 | **47 次**（上限 50；失败的 provider 请求 0 次） |
| Token | input 128 · output 18 241 · cache read 562 728 · cache write 361 896（账本数字，`budget.py status`） |
| 估算费用 | **US$ 1.1437**（上限 5.00）。按账本记录的 usage 和单价计算：input 2 / output 10 / cache read 0.10 / cache write 2.50 美元每百万 token |
| 每条消息请求数 | 1–6 次，典型 3–4 次；没有一次被截断 |
| 配置 | 阶段 03：6 轮、4096 tokens、effort `low`、adaptive thinking；阶段 02：3 轮、1024 tokens |

47 次里有 5 次不是实验本身：2 次 smoke（其中 1 次是我的测试驱动重启时把已执行的命令又发了一遍）、3 次是同一个故障重发的 Experiment 01（当作第二次独立运行记录）。驱动已修正（有结果的命令不再执行）。账本没有重置过。

数据范围：只发送了公开 Main Mall 场地数据、公开知识 seed、页面里输入的句子，以及 Experiment 04 的合成测试偏好。学校账户的使用许可以 Kay 2026-12-01 的确认为准，我无法自行核对条款。

## 2. Task F · 最小真实请求

一句不需要工具的话 → HTTP 200，`model: claude-sonnet-5-5`，usage 正常读取，账本记 1 / 50。请求格式（顶层 `cache_control`、`output_config.effort`、不发送 temperature / 强制 tool_choice / fallbacks）被真实账户接受。

## 3. 五项实验

### Experiment 01 · Intention-driven Design — 通过

输入：*I want a naturalistic planting with grasses, seasonal flowers and low maintenance.*（共运行三次，提示词 1.0.0 / 1.0.1 / 1.0.2 各一次）

- 模型实际使用的工具：`submitInterpretation` → `retrieveForIntent`（真实 Bed 片段上的候选）→ `readCompositionKnowledge` / `readPlant` → `submitMixProposal` → `previewKnowledge`。3–4 次请求，约 20 秒，约 US$ 0.11。
- 提出的完整 Mix（第三次）：*Naturalistic grass and flower meadow* — Deschampsia cespitosa 'Goldtau' 40 %（Grass matrix，必需）· Achillea millefolium 25 % 与 Camassia quamash 15 %（Seasonal flowers，必需）· Carex muskingumensis 'Little Midge' 20 %（Shade-edge sedge，可选）；比例按地面份额并各带依据；Arrangement = area fill；每个成员的半径与间距由模型作为设计参数提出；设计理由；知识需求清单。
- Engine 的校验原样转述：参数 provisional（待你确认）；场地 *fits only part of the scope*（yarrow 在低光部分已知不适配）；土壤未知；两种草没有区域记录 → 适配未知，而不是不适合。
- 设计者确认（不产生请求）：接受陈述 → *Confirm its parameters and add* → My Palette（validated input）→ 04 Composition 点击四个手绘 Bed → **532 株**，Plan / Axo / Section / Schedule / Composition 文件一致，独立校验通过；刷新后同样的植物在同样的位置。
- 没有做到的：模型的提案里没有填写 intended relationships，知识引用（knowledgeRefs）基本为空 —— 公开 seed 对这些草几乎没有记录可引。

### Experiment 02 · Environmental Adaptation — 通过

输入：*I like this mix, but I want to use it under the existing trees.*

- 范围含树冠时（四个 Bed，103.4 m² 中 20.2 m² 在树冠下）：模型读取 `readMixView`、`readMixContext`、`retrieveForIntent`，没有改动你 Palette 里的 Mix，而是在旁边提出第二个草稿 *Under-tree grass and flower meadow*：去掉喜阳的 yarrow，加入有区域记录的 sword fern，并写明 premise = under tree crown。Engine：范围内 20.2 m² 是这样的地方。它还指出草稿的范围仍是「所有 Bed」。之后在 Composition 里把树下的 Bed D 换成这个 Mix：127 株。
- 范围不含树冠时（Bed B，树冠下 0 m²）：一次请求，模型回答 *“Bed B, the current scope, has no area under a tree crown on record, so I can't design for under-tree conditions here.”* 没有假装存在林下条件。
- 发现并修正：提示词 1.0.1 下模型先问「要不要我准备」，白花一轮。1.0.2 改为：预览不改变任何东西，所以直接准备，让 To confirm 来提问。

### Experiment 03 · Living Knowledge Expansion — 通过

- *Can we include Hakonechloa macra in this mix?* → 先 `resolvePlant`（知识库没有）→ 一次 `previewMixEdit`（新增成员 15 %，Deschampsia 40 % → 25 %）+ `previewKnowledge`（光照、水分、冠幅、高度四条）→ To confirm 里**一个**修改集中显示新植物、陈述和修改，什么都没有应用。你确认后：Hakonechloa 作为 provisional name 加入你自己的知识层，四条陈述被接受但状态仍是 `model_unsourced`（未核实），成员按这些陈述读出半径 0.338 m，Mix 重新校验。
- 首次推荐中主动提出未收录植物：第三次 Experiment 01 里模型先解析了两个名字，然后提出 **Camassia quamash**；整份提案被保留（held），新植物、它的四条陈述、另外两种草的八条陈述、以及「确认后的 Mix 会是什么状态」集中在 To confirm；确认后原提案完整建成，没有丢失。Experiment 04 的新设计里它又以同样方式提出了 Panicum virgatum。
- 发现并修正：新加的成员没有成员 id，模型无法在同一次修改里给它间距，Mix 退回 Concept，需要你手动点 *Propose spacing*。现在新增成员可以直接带间距和半径；修正后用真实模型验证（加入 Echinacea purpurea：应用后是 *Sizes provisional*，不是 Concept）。

### Experiment 04 · Designer Experience & Bias — 通过（输入为合成测试偏好）

- 记录：模型分别准备了 `previewObservation` 与 `previewRememberPreference`，两条各自确认。观察按你的原话记在「Miscanthus」这个名字下（知识库只有 *Miscanthus sinensis*，所以新建了一个 genus 级的 provisional name），类型 observation、`user_reported`、scope personal；*Miscanthus sinensis* 的事实没有任何变化。偏好：exclude、personal、consent = true。模型的原话：*“I recorded the observation against Miscanthus only, not as a fact about the species or other grasses.”*
- 使用：新任务 *For this bed I would like a bold planting of tall ornamental grasses.* → 模型把偏好写进了解读（exclude），检索后**没有选 Miscanthus**（*“I left out Miscanthus because of your flopping note”*），并说明：选了直立的草，但知识库没有它们在这里表现如何的记录。之后加入 Echinacea 时它也主动对照了这条偏好。没有把一次观察说成所有 Miscanthus 或所有观赏草的事实。
- 这一回合用满了 6 次请求。

### Experiment 05 · Placement-ready Workflow — 通过

- **Dogwood grove**（手写示例，Concept：三个成员都没有间距）：模型解释了为什么不能配置，一次修改给出三个间距，并在五个来源互相矛盾的地方选定工作高度并写明依据（*“Followed the Willamette Valley (OSU) value; the five sources are apart”*）。应用 → provisional → 你 *Confirm all* → validated input。场地读数没有因此改变，模型也这样说了。
- **Low dry carpet / Kinnikinnick**：模型准确说出冲突（两个来源记录的冠幅范围相差数倍；具体数值在公开记录里按本仓库的发布规则略去，页面的 To confirm 里完整显示），选了一个工作半径作为设计参数并说明理由，给出两个间距。两条来源记录原样保留。应用并确认后 validated input。**不精确之处**：它说所选的值「接近其中一个来源的上限」，实际上它落在两个来源之间；To confirm 里同时列出两个来源的范围和所选数值，由你判断。
- **完整真实路径**（见 209 秒录屏）：02 手绘四个 Bed → 03 自然语言 → Claude 真实提案（含新植物）→ 知识与参数确认 → My Palette → 04 Paint by Mix → Plan / Axo / Section / Schedule → 保存与刷新恢复。最终：四个区域全部 placed，**574 株、7 个物种**，独立校验通过，刷新后一致。

## 4. 如实记录的冲突与失败

| 事 | 说明 |
|---|---|
| Bed A 欠填充 | Echinacea（按刚接受的陈述为全日照）加入草甸 Mix 后，较阴的 Bed A 只放下 7 株。页面原话：*“Ended early because of the conditions: Echinacea purpurea was due next and is known not to fit 81 % of this ground…”*。这是真实的环境冲突，没有为了好看而放宽；之后按设计者的做法把 Bed A 改用树下 Mix（135 株）。Placement Engine 没有改动。 |
| 第二次 Experiment 01 的两个 Bed 欠填充 | 同样原因：Andropogon 需要全日照。 |
| `SESSION_LIMIT` | Kinnikinnick 第一次尝试在第 1 次请求后被服务器的单页面会话上限（20 次，旧默认值）拒绝：没有改动任何东西，页面说明了原因。之后把该上限设为与累计预算相同（50）；累计账本没有动。 |
| 浏览器控制连接中断一次 | 刷新时测试驱动与页面的连接断开；页面状态完好，重新连接后继续。与产品无关。 |
| 测试驱动的两个故障 | 重启时重发已执行的命令（多花 4 次请求）；重启后浏览器资料清空，第一、二次 Experiment 01 的页面状态丢失（证据和录屏保留）。均已修正。 |

## 5. 真实测试带来的修正（都很小，没有重新设计界面）

1. 提示词 1.0.1：Mix 缺的知识随提案一起交；结尾是一段短的纯文本。1.0.2：预览直接准备，不先征求许可。
2. 模型的结尾文字去掉 Markdown 记号，过长时在命令栏的说明里滚动，不再盖住页面。
3. Discover 标题引用你自己的原话，而不是模型的转述。
4. 新增成员可以直接带间距和半径（否则加一株植物会让 Mix 退回 Concept）。
5. 同一回合对同一个值设置两次只显示最后一次；To confirm 的两处措辞。
6. 含新植物的提案与「已有植物的陈述」一键确认（*Confirm all and show the mixes*）。
7. Discover 的底部留白跟随命令栏高度，卡片按钮可以滚到命令栏上方。
8. 单页面会话上限可配置，默认随累计预算。

以上都有离线验收步骤（F13 等，14/14），并用真实模型复验了第 1、2、4、5 项。
