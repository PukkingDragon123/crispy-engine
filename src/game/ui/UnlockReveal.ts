// THE UNLOCK CARD: every permanent unlock of the slow reveal (meta/Unlocks) is
// announced once on a pinned parchment card that drops in at the top of the screen,
// painted like the rest of the UI (ui/InkPanel): inked torn parchment nailed with a
// brass tack, a well holding the inked illustration of the thing itself (ui/ItemArt,
// from its own model; a fitting stand-in model for unlocks without one), its name and
// one short line on what it gives you. Several queue up and drop one after another.
// Painted at screen resolution; in a run it takes the first spot under the day plaque
// that clears the HUD (ui/UiLayout), and side notes make way while it is up.
//
// It lives above every scene (its own canvas in the engine overlay, ticked from
// engine.onAfterUpdate), so a death that pays out shows on the death cinematic, a
// finished ride on the results, a study on Thoth's Hall. Outside a run it pulls the
// pending reveals itself once the screen is uncovered; inside a run only
// run/Progression shows cards (in-run unlocks are toasted, then listed at the end).
import type { Engine } from '../../engine/Engine';
import { Unlocks, type UnlockDef } from '../meta/Unlocks';
import { firstModel } from '../models/lookup';
import { pixelText, pixelTextWidth } from './HudSprites';
import { drawPanel, glint, panel, uiK, uiScale } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { UiLayout } from './UiLayout';
import { drawArt } from './ItemArt';
import { wrapInk } from './HudKit';

interface Card {
  u: UnlockDef;
  t: number;
  dur: number;
  idx: number;
  of: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  c: string;
}

/** the card's picture: the unlock's own model, else a fitting stand-in from the registries */
function pictureOf(u: UnlockDef): string | null {
  const k =
    u.model ??
    (u.kind === 'mission'
      ? firstModel('notice_board', 'menu_sign')
      : u.kind === 'system'
        ? firstModel('statue_thoth', 'myth_book', 'book')
        : u.kind === 'cosmetic'
          ? firstModel('wardrobe', 'clothes_rack')
          : (u.kind as string) === 'stage'
            ? firstModel('nile_reed_boat', 'nile_falcon')
            : (u.kind as string) === 'hero'
              ? firstModel('mark', 'statue_bastet')
              : firstModel('ankh_fragment', 'book'));
  return k ? 'model:' + k : null;
}


class Reveal {
  private cv = document.createElement('canvas');
  private c = this.cv.getContext('2d')!;
  private s = 2;
  private K = 2;
  private w = 0;
  private h = 0;
  private q: Card[] = [];
  private cur: Card | null = null;
  private sparks: Spark[] = [];
  private sceneT = 0;
  private lastScene: unknown = null;
  private gap = 0;

  constructor(private eng: Engine) {
    this.cv.id = 'unlock-reveal';
    this.cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:12';
    eng.overlay.appendChild(this.cv);
    eng.onAfterUpdate.push((_dt, rdt) => this.update(rdt));
  }

  /** cards that are not saved unlocks (the tally after a death that paid nothing), shown with the next batch */
  local: UnlockDef[] = [];
  /** show everything waiting: the saved reveals and the local cards */
  flush() {
    const list = [...Unlocks.takeReveal(), ...this.local];
    this.local = [];
    if (list.length) this.show(list);
  }

  show(list: UnlockDef[]) {
    const n0 = this.q.length + (this.cur ? 1 : 0);
    list.forEach((u, i) => this.q.push({ u, t: 0, dur: list.length > 3 ? 3.0 : 3.8, idx: n0 + i + 1, of: 0 }));
    const of = this.q.length + (this.cur ? 1 : 0);
    for (const c of this.q) c.of = Math.max(c.of, of);
    if (this.cur) this.cur.of = Math.max(this.cur.of, of);
  }

  private resize() {
    this.s = uiScale();
    const w = Math.ceil(window.innerWidth / this.s), h = Math.ceil(window.innerHeight / this.s);
    let K = uiK(this.s);
    while (K > this.s && w * h * K * K > 4.2e6) K -= 0.25;
    if (w === this.w && h === this.h && K === this.K) return;
    this.w = w;
    this.h = h;
    this.K = K;
    this.cv.width = Math.ceil(w * K);
    this.cv.height = Math.ceil(h * K);
  }

  private covered() {
    const e = this.eng as unknown as { covered?: boolean; loader?: { shown?: boolean } | null };
    return !!e.covered || !!e.loader?.shown || parseFloat(this.eng.fadeEl.style.opacity || '0') > 0.35;
  }

  private update(rdt: number) {
    const dt = Math.min(0.1, rdt);
    if (this.eng.overlay !== this.cv.parentElement) this.eng.overlay.appendChild(this.cv);
    const scene = this.eng.current as unknown as { director?: unknown } | null;
    if (scene !== this.lastScene) {
      this.lastScene = scene;
      this.sceneT = 0;
    }
    this.sceneT += dt;
    const covered = this.covered();
    // outside a run, pending reveals show themselves once the new scene has settled
    if (!covered && scene && !scene.director && this.sceneT > 2.2 && !this.cur && !this.q.length && (Unlocks.pendingReveal() || this.local.length)) this.flush();
    if (!this.cur && !this.q.length && !this.sparks.length) {
      if (this.w) {
        this.c.setTransform(1, 0, 0, 1, 0, 0);
        this.c.clearRect(0, 0, this.cv.width, this.cv.height);
        this.w = this.h = 0;
        this.cv.width = this.cv.height = 1;
      }
      return;
    }
    this.resize();
    const c = this.c;
    c.setTransform(this.K, 0, 0, this.K, 0, 0);
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, this.w, this.h);
    if (covered) return;
    this.gap = Math.max(0, this.gap - dt);
    if (!this.cur && this.q.length && this.gap <= 0) {
      this.cur = this.q.shift()!;
      this.cur.t = 0;
      this.eng.audio.play('paper_flutter', { volume: 0.6, pitch: 1.05 });
    }
    const C = this.cur;
    if (!C) UiLayout.clear('unlock');
    if (C) {
      C.t += dt;
      this.paint(C);
      if (C.t > C.dur + 0.5) {
        this.cur = null;
        this.gap = 0.15;
      }
    }
    this.paintSparks(dt);
  }

  // ---------------------------------------------------------------- the card
  private paint(C: Card) {
    const c = this.c, u = C.u;
    // art, name and one short line (the part after a colon when the whole line is too long)
    const lw = Math.min(200, this.w - 100);
    let line = u.line;
    if (pixelTextWidth(line, 16) > lw && line.includes(': ')) line = line.slice(line.lastIndexOf(': ') + 2);
    if (pixelTextWidth(line, 16) > lw) line = wrapInk(line, lw, 16, 1)[0] ?? '';
    const NS = 32;
    const tw = Math.max(pixelTextWidth(u.name, 16), pixelTextWidth(line, 16));
    const W = Math.min(this.w - 16, Math.max(150, Math.ceil((tw + NS + 30) / 4) * 4));
    const H = 44;
    // in: a drop with a little overshoot; out: snapped back up past the top
    const tin = Math.min(1, C.t / 0.42), tout = Math.max(0, (C.t - C.dur) / 0.45);
    const back = (k: number) => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
    // in a run: the first spot under the day plaque that clears the HUD's fixed pieces (side notes and
    // toasts make way for it); on the death / results screens: lower middle, clear of their titles
    const inRun = !!(this.eng.current as unknown as { director?: unknown } | null)?.director;
    let x = Math.round(this.w / 2 - W / 2);
    let y0 = Math.round(Math.min(this.h - H - 40, this.h * 0.58));
    if (!inRun) {
      // the lower middle, else a top corner: never over a screen's boards (the results poster, its buttons)
      const S = this.s;
      const fixed = UiLayout.others('unlock').filter((r) => !r.soft).map((r) => ({ x: r.x / S, y: r.y / S, w: r.w / S, h: r.h / S }));
      const clear = (bx: number, by: number) => !fixed.some((r) => bx - 2 < r.x + r.w && r.x < bx + W + 2 && by - 6 < r.y + r.h && r.y < by + H + 4);
      const spots: [number, number][] = [[x, y0], [8, 10], [this.w - W - 8, 10], [8, this.h - H - 12]];
      const at = spots.find(([sx, sy]) => clear(sx, sy));
      if (at) [x, y0] = at;
    }
    if (inRun) {
      const S = this.s;
      const fixed = UiLayout.others('unlock').filter((r) => !r.soft).map((r) => ({ x: r.x / S, y: r.y / S, w: r.w / S, h: r.h / S }));
      const plaque = fixed.find((r) => Math.abs(r.x + r.w / 2 - this.w / 2) < this.w * 0.2 && r.y < this.h * 0.3);
      y0 = plaque ? Math.round(plaque.y + plaque.h + 8) : 52;
      for (let k = 0; k < 40; k++) {
        const box = { x: x - 2, y: y0 - 6, w: W + 4, h: H + 10 };
        if (!fixed.some((r) => box.x < r.x + r.w && r.x < box.x + box.w && box.y < r.y + r.h && r.y < box.y + box.h)) break;
        y0 += 6;
      }
      y0 = Math.min(y0, Math.round(this.h * 0.6));
    }
    const y = Math.round(-H - 20 + (y0 + H + 20) * back(tin) - (y0 + H + 40) * tout * tout);
    const sway = Math.sin(C.t * 2.2) * Math.max(0, 1 - C.t * 0.5) * 1.5;
    // (it claims its whole path to its resting spot and the overshoot past it, so a note placed while it drops in is
    // already clear of it)
    const top = Math.min(y, y0), reach = Math.max(y, y0 + (tin < 1 ? Math.ceil(0.055 * (y0 + H + 20)) : 0));
    if (y + H > 0) UiLayout.set('unlock', [{ id: 'card', x: x * this.s, y: (top - 6) * this.s, w: W * this.s, h: (reach - top + H + 8) * this.s, modal: true }]);
    if (C.t > 0.38 && C.t - 0.1 < 0.38) {
      for (let i = 0; i < 26; i++) this.spark(x + Math.random() * W, y + H - 2 + Math.random() * 4);
      this.eng.audio.play(u.track === 'tally' ? 'soul_leave' : 'loot_reveal', { volume: 0.45 });
    }
    // the parchment, nailed at its top with a brass tack
    c.save();
    c.translate(0, sway);
    const fr = KitBake.frame('wood', W, H, this.K, { rail: 5 });
    if (fr) drawKit(c, fr, x, y);
    else drawPanel(c, panel('parch', W, H, this.K, { seed: 12 }), x, y);
    const tx0 = x + W / 2, ty0 = y + 4.5;
    const tg = c.createRadialGradient(tx0 - 0.8, ty0 - 0.9, 0.3, tx0, ty0, 2.8);
    tg.addColorStop(0, '#fff2c0');
    tg.addColorStop(0.45, '#c8962e');
    tg.addColorStop(1, '#5a3a10');
    c.fillStyle = tg;
    c.beginPath();
    c.moveTo(tx0, ty0 - 2.9);
    c.lineTo(tx0 + 2.9, ty0);
    c.lineTo(tx0, ty0 + 2.9);
    c.lineTo(tx0 - 2.9, ty0);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(42,22,10,0.9)';
    c.lineWidth = 0.55;
    c.stroke();
    // the well and the picture in it
    const nx = x + 7, ny = y + Math.round((H - NS) / 2);
    const md = KitBake.medal('medallion', NS, this.K);
    if (md) drawKit(c, md, nx, ny);
    else drawPanel(c, panel('slot', NS, NS, this.K, { seed: 5 }), nx, ny);
    const pic = pictureOf(u);
    if (pic) {
      const pop = 1 + Math.sin(Math.min(1, Math.max(0, (C.t - 0.3) / 0.35)) * Math.PI) * 0.12;
      const S = (NS + 2) * pop;
      drawArt(c, pic, nx + NS / 2 - S / 2, ny + NS / 2 - S / 2, S, S, this.K);
    }
    // the words: the name, and one line
    const tx = nx + NS + 8;
    const al = Math.min(1, Math.max(0, (C.t - 0.25) * 4));
    c.globalAlpha = al;
    pixelText(c, u.name, tx, y + 7, { size: 16, color: u.track === 'tally' ? '#5a2a8a' : '#8a2016', lip: '#f6e8c4' });
    if (line) pixelText(c, line, tx, y + 22, { size: 16, color: '#5a3a1a' });
    c.globalAlpha = 1;
    c.restore();
  }

  // ---------------------------------------------------------------- sparks
  private spark(x: number, y: number) {
    if (this.sparks.length > 80) return;
    const a = -Math.PI * (0.1 + Math.random() * 0.8), v = 20 + Math.random() * 40;
    this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.4 + Math.random() * 0.5, c: Math.random() < 0.5 ? '#fff6d0' : '#e8c890' });
  }
  private paintSparks(dt: number) {
    const c = this.c;
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const p = this.sparks[i];
      p.t += dt;
      if (p.t > p.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      p.vy += 60 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.globalAlpha = 1 - p.t / p.life;
      glint(c, p.x, p.y, 0.8 + 1.4 * (1 - p.t / p.life), p.c);
    }
    c.globalAlpha = 1;
  }
}

let inst: Reveal | null = null;
export const UnlockReveal = {
  /** attach to the engine (once; it lives above every scene) */
  ensure(eng?: Engine) {
    const e = eng ?? ((window as any).__engine as Engine | undefined);
    if (!inst && e?.overlay) inst = new Reveal(e);
    return inst;
  },
  /** a card that is not a saved unlock, shown with the next batch (outside a run, or on flush) */
  later(u: UnlockDef) {
    const r = UnlockReveal.ensure();
    if (r) r.local.push(u);
  },
  /** show every pending card now */
  flush() {
    UnlockReveal.ensure()?.flush();
  },
  /** queue cards now (in a run: run/Progression decides when) */
  show(list: UnlockDef[]) {
    if (!list.length) return;
    UnlockReveal.ensure()?.show(list);
  },
};
