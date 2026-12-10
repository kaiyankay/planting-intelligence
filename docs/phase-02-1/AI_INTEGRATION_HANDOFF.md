# AI Integration Handoff · Claude 接入预留

2026-11-29 · 分支 `feature/phase-02-1-workspace`

**LLM live integration: NOT IMPLEMENTED (API pending).** 本轮没有调用任何语言模型，没有密钥，没有服务端，也没有任何模拟的 AI 输出。界面上两处 Describe 入口显示的是真实状态 `AI not connected · API pending`，发送按钮是禁用的。下面写的是：现在已经存在的边界，以及老师申请的 API 到手后最少要改什么。

## 1. 现在有什么

| 部分 | 文件 | 状态 |
|---|---|---|
| 两个上下文入口 | `src/design/panels.js`（`describeBox`）：Conditions › Add what you know › **Describe**；Beds › **Describe** | 可以打开、可以输入、可以读示例；按钮禁用；输入不会被发送或解析 |
| Provider adapter | `src/design/assistant.js` · `AssistantProvider` | 状态 `notConfigured`（现在）/ `ready` / `busy` / `error`，由配置决定，不假设。没有 endpoint 时 `send()` 抛 `NOT_CONFIGURED` |
| 请求上下文 | `assistantContext(ws, ui)` · `GP.design.assistant.context()` | 约 5–8 KB 的摘要：step、focus、working area、active bed 与 revision、土壤与自定义字段的已知覆盖率、分类方案与类列表、各版本号。**不含**几何坐标、cell 列表、导入的文件、任何密钥 |
| 工具合同 | `AssistantTools` · `GP.design.assistant.tools(step)` | Conditions：`readConditions`、`defineField`、`proposeConditionRecord`、`previewClassification`；Beds：`createBed`、`wholePiece`、`edgeBand`、`editBed`、`union`、`difference`、`erase`、`buffer`、`split`、`clip`、`merge`、`simplify`、`validate`；通用：`getContext`、`queryAt`。Bed 工具就是 Phase 02 的 `tools.run`，没有另造同名空壳 |
| 预览 → 应用 | `assistant.run(name, args, { step })` 返回 proposal（不写任何状态）；`assistant.apply(proposalId)` 才写入，是一步可撤销的操作 | 已实现并测试 |
| 过期保护 | proposal 记着它依据的 bed revision / scenario revision / fields revision；设计变了再 Apply 得到 `STALE_PROPOSAL` | 已实现并测试 |
| 确定性示例 | Beds › Describe › **Load editable example**（也在 more 里） | 真实调用 `edgeBand` 工具：两侧约 2 m 种植带、中间留草坪。标注 `sample · deterministic`，提示语写明 “not by AI” |
| Fixture 测试 | `tests/fixtures/assistant-tool-calls.json`（手写的工具调用记录，**不是模型输出**）；`tests/workspace21-tests.js` W8 四项；`tools/phase02_1/e2e.py` 旅程 5 | 通过，见 TEST_REPORT |

`GP.design.llm` 返回 `{ connected: false, status: 'API pending', … }`。

## 2. 没有什么

- 没有任何一次对 Anthropic API 的请求；没有 SDK 依赖；没有 `.env`；仓库里没有密钥。
- 没有服务端。GitHub Pages 是静态站点，**不能**保存密钥；密钥也不能写进 `index.html`、JS 或仓库。
- 没有把用户输入的句子解析成字段或几何的任何逻辑（没有模板匹配）。
- 没有假设“有 Claude 订阅就等于有 API 额度”。两者是分开的，要以 API Console 里实际可用的 key 和模型列表为准。

## 3. 拿到 API key 之后最少要做的事

### 3.1 一个自己的小服务端（新建，不在本仓库的静态站点里）

浏览器 → **项目自己的服务端** → Anthropic API。密钥只在服务端的环境变量或 secret store 里（例如 `ANTHROPIC_API_KEY`），不进浏览器、不进仓库、不贴进聊天。

服务端要实现的只有一个接口，形状已经由 `AssistantProvider.send()` 固定：

```
POST <endpoint>
请求体  { "model": "<服务端配置的模型>", "step": "conditions" | "beds", "text": "<用户的话>",
          "context": <GP.design.assistant.context() 的结果>, "tools": <GP.design.assistant.tools(step) 的结果> }
响应体  { "toolCalls": [ { "name": "...", "arguments": { ... } }, ... ], "message": "<可选的一句说明>" }
```

服务端内部对 Anthropic Messages API（`POST /v1/messages`）的调用要点（写的时候以官方文档为准，官方 SDK：Python `anthropic`、Node `@anthropic-ai/sdk`）：

- `tools` 直接用本仓库的工具定义：每个工具是 `{ name, description, input_schema }`，字段名与 Messages API 的自定义工具一致，不需要转换。去掉我们自己加的 `writes` 字段即可。
- 模型返回的 `content` 里 `type: "tool_use"` 的块（`name` + `input`）就是我们的 `toolCalls`；`stop_reason` 为 `tool_use` 表示它在等工具结果。**本设计不需要把工具结果回传给模型再循环**：第一版只取它提出的工具调用，交给浏览器里的 `assistant.runCalls()` 做预览，由人 Apply。以后若要让模型看到预览结果再修正，才需要回传 `tool_result`（同一轮的多个结果放在同一条 user 消息里）。
- 先检查 `stop_reason`：`refusal`、`max_tokens` 都不是可用结果，要如实返回错误，不要当作空结果处理。
- **模型 ID 不写死在前端。** 用户指定的是 Claude Sonnet 系列；本文撰写时文档里当前的 Sonnet 是 `claude-sonnet-5-5`，但这必须在拿到 key 后用 `GET /v1/models` 核对账户实际可用的模型再写进服务端配置。注意当前这一代 Sonnet 的几条行为：不接受强制 `tool_choice`（`any` / 指定工具）——用 `auto`，在 system 提示里说明“只通过工具提出修改”；不能关闭 thinking；不要发送 `temperature` 等采样参数。
- 在工具定义上可以加 `strict: true`（要求 schema 带 `additionalProperties: false`），让参数严格符合 schema；即便如此，浏览器端的校验仍然全部保留（见 §4）。
- 上线前需要：身份认证（谁可以调用这个接口）、每用户限额、超时与错误处理、日志里不记录用户文件内容。

### 3.2 前端要改的地方（很少）

| 文件 | 改动 |
|---|---|
| `index.html` | `<meta name="gp-assistant-endpoint" content="">` 填入服务端地址；`gp-assistant-model` 可留空（由服务端决定）或填服务端认可的标识。两者为空 = 未连接 |
| `src/design/assistant.js` | `AssistantProvider.send()` 现在在 `model` 为空时拒绝（`NO_MODEL`）。如果模型完全由服务端决定，把这条检查改成可选 |
| `src/design/panels.js` · `describeBox` | 按钮现在没有 `onclick`。接入后：`provider.send({ step, text, context, tools })` → `assistant.runCalls(reply.toolCalls, { step })` → 把返回的 proposal 显示出来（Beds 复用现有的 proposal 预览与 `#propbar`；Conditions 复用现有的 Preview 卡片）→ Apply 调 `assistant.apply(id)`，Discard 调 `assistant.discard(id)`，Undo 就是现有的撤销 |
| `src/design/ui.js` | 增加“等待中 / 出错 / 模型拒绝”三种提示（`provider.describe()` 已经给出状态与文字） |

无凭据的示例配置：[assistant.config.example.json](assistant.config.example.json)。

## 4. 不会因为接入模型而放松的规则

1. 模型只能**选择工具和参数**。坐标、裁切、重叠、面积、未知值的处理全部由现有引擎计算；模型写不进任何状态。
2. 工具按步骤开放：Conditions 里调用 bed 工具、Beds 里调用条件工具，得到 `WRONG_STEP`。未知工具 `NO_TOOL`，未知参数 `BAD_ARGUMENTS`。
3. 预览不写入。只有用户按 Apply 才写，写入是一步可撤销的事务。
4. 过期的 proposal 被拒绝（`STALE_PROPOSAL`），用过的被拒绝（`NO_PROPOSAL`）。
5. 条件记录必须带范围和 evidence；点样不会被扩成面；缺失值是 `null`，不是 0 或 false。模型给出越界的值（例如 pH 19）得到的是错误，不是“就近修正”。
6. Overlay 的面积与相交永远是确定性计算，不经过模型。
7. 发给模型的只有 §1 的摘要。更大的数据（cell、bed 轮廓）只有模型调用 `readConditions` / `queryAt` 这类工具时按需给出；用户导入的文件不发送。

## 5. 真实调用的测试计划（拿到 key 后做，本轮未做）

1. 用 `GET /v1/models` 确认可用的 Sonnet 模型与额度；记录模型 ID 与日期。
2. 服务端单测：把 `tests/fixtures/assistant-tool-calls.json` 里的两句话真实发给模型，检查返回的工具名都在该步骤的清单里、参数能通过 `assistant.run()`。
3. 10–20 句真实的中文与英文描述（含模糊的、越界的、要求做不到的事的），逐条记录：提出了哪些工具调用、预览是否合理、是否有被拒绝的调用。失败的也要记录，不挑选。
4. 人为制造过期（预览后改动设计再 Apply）与网络错误，确认界面如实显示。
5. 记录每次请求的 token 用量与延迟，估算一节课的费用。
6. 更新本文件与 TEST_REPORT，把 “NOT IMPLEMENTED” 改成实际测得的结果。
