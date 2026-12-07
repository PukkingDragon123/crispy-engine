// The Cursed Mummy: built by the shared undead sculpt kit (enemies/undead.ts), with the Bandage
// Whipper, the Sand Husk and the Curse Priest.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { mummyRigHD } from './undead';

export function mummyRig(o: { alpha?: boolean; variant?: number } = {}): RigSpec {
  return mummyRigHD(o);
}
