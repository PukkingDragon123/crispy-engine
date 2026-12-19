// A little film studio for 2D art: photographs a real 3D diorama (game models,
// posed rigs, sculpted set pieces) with a painted sky dome, a sun that casts
// crisp cel shadows, fog for depth, then finishes it like an anime background
// painting: depth ink lines, bloom on everything that glows, a colour grade
// (split toning, contrast, vignette) and the game's AgX tone curve.
// Used for the tarot ability cards and any other picture the game shows.
//
// CINEMA (Shot.cine, the card art): a movie-poster finish on top of the same photograph:
//   key + rim + kicker light -> atmospheric height haze warmed toward the sun -> volumetric light shafts
//   (screen-space god rays from the sun or a lamp, streaming round the silhouettes) -> shallow depth of
//   field (a gathered bokeh disc, foreground and background) -> bloom on the light sources only -> a
//   teal-orange (or themed) film grade with a vignette and a slight chromatic fringe at the edges -> thin
//   light ink lines and pixel hatching in the shade of whatever is in focus -> AgX -> the medium pixel
//   grid: every art pixel a crisp square (ink owns its pixel), the colours snapped to the picture's own
//   palette (k-means in OKLab) with an ordered dither only in broad smooth shade, and a fine film grain.
// shootSteps() is the same photograph as a generator: the GPU work runs in one slice, the pixel grid in a
// few more, so a bake never holds a frame for long.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { PAL } from './kit/Palette';

type V3 = [number, number, number];

export interface SkyLook {
  zenith: number;
  mid: number;
  horizon: number;
  ground?: number;
  /** direction toward the sun / moon (need not be normalised) */
  sunDir: V3;
  sunColor: number;
  /** disc angular radius (radians) — 0 hides the disc */
  sunSize?: number;
  /** halo width (radians) */
  sunGlow?: number;
  sunGain?: number;
  clouds?: number;
  cloudLit?: number;
  cloudShade?: number;
  cloudScale?: number;
  stars?: number;
  seed?: number;
  /** overall sky radiance (default 0.72: keeps the painted colours saturated through the tone curve) */
  gain?: number;
}

export interface Shot {
  root: THREE.Object3D;
  cam: { pos: V3; look: V3; fov: number; roll?: number };
  sky: SkyLook;
  key: { dir: V3; color: number; intensity: number; center: V3; radius: number };
  hemi: { sky: number; ground: number; intensity: number };
  rim?: { dir: V3; color: number; intensity: number };
  lamps?: { pos: V3; color: number; intensity: number; distance: number }[];
  fog?: { color: number; near: number; far: number };
  grade?: {
    exposure?: number;
    sat?: number;
    contrast?: number;
    shadowTint?: number;
    highTint?: number;
    vignette?: number;
    bloom?: [number, number, number];
    /** paper grain amount (default 0.05) */
    grain?: number;
  };
  ink?: { color?: number; thr?: number; rel?: number; thick?: number; strength?: number };
  /** image-based light from the painted sky (default 0.45) */
  env?: number;
  /** a third, shadowless light skimming the edge the rim does not reach */
  kicker?: { dir: V3; color: number; intensity: number };
  /** the movie-poster finish (see the header) */
  cine?: Cine;
  /**
   * 'screen' (default): final display colours (AgX + sRGB) for unlit HUD use.
   * 'scene': graded linear light ×0.5, sRGB-encoded, for textures shown inside the
   * world (the main post stack tone-maps them once; multiply by 2 when sampling).
   */
  display?: 'screen' | 'scene';
}

export interface Cine {
  /** volumetric light shafts from the sun (default) or a world point (a lamp, a fire) */
  rays?: { at?: V3; color?: number; strength?: number; decay?: number; length?: number; threshold?: number; occluded?: number };
  /** atmospheric depth: an exponential height haze (default colour: the sky's horizon), warmed toward the sun */
  haze?: { color?: number; density?: number; height?: number; falloff?: number; start?: number; scatter?: number };
  /** shallow depth of field: the focus (a world point or a distance), blur radius far away (art px), the cap */
  dof?: { focus?: V3 | number; blur?: number; max?: number };
  /** teal shadows / orange highlights (0 none … 1 strong; default 0.6) */
  teal?: number;
  /** the poster light ratio: fill (hemi + sky light) scaled down by this, key and rim pushed up (default 1: on) */
  punch?: number;
  /** crushes the deepest shade toward black (default 0.02) */
  toe?: number;
  /** chromatic fringe at the corners (art px, default 0.8) */
  fringe?: number;
  /** film grain on the pixel grid (default 0.05) */
  grain?: number;
  /** pixel hatching across the in-focus shade (default 0.55) */
  hatch?: number;
  /** palette size on the pixel grid (default 48; 0 keeps every colour) */
  colors?: number;
}

const SKY_VS = /* glsl */ `
varying vec3 vDir;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vDir = wp.xyz - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * wp;
  gl_Position.z = gl_Position.w; // on the far plane
}`;

const SKY_FS = /* glsl */ `
uniform vec3 uZen, uMid, uHor, uGround, uSunDir, uSunCol, uCloudLit, uCloudShade;
uniform float uSunSize, uSunGlow, uSunGain, uClouds, uCloudScale, uStars, uSeed, uSkyGain;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float e = d.y;
  vec3 col = mix(uHor, uMid, smoothstep(0.0, 0.3, e));
  col = mix(col, uZen, smoothstep(0.25, 0.9, e));
  if (e < 0.0) col = mix(uHor, uGround, smoothstep(0.0, -0.3, e));
  vec3 sd = normalize(uSunDir);
  float ang = acos(clamp(dot(d, sd), -1.0, 1.0));
  // anime sky: a big soft bloom of warm light around the sun, then the disc
  col += uSunCol * exp(-ang * ang / max(1e-4, uSunGlow * uSunGlow)) * 0.55 * uSunGain;
  col += uSunCol * exp(-ang / max(1e-4, uSunGlow * 3.0)) * 0.12 * uSunGain;
  if (uSunSize > 0.0) col = mix(col, uSunCol * 5.0 * uSunGain, smoothstep(uSunSize, uSunSize * 0.92, ang));
  if (uClouds > 0.0) {
    vec2 cp = d.xz / (max(e, 0.0) + 0.16) * uCloudScale + uSeed;
    float n = fbm(cp + vec2(0.0, uSeed * 0.3));
    float cov = 0.62 - uClouds * 0.28;
    float c = smoothstep(cov, cov + 0.05, n);
    float n2 = fbm(cp - sd.xz * 0.22 + vec2(0.0, uSeed * 0.3));
    float lit = clamp((n - n2) * 7.0 + 0.45, 0.0, 1.0);
    lit = smoothstep(0.3, 0.38, lit) * 0.65 + smoothstep(0.72, 0.8, lit) * 0.35; // cel bands
    vec3 cc = mix(uCloudShade, uCloudLit, lit);
    cc += uSunCol * exp(-ang * ang / max(1e-4, uSunGlow * uSunGlow * 4.0)) * 0.5 * uSunGain;
    col = mix(col, cc, c * smoothstep(-0.03, 0.1, e) * (1.0 - smoothstep(0.75, 1.0, e) * 0.5));
  }
  if (uStars > 0.0) {
    vec2 sp = d.xz / (abs(e) + 0.35) * 160.0;
    float st = step(0.996, h21(floor(sp)));
    col += vec3(0.9, 0.95, 1.0) * st * uStars * smoothstep(0.05, 0.4, e);
  }
  gl_FragColor = vec4(col * uSkyGain, 1.0);
}`;

const INK_FS = /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse, tDepth;
uniform float uNear, uFar, uThr, uRel, uThick, uStrength;
uniform vec2 uRes;
uniform vec3 uColor;
varying vec2 vUv;
float ld(vec2 uv){ return -perspectiveDepthToViewZ(texture2D(tDepth, uv).x, uNear, uFar); }
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  float d0 = ld(vUv);
  vec2 p = vec2(uThick / uRes.x, uThick / uRes.y);
  float dm = 0.0;
  dm = max(dm, ld(vUv + vec2(-p.x, 0.0)) - d0);
  dm = max(dm, ld(vUv + vec2(p.x, 0.0)) - d0);
  dm = max(dm, ld(vUv + vec2(0.0, p.y)) - d0);
  dm = max(dm, ld(vUv + vec2(0.0, -p.y)) - d0);
  dm = max(dm, (ld(vUv + p) - d0) * 0.8);
  dm = max(dm, (ld(vUv - p) - d0) * 0.8);
  dm = max(dm, (ld(vUv + vec2(p.x, -p.y)) - d0) * 0.8);
  dm = max(dm, (ld(vUv + vec2(-p.x, p.y)) - d0) * 0.8);
  float thr = uThr + d0 * uRel;
  float e = smoothstep(thr, thr * 1.7, dm);
  // glowing things are drawn with light, not ink
  float lum = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
  e *= 1.0 - smoothstep(1.4, 3.0, lum);
  gl_FragColor = vec4(mix(c.rgb, uColor + c.rgb * 0.06, e * uStrength), 1.0);
}`;

const GRADE_FS = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float uExposure, uSat, uContrast, uVig, uGrain, uOut;
uniform vec3 uShadowTint, uHighTint;
uniform vec2 uRes;
varying vec2 vUv;
float gh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec3 c = max(texture2D(tDiffuse, vUv).rgb * uExposure, 0.0);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = pow(c / 0.18 + 1e-5, vec3(uContrast)) * 0.18;
  float t = smoothstep(0.01, 0.5, l);
  c *= mix(uShadowTint, uHighTint, t);
  vec2 q = vUv - 0.5;
  c *= clamp(1.0 - dot(q, q) * uVig * 2.2, 0.0, 1.0);
  // printed-card tooth: a fine fibre grain, strongest in the mid tones
  vec2 gp = floor(vUv * uRes / 2.0);
  float gr = gh(gp) * 0.6 + gh(gp * 0.37 + 11.0) * 0.4 - 0.5;
  c *= 1.0 + gr * uGrain * (1.0 - smoothstep(0.6, 1.6, l));
  gl_FragColor = vec4(c * uOut, 1.0);
}`;

const QUAD_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// ------------------------------------------------------------------ cinema passes

/** atmospheric depth: exponential height haze along each view ray, warmed where it looks into the sun */
const ATMOS_FS = /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse, tDepth;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uSunDir, uSunCol, uHazeCol;
uniform float uDen, uH0, uFall, uStart, uScatter;
varying vec2 vUv;
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  float d = texture2D(tDepth, vUv).x;
  if (d > 0.99999 || uDen <= 0.0) { gl_FragColor = c; return; }
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  v /= v.w;
  vec3 wp = (uCamWorld * vec4(v.xyz, 1.0)).xyz;
  vec3 ray = wp - uCamPos;
  float L = length(ray);
  vec3 dir = ray / max(L, 1e-4);
  float Le = max(0.0, L - uStart);
  // optical depth of density D*exp(-(y-H0)/F) along the ray
  float k = ray.y / uFall;
  float od = uDen * Le * exp(-(uCamPos.y - uH0) / uFall) * (abs(k) > 1e-3 ? (1.0 - exp(-k)) / k : 1.0);
  float f = 1.0 - exp(-od);
  float mie = pow(max(dot(dir, normalize(uSunDir)), 0.0), 7.0) * uScatter;
  vec3 hc = mix(uHazeCol, uSunCol * 1.25, clamp(mie, 0.0, 1.0));
  gl_FragColor = vec4(mix(c.rgb, hc, f), 1.0);
}`;

/** volumetric light shafts: march toward the light, gathering what is bright and open sky (occluders cut the shafts) */
const RAYS_FS = /* glsl */ `
uniform sampler2D tDiffuse, tDepth;
uniform vec2 uLight;
uniform vec3 uRayCol;
uniform float uStr, uDecay, uLen, uThr, uOcc, uOn;
varying vec2 vUv;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec4 c = texture2D(tDiffuse, vUv);
  if (uOn < 0.5) { gl_FragColor = c; return; }
  const int N = 72;
  vec2 dl = (vUv - uLight) * uLen / float(N);
  vec2 p = vUv - dl * h21(gl_FragCoord.xy);
  float ill = 1.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < N; i++) {
    p -= dl;
    if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) { ill *= uDecay; continue; }
    vec3 s = texture2D(tDiffuse, p).rgb;
    float sky = step(0.99999, texture2D(tDepth, p).x);
    float l = dot(s, vec3(0.2126, 0.7152, 0.0722));
    float m = smoothstep(uThr, uThr * 2.2, l) * mix(uOcc, 1.0, sky);
    acc += min(s, vec3(4.0)) * m * ill;
    ill *= uDecay;
  }
  acc /= float(N);
  float fall = 1.0 - smoothstep(0.0, 1.25, distance(vUv, uLight));
  gl_FragColor = vec4(c.rgb + acc * uRayCol * uStr * (0.35 + 0.65 * fall), 1.0);
}`;

/** circle of confusion (render px) from a depth sample */
const COC = /* glsl */ `
float lz(float d){ return -perspectiveDepthToViewZ(d, uNear, uFar); }
float cocAt(float d){ float z = lz(d); return d > 0.99999 ? uBlur : min(uMax, uBlur * abs(z - uFocus) / max(z, 1e-3)); }`;

/** shallow depth of field: a Vogel-disc gather; far samples never spill over a sharper nearer pixel */
const DOF_FS = /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse, tDepth;
uniform vec2 uRes;
uniform float uNear, uFar, uFocus, uBlur, uMax;
varying vec2 vUv;
${COC}
void main(){
  float dc = texture2D(tDepth, vUv).x;
  float cc = cocAt(dc);
  vec3 acc = texture2D(tDiffuse, vUv).rgb;
  float wsum = 1.0;
  if (uMax > 0.5) {
    const int N = 56;
    float zc = lz(dc);
    for (int i = 1; i < N; i++) {
      float r = sqrt(float(i) / float(N)) * uMax;
      float a = float(i) * 2.39996323;
      vec2 o = vec2(cos(a), sin(a)) * r;
      vec2 uv = vUv + o / uRes;
      float ds = texture2D(tDepth, uv).x;
      float cs = cocAt(ds);
      // a sample further back than this pixel blurs onto it only as far as this pixel's own blur
      float c = lz(ds) > zc + 0.05 ? min(cs, cc) : cs;
      float w = smoothstep(r - 1.0, r + 0.5, c);
      acc += texture2D(tDiffuse, uv).rgb * w;
      wsum += w;
    }
  }
  gl_FragColor = vec4(acc / wsum, 1.0);
}`;

/** the film grade, the lens (vignette, chromatic fringe), then thin light ink and pixel hatching on what is in focus */
const CINE_FS = /* glsl */ `
#include <packing>
uniform sampler2D tDiffuse, tDepth;
uniform vec2 uRes;
uniform float uSs, uNear, uFar, uFocus, uBlur, uMax;
uniform float uExposure, uSat, uContrast, uVig, uTeal, uFringe, uOut, uToe;
uniform vec3 uShadowTint, uHighTint;
uniform float uThr, uRel, uThick, uInk, uHatch;
uniform vec3 uInkCol;
varying vec2 vUv;
${COC}
float hh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 grade(vec3 c){
  c = max(c * uExposure, 0.0);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // teal in the shade, warm orange in the light (skin of the bone and the sand), held off the deepest black
  float t = smoothstep(0.02, 0.45, l);
  vec3 split = mix(vec3(0.8, 0.98, 1.2), vec3(1.16, 1.0, 0.8), t);
  c *= mix(vec3(1.0), split, uTeal);
  c *= mix(uShadowTint, uHighTint, t);
  l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  c = pow(c / 0.18 + 1e-5, vec3(uContrast)) * 0.18;
  // the toe: the deepest shade sinks toward black, the mids and the lights keep their value
  c = c * c / (c + uToe);
  return c;
}
void main(){
  vec2 q = vUv - 0.5;
  // the lens: a slight chromatic fringe growing toward the corners
  vec2 fo = q * dot(q, q) * 4.0 * uFringe / uRes * uSs;
  vec3 c;
  c.r = texture2D(tDiffuse, vUv + fo).r;
  c.g = texture2D(tDiffuse, vUv).g;
  c.b = texture2D(tDiffuse, vUv - fo).b;
  c = grade(c);
  c *= clamp(1.0 - dot(q, q) * uVig * 2.2, 0.0, 1.0);
  // ---- ink: depth breaks, only where the lens is sharp (blurred things are painted, not drawn)
  float d0r = texture2D(tDepth, vUv).x;
  float d0 = lz(d0r);
  float sharp = 1.0 - smoothstep(0.25, 0.75, cocAt(d0r) / max(uSs, 1.0) / 2.2);
  vec2 p = vec2(uThick / uRes.x, uThick / uRes.y);
  float dm = 0.0;
  dm = max(dm, lz(texture2D(tDepth, vUv + vec2(-p.x, 0.0)).x) - d0);
  dm = max(dm, lz(texture2D(tDepth, vUv + vec2(p.x, 0.0)).x) - d0);
  dm = max(dm, lz(texture2D(tDepth, vUv + vec2(0.0, p.y)).x) - d0);
  dm = max(dm, lz(texture2D(tDepth, vUv + vec2(0.0, -p.y)).x) - d0);
  float thr = uThr + d0 * uRel;
  float e = smoothstep(thr, thr * 1.7, dm) * sharp;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  e *= 1.0 - smoothstep(1.2, 2.6, lum); // lights are drawn with light
  c = mix(c, uInkCol + c * 0.08, e * uInk);
  // ---- hatching on the art-pixel grid: 45 degree strokes in the shade, crossed in the deep shade
  if (uHatch > 0.0 && d0r < 0.99999) {
    vec2 ap = floor(gl_FragCoord.xy / uSs);
    float dash = step(0.3, hh(floor(vec2(ap.x + ap.y, ap.x - ap.y) / vec2(5.0, 3.0))));
    float s1 = step(mod(ap.x + ap.y, 4.0), 0.5) * dash;
    float s2 = step(mod(ap.x - ap.y, 4.0), 0.5) * step(0.25, hh(floor(ap / 4.0) + 7.0));
    float shade = 1.0 - smoothstep(0.05, 0.2, lum);
    float deep = 1.0 - smoothstep(0.02, 0.07, lum);
    float hatch = max(s1 * shade, s2 * deep) * sharp * uHatch;
    c = mix(c, uInkCol + c * 0.25, hatch * 0.55);
  }
  gl_FragColor = vec4(c * uOut, 1.0);
}`;



const col = (h: number) => new THREE.Color(h);

// ------------------------------------------------------------------ the medium pixel grid

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16 - 0.5);
const SRGB_LIN = new Float32Array(256).map((_, i) => ((i /= 255) <= 0.04045 ? i / 12.92 : Math.pow((i + 0.055) / 1.055, 2.4)));
const ihash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * The supersampled frame laid on the w x h art-pixel grid (flipped upright):
 * - a pixel the ink owns (half its samples under a stroke) is solid ink, so lines stay unbroken and stepped;
 * - a fine film grain, strongest in the mid tones;
 * - the colours snap to the picture's own palette (k-means in OKLab, fitted on a sample), with a light ordered
 *   dither only inside broad smooth shade (skies, haze, the soft background), never on ink or detail.
 */
function* gridFinish(buf: Uint8Array, W: number, H: number, w: number, h: number, ss: number, K: number, grain: number): Generator<void, HTMLCanvasElement, void> {
  const N = w * h, n = ss * ss;
  const rgb = new Float32Array(N * 3);
  const INK = 30;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, ir = 0, ig = 0, ib = 0, ni = 0;
      for (let j = 0; j < ss; j++)
        for (let i = 0; i < ss; i++) {
          const k = ((H - 1 - (y * ss + j)) * W + (x * ss + i)) * 4;
          const R = buf[k], G = buf[k + 1], B = buf[k + 2];
          r += R;
          g += G;
          b += B;
          if (0.3 * R + 0.59 * G + 0.11 * B < INK) {
            ir += R;
            ig += G;
            ib += B;
            ni++;
          }
        }
      const o = (y * w + x) * 3;
      if (ni * 2 >= n) {
        rgb[o] = ir / ni;
        rgb[o + 1] = ig / ni;
        rgb[o + 2] = ib / ni;
      } else {
        // film grain on the grid
        const l = (0.3 * r + 0.59 * g + 0.11 * b) / n / 255;
        const gr = (ihash(x, y) + ihash(x * 3 + 7, y * 5 + 1) - 1) * grain * 255 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, l * 1.1)));
        rgb[o] = r / n + gr;
        rgb[o + 1] = g / n + gr;
        rgb[o + 2] = b / n + gr;
      }
    }
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const c = cv.getContext('2d')!;
  const img = c.createImageData(w, h);
  const D = img.data;
  if (K <= 1) {
    for (let p = 0; p < N; p++) {
      D[p * 4] = rgb[p * 3];
      D[p * 4 + 1] = rgb[p * 3 + 1];
      D[p * 4 + 2] = rgb[p * 3 + 2];
      D[p * 4 + 3] = 255;
    }
    c.putImageData(img, 0, 0);
    return cv;
  }
  // OKLab
  const lab = new Float32Array(N * 3);
  for (let p = 0; p < N; p++) {
    const r = SRGB_LIN[Math.max(0, Math.min(255, Math.round(rgb[p * 3])))];
    const g = SRGB_LIN[Math.max(0, Math.min(255, Math.round(rgb[p * 3 + 1])))];
    const b = SRGB_LIN[Math.max(0, Math.min(255, Math.round(rgb[p * 3 + 2])))];
    const L = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const M = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const S = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    lab[p * 3] = 0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S;
    lab[p * 3 + 1] = (1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S) * 1.4;
    lab[p * 3 + 2] = (0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S) * 1.4;
  }
  yield;
  // the palette: maximin seeds over a sample, then k-means on the sample
  const step = Math.max(1, Math.floor(N / 9000));
  const idx: number[] = [];
  for (let p = (step >> 1); p < N; p += step) idx.push(p);
  K = Math.min(K, idx.length);
  const C = new Float32Array(K * 3);
  const d2 = (p: number, k: number) => {
    const a = lab[p * 3] - C[k * 3], b = lab[p * 3 + 1] - C[k * 3 + 1], e = lab[p * 3 + 2] - C[k * 3 + 2];
    return a * a + b * b + e * e;
  };
  let first = idx[0];
  for (const p of idx) if (lab[p * 3] < lab[first * 3]) first = p;
  C.set(lab.subarray(first * 3, first * 3 + 3), 0);
  const near = new Float32Array(idx.length).fill(1e9);
  for (let k = 1; k < K; k++) {
    let far = -1, fp = idx[0];
    for (let q = 0; q < idx.length; q++) {
      const d = Math.min(near[q], d2(idx[q], k - 1));
      near[q] = d;
      if (d > far) (far = d), (fp = idx[q]);
    }
    C.set(lab.subarray(fp * 3, fp * 3 + 3), k * 3);
  }
  yield;
  const prgb = new Float32Array(K * 3);
  for (let it = 0; it < 6; it++) {
    const sum = new Float32Array(K * 3), sr = new Float32Array(K * 3), cnt = new Uint32Array(K);
    for (const p of idx) {
      let best = 0, bd = 1e9;
      for (let k = 0; k < K; k++) {
        const d = d2(p, k);
        if (d < bd) (bd = d), (best = k);
      }
      cnt[best]++;
      for (let e = 0; e < 3; e++) {
        sum[best * 3 + e] += lab[p * 3 + e];
        sr[best * 3 + e] += rgb[p * 3 + e];
      }
    }
    for (let k = 0; k < K; k++)
      if (cnt[k])
        for (let e = 0; e < 3; e++) {
          C[k * 3 + e] = sum[k * 3 + e] / cnt[k];
          prgb[k * 3 + e] = sr[k * 3 + e] / cnt[k];
        }
    if (it % 2) yield;
  }
  // every pixel to its colour; broad smooth shade between two neighbouring colours takes a light ordered dither
  for (let p = 0; p < N; p++) {
    const x = p % w, y = (p / w) | 0;
    let a = 0, b = -1, da = 1e9, db = 1e9;
    for (let k = 0; k < K; k++) {
      const d = d2(p, k);
      if (d < da) (db = da), (b = a), (da = d), (a = k);
      else if (d < db) (db = d), (b = k);
    }
    let pick = a;
    if (b >= 0 && x > 0 && y > 0 && x < w - 1 && y < h - 1) {
      const L = lab[p * 3];
      let lo = L, hi = L;
      for (let j = -1; j <= 1; j++)
        for (let i = -1; i <= 1; i++) {
          const q = (p + j * w + i) * 3;
          lo = Math.min(lo, lab[q]);
          hi = Math.max(hi, lab[q]);
        }
      if (hi - lo < 0.045 && L > 0.12) {
        const f = Math.sqrt(da) / Math.max(1e-6, Math.sqrt(da) + Math.sqrt(db));
        if (f > 0.5 + BAYER4[((y & 3) << 2) | (x & 3)] * 0.7) pick = b;
      }
    }
    D[p * 4] = prgb[pick * 3];
    D[p * 4 + 1] = prgb[pick * 3 + 1];
    D[p * 4 + 2] = prgb[pick * 3 + 2];
    D[p * 4 + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return cv;
}

export class CardStudio {
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private key = new THREE.DirectionalLight(0xffffff, 1);
  private rim = new THREE.DirectionalLight(0xffffff, 0);
  private kick = new THREE.DirectionalLight(0xffffff, 0);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
  private atmosMat: THREE.ShaderMaterial;
  private raysMat: THREE.ShaderMaterial;
  private dofMat: THREE.ShaderMaterial;
  private cineMat: THREE.ShaderMaterial;
  /** what the last photograph cost (ms): building the frame on the GPU and read back, and the pixel grid */
  lastMs = { gpu: 0, grid: 0 };
  private lamps: THREE.PointLight[] = [];
  private inkMat: THREE.ShaderMaterial;
  private gradeMat: THREE.ShaderMaterial;
  private quad: FullScreenQuad;
  private out = new OutputPass();
  private rts: { scene: THREE.WebGLRenderTarget; a: THREE.WebGLRenderTarget; b: THREE.WebGLRenderTarget; o: THREE.WebGLRenderTarget } | null = null;
  private bloom: UnrealBloomPass | null = null;
  private size = [0, 0];
  private envScene = new THREE.Scene();
  private envSky: THREE.Mesh;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  constructor(private renderer: THREE.WebGLRenderer) {
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZen: { value: col(0x3a6fb8) },
        uMid: { value: col(0x8fb8e0) },
        uHor: { value: col(0xf2d6a8) },
        uGround: { value: col(0xc9a070) },
        uSunDir: { value: new THREE.Vector3(0, 1, 0) },
        uSunCol: { value: col(0xfff0d0) },
        uCloudLit: { value: col(0xffffff) },
        uCloudShade: { value: col(0xb0b8d0) },
        uSunSize: { value: 0.04 },
        uSunGlow: { value: 0.3 },
        uSunGain: { value: 1 },
        uClouds: { value: 0 },
        uCloudScale: { value: 1.2 },
        uStars: { value: 0 },
        uSeed: { value: 0 },
        uSkyGain: { value: 0.72 },
      },
      vertexShader: SKY_VS,
      fragmentShader: SKY_FS,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), this.skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -10;
    this.envSky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), this.skyMat);
    this.envScene.add(this.envSky);
    this.scene.add(this.sky, this.key, this.key.target, this.rim, this.kick, this.hemi);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.025;
    this.inkMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        tDepth: { value: null },
        uNear: { value: 0.1 },
        uFar: { value: 400 },
        uThr: { value: 0.08 },
        uRel: { value: 0.035 },
        uThick: { value: 1.6 },
        uStrength: { value: 0.95 },
        uRes: { value: new THREE.Vector2(1, 1) },
        uColor: { value: col(PAL.ink) },
      },
      vertexShader: QUAD_VS,
      fragmentShader: INK_FS,
      depthTest: false,
      depthWrite: false,
    });
    this.gradeMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uExposure: { value: 1 },
        uSat: { value: 1.12 },
        uContrast: { value: 1.06 },
        uVig: { value: 0.5 },
        uShadowTint: { value: new THREE.Vector3(0.92, 0.96, 1.08) },
        uHighTint: { value: new THREE.Vector3(1.05, 1.0, 0.92) },
        uGrain: { value: 0.05 },
        uOut: { value: 1 },
        uRes: { value: new THREE.Vector2(1, 1) },
      },
      vertexShader: QUAD_VS,
      fragmentShader: GRADE_FS,
      depthTest: false,
      depthWrite: false,
    });
    const pass = (fs: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    const lens = () => ({ uNear: { value: 0.1 }, uFar: { value: 400 }, uFocus: { value: 5 }, uBlur: { value: 0 }, uMax: { value: 0 } });
    this.atmosMat = pass(ATMOS_FS, {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uInvProj: { value: new THREE.Matrix4() },
      uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunCol: { value: col(0xffffff) },
      uHazeCol: { value: col(0xffffff) },
      uDen: { value: 0 },
      uH0: { value: 0 },
      uFall: { value: 4 },
      uStart: { value: 2 },
      uScatter: { value: 0.6 },
    });
    this.raysMat = pass(RAYS_FS, {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uLight: { value: new THREE.Vector2(0.5, 0.8) },
      uRayCol: { value: col(0xffffff) },
      uStr: { value: 1 },
      uDecay: { value: 0.97 },
      uLen: { value: 0.9 },
      uThr: { value: 0.6 },
      uOcc: { value: 0.25 },
      uOn: { value: 0 },
    });
    this.dofMat = pass(DOF_FS, { tDiffuse: { value: null }, tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, ...lens() });
    this.cineMat = pass(CINE_FS, {
      tDiffuse: { value: null },
      tDepth: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uSs: { value: 2 },
      ...lens(),
      uExposure: { value: 1 },
      uSat: { value: 1.1 },
      uContrast: { value: 1.08 },
      uVig: { value: 0.5 },
      uTeal: { value: 0.6 },
      uToe: { value: 0.02 },
      uFringe: { value: 0.8 },
      uOut: { value: 1 },
      uShadowTint: { value: new THREE.Vector3(1, 1, 1) },
      uHighTint: { value: new THREE.Vector3(1, 1, 1) },
      uThr: { value: 0.07 },
      uRel: { value: 0.03 },
      uThick: { value: 1.2 },
      uInk: { value: 0.8 },
      uHatch: { value: 0.55 },
      uInkCol: { value: col(PAL.ink) },
    });
    this.quad = new FullScreenQuad(this.inkMat);
  }

  private ensure(W: number, H: number) {
    if (this.rts && this.size[0] === W && this.size[1] === H) return this.rts;
    this.disposeTargets();
    const hf = { type: THREE.HalfFloatType, depthBuffer: false } as const;
    const scene = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    scene.depthTexture = new THREE.DepthTexture(W, H);
    scene.depthTexture.type = THREE.UnsignedIntType;
    this.rts = {
      scene,
      a: new THREE.WebGLRenderTarget(W, H, hf),
      b: new THREE.WebGLRenderTarget(W, H, hf),
      o: new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }),
    };
    this.bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.6, 0.5, 1.0);
    this.size = [W, H];
    return this.rts;
  }

  /** photograph the diorama; returns a w×h canvas (rendered at ss× then filtered down) */
  shoot(s: Shot, w: number, h: number, ss = 2): HTMLCanvasElement {
    const it = this.shootSteps(s, w, h, ss);
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }

  /** the same photograph a slice at a time: the GPU frame in one step, the pixel grid over a few more */
  *shootSteps(s: Shot, w: number, h: number, ss = 2): Generator<void, HTMLCanvasElement, void> {
    const t0 = performance.now();
    const W = w * ss, H = h * ss;
    const rt = this.ensure(W, H);
    const r = this.renderer;
    // ---- set the stage
    const sky = s.sky, u = this.skyMat.uniforms;
    u.uZen.value.set(sky.zenith);
    u.uMid.value.set(sky.mid);
    u.uHor.value.set(sky.horizon);
    u.uGround.value.set(sky.ground ?? sky.horizon);
    u.uSunDir.value.set(...sky.sunDir).normalize();
    u.uSunCol.value.set(sky.sunColor);
    u.uSunSize.value = sky.sunSize ?? 0.035;
    u.uSunGlow.value = sky.sunGlow ?? 0.32;
    u.uSunGain.value = sky.sunGain ?? 1;
    u.uClouds.value = sky.clouds ?? 0;
    u.uCloudLit.value.set(sky.cloudLit ?? 0xffffff);
    u.uCloudShade.value.set(sky.cloudShade ?? 0xb4bcd4);
    u.uCloudScale.value = sky.cloudScale ?? 1.2;
    u.uStars.value = sky.stars ?? 0;
    u.uSeed.value = sky.seed ?? 0;
    u.uSkyGain.value = sky.gain ?? 0.72;
    const k = s.key;
    // a poster's light ratio: a hot key and rim over a deep, cool shade (the fill and the sky light held low)
    const pu = s.cine ? (s.cine.punch ?? 1) : 0;
    this.key.color.set(k.color);
    this.key.intensity = k.intensity * (1 + 0.22 * pu);
    const kd = new THREE.Vector3(...k.dir).normalize();
    const c = new THREE.Vector3(...k.center);
    this.key.position.copy(c).addScaledVector(kd, 40);
    this.key.target.position.copy(c);
    const sc = this.key.shadow.camera;
    sc.left = -k.radius;
    sc.right = k.radius;
    sc.top = k.radius;
    sc.bottom = -k.radius;
    sc.near = 1;
    sc.far = 90;
    sc.updateProjectionMatrix();
    this.hemi.color.set(s.hemi.sky);
    this.hemi.groundColor.set(s.hemi.ground);
    this.hemi.intensity = s.hemi.intensity * (1 - 0.55 * pu);
    if (s.rim) {
      this.rim.color.set(s.rim.color);
      this.rim.intensity = s.rim.intensity; // (bone under a hotter rim blooms into a ball: the rim keeps its own value)
      this.rim.position.set(...s.rim.dir).normalize().multiplyScalar(40);
    } else this.rim.intensity = 0;
    if (s.kicker) {
      this.kick.color.set(s.kicker.color);
      this.kick.intensity = s.kicker.intensity;
      this.kick.position.set(...s.kicker.dir).normalize().multiplyScalar(40);
    } else this.kick.intensity = 0;
    for (const l of this.lamps) this.scene.remove(l);
    this.lamps = (s.lamps ?? []).map((l) => {
      const p = new THREE.PointLight(l.color, l.intensity, l.distance, 1.6);
      p.position.set(...l.pos);
      this.scene.add(p);
      return p;
    });
    this.scene.fog = s.fog ? new THREE.Fog(s.fog.color, s.fog.near, s.fog.far) : null;
    // image-based light from this very sky (metal and the shade side read the sky's colour)
    const envK = (s.env ?? 0.28) * (1 - 0.55 * pu);
    if (envK > 0) {
      this.pmrem ??= new THREE.PMREMGenerator(r);
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene, 0.035, 0.1, 200);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = envK;
    } else this.scene.environment = null;
    s.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m.material as THREE.Material & { userData: any }).userData?.noShadow) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    this.scene.add(s.root);
    this.cam.fov = s.cam.fov;
    this.cam.aspect = w / h;
    this.cam.near = 0.1;
    this.cam.far = 400;
    this.cam.position.set(...s.cam.pos);
    this.cam.lookAt(...s.cam.look);
    if (s.cam.roll) this.cam.rotateZ(s.cam.roll);
    this.cam.updateProjectionMatrix();
    this.scene.updateMatrixWorld(true);
    this.cam.updateMatrixWorld(true);

    // ---- remember the renderer state
    const prevTarget = r.getRenderTarget();
    const prevTone = r.toneMapping, prevExp = r.toneMappingExposure;
    const prevShadow = r.shadowMap.enabled;
    const prevAuto = r.autoClear;
    const prevClear = r.getClearColor(new THREE.Color()), prevAlpha = r.getClearAlpha();
    r.shadowMap.enabled = true;
    r.shadowMap.needsUpdate = true;
    r.autoClear = true;
    r.toneMapping = THREE.NoToneMapping;
    r.setClearColor(0x000000, 1);
    const buf = new Uint8Array(W * H * 4);
    try {
      // 1. the photograph
      r.setRenderTarget(rt.scene);
      r.clear(true, true, true);
      r.render(this.scene, this.cam);
      if (s.cine) this.cinema(s, s.cine, rt, W, H, ss);
      else this.classic(s, rt, W, H, ss);
      r.readRenderTargetPixels(rt.o, 0, 0, W, H, buf);
    } finally {
      r.setRenderTarget(prevTarget);
      r.toneMapping = prevTone;
      r.toneMappingExposure = prevExp;
      r.shadowMap.enabled = prevShadow;
      r.autoClear = prevAuto;
      r.setClearColor(prevClear, prevAlpha);
      this.scene.remove(s.root);
      for (const l of this.lamps) this.scene.remove(l);
      this.lamps = [];
    }
    const t1 = performance.now();
    this.lastMs.gpu = t1 - t0;
    if (!s.cine) {
      this.lastMs.grid = 0;
      return this.finish(buf, W, H, w, h, ss);
    }
    yield;
    const t2 = performance.now();
    const cv = yield* gridFinish(buf, W, H, w, h, ss, s.cine.colors ?? 48, s.cine.grain ?? 0.05);
    this.lastMs.grid = performance.now() - t2;
    return cv;
  }

  /** the anime-background finish: ink, bloom, grade, AgX (rt.scene -> rt.o) */
  private classic(s: Shot, rt: NonNullable<CardStudio['rts']>, W: number, H: number, ss: number) {
    const r = this.renderer;
    // 2. ink
    const iu = this.inkMat.uniforms, ink = s.ink ?? {};
    iu.tDiffuse.value = rt.scene.texture;
    iu.tDepth.value = rt.scene.depthTexture;
    iu.uNear.value = this.cam.near;
    iu.uFar.value = this.cam.far;
    iu.uRes.value.set(W, H);
    iu.uThr.value = ink.thr ?? 0.07;
    iu.uRel.value = ink.rel ?? 0.03;
    iu.uThick.value = (ink.thick ?? 0.8) * ss;
    iu.uStrength.value = ink.strength ?? 0.95;
    iu.uColor.value.set(ink.color ?? PAL.ink);
    this.quad.material = this.inkMat;
    r.setRenderTarget(rt.a);
    this.quad.render(r);
    // 3. bloom (in place)
    const g = s.grade ?? {};
    const [bs, br, bt] = g.bloom ?? [0.24, 0.3, 1.5];
    const bloom = this.bloom!;
    bloom.strength = bs;
    bloom.radius = br;
    bloom.threshold = bt;
    bloom.render(r, rt.b, rt.a, 0, false);
    // 4. grade
    const gu = this.gradeMat.uniforms;
    gu.tDiffuse.value = rt.a.texture;
    gu.uExposure.value = g.exposure ?? 0.9;
    gu.uSat.value = g.sat ?? 1.12;
    gu.uContrast.value = g.contrast ?? 1.06;
    gu.uVig.value = g.vignette ?? 0.45;
    gu.uGrain.value = g.grain ?? 0.05;
    gu.uRes.value.set(W, H);
    const scene = s.display === 'scene';
    gu.uOut.value = scene ? 0.5 : 1;
    const st = col(g.shadowTint ?? 0xeaf2ff), ht = col(g.highTint ?? 0xfff4e6);
    gu.uShadowTint.value.set(st.r * 1.04, st.g * 1.04, st.b * 1.04);
    gu.uHighTint.value.set(ht.r * 1.03, ht.g * 1.03, ht.b * 1.03);
    this.quad.material = this.gradeMat;
    r.setRenderTarget(rt.b);
    this.quad.render(r);
    // 5. the game's tone curve + sRGB
    r.toneMapping = scene ? THREE.NoToneMapping : THREE.AgXToneMapping;
    r.toneMappingExposure = 1.0;
    this.out.render(r, rt.o, rt.b, 0, false);
  }

  /** the movie-poster finish (rt.scene -> rt.o): haze, light shafts, depth of field, bloom, grade + lens, ink + hatching, AgX */
  private cinema(s: Shot, cn: Cine, rt: NonNullable<CardStudio['rts']>, W: number, H: number, ss: number) {
    const r = this.renderer, cam = this.cam;
    const depth = rt.scene.depthTexture;
    const sunDir = new THREE.Vector3(...s.sky.sunDir).normalize();
    const run = (m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget) => {
      this.quad.material = m;
      r.setRenderTarget(to);
      this.quad.render(r);
    };
    // 2. atmospheric depth (scene -> a)
    const hz = cn.haze ?? {};
    const au = this.atmosMat.uniforms;
    au.tDiffuse.value = rt.scene.texture;
    au.tDepth.value = depth;
    au.uInvProj.value.copy(cam.projectionMatrixInverse);
    au.uCamWorld.value.copy(cam.matrixWorld);
    au.uCamPos.value.copy(cam.position);
    au.uSunDir.value.copy(sunDir);
    au.uSunCol.value.set(s.sky.sunColor);
    au.uHazeCol.value.set(hz.color ?? s.sky.horizon).multiplyScalar(s.sky.gain ?? 0.72);
    au.uDen.value = hz.density ?? 0.03;
    au.uH0.value = hz.height ?? 0;
    au.uFall.value = hz.falloff ?? 3;
    au.uStart.value = hz.start ?? 3;
    au.uScatter.value = hz.scatter ?? 0.7;
    run(this.atmosMat, rt.a);
    // 3. light shafts (a -> b)
    const ry = cn.rays;
    const ru = this.raysMat.uniforms;
    ru.tDiffuse.value = rt.a.texture;
    ru.tDepth.value = depth;
    ru.uOn.value = 0;
    if (ry) {
      const src = ry.at ? new THREE.Vector3(...ry.at) : cam.position.clone().addScaledVector(sunDir, 300);
      const v4 = new THREE.Vector4(src.x, src.y, src.z, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
      if (v4.w > 0) {
        ru.uLight.value.set((v4.x / v4.w) * 0.5 + 0.5, (v4.y / v4.w) * 0.5 + 0.5);
        ru.uOn.value = 1;
        ru.uRayCol.value.set(ry.color ?? s.sky.sunColor);
        ru.uStr.value = (ry.strength ?? 1) * 0.7;
        ru.uDecay.value = ry.decay ?? 0.972;
        ru.uLen.value = ry.length ?? 0.85;
        ru.uThr.value = ry.threshold ?? 1.1;
        // sun shafts stream from the open sky only; a lamp or a fire in the scene streams from its own glow
        ru.uOcc.value = ry.occluded ?? (ry.at ? 0.3 : 0);
      }
    }
    run(this.raysMat, rt.b);
    // 4. depth of field (b -> a)
    const lensU = (m: THREE.ShaderMaterial) => {
      const lu = m.uniforms, dof = cn.dof;
      lu.uNear.value = cam.near;
      lu.uFar.value = cam.far;
      let f = 6;
      if (typeof dof?.focus === 'number') f = dof.focus;
      else if (dof?.focus) f = new THREE.Vector3(...dof.focus).applyMatrix4(cam.matrixWorldInverse).z * -1;
      else f = cam.position.distanceTo(new THREE.Vector3(...s.cam.look));
      lu.uFocus.value = Math.max(0.3, f);
      lu.uBlur.value = (dof?.blur ?? 2.2) * ss;
      lu.uMax.value = (dof?.max ?? 6) * ss;
    };
    const du = this.dofMat.uniforms;
    du.tDiffuse.value = rt.b.texture;
    du.tDepth.value = depth;
    du.uRes.value.set(W, H);
    lensU(this.dofMat);
    run(this.dofMat, rt.a);
    // 5. bloom on the light sources only (in place on a)
    const g = s.grade ?? {};
    const [bs, br, bt] = g.bloom ?? [0.3, 0.42, 2.8];
    const bloom = this.bloom!;
    bloom.strength = bs;
    bloom.radius = br;
    // only true light sources bloom: sunlit bone under the poster key stays a crisp highlight
    bloom.threshold = Math.max(bt, 3.0);
    bloom.render(r, rt.b, rt.a, 0, false);
    // 6. grade, lens, ink and hatching (a -> b)
    const cu = this.cineMat.uniforms, ink = s.ink ?? {};
    cu.tDiffuse.value = rt.a.texture;
    cu.tDepth.value = depth;
    cu.uRes.value.set(W, H);
    cu.uSs.value = ss;
    lensU(this.cineMat);
    // AgX (here or in the world's post) eats saturation and contrast: the poster grade leans in to keep its punch
    cu.uExposure.value = g.exposure ?? 0.92;
    cu.uSat.value = (g.sat ?? 1.16) * 1.14;
    cu.uContrast.value = (g.contrast ?? 1.14) * 1.06;
    cu.uVig.value = g.vignette ?? 0.55;
    cu.uTeal.value = cn.teal ?? 0.6;
    cu.uToe.value = cn.toe ?? 0.02;
    cu.uFringe.value = cn.fringe ?? 0.8;
    const scene = s.display === 'scene';
    cu.uOut.value = scene ? 0.5 : 1;
    const st = col(g.shadowTint ?? 0xffffff), ht = col(g.highTint ?? 0xffffff);
    cu.uShadowTint.value.set(st.r, st.g, st.b);
    cu.uHighTint.value.set(ht.r, ht.g, ht.b);
    cu.uThr.value = ink.thr ?? 0.07;
    cu.uRel.value = ink.rel ?? 0.03;
    cu.uThick.value = (ink.thick ?? 1.0) * ss;
    cu.uInk.value = ink.strength ?? 0.85;
    cu.uInkCol.value.set(ink.color ?? PAL.ink);
    cu.uHatch.value = cn.hatch ?? 0.55;
    run(this.cineMat, rt.b);
    // 7. the game's tone curve + sRGB
    r.toneMapping = scene ? THREE.NoToneMapping : THREE.AgXToneMapping;
    r.toneMappingExposure = 1.0;
    this.out.render(r, rt.o, rt.b, 0, false);
  }

  /** box-filter the supersampled frame down (and flip it upright) */
  private finish(buf: Uint8Array, W: number, H: number, w: number, h: number, ss: number) {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d')!;
    const img = c.createImageData(w, h);
    const n = ss * ss;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let rr = 0, gg = 0, bb = 0;
        for (let j = 0; j < ss; j++)
          for (let i = 0; i < ss; i++) {
            const k = ((H - 1 - (y * ss + j)) * W + (x * ss + i)) * 4;
            rr += buf[k];
            gg += buf[k + 1];
            bb += buf[k + 2];
          }
        const o = (y * w + x) * 4;
        img.data[o] = rr / n;
        img.data[o + 1] = gg / n;
        img.data[o + 2] = bb / n;
        img.data[o + 3] = 255;
      }
    c.putImageData(img, 0, 0);
    return cv;
  }

  private disposeTargets() {
    this.envRT?.dispose();
    this.envRT = null;
    this.scene.environment = null;
    if (!this.rts) return;
    this.rts.scene.depthTexture?.dispose();
    for (const t of Object.values(this.rts)) t.dispose();
    this.bloom?.dispose();
    this.rts = null;
  }

  dispose() {
    this.disposeTargets();
    this.skyMat.dispose();
    this.inkMat.dispose();
    this.gradeMat.dispose();
    this.atmosMat.dispose();
    this.raysMat.dispose();
    this.dofMat.dispose();
    this.cineMat.dispose();
    this.out.dispose();
    this.quad.dispose();
    this.key.shadow.map?.dispose();
    this.pmrem?.dispose();
    this.pmrem = null;
    this.sky.geometry.dispose();
    this.envSky.geometry.dispose();
  }
}

// ------------------------------------------------------------------ the print cache
// Finished photographs, keyed by everything that changes the picture (art version, hero, gun, card,
// size, display). A card is baked once: the canvas stays in memory for the run, and a PNG copy goes to
// IndexedDB so the next session reads it back instead of sculpting and shooting the scene again.

/** bump when any card scene or the finish changes, so stale prints are thrown away */
export const PRINT_VERSION = 'cine-3';
const MEM = new Map<string, HTMLCanvasElement>();
const LOADING = new Map<string, Promise<HTMLCanvasElement | null>>();
let dbOpen: Promise<IDBDatabase | null> | null = null;

function printDb() {
  return (dbOpen ??= new Promise<IDBDatabase | null>((res) => {
    try {
      const rq = indexedDB.open('dustup-prints', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('p');
      rq.onerror = rq.onblocked = () => res(null);
      rq.onsuccess = () => {
        const d = rq.result;
        // sweep prints of older art versions (and cap the store) once per session
        try {
          const st = d.transaction('p', 'readwrite').objectStore('p');
          let n = 0;
          const cur = st.openKeyCursor();
          cur.onsuccess = () => {
            const c = cur.result;
            if (!c) return;
            if (!String(c.key).startsWith(PRINT_VERSION + '|') || ++n > 600) st.delete(c.key);
            c.continue();
          };
        } catch {
          /* a sweep is housekeeping only */
        }
        res(d);
      };
    } catch {
      res(null);
    }
  }));
}

export const Prints = {
  key: (...parts: (string | number)[]) => [PRINT_VERSION, ...parts].join('|'),
  /** the print if it is already in memory */
  get(key: string): HTMLCanvasElement | null {
    return MEM.get(key) ?? null;
  },
  /** the print from memory or disk (null when it was never baked) */
  load(key: string): Promise<HTMLCanvasElement | null> {
    const hit = MEM.get(key);
    if (hit) return Promise.resolve(hit);
    let p = LOADING.get(key);
    if (!p) {
      p = (async () => {
        const d = await printDb();
        if (!d) return null;
        const blob = await new Promise<Blob | null>((res) => {
          try {
            const rq = d.transaction('p').objectStore('p').get(key);
            rq.onsuccess = () => res((rq.result as Blob | undefined) ?? null);
            rq.onerror = () => res(null);
          } catch {
            res(null);
          }
        });
        if (!blob) return null;
        const bmp = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
        const cv = document.createElement('canvas');
        cv.width = bmp.width;
        cv.height = bmp.height;
        cv.getContext('2d')!.drawImage(bmp, 0, 0);
        bmp.close();
        MEM.set(key, cv);
        return cv;
      })()
        .catch(() => null)
        .finally(() => LOADING.delete(key));
      LOADING.set(key, p);
    }
    return p;
  },
  /** keep a fresh print in memory and write it through to disk */
  put(key: string, cv: HTMLCanvasElement) {
    if (MEM.size >= 160) MEM.delete(MEM.keys().next().value!);
    MEM.set(key, cv);
    try {
      cv.toBlob((b) => {
        if (!b) return;
        void printDb().then((d) => {
          try {
            d?.transaction('p', 'readwrite').objectStore('p').put(b, key);
          } catch {
            /* quota or private mode: memory still holds it */
          }
        });
      }, 'image/png');
    } catch {
      /* tainted or detached canvas: memory only */
    }
  },
};

/** a generator step that waits (a frame at a time, up to maxMs) for a print to come off the disk */
export function* awaitPrint(key: string, maxMs = 500): Generator<void, HTMLCanvasElement | null, void> {
  const hit = MEM.get(key);
  if (hit) return hit;
  const box: { cv: HTMLCanvasElement | null; done: boolean } = { cv: null, done: false };
  void Prints.load(key).then((cv) => {
    box.cv = cv;
    box.done = true;
  });
  const t0 = performance.now();
  while (!box.done && performance.now() - t0 < maxMs) yield;
  return box.cv;
}

/** a card photo as a texture: mipmapped when small, crisp nearest pixels when magnified */
export function printTexture(cv: HTMLCanvasElement, colorSpace: THREE.ColorSpace) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = colorSpace;
  tex.anisotropy = 4;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}
