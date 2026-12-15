// T.N.T. ROUNDS: explosive shells for every gun (AC/DC's "T.N.T.").
//
// Where they come from:
//  - the T.N.T. Primers blueprint (meta/Blueprints up_tnt, sold at the bazaar's gun stall, kept for
//    good): the last round of every load is a shell (the revolver's sixth chamber, the Coach Gun's
//    second barrel, every tenth Thompson round)
//  - a crate of T.N.T. rounds (the gun stall, this ride only): the next dozen shots, any gun
//  - The Sixth Chamber card (run/UpgradesExtra): the revolver's last chamber, with the card's numbers
//
// A shell rides the shot as a small sculpted voxel round (fx/VoxelShots 'shell') trailing a thread
// of smoke; the hitscan round still lands its own hit. The shell arms after ARM metres (closer is a
// dud: a pop of sparks and smoke, no blast), then goes off where the round struck (following the
// body it hit): a white-hot core, a rolling fireball, a heavy smoke column, embers and sparks,
// voxel chunks of sand and stone, a ring of dust along the ground, and a shock front that bends the
// air itself (PostStack.shock, a distortion, not a drawn ring). The 'explosion' event does the
// radius damage and the knockback (Enemies.explosion), breaks props and feeds every blast card.
// Self-damage is capped (never lethal) and a blast at your feet shoves the board: a rocket hop.
import * as THREE from 'three';
import type { Ctx, EnemyLike } from '../Ctx';
import type { Player } from './Player';
import type { GunId } from '../meta/Blueprints';
import { Blueprints } from '../meta/Blueprints';
import { VoxelShots } from '../fx/VoxelShots';
import { clamp, rnd } from '../../engine/math/rand';

export const BLAST = {
  /** blueprint shells: radius (m, before the explosionRadius stat), damage, by gun */
  r: 3.1,
  dmg: 40,
  gunMul: { revolver: 1, shotgun: 0.8, tommy: 0.55 } as Record<GunId, number>,
  /** crate rounds: a little lighter than the blueprint's (there are a dozen of them) */
  crateR: 2.7,
  crateDmg: 30,
  crateCount: 12,
  /** shell speed (m/s), arming distance (m), longest flight (m) */
  speed: 120,
  arm: 2.6,
  range: 140,
  /** self-damage: share of max health at most (never lethal), and only inside this share of the radius */
  selfCap: 0.08,
  selfIn: 0.85,
  /** the board shove at the heart of your own blast (m/s) */
  shove: 7.5,
  /** the Thompson's shell cadence with the blueprint */
  tommyEvery: 10,
};

/** run-wide shell sources that are not the blueprint: The Tower omen loads them free (run/Omens) */
export const SHELLS = { free: false };

export interface ShellSpec {
  r: number;
  dmg: number;
  /** the visual scale of the blast */
  scale: number;
  from: 'tnt' | 'crate' | 'card';
}

interface Flight {
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  start: THREE.Vector3;
  dist: number;
  travelled: number;
  enemy: EnemyLike | null;
  off: THREE.Vector3;
  end: THREE.Vector3;
  spec: ShellSpec;
  puff: number;
}

const _v = new THREE.Vector3();

export class BlastRounds {
  /** crate rounds left this ride (the next shots of any gun) */
  crate = 0;
  /** The Sixth Chamber card's power (run/UpgradesExtra sets the hook) */
  sixth: () => number = () => 0;
  /** called after every shell blast (the Thunderclap Chamber's storm rides on it) */
  onBlast: ((at: THREE.Vector3, r: number, spec: ShellSpec) => void) | null = null;
  private flights: Flight[] = [];
  private tommyN = 0;
  private dudT = 0;

  constructor(private ctx: Ctx, private p: Player) {}

  /** does the blueprint load shells */
  get primed() {
    return SHELLS.free || Blueprints.hasUpgrade('up_tnt');
  }

  /** the shot about to leave this gun: is it a shell? `left` is the rounds left after this one */
  take(gun: GunId, left: number): ShellSpec | null {
    const st = this.p.stats.get('explosionRadius');
    const sc = left === 0 ? this.sixth() : 0;
    let spec: ShellSpec | null = null;
    if (this.crate > 0) {
      this.crate--;
      spec = { r: BLAST.crateR, dmg: BLAST.crateDmg, scale: 0.9, from: 'crate' };
      if (this.crate === 0) this.ctx.toast('LAST T.N.T. ROUND', '#ff9a4a', undefined, false);
    } else if (this.primed) {
      const last = gun === 'tommy' ? ++this.tommyN % BLAST.tommyEvery === 0 : left === 0;
      if (last) {
        const g = BLAST.gunMul[gun] ?? 1;
        spec = { r: BLAST.r * (0.85 + 0.15 * g), dmg: BLAST.dmg * g, scale: 0.8 + 0.25 * g, from: 'tnt' };
      }
    }
    if (sc > 0) {
      const r = 2.6 + 0.6 * sc, dmg = 35 + 25 * sc;
      // the card on top of a shell: the bigger numbers win, and the two charges add a little
      spec = spec ? { r: Math.max(spec.r, r) * 1.1, dmg: Math.max(spec.dmg, dmg) * 1.15, scale: 1.15, from: 'card' } : { r, dmg, scale: 1, from: 'card' };
    }
    if (spec) spec.r *= st;
    return spec;
  }

  /** a crate of rounds bought (the next `n` shots are shells) */
  addCrate(n = BLAST.crateCount) {
    this.crate += n;
  }

  /**
   * the shell leaves the muzzle along `dir` and goes off at `to` (on `enemy` if it struck one,
   * following it), or at the end of its range in the air
   */
  launch(from: THREE.Vector3, to: THREE.Vector3 | null, dir: THREE.Vector3, enemy: EnemyLike | null, spec: ShellSpec) {
    const d = dir.clone().normalize();
    if (!(Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.z))) return;
    const end = to ? to.clone() : from.clone().addScaledVector(d, BLAST.range);
    const dist = Math.min(BLAST.range, from.distanceTo(end));
    // the shell flies straight at the impact (the hitscan round's own line)
    const fd = end.clone().sub(from);
    if (fd.lengthSq() > 1e-6) fd.normalize();
    else fd.copy(d);
    const off = enemy ? end.clone().sub(enemy.pos) : new THREE.Vector3();
    this.flights.push({ pos: from.clone(), dir: fd, start: from.clone(), dist, travelled: 0, enemy, off, end, spec, puff: 0 });
    if (this.flights.length > 24) this.flights.shift();
    const ctx = this.ctx;
    // the charge in the case: a heavier, deeper report and a hot breath of flame at the muzzle
    ctx.sfx('rifle_shot', from, 0.5, 0.62);
    ctx.particles.emit({ pos: from, count: 6, vel: { x: fd.x * 9, y: fd.y * 9, z: fd.z * 9 }, spread: 2.2, life: [0.12, 0.26], size: [0.16, 0.05], sprite: ['flame0', 'flame1', 'flame2'], animate: true, additive: true, color: [0xffe0a0, 0xffa040], drag: 4 });
  }

  update(dt: number) {
    if (!(dt > 0)) return;
    this.dudT -= dt;
    const shots = VoxelShots.of(this.ctx.particles);
    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      const step = BLAST.speed * dt;
      f.travelled += step;
      if (f.travelled >= f.dist) {
        this.flights.splice(i, 1);
        const at = f.enemy && f.enemy.alive ? _v.copy(f.enemy.pos).add(f.off) : f.end;
        if (f.dist < BLAST.arm) this.dud(at.clone());
        else this.detonate(at.clone(), f.spec, f.dir);
        continue;
      }
      f.pos.copy(f.start).addScaledVector(f.dir, f.travelled);
      shots.push('shell', f.pos.x, f.pos.y, f.pos.z, f.dir.x, f.dir.y, f.dir.z, 0, 0.72, undefined, 0.8);
      // a thread of grey smoke and a hot glint off the tracer pellet
      f.puff -= dt;
      if (f.puff <= 0) {
        f.puff = 0.012;
        this.ctx.particles.emit({ pos: f.pos, count: 1, vel: { x: f.dir.x * 1.5, y: 0.25, z: f.dir.z * 1.5 }, spread: 0.2, life: [0.35, 0.7], size: [0.05, 0.22], sprite: ['puff0', 'puff1', 'puff2'], color: [0xb8b0a4, 0x9a9288], alpha: 0.45, drag: 3, rot: 6, rotSpeed: 1 });
        this.ctx.particles.emit({ pos: f.pos, count: 1, life: [0.04, 0.06], size: [0.12, 0.05], sprite: 'glow8', additive: true, color: 0xffb050, sizeJitter: 0 });
      }
    }
  }

  /** too close to arm: a pop of sparks and smoke, no blast */
  private dud(at: THREE.Vector3) {
    const ctx = this.ctx;
    ctx.particles.emit({ pos: at, count: 8, spread: 4, up: 1.5, life: [0.1, 0.25], size: [0.04, 0.01], sprite: 'spark', additive: true, color: [0xffe0a0, 0xffa040], stretch: 0.02, gravity: 6 });
    ctx.particles.emit({ pos: at, count: 3, spread: 0.8, up: 0.8, life: [0.6, 1.1], size: [0.15, 0.55], sprite: ['puff0', 'puff1'], color: [0x8a8278, 0x6e665c], alpha: 0.6, drag: 2.5, rot: 6, rotSpeed: 0.8 });
    ctx.sfx('rev_dry', at, 0.5, 0.8);
    if (this.dudT <= 0) {
      this.dudT = 6;
      ctx.toast('DUD', '#d8c8a8', 'Shells arm after a few metres', false);
    }
  }

  /** the blast itself (also used by anything that wants a T.N.T. blast at a point) */
  detonate(at: THREE.Vector3, spec: ShellSpec, dir?: THREE.Vector3) {
    const ctx = this.ctx;
    if (!(Number.isFinite(at.x) && Number.isFinite(at.y) && Number.isFinite(at.z))) return;
    const r = clamp(spec.r, 0.8, 9);
    const dmg = Number.isFinite(spec.dmg) ? Math.max(0, spec.dmg) : 0;
    const g = ctx.world.groundAt(at.x, at.z);
    // a hit just above the sand sits the fireball on it
    if (at.y - g < 0.4) at.y = g + 0.25;
    const p = { x: at.x, y: at.y, z: at.z };
    ctx.fx.blast(p, r, spec.scale, g);
    // voxel debris: chunks of sand, stone and char thrown high out of the crater
    ctx.events.emit('gibs', p.x, Math.max(g + 0.2, p.y), p.z, Math.round(16 + r * 5), 0.09, [0xd8bf8e, 0xc4a676, 0x8a7a66, 0x5e4c3c, 0x4a3c30], 6 + r * 1.8, 6 + r * 1.3);
    // a scorch burnt into the sand (it fades with age, GroundMarks)
    ctx.events.emit('groundMark', p.x, p.z, r * 1.15, 1);
    // the shock front: the air bends outward
    const eng = ctx.engine;
    eng.post.shock(p, r * 2.6, 0.75 + spec.scale * 0.35, 0.5);
    ctx.sfx('explosion', p, 0.95, 0.95 + rnd.next() * 0.1);
    ctx.sfx('explosion_big', p, 0.35, 1.25);
    // radius damage + knockback (Enemies.explosion), props, every blast card
    ctx.events.emit('explosion', p, r, dmg, 'player');
    // the hunter: a shake by distance, a kick of the view, capped self-damage, a shove off the blast
    const pl = this.p;
    const c = pl.center(_v);
    const dPl = c.distanceTo(at);
    ctx.shake(clamp(0.5 - dPl * 0.02, 0.1, 0.5) * Math.min(1.3, spec.scale));
    if (dPl < 22) {
      pl.cam.punch(0.01 * (1 - dPl / 22), (rnd.next() - 0.5) * 0.01, 1.8 * (1 - dPl / 22), 0);
      if (dPl < 10) eng.hitStop(0.03, 0.1);
    }
    if (pl.alive && dPl < r * BLAST.selfIn) {
      const k = 1 - dPl / (r * BLAST.selfIn);
      const cap = pl.maxHp * BLAST.selfCap;
      const hurt = Math.min(cap * k, Math.max(0, pl.hp - 1));
      if (hurt >= 1 && pl.invuln <= 0) pl.applyDamage(hurt, 'self', false);
      const ax = c.x - at.x, az = c.z - at.z;
      const al = Math.hypot(ax, az) || 1;
      pl.board.impulse.x += (ax / al) * BLAST.shove * k;
      pl.board.impulse.z += (az / al) * BLAST.shove * k;
      pl.board.impulse.y += 3.5 * k;
    }
    void dir;
    this.onBlast?.(at, r, spec);
  }

  clear() {
    this.flights.length = 0;
  }
}
