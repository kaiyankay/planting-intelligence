# Final AI Integration · how the model is connected

One page of the workspace, one local server, one model. Nothing here adds a stage, a chat window or a second knowledge store.

```
 page (stage 03 · Intention & Mix)                 local server (127.0.0.1 only)                 provider
 ───────────────────────────────────              ─────────────────────────────                 ────────
 your sentence + context of the stage  ── POST ─▶ gate · budget ledger · allowlist  ── HTTPS ─▶  Claude
   src/mixui/live.js                               tools/ai_backend/server.py                    (Sonnet 5.5)
 tool calls answered from the real     ◀─ reply ─  system prompt of the step, tools of
 session: src/mix/tools.js                         the step, limits of the step: the
 one review of everything prepared                 server's own, never the page's
   src/mix/review.js → "To confirm"
```

## Who decides what

| | the model | the engine | the designer |
|---|---|---|---|
| plants, roles, proportions, relationships, arrangement, rationale | proposes | checks identity and every reference | keeps, changes or drops |
| sizes, tolerances, months | may offer a **statement** (pending) | computes only from records and accepted statements | accepts a statement or not |
| spacing, a radius where records are apart or missing | proposes as a design parameter, with its basis | records it as *proposed by the model* | confirms (it becomes their choice) |
| areas, counts, positions, fit, readiness | never | always | reads |
| the palette, an edit, a preference, an observation | prepares a preview | applies whole or not at all | **Apply / Confirm / Discard** |

## The pieces

- **`src/mix/prompt.js`** · the system prompt of stage 03 (version in the file). Exported to `tools/ai_backend/mix_prompt.json` by
  `tools/phase02_2/export_tool_schemas.py`, like the tool allowlist; the server refuses stage 03 if the file is missing or was changed by hand.
- **`src/mix/tools.js`** · the 19 tools a model is given in stage 03 (reading, `submitMixProposal`, previews). `proposeMixes`, the old
  deterministic composer, is a test tool and is **not** among them. Stage 01 is read-only; stage 02 keeps its own tools and its own, older prompt.
- **`src/mixui/live.js`** · one turn: at most as many requests as the server states (six), every tool call answered from the real session,
  safe ends for a stopped request, a changed target, a failed provider, a cut-off answer, used-up rounds.
- **`src/mix/review.js`** · everything a turn prepared becomes one review: edits of one mix as one batch, the plants it adds, the statements
  about its plants, an observation, a preference. Nothing is dropped, nothing is applied.
- **`src/mix/session.js`** · a submission that names plants the base does not hold is *held* whole (`holdSubmission` → `confirmHeld`);
  draft proposals are rebuilt from their submission when accepted knowledge grows and after a reload; the designer's notes and the
  conversation travel with every request.
- **`tools/ai_backend/`** · the only code that can reach the provider. Per-step profiles (`AI_MIX_*`), the persistent budget ledger
  (`ledger.py`, `.ai-usage/`), the audit trace (`trace.py`, `export_trace.py`), pause and cancel. See its README.

## What leaves this computer in a live turn

Your sentence, the context of the stage (scope summary, your notes, names and states of mixes, the conversation of this stage) and the
answers to the model's tool calls: records of the **public** knowledge seed and public Main Mall site values. A knowledge layer whose
licence is not settled is never sent: with one loaded, the page refuses to send (open it with `?layers=public`). The key never reaches the page.

## Living knowledge, in the order it happens

1. `resolvePlant` first: a synonym, a common name or a cultivar of a recorded plant is that plant.
2. A new plant is named in a proposal (`plantName`) or in an edit (`plant: { name }`). Nothing is added yet.
3. `previewKnowledge` hands in only what the current mix computes with. From a model these are statements: `model_unsourced`, pending.
   A source the model names is dropped unless it is a record of the base or you gave it in the conversation.
4. **To confirm** shows the plant, each statement with a tick, and the mix as the engine would then validate it.
5. Your confirmation adds the plant as a provisional name in your own layer, accepts what you ticked (still *not verified*), leaves the
   rest pending (nothing is computed from it), re-reads the members and validates the mix again. One step, one undo.
6. Recorded sources that disagree stay as they are; a working value for the mix is a design parameter, shown beside them.

## Placement readiness is not site fit

A draft card says both, apart: *Ready to place once you confirm / Concept* (parameters only) and the site reading
(*no known mismatch / fit unverified / known not to fit …*). "Confirm its parameters and add" changes the first and never the second.
Composition (stage 04) keeps its own parameter dialog as the fallback.
