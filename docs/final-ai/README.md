# Final AI Integration · 使用说明与交付记录

> 状态（2026-12-01）：真实 Claude 接入已完成并验收，五项实验均用真实模型完成，见 [LIVE_TEST_REPORT.md](LIVE_TEST_REPORT.md)。**累计预算已用 47 / 50 次请求（US$ 1.14 / 5.00）**：再发 3 次请求后本机 AI 会自动停止，直到你自己提高上限（见 §2）。本页是给 Kay 的简短说明；结构见 [ARCHITECTURE.md](ARCHITECTURE.md)，后端见 [tools/ai_backend/README.md](../../tools/ai_backend/README.md)。

## 1. 本机启动（Live AI 版本）

1. 已经配置好：key 在仓库根目录的 `.env` 里（仅本人可读，git 忽略），`AI_LIVE_ENABLED=true`。key 不会显示在页面、日志或任何文件里。换电脑时：复制 `.env.example` 为 `.env`，填 key，把 `AI_LIVE_ENABLED` 设为 `true`。
2. 每次使用：双击 **`Start Planting Intelligence (Live AI).command`**。它只在本机 `127.0.0.1:8805` 启动服务并打开页面：
   <http://127.0.0.1:8805/index.html?layers=public>
3. 停止：关掉那个终端窗口（或 Ctrl+C）。页面里：命令栏左上的状态 → **Pause AI**，立刻停止一切请求。
4. 彻底关闭 AI：`.env` 里 `AI_LIVE_ENABLED=false`。页面随即和公开网站一样离线工作。

只有你在阶段 03（或 02）的命令栏里按 **Send** 才会产生请求；选择、打开、切换都不会。

## 2. 预算（一直生效）

| 项 | 默认 | 在哪里改 |
|---|---|---|
| 累计请求数上限 | 50（已用 47） | `.env` · `AI_BUDGET_MAX_REQUESTS` |
| 累计费用上限 | US$ 5.00（已用 1.14） | `.env` · `AI_BUDGET_USD` |
| 阶段 03 每条消息最多请求数 | 6 | `AI_MIX_MAX_ROUNDS` |
| 每次回复输出上限 | 4096 tokens | `AI_MIX_MAX_OUTPUT_TOKENS` |
| 模型 | `claude-sonnet-5-5`（只接受 Sonnet，不会自动换模型，不重试） | `ANTHROPIC_MODEL` |

- 记账文件在 `.ai-usage/ledger.json`（git 忽略、不对外提供）。**每次请求在发出之前就记一次**，失败和超时按最坏情况计费；重启服务、刷新页面、换浏览器都不会清零。下一次请求可能超出预算时直接拒绝。
- 查看：`python3 -I tools/ai_backend/budget.py status`。页面状态说明里也显示已用次数和费用。
- **继续使用需要你自己决定**：把 `.env` 里的 `AI_BUDGET_MAX_REQUESTS` 调高（例如 200；一条消息通常 3–4 次请求、约 US$ 0.06–0.12），保存后重新双击启动；或者重新开始计数（见下一条）。我没有替你提高或重置。
- 单个页面会话的上限 `AI_MAX_REQUESTS_PER_SESSION` 现在是 50；刷新页面开始新会话，但累计账本不变。
- 只有你本人能重新开始计数：`python3 -I tools/ai_backend/budget.py reset --confirm RESET`（旧账本归档，不删除）。

## 3. 阶段 03 里怎么用

1. **Intention**：用一句话说想要什么 → Send。状态栏显示「Thinking · request 2 of 6」，旁边有 **Stop**。
2. 回来的是 **草稿**（Discover 里的卡片，标注「Proposed by a language model · validated by the engine」），什么都没有存进 Palette。每张卡片分开写两件事：
   - 参数是否齐全：*Ready to place once you confirm* / *Concept*；
   - 场地适配：*no known mismatch* / *fit unverified* / *known not to fit…*。参数齐全不代表适配已验证，未知的场地条件一直是 Unknown。
3. 模型准备的所有内容集中在右侧 **To confirm**：
   - 知识库没有的新植物（确认后作为 provisional name 加入你自己的知识层，共享库不变）；
   - 模型给出的植物陈述，每条一个勾：勾 = 接受用于计算（仍然 *not verified*）；不勾 = 保留为 pending，不参与任何计算；
   - 对 Palette 里某个 Mix 的全部修改（一次批量、一个版本、一次 Undo）；
   - 你的个人观察、要记住的偏好（各自单独确认；观察只记为「你在你的项目里看到的」，不会变成该物种的事实）。
4. **Confirm its parameters and add**：把草稿加入 My Palette，同时把模型建议的尺寸、间距、比例确认为你的选择 → 可以直接进入 04 Composition 用 Paint by Mix 配置。也可以只点 **+ Palette**，保留为 Concept Mix；Composition 里原有的参数确认对话框仍然可用。
5. 继续用自然语言修改：例如「这个 Mix 放到现有树下」「加入 Hakonechloa macra」「让它可以配置」。上一轮说过什么、板上有什么、你的偏好和观察，都会随下一次请求发送。

刷新页面后：未保存的草稿和等待确认的提案会放回来并重新校验（页面会说明是上次的草稿）；To confirm 里尚未应用的修改不保留。

## 4. 离线验收（Task E）

全部使用**明确标记的 scripted fixture**（手写回复，不是模型输出），真实页面、真实引擎、公开知识 seed：

| 记录 | 内容 |
|---|---|
| [qa/offline_acceptance.json](qa/offline_acceptance.json) | `tools/final_ai/e2e.py`（14 步）：新植物、知识扩展、多项修改、连续对话、配置参数、确认、撤销、刷新恢复、失败与中断、权限、轮数与预算限制、无服务器时的页面 |
| [qa/path_offline.json](qa/path_offline.json) | `tools/final_ai/path.py`：手绘 3 个 Bed → 一句话 → To confirm → My Palette → Composition 点击配置 3 个区域 → Plan / Axo / Section / Schedule → 刷新恢复（全程真实鼠标键盘输入） |
| [../phase-02-2/qa/backend_tests.json](../phase-02-2/qa/backend_tests.json) | 后端：分阶段配置、预算账本、失败计费、暂停、取消、追踪记录、key 不外泄；对外请求 0 次 |
| [qa/regression_summary.json](qa/regression_summary.json) | Phase 01–04 全部回归 |

## 5. 真实 API 测试

已完成：47 次真实请求、US$ 1.14、模型 `claude-sonnet-5-5`。五项实验的结果、失败记录、用量、脱敏工具记录和录屏位置见 [LIVE_TEST_REPORT.md](LIVE_TEST_REPORT.md)、[qa/live_experiments.json](qa/live_experiments.json)、[qa/live_tool_trace.json](qa/live_tool_trace.json)。

## 6. 公开网站

<https://kaiyankay.github.io/planting-intelligence/> 是同一套代码的静态部署（本轮测试时是已删除的 Generative-Planting-Dev 预览）：没有服务器、没有 key、没有任何付费代理；命令栏显示 **AI not enabled**，示例标注为手写示例，四个阶段的手动功能完整可用。`localhost` 的接口只在你自己的电脑上存在。

若以后需要远程 Live AI：需要一台带身份验证的服务器（学校账号登录或访问口令）、按用户限额、以及学校对该 key 用于公开服务的许可；本轮没有开通任何云服务。

## 7. 真实遗留问题

1. **预算快用完**：见最上面。不提高上限，本机 AI 再发 3 次请求就停。
2. **公开知识很薄**：测试里草类的尺寸、光照、水分几乎都来自 Claude 的无来源陈述（共接受 32 条，全部仍是 unverified）。场地适配多数显示为 unknown / fit unverified，这是事实，不是故障。
3. **模型没有填写 intended relationships**，知识引用也基本为空；公开 seed 对这些植物没有可引用的记录。
4. **一种不耐阴的植物会让整个 Bed 的填充提前结束**（Bed A 只放下 7 株）。这是冻结的 Placement Engine 的既有规则，页面如实报告；本轮没有改动引擎，需要你决定是否调整。
5. **模型的解释偶有不精确**（Kinnikinnick：把所选半径说成接近其中一个来源的上限，实际上落在两个来源之间）。数值和来源范围都列在 To confirm 里，需要人看。
6. To confirm 里尚未应用的修改在刷新后不保留（草稿和等待确认的新植物提案会保留）。
7. 模型生成的草稿卡片比示例卡片多两行，1440 × 900 下 Discover 需要滚动才能看到卡片底部的按钮。
8. 阶段 02 用真实模型只验证了一次只读回合（`readLawn`）；阶段 02 的写入提案没有用真实模型跑。
9. 录屏是 headless 浏览器按真实鼠标键盘动作逐帧记录的（10 帧/秒），不是屏幕录像。
10. 学校账户的数据使用许可以你的确认为准；页面在加载了未定许可的私有知识层时拒绝发送。
