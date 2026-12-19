// THE REPLAY LAYER of a ride: everything that makes one ride unlike the last, applied to the run.
//   OMENS      at the start of a fresh ride the Book of Thoth deals three omens and The Fool on the rank-up
//              stage (run/Omens); the pick holds for the whole ride
//   HEAT       the tier picked on the menu fork adds its rules and raises the rewards (meta/Replay HEAT)
//   ROUTES     when a day's last bounty falls the trail forks: the road picked rides the next day (run/Routes)
//   RARE       a day from the second on may bring a rare event (run/RareEvents)
//   SYNERGIES  named combos light up as both halves are owned: a scarab seal on the HUD with its name, a bonus
// The omen and the road ride on the HUD as two small pictures beside the purse (ui/OmenBadge): their
// words show when paused (the Dust Gazette prints them), never as banners.
//   DAILY      the date's seed, a fixed omen at Heat 2, the score kept per date (meta/Replay Daily)
// Run modifiers live in Balance.RUN_MODS, Shop.SHOP_PRICE, BlastRounds.SHELLS and HEAL below; they are
// re-derived from scratch (recompute) whenever an omen, a road or the Heat changes, and set back to
// neutral when the ride ends. Stat parts ride on the stat sheet under 'omen:', 'heat', 'route:', 'syn:'
// and 'rare:' sources (the omen, Heat and synergy ones carry on to the next sub-area with the run).
// Debug: ?omens=1|0 (force / skip the deal), ?omen=<id>, ?heat=N, ?daily=1, ?route=1 (a fork at the
// first break), ?rare=<terrier|scarabs|eclipse|bloodmoon> (on the first new day).
import * as THREE from 'three';
import type { Ctx } from '../Ctx';
import type { Player } from '../player/Player';
import type { CardPicker } from '../ui/CardPicker';
import type { WaveDirector } from './WaveDirector';
import type { Hud } from '../ui/Hud';
import type { Choice } from '../ui/Choice';
import type { UpgradeManager } from './Upgrades';
import type { Enemies, Enemy } from '../enemies/Enemies';
import type { Boss } from '../bosses/Boss';
import type { StatId } from '../combat/Stats';
import { RUN_MODS, resetRunMods, setDay } from './Balance';
import { SHOP_PRICE } from '../ui/Shop';
import { SHELLS } from '../player/BlastRounds';
import { OMENS, omenById, omenOffer, omenOfCard, dealOmens, type OmenDef, type RunPart } from './Omens';
import { litSynergies, type SynHave } from './Synergies';
import { dealRoutes, forkStage, routeById, type RouteDef, type RouteId } from './Routes';
import { RARE_CHANCE, rareById, rollRare, mojoStage, mojoWares, ECLIPSE_SKY, BLOOD_SKY, type RareId } from './RareEvents';
import { CoffeeGum } from './MythRoad';
import { Heat, Daily, Seen, HEAT, DAILY_HEAT, WIN_WAVE, rideScore } from '../meta/Replay';
import { hideoutOpen } from '../meta/HideoutGate';
import { tutorialDone } from './NewGame';
import { dayOf, slotOf, firstWaveOfDay } from './Days';
import { SynergySeals } from '../ui/SynergySeals';
import { OmenBadge } from '../ui/OmenBadge';
import { rnd } from '../../engine/math/rand';

type Mod = [StatId, 'flat' | 'pct', number];
type Tier = 'wood' | 'silver' | 'gold' | 'divine';

/** the heal factor (The Devil); Player.heal is wrapped once per hunter to read it */
export const HEAL = { k: 1 };

/** each Heat tier's rule as a run part (cumulative) */
const HEAT_PARTS: RunPart[] = [
  {},
  { hp: 1.15 },
  { speed: 1.08 },
  { alpha: 0.03 },
  { breakLen: 0.6 },
  { dmg: 1.15 },
  { shop: 1.15 },
  { count: 1.15 },
  { breakRegen: 0 },
  { alphaEvery: true },
  { bossHp: 1.35 },
];

export interface ReplayDeps {
  ctx: Ctx;
  player: Player;
  picker: CardPicker;
  director: WaveDirector;
  hud: Hud;
  hudScene: THREE.Scene;
  choice: Choice;
  upgrades: UpgradeManager;
  enemies: Enemies;
  opts: { area: 'A' | 'B' | 'C'; carry?: unknown; daily?: boolean; newGame?: unknown; startWave?: number };
  chest(x: number, z: number, tier: Tier): void;
  boss(wave: number): Boss;
  /** nothing else owns the screen (no cinematic, choice, cards, shop, ledger, pause or trial) */
  calm(): boolean;
}

interface RideState {
  omen: string | null;
  heat: number;
  /** the daily hunt's date key */
  daily: string | null;
  route: RouteId | null;
  /** the Strange Brew road: the next day brings a rare event */
  strange: boolean;
  rare: RareId | null;
  rareDay: number;
  won: boolean;
  lit: string[];
}
const freshRide = (): RideState => ({ omen: null, heat: 0, daily: null, route: null, strange: false, rare: null, rareDay: 0, won: false, lit: [] });
/** the ride's state outlives one RunScene (sub-area travel builds a new one) */
let RIDE: RideState = freshRide();
let OWNER: Replay | null = null;

const q = () => {
  try {
    return new URLSearchParams(location.search);
  } catch {
    return new URLSearchParams();
  }
};
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export class Replay {
  readonly seals: SynergySeals;
  readonly badge: OmenBadge;
  /** the omen card's developed picture (the badge crops its motif); null when it was not dealt */
  private omenPhoto: HTMLCanvasElement | null = null;
  private off: (() => void)[] = [];
  private begun = false;
  private dealStart: (() => void) | null = null;
  private lastWave = -1;
  private synT = 1;
  private forkT = -1;
  private justiceN = 0;
  private towerTokens = 4;
  private debugRare: RareId | null;
  private debugRoute: boolean;
  // rare event timers and state
  private terrierPending = false;
  private terrierT = -1;
  private scarabT = -1;
  private eclipseOn = false;
  private bloodOn = false;
  private bloodBoss: Boss | null = null;
  /** blood-moon bosses still owed their chest (the defeat can land after the wave has closed) */
  private bloodOwed = new WeakSet<Boss>();
  private skyT = 0;

  constructor(private d: ReplayDeps) {
    OWNER = this;
    const p = q();
    this.debugRare = (rareById(p.get('rare'))?.id ?? null) as RareId | null;
    this.debugRoute = p.get('route') === '1';
    if (!d.opts.carry) {
      RIDE = freshRide();
      if (d.opts.daily) {
        RIDE.daily = Daily.today().key;
        RIDE.heat = DAILY_HEAT;
      } else RIDE.heat = Heat.chosen();
      // the Heat's reward: more gold and souls for every tier
      if (RIDE.heat > 0) {
        const g = Heat.reward(RIDE.heat).gain - 1;
        this.ensure('heat', [['goldGain', 'pct', g], ['bountyGain', 'pct', g]]);
      }
    }
    // The Devil's price: healing reads the ride's heal factor
    const pl = d.player as unknown as { heal(n: number): number; __omenHeal?: boolean };
    if (!pl.__omenHeal) {
      pl.__omenHeal = true;
      const orig = pl.heal.bind(pl);
      pl.heal = (n: number) => orig(n * HEAL.k);
    }
    this.recompute();
    this.seals = new SynergySeals(d.hudScene, d.hud);
    this.badge = new OmenBadge(d.hud, () => ({ omen: RIDE.omen, route: RIDE.route, photo: this.omenPhoto }), d.ctx.engine.input);
    for (const id of RIDE.lit) {
      const s = litSynergies(this.have()).find((x) => x.id === id);
      if (s) this.seals.add(s.id, s.gem, true);
    }
    const ev = d.ctx.events;
    this.off.push(
      ev.on('enemyKilled', (en: Enemy) => this.onKill(en)),
      ev.on('bossDefeated', (bb: Boss, escaped: boolean) => this.onBoss(bb, escaped)),
      ev.on('intermission', (i: { next: number }) => this.onBreak(i.next)),
      ev.on('dayBreak', (day: number) => this.onDay(day)),
      ev.on('runOver', (run: { totalBounty: number; wave: number; kills: number }, won: boolean) => this.onOver(run, won))
    );
    (window as unknown as Record<string, unknown>).__replay = this;
  }

  // ------------------------------------------------------------------ the state, for the HUD and tests
  get omen() {
    return RIDE.omen;
  }
  get heat() {
    return RIDE.heat;
  }
  get daily() {
    return RIDE.daily;
  }
  get route() {
    return RIDE.route;
  }
  get rare() {
    return RIDE.rare;
  }
  get lit() {
    return RIDE.lit.slice();
  }
  /** the banked cut's multiplier at the ride's Heat */
  get bankMul() {
    return Heat.reward(RIDE.heat).bank;
  }

  /** add a stat part once (a carried leg already has it) */
  private ensure(src: string, mods: Mod[]) {
    const st = this.d.player.stats;
    if (!mods.length || st.mods.some((m) => m.source === src)) return;
    st.add(mods.map(([stat, type, value]) => ({ stat, type, value, source: src })));
  }

  /** re-derive every run modifier from the Heat, the omen and the road */
  recompute() {
    resetRunMods();
    const M = RUN_MODS as unknown as Record<string, number | boolean>;
    let shop = 1, heal = 1;
    const part = (p?: RunPart) => {
      if (!p) return;
      for (const [k, v] of Object.entries(p)) {
        if (v === undefined) continue;
        if (k === 'shop') shop *= v as number;
        else if (k === 'heal') heal *= v as number;
        else if (k === 'alpha') M.alpha = (M.alpha as number) + (v as number);
        else if (k === 'alphaEvery') M.alphaEvery = !!M.alphaEvery || !!v;
        else if (typeof M[k] === 'number') M[k] = (M[k] as number) * (v as number);
      }
    };
    for (let n = 1; n <= RIDE.heat; n++) part(HEAT_PARTS[n]);
    part(omenById(RIDE.omen)?.run);
    part(routeById(RIDE.route)?.run);
    SHOP_PRICE.k = shop;
    SHELLS.free = RIDE.omen === 'tower';
    HEAL.k = heal;
  }

  // ------------------------------------------------------------------ the start of the hunt
  /** the ride is about to begin its first wave: deal the omens first (or fix the daily's), then go */
  begin(go: () => void) {
    if (this.begun) return go();
    this.begun = true;
    const d = this.d;
    if (d.opts.carry) return go();
    const p = q();
    if (RIDE.daily) {
      const r = Daily.today().rng;
      this.takeOmen(OMENS[Math.floor(r() * OMENS.length)], true);
      return go();
    }
    const forced = omenById(p.get('omen'));
    if (forced) {
      this.takeOmen(forced, false);
      return go();
    }
    const want = p.get('omens');
    const fresh = !d.opts.newGame && (d.opts.startWave ?? 1) === 1;
    if (!(want === '1' || (want !== '0' && fresh && hideoutOpen() && tutorialDone()))) {
      this.heatCall();
      return go();
    }
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      this.dealStart = null;
      go();
    };
    const hand = dealOmens(Seen.omens());
    d.picker.deal(hand.map(omenOffer), (id) => {
      const o = omenById(omenOfCard(id));
      if (o) this.takeOmen(o, false);
      start();
    });
    this.dealStart = start;
  }

  private takeOmen(o: OmenDef, daily: boolean) {
    const d = this.d;
    RIDE.omen = o.none ? null : o.id;
    this.omenPhoto = o.none ? null : d.picker.photo(o.art);
    if (!o.none) {
      Seen.omen(o.id);
      this.ensure('omen:' + o.id, o.mods ?? []);
      if (o.id === 'wheel') d.upgrades.rerolls += 3;
    }
    this.recompute();
    // (no banner: the omen's card drops onto the HUD under the purse; the ledger keeps the words)
    if (!o.none) d.hud.note(`${o.num}  ${o.name.toUpperCase()}`, '#ffd36b', `${o.up}  ·  ${o.down}`);
    if (daily) d.hud.toast("TODAY'S HUNT", '#ffd36b');
    else this.heatCall(1.2);
  }

  private heatCall(delay = 0) {
    const h = RIDE.heat;
    if (h <= 0) return;
    const def = HEAT[h - 1];
    this.d.hud.note(`HEAT ${h}`, '#ff8a4a', `${def.name}  ·  ${def.rule}`);
    this.d.ctx.engine.tweens.after(delay, () => this.d.hud.toast(`HEAT ${h}`, '#ff8a4a'), true);
  }

  // ------------------------------------------------------------------ omen hooks
  private onKill(en: Enemy) {
    const d = this.d;
    if (RIDE.omen === 'tower' && en.def.ai !== 'swarm') this.towerBlast(en.pos);
    if (RIDE.omen === 'justice' && en.alpha && this.justiceN < 2) {
      this.justiceN++;
      d.chest(en.pos.x, en.pos.z, 'silver');
      this.badge.ping();
      d.hud.toast('JUSTICE', '#ffd36b');
    }
  }

  /** The Tower's price: the dead go up a beat after they drop (hurting whoever stands close) */
  private towerBlast(pos: THREE.Vector3) {
    if (this.towerTokens < 1) return;
    this.towerTokens--;
    const ctx = this.d.ctx;
    const at = { x: pos.x, y: pos.y + 0.4, z: pos.z };
    ctx.fx.sparkle(at, 0xffa040, 5, 0.35);
    ctx.sfx('dynamite_fuse', at, 0.25, 1.5);
    ctx.engine.tweens.after(0.5, () => {
      if (OWNER !== this) return;
      const r = 2.2, dmg = 8 + ctx.run.wave * 0.8;
      ctx.fx.explosion(at, r);
      ctx.sfx('explosion', at, 0.45, 1.05 + Math.random() * 0.2);
      ctx.events.emit('explosion', at, r, dmg, 'omen');
    });
  }

  private onBoss(bb: Boss, escaped: boolean) {
    const d = this.d;
    if (escaped) return;
    if (RIDE.omen === 'judgement') {
      d.chest(bb.pos.x + 2.5, bb.pos.z + 2.5, 'gold');
      this.badge.ping();
      d.hud.toast('JUDGEMENT', '#ffd36b');
      d.ctx.engine.tweens.after(2.4, () => OWNER === this && d.picker.request());
    }
    if (this.bloodOwed.has(bb)) {
      this.bloodOwed.delete(bb);
      d.chest(bb.pos.x - 2.5, bb.pos.z + 2, 'gold');
      d.hud.toast('THE BLOOD MOON SETS', '#ff6a4a');
    }
  }

  // ------------------------------------------------------------------ the day's end: the fork
  private travelWave(n: number) {
    const a = this.d.opts.area;
    return (n === 50 && a === 'A') || (n === 75 && a === 'B') || n >= 100;
  }

  private onBreak(next: number) {
    const n = next - 1;
    this.towerTokens = 4;
    // a win: the day-5 avatar fell
    if (n === WIN_WAVE && !RIDE.won) this.win();
    const dayEnd = n % 5 === 0 && !this.travelWave(n);
    if (dayEnd) this.endRoute();
    if (dayEnd || (this.debugRoute && n >= 1)) {
      this.debugRoute = false;
      this.forkT = 4.5;
    }
    if (this.terrierPending) this.terrierT = 5.5;
  }

  private offerFork() {
    const d = this.d;
    const roads = dealRoutes();
    d.choice
      .stage(forkStage())
      .show(
        'THE FORK',
        roads.map((r) => ({ title: r.title, prop: r.prop, body: r.tag, footer: r.cost, accent: r.accent })),
        true
      )
      .then((i) => OWNER === this && this.takeRoute(i >= 0 ? (roads[i] ?? null) : null));
  }

  private takeRoute(r: RouteDef | null) {
    if (!r) return;
    const d = this.d;
    RIDE.route = r.id;
    if (r.mods) this.ensure('route:' + r.id, r.mods);
    if (r.id === 'shrine') {
      d.player.hp = d.player.maxHp;
      d.ctx.engine.tweens.after(1.2, () => OWNER === this && d.picker.request());
    }
    if (r.id === 'strange') RIDE.strange = true;
    this.recompute();
    d.ctx.sfx('divine_chime', null, 0.5);
    // the road's name shows once as it is taken (its thing drops onto the HUD beside the omen; the ledger keeps the words)
    d.hud.toast(r.title.toUpperCase(), r.accent, `${r.tag}  ·  + ${r.reward}  ·  - ${r.risk}`);
  }

  /** the day the road held is over: its bonuses lift (the nest pays its chest) */
  private endRoute() {
    const d = this.d, r = RIDE.route;
    if (!r) return;
    if (r === 'nest') {
      const p = d.player.pos;
      d.chest(p.x + 3, p.z + 3, 'gold');
      d.hud.toast('THE NEST IS EMPTY', '#ff8a4a', 'A gold chest');
    }
    d.player.stats.removeSource('route:' + r);
    RIDE.route = null;
    this.recompute();
  }

  // ------------------------------------------------------------------ rare events
  private onDay(day: number) {
    if (day < 2) return;
    let def = this.debugRare ? rareById(this.debugRare) : null;
    this.debugRare = null;
    if (!def && RIDE.strange) def = rollRare();
    RIDE.strange = false;
    if (!def && rnd.chance(RARE_CHANCE)) def = rollRare();
    if (!def) return;
    RIDE.rare = def.id;
    RIDE.rareDay = day;
    if (def.id === 'terrier') this.terrierPending = true;
    if (def.id === 'scarabs') this.scarabT = 9;
  }

  private onWave(n: number) {
    this.justiceN = 0;
    if (!RIDE.rare || dayOf(n) !== RIDE.rareDay) {
      if (RIDE.rare && dayOf(n) > RIDE.rareDay) {
        RIDE.rare = null;
        this.terrierPending = false;
      }
      return;
    }
    if (RIDE.rare === 'eclipse' && slotOf(n) === 1) this.startEclipse(n);
    if (RIDE.rare === 'bloodmoon' && slotOf(n) === 3) this.startBlood(n);
  }

  private callout(id: RareId) {
    const def = rareById(id)!;
    this.d.hud.toast(def.name, def.color, def.tag, true);
  }

  private startEclipse(n: number) {
    const d = this.d;
    this.eclipseOn = true;
    this.skyT = 0;
    setDay(dayOf(n), true);
    this.ensure('rare:eclipse', [['bountyGain', 'pct', 0.5]]);
    this.callout('eclipse');
    d.ctx.sfx('quake_rumble', null, 0.6, 0.6);
    d.ctx.shake(0.3);
  }

  private startBlood(n: number) {
    const d = this.d;
    this.bloodOn = true;
    this.skyT = 0;
    this.callout('bloodmoon');
    d.ctx.sfx('boss_roar', null, 0.4, 0.7);
    d.ctx.engine.tweens.after(4, () => {
      if (OWNER !== this || !this.bloodOn || !d.player.alive) return;
      try {
        // an OLD bounty: a past day's boss wave picked at random, not always yesterday's (skips the set-piece waves)
        const last = Math.max(5, firstWaveOfDay(dayOf(n)) - 1);
        const past: number[] = [];
        for (let w = 5; w < last; w += 5) if (![50, 75, 85, 100].includes(w)) past.push(w);
        this.bloodBoss = d.boss(past.length ? past[Math.floor(rnd.next() * past.length)] : last);
        this.bloodOwed.add(this.bloodBoss);
        d.director.hold = () => !!this.bloodBoss?.alive;
      } catch (err) {
        console.warn('[replay] blood moon boss', err);
      }
    });
  }

  private endWaveEvents() {
    const d = this.d;
    if (this.eclipseOn) {
      this.eclipseOn = false;
      d.player.stats.removeSource('rare:eclipse');
    }
    if (this.bloodOn && !this.bloodBoss?.alive) {
      this.bloodOn = false;
      this.bloodBoss = null;
      d.director.hold = undefined;
    }
  }

  private swarm() {
    const d = this.d;
    const n = 6 + Math.floor(rnd.next() * 5);
    for (let i = 0; i < n; i++) {
      const sp = d.director.spawnPoint(8, 18);
      if (sp) d.ctx.engine.tweens.after(i * 0.18, () => OWNER === this && d.enemies.spawn('goldenScarab', sp.x, sp.z, { emerge: 'sand' }));
    }
    this.callout('scarabs');
    d.ctx.sfx('scarab_squish', null, 0.6, 0.8);
  }

  private offerMojo() {
    const d = this.d;
    this.terrierPending = false;
    const wares = mojoWares();
    d.choice
      .stage(mojoStage())
      .show("MOJO'S WARES", wares, true)
      .then((i) => {
        if (OWNER !== this || i < 0) return;
        const w = wares[i], run = d.ctx.run, p = d.player.pos;
        if (w.id === 'bone') {
          if (run.gold < 50) return d.hud.toast('NOT ENOUGH GOLD', '#ff8a6a', 'Mojo keeps the bone');
          run.gold -= 50;
          d.player.stats.add([
            { stat: 'luck', type: 'flat', value: 3, source: 'rare:bone' },
            { stat: 'goldGain', type: 'pct', value: 0.1, source: 'rare:bone' },
          ]);
          d.hud.toast('A LUCKY BONE', '#9dff3a', '+3 luck, gold +10%');
        } else if (w.id === 'gum') {
          if (CoffeeGum.n <= 0) return d.hud.toast('Yip?', '#e0b373', 'No coffee gum in your pockets');
          CoffeeGum.n--;
          d.chest(p.x + 2.5, p.z + 2.5, 'gold');
          d.hud.toast('A FAIR TRADE', '#ffd36b', 'He chews. You get the chest.');
        } else {
          d.player.hp = d.player.maxHp;
          d.hud.toast('GOOD DOG', '#9dff3a', 'Full health');
        }
      });
  }

  // ------------------------------------------------------------------ wins and the end
  private win() {
    RIDE.won = true;
    if (RIDE.daily) return;
    const opened = Heat.win(RIDE.heat);
    if (opened) this.d.hud.toast(`HEAT ${opened} OPENED`, '#ff8a4a', HEAT[opened - 1].name, true);
  }

  private onOver(run: { totalBounty: number; wave: number; kills: number }, won: boolean) {
    if (won && !RIDE.won) this.win();
    if (RIDE.daily) {
      const sc = rideScore(run);
      const best = Daily.record(sc, RIDE.daily);
      this.d.hud.toast(best ? 'NEW DAILY BEST' : "TODAY'S HUNT", '#ffd36b', String(sc), true);
    }
  }

  // ------------------------------------------------------------------ synergies
  private have(): SynHave {
    const d = this.d, b = d.player.blast;
    return {
      lv: (id) => d.upgrades.lv(id),
      gun: (id) => (d.player.weapons?.carried as string[] | undefined)?.includes(id) ?? false,
      shells: () => !!b && (b.primed || b.crate > 0 || b.sixth() > 0),
      omen: RIDE.omen,
    };
  }

  private pollSynergies() {
    const d = this.d;
    for (const s of litSynergies(this.have())) {
      this.ensure('syn:' + s.id, s.mods);
      if (RIDE.lit.includes(s.id)) {
        if (!this.seals.has(s.id)) this.seals.add(s.id, s.gem, true);
        continue;
      }
      RIDE.lit.push(s.id);
      Seen.synergy(s.id);
      // the seal drops onto the card pile with its name, once and small (the ledger keeps the halves and the bonus)
      this.seals.add(s.id, s.gem, false, s.name);
      d.hud.note(`SYNERGY  ·  ${s.name.toUpperCase()}`, hex(s.gem), `${s.a} + ${s.b}  ·  ${s.bonus}`);
      d.ctx.sfx('gem_chime', null, 0.8);
      d.ctx.sfx('sting_positive', null, 0.45);
    }
  }

  // ------------------------------------------------------------------ per frame
  update(dt: number, rdt: number) {
    const d = this.d;
    this.seals.update(rdt);
    // a dealt hand that went away without a pick still starts the ride
    if (this.dealStart && !d.picker.dealPending) this.dealStart();
    this.towerTokens = Math.min(4, this.towerTokens + dt * 3);
    const dir = d.director;
    if (dir.wave !== this.lastWave && dir.wave > 0) {
      this.lastWave = dir.wave;
      this.onWave(dir.wave);
    }
    if (dir.phase === 'break' && (this.eclipseOn || this.bloodOn)) this.endWaveEvents();
    // the rare skies hold the heavens while they last (Days steps back while someone else applies a sky)
    if (this.eclipseOn || this.bloodOn) {
      this.skyT -= dt;
      if (this.skyT <= 0) {
        this.skyT = 1;
        d.ctx.world.env.apply({ ...(this.bloodOn ? BLOOD_SKY : ECLIPSE_SKY) });
      }
    }
    // the golden swarm boils up mid-wave
    if (this.scarabT > 0) {
      this.scarabT -= dt;
      if (this.scarabT <= 0) {
        if (dir.phase === 'combat') this.swarm();
        else this.scarabT = 2;
      }
    }
    const calm = d.calm() && d.player.alive && !d.picker.active && !d.picker.dealPending && !d.choice.active;
    // the fork, a few seconds into the break once the boss's dust has settled
    if (this.forkT > 0) {
      this.forkT -= dt;
      if (this.forkT <= 0) {
        if (dir.phase !== 'break') this.forkT = -1;
        else if (!calm) this.forkT = 0.5;
        else {
          this.forkT = -1;
          this.offerFork();
        }
      }
    }
    // Mojo turns up in a break of his day
    if (this.terrierPending && this.terrierT > 0 && this.forkT <= 0) {
      this.terrierT -= dt;
      if (this.terrierT <= 0) {
        if (dir.phase !== 'break') this.terrierT = -1;
        else if (!calm) this.terrierT = 0.5;
        else this.offerMojo();
      }
    }
    this.synT -= rdt;
    if (this.synT <= 0 && !d.picker.active && !d.choice.active) {
      this.synT = 0.5;
      this.pollSynergies();
    }
  }

  dispose() {
    for (const f of this.off) f();
    this.off = [];
    this.seals.dispose();
    this.badge.dispose();
    if (this.d.director.hold) this.d.director.hold = undefined;
    if (OWNER === this) {
      OWNER = null;
      resetRunMods();
      SHOP_PRICE.k = 1;
      SHELLS.free = false;
      HEAL.k = 1;
    }
    const w = window as unknown as Record<string, unknown>;
    if (w.__replay === this) delete w.__replay;
  }
}
