// The worn-gear rack in the run HUD: a brass-rimmed, leather-lined socket for each piece you
// wear, beside the pockets (above the health vessel), holding the piece's inked illustration
// (ui/ItemArt, drawn from its real model) with a cut gem in its rarity colour at its foot (the
// real gem model, inked too). It paints into the HUD canvas at screen resolution and follows
// the HUD's own anchors, so it slides away with the rest of the HUD. A newly worn piece pops in.
import type * as THREE from 'three';
import type { Hud, HudPainter } from './Hud';
import { Equipment, GEAR_SLOTS, GearId, GearSlot, gearHex } from '../player/Equipment';
import { drawPanel, panel } from './InkPanel';
import { KitBake, drawKit } from './kit/KitBake';
import { drawArt } from './ItemArt';

const PW = 22, PH = 24; // socket size in HUD px

interface Slot {
  slot: GearSlot;
  id: GearId | null;
  pop: number;
}

export class GearHud implements HudPainter {
  private slots: Slot[] = GEAR_SLOTS.map((slot) => ({ slot, id: null, pop: 0 }));
  private t = 0;

  constructor(_scene: THREE.Scene, private hud: Hud, private eq: Equipment) {
    hud.painters.push(this);
  }

  /** ticks with the run (the drawing happens in paint, with the HUD) */
  update(dt: number) {
    this.t += dt;
    for (const sl of this.slots) {
      const id = this.eq.get(sl.slot);
      if (id !== sl.id) {
        sl.pop = sl.id === null && id === null ? 0 : 1;
        sl.id = id;
      }
      sl.pop = Math.max(0, sl.pop - dt * 2.5);
    }
  }

  paint(c: CanvasRenderingContext2D) {
    const hud = this.hud;
    const A = hud.anchors;
    if (!hud.visible || A.slide > 0.98) return;
    const K = hud.res;
    // right of the pockets that show (or where the first would be, over the vitals plinth)
    const filled = A.items.filter((it) => it.count > 0);
    const last = filled[filled.length - 1], first = A.items[0];
    const x0 = last ? last.x + last.size / 2 + 6 : first ? first.x - first.size / 2 : (A.frame ? A.frame.glass.x0 : 30);
    const yc = last ? last.y : first ? first.y : (A.frame ? A.frame.vitals.y - 17 : 40);
    let col = 0;
    this.slots.forEach((sl, i) => {
      if (!sl.id) return;
      const x = x0 + col++ * (PW + 3), y = yc - PH / 2 + Math.sin(this.t * 1.7 + i) * 0.4;
      // a gilt stone well (no round pieces in the HUD)
      const md = KitBake.frame('stone', PW, PW, K, { rail: 3, gilt: true, dark: true });
      if (md) drawKit(c, md, x, y + (PH - PW) / 2);
      else drawPanel(c, panel('socket', PW, PH, K, { seed: 20 + i, r: 4 }), x, y);
      const k = 1 + Math.sin(Math.min(1, sl.pop) * Math.PI) * 0.35;
      const S = 19 * k;
      drawArt(c, 'gear:' + sl.id, x + PW / 2 - S / 2, y + PH / 2 - S / 2 - 1.5, S, S, K);
      const g = 7 * (1 + sl.pop * 0.5);
      drawArt(c, 'gem:' + gearHex(sl.id).toString(16).padStart(6, '0'), x + PW / 2 - g / 2, y + PH - g * 0.62, g, g, K);
    });
  }

  dispose() {
    const i = this.hud.painters.indexOf(this);
    if (i >= 0) this.hud.painters.splice(i, 1);
  }
}
