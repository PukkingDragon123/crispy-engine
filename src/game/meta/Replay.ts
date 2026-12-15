// REPLAY META (saved): the Heat ladder, the daily hunt, and what the omen deck and the synergies have
// shown this hunter. The run side lives in run/Replay.ts (it applies all of it to a ride).
//
// HEAT (ascension): ten tiers, opened one at a time by WINS. A win is a ride that brings down the day-5
// avatar (wave 25, the hunt's first great bounty) or clears the whole storm: it opens the tier above the
// one it was won at. Each tier adds one rule on top of the ones below and raises the rewards (gold and
// souls a little more each tier, a bigger cut banked at the end). Picked on the menu's fork in the trail
// (scenes/menu/StageFork: the HEAT board, a click turns it up).
//
// THE DAILY HUNT: one seed per calendar date (the same dunes for every hunter that day), a fixed omen and
// Heat II, no omen pick. The best score per date is kept here, with the all-time best.
import { loadSave, writeSave } from './Save';

export interface ReplaySave {
  /** the Heat picked for the next ride (0 = none) */
  heat: number;
  /** the highest Heat opened (0 until the first win) */
  heatMax: number;
  /** wins at any Heat */
  wins: number;
  /** omen ids ever taken */
  omens: string[];
  /** synergy ids ever lit */
  syn: string[];
  /** the daily hunt: today's date key, its best score and tries; the best of all days */
  daily: { date: string; best: number; tries: number; ever: number };
}

export interface HeatDef {
  /** 1..10 */
  n: number;
  /** a song for the rule */
  name: string;
  /** the rule, a few words */
  rule: string;
}

/** the ten tiers; each adds its rule to all the ones below (run/Replay applies them) */
export const HEAT: HeatDef[] = [
  { n: 1, name: 'Paint It Black', rule: 'foes +15% health' },
  { n: 2, name: 'Highway Star', rule: 'foes 8% faster' },
  { n: 3, name: 'Enter Sandman', rule: 'more alphas' },
  { n: 4, name: 'Gimme Shelter', rule: 'shorter breaks' },
  { n: 5, name: 'Hells Bells', rule: 'foes hit 15% harder' },
  { n: 6, name: 'Money', rule: 'prices +15%' },
  { n: 7, name: 'Master of Puppets', rule: 'bigger hordes' },
  { n: 8, name: 'Fade to Black', rule: 'no healing in breaks' },
  { n: 9, name: 'For Whom the Bell Tolls', rule: 'an alpha every wave' },
  { n: 10, name: 'Ride the Lightning', rule: 'bosses +35% health' },
];
export const HEAT_MAX = HEAT.length;
/** the wave whose clearing counts as a win (the day-5 avatar) */
export const WIN_WAVE = 25;

/** gold and souls per tier, and the banked cut per tier */
export const HEAT_REWARD = { gain: 0.08, bank: 0.12 };

export const ROMAN = ['0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI'];

function rs(): ReplaySave {
  const s = loadSave();
  const r = (s.replay ??= {} as ReplaySave) as Partial<ReplaySave>;
  const n = (v: unknown, max = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  r.heatMax = n(r.heatMax, HEAT_MAX);
  r.heat = Math.min(n(r.heat, HEAT_MAX), r.heatMax);
  r.wins = n(r.wins);
  if (!Array.isArray(r.omens)) r.omens = [];
  if (!Array.isArray(r.syn)) r.syn = [];
  if (!r.daily || typeof r.daily !== 'object') r.daily = { date: '', best: 0, tries: 0, ever: 0 };
  r.daily.best = n(r.daily.best);
  r.daily.tries = n(r.daily.tries);
  r.daily.ever = n(r.daily.ever);
  if (typeof r.daily.date !== 'string') r.daily.date = '';
  return r as ReplaySave;
}

function debugHeat(): number | null {
  try {
    const q = new URLSearchParams(location.search).get('heat');
    return q === null ? null : Math.max(0, Math.min(HEAT_MAX, Math.floor(+q || 0)));
  } catch {
    return null;
  }
}

export const Heat = {
  /** the Heat the next ride uses (?heat=N overrides it for testing) */
  chosen() {
    return debugHeat() ?? rs().heat;
  },
  max() {
    return debugHeat() !== null ? HEAT_MAX : rs().heatMax;
  },
  set(n: number) {
    const r = rs();
    r.heat = Math.max(0, Math.min(r.heatMax, Math.floor(n)));
    writeSave();
    return r.heat;
  },
  /** the board's click: one tier up, round to none after the highest opened */
  cycle() {
    const r = rs();
    return Heat.set(r.heat >= r.heatMax ? 0 : r.heat + 1);
  },
  def(n: number) {
    return HEAT[n - 1] ?? null;
  },
  /** a ride won at Heat `at`: opens the tier above (returns it, or 0 when nothing new opened) */
  win(at: number) {
    const r = rs();
    r.wins++;
    const next = Math.min(HEAT_MAX, Math.max(0, at) + 1);
    const opened = next > r.heatMax ? next : 0;
    if (opened) r.heatMax = next;
    writeSave();
    return opened;
  },
  wins() {
    return rs().wins;
  },
  /** gold / souls multiplier and the banked cut multiplier at a tier */
  reward(n: number) {
    return { gain: 1 + HEAT_REWARD.gain * n, bank: 1 + HEAT_REWARD.bank * n };
  },
};

// ------------------------------------------------------------------ the daily hunt
/** the local calendar date, YYYY-MM-DD */
export function dateKey(d = new Date()) {
  const p = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** a small stable hash of a string (FNV-1a) */
export function hashStr(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
/** a seeded generator for the daily's fixed picks */
export function seeded(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the daily rides at this Heat for everyone */
export const DAILY_HEAT = 2;
let armed = false;

export const Daily = {
  /** today's hunt: the date, the world seed and a seeded generator for its fixed picks */
  today(d = new Date()) {
    const key = dateKey(d);
    const h = hashStr('dustUP daily ' + key);
    return { key, seed: h % 100000, rng: seeded(h) };
  },
  /** the menu's DAILY board: the next ride is today's hunt */
  arm() {
    armed = true;
  },
  /** taken once by the ride that starts */
  take() {
    const a = armed;
    armed = false;
    return a;
  },
  /** today's best (0 if not ridden today) */
  best() {
    const r = rs();
    return r.daily.date === dateKey() ? r.daily.best : 0;
  },
  ever() {
    return rs().daily.ever;
  },
  /** a daily ride is over: keep the score; true on a new best for the day */
  record(score: number, key = dateKey()) {
    const r = rs();
    if (r.daily.date !== key) r.daily = { date: key, best: 0, tries: 0, ever: r.daily.ever };
    r.daily.tries++;
    const best = score > r.daily.best;
    if (best) r.daily.best = Math.round(score);
    r.daily.ever = Math.max(r.daily.ever, Math.round(score));
    writeSave();
    return best;
  },
};

/** a ride's score (the daily's leaderboard number): souls banked, waves survived, kills */
export function rideScore(r: { totalBounty: number; wave: number; kills: number }) {
  return Math.round(r.totalBounty + Math.max(0, r.wave - 1) * 60 + r.kills * 2);
}

/** remember an omen taken / a synergy lit (for Thoth's books and "new" flags) */
export const Seen = {
  omen(id: string) {
    const r = rs();
    if (!r.omens.includes(id)) {
      r.omens.push(id);
      writeSave();
      return true;
    }
    return false;
  },
  synergy(id: string) {
    const r = rs();
    if (!r.syn.includes(id)) {
      r.syn.push(id);
      writeSave();
      return true;
    }
    return false;
  },
  synergies() {
    return rs().syn.slice();
  },
  omens() {
    return rs().omens.slice();
  },
};
