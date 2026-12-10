// Phase 03.1 · Mix Development Engine: the public surface. No DOM, no rendering, no network beyond reading its own data files.
//
//   const engine = await createMixEngine({ workspace });          // a Phase 02 DesignWorkspace, read and never written
//   engine.session.setScope({ kind: 'bed', bedId: 'bed.001' });
//   await engine.session.ask({ text, interpretation });            // or a fixture adapter; no model in this phase
//   const { proposals } = engine.session.propose();
//
// See docs/phase-03-1/ENGINE_METHOD.md for what each step computes, selects and assumes.
import { spatialDesignOutput } from '../design/contract.js';
import { KnowledgeStore } from './store.js';
import { loadRegion } from './region.js';
import { MixSession } from './session.js';

export * from './util.js';
export * from './region.js';
export * from './store.js';
export * from './facts.js';
export * from './context.js';
export * from './niche.js';
export * from './intent.js';
export * from './retrieve.js';
export * from './member.js';
export * from './compose.js';
export * from './validate.js';
export * from './views.js';
export * from './edit.js';
export * from './schema.js';
export * from './palette.js';
export * from './placement.js';
export * from './session.js';
export * from './tools.js';
export * from './shape.js';
export * from './proposal.js';
export * from './enrich.js';
export * from './prompt.js';
export * from './review.js';

export const MIX_ENGINE = { name: 'mix-engine', version: '0.4.0', phase: 'Final AI Integration', live: false, note: 'the engine itself calls no model: a model reaches it only through the tools of src/mix/tools.js. The design path is a complete mix proposal validated by the engine; the composer is an offline prototype and test tool.' };

// One engine for one workspace. `spatial` re-reads the Phase 02 output on demand; the workspace itself is never changed from here.
export async function createMixEngine({ workspace = null, spatial = null, base = '/', storage = null, clock = null, adapter = null, provider = null, selection = null, store = null, region = null, layers = undefined, extraLayers = null } = {}) {
  if (!workspace && !spatial) throw new Error('createMixEngine needs a workspace or a spatial() function');
  const read = spatial || (() => spatialDesignOutput(workspace, { selection }));
  const siteId = workspace ? workspace.model.id : read().versions.site.id;
  const S = store || await KnowledgeStore.load(base + 'data/knowledge/seed.json', { storage, storageKey: `planting-intelligence.knowledge.${siteId}`, clock, layers, extraLayers });   // layers: false = the public seed alone
  const R = region || await loadRegion(siteId, { base });
  const session = new MixSession({ store: S, region: R, spatial: read, storage, clock, adapter, provider });
  return { store: S, region: R, session, info: MIX_ENGINE };
}
