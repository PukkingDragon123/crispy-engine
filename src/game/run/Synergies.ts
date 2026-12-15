// BUILD SYNERGIES: named combos between cards, tarot skills, guns, gun rounds and omens. A synergy lights
// up the moment both halves are owned: a short callout, a carved scarab seal with its gem lands on the
// tarot pile (ui/SynergySeals), and a small bonus joins the stat sheet (source 'syn:<id>'). They are
// lighter than the card EVOLUTIONS (run/UpgradesBuilds: two maxed cards become a mythic one): any
// level of each half is enough, so a build feels the click early.
//
//   GREAT BALLS OF FIRE  T.N.T. shells (primer plans, a crate, The Tower, the Sixth Chamber) + The Sun (dung bomb)
//   SEEK & DESTROY       Venom Rounds + The Magician (scorpion toss)
//   RING OF FIRE         Fire Ants + The Tower (locust swarm)
//   SHOOT TO THRILL      the Coach Gun + Ricochet Rounds
//   WHOLE LOTTA LOVE     the Thompson + Combo Fever
//   MONEY FOR NOTHING    Gold Tooth + Golden Lodestone
//   BORN TO BE WILD      Rodeo Star + Trick Shot
//   EYE OF THE TIGER     Eye of Horus or Deadeye + Dead Calm
//   FADE TO BLACK        Anubis' Scale + Back in Black
//   MOONDANCE            The Moon omen + Khonsu's Moon Charm
import type { StatId } from '../combat/Stats';

export interface SynHave {
  /** levels of a rank-up card */
  lv(id: string): number;
  /** a gun on the sling ('shotgun', 'tommy') */
  gun(id: string): boolean;
  /** T.N.T. shells are loaded somehow */
  shells(): boolean;
  /** the ride's omen id */
  omen: string | null;
}

export interface SynDef {
  id: string;
  name: string;
  /** the two halves, as they read on the callout */
  a: string;
  b: string;
  /** the gem in the seal */
  gem: number;
  /** the bonus, a few words */
  bonus: string;
  mods: [StatId, 'flat' | 'pct', number][];
  has(h: SynHave): boolean;
}

export const SYNERGIES: SynDef[] = [
  { id: 'greatBalls', name: 'Great Balls of Fire', a: 'T.N.T. shells', b: 'The Sun', gem: 0xff7a2a, bonus: '+25% blast radius', mods: [['explosionRadius', 'pct', 0.25]], has: (h) => h.shells() && h.lv('learnDungBomb') > 0 },
  { id: 'seekDestroy', name: 'Seek and Destroy', a: 'Venom Rounds', b: 'The Magician', gem: 0x7cff4a, bonus: '+1 poison, +15% status power', mods: [['poisonStacks', 'flat', 1], ['statusPower', 'pct', 0.15]], has: (h) => h.lv('venomRounds') > 0 && h.lv('learnScorpionToss') > 0 },
  { id: 'ringOfFire', name: 'Ring of Fire', a: 'Fire Ants', b: 'The Tower', gem: 0xff4a1a, bonus: '+15% skill damage', mods: [['magicDmg', 'pct', 0.15], ['statusChance', 'flat', 0.05]], has: (h) => h.lv('fireAnts') > 0 && h.lv('learnLocustSwarm') > 0 },
  { id: 'shootThrill', name: 'Shoot to Thrill', a: 'Coach Gun', b: 'Ricochet Rounds', gem: 0x5ad0ff, bonus: '+1 pierce', mods: [['pierce', 'flat', 1]], has: (h) => h.gun('shotgun') && h.lv('ricochet') > 0 },
  { id: 'wholeLotta', name: 'Whole Lotta Love', a: 'Thompson', b: 'Combo Fever', gem: 0xff5a8a, bonus: '+8% fire rate, faster reloads', mods: [['fireRate', 'pct', 0.08], ['reloadSpeed', 'pct', 0.15]], has: (h) => h.gun('tommy') && h.lv('comboFever') > 0 },
  { id: 'moneyNothing', name: 'Money for Nothing', a: 'Gold Tooth', b: 'Golden Lodestone', gem: 0xffd040, bonus: '+15% gold, long reach', mods: [['goldGain', 'pct', 0.15], ['pickupRange', 'pct', 0.3]], has: (h) => h.lv('goldTooth') > 0 && h.lv('lodestone') > 0 },
  { id: 'bornWild', name: 'Born to Be Wild', a: 'Rodeo Star', b: 'Trick Shot', gem: 0xffa040, bonus: '+6% speed, +5% crit', mods: [['moveSpeed', 'pct', 0.06], ['critChance', 'flat', 0.05]], has: (h) => h.lv('rodeoStar') > 0 && h.lv('trickShot') > 0 },
  { id: 'eyeTiger', name: 'Eye of the Tiger', a: 'Eye of Horus', b: 'Dead Calm', gem: 0x40e0ff, bonus: '+25% crit damage', mods: [['critDmg', 'flat', 0.25]], has: (h) => (h.lv('eyeOfHorus') > 0 || h.lv('deadeye') > 0) && h.lv('deadCalm') > 0 },
  { id: 'fadeBlack', name: 'Fade to Black', a: "Anubis' Scale", b: 'Back in Black', gem: 0xb070ff, bonus: '+20% ultimate charge', mods: [['ultCharge', 'pct', 0.2]], has: (h) => h.lv('anubisScale') > 0 && h.lv('backInBlack') > 0 },
  { id: 'moondance', name: 'Moondance', a: 'The Moon', b: "Khonsu's Charm", gem: 0xcfe0ff, bonus: '+6% dodge, +10% souls', mods: [['dodge', 'flat', 0.06], ['bountyGain', 'pct', 0.1]], has: (h) => h.omen === 'moon' && h.lv('moonCharm') > 0 },
];

/** the synergies lit by what is owned (in table order) */
export function litSynergies(h: SynHave): SynDef[] {
  const out: SynDef[] = [];
  for (const s of SYNERGIES)
    try {
      if (s.has(h)) out.push(s);
    } catch {
      /* a half that cannot be read counts as missing */
    }
  return out;
}
