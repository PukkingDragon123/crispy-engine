// Small fun things, HD (ASSET-AUDIT pass), sculpted on the final grid:
//  dungBombModel()   1/128: a lumpy fibrous dung ball bound with crossed twine, a tin cap and a
//                    twisted cord fuse with a smouldering tip.
//  rubberDuckModel() 1/128: glossy squeaky duck, a flat beak with a nostril line, modelled bead eyes.
//  dungBallModel()   1/64: the rolled dung ball (lumpy, fibrous, rolled grooves, straw tufts, a pebble,
//                    a stuck feather).
//  dumbScarabRig()   1/80: the dumb scarab (beetle convention): a glossy teal dung beetle with a
//                    stubby horn and a toothed head rake, modelled googly eyes, ridged elytra and
//                    spiny jointed legs. Same parts, sockets and meta sizes as before.
import { VoxelModel, VF, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import type { RigSpec, PartSpec, V3 } from '../../../engine/voxel/Rig';
import { fbm, n3, pick, ell, cap, tube, h3, hollow, mirrorX, type Mat } from '../hdkit';

const DUNG = [0x2e1e10, 0x3e2814, 0x5c3e22, 0x7a5530, 0x936a40];
const STRAW = [0x9a7a2c, 0xc8a84a, 0xe8c868];
const TWINE = [0x8a7048, 0xb2925e, 0xcaa874];

/** lumpy fibrous dung: broad lumps, short straw fibres caught in the surface */
function dungMat(seed: number): Mat {
  return (x, y, z) => {
    const f = n3(x * 0.9, y * 0.25, z * 0.9, seed);
    if (Math.abs(f) < 0.035 && h3(x, y, z) < 0.6) return pick(STRAW, h3(x, z, y));
    return pick(DUNG, 0.5 + fbm(x * 0.12, y * 0.12, z * 0.12, seed) * 0.6 + (y > 0 ? 0.04 : 0));
  };
}
/** lumpy ball (radius modulated by noise) centred at c */
function lumpyBall(m: VoxelModel, c: V3, R: number, seed: number, col: Mat) {
  for (let x = Math.floor(c[0] - R - 2); x <= c[0] + R + 2; x++)
    for (let y = Math.floor(c[1] - R - 2); y <= c[1] + R + 2; y++)
      for (let z = Math.floor(c[2] - R - 2); z <= c[2] + R + 2; z++) {
        const dx = x + 0.5 - c[0], dy = y + 0.5 - c[1], dz = z + 0.5 - c[2];
        const d = Math.hypot(dx, dy, dz), k = d || 1;
        const rr = R * (1 + fbm((dx / k) * 2.2, (dy / k) * 2.2, (dz / k) * 2.2, seed) * 0.12);
        if (d <= rr) m.set(x, y, z, col(x, y, z));
      }
}

export function dungBombModel(): { model: VoxelModel; voxelSize: number; meta: Record<string, unknown> } {
  const VS = 1 / 128;
  const m = new VoxelModel('dung_bomb');
  const R = 11.5, c: V3 = [-0.5, 11, -0.5];
  lumpyBall(m, c, R, 3, dungMat(3));
  // crossed twine: an equator band and two bands over the top
  const tw: Mat = (x, y, z) => pick(TWINE, ((x + y + z) & 3) === 0 ? 0.1 : 0.6);
  for (const [ax, rot] of [[0, 0], [1, 0], [1, Math.PI / 2]] as [number, number][]) {
    const pts: V3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2, rr = R + 0.6;
      pts.push(ax === 0 ? [c[0] + Math.cos(a) * rr, c[1], c[2] + Math.sin(a) * rr] : [c[0] + Math.cos(a) * rr * Math.cos(rot), c[1] + Math.sin(a) * rr, c[2] + Math.cos(a) * rr * Math.sin(rot)]);
    }
    tube(m, pts, () => 1.1, tw);
  }
  // tin cap and the twisted fuse with a smouldering tip
  cap(m, [-0.5, 22, -0.5], [-0.5, 24, -0.5], 2.6, 2.4, (x, y, z) => pick([0x66645e, 0x908e88, 0xb4b2ac, 0xd2d0ca], 0.5 + (y > 23 ? 0.3 : 0) + (x < 0 ? -0.15 : 0)), VF.METAL);
  const fuse: V3[] = [[-0.5, 24, -0.5], [0.5, 28, 0], [2.5, 31, 0.5], [4.5, 33, 0.5], [6, 35.5, 0]];
  tube(m, fuse, () => 0.85, (x, y, z) => ((y + z) & 1 ? 0x6a5430 : 0x94764a));
  m.set(6, 36, 0, 0xffd27a, VF.EMISSIVE).set(6, 37, 0, 0xff8a3a, VF.EMISSIVE).set(5, 36, 0, 0x3a2a1a);
  hollow(m, 2);
  return { model: m, voxelSize: VS, meta: { fuseTip: [6.5 * VS, 37.5 * VS, 0.5 * VS], radius: 0.1 } };
}

export function rubberDuckModel(): { model: VoxelModel; voxelSize: number; meta: Record<string, unknown> } {
  const VS = 1 / 128;
  const Y = [0xb07a10, 0xe8a91c, 0xffd23a, 0xffe36a, 0xfff2b0];
  const O = [0x9a4410, 0xd8661a, 0xff8a2a, 0xffac5a];
  const m = new VoxelModel('rubber_duck');
  const yel: Mat = (x, y, z) => pick(Y, 0.46 + (y - 14) / 140 + (z - x) / 160 + (h3(x >> 2, y >> 2, z >> 2) < 0.03 ? 0.2 : 0));
  // body: a plump boat-shaped hull, tail flicked up behind, wings folded on the flanks
  ell(m, [-0.5, 10, -2], [13, 9.5, 16], yel, VF.SOLID);
  m.carveWhere((_x, y) => y < 0);
  for (let x = -13; x <= 12; x++) for (let z = -18; z <= 14; z++) if (m.has(x, 0, z)) m.set(x, 0, z, Y[1]);
  tube(m, [[-0.5, 12, -14], [-0.5, 17, -19], [-0.5, 21, -20]], (t) => 6 - t * 3.6, yel);
  for (const sx of [1, -1]) ell(m, [sx * 11.5 - 0.5, 12, -4], [2.4, 5.4, 9.5], (x, y, z) => pick(Y, 0.3 + (y - 12) / 18));
  // head on a short neck, flat orange beak with a nostril line
  ell(m, [-0.5, 25, 5], [8.6, 8.4, 8.4], yel);
  ell(m, [-0.5, 19.5, 3], [6.5, 4, 6], yel);
  ell(m, [-0.5, 22.5, 14], [5.6, 2.2, 5.4], (x, y, z) => pick(O, 0.45 + (y - 22) * 0.12 + (z > 17 ? -0.1 : 0)));
  for (let x = -4; x <= 3; x++) m.set(x, 22, 19, O[0]);
  for (const sx of [1, -1]) m.set(Math.round(sx * 1.5 - 0.5), 24, 16, O[0]);
  // bead eyes: glossy black, a white glint
  for (const sx of [1, -1]) {
    ell(m, [sx * 4.6 - 0.5, 27.5, 11], [1.9, 2.3, 1.6], 0x141010, VF.METAL);
    m.set(Math.round(sx * 4.6 - 0.5 + (sx > 0 ? -0.6 : 0.4)), 28, 12, 0xffffff);
  }
  hollow(m, 2);
  return { model: m, voxelSize: VS, meta: { height: 34 * VS, squashPivot: [0, 0, 0] } };
}

export function dungBallModel(): { model: VoxelModel; voxelSize: number; meta: Record<string, unknown> } {
  const VS = 1 / 64;
  const m = new VoxelModel('dung_ball');
  const R = 19, c: V3 = [-0.5, 19, -0.5];
  lumpyBall(m, c, R, 7, dungMat(7));
  // rolled-in grooves: two dark wandering bands where the ball turned
  m.forEach((x, y, z) => {
    const d: V3 = [x + 0.5 - c[0], y + 0.5 - c[1], z + 0.5 - c[2]];
    const g1 = Math.abs(d[0] + d[2] * 0.3 + Math.sin(d[1] * 0.25) * 2), g2 = Math.abs(d[1] * 0.8 - d[2] * 0.5 + Math.cos(d[0] * 0.2) * 2);
    if ((g1 < 0.8 || g2 < 0.7) && Math.hypot(...d) > R - 2.5) m.set(x, y, z, DUNG[1]);
  });
  // straw tufts poking out, a pebble, a stuck feather
  for (let i = 0; i < 9; i++) {
    const a = h3(i, 1, 7) * Math.PI * 2, e = h3(i, 2, 7) * 2 - 1;
    const n: V3 = [Math.cos(a) * Math.sqrt(1 - e * e), e, Math.sin(a) * Math.sqrt(1 - e * e)];
    const p: V3 = [c[0] + n[0] * (R - 1), c[1] + n[1] * (R - 1), c[2] + n[2] * (R - 1)];
    for (const s of [0, 1]) tube(m, [p, [p[0] + n[0] * 5 + s * 1.5, p[1] + n[1] * 5 + 1, p[2] + n[2] * 5 - s]], () => 0.6, () => STRAW[1 + s]);
  }
  ell(m, [12, 33, 6], [2.4, 2, 2.2], (x, y) => pick([0x6a6258, 0x958c7e, 0xb8b0a2], 0.4 + (y - 33) * 0.2));
  tube(m, [[-6, 36, 3], [-9, 41, 4], [-11, 45, 4]], (t) => 1 - t * 0.5, (x, y, z) => (Math.abs(x + 0.5 + 6 + (y - 36) * 0.5) < 0.6 ? 0xb0a99c : 0xf4f0e8));
  hollow(m, 2);
  return { model: m, voxelSize: VS, meta: { radius: 0.3 } };
}

/** the dumb scarab: glossy teal beetle, modelled googly eyes, stubby horn (beetle convention) */
export function dumbScarabRig(): RigSpec {
  const VS = 1 / 80, K = 80 / 30; // design in the old 1/30 units
  const SH = [0x123038, 0x1a3a44, 0x2a5a68, 0x3a7a8a, 0x5aa0ac, 0x8ad0d4];
  const UNDER = [0x120e0c, 0x1e1814, 0x2c2420, 0x3c322c];
  const shell: Mat = (x, y, z) => pick(SH, 0.45 + (y / K - 5) * 0.08 + fbm(x * 0.08, y * 0.08, z * 0.08, 3) * 0.22 + (h3(x, y, z) < 0.02 ? 0.3 : 0));
  const und: Mat = (x, y, z) => pick(UNDER, 0.5 + ((x + z) & 3 ? 0 : -0.3));
  const D = (x: number, y: number, z: number): V3 => [x * K - 0.5, y * K - 0.5, z * K - 0.5];
  const parts: PartSpec[] = [];
  const part = (name: string, pv: V3, parent?: string) => {
    const model = new VoxelModel(name);
    const p: V3 = [pv[0] * K, pv[1] * K, pv[2] * K];
    parts.push({ name, model, pivot: p, attach: p, parent });
    return model;
  };
  // body: dark underside, the pronotum shield behind the head with a lip and a centre groove
  const body = part('body', [0, 3, 0.5]);
  ell(body, D(0, 3.4, -0.5), [4.3 * K, 1.7 * K, 5.2 * K], und);
  ell(body, D(0, 5.6, 3.4), [4.4 * K, 2.4 * K, 2.4 * K], shell);
  for (let x = -1; x <= 0; x++) for (let z = Math.round(2 * K); z <= Math.round(5.6 * K); z++) {
    let y = Math.round(9 * K);
    while (y > 0 && !body.has(x, y, z)) y--;
    if (y > 0) body.set(x, y, z, SH[1]);
  }
  // head: a broad toothed rake for pushing dung, the stubby horn
  const head = part('head', [0, 4, 6], 'body');
  ell(head, D(0, 3.8, 7.2), [3.3 * K, 1.6 * K, 1.9 * K], shell);
  for (let i = -3; i <= 3; i++) cap(head, D(i * 0.85, 3, 8.6), D(i * 0.95, 2.6, 9.6), 0.45 * K, 0.3 * K, (x, y, z) => pick(SH, 0.3));
  tube(head, [D(0, 5, 7.6), D(0, 6.6, 8.4), D(0, 8, 9.4)], (t) => (0.9 - t * 0.45) * K, (x, y, z) => pick(SH, 0.55 + (y / K - 5) * 0.12));
  for (const sx of [1, -1]) cap(head, D(sx * 1.6, 2.4, 8.8), D(sx * 1.2, 2, 9.8), 0.4 * K, 0.25 * K, (x, y, z) => UNDER[3]);
  // googly eyes: white globes, black pupils looking slightly cross
  for (const [sx, nm] of [[1, 'eye_l'], [-1, 'eye_r']] as [number, string][]) {
    const eye = part(nm, [sx * 3.5, 6.5, 8.2], 'head');
    const c = D(sx * 3.4, 6.4, 8.1), r = 1.4 * K;
    ell(eye, c, [r, r, r], (x, y, z) => {
      const dx = x - c[0], dy = y - c[1], dz = z - c[2];
      const look = (dz * 0.92 - dx * sx * 0.35) / r;
      if (look > 0.62 && Math.hypot(dy, dx + sx * dz * 0.38) < r * 0.5) return 0x0c0a08;
      return dy > r * 0.4 && dz > 0 ? 0xffffff : 0xf2ece0;
    });
  }
  // elytra: domed shell halves with a rim, ridged striae and a gloss line
  const wingL = part('wing_l', [1, 8, 2.5], 'body');
  ell(wingL, D(2.3, 6, -2.4), [2.6 * K, 2.6 * K, 4.8 * K], (x, y, z) => {
    const xc = (x + 0.5) / K;
    if (xc < 0.35) return SH[1];
    const stria = ((xc * 2.2) % 1) < 0.22;
    return stria ? pick(SH, 0.25) : shell(x, y, z);
  }, VF.SOLID, (x) => x >= 0);
  wingL.forEach((x, y, z, c) => {
    if (!wingL.has(x, y + 1, z) && Math.abs(x + 0.5 - 2.6 * K) < 1 && z < 0) wingL.set(x, y, z, SH[5]);
  });
  // spiny jointed legs (left; mirrored): coxa out, femur down, tibia to the ground with spines
  const LZ = [3, 0, -3];
  for (let i = 0; i < 3; i++) {
    const leg = part('leg_l' + (i + 1), [5, 3.5, LZ[i] + 0.5], 'body');
    const z = LZ[i] + 0.5, dz = (1 - i) * 1.2;
    tube(leg, [D(4.4, 3.4, z), D(6.4, 3.6, z + dz * 0.5), D(7.8, 2.2, z + dz), D(8.6, 0.25, z + dz * 1.3)], (t) => (0.55 - t * 0.25) * K, und);
    for (const t of [0.6, 0.78]) {
      const p = D(7.8 + (8.6 - 7.8) * (t - 0.5) * 2, 2.2 - 2 * (t - 0.5) * 2, z + dz * (1 + (t - 0.5) * 0.6));
      leg.set(Math.round(p[0]) + 1, Math.round(p[1]), Math.round(p[2]), UNDER[3]);
    }
  }
  // right side
  for (const p of [...parts]) {
    if (!/_l\d*$/.test(p.name) || p.name === 'eye_l') continue;
    const rn = p.name.replace(/_l(\d*)$/, '_r$1');
    parts.push({ name: rn, model: mirrorX(p.model, rn), pivot: [-p.pivot[0], p.pivot[1], p.pivot[2]], attach: [-p.attach[0], p.attach[1], p.attach[2]], parent: p.parent });
  }
  for (const p of parts) if (!/^eye_/.test(p.name)) hollow(p.model, 2);
  void mix;
  void mulRGB;
  return { name: 'dumb_scarab', voxelSize: VS, parts, sockets: { push: { part: 'head', at: [0, 3 * K, 10 * K] } }, meta: { length: 16 / 30, height: 10 / 30, radius: 0.16 } };
}
