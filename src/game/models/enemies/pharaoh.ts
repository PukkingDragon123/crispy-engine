// The Pharaoh (boss): an undead king on Sundown's skeleton figure
// (characters/skeleton.ts: same parts, joints and proportions), scaled to boss
// size with bigger voxels (1/22). A weathered skull face with cold embers under a
// striped gold-and-lapis nemes with a cobra uraeus, a braided gold false beard,
// a body swaddled in burial bandages, a huge usekh collar, a pleated kilt with a
// gold belt and apron, gold arm rings, a gold crook (`weapon`, fore_r,
// `crook_tip` socket) and his own sarcophagus lid as a shield (`shield`, fore_l,
// facing +X — the front guard). The cape is engine cloth from `cape_anchor`.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { pharaohHD } from './bossHD';
import { defaultExpressions } from '../toon/humanoid';
import { Fig, finish, figMeta, VoxelModel, VF, mix, wrapShell, G } from './figure/fig';
import { ageBones, emberEyes, addHat, frontZ, METAL, rescaleRig } from './figure/gear';
import { BOSS_EXPR, BOSS_VS } from './marshal';

const LAP = 0x2a4a9a;

/** nemes headdress: flat crown, striped side panels flaring behind the ears, lappets over the chest, a tail */
function nemes() {
  const m = new VoxelModel('hat');
  const G0 = METAL.gold;
  const stripe = (y: number) => ((y >> 1) & 1 ? G0[0] : LAP);
  const flag = (c: number) => (c === LAP ? VF.SOLID : VF.METAL);
  for (let y = 46; y <= 64; y++) {
    const top = y >= 62;
    const hx = top ? 6.6 - (y - 62) * 0.5 : y >= 56 ? 7.6 : 7.6 + (56 - y) * 0.28;
    const zb = top ? -7.6 : -8.8, zf = top ? 5.6 : y >= 57 ? 6.6 : 0.6;
    for (let x = -11; x < 11; x++)
      for (let z = -10; z <= 7; z++) {
        const gx = Math.abs(x + 0.5), gz = z + 0.5;
        const u = gx / hx, v = Math.abs(gz - (zf + zb) / 2) / ((zf - zb) / 2);
        if (u ** 2.6 + v ** 2.6 > 1) continue;
        const inner = (gx / (hx - 1.1)) ** 2.6 + (Math.abs(gz - (zf + zb) / 2) / ((zf - zb) / 2 - 1.1)) ** 2.6 <= 1;
        if (inner && !top) continue;
        const c = stripe(y);
        m.set(x, y, z, c, flag(c));
      }
  }
  // brow band + uraeus cobra with a carnelian eye
  for (let x = -7; x <= 6; x++) m.set(x, 57, 7, G0[2], VF.METAL);
  for (const [x, y, z, c] of [[-1, 58, 8, 0], [0, 58, 8, 0], [-1, 59, 8, 2], [0, 59, 8, 0], [-1, 60, 9, 0], [0, 60, 9, 2], [-1, 61, 9, 1], [0, 61, 9, 1]] as number[][]) m.set(x, y, z, G0[c], VF.METAL);
  m.set(-1, 60, 10, 0xa8321e).set(0, 60, 10, 0xa8321e);
  // lappets falling over the front of the shoulders
  for (const s1 of [1, -1])
    for (let y = 36; y <= 50; y++)
      for (let x = 7; x <= 9; x++)
        for (let z = 0; z <= 3; z++) {
          const c = stripe(y);
          m.set(s1 > 0 ? x : -1 - x, y, z, y === 36 ? G0[1] : c, y === 36 ? VF.METAL : flag(c));
        }
  // the queue at the back
  for (let y = 40; y <= 50; y++) for (let x = -2; x <= 1; x++) m.set(x, y, -10, stripe(y), flag(stripe(y)));
  return { model: m, top: 66 };
}

/** the live Pharaoh: the HD build (bossHD.ts) */
export function pharaohRig(): RigSpec {
  return pharaohHD();
}
