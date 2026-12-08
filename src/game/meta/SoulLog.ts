// THE SOUL LOG: what Thoth writes into the hunter's soul books (scenes/thoth/SoulBook). Kept in the
// save as `souls` (additive: an old save starts an empty log). Every finished ride is written down
// (how far, how many, how rich, what laid him out) with the cards he drew, the guns he carried, the
// gear he wore and the pocket items he used; lifetime tallies grow from those. During a ride the
// live tally (gear worn, items used) is kept here so a cave trip (a new RunScene) does not lose it.
import type { EventBus } from '../Ctx';
import { loadSave, writeSave } from './Save';

export interface RideRecord {
  /** Date.now() at the end */
  at: number;
  wave: number;
  day: number;
  kills: number;
  gold: number;
  bounty: number;
  rank: number;
  /** seconds ridden */
  time: number;
  won: boolean;
  /** what laid him out (name, art key 'soul:foe:<id>' / 'soul:entry:boss:<id>'), null: a win or the storm */
  killer: string | null;
  killerKey: string | null;
}

export interface SoulSave {
  v: 1;
  /** newest first, at most KEEP */
  rides: RideRecord[];
  /** lifetime: cards drawn (upgrade id → levels taken), guns carried (gun id → rides), gear worn and items used */
  cards: Record<string, number>;
  guns: Record<string, number>;
  gear: Record<string, number>;
  items: Record<string, number>;
  /** what killed him (art key → { name, n }) */
  killers: Record<string, { name: string; n: number }>;
  best: { kills: number; gold: number; time: number; rank: number };
}

const KEEP = 24;

function fresh(): SoulSave {
  return { v: 1, rides: [], cards: {}, guns: {}, gear: {}, items: {}, killers: {}, best: { kills: 0, gold: 0, time: 0, rank: 0 } };
}

function log(): SoulSave {
  const s = loadSave() as unknown as { souls?: SoulSave };
  if (!s.souls || s.souls.v !== 1) s.souls = fresh();
  const l = s.souls;
  l.rides ??= [];
  l.cards ??= {};
  l.guns ??= {};
  l.gear ??= {};
  l.items ??= {};
  l.killers ??= {};
  l.best ??= { kills: 0, gold: 0, time: 0, rank: 0 };
  return l;
}

/** this ride's running tally (survives a trip down into the cave and back: module state, not the scene's) */
interface RideTally {
  gear: Set<string>;
  items: Record<string, number>;
}
let ride: RideTally = { gear: new Set(), items: {} };

const bump = (r: Record<string, number>, k: string, n = 1) => (r[k] = (r[k] ?? 0) + n);

export const SoulLog = {
  get(): Readonly<SoulSave> {
    return log();
  },

  /** the live tally of this ride (gear worn so far, items used) */
  ride(): { gear: string[]; items: Record<string, number> } {
    return { gear: [...ride.gear], items: { ...ride.items } };
  },

  /** a ride starts (fresh: a new hunt; a carried leg keeps the tally) and its events are tallied; returns an unsubscribe */
  listen(events: EventBus, fresh: boolean, worn: string[] = []) {
    if (fresh) ride = { gear: new Set(), items: {} };
    for (const g of worn) ride.gear.add(g);
    const offs = [
      events.on('gearChanged', (_slot: string, id: string | null) => {
        if (id) ride.gear.add(id);
      }),
      events.on('itemUsed', (id: string) => {
        if (id) bump(ride.items, id);
      }),
    ];
    return () => offs.forEach((o) => o());
  },

  /** the ride is over: write it into the book */
  endRide(r: RideRecord, o: { cards: string[]; guns: string[]; gear: string[] }) {
    const l = log();
    l.rides.unshift(r);
    if (l.rides.length > KEEP) l.rides.length = KEEP;
    for (const c of o.cards) bump(l.cards, c);
    for (const g of new Set(o.guns)) bump(l.guns, g);
    for (const g of new Set([...o.gear, ...ride.gear])) bump(l.gear, g);
    for (const [k, n] of Object.entries(ride.items)) bump(l.items, k, n);
    if (r.killerKey && r.killer) {
      const k = (l.killers[r.killerKey] ??= { name: r.killer, n: 0 });
      k.n++;
    }
    l.best.kills = Math.max(l.best.kills, r.kills);
    l.best.gold = Math.max(l.best.gold, r.gold);
    l.best.time = Math.max(l.best.time, r.time);
    l.best.rank = Math.max(l.best.rank, r.rank);
    ride = { gear: new Set(), items: {} };
    writeSave();
  },
};
