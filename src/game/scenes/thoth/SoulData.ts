// What the soul books show: gathered from the save (meta/Save, meta/SoulLog, meta/ToadMemory, the Codex)
// and, mid-ride, from the ride itself (a LiveRide handed over by the run). Every entry carries the
// key of its inked illustration (ui/ItemArt) and, for creatures, the model to raise above the book.
import { loadSave } from '../../meta/Save';
import { SoulLog, type RideRecord } from '../../meta/SoulLog';
import { toadMemory } from '../../meta/ToadMemory';
import { Codex } from '../../meta/Codex';
import { ENEMIES } from '../../enemies/EnemyDefs';
import { GEAR, type GearId } from '../../player/Equipment';
import { ITEMS, type ItemId } from '../../player/Items';
import { GUNS, type GunId } from '../../meta/Blueprints';
import { UPGRADE_BY_ID, parsePick, RARITY, type Rarity } from '../../run/Upgrades';
import { CORE_INFO, type CoreStat } from '../../combat/Stats';
import { skillFamily } from '../../ui/SkillArt';
import { dayOf } from '../../run/Days';

/** a ride in progress, as the run hands it over */
export interface LiveRide {
  wave: number;
  kills: number;
  gold: number;
  bounty: number;
  rank: number;
  time: number;
  deaths: number;
  /** enemy id → kills this ride */
  foes: Record<string, number>;
  /** boss names brought down this ride */
  bosses: string[];
  /** upgrade history ("id" or "id@steps") */
  cards: string[];
  guns: string[];
  gear: string[];
  core: Record<CoreStat, number>;
}

/** one thing on a page: its picture, its name, its numbers */
export interface Tally {
  /** ui/ItemArt key */
  art: string;
  name: string;
  /** this ride (or the only number) */
  n: number;
  /** all rides */
  all: number;
  /** the model raised above the book when clicked ('foe:<id>' / 'entry:<codex key>') */
  inspect?: string;
  boss?: boolean;
}

export interface CardTally {
  id: string;
  name: string;
  fam: string;
  rarity: Rarity;
  color: string;
  n: number;
  all: number;
}

export interface SoulData {
  live: boolean;
  ride: { wave: number; day: number; kills: number; gold: number; bounty: number; rank: number; time: number; won?: boolean; killer?: string | null; killerArt?: string | null } | null;
  core: { id: CoreStat; short: string; color: string; v: number }[] | null;
  foes: Tally[];
  guns: Tally[];
  gear: Tally[];
  items: Tally[];
  cards: CardTally[];
  records: { bestWave: number; bestDay: number; kills: number; gold: number; time: number; rank: number };
  life: { runs: number; kills: number; bank: number; codex: number };
  rides: RideRecord[];
  deaths: { duat: number; nursed: number; killers: Tally[] };
}

const foeName = (id: string) => ENEMIES[id]?.name ?? id;
const byId = new Map<string, string>();
/** an enemy id from its name (old saves keep killers by name) */
function foeByName(name: string): string | null {
  if (!byId.size) for (const d of Object.values(ENEMIES)) byId.set(d.name, d.id);
  return byId.get(name) ?? null;
}

/** the art and model of a killer, by name */
export function killerArt(name: string, boss: boolean): { art: string; inspect: string } | null {
  const bid = boss || !foeByName(name) ? Codex.bossId(name) : null;
  if (bid && Codex.entry('boss:' + bid)) return { art: 'soul:entry:boss:' + bid, inspect: 'entry:boss:' + bid };
  const fid = foeByName(name);
  return fid ? { art: 'soul:foe:' + fid, inspect: 'foe:' + fid } : null;
}

export function soulData(live: LiveRide | null): SoulData {
  const sv = loadSave();
  const log = SoulLog.get();
  const ride = SoulLog.ride();
  // ---- creatures: this ride's kills over the saved ones (the saved ones bank when the ride ends)
  const foes: Tally[] = [];
  const ids = new Set([...Object.keys(sv.codex ?? {}), ...Object.keys(live?.foes ?? {})]);
  for (const id of ids) {
    if (!ENEMIES[id]) continue;
    const n = live?.foes[id] ?? 0;
    const all = (sv.codex[id] ?? 0) + n;
    if (all <= 0) continue;
    foes.push({ art: 'soul:foe:' + id, name: foeName(id), n: live ? n : all, all, inspect: 'foe:' + id });
  }
  // bosses brought down (all rides: the Codex claims; this ride: the run's list)
  const boss = Codex.sections().find((s) => s.cat === 'boss');
  for (const e of boss?.entries ?? []) {
    const all = Codex.claims(e.key);
    const n = live ? live.bosses.filter((b) => Codex.bossId(b) === e.id).length : all;
    if (all + n <= 0) continue;
    foes.push({ art: 'soul:entry:' + e.key, name: e.name, n, all: Math.max(all, n), inspect: 'entry:' + e.key, boss: true });
  }
  foes.sort((a, b) => (live ? b.n - a.n : 0) || +!!b.boss - +!!a.boss || b.all - a.all);
  // ---- guns, gear, pocket items
  const guns: Tally[] = [];
  const gset = new Set([...(live?.guns ?? []), ...Object.keys(log.guns)]);
  if (!gset.size) gset.add('revolver');
  for (const g of gset) {
    const def = GUNS[g as GunId];
    if (!def) continue;
    const n = live?.guns.includes(g) ? 1 : 0;
    guns.push({ art: 'gun:' + g, name: def.name, n, all: (log.guns[g] ?? 0) + n });
  }
  guns.sort((a, b) => b.n - a.n || b.all - a.all);
  const gear: Tally[] = [];
  const gearNow = new Set([...(live?.gear ?? []), ...(live ? ride.gear : [])]);
  for (const g of new Set([...gearNow, ...Object.keys(log.gear)])) {
    const def = GEAR[g as GearId];
    if (!def) continue;
    const n = gearNow.has(g) ? 1 : 0;
    gear.push({ art: 'gear:' + g, name: def.name, n, all: (log.gear[g] ?? 0) + n });
  }
  gear.sort((a, b) => b.n - a.n || b.all - a.all);
  const items: Tally[] = [];
  const iNow = live ? ride.items : {};
  for (const k of new Set([...Object.keys(iNow), ...Object.keys(log.items)])) {
    const def = ITEMS[k as ItemId];
    if (!def) continue;
    const n = iNow[k] ?? 0;
    items.push({ art: 'item:' + k, name: def.name, n, all: (log.items[k] ?? 0) + n });
  }
  items.sort((a, b) => b.n - a.n || b.all - a.all);
  // ---- tarot cards drawn
  const lv: Record<string, number> = {};
  for (const h of live?.cards ?? []) {
    const id = parsePick(h).id;
    lv[id] = (lv[id] ?? 0) + 1;
  }
  const cards: CardTally[] = [];
  for (const id of new Set([...Object.keys(lv), ...Object.keys(log.cards)])) {
    const d = UPGRADE_BY_ID[id];
    if (!d) continue;
    const n = lv[id] ?? 0;
    cards.push({ id, name: d.name, fam: skillFamily(d), rarity: d.rarity, color: RARITY[d.rarity].color, n, all: (log.cards[id] ?? 0) + n });
  }
  cards.sort((a, b) => (live ? b.n - a.n : 0) || b.all - a.all || RARITY[b.rarity].rank - RARITY[a.rarity].rank);
  // ---- what laid him out: the soul log by art key, older deaths by name (Mama Toad remembers those)
  const toad = toadMemory.get();
  const killers = new Map<string, Tally>();
  for (const [key, k] of Object.entries(log.killers)) killers.set(key, { art: key, name: k.name, n: k.n, all: k.n, inspect: key.replace(/^soul:/, '') });
  for (const [name, n] of Object.entries(toad.killers ?? {})) {
    const a = killerArt(name, (toad.bosses ?? []).includes(name));
    if (!a) continue;
    const t = killers.get(a.art);
    if (t) t.n = t.all = Math.max(t.n, n);
    else killers.set(a.art, { art: a.art, name, n, all: n, inspect: a.inspect });
  }
  const last = log.rides[0] ?? null;
  const core = live ? (Object.keys(CORE_INFO) as CoreStat[]).map((id) => ({ id, short: CORE_INFO[id].short, color: CORE_INFO[id].color, v: live.core[id] ?? 0 })) : null;
  return {
    live: !!live,
    ride: live
      ? { wave: live.wave, day: dayOf(live.wave), kills: live.kills, gold: live.gold, bounty: live.bounty, rank: live.rank, time: live.time }
      : last
        ? { wave: last.wave, day: last.day, kills: last.kills, gold: last.gold, bounty: last.bounty, rank: last.rank, time: last.time, won: last.won, killer: last.killer, killerArt: last.killerKey }
        : null,
    core,
    foes: foes.slice(0, 36),
    guns,
    gear: gear.slice(0, 9),
    items: items.slice(0, 6),
    cards: cards.slice(0, 12),
    records: {
      bestWave: Math.max(sv.bestWave ?? 0, live?.wave ?? 0),
      bestDay: Math.max(sv.bestDay ?? 0, live ? dayOf(live.wave) : 0),
      kills: Math.max(log.best.kills, live?.kills ?? 0),
      gold: Math.max(log.best.gold, live?.gold ?? 0),
      time: Math.max(log.best.time, live?.time ?? 0),
      rank: Math.max(log.best.rank, sv.prog?.bestRank ?? 0, live?.rank ?? 0),
    },
    life: { runs: sv.runs ?? 0, kills: (sv.kills ?? 0) + (live?.kills ?? 0), bank: sv.bank ?? 0, codex: Codex.points() },
    rides: log.rides.slice(0, 8),
    deaths: { duat: sv.prog?.deaths ?? 0, nursed: toad.nursed ?? 0, killers: [...killers.values()].sort((a, b) => b.n - a.n).slice(0, 9) },
  };
}
