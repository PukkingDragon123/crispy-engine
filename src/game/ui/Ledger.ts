// TAB: the bounty hunter's ledger. Core stats with bars, every derived stat,
// and on hover the exact math: base formula, flat adds, % adds,
// multipliers, cap, total, each line tagged with its source.
// Drawn in the UI kit's hand (ui/PixelDom, ui/InkPanel): a torn, ruled parchment sheet
// centred on the screen over a dimmed run, a Text3D title between brass lotus marks, dark
// ink type, painted bars (each stat's colour poured into an inked leather channel), a
// parchment tag for the math (an item's or a worn piece's inked illustration beside its
// line, ui/ItemArt) and the leather controls strap. No soft glows.
import type { StatSheet, StatId, CoreStat } from '../combat/Stats';
import { CORE_INFO, DERIVED_INFO, fmtStat } from '../combat/Stats';
import { pxPaperStyle, pxScale, pxStrap, pxTitle } from './PixelDom';
import { drawPanel, panel, uiK } from './InkPanel';
import { ItemArt } from './ItemArt';
import { T3D } from './Text3D';

const SHOW: StatId[] = ['maxHp', 'regen', 'armor', 'physRes', 'magicRes', 'gunDmg', 'meleeDmg', 'magicDmg', 'critChance', 'critDmg', 'fireRate', 'reloadSpeed', 'ammo', 'statusPower', 'statusChance', 'moveSpeed', 'accel', 'jump', 'dodge', 'cdr', 'lifesteal', 'pickupRange', 'bountyGain', 'goldGain', 'ultCharge', 'scorpions', 'pierce'];

const pretty = (src: string) => src.replace(/^up:/, '').replace(/^item:/, '').replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim();

const INK = '#3a1c0a', INK_DIM = '#7a5430', INK_UP = '#22600e';
const BAR_W = 104, BAR_H = 9;

/** a ramp for the bar fill from one stat colour */
function ramp(hex: string) {
  const n = parseInt(hex.slice(1, 7), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const at = (k: number, w = 0) => `rgb(${Math.round(Math.min(255, r * k + (255 - r * k) * w))},${Math.round(Math.min(255, g * k + (255 - g * k) * w))},${Math.round(Math.min(255, b * k + (255 - b * k) * w))})`;
  return { o: at(0.25), d: at(0.62), m: at(1), l: at(1, 0.35), h: at(1, 0.7) };
}

/** a core stat's bar: the stat's colour poured into an inked leather channel, painted at screen resolution */
function statBar(frac: number, color: string) {
  const S = pxScale(), K = uiK(S), M = 1;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil((BAR_W + M * 2) * K);
  cv.height = Math.ceil((BAR_H + M * 2) * K);
  const c = cv.getContext('2d')!;
  c.setTransform(K, 0, 0, K, M * K, M * K);
  drawPanel(c, panel('leather', BAR_W, BAR_H, K, { seed: 8, r: 3, dim: true, flat: true }), 0, 0);
  const f = Math.max(0, Math.min(1, frac));
  if (f > 0.01) {
    const R = ramp(color);
    const fw = Math.max(4, (BAR_W - 3) * f), x0 = 1.5, y0 = 1.5, h = BAR_H - 3;
    c.save();
    c.beginPath();
    c.roundRect(x0, y0, fw, h, 2);
    c.clip();
    const g = c.createLinearGradient(0, y0, 0, y0 + h);
    g.addColorStop(0, R.h);
    g.addColorStop(0.35, R.m);
    g.addColorStop(1, R.d);
    c.fillStyle = g;
    c.fillRect(x0, y0, fw, h);
    // brushed streaks along the pour and a wet highlight
    c.globalAlpha = 0.18;
    c.fillStyle = R.o;
    for (let i = 0; i < fw; i += 5.5) c.fillRect(x0 + i, y0 + h * 0.55, 2.2, h * 0.45);
    c.globalAlpha = 0.55;
    c.fillStyle = R.h;
    c.fillRect(x0 + 1.5, y0 + 0.8, fw - 3, 0.9);
    c.restore();
    // the lead edge, inked
    c.strokeStyle = 'rgba(42,22,10,0.75)';
    c.lineWidth = 0.55;
    c.beginPath();
    c.moveTo(x0 + fw, y0 + 0.4);
    c.lineTo(x0 + fw, y0 + h - 0.4);
    c.stroke();
  }
  cv.style.cssText = `display:block;width:${(BAR_W + M * 2) * S}px;height:${(BAR_H + M * 2) * S}px`;
  return cv;
}

/** a stat source's picture (a consumable's or a worn piece's inked illustration) as an inline image, or '' */
const artURL = new Map<string, string>();
function srcArt(src: string) {
  const m = /^(item|gear):([A-Za-z0-9]+)/.exec(src);
  if (!m) return '';
  const key = m[1] + ':' + m[2];
  let u = artURL.get(key);
  if (!u) {
    const cv = ItemArt.get(key, 48);
    if (!cv) return '';
    u = cv.toDataURL();
    if (cv.width >= 48) artURL.set(key, u);
  }
  return `<img src="${u}" alt="" style="width:22px;height:22px;vertical-align:-6px;margin-right:3px">`;
}

export class Ledger {
  open = false;
  private root: HTMLDivElement;
  private el: HTMLDivElement;
  private detail: HTMLDivElement;
  /** `notes`: the ride's notes, newest last (the HUD's toast log): every note said on the trail stays readable here */
  constructor(parent: HTMLElement, private stats: StatSheet, private notes?: () => { text: string; sub?: string }[]) {
    // the run dims behind the sheet (the HUD stays there, quiet, but nothing fights the page)
    this.root = document.createElement('div');
    this.root.style.cssText = 'position:absolute;inset:0;z-index:8;display:none;align-items:center;justify-content:center;background:rgba(14,8,4,.45);pointer-events:none';
    this.el = document.createElement('div');
    this.el.style.cssText = pxPaperStyle(`position:relative;width:min(600px,92vw);max-height:88vh;overflow:auto;padding:6px 14px 10px;font-size:16px;line-height:18px;pointer-events:auto;scrollbar-width:thin;scrollbar-color:#8a5c16 transparent`);
    this.root.appendChild(this.el);
    this.detail = document.createElement('div');
    this.detail.style.cssText = pxPaperStyle('position:absolute;z-index:9;display:none;min-width:240px;max-width:340px;padding:2px 8px 4px;font-size:16px;line-height:18px;pointer-events:none');
    parent.append(this.root, this.detail);
  }

  toggle(v = !this.open) {
    this.open = v;
    this.root.style.display = v ? 'flex' : 'none';
    this.detail.style.display = 'none';
    if (v) this.render();
  }

  private render() {
    const s = this.stats;
    this.el.textContent = '';
    const title = pxTitle("THE HUNTER'S LEDGER", { face: T3D.gold, marks: true });
    title.style.margin = '2px auto 0';
    const sub = document.createElement('div');
    sub.textContent = 'Hold the cursor on a line to see where it comes from';
    sub.style.cssText = `text-align:center;color:${INK_DIM};margin:2px 0 8px`;
    // the six core stats: a name, a bar, a number
    const core = document.createElement('div');
    core.style.cssText = 'display:grid;grid-template-columns:auto auto auto;justify-content:center;gap:3px 10px;align-items:center;margin-bottom:10px';
    for (const k of Object.keys(CORE_INFO) as CoreStat[]) {
      const v = s.get(k);
      const info = CORE_INFO[k];
      const name = document.createElement('div');
      name.dataset.stat = k;
      name.textContent = info.name;
      name.style.cssText = `color:${INK};cursor:help;text-align:right`;
      const val = document.createElement('div');
      val.dataset.stat = k;
      val.textContent = `${Math.round(v * 10) / 10}`;
      val.style.cssText = `color:${INK};min-width:24px`;
      core.append(name, statBar(Math.min(1, v / 25), info.color), val);
    }
    // the derived stats in two ruled columns
    const rows = document.createElement('div');
    rows.style.cssText = 'columns:2;column-gap:20px;column-rule:2px solid rgba(122,84,48,.35)';
    for (const st of SHOW) {
      const info = DERIVED_INFO[st as keyof typeof DERIVED_INFO];
      if (!info) continue;
      const b = s.breakdown(st);
      const modded = b.flats.length + b.pcts.length + b.mults.length > 0;
      const row = document.createElement('div');
      row.dataset.stat = st;
      row.style.cssText = `display:flex;justify-content:space-between;gap:8px;padding:1px 4px;cursor:help;break-inside:avoid;color:${INK};border-bottom:2px dotted rgba(122,84,48,.4)`;
      row.onmouseover = () => (row.style.background = 'rgba(204,150,44,.22)');
      row.onmouseout = () => (row.style.background = '');
      const n = document.createElement('span');
      n.textContent = info.name;
      const val = document.createElement('span');
      val.textContent = fmtStat(st, s.get(st));
      val.style.color = modded ? INK_UP : INK;
      row.append(n, val);
      rows.appendChild(row);
    }
    // the trail notes: what the HUD said lately (it shows two at a time and lets the small ones go)
    const said = this.notes?.().slice(-8).reverse() ?? [];
    let notes: HTMLDivElement | null = null;
    if (said.length) {
      notes = document.createElement('div');
      notes.style.cssText = `margin-top:10px;color:${INK}`;
      const h = document.createElement('div');
      h.textContent = 'TRAIL NOTES';
      h.style.cssText = 'color:#8a2a18;text-align:center;margin-bottom:2px';
      notes.appendChild(h);
      for (const n of said) {
        const row = document.createElement('div');
        row.style.cssText = 'padding:1px 4px;border-bottom:2px dotted rgba(122,84,48,.4)';
        row.textContent = n.text;
        if (n.sub) {
          const sub = document.createElement('span');
          sub.textContent = '  ' + n.sub;
          sub.style.color = INK_DIM;
          row.appendChild(sub);
        }
        notes.appendChild(row);
      }
    }
    const foot = document.createElement('div');
    foot.style.cssText = 'text-align:center;margin-top:10px;line-height:0';
    foot.appendChild(pxStrap('TAB: close'));
    this.el.append(title, sub, core, rows, ...(notes ? [notes] : []), foot);
    this.el.querySelectorAll<HTMLElement>('[data-stat]').forEach((row) => {
      row.onmouseenter = (e) => this.showDetail(row.dataset.stat as StatId, e as MouseEvent);
      row.onmousemove = (e) => this.place(e as MouseEvent);
      row.onmouseleave = () => (this.detail.style.display = 'none');
    });
  }

  private place(e: MouseEvent) {
    this.detail.style.left = `${Math.min(window.innerWidth - 360, e.clientX + 18)}px`;
    this.detail.style.top = `${Math.min(window.innerHeight - 220, e.clientY - 10)}px`;
  }

  private showDetail(st: StatId, e: MouseEvent) {
    const b = this.stats.breakdown(st);
    const core = st in CORE_INFO;
    const name = core ? CORE_INFO[st as CoreStat].name : DERIVED_INFO[st as keyof typeof DERIVED_INFO]?.name ?? st;
    const desc = core ? CORE_INFO[st as CoreStat].desc : '';
    const f = (v: number) => (Math.abs(v) < 10 ? (Math.round(v * 1000) / 1000).toString() : Math.round(v).toString());
    let h = `<div style="color:#8a2a18">${name}</div>`;
    if (desc) h += `<div style="color:${INK_DIM};margin-bottom:2px">${desc}</div>`;
    h += `<div>Base: ${f(b.base)}${b.formula && b.formula !== 'base' ? ` <span style="color:${INK_DIM}">(${b.formula})</span>` : ''}</div>`;
    for (const r of b.flats) h += `<div style="color:${INK_UP}">${r.value >= 0 ? '+' : ''}${f(r.value)} . ${srcArt(r.source)}${pretty(r.source)}</div>`;
    for (const r of b.pcts) h += `<div style="color:#1a4a6a">${r.value >= 0 ? '+' : ''}${Math.round(r.value * 100)}% . ${srcArt(r.source)}${pretty(r.source)}</div>`;
    for (const r of b.mults) h += `<div style="color:#6a1e5a">x${f(r.value)} . ${srcArt(r.source)}${pretty(r.source)}</div>`;
    if (b.cap) h += `<div style="color:${INK_DIM}">Cap: ${f(b.cap[0])} to ${f(b.cap[1])}</div>`;
    h += `<div style="margin-top:3px;border-top:2px solid #7a5430;padding-top:2px">Total: ${core ? f(b.total) : fmtStat(st, b.total)}</div>`;
    this.detail.innerHTML = h;
    this.detail.style.display = 'block';
    this.place(e);
  }

  dispose() {
    this.root.remove();
    this.detail.remove();
  }
}
