// Persistent progress (localStorage): the bank (a cut of every run's haul),
// cosmetics and gun parts you've bought, your chosen look/loadout, codex
// kill counts and records.
export interface GunLoadout {
  barrel: 'standard' | 'long' | 'snub' | 'serket';
  cylinder: 'standard' | 'venom' | 'gold' | 'bone';
  grip: 'wood' | 'bone' | 'ivory' | 'scarab';
  sight: 'none' | 'iron' | 'scope';
}

export interface SaveData {
  v: 1;
  bank: number;
  runs: number;
  bestWave: number;
  /** the furthest day reached (run/Days.ts: WAVES_PER_DAY waves a day); absent on old saves */
  bestDay?: number;
  kills: number;
  unlocked: string[]; // 'hat:duck', 'outfit:poncho', 'board:cyber', 'gun:barrel:long' ...
  look: { hat: string; outfit: string; board: string };
  gun: GunLoadout;
  codex: Record<string, number>;
  /** the Codex book: discovery flags per entry (`cat:id` → bits, see meta/Codex.ts) */
  book: { f: Record<string, number> };
  /** permanently learned blueprints (ids from meta/Blueprints.ts) */
  blueprints: string[];
  /** the gun rack: the long gun carried beside the revolver and each gun's fitted attachments */
  arsenal: ArsenalLoadout;
  /** the treasure-hunt collection: relic ids dug up so far (any region) */
  relics: string[];
  seenIntro: boolean;
  /** Serket's domain (the forced tutorial) is finished: the menu flow from now on, and Thoth may appear (run/NewGame.ts) */
  tutorialDone?: boolean;
  /** the stage and hero picked for the next ride (absent = desert / Sundown) */
  stage?: import('./Stage').StageId;
  hero?: import('./Stage').HeroId;
  /** the slow-reveal progression (meta/Unlocks.ts): Anubis' tally, unlocks granted, news, lessons; absent on old saves */
  prog?: ProgSave;
  /** what Mama Toad remembers of him (meta/ToadMemory.ts); absent until she first nurses him */
  toad?: import('./ToadMemory').ToadSave;
  /** the soul books in Thoth's Hall (meta/SoulLog.ts): rides written down, lifetime tallies; absent until the first ride ends */
  souls?: import('./SoulLog').SoulSave;
  /** the bazaar inside Gobi's shell (run/BazaarStock.ts): patronage that opens stalls; absent until the first visit */
  bazaar?: import('../run/BazaarStock').BazaarSave;
  /** omens seen, synergies lit, the Heat ladder and the daily hunt (meta/Replay.ts); absent until first used */
  replay?: import('./Replay').ReplaySave;
  /** first-use help: how many visits each screen's key strip or help line has been shown on (meta Hints) */
  hints?: Record<string, number>;
}

/** meta/Unlocks.ts state (additive: an old save gets one on first use, its past milestones granted quietly) */
export interface ProgSave {
  /** Anubis' tally: deaths that reached the Duat */
  deaths: number;
  /** unlock ids granted (meta/Unlocks UNLOCKS) */
  got: string[];
  /** unlock ids not yet shown on the reveal card */
  reveal: string[];
  /** unlock ids Ozymandias has not mentioned yet ("new stock, fresh from the dead!") */
  news: string[];
  /** shop unlocks already put on a shelf once (a fresh one is guaranteed a spot) */
  shelved: string[];
  /** best bounty rank reached in any run */
  bestRank: number;
  /** Serket's lessons already given (run/Tutorial lesson ids) */
  lessons: string[];
}

export type LongGunId = 'shotgun' | 'tommy';
export interface ArsenalLoadout {
  /** the second gun on the sling (null until a gun blueprint is found) */
  secondary: LongGunId | null;
  /** fitted attachment ids per gun (one per slot), e.g. { shotgun: ['sg_choke'], tommy: ['tm_cutts', 'tm_drum100'] } */
  attach: Record<string, string[]>;
}

const KEY = 'dustup-save-v1';

export const PRICES: Record<string, number> = {
  'hat:stetson': 0, 'hat:bandit': 120, 'hat:sombrero': 180, 'hat:tophat': 220, 'hat:nemes': 320, 'hat:duck': 400, 'hat:wig': 99999,
  'outfit:punk': 0, 'outfit:duster': 0, 'outfit:vest': 140, 'outfit:poncho': 200, 'outfit:sheriff': 260, 'outfit:pharaoh': 380,
  'board:driftwood': 0, 'board:cactus': 160, 'board:bone': 220, 'board:scarab_gold': 360, 'board:cyber': 450, 'board:serket': 520,
  'gun:barrel:standard': 0, 'gun:barrel:long': 150, 'gun:barrel:snub': 110, 'gun:barrel:serket': 300,
  'gun:cylinder:standard': 0, 'gun:cylinder:venom': 180, 'gun:cylinder:gold': 240, 'gun:cylinder:bone': 140,
  'gun:grip:wood': 0, 'gun:grip:bone': 90, 'gun:grip:ivory': 160, 'gun:grip:scarab': 220,
  'gun:sight:none': 0, 'gun:sight:iron': 80, 'gun:sight:scope': 200,
};

export const HATS = ['stetson', 'bandit', 'sombrero', 'tophat', 'nemes', 'duck', 'wig'];
export const OUTFITS = ['punk', 'duster', 'vest', 'poncho', 'sheriff', 'pharaoh'];
export const BOARDS = ['driftwood', 'cactus', 'bone', 'scarab_gold', 'cyber', 'serket'];
export const GUN_PARTS: { [K in keyof GunLoadout]: GunLoadout[K][] } = {
  barrel: ['standard', 'long', 'snub', 'serket'],
  cylinder: ['standard', 'venom', 'gold', 'bone'],
  grip: ['wood', 'bone', 'ivory', 'scarab'],
  sight: ['none', 'iron', 'scope'],
};

/** what each gun part does in a run (small, flavorful bonuses) */
export const GUN_PERKS: Record<string, string> = {
  'barrel:standard': 'Reliable. Boring. Loyal.',
  'barrel:long': '+15% damage, +range, -8% fire rate',
  'barrel:snub': '+15% fire rate, -10% damage',
  'barrel:serket': '+10% damage, shots build poison faster',
  'cylinder:standard': 'Six honest chambers.',
  'cylinder:venom': 'First round of each cylinder is a venom round',
  'cylinder:gold': '+1 chamber, gold glints',
  'cylinder:bone': '+10% reload speed',
  'grip:wood': 'Warm walnut. Feels like home.',
  'grip:bone': '+5% crit chance',
  'grip:ivory': '+10% crit damage',
  'grip:scarab': '+8% gold from kills',
  'sight:none': 'Point and pray.',
  'sight:iron': '+aim assist',
  'sight:scope': 'Zoomed aim: +25% headshot damage',
};

function fresh(): SaveData {
  return {
    v: 1,
    bank: 0,
    runs: 0,
    bestWave: 0,
    kills: 0,
    unlocked: Object.keys(PRICES).filter((k) => PRICES[k] === 0),
    look: { hat: 'stetson', outfit: 'punk', board: 'driftwood' },
    gun: { barrel: 'standard', cylinder: 'standard', grip: 'wood', sight: 'none' },
    codex: {},
    book: { f: {} },
    blueprints: [],
    arsenal: { secondary: null, attach: {} },
    relics: [],
    seenIntro: false,
  };
}

let cache: SaveData | null = null;

export function loadSave(): SaveData {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const d = JSON.parse(raw) as SaveData;
      if (d && d.v === 1) {
        cache = { ...fresh(), ...d };
        if (!cache.book?.f) cache.book = { f: {} };
        if (!Array.isArray(cache.blueprints)) cache.blueprints = [];
        if (!cache.arsenal?.attach) cache.arsenal = { secondary: cache.arsenal?.secondary ?? null, attach: {} };
        if (!Array.isArray(cache.relics)) cache.relics = [];
        // (cache.prog stays absent on an old save: meta/Unlocks builds it on first use)
        // the punk biker jacket is Sundown's new signature look: hand it to old saves once
        if (!cache.unlocked.includes('outfit:punk')) {
          cache.unlocked.push('outfit:punk');
          if (cache.look.outfit === 'duster') cache.look.outfit = 'punk';
        }
        return cache;
      }
    }
  } catch {
    /* storage blocked: play without saving */
  }
  cache = fresh();
  return cache;
}

export function writeSave(d = loadSave()) {
  cache = d;
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* ignore */
  }
}

/**
 * FIRST-USE HELP: key strips and help lines show in full on a screen's first few visits only; after
 * that a screen keeps a tiny row of keycaps (the words come back on hover or focus). Each screen
 * counts its own visits (`seen` once per visit).
 */
export const Hints = {
  /** still new: this help was shown on fewer than `n` visits */
  fresh(id: string, n = 3) {
    return (loadSave().hints?.[id] ?? 0) < n;
  },
  /** one more visit with this help on screen */
  seen(id: string) {
    const d = loadSave();
    const h = (d.hints ??= {});
    h[id] = (h[id] ?? 0) + 1;
    writeSave(d);
  },
  /** count the visit and say whether the full help still shows on it */
  visit(id: string, n = 3) {
    const f = Hints.fresh(id, n);
    Hints.seen(id);
    return f;
  },
};

export function owns(key: string) {
  return loadSave().unlocked.includes(key);
}

export function buy(key: string): boolean {
  const d = loadSave();
  const p = PRICES[key] ?? 999999;
  if (d.unlocked.includes(key)) return true;
  if (d.bank < p) return false;
  d.bank -= p;
  d.unlocked.push(key);
  writeSave(d);
  return true;
}

/** bank a cut of the run and record stats; returns the amount banked */
export function awardRun(r: { wave: number; kills: number; totalGold: number; totalBounty: number }, codex: Record<string, number>, mul = 1) {
  const d = loadSave();
  // mul: the Heat's bigger cut (run/Replay bankMul)
  const cut = Math.round((r.totalGold * 0.35 + r.totalBounty * 0.06 + r.wave * 4) * mul);
  d.bank += cut;
  d.runs++;
  d.kills += r.kills;
  d.bestWave = Math.max(d.bestWave, r.wave);
  d.bestDay = Math.max(d.bestDay ?? 0, Math.floor((Math.max(1, r.wave) - 1) / 5) + 1);
  for (const [k, v] of Object.entries(codex)) d.codex[k] = (d.codex[k] ?? 0) + v;
  writeSave(d);
  return cut;
}

/** stat modifiers granted by the equipped gun parts */
export function gunMods(g: GunLoadout): { stat: string; type: 'flat' | 'pct'; value: number; source: string }[] {
  const out: { stat: string; type: 'flat' | 'pct'; value: number; source: string }[] = [];
  const add = (stat: string, type: 'flat' | 'pct', value: number) => out.push({ stat, type, value, source: 'gun' });
  if (g.barrel === 'long') add('gunDmg', 'pct', 0.15), add('fireRate', 'pct', -0.08);
  if (g.barrel === 'snub') add('fireRate', 'pct', 0.15), add('gunDmg', 'pct', -0.1);
  if (g.barrel === 'serket') add('gunDmg', 'pct', 0.1), add('poisonStacks', 'flat', 1);
  if (g.cylinder === 'venom') add('poisonStacks', 'flat', 1);
  if (g.cylinder === 'gold') add('ammo', 'flat', 1);
  if (g.cylinder === 'bone') add('reloadSpeed', 'pct', 0.1);
  if (g.grip === 'bone') add('critChance', 'flat', 0.05);
  if (g.grip === 'ivory') add('critDmg', 'flat', 0.1);
  if (g.grip === 'scarab') add('goldGain', 'pct', 0.08);
  if (g.sight === 'iron') add('spread', 'pct', -0.15);
  if (g.sight === 'scope') add('critDmg', 'flat', 0.1);
  return out;
}
