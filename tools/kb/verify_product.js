// Knowledge Base Expansion · what the product's own engine can do with the knowledge, read through its own functions.
//   Discover   for each of the four planting methods and each role: how many established plants fit the role's criteria
//              (roleFit, the function the candidate builder uses), and how many are unknown for lack of a record
//   Customize  for each recorded recipe member: does it have an operational spread (radius from recorded spread, agreed by
//              rule A-S1), a recorded height, light and moisture? Members without a radius are the ones "Propose missing values" must ask for.
// Body of an async function for tools/phase03_1/jsrun.py; `globalThis.__KB_LAYERS` may name another layers.json.
const M = await import('/src/mix/index.js');
const st = await M.KnowledgeStore.load('/data/knowledge/seed.json', { layersUrl: globalThis.__KB_LAYERS || '/data/knowledge/layers.json' });
const region = await M.loadRegion('ubc-main-mall-s3-5', { base: '/' });
const doc = await (await fetch('/data/knowledge/system_directions.json')).json();
const C = await import('/src/mix/candidates.js');
const P = await import('/src/mix/compose.js');
const plants = st.plantList.filter((p) => p.status === 'established' && p.growthForm);
const facts = new Map(plants.map((p) => [p.id, M.plantFacts(st, p.id, region)]));
const methods = {};
for (const sid of ['struct:matrix-based', 'struct:true-meadow', 'struct:maximal-color', 'struct:under-trees']) {
  const S = st.structure(sid); if (!S) continue; const roles = {};
  for (const role of S.roles) { const fill = { ...(S.allRoles || {}), ...C.roleFillOf(doc, S, role) }; delete fill.tallerThanRole; let yes = 0, unk = 0, no = 0, yesRegional = 0; const regionalIds = [];
    for (const p of plants) { const F = facts.get(p.id); const r = P.roleFit(fill, F); if (r.fit === 'yes') { yes++; if (M.regionalEvidence(F).supports) { yesRegional++; regionalIds.push(p.id); } } else if (r.fit === 'unknown') unk++; else no++; }
    roles[role.id] = { yes, yesRegional, unknown: unk, no, regionalIds }; }
  methods[sid] = roles;
}
const recipes = [];
for (const r of st.recipeList) { let n = 0, radius = 0, apart = 0, height = 0, light = 0, water = 0;
  for (const m of r.members) { const F = M.plantFacts(st, m.plantId, region); n++; if (!F) continue; const op = M.operational(F); if (M.isNum(op.radiusM)) radius++; else if (op.apart.includes('radiusM')) apart++; if (M.isNum(op.heightM)) height++; if (F.light) light++; if (F.water) water++; }
  const uniqIds = [...new Set(r.members.map((m) => m.plantId))]; let uR = 0; for (const id of uniqIds) { const F = M.plantFacts(st, id, region); if (F && M.isNum(M.operational(F).radiusM)) uR++; }
  recipes.push({ id: r.id, members: n, plants: uniqIds.length, plantsWithRadius: uR, membersWithRadius: radius, membersSizesApart: apart, membersNeedProposal: n - radius, height, light, water }); }
const all = st.plantList.map((p) => M.plantFacts(st, p.id, region)).filter(Boolean);
const withRadius = all.filter((F) => M.isNum(M.operational(F).radiusM)).length, apartN = all.filter((F) => M.operational(F).apart.includes('radiusM')).length;
return { revision: st.revision, established: plants.length, plants: st.plantList.length, withOperationalSpread: withRadius, spreadSourcesApart: apartN, methods, recipes };
