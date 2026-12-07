// Bomb scarab (Tick-Tock) and golden scarab (+ alphas): sacred scarabs (Scarabaeus sacer) built true to
// the insect on the critter kit (enemies/critterKit.ts) and the SDF kit (enemies/sdf.ts).
//  - Head: a flat shovel whose clypeus carries the rake of six teeth (four in front, one on each
//    gena), transverse wrinkles following its margin, a vertex ridge, modelled eyes split by the
//    canthus, lamellate antennae (a three-plate club, antenna_l / antenna_r), maxillary palps (jaw).
//  - Pronotum: broad and convex, granulated, a fine midline, crenulate lateral margins.
//  - Elytra (wing_l / wing_r): open shells hinged at the suture so they can lift, each with seven
//    punctate striae converging to the apex (real grooves), lit intervals, a pale epipleural rim.
//  - Underside: thorax, banded ventrites, the pygidium below the elytral apex, a fringe of setae.
//  - Legs: digging fore legs with a broad four-toothed tibia and no tarsus (as in the real insect),
//    long slender mid and hind legs with curved tibiae, spurs, setal fringes, five-segment tarsi and
//    paired claws.
//   bomb: a blue-black scarab carrying a cast-iron fuse bomb (cast seam, riveted straps, a threaded
//         brass collar, a brass clock dial with modelled hands), the wind-up key (key) and a lit jute
//         fuse (fuse), strapped on with a leather girth band. Alpha: crimson-black, scarred, two
//         smaller bombs lashed beside the big one.
//   golden: a living jewel of hammered gold, the striae engraved; the alpha drags a burlap sack
//         (sack) of minted coins, some spilling from a tear.
// Rig: body (root) > head > jaw, antenna_l / antenna_r; body > wing_l / wing_r;
// body > leg_l1..3 / leg_r1..3; body > bomb > key, fuse | body > sack.
import type { RigSpec } from '../../../engine/voxel/Rig';
import { VF } from '../enemies/real/sculpt';
import { CB, R5, eyePaint, eyeFlags, boxOf, pebble, type Iris } from '../enemies/critterKit';
import { type F, type V, type Ramp, ellF, capF, smin, smax, Un, tone, tex, frac, clamp, add, sub, mul, nrm, dot, hammer, punct, weave, boxAround, L3 } from '../enemies/sdf';
import { chainF, around } from '../cave/kit';

export interface BeetleOpts {
  alpha?: boolean;
  variant?: number;
}

const VS = 1 / 80, HVS = 1 / 120, LVS = 1 / 96;

interface Look { shell: Ramp; leg: Ramp; under: Ramp; seta: number; iris: Iris; gold: boolean; scars: boolean }
const DARK_EYE: Iris = { lt: 0x6a5a4a, base: 0x34281e, dk: 0x120c08, pupil: 0x060404 };
const BOMB: Look = { shell: R5(0x7a8eb2, 0x52648a, 0x323e5a, 0x1e263a, 0x0e121e), leg: R5(0x6a6e7c, 0x464a56, 0x2c2e38, 0x1c1e24, 0x0c0d10), under: R5(0x5e6270, 0x40444e, 0x2a2c34, 0x1a1c22, 0x0c0c10), seta: 0x9a5a32, iris: DARK_EYE, gold: false, scars: false };
const BOMB_A: Look = { shell: R5(0xc07a5e, 0x8c4632, 0x5a2618, 0x381610, 0x1c0a06), leg: R5(0x6a4c44, 0x4a322c, 0x30201c, 0x201412, 0x100a08), under: R5(0x5e4440, 0x42302c, 0x2c1e1c, 0x1c1210, 0x0e0808), seta: 0xa8603a, iris: { lt: 0xd84a2a, base: 0x8a1e12, dk: 0x3a0806, pupil: 0x060202 }, gold: false, scars: true };
const GOLD: Look = { shell: R5(0xfff2b0, 0xf6d06a, 0xdca838, 0xac781c, 0x6c460c), leg: R5(0xf0c070, 0xca9240, 0x9c6a24, 0x704814, 0x422a08), under: R5(0xe0b060, 0xb88838, 0x8c6020, 0x644012, 0x3a2408), seta: 0xfff0b0, iris: { lt: 0x6ab4e8, base: 0x1e5aa8, dk: 0x0a2450, pupil: 0x040810 }, gold: true, scars: false };
const IRON = R5(0x7a7e86, 0x585c64, 0x3c3f46, 0x282a30, 0x141519);
const BRASS = R5(0xffe4a0, 0xf0c060, 0xcc9a34, 0x96681a, 0x5a3c0a);
const LEATH = R5(0xc89068, 0xa06a46, 0x7a4c2e, 0x56341e, 0x321e10);
const JUTE = R5(0xe8d29a, 0xccb078, 0xa88c58, 0x7c663c, 0x4c3e24);
const BURLAP = R5(0xd8be8a, 0xbca06a, 0x9a804e, 0x725c36, 0x463822);
const RUST = 0x8a4a2a, GLASS = 0xe8f0e4, SPARK = 0xffe08a, EMBER = 0xff8a2a;

interface ScarabSpec { name: string; look: Look; L: number; bomb?: 'small' | 'alpha'; sack?: boolean }

function scarabRig(S: ScarabSpec): RigSpec {
  const L = S.L;
  const u = (k: number) => k * L;
  const P = S.look;
  const cb = new CB(S.name, VS);
  const BY = u(0.3);
  const metalSet = new Set<number>([...Object.values(P.shell), ...Object.values(P.leg), ...Object.values(IRON), ...Object.values(BRASS), GLASS]);
  if (P.gold) for (const c of Object.values(P.under)) metalSet.add(c);
  const eyeFl = eyeFlags(P.iris);
  const eyeSet = new Set([P.iris.lt, P.iris.base, P.iris.dk, P.iris.pupil, 0xfff8ee]);
  const flags = (c: number) => (eyeSet.has(c) ? eyeFl(c) : c === SPARK ? VF.SOLID | VF.GLOW : c === EMBER ? VF.SOLID | VF.EMISSIVE : metalSet.has(c) ? VF.SOLID | VF.METAL : 0);
  /** chitin surface: punctures on a grid, or hammered gold */
  const chit = (R: Ramp, x: number, y: number, z: number, n: V, vs: number, p = 4) => {
    const c = tone(R, n, 0.1);
    if (P.gold) return hammer(R, c, x, y, z, n, vs * 4.5);
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    const [a, b] = ay > ax && ay > az ? [x, z] : ax > az ? [z, y] : [x, y];
    return punct(a, b, vs, p) ? tex(R, c, 1) : c;
  };

  // ================================================================ body: pronotum, thorax, abdomen, pygidium
  cb.p('body', undefined, [0, BY, 0]);
  const PC: V = [0, BY + u(0.035), u(0.16)], PR: V = [u(0.275), u(0.13), u(0.15)];
  const notch = ellF([0, BY + u(0.03), u(0.335)], [u(0.135), u(0.12), u(0.075)]);
  const pron: F = (x, y, z) => smax(smax(ellF(PC, PR)(x, y, z), (PC[1] - PR[1] * 0.4) - y, 0.01), -notch(x, y, z), 0.012);
  const thorax = ellF([0, BY - u(0.03), u(0.06)], [u(0.19), u(0.085), u(0.15)]);
  const abdo = ellF([0, BY - u(0.02), -u(0.13)], [u(0.245), u(0.1), u(0.3)]);
  const pyg = ellF([0, BY - u(0.02), -u(0.42)], [u(0.12), u(0.06), u(0.05)]);
  const girth = S.bomb ? (x: number, y: number, z: number) => Math.max(Math.abs(z - u(0.015)) - u(0.022), Math.hypot(x / (u(0.27) + 0.008), (y - BY - u(0.0)) / (u(0.16) + 0.008)) - 1) * 0.05 : null;
  const bodyF: F = (x, y, z) => {
    let d = Un(0.02, [thorax, abdo])(x, y, z);
    d = smax(d, y - BY - u(0.07), 0.01);
    d = Math.min(d, smin(pron(x, y, z), d, 0.008), pyg(x, y, z));
    if (girth) d = Math.min(d, Math.max(girth(x, y, z), -Math.min(pron(x, y, z) - 0.002, Un(0.02, [thorax, abdo])(x, y, z) - 0.002) - 0.006));
    return d;
  };
  cb.rast('body', [[-u(0.32), BY - u(0.16), -u(0.5)], [u(0.32), BY + u(0.2), u(0.36)]], bodyF, (x, y, z, n) => {
    if (girth && girth(x, y, z) < 0.003 && pron(x, y, z) > -0.002) {
      const c = tone(LEATH, n, 0.1);
      return Math.abs(Math.abs(z - u(0.015)) - u(0.016)) < VS * 0.6 ? LEATH.lt : tex(LEATH, c, frac((x + y) / (VS * 4)) < 0.2 ? 1 : 0);
    }
    if (pron(x, y, z) < 0.003 && y > BY - u(0.02)) {
      // pronotum: granulated (or hammered), a fine midline, crenulate margins
      const c = tone(P.shell, n, 0.1);
      const lx = x / PR[0], ly = (y - PC[1]) / PR[1], lz = (z - PC[2]) / PR[2];
      if (lx * lx + lz * lz > 0.82 && ly < 0.25) return frac(z / (VS * 2.5)) < 0.45 ? tex(P.shell, c, 1) : tex(P.shell, c, 2);
      if (Math.abs(x) < VS * 0.6 && ly > 0.5) return tex(P.shell, c, 1);
      if (P.gold) return hammer(P.shell, c, x, y, z, n, VS * 4.5);
      return tex(P.shell, c, pebble(x, z, VS, 2, 2));
    }
    if (pyg(x, y, z) < 0.003 && z < -u(0.38)) return chit(P.shell, x, y, z, n, VS);
    // underside: banded ventrites, a fringe of setae along the sides
    const c = tone(P.under, n, 0.2);
    if (n[1] > -0.3 && y > BY - u(0.05) && Math.abs(x) > u(0.17)) return frac(z / (VS * 2)) < 0.5 ? P.seta : tex(P.under, c, 1);
    if (z < u(0.0)) return frac((z + 1) / u(0.06)) < 0.18 ? tex(P.under, c, 3) : chit(P.under, x, y, z, n, VS, 3);
    return chit(P.under, x, y, z, n, VS, 3);
  }, flags);

  // ================================================================ elytra (open shells hinged at the suture)
  const EC: V = [0, BY + u(0.035), -u(0.13)], ER: V = [u(0.275), u(0.175), u(0.33)];
  const TH = Math.max(VS * 2.3, u(0.03));
  const striaPhi = [0, 1, 2, 3, 4, 5, 6].map((i) => 0.11 + i * 0.205);
  const phiOf = (x: number, y: number) => Math.atan2(Math.abs(x), y - EC[1] + u(0.02));
  const striaD = (x: number, y: number) => {
    const ph = phiOf(x, y), r = Math.hypot(x, y - EC[1] + u(0.02));
    return Math.min(...striaPhi.map((p) => Math.abs(ph - p))) * r;
  };
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'wing_l' : 'wing_r';
    cb.p(nm, 'body', [s * VS, BY + u(0.12), u(0.03)]);
    const outer = ellF(EC, ER);
    const inner = ellF(add(EC, [0, -0.004, 0]), [ER[0] - TH, ER[1] - TH, ER[2] - TH]);
    const scarLines = P.scars ? [0, 1, 2, 3].map((k) => [-u(0.32) + k * u(0.13), 0.6 + k * 0.17]) : [];
    const elF: F = (x, y, z) => {
      const X = x * s;
      let d = smax(outer(X, y, z), -inner(X, y, z), 0.004);
      d = Math.max(d, VS * 0.35 - X, EC[1] - ER[1] * 0.55 - y, z - u(0.04));
      if (d < VS * 1.5 && outer(X, y, z) > -VS * 1.2 && striaD(X, y) < VS * 0.6 && z < u(0.0) && z > -u(0.42)) d += VS * 0.5;
      return d;
    };
    cb.rast(nm, mirBox([[0, EC[1] - ER[1], EC[2] - ER[2] - 0.01], [ER[0] + 0.01, EC[1] + ER[1] + 0.01, u(0.06)]], s), elF, (x, y, z, n) => {
      const X = x * s, N: V = [n[0] * s, n[1], n[2]];
      if (outer(X, y, z) < -VS * 1.4) return P.under.dk; // the inner face
      const c = tone(P.shell, N, 0.1);
      if (y < EC[1] - ER[1] * 0.38) return tex(P.shell, c, 2); // the pale epipleural rim
      if (X < VS * 1.4) return tex(P.shell, c, 1); // the suture
      for (const [z0, a] of scarLines) if (Math.abs(z - z0 - (X - u(0.1)) * a) < VS * 0.7 && X > u(0.05) && X < u(0.24)) return P.shell.hi;
      if (striaD(X, y) < VS * 0.6 && z < u(0.0)) return frac(z / (VS * 3)) < 0.35 ? P.shell.dk : tex(P.shell, c, 3); // punctate striae
      if (striaD(X, y) < VS * 1.5 && phiOf(X, y) > 0) return P.gold ? hammer(P.shell, c, X, y, z, N, VS * 4) : tex(P.shell, c, 2);
      return P.gold ? hammer(P.shell, c, X, y, z, N, VS * 4.5) : c;
    }, flags);
  }

  // ================================================================ head: the rake, eyes, antennae, palps
  const HP: V = [0, BY + u(0.0), u(0.3)];
  cb.p('head', 'body', HP, HVS);
  const HC: V = [0, BY - u(0.005), u(0.365)];
  const shovel: F = (x, y, z) => {
    const q = sub([x, y, z], HC);
    const rho = Math.hypot(q[0] / u(0.175), Math.max(0, q[2]) / u(0.11), Math.min(0, q[2]) / u(0.07));
    const thick = u(0.036) * Math.sqrt(Math.max(0.05, 1 - rho * rho)) + u(0.006);
    return Math.max((rho - 1) * u(0.08), Math.abs(q[1] - u(0.01) * (1 - rho)) - thick);
  };
  const vertex = ellF([0, BY + u(0.02), u(0.335)], [u(0.11), u(0.035), u(0.05)]);
  const teeth: F[] = [];
  for (const a of [-0.62, -0.2, 0.2, 0.62]) {
    const b: V = add(HC, [Math.sin(a) * u(0.15), -u(0.005), Math.cos(a) * u(0.092)]);
    teeth.push(capF(b, add(b, [Math.sin(a) * u(0.045), -u(0.004), Math.cos(a) * u(0.04)]), u(0.022), u(0.004)));
  }
  for (const s of [1, -1]) {
    const b: V = [s * u(0.165), BY - u(0.005), u(0.34)];
    teeth.push(capF(b, add(b, [s * u(0.055), -u(0.002), u(0.012)]), u(0.02), u(0.004))); // genal teeth
  }
  const EYE = [1, -1].map((s) => ({ c: [s * u(0.152), BY + u(0.004), u(0.305)] as V, r: u(0.03), s }));
  const headF: F = (x, y, z) => {
    let d = smin(shovel(x, y, z), vertex(x, y, z), 0.01);
    for (const t of teeth) d = smin(d, t(x, y, z), 0.004);
    for (const e of EYE) d = smin(d, ellF(add(e.c, [-e.s * u(0.02), 0, u(0.01)]), [u(0.03), u(0.028), u(0.034)])(x, y, z), 0.006);
    return d;
  };
  cb.rast('head', [[-u(0.25), BY - u(0.07), u(0.24)], [u(0.25), BY + u(0.08), u(0.53)]], headF, (x, y, z, n) => {
    const c = tone(P.shell, n, P.gold ? -0.06 : 0.12);
    for (const t of teeth) if (t(x, y, z) < 0.002) return n[1] > 0.3 ? tex(P.shell, c, 2) : c;
    if (vertex(x, y, z) < 0.002 && y > BY + u(0.035)) return Math.abs(z - u(0.34)) < HVS ? tex(P.shell, c, 2) : chit(P.shell, x, y, z, n, HVS); // the vertex ridge
    if (n[1] < -0.3) return tone(P.under, n, 0.2);
    // the clypeus: transverse wrinkles following its margin
    const q = sub([x, y, z], HC);
    const rho = Math.hypot(q[0] / u(0.175), Math.max(0, q[2]) / u(0.11), Math.min(0, q[2]) / u(0.07));
    if (rho > 0.9) return tex(P.shell, c, 1);
    if (P.gold) return hammer(P.shell, c, x, y, z, n, HVS * 5);
    return frac(rho * u(0.11) / (HVS * 3)) < 0.28 ? tex(P.shell, c, 1) : c;
  }, flags);
  for (const e of EYE) cb.rast('head', boxAround(e.c, e.r * 1.25), ellF(e.c, [e.r, e.r * 0.9, e.r]), eyePaint(e.c, e.r, [e.s, 0.2, 0.25], P.iris, { catchSide: -e.s, pupil: 0.3 }), flags);
  // the canthus splitting each eye
  for (const e of EYE) cb.rast('head', boxAround(e.c, e.r * 1.3), (x, y, z) => Math.max(Math.abs(y - e.c[1]) - HVS * 0.6, Math.hypot(x - e.c[0], z - e.c[2] + u(0.005)) - e.r * 1.05, e.s * (e.c[0] - x) - e.r * 0.1), (_x, _y, _z, n) => tone(P.shell, n, 0.1), flags);

  // ---- jaw: maxillary palps under the clypeus
  cb.p('jaw', 'head', [0, BY - u(0.04), u(0.4)], HVS);
  const palps = [1, -1].map((s) => chainF([[s * u(0.06), BY - u(0.04), u(0.39)], [s * u(0.09), BY - u(0.06), u(0.43)], [s * u(0.1), BY - u(0.075), u(0.47)]], [u(0.012), u(0.01), u(0.008)], 0.003, 1.15));
  cb.rast('jaw', [[-u(0.14), BY - u(0.1), u(0.35)], [u(0.14), BY - u(0.02), u(0.5)]], (x, y, z) => Math.min(...palps.map((p) => p.f(x, y, z))), (x, y, z, n) => {
    const [, along] = palps[x > 0 ? 0 : 1].at(x, y, z);
    return frac(along / (HVS * 3)) < 0.3 ? P.leg.sh : tone(P.leg, n, 0.15);
  }, flags);

  // ---- antennae: a short shaft and a club of three lamellae
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'antenna_l' : 'antenna_r';
    const a0: V = [s * u(0.11), BY - u(0.02), u(0.4)], a1: V = [s * u(0.16), BY - u(0.005), u(0.44)];
    cb.p(nm, 'head', a0, HVS);
    const shaft = chainF([a0, L3(a0, a1, 0.5), a1], [u(0.008), u(0.007), u(0.008)], 0.002, 1.2);
    const plates = [0, 1, 2].map((k) => {
      const c: V = add(a1, [s * u(0.02), u(0.006) + (k - 1) * u(0.012), u(0.022)]);
      return ellF(c, [u(0.024), u(0.005), u(0.03)], [0.2 * (k - 1), s * 0.4, 0]);
    });
    cb.rast(nm, boxOf([a0, a1, add(a1, [s * u(0.05), 0, u(0.06)])], u(0.05)), (x, y, z) => Math.min(shaft.f(x, y, z), ...plates.map((p) => p(x, y, z))), (x, y, z, n) => {
      for (const p of plates) if (p(x, y, z) < 0.002) return n[1] > 0.3 ? P.seta : tone(P.leg, n, 0.3);
      return tone(P.leg, n, 0.15);
    }, flags);
  }

  // ================================================================ legs
  for (const s of [1, -1]) {
    const nm = s > 0 ? 'l' : 'r';
    const M = (p: V): V => [p[0] * s, p[1], p[2]];
    const defs: { hip: V; J: V[]; R: number[]; fore?: boolean }[] = [
      { hip: [u(0.1), BY - u(0.06), u(0.2)], J: [[u(0.1), BY - u(0.06), u(0.2)], [u(0.17), BY - u(0.07), u(0.25)], [u(0.27), BY - u(0.07), u(0.31)], [u(0.335), u(0.025), u(0.46)]], R: [u(0.042), u(0.04), u(0.034), u(0.03)], fore: true },
      { hip: [u(0.13), BY - u(0.08), u(0.04)], J: [[u(0.13), BY - u(0.08), u(0.04)], [u(0.2), BY - u(0.07), u(0.04)], [u(0.33), BY - u(0.045), u(0.03)], [u(0.4), u(0.1), -u(0.0)], [u(0.445), u(0.035), -u(0.02)], [u(0.52), u(0.004), -u(0.05)]], R: [u(0.036), u(0.034), u(0.026), u(0.019), u(0.016), u(0.009)] },
      { hip: [u(0.12), BY - u(0.08), -u(0.08)], J: [[u(0.12), BY - u(0.08), -u(0.08)], [u(0.19), BY - u(0.07), -u(0.12)], [u(0.31), BY - u(0.04), -u(0.2)], [u(0.37), u(0.11), -u(0.32)], [u(0.385), u(0.035), -u(0.43)], [u(0.42), u(0.004), -u(0.53)]], R: [u(0.036), u(0.034), u(0.026), u(0.019), u(0.016), u(0.009)] },
    ];
    defs.forEach((D, i) => {
      const ln = `leg_${nm}${i + 1}`;
      cb.p(ln, 'body', M(D.hip), LVS);
      const ch = chainF(D.J, D.R, 0.006, 1.12);
      const extra: F[] = [];
      if (D.fore) {
        // the digging tibia: flattened, four outer teeth, an apical spur
        const a = D.J[2], b = D.J[3];
        for (let k = 0; k < 4; k++) {
          const p = L3(a, b, 0.42 + k * 0.18);
          extra.push(capF(p, add(p, [u(0.05) - k * u(0.004), -u(0.006), u(0.012)]), u(0.016), u(0.003)));
        }
        extra.push(capF(b, add(b, [-u(0.02), -u(0.01), u(0.04)]), u(0.01), u(0.003)));
        extra.push(ellF(L3(a, b, 0.6), [u(0.032), u(0.014), u(0.05)], [0, Math.atan2(b[0] - a[0], b[2] - a[2]), 0]));
      } else {
        // tibial spurs, a setal fringe, tarsal claws
        const ank = D.J[4], toe = D.J[5];
        for (const dz of [-1, 1]) extra.push(capF(ank, add(ank, [u(0.012), -u(0.012), dz * u(0.03)]), u(0.007), u(0.002)));
        for (const dx of [-1, 1]) extra.push(capF(toe, add(toe, [dx * u(0.014), -u(0.002), -u(0.026) * (i === 2 ? 1 : 0.5) + u(0.01)]), u(0.006), u(0.002)));
        for (let k = 1; k <= 4; k++) {
          const p = L3(D.J[3], D.J[4], k / 5);
          extra.push(capF(p, add(p, [u(0.02), u(0.006), -u(0.008)]), u(0.005), u(0.002)));
        }
      }
      const along = around(D.J[1], D.J[2]);
      cb.rast(ln, mirBox(boxOf(D.J, u(0.08)), s), (x, y, z) => {
        const X = x * s;
        let d = ch.f(X, y, z);
        for (const e of extra) d = smin(d, e(X, y, z), 0.003);
        return Math.max(d, -y);
      }, (x, y, z, n) => {
        const X = x * s, N: V = [n[0] * s, n[1], n[2]];
        for (const e of extra) if (e(X, y, z) < 0.0015) return D.fore ? tone(P.leg, N, 0.3) : P.seta;
        const [si, al, t, Ls] = ch.at(X, y, z);
        if (si > 0 && t < u(0.012)) return P.leg.sh; // joint ring
        if (!D.fore && si === 4) return frac(t / (Ls / 5)) < 0.22 ? P.leg.dk : tone(P.leg, N, 0.2); // five tarsomeres
        if (!D.fore && si === 3 && N[1] < 0 && frac(al / (LVS * 2)) < 0.5) return P.seta; // the setal fringe
        void along;
        return chit(P.leg, X, y, z, N, LVS, 3);
      }, flags);
    });
  }

  // ================================================================ loads
  const backY = BY + u(0.2);
  if (S.bomb) {
    const R = u(0.19) * (S.bomb === 'alpha' ? 1.08 : 1);
    const bc: V = [0, backY + R * 0.78, -u(0.1)];
    cb.p('bomb', 'body', [0, backY, -u(0.1)]);
    const body = ellF(bc, [R, R * 0.96, R]);
    const seam = (x: number, y: number, z: number) => Math.max(Math.abs(y - bc[1]) - VS * 0.6, body(x, y, z) - VS * 0.7);
    const strapA = (x: number, y: number, z: number) => Math.max(Math.abs(x) - u(0.018), body(x, y, z) - VS * 0.9);
    const strapB = (x: number, y: number, z: number) => Math.max(Math.abs(z - bc[2]) - u(0.018), body(x, y, z) - VS * 0.9, y - bc[1] - R * 0.25);
    const collar = capF(add(bc, [0, R * 0.82, 0]), add(bc, [0, R * 1.1, 0]), R * 0.26, R * 0.22);
    const lip = capF(add(bc, [0, R * 1.08, 0]), add(bc, [0, R * 1.13, 0]), R * 0.29, R * 0.29);
    const dialC: V = add(bc, [0, R * 0.12, R * 0.93]);
    const dial: F = (x, y, z) => Math.max(Math.hypot(x - dialC[0], y - dialC[1]) - R * 0.42, Math.abs(z - dialC[2] - 0.006) - 0.016);
    const hands = [capF(dialC, add(dialC, [0, R * 0.3, 0.02]), 0.006, 0.004), capF(dialC, add(dialC, [R * 0.2, -R * 0.06, 0.02]), 0.006, 0.004)];
    const side = S.bomb === 'alpha' ? [1, -1].map((sx) => ({ c: [sx * (R + u(0.09)), backY + u(0.1), -u(0.12)] as V, s: sx })) : [];
    const sideF = side.map((b) => ({ ...b, f: ellF(b.c, [u(0.085), u(0.08), u(0.085)]), neck: capF(add(b.c, [0, u(0.07), 0]), add(b.c, [b.s * u(0.02), u(0.11), 0]), u(0.025), u(0.02)), wick: capF(add(b.c, [b.s * u(0.02), u(0.11), 0]), add(b.c, [b.s * u(0.05), u(0.16), u(0.02)]), VS * 0.7, VS * 0.6) }));
    const rivets: V[] = [];
    for (let k = 0; k < 7; k++) {
      const a = -1.2 + k * 0.4;
      rivets.push(add(bc, [0, Math.sin(a) * R, Math.cos(a) * R]), add(bc, [0, Math.sin(a) * R, -Math.cos(a) * R]));
    }
    const rivF = rivets.map((p) => ellF(p, [u(0.012), u(0.012), u(0.012)]));
    const bombF: F = (x, y, z) => {
      let d = body(x, y, z);
      d = Math.min(d, seam(x, y, z), strapA(x, y, z), strapB(x, y, z), collar(x, y, z), lip(x, y, z), dial(x, y, z));
      for (const h of hands) d = Math.min(d, h(x, y, z));
      for (const r of rivF) d = Math.min(d, r(x, y, z));
      for (const b of sideF) d = Math.min(d, b.f(x, y, z), b.neck(x, y, z), b.wick(x, y, z));
      return d;
    };
    cb.rast('bomb', [[-R - u(0.2), backY - 0.02, bc[2] - R - 0.05], [R + u(0.2), bc[1] + R * 1.25, bc[2] + R + 0.05]], bombF, (x, y, z, n) => {
      for (const h of hands) if (h(x, y, z) < 0.002) return IRON.dk;
      if (dial(x, y, z) < 0.003) {
        const rr = Math.hypot(x - dialC[0], y - dialC[1]);
        if (rr > R * 0.34) return tone(BRASS, n, 0.15); // the bezel
        const a = Math.atan2(y - dialC[1], x - dialC[0]);
        if (rr > R * 0.26 && frac((a / (Math.PI * 2)) * 12 + 0.04) < 0.08 + 0.0) return IRON.dk; // hour ticks
        return GLASS;
      }
      for (const r of rivF) if (r(x, y, z) < 0.002) return n[1] > 0.2 ? IRON.hi : IRON.lt;
      for (const b of sideF) {
        if (b.wick(x, y, z) < 0.002) return y > b.c[1] + u(0.15) ? EMBER : JUTE.base;
        if (b.neck(x, y, z) < 0.002) return tone(BRASS, n, 0.1);
        if (b.f(x, y, z) < 0.002) return tex(IRON, tone(IRON, n, 0.1), Math.abs(y - b.c[1]) < VS * 0.6 ? 2 : 0);
      }
      if (lip(x, y, z) < 0.002 || collar(x, y, z) < 0.002) return frac(y / (VS * 2)) < 0.4 ? BRASS.sh : tone(BRASS, n, 0.15); // the threaded collar
      const c = tone(IRON, n, 0.1);
      if (strapA(x, y, z) < 0.002 || strapB(x, y, z) < 0.002) return tex(IRON, c, Math.abs(x) > u(0.013) || Math.abs(z - bc[2]) > u(0.013) ? 1 : 0);
      if (seam(x, y, z) < 0.002) return tex(IRON, c, 2);
      // cast iron: hammer dents and blooms of rust in round patches
      const q = sub([x, y, z], bc);
      const rp = frac(Math.atan2(q[2], q[0]) * 1.6 + q[1] * 4);
      if (rp < 0.12 && q[1] < R * 0.2) return RUST;
      return hammer(IRON, c, x, y, z, n, VS * 6);
    }, flags);
    // the wind-up key (turns) and the fuse (wiggles), parented to the bomb
    const keyP: V = add(bc, [0, 0, -R * 0.95]);
    cb.p('key', 'bomb', keyP, HVS);
    const kShaft = capF(keyP, add(keyP, [0, 0, -R * 0.38]), u(0.016), u(0.014));
    const bows = [1, -1].map((dy) => {
      const c: V = add(keyP, [0, dy * R * 0.22, -R * 0.48]);
      return (x: number, y: number, z: number) => {
        const q = sub([x, y, z], c);
        return Math.max(Math.abs(Math.hypot(q[1], q[2]) - R * 0.16) - u(0.014), Math.abs(q[0]) - u(0.012));
      };
    });
    cb.rast('key', boxAround(add(keyP, [0, 0, -R * 0.45]), R * 0.55), (x, y, z) => Math.min(kShaft(x, y, z), ...bows.map((b) => b(x, y, z))), (x, y, z, n) => (frac(z / (HVS * 3)) < 0.25 && kShaft(x, y, z) < 0.002 ? BRASS.sh : tone(BRASS, n, 0.15)), flags);
    const fuseP: V = add(bc, [0, R * 1.12, 0]);
    cb.p('fuse', 'bomb', fuseP, HVS);
    const cord = chainF([fuseP, add(fuseP, [R * 0.18, R * 0.3, R * 0.08]), add(fuseP, [R * 0.34, R * 0.48, -R * 0.04]), add(fuseP, [R * 0.42, R * 0.56, -R * 0.08])], [u(0.014), u(0.013), u(0.012), u(0.011)], 0.004, 1);
    const tip = add(fuseP, [R * 0.44, R * 0.6, -R * 0.09]);
    const spark = [ellF(tip, [u(0.018), u(0.018), u(0.018)]), capF(tip, add(tip, [u(0.03), u(0.045), 0]), u(0.006), u(0.002)), capF(tip, add(tip, [-u(0.035), u(0.03), u(0.01)]), u(0.006), u(0.002)), capF(tip, add(tip, [u(0.01), u(0.05), -u(0.03)]), u(0.005), u(0.002))];
    cb.rast('fuse', boxOf([fuseP, tip], u(0.08)), (x, y, z) => Math.min(cord.f(x, y, z), ...spark.map((f) => f(x, y, z))), (x, y, z, n) => {
      if (spark[0](x, y, z) < 0.002) return SPARK;
      for (const f of spark.slice(1)) if (f(x, y, z) < 0.002) return EMBER;
      const [, al] = cord.at(x, y, z);
      if (al > R * 0.62) return IRON.dk; // the charred end
      return frac((al + Math.atan2(x - fuseP[0], z - fuseP[2]) * 0.006) / (HVS * 3)) < 0.34 ? JUTE.sh : tone(JUTE, n, 0.15); // twisted jute
    }, flags);
  }
  if (S.sack) {
    const sp: V = [0, backY, -u(0.3)];
    cb.p('sack', 'body', sp);
    const sc: V = [0, backY + u(0.1), -u(0.36)];
    // a slumped belly (it sags over the beetle's back), folds drawn up into the gathered neck
    const lump = Un(u(0.05), [ellF(add(sc, [0, -u(0.04), 0]), [u(0.26), u(0.12), u(0.21)]), ellF(add(sc, [u(0.03), u(0.06), -u(0.01)]), [u(0.15), u(0.09), u(0.14)])]);
    const belly: F = (x, y, z) => {
      const k = clamp((y - sc[1] + u(0.02)) / u(0.16), 0, 1);
      return lump(x, y, z) + u(0.012) * k * Math.sin(Math.atan2(z - sc[2], x) * 7);
    };
    // the gathered neck flares into a pleated ruffle above the tie
    const neck = capF(add(sc, [0, u(0.12), 0]), add(sc, [0, u(0.25), -u(0.01)]), u(0.075), u(0.035));
    const ruff: F = (x, y, z) => {
      const q = sub([x, y, z], add(sc, [0, u(0.25), -u(0.01)]));
      if (q[1] < -u(0.02) || q[1] > u(0.09)) return Math.max(-u(0.02) - q[1], q[1] - u(0.09));
      const a = Math.atan2(q[2], q[0]), k = clamp(q[1] / u(0.09), 0, 1);
      const R = u(0.035) + u(0.05) * Math.sqrt(k) * (1 + 0.22 * Math.sin(a * 9 + k * 2));
      return Math.max(Math.hypot(q[0], q[2]) - R, Math.abs(q[1] - u(0.035)) - u(0.055)) * 0.7;
    };
    const bag: F = (x, y, z) => Math.min(smin(belly(x, y, z), neck(x, y, z), u(0.04)), ruff(x, y, z));
    const tie = (x: number, y: number, z: number) => Math.max(Math.abs(y - sc[1] - u(0.235)) - u(0.014), Math.hypot(x, z - sc[2] + u(0.006)) - u(0.05));
    const tear: V = add(sc, [u(0.17), -u(0.04), u(0.06)]);
    const coins: { c: V; f: F; n: V }[] = [];
    for (let k = 0; k < 8; k++) {
      const c: V = add(tear, [u(0.02) + k * u(0.012), -k * u(0.03), (k % 3 - 1) * u(0.04)]);
      const nn = nrm([Math.sin(k * 2.1) * 0.6, 1, Math.cos(k * 1.7) * 0.5]);
      coins.push({ c, n: nn, f: (x, y, z) => {
        const q = sub([x, y, z], c), h = dot(q, nn);
        return Math.max(Math.hypot(...sub(q, mul(nn, h))) - u(0.032), Math.abs(h) - VS * 0.75);
      } });
    }
    cb.rast('sack', [[-u(0.3), backY - 0.05, -u(0.6)], [u(0.4), backY + u(0.6), -u(0.1)]], (x, y, z) => Math.min(smax(bag(x, y, z), -ellF(tear, [u(0.03), u(0.04), u(0.03)])(x, y, z), 0.01), tie(x, y, z), ...coins.map((c) => c.f(x, y, z))), (x, y, z, n) => {
      for (const c of coins) if (c.f(x, y, z) < 0.002) {
        const q = sub([x, y, z], c.c), h = dot(q, c.n);
        const rr = Math.hypot(...sub(q, mul(c.n, h)));
        return rr > u(0.024) ? GOLD.shell.lt : rr < u(0.012) ? GOLD.shell.hi : GOLD.shell.base; // a raised rim and a struck centre
      }
      if (tie(x, y, z) < 0.003) return frac((y + Math.atan2(x, z - sc[2]) * 0.01) / (VS * 2)) < 0.4 ? JUTE.sh : tone(JUTE, n, 0.1);
      const c = tone(BURLAP, n, 0.1);
      if (y > sc[1] + u(0.02) && frac(Math.atan2(z - sc[2], x) * (7 / (Math.PI * 2)) + 0.25) < 0.12) return tex(BURLAP, c, 3); // fold creases
      return tex(BURLAP, c, weave(Math.atan2(x, z - sc[2]) * u(0.2), y, VS, 3, 4));
    }, flags);
  }

  // ================================================================ sockets + meta
  cb.sock('back', 'body', [0, backY + u(0.02), -u(0.1)]);
  cb.sock('head_top', 'head', [0, BY + u(0.07), u(0.36)]);
  cb.sock('mouth', 'jaw', [0, BY - u(0.06), u(0.5)]);
  const spec = cb.build({});
  const top = cb.topY();
  spec.meta = {
    height: top,
    radius: u(0.38),
    length: L,
    kind: 'beetle',
    headY: BY,
    headFrac: (BY + u(0.06)) / top,
    hit: [
      { node: 'body', offset: [0, u(0.03), -u(0.05)], r: u(0.3), part: 'torso' },
      { node: 'head', offset: [0, 0, u(0.07)], r: u(0.14), part: 'head' },
    ],
  };
  void clamp;
  return spec;
}

/** Tick-Tock Scarab: a blue-black scarab carrying a clockwork fuse bomb (alpha: crimson-black, three bombs) */
export function bombScarabRig(o: BeetleOpts = {}): RigSpec {
  const a = !!o.alpha;
  return scarabRig({ name: a ? 'bomb_scarab_alpha' : 'bomb_scarab', look: a ? BOMB_A : BOMB, L: 0.8, bomb: a ? 'alpha' : 'small' });
}

/** Golden Scarab: a living jewel of hammered gold; the alpha drags a sack of coins */
export function goldenScarabRig(o: BeetleOpts = {}): RigSpec {
  const a = !!o.alpha;
  return scarabRig({ name: a ? 'golden_scarab_alpha' : 'golden_scarab', look: GOLD, L: 0.78, sack: a });
}

/** a box authored on the left (+x) mirrored to side s */
function mirBox(b: [V, V], s: number): [V, V] {
  return s > 0 ? b : [[-b[1][0], b[0][1], b[0][2]], [-b[0][0], b[1][1], b[1][2]]];
}
