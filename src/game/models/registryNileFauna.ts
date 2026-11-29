// Registry of the Nile's wild river fauna: fish, crocodiles and the croc nest (models/nile/fish.ts, crocs.ts).
import type { ModelEntry } from './registryCharacters';
import { tigerfishRig, ripperRig, nilePerchRig, electricCatfishRig, pufferRig } from './nile/fish';
import { crocRig, crocNestRig } from './nile/crocs';

export const NILE_FAUNA_MODELS: Record<string, ModelEntry> = {
  nile_tigerfish: () => tigerfishRig(),
  nile_tigerfish_alpha: () => tigerfishRig({ alpha: true }),
  nile_piranha: () => ripperRig(),
  nile_piranha_alpha: () => ripperRig({ alpha: true }),
  nile_perch: () => nilePerchRig(),
  nile_perch_alpha: () => nilePerchRig({ alpha: true }),
  nile_catfish: () => electricCatfishRig(),
  nile_catfish_alpha: () => electricCatfishRig({ alpha: true }),
  nile_puffer: () => pufferRig(),
  nile_puffer_alpha: () => pufferRig({ alpha: true }),
  nile_croc: () => crocRig('lurker'),
  nile_croc_v1: () => crocRig('lurker', { variant: 1 }),
  nile_croc_alpha: () => crocRig('lurker', { alpha: true }),
  nile_croc_roller: () => crocRig('roller'),
  nile_croc_roller_alpha: () => crocRig('roller', { alpha: true }),
  nile_war_croc: () => crocRig('war'),
  nile_war_croc_alpha: () => crocRig('war', { alpha: true }),
  nile_hatchling: () => crocRig('hatch'),
  nile_crocnest: () => crocNestRig(),
};
