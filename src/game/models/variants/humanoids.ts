// Humanoid enemy variants. The outlaw skeletons (bomber, cactus and dung husks, mariachi,
// sharpshooter, shotgunner, tumbleweed bandit, lasso rider) are sculpted by the shared outlaw kit
// (enemies/outlaws.ts: true-scale bone, per-part fine grids, rich cloth, leather and metal); the
// archer reuses the jackal body (beastkin.ts), the whipper the mummy body (undead.ts).
import type { RigSpec } from '../../../engine/voxel/Rig';
import type { VariantOpts } from './kit';
import { jackalArcherRigHD } from '../enemies/beastkin';
import { bandageWhipperRigHD } from '../enemies/undead';
import {
  bomberHuskRigHD, cactusHuskRigHD, dungSkeletonRigHD, mariachiRigHD, sharpshooterRigHD, shotgunnerRigHD, tumbleweedBanditRigHD, lassoRiderRigHD,
} from '../enemies/outlaws';

/** dynamite on the chest with a lit fuse (`fuse`, `fuse_tip`), a satchel; the alpha hauls a keg */
export function bomberHuskRig(o: VariantOpts = {}): RigSpec {
  return bomberHuskRigHD({ alpha: !!o.alpha });
}
/** a saguaro grown through the ribcage (`cactus`), straw hat, torn trousers */
export function cactusHuskRig(o: VariantOpts = {}): RigSpec {
  return cactusHuskRigHD({ alpha: !!o.alpha });
}
/** dung ball in the right hand (`ball`), flies round the head; variant 1 has a dung-ball head */
export function dungSkeletonRig(o: VariantOpts = {}): RigSpec {
  return dungSkeletonRigHD({ alpha: !!o.alpha, variant: o.variant });
}
/** sombrero, charro jacket, the guitar (`guitar` on the torso) */
export function mariachiRig(o: VariantOpts = {}): RigSpec {
  return mariachiRigHD({ alpha: !!o.alpha });
}
/** long duster, eyepatch, the scoped rifle (`gun`, `muzzle`) */
export function sharpshooterRig(o: VariantOpts = {}): RigSpec {
  return sharpshooterRigHD({ alpha: !!o.alpha });
}
/** serape, moustache, the double-barrel (`gun`, `muzzle`) */
export function shotgunnerRig(o: VariantOpts = {}): RigSpec {
  return shotgunnerRigHD({ alpha: !!o.alpha });
}
/** domino mask, the tumbleweed (`weed` on the pelvis); the alpha has a second revolver (`gun_l`) */
export function tumbleweedBanditRig(o: VariantOpts = {}): RigSpec {
  return tumbleweedBanditRigHD({ alpha: !!o.alpha });
}
/** cowgirl hat, pigtails, the lasso (`lasso` on fore_r, its loop on `bandage1`), the `board` */
export function lassoRiderRig(o: VariantOpts = {}): RigSpec {
  return lassoRiderRigHD({ alpha: !!o.alpha });
}

// ============================================================================ JACKAL ARCHER
// The sculpted archer lives in beastkin.ts: composite recurved bow on fore_l (string on +Y), quiver on the back.
export function jackalArcherRig(o: VariantOpts = {}): RigSpec {
  return jackalArcherRigHD({ alpha: !!o.alpha });
}

// ============================================================================ BANDAGE WHIPPER (mummy)
/** the Bandage Whipper: built by the shared undead kit (enemies/undead.ts) */
export function bandageWhipperRig(o: VariantOpts = {}): RigSpec {
  return bandageWhipperRigHD({ alpha: !!o.alpha });
}
