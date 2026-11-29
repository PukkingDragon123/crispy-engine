// The Nile's wild fauna: fish and crocodiles that hunt the hunter on the river.
//
// Every creature is an ordinary horde Enemy (so shots, blasts, statuses, bounties,
// coins, kill callouts and the wave count all just work) whose body this module
// drives: Enemies.spawn hands each new 'aquatic' enemy to `attach` (faunaHook), and
// the creature's Mount places it every frame (after the horde AI thinks) and poses
// its rig (after the procedural animation runs). The river comes from world.water:
// heightAt / isWater / depthAt for the surface and the shallows, flowAt for the
// current (fish drift with it; crocs lie in it), wake / splash for the surface.
//
//   tigerfish     cruise near the surface, circle, then a fin streaks in and they
//                 leap in a biting arc ("Shoot to Thrill"); two in the air at most
//   ripper school a boiling school that only catches what slows down
//                 ("Seek & Destroy"); one bite in the air at a time
//   puffer        drifts in on the current, swells (spines stand up), then a ring
//                 of poison needles ("Under Pressure"); popped mid-swell, the
//                 needles go wild
//   catfish       charges (its electric veins blaze), then a ring of current runs
//                 out across the surface ("Live Wire"): be in the air when it passes
//   Nile perch    a bow wave swells, then it rams the board ("Battery")
//   river lurker  eyes and a ridge of armour; the eyes sink and it lunges out of
//                 the water ("The Thing That Should Not Be"); it can walk a few
//                 metres up the bank
//   death roller  its lunge grabs: the death roll ("Rock and Roll"). Ride hard
//                 (speed, pumps, jumps) to tear free; shots loosen it. No QTE.
//   croc nest     a mound on the bank that hatches its clutch ("Problem Child")
//   hatchlings    skitter over sand and water and nip at the board
//   war croc      bronze barding, a falcon archer in its howdah; charges ("War
//                 Machine"), sweeps its tail ("Achilles Last Stand"); kill the
//                 rider and it goes berserk, kill it and the rider fights on foot
// Swarms render through the horde's instanced rig batches (one draw per part for
// the whole school, three LODs by distance).
import * as THREE from 'three';
import type { Ctx } from '../Ctx';
import type { Enemies, Enemy, PlayerLink } from './Enemies';
import { ENEMIES, waveScale } from './EnemyDefs';
import { NILE_FAUNA_IDS } from './NileFaunaDefs';
import { clamp, damp, dampAngle, rnd } from '../../engine/math/rand';

const TAU = Math.PI * 2;
const SPRAY = [0xf2fbff, 0xcfe9ea, 0xa8d4d2, 0xffffff];
const SPARK = [0xd8f4ff, 0x8ad0ff, 0xffffff, 0x6ab8ff];
const SHELL = [0xf2ead8, 0xfaf4e6, 0xd8ccb0];
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _flow = { x: 0, z: 0 };

/** what the fauna needs from the water (NileWater / FlatWater fit; everything optional but the surface) */
interface WaterLike {
  heightAt(x: number, z: number): number;
  isWater?(x: number, z: number, minDepth?: number): boolean;
  depthAt?(x: number, z: number): number;
  flowAt?(x: number, z: number, out?: { x: number; z: number }): { x: number; z: number };
  wake?(x: number, z: number, vx: number, vz: number, size?: number): void;
  splash?(x: number, z: number, size?: number): void;
}

type Sp = 'tiger' | 'ripper' | 'puffer' | 'catfish' | 'perch' | 'croc' | 'roller' | 'nest' | 'hatch' | 'war';
const SPECIES: Record<string, Sp> = {
  nileTigerfish: 'tiger',
  nilePiranha: 'ripper',
  nilePuffer: 'puffer',
  nileCatfish: 'catfish',
  nilePerch: 'perch',
  nileCroc: 'croc',
  nileCrocRoller: 'roller',
  crocNest: 'nest',
  nileHatchling: 'hatch',
  nileWarCroc: 'war',
};
const FISH = new Set<Sp>(['tiger', 'ripper', 'puffer', 'catfish', 'perch']);
const CROC = new Set<Sp>(['croc', 'roller', 'war', 'hatch']);

interface Ring {
  x: number;
  z: number;
  r: number;
  max: number;
  speed: number;
  dmg: number;
  hit: boolean;
  owner: Critter;
}

// ============================================================================ one creature
class Critter {
  sp: Sp;
  /** body centre (on the axis), velocity, heading */
  p = new THREE.Vector3();
  v = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  roll = 0;
  rollV = 0;
  bend = 0;
  ph = rnd.next() * 10;
  jaw = 0;
  state = 'cruise';
  st = 0;
  cd = 2 + rnd.next() * 2;
  /** under the surface: centre depth target (m) */
  depth = 0.5;
  /** school leader (rippers / tigerfish); slot angle in the school */
  leader: Critter | null = null;
  slot = rnd.next() * TAU;
  /** a locked attack target / direction */
  tx = 0;
  tz = 0;
  ty = 0;
  dx = 0;
  dz = 1;
  /** a leap: launch point, flight time, apex */
  lx = 0;
  ly = 0;
  lz = 0;
  T = 1;
  apex = 2;
  bit = false;
  /** steering cache */
  steerT = 0;
  steerYaw = 0;
  onLand = false;
  inflate = 0;
  spines = 0;
  charge = 0;
  dead = false;
  leaving = 0;
  lost = 0;
  /** nest: eggs left / next hatch / hatchlings out */
  eggs: number[] = [];
  hatchT = 2;
  wobble = -1;
  brood: Enemy[] = [];
  spent = -1;
  /** war croc: its rider; berserk after the rider falls */
  rider: Enemy | null = null;
  berserk = false;
  tail = 0;
  len: number;
  spine: number[] = [];
  nose = 1;
  meta: Record<string, any>;
  goneT = 0;
  constructor(public f: NileFauna, public e: Enemy) {
    this.sp = SPECIES[e.def.id] ?? 'tiger';
    this.meta = e.batch.meta ?? {};
    this.len = (this.meta.length as number) ?? 1;
    this.nose = ((this.meta.nose as number) ?? this.len * 0.45) * e.scale;
    this.spine = ((this.meta.spine as number[]) ?? []).map((z) => z * e.scale);
    this.p.set(e.pos.x, e.pos.y, e.pos.z);
    this.yaw = e.yaw;
  }
  get h() {
    return this.e.height;
  }

  // ------------------------------------------------------------------ Mount: place (after the horde AI thinks)
  place(e: Enemy, dt: number) {
    const f = this.f;
    // the horde AI's between-waves slink: we take them away ourselves
    if (e.retreat > 0) {
      e.retreat = 0.001;
      if (!this.leaving) this.leaving = 0.001;
    }
    if (e.state === 'windup' || e.state === 'strike' || e.state === 'leap' || e.state === 'charge') e.state = 'move';
    this.st += dt;
    this.cd -= dt;
    // a fresh hit shoves the body along the blow (shots knock fish about)
    if (e.hitT < 0.02 && this.sp !== 'nest') {
      const k = this.sp === 'war' || this.sp === 'perch' ? 0.6 : this.sp === 'croc' || this.sp === 'roller' ? 1.2 : 3;
      this.v.x += e.hitX * k;
      this.v.z += e.hitZ * k;
    }
    if (this.leaving) {
      if (this.sp === 'tiger' && (this.state === 'tell' || this.state === 'leap')) {
        f.releaseAir();
        this.state = 'cruise';
      }
      this.leave(dt);
    } else
      switch (this.sp) {
        case 'tiger':
          f.tiger(this, dt);
          break;
        case 'ripper':
          f.ripper(this, dt);
          break;
        case 'puffer':
          f.puffer(this, dt);
          break;
        case 'catfish':
          f.catfish(this, dt);
          break;
        case 'perch':
          f.perch(this, dt);
          break;
        case 'croc':
        case 'roller':
          f.croc(this, dt);
          break;
        case 'war':
          f.warCroc(this, dt);
          break;
        case 'hatch':
          f.hatchling(this, dt);
          break;
        case 'nest':
          f.nest(this, dt);
          break;
      }
    // out of reach of the river for long: slip away (no bounty)
    if (FISH.has(this.sp) && !this.leaving) {
      this.lost = f.reach ? 0 : this.lost + dt;
      if (this.lost > 24) this.leaving = 0.001;
    }
    // write the body back to the horde enemy: the capsule sits from the belly up
    e.pos.set(this.p.x, this.p.y - this.h * 0.5, this.p.z);
    e.vel.set(this.v.x, this.v.y, this.v.z);
    e.yaw = this.yaw;
  }

  /** dive and swim away from the hunter, then vanish (between waves / out of reach) */
  private leave(dt: number) {
    const f = this.f, e = this.e;
    this.leaving += dt;
    if (this.sp === 'nest') {
      if (this.leaving > 1.5) e.alive = false;
      return;
    }
    const pp = f.player.pos;
    const ax = this.p.x - pp.x, az = this.p.z - pp.z, d = Math.hypot(ax, az) || 1;
    if (this.onLand) f.walk(this, this.p.x + (ax / d) * 10, this.p.z + (az / d) * 10, 5, dt, true);
    else f.swim(this, this.p.x + (ax / d) * 20, this.p.z + (az / d) * 20, 7, 1.4, dt);
    if (this.leaving > 3) {
      if (f.near(this.p, 60)) f.splash(this.p.x, this.p.z, 0.6);
      e.alive = false;
    }
  }

  // ------------------------------------------------------------------ Mount: pose (after the horde's procedural animation)
  pose(e: Enemy, dt: number) {
    const f = this.f;
    const a = e.anim;
    if (!e.alive && !this.dead) {
      this.dead = true;
      f.onDeath(this);
    }
    const sp = Math.hypot(this.v.x, this.v.z);
    this.ph += dt * (FISH.has(this.sp) ? 2.4 + sp * 1.5 : 1.2 + sp * 1.6);
    const ph = this.ph;
    const R = (name: string, x: number, y: number, z: number) => {
      const i = e.batch.partIndex[name];
      if (i === undefined) return;
      e.rot[i * 3] += x;
      e.rot[i * 3 + 1] += y;
      e.rot[i * 3 + 2] += z;
    };
    a.tilt = this.pitch;
    a.roll = this.roll;
    a.lift = FISH.has(this.sp) ? this.h * 0.5 : 0;
    a.sink = 0;
    if (this.dead) {
      // belly up, drifting
      this.roll = damp(this.roll, Math.PI * (e.quirk > 0.5 ? 1 : -1), 4, dt);
      a.roll = this.sp === 'nest' ? 0 : this.roll;
      a.lift = FISH.has(this.sp) ? -this.h * 0.15 : 0;
      a.sink = clamp(a.dT / Math.max(0.1, a.dDur), 0, 1) * this.h * 0.4;
      if (this.sp === 'nest') a.sink = clamp(a.dT / Math.max(0.1, a.dDur), 0, 1) * this.h * 0.5;
      return;
    }
    if (this.sp === 'nest') {
      // the eggs rock before they crack
      a.lift = 0;
      a.tilt = 0;
      a.roll = 0;
      for (let k = 0; k < 7; k++) {
        const i = e.batch.partIndex['egg' + (k + 1)];
        if (i === undefined) continue;
        e.hidden[i] = this.eggs.includes(k) ? 0 : 1;
        if (this.wobble === k) {
          const w = Math.sin(this.st * 38) * 0.22 * clamp(this.st / 0.3, 0, 1);
          e.rot[i * 3] += w;
          e.rot[i * 3 + 2] += Math.cos(this.st * 31) * 0.18;
        } else if (this.eggs.includes(k)) e.rot[i * 3 + 2] += Math.sin(f.time * 1.3 + k * 2.1) * 0.02;
      }
      return;
    }
    if (FISH.has(this.sp)) {
      // a travelling wave down the spine: the head counters the tail, turns bend the body
      const amp = clamp(0.2 + sp * 0.04, 0.2, 0.55) * (this.state === 'leap' || this.state === 'ram' ? 1.3 : 1);
      const turn = clamp(this.bend, -0.7, 0.7);
      R('body', 0, Math.sin(ph + 1.1) * amp * 0.12, 0);
      R('head', 0, -Math.sin(ph + 1.6) * amp * 0.16 - turn * 0.15, 0);
      R('tail1', 0, Math.sin(ph) * amp * 0.5 + turn * 0.4, 0);
      R('tail2', 0, Math.sin(ph - 1.0) * amp * 0.85 + turn * 0.3, 0);
      R('jaw', this.jaw * 0.55 + Math.max(0, Math.sin(f.time * 1.7 + e.quirk * 9)) * 0.06, 0, 0);
      const fin = Math.sin(ph * 0.6) * 0.25;
      R('fin_l', 0, 0.2 + fin, 0.25 + fin * 0.6);
      R('fin_r', 0, -0.2 - fin, -0.25 - fin * 0.6);
      if (this.sp === 'catfish') {
        R('barbel_l', Math.sin(ph * 0.7) * 0.12, Math.sin(ph * 0.5) * 0.15, 0);
        R('barbel_r', Math.sin(ph * 0.7 + 1) * 0.12, -Math.sin(ph * 0.5 + 1) * 0.15, 0);
      }
      if (this.sp === 'puffer') {
        // the spines stand up as it swells
        const ang = (this.meta.spineAng as number[]) ?? [];
        const k = this.spines;
        for (let n = 0; n < ang.length; n++) {
          const th = 1.25 * k;
          R('sp' + (n + 1), Math.sin(ang[n]) * th, -Math.cos(ang[n]) * th, 0);
        }
        e.scale = (e.alpha ? 1.32 : 1) * (1 + this.inflate * 0.85);
        e.radius = e.def.radius * e.scale;
        a.lift = this.h * 0.5 * (1 + this.inflate * 0.85);
      }
    } else {
      this.poseCroc(e, dt, sp, R);
    }
    // long bodies: spheres along the spine so the whole length can be shot and blasted
    if (this.sp === 'perch' || this.sp === 'catfish' || this.sp === 'croc' || this.sp === 'roller' || this.sp === 'war') this.spheres(e);
  }

  private poseCroc(e: Enemy, dt: number, sp: number, R: (n: string, x: number, y: number, z: number) => void) {
    const ph = this.ph;
    const swim = this.onLand ? 0 : 1;
    const lunge = this.state === 'lunge' || this.state === 'charge' ? 1 : 0;
    const roll = this.state === 'roll';
    // the tail drives the swim (a long lateral wave), sways slowly on land and coils in the roll
    const tAmp = swim ? clamp(0.12 + sp * 0.05, 0.12, 0.45) : 0.08 + sp * 0.03;
    for (let k = 1; k <= 5; k++) {
      const w = Math.sin(ph * (swim ? 1 : 0.6) - k * 0.75) * tAmp * (0.4 + k * 0.22);
      R('tail' + k, roll ? 0.05 : 0, (roll ? 0.32 : w) + this.tail * (k < 3 ? 0.35 : 0.5) + this.bend * 0.12 * k, 0);
    }
    R('body', 0, -Math.sin(ph * (swim ? 1 : 0.6)) * tAmp * 0.12, 0);
    R('neck', -lunge * 0.22, Math.sin(ph * 0.6 + 1.2) * tAmp * 0.2 - this.bend * 0.2, 0);
    R('head', -lunge * 0.18 - this.jaw * 0.12, 0, 0);
    R('jaw', this.jaw * 0.85, 0, 0);
    // legs: tucked back against the flanks to swim, a diagonal sprawl / high walk on land
    const walkPh = ph * 1.4;
    for (const [nm, sd, front, off] of [['fl', 1, true, 0], ['fr', -1, true, Math.PI], ['bl', 1, false, Math.PI], ['br', -1, false, 0]] as [string, number, boolean, number][]) {
      if (swim) {
        R('limb_' + nm, 0, sd * (front ? 1.0 : 1.2), sd * 0.1);
        R('lower_' + nm, 0, sd * 0.3, 0);
        R('foot_' + nm, 0.3, 0, 0);
      } else {
        const g = walkPh + off;
        const stride = clamp(sp / 3, 0, 1);
        const swing = Math.sin(g) * 0.5 * stride;
        const lift = Math.max(0, Math.cos(g)) * 0.45 * stride;
        const high = this.sp === 'hatch' ? 0.2 : 0.35;
        R('limb_' + nm, 0, sd * (front ? -swing : swing), sd * (lift - high * 0.5));
        R('lower_' + nm, 0, 0, sd * (high * 0.35 - lift * 0.3));
        R('foot_' + nm, 0, 0, sd * (high * 0.15));
      }
    }
    if (!swim) e.anim.lift = (this.sp === 'hatch' ? 0.012 : 0.07 * e.scale) * clamp(sp / 2, 0.3, 1) + Math.abs(Math.sin(walkPh)) * 0.012 * clamp(sp / 3, 0, 1);
    void dt;
  }

  private spheres(e: Enemy) {
    if (!e.body) e.body = new Float32Array(4 * 12);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const L = this.len * e.scale;
    const n = this.sp === 'perch' || this.sp === 'catfish' ? 4 : 6;
    const r0 = e.radius * (this.sp === 'perch' ? 0.95 : 0.85);
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1);
      const z = CROC.has(this.sp) ? this.nose * 0.85 - t * L * 0.85 : L * (0.42 - t * 0.78);
      const r = r0 * (CROC.has(this.sp) ? (t < 0.6 ? 1 : 1 - (t - 0.6) * 1.2) : 1 - Math.abs(t - 0.4) * 0.8);
      e.body[k * 4] = this.p.x + fx * z;
      e.body[k * 4 + 1] = CROC.has(this.sp) ? this.p.y - this.h * 0.5 + e.radius * 0.7 : this.p.y;
      e.body[k * 4 + 2] = this.p.z + fz * z;
      e.body[k * 4 + 3] = Math.max(0.2, r);
    }
    e.bodyN = n;
  }
}

// ============================================================================ the fauna
export interface FaunaDeps {
  ctx: Ctx;
  player: PlayerLink & { alive: boolean };
  enemies: Enemies;
}

export class NileFauna {
  readonly ctx: Ctx;
  readonly player: FaunaDeps['player'];
  readonly enemies: Enemies;
  list: Critter[] = [];
  private byEnemy = new Map<Enemy, Critter>();
  private rings: Ring[] = [];
  /** the death roll in progress (one at a time) */
  private grab: { c: Critter; t: number; struggle: number; tick: number; ax: number; az: number; hp0: number; spin: number; vy0: number } | null = null;
  time = 0;
  /** the hunter can be reached from the water (the river is within a few metres) */
  reach = true;
  private reachT = 0;
  private airborne = 0;
  private biteT = 0;
  private titleT: Record<string, number> = {};
  private schooling = false;
  /** rigs to warm a little before their first wave: [rig key, first wave] */
  private warm: [string, number][] = [['nile_tigerfish', 2], ['nile_croc', 3], ['nile_piranha', 4], ['nile_puffer', 5], ['nile_croc_v1', 5], ['nile_crocnest', 7], ['nile_hatchling', 7], ['nile_perch', 9], ['nile_croc_roller', 10], ['nile_catfish', 11], ['nile_war_croc', 15]];
  private warmT = 6;

  constructor(d: FaunaDeps) {
    this.ctx = d.ctx;
    this.player = d.player;
    this.enemies = d.enemies;
    this.enemies.faunaHook = (e, o) => this.attach(e, o);
    if (typeof window !== 'undefined') {
      (window as any).__fauna = this; // dev: __fauna.lineup()
      const q = new URLSearchParams(location.search).get('fauna');
      if (q) this.ctx.engine.tweens.after(2.5, () => this.lineup(q === 'all' ? undefined : q.split(',')));
    }
  }

  // ------------------------------------------------------------------ the river
  get water(): WaterLike | null {
    const w = (this.ctx.world as unknown as { water?: unknown }).water as WaterLike | null | undefined;
    return w && typeof w.heightAt === 'function' ? w : null;
  }
  bed(x: number, z: number) {
    const w = this.ctx.world as unknown as { field?: { heightAt(x: number, z: number): number } };
    return w.field ? w.field.heightAt(x, z) : this.ctx.world.groundAt(x, z);
  }
  surf(x: number, z: number) {
    const w = this.water;
    return w ? w.heightAt(x, z) : this.ctx.world.groundAt(x, z);
  }
  wet(x: number, z: number, d = 0.5) {
    const w = this.water;
    if (!w) return false;
    if (w.isWater) return w.isWater(x, z, d);
    return w.heightAt(x, z) - this.bed(x, z) > d;
  }
  depthAt(x: number, z: number) {
    const w = this.water;
    if (!w) return 0;
    return w.depthAt ? w.depthAt(x, z) : w.heightAt(x, z) - this.bed(x, z);
  }
  flow(x: number, z: number) {
    const w = this.water;
    if (w?.flowAt) return w.flowAt(x, z, _flow);
    _flow.x = 0;
    _flow.z = 0;
    return _flow;
  }
  splash(x: number, z: number, k = 1, vel?: { x: number; y: number; z: number }) {
    const y = this.surf(x, z);
    this.water?.splash?.(x, z, k);
    this.ctx.fx.waterSplash({ x, y: y + 0.05, z }, k, vel);
  }
  near(p: { x: number; z: number }, r: number) {
    const c = this.ctx.camera.position;
    return Math.hypot(c.x - p.x, c.z - p.z) < r;
  }
  get playerWet() {
    const pp = this.player.pos;
    return this.wet(pp.x, pp.z, 0.25);
  }
  /** the hunter is low over the water (not in the air): bites and rings can reach him */
  get playerLow() {
    const pp = this.player.pos;
    return pp.y < this.surf(pp.x, pp.z) + 0.75;
  }
  private say(c: Critter, title: string | undefined, big = false) {
    if (!title) return;
    const now = this.time;
    if ((this.titleT[title] ?? -99) > now - (big ? 3 : 7)) return;
    this.titleT[title] = now;
    const e = c.e;
    const pos = { x: c.p.x, y: c.p.y + Math.max(1.2, e.height + 0.8), z: c.p.z };
    this.ctx.events.emit('enemySkill', { title, enemy: e, pos, tier: e.alpha ? 'alpha' : 'elite' });
    if (this.near(c.p, 55)) this.enemies.callout(title, pos, e.alpha ? 'alpha' : 'elite');
  }
  private hurt(c: Critter, base: number, knock: number, status?: { id: any; stacks: number; dur: number }[]) {
    const pl = this.player;
    if (!pl.alive) return 0;
    _v.set(c.p.x, c.p.y, c.p.z);
    return pl.takeHit({ base: base * c.e.dmgMul, kind: 'phys', source: 'contact', knock, status }, _v.clone());
  }

  // ------------------------------------------------------------------ attach (Enemies.spawn hands every 'aquatic' enemy here)
  attach(e: Enemy, o: { alpha?: boolean }) {
    const c = new Critter(this, e);
    e.spdMul = 0; // the horde's chase steering is ours
    e.mount = c;
    this.list.push(c);
    this.byEnemy.set(e, c);
    const x = e.pos.x, z = e.pos.z;
    const sp = c.sp;
    if (sp === 'nest') {
      c.p.set(x, this.ctx.world.groundAt(x, z) + c.h * 0.5, z);
      c.yaw = rnd.next() * TAU;
      c.eggs = [0, 1, 2, 3, 4, 5, 6];
      c.state = 'idle';
      return;
    }
    if (sp === 'hatch') {
      c.onLand = !this.wet(x, z, 0.15);
      c.p.set(x, (c.onLand ? this.ctx.world.groundAt(x, z) : this.surf(x, z) - 0.04) + c.h * 0.5, z);
      c.state = 'run';
      return;
    }
    // into the water: the nearest wet spot if the point is dry
    let at = { x, z };
    const need = sp === 'perch' ? 1.4 : sp === 'ripper' || sp === 'puffer' ? 0.6 : 0.9;
    if (!this.wet(x, z, need)) {
      const w = this.findWater(x, z, need, 30);
      if (w) at = w;
      else if (!CROC.has(sp)) {
        // no river anywhere near: it cannot live here
        e.alive = false;
        return;
      }
    }
    c.onLand = !this.wet(at.x, at.z, 0.3);
    c.depth = sp === 'perch' ? 1.0 : sp === 'catfish' ? 0.7 : sp === 'tiger' ? 0.45 : sp === 'ripper' ? 0.35 : sp === 'puffer' ? 0.2 : ((c.meta.eyeY as number) ?? 0.33) * e.scale - c.h * 0.5 - 0.03;
    c.p.set(at.x, c.onLand ? this.ctx.world.groundAt(at.x, at.z) + c.h * 0.5 : this.surf(at.x, at.z) - c.depth, at.z);
    const pp = this.player.pos;
    c.yaw = Math.atan2(pp.x - at.x, pp.z - at.z);
    e.pos.set(at.x, c.p.y - c.h * 0.5, at.z);
    if (this.near(c.p, 70) && !this.schooling) this.splash(at.x, at.z, sp === 'perch' || sp === 'war' ? 1.6 : 0.7);
    // schools: the tigerfish pack and the rippers come as a group (the director tracks the first)
    if ((sp === 'tiger' || sp === 'ripper' || sp === 'puffer') && !this.schooling) {
      const [g0, g1] = e.def.group ?? [1, 1];
      const n = Math.round(rnd.range(g0, g1) * (sp === 'ripper' ? 1 : 1 + this.enemies.wave * 0.006)) - 1;
      this.schooling = true;
      try {
        for (let i = 0; i < n; i++) {
          const a = rnd.next() * TAU, r = 0.8 + rnd.next() * (sp === 'ripper' ? 2.4 : 3.5);
          const m = this.enemies.spawn(e.def.id, at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, { alpha: false });
          const mc = m ? this.byEnemy.get(m) : null;
          if (mc && sp !== 'puffer') mc.leader = c;
        }
      } finally {
        this.schooling = false;
      }
      if (this.near(c.p, 70)) this.splash(at.x, at.z, 1.1);
    }
    if (sp === 'war') this.mountRider(c, !!o.alpha);
  }

  /** a dry point's nearest water at least `depth` deep within `maxR` */
  findWater(x: number, z: number, depth: number, maxR: number) {
    for (let r = 2; r <= maxR; r += 2)
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * TAU + r * 0.37;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.wet(px, pz, depth)) return { x: px, z: pz };
      }
    return null;
  }

  // ------------------------------------------------------------------ shared motion
  /** swim toward (tx, tz) at `speed`, staying in water at least `minD` deep; the current carries the body */
  swim(c: Critter, tx: number, tz: number, speed: number, minD: number, dt: number, turnRate = 3.2, depth = c.depth) {
    const want = Math.atan2(tx - c.p.x, tz - c.p.z);
    c.steerT -= dt;
    if (c.steerT <= 0) {
      c.steerT = 0.12 + rnd.next() * 0.08;
      const look = 1.6 + speed * 0.35;
      c.steerYaw = want;
      for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, Math.PI]) {
        const a = want + off;
        if (this.wet(c.p.x + Math.sin(a) * look, c.p.z + Math.cos(a) * look, minD)) {
          c.steerYaw = a;
          break;
        }
      }
    }
    const prev = c.yaw;
    c.yaw = dampAngle(c.yaw, c.steerYaw, turnRate, dt);
    let dy = c.yaw - prev;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    c.bend = damp(c.bend, clamp((dy / Math.max(dt, 1e-3)) * 0.35, -1, 1), 6, dt);
    const fl = this.flow(c.p.x, c.p.z);
    const vx = Math.sin(c.yaw) * speed + fl.x * 0.6, vz = Math.cos(c.yaw) * speed + fl.z * 0.6;
    c.v.x = damp(c.v.x, vx, 2.5, dt);
    c.v.z = damp(c.v.z, vz, 2.5, dt);
    c.p.x += c.v.x * dt;
    c.p.z += c.v.z * dt;
    // depth: never below the bed, never above the surface
    const s = this.surf(c.p.x, c.p.z);
    const bed = this.bed(c.p.x, c.p.z);
    const ty = Math.max(bed + c.h * 0.5 + 0.05, s - depth);
    c.v.y = 0;
    c.p.y = damp(c.p.y, Math.min(ty, s - 0.02), 4, dt);
    c.pitch = damp(c.pitch, 0, 5, dt);
    c.roll = damp(c.roll, clamp(-c.bend * 0.3, -0.35, 0.35), 4, dt);
    // a wake where the back breaks the surface
    if (c.p.y + c.h * 0.5 > s - 0.15 && Math.hypot(c.v.x, c.v.z) > 2 && this.near(c.p, 60)) {
      this.water?.wake?.(c.p.x, c.p.z, c.v.x, c.v.z, Math.max(0.4, c.e.radius * 1.6));
      if (rnd.chance(dt * 6)) this.ctx.fx.waterSpray({ x: c.p.x, y: s + 0.05, z: c.p.z }, c.v, Math.hypot(c.v.x, c.v.z));
    }
  }
  /** walk on land (crocs, hatchlings): the ground carries the body */
  walk(c: Critter, tx: number, tz: number, speed: number, dt: number, toWater = false) {
    let want = Math.atan2(tx - c.p.x, tz - c.p.z);
    if (toWater) {
      const w = this.findWater(c.p.x, c.p.z, 0.4, 24);
      if (w) want = Math.atan2(w.x - c.p.x, w.z - c.p.z);
    }
    const prev = c.yaw;
    c.yaw = dampAngle(c.yaw, want, 4, dt);
    let dy = c.yaw - prev;
    while (dy > Math.PI) dy -= TAU;
    while (dy < -Math.PI) dy += TAU;
    c.bend = damp(c.bend, clamp((dy / Math.max(dt, 1e-3)) * 0.4, -1, 1), 6, dt);
    c.v.x = damp(c.v.x, Math.sin(c.yaw) * speed, 5, dt);
    c.v.z = damp(c.v.z, Math.cos(c.yaw) * speed, 5, dt);
    c.p.x += c.v.x * dt;
    c.p.z += c.v.z * dt;
    const r = this.ctx.world.colliders.resolve(c.p.x, c.p.z, c.p.y, c.h, c.e.radius, { x: 0, z: 0, nx: 0, nz: 0, hit: null });
    c.p.x += r.x;
    c.p.z += r.z;
    const g = Math.max(this.ctx.world.groundAt(c.p.x, c.p.z), this.wet(c.p.x, c.p.z, 0.1) ? this.surf(c.p.x, c.p.z) - 0.1 : -1e9);
    c.p.y = damp(c.p.y, g + c.h * 0.5, 12, dt);
    c.v.y = 0;
    c.pitch = damp(c.pitch, 0, 6, dt);
    c.roll = damp(c.roll, 0, 6, dt);
  }
  /** the amphibians: swim in the river, walk on the bank */
  amble(c: Critter, tx: number, tz: number, swimSpeed: number, walkSpeed: number, dt: number) {
    const wetHere = this.wet(c.p.x, c.p.z, c.sp === 'hatch' ? 0.12 : 0.45);
    if (c.onLand && wetHere) c.onLand = false;
    else if (!c.onLand && !this.wet(c.p.x, c.p.z, c.sp === 'hatch' ? 0.05 : 0.25)) c.onLand = true;
    if (c.onLand) this.walk(c, tx, tz, walkSpeed, dt);
    else {
      // swimming crocs keep their eyes and ridge at the surface; out of the river toward a target on land, they climb out
      const s = this.surf(c.p.x, c.p.z);
      const want = Math.atan2(tx - c.p.x, tz - c.p.z);
      c.yaw = dampAngle(c.yaw, want, 2.6, dt);
      const fl = this.flow(c.p.x, c.p.z);
      c.v.x = damp(c.v.x, Math.sin(c.yaw) * swimSpeed + fl.x * 0.4, 2.2, dt);
      c.v.z = damp(c.v.z, Math.cos(c.yaw) * swimSpeed + fl.z * 0.4, 2.2, dt);
      c.p.x += c.v.x * dt;
      c.p.z += c.v.z * dt;
      const bed = this.bed(c.p.x, c.p.z);
      c.p.y = damp(c.p.y, Math.max(bed + c.h * 0.5, s - c.depth), 4, dt);
      c.pitch = damp(c.pitch, 0, 5, dt);
      c.roll = damp(c.roll, 0, 5, dt);
      c.bend = damp(c.bend, 0, 4, dt);
      if (Math.hypot(c.v.x, c.v.z) > 1.5 && this.near(c.p, 60)) this.water?.wake?.(c.p.x, c.p.z, c.v.x, c.v.z, c.e.radius * 1.3);
    }
  }
  /** a ballistic arc out of the water: launch from (lx, ly, lz) to (tx, ty, tz) in T with an apex */
  private flight(c: Critter, dt: number) {
    const k = clamp(c.st / c.T, 0, 1);
    const x = c.lx + (c.tx - c.lx) * k, z = c.lz + (c.tz - c.lz) * k;
    const y = c.ly + (c.ty - c.ly) * k + Math.sin(k * Math.PI) * c.apex;
    c.v.set((x - c.p.x) / Math.max(dt, 1e-3), (y - c.p.y) / Math.max(dt, 1e-3), (z - c.p.z) / Math.max(dt, 1e-3));
    c.p.set(x, y, z);
    const hs = Math.hypot(c.tx - c.lx, c.tz - c.lz) / c.T;
    const vy = (c.ty - c.ly) / c.T + Math.cos(k * Math.PI) * Math.PI * c.apex / c.T;
    c.pitch = -Math.atan2(vy, hs);
    c.yaw = Math.atan2(c.tx - c.lx, c.tz - c.lz);
    return k;
  }

  // ------------------------------------------------------------------ tigerfish
  tiger(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    c.jaw = damp(c.jaw, c.state === 'leap' ? 1 : c.state === 'tell' ? 0.5 : 0, 10, dt);
    switch (c.state) {
      case 'leap': {
        const k = this.flight(c, dt);
        // the bite: anywhere along the arc, if the hunter is in reach of the open jaws
        if (!c.bit && pl.alive) {
          const fx = Math.sin(c.yaw) * 0.45, fz = Math.cos(c.yaw) * 0.45;
          if (Math.hypot(pp.x - (c.p.x + fx), pp.y + 0.8 - c.p.y, pp.z - (c.p.z + fz)) < 1.05) {
            c.bit = true;
            this.hurt(c, 9, 3, [{ id: 'bleed', stacks: 1, dur: 3 }]);
            this.ctx.sfx('hit_flesh', c.p, 0.7, 1.5);
            this.ctx.fx.hit({ x: pp.x, y: pp.y + 0.9, z: pp.z }, { x: -Math.sin(c.yaw), y: 0.4, z: -Math.cos(c.yaw) }, 'flesh', 0.6);
          }
        }
        if (k >= 1) {
          this.splash(c.p.x, c.p.z, 0.9, { x: c.v.x * 0.3, y: 0, z: c.v.z * 0.3 });
          this.ctx.sfx('water_loop', c.p, 0.35, 1.6);
          this.airborne--;
          if (!this.wet(c.p.x, c.p.z, 0.3)) {
            // landed on the bank: flop back toward the river
            const w = this.findWater(c.p.x, c.p.z, 0.6, 16);
            if (w) {
              c.lx = c.p.x;
              c.ly = c.p.y;
              c.lz = c.p.z;
              c.tx = w.x;
              c.tz = w.z;
              c.ty = this.surf(w.x, w.z) - 0.2;
              c.T = 0.5;
              c.apex = 0.6;
              c.st = 0;
              this.airborne++;
              c.cd = 3 + rnd.next() * 2;
              break;
            }
          }
          c.state = 'dive';
          c.st = 0;
          c.cd = 3.2 + rnd.next() * 2.6;
        }
        return;
      }
      case 'tell': {
        // the fin breaks the surface and streaks in
        this.swim(c, pp.x, pp.z, 13, 0.4, dt, 6, 0.18);
        if (rnd.chance(dt * 14) && this.near(c.p, 60)) this.ctx.fx.waterSpray({ x: c.p.x, y: this.surf(c.p.x, c.p.z) + 0.05, z: c.p.z }, c.v, 9);
        if (c.st > 0.55) {
          // launch: lead the hunter, a high arc out of the water
          const T = 0.62 + clamp(d / 30, 0, 0.3);
          const v = pl.board.vel;
          c.lx = c.p.x;
          c.ly = c.p.y;
          c.lz = c.p.z;
          const lead = T * 0.85;
          c.tx = pp.x + v.x * lead + Math.sin(c.yaw) * 1.5;
          c.tz = pp.z + v.z * lead + Math.cos(c.yaw) * 1.5;
          c.ty = this.surf(c.tx, c.tz) - 0.25;
          c.T = T;
          c.apex = 1.5 + clamp(pp.y - this.surf(pp.x, pp.z), 0, 3) + rnd.next() * 0.6;
          c.st = 0;
          c.bit = false;
          c.state = 'leap';
          this.splash(c.p.x, c.p.z, 0.9, { x: c.v.x * 0.4, y: 0, z: c.v.z * 0.4 });
          this.ctx.sfx('whoosh', c.p, 0.5, 1.5);
          this.say(c, c.e.def.moveTitles?.leap);
        }
        return;
      }
      case 'dive':
        this.swim(c, c.p.x + Math.sin(c.yaw) * 6, c.p.z + Math.cos(c.yaw) * 6, 7, 0.6, dt, 3, 0.9);
        if (c.st > 0.9) {
          c.state = 'cruise';
          c.st = 0;
        }
        return;
    }
    // cruise / circle the hunter near the surface (the pack shares the leader's ring)
    const ld = c.leader && c.leader.e.alive ? c.leader : null;
    const ring = 9 + (c.slot % 1) * 3;
    const base = ld ? Math.atan2(ld.p.x - pp.x, ld.p.z - pp.z) + c.slot * 0.3 : Math.atan2(c.p.x - pp.x, c.p.z - pp.z) + 0.6;
    const tx = pp.x + Math.sin(base) * ring, tz = pp.z + Math.cos(base) * ring;
    this.swim(c, d > 30 ? pp.x : tx, d > 30 ? pp.z : tz, d > 30 ? 10 : 7.5, 0.5, dt, 3.2, 0.42);
    const ok = this.playerWet || this.reachBank(pp, 3);
    if (ok && c.cd <= 0 && d < 15 && d > 3.5 && this.airborne < 2 && pl.alive) {
      c.state = 'tell';
      c.st = 0;
      this.airborne++;
      this.enemies.warn.bang(c.e, { tier: 'tell', life: 0.55, y: 0.9 });
    }
  }
  releaseAir() {
    this.airborne = Math.max(0, this.airborne - 1);
  }
  /** is there water within r of the point? (the hunter on the shore) */
  private reachBank(p: { x: number; z: number }, r: number) {
    for (let k = 0; k < 8; k++) if (this.wet(p.x + Math.cos(k * 0.785) * r, p.z + Math.sin(k * 0.785) * r, 0.3)) return true;
    return false;
  }

  // ------------------------------------------------------------------ the ripper school
  ripper(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const ld = c.leader && c.leader.e.alive ? c.leader : null;
    const v = pl.board.vel;
    const pspd = Math.hypot(v.x, v.z);
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    // the school hunts the hunter, but tops out at 8.5 m/s: a fast board leaves it behind
    const hunting = (this.playerWet || this.reachBank(pp, 2)) && pl.alive;
    const close = d < 3.2 && pspd < 7.5 && this.playerLow;
    if (c.state === 'hop') {
      const k = this.flight(c, dt);
      if (!c.bit && Math.hypot(pp.x - c.p.x, pp.y + 0.6 - c.p.y, pp.z - c.p.z) < 0.8) {
        c.bit = true;
        this.hurt(c, 3, 0, rnd.chance(0.3) ? [{ id: 'bleed', stacks: 1, dur: 2 }] : undefined);
        this.ctx.sfx('scarab_squish', c.p, 0.4, 1.8);
      }
      if (k >= 1) {
        this.splash(c.p.x, c.p.z, 0.4);
        c.state = 'school';
        c.st = 0;
        c.cd = 1.4 + rnd.next() * 1.6;
      }
      return;
    }
    let tx: number, tz: number, sp: number;
    if (hunting && (d < 18 || !ld)) {
      // a boiling ring around the hunter's feet
      const a = c.slot + this.time * (1.4 + (c.slot % 1));
      const r = close ? 1.1 + (c.slot % 1) * 0.9 : 1.6 + (c.slot % 1) * 1.6;
      tx = pp.x + Math.sin(a) * r + v.x * 0.25;
      tz = pp.z + Math.cos(a) * r + v.z * 0.25;
      sp = 8.5;
    } else if (ld) {
      tx = ld.p.x + Math.sin(c.slot) * 1.6;
      tz = ld.p.z + Math.cos(c.slot) * 1.6;
      sp = 7.5;
    } else {
      tx = pp.x;
      tz = pp.z;
      sp = 6;
    }
    this.swim(c, tx, tz, sp, 0.35, dt, 6, close ? 0.12 : 0.3);
    if (close) {
      if (c.state !== 'frenzy') {
        c.state = 'frenzy';
        if (!ld) this.say(c, c.e.def.moveTitles?.frenzy);
      }
      // the water boils
      if (rnd.chance(dt * 5) && this.near(c.p, 50)) this.ctx.fx.waterSplash({ x: c.p.x, y: this.surf(c.p.x, c.p.z) + 0.05, z: c.p.z }, 0.35);
      // one bite in the air at a time for the whole school (fair)
      if (c.cd <= 0 && this.biteT <= 0) {
        this.biteT = 0.42;
        c.lx = c.p.x;
        c.ly = c.p.y;
        c.lz = c.p.z;
        c.tx = pp.x + v.x * 0.3;
        c.tz = pp.z + v.z * 0.3;
        c.ty = this.surf(c.tx, c.tz) - 0.1;
        c.T = 0.36;
        c.apex = 0.5 + Math.max(0, pp.y - this.surf(pp.x, pp.z)) * 0.6;
        c.st = 0;
        c.bit = false;
        c.state = 'hop';
        c.jaw = 1;
      }
    } else if (c.state === 'frenzy') c.state = 'school';
    c.jaw = damp(c.jaw, close ? 0.6 + Math.sin(this.time * 18 + c.slot) * 0.4 : 0, 10, dt);
  }

  // ------------------------------------------------------------------ the fahaka puffer
  puffer(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    switch (c.state) {
      case 'puff': {
        c.inflate = damp(c.inflate, 1, 2.4, dt);
        c.spines = damp(c.spines, 1, 3, dt);
        // float up, bob on the surface, turn slowly
        const s = this.surf(c.p.x, c.p.z);
        c.p.y = damp(c.p.y, s - c.h * 0.15, 3, dt);
        c.v.multiplyScalar(Math.exp(-3 * dt));
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        c.yaw += dt * 0.8;
        if (rnd.chance(dt * 10) && this.near(c.p, 50)) this.ctx.fx.bubbles({ x: c.p.x, y: s, z: c.p.z }, 2);
        if (c.st > 1.35) this.burst(c, false);
        return;
      }
      case 'recover':
        c.inflate = damp(c.inflate, 0, 1.6, dt);
        c.spines = damp(c.spines, 0, 2, dt);
        this.swim(c, c.p.x - (pp.x - c.p.x), c.p.z - (pp.z - c.p.z), 2.5, 0.4, dt, 2, 0.3);
        if (c.st > 2.4) {
          c.state = 'drift';
          c.st = 0;
        }
        return;
    }
    // drift in on the current toward the hunter, bobbing near the surface
    c.inflate = damp(c.inflate, 0, 2, dt);
    c.spines = damp(c.spines, 0, 3, dt);
    this.swim(c, pp.x, pp.z, d > 20 ? 5 : 3.5, 0.35, dt, 2.2, 0.22 + Math.sin(this.time * 1.7 + c.slot) * 0.05);
    if (c.cd <= 0 && d < 7.5 && (this.playerWet || this.reachBank(pp, 2)) && pl.alive) {
      c.state = 'puff';
      c.st = 0;
      this.enemies.warn.circle(c.p.x, c.p.z, 7, 1.35, 'heavy');
      this.ctx.sfx('poison_tick', c.p, 0.6, 0.6);
      this.say(c, c.e.def.moveTitles?.burst);
    }
  }
  /** the needles: two rings out across the water (wild: a broken spray when it is popped) */
  private burst(c: Critter, wild: boolean) {
    const ctx = this.ctx;
    const n = wild ? 10 : 14;
    const dmg = 5 * waveScale(this.enemies.wave).dmg;
    const y = c.p.y + 0.1;
    for (let ring = 0; ring < (wild ? 1 : 2); ring++) {
      const off = ring * (Math.PI / n);
      const fire = () => {
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + off + (wild ? rnd.next() * 0.4 : 0);
          const s = wild ? 9 + rnd.next() * 6 : 12;
          this.enemies.proj.spawn({ kind: 'needle', x: c.p.x + Math.sin(a) * 0.35, y, z: c.p.z + Math.cos(a) * 0.35, vx: Math.sin(a) * s, vy: wild ? rnd.next() * 3 : 0.6, vz: Math.cos(a) * s, dmg, life: 1.4, sourceId: c.e.id, r: 0.18, status: [{ id: 'poison', stacks: 2, dur: 4 }] } as any);
        }
      };
      if (ring === 0) fire();
      else ctx.engine.tweens.after(0.22, () => c.e.alive && fire());
    }
    ctx.sfx('poison_burst', c.p, 0.8, 1.2);
    ctx.fx.waterSplash({ x: c.p.x, y: this.surf(c.p.x, c.p.z) + 0.05, z: c.p.z }, 1.2);
    ctx.fx.ring({ x: c.p.x, y: this.surf(c.p.x, c.p.z) + 0.1, z: c.p.z }, 0xd8f080, 5, 0.4);
    c.state = 'recover';
    c.st = 0;
    c.cd = 4.5 + rnd.next() * 2;
  }

  // ------------------------------------------------------------------ the thunder catfish
  catfish(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    const e = c.e;
    switch (c.state) {
      case 'charge': {
        c.charge = clamp(c.st / 1.25, 0, 1);
        e.glow = 1 + c.charge * 5 + Math.sin(this.time * 40) * c.charge;
        c.v.multiplyScalar(Math.exp(-2 * dt));
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        const s = this.surf(c.p.x, c.p.z);
        c.p.y = damp(c.p.y, s - 0.35, 2, dt);
        if (this.near(c.p, 60) && rnd.chance(dt * (10 + c.charge * 30))) {
          const a = rnd.next() * TAU, r = rnd.next() * 3 * c.charge + 0.5;
          this.ctx.particles.emit({ pos: { x: c.p.x + Math.cos(a) * r, y: s + 0.05, z: c.p.z + Math.sin(a) * r }, count: 3, spread: 1.2, up: 1.5, life: [0.08, 0.2], size: [0.16, 0.03], sprite: 'spark', color: SPARK, additive: true, drag: 3 });
        }
        if (c.st > 1.25) {
          this.rings.push({ x: c.p.x, z: c.p.z, r: 0.6, max: 13, speed: 15, dmg: 12 * e.dmgMul, hit: false, owner: c });
          this.ctx.sfx('thunder', c.p, 0.55, 1.7);
          this.ctx.fx.light({ x: c.p.x, y: s + 0.6, z: c.p.z }, 0x8ad0ff, 8, 0.3, 16);
          this.ctx.fx.ring({ x: c.p.x, y: s + 0.08, z: c.p.z }, 0x9ad8ff, 6, 0.35);
          this.splash(c.p.x, c.p.z, 1.2);
          c.state = 'spent';
          c.st = 0;
          c.cd = 5 + rnd.next() * 2.5;
        }
        return;
      }
      case 'spent':
        e.glow = damp(e.glow, 0, 3, dt);
        c.charge = 0;
        this.swim(c, c.p.x - (pp.x - c.p.x), c.p.z - (pp.z - c.p.z), 2, 0.6, dt, 2, 0.9);
        if (c.st > 2.5) {
          c.state = 'lurk';
          c.st = 0;
        }
        return;
    }
    e.glow = damp(e.glow, 0.3 + Math.max(0, Math.sin(this.time * 2.3 + c.slot)) * 0.4, 3, dt);
    this.swim(c, pp.x, pp.z, d > 16 ? 5.5 : 3.2, 0.7, dt, 2.2, 0.75);
    if (c.cd <= 0 && d < 10 && this.playerWet && pl.alive) {
      c.state = 'charge';
      c.st = 0;
      this.enemies.warn.circle(c.p.x, c.p.z, 13, 1.25, 'heavy');
      this.enemies.warn.bang(e, { tier: 'heavy', life: 1.25, y: 0.9 });
      this.ctx.sfx('divine_power', c.p, 0.45, 1.8);
      this.say(c, e.def.moveTitles?.shock);
    }
  }

  // ------------------------------------------------------------------ the Nile perch giant
  perch(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    switch (c.state) {
      case 'line': {
        // turn onto the hunter, sink a little; the bow wave telegraph is down
        const want = Math.atan2(c.tx - c.p.x, c.tz - c.p.z);
        c.yaw = dampAngle(c.yaw, want, 5, dt);
        c.v.multiplyScalar(Math.exp(-2 * dt));
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        const s = this.surf(c.p.x, c.p.z);
        c.p.y = damp(c.p.y, Math.max(this.bed(c.p.x, c.p.z) + c.h * 0.5, s - 0.9), 3, dt);
        if (c.st > 1.05) {
          c.state = 'ram';
          c.st = 0;
          c.bit = false;
          this.ctx.sfx('whoosh_big', c.p, 0.8, 0.6);
          this.splash(c.p.x, c.p.z, 1.6);
        }
        return;
      }
      case 'ram': {
        const s = this.surf(c.p.x, c.p.z);
        const sp = 17;
        c.v.x = damp(c.v.x, c.dx * sp, 6, dt);
        c.v.z = damp(c.v.z, c.dz * sp, 6, dt);
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        c.p.y = damp(c.p.y, s - c.h * 0.32, 6, dt);
        c.jaw = damp(c.jaw, 0.3, 6, dt);
        // the hump throws a bow wave
        if (this.near(c.p, 70)) {
          this.water?.wake?.(c.p.x, c.p.z, c.v.x, c.v.z, 3);
          if (rnd.chance(dt * 20)) {
            const nx = c.p.x + c.dx * 1.1, nz = c.p.z + c.dz * 1.1;
            this.ctx.particles.emit({ pos: { x: nx, y: s + 0.1, z: nz }, count: 5, vel: { x: c.v.x * 0.5 - c.dz * 3 * rnd.sign(), y: 3, z: c.v.z * 0.5 + c.dx * 3 * rnd.sign() }, spread: 1.4, gravity: 12, life: [0.4, 0.8], size: [0.1, 0.05], sprite: 'drop', color: SPRAY, ground: true });
          }
        }
        // the ram: the hunter in front of the snout, low over the water
        if (!c.bit && pl.alive && this.playerLow) {
          const rx = pp.x - c.p.x, rz = pp.z - c.p.z;
          const along = rx * c.dx + rz * c.dz, side = Math.abs(rx * c.dz - rz * c.dx);
          if (along > -0.5 && along < 1.8 && side < 1.5) {
            c.bit = true;
            this.hurt(c, 22, 12);
            pl.board.impulse.add(_w.set(c.dx * 9 + (rx * c.dz - rz * c.dx > 0 ? c.dz : -c.dz) * 6, 7, c.dz * 9));
            this.ctx.shake(0.45);
            this.ctx.sfx('crate_break', pp, 0.9, 0.5);
            this.splash(pp.x, pp.z, 2.2);
          }
        }
        if (c.st > 1.9 || !this.wet(c.p.x + c.dx * 3, c.p.z + c.dz * 3, 1)) {
          c.state = 'turn';
          c.st = 0;
          c.cd = 4 + rnd.next() * 2.5;
        }
        return;
      }
      case 'turn':
        c.jaw = damp(c.jaw, 0, 4, dt);
        this.swim(c, c.p.x + Math.sin(c.yaw + 1.4) * 10, c.p.z + Math.cos(c.yaw + 1.4) * 10, 4, 1.2, dt, 0.9, 1.0);
        if (c.st > 2.4) {
          c.state = 'cruise';
          c.st = 0;
        }
        return;
    }
    // cruise a slow wide circle around the hunter, deep
    const a = Math.atan2(c.p.x - pp.x, c.p.z - pp.z) + 0.5;
    const R = 16;
    this.swim(c, pp.x + Math.sin(a) * R, pp.z + Math.cos(a) * R, d > 30 ? 9 : 5, 1.3, dt, 1.6, 1.0);
    c.jaw = damp(c.jaw, Math.max(0, Math.sin(this.time * 0.9 + c.slot)) * 0.2, 3, dt);
    if (c.cd <= 0 && d < 24 && d > 6 && this.playerWet && pl.alive) {
      const v = pl.board.vel;
      c.tx = pp.x + v.x * 1.2;
      c.tz = pp.z + v.z * 1.2;
      const dx = c.tx - c.p.x, dz = c.tz - c.p.z, l = Math.hypot(dx, dz) || 1;
      c.dx = dx / l;
      c.dz = dz / l;
      c.state = 'line';
      c.st = 0;
      this.enemies.warn.lane(c.p.x, c.p.z, c.dx, c.dz, Math.min(32, l + 10), 3.6, 1.05, 'heavy');
      this.enemies.warn.bang(c.e, { tier: 'heavy', life: 1.05, y: 1.4 });
      this.ctx.sfx('quake_rumble', c.p, 0.5, 1.4);
      this.say(c, c.e.def.moveTitles?.ram);
    }
  }

  // ------------------------------------------------------------------ crocodiles: the lurker and the death roller
  croc(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    const e = c.e;
    const roller = c.sp === 'roller';
    const eyeK = ((this.meta(c).eyeY as number) ?? 0.33) * e.scale;
    switch (c.state) {
      case 'roll':
        return; // the grab drives it (see updateGrab)
      case 'tell': {
        // the eyes sink, bubbles rise, the body coils
        c.depth = damp(c.depth, eyeK - c.h * 0.5 + 0.12, 4, dt);
        this.amble(c, pp.x, pp.z, 1.2, 1.2, dt);
        c.yaw = dampAngle(c.yaw, Math.atan2(pp.x - c.p.x, pp.z - c.p.z), 6, dt);
        if (rnd.chance(dt * 12) && this.near(c.p, 50)) this.ctx.fx.bubbles({ x: c.p.x, y: this.surf(c.p.x, c.p.z), z: c.p.z }, 2);
        if (c.st > (roller ? 0.6 : 0.5)) {
          c.state = 'lunge';
          c.st = 0;
          c.bit = false;
          const v = pl.board.vel;
          c.tx = pp.x + v.x * 0.3;
          c.tz = pp.z + v.z * 0.3;
          const dx = c.tx - c.p.x, dz = c.tz - c.p.z, l = Math.hypot(dx, dz) || 1;
          c.dx = dx / l;
          c.dz = dz / l;
          c.yaw = Math.atan2(c.dx, c.dz);
          if (!c.onLand) this.splash(c.p.x + c.dx * c.nose, c.p.z + c.dz * c.nose, 1.6, { x: c.dx * 6, y: 0, z: c.dz * 6 });
          this.ctx.sfx('giant_scorpion_hiss', c.p, 0.7, 0.55);
          this.say(c, e.def.moveTitles?.[roller ? 'roll' : 'lunge']);
        }
        return;
      }
      case 'lunge': {
        // an explosive burst: half out of the water, jaws wide, then they slam shut
        const T = 0.42;
        const k = clamp(c.st / T, 0, 1);
        const sp = 15 * (1 - k * 0.6);
        c.p.x += c.dx * sp * dt;
        c.p.z += c.dz * sp * dt;
        c.v.set(c.dx * sp, 0, c.dz * sp);
        const s = c.onLand ? this.ctx.world.groundAt(c.p.x, c.p.z) + c.h * 0.5 : this.surf(c.p.x, c.p.z) - c.depth;
        c.p.y = damp(c.p.y, s + Math.sin(k * Math.PI) * 0.45 * e.scale, 14, dt);
        c.pitch = -Math.sin(k * Math.PI) * 0.35;
        c.jaw = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
        if (!c.bit && pl.alive && this.playerLow && k > 0.25) {
          const mx = c.p.x + c.dx * c.nose, mz = c.p.z + c.dz * c.nose;
          if (Math.hypot(pp.x - mx, pp.z - mz) < 1.25 + (roller ? 0.2 : 0)) {
            c.bit = true;
            this.ctx.sfx('hit_flesh', pp, 0.9, 0.7);
            this.ctx.sfx('punch', pp, 0.6, 0.7);
            this.ctx.shake(0.35);
            if (roller && !this.grab && !(this.player as any).bail?.active) this.startGrab(c);
            else this.hurt(c, 16, 6, [{ id: 'bleed', stacks: 2, dur: 4 }]);
          }
        }
        if (c.state === 'lunge' && k >= 1) {
          c.state = 'recover';
          c.st = 0;
          c.cd = (roller ? 4 : 3) + rnd.next() * 2.5;
          if (!c.onLand) this.splash(c.p.x + c.dx * c.nose * 0.5, c.p.z + c.dz * c.nose * 0.5, 1.2);
        }
        return;
      }
      case 'recover':
        c.jaw = damp(c.jaw, 0, 6, dt);
        c.depth = damp(c.depth, eyeK - c.h * 0.5 + 0.2, 2, dt);
        this.amble(c, c.p.x - (pp.x - c.p.x), c.p.z - (pp.z - c.p.z), 3, 2.5, dt);
        if (c.st > 1.4) {
          c.state = 'cruise';
          c.st = 0;
        }
        return;
    }
    // stalk: submerged to the eyes, a tiny V of ripples; on land a slow high walk
    c.depth = damp(c.depth, eyeK - c.h * 0.5 - 0.03, 2, dt);
    const shore = !this.playerWet && this.reachBank(pp, 7);
    const hold = d < 13;
    const goal = hold ? { x: pp.x + Math.sin(c.slot) * 5, z: pp.z + Math.cos(c.slot) * 5 } : { x: pp.x, z: pp.z };
    this.amble(c, goal.x, goal.z, hold ? 1.4 : 4.5, hold ? 1.6 : 3.2, dt);
    // crocs only leave the river a few metres
    if (c.onLand && !this.reachBank(c.p, 7)) this.walk(c, pp.x, pp.z, 3, dt, true);
    c.jaw = damp(c.jaw, c.onLand ? 0.35 + Math.sin(this.time * 0.5 + c.slot) * 0.1 : 0, 2, dt);
    if (c.cd <= 0 && d < 8.5 && d > 1.5 && (this.playerWet || shore) && pl.alive && !this.grab) {
      c.state = 'tell';
      c.st = 0;
      this.enemies.warn.wedge(c.p.x, c.p.z, Math.atan2(pp.x - c.p.x, pp.z - c.p.z), 9.5, 0.55, roller ? 0.6 : 0.5, roller ? 'grab' : 'heavy');
      this.enemies.warn.bang(e, { tier: roller ? 'grab' : 'heavy', life: 0.55, y: 0.9 });
    }
  }
  private meta(c: Critter) {
    return c.meta;
  }

  /** "Rock and Roll": the death roll. The board is pinned to the jaws; ride hard to tear free */
  private startGrab(c: Critter) {
    const ctx = this.ctx;
    c.state = 'roll';
    c.st = 0;
    const b = this.player.board;
    this.grab = { c, t: 0, struggle: 0, tick: 0.4, ax: c.p.x, az: c.p.z, hp0: c.e.hp, spin: 0, vy0: 0 };
    this.hurt(c, 10, 0, [{ id: 'bleed', stacks: 1, dur: 3 }]);
    b.vel.multiplyScalar(0.2);
    ctx.toast('RIDE HARD TO BREAK FREE', '#ffb84a', 'Death roll');
    ctx.sfx('boss_roar', c.p, 0.6, 1.25);
    this.splash(c.p.x, c.p.z, 2.4);
  }
  private updateGrab(dt: number) {
    const g = this.grab!;
    const c = g.c, e = c.e;
    const ctx = this.ctx;
    const pl = this.player, b = pl.board;
    if (!e.alive || !pl.alive || (pl as any).bail?.active) return this.endGrab(false);
    g.t += dt;
    // the struggle: speed against the jaws (the board keeps its thrust), jumps, and the damage it takes
    const off = Math.hypot(b.pos.x - g.ax, b.pos.z - g.az);
    const thrust = Math.hypot(b.vel.x, b.vel.z);
    g.struggle += dt * clamp((thrust - 2.5) / 6, 0, 1.4) * 0.75 + dt * clamp(off - 1.2, 0, 2) * 0.25;
    if (b.vel.y > 3 && g.vy0 <= 3) g.struggle += 0.22;
    g.vy0 = b.vel.y;
    g.struggle += Math.max(0, g.hp0 - e.hp) / e.maxHp * 2.2;
    g.hp0 = e.hp;
    // the roll: it spins, the jaws drag the board round in a churning circle
    g.spin += dt * TAU * 2.1;
    c.roll = g.spin;
    c.jaw = 0.25;
    const circ = g.t * 1.6;
    const jx = g.ax + Math.sin(circ) * 0.9, jz = g.az + Math.cos(circ) * 0.9;
    c.p.x = damp(c.p.x, jx, 6, dt);
    c.p.z = damp(c.p.z, jz, 6, dt);
    c.yaw = Math.atan2(b.pos.x - c.p.x, b.pos.z - c.p.z);
    c.p.y = damp(c.p.y, this.surf(c.p.x, c.p.z) - c.h * 0.1, 6, dt);
    const mx = c.p.x + Math.sin(c.yaw) * c.nose, mz = c.p.z + Math.cos(c.yaw) * c.nose;
    // the jaws hold the board: a hard spring back to the mouth, most of the speed bled away
    const k = 18 * dt;
    b.pos.x += (mx - b.pos.x) * Math.min(1, k * 0.35);
    b.pos.z += (mz - b.pos.z) * Math.min(1, k * 0.35);
    b.vel.x *= Math.exp(-5 * dt);
    b.vel.z *= Math.exp(-5 * dt);
    b.vel.x += (mx - b.pos.x) * 10 * dt;
    b.vel.z += (mz - b.pos.z) * 10 * dt;
    g.tick -= dt;
    if (g.tick <= 0) {
      g.tick = 0.5;
      pl.takeHit({ base: 4 * e.dmgMul, kind: 'phys', source: 'contact', knock: 0 }, new THREE.Vector3(c.p.x, c.p.y, c.p.z));
      ctx.shake(0.18);
      ctx.sfx('water_loop', c.p, 0.5, 0.8 + rnd.next() * 0.3);
    }
    if (this.near(c.p, 60)) {
      if (rnd.chance(dt * 14)) this.ctx.fx.waterSplash({ x: c.p.x + (rnd.next() - 0.5) * 2, y: this.surf(c.p.x, c.p.z) + 0.05, z: c.p.z + (rnd.next() - 0.5) * 2 }, 0.8);
      if (rnd.chance(dt * 8)) this.ctx.fx.bubbles({ x: c.p.x, y: this.surf(c.p.x, c.p.z), z: c.p.z }, 3);
      this.water?.wake?.(c.p.x, c.p.z, Math.cos(circ) * 4, -Math.sin(circ) * 4, 2);
    }
    if (g.struggle >= 1) this.endGrab(true);
    else if (g.t > 3.6) this.endGrab(false);
  }
  private endGrab(broke: boolean) {
    const g = this.grab;
    if (!g) return;
    this.grab = null;
    const c = g.c, e = c.e;
    const ctx = this.ctx, b = this.player.board;
    c.roll = 0;
    c.state = 'recover';
    c.st = 0;
    c.cd = 5 + rnd.next() * 2;
    if (!e.alive || !this.player.alive) return;
    if (broke) {
      // torn free: a burst of speed away from the jaws, the croc is dazed and open
      const dx = b.pos.x - c.p.x, dz = b.pos.z - c.p.z, l = Math.hypot(dx, dz) || 1;
      b.impulse.add(_w.set((dx / l) * 9, 4, (dz / l) * 9));
      e.exposedT = 2.4;
      ctx.toast('TORE FREE', '#ffd36b');
      ctx.sfx('counter_clang', c.p, 0.8, 0.8);
      this.enemies.callout('OPENING!', { x: c.p.x, y: c.p.y + 1.6, z: c.p.z }, 'elite');
    } else {
      // it lets go with a last shake
      this.hurt(c, 8, 6);
      c.state = 'recover';
    }
    this.splash(c.p.x, c.p.z, 1.8);
  }

  // ------------------------------------------------------------------ hatchlings
  hatchling(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    c.depth = 0.02;
    if (c.state === 'hop') {
      const k = this.flight(c, dt);
      if (!c.bit && Math.hypot(pp.x - c.p.x, pp.y + 0.5 - c.p.y, pp.z - c.p.z) < 0.85) {
        c.bit = true;
        this.hurt(c, 3, 0);
        this.ctx.sfx('scarab_squish', c.p, 0.4, 2);
      }
      if (k >= 1) {
        c.state = 'run';
        c.st = 0;
        c.cd = 0.9 + rnd.next() * 0.6;
        c.onLand = !this.wet(c.p.x, c.p.z, 0.12);
        if (!c.onLand) this.splash(c.p.x, c.p.z, 0.3);
      }
      return;
    }
    // skitter at the hunter, a little zigzag
    const zig = Math.sin(this.time * 7 + c.slot * 4) * 1.2;
    const tx = pp.x + Math.cos(c.yaw) * zig, tz = pp.z - Math.sin(c.yaw) * zig;
    this.amble(c, tx, tz, 6, 7.5, dt);
    c.jaw = damp(c.jaw, d < 3 ? 0.5 + Math.sin(this.time * 20) * 0.4 : 0.1, 10, dt);
    if (c.cd <= 0 && d < 2.2 && pl.alive) {
      c.lx = c.p.x;
      c.ly = c.p.y;
      c.lz = c.p.z;
      c.tx = pp.x;
      c.tz = pp.z;
      c.ty = c.p.y;
      c.T = 0.3;
      c.apex = 0.55;
      c.st = 0;
      c.bit = false;
      c.state = 'hop';
    }
  }

  // ------------------------------------------------------------------ the nest
  nest(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    c.v.set(0, 0, 0);
    c.brood = c.brood.filter((h) => h.alive);
    if (c.wobble >= 0) {
      if (c.st > 0.85) this.hatch(c, c.wobble);
      return;
    }
    if (!c.eggs.length) {
      if (c.spent < 0) c.spent = 0;
      c.spent += dt;
      if (c.spent > 10) c.leaving = 0.001;
      return;
    }
    c.hatchT -= dt;
    if (c.hatchT <= 0 && d < 34 && c.brood.length < 5 && pl.alive) {
      c.hatchT = 3.6 + rnd.next() * 1.8;
      c.wobble = c.eggs[Math.floor(rnd.next() * c.eggs.length)];
      c.st = 0;
      this.ctx.sfx('ore_crack', c.p, 0.5, 1.6);
      if (c.eggs.length === 7) this.say(c, c.e.def.moveTitles?.hatch);
    }
  }
  private eggPos(c: Critter, k: number, out: THREE.Vector3) {
    const pts = [[0, 0.34, 0], [0.12, 0.33, 0.07], [-0.11, 0.33, 0.09], [0.08, 0.33, -0.12], [-0.1, 0.33, -0.09], [0.02, 0.4, 0.13], [0, 0.42, -0.02]];
    const p = pts[k] ?? pts[0];
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    return out.set(c.p.x + p[0] * cs + p[2] * sn, c.p.y - c.h * 0.5 + p[1], c.p.z - p[0] * sn + p[2] * cs);
  }
  private hatch(c: Critter, k: number) {
    c.wobble = -1;
    c.eggs = c.eggs.filter((x) => x !== k);
    const at = this.eggPos(c, k, new THREE.Vector3());
    this.shell(at);
    const h = this.enemies.spawn('nileHatchling', at.x, at.z, { emerge: 'run' });
    if (h) {
      c.brood.push(h);
      const hc = this.byEnemy.get(h);
      if (hc) {
        hc.p.set(at.x, at.y + 0.1, at.z);
        hc.lx = at.x;
        hc.ly = at.y + 0.1;
        hc.lz = at.z;
        const a = Math.atan2(this.player.pos.x - at.x, this.player.pos.z - at.z) + (rnd.next() - 0.5);
        hc.tx = at.x + Math.sin(a) * 1.4;
        hc.tz = at.z + Math.cos(a) * 1.4;
        hc.ty = this.ctx.world.groundAt(hc.tx, hc.tz) + hc.h * 0.5;
        hc.T = 0.4;
        hc.apex = 0.5;
        hc.st = 0;
        hc.bit = true;
        hc.state = 'hop';
        hc.yaw = a;
      }
    }
  }
  private shell(at: THREE.Vector3) {
    this.ctx.particles.emit({ pos: { x: at.x, y: at.y + 0.05, z: at.z }, count: 10, spread: 1.6, up: 2.4, life: [0.6, 1.1], size: [0.06, 0.04], sprite: 'bone', color: SHELL, gravity: 14, ground: true, bounce: 0.25, rot: 6, rotSpeed: 9 });
    this.ctx.sfx('ore_crack', at, 0.6, 1.9);
  }

  // ------------------------------------------------------------------ the war croc and its rider
  private mountRider(c: Critter, alpha: boolean) {
    const id = ENEMIES.nileFalcon ? 'nileFalcon' : ENEMIES.nileJackalSpear ? 'nileJackalSpear' : null;
    if (!id) return;
    const r = this.enemies.spawn(id, c.p.x, c.p.z, { alpha, emerge: 'run' });
    if (!r) return;
    c.rider = r;
    const saddle = ((c.meta.saddleY as number) ?? 0.5) * c.e.scale;
    r.mount = {
      place: (en: Enemy) => {
        if (!c.e.alive) {
          en.mount = null;
          return;
        }
        en.pos.set(c.p.x, c.p.y - c.h * 0.5 + saddle + (c.onLand ? 0.08 : 0), c.p.z);
        en.vel.set(c.v.x * 0.02, 0, c.v.z * 0.02);
        en.yaw = Math.atan2(this.player.pos.x - en.pos.x, this.player.pos.z - en.pos.z);
        if (en.state === 'leap' || en.state === 'charge' || en.state === 'down') en.state = 'move';
        en.retreat = 0;
      },
    };
  }
  warCroc(c: Critter, dt: number) {
    const pl = this.player, pp = pl.pos;
    const d = Math.hypot(pp.x - c.p.x, pp.z - c.p.z);
    const e = c.e;
    c.depth = ((c.meta.eyeY as number) ?? 0.4) * e.scale - c.h * 0.5 + 0.03;
    if (c.rider && !c.rider.alive) {
      c.rider = null;
      if (!c.berserk) {
        c.berserk = true;
        this.enemies.callout('BERSERK', { x: c.p.x, y: c.p.y + 1.6, z: c.p.z }, 'elite');
        this.ctx.sfx('boss_roar', c.p, 0.7, 0.9);
      }
    }
    const haste = c.berserk ? 1.35 : 1;
    switch (c.state) {
      case 'tell':
        c.yaw = dampAngle(c.yaw, Math.atan2(c.dx, c.dz), 6, dt);
        c.v.multiplyScalar(Math.exp(-4 * dt));
        c.jaw = damp(c.jaw, 0.7, 6, dt);
        c.tail = Math.sin(this.time * 9) * 0.3;
        if (c.st > 0.95 / haste) {
          c.state = 'charge';
          c.st = 0;
          c.bit = false;
          this.ctx.sfx('whoosh_big', c.p, 0.8, 0.5);
        }
        return;
      case 'charge': {
        const sp = 14 * haste;
        c.v.x = damp(c.v.x, c.dx * sp, 8, dt);
        c.v.z = damp(c.v.z, c.dz * sp, 8, dt);
        c.p.x += c.v.x * dt;
        c.p.z += c.v.z * dt;
        c.onLand = !this.wet(c.p.x, c.p.z, 0.45);
        const g = c.onLand ? this.ctx.world.groundAt(c.p.x, c.p.z) + c.h * 0.5 : this.surf(c.p.x, c.p.z) - c.depth;
        c.p.y = damp(c.p.y, g, 10, dt);
        if (this.near(c.p, 60) && rnd.chance(dt * 18)) {
          if (c.onLand) this.ctx.fx.sandSpray({ x: c.p.x, y: g - c.h * 0.5, z: c.p.z }, { x: -c.dx, y: 1, z: -c.dz }, 1.2);
          else this.splash(c.p.x + c.dx * c.nose, c.p.z + c.dz * c.nose, 0.8);
        }
        if (!c.bit && pl.alive) {
          const rx = pp.x - c.p.x, rz = pp.z - c.p.z;
          const along = rx * c.dx + rz * c.dz, side = Math.abs(rx * c.dz - rz * c.dx);
          if (along > -1 && along < c.nose + 0.8 && side < 1.3 && pp.y < c.p.y + 1.6) {
            c.bit = true;
            this.hurt(c, 24, 13);
            pl.board.impulse.add(_w.set(c.dx * 10, 6, c.dz * 10));
            this.ctx.shake(0.5);
            this.ctx.sfx('punch', pp, 1, 0.6);
          }
        }
        if (c.st > 1.5 || this.ctx.world.storm.sdf(c.p.x, c.p.z) < 4) {
          c.state = 'recover';
          c.st = 0;
          c.cd = (5 + rnd.next() * 2) / haste;
          e.exposedT = 1.6;
        }
        return;
      }
      case 'sweep': {
        // the tail whips round behind it
        const k = clamp(c.st / 0.75, 0, 1);
        c.tail = k < 0.4 ? -k / 0.4 * 0.9 : -0.9 + ((k - 0.4) / 0.6) * 2.2;
        c.v.multiplyScalar(Math.exp(-6 * dt));
        if (!c.bit && k > 0.5 && pl.alive && d < 4.6 * e.scale) {
          c.bit = true;
          this.hurt(c, 14, 10);
          this.ctx.shake(0.3);
          this.ctx.sfx('punch', pp, 0.9, 0.5);
        }
        if (k >= 1) {
          c.tail = 0;
          c.state = 'recover';
          c.st = 0;
        }
        return;
      }
      case 'recover':
        c.jaw = damp(c.jaw, 0.1, 4, dt);
        c.tail = damp(c.tail, 0, 4, dt);
        this.amble(c, pp.x, pp.z, 2, 1.5, dt);
        if (c.st > 1.3) {
          c.state = 'cruise';
          c.st = 0;
        }
        return;
    }
    // keep a fighting distance so the rider can shoot, circle the hunter
    const want = c.rider ? 11 : 4;
    const a = Math.atan2(c.p.x - pp.x, c.p.z - pp.z) + 0.35;
    const gx = d > want + 4 ? pp.x : pp.x + Math.sin(a) * want, gz = d > want + 4 ? pp.z : pp.z + Math.cos(a) * want;
    this.amble(c, gx, gz, 5.5 * haste, 4.2 * haste, dt);
    c.jaw = damp(c.jaw, 0.12, 3, dt);
    // the tail sweep: the hunter close at its flank or behind
    const rx = pp.x - c.p.x, rz = pp.z - c.p.z;
    const fwd = rx * Math.sin(c.yaw) + rz * Math.cos(c.yaw);
    if (c.cd <= 1.5 && d < 4.2 * e.scale && fwd < 0.5 && pl.alive) {
      c.state = 'sweep';
      c.st = 0;
      c.bit = false;
      this.enemies.warn.wedge(c.p.x, c.p.z, c.yaw + Math.PI, 4.8 * e.scale, 1.1, 0.5, 'heavy');
      this.say(c, e.def.moveTitles?.sweep);
      c.cd = 3;
      return;
    }
    if (c.cd <= 0 && d < 22 && d > 5 && pl.alive) {
      const v = pl.board.vel;
      const tx = pp.x + v.x * 0.6, tz = pp.z + v.z * 0.6;
      const dx = tx - c.p.x, dz = tz - c.p.z, l = Math.hypot(dx, dz) || 1;
      c.dx = dx / l;
      c.dz = dz / l;
      c.state = 'tell';
      c.st = 0;
      this.enemies.warn.lane(c.p.x, c.p.z, c.dx, c.dz, Math.min(26, l + 6), 3.2, 0.95 / haste, 'grab');
      this.enemies.warn.bang(e, { tier: 'grab', life: 0.95 / haste, y: 1.8 });
      this.ctx.sfx('boss_roar', c.p, 0.6, 1.1);
      this.say(c, e.def.moveTitles?.charge, true);
    }
  }

  // ------------------------------------------------------------------ deaths
  onDeath(c: Critter) {
    const e = c.e;
    if (this.grab?.c === c) this.endGrab(false);
    if (c.sp === 'tiger' && (c.state === 'leap' || c.state === 'tell')) this.airborne--;
    if (c.sp === 'puffer' && c.inflate > 0.4) this.burst(c, true);
    if (c.sp === 'catfish') e.glow = 0;
    if (c.sp === 'nest') {
      // the clutch bursts with it
      for (const k of c.eggs) this.shell(this.eggPos(c, k, new THREE.Vector3()));
      c.eggs = [];
      this.ctx.fx.dust({ x: c.p.x, y: c.p.y, z: c.p.z }, 1.6, 0x8a7050, 6);
    }
    if (c.rider?.alive) c.rider.mount = null;
    if (FISH.has(c.sp) && this.wet(c.p.x, c.p.z, 0.1) && this.near(c.p, 60)) this.splash(c.p.x, c.p.z, c.sp === 'perch' ? 1.8 : 0.6);
    // the corpse keeps the leap's momentum (a tigerfish shot mid-air falls in its arc)
    if (c.state === 'leap' || c.state === 'hop') e.vel.set(c.v.x * 0.6, Math.max(0, c.v.y * 0.5), c.v.z * 0.6);
  }

  // ------------------------------------------------------------------ per frame (before the horde thinks)
  update(dt: number) {
    this.time += dt;
    this.biteT -= dt;
    // the hunter's reach from the river (checked a few times a second)
    this.reachT -= dt;
    if (this.reachT <= 0) {
      this.reachT = 0.5;
      const pp = this.player.pos;
      this.reach = this.wet(pp.x, pp.z, 0.2) || this.reachBank(pp, 6) || this.reachBank(pp, 12);
    }
    this.list = this.list.filter((c) => {
      if (!c.e.alive) c.goneT += dt;
      if (c.goneT < 4) return true;
      this.byEnemy.delete(c.e);
      return false;
    });
    if (this.grab) this.updateGrab(dt);
    this.updateRings(dt);
    // warm the rigs a few at a time (no hitch when the first school arrives)
    this.warmT -= dt;
    if (this.warmT <= 0 && this.warm.length) {
      this.warmT = 0.9;
      const k = this.warm.findIndex(([, w]) => this.enemies.wave >= w - 2);
      if (k >= 0) this.enemies.render.get(this.warm.splice(k, 1)[0][0], 96);
    }
  }

  /** the catfish's rings of current: the front runs out across the surface; in the air it cannot reach you */
  private updateRings(dt: number) {
    const pl = this.player, pp = pl.pos;
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      const r0 = r.r;
      r.r += r.speed * dt;
      if (this.near(r, 80)) {
        const n = Math.ceil(r.r * 1.6);
        for (let k = 0; k < n; k++) {
          if (!rnd.chance(0.45)) continue;
          const a = rnd.next() * TAU;
          const x = r.x + Math.cos(a) * r.r, z = r.z + Math.sin(a) * r.r;
          if (!this.wet(x, z, 0.05)) continue;
          this.ctx.particles.emit({ pos: { x, y: this.surf(x, z) + 0.06, z }, count: 2, spread: 0.6, up: 1.2, life: [0.06, 0.18], size: [0.22, 0.03], sprite: 'spark', color: SPARK, additive: true, drag: 4 });
        }
      }
      if (!r.hit && pl.alive) {
        const d = Math.hypot(pp.x - r.x, pp.z - r.z);
        if (d >= r0 - 0.6 && d <= r.r + 0.6 && this.playerWet && this.playerLow) {
          r.hit = true;
          pl.takeHit({ base: r.dmg, kind: 'magic', source: 'contact', knock: 2, status: [{ id: 'slow', stacks: 2, dur: 1.6 }] }, new THREE.Vector3(r.x, pp.y, r.z));
          this.ctx.particles.emit({ pos: { x: pp.x, y: pp.y + 0.9, z: pp.z }, count: 14, spread: 1.2, up: 1, life: [0.1, 0.3], size: [0.24, 0.04], sprite: 'spark', color: SPARK, additive: true, jitter: 0.6 });
          this.ctx.sfx('thunder', pp, 0.4, 2);
        }
      }
      if (r.r >= r.max) this.rings.splice(i, 1);
    }
  }

  // ------------------------------------------------------------------ dev
  /** every fauna in a row in front of the camera, pinned and holding still (screenshots) */
  lineup(ids = NILE_FAUNA_IDS.filter((i) => i !== 'nileHatchling'), dist = 9) {
    const pp = this.player.pos;
    this.ctx.camera.getWorldDirection(_v);
    const yaw = Math.atan2(_v.x, _v.z);
    const out: Enemy[] = [];
    ids.forEach((id, i) => {
      const a = yaw + (i - (ids.length - 1) / 2) * 0.24;
      const x = pp.x + Math.sin(a) * dist, z = pp.z + Math.cos(a) * dist;
      this.schooling = true;
      const e = this.enemies.spawn(id, x, z, { emerge: 'run' });
      this.schooling = false;
      if (!e) return;
      const c = this.byEnemy.get(e);
      if (c) {
        c.cd = 1e9;
        c.leaving = 0;
        const hold = { x, z };
        const orig = c.place.bind(c);
        c.place = (en: Enemy, dt: number) => {
          orig(en, dt);
          c.p.x = hold.x;
          c.p.z = hold.z;
          c.yaw = Math.atan2(this.player.pos.x - x, this.player.pos.z - z) + Math.PI / 2;
          en.pos.x = hold.x;
          en.pos.z = hold.z;
          en.yaw = c.yaw;
        };
      }
      out.push(e);
    });
    return out;
  }

  dispose() {
    if (this.grab) this.endGrab(false);
    this.rings.length = 0;
    if (this.enemies.faunaHook) this.enemies.faunaHook = null;
    if (typeof window !== 'undefined' && (window as any).__fauna === this) delete (window as any).__fauna;
  }
}
