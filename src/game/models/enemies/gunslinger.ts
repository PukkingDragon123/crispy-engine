// Skeletal Gunslinger: "Quickest Draw in the Afterlife". Sculpted by the shared outlaw kit
// (enemies/outlaws.ts): a true-scale skeleton with ember eyes, felt cowboy hat with a
// bullet hole, knotted neckerchief, open stitched leather vest over the bare ribcage, gun belt
// with brass cartridge loops and a holster, stitched boots with spurs, and a
// single-action revolver (`gun` on fore_r, barrel down at rest so it aims forward
// when the arm raises; `muzzle` socket). v1 wide grey hat + black bandana + a
// cracked skull, v2 bowler + blue bandana + open left hand. Alpha: tall black hat
// with a silver star and red feather, fangs, Set-red bandana, bandolier, long gold
// revolver.
// (vest / bootShins below are the legacy toon helpers still used by sethos.ts.)
import type { RigSpec } from '../../../engine/voxel/Rig';
import { gunslingerRigHD } from './outlaws';
import { VoxelModel, VF } from '../../../engine/voxel/VoxelModel';
import { TOON, Ramp } from '../style';
import { skeletonParts, buildHumanoid, defaultExpressions, boneShin, cowboyBoot, JOINT, mirrorV3 } from '../toon/humanoid';
import { EnemyOpts, roundBox, autoShade, mirrored, hatModel, HatStyle, bandana, gunBelt, revolverDown, pickV } from './human';
import { Fig, finish, figMeta } from './figure/fig';
import { ageBones, emberEyes, skullCrack, fangs, hatG, addHat, HatKind, neckerchief, vestG, bandolierG, gunBeltG, bootG, revolverG, METAL } from './figure/gear';


/** open leather vest on a toon torso (leaves the sternum + inner ribs visible) */
export function vest(T: VoxelModel, R: Ramp, buttons: Ramp) {
  roundBox(T, -6, 25, -5, 6, 33, -5, R.base, 1); // back
  for (const s of [1, -1]) {
    roundBox(T, s > 0 ? 5 : -7, 25, -4, s > 0 ? 7 : -5, 33, 3, R.base, 1); // side
    roundBox(T, s > 0 ? 3 : -7, 25, 4, s > 0 ? 7 : -3, 32, 4, R.base, 0); // front panel
    T.set(s * 3, 31, 5, R.hi).set(s * 3, 30, 5, R.hi); // lapel fold
    for (const y of [27, 29]) T.set(s * 4, y, 5, buttons.base, VF.METAL);
  }
  // little pocket square
  T.set(5, 30, 5, TOON.red.base);
  return T;
}

export function bootShins(B: Ramp, boot: Ramp, spur: Ramp | null = TOON.silver) {
  const shin = boneShin({ ramp: B, foot: (m) => cowboyBoot(m, { ramp: boot, spur }) });
  return { shin_l: shin, shin_r: mirrored(shin, 'shin_r') };
}

export function gunslingerRig(o: EnemyOpts = {}): RigSpec {
  return gunslingerRigHD(o);
}
