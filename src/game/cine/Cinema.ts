// Cinema: the in-world cutscene director that replaced the old screen-space
// cut-in band (Hud3D.cutIn now hands every call to it).
//
//  - BOSS ARRIVAL (on every 'bossIntro'): a quick title card over the play
//    (cine/BossCard: a winged sun, the name in gilt-and-ink 3D Alagard in a lapis
//    cartouche, the song-title epithet on the kit ribbon), soft dust and sparks
//    where the boss stands, a sand ring and a shake. About 1.75 s, no camera
//    takeover: the hunter keeps control.
//  - AREA TITLES (a sub-area's name): a sweeping establishing crane that ends
//    on the name standing in the dunes ahead, ~4.2 s, skippable.
//  - SMALL BEATS (MOVE UNLOCKED, NECK SLICER, ultimates, boss call-outs):
//    a short voxel title stamp that punches into the world just above the
//    hunter's line of sight and crumbles to sand. No camera takeover.
// While a cutscene plays the world is safe: time all but stops (the cutscene's
// own effects keep their pace on a private particle / debris / billow stage),
// the hunter cannot be hurt, input is off and the HUD hides.
//
// Self-driving (engine.onAfterUpdate) and self-binding: the run's Skills
// instance provides ctx + player, Hud3D.update() provides the HUD, and it tears
// itself down when its scene is no longer current. A scene can also bind it
// explicitly with Cinema.attach({ ctx, player, hud }).
import * as THREE from 'three';
import { pxSkip } from '../ui/PixelDom';
import type { Ctx } from '../Ctx';
import type { Player } from '../player/Player';
import type { CameraRig } from '../player/CameraRig';
import { Skills } from '../player/Skills';
import { SUBAREAS } from '../world/RegionGen';
import { NILE_AREAS } from '../world/NileGen';
import { FloatText3D } from '../fx/FloatText3D';
import { CineKit, KitWorld, PUFF, cineFlags } from './CineKit';
import { BossCard } from './BossCard';
import { UiKit } from '../ui/kit/UiKit';
import { CineCam } from './CineCam';
import { VoxelWord, styleForColor, warmLetters } from './VoxelLetters';
import { UiLayout } from '../ui/UiLayout';

export interface HudLike {
  visible: boolean;
  setVisible(v: boolean): void;
}

export interface CinemaDeps {
  ctx: Ctx;
  player: Player;
  cam?: CameraRig;
  hud?: HudLike;
}

/** what a boss arrival needs (Boss fits) */
export interface BossLike {
  pos: THREE.Vector3;
  height: number;
  name: string;
  title?: string;
  radius?: number;
  scale?: number;
  rig?: { geo?: unknown };
}

export interface CutInLike {
  geo?: unknown;
  height?: number;
  flip?: boolean;
  /** where a small beat should stand (default: in front of the hunter) */
  at?: THREE.Vector3;
  /** the boss, when the caller has it */
  boss?: BossLike;
}

interface Seq {
  name: string;
  t: number;
  /** when the outro starts (skip jumps here) */
  outro: number;
  dur: number;
  /** world time scale while it runs */
  worldRate: number;
  /** effects time scale (relative to real time) */
  fxRate: number;
  update(rdt: number): void;
  late(rdt: number): void;
  end(): void;
}

interface Beat {
  word: VoxelWord;
  t: number;
  hold: number;
  follow: boolean;
  out: 'crumble' | 'sink';
  /** made under a letterbox (it stands in that shot); one made in play leaves when another cinematic takes over */
  lb: boolean;
}

const UP = new THREE.Vector3(0, 1, 0);
const _v = new THREE.Vector3();
const sat = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
const ease = (k: number) => {
  k = sat(k);
  return k * k * (3 - 2 * k);
};
const AREA_NAMES = new Set([...Object.values(SUBAREAS), ...Object.values(NILE_AREAS)].map((s) => s.name.toUpperCase()));

export class Cinema {
  private static inst: Cinema | null = null;
  private static hudRef: HudLike | null = null;

  /** bind explicitly (optional: the run binds itself through Skills.current) */
  static attach(d: CinemaDeps) {
    if (d.hud) Cinema.hudRef = d.hud;
    if (Cinema.inst?.ctx === d.ctx) {
      if (d.hud) Cinema.inst.hud = d.hud;
      return Cinema.inst;
    }
    Cinema.inst?.dispose();
    Cinema.inst = new Cinema(d);
    return Cinema.inst;
  }

  /** called every frame by Hud3D: keeps a director alive for the current run scene */
  static poll(hud?: HudLike) {
    if (hud) Cinema.hudRef = hud;
    const cur = Cinema.inst;
    if (cur && !cur.valid()) {
      cur.dispose();
      Cinema.inst = null;
    }
    if (Cinema.inst) {
      if (hud) Cinema.inst.hud = hud;
      return;
    }
    const s = Skills.current as unknown as { ctx?: Ctx; player?: Player } | null;
    const ctx = s?.ctx, player = s?.player;
    if (!ctx || !player || !ctx.engine || ctx.engine.current?.scene !== ctx.scene) return;
    Cinema.inst = new Cinema({ ctx, player, hud: Cinema.hudRef ?? undefined });
  }

  static get(): Cinema | null {
    Cinema.poll();
    return Cinema.inst;
  }

  /** a camera-owning cutscene is playing */
  static busy() {
    return !!Cinema.inst?.seq;
  }

  /** the old Hud3D.cutIn entry point: routes to the right in-world cinematic */
  static cutIn(title: string, color?: string, _expr?: string, opts: CutInLike = {}) {
    const c = Cinema.get();
    if (!c) return false;
    c.cutIn(title, color, opts);
    return true;
  }

  ctx: Ctx;
  player: Player;
  cam: CameraRig;
  hud: HudLike | null;
  kit: CineKit;
  ccam: CineCam;
  private seq: Seq | null = null;
  private beats: Beat[] = [];
  /** per-frame hooks run after the camera is final (billboarded text) */
  late = new Set<(rdt: number) => void>();
  private disposed = false;
  /** the boss title card (made on the first arrival), drawn over the HUD */
  private card: BossCard | null = null;
  private readonly overlay = (r: THREE.WebGLRenderer) => {
    // only over this run's own view (not over a shop or a trial that borrowed the screen)
    if (this.card?.active && this.ctx.engine.post.renderPass.scene === this.ctx.scene) this.card.render(r);
  };
  private offBoss: (() => void) | null = null;
  private lastBoss = -1e9;
  private pendingGeo: { title: string; color?: string; t: number } | null = null;
  private skipEl: HTMLElement | null = null;
  private hudWas = true;
  private readonly tick = (dt: number, rdt: number) => this.update(dt, rdt);
  private readonly onKey = (e: KeyboardEvent) => {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') this.skip();
  };
  private readonly onDown = () => this.skip();

  private constructor(d: CinemaDeps) {
    this.ctx = d.ctx;
    this.player = d.player;
    this.cam = d.cam ?? d.player.cam;
    this.hud = d.hud ?? Cinema.hudRef;
    this.kit = new CineKit(d.ctx.engine, d.ctx.scene, d.ctx.world as unknown as KitWorld);
    this.ccam = new CineCam(d.ctx.camera);
    this.ccam.groundAt = (x, z) => d.ctx.world.groundAt(x, z);
    this.kit.onShake = (a) => (this.seq ? this.ccam.shake(a) : this.cam.addTrauma(a * 0.5));
    d.ctx.engine.onAfterUpdate.push(this.tick);
    d.ctx.engine.onOverlay.push(this.overlay);
    this.offBoss = d.ctx.events.on('bossIntro', (b: BossLike) => this.bossArrival(b));
    warmLetters();
    (window as any).__cine = this; // dev handle: __cine.stamp('HIGH NOON'), __cine.area('THE BONEWIND DUNES'), __cine.bossArrival({...})
  }

  private valid() {
    return !this.disposed && this.ctx.engine.current?.scene === this.ctx.scene;
  }

  /** a cutscene may take the screen now */
  private free(strict = false) {
    const eng = this.ctx.engine;
    if (this.seq || eng.paused || !this.player.alive) return false;
    if (!eng.input.enabled) return false; // someone else's cinematic (intro, zone flyover, neck slicer) owns it
    if (cineFlags.choice || cineFlags.zone) return false;
    if (strict && this.cam.cine) return false;
    return true;
  }

  // ------------------------------------------------------------------ routing
  cutIn(title: string, color?: string, opts: CutInLike = {}) {
    if (opts.boss) return this.bossArrival(opts.boss, color);
    if (opts.geo) {
      // a boss cut-in: the 'bossIntro' listener normally already started the arrival
      if (performance.now() - this.lastBoss < 1500 || this.seq?.name === 'boss') return;
      this.pendingGeo = { title, color, t: performance.now() };
      return;
    }
    const up = title.toUpperCase();
    if (AREA_NAMES.has(up)) return this.area(title, undefined, color);
    // inside someone else's shot (a landmark crane, the cave arrival) it stands in the shot as a title;
    // in play it is a small stamp riding along in front of the hunter
    this.stamp(title, color, { at: opts.at, title: !!this.cam.cine && !opts.at });
  }

  // ------------------------------------------------------------------ boss arrival
  /**
   * A boss arrives: a quick title card over the play (cine/BossCard: the winged sun, the name in gilt in a
   * lapis cartouche, the song-title epithet on the ribbon), soft dust and a few sparks where it stands, a
   * shake. No camera takeover, no slow motion: the hunter keeps control.
   */
  bossArrival(b: BossLike, _color?: string) {
    this.lastBoss = performance.now();
    this.pendingGeo = null;
    const kit = this.kit, w = this.ctx.world;
    // where it stands: a soft skirt of dust and a short spray of sparks (no confetti, no voxel billows)
    const g = w.groundAt(b.pos.x, b.pos.z);
    const H = THREE.MathUtils.clamp(b.height || 3, 1.6, 14);
    const R = THREE.MathUtils.clamp(b.radius ?? H * 0.3, 0.6, 6);
    const cave = !!(w as unknown as { ceiling?: unknown }).ceiling;
    const dust = cave ? [0xb8b4c4, 0x9a96a8, 0xd2cede] : [0xe6cf9f, 0xd8b884, 0xc8a070];
    kit.particles.emit({ pos: { x: b.pos.x, y: g + 0.2, z: b.pos.z }, count: 10 + Math.round(R * 3), spread: R * 1.6, up: 0.6, jitter: R * 0.8, life: [1.2, 2.2], size: [R * 0.45, R * 1.3], sprite: PUFF, color: dust, alpha: 0.45, drag: 1.8, rot: 6, rotSpeed: 0.4 });
    kit.particles.emit({ pos: { x: b.pos.x, y: g + H * 0.4, z: b.pos.z }, count: 16, spread: 5, up: 2.5, jitter: R * 0.5, life: [0.3, 0.7], size: [0.07, 0.012], sprite: 'spark', additive: true, color: cave ? [0xe4fbff, 0x9ad8ff] : [0xfff2c0, 0xffc050, 0xff8a2a], stretch: 0.05, gravity: 9, drag: 0.8 });
    kit.shock(b.pos.x, b.pos.z, { power: Math.min(0.9, 0.35 + R * 0.12), life: 1.4 });
    this.cam.addTrauma(0.22);
    const show = (k: UiKit) => {
      if (this.disposed) return;
      this.card ??= this.makeCard();
      this.card.show(k, b.name, b.title);
    };
    const k = UiKit.peek();
    if (k) show(k);
    else void UiKit.load().then(show);
  }

  private makeCard() {
    const c = new BossCard();
    c.onSfx = (id, volume, pitch) => this.kit.sfx(id, null, volume, pitch);
    return c;
  }

  // ------------------------------------------------------------------ area title
  area(title: string, sub?: string, color = '#ffd36b') {
    if (!this.free(true)) {
      this.stamp(title, color, { title: true });
      return;
    }
    const ctx = this.ctx, w = ctx.world, kit = this.kit, P = this.player;
    const gAt = (x: number, z: number) => w.groundAt(x, z);
    const pp = P.pos.clone();
    const f = new THREE.Vector3(Math.sin(this.cam.yaw), 0, Math.cos(this.cam.yaw));
    const s = new THREE.Vector3(f.z, 0, -f.x);
    const text = splitTitle(title.toUpperCase(), 14);
    const longest = Math.max(...text.split('\n').map((l) => l.length));
    const lh = Math.min(1.6, 11 / Math.max(4, longest * 0.68));
    const word = new VoxelWord(text, { height: lh, style: color ? styleForColor(color) : 'gold', fog: false, glow: 0.35, onTop: 2 });
    const L = pp.clone().addScaledVector(f, 15);
    L.y = gAt(L.x, L.z);
    const D = Math.max(word.width * 0.7 + 2, 7.5);
    const c1 = L.clone().addScaledVector(f, -D).addScaledVector(s, D * 0.22);
    c1.y = gAt(c1.x, c1.z) + lh * 0.5 + 0.5;
    word.group.position.copy(L);
    word.group.rotation.y = Math.atan2(c1.x - L.x, c1.z - L.z);
    word.plant(gAt);
    word.onLand = (_l, at, i) => {
      kit.sandPop(at, 0.6, true);
      if (i % 2 === 0) kit.sfx('sand_burst', at, 0.45, 0.9 + Math.random() * 0.2);
    };
    const c0 = pp.clone().addScaledVector(f, -5).addScaledVector(s, 9).add(new THREE.Vector3(0, 14, 0));
    const cm = pp.clone().addScaledVector(f, 4).addScaledVector(s, 7).add(new THREE.Vector3(0, 6, 0));
    const look0 = pp.clone().addScaledVector(f, 55).add(new THREE.Vector3(0, 3, 0));
    const lookL = L.clone().add(new THREE.Vector3(0, word.height * 0.55, 0));
    let subT: FloatText3D | null = null;
    let entered = false;
    const zoneName = sub ?? (w as unknown as { sa?: { zones?: { name: string }[] } }).sa?.zones?.[0]?.name;
    const OUT = 3.6;
    const seq: Seq = {
      name: 'area',
      t: 0,
      outro: OUT,
      dur: OUT + 0.6,
      worldRate: 0.03,
      fxRate: 1,
      update: () => {
        const t = seq.t;
        const k = ease(t / 3.4);
        // quadratic bezier crane: high and wide, sweeping down to the name
        const a = c0.clone().multiplyScalar((1 - k) * (1 - k)).addScaledVector(cm, 2 * k * (1 - k)).addScaledVector(c1, k * k);
        const look = look0.clone().lerp(lookL, ease(t / 2.6));
        this.ccam.set(a, look, 58 - 14 * k, 0.04 * (1 - k));
        if (!entered && t > 1.0) {
          entered = true;
          ctx.scene.add(word.group);
          word.enter('rise', 0.075);
          kit.sfx('quake_rumble', L, 0.5, 1.3);
        }
        if (!subT && t > 1.9 && zoneName) {
          subT = new FloatText3D(zoneName.toUpperCase(), { size: lh * 0.28, px: 64, cps: 26, wrap: 40, color: '#fff3d6', glow: '#ffb070', hdr: 1.3 });
          (subT.mesh.material as THREE.MeshBasicMaterial).fog = false;
          subT.anchor.copy(L).add(new THREE.Vector3(0, word.height + lh * 0.5, 0));
          ctx.scene.add(subT.mesh);
          kit.sfx('divine_chime', null, 0.4);
        }
        if (t >= OUT && !word.leaving) {
          word.leave('sink');
          subT?.show(false);
          this.ccam.release(2.2);
          this.restoreWorld();
        }
      },
      late: (rdt) => {
        word.update(rdt);
        subT?.update(rdt, ctx.camera);
      },
      end: () => {
        word.dispose();
        subT?.dispose();
      },
    };
    this.ccam.take(false, 3);
    this.ccam.set(c0, look0, 58);
    kit.sfx('whoosh_big', null, 0.5);
    this.start(seq, false);
  }

  // ------------------------------------------------------------------ small beats
  /** a voxel title stamp that punches into the world and crumbles away (no camera takeover) */
  stamp(title: string, color?: string, o: { at?: THREE.Vector3; title?: boolean; hold?: number; follow?: boolean } = {}) {
    // one at a time
    for (const b of this.beats) if (!b.word.leaving) b.word.leave('crumble');
    const style = styleForColor(color);
    const cine = this.cam.cine;
    const big = !!o.title;
    const text = splitTitle(title.toUpperCase(), big ? 14 : 16);
    // a title standing in someone else's shot is sized to that shot
    let lh = big ? 0.9 : 0.6;
    if (big && cine && !o.at) {
      const dist = cine.look.distanceTo(cine.pos) * 0.55;
      const longest = Math.max(...text.split('\n').map((l) => l.length));
      lh = Math.min(THREE.MathUtils.clamp(dist * 0.16, 0.25, 1.8), (dist * 0.85) / Math.max(4, longest * 0.68));
    }
    // (drawn over the props in front of them; in play the hero, nearer the lens, still stands in front)
    const keep = cine ? 2 : this.ctx.camera.position.distanceTo(this.player.pos) + 1;
    const word = new VoxelWord(text, { height: lh, style, fog: false, castShadow: big, onTop: keep });
    const beat: Beat = { word, t: 0, hold: o.hold ?? (big ? 2.6 : 1.5), follow: o.follow ?? (!o.at && !cine && !big), out: big ? 'sink' : 'crumble', lb: barsDown() };
    const cam = this.ctx.camera;
    if (beat.follow) this.placeBeat(beat);
    else if (o.at) word.group.position.copy(o.at);
    else if (big && !cine) {
      const P = this.player.pos, yaw = this.cam.yaw;
      const at = new THREE.Vector3(P.x + Math.sin(yaw) * 9, 0, P.z + Math.cos(yaw) * 9);
      at.y = this.ctx.world.groundAt(at.x, at.z);
      word.group.position.copy(at);
    } else if (cine) {
      // someone else's shot owns the camera: stand the words in it, between the lens and its subject
      const at = cine.look.clone().lerp(cine.pos, big ? 0.45 : 0.6);
      at.y = this.ctx.world.groundAt(at.x, at.z) + (big ? 0 : 0.9);
      word.group.position.copy(at);
    } else this.placeBeat(beat);
    word.group.rotation.y = Math.atan2(cam.position.x - word.group.position.x, cam.position.z - word.group.position.z);
    if (big && !o.at) word.plant((x, z) => this.ctx.world.groundAt(x, z));
    word.onLand = (_l, at, i) => {
      const P = this.kit.particles;
      P.emit({ pos: at.clone().add(new THREE.Vector3(0, 0.2, 0)), count: 6, spread: 3, up: 1.2, life: [0.25, 0.6], size: [0.07, 0.015], sprite: ['spark', 'star4'], additive: true, color: [0xffffff, 0xfff0c0, 0xffd36b], drag: 3, stretch: 0.03 });
      if (big) this.kit.sandPop(at, 0.7);
      if (i === 0) {
        this.kit.sfx('poster_slam', null, 0.45, 1.1);
        this.kit.sfx('counter_clang', null, 0.25, 1.4);
      }
    };
    word.onCrumble = (at) => this.kit.particles.emit({ pos: at, count: 1, vel: { x: 0, y: 0.5, z: 0 }, spread: 0.6, life: [0.5, 1.0], size: [0.04, 0.02], sprite: ['grain0', 'grain1', 'star4'], color: [0xffd36b, 0xf6dfb0, 0xffffff], additive: Math.random() < 0.4, drag: 1.4, gravity: -0.3 });
    this.ctx.scene.add(word.group);
    word.enter(big ? 'rise' : 'stamp', big ? 0.07 : 0.035);
    this.beats.push(beat);
  }

  private placeBeat(b: Beat) {
    const P = this.player.pos, yaw = this.cam.yaw;
    const f = _v.set(Math.sin(yaw), 0, Math.cos(yaw));
    b.word.group.position.set(P.x + f.x * 4.4 + f.z * 0.25, P.y + 1.95, P.z + f.z * 4.4 - f.x * 0.25);
    const cam = this.ctx.camera;
    b.word.group.rotation.y = Math.atan2(cam.position.x - b.word.group.position.x, cam.position.z - b.word.group.position.z);
  }

  // ------------------------------------------------------------------ the running cutscene
  private start(seq: Seq, cut = true) {
    if (this.seq) this.finish();
    const eng = this.ctx.engine;
    this.seq = seq;
    this.hudWas = this.hud?.visible ?? true;
    this.hud?.setVisible(false);
    eng.letterbox(true, 0.35);
    eng.input.enabled = false;
    if (cut) this.ccam.take(true);
    this.secure();
    const el = pxSkip(() => this.skip());
    eng.overlay.append(el);
    this.skipEl = el;
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('pointerdown', this.onDown);
  }

  /** world safety while a cutscene plays */
  private secure() {
    const s = this.seq;
    if (!s || s.t >= s.outro) return;
    const eng = this.ctx.engine;
    eng.slowMo(s.worldRate, 40);
    this.player.invuln = Math.max(this.player.invuln, 0.6);
    eng.input.enabled = false;
  }

  private restoreWorld() {
    const eng = this.ctx.engine;
    eng.slowMo(1, 5);
    eng.input.enabled = true;
    this.player.invuln = Math.max(this.player.invuln, 0.8);
    this.hud?.setVisible(this.hudWas);
    // a boss's own intro shot may still be running: it opens its letterbox itself
    if (!(this.cam as unknown as { cineTarget?: number }).cineTarget) eng.letterbox(false, 0.5);
    this.skipEl?.remove();
    this.skipEl = null;
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onDown);
  }

  skip() {
    const s = this.seq;
    if (!s || s.t >= s.outro || this.ctx.engine.paused) return;
    s.t = s.outro - 1e-3;
  }

  private finish() {
    const s = this.seq;
    if (!s) return;
    this.seq = null;
    if (s.t < s.outro) this.restoreWorld();
    this.ccam.release(2.4);
    try {
      s.end();
    } catch (e) {
      console.warn('[cine] end failed', e);
    }
  }

  private update(dt: number, rdt: number) {
    if (!this.valid()) {
      this.dispose();
      return;
    }
    const eng = this.ctx.engine;
    let fxRate = 1;
    const s = this.seq;
    if (s) {
      // the pause menu freezes the cutscene too (and window.__cineHold, for screenshots)
      const hold = !!(window as any).__cineHold;
      const step = eng.paused || hold ? 0 : rdt;
      s.t += step;
      try {
        s.update(step);
      } catch (e) {
        console.warn('[cine] cutscene failed', e);
        s.t = s.dur;
      }
      this.secure();
      fxRate = hold ? 0 : s.fxRate;
    }
    // a boss cut-in nobody claimed (no 'bossIntro' listener got it): a beat instead
    if (this.pendingGeo && performance.now() - this.pendingGeo.t > 200) {
      const p = this.pendingGeo;
      this.pendingGeo = null;
      if (performance.now() - this.lastBoss > 1500) this.stamp(p.title, p.color);
    }
    // the effects stage keeps its own clock (the choice stage pauses the world on purpose)
    const frozen = (eng.paused && !cineFlags.choice) || !!(window as any).__cineHold;
    this.kit.update(frozen ? 0 : rdt * fxRate, dt);
    // someone else's cinematic took the screen (the walking shop's visit, a boss's fall): a title stood in play goes
    const bars = barsDown() && !s;
    const zone: { x: number; y: number; w: number; h: number }[] = [];
    for (let i = this.beats.length - 1; i >= 0; i--) {
      const b = this.beats[i];
      const bdt = (window as any).__cineHold ? 0 : rdt;
      b.t += bdt;
      if (b.follow && !b.word.leaving) this.placeBeat(b);
      if ((b.t > b.hold || (bars && !b.lb)) && !b.word.leaving) b.word.leave(b.out);
      // its box on screen, while it stands: the HUD's notes wait for it and world markers fade off it (ui/Hud)
      if (!b.word.leaving) {
        const r = this.screenBox(b.word.group);
        if (r) zone.push(r);
      }
      b.word.update(bdt);
      if (b.word.done) {
        b.word.dispose();
        this.beats.splice(i, 1);
      }
    }
    if (zone.length) UiLayout.zone('areatitle', zone);
    else UiLayout.zone('areatitle', []);
    if (this.card?.active) this.card.update(eng.paused || (window as any).__cineHold ? 0 : rdt);
    this.ccam.apply(rdt);
    for (const f of this.late) f(rdt);
    if (s) {
      s.late(eng.paused || (window as any).__cineHold ? 0 : rdt);
      if (s.t >= s.dur) this.finish();
    }
  }

  /** an object's box on screen (css px), or null when it is behind the lens */
  private screenBox(o: THREE.Object3D) {
    const box = _box.setFromObject(o);
    if (box.isEmpty()) return null;
    const cam = this.ctx.camera;
    const W = window.innerWidth, H = window.innerHeight;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(cam);
      if (_v.z > 1) return null;
      const x = ((_v.x + 1) / 2) * W, y = ((1 - _v.y) / 2) * H;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(W, x1);
    y1 = Math.min(H, y1);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }

  dispose() {
    if (this.disposed) return;
    if (this.seq) this.finish();
    this.disposed = true;
    for (const b of this.beats) b.word.dispose();
    this.beats.length = 0;
    this.offBoss?.();
    this.card?.dispose();
    this.card = null;
    this.kit.dispose();
    this.skipEl?.remove();
    window.removeEventListener('keydown', this.onKey);
    window.removeEventListener('pointerdown', this.onDown);
    if (Cinema.inst === this) Cinema.inst = null;
    if ((window as any).__cine === this) (window as any).__cine = null;
    const list = this.ctx.engine.onAfterUpdate, over = this.ctx.engine.onOverlay;
    setTimeout(() => {
      const i = list.indexOf(this.tick);
      if (i >= 0) list.splice(i, 1);
      const j = over.indexOf(this.overlay);
      if (j >= 0) over.splice(j, 1);
    }, 0);
  }
}

const _box = new THREE.Box3();
/** the engine's cinematic letterbox is down (or on its way down) */
function barsDown() {
  const h = (window as unknown as { __engine?: { barTop?: HTMLElement } }).__engine?.barTop?.style.height;
  return !!h && parseFloat(h) > 0.5;
}

/** break a long title into two balanced lines at a space */
export function splitTitle(s: string, max: number) {
  if (s.length <= max || !s.includes(' ')) return s;
  const mid = s.length / 2;
  let best = -1, bd = 1e9;
  for (let i = 0; i < s.length; i++)
    if (s[i] === ' ' && Math.abs(i - mid) < bd) {
      bd = Math.abs(i - mid);
      best = i;
    }
  return best < 0 ? s : s.slice(0, best) + '\n' + s.slice(best + 1);
}
