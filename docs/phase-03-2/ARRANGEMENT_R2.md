# Phase 03 · Arrangement（R2）

2026-11-30 · 任务包 `Phase03_Arrangement_Phase04_MainMall_R2`（以其 HTML 与 IMPLEMENTATION.md 为准）。界面沿用已确认的 Phase 03，只做 Arrangement 这一处增量。

## 做了什么

| | |
|---|---|
| Arrangement 是 Mix 的属性 | 直接用已有的 `placementRules.pattern`：Area fill · Pattern fill · Linear planting。`custom` / `unknown` 原样保留、标为不可配置，不会被默认成 area fill |
| 由 Intention 决定 | 每个示例的 arrangement 来自它那句话：草甸、林下、地被三个示例**全部是 Area fill**；“均匀重复的节奏”是点阵；“沿路缘的一条线”是列植。没有为了展示能力而给某个示例换 arrangement。给模型的提示词与工具说明写明：三种是能力，不是每次回答要凑齐的三类 |
| 没有前置步骤 | 不增加“先选 Arrangement”的问卷。手工组的 Mix 默认 Area fill，在 Customize 里按需改 |
| Customize › Composition | Arrangement 选择器（三个按钮）。改动走原有的 预览 → Apply / Discard → Undo；成员 id、配比及其依据不变（配比不被重新解释成株数）。未加入 Palette 的 proposal 不能改（原有规则） |
| 三种图不同 | 同一个渲染器（`src/mixui/forms.js`）：Area = 连续群落 + 面状分布；Pattern = 均匀节拍 + 规则点阵；Linear = **沿线立面** + **带中心线的平面**。成员次序用 Mix 自己的 `memberOrder`；尺寸用知识里有的高度，没有的按形态典型值并标注 |
| 规则就绪 ≠ 几何就绪 | row / points 不需要场地几何就能定义、保存。检查清单只列 Mix 自身缺的东西（间距、多成员的次序），线 / 点写明“在 Composition 里提供”。Phase 03 不伪造 `geometryRef` |
| Discover / My Palette | 卡片上显示 arrangement。row / points 的卡片不显示面积适配，只写 “Fit checked at placement”；Site fit 页签标明 bed 条件仅为背景 |
| My Palette › Next | 只列出**当前 Palette 实际用到**的操作（全是 Area fill 就只写 Area fill）。Composition 工作区尚未建，标注如实 |
| 合同 | Mix Palette `0.3.0`，只增不改，见 [MIX_CONTRACT.md](../phase-03-1/MIX_CONTRACT.md) 顶部 |

小问题复核：Intention 的 bed 可见且不覆盖 Phase 02 的相机（A02 / A03）；Discover 加了一行 arrangement 后在 1440×900、1280×800、1024×768 仍一屏放下，命令栏不遮挡按钮（重新调了图的高度）；Target place 与 Plant fit 分开；My Palette 可滚动（R04）。

## 发布与检查点

- 线上：<https://kaiyankay.github.io/Generative-Planting-Dev/>（`preview.json` 指向公开分支 `release/phase-03-2-public` 的代码提交 `ff7345e`；线上检查 13 / 13，`qa/live.json`）。
- 截图：`docs/phase-03-2/review/`，17 张，全部由 `tools/phase03_2/review_shots.py` 在**线上公开页面**上真实点击后截取（公开种子数据）。原有 12 张按新状态重截；新增 `09_Discover_Pattern`、`10_Customize_Pattern`、`11_Customize_Linear`、`12_Arrangement_Preview`、`13_My_Palette_Arrangements`。
- 检查点：tag `phase-03-arrangement-stable`（公开分支）。之前的 `phase-03-offline-stable` 原样保留，没有移动。
- 未合并到 `main`；API 未启用；公开检查（树与历史）均为 clean。

## 数据说明

- 两个新示例只用公开种子里**有尺寸记录**的植物：*Achillea millefolium* + *Gaillardia aristata*（点阵），*Cornus sericea*（列植）。它们与其它示例一样标注 “Example · hand-authored, not AI”。
- 示例里的 `memberOrder` 记为“提出的、未确认”，Mix 显示 Sizes provisional，确认后才是用户的选择。示例不带网格间距：缺的值保持 `null`。
- 草图是概念图：真实几何、间距、株数只在配置（Phase 04）之后存在。

## 测试

- 引擎 `R2-ARR` 9 项（本机，`tools/phase03_1/run_tests.py`）：三种切换与撤销、规则 / 几何分离、读取器带 assignment 几何、多成员次序、点阵网格、custom / unknown 保留、0.3.0 往返与 0.2.0 旧文件、跨 scope、proposal 里的次序与网格、序列的确定性。
- 页面验收旅程 7（`tools/phase03_2/e2e.py`，`R01`–`R04`），在公开种子上同样运行。
- 全部回归结果见 `qa/regression_summary.json`。

## 未解决 / 待确认

1. 点阵示例的两种植物颜色接近（都是记录里的花色映射），在点阵图里区分度偏低。
2. 多成员的 `explicit` 次序目前只能通过工具 / 文件设置，界面只提供“按份额均匀穿插”的初步提议；是否需要一个编辑重复单元的控件，等 Phase 04 界面定稿时一起定。
3. 点阵的网格间距在界面上只有“Propose”一条路（P-G1），没有数值输入框（任务包：Phase 04 不新增默认密度控件；Phase 03 这里也先不加）。
4. Live AI 的验证仍留到最终集成（`docs/FINAL_INTEGRATION_TODO.md`）。
