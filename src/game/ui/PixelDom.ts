// PIXEL DOM: the PixelUI kit for the few screen pieces that still live in the DOM over a 3D
// screen (the results table's buttons, the codex's header / close / controls, the blueprint
// reveal's words, the card picker's hint). The same hand as the hideout's HubUI and the run HUD:
//  - BUTTONS are the hideout's use plate: an iron-cornered wood board (PixelUI.woodPanel) with
//    a bone keycap and the label set in 3D type (Text3D), drawn at UI pixel size and shown at a
//    whole-pixel scale. Hover lights the board and lifts it a pixel; a press knocks it down; a
//    primary board wears a brass lotus on its top edge. They swing in on their nails.
//  - TITLES are Text3D canvases (crisp extruded letterforms), optionally flanked by lotus marks.
//  - THE CONTROLS STRAP is the hideout's stitched leather strap with parchment key chips.
//  - PAPER and TAGS are the authored torn parchment (HudArt nine_parch) and the iron-cornered
//    tag, as 9-slice border images, with ink type on them.
// No soft glows: hard pixel rims and drop shadows only. Pointer events, so taps work as clicks.
import { HUD_ART as ART } from './HudArt';
import { keycap, nine, px, sprite, UI, woodPanel } from './PixelUI';
import { pixelTextWidth } from './HudSprites';
import { T3D, text3dCanvas, uiMark } from './Text3D';
import { touchScreen } from '../../engine/Input';

/** the UI pixel size on screen (the HUD's: 2, or 3 on wide screens) */
export const pxScale = () => (window.innerWidth > 1800 ? 3 : 2);

const RIM = '#2a1408';
let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = `
.pxd-btn{all:unset;box-sizing:border-box;position:relative;display:inline-block;line-height:0;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transform-origin:50% -30%;transition:transform .14s cubic-bezier(.3,1.7,.5,1),filter .14s;filter:drop-shadow(0 var(--pxd-sh,4px) 0 rgba(26,12,4,.55))}
.pxd-btn canvas{display:block;image-rendering:pixelated;pointer-events:none}
.pxd-btn.hot{transform:translateY(var(--pxd-lift,-2px)) rotate(-.7deg)}
.pxd-btn.down{transform:translateY(var(--pxd-px,2px));filter:drop-shadow(0 var(--pxd-px,2px) 0 rgba(26,12,4,.55))}
.pxd-btn[disabled]{cursor:default;filter:grayscale(.6) brightness(.8) drop-shadow(0 var(--pxd-sh,4px) 0 rgba(26,12,4,.55))}
.pxd-in{animation:pxd-swing .75s cubic-bezier(.2,1.3,.4,1) both}
@keyframes pxd-swing{0%{opacity:0;transform:translateY(-22px) rotate(-8deg)}50%{opacity:1;transform:translateY(3px) rotate(3deg)}75%{transform:translateY(-1px) rotate(-1.2deg)}100%{opacity:1;transform:none}}
.pxd-pop{animation:pxd-pop .6s cubic-bezier(.2,1.6,.4,1) both}
@keyframes pxd-pop{0%{opacity:0;transform:scale(.6) translateY(8px)}100%{opacity:1;transform:none}}
.pxd-shine{animation:pxd-shine 1.6s steps(8) 1}
@keyframes pxd-shine{0%,100%{filter:drop-shadow(0 var(--pxd-sh,4px) 0 rgba(26,12,4,.55)) brightness(1)}30%{filter:drop-shadow(0 var(--pxd-sh,4px) 0 rgba(26,12,4,.55)) brightness(1.35)}}
.pxd-img{display:block;image-rendering:pixelated}
.pxd-strap{box-sizing:border-box;display:inline-flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 14px;max-width:96vw;font-family:'Alagard';font-size:clamp(12px,1.7vw,16px);line-height:16px;image-rendering:pixelated;filter:drop-shadow(0 3px 0 rgba(26,12,4,.5))}
.pxd-strap>span{white-space:nowrap}
.pxd-chip{display:inline-block;box-sizing:border-box;margin-right:6px;color:${UI.wood.o};image-rendering:pixelated}
`;
  document.head.appendChild(st);
}

/** run once the Alagard face is loaded (canvases drawn before it would set the fallback face) */
function whenFont(fn: () => void) {
  fn();
  try {
    if (!document.fonts?.check?.('16px Alagard')) void document.fonts.load('16px Alagard').then(fn);
  } catch {
    /* no font loading API */
  }
}

/** a canvas element showing a UI-pixel canvas at a whole-pixel scale */
function show(el: HTMLCanvasElement, src: HTMLCanvasElement, s: number) {
  if (el.width !== src.width || el.height !== src.height) {
    el.width = src.width;
    el.height = src.height;
  }
  const c = el.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.clearRect(0, 0, el.width, el.height);
  c.drawImage(src, 0, 0);
  el.style.width = src.width * s + 'px';
  el.style.height = src.height * s + 'px';
}

/**
 * CSS for crisp DOM type in the 3D-type manner: the face, a hard dark rim all round and a short
 * extrusion stepping down-right (k = screen px per UI px). No blur, no glow.
 */
export function pxType(face: string = T3D.cream, k = 1, rim = RIM) {
  const r = Math.max(1, Math.round(k));
  return `color:${face};text-shadow:${r}px 0 0 ${rim},-${r}px 0 0 ${rim},0 ${r}px 0 ${rim},0 -${r}px 0 ${rim},${r}px ${r}px 0 ${rim},${2 * r}px ${2 * r}px 0 ${rim},${2 * r}px ${3 * r}px 0 rgba(20,10,4,.45)`;
}

// ------------------------------------------------------------------ titles
/** a line of 3D type as an element (Text3D at UI pixel size, shown at the UI scale) */
export function pxTitle(str: string, o: { face?: string; size?: number; marks?: boolean; scale?: number } = {}) {
  const el = document.createElement('canvas');
  el.className = 'pxd-img';
  const paint = () => {
    const s = o.scale ?? pxScale();
    const t = text3dCanvas(str, { face: o.face ?? T3D.gold, size: o.size ?? 16 });
    if (!o.marks) return show(el, t.cv, s);
    // flanked by brass lotus marks, the HUD titles' Egyptian voice
    const lo = uiMark('lotus');
    const gap = 3;
    const w = t.cv.width + (lo.width + gap) * 2, h = Math.max(t.cv.height, lo.height);
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d')!;
    const my = Math.round(t.oy + (o.size ?? 16) * 0.42 - lo.height / 2);
    c.drawImage(lo, 0, my);
    c.drawImage(lo, w - lo.width, my);
    c.drawImage(t.cv, lo.width + gap, Math.round((h - t.cv.height) / 2));
    show(el, cv, s);
  };
  whenFont(paint);
  return el;
}

// ------------------------------------------------------------------ buttons
export interface PxButtonOpts {
  /** a keycap on the board (E, ESC, R...) */
  key?: string;
  /** the main choice: a brass lotus rides its top edge */
  primary?: boolean;
  /** play the swing-in when it appears (default true) */
  swing?: boolean;
  /** hover / press sounds */
  sfx?: (what: 'hover' | 'click') => void;
}
export type PxButton = HTMLButtonElement & { setLabel(s: string): void; setHot(h: boolean): void };

function plate(label: string, key: string | undefined, hot: boolean, primary: boolean) {
  // keycaps mean nothing under a finger: a touch screen shows the bare board
  const kc = key && !touchScreen() ? keycap(key) : null;
  const tw = Math.ceil(pixelTextWidth(label, 16));
  const H = 25, top = primary ? 4 : 0;
  const w = tw + 24 + (kc ? kc.width + 6 : 0);
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = H + top;
  const c = cv.getContext('2d')!;
  c.imageSmoothingEnabled = false;
  c.drawImage(woodPanel(w, H, primary ? 11 : 5, { iron: true, dark: !hot }), 0, top);
  // a brass rail under the lettering of the main choice
  if (primary) {
    px(c, 9, top + H - 5, w - 18, 1, hot ? UI.brass.h : UI.brass.l);
    px(c, 9, top + H - 4, w - 18, 1, UI.brass.d);
  }
  let x = 12;
  if (kc) {
    c.drawImage(kc, 8, top + 5);
    x = 8 + kc.width + 6;
  }
  const t = text3dCanvas(label, { face: hot ? T3D.gold : T3D.cream, size: 16, shadow: 0.5 });
  c.drawImage(t.cv, x - t.ox, top + 4 - t.oy);
  if (primary) {
    const lo = uiMark('lotus');
    c.drawImage(lo, Math.round(w / 2 - lo.width / 2), 0);
  }
  return cv;
}

/** a pixel-art board button (the hideout's use plate); taps, clicks, Enter and Space press it */
export function pxButton(label: string, onClick: () => void, o: PxButtonOpts = {}): PxButton {
  ensureStyle();
  const b = document.createElement('button') as PxButton;
  b.type = 'button';
  b.className = 'pxd-btn' + (o.swing === false ? '' : ' pxd-in');
  b.setAttribute('aria-label', label);
  const cv = document.createElement('canvas');
  b.appendChild(cv);
  let hot = false, lab = label;
  const paint = () => {
    const s = pxScale();
    b.style.setProperty('--pxd-px', s + 'px');
    b.style.setProperty('--pxd-lift', -s + 'px');
    b.style.setProperty('--pxd-sh', 2 * s + 'px');
    show(cv, plate(lab, o.key, hot, !!o.primary), s);
  };
  b.setHot = (h: boolean) => {
    if (h === hot) return;
    hot = h;
    b.classList.toggle('hot', h);
    paint();
  };
  b.setLabel = (s: string) => {
    lab = s;
    b.setAttribute('aria-label', s);
    paint();
  };
  b.addEventListener('pointerenter', () => {
    if (b.disabled) return;
    b.setHot(true);
    o.sfx?.('hover');
  });
  b.addEventListener('pointerleave', () => {
    b.setHot(false);
    b.classList.remove('down');
  });
  b.addEventListener('focus', () => b.setHot(true));
  b.addEventListener('blur', () => b.setHot(false));
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    b.classList.add('down');
  });
  b.addEventListener('mousedown', (e) => e.stopPropagation());
  b.addEventListener('pointerup', () => b.classList.remove('down'));
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (b.disabled) return;
    o.sfx?.('click');
    onClick();
  });
  b.addEventListener('animationend', () => b.classList.remove('pxd-in', 'pxd-pop', 'pxd-shine'));
  whenFont(paint);
  return b;
}

// ------------------------------------------------------------------ the controls strap
let strapURL = '', chipURL = '';
function frameURL(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  draw(c);
  return cv.toDataURL();
}
/** the stitched leather strap with brass rivets (9-slice: 4 px caps) */
function strapFrame() {
  return (strapURL ||= frameURL(16, 13, (c) => {
    const L = UI.leather;
    px(c, 0, 0, 16, 13, L.o);
    px(c, 1, 1, 14, 11, L.m);
    px(c, 1, 1, 14, 1, L.l);
    px(c, 1, 11, 14, 1, L.d);
    for (let x = 4; x < 12; x += 3) {
      px(c, x, 2, 1, 1, '#a8885a');
      px(c, x, 10, 1, 1, '#a8885a');
    }
    for (const x of [1, 13]) {
      px(c, x, 5, 2, 3, UI.brass.d);
      px(c, x, 5, 1, 1, UI.brass.h);
    }
  }));
}
/** a parchment key chip with a dark rim and a lit top */
function chipFrame() {
  return (chipURL ||= frameURL(8, 10, (c) => {
    const P = UI.parch;
    px(c, 0, 0, 8, 10, UI.wood.o);
    px(c, 1, 1, 6, 7, P.l);
    px(c, 1, 8, 6, 1, P.d);
    px(c, 1, 1, 6, 1, P.h);
  }));
}
/**
 * The controls strap, in the hideout's grammar: "A / D: turn the page · Esc: close" becomes
 * parchment key chips and cream type on a stitched leather strap. Returns the element; call
 * `set(text)` on it to change the line.
 */
export function pxStrap(hint: string) {
  ensureStyle();
  const el = document.createElement('div') as HTMLDivElement & { set(s: string): void };
  el.className = 'pxd-strap';
  el.set = (s: string) => {
    const S = pxScale();
    el.style.padding = `${S + 3}px ${6 * S}px`;
    el.style.border = `${4 * S}px solid transparent`;
    el.style.borderImage = `url(${strapFrame()}) 4 fill / ${4 * S}px / 0 stretch`;
    el.textContent = '';
    for (const q of s.split('·').map((t) => t.trim()).filter(Boolean)) {
      const m = /^([^:]{1,28}):\s*(.+)$/.exec(q);
      const seg = document.createElement('span');
      if (m) {
        const k = document.createElement('span');
        k.className = 'pxd-chip';
        k.textContent = m[1];
        k.style.cssText = `padding:1px 3px 0;border:${2 * S}px solid transparent;border-image:url(${chipFrame()}) 2 fill / ${2 * S}px / 0 stretch`;
        seg.appendChild(k);
      }
      const t = document.createElement('span');
      t.textContent = m ? m[2] : q;
      t.style.cssText = pxType(T3D.cream, 1);
      seg.appendChild(t);
      el.appendChild(seg);
    }
  };
  el.set(hint);
  return el;
}

// ------------------------------------------------------------------ paper and tags
let parchURL = '', tagURL = '';
/** CSS for a block of torn parchment (the authored HudArt frame) with ink type on it */
export function pxPaperStyle(extra = '') {
  ensureStyle();
  parchURL ||= nine(ART.nine_parch, 24, 24, 8).toDataURL();
  const S = pxScale();
  return `box-sizing:border-box;border:${8 * S}px solid transparent;border-image:url(${parchURL}) 8 fill / ${8 * S}px / 0 round;image-rendering:pixelated;filter:drop-shadow(0 ${2 * S}px 0 rgba(26,12,4,.5));font-family:'Alagard';color:#3a1c0a;${extra}`;
}
/** CSS for a hover tag: a parchment chip with iron corners and ink type, like the hideout's */
export function pxTagStyle(extra = '') {
  ensureStyle();
  tagURL ||= frameURL(10, 10, (c) => {
    const P = UI.parch;
    px(c, 0, 0, 10, 10, P.o);
    px(c, 1, 1, 8, 8, P.l);
    px(c, 1, 1, 8, 1, P.h);
    px(c, 1, 8, 8, 1, P.d);
    for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) {
      px(c, x, y, 2, 2, UI.iron.o);
      px(c, x, y, 1, 1, UI.iron.l);
    }
  });
  const S = pxScale();
  return `box-sizing:border-box;padding:${S}px ${3 * S}px 0;border:${3 * S}px solid transparent;border-image:url(${tagURL}) 3 fill / ${3 * S}px / 0 stretch;image-rendering:pixelated;filter:drop-shadow(0 ${S}px 0 rgba(26,12,4,.55));font-family:'Alagard';font-size:16px;line-height:18px;color:#2e1c0e;white-space:nowrap;text-shadow:none;${extra}`;
}

/**
 * The cinematics' SKIP: a small board with its keycap in the bottom-right corner (no keycap on a
 * touch screen). Fires on the press itself, so a cutscene's own pointer handlers never see it.
 */
export function pxSkip(onSkip: () => void) {
  const b = pxButton('SKIP', () => {}, { key: 'ESC', swing: false });
  b.style.cssText = 'position:absolute;right:3vw;bottom:4vh;z-index:9;opacity:.85';
  b.addEventListener('pointerdown', () => onSkip());
  return b;
}

/** re-export for screens that place a lone sprite (a seal, a mark) */
export { sprite as pxSprite };
