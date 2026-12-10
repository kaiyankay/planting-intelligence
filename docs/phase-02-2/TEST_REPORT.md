# Test Report · Phase 02.2（全部离线）

2026-11-29 · 分支 `feature/phase-02-2-claude-integration` · 运行环境：本机 macOS，无头 Chrome（CDP，ANGLE Metal），Python 3.13（`.venv`）与系统 Python 3.9（后端测试两者都跑过）

**本阶段没有任何真实的模型测试。** 下面每一项要么不涉及模型，要么用手写的、标明的 fixture。项目对任何语言模型的真实请求数为 0，消耗的 API token 为 0。

## 1. 结果一览

| 套件 | 命令 | 结果 | 记录 |
|---|---|---|---|
| Phase 02.2 单元 / 逻辑（真实 Main Mall 数据 1.1）| `tools/phase02_2/run_tests.py` | **20 / 20** | `qa/unit_tests.json` |
| 本地服务端 | `tools/ai_backend/run_tests.py` | **46 / 46**，外部网络尝试 0，vendor 请求 0 | `qa/backend_tests.json` |
| 真实输入的浏览器旅程（7 段）| `tools/phase02_2/e2e.py` | **68 / 68**，约 170 秒 | `qa/e2e.json`、`qa/e2e/*.png`（58 张）、`qa/recordings/*.webp`（6 段）|
| 服务端白名单与网页工具一致 | `tools/phase02_2/export_tool_schemas.py --check` | 一致 | – |
| Spatial Design output 示例 | `tools/phase02_2/make_contract_example.py` | 自检通过；3 bed、10 zone、302 fragment 全部闭合 | `contract/*.json` |
| 回归 · Phase 02.1 单元（文件未改）| `tools/phase02_1/run_tests.py` | **23 / 23** | `qa/regression/phase-02-1-unit_tests.json` |
| 回归 · Phase 02 数据与几何（文件未改）| `tools/phase02/run_design_tests.py` | **42 / 42** | `qa/regression/phase-02-design_tests.json` |
| 回归 · Phase 02 Python（数据 1.1 对 1.0）| `python -m unittest discover -s tools/phase02/tests` | **13 / 13** | `qa/regression/run-log.txt` |
| 回归 · Phase 01 Python | `python -m unittest discover -s tools/main_mall/tests` | **23 / 23** | 同上 |
| 回归 · Phase 01 浏览器测试 | `tools/main_mall/run_browser_tests.py` | **45 / 45** | `qa/regression/phase-01-site_tests.json` |
| 回归 · Phase 01 真实输入旅程（`?nav=sections`，数据 1.0）| `tools/main_mall/e2e.py` | **28 / 28** | `qa/regression/phase-01-e2e-nav-sections-data-1.0.json` |
| 已发布的预览（GitHub Pages，提交 `f76a4f2`）| `tools/phase02_2/check_live.py <url> f76a4f2` | **13 / 13** | `qa/live.json` |
| 演示设计的独立复核（Shapely）| `tools/phase02/verify_context.py` | 通过 | `qa/regression/run-log.txt` |

`tests/site-tests.js`、`tests/design-tests.js`、`tests/workspace21-tests.js` 与两个站点数据版本的文件没有任何改动（`git diff` 为空）。

## 2. 单元 / 逻辑测试（20 项）

| 门 | 验证的事 |
|---|---|
| X1 共享上下文（2）| 目标用稳定引用说明步骤、范围、点到的东西；Site Setup 没有写权限；身份不含版本；bed 被改、新记录、规则变化、bed 被删各自被识别为过期；试运行不改变版本 |
| X2 建议注册表（1）| 建议随目标变化；缺工具就不出现（拿掉记录工具 → 只剩 `I don't know`；拿掉类区域读取工具 → 没有 “Create a bed from this class”）；没有任何针对多个 bed 的建议；最多三条 |
| X3 命令条状态（1）| 键入、选择、导航、加载、点建议都到不了发送；离线时 `SEND / REFINE` 被拒绝 |
| X4 Provider 闸门（2）| 静态页不探测任何东西；本地服务端关闭、**key 存在但开关为 false**、配置不完整、`liveEnabled` 不是布尔真：都只读过 `GET api/ai/health`，`requests === 0`；会话在离线时拒绝发送且不留任何痕迹；网页不能传 `model / tools / system / max_tokens / apiKey`；fixture 在 harness 之外挂不上；公开预览的域名得不到服务端地址 |
| X5 提案会话（7，scripted，不是模型）| 读一轮再提案；**预览不写入**（状态、撤销栈、监听、本地保存都不变）；Apply 是一步撤销；**多操作原子**（两个 bed 一起应用、一起撤销，试运行不占用 id）；其中一个操作无效 → 整份不可应用、什么都没写；重叠、操作过多、无变化同样；**过期**（手改、新记录）与**选择改变**都丢弃而不改指向；用过的提案不能再用；**范围不符**需要明确同意；Site Setup 不写；别的步骤的工具、未知工具、多余参数、pH 19、没有方法的 measurement 都被拒绝；轮数上限、拒答、截断、传输失败各自以错误结束且什么都没变；Refine 用新提案替换旧的 |
| X6 读工具（1）| `readLawn / readBed / readClassRegion` 给出真实轮廓与面积（与草坪、bed、图例的面积一致），不写入，三个步骤都可用 |
| X7 事务（1）| 试运行与失败都精确恢复状态、计数、两个历史栈与分类；提交是一条撤销记录；事务期间监听与保存不触发；不允许嵌套 |
| X8 Spatial Design output（2）| 引用都能解析；zone 与 fragment 在每个 bed 上闭合；未知是 `null` 且证据为 `unknown`；全场与每个 bed 的未知项列出；没有任何关于植物或推荐的键；三种对象的摘要来自精确的 fragment；设计变化反映在 fingerprint；Phase 02 的导出与导入照常，设计文件 schema 仍是 0.1.0 |
| X9 Zones（1）| bed 被改、有了新记录、规则变化之后 zone 自动更新且闭合；条件均一的小 bed 只有一类；类的编号不随选择变化 |
| X10 白名单（1）| `tools/ai_backend/tool_schemas.json` 与网页的工具定义逐项相同；Site Setup 没有写工具；`commit` 不是工具 |
| X11 源码与网络（1）| 16 个网页源文件里没有 provider 地址、形如 key 的字符串、key 请求头、provider 版本头、模型标识；本测试页只向本服务器发了 GET |

## 3. 本地服务端（46 项）

每个测试类都装有网络守卫：对 `127.0.0.1` / `localhost` 以外任何主机的连接立即失败并计数。覆盖：无 `.env` 无 key 启动；**假 key + `AI_LIVE_ENABLED=false` 仍然 offline，`/turn` 返回 503 `AI_DISABLED`，假 key 不出现在 health、任何响应或日志里**；开关为 true 但没有 key → `misconfigured`；每一种校验错误（来源、类型、过大、坏 JSON、未知字段、网页自带 `model / tools`、坏步骤、文字过长）；步骤与工具白名单；用注入的假 transport 走有界循环、轮数与次数上限、被拒绝的工具调用、`refusal` 与 `max_tokens` 的传递；`VendorTransport.send` 在闸门关闭时不触网就拒绝；启动后 1 秒内没有任何后台活动；`/.env`、`/.env.local`、`/.git/config` 返回 404；`.env.example` 的开关为 false、key 为空；`.gitignore` 的规则；源码里没有形如 key 的字符串，`src/` 与 `index.html` 里没有 provider 地址。

记录：`ran 46, failures 0, errors 0, externalNetworkAttempts 0, vendorRequests 0`。

**没有执行的代码**：`VendorTransport` 发送之后的部分（HTTP 错误、超时、响应解析）。执行它需要打开闸门。

## 4. 浏览器旅程（68 步，真实鼠标 / 键盘）

指针位置由模型坐标换算后作为真实输入事件发送；除步骤里写明的几处（`<select>` 通过 DOM 设值、兼容入口 `setStep('overlay')`、离线闸门的直接调用、harness 之外挂 fixture 的拒绝），不向页面状态注入任何东西。

| 旅程 | 步数 | 内容 |
|---|---|---|
| 1 Workflow | 10 / 10 | 四个阶段，两个 `planned` 不可聚焦、点了无变化；Site Setup ⇄ Spatial Design；Conditions ⇄ Beds 任意顺序且位置 / 比例 / 视图不变；回到上次的模式；`?step=overlay` 与 `setStep('overlay')` 都打开 Beds + Zones；上一阶段的演示设计文件通过文件选择导入，bed 与 zone 都在；合同自检通过；界面上没有 Overlay 步骤 |
| 2 Conditions 上下文 | 11 / 11 | 点 Lawn 06 → Inspector 标题；土壤都是 unknown；点 Soil moisture 的 `+ Add` → 命令条出现步骤、`Lawn 06`、`Soil moisture`、一个问题、建议，光标在输入框，`requests 0`；点建议只填草稿，记录 0、撤销禁用；键入 `d p b e x w a c [` 不触发任何绘图；回车 → “Not sent…”，草稿还在；`Keep note` 进会话记录；换选另一块草坪 → 草稿仍标着 Lawn 06 并出现改指向的提示；`I don't know` → 引用消失、覆盖率仍为 0、记录 0；点范围 chip 的 × 清除选择 |
| 3 手动录入、撤销、zone 跟随 | 6 / 6 | 画一块 bed；Conditions 里 `+ Add` → `Enter by hand` → 左侧表单打开且光标在 Moisture；选 wet → Preview → Apply；Inspector 里 Moisture 变为已知、出现含 Wet 的类；回 Beds，这块 bed 的 zone 已经不同，没有任何“运行”步骤；撤销 → 回到 unknown 与原来的 zone；pH、质地、排水、深度始终 unknown |
| 4 Beds、zones、限制 | 13 / 13 | 相邻两块草坪各画一块 bed，选中第一块草坪并不裁切第二块；画笔；编辑角点、撤销、重做；绘制期间与画笔会话中相机不动；选中 bed → 1–3 行类、面积、覆盖；默认是干净几何；切到 Zones 相机不动；点一类 → 突出、chip `Class NN zone`，再点清除；取消选中 → 全部 bed 的合计并写明范围；zone 面积之和与 bed 面积相差 < 0.002 m²；均一处的小 bed 只有一类；选择与滚轮缩放前后类的编号与 key 相同；`Limit work here` → 锁 chip 与 `Lift` 在 1440、1024、760、390 四种宽度都可点；范围外绘制被拒绝并给出原因；Lift 后可以画 |
| 5 离线 AI 与静态页 | 6 / 6 | 每一步里 `data-live="false"`、`AI not enabled`、Send 禁用；状态说明写明不发送；harness 之外挂 fixture 抛 `FIXTURE_NOT_ALLOWED`；整个运行的 `ai.requests` 合计 0；**网络记录见 §5** |
| 6 Fixture 提案（**测试 harness，不是 AI**）| 13 / 13 | 以 `?harness=fixture` 打开，命令条写 `Test fixture · not AI`。读一轮 → 提案（画布上已有 / 提议 / 增加），未写入；Refine 替换提案；Apply 后面积按预览增长、撤销记录 +1；撤销精确恢复；Discard；提案等待时手改被拒绝并说明（一次只决定一件事）；撤销导致 bed 版本变化 → 提案作废；点别的草坪 → “the selection changed”；范围不符 → 没有普通的 Apply，只有 “Apply to that scope too”；两个操作的提案一起应用、一步撤销；第二个操作无效 → `data-ok="false"`，什么都没写；Conditions 的记录提案 → 应用 → 撤销 |
| 7 窗口尺寸 | 9 / 9 | 1440 × 900、1280 × 800、1024 × 768：各面板互不重叠，取景目标在空闲矩形内且不被遮挡，视图切换与 Fit 可点；760 × 900、390 × 844：抽屉默认关闭，开 Tools 则 Inspector 关，反之亦然，命令条、模式、Fit 始终可及 |

## 5. 零请求的证据

| 来源 | 记录 |
|---|---|
| 旅程全程的浏览器网络记录（CDP Network）| 573 个请求，主机只有 `127.0.0.1`；非 GET 0；含 `/turn` 的 0；WebSocket 0；`/api/` 下只有 `GET /api/ai/health` 13 次（每次加载一次，静态服务器上是 404，这是正确的：没有服务端）|
| 页面自己的计数 | 12 个非 harness 页面的 `GP.design.ai.state().requests` 合计 0。harness 页面里 fixture 函数被调用 16 次，那是页面内的函数调用，不是网络请求 |
| 评审 B 的独立测量 | 加载后在选择、点建议、输入、回车、点 Send、Keep note 的全过程中 0 个请求 |
| 服务端测试 | `externalNetworkAttempts 0`、`vendorRequests 0` |
| 源码 | X11 与服务端测试第 10 组：没有 key，网页里没有 provider 地址 |
| 网页 + 真实的本地服务端（离线，`env -i` 启动，仓库里没有 `.env`）| health 200：`status offline`、`liveEnabled false`、`keyPresent false`、`vendorRequests 0`；命令条 `AI not enabled`，说明是 “Offline setup: the local server is prepared and switched off (AI_LIVE_ENABLED=false)…”；Send 禁用；回车 → “Not sent…”，页面的 `requests` 仍为 0；从页面直接 POST `/api/ai/turn` 得到 `503 AI_DISABLED`。服务端日志只有三行：两次 health、一次被拒绝的 turn。截图 `qa/after/local-backend-offline-1440x900.png` |

开发过程中我没有读取任何 `.env`（仓库里不存在）、环境变量里的 key、shell 历史或之前的对话记录来找凭据。

## 6. 退役与改写的断言

| 断言 | 情况 |
|---|---|
| `tools/phase02_1/e2e.py`（46 步）| **不再适用，没有运行。** 它驱动的是被重组的界面：四步流程条、Overlay 步骤、底部选择条、Describe 框、右下角图例框。它覆盖的行为在本轮的旅程里重新走了：选择与取景（1、7）、条件录入（3）、绘制 / 编辑 / 撤销 / 限制（4）、文件导入（1）。**没有重走的**：分类方案与规则的撤销 / 重做的界面操作、自定义字段、CSV / GeoJSON 导入、Demo scenario 开关、Add / Cut / Split / Erase、重叠时的选择条。这些功能的代码没有改动（表单与引擎原样保留），对应的引擎行为仍由 02.1 的 23 项与 02 的 42 项覆盖，但**界面层面本轮没有自动化验证** |
| `tools/phase02_1/check_live.py`、`make_demo.py` | 没有运行；`check_live.py` 里对旧元素的检查不适用。预览的核对见 HANDOFF 末尾 |
| Phase 01 旅程在默认界面上 | **24 / 28**（上一版是 25 / 28）。失败的四步都因为底部选择条不在默认界面里了：第 4、5 步读取选择条上的面积文字（本轮把它并入了命令条的 chip 与 Inspector），第 7、19 步点击 S3 / S4 条（上一版起就不在默认界面）。这四步验证的行为（单击选草坪、Shift 加选、分析范围是显示遮罩）在 `?nav=sections` 下 28 / 28 通过，选择本身在本轮旅程 2、4 里用新界面重走。Phase 01 的断言一条没改 |
| `tools/phase02/e2e.py`、`shots.py` | 上一版已退役，未变 |
| `tests/workspace21-tests.js` W8 第一项 | 仍然通过：它测的 `AssistantProvider`（“AI not connected · API pending”）作为 02.1 的适配器原样保留，运行中的页面不再使用它 |

## 7. 开发中发现并修掉的问题

| 问题 | 怎么发现的 | 处理 |
|---|---|---|
| 命令条里第一次点击被吞（焦点进入时重建了指针下的节点）| 旅程测试（8 步失败）| 指针按下期间不重建、不移动，点击之后再展开 |
| 画笔会话的两笔之间相机重新取景 | 旅程 4.3 | 面板自己变化尺寸时，只有当它**盖住**了自动取景的目标才重新取景；工具待命、有草图或待决定时一律不动 |
| 提示行在没有动作时印出 “null” | 评审 B（上一版遗留）| 已修 |
| 键盘到不了命令条的建议 | 评审 B | 已修 |
| Inspector 里 Texture 标签与值重叠 | 评审 A | 已修 |
| 试运行后 `_snap` 不相等 | 单元测试 | 测试的问题：类编号登记表在首次分类时才建立；测试改为先分类再取快照 |

## 8. 没有覆盖的

- 真实模型的任何行为；`VendorTransport` 发送后的代码路径。
- 网页接真实的 `tools/ai_backend/server.py`：做了一次单独的核对（不是完整旅程），见 §5 最后一行。假 key + 开关 false 的界面表现只由单元测试用替身验证；没有往任何 `.env` 里写过 key，哪怕是假的。
- 下载（`Export design`、`Spatial Design output`）的点击；合同只通过接口读取并自检。
- §6 里列出的没有重走的界面操作。
- 屏幕阅读器、触屏、Safari / Firefox、真实手机。
- 修正评审 B 的发现之后没有让 B 再完整复测一遍；只重跑了单元测试、旅程与检测器。
