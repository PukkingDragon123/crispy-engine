// Realistic giant scorpion (STYLE v3): domed carapace with an ocular tubercle
// (glossy median eyes) and lateral eye clusters, 7 keeled mesosoma tergites
// with seams, granular keeled metasoma segments arcing over the back, bulbous
// telson with a curved aculeus, pedipalps with heavy chelae (movable finger is
// its own part), 4 pairs of segmented spiny legs with tarsal claws.
// Rig (scorpion convention): body (root), jaw, tail1..5 → stinger, arm_l/r → pincer_l/r, leg_l1..4/r, eye_l/r.
// Big Bertha (`hd`) keeps that design with three refinements: clean jointed legs sculpted on the SDF kit
// (coxa, trochanter-femur, patella, tibia, basitarsus, tarsus, dark articulation membranes, a few
// spines and two tarsal claws), her brood as readable honey-coloured scorpionlings riding her back,
// and a designed carapace texture (punctate striae and a staggered grid of lit granules).
import type { RigSpec } from '../../../../engine/voxel/Rig';
import { RBm, M3, VF, mix, mulRGB, hash3, noise, ell, cap, tube, paint, realFinish, chitin, compoundEye, hollow, lumpy, ridge, tubercles } from './rk';
import type { ColorFn } from './rk';
import type { Sc, VoxelModel } from './sculpt';
import { Un, add, boxAround, capF, ellF, faceUV, mul, nrm, punct, rast, striae, sub, tone as rtone } from '../sdf';
import type { F, Ramp, V } from '../sdf';

export interface RealScorpion {
  name: string;
  vs: number;
  /** overall size multiplier (1 = giant scorpion, body ~1.5 m) */
  k: number;
  shell: ColorFn;
  shellLight: number;
  dark: number;
  tailTip: number;
  telson: number;
  matriarch?: boolean;
  scars?: boolean;
  arrows?: boolean;
  trap?: boolean;
  /** Big Bertha's refinements: SDF jointed legs, scorpionling brood, designed carapace texture */
  hd?: boolean;
}

const N6: V[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** designed carapace texture on a part's surface: punctate striae laid in the face's own plane
 *  (grooves one step down, pits two), and a staggered grid of lit granules on the upper faces */
function chitinTex(m: VoxelModel, vs: number) {
  const todo: [number, number, number, number, number][] = [];
  m.forEach((x, y, z, c, f) => {
    if (f & (VF.EMISSIVE | VF.GLOW | VF.SOFTAO)) return;
    let nx = 0, ny = 0, nz = 0;
    for (const [dx, dy, dz] of N6) if (!m.has(x + dx, y + dy, z + dz)) (nx += dx), (ny += dy), (nz += dz);
    if (!nx && !ny && !nz) return;
    const n = nrm([nx, ny, nz]);
    const [a, b] = faceUV((x + 0.5) * vs, (y + 0.5) * vs, (z + 0.5) * vs, n);
    let k = 1;
    if (n[1] > 0.45 && punct(a + 2 * vs, b + 3 * vs, vs, 8)) k = 1.16;
    else {
      const s = striae(a, b, vs, 5, 4);
      k = s === 3 ? 0.74 : s === 1 ? 0.86 : 1;
    }
    if (k !== 1) todo.push([x, y, z, mulRGB(c, k), f]);
  });
  for (const [x, y, z, c, f] of todo) m.set(x, y, z, c, f);
}
/** a clean jointed walking leg (left side) on its own part: segments taper into dark membranes at
 *  each joint, a few spines under the tibia and basitarsus, two tarsal claws */
function jointedLeg(leg: Sc, i: number, z: number, k: (m: number) => number, st: RealScorpion) {
  const dz = [0.17, 0.06, -0.06, -0.17][i];
  const out = i === 0 ? 0.94 : i === 3 ? 1.08 : 1;
  const P = (x: number, y: number, t: number): V => [k(0.2 + (x - 0.2) * out), k(y), k(z + dz * t)];
  const J = [P(0.2, 0.36, 0), P(0.3, 0.38, 0.12), P(0.5, 0.57, 0.5), P(0.6, 0.55, 0.62), P(0.79, 0.2, 0.9), P(0.88, 0.07, 1.02), P(0.93, 0.005, 1.1)];
  const r = [0.054, 0.048, 0.043, 0.04, 0.034, 0.026, 0.018, 0.009].map((v) => Math.max(k(v), leg.vs * 0.7));
  const L: Ramp = { hi: st.shellLight, lt: mix(st.shellLight, st.dark, 0.25), base: mix(st.shellLight, st.dark, 0.45), sh: mix(st.shellLight, st.dark, 0.68), dk: mix(st.shellLight, st.dark, 0.88) };
  const segs: F[] = [], mem: F[] = [], spines: F[] = [];
  for (let s = 0; s < 6; s++) {
    const a = J[s], b = J[s + 1], d = nrm(sub(b, a)), gap = k(0.014);
    segs.push(capF(add(a, mul(d, gap)), sub(b, mul(d, gap)), r[s], r[s + 1] * 0.92));
    if (s > 0) mem.push(ellF(a, [r[s] * 0.78, r[s] * 0.78, r[s] * 0.78]));
  }
  const dn = nrm([0.25, -1, 0]);
  for (const [s, t] of [[3, 0.3], [3, 0.55], [3, 0.8], [4, 0.4], [4, 0.75]] as [number, number][]) {
    const p = add(add(J[s], mul(sub(J[s + 1], J[s]), t)), mul(dn, r[s] * 0.7));
    spines.push(capF(p, add(p, mul(dn, k(0.045))), Math.max(k(0.01), leg.vs * 0.55), leg.vs * 0.3));
  }
  for (const sd of [-1, 1]) spines.push(capF(J[6], add(J[6], [k(0.02), -k(0.012), sd * k(0.022)]), Math.max(k(0.008), leg.vs * 0.5), leg.vs * 0.3));
  const box = boxAround(J[3], k(0.75));
  rast(leg, box, Un(0, mem), () => L.dk);
  rast(leg, box, Un(0, segs), (x, y, zz, n) => {
    const c = rtone(L, n, 0.05);
    const [a, b] = faceUV(x, y, zz, n);
    const s = striae(a, b, leg.vs, 4, 3);
    return s !== 0 && Math.abs(n[1]) < 0.8 ? (c === L.hi ? L.lt : c === L.lt ? L.base : L.sh) : c;
  }, VF.METAL);
  rast(leg, box, Un(0, spines), () => st.dark);
}
/** her brood: honey-coloured scorpionlings clinging to her back, each with a carapace and dark eyes,
 *  banded tergites, little chelae, a tail curled up over its back to a dark sting, eight legs gripping */
function brood(body: Sc, k: (m: number) => number, bodyY: number) {
  const HON: Ramp = { hi: 0xf4cc7c, lt: 0xe0a650, base: 0xc07e34, sh: 0x8a5420, dk: 0x4e2c0e }; // amber
  const vs = body.vs;
  const topAt = (x: number, z: number) => {
    const i = Math.floor(x / vs), kk = Math.floor(z / vs);
    for (let j = Math.ceil((bodyY + k(0.4)) / vs); j > Math.floor(bodyY / vs); j--) if (body.m.has(i, j, kk)) return (j + 1) * vs;
    return bodyY + k(0.12);
  };
  const spots: [number, number, number][] = [[0.12, 0.22, 0.5], [-0.14, -0.02, -0.6], [0.13, -0.3, 2.3], [-0.12, -0.52, 1.0], [0.06, -0.72, -0.3]];
  const Lb = k(0.24);
  const mn = (v: number) => Math.max(v * Lb, vs * 0.62);
  for (const [sx, sz, yaw] of spots) {
    const bx = k(sx), bz = k(sz), base: V = [bx, topAt(bx, bz) - vs * 0.5, bz];
    const f: V = [Math.sin(yaw), 0, Math.cos(yaw)], sd: V = [Math.cos(yaw), 0, -Math.sin(yaw)];
    const Q = (fw: number, up: number, si: number): V => add(base, add(mul(f, fw * Lb), add([0, up * Lb, 0], mul(sd, si * Lb))));
    const R: V = [0, yaw, 0];
    const parts: F[] = [ellF(Q(0.24, 0.1, 0), [0.13 * Lb, 0.075 * Lb, 0.15 * Lb], R), ellF(Q(-0.06, 0.1, 0), [0.15 * Lb, 0.085 * Lb, 0.22 * Lb], R)];
    const tailP = [Q(-0.26, 0.11, 0), Q(-0.38, 0.22, 0), Q(-0.42, 0.37, 0), Q(-0.35, 0.5, 0), Q(-0.22, 0.56, 0)];
    for (let t = 0; t < 4; t++) parts.push(capF(tailP[t], tailP[t + 1], mn(0.07 - t * 0.006), mn(0.064 - t * 0.006)));
    const sting = [ellF(Q(-0.12, 0.53, 0), [mn(0.06), mn(0.055), mn(0.07)], R), capF(Q(-0.07, 0.52, 0), Q(-0.02, 0.43, 0), mn(0.03), vs * 0.3)];
    for (const s of [-1, 1]) {
      parts.push(capF(Q(0.32, 0.08, s * 0.08), Q(0.47, 0.09, s * 0.2), mn(0.032), mn(0.032)));
      parts.push(ellF(Q(0.58, 0.09, s * 0.21), [mn(0.055), mn(0.045), mn(0.1)], R));
      parts.push(capF(Q(0.66, 0.09, s * 0.19), Q(0.78, 0.08, s * 0.14), mn(0.025), vs * 0.35));
      for (let j = 0; j < 4; j++) {
        const h = Q(0.16 - j * 0.1, 0.08, s * 0.1), kn = Q(0.2 - j * 0.13, 0.15, s * 0.28), ft = Q(0.24 - j * 0.16, -0.01, s * 0.4);
        parts.push(capF(h, kn, mn(0.022), mn(0.02)), capF(kn, ft, mn(0.02), vs * 0.45));
      }
    }
    const box = boxAround(Q(0, 0.25, 0), Lb * 1.1);
    rast(body, box, Un(Lb * 0.02, parts), (x, y, z, n) => {
      const p: V = [x, y, z];
      for (const s of [-1, 1]) if (Math.hypot(...sub(p, Q(0.32, 0.16, s * 0.035))) < Math.max(Lb * 0.035, vs * 0.8)) return 0x120806; // the eyes
      const fw = (p[0] - base[0]) * f[0] + (p[2] - base[2]) * f[2];
      const c = rtone(HON, n, 0.1);
      if (fw < 0.12 * Lb && fw > -0.27 * Lb && ((fw / Lb + 10) % 0.085) < 0.024) return HON.sh; // tergite bands
      return c;
    }, VF.SOFTAO);
    rast(body, box, Un(0, sting), (_x, y, _z, n) => (y < Q(0, 0.5, 0)[1] ? 0x2a1408 : rtone({ ...HON, base: HON.sh, lt: HON.base }, n)), VF.METAL);
  }
}

export function realScorpionRig(st: RealScorpion): RigSpec {
  const VS = st.vs;
  const k = (m: number) => m * st.k;
  const rb = new RBm(st.name, VS);
  const bodyY = k(0.42);
  const sh = st.shell;
  const darkC = chitin(st.dark, mix(st.dark, 0x6a5a4a, 0.3), VS, 4, { cell: 0.05 });
  const legC = chitin(mix(st.shellLight, st.dark, 0.25), st.shellLight, VS, 7, { cell: 0.06 });
  const fl = VF.METAL;

  // ------------------------------------------------------------ body: prosoma (carapace) + 7-tergite mesosoma
  const body = rb.pm('body', undefined, [0, bodyY, 0]);
  // carapace: broad, low dome, slightly narrower at the front
  ell(body, [0, bodyY + k(0.03), k(0.5)], [k(0.31), k(0.1), k(0.27)], sh, { keep: (lx, ly, lz) => ly > -0.6 && Math.abs(lx) < 1 - Math.max(0, lz) * 0.25, fl });
  // carapace furrows + front notch
  paint(body, (x, y, z) => z > k(0.28) && y > bodyY + k(0.06) && Math.abs(Math.abs(x) - k(0.1) - (z - k(0.5)) * 0.25) < VS * 0.7, mulRGB(st.dark, 1.1), fl);
  ell(body, [0, bodyY + k(0.04), k(0.78)], [k(0.06), k(0.08), k(0.04)], 0, { carve: true });
  lumpy(body.m, 5, 1, 2, 0.4);
  tubercles(body, 60, k(0.012), (x, y, z) => mix(sh(x, y, z) as number, st.shellLight, 0.3), (_x, y, z) => z > k(0.25) && y > bodyY + k(0.05), 5);
  // ocular tubercle with the two median eyes (eye_l / eye_r parts)
  ell(body, [0, bodyY + k(0.12), k(0.56)], [k(0.06), k(0.035), k(0.05)], sh, { fl });
  compoundEye(rb, 'eye_l', 'body', [k(0.028), bodyY + k(0.145), k(0.575)], k(0.02), 1);
  // lateral eye clusters at the front corners (3 small glossy eyes each side, painted later after mirroring)
  // mesosoma: 7 overlapping tergites, each with 3 keels and a darker trailing edge
  for (let t = 0; t < 7; t++) {
    const z0 = k(0.26) - t * k(0.15);
    const w = k(0.36) - Math.abs(t - 2.5) * k(0.025) - (t > 4 ? (t - 4) * k(0.04) : 0);
    ell(body, [0, bodyY + k(0.02), z0 - k(0.07)], [w, k(0.11) - t * k(0.004), k(0.09)], sh, { keep: (_lx, ly) => ly > -0.55, fl });
    paint(body, (x, y, z) => Math.abs(z - (z0 - k(0.145))) < VS * 0.8 && y > bodyY - k(0.04), mulRGB(st.dark, 0.85), fl);
    for (const kx of [0, 0.4, -0.4]) ridge(body, (x, y, z) => Math.abs(x - kx * w) < VS * 0.6 && z < z0 - VS && z > z0 - k(0.13) && y > bodyY + k(0.08), (x, y, z) => mix(sh(x, y, z) as number, st.shellLight, 0.35));
  }
  // underside: sternites, coxae plate, pectines (comb organs)
  ell(body, [0, bodyY - k(0.05), k(0.05)], [k(0.27), k(0.07), k(0.62)], darkC, { keep: (_lx, ly) => ly < 0.2 });
  for (const sx of [-1, 1]) for (let t = 0; t < 8; t++) body.line([sx * (k(0.03) + t * k(0.022)), bodyY - k(0.1), k(0.1)], [sx * (k(0.03) + t * k(0.022)), bodyY - k(0.125), k(0.07)], mix(st.shellLight, 0xc8b080, 0.4));
  if (st.scars) for (let s = 0; s < 6; s++) {
    const z0 = k(0.2) - s * k(0.16) + hash3(s, 2, 3) * k(0.05);
    paint(body, (x, y, z) => y > bodyY + k(0.07) && Math.abs(z - z0 - x * 0.6) < VS * 0.7 && Math.abs(x) < k(0.25), 0x9a8a76, fl);
  }
  // chelicerae (jaw): small pincer jaws under the carapace front
  const jaw = rb.pm('jaw', 'body', [0, bodyY - k(0.01), k(0.74)]);
  for (const sx of [-1, 1]) {
    ell(jaw, [sx * k(0.035), bodyY - k(0.01), k(0.8)], [k(0.03), k(0.025), k(0.045)], sh, { fl });
    tube(jaw, [[sx * k(0.04), bodyY - k(0.015), k(0.83)], [sx * k(0.02), bodyY - k(0.02), k(0.88)], [sx * k(0.005), bodyY - k(0.025), k(0.89)]], () => VS * 0.6, st.dark);
  }

  // ------------------------------------------------------------ metasoma: 5 keeled, granular segments arcing over the back
  const P: M3[] = [
    [0, bodyY + k(0.04), -k(0.78)],
    [0, bodyY + k(0.2), -k(0.98)],
    [0, bodyY + k(0.46), -k(1.08)],
    [0, bodyY + k(0.72), -k(1.02)],
    [0, bodyY + k(0.92), -k(0.84)],
    [0, bodyY + k(1.02), -k(0.6)],
  ];
  const rad = [0.095, 0.09, 0.087, 0.084, 0.082];
  let parent = 'body';
  for (let i = 0; i < 5; i++) {
    const a = P[i], b = P[i + 1];
    const seg = rb.pm(`tail${i + 1}`, parent, a);
    const tc = i >= 3 ? ((x: number, y: number, z: number) => mix(sh(x, y, z) as number, st.tailTip, i === 3 ? 0.5 : 0.85)) : sh;
    const d: M3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const L = Math.hypot(d[0], d[1], d[2]);
    const a2: M3 = [a[0] + (d[0] / L) * k(0.025), a[1] + (d[1] / L) * k(0.025), a[2] + (d[2] / L) * k(0.025)];
    cap(seg, a, a2, k(rad[i] * 0.6), k(rad[i] * 0.7), st.dark); // articulation membrane
    cap(seg, a2, b, k(rad[i]), k(rad[i] * 0.92), tc, fl);
    // keels: dorsal pair + lateral, with granules
    const nx = 0, ny = -d[2] / L, nz = d[1] / L; // outward normal of the arc (away from the body)
    for (const off of [-0.55, 0.55]) {
      for (let g = 1; g < 9; g++) {
        const t = g / 9;
        const p: M3 = [off * k(rad[i]) * 0.9, a2[1] + (b[1] - a2[1]) * t + ny * k(rad[i]) * 0.85, a2[2] + (b[2] - a2[2]) * t + nz * k(rad[i]) * 0.85];
        seg.dot(p, hash3(g, i, 3) > 0.4 ? mix(st.shellLight, 0xe0c890, 0.3) : st.dark, fl);
      }
    }
    void nx;
    parent = `tail${i + 1}`;
  }
  // telson: bulbous venom vesicle + curved aculeus
  const tb = P[5];
  const sting = rb.pm('stinger', 'tail5', tb);
  ell(sting, [0, tb[1] - k(0.01), tb[2] + k(0.1)], [k(0.085), k(0.075), k(0.12)], (x, y, z) => mix(st.telson, mulRGB(st.telson, 1.3), noise.n3(x * 0.3, y * 0.3, z * 0.3) * 0.5 + 0.5), { fl });
  lumpy(sting.m, 3, 1, 4, 0.38);
  ridge(sting, (x, y, z) => Math.abs(x) < VS * 0.6 && y < tb[1] - k(0.03), mulRGB(st.telson, 0.8));
  tube(sting, [[0, tb[1] - k(0.02), tb[2] + k(0.2)], [0, tb[1] - k(0.05), tb[2] + k(0.27)], [0, tb[1] - k(0.11), tb[2] + k(0.3)], [0, tb[1] - k(0.16), tb[2] + k(0.28)]], (t) => k(0.032) * (1 - t * 0.9), 0x120c08, fl);

  // ------------------------------------------------------------ pedipalps + chelae (left; mirrored)
  const shp: M3 = [k(0.25), bodyY, k(0.72)];
  const arm = rb.pm('arm_l', 'body', shp);
  const knee1: M3 = [k(0.46), bodyY + k(0.07), k(0.84)];
  const knee2: M3 = [k(0.53), bodyY + k(0.06), k(1.08)];
  tube(arm, [shp, [k(0.35), bodyY + k(0.05), k(0.78)], knee1], (t) => k(0.055) - t * k(0.008), sh, fl); // trochanter + femur
  ell(arm, knee1, [k(0.06), k(0.055), k(0.06)], darkC);
  tube(arm, [knee1, [k(0.52), bodyY + k(0.08), k(0.96)], knee2], (t) => k(0.06) + t * k(0.01), sh, fl); // patella
  // chela hand (manus): heavy, bulbous, keeled, with a granular ridge
  const hc: M3 = [k(0.52), bodyY + k(0.045), k(1.26)];
  ell(arm, hc, [k(0.12), k(0.1), k(0.17)], sh, { fl });
  ell(arm, [hc[0] + k(0.03), hc[1] - k(0.02), hc[2] + k(0.04)], [k(0.09), k(0.08), k(0.12)], sh, { fl }); // swollen outer lobe
  lumpy(arm.m, 4, 2, 6, 0.32);
  ridge(arm, (x, y, z) => y > hc[1] + k(0.05) && Math.abs(x - hc[0]) < VS * 0.7 && z > hc[2] - k(0.14), (x, y, z) => mix(sh(x, y, z) as number, st.shellLight, 0.45));
  ridge(arm, (x, y, z) => Math.abs(x - hc[0] - k(0.1)) < VS * 0.7 && Math.abs(y - hc[1]) < k(0.03) && z > hc[2] - k(0.12), (x, y, z) => mix(sh(x, y, z) as number, st.shellLight, 0.3));
  tubercles(arm, 30, k(0.01), (x, y, z) => mix(sh(x, y, z) as number, st.shellLight, 0.35), (_x, y, z) => y > hc[1] - k(0.02) && z > hc[2] - k(0.15) && z < hc[2] + k(0.16), 8);
  // fixed finger (inner side) with denticles
  const ff: M3[] = [[k(0.46), bodyY + k(0.03), k(1.38)], [k(0.44), bodyY + k(0.03), k(1.5)], [k(0.46), bodyY + k(0.025), k(1.6)], [k(0.5), bodyY + k(0.02), k(1.64)]];
  tube(arm, ff, (t) => k(0.045) * (1 - t * 0.75), mix(st.dark, st.tailTip, 0.3), fl);
  for (let d = 0; d < 6; d++) arm.dot([k(0.475), bodyY + k(0.025), k(1.4) + d * k(0.035)], 0xd8c8a8);
  // movable finger (outer side) — its own part, resting slightly open
  const pp: M3 = [k(0.58), bodyY + k(0.04), k(1.38)];
  const pin = rb.pm('pincer_l', 'arm_l', pp);
  tube(pin, [pp, [k(0.62), bodyY + k(0.04), k(1.5)], [k(0.6), bodyY + k(0.035), k(1.61)], [k(0.55), bodyY + k(0.03), k(1.66)]], (t) => k(0.044) * (1 - t * 0.75), mix(st.dark, st.tailTip, 0.3), fl);
  for (let d = 0; d < 6; d++) pin.dot([k(0.595), bodyY + k(0.03), k(1.42) + d * k(0.035)], 0xd8c8a8);

  // ------------------------------------------------------------ 4 pairs of segmented legs with spines and tarsal claws
  const LZ = [0.6, 0.44, 0.26, 0.06];
  LZ.forEach((z, i) => {
    const spread = (1.5 - i) * 0.12;
    const hip: M3 = [k(0.24), bodyY - k(0.05), k(z)];
    const knee: M3 = [k(0.52 + i * 0.02), bodyY + k(0.16), k(z + spread * 0.6)];
    const ank: M3 = [k(0.78 + i * 0.03), k(0.12), k(z + spread * 1.4)];
    const toe: M3 = [k(0.86 + i * 0.03), 0, k(z + spread * 1.75)];
    const leg = rb.pm(`leg_l${i + 1}`, 'body', hip);
    if (st.hd) return jointedLeg(leg, i, z, k, st);
    ell(leg, hip, [k(0.05), k(0.04), k(0.05)], darkC);
    tube(leg, [hip, [k(0.38), bodyY + k(0.1), k(z + spread * 0.3)], knee], (t) => k(0.05) - t * k(0.007), legC, fl); // femur
    ell(leg, knee, [k(0.052), k(0.05), k(0.052)], darkC);
    tube(leg, [knee, [k(0.68 + i * 0.03), bodyY + k(0.02), k(z + spread)], ank], (t) => k(0.045) - t * k(0.01), legC, fl); // patella + tibia
    tube(leg, [ank, toe], (t) => k(0.028) - t * k(0.01), mix(st.shellLight, 0xd8c090, 0.3)); // tarsus
    for (const dz of [-1, 1]) leg.line(toe, [toe[0] + k(0.015), 0, toe[2] + dz * k(0.02)], 0x120c08);
    for (let g = 1; g < 5; g++) {
      const t = g / 5;
      const p: M3 = [knee[0] + (ank[0] - knee[0]) * t, knee[1] + (ank[1] - knee[1]) * t - k(0.03), knee[2] + (ank[2] - knee[2]) * t];
      leg.line(p, [p[0] + k(0.01), p[1] - k(0.03), p[2]], mix(st.shellLight, 0xe0d0a8, 0.4)); // setae / spines
    }
    lumpy(leg.m, 3, 1, 30 + i, 0.45);
  });

  rb.mirrorLR();
  // lateral eye clusters (both sides, painted onto the body after mirroring)
  for (const sx of [-1, 1]) for (let e = 0; e < 3; e++) body.dot([sx * (k(0.2) + e * VS), bodyY + k(0.06), k(0.72) - e * VS * 1.4], e === 0 ? 0x2a3038 : 0x0c0c10, VF.METAL);

  // ------------------------------------------------------------ story details
  if (st.arrows) {
    const b = rb.sc('body');
    for (const [x, z, ax, az] of [[0.12, -0.2, 0.4, -0.5], [-0.18, 0.1, -0.5, 0.2]] as const) {
      const base: M3 = [k(x), bodyY + k(0.11), k(z)];
      cap(b, base, [base[0] + k(ax) * 0.6, base[1] + k(0.55), base[2] + k(az) * 0.6], VS * 0.6, VS * 0.6, 0x8a6a40);
      for (let f = 0; f < 3; f++) b.dot([base[0] + k(ax) * 0.6 + (f - 1) * VS, base[1] + k(0.55) - f * VS, base[2] + k(az) * 0.6], f === 1 ? 0xe8e0d0 : 0xb03a2a);
    }
  }
  if (st.trap) {
    const l = rb.sc('leg_r4');
    const c: M3 = [-k(0.82), k(0.07), k(0.06 + 1.5 * 0.12 * -1.2)];
    for (let a = 0; a < Math.PI * 2; a += 0.12) l.dot([c[0] + Math.cos(a) * k(0.07), c[1], c[2] + Math.sin(a) * k(0.07)], 0x6a3a20, VF.METAL);
    for (let a = 0; a < Math.PI * 2; a += 0.5) l.dot([c[0] + Math.cos(a) * k(0.07), c[1] + VS, c[2] + Math.sin(a) * k(0.07)], 0x8a8a8e, VF.METAL);
    cap(l, [c[0] + k(0.07), c[1], c[2]], [c[0] + k(0.2), 0, c[2] - k(0.1)], VS * 0.5, VS * 0.5, 0x4a4a4e, VF.METAL); // dragging chain
  }
  if (st.matriarch && st.hd) brood(rb.sc('body'), k, bodyY);
  else if (st.matriarch) {
    // her young ride on her back — miniature scorpions clinging to the tergites
    const b = rb.sc('body');
    for (let n = 0; n < 7; n++) {
      const bx = (hash3(n, 1, 9) - 0.5) * k(0.4), bz = k(0.3) - n * k(0.13);
      const by = bodyY + k(0.13) - Math.max(0, n - 4) * k(0.01);
      const yc = 0xe8d8b0;
      ell(b, [bx, by + k(0.02), bz], [k(0.035), k(0.02), k(0.06)], yc);
      tube(b, [[bx, by + k(0.02), bz - k(0.06)], [bx, by + k(0.06), bz - k(0.1)], [bx, by + k(0.09), bz - k(0.06)]], () => VS * 0.6, yc);
      for (const sx of [-1, 1]) b.line([bx + sx * k(0.03), by + k(0.015), bz + k(0.02)], [bx + sx * k(0.07), by, bz + k(0.05)], yc);
    }
  }
  if (st.hd) for (const p of rb.parts) if (!/^leg_|^eye_/.test(p.name)) chitinTex(p.model, VS);
  for (const p of rb.parts) if (p.model.count > 6000) hollow(p.model, 3);
  realFinish(rb, 0.9);
  rb.sockM('back', 'body', [0, bodyY + k(0.14), -k(0.1)]);
  rb.sockM('stinger_tip', 'stinger', [0, tb[1] - k(0.16), tb[2] + k(0.28)]);
  rb.sockM('pincer_l_tip', 'pincer_l', [k(0.55), bodyY + k(0.03), k(1.66)]);
  rb.sockM('pincer_r_tip', 'pincer_r', [-k(0.55), bodyY + k(0.03), k(1.66)]);
  rb.sockM('head_top', 'body', [0, bodyY + k(0.16), k(0.56)]);
  return rb.build({ height: bodyY + k(1.12), radius: k(0.85), length: k(2.4), kind: 'scorpion', headY: bodyY });
}

export interface ScorpionOpts {
  alpha?: boolean;
  variant?: number;
}

const GIANT_VS = 1 / 36;

export function realGiantScorpionRig(o: ScorpionOpts = {}): RigSpec {
  const a = !!o.alpha;
  const v = (((o.variant ?? 0) % 3) + 3) % 3;
  if (a) {
    return realScorpionRig({
      name: 'giant_scorpion_alpha',
      vs: GIANT_VS,
      k: 1.3,
      shell: chitin(0x1a1614, 0x5a3a26, GIANT_VS, 13, { punct: 0.04, cell: 0.2 }),
      shellLight: 0x6a4a32,
      dark: 0x0e0a08,
      tailTip: 0x0a0806,
      telson: 0x6a2a14,
      scars: true,
      arrows: true,
      trap: true,
    });
  }
  // desert palette: ochre deathstalker, red-brown, fat-tailed with a black tail tip
  const pal = [
    { shell: chitin(0xa8743a, 0xd8a85a, GIANT_VS, 1, { cell: 0.2 }), light: 0xe0b870, dark: 0x5a3a1c, tip: 0x6a4420, tel: 0xc08a3a },
    { shell: chitin(0x7a3a1e, 0xb0602e, GIANT_VS, 2, { cell: 0.2 }), light: 0xc07a42, dark: 0x3a1a0c, tip: 0x3a1a0e, tel: 0x9a4a22 },
    { shell: chitin(0x8a6a3a, 0xb8945a, GIANT_VS, 3, { cell: 0.2 }), light: 0xc8a468, dark: 0x3a2a16, tip: 0x161210, tel: 0x2a1c12 },
  ][v];
  return realScorpionRig({
    name: `giant_scorpion_v${v}`,
    vs: GIANT_VS,
    k: 1,
    shell: pal.shell,
    shellLight: pal.light,
    dark: pal.dark,
    tailTip: pal.tip,
    telson: pal.tel,
    arrows: v === 0,
    trap: v === 1,
  });
}

/** Big Bertha: a colossal, scarred matriarch carrying her brood on her back */
export function realBigBerthaRig(): RigSpec {
  return realScorpionRig({
    name: 'big_bertha',
    vs: GIANT_VS,
    k: 1.85,
    shell: chitin(0x6a2a16, 0xa8502a, GIANT_VS, 17, { punct: 0.05, cell: 0.3 }),
    shellLight: 0xb8683a,
    dark: 0x2a0e06,
    tailTip: 0x1a0a06,
    telson: 0x8a2a12,
    matriarch: true,
    scars: true,
    arrows: true,
    hd: true,
  });
}
