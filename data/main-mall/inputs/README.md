# Input drawings of the Main Mall

Two files of the kind a designer brings to 01 Site Setup, written from the site data of this project by `tools/r3_2/make_site_inputs.py`.
They describe the same ground (City of Vancouver LiDAR 2022, data/main-mall/terrain.bin) and are read by Site Assembly (`src/site/assembly.js`).

- `main-mall-contours.dxf`: contours at 0.25 m, layers C-TOPO-MAJR / C-TOPO-MINR, building outlines on A-BLDG-OTLN, a frame on X-FRAME. UTM 10N metres (EPSG:26910).
- `main-mall-mesh.obj`: triangle mesh on a 3 m lattice. Local site frame, millimetres, Z up.
