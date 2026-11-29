// THE TRAIL RITES: Egyptian rituals, Greek myths of the Ptolemaic road and a fortune teller, staged on
// the trail between waves (TrailEvents rolls them in with the stranger, Doc Hapi and the rest). Each
// one is a small set of real sculpted models (models/props/rites.ts) built by run/RiteKit as a custom
// stage set, speakers whose words type out in 3D, and choices that bend the build for the rest of the
// ride (stat modifiers that carry across sub-areas), a day (the tarot), or a weighing (Charon's obol).
//
//   canopic    Four Jars for the Sons of Horus   give an organ: liver / lungs / stomach / intestines
//   mouth      The Opening of the Mouth          the adze, Maat's feather, open your own iron jaw
//   bookdead   Spells for the Underworld         Heart of Stone (30B), Little Help (6), Yesterday (17)
//   reeds      A Mirage of the Field of Reeds    barley, the lotus pool, staying a while
//   apophis    The Sun Goes Out                  Apophis' chaos bargain
//   sphinx     The Riddle of the Sphinx          answer by choosing; wrong answers bite
//   charon     Pay the Ferryman                  Don't Fear the Reaper: one weighing forgiven
//   pandora    Whatever You Do, Don't Open It    Pandora's Box, the seal, Hope at the bottom
//   sisyphus   One Must Imagine Him Happy        push with him, push it over (it comes back), walk on
//   medusa     Do Not Look Back                  eyes down, I Saw Her Standing There, the shield, a gem
//   sirens     Song on the Water (Nile)          wax, Sweet Child O' Mine, While My Guitar Gently Weeps
//   prometheus Fire for the Taking               Light My Fire, Break On Through, the eagle
//   tarot      Past, Present, Future             three cards that change the next day; turn one
//
// Lasting effects that are not plain stats (less healing, Hope at low health, the tarot's day) are
// read back from the stat sheet's sources, so they survive the carry between sub-areas.
import * as THREE from 'three';
import type { EventDeps, TrailEvent, TrailOption } from './TrailEvents';
import type { StageSetKit } from '../cine/Stage';
import type { StatId } from '../combat/Stats';
import { RiteSet, type Fig } from './RiteKit';
import { SHADOW_POSES, kneelDrop, shadowHumanRig } from '../models/shadowHuman';
import { APOPHIS_SEGS, HAIR_SNAKES } from '../models/props/rites';
import { modelEntry } from '../models/lookup';
import { dayOf, firstWaveOfDay, WAVES_PER_DAY } from './Days';
import { rnd } from '../../engine/math/rand';
import type { RigSpec } from '../../engine/voxel/Rig';

type Mod = [StatId, 'flat' | 'pct' | 'mult', number];
const GOOD = '#9dff3a', BAD = '#ff6a3a', GOLDC = '#ffd36b', ODD = '#c77df0';
const W = (d: EventDeps) => Math.max(1, d.ctx.run.wave);
const price = (d: EventDeps, base: number) => Math.round(base * (1 + W(d) * 0.03));
function pay(d: EventDeps, n: number) {
  if (d.ctx.run.gold < n) {
    d.ctx.toast('NOT ENOUGH GOLD', '#ff8a6a', `${n} gold`);
    return false;
  }
  d.ctx.run.gold -= n;
  return true;
}
function perm(d: EventDeps, src: string, mods: Mod[]) {
  d.player.stats.add(mods.map(([stat, type, value]) => ({ stat, type, value, source: src })));
}
const toast = (d: EventDeps, title: string, sub: string, col = GOOD) => d.ctx.toast(title, col, sub);
/** an event wound: a share of current health that never kills */
function hurt(d: EventDeps, frac: number, of: 'hp' | 'max' = 'hp') {
  const p = d.player;
  const a = Math.min((of === 'hp' ? p.hp : p.maxHp) * frac, p.hp - 1);
  if (a > 0) p.applyDamage(a, 'event', false);
}
/** one weighing of the heart forgiven (the next death is weighed as if it were one fewer) */
function lighterHeart(d: EventDeps) {
  d.ctx.run.deaths = Math.max(-1, (d.ctx.run.deaths ?? 0) - 1);
}
const has = (d: EventDeps, src: string) => d.player.stats.mods.some((m) => m.source === src);
function gold(d: EventDeps, n: number) {
  d.ctx.run.gold += n;
  d.ctx.run.totalGold += n;
}

// ------------------------------------------------------------------ lasting effects
export const SRC = {
  liver: 'Imsety (the liver)',
  lungs: 'Hapy (the lungs)',
  stomach: 'Duamutef (the stomach)',
  guts: 'Qebehsenuef (the intestines)',
  hope: 'Elpis (Hope)',
  hopeLit: 'Hope burning',
};
/** sources of tarot day modifiers: source -> the waves it holds and the value it carries then */
const DAY_MODS = new Map<string, { from: number; to: number; value: number }>();

/** the run's rite effects that are not plain stats; one per TrailEvents (rebuilt from the sheet after a carry) */
export class Rites {
  private lastWave = -1;
  private hook = () => this.tick();
  constructor(private d: EventDeps) {
    const p = d.player as unknown as { heal(n: number): number; __riteHeal?: boolean };
    if (!p.__riteHeal) {
      p.__riteHeal = true;
      const orig = p.heal.bind(p);
      p.heal = (n: number) => orig(n * this.healMul());
    }
    d.ctx.engine.onAfterUpdate.push(this.hook);
  }
  /** the liver is gone: tonics and hearts sit badly */
  healMul() {
    return has(this.d, SRC.liver) ? 0.62 : 1;
  }
  private tick() {
    const d = this.d;
    if (!d.ctx.world.group.parent) return this.dispose();
    const p = d.player;
    // Hope at the bottom of the jar: below 30% health she burns
    if (has(d, SRC.hope)) {
      const low = p.alive && p.hp < p.maxHp * 0.3;
      const lit = has(d, SRC.hopeLit);
      if (low && !lit) {
        perm(d, SRC.hopeLit, [['gunDmg', 'pct', 0.3], ['regen', 'flat', 2.5], ['moveSpeed', 'pct', 0.08]]);
        toast(d, 'HOPE BURNS', '+30% gun damage while you are low', GOLDC);
      } else if (!low && lit) p.stats.removeSource(SRC.hopeLit);
    }
    // the tarot's day: cards hold their waves, then fall away
    const w = d.ctx.run.wave;
    if (w !== this.lastWave) {
      this.lastWave = w;
      let opened = false;
      for (const m of [...p.stats.mods]) {
        const e = DAY_MODS.get(m.source);
        if (!e) continue;
        if (w > e.to) {
          p.stats.removeSource(m.source);
          continue;
        }
        const want = w >= e.from ? e.value : 0;
        if (m.value !== want) {
          p.stats.removeSource(m.source);
          p.stats.add({ ...m, value: want });
          if (want !== 0) opened = true;
        }
      }
      if (opened) toast(d, 'THE CARDS TURN', 'The reading holds for this day', ODD);
    }
  }
  dispose() {
    const l = this.d.ctx.engine.onAfterUpdate, i = l.indexOf(this.hook);
    if (i >= 0) l.splice(i, 1);
  }
}

// ------------------------------------------------------------------ shared poses
const P = {
  present: { arm_l: [-0.55, 0, 0.12], fore_l: [-0.75, 0, 0], arm_r: [-0.55, 0, -0.12], fore_r: [-0.75, 0, 0] },
  raise: { arm_l: [-2.6, 0, 0.35], fore_l: [-0.3, 0, 0], arm_r: [-2.6, 0, -0.35], fore_r: [-0.3, 0, 0], head: [-0.25, 0, 0] },
  bow: { torso: [0.35, 0, 0], head: [0.35, 0, 0], arm_l: [-0.3, 0, 0.05], arm_r: [-0.3, 0, -0.05] },
  recoil: { torso: [-0.25, 0, 0], head: [-0.2, 0, 0], arm_l: [-1.2, 0, 0.6], fore_l: [-1.0, 0, 0], arm_r: [-1.2, 0, -0.6], fore_r: [-1.0, 0, 0] },
} as Record<string, Record<string, [number, number, number]>>;
const kneelFig = (f: Fig | null) => {
  if (!f) return;
  const hip = (shadowHumanRig('man').meta?.hipY as number) ?? 0.9;
  f.root.position.y -= kneelDrop(hip) * (f.height / 1.76);
};

/** the set being played (an option's effect can reach into it: the boulder rolls, the jar bursts) */
let live: RiteSet | null = null;
function setOf(k: StageSetKit) {
  live = new RiteSet(k);
  return live;
}

// ================================================================== EGYPT
const ORGANS: { key: 'liver' | 'lungs' | 'stomach' | 'guts'; god: string; jar: string; song: string; body: string; footer: string; mods: Mod[]; reply: string }[] = [
  {
    key: 'liver', god: 'IMSETY', jar: 'rite_jar_imsety', song: 'LIVER LET DIE',
    body: 'Imsety keeps the liver. Venom runs hot in your marrow, but no tonic ever sits well again.',
    footer: '+50% status potency, +10 poison stacks, +6% status chance · healing -38%',
    mods: [['statusPower', 'pct', 0.5], ['poisonStacks', 'flat', 10], ['statusChance', 'flat', 0.06], ['regen', 'mult', 0.6]],
    reply: 'Imsety takes it gently. Your blood turns green at the edges.',
  },
  {
    key: 'lungs', god: 'HAPY', jar: 'rite_jar_hapy', song: 'BREATHE',
    body: 'Hapy keeps the lungs. With no breath to lose you never tire, but your ribs ring hollow.',
    footer: '+70 stamina, +60% stamina regen · -20% max health',
    mods: [['staminaMax', 'flat', 70], ['staminaRegen', 'pct', 0.6], ['maxHp', 'pct', -0.2]],
    reply: 'The baboon sniffs it, chatters, and seals the jar. You will never be out of breath again.',
  },
  {
    key: 'stomach', god: 'DUAMUTEF', jar: 'rite_jar_duamutef', song: 'HUNGRY LIKE THE WOLF',
    body: 'Duamutef keeps the stomach. Hunger becomes a weapon: every hit feeds you, and nothing else does.',
    footer: '+5% lifesteal, +25% gold · no regeneration',
    mods: [['lifesteal', 'flat', 0.05], ['goldGain', 'pct', 0.25], ['regen', 'mult', 0]],
    reply: 'The jackal growls over it like a bone. Now you hunt to eat.',
  },
  {
    key: 'guts', god: 'QEBEHSENUEF', jar: 'rite_jar_qebehsenuef', song: 'FREE BIRD',
    body: 'Qebehsenuef keeps the intestines. Hollow and light as a falcon you fly, and bruise like one.',
    footer: '+14% push speed, +12% jump, +8% dodge · -25% armor',
    mods: [['moveSpeed', 'pct', 0.14], ['jump', 'pct', 0.12], ['dodge', 'flat', 0.08], ['armor', 'pct', -0.25]],
    reply: 'The falcon screams once. You feel like you could ride the wind.',
  },
];

function canopicSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_canopic_chest', 0, -1.0, { scale: 1.3 });
  s.prop('rite_embalm_bed', -2.3, -0.6, { yaw: 0.35 });
  s.prop('rite_offering_table', 2.3, -0.5, { yaw: -0.45 });
  const braz = [s.prop('rite_brazier', -1.25, -0.35, { yaw: 0.4 }), s.prop('rite_brazier', 1.3, -0.4, { yaw: -0.4 })];
  const priest = s.shadowFig('man', 0.85, 0.05, { yaw: -0.3, pose: P.present });
  s.speak(priest, 'anubis', { near: 2.6 });
  // his assistant kneels at the bed, winding linen round the dead man's feet
  const aide = s.shadowFig('man', -2.2, 0.0, { yaw: Math.PI * 0.85, look: 0.2, height: 1.7, pose: { ...SHADOW_POSES.kneel, torso: [0.45, 0, 0], head: [0.3, 0, 0], arm_l: [-1.1, 0, 0.15], fore_l: [-0.7, 0, 0], arm_r: [-1.0, 0, -0.15], fore_r: [-0.8, 0, 0] } });
  kneelFig(aide);
  if (aide) aide.anim = (f, t) => {
    f.rot('fore_l', Math.sin(t * 3) * 0.3, 0, Math.cos(t * 3) * 0.2);
    f.rot('fore_r', -Math.sin(t * 3) * 0.3, 0, -Math.cos(t * 3) * 0.2);
  };
  s.prop('rite_scroll_jar', -3.3, -1.1, { scale: 0.8, yaw: 1 });
  s.prop('rite_sherds', 1.9, 0.3);
  s.every(0.12, () => {
    for (const b of braz) if (b) {
      const p = b.position.clone().add(new THREE.Vector3(0, 0.86, 0));
      s.flame(p, 0.17);
      if (Math.random() < 0.5) s.embers(p, 2);
      if (Math.random() < 0.25) s.smoke(p.add(new THREE.Vector3(0, 0.3, 0)), 1, [0xa8a098, 0x8a827a], 0.35);
    }
  });
  s.every(0.5, () => s.motes(s.at(0, -1.0).add(new THREE.Vector3(0, 1.0, 0)), 2, [0xffe39a, 0xfff4d0], 0.6));
  s.onPick((i) => {
    priest?.gest(i < 4 ? P.raise : P.bow, 1);
    if (i < 4) s.motes(s.at(0, -1.0).add(new THREE.Vector3(0, 1.1, 0)), 30, [0x9dff3a, 0xffe39a], 0.9);
  });
  return s;
}

const canopic: TrailEvent = {
  id: 'canopic',
  heading: 'Four Jars for the Sons of Horus',
  minWave: 4,
  weight: 1.4,
  can: (d) => ORGANS.some((o) => !has(d, SRC[o.key])),
  stage: (d) => ({
    set: canopicSet,
    presenter: 'items',
    lines: [
      { text: 'Four jars, four sons of Horus. The dead do not need what is inside them, bone man. You barely do.' },
      { who: 'sundown', text: "I'm mostly bones already, friend." },
      { text: 'Then the gods will pay well for what little is left. The heart stays. Anubis will want to weigh it.' },
    ],
    replies: [...ORGANS.filter((o) => !has(d, SRC[o.key])).map((o) => ({ text: o.reply })), { text: 'Keep them, then. Everyone comes back to the jars in the end.' }],
  }),
  options: (d) => [
    ...ORGANS.filter((o) => !has(d, SRC[o.key])).map(
      (o): TrailOption => ({
        title: `${o.god}: THE ${o.key === 'guts' ? 'INTESTINES' : o.key.toUpperCase()}`,
        prop: o.jar,
        body: o.body,
        footer: o.footer,
        run: (dd) => {
          perm(dd, SRC[o.key], o.mods);
          if (o.key === 'lungs') dd.player.stamina = dd.player.staminaMax;
          toast(dd, o.song, o.footer.split(' · ')[0], GOLDC);
        },
      })
    ),
    { title: 'Keep your guts', mark: 'KEEP', body: 'They are yours. Mostly.', footer: 'Ride on', run: () => {} },
  ],
};

function mouthSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_coffin', 0, -0.8, { yaw: 0.05 });
  s.prop('rite_offering_table', 1.9, -1.1, { yaw: -0.3 });
  const braz = s.prop('rite_brazier', -1.9, -0.9, { yaw: 0.2 });
  const priest = s.shadowFig('man', -0.95, -0.15, { yaw: 0.75, pose: { arm_r: [-1.45, 0, -0.25], fore_r: [-0.55, 0, 0], arm_l: [-0.35, 0, 0.1], fore_l: [-0.6, 0, 0], head: [-0.1, 0, 0] } });
  s.hold(priest?.rig.sockets['hand_r'], 'rite_adze', { pos: [0, 0, 0.02], pivot: 'center', scale: 1.4 });
  const mourner = s.shadowFig('woman', 1.25, -0.25, { yaw: -0.45, pose: { ...SHADOW_POSES.kneel, torso: [0.25, 0, 0], arm_l: [-2.2, 0, 0.4], fore_l: [-0.9, 0, 0], arm_r: [-2.2, 0, -0.4], fore_r: [-0.9, 0, 0], head: [-0.3, 0, 0] } });
  kneelFig(mourner);
  if (mourner) mourner.anim = (f, t) => f.rot('torso', Math.sin(t * 2.1) * 0.06);
  s.speak(priest, 'pharaoh', { near: 2.6 });
  s.speak(null, 'husk', { head: () => s.at(0, -0.65).add(new THREE.Vector3(0, 1.72, 0)), near: 2.4 });
  if (priest) priest.anim = (f, t) => f.rot('arm_r', Math.sin(t * 1.6) * 0.06);
  s.every(0.14, () => {
    if (!braz) return;
    const p = braz.position.clone().add(new THREE.Vector3(0, 0.86, 0));
    s.flame(p, 0.1);
    if (Math.random() < 0.3) s.smoke(p.add(new THREE.Vector3(0, 0.3, 0)), 1);
  });
  s.onPick((i) => {
    if (i === 0) s.motes(s.at(0, -0.65).add(new THREE.Vector3(0, 1.7, 0)), 26, [0xffe39a, 0xffffff], 0.25);
    priest?.gest(i === 3 ? P.bow : P.raise, i === 3 ? 1 : 0.4);
  });
  return s;
}
const mouth: TrailEvent = {
  id: 'mouth',
  heading: 'The Opening of the Mouth',
  minWave: 3,
  stage: () => ({
    set: mouthSet,
    presenter: 'items',
    lines: [
      { text: 'This one was buried with his mouth sealed. Touch the adze to his lips and he will speak, breathe and see again.' },
      { who: 1, text: 'Mmmf. MMMMF.' },
      { who: 'sundown', text: 'Sounds like he has a lot to say.' },
      { text: 'The dead always do. They say the dead remember everything. Even the words of power.' },
    ],
    replies: [
      { who: 1, text: '...ah. AH. The word is "Ka". Say it when they surround you. It works. Mostly.' },
      { text: 'A mouth that speaks only truth. Maat will remember you kindly.' },
      { text: 'Hold still. This is iron from a falling star... there. Now your jaw remembers how to shout.' },
      { text: 'Some mouths stay shut for good reasons.' },
    ],
  }),
  options: (d) => [
    { title: 'Touch the adze', prop: 'rite_adze', body: 'The meteor iron touches the gilded lips. The dead man gives you a word of power.', footer: `${price(d, 25)} gold · +10% cooldown reduction, upgrade card`, run: (dd) => {
      if (!pay(dd, price(dd, 25))) return;
      perm(dd, 'The Opening of the Mouth', [['cdr', 'flat', 0.1]]);
      toast(dd, 'A WORD OF POWER', '+10% cooldown reduction', GOLDC);
      dd.card();
    } },
    { title: "Offer Maat's feather", prop: 'rite_feather', body: 'Truth for a mouth that will testify before Anubis.', footer: '+3 Luck, +12% magic resist · -15% crit damage', run: (dd) => {
      perm(dd, "Maat's feather", [['luck', 'flat', 3], ['magicRes', 'flat', 0.12], ['critDmg', 'pct', -0.15]]);
      toast(dd, 'TRUTH AND ORDER', '+3 Luck, +12% magic resist');
    } },
    { title: 'Open your own iron jaw', mark: 'SPEAK', body: 'He sets the adze to your bear-trap teeth. Something old in your skull starts to sing.', footer: '+25% ultimate charge, +8% divine damage · -10 armor', run: (dd) => {
      perm(dd, 'Speak to Me', [['ultCharge', 'pct', 0.25], ['magicDmg', 'pct', 0.08], ['armor', 'flat', -10]]);
      toast(dd, 'SPEAK TO ME', '+25% ultimate charge', GOLDC);
    } },
    { title: 'Leave the dead in peace', mark: 'LEAVE', body: 'Some mouths stay shut for good reasons.', footer: 'Ride on', run: () => {} },
  ],
};

function bookSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_awning_poles', 0, -0.55);
  const cloth = s.prop('rite_awning_cloth', 0, -0.55);
  s.prop('rite_scribe_table', 0, -0.35);
  s.prop('rite_scroll_jar', -1.25, -0.95, { yaw: 0.6 });
  s.prop('rite_scroll_jar', 1.3, -1.05, { yaw: -0.3, scale: 0.85 });
  const scribe = s.shadowFig('man', 0, -0.95, { pose: { ...SHADOW_POSES.kneel, torso: [0.2, 0, 0], arm_l: [-0.75, 0, 0.12], fore_l: [-0.9, 0, 0], arm_r: [-0.6, 0, -0.12], fore_r: [-1.1, 0, 0] } });
  kneelFig(scribe);
  if (scribe) scribe.anim = (f, t) => f.rot('fore_r', Math.sin(t * 5) * 0.08, 0, Math.sin(t * 9) * 0.05); // writing
  s.speak(scribe, 'peddler', { near: 2.4 });
  if (cloth) s.tick((_dt, t) => (cloth.rotation.z = Math.sin(t * 1.3) * 0.012));
  s.onPick((i) => scribe?.gest(P.present, i < 3 ? 1 : 0));
  return s;
}
const bookdead: TrailEvent = {
  id: 'bookdead',
  heading: 'Spells for the Underworld, Cheap',
  minWave: 3,
  stage: () => ({
    set: bookSet,
    presenter: 'items',
    lines: [
      { text: 'Spells! Fresh spells! Copied by hand from the Book of Going Forth by Day. Never get lost in the Duat again!' },
      { who: 'sundown', text: 'Been there. Twice.' },
      { text: 'Then you know you need a map, friend. Every roll blessed by a priest of Thebes. Well. Near Thebes.' },
    ],
    replies: [{ text: 'Spell thirty-B. Write it on your heart and it will never testify against you.' }, { text: 'Spell six: when the gods call you to work in the fields, these little fellows answer for you.' }, { text: 'Spell seventeen. "I am Yesterday, and I know Tomorrow." Very popular.' }, { text: 'Come back when you are dead! Everyone does.' }],
  }),
  options: (d) => [
    { title: 'Heart of Stone', prop: 'rite_scroll_red', body: 'Spell 30B, with its heart scarab: your heart will not speak against you on the scale.', footer: `${price(d, 45)} gold · your next weighing goes easier`, run: (dd) => {
      if (!pay(dd, price(dd, 45))) return;
      lighterHeart(dd);
      toast(dd, 'HEART OF STONE', 'One weighing forgiven', GOLDC);
    } },
    { title: 'With a Little Help', prop: 'rite_scroll_blue', body: 'Spell 6, the shabti spell: little servants who answer when you are called to labour.', footer: `${price(d, 35)} gold · +1 scorpion, +15% swarm size, +2 Magic`, run: (dd) => {
      if (!pay(dd, price(dd, 35))) return;
      perm(dd, 'With a Little Help From My Friends', [['scorpions', 'flat', 1], ['swarmSize', 'pct', 0.15], ['magic', 'flat', 2]]);
      toast(dd, 'WITH A LITTLE HELP', '+1 scorpion, +15% swarm');
    } },
    { title: 'Yesterday', prop: 'rite_scroll_gold', body: 'Spell 17: "I am Yesterday, I know Tomorrow." Knowing the names of the gods opens doors.', footer: `${price(d, 55)} gold · upgrade card, +6% cooldown reduction`, run: (dd) => {
      if (!pay(dd, price(dd, 55))) return;
      perm(dd, 'Yesterday (spell 17)', [['cdr', 'flat', 0.06]]);
      toast(dd, 'YESTERDAY', 'All my troubles seemed so far away', GOLDC);
      dd.card();
    } },
    { title: 'Browse and leave', mark: 'LEAVE', body: 'Spells are for people who plan on dying.', footer: 'Ride on', run: () => {} },
  ],
};

function reedsSet(k: StageSetKit) {
  const s = setOf(k);
  const sway: THREE.Mesh[] = [];
  for (const [r, f, sc, key] of [[-2.7, -1.3, 1.1, 'rite_reeds'], [-1.6, -2.1, 1.25, 'rite_reeds'], [2.5, -1.5, 1.0, 'rite_reeds'], [1.4, -2.4, 1.3, 'rite_reeds'], [3.3, -0.3, 0.9, 'rite_reeds'], [-3.4, 0.0, 0.85, 'rite_reeds'], [-0.8, -0.9, 1, 'rite_barley'], [0.4, -1.3, 1.1, 'rite_barley'], [-1.9, -0.4, 0.95, 'rite_barley'], [1.3, -0.6, 1, 'rite_barley'], [0.0, -2.0, 1.15, 'rite_barley'], [2.1, 0.2, 0.9, 'rite_barley']] as [number, number, number, string][]) {
    const m = s.prop(key, r, f, { scale: sc, yaw: r * 1.7 });
    if (m) sway.push(m);
  }
  s.tick((_dt, t) => sway.forEach((m, i) => (m.rotation.z = Math.sin(t * 1.4 + i * 1.3) * 0.035)));
  const farmer = s.shadowFig('man', 0.75, -0.25, { yaw: -0.25, pose: { torso: [0.3, 0, 0], arm_r: [-1.0, 0, -0.2], fore_r: [-0.4, 0, 0], arm_l: [-0.6, 0, 0.2], fore_l: [-0.7, 0, 0] } });
  s.hold(farmer?.rig.sockets['hand_r'], 'rite_sickle', { pos: [0, 0, 0.02], rot: [Math.PI, 0, 0], scale: 1.3 });
  if (farmer) farmer.anim = (f, t) => f.rot('arm_r', Math.max(0, Math.sin(t * 1.8)) * -0.6, 0, Math.sin(t * 1.8) * 0.3);
  const glean = s.shadowFig('woman', -1.25, -1.35, { yaw: 0.6, look: 0.2, pose: { torso: [0.85, 0, 0], head: [-0.3, 0, 0], arm_l: [-0.9, 0, 0.1], fore_l: [-0.3, 0, 0], arm_r: [-0.7, 0, -0.1], fore_r: [-0.2, 0, 0], thigh_l: [-0.3, 0, 0], shin_l: [0.4, 0, 0] } });
  if (glean) glean.anim = (f, t) => f.rot('arm_r', Math.sin(t * 2.2) * 0.25);
  s.speak(farmer, 'prospector', { near: 2.5 });
  s.every(0.3, () => s.motes(s.at((Math.random() - 0.5) * 6, -1 + (Math.random() - 0.5) * 2).add(new THREE.Vector3(0, 0.6, 0)), 2, [0xfff4d0, 0xbfe0ff, 0xffe39a], 0.8));
  s.onPick((i) => {
    if (i === 3) s.motes(s.at(0, -0.8).add(new THREE.Vector3(0, 1, 0)), 60, [0xffffff, 0xbfe0ff], 3);
    farmer?.gest(P.present, i === 3 ? 0 : 0.6);
  });
  return s;
}
const reeds: TrailEvent = {
  id: 'reeds',
  heading: 'A Mirage of the Field of Reeds',
  minWave: 3,
  stage: () => ({
    set: reedsSet,
    presenter: 'items',
    lines: [
      { text: 'Welcome home, blessed one. The barley here grows five cubits high, and nobody is ever thirsty.' },
      { who: 'sundown', text: 'This is a mirage, friend.' },
      { text: 'Only if you leave.' },
    ],
    replies: [{ text: 'Eat. You will never be hungry in quite the same way again.' }, { text: 'Drink. Dream. The dreams do not stop when you wake.' }, { text: 'Stay as long as you like. Time is very soft here.' }, { text: 'Ah. Next time, then. Everyone comes back to the reeds.' }],
  }),
  options: (d) => [
    { title: 'Eat the barley of Aaru', prop: 'rite_barley_sheaf', body: 'Bread of the blessed dead. It keeps healing you long after the mirage is gone.', footer: '+2.2 regeneration · -7% push speed', run: (dd) => {
      perm(dd, 'Barley Fields Forever', [['regen', 'flat', 2.2], ['moveSpeed', 'pct', -0.07]]);
      toast(dd, 'BARLEY FIELDS FOREVER', '+2.2 health per second');
    } },
    { title: 'Drink from the lotus pool', prop: 'rite_lotus', body: 'Cool water and the blue lotus. You wake whole, and a little slow.', footer: 'full heal · the rest of this day -12% fire rate', run: (dd) => {
      dd.player.heal(dd.player.maxHp);
      dd.player.status.clear?.();
      dayMod(dd, 'Comfortably Numb', dayOf(W(dd)), [['fireRate', 'pct', -0.12]], true);
      toast(dd, 'COMFORTABLY NUMB', 'Healed · slower hands for the day', ODD);
    } },
    { title: 'Stay a while', mark: 'STAY', body: 'You lie down in the reeds. When you get up, your pockets are lighter and your bones are not.', footer: '+20 max health, full heal · lose 20% of your gold', run: (dd) => {
      const lose = Math.floor(dd.ctx.run.gold * 0.2);
      dd.ctx.run.gold -= lose;
      perm(dd, 'A while in the reeds', [['maxHp', 'flat', 20]]);
      dd.player.heal(dd.player.maxHp);
      toast(dd, 'RESTED', `+20 max health · -${lose} gold`);
    } },
    { title: 'Wake up', mark: 'WAKE', body: 'You blink. Sand. Only sand. But you remember the way back.', footer: '+4% push speed, full stamina', run: (dd) => {
      perm(dd, 'Woke from the mirage', [['moveSpeed', 'pct', 0.04]]);
      dd.player.stamina = dd.player.staminaMax;
    } },
  ],
};

function apophisSet(k: StageSetKit) {
  const s = setOf(k);
  const ap = s.fig('rite_apophis', 0, -2.9, { look: 0.8, breathe: 0 });
  if (ap)
    ap.anim = (f, t) => {
      for (let i = 1; i <= APOPHIS_SEGS; i++) f.rot('seg' + i, Math.sin(t * 0.9 + i * 0.6) * 0.045, Math.sin(t * 0.6 + i * 0.4) * 0.05, Math.sin(t * 0.7 + i * 0.8) * 0.04);
      f.rot('head', Math.sin(t * 1.1) * 0.06 + 0.12, 0, 0);
      if (f.talkT <= 0) f.rot('jaw', 0.08 + Math.max(0, Math.sin(t * 0.5)) * 0.1);
    };
  s.speak(ap, 'setAvatar', { near: 5, lift: 0.4 });
  // the eclipse: the light goes the colour of a bruise, chaos drifts up out of the sand
  const sun = k.ctx.scene.environmentIntensity;
  s.tick((_dt, t) => {
    const want = s.phase === 'linger' || s.phase === 'gone' ? 1 : 0.55 + Math.sin(t * 0.7) * 0.04;
    k.ctx.scene.environmentIntensity += (sun * want - k.ctx.scene.environmentIntensity) * 0.05;
  });
  const dispose = s.dispose.bind(s);
  s.dispose = () => {
    k.ctx.scene.environmentIntensity = sun;
    dispose();
  };
  s.every(0.1, () => {
    const p = s.at((Math.random() - 0.5) * 7, -2.5 + (Math.random() - 0.5) * 3).add(new THREE.Vector3(0, 0.2, 0));
    s.motes(p, 1, [0x8a3aa8, 0x3a1a4a, 0xe83a1a], 0.5, false);
    if (Math.random() < 0.2) s.smoke(p, 1, [0x2a1a2a, 0x3a2a3a], 0.7);
  });
  s.onPick((i) => {
    k.kit?.light(s.at(0, -1.5).add(new THREE.Vector3(0, 3, 0)), i === 0 ? 0xffc040 : 0xa83ad8, 60, 1.2, 14, 0.3);
    if (ap) ap.gest({ head: [-0.5, 0, 0], jaw: [0.7, 0, 0] }, 1);
  });
  return s;
}
const apophis: TrailEvent = {
  id: 'apophis',
  heading: 'The Sun Goes Out',
  minWave: 8,
  weight: 0.9,
  stage: () => ({
    set: apophisSet,
    presenter: 'items',
    dist: 9,
    lines: [
      { text: 'Little bone. Every night Ra rows his boat across my back, and every night I swallow a little more of his light.' },
      { who: 'sundown', text: "You're Apophis. Big snake. Bigger appetite." },
      { text: 'Help me eat the sun, and chaos will love you. Chaos is very generous to the ones it loves.' },
    ],
    replies: [{ text: 'Mmm. Warm. You will not miss it, I promise. Your guns are hungry now too.' }, { text: 'Swallow. Swallow all of it. Let us see what you become.' }, { text: 'The Cat of Ra! Again! It is ALWAYS the cat!' }, { text: 'The sun will set anyway, little bone. It always does.' }],
  }),
  options: () => [
    { title: 'Feed him your sun', prop: 'rite_sun_disc', body: "Give the serpent your ultimate's fire. What is left in you burns black and hungry.", footer: '+25% gun damage, +10% crit damage · -30% ultimate charge', run: (dd) => {
      perm(dd, 'Paint It Black', [['gunDmg', 'pct', 0.25], ['critDmg', 'pct', 0.1], ['ultCharge', 'pct', -0.3]]);
      toast(dd, 'PAINT IT BLACK', '+25% gun damage', ODD);
    } },
    { title: 'Swallow the chaos', mark: 'CHAOS', body: 'Drink what drips from his fangs. Chaos decides.', footer: 'a great boon, or a great curse', run: (dd) => {
      if (rnd.chance(0.55)) {
        perm(dd, 'Helter Skelter', [['phys', 'flat', 5], ['magic', 'flat', 5], ['mob', 'flat', 4], ['luck', 'flat', 2]]);
        toast(dd, 'HELTER SKELTER', '+5 Physical, +5 Magic, +4 Mobility, +2 Luck', GOLDC);
      } else {
        perm(dd, 'Helter Skelter (bitten)', [['maxHp', 'pct', -0.12], ['armor', 'pct', -0.15]]);
        dd.player.status.apply('curse', 5, 30, 1, 10, {});
        dd.ambush('bellSnake', 4 + Math.floor(W(dd) / 15));
        toast(dd, 'HELTER SKELTER', 'Chaos bites back: cursed, and the snakes come', BAD);
      }
    } },
    { title: 'Draw the knife of the Cat', prop: 'rite_cat_knife', body: 'The Great Cat of Ra cut the serpent\'s head off under the persea tree. Do it again.', footer: 'fight his brood · +90 bounty, +5% crit chance', run: (dd) => {
      perm(dd, 'Cat Scratch Fever', [['critChance', 'flat', 0.05]]);
      dd.addBounty(90);
      dd.ambush('duneWorm', 2 + Math.floor(W(dd) / 20));
      dd.ambush('bellSnake', 3);
      toast(dd, 'CAT SCRATCH FEVER', 'His brood boils out of the sand', BAD);
    } },
    { title: 'Look away', mark: 'AWAY', body: 'You do not bargain with the dark.', footer: 'Ride on', run: () => {} },
  ],
};

// ================================================================== GREECE
const RIDDLES = [
  { q: 'What walks on four legs in the morning, on two at noon, and on three in the evening?', right: 'MAN', wrong: ['SCORPION', 'SANDBOARD'] },
  { q: 'There are two sisters. One gives birth to the other, and she in turn gives birth to the first. Who are they?', right: 'DAY AND NIGHT', wrong: ['ISIS AND NEPHTHYS', 'SAND AND GLASS'] },
  { q: 'What is always coming, but never arrives?', right: 'TOMORROW', wrong: ['THE TRAIN', 'PAYDAY'] },
  { q: 'The more of me you take, the more you leave behind. What am I?', right: 'FOOTSTEPS', wrong: ['BULLETS', 'GOLD'] },
];
let riddle = RIDDLES[0];
let answers: string[] = [];
function sphinxSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_column', 0, -1.0);
  const sp = s.fig('rite_greek_sphinx', 0, -1.05, { y: 1.53, look: 1, breathe: 0.5 });
  s.prop('rite_hat_pile', -1.15, -0.25, { yaw: 0.5 });
  s.prop('rite_sherds', 1.4, -0.5);
  s.prop('rite_cypress', -2.6, -2.2, { yaw: 1 });
  s.prop('rite_cypress', 2.9, -2.6, { yaw: 2, scale: 0.85 });
  if (sp)
    sp.anim = (f, t) => {
      f.rot('wing_l', 0, 0, Math.sin(t * 0.8) * 0.05);
      f.rot('wing_r', 0, 0, -Math.sin(t * 0.8) * 0.05);
      f.rot('tail1', 0, Math.sin(t * 1.3) * 0.2, 0);
      f.rot('tail2', 0, Math.sin(t * 1.3 - 0.8) * 0.3, 0);
      f.rot('head', 0, 0, Math.sin(t * 0.5) * 0.06);
    };
  s.speak(sp, 'serket', { near: 2.8 });
  s.onPick((i) => {
    if (!sp) return;
    if (answers[i] === riddle.right) sp.gest({ head: [0.4, 0, 0] }, 1);
    else if (i < 3) {
      sp.gest({ wing_l: [0, 0, 0.9], wing_r: [0, 0, -0.9], head: [-0.3, 0, 0] }, 1);
      k.kit?.light(s.at(0, -1).add(new THREE.Vector3(0, 2.5, 0)), 0xff6a3a, 40, 0.6, 10, 0.4);
    }
  });
  return s;
}
const sphinx: TrailEvent = {
  id: 'sphinx',
  heading: 'The Riddle of the Sphinx',
  minWave: 4,
  stage: () => ({
    set: sphinxSet,
    presenter: 'sand',
    lines: [
      { text: 'Oedipus answered me once. I have been in a terrible mood ever since. Answer, rider, or join your hats.' },
      { text: riddle.q },
    ],
    replies: [...answers.map((a) => ({ text: a === riddle.right ? 'Hmph. Correct. Take it, and go before I change my mind.' : 'WRONG. Oh, I do love it when they are wrong.' })), { text: 'Silence is not an answer. It is barely even manners.' }],
  }),
  options: () => {
    riddle = rnd.pick(RIDDLES);
    answers = [riddle.right, ...riddle.wrong].map((a) => [rnd.next(), a] as const).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
    return [
      ...answers.map(
        (a): TrailOption => ({
          title: a,
          mark: a.split(' ')[0],
          body: 'Say it, and mean it. She has eaten riders for less.',
          footer: 'Answer the Sphinx',
          run: (dd) => {
            if (a === riddle.right) {
              perm(dd, 'The Sphinx answered', [['luck', 'flat', 3], ['critChance', 'flat', 0.06]]);
              toast(dd, 'TOMORROW NEVER KNOWS', '+3 Luck, +6% crit chance', GOLDC);
              dd.card();
            } else {
              hurt(dd, 0.35);
              dd.player.status.apply('curse', 4, 25, 1, 10, {});
              dd.ambush('jackal', 2 + Math.floor(W(dd) / 18));
              toast(dd, 'WRONG', 'She pounces. Her jackals come running', BAD);
            }
          },
        })
      ),
      { title: 'Stay silent', mark: 'SILENCE', body: 'Not every question needs an answer.', footer: '-1 Luck', run: (dd) => perm(dd, 'Silent before the Sphinx', [['luck', 'flat', -1]]) },
    ];
  },
};

function charonSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_skiff', 0.8, -1.2, { yaw: 1.35, tilt: [0.03, 0.07] });
  const lamp = s.prop('rite_lantern_post', -1.8, -0.7, { yaw: 0.4 });
  const ch = s.shadowFig('traveller', -0.55, -0.35, { height: 2.2, yaw: 0.2, pose: { head: [0.2, 0, 0], arm_r: [-0.55, 0, -0.12], fore_r: [-1.05, 0, 0], arm_l: [-0.2, 0, 0.1], fore_l: [-0.8, 0, 0] } });
  s.hold(ch?.rig.sockets['hand_r'], 'rite_pole', { pos: [0, 0.0, 0.03], rot: [1.6, 0, 0] });
  for (const [r, f, y] of [[2.0, 0.1, 0.4], [2.6, -0.4, -0.5]] as [number, number, number][]) {
    const sh = s.shadowFig('traveller', r, f, { yaw: y, look: 0.15, pose: { ...SHADOW_POSES.kneel, torso: [0.45, 0, 0], head: [0.5, 0, 0], arm_l: [-0.6, 0, 0.1], fore_l: [-1.2, 0, 0], arm_r: [-0.6, 0, -0.1], fore_r: [-1.2, 0, 0] } });
    kneelFig(sh);
  }
  s.speak(ch, 'ozymandias', { near: 2.8 });
  // the Styx's mist lying low, a moth round the lamp
  s.every(0.18, () => s.smoke(s.at((Math.random() - 0.5) * 7, -1 + (Math.random() - 0.5) * 2.5).add(new THREE.Vector3(0, 0.05, 0)), 1, [0xc8ccd8, 0xa8b0c0], 0.9));
  if (lamp) s.every(0.4, () => s.motes(lamp.position.clone().add(new THREE.Vector3(0.4, 1.62, 0)), 1, [0xffc060, 0xffe39a], 0.15));
  s.onPick((i) => ch?.gest(i === 0 ? P.bow : { arm_l: [-1.2, 0, 0.3], fore_l: [-0.4, 0, 0] }, i === 2 ? 0 : 1));
  return s;
}
const charon: TrailEvent = {
  id: 'charon',
  heading: 'Pay the Ferryman',
  minWave: 5,
  stage: (d) => ({
    set: charonSet,
    presenter: 'items',
    lines: [
      { text: d.stage === 'nile' ? 'Wrong river, I know. The Styx and the Nile meet further down than people think.' : 'The river dried up a thousand years ago. The dead still come. So I still keep the boat.' },
      { text: 'One obol, bone man, and I will row one of your deaths across for you. You will never even feel it.' },
      { who: 'sundown', text: 'And if I keep my coin?' },
      { text: 'Then you will wander the bank for a hundred years. Most of them are dull.' },
    ],
    replies: [{ text: 'Paid in full. When the scale comes for you, it will come a little lighter.' }, { text: 'Sit. Mind the shades, they do not like to be stepped on.' }, { text: 'That is my fare box. Oh, they will be so upset.' }, { text: 'Everyone pays eventually.' }],
  }),
  options: (d) => [
    { title: "Don't Fear the Reaper", prop: 'rite_obol', body: 'Lay a silver obol in his hand. He takes one of your deaths across the river.', footer: `${price(d, 40)} gold · your next weighing goes easier`, run: (dd) => {
      if (!pay(dd, price(dd, 40))) return;
      lighterHeart(dd);
      toast(dd, "DON'T FEAR THE REAPER", 'One weighing forgiven', GOLDC);
    } },
    { title: 'Ride across with him', mark: 'RIDE', body: 'A short crossing. The shades whisper what they learned too late.', footer: '+2 Magic, +2 Luck, +8% status chance · -12 max health', run: (dd) => {
      perm(dd, 'A crossing of the Styx', [['magic', 'flat', 2], ['luck', 'flat', 2], ['statusChance', 'flat', 0.08], ['maxHp', 'flat', -12]]);
      toast(dd, 'THE OTHER SHORE', '+2 Magic, +2 Luck', ODD);
    } },
    { title: 'Rob the fare box', prop: 'trunk', body: 'A thousand years of obols in the bilge. The dead want them back.', footer: `+${Math.round(70 + W(d) * 3)} gold · the dead rise`, run: (dd) => {
      gold(dd, Math.round(70 + W(dd) * 3));
      dd.ambush('mummy', 2 + Math.floor(W(dd) / 20));
      dd.ambush('husk', 4);
      toast(dd, 'MONEY FOR NOTHING', 'The dead want their coins back', BAD);
    } },
    { title: 'Keep your coin', mark: 'KEEP', body: 'You have walked out of the Duat before.', footer: 'Ride on', run: () => {} },
  ],
};

function pandoraSet(k: StageSetKit) {
  const s = setOf(k);
  const jar = s.prop('rite_pithos', 0.35, -0.85, { yaw: 0.3 });
  s.prop('rite_sherds', 0.35, -0.85, { yaw: 1.2 });
  s.prop('rite_cypress', -2.5, -2.0, { scale: 0.9 });
  const pa = s.shadowFig('woman', -0.75, -0.3, { yaw: 0.45, pose: { arm_l: [-0.7, 0, 0.55], fore_l: [-0.5, 0, 0], arm_r: [-0.25, 0, -0.1], fore_r: [-0.9, 0, 0], head: [0.1, 0, 0] } });
  s.speak(pa, 'tamsin', { near: 2.5 });
  s.every(0.45, () => s.motes(s.at(0.38, -0.7).add(new THREE.Vector3(0, 1.1, 0)), 1, [0xd8b060, 0xffe39a], 0.08));
  s.onPick((i) => {
    if (i === 0 && jar) {
      const top = jar.position.clone().add(new THREE.Vector3(0, 1.6, 0));
      for (let n = 0; n < 8; n++) s.smoke(top, 2, [0x1a1420, 0x2a2030, 0x3a1a2a], 0.9);
      s.motes(top, 40, [0x6a2a8a, 0xe83a1a, 0x1a1a1a], 1.2, false);
      s.motes(top, 12, [0xffe39a, 0xffffff], 0.3);
      k.kit?.light(top, 0x8a3ad8, 40, 0.8, 10, 0.5);
      pa?.gest(P.recoil, 1);
    } else pa?.gest(P.present, 0.5);
  });
  return s;
}
const pandora: TrailEvent = {
  id: 'pandora',
  heading: "Whatever You Do, Don't Open It",
  minWave: 4,
  stage: () => ({
    set: pandoraSet,
    presenter: 'items',
    lines: [
      { text: 'It was a wedding present from Zeus. I opened it once. Everything bad in the world flew out, and I was very, very sorry.' },
      { text: 'There is still something at the bottom. It glows when nobody is looking. You look like someone who opens things.' },
      { who: 'sundown', text: 'I open graves for a living, ma\'am.' },
    ],
    replies: [{ text: 'Oh no. Oh no no no. ...but look. She is still there at the bottom. Hope.' }, { text: 'Thank you. Truly. I will sleep tonight.' }, { text: 'Gently... gently... you have her. Be kind to her.' }, { text: 'Wise. Wiser than me, anyway.' }],
  }),
  options: () => [
    { title: "Pandora's Box", mark: 'OPEN', body: 'Lift the lid. Every evil left in it is yours. So is what waits underneath.', footer: '-10% max health, -8% fire rate, an ambush · Hope: one weighing forgiven, +25% ultimate charge, a gold chest', run: (dd) => {
      perm(dd, "Pandora's Box (the evils)", [['maxHp', 'pct', -0.1], ['fireRate', 'pct', -0.08]]);
      perm(dd, "Pandora's Box (Hope)", [['ultCharge', 'pct', 0.25]]);
      lighterHeart(dd);
      dd.player.status.apply('curse', 3, 20, 1, 10, {});
      dd.ambush('cursePriest', 1 + Math.floor(W(dd) / 25));
      dd.ambush('husk', 5);
      dd.chest('gold');
      toast(dd, "PANDORA'S BOX", 'The evils fly out. Hope stays.', ODD);
    } },
    { title: 'Seal it tighter', prop: 'rite_wax_seal', body: 'Press fresh wax over Zeus\' seal. Nothing interesting will ever happen to you again.', footer: '+15 armor, +6% physical resist · -1 Luck', run: (dd) => {
      perm(dd, 'Under Pressure', [['armor', 'flat', 15], ['physRes', 'flat', 0.06], ['luck', 'flat', -1]]);
      toast(dd, 'UNDER PRESSURE', '+15 armor, +6% physical resist');
    } },
    { title: 'Reach in for Hope', prop: 'rite_hope', body: 'Past the dark, to the little thing at the bottom. It bites on the way out.', footer: 'below 30% health: +30% gun damage, +2.5 regen · -15% health now', run: (dd) => {
      hurt(dd, 0.15, 'max');
      perm(dd, SRC.hope, [['luck', 'flat', 0]]);
      toast(dd, 'SHINE ON', 'Hope burns when you are low', GOLDC);
    } },
    { title: 'Leave it', mark: 'LEAVE', body: 'You have enough trouble.', footer: 'Ride on', run: () => {} },
  ],
};

let rolling: { mesh: THREE.Mesh | null; set: RiteSet } | null = null;
function sisyphusSet(k: StageSetKit) {
  const s = setOf(k);
  const rock = s.prop('rite_boulder', 0.55, -1.0, { yaw: Math.PI });
  s.prop('rock_1', 2.3, -0.6, { scale: 0.6 });
  s.prop('rock_1', -2.1, -1.4, { scale: 0.45, yaw: 2 });
  const man = s.shadowFig('man', -0.55, -0.6, { yaw: -1.25, look: 0.3, pose: { torso: [0.6, 0, 0], head: [-0.35, 0, 0], arm_l: [-1.45, 0, 0.12], fore_l: [-0.25, 0, 0], arm_r: [-1.45, 0, -0.12], fore_r: [-0.25, 0, 0], thigh_l: [-0.65, 0, 0], shin_l: [0.75, 0, 0], thigh_r: [0.4, 0, 0], shin_r: [0.25, 0, 0] } });
  if (man) {
    man.root.position.y -= 0.08;
    man.anim = (f, t) => {
      f.rot('torso', Math.sin(t * 23) * 0.012);
      f.rot('arm_l', Math.sin(t * 19) * 0.015);
      f.rot('arm_r', Math.sin(t * 21 + 1) * 0.015);
    };
  }
  s.speak(man, 'prospector', { near: 2.6 });
  if (rock) s.tick((_dt, t) => (rock.rotation.x = Math.sin(t * 0.9) * 0.006));
  s.every(0.6, () => man && s.particles?.emit({ pos: man.root.position.clone().add(new THREE.Vector3(0, 0.05, 0)), count: 3, spread: 0.3, up: 0.6, life: [0.6, 1.2], size: [0.06, 0.03], sprite: ['grain0', 'grain1'], color: [0xe6cf9f, 0xd6b888], gravity: 6, ground: true }));
  rolling = { mesh: rock, set: s };
  s.onPick((i) => man?.gest(i === 2 ? { torso: [-0.5, 0, 0], arm_l: [1.3, 0, 0], arm_r: [1.3, 0, 0], thigh_l: [0.6, 0, 0], shin_l: [-0.7, 0, 0] } : { torso: [0.1, 0, 0] }, i === 1 ? 1 : 0.4));
  return s;
}
const sisyphus: TrailEvent = {
  id: 'sisyphus',
  heading: 'One Must Imagine Him Happy',
  minWave: 3,
  stage: () => ({
    set: sisyphusSet,
    presenter: 'sand',
    lines: [
      { text: 'Give me a hand with this, friend? Just to the top. It is not far. It has never been far.' },
      { who: 'sundown', text: 'How long you been at it?' },
      { text: 'What year is it?' },
    ],
    replies: [{ text: 'Ha! Good push. It will roll back down, of course. It always does. Same time tomorrow?' }, { text: 'NO! NO! That was MINE to push! Now look what you have done!' }, { text: 'Go well. I am happy, you know. Nobody ever believes me.' }],
  }),
  options: () => [
    { title: 'Push with him', mark: 'PUSH', body: 'All your stamina, right now, into the stone. It rolls back down anyway. You come away stronger.', footer: 'empties your stamina · +20 max stamina, +3 Physical Power', run: (dd) => {
      dd.player.stamina = 0;
      perm(dd, 'Start Me Up', [['staminaMax', 'flat', 20], ['phys', 'flat', 3]]);
      toast(dd, 'START ME UP', '+20 max stamina, +3 Physical Power');
    } },
    { title: 'Push it over the top', mark: 'OVER', body: 'Finish his work for him. It does not stay finished: the stone comes back down the hill, and it is angry.', footer: 'a Rolling Stone hunts you · +110 bounty, +40 gold', run: (dd) => {
      dd.addBounty(110);
      gold(dd, 40);
      const r = rolling;
      let at: THREE.Vector3 | null = null;
      if (r?.mesh) {
        at = r.mesh.position.clone();
        r.mesh.visible = false;
        r.set.k.kit?.sandPop({ x: at.x, y: at.y + 0.5, z: at.z }, 1.8);
      }
      const en = dd.ctx.enemies as unknown as { spawn?: (kind: string, x: number, z: number, o?: object) => unknown };
      let ok = false;
      if (at && en.spawn)
        try {
          ok = !!en.spawn('rollingStone', at.x, at.z, { emerge: 'run' });
        } catch (e) {
          console.warn('[rites] stone spawn failed', e);
        }
      if (!ok) dd.ambush('rollingStone', 1);
      toast(dd, 'LIKE A ROLLING STONE', 'How does it feel?', BAD);
    } },
    { title: 'Walk on', mark: 'WALK', body: 'One must imagine Sisyphus happy. You do, a little.', footer: '+2 Luck', run: (dd) => perm(dd, 'One must imagine him happy', [['luck', 'flat', 2]]) },
  ],
};

function medusaSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_garden_wall', 0, -2.6);
  s.prop('rite_cypress', -2.8, -2.9, { yaw: 0.3 });
  s.prop('rite_cypress', 2.9, -3.0, { yaw: 1.3, scale: 1.1 });
  s.prop('rite_cypress', -3.8, -1.4, { scale: 0.8 });
  // the statues: everyone who looked
  const st = (spec: RigSpec | undefined, r: number, f: number, yaw: number, pose: Record<string, [number, number, number]>, scale = 1) => spec && s.fig(spec, r, f, { mat: 'stone', yaw, pose, scale });
  st(shadowHumanRig('bandit'), -1.7, -0.7, 0.5, SHADOW_POSES.draw);
  st(shadowHumanRig('traveller'), 1.75, -1.0, -0.6, { arm_r: [-2.5, 0, 0.35], fore_r: [-1.5, 0, 0], arm_l: [-0.6, 0, 0.6], fore_l: [-0.5, 0, 0], torso: [-0.15, 0.3, 0], head: [-0.2, 0.4, 0], thigh_l: [0.35, 0, 0], shin_l: [0.3, 0, 0] });
  const cow = modelEntry('cowboy_stetson_duster')?.() as RigSpec | undefined;
  st(cow?.parts ? cow : undefined, -0.75, -1.6, 2.6, { torso: [0, 0.6, 0], head: [-0.2, 0.7, 0], arm_r: [-1.6, 0, -0.3], fore_r: [-0.3, 0, 0], arm_l: [-0.4, 0, 0.6], thigh_l: [-0.4, 0, 0], shin_l: [0.5, 0, 0] });
  st(shadowHumanRig('woman'), 2.7, -0.15, -1.9, { thigh_l: [-0.55, 0, 0], shin_l: [0.6, 0, 0], thigh_r: [0.45, 0, 0], shin_r: [0.3, 0, 0], arm_l: [0.5, 0, 0.2], arm_r: [-0.9, 0, -0.3], fore_r: [-0.4, 0, 0], torso: [0.25, 0, 0] });
  const camel = modelEntry('camel')?.() as RigSpec | undefined;
  st(camel?.parts ? camel : undefined, -3.1, -1.9, 1.2, { neck: [-0.4, 0, 0], head: [-0.3, 0.3, 0], leg_fl: [-0.4, 0, 0] });
  // Medusa: a shadow with her back turned, her living hair watching you over her shoulders
  const me = s.shadowFig('woman', 0.25, -1.95, { yaw: Math.PI + 0.15, look: 0, pose: { head: [0.25, 0, 0], arm_l: [-0.3, 0, 0.1], fore_l: [-1.4, 0, -0.4], arm_r: [-0.3, 0, -0.1], fore_r: [-1.4, 0, 0.4] } });
  const hairSpec = modelEntry('rite_gorgon_hair')?.() as RigSpec | undefined;
  const top = me?.rig.sockets['head_top'];
  if (me && hairSpec && top) {
    const hair = s.fig(hairSpec, 0, -1.95, { look: 0, breathe: 0, scale: 1.5 });
    if (hair) {
      hair.root.removeFromParent();
      hair.root.position.set(0, -0.06, 0.02);
      hair.root.rotation.set(0, 0, 0);
      top.add(hair.root);
      hair.anim = (f, t) => {
        for (let n = 0; n < HAIR_SNAKES; n++)
          for (let g = 1; g <= 3; g++) f.rot(`s${n}_${g}`, Math.sin(t * 2.2 + n * 1.7 + g) * 0.25, Math.sin(t * 1.6 + n + g * 0.7) * 0.3, 0);
      };
    }
  }
  s.speak(me, 'broodmother', { near: 3, lift: 0.12 });
  s.every(0.5, () => s.motes(s.at((Math.random() - 0.5) * 6, -1.2).add(new THREE.Vector3(0, 0.5, 0)), 1, [0xd8d0c0, 0xb8b0a0], 1.2, false));
  s.onPick((i) => {
    if (i === 1) {
      k.kit?.light(s.at(0.25, -1.9).add(new THREE.Vector3(0, 1.6, 0)), 0x9adf6a, 60, 0.7, 12, 0.2);
      s.motes(k.hunter.clone().add(new THREE.Vector3(0, 1.2, 0)), 40, [0xb8b0a0, 0x8a8478], 0.8, false);
    }
    if (i === 3) s.motes(s.at(-1.7, -0.7).add(new THREE.Vector3(0, 1.6, 0)), 20, [0x2ab06a, 0xffffff], 0.2);
  });
  return s;
}
const medusa: TrailEvent = {
  id: 'medusa',
  heading: 'Do Not Look Back',
  minWave: 6,
  stage: () => ({
    set: medusaSet,
    presenter: 'items',
    lines: [
      { text: 'Walk through my garden, hunter. Keep your eyes on the sand. They all looked. Every one of them looked.' },
      { who: 'sundown', text: "I've got eyes in the back of my skull, lady." },
      { text: 'Then close those too.' },
    ],
    replies: [{ text: 'Good. A little of my garden walks with you now.' }, { text: 'Ahh. You looked. You always look.' }, { text: 'A mirror? How very Greek of you.' }, { text: 'Thief! My lovely ones, WAKE UP.' }],
  }),
  options: (d) => [
    { title: 'Eyes on the sand', mark: 'WALK', body: 'You pass through without looking. Some of the stone stays in your bones.', footer: '+18 armor, +10% physical resist · -10% push speed', run: (dd) => {
      perm(dd, 'Stone Cold Crazy', [['armor', 'flat', 18], ['physRes', 'flat', 0.1], ['moveSpeed', 'pct', -0.1]]);
      toast(dd, 'STONE COLD CRAZY', '+18 armor, +10% physical resist');
    } },
    { title: 'Look back', mark: 'LOOK', body: 'You look. Your bones go grey to the knee before you crack free. You saw her, and you lived.', footer: '-30% health, slowed · +10% crit chance, +15% crit damage', run: (dd) => {
      hurt(dd, 0.3);
      dd.player.status.apply('slow', 3, 6, 1, 5, {});
      perm(dd, 'I Saw Her Standing There', [['critChance', 'flat', 0.1], ['critDmg', 'pct', 0.15]]);
      toast(dd, 'I SAW HER STANDING THERE', '+10% crit chance', ODD);
    } },
    { title: "Watch her in the hoplite's shield", prop: 'rite_shield', body: 'Like Perseus, you see her only in polished bronze. She flinches from her own face.', footer: '+12% magic resist, +2 Luck, a silver chest', run: (dd) => {
      perm(dd, 'Mirror of Perseus', [['magicRes', 'flat', 0.12], ['luck', 'flat', 2]]);
      dd.chest('silver');
      toast(dd, 'MIRROR OF PERSEUS', '+12% magic resist, +2 Luck');
    } },
    { title: "Pry the gem from a statue's eye", prop: 'rite_gem', body: 'A fat emerald. The statues stir at the sound of the chisel.', footer: `+${70 + W(d) * 2} gold · the petrified wake`, run: (dd) => {
      gold(dd, 70 + W(dd) * 2);
      dd.ambush('gunslinger', 2 + Math.floor(W(dd) / 20));
      dd.ambush('outlaw', 2);
      toast(dd, 'DIAMONDS AND RUST', 'The statues crack open', BAD);
    } },
  ],
};

function sirenSet(k: StageSetKit) {
  const s = setOf(k);
  const rocks: [number, number, number][] = [[-1.5, -1.3, 0.95], [1.55, -1.7, 1.05], [0.1, -2.9, 1.2]];
  const sirens: Fig[] = [];
  rocks.forEach(([r, f, sc], i) => {
    s.prop('rite_siren_rock', r, f, { scale: sc, yaw: i * 2.1 });
    if (i < 2) {
      const si = s.fig('rite_siren', r + 0.1, f + 0.1, { y: 1.42 * sc, yaw: i ? -0.35 : 0.35, scale: 1.25 });
      if (si) {
        si.anim = (fg, t) => {
          const open = 0.3 + Math.max(0, Math.sin(t * 0.9 + i * 2)) * 0.5;
          fg.rot('wing_l', 0, 0, open);
          fg.rot('wing_r', 0, 0, -open);
          fg.rot('head', Math.sin(t * 1.7 + i) * 0.08, 0, Math.sin(t * 1.1 + i) * 0.12);
          fg.rot('tail', Math.sin(t * 2 + i) * 0.08);
        };
        sirens.push(si);
      }
    }
  });
  s.prop('rite_wreck', 2.8, -0.6, { yaw: 2.4 });
  s.speak(sirens[0] ?? null, 'serket', { near: 3, lift: 0.1 });
  s.speak(sirens[1] ?? null, 'tamsin', { near: 3, lift: 0.1 });
  s.every(0.25, () => {
    for (const si of sirens) s.motes(si.head(new THREE.Vector3(), 0.2), 1, [0xbfe0ff, 0xffffff, 0xffe39a], 0.4);
  });
  s.every(0.3, () => s.smoke(s.at((Math.random() - 0.5) * 7, -1.5 + (Math.random() - 0.5) * 2).add(new THREE.Vector3(0, 0.1, 0)), 1, [0xd8e4ec, 0xb8c8d4], 0.8));
  s.onPick((i) => {
    for (const si of sirens) si.gest(i === 2 ? { wing_l: [0, 0, -0.3], wing_r: [0, 0, 0.3], head: [0.5, 0, 0] } : { wing_l: [0, 0, 1.0], wing_r: [0, 0, -1.0] }, 1);
  });
  return s;
}
const sirens: TrailEvent = {
  id: 'sirens',
  heading: 'Song on the Water',
  minWave: 4,
  stages: ['nile'],
  weight: 1.3,
  stage: () => ({
    set: sirenSet,
    presenter: 'items',
    dist: 8.5,
    lines: [
      { text: 'Come closer, rider. Rest your bones on our rocks. We know every song you ever loved.' },
      { who: 1, text: 'We know the ones you never heard.' },
      { who: 'sundown', text: 'Ladies, I have heard Pinch sing. Nothing scares me.' },
      { text: 'Then steer this way, and listen.' },
    ],
    replies: [{ text: 'Deaf! He stopped his ears! How RUDE.' }, { text: 'Yes... closer... CLOSER... oh. The rocks. We did mention the rocks?' }, { who: 1, text: 'He... plays better than us. Sister, I want to go home.' }, { text: 'Row on, then. The river is long and we are patient.' }],
  }),
  options: () => [
    { title: 'Stop your ears with wax', prop: 'rite_wax', body: 'Like Odysseus\' crew, you hear nothing at all. Not even your own gun.', footer: '+20% magic resist, +6% dodge · -8% fire rate', run: (dd) => {
      perm(dd, 'The Sound of Silence', [['magicRes', 'flat', 0.2], ['dodge', 'flat', 0.06], ['fireRate', 'pct', -0.08]]);
      toast(dd, 'THE SOUND OF SILENCE', '+20% magic resist, +6% dodge');
    } },
    { title: 'Steer towards the song', mark: 'STEER', body: 'They sing you a song you will never forget, right up until the rocks.', footer: 'upgrade card, +20% ultimate charge · -40% health, bleeding', run: (dd) => {
      dd.card();
      perm(dd, "Sweet Child O' Mine", [['ultCharge', 'pct', 0.2]]);
      hurt(dd, 0.4);
      dd.player.status.apply('bleed', 4, 6, 1, 10, {});
      toast(dd, "SWEET CHILD O' MINE", 'Worth it. Probably.', ODD);
    } },
    { title: 'Play them a better song', prop: 'rite_lyre', body: 'Like Orpheus with his tortoise-shell lyre, you outplay them. They dive in shame.', footer: '+10% cooldown reduction, +2 Magic · -10 max stamina', run: (dd) => {
      perm(dd, 'While My Guitar Gently Weeps', [['cdr', 'flat', 0.1], ['magic', 'flat', 2], ['staminaMax', 'flat', -10]]);
      toast(dd, 'WHILE MY GUITAR GENTLY WEEPS', '+10% cooldown reduction', GOLDC);
    } },
    { title: 'Row past', mark: 'ROW', body: 'Eyes front. Paddle hard.', footer: 'Ride on', run: () => {} },
  ],
};

function prometheusSet(k: StageSetKit) {
  const s = setOf(k);
  s.prop('rite_crag', 0, -1.15);
  const pr = s.shadowFig('man', 0, -0.72, { height: 2.3, look: 0.5, pose: { arm_l: [0.15, 0, 1.72], fore_l: [-0.25, 0, 0.1], arm_r: [0.15, 0, -1.72], fore_r: [-0.25, 0, -0.1], head: [0.35, 0, 0], torso: [0.08, 0, 0], thigh_l: [0, 0, 0.08], thigh_r: [0, 0, -0.08] } });
  if (pr) pr.anim = (f, t) => {
    const pull = Math.max(0, Math.sin(t * 0.8)) * 0.12;
    f.rot('arm_l', 0, 0, -pull);
    f.rot('arm_r', 0, 0, pull);
    f.rot('torso', pull * 0.5);
  };
  const eagle = s.fig('rite_eagle', 0.45, -1.7, { y: 2.9, yaw: -0.4, look: 0.8 });
  if (eagle) eagle.anim = (f, t) => {
    const flap = Math.max(0, Math.sin(t * 1.7)) * 0.5;
    f.rot('wing_l', 0, 0, 0.3 + flap);
    f.rot('wing_r', 0, 0, -0.3 - flap);
    f.rot('head', Math.sin(t * 5.3) > 0.7 ? 0.25 : 0, Math.sin(t * 0.9) * 0.4, 0);
    f.rot('tail', Math.sin(t * 2.5) * 0.1);
  };
  const fire = s.prop('rock_1', -1.4, -0.25, { scale: 0.35 });
  s.prop('rite_fennel', -1.45, -0.3, { scale: 1.6, tilt: [0.6, 0.2], y: 0.15 });
  s.speak(pr, 'sethos', { near: 3.2 });
  s.speak(eagle, 'thornback', { near: 2.2 });
  s.every(0.08, () => {
    const p = (fire?.position.clone() ?? s.at(-1.4, -0.25)).add(new THREE.Vector3(0, 0.3, 0));
    s.flame(p, 0.14);
    if (Math.random() < 0.5) s.embers(p, 1, 1.8);
    if (Math.random() < 0.15) s.smoke(p.add(new THREE.Vector3(0, 0.4, 0)), 1, [0x5a5048, 0x3a342e], 0.5);
  });
  s.onPick((i) => {
    if (i === 1) {
      k.kit?.light(s.at(0, -0.8).add(new THREE.Vector3(0, 2.4, 0)), 0xffd070, 50, 0.8, 10, 0.3);
      pr?.gest({ arm_l: [0, 0, -1.4], arm_r: [0, 0, 1.4], head: [-0.5, 0, 0], torso: [-0.2, 0, 0] }, 1);
    }
    if (i === 2) eagle?.gest({ wing_l: [0, 0, 1.2], wing_r: [0, 0, -1.2], head: [-0.4, 0, 0] }, 1);
  });
  return s;
}
const prometheus: TrailEvent = {
  id: 'prometheus',
  heading: 'Fire for the Taking',
  minWave: 5,
  stage: () => ({
    set: prometheusSet,
    presenter: 'items',
    dist: 8.5,
    lines: [
      { text: 'I stole it for the humans, you know. Hid it in a fennel stalk. They never once wrote to say thank you.' },
      { who: 1, text: 'KRRAAAK.' },
      { text: 'Take the fire, bone man, before the bird comes back for my liver. It always comes back.' },
    ],
    replies: [{ text: 'Run. He will send more than one bird for that.' }, { text: 'Free... FREE. Forethought, that is my name. Here: I saw this coming, and I saw you.' }, { who: 1, text: 'KRAK! KRAAAK!' }, { text: 'Mm. Same time tomorrow, then.' }],
  }),
  options: (d) => [
    { title: 'Light My Fire', prop: 'rite_fennel', body: 'Carry the stolen fire in its stalk. Your rounds burn hotter. Zeus notices.', footer: `+20% gun damage, +15% status potency · Zeus' birds hunt you`, run: (dd) => {
      perm(dd, 'Light My Fire', [['gunDmg', 'pct', 0.2], ['statusPower', 'pct', 0.15]]);
      dd.ambush('vulture', 3 + Math.floor(W(dd) / 15));
      toast(dd, 'LIGHT MY FIRE', '+20% gun damage', GOLDC);
    } },
    { title: 'Break On Through', mark: 'FREE', body: 'Hammer the bronze until it gives. It takes a piece of you with it.', footer: '-25% health · +8% cooldown reduction, +2 Luck, +8% pickup range', run: (dd) => {
      hurt(dd, 0.25);
      perm(dd, 'Break On Through', [['cdr', 'flat', 0.08], ['luck', 'flat', 2], ['pickupRange', 'pct', 0.08]]);
      toast(dd, 'BREAK ON THROUGH', '+8% cooldown reduction, +2 Luck');
    } },
    { title: "Shoot Zeus' eagle", mark: 'SHOOT', body: 'One less bird. Zeus keeps a list.', footer: `+${Math.round(50 + W(d) * 2)} bounty, +4% crit chance · cursed`, run: (dd) => {
      dd.addBounty(Math.round(50 + W(dd) * 2));
      perm(dd, 'Eagle Fly Free', [['critChance', 'flat', 0.04]]);
      dd.player.status.apply('curse', 3, 30, 1, 10, {});
      toast(dd, 'EAGLE FLY FREE', '+4% crit chance · cursed', ODD);
    } },
    { title: 'Leave him', mark: 'LEAVE', body: 'He has been here a long time. He will be here a long time.', footer: 'Ride on', run: () => {} },
  ],
};

// ================================================================== THE TAROT
type Arc = { n: string; up: [string, Mod[]]; rev: [string, Mod[]] };
const TAROT: Arc[] = [
  { n: 'THE FOOL', up: ['+15% push speed, +10% jump', [['moveSpeed', 'pct', 0.15], ['jump', 'pct', 0.1]]], rev: ['+3 Luck, -8% push speed', [['luck', 'flat', 3], ['moveSpeed', 'pct', -0.08]]] },
  { n: 'THE MAGICIAN', up: ['+20% divine damage, +8% cooldown', [['magicDmg', 'pct', 0.2], ['cdr', 'flat', 0.08]]], rev: ['+20% ultimate charge, -10% divine damage', [['ultCharge', 'pct', 0.2], ['magicDmg', 'pct', -0.1]]] },
  { n: 'THE HIGH PRIESTESS', up: ['+25% status potency', [['statusPower', 'pct', 0.25]]], rev: ['+15% magic resist, -10% status potency', [['magicRes', 'flat', 0.15], ['statusPower', 'pct', -0.1]]] },
  { n: 'THE EMPRESS', up: ['+1.5 regeneration', [['regen', 'flat', 1.5]]], rev: ['+25 max health, -0.5 regeneration', [['maxHp', 'flat', 25], ['regen', 'flat', -0.5]]] },
  { n: 'THE EMPEROR', up: ['+15 armor', [['armor', 'flat', 15]]], rev: ['+12% gun damage, -10 armor', [['gunDmg', 'pct', 0.12], ['armor', 'flat', -10]]] },
  { n: 'THE CHARIOT', up: ['+12% push speed, -8 armor', [['moveSpeed', 'pct', 0.12], ['armor', 'flat', -8]]], rev: ['+12 armor, -8% push speed', [['armor', 'flat', 12], ['moveSpeed', 'pct', -0.08]]] },
  { n: 'STRENGTH', up: ['+15% gun damage, +15% knockback', [['gunDmg', 'pct', 0.15], ['knockback', 'pct', 0.15]]], rev: ['+20% melee damage, -8% gun damage', [['meleeDmg', 'pct', 0.2], ['gunDmg', 'pct', -0.08]]] },
  { n: 'THE HERMIT', up: ['+30% pickup range, +10% bounty', [['pickupRange', 'pct', 0.3], ['bountyGain', 'pct', 0.1]]], rev: ['+8% crit chance, -15% pickup range', [['critChance', 'flat', 0.08], ['pickupRange', 'pct', -0.15]]] },
  { n: 'WHEEL OF FORTUNE', up: ['+4 Luck', [['luck', 'flat', 4]]], rev: ['+30% gold, -2 Luck', [['goldGain', 'pct', 0.3], ['luck', 'flat', -2]]] },
  { n: 'DEATH', up: ['+5% lifesteal, -10% max health', [['lifesteal', 'flat', 0.05], ['maxHp', 'pct', -0.1]]], rev: ['+12% max health, -0.4 regeneration', [['maxHp', 'pct', 0.12], ['regen', 'flat', -0.4]]] },
  { n: 'THE DEVIL', up: ['+25% gun damage, -15% max health', [['gunDmg', 'pct', 0.25], ['maxHp', 'pct', -0.15]]], rev: ['+15% max health, -10% gun damage', [['maxHp', 'pct', 0.15], ['gunDmg', 'pct', -0.1]]] },
  { n: 'THE TOWER', up: ['+35% blast radius, +10% gun damage, -10 armor', [['explosionRadius', 'pct', 0.35], ['gunDmg', 'pct', 0.1], ['armor', 'flat', -10]]], rev: ['+10 armor, -10% fire rate', [['armor', 'flat', 10], ['fireRate', 'pct', -0.1]]] },
  { n: 'THE STAR', up: ['+30% stamina regen, +20 stamina', [['staminaRegen', 'pct', 0.3], ['staminaMax', 'flat', 20]]], rev: ['+6% dodge, -15% stamina regen', [['dodge', 'flat', 0.06], ['staminaRegen', 'pct', -0.15]]] },
  { n: 'THE MOON', up: ['+8% dodge, +6% crit chance', [['dodge', 'flat', 0.08], ['critChance', 'flat', 0.06]]], rev: ['+20% bounty, -5% crit chance', [['bountyGain', 'pct', 0.2], ['critChance', 'flat', -0.05]]] },
  { n: 'THE SUN', up: ['+15% fire rate', [['fireRate', 'pct', 0.15]]], rev: ['+20% reload speed, -8% fire rate', [['reloadSpeed', 'pct', 0.2], ['fireRate', 'pct', -0.08]]] },
  { n: 'JUDGEMENT', up: ['+25% ultimate charge', [['ultCharge', 'pct', 0.25]]], rev: ['+10% cooldown reduction, -10% ultimate charge', [['cdr', 'flat', 0.1], ['ultCharge', 'pct', -0.1]]] },
  { n: 'THE WORLD', up: ['+6% gun damage, +6% push speed, +6% fire rate', [['gunDmg', 'pct', 0.06], ['moveSpeed', 'pct', 0.06], ['fireRate', 'pct', 0.06]]], rev: ['+5 Luck, -5% gun damage', [['luck', 'flat', 5], ['gunDmg', 'pct', -0.05]]] },
];
/** stat modifiers held for one day (inactive before it, removed after) */
function dayMod(d: EventDeps, label: string, day: number, mods: Mod[], now = false) {
  const from = now ? W(d) : firstWaveOfDay(day), to = firstWaveOfDay(day) + WAVES_PER_DAY - 1;
  mods.forEach(([stat, type, value], i) => {
    const source = `${label} (day ${day})${i ? ' ' + 'I'.repeat(i) : ''}`;
    d.player.stats.removeSource(source);
    DAY_MODS.set(source, { from, to, value });
    d.player.stats.add({ stat, type: type === 'mult' ? 'pct' : type, value: now ? value : 0, source });
  });
}
let spread: { arc: Arc; rev: boolean; pos: string }[] = [];
function tarotSet(k: StageSetKit) {
  const s = setOf(k);
  for (const [r, f] of [[-0.36, 0.55], [0.38, 0.6]] as [number, number][]) {
    const c = s.prop('rite_candle', r, f, { y: 0.765, scale: 0.9 });
    if (c) s.every(0.1, () => s.flame(c.position.clone().add(new THREE.Vector3(0, 0.34, 0)), 0.025));
  }
  s.prop('rite_lantern_post', -1.6, -0.3, { yaw: 0.5 });
  s.prop('rite_scroll_jar', 1.5, -0.4, { scale: 0.8 });
  const tl = s.shadowFig('woman', 0, 0.05, { pose: { torso: [0.3, 0, 0], head: [0.1, 0, 0], arm_l: [-1.0, 0, 0.35], fore_l: [-0.5, 0, 0], arm_r: [-1.0, 0, -0.35], fore_r: [-0.5, 0, 0] } });
  if (tl) tl.anim = (f, t) => {
    f.rot('fore_l', Math.sin(t * 1.5) * 0.12, 0, Math.sin(t * 1.1) * 0.1);
    f.rot('fore_r', Math.sin(t * 1.5 + 1) * 0.12, 0, -Math.sin(t * 1.1 + 1) * 0.1);
  };
  s.speak(tl, 'mamaToad', { near: 2.4 });
  s.every(0.35, () => s.motes(s.at(0, 0.9).add(new THREE.Vector3(0, 0.95, 0)), 1, [0xc77df0, 0xffe39a], 0.5));
  s.onPick(() => tl?.gest({ arm_l: [-0.6, 0, 0.9], arm_r: [-0.6, 0, -0.9], head: [-0.2, 0, 0] }, 1));
  return s;
}
const tarot: TrailEvent = {
  id: 'tarot',
  heading: 'Past, Present, Future',
  minWave: 3,
  weight: 1.2,
  stage: (d) => ({
    set: tarotSet,
    presenter: 'cards',
    table: 'rite_teller_table',
    lines: [
      { text: 'Sit, sit. Three cards: what was, what is, what will be. Tomorrow will be dealt from these, sugar.' },
      { text: `${spread.map((c) => `${c.arc.n}${c.rev ? ', reversed' : ''}`).join('. ')}.` },
      { text: 'You may turn one card over. Only one. The others stay as the cards fell.' },
    ],
    replies: [0, 1, 2].map(() => ({ text: d.ctx.run.wave % 2 ? 'Turned. The day after this one belongs to the cards.' : 'So it is written. Tomorrow, the cards ride with you.' })),
  }),
  options: (d) => {
    const deck = [...TAROT].map((c) => [rnd.next(), c] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    spread = ['PAST', 'PRESENT', 'FUTURE'].map((pos, i) => ({ arc: deck[i], rev: rnd.chance(0.4), pos }));
    const nd = dayOf(W(d)) + 1;
    return spread.map((c, i): TrailOption => {
      const now = c.rev ? c.arc.rev : c.arc.up, flip = c.rev ? c.arc.up : c.arc.rev;
      return {
        title: `${c.pos}: ${c.arc.n}${c.rev ? ' (REVERSED)' : ''}`,
        accent: '#5a1a4a',
        body: `As it fell: ${now[0]}. Turn it: ${flip[0]}.`,
        footer: `Turn this card · day ${nd}`,
        run: (dd) => {
          const lines: string[] = [];
          spread.forEach((s, j) => {
            const rev = j === i ? !s.rev : s.rev;
            const e = rev ? s.arc.rev : s.arc.up;
            dayMod(dd, `${s.arc.n}${rev ? ' reversed' : ''}`, nd, e[1]);
            lines.push(`${s.arc.n}${rev ? ' (R)' : ''}`);
          });
          toast(dd, 'THE CARDS ARE DEALT', `Day ${nd}: ${lines.join(', ')}`, ODD);
        },
      };
    });
  },
};

export const RITE_EVENTS: TrailEvent[] = [canopic, mouth, bookdead, reeds, apophis, sphinx, charon, pandora, sisyphus, medusa, sirens, prometheus, tarot];
