// Outlaw HUD furniture (the 2D layer of the 3D HUD, ui/Hud3D). The rank and the bounty live on the
// HUD set's winged header (ui/HudSet3D) and the wave clock in the soul hourglass, so all that is left
// here is the WAVE PLAQUE for places without the day system (the cave): the Blender UI kit's carved
// walnut plaque (ui/kit/KitBake) swinging in from the top of the screen with the wave name in 3D type,
// and under it the kit's paper slip on its brass tack carrying the clock (in a break: the seconds
// left, ticking red over the last five).
import * as THREE from 'three';
import { PixelFx, uiSfx } from './HudKit';
import { pixelTextWidth } from './HudSprites';
import { KitBake, drawKit } from './kit/KitBake';
import { text3d, T3D } from './Text3D';

const WR = 19; // the old case radius (HUD px): the touch layer's watch offset is built on it
/** the stopwatch was shown a little larger than modelled */
export const WATCH_S = 1.1;
/** HUD px from the plaque's bottom edge to the break readout (the touch layer's tap target) */
export const WATCH_DROP = (4 * 4.3 + WR + 9.6) * WATCH_S;

export interface OutlawAnchors {
  /** size factor (small screens) */
  k: number;
  star: { x: number; y: number; rank: number };
  /** the bounty bar: the running total and the share of the way to the next rank */
  tally: { x: number; y: number; amount: number; frac?: number; amtAt?: { x: number; y: number } };
  /** the 3D bounty rail (ui/BossBar3D) is up: the painted star and rail stand down, only the running figure stays */
  railLive?: boolean;
  /** the HUD set's frame carries the rank and the bounty (ui/HudSet3D): no star, no tally here */
  frameLive?: boolean;
  /** null while the boss banner owns the top centre */
  plaque: { x: number; y: number; label: string; time: string | null; drop: number } | null;
  /** the break between waves */
  watch: { left: number; total: number; bell: number } | null;
}

interface Swing {
  a: number;
  v: number;
}
/** a damped spring, sub-stepped so a long frame can never blow it up */
const swing = (s: Swing, dt: number, k = 40, c = 2.2) => {
  const n = Math.min(12, Math.ceil(dt / (1 / 120)));
  const h = Math.min(dt, 0.1) / Math.max(1, n);
  for (let i = 0; i < n; i++) {
    s.v += (-s.a * k - s.v * c) * h;
    s.a += s.v * h;
  }
  s.a = Math.max(-3, Math.min(3, s.a));
};

export class OutlawHud {
  private sw: Swing = { a: 0, v: 0 };
  private lastLabel = '';
  private dropY = 0;
  private tagShow = 0;
  private tick: Swing = { a: 0, v: 0 };
  private lastSec = -1;
  private glow = new PixelFx(80, true, 8);
  private t = 0;

  constructor(private scene: THREE.Scene) {
    scene.add(this.glow.points);
  }

  fx(dt: number, s: number, visible: boolean) {
    this.glow.points.visible = visible;
    this.glow.update(dt, s);
  }

  paint(c: CanvasRenderingContext2D, dt: number, A: OutlawAnchors, s: number) {
    dt = Math.min(dt, 0.1);
    this.t += dt;
    const k = A.k;
    const K = Math.max(1, c.getTransform().a || 1);
    const pq = A.plaque;
    if (!pq) {
      this.lastSec = -1;
      return;
    }
    if (pq.label !== this.lastLabel) {
      if (this.lastLabel) {
        this.sw.v += 1.4;
        this.dropY = -34;
        uiSfx('counter_clang', 0.25, 0.7);
      }
      this.lastLabel = pq.label;
    }
    this.dropY += (0 - this.dropY) * Math.min(1, dt * 7);
    swing(this.sw, dt, 18, 1.4);
    swing(this.tick, dt, 60, 4);
    const py = pq.y - pq.drop + this.dropY;
    const X = pq.x + Math.round((this.sw.a * 0.08 + Math.sin(this.t * 0.8) * 0.012) * 30 * k);
    // the carved plaque, sized to the wave name
    const W = Math.round(Math.max(96, pixelTextWidth(pq.label, 16) + 40) * Math.max(0.85, k)), H = Math.round(26 * Math.max(0.85, k));
    const plq = KitBake.strip('plq', W, H, K);
    if (plq) drawKit(c, plq, X - W / 2, py - H / 2);
    text3d(c, pq.label, X, py - 9, { face: T3D.cream, align: 'center', depth: 1 });
    // the clock slip under it: the wave clock, or the break's seconds
    const w = A.watch;
    let line = pq.time;
    let red = false;
    if (w) {
      const left = Math.max(0, w.left);
      const sec = Math.ceil(left);
      const last = left <= 5 && left > 0;
      if (sec !== this.lastSec) {
        if (this.lastSec >= 0 && last) {
          this.tick.v += 1.2;
          uiSfx('ui_click', 0.35, 1.6);
        }
        this.lastSec = sec;
      }
      line = String(sec);
      red = last && Math.sin(this.t * 12) > -0.3;
      if (w.bell > 0.05 && Math.random() < dt * 20 * w.bell)
        this.glow.emit({ x: X + (Math.random() - 0.5) * 30 * k, y: py + H / 2 + 14 * k, vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, drag: 2, life: 0.4 + Math.random() * 0.3, size: 1, c0: 0xfff0b0, c1: 0xffb030, alpha: 1 });
    } else this.lastSec = -1;
    this.tagShow += ((line ? 1 : 0) - this.tagShow) * Math.min(1, dt * 8);
    if (this.tagShow > 0.05 && line) {
      const tw = Math.round((pixelTextWidth(line, 16) + 18) * Math.max(0.85, k)), th = Math.round(22 * Math.max(0.85, k));
      const shake = w && w.bell > 0 ? (Math.random() - 0.5) * w.bell * 2 : 0;
      const tx = X + Math.round(Math.sin(this.t * 1.3) * 0.6 + this.tick.a * 3 + shake);
      const ty = py + H / 2 - 2 - Math.round((1 - this.tagShow) * 10 * k);
      const al = Math.min(1, this.tagShow * 1.5);
      const slip = KitBake.strip('tip', tw, th, K, { tack: true });
      if (slip) drawKit(c, slip, tx - tw / 2, ty, al);
      if (this.tagShow > 0.6) text3d(c, line, tx, ty + th / 2 - 8, { face: red ? T3D.blood : T3D.gold, align: 'center', depth: 1 });
    }
    void s;
  }

  dispose() {
    this.glow.dispose();
    void this.scene;
  }
}
