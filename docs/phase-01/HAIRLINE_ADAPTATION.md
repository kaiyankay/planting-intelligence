# Hairline → Main Mall
v1.1 · 2026-11-28

Read upstream [hairline-create](https://github.com/lucasmarkes/hairline/blob/main/skills/hairline-create/SKILL.md), [hairline-adopt](https://github.com/lucasmarkes/hairline/blob/main/skills/hairline-adopt/SKILL.md), [rules](https://github.com/lucasmarkes/hairline/blob/main/skills/hairline-create/rules.md) and [MIT license](https://github.com/lucasmarkes/hairline/blob/main/LICENSE). Record upstream commit. Use as a drawing and QA method; Hairline's fixed isometric figures, Terrain pillars, and SVG reconstruction are not GIS or terrain import. Do not replace measured geometry.

| Rule | Adaptation | Actual QA |
|---|---|---|
| 01 hit | Stable world geometry / IDs; correct picking in expanded layers | Hold pointer at edge; no flicker, same ID after camera change |
| 02 order | Optional relevant layer transition only | Interrupt, reset, disable |
| 03 reach | Fit whole site and expansion extremes | Narrow screen, maximum expansion, reset |
| 04 accent | Silhouette hierarchy, restrained selection | Selected vs neutral screenshot |
| 05 rest | Rest pose is the architectural drawing | No animation required |
| 06 honesty | Depth occlusion, opaque white volumes, honest contours | Rotate 90°, inspect occlusion and z-fighting |
| 07 cost | Demand rendering, idle sleep, LOD | Observe idle and interaction performance |
| 08 clock | Direct continuous orbit, short discrete transitions | Rapid switching, reduced motion |
| 09 radius | Fewer meaningful feature edges; retain real corners | Inspect buildings and terrain at close scale |
| 10 quiet | Canvas-first, contextual inspector | Keep useful north arrow, scale and analysis legend |

Use real representative site subset for visual A/B: orthographic Three.js with depth-tested edges vs vector/hybrid projection. White architectural massing, thin gray ink, faint lawn and tree canopy; no plastic spheres, heavy plinth, full mesh wireframe or imaginary meadow. Keep true geometry and shared IDs across Plan/Axo/Section. Plant rendering draws inspiration from Pollinator Pathmaker, without copying its assets. Future plants are not generated in this phase.

If an independent Hairline figure is genuinely useful, follow its native build/validate/look and screenshot review; keep its kernel/bench unchanged. Do not impose its fixed frame, rounding, monochrome and line-count restrictions on the geographic model. Native validator success is not model acceptance.

Required evidence: full and detail Axo, rotated Axo, Plan, actual Section, single/overlay environmental layers, unknown state, selection and responsive view; at least one before/after visual correction. Record adopted/modified/rejected rules and why in implementation handoff. The user's approved screenshots remain in the local v1.1 package, not the public repository.
