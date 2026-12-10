# Third-party code in the Plant Geometry Renderer

The plant habits, the geometry builder, the shaders and the lab are this project's own work. Two pieces of method were
adapted from open-source projects. No model, texture, image or other asset of any third party is included.

## EZ-Tree

- Source: https://github.com/dgreenheck/ez-tree (commit dcf309bd), `src/lib/tree.js`
- Used in: `woody.js` (the growth of the branch skeleton: sections, gnarliness, twist, growth force, placement of child
  branches and of leaf positions). Ported and rewritten; its meshing, leaves, textures, materials and wind are not used.
- Licence: MIT

```
MIT License

Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## threejs-worldgen

- Source: https://github.com/askalice/threejs-worldgen (commit a179054f), `packages/trees/src/tube-mesh.ts` (addStrip)
  and `packages/trees/src/special.ts` (arch)
- Used in: `build.js` (the arching curve of a blade or stem, and the way a strip is laid along a curve).
- Licence: Apache License, Version 2.0 — https://www.apache.org/licenses/LICENSE-2.0
- Changes: rewritten in plain JavaScript for this renderer; the strip carries a creased midrib, a width profile, ink
  outlines and per-vertex roles, none of which are in the original; nothing else of the package is used.

## Read for method only (no code taken)

- yomotsu/vegetation (MIT): texture cards on crossed planes; not the route taken here.
- DavinciDreams/procedural-plant-lab: no licence file; nothing was copied.
- linegel/threejs-complete-set-of-skill, `skills/threejs-procedural-vegetation` (ISC): its working rules were followed
  (one geometry per kind drawn by instancing, detail by size on screen, a budget on what is submitted, culling before
  submission, checking the result by eye); its WebGPU/TSL code was not used, since the product runs on WebGLRenderer.
- Pollinator Pathmaker (pollinator.art): looked at as a reference for how a planting reads; no asset or code was taken.
