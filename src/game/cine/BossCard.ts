// BOSS CARD: a boss's arrival as a quick title card over the play. No camera takeover and no slow motion: the
// hunter keeps control the whole time. Built from the Blender UI kit (models/ui/ui_kit.glb), lit by the one UI
// light rig, drawn over the HUD through Engine.onOverlay:
//   - the winged sun (ps_crest) drops in and spreads its wings
//   - the boss's name slams into a lapis cartouche (cart strip, gilt ropes, obelisk tips) in gilt-and-ink 3D
//     Alagard, letter by letter, then a glint runs across the gilt
//   - the song-title epithet unrolls on the red kit ribbon (rib strip) in cream letters
//   - soft dust breathes off the stone and a few gilt sparks fly from the cartouche's tips (soft and glow
//     particle layers, never square confetti)
//   - it folds up and away: on screen about 1.25 s
// It sits in the upper middle of the view, under the boss bar (its keep-out zone) with room to spare, narrower than
// the gap between the counters and the dawn pylon, and clear of the hunter's head.
import * as THREE from 'three';
import { UiKit, UiStage, KitText, KitStrip, patchGlint, type GlintU } from '../ui/kit/UiKit';
import { Particles } from '../fx/Particles';
import { RAMP } from '../ui/kit/Palette';
import { UiLayout } from '../ui/UiLayout';

/** the cartouche lands */
const SLAM = 0.08;
/** it starts to fold away, and is gone */
const OUT = 1.0;
const END = OUT + 0.25;
/** the card's top (the winged sun's tips): at least this far down the screen, and this far under the boss bar */
const TOP_MIN = 0.18;
const BAR_GAP = 0.04;
/** the card's reach above the cartouche's centre (card metres: the sun's crown); the ribbon's tails hang 0.225 below */
const REACH_UP = 0.2;
/** its biggest scale, and its widest half (a share of the half screen: the counters and the pylon keep clear) */
const K_MAX = 0.76;
const HALF_W = 0.4;
/** the winged sun: its size against the kit's, and where its centre sits (on the cartouche's top rope) */
const CREST_K = 1.3;
const CREST_Y = 0.122;

const sat = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
/** a quick spring with a small overshoot (0 -> 1) */
const spring = (t: number, w = 19, z = 12) => (t <= 0 ? 0 : 1 - Math.exp(-z * t) * Math.cos(w * t));
const easeOut = (k: number) => 1 - (1 - sat(k)) ** 3;
const easeIn = (k: number) => sat(k) ** 2;

interface Bit {
  o: THREE.Object3D;
  p: THREE.Vector3;
  s: THREE.Vector3;
  /** delay (s) */
  d: number;
}

interface Card {
  root: THREE.Group;
  crest: THREE.Group;
  block: THREE.Group;
  name: KitText;
  nameBits: Bit[];
  rib: THREE.Group | null;
  epi: KitText | null;
  epiBits: Bit[];
  glint: GlintU | null;
  /** card metres: the cartouche's half length with its tips, the ribbon's */
  half: number;
  /** fit scale */
  k: number;
  sfx: Set<string>;
}

export class BossCard {
  private stage = new UiStage({ mode: 'persp', fov: 30 });
  private fx = new Particles();
  private card: Card | null = null;
  private t = 0;
  private fxLeft = 0;
  private shake = 0;
  /** the card's top, css px (eased, so a boss bar settling in never makes it jump) */
  private top = -1;
  /** sounds (the cinema plays them) */
  onSfx: ((id: string, volume: number, pitch: number) => void) | null = null;

  constructor() {
    this.stage.scene.add(this.fx.group);
  }

  /** something to draw */
  get active() {
    return !!this.card || this.fxLeft > 0;
  }

  show(kit: UiKit, name: string, title?: string) {
    this.clear();
    const root = new THREE.Group();
    // ---- the winged sun over the cartouche
    const crest = new THREE.Group();
    const cp = kit.piece('ps_crest');
    cp.position.set(0, 0.045, -0.045); // the sun's centre on the group's origin (ui_kit.py CREST)
    crest.add(cp);
    crest.position.set(0, CREST_Y, -0.012);
    root.add(crest);
    // ---- the name, gilt and inked, in a lapis cartouche
    const block = new THREE.Group();
    const nm = new KitText(kit, name.toUpperCase(), { size: 0.076, style: 'gilt', outline: true, own: true });
    const cart = new KitStrip(kit, 'cart', nm.width + 0.1);
    nm.group.position.z = 0.012;
    block.add(cart.group, nm.group);
    root.add(block);
    let glint: GlintU | null = null;
    nm.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!glint && m && (o as THREE.Mesh).isMesh && m.metalness > 0.5) glint = patchGlint(m);
    });
    nm.highlight(0);
    // ---- the song title on the ribbon
    let rib: THREE.Group | null = null;
    let epi: KitText | null = null;
    if (title) {
      epi = new KitText(kit, title, { size: 0.044, style: 'cream', outline: true });
      const strip = new KitStrip(kit, 'rib', epi.width + 0.14);
      rib = new THREE.Group();
      epi.group.position.z = 0.016;
      rib.add(strip.group, epi.group);
      rib.position.set(0, -0.142, -0.014);
      root.add(rib);
    }
    const bits = (t: KitText, d0: number, step: number) => {
      const row = t.group.children[0];
      const out: Bit[] = [];
      if (!row) return out;
      const xs = [...new Set(row.children.map((c) => Math.round(c.position.x * 1e4)))].sort((a, b) => a - b);
      for (const c of row.children) out.push({ o: c, p: c.position.clone(), s: c.scale.clone(), d: d0 + xs.indexOf(Math.round(c.position.x * 1e4)) * step });
      return out;
    };
    const half = Math.max(nm.width / 2 + 0.05 + 0.1, epi ? epi.width / 2 + 0.07 + 0.2 : 0, 0.3);
    this.card = { root, crest, block, name: nm, nameBits: bits(nm, SLAM + 0.02, 0.018), rib, epi, epiBits: epi ? bits(epi, 0.28, 0.01) : [], glint, half, k: 1, sfx: new Set() };
    this.stage.root.add(root);
    this.t = 0;
    this.shake = 0;
    this.top = -1;
    this.pose(0);
  }

  /** place the card on screen for the stage's size (kit metres in a 30 degree lens from 3 m) */
  private fit(dt: number) {
    const c = this.card;
    if (!c) return;
    const H = this.stage.h;
    const halfH = 3 * Math.tan((15 * Math.PI) / 180);
    const halfW = halfH * (this.stage.w / H);
    c.k = Math.min(K_MAX, (halfW * HALF_W) / c.half);
    c.root.scale.setScalar(c.k);
    // under the boss bar (its epithet included) with a gap, never higher than TOP_MIN
    let top = H * TOP_MIN;
    for (const r of UiLayout.zonesOf('bossbar')) top = Math.max(top, r.y + r.h + H * BAR_GAP);
    this.top = this.top < 0 ? top : this.top + (top - this.top) * Math.min(1, dt * 10);
    const pxM = H / (2 * halfH);
    const cy = this.top + REACH_UP * c.k * pxM;
    c.root.position.set(0, halfH - (cy / pxM), 0);
  }

  /** world position (stage space) of a point in card metres */
  private at(x: number, y: number, z: number) {
    const c = this.card!;
    return { x: c.root.position.x + x * c.k, y: c.root.position.y + y * c.k, z: c.root.position.z + z * c.k };
  }

  private once(id: string, fn: () => void) {
    const c = this.card;
    if (!c || c.sfx.has(id)) return;
    c.sfx.add(id);
    fn();
  }

  private pose(t: number) {
    const c = this.card;
    if (!c) return;
    // the fold away: the wings close, the cartouche and the ribbon lift and flatten
    const o = easeIn((t - OUT) / (END - OUT));
    // the winged sun drops in, its wings spreading from the disc out
    const kc = spring(t, 17, 11);
    c.crest.position.y = CREST_Y + (1 - kc) * 0.09 + o * 0.05;
    c.crest.scale.set(CREST_K * Math.max(0.02, (0.12 + 0.88 * kc) * (1 - o * 0.92)), CREST_K * Math.max(0.02, kc * (1 - o)), CREST_K);
    // the cartouche punches in from the lens and lands hard
    const ks = t < SLAM ? 0 : spring(t - SLAM, 22, 13);
    const z = t < SLAM ? 1.4 : (1 - ks) * 0.9;
    c.block.visible = t >= SLAM * 0.4;
    c.block.position.set(0, o * 0.07, z);
    c.block.scale.set(t < SLAM ? 0.6 + 0.4 * (t / SLAM) : 1, Math.max(0.02, 1 - o), 1);
    // the name's letters strike in one by one, the last landing a beat after the slab
    for (const b of c.nameBits) {
      const k = spring(t - b.d, 24, 14);
      b.o.visible = t >= b.d;
      b.o.position.set(b.p.x, b.p.y + (1 - k) * 0.05, b.p.z + (1 - k) * 0.12);
      b.o.scale.set(b.s.x, b.s.y, b.s.z * Math.max(0.05, k));
    }
    // the ribbon unrolls from the middle, then its words pop up
    if (c.rib) {
      const kr = easeOut((t - 0.16) / 0.18);
      c.rib.visible = t >= 0.16;
      c.rib.scale.set(Math.max(0.02, 0.05 + 0.95 * kr), Math.max(0.02, 1 - o), 1);
      c.rib.position.y = -0.142 + o * 0.09;
    }
    for (const b of c.epiBits) {
      const k = spring(t - b.d, 20, 12);
      b.o.visible = t >= b.d;
      b.o.scale.set(b.s.x, b.s.y * Math.max(0.02, k), b.s.z);
    }
    // a glint runs across the gilt once everything has landed; the letters warm under it
    if (c.glint) {
      const g = (t - 0.4) / 0.45;
      c.glint.uGlint.value.set(-c.half - 0.2 + g * (2 * c.half + 0.4), 0.09, g > 0 && g < 1 ? 1.5 : 0, 0.18);
      c.name.highlight(g > 0 && g < 1 ? 0.6 * Math.sin(g * Math.PI) : 0);
      c.root.updateMatrixWorld(true);
      c.glint.uGlintM.value.copy(c.root.matrixWorld).invert();
    }
    c.root.visible = t < END;
  }

  update(dt: number) {
    if (this.card) {
      const c = this.card;
      const t0 = this.t;
      this.t += dt;
      const t = this.t;
      if (this.stage.w <= 1) this.stage.resize(window.innerWidth, window.innerHeight);
      this.fit(dt);
      if (t0 < 0.02) this.once('wings', () => this.onSfx?.('whoosh', 0.45, 1.25));
      if (t >= SLAM) {
        this.once('slam', () => {
          this.onSfx?.('poster_slam', 0.6, 0.85);
          this.onSfx?.('counter_clang', 0.3, 0.75);
          this.shake = 1;
          this.burst();
        });
      }
      if (t >= 0.4) this.once('glint', () => this.onSfx?.('divine_chime', 0.35, 1.1));
      if (t >= OUT) this.once('out', () => this.onSfx?.('whoosh', 0.3, 1.5));
      // a hard little jolt on the slam
      this.shake = Math.max(0, this.shake - dt * 7);
      const j = this.shake * this.shake * 0.012;
      this.pose(t);
      c.root.position.x += (Math.random() - 0.5) * j;
      c.root.position.y += (Math.random() - 0.5) * j;
      // dust keeps breathing off the stone while it holds
      if (t > SLAM && t < OUT && Math.random() < dt * 9) {
        const x = (Math.random() - 0.5) * 2 * c.half * 0.9;
        this.fx.emit({ pos: this.at(x, -0.07, -0.03), count: 1, vel: { x: x * 0.08, y: -0.05, z: 0 }, jitter: 0.02, life: [0.8, 1.4], size: [0.05 * c.k, 0.16 * c.k], sprite: ['puff0', 'puff1'], color: [RAMP.sandstone[5], RAMP.sandstone[4]], alpha: 0.28, drag: 1.2, gravity: 0.04, rot: 6, rotSpeed: 0.4 });
      }
      if (t >= END) this.close();
    }
    this.fx.update(dt, null);
    this.fxLeft = Math.max(0, this.fxLeft - dt);
  }

  /** the slam: a skirt of soft dust off the cartouche, gilt sparks from its tips, a few motes over the sun */
  private burst() {
    const c = this.card;
    if (!c) return;
    const k = c.k;
    const tip = c.name.width / 2 + 0.12;
    this.fx.emit({ pos: this.at(0, -0.05, -0.04), count: 14, spread: 0.32 * k, up: 0.05, jitter: c.half * 0.7 * k, life: [0.7, 1.3], size: [0.08 * k, 0.24 * k], sprite: ['puff0', 'puff1', 'cloud0'], color: [RAMP.sandstone[5], RAMP.sandstone[6], RAMP.parchment[5]], alpha: 0.4, drag: 2.6, gravity: 0.08, rot: 6, rotSpeed: 0.5 });
    for (const s of [-1, 1]) {
      this.fx.emit({ pos: this.at(s * tip, 0, 0.04), count: 9, vel: { x: s * 0.55 * k, y: 0.12 * k, z: 0 }, spread: 0.4 * k, life: [0.25, 0.6], size: [0.018 * k, 0.004 * k], sprite: 'spark', additive: true, color: [RAMP.gilt[6], RAMP.gilt[5], RAMP.carnelian[6]], stretch: 0.045, gravity: 1.6, drag: 2.2 });
    }
    this.fx.emit({ pos: this.at(0, CREST_Y, 0.03), count: 6, spread: 0.06 * k, up: 0.08 * k, jitter: 0.22 * k, life: [0.5, 1.0], size: [0.012 * k, 0.004 * k], sprite: 'star4', additive: true, color: [RAMP.gilt[6], RAMP.gilt[5]], drag: 1.5, gravity: -0.05 });
    this.fxLeft = 1.6;
  }

  render(r: THREE.WebGLRenderer) {
    if (!this.active) return;
    const el = r.domElement;
    const w = el.clientWidth || window.innerWidth, h = el.clientHeight || window.innerHeight;
    if (w !== this.stage.w || h !== this.stage.h) this.stage.resize(w, h);
    r.setRenderTarget(null);
    this.stage.render(r);
  }

  private close() {
    const c = this.card;
    if (!c) return;
    this.card = null;
    c.name.dispose();
    c.epi?.dispose();
    c.root.removeFromParent();
  }

  /** drop the card at once (a new one, or the scene going) */
  clear() {
    this.close();
  }

  dispose() {
    this.close();
    this.fx.clear();
    this.fx.group.removeFromParent();
    this.fx.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
  }
}
