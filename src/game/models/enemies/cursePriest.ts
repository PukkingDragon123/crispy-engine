// The Curse Priest: a mummified priest of Khonsu, built by the shared undead sculpt kit
// (enemies/undead.ts). The moonstone on his was-sceptre is the `orb` socket (Khonsu's ward thread).
import type { RigSpec } from '../../../engine/voxel/Rig';
import { cursePriestRigHD } from './undead';

export function cursePriestRig(o: { alpha?: boolean } = {}): RigSpec {
  return cursePriestRigHD(o);
}
