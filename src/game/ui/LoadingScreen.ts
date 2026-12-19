// The loading screen: a sculpted voxel hourglass turning in a dark void of souls, its sand falling as the
// game loads, with a scarab track (the UI kit's gilt stone frame as the channel, its sculpted scarab Khepri rolling
// the sun along it, painted at the screen's resolution) and a tip line underneath. It adopts the boot cover from index.html
// (#boot: plain dark CSS that shows before any script runs), so the first moment hands straight over to the
// 3D hourglass without a flash. The engine raises it again over slow scene builds (see Engine.loader).
//
// The 3D renders in a worker on an OffscreenCanvas, so it keeps turning while the main thread is blocked
// building a scene; where that is not possible it renders here on the main thread instead.
import type { LoadingCover } from '../../engine/Engine';
import type { HourglassView, ProgressMode } from './loading/HourglassView';
import { text, measure, UI } from './PixelUI';
import { LOADING_LORE } from '../meta/Lore';
import type { MemoryEvent } from './loading/MemoryShards';
import { KitBake, drawKit, type KitPanel } from './kit/KitBake';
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

// ------------------------------------------------------------------ the scarab track
// The bar is the UI kit's gilt stone frame (its papyrus dyed night-dark) carved as a channel. Khepri, the kit's
// sculpted gilt scarab, crawls along it rolling his carnelian sun; behind him the channel fills with flowing,
// glowing gold sand (fine grains at the screen's own resolution). Grains spray off his heels, sparks off the sun.
const GD = { o: css(RAMP.gilt[0]), s: css(RAMP.gilt[1]), m: css(RAMP.gilt[2]), l: css(RAMP.gilt[3]), h: css(RAMP.gilt[5]), w: css(RAMP.gilt[6]) };
const JD = { l: TYPE_COL.jade };
const SAND = ['#7c5214', '#a8741e', '#c99030', '#e2b24a', '#f2cc6a', '#fff0a6'];
const TH = 30, R = 15; // channel height, end allowance
const CH0 = 11, CH1 = 19; // sand rows of the channel
const MID = 15; // the channel's middle row
const h2 = (a: number, b: number) => {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** the channel's sand as a tileable strip (SW UI px long), k device px per UI px: fine grains, lit on top */
const SW = 64;
const sandCache = new Map<number, HTMLCanvasElement>();
function sandStrip(k: number) {
  let cv = sandCache.get(k);
  if (cv) return cv;
  cv = document.createElement('canvas');
  const w = SW * k, h = (CH1 - CH0 + 1) * k;
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(w, h);
  const rgb = SAND.map((s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const depth = y / k;
      // lit along the top, darker down in the channel, grain by grain (each grain a device pixel or two)
      let v = 4.1 - depth * 0.42 + (h2((x >> 1) % (w >> 1), y >> 1) - 0.5) * 1.6 + (h2(x % w, y + 991) - 0.5) * 0.7;
      if (depth < 0.8) v += 0.8;
      const lo = Math.max(0, Math.min(5, Math.floor(v))), hi = Math.min(5, lo + 1), f = Math.max(0, Math.min(1, v - lo));
      const o = (y * w + x) * 4;
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = rgb[lo][ch] + (rgb[hi][ch] - rgb[lo][ch]) * f;
      img.data[o + 3] = 255;
    }
  c.putImageData(img, 0, 0);
  sandCache.set(k, cv);
  return cv;
}

interface Mote { x: number; y: number; vx: number; vy: number; life: number; max: number; col: string; g: number }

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
    this.motes.length = 0;
    this.loopUi();
    void el.offsetWidth;
    el.style.opacity = '1';
    return new Promise((res) => setTimeout(res, 420));
  }

  hide(): Promise<void> {
    if (!this.shown) return Promise.resolve();
    this.shown = false;
    const gen = ++this.gen;
    this.send('finish');
    const mem = this.memory;
    return new Promise((res) => {
      // let the last grains fall (on first boot: the last shards come home and the glass flares), then fade away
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
      }, mem ? 2300 : 280);
    });
  }

  // ------------------------------------------------------------------ the UI: label, scarab track, tip
  private drawUi() {
    const vw = window.innerWidth, vh = window.innerHeight;
    const S = Math.max(1, Math.min(4, Math.round(Math.min(vw / 560, vh / 330))));
    const W = Math.ceil(vw / S), H = 82;
    // painted at the screen's own resolution (K device px per UI px): the kit bakes and the sand stay crisp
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
    text(c, this.label, cx, 2, this.memory ? '#ffd9a0' : JD.l, 16, 'center');
    if (this.memory) {
      // the pieces taken so far, as numerals beside the label; the newest fragment written in place of the tip
      text(c, this.taken ? `${ROMAN[Math.min(6, this.taken - 1)]} of VII` : 'touch the light', cx, 64, UI.textDim, 16, 'center');
      const f = this.frag;
      if (f) {
        const age = t - f.t;
        const n = Math.min(f.line.length, Math.floor(age * 30));
        const a = age < f.hold + 0.8 ? 1 : Math.max(0, 1 - (age - f.hold - 0.8) * 1.5);
        if (a > 0) {
          c.globalAlpha = a;
          c.clearRect(0, 62, W, 20);
          text(c, f.line.slice(0, n), cx, 64, '#ffe8c0', 16, 'center');
          c.globalAlpha = 1;
        }
      }
      const bw = Math.min(300, W - 16);
      this.drawTrack(c, cx - Math.floor(bw / 2), 24, bw, t, dt);
      return;
    }
    const bw = Math.min(300, W - 16);
    this.drawTrack(c, cx - Math.floor(bw / 2), 24, bw, t, dt);
    // a tip that fits the width
    let tip = TIPS[this.tip];
    for (let k = 0; k < TIPS.length && measure(c, tip, 16) > W - 10; k++) tip = TIPS[(this.tip + k + 1) % TIPS.length];
    if (measure(c, tip, 16) <= W - 10) text(c, tip, cx, 64, UI.textDim, 16, 'center');
  }

  /** the cartouche, its sand, the glyphs, Khepri and his sun, and the grains in the air */
  private drawTrack(c: CanvasRenderingContext2D, x0: number, y0: number, w: number, t: number, dt: number) {
    const target = Math.max(0, Math.min(1, this.value));
    const prev = this.shownV;
    this.shownV = target < prev ? target : prev + (target - prev) * (1 - Math.exp(-dt * 5));
    const f = this.shownV;
    const moving = Math.min(1, Math.abs(this.shownV - prev) / Math.max(dt, 1e-3) * 6);
    this.walk += dt * (2.5 + moving * 9);
    // the track is all Blender kit: the gilt stone frame carved as the channel (its papyrus dyed night-dark),
    // Khepri the kit's sculpted gilt scarab rolling his carnelian sun along it (nothing stands in while it loads)
    const K = this.K;
    const tok = KitBake.piece('scarab_tok', 62, 30, K, { roll: -Math.PI / 2 });
    const kf = tok ? KitBake.frame('stone', w + 14, TH + 10, K, { rail: 4, gilt: true, stain: [0.13, 0.11, 0.22] }) : null;
    if (!tok || !kf) return;
    drawKit(c, kf, x0 - 7, y0 - 5);
    const tw = w - 6;
    const ix = x0 + R + 2, iw = tw - 2 * R - 4;
    const fx = ix + iw * f; // the sand reaches here; the scarab's nose
    // ---- the gold sand: a fine flowing strip, sloping down to its front, a slow glow wave rolling through it
    if (fx > ix + 0.5) {
      const st = sandStrip(K);
      const top = y0 + CH0, bot = y0 + CH1 + 1;
      c.save();
      c.beginPath();
      c.moveTo(ix, top);
      c.lineTo(Math.max(ix, fx - 5), top);
      c.quadraticCurveTo(fx - 1.5, top + 1, fx, top + 5);
      c.lineTo(fx, bot);
      c.lineTo(ix, bot);
      c.closePath();
      c.clip();
      const off = (t * 9) % SW;
      c.imageSmoothingEnabled = false;
      for (let x = ix - off; x < fx; x += SW) c.drawImage(st, x, top, SW, CH1 - CH0 + 1);
      const wx = ix + (((t * 2.4) / 0.11) % Math.max(1, iw + 40)) - 20;
      const g = c.createLinearGradient(wx - 14, 0, wx + 14, 0);
      g.addColorStop(0, 'rgba(255,240,166,0)');
      g.addColorStop(0.5, 'rgba(255,240,166,0.35)');
      g.addColorStop(1, 'rgba(255,240,166,0)');
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.fillRect(wx - 14, top, 28, 4);
      c.restore();
    }
    this.drawKhepri(c, tok, ix, iw, fx, y0, t, dt, moving);
  }

  /** the kit track's runner: the sculpted scarab (sun ahead) at the sand's front, rocking as he walks; grains
   *  kicked off his heels, sparks off the sun */
  private drawKhepri(c: CanvasRenderingContext2D, tok: KitPanel, ix: number, iw: number, fx: number, y0: number, t: number, dt: number, moving: number) {
    const end = ix + iw + 6;
    const nose = Math.min(end, Math.max(fx, ix + tok.w - 6) + 6);
    const cx = nose - tok.w / 2, cy = y0 + MID;
    const step = Math.sin(this.walk * Math.PI);
    c.save();
    c.translate(Math.round(cx), Math.round(cy + (moving > 0.2 ? Math.abs(step) * 0.8 : 0)));
    c.rotate(step * 0.05 * Math.min(1, moving + 0.3));
    drawKit(c, tok, -tok.w / 2, -tok.h / 2);
    c.restore();
    const heel = cx - tok.w / 2 + 3;
    if (moving > 0.05 && Math.random() < dt * (6 + moving * 30))
      this.motes.push({ x: heel, y: cy - 3 + Math.random() * 6, vx: -8 - Math.random() * 22, vy: -18 - Math.random() * 22, life: 0, max: 0.5 + Math.random() * 0.4, col: SAND[2 + Math.floor(Math.random() * 4)], g: 90 });
    const home = Math.max(0, 1 - (end - nose) / 8);
    if (Math.random() < dt * (3 + home * 10))
      this.motes.push({ x: nose - 5 + (Math.random() - 0.5) * 10, y: cy + (Math.random() - 0.5) * 10, vx: (Math.random() - 0.5) * 8, vy: -6 - Math.random() * 10, life: 0, max: 0.6 + Math.random() * 0.6, col: Math.random() < 0.5 ? GD.h : GD.w, g: -4 });
    this.drawMotes(c, y0, t, dt);
  }

  /** the grains and sparks in the air over the track */
  private drawMotes(c: CanvasRenderingContext2D, y0: number, t: number, dt: number) {
    for (let k = this.motes.length - 1; k >= 0; k--) {
      const m = this.motes[k];
      m.life += dt;
      m.vy += m.g * dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.life > m.max || (m.g > 0 && m.y > y0 + CH1 + 1)) {
        this.motes.splice(k, 1);
        continue;
      }
      const a = 1 - m.life / m.max;
      c.globalAlpha = Math.min(1, a * 1.6);
      c.fillStyle = m.col;
      if (m.g > 0) {
        // a sand grain: a fine fleck, a little longer along its fall
        c.fillRect(m.x - 0.35, m.y - 0.45, 0.7, 0.9);
      } else {
        // a spark: a soft four-point glint
        const r = 0.6 + a * 1.4;
        c.beginPath();
        c.moveTo(m.x, m.y - r * 1.8);
        c.quadraticCurveTo(m.x, m.y, m.x + r * 1.8, m.y);
        c.quadraticCurveTo(m.x, m.y, m.x, m.y + r * 1.8);
        c.quadraticCurveTo(m.x, m.y, m.x - r * 1.8, m.y);
        c.quadraticCurveTo(m.x, m.y, m.x, m.y - r * 1.8);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    if (this.motes.length > 140) this.motes.splice(0, this.motes.length - 140);
  }
}
