# AI Architecture · 一个上下文、一个命令条、一套提案

2026-11-29 · **离线阶段**：本文描述的协议已经实现并用手写 fixture 测试；没有一次真实的模型请求。它取代 [../phase-02-1/AI_INTEGRATION_HANDOFF.md](../phase-02-1/AI_INTEGRATION_HANDOFF.md) 里与本文不一致的部分（那里是“单次调用、不回传工具结果”，这里是有界的多轮）。配置与启用见 [API_SETUP.md](API_SETUP.md)。

```
画布 / Inspector ──┐
左侧手动工具 ───────┼──▶ 共享上下文 context.js ──▶ 命令条 aibar.js（草稿、状态、chip）
流程（步骤与权限）──┘                                   │
                                                        ▼ 仅在连接为 ready 时
        ClaudeProvider (provider.js) ──POST /api/ai/turn──▶ 本地服务端 tools/ai_backend ──✕──▶ 模型（本阶段不联系）
                    ▲                                              │
                    └────── AssistantSession (session.js) ◀────────┘ 工具调用
                                   │  读工具：浏览器用真实设计回答，进入下一轮（≤ 3 轮）
                                   ▼  写工具：合成一份提案 → 事务试运行 → 预览 → Apply / Discard / Refine
                        确定性引擎（workspace / beds / cells / overlay）──▶ 共享的设计数据（所有面板同时更新）
```

## 1. 模块

| 文件 | 职责 |
|---|---|
| `src/design/context.js` | 共享上下文：目标（步骤、范围、引用）、身份 `key`、版本、过期原因、步骤权限表、字段目录 |
| `src/design/suggest.js` | 引导问题、建议、手动路径的确定性注册表 |
| `src/design/aistate.js` | 命令条的状态表 |
| `src/design/aibar.js` | 命令条的界面 |
| `src/design/provider.js` | 网页端的 provider：读本地 health；未启用时在发送前拒绝；fixture 只能在本机 harness 里挂上 |
| `src/design/session.js` | 一轮对话：有界的读工具循环、提案、原子应用、过期与范围检查、会话记录 |
| `src/design/assistant.js` | 工具注册表与工具的执行（`AssistantTools`）。Phase 02.1 的 `AssistantProvider` 保留给它的测试，运行中的页面不再使用 |
| `src/design/workspace.js` | 新增 `transaction(label, fn, { commit })`：多步写入作为一步，或试运行后完全回滚 |
| `tools/ai_backend/` | 本地服务端：配置、闸门、白名单、请求校验、轮数与次数上限、唯一的 vendor transport（未启用时不可达）|

## 2. 一轮请求的协议（浏览器 ⇄ 本地服务端）

```
POST /api/ai/turn   第一轮  { sessionId, turnId, step, text, context }
                    之后    { sessionId, turnId, step, toolResults: [{ toolUseId, name, ok, content }] }
回答                { turnId, round, stop: "tool_use" | "end" | "refusal" | "max_tokens",
                      toolCalls: [{ id, name, arguments }], rejectedCalls: [{ name, code }], message, usage }
```

- `context` = 目标摘要（步骤、范围、引用、权限）+ 设计摘要（草坪、bed 的 id / 名称 / 面积 / revision、条件覆盖率、类的列表、各版本）。**不含**几何坐标、cell 列表、导入的文件、任何密钥。几何只在模型调用读工具时按需给出。
- 模型、工具清单、system 提示、输出上限都由服务端决定；浏览器不能传。
- 回答分三种：只有读工具 → 浏览器运行它们，把结果发回，进入下一轮；有写工具 → 这一轮结束，全部写调用合成一份提案；没有工具 → 一句文字回答。
- 上限：每轮对话最多 3 轮（浏览器与服务端各自执行）；一次回答最多 12 个工具调用；一份提案最多 8 个写操作；一个工具结果最多 60 000 字符（超过就回一个错误，请它缩小范围）。
- `refusal` 与 `max_tokens` 都不是可用的结果：如实显示为错误，什么都不提议，即使被截断的回答里带着工具调用。

## 3. 工具

| 步骤 | 可用 |
|---|---|
| 任何步骤（只读）| `getContext`、`queryAt`、`readLawn`（草坪轮廓、沿轴与横向范围、其上的 bed 与类）、`readBed`（bed 轮廓、revision、zones、闭合）、`readClassRegion`（某个类在草坪或 bed 内的轮廓）|
| Conditions | 另加 `readConditions`、`previewClassification`（只读）；`defineField`、`proposeConditionRecord`（写）|
| Beds | 另加 `validate`（只读）；`createBed`、`wholePiece`、`edgeBand`、`editBed`、`union`、`difference`、`erase`、`buffer`、`split`、`clip`、`merge`、`simplify`（写）|
| Site Setup | 只有只读工具 |

本阶段新增的三个读工具是为了让模型**不必猜坐标**：要沿着某个类画 bed，先读它的轮廓；要改 bed，先读它的几何与 revision。没有新增任何写工具。`commit` 不是工具：写入只发生在用户按 Apply 的时候。

## 4. 不会放松的规则

1. 模型只选工具和参数。坐标的裁切、重叠、面积、未知值的处理都由现有引擎计算。
2. 工具输入不可信：未知工具、别的步骤的工具、未知参数、缺必填项、越界的值（pH 19）、没有方法的 measurement，都是错误，不“就近修正”。服务端与浏览器各校验一次。
3. 预览不写入；Apply 是事务：全部或全无，一步撤销。
4. 设计或选择变了，提案作废，不改指向。超出所选范围要用户明确同意。
5. 选择是上下文，不是写入的许可。范围不明确的写操作不执行。
6. Zones 与面积永远是确定性计算，不经过模型。类不是适宜性，也不是植物组合；本阶段没有任何植物知识。
7. 加载、选择、导航、点建议、键入都不发送请求。没有自动循环在后台运行。

## 5. Fixture（只在测试 harness）

- 单元测试：`tests/workspace22-tests.js` 里的 `script()` 与 `tests/fixtures/assistant22-turns.json`。文件开头写明是手写的、不是模型输出。
- 界面演示：只有在 `127.0.0.1` 上以 `?harness=fixture` 打开时，`GP.design.ai.attachFixture(name, fn)` 才可用；此时命令条写 `Test fixture · not AI`，提案卡片带 `test fixture · not AI`，撤销记录以 `fixture proposal:` 开头。公开预览（非本机地址）上这个入口不存在。
- 生产界面里没有任何模拟的 AI 回答。

## 6. 启用之后要补的（本轮没有做）

真实模型的 system 提示与工具描述的调校；用 10–20 句真实描述做的记录（包括失败的）；用量与延迟；`AI_MAX_OUTPUT_TOKENS` 的取值；Refine 的多轮体验；对话历史在服务端的保留策略；公开部署所需的认证与限流。
