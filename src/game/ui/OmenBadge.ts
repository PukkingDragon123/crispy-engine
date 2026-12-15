// OMEN BADGE: the ride's omen and the road it rides today stay on the HUD as two small inked pictures
// beside the purse, instead of banners and notes: the omen's trump (ItemArt 'arcana': the bazaar's own
// tarot card with the omen's emblem in its window) and the road's thing (the model that stood on the
// sand at the fork). A new one drops in with a bounce and its name beside it, once and small, for a
// moment; when an omen pays out (Justice, Judgement) its card hops. The rest waits for focus: paused,
// the Dust Gazette prints each with its name, the upside in green and the price in red (the HUD slides
// away whenever the pointer is free, so there is no hover in a ride).
import type { Hud, HudPainter } from './Hud';
import { drawArt, registerArtKind } from './ItemArt';
import { arcanaArt } from './bazaar/BazaarModels';
import { pixelTextWidth } from './HudSprites';
import { text3dReveal } from './Text3D';
import { omenById } from '../run/Omens';
import { routeById, type RouteId } from '../run/Routes';

/** a picture's square (HUD px) */
const SZ = 26;

export interface BadgeState {
  omen: string | null;
  route: RouteId | null;
}

interface Slot {
  key: string;
  art: string;
  pop: number;
  /** seconds since it landed (its name shows beside it for NAME_LIFE) */
  age: number;
  /** the name's ink on the HUD */
  ink: string;
  name: string;
}

/** how long a new picture's name stays beside it (s) */
const NAME_LIFE = 2.6;

export class OmenBadge implements HudPainter {
  private slots: Slot[] = [];
  private t = 0;

  constructor(private hud: Hud, private state: () => BadgeState) {
    registerArtKind('arcana', arcanaArt);
    hud.painters.push(this);
  }

  /** an omen paid out: its card hops */
  ping() {
    const s = this.slots.find((q) => q.key.startsWith('omen:'));
    if (s) s.pop = Math.max(s.pop, 0.7);
  }

  /** what to show this frame (a slot keeps its pop and age across frames while its key holds) */
  private sync() {
    const st = this.state();
    const want: Omit<Slot, 'pop' | 'age'>[] = [];
    const o = omenById(st.omen);
    if (o && !o.none) want.push({ key: 'omen:' + o.id, art: 'arcana:' + o.id, ink: '#ffe08a', name: `${o.num}  ${o.name}` });
    const r = routeById(st.route);
    if (r) want.push({ key: 'route:' + r.id, art: 'model:' + r.prop, ink: r.accent, name: r.title });
    if (want.length === this.slots.length && want.every((w, i) => w.key === this.slots[i].key)) return;
    this.slots = want.map((w) => {
      const had = this.slots.find((q) => q.key === w.key);
      return { ...w, pop: had ? had.pop : 1, age: had ? had.age : 0 };
    });
  }

  paint(c: CanvasRenderingContext2D, dt: number) {
    this.t += dt;
    this.sync();
    const hud = this.hud;
    const A = hud.anchors;
    if (!hud.visible || A.slide > 0.98 || !this.slots.length) return;
    const k = Math.min(1.25, Math.max(0.8, hud.uiK || 1));
    const sz = Math.round(SZ * k);
    // on the purse's row, right of its count (clear of the bounty board above and the ladder below)
    const gold = String(Math.round(hud.last?.gold ?? 0));
    const x0 = Math.round(A.coin.x + 10 + pixelTextWidth(gold, 16) + 8 - A.slide * 160), y0 = Math.round(A.coin.y - sz / 2);
    this.slots.forEach((s, i) => {
      s.pop = Math.max(0, s.pop - dt * 1.8);
      s.age += dt;
      const x = x0 + i * (sz + 3);
      const bounce = Math.round(-Math.sin(s.pop * Math.PI) * 6 * Math.min(1, s.pop * 3));
      const bob = Math.round(Math.sin(this.t * 1.6 + i * 1.9) * 0.6);
      drawArt(c, s.art, x, y0 + bounce + bob, sz, sz, hud.res);
    });
    // a new one's name, once, small, beside the pictures (the newest only)
    const fresh = this.slots.filter((s) => s.age < NAME_LIFE).pop();
    if (fresh) {
      const t = fresh.age;
      c.globalAlpha = Math.min(1, t / 0.25) * Math.min(1, (NAME_LIFE - t) / 0.5);
      text3dReveal(c, fresh.name.toUpperCase(), x0 + this.slots.length * (sz + 3) + 3, y0 + Math.round(sz / 2) - 8, { face: fresh.ink, depth: 1, shadow: 0.35 }, t / 0.5);
      c.globalAlpha = 1;
    }
  }

  dispose() {
    const i = this.hud.painters.indexOf(this);
    if (i >= 0) this.hud.painters.splice(i, 1);
  }
}
