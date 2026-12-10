# Workspace tests · 23 / 23

Run 2026-11-29 14:28:12 · headless Chrome over CDP · site data 1.1.0 · 19.7 s · by gate {'W2': '5/5', 'W3': '2/2', 'W4': '1/1', 'W5': '2/2', 'W6': '3/3', 'W7': '3/3', 'W8': '4/4', 'W9': '3/3'} · console errors: 0

| Gate | Test | Result | ms |
|---|---|---|---|
| W2 | schemes on the real cells: Light 3 classes, Habitat (soil unknown) 6, Spatial 4; each closes on the framework; a new workspace keeps the Phase 02 rule unless told otherwise | pass | 1237 |
| W2 | class numbers are names: the same in every extent, after switching schemes and back, and across rule versions kept in the registry | pass | 632 |
| W2 | Habitat follows what is known: a stated moisture adds the axis (unknown elsewhere), removing it returns the earlier rule; a uniform demo adds no class | pass | 949 |
| W2 | previewRule answers without changing the rule, the numbers or the overlay | pass | 678 |
| W2 | k-means (study instrument): deterministic for a seed, stable across seeds, scale-free; adjusted Rand and patch counting are right on hand-made cases | pass | 174 |
| W3 | physical lawns: six lawns from seven framework pieces; the lawn cut by a section line is one lawn; names and ids are stable | pass | 6 |
| W3 | the working area is an explicit limit: it clips new shapes, says why when nothing is left, leaves existing beds alone, and can be lifted and undone | pass | 784 |
| W4 | free rectangle: the whole window when nothing is in the way; beside a left panel; proportions decide between gaps; roomier wins among near-equal scales | pass | 1 |
| W5 | bed modes: every mode has a way out, a mode that acts on a bed never exists without one, ordinary drawing ends in the new bed, an unknown event changes nothing | pass | 0 |
| W5 | commit policy: errors write nothing; an overlap always asks; a large loss asks (not for a brush); a small loss and a clean shape commit at once | pass | 0 |
| W6 | the reported case in the engine: a shape on a neighbouring lawn is a new bed of its own; added to another bed it is one bed in two parts; nothing is clipped by a selection | pass | 623 |
| W6 | no change, no commit: adding what is already there, adding off the lawn, cutting beside the bed and an unchanged outline are refused with a reason and leave no history | pass | 621 |
| W6 | a proposal is tied to what it was computed from: a changed bed, a removed bed or a new overlapping bed makes it stale; the eraser touches only the named bed | pass | 726 |
| W7 | field definitions: stable id, typed, validated; duplicates (any case), built-in names, a number without unit, a one-value category and "unknown" as a value are refused | pass | 1 |
| W7 | a value of a field needs a scope and evidence; elsewhere it stays null (never 0 or false); it changes no class until the user chooses the field; undo restores | pass | 1213 |
| W7 | a number field sorts cells only with stated limits; a yes / no field reads "no" as a value and missing as unknown; a later record wins where two overlap | pass | 1044 |
| W8 | provider: not configured without an endpoint and refuses to send; with an endpoint but no model it refuses; a failing server shows as error; no key is ever read | pass | 1 |
| W8 | tools by step: Conditions offers no bed tool and Beds no condition tool; every schema states its arguments; the context is small and holds no geometry, file or secret | pass | 619 |
| W8 | fixture (recorded calls, not a model): bed tools preview and write nothing; Apply is one undoable step; a used or stale proposal, an unknown tool, an unknown argument and a tool of another step are refused | pass | 751 |
| W8 | fixture: condition tools read, propose a field and a record, preview classes; Apply writes; a record proposed before the conditions changed is stale; a bad value is an error, not a guess | pass | 910 |
| W9 | design context: the 0.1.0 contract plus the named Phase 02.1 blocks; export, import, export is the same document; the earlier interface calls still answer | pass | 3086 |
| W9 | a design written by Phase 02 (site data 1.0, no Phase 02.1 block) opens: every bed and record as drawn, its own rule kept, nothing dropped, and said | pass | 1322 |
| W9 | browser storage: fields, records, the working area and the scheme come back; a design saved before schemes existed is upgraded only if its rule was never touched | pass | 3161 |
