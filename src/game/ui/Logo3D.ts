// The title logo, live in 3D (tools/blender/logo.py -> public/models/ui/logo.glb): "dust" is four letters of
// billowing desert dust cloud, "UP" is cast in molten sun gold in front of a rising sun.
//
// The letters are the title's own Egyptian display face, drawn on a fine pixel grid (24 art pixels to the cloud's
// x-height, 42 to a capital): shen-ring d, ka-arm u and U, cobra s, papyrus-and-lotus t with ankh arms, a P whose
// bowl rings a round sun counter. Each glyph is raised into a solid with crisp pixel-stepped walls; the face's pixel
// class map rides along in the glb, so both shaders paint its hand-placed anti-alias steps, engraved inner line, inlay
// bands (gold wire, lapis, carnelian) and wear on the same art-pixel grid.
//
// The cloud letters' faces billow in heaped puffs, cel shaded in four painted tones on the pixel grid (cream and gold
// where the logo's own sun reaches them, dusky rose and lilac underneath), a thin plum ink line round it. Every puff
// breathes on its own, the surface churns slowly, and the wisps trailing off it undulate downwind and thin out into
// soft dust drifting away. The capitals are poured gold: molten bands sliding down them, a hard glint, drips that
// swell and let a drop fall now and then, a dark ink line. Behind them a hammered vermilion sun-stone (an octagon
// raised in stepped courses) boils under a ring of flickering flame tongues, its long and wavy rays turning slowly
// above the horizon with a heat shimmer.
//
// intro():   the cloud billows in puff by puff from left to right, the sun rises with its letters, the rays fan out
//            (all under a second)
// pointer(): hovering parts the cloud round the cursor and swells its puffs, near the sun the sun flares; a click
//            blows a burst through the cloud
// Glow stays restrained: only the sun's limb gets near the bloom threshold, the letters stay crisp.
import * as THREE from 'three';
import type { Particles } from '../fx/Particles';

export const LOGO_URL = 'models/ui/logo.glb';

interface LogoMeta {
  /** [x, y, z, r, letter, kind] (kind 0 core, 1 billow, 2 knob, 3 front, 4 streamer) */
  lobes: number[][];
  /** each wisp's path, anchor to tip */
  wisps: number[][][];
  letters: number[][];
  up: number[][];
  /** [x, length] */
  drips: number[][];
  px: number;
  cap: number;
  sun: { c: number[]; r: number; rayA: number; rayB: number; root: number };
  bounds: number[];
  word: number[];
  /** the face's pixel class map: origin (logo units), size (pixels), pixel size, base64 bytes (row 0 at the bottom) */
  glyph: { o: number[]; w: number; h: number; px: number; data: string };
}

export interface LogoAsset {
  meta: LogoMeta;
  dust: THREE.BufferGeometry;
  wisps: THREE.BufferGeometry;
  up: THREE.BufferGeometry;
  disc: THREE.BufferGeometry;
  rays: THREE.BufferGeometry;
  flames: THREE.BufferGeometry;
  /** the face's pixel class map (0 none, 1 body, 2 anti-alias step, 3 engraved line, 4 gold wire, 5 lapis, 6 carnelian, 7 wear) */
  glyph: THREE.DataTexture;
}

interface AudioLike {
  play(name: string, o?: { volume?: number; pitch?: number }): unknown;
}

export interface LogoOpts {
  particles?: Particles | null;
  audio?: AudioLike | null;
}

const N_RAYS = 24;
const N_FLAMES = 30;

// ================================================================================== shaders
const COMMON = /* glsl */ `
uniform float uTime, uPx, uGain, uHull;
uniform vec2 uRes;
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 0.0)), h31(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(h31(i + vec3(0.0, 0.0, 1.0)), h31(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h31(i + vec3(0.0, 1.0, 1.0)), h31(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
float backOut(float k){ k = clamp(k, 0.0, 1.0); float m = k - 1.0; return 1.0 + 2.9 * m * m * m + 1.9 * m * m; }
`;

/** the face's pixel class at a rest position (logo units) */
const GLYPH = /* glsl */ `
uniform sampler2D uGlyph;
uniform vec4 uGlyphB;
float glyphClass(vec2 p){
  vec2 uv = (p - uGlyphB.xy) / uGlyphB.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  float m = floor(texture2D(uGlyph, uv).r * 255.0 + 0.5);
  return m < 0.5 ? 1.0 : m;
}`;

/** the ink line: the back faces pushed out a fixed number of screen pixels along the normal */
const HULL_V = /* glsl */ `
vec4 hullOut(vec4 clip, vec3 nObj){
  vec3 nv = normalize(normalMatrix * nObj);
  vec2 d = (projectionMatrix * vec4(nv, 0.0)).xy;
  float l = length(d);
  if (l > 1e-5) clip.xy += d / l * uHull * 2.0 / uRes * clip.w;
  return clip;
}`;

const CLOUD_V = /* glsl */ `
${COMMON}
${HULL_V}
attribute vec3 aCore;
attribute float aSeed;
attribute float aCrease;
varying float vCrease;
#ifdef WISP
attribute float aS;
attribute float aW;
uniform float uWispK;
varying float vS;
#endif
uniform float uIntro, uPuff;
uniform vec2 uSpan;
uniform vec4 uHover, uBurst;
varying vec3 vPos;
varying vec3 vN;
varying vec2 vRest;
void main(){
  vec3 p = position;
  vRest = position.xy;
#ifdef WISP
  // downwind: the tendril undulates, its tail streams out and lifts
  float s = aS;
  float ph = aW * 1.7;
  p.y += sin(s * 5.5 - uTime * 1.3 + ph) * 0.05 * s + s * s * 0.05 * sin(uTime * 0.45 + ph);
  p.x -= s * s * (0.1 + 0.06 * sin(uTime * 0.6 + ph));
  p += normal * (vn3(p * 3.0 + vec3(uTime * 0.4, 0.0, ph)) - 0.5) * 0.035;
  vS = s;
  float grow = 1.0;
#else
  // the billow in: each puff swells out of its core, left to right, with an overshoot
  float x01 = clamp((aCore.x - uSpan.x) / (uSpan.y - uSpan.x), 0.0, 1.0);
  float grow = backOut((uIntro - x01 * 0.3 - aSeed * 0.08) / 0.38);
  // the breath: every puff swells and settles on its own
  float br = 0.5 * sin(uTime * 0.85 + aSeed * 6.283 + aCore.x * 1.3) + 0.5 * sin(uTime * 0.47 + aCore.y * 2.1 + aSeed * 3.0);
  p = aCore + (p - aCore) * grow * (1.0 + 0.05 * br + uPuff * (0.05 + 0.06 * aSeed));
  // the churn, on the billowing face only: the pixel-stepped walls hold the letter's outline
  float face = smoothstep(0.35, 0.8, normal.z);
  p += normal * (vn3(p * 2.6 + vec3(uTime * 0.22, -uTime * 0.05, uTime * 0.1)) - 0.5) * 0.06 * grow * face;
#endif
  // parting round the cursor
  vec2 dv = p.xy - uHover.xy;
  float dl = length(dv);
  float f = uHover.z * exp(-dl * dl / (uHover.w * uHover.w));
  p.xy += dv / (dl + 1e-3) * f * 0.2;
  p.z += f * 0.1;
  // a burst blowing through
  vec2 bv = p.xy - uBurst.xy;
  float bl = length(bv);
  float g = uBurst.z * exp(-bl * bl / (uBurst.w * uBurst.w));
  p.xy += bv / (bl + 1e-3) * g * 0.32;
  p += normal * g * 0.1;
  vPos = p;
  vN = normal;
  vCrease = aCrease;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#ifdef HULL
  gl_Position = hullOut(gl_Position, normal);
#endif
}`;

const CLOUD_F = /* glsl */ `
${COMMON}
${GLYPH}
uniform vec3 uSunL, cInk, cLilac, cRose, cGold, cCream, cWhite, cRim, cLapis, cCarn;
uniform float uFlare;
#ifdef WISP
uniform float uWispK;
varying float vS;
#endif
varying vec3 vPos;
varying vec3 vN;
varying float vCrease;
varying vec2 vRest;
void main(){
  vec2 cell = floor(gl_FragCoord.xy / uPx);
  float bd = bayer4(cell);
#ifdef HULL
  gl_FragColor = vec4(cInk * uGain, 1.0);
  return;
#endif
#ifdef WISP
  // thinning out toward the tail, breathing in and out; dithered on the pixel grid
  float a = 1.0 - smoothstep(0.35, 1.0, vS) * (0.75 + 0.2 * sin(uTime * 0.8 + vS * 3.0));
  a *= smoothstep(0.0, 0.12, uWispK - vS);
  if (a < bd * 0.94 + 0.03) discard;
#endif
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 L = normalize(uSunL - vPos);
  float sun = dot(n, L);
  float lit = 0.5 + 0.26 * sun + 0.32 * n.y + 0.08 * n.z;
  // the base sits in its own shade
  lit -= (1.0 - smoothstep(-0.1, 0.55, vPos.y)) * 0.16;
  lit += uFlare * 0.07 * max(sun, 0.0);
#ifdef WISP
  lit += 0.08;
#endif
  // each puff's own shade where it tucks in under its neighbour
  lit -= vCrease * 0.19;
  float t = lit + (bd - 0.47) * 0.085 + (h21(cell) - 0.5) * 0.025;
  vec3 col = t < 0.3 ? cLilac : t < 0.46 ? cRose : t < 0.62 ? cGold : t < 0.8 ? cCream : cWhite;
  // and a thin painted line along the deepest of the fold
  if (vCrease + (bd - 0.5) * 0.16 > 0.9) col = mix(col, cInk, 0.32);
  // the edges turned to the sun catch it
  float rim = (1.0 - clamp(n.z, 0.0, 1.0)) * smoothstep(0.05, 0.6, sun);
  if (rim + (bd - 0.5) * 0.16 > 0.56) col = cRim;
#ifndef WISP
  // the face's own pixels: inlays dyed into the dust, the engraved line and the anti-alias steps pressed in soft
  float m = glyphClass(vRest);
  float sh = t < 0.46 ? 0.8 : 1.0;
  if (m > 1.5 && m < 2.5) col = mix(col, cInk, 0.3);
  else if (m < 3.5 && m > 2.5) col = mix(col, cInk, 0.2);
  else if (m < 4.5 && m > 3.5) col = mix(col, cRim * sh, 0.75);
  else if (m < 5.5 && m > 4.5) col = mix(col, cLapis * sh, 0.72);
  else if (m < 6.5 && m > 5.5) col = mix(col, cCarn * sh, 0.72);
  else if (m > 6.5) col = mix(col, cLilac * 0.8, 0.6);
#endif
  col *= 1.0 + (h21(cell + 17.0) - 0.5) * 0.05;
  gl_FragColor = vec4(col * uGain, 1.0);
}`;

const GOLD_V = /* glsl */ `
${COMMON}
${HULL_V}
uniform vec4 uDrip[5];
uniform vec4 uLetU, uLetP;
uniform vec2 uPivU, uPivP;
uniform float uSplit;
varying vec3 vPos;
varying vec3 vN;
void main(){
  vec3 p = position;
  // the drips swell slowly, then let go
  if (p.y < 0.0) {
    float best = 9.0;
    vec4 D = vec4(0.0, 0.3, 5.0, 0.0);
    for (int i = 0; i < 5; i++) { float d = abs(p.x - uDrip[i].x); if (d < best) { best = d; D = uDrip[i]; } }
    float c = fract((uTime + D.w) / D.z);
    float st = c < 0.86 ? smoothstep(0.0, 0.86, c) : 1.0 - (c - 0.86) / 0.14;
    p.y *= 1.0 + st * 0.6;
  }
  bool isU = p.x < uSplit;
  vec4 T = isU ? uLetU : uLetP;
  vec2 pv = isU ? uPivU : uPivP;
  p.xy = pv + (p.xy - pv) * T.zw + T.xy;
  vPos = position;
  vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
#ifdef HULL
  gl_Position = hullOut(gl_Position, normal);
#endif
}`;

const GOLD_F = /* glsl */ `
${COMMON}
${GLYPH}
uniform vec3 cInk, cDeep, cAmber, cGold, cPale, cHot, cLap0, cLap1, cLap2, cLap3, cCar0, cCar1, cCar2, cCar3;
uniform float uCap, uGlint, uHeat;
varying vec3 vPos;
varying vec3 vN;
void main(){
  vec2 cell = floor(gl_FragCoord.xy / uPx);
  float bd = bayer4(cell);
#ifdef HULL
  gl_FragColor = vec4(cInk * uGain, 1.0);
  return;
#endif
  vec3 n = normalize(vN);
  vec3 K = normalize(vec3(-0.4, 0.72, 0.6));
  float key = dot(n, K);
  float h = clamp(vPos.y / uCap, -0.4, 1.0);
  // molten bands sliding down
  float flow = vn3(vec3(vPos.x * 2.4, vPos.y * 3.0 + uTime * 0.45, uTime * 0.12));
  float t = 0.15 + 0.34 * key + 0.3 * h + (flow - 0.5) * 0.4 + uHeat * 0.1;
  t += (bd - 0.47) * 0.09;
  vec3 col = t < 0.22 ? cDeep : t < 0.42 ? cAmber : t < 0.63 ? cGold : t < 0.84 ? cPale : cHot;
  // the face's own pixels: lapis and carnelian set in gold wire, the engraved line, wear, the anti-alias steps
  float m = vPos.y < 0.0 ? 1.0 : glyphClass(vPos.xy);
  bool stone = m > 4.5 && m < 6.5;
  vec3 hi = cHot;
  if (m > 4.5 && m < 5.5) { col = t < 0.3 ? cLap0 : t < 0.55 ? cLap1 : t < 0.8 ? cLap2 : cLap3; hi = cLap3; }
  else if (m > 5.5 && m < 6.5) { col = t < 0.3 ? cCar0 : t < 0.55 ? cCar1 : t < 0.8 ? cCar2 : cCar3; hi = cCar3; }
  else if (m > 3.5 && m < 4.5) col = t < 0.5 ? cPale : cHot;
  else if (m > 2.5 && m < 3.5) col = mix(col, cDeep, 0.78);
  else if (m > 6.5) col = cDeep;
  else if (m > 1.5) col = mix(col, cInk, 0.38);
  // a hard glint
  float sp = pow(max(dot(n, normalize(K + vec3(0.0, 0.0, 1.0))), 0.0), 38.0);
  if (sp + (bd - 0.5) * 0.2 > 0.55) col = hi;
  // the light sweep
  float sw = exp(-pow((vPos.x + vPos.y * 0.35 - uGlint) * 2.4, 2.0));
  if (sw + (bd - 0.5) * 0.3 > 0.62) col = mix(col, hi, stone ? 0.55 : 0.85);
  // the drips run hotter as they hang
  if (vPos.y < -0.02) col = mix(col, cPale, clamp(-vPos.y * 1.4, 0.0, 0.55));
  col *= 1.0 + (h21(cell + 5.0) - 0.5) * 0.04;
  gl_FragColor = vec4(col * uGain, 1.0);
}`;

const DISC_V = /* glsl */ `
${COMMON}
varying vec3 vPos;
varying vec3 vN;
void main(){
  vPos = position;
  vN = normal;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const DISC_F = /* glsl */ `
${COMMON}
uniform float uR, uFlare;
uniform vec3 cDark, cCrim, cVerm, cOrange, cLimb;
varying vec3 vPos;
varying vec3 vN;
void main(){
  vec2 cell = floor(gl_FragCoord.xy / uPx);
  float bd = bayer4(cell);
  vec3 n = normalize(vN);
  // the sun-stone is an octagon (flats on the axes and the diagonals): its own radius, so the courses ring true
  vec2 aq = abs(vPos.xy);
  float r = max(max(aq.x, aq.y), (aq.x + aq.y) * 0.70710678) / uR;
  // the boil
  float boil = vn3(vec3(vPos.xy * 4.2, uTime * 0.35)) * 0.65 + vn3(vec3(vPos.xy * 9.0 + 7.0, uTime * 0.6)) * 0.35;
  float t = 0.66 - r * 0.42 + (boil - 0.5) * 0.36 + uFlare * 0.12 + (bd - 0.47) * 0.08;
  vec3 col = t < 0.3 ? cCrim : t < 0.47 ? cVerm : cOrange;
  // the raised lip catches the light on its upper side, the very edge is dark
  float lip = smoothstep(0.82, 0.86, r) * (1.0 - smoothstep(0.95, 0.975, r));
  float lk = dot(n, normalize(vec3(-0.3, 0.65, 0.7)));
  if (lip > 0.5) col = lk + (bd - 0.5) * 0.2 > 0.72 ? cLimb : lk > 0.45 ? cOrange : cVerm;
  // the stepped courses: risers lit on their upper side, shaded under; the sunk channel inside the lip in shadow
  else if (n.z < 0.62) col = lk + (bd - 0.5) * 0.2 > 0.5 ? cLimb : cCrim;
  else if (r > 0.785 && r < 0.83) col = cCrim;
  if (r > 0.975) col = cDark;
  gl_FragColor = vec4(col * uGain * (1.0 + uFlare * 0.18), 1.0);
}`;

const RAY_V = /* glsl */ `
${COMMON}
attribute float aAng;
attribute float aKind;
attribute float aSeed;
uniform float uSpin, uRayK, uFlare, uR0, uLen;
varying float vS;
varying vec3 vN;
void main(){
  vec3 p = position;
  float th = aAng + uSpin;
  // above the horizon only: rays sink as they turn under it
  float vis = smoothstep(-0.55, -0.05, sin(th)) * uRayK;
  vS = p.x / (aKind > 0.5 ? 0.62 : 0.95);
  p.x *= vis * uLen * (1.0 + uFlare * 0.22 + 0.06 * sin(uTime * 1.7 + aSeed * 6.283));
  p.y *= mix(0.5, 1.0, vis) * (1.0 + uFlare * 0.15);
  // heat shimmer along the blade
  p.y += sin(p.x * 11.0 - uTime * 5.0 + aSeed * 9.0) * 0.012 * p.x;
  p.x += uR0;
  float c = cos(th), s = sin(th);
  vec3 q = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z - 0.1 - aKind * 0.02);
  vN = vec3(c * normal.x - s * normal.y, s * normal.x + c * normal.y, normal.z);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
}`;

const RAY_F = /* glsl */ `
${COMMON}
uniform vec3 cRed, cOrange, cGold, cPale;
uniform float uFlare;
varying float vS;
varying vec3 vN;
void main(){
  vec2 cell = floor(gl_FragCoord.xy / uPx);
  vec3 n = normalize(vN);
  float key = dot(n, normalize(vec3(-0.3, 0.6, 0.75)));
  float t = 0.72 - vS * 0.5 + key * 0.25 + uFlare * 0.1 + (bayer4(cell) - 0.47) * 0.09;
  vec3 col = t < 0.36 ? cRed : t < 0.55 ? cOrange : t < 0.76 ? cGold : cPale;
  gl_FragColor = vec4(col * uGain, 1.0);
}`;

const FLAME_V = /* glsl */ `
${COMMON}
attribute float aAng;
attribute float aSeed;
uniform float uSpin, uRayK, uFlare, uR;
varying float vS;
void main(){
  vec3 p = position;
  vS = p.y / 0.34;
  float th = aAng - uSpin * 0.6;
  float fl = (0.62 + 0.5 * vn3(vec3(aSeed * 13.0, uTime * 2.6, 0.0)) + uFlare * 0.45) * uRayK;
  p.y *= fl;
  p.x *= 0.9 + 0.2 * sin(uTime * 3.0 + aSeed * 5.0);
  // licking: a wave runs up the tongue
  p.x += sin(p.y * 12.0 - uTime * 7.0 + aSeed * 6.0) * 0.07 * p.y;
  p.y += uR * 0.93;
  float a = th - 1.5708;
  float c = cos(a), s = sin(a);
  vec3 q = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z - 0.06);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
}`;

const FLAME_F = /* glsl */ `
${COMMON}
uniform vec3 cRed, cOrange, cPale;
varying float vS;
void main(){
  vec2 cell = floor(gl_FragCoord.xy / uPx);
  float bd = bayer4(cell);
  if (1.0 - smoothstep(0.45, 1.0, vS) < bd * 0.94 + 0.03) discard;
  float t = vS + (bd - 0.47) * 0.12;
  vec3 col = t < 0.32 ? cPale : t < 0.64 ? cOrange : cRed;
  gl_FragColor = vec4(col * uGain, 1.0);
}`;

// ================================================================================== the asset
const hash = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * each cloud vertex: the puff it belongs to (a soft blend of the nearest puffs' centres, across the face, so the walls
 * and back move with it) and that puff's seed; and the creases, where two puffs' domes meet on the face
 */
function prepDust(geo: THREE.BufferGeometry, meta: LogoMeta) {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const core = new Float32Array(n * 3);
  const seed = new Float32Array(n);
  const crease = new Float32Array(n);
  const L = meta.lobes;
  const boxes = meta.letters;
  const byLetter: number[][] = boxes.map(() => []);
  L.forEach((l, j) => byLetter[l[4]]?.push(j));
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    let li = 0;
    for (let k = 0; k < boxes.length; k++) if (x >= boxes[k][0] - 0.05) li = k;
    let ws = 0, cx = 0, cy = 0, cz = 0, sd = 0, best = 1e9, bi = 0, h1 = -9, h2 = -9;
    for (const j of byLetter[li]) {
      const l = L[j];
      const d2 = (x - l[0]) ** 2 + (y - l[1]) ** 2;
      const qq = Math.sqrt(d2) / l[3];
      if (qq < best) {
        best = qq;
        bi = j;
      }
      if (d2 < l[3] * l[3]) {
        const h = l[2] + Math.sqrt(l[3] * l[3] - d2);
        if (h > h1) {
          h2 = h1;
          h1 = h;
        } else if (h > h2) h2 = h;
      }
      const w = Math.max(0, 1 - qq / 1.6);
      if (w <= 0) continue;
      const w3 = w * w * w;
      ws += w3;
      cx += w3 * l[0];
      cy += w3 * l[1];
      cz += w3 * l[2];
      sd += w3 * hash(j);
    }
    if (ws < 1e-6) {
      const l = L[bi];
      core.set([l[0], l[1], l[2]], i * 3);
      seed[i] = hash(bi);
    } else {
      core.set([cx / ws, cy / ws, cz / ws], i * 3);
      seed[i] = sd / ws;
    }
    // a crease where the two highest domes stand level, on the face only
    if (h2 > -9 && z > 0.02) {
      const k = Math.min(1, Math.max(0, 1 - (h1 - h2) / 0.03));
      crease[i] = k * k * (3 - 2 * k);
    }
  }
  geo.setAttribute('aCore', new THREE.BufferAttribute(core, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  geo.setAttribute('aCrease', new THREE.BufferAttribute(crease, 1));
}

/** the face's pixel class map as a texture (nearest: one texel an art pixel) */
function glyphTexture(g: LogoMeta['glyph']) {
  const bin = atob(g.data);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) data[i] = bin.charCodeAt(i);
  const tex = new THREE.DataTexture(data, g.w, g.h, THREE.RedFormat, THREE.UnsignedByteType);
  tex.unpackAlignment = 1;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** each wisp vertex: how far along its wisp it lies (0 anchor, 1 tip) and which wisp */
function prepWisps(geo: THREE.BufferGeometry, meta: LogoMeta) {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const s = new Float32Array(n);
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    let best = 1e9;
    meta.wisps.forEach((path, k) => {
      path.forEach((p, j) => {
        const d = (x - p[0]) ** 2 + (y - p[1]) ** 2;
        if (d < best) {
          best = d;
          s[i] = j / (path.length - 1);
          w[i] = k;
        }
      });
    });
  }
  // a dummy core and seed so the cloud's vertex program runs unchanged
  geo.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  geo.setAttribute('aW', new THREE.BufferAttribute(w, 1));
  geo.setAttribute('aCore', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n), 1));
  geo.setAttribute('aCrease', new THREE.BufferAttribute(new Float32Array(n), 1));
}

/** copies of a piece round a circle, each with its angle, kind and seed (one draw for all of them) */
function ring(pieces: THREE.BufferGeometry[], count: number, jitter: number) {
  const P: number[] = [], N: number[] = [], A: number[] = [], K: number[] = [], S: number[] = [], I: number[] = [];
  let base = 0;
  for (let i = 0; i < count; i++) {
    const kind = i % pieces.length;
    const g = pieces[kind];
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), idx = g.getIndex();
    const ang = (i / count) * Math.PI * 2 + (hash(i * 7.3) - 0.5) * jitter;
    for (let v = 0; v < pos.count; v++) {
      P.push(pos.getX(v), pos.getY(v), pos.getZ(v));
      N.push(nor.getX(v), nor.getY(v), nor.getZ(v));
      A.push(ang);
      K.push(kind);
      S.push(hash(i * 3.1 + 0.7));
    }
    if (idx) for (let v = 0; v < idx.count; v++) I.push(idx.getX(v) + base);
    else for (let v = 0; v < pos.count; v++) I.push(v + base);
    base += pos.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('aAng', new THREE.Float32BufferAttribute(A, 1));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(K, 1));
  geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 1));
  geo.setIndex(I);
  // the vertex program moves them: never cull on the rest bounds
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
  return geo;
}

// ================================================================================== the logo
const _w = new THREE.Vector3();
const _inv = new THREE.Matrix4();
const _ray = new THREE.Raycaster();
const _ndc = new THREE.Vector2();
const _size = new THREE.Vector2();

const col = (hex: number) => ({ value: new THREE.Color(hex) });
const spring = (s: { x: number; v: number }, to: number, k: number, d: number, dt: number) => {
  const n = Math.max(1, Math.ceil(dt / 0.008));
  const h = dt / n;
  for (let i = 0; i < n; i++) {
    s.v += ((to - s.x) * k - s.v * d) * h;
    s.x += s.v * h;
  }
};
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const backOut = (k: number) => {
  k = clamp01(k);
  const m = k - 1;
  return 1 + 2.9 * m * m * m + 1.9 * m * m;
};

export class Logo3D {
  private static pending: Promise<LogoAsset | null> | null = null;
  /** the glb, loaded once and kept (geometry is shared by every logo) */
  static load(): Promise<LogoAsset | null> {
    if (!Logo3D.pending)
      Logo3D.pending = (async () => {
        try {
          const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
          const gltf = await new GLTFLoader().loadAsync(LOGO_URL);
          const geo = new Map<string, THREE.BufferGeometry>();
          let meta: LogoMeta | null = null;
          gltf.scene.traverse((o) => {
            if (o.name === 'lg_meta') meta = JSON.parse(String(o.userData.kit)) as LogoMeta;
            const m = o as THREE.Mesh;
            if (m.isMesh && m.name.startsWith('lg_')) geo.set(m.name, m.geometry);
          });
          const need = ['lg_dust', 'lg_wisps', 'lg_up', 'lg_disc', 'lg_ray_a', 'lg_ray_b', 'lg_flame'];
          if (!meta || need.some((k) => !geo.has(k))) throw new Error('logo glb is missing pieces');
          const M = meta as LogoMeta;
          const dust = geo.get('lg_dust')!;
          prepDust(dust, M);
          const wisps = geo.get('lg_wisps')!;
          prepWisps(wisps, M);
          for (const g of [dust, wisps, geo.get('lg_up')!]) g.computeBoundingSphere();
          // the puffs swell and part: give the bounds room
          for (const g of [dust, wisps]) g.boundingSphere!.radius *= 1.4;
          geo.get('lg_up')!.boundingSphere!.radius *= 1.3;
          return {
            meta: M,
            dust,
            wisps,
            up: geo.get('lg_up')!,
            disc: geo.get('lg_disc')!,
            rays: ring([geo.get('lg_ray_a')!, geo.get('lg_ray_b')!], N_RAYS, 0.05),
            flames: ring([geo.get('lg_flame')!], N_FLAMES, 0.12),
            glyph: glyphTexture(M.glyph),
          };
        } catch (e) {
          console.warn('[logo] glb failed', e);
          Logo3D.pending = null;
          return null;
        }
      })();
    return Logo3D.pending;
  }

  /** a ready logo, or null when the glb is missing */
  static async create(o: LogoOpts = {}) {
    const a = await Logo3D.load();
    return a ? new Logo3D(a, o) : null;
  }

  /** origin at the middle of the logo, logo units (the cloud's x-height is 1); scale it to taste */
  readonly group = new THREE.Group();
  /** the logo's extent in its own units (rays and wisps included) */
  readonly size: THREE.Vector2;
  /** camera kick this frame (the sun landing, a burst) */
  kick = 0;
  /** the pointer is over the logo */
  hovered = false;

  private body = new THREE.Group();
  private sun = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  private U = {
    uTime: { value: 0 },
    uPx: { value: 2 },
    uGain: { value: 1.22 },
    uRes: { value: new THREE.Vector2(1280, 720) },
    uGlyph: { value: null as THREE.Texture | null },
    uGlyphB: { value: new THREE.Vector4() },
  };
  private cloudU: Record<string, THREE.IUniform>;
  private goldU: Record<string, THREE.IUniform>;
  private sunU: Record<string, THREE.IUniform>;
  private t = 0;
  /** seconds since the intro began (-1: not begun) */
  private it = -1;
  private wait = 0;
  private hover = { x: 0, v: 0 };
  private flare = { x: 0, v: 0 };
  private burst = { x: 0, v: 0 };
  private hx = 0;
  private hy = 0;
  private hoverTo = 0;
  private flareTo = 0;
  private nearSun = false;
  private hoverCool = 0;
  private puffT = 0;
  private glintT = 0;
  private dripC: number[] = [];
  private landed = false;
  private span: [number, number];

  constructor(private a: LogoAsset, private o: LogoOpts = {}) {
    const M = a.meta;
    const B = M.bounds;
    this.size = new THREE.Vector2(B[2] - B[0], B[3] - B[1]);
    this.body.position.set(-(B[0] + B[2]) / 2, -(B[1] + B[3]) / 2, 0);
    this.group.add(this.body);
    this.span = [M.letters[0][0], M.letters[M.letters.length - 1][1]];
    const sc = M.sun.c;
    const G = M.glyph;
    this.U.uGlyph.value = a.glyph;
    this.U.uGlyphB.value.set(G.o[0], G.o[1], G.w * G.px, G.h * G.px);
    // the cloud and its wisps
    this.cloudU = {
      ...this.U,
      uHull: { value: 1.5 },
      uIntro: { value: -1 },
      uPuff: { value: 0 },
      uSpan: { value: new THREE.Vector2(...this.span) },
      uHover: { value: new THREE.Vector4(0, 0, 0, 0.6) },
      uBurst: { value: new THREE.Vector4(0, 0, 0, 1.0) },
      uWispK: { value: 0 },
      uFlare: { value: 0 },
      uSunL: { value: new THREE.Vector3(sc[0], sc[1] + 0.6, sc[2] - 0.2) },
      cInk: col(0x3a1d38),
      cLilac: col(0x86689a),
      cRose: col(0xc97c84),
      cGold: col(0xeeaa64),
      cCream: col(0xffdfac),
      cWhite: col(0xfff4dc),
      cRim: col(0xffcf78),
      cLapis: col(0x7488cc),
      cCarn: col(0xe07a64),
    };
    const dust = this.mesh(a.dust, CLOUD_V, CLOUD_F, this.cloudU, {});
    const dustInk = this.mesh(a.dust, CLOUD_V, CLOUD_F, this.cloudU, { HULL: '' }, THREE.BackSide);
    const wisps = this.mesh(a.wisps, CLOUD_V, CLOUD_F, this.cloudU, { WISP: '' }, THREE.DoubleSide);
    // the molten capitals
    const U0 = M.up[0], P0 = M.up[1];
    this.goldU = {
      ...this.U,
      uHull: { value: 1.6 },
      uDrip: { value: Array.from({ length: 5 }, (_, i) => new THREE.Vector4(M.drips[i]?.[0] ?? 99, M.drips[i]?.[1] ?? 0.3, 4.6 + i * 1.35, i * 2.3 + 0.7)) },
      uLetU: { value: new THREE.Vector4(0, 0, 1, 1) },
      uLetP: { value: new THREE.Vector4(0, 0, 1, 1) },
      uPivU: { value: new THREE.Vector2((U0[0] + U0[1]) / 2, 0) },
      uPivP: { value: new THREE.Vector2((P0[0] + P0[1]) / 2, 0) },
      uSplit: { value: (U0[1] + P0[0]) / 2 },
      uCap: { value: M.cap },
      uGlint: { value: -99 },
      uHeat: { value: 0 },
      cInk: col(0x2e0c04),
      cDeep: col(0x7a1c06),
      cAmber: col(0xc9520e),
      cGold: col(0xf39a1c),
      cPale: col(0xffcc48),
      cHot: col(0xfff0b4),
      cLap0: col(0x121c58),
      cLap1: col(0x243f9e),
      cLap2: col(0x4570d4),
      cLap3: col(0xa8c6ff),
      cCar0: col(0x5a1006),
      cCar1: col(0xa02c16),
      cCar2: col(0xd85630),
      cCar3: col(0xffb490),
    };
    const gold = this.mesh(a.up, GOLD_V, GOLD_F, this.goldU, {});
    const goldInk = this.mesh(a.up, GOLD_V, GOLD_F, this.goldU, { HULL: '' }, THREE.BackSide);
    gold.position.z = goldInk.position.z = 0.05;
    // the sun behind them
    this.sunU = {
      ...this.U,
      uR: { value: M.sun.r },
      uR0: { value: M.sun.root },
      uLen: { value: 1 },
      uSpin: { value: 0 },
      uRayK: { value: 0 },
      uFlare: { value: 0 },
      cDark: col(0x6e1410),
      cCrim: col(0xb8241a),
      cVerm: col(0xe2482a),
      cOrange: col(0xff8032),
      cLimb: col(0xffc85c),
      cRed: col(0xe0582a),
      cGold: col(0xffc84e),
      cPale: col(0xffe9a2),
    };
    this.sun.position.set(sc[0], sc[1], sc[2]);
    const disc = this.mesh(a.disc, DISC_V, DISC_F, this.sunU, {});
    const rays = this.mesh(a.rays, RAY_V, RAY_F, this.sunU, {}, THREE.DoubleSide);
    const flames = this.mesh(a.flames, FLAME_V, FLAME_F, this.sunU, {}, THREE.DoubleSide);
    this.sun.add(disc, rays, flames);
    this.body.add(this.sun, wisps, dustInk, dust, goldInk, gold);
    // the pixel grid follows the target the scene is drawn into
    dust.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      if (rt) _size.set(rt.width, rt.height);
      else r.getDrawingBufferSize(_size);
      this.U.uRes.value.copy(_size);
      this.U.uPx.value = Math.max(1, Math.round(_size.y / 360));
      (this.cloudU.uHull as THREE.IUniform).value = Math.max(1, _size.y / 420);
      (this.goldU.uHull as THREE.IUniform).value = Math.max(1, _size.y / 440);
    };
    this.dripC = M.drips.map(() => 0);
    this.group.visible = false;
  }

  private mesh(geo: THREE.BufferGeometry, vs: string, fs: string, u: Record<string, THREE.IUniform>, defines: Record<string, string>, side: THREE.Side = THREE.FrontSide) {
    const m = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, defines, side, fog: false });
    this.mats.push(m);
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    return mesh;
  }

  /** play the intro (after a delay): the cloud billows in, the sun rises */
  intro(delay = 0) {
    this.wait = delay;
    this.it = -1;
    this.landed = false;
    this.cloudU.uIntro.value = -1;
    this.group.visible = false;
  }

  /** skip straight to the logo at rest */
  settle() {
    this.wait = 0;
    this.it = 5;
    this.landed = true;
    this.group.visible = true;
  }

  /**
   * The pointer, as normalized device coordinates (null: none). A click over the logo blows a burst through it.
   * Returns whether the pointer is over the logo.
   */
  pointer(camera: THREE.Camera, ndc: { x: number; y: number } | null, click = false) {
    this.hovered = false;
    if (!ndc || Math.abs(ndc.x) > 1.05 || Math.abs(ndc.y) > 1.05 || this.it < 0.6) {
      this.hoverTo = 0;
      this.flareTo = 0;
      return false;
    }
    _ray.setFromCamera(_ndc.set(ndc.x, ndc.y), camera);
    this.body.updateWorldMatrix(true, false);
    _inv.copy(this.body.matrixWorld).invert();
    const r = _ray.ray.clone().applyMatrix4(_inv);
    if (Math.abs(r.direction.z) < 1e-6) return false;
    const k = -r.origin.z / r.direction.z;
    if (k < 0) return false;
    const x = r.origin.x + r.direction.x * k, y = r.origin.y + r.direction.y * k;
    const M = this.a.meta, sc = M.sun.c;
    const dSun = Math.hypot(x - sc[0], y - sc[1]);
    const inWord = x > M.letters[0][0] - 0.35 && x < M.word[1] + 0.3 && y > -0.45 && y < 1.95;
    const over = inWord || dSun < M.sun.r + 0.75;
    this.hovered = over;
    this.nearSun = dSun < M.sun.r + 0.75 || x > M.up[0][0] - 0.1;
    this.hoverTo = over ? 1 : 0;
    this.flareTo = over ? (this.nearSun ? 1 : 0.4) : 0;
    if (over) {
      this.hx = x;
      this.hy = y;
      if (this.hoverCool <= 0 && this.hover.x < 0.2) {
        this.o.audio?.play('whoosh', { volume: 0.14, pitch: 1.3 + Math.random() * 0.2 });
        this.hoverCool = 0.8;
      }
      if (this.glintT > 1.2) this.glintT = 0;
    }
    if (over && click) this.blow(x, y);
    return over;
  }

  /** a burst through the cloud from a point (logo units) */
  blow(x: number, y: number) {
    const B = this.cloudU.uBurst.value as THREE.Vector4;
    B.x = x;
    B.y = y;
    this.burst.v += 9;
    this.flare.v += this.nearSun ? 9 : 4;
    this.kick = Math.max(this.kick, 0.25);
    this.o.audio?.play('sand_burst', { volume: 0.32, pitch: 1.15 });
    this.o.audio?.play('whoosh', { volume: 0.22, pitch: 0.85 });
    const p = this.o.particles;
    if (!p) return;
    const m = this.worldScale();
    const at = this.toWorld(x, y, 0.25, new THREE.Vector3());
    p.emit({ pos: at, count: 14, spread: 1.4 * m, up: 0.2 * m, jitter: 0.25 * m, life: [0.5, 1.1], size: [0.16 * m, 0.55 * m], sprite: ['puff0', 'puff1', 'puff2', 'cloud0'], color: [0xf4dcb4, 0xe4b494, 0xc89aa8], alpha: 0.45, drag: 3.2, rot: 6, rotSpeed: 1.2 });
    p.emit({ pos: at, count: 26, spread: 2.2 * m, up: 0.4 * m, jitter: 0.2 * m, life: [0.4, 0.9], size: [0.025 * m, 0.01 * m], sprite: ['grain0', 'grain1', 'grain2'], color: [0xf0d29a, 0xe0b06e], gravity: 2.5 * m, drag: 2 });
    if (this.nearSun) p.emit({ pos: at, count: 16, spread: 2.0 * m, jitter: 0.2 * m, life: [0.3, 0.7], size: [0.035 * m, 0.01 * m], sprite: ['spark', 'dot2'], color: [0xffe0a0, 0xffb040], additive: true, drag: 3 });
  }

  update(dt: number) {
    this.t += dt;
    this.kick = 0;
    this.U.uTime.value = this.t;
    this.hoverCool -= dt;
    if (this.it < 0) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.it = 0;
      this.group.visible = true;
      this.o.audio?.play('whoosh', { volume: 0.4, pitch: 0.8 });
      this.dustBurst();
    }
    const it0 = this.it;
    this.it += dt;
    const it = this.it;
    this.cloudU.uIntro.value = it;
    this.cloudU.uWispK.value = clamp01((it - 0.35) / 0.5) * 1.15;
    // the sun rises with its letters, the rays fan out
    const rise = backOut((it - 0.18) / 0.5);
    this.sun.position.y = this.a.meta.sun.c[1] - (1 - rise) * 1.7;
    this.sun.scale.setScalar(0.6 + 0.4 * clamp01(rise));
    const rk = 1 - Math.pow(1 - clamp01((it - 0.32) / 0.5), 3);
    this.sunU.uRayK.value = rk;
    this.sunU.uSpin.value += dt * (0.07 + 3.2 * (1 - rk) * (1 - rk));
    const lu = backOut((it - 0.28) / 0.42), lp = backOut((it - 0.36) / 0.42);
    const bob = Math.sin(this.t * 1.3) * 0.008;
    (this.goldU.uLetU.value as THREE.Vector4).set(0, -(1 - lu) * 1.4, 1 + (1 - clamp01(lu)) * 0.25, Math.max(0.001, clamp01((it - 0.28) / 0.12) * (1 + bob)));
    (this.goldU.uLetP.value as THREE.Vector4).set(0, -(1 - lp) * 1.4, 1 + (1 - clamp01(lp)) * 0.25, Math.max(0.001, clamp01((it - 0.36) / 0.12) * (1 - bob)));
    if (!this.landed && it >= 0.72 && it0 < 0.72) {
      this.landed = true;
      this.flare.v += 10;
      this.kick = Math.max(this.kick, 0.3);
      this.o.audio?.play('divine_chime', { volume: 0.22, pitch: 1.2 });
      this.sunSparks();
      this.glintT = 0.15;
    }
    // hover, flare and burst springs
    spring(this.hover, this.hoverTo, 60, 11, dt);
    spring(this.flare, this.flareTo, 70, 9, dt);
    spring(this.burst, 0, 55, 5.5, dt);
    const H = this.cloudU.uHover.value as THREE.Vector4;
    const kx = 1 - Math.exp(-dt * 14);
    H.x += (this.hx - H.x) * kx;
    H.y += (this.hy - H.y) * kx;
    H.z = Math.max(0, this.hover.x) * (this.nearSun ? 0.35 : 1);
    this.cloudU.uPuff.value = Math.max(0, this.hover.x) * 0.8;
    (this.cloudU.uBurst.value as THREE.Vector4).z = this.burst.x;
    const fl = Math.max(0, this.flare.x);
    this.sunU.uFlare.value = fl;
    this.cloudU.uFlare.value = fl;
    this.goldU.uHeat.value = fl;
    this.sunU.uSpin.value += dt * fl * 0.5;
    // the light sweep over the gold: on landing, on hover, then every few seconds
    this.glintT += dt;
    if (this.glintT > 7) this.glintT = 0;
    const g = this.glintT / 0.9;
    const U0 = this.a.meta.up[0], P1 = this.a.meta.up[1];
    this.goldU.uGlint.value = g < 1 ? U0[0] - 0.6 + g * (P1[1] - U0[0] + 1.8) : -99;
    this.drips();
    this.drift(dt);
  }

  /** a drip lets go: a drop of gold falls */
  private drips() {
    const D = this.goldU.uDrip.value as THREE.Vector4[];
    const p = this.o.particles;
    this.a.meta.drips.forEach((d, i) => {
      const q = D[i];
      const c = (((this.t + q.w) / q.z) % 1 + 1) % 1;
      if (this.dripC[i] < 0.86 && c >= 0.86 && p && this.it > 1) {
        const m = this.worldScale();
        const P = i < 3 ? 0 : 1;
        const L = (P === 0 ? this.goldU.uLetU : this.goldU.uLetP).value as THREE.Vector4;
        const at = this.toWorld(d[0], -d[1] * 1.6 + L.y, 0.1, new THREE.Vector3());
        p.emit({ pos: at, count: 1, vel: { x: 0, y: -0.6 * m, z: 0 }, life: [0.5, 0.7], size: [0.05 * m, 0.03 * m], sprite: ['dot2'], color: [0xffd060], additive: true, gravity: 7 * m, drag: 0.3 });
      }
      this.dripC[i] = c;
    });
  }

  /** dust thinning off the wisps' tails and drifting downwind */
  private drift(dt: number) {
    const p = this.o.particles;
    if (!p || this.it < 0.8) return;
    this.puffT -= dt;
    if (this.puffT > 0) return;
    this.puffT = 0.3 + Math.random() * 0.25;
    const W = this.a.meta.wisps;
    const w = W[Math.floor(Math.random() * W.length)];
    const tip = w[Math.max(0, w.length - 2 - Math.floor(Math.random() * 3))];
    const m = this.worldScale();
    const at = this.toWorld(tip[0], tip[1], -0.1, new THREE.Vector3());
    const dir = this.dirWorld(-1, 0.12, 0, new THREE.Vector3()).multiplyScalar(0.35 * m);
    p.emit({ pos: at, count: 1, vel: dir, jitter: 0.05 * m, life: [1.4, 2.4], size: [0.18 * m, 0.6 * m], sprite: ['puff0', 'puff1', 'puff2', 'cloud0', 'cloud1'], color: [0xf2dcbc, 0xe2b8a4, 0xcaa0b0], alpha: 0.22, drag: 0.4, rot: 6, rotSpeed: 0.5, fadeIn: 0.25 });
  }

  private dustBurst() {
    const p = this.o.particles;
    if (!p) return;
    const m = this.worldScale();
    for (let i = 0; i < 4; i++) {
      const L = this.a.meta.letters[i];
      const at = this.toWorld((L[0] + L[1]) / 2, 0.3, -0.2, new THREE.Vector3());
      p.emit({ pos: at, count: 4, spread: 0.9 * m, up: 0.2 * m, jitter: 0.35 * m, life: [0.5, 1.0], size: [0.25 * m, 0.7 * m], sprite: ['puff0', 'puff1', 'puff2', 'cloud0'], color: [0xf2dcbc, 0xe2b8a4], alpha: 0.32, drag: 3, rot: 6, rotSpeed: 1, delay: i * 0.07 });
    }
  }

  private sunSparks() {
    const p = this.o.particles;
    if (!p) return;
    const m = this.worldScale();
    const sc = this.a.meta.sun.c;
    const at = this.toWorld(sc[0], sc[1], 0.1, new THREE.Vector3());
    p.emit({ pos: at, count: 22, spread: 2.4 * m, jitter: 0.6 * m, life: [0.35, 0.8], size: [0.04 * m, 0.01 * m], sprite: ['spark', 'dot2'], color: [0xffe6a8, 0xffb048], additive: true, drag: 2.6 });
  }

  private worldScale() {
    return this.body.getWorldScale(_w).x;
  }
  private toWorld(x: number, y: number, z: number, out: THREE.Vector3) {
    return this.body.localToWorld(out.set(x, y, z));
  }
  private dirWorld(x: number, y: number, z: number, out: THREE.Vector3) {
    this.body.updateWorldMatrix(true, false);
    return out.set(x, y, z).transformDirection(this.body.matrixWorld);
  }

  dispose() {
    for (const m of this.mats) m.dispose();
    this.mats = [];
    this.group.removeFromParent();
  }
}
