# API Setup · Claude 接入的本地配置（离线）

2026-11-29 · 分支 `feature/phase-02-2-claude-integration`

**本阶段对任何语言模型的真实请求数：0。** 没有调用 Messages API，没有查询模型列表，没有连通性测试，没有 token 计数，没有重试，没有后台请求。没有读取、询问或写入任何 API Key。下面写的是已经准备好的东西，以及以后由你明确授权时怎样打开。

## 1. 现在有什么

| 部分 | 路径 | 状态 |
|---|---|---|
| 示例配置 | `.env.example`（仓库根目录） | 进仓库；key 为空；`AI_LIVE_ENABLED=false` |
| 真实配置 | `.env`（仓库根目录） | **不存在**，没有创建。`.gitignore` 忽略 `.env`、`.env.*`、`*.env`，只放行 `.env.example` |
| 本地服务端 | `tools/ai_backend/server.py`（另有 `config.py`、`tools.py`、`provider.py`、`README.md`） | 只绑定 `127.0.0.1`；同时提供网页本身，所以网页与接口同源 |
| 服务端工具白名单 | `tools/ai_backend/tool_schemas.json` | 由 `tools/phase02_2/export_tool_schemas.py` 从网页的工具定义生成；单元测试核对两边一致 |
| 网页端 Provider | `src/design/provider.js`（`ClaudeProvider`） | 未启用时在**发出任何请求之前**拒绝 |
| 会话与提案 | `src/design/session.js`（`AssistantSession`） | 读工具 → 结果 → 下一轮的有界循环；只在测试 harness 里用手写 fixture 运行 |
| 发布保护 | `tools/release/build_site.mjs` | 构建结果里若有 `.env*`（示例除外）或形如 key 的字符串，拒绝发布 |

启动（需要本地 AI 状态时用它代替 `tools/serve.py`；不需要时照旧用 `serve.py`）：

```
python3 -I tools/ai_backend/server.py --port 8801      # http://127.0.0.1:8801/ ，启动时打印 "AI: offline (AI_LIVE_ENABLED=false)"
```

接口：

| 接口 | 作用 |
|---|---|
| `GET /api/ai/health` | 只报告配置状态：`offline / ready / misconfigured`、`liveEnabled`、`keyPresent`（真或假，不含 key 的任何部分）、配置的模型标识、上限、`vendorRequests` 计数。**不联系任何 provider** |
| `POST /api/ai/turn` | 一轮对话。先校验（来源、类型、大小、JSON、字段、步骤、文字长度），然后是硬闸门：未启用时一律 `503 AI_DISABLED`，“Nothing was sent to any provider” |

`.env.example` 里的键：`AI_LIVE_ENABLED`、`ANTHROPIC_API_KEY`、`ANTHROPIC_MODEL`、`AI_MAX_ROUNDS`、`AI_MAX_OUTPUT_TOKENS`、`AI_REQUEST_TIMEOUT_SECONDS`、`AI_MAX_REQUESTS_PER_SESSION`、`AI_MAX_REQUESTS_TOTAL`、`AI_MAX_BODY_BYTES`、`AI_MAX_TEXT_CHARS`。

## 2. 两道闸门

1. **服务端**：只有 `AI_LIVE_ENABLED` 的值是 `true` 这个词**并且** key 非空，状态才是 `ready`。key 存在而开关为 false，仍然是 `offline`；任何数值配置不合法，直接关闭（fail closed）。没有任何环境变量、命令行参数、请求头或请求字段可以换成假的 transport；假的 transport 只存在于测试代码里。
2. **网页端**：`ClaudeProvider.live` 只有在 health 报告 `liveEnabled === true` 且 `status === 'ready'` 时为真。否则 `send()` 在任何网络调用之前抛出 `AI_DISABLED`。公开的 GitHub Pages 预览没有服务端，网页连 health 都不去问（只有 `127.0.0.1` / `localhost` 才问）。

界面如实显示：`Claude · AI not enabled`，发送按钮禁用；点状态可以看到说明（`Offline setup…`）。输入的文字是本地草稿，按 Enter 得到 “Not sent: AI is not enabled. Your draft stays here.”

## 3. 不可由网页决定的事

`model`、`tools`、`system`、`max_tokens`、`apiKey`、`messages`、`tool_choice`、`temperature`、`thinking` 等字段出现在请求里一律 `400 FIELD_NOT_ALLOWED`。模型由服务端配置决定，只接受 `claude-sonnet-` 开头的标识，**不会自动换成 Opus 或别的模型**。工具清单只来自服务端自己的白名单，并按步骤开放：Site Setup 只有只读工具；Conditions 没有 bed 工具；Beds 没有条件工具。模型返回的每个工具调用在服务端和网页端各校验一次。

## 4. 以后启用（需要你明确授权，本轮没有做）

1. 你说可以之后，我给出 `.env` 的确切路径（`<仓库根目录>/.env`），你从 `.env.example` 复制一份并 `chmod 600 .env`，自己把 key 粘进去保存。我不读它的内容，不在对话里显示。建议用新轮换的 key。此时开关仍是 false。
2. 你确认预算与测试范围之后，才在本机把 `AI_LIVE_ENABLED` 改为 `true`。第一件事是用**一次**最小的、已授权的请求核实 `ANTHROPIC_MODEL`（现在写的 `claude-sonnet-5-5` 是候选值，**没有在你的账户上验证过**；之前报告的 Opus 200 不能说明 Sonnet 可用）。记录实际的模型与用量，不记录 key。不可用就停下报告，不换模型。
3. 在另行商定的预算内做有界的真实端到端测试。上限的起始值（3 轮、1024 输出 token、30 秒、每会话 20 次、每进程 100 次）只是建议，不是花费授权。
4. 公开部署需要带认证与限流的服务端和学校的许可；静态 Pages 永远不放 key，也不放未认证的代理地址。

启用时要先决定的两件事（来自实现时查到的 API 说明，未经实测）：`AI_MAX_OUTPUT_TOKENS=1024` 对当前的 Sonnet 可能偏小，因为它的思考过程计入输出上限，回答可能在给出工具调用之前就以 `max_tokens` 结束；请求头 `anthropic-version` 的取值也没有在账户上试过。

## 5. 离线证据

- `tools/ai_backend/run_tests.py`：46 项，全部通过；每项测试装有网络守卫（除 `127.0.0.1` 以外的连接立即失败并计数）；记录 `externalNetworkAttempts: 0`、`vendorRequests: 0`。见 `qa/backend_tests.json`。
- `tools/phase02_2/run_tests.py`：X4 两项验证网页端闸门（静态页、服务端关闭、key 存在但开关为 false、配置不完整：都只读过 health，`requests === 0`）；X11 验证网页源码里没有 provider 地址、key、key 请求头和模型标识。见 `qa/unit_tests.json`。
- `tools/phase02_2/e2e.py`：全部旅程期间记录网络请求，只有 `127.0.0.1`，没有 POST，没有 `/turn`。见 `qa/e2e.json`。

`VendorTransport` 里处理 HTTP 错误与超时的代码**没有被执行过**（执行它意味着打开闸门发送）。只测了请求的构造、请求头的构造，以及闸门关闭时的拒绝。
