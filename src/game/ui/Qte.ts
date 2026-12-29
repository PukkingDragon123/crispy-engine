// Skill-based QTEs in the UI's painted, hand-inked standard (ui/InkPanel: bone key caps,
// a leather gauge well, inked metal rings lit from the upper left, Alagard type), drawn at
// device resolution on their own overlay canvas and scaled with the rest of the UI
// (uiScale). One visual language for every prompt:
//   ring      a gold ring closes on a notched bone sight ring; press as they meet
//             (perfect at RING_PERFECT of the duration, so callers can sync a blow)
//   bar       a needle sweeps a gauge; press inside the gold (perfect on the bright notch)
//   mash / sequence / balance   kept for their callers, same frame and ink
// Feedback: PERFECT / GOOD / MISS slam in as Alagard stamps with a burst of brass
// glints and a sound; a perfect also gets a short slow-motion kiss (hit-stop).
// All QTEs run on real time (unaffected by slow motion) and resolve to
// 'perfect' | 'good' | 'fail'.
// A spec may carry `at` (a world point, or a getter for a moving threat): the
// prompt then floats over that threat on screen (clamped inside the screen)
// instead of sitting at the centre; `anchor` reports where it is drawn so the
// touch layer can put its Alagard line under it.
// QUICK prompts (`quick()`): a small optional ring that never blocks anything.
// It does not occupy `active` (dodges and other QTEs still fire), listens for an
// input ACTION (keyboard or the touch layer), or a tap on the prompt itself, and
// quietly resolves 'skip' when ignored or when a full QTE takes the screen.
import type { Input, Action } from '../../engine/Input';
import type { AudioEngine } from '../../engine/audio/AudioEngine';
import { isTouchDevice } from './TouchControls';
import { drawPanel, glint, inkKey, panel, uiK, uiScale, type Panel } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { pixelText } from './HudSprites';
import { PAL, RAMP, TYPE_COL, css } from './kit/Palette';

export type QteResult = 'perfect' | 'good' | 'fail';
export type QuickResult = QteResult | 'skip';
type P3 = { x: number; y: number; z: number };
/** where the threat is: a world point or a getter (null = fall back to the centre) */
export type QteAt = P3 | (() => P3 | null | undefined);
export type QteSpec = (
  | { kind: 'ring'; key?: string; /** other keys that also count */ alt?: string[]; label?: string; duration?: number }
  | { kind: 'mash'; key?: string; label?: string; duration?: number; target?: number }
  | { kind: 'sequence'; keys: string[]; label?: string; duration?: number }
  | { kind: 'balance'; label?: string; duration?: number; drift?: number }
  | { kind: 'bar'; key?: string; label?: string; speed?: number; width?: number; /** real seconds before it counts as a miss (default: waits) */ duration?: number; /** start phase (rad) of the sweep */ phase?: number }
) & { at?: QteAt; /** no slow-motion kiss on a perfect */ noKiss?: boolean };

export interface QuickSpec {
  /** the input action that answers it (e.g. 'skill1', 'grenade', 'interact') */
  action: Action;
  label?: string;
  /** real seconds the ring takes to close (perfect at RING_PERFECT of it) */
  duration?: number;
  at?: QteAt;
  /** ring tint: 'gold' (default) or 'jade' */
  tone?: 'gold' | 'jade';
}

interface Active {
  spec: QteSpec;
  t: number;
  resolve: (r: QteResult) => void;
  state: any;
  done?: { r: QteResult; t: number };
}
interface Quick {
  spec: QuickSpec;
  t: number;
  resolve: (r: QuickResult) => void;
  done?: { r: QuickResult; t: number };
  x: number;
  y: number;
  tapped: boolean;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  col: string;
  s: number;
}

/** on touch a key cap only stays where it names a direction (swipe sequences, the balance sides) */
const TOUCH_WORD: Record<string, string> = { W: 'UP', A: 'LEFT', S: 'DOWN', D: 'RIGHT' };
const KEYNAME: Record<string, string> = { KeyW: 'W', KeyA: 'A', KeyS: 'S', KeyD: 'D', Space: 'SPACE', KeyZ: 'Z', KeyF: 'F', KeyE: 'E', Mouse0: 'LMB', KeyQ: 'Q', KeyR: 'R', KeyT: 'T', KeyG: 'G', KeyC: 'C', KeyX: 'X', Enter: 'ENTER' };

// ink and metal (the pixel UI palette)
const INK = css(PAL.ink);
const BONE = css(PAL.bone.l);
const BONE_D = css(PAL.bone.d);
const GOLD = css(PAL.gold.m);
const GOLD_H = css(RAMP.gilt[5]);
const GOLD_D = css(RAMP.gilt[2]);
const JADE = TYPE_COL.jade;
const JADE_H = css(RAMP.turquoise[6]);
const RED = css(PAL.blood.m);

/** the angular outline every QTE ring follows (no circles in the UI, docs/STYLE.md): the kit's chamfered square
 *  (tools/blender/ui_kit.py g_chamf), flats on the axes; a radius multiplier by angle */
const CHAMF = 1 - Math.tan((9 * Math.PI) / 48);
function chamf(a: number) {
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  return 1 / Math.max(c, s, (c + s) / (2 - CHAMF));
}
/** a stretch of that outline from angle a0 to a1 (as ctx.arc would run), half-width rr */
function cutArc(c: CanvasRenderingContext2D, x: number, y: number, rr: number, a0: number, a1: number) {
  const n = Math.max(2, Math.ceil((a1 - a0) / (Math.PI / 48)));
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n, g = rr * chamf(a);
    if (i) c.lineTo(x + Math.cos(a) * g, y + Math.sin(a) * g);
    else c.moveTo(x + Math.cos(a) * g, y + Math.sin(a) * g);
  }
}
const RES_COL: Record<QteResult, [string, string]> = { perfect: [GOLD_H, GOLD], good: [JADE_H, JADE], fail: ['#ff9a80', RED] };
const RES_WORD: Record<QteResult, string> = { perfect: 'PERFECT', good: 'GOOD', fail: 'MISS' };

/** ring geometry (QTE px): the closing ring starts at R0 and meets the sight ring RT at RING_PERFECT */
const R0 = 46, RT = 15;
const QR0 = 30, QRT = 10;
/** the four arcs of a sight ring, gapped on the diagonals (canvas angles, 0..2pi) */
const GAP = 0.13;
const SIGHT: [number, number][] = [
  [0, Math.PI / 4 - GAP],
  [Math.PI / 4 + GAP, (3 * Math.PI) / 4 - GAP],
  [(3 * Math.PI) / 4 + GAP, (5 * Math.PI) / 4 - GAP],
  [(5 * Math.PI) / 4 + GAP, (7 * Math.PI) / 4 - GAP],
  [(7 * Math.PI) / 4 + GAP, Math.PI * 2],
];
const WHOLE: [number, number][] = [[0, Math.PI * 2]];

export class Qte {
  /** the live QTE layer of the running scene (skills and set pieces reach it here) */
  static current: Qte | null = null;
  /** fraction of a ring's duration at which the closing ring sits exactly on the sight */
  static readonly RING_PERFECT = 0.8;

  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  active: Active | null = null;
  /** the optional quick prompt (never blocks) */
  quickActive: Quick | null = null;
  /** css px per UI px */
  private scale = 2;
  /** device px per UI px */
  private K = 2;
  /** the canvas in UI px */
  private W = 0;
  private H = 0;
  private touch = isTouchDevice();
  /** world -> screen (css px); defaults to the run HUD's projector */
  project: ((p: P3) => { x: number; y: number; visible: boolean; behind?: boolean }) | null = null;
  /** where the live prompt is drawn when it follows a threat (css px: centre and the bottom of the prompt) */
  anchor: { x: number; y: number; bottom: number } | null = null;
  private ax = 0;
  private ay = 0;
  private anchored = false;
  private sparks: Spark[] = [];
  private flashes: { x: number; y: number; t: number; col: string; r: number }[] = [];
  private jadeKeys = new Map<string, Panel>();
  private time = 0;
  private onResize = () => this.resize();
  private onTouch = (e: TouchEvent) => {
    const q = this.quickActive;
    if (!q || q.done) return;
    for (const t of Array.from(e.changedTouches)) {
      const dx = t.clientX - q.x * this.scale, dy = t.clientY - q.y * this.scale;
      if (Math.hypot(dx, dy) < QR0 * this.scale * 1.6) q.tapped = true;
    }
  };

  constructor(parent: HTMLElement, private input: Input, private audio: AudioEngine) {
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6';
    parent.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.resize();
    window.addEventListener('resize', this.onResize);
    window.addEventListener('touchstart', this.onTouch, { passive: true });
    Qte.current = this;
  }
  resize() {
    this.scale = uiScale();
    this.W = Math.ceil(window.innerWidth / this.scale);
    this.H = Math.ceil(window.innerHeight / this.scale);
    let K = uiK(this.scale);
    if (this.W * this.H * K * K > 4.2e6) K = Math.sqrt(4.2e6 / (this.W * this.H));
    this.K = K;
    this.canvas.width = Math.ceil(this.W * K);
    this.canvas.height = Math.ceil(this.H * K);
  }

  /** real seconds from the start of a ring of this duration to its perfect moment */
  static ringPerfect(duration = 1.15) {
    return duration * Qte.RING_PERFECT;
  }

  run(spec: QteSpec): Promise<QteResult> {
    this.active?.resolve('fail');
    // a full QTE owns the screen: the optional prompt bows out
    if (this.quickActive && !this.quickActive.done) this.endQuick('skip');
    return new Promise((resolve) => {
      const st: any = {};
      if (spec.kind === 'mash') st.fill = 0;
      if (spec.kind === 'sequence') st.i = 0;
      if (spec.kind === 'balance') {
        st.x = 0;
        st.v = 0;
        st.inside = 0;
      }
      if (spec.kind === 'bar') st.x = 0;
      this.active = { spec, t: 0, resolve, state: st };
      this.anchored = false;
      this.audio.play('qte_prompt', { volume: 0.6 });
    });
  }

  /**
   * Offer an optional quick ring. Never blocks: ignored (or pushed aside by a full
   * QTE) it resolves 'skip' without a sound. A newer offer replaces an older one.
   */
  quick(spec: QuickSpec): Promise<QuickResult> {
    if (this.quickActive && !this.quickActive.done) this.endQuick('skip');
    if (this.active && !this.active.done) return Promise.resolve('skip');
    return new Promise((resolve) => {
      this.quickActive = { spec, t: 0, resolve, x: -999, y: -999, tapped: false };
      this.audio.play('qte_prompt', { volume: 0.3, pitch: 1.35 });
    });
  }

  /** drop the live prompt without a verdict (resolves 'fail', no sound, nothing drawn) */
  cancel() {
    const a = this.active;
    this.active = null;
    if (a && !a.done) a.resolve('fail');
  }

  /** is a quick prompt waiting on this action right now (callers may swallow that press) */
  quickWants(action: Action) {
    const q = this.quickActive;
    return !!q && !q.done && q.spec.action === action;
  }
  private eaten: { action: Action; time: number } | null = null;
  /** did a quick prompt take this action's press this frame (so the caller must not act on it too) */
  ate(action: Action) {
    return !!this.eaten && this.eaten.action === action && this.eaten.time === this.time;
  }

  private pressed(code: string) {
    return this.input.wasPressed(code);
  }

  private kiss() {
    const eng = (window as any).__engine;
    if (eng?.hitStop && !eng.paused) eng.hitStop(0.11, 0.07);
  }

  private finish(r: QteResult) {
    const a = this.active!;
    if (a.done) return;
    a.done = { r, t: 0 };
    this.audio.play(r === 'perfect' ? 'qte_perfect' : r === 'good' ? 'qte_good' : 'qte_fail', { volume: 0.7 });
    if (r === 'perfect' && !a.spec.noKiss) this.kiss();
    this.burst(this.ax, this.ay, r, 1);
    a.resolve(r);
  }

  private endQuick(r: QuickResult) {
    const q = this.quickActive!;
    if (q.done) return;
    q.done = { r, t: 0 };
    if (r !== 'skip') {
      this.audio.play(r === 'perfect' ? 'qte_perfect' : r === 'good' ? 'qte_good' : 'qte_fail', { volume: r === 'fail' ? 0.35 : 0.55, pitch: 1.12 });
      if (r === 'perfect') this.kiss();
      this.burst(q.x, q.y, r, 0.6);
    }
    q.resolve(r);
  }

  update(rdt: number) {
    const c = this.ctx;
    const W = this.W, H = this.H;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.setTransform(this.K, 0, 0, this.K, 0, 0);
    c.imageSmoothingEnabled = false;
    this.time += rdt;
    this.updateQuick(rdt, W, H);
    this.drawSparks(rdt);
    this.drawHold(W, H);
    const a = this.active;
    if (!a) {
      this.anchor = null;
      return;
    }
    a.t += rdt;
    const [cx, cy] = this.place(a, W, H, rdt);
    if (a.done) {
      a.done.t += rdt;
      this.stamp(RES_WORD[a.done.r], cx, cy - 8, a.done.r, a.done.t, 1);
      if (a.done.t > 0.62) this.active = null;
      return;
    }
    const s = a.spec;
    if (s.label) this.text(s.label, cx, cy - (s.kind === 'ring' ? R0 + 14 : 30), BONE, 16);
    switch (s.kind) {
      case 'ring': {
        const dur = s.duration ?? 1.15;
        const key = s.key ?? 'KeyZ';
        const k = a.t / dur;
        const r = this.ringR(k, R0, RT);
        this.drawRing(cx, cy, k, r, RT, R0, 'gold', 1);
        this.keycap(KEYNAME[key] ?? key, cx, cy);
        const err = Math.abs(r - RT);
        const hit = this.pressed(key) || (key === 'KeyZ' && this.pressed('Mouse0')) || !!s.alt?.some((q) => this.pressed(q));
        if (hit) this.finish(err < 3.2 ? 'perfect' : err < 8 ? 'good' : 'fail');
        else if (a.t > dur) this.finish('fail');
        break;
      }
      case 'mash': {
        const dur = s.duration ?? 2.2;
        const key = s.key ?? 'Space';
        const target = s.target ?? 14;
        if (this.pressed(key)) {
          a.state.fill += 1;
          a.state.kick = 1;
          this.audio.play('ui_click', { volume: 0.25, pitch: 1 + a.state.fill * 0.03 });
          this.sparkle(cx + (Math.random() - 0.5) * 60, cy + 15, GOLD_H, 2);
        }
        a.state.kick = Math.max(0, (a.state.kick ?? 0) - rdt * 8);
        a.state.fill = Math.max(0, a.state.fill - rdt * 2.2);
        const f = Math.min(1, a.state.fill / target);
        this.gauge(cx - 52, cy + 12, 104, 7, f, f > 0.99 ? GOLD_H : GOLD, 1 - a.t / dur);
        this.keycap(KEYNAME[key] ?? key, cx, cy - 6, 1 + a.state.kick * 0.25);
        this.text('MASH', cx, cy + 22, BONE_D, 16);
        if (f >= 1) this.finish(a.t < dur * 0.6 ? 'perfect' : 'good');
        else if (a.t > dur) this.finish(f > 0.7 ? 'good' : 'fail');
        break;
      }
      case 'sequence': {
        const dur = s.duration ?? 2.6;
        const keys = s.keys;
        const step = 19;
        const w = keys.length * step;
        keys.forEach((k, i) => {
          const x = cx - w / 2 + i * step + step / 2;
          const doneK = i < a.state.i, cur = i === a.state.i;
          this.keycap(KEYNAME[k] ?? k, x, cy + (cur ? Math.round(Math.sin(this.time * 14)) : 0), cur ? 1.15 : 0.9, doneK ? 'done' : cur ? 'live' : 'idle');
        });
        this.gauge(cx - w / 2, cy + 13, w, 4, 1 - a.t / dur, BONE_D);
        for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyF', 'KeyE', 'KeyQ']) {
          if (!this.pressed(code)) continue;
          if (code === keys[a.state.i]) {
            a.state.i++;
            this.audio.play('ui_click', { volume: 0.4, pitch: 1 + a.state.i * 0.08 });
            this.sparkle(cx - w / 2 + (a.state.i - 0.5) * step, cy, JADE_H, 6);
            if (a.state.i >= keys.length) this.finish(a.t < dur * 0.55 ? 'perfect' : 'good');
          } else this.finish('fail');
          break;
        }
        if (!a.done && a.t > dur) this.finish('fail');
        break;
      }
      case 'balance': {
        const dur = s.duration ?? 3.5;
        const st = a.state;
        const drift = s.drift ?? 1.4;
        st.v += (Math.sin(a.t * 2.3) * 0.8 + Math.sin(a.t * 5.1) * 0.4) * drift * rdt;
        if (this.input.isDown('KeyA') || this.input.isDown('ArrowLeft')) st.v -= 2.6 * rdt;
        if (this.input.isDown('KeyD') || this.input.isDown('ArrowRight')) st.v += 2.6 * rdt;
        st.v *= Math.exp(-1.2 * rdt);
        st.x = Math.max(-1, Math.min(1, st.x + st.v * rdt));
        if (Math.abs(st.x) < 0.22) st.inside += rdt;
        const w = 110;
        this.track(cx, cy, w, 0.22, 0.08, (st.x + 1) / 2, Math.abs(st.x) < 0.22);
        this.keycap('A', cx - w / 2 - 15, cy);
        this.keycap('D', cx + w / 2 + 15, cy);
        this.gauge(cx - w / 2, cy + 12, w, 4, 1 - a.t / dur, BONE_D);
        if (Math.abs(st.x) >= 0.999) this.finish('fail');
        else if (a.t > dur) this.finish(st.inside / dur > 0.8 ? 'perfect' : st.inside / dur > 0.5 ? 'good' : 'fail');
        break;
      }
      case 'bar': {
        const sp = s.speed ?? 1.4;
        const width = s.width ?? 0.14;
        const key = s.key ?? 'Mouse0';
        const x = (Math.sin(a.t * sp * Math.PI + (s.phase ?? 0)) + 1) / 2;
        a.state.x = x;
        const w = 124;
        const sweet = 0.5;
        const e = Math.abs(x - sweet);
        this.track(cx, cy, w, width, width * 0.35, x, e < width);
        if (s.duration) this.gauge(cx - w / 2, cy + 10, w, 2, 1 - a.t / s.duration, BONE_D);
        this.keycap(KEYNAME[key] ?? key, cx, cy + (s.duration ? 25 : 20));
        if (this.pressed(key) || (key === 'Mouse0' && this.pressed('Space'))) this.finish(e < width * 0.35 ? 'perfect' : e < width ? 'good' : 'fail');
        else if (s.duration && a.t > s.duration) this.finish('fail');
        break;
      }
    }
  }

  // ------------------------------------------------------------------ the quick lane
  /**
   * Hold-to-skip for cinematics: set `hold` each frame while the skip key is held
   * (k = 0..1 filled); a small ink-framed gauge with an Alagard line fills in the lower right.
   */
  hold: { label: string; k: number } | null = null;
  private drawHold(W: number, H: number) {
    const h = this.hold;
    if (!h) return;
    const w = 64, x = W - w - 14, y = H - 22;
    this.text(h.label, x + w / 2, y - 21, BONE, 16);
    this.gauge(x, y, w, 4, h.k, h.k >= 1 ? GOLD_H : GOLD);
  }

  private updateQuick(rdt: number, W: number, H: number) {
    const q = this.quickActive;
    if (!q) return;
    q.t += rdt;
    // where: over its anchor (or low right of centre), clamped on screen
    let tx = W * 0.5 + 64, ty = H * 0.58;
    const at = q.spec.at;
    if (at) {
      const w = typeof at === 'function' ? at() : at;
      const proj = this.project ?? (window as any).__engine?.current?.hud?.project;
      const p = w && proj ? proj(w) : null;
      if (p && p.visible && !p.behind) {
        tx = p.x / this.scale;
        ty = p.y / this.scale;
      }
    }
    tx = Math.max(QR0 + 8, Math.min(W - QR0 - 8, tx));
    ty = Math.max(QR0 + 24, Math.min(H - QR0 - 20, ty));
    if (q.x < -900) {
      q.x = tx;
      q.y = ty;
    } else if (!q.done) {
      const f = Math.min(1, rdt * 12);
      q.x += (tx - q.x) * f;
      q.y += (ty - q.y) * f;
    }
    const cx = Math.round(q.x), cy = Math.round(q.y);
    if (q.done) {
      q.done.t += rdt;
      if (q.done.r !== 'skip') this.stamp(q.done.r === 'perfect' ? 'EMPOWERED' : q.done.r === 'good' ? 'GOOD' : 'MISS', cx, cy - 6, q.done.r, q.done.t, 0.5);
      else {
        // ignored: the ring just thins away
        const k = 1 - q.done.t / 0.25;
        if (k > 0) this.drawRing(cx, cy, 1, QRT * 0.5, QRT, QR0, q.spec.tone ?? 'gold', k * 0.6);
      }
      if (q.done.t > (q.done.r === 'skip' ? 0.25 : 0.5)) this.quickActive = null;
      return;
    }
    const dur = q.spec.duration ?? 0.8;
    const k = q.t / dur;
    const r = this.ringR(k, QR0, QRT);
    const fadeIn = Math.min(1, q.t / 0.1);
    this.drawRing(cx, cy, k, r, QRT, QR0, q.spec.tone ?? 'gold', fadeIn);
    if (q.spec.label) {
      this.ctx.globalAlpha = fadeIn;
      this.text(q.spec.label, cx, cy - QR0 - 12, BONE, 16);
      this.ctx.globalAlpha = 1;
    }
    // the key that answers it, small in the middle of the sight (touch: tap the ring itself)
    const code = this.input.bindings[q.spec.action]?.[0];
    if (code) {
      this.ctx.globalAlpha = fadeIn;
      this.keycap(KEYNAME[code] ?? code.replace(/^Key|^Digit/, ''), cx, cy, 0.85);
      this.ctx.globalAlpha = 1;
    }
    const hit = this.input.hit(q.spec.action) || q.tapped;
    q.tapped = false;
    if (hit) {
      this.eaten = { action: q.spec.action, time: this.time };
      const err = Math.abs(r - QRT);
      this.endQuick(err < 2.6 ? 'perfect' : err < 6.5 ? 'good' : 'fail');
    } else if (q.t > dur) this.endQuick('skip');
  }

  // ------------------------------------------------------------------ placing
  /** the prompt's centre (QTE px): over the threat when the spec has `at`, else lower-centre */
  private place(a: Active, W: number, H: number, rdt: number): [number, number] {
    const at = a.spec.at;
    let tx = W / 2, ty = H * 0.62;
    if (at) {
      const w = typeof at === 'function' ? at() : at;
      const proj = this.project ?? (window as any).__engine?.current?.hud?.project;
      const p = w && proj ? proj(w) : null;
      if (p && p.visible && !p.behind) {
        const k = a.spec.kind;
        const hw = k === 'balance' ? 80 : k === 'bar' ? 66 : k === 'sequence' ? (a.spec as { keys: string[] }).keys.length * 10 + 6 : R0 + 4;
        tx = Math.max(hw + 4, Math.min(W - hw - 4, p.x / this.scale));
        ty = Math.max(R0 + 30, Math.min(H - R0 - 10, p.y / this.scale - 18));
      }
    }
    // glide (a moving threat drags the prompt smoothly; the first frame snaps)
    if (!this.anchored) {
      this.ax = tx;
      this.ay = ty;
      this.anchored = true;
    } else if (!a.done) {
      const f = Math.min(1, rdt * 14);
      this.ax += (tx - this.ax) * f;
      this.ay += (ty - this.ay) * f;
    }
    const cx = Math.round(this.ax), cy = Math.round(this.ay);
    this.anchor = at ? { x: cx * this.scale, y: cy * this.scale, bottom: (cy + 30) * this.scale } : null;
    return [cx, cy];
  }

  // ------------------------------------------------------------------ the drawing kit
  /** the closing ring's radius at progress k: meets the sight ring at RING_PERFECT, keeps shrinking after */
  private ringR(k: number, r0: number, rt: number) {
    return Math.max(2, r0 + (rt - r0) * (k / Qte.RING_PERFECT));
  }

  /**
   * A ring as a physical object, inked by hand: its shadow dropped down-right, an ink rule heavier on the shadow side,
   * a metal band lit from the upper left (a bright lip up there, a shaded one down here). `notch` gaps it on the
   * diagonals and sets four ticks pointing in: a gunsight. `ink` false: a bare painted line (glows, afterimages).
   */
  private ring(x: number, y: number, r: number, w: number, col: string, notch: boolean, ink = true) {
    const c = this.ctx;
    const a = c.globalAlpha;
    const segs = notch ? SIGHT : WHOLE;
    const arcs = (rr: number, lw: number, style: string, from = 0, to = Math.PI * 2, ox = 0, oy = 0) => {
      c.lineWidth = lw;
      c.strokeStyle = style;
      for (const [s0, s1] of segs) {
        const a0 = Math.max(s0, from), a1 = Math.min(s1, to);
        if (a1 <= a0) continue;
        c.beginPath();
        cutArc(c, x + ox, y + oy, Math.max(0.5, rr), a0, a1);
        c.stroke();
      }
    };
    c.lineCap = notch ? 'round' : 'butt';
    if (!ink) {
      arcs(r, w, col);
      return;
    }
    c.globalAlpha = a * 0.4;
    arcs(r, w + 1.6, INK, 0, Math.PI * 2, 0.7, 1.3);
    c.globalAlpha = a;
    arcs(r, w + 1.5, INK);
    arcs(r + 0.15, w + 2.3, INK, 0.05 * Math.PI, 0.62 * Math.PI);
    arcs(r, w, col);
    if (w >= 1.5) {
      arcs(r + w * 0.2, w * 0.42, lighterOf(col), 1.02 * Math.PI, 1.62 * Math.PI);
      arcs(r - w * 0.2, w * 0.42, shadeOf(col), 0.04 * Math.PI, 0.6 * Math.PI);
    }
    if (notch) {
      c.lineCap = 'round';
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const r0 = r - w / 2 - 0.6, r1 = r - w / 2 - 4;
        c.beginPath();
        c.moveTo(x + dx * r0, y + dy * r0);
        c.lineTo(x + dx * r1, y + dy * r1);
        c.lineWidth = 2.4;
        c.strokeStyle = INK;
        c.stroke();
        c.lineWidth = 1;
        c.strokeStyle = col;
        c.stroke();
      }
    }
    c.lineCap = 'butt';
  }

  /** the kit's coin rim as the sight ring, its band centred on radius r (false until the bake is in) */
  private sight(cx: number, cy: number, r: number) {
    const D = 96;
    const p = KitBake.medal('coin', D, this.K * 0.5);
    if (!p) return false;
    const c = this.ctx;
    const s = (2 * r) / 0.9 / D;
    c.save();
    c.translate(cx, cy);
    c.scale(s, s);
    drawKit(c, p, -D / 2, -D / 2);
    c.restore();
    return true;
  }

  /** the timing ring: notched sight ring + the closing ring with a short afterimage trail */
  private drawRing(cx: number, cy: number, k: number, r: number, rt: number, r0: number, tone: 'gold' | 'jade', alpha: number) {
    const c = this.ctx;
    c.globalAlpha = alpha;
    const near = 1 - Math.min(1, Math.abs(r - rt) / (r0 - rt));
    const hot = tone === 'jade' ? JADE_H : GOLD_H;
    const mid = tone === 'jade' ? JADE : GOLD;
    // the sight: the kit's carved gilt coin rim (scalloped, studded; the inked sight until it loads); it glows as
    // the ring arrives
    if (!this.sight(cx, cy, rt)) this.ring(cx, cy, rt, 2, near > 0.82 ? hot : BONE, true);
    else if (near > 0.82) {
      c.globalAlpha = alpha * 0.8;
      this.ring(cx, cy, rt, 1.2, hot, false, false);
      c.globalAlpha = alpha;
    }
    if (near > 0.6) {
      c.globalAlpha = alpha * (near - 0.6) * 1.6;
      this.ring(cx, cy, rt + 3, 1.2, mid, false, false);
      c.globalAlpha = alpha;
    }
    // the closing ring: the kit's braided gilt lasso drawing in (a faint trail of it behind), flaring as it
    // meets the sight; the inked line only until the kit is in
    const lasso = (rr: number, a: number, glow = false) => {
      const D = 112;
      const p = KitBake.piece('ring_rope', D, D, this.K * 0.5);
      if (!p) return false;
      // (the bake's square holds the braid's outer edge: the rope's centre line sits at 0.1 / 0.1101 of the half width)
      const s = rr / ((D / 2) * (0.1 / 0.1101));
      c.save();
      c.globalAlpha = a;
      if (glow) c.globalCompositeOperation = 'lighter';
      c.translate(cx, cy);
      c.rotate(k * 1.4);
      c.scale(s, s);
      drawKit(c, p, -D / 2, -D / 2);
      c.restore();
      return true;
    };
    for (let i = 2; i >= 1; i--) {
      const rr = r + i * 2.5 * (1 - Math.min(1, k));
      if (rr <= 2) continue;
      if (!lasso(rr, alpha * (0.16 / i))) {
        c.globalAlpha = alpha * (0.22 / i);
        this.ring(cx, cy, rr, 1.2, mid, false, false);
      }
    }
    c.globalAlpha = alpha;
    if (lasso(r, alpha)) {
      if (k >= Qte.RING_PERFECT - 0.1) lasso(r, alpha * 0.45 * near, true);
    } else {
      const col = k < 0.45 ? BONE_D : k < Qte.RING_PERFECT - 0.1 ? mid : hot;
      this.ring(cx, cy, r, 2, col, false);
    }
    c.globalAlpha = 1;
  }

  /** a gauge track with a gold zone, the bright perfect notch and a sweeping needle */
  private track(cx: number, cy: number, w: number, zone: number, perfect: number, x: number, inside: boolean) {
    const c = this.ctx;
    const x0 = Math.round(cx - w / 2), y0 = cy - 5;
    // the well: a painted leather strap (its own soft shadow), ticks every tenth
    // the well: the kit's walnut plaque (a Blender kit bake; the painted strap until it loads), ticks every tenth
    const pl = KitBake.strip('plq', w + 32, 18, this.K);
    if (pl) drawKit(c, pl, x0 - 16, y0 - 4);
    else drawPanel(c, panel('leather', w + 8, 18, this.K, { seed: 6, r: 5 }), x0 - 4, y0 - 4);
    c.strokeStyle = 'rgba(26,14,6,0.65)';
    c.lineWidth = 0.8;
    c.beginPath();
    for (let i = 1; i < 10; i++) {
      const tx = x0 + (w * i) / 10;
      c.moveTo(tx, y0 + 7);
      c.lineTo(tx, y0 + 10);
    }
    c.stroke();
    // the gold zone (a lit enamel inlay with an inked rim) and its bright heart
    const gz0 = x0 + (0.5 - zone) * w, gz1 = x0 + (0.5 + zone) * w;
    const g = c.createLinearGradient(0, y0, 0, y0 + 10);
    g.addColorStop(0, GOLD_H);
    g.addColorStop(0.35, GOLD);
    g.addColorStop(1, GOLD_D);
    chamfered(c, gz0, y0 + 0.5, gz1 - gz0, 9, 2);
    c.fillStyle = g;
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = INK;
    c.stroke();
    const pz0 = x0 + (0.5 - perfect) * w, pz1 = Math.max(pz0 + 2, x0 + (0.5 + perfect) * w);
    chamfered(c, pz0, y0 + 1.5, pz1 - pz0, 7, 1.5);
    c.fillStyle = inside ? '#fffbe0' : GOLD_H;
    c.fill();
    // the needle: an inked bone blade with an arrow head over the track, its shadow down-right
    const nx = x0 + x * w;
    const blade = () => {
      c.beginPath();
      c.moveTo(nx - 4.5, y0 - 8);
      c.lineTo(nx + 4.5, y0 - 8);
      c.lineTo(nx + 1.6, y0 - 4);
      c.lineTo(nx + 1.6, y0 + 11);
      c.quadraticCurveTo(nx, y0 + 13.5, nx - 1.6, y0 + 11);
      c.lineTo(nx - 1.6, y0 - 4);
      c.closePath();
    };
    c.save();
    c.translate(0.8, 1.3);
    blade();
    c.fillStyle = 'rgba(26,14,6,0.4)';
    c.fill();
    c.restore();
    blade();
    c.fillStyle = inside ? '#ffffff' : BONE;
    c.fill();
    c.lineJoin = 'round';
    c.lineWidth = 1.1;
    c.strokeStyle = INK;
    c.stroke();
    c.lineWidth = 0.9;
    c.strokeStyle = inside ? GOLD_H : BONE_D;
    c.beginPath();
    c.moveTo(nx + 0.7, y0 - 4.5);
    c.lineTo(nx + 0.7, y0 + 10.5);
    c.stroke();
  }

  /** a thin inked fill bar (timers, mash) */
  private gauge(x: number, y: number, w: number, h: number, f: number, col: string, timer = -1) {
    const c = this.ctx;
    const r = Math.min(3, h / 2 + 1);
    chamfered(c, x - 1, y - 1, w + 2, h + 2, r);
    c.fillStyle = '#2e1a0c';
    c.fill();
    c.lineWidth = 1;
    c.strokeStyle = INK;
    c.stroke();
    const fw = w * Math.max(0, Math.min(1, f));
    if (fw > 0.4) {
      const g = c.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, lighterOf(col));
      g.addColorStop(0.45, col);
      g.addColorStop(1, shadeOf(col));
      chamfered(c, x, y, fw, h, Math.max(0.5, r - 1));
      c.fillStyle = g;
      c.fill();
    }
    if (timer >= 0) {
      c.lineWidth = 1;
      c.strokeStyle = BONE_D;
      c.beginPath();
      c.moveTo(x, y + h + 2.5);
      c.lineTo(x + w * Math.max(0, Math.min(1, timer)), y + h + 2.5);
      c.stroke();
    }
  }

  /** a bone key cap (InkPanel): lit while it waits on you, sunk when it is not yet its turn, jade once answered */
  private keycap(t: string, x: number, y: number, s = 1, mode: 'live' | 'idle' | 'done' = 'live') {
    if (this.touch) {
      // the touch layer's Alagard line says what to do; keys mean nothing on glass
      const w = TOUCH_WORD[t];
      if (!w) return;
      t = w;
    }
    // (painted at the resolution it shows at: a key that swells while mashed gets the finer cap)
    let p = inkKey(t, this.K * (s > 1.02 ? 1.3 : 1), mode === 'live');
    if (mode === 'done') p = this.jade(p, t);
    const c = this.ctx;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    drawPanel(c, p, -p.w / 2, -p.h / 2, mode === 'idle' ? 0.6 : 1);
    c.restore();
  }
  private jade(p: Panel, t: string) {
    const ck = t + '|' + p.k;
    let j = this.jadeKeys.get(ck);
    if (!j) {
      const cv = document.createElement('canvas');
      cv.width = p.cv.width;
      cv.height = p.cv.height;
      const g = cv.getContext('2d')!;
      g.drawImage(p.cv, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(60, 190, 150, 0.4)';
      g.fillRect(0, 0, cv.width, cv.height);
      j = { ...p, cv };
      this.jadeKeys.set(ck, j);
      if (this.jadeKeys.size > 64) this.jadeKeys.delete(this.jadeKeys.keys().next().value!);
    }
    return j;
  }

  /** Alagard with an ink outline, centred on x, its top at y */
  private text(t: string, x: number, y: number, col: string, size = 16) {
    pixelText(this.ctx, t, x, y, { size, color: col, outline: INK, align: 'center' });
  }

  /** the result word slams down: double size for a beat, then settles; fades out at the end */
  private stamp(word: string, x: number, y: number, r: QteResult, t: number, size: number) {
    const [face] = RES_COL[r];
    const c = this.ctx;
    const k = t < 0.07 ? 2 : t < 0.12 ? 1.5 : 1;
    const a = t > 0.42 ? Math.max(0, 1 - (t - 0.42) / 0.2) : 1;
    const px = size >= 1 ? 32 : 16;
    const shake = r === 'fail' ? Math.sin(t * 60) * (1 - Math.min(1, t * 4)) * 2 : 0;
    c.save();
    c.globalAlpha = a;
    c.translate(x, y + shake);
    c.scale(k, k);
    this.text(word, 0, -px * 0.62, face, px);
    c.restore();
  }

  // ------------------------------------------------------------------ sparks
  private burst(x: number, y: number, r: QteResult, k: number) {
    const [hi, mid] = RES_COL[r];
    const n = Math.round((r === 'perfect' ? 34 : r === 'good' ? 18 : 10) * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      const sp = (r === 'perfect' ? 90 : 60) * (0.5 + Math.random() * 0.8) * (0.6 + 0.4 * k);
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: 0, max: 0.35 + Math.random() * 0.35, col: Math.random() < 0.4 ? hi : mid, s: Math.random() < 0.3 ? 2 : 1 });
    }
    if (r !== 'fail') this.flashes.push({ x, y, t: 0, col: hi, r: (r === 'perfect' ? RT + 4 : RT) * (k < 1 ? 0.7 : 1) });
  }
  private sparkle(x: number, y: number, col: string, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 20 + Math.random() * 40;
      this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 25, life: 0, max: 0.25 + Math.random() * 0.2, col, s: 1 });
    }
  }
  private drawSparks(rdt: number) {
    const c = this.ctx;
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t += rdt;
      const k = f.t / 0.3;
      if (k >= 1) {
        this.flashes.splice(i, 1);
        continue;
      }
      c.globalAlpha = 1 - k;
      this.ring(f.x, f.y, f.r + k * 26, k < 0.4 ? 2 : 1.2, f.col, false, false);
    }
    c.globalAlpha = 1;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.life += rdt;
      if (p.life >= p.max) {
        this.sparks.splice(i, 1);
        continue;
      }
      p.vx *= Math.exp(-3 * rdt);
      p.vy = p.vy * Math.exp(-3 * rdt) + 160 * rdt;
      p.x += p.vx * rdt;
      p.y += p.vy * rdt;
      const fade = p.life / p.max;
      c.globalAlpha = fade > 0.6 ? (1 - fade) / 0.4 : 1;
      glint(c, p.x, p.y, p.s > 1 ? 2.6 : 1.6, p.col);
    }
    c.globalAlpha = 1;
  }

  dispose() {
    this.active?.resolve('fail');
    this.active = null;
    if (this.quickActive && !this.quickActive.done) this.quickActive.resolve('skip');
    this.quickActive = null;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('touchstart', this.onTouch);
    this.canvas.remove();
    if (Qte.current === this) Qte.current = null;
  }
}

/** a well or fill cut with straight 45-degree corners (InkPanel style: no rounded ends in the UI) */
function chamfered(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.lineTo(x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.lineTo(x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.lineTo(x, y + h - r);
  c.lineTo(x, y + r);
  c.closePath();
}

/** one step lighter: the lit face of a band */
function lighterOf(col: string) {
  if (col === GOLD) return GOLD_H;
  if (col === GOLD_H || col === BONE || col === JADE_H) return '#ffffff';
  if (col === JADE) return JADE_H;
  if (col === BONE_D) return BONE;
  if (col === GOLD_D) return GOLD;
  return col;
}
/** one step darker: the shadowed face of a band */
function shadeOf(col: string) {
  if (col === GOLD_H) return GOLD;
  if (col === GOLD) return GOLD_D;
  if (col === JADE_H) return JADE;
  if (col === BONE) return BONE_D;
  if (col === JADE) return '#2f8f7c';
  if (col === BONE_D) return '#8a7656';
  if (col === GOLD_D) return '#5a3a0c';
  return col;
}
