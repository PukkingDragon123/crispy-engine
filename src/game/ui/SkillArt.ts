// Art for the upgrade (skill) cards: every upgrade family is its own movie poster,
// a 3D scene staged from the game's own models (posed rigs, secondary characters,
// set dressing, a foreground framing piece at the lens) shot from a low hero angle
// on a strong diagonal under a sky that fits the card, then finished by the
// CardStudio's cinema chain (key/rim/kicker light, haze, god rays, shallow focus,
// film grade, ink and hatching on the pixel grid). Each POSTERS entry is one shot;
// the light directions are camera-relative so every look reads the same from any
// angle. Photos are baked a step at a time (call step() every frame while a pick is
// open) so nothing freezes, and kept in the print cache so each is baked once.
// Keys 'tarot:E' / 'tarot:C' / 'tarot:G' bake the tarot bar's dioramas lit for the
// world (the skill-unlock cinematic raises that card out of the sand).
import { EXTRA_ART_FAMILY } from '../run/UpgradesExtra';
import * as THREE from 'three';
import { CardStudio, Prints, awaitPrint, printTexture, type Cine, type Shot, type SkyLook } from './CardStudio';
import { Kit, Poser, neckSlicerShot, TAROT, boxOf, posterCam, framing, cine, type Fg, type Lens } from './TarotCards';
import { roseVineRig } from '../models/props/roses';
import { buildRigGeo } from '../../engine/voxel/Rig';
import { diceModel, coinModel, cylinderModel } from './RankUpCine';
import * as TP from '../models/props/tarot';
import { hudRound } from '../models/props/hud';
import { modelEntry } from '../models/lookup';
import { RigInstance, RigSpec } from '../../engine/voxel/Rig';
import type { UpgradeDef } from '../run/Upgrades';

type V3 = [number, number, number];

/** photo size for the 60×50-voxel art window */
export const SKILL_ART: [number, number] = [240, 200];
const ASPECT = SKILL_ART[0] / SKILL_ART[1];

const FAMILY: Record<string, string> = {
  ...EXTRA_ART_FAMILY,
  learnScorpionToss: 'brood', learnLocustSwarm: 'swarm', learnDungBomb: 'dung',
  venomRounds: 'venom', venomTank: 'venom', serketsKiss: 'venom',
  quickdraw: 'gun', hollowPoints: 'gun', grit: 'gun', steadyHand: 'gun', sixGunStorm: 'gunstorm',
  extraChamber: 'rounds', speedLoader: 'rounds', bandolier: 'rounds',
  ricochet: 'bottles', piercing: 'bottles',
  deadeye: 'horus', eyeOfHorus: 'horus',
  broodMother: 'brood', broodQueen: 'brood', pinchTraining: 'pinch',
  locustCloud: 'swarm', fireAnts: 'fire', burningPlague: 'fire',
  dungEngineer: 'dung', dungCrown: 'dungcrown', sunroller: 'sunroller',
  scarabShield: 'scarab', scarabPauldron: 'scarab',
  ironRibs: 'ribs', desertHeart: 'oasis', serketBlessing: 'serket', tumbleweedLegs: 'tumbleweed',
  horseshoe: 'coins', goldTooth: 'coins', batSpurs: 'blood',
  momentum: 'board', rodeoStar: 'board', driftKing: 'board',
  license: 'star', sheriffStar: 'star', dynamiteBelt: 'dynamite',
  sunDisk: 'ra', anubisScale: 'anubis', thothLedger: 'thoth', sekhmetClaw: 'sekhmet', moonCharm: 'moon', bastetBell: 'bastet',
  // the extra cards (run/UpgradesExtra.ts)
  bankShot: 'bottles', sixthChamber: 'dynamite', thunderhead: 'gunstorm', deadCalm: 'horus', trickShot: 'board',
  venomPuddles: 'venom', mirrorBrood: 'brood', scorpionWhip: 'pinch',
  hellfireTrail: 'fire', bulletBallet: 'board', grappleSlam: 'tumbleweed', lodestone: 'coins', comboFever: 'blood',
  thunderChamber: 'gunstorm', hellrider: 'fire', venomBrood: 'brood',
  // the build cards (run/UpgradesBuilds.ts): their own vignettes for the roses and the lightning
  learnGunsNRoses: 'roses', welcomeJungle: 'roses', novemberRain: 'roses', rideLightning: 'lightning', thunderstruck: 'lightning',
};
const CAT_FALLBACK: Record<string, string> = { gun: 'gun', insect: 'swarm', passive: 'oasis', gear: 'rounds', relic: 'ra', evolution: 'venom', gamble: 'dice' };

export function skillFamily(def: UpgradeDef) {
  return def.art ?? FAMILY[def.id] ?? CAT_FALLBACK[def.cat] ?? 'gun';
}

// ------------------------------------------------------------------ the poster looks
// Every light direction here is relative to the lens (the camera sits at +Z looking down -Z): the sun and the rim
// stand behind the subject, the key in front and to the left, the kicker skims the far edge. posterShot turns
// them with the camera, so every card is backlit the way a poster is.

interface Look {
  sky: SkyLook;
  key: { dir: V3; color: number; intensity: number };
  hemi: Shot['hemi'];
  rim: NonNullable<Shot['rim']>;
  kicker: NonNullable<Shot['kicker']>;
  grade: NonNullable<Shot['grade']>;
  cine: Partial<Cine>;
  env?: number;
}

const LOOKS: Record<string, Look> = {
  // warm sun on bone and sand, a deep blue sky in the shade
  day: {
    sky: { zenith: 0x0a3c9a, mid: 0x3a86d8, horizon: 0xa6cce6, ground: 0xd8b07a, sunDir: [-0.3, 0.42, -1], sunColor: 0xfff0c0, sunSize: 0.04, sunGlow: 0.3, clouds: 0.3, cloudLit: 0xfff8ee, cloudShade: 0x6a86c0, cloudScale: 1.3, seed: 3, gain: 0.78 },
    key: { dir: [-0.6, 0.65, 0.6], color: 0xffe4b8, intensity: 3.3 },
    hemi: { sky: 0x4a6aa8, ground: 0x8a6040, intensity: 0.7 },
    rim: { dir: [0.45, 0.4, -1], color: 0xffe0b0, intensity: 3.0 },
    kicker: { dir: [-0.9, 0.2, -0.5], color: 0x6aa0ff, intensity: 1.3 },
    grade: { sat: 1.12, contrast: 1.2, vignette: 0.55, shadowTint: 0xc0d0ff, highTint: 0xfff0dc },
    cine: { teal: 0.75, rays: { strength: 0.6 } },
  },
  // the low gold sun against a cooling blue-green sky
  gold: {
    sky: { zenith: 0x0e2444, mid: 0x46566e, horizon: 0xffb848, ground: 0x9a6a3a, sunDir: [0.25, 0.1, -1], sunColor: 0xfff0a8, sunSize: 0.045, sunGlow: 0.22, sunGain: 1.2, clouds: 0.22, cloudLit: 0xffe0a0, cloudShade: 0x3a4a6a, cloudScale: 1.3, seed: 2, gain: 0.76 },
    key: { dir: [-0.6, 0.45, 0.8], color: 0xffd8a0, intensity: 2.9 },
    hemi: { sky: 0x3a5a8a, ground: 0x5a3a22, intensity: 0.55 },
    rim: { dir: [0.3, 0.25, -1], color: 0xffc060, intensity: 4.0 },
    kicker: { dir: [-0.85, 0.15, -0.55], color: 0x6a9adf, intensity: 1.2 },
    grade: { sat: 1.14, contrast: 1.22, vignette: 0.58, shadowTint: 0xb8ccff, highTint: 0xfff0d0 },
    cine: { teal: 0.75, rays: { strength: 1.1 } },
  },
  // orange sun on the horizon, violet-blue above and in the shade
  sunset: {
    sky: { zenith: 0x0e0c34, mid: 0x3a2a5e, horizon: 0xff8a30, ground: 0x3a2a34, sunDir: [0.18, 0.06, -1], sunColor: 0xffb060, sunSize: 0.06, sunGlow: 0.3, sunGain: 1.25, clouds: 0.3, cloudLit: 0xff9a50, cloudShade: 0x2a1a40, seed: 7, gain: 0.78 },
    key: { dir: [-0.6, 0.4, 0.75], color: 0xffc090, intensity: 2.5 },
    hemi: { sky: 0x4a4a9a, ground: 0x2a1a28, intensity: 0.6 },
    rim: { dir: [0.2, 0.25, -1], color: 0xff8a40, intensity: 4.2 },
    kicker: { dir: [-0.85, 0.12, -0.5], color: 0x7a86ff, intensity: 1.4 },
    grade: { sat: 1.14, contrast: 1.2, vignette: 0.6, shadowTint: 0xb8bcff, highTint: 0xffecd8 },
    cine: { teal: 0.6, rays: { strength: 1.2 } },
  },
  // cold moonlight, a warm lamp or fire picking out the near side
  night: {
    sky: { zenith: 0x02050e, mid: 0x0a1430, horizon: 0x24345a, ground: 0x0e121c, sunDir: [0.3, 0.3, -1], sunColor: 0xe0eaff, sunSize: 0.06, sunGlow: 0.2, sunGain: 1.1, clouds: 0.25, cloudLit: 0x3a4a78, cloudShade: 0x080c18, stars: 0.8, seed: 5, gain: 0.9 },
    key: { dir: [0.45, 0.65, 0.6], color: 0xb4c8ff, intensity: 2.0 },
    hemi: { sky: 0x1a2a5a, ground: 0x100c10, intensity: 0.55 },
    rim: { dir: [0.3, 0.35, -1], color: 0xc0d8ff, intensity: 3.4 },
    kicker: { dir: [-0.8, 0.15, -0.5], color: 0xff9a4a, intensity: 1.4 },
    grade: { sat: 1.1, contrast: 1.2, vignette: 0.62, shadowTint: 0xc8d4ff, highTint: 0xfff0e0 },
    cine: { teal: 0.35, rays: { strength: 0.75, color: 0xa8c8ff, threshold: 0.9 } },
    env: 0.3,
  },
  // poison dusk: an ember sun going down under a violet night, an amber key on the figures; the venom green lives
  // only in the glass, the rounds and the rim (never in the sky)
  venom: {
    sky: { zenith: 0x05040f, mid: 0x1e1438, horizon: 0xc0562a, ground: 0x1a120e, sunDir: [0.22, 0.07, -1], sunColor: 0xffa458, sunSize: 0.055, sunGlow: 0.26, sunGain: 1.1, clouds: 0.32, cloudLit: 0xb0603a, cloudShade: 0x0e0a1c, cloudScale: 1.1, stars: 0.5, seed: 8, gain: 0.82 },
    key: { dir: [-0.55, 0.5, 0.7], color: 0xffc890, intensity: 2.7 },
    hemi: { sky: 0x2a2858, ground: 0x1a140e, intensity: 0.5 },
    rim: { dir: [0.3, 0.35, -1], color: 0x9dff3a, intensity: 3.4 },
    kicker: { dir: [-0.8, 0.15, -0.5], color: 0xffa050, intensity: 1.3 },
    grade: { sat: 1.14, contrast: 1.24, vignette: 0.62, shadowTint: 0xbcc4ff, highTint: 0xffe8cc },
    cine: { teal: 0.45, rays: { strength: 1.0, color: 0xffb070 } },
    env: 0.12,
  },
  // the scarab king's coronation: a huge low sun burning gold behind the crown, a violet sky, warm sand, cool shade
  crown: {
    sky: { zenith: 0x0a0620, mid: 0x3a1e50, horizon: 0xf08030, ground: 0x5a3420, sunDir: [0.06, 0.3, -1], sunColor: 0xffd27a, sunSize: 0.075, sunGlow: 0.16, sunGain: 1.05, clouds: 0.26, cloudLit: 0xe0904a, cloudShade: 0x2a1438, cloudScale: 1.2, seed: 19, gain: 0.74 },
    key: { dir: [-0.55, 0.45, 0.8], color: 0xffcf96, intensity: 2.7 },
    hemi: { sky: 0x5a4a9a, ground: 0x4a2a1a, intensity: 0.55 },
    rim: { dir: [0.1, 0.3, -1], color: 0xffb040, intensity: 4.2 },
    kicker: { dir: [-0.85, 0.15, -0.5], color: 0x7a86ff, intensity: 1.3 },
    grade: { exposure: 0.9, sat: 1.2, contrast: 1.3, vignette: 0.64, shadowTint: 0xb4b8ff, highTint: 0xffecd0 },
    cine: { teal: 0.55, rays: { strength: 1.1, threshold: 1.3 }, haze: { density: 0.0015 } },
  },
  // the goddess's night: deep teal shade, the figures lit warm gold, jade only in the rim and the crystals
  jade: {
    sky: { zenith: 0x04040e, mid: 0x12163a, horizon: 0x1e3458, ground: 0x0c1218, sunDir: [0.08, 0.22, -1], sunColor: 0xa8c4ff, sunSize: 0, sunGlow: 0.18, sunGain: 0.9, clouds: 0.22, cloudLit: 0x3a4a7a, cloudShade: 0x060818, stars: 0.7, seed: 21, gain: 0.82 },
    key: { dir: [-0.5, 0.55, 0.7], color: 0xffd8a0, intensity: 2.4 },
    hemi: { sky: 0x1a2a52, ground: 0x0e1014, intensity: 0.5 },
    rim: { dir: [0.2, 0.4, -1], color: 0x7affc0, intensity: 3.6 },
    kicker: { dir: [-0.8, 0.2, -0.4], color: 0xffb070, intensity: 1.2 },
    grade: { sat: 1.1, contrast: 1.22, vignette: 0.62, shadowTint: 0xb4c0ff, highTint: 0xfff0d8 },
    cine: { teal: 0.6, rays: { strength: 0.8, color: 0xa8c8ff } },
    env: 0.12,
  },
  // a red moon behind, cold white light on the face
  blood: {
    sky: { zenith: 0x06040c, mid: 0x2a0a18, horizon: 0xb03a22, ground: 0x1a0c10, sunDir: [-0.12, 0.16, -1], sunColor: 0xff5a32, sunSize: 0.13, sunGlow: 0.3, sunGain: 1.1, clouds: 0.28, cloudLit: 0xd05a3a, cloudShade: 0x14060c, seed: 11, gain: 0.82 },
    key: { dir: [-0.55, 0.5, 0.7], color: 0xd0dcff, intensity: 2.2 },
    hemi: { sky: 0x2a2a4a, ground: 0x1a0c0c, intensity: 0.5 },
    rim: { dir: [0.1, 0.3, -1], color: 0xff4a22, intensity: 4.4 },
    kicker: { dir: [-0.8, 0.2, -0.4], color: 0x6a8aff, intensity: 1.2 },
    grade: { sat: 1.1, contrast: 1.22, vignette: 0.64, shadowTint: 0xc0c8ff, highTint: 0xffe0d0 },
    cine: { teal: 0.4, rays: { strength: 1.0 } },
    env: 0.12,
  },
  // firelight from behind and below, a cold blue night in the shade
  fire: {
    sky: { zenith: 0x04060e, mid: 0x1a1020, horizon: 0xc8541c, ground: 0x1a1010, sunDir: [0, 0.1, -1], sunColor: 0xff8a3a, sunSize: 0, sunGlow: 0.4, sunGain: 1.0, clouds: 0.45, cloudLit: 0xd8642a, cloudShade: 0x0a0a14, seed: 13, gain: 0.82 },
    key: { dir: [-0.4, 0.45, 0.8], color: 0xffb880, intensity: 2.2 },
    hemi: { sky: 0x1a2a4a, ground: 0x1a1010, intensity: 0.5 },
    rim: { dir: [0.2, 0.3, -1], color: 0xff7a2a, intensity: 4.4 },
    kicker: { dir: [-0.8, 0.2, -0.5], color: 0x5a90ff, intensity: 1.4 },
    grade: { sat: 1.12, contrast: 1.22, vignette: 0.62, shadowTint: 0xb0c0ff, highTint: 0xffe8d0, bloom: [0.45, 0.5, 1.7] },
    cine: { teal: 0.7, rays: { strength: 1.0 } },
    env: 0.12,
  },
  // a cold night key on the figure, the fire only behind and in the rim: blue against orange
  brazier: {
    sky: { zenith: 0x03050e, mid: 0x0e1430, horizon: 0x8a3a1a, ground: 0x10101a, sunDir: [0, 0.1, -1], sunColor: 0xff8a3a, sunSize: 0, sunGlow: 0.35, sunGain: 0.8, clouds: 0.4, cloudLit: 0x6a3a2a, cloudShade: 0x060810, stars: 0.4, seed: 13, gain: 0.85 },
    key: { dir: [-0.45, 0.6, 0.75], color: 0xa8c0ff, intensity: 2.1 },
    hemi: { sky: 0x1a2650, ground: 0x140e0c, intensity: 0.5 },
    rim: { dir: [0.2, 0.3, -1], color: 0xff7a2a, intensity: 4.6 },
    kicker: { dir: [-0.8, 0.2, -0.5], color: 0xffa050, intensity: 1.6 },
    grade: { sat: 1.12, contrast: 1.22, vignette: 0.64, shadowTint: 0xbcc8ff, highTint: 0xffe8d0, bloom: [0.32, 0.4, 2.2] },
    cine: { teal: 0.5, rays: { strength: 0.8, threshold: 1.4 } },
    env: 0.1,
  },
  // god-light: white-gold sun over a deep blue zenith (held deep in the middle sky so it never washes pale)
  divine: {
    sky: { zenith: 0x0e3486, mid: 0x4a82cc, horizon: 0xffd890, ground: 0xc89a68, sunDir: [0, 0.3, -1], sunColor: 0xfff0c0, sunSize: 0, sunGlow: 0.4, sunGain: 1.25, clouds: 0.36, cloudLit: 0xfff4e0, cloudShade: 0x5a70a8, seed: 4, gain: 0.76 },
    key: { dir: [-0.5, 0.6, 0.8], color: 0xfff0d0, intensity: 3.1 },
    hemi: { sky: 0x4a6aa8, ground: 0x7a5a38, intensity: 0.6 },
    rim: { dir: [0.25, 0.4, -1], color: 0xffe0a0, intensity: 3.8 },
    kicker: { dir: [-0.8, 0.2, -0.5], color: 0x7aa8ff, intensity: 1.2 },
    grade: { sat: 1.12, contrast: 1.2, vignette: 0.55, shadowTint: 0xc0d0ff, highTint: 0xfff2dc },
    cine: { teal: 0.6, rays: { strength: 1.3 } },
  },
  // lamplight in a dark room, moonlight at the window
  saloon: {
    sky: { zenith: 0x06060c, mid: 0x14101a, horizon: 0x3a2a28, ground: 0x140e0c, sunDir: [0.3, 0.25, -1], sunColor: 0xffb070, sunSize: 0, sunGlow: 0.4, sunGain: 0.6, clouds: 0, seed: 1, gain: 0.85 },
    key: { dir: [-0.5, 0.7, 0.6], color: 0xffcc90, intensity: 2.8 },
    hemi: { sky: 0x2a3050, ground: 0x1a120c, intensity: 0.55 },
    rim: { dir: [0.4, 0.4, -1], color: 0xffa860, intensity: 3.4 },
    kicker: { dir: [-0.8, 0.2, -0.4], color: 0x6a9aff, intensity: 1.3 },
    grade: { sat: 1.1, contrast: 1.22, vignette: 0.66, shadowTint: 0xb8c4ff, highTint: 0xffe8cc },
    cine: { teal: 0.6 },
    env: 0.1,
  },
  lamp: {
    sky: { zenith: 0x06060e, mid: 0x14101e, horizon: 0x3a2a30, ground: 0x100c0c, sunDir: [0.2, 0.6, -1], sunColor: 0xffc890, sunSize: 0, sunGlow: 0.4, sunGain: 0.6, clouds: 0, stars: 0.2, seed: 6, gain: 0.85 },
    key: { dir: [-0.5, 0.7, 0.6], color: 0xffd8a0, intensity: 2.2 },
    hemi: { sky: 0x2a2a4a, ground: 0x100c0c, intensity: 0.5 },
    rim: { dir: [0.3, 0.4, -1], color: 0xffb070, intensity: 3.2 },
    kicker: { dir: [-0.8, 0.2, -0.4], color: 0x7a90ff, intensity: 1.2 },
    grade: { sat: 1.1, contrast: 1.22, vignette: 0.66, shadowTint: 0xb8c0ff, highTint: 0xffeacc },
    cine: { teal: 0.55 },
    env: 0.1,
  },
  storm: {
    sky: { zenith: 0x04060e, mid: 0x141c34, horizon: 0x3a4a6a, ground: 0x10121a, sunDir: [0.2, 0.5, -1], sunColor: 0xd8e8ff, sunSize: 0, sunGlow: 0.3, sunGain: 0.8, clouds: 0.75, cloudLit: 0x5a6a90, cloudShade: 0x080a14, cloudScale: 0.9, seed: 9, gain: 0.88 },
    key: { dir: [0.4, 0.8, 0.5], color: 0xc8d8ff, intensity: 2.2 },
    hemi: { sky: 0x1c2446, ground: 0x120c10, intensity: 0.5 },
    rim: { dir: [0.2, 0.5, -1], color: 0xbfe0ff, intensity: 3.4 },
    kicker: { dir: [-0.8, 0.1, -0.4], color: 0xffa060, intensity: 1.3 },
    grade: { sat: 1.08, contrast: 1.22, vignette: 0.64, shadowTint: 0xc8d0ff, highTint: 0xfff0e0, bloom: [0.5, 0.45, 1.6] },
    cine: { teal: 0.4 },
    env: 0.2,
  },
  // the sandstorm: a dark bruised sky, the hot sun burning through, cool shade
  dust: {
    sky: { zenith: 0x16122a, mid: 0x5a3a3e, horizon: 0xdc9450, ground: 0x9a6a40, sunDir: [0.2, 0.25, -1], sunColor: 0xfff0c0, sunSize: 0.05, sunGlow: 0.42, sunGain: 1.2, clouds: 0.35, cloudLit: 0xe0a070, cloudShade: 0x2a2232, seed: 14, gain: 0.78 },
    key: { dir: [-0.5, 0.55, 0.7], color: 0xffdcb0, intensity: 2.8 },
    hemi: { sky: 0x4a5a8a, ground: 0x5a3a20, intensity: 0.6 },
    rim: { dir: [0.25, 0.35, -1], color: 0xffd090, intensity: 3.8 },
    kicker: { dir: [-0.8, 0.2, -0.4], color: 0x7a9aff, intensity: 1.2 },
    grade: { sat: 1.12, contrast: 1.22, vignette: 0.6, shadowTint: 0xbcc8ff, highTint: 0xffecd4 },
    cine: { teal: 0.65, rays: { strength: 1.1 } },
  },
};

// ------------------------------------------------------------------ posing

type PoseId = 'sky' | 'aim' | 'hip' | 'kneel' | 'crouch' | 'flip' | 'throw' | 'salute' | 'fire' | 'stride' | 'leap' | 'surf' | 'shield' | 'reload' | 'snipe' | 'draw';
const LEGS_EASY = (p: Poser) => p.aim('thigh_l', [0.12, -1, 0.12]).aim('shin_l', [0.05, -1, -0.05]).aim('thigh_r', [-0.18, -1, -0.05]).aim('shin_r', [-0.08, -1, 0]);
const LEGS_WIDE = (p: Poser) => p.aim('thigh_l', [0.32, -1, 0.15]).aim('shin_l', [0.12, -1, -0.08]).aim('thigh_r', [-0.32, -1, -0.18]).aim('shin_r', [-0.15, -1, 0.02]);
const POSES: Record<PoseId, (p: Poser) => void> = {
  // revolver to the sky, the claw to the earth
  sky: (p) => {
    p.rot('torso', -0.05, 0.1, 0.03).rot('head', -0.18, 0.1, -0.03);
    p.aim('arm_r', [-0.22, 0.97, 0.1], 0.4).aim('fore_r', [-0.08, 1, 0.16]);
    p.aim('arm_l', [0.36, -0.88, 0.3]).aim('fore_l', [0.42, -0.8, 0.44]);
    LEGS_WIDE(p);
  },
  // two-handed aim, wide stance
  aim: (p) => {
    p.rot('torso', 0, 0.25, 0).rot('head', 0.04, 0.18, 0);
    p.aim('arm_r', [-0.12, 0.08, 1]).aim('fore_r', [-0.02, 0.1, 1]);
    p.aim('arm_l', [-0.35, -0.2, 0.9]).aim('fore_l', [-0.7, 0.15, 0.7]);
    LEGS_WIDE(p);
  },
  // easy stance, iron lowered, the claw on the belt
  hip: (p) => {
    p.rot('torso', 0.06, -0.1, 0).rot('head', 0.1, -0.15, 0);
    p.aim('arm_r', [-0.18, -0.95, 0.2]).aim('fore_r', [-0.08, -0.55, 0.85]);
    p.aim('arm_l', [0.35, -0.9, -0.1]).aim('fore_l', [-0.3, -0.4, 0.6]);
    LEGS_EASY(p);
  },
  // down on one knee, head bowed
  kneel: (p) => {
    p.rot('torso', 0.15, 0, 0).rot('head', 0.38, 0, 0);
    p.aim('thigh_l', [0.12, -0.15, 1]).aim('shin_l', [0.02, -1, 0.05]);
    p.aim('thigh_r', [-0.12, -0.95, 0.25]).aim('shin_r', [0, -0.15, -1]);
    p.aim('arm_l', [0.15, -0.6, 0.8]).aim('fore_l', [0.05, -0.85, 0.5]);
    p.aim('arm_r', [-0.2, -0.95, 0.1]).aim('fore_r', [-0.1, -0.9, 0.4]);
  },
  // crouched, the claw reaching out
  crouch: (p) => {
    p.rot('torso', 0.4, 0, 0).rot('head', -0.28, 0, 0);
    p.aim('thigh_l', [0.3, -0.35, 0.9]).aim('shin_l', [0.05, -1, -0.35]);
    p.aim('thigh_r', [-0.3, -0.5, 0.8]).aim('shin_r', [-0.05, -1, -0.45]);
    p.aim('arm_l', [0.15, -0.55, 0.82]).aim('fore_l', [0.05, -0.5, 0.86]);
    p.aim('arm_r', [-0.4, -0.85, 0.2]).aim('fore_r', [-0.2, -0.6, 0.75]);
  },
  // flicking a coin off the claw, eyes up after it
  flip: (p) => {
    p.rot('torso', 0, 0.12, 0).rot('head', -0.32, 0.2, 0);
    p.aim('arm_l', [0.25, -0.35, 0.9]).aim('fore_l', [0.1, 0.85, 0.5]);
    p.aim('arm_r', [-0.2, -0.95, 0.1]).aim('fore_r', [-0.1, -0.7, 0.7]);
    LEGS_EASY(p);
  },
  // winding up a throw, the iron covering
  throw: (p) => {
    p.rot('torso', 0.05, 0.45, 0).rot('head', 0, -0.25, 0);
    p.aim('arm_l', [0.45, 0.55, -0.7]).aim('fore_l', [0.1, 0.95, -0.3]);
    p.aim('arm_r', [-0.15, -0.2, 0.97]).aim('fore_r', [-0.05, 0, 1]);
    p.aim('thigh_l', [0.2, -0.85, 0.5]).aim('shin_l', [0.05, -1, -0.1]).aim('thigh_r', [-0.2, -0.9, -0.45]).aim('shin_r', [-0.1, -0.95, -0.3]);
  },
  // tipping the hat brim with the claw
  salute: (p) => {
    p.rot('torso', 0, 0.08, 0).rot('head', 0.04, 0.1, 0.05);
    p.aim('arm_l', [0.4, -0.1, 0.9]).aim('fore_l', [-0.35, 0.9, 0.15]);
    p.aim('arm_r', [-0.18, -0.95, 0.2]).aim('fore_r', [-0.08, -0.55, 0.85]);
    LEGS_EASY(p);
  },
  // the iron out at arm's length, the claw up guarding the face
  fire: (p) => {
    p.rot('torso', 0.04, 0.3, 0).rot('head', 0.02, 0.2, 0);
    p.aim('arm_r', [-0.15, 0.06, 1]).aim('fore_r', [-0.02, 0.08, 1]);
    p.aim('arm_l', [0.6, 0.2, 0.75]).aim('fore_l', [0.05, 0.85, 0.5]);
    LEGS_WIDE(p);
  },
  // walking at the lens, iron hanging, the claw loose (what burns behind him is not his problem)
  stride: (p) => {
    p.rot('torso', 0.08, 0.06, 0).rot('head', 0.06, 0, 0);
    p.aim('thigh_l', [0.08, -0.9, 0.42]).aim('shin_l', [0.03, -1, 0.04]);
    p.aim('thigh_r', [-0.08, -0.92, -0.36]).aim('shin_r', [-0.03, -0.78, -0.62]);
    p.aim('arm_r', [-0.22, -0.95, -0.18]).aim('fore_r', [-0.1, -0.88, 0.35]);
    p.aim('arm_l', [0.3, -0.92, 0.22]).aim('fore_l', [0.18, -0.72, 0.6]);
  },
  // airborne: knees tucked, the iron down at the ground, the claw flung out
  leap: (p) => {
    p.rot('torso', 0.22, 0.1, 0.05).rot('head', 0.1, 0.1, 0);
    p.aim('thigh_l', [0.15, -0.2, 0.95]).aim('shin_l', [0.05, -0.98, 0.1]);
    p.aim('thigh_r', [-0.15, -0.6, 0.78]).aim('shin_r', [-0.05, -0.92, -0.38]);
    p.aim('arm_r', [-0.12, -0.45, 0.88]).aim('fore_r', [-0.05, -0.55, 0.84]);
    p.aim('arm_l', [0.9, 0.3, 0.2]).aim('fore_l', [0.7, 0.62, 0.3]);
  },
  // riding the board: knees bent, side-on, arms out
  surf: (p) => {
    p.rot('torso', 0.18, 0.55, 0).rot('head', 0.02, 0.4, 0);
    p.aim('thigh_l', [0.45, -0.75, 0.3]).aim('shin_l', [0.2, -0.95, -0.3]);
    p.aim('thigh_r', [-0.45, -0.75, 0.3]).aim('shin_r', [-0.2, -0.95, -0.3]);
    p.aim('arm_r', [-0.95, 0.2, 0.2]).aim('fore_r', [-0.9, 0.35, 0.2]);
    p.aim('arm_l', [0.9, 0.1, 0.35]).aim('fore_l', [0.8, 0.2, 0.55]);
  },
  // the claw up before the face like a shield, the iron firing under it
  shield: (p) => {
    p.rot('torso', 0.1, -0.2, 0).rot('head', 0.05, -0.1, 0);
    p.aim('arm_l', [0.3, 0.12, 0.95]).aim('fore_l', [-0.35, 0.72, 0.6]);
    p.aim('arm_r', [-0.2, -0.1, 0.97]).aim('fore_r', [-0.05, 0.04, 1]);
    LEGS_WIDE(p);
  },
  // the iron across the chest, the claw feeding it a round, eyes on the work
  reload: (p) => {
    p.rot('torso', 0.08, 0.1, 0).rot('head', 0.42, 0.2, 0);
    p.aim('arm_r', [-0.25, -0.85, 0.45]).aim('fore_r', [0.42, 0.15, 0.9]);
    p.aim('arm_l', [0.3, -0.8, 0.5]).aim('fore_l', [-0.35, 0.2, 0.9]);
    LEGS_EASY(p);
  },
  // on one knee, the long shot: the iron level, the claw steadying the elbow
  snipe: (p) => {
    p.rot('torso', 0.12, 0.15, 0).rot('head', 0.05, 0.12, 0);
    p.aim('thigh_l', [0.12, -0.15, 1]).aim('shin_l', [0.02, -1, 0.05]);
    p.aim('thigh_r', [-0.12, -0.95, 0.25]).aim('shin_r', [0, -0.15, -1]);
    p.aim('arm_r', [-0.1, 0.05, 1]).aim('fore_r', [0, 0.06, 1]);
    p.aim('arm_l', [-0.1, -0.5, 0.86]).aim('fore_l', [-0.6, 0.2, 0.77]);
  },
  // the quick draw: low, leaning in, the iron level at the hip
  draw: (p) => {
    p.rot('torso', 0.14, 0.2, 0).rot('head', -0.06, 0.12, 0);
    p.aim('arm_r', [-0.25, -0.9, 0.3]).aim('fore_r', [-0.05, -0.05, 1]);
    p.aim('arm_l', [0.55, -0.55, -0.3]).aim('fore_l', [0.4, -0.3, 0.4]);
    p.aim('thigh_l', [0.3, -0.9, 0.3]).aim('shin_l', [0.1, -1, -0.15]).aim('thigh_r', [-0.3, -0.95, -0.25]).aim('shin_r', [-0.12, -0.95, -0.1]);
  },
};

// ------------------------------------------------------------------ staging

/** how much of Sundown the lens takes: extreme close-up (the skull), close-up, waist-up, cowboy (mid-thigh up), full figure */
type Frame = 'ecu' | 'cu' | 'mcu' | 'cowboy' | 'full';
const FRAME_TOP: Record<Frame, number> = { ecu: 0.2, cu: 0.36, mcu: 0.56, cowboy: 0.76, full: 1 };

interface Poster {
  root: THREE.Object3D;
  /** what the lens frames (ignored for the hero when `frame` is given) */
  focus: THREE.Object3D[];
  /** frame the hero this tight (the top of his box down to this fraction of his height) */
  frame?: Frame;
  /** more things the frame must hold */
  with?: (THREE.Object3D | null | undefined)[];
  /** Sundown, when he is in the picture (the lens focuses on his chest unless `sharp` says otherwise) */
  hero?: RigInstance | null;
  sharp?: THREE.Object3D | V3 | null;
  lens: Lens;
  look: string;
  /** framing pieces at the lens */
  fg?: Fg[];
  /** light shafts: the look's (from the sun) unless a source or `false` is given */
  rays?: NonNullable<Cine['rays']> | false;
  sky?: Partial<SkyLook>;
  /** how far the sun swings off the lens axis (radians, + to the right) */
  sunYaw?: number;
  /** set the sun disc right behind this point as the lens sees it (a crown or a head cut out against the sun) */
  sunAt?: V3;
  lamps?: Shot['lamps'];
  cine?: Partial<Cine>;
  grade?: Shot['grade'];
}

type PosterFn = (k: Kit) => Generator<void, Poster, void>;

const put = (o: THREE.Object3D | null | undefined, parent: THREE.Object3D, p: V3, ry = 0, rx = 0, rz = 0) => {
  if (!o) return null;
  o.position.set(...p);
  o.rotation.set(rx, ry, rz);
  parent.add(o);
  return o;
};
const hAt = (root: THREE.Object3D) => (root.userData.heightAt as ((x: number, z: number) => number) | undefined) ?? (() => 0);
/** a thing set down on the sand at (x, z) */
const ground = (o: THREE.Object3D | null | undefined, root: THREE.Object3D, x: number, z: number, ry = 0, sink = 0.03) => put(o, root, [x, hAt(root)(x, z) - sink, z], ry);

function* sand(k: Kit, root: THREE.Object3D, seed: number, tint = 0, w = 14, d = 18, crest = 0.7) {
  const bed = TP.duneBed(w, d, seed, tint, crest, 1.6);
  put(k.mesh(bed), root, [0, 0, 0]);
  root.userData.heightAt = bed.heightAt;
  yield;
  return bed;
}

/** a brass (or venom) cartridge standing on its head, ~len metres tall */
function round(k: Kit, kind: 'brass' | 'venom', len = 0.12) {
  const r = hudRound(kind, 6);
  const m = k.mesh({ model: r.model, voxelSize: r.voxelSize, pivot: r.pivot }, 1, kind === 'venom' ? k.glowMat(1.4) : undefined);
  if (!m) return null;
  m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox!;
  m.scale.setScalar(len / Math.max(1e-4, b.max.z - b.min.z));
  const g = new THREE.Group();
  m.rotation.x = Math.PI / 2; // nose up, head on the ground
  g.add(m);
  return g;
}

/** the stock look when no run has handed SkillArt the player's rig yet */
function ensureHero(k: Kit) {
  if (k.heroSpec) return;
  try {
    k.heroSpec = (modelEntry('cowboy_stetson_punk')?.() as RigSpec | undefined) ?? null;
    k.heroKey = 'cowboy_stetson_punk:player';
  } catch (e) {
    console.warn('[skill art] hero failed', e);
  }
}
function lowest(o: THREE.Object3D) {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3();
  o.traverseVisible((c) => {
    if ((c as THREE.Mesh).isMesh) b.expandByObject(c);
  });
  return b.isEmpty() ? 0 : b.min.y;
}

/** Sundown (the player's own rig and iron) posed and stood on the sand at (x, z), turned to ry */
function sundown(k: Kit, root: THREE.Object3D, x: number, z: number, pose: PoseId, ry: number, o: { gun?: boolean; hat?: boolean; lift?: number } = {}) {
  ensureHero(k);
  const h = k.hero(o.gun ?? true);
  if (!h) return null;
  POSES[pose](h.pose);
  if (o.hat === false) h.rig.setPartVisible('hat', false);
  h.rig.root.rotation.y = ry;
  root.add(h.rig.root);
  h.rig.root.position.set(x, 0, z);
  h.rig.root.position.y = hAt(root)(x, z) - lowest(h.rig.root) - 0.02 + (o.lift ?? 0);
  return h;
}

/** a registry rig stood on the sand (its feet on the ground), turned to ry */
function creature(k: Kit, root: THREE.Object3D, key: string, s: number, x: number, z: number, ry: number, pose?: (r: RigInstance) => void, lift = 0) {
  const r = k.rig(key, s);
  if (!r) return null;
  pose?.(r);
  r.root.rotation.y = ry;
  root.add(r.root);
  r.root.position.set(x, 0, z);
  r.root.position.y = hAt(root)(x, z) - lowest(r.root) - 0.02 + lift;
  return r;
}

/** a scarab in flight (wings up) */
function flier(k: Kit, geo: RigInstance['geo'], s: number) {
  const r = new RigInstance(geo, { material: k.mat });
  r.root.scale.setScalar(s);
  r.nodes['wing_l']?.rotation.set(-0.35, 0, 1.05);
  r.nodes['wing_r']?.rotation.set(-0.35, 0, -1.05);
  return r;
}

/** a rigged rose vine (props/roses.ts) at a scale; geometry shared with the Guns N' Roses skill */
function roseVine(k: Kit, scale: number, bend = 0.3, side = 1) {
  const r = new RigInstance(buildRigGeo(roseVineRig(), 'rose_vine'), { material: k.mat });
  r.root.scale.setScalar(scale);
  r.nodes['stem2']?.rotation.set(bend, 0, side * 0.14);
  r.nodes['stem3']?.rotation.set(bend * 1.25, 0, side * 0.2);
  r.nodes['bloom']?.rotation.set(bend, 0, 0);
  return r;
}

/** a humanoid enemy rig recoiling from a hit, arms thrown up */
const recoil = (r: RigInstance) => {
  const p = new Poser(r);
  p.rot('torso', -0.28, 0.1, 0.05).rot('head', -0.4, 0.2, 0);
  p.aim('arm_l', [0.78, 0.5, 0.3]).aim('fore_l', [0.42, 0.88, 0.2]);
  p.aim('arm_r', [-0.72, 0.42, 0.45]).aim('fore_r', [-0.3, 0.9, 0.3]);
  p.aim('thigh_l', [0.18, -0.9, 0.35]).aim('shin_l', [0.12, -0.95, -0.25]);
  p.aim('thigh_r', [-0.15, -0.95, -0.2]).aim('shin_r', [-0.1, -0.97, 0.1]);
};
/** a humanoid enemy rig drawing down */
const gunman = (r: RigInstance) => {
  const p = new Poser(r);
  p.rot('torso', 0.05, 0.2, 0).rot('head', 0.02, 0.15, 0);
  p.aim('arm_r', [-0.12, 0.06, 1]).aim('fore_r', [-0.02, 0.08, 1]);
  p.aim('arm_l', [0.35, -0.9, 0.1]).aim('fore_l', [0.2, -0.85, 0.4]);
  p.aim('thigh_l', [0.28, -1, 0.12]).aim('shin_l', [0.1, -1, -0.05]).aim('thigh_r', [-0.28, -1, -0.15]).aim('shin_r', [-0.12, -1, 0]);
};
const face = (from: [number, number], to: [number, number]) => Math.atan2(to[0] - from[0], to[1] - from[1]);

/** a whiskey barrel with bottles stood on its lid */
function barrelBottles(k: Kit, n: number) {
  const g = new THREE.Group();
  const b = k.mesh('whiskey_barrel_1', 1);
  if (b) g.add(b);
  for (let i = 0; i < n; i++) {
    const bt = k.mesh('bottle_' + (i + 1), 1);
    if (bt) put(bt, g, [-0.15 + i * 0.22, 0.92, (i % 2) * 0.08], i);
  }
  return g;
}

/** the muzzle flash at the end of his iron: a hot tongue of flame along the barrel and a spit of sparks */
function muzzle(k: Kit, root: THREE.Object3D, h: { rig: RigInstance; pose: Poser } | null, size = 0.34) {
  if (!h) return null;
  root.updateMatrixWorld(true);
  const fore = h.rig.nodes['fore_r'];
  if (!fore) return null;
  const hand = h.pose.socket('hand_r');
  const dir = hand.clone().sub(fore.getWorldPosition(new THREE.Vector3())).normalize();
  const g = new THREE.Group();
  put(k.mesh(TP.flames(31, size * 0.6), 0.7, k.glowMat(1.4)), g, [0, 0, 0]);
  put(k.mesh(TP.embers(33, 7, size, size * 1.4), 1, k.glowMat(1.2)), g, [0, size * 0.4, 0]);
  g.position.copy(hand).addScaledVector(dir, 0.3);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  root.add(g);
  return g;
}

/** sand kicked up at (x, z), thrown along dir */
function kick(k: Kit, root: THREE.Object3D, x: number, z: number, dir: V3, seed: number, n = 50, len = 0.8) {
  return put(k.mesh(TP.dustSpray(seed, n, dir, 0.6, len)), root, [x, hAt(root)(x, z) + 0.04, z]);
}

/** a burning brazier */
function brazier(k: Kit) {
  const g = new THREE.Group();
  const b = k.mesh('rite_brazier', 1);
  if (b) g.add(b);
  put(k.mesh(TP.flames(4, 0.5), 1, k.glowMat(1.8)), g, [0, 0.8, 0]);
  return g;
}

/** a dimensional fire: a few flame tongues, a glow */
function blaze(k: Kit, root: THREE.Object3D, x: number, z: number, h: number, seed: number) {
  const m = k.glowMat(0.85);
  m.userData.tint.value.setRGB(1.0, 0.74, 0.42); // orange flame, never pink-white
  put(k.mesh(TP.flames(seed, h), 1.4, m), root, [x, hAt(root)(x, z) - 0.05, z], seed * 0.7);
  put(k.mesh(TP.flames(seed + 3, h * 0.7), 1.4, m), root, [x + 0.35, hAt(root)(x + 0.35, z + 0.2) - 0.05, z + 0.2], seed);
}

// ------------------------------------------------------------------ the posters

const POSTERS: Record<string, PosterFn> = {
  // SALOON SHOWDOWN: low from the right of the card table; Sundown draws on the gunslinger reeling at the lens's left
  // edge (a dark silhouette the lens melts), his iron's flame spitting past him; the chandelier only backlights the room
  *gun(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 2, 0x4a2a1c, 12, 14, 0);
    ground(k.mesh('back_bar', 0.9), root, -0.9, -3.0, 0.35);
    ground(k.mesh('piano', 0.9), root, -2.8, -1.4, 0.9);
    put(k.mesh('wheel_chandelier', 1.1, k.glowMat(0.3)), root, [-0.5, 2.7, -2.2]);
    yield;
    const h = sundown(k, root, 0.5, -0.6, 'fire', -0.62);
    // the claw low and ready at the hip, out from in front of his face
    if (h) h.pose.aim('arm_l', [0.32, -0.86, 0.36]).aim('fore_l', [0.12, -0.32, 0.94]);
    ground(k.mesh('table_cards', 1), root, 1.5, -1.6, 0.3);
    ground(k.mesh('chair_tipped', 1), root, -1.5, -1.2, 1.1);
    muzzle(k, root, h, 0.26);
    yield;
    const foe = () => {
      const r = k.rig('gunslinger', 1);
      if (!r) return null;
      recoil(r);
      return r.root;
    };
    return {
      root, hero: h?.rig, focus: [], frame: 'cowboy',
      lens: { yaw: 0.55, pitch: -0.2, fov: 40, fill: 0.9, sx: 0.26, roll: 0.08 },
      look: 'saloon',
      fg: [{ src: foe, u: -0.92, v: -1.05, d: 1.35, ground: true, ry: Math.PI - 0.1 }],
      rays: { at: [-0.5, 2.6, -2.2], strength: 0.7, color: 0xffc070, threshold: 1.7 },
      lamps: [{ pos: [-0.5, 2.4, -2.0], color: 0xffb060, intensity: 4.5, distance: 6 }, { pos: [1.8, 1.6, 1.2], color: 0xffd0a0, intensity: 3.2, distance: 4 }, { pos: [-1.6, 1.8, -0.4], color: 0x9ac0ff, intensity: 3, distance: 4 }],
    };
  },
  // SIX-GUN STORM: from the dirt, looking straight up the iron into the storm; venom rounds spiral round him, the bolt answers
  *gunstorm(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 3, 0x2a3040);
    const h = sundown(k, root, 0, 0, 'sky', -0.25);
    const ring: THREE.Object3D[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 3.2, r = 0.55 + i * 0.045;
      const o = put(round(k, 'venom', 0.16), root, [Math.cos(a) * r, 0.5 + i * 0.13, Math.sin(a) * r], a, a * 0.5, Math.PI / 2 + Math.cos(a));
      if (o) ring.push(o);
    }
    put(k.mesh(TP.stormCloud(3, 12), 1, k.material([0.5, 0.52, 0.66])), root, [0.5, 7.4, -5]);
    put(k.mesh(TP.lightningBolt(5, 4.4), 1.2, k.glow), root, [1.7, 5.6, -2.6], 0, 0, 0.18);
    put(k.mesh(TP.embers(6, 16, 2.4, 2.4), 1, k.glow), root, [0.2, 1.6, 0.2]);
    muzzle(k, root, h, 0.42);
    kick(k, root, 0, 0, [0.6, 0.3, 0.4], 7, 70, 1.1);
    kick(k, root, 0, 0, [-0.6, 0.3, -0.3], 8, 70, 1.1);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'full',
      lens: { yaw: -0.65, pitch: -0.3, fov: 42, fill: 0.9, sx: 0.04, roll: -0.14 },
      look: 'storm', sunYaw: 0.3,
      rays: { at: [1.7, 4.2, -2.6], strength: 1.2, color: 0xbfe0ff, threshold: 1.2 },
      lamps: [{ pos: [0.8, 2.6, -0.6], color: 0xbfe0ff, intensity: 5, distance: 5 }, { pos: [0, 1.2, 0.6], color: 0x9dff3a, intensity: 3, distance: 3 }],
    };
  },
  // SPEED LOADER: golden hour behind a broken wagon; the low sun cuts through the spokes of the wheel at the lens
  *rounds(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 4, 0, 14, 18);
    ground(k.mesh('wagon_1', 0.75), root, -2.0, -1.8, 0.9);
    ground(k.mesh('crate_stack_1', 1), root, 1.6, -1.4, -0.3);
    yield;
    const h = sundown(k, root, 0.45, 0, 'reload', 0.35);
    for (let i = 0; i < 3; i++) ground(k.mesh('cartridge_box_' + (i + 1), 1.2), root, 1.0 + i * 0.28, 0.45 - i * 0.2, i * 0.7);
    ground(k.mesh('att_locust_bandolier', 2), root, -0.3, 0.6, 0.4);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'cu',
      lens: { yaw: 0.8, pitch: -0.2, fov: 34, fill: 0.88, sx: -0.12, roll: -0.08 },
      look: 'sunset', sunYaw: -0.05, grade: { exposure: 0.88 },
    };
  },
  // VENOM ROUNDS: a toxic dusk; crouched over the tank, Pinch on the valve, two of Set's giant scorpions on the ridge
  *venom(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 5, 0x3a5a2a);
    const h = sundown(k, root, -0.45, 0.1, 'crouch', 0.5);
    ground(k.mesh('att_venom_tank', 1.6, k.glowMat(0.5)), root, 0.35, 0.3, -0.4);
    const p = k.rig('pinch', 0.85);
    if (p) put(p.root, root, [0.4, hAt(root)(0.4, 0.3) + 0.42, 0.3], 0.9);
    for (let i = 0; i < 5; i++) ground(round(k, 'venom', 0.13), root, -0.1 + i * 0.16, 0.8 - (i % 2) * 0.12, i);
    yield;
    creature(k, root, 'giant_scorpion', 1.4, -2.8, -3.6, 0.9);
    creature(k, root, 'giant_scorpion', 1.1, -4.4, -4.8, 1.1);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu', with: [p?.root],
      lens: { yaw: 0.85, pitch: -0.32, fov: 40, fill: 0.88, sx: -0.06, roll: 0.09, minH: 0.14 },
      look: 'venom', sunYaw: 0.18,
      fg: [{ src: () => round(k, 'venom', 0.18), u: 0.95, v: -1, d: 0.7, ground: true, lit: true }],
      // the tank's own green glow on the near side, a warm lamp from the lens so the bone and the iron read
      lamps: [{ pos: [0.3, 0.9, 0.9], color: 0x9dff3a, intensity: 1.6, distance: 2.2 }, { pos: [1.6, 1.4, 1.8], color: 0xffb878, intensity: 3.5, distance: 4.5 }],
    };
  },
  // RICOCHET: past the bottles on the barrel, Sundown takes aim from the far side; the first one bursts
  *bottles(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 6, 0, 14, 18);
    const h = sundown(k, root, 0, -1.4, 'aim', -0.2);
    muzzle(k, root, h, 0.4);
    ground(k.mesh('fence_broken_1', 1), root, -1.6, -2.6, 0.2);
    ground(k.mesh('cactus_saguaro_2', 1), root, 2.6, -4.2, 0.5);
    yield;
    const barrel = () => {
      const g = new THREE.Group();
      const b = k.mesh('whiskey_barrel_1', 1);
      if (b) g.add(b);
      for (let i = 0; i < 3; i++) {
        const bt = k.mesh('bottle_' + (i + 1), 1);
        if (bt) put(bt, g, [-0.22 + i * 0.2, 0.92, (i % 2) * 0.08], i);
      }
      put(k.mesh(TP.dustSpray(3, 40, [0.4, 0.8, 0.2], 0.7, 0.4), 1, k.glowMat(0.8)), g, [0.2, 1.0, 0]);
      return g;
    };
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: 0.05, pitch: -0.08, fov: 34, fill: 0.8, sx: 0.12, roll: -0.05 },
      look: 'sunset', sunYaw: -0.3,
      fg: [{ src: barrel, u: -0.82, v: -1, d: 1.3, ground: true, ry: 0.3, s: 0.62 }],
    };
  },
  // DEADEYE: the falcon of Horus stoops out of the sun over a long kneeling shot
  *horus(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 7, 0, 14, 18);
    const h = sundown(k, root, 0, 0, 'snipe', -0.7);
    const f = k.rig('ra_falcon', 0.5);
    if (f) put(f.root, root, [0.7, 2.3, -1.2], -0.9, 0.6, -0.3);
    muzzle(k, root, h, 0.3);
    ground(k.mesh('obelisk', 0.8), root, -3.6, -9, 0.2);
    ground(k.mesh('obelisk_broken', 0.8), root, 3.4, -10, -0.4);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'full',
      lens: { yaw: -0.1, pitch: -0.26, fov: 42, fill: 0.72, sx: -0.1, sy: -0.14, roll: -0.08, minH: 0.35 },
      look: 'gold', sky: { sunDir: [0.3, 0.42, -1], sunSize: 0.045 },
      rays: { strength: 1.3 },
    };
  },
  // SERKET: the goddess of jade light rises behind her kneeling champion
  *serket(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 8, 0x262630);
    const h = sundown(k, root, 0.3, 0.7, 'kneel', Math.PI + 0.15);
    const sg = creature(k, root, 'serket_girl', 1.35, -0.35, -1.1, 0.1, (r) => {
      const p = new Poser(r);
      p.aim('arm_l', [0.8, 0.35, 0.4]).aim('fore_l', [0.7, 0.55, 0.45]);
      p.aim('arm_r', [-0.8, 0.35, 0.4]).aim('fore_r', [-0.7, 0.55, 0.45]);
    });
    const p = k.rig('pinch', 0.8);
    creature(k, root, 'pinch', 0.8, 1.0, 1.4, -0.4);
    yield;
    return {
      root, hero: h?.rig, sharp: sg?.nodes['head'] ?? sg?.root ?? null, focus: [h?.rig.root, sg?.root].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: -0.2, pitch: -0.5, fov: 50, fill: 0.96, sy: 0.04, roll: 0.07, minH: 0.12 },
      look: 'jade',
      fg: [{ src: 'cave_crystal_cyan_s', u: 1.0, v: -1, d: 1.0, ground: true, s: 0.45, mat: k.glowMat(0.9) }],
      lamps: [{ pos: [-0.3, 2.6, 0.4], color: 0x7affc0, intensity: 3, distance: 4 }, { pos: [1.2, 0.9, 1.6], color: 0xffa860, intensity: 2.6, distance: 3 }],
    };
  },
  // JUDGEMENT: Anubis looms with the scales; Sundown stands his ground in the moonlight
  *anubis(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 9, 0x4a4a6a);
    const an = creature(k, root, 'anubis', 1, 1.1, -1.5, -0.35);
    creature(k, root, 'realm_scales', 0.42, -1.7, -1.4, 0.4);
    yield;
    const h = sundown(k, root, -0.35, 0.7, 'hip', 0.25);
    return {
      root, hero: h?.rig, focus: [h?.rig.root, an?.root].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.06, pitch: -0.42, fov: 44, fill: 0.95, sx: -0.04, roll: -0.05 },
      look: 'night', sky: { sunSize: 0.07, sunGain: 0.7, sunDir: [0.12, 0.42, -1] },
      fg: [{ src: () => brazier(k), u: -1.0, v: -1, d: 1.6, ground: true, s: 0.55, lit: true }],
      lamps: [{ pos: [-1.2, 1.4, 1.6], color: 0xff9a4a, intensity: 6, distance: 4 }],
    };
  },
  // THOTH: in the lamplight of his hall, the little god on the lectern, bookworms in the stacks
  *thoth(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 10, 0x4a3020, 12, 14, 0);
    ground(k.mesh('shelf', 1.3), root, -1.8, -1.9, 0.3);
    ground(k.mesh('shelf', 1.3), root, 1.6, -2.2, -0.3);
    const lec = ground(k.mesh('workshop_lectern', 1), root, -0.35, 0, 0.35);
    const topY = hAt(root)(-0.35, 0) + 1.2;
    put(k.mesh('workshop_open_tome', 0.8), root, [-0.35, topY, 0.02], 0.35, -0.3);
    const th = k.rig('thoth', 1.15);
    if (th) {
      th.nodes['wing_l']?.rotation.set(0, 0, -0.6);
      put(th.root, root, [-0.15, topY + 0.04, -0.1], 0.5);
    }
    yield;
    for (let i = 0; i < 3; i++) {
      creature(k, root, 'bookworm', 0.8, -1.2 + i * 0.5, 0.9 - (i % 2) * 0.3, i * 1.3);
    }
    ground(k.mesh('book', 1), root, 0.35, 0.6, 0.4);
    ground(k.mesh('myth_book', 1.5), root, -0.9, 0.5, 1.2);
    const h = sundown(k, root, 0.45, 0.3, 'hip', -0.6);
    if (h) h.pose.rot('head', -0.2, -0.45, 0);
    yield;
    return {
      root, hero: h?.rig, sharp: th?.root, focus: [], frame: 'mcu', with: [th?.root],
      lens: { yaw: -0.3, pitch: -0.18, fov: 36, fill: 0.9, sy: 0.02, roll: 0.05 },
      look: 'lamp',
      fg: [{ src: 'rite_candle', u: 0.95, v: -1, d: 0.9, ground: true, s: 1.0, mat: k.glowMat(1.2) }],
      rays: { at: [-0.2, 2.5, -1.2], strength: 1.1, color: 0xffc880, threshold: 0.9 },
      lamps: [{ pos: [-0.2, 2.2, 0.4], color: 0xffc070, intensity: 8, distance: 5 }, { pos: [0.9, 0.5, 1.2], color: 0xff9a4a, intensity: 3, distance: 2.5 }],
    };
  },
  // BASTET: moonlit; her lioness slinks past at the lens, Sundown holds the lantern up to the goddess
  *bastet(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 11, 0x5a5a7a);
    ground(k.mesh('statue_bastet', 0.8), root, -3.2, -8.5, 0.25);
    const li = creature(k, root, 'cleo_lioness', 1, -0.55, 0, Math.PI / 2, (r) => {
      r.nodes['neck']?.rotation.set(-0.15, 0, 0);
      r.nodes['head']?.rotation.set(-0.1, 0, 0);
    });
    yield;
    const h = sundown(k, root, 0.75, 0, 'crouch', -Math.PI / 2);
    put(k.mesh('lantern', 1.2, k.glowMat(1.2)), root, [1.2, hAt(root)(1.2, 0.3) + 0.02, 0.3]);
    return {
      root, hero: h?.rig, focus: [h?.rig.root, li?.root].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0, pitch: -0.1, fov: 32, fill: 0.94, sy: -0.06, minH: 0.14 },
      look: 'night', sky: { sunSize: 0.15, sunDir: [0.02, 0.16, -1], sunGain: 0.36, sunGlow: 0.08 },
      rays: false,
      lamps: [{ pos: [1.2, 0.7, 0.4], color: 0xffb060, intensity: 4, distance: 3 }],
    };
  },
  // RA: seen from behind, walking down an avenue of columns into the noon god's face
  *ra(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 12, 0, 14, 22);
    const sunMat = k.glowMat(0.7);
    sunMat.userData.tint.value.setRGB(0.8, 0.74, 0.62);
    const sf = put(k.mesh(TP.sunFace(), 1.05, sunMat), root, [0.3, 3.9, -9.5]);
    for (const [x, z, key] of [[-1.7, -1.6, 'column'], [1.8, -3.2, 'column'], [-1.9, -4.8, 'column_broken'], [1.9, -6.4, 'column']] as [number, number, string][]) ground(k.mesh(key, 0.9), root, x, z, x);
    ground(k.mesh('statue_ra', 1), root, -2.8, -7.5, 0.4);
    yield;
    const h = sundown(k, root, 0.1, 0.2, 'stride', Math.PI - 0.15);
    return {
      root, hero: h?.rig, focus: [], frame: 'cowboy',
      lens: { yaw: 0.04, pitch: -0.2, fov: 40, fill: 0.74, sx: -0.2, sy: -0.16 },
      look: 'divine',
      rays: sf ? { at: [0.3, 3.9, -9.5], strength: 1.4, threshold: 1.0 } : undefined,
      cine: { haze: { density: 0.005, start: 6 } },
    };
  },
  // SEKHMET: the lion of the goddess roars at the claw; braziers burn under her statue
  *sekhmet(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 13, 0x26262e);
    ground(k.mesh('statue_sekhmet', 1.05), root, 0.2, -4.2, 0);
    for (const x of [-2.0, 2.2]) {
      ground(k.mesh('rite_brazier', 1.2), root, x, -2.2, 0);
      put(k.mesh(TP.flames(x > 0 ? 3 : 8, 0.7), 1.2, k.glowMat(2.4)), root, [x, hAt(root)(x, -2.2) + 1.0, -2.2]);
    }
    yield;
    const li = creature(k, root, 'cleo_lion', 1, -0.1, 0.5, 0.15, (r) => {
      r.nodes['jaw']?.rotation.set(0.6, 0, 0);
      r.nodes['head']?.rotation.set(-0.3, 0.15, 0);
      r.nodes['neck']?.rotation.set(-0.25, 0, 0);
    });
    const h = sundown(k, root, 1.4, -1.3, 'shield', face([1.4, -1.3], [-0.1, 0.5]));
    const lh = li?.nodes['head'] ?? li?.root;
    return {
      root, hero: h?.rig, sharp: lh ?? null, focus: [lh].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.55, pitch: -0.2, fov: 38, fill: 0.7, sy: 0.02, roll: 0.07 },
      look: 'brazier', sunYaw: -0.4,
      rays: { at: [0.2, 3.6, -4.2], strength: 1.0 },
      lamps: [{ pos: [-2, 1.6, -2], color: 0xff8a3a, intensity: 4, distance: 5 }, { pos: [2.2, 1.6, -2], color: 0xff8a3a, intensity: 4, distance: 5 }, { pos: [1.0, 1.4, 2.0], color: 0xffb070, intensity: 7, distance: 4 }],
    };
  },
  // BROOD MOTHER: Pinch in her true size rears over the dune behind him, her brood boiling round his boots
  *brood(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 14, 0x9a6a5a);
    const big = k.rig('pinch', 12);
    if (big) {
      for (let i = 1; i <= 5; i++) big.nodes['tail' + i]?.rotation.set(-0.3, 0, 0);
      big.nodes['arm_l']?.rotation.set(0.6, 0.3, 0.3);
      big.nodes['arm_r']?.rotation.set(0.6, -0.3, -0.3);
      big.root.rotation.set(-0.55, 0.1, 0);
      root.add(big.root);
      big.root.position.set(0.3, 0, -3.2);
      big.root.position.y = hAt(root)(0.3, -3.2) - lowest(big.root) - 0.3;
    }
    yield;
    const h = sundown(k, root, 0, 0.4, 'stride', 0.1);
    kick(k, root, 0, 0.6, [0.2, 0.5, 1], 14, 50, 0.7);
    const kids: THREE.Object3D[] = [];
    for (let i = 0; i < 6; i++) {
      const a = -1.2 + i * 0.5;
      const p = creature(k, root, 'pinch', 0.7 + (i % 2) * 0.15, Math.sin(a) * 1.0, 0.5 + Math.cos(a) * 0.5, a + Math.PI);
      if (p) kids.push(p.root);
    }
    return {
      root, hero: h?.rig, focus: [h?.rig.root].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.15, pitch: -0.3, fov: 62, fill: 0.9, dist: 2.5, sy: -0.24, roll: -0.06, minH: 0.12 },
      look: 'sunset', sunYaw: 0.06,
    };
  },
  // PINCH: macro on the little goddess on her rock; Sundown kneels behind, out of focus, his claw held out
  *pinch(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 15);
    const rock = ground(k.mesh('rock_2', 0.65), root, 0, 0, 0.5);
    const p = k.rig('pinch', 1.15);
    if (p) {
      p.nodes['arm_l']?.rotation.set(0.4, 0.2, 0.2);
      p.nodes['arm_r']?.rotation.set(0.25, -0.2, -0.1);
      put(p.root, root, [0, hAt(root)(0, 0) + 0.33, 0.05], 0.55);
    }
    const h = sundown(k, root, 0.25, -1.4, 'crouch', -0.05);
    yield;
    return {
      root, hero: h?.rig, sharp: p?.root, focus: [p?.root, rock].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.35, pitch: -0.05, fov: 40, fill: 0.4, sx: -0.22, sy: -0.22, minH: 0.1, dist: 0.95 },
      look: 'gold', sunYaw: -0.45,
      cine: { dof: { blur: 3.6, max: 7 } },
    };
  },
  // LOCUST CLOUD: from the sand, up into a gold storm; the swarm turns on him like a tornado
  *swarm(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 16);
    const h = sundown(k, root, 0, 0, 'sky', 0);
    const sc = k.rig('scarab', 0.3);
    // two in three of the swarm hammered gold (they catch the sun), the rest blue-black
    const gs = k.rig('golden_scarab', 0.38);
    const fl: THREE.Object3D[] = [];
    if (sc) {
      for (let i = 0; i < 30; i++) {
        const a = i * 2.39996, y = 0.8 + i * 0.058, r = 0.46 + (y - 0.8) * 0.36;
        const r2 = flier(k, (i % 3 && gs ? gs : sc).geo, (0.22 + (i % 3) * 0.05) * (i % 3 && gs ? 1.28 : 1));
        fl.push(put(r2.root, root, [Math.cos(a) * r, y, Math.sin(a) * r * 0.8], a + 1.5, -0.4, Math.sin(a) * 0.4)!);
      }
    }
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: 0.1, pitch: -0.36, fov: 44, fill: 0.86, roll: 0.1, sy: -0.02 },
      look: 'gold', sunYaw: 0.18,
      rays: { strength: 1.3, occluded: 0.15 },
      // a warm fill from the lens: the swarm's shells keep their colour against the sun
      lamps: [{ pos: [0.5, 1.6, 2.0], color: 0xffc890, intensity: 7, distance: 5 }],
    };
  },
  // HELLFIRE: he walks out of the fire at the lens, burning scarabs falling around him
  *fire(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 17, 0x6a3a2a);
    for (let i = 0; i < 6; i++) blaze(k, root, -2.4 + i * 0.95, -1.6 - (i % 2) * 0.8, 1.1 + (i % 3) * 0.5, i + 2);
    put(k.mesh(TP.embers(9, 40, 5, 3.5), 1, k.glowMat(1.2)), root, [0, 1.8, -0.8]);
    yield;
    const sc = k.rig('scarab', 0.3);
    if (sc)
      for (let i = 0; i < 5; i++) {
        const r = flier(k, sc.geo, 0.28);
        const at: V3 = [-1.6 + i * 0.8, 1.3 + (i % 3) * 0.6, -1.0 - (i % 2) * 0.6];
        put(r.root, root, at, i * 1.3, -0.5, 0.3);
        put(k.mesh(TP.flames(i + 11, 0.35), 1, k.glowMat(2.4)), root, [at[0], at[1] - 0.05, at[2]]);
      }
    const h = sundown(k, root, 0, 0.6, 'stride', 0);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'cowboy',
      lens: { yaw: 0.0, pitch: -0.3, fov: 32, fill: 0.92, sx: 0.06, roll: -0.04 },
      look: 'brazier',
      fg: [{ src: () => k.mesh(TP.embers(3, 10, 0.8, 0.6), 1, k.glowMat(2)), u: -0.75, v: 0.35, d: 1.2, lit: true }],
      rays: { at: [0, 1.0, -2.0], strength: 1.0, threshold: 1.3 },
      lamps: [{ pos: [0, 1.0, -1.2], color: 0xff7a2a, intensity: 4, distance: 6 }],
      grade: { exposure: 0.85 },
    };
  },
  // DUNG BOMB: the throw; the ball hangs at the top of its arc over two husks who know what comes next
  *dung(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 18);
    const h = sundown(k, root, -1.0, 0.2, 'throw', 2.06);
    put(k.mesh('dung_bomb', 2.0), root, [0.1, 2.3, -0.5], 0.4, 0.3);
    kick(k, root, -1.0, 0.2, [-0.6, 0.4, 0.5], 18, 50, 0.7);
    creature(k, root, 'dumb_scarab', 1.0, -1.4, 0.9, 0.6);
    yield;
    const a = creature(k, root, 'husk', 1, 1.6, -1.2, -1.1, recoil);
    const b = creature(k, root, 'husk_v1', 1, 2.5, -2.2, -0.9, recoil);
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: 2.06 + Math.PI + 0.6, pitch: -0.16, fov: 46, fill: 0.9, sx: -0.4, roll: -0.08 },
      look: 'day', sunYaw: -0.3,
    };
  },
  // DUNG CROWN: the coronation at the beetle's eye level. The crowned ball stands against a huge low sun, the bone
  // crown cut out against the disc; the king's court bows round tribute coins; Sundown kneels behind, hat in the sand
  *dungcrown(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 19, 0xc8925a, 14, 20, 0.5);
    const ball = ground(k.mesh('dung_ball', 1.0), root, 0.3, 0.0, 0.5);
    const bb = new THREE.Box3().setFromObject(ball!);
    const bc = bb.getCenter(new THREE.Vector3());
    const crown = put(k.mesh('att_bone_crown', 1.8), root, [bc.x, bb.max.y - 0.05, bc.z], 0.3, 0.12);
    const ds = creature(k, root, 'dumb_scarab', 1.15, -0.34, 0.34, 1.9);
    // the court: two small scarabs bowed toward their king, the tribute in the sand at his ball
    creature(k, root, 'dumb_scarab', 0.6, 0.98, 0.6, -2.3);
    creature(k, root, 'dumb_scarab', 0.55, -0.95, 0.95, 2.6);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.39996, r = 0.42 + (i % 3) * 0.1;
      ground(k.mesh('gold_coin', 0.42), root, 0.3 + Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.35, a, 0.01);
    }
    const h = sundown(k, root, -1.15, -1.05, 'kneel', 0.75, { hat: false });
    const hi = h?.rig.geo.index['hat'];
    if (h && hi !== undefined) ground(new THREE.Mesh(h.rig.geo.parts[hi].geo, k.mat), root, -0.55, -0.55, 0.9, 0.04)?.rotation.set(0.12, 0.9, 2.8);
    yield;
    const cb = boxOf([crown ?? ball!]);
    return {
      root, hero: h?.rig, sharp: crown ?? ball, focus: [ball, crown, ds?.root].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.32, pitch: -0.1, fov: 36, fill: 0.84, sx: 0.12, sy: -0.1, roll: -0.05, minH: 0.12 },
      look: 'crown', sunAt: [(cb.min.x + cb.max.x) / 2, cb.max.y + 0.02, (cb.min.z + cb.max.z) / 2],
      fg: [{ src: 'skull_cow', u: 1.0, v: -1, d: 1.0, ground: true, s: 0.22, ry: 2.4 }],
      lamps: [{ pos: [1.2, 0.7, 1.6], color: 0xffc890, intensity: 2.6, distance: 3.2 }],
    };
  },
  // SUNROLLER: a long lens; the beetle and its ball on the crest against a huge setting sun, Sundown watching
  *sunroller(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 20, 0, 14, 22);
    const ball = ground(k.mesh('dung_ball', 2.4), root, 1.5, -6.0, 0.5);
    creature(k, root, 'dumb_scarab', 2.1, 0.55, -5.9, 1.4);
    const h = sundown(k, root, -0.6, 0, 'hip', Math.PI / 2 + 0.2);
    if (h) h.pose.rot('head', 0.05, 0.25, 0);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'cowboy',
      lens: { yaw: 0.0, pitch: -0.08, fov: 24, fill: 0.86, sx: -0.32, minH: 0.3 },
      look: 'gold', sky: { sunSize: 0.075, sunDir: [0.26, 0.09, -1], sunGain: 0.55, sunGlow: 0.2 },
      rays: { strength: 1.2, threshold: 1.0 },
      cine: { dof: { blur: 1.1 } },
    };
  },
  // SCARAB SHIELD: the armoured beetles orbit him and eat the lead; a gunslinger fires from the lens
  *scarab(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 21);
    const h = sundown(k, root, 0.3, -0.4, 'shield', 0.1);
    const sc = k.rig('golden_scarab', 0.54) ?? k.rig('scarab', 0.42);
    const ring: THREE.Object3D[] = [];
    if (sc)
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        const r = flier(k, sc.geo, 0.5);
        const at: V3 = [0.3 + Math.cos(a) * 0.55, 1.25 + Math.sin(a) * 0.4, 0.25];
        ring.push(put(r.root, root, at, Math.PI + 0.3 * Math.cos(a), -1.2, Math.cos(a) * 0.4)!);
      }
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu', with: ring,
      lens: { yaw: 0.02, pitch: -0.16, fov: 34, fill: 0.92, roll: -0.06 },
      look: 'gold', sunYaw: 0.25,
      lamps: [{ pos: [0.9, 1.6, 1.8], color: 0xffd0a0, intensity: 6, distance: 4.5 }],
    };
  },
  // DESERT HEART: the oasis at golden hour; the hat tipped against the low sun, the camel drinking at the trough behind
  *oasis(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 22, 0x5a4a3a, 14, 18);
    ground(k.mesh('palm_2', 1), root, 1.6, -1.6, 0.4);
    ground(k.mesh('palm_1', 1), root, -1.9, -1.2, 1.3);
    ground(k.mesh('well', 1), root, 1.1, -0.9, -0.5);
    ground(k.mesh('trough', 1), root, 0.7, 0.3, 0.3);
    const c = creature(k, root, 'camel', 0.9, 1.3, 0.9, -1.3, (r) => r.nodes['neck']?.rotation.set(0.6, 0, 0));
    yield;
    const h = sundown(k, root, -0.7, 0.4, 'salute', 0.3);
    return {
      root, hero: h?.rig, focus: [h?.rig.root, c?.root].filter(Boolean) as THREE.Object3D[],
      frame: 'cowboy',
      lens: { yaw: -0.45, pitch: -0.14, fov: 40, fill: 0.92, sx: -0.22, roll: 0.05 },
      look: 'gold', sunYaw: -0.3,
    };
  },
  // IRON RIBS: from inside a giant's ribcage, Sundown walking out of the sunset between the bones
  *ribs(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 23, 0x9a6a5a, 16, 22);
    ground(k.mesh('rib_arch', 0.7), root, 0, -2.6, 0.15, 0.15);
    ground(k.mesh('skull_giant', 0.7), root, -3.4, -7.5, 0.7);
    yield;
    const h = sundown(k, root, 0.1, 0.6, 'stride', 0);
    return {
      root, hero: h?.rig, focus: [], frame: 'full',
      lens: { yaw: 0.0, pitch: -0.16, fov: 46, fill: 0.66, sy: -0.14 },
      look: 'sunset', sky: { sunDir: [0, 0.14, -1] },
      rays: { strength: 1.4, occluded: 0.15 },
    };
  },
  // TUMBLEWEED LEGS: the sand storm; he vaults a rolling tumbleweed, another bowls past the lens
  *tumbleweed(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 24);
    const tw = ground(k.mesh('tumbleweed_1', 1.3), root, 0.1, 0.2, 0.4);
    ground(k.mesh('tumbleweed_2', 1), root, -2.2, -2.4, 1);
    ground(k.mesh('tumbleweed_1', 0.8), root, 2.4, -3.4, 2);
    const h = sundown(k, root, -0.1, 0, 'leap', 0.55, { lift: 1.05 });
    kick(k, root, 0.1, 0.2, [-0.8, 0.5, 0.2], 24, 70, 1.2);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'full',
      lens: { yaw: -0.3, pitch: -0.55, fov: 46, fill: 0.95, roll: 0.16, minH: 0.12 },
      look: 'dust', sunYaw: 0.2,
    };
  },
  // LUCKY COIN: the flip by moonlight; the coin hangs over his claw, the only warm light, the chest spilling behind
  *coins(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 25);
    const h = sundown(k, root, 0.55, 0, 'flip', -0.3);
    ground(k.mesh('chest_gold', 1.1), root, -1.0, -0.8, 0.5);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996, r = 0.3 + (i % 4) * 0.15;
      ground(k.mesh('gold_coin', 0.5), root, -1.0 + Math.cos(a) * r, -0.2 + Math.sin(a) * r * 0.6, a);
    }
    let coin: THREE.Object3D | null = null;
    if (h) {
      const c = h.pose.socket('hand_l');
      coin = put(k.mesh('gold_coin', 1.0, k.glowMat(1.1)), root, [c.x, c.y + 0.45, c.z], 0.6, 0.9);
    }
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu', with: [coin],
      lens: { yaw: -0.75, pitch: -0.28, fov: 34, fill: 0.9, sx: 0.06, roll: -0.08 },
      look: 'night', sunYaw: 0.5,
      lamps: coin ? [{ pos: [coin.position.x - 0.3, coin.position.y, coin.position.z + 0.4], color: 0xffb050, intensity: 4.5, distance: 2.4 }] : undefined,
    };
  },
  // MOMENTUM: down the dune face on the board, side-on, the spray behind, the horizon tipped
  *board(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 26, 0, 14, 18);
    const h = sundown(k, root, 0, 0, 'surf', 1.35, { lift: 0.1 });
    if (h) {
      const b = k.mesh('board_driftwood', 1);
      if (b) {
        b.rotation.y = Math.PI / 2;
        b.position.set(0, -0.06, 0.03);
        h.rig.root.add(b);
      }
      h.rig.root.rotation.z = -0.18;
    }
    put(k.mesh(TP.dustSpray(26, 90, [-1, 0.7, 0.1], 0.6, 1.3)), root, [-0.6, hAt(root)(-0.6, 0) + 0.1, 0]);
    ground(k.mesh('cactus_saguaro_3', 0.9), root, -2.6, -4.2, 0.4);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'full',
      lens: { yaw: 0.75, pitch: -0.12, fov: 48, fill: 0.86, sx: 0.06, roll: 0.32, minH: 0.12 },
      look: 'sunset', sunYaw: -0.35,
    };
  },
  // SHERIFF STAR: high noon; the star stands in the sand at the lens, he leans on the wanted board, the marshal waits far off
  *star(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 27, 0, 14, 22);
    const wb = ground(k.mesh('wanted_board_1', 0.85), root, -2.2, -2.6, 0.5);
    const h = sundown(k, root, 0.2, -0.2, 'draw', Math.PI - 0.1);
    put(k.mesh('att_sheriff_star', 3.2, k.glowMat(0.35)), root, [-0.55, hAt(root)(-0.55, -0.9) + 0.12, -0.9], 0.4, -0.2);
    ground(k.mesh('signpost_2', 1), root, 1.6, -1.6, -0.4);
    yield;
    creature(k, root, 'dust_marshal_1', 0.7, -1.2, -10, 0.1, gunman);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: -0.1, pitch: -0.08, fov: 28, fill: 0.9, sx: 0.34, roll: -0.04 },
      look: 'day', sunYaw: -0.3,
      cine: { dof: { blur: 1.4 } },
    };
  },
  // DYNAMITE: he walks away from the blast; the night goes orange behind him
  *dynamite(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 28, 0x6a5a6a);
    for (let i = 0; i < 5; i++) blaze(k, root, -2.6 + i * 0.55, -2.0 - (i % 2) * 0.5, 2.0 + (i % 3) * 0.8, i + 20);
    put(k.mesh(TP.embers(28, 50, 6, 5), 1, k.glowMat(1.1)), root, [-1.2, 2.6, -1.4]);
    put(k.mesh(TP.stormCloud(4, 9), 1, k.material([0.6, 0.42, 0.36])), root, [-1.5, 5.6, -4]);
    for (let i = 0; i < 4; i++) put(k.mesh(i % 2 ? 'board_driftwood' : 'tnt_crate_2', 0.35), root, [-1.6 + i * 0.5, 1.4 + (i % 3) * 0.7, -1.0 - (i % 2) * 0.6], i * 1.7, i * 0.9, i * 1.3);
    yield;
    const h = sundown(k, root, 0.3, 0.4, 'stride', Math.PI / 2);
    kick(k, root, 0.3, 0.4, [-1, 0.35, 0], 28, 60, 0.9);
    return {
      root, hero: h?.rig, focus: [], frame: 'full',
      lens: { yaw: 0.12, pitch: -0.14, fov: 34, fill: 0.8, sx: 0.22, roll: 0.06, minH: 0.2 },
      look: 'night', sunYaw: -0.4,
      rays: { at: [-1.4, 1.6, -2.2], strength: 1.2, color: 0xffa050, threshold: 1.3 },
      lamps: [{ pos: [-1.2, 1.6, -1.4], color: 0xff7a2a, intensity: 5, distance: 7 }],
      grade: { sat: 1.12, contrast: 1.14, vignette: 0.6, bloom: [0.5, 0.5, 1.7] },
    };
  },
  // BLOOD MOON: the vulture on the skull at the lens; bats across a red moon; the iron levelled
  *blood(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 29, 0x6a2a2a);
    const h = sundown(k, root, 0.3, -0.2, 'aim', -Math.PI / 2 - 0.25);
    muzzle(k, root, h, 0.34);
    const bats: THREE.Object3D[] = [];
    for (let i = 0; i < 4; i++) {
      const b = k.rig('cave_bat', 0.8);
      if (b) bats.push(put(b.root, root, [-0.6 + i * 0.9, 3.4 + (i % 2) * 0.6, -4.5 - i * 0.5], i, 0.3)!);
    }
    yield;
    const vul = () => {
      const g = new THREE.Group();
      const s = k.mesh('skull_cow', 0.8);
      if (s) g.add(s);
      const v = k.rig('vulture', 0.6);
      if (v) put(v.root, g, [0, 0.28, 0], 0.6, 0.15);
      return g;
    };
    return {
      root, hero: h?.rig, focus: [], frame: 'cowboy',
      lens: { yaw: 0.0, pitch: -0.14, fov: 30, fill: 0.84, sx: 0.12, roll: 0.05 },
      look: 'blood', sky: { sunGain: 0.75, sunSize: 0.12, sunDir: [-0.04, 0.12, -1] },
      fg: [{ src: vul, u: -0.85, v: -1, d: 1.6, ground: true, ry: 1.2, s: 0.6 }],
    };
  },
  // SNAKE EYES: two bone dice tumble in the lamplight over the felt, Sundown leaning in
  *dice(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 31, 0x4a2a1c, 12, 14, 0);
    ground(k.mesh('back_bar', 0.9), root, 0, -2.4, 0);
    const tb = ground(k.mesh('table_cards', 1.1), root, 0, 0.3, 0.2);
    const top = hAt(root)(0, 0.3) + 1.12;
    const d1 = put(k.mesh(diceModel(false), 0.55), root, [-0.12, top + 0.45, 0.45], 0.5, 0.8, 0.3);
    const d2 = put(k.mesh(diceModel(false), 0.55), root, [0.14, top + 0.3, 0.5], -0.35, 0.3, 1.1);
    for (let i = 0; i < 6; i++) put(k.mesh('gold_coin', 0.3), root, [0.3 + (i % 2) * 0.06, top + i * 0.012, 0.25], i * 0.7, -Math.PI / 2);
    put(k.mesh('wheel_chandelier', 1, k.glowMat(0.5)), root, [0, 2.6, 0]);
    yield;
    const h = sundown(k, root, 0, -0.5, 'hip', 0);
    if (h) h.pose.rot('head', 0.3, 0, 0);
    return {
      root, hero: h?.rig, sharp: d1, focus: [d1, d2, h?.rig.nodes['head']].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.55, pitch: -0.1, fov: 30, fill: 0.92, sx: 0.04, roll: 0.09 },
      look: 'saloon',
      cine: { dof: { blur: 2.6, max: 5 } },
      rays: { at: [0, 2.5, 0], strength: 1.2, color: 0xffc070, threshold: 0.9 },
      lamps: [{ pos: [0, 2.2, 0.2], color: 0xffb060, intensity: 4.5, distance: 5 }],
    };
  },
  // DEAD MAN'S DRAW: over the dead man's shoulder; Sundown deals across the table by one candle
  *deadman(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 32, 0x3a2a3a, 12, 14, 0);
    ground(k.mesh('table_bare', 1.1), root, 0, 0, 0);
    const top = hAt(root)(0, 0) + 0.9;
    put(k.mesh('rite_candle', 1.3, k.glowMat(1.2)), root, [-0.2, top, 0.05]);
    put(k.mesh(diceModel(true), 0.45), root, [0.1, top + 0.06, 0.2], -0.6, 0, -Math.PI / 2);
    put(k.mesh('card_scatter', 0.8), root, [0.15, top, -0.1], 0.3);
    yield;
    const h = sundown(k, root, 0.05, -0.85, 'hip', 0);
    const sk = () => {
      const r = k.rig('toon_skeleton', 1);
      if (!r) return null;
      new Poser(r).rot('head', 0.2, 0.3, 0).rot('torso', 0.1, 0, 0);
      return r.root;
    };
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: -0.25, pitch: -0.12, fov: 32, fill: 0.9, sx: 0.22, roll: -0.05 },
      look: 'lamp',
      fg: [{ src: sk, u: -0.8, v: -1, d: 1.2, ground: true, ry: 0.4 }],
      rays: { at: [-0.2, top + 0.35, 0.05], strength: 1.0, color: 0xffc070, threshold: 1.0 },
      lamps: [{ pos: [-0.2, 1.5, 0.05], color: 0xffb060, intensity: 7.5, distance: 4.5 }, { pos: [1.2, 1.6, -1.6], color: 0x6a8aff, intensity: 5, distance: 4.5 }],
    };
  },
  // RUSSIAN ROULETTE: tight on the skull, the open cylinder at the cheek, one red lamp
  *roulette(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 33, 0x4a2a1c, 12, 14, 0);
    ground(k.mesh('back_bar', 0.9), root, 0, -2.4, 0.1);
    const h = sundown(k, root, 0, 0, 'reload', 0.4);
    let cyl: THREE.Object3D | null = null;
    if (h) {
      h.pose.rot('head', 0.1, 0.35, 0);
      const c = h.pose.socket('hand_l');
      cyl = put(k.mesh(cylinderModel([true, false, false, false, false, false]), 0.5), root, [c.x, c.y + 0.12, c.z + 0.05], 0.4, -0.5, 0.2);
    }
    yield;
    const head = h?.rig.nodes['head'];
    return {
      root, hero: h?.rig, sharp: head ?? null, focus: [head, cyl].filter(Boolean) as THREE.Object3D[],
      lens: { yaw: 0.6, pitch: -0.06, fov: 30, fill: 0.86, sx: 0.1, roll: -0.08 },
      look: 'saloon',
      rays: false,
      lamps: [{ pos: [0.9, 1.9, 0.4], color: 0xff4a2a, intensity: 10, distance: 4 }, { pos: [-0.8, 1.6, -0.6], color: 0x6a8aff, intensity: 4, distance: 3 }],
      cine: { dof: { blur: 3 } },
    };
  },
  // GUNS N' ROSES: the thorned roses arch over him like a jungle gate, a broken guitar stuck in the sand
  *roses(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 34, 0x8a3a4a);
    const vines: THREE.Object3D[] = [];
    for (const [x, z, sc, ry, b, s] of [[-0.95, -0.5, 1.7, 0.6, 0.34, 1], [1.0, -0.6, 1.55, 2.6, 0.36, -1], [-0.3, -1.3, 1.25, 1.5, 0.2, 1]] as [number, number, number, number, number, number][]) vines.push(ground(roseVine(k, sc, b, s).root, root, x, z, ry)!);
    ground(k.mesh('workshop_guitar', 1.1), root, 0.9, 0.5, -0.4);
    yield;
    const h = sundown(k, root, 0, 0, 'fire', 0.35);
    muzzle(k, root, h, 0.36);
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: 0.75, pitch: -0.42, fov: 46, fill: 0.82, sx: -0.08, roll: -0.08, minH: 0.25 },
      look: 'sunset',
      fg: [{ src: () => roseVine(k, 0.4, 0.5, 1).root, u: 1.0, v: -1, d: 0.9, ground: true, ry: 2 }],
      lamps: [{ pos: [0.2, 1.6, 1.0], color: 0xff6a7a, intensity: 4, distance: 3 }],
    };
  },
  // RIDE THE LIGHTNING: the bolt comes down the raised iron; the storm lights up from inside
  *lightning(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 35, 0x4a5a7a);
    const h = sundown(k, root, 0, 0, 'sky', 0.15);
    put(k.mesh(TP.stormCloud(3, 14), 1, k.material([0.5, 0.52, 0.66])), root, [0.4, 7.6, -4]);
    let tip: V3 = [0, 2.3, 0];
    if (h) {
      const m = h.pose.socket('hand_r');
      tip = [m.x, m.y + 0.25, m.z];
      put(k.mesh(TP.lightningBolt(4, 4.2), 0.7, k.glowMat(0.5)), root, [m.x + 0.05, m.y + 0.25 + 1.5, m.z], 0, 0, 0.04);
    }
    put(k.mesh(TP.embers(6, 10, 1.0, 1.0), 1, k.glowMat(0.6)), root, [tip[0], tip[1] - 0.2, tip[2]]);
    ground(k.mesh('rock_large_3', 0.8), root, -2.2, -2.6, 1);
    yield;
    return {
      root, hero: h?.rig, focus: [], frame: 'mcu',
      lens: { yaw: 0.6, pitch: -0.12, fov: 38, fill: 0.92, sx: -0.06, roll: -0.12 },
      look: 'storm',
      rays: { at: tip, strength: 0.5, color: 0xcfe6ff, threshold: 2.0 },
      lamps: [{ pos: [tip[0] + 0.3, tip[1], tip[2] + 0.5], color: 0xbfe0ff, intensity: 2.5, distance: 4 }],
      grade: { bloom: [0.28, 0.3, 2.4] },
    };
  },
  // MOON CHARM: a huge moon over the broken obelisk, Sundown on the rock, the sand wolves singing on the ridge
  *moon(k) {
    const root = new THREE.Group();
    yield* sand(k, root, 36, 0x5a6a8a, 14, 22);
    const rock = ground(k.mesh('boulder_1', 0.55), root, 0.5, -0.2, 0.4, 0.2);
    ground(k.mesh('obelisk_broken', 1), root, -1.2, -6, 0.3);
    const h = sundown(k, root, 0.55, -0.2, 'salute', -0.2, { lift: 0 });
    if (h) h.rig.root.position.y = Math.max(h.rig.root.position.y, hAt(root)(0.5, -0.2) + 1.0);
    yield;
    const wolves: THREE.Object3D[] = [];
    for (let i = 0; i < 3; i++) {
      const w = creature(k, root, 'sand_wolf', 1, -1.6 - i * 0.7, -1.4 - i * 0.6, 0.9 - i * 0.2, (r) => {
        r.nodes['neck']?.rotation.set(-0.7, 0, 0);
        r.nodes['head']?.rotation.set(-0.4, 0, 0);
        r.nodes['jaw']?.rotation.set(0.35, 0, 0);
      });
      if (w) wolves.push(w.root);
    }
    return {
      root, hero: h?.rig, focus: [], frame: 'cu',
      lens: { yaw: 0.05, pitch: -0.1, fov: 30, fill: 0.62, sx: -0.05, sy: -0.06, roll: 0.04 },
      look: 'night', sky: { sunSize: 0.2, sunDir: [-0.02, 0.13, -1], sunGlow: 0.16, sunGain: 0.4 },
      rays: { strength: 0.9, color: 0xc8d8ff, threshold: 0.9 },
    };
  },
};

// ------------------------------------------------------------------ the lens and the light

const rotY = (d: V3, a: number): V3 => [d[0] * Math.cos(a) + d[2] * Math.sin(a), d[1], -d[0] * Math.sin(a) + d[2] * Math.cos(a)];

/** frame and light a poster: the lens on its subject, the framing pieces at the glass, the look turned with the camera */
/** the part of Sundown a frame takes: the top `FRAME_TOP` of his box, the skull alone for an extreme close-up */
function heroBox(h: RigInstance, f: Frame) {
  if (f === 'ecu' && h.nodes['head']) return boxOf([h.nodes['head']]);
  const b = boxOf([h.root]);
  b.min.y = b.max.y - (b.max.y - b.min.y) * FRAME_TOP[f];
  return b;
}

function posterShot(k: Kit, p: Poster, aspect = ASPECT, display: 'screen' | 'scene' = 'scene'): Shot {
  const H = hAt(p.root);
  p.root.updateMatrixWorld(true);
  const box = p.frame && p.hero ? heroBox(p.hero, p.frame) : boxOf(p.focus.length ? p.focus : [p.root]);
  for (const o of p.with ?? []) if (o) box.union(boxOf([o]));
  const cam = posterCam(box, p.lens, aspect, H);
  if (p.fg) framing(k, p.root, cam, aspect, p.fg, H);
  const L = LOOKS[p.look] ?? LOOKS.day;
  const yaw = Math.atan2(cam.pos[0] - cam.look[0], cam.pos[2] - cam.look[2]);
  const sy = { ...L.sky, ...(p.sky ?? {}) };
  sy.sunDir = p.sunAt ? [p.sunAt[0] - cam.pos[0], p.sunAt[1] - cam.pos[1], p.sunAt[2] - cam.pos[2]] : rotY(sy.sunDir, yaw + (p.sunYaw ?? 0));
  const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  let sharp: V3 = [c.x, c.y, c.z];
  if (p.sharp instanceof THREE.Object3D) {
    const v = boxOf([p.sharp]).getCenter(new THREE.Vector3());
    sharp = [v.x, v.y, v.z];
  } else if (Array.isArray(p.sharp)) sharp = p.sharp;
  else if (p.hero) {
    p.hero.root.updateMatrixWorld(true);
    const head = p.frame === 'ecu' || p.frame === 'cu' ? p.hero.nodes['head'] : null;
    const v = head ? boxOf([head]).getCenter(new THREE.Vector3()) : (p.hero.sockets['chest']?.getWorldPosition(new THREE.Vector3()) ?? boxOf([p.hero.root]).getCenter(new THREE.Vector3()));
    sharp = [v.x, v.y, v.z];
  }
  const rays = p.rays === false ? undefined : { ...(L.cine.rays ?? { strength: 0.8 }), ...(p.rays ?? {}) };
  return {
    root: p.root,
    cam,
    sky: sy,
    key: { ...L.key, dir: rotY(L.key.dir, yaw), center: [c.x, c.y, c.z], radius: Math.max(size.x, size.y, size.z) * 0.7 + 2.5 },
    hemi: L.hemi,
    // the rim edges the silhouette; any hotter and sunlit bone blooms
    rim: { ...L.rim, intensity: Math.min(L.rim.intensity, 3.4) * 0.8, dir: rotY(L.rim.dir, yaw) },
    kicker: { ...L.kicker, dir: rotY(L.kicker.dir, yaw) },
    lamps: p.lamps,
    grade: { ...L.grade, ...(p.grade ?? {}) },
    env: L.env,
    cine: cine({ ...L.cine, ...(p.cine ?? {}), rays, haze: { ...(L.cine.haze ?? {}), ...(p.cine?.haze ?? {}) }, dof: { focus: sharp, ...(L.cine.dof ?? {}), ...(p.cine?.dof ?? {}) } }),
    display,
  };
}

/** extra vignettes that are not upgrades (board moves) */
export const NECK_SLICER = { key: 'neck_slicer', title: 'THE NECK SLICER' } as const;

/** the Shot for a vignette key (a family from skillFamily(), or 'neck_slicer'), framed for a w/h aspect */
export function* vignetteShot(key: string, k: Kit, aspect = ASPECT, display: 'screen' | 'scene' = 'scene'): Generator<void, Shot, void> {
  if (key === NECK_SLICER.key) return yield* neckSlicerShot(k, aspect, display);
  const it = (POSTERS[key] ?? POSTERS.gun)(k);
  let r = it.next();
  while (!r.done) {
    yield;
    r = it.next();
  }
  yield;
  return posterShot(k, r.value, aspect, display);
}

/**
 * Photograph one vignette right now (blocking: model building + one studio shot).
 * For a texture in the world use display 'scene' and sample it ×2; for UI/HUD use 'screen'.
 */
export function bakeVignette(renderer: THREE.WebGLRenderer, key: string, w: number, h: number, o: { hero?: RigSpec | null; heroKey?: string; gun?: RigSpec | null; display?: 'screen' | 'scene' } = {}) {
  const studio = new CardStudio(renderer);
  const kit = new Kit(o.hero ?? null, o.heroKey ?? '', o.gun ?? ((modelEntry('revolver_standard')?.() as RigSpec | undefined) ?? null));
  try {
    const it = vignetteShot(key, kit, w / h, o.display ?? 'screen');
    let r = it.next();
    while (!r.done) r = it.next();
    return studio.shoot(r.value, w, h, 2);
  } finally {
    kit.dispose();
    studio.dispose();
  }
}

/** photo size of a tarot card's 66×88 window (the unlock cinematic's world card) */
const TAROT_WORLD_ART: [number, number] = [168, 224];

/** bakes and caches the vignette photos; textures are linear-light ×0.5 (sample ×2) */
export class SkillArt {
  private cache = new Map<string, THREE.Texture>();
  private queue: string[] = [];
  private job: Generator<void, void, void> | null = null;
  private gun: RigSpec | null = null;
  private hero: RigSpec | null = null;
  private heroKey = '';

  /** the cached photo for an upgrade (null until baked) */
  texture(def: UpgradeDef) {
    return this.cache.get(skillFamily(def)) ?? null;
  }

  /** the cached photo for a vignette key ('neck_slicer', a family), null until baked */
  textureKey(key: string) {
    return this.cache.get(key) ?? null;
  }

  /** queue vignettes by key (e.g. NECK_SLICER.key) */
  requestKeys(keys: string[]) {
    for (const f of keys) if (!this.cache.has(f) && !this.queue.includes(f)) this.queue.push(f);
  }

  /** the player's rig for vignettes that show Sundown (default: the stock look) */
  setHero(spec: RigSpec | null, key: string) {
    this.hero = spec;
    this.heroKey = key;
  }

  /** the player's revolver for vignettes that show it */
  setGun(spec: RigSpec | null) {
    if (spec) this.gun = spec;
  }

  request(defs: UpgradeDef[]) {
    for (const d of defs) {
      const f = skillFamily(d);
      if (!this.cache.has(f) && !this.queue.includes(f)) this.queue.push(f);
    }
  }

  get busy() {
    return this.queue.length > 0 || !!this.job;
  }

  /** time-sliced baking; call once a frame */
  step(renderer: THREE.WebGLRenderer, budgetMs = 8) {
    if (!this.job && this.queue.length) this.job = this.bake(renderer);
    if (!this.job) return;
    const t0 = performance.now();
    try {
      do {
        if (this.job.next().done) {
          this.job = null;
          break;
        }
      } while (performance.now() - t0 < budgetMs);
    } catch (e) {
      console.warn('[skill art] bake failed', e);
      this.job = null;
      this.queue.length = 0;
    }
  }

  private *bake(renderer: THREE.WebGLRenderer): Generator<void, void, void> {
    this.gun ??= (modelEntry('revolver_standard')?.() as RigSpec | undefined) ?? null;
    const studio = new CardStudio(renderer);
    const kit = new Kit(this.hero, this.heroKey, this.gun);
    try {
      while (this.queue.length) {
        const fam = this.queue[0];
        try {
          const tarot = fam.startsWith('tarot:') ? TAROT.find((d) => d.key === fam.slice(6)) : null;
          // tarot dioramas are framed for the 66×88 window and lit for the world here
          const size = tarot ? TAROT_WORLD_ART : SKILL_ART;
          // baked once per hero, gun and card: memory for the run, disk for later sessions
          const pk = Prints.key('skill', this.heroKey, this.gun?.name ?? '', fam, `${size[0]}x${size[1]}`, 'scene');
          let cv = yield* awaitPrint(pk);
          if (!cv) {
            const it = tarot ? tarot.scene(kit) : vignetteShot(fam, kit);
            let r = it.next();
            while (!r.done) {
              yield;
              r = it.next();
            }
            yield;
            cv = yield* studio.shootSteps(tarot ? { ...r.value, display: 'scene' } : r.value, size[0], size[1], 2);
            Prints.put(pk, cv);
          }
          this.cache.set(fam, printTexture(cv, THREE.SRGBColorSpace));
        } catch (e) {
          console.warn('[skill art] vignette failed', fam, e);
        }
        this.queue.shift();
        kit.flush();
        yield;
      }
    } finally {
      kit.dispose();
      studio.dispose();
    }
  }

  dispose() {
    this.job = null;
    this.queue.length = 0;
    for (const t of this.cache.values()) t.dispose();
    this.cache.clear();
  }
}

/** every vignette key (for previews / prebaking) */
export const SKILL_FAMILIES = [...Object.keys(POSTERS), NECK_SLICER.key];
