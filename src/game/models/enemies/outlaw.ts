// Dune Outlaw: Set's posse, riding a battered sandboard. Sculpted by the shared outlaw kit
// (enemies/outlaws.ts): a true-scale skeleton with ember eyes, a bandana mask over the jaw, felt hat,
// an open shirt under a long duster (its skirt the swaying `coat` part), gun belt and holster, stitched
// boots with spurs and a revolver (`gun` on fore_r, `muzzle` socket). The rider stands on the `board`,
// a root-level part so the stance can yaw while the board tracks travel.
// v1 blue mask + black hat with a bullet hole, v2 black mask + wide grey hat + striped poncho.
// Alpha: skull-painted black mask, tall hat with a gold star, Set-red duster, gold-trimmed board.
import type { RigSpec } from '../../../engine/voxel/Rig';
import type { EnemyOpts } from './human';
import { outlawRiderRigHD } from './outlaws';

export function outlawRiderRig(o: EnemyOpts = {}): RigSpec {
  return outlawRiderRigHD(o);
}
