// RUN OMENS: at the start of a ride (once the first ride is behind him) the Book of Thoth deals three
// trumps and his own card, 0 THE FOOL, on the rank-up stage (ui/CardPicker.deal: the sculpted cards,
// the photographed vignettes of ui/SkillArt). Each omen holds for the whole ride: a real upside, a real
// price. The Fool rides as he is. The daily hunt (meta/Replay Daily) skips the deal: its omen is fixed.
//
//   XVI    The Tower           Set       every load's last round is a T.N.T. shell   the dead explode
//   XVIII  The Moon            Khonsu    souls x1.5                                  nights run long
//   X      Wheel of Fortune    Khepri    +3 rerolls, +4 luck                         prices +25%
//   VII    The Chariot         Bes       +15% speed, +25% boost                      foes 10% faster
//   XV     The Devil           Set       gold x1.5                                   healing -40%
//   XVII   The Star            Serket    +1.5 regen, +25% stamina regen              -15% gun damage
//   XI     Strength            Sekhmet   +50% melee, +15 armor                       -20% fire rate
//   VIII   Justice             Ma'at     alphas drop silver chests                   an alpha every wave
//   XII    The Hanged Man      Mark      ultimate charges 50% faster                 -20% max health
//   IX     The Hermit          Ozymandias the bazaar 25% off, long reach            foes +12% health
//   II     The High Priestess  Isis      skills recharge 15% faster                  one chamber fewer
//   XX     Judgement           Anubis    bosses drop a gold chest and a card         bosses +30% health
//
// Stat parts ride on the stat sheet (source 'omen:<id>', carried across sub-areas like any rite);
// the rest are run modifiers (Balance.RUN_MODS, Shop.SHOP_PRICE, the heal factor) and event hooks,
// re-derived by run/Replay on every leg of the ride.
import type { StatId } from '../combat/Stats';
import type { Offer, UpgradeDef } from './Upgrades';
import { RUN_MODS } from './Balance';
import { rnd } from '../../engine/math/rand';

type Mod = [StatId, 'flat' | 'pct', number];
/** the run modifiers an omen moves (multipliers multiply, alpha adds, alphaEvery ors) */
export type RunPart = Partial<Omit<typeof RUN_MODS, 'alphaEvery'>> & { alphaEvery?: boolean; shop?: number; heal?: number };

export interface OmenDef {
  id: string;
  /** the trump numeral */
  num: string;
  name: string;
  /** the god who keeps the trump (docs/LORE.md) */
  god: string;
  /** the vignette its window photographs (ui/SkillArt families) */
  art: string;
  /** the upside and the price, a few words each (the ledger and the badge's hover) */
  up: string;
  down: string;
  /** the card face's one line: the upside and the price, six words at most between them (green / red) */
  tag: [string, string];
  /** a line of song on the card */
  lore: string;
  mods?: Mod[];
  run?: RunPart;
  /** event hooks while it holds (run/Replay installs them: 'tower', 'justice', 'judgement') */
  hook?: 'tower' | 'justice' | 'judgement';
  /** The Fool: no omen at all */
  none?: boolean;
}

export const OMENS: OmenDef[] = [
  { id: 'tower', num: 'XVI', name: 'The Tower', god: 'Set', art: 'dynamite', tag: ['Free TNT', 'the dead explode'], up: 'Free TNT shells', down: 'The dead explode', lore: 'T.N.T. Set is dynamite.', hook: 'tower' },
  { id: 'moon', num: 'XVIII', name: 'The Moon', god: 'Khonsu', art: 'moon', tag: ['Souls x1.5', 'long nights'], up: 'Souls x1.5', down: 'Nights run long', lore: 'Bad moon on the rise. Bring a lantern.', mods: [['bountyGain', 'pct', 0.5]], run: { nightLen: 1.5 } },
  { id: 'wheel', num: 'X', name: 'Wheel of Fortune', god: 'Khepri', art: 'coins', tag: ['+3 rerolls', 'prices up'], up: '+3 rerolls, +4 luck', down: 'Prices +25%', lore: 'Round and round, like a record, baby.', mods: [['luck', 'flat', 4]], run: { shop: 1.25 } },
  { id: 'chariot', num: 'VII', name: 'The Chariot', god: 'Bes', art: 'board', tag: ['+15% speed', 'faster foes'], up: '+15% speed, +25% boost', down: 'Foes 10% faster', lore: 'Born to be wild. So were they.', mods: [['moveSpeed', 'pct', 0.15], ['boostRegen', 'pct', 0.25]], run: { speed: 1.1 } },
  { id: 'devil', num: 'XV', name: 'The Devil', god: 'Set', art: 'blood', tag: ['Gold x1.5', 'less healing'], up: 'Gold x1.5', down: 'Healing -40%', lore: 'Pleased to meet you. Hope you guessed my name.', mods: [['goldGain', 'pct', 0.5]], run: { heal: 0.6 } },
  { id: 'star', num: 'XVII', name: 'The Star', god: 'Serket', art: 'serket', tag: ['Regen', 'weaker guns'], up: '+1.5 regen, +25% stamina', down: '-15% gun damage', lore: 'Here comes the sun. Here comes the scorpion.', mods: [['regen', 'flat', 1.5], ['staminaRegen', 'pct', 0.25], ['gunDmg', 'pct', -0.15]] },
  { id: 'strength', num: 'XI', name: 'Strength', god: 'Sekhmet', art: 'sekhmet', tag: ['+50% claw', 'slower guns'], up: '+50% claw, +15 armor', down: '-20% fire rate', lore: 'Whole lotta lion.', mods: [['meleeDmg', 'pct', 0.5], ['armor', 'flat', 15], ['fireRate', 'pct', -0.2]] },
  { id: 'justice', num: 'VIII', name: 'Justice', god: "Ma'at", art: 'star', tag: ['Silver chests', 'more alphas'], up: 'Alphas drop silver chests', down: 'An alpha every wave', lore: 'I fought the law. The feather won.', run: { alphaEvery: true, alpha: 0.03 }, hook: 'justice' },
  { id: 'hanged', num: 'XII', name: 'The Hanged Man', god: 'Mark', art: 'horus', tag: ['Ultimate x1.5', 'less health'], up: 'Ultimate charges x1.5', down: '-20% max health', lore: 'Let it be. Then let it rip.', mods: [['ultCharge', 'pct', 0.5], ['maxHp', 'pct', -0.2]] },
  { id: 'hermit', num: 'IX', name: 'The Hermit', god: 'Ozymandias', art: 'oasis', tag: ['Bazaar 25% off', 'tougher foes'], up: 'Bazaar 25% off, long reach', down: 'Foes +12% health', lore: 'A lamp in the dunes, and a bargain bin.', mods: [['pickupRange', 'pct', 0.6]], run: { shop: 0.75, hp: 1.12 } },
  { id: 'priestess', num: 'II', name: 'The High Priestess', god: 'Isis', art: 'thoth', tag: ['Faster skills', 'one chamber less'], up: 'Skills recharge 15% faster', down: 'One chamber fewer', lore: 'Magic carpet ride, one round short.', mods: [['cdr', 'flat', 0.15], ['ammo', 'flat', -1]] },
  { id: 'judgement', num: 'XX', name: 'Judgement', god: 'Anubis', art: 'anubis', tag: ['Boss loot', 'tougher bosses'], up: 'Bosses drop gold and a card', down: 'Bosses +30% health', lore: 'Knockin on heaven\'s door. He answers.', run: { bossHp: 1.3 }, hook: 'judgement' },
];
/** his own card: no omen */
export const FOOL: OmenDef = { id: 'fool', num: '0', name: 'The Fool', god: 'Sundown', art: 'tumbleweed', tag: ['Ride as you are', ''], up: 'Ride as you are', down: '', lore: 'The long and winding road.', none: true };

export const omenById = (id: string | null | undefined) => (id ? (OMENS.find((o) => o.id === id) ?? (id === 'fool' ? FOOL : null)) : null);

/** an omen as a card the rank-up stage can deal */
export function omenOffer(o: OmenDef): Offer {
  const def: UpgradeDef = {
    id: 'omen_' + o.id,
    name: o.name,
    cat: 'relic',
    rarity: o.none ? 'rare' : 'legendary',
    maxLv: 1,
    icon: 'star4',
    god: o.god,
    omen: o.num,
    omenTag: o.tag,
    art: o.art,
    lore: o.lore,
    desc: () => (o.none ? `${o.up}. No omen.` : `${o.up}. ${o.down}.`),
    pros: o.none ? undefined : () => [o.up],
    cons: o.none ? undefined : () => [o.down],
  };
  return { def, fromLv: 0, toLv: 1 };
}
/** the omen id behind a dealt card id ('omen_tower' -> 'tower') */
export const omenOfCard = (cardId: string) => (cardId.startsWith('omen_') ? cardId.slice(5) : null);

/** three omens for the deal (ones never taken come up twice as often) and The Fool */
export function dealOmens(seen: string[], r: () => number = () => rnd.next()): OmenDef[] {
  const pool = OMENS.slice();
  const out: OmenDef[] = [];
  for (let k = 0; k < 3 && pool.length; k++) {
    const w = pool.map((o) => (seen.includes(o.id) ? 1 : 2));
    let x = r() * w.reduce((a, b) => a + b, 0);
    let i = 0;
    for (; i < pool.length - 1; i++) if ((x -= w[i]) <= 0) break;
    out.push(pool.splice(i, 1)[0]);
  }
  out.push(FOOL);
  return out;
}
