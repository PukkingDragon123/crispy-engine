// The first-time touch tutorial: the HUD set's own winged gilt arrow (hs_arrow, built in Blender by
// tools/blender/hud_set.py: an obelisk-tipped lapis cartouche in gilt with a carnelian eye and a falcon's stepped
// wings) points at the glass where each gesture goes, small and crisp on the HUD's pixel grid. It presses
// (pokes in, the wings flex), sways with a drag, taps on the beat and flicks, shedding gilt sparks, while an
// Alagard caption names it. Every spot it points at stays clear of the vitals (heart, soul glass, Serket's
// tail) and above the tarot pile, except the card it asks you to tap. Each step waits for the player to do it
// (or moves on after a while); the last one marks the tutorial as seen. The caption sits beside its arrow, on
// whichever side keeps it clear of every HUD panel and keep-out zone (ui/UiLayout), and claims its own rect there.
// Re-run it with ?touchtutor=1.
import * as THREE from 'three';
import { PixelFx, TAU, uiSfx } from './HudKit';
import { hudSetPiece } from './HudSet3D';
import { RAMP } from './kit/Palette';
import { UiLayout, overlapArea, type URect } from './UiLayout';
import type { Hud } from './Hud';

const KEY = 'dustup.touchTutor';

export function tutorSeen() {
  try {
    if (new URLSearchParams(location.search).get('touchtutor') === '1') return false;
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}
/** show the touch lesson again on the next ride (settings) */
export function resetTutor() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}
function markSeen() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    /* storage blocked */
  }
}

/** progress counters kept by TouchControls */
export interface TouchStats {
  ride: number;
  aim: number;
  push: number;
  jump: number;
  drift: number;
  hud: number;
}

/** where the pointer is this instant: the spot it points at (css px), how hard it presses (0 lifted .. 1 on the
 *  glass), which hand's side of the screen, and the way it points (screen radians: 0 right, PI / 2 down) */
interface Pose {
  x: number;
  y: number;
  press: number;
  right: boolean;
  ang?: number;
}

interface Step {
  title: string;
  sub: string;
  done: (s: TouchStats, b: TouchStats) => boolean;
  pose: (t: number, W: number, H: number, hud: Hud) => Pose;
}

const ease = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k));
const CARD_RATIO = 80 / 130; // tarot frame width / height (as TouchControls)

/** a spot on the glass kept out of the vitals band (bottom left) and above the tarot pile (bottom right) */
function clearY(x: number, y: number, hud: Hud) {
  const s = hud.scale;
  const v = hud.anchors.frame?.vitals;
  if (v && x < (v.x + v.w) * s + 24) y = Math.min(y, v.y * s - 26 * s);
  for (const c of hud.cardAnchors) if (x > (c.x - (c.h * CARD_RATIO) / 2) * s - 40) y = Math.min(y, (c.y - c.h / 2) * s - 26 * s);
  return y;
}

const STEPS: Step[] = [
  {
    title: 'HOLD HERE TO RIDE',
    sub: 'he kicks along by himself. drag to steer, pull back to brake',
    done: (s, b) => s.ride - b.ride > 1.6,
    pose: (t, W, H, hud) => {
      const x = W * 0.24 + Math.sin(t * 1.5) * W * 0.045 * ease(t - 0.6);
      return { x, y: clearY(x, H * 0.62 + Math.max(0, Math.sin(t * 0.75 - 2)) * H * 0.04, hud), press: ease(t * 2.5), right: false };
    },
  },
  {
    title: 'DRAG HERE TO AIM',
    sub: 'the gun fires itself when a target sits in the sights',
    done: (s, b) => s.aim - b.aim > 260,
    pose: (t, W, H, hud) => {
      const u = Math.max(0, t - 0.5);
      const x = W * 0.7 + Math.sin(u * 1.3) * W * 0.09;
      return { x, y: clearY(x, H * 0.44 + Math.sin(u * 2.6) * H * 0.06, hud), press: ease(t * 2.5), right: true };
    },
  },
  {
    title: 'TAP BETWEEN HIS KICKS',
    sub: 'tap right on the beat for a perfect push',
    done: (s, b) => s.push - b.push >= 2,
    pose: (t, W, H, hud) => {
      const ph = (t % 0.6) / 0.6;
      const down = ph < 0.22 ? 1 - ph / 0.22 : ph > 0.8 ? (ph - 0.8) / 0.2 : 0;
      return { x: W * 0.72, y: clearY(W * 0.72, H * 0.58, hud), press: ease(down) * ease(t * 3), right: true };
    },
  },
  {
    title: 'FLICK UP TO JUMP',
    sub: 'keep it up to charge, flick sideways to drift',
    done: (s, b) => s.jump - b.jump >= 1,
    pose: (t, W, H, hud) => {
      const ph = t % 1.8;
      const fl = ease((ph - 0.55) / 0.16);
      const lift = ph > 0.95 ? ease((ph - 0.95) / 0.3) : 0;
      const x = W * 0.22 + fl * W * 0.01;
      return { x, y: clearY(x, H * 0.66, hud) - fl * H * 0.2, press: ease(ph * 4) * (1 - lift), right: false };
    },
  },
  {
    title: 'TAP A CARD TO CAST',
    sub: 'tap the cylinder to reload, the Death card to unleash',
    done: (s, b) => s.hud - b.hud >= 1,
    pose: (t, W, H, hud) => {
      const s = hud.scale;
      const c = hud.cardAnchors[0];
      // the tip on the card's upper half, pointing straight down onto it
      const x = c ? c.x * s : W * 0.5, y = c ? (c.y - c.h * 0.18) * s : H - 40 * s;
      const ph = t % 1.4;
      const down = ph < 0.25 ? ph / 0.25 : ph < 0.45 ? 1 : ph < 0.7 ? 1 - (ph - 0.45) / 0.25 : 0;
      return { x, y, press: ease(down), right: true, ang: Math.PI / 2 };
    },
  },
];

/** a step moves on by itself after this long (s) */
const STEP_MAX = 14;
/** the pointer's size against the HUD's own pixels (about a sixth of the screen's height at 640x360) */
const SIZE = 2.4;
const GILT = RAMP.gilt;

export class TouchTutor {
  running = false;
  finished = false;
  private root = new THREE.Group();
  private arm = new THREE.Group();
  private mesh: THREE.Mesh | null = null;
  private mat: THREE.MeshStandardMaterial | null = null;
  private failed = false;
  /** the arrow's tip, length and half height in the piece's own px */
  private tip = 12.5;
  private len = 25;
  private half = 6;
  /** the caption's chosen side of its arrow (kept while it stays clear, so it never hops about) */
  private side = -1;
  private step = 0;
  private t = 0;
  private fade = 0;
  private gap = 0;
  private base: TouchStats | null = null;
  private title: HTMLDivElement;
  private lastPose: Pose = { x: 0, y: 0, press: 0, right: false };
  private s = 2;
  private ang = Math.PI / 2;

  constructor(private scene: THREE.Scene, private fx: PixelFx, caption: HTMLDivElement) {
    this.title = caption;
    // the set's winged arrow (the geometry is the set's own: shared, never disposed here)
    void hudSetPiece('hs_arrow').then((p) => {
      if (this.finished) return;
      if (!p) {
        this.failed = true;
        return;
      }
      p.geo.computeBoundingBox();
      const b = p.geo.boundingBox!;
      this.tip = b.max.x;
      this.len = b.max.x - b.min.x;
      this.half = (b.max.y - b.min.y) / 2;
      const mat = p.mat.clone();
      mat.transparent = true;
      mat.depthTest = false;
      mat.depthWrite = false;
      this.mat = mat;
      const m = new THREE.Mesh(p.geo, mat);
      // the arm's origin is the arrow's tip
      m.position.set(-b.max.x, -(b.min.y + b.max.y) / 2, 0);
      m.renderOrder = 90;
      m.frustumCulled = false;
      this.mesh = m;
      this.arm.add(m);
    });
    this.root.add(this.arm);
    this.root.visible = false;
    scene.add(this.root);
  }

  /** `active`: gameplay is live and the HUD is up (the tutorial pauses otherwise) */
  update(dt: number, s: number, stats: TouchStats, hud: Hud, active: boolean) {
    if (this.finished) return;
    if (this.failed) {
      this.finish();
      return;
    }
    // (the set is normally in already: the HUD built from it)
    if (!this.mesh) return;
    const W = window.innerWidth, H = window.innerHeight;
    this.s = s;
    if (active && !this.running) {
      this.running = true;
      this.base = { ...stats };
      this.t = 0;
    }
    const show = active && this.running && this.gap <= 0;
    this.fade += ((show ? 1 : 0) - this.fade) * Math.min(1, dt * (show ? 5 : 8));
    if (this.gap > 0) this.gap -= dt;
    this.root.visible = this.fade > 0.02;
    this.title.style.opacity = String(Math.max(0, this.fade * 1.4 - 0.4));
    if (!this.running || !active) return;
    const st = STEPS[this.step];
    if (this.gap <= 0) {
      this.t += dt;
      if (st.done(stats, this.base!) || this.t > STEP_MAX) {
        this.burst(this.lastPose, 18);
        uiSfx('qte_good', 0.35, 1.25 + this.step * 0.06);
        this.step++;
        this.t = 0;
        this.gap = 0.55;
        this.base = { ...stats };
        if (this.step >= STEPS.length) {
          this.finish();
          return;
        }
      }
    }
    const step = STEPS[this.step];
    const p = step.pose(this.t, W, H, hud);
    this.lastPose = p;
    this.pose(p, dt);
    // the caption beside its arrow, clear of the HUD (sized to the HUD's scale, two short lines at most)
    const key = this.step + ':' + s + ':' + W;
    if (this.title.dataset.k !== key) {
      this.title.dataset.k = key;
      this.title.style.fontSize = Math.round(12 + 10 * s) + 'px';
      this.title.innerHTML = `${step.title}<small style="max-width:${Math.round(Math.min(300 * s, W * 0.8))}px">${step.sub.toUpperCase()}</small>`;
      this.side = -1;
    }
    const cw = this.title.offsetWidth, ch = this.title.offsetHeight;
    const at = this.placeCaption(p, cw, ch, W, H, hud);
    this.title.style.left = Math.round(at.x + cw / 2) + 'px';
    this.title.style.top = Math.round(at.y) + 'px';
    if (this.fade > 0.05) UiLayout.set('tutor', [{ id: 'caption', x: at.x, y: at.y, w: cw, h: ch, soft: true }]);
    else UiLayout.clear('tutor');
    // gilt sparks off the tip, a spit of light where it meets the glass
    if (this.fade > 0.3) {
      const k = s;
      if (Math.random() < dt * 10)
        this.fx.emit({ x: p.x / k + (Math.random() - 0.5) * 4, y: p.y / k - 2 - Math.random() * 6, vx: (Math.random() - 0.5) * 6, vy: -6 - Math.random() * 8, life: 0.5 + Math.random() * 0.4, size: 1, c0: GILT[6], c1: GILT[3], alpha: 0.85, curl: 4, flick: 0.4 });
      if (p.press > 0.85 && Math.random() < dt * 24) {
        const a = Math.random() * TAU;
        this.fx.emit({ x: p.x / k, y: p.y / k, vx: Math.cos(a) * 18, vy: Math.sin(a) * 18, drag: 4, life: 0.3, size: 1, c0: GILT[6], c1: GILT[4], alpha: 0.9, flick: 0.3 });
      }
    }
  }

  /** the arrow's screen box (css px): from its tip back along its axis to the tail, as wide as its wings */
  private arrowBox(p: Pose): URect {
    const k = this.s * SIZE;
    const L = (this.len + 9) * k, w = this.half * k;
    const tx = p.x - Math.cos(this.ang) * L, ty = p.y - Math.sin(this.ang) * L;
    const x0 = Math.min(p.x, tx) - w, y0 = Math.min(p.y, ty) - w;
    return { x: x0, y: y0, w: Math.abs(p.x - tx) + 2 * w, h: Math.abs(p.y - ty) + 2 * w };
  }

  /** what the caption must keep off: every other layer's panels, the keep-out zones, the cylinder and the tarot pile */
  private keepOut(hud: Hud, W: number, H: number): URect[] {
    const out: URect[] = [...UiLayout.others('tutor'), ...UiLayout.allZones()];
    const s = hud.scale;
    const cy = hud.anchors.cyl;
    let x0 = Infinity, y0 = Infinity;
    for (const c of hud.cardAnchors) {
      x0 = Math.min(x0, (c.x - (c.h * CARD_RATIO) / 2) * s);
      y0 = Math.min(y0, (c.y - c.h / 2) * s);
    }
    if (cy && cy.x > 0) {
      x0 = Math.min(x0, (cy.x - cy.R) * s);
      y0 = Math.min(y0, (cy.y - cy.R) * s);
    }
    if (x0 < W) out.push({ x: x0 - 8 * s, y: y0 - 8 * s, w: W - x0 + 8 * s, h: H - y0 + 8 * s });
    return out;
  }

  /**
   * Where the caption's box goes (top left, css px): beside its arrow (above, below, left or right, slid along that
   * side), on screen, over nothing of the HUD's. The nearest clear spot wins; the side once chosen is kept while it
   * stays clear, so the caption follows its arrow without hopping.
   */
  private placeCaption(p: Pose, cw: number, ch: number, W: number, H: number, hud: Hud) {
    const A = this.arrowBox(p);
    const keep = [...this.keepOut(hud, W, H), A];
    const g = 6 * this.s, m = 6;
    const acx = A.x + A.w / 2, acy = A.y + A.h / 2;
    const cands: [number, number][] = [];
    for (const f of [0, -0.33, 0.33, -0.66, 0.66, -1, 1]) {
      cands.push([acx - cw / 2 + f * cw, A.y - g - ch]); // above
      cands.push([acx - cw / 2 + f * cw, A.y + A.h + g]); // below
      cands.push([A.x - g - cw, acy - ch / 2 + f * ch]); // left
      cands.push([A.x + A.w + g, acy - ch / 2 + f * ch]); // right
    }
    const score = (i: number) => {
      const [cx, cy0] = cands[i];
      const x = Math.min(W - cw - m, Math.max(m, cx)), y = Math.min(H - ch - m, Math.max(m, cy0));
      const r = { x: x - 3, y: y - 3, w: cw + 6, h: ch + 6 };
      let hit = 0;
      for (const k of keep) hit += overlapArea(r, k);
      return { x, y, hit, d: Math.hypot(x + cw / 2 - acx, y + ch / 2 - acy) };
    };
    let best = -1, bs = { x: 0, y: 0, hit: Infinity, d: Infinity };
    for (let i = 0; i < cands.length; i++) {
      const sc = score(i);
      if (sc.hit < bs.hit - 1 || (Math.abs(sc.hit - bs.hit) <= 1 && sc.d < bs.d)) {
        best = i;
        bs = sc;
      }
    }
    if (this.side >= 0) {
      const cur = score(this.side);
      if (cur.hit <= 1 && cur.d < bs.d + 60 * this.s) return cur;
    }
    this.side = best;
    return bs;
  }

  /** set the pointer: tip on (x, y), lifted pointers back off along their own axis */
  private pose(p: Pose, dt: number) {
    const k = this.s * SIZE;
    const lift = 1 - p.press;
    // left-hand gestures are pointed at from the upper left, right-hand ones from the upper right
    const want = p.ang ?? (p.right ? 2.05 : 1.09);
    this.ang += (want - this.ang) * Math.min(1, dt * 10);
    const idle = Math.sin(performance.now() * 0.006) * 0.12 * lift;
    this.root.position.set(p.x, -p.y, 2200);
    this.arm.rotation.z = -this.ang;
    // pressed: the tip on the glass, the cartouche squashed along its axis and the wings flexed wide
    const back = (lift * 0.85 + idle) * 9;
    this.mesh!.position.x = -this.tip - back;
    this.arm.scale.set(k * (1 - p.press * 0.1), k * (1 + p.press * 0.08), k);
    this.mat!.opacity = this.fade;
    this.mat!.emissiveIntensity = 0.15 + p.press * 0.35;
  }

  private burst(p: Pose, n: number) {
    const s = this.s;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      this.fx.emit({ x: p.x / s, y: p.y / s, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, drag: 4, life: 0.4 + Math.random() * 0.2, size: 1, c0: GILT[6], c1: GILT[3], flick: 0.35 });
    }
  }

  private finish() {
    this.finished = true;
    this.running = false;
    this.title.style.opacity = '0';
    UiLayout.clear('tutor');
    markSeen();
    this.dispose();
  }

  dispose() {
    UiLayout.clear('tutor');
    this.root.removeFromParent();
    this.mat?.dispose();
    void this.scene;
  }
}
