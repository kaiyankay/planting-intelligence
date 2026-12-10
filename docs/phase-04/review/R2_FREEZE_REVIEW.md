# Phase 04 · R2 冻结 · 审核材料（2026-12-01）

Tag `phase-04-composition-stable-r2` · 分支 `release/phase-04-engine-public` · 线上 <https://kaiyankay.github.io/Generative-Planting-Dev/>（部署的提交见 [preview.json](https://kaiyankay.github.io/Generative-Planting-Dev/preview.json)：`728c435`）。说明见 [../README.md §0](../README.md)。

## 测试结果

| 测试 | 结果 | 记录 |
|---|---|---|
| 引擎与 Project 层（`tools/phase04/run_tests.py`） | 47 / 47（新增 3 项，均在 T 组） | [../qa/placement_tests.json](../qa/placement_tests.json) |
| 页面验收，本机（`tools/phase04/e2e.py`，真实鼠标与键盘） | 26 / 26 | [../qa/composition_e2e.json](../qa/composition_e2e.json) |
| 页面验收，线上（同样步骤跑 GitHub Pages） | 26 / 26 | [../qa/composition_e2e_live.json](../qa/composition_e2e_live.json) |
| 线上检查（`tools/phase02_2/check_live.py`） | 13 / 13 | [../qa/live.json](../qa/live.json) |
| Phase 01–03 全阶段回归（本机，含私有知识层） | 全部通过；公开种子两套与历次相同（58 / 98、25 / 28：B01、B02、E02fix 需要本机知识层） | [../qa/regression_summary.json](../qa/regression_summary.json) |
| 公开发布安全扫描（新增文件与新提交的全部 blob） | clean | 同上 |

没有调用任何模型，没有启用 API；`main` 未改动。

## 三项的证据在哪里

1. **Trial 与正式设计分开**：`placement_tests.json` 里 T 组第 3、4 项的 `evidence`（Main Mall bed.003：正式 fill 85 株，Trial row 穿过它；试配前后正式结果与 Schedule 合计逐字相同；确认后恰好是 Trial 报告的那几株让位）。页面上：`composition_e2e*.json` 旅程 2 第 02 步的 `committedUnchangedByTrial`、`cancelLeavesDesign`、`trialImpact`、`checkedApart`。
2. **Area fill 的结束方式**：T 组第 5 项的 `evidence`（bed.003 容量终止，无标记；bed.002 因环境提前终止且明显填充不足；Continue 后比例偏离；另有 SYNTHETIC 对照）。
3. **一步 Re-check**：`composition_e2e*.json` 旅程 2 第 08 步；README §0.3、§4、§6 的说法已统一。

## 图片

公开分支的检查不接受它读不了的图片，所以截图不入库（与此前各轮相同）。线上验收的 43 张截图在本机 `ARCH540/Phase04_Final_Composition_Handoff/review_r2_freeze_live/`。平面与剖面的可读版本：[Composition_plan.svg](Composition_plan.svg)、[Composition_section.svg](Composition_section.svg)。
