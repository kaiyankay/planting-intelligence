# Phase 03.2 · 公开版本说明（Development Preview）

线上地址（与之前相同）：<https://kaiyankay.github.io/Generative-Planting-Dev/>
当前线上对应哪个提交：<https://kaiyankay.github.io/Generative-Planting-Dev/preview.json>
源码分支：`release/phase-03-2-public`（<https://github.com/kaiyankay/Generative-Planting-Dev/tree/release/phase-03-2-public>）

这是开发预览，不是正式发布：没有合并到 `main`，没有 tag。

## 1. 线上有什么

顶部流程 `01 Site Setup · 02 Spatial Design · 03 Intention & Mix · 04 Composition (planned)`。Phase 01、02 的功能和网址参数没有改动；03 接在 Spatial Design 后面，共用同一个场地画面、同一条 command bar、同一个 inspector。

| 入口 | 地址 |
|---|---|
| 工作区（从 Site Setup 开始）| `…/Generative-Planting-Dev/` |
| 直接到阶段 03 | `…/Generative-Planting-Dev/?step=mix` |
| 阶段 03 + 离线演示输入（标注为 test input，不是 AI）| `…/Generative-Planting-Dev/?step=mix&demo=fixtures` |
| 不读写浏览器本地存储 | 加 `&store=0` |

阶段 03 需要至少一个 bed。最快的办法：`02 Spatial Design` → `Beds` → 左栏 `Files` → `Load demo design`（三个示例 bed，标明是假设），再点 `03 Intention & Mix`。

**AI 没有启用。** 这是静态页面：没有服务端，没有 key，页面显示 “AI not enabled”，不向任何模型发送请求。输入框里的文字只是本地草稿。

## 2. 线上的知识范围

线上只有仓库里的**公开种子知识**（287 种植物、772 条记录）。本机开发时另外加载的两个知识层不在公开仓库里，所以：

- 检索、手工组 Mix、编辑、撤销、知识补充、导出导入、刷新恢复、过期重验都可用，结果基于公开种子。
- 一部分植物（例如 *Sesleria autumnalis*、*Hakonechloa macra*）线上查不到；按名字加入时它们会成为“临时条目”，其属性未知——这正是知识补充路径要处理的情况。
- 离线演示里，手写的完整 Mix proposal 只保留了不依赖本机知识层的那一份（列植 Katsura）；其余演示输入走离线原型 composer。
- 页面会尝试读取 `data/knowledge/private/…` 两个文件并得到 404，这是预期行为（可选层不存在就跳过）。

验收脚本在公开种子上的结果：24 步中 21 步通过；不同的 3 步都要用到本机知识层里的植物（清单 `qa/e2e_public_summary.json`）。

## 3. 没有放进公开版本的东西，以及原因

本机的工作分支（`feature/phase-03-1-mix-engine`、`feature/phase-03-2-mix-workspace`）**不公开、不推送**：它们的旧提交里有许可尚未明确的区域资料（Great Plant Picks、Grow Green Guide 等来源的结构化取值）。公开分支是从上一个已公开的提交（Phase 02.2）重新起的，只有新的提交，那些旧提交不是它的祖先。

除了历史，下面这些 Phase 03.1 加入的文件也**没有放进公开版本**，因为它们带有上述来源的短数值或句子，或者是用它们算出来的输出。这类“派生的短数值”能否公开，需要研究者按来源决定，目前还没有决定，所以先全部留在本机：

| 留在本机的内容 | 说明 |
|---|---|
| `tests/mix-engine-tests.js`、`.html` | Phase 03.1 的 89 项引擎测试：断言里写有带来源的具体数值 |
| `docs/phase-03-1/qa/` | 引擎测试记录、知识覆盖表、回归日志、21 张开发检验台截图 |
| `docs/phase-03-1/contract/*.example.json` | 四个合同示例（由完整数据生成）；**schema 文件是公开的** |
| `docs/phase-03-1/r1/R0_R1_COMPARISON.md`、`r1/data/` | R0 / R1 实际输出对比 |
| `docs/phase-03-1/r1/KNOWLEDGE_LOOP_RECORD.md` | 知识扩展路径的操作记录 |
| `docs/phase-03-1/r1/DATA_LICENSING.md`、`KNOWLEDGE_AUDIT.md`、`TEST_REPORT.md` | 文中引用了个别取值 |
| `tools/phase03_1/make_supplement.py` | 生成私有补充层的脚本，内含语句文本 |
| `tests/fixtures/mix-proposal-fixtures.json` 的大部分 | 公开版本里是这个文件的公开部分 |

因此公开仓库里其它文档指向这些文件的链接会打不开；`tools/phase03_1/run_tests.py` 在公开仓库里无法运行。功能代码（`src/`）和公开种子是完整的。

## 4. 这个版本是怎么做出来、怎么检查的

```bash
tools/phase03_2/make_public_branch.sh            # 只在本地建分支，不推送
python3 -I tools/phase03_2/public_release.py scan release/phase-03-2-public
python3 -I tools/phase03_2/public_release.py history <公开基线>..release/phase-03-2-public
tools/deploy_preview.sh release/phase-03-2-public   # 发布到 gh-pages（不强推，不动 main）
```

检查读取本机的私有知识层来确定要找什么，然后在公开分支相对公开基线新增或改动的每个文本文件、以及将被推送的每个历史对象里查找：私有记录的 id、私有层里的句子、紧挨来源名的数值、只在私有层里出现的植物旁边的数值；并核对公开种子里没有任何私有层记录、也没有此前未公开过的受限来源记录。新增的图片只接受 `docs/phase-03-2/review/`（从公开网站截取）。任何一项命中，分支即被删除。部署脚本另外拒绝 `.env`、形似 API key 的字符串和 `private-inputs/`。

## 5. 审核用截图

`docs/phase-03-2/review/`：Final visual implementation 之后重新截取的 12 张——定稿包的八个画面（文件名相同：`01_Intention` … `04_My_Palette`），两张编辑验证，两张 1024 × 768。由 `tools/phase03_2/review_shots.py` 在**线上公开页面**上真实点击后截取（公开种子数据，287 种植物）；逐张对照和遗留问题见 [FINAL_VISUAL.md](FINAL_VISUAL.md)，每张图的页面状态见 `review/shots.json`。之前两轮的旧界面截图已移除（仍在分支历史里）。

线上检查记录：`docs/phase-03-2/qa/live.json`（13 / 13）。
