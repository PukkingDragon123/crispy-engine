// The Nile's wild things that work the river with its people (world/NileLife animates them):
//  - the sacred ibis: white plumage, the bare black head and neck, the long decurved
//    bill, black lace plumes drooping over the tail, black-tipped wings; modelled eyes.
//  - the grey heron: grey back, white neck streaked black down its front, the black crest
//    plume, the yellow dagger bill and yellow eye, long legs.
//  - the hippopotamus wallowing: the barrel of the back, the great head with the eyes,
//    ears and nostrils raised on top, a jaw that drops into the yawn (tusks, pink mouth).
// RIGS (faces +Z, left = +X, origin on the ground / bed under the body):
//   birds: body (root) -> neck -> head; body -> leg_l -> shin_l (and _r);
//          body -> wing_l -> hand_l (and _r): flight wings, spread along +-X (hidden when
//          perched: the folded wings are sculpted into the body)
//   hippo: body (root) -> head -> jaw, ear_l, ear_r
import type { RigSpec } from '../../../engine/voxel/Rig';
import { RBm, type M3, mix, mulRGB, hash3, noise } from '../enemies/real/sculpt';
import { ell, cap, tube, mammalEye } from '../enemies/real/rk';

const j = (c: number, x: number, y: number, z: number, k = 0.05) => mulRGB(c, 1 + (hash3(x, y, z) - 0.5) * 2 * k);

// ====================================================================== the sacred ibis
export function ibisRig(): RigSpec {
  const rb = new RBm('nile_ibis', 1 / 110);
  const WH = 0xf4f2ec, WS = 0xdcd8ce, BK = 0x1c1a20, PL = 0x23303a;
  const white = (x: number, y: number, z: number) => j(noise.n3(x * 0.2, y * 0.2, z * 0.2) > 0.35 ? WS : WH, x, y, z, 0.025);
  const body = rb.pm('body', undefined, [0, 0.44, 0]);
  ell(body, [0, 0.44, -0.02], [0.085, 0.088, 0.17], white);
  ell(body, [0, 0.47, 0.1], [0.07, 0.075, 0.08], white);
  // folded wings along the flanks, the black primaries crossed over the tail
  for (const sx of [-1, 1]) {
    ell(body, [sx * 0.066, 0.475, -0.05], [0.032, 0.062, 0.15], (x, y, z) => ((z * rb.voxelSize) < -0.15 ? BK : j(((y + z) % 4 === 0) ? WS : WH, x, y, z, 0.02)));
    cap(body, [sx * 0.055, 0.47, -0.16], [sx * 0.03, 0.45, -0.26], 0.02, 0.008, BK);
  }
  // the black lace plumes drooping over the tail
  for (let k = 0; k < 7; k++) {
    const sx = (k - 3) * 0.014;
    tube(body, [[sx, 0.49, -0.1], [sx * 1.4, 0.47, -0.2], [sx * 1.8, 0.4, -0.27 - (k % 2) * 0.02]], (t) => 0.014 - t * 0.01, (x, y, z) => (hash3(x, y, z) < 0.3 ? PL : BK));
  }
  ell(body, [0, 0.43, -0.2], [0.04, 0.03, 0.06], WS);
  // the bare black neck, a white collar where the feathers end
  const neck = rb.pm('neck', 'body', [0, 0.5, 0.15]);
  tube(neck, [[0, 0.49, 0.14], [0, 0.56, 0.19], [0, 0.63, 0.19], [0, 0.69, 0.165]], (t) => 0.034 - t * 0.014, (x, y, z) => {
    const yy = y * rb.voxelSize;
    if (yy < 0.53) return white(x, y, z);
    return j((y + (z >> 1)) % 5 === 0 ? 0x2c282e : BK, x, y, z, 0.03);
  });
  const head = rb.pm('head', 'neck', [0, 0.69, 0.165]);
  ell(head, [0, 0.705, 0.18], [0.026, 0.029, 0.04], (x, y, z) => j(BK, x, y, z, 0.03));
  // the long decurved bill
  tube(head, [[0, 0.703, 0.212], [0, 0.697, 0.27], [0, 0.68, 0.32], [0, 0.648, 0.365]], (t) => 0.012 - t * 0.008, (x, y, z) => j(0x222026, x, y, z, 0.04));
  for (const sx of [-1, 1]) mammalEye(rb, sx > 0 ? 'eye_l' : 'eye_r', 'head', [sx * 0.021, 0.712, 0.192], 0.0075, [sx, 0.1, 0.6], { iris: 0x4a2618, lid: 0x141216 });
  // legs: black, the knee hidden in the belly feathers, slim toes splayed
  const leg = rb.pm('leg_l', 'body', [0.035, 0.38, -0.02]);
  cap(leg, [0.035, 0.38, -0.02], [0.036, 0.24, -0.03], 0.012, 0.009, BK);
  const shin = rb.pm('shin_l', 'leg_l', [0.036, 0.24, -0.03]);
  cap(shin, [0.036, 0.24, -0.03], [0.036, 0.018, -0.01], 0.008, 0.007, BK);
  for (const a of [-0.45, 0, 0.45]) cap(shin, [0.036, 0.012, -0.01], [0.036 + Math.sin(a) * 0.055, 0.006, -0.01 + Math.cos(a) * 0.06], 0.006, 0.004, BK);
  cap(shin, [0.036, 0.012, -0.01], [0.036, 0.008, -0.04], 0.005, 0.004, BK);
  // flight wings (spread along +x): white coverts, black-tipped primaries
  const wing = rb.pm('wing_l', 'body', [0.07, 0.49, 0.05]);
  ell(wing, [0.18, 0.49, 0.015], [0.12, 0.014, 0.07], (x, y, z) => j(((x + z) % 5 === 0) ? WS : WH, x, y, z, 0.02));
  const hand = rb.pm('hand_l', 'wing_l', [0.29, 0.49, 0.02]);
  for (let k = 0; k < 9; k++) {
    const a = -0.25 - k * 0.12;
    const L = 0.24 - Math.abs(k - 2) * 0.012;
    cap(hand, [0.29, 0.49, 0.02], [0.29 + Math.cos(a) * L, 0.49 - k * 0.001, 0.02 + Math.sin(a) * L], 0.016, 0.006, (x, y, z) => ((x * rb.voxelSize) > 0.29 + L * 0.55 ? BK : WH));
  }
  rb.mirrorLR();
  return rb.build({ height: 0.72, radius: 0.12, kind: 'ibis' });
}

// ====================================================================== the grey heron
export function heronRig(): RigSpec {
  const rb = new RBm('nile_heron', 1 / 90);
  const G = 0x8a9098, GD = 0x6a7078, GL = 0xb4b8be, WH = 0xeceae4, BK = 0x22242a, YL = 0xd8a830;
  const grey = (x: number, y: number, z: number) => j(noise.n3(x * 0.18, y * 0.18, z * 0.18) > 0.3 ? GL : noise.n3(x * 0.3, y * 0.1, z * 0.3) < -0.4 ? GD : G, x, y, z, 0.03);
  const body = rb.pm('body', undefined, [0, 0.62, 0]);
  ell(body, [0, 0.62, -0.03], [0.1, 0.11, 0.22], (x, y, z) => ((y * rb.voxelSize) < 0.57 ? j(0xc4c8cc, x, y, z, 0.03) : grey(x, y, z)));
  for (const sx of [-1, 1]) {
    ell(body, [sx * 0.08, 0.65, -0.06], [0.04, 0.08, 0.2], grey);
    cap(body, [sx * 0.07, 0.64, -0.2], [sx * 0.04, 0.61, -0.31], 0.03, 0.01, BK);
    ell(body, [sx * 0.07, 0.66, 0.12], [0.03, 0.04, 0.04], BK); // the black shoulder patch
  }
  // the pale breast plumes hanging over the chest
  for (let k = 0; k < 6; k++) tube(body, [[(k - 2.5) * 0.014, 0.66, 0.14], [(k - 2.5) * 0.018, 0.58, 0.16], [(k - 2.5) * 0.02, 0.5, 0.13]], (t) => 0.014 - t * 0.008, (x, y, z) => j(WH, x, y, z, 0.03));
  // the S neck: white, a black-streaked stripe down its front
  const neck = rb.pm('neck', 'body', [0, 0.68, 0.16]);
  tube(neck, [[0, 0.67, 0.15], [0, 0.76, 0.24], [0, 0.86, 0.2], [0, 0.95, 0.235]], (t) => 0.036 - t * 0.012, (x, y, z) => {
    const fz = z * rb.voxelSize;
    return Math.abs(x * rb.voxelSize) < 0.008 && (y % 3) !== 0 && fz > 0.17 ? BK : j(WH, x, y, z, 0.03);
  });
  const head = rb.pm('head', 'neck', [0, 0.955, 0.24]);
  ell(head, [0, 0.975, 0.26], [0.028, 0.031, 0.044], (x, y, z) => (Math.abs(x * rb.voxelSize) > 0.014 && (y * rb.voxelSize) > 0.982 ? BK : j(WH, x, y, z, 0.02)));
  for (const sx of [-1, 1]) tube(head, [[sx * 0.006, 0.99, 0.23], [sx * 0.01, 0.985, 0.17], [sx * 0.012, 0.965, 0.11]], (t) => 0.007 - t * 0.004, BK);
  cap(head, [0, 0.972, 0.297], [0, 0.962, 0.43], 0.015, 0.003, (x, y, z) => ((y * rb.voxelSize) < 0.962 ? mix(YL, 0xb08020, 0.4) : YL));
  for (const sx of [-1, 1]) mammalEye(rb, sx > 0 ? 'eye_l' : 'eye_r', 'head', [sx * 0.023, 0.982, 0.278], 0.0085, [sx, 0.05, 0.5], { iris: 0xe8c838, lid: 0x2a2a2a });
  const leg = rb.pm('leg_l', 'body', [0.04, 0.54, -0.01]);
  cap(leg, [0.04, 0.54, -0.01], [0.042, 0.33, -0.015], 0.014, 0.01, 0x8a7a48);
  const shin = rb.pm('shin_l', 'leg_l', [0.042, 0.33, -0.015]);
  cap(shin, [0.042, 0.33, -0.015], [0.042, 0.02, 0.0], 0.01, 0.009, 0x9a8a50);
  for (const a of [-0.5, 0, 0.5]) cap(shin, [0.042, 0.014, 0], [0.042 + Math.sin(a) * 0.075, 0.006, Math.cos(a) * 0.085], 0.007, 0.004, 0x8a7a48);
  const wing = rb.pm('wing_l', 'body', [0.09, 0.67, 0.06]);
  ell(wing, [0.25, 0.67, 0.0], [0.17, 0.016, 0.1], grey);
  const hand = rb.pm('hand_l', 'wing_l', [0.41, 0.67, 0.0]);
  for (let k = 0; k < 10; k++) {
    const a = -0.2 - k * 0.12, L = 0.36 - Math.abs(k - 2) * 0.014;
    cap(hand, [0.41, 0.67, 0.0], [0.41 + Math.cos(a) * L, 0.67, Math.sin(a) * L], 0.02, 0.007, (x, y, z) => ((x * rb.voxelSize) > 0.41 + L * 0.3 ? BK : G));
  }
  rb.mirrorLR();
  return rb.build({ height: 1.0, radius: 0.16, kind: 'heron' });
}

// ====================================================================== the hippopotamus
export function riverHippoRig(): RigSpec {
  const rb = new RBm('nile_hippo', 1 / 22);
  const vs = rb.voxelSize;
  const SK = 0x6a5a5e, SKD = 0x4e4448, SKP = 0x8e6a6c, PINK = 0xb07a76, MOUTH = 0xc4707a;
  const skin = (x: number, y: number, z: number) => {
    const n = noise.n3(x * 0.09, y * 0.09, z * 0.09), up = y * vs;
    let c = n > 0.3 ? SKP : n < -0.3 ? SKD : SK;
    if (up < 0.85) c = mix(c, PINK, 0.45);
    // old fight scars raked across the hide
    if (Math.abs(noise.n3(x * 0.04 + 7, y * 0.3, z * 0.04)) < 0.025 && up > 1.2) c = mix(c, 0xa89090, 0.6);
    return j(c, x, y, z, 0.04);
  };
  const body = rb.pm('body', undefined, [0, 1.0, 0]);
  ell(body, [0, 1.0, -0.1], [0.86, 0.74, 1.5], skin);
  ell(body, [0, 1.12, 0.9], [0.78, 0.66, 0.62], skin);
  ell(body, [0, 1.05, -1.2], [0.8, 0.62, 0.55], skin);
  // the neck folds behind the head
  for (let k = 0; k < 3; k++) ell(body, [0, 1.18 - k * 0.03, 1.3 + k * 0.08], [0.74 - k * 0.04, 0.56, 0.1], (x, y, z) => j(SKD, x, y, z));
  const head = rb.pm('head', 'body', [0, 1.2, 1.45]);
  ell(head, [0, 1.22, 1.85], [0.58, 0.46, 0.55], skin);
  ell(head, [0, 1.14, 2.4], [0.62, 0.34, 0.42], skin);
  // the palate: pink under the muzzle (seen when the jaw drops)
  ell(head, [0, 0.96, 2.3], [0.5, 0.1, 0.4], (x, y, z) => ((x + z) % 3 === 0 ? 0xa85a64 : MOUTH));
  // nostrils raised on the muzzle's crown, the eyes in their turrets, whiskers
  for (const sx of [-1, 1]) {
    ell(head, [sx * 0.19, 1.42, 2.6], [0.11, 0.08, 0.1], skin);
    ell(head, [sx * 0.19, 1.47, 2.64], [0.04, 0.03, 0.05], 0x241a1c);
    ell(head, [sx * 0.34, 1.56, 1.88], [0.14, 0.13, 0.15], skin);
    mammalEye(rb, sx > 0 ? 'eye_l' : 'eye_r', 'head', [sx * 0.38, 1.6, 1.95], 0.05, [sx * 0.7, 0.25, 0.7], { iris: 0x5a3418, lid: 0x3e3236 });
    for (let w = 0; w < 6; w++) cap(head, [sx * (0.3 + w * 0.05), 1.2, 2.72], [sx * (0.36 + w * 0.06), 1.17, 2.8], 0.012, 0.008, 0x3a3034);
  }
  const jaw = rb.pm('jaw', 'head', [0, 1.0, 1.75]);
  ell(jaw, [0, 0.84, 2.25], [0.56, 0.22, 0.56], (x, y, z) => ((y * vs) > 0.94 && Math.abs(x * vs) < 0.42 ? (hash3(x, y, z) < 0.2 ? 0xd890a0 : MOUTH) : skin(x, y, z)));
  ell(jaw, [0, 0.98, 2.2], [0.34, 0.06, 0.32], 0xc86a78); // the tongue
  for (const sx of [-1, 1]) {
    // the lower canines: great curved tusks; the incisors forward
    tube(jaw, [[sx * 0.36, 0.88, 2.58], [sx * 0.39, 1.02, 2.63], [sx * 0.36, 1.18, 2.6]], (t) => 0.06 - t * 0.04, (x, y, z) => j(y % 4 === 0 ? 0xd4c8a8 : 0xece2c8, x, y, z, 0.02));
    cap(jaw, [sx * 0.12, 0.95, 2.74], [sx * 0.14, 0.98, 2.86], 0.03, 0.02, 0xe8dcc0);
  }
  for (const sx of [-1, 1]) {
    const ear = rb.pm(sx > 0 ? 'ear_l' : 'ear_r', 'head', [sx * 0.3, 1.64, 1.62]);
    ell(ear, [sx * 0.31, 1.72, 1.6], [0.06, 0.1, 0.04], (x, y, z) => (z * vs > 1.62 ? PINK : skin(x, y, z)));
  }
  return rb.build({ height: 1.8, radius: 1.0, kind: 'hippo' });
}
