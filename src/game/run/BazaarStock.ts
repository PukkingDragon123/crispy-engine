// THE BAZAAR'S STOCK (ui/bazaar/Bazaar.ts): which stall sells what, at what price, what Ozymandias buys
// back, and the patronage that grows the bazaar from ride to ride.
//
// STALLS. The shop's own shelf (Missions.wares(): unlocked consumables, the tonic, the fortune card,
// gear, coffee gum and the rare-ware spot, run through run/UnlockWares) is sorted onto the stalls and
// each stall is filled up to its size:
//   tonics   the apothecary: every unlocked consumable                     slots 4 / 5 / 6
//   guns     the gunsmith's rack: gun plans and attachment / round plans    slots 2 / 3 / 4  (opens at 250)
//   counter  Ozymandias's own counter: the tonic, coffee gum; he buys back   slots 2 / 2 / 3
//   fortune  the fortune table: the fortune card and arcana readings         slots 2 / 3 / 3
//   curios   relics and gear, the rare ware (one of a kind)                  slots 3 / 4 / 5
//   black    the black market behind its curtain, some restocks only:       slots 2 / 2 / 3  (opens at 600)
//            one epic or legendary piece and one rarity, one of each, dear
// The size is the patron tier (0 / 1 / 2 at 0 / 400 / 1000 gold spent here over every ride).
//
// PRICES. Base price x (1 + 3% a wave). The day's deal is 30% off one ware, the porch haggle 15% off
// everything; a ware haggled at the stall (a timing beat) is 30% off on a perfect, 15% on a good, and
// 20% dearer on a miss. A reroll of one stall costs 12, then x1.6 each time, back to 12 at the
// restock. Sell-back pays 40% of a consumable's price and 45% of a gear piece's.
//
// ECONOMY (from the code, ride start): a combat wave sends 16 + 1.9 n bodies (WaveDirector), a body
// drops 0-3 gold early (EnemyDefs, alphas x5) and a cleared wave pays 10 + 2 n (RunScene): about 45
// gold a wave early, 90 by wave 10, 150 by wave 20, plus jobs, chests and posters. With two restocks a
// day (dawn and nightfall, Days: 5 waves a day) a visit has 100-350 gold to spend: two or three
// consumables, or a gear piece, or one plan; rerolls and haggles are the small change in between.
import type { Ctx } from '../Ctx';
import type { Player } from '../player/Player';
import type { Ware } from '../ui/Shop';
import type { Inventory } from '../player/Items';
import { ITEMS, type ItemId } from '../player/Items';
import { GEAR, SLOT_INFO, type Equipment, type GearId, type GearRarity } from '../player/Equipment';
import { Unlocks } from '../meta/Unlocks';
import { Blueprints, blueprint, GUNS, WEAPON_UPGRADES } from '../meta/Blueprints';
import { loadSave, writeSave } from '../meta/Save';
import { itemWare, rareWare, planWare, RARE_KEYS } from './UnlockWares';
import { dayOf, slotOf, firstWaveOfDay } from './Days';
import type { StatId } from '../combat/Stats';
import { rnd } from '../../engine/math/rand';
import { BLAST } from '../player/BlastRounds';

export type StallId = 'guns' | 'tonics' | 'counter' | 'fortune' | 'curios' | 'black';
/** the stalls round the hall, left to right as you face the keeper's counter */
export const STALL_ORDER: StallId[] = ['guns', 'tonics', 'counter', 'fortune', 'curios', 'black'];

export interface StallDef {
  id: StallId;
  /** the carved sign */
  name: string;
  /** patronage (gold spent here over every ride) that opens it */
  open: number;
  /** wares at patron tier 0 / 1 / 2 */
  slots: [number, number, number];
}
export const STALLS: Record<StallId, StallDef> = {
  guns: { id: 'guns', name: 'GUNSMITH', open: 250, slots: [2, 3, 4] },
  tonics: { id: 'tonics', name: 'TONICS', open: 0, slots: [4, 5, 6] },
  counter: { id: 'counter', name: 'OZYMANDIAS', open: 0, slots: [2, 2, 3] },
  fortune: { id: 'fortune', name: 'FORTUNES', open: 0, slots: [2, 3, 3] },
  curios: { id: 'curios', name: 'CURIOS', open: 0, slots: [3, 4, 5] },
  black: { id: 'black', name: 'BLACK MARKET', open: 600, slots: [2, 2, 3] },
};
/** patronage for each tier */
export const TIER_AT = [0, 400, 1000];

// ================================================================== patronage (saved, additive)
export interface BazaarSave {
  /** gold spent at the bazaar over every ride */
  spent: number;
  /** visits over every ride */
  visits: number;
  /** stalls already shown opening (a fresh one gets its reveal once) */
  seen: string[];
  /** haggles won / tried */
  won: number;
  tried: number;
}
function patron(): BazaarSave {
  const s = loadSave();
  const b = s.bazaar as Partial<BazaarSave> | undefined;
  if (!b || typeof b !== 'object') {
    // an old save: the stalls that are open from the start count as seen
    s.bazaar = { spent: 0, visits: 0, seen: STALL_ORDER.filter((k) => STALLS[k].open === 0), won: 0, tried: 0 };
    return s.bazaar;
  }
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
  b.spent = n(b.spent);
  b.visits = n(b.visits);
  b.won = n(b.won);
  b.tried = n(b.tried);
  if (!Array.isArray(b.seen)) b.seen = STALL_ORDER.filter((k) => STALLS[k].open === 0);
  return b as BazaarSave;
}
export const Patron = {
  get spent() {
    return patron().spent;
  },
  tier(): 0 | 1 | 2 {
    const s = patron().spent;
    return s >= TIER_AT[2] ? 2 : s >= TIER_AT[1] ? 1 : 0;
  },
  isOpen(id: StallId) {
    return patron().spent >= STALLS[id].open;
  },
  /** gold still to spend before a stall opens */
  toOpen(id: StallId) {
    return Math.max(0, STALLS[id].open - patron().spent);
  },
  /** gold spent here: returns the stalls this opened */
  spend(gold: number): StallId[] {
    const b = patron();
    const was = b.spent;
    b.spent = Math.round(was + Math.max(0, gold));
    writeSave();
    return STALL_ORDER.filter((k) => STALLS[k].open > was && STALLS[k].open <= b.spent);
  },
  visit() {
    patron().visits++;
    writeSave();
  },
  haggled(won: boolean) {
    const b = patron();
    b.tried++;
    if (won) b.won++;
    writeSave();
  },
  /** open stalls not yet revealed (the tarp comes off once) */
  unseen(): StallId[] {
    const b = patron();
    return STALL_ORDER.filter((k) => Patron.isOpen(k) && !b.seen.includes(k));
  },
  markSeen(id: StallId) {
    const b = patron();
    if (!b.seen.includes(id)) {
      b.seen.push(id);
      writeSave();
    }
  },
};

// ================================================================== the restock clock
/** two restocks a day: the day market (dawn to golden hour) and the night market (nightfall, the witching hour) */
export function periodOf(wave: number) {
  return (dayOf(wave) - 1) * 2 + (slotOf(wave) >= 3 ? 1 : 0);
}
export const isNightMarket = (wave: number) => slotOf(wave) >= 3;
/** the first wave of the next period */
export function nextRestockWave(wave: number) {
  const d = dayOf(wave);
  return slotOf(wave) >= 3 ? firstWaveOfDay(d + 1) : firstWaveOfDay(d) + 3;
}

// ================================================================== what the stock needs from the run
export interface BazaarDeps {
  ctx: Ctx;
  player: Player;
  /** a consumable into the pockets (false: full) */
  add(id: ItemId): boolean;
  pockets?(id: ItemId): { have: number; room: boolean };
  /** gear wares (GearLoot.shopWares) */
  gear?(n: number, o?: { min?: GearRarity; max?: GearRarity; bias?: number }): Ware[];
  items?: Inventory;
  equipment?: Equipment;
}

const scaleOf = (ctx: Ctx) => 1 + Math.max(0, ctx.run.wave) * 0.03;

// ================================================================== the fortune table's arcana
interface Arcana {
  name: string;
  short: string;
  desc: string;
  price: number;
  mods: [StatId, 'flat' | 'pct', number][];
}
/** a reading lasts the whole ride; one of each per ride */
export const ARCANA: Record<string, Arcana> = {
  sun: { name: 'The Sun', short: '+12% gun damage', desc: 'Ra looks kindly on you. +12% gun damage all ride.', price: 95, mods: [['gunDmg', 'pct', 0.12]] },
  star: { name: 'The Star', short: '+8% health, regen', desc: 'A cool hope in the dark. +8% max health and a little regeneration all ride.', price: 90, mods: [['maxHp', 'pct', 0.08], ['regen', 'flat', 0.6]] },
  wheel: { name: 'Wheel of Fortune', short: '+3 luck', desc: 'Round and round it goes. +3 luck all ride.', price: 85, mods: [['luck', 'flat', 3]] },
  chariot: { name: 'The Chariot', short: '+10% speed', desc: 'Two sphinxes pull you on. +10% speed and +8% jump all ride.', price: 80, mods: [['moveSpeed', 'pct', 0.1], ['jump', 'pct', 0.08]] },
  magician: { name: 'The Magician', short: '-8% cooldowns', desc: 'As above, so below. Skills recharge 8% faster all ride.', price: 100, mods: [['cdr', 'flat', 0.08]] },
  tower: { name: 'The Tower', short: '+30% blast radius', desc: 'Everything falls down. Blasts reach 30% further all ride.', price: 75, mods: [['explosionRadius', 'pct', 0.3], ['knockback', 'pct', 0.2]] },
  moon: { name: 'The Moon', short: '+6% dodge', desc: 'Nothing is quite where it seems. +6% dodge all ride.', price: 85, mods: [['dodge', 'flat', 0.06]] },
  hermit: { name: 'The Hermit', short: 'pull loot, +8% gold', desc: 'A lamp in the dunes. Pickups come from half again as far, +8% gold all ride.', price: 70, mods: [['pickupRange', 'pct', 0.5], ['goldGain', 'pct', 0.08]] },
  lovers: { name: 'The Lovers', short: '+3% lifesteal', desc: 'Give a little, take a little. +3% lifesteal all ride.', price: 95, mods: [['lifesteal', 'flat', 0.03]] },
  strength: { name: 'Strength', short: '+20% melee, armor', desc: 'A gentle hand on the lion. +20% melee damage and +8 armor all ride.', price: 80, mods: [['meleeDmg', 'pct', 0.2], ['armor', 'flat', 8]] },
};
export const ARCANA_KEYS = Object.keys(ARCANA);

function arcanaWare(key: string, d: BazaarDeps, mul = 1): Ware | null {
  const a = ARCANA[key];
  if (!a) return null;
  return {
    id: 'arcana:' + key, name: a.name, desc: a.desc, short: a.short, price: Math.round(a.price * scaleOf(d.ctx) * mul), model: 'book', art: 'arcana:' + key, display: 'arcana:' + key,
    buy: () => {
      d.player.stats.add(a.mods.map(([stat, type, value]) => ({ stat, type, value, source: 'arcana:' + key })));
      if (a.mods.some((m) => m[0] === 'maxHp')) d.player.hp = Math.min(d.player.maxHp, d.player.hp + d.player.maxHp * 0.08);
      d.ctx.toast(a.name.toUpperCase(), '#c77df0', a.short, false);
      return true;
    },
  };
}

// ================================================================== the gunsmith's plans
/** the carton a round upgrade comes in, by its bullets' painted tip: red for hot or red tips, green for
 *  green ones, else the blue box of plain lead */
/** a gun part's ware model: the part itself where the guns worker modelled one, else its gun's tied parcel */
const PART_MODEL: Record<string, string> = { rev_laser: 'gunpart_laser', sg_laser: 'gunpart_laser', tm_laser: 'gunpart_laser', rev_speedloader: 'gunpart_speedloader', tm_drum100: 'gunpart_drum' };
function partFor(id: string, gun?: string): string {
  return PART_MODEL[id] ?? 'gun_parcel_' + (gun === 'tommy' ? 2 : gun === 'revolver' ? 3 : 1);
}

function cartonFor(id: string): string {
  const t = WEAPON_UPGRADES[id as keyof typeof WEAPON_UPGRADES]?.tip ?? 0x8a8c94;
  const r = (t >> 16) & 255, g = (t >> 8) & 255;
  return 'cartridge_box_' + (g > r ? 2 : r > g * 1.4 ? 1 : 3);
}
const BP_PRICE: Record<string, number> = { common: 90, uncommon: 120, rare: 170, epic: 240, legendary: 320 };
function blueprintWare(id: string, d: BazaarDeps, mul = 1): Ware | null {
  const b = blueprint(id);
  if (!b || Blueprints.known(id) || (b.kind !== 'attachment' && b.kind !== 'upgrade')) return null;
  return {
    id: 'bp:' + id, name: b.name, desc: `${b.desc} Kept forever.`, short: b.kind === 'upgrade' ? 'gun rounds, kept' : 'gun part, kept', price: Math.round((BP_PRICE[b.rarity] ?? 150) * scaleOf(d.ctx) * mul),
    // a gun-round upgrade comes as a carton of the rounds themselves; a gun part as the part, or wrapped
    ...(b.kind === 'upgrade' ? { model: cartonFor(id) } : { model: partFor(id, b.gun) }),
    buy: () => {
      if (!Blueprints.learn(id)) return false;
      d.ctx.events.emit('blueprintFound', id);
      return true;
    },
  };
}
/** the T.N.T. crate: a dozen hand-packed blast shells, the next rounds out of any gun burst on impact */
export const SHELL_CRATE = 'tnt_crate';
function shellCrate(d: BazaarDeps): Ware {
  return {
    id: SHELL_CRATE, name: 'T.N.T. Shells', short: `${BLAST.crateCount} blast rounds`,
    desc: `A crate of ${BLAST.crateCount} hand-packed T.N.T. shells. Your next shots, from any gun, burst in a fireball that throws bodies.`,
    price: Math.round(55 * scaleOf(d.ctx)), model: 'tnt_crate_1',
    buy: () => {
      d.player.blast.addCrate(BLAST.crateCount);
      d.ctx.toast('T.N.T. SHELLS', '#ff7a3a', `${d.player.blast.crate} blast rounds loaded`, false);
      return true;
    },
  };
}
function gunPlan(bp: string, d: BazaarDeps): Ware | null {
  const w = planWare(bp, scaleOf(d.ctx), d);
  if (!w) return null;
  const g = bp.replace(/^gun_/, '');
  return { ...w, art: 'gun:' + g, display: 'gun:' + g };
}

// ================================================================== a stall's stock
const kindOf = (w: Ware): StallId => {
  if (w.id in ITEMS) return 'tonics';
  if (w.id === 'heal' || w.id === 'gum') return 'counter';
  if (w.id === 'card' || w.id.startsWith('arcana:')) return 'fortune';
  if (w.id.startsWith('plan:') || w.id.startsWith('bp:') || w.id === SHELL_CRATE) return 'guns';
  return 'curios';
};
export const slotsOf = (id: StallId) => STALLS[id].slots[Patron.tier()];

/** one more ware for a stall that is none of `have` (null: nothing left to offer) */
function freshFor(stall: StallId, have: Ware[], d: BazaarDeps, book: { arcanaOwned: Set<string> }): Ware | null {
  const ids = new Set(have.map((w) => w.id));
  const scale = scaleOf(d.ctx);
  const pick = <T>(xs: T[]) => (xs.length ? xs[Math.floor(rnd.next() * xs.length)] : null);
  switch (stall) {
    case 'tonics': {
      const id = pick((Object.keys(ITEMS) as ItemId[]).filter((k) => Unlocks.itemOpen(k) && !ids.has(k)));
      return id ? itemWare(id, scale, d) : null;
    }
    case 'guns': {
      // a plan for a gun not yet carried (unlocked), else a part or rounds for a gun you own
      const plan = pick(Unlocks.shopRares().filter((u) => u.startsWith('plan:') && !ids.has(u)));
      if (plan && rnd.chance(0.5)) {
        const w = gunPlan(plan.slice(5), d);
        if (w) return w;
      }
      for (let k = 0; k < 6; k++) {
        const id = Blueprints.roll(() => rnd.next(), { kinds: ['attachment', 'upgrade'], exclude: [...ids].filter((x) => x.startsWith('bp:')).map((x) => x.slice(3)) });
        if (!id) break;
        const b = blueprint(id);
        if (b?.gun && b.gun !== 'revolver' && !Blueprints.ownsGun(b.gun) && rnd.chance(0.7)) continue;
        const w = blueprintWare(id, d);
        if (w && !ids.has(w.id)) return w;
      }
      return plan ? gunPlan(plan.slice(5), d) : null;
    }
    case 'curios': {
      if (d.gear) {
        const g = d.gear(1).filter((w) => !ids.has(w.id));
        if (g.length) return g[0];
      }
      const rare = pick(RARE_KEYS.filter((k) => Unlocks.has('ware:' + k) && !ids.has('ware:' + k)));
      return rare ? rareWare(rare, scale, d) : null;
    }
    case 'fortune': {
      const key = pick(ARCANA_KEYS.filter((k) => !ids.has('arcana:' + k) && !book.arcanaOwned.has(k)));
      return key ? arcanaWare(key, d) : null;
    }
    case 'counter':
      return null;
    case 'black': {
      const roll = rnd.next();
      if (roll < 0.55 && d.gear) {
        const g = d.gear(1, { min: 'epic', max: 'legendary', bias: 2 }).filter((w) => !ids.has(w.id));
        if (g.length) return { ...g[0], price: Math.round(g[0].price * 1.3), limited: 1, short: g[0].short ?? 'one of a kind' };
      }
      if (roll < 0.8) {
        const rare = pick(RARE_KEYS.filter((k) => !ids.has('ware:' + k)));
        const w = rare ? rareWare(rare, scale, d) : null;
        if (w) return { ...w, price: Math.round(w.price * 1.25), limited: 1 };
      }
      const key = pick(ARCANA_KEYS.filter((k) => !ids.has('arcana:' + k) && !book.arcanaOwned.has(k)));
      const a = key ? arcanaWare(key, d, 1.2) : null;
      return a ? { ...a, limited: 1 } : null;
    }
  }
}

/** the shop's shelf sorted onto the stalls, each filled up to its size */
export function arrangeStalls(base: Ware[], d: BazaarDeps, book: { arcanaOwned: Set<string>; black: boolean }): Record<StallId, Ware[]> {
  const out: Record<StallId, Ware[]> = { guns: [], tonics: [], counter: [], fortune: [], curios: [], black: [] };
  for (const w of base) {
    const k = kindOf(w);
    if (w.id.startsWith('plan:')) {
      const g = gunPlan(w.id.slice(5), d);
      out.guns.push(g ?? w);
      continue;
    }
    if (w.id.startsWith('ware:')) w.limited = 1;
    out[k].push(w);
  }
  // the gunsmith always racks a crate of T.N.T. shells first, on a slot of its own
  // (before the rack opens, Ozymandias keeps one under his counter)
  if (!out.guns.some((w) => w.id === SHELL_CRATE)) (Patron.isOpen('guns') ? out.guns : out.counter).unshift(shellCrate(d));
  for (const s of STALL_ORDER) {
    if (s === 'black' && !book.black) continue;
    if (!Patron.isOpen(s)) continue;
    const n = s === 'guns' ? Math.min(4, slotsOf(s) + 1) : slotsOf(s);
    for (let k = 0; out[s].length < n && k < 12; k++) {
      const w = freshFor(s, [...out[s], ...(s === 'black' ? out.curios : [])], d, book);
      if (!w) break;
      out[s].push(w);
    }
    if (out[s].length > n && s !== 'counter') out[s].length = Math.max(n, out[s].filter((w) => w.id === 'card').length);
  }
  return out;
}

/** a reroll: new wares for every unsold one on the stall */
export function rerollStall(stall: StallId, have: Ware[], sold: (w: Ware) => boolean, d: BazaarDeps, book: { arcanaOwned: Set<string> }): Ware[] {
  const keep = have.filter((w) => sold(w) || w.id === 'card' || w.id === SHELL_CRATE);
  const out = keep.slice();
  const n = Math.max(have.length, stall === 'guns' ? Math.min(4, slotsOf(stall) + 1) : slotsOf(stall));
  for (let k = 0; out.length < n && k < 16; k++) {
    const w = freshFor(stall, [...out, ...have], d, book);
    if (!w) break;
    out.push(w);
  }
  // when nothing new is left to offer, the old ones stay
  for (const w of have) if (out.length < n && !out.includes(w)) out.push(w);
  return out;
}

/** what a reroll costs: 12, then x1.6 each time this restock */
export function rerollCost(ctx: Ctx, n: number) {
  return Math.round(12 * Math.pow(1.6, n) * scaleOf(ctx));
}

/** may the black market set up this restock: open by patronage, likelier at night */
export function blackMarketRoll(wave: number) {
  return Patron.isOpen('black') && rnd.chance(isNightMarket(wave) ? 0.6 : 0.3);
}

// ================================================================== selling back
/** what Ozymandias pays for what you carry: your pockets' consumables and the gear you wear */
export function sellables(d: BazaarDeps): Ware[] {
  const out: Ware[] = [];
  const scale = scaleOf(d.ctx);
  const inv = d.items;
  if (inv) {
    inv.slots.forEach((sl, i) => {
      if (!sl) return;
      const it = ITEMS[sl.id];
      const price = Math.max(1, Math.round(it.price * scale * 0.4));
      out.push({
        id: sl.id, name: it.name, desc: it.desc, short: 'sell one', price, model: it.model, sell: true,
        buy: () => {
          const s = inv.slots[i];
          if (!s || s.id !== sl.id || s.count <= 0) return false;
          s.count--;
          if (s.count <= 0) inv.slots[i] = null;
          return true;
        },
      });
    });
  }
  const eq = d.equipment;
  if (eq) {
    for (const g of eq.list()) {
      const def = GEAR[g];
      const price = Math.max(1, Math.round(def.price * scale * 0.45));
      out.push({
        id: 'gear_' + g, name: def.name, desc: `${SLOT_INFO[def.slot].name} gear. ${def.desc}`, short: 'sell it', price, model: 'gear_' + g, sell: true,
        buy: () => eq.unequip(def.slot) === g,
      });
    }
  }
  return out;
}

/** the gun plans name a gun: what the rack hangs (null: not a gun) */
export function planGun(w: Ware): 'shotgun' | 'tommy' | null {
  const m = /^gun:(shotgun|tommy)$/.exec(w.display ?? '');
  return m ? (m[1] as 'shotgun' | 'tommy') : null;
}
export { GUNS };
