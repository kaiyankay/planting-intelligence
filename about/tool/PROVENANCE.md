# tool/ · what is copied from the product

`forms.js` is an unchanged copy of `src/mixui/forms.js` at product commit `6cab752`
(tag `lock/round02b-product`, the accepted product behind `/preview/pi-final-implementation/`).

It is copied, not imported, so that the narrative folder can be served and published alone. The narrative uses:

- `glyph()` for every plant drawn on pages 01, 02, 03 and 05 (the Tool's six forms: Tree, Shrub, Grass, Groundcover, Perennial, Fern)
- `sceneModel()` and `section()` for the Original and Trial sections of the mix on page 04

To take a newer version of the product file:

```bash
sh narrative/tools/sync_tool.sh
```

The script copies the file and prints the difference in exported names. Nothing in the product is ever written.

## Narrative R3

`anatomy/iso-kit.mjs` is an unchanged copy of `kit/iso-kit.mjs` from https://github.com/wheresryan22/anatomy at commit
`1482e84` (MIT, licence beside it). `js/bed.js` uses its `extrude()` and `solidSvg()` for the bed plate and the accent
mass on pages 01, 02 and 05.

The copies of `src/plantgeo/` and `vendor/three/` that R2 added for page 02 were removed in R3: no page needs WebGL now.
Nothing in the product is written or changed by the narrative.

## Narrative, Independent Creative Direction

`anatomy/` and `js/bed.js` were removed: page 01 is drawn in plan and page 05 is the R2 axonometric, drawn by
`js/draw.js`. `forms.js` is unchanged and now draws the plants of pages 01, 02, 04 and 05 (`glyph()`, in plan with its
`top` argument) and the redrawn figures of page 03A.

Real vendor material for page 03A is not part of the repository: see `../img/local/README.md`.
