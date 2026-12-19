// The loading screen: a sculpted voxel hourglass turning in a dark void of souls, its sand falling as the
// game loads, with the cartouche track under it (the UI kit's ld_track, modelled in Blender: a lapis register of
// sixteen hieroglyphs that blaze soul-gold one by one, a night-lapis channel where Khepri rolls the sun-stone and
// leaves glowing sand), the caption in 3D gilt kit type over it, and a short tip line underneath. It adopts the boot cover from index.html
// (#boot: plain dark CSS that shows before any script runs), so the first moment hands straight over to the
// 3D hourglass without a flash. The engine raises it again over slow scene builds (see Engine.loader).
//
// The 3D renders in a worker on an OffscreenCanvas, so it keeps turning while the main thread is blocked
// building a scene; where that is not possible it renders here on the main thread instead.
import type { LoadingCover } from '../../engine/Engine';
import type { HourglassView, ProgressMode } from './loading/HourglassView';
import { Box3 } from 'three';
import { text, measure } from './PixelUI';
import { LOADING_LORE } from '../meta/Lore';
import type { MemoryEvent } from './loading/MemoryShards';
import { KitBake, drawKit, type KitPanel } from './kit/KitBake';
import { UiKit } from './kit/UiKit';
import { RAMP, TYPE_COL, css } from './kit/Palette';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

const PLAY_TIPS = [
  'Six chambers, no more. Count your bullets.',
  'Read the tarot before you take your card.',
  'Style pays: flashy kills fatten the bounty.',
  'Thoth trades secrets for news of new beasts.',
  'Fall in the Duat and Anubis weighs your heart.',
  'Sinkholes lead below. Something waits there.',
  'Ruins hide nests, and nests guard chests.',
  'Sand crests roll across the dunes. Ride them.',
  'Pinch fights at your side. Mind his tail.',
];
/** a gameplay tip, then a line of lore (meta/Lore, docs/LORE.md), in turn */
const TIPS = Array.from({ length: Math.max(PLAY_TIPS.length, LOADING_LORE.length) * 2 }, (_, i) => (i % 2 ? LOADING_LORE : PLAY_TIPS)[(i >> 1) % (i % 2 ? LOADING_LORE.length : PLAY_TIPS.length)]);

// ------------------------------------------------------------------ the cartouche track
// All kit bakes, framed alike (KitBake.piece with one rect) so they lie in register: the track; its register with
// the signs blazing (revealed cell by cell as Khepri passes); the glowing sand heaped in its channel (revealed
// behind him). Composited each frame in a small offscreen canvas with a sheen sweep, sparks drawn over it.
const GD = { m: css(RAMP.gilt[3]), l: css(RAMP.gilt[4]), h: css(RAMP.gilt[5]), w: css(RAMP.gilt[6]) };
const SPARK = [GD.l, GD.h, GD.w, css(RAMP.turquoise[5])];
const GRAIN = [css(RAMP.gilt[2]), css(RAMP.gilt[3]), css(RAMP.gilt[4]), css(RAMP.gilt[5])];
/** the track's numbers in kit metres (tools/blender/ui_kit.py LD): the sign register and the channel */
const LD = { x0: -0.8, x1: 0.8, b0: 0.012, b1: 0.084, c0: -0.084, c1: -0.002, cells: 16 };
/** the track's width, the caption's cap height, the gap under the track (UI px) */
const BW = 330, CAP = 11, GAP = 5;

interface Mote { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; g: number }
type Rect = [number, number, number, number];

export class LoadingScreen implements LoadingCover {
  shown = true;
  private gl: HTMLCanvasElement;
  private ui: HTMLCanvasElement;
  private worker: Worker | null = null;
  private local: HourglassView | null = null;
  private localRaf = 0;
  private fellBack = false;
  private ready = false;
  private running = true;
  private value = 0;
  /** the shown fraction (eases after the glass) and the scarab's walk */
  private shownV = 0;
  private walk = 0;
  private motes: Mote[] = [];
  /** device px per UI px of the track canvas */
  private K = 1;
  /** the track's frame (kit metres), each sign's lighting time (s, -1 dark), the completion flare's start */
  private rect: Rect | null = null;
  private litT: number[] = new Array(LD.cells).fill(-1);
  private flareT = -1;
  private hiding = false;
  private comp: HTMLCanvasElement | null = null;
  private lastDraw = 0;
  private uiRaf = 0;
  private label = 'Gathering souls';
  private tip = Math.floor(Math.random() * TIPS.length);
  private last: { mode: ProgressMode; v: number }[] = [];
  private gen = 0;
  private fontReady = false;
  /** first boot: "collecting pieces of memory" (the shards round the glass, see loading/MemoryShards) */
  private memory = false;
  private frag: { line: string; t: number; hold: number } | null = null;
  private taken = 0;

  constructor(private el: HTMLElement, private quality: { dpr?: number; memory?: boolean } = {}) {
    this.memory = !!quality.memory;
    if (this.memory) this.label = 'Collecting pieces of memory';
    el.querySelector('.boot-title')?.remove();
    this.gl = document.createElement('canvas');
    this.gl.id = 'boot-gl';
    el.prepend(this.gl);
    this.ui = document.createElement('canvas');
    this.ui.id = 'boot-ui';
    el.append(this.ui);
    if (!this.startWorker()) void this.fallback();
    // the shards answer the pointer (hover draws a memory out, a click takes it)
    const ptr = (e: PointerEvent, down?: boolean) => {
      if (!this.memory || !this.shown) return;
      const d = down ?? (e.buttons & 1) === 1;
      this.worker?.postMessage({ type: 'pointer', x: e.clientX, y: e.clientY, down: d });
      this.local?.pointer(e.clientX, e.clientY, d);
    };
    el.addEventListener('pointermove', (e) => ptr(e));
    el.addEventListener('pointerdown', (e) => ptr(e, true));
    el.addEventListener('pointerup', (e) => ptr(e, false));
    window.addEventListener('resize', () => this.resize());
    setInterval(() => {
      if (!this.shown) return;
      this.tip = (this.tip + 1) % TIPS.length;
      this.drawUi();
    }, 5200);
    void document.fonts
      ?.load("16px 'Alagard'")
      .then(() => {
        this.fontReady = true;
        this.drawUi();
      })
      .catch(() => {});
    this.drawUi();
    this.loopUi();
  }

  /** the scarab keeps crawling between the glass's progress messages while the main thread is free */
  private loopUi() {
    if (this.uiRaf) return;
    const f = () => {
      this.uiRaf = 0;
      if (this.el.style.display === 'none') return;
      this.drawUi();
      this.uiRaf = requestAnimationFrame(f);
    };
    this.uiRaf = requestAnimationFrame(f);
  }

  // ------------------------------------------------------------------ renderer (worker, or here)
  private size() {
    const dpr = Math.min(window.devicePixelRatio || 1, this.quality.dpr ?? 1.25);
    return { w: window.innerWidth, h: window.innerHeight, dpr };
  }

  private startWorker(): boolean {
    const cv = this.gl as HTMLCanvasElement & { transferControlToOffscreen?: () => OffscreenCanvas };
    if (typeof OffscreenCanvas === 'undefined' || typeof cv.transferControlToOffscreen !== 'function') return false;
    try {
      const off = cv.transferControlToOffscreen();
      const w = new Worker(new URL('./loading/hourglass.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => this.onMessage(e.data);
      w.onerror = (e) => {
        console.warn('[loading] hourglass worker failed, drawing on the main thread', e.message);
        void this.fallback();
      };
      w.postMessage({ type: 'init', canvas: off, ...this.size() }, [off]);
      if (this.memory) w.postMessage({ type: 'memory', on: true });
      // no WebGL in workers here: the worker answers with an error and the hourglass draws on this thread
      this.worker = w;
      return true;
    } catch (e) {
      console.warn('[loading] no offscreen hourglass', e);
      return false;
    }
  }

  private onMessage(m: { type: string; v?: number; msg?: string } & Partial<MemoryEvent>) {
    if (m.type === 'ready') this.onReady();
    else if (m.type === 'shard') this.onShard(m as MemoryEvent);
    else if (m.type === 'p') {
      this.value = m.v ?? 0;
      if (this.shown) this.drawUi();
    } else if (m.type === 'error') {
      console.warn('[loading] hourglass worker:', m.msg);
      void this.fallback();
    }
  }

  private onReady() {
    if (this.ready) return;
    this.ready = true;
    this.gl.classList.add('on');
  }

  private async fallback() {
    if (this.fellBack) return;
    this.fellBack = true;
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    const fresh = document.createElement('canvas');
    fresh.id = 'boot-gl';
    this.gl.replaceWith(fresh);
    this.gl = fresh;
    try {
      const { HourglassView } = await import('./loading/HourglassView');
      const s = this.size();
      this.local = new HourglassView(fresh, s.w, s.h, s.dpr);
      if (this.memory) this.local.setMemory(true);
      for (const p of this.last) this.local.progress(p.mode, p.v);
      if (this.running) this.runLocal();
    } catch (e) {
      // the dark cover still stands; only the hourglass is missing
      console.warn('[loading] hourglass unavailable', e);
    }
  }

  private runLocal() {
    if (!this.local || this.localRaf) return;
    let last = performance.now();
    const f = (now: number) => {
      if (!this.local || !this.running) {
        this.localRaf = 0;
        return;
      }
      this.value = this.local.tick(Math.max(0, now - last) / 1000);
      for (const ev of this.local.drain()) this.onShard(ev);
      last = Math.max(last, now);
      this.onReady();
      this.drawUi();
      this.localRaf = requestAnimationFrame(f);
    };
    this.localRaf = requestAnimationFrame(f);
  }

  private run(on: boolean) {
    this.running = on;
    this.worker?.postMessage({ type: 'run', on });
    if (on) this.runLocal();
  }

  private send(mode: ProgressMode, v = 0) {
    if (mode === 'reset') this.last = [];
    this.last.push({ mode, v });
    if (this.last.length > 8) this.last.splice(0, this.last.length - 8);
    this.worker?.postMessage({ type: 'progress', mode, v });
    this.local?.progress(mode, v);
  }

  private resize() {
    const s = this.size();
    this.worker?.postMessage({ type: 'resize', ...s });
    this.local?.resize(s.w, s.h, s.dpr);
    this.drawUi();
  }

  /** a piece of memory came back: its line is written under the glass */
  private onShard(ev: MemoryEvent) {
    this.taken++;
    this.frag = { line: ev.line, t: performance.now() / 1000, hold: Math.max(ev.hold, 2.4) };
    this.drawUi();
  }

  /** first boot is over: later loads show the plain glass */
  endMemory() {
    if (!this.memory) return;
    this.memory = false;
    this.frag = null;
    this.worker?.postMessage({ type: 'memory', on: false });
    this.local?.setMemory(false);
  }

  /** first boot: run the glass on by itself and wait for the memories (resolves with the cover still up) */
  async gather(min = 6, max = 15) {
    if (!this.memory) return;
    this.send('pace');
    const t0 = performance.now();
    for (;;) {
      await new Promise((r) => setTimeout(r, 200));
      const s = (performance.now() - t0) / 1000;
      if (!this.memory || s >= max || (s >= min && this.taken >= ROMAN.length)) break;
    }
  }

  /** the memories are being collected (first boot) */
  get collecting() {
    return this.memory;
  }

  // ------------------------------------------------------------------ the cover
  /** a known fraction of the boot load (assets) */
  setProgress(f: number) {
    this.send('set', f);
  }

  show(label = 'Turning the glass'): Promise<void> {
    this.label = this.memory ? 'Collecting pieces of memory' : label;
    ++this.gen;
    if (this.shown) {
      // already up (the boot): carry on from where the sand is
      this.send('pace');
      this.drawUi();
      return Promise.resolve();
    }
    this.shown = true;
    this.send('reset');
    this.send('pace');
    this.value = 0;
    this.run(true);
    this.drawUi();
    const el = this.el;
    el.style.display = 'block';
    this.shownV = 0;
    this.hiding = false;
    this.flareT = -1;
    this.litT.fill(-1);
    this.motes.length = 0;
    this.loopUi();
    void el.offsetWidth;
    el.style.opacity = '1';
    return new Promise((res) => setTimeout(res, 420));
  }

  hide(): Promise<void> {
    if (!this.shown) return Promise.resolve();
    this.shown = false;
    this.hiding = true;
    const gen = ++this.gen;
    this.send('finish');
    const mem = this.memory;
    return new Promise((res) => {
      // let the last grains fall and the track's signs blaze (on first boot: the last shards come home and the
      // glass flares), then fade away
      setTimeout(() => {
        if (gen !== this.gen) return res();
        this.value = 1;
        this.drawUi();
        this.el.style.opacity = '0';
        setTimeout(() => {
          if (gen === this.gen && !this.shown) {
            this.el.style.display = 'none';
            this.run(false);
            if (mem) this.endMemory();
          }
          res();
        }, 470);
      }, mem ? 2300 : 400);
    });
  }

  // ------------------------------------------------------------------ the UI: caption, cartouche track, tip
  /** the track's frame in kit metres (its bounds), once the kit is in */
  private trackRect(): Rect | null {
    if (this.rect) return this.rect;
    const kit = UiKit.peek();
    if (!kit || kit.fallback || !kit.has('ld_track')) return null;
    const b = new Box3().setFromObject(kit.piece('ld_track'));
    return (this.rect = [b.min.x, b.min.y, b.max.x, b.max.y]);
  }

  private drawUi() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const S = Math.max(1, Math.min(4, Math.round(Math.min(vw / 560, vh / 330))));
    const W = Math.ceil(vw / S);
    const bw = Math.min(BW, W - 16);
    const r = this.trackRect();
    const th = Math.round(r ? (bw * (r[3] - r[1])) / (r[2] - r[0]) : bw * 0.113);
    const ty = CAP + 9, tipY = ty + th + GAP;
    const H = tipY + 16;
    // painted at the screen's own resolution (K device px per UI px): the kit bakes stay crisp
    const K = Math.max(1, Math.min(6, Math.round(S * (window.devicePixelRatio || 1))));
    this.K = K;
    const cv = this.ui;
    if (cv.width !== W * K || cv.height !== H * K) {
      cv.width = W * K;
      cv.height = H * K;
      cv.style.width = W * S + 'px';
      cv.style.height = H * S + 'px';
    }
    const c = cv.getContext('2d');
    if (!c) return;
    c.setTransform(K, 0, 0, K, 0, 0);
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - (this.lastDraw || now)) / 1000));
    this.lastDraw = now;
    const t = now / 1000;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, W, H);
    if (!this.fontReady) return;
    const cx = Math.floor(W / 2);
    // the caption: carved gilt kit type
    const cap = KitBake.text(this.label, CAP, K, 'gilt');
    if (cap) drawKit(c, cap, cx - cap.w / 2, 3);
    if (r) this.drawTrack(c, cx - Math.floor(bw / 2), ty, bw, th, r, t, dt);
    if (this.memory) {
      // the pieces taken so far; the newest fragment written in place of the tip
      const f = this.frag;
      const age = f ? t - f.t : 99;
      if (f && age < f.hold + 1.5) {
        const n = Math.min(f.line.length, Math.floor(age * 30));
        c.globalAlpha = age < f.hold + 0.8 ? 1 : Math.max(0, 1 - (age - f.hold - 0.8) * 1.5);
        text(c, f.line.slice(0, n), cx, tipY, TYPE_COL.cream, 16, 'center');
        c.globalAlpha = 1;
      } else text(c, this.taken ? `${ROMAN[Math.min(6, this.taken - 1)]} of VII` : 'touch the light', cx, tipY, TYPE_COL.dim, 16, 'center');
      return;
    }
    // a tip that fits the width
    let tip = TIPS[this.tip];
    for (let k = 0; k < TIPS.length && measure(c, tip, 16) > W - 10; k++) tip = TIPS[(this.tip + k + 1) % TIPS.length];
    if (measure(c, tip, 16) <= W - 10) text(c, tip, cx, tipY, TYPE_COL.dim, 16, 'center');
  }

  /** the cartouche, its sand, its signs lighting, Khepri and his sun, the sheen, the flare, the sparks */
  private drawTrack(c: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number, r: Rect, t: number, dt: number) {
    const target = Math.max(0, Math.min(1, this.hiding ? 1 : this.value));
    const prev = this.shownV;
    this.shownV = target < prev ? target : Math.min(1, prev + (target - prev) * (1 - Math.exp(-dt * (this.hiding ? 9 : 5))) + (this.hiding ? dt * 0.4 : 0));
    const f = this.shownV;
    const moving = Math.min(1, (Math.abs(f - prev) / Math.max(dt, 1e-3)) * 6);
    this.walk += dt * (2.5 + moving * 9);
    const K = this.K;
    const tr = KitBake.piece('ld_track', w, h, K, { rect: r });
    const lit = tr && KitBake.piece('ld_band_lit', w, h, K, { rect: r, ink: false, shadow: false });
    const sand = lit && KitBake.piece('ld_sand', w, h, K, { rect: r, ink: false, shadow: false });
    const tokH = Math.round(h * 0.5);
    const tok = sand && KitBake.piece('scarab_tok', Math.round(tokH * 2.6), tokH, K, { roll: -Math.PI / 2 });
    if (!tr || !lit || !sand || !tok) return;
    const X = (m: number) => x0 + ((m - r[0]) / (r[2] - r[0])) * w;
    const Y = (m: number) => y0 + ((r[3] - m) / (r[3] - r[1])) * h;
    const ix = X(LD.x0), iw = X(LD.x1) - ix, N = LD.cells, cw = iw / N;
    const cTop = Y(LD.c1), cBot = Y(LD.c0), bTop = Y(LD.b1), bBot = Y(LD.b0);
    // Khepri's walk: his centre from the start block to the knot; the sand reaches to under his body
    const tw = tok.w;
    const a = ix + tw * 0.42, b = ix + iw - tw * 0.4;
    const scx = a + (b - a) * f, scy = (cTop + cBot) / 2;
    const nose = scx + tw / 2, fx = scx - tw * 0.16;
    // the signs light as the sun-stone passes them (a fresh show starts dark)
    if (f < 0.02 && f < prev) this.litT.fill(-1);
    for (let i = 0; i < N; i++) {
      const lightIt = f >= 0.999 || nose - tw * 0.08 >= ix + (i + 0.5) * cw;
      if (lightIt && this.litT[i] < 0) {
        this.litT[i] = t;
        for (let k = 0; k < 6; k++)
          this.motes.push({ x: ix + (i + 0.3 + Math.random() * 0.4) * cw, y: bTop + Math.random() * (bBot - bTop), vx: (Math.random() - 0.5) * 14, vy: -10 - Math.random() * 16, life: 0, max: 0.5 + Math.random() * 0.5, col: SPARK[Math.floor(Math.random() * 3)], g: -6 });
      } else if (!lightIt && f < prev) this.litT[i] = -1;
    }
    if (f >= 0.995 && this.flareT < 0) {
      this.flareT = t;
      for (let k = 0; k < 46; k++) {
        const kx = Math.random() < 0.35 ? X(LD.x1) + 4 : ix + Math.random() * iw;
        this.motes.push({ x: kx, y: bTop + Math.random() * (cBot - bTop), vx: (Math.random() - 0.5) * 40, vy: -14 - Math.random() * 34, life: 0, max: 0.6 + Math.random() * 0.7, col: SPARK[Math.floor(Math.random() * SPARK.length)], g: -4 });
      }
    } else if (f < 0.5) this.flareT = -1;
    const fe = this.flareT < 0 ? 0 : ((e) => (e < 0.12 ? e / 0.12 : Math.exp(-(e - 0.12) * 2.6)))(t - this.flareT);

    // ---- the composite, at device resolution, a margin round it for ink, shadows and the scarab
    const P = 10;
    const cw2 = (w + 2 * P) * K, ch2 = (h + 2 * P) * K;
    const comp = (this.comp ??= document.createElement('canvas'));
    if (comp.width !== cw2 || comp.height !== ch2) {
      comp.width = cw2;
      comp.height = ch2;
    }
    const o = comp.getContext('2d');
    if (!o) return;
    o.setTransform(K, 0, 0, K, (P - x0) * K, (P - y0) * K);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(x0 - P, y0 - P, w + 2 * P, h + 2 * P);
    drawKit(o, tr, x0, y0);
    // the glowing sand behind Khepri, its front sloping down, two glints running through it
    if (fx > ix + 0.5) {
      o.save();
      o.beginPath();
      o.moveTo(ix, cTop - 1);
      o.lineTo(Math.max(ix, fx - 4), cTop - 1);
      o.quadraticCurveTo(fx + 1, cTop + 1, fx + 2, cBot + 1);
      o.lineTo(ix, cBot + 1);
      o.closePath();
      o.clip();
      drawKit(o, sand, x0, y0);
      o.globalCompositeOperation = 'lighter';
      for (const sp of [37, 61]) {
        const gx = ix + ((t * sp) % (iw + 60)) - 30;
        const g = o.createLinearGradient(gx - 16, 0, gx + 16, 0);
        g.addColorStop(0, 'rgba(255,226,126,0)');
        g.addColorStop(0.5, 'rgba(255,226,126,0.32)');
        g.addColorStop(1, 'rgba(255,226,126,0)');
        o.fillStyle = g;
        o.fillRect(gx - 16, cTop, 32, cBot - cTop);
      }
      if (fe > 0) drawKit(o, sand, x0, y0, fe * 0.6);
      o.restore();
    }
    // the signs: each cell blazes as it lights, then settles to a steady soul-gold breath
    for (let i = 0; i < N; i++) {
      const lt = this.litT[i];
      if (lt < 0) continue;
      const age = t - lt;
      o.save();
      o.beginPath();
      o.rect(ix + i * cw + 0.6, bTop, cw - 1.2, bBot - bTop);
      o.clip();
      drawKit(o, lit, x0, y0, Math.min(1, age / 0.22));
      const flash = Math.exp(-age * 4) * 0.9 + 0.1 * (0.5 + 0.5 * Math.sin(t * 2.2 - i * 0.55)) + fe;
      if (flash > 0.02) {
        o.globalCompositeOperation = 'lighter';
        drawKit(o, lit, x0, y0, Math.min(1, flash));
      }
      o.restore();
    }
    this.drawKhepri(o, tok, scx, scy, t, dt, moving, fe);
    // the sheen: a slow band of light across the gilt every few seconds (fast and bright in the flare)
    const per = 3.8, ph = (t % per) / 1.5;
    const sweep = fe > 0 ? Math.min(1, (t - this.flareT) / 0.55) : ph;
    if (sweep < 1) {
      const sx = x0 - 30 + sweep * (w + 60);
      const g = o.createLinearGradient(sx - 22, y0, sx + 22, y0 + h);
      const k = fe > 0 ? 0.55 : 0.2;
      g.addColorStop(0, 'rgba(255,248,214,0)');
      g.addColorStop(0.5, `rgba(255,248,214,${k})`);
      g.addColorStop(1, 'rgba(255,248,214,0)');
      o.globalCompositeOperation = 'source-atop';
      o.fillStyle = g;
      o.fillRect(sx - 40, y0 - P, 80, h + 2 * P);
      o.globalCompositeOperation = 'source-over';
    }
    o.setTransform(1, 0, 0, 1, 0, 0);
    const sm = c.imageSmoothingEnabled;
    c.imageSmoothingEnabled = false;
    c.drawImage(comp, x0 - P, y0 - P, w + 2 * P, h + 2 * P);
    c.imageSmoothingEnabled = sm;
    // grains off his heels, sparks off the sun and the signs
    const heel = scx - tw / 2 + 3;
    if (moving > 0.05 && Math.random() < dt * (6 + moving * 30))
      this.motes.push({ x: heel, y: scy - 2 + Math.random() * 4, vx: -8 - Math.random() * 22, vy: -16 - Math.random() * 20, life: 0, max: 0.5 + Math.random() * 0.4, col: GRAIN[Math.floor(Math.random() * 4)], g: 90 });
    if (Math.random() < dt * (3 + moving * 6))
      this.motes.push({ x: nose - 5 + (Math.random() - 0.5) * 8, y: scy + (Math.random() - 0.5) * 8, vx: (Math.random() - 0.5) * 8, vy: -6 - Math.random() * 10, life: 0, max: 0.6 + Math.random() * 0.6, col: Math.random() < 0.5 ? GD.h : GD.w, g: -4 });
    this.drawMotes(c, cBot, dt);
  }

  /** Khepri rolling the sun-stone (sun ahead), rocking as he walks; the sun flares at the finish */
  private drawKhepri(o: CanvasRenderingContext2D, tok: KitPanel, scx: number, scy: number, t: number, dt: number, moving: number, fe: number) {
    const step = Math.sin(this.walk * Math.PI);
    o.save();
    o.translate(scx, scy + (moving > 0.2 ? Math.abs(step) * 0.6 : 0));
    o.rotate(step * 0.04 * Math.min(1, moving + 0.3));
    drawKit(o, tok, -tok.w / 2, -tok.h / 2);
    o.restore();
    const sun = scx + tok.w * 0.33;
    const k = fe + 0.18 + 0.08 * Math.sin(t * 3.1);
    // the sun-stone's glint: a four-point star (a particle; the stone itself is the kit's)
    o.globalCompositeOperation = 'lighter';
    o.fillStyle = GD.w;
    o.globalAlpha = Math.min(1, k);
    star(o, sun + 1, scy - tok.h * 0.18, 1.6 + k * 4.5);
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-over';
  }

  /** the grains and sparks in the air over the track */
  private drawMotes(c: CanvasRenderingContext2D, floor: number, dt: number) {
    for (let k = this.motes.length - 1; k >= 0; k--) {
      const m = this.motes[k];
      m.life += dt;
      m.vy += m.g * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life > m.max || (m.g > 0 && m.y > floor)) {
        this.motes.splice(k, 1);
        continue;
      }
      const a = 1 - m.life / m.max;
      c.globalAlpha = Math.min(1, a * 1.6);
      c.fillStyle = m.col;
      // a sand grain: a fine fleck; a spark: a small four-point glint
      if (m.g > 0) c.fillRect(m.x - 0.35, m.y - 0.45, 0.7, 0.9);
      else star(c, m.x, m.y, 0.6 + a * 1.4);
    }
    c.globalAlpha = 1;
    if (this.motes.length > 160) this.motes.splice(0, this.motes.length - 160);
  }
}

/** a soft four-point glint (sparks, the sun-stone's flash) */
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath();
  c.moveTo(x, y - r * 1.8);
  c.quadraticCurveTo(x, y, x + r * 1.8, y);
  c.quadraticCurveTo(x, y, x, y + r * 1.8);
  c.quadraticCurveTo(x, y, x - r * 1.8, y);
  c.quadraticCurveTo(x, y, x, y - r * 1.8);
  c.fill();
}
