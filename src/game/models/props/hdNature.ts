// HD desert nature (ASSET-AUDIT pass), authored on the final grid:
//  cactusHD(seed, kind, damage)  1/40 seeded generator. Saguaros with 11-14 ribs whose crests carry
//      felted areoles and spine clusters standing off the skin, arms that leave the trunk, elbow
//      and rise with domed tips, corky bark at the foot, white blossoms and red fruit on the crowns;
//      squat barrel cacti with hooked spines and a flower crown; prickly-pear bushes of flat oval
//      pads (a diamond lattice of areoles, tunas and flowers on the rims); organ-pipe clusters of
//      slender curving columns. Damage: 1 = an arm shot off (raw stub) + bullet holes, 2 = snapped
//      mid-height (pale flesh and the woody rib skeleton showing), 3 = a dried stump.
//  tumbleweedHD(seed)  1/48 tangle of thin curved twigs round a few stout stems.
//  cowSkullHD()        1/48 bleached longhorn skull half sunk in a sand drift: orbits, nasal
//      opening, sutures, cracked keratin-sheathed horns.
//  boneScatterHD(seed) 1/48 femur, curved ribs, a vertebra and a small coyote skull in the sand.
import { VoxelModel, VF, mix, mulRGB } from '../../../engine/voxel/VoxelModel';
import { RNG } from '../../../engine/math/rand';
import * as MT from '../materials';
import { fbm, n3, pick, ell, cap, tube, spline, h3, hollow, M, type Mat, type V3 } from '../hdkit';

const boneMat = (o: Parameters<typeof MT.boneMat>[0]) => M(MT.boneMat(o));
const rngOf = (seed: number, salt = 0) => new RNG(((seed + 1) * 2654435761 + salt * 97531) >>> 0);
const vsub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vdot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vlen = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const vnorm = (a: V3): V3 => {
  const l = vlen(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const vcross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export type CactusKind = 'saguaro' | 'barrel' | 'prickly' | 'organ';

// ---------------------------------------------------------------------- palettes
const SKIN = [0x2c4a22, 0x3a6230, 0x4c7a3a, 0x5e9046, 0x74a656, 0x8cbc6a];
const DRY = [0x5a5440, 0x786e50, 0x948860, 0xaa9c70];
const FLESH = [0xb8c890, 0xd0dca6, 0xe2eabc];
const WOODY = [0x4a3420, 0x6a4c2e, 0x8a6a44];
const AREOLE = 0xd8ccb0, SPINE = [0x8a6a4a, 0xd8c08a, 0xf2e2b4, 0xfff6dc];
const BARK = [0x5a4c3a, 0x766652, 0x8e7e66];

interface RibOpts {
  ribs: number;
  depth?: number;
  /** areole spacing along the stem (voxels), 0 = none */
  areole?: number;
  spineLen?: number;
  seed: number;
  dry?: number;
  barkTo?: number;
  /** domed tip at the last point */
  dome?: boolean;
  skin?: number[];
}

/**
 * Ribbed succulent stem along a polyline: every voxel finds its nearest point on the path, measures
 * its angle round the local axis and is inside if it lies within the rib-modulated radius. Ridges
 * read lighter, grooves are cut in and shaded, areoles sit on the crests with spine clusters
 * standing off the skin.
 */
export function ribbedStem(m: VoxelModel, pts: V3[], rad: (t: number) => number, o: RibOpts) {
  const segs: { a: V3; d: V3; L: number; s0: number }[] = [];
  let tot = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = vsub(pts[i], pts[i - 1]), L = vlen(d);
    segs.push({ a: pts[i - 1], d, L, s0: tot });
    tot += L;
  }
  const depth = o.depth ?? 0.16;
  const skin = o.skin ?? SKIN;
  const R = Math.max(rad(0), rad(0.5), rad(1)) + 2;
  let lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
  for (const p of pts) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], p[k] - R);
    hi[k] = Math.max(hi[k], p[k] + R);
  }
  const spines: [number, number, number, V3][] = [];
  for (let x = Math.floor(lo[0]); x <= Math.ceil(hi[0]); x++)
    for (let y = Math.floor(lo[1]); y <= Math.ceil(hi[1]); y++)
      for (let z = Math.floor(lo[2]); z <= Math.ceil(hi[2]); z++) {
        const p: V3 = [x + 0.5, y + 0.5, z + 0.5];
        let best = 1e9, bs = 0, bT: V3 = [0, 1, 0], bD: V3 = [0, 0, 0], bt = 0;
        for (const sg of segs) {
          const t = Math.max(0, Math.min(1, vdot(vsub(p, sg.a), sg.d) / (sg.L * sg.L || 1e-9)));
          const q: V3 = [sg.a[0] + sg.d[0] * t, sg.a[1] + sg.d[1] * t, sg.a[2] + sg.d[2] * t];
          const dv = vsub(p, q), dd = vlen(dv);
          if (dd < best) {
            best = dd;
            bs = sg.s0 + sg.L * t;
            bT = vnorm(sg.d);
            bD = dv;
            bt = t;
          }
        }
        const s = bs / tot;
        let r = rad(s);
        // dome over the tip (and under the base when the path starts in the air)
        const along = vdot(bD, bT);
        const end = bs >= tot - 1e-6 && along > 0;
        if (end && o.dome !== false) {
          const k = along / (r * 0.95);
          if (k >= 1) continue;
          r *= Math.sqrt(1 - k * k);
        } else if (end) continue;
        if (bs <= 1e-6 && along < 0) continue;
        void bt;
        // rib modulation round the local axis
        const ref: V3 = Math.abs(bT[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        const U = vnorm(vcross(bT, ref)), V = vcross(bT, U);
        const radial: V3 = vsub(bD, [bT[0] * along, bT[1] * along, bT[2] * along]);
        const th = Math.atan2(vdot(radial, V), vdot(radial, U));
        const ph = (((th / (Math.PI * 2)) * o.ribs) % 1 + 1) % 1; // 0 = crest (ribs run straight down the stem: long mesher runs)
        const crest = Math.cos(ph * Math.PI * 2); // 1 crest .. -1 groove
        const rr = r * (1 - depth * Math.pow(0.5 - 0.5 * crest, 0.8));
        const dist = vlen(radial);
        if (dist > rr) continue;
        // colour: ridges lighter, grooves darker, a soft vertical gradient and broad mottling
        const dry = (o.dry ?? 0) + (o.barkTo && p[1] < o.barkTo ? 0 : 0);
        let t = 0.4 + (crest > 0.35 ? 0.2 : crest < -0.45 ? -0.14 : 0.04) + (fbm(p[0] * 0.04, p[1] * 0.015, p[2] * 0.04, o.seed) > 0.3 ? 0.14 : 0) + s * 0.06;
        let c = pick(skin, t);
        if (dry > 0) c = mix(c, pick(DRY, t), dry);
        if (o.barkTo && p[1] < o.barkTo) {
          const k = (o.barkTo - p[1]) / o.barkTo;
          if (fbm(p[0] * 0.2, p[1] * 0.08, p[2] * 0.2, o.seed + 9) + k * 1.4 > 0.55) c = pick(BARK, 0.5 + n3(p[0] * 0.3, p[1] * 0.1, p[2] * 0.3, o.seed) * 0.6);
        }
        // areoles on the crests
        const surf = dist > rr - 1.2;
        const area = o.areole ?? 0;
        if (surf && area > 0 && crest > 0.82 && ((bs + Math.floor((th / (Math.PI * 2)) * o.ribs + 64) * area * 0.5) % area) < 1.1) {
          c = AREOLE;
          if (o.spineLen && h3(x, y, z) < 0.3) spines.push([x, y, z, vnorm(radial)]);
        }
        m.set(x, y, z, c);
      }
  // spine clusters: a fan of 1-3 needles standing off each areole
  for (const [x, y, z, n] of spines) {
    const L = o.spineLen!;
    for (let k = 1; k <= L; k++) {
      const px = Math.round(x + n[0] * k), py = Math.round(y + n[1] * k + (k > 1 ? 0.4 : 0)), pz = Math.round(z + n[2] * k);
      if (!m.has(px, py, pz)) m.set(px, py, pz, pick(SPINE, k === L ? 0.95 : 0.6 + h3(px, py, pz) * 0.3));
    }
  }
}

/** a five-petal blossom facing `n` at p, with a yellow heart */
function blossom(m: VoxelModel, p: V3, size: number, petal: number[], heart = 0xf0c440) {
  for (let x = -size - 1; x <= size + 1; x++)
    for (let z = -size - 1; z <= size + 1; z++) {
      const r = Math.hypot(x, z), th = Math.atan2(z, x);
      const pr = size * (0.55 + 0.45 * Math.abs(Math.cos(2.5 * th)));
      if (r > pr) continue;
      const y = Math.round(p[1] + r * 0.35);
      m.set(Math.round(p[0] + x), y, Math.round(p[2] + z), r < size * 0.3 ? heart : pick(petal, r / pr));
    }
  m.set(Math.round(p[0]), Math.round(p[1]) + 1, Math.round(p[2]), mulRGB(heart, 1.1));
}

/** bullet hole: a dark pit with a bruised, dried rim */
function bulletHole(m: VoxelModel, c: V3, n: V3) {
  for (let k = -1; k <= 3; k++) {
    const q: V3 = [c[0] - n[0] * k, c[1] - n[1] * k, c[2] - n[2] * k];
    for (const [dx, dy, dz] of [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]]) {
      const x = Math.round(q[0] + dx), y = Math.round(q[1] + dy), z = Math.round(q[2] + dz);
      if (k <= 0 && (dx || dy || dz)) {
        if (m.has(x, y, z)) m.set(x, y, z, k === 0 ? 0x5a5a32 : 0x7a7448);
      } else if (k >= 0 && !(dx && k > 1)) m.del(x, y, z);
    }
  }
}

/** snapped stem top: jagged rim, pale flesh, the woody rib skeleton showing */
function snapTop(m: VoxelModel, cx: number, cz: number, y: number, R: number, ribs: number, seed: number) {
  m.carveWhere((x, yy, z) => Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < R + 4 && yy > y + 2.5 * n3(x * 0.4, 0, z * 0.4, seed) + 1.5 * h3(x, 0, z));
  for (let x = Math.floor(cx - R - 2); x <= cx + R + 2; x++)
    for (let z = Math.floor(cz - R - 2); z <= cz + R + 2; z++) {
      let top = y + 6;
      while (top > y - 6 && !m.has(x, top, z)) top--;
      if (top <= y - 6) continue;
      const r = Math.hypot(x + 0.5 - cx, z + 0.5 - cz), th = Math.atan2(z + 0.5 - cz, x + 0.5 - cx);
      const rib = r > R * 0.55 && r < R * 0.8 && ((((th / (Math.PI * 2)) * ribs) % 1) + 1) % 1 < 0.3;
      m.set(x, top, z, rib ? pick(WOODY, h3(x, top, z)) : r > R - 1.5 ? 0x6a8a48 : pick(FLESH, h3(x, top, z)));
      if (rib && h3(x, 7, z) < 0.5) m.set(x, top + 1, z, WOODY[1]);
    }
}

function saguaro(seed: number, dmg: number) {
  const r = rngOf(seed, 11);
  const m = new VoxelModel('saguaro');
  const R = r.pick([8, 9, 9, 10]);
  const H = r.int(112, 150);
  const ribs = r.int(11, 14);
  const lean: V3 = [0, 0, 0]; // a saguaro stands plumb
  const cut = dmg >= 3 ? Math.round(H * 0.24) : dmg === 2 ? Math.round(H * 0.55) : H;
  const trunk: V3[] = spline([[0, 0, 0], [lean[0] * 0.3, H * 0.4, lean[2] * 0.3], [lean[0], H - R, lean[2]]], 4);
  const ro: RibOpts = { ribs, areole: 11, spineLen: 2, seed, barkTo: 10 + r.int(0, 8), dry: dmg >= 3 ? 0.65 : dmg === 2 ? 0.2 : 0 };
  ribbedStem(m, trunk, (t) => R * (1.06 - t * 0.12) * (t < 0.04 ? 1.05 : 1), ro);
  // arms: out, elbow, up
  const nArms = dmg >= 3 ? 0 : r.pick([0, 1, 2, 2, 2, 3, 3, 4]);
  const a0 = r.int(0, 3);
  for (let i = 0; i < Math.min(4, nArms); i++) {
    // arms leave on the four compass sides (axis-aligned stems mesh into long clean runs)
    const q = (a0 + (i === 1 ? 2 : i === 2 ? 1 : i === 3 ? 3 : 0)) % 4;
    const dx = [1, 0, -1, 0][q], dz = [0, 1, 0, -1][q];
    const ay = r.int(Math.round(H * 0.3), Math.round(H * 0.55));
    const ra = Math.max(5, R - r.int(2, 3));
    const out = R + ra + r.int(6, 12), up = r.int(22, 50);
    const shot = dmg === 1 && i === 0;
    const pts: V3[] = shot
      ? [[dx * (R - 3), ay, dz * (R - 3)], [dx * (R + 7), ay + 2, dz * (R + 7)]]
      : [[dx * (R - 3), ay, dz * (R - 3)], [dx * out, ay + 2, dz * out], [dx * out, ay + ra + 4 + up, dz * out]];
    if (!shot && ay + ra + 4 + up > cut + 8) continue;
    ribbedStem(m, pts, (t) => ra * (1 - t * 0.08), { ...ro, barkTo: 0, dome: !shot, seed: seed + i });
    if (shot) {
      const e = pts[1];
      for (let x = -ra - 1; x <= ra + 1; x++)
        for (let y = -ra - 1; y <= ra + 1; y++)
          for (let z = -ra - 1; z <= ra + 1; z++) {
            const px = Math.round(e[0] + x), py = Math.round(e[1] + y), pz = Math.round(e[2] + z);
            if (m.has(px, py, pz) && (x * dx + z * dz) > -0.5 && Math.hypot(x, y, z) < ra) m.set(px, py, pz, h3(px, py, pz) < 0.3 ? WOODY[1] : pick(FLESH, 0.4));
          }
    } else if (dmg === 0 && r.chance(0.55)) {
      const tip = pts[pts.length - 1];
      blossom(m, [tip[0], tip[1] + ra * 0.85, tip[2]], 2.6, [0xe8dcc8, 0xf6eede, 0xffffff]);
    }
  }
  if (cut < H) snapTop(m, lean[0] * (cut / H), lean[2] * (cut / H), cut, R, ribs, seed);
  else if (r.chance(0.7)) {
    // crown of blossoms and ripening fruit
    const n = r.int(3, 6);
    const top: V3 = [lean[0], H - R * 0.15, lean[2]];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r.next();
      const p: V3 = [top[0] + Math.cos(a) * R * 0.45, top[1] + 1, top[2] + Math.sin(a) * R * 0.45];
      if (i % 3 === 2) ell(m, p, [1.8, 2.4, 1.8], (x, y) => pick([0x8a1a2a, 0xb82a3a, 0xd84a5a], 0.4 + (y - p[1]) * 0.25));
      else blossom(m, p, 2.6, [0xe8dcc8, 0xf6eede, 0xffffff]);
    }
  }
  if (dmg === 1)
    for (let i = 0; i < 3; i++) {
      const y = r.int(20, Math.min(cut - 10, 80)), a = r.next() * Math.PI * 2;
      const n: V3 = [Math.cos(a), 0, Math.sin(a)];
      bulletHole(m, [n[0] * (R - 1) + lean[0] * (y / H), y, n[2] * (R - 1) + lean[2] * (y / H)], n);
    }
  return m;
}

function barrelCactus(seed: number, dmg: number) {
  const r = rngOf(seed, 21);
  const m = new VoxelModel('barrel_cactus');
  const R = r.int(12, 15);
  const H = Math.round(R * r.range(1.4, 2.0)) - (dmg >= 2 ? R : 0);
  const ribs = r.int(13, 15);
  const lean = r.range(-2, 2);
  // a fat barrel: radius bulges in the middle, domed crown
  ribbedStem(m, [[0, 0, 0], [0, Math.max(4, H - R * 0.7), 0]], (t) => R * (0.86 + Math.sin(Math.min(1, t * 1.1) * Math.PI) * 0.18), { ribs, depth: 0.2, areole: 8, spineLen: 2, seed, dry: dmg >= 2 ? 0.45 : 0, skin: [0x2a4a28, 0x3a6036, 0x4c7444, 0x5e8a52, 0x72a062, 0x88b474] });
  // hooked red spines are long: recolour the outer spine tips
  m.forEach((x, y, z, c) => {
    if (c === SPINE[3] || c === SPINE[2]) m.set(x, y, z, h3(x, y, z) < 0.5 ? 0xc84a32 : 0xe8a050);
  });
  if (dmg < 2) {
    const crown: V3 = [lean, H - R * 0.7 + R * 0.92, 0];
    const pet = r.pick([[0xc8901c, 0xf2c440, 0xffe080], [0xb83a2a, 0xe8584a, 0xff8a6a], [0xc8601c, 0xf08a3a, 0xffb070]]);
    const n = r.int(5, 8);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      blossom(m, [crown[0] + Math.cos(a) * R * 0.42, crown[1] - 1, crown[2] + Math.sin(a) * R * 0.42], 2.4, pet, 0xffe8a0);
    }
    for (let i = 0; i < 3; i++) ell(m, [crown[0] + r.range(-2, 2), crown[1], crown[2] + r.range(-2, 2)], [1.6, 2, 1.6], 0xf0d040);
  } else snapTop(m, lean * 0.5, 0, H - R * 0.5, R, ribs, seed);
  return m;
}

/** prickly pear: a bush of flat oval pads, each budding new pads from its rim */
function prickly(seed: number, dmg: number) {
  const r = rngOf(seed, 31);
  const m = new VoxelModel('prickly_pear');
  const PAD = [0x2e5a2a, 0x3e7036, 0x4e8444, 0x62985a, 0x7aac6c];
  const pads: { c: V3; u: V3; v: V3; w: V3; a: number; b: number }[] = [];
  const grow = (base: V3, dir: V3, depth: number) => {
    if (pads.length > (dmg >= 2 ? 4 : 10)) return;
    const a = r.range(9, 12) - depth * 0.6, b = a * r.range(0.72, 0.85);
    const v = vnorm(dir);
    const yaw = r.next() * Math.PI;
    let u = vnorm(vcross(v, [Math.cos(yaw), 0, Math.sin(yaw)]));
    if (!isFinite(u[0])) u = [1, 0, 0];
    const w = vnorm(vcross(u, v));
    const c: V3 = [base[0] + v[0] * a * 0.92, base[1] + v[1] * a * 0.92, base[2] + v[2] * a * 0.92];
    pads.push({ c, u, v, w, a, b });
    if (depth >= 3) return;
    const kids = depth === 0 ? 2 : r.int(1, 2);
    for (let i = 0; i < kids; i++) {
      const s = r.range(-1, 1);
      const rim: V3 = [c[0] + v[0] * a * 0.8 + u[0] * b * s * 0.6, c[1] + v[1] * a * 0.8 + u[1] * b * s * 0.6, c[2] + v[2] * a * 0.8 + u[2] * b * s * 0.6];
      const ss = s < 0 ? Math.min(-0.45, s) : Math.max(0.45, s); // buds lean out sideways: a spreading bush
      const nd = vnorm([v[0] * 0.7 + u[0] * ss * 1.1 + w[0] * r.range(-0.3, 0.3), v[1] * 0.7 + 0.32, v[2] * 0.7 + u[2] * ss * 1.1 + w[2] * r.range(-0.3, 0.3)]);
      grow(rim, nd, depth + 1);
    }
  };
  for (let i = 0; i < (dmg >= 2 ? 1 : r.int(2, 3)); i++) {
    const a = r.next() * Math.PI * 2;
    const tilt = r.range(0.35, 0.75);
    grow([Math.cos(a) * 4, 0, Math.sin(a) * 4], vnorm([Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)]), 0);
  }
  const TH = 2.3;
  for (const p of pads) {
    const R = Math.max(p.a, p.b) + 3;
    for (let x = Math.floor(p.c[0] - R); x <= p.c[0] + R; x++)
      for (let y = Math.floor(p.c[1] - R); y <= p.c[1] + R; y++)
        for (let z = Math.floor(p.c[2] - R); z <= p.c[2] + R; z++) {
          const d = vsub([x + 0.5, y + 0.5, z + 0.5], p.c);
          const pu = vdot(d, p.u) / p.b, pv = vdot(d, p.v) / p.a, pw = vdot(d, p.w);
          const e = pu * pu + pv * pv;
          if (e > 1 || Math.abs(pw) > TH * Math.sqrt(1 - e * 0.85)) continue;
          // diamond lattice of areoles on both faces
          const lu = pu * p.b / 3.6, lv = pv * p.a / 3.6;
          const ar = Math.abs(pw) > TH * Math.sqrt(1 - e * 0.85) - 1 && Math.abs(((lu + lv) % 2 + 2) % 2 - 1) < 0.16 && Math.abs(((lu - lv) % 2 + 2) % 2 - 1) < 0.16;
          const t = 0.45 + (1 - e) * 0.2 + pv * 0.12 + fbm(x * 0.08, y * 0.08, z * 0.08, seed) * 0.25;
          let c = ar ? AREOLE : e > 0.86 ? pick(PAD, 0.2) : pick(PAD, t);
          if (dmg >= 1) c = mix(c, pick(DRY, t), dmg >= 3 ? 0.6 : 0.15);
          m.set(x, y, z, c);
          if (ar && h3(x, y, z) < 0.6) {
            const sx = Math.round(x + p.w[0] * Math.sign(pw) * 1.4), sy = Math.round(y + p.w[1] * Math.sign(pw) * 1.4 + 0.5), sz = Math.round(z + p.w[2] * Math.sign(pw) * 1.4);
            if (!m.has(sx, sy, sz)) m.set(sx, sy, sz, SPINE[2]);
          }
        }
    // tunas and flowers along the top rim
    if (dmg === 0 && h3(p.c[0], p.c[1], p.c[2]) < 0.6) {
      const n = 1 + Math.floor(h3(p.c[1], p.c[0], 3) * 3);
      for (let i = 0; i < n; i++) {
        const s = (i - (n - 1) / 2) * 0.45;
        const q: V3 = [p.c[0] + p.v[0] * p.a * 0.95 + p.u[0] * p.b * s, p.c[1] + p.v[1] * p.a * 0.95 + p.u[1] * p.b * s + 1.5, p.c[2] + p.v[2] * p.a * 0.95 + p.u[2] * p.b * s];
        if ((i + pads.indexOf(p)) % 3 === 0) blossom(m, q, 2.2, [0xd8a01c, 0xf2c440, 0xffe080], 0x9ad040);
        else ell(m, q, [1.7, 2.4, 1.7], (x, y) => pick([0x6a1030, 0x9a1a44, 0xc8305a, 0xe85a7a], 0.4 + (y - q[1]) * 0.22));
      }
    }
  }
  return m;
}

function organ(seed: number, dmg: number) {
  const r = rngOf(seed, 41);
  const m = new VoxelModel('organ_pipe');
  const n = r.int(6, 10);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r.range(-0.3, 0.3), d = i === 0 ? 0 : r.range(5, 11);
    const rr = r.pick([5, 5.5, 6]);
    let H = i === 0 ? r.int(110, 130) : r.int(60, 115) - Math.round(d * 1.5);
    if (dmg >= 2) H = Math.round(H * (dmg === 3 ? 0.3 : 0.6));
    const bx = Math.cos(a) * d, bz = Math.sin(a) * d;
    const out = r.range(2, 5);
    const pts: V3[] = [[bx * 0.4, 0, bz * 0.4], [bx, 10, bz], [bx + Math.cos(a) * out * 0.4, H, bz + Math.sin(a) * out * 0.4]];
    ribbedStem(m, pts, (t) => rr * (1 - t * 0.1), { ribs: r.int(7, 8), areole: 10, spineLen: 1, seed: seed + i, dry: dmg >= 3 ? 0.6 : 0, dome: dmg < 2, skin: [0x2e4c2a, 0x3e6436, 0x507a44, 0x648e54, 0x7aa266, 0x92b67a] });
    const tip = pts[pts.length - 1];
    if (dmg >= 2) snapTop(m, tip[0], tip[2], Math.round(tip[1]) - 2, rr, 10, seed + i);
    else if (r.chance(0.4)) blossom(m, [tip[0], tip[1] + rr * 0.8, tip[2]], 2.2, [0xc8507a, 0xe87a9a, 0xffb0c8], 0xfff0c0);
  }
  return m;
}

export function cactusHD(seed = 0, kind: CactusKind = 'saguaro', damage = 0) {
  const m = kind === 'barrel' ? barrelCactus(seed, damage) : kind === 'prickly' ? prickly(seed, damage) : kind === 'organ' ? organ(seed, damage) : saguaro(seed, damage);
  m.carveWhere((_x, y) => y < 0);
  hollow(m, 2);
  return { model: m, voxelSize: 1 / 40 };
}

// ---------------------------------------------------------------------- tumbleweed
export function tumbleweedHD(seed = 0) {
  const r = rngOf(seed, 71);
  const m = new VoxelModel('tumbleweed');
  const R = 18;
  const TW = [0x5a3e22, 0x7a5a34, 0x9a7a4a, 0xb8986a, 0xd2b88a];
  const col: Mat = (x, y, z) => pick(TW, 0.5 + fbm(x * 0.15, y * 0.15, z * 0.15, seed) * 0.6 + (Math.hypot(x, y - R, z) > R * 0.85 ? 0.2 : 0));
  // a few stout stems radiating from the crown
  for (let i = 0; i < 7; i++) {
    const a = r.next() * Math.PI * 2, e = r.range(-1, 1);
    const d = vnorm([Math.cos(a) * Math.sqrt(1 - e * e), e * 0.85, Math.sin(a) * Math.sqrt(1 - e * e)]);
    const pts = spline([[0, R, 0], [d[0] * R * 0.5 + r.range(-2, 2), R + d[1] * R * 0.5, d[2] * R * 0.5 + r.range(-2, 2)], [d[0] * R * 0.92, R + d[1] * R * 0.85, d[2] * R * 0.92]], 4);
    tube(m, pts, (t) => 1.3 - t * 0.6, col);
  }
  // the tangle: wandering arcs hugging the shell
  for (let i = 0; i < 26; i++) {
    const n = vnorm([r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)]);
    const u = vnorm(vcross(n, [r.range(-1, 1), 1, r.range(-1, 1)])), v = vcross(n, u);
    const a0 = r.next() * Math.PI * 2, span = r.range(1.4, 3.2), rad = R * r.range(0.62, 0.98);
    const pts: V3[] = [];
    for (let k = 0; k <= 10; k++) {
      const a = a0 + (span * k) / 10, wob = 1 + Math.sin(k * 1.7 + i) * 0.06;
      pts.push([(Math.cos(a) * u[0] + Math.sin(a) * v[0]) * rad * wob, R + (Math.cos(a) * u[1] + Math.sin(a) * v[1]) * rad * wob * 0.86, (Math.cos(a) * u[2] + Math.sin(a) * v[2]) * rad * wob]);
    }
    tube(m, pts, () => 0.62, col);
  }
  m.carveWhere((_x, y) => y < 0);
  return { model: m, voxelSize: 1 / 48 };
}

// ---------------------------------------------------------------------- bones
const SUTURE = 0x7a5a3a, SOCKET = 0x3a2416;
/** longhorn skull in its own frame (faces +Z, snout down-forward, origin under the poll) */
function skullBody(m: VoxelModel, B: Mat, H: Mat) {
  // cranium (poll) and the long face
  ell(m, [0, 12, -6], [10, 7.5, 7.5], B);
  tube(m, [[0, 11, -2], [0, 9, 8], [0, 6.5, 18]], (t) => 8.2 - t * 3.6, B);
  ell(m, [0, 5.5, 20], [4.6, 3.6, 3.6], B); // premaxilla
  // orbit rims standing proud at the sides, deep sockets
  for (const sx of [1, -1]) {
    ell(m, [sx * 8, 11, 1], [3.6, 3.8, 3.8], B);
    ell(m, [sx * 9, 11, 2], [2.6, 2.8, 2.4], SOCKET);
    for (const [x, y, z] of [[9, 11, 3], [9, 12, 3], [10, 11, 2], [10, 12, 2], [9, 10, 3]] as V3[]) m.del(sx > 0 ? x : -1 - x, y, z);
    // temporal hollow behind the orbit
    ell(m, [sx * 9.5, 10, -5], [2, 3, 3], (x, y, z) => mulRGB(B(x, y, z), 0.8));
  }
  // nasal opening and the long nasal bones
  ell(m, [0, 6.5, 22.5], [2.6, 2.4, 2.4], SOCKET);
  for (let z = 18; z <= 24; z++) for (let x = -2; x <= 1; x++) for (let y = 5; y <= 8; y++) if (Math.hypot(x + 0.5, (y - 6.5) * 1.2) < 2.2) m.del(x, y, z);
  for (let z = 0; z <= 16; z++) m.set(0, Math.round(11.5 - z * 0.25) + 3, z, SUTURE).set(-1, Math.round(11.5 - z * 0.25) + 3, z, SUTURE);
  // a zigzag suture across the poll
  for (let x = -8; x <= 7; x++) {
    const z = -2 + ((x & 3) < 2 ? 0 : 1);
    let y = 22;
    while (y > 0 && !m.has(x, y, z)) y--;
    if (y > 0) m.set(x, y, z, SUTURE);
  }
  // longhorn cores sheathed in keratin, out then up and forward, darkening to the tips
  for (const sx of [1, -1]) {
    const pts = spline([[sx * 8, 15, -9], [sx * 16, 16, -9], [sx * 25, 18, -6], [sx * 31, 23, -2], [sx * 33, 28, 2]], 6);
    tube(m, pts, (t) => 3.4 - t * 2.6, (x, y, z) => {
      const t = Math.min(1, Math.abs(x) / 33);
      const c = H(x, y, z);
      // growth rings near the base, dark tips
      if (t < 0.45 && ((Math.abs(x) * 0.9) % 3) < 0.6) return mulRGB(c, 0.86);
      return mix(c, 0x3a3028, Math.max(0, (t - 0.7) / 0.3) * 0.85);
    });
  }
}

/** rotate a model about the origin (x, then z, then y), sampled back onto the grid */
function rotated(src: VoxelModel, rx: number, rz: number, ry: number, name: string) {
  const out = new VoxelModel(name);
  const b = src.bounds();
  const R = Math.ceil(Math.max(Math.abs(b.minX), Math.abs(b.maxX + 1), Math.abs(b.minY), Math.abs(b.maxY + 1), Math.abs(b.minZ), Math.abs(b.maxZ + 1)) * 1.05) + 1;
  const cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz), cy = Math.cos(ry), sy = Math.sin(ry);
  for (let x = -R; x <= R; x++)
    for (let y = -R; y <= R; y++)
      for (let z = -R; z <= R; z++) {
        // inverse rotation: undo y, then z, then x
        let px = x + 0.5, py = y + 0.5, pz = z + 0.5;
        [px, pz] = [px * cy - pz * sy, px * sy + pz * cy];
        [px, py] = [px * cz + py * sz, -px * sz + py * cz];
        [py, pz] = [py * cx + pz * sx, -py * sx + pz * cx];
        const v = src.get(Math.floor(px), Math.floor(py), Math.floor(pz));
        if (v !== undefined) out.set(x, y, z, v & 0xffffff, v >>> 24);
      }
  return out;
}

const SAND = [0x8a6438, 0xa47a48, 0xbc9258, 0xd0a86c];
function sandMound(m: VoxelModel, cx: number, cz: number, rx: number, rz: number, h: number, seed: number) {
  for (let x = Math.floor(cx - rx * 1.3); x <= cx + rx * 1.3; x++)
    for (let z = Math.floor(cz - rz); z <= cz + rz; z++) {
      const lx = (x + 0.5 - cx) / (x > cx ? rx * 1.3 : rx), lz = (z + 0.5 - cz) / rz;
      const d = lx * lx + lz * lz;
      if (d > 1) continue;
      const top = Math.round(h * Math.pow(1 - d, 1.4) + n3(x * 0.2, 0, z * 0.2, seed) * 0.8);
      for (let y = 0; y < top; y++) if (!m.has(x, y, z)) m.set(x, y, z, pick(SAND, 0.35 + (y / Math.max(1, top)) * 0.5 + (((x + z * 0.3) % 5) < 1 ? 0.15 : 0)));
    }
}

export function cowSkullHD() {
  const B = boneMat({ seed: 4, along: 'z', porous: 0.45, cracks: 0.5 });
  const Hm = boneMat({ seed: 7, along: 'x', tones: [0x6a5a48, 0x9a8a72, 0xbcae94, 0xd4c8b0, 0xe8dcc6], porous: 0.2, cracks: 0.6 });
  const src = new VoxelModel('skull_src');
  skullBody(src, B, Hm);
  // shift so the rotation pivots round the skull's middle, then lay it in the sand tilted
  const mid = new VoxelModel('skull_mid');
  src.forEach((x, y, z, c, f) => mid.set(x, y - 10, z - 4, c, f));
  const rot = rotated(mid, 0.22, 0.12, 0.5, 'skull_rot');
  const m = new VoxelModel('skull_cow');
  rot.forEach((x, y, z, c, f) => m.set(x, y + 6, z, c, f));
  m.carveWhere((_x, y) => y < 0);
  sandMound(m, 0, 0, 16, 14, 4, 3);
  hollow(m, 2);
  return { model: m, voxelSize: 1 / 48 };
}

export function boneScatterHD(seed = 0) {
  const r = rngOf(seed, 101);
  const m = new VoxelModel('bone_scatter');
  const B = boneMat({ seed: seed + 2, along: 'x', porous: 0.5, cracks: 0.45 });
  // femur: shaft with a ball head, a neck and twin condyles
  const fa = r.next() * Math.PI, fx = Math.cos(fa), fz = Math.sin(fa);
  const L = 22;
  tube(m, [[-fx * L, 2.2, -fz * L], [fx * L, 2.2, fz * L]], (t) => 2.1 + Math.abs(t - 0.5) * 1.2, B);
  ell(m, [fx * (L + 3), 3.4, fz * (L + 3)], [3.4, 3.2, 3.4], B);
  for (const s of [1, -1]) ell(m, [-fx * (L + 1) - fz * s * 2.4, 3, -fz * (L + 1) + fx * s * 2.4], [2.8, 2.8, 2.8], B);
  // curved ribs lying in an arc
  for (let i = 0; i < 4; i++) {
    const ox = r.range(-22, 22), oz = r.range(8, 22) * (i & 1 ? 1 : -1), a = r.next() * Math.PI;
    const pts: V3[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, bend = Math.sin(t * Math.PI) * 5;
      pts.push([ox + Math.cos(a) * (t - 0.5) * 26 - Math.sin(a) * bend, 1 + Math.sin(t * Math.PI) * 2.2, oz + Math.sin(a) * (t - 0.5) * 26 + Math.cos(a) * bend]);
    }
    tube(m, pts, (t) => 1.2 - t * 0.4, B);
  }
  // a vertebra: body, spinous and transverse processes
  const vx = r.range(-16, 16), vz = r.range(-14, 14);
  ell(m, [vx, 3, vz], [3.2, 3, 3.6], B);
  tube(m, [[vx, 5, vz], [vx, 10, vz - 2]], (t) => 1.5 - t * 0.7, B);
  tube(m, [[vx - 6, 4, vz], [vx + 6, 4, vz]], (t) => 1.1, B);
  ell(m, [vx, 4.5, vz + 1.5], [1.4, 1.4, 2.4], SOCKET);
  // a small coyote skull: cranium, tapered snout, sockets, a row of teeth
  const sx = r.range(-14, 14), sz = r.range(-18, 18), sa = r.next() * Math.PI * 2;
  const ca = Math.cos(sa), sa2 = Math.sin(sa);
  const P = (u: number, y: number, w: number): V3 => [sx + ca * w - sa2 * u, y, sz + sa2 * w + ca * u];
  ell(m, P(0, 5.5, 0), [6, 5, 6], B);
  tube(m, [P(0, 5, 3), P(0, 3.6, 13)], (t) => 4 - t * 2.2, B);
  for (const s of [1, -1]) ell(m, P(s * 3.6, 6.5, 4.5), [1.8, 1.8, 1.8], SOCKET);
  for (let k = 0; k < 6; k++) for (const s of [1, -1]) m.set(Math.round(P(s * (2.2 - k * 0.2), 1.6, 6 + k * 1.2)[0]), 1, Math.round(P(s * (2.2 - k * 0.2), 1.6, 6 + k * 1.2)[2]), 0xfff6e2);
  m.carveWhere((_x, y) => y < 0);
  sandMound(m, 0, 0, 22, 18, 2, seed);
  return { model: m, voxelSize: 1 / 48 };
}
