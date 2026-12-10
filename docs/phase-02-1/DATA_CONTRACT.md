# Data Contract · Phase 02.1 增补

2026-11-29 · 本文件只写**新增与变化**。Phase 02 的合同（[../phase-02/DATA_CONTRACT.md](../phase-02/DATA_CONTRACT.md)）全部继续有效：`getCells / getClassLegend / getBeds / getBedOverlay / getOverlaySummary / queryAt / getDesignContext / tools.run`，字段、单位、坐标系、cell id、bed id、容差都没有变。

## 1. 版本

| 项 | 值 | 说明 |
|---|---|---|
| `schema` | `generative-planting/design-context` | 不变 |
| `schemaVersion` | `0.1.0` | **不变**。Phase 02.1 只增加块，不改已有字段的含义，所以 0.1.0 的读取方照旧可读 |
| `extensions` | `[{ id: "phase-02.1", version: "1.0.0", adds: ["classification", "customFields", "workingArea", "lawns"] }]` | 新。没有这一块的文件就是 Phase 02 写的文件，照常导入 |
| `apiVersion` | `0.2.0` | 浏览器接口 `GP.design.apiVersion`（增加了方法，没有删改） |

## 2. 设计文件里新增的块

```jsonc
{
  "extensions": [{ "id": "phase-02.1", "version": "1.0.0", "adds": ["classification", "customFields", "workingArea", "lawns"] }],

  // 分类方案：说明 rule 的轴是怎么来的。类的身份仍然是 rule.version + classKey
  "classification": { "scheme": "habitat", "schemeLabel": "Habitat", "schemes": { "light": "...", "habitat": "...", "spatial": "...", "phase02": "...", "custom": "..." } },

  // 用户定义的条件字段（只有定义，没有值；值在 scenario.records 里）
  "customFields": [{
    "fieldId": "fld.winter_waterlogging",   // 稳定 id：fld. + 名称的小写蛇形；定义后不变
    "label": "Winter waterlogging",
    "type": "category",                     // number | category | boolean | text
    "unit": null,                           // number 必填（无量纲写 "index"）
    "values": ["none", "occasional", "frequent"],   // category：有序；boolean 固定为 ["no", "yes"]
    "min": null, "max": null,               // number 的允许范围（可选）
    "description": "standing water after rain", "temporalContext": "winter", "source": null,
    "status": "user_defined",
    "classify": false,                      // 是否进入 Habitat 方案的规则。默认否；由用户打开
    "breaks": null,                         // number 用来分组的界限；classify 为真时必须有
    "createdAt": "…", "revision": 1, "seq": 1
  }],

  // 工作范围：用户主动设的限制。没有设时 locked 为 false
  "workingArea": { "locked": true, "ids": ["cp.mm.04", "cp.mm.05"], "setAt": "…", "areaM2": 687.031 },

  // 物理草坪：一块草坪 = 站点模型的一个 lawn parcel，可能含多个 framework piece
  "lawns": [{ "lawnId": "lawn.mm.03", "name": "Lawn 03", "ids": ["cp.mm.03a", "cp.mm.03b"], "areaM2": 531.217, "sectionIds": ["section.3", "section.4"] }]
}
```

已有块里的增量：

| 位置 | 新增 | 说明 |
|---|---|---|
| `scenario.records[].values` | 键 `custom.<fieldId>` | 与土壤键并列。值按字段类型校验；一条记录仍然必须有范围（`extent.ids` 或 `geometry`）和 `evidence`（kind、date，measurement 还要 method） |
| `cells[]`（有自定义字段时） | `custom: { <fieldId>: 值 或 null }`、`customEvidence: { <fieldId>: "user_defined:<recordId>" 或 "unknown" }` | 没有记录覆盖的 cell 是 `null`，**不是** 0、false 或第一个类别 |
| `rule.axes[]` | `field` 可以是 `underCrown`、`proximity.path`、`proximity.treeCrown`、`proximity.fixed`、`soilCharacteristics.drainage`、`soilCharacteristics.compaction`、`custom.<fieldId>` | Phase 02 的四个轴（`sunExposure`、`soilMoisture`、`soilPH`、`slope`）不变 |
| `classLegend` | `scheme`、`schemeLabel`；`axes[].custom` | |
| `coverage` | `custom: { <fieldId>: { label, knownAreaM2, unknownAreaM2, knownFraction } }` | 只在有自定义字段时出现 |
| proposal（`tools.run` 的返回） | `inputAreaM2`、`lossShare`、`noChange`、`deltaM2`、`lockedOut`、`basis` | 见 §4 |

## 3. 分类方案

| `scheme` | 轴 | 何时变化 |
|---|---|---|
| `phase02` | `sunExposure` [6] | 不变。`new DesignWorkspace(site)` 不带参数时的默认值，为了让 Phase 02 的调用方与测试读到与以前相同的结果 |
| `light` | `sunExposure` [3, 6] | 不变 |
| `habitat` | `sunExposure` [3, 6]、`underCrown`，再加上当前情景里**至少有一个已知值**的 `soilMoisture`、`soilPH` [6, 7]、`soilCharacteristics.drainage`，再加上 `classify: true` 的自定义字段 | 条件记录或字段变化时重新解析；轴变了就是新的 `rule.version` |
| `spatial` | `proximity.path` [1]、`underCrown` | 不变 |
| `custom` | 用户在 Advanced 里选的轴与界限 | 用户改动时 |

网页新建设计时用 `habitat`（`new DesignWorkspace(site, { scheme: 'habitat' })`）。类号登记表仍按 `ruleKey | scenarioId` 保存：同一规则、同一情景下类号不变；回到以前的规则，得到以前的类号。

`ws.previewRule(schemeOrRule, extent)` 返回某个方案或手写规则在某个范围内会得到的类与面积，不改变当前规则、类号或 overlay。

## 4. Bed proposal 的新字段与新的拒绝

| 字段 | 含义 |
|---|---|
| `inputAreaM2` | 画的图形（裁切前）的面积 |
| `lossShare` | 被 framework 或工作范围裁掉的比例 = `cutOffByFramework.areaM2 / inputAreaM2` |
| `lockedOut` | `{ areaM2, workAreaIds }`：被裁掉的部分里，本来在草坪上、只是在工作范围之外的面积 |
| `deltaM2` | 对已有 bed 的操作：面积变化 |
| `noChange` | 操作不会改变目标 bed |
| `basis` | `{ beds: { <bedId>: revision }, workArea }`：这个 proposal 依据的版本 |

| 错误码 | 何时 |
|---|---|
| `NOTHING_ADDED` | `union`：图形裁切后没有给 bed 增加任何面积（在铺装上、在工作范围外，或本来就在 bed 里） |
| `NOTHING_CUT` | `difference`：图形没有碰到 bed |
| `NO_CHANGE` | `editBed` / `clip`：结果与原来相同 |
| `OUTSIDE_WORK_AREA` | 图形在草坪上，但在工作范围之外 |
| `STALE_PROPOSAL` | `commit` 时发现：目标或相关 bed 的 revision 变了、bed 不存在了，或预览之后新画的 bed 与它重叠 |

带错误的 proposal 不能 `commit`，不产生撤销记录。裁切范围的规则：不传 `extentIds` 时，新图形裁到工作范围（如果设了），否则裁到整个 framework。**选择（selection）从不参与裁切**；这是 Phase 02 那个问题的根因，见 TEST_REPORT §2。

## 5. 新的接口

浏览器里 `window.GP.design`（`apiVersion 0.2.0`），以及不经过界面的 `DesignWorkspace`：

```js
const ws = new DesignWorkspace(site, { scheme: 'habitat' });

ws.lawns;                              // 物理草坪：[{ lawnId, name, ids, areaM2, sectionIds }]
ws.lawnIds(['cp.mm.03a']);             // -> ['cp.mm.03a', 'cp.mm.03b']
ws.setWorkArea(['cp.mm.04']);          // 设限制（可撤销）；ws.setWorkArea(null) 解除
ws.scopeStats(ids);                    // { areaM2, bedsAreaM2, bedCount, withoutBedM2 }：全场 / 工作范围 / 选择 三种口径用同一个函数

ws.setScheme('light' | 'habitat' | 'spatial' | 'phase02');
ws.previewRule('spatial', ['cp.mm.04']);

ws.previewField(def); ws.defineField(def); ws.updateField(id, { classify, breaks, description }); ws.removeField(id, { withRecords });
ws.applyRecord({ values: { 'custom.fld.winter_waterlogging': 'frequent' }, evidence: { kind: 'observation', date: '2026-11-20' }, extentIds: ['cp.mm.04'] });

GP.design.assistant.status();          // { state: 'notConfigured', label: 'AI not connected · API pending', … }
GP.design.assistant.context();         // 给模型的摘要（见 AI_INTEGRATION_HANDOFF）
GP.design.assistant.tools('beds');     // 该步骤开放的工具与 schema
GP.design.assistant.run(name, args, { step });   // -> proposal，不写入
GP.design.assistant.apply(proposalId); // 用户的 Apply；一步可撤销
GP.design.camera.report();             // QA：目标的屏幕范围、空闲矩形、被哪些面板盖住
GP.design.machine;                     // 转移表、相机规则、提交策略（与文档同源）
```

## 6. 兼容与迁移

| 来源 | 结果 |
|---|---|
| Phase 02 导出的设计文件（无 `extensions`） | 全部 bed、记录、点样原样保留；规则保留文件里的那一条（如果它正是 Phase 02 的默认规则，方案记为 `phase02`，否则 `custom`），**不会**被悄悄换成新的默认；cell、类、overlay 重算。站点数据 1.0 上画的文件照 Phase 02 的规则迁移到 1.1 并提示 |
| 浏览器里 Phase 02 保存的设计 | bed 与记录保留。保存的规则如果是**没动过的** Phase 02 默认规则，升级为 Habitat 并在提示条里说明；用户改过的规则保持不变（`custom`） |
| 02.1 文件含某条记录用了文件里没有定义的字段 | 整份拒绝（`INCOMPATIBLE`），什么都不写 |
| 撤销导入 / 撤销重置 | 连同分类方案一起回到之前（Phase 02 里规则不在撤销范围内；对这两个整体替换的操作现在包含） |

不兼容时的行为不变：先全部检查，有任何错误就整份不导入，并列出原因。

## 7. 对 Phase 03 / 04 的提醒

- 自定义字段的**值**在 cell 的 `custom` 里，**证据**在 `customEvidence` 和对应的 record 里。`type: "text"` 的字段不参与分类，是留给知识层读的原文。
- 不要用类号去对应某种 planting mix：类号是别名。用 `classKey`，或者直接用 cell / fragment 的条件值。
- `workingArea` 是设计师此刻的工作限制，不是场地属性；后续阶段不应把它当作“只有这些草坪可用”。
- 分类不是适宜性。Habitat 在土壤未知时只是光照 × 树冠。
