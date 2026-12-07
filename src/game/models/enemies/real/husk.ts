// Sand Husk — the restored realistic design, rebuilt on Sundown's skeleton figure
// (characters/skeleton.ts, 1/36): same bones, joints and proportions as Sundown,
// dressed with desiccated leathery hide shrink-wrapped over them. Ribs press
// through the chest, the belly is sunken with a dry gash, the left flank has
// split open (the figure's own ribs show, sand pours out), knobby joints, claw
// hands, bony bare feet, a hide-over-skull face with deep sunken sockets holding
// shrivelled cloudy eyeballs, a collapsed nose, lips drawn back from yellow teeth
// and shrivelled ears. Torn burial linen: loincloth (front panels ride the
// thighs, the back flap is the swaying `coat` part), a frayed rope belt with a
// pouch and a bird-skull charm, Set's sigil daubed in red ochre.
//   v0: burial shawl, forearm wraps, a little flowering saguaro on the shoulder.
//   v1: linen burial hood with a vulture feather, wraps, a wanted-poster scrap.
//   v2: right forearm stripped to the bone, a broken arrow in the back, a red sash.
//   alpha: ashen hide, bone spikes from the spine, horns, wrist spurs, ember eyes.
import type { RigSpec } from '../../../../engine/voxel/Rig';
import { huskRigHD } from '../undead';
import {
  Fig, G, Sc, VF, mix, mulRGB, hash3, noise, ell, coatG, lineG, hornG, frayStrip, frayStripZ, ropeG, loopXZ, wrapShell, clothC,
  leatherC, tones, finish, figMeta, CSpec,
} from '../figure/fig';
import { driedBody, driedHead, driedEyes, SAND, frontZ, resolve } from '../figure/flesh';

export interface EnemyOpts {
  alpha?: boolean;
  variant?: number;
}
/** voxel size of the figure-based humanoid enemies (Sundown's grid) */
export const ENEMY_VS = 1 / 36;

const SKIN = [0x705640, 0x645140, 0x7a5a3c];
const ROPE: [number, number] = [0xb89a62, 0x8a7046];

/** torn linen loincloth: hip wrap, front panels on the thighs, back flap as the `coat` part */
export function loincloth(F: Fig, lin: CSpec, seed: number, o: { back?: boolean; front?: boolean } = {}) {
  const pv = F.s('pelvis');
  wrapShell(pv, 22, 27, lin);
  // ragged hem: knock voxels out of the lowest row, let a few threads hang lower
  const hem: G[] = [];
  pv.m.forEach((x, y, z) => {
    if (y === 22 && hash3(x * 3, z * 5, seed) > 0.62) hem.push([x, y, z]);
  });
  for (const [x, y, z] of hem) pv.m.del(x, y, z);
  if (o.front !== false)
    for (const s1 of [1, -1]) {
      const th = F.s(s1 > 0 ? 'thigh_l' : 'thigh_r');
      const x0 = s1 > 0 ? 0 : -4, x1 = s1 > 0 ? 3 : -1;
      frayStrip(th, x0, x1, 3, 23, 5, 8, lin, seed + (s1 > 0 ? 1 : 2), (y) => (y < 18 ? 1 : 0));
    }
  if (o.back !== false) {
    const cp = F.part('coat', 'pelvis', [0, 27, -7]);
    frayStrip(cp, -4, 3, -8, 27, 9, 13, lin, seed + 3, (y) => (y < 21 ? 1 : 0));
    frayStrip(cp, -3, 2, -9, 26, 3, 5, mulCol(lin, 0.9), seed + 4);
    return cp;
  }
  return null;
}
const mulCol = (c: CSpec, k: number): CSpec => (typeof c === 'number' ? mulRGB(c, k) : (x: number, y: number, z: number) => mulRGB(c(x, y, z) as number, k));

/** frayed rope belt with a knot and tails, a leather pouch and a bird-skull charm */
export function ropeBelt(F: Fig, seed: number, o: { pouch?: boolean; charm?: boolean; y?: number } = {}) {
  const pv = F.s('pelvis');
  const y = o.y ?? 27.6;
  ropeG(pv, loopXZ([0, y, -1.6], 7.5, 4.95, 30, 0.04, seed), ROPE, true);
  ell(pv, [3.2, y, 3.3], [1.0, 0.9, 0.8], ROPE[1]);
  for (const dx of [0, 1.2]) lineG(pv, [[3.0 + dx, y - 0.5, 3.6], [3.3 + dx, y - 2.6, 3.9], [3.1 + dx * 1.3, y - 4.4, 3.8]], (t) => (t > 0.85 ? 0xd8c08a : ROPE[(dx > 0 ? 1 : 0)]));
  if (o.pouch !== false) {
    const L = leatherC(0x7a4e2c, seed);
    pv.rbox([-9.0, 23.2, -0.9], [-6.6, 26.8, 1.9], 0.7, L);
    pv.box([-9.1, 25.6, 1.4], [-6.5, 26.8, 2.3], 0x5a361e); // flap
    pv.dot([-7.8, 25.4, 2.1], 0xc79a46, VF.METAL); // buckle
    lineG(pv, [[-8.4, 26.9, 0.8], [-8.0, y + 0.4, 0.5]], 0x5a361e);
  }
  if (o.charm !== false) {
    lineG(pv, [[1.6, y - 0.4, 3.5], [1.9, y - 3.4, 3.9]], 0x6a5030);
    const b = (x: number, y2: number) => ((x + y2) & 1 ? 0xeadcb8 : 0xd8c8a0);
    for (let x = 1; x <= 2; x++) for (let yy = 22; yy <= 23; yy++) for (let z = 3; z <= 4; z++) pv.m.set(x, yy, z, b(x, yy));
    pv.m.set(1, 23, 4, 0x1a120c).set(2, 23, 4, 0x1a120c); // eye holes
    pv.m.set(1, 22, 5, 0xc8b484).set(1, 21, 5, 0xb8a070); // beak
  }
}

/** a burial shawl over the left shoulder, down the back with a frayed edge */
export function shawl(F: Fig, lin: CSpec, seed: number) {
  const s = F.s('torso');
  const m = s.m;
  for (let y = 31; y <= 44; y++)
    for (let x = -8; x <= 7; x++) {
      const gx = x + 0.5;
      if (gx < -1.5 + (y - 44) * 0.85) continue;
      const bottom = 31 + Math.floor(hash3(x, 9, seed) * 3);
      if (y < bottom) continue;
      let zb = 99;
      for (let z = -9; z <= 6; z++) if (m.has(x, y, z)) {
        zb = z;
        break;
      }
      if (zb === 99) continue;
      m.set(x, y, zb - 1, resolve(lin, x, y, zb - 1) as number);
    }
  // over the left shoulder top, a fringe hanging down the front
  for (let x = 2; x <= 7; x++)
    for (let z = -5; z <= 2; z++) {
      let top = -1;
      for (let y = 46; y >= 40; y--) if (m.has(x, y, z)) {
        top = y;
        break;
      }
      if (top > 0) m.set(x, top + 1, z, resolve(lin, x, top + 1, z) as number);
    }
  for (let x = 3; x <= 6; x++) {
    const zf = frontZ(m, x, 42) + 1;
    frayStrip(s, x, x, zf, 43, 2, 3, lin, seed + 7);
  }
}

/** loose linen wraps around both forearms with a dangling end */
export function forearmWraps(F: Fig, lin: CSpec, seed: number) {
  for (const s1 of [1, -1]) {
    const s = F.s(s1 > 0 ? 'fore_l' : 'fore_r');
    for (const y of [27, 28, 30]) wrapShell(s, y, y, lin);
    lineG(s, [[s1 * 10.6, 27.5, -0.6], [s1 * 10.9, 25.5, -1.0], [s1 * 10.7, 23.4, -0.8]], mulCol(lin, 0.92));
    void seed;
  }
}

/** the Sand Husk: built by the shared undead kit (enemies/undead.ts) */
export function huskRig(o: EnemyOpts = {}): RigSpec {
  return huskRigHD(o);
}
