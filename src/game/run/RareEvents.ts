// RARE EVENTS: a day (from the second on) sometimes brings something nobody planned for. About one day in
// six, or for sure after the Strange Brew road (run/Routes), one of these lands on it. They reuse
// the ride's own actors and models; run/Replay times and runs them.
//
//   MOJO'S WARES        the Fool's scruffy terrier turns up between waves with a bundle of goods
//                       (a staged choice: a lucky bone for gold, a gold chest for coffee gum, an ear scratch)
//   HERE COMES THE SUN  a swarm of golden scarabs boils out of the sand mid-wave (Khepri's runaway children)
//   ECLIPSE             high noon goes black: the noon wave is fought as a night, souls x1.5
//   BLOOD MOON          the night wave turns red and an old bounty rides again (a past boss, the wave holds
//                       until it falls; a gold chest when it does)
import * as THREE from 'three';
import type { StageSetKit, StageSpec } from '../cine/Stage';
import type { ChoiceOption } from '../ui/Choice';
import type { EnvPreset } from '../world/Env';
import { PRESETS } from '../world/Env';
import { RiteSet } from './RiteKit';
import { CoffeeGum } from './MythRoad';
import { rnd } from '../../engine/math/rand';

export type RareId = 'terrier' | 'scarabs' | 'eclipse' | 'bloodmoon';

export interface RareDef {
  id: RareId;
  /** the callout and its line */
  name: string;
  sub: string;
  /** the title card's line (a few words; empty: the event shows itself) */
  tag?: string;
  color: string;
  weight: number;
}

export const RARE: RareDef[] = [
  { id: 'terrier', name: "MOJO'S WARES", sub: 'A scruffy dog with a bundle', color: '#ffd36b', weight: 1.2 },
  { id: 'scarabs', name: 'HERE COMES THE SUN', sub: 'A golden scarab swarm', color: '#ffd040', weight: 1.2 },
  { id: 'eclipse', name: 'ECLIPSE', sub: 'Noon goes dark  ·  souls x1.5', tag: 'Souls x1.5', color: '#ff9a5a', weight: 1 },
  { id: 'bloodmoon', name: 'BLOOD MOON', sub: 'An old bounty rides again', color: '#ff4a3a', weight: 0.8 },
];
/** the chance a day brings one (from day 2) */
export const RARE_CHANCE = 0.17;
export const rareById = (id: string | null | undefined) => RARE.find((r) => r.id === id) ?? null;

export function rollRare(r: () => number = () => rnd.next()): RareDef {
  let x = r() * RARE.reduce((a, b) => a + b.weight, 0);
  for (const d of RARE) if ((x -= d.weight) <= 0) return d;
  return RARE[0];
}

// ------------------------------------------------------------------ skies
/** the sun behind the moon: a black zenith, a copper ring of dawn all round the horizon */
export const ECLIPSE_SKY: EnvPreset = {
  ...PRESETS.todDeep,
  zenith: 0x05060c, horizon: 0x8a4a2a, ground: 0x241a18, sunColor: 0xffb070, sunIntensity: 0.75, hemiSky: 0x4a3a52, hemiGround: 0x2a1e1a,
  hemiIntensity: 0.62, fog: 0x2a1c1c, fogNear: 14, fogFar: 170, exposure: 1.16, stars: 0.9, clouds: 0.2, cloudColor: 0x5a3a2a,
};
/** the blood moon: a red night */
export const BLOOD_SKY: EnvPreset = {
  ...PRESETS.todNight,
  zenith: 0x1a0406, horizon: 0x7a1612, ground: 0x2a1012, sunColor: 0xff6a52, sunIntensity: 1.0, hemiSky: 0x8a3436, hemiGround: 0x2a1414,
  hemiIntensity: 0.7, fog: 0x3a0e0e, fogNear: 14, fogFar: 160, exposure: 1.14, stars: 0.85, clouds: 0.35, cloudColor: 0x6a1a18,
};

// ------------------------------------------------------------------ Mojo's wares
export interface WareOption extends ChoiceOption {
  id: 'bone' | 'gum' | 'pet';
}
/** what the dog has in his bundle (the coffee gum trade needs a stick of it) */
export function mojoWares(): WareOption[] {
  const gum = CoffeeGum.n > 0;
  return [
    { id: 'bone', title: 'A Lucky Bone', prop: 'bone', body: '+3 luck, gold +10%', footer: '50 gold' },
    { id: 'gum', title: 'Coffee Gum Trade', prop: 'coffee_gum', body: 'a gold chest', footer: gum ? 'one stick of coffee gum' : 'you have no coffee gum' },
    { id: 'pet', title: 'Scratch His Ears', mark: 'PET', body: 'full health', footer: 'free' },
  ];
}

/** the dog's pitch: his bundle and a lantern on the sand, the terrier sat in the middle wagging */
export function mojoStage(): StageSpec {
  let wag = 1;
  return {
    dist: 4.2,
    presenter: 'items',
    set: (k: StageSetKit) => {
      const s = new RiteSet(k);
      s.prop('crate_stack_1', -2.1, -0.9, { yaw: 0.35, scale: 0.8 });
      s.prop('barrel_1', 2.0, -0.8, { yaw: -0.4, scale: 0.85 });
      const lamp = s.prop('lantern', 1.35, -0.2, { yaw: -0.2 });
      const dog = s.fig('myth_terrier', 0, -0.25, { scale: 1.35, look: 0.8, breathe: 0 });
      if (dog)
        dog.anim = (f, t) => {
          // a tail going like a metronome, the head cocked one way then the other, a panting jaw
          f.rot('tail', 0, Math.sin(t * 13 * wag) * 0.55 * wag, 0);
          f.rot('head', 0, 0, Math.sin(t * 0.8) * 0.22);
          f.rot('jaw', Math.abs(Math.sin(t * 7)) * 0.16);
          f.rot('body', Math.sin(t * 7) * 0.015);
        };
      s.speak(dog, 'meerkat', { near: 2.2, lift: 0.12 });
      if (lamp) s.every(0.2, () => s.flame(lamp.position.clone().add(new THREE.Vector3(0, 0.32, 0)), 0.05));
      s.every(0.6, () => s.motes(s.at(0, -0.3).add(new THREE.Vector3(0, 0.5, 0)), 1, [0xffe39a, 0xfff4d0], 0.5));
      s.onPick(() => {
        wag = 1.8;
        s.motes(s.at(0, -0.3).add(new THREE.Vector3(0, 0.6, 0)), 18, [0xffd36b, 0xfff4d0], 0.6);
      });
      return s;
    },
    lines: [{ text: 'Yap! Yap yap!  (He has a bundle. He wants to trade.)' }, { who: 'sundown', text: 'Mojo. You run a store now?' }, { text: 'Rrrf.' }],
    replies: [{ text: 'Yip!' }, { text: '*crunch crunch* Hrrf!' }, { text: '(His leg goes like a drum.)' }],
  };
}
