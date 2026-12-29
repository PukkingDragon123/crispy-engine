// The physical upgrade card, the UI kit's hero tarot (ui/kit/KitCard: the carved gilt filigree frame with its
// arch, winged sun, suit bosses and cartouche, modelled in Blender), its metal tinted for the rarity (worn
// bronze, polished bronze, silver, rose gold, gold, white gold) with a rarity glow hugging the outline; rare and
// better frames wear a holographic foil (a thin-film rainbow that slides with the viewing angle, a diffraction
// grating and glitter), and a gold sheen can be swept across any card. The vignette photograph fills the arch;
// under it the kit's burnt-edged parchment carries the name and the effect; the level gems are real cut
// stones set in the cartouche; the kit's silk ribbon, dyed the rarity's colour, names the rarity across the
// top in gilt 3D Alagard. Hovered cards breathe and their gems kindle; new level pips fill one by one. A hinged
// ledger (the kit's carved walnut frame with its parchment inset and brass plate) folds out from behind the
// card with the full details: stat changes, levels, the next level, evolution path, synergies and flavour.
// Trade-offs, curses and gambles print green PROS and red CONS rows on the card and in the ledger.
import * as THREE from 'three';
import { buildVoxelGeometry } from '../../engine/voxel/Mesher';
import { makeVoxelMaterial, VoxelMaterial } from '../../engine/render/VoxelMaterial';
import { SKILL_CARD, levelGem, SkillRarity } from '../models/props/tarot';
import { RARITY, Offer, UPGRADES, UPGRADE_BY_ID, UpgradeDef, perLevelText, kindLabel, isTrade, offerRarity, offerSteps, offerDesc, offerProsCons, offerBonus, tierMult, isGame } from '../run/Upgrades';
import { fmtStat, DERIVED_INFO, CORE_INFO, StatId } from '../combat/Stats';
import { paintCardBack, canvasTex, TEXT_PPV } from './CardArt';
import { skillFamily, SKILL_ART } from './SkillArt';
import { UiKit, mergeKit, disposeMerged, patchCloth, type InkStyle } from './kit/UiKit';
import { kitCard, cropUv } from './kit/KitCard';
import { PAL, css } from './kit/Palette';

/** the vignette photographs' aspect */
const SKILL_ART_A = SKILL_ART[0] / SKILL_ART[1];

const VS = SKILL_CARD.voxelSize;
const gems = new Map<string, THREE.BufferGeometry>();

/** world metres per kit metre: the kit's tarot (0.62 x 1) drawn as tall as the old card */
const KS = SKILL_CARD.H * VS;
/** card size in metres */
export const CARD_W = 0.62 * KS;
export const CARD_H = KS;

function gemGeo(color: number, lit: boolean) {
  const k = color + (lit ? ':1' : ':0');
  let g = gems.get(k);
  if (!g) {
    const m = levelGem(color, lit);
    g = buildVoxelGeometry(m.model, { voxelSize: m.voxelSize, pivot: m.pivot });
    gems.set(k, g);
  }
  return g;
}

// ------------------------------------------------------------------ foil frame material

/** per rarity: foil strength and the colour of the sweeping sheen */
export const FOIL: Record<SkillRarity, { foil: number; sheen: number }> = {
  common: { foil: 0, sheen: 0xffe2a8 },
  uncommon: { foil: 0, sheen: 0xffe8b0 },
  rare: { foil: 0.55, sheen: 0xe6f0ff },
  epic: { foil: 0.8, sheen: 0xffd48a },
  legendary: { foil: 1.0, sheen: 0xffd36b },
  mythic: { foil: 1.15, sheen: 0xfff6dc },
};

/** the kit frame's rarity finish: its metal tinted, a glow along the outline, foil and a sweeping sheen */
export interface FoilU {
  uFoil: { value: number };
  uSheen: { value: number };
  uSheenCol: { value: THREE.Color };
  uMetalTint: { value: THREE.Color };
  uGlowCol: { value: THREE.Color };
  uGlow: { value: number };
  uFlash: { value: number };
}
export function kitFoil(m: THREE.MeshStandardMaterial): FoilU {
  const u: FoilU = {
    uFoil: { value: 0 },
    uSheen: { value: -9 },
    uSheenCol: { value: new THREE.Color(1, 0.85, 0.5) },
    uMetalTint: { value: new THREE.Color(1, 1, 1) },
    uGlowCol: { value: new THREE.Color(1, 1, 1) },
    uGlow: { value: 0 },
    uFlash: { value: 0 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCardP; varying vec3 vCardX; varying vec3 vCardY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCardP = position; vCardX = normalize(normalMatrix * vec3(1.0, 0.0, 0.0)); vCardY = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFoil, uSheen, uGlow, uFlash; uniform vec3 uSheenCol, uMetalTint, uGlowCol;\nvarying vec3 vCardP; varying vec3 vCardX; varying vec3 vCardY;\nfloat fh3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }')
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          vec3 fvd = normalize(vViewPosition);
          vec2 va = vec2(dot(fvd, normalize(vCardX)), dot(fvd, normalize(vCardY)));
          vec2 cp = vCardP.xy;
          float metal = metalnessFactor;
          diffuseColor.rgb *= mix(vec3(1.0), uMetalTint, metal);
          if (uGlow > 0.001) {
            vec2 q = abs(cp);
            float de = min(0.318 - q.x, 0.508 - q.y);
            totalEmissiveRadiance += uGlowCol * exp(-max(de, 0.0) * 70.0) * uGlow * (0.3 + 0.7 * metal);
          }
          if (uFoil > 0.001) {
            float ph = va.x * 2.8 + va.y * 2.1 + cp.x * 2.0 + cp.y * 1.3;
            vec3 irid = 0.5 + 0.5 * cos(6.2831853 * (ph + vec3(0.0, 0.33, 0.67)));
            float grate = 0.5 + 0.5 * sin((cp.x * 0.8 - cp.y) * 300.0 + va.x * 40.0);
            float glit = step(0.94, fh3(floor(vCardP * 190.0) + vec3(floor(ph * 5.0))));
            totalEmissiveRadiance += irid * (0.07 + 0.18 * grate + 1.0 * glit * metal) * uFoil * (0.15 + 0.85 * metal) * (0.55 + 0.45 * diffuseColor.rgb);
          }
          float sb = cp.x * 0.75 + cp.y * 0.55 - uSheen;
          totalEmissiveRadiance += uSheenCol * (exp(-sb * sb * 110.0) + 0.3 * exp(-sb * sb * 14.0)) * (0.3 + 1.4 * metal);
          totalEmissiveRadiance += vec3(1.0, 0.92, 0.75) * uFlash * (0.4 + metal);
        }`
      );
  };
  m.customProgramCacheKey = () => 'kit-card-foil';
  m.needsUpdate = true;
  return u;
}

// ------------------------------------------------------------------ the vignette window

const ART_VS = /* glsl */ `varying vec2 vUv; varying vec2 vP; void main(){ vUv = uv; vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ART_FS = /* glsl */ `
uniform sampler2D map;
uniform float uHas, uT, uHover, uSheen, uDis, uFoil, uFlash;
uniform vec2 uSize;
varying vec2 vUv;
varying vec2 vP;
float ah(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float avn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ah(i), ah(i + vec2(1.0, 0.0)), f.x), mix(ah(i + vec2(0.0, 1.0)), ah(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  // crumbling away: a ragged front eats the photo on the card's medium pixel grid (square cells about
  // 2 screen px), an ink char line at the hole and a thin gilt ember behind it
  // (square cells on the window itself, 72 across, whatever crop the photo carries)
  float cw = max(uSize.x, 1e-4) / 72.0;
  vec2 dc = floor(vP / cw);
  vec2 du = (dc + 0.5) / 72.0;
  float g = avn(du * 4.0) * 0.6 + avn(du * 11.0 + 7.3) * 0.28 + ah(dc) * 0.12;
  float th = uDis * 1.14 - 0.07;
  if (uDis > 0.001 && g < th) discard;
  float de = uDis > 0.001 ? g - th : 1.0;
  float inkE = step(de, 0.02);
  float giltE = step(de, 0.05) * (1.0 - inkE);
  // the photo is graded linear light at half scale; the world's post stack tone-maps it
  vec3 c = texture2D(map, vUv).rgb * 2.0;
  // until it is developed: the frame's dark lacquer with a slow shimmer
  float sh = 0.5 + 0.5 * sin(uT * 3.0 + vUv.x * 9.0 - vUv.y * 6.0);
  vec3 wait = vec3(0.06, 0.035, 0.03) + vec3(0.05, 0.035, 0.015) * sh;
  c = mix(wait, c, uHas);
  // hover: a band of light runs over the varnish
  float band = exp(-pow((vUv.x * 0.8 + vUv.y * 0.6 - fract(uT * 0.35) * 2.6 + 0.6) * 6.0, 2.0));
  c += vec3(1.0, 0.93, 0.8) * band * 0.35 * uHover * uHas;
  // the card-wide sheen crosses the photo too
  vec2 cp = (vUv - 0.5) * uSize + vec2(0.0, 0.2);
  float sb = cp.x * 0.75 + cp.y * 0.55 - uSheen;
  c += vec3(1.0, 0.86, 0.55) * (exp(-sb * sb * 110.0) * 0.9 + 0.2 * exp(-sb * sb * 14.0));
  // a faint holographic lift at the photo's edges on foil cards
  float e = 1.0 - smoothstep(0.0, 0.1, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
  c += (0.5 + 0.5 * cos(6.2831853 * (vUv.x * 1.3 + vUv.y + uT * 0.1 + vec3(0.0, 0.33, 0.67)))) * e * 0.25 * uFoil;
  c = mix(c, vec3(1.6, 1.5, 1.3), uFlash);
  c = mix(c, vec3(0.957, 0.784, 0.29) * 1.5, giltE);
  c = mix(c, vec3(0.102, 0.055, 0.031), inkE);
  gl_FragColor = vec4(c, 1.0);
}`;

// ------------------------------------------------------------------ the rarity ribbon

/** the ribbon's word in its silk: dark ink on the pale silks, gilt on the red, cream on the rest */
const RIB_INK: Record<SkillRarity, InkStyle> = { common: 'ink', uncommon: 'cream', rare: 'cream', epic: 'gilt', legendary: 'ink', mythic: 'ink' };

/** the kit's silk ribbon dyed the rarity's colour, its word in 3D Alagard, merged (one draw per material) */
export function kitRibbon(kit: UiKit, r: SkillRarity, word: string, owned: { dispose(): void }[]) {
  const s = kit.strip('rib', 0.7);
  const g = new THREE.Group();
  g.add(s.group);
  const tx = kit.text(word.toUpperCase(), { size: 0.092, style: RIB_INK[r], outline: true });
  const room = 0.6;
  if (tx.width > room) tx.group.scale.set(room / tx.width, room / tx.width, 1);
  tx.group.position.set(0, 0.002, 0.017);
  g.add(tx.group);
  const merged = mergeKit(g);
  tx.dispose();
  // the silk takes the rarity's dye (its own material: the kit's stays red)
  for (const c of merged.children) {
    const m = c as THREE.Mesh;
    const src = m.material as THREE.MeshStandardMaterial;
    if (src.name !== 'kit_ds' && src.side !== THREE.DoubleSide) continue;
    const dyed = src.clone();
    patchCloth(dyed, RARITY[r].ribbon.base);
    m.material = dyed;
    owned.push(dyed);
  }
  owned.push({ dispose: () => disposeMerged(merged) });
  return merged;
}

/**
 * The card's name on the kit's gilt-and-lapis cartouche tab (gilt ropes, banded collars: the gilt stone the tarot
 * frames wear, docs/STYLE.md), in 3D Alagard cream with its ink outline: light on dark, readable at the picker's
 * size over any photograph. Kit metres, merged.
 */
export function kitNamePlate(kit: UiKit, name: string, owned: { dispose(): void }[]) {
  const L = 0.42;
  const g = new THREE.Group();
  g.add(kit.strip('cart', L).group);
  const tx = kit.text(name.toUpperCase(), { size: 0.066, style: 'cream', outline: true });
  const room = L - 0.03;
  if (tx.width > room) tx.group.scale.set(room / tx.width, room / tx.width, 1);
  tx.group.position.set(0, 0.002, 0.03);
  g.add(tx.group);
  const merged = mergeKit(g);
  tx.dispose();
  owned.push({ dispose: () => disposeMerged(merged) });
  return merged;
}

// ------------------------------------------------------------------ the front typography

const GREEN = '#2c6410';
const RED = css(PAL.redInk);

/** a plaque-sized transparent canvas */
function surface(r: { x0: number; y0: number; x1: number; y1: number }) {
  const cv = document.createElement('canvas');
  cv.width = (r.x1 - r.x0 + 1) * TEXT_PPV;
  cv.height = (r.y1 - r.y0 + 1) * TEXT_PPV;
  const c = cv.getContext('2d')!;
  c.textBaseline = 'alphabetic';
  return { cv, c };
}

function capOf(c: CanvasRenderingContext2D) {
  c.font = font(100);
  return (c.measureText('HMX').actualBoundingBoxAscent || 70) / 100;
}

/**
 * The front: the name on its plaque; on the description panel either the effect
 * (exact numbers, then how it grows per level) or, for trade-offs, curses and
 * gambles, a kind line and green "+" / red "−" rows; a line of flavour when it
 * fits; and a footer with the category, the level step and the god.
 */
function paintFront(o: Offer) {
  const C = SKILL_CARD;
  const def = o.def;
  const name = surface(C.name);
  {
    const c = name.c, cv = name.cv;
    const cap = capOf(c);
    let px = (cv.height * 0.56) / cap;
    c.font = font(px);
    const w = c.measureText(def.name.toUpperCase()).width;
    if (w > cv.width * 0.94) px *= (cv.width * 0.94) / w;
    c.font = font(px);
    c.textAlign = 'center';
    engrave(c, def.name.toUpperCase(), cv.width / 2, cv.height / 2 + (px * cap) / 2, INK);
  }
  const d = surface(C.desc);
  const c = d.c, W = d.cv.width, H = d.cv.height;
  const split = !!(def.pros || def.cons);
  const pc = split ? offerProsCons(o) : null;
  const per = def.gamble ? '' : perLevelText(def);
  // dealt above its own rarity: the numbers that grew are inked green, and Rare+ deals add bonus lines
  const steps = offerSteps(o);
  const rar = offerRarity(o);
  const bonus = offerBonus(o);
  const desc = offerDesc(o), base = offerDesc(o, 'base');
  const dealt = steps > 0 ? `DEALT ${RARITY[rar].name.toUpperCase()}  ·  ${steps} TIER${steps > 1 ? 'S' : ''} UP  ·  NUMBERS ×${tierMult(steps)}` : '';
  const fl = def.lore ?? FLAVOUR[skillFamily(def)] ?? '';
  const foot = def.omen ? `${def.omen}${def.god ? '  ·  ' + def.god.toUpperCase() : ''}` : def.learn ? `TAROT SKILL  ·  KEY [${def.learn}]` : `${kindLabel(def)}  ·  ${def.gamble && def.maxLv > 5 ? 'A GAME OF CHANCE' : o.fromLv === 0 ? (def.cat === 'evolution' ? 'EVOLVED' : 'NEW') : `LV ${o.fromLv} → ${o.toLv}`}${def.god ? '  ·  ' + def.god.toUpperCase() : ''}`;
  const kindCol = def.gamble ? '#7a4a00' : def.curse ? '#5c1a5a' : '#6a3a14';
  // an omen's face: its name above, the upside and the price each on one line in dark ink, as big as the panel
  // holds, their signs inked green (+) and red (-) in front. The rest (the numeral, the exact numbers, the god,
  // the song) waits in the ledger that opens on hover
  if (def.omen && def.omenTag) {
    const [up, dn] = def.omenTag;
    const rows: [string, string, string][] = dn ? [['+', up, GREEN], ['-', dn, RED]] : [['', up, INK]];
    const SG = 1.3; // the sign is a size up
    let px = 104;
    const signW = (sg: string) => (sg ? ((c.font = font(px * SG)), c.measureText(sg).width + px * 0.3) : 0);
    const rowW = (r: [string, string, string]) => {
      const w0 = signW(r[0]);
      c.font = font(px);
      return w0 + c.measureText(r[1]).width;
    };
    // (the two lines alone, as big as the slip holds: the numeral and the god wait in the ledger)
    while (px > 44 && (rows.some((r) => rowW(r) > W * 0.94) || rows.length * px * 1.2 > H * 0.88)) px -= 2;
    const lh = px * 1.2;
    let y = H * 0.5 - (rows.length * lh) / 2 + px * 0.86;
    c.textAlign = 'left';
    for (const r of rows) {
      const sw = signW(r[0]);
      let x = W / 2 - rowW(r) / 2;
      if (r[0]) {
        c.font = font(px * SG);
        engrave(c, r[0], x, y + px * 0.06, r[2], 0.6);
        x += sw;
      }
      c.font = font(px);
      engrave(c, r[1], x, y, INK, 0.6);
      y += lh;
    }
    return { name: name.cv, desc: d.cv };
  }
  const kind = def.omen ? 'FOR THE WHOLE RIDE' : def.gamble ? (def.odds ? def.odds(o.pwDn ?? Math.max(1, o.toLv)).split('  ·  ')[0].toUpperCase() : 'A GAMBLE') : def.curse ? 'A CURSED BARGAIN' : 'A TRADE-OFF';
  const build = (s: number, withPer: boolean, withFl: boolean) => {
    const ops: Op[] = [];
    const para = (text: string, px: number, color: string, lip = 0.5) => {
      c.font = font(px * s);
      const ls = wrap(c, text, W * 0.9);
      const lh = px * s * 1.12;
      ops.push({ h: ls.length * lh, draw: (y) => ls.forEach((l, i) => ((c.font = font(px * s)), (c.textAlign = 'center'), engrave(c, l, W / 2, y + px * s * 0.84 + i * lh, color, lip))) });
    };
    if (dealt) {
      para(dealt, 25, RAR_INK[rar] ?? INK, 0.35);
      ops.push({ h: 3 * s, draw: () => {} });
    }
    if (split) {
      para(kind, 27, kindCol, 0.35);
      ops.push({ h: 4 * s, draw: () => {} });
      for (const t of pc!.pros) para('+ ' + t, 40, GREEN);
      for (const t of pc!.cons) para('− ' + t, 40, RED);
    } else {
      c.font = font(42 * s);
      ops.push(richOp(c, desc, base, W * 0.9, 42 * s, INK, GREEN, W / 2));
    }
    for (const t of bonus) para(`+ ${t}  (${RARITY[rar].name} bonus)`, 34, GREEN);
    if (withPer && per) para(`Per level: ${per}`, 28, INK_SOFT, 0.35);
    if (withFl && fl) {
      ops.push({ h: 5 * s, draw: () => {} });
      para(`"${fl}"`, 26, INK_SOFT, 0.3);
    }
    return ops;
  };
  const footPx = H * 0.11;
  const room = H - footPx * 1.9 - H * 0.05;
  let s = 1, withPer = true, withFl = true;
  let ops = build(s, withPer, withFl);
  const total = () => ops.reduce((a, b) => a + b.h, 0);
  for (let i = 0; i < 24 && total() > room; i++) {
    if (s < 0.8 && withFl) withFl = false;
    else if (s < 0.68 && withPer) withPer = false;
    else s *= 0.95;
    ops = build(s, withPer, withFl);
  }
  let y = H * 0.035 + Math.max(0, (room - total()) / 2);
  for (const op of ops) {
    op.draw(y);
    y += op.h;
  }
  c.font = font(footPx);
  c.textAlign = 'center';
  let fw = c.measureText(foot).width;
  if (fw > W * 0.94) c.font = font((footPx * W * 0.94) / fw);
  engrave(c, foot, W / 2, H - footPx * 0.62, INK_SOFT, 0.35);
  return { name: name.cv, desc: d.cv };
}

// ------------------------------------------------------------------ public card

export interface SkillCard3D {
  offer: Offer;
  group: THREE.Group;
  /** invisible card-sized plane for picking */
  hit: THREE.Mesh;
  hasArt: boolean;
  setArt(t: THREE.Texture | null): void;
  update(dt: number, hover: number): void;
  /** 0..1: the card turns to sand (frame, gems, photo and plaques) */
  setDissolve(k: number): void;
  /** 0..1: white-hot */
  setFlash(k: number): void;
  /** sheen band position across the card (−0.9 … 0.9 crosses it; anything far outside hides it) */
  setSheen(x: number): void;
  /** start filling the new level pips (one by one) */
  fillPips(): void;
  /** called with the world position of each pip as it lights */
  onPip?: (at: THREE.Vector3, i: number) => void;
  /** the detail ledger (built on first open) */
  panel: DetailPanel | null;
  /** open the ledger toward a side (0 shut … 1 open, overshoot allowed) */
  setPanel(open: number, side: 1 | -1): void;
  dispose(): void;
}

export interface CardDetail {
  rows: { stat: StatId; before: number; after: number }[];
  /** current level of any upgrade (evolution partners) */
  lv: (id: string) => number;
}

export function makeSkillCard(o: Offer, rows: { stat: StatId; before: number; after: number }[], detail?: CardDetail): SkillCard3D {
  const rarity = offerRarity(o) as SkillRarity;
  const RI = RARITY[rarity];
  const glowBase = [0.35, 0.6, 0.85, 1.05, 1.3, 1.5][RI.rank];
  const gemMat = makeVoxelMaterial({ fog: false, emissiveStrength: 1.6 });
  const darkGem = makeVoxelMaterial({ fog: false });
  const group = new THREE.Group();
  const owned: { dispose(): void }[] = [gemMat, darkGem];
  const kit = UiKit.peek();
  // the kit's tarot frame, front and back (one mesh), its own clone of the kit material for the rarity finish
  let frameMat: THREE.MeshStandardMaterial | null = null;
  let foil: FoilU | null = null;
  if (kit) {
    const kc = kitCard(kit, false);
    frameMat = kc.mat.clone();
    frameMat.transparent = true;
    foil = kitFoil(frameMat);
    foil.uFoil.value = FOIL[rarity].foil;
    foil.uSheenCol.value.setHex(FOIL[rarity].sheen);
    foil.uMetalTint.value.setRGB(...RI.metal);
    foil.uGlowCol.value.setHex(RI.glow);
    const frame = new THREE.Mesh(kc.geo, frameMat);
    frame.scale.setScalar(KS);
    frame.castShadow = true;
    group.add(frame);
    owned.push(frameMat);
  }
  // the window (world metres): the arch holds the photograph, the burnt parchment under it the words
  const T = kit?.meta.tarot ?? { window: [-0.246, -0.436, 0.246, 0.436], name: [0, -0.428, 0.3, 0.045, 0.0315] };
  const wx = T.window[2] * KS, wy0 = T.window[1] * KS, wy1 = T.window[3] * KS;
  const z0 = 0.004 * KS;
  const sheets: THREE.Mesh[] = [];
  const plates: THREE.Object3D[] = [];
  const sheet = (w: number, h: number, y: number, back: boolean) => {
    if (!kit) return;
    const m = kit.inset('wood', w, h);
    m.position.set(0, y, back ? -z0 * 0.6 : z0);
    if (back) m.rotation.y = Math.PI;
    group.add(m);
    sheets.push(m);
    owned.push(m.geometry);
  };
  // the photograph fills the whole window (a hero crop of the poster shot); the name rides a gilt-and-lapis cartouche
  // at its foot. An omen keeps its upside and price on a burnt parchment slip pinned over the photograph; every
  // other card's words wait in the ledger that opens on hover (and on its back)
  const plateY = wy0 + 0.105, slipTop = plateY + 0.31, slipBot = plateY + 0.05;
  if (o.def.omen) sheet(wx * 2 - 0.03, slipTop - slipBot, (slipTop + slipBot) / 2, false);
  for (const m of sheets) m.position.z = z0 + 0.0012;
  sheet(wx * 2, wy1 - wy0, 0, true);
  const aw = wx * 2, ah = wy1 - wy0;
  const artMat = new THREE.ShaderMaterial({
    uniforms: {
      map: { value: null },
      uHas: { value: 0 },
      uT: { value: 0 },
      uHover: { value: 0 },
      uSheen: { value: -9 },
      uDis: { value: 0 },
      uFoil: { value: FOIL[rarity].foil },
      uFlash: { value: 0 },
      uSize: { value: new THREE.Vector2(aw, ah) },
    },
    vertexShader: ART_VS,
    fragmentShader: ART_FS,
  });
  const artGeo = new THREE.PlaneGeometry(aw, ah);
  cropUv(artGeo, SKILL_ART_A, aw / ah, 0);
  const art = new THREE.Mesh(artGeo, artMat);
  art.position.set(0, (wy1 + wy0) / 2, z0 - 0.0002);
  group.add(art);
  owned.push(artMat, artGeo);
  // typography on the parchment (front faces +Z, the back's faces -Z)
  const plaqueMats: THREE.MeshBasicMaterial[] = [];
  /** a canvas on a plane `w` wide (or less, to stay `hMax` tall), its top at `top` */
  const plaque = (cv: HTMLCanvasElement, w: number, top: number, z: number, back = false, hMax = 9) => {
    const h = Math.min(hMax, (w * cv.height) / cv.width);
    const y = top - h / 2;
    const ww = (h * cv.width) / cv.height;
    const tex = canvasTex(cv);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
    const geo = new THREE.PlaneGeometry(ww, h);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(0, y, z);
    if (back) m.rotation.y = Math.PI;
    m.renderOrder = 2;
    group.add(m);
    owned.push(tex, mat, geo);
    plaqueMats.push(mat);
  };
  const zt = z0 + 0.0035;
  if (o.def.omen) {
    const ft = paintFront(o);
    plaque(ft.desc, 0.46, slipTop - 0.012, zt, false, slipTop - slipBot - 0.024);
  }
  if (kit) {
    const np = kitNamePlate(kit, o.def.name, owned);
    np.scale.setScalar(KS * 1.12);
    np.position.set(0, plateY, z0 + 0.004);
    np.traverse((c) => (c.castShadow = true));
    group.add(np);
    plates.push(np);
  }
  const bt = paintCardBack(o, rows);
  plaque(bt.plaque, 0.42, wy1 - 0.05, -zt, true);
  plaque(bt.panel, 0.5, wy1 - 0.14, -zt, true, wy1 - 0.14 - (wy0 + 0.03));
  // the rarity ribbon across the top, over the winged sun
  if (kit) {
    const rib = kitRibbon(kit, rarity, o.def.omen ? 'Omen' : RI.name, owned);
    rib.scale.setScalar(0.7 * KS);
    rib.position.set(0, 0.5 * KS - 0.012, 0.056);
    rib.traverse((c) => (c.castShadow = true));
    group.add(rib);
  }
  // level gems set in the cartouche: lit up to the current level; the new ones fill (fillPips) and pulse
  const gemCol = RARITY[rarity].hex;
  const pips: { dark: THREE.Mesh | null; lit: THREE.Mesh | null; fresh: boolean; t: number }[] = [];
  // repeatable games keep no level gems
  const total = o.def.gamble && o.def.maxLv > 5 ? 0 : Math.min(5, o.def.maxLv);
  const gy = T.name[1] * KS, gz = (T.name[4] + 0.004) * KS;
  for (let i = 0; i < total; i++) {
    const at = new THREE.Vector3((i - (total - 1) / 2) * 0.058, gy, gz);
    const fresh = i >= o.fromLv && i < o.toLv;
    const old = i < o.fromLv;
    let dark: THREE.Mesh | null = null;
    let lit: THREE.Mesh | null = null;
    if (!old) {
      dark = new THREE.Mesh(gemGeo(gemCol, false), darkGem);
      dark.position.copy(at);
      dark.scale.setScalar(0.78);
      group.add(dark);
    }
    if (old || fresh) {
      lit = new THREE.Mesh(gemGeo(gemCol, true), gemMat);
      lit.position.copy(at);
      lit.position.z += 0.0004;
      lit.scale.setScalar(fresh ? 0.001 : 0.78);
      group.add(lit);
    }
    pips.push({ dark, lit, fresh, t: -1 });
  }
  const hit = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W, CARD_H), new THREE.MeshBasicMaterial({ visible: false }));
  group.add(hit);
  owned.push(hit.geometry, hit.material as THREE.Material);
  // the ledger hangs on a hinge at the card's edge
  const hinge = new THREE.Group();
  hinge.position.z = -5 * VS;
  group.add(hinge);
  let t = Math.random() * 10;
  let has = 0;
  let filling = -1;
  let dis = 0;
  const tmpV = new THREE.Vector3();
  const card: SkillCard3D = {
    offer: o,
    group,
    hit,
    hasArt: false,
    panel: null,
    setArt(tex) {
      artMat.uniforms.map.value = tex;
      card.hasArt = !!tex;
    },
    update(dt, hover) {
      t += dt;
      has = card.hasArt ? Math.min(1, has + dt * 2.5) : 0;
      artMat.uniforms.uHas.value = has * has * (3 - 2 * has);
      artMat.uniforms.uT.value = t;
      artMat.uniforms.uHover.value = hover;
      // hovered: the gems kindle and breathe
      gemMat.userData.emissiveStrength.value = 1.6 + hover * (2.4 + 1.1 * Math.sin(t * 4.2));
      if (foil) {
        // the rarity glow breathes (stronger when hovered); mythic runs through the spectrum
        foil.uGlow.value = glowBase * (0.75 + 0.25 * Math.sin(t * 2.3)) * (1 + hover * 0.8);
        if (RI.rank === 5) foil.uGlowCol.value.setHSL((t * 0.12) % 1, 0.85, 0.66);
      }
      // pips filling one after another
      if (filling >= 0) {
        filling += dt;
        let k = 0;
        for (let i = 0; i < pips.length; i++) {
          const p = pips[i];
          if (!p.fresh || !p.lit) continue;
          const start = k * 0.28;
          k++;
          const u = (filling - start) / 0.42;
          if (u <= 0) continue;
          if (p.t < 0) {
            p.t = 0;
            card.onPip?.(p.lit.getWorldPosition(tmpV), i);
          }
          const e = Math.min(1, u);
          // grows out of the dark socket, overshoots, settles
          const s = e < 1 ? 1.35 * Math.sin(e * Math.PI * 0.5) - 0.35 * e * e * e : 1;
          p.lit.scale.setScalar(Math.max(0.001, s * 0.78));
          if (p.dark) p.dark.visible = e < 0.7;
        }
      }
      // the newest pips keep pulsing
      for (const p of pips) if (p.fresh && p.lit && p.t >= 0 && filling > 1.2) p.lit.scale.setScalar(0.78 * (1 + Math.max(0, Math.sin(t * 5)) * 0.22));
      card.panel?.update(dt, hover);
    },
    setDissolve(k) {
      dis = k;
      gemMat.userData.fx.value.y = k;
      darkGem.userData.fx.value.y = k;
      artMat.uniforms.uDis.value = k;
      const a = 1 - Math.min(1, k * 2.2);
      for (const m of plaqueMats) m.opacity = a;
      if (frameMat) {
        frameMat.opacity = 1 - Math.min(1, k * 1.5);
        frameMat.depthWrite = k < 0.3;
      }
      for (const m of sheets) m.visible = k < 0.35;
      for (const m of plates) m.visible = k < 0.35;
      card.panel?.setDissolve(k);
    },
    setFlash(k) {
      gemMat.userData.fx.value.x = k;
      if (foil) foil.uFlash.value = k;
      artMat.uniforms.uFlash.value = k * 0.8;
    },
    setSheen(x) {
      if (foil) foil.uSheen.value = x;
      artMat.uniforms.uSheen.value = x;
    },
    fillPips() {
      if (filling < 0) filling = 0;
    },
    setPanel(open, side) {
      if (open <= 0.004 || dis > 0) {
        if (card.panel) card.panel.group.visible = false;
        return;
      }
      if (!card.panel) {
        card.panel = new DetailPanel(o, detail ?? { rows, lv: () => 0 });
        hinge.add(card.panel.group);
      }
      const P = card.panel;
      P.group.visible = true;
      hinge.position.x = side * (CARD_W / 2 + 0.006);
      P.group.position.set(side * (PANEL_W / 2 + 0.012), 0, 0);
      // folded flat behind the card when shut; swings round (via the back) to face the viewer
      const o2 = Math.max(0, open);
      hinge.rotation.y = side * (Math.PI * (1 - Math.min(1, o2)) - 0.16 * o2);
      P.group.scale.setScalar(0.94 + 0.06 * Math.min(1, o2));
    },
    dispose() {
      group.removeFromParent();
      for (const d of owned) d.dispose();
      card.panel?.dispose();
    },
  };
  return card;
}

// ------------------------------------------------------------------ the detail ledger

/** the ledger: the kit's carved walnut frame (UiKit 'wood'), its parchment inset carrying the details */
export const PANEL_W = 0.76;
export const PANEL_H = 1.14;
/** the details canvas (voxels at TEXT_PPV: its aspect) */
const INSET = { x0: 6, y0: 6, x1: 63, y1: 101 };

const INK = '#2a170c';
const INK_SOFT = '#6a4626';
const UP = '#2c6410';
const DOWN = '#8e1e10';
const TAGC = '#18566a';
/** rarity names in an ink that reads on parchment */
const RAR_INK: Record<string, string> = { common: '#5e4a2c', uncommon: '#3a6418', rare: '#17607a', epic: '#8e2c12', legendary: '#8a5e00', mythic: '#7a5410' };
/** stats where smaller is better */
const LOWER_BETTER = new Set<string>(['spread']);

/** a short line of flavour for upgrades that carry no lore of their own */
const FLAVOUR: Record<string, string> = {
  venom: 'What the scorpion starts, the desert finishes.',
  gun: 'Six chances to be right. Usually takes one.',
  gunstorm: 'Thunder has a sound. So does an empty cylinder.',
  rounds: 'A man is only as good as his last bullet. Carry more.',
  bottles: 'Every bottle on the fence is a lesson in angles.',
  horus: 'The falcon sees the twitch before the draw.',
  brood: 'Mother of a thousand stingers, all of them hungry.',
  pinch: 'Small claws. Big opinions.',
  swarm: 'A plague, but a loyal one.',
  fire: 'The sand remembers every fire you start.',
  dung: 'Khepri rolls the sun. You roll the rest.',
  dungcrown: 'A crown is a crown, whatever it is made of.',
  sunroller: 'Dawn, delivered at speed.',
  scarab: 'Armour that clicks its approval.',
  ribs: 'Hard to break a man with nothing left inside.',
  oasis: 'Water in the dunes, and a heart that keeps beating.',
  serket: 'Her blessing burns cold and green.',
  tumbleweed: 'Go where the wind goes. Faster.',
  coins: 'Luck is just gold that has not landed yet.',
  blood: 'Every wound you open pays you back.',
  board: 'The dunes are a wave if you are brave enough.',
  star: 'The badge still shines. The sheriff does not.',
  dynamite: 'Fuse, spark, sermon.',
  ra: 'Noon, any time you want it.',
  anubis: 'He weighs every kill. You come out ahead.',
  thoth: 'Every bounty is written down. Twice.',
  sekhmet: 'The lioness never puts a fire out.',
  moon: 'Hang in the air long enough and the moon notices.',
  bastet: 'A purr is just a growl with manners.',
  dice: 'The bones always land. Where is their business.',
  deadman: 'Never sit across from a man who has nothing left to lose.',
  roulette: 'Six chambers, one prayer.',
};

const TAG_RULES: [RegExp, string][] = [
  [/poison|venom|sting/i, 'POISON'],
  [/crit|headshot|deadeye|weak point/i, 'CRIT'],
  [/board|drift|boost|airborne|trick|m\/s|mobility|big air/i, 'BOARD'],
  [/pinch|scorpion|brood/i, 'PINCH'],
  [/burn|fire|ignite|flame|searing|aflame/i, 'FIRE'],
  [/locust|scarab|swarm|insect/i, 'SWARM'],
  [/explo|blast|dynamite|bomb|nova|slug/i, 'BLAST'],
  [/lightning|bolt|stun|storm|jolt/i, 'SHOCK'],
  [/reload|ammo|cylinder|rounds|chamber|fire rate|bullet|pierce|bounce/i, 'GUN'],
  [/heal|lifesteal|vitality|health|shield/i, 'SUSTAIN'],
  [/armou?r|defense|resist|block/i, 'GUARD'],
  [/gold|coin|bounty|luck/i, 'LOOT'],
  [/slows? (the world|time)|bullet time/i, 'TIME'],
  [/counter|melee|whip|kick|slam/i, 'MELEE'],
  [/dice|coin|roll|heads|gamble|chamber|luck/i, 'LUCK'],
];

/** synergy keywords for a card (at most five) */
export function synergyTags(def: UpgradeDef, lv: number) {
  const text = `${def.name} ${def.desc(Math.max(1, lv))} ${def.id}`;
  const out: string[] = [];
  for (const [re, tag] of TAG_RULES) if (re.test(text) && !out.includes(tag)) out.push(tag);
  if (def.learn) out.unshift('SKILL');
  if (def.god && out.length < 5) out.push(def.god.toUpperCase());
  return out.slice(0, 5);
}

/** word indices of `text` that differ from `base`: the numbers a richer deal grew */
function grown(text: string, base: string) {
  const out = new Set<number>();
  if (text === base) return out;
  const a = text.split(/\s+/), b = base.split(/\s+/);
  a.forEach((w, i) => {
    if (/\d/.test(w) && (a.length === b.length ? w !== b[i] : !b.includes(w))) out.add(i);
  });
  return out;
}

/**
 * A centred paragraph whose grown numbers are inked in `hi` (green): the effect at
 * the dealt rarity, with every number that beats the card's own rarity standing out.
 * `c.font` must already be set to `px`.
 */
function richOp(c: CanvasRenderingContext2D, text: string, base: string, maxW: number, px: number, ink: string, hi: string, cx: number, lead = 1.12): Op {
  const words = text.split(/\s+/);
  const green = grown(text, base);
  const space = c.measureText(' ').width;
  const lines: { i: number; w: string; x: number }[][] = [];
  let line: { i: number; w: string; x: number }[] = [];
  let lw = 0;
  words.forEach((w, i) => {
    const ww = c.measureText(w).width;
    if (line.length && lw + space + ww > maxW) {
      lines.push(line);
      line = [];
      lw = 0;
    }
    line.push({ i, w, x: line.length ? lw + space : 0 });
    lw = line.length > 1 ? lw + space + ww : ww;
  });
  if (line.length) lines.push(line);
  const widths = lines.map((l) => {
    const last = l[l.length - 1];
    return last.x + c.measureText(last.w).width;
  });
  const lh = px * lead;
  const f = font(px);
  return {
    h: lines.length * lh,
    draw: (y) => {
      c.font = f;
      c.textAlign = 'left';
      lines.forEach((l, li) => {
        const x0 = cx - widths[li] / 2;
        for (const t of l) engrave(c, t.w, x0 + t.x, y + px * 0.84 + li * lh, green.has(t.i) ? hi : ink, 0.5);
      });
    },
  };
}

function wrap(c: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = [];
  let line = '';
  for (const w of text.split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (line && c.measureText(t).width > maxW) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}

const font = (px: number) => `${Math.round(px)}px Alagard`;

/** engraved ink: a pale lip under the stroke, then the ink */
function engrave(c: CanvasRenderingContext2D, text: string, x: number, y: number, color = INK, lip = 0.5) {
  c.fillStyle = `rgba(255,246,222,${lip})`;
  c.fillText(text, x, y + Math.max(1, TEXT_PPV * 0.14));
  c.fillStyle = color;
  c.fillText(text, x, y);
}

/** the evolution line: what this becomes (with whom), or what it was born of */
function evolutionText(def: UpgradeDef, lv: (id: string) => number) {
  if (def.evolveFrom) return `Born of ${def.evolveFrom.map((id) => UPGRADE_BY_ID[id]?.name ?? id).join(' + ')}.`;
  for (const e of UPGRADES) {
    if (!e.evolveFrom || !e.evolveFrom.includes(def.id)) continue;
    const pid = e.evolveFrom[0] === def.id ? e.evolveFrom[1] : e.evolveFrom[0];
    const partner = UPGRADE_BY_ID[pid];
    if (!partner) continue;
    const need = Math.min(def.maxLv, 3);
    const needP = Math.min(partner.maxLv, 3);
    const have = lv(pid);
    return `At Lv ${need}, with ${partner.name} at Lv ${needP} (you: ${have ? 'Lv ' + have : 'none'}), evolves into ${e.name}.`;
  }
  return '';
}

interface Op {
  h: number;
  draw: (y: number) => void;
}

/** lay out the ledger; returns the canvas and where the pip row sits (fraction of height from the top) */
function paintDetail(o: Offer, d: CardDetail) {
  const cv = document.createElement('canvas');
  cv.width = (INSET.x1 - INSET.x0 + 1) * TEXT_PPV;
  cv.height = (INSET.y1 - INSET.y0 + 1) * TEXT_PPV;
  const c = cv.getContext('2d')!;
  const W = cv.width, H = cv.height;
  const def = o.def;
  const rk = offerRarity(o);
  const rar = RARITY[rk];
  const steps = offerSteps(o);
  const bonus = offerBonus(o);
  let pipY = 0;
  // trim: what makes way when the parchment is full (1 synergy, 2 restated stats, 3 the next level when "per level" says it)
  const build = (s: number, trim: number) => {
    const ops: Op[] = [];
    const gap = (h: number) => ops.push({ h: h * s, draw: () => {} });
    const centre = (text: string, px: number, color = INK, fitW = W * 0.92) => {
      c.font = font(px * s);
      const w = c.measureText(text).width;
      const p2 = w > fitW ? (px * s * fitW) / w : px * s;
      ops.push({
        h: p2 * 1.18,
        draw: (y) => {
          c.font = font(p2);
          c.textAlign = 'center';
          engrave(c, text, W / 2, y + p2 * 0.86, color);
        },
      });
    };
    const label = (text: string, color = INK_SOFT) => {
      const px = 24 * s;
      ops.push({
        h: px * 1.35,
        draw: (y) => {
          c.font = font(px);
          c.textAlign = 'center';
          const sp = text.split('').join(String.fromCharCode(8202));
          engrave(c, `- ${sp} -`, W / 2, y + px, color, 0.35);
        },
      });
    };
    const para = (text: string, px: number, color = INK, quote = false) => {
      c.font = font(px * s);
      const ls = wrap(c, quote ? `"${text}"` : text, W * 0.88);
      const lh = px * s * 1.16;
      ops.push({
        h: ls.length * lh,
        draw: (y) => {
          c.font = font(px * s);
          c.textAlign = 'center';
          ls.forEach((l, i) => engrave(c, l, W / 2, y + px * s * 0.86 + i * lh, color, quote ? 0.3 : 0.5));
        },
      });
    };
    // header: rarity · kind · god
    if (def.learn) centre(`NEW SKILL  ·  KEY [${def.learn}]${def.god ? '  ·  ' + def.god.toUpperCase() : ''}`, 32, '#16664a');
    else centre(`${rar.name.toUpperCase()}  ·  ${kindLabel(def)}${def.god ? '  ·  ' + def.god.toUpperCase() : ''}`, 30, RAR_INK[rk] ?? INK);
    gap(4);
    centre(def.name.toUpperCase(), 54, INK);
    // levels: a line, then a row of real gems (3D, placed by the panel)
    const game = !!def.gamble && def.maxLv > 5;
    const lvText = def.learn ? 'A TAROT SKILL  ·  YOURS FOR GOOD' : game ? (o.fromLv ? `A GAME OF CHANCE  ·  PLAYED ${o.fromLv}×` : 'A GAME OF CHANCE') : def.cat === 'evolution' ? 'EVOLUTION  ·  ONE OF A KIND' : def.maxLv === 1 ? 'SINGLE LEVEL' : o.fromLv === 0 ? `NEW  ·  LEVEL 1 OF ${def.maxLv}` : `LEVEL ${o.fromLv} → ${o.toLv}  OF ${def.maxLv}`;
    centre(lvText, 30, INK_SOFT);
    if (!game) ops.push({ h: 66 * s, draw: (y) => (pipY = (y + 36 * s) / H) });
    else gap(8);
    // what it does, in full
    // the rarity it was dealt at, and what that bought
    if (steps > 0) {
      label('DEALT ' + rar.name.toUpperCase(), RAR_INK[rk] ?? INK_SOFT);
      const own = RARITY[def.rarity].name;
      para(isGame(def) ? `${steps} tier${steps > 1 ? 's' : ''} above its own ${own}: it plays for ×${tierMult(steps)} the winnings, and its losses grow half as fast.` : `${steps} tier${steps > 1 ? 's' : ''} above its own ${own}: every number ×${tierMult(steps)}${def.cons || def.curse || def.gamble ? ', its price only half as steep' : ''}. The green numbers are the gain.`, 26, INK);
      for (const t of bonus) para(`+ ${t}  (${rar.name} bonus)`, 28, UP);
      gap(4);
    }
    label(def.gamble ? 'THE GAME' : 'EFFECT');
    {
      const px = 27 * s;
      c.font = font(px);
      ops.push(richOp(c, offerDesc(o), offerDesc(o, 'base'), W * 0.88, px, INK, UP, W / 2, 1.16));
    }
    gap(4);
    // wins and losses
    const pc = offerProsCons(o);
    if (def.pros || def.cons || isTrade(def)) {
      if (pc.pros.length) {
        label(def.gamble ? 'WIN' : 'PROS', UP);
        for (const t of pc.pros) para('+ ' + t, 28, UP);
      }
      if (pc.cons.length) {
        label(def.gamble ? 'LOSE' : 'CONS', DOWN);
        for (const t of pc.cons) para('− ' + t, 28, DOWN);
      }
    }
    if (def.odds) {
      gap(4);
      label('ODDS');
      para(def.odds(o.pwDn ?? Math.max(1, o.toLv)), 27, INK);
    }
    // the stat changes, current → new, coloured by whether it helps
    const split = !!(def.pros || def.cons);
    if (d.rows.length && !(split && trim >= 2)) {
      gap(4);
      label('YOUR STATS');
      for (const r of d.rows) {
        const nm = (DERIVED_INFO as any)[r.stat]?.name ?? (CORE_INFO as any)[r.stat]?.name ?? r.stat;
        const fmt = (DERIVED_INFO as any)[r.stat]?.fmt ?? 'int';
        const delta = r.after - r.before;
        const good = LOWER_BETTER.has(r.stat) ? delta < 0 : delta > 0;
        const sign = delta >= 0 ? '+' : '−';
        const pc =
          fmt === 'pct'
            ? `${sign}${Math.abs(delta * 100).toFixed(1)}%`
            : Math.abs(r.before) > 1e-6
              ? `${sign}${Math.abs(Math.round((delta / Math.abs(r.before)) * 100))}%`
              : `${sign}${fmtStat(r.stat, Math.abs(delta))}`;
        const vals = `${fmtStat(r.stat, r.before)} → ${fmtStat(r.stat, r.after)}`;
        let px = 31 * s;
        c.font = font(px);
        const need = c.measureText(`${nm}  ${vals}  (${pc})`).width;
        if (need > W * 0.9) px *= (W * 0.9) / need;
        ops.push({
          h: px * 1.3,
          draw: (y) => {
            c.font = font(px);
            const by = y + px * 0.9;
            c.textAlign = 'left';
            engrave(c, nm, W * 0.05, by);
            c.textAlign = 'right';
            const pw = c.measureText(` (${pc})`).width;
            engrave(c, ` (${pc})`, W * 0.95, by, Math.abs(delta) < 1e-9 ? INK_SOFT : good ? UP : DOWN);
            engrave(c, vals, W * 0.95 - pw, by, INK);
          },
        });
      }
    } else if (o.fromLv > 0 && !game && trim < 2) {
      label('NOW');
      para(offerDesc(o, 'from'), 26, INK_SOFT);
    }
    gap(6);
    // how it grows, and what the next level would add
    const per = perLevelText(def);
    if (per && !game) {
      label('PER LEVEL');
      para(per, 26, INK);
    }
    if (!game && !(per && trim >= 3)) {
      label('NEXT LEVEL');
      if (o.toLv < def.maxLv) para(`Lv ${o.toLv + 1} (dealt ${RARITY[def.rarity].name}): ${offerDesc(o, 'next')}`, 26, INK);
      else para(def.maxLv > 1 ? 'Fully honed: this takes it to the top.' : 'Nothing more to learn: it is whole.', 26, INK_SOFT);
    }
    // evolution path
    const evo = evolutionText(def, d.lv);
    if (evo) {
      gap(6);
      label('EVOLUTION');
      para(evo, 27, def.evolveFrom ? RAR_INK.mythic : RAR_INK.epic);
    }
    // synergies
    const tags = trim >= 1 ? [] : synergyTags(def, o.toLv);
    if (tags.length) {
      gap(6);
      label('SYNERGY');
      centre(tags.join('  ·  '), 30, TAGC);
    }
    // flavour
    const fl = def.lore ?? FLAVOUR[skillFamily(def)] ?? '';
    if (fl) {
      gap(10);
      para(fl, 26, INK_SOFT, true);
    }
    return ops;
  };
  // as large as the parchment allows
  let s = 1.32, trim = 0;
  let ops = build(s, trim);
  const room = H * 0.94;
  for (let i = 0; i < 20 && ops.reduce((a, b) => a + b.h, 0) > room; i++) {
    if (trim < 3 && s < 1.16) trim++;
    else s *= 0.94;
    ops = build(s, trim);
  }
  const total = ops.reduce((a, b) => a + b.h, 0);
  let y = (H - total) / 2;
  c.textBaseline = 'alphabetic';
  for (const op of ops) {
    op.draw(y);
    y += op.h;
  }
  return { cv, pipY };
}

/** the ledger: a sculpted board carrying the full typeset details and a row of real level gems */
export class DetailPanel {
  group = new THREE.Group();
  private mat: VoxelMaterial;
  private gemMat: VoxelMaterial;
  private textMat: THREE.MeshBasicMaterial;
  private owned: { dispose(): void }[] = [];
  private fresh: THREE.Mesh[] = [];
  private body: THREE.Object3D | null = null;
  private t = 0;

  constructor(o: Offer, d: CardDetail) {
    const rarity = offerRarity(o) as SkillRarity;
    this.mat = makeVoxelMaterial({ fog: false });
    this.gemMat = makeVoxelMaterial({ fog: false, emissiveStrength: 1.8 });
    const kit = UiKit.peek();
    const R = kit?.meta.wood.R ?? 0.1;
    if (kit) {
      const f = kit.frame('wood', PANEL_W, PANEL_H).setTitle(RARITY[rarity].name.toUpperCase());
      const body = mergeKit(f.group);
      f.dispose();
      body.traverse((c) => (c.castShadow = true));
      this.group.add(body);
      this.body = body;
      this.owned.push({ dispose: () => disposeMerged(body) });
    }
    const { cv, pipY } = paintDetail(o, d);
    const tex = canvasTex(cv);
    this.textMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
    // the words fill the inset (inside the rails), true to their aspect
    const asp = (INSET.x1 - INSET.x0 + 1) / (INSET.y1 - INSET.y0 + 1);
    const roomW = PANEL_W - 2 * R - 0.012, roomH = PANEL_H - 2 * R - 0.03;
    const iw = Math.min(roomW, roomH * asp), ih = iw / asp;
    const geo = new THREE.PlaneGeometry(iw, ih);
    const txt = new THREE.Mesh(geo, this.textMat);
    const ix = 0, iy = -0.008;
    txt.position.set(ix, iy, (kit?.meta.wood.fz ?? 0.012) + 0.0035);
    txt.renderOrder = 2;
    this.group.add(txt);
    this.owned.push(this.mat, this.gemMat, this.textMat, tex, geo);
    // the level pips as real cut gems, set into the parchment under the level line
    const n = o.def.gamble && o.def.maxLv > 5 ? 0 : Math.min(8, o.def.maxLv);
    const col = RARITY[rarity].hex;
    const gy = iy + ih / 2 - pipY * ih;
    const step = 0.06;
    for (let i = 0; i < n; i++) {
      const lit = i < o.toLv;
      const g = new THREE.Mesh(gemGeo(col, lit), lit ? this.gemMat : this.mat);
      g.position.set(ix + (i - (n - 1) / 2) * step, gy, txt.position.z - 0.003);
      g.scale.setScalar(1.15);
      this.group.add(g);
      if (i >= o.fromLv && i < o.toLv) this.fresh.push(g);
    }
  }

  update(dt: number, hover: number) {
    this.t += dt;
    this.gemMat.userData.emissiveStrength.value = 1.8 + hover * 1.6;
    for (const g of this.fresh) g.scale.setScalar(1.15 * (1 + Math.max(0, Math.sin(this.t * 5)) * 0.2));
  }

  setDissolve(k: number) {
    this.mat.userData.fx.value.y = k;
    this.gemMat.userData.fx.value.y = k;
    this.textMat.opacity = 1 - Math.min(1, k * 2.2);
    if (this.body) this.body.visible = k < 0.35;
  }

  dispose() {
    this.group.removeFromParent();
    for (const d of this.owned) d.dispose();
  }
}
