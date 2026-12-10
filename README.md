# Planting Intelligence

A knowledge-driven planting design workbench for a real site, UBC Main Mall (Vancouver). One project goes from the
existing site through spatial planning, planting strategy and planting layout to a design review, with every plant placed
by an engine on real geometry and every choice traceable to its records. UBC MLA · ARCH 540.

| | Address |
|---|---|
| **Planting Intelligence** · the Tool: start your own design | <https://kaiyankay.github.io/planting-intelligence/> |
| **Planting Intelligence · UBC Main Mall Example**: the finished design, open to explore and edit | <https://kaiyankay.github.io/planting-intelligence/example/> |
| **Planting Intelligence · Presentation**: the talk that comes before the Demo, seven boards (source in `presentation/`) | <https://kaiyankay.github.io/planting-intelligence/presentation/> |

The Tool and the Example are the same application and the same code, and both open at the Intro. In the Example, the **Main Mall**
card opens the finished design at 05 Design Review; in the Tool it starts a new project.

## What is in the Tool

Intro → **01 Site Setup** → **02 Spatial Planning** → **03 Planting Strategy** → **04 Planting Layout** → **05 Design Review**.

- 01 · the real site model: buildings, paths, existing trees, terrain, environmental layers; site presets and site import.
- 02 · conditions, designer-drawn or imported beds, zones (conditions × beds), a global and a per-bed design priority.
- 03 · Database, Intention, Discover, Customize and My Palette: plant knowledge with sources, design intentions, rule-built
  candidates per planting system, species-level editing, reusable mixes.
- 04 · Planting Composition: mixes placed on the beds by the placement engine (area, pattern, row), trial / apply / undo,
  local versions, trims and recorded gaps.
- 05 · Overview / Design Review: plan and axonometric drawings through the year, plant inspector, exports.

Projects are kept in the visitor's own browser (localStorage). Nothing is uploaded.

## The UBC Main Mall Example

The Example opens the final Main Mall design at 05 Design Review. Every stage can be visited and edited.

- Source: checkpoint `cf_final_main_mall` (sha1 `1caaebb8…`), written by the product at the end of the Phase 04 continuity
  round, stored as `data/examples/ubc-main-mall/project.json` without any change. See that folder's README.
- Content, checked against the file: 11 planting beds (Floral Satoyama-inspired drift geometry), 1,116.6 m², 4,781 plants,
  25 species, 35 placements, 21 mixes, 8 design intentions.
- The finished design is read from that file on every opening; the browser keeps only the visitor's changes, in the
  Example's own space (`gp.space.mainmall::…`). All sites on kaiyankay.github.io share one small browser storage (about
  5.2 million characters in Chrome; the design alone is 3.8 million), so nothing large is copied into it. If even the
  changes do not fit, they last for the open tab and the page says so.
- The Tool keeps its project under its own prefix (`pi::…`), so it never reads what the development previews saved on the
  same domain, and never reads or writes the Example.
- **Project ▾ → Reset Example** discards the visitor's changes to the Example and opens the original design again.
- Two plants of the design (Eutrochium purpureum, Verbena bonariensis) come from a provisional knowledge layer that is loaded
  for the Example only (`data/examples/ubc-main-mall/knowledge/`).

## Live AI

The published site is static (GitHub Pages). It has no server, no key and no model: it says "AI offline" where a request
would be sent, and every manual and rule-based function works. Model proposals already recorded in the Example (for
instance its design intentions) are shown as they were recorded and labelled as model proposals; nothing is generated again.

Live AI needs the local backend on your own computer: `tools/ai_backend` with a key in a git-ignored `.env` (template:
`.env.example`), started with `Start Planting Intelligence (Live AI).command`. Read
[docs/final-ai/README.md](docs/final-ai/README.md) first. It is gated, budgeted and off by default.

## Run it locally

```bash
python3 -I tools/serve.py --port 8801        # the source tree: http://127.0.0.1:8801/
npm run build                                # the published site, exactly as Pages serves it, in dist/
```

The Example exists only in the build (`dist/example/`): the build writes it from `index.html` with
`<html data-space="mainmall">` and `<base href="../">`. Serve `dist/` under a folder named `planting-intelligence/` to
reproduce the public paths.

## How this repository is organised

| Path | What |
|---|---|
| `index.html`, `src/`, `assets/`, `vendor/` | the application |
| `data/` | site model (`main-mall/`), plant knowledge (`knowledge/`), the Example (`examples/ubc-main-mall/`) |
| `tools/` | knowledge-base builders, the local AI backend, test drivers, `release/build_site.mjs` (the Pages build) |
| `tests/`, `docs/` | tests, and the documentation of every phase ([docs/DEVELOPMENT_HISTORY.md](docs/DEVELOPMENT_HISTORY.md)) |
| `legacy/` | the earlier Generative Planting prototype (Detroit, Knowledge workspace), linked from the footer |
| `archive/site-v4.3/` | the V4.3 website published here until 2026-12-10, now at `/archive/v4.3/`; its old addresses forward there |

Publishing: a push to `main` runs `.github/workflows/deploy-pages.yml` (`npm ci && npm run build`, publishes `dist/`).
`release.json` on the site names the commit that is live.

## History

Development ran in [kaiyankay/Generative-Planting-Dev](https://github.com/kaiyankay/Generative-Planting-Dev) (all phases,
branches and previews, kept as an archive). Its full history up to the final product commit is part of this repository's
`main`, and its stable checkpoints are kept here as tags under `dev/`. Earlier stages:
[planting-db](https://github.com/kaiyankay/planting-db) (V1–V4.3 knowledge base and platform) and
[Generative-Planting](https://github.com/kaiyankay/Generative-Planting) (Phase 01 model and Knowledge workspace).
The October 2026 mid-review prototype stays at <https://kaiyankay.github.io/planting-intelligence/a2/>.
