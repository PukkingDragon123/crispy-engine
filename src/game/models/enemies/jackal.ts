/**
 * Jackal warriors of the Duat. The sculpted model lives in `beastkin.ts` (shared with the Nile army):
 * lean golden-jackal anatomy on a 1/64 m body grid, with a fine 1/110 m head (tapered snout, tall
 * fur-lined ears, modelled amber eyes), digitigrade legs, linen and leather gear, a bronze khopesh
 * with a `blade_tip` socket and a painted round shield.
 */
import type { RigSpec } from '../../../engine/voxel/Rig';
import type { EnemyOpts } from './human';
import { jackalRigHD } from './beastkin';

export function jackalRig(o: EnemyOpts = {}): RigSpec {
  return jackalRigHD({ alpha: !!o.alpha, variant: o.variant ?? 0 });
}
