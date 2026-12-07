/**
 * The Nile army: six animal-headed soldier types sharing one Egyptian kit (pleated shendyt, cuirass,
 * painted shield, bronze arms) and one palette logic, each with its own modelled head. The sculpted
 * models live in `../enemies/beastkin.ts`; these wrappers keep the registry names stable.
 */
import type { RigSpec } from '../../../engine/voxel/Rig';
import {
  wolfLegionaryRigHD, jackalSpearmanRigHD, hippoShieldRigHD, falconArcherRigHD, baboonGunnerRigHD, ramDrummerRigHD,
} from '../enemies/beastkin';

export interface SoldierOpts {
  alpha?: boolean;
  variant?: number;
}

export const wolfLegionaryRig = (o: SoldierOpts = {}): RigSpec => wolfLegionaryRigHD(o);
export const jackalSpearmanRig = (o: SoldierOpts = {}): RigSpec => jackalSpearmanRigHD(o);
export const hippoShieldRig = (o: SoldierOpts = {}): RigSpec => hippoShieldRigHD(o);
export const falconArcherRig = (o: SoldierOpts = {}): RigSpec => falconArcherRigHD(o);
export const baboonGunnerRig = (o: SoldierOpts = {}): RigSpec => baboonGunnerRigHD(o);
export const ramDrummerRig = (o: SoldierOpts = {}): RigSpec => ramDrummerRigHD(o);

export const SOLDIER_RIGS = { wolfLegionaryRig, jackalSpearmanRig, hippoShieldRig, falconArcherRig, baboonGunnerRig, ramDrummerRig };
