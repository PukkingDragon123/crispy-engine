// PIXEL DOM: the painted UI kit for the few screen pieces that still live in the DOM over a 3D
// screen (the results table's buttons, the codex's header / close / controls, the blueprint
// reveal's words, the card picker's hint). The same hand as the run HUD (ui/InkPanel), painted
// at screen resolution so it stays crisp at any size:
//  - BUTTONS are the hideout's use plate: a painted, brass-bracketed wood board with an inked
//    bone key cap and the label set in 3D type (Text3D). Hover lights the board and lifts it;
//    a press knocks it down; a primary board wears a brass boss on its top edge and a brass
//    rail under its lettering. They swing in on their nails.
//  - TITLES are Text3D canvases (crisp extruded letterforms), optionally flanked by the kit's gilt lozenges.
//  - THE CONTROLS STRAP is the kit's walnut plaque with the kit's carved key caps (KitBake.key).
//  - PAPER and TAGS are inked, ruled parchment as 9-slice border images, with ink type on them.
// Soft painted shadows, no glows. Pointer events, so taps work as clicks.
import { drawPanel, inkKey, panel, uiK, uiScale } from './InkPanel';
import { pixelTextWidth } from './HudSprites';
import { T3D, text3dCanvas } from './Text3D';
import { markBake } from './HudMarks';
import { touchScreen } from '../../engine/Input';
import { KitBake, drawKit } from './kit/KitBake';

/** the UI pixel size on screen (the HUD's: 2, or 3 on wide screens) */
export const pxScale = () => uiScale();

const RIM = '#2a1408';
let styled = false;
function ensureStyle() {
  if (styled) return;
  styled = true;
  const st = document.createElement('style');
  st.textContent = `
.pxd-btn{all:unset;box-sizing:border-box;position:relative;display:inline-block;line-height:0;cursor:pointer;pointer-events:auto;touch-action:manipulation;-webkit-tap-highlight-color:transparent;transform-origin:50% -30%;transition:transform .14s cubic-bezier(.3,1.7,.5,1),filter .14s;filter:drop-shadow(0 var(--pxd-sh,4px) var(--pxd-px,2px) rgba(26,12,4,.5))}
.pxd-btn canvas{display:block;pointer-events:none}
.pxd-btn.hot{transform:translateY(var(--pxd-lift,-2px)) rotate(-.7deg)}
.pxd-btn.down{transform:translateY(var(--pxd-px,2px));filter:drop-shadow(0 var(--pxd-px,2px) var(--pxd-px,2px) rgba(26,12,4,.5))}
.pxd-btn[disabled]{cursor:default;filter:grayscale(.6) brightness(.8) drop-shadow(0 var(--pxd-sh,4px) var(--pxd-px,2px) rgba(26,12,4,.5))}
.pxd-in{animation:pxd-swing .75s cubic-bezier(.2,1.3,.4,1) both}
@keyframes pxd-swing{0%{opacity:0;transform:translateY(-22px) rotate(-8deg)}50%{opacity:1;transform:translateY(3px) rotate(3deg)}75%{transform:translateY(-1px) rotate(-1.2deg)}100%{opacity:1;transform:none}}
.pxd-pop{animation:pxd-pop .6s cubic-bezier(.2,1.6,.4,1) both}
@keyframes pxd-pop{0%{opacity:0;transform:scale(.6) translateY(8px)}100%{opacity:1;transform:none}}
.pxd-shine{animation:pxd-shine 1.6s ease-in-out 1}
@keyframes pxd-shine{0%,100%{filter:drop-shadow(0 var(--pxd-sh,4px) var(--pxd-px,2px) rgba(26,12,4,.5)) brightness(1)}30%{filter:drop-shadow(0 var(--pxd-sh,4px) var(--pxd-px,2px) rgba(26,12,4,.5)) brightness(1.3)}}
.pxd-img{display:block;image-rendering:pixelated}
.pxd-strap{box-sizing:border-box;display:inline-flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:6px 14px;max-width:96vw;font-family:'Alagard';font-size:clamp(12px,1.7vw,16px);line-height:16px;filter:drop-shadow(0 2px 3px rgba(26,12,4,.5))}
.pxd-strap>span{white-space:nowrap}
.pxd-chip{display:inline-block;box-sizing:border-box;margin-right:6px;color:#3a200e}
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

/** a canvas element showing a canvas painted at `k` device px per UI px, at `s` css px per UI px */
function showHi(el: HTMLCanvasElement, src: HTMLCanvasElement, k: number, s: number) {
  if (el.width !== src.width || el.height !== src.height) {
    el.width = src.width;
    el.height = src.height;
  }
  const c = el.getContext('2d')!;
  c.clearRect(0, 0, el.width, el.height);
  c.drawImage(src, 0, 0);
  el.style.width = (src.width / k) * s + 'px';
  el.style.height = (src.height / k) * s + 'px';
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
  let tries = 0;
  const paint = () => {
    const s = o.scale ?? pxScale();
    const t = text3dCanvas(str, { face: o.face ?? T3D.gold, size: o.size ?? 16 });
    if (!o.marks) return show(el, t.cv, s);
    // flanked by the UI kit's gilt lozenges (Blender kit bakes at screen resolution), the HUD titles' Egyptian voice
    const k = Math.max(1, Math.round(s * (window.devicePixelRatio || 1)));
    const mh = Math.round((o.size ?? 16) * 0.5);
    const m = markBake('lozenge', mh, k);
    if (!m) {
      // the kit is still loading: the bare title for now, the marks once it is in
      show(el, t.cv, s);
      if (tries++ < 120) requestAnimationFrame(paint);
      return;
    }
    const gap = 4;
    const w = t.cv.width + (m.w + gap) * 2, h = Math.max(t.cv.height, m.h);
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(w * k);
    cv.height = Math.ceil(h * k);
    const c = cv.getContext('2d')!;
    c.setTransform(k, 0, 0, k, 0, 0);
    c.imageSmoothingEnabled = false;
    const my = Math.round(t.oy + (o.size ?? 16) * 0.42 - m.h / 2);
    drawKit(c, m, 0, my);
    drawKit(c, m, w - m.w, my);
    c.drawImage(t.cv, m.w + gap, Math.round((h - t.cv.height) / 2));
    showHi(el, cv, k, s);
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

/**
 * The board as the Blender kit's carved plank (KitBake: idle, hover with its ember edges and a glint band
 * `glint` 0..1 running across it, pressed), its label in the kit's 3D Alagard type; the keycap rides at its
 * left end. Null until the kit has loaded (the painted board stands in).
 */
function kitPlate(label: string, key: string | undefined, st: 'idle' | 'hover' | 'press', primary: boolean, K: number, glint?: number) {
  const kc = key && !touchScreen() ? inkKey(key, K, st !== 'idle') : null;
  const H = 25, M = 3;
  const pb = KitBake.button(label.toUpperCase(), H, K, st, { style: primary ? 'gilt' : 'cream', glint });
  if (!pb) return null;
  const lead = kc ? kc.w + 5 : 0;
  const w = Math.ceil(pb.w + lead);
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((w + M * 2) * K);
  cv.height = Math.ceil((H + M * 2) * K);
  const c = cv.getContext('2d')!;
  c.setTransform(K, 0, 0, K, M * K, M * K);
  drawKit(c, pb, lead, 0);
  if (kc) drawPanel(c, kc, 0, (H - kc.h) / 2);
  return cv;
}

function plate(label: string, key: string | undefined, hot: boolean, primary: boolean, K: number) {
  // keycaps mean nothing under a finger: a touch screen shows the bare board
  const kc = key && !touchScreen() ? inkKey(key, K, hot) : null;
  const t = text3dCanvas(label, { face: hot ? T3D.gold : T3D.cream, size: 16, shadow: 0.5 });
  const tw = Math.ceil(pixelTextWidth(label, 16));
  const H = 25, top = primary ? 5 : 0, M = 2;
  const w = Math.ceil((tw + 24 + (kc ? kc.w + 6 : 0)) / 2) * 2;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((w + M * 2) * K);
  cv.height = Math.ceil((H + top + M * 2) * K);
  const c = cv.getContext('2d')!;
  c.setTransform(K, 0, 0, K, M * K, M * K);
  drawPanel(c, panel('wood', w, H, K, { seed: primary ? 11 : 5, iron: true, flat: true, lit: hot, dim: !hot }), 0, top);
  // a brass rail under the lettering of the main choice
  if (primary) {
    const g = c.createLinearGradient(0, top + H - 6, 0, top + H - 3.5);
    g.addColorStop(0, hot ? '#fff0b0' : '#e2b860');
    g.addColorStop(1, '#6a4818');
    c.fillStyle = g;
    c.fillRect(9, top + H - 6, w - 18, 2.4);
    c.strokeStyle = 'rgba(42,22,10,0.8)';
    c.lineWidth = 0.45;
    c.strokeRect(9, top + H - 6, w - 18, 2.4);
  }
  let x = 12;
  if (kc) {
    drawPanel(c, kc, 8, top + 4.5);
    x = 8 + kc.w + 6;
  }
  c.imageSmoothingEnabled = false;
  c.drawImage(t.cv, x - t.ox, top + 4 - t.oy);
  if (primary) {
    // a brass boss riveted to the top edge
    drawPanel(c, panel('brass', 22, 8, K, { seed: 2, shape: 'capsule', flat: true, lit: hot }), w / 2 - 11, 0.5);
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
  let hot = false, down = false, lab = label, glint: number | undefined, tries = 0, sweep = 0, hadKit = false;
  const paint = () => {
    const s = pxScale();
    b.style.setProperty('--pxd-px', s + 'px');
    b.style.setProperty('--pxd-lift', -s + 'px');
    b.style.setProperty('--pxd-sh', 2 * s + 'px');
    const K = uiK(s);
    const kp = kitPlate(lab, o.key, down ? 'press' : hot ? 'hover' : 'idle', !!o.primary, K, glint);
    if (kp) {
      tries = 0;
      hadKit = true;
      return showHi(cv, kp, K, s);
    }
    // (a plank already showing keeps its last picture while this frame's bakes are spent)
    if (hadKit) {
      if (tries++ < 200) setTimeout(paint, 40);
      return;
    }
    showHi(cv, plate(lab, o.key, hot, !!o.primary, K), K, s);
    // the kit is still loading (or this frame's bakes are spent): try again shortly
    if (tries++ < 200) setTimeout(paint, 100);
  };
  /** the hover's glint: a light band runs once across the plank */
  const runSweep = () => {
    const id = ++sweep, t0 = performance.now();
    const step = () => {
      if (id !== sweep || !hot) return;
      const t = (performance.now() - t0) / 380;
      glint = t < 1 ? t : undefined;
      paint();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  b.setHot = (h: boolean) => {
    if (h === hot) return;
    hot = h;
    b.classList.toggle('hot', h);
    glint = undefined;
    paint();
    if (h) runSweep();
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
  const setDown = (d: boolean) => {
    if (d === down) return;
    down = d;
    paint();
  };
  b.addEventListener('pointerleave', () => {
    b.setHot(false);
    b.classList.remove('down');
    setDown(false);
  });
  b.addEventListener('focus', () => b.setHot(true));
  b.addEventListener('blur', () => b.setHot(false));
  b.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    b.classList.add('down');
    setDown(true);
  });
  b.addEventListener('mousedown', (e) => e.stopPropagation());
  b.addEventListener('pointerup', () => {
    b.classList.remove('down');
    setDown(false);
  });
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
const frames = new Map<string, string>();
/** a painted panel as a 9-slice border image: its data URL and the slice in source px */
function frame(kind: Parameters<typeof panel>[0], w: number, h: number, edge: number, k: number, o: Parameters<typeof panel>[4] = {}) {
  // parchment is the UI kit's own burnt-edged sheet once the kit has loaded (a bake of the Blender kit)
  const kp = kind === 'parch' ? KitBake.sheet('wood', w, h, k) : null;
  const key = `${kp ? 'kit|' : ''}${kind}|${w}|${h}|${k}|${JSON.stringify(o)}`;
  let url = frames.get(key);
  if (!url) {
    url = (kp ? kp.cv : panel(kind, w, h, k, { ...o, flat: true }).cv).toDataURL();
    frames.set(key, url);
  }
  return { url, slice: Math.round((edge + (kp ? kp.m : 1)) * k) };
}
/** the kit's walnut plaque as a 3-slice border image (its volute ends kept, its middle stretched) */
const plaques = new Map<string, string>();
function plaqueImage(K: number) {
  const kp = KitBake.strip('plq', 120, 18, K);
  if (!kp) return null;
  const key = `${K}`;
  let url = plaques.get(key);
  if (!url) plaques.set(key, (url = kp.cv.toDataURL()));
  const end = (kp.h / 0.14) * 0.09;
  return { url, m: kp.m, end, k: K };
}
/**
 * The controls strap, in the hideout's grammar: "A / D: turn the page · Esc: close" becomes
 * parchment key chips and cream type on a stitched leather strap. Returns the element; call
 * `set(text)` on it to change the line.
 */
export function pxStrap(hint: string) {
  ensureStyle();
  const el = document.createElement('div') as HTMLDivElement & { set(s: string): void; terse(on: boolean): void };
  el.className = 'pxd-strap';
  let terse = false, last = hint, tries = 0;
  /** after a screen's first visits (meta Hints): the keycaps alone, a tiny glyph row; the words go */
  el.terse = (on: boolean) => {
    if (on === terse) return;
    terse = on;
    el.set(last);
  };
  el.set = (s: string) => {
    last = s;
    const S = pxScale();
    const K = uiK(S);
    const ch = frame('key', 28, 14, 3.5, K, { seed: 3 });
    const pq = plaqueImage(K);
    if (pq) {
      // the UI kit's walnut plaque with its gilt beads and volute ends
      const mv = Math.round(pq.m * K), mh = Math.round((pq.m + pq.end) * K);
      el.style.padding = `${S + 1}px ${4 * S}px`;
      el.style.border = `${pq.m * S}px solid transparent`;
      el.style.borderLeftWidth = el.style.borderRightWidth = `${(pq.m + pq.end) * S}px`;
      el.style.borderImage = `url(${pq.url}) ${mv} ${mh} fill / ${pq.m * S}px ${(pq.m + pq.end) * S}px / 0 stretch`;
    } else {
      const st = frame('leather', 120, 16, 4.5, K, { seed: 4, r: 4 });
      el.style.padding = `${S + 3}px ${6 * S}px`;
      el.style.border = `${4.5 * S}px solid transparent`;
      el.style.borderImage = `url(${st.url}) ${st.slice} fill / ${5.5 * S}px / 0 round stretch`;
      // (the kit is still loading: the plaque replaces the strap when it lands)
      if (tries++ < 100) setTimeout(() => el.set(last), 150);
    }
    el.textContent = '';
    let missed = false;
    for (const q of s.split('·').map((t) => t.trim()).filter(Boolean)) {
      const m = /^([^:]{1,28}):\s*(.+)$/.exec(q);
      // (terse: pointer gestures go too; the keys that act stay)
      if (terse && (!m || /^(HOVER|HOLD|TAP AGAIN|RIGHT-DRAG|DRAG)$/i.test(m[1].trim()))) continue;
      const seg = document.createElement('span');
      if (m) {
        // each key the kit's carved cap (ivory in a brass bezel, its letters cut in); a word that is not a key
        // (HOVER, DRAG) or a cap not baked yet wears the painted chip
        const word = m[1].trim();
        const kp = word.length <= 6 ? KitBake.key(word, 16, K) : null;
        if (kp) {
          const cv = document.createElement('canvas');
          cv.className = 'pxd-chip';
          showHi(cv, kp.cv, K, S);
          cv.style.margin = `${-kp.m * S}px ${6 - kp.m * S}px ${-kp.m * S}px ${-kp.m * S}px`;
          cv.style.verticalAlign = 'middle';
          seg.appendChild(cv);
        } else {
          if (word.length <= 6) missed = true;
          const k = document.createElement('span');
          k.className = 'pxd-chip';
          k.textContent = m[1];
          k.style.cssText = `padding:1px 3px 0;border:${2 * S}px solid transparent;border-image:url(${ch.url}) ${ch.slice} fill / ${2.5 * S}px / 0 stretch`;
          seg.appendChild(k);
        }
      }
      if (!terse) {
        const t = document.createElement('span');
        t.textContent = m ? m[2] : q;
        t.style.cssText = pxType(T3D.cream, 1);
        seg.appendChild(t);
      }
      el.appendChild(seg);
    }
    el.style.opacity = terse ? '0.8' : '';
    el.style.gap = terse ? '4px 8px' : '';
    if (missed && pq && tries++ < 100) setTimeout(() => el.set(last), 120);
  };
  el.set(hint);
  return el;
}

// ------------------------------------------------------------------ paper and tags
/** CSS for a block of torn, ruled parchment with ink type on it */
export function pxPaperStyle(extra = '') {
  ensureStyle();
  const S = pxScale();
  const f = frame('parch', 96, 96, 8, uiK(S), { seed: 7 });
  return `box-sizing:border-box;border:${8 * S}px solid transparent;border-image:url(${f.url}) ${f.slice} fill / ${9 * S}px / 0 round;filter:drop-shadow(0 ${S}px ${2 * S}px rgba(26,12,4,.5));font-family:'Alagard';color:#3a1c0a;${extra}`;
}
/** CSS for a hover tag: a small inked parchment chip with ink type */
export function pxTagStyle(extra = '') {
  ensureStyle();
  const S = pxScale();
  const f = frame('parch', 40, 20, 4, uiK(S), { seed: 9, r: 2.5 });
  return `box-sizing:border-box;padding:${S}px ${3 * S}px 0;border:${3 * S}px solid transparent;border-image:url(${f.url}) ${f.slice} fill / ${4 * S}px / 0 stretch;filter:drop-shadow(0 ${S}px ${S}px rgba(26,12,4,.5));font-family:'Alagard';font-size:16px;line-height:18px;color:#2e1c0e;white-space:nowrap;text-shadow:none;${extra}`;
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

