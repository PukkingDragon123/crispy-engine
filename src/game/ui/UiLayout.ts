// UI LAYOUT: one shared record of where the 2D UI panels sit on screen this frame (css px), so
// the separate layers (the run HUD, the trail ledger's notes, the unlock card, the shop) keep
// clear of each other. Each layer replaces its own rects every frame it draws; rects a few
// frames old are forgotten. A MODAL rect (the unlock card, the shop's ware card) is a panel the
// player is reading: side notes fade while one is up, and toasts drop below it or wait.
// Rects of one owner that share a group may overlap (one composite piece); every other pair
// must not, and overlaps() lists any that do (a QA hook: window.__uiLayout.overlaps()).
export interface URect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface LRect extends URect {
  id: string;
  /** rects of one owner in the same group may overlap */
  g?: string;
  modal?: boolean;
  /** a side note or toast: it makes way for a modal panel (a modal panel is placed ignoring it) */
  soft?: boolean;
}

const owners = new Map<string, { rects: LRect[]; t: number; f: number }>();
const zones = new Map<string, { rects: URect[]; t: number; f: number }>();
/** a layer's rects stay valid until it has missed a few frames and a quarter second (a slow frame never drops them) */
const FRESH = 250;
const now = () => performance.now();
const frame = () => ((window as unknown as { __engine?: { frame?: number } }).__engine?.frame ?? 0);
const fresh = (o: { t: number; f: number }) => now() - o.t < FRESH || frame() - o.f < 3;

export const hitRect = (a: URect, b: URect, pad = 0) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
export const overlapArea = (a: URect, b: URect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

export const UiLayout = {
  /** replace `owner`'s rects for this frame (css px) */
  set(owner: string, rects: LRect[]) {
    owners.set(owner, { rects: rects.filter((r) => r.w > 0 && r.h > 0), t: now(), f: frame() });
  },
  clear(owner: string) {
    owners.delete(owner);
  },
  /** the fresh rects of every other owner */
  others(owner: string, modalOnly = false): LRect[] {
    const out: LRect[] = [];
    for (const [k, o] of owners) if (k !== owner && fresh(o)) for (const r of o.rects) if (!modalOnly || r.modal) out.push(r);
    return out;
  },
  /** is a reading panel (unlock card, ware card) up on another layer */
  modalUp(owner: string) {
    return UiLayout.others(owner, true).length > 0;
  },
  /** every overlapping pair of fresh rects that may not overlap: [owner:id, owner:id] */
  overlaps(): [string, string][] {
    const all: { o: string; r: LRect }[] = [];
    for (const [k, o] of owners) if (fresh(o)) for (const r of o.rects) all.push({ o: k, r });
    const out: [string, string][] = [];
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (a.o === b.o && (a.r.g ?? a.r.id) === (b.r.g ?? b.r.id)) continue;
        if (overlapArea(a.r, b.r) > 1) out.push([a.o + ':' + a.r.id, b.o + ':' + b.r.id]);
      }
    return out;
  },
  /**
   * KEEP-OUT ZONES: pieces of the HUD that world text (enemy callouts) fades off rather than covering (css px).
   * Kept apart from the panel rects, so the overlap check and the panels' own placement never see them.
   */
  zone(owner: string, rects: URect[]) {
    zones.set(owner, { rects, t: now(), f: frame() });
  },
  /** one owner's fresh keep-out zones (css px; none when stale) */
  zonesOf(owner: string): URect[] {
    const o = zones.get(owner);
    return o && fresh(o) ? o.rects : [];
  },
  /** every owner's fresh keep-out zones (css px) */
  allZones(): URect[] {
    const out: URect[] = [];
    for (const o of zones.values()) if (fresh(o)) out.push(...o.rects);
    return out;
  },
  /** is the point (css px) over a fresh keep-out zone, within `padX` / `padY` */
  inZone(x: number, y: number, padX = 0, padY = padX) {
    for (const o of zones.values()) if (fresh(o)) for (const r of o.rects) if (x > r.x - padX && x < r.x + r.w + padX && y > r.y - padY && y < r.y + r.h + padY) return true;
    return false;
  },
  /** every fresh rect (QA) */
  dump() {
    return [...owners].filter(([, o]) => fresh(o)).map(([k, o]) => ({ owner: k, rects: o.rects.map((r) => ({ ...r, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) })) }));
  },
};

if (typeof window !== 'undefined') (window as unknown as { __uiLayout?: unknown }).__uiLayout = UiLayout;
